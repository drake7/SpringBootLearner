// Microservices: timeouts, retries, backoff with jitter, idempotency and bulkheads. The demo follows
// one request through a chain of services and shows how missing timeouts and stacked retries turn a
// slow dependency into an outage.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BUDGET = { id: 'budget', lane: 'side', label: 'Time budget', sub: 'the caller gives up after 3 s' };

const SCENARIOS = [
  {
    id: 'notimeout', label: 'No timeout',
    intro: 'The product page calls a reviews service. Today the reviews service accepts connections but never answers. The HTTP client has no read timeout. Tomcat has 200 request threads.',
    nodes: [
      { id: 'req', label: 'GET /product/42', sub: 'Tomcat thread taken' },
      { id: 'call', label: 'call reviews', sub: 'no read timeout' },
      { id: 'hang', label: 'waits forever', sub: 'thread blocked' },
      { id: 'pile', label: '200 of 200 threads', sub: 'all blocked' },
      { id: 'down', label: 'health check fails', sub: 'pod restarted' },
      BUDGET,
    ],
    steps: [
      { node: 'req', text: 'Each request takes one of the 200 Tomcat threads until it finishes.' },
      { node: 'call', text: 'The client sends the request to the reviews service and waits for a response.' },
      { node: 'hang', text: 'Nothing comes back. Without a read timeout the thread waits for as long as the socket stays open.', kind: 'bad' },
      { node: 'budget', text: 'The user gave up after 3 seconds, but the server keeps working on a request nobody is waiting for.', kind: 'tx' },
      { node: 'pile', text: 'New requests keep arriving and each one gets stuck the same way, until every thread is waiting.', kind: 'bad' },
      { node: 'down', text: 'Even the health check cannot get a thread. Kubernetes restarts the pod, and the new pod fills up the same way.', kind: 'bad' },
    ],
    outcome: { text: 'All 200 threads stuck waiting', ok: false, facts: [['Root cause', 'no read timeout'], ['Blast radius', 'every endpoint, not just reviews']] },
    code: `// No timeouts: one hung dependency can take every thread
RestClient reviews = RestClient.create("http://reviews");

List<Review> list = reviews.get().uri("/product/{id}", id)
    .retrieve().body(new ParameterizedTypeReference<>() {});`,
  },
  {
    id: 'timeout', label: 'Timeout and fallback',
    intro: 'Same hung reviews service, but now the client has a 1 s connect timeout and a 2 s read timeout, and the page shows "reviews unavailable" when the call fails.',
    nodes: [
      { id: 'req', label: 'GET /product/42' },
      { id: 'call', label: 'call reviews', sub: 'read timeout 2 s' },
      { id: 'cut', label: 'timeout after 2 s', sub: 'thread freed' },
      { id: 'fallback', label: 'fallback', sub: 'page without reviews' },
      BUDGET,
    ],
    steps: [
      { node: 'req', text: 'The request starts as before.' },
      { node: 'call', text: 'The reviews call is limited to 2 seconds, which fits inside the 3 second budget.' },
      { node: 'cut', text: 'After 2 seconds the client throws a timeout exception and the thread is no longer blocked.', kind: 'warn' },
      { node: 'fallback', text: 'The page renders without the reviews block. A part of the page is missing; the page itself works.', kind: 'ok' },
      { node: 'budget', text: 'Every remote call gets a timeout shorter than what its own caller will wait. Otherwise the work is wasted.', kind: 'tx' },
    ],
    outcome: { text: 'Fails in 2 s, threads freed', ok: true, facts: [['Connect timeout', 'about 1 s'], ['Read timeout', 'from the latency SLO, e.g. p99 × 2']] },
    code: `@Bean
RestClient reviews(RestClient.Builder b) {
    var rf = new SimpleClientHttpRequestFactory();
    rf.setConnectTimeout(Duration.ofSeconds(1));
    rf.setReadTimeout(Duration.ofSeconds(2));
    return b.requestFactory(rf).baseUrl("http://reviews").build();
}

List<Review> reviewsFor(long id) {
    try {
        return reviews.get().uri("/product/{id}", id).retrieve()
            .body(new ParameterizedTypeReference<>() {});
    } catch (ResourceAccessException e) {   // timeouts and connection errors
        return List.of();                      // the page shows "reviews unavailable"
    }
}`,
  },
  {
    id: 'storm', label: 'Retries at every layer',
    intro: 'Gateway → orders → inventory. Each layer retries failed calls up to 3 times in total. Inventory is overloaded and failing most calls.',
    nodes: [
      { id: 'gw', label: 'gateway', sub: '3 attempts' },
      { id: 'orders', label: 'orders', sub: '3 attempts per call' },
      { id: 'inv', label: 'inventory', sub: 'overloaded' },
      { id: 'math', label: '3 × 3 × 3', sub: '27 calls for 1 request' },
      BUDGET,
    ],
    steps: [
      { node: 'gw', text: 'One user request reaches the gateway, which will try orders up to 3 times.' },
      { node: 'orders', text: 'Each attempt at orders tries inventory up to 3 times, so inventory sees up to 9 calls per gateway attempt.', kind: 'warn' },
      { node: 'inv', text: 'Inventory was failing because it had too much traffic. The retries multiply that traffic.', kind: 'bad' },
      { node: 'math', text: 'With 3 layers that each make 3 attempts, one request can turn into 27 calls to the weakest service. A short slowdown becomes a long outage.', kind: 'bad' },
      { node: 'budget', text: 'Most of these attempts also finish after the user has stopped waiting, so they add load and help nobody.', kind: 'tx' },
    ],
    outcome: { text: '27 calls for one request', ok: false, facts: [['Rule', 'retry at one layer only'], ['Also', 'a retry budget, e.g. at most 10% extra calls']] },
    code: `# The same policy copied into every service multiplies:
#   gateway   attempts = 3
#   orders    attempts = 3
#   inventory gets up to 3 × 3 = 9 calls per user request
#   (27 with one more layer)`,
  },
  {
    id: 'jitter', label: 'Backoff with jitter',
    intro: 'Inventory restarts after a short outage. 1,000 clients had failed calls waiting to be retried.',
    nodes: [
      { id: 'fixed', label: 'fixed 1 s delay', sub: 'all retry together' },
      { id: 'spike', label: 'traffic spike', sub: 'inventory falls over again' },
      { id: 'expo', label: 'exponential backoff', sub: '0.2 s, 0.4 s, 0.8 s …' },
      { id: 'spread', label: 'plus random jitter', sub: 'retries spread out' },
      BUDGET,
    ],
    steps: [
      { node: 'fixed', text: 'With the same fixed delay everywhere, all 1,000 clients retry at the same moment.', kind: 'warn' },
      { node: 'spike', text: 'The freshly restarted service gets a wall of traffic and fails again. This repeats every second.', kind: 'bad' },
      { node: 'expo', text: 'Exponential backoff doubles the wait after each failure, so load falls quickly while the service is in trouble.' },
      { node: 'spread', text: 'Jitter picks a random wait up to that limit, so clients stop retrying in lockstep and arrive spread over time.', kind: 'ok' },
      { node: 'budget', text: 'Total retry time must still fit in the caller\'s budget, so keep attempts few and cap the longest delay.', kind: 'tx' },
    ],
    outcome: { text: 'Retries spread out, service recovers', ok: true, facts: [['Full jitter', 'wait = random(0, min(cap, base × 2^n))'], ['Attempts', '2 or 3 in total is plenty']] },
    code: `// Full jitter: a random wait between 0 and the exponential limit
long backoffMillis(int attempt) {
    long limit = Math.min(2_000, 200L << attempt);    // 200, 400, 800, 1600, 2000 …
    return ThreadLocalRandom.current().nextLong(limit + 1);
}`,
  },
  {
    id: 'idem', label: 'Retrying a payment',
    intro: 'Checkout calls POST /charges. The provider charges the card, but the response is lost when the read timeout fires. The client retries.',
    nodes: [
      { id: 'post', label: 'POST /charges', sub: '€50' },
      { id: 'lost', label: 'read timeout', sub: 'charge did happen' },
      { id: 'retry', label: 'retry', sub: 'same request again' },
      { id: 'key', label: 'Idempotency-Key', sub: 'provider returns the first result' },
      BUDGET,
    ],
    steps: [
      { node: 'post', text: 'The first request reaches the provider and the card is charged.' },
      { node: 'lost', text: 'The response is slow, the client times out, and it cannot tell whether the charge happened.', kind: 'warn' },
      { node: 'retry', text: 'Without protection, the retry charges the card a second time. A timeout means "unknown", not "failed".', kind: 'bad' },
      { node: 'key', text: 'With an idempotency key generated once per checkout and sent with every attempt, the provider sees a repeat and returns the original charge.', kind: 'ok' },
      { node: 'budget', text: 'Only retry calls that are safe to repeat: reads, PUTs that set a value, or writes protected by a key.', kind: 'tx' },
    ],
    outcome: { text: 'Charged once thanks to the idempotency key', ok: true, facts: [['Safe to retry', 'GET, PUT, DELETE, keyed POST'], ['Key', 'one per business operation, not per attempt']] },
    code: `String key = checkout.id().toString();     // the same for every attempt

payments.post().uri("/charges")
    .header("Idempotency-Key", key)
    .body(new Charge(checkout.total()))
    .retrieve().body(ChargeResult.class);

// Provider side: unique index on the key, return the stored result on a repeat`,
  },
  {
    id: 'bulkhead', label: 'Bulkhead',
    intro: 'Recommendations are slow today (each call takes the full 2 s timeout). The product page and checkout share the same 200 Tomcat threads. Recommendation calls are limited to 20 at a time.',
    nodes: [
      { id: 'slow', label: 'recommendations', sub: 'every call 2 s' },
      { id: 'limit', label: 'bulkhead: 20 at once', sub: 'the 21st is rejected' },
      { id: 'reject', label: 'rejected at once', sub: 'page without recommendations' },
      { id: 'checkout', label: 'checkout', sub: '180 threads still free' },
      BUDGET,
    ],
    steps: [
      { node: 'slow', text: 'Every recommendation call now holds a thread for 2 seconds.', kind: 'warn' },
      { node: 'limit', text: 'The bulkhead lets at most 20 of those calls run at the same time.' },
      { node: 'reject', text: 'Extra calls are refused immediately instead of waiting, and the page leaves the block out.', kind: 'warn' },
      { node: 'checkout', text: 'Checkout, which never calls recommendations, still has most of the threads and keeps working.', kind: 'ok' },
      { node: 'budget', text: 'A bulkhead caps how much of the service one slow dependency can use, like the watertight compartments of a ship.', kind: 'tx' },
    ],
    outcome: { text: 'Checkout unaffected by slow recommendations', ok: true, facts: [['Limit', 'concurrent calls per dependency'], ['When full', 'reject fast or wait briefly']] },
    code: `// Spring Framework 7: limit concurrent calls to a method
@ConcurrencyLimit(20)
public List<Product> recommendationsFor(long userId) {
    return recommendationsClient.get(userId);
}`,
  },
];

export const lesson = {
  prefix: 'tr',
  description: 'Timeouts, retries, exponential backoff with jitter, idempotency keys and bulkheads for Spring Boot microservices: why missing timeouts exhaust threads, how stacked retries multiply load, and how to retry safely.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Resilience4j 2'],
  basics: {
    what: [
      'Every call to another service can be slow or fail. Timeouts, retries and bulkheads decide what your service does when that happens, so that one bad dependency does not take the whole system down.',
      'They work together: a timeout bounds how long one attempt can take, a retry hides short failures, backoff with jitter keeps retries from flooding a struggling service, and a bulkhead limits how much of your service a single dependency can use.',
    ],
    how: [
      'Set a connect timeout and a read timeout on every HTTP client, database driver and message client. Many clients wait for a very long time, or forever, by default.',
      'Make each timeout shorter than the time the caller will wait. A request whose caller has already given up is wasted work.',
      'Retry only failures that are likely to be temporary (timeouts, connection errors, 503) and only operations that are safe to repeat. Never retry a 400.',
      'Wait between attempts with exponential backoff and random jitter, keep the number of attempts small, and retry at one layer of the call chain, not at every layer.',
      'Protect each dependency with a bulkhead: a cap on concurrent calls, or a separate small thread pool, so the rest of the service keeps its threads.',
    ],
    terms: [
      ['Connect timeout', 'How long to wait to open a connection. Short, around 1 s.'],
      ['Read timeout', 'How long to wait for data on an open connection. Based on the dependency\'s normal latency.'],
      ['Exponential backoff', 'Doubling the wait after each failed attempt.'],
      ['Jitter', 'A random part of the wait, so that clients do not retry at the same moment.'],
      ['Idempotent', 'Repeating the operation has the same effect as doing it once.'],
      ['Retry amplification', 'Retries at several layers multiply: 3 layers × 3 attempts = 27 calls.'],
      ['Bulkhead', 'A limit on how many calls to one dependency can run at the same time.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Bean
RestClient inventory(RestClient.Builder b) {
    var rf = new SimpleClientHttpRequestFactory();
    rf.setConnectTimeout(Duration.ofSeconds(1));
    rf.setReadTimeout(Duration.ofSeconds(2));
    return b.requestFactory(rf).baseUrl("http://inventory").build();
}

// Retry a safe read twice more, with backoff and jitter
@Retryable(includes = ResourceAccessException.class,
           maxRetries = 2, delay = 200, multiplier = 2, jitter = 100)
public Stock stockFor(String sku) {
    return inventory.get().uri("/stock/{sku}", sku).retrieve().body(Stock.class);
}`,
    },
    readMore: [
      { title: 'Resilience features', url: 'https://docs.spring.io/spring-framework/reference/core/resilience.html', note: 'Spring Framework reference: @Retryable and @ConcurrencyLimit' },
      { title: 'REST clients', url: 'https://docs.spring.io/spring-framework/reference/integration/rest-clients.html', note: 'Spring Framework reference: RestClient and request factories' },
      { title: 'Resilience4j Retry', url: 'https://resilience4j.readme.io/docs/retry', note: 'Resilience4j docs: retry configuration' },
      { title: 'Resilience4j Bulkhead', url: 'https://resilience4j.readme.io/docs/bulkhead', note: 'Resilience4j docs: semaphore and thread pool bulkheads' },
    ],
  },
  sayIt: 'Every remote call gets a connect and a read timeout, shorter than what its own caller will wait, because a missing timeout lets one hung dependency hold every thread. I retry only temporary failures and only operations that are safe to repeat, using idempotency keys for writes like payments. Retries use exponential backoff with jitter, two or three attempts at most, and happen at one layer of the call chain, since retries at every layer multiply load on the service that is already struggling. And each dependency sits behind a bulkhead, so a slow one can only use a small share of the service.',
  demoTitle: 'Follow the call',
  demoIntro: 'Pick a scenario and step through what happens to threads and traffic when a dependency is slow or failing.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Timeout and retry scenarios'),
  code: [
    {
      label: 'Retry policy',
      note: 'Retry what is temporary and safe, a few times, with growing random waits.',
      bad: { title: 'Retry everything', code: `for (int i = 0; i < 5; i++) {
    try {
        return client.post(order);          // not idempotent
    } catch (Exception e) {                  // also retries 400 Bad Request
        Thread.sleep(1000);                  // everyone retries together
    }
}` },
      good: { title: 'Selective, with backoff and jitter', code: `@Retryable(includes = { ResourceAccessException.class,
                        HttpServerErrorException.ServiceUnavailable.class },
           maxRetries = 2, delay = 200, multiplier = 2, maxDelay = 2000, jitter = 100)
public Stock stockFor(String sku) { ... }      // a read, safe to repeat

// enabled with @EnableResilientMethods on a configuration class` },
    },
    {
      label: 'Timeout budget',
      note: 'Each hop must finish before its caller gives up.',
      bad: { title: 'Timeouts that do not fit', code: `gateway   timeout 3 s
  orders    read timeout 10 s      // still working after the gateway gave up
    inventory read timeout 30 s` },
      good: { title: 'Shrinking budget', code: `gateway   timeout 3 s
  orders    read timeout 2.5 s, 1 retry at most if time is left
    inventory read timeout 1 s

// Better still: pass the deadline along (for example a header)
// and skip work when it has already passed` },
    },
    {
      label: 'Resilience4j',
      lang: 'yaml',
      code: `resilience4j:
  retry:
    instances:
      inventory:
        max-attempts: 3                 # includes the first call
        wait-duration: 200ms
        enable-exponential-backoff: true
        exponential-backoff-multiplier: 2
        enable-randomized-wait: true
        retry-exceptions:
          - org.springframework.web.client.ResourceAccessException
  bulkhead:
    instances:
      recommendations:
        max-concurrent-calls: 20
        max-wait-duration: 0            # reject immediately when full`,
    },
  ],
  misconceptions: [
    { wrong: 'HTTP clients have sensible timeouts by default.', right: 'Many default to waiting a very long time or forever. Set connect and read timeouts explicitly on every client.' },
    { wrong: 'More retries make the system more reliable.', right: 'Retries add load exactly when a service is overloaded. Two or three attempts, at one layer, with backoff and jitter.' },
    { wrong: 'A timeout means the call failed.', right: 'It means you do not know. The other side may have done the work, so retrying a write needs idempotency.' },
    { wrong: 'Exponential backoff alone is enough.', right: 'Without jitter, clients that failed together retry together. Randomness spreads them out.' },
    { wrong: 'Virtual threads make bulkheads unnecessary.', right: 'Threads become cheap, but the dependency\'s capacity does not grow. A limit on concurrent calls still protects it, and you.' },
  ],
  followUps: [
    { q: 'How do you choose a read timeout?', a: 'From the dependency\'s measured latency, for example a little above its p99, and from the caller\'s budget: it must leave room for the rest of the request. Then alert on timeouts, since they mean either the dependency is slow or the setting is wrong.' },
    { q: 'Where in a call chain should retries happen?', a: 'At one layer, usually the one closest to the failing call, or at the edge. Inner layers fail fast and report the error. Some teams also use a retry budget, such as at most 10% extra calls.' },
    { q: 'Which HTTP status codes do you retry?', a: 'Connection errors, timeouts, 503 and 429 (respecting Retry-After), sometimes 502 and 504. Not 4xx in general, because the same request will fail the same way.' },
    { q: 'How does a provider implement idempotency keys?', a: 'It stores the key with the result under a unique constraint. A repeat with the same key returns the stored result; a concurrent repeat waits or gets a conflict. Keys expire after a time window.' },
    { q: 'What is the difference between a semaphore and a thread pool bulkhead?', a: 'A semaphore bulkhead limits concurrent calls on the caller\'s own threads. A thread pool bulkhead runs calls on a separate, bounded pool and queue, so the caller can also stop waiting. Semaphores are simpler and fit virtual threads.' },
  ],
  review: [
    {
      title: 'A 2-minute inventory hiccup became a 40-minute outage',
      brief: 'Inventory was slow for two minutes during a deploy. Traffic to it then stayed at about 9 times normal and it kept failing until engineers blocked the gateway.',
      evidence: [
        { label: 'Gateway config', lang: 'yaml', code: `retry: { attempts: 3, delay: 1s }` },
        { label: 'Orders service', code: `@Retryable(maxRetries = 2, delay = 1000)   // 3 attempts in total
public Stock check(String sku) { return inventory.stock(sku); }` },
        { label: 'Inventory metrics', lang: 'text', code: `requests/s   normal 400   during incident 3,500-3,700
errors        92%` },
      ],
      diagnosis: {
        prompt: 'Why did inventory not recover?',
        options: [
          { text: 'Retries at two layers multiply: each gateway attempt causes up to 3 inventory calls, so failures produce up to 9 times the traffic, all retrying on the same 1 s rhythm. The overloaded service could never catch up.', points: 50, why: 'Right. 400 × 9 is about the 3,600 requests per second seen.' },
          { text: 'The deploy introduced a bug in inventory.', points: 10, why: 'It worked again once traffic was blocked, with the same code.' },
          { text: 'Inventory needs more pods.', points: 20, why: 'More capacity helps, but the retry traffic would grow with any failure.' },
          { text: 'The retry delay of 1 s is too long.', points: 0, why: 'Shorter delays would add even more load.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Retry at one layer only (orders, closest to inventory), with exponential backoff and jitter and a small attempt count. The gateway does not retry these calls.', points: 50, why: 'Best. Load during failure stays close to normal, and retries are spread out.' },
          { text: 'Add jitter to both layers and keep both retries.', points: 30, why: 'Removes the lockstep, but the 9× multiplication stays.' },
          { text: 'Raise attempts to 5 so calls eventually succeed.', points: 0, why: 'More multiplication.' },
          { text: 'Put a circuit breaker in orders and change nothing else.', points: 35, why: 'It cuts traffic once it opens, which helps a lot, but the stacked retries remain.' },
        ],
      },
      explain: 'Retries multiply across layers. Keep them in one place, few, and spread out with jitter.',
    },
    {
      title: 'Customers charged twice',
      brief: 'On a busy evening about 40 customers were charged twice for one order. All of them had a slow checkout.',
      evidence: [
        { label: 'PaymentClient.java', code: `@Retryable(includes = ResourceAccessException.class, maxRetries = 2)
public ChargeResult charge(Order o) {
  return rest.post().uri("/charges")
      .body(new Charge(o.total(), o.cardToken()))
      .retrieve().body(ChargeResult.class);
}` },
        { label: 'Client log', lang: 'log', code: `WARN  I/O error on POST request for "https://pay.example/charges": Read timed out
INFO  retry 1 of 2 for charge(order 88121) ... 201 Created` },
        { label: 'Provider dashboard', lang: 'text', code: `order 88121   ch_19A  €64.00  succeeded  20:14:03
order 88121   ch_19B  €64.00  succeeded  20:14:05` },
      ],
      diagnosis: {
        prompt: 'What went wrong?',
        options: [
          { text: 'The first POST succeeded at the provider but the response arrived after the read timeout. The retry sent a new, unrelated POST, so the provider made a second charge.', points: 50, why: 'Right. A timeout is an unknown outcome, and the request had nothing to mark it as a repeat.' },
          { text: 'The provider has a bug that duplicates charges.', points: 5, why: 'It received two separate requests two seconds apart.' },
          { text: 'The read timeout is too short.', points: 25, why: 'A longer timeout makes it rarer, but any timeout can still cause a duplicate.' },
          { text: 'Users clicked the pay button twice.', points: 10, why: 'The client log shows the retry made the second call.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Send an Idempotency-Key derived from the order (the same for every attempt), so the provider returns the first charge for a repeat.', points: 50, why: 'Best. Retries become safe, and the slow response no longer matters.' },
          { text: 'Remove the retry from charge().', points: 25, why: 'No duplicates, but every slow response becomes a failed checkout with an unknown charge state.' },
          { text: 'Raise the read timeout to 60 s.', points: 15, why: 'Fewer duplicates, longer stuck threads, same bug.' },
          { text: 'Refund duplicates in a nightly job.', points: 10, why: 'Cleans up after the problem instead of preventing it.' },
        ],
      },
      explain: 'Retrying a write is only safe when the other side can recognise a repeat. Idempotency keys make that possible.',
    },
    {
      title: 'Product pages and checkout down because of reviews',
      brief: 'The reviews service stopped answering, though it still accepted connections. Within minutes the whole storefront, including checkout, returned 503 and pods restarted in a loop.',
      evidence: [
        { label: 'ReviewsClient.java', code: `RestClient rest = RestClient.create("http://reviews");   // defaults

List<Review> forProduct(long id) {
  return rest.get().uri("/product/{id}", id).retrieve()
      .body(new ParameterizedTypeReference<>() {});
}` },
        { label: 'Thread dump (excerpt)', lang: 'text', code: `200 of 200 "http-nio-8080-exec-*" RUNNABLE
  at java.net.SocketInputStream.read
  at ...ReviewsClient.forProduct` },
        { label: 'Kubernetes events', lang: 'text', code: `Liveness probe failed: Get "http://10.2.1.7:8080/actuator/health/liveness": context deadline exceeded
Container storefront failed liveness probe, will be restarted` },
      ],
      diagnosis: {
        prompt: 'Why did checkout fail too?',
        options: [
          { text: 'The reviews client has no read timeout, so every product page request blocked forever on the socket. All request threads ended up stuck there, leaving none for checkout or the probes.', points: 50, why: 'Right. 200 of 200 threads are inside a socket read in ReviewsClient.' },
          { text: 'Checkout also calls the reviews service.', points: 10, why: 'Nothing in the evidence shows that; it failed because there were no threads.' },
          { text: 'The liveness probe is configured wrongly.', points: 20, why: 'The probe failed because it got no thread, a symptom of the real cause.' },
          { text: 'Tomcat needs more threads.', points: 15, why: 'More threads would fill up the same way, just a little later.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Connect and read timeouts on the reviews client, a fallback that renders the page without reviews, and a bulkhead that caps concurrent review calls.', points: 50, why: 'Best. Waits are bounded, the page degrades instead of failing, and reviews can only use a small share of threads.' },
          { text: 'Add a read timeout only.', points: 35, why: 'Stops the infinite wait. During the incident each page still holds a thread for the full timeout.' },
          { text: 'Raise the liveness probe timeout.', points: 5, why: 'Stops restarts, but the service is still unusable.' },
          { text: 'Load reviews in the browser instead.', points: 30, why: 'Moves the dependency out of the server path, a valid design change, but every other client still needs timeouts.' },
        ],
      },
      explain: 'A dependency without a timeout can take every thread in your service. Timeouts, fallbacks and bulkheads keep one failure local.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
