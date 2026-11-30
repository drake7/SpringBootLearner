// Spring Boot: starters and the startup sequence. The demo follows SpringApplication.run() through
// its phases and events, and shows where common startup failures happen.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const EVENTS = { id: 'events', lane: 'side', label: 'Application events', sub: 'starting → prepared → started → ready' };

const SCENARIOS = [
  {
    id: 'run', label: 'Normal startup',
    intro: 'A web service with spring-boot-starter-webmvc calls SpringApplication.run(App.class, args).',
    nodes: [
      { id: 'env', label: 'prepare Environment', sub: 'properties, profiles' },
      { id: 'ctx', label: 'create context', sub: 'servlet web' },
      { id: 'refresh', label: 'refresh', sub: 'beans + Tomcat' },
      { id: 'runners', label: 'runners', sub: 'each runner bean' },
      { id: 'ready', label: 'ready', sub: 'accepting traffic' },
      EVENTS,
    ],
    steps: [
      { node: 'events', text: 'ApplicationStartingEvent: listeners and initializers are registered, nothing else has happened yet.', kind: 'tx' },
      { node: 'env', text: 'Boot reads command-line args, environment variables and application.yml, and activates profiles. ApplicationEnvironmentPreparedEvent.' },
      { node: 'ctx', text: 'Spring MVC is on the classpath, so a servlet web application context is created. Initializers run, then bean definitions are loaded. ApplicationPreparedEvent.' },
      { node: 'refresh', text: 'Refresh: post-processors run, singletons are created, and the embedded Tomcat starts. WebServerInitializedEvent and ContextRefreshedEvent.', kind: 'ok' },
      { node: 'events', text: 'ApplicationStartedEvent, then liveness becomes CORRECT.', kind: 'tx' },
      { node: 'runners', text: 'Every ApplicationRunner and CommandLineRunner bean is called, in @Order order.' },
      { node: 'ready', text: 'ApplicationReadyEvent, then readiness becomes ACCEPTING_TRAFFIC.', kind: 'ok' },
    ],
    outcome: { text: 'ApplicationReadyEvent', ok: true, facts: [['Web server starts during', 'context refresh'], ['Runners run', 'after started, before ready']] },
    code: `@SpringBootApplication
public class App {
    public static void main(String[] args) {
        SpringApplication.run(App.class, args);
    }
}`,
  },
  {
    id: 'runner', label: 'A runner throws',
    intro: 'A CommandLineRunner loads reference data at startup. The file it reads is missing, so it throws.',
    nodes: [
      { id: 'refresh', label: 'refresh', sub: 'done, Tomcat up' },
      { id: 'started', label: 'ApplicationStartedEvent' },
      { id: 'runner', label: 'CommandLineRunner', sub: 'throws IOException' },
      { id: 'failed', label: 'ApplicationFailedEvent', sub: 'context closed' },
      EVENTS,
    ],
    steps: [
      { node: 'refresh', text: 'The context refreshed fine and the web server is already listening.' },
      { node: 'started', text: 'ApplicationStartedEvent is published.', kind: 'ok' },
      { node: 'runner', text: 'The runner throws. Runners are part of startup, so this is a startup failure.', kind: 'bad' },
      { node: 'failed', text: 'ApplicationFailedEvent is published, the context is closed, and run() rethrows. The process exits.', kind: 'bad' },
      { node: 'events', text: 'ApplicationReadyEvent is never sent, so readiness never reports ACCEPTING_TRAFFIC.', kind: 'tx' },
    ],
    outcome: { text: 'ApplicationFailedEvent', ok: false, facts: [['Ready event sent?', 'no'], ['Use runners for', 'work the app cannot start without']] },
    code: `@Component
class ReferenceDataLoader implements CommandLineRunner {
    @Override
    public void run(String... args) throws Exception {
        Files.readAllLines(Path.of("/data/countries.csv")); // NoSuchFileException
    }
}   // startup fails: ApplicationFailedEvent, process exits`,
  },
  {
    id: 'type', label: 'No web starter',
    intro: 'A batch job depends only on spring-boot-starter and has one CommandLineRunner that does the work.',
    nodes: [
      { id: 'detect', label: 'detect app type', sub: 'no MVC, no WebFlux' },
      { id: 'ctx', label: 'plain context', sub: 'NONE' },
      { id: 'runner', label: 'CommandLineRunner', sub: 'does the job' },
      { id: 'exit', label: 'JVM exits', sub: 'no server thread' },
      EVENTS,
    ],
    steps: [
      { node: 'detect', text: 'SpringApplication checks the classpath: neither Spring MVC nor WebFlux is present.' },
      { node: 'ctx', text: 'So it creates a plain, non-web application context. No embedded server.', kind: 'ok' },
      { node: 'runner', text: 'After refresh, the runner does the job.', kind: 'ok' },
      { node: 'events', text: 'ApplicationReadyEvent is still published.', kind: 'tx' },
      { node: 'exit', text: 'Nothing keeps the JVM alive, so main returns and the process ends. Exactly right for a job.', kind: 'ok' },
    ],
    outcome: { text: 'Runs the job, then exits', ok: true, facts: [['Force the type', 'spring.main.web-application-type=none'], ['Exit code', 'SpringApplication.exit(ctx)']] },
    code: `// build.gradle: only the core starter
implementation 'org.springframework.boot:spring-boot-starter'

// or force it for a web app used as a CLI tool
spring.main.web-application-type=none`,
  },
  {
    id: 'port', label: 'Port already in use',
    intro: 'Another process already listens on port 8080. The service starts with the default server.port.',
    nodes: [
      { id: 'refresh', label: 'refresh', sub: 'beans created' },
      { id: 'tomcat', label: 'start Tomcat', sub: 'bind :8080' },
      { id: 'analyzer', label: 'FailureAnalyzer', sub: 'explains the error' },
      { id: 'exit', label: 'APPLICATION FAILED TO START' },
      EVENTS,
    ],
    steps: [
      { node: 'refresh', text: 'All singletons are created successfully.' },
      { node: 'tomcat', text: 'Binding port 8080 fails because the port is taken.', kind: 'bad' },
      { node: 'events', text: 'The refresh fails, so ApplicationFailedEvent is published.', kind: 'tx' },
      { node: 'analyzer', text: 'A FailureAnalyzer recognizes the exception and prints a description and an action instead of a raw stack trace.', kind: 'ok' },
      { node: 'exit', text: 'Web server failed to start. Port 8080 was already in use. Action: stop the other process or change server.port.', kind: 'bad' },
    ],
    outcome: { text: 'Port 8080 was already in use', ok: false, facts: [['Fix', 'server.port=8081, or server.port=0 for a random port in tests']] },
    code: `***************************
APPLICATION FAILED TO START
***************************
Description:
Web server failed to start. Port 8080 was already in use.

Action:
Identify and stop the process that's listening on port 8080
or configure this application to listen on another port.`,
  },
  {
    id: 'listener', label: 'Listener as a @Component',
    intro: 'A @Component implements ApplicationListener<ApplicationStartingEvent> to print a message as early as possible.',
    nodes: [
      { id: 'starting', label: 'ApplicationStartingEvent', sub: 'no context yet' },
      { id: 'envprep', label: 'EnvironmentPreparedEvent', sub: 'no context yet' },
      { id: 'beans', label: 'beans created', sub: 'listener exists now' },
      { id: 'fix', label: 'addListeners(...)', sub: 'or spring.factories' },
      EVENTS,
    ],
    steps: [
      { node: 'starting', text: 'The starting event is published before the ApplicationContext exists.' },
      { node: 'envprep', text: 'Same for the environment prepared event. No beans exist, so no bean can receive these.', kind: 'warn' },
      { node: 'beans', text: 'Your @Component listener is created during refresh, long after its event was sent.', kind: 'bad' },
      { node: 'events', text: 'The listener is never called. There is no error, which makes it confusing.', kind: 'tx' },
      { node: 'fix', text: 'Register early listeners with SpringApplication.addListeners, or in META-INF/spring.factories under ApplicationListener.', kind: 'ok' },
    ],
    outcome: { text: 'Listener never called', ok: false, facts: [['Works as @Bean', 'ApplicationStartedEvent, ApplicationReadyEvent'], ['Needs early registration', 'starting, environment prepared']] },
    code: `public static void main(String[] args) {
    var app = new SpringApplication(App.class);
    app.addListeners(new EarlyBannerListener());   // ApplicationStartingEvent
    app.run(args);
}`,
  },
  {
    id: 'lazy', label: 'Lazy initialization',
    intro: 'spring.main.lazy-initialization=true to start faster. PaymentClient has a bad URL in its constructor.',
    nodes: [
      { id: 'refresh', label: 'refresh', sub: 'beans not created yet' },
      { id: 'ready', label: 'ready', sub: 'starts quickly' },
      { id: 'req', label: 'first /pay request' },
      { id: 'create', label: 'create PaymentClient', sub: 'throws' },
      EVENTS,
    ],
    steps: [
      { node: 'refresh', text: 'With lazy initialization, bean definitions are registered but most singletons are not created.' },
      { node: 'ready', text: 'Startup is faster and the app reports ready.', kind: 'ok' },
      { node: 'events', text: 'The broken bean was never created, so startup did not catch it.', kind: 'tx' },
      { node: 'req', text: 'The first request to /pay needs PaymentClient.' },
      { node: 'create', text: 'It is created now and throws. The error reaches a user instead of failing the deploy.', kind: 'bad' },
    ],
    outcome: { text: 'Fails on first request', ok: false, facts: [['Also', 'first requests are slower; memory must still hold every bean'], ['Keep eager', '@Lazy(false) on critical beans']] },
    code: `# application.properties
spring.main.lazy-initialization=true   # faster start, later failures

@Bean
@Lazy(false)                           // always created at startup
PaymentClient paymentClient(...) { ... }`,
  },
];

export const lesson = {
  prefix: 'st',
  description: 'Spring Boot starters and startup explained: what a starter contains, dependency management, the SpringApplication.run sequence, application events, runners, web application type, failure analyzers and lazy initialization.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'A starter is a dependency that pulls in a tested set of libraries for one job, such as spring-boot-starter-webmvc for Spring MVC with Tomcat, or spring-boot-starter-data-jpa for JPA with Hibernate. A starter has no code of its own; the auto-configuration in the jars it brings does the setup.',
      'Startup is what SpringApplication.run() does: prepare the configuration, create the right ApplicationContext, refresh it to create beans and start the web server, call runners, and announce that the app is ready.',
    ],
    how: [
      'Versions come from Spring Boot\'s dependency management, a bill of materials called spring-boot-dependencies. You list starters without versions, and Boot picks versions known to work together. You can still override one when needed.',
      'Official starters are named spring-boot-starter-*. Third-party starters put their own name first, like thirdpartyproject-spring-boot-starter.',
      'In Spring Boot 4, the Spring MVC starter is spring-boot-starter-webmvc, and spring-boot-starter-web is deprecated in its favor. Tests have matching starters, such as spring-boot-starter-webmvc-test.',
      'During run(), events are published in a fixed order: starting, environment prepared, context initialized, prepared, then (after refresh) started, runners, and ready. If anything throws, ApplicationFailedEvent is published instead.',
      'SpringApplication picks the context type from the classpath: servlet if Spring MVC is present, reactive if only WebFlux is present, otherwise a plain non-web context.',
    ],
    terms: [
      ['Starter', 'A dependency descriptor that brings a set of libraries plus their auto-configuration.'],
      ['spring-boot-dependencies', 'The bill of materials that manages versions for hundreds of libraries.'],
      ['ApplicationRunner / CommandLineRunner', 'Beans called once after the context is refreshed and before the app is ready. Use them for startup work.'],
      ['ApplicationReadyEvent', 'Published after the runners. A good moment to start background work that needs a fully started app.'],
      ['FailureAnalyzer', 'Turns a startup exception into a readable description and suggested action.'],
      ['Lazy initialization', 'Create beans when first needed rather than at startup. Faster start, but errors show up later.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// build.gradle
plugins {
    id 'org.springframework.boot' version '4.x.y'
    id 'io.spring.dependency-management' version '...'
}
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
}

@SpringBootApplication
class App {
    public static void main(String[] args) { SpringApplication.run(App.class, args); }

    @Bean
    ApplicationRunner warmUp(PriceCache cache) { return args -> cache.load(); }
}`,
    },
    readMore: [
      { title: 'SpringApplication', url: 'https://docs.spring.io/spring-boot/reference/features/spring-application.html', note: 'Spring Boot reference: events, runners, failure analyzers, lazy init' },
      { title: 'Build systems and starters', url: 'https://docs.spring.io/spring-boot/reference/using/build-systems.html', note: 'Spring Boot reference: dependency management and the list of starters' },
    ],
  },
  sayIt: 'A starter is a curated set of dependencies, with versions managed by Spring Boot\'s bill of materials, and the auto-configuration inside those jars does the actual setup. On startup, SpringApplication prepares the Environment, picks the context type from the classpath, and refreshes the context, which creates the singletons and starts the embedded server. Then it publishes ApplicationStartedEvent, calls the ApplicationRunner and CommandLineRunner beans, and publishes ApplicationReadyEvent. Any exception along the way, including from a runner, fails startup with ApplicationFailedEvent, and a failure analyzer explains the common cases.',
  demoTitle: 'Follow SpringApplication.run()',
  demoIntro: 'Pick a scenario and step through the startup phases and events, including where things go wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Startup scenarios'),
  code: [
    {
      label: 'Versions',
      note: 'Let the bill of materials choose versions. Override one only for a reason, such as a security fix.',
      bad: { title: 'Pinning everything by hand', code: `dependencies {
    implementation 'org.springframework:spring-webmvc:7.0.1'
    implementation 'org.apache.tomcat.embed:tomcat-embed-core:11.0.2'
    implementation 'org.hibernate.validator:hibernate-validator:9.0.0.Final'
    // versions drift apart on the next upgrade
}` },
      good: { title: 'Starter with managed versions', code: `dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
}

// Override one managed version (Gradle, dependency-management plugin)
ext['tomcat.version'] = '11.0.x'` },
    },
    {
      label: 'Startup work',
      note: '@PostConstruct runs while the context is still being built. Work that needs the whole app belongs in a runner or a ready listener.',
      bad: { title: 'Heavy work in @PostConstruct', code: `@Service
class PriceCache {
    @PostConstruct
    void load() {
        // other beans, proxies and the web server may not be ready yet,
        // and a slow call here blocks the whole refresh
        prices = remoteClient.fetchAll();
    }
}` },
      good: { title: 'Runner for required work, ready event for background work', code: `@Bean
ApplicationRunner loadPrices(PriceCache cache) {
    return args -> cache.load();         // startup fails if this fails
}

@EventListener(ApplicationReadyEvent.class)
void warmUp() {
    executor.submit(reportCache::warm);  // optional, after the app is ready
}` },
    },
    {
      label: 'A company starter',
      lang: 'text',
      code: `acme-audit-spring-boot-autoconfigure/
  src/main/java/com/acme/audit/autoconfigure/AuditAutoConfiguration.java
  src/main/java/com/acme/audit/autoconfigure/AuditProperties.java
  src/main/resources/META-INF/spring/
      org.springframework.boot.autoconfigure.AutoConfiguration.imports

acme-audit-spring-boot-starter/          (no code)
  build.gradle:
    api project(':acme-audit-spring-boot-autoconfigure')
    api 'com.acme:audit-client'

Naming: spring-boot-starter-* is reserved for official starters.`,
    },
  ],
  misconceptions: [
    { wrong: 'A starter contains the configuration code.', right: 'A starter is usually just a build file with dependencies. The auto-configuration classes live in other jars that the starter pulls in.' },
    { wrong: 'The web server starts after ApplicationReadyEvent.', right: 'The embedded server starts during the context refresh, before ApplicationStartedEvent. The app can receive requests while runners are still running, which is why readiness only switches after ApplicationReadyEvent.' },
    { wrong: 'Any listener can be a @Component.', right: 'ApplicationStartingEvent and ApplicationEnvironmentPreparedEvent are published before the context exists, so bean listeners never see them. Register those with SpringApplication.addListeners or spring.factories.' },
    { wrong: 'Lazy initialization is a free startup speed-up.', right: 'Configuration errors move from startup to the first request, the first requests are slower, and the heap must still fit all beans. Use it carefully, for example in development.' },
    { wrong: 'An exception in a CommandLineRunner is just logged.', right: 'Runners are part of startup. An exception fails the application with ApplicationFailedEvent and the process exits.' },
  ],
  followUps: [
    { q: 'ApplicationRunner or CommandLineRunner?', a: 'Both run at the same point. CommandLineRunner gets the raw String[] args; ApplicationRunner gets ApplicationArguments with parsed --option=value pairs. Order several runners with @Order.' },
    { q: 'How do you speed up Spring Boot startup?', a: 'Measure first with the startup actuator endpoint or ApplicationStartup. Then remove unused starters, avoid slow work in constructors and @PostConstruct, consider lazy init where errors can wait, and use class data sharing (CDS), AOT processing or a GraalVM native image when startup really matters.' },
    { q: 'How does Kubernetes know the app is ready?', a: 'Boot tracks liveness and readiness. Readiness becomes ACCEPTING_TRAFFIC after ApplicationReadyEvent, and Actuator exposes it at /actuator/health/readiness for the readiness probe.' },
    { q: 'How do you write your own FailureAnalyzer?', a: 'Extend AbstractFailureAnalyzer<YourException>, return a FailureAnalysis with a description and an action, and register it in META-INF/spring.factories under org.springframework.boot.diagnostics.FailureAnalyzer.' },
    { q: 'What decides whether you get Tomcat, Jetty or no server at all?', a: 'The classpath. The webmvc starter brings Tomcat; swap it for Jetty by excluding the Tomcat starter and adding the Jetty one. With no web stack on the classpath, the app type is NONE and no server starts.' },
  ],
  quiz: [
    {
      q: 'When are ApplicationRunner beans called?',
      options: ['Before the context is created', 'After ApplicationStartedEvent and before ApplicationReadyEvent', 'After ApplicationReadyEvent', 'On the first HTTP request'],
      answer: 1,
      explain: 'Runners are the last step of startup. ApplicationReadyEvent is published after all of them have finished.',
    },
    {
      q: 'Why do you usually not write versions next to Spring Boot starters?',
      options: ['Gradle forbids it', 'Starters have no versions', 'Versions are only needed for test dependencies', 'Spring Boot\'s bill of materials manages versions that work together'],
      answer: 3,
      explain: 'spring-boot-dependencies manages the versions. You can still override one when you need to.',
    },
    {
      q: 'A @Component listens for ApplicationStartingEvent. What happens?',
      options: ['It is never called', 'It is called first', 'Startup fails', 'It is called after ApplicationReadyEvent'],
      answer: 0,
      explain: 'That event is published before any bean exists. Register such listeners on SpringApplication or in spring.factories.',
    },
    {
      q: 'Which Spring Boot 4 starter gives you Spring MVC with Tomcat?',
      options: ['spring-boot-starter-tomcat', 'spring-boot-starter-mvc', 'spring-boot-starter-webmvc', 'spring-webmvc-starter'],
      answer: 2,
      explain: 'spring-boot-starter-webmvc. The older spring-boot-starter-web name is deprecated in its favor.',
    },
    {
      q: 'What is the main risk of spring.main.lazy-initialization=true?',
      options: ['More memory at startup', 'Bean errors show up on first use instead of at startup', 'Beans become prototypes', 'The web server starts later'],
      answer: 1,
      explain: 'A misconfigured bean no longer fails the deploy. It fails when the first request needs it.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
