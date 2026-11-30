// Java core: design patterns as they appear in Java and Spring. The demo follows a request through
// the pattern Spring (or your code) applies: singleton beans, strategy maps, template callbacks,
// proxies, transaction-aware observers and decorators.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SPRING = { id: 'spring', lane: 'side', label: 'Spring container', sub: 'wires the pattern for you' };

const SCENARIOS = [
  {
    id: 'singleton', label: 'Singleton bean with state',
    intro: 'PriceService is a normal @Service (a singleton) with a field currentCustomer that each request sets before calculating a price. Two requests arrive together.',
    nodes: [
      { id: 'r1', label: 'request A', sub: 'currentCustomer = Ana (gold)' },
      { id: 'r2', label: 'request B', sub: 'currentCustomer = Bo (none)' },
      { id: 'calc', label: 'A: calculate()', sub: 'reads the field' },
      { id: 'wrong', label: 'A gets Bo\'s price' },
      { id: 'fix', label: 'stateless method', sub: 'customer as a parameter' },
      SPRING,
    ],
    steps: [
      { node: 'spring', text: 'By default every bean is a singleton: one instance shared by all threads.', kind: 'tx' },
      { node: 'r1', text: 'Request A stores Ana in the shared field.' },
      { node: 'r2', text: 'Before A reads it, request B overwrites it with Bo.', kind: 'warn' },
      { node: 'calc', text: 'A now calculates with whatever the field holds.' },
      { node: 'wrong', text: 'Ana sees Bo\'s price, without her gold discount. Rare in tests, common under load.', kind: 'bad' },
      { node: 'fix', text: 'Keep singletons stateless: pass per-request data as parameters, or keep it in local variables.', kind: 'ok' },
    ],
    outcome: { text: 'Requests see each other\'s data', ok: false, facts: [['Singleton beans', 'must be stateless or thread-safe'], ['Per-request state', 'parameters, or request scope']] },
    code: `@Service
class PriceService {
    private Customer currentCustomer;           // shared by all requests

    Money price(Customer c, Product p) {        // fixed: no field, just a parameter
        return p.price().minus(discountFor(c));
    }
}`,
  },
  {
    id: 'strategy', label: 'Strategy from a map of beans',
    intro: 'Three @Component classes implement PaymentMethod and are named "card", "bank" and "wallet". CheckoutService injects Map<String, PaymentMethod> and pays with methods.get(request.type()).',
    nodes: [
      { id: 'beans', label: '3 PaymentMethod beans', sub: 'card · bank · wallet' },
      { id: 'map', label: 'Map<String, PaymentMethod>', sub: 'bean name → bean' },
      { id: 'pick', label: 'get("card")' },
      { id: 'pay', label: 'CardPayment.pay()', sub: 'no if/else, no switch' },
      SPRING,
    ],
    steps: [
      { node: 'beans', text: 'Each payment method is its own class with the same interface: that is the Strategy pattern.' },
      { node: 'spring', text: 'When you inject a Map<String, T>, Spring fills it with every bean of type T, keyed by bean name.', kind: 'tx' },
      { node: 'map', text: 'CheckoutService gets all strategies without knowing their classes.', kind: 'ok' },
      { node: 'pick', text: 'The request type selects one.' },
      { node: 'pay', text: 'Adding PayPal later means adding one class. CheckoutService does not change.', kind: 'ok' },
    ],
    outcome: { text: 'Card strategy chosen without if/else', ok: true, facts: [['Open/closed', 'new method = new class'], ['Also injectable', 'List<PaymentMethod>, ordered by @Order']] },
    code: `interface PaymentMethod { Receipt pay(Money amount); }

@Component("card")   class CardPayment   implements PaymentMethod { ... }
@Component("bank")   class BankTransfer  implements PaymentMethod { ... }
@Component("wallet") class WalletPayment implements PaymentMethod { ... }

@Service
class CheckoutService {
    private final Map<String, PaymentMethod> methods;
    CheckoutService(Map<String, PaymentMethod> methods) { this.methods = methods; }

    Receipt pay(String type, Money amount) {
        var m = methods.get(type);
        if (m == null) throw new UnsupportedPaymentException(type);
        return m.pay(amount);
    }
}`,
  },
  {
    id: 'template', label: 'Template method with callbacks',
    intro: 'Code calls jdbcTemplate.query("select ...", (rs, n) -> new Customer(...)). Only the row mapping is yours.',
    nodes: [
      { id: 'call', label: 'jdbcTemplate.query(sql, mapper)' },
      { id: 'fixed', label: 'fixed steps', sub: 'connection · statement · execute' },
      { id: 'hook', label: 'your callback', sub: 'map each row' },
      { id: 'cleanup', label: 'fixed steps', sub: 'close · translate exceptions' },
      SPRING,
    ],
    steps: [
      { node: 'call', text: 'You pass in only the part that varies: the SQL and a row mapper.' },
      { node: 'fixed', text: 'The template runs the steps that are always the same: get a connection, prepare, execute.', kind: 'ok' },
      { node: 'hook', text: 'For each row it calls your lambda. That is the variable step.', kind: 'ok' },
      { node: 'cleanup', text: 'It always closes resources and translates SQLException, even when your code throws.', kind: 'ok' },
      { node: 'spring', text: 'JdbcTemplate, RestTemplate, TransactionTemplate and JmsTemplate all follow this pattern, with callbacks instead of subclasses.', kind: 'tx' },
    ],
    outcome: { text: 'Boilerplate written once', ok: true, facts: [['Classic form', 'abstract class with an abstract step'], ['Modern form', 'a method taking a lambda']] },
    code: `List<Customer> list = jdbcTemplate.query(
    "select id, name from customer where city = ?",
    (rs, rowNum) -> new Customer(rs.getLong("id"), rs.getString("name")),  // your step
    city);

String result = transactionTemplate.execute(status -> {
    // your step, inside begin / commit / rollback handled by the template
    return doWork();
});`,
  },
  {
    id: 'proxy', label: 'Proxy around a bean',
    intro: 'OrderService has @Transactional on place(). A controller calls orderService.place(order).',
    nodes: [
      { id: 'caller', label: 'controller', sub: 'holds a reference to the proxy' },
      { id: 'proxy', label: 'proxy', sub: 'begin transaction' },
      { id: 'target', label: 'OrderService.place()', sub: 'the real object' },
      { id: 'after', label: 'proxy', sub: 'commit or rollback' },
      SPRING,
    ],
    steps: [
      { node: 'spring', text: 'At startup, Spring wraps OrderService in a proxy with the same type and injects the proxy instead.', kind: 'tx' },
      { node: 'caller', text: 'The controller calls place() without knowing it talks to a proxy.' },
      { node: 'proxy', text: 'The proxy starts a transaction before forwarding the call.', kind: 'ok' },
      { node: 'target', text: 'The real method runs. A call to this.otherMethod() from here would skip the proxy.' },
      { node: 'after', text: 'On return the proxy commits; on an exception it rolls back. @Cacheable, @Async and @PreAuthorize work the same way.', kind: 'ok' },
    ],
    outcome: { text: 'Transaction added without changing the class', ok: true, facts: [['Proxy types', 'JDK interface proxy or CGLIB subclass'], ['Limit', 'self-invocation bypasses the proxy']] },
    code: `@Service
class OrderService {
    @Transactional
    public void place(Order o) { ... }   // called through the proxy: transactional
}

// What the proxy does, roughly:
// tx = txManager.begin();
// try { target.place(o); txManager.commit(tx); }
// catch (RuntimeException e) { txManager.rollback(tx); throw e; }`,
  },
  {
    id: 'observer', label: 'Observer after commit',
    intro: 'placeOrder() publishes OrderPlaced inside its transaction. An email listener reacts to it. Then the transaction rolls back because stock is missing.',
    nodes: [
      { id: 'publish', label: 'publishEvent(OrderPlaced)', sub: 'inside the transaction' },
      { id: 'plain', label: '@EventListener', sub: 'runs immediately' },
      { id: 'rb', label: 'rollback', sub: 'order not saved' },
      { id: 'tx', label: '@TransactionalEventListener', sub: 'AFTER_COMMIT: never runs' },
      SPRING,
    ],
    steps: [
      { node: 'publish', text: 'The service publishes an event instead of calling the mail service directly: the Observer pattern.' },
      { node: 'plain', text: 'A plain @EventListener runs synchronously, right now, inside the transaction. The email is sent.', kind: 'warn' },
      { node: 'rb', text: 'Later in the same method, a stock check fails and the transaction rolls back.', kind: 'bad' },
      { node: 'spring', text: 'The customer got a confirmation for an order that does not exist.', kind: 'tx' },
      { node: 'tx', text: '@TransactionalEventListener defaults to AFTER_COMMIT, so the email is sent only if the order really committed.', kind: 'ok' },
    ],
    outcome: { text: 'No email for a rolled-back order', ok: true, facts: [['Default phase', 'AFTER_COMMIT'], ['Must not be lost?', 'use an outbox table instead']] },
    code: `@Transactional
public void placeOrder(Cart c) {
    Order o = orders.save(Order.from(c));
    events.publishEvent(new OrderPlaced(o.getId()));
    stock.reserve(c);                                  // may throw -> rollback
}

@Component
class ConfirmationMailer {
    @TransactionalEventListener                        // AFTER_COMMIT by default
    void on(OrderPlaced e) { mail.sendConfirmation(e.orderId()); }
}`,
  },
  {
    id: 'decorator', label: 'Decorator for cross-cutting behavior',
    intro: 'PaymentClient is an interface with HttpPaymentClient as the real implementation. A TimedPaymentClient wraps it to record metrics, and is the bean other classes get.',
    nodes: [
      { id: 'caller', label: 'CheckoutService', sub: 'depends on PaymentClient' },
      { id: 'dec', label: 'TimedPaymentClient', sub: 'start timer' },
      { id: 'real', label: 'HttpPaymentClient', sub: 'the HTTP call' },
      { id: 'back', label: 'TimedPaymentClient', sub: 'record duration' },
      SPRING,
    ],
    steps: [
      { node: 'caller', text: 'The caller only knows the PaymentClient interface.' },
      { node: 'dec', text: 'The decorator implements the same interface and holds the real client.', kind: 'ok' },
      { node: 'real', text: 'It forwards the call unchanged.' },
      { node: 'back', text: 'On the way back it records how long the call took, then returns the result.', kind: 'ok' },
      { node: 'spring', text: 'Mark the decorator @Primary, or build it in a @Bean method, so it is the one injected. Java I/O streams use the same idea.', kind: 'tx' },
    ],
    outcome: { text: 'Behavior added without changing the class', ok: true, facts: [['vs proxy', 'written by hand, explicit, testable'], ['JDK example', 'new BufferedReader(new FileReader(f))']] },
    code: `@Bean
PaymentClient paymentClient(HttpPaymentClient http, MeterRegistry registry) {
    return new TimedPaymentClient(http, registry);
}

record TimedPaymentClient(PaymentClient delegate, MeterRegistry registry) implements PaymentClient {
    public PaymentResult charge(Money m) {
        return registry.timer("payment.charge").record(() -> delegate.charge(m));
    }
}`,
  },
];

export const lesson = {
  prefix: 'dp',
  description: 'Design patterns in Java and Spring explained with real framework examples: singleton beans, strategy with injected maps, template method and callbacks, proxies, observer with transactional events, decorator, factory and builder.',
  versions: ['Java 25', 'Spring Framework 7', 'Spring Boot 4.x'],
  basics: {
    what: [
      'A design pattern is a named, reusable shape of code for a recurring problem: how to choose behavior at run time, how to add behavior around an object, how to notify others of a change.',
      'In a Spring application you use patterns all day, often without writing them: beans are singletons, @Transactional is a proxy, JdbcTemplate is a template method, application events are observers. Interviewers ask you to recognize them and to know their trade-offs.',
    ],
    how: [
      'Creational patterns decide how objects are made. Spring\'s container is a factory, beans are singletons by default, and builders (or records with static factories) replace long constructors.',
      'Structural patterns wrap or adapt objects. Spring builds proxies for transactions, caching, security and async; decorators and adapters are what you write by hand.',
      'Behavioral patterns organize how objects work together. Strategies are injected as beans, templates take callbacks, and observers listen to application events.',
      'Modern Java changes how they look: a lambda is often the strategy or callback, a sealed interface with records replaces visitor-style hierarchies, and an enum is the simplest safe singleton.',
    ],
    terms: [
      ['Singleton', 'One shared instance. In Spring, the default bean scope: one per container, so it must be stateless or thread-safe.'],
      ['Factory', 'Something that creates objects for you. The ApplicationContext and @Bean methods are factories.'],
      ['Strategy', 'Interchangeable implementations behind one interface, chosen at run time.'],
      ['Template method', 'A fixed algorithm with variable steps, today usually passed in as lambdas.'],
      ['Proxy / Decorator', 'An object with the same interface that adds behavior around calls. A proxy is usually generated; a decorator is written by hand.'],
      ['Observer', 'Publish an event; listeners react without the publisher knowing them.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// Strategy as a lambda
Map<String, UnaryOperator<Money>> discounts = Map.of(
    "gold",   m -> m.times(0.9),
    "silver", m -> m.times(0.95),
    "none",   UnaryOperator.identity());

Money price = discounts.getOrDefault(tier, UnaryOperator.identity()).apply(base);

// Builder for an object with many optional parts
HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.example/orders"))
    .timeout(Duration.ofSeconds(2))
    .header("Accept", "application/json")
    .GET()
    .build();`,
    },
    readMore: [
      { title: 'The IoC container', url: 'https://docs.spring.io/spring-framework/reference/core/beans.html', note: 'Spring Framework reference: the container as a factory' },
      { title: 'Bean scopes', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html', note: 'Spring Framework reference: singleton and prototype' },
      { title: 'Transaction-bound events', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html', note: 'Spring Framework reference: @TransactionalEventListener' },
    ],
  },
  sayIt: 'In Spring I mostly use patterns through the framework. Beans are singletons, so I keep them stateless. Strategies are beans behind one interface, injected as a Map or List, so new behavior is a new class instead of another if/else. JdbcTemplate and TransactionTemplate are template methods that take my callback. @Transactional, @Cacheable and @Async are proxies, which is why self-invocation skips them. Application events give me the observer pattern, and @TransactionalEventListener makes sure side effects like emails only happen after commit. When I add behavior around a client, like metrics or retries, I write a decorator that implements the same interface.',
  demoTitle: 'Spot the pattern',
  demoIntro: 'Pick a scenario and step through a request to see which pattern is at work and where it can go wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Design pattern scenarios'),
  code: [
    {
      label: 'Strategy vs switch',
      note: 'A switch on a type code spreads one decision over many places. A strategy keeps each case in one class.',
      bad: { title: 'Type switch in every method', code: `Money fee(Payment p) {
    return switch (p.type()) {
        case "CARD" -> p.amount().times(0.029);
        case "BANK" -> Money.of(0.30);
        default -> Money.ZERO;            // a new type silently costs nothing
    };
}
// ...and similar switches in refund(), settle(), label()` },
      good: { title: 'One class per payment method', code: `interface PaymentMethod {
    Money fee(Money amount);
    Refund refund(Payment p);
    String label();
}

@Component("card") class CardPayment implements PaymentMethod { ... }
@Component("bank") class BankTransfer implements PaymentMethod { ... }
// a new method must implement every operation, or it does not compile` },
    },
    {
      label: 'Singleton in plain Java',
      note: 'Outside Spring, the simplest correct singleton is an enum or a holder class.',
      bad: { title: 'Double-checked locking without volatile', code: `class Registry {
    private static Registry instance;           // not volatile
    static Registry get() {
        if (instance == null) {
            synchronized (Registry.class) {
                if (instance == null) instance = new Registry();
            }
        }
        return instance;   // another thread may see a half-built object
    }
}` },
      good: { title: 'Enum or holder', code: `enum Registry {
    INSTANCE;
    void register(String key) { ... }
}

class Config {
    private Config() { }
    private static class Holder { static final Config I = new Config(); }
    static Config get() { return Holder.I; }   // lazy, thread-safe class init
}` },
    },
    {
      label: 'Patterns in the JDK and Spring',
      lang: 'text',
      code: `Factory method   List.of(), Optional.of(), Executors.newFixedThreadPool(), @Bean methods
Builder          StringBuilder, HttpRequest.newBuilder(), UriComponentsBuilder, RestClient.builder()
Singleton        Runtime.getRuntime(), enum constants, Spring beans (container-scoped)
Adapter          Arrays.asList(), InputStreamReader, HandlerAdapter in Spring MVC
Decorator        BufferedInputStream, Collections.unmodifiableList()
Proxy            java.lang.reflect.Proxy, Spring AOP (@Transactional, @Cacheable, @Async)
Template method  AbstractList, JdbcTemplate, TransactionTemplate
Strategy         Comparator, RejectedExecutionHandler, Spring's PlatformTransactionManager
Observer         ApplicationEventPublisher + @EventListener, java.util.concurrent.Flow
Chain of resp.   Servlet filters, Spring Security filter chain, HandlerInterceptor
Front controller DispatcherServlet`,
    },
  ],
  misconceptions: [
    { wrong: 'A Spring singleton is the same as the GoF singleton.', right: 'GoF singleton means one instance per class loader, enforced by the class. A Spring singleton is one instance per container and bean definition; you can still create others with new.' },
    { wrong: 'Using more patterns makes code better.', right: 'A pattern adds indirection. Use one when the variation it handles is real, such as several payment methods, not for a single implementation that may never change.' },
    { wrong: 'Proxy and decorator are different because of their structure.', right: 'Structurally they are the same: same interface, wraps a target. The difference is intent and who creates them: frameworks generate proxies to control access or add infrastructure; you write decorators to add behavior.' },
    { wrong: 'Events make work asynchronous.', right: 'Spring application events are synchronous by default and run in the publisher\'s thread and transaction. Add @Async or a task executor for asynchronous listeners.' },
    { wrong: 'Double-checked locking is broken in Java.', right: 'It works if the field is volatile (since Java 5). Without volatile, another thread can see a partly constructed object. An enum or holder class is simpler.' },
  ],
  followUps: [
    { q: 'Which patterns does Spring MVC use for a request?', a: 'Front controller (DispatcherServlet), strategy (HandlerMapping, HandlerAdapter, ViewResolver implementations), chain of responsibility (filters and interceptors), and adapter (HandlerAdapter adapting different handler types).' },
    { q: 'How do you make a prototype bean inside a singleton?', a: 'Inject an ObjectProvider<T> (or use a lookup method) and call getObject() each time you need a new instance. Injecting the prototype directly gives you one instance for the singleton\'s whole life.' },
    { q: 'When would you use the builder pattern instead of a record?', a: 'When an object has many optional parts or needs to be assembled step by step. A record with a canonical constructor is better for small, always-complete value objects; you can add a static factory or a builder for convenience.' },
    { q: 'How is the strategy pattern different from the state pattern?', a: 'Both swap behavior behind an interface. In strategy the client picks the behavior; in state the object changes its own behavior when its internal state changes, for example an order moving from NEW to PAID to SHIPPED.' },
    { q: 'What is the outbox pattern and why use it with events?', a: 'Write the event to an outbox table in the same transaction as the business data, then publish it from there. It guarantees the event is sent if and only if the data committed, even if the app crashes between commit and publish.' },
  ],
  review: [
    {
      title: 'Customers see other customers\' prices',
      brief: 'After a refactoring, a few customers reported seeing discounts that were not theirs. It cannot be reproduced locally.',
      evidence: [
        { label: 'PricingService.java', code: `@Service
public class PricingService {
  private Customer customer;          // added in the refactoring

  public Quote quote(Customer c, Cart cart) {
    this.customer = c;
    return new Quote(cart.lines().stream().map(this::priceLine).toList());
  }

  private Money priceLine(Line l) {
    return l.price().times(1 - customer.discountRate());
  }
}` },
        { label: 'Observation', lang: 'text', code: `Only under load (> 50 requests/s)
Never in single-user tests` },
      ],
      diagnosis: {
        prompt: 'What causes it?',
        options: [
          { text: 'PricingService is a singleton shared by all request threads, and the refactoring stored per-request data in a field, so concurrent requests overwrite each other\'s customer.', points: 50, why: 'Right. A race on shared mutable state in a singleton bean.' },
          { text: 'The discount cache is stale.', points: 10, why: 'There is no cache here, and stale data would not swap customers.' },
          { text: 'The database returns the wrong customer.', points: 5, why: 'The customer is passed in correctly; the field is the problem.' },
          { text: 'The bean should be a prototype.', points: 20, why: 'A prototype injected into a singleton controller is still one shared instance. The real fix is to remove the state.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Remove the field and pass the customer (or its discount rate) as a parameter to priceLine.', points: 50, why: 'Best. A stateless singleton is thread-safe by design.' },
          { text: 'Make quote() synchronized.', points: 15, why: 'Correct, but every pricing request now runs one at a time.' },
          { text: 'Use a ThreadLocal for the customer.', points: 20, why: 'Works if always cleared, but hides the dependency and leaks with thread pools.' },
          { text: 'Change the scope to request.', points: 30, why: 'Works, but adds a scoped proxy for something a parameter solves.' },
        ],
      },
      explain: 'Singleton beans are shared by every thread. Keep them stateless, and let data flow through parameters.',
    },
    {
      title: 'New payment method charged no fee',
      brief: 'A wallet payment option went live. Finance noticed that wallet payments never had a processing fee, although one was agreed.',
      evidence: [
        { label: 'FeeCalculator.java', code: `Money fee(Payment p) {
  return switch (p.type()) {
    case "CARD" -> p.amount().times(0.029);
    case "BANK" -> Money.of(0.30);
    default -> Money.ZERO;
  };
}` },
        { label: 'git grep "case \\"BANK\\""', lang: 'text', code: `FeeCalculator.java
RefundService.java
SettlementJob.java
ReceiptFormatter.java
PaymentLabels.java
ReportExporter.java` },
      ],
      diagnosis: {
        prompt: 'Why was the fee missed?',
        options: [
          { text: 'Payment-type logic is spread over six switches with defaults. Adding WALLET compiled fine, and the fee switch silently fell into default.', points: 50, why: 'Right. The design gave the compiler no way to point at the missing case.' },
          { text: 'The developer forgot to write a test.', points: 20, why: 'True, but the design made forgetting easy.' },
          { text: 'The fee table in the database is wrong.', points: 0, why: 'Fees are hard-coded in the switch.' },
          { text: 'Strings should be enums.', points: 25, why: 'Helps, but a default branch still hides missing cases.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'A PaymentMethod strategy interface with fee, refund, settle and label, one bean per method, selected from an injected map.', points: 50, why: 'Best. A new method must implement every operation to compile.' },
          { text: 'A sealed interface with records and switches without default.', points: 45, why: 'Also good: the compiler flags every switch that misses WALLET.' },
          { text: 'Add case "WALLET" to the fee switch.', points: 15, why: 'Fixes fees, not the other five places.' },
          { text: 'Add a code review checklist item.', points: 5, why: 'Relies on people remembering six files.' },
        ],
      },
      explain: 'When a type code drives behavior in many places, move each type\'s behavior into one class, or make the compiler check every switch.',
    },
    {
      title: 'Confirmation emails for orders that do not exist',
      brief: 'Customers receive order confirmation emails, but support cannot find the orders. It happens when stock runs out during checkout.',
      evidence: [
        { label: 'OrderService.java', code: `@Transactional
public void place(Cart cart) {
  Order o = orders.save(Order.from(cart));
  events.publishEvent(new OrderPlaced(o.getId(), cart.email()));
  inventory.reserve(cart);   // throws OutOfStockException
}` },
        { label: 'Mailer.java', code: `@Component
class Mailer {
  @EventListener
  void on(OrderPlaced e) { mail.send(e.email(), "Thanks for your order " + e.orderId()); }
}` },
      ],
      diagnosis: {
        prompt: 'Why are emails sent for missing orders?',
        options: [
          { text: '@EventListener runs synchronously at publish time, inside the transaction. The email is sent before inventory.reserve throws and the order is rolled back.', points: 50, why: 'Right. The observer reacted to something that was later undone.' },
          { text: 'The email service retries old messages.', points: 5, why: 'The emails match real checkout attempts.' },
          { text: 'Events are asynchronous, so the order is not visible yet.', points: 15, why: 'Spring events are synchronous by default; the order never committed at all.' },
          { text: 'The order table is replicated with a delay.', points: 5, why: 'Support never finds the orders, not even later.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Use @TransactionalEventListener (AFTER_COMMIT), and an outbox table if a confirmation must never be lost.', points: 50, why: 'Best. Emails go out only for committed orders, and the outbox survives crashes.' },
          { text: 'Move publishEvent to the end of the method.', points: 25, why: 'Better, but the commit can still fail after the email is sent.' },
          { text: 'Add @Async to the listener.', points: 10, why: 'The email may still go out before the rollback, and errors get harder to see.' },
          { text: 'Check stock before saving the order.', points: 20, why: 'Narrows this case, but any later failure still sends a false email.' },
        ],
      },
      explain: 'Side effects outside the database must follow the commit. Transactional events or an outbox make the observer wait for the truth.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
