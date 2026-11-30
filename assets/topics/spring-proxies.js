// Spring core: proxies, JDK dynamic proxies vs CGLIB subclasses. The demo follows a call through each
// kind of proxy and shows the failure modes that come from how each one is built.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const AOP = { id: 'aop', lane: 'side', label: 'Spring AOP ProxyFactory', sub: 'decides JDK or CGLIB when the bean is created' };

const SCENARIOS = [
  {
    id: 'jdk', label: 'JDK proxy',
    intro: 'CardPayments implements the Payments interface and has a @Transactional method. The app sets spring.aop.proxy-target-class=false.',
    nodes: [
      { id: 'caller', label: 'CheckoutService', sub: 'holds a Payments reference' },
      { id: 'proxy', label: '$Proxy52', sub: 'implements Payments' },
      { id: 'handler', label: 'InvocationHandler', sub: 'runs the interceptor chain' },
      { id: 'target', label: 'CardPayments', sub: 'the real bean' },
      AOP,
    ],
    steps: [
      { node: 'aop', text: 'At startup the bean needs a proxy. It has an interface and proxy-target-class is false, so Spring uses java.lang.reflect.Proxy.', kind: 'tx' },
      { node: 'caller', text: 'Calls payments.pay(order).' },
      { node: 'proxy', text: 'The call lands on a generated class that implements Payments. It is not a CardPayments.' },
      { node: 'handler', text: 'invoke(proxy, method, args) runs the advice: here, the transaction interceptor begins a transaction.', kind: 'tx' },
      { node: 'target', text: 'Reflection calls the real CardPayments.pay(order).', kind: 'ok' },
      { node: 'handler', text: 'The interceptor commits and returns the result.', kind: 'tx' },
      { node: 'caller', text: 'CheckoutService gets the result. It never knew a proxy was involved.', kind: 'ok' },
    ],
    outcome: { text: 'Call intercepted (JDK proxy)', ok: true, facts: [['Proxy is a', 'Payments, not CardPayments']] },
    code: `public interface Payments { Receipt pay(Order o); }

@Service
class CardPayments implements Payments {
  @Transactional
  public Receipt pay(Order o) { /* ... */ }
}
// spring.aop.proxy-target-class=false
// bean.getClass() -> jdk.proxy2.$Proxy52`,
  },
  {
    id: 'cglib', label: 'CGLIB proxy',
    intro: 'Same bean with Spring Boot\'s defaults. Boot proxies the class itself, even though an interface exists.',
    nodes: [
      { id: 'caller', label: 'CheckoutService', sub: 'holds a Payments reference' },
      { id: 'proxy', label: 'CardPayments$$SpringCGLIB$$0', sub: 'a generated subclass' },
      { id: 'handler', label: 'Interceptor chain', sub: 'transaction advice' },
      { id: 'target', label: 'CardPayments', sub: 'a separate target instance' },
      AOP,
    ],
    steps: [
      { node: 'aop', text: 'Boot sets proxy-target-class=true by default, so Spring generates a subclass of CardPayments.', kind: 'tx' },
      { node: 'caller', text: 'Calls payments.pay(order).' },
      { node: 'proxy', text: 'The subclass overrides pay(). The override runs, not your code.' },
      { node: 'handler', text: 'The override runs the interceptor chain, which begins a transaction.', kind: 'tx' },
      { node: 'target', text: 'The chain calls pay() on the real target object. The proxy and the target are two different instances.', kind: 'ok' },
      { node: 'handler', text: 'Commit, then return.', kind: 'tx' },
      { node: 'caller', text: 'Done. The proxy is also an instance of CardPayments, so injecting by the class works too.', kind: 'ok' },
    ],
    outcome: { text: 'Call intercepted (CGLIB proxy)', ok: true, facts: [['Proxy is a', 'CardPayments subclass']] },
    code: `// Spring Boot default: spring.aop.proxy-target-class=true
var bean = ctx.getBean(CardPayments.class);
bean.getClass();               // CardPayments$$SpringCGLIB$$0
AopUtils.isCglibProxy(bean);   // true
AopUtils.getTargetClass(bean); // CardPayments`,
  },
  {
    id: 'final', label: 'Final method',
    intro: 'Billing has a @Transactional charge() and a public final audit() that reads an injected field.',
    nodes: [
      { id: 'caller', label: 'Caller', sub: 'billing.audit()' },
      { id: 'proxy', label: 'Billing$$SpringCGLIB$$0', sub: 'cannot override final methods' },
      { id: 'handler', label: 'Interceptor chain', sub: 'never reached', state: 'skipped' },
      { id: 'target', label: 'Billing target', sub: 'has the real clock field' },
      AOP,
    ],
    steps: [
      { node: 'aop', text: 'Spring creates the CGLIB subclass with Objenesis, so the proxy\'s own constructor never runs and its fields stay null.', kind: 'tx' },
      { node: 'caller', text: 'Calls billing.audit().' },
      { node: 'proxy', text: 'audit() is final, so the subclass could not override it. Java runs Billing.audit() directly on the proxy object.', kind: 'warn' },
      { node: 'proxy', text: 'Inside audit(), this.clock is the proxy\'s field, which is null. The target, with the real clock, is never reached.', kind: 'bad' },
      { node: 'caller', text: 'NullPointerException, or for a @Transactional final method, silently no transaction.', kind: 'bad' },
    ],
    outcome: { text: 'NullPointerException in a final method', ok: false, facts: [['Fix', 'never make proxied methods final']] },
    code: `@Service
class Billing {
  private final Clock clock;
  Billing(Clock clock) { this.clock = clock; }

  @Transactional
  public void charge() { /* fine: overridden */ }

  public final void audit() {
    // Runs on the PROXY: clock is null here.
    log(clock.instant());
  }
}`,
  },
  {
    id: 'type', label: 'Inject by class (JDK)',
    intro: 'With JDK proxies forced on, ReportJob injects CardPayments by its concrete class instead of the Payments interface.',
    nodes: [
      { id: 'caller', label: 'ReportJob', sub: 'needs CardPayments' },
      { id: 'proxy', label: '$Proxy52', sub: 'implements Payments only' },
      { id: 'handler', label: 'Type check', sub: 'is it a CardPayments?' },
      { id: 'target', label: 'Startup', sub: 'fails' },
      AOP,
    ],
    steps: [
      { node: 'aop', text: 'cardPayments was wrapped in a JDK proxy that implements Payments.', kind: 'tx' },
      { node: 'caller', text: 'ReportJob\'s constructor asks for a CardPayments.' },
      { node: 'proxy', text: 'The bean registered as cardPayments is the proxy.' },
      { node: 'handler', text: 'The proxy is a Payments, not a CardPayments.', kind: 'bad' },
      { node: 'target', text: 'BeanNotOfRequiredTypeException: "is expected to be of type CardPayments but was actually of type jdk.proxy2.$Proxy52". Startup stops.', kind: 'bad' },
    ],
    outcome: { text: 'BeanNotOfRequiredTypeException', ok: false, facts: [['Fix', 'inject the interface, or use class proxies']] },
    code: `@Component
class ReportJob {
  // Fails with JDK proxies: inject Payments instead.
  ReportJob(CardPayments payments) { /* ... */ }
}`,
  },
  {
    id: 'finalclass', label: 'Final class',
    intro: 'A final class with a @Transactional method, and no interface.',
    nodes: [
      { id: 'caller', label: 'Bean creation', sub: 'AuditLog needs a proxy' },
      { id: 'proxy', label: 'CGLIB subclass', sub: 'cannot extend a final class' },
      { id: 'handler', label: 'Startup', sub: 'fails' },
      AOP,
    ],
    steps: [
      { node: 'caller', text: 'After initialization, the auto-proxy creator sees @Transactional on AuditLog.' },
      { node: 'aop', text: 'No interface, so it must subclass the class.', kind: 'tx' },
      { node: 'proxy', text: 'Java does not allow subclassing a final class.', kind: 'bad' },
      { node: 'handler', text: 'Startup fails with an error that a subclass of AuditLog could not be generated. Remove final, or add an interface and use JDK proxies.', kind: 'bad' },
    ],
    outcome: { text: 'Cannot subclass final class', ok: false, facts: [['Common with', 'Kotlin classes (final by default)']] },
    code: `@Service
public final class AuditLog {        // final: no CGLIB subclass
  @Transactional
  public void write(Event e) { /* ... */ }
}
// Kotlin: classes are final by default; the
// kotlin-spring compiler plugin opens Spring classes.`,
  },
];

export const lesson = {
  prefix: 'px',
  description: 'Spring proxies explained: JDK dynamic proxies vs CGLIB subclasses, Spring Boot\'s default, final classes and methods, injecting by class, and how to tell what you got.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'A proxy is an object that stands in front of your bean and has the same methods. Callers talk to the proxy, and the proxy adds behavior (a transaction, a cache lookup, a security check) before and after passing the call to the real bean.',
      'Spring builds proxies in two ways. A JDK dynamic proxy is a generated class that implements your bean\'s interfaces. A CGLIB proxy is a generated subclass of your bean\'s class. Spring Boot uses CGLIB by default.',
    ],
    how: [
      'When a bean is created, Spring checks whether any advice applies to it: @Transactional, @Async, @Cacheable, @PreAuthorize, or your own @Aspect.',
      'If something applies, a BeanPostProcessor wraps the bean in a proxy after initialization, and the proxy is what gets injected everywhere.',
      'For a JDK proxy, Java generates a class implementing the interfaces, and every call goes to an InvocationHandler.',
      'For CGLIB, Spring generates a subclass that overrides each non-final, non-private method and sends the call through the interceptor chain.',
      'At the end of the chain, the call reaches the real target object, which is a separate instance from the proxy.',
    ],
    terms: [
      ['JDK dynamic proxy', 'Built with java.lang.reflect.Proxy. It implements interfaces only, so it cannot be cast to the concrete class.'],
      ['CGLIB proxy', 'A runtime-generated subclass (named like Foo$$SpringCGLIB$$0). It cannot override final or private methods, or extend final classes.'],
      ['Target', 'The real bean behind the proxy. Calls the target makes on itself (this.method()) do not go through the proxy.'],
      ['proxy-target-class', 'true means "proxy the class with CGLIB". Spring Boot sets spring.aop.proxy-target-class=true by default.'],
      ['Objenesis', 'A library Spring uses to create the CGLIB proxy instance without calling your constructor, so the constructor runs only once, for the target.'],
    ],
    example: {
      title: 'Smallest JDK proxy, by hand',
      code: `interface Greeter { String hi(String n); }

Greeter real = n -> "Hi " + n;

Greeter proxy = (Greeter) Proxy.newProxyInstance(
    Greeter.class.getClassLoader(),
    new Class<?>[] { Greeter.class },
    (p, method, args) -> {
      System.out.println("before " + method.getName());
      return method.invoke(real, args);
    });

proxy.hi("dev");   // before hi, then "Hi dev"`,
    },
    readMore: [
      { title: 'Proxying mechanisms', url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html', note: 'Spring reference' },
      { title: 'Aspect-oriented programming in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/features/aop.html', note: 'proxy-target-class default' },
      { title: 'java.lang.reflect.Proxy', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/Proxy.html', note: 'Java 25 API' },
      { title: 'AopUtils Javadoc', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/aop/support/AopUtils.html', note: 'isAopProxy, getTargetClass' },
    ],
  },
  sayIt: 'Spring adds behavior like transactions by wrapping a bean in a proxy. A JDK dynamic proxy implements the bean\'s interfaces, so you must inject the interface. A CGLIB proxy subclasses the class, so it cannot handle final classes, final methods or private methods. Spring Boot uses CGLIB by default. Either way, only calls that come from outside through the proxy are intercepted, and this.method() calls are not.',
  demoTitle: 'Follow a call through the proxy',
  demoIntro: 'Pick a proxy type or a trap, then step through where the call actually goes.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Proxy scenarios'),
  code: [
    {
      label: 'Final method',
      bad: { title: 'Final: runs on the proxy, fields are null', code: `@Service
class Billing {
  private final Clock clock;
  Billing(Clock c) { this.clock = c; }

  @Transactional
  public final void charge() {
    clock.instant(); // NPE, no tx
  }
}` },
      good: { title: 'Non-final: overridden and intercepted', code: `@Service
class Billing {
  private final Clock clock;
  Billing(Clock c) { this.clock = c; }

  @Transactional
  public void charge() {
    clock.instant(); // target's field
  }
}` },
    },
    {
      label: 'What did I get?',
      lang: 'java',
      code: `Object bean = ctx.getBean("cardPayments");

AopUtils.isAopProxy(bean);       // any Spring proxy
AopUtils.isJdkDynamicProxy(bean);
AopUtils.isCglibProxy(bean);
AopUtils.getTargetClass(bean);   // CardPayments

// In a debugger, the class name tells you too:
//   jdk.proxy2.$Proxy52            -> JDK
//   CardPayments$$SpringCGLIB$$0   -> CGLIB`,
    },
    {
      label: 'Choose the proxy type',
      lang: 'java',
      code: `# application.properties
# Boot default is true (CGLIB). false = use JDK
# proxies when the bean has interfaces.
spring.aop.proxy-target-class=false

// Plain Spring (no Boot): per feature, e.g.
@EnableTransactionManagement(proxyTargetClass = true)
@EnableAsync(proxyTargetClass = true)`,
    },
  ],
  misconceptions: [
    { wrong: 'Spring always uses a JDK proxy when the bean has an interface.', right: 'Plain Spring does by default, but Spring Boot sets spring.aop.proxy-target-class=true, so Boot apps get CGLIB proxies even for beans with interfaces.' },
    { wrong: 'CGLIB calls the bean\'s constructor twice.', right: 'Spring creates the proxy instance with Objenesis, which skips the constructor. The constructor runs once, for the target. That is also why the proxy\'s own fields are null.' },
    { wrong: 'A final method on a proxied bean is still intercepted.', right: 'A subclass cannot override a final method, so the call runs the original code directly on the proxy object. Advice is skipped and the proxy\'s null fields cause NullPointerExceptions.' },
    { wrong: 'The proxy and the bean are the same object.', right: 'They are two instances: the proxy and the target. Advice runs on the proxy, and your code runs on the target. Inside the target, this refers to the target, which is why self-calls skip advice.' },
    { wrong: 'Private methods can be @Transactional if the class is proxied with CGLIB.', right: 'Private methods are never intercepted, by either proxy type. Since Spring Framework 6.0, CGLIB proxies do cover protected and package-private methods for @Transactional.' },
  ],
  followUps: [
    { q: 'When would you prefer JDK proxies over CGLIB?', a: 'When beans are always used through interfaces and you want the proxy to expose only that contract, or when classes must stay final. In Boot that means setting spring.aop.proxy-target-class=false. CGLIB is the default mostly because injecting by class is common and fails with JDK proxies.' },
    { q: 'How are proxies handled in a GraalVM native image?', a: 'Native images cannot generate classes at runtime. Spring\'s AOT processing generates the CGLIB proxy classes at build time, and JDK proxy interfaces are registered as hints, so the same proxies exist in the native image.' },
    { q: 'Can a bean be proxied twice?', a: 'Usually no. Spring applies all advisors (transactions, caching, security, your aspects) through one proxy with an ordered interceptor chain. You can only get a proxy of a proxy if two different post-processors each wrap the bean, which is rare and usually a configuration mistake.' },
    { q: 'How do you get the real object behind a proxy?', a: 'AopUtils.getTargetClass(bean) gives the class. For the instance, cast to Advised and call getTargetSource().getTarget(), or use AopTestUtils.getTargetObject in tests. Production code should not need this; it bypasses the advice.' },
    { q: 'Why do Kotlin Spring apps need a special compiler plugin?', a: 'Kotlin classes and methods are final by default, and CGLIB cannot subclass or override them. The kotlin-spring (all-open) plugin opens classes annotated with Spring stereotypes, @Transactional and similar, so proxying works.' },
  ],
  predict: [
    {
      q: 'OrderService has a @Transactional method and no interface. Spring Boot defaults. What is printed?',
      code: `@Service
class OrderService {
  @Transactional
  public void place() { }
}

var bean = ctx.getBean(OrderService.class);
System.out.println(bean.getClass() == OrderService.class);
System.out.println(AopUtils.isCglibProxy(bean));
System.out.println(bean instanceof OrderService);`,
      options: ['true\nfalse\ntrue', 'false\ntrue\nfalse', 'false\ntrue\ntrue', 'true\ntrue\ntrue'],
      answer: 2,
      explain: 'The bean is a generated subclass, so its class is not OrderService itself, it is a CGLIB proxy, and it is still an instance of OrderService.',
    },
    {
      q: 'Billing is proxied with CGLIB (it has a @Transactional method). What is printed?',
      code: `@Service
class Billing {
  private final Clock clock;
  Billing(Clock clock) { this.clock = clock; }

  @Transactional
  public void charge() {
    System.out.println("charge " + (clock != null));
  }

  public final void audit() {
    System.out.println("audit " + (clock != null));
  }
}

billing.charge();
billing.audit();`,
      options: ['charge true\naudit false', 'charge true\naudit true', 'charge false\naudit false', 'charge false\naudit true'],
      answer: 0,
      explain: 'charge() is overridden and forwarded to the target, which has the clock. audit() is final, so it runs on the proxy instance, whose field was never set.',
    },
    {
      q: 'spring.aop.proxy-target-class=false. CardPayments implements Payments and has a @Transactional method. What is printed?',
      code: `Payments p = ctx.getBean(Payments.class);
System.out.println(p instanceof CardPayments);
System.out.println(Proxy.isProxyClass(p.getClass()));`,
      options: ['true\nfalse', 'true\ntrue', 'false\nfalse', 'false\ntrue'],
      answer: 3,
      explain: 'A JDK proxy only implements the interfaces, so it is not a CardPayments, and it is a java.lang.reflect.Proxy class.',
    },
  ],
  quiz: [
    {
      q: 'What proxy type does a Spring Boot app use by default for a @Transactional bean that implements an interface?',
      options: ['JDK dynamic proxy', 'CGLIB subclass proxy', 'No proxy; bytecode is woven at compile time', 'It depends on the JDK version'],
      answer: 1,
      explain: 'Spring Boot sets spring.aop.proxy-target-class=true, so it subclasses the class even when an interface exists.',
    },
    {
      q: 'Which of these can a CGLIB proxy intercept?',
      options: ['A final method', 'A private method', 'A method in a final class', 'A protected method annotated with @Transactional (Spring 6+)'],
      answer: 3,
      explain: 'Since Spring Framework 6.0, class-based proxies intercept protected and package-private methods too. Final and private methods, and final classes, are never possible.',
    },
    {
      q: 'With JDK proxies, a constructor parameter has the concrete type CardPayments. What happens?',
      options: ['BeanNotOfRequiredTypeException at startup', 'Spring switches to CGLIB for that bean automatically', 'The raw target is injected without the proxy', 'It works, because the proxy extends CardPayments'],
      answer: 0,
      explain: 'The JDK proxy only implements Payments, so it is not a CardPayments. Inject the interface or use class-based proxies.',
    },
    {
      q: 'Why is the constructor of a CGLIB-proxied bean not run a second time for the proxy?',
      options: ['CGLIB copies the target object', 'Spring creates the proxy instance with Objenesis, which skips constructors', 'The proxy uses a no-arg constructor that Spring generates', 'Constructors are not inherited, so nothing runs'],
      answer: 1,
      explain: 'Objenesis allocates the proxy without calling any constructor. That is why the proxy\'s fields stay null.',
    },
    {
      q: 'A @Transactional method calls this.audit(), which is also @Transactional(propagation = REQUIRES_NEW). What happens to audit()\'s settings?',
      options: ['A new transaction starts for audit()', 'Spring throws an exception', 'audit() runs in the caller\'s transaction; its own @Transactional settings are ignored', 'audit() runs with no transaction at all'],
      answer: 2,
      explain: 'this.audit() is a call on the target, not on the proxy, so no interceptor runs for it. It simply executes inside whatever transaction is already active.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
