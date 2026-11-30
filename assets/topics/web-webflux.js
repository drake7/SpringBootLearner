// Web and REST: WebFlux versus Spring MVC. The demo follows requests on a reactive stack: the event
// loop, a blocking call that stalls it, moving blocking work to boundedElastic, a Mono nobody
// subscribes to, backpressure on a stream, and choosing between MVC with virtual threads and WebFlux.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LOOP = { id: 'loop', lane: 'side', label: 'Event loop threads', sub: 'about one per core' };

const SCENARIOS = [
  {
    id: 'eventloop', label: 'Non-blocking request',
    intro: 'A WebFlux service on Netty handles GET /prices/{sku}. It calls a pricing service with WebClient, which takes 150 ms. 5,000 requests are in flight on an 8 core machine.',
    nodes: [
      { id: 'accept', label: 'request accepted', sub: 'on an event loop thread' },
      { id: 'call', label: 'WebClient call sent', sub: 'thread released' },
      { id: 'callback', label: 'response arrives', sub: 'pipeline continues' },
      { id: 'write', label: 'JSON written', sub: 'non-blocking' },
      LOOP,
    ],
    steps: [
      { node: 'accept', text: 'Netty runs a small, fixed set of event loop threads. The handler returns a Mono describing the work, not the result.' },
      { node: 'call', text: 'WebClient sends the request and the thread moves on immediately. No thread waits for the 150 ms.', kind: 'ok' },
      { node: 'loop', text: 'Meanwhile the same few threads accept and progress thousands of other requests.', kind: 'tx' },
      { node: 'callback', text: 'When bytes arrive, an event loop thread runs the next operators, such as map(this::toDto).' },
      { node: 'write', text: 'The response is written without blocking. 5,000 concurrent requests need only about 8 threads.', kind: 'ok' },
    ],
    outcome: { text: 'Thousands of requests on a few threads', ok: true, facts: [['Threads', 'small fixed event loop'], ['Rule', 'never block them']] },
    code: `@GetMapping("/prices/{sku}")
Mono<PriceDto> price(@PathVariable String sku) {
    return pricing.get().uri("/prices/{sku}", sku)
                  .retrieve()
                  .bodyToMono(Price.class)
                  .map(PriceDto::from);
}`,
  },
  {
    id: 'blocking', label: 'Blocking on the event loop',
    intro: 'A developer adds a JDBC lookup (40 ms) inside a map() in the same WebFlux handler.',
    nodes: [
      { id: 'map', label: 'map(p -> jdbc.query(...))', sub: 'blocks 40 ms' },
      { id: 'stuck', label: 'event loop thread stuck' },
      { id: 'queue', label: 'other requests wait', sub: 'on that thread' },
      { id: 'collapse', label: 'latency explodes', sub: 'under load' },
      LOOP,
    ],
    steps: [
      { node: 'map', text: 'Operators run on whatever thread delivers the data, here an event loop thread.' },
      { node: 'stuck', text: 'A blocking JDBC call holds that thread for 40 ms.', kind: 'bad' },
      { node: 'loop', text: 'With only 8 event loop threads, 8 such calls at once stop the server from doing anything else.', kind: 'bad' },
      { node: 'queue', text: 'Every connection assigned to a stuck thread waits, even simple health checks.', kind: 'bad' },
      { node: 'collapse', text: 'Throughput falls below what a plain Spring MVC app would manage. BlockHound can detect such calls in tests.', kind: 'tx' },
    ],
    outcome: { text: 'Event loop blocked', ok: false, facts: [['Cause', 'blocking call in an operator'], ['Detect', 'BlockHound in tests']] },
    code: `.map(p -> jdbcTemplate.queryForObject(sql, Discount.class, p.sku()))   // blocks the event loop`,
  },
  {
    id: 'elastic', label: 'Offloading blocking work',
    intro: 'The JDBC lookup cannot be replaced yet. The team moves it off the event loop.',
    nodes: [
      { id: 'wrap', label: 'Mono.fromCallable(...)', sub: 'lazy blocking call' },
      { id: 'sub', label: 'subscribeOn(boundedElastic())' },
      { id: 'elastic', label: 'runs on an elastic thread', sub: 'capped pool' },
      { id: 'back', label: 'result joins the pipeline' },
      LOOP,
    ],
    steps: [
      { node: 'wrap', text: 'fromCallable wraps the blocking call so it only runs when subscribed.' },
      { node: 'sub', text: 'subscribeOn(Schedulers.boundedElastic()) makes that subscription run on a scheduler meant for blocking work.' },
      { node: 'elastic', text: 'boundedElastic threads are capped, by default at ten times the number of cores, and queue extra tasks.', kind: 'ok' },
      { node: 'loop', text: 'The event loop threads stay free for other requests.', kind: 'ok' },
      { node: 'back', text: 'This works as a bridge, but if most calls block, Spring MVC (with virtual threads) is simpler.', kind: 'tx' },
    ],
    outcome: { text: 'Event loop kept free', ok: true, facts: [['Scheduler', 'Schedulers.boundedElastic()'], ['Cap', '10 x cores by default']] },
    code: `Mono<Discount> discount(String sku) {
    return Mono.fromCallable(() -> jdbcTemplate.queryForObject(sql, Discount.class, sku))
               .subscribeOn(Schedulers.boundedElastic());
}`,
  },
  {
    id: 'nosubscribe', label: 'Nothing subscribes',
    intro: 'A handler calls auditRepository.save(event) from a reactive repository, ignores the returned Mono, and returns the response.',
    nodes: [
      { id: 'call', label: 'save(event) called', sub: 'returns Mono<Event>' },
      { id: 'ignored', label: 'Mono ignored' },
      { id: 'nothing', label: 'no insert happens' },
      { id: 'chain', label: 'chain it', sub: 'then(...) or flatMap' },
      LOOP,
    ],
    steps: [
      { node: 'call', text: 'Calling a reactive method only builds a description of the work.' },
      { node: 'ignored', text: 'The handler drops the returned Mono and returns something else.', kind: 'warn' },
      { node: 'loop', text: 'The framework subscribes only to what the handler returns. Nobody subscribes to the save.', kind: 'bad' },
      { node: 'nothing', text: 'No query is ever sent. There is no error either; the audit row is simply missing.', kind: 'bad' },
      { node: 'chain', text: 'Make the save part of the returned pipeline, for example save(event).then(Mono.just(dto)).', kind: 'ok' },
    ],
    outcome: { text: 'Nothing happens until subscribe', ok: false, facts: [['Rule', 'return or chain every publisher'], ['Symptom', 'silent missing writes']] },
    code: `// lost: nobody subscribes to save(...)
auditRepository.save(event);
return Mono.just(dto);

// correct
return auditRepository.save(event).thenReturn(dto);`,
  },
  {
    id: 'backpressure', label: 'Streaming with backpressure',
    intro: 'GET /exports/orders streams 2 million orders as newline-delimited JSON to a slow client on a mobile network.',
    nodes: [
      { id: 'source', label: 'Flux<Order> from R2DBC', sub: 'rows on demand' },
      { id: 'demand', label: 'client reads slowly', sub: 'small demand' },
      { id: 'pace', label: 'database read paced', sub: 'no huge buffer' },
      { id: 'mvc', label: 'MVC equivalent', sub: 'StreamingResponseBody' },
      LOOP,
    ],
    steps: [
      { node: 'source', text: 'The handler returns a Flux. Rows are produced as they are requested, not all at once.' },
      { node: 'demand', text: 'The network write slows down, so the subscriber requests fewer items. That signal is backpressure.' },
      { node: 'pace', text: 'Demand flows back to the database driver, so the service does not load 2 million rows into memory.', kind: 'ok' },
      { node: 'loop', text: 'All of this happens without a thread waiting per client.', kind: 'tx' },
      { node: 'mvc', text: 'Spring MVC can also stream, but each write blocks a thread. Streaming and backpressure are where WebFlux clearly fits.' },
    ],
    outcome: { text: 'Memory stays flat while streaming', ok: true, facts: [['Mechanism', 'demand signals (backpressure)'], ['Fits', 'streams, SSE, many slow clients']] },
    code: `@GetMapping(value = "/exports/orders", produces = MediaType.APPLICATION_NDJSON_VALUE)
Flux<OrderDto> export() {
    return orders.findAll().map(OrderDto::from);   // R2DBC: rows fetched as demanded
}`,
  },
  {
    id: 'choose', label: 'Choosing a stack',
    intro: 'A new CRUD service talks to PostgreSQL through JPA and calls two REST services. The team asks whether to use WebFlux for scale.',
    nodes: [
      { id: 'deps', label: 'JPA, JDBC, blocking SDKs' },
      { id: 'mvc', label: 'Spring MVC', sub: '+ virtual threads' },
      { id: 'flux', label: 'WebFlux', sub: 'end-to-end non-blocking' },
      { id: 'pick', label: 'MVC for this service' },
      LOOP,
    ],
    steps: [
      { node: 'deps', text: 'The libraries are blocking. In WebFlux every one of them would need offloading or replacement.' },
      { node: 'mvc', text: 'Spring MVC with spring.threads.virtual.enabled handles high concurrency with plain, debuggable code.', kind: 'ok' },
      { node: 'flux', text: 'WebFlux pays off when the whole chain is non-blocking, or for streaming, SSE, WebSockets and many slow connections.' },
      { node: 'loop', text: 'Its benefit is doing more with a small, fixed number of threads, not faster individual requests.', kind: 'tx' },
      { node: 'pick', text: 'Here MVC is the better fit. Both stacks can use WebClient or RestClient as needed.', kind: 'ok' },
    ],
    outcome: { text: 'Match the stack to the dependencies', ok: true, facts: [['MVC', 'blocking libraries, simple code'], ['WebFlux', 'non-blocking end to end, streaming']] },
    code: `# Spring MVC, scaled with virtual threads
spring.threads.virtual.enabled: true

# WebFlux: spring-boot-starter-webflux, Netty, R2DBC, reactive clients`,
  },
];

export const lesson = {
  prefix: 'wf',
  description: 'Spring WebFlux versus Spring MVC explained: event loop threads on Netty, Mono and Flux, why blocking calls stall the server, Schedulers.boundedElastic, nothing happens until subscribe, backpressure for streaming, and when to choose MVC with virtual threads instead.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Spring WebFlux is Spring\'s non-blocking web stack, built on Project Reactor. Spring MVC is the classic stack where each request uses a thread that may block.',
      'Both can build the same REST APIs. They differ in how threads are used, which libraries fit, and how the code reads.',
    ],
    how: [
      'WebFlux usually runs on Netty with a small, fixed set of event loop threads. Handlers return Mono (0 or 1 item) or Flux (0 to many items) describing the work.',
      'Nothing runs until something subscribes. The framework subscribes to what your handler returns and writes the result as it arrives.',
      'Because there are so few threads, code must never block them. Blocking calls belong on Schedulers.boundedElastic() or should be replaced with reactive clients such as WebClient and R2DBC.',
      'Backpressure lets a slow consumer signal demand, so producers such as database drivers do not overwhelm memory.',
      'With virtual threads, Spring MVC handles high concurrency with blocking code, so WebFlux is mainly chosen for non-blocking end-to-end chains, streaming and many long-lived connections.',
    ],
    terms: [
      ['Mono', 'A publisher of zero or one item.'],
      ['Flux', 'A publisher of zero to many items.'],
      ['Event loop', 'A thread that handles many connections by reacting to I/O events.'],
      ['Subscribe', 'Starting the pipeline; before that nothing executes.'],
      ['Backpressure', 'The consumer tells the producer how many items it can take.'],
      ['boundedElastic', 'A Reactor scheduler with a capped pool for blocking work.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@RestController
class PriceController {
    private final WebClient pricing;
    PriceController(WebClient.Builder b) { this.pricing = b.baseUrl("http://pricing").build(); }

    @GetMapping("/prices/{sku}")
    Mono<Price> price(@PathVariable String sku) {
        return pricing.get().uri("/prices/{sku}", sku).retrieve().bodyToMono(Price.class);
    }
}`,
    },
    readMore: [
      { title: 'WebFlux overview', url: 'https://docs.spring.io/spring-framework/reference/web/webflux/new-framework.html', note: 'Spring Framework reference: why WebFlux, concurrency model' },
      { title: 'Asynchronous requests', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-async.html', note: 'Spring Framework reference: async and streaming in Spring MVC' },
      { title: 'Threading and schedulers', url: 'https://projectreactor.io/docs/core/release/reference/coreFeatures/schedulers.html', note: 'Reactor reference: boundedElastic and other schedulers' },
    ],
  },
  sayIt: 'WebFlux is Spring\'s non-blocking stack on Reactor. It runs on a few event loop threads, handlers return Mono or Flux, and nothing runs until the framework subscribes. Its strength is handling many concurrent or long-lived connections, and streaming with backpressure, using a small fixed number of threads. The rule is never to block an event loop thread; unavoidable blocking calls go on Schedulers.boundedElastic, and ideally the whole chain uses reactive clients like WebClient and R2DBC. A classic bug is calling a reactive method and ignoring the Mono, so it never runs. For a typical CRUD service on JPA I choose Spring MVC with virtual threads instead: similar scalability for I/O-bound work, with simpler code and stack traces.',
  demoTitle: 'Follow the reactive request',
  demoIntro: 'Pick a scenario and step through what the event loop threads do, and where things go wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'WebFlux scenarios'),
  code: [
    {
      label: 'Blocking',
      note: 'Never block an event loop thread.',
      bad: { title: 'Blocking inside an operator', code: `return client.get().uri("/users/{id}", id).retrieve().bodyToMono(User.class)
    .map(u -> enrich(u, jdbc.queryForList(sql, id)));      // blocks the event loop` },
      good: { title: 'Offload, then combine', code: `Mono<List<Role>> roles = Mono.fromCallable(() -> jdbc.queryForList(sql, Role.class, id))
                             .subscribeOn(Schedulers.boundedElastic());

return client.get().uri("/users/{id}", id).retrieve().bodyToMono(User.class)
    .zipWith(roles, this::enrich);                            // both run concurrently` },
    },
    {
      label: 'Subscribe',
      note: 'Every publisher must be part of what you return.',
      bad: { title: 'Fire and forget', code: `Mono<OrderDto> place(NewOrder cmd) {
    Order o = Order.from(cmd);
    events.publish(new OrderPlaced(o.id()));     // returns Mono<Void>, ignored
    return repo.save(o).map(OrderDto::from);
}` },
      good: { title: 'Chained', code: `Mono<OrderDto> place(NewOrder cmd) {
    return repo.save(Order.from(cmd))
               .flatMap(o -> events.publish(new OrderPlaced(o.id())).thenReturn(o))
               .map(OrderDto::from);
}` },
    },
    {
      label: 'Choosing',
      lang: 'text',
      code: `                    Spring MVC (+ virtual threads)     WebFlux
Server              Tomcat, Jetty                       Netty (or Servlet containers)
Threads             one per request (cheap if virtual)  few event loop threads
Data access         JPA, JDBC                           R2DBC, reactive drivers
Code style          plain, blocking                     Mono / Flux pipelines
Debugging           normal stack traces                 harder, needs checkpoints
Strong fit          CRUD, typical REST                  streaming, SSE, gateways, many slow clients`,
    },
  ],
  misconceptions: [
    { wrong: 'WebFlux makes each request faster.', right: 'Each request is no faster. It lets a few threads serve many concurrent requests, which helps throughput under high concurrency.' },
    { wrong: 'Returning Mono from a method that calls JDBC makes it non-blocking.', right: 'Wrapping a blocking call in a Mono still blocks whatever thread runs it. Offload it or use a reactive driver.' },
    { wrong: 'Calling a reactive repository method saves the entity.', right: 'Nothing happens until subscription. An ignored Mono never runs.' },
    { wrong: 'You cannot use WebClient in a Spring MVC app.', right: 'You can, and RestClient is the blocking alternative. Client choice is separate from the server stack.' },
    { wrong: 'Virtual threads make WebFlux obsolete.', right: 'They cover most request-response cases. Streaming, backpressure and huge numbers of idle connections still fit WebFlux well.' },
  ],
  followUps: [
    { q: 'What is the difference between subscribeOn and publishOn?', a: 'subscribeOn chooses the thread on which the subscription, and so the source, runs, wherever it appears in the chain. publishOn switches the thread for the operators after it.' },
    { q: 'How do you debug a reactive stack trace?', a: 'Add checkpoint("name") at key points, or enable Reactor\'s debug agent (ReactorDebugAgent) so errors show where the operator was assembled.' },
    { q: 'How do you pass context like a trace id in WebFlux?', a: 'Not with ThreadLocal, because a request hops threads. Reactor Context carries it, and Micrometer context propagation bridges it to logging and tracing.' },
    { q: 'What happens with block() inside a WebFlux handler?', a: 'Reactor throws an IllegalStateException on its non-blocking threads, because block() would stall the event loop.' },
    { q: 'Can you use JPA with WebFlux?', a: 'Only by offloading every call to boundedElastic, which keeps most of the costs and few of the benefits. Use R2DBC, or choose Spring MVC.' },
  ],
  quiz: [
    {
      q: 'Why must code never block an event loop thread in WebFlux?',
      options: ['It throws a compile error', 'There are only a few, so one blocked thread stalls many requests', 'Netty restarts the thread', 'Blocking is slower on Netty than Tomcat'],
      answer: 1,
      explain: 'A small fixed pool serves all connections; each blocked thread takes a share of the whole server out of action.',
    },
    {
      q: 'A handler calls repo.save(entity) and ignores the returned Mono. What happens?',
      options: ['The entity is saved asynchronously', 'An exception is thrown', 'The save runs on boundedElastic', 'Nothing; the save is never executed'],
      answer: 3,
      explain: 'A publisher does nothing until it is subscribed to.',
    },
    {
      q: 'Where should an unavoidable blocking call run in a reactive pipeline?',
      options: ['On Schedulers.boundedElastic() via subscribeOn', 'On Schedulers.parallel()', 'Directly in map()', 'In a static initializer'],
      answer: 0,
      explain: 'boundedElastic is meant for blocking work and has a capped number of threads.',
    },
    {
      q: 'For a CRUD service built on JPA and blocking SDKs, what is usually the better fit in Spring Boot 4?',
      options: ['WebFlux with block() calls', 'WebFlux with JPA on the event loop', 'Spring MVC with virtual threads', 'A separate thread per entity'],
      answer: 2,
      explain: 'MVC with virtual threads scales I/O-bound blocking code without a reactive rewrite.',
    },
    {
      q: 'What does backpressure do in a Flux stream?',
      options: ['Retries failed items', 'Lets the consumer limit how fast items are produced', 'Compresses the response', 'Sorts items by priority'],
      answer: 1,
      explain: 'Subscribers signal demand, so producers emit no more than can be handled.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
