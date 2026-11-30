// Spring core: bean scopes. The demo follows which instance each caller really gets, including the
// prototype-into-singleton trap and request-scoped proxies.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SCENARIOS = [
  {
    id: 'singleton', label: 'Singleton',
    intro: 'OrderService has the default scope. Two controllers depend on it.',
    nodes: [
      { id: 'boot', label: 'Context startup' },
      { id: 'a', label: 'OrderController', sub: 'needs OrderService' },
      { id: 'b', label: 'ReportController', sub: 'needs OrderService' },
      { id: 'use', label: 'Concurrent requests', sub: 'both controllers at once' },
      { id: 'cache', lane: 'side', label: 'Singleton cache', sub: 'one instance per bean per context' },
    ],
    steps: [
      { node: 'boot', text: 'Creates every non-lazy singleton up front. OrderService is built once.' },
      { node: 'cache', text: 'Stores orderService #1 in the singleton cache.', kind: 'tx' },
      { node: 'a', text: 'OrderController gets #1.' },
      { node: 'cache', text: 'Next lookup hits the cache. Nothing new is built.', kind: 'tx' },
      { node: 'b', text: 'ReportController also gets #1.' },
      { node: 'use', text: 'Both controllers call #1 from many request threads at the same time. Spring adds no locking, so any mutable field on it is shared by all of them.', kind: 'warn' },
    ],
    outcome: { text: 'Same instance (#1) everywhere', ok: true, facts: [['Instances', '1'], ['Thread-safe?', 'only if stateless', 'warn']] },
    code: `@Service   // scope "singleton" is the default
class OrderService {
  // Shared by every request thread: keep it
  // stateless, or use thread-safe types.
  private final OrderRepository repo;

  OrderService(OrderRepository repo) {
    this.repo = repo;
  }
}`,
  },
  {
    id: 'prototype', label: 'Prototype',
    intro: 'Counter is a prototype bean. Code asks the context for it twice.',
    nodes: [
      { id: 'call1', label: 'getBean(Counter) #1' },
      { id: 'i1', label: 'Counter #1' },
      { id: 'call2', label: 'getBean(Counter) #2' },
      { id: 'i2', label: 'Counter #2' },
      { id: 'close', label: 'context.close()' },
      { id: 'ctx', lane: 'side', label: 'Container (prototype)', sub: 'builds a new instance on every request' },
    ],
    steps: [
      { node: 'call1', text: 'First request for a Counter.' },
      { node: 'ctx', text: 'Prototype: no cache. Runs the constructor, injection and init callbacks.', kind: 'tx' },
      { node: 'i1', text: 'Hands back Counter #1 and forgets about it.', kind: 'ok' },
      { node: 'call2', text: 'Second request.' },
      { node: 'ctx', text: 'Builds another one.', kind: 'tx' },
      { node: 'i2', text: 'Counter #2, a different object.', kind: 'ok' },
      { node: 'close', text: 'On shutdown Spring does not call @PreDestroy on prototypes. Whoever asked for them must clean them up.', kind: 'warn' },
    ],
    outcome: { text: 'New instance per request', ok: true, facts: [['Instances', '2'], ['@PreDestroy called', 'no', 'warn']] },
    code: `@Component
@Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)
class Counter {
  private int n;
  int next() { return ++n; }

  @PreDestroy
  void bye() { /* never called for prototypes */ }
}`,
  },
  {
    id: 'trap', label: 'Prototype in a singleton',
    intro: 'ShoppingCart is a prototype, but it is injected into the singleton CartService by constructor.',
    nodes: [
      { id: 'boot', label: 'Context startup', sub: 'builds CartService' },
      { id: 'cart', label: 'ShoppingCart #1', sub: 'prototype' },
      { id: 'ra', label: 'Request from Asha' },
      { id: 'rb', label: 'Request from Ben' },
      { id: 'ctx', lane: 'side', label: 'CartService (singleton)', sub: 'holds the cart in a final field' },
    ],
    steps: [
      { node: 'boot', text: 'Creates the CartService singleton.' },
      { node: 'cart', text: 'Its constructor needs a ShoppingCart, so one prototype instance is built: #1.' },
      { node: 'ctx', text: 'CartService keeps #1 in a field. Injection happens once, at creation.', kind: 'tx' },
      { node: 'ra', text: 'Asha adds a laptop. It goes into cart #1.' },
      { node: 'ctx', text: 'Same singleton, same field.', kind: 'tx' },
      { node: 'rb', text: 'Ben opens his cart and sees Asha\'s laptop. The prototype scope had no effect after startup.', kind: 'bad' },
    ],
    outcome: { text: 'Everyone shares cart #1', ok: false, facts: [['Cart instances', '1']] },
    code: `@Component @Scope("prototype")
class ShoppingCart { final List<Item> items = new ArrayList<>(); }

@Service
class CartService {
  private final ShoppingCart cart;   // injected ONCE

  CartService(ShoppingCart cart) { this.cart = cart; }

  void add(Item i) { cart.items.add(i); }  // shared!
}`,
  },
  {
    id: 'provider', label: 'ObjectProvider fix',
    intro: 'Same beans, but CartService now asks an ObjectProvider for a cart each time it needs one.',
    nodes: [
      { id: 'boot', label: 'Context startup', sub: 'builds CartService' },
      { id: 'ra', label: 'Call from job A' },
      { id: 'ca', label: 'ShoppingCart #1' },
      { id: 'rb', label: 'Call from job B' },
      { id: 'cb', label: 'ShoppingCart #2' },
      { id: 'ctx', lane: 'side', label: 'Container (prototype)', sub: 'provider.getObject() asks again' },
    ],
    steps: [
      { node: 'boot', text: 'CartService gets an ObjectProvider<ShoppingCart>. No cart exists yet.' },
      { node: 'ra', text: 'Job A calls provider.getObject().' },
      { node: 'ctx', text: 'Prototype lookup: build a new cart.', kind: 'tx' },
      { node: 'ca', text: 'Job A works with cart #1.', kind: 'ok' },
      { node: 'rb', text: 'Job B calls provider.getObject().' },
      { node: 'ctx', text: 'Builds another cart.', kind: 'tx' },
      { node: 'cb', text: 'Job B works with cart #2. They no longer share state.', kind: 'ok' },
    ],
    outcome: { text: 'New cart per call', ok: true, facts: [['Cart instances', '2']] },
    code: `@Service
class CartService {
  private final ObjectProvider<ShoppingCart> carts;

  CartService(ObjectProvider<ShoppingCart> carts) {
    this.carts = carts;
  }

  ShoppingCart newCart() {
    return carts.getObject();   // fresh prototype
  }
}
// Alternatives: @Lookup method injection, or a
// request/session-scoped bean behind a proxy.`,
  },
  {
    id: 'request', label: '@RequestScope proxy',
    intro: 'RequestContext is @RequestScope and injected into the singleton CheckoutService.',
    nodes: [
      { id: 'svc', label: 'CheckoutService', sub: 'singleton' },
      { id: 'proxy', label: 'Scoped proxy', sub: 'CGLIB stand-in for RequestContext' },
      { id: 'ra', label: 'RequestContext', sub: 'for request A' },
      { id: 'rb', label: 'RequestContext', sub: 'for request B' },
      { id: 'scope', lane: 'side', label: 'Request scope', sub: 'one instance per HTTP request, stored with the request' },
    ],
    steps: [
      { node: 'svc', text: 'At startup there is no HTTP request, so Spring injects a proxy instead of a real RequestContext.' },
      { node: 'proxy', text: 'Request A arrives and CheckoutService calls ctx.userId(). The call reaches the proxy.' },
      { node: 'scope', text: 'The proxy looks up "the RequestContext of the current request". None yet, so one is created.', kind: 'tx' },
      { node: 'ra', text: 'The call is forwarded to request A\'s instance.', kind: 'ok' },
      { node: 'proxy', text: 'Request B runs on another thread at the same time and also calls the proxy.' },
      { node: 'scope', text: 'Different request, so a different instance.', kind: 'tx' },
      { node: 'rb', text: 'Request B\'s instance. When each request ends, its bean is destroyed.', kind: 'ok' },
    ],
    outcome: { text: 'Each request sees its own bean', ok: true, facts: [['Injected into singleton', 'the proxy']] },
    code: `@Component
@RequestScope   // proxyMode = TARGET_CLASS by default
class RequestContext {
  private String userId;
  String userId() { return userId; }
  void setUserId(String id) { this.userId = id; }
}

@Service
class CheckoutService {
  private final RequestContext ctx;   // a proxy
  CheckoutService(RequestContext ctx) { this.ctx = ctx; }
}`,
  },
  {
    id: 'noreq', label: 'Outside a request',
    intro: 'A @Scheduled job calls CheckoutService, which touches the request-scoped proxy.',
    nodes: [
      { id: 'job', label: '@Scheduled job', sub: 'scheduler thread' },
      { id: 'svc', label: 'CheckoutService', sub: 'singleton' },
      { id: 'proxy', label: 'Scoped proxy' },
      { id: 'scope', lane: 'side', label: 'Request scope', sub: 'needs a request bound to this thread' },
    ],
    steps: [
      { node: 'job', text: 'Runs on a scheduler thread every night. There is no HTTP request.' },
      { node: 'svc', text: 'Calls ctx.userId() as usual.' },
      { node: 'proxy', text: 'The proxy needs the current request\'s instance.' },
      { node: 'scope', text: 'No request is bound to this thread. The scope is not active.', kind: 'bad' },
      { node: 'job', text: 'ScopeNotActiveException: Scope \'request\' is not active for the current thread.', kind: 'bad' },
    ],
    outcome: { text: 'ScopeNotActiveException', ok: false, facts: [['Fix', 'pass the value in as a parameter']] },
    code: `@Scheduled(cron = "0 0 2 * * *")
void nightly() {
  // Throws: no HTTP request on this thread.
  checkout.reprocessFailed();
}
// Fix: give the job what it needs as parameters,
// and keep request-scoped beans in the web layer.`,
  },
];

export const lesson = {
  prefix: 'sc',
  description: 'Spring bean scopes: singleton vs prototype, the prototype-in-singleton trap and its fixes, request and session scopes with scoped proxies, and what happens outside a request.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'A bean\'s scope decides how many instances Spring creates and how long each one lives.',
      'The default scope is singleton: one instance per bean definition in each ApplicationContext, created at startup and shared by everyone. Prototype creates a new instance every time one is requested. Web applications also get request, session, application and websocket scopes.',
    ],
    how: [
      'For a singleton, Spring builds the instance once and keeps it in a cache. Every injection and every getBean call returns that same object.',
      'For a prototype, Spring builds a fresh instance on each request, runs injection and init callbacks, hands it over, and stops tracking it. Destroy callbacks are never called.',
      'Injection happens once, when the receiving bean is created. So a prototype injected into a singleton is also created only once.',
      'For request and session scopes, Spring injects a proxy into longer-lived beans. Each call on the proxy is forwarded to the instance that belongs to the current request or session.',
    ],
    terms: [
      ['Singleton scope', 'One instance per bean per Spring context (not per JVM). It must be safe to call from many threads.'],
      ['Prototype scope', 'A new instance for every lookup or injection point. The caller owns its cleanup.'],
      ['Request / session scope', 'One instance per HTTP request or per HTTP session. Only active while that request or session exists.'],
      ['Scoped proxy', 'A stand-in object that looks up the right instance for the current scope on every call.'],
      ['ObjectProvider / @Lookup', 'Ways for a long-lived bean to ask the container for a new or scoped instance at call time.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Component
@Scope("prototype")
class Draft { /* new one each time */ }

@Service
class Editor {
  private final ObjectProvider<Draft> drafts;

  Editor(ObjectProvider<Draft> drafts) {
    this.drafts = drafts;
  }

  Draft start() {
    return drafts.getObject();
  }
}`,
    },
    readMore: [
      { title: 'Bean scopes', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html', note: 'Spring reference' },
      { title: 'Method injection (@Lookup)', url: 'https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-method-injection.html', note: 'Spring reference' },
      { title: '@Scope Javadoc', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/Scope.html', note: 'proxyMode and values' },
      { title: '@RequestScope Javadoc', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/web/context/annotation/RequestScope.html', note: 'default proxy mode' },
    ],
  },
  sayIt: 'Singleton is the default: one instance per bean per context, shared by every thread, so it has to be stateless or thread-safe. Prototype gives a new instance per lookup, and Spring does not call its destroy callbacks. The classic trap is injecting a prototype or request-scoped bean into a singleton, because injection happens only once. I fix that with ObjectProvider, @Lookup, or a scoped proxy, which @RequestScope and @SessionScope already use by default.',
  demoTitle: 'Who gets which instance',
  demoIntro: 'Pick a scenario and step through it to see which object each caller really receives.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Bean scope scenarios'),
  code: [
    {
      label: 'Prototype in singleton',
      note: 'The prototype is injected once, when the singleton is created.',
      bad: { title: 'One cart shared by every user', code: `@Service
class CartService {
  private final ShoppingCart cart;

  CartService(ShoppingCart cart) {
    this.cart = cart;
  }
}` },
      good: { title: 'Ask for a new one when you need it', code: `@Service
class CartService {
  private final ObjectProvider<ShoppingCart> carts;

  CartService(ObjectProvider<ShoppingCart> carts) {
    this.carts = carts;
  }

  ShoppingCart cart() { return carts.getObject(); }
}` },
    },
    {
      label: '@Lookup',
      lang: 'java',
      code: `@Service
abstract class ReportJob {
  // Spring overrides this with a CGLIB subclass
  // that calls getBean(ReportBuilder.class).
  @Lookup
  protected abstract ReportBuilder builder();

  void run() {
    builder().addSection("sales").render();
  }
}`,
    },
    {
      label: 'Session scope',
      lang: 'java',
      code: `@Component
@SessionScope   // proxied, like @RequestScope
class Wizard {
  private int step = 1;
  int next() { return ++step; }
}

@RestController
class WizardController {
  private final Wizard wizard;   // the proxy

  WizardController(Wizard wizard) {
    this.wizard = wizard;
  }

  @PostMapping("/wizard/next")
  int next() { return wizard.next(); }  // per user
}`,
    },
  ],
  misconceptions: [
    { wrong: 'A singleton bean is a singleton in the Gang of Four sense: one per JVM.', right: 'It is one per bean definition per ApplicationContext. Two contexts (for example in tests) give two instances, and two @Bean methods returning the same class give two beans.' },
    { wrong: 'Spring makes singleton beans thread-safe.', right: 'Spring adds no synchronization. Many request threads call the same instance at once, so mutable fields on it are a race. Keep singletons stateless, or use thread-safe types.' },
    { wrong: 'A prototype bean injected anywhere is always fresh.', right: 'Injection happens once, when the receiving bean is created. Inside a singleton the prototype is effectively a singleton too. Use ObjectProvider, @Lookup or a scoped proxy to get a new one per use.' },
    { wrong: 'Spring cleans up prototype beans on shutdown.', right: 'The container builds a prototype, hands it over and forgets it. @PreDestroy and DisposableBean are not called. If a prototype holds a resource, the caller must close it.' },
    { wrong: 'You can use a @RequestScope bean from any thread.', right: 'It only exists while an HTTP request is bound to the current thread. From @Scheduled, @Async or a plain executor you get ScopeNotActiveException.' },
  ],
  followUps: [
    { q: 'Why can a request-scoped bean be injected into a singleton at all?', a: 'Because what is injected is a scoped proxy. @RequestScope and @SessionScope set proxyMode = TARGET_CLASS, so Spring generates a CGLIB proxy, and every method call on it looks up the instance for the current request or session. With plain @Scope("request") and no proxyMode you get an error at startup instead.' },
    { q: 'What is the difference between ObjectProvider and @Lookup?', a: 'Both ask the container at call time. ObjectProvider is an injected object with getObject, getIfAvailable and ifUnique, and it is easy to use in tests. @Lookup makes Spring subclass your bean and override an abstract method, so it needs a non-final class and is harder to construct by hand. ObjectProvider is the usual choice today.' },
    { q: 'What does the application scope mean, and how is it different from singleton?', a: 'Application scope is one instance per ServletContext, stored as a ServletContext attribute. A singleton is one per ApplicationContext. They differ only when several Spring contexts share one web application, or when other servlet code reads the attribute.' },
    { q: 'How do you write a custom scope?', a: 'Implement org.springframework.beans.factory.config.Scope (get, remove, registerDestructionCallback, and so on) and register it with a CustomScopeConfigurer or ConfigurableBeanFactory.registerScope. Spring\'s own thread scope (SimpleThreadScope) is an example that is not registered by default.' },
    { q: 'Should a singleton hold per-user data in a field?', a: 'No. Every user shares the instance. Put per-request data in method parameters or local variables, per-user data in a session-scoped bean or a store, and anything you must cache in a thread-safe structure such as ConcurrentHashMap or a cache library.' },
  ],
  predict: [
    {
      q: 'Counter is a prototype bean; Ticker is a singleton that takes a Counter in its constructor. What is printed?',
      code: `@Component @Scope("prototype")
class Counter {
  private int n;
  int next() { return ++n; }
}

@Component
class Ticker {
  private final Counter c;
  Ticker(Counter c) { this.c = c; }
  int tick() { return c.next(); }
}

var t1 = ctx.getBean(Ticker.class);
var t2 = ctx.getBean(Ticker.class);
t1.tick();
System.out.println(t2.tick());
System.out.println(t1 == t2);`,
      options: ['1\ntrue', '2\ntrue', '1\nfalse', '2\nfalse'],
      answer: 1,
      explain: 'Ticker is a singleton, so t1 and t2 are the same object, holding the one Counter that was injected at creation. The second tick returns 2.',
    },
    {
      q: 'Now the code asks for the prototype Counter directly. What is printed?',
      code: `var a = ctx.getBean(Counter.class);
var b = ctx.getBean(Counter.class);
a.next();
a.next();
System.out.println(b.next());
System.out.println(a == b);`,
      options: ['1\nfalse', '3\ntrue', '1\ntrue', '3\nfalse'],
      answer: 0,
      explain: 'Each getBean on a prototype builds a new instance, so b starts at 0 and prints 1, and a and b are different objects.',
    },
    {
      q: 'Conn is a prototype and Pool is a singleton. Both have @PreDestroy methods. What is printed?',
      code: `@Component @Scope("prototype")
class Conn {
  @PreDestroy
  void close() { System.out.println("closed"); }
}

@Component
class Pool {
  @PreDestroy
  void stop() { System.out.println("pool stopped"); }
}

ctx.getBean(Conn.class);
ctx.getBean(Pool.class);
ctx.close();
System.out.println("end");`,
      options: ['closed\npool stopped\nend', 'end', 'pool stopped\nend', 'pool stopped\nclosed\nend'],
      answer: 2,
      explain: 'On close, Spring runs destroy callbacks only for beans it still manages, which here means the singleton Pool. Prototype instances are not tracked, so "closed" never prints.',
    },
  ],
  quiz: [
    {
      q: 'What is the default scope of a Spring bean?',
      options: ['Singleton: one instance per bean definition per ApplicationContext', 'Prototype', 'Request', 'Singleton: one instance per JVM'],
      answer: 0,
      explain: 'Singleton is the default, and it means one per context, not one per JVM.',
    },
    {
      q: 'A singleton service has a field private int counter that every request increments. What is the risk?',
      options: ['None, because Spring synchronizes singleton methods', 'Spring creates one instance per thread', 'Lost updates, because all request threads share the same instance and field', 'The field is reset after every request'],
      answer: 2,
      explain: 'Spring adds no locking. Concurrent increments on a shared int race. Use AtomicInteger, or better, keep the service stateless.',
    },
    {
      q: 'Why does injecting a @RequestScope bean into a singleton work at startup?',
      options: ['Spring delays creating the singleton until the first request', 'Spring injects a scoped proxy that finds the current request\'s instance on each call', 'Request beans are created once at startup', 'It does not work; it always fails'],
      answer: 1,
      explain: '@RequestScope defaults to proxyMode = TARGET_CLASS, so the singleton holds a CGLIB proxy.',
    },
    {
      q: 'Which of these is NOT a standard Spring web scope?',
      options: ['request', 'session', 'application', 'transaction'],
      answer: 3,
      explain: 'The web scopes are request, session, application and websocket. There is no built-in transaction scope.',
    },
    {
      q: 'A singleton needs a new prototype instance on every method call. Which approach works?',
      options: ['Inject ObjectProvider<T> and call getObject() each time', 'Inject the prototype by constructor', 'Mark the singleton @Lazy', 'Inject the prototype into a field with @Autowired'],
      answer: 0,
      explain: 'Constructor or field injection happens once. ObjectProvider.getObject() asks the container again on each call.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
