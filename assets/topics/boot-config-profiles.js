// Spring Boot: externalized configuration, profiles and precedence. The demo follows one property key
// through the property sources Boot consults, and shows which value wins and why.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const ENV = { id: 'env', lane: 'side', label: 'Environment', sub: 'first source that has the key wins' };

const SCENARIOS = [
  {
    id: 'precedence', label: 'Who wins: file, env var, argument',
    intro: 'server.port is 8080 in application.yml, the container sets SERVER_PORT=9090, and the start command has --server.port=7070.',
    nodes: [
      { id: 'file', label: 'application.yml', sub: 'server.port: 8080' },
      { id: 'os', label: 'OS environment', sub: 'SERVER_PORT=9090' },
      { id: 'sys', label: 'Java system properties', sub: 'not set' },
      { id: 'cli', label: 'command line', sub: '--server.port=7070' },
      ENV,
    ],
    steps: [
      { node: 'file', text: 'Config data files are low in the order. They hold the defaults you ship.' },
      { node: 'os', text: 'OS environment variables rank above config files. SERVER_PORT maps to server.port.' },
      { node: 'sys', text: 'Java system properties (-Dserver.port) would rank higher still. None here.' },
      { node: 'cli', text: 'Command-line arguments rank above all of these.', kind: 'ok' },
      { node: 'env', text: 'The Environment looks the key up in order of precedence and returns 7070.', kind: 'tx' },
    ],
    outcome: { text: '7070', ok: true, facts: [['Without the argument', '9090'], ['Higher still', 'test properties, @TestPropertySource']] },
    code: `# application.yml          server.port: 8080
# environment              SERVER_PORT=9090
java -jar app.jar --server.port=7070
# -> Tomcat started on port 7070`,
  },
  {
    id: 'profile', label: 'Profile-specific file',
    intro: 'application.yml has spring.datasource.url pointing at localhost. application-prod.yml points at prod-db. The app starts with SPRING_PROFILES_ACTIVE=prod.',
    nodes: [
      { id: 'active', label: 'active profiles', sub: 'prod' },
      { id: 'base', label: 'application.yml', sub: 'url: ...localhost...' },
      { id: 'prod', label: 'application-prod.yml', sub: 'url: ...prod-db...' },
      { id: 'other', label: 'application-dev.yml', sub: 'ignored' },
      ENV,
    ],
    steps: [
      { node: 'active', text: 'Profiles are resolved first: prod is active.' },
      { node: 'base', text: 'The base file is always loaded.' },
      { node: 'prod', text: 'The profile-specific file for prod is loaded too, and it ranks above the base file at the same location.', kind: 'ok' },
      { node: 'other', text: 'Files for profiles that are not active are skipped.' },
      { node: 'env', text: 'spring.datasource.url resolves to the prod-db URL. Keys only in the base file still apply.', kind: 'tx' },
    ],
    outcome: { text: 'prod-db', ok: true, facts: [['Merge rule', 'per key, not per file'], ['Several profiles', 'the last one listed wins']] },
    code: `# application.yml
spring.datasource.url: jdbc:postgresql://localhost/orders

# application-prod.yml
spring.datasource.url: jdbc:postgresql://prod-db/orders

SPRING_PROFILES_ACTIVE=prod java -jar app.jar`,
  },
  {
    id: 'outside', label: 'File next to the jar',
    intro: 'The jar contains application.yml with app.mode=test. Operations put config/application.yml with app.mode=live next to the jar.',
    nodes: [
      { id: 'cp', label: 'classpath:application.yml', sub: 'inside the jar' },
      { id: 'cpc', label: 'classpath:config/', sub: 'not present' },
      { id: 'cwd', label: './application.yml', sub: 'not present' },
      { id: 'cfg', label: './config/application.yml', sub: 'app.mode: live' },
      ENV,
    ],
    steps: [
      { node: 'cp', text: 'Boot searches the classpath root first. That is the lowest location.' },
      { node: 'cpc', text: 'Then the classpath config package.' },
      { node: 'cwd', text: 'Then the current directory.' },
      { node: 'cfg', text: 'Then the config/ directory in the current directory. Later locations override earlier ones.', kind: 'ok' },
      { node: 'env', text: 'app.mode is live: a file outside the jar overrides the one packaged inside it.', kind: 'tx' },
    ],
    outcome: { text: 'Outside file wins', ok: true, facts: [['Also searched', 'config/*/ subdirectories, highest'], ['Point elsewhere', 'spring.config.location / spring.config.additional-location']] },
    code: `/opt/orders/
  orders.jar                 (contains application.yml: app.mode=test)
  config/application.yml     (app.mode=live)

cd /opt/orders && java -jar orders.jar   # app.mode = live`,
  },
  {
    id: 'envvar', label: 'Env var with a dash',
    intro: 'The property is app.retry-count (default 3 in the properties class). Ops sets APP_RETRY_COUNT=5 in the deployment.',
    nodes: [
      { id: 'var', label: 'APP_RETRY_COUNT=5' },
      { id: 'map', label: 'relaxed binding', sub: '_ becomes .' },
      { id: 'key', label: 'app.retry.count', sub: 'not app.retry-count' },
      { id: 'right', label: 'APP_RETRYCOUNT=5', sub: 'dash removed' },
      ENV,
    ],
    steps: [
      { node: 'var', text: 'Environment variables cannot contain dots or dashes on most systems.' },
      { node: 'map', text: 'Boot maps an env var to a property by turning underscores into dots and lowercasing.' },
      { node: 'key', text: 'So APP_RETRY_COUNT means app.retry.count, a different key. Nothing binds it to retryCount.', kind: 'bad' },
      { node: 'env', text: 'app.retry-count is not found anywhere, so the default 3 is used. No error, no warning.', kind: 'tx' },
      { node: 'right', text: 'The rule: replace dots with underscores, remove dashes, uppercase. app.retry-count becomes APP_RETRYCOUNT.', kind: 'ok' },
    ],
    outcome: { text: 'Default 3 used', ok: false, facts: [['Correct name', 'APP_RETRYCOUNT'], ['List index', 'APP_HOSTS_0_=a.example']] },
    code: `@ConfigurationProperties("app")
record AppProperties(@DefaultValue("3") int retryCount) { }

# property            app.retry-count=5
# env var (wrong)     APP_RETRY_COUNT=5   -> app.retry.count
# env var (right)     APP_RETRYCOUNT=5`,
  },
  {
    id: 'import', label: 'Missing imported file',
    intro: 'application.yml has spring.config.import: file:./secrets.yml. On a new machine, secrets.yml does not exist.',
    nodes: [
      { id: 'main', label: 'application.yml', sub: 'spring.config.import' },
      { id: 'file', label: './secrets.yml', sub: 'not found' },
      { id: 'fail', label: 'startup fails', sub: 'ConfigDataLocationNotFoundException' },
      { id: 'opt', label: 'optional:file:./secrets.yml', sub: 'skipped if missing' },
      ENV,
    ],
    steps: [
      { node: 'main', text: 'While loading application.yml, Boot sees the import and tries to load it right away.' },
      { node: 'file', text: 'The file does not exist.', kind: 'warn' },
      { node: 'fail', text: 'Imports are required by default, so startup fails with ConfigDataLocationNotFoundException.', kind: 'bad' },
      { node: 'env', text: 'That is deliberate: a missing secrets file should not silently start an app with no credentials.', kind: 'tx' },
      { node: 'opt', text: 'If the file really is optional, say so with the optional: prefix.', kind: 'ok' },
    ],
    outcome: { text: 'ConfigDataLocationNotFoundException', ok: false, facts: [['Optional import', 'optional:file:./secrets.yml'], ['Also supports', 'configtree: for Kubernetes mounted secrets']] },
    code: `spring:
  config:
    import:
      - file:./secrets.yml                 # required: fails if missing
      - optional:file:./local-overrides.yml
      - optional:configtree:/etc/secrets/  # one file per key`,
  },
  {
    id: 'validated', label: 'Validated properties',
    intro: '@ConfigurationProperties("payments") @Validated record PaymentsProperties(@NotBlank String url, Duration timeout). payments.url is missing in prod.',
    nodes: [
      { id: 'bind', label: 'bind payments.*', sub: 'url = null, timeout = 2s' },
      { id: 'valid', label: '@Validated', sub: '@NotBlank url' },
      { id: 'fail', label: 'APPLICATION FAILED TO START' },
      { id: 'later', label: 'without @Validated', sub: 'NPE on first payment' },
      ENV,
    ],
    steps: [
      { node: 'bind', text: 'Boot binds every payments.* property to the record. timeout: 2s is converted to a Duration.', kind: 'ok' },
      { node: 'valid', text: 'Because the class is @Validated, Bean Validation runs on the bound object. url is null.', kind: 'warn' },
      { node: 'fail', text: 'Binding fails, and a failure analyzer prints: Property: payments.url, Value: null, Reason: must not be blank.', kind: 'bad' },
      { node: 'env', text: 'Failing at startup is what you want: the deploy is stopped before any traffic arrives.', kind: 'tx' },
      { node: 'later', text: 'Without validation, the app would start and fail on the first payment instead.', kind: 'warn' },
    ],
    outcome: { text: 'Startup fails with a clear message', ok: true, facts: [['Needs', 'a Bean Validation provider, e.g. spring-boot-starter-validation'], ['Type errors', 'timeout: abc also fails at startup']] },
    code: `@ConfigurationProperties("payments")
@Validated
public record PaymentsProperties(
        @NotBlank String url,
        @DefaultValue("2s") Duration timeout) { }

Reason: must not be blank   (Property: payments.url, Value: null)`,
  },
];

export const lesson = {
  prefix: 'cf',
  description: 'Spring Boot externalized configuration explained: property source precedence, profile-specific files, config file locations, environment variable mapping, spring.config.import, profile groups, and type-safe @ConfigurationProperties with validation.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'Externalized configuration means the same jar runs everywhere, and only its settings change: database URLs, timeouts, feature switches, credentials. Spring Boot collects settings from many sources into one Environment and lets your code read them by key.',
      'Profiles are named sets of configuration and beans, such as dev, test or prod. Activating a profile loads its files and enables the beans marked with @Profile for it.',
    ],
    how: [
      'Boot reads property sources in a fixed order, and a higher source overrides a lower one key by key. From low to high, the main ones are: default properties, @PropertySource, application files, OS environment variables, Java system properties, SPRING_APPLICATION_JSON, command-line arguments, and test properties.',
      'Among application files, profile-specific files beat the base file, and files outside the jar beat files inside it. If both .properties and .yml exist in the same place, .properties wins.',
      'Files are searched in the classpath root, classpath config/, the current directory, then config/ and its subdirectories in the current directory. Later locations override earlier ones.',
      'Environment variables map to keys by replacing dots with underscores, removing dashes and uppercasing: spring.datasource.url becomes SPRING_DATASOURCE_URL.',
      'Read settings with @ConfigurationProperties for a group of related keys (type-safe, validated, relaxed binding), or @Value("${key}") for a single value.',
    ],
    terms: [
      ['Environment', 'The single view of all property sources and active profiles that Spring uses to resolve keys.'],
      ['Property source', 'One origin of keys and values: a file, env vars, system properties, command-line args.'],
      ['Profile-specific file', 'application-{profile}.yml, loaded only when that profile is active.'],
      ['spring.config.import', 'Pulls more config files or sources in from a file. Missing imports fail startup unless prefixed with optional:.'],
      ['Profile group', 'spring.profiles.group.prod=proddb,prodmq: activating prod also activates the profiles in its group.'],
      ['Relaxed binding', 'app.retry-count, app.retryCount and APP_RETRYCOUNT all bind to the same @ConfigurationProperties field.'],
    ],
    example: {
      title: 'Smallest example',
      code: `# application.yml
payments:
  url: https://pay.example.com
  timeout: 2s
---
spring.config.activate.on-profile: dev
payments.url: http://localhost:9000

@ConfigurationProperties("payments")
public record PaymentsProperties(String url, Duration timeout) { }

@SpringBootApplication
@ConfigurationPropertiesScan
class App { }`,
    },
    readMore: [
      { title: 'Externalized configuration', url: 'https://docs.spring.io/spring-boot/reference/features/external-config.html', note: 'Spring Boot reference: precedence, locations, binding' },
      { title: 'Profiles', url: 'https://docs.spring.io/spring-boot/reference/features/profiles.html', note: 'Spring Boot reference: activation, groups, profile-specific files' },
    ],
  },
  sayIt: 'Spring Boot merges configuration from many sources into one Environment, in a fixed precedence order: command-line arguments beat Java system properties, which beat environment variables, which beat application files. Within files, profile-specific files beat the base file and files outside the jar beat those inside it. I group related settings in a @ConfigurationProperties record with @Validated, so a missing or wrong value fails the deploy at startup instead of on the first request. For secrets I import them with spring.config.import, for example from a Kubernetes config tree, rather than committing them.',
  demoTitle: 'Follow one key through the sources',
  demoIntro: 'Pick a scenario and step through which property sources Boot consults for a key, and which value wins.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Configuration scenarios'),
  code: [
    {
      label: 'Typed settings',
      note: 'One validated record instead of @Value strings scattered across classes.',
      bad: { title: '@Value everywhere', code: `@Service
class PaymentClient {
    @Value("\${payments.url}") String url;
    @Value("\${payments.timeout-ms:2000}") int timeoutMs;
    @Value("\${payments.retries:3}") int retries;
    // typos in keys only show up at run time, no validation
}` },
      good: { title: '@ConfigurationProperties record', code: `@ConfigurationProperties("payments")
@Validated
public record PaymentsProperties(
        @NotBlank String url,
        @DefaultValue("2s") Duration timeout,
        @DefaultValue("3") @Min(0) int retries) { }

@Service
class PaymentClient {
    PaymentClient(PaymentsProperties props) { ... }
}` },
    },
    {
      label: 'Profiles in code',
      note: 'Prefer profiles for configuration values. Use @Profile on beans only when the implementation really differs.',
      bad: { title: 'Checking the profile by hand', code: `@Service
class Mailer {
    @Autowired Environment env;

    void send(Mail m) {
        if (env.matchesProfiles("prod")) smtp.send(m);
        else log.info("would send {}", m);
    }
}` },
      good: { title: 'One bean per profile', code: `interface Mailer { void send(Mail m); }

@Service @Profile("prod")
class SmtpMailer implements Mailer { ... }

@Service @Profile("!prod")
class LoggingMailer implements Mailer { ... }` },
    },
    {
      label: 'Profiles and groups',
      lang: 'yaml',
      code: `# application.yml
spring:
  profiles:
    group:
      prod: [proddb, prodmq]   # activating prod also activates these
    default: local             # used when nothing is active
---
spring:
  config:
    activate:
      on-profile: "prod | staging"
server:
  shutdown: graceful

# Activate:
#   SPRING_PROFILES_ACTIVE=prod
#   java -jar app.jar --spring.profiles.active=prod
# @Profile expressions: "prod", "!prod", "prod & eu", "prod | staging"`,
    },
  ],
  misconceptions: [
    { wrong: 'application-prod.yml replaces application.yml.', right: 'Both are loaded and merged key by key. The profile file only overrides the keys it defines; everything else still comes from the base file.' },
    { wrong: 'Environment variables are the strongest source.', right: 'Java system properties and command-line arguments rank above them, and test properties rank above everything. Config files rank below environment variables.' },
    { wrong: 'APP_RETRY_COUNT sets app.retry-count.', right: 'Underscores become dots, so it means app.retry.count. Remove the dash instead: APP_RETRYCOUNT.' },
    { wrong: 'You can set spring.profiles.active inside application-prod.yml.', right: 'Activation properties are only allowed in non-profile-specific documents. Use profile groups to activate several profiles together.' },
    { wrong: '@Value and @ConfigurationProperties are interchangeable.', right: '@ConfigurationProperties binds a whole group with relaxed names, type conversion, validation and IDE metadata. @Value injects one key and supports SpEL, but checks nothing until it is used.' },
  ],
  followUps: [
    { q: 'How do you keep secrets out of the repository?', a: 'Keep only placeholders in application.yml, and supply real values from environment variables, a mounted Kubernetes secret imported with spring.config.import=optional:configtree:/etc/secrets/, or a secret store such as Vault. Never commit them to profile files.' },
    { q: 'How do you see where a property value came from?', a: 'The Actuator env endpoint shows each key with the property source that supplied it (values are masked by default). Locally, the configprops endpoint shows the bound @ConfigurationProperties beans.' },
    { q: 'What happens if two active profiles set the same key?', a: 'The profile listed last in spring.profiles.active wins, because its file is applied later.' },
    { q: 'How do you override a property in one test?', a: 'With @SpringBootTest(properties = "key=value") or @TestPropertySource, which rank above all normal sources. For values only known at run time, such as a Testcontainers port, use @DynamicPropertySource.' },
    { q: 'Can configuration change without a restart?', a: 'Not by default: properties are bound at startup. Spring Cloud can refresh beans annotated with @RefreshScope, but for most apps a rolling restart with the new config is simpler and safer.' },
  ],
  predict: [
    {
      q: 'application.yml sets server.port: 8080, the environment has SERVER_PORT=9090, and the app is started with --server.port=7070. Which port is used?',
      code: `SERVER_PORT=9090 java -jar app.jar --server.port=7070`,
      options: ['8080', '9090', '7070', 'Startup fails: conflicting values'],
      answer: 2,
      explain: 'Command-line arguments rank above environment variables, which rank above config files.',
    },
    {
      q: 'Both files sit in src/main/resources. What is app.name?',
      code: `# application.properties
app.name=props

# application.yml
app:
  name: yaml`,
      options: ['props', 'yaml', 'Startup fails', 'Whichever file was modified last'],
      answer: 0,
      explain: 'When both formats exist in the same location, .properties takes precedence. Better to stick to one format.',
    },
    {
      q: 'Which value does app.mode get?',
      code: `# application.yml
spring.profiles.active: prod
app.mode: test

# application-prod.yml
app.mode: live

java -jar app.jar --spring.profiles.active=dev`,
      options: ['live', 'Startup fails: no application-dev.yml', 'null', 'test'],
      answer: 3,
      explain: 'The command line overrides spring.profiles.active, so only dev is active. There is no dev file, so app.mode comes from the base file.',
    },
  ],
  quiz: [
    {
      q: 'Which environment variable sets spring.datasource.url?',
      options: ['spring.datasource.url', 'SPRING_DATASOURCE_URL', 'SPRING-DATASOURCE-URL', 'SpringDatasourceUrl'],
      answer: 1,
      explain: 'Dots become underscores, dashes are removed, and the name is uppercased.',
    },
    {
      q: 'Which source has the highest precedence in a running (non-test) application?',
      options: ['application-prod.yml', 'OS environment variables', 'Java system properties', 'Command-line arguments'],
      answer: 3,
      explain: 'Command-line arguments rank above system properties, environment variables and files.',
    },
    {
      q: 'spring.config.import=file:./secrets.yml and the file is missing. What happens?',
      options: ['Startup fails', 'The import is skipped silently', 'An empty file is created', 'Boot waits for the file'],
      answer: 0,
      explain: 'Imports are required unless prefixed with optional:.',
    },
    {
      q: 'You want activating prod to also activate proddb and prodmq. What do you use?',
      options: ['spring.profiles.include in application-prod.yml', '@Profile({"prod","proddb"})', 'spring.profiles.group.prod=proddb,prodmq', 'Three separate --spring.profiles.active flags'],
      answer: 2,
      explain: 'Profile groups expand one profile into several.',
    },
    {
      q: 'What does @Validated on a @ConfigurationProperties class give you?',
      options: ['Encrypted values', 'Startup fails if a bound value breaks a constraint', 'Values are reloaded on change', 'SpEL support'],
      answer: 1,
      explain: 'Bean Validation runs on the bound object, so bad configuration stops the deploy.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
