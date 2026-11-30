// JVM: memory leaks. The demo follows objects that stay reachable: the rising floor after GC,
// static maps, ThreadLocals in pooled threads, forgotten listeners, a bounded cache, and
// tracing a leak to its GC root.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const HEAP = { id: 'heap', lane: 'side', label: 'Heap after GC', sub: 'what is still live' };

const SCENARIOS = [
  {
    id: 'floor', label: 'The rising floor',
    intro: 'The payments API\'s heap graph is a sawtooth. Each garbage collection drops usage, but the low point after each collection creeps up day by day.',
    nodes: [
      { id: 'alloc', label: 'requests allocate', sub: 'heap climbs' },
      { id: 'gc', label: 'GC runs', sub: 'garbage freed' },
      { id: 'floor', label: 'floor after GC', sub: '+40 MB per hour' },
      { id: 'oom', label: 'eventually OOM', sub: 'or GC thrashing' },
      HEAP,
    ],
    steps: [
      { node: 'alloc', text: 'Normal traffic creates short-lived objects; the heap climbs.' },
      { node: 'gc', text: 'A collection frees everything unreachable; the heap drops.' },
      { node: 'heap', text: 'What remains is live data: caches, sessions, and anything still referenced.' },
      { node: 'floor', text: 'In a healthy service the floor is flat. Here it rises every hour: something keeps objects reachable.', kind: 'bad' },
      { node: 'oom', text: 'GC runs more and more often with less to free, latency rises, and finally the heap runs out.', kind: 'bad' },
    ],
    outcome: { text: 'Floor rises after every GC', ok: false, facts: [['Leak', 'unwanted references'], ['Watch', 'heap used after GC']] },
    code: `# live set over time (old generation after GC)
Mon 410 MB   Tue 1.1 GB   Wed 1.8 GB   Thu 2.6 GB   Fri OutOfMemoryError`,
  },
  {
    id: 'static', label: 'A static map that only grows',
    intro: 'To avoid repeat FX lookups, a developer stored quotes in a static HashMap keyed by request id.',
    nodes: [
      { id: 'put', label: 'QUOTES.put(requestId, q)', sub: 'every request' },
      { id: 'unique', label: 'unique keys', sub: 'never hit again' },
      { id: 'root', label: 'static field', sub: 'a GC root' },
      { id: 'grow', label: 'map grows forever', sub: 'millions of entries' },
      HEAP,
    ],
    steps: [
      { node: 'put', text: 'Each request adds an entry.' },
      { node: 'unique', text: 'Request ids are unique, so entries are never reused or replaced.' },
      { node: 'root', text: 'A static field belongs to the class, which stays loaded for the life of the application.' },
      { node: 'heap', text: 'Everything reachable from it survives every collection.' },
      { node: 'grow', text: 'The map holds every quote ever made. A "cache" without eviction is a leak.', kind: 'bad' },
    ],
    outcome: { text: 'Cache without eviction leaks', ok: false, facts: [['Root', 'static field'], ['Fix', 'bounded cache, sensible key']] },
    code: `private static final Map<String, FxQuote> QUOTES = new HashMap<>();   // no size limit, no expiry`,
  },
  {
    id: 'threadlocal', label: 'A ThreadLocal in a pooled thread',
    intro: 'A filter stores the current customer\'s context in a ThreadLocal for logging. It never calls remove(). Tomcat reuses its 200 threads.',
    nodes: [
      { id: 'set', label: 'CTX.set(customer)', sub: 'request A' },
      { id: 'end', label: 'request ends', sub: 'no remove()' },
      { id: 'reuse', label: 'thread reused', sub: 'request B' },
      { id: 'wrong', label: 'stale context', sub: 'leak and data mix-up' },
      HEAP,
    ],
    steps: [
      { node: 'set', text: 'Request A sets the customer context on the worker thread.' },
      { node: 'end', text: 'The request finishes without clearing it.' },
      { node: 'heap', text: 'The value stays reachable from the pooled thread, which lives as long as the server.' },
      { node: 'reuse', text: 'Request B runs on the same thread. If it reads the context before setting it, it sees customer A.' },
      { node: 'wrong', text: 'Memory is retained per thread, and logs or decisions may use the wrong customer. Always remove() in finally.', kind: 'bad' },
    ],
    outcome: { text: 'Stale data kept on pooled threads', ok: false, facts: [['Rule', 'set, then remove in finally'], ['Risk', 'memory and wrong customer']] },
    code: `try {
    CustomerContext.set(customer);
    chain.doFilter(req, res);
} finally {
    CustomerContext.remove();
}`,
  },
  {
    id: 'listener', label: 'Listeners never unregistered',
    intro: 'Each WebSocket session registers a listener with a long-lived PriceFeed bean to push rate updates. Closing the socket does not unregister it.',
    nodes: [
      { id: 'open', label: 'session opens', sub: 'feed.addListener(this)' },
      { id: 'close', label: 'session closes', sub: 'listener stays' },
      { id: 'feed', label: 'PriceFeed singleton', sub: 'list keeps growing' },
      { id: 'cost', label: 'memory + CPU', sub: 'updates to dead sessions' },
      HEAP,
    ],
    steps: [
      { node: 'open', text: 'Each new session adds itself to the feed\'s listener list.' },
      { node: 'close', text: 'When the client disconnects, nothing removes it.' },
      { node: 'feed', text: 'The singleton feed holds a reference to every session ever opened.' },
      { node: 'heap', text: 'Each listener keeps its session, buffers and user data alive.' },
      { node: 'cost', text: 'Memory grows and every price update loops over thousands of dead listeners.', kind: 'bad' },
    ],
    outcome: { text: 'Dead sessions kept alive', ok: false, facts: [['Pattern', 'register without unregister'], ['Fix', 'remove on close']] },
    code: `@Override
public void afterConnectionClosed(WebSocketSession s, CloseStatus status) {
    priceFeed.removeListener(listeners.remove(s.getId()));
}`,
  },
  {
    id: 'bounded', label: 'A bounded cache',
    intro: 'The FX quote cache is replaced with Caffeine keyed by currency pair, with a size limit and an expiry.',
    nodes: [
      { id: 'key', label: 'key = currency pair', sub: 'reused often' },
      { id: 'limit', label: 'maximumSize 10,000', sub: 'evicts least useful' },
      { id: 'expiry', label: 'expireAfterWrite 30 s', sub: 'fresh rates' },
      { id: 'flat', label: 'floor stays flat', sub: 'cache metrics exported' },
      HEAP,
    ],
    steps: [
      { node: 'key', text: 'A meaningful key means entries are actually reused.' },
      { node: 'limit', text: 'A maximum size caps memory.' },
      { node: 'expiry', text: 'Expiry also keeps rates fresh, which matters more than memory in FX.' },
      { node: 'heap', text: 'The cache\'s share of the live set stays constant.' },
      { node: 'flat', text: 'Hit rate and size are visible in metrics, and the heap floor is flat.', kind: 'ok' },
    ],
    outcome: { text: 'Cache stays bounded', ok: true, facts: [['Limits', 'size and time'], ['Watch', 'hit rate, size']] },
    code: `Cache<CurrencyPair, FxQuote> quotes = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(30))
    .recordStats()
    .build();`,
  },
  {
    id: 'trace', label: 'Tracing a leak to its root',
    intro: 'The floor is rising and you do not know why. You take two heap dumps an hour apart and open them in Eclipse MAT.',
    nodes: [
      { id: 'dump', label: 'jcmd GC.heap_dump', sub: 'two dumps, 1 h apart' },
      { id: 'histo', label: 'histogram', sub: 'which classes grew?' },
      { id: 'dominator', label: 'dominator tree', sub: 'what retains them?' },
      { id: 'root', label: 'path to GC root', sub: 'static field found' },
      HEAP,
    ],
    steps: [
      { node: 'dump', text: 'jcmd <pid> GC.heap_dump writes the live objects (a full GC runs first).' },
      { node: 'histo', text: 'Comparing class histograms shows FxQuote and HashMap$Node grew by millions.' },
      { node: 'heap', text: 'Retained size tells you how much memory would be freed if one object went away.' },
      { node: 'dominator', text: 'The dominator tree shows one HashMap retaining 1.4 GB.' },
      { node: 'root', text: 'Path to GC roots: FxService.QUOTES, a static field. That is the line to fix.', kind: 'ok' },
    ],
    outcome: { text: 'Leak traced to its GC root', ok: true, facts: [['Compare', 'two dumps over time'], ['Read', 'retained size, path to root']] },
    code: `jcmd <pid> GC.class_histogram | head -15      # quick, no dump file
jcmd <pid> GC.heap_dump /dumps/payments-1.hprof`,
  },
];

export const lesson = {
  prefix: 'ml',
  description: 'Java memory leaks in Spring Boot services: reading heap-after-GC graphs, static collections, unbounded caches, ThreadLocal in thread pools, unregistered listeners, bounded caches with Caffeine, and finding leaks with heap dumps, histograms and dominator trees.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Java has garbage collection, but it only frees objects nothing can reach. A leak is an object you no longer need that is still referenced, so it lives forever.',
      'Leaks show as a rising floor in heap usage after GC, slower responses as GC works harder, and finally OutOfMemoryError.',
    ],
    how: [
      'GC starts from roots: static fields, live thread stacks, and a few others. Anything reachable from a root survives.',
      'Common culprits: static maps used as caches, caches without size or time limits, ThreadLocals in pooled threads, listeners never removed, and objects stored in long-lived beans.',
      'Watch "heap used after GC" (the live set). A flat floor is healthy; a climbing floor is a leak.',
      'To find one, take heap dumps some time apart, compare class histograms, and use the dominator tree and path-to-GC-root views.',
      'Fix the reference, not the heap size: bound caches, remove listeners, and clear ThreadLocals in finally.',
    ],
    terms: [
      ['GC root', 'Starting point for reachability, such as a static field.'],
      ['Live set', 'Objects still reachable after a GC.'],
      ['Retained size', 'Memory freed if this object were collected.'],
      ['Dominator tree', 'Which objects keep which others alive.'],
      ['Heap dump', 'File with every live object.'],
      ['Eviction', 'Removing cache entries by size or age.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// leak
private static final Map<String, Session> SESSIONS = new HashMap<>();
void onLogin(Session s) { SESSIONS.put(s.id(), s); }     // never removed

// fixed: remove on logout and expire idle sessions
private final Cache<String, Session> sessions = Caffeine.newBuilder()
    .expireAfterAccess(Duration.ofMinutes(15)).maximumSize(100_000).build();
void onLogout(String id) { sessions.invalidate(id); }`,
    },
    readMore: [
      { title: 'Troubleshooting memory leaks', url: 'https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html', note: 'Oracle Java SE 25 troubleshooting guide' },
      { title: 'The jcmd command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html', note: 'Java SE 25: GC.heap_dump, GC.class_histogram' },
      { title: 'ThreadLocal', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/ThreadLocal.html', note: 'Java SE 25 API: set, get and remove' },
    ],
  },
  sayIt: 'A Java leak is an object that is still reachable but no longer needed. I spot it from the live set: heap used after GC should be flat, and if the floor keeps rising, something is holding references. The usual suspects are static maps used as caches, caches without size or expiry, ThreadLocals in pooled threads that are never removed, which in a payments app can also leak one customer\'s context into another request, and listeners or callbacks registered on singletons and never unregistered. To find it I take two heap dumps some time apart, compare class histograms to see what grows, then follow the dominator tree and the path to the GC root to the exact field. The fix is to bound or remove the reference, for example a Caffeine cache with maximumSize and expiry, not to raise the heap.',
  demoTitle: 'Follow the references',
  demoIntro: 'Pick a scenario and step through what keeps objects alive, and how to prove it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Memory leak scenarios'),
  code: [
    {
      label: 'Caching with Spring',
      note: 'Every cache needs a size limit or an expiry.',
      bad: { title: 'Unbounded', code: `spring:
  cache:
    type: simple        # ConcurrentHashMap, no eviction` },
      good: { title: 'Bounded with Caffeine', code: `spring:
  cache:
    type: caffeine
    caffeine:
      spec: maximumSize=10000,expireAfterWrite=30s` },
    },
    {
      label: 'Leak checklist',
      lang: 'text',
      code: `1. Confirm: heap used after GC rising over hours/days (not just usage)
2. Quick look: jcmd <pid> GC.class_histogram twice, compare top classes
3. Deep look: heap dump -> dominator tree -> path to GC roots
4. Usual roots: static fields, singletons' collections, pooled threads' ThreadLocals
5. Fix the reference; add a metric (cache size, map size) to prove it stays flat`,
    },
  ],
  misconceptions: [
    { wrong: 'Java cannot leak memory because of GC.', right: 'GC frees unreachable objects only. Reachable but unneeded objects leak.' },
    { wrong: 'High heap usage means a leak.', right: 'Look at usage after GC. A high but flat live set may just be a big cache.' },
    { wrong: 'WeakHashMap is a cache.', right: 'Its keys are weak, not its values, and entries vanish unpredictably. Use a real cache with eviction.' },
    { wrong: 'Restarting nightly is a fix.', right: 'It hides the leak until traffic grows and the restart interval is not enough.' },
  ],
  followUps: [
    { q: 'How do you take a heap dump safely in production?', a: 'It pauses the JVM and writes a file as large as the live heap. Take it from one instance out of the load balancer, to a volume with space, and treat it as sensitive data.' },
    { q: 'Can class loaders leak?', a: 'Yes. Anything that keeps a reference to a class keeps its loader and all its classes, which shows up as Metaspace growth on redeploys or with generated classes.' },
    { q: 'Are virtual threads and ThreadLocals a problem?', a: 'Virtual threads are not pooled, so values do not linger between tasks, but millions of threads each holding large ThreadLocals use a lot of memory. Scoped values are the newer alternative.' },
    { q: 'Which metrics help?', a: 'jvm.memory.used by pool, jvm.gc.live.data.size, GC pause and frequency, plus your own cache size gauges.' },
  ],
  review: [
    {
      title: 'Idempotency keys eat the heap',
      brief: 'The payments API slows down every afternoon and runs out of memory every few days. It started after idempotency support was added.',
      evidence: [
        { label: 'IdempotencyFilter.java', code: `private final Map<String, CachedResponse> seen = new ConcurrentHashMap<>();

void handle(String key, Supplier<CachedResponse> work) {
    seen.computeIfAbsent(key, k -> work.get());   // every key, kept forever
}` },
        { label: 'Histogram (two samples, 6 h apart)', lang: 'text', code: `class                         instances    bytes
CachedResponse                1,904,221    1.21 GB   (was 402,118)
ConcurrentHashMap$Node        1,904,377    61 MB` },
      ],
      diagnosis: {
        prompt: 'What is leaking?',
        options: [
          { text: 'The filter keeps every idempotency key and response in a map on a singleton bean with no expiry, so the map grows with every payment.', points: 50, why: 'Right. CachedResponse count matches map nodes and keeps rising.' },
          { text: 'Hibernate\'s first-level cache.', points: 10, why: 'The growth is in CachedResponse objects held by the map.' },
          { text: 'The heap is too small.', points: 5, why: 'Any size fills eventually.' },
          { text: 'A Metaspace leak.', points: 0, why: 'These are heap objects.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Store keys in the database (or Redis) with a TTL, as the source of truth across pods, and clean up expired keys on a schedule.', points: 50, why: 'Best. Bounded memory and correct across instances.' },
          { text: 'Use a Caffeine cache with maximumSize and expireAfterWrite.', points: 35, why: 'Bounded memory, but keys are lost on restart and not shared between pods.' },
          { text: 'Restart pods nightly.', points: 5, why: 'Hides it.' },
          { text: 'Double the heap.', points: 0, why: 'Delays it.' },
        ],
      },
      explain: 'Anything stored per request must be bounded in time or size.',
    },
    {
      title: 'Wrong merchant in audit logs',
      brief: 'Audit logs occasionally show a merchant id that does not match the request. Heap use is also slowly growing.',
      evidence: [
        { label: 'MerchantContextFilter.java', code: `protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
        throws IOException, ServletException {
    String merchant = req.getHeader("X-Merchant-Id");
    if (merchant != null) MerchantContext.set(new MerchantCtx(merchant, loadLimits(merchant)));
    chain.doFilter(req, res);
}` },
        { label: 'Audit log', lang: 'log', code: `[http-nio-8080-exec-17] merchant=M-204 POST /internal/health-report   (no header sent)` },
      ],
      diagnosis: {
        prompt: 'What is going on?',
        options: [
          { text: 'The ThreadLocal is set but never removed. Pooled Tomcat threads keep the previous request\'s merchant context, which leaks memory and appears in later requests that send no header.', points: 50, why: 'Right. A request without the header sees M-204.' },
          { text: 'Clients send the wrong header.', points: 5, why: 'The request had no header at all.' },
          { text: 'Logging is asynchronous.', points: 10, why: 'The value comes from the thread, not the logger.' },
          { text: 'A race in ConcurrentHashMap.', points: 0, why: 'No map involved.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Clear the ThreadLocal in a finally block after chain.doFilter, and reject internal calls that need a merchant but lack one.', points: 50, why: 'Best. No stale context, no retained memory.' },
          { text: 'Set the context to null at the start of each request.', points: 25, why: 'Prevents mix-ups but values still linger between requests.' },
          { text: 'Use InheritableThreadLocal.', points: 0, why: 'Spreads the problem to child threads.' },
          { text: 'Reduce the Tomcat thread pool.', points: 5, why: 'Fewer threads, same bug.' },
        ],
      },
      explain: 'With pooled threads, every ThreadLocal set needs a remove in finally.',
    },
    {
      title: 'Memory grows with every WebSocket',
      brief: 'The live FX rates service grows by about 200 MB a day. Connected clients are stable at about 3,000.',
      evidence: [
        { label: 'RatesSocketHandler.java', code: `public void afterConnectionEstablished(WebSocketSession s) {
    priceFeed.addListener(rate -> send(s, rate));
}` },
        { label: 'Dominator tree', lang: 'text', code: `PriceFeed (singleton)                 retained 2.3 GB
  └ CopyOnWriteArrayList listeners    410,000 elements
      └ lambda -> StandardWebSocketSession (closed)` },
      ],
      diagnosis: {
        prompt: 'Why is memory growing with stable clients?',
        options: [
          { text: 'Each connection adds a listener to the singleton feed and never removes it, so 410,000 closed sessions are still referenced.', points: 50, why: 'Right. Only ~3,000 are open; the rest are dead but retained.' },
          { text: 'WebSocket buffers are too large.', points: 10, why: 'Buffer size does not explain 410,000 sessions.' },
          { text: 'The feed publishes too often.', points: 5, why: 'Frequency affects CPU, not retention.' },
          { text: 'GC is not running.', points: 0, why: 'GC cannot free reachable objects.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Keep the listener handle per session and remove it in afterConnectionClosed (and on transport errors); add a gauge for the listener count.', points: 50, why: 'Best. Listeners match open sessions, and you can see it.' },
          { text: 'Wrap listeners in WeakReference.', points: 20, why: 'Lambdas may be collected while sessions are open, causing missed updates.' },
          { text: 'Clear all listeners every hour.', points: 10, why: 'Disconnects active clients.' },
          { text: 'Increase heap.', points: 0, why: 'Delays it.' },
        ],
      },
      explain: 'Every register needs an unregister on the matching close path.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
