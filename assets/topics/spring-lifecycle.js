// Spring core: bean lifecycle and BeanPostProcessor. The demo walks one singleton through creation,
// initialization, proxying and shutdown, plus the traps that come from the order of those phases.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const PHASES = [
  { id: 'inst', label: 'Instantiate', sub: 'constructor runs' },
  { id: 'inject', label: 'Populate', sub: 'field and setter injection' },
  { id: 'before', label: 'Before init', sub: 'Aware, BPP before, @PostConstruct' },
  { id: 'init', label: 'Init methods', sub: 'afterPropertiesSet, initMethod' },
  { id: 'after', label: 'After init', sub: 'BPP after: proxies made here' },
  { id: 'ctx', lane: 'side', label: 'ApplicationContext', sub: 'caches the bean; runs shutdown callbacks' },
];

const SCENARIOS = [
  {
    id: 'full', label: 'Full lifecycle',
    intro: 'PriceCache uses every callback. Follow one singleton from constructor to shutdown.',
    nodes: PHASES,
    steps: [
      { node: 'ctx', text: 'Before any bean exists, BeanFactoryPostProcessors may edit bean definitions (for example, resolving ${...} placeholders).', kind: 'tx' },
      { node: 'inst', text: 'Calls the constructor, passing constructor-injected dependencies.' },
      { node: 'inject', text: 'Sets @Autowired fields and setters.' },
      { node: 'before', text: 'Aware callbacks (setBeanName, setApplicationContext), then every BeanPostProcessor\'s postProcessBeforeInitialization. One of them runs @PostConstruct.' },
      { node: 'init', text: 'InitializingBean.afterPropertiesSet(), then the @Bean(initMethod = ...) method if there is one.' },
      { node: 'after', text: 'postProcessAfterInitialization. This is where AOP wraps the bean in a proxy if it needs one.', kind: 'tx' },
      { node: 'ctx', text: 'The (possibly proxied) bean is cached and injected. Later: ContextRefreshedEvent, runners, ApplicationReadyEvent.', kind: 'ok' },
      { node: 'ctx', text: 'On shutdown, in reverse dependency order: @PreDestroy, then DisposableBean.destroy(), then the destroy method.', kind: 'ok' },
    ],
    outcome: { text: 'Bean ready, then cleanly destroyed', ok: true, facts: [['Init order', '@PostConstruct → afterPropertiesSet → initMethod'], ['Destroy order', '@PreDestroy → destroy() → destroyMethod']] },
    code: `@Component
class PriceCache implements InitializingBean, DisposableBean {
  private final PriceClient client;

  PriceCache(PriceClient client) {   // 1. constructor
    this.client = client;
  }

  @PostConstruct
  void warmUp() { /* 2. dependencies are set */ }

  @Override
  public void afterPropertiesSet() { /* 3. */ }

  @PreDestroy
  void flush() { /* first on shutdown */ }

  @Override
  public void destroy() { /* then this */ }
}`,
  },
  {
    id: 'npe', label: 'Field used in constructor',
    intro: 'ReportService uses a field-injected dependency inside its constructor.',
    nodes: PHASES,
    steps: [
      { node: 'inst', text: 'The constructor runs and calls templates.load("daily").' },
      { node: 'inject', text: 'Field injection only happens in this later phase, so inside the constructor templates is still null.', kind: 'bad' },
      { node: 'ctx', text: 'NullPointerException inside the constructor becomes BeanCreationException, and startup fails.', kind: 'bad' },
    ],
    outcome: { text: 'BeanCreationException (NullPointerException)', ok: false, facts: [['Fix', 'constructor injection, or move the work to @PostConstruct']] },
    code: `@Service
class ReportService {
  @Autowired
  private TemplateStore templates;   // set AFTER the constructor

  ReportService() {
    templates.load("daily");           // NullPointerException
  }
}
// Fix: take TemplateStore as a constructor parameter.`,
  },
  {
    id: 'tx', label: '@Transactional in @PostConstruct',
    intro: 'SeedData calls its own @Transactional method from @PostConstruct to insert reference data.',
    nodes: PHASES,
    steps: [
      { node: 'inst', text: 'Builds the plain SeedData object.' },
      { node: 'inject', text: 'Injects the repository.' },
      { node: 'before', text: '@PostConstruct runs on the raw object, and calls this.seed().', kind: 'warn' },
      { node: 'before', text: 'No proxy exists yet, and this.seed() would skip it anyway. The inserts run with no transaction, each one auto-committed.', kind: 'bad' },
      { node: 'after', text: 'Only now is the transactional proxy created, too late for the seed.', kind: 'tx' },
      { node: 'ctx', text: 'If the third insert fails, the first two stay in the database.', kind: 'bad' },
    ],
    outcome: { text: 'Seed runs without a transaction', ok: false, facts: [['Fix', 'ApplicationReadyEvent listener on another bean, or TransactionTemplate']] },
    code: `@Component
class SeedData {
  @PostConstruct
  void init() { seed(); }   // runs before the proxy exists

  @Transactional
  public void seed() { /* inserts: NOT transactional here */ }
}

// Better: run it when the app is ready, through a proxy.
@Component
class Seeder {
  private final SeedService seed;   // @Transactional bean
  Seeder(SeedService seed) { this.seed = seed; }

  @EventListener(ApplicationReadyEvent.class)
  void run() { seed.seed(); }
}`,
  },
  {
    id: 'bpp', label: 'BeanPostProcessor proxy',
    intro: 'A custom TimingPostProcessor wraps every @Timed bean in a JDK proxy that logs how long calls take.',
    nodes: PHASES,
    steps: [
      { node: 'ctx', text: 'BeanPostProcessors are themselves beans. Spring creates them first, before ordinary beans.', kind: 'tx' },
      { node: 'inst', text: 'Builds the PricingService object.' },
      { node: 'inject', text: 'Injects its dependencies.' },
      { node: 'before', text: 'TimingPostProcessor\'s before-hook returns the bean unchanged.' },
      { node: 'init', text: 'Init callbacks run on the real object.' },
      { node: 'after', text: 'The after-hook returns a proxy instead of the bean. From now on Spring treats the proxy as "the bean".', kind: 'tx' },
      { node: 'ctx', text: 'Every class that injects PricingService gets the proxy, which logs timings and forwards to the real object.', kind: 'ok' },
    ],
    outcome: { text: 'Callers receive the proxy', ok: true, facts: [['Same mechanism as', '@Transactional, @Async, @Cacheable']] },
    code: `@Component
class TimingPostProcessor implements BeanPostProcessor {
  @Override
  public Object postProcessAfterInitialization(Object bean, String name) {
    if (!bean.getClass().isAnnotationPresent(Timed.class)) return bean;
    return Proxy.newProxyInstance(
        bean.getClass().getClassLoader(),
        bean.getClass().getInterfaces(),
        (proxy, method, args) -> {
          long t = System.nanoTime();
          try { return method.invoke(bean, args); }
          finally { log(name, method, System.nanoTime() - t); }
        });
  }
}`,
  },
  {
    id: 'early', label: 'BPP with dependencies',
    intro: 'A @Configuration class declares an AuditPostProcessor @Bean that needs AuditRepository, without static.',
    nodes: [
      { id: 'cfg', label: 'AuditConfig', sub: 'must be created to call its @Bean method' },
      { id: 'bpp', label: 'AuditPostProcessor', sub: 'needs AuditRepository' },
      { id: 'repo', label: 'AuditRepository', sub: 'created too early' },
      { id: 'warn', label: 'Startup log', sub: 'INFO warnings' },
      { id: 'ctx', lane: 'side', label: 'Post-processor registration', sub: 'happens before normal beans' },
    ],
    steps: [
      { node: 'ctx', text: 'Spring registers BeanPostProcessors before creating ordinary beans.', kind: 'tx' },
      { node: 'cfg', text: 'The @Bean method is not static, so the whole AuditConfig instance must be created first.', kind: 'warn' },
      { node: 'bpp', text: 'Creating AuditPostProcessor needs an AuditRepository.' },
      { node: 'repo', text: 'AuditRepository (and everything it depends on) is created now, while not all post-processors are registered yet.', kind: 'warn' },
      { node: 'warn', text: 'Log: "Bean \'auditRepository\' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)". Its @Transactional may silently not apply.', kind: 'bad' },
    ],
    outcome: { text: 'Early beans miss auto-proxying', ok: false, facts: [['Fix', 'static @Bean method + ObjectProvider / @Lazy dependency']] },
    code: `@Configuration
class AuditConfig {
  // static: Spring can call it without creating AuditConfig.
  // ObjectProvider: the repository is looked up later, not now.
  @Bean
  static AuditPostProcessor auditPostProcessor(
      ObjectProvider<AuditRepository> repo) {
    return new AuditPostProcessor(repo);
  }
}`,
  },
];

export const lesson = {
  prefix: 'lc',
  description: 'Spring bean lifecycle: constructor, injection, Aware callbacks, @PostConstruct, afterPropertiesSet, BeanPostProcessor proxies, shutdown order, and the traps each phase creates.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'The bean lifecycle is the fixed sequence Spring goes through for every bean: create the object, inject its dependencies, initialize it, possibly wrap it in a proxy, hand it out, and finally destroy it when the context closes.',
      'Spring gives you hooks at each phase. @PostConstruct and @PreDestroy are the everyday ones. A BeanPostProcessor is the powerful one: it sees every bean and can even replace it, which is how @Transactional, @Async and @Cacheable proxies are created.',
    ],
    how: [
      'BeanFactoryPostProcessors run first and can change bean definitions, before any bean exists.',
      'For each singleton: the constructor runs, then field and setter injection.',
      'Aware callbacks run, then each BeanPostProcessor\'s before-initialization hook. @PostConstruct is called from one of these hooks.',
      'Init methods run: InitializingBean.afterPropertiesSet(), then any custom init method.',
      'Each BeanPostProcessor\'s after-initialization hook runs. Whatever it returns, possibly a proxy, becomes the bean everyone gets.',
      'When the context closes, singletons are destroyed in reverse dependency order: @PreDestroy, then DisposableBean.destroy(), then any custom destroy method. Prototypes are not destroyed by Spring.',
    ],
    terms: [
      ['@PostConstruct / @PreDestroy', 'Jakarta annotations for "run after injection" and "run before destruction". Processed by Spring\'s CommonAnnotationBeanPostProcessor.'],
      ['InitializingBean / DisposableBean', 'Spring interfaces with the same purpose. They tie your class to Spring, so annotations are usually preferred.'],
      ['BeanPostProcessor (BPP)', 'A hook called for every bean before and after initialization. It may return a different object, such as a proxy.'],
      ['BeanFactoryPostProcessor', 'A hook that edits bean definitions before beans are created. It never sees bean instances.'],
      ['Aware interfaces', 'BeanNameAware, ApplicationContextAware and so on. They let a bean receive container objects. Rarely needed in modern code.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Component
class ConnectionWarmer {
  private final DataSource ds;

  ConnectionWarmer(DataSource ds) { this.ds = ds; }

  @PostConstruct
  void warm() throws SQLException {
    try (var c = ds.getConnection()) { /* ping */ }
  }

  @PreDestroy
  void bye() { /* release anything we opened */ }
}`,
    },
    readMore: [
      { title: 'Lifecycle callbacks (customizing the nature of a bean)', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html', note: 'Spring reference' },
      { title: 'Container extension points (BeanPostProcessor)', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html', note: 'Spring reference' },
      { title: '@PostConstruct and @PreDestroy', url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/postconstruct-and-predestroy-annotations.html', note: 'Spring reference' },
      { title: 'BeanPostProcessor Javadoc', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/beans/factory/config/BeanPostProcessor.html', note: 'both hooks' },
    ],
  },
  sayIt: 'Spring creates a bean, injects it, runs the Aware callbacks and the BeanPostProcessor before-hooks, which include @PostConstruct, then afterPropertiesSet and any init method, then the after-hooks. The after-hook is where proxies for @Transactional or @Async are created, so @PostConstruct always runs on the raw object without them. On shutdown it calls @PreDestroy, then destroy(), then the destroy method, and it never destroys prototype beans.',
  demoTitle: 'Follow one bean through its life',
  demoIntro: 'Pick a scenario, then step through the phases in order. The bar underneath is the container itself.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Bean lifecycle scenarios'),
  code: [
    {
      label: 'Init in constructor',
      bad: { title: 'Field is null in the constructor', code: `@Service
class ReportService {
  @Autowired
  private TemplateStore templates;

  ReportService() {
    templates.load("daily"); // NPE
  }
}` },
      good: { title: 'Inject through the constructor', code: `@Service
class ReportService {
  private final TemplateStore templates;

  ReportService(TemplateStore templates) {
    this.templates = templates;
    templates.load("daily"); // safe
  }
}` },
    },
    {
      label: '@Bean init and destroy',
      lang: 'java',
      code: `@Configuration
class ClientConfig {
  // For third-party classes you can't annotate.
  @Bean(initMethod = "start", destroyMethod = "stop")
  FtpClient ftp() {
    return new FtpClient("ftp.example.com");
  }
  // destroyMethod defaults to "(inferred)": a public
  // close() or shutdown() method is called for you.
}`,
    },
    {
      label: 'Run after startup',
      lang: 'java',
      code: `@Component
class StartupTasks implements ApplicationRunner {
  private final CacheLoader loader;   // a proxied bean

  StartupTasks(CacheLoader loader) { this.loader = loader; }

  // Runs once the context is fully started:
  // every proxy exists and the app can take traffic
  // right after ApplicationReadyEvent.
  @Override
  public void run(ApplicationArguments args) {
    loader.preload();
  }
}`,
    },
  ],
  misconceptions: [
    { wrong: '@PostConstruct runs before dependencies are injected.', right: 'It runs after the constructor and after all field and setter injection, so every dependency is available. That is the reason it exists.' },
    { wrong: '@Transactional and @Async work inside @PostConstruct.', right: 'Proxies are created in postProcessAfterInitialization, after @PostConstruct. The init method runs on the raw object, so those annotations have no effect there. Use ApplicationReadyEvent or an ApplicationRunner that calls the bean through its proxy.' },
    { wrong: 'A BeanPostProcessor processes bean definitions.', right: 'That is a BeanFactoryPostProcessor. A BeanPostProcessor works on bean instances, before and after their initialization, and may replace them with another object.' },
    { wrong: 'Spring calls @PreDestroy on every bean at shutdown.', right: 'Only on beans it still manages: singletons, and scoped beans when their scope ends. Prototype beans are handed over and never destroyed by the container.' },
    { wrong: 'The order of init callbacks does not matter.', right: 'It is fixed: @PostConstruct, then afterPropertiesSet(), then the custom init method. Destroy follows the same pattern: @PreDestroy, then destroy(), then the custom destroy method.' },
  ],
  followUps: [
    { q: 'Why should a @Bean method that returns a BeanPostProcessor be static?', a: 'Post-processors are created before ordinary beans. If the method is not static, Spring has to create the whole @Configuration instance first, and anything it injects is created too early, before all post-processors are registered. Those beans can miss auto-proxying, and Spring logs a "not eligible for getting processed by all BeanPostProcessors" message.' },
    { q: 'What is the difference between @PostConstruct and an ApplicationRunner?', a: '@PostConstruct runs while the context is still starting, once that one bean is injected, and on the raw object. An ApplicationRunner (or CommandLineRunner) runs once, after the whole context has started and every proxy exists. Long or transactional startup work belongs in a runner or an ApplicationReadyEvent listener.' },
    { q: 'How does Spring decide the shutdown order?', a: 'It destroys beans in reverse order of their dependencies: if A depends on B, A is destroyed first, so B is still usable in A\'s @PreDestroy. @DependsOn adds extra ordering. SmartLifecycle beans are stopped by phase before destruction starts.' },
    { q: 'What is SmartInitializingSingleton for?', a: 'Its afterSingletonsInstantiated() runs once, after every non-lazy singleton has been created. It is useful for setup that needs other beans to be fully ready, without waiting for the whole context refresh to finish.' },
    { q: 'What happens to @PreDestroy if the JVM is killed?', a: 'Spring Boot registers a JVM shutdown hook, so SIGTERM or System.exit runs the context close and the destroy callbacks. kill -9 or a crash skips them, so never rely on @PreDestroy for anything that must happen, such as saving data.' },
  ],
  predict: [
    {
      q: 'Clock is a bean. The context starts, then is closed. What is printed?',
      code: `@Component
class Cache implements InitializingBean, DisposableBean {
  @Autowired Clock clock;

  Cache() {
    System.out.println("ctor " + (clock != null));
  }

  @PostConstruct
  void warm() { System.out.println("postConstruct"); }

  public void afterPropertiesSet() {
    System.out.println("afterPropertiesSet");
  }

  @PreDestroy
  void flush() { System.out.println("preDestroy"); }

  public void destroy() { System.out.println("destroy"); }
}`,
      options: ['ctor true\npostConstruct\nafterPropertiesSet\npreDestroy\ndestroy', 'ctor false\nafterPropertiesSet\npostConstruct\ndestroy\npreDestroy', 'ctor false\npostConstruct\nafterPropertiesSet\npreDestroy\ndestroy', 'ctor false\npostConstruct\nafterPropertiesSet\ndestroy\npreDestroy'],
      answer: 2,
      explain: 'The field is set after the constructor, so it prints false. Init order is @PostConstruct then afterPropertiesSet, and destroy order is @PreDestroy then destroy().',
    },
    {
      q: 'Probe is a BeanPostProcessor. Svc implements InitializingBean. What is printed while the context starts?',
      code: `@Component
class Probe implements BeanPostProcessor {
  public Object postProcessBeforeInitialization(Object b, String n) {
    if (n.equals("svc")) System.out.println("before");
    return b;
  }
  public Object postProcessAfterInitialization(Object b, String n) {
    if (n.equals("svc")) System.out.println("after");
    return b;
  }
}

@Component("svc")
class Svc implements InitializingBean {
  Svc() { System.out.println("new"); }
  public void afterPropertiesSet() { System.out.println("init"); }
}`,
      options: ['new\nbefore\ninit\nafter', 'before\nnew\ninit\nafter', 'new\ninit\nbefore\nafter', 'new\nbefore\nafter\ninit'],
      answer: 0,
      explain: 'The object must exist before any hook can see it. Then the before-hook, then afterPropertiesSet, then the after-hook.',
    },
  ],
  quiz: [
    {
      q: 'Where in the lifecycle does Spring create the proxy for a @Transactional bean?',
      options: ['In the constructor', 'In BeanPostProcessor.postProcessAfterInitialization', 'In a BeanFactoryPostProcessor', 'In @PostConstruct'],
      answer: 1,
      explain: 'The auto-proxy creator is a BeanPostProcessor, and it wraps the bean in its after-initialization hook.',
    },
    {
      q: 'What is the difference between a BeanFactoryPostProcessor and a BeanPostProcessor?',
      options: ['They are two names for the same thing', 'BeanFactoryPostProcessor runs on each request', 'BeanFactoryPostProcessor edits bean definitions before beans exist; BeanPostProcessor works on bean instances', 'BeanPostProcessor only runs for prototype beans'],
      answer: 2,
      explain: 'A BeanFactoryPostProcessor (for example, placeholder resolution) changes definitions. A BeanPostProcessor sees and may replace each created bean.',
    },
    {
      q: 'A prototype bean has a @PreDestroy method. When is it called?',
      options: ['When the context closes', 'When the bean is garbage-collected', 'After each method call', 'Never, by the container'],
      answer: 3,
      explain: 'Spring does not track prototype instances after handing them out, so it never runs their destroy callbacks.',
    },
    {
      q: 'You need to load a cache inside a @Transactional method once the application has fully started. Which is the right place?',
      options: ['An @EventListener(ApplicationReadyEvent.class) or ApplicationRunner that calls the bean', '@PostConstruct on the same bean', 'The bean\'s constructor', 'A static initializer block'],
      answer: 0,
      explain: 'By then every proxy exists, and calling another bean goes through its proxy, so the transaction applies.',
    },
    {
      q: 'Spring logs: "Bean \'auditRepository\' is not eligible for getting processed by all BeanPostProcessors". What is the usual cause?',
      options: ['The bean is a prototype', 'A BeanPostProcessor (or its non-static @Bean method\'s configuration class) pulled the bean in too early', 'The bean has no default constructor', 'Component scanning missed the package'],
      answer: 1,
      explain: 'Make the @Bean method static and inject its dependencies lazily (ObjectProvider or @Lazy), so ordinary beans are created after all post-processors are registered.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
