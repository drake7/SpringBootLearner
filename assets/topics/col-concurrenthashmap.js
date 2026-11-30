// Collections: ConcurrentHashMap. The demo follows concurrent updates: per-bin locking, check-then-act
// races, slow computeIfAbsent, null keys and values, weakly consistent iteration, and counters.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BINS = { id: 'bins', lane: 'side', label: 'Table of bins', sub: 'CAS or lock per bin' };

const SCENARIOS = [
  {
    id: 'binlock', label: 'Writes in parallel',
    intro: 'Eight threads put different keys into a ConcurrentHashMap at the same time.',
    nodes: [
      { id: 'empty', label: 'empty bin', sub: 'CAS, no lock' },
      { id: 'busy', label: 'occupied bin', sub: 'lock its first node' },
      { id: 'others', label: 'other bins unaffected' },
      { id: 'reads', label: 'reads never lock', sub: 'volatile reads' },
      BINS,
    ],
    steps: [
      { node: 'empty', text: 'If the target bin is empty, the new node is installed with a single compare-and-set. No lock at all.' },
      { node: 'busy', text: 'If the bin already has nodes, the thread synchronises on the bin\'s first node only.' },
      { node: 'bins', text: 'Since Java 8 there are no segments: the lock granularity is one bin, so writers to different bins do not wait for each other.', kind: 'tx' },
      { node: 'others', text: 'Eight threads writing to eight bins proceed in parallel.', kind: 'ok' },
      { node: 'reads', text: 'get never locks. It reads volatile fields and always sees completed writes. Resizes are shared among threads that are writing.', kind: 'ok' },
    ],
    outcome: { text: 'Lock per bin, lock-free reads', ok: true, facts: [['Empty bin', 'CAS'], ['Reads', 'no locking']] },
    code: `ConcurrentHashMap<String, Session> sessions = new ConcurrentHashMap<>();
sessions.put(id, session);       // safe from any thread
sessions.get(id);                // never blocks`,
  },
  {
    id: 'checkact', label: 'Check, then act',
    intro: 'A rate cache does if (!cache.containsKey(ccy)) cache.put(ccy, loadRate(ccy)). Two requests for USD arrive together.',
    nodes: [
      { id: 'check', label: 'both: containsKey → false' },
      { id: 'load', label: 'both call loadRate', sub: 'two remote calls' },
      { id: 'put', label: 'both put', sub: 'last one wins' },
      { id: 'atomic', label: 'computeIfAbsent', sub: 'one load' },
      BINS,
    ],
    steps: [
      { node: 'check', text: 'Each call is thread safe, but the two calls together are not one atomic step.' },
      { node: 'load', text: 'Both threads see no entry and both call the slow rate service.', kind: 'bad' },
      { node: 'bins', text: 'The map stays consistent; your logic is what races.' },
      { node: 'put', text: 'Both store a value. The work is duplicated and callers may hold different objects.', kind: 'bad' },
      { node: 'atomic', text: 'computeIfAbsent runs the loader at most once per key while holding the bin, and everyone gets the same value.', kind: 'ok' },
    ],
    outcome: { text: 'Duplicate loads from a race', ok: false, facts: [['Thread safe', 'each call'], ['Not atomic', 'containsKey then put']] },
    code: `Rate rate = cache.computeIfAbsent(ccy, this::loadRate);   // loaded once per key`,
  },
  {
    id: 'slowcompute', label: 'Slow computeIfAbsent',
    intro: 'computeIfAbsent calls a partner API that sometimes takes 10 seconds. Meanwhile, updates to other keys also stall.',
    nodes: [
      { id: 'hold', label: 'loader runs inside the bin', sub: '10 s' },
      { id: 'blocked', label: 'same-bin writers wait' },
      { id: 'resize', label: 'a resize may wait too' },
      { id: 'future', label: 'store a CompletableFuture', sub: 'load outside' },
      BINS,
    ],
    steps: [
      { node: 'hold', text: 'While the mapping function runs, the map holds the bin for that key.' },
      { node: 'blocked', text: 'Any other write that lands in the same bin, even for a different key, waits.', kind: 'warn' },
      { node: 'bins', text: 'The Javadoc asks for short, simple mapping functions that do not touch the map itself.', kind: 'warn' },
      { node: 'resize', text: 'Long holds can delay a resize and other updates, causing latency spikes far from the slow call.', kind: 'bad' },
      { node: 'future', text: 'Put a CompletableFuture in the map quickly and run the slow call asynchronously, or use a cache library such as Caffeine.', kind: 'ok' },
    ],
    outcome: { text: 'Slow loader blocks other writers', ok: false, facts: [['Rule', 'short mapping functions'], ['Pattern', 'map of futures']] },
    code: `ConcurrentHashMap<String, CompletableFuture<Rate>> rates = new ConcurrentHashMap<>();

CompletableFuture<Rate> rate(String ccy) {
    return rates.computeIfAbsent(ccy, k -> CompletableFuture.supplyAsync(() -> partner.rate(k), io));
}`,
  },
  {
    id: 'nulls', label: 'Null keys and values',
    intro: 'Code ported from HashMap does cache.put(userId, null) to remember "no profile".',
    nodes: [
      { id: 'put', label: 'put(k, null)' },
      { id: 'npe', label: 'NullPointerException' },
      { id: 'why', label: 'get() == null is ambiguous', sub: 'absent or null?' },
      { id: 'sentinel', label: 'Optional or a sentinel' },
      BINS,
    ],
    steps: [
      { node: 'put', text: 'HashMap accepts null keys and values. ConcurrentHashMap accepts neither.' },
      { node: 'npe', text: 'The put throws NullPointerException immediately.', kind: 'bad' },
      { node: 'why', text: 'With concurrency, get returning null must mean "absent". Otherwise you would need a separate containsKey, which another thread could invalidate in between.' },
      { node: 'bins', text: 'Forbidding nulls keeps every single-call answer unambiguous.', kind: 'tx' },
      { node: 'sentinel', text: 'Store Optional.empty() or a constant NO_PROFILE object to cache negative results.', kind: 'ok' },
    ],
    outcome: { text: 'Nulls rejected', ok: false, facts: [['Null keys/values', 'not allowed'], ['Negative cache', 'sentinel or Optional']] },
    code: `cache.put(userId, Optional.empty());      // "known to have no profile"`,
  },
  {
    id: 'iterate', label: 'Iterating while others write',
    intro: 'A metrics job iterates over all sessions every minute while request threads add and remove sessions.',
    nodes: [
      { id: 'start', label: 'iteration starts' },
      { id: 'changes', label: 'other threads modify' },
      { id: 'weak', label: 'no exception', sub: 'weakly consistent' },
      { id: 'approx', label: 'counts are approximate' },
      BINS,
    ],
    steps: [
      { node: 'start', text: 'The iterator walks the bins one by one.' },
      { node: 'changes', text: 'Sessions are added and removed during the walk.' },
      { node: 'weak', text: 'Unlike HashMap, there is no ConcurrentModificationException. Each element is returned at most once.', kind: 'ok' },
      { node: 'bins', text: 'Changes may or may not be seen, depending on whether the iterator has passed that bin.' },
      { node: 'approx', text: 'size() and iteration are snapshots of a moving target. Good for metrics, not for exact decisions.', kind: 'tx' },
    ],
    outcome: { text: 'Weakly consistent, never throws', ok: true, facts: [['Iterators', 'weakly consistent'], ['size()', 'an estimate under writes']] },
    code: `long active = sessions.values().stream().filter(Session::active).count();   // approximate
sessions.mappingCount();                                                    // long, for big maps`,
  },
  {
    id: 'counter', label: 'Counting per key',
    intro: 'Request counts per endpoint are kept with counts.put(path, counts.get(path) + 1) from many threads.',
    nodes: [
      { id: 'get', label: 'both read 41' },
      { id: 'put', label: 'both write 42', sub: 'one increment lost' },
      { id: 'merge', label: 'merge(path, 1L, Long::sum)', sub: 'atomic per key' },
      { id: 'adder', label: 'LongAdder values', sub: 'for hot keys' },
      BINS,
    ],
    steps: [
      { node: 'get', text: 'Two threads read the same value.' },
      { node: 'put', text: 'Each writes value + 1. One increment disappears.', kind: 'bad' },
      { node: 'merge', text: 'merge combines read and write into one atomic operation on that key.', kind: 'ok' },
      { node: 'bins', text: 'Very hot keys still contend on one bin.' },
      { node: 'adder', text: 'For heavy counting, store a LongAdder per key with computeIfAbsent, then call increment(); it spreads contention.', kind: 'ok' },
    ],
    outcome: { text: 'Lost increments without atomic ops', ok: false, facts: [['Atomic', 'merge, compute'], ['Hot counters', 'LongAdder']] },
    code: `counts.merge(path, 1L, Long::sum);

ConcurrentHashMap<String, LongAdder> hits = new ConcurrentHashMap<>();
hits.computeIfAbsent(path, k -> new LongAdder()).increment();`,
  },
];

export const lesson = {
  prefix: 'ch',
  description: 'ConcurrentHashMap internals explained: CAS and per-bin locking since Java 8, lock-free reads, atomic computeIfAbsent and merge, why check-then-act races, slow mapping functions, no null keys or values, weakly consistent iterators, and LongAdder counters.',
  versions: ['Java 25'],
  basics: {
    what: [
      'ConcurrentHashMap is a thread-safe hash map built for many threads reading and writing at once, without one big lock.',
      'It is the standard choice for shared maps in server code, such as caches and registries inside Spring singletons.',
    ],
    how: [
      'Like HashMap it uses a table of bins. Inserting into an empty bin uses a lock-free compare-and-set; updating a non-empty bin locks only that bin.',
      'Reads do not lock and always see fully completed writes.',
      'Single methods are atomic. Combine steps with atomic methods such as computeIfAbsent, compute, merge and putIfAbsent, never with get followed by put.',
      'Mapping functions run while the bin is held, so keep them short and never modify the map inside them.',
      'Null keys and values are not allowed. Iterators never throw ConcurrentModificationException and may or may not reflect concurrent changes.',
    ],
    terms: [
      ['CAS', 'Compare-and-set: an atomic hardware instruction for lock-free updates.'],
      ['Bin', 'One slot of the table, the unit of locking.'],
      ['Atomic operation', 'A read-modify-write that no other thread can interleave with.'],
      ['Weakly consistent', 'Iteration that tolerates concurrent changes without failing.'],
      ['LongAdder', 'A counter that spreads updates over cells to reduce contention.'],
      ['synchronizedMap', 'A wrapper that locks the whole map for every call.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Component
class ProductCache {
    private final ConcurrentHashMap<Long, Product> byId = new ConcurrentHashMap<>();

    Product get(long id) {
        return byId.computeIfAbsent(id, repo::load);   // loaded at most once per id
    }
    void evict(long id) { byId.remove(id); }
}`,
    },
    readMore: [
      { title: 'ConcurrentHashMap', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html', note: 'Java 25 API: guarantees, computeIfAbsent rules, bulk operations' },
      { title: 'java.util.concurrent', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/package-summary.html', note: 'Java 25 API: concurrent collections and memory consistency' },
    ],
  },
  sayIt: 'ConcurrentHashMap is a hash table designed for concurrent access. Since Java 8 it has no segments: inserting into an empty bin is a CAS, updating a non-empty bin locks just that bin\'s first node, and reads never lock, so throughput scales with threads. Each method is atomic, but a get followed by a put is not, so I use computeIfAbsent, compute and merge for read-modify-write. The mapping function runs while the bin is held, so it must be short and must not touch the map; for slow loads I store CompletableFutures or use a cache library. It rejects null keys and values so that get returning null unambiguously means absent. Iterators are weakly consistent and size is an estimate under concurrent writes. For hot counters I store LongAdder values.',
  demoTitle: 'Follow the concurrent update',
  demoIntro: 'Pick a scenario and step through what each thread does and what the map guarantees.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'ConcurrentHashMap scenarios'),
  code: [
    {
      label: 'Atomic updates',
      note: 'One method call per read-modify-write.',
      bad: { title: 'Thread-safe calls, racy logic', code: `if (!locks.containsKey(orderId)) {
    locks.put(orderId, new ReentrantLock());
}
locks.get(orderId).lock();` },
      good: { title: 'Atomic', code: `locks.computeIfAbsent(orderId, k -> new ReentrantLock()).lock();

stock.compute(sku, (k, qty) -> qty == null ? -1 : qty - 1);
stock.merge(sku, 10, Integer::sum);` },
    },
    {
      label: 'Bulk operations',
      note: 'Parallel helpers built into the map.',
      code: `// parallelism threshold: run in parallel when the map has more than 10,000 entries
long big = prices.reduceValuesToLong(10_000, p -> p.amount() > 1000 ? 1 : 0, 0L, Long::sum);

prices.forEach(10_000, (sku, p) -> index(sku, p));

Set<String> keys = ConcurrentHashMap.newKeySet();   // a concurrent Set`,
    },
    {
      label: 'Choosing',
      lang: 'text',
      code: `ConcurrentHashMap          high concurrency, atomic compute/merge, no nulls
Collections.synchronizedMap  one lock for everything; iterate inside synchronized(map)
Hashtable                  legacy, same idea as synchronizedMap
ConcurrentSkipListMap      concurrent and sorted (navigable)
Caffeine (library)         caching with size limits, expiry, async loading`,
    },
  ],
  misconceptions: [
    { wrong: 'ConcurrentHashMap makes any code that uses it thread safe.', right: 'Each call is atomic, but sequences of calls are not. Use compute, merge and computeIfAbsent.' },
    { wrong: 'It still locks segments like in Java 7.', right: 'Since Java 8 it uses CAS for empty bins and locks individual bins.' },
    { wrong: 'size() is exact.', right: 'Under concurrent updates it is an estimate; it is exact only when the map is quiescent.' },
    { wrong: 'computeIfAbsent is a good place for slow remote calls.', right: 'The bin stays held while it runs, blocking other writers in that bin. Keep it short.' },
    { wrong: 'You can store null to mean "no value".', right: 'Null keys and values throw NullPointerException. Use a sentinel or Optional.' },
  ],
  followUps: [
    { q: 'Why is Collections.synchronizedMap slower under load?', a: 'Every call, including reads, takes the same lock, so threads queue. ConcurrentHashMap lets readers proceed without locks and writers lock only one bin.' },
    { q: 'How is size() computed?', a: 'With a base counter plus an array of counter cells updated with CAS, like LongAdder, and summed on demand. That avoids a single hot counter.' },
    { q: 'What happens during a resize?', a: 'A new table is allocated and bins are moved in chunks. Threads that try to write to a moved bin help with the transfer; readers are redirected to the new table.' },
    { q: 'Can computeIfAbsent call itself recursively?', a: 'It must not modify the same map inside the function. Doing so can throw IllegalStateException ("Recursive update") or block.' },
    { q: 'When would you use a ConcurrentSkipListMap?', a: 'When you need a concurrent map with sorted keys and range queries, at O(log n) cost per operation.' },
  ],
  quiz: [
    {
      q: 'How does Java 8+ ConcurrentHashMap insert into an empty bin?',
      options: ['Locks the whole table', 'With a compare-and-set, without a lock', 'Locks a segment of 16 bins', 'Copies the table'],
      answer: 1,
      explain: 'Empty bins are filled with CAS; only non-empty bins are locked.',
    },
    {
      q: 'Two threads run if (!m.containsKey(k)) m.put(k, load(k)). What can happen?',
      options: ['A deadlock', 'ConcurrentModificationException', 'Nothing; the map is thread safe', 'load(k) runs twice'],
      answer: 3,
      explain: 'Each call is atomic, but the pair is not. Use computeIfAbsent.',
    },
    {
      q: 'Why does ConcurrentHashMap reject null values?',
      options: ['So that get() returning null always means the key is absent', 'Nulls use too much memory', 'For compatibility with Hashtable only', 'Because of hashing'],
      answer: 0,
      explain: 'Otherwise a separate containsKey call would be needed, which could race.',
    },
    {
      q: 'What happens if another thread modifies the map while you iterate it?',
      options: ['ConcurrentModificationException', 'The iterator blocks', 'Iteration continues; changes may or may not be visible', 'The changes are rolled back'],
      answer: 2,
      explain: 'Iterators are weakly consistent.',
    },
    {
      q: 'What is the best way to count requests per path from many threads?',
      options: ['m.put(p, m.get(p) + 1)', 'm.merge(p, 1L, Long::sum) or LongAdder values', 'synchronized on each value', 'A static int'],
      answer: 1,
      explain: 'merge is atomic per key; LongAdder handles very hot keys.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
