// Testing: unit vs slice vs integration tests. The demo follows Spring Boot 4 test contexts:
// a web slice, a missing bean, embedded vs real databases, unflushed writes, RANDOM_PORT
// transactions, and context caching.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CACHE = { id: 'cache', lane: 'side', label: 'Context cache', sub: 'reused across tests' };

const SCENARIOS = [
  {
    id: 'webmvc', label: 'A web slice',
    intro: 'You want to test PaymentController\'s validation and error responses, without a database or the payment provider.',
    nodes: [
      { id: 'ann', label: '@WebMvcTest(PaymentController)', sub: 'web beans only' },
      { id: 'mock', label: '@MockitoBean PaymentService', sub: 'collaborator mocked' },
      { id: 'call', label: 'MockMvcTester POST', sub: 'no real server' },
      { id: 'assert', label: '400 problem detail', sub: 'in about a second' },
      CACHE,
    ],
    steps: [
      { node: 'ann', text: 'The slice loads controllers, advice, filters, converters and MVC config. Services, repositories and @Component beans are not scanned.' },
      { node: 'mock', text: 'The controller\'s collaborator is replaced by a Mockito mock in the context.' },
      { node: 'cache', text: 'The small context is built once and cached for other tests with the same configuration.' },
      { node: 'call', text: 'MockMvcTester sends the request through the real MVC stack: binding, validation, exception handlers.' },
      { node: 'assert', text: 'You assert the 400 and the problem body. No database, no network, fast feedback.', kind: 'ok' },
    ],
    outcome: { text: 'Only the web layer loaded', ok: true, facts: [['Tests', 'mapping, validation, JSON, errors'], ['Module', 'spring-boot-webmvc-test']] },
    code: `@WebMvcTest(PaymentController.class)
class PaymentControllerTest {
    @Autowired MockMvcTester mvc;
    @MockitoBean PaymentService payments;

    @Test
    void rejectsNegativeAmount() {
        assertThat(mvc.post().uri("/payments").contentType(APPLICATION_JSON)
                .content("{\\"amount\\": -5, \\"currency\\": \\"INR\\"}"))
            .hasStatus(HttpStatus.BAD_REQUEST);
    }
}`,
  },
  {
    id: 'missing', label: 'A collaborator nobody mocked',
    intro: 'PaymentController now also needs FxRateService, a @Component. The existing @WebMvcTest was not updated.',
    nodes: [
      { id: 'ann', label: '@WebMvcTest', sub: 'scans web beans' },
      { id: 'ctrl', label: 'PaymentController', sub: 'needs FxRateService' },
      { id: 'fail', label: 'context fails', sub: 'no qualifying bean' },
      { id: 'fix', label: 'add @MockitoBean', sub: 'or @Import it' },
      CACHE,
    ],
    steps: [
      { node: 'ann', text: 'The slice does not scan @Component or @Service beans.' },
      { node: 'ctrl', text: 'The controller\'s constructor asks for FxRateService.' },
      { node: 'fail', text: 'The context cannot start: NoSuchBeanDefinitionException for FxRateService.', kind: 'bad' },
      { node: 'cache', text: 'A failed context is not cached, so every test in the class fails the same way.' },
      { node: 'fix', text: 'Mock it with @MockitoBean, or @Import the real class if it is simple and has no I/O.' },
    ],
    outcome: { text: 'Context fails: bean not found', ok: false, facts: [['Slice scans', 'web components only'], ['Fix', '@MockitoBean or @Import']] },
    code: `NoSuchBeanDefinitionException: No qualifying bean of type 'com.acme.fx.FxRateService' available`,
  },
  {
    id: 'embedded', label: 'Green on H2, red on PostgreSQL',
    intro: 'A @DataJpaTest uses the embedded H2 database that Boot provides. The repository has a native query using PostgreSQL\'s SKIP LOCKED to pick payout jobs.',
    nodes: [
      { id: 'ann', label: '@DataJpaTest', sub: 'embedded DB if present' },
      { id: 'h2', label: 'H2 in memory', sub: 'not PostgreSQL' },
      { id: 'pass', label: 'test passes', sub: 'different behaviour' },
      { id: 'prod', label: 'production', sub: 'locking differs' },
      CACHE,
    ],
    steps: [
      { node: 'ann', text: 'The data slice configures an embedded database if one is on the classpath.' },
      { node: 'h2', text: 'H2 accepts the query, but its locking, types and SQL dialect are not PostgreSQL\'s.', kind: 'bad' },
      { node: 'pass', text: 'The test is green, yet it never exercised the real locking behaviour.' },
      { node: 'prod', text: 'In production two workers pick the same payout job.', kind: 'bad' },
      { node: 'cache', text: 'Fix: @AutoConfigureTestDatabase(replace = NONE) plus a PostgreSQL Testcontainer, shared through the context cache.' },
    ],
    outcome: { text: 'Passes on H2, fails on PostgreSQL', ok: false, facts: [['Risk', 'different SQL and locking'], ['Fix', 'real DB in a container']] },
    code: `@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(PostgresContainerConfig.class)
class PayoutJobRepositoryTest { ... }`,
  },
  {
    id: 'flush', label: 'The write that never reached the database',
    intro: 'A test checks that two accounts cannot share an IBAN. It saves both and expects an exception. It passes even with the unique constraint removed.',
    nodes: [
      { id: 'tx', label: 'test transaction', sub: 'rolled back at end' },
      { id: 'save', label: 'repository.save() × 2', sub: 'in persistence context' },
      { id: 'noflush', label: 'no flush', sub: 'no INSERT sent' },
      { id: 'rollback', label: 'rollback', sub: 'constraint never checked' },
      CACHE,
    ],
    steps: [
      { node: 'tx', text: 'Data slice tests are transactional and roll back after each test.' },
      { node: 'save', text: 'save() puts entities in the persistence context; Hibernate delays the INSERT until flush.' },
      { node: 'noflush', text: 'Nothing forces a flush before the test ends.', kind: 'bad' },
      { node: 'rollback', text: 'The transaction rolls back, so the database never saw the rows or the constraint.', kind: 'bad' },
      { node: 'cache', text: 'Use saveAndFlush or TestEntityManager.flush() so the SQL runs inside the test.' },
    ],
    outcome: { text: 'Constraint never checked', ok: false, facts: [['Cause', 'no flush before rollback'], ['Fix', 'flush in the test']] },
    code: `accounts.save(new Account("IN12ACME0001"));
assertThatThrownBy(() -> accounts.saveAndFlush(new Account("IN12ACME0001")))
    .isInstanceOf(DataIntegrityViolationException.class);`,
  },
  {
    id: 'randomport', label: 'RANDOM_PORT and rollback',
    intro: 'An end-to-end test uses @SpringBootTest(webEnvironment = RANDOM_PORT) and RestTestClient, and is marked @Transactional to "clean up".',
    nodes: [
      { id: 'test', label: 'test thread', sub: '@Transactional' },
      { id: 'http', label: 'real HTTP call', sub: 'server thread' },
      { id: 'commit', label: 'server commits', sub: 'its own transaction' },
      { id: 'leak', label: 'rows remain', sub: 'next test sees them' },
      CACHE,
    ],
    steps: [
      { node: 'test', text: 'The test method runs in a transaction on the test thread.' },
      { node: 'http', text: 'The request goes over a real socket and is handled on a server thread.' },
      { node: 'commit', text: 'The server\'s transaction is separate and commits normally.' },
      { node: 'cache', text: 'The same cached context and database are reused by the next test class.' },
      { node: 'leak', text: 'Rolling back the test transaction does nothing for server-side writes. Clean up explicitly, or use unique test data.', kind: 'bad' },
    ],
    outcome: { text: 'Data leaks between tests', ok: false, facts: [['Server tx', 'not rolled back'], ['Fix', 'explicit cleanup']] },
    code: `@AfterEach
void cleanUp(@Autowired JdbcClient jdbc) {
    jdbc.sql("truncate payments, idempotency_keys cascade").update();
}`,
  },
  {
    id: 'contexts', label: 'Forty contexts, nine minutes',
    intro: 'The build takes nine minutes. Many test classes declare slightly different @MockitoBean fields and @TestPropertySource values.',
    nodes: [
      { id: 'variants', label: 'different mocks per class', sub: 'different cache keys' },
      { id: 'new', label: 'new context each time', sub: '6 s startup' },
      { id: 'measure', label: 'count contexts', sub: '40 created' },
      { id: 'fix', label: 'shared base config', sub: '4 contexts' },
      CACHE,
    ],
    steps: [
      { node: 'variants', text: 'Each distinct set of mocks, properties or profiles is a different context configuration.' },
      { node: 'cache', text: 'The cache can only reuse a context when the configuration matches exactly.' },
      { node: 'new', text: 'So most test classes start a fresh application context.', kind: 'bad' },
      { node: 'measure', text: 'Spring\'s test logging shows the cache size and misses.' },
      { node: 'fix', text: 'A few shared base classes or meta-annotations, with the same mocks and properties, bring it to four contexts.', kind: 'ok' },
    ],
    outcome: { text: 'Context reuse cuts build time', ok: true, facts: [['Key', 'identical configuration'], ['Avoid', 'one-off mocks and properties']] },
    code: `logging.level.org.springframework.test.context.cache=DEBUG
# Spring test ApplicationContext cache statistics: [size = 40, maxSize = 32, hitCount = 12, missCount = 40]`,
  },
];

export const lesson = {
  prefix: 'sl',
  description: 'Unit vs slice vs integration tests in Spring Boot 4: plain unit tests, @WebMvcTest with MockMvcTester and @MockitoBean, @DataJpaTest and embedded vs real databases, flushing before rollback, @SpringBootTest with RANDOM_PORT, and context caching.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Framework 7.x'],
  basics: {
    what: [
      'Spring Boot apps can be tested at three levels: plain unit tests with no Spring, slice tests that load one layer, and integration tests that start the whole application.',
      'Choosing the right level keeps tests fast and still catches the bugs that matter, like wrong SQL, broken JSON or missing security rules.',
    ],
    how: [
      'Unit tests: create the class with new and pass fakes or mocks. Fastest; ideal for business rules such as fee calculation.',
      'Slices: @WebMvcTest loads the web layer, @DataJpaTest the JPA layer, @JsonTest only Jackson, @RestClientTest an HTTP client. In Boot 4 each lives in its own test module, such as spring-boot-webmvc-test.',
      'Use @MockitoBean (Spring Framework) to replace a bean in the context with a mock. The old Boot @MockBean is gone in Boot 4.',
      '@SpringBootTest starts the full context; with RANDOM_PORT it also starts a real server. Use it for a few end-to-end paths.',
      'Spring caches contexts between tests with identical configuration, so keep configurations consistent.',
    ],
    terms: [
      ['Slice', 'A test context with only one layer\'s beans.'],
      ['@MockitoBean', 'Replaces a context bean with a Mockito mock.'],
      ['MockMvcTester', 'AssertJ-style MockMvc for web slice tests.'],
      ['Embedded database', 'In-memory DB like H2 used by default in data slices.'],
      ['Context cache', 'Reuse of started contexts across test classes.'],
      ['RANDOM_PORT', 'Starts a real server on a free port.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// unit test: no Spring
class FeeCalculatorTest {
    @Test
    void capsFeeAtFiftyRupees() {
        var calc = new FeeCalculator(new BigDecimal("0.01"), new BigDecimal("50"));
        assertThat(calc.feeFor(new BigDecimal("100000"))).isEqualByComparingTo("50");
    }
}`,
    },
    readMore: [
      { title: 'Testing Spring Boot applications', url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html', note: 'Spring Boot reference: slices, @SpringBootTest, web environments' },
      { title: 'Context caching', url: 'https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html', note: 'Spring Framework reference: what makes contexts reusable' },
      { title: 'Bean overriding in tests', url: 'https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/bean-overriding.html', note: 'Spring Framework reference: @MockitoBean and @TestBean' },
    ],
  },
  sayIt: 'I keep most tests as plain unit tests for business rules like fees and limits. For each layer I use a slice: @WebMvcTest with MockMvcTester and @MockitoBean collaborators to check mapping, validation, JSON and error responses; @DataJpaTest against a real PostgreSQL in a Testcontainer, because H2 hides dialect and locking differences, and I flush inside the test so constraints actually run. A few @SpringBootTest end-to-end tests cover the critical flows like a full payment, and with RANDOM_PORT I clean up explicitly because server transactions are not rolled back. I watch context caching: every distinct set of mocks or properties creates a new context, so I standardise test configuration to keep the build fast.',
  demoTitle: 'Follow the test context',
  demoIntro: 'Pick a scenario and step through what gets loaded, what runs for real, and what silently does not.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Test slice scenarios'),
  code: [
    {
      label: 'Choosing the level',
      note: 'Do not start the whole app to test a calculation.',
      bad: { title: 'Full context for a rule', code: `@SpringBootTest
class FeeCalculatorTest {
    @Autowired FeeCalculator calc;      // 8 s startup for a pure function
    @Test void capsFee() { ... }
}` },
      good: { title: 'Plain unit test', code: `class FeeCalculatorTest {
    FeeCalculator calc = new FeeCalculator(new BigDecimal("0.01"), new BigDecimal("50"));
    @Test void capsFee() { ... }        // milliseconds
}` },
    },
    {
      label: 'Which test for which bug',
      lang: 'text',
      code: `Bug you want to catch                   Test
Fee or limit rule wrong                 unit test
Validation, JSON shape, status codes    @WebMvcTest
Security rules on endpoints             @WebMvcTest + spring-security-test
Query, constraint, locking              @DataJpaTest + real DB container
HTTP client mapping and errors          @RestClientTest
Whole payment flow wired correctly      @SpringBootTest (a few)`,
    },
  ],
  misconceptions: [
    { wrong: '@WebMvcTest loads my services.', right: 'It loads web components only; collaborators must be mocked or imported.' },
    { wrong: 'A passing @DataJpaTest proves the SQL works in production.', right: 'Not on H2. Use the same database engine in a container.' },
    { wrong: '@Transactional on any test rolls back everything.', right: 'Not writes made by a real server thread in RANDOM_PORT tests.' },
    { wrong: '@MockBean is still the way to mock beans.', right: 'Spring Boot 4 removed it; use @MockitoBean from Spring Framework.' },
  ],
  followUps: [
    { q: 'How do you test security rules on a controller?', a: '@WebMvcTest imports your SecurityFilterChain; use spring-security-test\'s with(jwt()) or @WithMockUser and assert 401, 403 and 200.' },
    { q: 'What is @TestBean?', a: 'A Spring Framework annotation that replaces a bean with one returned by a static factory method, for hand-written fakes instead of mocks.' },
    { q: 'Should tests share one database container?', a: 'Yes, start it once per run (a static or bean-managed container) and isolate data per test, rather than a container per class.' },
    { q: 'How many end-to-end tests do you keep?', a: 'A handful for the critical flows. Most coverage comes from unit and slice tests, which are faster and fail more precisely.' },
  ],
  quiz: [
    {
      q: 'Which beans does @WebMvcTest load?',
      options: ['All beans', 'Controllers, advice, filters, converters and MVC config, but not services', 'Only the controller under test', 'Repositories and controllers'],
      answer: 1,
      explain: 'Services and other @Component beans must be mocked or imported.',
    },
    {
      q: 'A @DataJpaTest passes on H2 but the query fails on PostgreSQL. What is the fix?',
      options: ['Use @SpringBootTest instead', 'Mock the repository', 'Disable the test', 'Use replace = NONE with a PostgreSQL Testcontainer'],
      answer: 3,
      explain: 'Test against the same database engine you run in production.',
    },
    {
      q: 'A unique-constraint test passes even after the constraint is removed. Why?',
      options: ['Nothing was flushed before the test transaction rolled back', 'H2 ignores constraints', 'save() validates in Java', 'The test used RANDOM_PORT'],
      answer: 0,
      explain: 'Without a flush the INSERTs never reach the database.',
    },
    {
      q: 'What replaces Spring Boot\'s @MockBean in Boot 4?',
      options: ['@Mock', '@SpyBean', '@MockitoBean from Spring Framework', '@InjectMocks'],
      answer: 2,
      explain: '@MockitoBean and @MockitoSpyBean live in Spring Framework\'s test module.',
    },
    {
      q: 'Why can many test classes make the build slow even when each test is fast?',
      options: ['JUnit runs tests twice', 'Different mocks or properties create new application contexts instead of reusing cached ones', 'MockMvc starts a server', 'Assertions are slow'],
      answer: 1,
      explain: 'Contexts are cached only for identical configuration.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
