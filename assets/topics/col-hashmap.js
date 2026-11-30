// Collections: HashMap internals. The demo follows keys into the bucket array: a plain put, a
// collision, a resize, treeified bins under bad hashing, presizing, and unsafe concurrent use.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const TABLE = { id: 'table', lane: 'side', label: 'Bucket array', sub: 'power-of-two length' };

const SCENARIOS = [
  {
    id: 'put', label: 'A simple put',
    intro: 'map.put("apple", 3) on a new HashMap with the default capacity of 16.',
    nodes: [
      { id: 'hash', label: '"apple".hashCode()' },
      { id: 'spread', label: 'h ^ (h >>> 16)', sub: 'mix high bits in' },
      { id: 'index', label: 'index = hash & 15', sub: 'bucket 0..15' },
      { id: 'store', label: 'node stored', sub: 'key, value, hash' },
      TABLE,
    ],
    steps: [
      { node: 'hash', text: 'HashMap asks the key for its hashCode.' },
      { node: 'spread', text: 'It XORs the high 16 bits into the low bits, because only the low bits pick the bucket in a small table.' },
      { node: 'index', text: 'The table length is a power of two, so the bucket is hash & (length - 1), a cheap bit mask instead of a division.' },
      { node: 'table', text: 'The array is created lazily on the first put, with 16 slots.' },
      { node: 'store', text: 'The bucket is empty, so a node with the key, value and cached hash goes there. Average cost: O(1).', kind: 'ok' },
    ],
    outcome: { text: 'O(1) put into an empty bucket', ok: true, facts: [['Index', 'hash & (n - 1)'], ['Default', '16 buckets']] },
    code: `static int hash(Object key) {          // what HashMap does, in essence
    int h;
    return key == null ? 0 : (h = key.hashCode()) ^ (h >>> 16);
}
int index = (table.length - 1) & hash(key);`,
  },
  {
    id: 'collision', label: 'A collision',
    intro: 'Two different keys, "Aa" and "BB", have the same hashCode (2112). Both are put into the map.',
    nodes: [
      { id: 'same', label: 'same hash: 2112' },
      { id: 'bucket', label: 'same bucket' },
      { id: 'chain', label: 'linked list', sub: 'Aa → BB' },
      { id: 'get', label: 'get("BB")', sub: 'compare hash, then equals' },
      TABLE,
    ],
    steps: [
      { node: 'same', text: 'Different objects may share a hash code. The contract allows it.' },
      { node: 'bucket', text: 'Equal hashes always land in the same bucket.' },
      { node: 'chain', text: 'The bucket holds a small linked list of nodes. The new node is appended at the end.', kind: 'warn' },
      { node: 'table', text: 'A bucket can also hold keys whose different hashes share the same low bits.' },
      { node: 'get', text: 'Lookup walks the list, comparing the stored hash first and calling equals only on a hash match. Few collisions keep this short.', kind: 'ok' },
    ],
    outcome: { text: 'Both keys kept, lookup walks the bin', ok: true, facts: [['Collisions', 'allowed, cost speed'], ['Lookup', 'hash, then equals']] },
    code: `"Aa".hashCode() == "BB".hashCode();   // true, both 2112
map.put("Aa", 1);
map.put("BB", 2);                     // same bucket, both stored`,
  },
  {
    id: 'resize', label: 'Resizing',
    intro: 'A map with 16 buckets and load factor 0.75 receives its 13th entry.',
    nodes: [
      { id: 'threshold', label: 'threshold = 16 × 0.75', sub: '12 entries' },
      { id: 'double', label: 'new table: 32 buckets' },
      { id: 'split', label: 'each bin splits in two', sub: 'stay at i or move to i+16' },
      { id: 'cost', label: 'O(n) once', sub: 'amortised O(1) puts' },
      TABLE,
    ],
    steps: [
      { node: 'threshold', text: 'The load factor caps how full the table gets before growing. 0.75 balances memory against collisions.' },
      { node: 'double', text: 'Exceeding 12 entries allocates a table twice as large.', kind: 'warn' },
      { node: 'table', text: 'Every existing node has to be placed into the new array.' },
      { node: 'split', text: 'With power-of-two sizes, one extra hash bit decides each node\'s fate: stay at index i or move to i + 16. No hashCode calls are needed.', kind: 'ok' },
      { node: 'cost', text: 'The copy is O(n), but it happens rarely enough that puts stay O(1) on average. Presizing avoids it entirely.', kind: 'tx' },
    ],
    outcome: { text: 'Table doubles past the threshold', ok: true, facts: [['Load factor', '0.75'], ['Growth', 'doubling, nodes split by one bit']] },
    code: `Map<String, Order> m = new HashMap<>();   // 16 buckets, resizes at 13, 25, 49 ... entries`,
  },
  {
    id: 'treeify', label: 'Bad hashing and tree bins',
    intro: 'A key class returns hashCode() = 1 for every instance. 10,000 keys are put into the map.',
    nodes: [
      { id: 'onebin', label: 'all keys in one bin' },
      { id: 'list', label: 'list grows', sub: 'O(n) lookups' },
      { id: 'tree', label: 'bin becomes a tree', sub: '≥ 8 nodes, table ≥ 64' },
      { id: 'still', label: 'still slow', sub: 'fix hashCode' },
      TABLE,
    ],
    steps: [
      { node: 'onebin', text: 'Every key has the same hash, so every key goes to the same bucket.', kind: 'bad' },
      { node: 'list', text: 'Lookups become a linear scan of a long list.', kind: 'bad' },
      { node: 'table', text: 'Once a bin reaches 8 nodes, HashMap first grows a small table; when the table has at least 64 buckets, it converts the bin into a red-black tree.' },
      { node: 'tree', text: 'Tree bins give O(log n) lookups, best when keys are Comparable. This is also a defence against hash-flooding attacks.', kind: 'ok' },
      { node: 'still', text: 'O(log n) in one bin is still far worse than spreading keys. The real fix is a good hashCode.', kind: 'tx' },
    ],
    outcome: { text: 'Tree bin limits the damage', ok: false, facts: [['Treeify', '8 in a bin, table ≥ 64'], ['Real fix', 'a well-spread hashCode']] },
    code: `@Override public int hashCode() { return 1; }          // legal, terrible
@Override public int hashCode() { return Objects.hash(country, number); }   // spread`,
  },
  {
    id: 'presize', label: 'Presizing',
    intro: 'A job loads exactly 1,000,000 entries into a map. The developer writes new HashMap<>(1_000_000).',
    nodes: [
      { id: 'ctor', label: 'new HashMap<>(1_000_000)', sub: 'capacity, not entries' },
      { id: 'cap', label: '2^20 = 1,048,576 buckets', sub: 'threshold 786,432' },
      { id: 'resize', label: 'one resize anyway' },
      { id: 'right', label: 'HashMap.newHashMap(1_000_000)', sub: 'sized for entries' },
      TABLE,
    ],
    steps: [
      { node: 'ctor', text: 'The constructor argument is the initial capacity, the number of buckets, not the number of entries.' },
      { node: 'cap', text: 'It is rounded up to a power of two. With load factor 0.75 the map resizes after about 786,000 entries.', kind: 'warn' },
      { node: 'resize', text: 'Loading the full million still triggers a resize to 2^21 buckets, copying every entry.', kind: 'warn' },
      { node: 'table', text: 'The fix is to size the table for entries divided by the load factor.' },
      { node: 'right', text: 'Since Java 19, HashMap.newHashMap(n) and HashSet.newHashSet(n) do that calculation for you.', kind: 'ok' },
    ],
    outcome: { text: 'Constructor takes buckets, not entries', ok: false, facts: [['new HashMap<>(n)', 'n buckets'], ['newHashMap(n)', 'room for n entries']] },
    code: `Map<Long, Price> prices = HashMap.newHashMap(1_000_000);   // no resizes for 1M entries`,
  },
  {
    id: 'concurrent', label: 'Shared between threads',
    intro: 'A singleton bean caches results in a plain HashMap. 50 request threads read and write it.',
    nodes: [
      { id: 'race', label: 'two puts at once' },
      { id: 'lost', label: 'entries lost', sub: 'or size wrong' },
      { id: 'resize', label: 'resize during writes', sub: 'corrupted bins' },
      { id: 'chm', label: 'ConcurrentHashMap' },
      TABLE,
    ],
    steps: [
      { node: 'race', text: 'HashMap has no synchronisation. Two threads can write the same bucket at the same moment.' },
      { node: 'lost', text: 'One write overwrites the other\'s link, so entries disappear, and size() drifts.', kind: 'bad' },
      { node: 'table', text: 'A resize in one thread while another writes can leave nodes in the wrong place or unreachable.', kind: 'bad' },
      { node: 'resize', text: 'Readers can see a half-built table. None of this fails loudly.', kind: 'bad' },
      { node: 'chm', text: 'Use ConcurrentHashMap and its atomic methods, such as computeIfAbsent, for shared maps.', kind: 'ok' },
    ],
    outcome: { text: 'Silent corruption under concurrency', ok: false, facts: [['HashMap', 'not thread safe'], ['Use', 'ConcurrentHashMap']] },
    code: `private final Map<String, Rate> cache = new ConcurrentHashMap<>();

Rate rate(String ccy) { return cache.computeIfAbsent(ccy, this::load); }`,
  },
];

export const lesson = {
  prefix: 'hm',
  description: 'HashMap internals explained: hashing and bit spreading, bucket index with a power-of-two table, collisions, load factor and resizing, treeified bins, presizing with HashMap.newHashMap, null keys, and why HashMap is not thread safe.',
  versions: ['Java 25'],
  basics: {
    what: [
      'HashMap stores key-value pairs in an array of buckets. It uses the key\'s hashCode to jump straight to a bucket, giving average O(1) get and put.',
      'It allows one null key and null values, does not keep insertion order (LinkedHashMap does), and is not thread safe.',
    ],
    how: [
      'The key\'s hash is mixed (high bits XORed into low bits) and masked with table length minus one to choose a bucket. The table length is always a power of two.',
      'Keys in the same bucket form a linked list; lookups compare the cached hash, then call equals.',
      'When size exceeds capacity × load factor (0.75 by default), the table doubles and nodes are redistributed.',
      'A bucket that grows to 8 nodes becomes a red-black tree once the table has at least 64 buckets, limiting worst-case lookups to O(log n).',
      'Keys must have consistent equals and hashCode and must not change while in the map.',
    ],
    terms: [
      ['Bucket (bin)', 'One slot of the table, holding zero or more nodes.'],
      ['Capacity', 'Number of buckets, a power of two.'],
      ['Load factor', 'How full the map may get before resizing; 0.75 by default.'],
      ['Threshold', 'capacity × load factor, the size that triggers a resize.'],
      ['Collision', 'Several keys in the same bucket.'],
      ['Treeify', 'Turning a long bin into a red-black tree.'],
    ],
    example: {
      title: 'Smallest example',
      code: `Map<String, Integer> stock = HashMap.newHashMap(1_000);   // sized for 1,000 entries
stock.put("apple", 3);
stock.merge("apple", 2, Integer::sum);       // 5
stock.computeIfAbsent("pear", k -> 0);       // 0
stock.getOrDefault("kiwi", 0);               // 0, nothing stored`,
    },
    readMore: [
      { title: 'HashMap', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html', note: 'Java 25 API: capacity, load factor, newHashMap' },
      { title: 'Map', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html', note: 'Java 25 API: compute, merge and unmodifiable maps' },
      { title: 'Collections tutorial', url: 'https://docs.oracle.com/javase/tutorial/collections/index.html', note: 'The Java Tutorials: the collections framework' },
    ],
  },
  sayIt: 'HashMap is an array of buckets whose length is a power of two. On put it takes the key\'s hashCode, XORs the high bits into the low bits, and masks with length minus one to get the bucket. Colliding keys form a list in the bucket, and lookups compare the cached hash and then equals. When the size passes capacity times the load factor, 0.75 by default, the table doubles, and each node either stays at its index or moves up by the old length depending on one hash bit. If a bucket reaches 8 nodes and the table has at least 64 buckets, it becomes a red-black tree, so worst-case lookups are O(log n). The constructor argument is a capacity, not an entry count, so I use HashMap.newHashMap for known sizes. HashMap allows one null key, keys must be immutable with consistent equals and hashCode, and it is not thread safe, so shared maps are ConcurrentHashMap.',
  demoTitle: 'Follow the key',
  demoIntro: 'Pick a scenario and step through how a key finds its bucket, and what happens as the map grows.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'HashMap scenarios'),
  code: [
    {
      label: 'Atomic updates',
      note: 'One call instead of get-then-put.',
      bad: { title: 'Two lookups and a null check', code: `Integer c = counts.get(word);
if (c == null) counts.put(word, 1);
else counts.put(word, c + 1);` },
      good: { title: 'merge', code: `counts.merge(word, 1, Integer::sum);

// group into lists
byCustomer.computeIfAbsent(order.customerId(), k -> new ArrayList<>()).add(order);` },
    },
    {
      label: 'Choosing a map',
      lang: 'text',
      code: `HashMap              fastest general map, no order, one null key
LinkedHashMap        insertion (or access) order; base for LRU caches
TreeMap              sorted keys, O(log n), navigation (floor, ceiling)
EnumMap              enum keys, array based, very compact
ConcurrentHashMap    thread safe, no null keys or values
Map.of / copyOf      unmodifiable, no nulls, duplicate keys rejected`,
    },
    {
      label: 'LRU cache',
      note: 'LinkedHashMap in access order.',
      code: `class Lru<K, V> extends LinkedHashMap<K, V> {
    private final int max;
    Lru(int max) { super(16, 0.75f, true); this.max = max; }   // true = access order
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > max; }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'HashMap lookups are always O(1).', right: 'On average, with a good hash. Many collisions make a bin a list (O(n)) or a tree (O(log n)).' },
    { wrong: 'new HashMap<>(1000) holds 1,000 entries without resizing.', right: 'The argument is a bucket capacity; with load factor 0.75 it resizes after 768 entries. Use HashMap.newHashMap(1000).' },
    { wrong: 'HashMap keeps insertion order.', right: 'Iteration order depends on hashes and capacity, and may change after a resize. Use LinkedHashMap for order.' },
    { wrong: 'Map.of behaves like HashMap.', right: 'It is unmodifiable, rejects null keys and values, and throws on duplicate keys.' },
    { wrong: 'Synchronising only the writes makes HashMap safe to share.', right: 'Unsynchronised readers can still see a table mid-resize. Use ConcurrentHashMap.' },
  ],
  followUps: [
    { q: 'Why is the table length a power of two?', a: 'So the bucket index is a cheap bit mask, hash & (n - 1), and so a resize moves each node by one bit decision. The hash spreading compensates for using only low bits.' },
    { q: 'Where does the null key go?', a: 'Its hash is treated as 0, so it lives in bucket 0. Only one null key can exist.' },
    { q: 'Why does a bin turn back into a list?', a: 'Tree nodes use about twice the memory. When a split during resize leaves a tree bin with 6 or fewer nodes, it reverts to a list.' },
    { q: 'How does HashSet relate to HashMap?', a: 'HashSet is backed by a HashMap whose keys are the set elements and whose values are a shared dummy object.' },
    { q: 'What changed in Java 8 HashMap?', a: 'Tree bins for long chains, and resize splitting that preserves node order, replacing the old approach that could form loops under concurrent misuse.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `Map<String, String> m = new HashMap<>();
m.put(null, "a");
m.put(null, "b");
System.out.println(m.size() + m.get(null));`,
      options: ['2b', '1a', 'NullPointerException', '1b'],
      answer: 3,
      explain: 'HashMap allows one null key; the second put replaces its value.',
    },
    {
      q: 'What is printed?',
      code: `Map<String, Integer> n = new HashMap<>();
n.put("a", 1);
n.merge("a", 5, Integer::sum);
n.computeIfAbsent("b", k -> 2);
n.putIfAbsent("a", 9);
System.out.println(n);`,
      options: ['{a=6, b=2}', '{a=9, b=2}', '{a=5, b=2}', '{a=1, b=2}'],
      answer: 0,
      explain: 'merge adds 5 to 1, computeIfAbsent adds b, and putIfAbsent does nothing because a exists.',
    },
    {
      q: 'What happens?',
      code: `Map<String, Integer> m = Map.of("a", 1, "a", 2);`,
      options: ['The map holds a=2', 'The map holds a=1', 'IllegalArgumentException', 'It does not compile'],
      answer: 2,
      explain: 'Map.of rejects duplicate keys at creation time.',
    },
  ],
  quiz: [
    {
      q: 'How does HashMap compute the bucket index for a key?',
      options: ['hashCode modulo 10', 'Spread hashCode, then mask with table length minus one', 'A binary search on the keys', 'The key\'s position in insertion order'],
      answer: 1,
      explain: 'The length is a power of two, so (n - 1) & hash picks the bucket.',
    },
    {
      q: 'With the default settings, when does a new HashMap first resize?',
      options: ['At the 16th entry', 'At the 8th entry', 'Never', 'When the 13th entry is added'],
      answer: 3,
      explain: 'Threshold = 16 × 0.75 = 12; exceeding it doubles the table.',
    },
    {
      q: 'When does a HashMap bin become a red-black tree?',
      options: ['When it reaches 8 nodes and the table has at least 64 buckets', 'When any collision happens', 'When the map reaches 64 entries', 'When keys are Strings'],
      answer: 0,
      explain: 'Below 64 buckets the map prefers to resize instead.',
    },
    {
      q: 'What is wrong with sharing a HashMap between request threads without synchronisation?',
      options: ['It throws immediately', 'It becomes read-only', 'Updates can be lost and the table corrupted silently', 'Nothing, gets are atomic'],
      answer: 2,
      explain: 'HashMap has no thread safety; use ConcurrentHashMap.',
    },
    {
      q: 'Which call creates a map that holds 10,000 entries without resizing?',
      options: ['new HashMap<>(10_000)', 'HashMap.newHashMap(10_000)', 'new HashMap<>(10_000, 1.0f) always', 'Map.of()'],
      answer: 1,
      explain: 'newHashMap sizes the table for the entry count and load factor.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
