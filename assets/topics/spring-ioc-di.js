// Spring core: IoC and dependency injection. The demo follows how the container resolves one
// constructor dependency, including the failure modes interviewers ask about.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CTX = { id: 'ctx', lane: 'side', label: 'ApplicationContext', sub: 'bean definitions + singleton cache' };
const nodes = (candidates) => [
  { id: 'scan', label: 'Component scan', sub: 'finds @Component classes' },
  { id: 'create', label: 'Create OrderService', sub: 'constructor needs a PaymentClient' },
  { id: 'resolve', label: 'Resolve by type', sub: 'PaymentClient' },
  { id: 'pick', label: 'Pick one', sub: candidates },
  { id: 'ready', label: 'OrderService ready', sub: 'stored as a singleton' },
  CTX,
];

const SCENARIOS = [
  {
    id: 'one', label: 'One candidate',
    intro: 'OrderService asks for a PaymentClient in its constructor. Exactly one class implements it.',
    nodes: nodes('StripeClient'),
    steps: [
      { node: 'scan', text: 'Finds OrderService and StripeClient (both @Service). No objects exist yet, only definitions.' },
      { node: 'ctx', text: 'Registers two bean definitions: orderService and stripeClient.', kind: 'tx' },
      { node: 'create', text: 'Starts creating orderService. Its only constructor takes PaymentClient, so @Autowired is not needed.' },
      { node: 'resolve', text: 'Looks for beans assignable to PaymentClient. One match: stripeClient.' },
      { node: 'ctx', text: 'stripeClient is not built yet, so it is created first and cached.', kind: 'tx' },
      { node: 'pick', text: 'Only one candidate, nothing to choose.', kind: 'ok' },
      { node: 'ready', text: 'Calls new OrderService(stripeClient). The bean is fully built before anyone can use it.', kind: 'ok' },
    ],
    outcome: { text: 'Context starts', ok: true, facts: [['Injected', 'stripeClient']] },
    code: `public interface PaymentClient {
  void charge(long cents);
}

@Service
class StripeClient implements PaymentClient {
  public void charge(long cents) { /* ... */ }
}

@Service
class OrderService {
  private final PaymentClient payments;

  // One constructor: Spring uses it.
  OrderService(PaymentClient payments) {
    this.payments = payments;
  }
}`,
  },
  {
    id: 'two', label: 'Two candidates',
    intro: 'A second implementation, PaypalClient, is added. Nothing tells Spring which one OrderService wants.',
    nodes: nodes('StripeClient, PaypalClient'),
    steps: [
      { node: 'scan', text: 'Finds OrderService, StripeClient and PaypalClient.' },
      { node: 'ctx', text: 'Registers three bean definitions.', kind: 'tx' },
      { node: 'create', text: 'Starts creating orderService. The constructor parameter is named "client".' },
      { node: 'resolve', text: 'Two beans match the type PaymentClient.', kind: 'warn' },
      { node: 'pick', text: 'No @Qualifier, no @Primary, and no bean is named "client". Spring cannot choose.', kind: 'bad' },
      { node: 'ctx', text: 'Throws NoUniqueBeanDefinitionException (wrapped in UnsatisfiedDependencyException). Startup stops.', kind: 'bad' },
    ],
    outcome: { text: 'NoUniqueBeanDefinitionException', ok: false, facts: [['Boot prints', 'required a single bean, but 2 were found']] },
    code: `@Service class StripeClient implements PaymentClient { /* ... */ }
@Service class PaypalClient implements PaymentClient { /* ... */ }

@Service
class OrderService {
  OrderService(PaymentClient client) { /* ... */ }
}
// Startup fails:
// Parameter 0 of constructor in OrderService
// required a single bean, but 2 were found`,
  },
  {
    id: 'primary', label: '@Primary',
    intro: 'StripeClient is marked @Primary, so it becomes the default whenever the type alone is ambiguous.',
    nodes: nodes('StripeClient (@Primary), PaypalClient'),
    steps: [
      { node: 'scan', text: 'Finds the three classes. StripeClient carries @Primary.' },
      { node: 'ctx', text: 'Registers three bean definitions; stripeClient is flagged primary.', kind: 'tx' },
      { node: 'create', text: 'Starts creating orderService.' },
      { node: 'resolve', text: 'Two beans match PaymentClient.', kind: 'warn' },
      { node: 'pick', text: 'Exactly one candidate is @Primary, so it wins.', kind: 'ok' },
      { node: 'ready', text: 'new OrderService(stripeClient).', kind: 'ok' },
    ],
    outcome: { text: 'Context starts', ok: true, facts: [['Injected', 'stripeClient (primary)']] },
    code: `@Service @Primary
class StripeClient implements PaymentClient { /* ... */ }

@Service
class PaypalClient implements PaymentClient { /* ... */ }`,
  },
  {
    id: 'qualifier', label: '@Qualifier',
    intro: 'StripeClient is still @Primary, but OrderService explicitly asks for "paypalClient".',
    nodes: nodes('StripeClient (@Primary), PaypalClient'),
    steps: [
      { node: 'scan', text: 'Same three classes as before.' },
      { node: 'ctx', text: 'Registers the definitions.', kind: 'tx' },
      { node: 'create', text: 'The constructor parameter carries @Qualifier("paypalClient").' },
      { node: 'resolve', text: 'Two beans match the type, but the qualifier filters the list first.' },
      { node: 'pick', text: 'Only paypalClient is left. @Primary is never consulted, because there is no tie to break.', kind: 'ok' },
      { node: 'ready', text: 'new OrderService(paypalClient).', kind: 'ok' },
    ],
    outcome: { text: 'Context starts', ok: true, facts: [['Injected', 'paypalClient']] },
    code: `@Service
class OrderService {
  OrderService(
      @Qualifier("paypalClient") PaymentClient client) {
    // the qualifier narrows candidates before
    // @Primary is considered
  }
}`,
  },
  {
    id: 'missing', label: 'No candidate',
    intro: 'StripeClient lives in a package that component scanning does not cover.',
    nodes: nodes('none'),
    steps: [
      { node: 'scan', text: 'Scans from the package of the @SpringBootApplication class downwards. com.acme.payments is outside it.', kind: 'warn' },
      { node: 'ctx', text: 'Registers only orderService.', kind: 'tx' },
      { node: 'create', text: 'Starts creating orderService.' },
      { node: 'resolve', text: 'No bean matches PaymentClient.', kind: 'bad' },
      { node: 'ctx', text: 'Throws NoSuchBeanDefinitionException (inside UnsatisfiedDependencyException). The app fails fast at startup, not at the first request.', kind: 'bad' },
    ],
    outcome: { text: 'NoSuchBeanDefinitionException', ok: false, facts: [['Boot prints', "required a bean of type 'PaymentClient' that could not be found"]] },
    code: `package com.acme.shop;          // @SpringBootApplication here

package com.acme.payments;      // not under com.acme.shop
@Service class StripeClient implements PaymentClient { }

// Fix: move the class under com.acme.shop, or
// @SpringBootApplication(scanBasePackages = "com.acme"),
// or declare it with @Bean in a @Configuration class.`,
  },
  {
    id: 'all', label: 'Inject them all',
    intro: 'A PaymentRouter wants every PaymentClient, to try each in turn.',
    nodes: [
      { id: 'scan', label: 'Component scan', sub: 'finds @Component classes' },
      { id: 'create', label: 'Create PaymentRouter', sub: 'needs List<PaymentClient>' },
      { id: 'resolve', label: 'Resolve by type', sub: 'collect every match' },
      { id: 'pick', label: 'Sort', sub: '@Order / Ordered' },
      { id: 'ready', label: 'PaymentRouter ready', sub: '[stripe, paypal]' },
      CTX,
    ],
    steps: [
      { node: 'scan', text: 'Finds PaymentRouter and both clients.' },
      { node: 'ctx', text: 'Registers the definitions.', kind: 'tx' },
      { node: 'create', text: 'The constructor asks for List<PaymentClient>, not a single bean.' },
      { node: 'resolve', text: 'A collection parameter means "all matching beans", so there is no ambiguity error.' },
      { node: 'pick', text: 'Sorts by @Order: StripeClient is @Order(1), PaypalClient is @Order(2).', kind: 'ok' },
      { node: 'ready', text: 'new PaymentRouter([stripeClient, paypalClient]).', kind: 'ok' },
    ],
    outcome: { text: 'Context starts', ok: true, facts: [['Injected', 'List of 2, ordered']] },
    code: `@Service
class PaymentRouter {
  private final List<PaymentClient> clients;

  PaymentRouter(List<PaymentClient> clients) {
    this.clients = clients; // sorted by @Order
  }
}`,
  },
];

export const lesson = {
  prefix: 'di',
  description: 'Spring IoC and dependency injection: how the container resolves a dependency, constructor vs field injection, @Primary vs @Qualifier, and the startup errors you will meet.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'Inversion of Control (IoC) means your classes do not create the objects they depend on. Something outside them, the container, builds the objects and hands them over.',
      'Dependency injection (DI) is how the hand-over happens: the container passes dependencies in through a constructor, a setter or a field. In Spring the container is the ApplicationContext, and the objects it manages are called beans.',
    ],
    how: [
      'At startup Spring reads your configuration: classes found by component scanning (@Component, @Service, @Repository, @Controller) and @Bean methods in @Configuration classes.',
      'Each one becomes a bean definition: a recipe with the class, the scope and the dependencies. No objects exist yet.',
      'Spring creates each singleton bean. To call a constructor it first resolves every parameter by type, creating those beans first if needed.',
      'If more than one bean fits a parameter, Spring narrows it with @Qualifier, then @Primary, then the parameter name. If it still cannot choose, or finds nothing, startup fails.',
      'The finished beans are cached in the context, and every later injection of a singleton gets that same instance.',
    ],
    terms: [
      ['Bean', 'An object whose creation and lifecycle the Spring container manages.'],
      ['Bean definition', 'The recipe for a bean: class, scope, constructor arguments, init and destroy methods.'],
      ['ApplicationContext', 'The container. It holds the definitions, creates the beans, and also publishes events and resolves properties.'],
      ['Constructor injection', 'Dependencies arrive as constructor parameters. Fields can be final and the object is never half-built. This is the recommended style.'],
      ['@Qualifier / @Primary', '@Qualifier picks a specific bean at the injection point. @Primary marks the default bean of a type when there is a tie.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Service
class GreetingService {
  String greet(String name) {
    return "Hello " + name;
  }
}

@RestController
class GreetingController {
  private final GreetingService service;

  // Spring passes in the GreetingService bean.
  GreetingController(GreetingService service) {
    this.service = service;
  }

  @GetMapping("/hi")
  String hi() { return service.greet("dev"); }
}`,
    },
    readMore: [
      { title: 'The IoC container: introduction', url: 'https://docs.spring.io/spring-framework/reference/core/beans/introduction.html', note: 'Spring reference' },
      { title: 'Dependency injection', url: 'https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html', note: 'Spring reference' },
      { title: 'Fine-tuning autowiring with @Primary or @Fallback', url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-primary.html', note: 'Spring reference' },
      { title: 'Fine-tuning autowiring with qualifiers', url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-qualifiers.html', note: 'Spring reference' },
      { title: 'Spring beans and dependency injection in Boot', url: 'https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html', note: 'Spring Boot reference' },
    ],
  },
  sayIt: 'With IoC, the Spring container creates my objects and wires them together, instead of each class calling new on its dependencies. I use constructor injection: dependencies are final, the object is complete once it exists, and it is easy to test without Spring. When several beans share a type, Spring narrows them by @Qualifier, then @Primary, then the parameter name, and fails at startup if it still has zero or several candidates.',
  demoTitle: 'Follow the wiring',
  demoIntro: 'Pick a scenario, then step through how the container finds a bean for OrderService\'s constructor.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Dependency resolution scenarios'),
  code: [
    {
      label: 'Field vs constructor',
      bad: { title: 'Field injection: hidden, mutable, hard to test', code: `@Service
class OrderService {
  @Autowired
  private PaymentClient payments;   // not final

  @Autowired
  private AuditService audit;

  // A unit test must use reflection or
  // a Spring context just to set these.
}` },
        good: { title: 'Constructor injection: final and explicit', code: `@Service
class OrderService {
  private final PaymentClient payments;
  private final AuditService audit;

  OrderService(PaymentClient payments,
               AuditService audit) {
    this.payments = payments;
    this.audit = audit;
  }
}
// Test: new OrderService(fakePay, fakeAudit)` },
    },
    {
      label: '@Configuration vs lite @Bean',
      lang: 'java',
      code: `@Configuration   // proxyBeanMethods = true (default)
class AppConfig {
  @Bean Clock clock() { return Clock.systemUTC(); }

  @Bean Scheduler scheduler() {
    // Goes through the CGLIB proxy: returns the
    // SAME clock bean, not a new Clock.
    return new Scheduler(clock());
  }
}

@Component   // "lite" mode: no proxy
class LiteConfig {
  @Bean Clock clock2() { return Clock.systemUTC(); }

  @Bean Scheduler scheduler2() {
    // Plain Java call: a NEW Clock every time.
    // Prefer a method parameter instead:
    return new Scheduler(clock2());
  }
}`,
    },
    {
      label: 'Optional and lazy',
      lang: 'java',
      code: `@Service
class Notifier {
  private final ObjectProvider<SmsClient> sms;

  Notifier(ObjectProvider<SmsClient> sms) {
    this.sms = sms;   // nothing resolved yet
  }

  void send(String msg) {
    // Resolved on use; skipped if no bean exists.
    sms.ifAvailable(c -> c.send(msg));
  }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'You must put @Autowired on the constructor.', right: 'Since Spring 4.3, a class with a single constructor has it used automatically. You only need @Autowired to choose one constructor when there are several.' },
    { wrong: 'Field injection is fine because it is shorter.', right: 'Fields cannot be final, the dependencies are invisible from outside, a unit test needs reflection or a Spring context, and a class with 12 dependencies looks harmless. Constructor injection makes all of that obvious.' },
    { wrong: '@Primary always wins.', right: 'A @Qualifier at the injection point filters the candidates first. @Primary only breaks a tie among the candidates that are left.' },
    { wrong: '@Service and @Repository behave the same as @Component.', right: 'All three are found by scanning. @Repository also opts the bean into persistence exception translation, so vendor exceptions become Spring DataAccessException subclasses. @Service is purely a label for readers and tools.' },
    { wrong: 'Calling a @Bean method from another @Bean method creates a new object.', right: 'In a @Configuration class (proxyBeanMethods = true, the default) the call goes through a CGLIB subclass and returns the existing singleton. In a @Component class, or with proxyBeanMethods = false, it is a plain Java call and you do get a new object.' },
  ],
  followUps: [
    { q: 'How does Spring choose between two beans of the same type?', a: 'It first filters by any @Qualifier on the injection point. If several are left it takes the one marked @Primary, ignores beans marked @Fallback (Spring 6.2+), then looks at @Priority, and finally matches the parameter or field name against bean names. If none of that gives exactly one, it throws NoUniqueBeanDefinitionException.' },
    { q: 'What is the difference between BeanFactory and ApplicationContext?', a: 'BeanFactory is the basic container: definitions and lazy bean creation. ApplicationContext extends it with eager singleton creation at startup, events, message sources, environment and property resolution, and automatic registration of post-processors. In practice you always use an ApplicationContext.' },
    { q: 'Why does matching by parameter name sometimes fail?', a: 'Spring needs the real parameter names in the bytecode. Since Spring Framework 6.1 it only reads them from code compiled with the -parameters flag. Spring Boot\'s Maven and Gradle plugins set it, but a plain javac or IDE build might not, and then name matching quietly stops working.' },
    { q: 'How do you inject something optional?', a: 'Use ObjectProvider<T> (resolved lazily, with ifAvailable and getIfUnique), Optional<T>, or @Autowired(required = false) on a setter. ObjectProvider is the most flexible, and it also defers creation until first use.' },
    { q: 'Is DI the same as the Service Locator pattern?', a: 'No. With a service locator the class asks a registry for what it needs (context.getBean(X.class)), so it depends on the registry and hides its dependencies. With DI the class just declares them in its constructor and has no idea a container exists. Calling getBean in business code is a code smell.' },
    { q: 'When is a bean actually created?', a: 'Singletons are created eagerly while the context starts, so wiring errors appear at startup. @Lazy delays creation until first use, and spring.main.lazy-initialization=true makes that the default for every bean. That speeds up startup but moves errors to the first request.' },
  ],
  quiz: [
    {
      q: 'OrderService has one constructor that takes a PaymentClient, and exactly one PaymentClient bean exists. No annotation is on the constructor. What happens at startup?',
      options: ['Startup fails: the constructor needs @Autowired', 'The bean is created with the PaymentClient injected', 'OrderService is created with null', 'Spring uses a no-arg constructor it generates'],
      answer: 1,
      explain: 'Since Spring 4.3, a single constructor is used automatically, so @Autowired is optional there.',
    },
    {
      q: 'Two PaymentClient beans exist. StripeClient is @Primary. The injection point is @Qualifier("paypalClient") PaymentClient client. Which bean is injected?',
      options: ['paypalClient', 'stripeClient, because @Primary wins', 'Startup fails with NoUniqueBeanDefinitionException', 'Whichever bean was registered first'],
      answer: 0,
      explain: 'The qualifier narrows the candidates to paypalClient first. @Primary is only used to break a tie, and there is none left.',
    },
    {
      q: 'Inside a @Component class (not @Configuration), the @Bean method scheduler() calls the @Bean method clock(). How many Clock objects exist?',
      options: ['One, the cached singleton', 'None, the call throws', 'Two: the clock bean, plus a new one from the plain Java call', 'It depends on the bean scope'],
      answer: 2,
      explain: 'Without the @Configuration CGLIB proxy, clock() is an ordinary method call that runs new again. Take the bean as a method parameter instead.',
    },
    {
      q: 'Which statement about @Repository is true?',
      options: ['It enables persistence exception translation for the bean', 'It is identical to @Component in every way', 'It makes every method transactional', 'It is required for Spring Data interfaces'],
      answer: 0,
      explain: 'Spring\'s PersistenceExceptionTranslationPostProcessor wraps @Repository beans so vendor exceptions become DataAccessException. Spring Data repositories are detected without it.',
    },
    {
      q: 'A constructor takes List<PaymentClient>, and there are three PaymentClient beans with no @Primary. What happens?',
      options: ['NoUniqueBeanDefinitionException', 'Only the first bean found is injected', 'An empty list is injected', 'All three are injected, sorted by @Order if present'],
      answer: 3,
      explain: 'A collection parameter asks for every matching bean, so there is no ambiguity. @Order or the Ordered interface controls the order.',
    },
    {
      q: 'Why is constructor injection preferred over field injection?',
      options: ['It is faster at runtime', 'Field injection is not supported in Spring 7', 'Dependencies can be final, are explicit, and the class can be built in a plain unit test', 'It avoids the need for a Spring context in production'],
      answer: 2,
      explain: 'Field injection still works in Spring 7. Constructor injection is preferred because of final fields, explicit dependencies and easy testing.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
