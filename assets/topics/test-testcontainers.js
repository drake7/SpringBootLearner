// Testing: Testcontainers. The demo follows real dependencies in Docker during Spring Boot tests:
// @ServiceConnection, containers restarted per test, a cached context pointing at a stopped
// container, Kafka listener tests, local development, and CI without Docker.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DOCKER = { id: 'docker', lane: 'side', label: 'Docker', sub: 'runs the containers' };

const SCENARIOS = [
  {
    id: 'serviceconn', label: 'PostgreSQL with @ServiceConnection',
    intro: 'Repository tests must run against PostgreSQL 17, the same version as production, with no hand-written connection properties.',
    nodes: [
      { id: 'decl', label: '@Container @ServiceConnection', sub: 'static PostgreSQLContainer' },
      { id: 'start', label: 'container starts', sub: 'random host port' },
      { id: 'details', label: 'connection details', sub: 'URL, user, password' },
      { id: 'tests', label: 'tests run on real PostgreSQL', sub: 'Flyway migrations applied' },
      DOCKER,
    ],
    steps: [
      { node: 'decl', text: 'A static field declares the container; @ServiceConnection tells Boot to use it.' },
      { node: 'docker', text: 'Testcontainers pulls the image if needed and starts it on a random free port.' },
      { node: 'start', text: 'Testcontainers waits until PostgreSQL accepts connections.' },
      { node: 'details', text: 'Boot creates JdbcConnectionDetails from the container, overriding spring.datasource.* for the test.' },
      { node: 'tests', text: 'Flyway runs the real migrations and the tests hit the real engine: same SQL, types and locking.', kind: 'ok' },
    ],
    outcome: { text: 'Tests run against real PostgreSQL', ok: true, facts: [['No properties', '@ServiceConnection fills them'], ['Version', 'pin the image tag']] },
    code: `@Testcontainers
@SpringBootTest
class LedgerRepositoryIT {
    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");
    ...
}`,
  },
  {
    id: 'pertest', label: 'A container per test method',
    intro: 'The container field was declared without static. The integration suite now takes 14 minutes.',
    nodes: [
      { id: 'field', label: 'instance field', sub: 'not static' },
      { id: 'each', label: 'new container per test', sub: '~4 s each' },
      { id: 'ctx', label: 'context rebuilt', sub: 'new port each time' },
      { id: 'slow', label: '14-minute suite', sub: 'developers skip it' },
      DOCKER,
    ],
    steps: [
      { node: 'field', text: 'With the JUnit extension, a non-static @Container is started and stopped for every test method.' },
      { node: 'docker', text: 'Docker starts a fresh PostgreSQL for each of 200 tests.' },
      { node: 'each', text: 'Each start costs seconds.', kind: 'bad' },
      { node: 'ctx', text: 'The connection details change each time, so the Spring context cannot be reused either.' },
      { node: 'slow', text: 'The suite becomes so slow people stop running it. Make the container static or a shared bean, and isolate data instead.', kind: 'bad' },
    ],
    outcome: { text: 'Container started for every test', ok: false, facts: [['Non-static', 'per test method'], ['Fix', 'one shared container']] },
    code: `@Container @ServiceConnection
static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");   // static!`,
  },
  {
    id: 'stopped', label: 'Cached context, stopped container',
    intro: 'Two test classes each declare the same static container with @Container. The second class reuses the first class\'s cached Spring context.',
    nodes: [
      { id: 'classA', label: 'class A finishes', sub: 'its container stops' },
      { id: 'cache', label: 'context cached', sub: 'points at A\'s port' },
      { id: 'classB', label: 'class B reuses context', sub: 'same configuration' },
      { id: 'refused', label: 'connection refused', sub: 'flaky failures' },
      DOCKER,
    ],
    steps: [
      { node: 'classA', text: 'The JUnit extension stops a static container after its test class.' },
      { node: 'docker', text: 'Class A\'s PostgreSQL is gone.' },
      { node: 'cache', text: 'But Spring\'s test context cache keeps the context, whose DataSource points at that container.' },
      { node: 'classB', text: 'Class B has matching configuration, so it gets the cached context.' },
      { node: 'refused', text: 'Its queries fail with connection refused, depending on test order. Manage the container as a Spring bean so it lives as long as the context.', kind: 'bad' },
    ],
    outcome: { text: 'Cached context points at a stopped container', ok: false, facts: [['Cause', 'JUnit lifecycle vs context cache'], ['Fix', 'container as a @Bean']] },
    code: `@TestConfiguration(proxyBeanMethods = false)
class PostgresContainerConfig {
    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer("postgres:17-alpine");   // Spring starts and stops it
    }
}`,
  },
  {
    id: 'kafka', label: 'Testing a Kafka listener',
    intro: 'The payout listener must create exactly one payout for an event, even when the event is delivered twice.',
    nodes: [
      { id: 'brokers', label: 'Kafka + PostgreSQL containers', sub: '@ServiceConnection' },
      { id: 'send', label: 'send event twice', sub: 'same event id' },
      { id: 'await', label: 'Awaitility', sub: 'wait up to 10 s' },
      { id: 'assert', label: 'one payout row', sub: 'dedupe proven' },
      DOCKER,
    ],
    steps: [
      { node: 'brokers', text: 'A test configuration declares Kafka and PostgreSQL containers as beans with @ServiceConnection.' },
      { node: 'docker', text: 'Both start once and are shared by the cached context.' },
      { node: 'send', text: 'The test publishes the same PayoutRequested event twice with KafkaTemplate.' },
      { node: 'await', text: 'Processing is asynchronous, so the test polls with Awaitility instead of sleeping.' },
      { node: 'assert', text: 'Exactly one payout row exists: the idempotent consumer works with a real broker and database.', kind: 'ok' },
    ],
    outcome: { text: 'Listener tested end to end', ok: true, facts: [['Async', 'Awaitility, never Thread.sleep'], ['Proves', 'dedupe with real infra']] },
    code: `kafka.send("payout-requested", event.id(), event);
kafka.send("payout-requested", event.id(), event);
await().atMost(Duration.ofSeconds(10))
       .untilAsserted(() -> assertThat(payouts.countByEventId(event.id())).isEqualTo(1));`,
  },
  {
    id: 'local', label: 'Running the app locally with containers',
    intro: 'New developers need PostgreSQL, Kafka and Redis to run the service. Instead of a long setup guide, the test sources include a dev launcher.',
    nodes: [
      { id: 'main', label: 'TestPaymentApplication', sub: 'in src/test' },
      { id: 'with', label: 'SpringApplication.from(...)', sub: '.with(Containers.class)' },
      { id: 'up', label: 'containers start', sub: 'connections wired' },
      { id: 'run', label: 'app runs locally', sub: 'one command' },
      DOCKER,
    ],
    steps: [
      { node: 'main', text: 'A small main class lives in the test sources, so it never ships.' },
      { node: 'with', text: 'It starts the real application\'s main method, adding the same container configuration the tests use.' },
      { node: 'docker', text: 'PostgreSQL, Kafka and Redis start in Docker.' },
      { node: 'up', text: '@ServiceConnection wires the app to them.' },
      { node: 'run', text: 'Running TestPaymentApplication gives a working local service with no manual setup.', kind: 'ok' },
    ],
    outcome: { text: 'Local app with real services', ok: true, facts: [['Lives in', 'src/test'], ['Reuses', 'test container config']] },
    code: `public class TestPaymentApplication {
    public static void main(String[] args) {
        SpringApplication.from(PaymentApplication::main)
            .with(ContainersConfig.class)
            .run(args);
    }
}`,
  },
  {
    id: 'skipped', label: 'Green build, no tests ran',
    intro: 'The CI runner image was changed and no longer has Docker. Someone had added @Testcontainers(disabledWithoutDocker = true) to make local runs easier.',
    nodes: [
      { id: 'ci', label: 'CI runner', sub: 'no Docker' },
      { id: 'check', label: 'Docker available?', sub: 'no' },
      { id: 'skip', label: 'tests disabled', sub: 'reported as skipped' },
      { id: 'green', label: 'build green', sub: 'nothing tested' },
      DOCKER,
    ],
    steps: [
      { node: 'ci', text: 'The pipeline runs the integration tests as usual.' },
      { node: 'docker', text: 'No Docker daemon is reachable.' },
      { node: 'check', text: 'With disabledWithoutDocker = true, Testcontainers disables the test class instead of failing.' },
      { node: 'skip', text: 'Every database and Kafka test is skipped.', kind: 'bad' },
      { node: 'green', text: 'The build is green for two weeks while a broken migration ships. In CI, fail when Docker is missing, and alert on skipped counts.', kind: 'bad' },
    ],
    outcome: { text: 'Integration tests silently skipped', ok: false, facts: [['Flag', 'disabledWithoutDocker'], ['CI', 'must fail, not skip']] },
    code: `@Testcontainers   // no disabledWithoutDocker: a missing Docker fails the build
@SpringBootTest
class PaymentFlowIT { ... }`,
  },
];

export const lesson = {
  prefix: 'tc',
  description: 'Testcontainers with Spring Boot 4: real PostgreSQL and Kafka in tests with @ServiceConnection, static vs per-test containers, containers as Spring beans and the context cache, testing Kafka listeners with Awaitility, running the app locally with containers, and CI pitfalls.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Testcontainers 2.x'],
  basics: {
    what: [
      'Testcontainers starts real services (PostgreSQL, Kafka, Redis) in Docker for the length of your tests and throws them away afterwards.',
      'In payment systems, many bugs live in SQL, locking, migrations and message handling. Only the real engines show them.',
    ],
    how: [
      'Declare a container, for example new PostgreSQLContainer("postgres:17-alpine"), pinned to your production version.',
      'Add @ServiceConnection and Spring Boot creates the connection details from the running container, so no URLs or passwords in test properties.',
      'Share containers: static fields or, better, @Bean methods in a @TestConfiguration so Spring manages their lifecycle together with the cached context.',
      'Isolate data per test (unique ids, cleanup) instead of starting a new container for each test.',
      'The same configuration can run the application locally with SpringApplication.from(Main::main).with(Config.class).',
    ],
    terms: [
      ['Container', 'A throwaway Docker instance of a real service.'],
      ['@ServiceConnection', 'Lets Boot derive connection details from a container.'],
      ['@Container', 'Testcontainers JUnit annotation that manages start/stop.'],
      ['@TestConfiguration', 'Configuration for tests only, e.g. container beans.'],
      ['Awaitility', 'Library for waiting on asynchronous results in tests.'],
      ['Image tag', 'The exact service version, e.g. postgres:17-alpine.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@TestConfiguration(proxyBeanMethods = false)
public class ContainersConfig {
    @Bean @ServiceConnection
    PostgreSQLContainer postgres() { return new PostgreSQLContainer("postgres:17-alpine"); }
}

@SpringBootTest
@Import(ContainersConfig.class)
class TransferFlowIT {
    @Autowired TransferService transfers;
    @Test void movesMoney() { ... }
}`,
    },
    readMore: [
      { title: 'Testcontainers in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/testing/testcontainers.html', note: 'Spring Boot reference: @ServiceConnection, lifecycle, container beans' },
      { title: 'Testcontainers at development time', url: 'https://docs.spring.io/spring-boot/reference/features/dev-services.html', note: 'Spring Boot reference: running the app with containers' },
      { title: 'Testcontainers for Java', url: 'https://java.testcontainers.org/', note: 'Testcontainers docs: modules and JUnit integration' },
    ],
  },
  sayIt: 'For anything that touches the database or broker I use Testcontainers with the same image versions as production, because H2 or embedded brokers hide real behaviour like locking, JSON types and rebalances. With @ServiceConnection, Spring Boot builds the connection details from the container, so tests have no hard-coded URLs. I share one container per service across the suite, preferably as @Bean methods in a @TestConfiguration, because the JUnit extension stops static containers after each class while Spring may keep the context cached, which causes connection-refused failures. Tests isolate their own data instead of restarting containers. For asynchronous flows like Kafka listeners I assert with Awaitility. The same configuration powers a TestApplication main for local development. In CI, a missing Docker must fail the build rather than skip the tests.',
  demoTitle: 'Follow the containers',
  demoIntro: 'Pick a scenario and step through when containers start, how Spring connects, and what can go wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Testcontainers scenarios'),
  code: [
    {
      label: 'Connection properties',
      note: 'Let Boot read the container instead of copying values around.',
      bad: { title: 'Hand-wired', code: `@DynamicPropertySource
static void props(DynamicPropertyRegistry r) {
    r.add("spring.datasource.url", postgres::getJdbcUrl);
    r.add("spring.datasource.username", postgres::getUsername);
    r.add("spring.datasource.password", postgres::getPassword);
}` },
      good: { title: '@ServiceConnection', code: `@Bean
@ServiceConnection
PostgreSQLContainer postgres() {
    return new PostgreSQLContainer("postgres:17-alpine");
}` },
    },
    {
      label: 'Suite layout',
      lang: 'text',
      code: `src/test/java
  ContainersConfig.java        @TestConfiguration: postgres, kafka, redis beans
  TestPaymentApplication.java  local dev launcher using ContainersConfig
  ...IT.java                   @SpringBootTest @Import(ContainersConfig.class)
Rules: pinned image tags, one container per service per run,
       unique test data or cleanup, Awaitility for async, fail if no Docker`,
    },
  ],
  misconceptions: [
    { wrong: 'H2 is close enough to PostgreSQL for tests.', right: 'Dialects, types and locking differ. Test on the engine you run.' },
    { wrong: 'Each test needs a fresh container to be isolated.', right: 'Share containers and isolate data; restarting is slow and breaks context caching.' },
    { wrong: 'Thread.sleep is fine for async tests.', right: 'It is slow and flaky. Await a condition with a timeout.' },
    { wrong: 'Skipping tests without Docker is harmless.', right: 'In CI it means nothing was tested. Make it fail.' },
  ],
  followUps: [
    { q: '@ServiceConnection or @DynamicPropertySource?', a: '@ServiceConnection for supported services; @DynamicPropertySource when you need custom properties, such as an application-specific URL.' },
    { q: 'How do you speed up local runs?', a: 'Share containers across the run, keep contexts identical, and optionally enable Testcontainers reuse locally (never in CI).' },
    { q: 'How do you test a third-party HTTP API?', a: 'With a stub server such as WireMock (also available as a container), not the real provider.' },
    { q: 'What about Flyway migrations?', a: 'Let them run against the container on startup; a broken migration then fails the test suite before production.' },
  ],
  quiz: [
    {
      q: 'What does @ServiceConnection do on a PostgreSQLContainer?',
      options: ['Starts PostgreSQL locally without Docker', 'Lets Spring Boot create connection details from the running container', 'Runs Flyway', 'Disables the DataSource'],
      answer: 1,
      explain: 'Boot reads the URL and credentials from the container.',
    },
    {
      q: 'A non-static @Container field is used with the JUnit extension. What happens?',
      options: ['One container per run', 'One container per class', 'Nothing starts', 'A new container for every test method'],
      answer: 3,
      explain: 'Instance fields follow the test method lifecycle.',
    },
    {
      q: 'Why can a cached Spring context fail with "connection refused" in a later test class?',
      options: ['The JUnit extension stopped the container after the first class, but the cached context still points at it', 'Docker ran out of memory', 'Flyway locked the schema', 'Ports are reused'],
      answer: 0,
      explain: 'Manage containers as Spring beans so they live as long as the context.',
    },
    {
      q: 'How should a test wait for a Kafka listener to finish?',
      options: ['Thread.sleep(5000)', 'Call the listener method directly', 'Awaitility until the expected state, with a timeout', 'Increase max.poll.records'],
      answer: 2,
      explain: 'Poll for the condition instead of guessing a delay.',
    },
    {
      q: 'What is the danger of @Testcontainers(disabledWithoutDocker = true) in CI?',
      options: ['Tests run twice', 'If Docker is missing, tests are skipped and the build stays green', 'Containers never stop', 'It disables @ServiceConnection'],
      answer: 1,
      explain: 'CI should fail loudly when it cannot run integration tests.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
