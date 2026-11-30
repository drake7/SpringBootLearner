// Spring core: circular dependencies. The demo shows how the container detects a cycle, why constructor
// cycles can never be resolved, how early references work when cycles are allowed, and the real fixes.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const REG = { id: 'reg', lane: 'side', label: 'Singleton registry', sub: 'beans in creation + early references' };
const cycleNodes = (how) => [
  { id: 'a', label: 'Create OrderService', sub: `needs CustomerService (${how})` },
  { id: 'b', label: 'Create CustomerService', sub: `needs OrderService (${how})` },
  { id: 'check', label: 'OrderService again?', sub: 'is it already being created?' },
  { id: 'end', label: 'Result' },
  REG,
];

const BOX = `┌─────┐
|  orderService
↑     ↓
|  customerService
└─────┘`;

const SCENARIOS = [
  {
    id: 'ctor', label: 'Constructor cycle',
    intro: 'OrderService and CustomerService each take the other in their constructor.',
    nodes: cycleNodes('constructor'),
    steps: [
      { node: 'a', text: 'Starts creating orderService. To call its constructor it first needs a CustomerService.' },
      { node: 'reg', text: 'Marks orderService as "currently in creation". No object exists yet, because the constructor has not run.', kind: 'tx' },
      { node: 'b', text: 'Starts creating customerService. Its constructor needs an OrderService.' },
      { node: 'check', text: 'Looks up orderService: it is in creation, and there is no instance to hand out.', kind: 'warn' },
      { node: 'reg', text: 'Neither constructor can ever run first. Throws BeanCurrentlyInCreationException.', kind: 'bad' },
      { node: 'end', text: 'Boot\'s failure analyzer prints the cycle as a box and stops startup.', kind: 'bad' },
    ],
    outcome: { text: 'BeanCurrentlyInCreationException', ok: false, facts: [['Fixable by config?', 'no: needs a code change']] },
    code: `@Service
class OrderService {
  OrderService(CustomerService customers) { /* ... */ }
}

@Service
class CustomerService {
  CustomerService(OrderService orders) { /* ... */ }
}

// APPLICATION FAILED TO START
// The dependencies of some of the beans in the
// application context form a cycle:
${BOX}`,
  },
  {
    id: 'field', label: 'Field cycle (Boot default)',
    intro: 'The same cycle with @Autowired fields. Spring could resolve it, but Spring Boot forbids it by default.',
    nodes: cycleNodes('field'),
    steps: [
      { node: 'a', text: 'Calls the OrderService constructor (no arguments). The object exists, but its fields are empty.' },
      { node: 'reg', text: 'allow-circular-references is false (the Boot default since 2.6), so no early reference is published.', kind: 'tx' },
      { node: 'b', text: 'Creates CustomerService and tries to fill its OrderService field.' },
      { node: 'check', text: 'orderService is in creation, and early references are not allowed.', kind: 'warn' },
      { node: 'reg', text: 'Throws BeanCurrentlyInCreationException.', kind: 'bad' },
      { node: 'end', text: 'Boot prints the cycle box, plus the hint: relying on circular references is discouraged and they are prohibited by default.', kind: 'bad' },
    ],
    outcome: { text: 'BeanCurrentlyInCreationException', ok: false, facts: [['Boot property', 'spring.main.allow-circular-references=false']] },
    code: `@Service
class OrderService {
  @Autowired CustomerService customers;
}

@Service
class CustomerService {
  @Autowired OrderService orders;
}
// Spring Boot 2.6+ fails at startup, even though
// field injection could technically be resolved.`,
  },
  {
    id: 'allowed', label: 'Field cycle (allowed)',
    intro: 'Same field cycle, with spring.main.allow-circular-references=true.',
    nodes: cycleNodes('field'),
    steps: [
      { node: 'a', text: 'Calls the OrderService constructor. The object exists, with empty fields.' },
      { node: 'reg', text: 'Publishes an early reference to the half-built orderService (the "singleton factory" level of the registry).', kind: 'tx' },
      { node: 'b', text: 'Creates CustomerService and needs an OrderService for its field.' },
      { node: 'check', text: 'orderService is in creation, but an early reference exists.', kind: 'warn' },
      { node: 'reg', text: 'Hands the early reference to CustomerService. If OrderService needs a proxy, AOP builds it now, early.', kind: 'tx' },
      { node: 'a', text: 'CustomerService finishes. OrderService gets its field and finishes too.' },
      { node: 'end', text: 'The context starts, but CustomerService briefly held a bean that was not fully initialized.', kind: 'ok' },
    ],
    outcome: { text: 'Context starts', ok: true, facts: [['Risk', 'half-built bean seen early; breaks with @Async', 'warn']] },
    code: `# application.properties
spring.main.allow-circular-references=true
# Works for field and setter cycles only.
# Treat it as a temporary escape hatch, not a fix.`,
  },
  {
    id: 'lazy', label: '@Lazy',
    intro: 'Back to constructor injection, but CustomerService marks its OrderService parameter @Lazy.',
    nodes: [
      { id: 'a', label: 'Create OrderService', sub: 'needs CustomerService' },
      { id: 'b', label: 'Create CustomerService', sub: '@Lazy OrderService' },
      { id: 'proxy', label: 'Lazy proxy', sub: 'stands in for OrderService' },
      { id: 'end', label: 'First real call', sub: 'proxy finds the real bean' },
      REG,
    ],
    steps: [
      { node: 'a', text: 'Starts creating orderService. Needs a CustomerService first.' },
      { node: 'b', text: 'Creates customerService. Its constructor parameter is @Lazy OrderService.' },
      { node: 'proxy', text: 'Instead of resolving orderService now, Spring injects a lazy-resolution proxy.', kind: 'tx' },
      { node: 'a', text: 'customerService is done, so the OrderService constructor runs and orderService is created.', kind: 'ok' },
      { node: 'end', text: 'Later, the first call on the proxy looks up the real orderService, which now exists.', kind: 'ok' },
      { node: 'reg', text: 'No early half-built reference was needed. The cycle still exists in the design, though.', kind: 'warn' },
    ],
    outcome: { text: 'Context starts', ok: true, facts: [['Cycle still in design', 'yes', 'warn']] },
    code: `@Service
class CustomerService {
  private final OrderService orders;   // a lazy proxy

  CustomerService(@Lazy OrderService orders) {
    this.orders = orders;
  }
}`,
  },
  {
    id: 'extract', label: 'Extract a third bean',
    intro: 'Both services only needed each other for price rules, so that logic moves to a new PricingRules bean.',
    nodes: [
      { id: 'p', label: 'Create PricingRules', sub: 'no dependencies on either' },
      { id: 'a', label: 'Create OrderService', sub: 'needs PricingRules' },
      { id: 'b', label: 'Create CustomerService', sub: 'needs PricingRules' },
      { id: 'end', label: 'Result' },
      { id: 'reg', lane: 'side', label: 'Singleton registry', sub: 'plain top-down creation' },
    ],
    steps: [
      { node: 'a', text: 'Starts orderService. Needs PricingRules.' },
      { node: 'p', text: 'Creates pricingRules. It depends on neither service.', kind: 'ok' },
      { node: 'reg', text: 'Caches pricingRules.', kind: 'tx' },
      { node: 'a', text: 'new OrderService(pricingRules).', kind: 'ok' },
      { node: 'b', text: 'new CustomerService(pricingRules). It gets the same cached instance.', kind: 'ok' },
      { node: 'end', text: 'A plain dependency graph with no loops: nothing special to explain to the next reader.', kind: 'ok' },
    ],
    outcome: { text: 'Context starts, no cycle', ok: true, facts: [['Best fix', 'yes']] },
    code: `@Component
class PricingRules {
  Money priceFor(Customer c, Order o) { /* ... */ }
}

@Service
class OrderService {
  OrderService(PricingRules rules) { /* ... */ }
}

@Service
class CustomerService {
  CustomerService(PricingRules rules) { /* ... */ }
}`,
  },
];

export const lesson = {
  prefix: 'cy',
  description: 'Spring circular dependencies: why constructor cycles fail, why Spring Boot forbids field cycles by default, how early references work, and how @Lazy, events or a third bean break the loop.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'A circular dependency is a loop in the bean graph: A needs B and B needs A, directly or through a longer chain such as A → B → C → A.',
      'Spring creates beans in dependency order, so a loop means one of them would have to exist before it has been built. Sometimes Spring can work around that, but usually a cycle is a sign that two classes share a responsibility that belongs somewhere else.',
    ],
    how: [
      'While Spring creates a bean, it marks the bean as "currently in creation".',
      'If, during that creation, something asks for the same bean again, Spring has found a cycle.',
      'With constructor injection the object does not exist yet, so the cycle can never be resolved. Spring throws BeanCurrentlyInCreationException.',
      'With field or setter injection the object exists before its fields are set. Spring can hand out an early reference to it, but Spring Boot turns that off by default (spring.main.allow-circular-references=false).',
      'Real fixes change the design: move the shared logic into a third bean, publish an event instead of calling back, or as a last resort make one side @Lazy.',
    ],
    terms: [
      ['BeanCurrentlyInCreationException', 'Thrown when a bean is requested while it is still being created and there is no way to give out a usable reference.'],
      ['Early reference', 'A reference to a bean that has been constructed but not yet fully injected and initialized, handed out only to break a cycle.'],
      ['Three-level singleton cache', 'Finished singletons, early references already handed out, and factories that can create an early reference (and an early AOP proxy) when needed.'],
      ['@Lazy injection point', 'Injects a proxy that looks up the real bean on its first method call, so the dependency does not have to exist yet.'],
      ['allow-circular-references', 'A Spring Boot property, false by default since 2.6. Setting it to true re-enables early references for field and setter cycles.'],
    ],
    example: {
      title: 'Smallest example (fails at startup)',
      code: `@Service
class A {
  A(B b) { }
}

@Service
class B {
  B(A a) { }
}
// BeanCurrentlyInCreationException:
// Requested bean is currently in creation:
// Is there an unresolvable circular reference?`,
    },
    readMore: [
      { title: 'Dependency resolution and circular dependencies', url: 'https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html', note: 'Spring reference' },
      { title: '@Lazy Javadoc', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/Lazy.html', note: 'lazy injection points' },
      { title: 'Common application properties', url: 'https://docs.spring.io/spring-boot/appendix/application-properties/index.html', note: 'spring.main.allow-circular-references' },
    ],
  },
  sayIt: 'A circular dependency is a loop in the bean graph. With constructor injection it can never be resolved, because neither object can be built first, so Spring throws BeanCurrentlyInCreationException. With field injection Spring could hand out an early, half-built reference, but Spring Boot has forbidden that by default since 2.6. I treat a cycle as a design smell: I extract the shared logic into a third bean or use an event, and only use @Lazy as a stopgap.',
  demoTitle: 'Follow the loop',
  demoIntro: 'Pick a scenario and step through how the container reacts when a bean asks for itself through another bean.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Circular dependency scenarios'),
  code: [
    {
      label: 'Break with an event',
      note: 'CustomerService only called back into OrderService to react to a new order. An event removes the back-reference.',
      bad: { title: 'Two services that call each other', code: `@Service
class OrderService {
  OrderService(CustomerService c) { }
  void place(Order o) {
    customers.addPoints(o);
  }
}

@Service
class CustomerService {
  CustomerService(OrderService o) { }
  void addPoints(Order o) {
    orders.findRecent(o.customer());
  }
}` },
      good: { title: 'One direction plus an event', code: `@Service
class OrderService {
  private final ApplicationEventPublisher events;
  OrderService(ApplicationEventPublisher e) {
    this.events = e;
  }
  void place(Order o) {
    events.publishEvent(new OrderPlaced(o));
  }
}

@Service
class CustomerService {
  @EventListener
  void on(OrderPlaced e) { /* add points */ }
}` },
    },
    {
      label: 'ObjectProvider',
      lang: 'java',
      code: `@Service
class CustomerService {
  private final ObjectProvider<OrderService> orders;

  CustomerService(ObjectProvider<OrderService> orders) {
    this.orders = orders;   // nothing resolved yet
  }

  List<Order> recent(Customer c) {
    return orders.getObject().findRecent(c);
  }
}`,
    },
    {
      label: 'Find the cycle in a test',
      lang: 'java',
      code: `// Fails fast in CI if anyone adds a cycle, because
// the full context is started with Boot's defaults.
@SpringBootTest
class ContextStartsTest {
  @Test
  void contextLoads() { }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'Spring resolves circular dependencies automatically.', right: 'It never resolves constructor cycles. It could resolve field or setter cycles with early references, but Spring Boot has disabled that by default since 2.6, so most Boot apps fail at startup.' },
    { wrong: 'Switching to field injection is the fix for a constructor cycle.', right: 'It only moves the problem, and on Boot it still fails unless you also set allow-circular-references=true. The loop in the design remains. Break the loop instead.' },
    { wrong: '@Lazy removes the circular dependency.', right: '@Lazy hides it: one side gets a proxy that resolves the real bean on first use. Startup works, but the classes still depend on each other, and errors move from startup to the first call.' },
    { wrong: 'Prototype beans can be in a cycle if the singletons around them are fine.', right: 'Cycles that involve only prototype beans are never resolvable: each request would create a new instance, which needs another new instance, forever. Spring throws BeanCurrentlyInCreationException.' },
    { wrong: 'Setting allow-circular-references=true is harmless.', right: 'Beans in the cycle see each other half-initialized, and beans wrapped by post-processors that do not support early references, such as @Async, fail with "injected into other beans in its raw version". It is an escape hatch for upgrades, not a fix.' },
  ],
  followUps: [
    { q: 'How does Spring resolve a setter-injection cycle when it is allowed?', a: 'It keeps three maps: finished singletons, early references already handed out, and factories that can produce an early reference. After the constructor runs, the bean\'s factory is registered. When the cycle asks for the bean, the factory is called, which also lets AOP create the proxy early through getEarlyBeanReference. The partially built object is then handed out and finished later.' },
    { q: 'Why did Spring Boot 2.6 prohibit circular references by default?', a: 'Because a cycle is almost always a design problem, and resolving it silently hides that. Early references also expose half-initialized beans and interact badly with some proxies. Failing at startup forces the team to notice and fix it.' },
    { q: 'Can a cycle exist across @Configuration classes?', a: 'Yes. A @Bean method parameter is a dependency like any other, so config A needing a bean from config B, which needs a bean from A, is the same cycle. Splitting configuration differently, or making one @Bean method take an ObjectProvider, breaks it.' },
    { q: 'What does the error look like and how do you find the loop?', a: 'Spring Boot\'s failure analyzer prints the cycle as a box listing each bean, where it is defined, and which field or parameter creates the link. Follow the arrows: the class with the least reason to know about the other usually holds the link to remove.' },
    { q: 'Is a cycle between packages or modules a problem even if Spring is happy?', a: 'Yes. A cycle between packages makes them impossible to understand or release separately. Tools such as ArchUnit or Spring Modulith can enforce one-way dependencies in tests, independently of how Spring wires the beans.' },
  ],
  review: [
    {
      title: 'Startup fails after a Spring Boot upgrade',
      brief: 'After moving an old service from Spring Boot 2.5 to 4.x, it no longer starts. Nothing in the business code changed.',
      evidence: [
        { label: 'Startup log', lang: 'log', code: `***************************
APPLICATION FAILED TO START
***************************
Description:
The dependencies of some of the beans in the application context form a cycle:
┌─────┐
|  invoiceService (field private ...TaxService InvoiceService.tax)
↑     ↓
|  taxService (field private ...InvoiceService TaxService.invoices)
└─────┘
Action:
Relying upon circular references is discouraged and they are prohibited by default.` },
        { label: 'TaxService.java', code: `@Service
class TaxService {
  @Autowired
  private InvoiceService invoices;

  BigDecimal rateFor(Invoice i) {
    // only needs the customer's country
    return lookup(invoices.countryOf(i));
  }
}` },
      ],
      diagnosis: {
        prompt: 'Why does it fail now?',
        options: [
          { text: 'The field-injection cycle always existed. Boot 2.6+ forbids circular references by default, so it now fails at startup.', points: 50, why: 'Right. Boot 2.5 resolved it silently with an early reference.' },
          { text: 'Field injection is no longer supported in Spring 7.', points: 10, why: 'Field injection still works. Only the cycle is the problem.' },
          { text: 'A bean is missing from component scanning.', points: 0, why: 'That gives NoSuchBeanDefinitionException, not a cycle box.' },
          { text: 'The two services are now prototypes.', points: 5, why: 'Their scope did not change; @Service beans are singletons.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Move countryOf() into a small CustomerLookup bean that both use, and switch to constructor injection.', points: 50, why: 'Best. The loop is gone and the dependencies are explicit.' },
          { text: 'Add @Lazy to TaxService\'s InvoiceService dependency.', points: 30, why: 'It starts, but the cycle remains and the next change may trip over it.' },
          { text: 'Set spring.main.allow-circular-references=true.', points: 15, why: 'Acceptable for a day during an upgrade, but it brings back the old hidden behavior.' },
          { text: 'Make both beans @Scope("prototype").', points: 0, why: 'Prototype cycles can never be resolved, so this makes it worse.' },
        ],
      },
      explain: 'The cycle existed all along. Boot 2.6 changed the default to fail fast, so upgrades surface old cycles. Removing the shared responsibility from one side is the lasting fix.',
    },
    {
      title: '@Async breaks a cycle that used to work',
      brief: 'The team runs with allow-circular-references=true. After adding @Async to a method on ReportService, startup fails.',
      evidence: [
        { label: 'Startup log', lang: 'log', code: `BeanCurrentlyInCreationException: Error creating bean with name 'reportService':
Bean with name 'reportService' has been injected into other beans [exportService]
in its raw version as part of a circular reference, but has eventually been wrapped.
This means that said other beans do not use the final version of the bean.` },
        { label: 'ReportService.java', code: `@Service
class ReportService {
  @Autowired ExportService export;   // ExportService has @Autowired ReportService

  @Async
  public void buildNightly() { /* ... */ }
}` },
      ],
      diagnosis: {
        prompt: 'What is happening?',
        options: [
          { text: 'ExportService received the early raw ReportService. Later the @Async post-processor wrapped it in a proxy, so the two would disagree, and Spring refuses.', points: 50, why: 'Right. The @Async post-processor cannot create its proxy early, so the early reference is the raw object.' },
          { text: '@EnableAsync is missing.', points: 10, why: 'Without @EnableAsync there would be no wrapping and no error. The error proves the async proxy is being created.' },
          { text: 'The thread pool is too small.', points: 0, why: 'This fails during startup, long before any task runs.' },
          { text: '@Transactional and @Async cannot be combined.', points: 5, why: 'They can be. The early raw reference is the problem.' },
        ],
      },
      fix: {
        prompt: 'What is the right fix?',
        options: [
          { text: 'Break the cycle: move the logic ExportService needs out of ReportService, or let ExportService publish an event.', points: 50, why: 'Best. With no cycle there is no early reference, and every bean gets the final proxy.' },
          { text: 'Mark the ReportService dependency in ExportService as @Lazy.', points: 35, why: 'This works because the lazy proxy resolves the final, wrapped bean later. The cycle remains, though.' },
          { text: 'Remove @Async and run the work on the caller\'s thread.', points: 10, why: 'Startup works, but you lost the feature you needed.' },
          { text: 'Call setAllowRawInjectionDespiteWrapping(true) on the bean factory.', points: 0, why: 'ExportService would call the raw bean, so its calls silently skip @Async.' },
        ],
      },
      explain: 'Early references only work cleanly when every post-processor can build its proxy early. The AOP auto-proxy creator can (so @Transactional cycles survive), but the @Async post-processor cannot, which is why the error appears only after adding @Async.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
