// Modern Java: collectors. The demo opens up a Collector (supplier, accumulator, combiner, finisher) and
// follows elements into the result container, including the toMap traps.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const COLL = { id: 'coll', lane: 'side', label: 'Collector', sub: 'supplier · accumulator · combiner · finisher' };
const ORDERS = 'ana 10, bo 7, ana 25';

const SCENARIOS = [
  {
    id: 'group', label: 'groupingBy + counting',
    intro: `orders = [${ORDERS}]; orders.stream().collect(groupingBy(Order::customer, counting()))`,
    nodes: [
      { id: 'src', label: 'orders', sub: ORDERS },
      { id: 'sup', label: 'supplier()', sub: 'new HashMap' },
      { id: 'acc', label: 'accumulator', sub: 'key → downstream counter' },
      { id: 'fin', label: 'finisher', sub: 'counters → Long' },
      COLL,
    ],
    steps: [
      { node: 'coll', text: 'groupingBy wraps a downstream collector, counting(), that runs once per key.', kind: 'tx' },
      { node: 'sup', text: 'The supplier creates the result container: an empty HashMap.' },
      { node: 'src', text: 'First element: ana 10.' },
      { node: 'acc', text: 'Key "ana" is new, so a fresh counter is created for it: ana=1.' },
      { node: 'src', text: 'bo 7, then ana 25.' },
      { node: 'acc', text: 'bo gets its own counter (bo=1). ana\'s existing counter goes to 2.' },
      { node: 'fin', text: 'The finisher turns each counter into a Long.', kind: 'ok' },
      { node: 'coll', text: 'Result: {ana=2, bo=1}, a HashMap, so in no guaranteed order.', kind: 'ok' },
    ],
    outcome: { text: '{ana=2, bo=1}', ok: true, facts: [['Map type', 'HashMap (unless you pass a map factory)']] },
    code: `Map<String, Long> perCustomer = orders.stream()
    .collect(Collectors.groupingBy(
        Order::customer,          // classifier: the key
        Collectors.counting()));  // downstream: per key
// {ana=2, bo=1}`,
  },
  {
    id: 'dup', label: 'toMap, duplicate key',
    intro: `orders.stream().collect(toMap(Order::customer, Order::cents)) with the same orders.`,
    nodes: [
      { id: 'src', label: 'orders', sub: ORDERS },
      { id: 'sup', label: 'supplier()', sub: 'new HashMap' },
      { id: 'acc', label: 'accumulator', sub: 'put key → value' },
      { id: 'fin', label: 'result' },
      COLL,
    ],
    steps: [
      { node: 'sup', text: 'Creates an empty HashMap.' },
      { node: 'src', text: 'ana 10.' },
      { node: 'acc', text: 'Puts ana=10.', kind: 'ok' },
      { node: 'src', text: 'bo 7, then ana 25.' },
      { node: 'acc', text: 'bo=7 is fine. Then ana already exists, and no merge function was given.', kind: 'warn' },
      { node: 'coll', text: 'IllegalStateException: Duplicate key ana (attempted merging values 10 and 25).', kind: 'bad' },
    ],
    outcome: { text: 'IllegalStateException: Duplicate key ana', ok: false, facts: [['Fix', 'pass a merge function, e.g. Integer::sum']] },
    code: `Map<String, Integer> m = orders.stream()
    .collect(Collectors.toMap(Order::customer, Order::cents));
// IllegalStateException: Duplicate key ana
//   (attempted merging values 10 and 25)`,
  },
  {
    id: 'merge', label: 'toMap with merge',
    intro: 'Same call, but with a merge function and a LinkedHashMap factory: toMap(Order::customer, Order::cents, Integer::sum, LinkedHashMap::new)',
    nodes: [
      { id: 'src', label: 'orders', sub: ORDERS },
      { id: 'sup', label: 'supplier()', sub: 'new LinkedHashMap' },
      { id: 'acc', label: 'accumulator', sub: 'merge(key, value, Integer::sum)' },
      { id: 'fin', label: 'result' },
      COLL,
    ],
    steps: [
      { node: 'sup', text: 'The map factory gives a LinkedHashMap, which keeps insertion order.' },
      { node: 'src', text: 'ana 10.' },
      { node: 'acc', text: 'ana=10.' },
      { node: 'src', text: 'bo 7, then ana 25.' },
      { node: 'acc', text: 'bo=7. For ana, the merge function combines 10 and 25 into 35.', kind: 'ok' },
      { node: 'fin', text: '{ana=35, bo=7}, in first-seen order.', kind: 'ok' },
    ],
    outcome: { text: '{ana=35, bo=7}', ok: true, facts: [['Order', 'first seen, thanks to LinkedHashMap']] },
    code: `Map<String, Integer> totals = orders.stream()
    .collect(Collectors.toMap(
        Order::customer,
        Order::cents,
        Integer::sum,              // what to do on a duplicate key
        LinkedHashMap::new));      // which map to build
// {ana=35, bo=7}`,
  },
  {
    id: 'null', label: 'toMap, null value',
    intro: 'Some customers have no email yet: toMap(Customer::id, Customer::email) where one email is null.',
    nodes: [
      { id: 'src', label: 'customers', sub: 'c2 has email = null' },
      { id: 'sup', label: 'supplier()', sub: 'new HashMap' },
      { id: 'acc', label: 'accumulator', sub: 'uses Map.merge' },
      { id: 'fin', label: 'result' },
      COLL,
    ],
    steps: [
      { node: 'sup', text: 'Creates an empty HashMap. HashMap itself allows null values.' },
      { node: 'src', text: 'c1 with an email: stored.' },
      { node: 'acc', text: 'c2 with a null email reaches the accumulator.' },
      { node: 'coll', text: 'toMap inserts through merge logic that rejects null values, so it throws NullPointerException.', kind: 'bad' },
    ],
    outcome: { text: 'NullPointerException', ok: false, facts: [['Fix', 'filter nulls, use Optional, or collect with a loop']] },
    code: `Map<Long, String> emails = customers.stream()
    .collect(Collectors.toMap(Customer::id, Customer::email));
// NullPointerException if any email is null

Map<Long, String> safe = customers.stream()
    .filter(c -> c.email() != null)
    .collect(Collectors.toMap(Customer::id, Customer::email));`,
  },
  {
    id: 'parallel', label: 'Parallel collect',
    intro: 'The same groupingBy, but on orders.parallelStream() with a large list.',
    nodes: [
      { id: 'src', label: 'orders', sub: 'split into 2 chunks' },
      { id: 'sup', label: 'supplier() ×2', sub: 'one HashMap per chunk' },
      { id: 'acc', label: 'accumulator', sub: 'each worker fills its own map' },
      { id: 'comb', label: 'combiner', sub: 'merges the partial maps' },
      { id: 'fin', label: 'finisher' },
      COLL,
    ],
    steps: [
      { node: 'src', text: 'The parallel stream splits the list into chunks.' },
      { node: 'sup', text: 'Each chunk gets its own container from the supplier, so no two threads share a map.' },
      { node: 'acc', text: 'Each worker accumulates into its private map, with no locking.', kind: 'ok' },
      { node: 'comb', text: 'When chunks finish, the combiner merges map B into map A, adding counts for shared keys.', kind: 'tx' },
      { node: 'fin', text: 'The finisher converts the counters. The result equals the sequential one.', kind: 'ok' },
      { node: 'coll', text: 'Merging maps is the costly part. groupingByConcurrent instead fills one ConcurrentHashMap and skips merging, at the cost of encounter order.', kind: 'warn' },
    ],
    outcome: { text: 'Same result as sequential', ok: true, facts: [['Why it is safe', 'one container per chunk + combiner']] },
    code: `Map<String, Long> perCustomer = orders.parallelStream()
    .collect(Collectors.groupingBy(Order::customer, Collectors.counting()));

// One shared concurrent map, no merge step:
ConcurrentMap<String, Long> fast = orders.parallelStream()
    .collect(Collectors.groupingByConcurrent(Order::customer, Collectors.counting()));`,
  },
];

export const lesson = {
  prefix: 'co',
  description: 'Java Collectors explained: how a Collector works, groupingBy with downstream collectors, partitioningBy, toMap duplicate keys and null values, teeing, and collecting in parallel.',
  versions: ['Java 25', 'since Java 8'],
  basics: {
    what: [
      'A collector describes how to gather the elements of a stream into a result: a List, a Set, a Map, a String, a number, or anything you design. You pass it to stream.collect(...).',
      'The Collectors class has ready-made ones: toList, toSet, toMap, joining, groupingBy, partitioningBy, counting, summingInt, averagingDouble, mapping, filtering, teeing and more. Many of them accept another collector, called the downstream collector, to decide what happens inside each group.',
    ],
    how: [
      'A collector is four functions: a supplier that creates an empty result container, an accumulator that adds one element to it, a combiner that merges two containers, and an optional finisher that converts the container into the final result.',
      'In a sequential stream, the supplier is called once and every element goes through the accumulator.',
      'In a parallel stream, each chunk gets its own container and the combiner merges them, so no locking is needed.',
      'groupingBy(classifier, downstream) keeps one downstream container per key, and finishes each of them at the end.',
    ],
    terms: [
      ['Downstream collector', 'A collector applied to the elements of each group, such as counting() in groupingBy(customer, counting()).'],
      ['groupingBy', 'Builds a Map from a key to the result of the downstream collector (toList() by default). Only keys that occur are present.'],
      ['partitioningBy', 'A groupingBy with a boolean key. The map always has both true and false keys, even when one group is empty.'],
      ['toMap', 'Builds a Map from key and value functions. It throws on duplicate keys unless you give a merge function, and on null values.'],
      ['teeing', 'Java 12+. Sends every element to two collectors and combines their two results with a function.'],
    ],
    example: {
      title: 'Smallest example',
      code: `record Order(String customer, int cents, boolean paid) { }

Map<String, Integer> totalByCustomer = orders.stream()
    .collect(Collectors.groupingBy(
        Order::customer,
        Collectors.summingInt(Order::cents)));

String names = orders.stream()
    .map(Order::customer)
    .distinct()
    .collect(Collectors.joining(", ", "[", "]"));`,
    },
    readMore: [
      { title: 'Collectors', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Collectors.html', note: 'Java 25 API' },
      { title: 'Collector interface', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Collector.html', note: 'supplier, accumulator, combiner, finisher' },
      { title: 'java.util.stream: reduction and mutable reduction', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/package-summary.html', note: 'Java 25 API' },
    ],
  },
  sayIt: 'A collector is a recipe for a mutable reduction: a supplier creates a container, an accumulator adds each element, a combiner merges containers from parallel chunks, and a finisher shapes the result. groupingBy builds a map of key to a downstream result, partitioningBy always has true and false keys, and toMap throws on duplicate keys unless I pass a merge function, and on null values. For parallel streams, collect is safe because every chunk has its own container.',
  demoTitle: 'Look inside a collector',
  demoIntro: 'Pick a scenario and step through how each element reaches the result container.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Collector scenarios'),
  code: [
    {
      label: 'Downstream collectors',
      lang: 'java',
      code: `// Customer -> sorted list of order amounts, keys sorted too
TreeMap<String, List<Integer>> amounts = orders.stream()
    .collect(Collectors.groupingBy(
        Order::customer,
        TreeMap::new,
        Collectors.mapping(Order::cents, Collectors.toList())));
// {ana=[10, 25], bo=[7]}

// Paid vs unpaid totals
Map<Boolean, Integer> byPaid = orders.stream()
    .collect(Collectors.partitioningBy(
        Order::paid, Collectors.summingInt(Order::cents)));
// {false=7, true=35}

// Highest order per customer
Map<String, Optional<Order>> top = orders.stream()
    .collect(Collectors.groupingBy(Order::customer,
        Collectors.maxBy(Comparator.comparingInt(Order::cents))));`,
    },
    {
      label: 'teeing (Java 12+)',
      lang: 'java',
      code: `// Total and count in one pass
record Stats(int total, long count) { }

Stats s = orders.stream()
    .collect(Collectors.teeing(
        Collectors.summingInt(Order::cents),
        Collectors.counting(),
        Stats::new));
// Stats[total=42, count=3]`,
    },
    {
      label: 'Write your own',
      lang: 'java',
      code: `// Collect into an IntSummaryStatistics-like record,
// using Collector.of(supplier, accumulator, combiner, finisher)
Collector<Order, int[], Integer> maxCents = Collector.of(
    () -> new int[] { Integer.MIN_VALUE },          // supplier
    (box, o) -> box[0] = Math.max(box[0], o.cents()), // accumulator
    (a, b) -> { a[0] = Math.max(a[0], b[0]); return a; }, // combiner
    box -> box[0]);                                  // finisher

int max = orders.stream().collect(maxCents);         // 25`,
    },
  ],
  misconceptions: [
    { wrong: 'toMap overwrites the value when a key repeats.', right: 'Without a merge function it throws IllegalStateException: Duplicate key. Pass a merge function such as (a, b) -> b to keep the last value, or Integer::sum to add them.' },
    { wrong: 'groupingBy returns a sorted map.', right: 'It returns a HashMap by default, so the order of keys is not guaranteed. Pass a map factory such as TreeMap::new or LinkedHashMap::new when order matters.' },
    { wrong: 'partitioningBy and groupingBy with a boolean key are the same.', right: 'partitioningBy always contains both true and false keys. groupingBy only contains keys that actually occur, so an empty group is simply missing.' },
    { wrong: 'collect(Collectors.toList()) returns an unmodifiable list, like toList().', right: 'Collectors.toList() makes no guarantee, and in practice returns a mutable ArrayList. Stream.toList() and Collectors.toUnmodifiableList() return unmodifiable lists.' },
    { wrong: 'toMap is fine with null values because HashMap allows them.', right: 'toMap rejects null values with a NullPointerException even though HashMap would accept them. Filter them out first, or wrap the values in Optional.' },
  ],
  followUps: [
    { q: 'What is the difference between reduce and collect?', a: 'reduce is for immutable reduction: it combines values into a new value each time, like a sum. collect is mutable reduction: it adds elements into a container, which is much cheaper for building lists, maps or strings. Building a list with reduce would copy it on every step.' },
    { q: 'When would you use groupingByConcurrent?', a: 'With a large parallel stream where merging many partial HashMaps is the bottleneck and you do not need encounter order. It fills one shared ConcurrentHashMap instead. For sequential streams it brings no benefit.' },
    { q: 'How do you count words by frequency and get the top 3?', a: 'Collect with groupingBy(Function.identity(), counting()), then stream the entry set, sort by Map.Entry.comparingByValue().reversed(), and limit(3). For very large inputs a bounded PriorityQueue avoids sorting everything.' },
    { q: 'What are collector characteristics?', a: 'Flags a collector declares: CONCURRENT (one container may be shared by threads), UNORDERED (encounter order does not matter) and IDENTITY_FINISH (the finisher is the identity, so it can be skipped). The stream uses them to choose a faster strategy.' },
    { q: 'How do you keep the last value on duplicate keys and preserve order?', a: 'toMap(keyFn, valueFn, (first, second) -> second, LinkedHashMap::new). The merge function decides which value wins, and the map factory keeps the insertion order of the first occurrence of each key.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `System.out.println(Stream.of(1, 3, 5)
    .collect(Collectors.partitioningBy(x -> x % 2 == 0)));
System.out.println(Stream.of(1, 3, 5)
    .collect(Collectors.groupingBy(x -> x % 2 == 0)));`,
      options: ['{false=[1, 3, 5]}\n{false=[1, 3, 5]}', '{false=[1, 3, 5], true=[]}\n{false=[1, 3, 5]}', '{false=[1, 3, 5], true=[]}\n{false=[1, 3, 5], true=[]}', '{true=[], false=[1, 3, 5]}\n{false=[1, 3, 5]}'],
      answer: 1,
      explain: 'partitioningBy always has both keys. groupingBy only has the keys that occur.',
    },
    {
      q: 'orders = [ana 10, bo 7, ana 25]. What is printed?',
      code: `try {
  var m = orders.stream()
      .collect(Collectors.toMap(Order::customer, Order::cents));
  System.out.println(m);
} catch (IllegalStateException e) {
  System.out.println(e.getMessage());
}`,
      options: ['{ana=25, bo=7}', '{ana=10, bo=7}', 'Duplicate key ana (attempted merging values 10 and 25)', '{ana=35, bo=7}'],
      answer: 2,
      explain: 'toMap without a merge function refuses duplicate keys.',
    },
    {
      q: 'What is printed?',
      code: `var list = Stream.of(1).collect(Collectors.toList());
list.add(2);
System.out.println(list);

var list2 = Stream.of(1).toList();
list2.add(2);
System.out.println(list2);`,
      options: ['[1, 2]\n[1, 2]', 'UnsupportedOperationException\n(nothing else)', '[1, 2]\nthen UnsupportedOperationException', '[1]\n[1]'],
      answer: 2,
      explain: 'Collectors.toList() gives an ArrayList in practice, so add works. Stream.toList() is unmodifiable, so the second add throws.',
    },
  ],
  quiz: [
    {
      q: 'Which collector function merges two partial results in a parallel stream?',
      options: ['supplier', 'accumulator', 'combiner', 'finisher'],
      answer: 2,
      explain: 'Each chunk has its own container; the combiner merges them.',
    },
    {
      q: 'You need Map<String, Long> with the number of orders per customer. Which is right?',
      options: ['groupingBy(Order::customer, counting())', 'toMap(Order::customer, o -> 1L)', 'partitioningBy(Order::customer)', 'groupingBy(Order::customer)'],
      answer: 0,
      explain: 'toMap would throw on the second order of a customer. Plain groupingBy gives lists, not counts.',
    },
    {
      q: 'What does groupingBy return by default?',
      options: ['A TreeMap', 'A LinkedHashMap', 'An unmodifiable Map', 'A HashMap'],
      answer: 3,
      explain: 'Pass a map factory as the second argument for a different map type.',
    },
    {
      q: 'toMap(Customer::id, Customer::email) and one email is null. What happens?',
      options: ['NullPointerException', 'The key maps to null', 'The entry is skipped', 'IllegalStateException'],
      answer: 0,
      explain: 'toMap rejects null values, even though HashMap would allow them.',
    },
    {
      q: 'Which collector sends each element to two collectors and combines both results?',
      options: ['collectingAndThen', 'teeing', 'flatMapping', 'reducing'],
      answer: 1,
      explain: 'teeing (Java 12) is handy for computing two aggregates in one pass.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
