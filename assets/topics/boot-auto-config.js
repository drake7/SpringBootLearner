// Spring Boot: auto-configuration and @Conditional. The demo follows one auto-configuration class
// (DataSource) through its conditions during startup, and shows when it applies and when it backs off.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const REPORT = { id: 'report', lane: 'side', label: 'Conditions evaluation report', sub: 'run with --debug to print it' };

const SCENARIOS = [
  {
    id: 'default', label: 'Nothing configured',
    intro: 'H2 is on the classpath with the JDBC starter. There is no spring.datasource.url and no DataSource bean of your own.',
    nodes: [
      { id: 'app', label: '@SpringBootApplication', sub: 'your beans first' },
      { id: 'imports', label: 'AutoConfiguration.imports', sub: 'candidate list' },
      { id: 'cls', label: '@ConditionalOnClass', sub: 'DataSource on classpath?' },
      { id: 'miss', label: '@ConditionalOnMissingBean', sub: 'user DataSource?' },
      { id: 'bean', label: 'DataSource bean', sub: 'embedded H2' },
      REPORT,
    ],
    steps: [
      { node: 'app', text: 'Component scanning registers your own beans. Auto-configuration is deferred until after them.' },
      { node: 'imports', text: 'Boot reads META-INF/spring/...AutoConfiguration.imports from every jar and finds DataSourceAutoConfiguration.' },
      { node: 'cls', text: 'The JDBC classes are on the classpath, so the class condition matches.', kind: 'ok' },
      { node: 'miss', text: 'You have not defined a DataSource, so the missing-bean condition matches too.', kind: 'ok' },
      { node: 'bean', text: 'No URL is set but an embedded database (H2) is available, so Boot creates an in-memory DataSource.', kind: 'ok' },
      { node: 'report', text: 'The report lists DataSourceAutoConfiguration under Positive matches, with each condition that passed.', kind: 'tx' },
    ],
    outcome: { text: 'Embedded H2 DataSource', ok: true, facts: [['URL', 'jdbc:h2:mem:...'], ['Data survives restart?', 'no']] },
    code: `// build.gradle
implementation 'org.springframework.boot:spring-boot-starter-jdbc'
runtimeOnly 'com.h2database:h2'

// No spring.datasource.url, no @Bean DataSource:
// Boot configures an in-memory H2 database.`,
  },
  {
    id: 'backoff', label: 'You define a DataSource',
    intro: 'Your @Configuration has its own @Bean DataSource. The same auto-configuration is on the classpath.',
    nodes: [
      { id: 'app', label: '@Configuration', sub: 'your @Bean DataSource' },
      { id: 'imports', label: 'AutoConfiguration.imports' },
      { id: 'cls', label: '@ConditionalOnClass', sub: 'matches' },
      { id: 'miss', label: '@ConditionalOnMissingBean', sub: 'a DataSource exists' },
      { id: 'bean', label: 'your DataSource', sub: 'the only one' },
      REPORT,
    ],
    steps: [
      { node: 'app', text: 'Your configuration is processed first and registers a DataSource bean definition.' },
      { node: 'imports', text: 'Then the auto-configuration candidates are evaluated.' },
      { node: 'cls', text: 'The class condition still matches.', kind: 'ok' },
      { node: 'miss', text: 'A DataSource is already in the bean factory, so the condition fails and Boot\'s DataSource is not created.', kind: 'warn' },
      { node: 'bean', text: 'Your bean is the only DataSource. Auto-configuration backed off.', kind: 'ok' },
      { node: 'report', text: 'The report shows it under Negative matches: found beans of type DataSource.', kind: 'tx' },
    ],
    outcome: { text: 'Your DataSource is used', ok: true, facts: [['Side effect', 'spring.datasource.* no longer applies unless you bind it yourself']] },
    code: `@Configuration
class DbConfig {
    @Bean
    DataSource dataSource() {           // Boot's DataSource backs off
        var ds = new HikariDataSource();
        ds.setJdbcUrl("jdbc:postgresql://db/orders");
        return ds;
    }
}`,
  },
  {
    id: 'nourl', label: 'No URL, no embedded DB',
    intro: 'The JDBC starter is present, but there is no spring.datasource.url and no embedded database on the classpath.',
    nodes: [
      { id: 'imports', label: 'AutoConfiguration.imports' },
      { id: 'cls', label: '@ConditionalOnClass', sub: 'matches' },
      { id: 'miss', label: '@ConditionalOnMissingBean', sub: 'matches' },
      { id: 'url', label: 'spring.datasource.url', sub: 'not set' },
      { id: 'fail', label: 'APPLICATION FAILED TO START' },
      REPORT,
    ],
    steps: [
      { node: 'imports', text: 'DataSourceAutoConfiguration is a candidate.' },
      { node: 'cls', text: 'JDBC classes are present.', kind: 'ok' },
      { node: 'miss', text: 'No DataSource bean of your own.', kind: 'ok' },
      { node: 'url', text: 'Boot needs a URL to build a pooled DataSource, and there is no embedded database to fall back to.', kind: 'warn' },
      { node: 'fail', text: 'Failed to configure a DataSource: \'url\' attribute is not specified and no embedded datasource could be configured.', kind: 'bad' },
      { node: 'report', text: 'Fix: set spring.datasource.url, or exclude the auto-configuration if the app really has no database.', kind: 'tx' },
    ],
    outcome: { text: 'Failed to configure a DataSource', ok: false, facts: [['Fix 1', 'set spring.datasource.url'], ['Fix 2', 'remove the JDBC starter, or exclude the auto-configuration']] },
    code: `***************************
APPLICATION FAILED TO START
***************************
Description:
Failed to configure a DataSource: 'url' attribute is not specified
and no embedded datasource could be configured.`,
  },
  {
    id: 'property', label: '@ConditionalOnProperty',
    intro: 'A bean has @ConditionalOnProperty(name = "app.cache.enabled", havingValue = "true"). The property is not set anywhere.',
    nodes: [
      { id: 'cfg', label: 'CacheConfig', sub: '@ConditionalOnProperty' },
      { id: 'env', label: 'Environment', sub: 'app.cache.enabled = ?' },
      { id: 'miss', label: 'matchIfMissing', sub: 'false by default' },
      { id: 'skip', label: 'bean not created' },
      REPORT,
    ],
    steps: [
      { node: 'cfg', text: 'The condition asks the Environment for app.cache.enabled.' },
      { node: 'env', text: 'The property is not in any source: files, env vars or command line.' },
      { node: 'miss', text: 'matchIfMissing is false by default, so a missing property means no match.', kind: 'warn' },
      { node: 'skip', text: 'The cache bean is not registered. Anything that injects it fails, unless it is optional.', kind: 'bad' },
      { node: 'report', text: 'The report says: @ConditionalOnProperty (app.cache.enabled=true) did not find property \'enabled\'.', kind: 'tx' },
    ],
    outcome: { text: 'Bean not created', ok: false, facts: [['Enable it', 'app.cache.enabled=true'], ['Or default to on', 'matchIfMissing = true']] },
    code: `@Configuration
@ConditionalOnProperty(prefix = "app.cache", name = "enabled",
                       havingValue = "true", matchIfMissing = false)
class CacheConfig {
    @Bean CacheManager cacheManager() { ... }
}`,
  },
  {
    id: 'exclude', label: 'Exclude an auto-configuration',
    intro: '@SpringBootApplication(exclude = DataSourceAutoConfiguration.class), for a service that has the JDBC starter but no database yet.',
    nodes: [
      { id: 'app', label: '@SpringBootApplication', sub: 'exclude = DataSourceAutoConfiguration' },
      { id: 'imports', label: 'AutoConfiguration.imports' },
      { id: 'filter', label: 'exclusion filter', sub: 'removed from candidates' },
      { id: 'start', label: 'app starts', sub: 'no DataSource' },
      REPORT,
    ],
    steps: [
      { node: 'app', text: 'The exclude attribute names the class to leave out.' },
      { node: 'imports', text: 'Boot loads the candidate list as usual.' },
      { node: 'filter', text: 'Excluded classes are removed before any condition is evaluated.', kind: 'ok' },
      { node: 'start', text: 'The app starts without a DataSource.', kind: 'ok' },
      { node: 'report', text: 'The report lists it under Exclusions.', kind: 'tx' },
    ],
    outcome: { text: 'Auto-configuration skipped', ok: true, facts: [['Same with a property', 'spring.autoconfigure.exclude'], ['Class not on classpath?', 'use excludeName with the full name']] },
    code: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)
class App { }

# or in application.properties
spring.autoconfigure.exclude=\\
  org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration`,
  },
  {
    id: 'scanned', label: 'Auto-config picked up by scanning',
    intro: 'A shared library\'s AuditAutoConfiguration sits in com.acme.audit, inside the app\'s base package com.acme. The app also defines its own AuditClient.',
    nodes: [
      { id: 'scan', label: '@ComponentScan com.acme', sub: 'finds AuditAutoConfiguration' },
      { id: 'early', label: 'processed as normal config', sub: 'order not guaranteed' },
      { id: 'miss', label: '@ConditionalOnMissingBean', sub: 'user bean not seen yet' },
      { id: 'two', label: 'two AuditClient beans' },
      { id: 'fail', label: 'NoUniqueBeanDefinitionException' },
      REPORT,
    ],
    steps: [
      { node: 'scan', text: 'Component scanning finds the auto-configuration class because its package is under com.acme.', kind: 'warn' },
      { node: 'early', text: 'It is now handled like any user @Configuration, not deferred until after user beans.', kind: 'warn' },
      { node: 'miss', text: 'When its condition is checked, the app\'s own AuditClient may not be registered yet, so the condition matches.', kind: 'bad' },
      { node: 'two', text: 'Both the library\'s and the app\'s AuditClient are registered.', kind: 'bad' },
      { node: 'fail', text: 'Injection fails: expected single matching bean but found 2.', kind: 'bad' },
      { node: 'report', text: 'Fix: annotate it with @AutoConfiguration, list it in AutoConfiguration.imports, and keep it out of scanned packages.', kind: 'tx' },
    ],
    outcome: { text: 'NoUniqueBeanDefinitionException', ok: false, facts: [['Rule', 'auto-configuration is never the target of component scanning']] },
    code: `No qualifying bean of type 'com.acme.audit.AuditClient' available:
expected single matching bean but found 2: auditClient,customAuditClient`,
  },
];

export const lesson = {
  prefix: 'ac',
  description: 'Spring Boot auto-configuration explained: AutoConfiguration.imports, @ConditionalOnClass, @ConditionalOnMissingBean, @ConditionalOnProperty, back-off, exclusions, the conditions report, and writing your own.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'Auto-configuration is how Spring Boot sets up beans for you based on what is on the classpath and what you have configured. Add the JDBC starter and a database driver, and a DataSource appears. Add the web starter, and an embedded server and Spring MVC appear.',
      'Each piece is an ordinary configuration class guarded by conditions. It is non-invasive: as soon as you define the bean yourself, Boot\'s version backs off.',
    ],
    how: [
      '@SpringBootApplication combines @SpringBootConfiguration, @ComponentScan and @EnableAutoConfiguration.',
      '@EnableAutoConfiguration reads META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports from every jar on the classpath. Each line names one auto-configuration class.',
      'These classes are processed after your own configuration, so their conditions can see the beans you defined.',
      'Each class, and often each @Bean method, has conditions. Typical ones: @ConditionalOnClass (a library is present), @ConditionalOnMissingBean (you have not defined one), @ConditionalOnProperty (a setting is on).',
      'Start the app with --debug to print the conditions evaluation report, which shows what matched, what did not, and why. With Actuator, the conditions endpoint shows the same report.',
    ],
    terms: [
      ['@AutoConfiguration', 'Marks an auto-configuration class. It is a @Configuration with before/after ordering attributes.'],
      ['AutoConfiguration.imports', 'The file in META-INF/spring that lists auto-configuration classes. It replaced spring.factories for this purpose.'],
      ['@ConditionalOnClass', 'Matches when the named classes are on the classpath. Used so that auto-configuration only runs when its library is present.'],
      ['@ConditionalOnMissingBean', 'Matches only when no bean of that type is already in the bean factory. This is what makes Boot back off.'],
      ['@ConditionalOnProperty', 'Matches when a property has a given value. matchIfMissing decides what happens when it is not set.'],
      ['Back off', 'Boot skips its own bean because you provided one.'],
    ],
    example: {
      title: 'Smallest example: your own auto-configuration',
      code: `@AutoConfiguration
@ConditionalOnClass(AuditClient.class)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean          // apps can override it
    AuditClient auditClient(AuditProperties props) {
        return new AuditClient(props.url());
    }
}

// src/main/resources/META-INF/spring/
//   org.springframework.boot.autoconfigure.AutoConfiguration.imports
com.acme.audit.autoconfigure.AuditAutoConfiguration`,
    },
    readMore: [
      { title: 'Auto-configuration', url: 'https://docs.spring.io/spring-boot/reference/using/auto-configuration.html', note: 'Spring Boot reference: replacing and disabling it' },
      { title: 'Creating your own auto-configuration', url: 'https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html', note: 'Spring Boot reference: conditions, imports file, starters' },
      { title: 'Condition annotations', url: 'https://docs.spring.io/spring-boot/api/java/org/springframework/boot/autoconfigure/condition/package-summary.html', note: 'Spring Boot API' },
    ],
  },
  sayIt: 'Auto-configuration is a list of ordinary configuration classes, registered in AutoConfiguration.imports and loaded by @EnableAutoConfiguration after my own configuration. Each one is guarded by conditions: @ConditionalOnClass so it only runs when the library is present, @ConditionalOnMissingBean so it backs off when I define my own bean, and @ConditionalOnProperty for feature switches. When something is configured unexpectedly, I start with --debug and read the conditions evaluation report, and I exclude a class with the exclude attribute or spring.autoconfigure.exclude.',
  demoTitle: 'Follow one auto-configuration',
  demoIntro: 'Pick a scenario and step through the conditions DataSourceAutoConfiguration, or your own auto-configuration, goes through at startup.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Auto-configuration scenarios'),
  code: [
    {
      label: 'Override, keep properties',
      note: 'Defining your own bean turns off Boot\'s binding of spring.datasource.*. Bind the properties yourself if you still want them.',
      bad: { title: 'Hard-coded bean', code: `@Bean
DataSource dataSource() {
    var ds = new HikariDataSource();
    ds.setJdbcUrl("jdbc:postgresql://db/orders");
    ds.setMaximumPoolSize(10);
    return ds;   // spring.datasource.hikari.* is now ignored
}` },
      good: { title: 'Own bean, still bound to properties', code: `@Bean
@ConfigurationProperties("spring.datasource.hikari")
HikariDataSource dataSource(DataSourceProperties props) {
    return props.initializeDataSourceBuilder()
        .type(HikariDataSource.class)
        .build();   // url from spring.datasource.*, pool from .hikari.*
}` },
    },
    {
      label: 'Conditions on @Bean methods',
      note: 'A class-level @ConditionalOnClass prevents loading. On a @Bean method, the class holding it is already loaded.',
      bad: { title: 'Optional type in a method signature', code: `@AutoConfiguration
public class MetricsAutoConfiguration {

    @Bean
    @ConditionalOnClass(name = "io.micrometer.core.instrument.MeterRegistry")
    MeterBinder auditMetrics(MeterRegistry registry) { ... }
    // the method signature mentions MeterRegistry: if it is
    // missing, loading this class can fail anyway
}` },
      good: { title: 'Nested configuration class', code: `@AutoConfiguration
public class MetricsAutoConfiguration {

    @Configuration(proxyBeanMethods = false)
    @ConditionalOnClass(MeterRegistry.class)
    static class MicrometerConfig {
        @Bean
        MeterBinder auditMetrics(MeterRegistry registry) { ... }
    }
}` },
    },
    {
      label: 'Common conditions',
      lang: 'java',
      code: `@ConditionalOnClass(ObjectMapper.class)            // library present
@ConditionalOnMissingClass("com.acme.Legacy")       // library absent
@ConditionalOnBean(DataSource.class)                // some bean exists
@ConditionalOnMissingBean                           // no bean of the @Bean's type
@ConditionalOnSingleCandidate(DataSource.class)     // exactly one, or one @Primary
@ConditionalOnProperty(name = "app.audit.enabled", havingValue = "true")
@ConditionalOnWebApplication(type = Type.SERVLET)   // servlet web app
@ConditionalOnResource(resources = "classpath:audit.yml")

// Ordering between auto-configurations
@AutoConfiguration(after = DataSourceAutoConfiguration.class)

// See what happened at startup
//   java -jar app.jar --debug
//   GET /actuator/conditions`,
    },
  ],
  misconceptions: [
    { wrong: 'Auto-configuration is magic that you cannot control.', right: 'It is a list of ordinary @Configuration classes with conditions. You can read them, see why each one matched in the conditions report, override any bean, or exclude a class.' },
    { wrong: 'If I define my own bean, Boot\'s properties still configure it.', right: 'Once your bean makes the auto-configuration back off, Boot no longer binds spring.datasource.* (or similar) to anything. Bind them yourself with @ConfigurationProperties if you need them.' },
    { wrong: 'spring.factories is where you register auto-configuration.', right: 'Since Spring Boot 3.0, auto-configuration classes are listed in META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports. spring.factories is still used for other things, but not for this.' },
    { wrong: 'Putting an auto-configuration class where component scanning finds it is harmless.', right: 'It is then processed as a normal configuration, in no guaranteed order, so @ConditionalOnMissingBean can run before your beans exist. Auto-configuration should only be loaded through the imports file.' },
    { wrong: '@ConditionalOnMissingBean checks the whole application.', right: 'It only sees bean definitions registered so far. That is why auto-configuration runs after user configuration, and why ordering between auto-configurations uses before and after.' },
  ],
  followUps: [
    { q: 'How do you find out why a bean was or was not auto-configured?', a: 'Start the app with --debug (or debug=true) to print the conditions evaluation report, with positive matches, negative matches and exclusions. With Actuator, /actuator/conditions returns the same data as JSON.' },
    { q: 'How would you build a starter for a company library?', a: 'Two parts: an autoconfigure module with @AutoConfiguration classes, @ConfigurationProperties and the AutoConfiguration.imports file, and a starter module that only pulls in the library and the autoconfigure module. Every bean gets @ConditionalOnMissingBean so apps can override it.' },
    { q: 'Why can @ConditionalOnBean give different results depending on order?', a: 'Both depend on what has been registered when they are evaluated. In auto-configuration, use @AutoConfiguration(after = ...) so the classes that register the beans you check are processed first.' },
    { q: 'How do you test an auto-configuration?', a: 'With ApplicationContextRunner: give it your auto-configuration, add user configuration or properties per test, and assert that the context has, or does not have, a bean. It starts fast and needs no full application.' },
    { q: 'How do you turn off one auto-configuration?', a: 'With @SpringBootApplication(exclude = X.class), excludeName with the full class name if X is not on the classpath, or the spring.autoconfigure.exclude property, which also works per profile.' },
  ],
  review: [
    {
      title: 'Pool size setting does nothing',
      brief: 'Under load the order service runs out of database connections. The team raised the pool size in application.yml, redeployed, and nothing changed.',
      evidence: [
        { label: 'application.yml', lang: 'yaml', code: `spring:
  datasource:
    url: jdbc:postgresql://db/orders
    hikari:
      maximum-pool-size: 40` },
        { label: 'DbConfig.java', code: `@Configuration
class DbConfig {
  @Bean
  DataSource dataSource() {
    var ds = new HikariDataSource();
    ds.setJdbcUrl("jdbc:postgresql://db/orders");
    ds.setUsername(System.getenv("DB_USER"));
    ds.setPassword(System.getenv("DB_PASS"));
    return ds;
  }
}` },
        { label: 'Startup log', lang: 'log', code: `HikariPool-1 - configuration:
maximumPoolSize................10` },
      ],
      diagnosis: {
        prompt: 'Why is the pool still 10?',
        options: [
          { text: 'The custom DataSource bean made DataSourceAutoConfiguration back off, so nothing binds spring.datasource.hikari.* to it. Hikari\'s default of 10 is used.', points: 50, why: 'Right. Properties only apply to the beans Boot creates, or to beans you bind yourself.' },
          { text: 'The YAML key is wrong; it should be maxPoolSize.', points: 10, why: 'Boot uses relaxed binding and the key is correct. The binding never happens at all.' },
          { text: 'The database limits connections to 10.', points: 5, why: 'The log shows the pool itself is configured with 10, before any connection is made.' },
          { text: 'application.yml is not on the classpath in production.', points: 15, why: 'Possible in theory, but the url property works the same way, and the hard-coded bean explains the 10 directly.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Delete the custom bean and let Boot build the DataSource from spring.datasource.*, with credentials from environment variables.', points: 50, why: 'Best. Less code, and every pool setting is configurable again.' },
          { text: 'Keep the bean but bind it: @ConfigurationProperties("spring.datasource.hikari") and build it from DataSourceProperties.', points: 40, why: 'Good when you really need a custom bean. The properties apply again.' },
          { text: 'Call ds.setMaximumPoolSize(40) in the bean.', points: 15, why: 'Works today, but the next change needs a code release again.' },
          { text: 'Add @Primary to the bean.', points: 0, why: 'There is only one DataSource. @Primary does not bind properties.' },
        ],
      },
      explain: 'Auto-configuration is non-invasive: your bean wins. The price is that Boot\'s property binding for that bean goes away too, unless you bind it yourself.',
    },
    {
      title: 'Orders vanish after every restart',
      brief: 'A new service passed every test and was deployed. Users report that their orders disappear whenever the pod restarts.',
      evidence: [
        { label: 'build.gradle', code: `dependencies {
  implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
  runtimeOnly 'org.postgresql:postgresql'
  runtimeOnly 'com.h2database:h2'      // added for local testing
}` },
        { label: 'application-prod.yml', lang: 'yaml', code: `spring:
  datasource:
    ur1: jdbc:postgresql://db/orders   # typo: ur1
    username: orders` },
        { label: 'Startup log', lang: 'log', code: `HikariPool-1 - Added connection conn0: url=jdbc:h2:mem:3f9c1d user=SA` },
      ],
      diagnosis: {
        prompt: 'What happened?',
        options: [
          { text: 'The url property is misspelled, so no URL is set. H2 is on the runtime classpath, so Boot configured an in-memory embedded database.', points: 50, why: 'Right. The log shows jdbc:h2:mem, and in-memory data is lost on restart.' },
          { text: 'Postgres is rolling back every transaction.', points: 10, why: 'The log shows the app is not connected to Postgres at all.' },
          { text: 'Hibernate ddl-auto drops the tables on start.', points: 20, why: 'That would also lose data, but the H2 URL in the log points to the real cause.' },
          { text: 'The prod profile is not active.', points: 15, why: 'Possible, but even with it active the typo leaves no URL. Check the report and the log first.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Fix the key to url, move H2 to testRuntimeOnly, and add a startup check that fails if the JDBC URL is not the expected database.', points: 50, why: 'Best. Production cannot fall back to an embedded database again.' },
          { text: 'Fix the typo only.', points: 30, why: 'Fixes this incident, but the next missing property silently does the same thing.' },
          { text: 'Exclude DataSourceAutoConfiguration in production.', points: 5, why: 'Then there is no DataSource at all and the app cannot start.' },
          { text: 'Set spring.jpa.hibernate.ddl-auto=none.', points: 0, why: 'Unrelated: the data lives in memory regardless.' },
        ],
      },
      explain: 'Auto-configuration does its best with what it finds. An embedded database on the runtime classpath is a valid fallback, so keep test-only databases out of the production classpath.',
    },
    {
      title: 'Shared library breaks startup',
      brief: 'The platform team released a shared audit library with auto-configuration. One app that defines its own AuditClient now fails to start; other apps are fine.',
      evidence: [
        { label: 'Startup log', lang: 'log', code: `Parameter 0 of constructor in com.acme.orders.OrderService
required a single bean, but 2 were found:
  - auditClient: defined by method 'auditClient' in AuditAutoConfiguration
  - customAuditClient: defined by method 'customAuditClient' in OrdersConfig` },
        { label: 'Packages', lang: 'text', code: `com.acme.orders.OrdersApplication     // @SpringBootApplication
com.acme.audit.AuditAutoConfiguration // in the library jar
  @Configuration                       // not @AutoConfiguration
  @Bean @ConditionalOnMissingBean AuditClient auditClient()

META-INF/spring/...AutoConfiguration.imports   // missing in the jar` },
      ],
      diagnosis: {
        prompt: 'Why did @ConditionalOnMissingBean not back off?',
        options: [
          { text: 'The library class is found by component scanning (com.acme.audit is under com.acme), so it runs as normal configuration, possibly before OrdersConfig registers its AuditClient.', points: 50, why: 'Right. Only real auto-configuration is guaranteed to run after user configuration.' },
          { text: '@ConditionalOnMissingBean does not work on @Bean methods.', points: 10, why: 'It does, and it is the usual place for it. The problem is when it is evaluated.' },
          { text: 'The two beans have different names, so Spring treats them as different types.', points: 15, why: 'Names differ, but both are AuditClient, which is why injection by type finds two.' },
          { text: 'The app is on an old Spring Boot version.', points: 5, why: 'Other apps are fine with the same version. The package layout is the difference.' },
        ],
      },
      fix: {
        prompt: 'What should the library do?',
        options: [
          { text: 'Use @AutoConfiguration, register the class in AutoConfiguration.imports, and move it to a package apps do not scan, such as com.acme.audit.autoconfigure.', points: 50, why: 'Best. It is then always processed after the app\'s own beans, so it backs off as intended.' },
          { text: 'Ask the app to add @Primary to its own AuditClient.', points: 25, why: 'It starts, but two clients are still created, and every app with an override needs the workaround.' },
          { text: 'Ask the app to exclude the library class from scanning.', points: 20, why: 'Works for one app, but the library is still wrong for everyone else.' },
          { text: 'Remove @ConditionalOnMissingBean.', points: 0, why: 'That makes it impossible to override the client at all.' },
        ],
      },
      explain: 'Conditions on beans depend on evaluation order. Auto-configuration is deferred until after user configuration only when it is loaded through the imports file, never through component scanning.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
