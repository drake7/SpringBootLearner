// Spring core: AOP. The demo follows one call through an aspect's advice in order, on success and failure,
// plus the classic mistakes: forgetting to return from @Around, aspect ordering, and self-invocation.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const NODES = [
  { id: 'caller', label: 'Controller', sub: 'calls orders.place()' },
  { id: 'proxy', label: 'Proxy', sub: 'OrderService' },
  { id: 'around', label: '@Around', sub: 'timer' },
  { id: 'before', label: '@Before', sub: 'log arguments' },
  { id: 'target', label: 'place()', sub: 'your OrderService method' },
  { id: 'after', label: 'After advice', sub: '@AfterReturning or @AfterThrowing, then @After' },
  { id: 'aspect', lane: 'side', label: 'LoggingAspect', sub: 'pointcut: execution(* com.shop.service..*(..))' },
];

const SCENARIOS = [
  {
    id: 'ok', label: 'Success',
    intro: 'LoggingAspect has all five kinds of advice on every service method. place() returns normally.',
    nodes: NODES,
    steps: [
      { node: 'aspect', text: 'At startup the pointcut matches OrderService, so its bean is wrapped in a proxy.', kind: 'tx' },
      { node: 'caller', text: 'Calls orders.place(cmd).' },
      { node: 'proxy', text: 'The proxy builds the advice chain for place().' },
      { node: 'around', text: '@Around runs first and starts a timer, then calls pjp.proceed().', kind: 'tx' },
      { node: 'before', text: '@Before logs the arguments.', kind: 'tx' },
      { node: 'target', text: 'Your method runs and returns an OrderId.', kind: 'ok' },
      { node: 'after', text: '@AfterReturning sees the OrderId, then @After runs (like a finally block).', kind: 'tx' },
      { node: 'around', text: 'proceed() returns inside @Around. It stops the timer and returns the result.', kind: 'tx' },
      { node: 'caller', text: 'The controller gets the OrderId.', kind: 'ok' },
    ],
    outcome: { text: 'OrderId returned', ok: true, facts: [['Order', 'Around → Before → method → AfterReturning → After → Around']] },
    code: `@Aspect
@Component
class LoggingAspect {
  @Pointcut("execution(* com.shop.service..*(..))")
  void services() { }

  @Around("services()")
  Object time(ProceedingJoinPoint pjp) throws Throwable {
    long t = System.nanoTime();
    try { return pjp.proceed(); }
    finally { log(pjp, System.nanoTime() - t); }
  }

  @Before("services()") void args(JoinPoint jp) { }
  @AfterReturning(pointcut = "services()", returning = "r")
  void ok(Object r) { }
  @After("services()") void always() { }
}`,
  },
  {
    id: 'throw', label: 'Exception',
    intro: 'Same aspect. This time place() throws OutOfStockException.',
    nodes: NODES,
    steps: [
      { node: 'caller', text: 'Calls orders.place(cmd).' },
      { node: 'proxy', text: 'Builds the chain.' },
      { node: 'around', text: '@Around starts the timer and calls proceed().', kind: 'tx' },
      { node: 'before', text: '@Before logs the arguments.', kind: 'tx' },
      { node: 'target', text: 'place() throws OutOfStockException.', kind: 'bad' },
      { node: 'after', text: '@AfterReturning is skipped. @AfterThrowing sees the exception, then @After still runs.', kind: 'warn' },
      { node: 'around', text: 'proceed() throws inside @Around. Its finally block logs the time, and the exception keeps going.', kind: 'warn' },
      { node: 'caller', text: 'The controller receives OutOfStockException. @AfterThrowing observed it but did not swallow it.', kind: 'bad' },
    ],
    outcome: { text: 'OutOfStockException reaches the caller', ok: false, facts: [['@AfterReturning', 'not run'], ['@After', 'run (finally)']] },
    code: `@AfterThrowing(pointcut = "services()", throwing = "ex")
void failed(JoinPoint jp, Exception ex) {
  // Can log or translate, but cannot swallow:
  // the exception still propagates afterwards.
  log.warn("{} failed: {}", jp.getSignature(), ex.toString());
}`,
  },
  {
    id: 'noreturn', label: '@Around without return',
    intro: 'A new @Around advice times count(), which returns an int. The author forgot to return proceed()\'s value.',
    nodes: NODES,
    steps: [
      { node: 'caller', text: 'Calls orders.count(), which returns int.' },
      { node: 'proxy', text: 'Builds the chain.' },
      { node: 'around', text: '@Around calls pjp.proceed() but ignores what it returns.', kind: 'warn' },
      { node: 'target', text: 'count() returns 42.', kind: 'ok' },
      { node: 'around', text: 'The advice method is declared void, so the proxy receives null.', kind: 'bad' },
      { node: 'proxy', text: 'null cannot become an int.', kind: 'bad' },
      { node: 'caller', text: 'AopInvocationException: Null return value from advice does not match primitive return type. A method returning an object would silently get null instead.', kind: 'bad' },
    ],
    outcome: { text: 'AopInvocationException', ok: false, facts: [['For object return types', 'silently null', 'warn']] },
    code: `@Around("services()")
void time(ProceedingJoinPoint pjp) throws Throwable {  // BUG: void
  long t = System.nanoTime();
  pjp.proceed();                                     // value lost
  log(pjp, System.nanoTime() - t);
}

// Fix: return Object and return pjp.proceed()'s value.`,
  },
  {
    id: 'order', label: 'Two aspects',
    intro: 'SecurityAspect is @Order(1), LoggingAspect is @Order(2). The user is not allowed to place orders.',
    nodes: [
      { id: 'caller', label: 'Controller', sub: 'calls orders.place()' },
      { id: 'proxy', label: 'Proxy', sub: 'one chain, both aspects' },
      { id: 'sec', label: 'SecurityAspect', sub: '@Order(1): runs first' },
      { id: 'log', label: 'LoggingAspect', sub: '@Order(2)' },
      { id: 'target', label: 'OrderService.place()' },
      { id: 'aspect', lane: 'side', label: 'Advisor chain', sub: 'lower @Order = outer layer' },
    ],
    steps: [
      { node: 'aspect', text: 'Both aspects match place(). Spring sorts their advice by @Order into one chain.', kind: 'tx' },
      { node: 'caller', text: 'Calls orders.place(cmd).' },
      { node: 'proxy', text: 'Enters the chain from the outside in.' },
      { node: 'sec', text: 'SecurityAspect\'s @Before runs first, because @Order(1) has higher precedence.', kind: 'tx' },
      { node: 'sec', text: 'The user lacks the ORDER_WRITE role. It throws AccessDeniedException.', kind: 'bad' },
      { node: 'caller', text: 'The exception goes straight back. LoggingAspect and place() never ran, so nothing was logged.', kind: 'bad' },
    ],
    outcome: { text: 'AccessDeniedException; logging never ran', ok: false, facts: [['On the way out', 'the order reverses']] },
    code: `@Aspect @Component @Order(1)
class SecurityAspect {
  @Before("execution(* com.shop.service.OrderService.place(..))")
  void check() { if (!allowed()) throw new AccessDeniedException("no"); }
}

@Aspect @Component @Order(2)
class LoggingAspect { /* ... */ }
// Want every attempt logged? Give logging the lower
// number so it wraps security.`,
  },
  {
    id: 'self', label: 'Self-invocation',
    intro: 'OrderService.placeAll() loops and calls this.place() for each command.',
    nodes: [
      { id: 'caller', label: 'BatchJob', sub: 'calls orders.placeAll()' },
      { id: 'proxy', label: 'Proxy', sub: 'advises placeAll()' },
      { id: 'all', label: 'placeAll()', sub: 'on the target' },
      { id: 'target', label: 'this.place()', sub: 'plain Java call' },
      { id: 'aspect', lane: 'side', label: 'LoggingAspect', sub: 'only sees calls through the proxy' },
    ],
    steps: [
      { node: 'caller', text: 'Calls orders.placeAll(cmds).' },
      { node: 'proxy', text: 'Advice runs once, for placeAll().', kind: 'tx' },
      { node: 'aspect', text: 'Logs placeAll().', kind: 'tx' },
      { node: 'all', text: 'placeAll() runs on the target and calls this.place(cmd) in a loop.' },
      { node: 'target', text: 'Each place() call is a normal method call on the target. The proxy never sees it.', kind: 'warn' },
      { node: 'caller', text: 'Only one log line for the whole batch, and no timings for each order.', kind: 'bad' },
    ],
    outcome: { text: 'Advice ran only for placeAll()', ok: false, facts: [['Fix', 'call place() through another bean, or use AspectJ weaving']] },
    code: `@Service
class OrderService {
  public void placeAll(List<Cmd> cmds) {
    cmds.forEach(c -> this.place(c));  // not advised
  }

  public OrderId place(Cmd c) { /* ... */ }
}`,
  },
];

export const lesson = {
  prefix: 'ao',
  description: 'Spring AOP explained: aspects, pointcuts and the five kinds of advice, the order they run in on success and failure, @Order between aspects, @Around pitfalls and self-invocation.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'Aspect-oriented programming (AOP) lets you write code for a cross-cutting concern, such as logging, timing, security or transactions, once, and apply it to many methods without touching them.',
      'In Spring you write an aspect: a class with a pointcut, which says which methods it applies to, and advice, which says what to run and when. Spring applies it by wrapping matching beans in proxies, so it only works for calls into Spring beans, and only at method boundaries.',
    ],
    how: [
      'You annotate a bean with @Aspect and give it advice methods such as @Around("execution(* com.shop.service..*(..))").',
      'At startup Spring checks every bean against every pointcut. Matching beans are wrapped in a proxy.',
      'When a matching method is called through the proxy, Spring builds a chain of the advice that applies, sorted by aspect @Order.',
      'Within one aspect, the advice runs in a fixed order: @Around (before proceed), @Before, the method, then @AfterReturning or @AfterThrowing, then @After, then the rest of @Around.',
      'Calls that do not go through the proxy, such as this.method(), never run advice.',
    ],
    terms: [
      ['Join point', 'A point where advice can run. In Spring AOP that is always the execution of a method on a Spring bean.'],
      ['Pointcut', 'An expression that selects join points, such as execution(...), within(...), @annotation(...) or bean(...).'],
      ['Advice', 'The code that runs: @Before, @AfterReturning, @AfterThrowing, @After (always, like finally) or @Around (wraps the call).'],
      ['Aspect', 'A class that groups pointcuts and advice for one concern, marked @Aspect and registered as a bean.'],
      ['Weaving', 'Linking aspects to code. Spring AOP weaves at runtime with proxies. Full AspectJ can weave at compile or load time and also covers fields, constructors and self-calls.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Aspect
@Component
class TimingAspect {
  @Around("@annotation(com.shop.Timed)")
  Object time(ProceedingJoinPoint pjp) throws Throwable {
    long start = System.nanoTime();
    try {
      return pjp.proceed();      // run the real method
    } finally {
      long ms = (System.nanoTime() - start) / 1_000_000;
      System.out.println(pjp.getSignature() + " " + ms + " ms");
    }
  }
}`,
    },
    readMore: [
      { title: 'Aspect-oriented programming with Spring', url: 'https://docs.spring.io/spring-framework/reference/core/aop.html', note: 'Spring reference' },
      { title: 'Declaring advice (and advice ordering)', url: 'https://docs.spring.io/spring-framework/reference/core/aop/ataspectj/advice.html', note: 'Spring reference' },
      { title: 'Declaring a pointcut', url: 'https://docs.spring.io/spring-framework/reference/core/aop/ataspectj/pointcuts.html', note: 'Spring reference' },
      { title: 'AOP in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/features/aop.html', note: 'Spring Boot reference' },
    ],
  },
  sayIt: 'AOP lets me apply a cross-cutting concern, like logging or security, to many methods from one aspect. A pointcut selects the methods, and advice says when to run: before, after returning, after throwing, after (like finally), or around. Spring AOP works through proxies, so it only advises public calls into beans from outside, and self-calls skip it. @Around must call proceed() and return its value, and @Order decides which aspect wraps which.',
  demoTitle: 'Follow the advice chain',
  demoIntro: 'Pick a scenario and step through the advice in the order Spring actually runs it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'AOP scenarios'),
  code: [
    {
      label: '@Around return',
      bad: { title: 'Result is lost', code: `@Around("services()")
void time(ProceedingJoinPoint pjp)
    throws Throwable {
  pjp.proceed();  // value dropped
}` },
      good: { title: 'Return what proceed() returns', code: `@Around("services()")
Object time(ProceedingJoinPoint pjp)
    throws Throwable {
  return pjp.proceed();
}` },
    },
    {
      label: 'Annotation pointcut',
      lang: 'java',
      code: `@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@interface Audited { String action(); }

@Aspect @Component
class AuditAspect {
  // Binds the annotation, so the advice can read it.
  @AfterReturning("@annotation(audited)")
  void record(JoinPoint jp, Audited audited) {
    audit.write(audited.action(), jp.getArgs());
  }
}

@Service
class RefundService {
  @Audited(action = "refund")
  public void refund(OrderId id) { /* ... */ }
}`,
    },
    {
      label: 'Pointcut designators',
      lang: 'java',
      code: `// Any public method in the service package or below
execution(public * com.shop.service..*(..))

// Any method of classes in that package (no subpackages)
within(com.shop.service.*)

// Methods annotated with @Timed
@annotation(com.shop.Timed)

// Methods of classes annotated with @Service
@within(org.springframework.stereotype.Service)

// Spring-only: beans by name
bean(*Repository)

// Combine with && || !
execution(* com.shop..*(..)) && !bean(healthIndicator)`,
    },
  ],
  misconceptions: [
    { wrong: 'Spring AOP can advise any method call.', right: 'Only calls that go through a Spring proxy: method executions on beans, called from outside the bean. Private methods, self-calls, static methods and objects you create with new are never advised. Full AspectJ weaving is needed for those.' },
    { wrong: '@After runs only when the method succeeds.', right: '@After always runs, like a finally block. Use @AfterReturning for success only, and @AfterThrowing for failures only.' },
    { wrong: '@AfterThrowing can swallow the exception.', right: 'It can observe the exception, or throw a different one, but it cannot stop the exception from propagating. Only @Around, by catching it around proceed(), can turn a failure into a normal return.' },
    { wrong: '@Around without proceed() still runs the method.', right: 'The method runs only if the advice calls proceed(). Forgetting it skips the method entirely, and forgetting to return its value gives the caller null (or AopInvocationException for a primitive return type).' },
    { wrong: 'Aspects run in the order Spring finds them.', right: 'Without @Order the order between aspects is undefined. With @Order, the lowest value has the highest precedence: it runs first on the way in and last on the way out.' },
  ],
  followUps: [
    { q: 'What is the difference between Spring AOP and AspectJ?', a: 'Spring AOP is proxy-based, runs at runtime, and only advises method executions on Spring beans. AspectJ is a full AOP language that weaves bytecode at compile time or load time, so it can advise field access, constructors, static methods and self-calls, with no proxy overhead. Spring uses AspectJ\'s annotations and pointcut language, but not its weaver, unless you configure load-time weaving.' },
    { q: 'Which Spring features are built on AOP?', a: '@Transactional, @Cacheable and the other cache annotations, @Async, @Retryable, method security (@PreAuthorize), and @Validated method validation. They all add an advisor to the bean\'s proxy, which is why they share the self-invocation limitation.' },
    { q: 'How does @Around differ from @Before plus @AfterReturning?', a: '@Around wraps the call. It decides whether and when to call proceed(), can change the arguments, replace the return value, retry, or catch exceptions. @Before and @After* only observe. Use the weakest advice that does the job, since @Around is easy to get wrong.' },
    { q: 'How do you test an aspect?', a: 'Start a small Spring context with the aspect and a test bean (for example @SpringBootTest(classes = {...}) or an ApplicationContextRunner), call the bean through the context, and assert the side effect. Testing the advice method alone misses the pointcut, which is where most bugs are.' },
    { q: 'Does AOP add much overhead?', a: 'Each advised call goes through the proxy and the interceptor chain, which costs a little: noticeable only for very hot, tiny methods. The bigger cost is accidental: a broad pointcut like execution(* *(..)) advises far more beans than intended. Keep pointcuts narrow, ideally annotation-based.' },
  ],
  predict: [
    {
      q: 'One aspect has all five advice types on run(). run() returns normally. What is printed?',
      code: `@Around("execution(* Job.run())")
Object around(ProceedingJoinPoint pjp) throws Throwable {
  System.out.println("around-in");
  Object r = pjp.proceed();
  System.out.println("around-out");
  return r;
}
@Before("execution(* Job.run())")
void before() { System.out.println("before"); }
@AfterReturning("execution(* Job.run())")
void ok() { System.out.println("returned"); }
@After("execution(* Job.run())")
void after() { System.out.println("after"); }

// Job.run() prints "run"`,
      options: ['before\naround-in\nrun\nafter\nreturned\naround-out', 'around-in\nbefore\nrun\nreturned\nafter\naround-out', 'around-in\nbefore\nrun\nafter\nreturned\naround-out', 'around-in\nrun\nbefore\nreturned\nafter\naround-out'],
      answer: 1,
      explain: 'Inside one aspect, @Around enters first, then @Before, then the method. On the way out, @AfterReturning runs before @After (since Spring 5.2.7), and @Around finishes last.',
    },
    {
      q: 'Same aspect, but run() throws IllegalStateException. The caller catches and prints the class name. What is printed?',
      code: `@AfterThrowing("execution(* Job.run())")
void failed() { System.out.println("threw"); }
// plus around-in / before / returned / after / around-out
// advice from the previous question (no try/finally)

try {
  job.run();   // prints "run", then throws
} catch (IllegalStateException e) {
  System.out.println("caught");
}`,
      options: ['around-in\nbefore\nrun\nthrew\nafter\ncaught', 'around-in\nbefore\nrun\nthrew\nafter\naround-out\ncaught', 'around-in\nbefore\nrun\nafter\nthrew\ncaught', 'around-in\nbefore\nrun\nthrew\nreturned\nafter\ncaught'],
      answer: 0,
      explain: '@AfterReturning is skipped and @AfterThrowing runs, then @After. proceed() throws inside @Around, so "around-out" never prints, and the exception reaches the caller.',
    },
    {
      q: 'name() returns "Ada". What does the caller print?',
      code: `@Around("execution(* Users.name())")
void wrap(ProceedingJoinPoint pjp) throws Throwable {
  pjp.proceed();
}

System.out.println(users.name());`,
      options: ['Ada', 'An empty line', 'null', 'AopInvocationException'],
      answer: 2,
      explain: 'The advice returns nothing, so the proxy returns null for the String. Only primitive return types throw AopInvocationException.',
    },
  ],
  quiz: [
    {
      q: 'In Spring AOP, what is a join point?',
      options: ['A field read or write', 'A constructor call', 'The execution of a method on a Spring bean', 'Any line of code'],
      answer: 2,
      explain: 'Spring AOP only supports method execution join points. AspectJ supports many more.',
    },
    {
      q: 'Which advice runs whether the method returns normally or throws?',
      options: ['@After', '@AfterReturning', '@AfterThrowing', '@Before'],
      answer: 0,
      explain: '@After behaves like a finally block.',
    },
    {
      q: 'AuditAspect is @Order(1) and TimingAspect is @Order(2), and both use @Around on the same method. Which is the outer layer?',
      options: ['TimingAspect, because higher numbers wrap lower ones', 'Undefined; @Order is ignored for aspects', 'They run in parallel', 'AuditAspect: it enters first and exits last'],
      answer: 3,
      explain: 'The lowest @Order value has the highest precedence, so it is the outermost wrapper.',
    },
    {
      q: 'A helper method in the same class calls an advised method with this.save(). What happens?',
      options: ['The advice runs as usual', 'The advice does not run, because the call does not go through the proxy', 'Spring throws an exception', 'The advice runs twice'],
      answer: 1,
      explain: 'this refers to the target, not the proxy. Move the method to another bean, or use AspectJ weaving.',
    },
    {
      q: 'Which pointcut designator is specific to Spring AOP and not part of AspectJ?',
      options: ['execution', 'within', 'bean', '@annotation'],
      answer: 2,
      explain: 'bean(name) matches Spring beans by name or pattern. The others come from AspectJ.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
