// Modern Java: streams, laziness and parallel pitfalls. The demo follows elements one at a time through a
// pipeline, so it is visible that nothing runs without a terminal operation and that sorted() is a barrier.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const PIPE = { id: 'pipe', lane: 'side', label: 'Stream pipeline', sub: 'the terminal operation pulls elements through, one at a time' };

const SCENARIOS = [
  {
    id: 'lazy', label: 'Lazy, one at a time',
    intro: 'List.of(1, 2, 3, 4, 5, 6).stream().filter(x -> x % 2 == 0).map(x -> x * 10).findFirst()',
    nodes: [
      { id: 'src', label: 'Source', sub: '[1, 2, 3, 4, 5, 6]' },
      { id: 'filter', label: 'filter', sub: 'x % 2 == 0' },
      { id: 'map', label: 'map', sub: 'x * 10' },
      { id: 'term', label: 'findFirst()', sub: 'short-circuiting terminal' },
      PIPE,
    ],
    steps: [
      { node: 'pipe', text: 'Building the pipeline only records the stages. Nothing has run yet.', kind: 'tx' },
      { node: 'term', text: 'findFirst() starts pulling: it asks for one element.' },
      { node: 'src', text: 'The source hands over 1.' },
      { node: 'filter', text: '1 is odd: dropped. The pipeline asks the source for the next element.', kind: 'warn' },
      { node: 'src', text: 'The source hands over 2.' },
      { node: 'filter', text: '2 is even: passed on.', kind: 'ok' },
      { node: 'map', text: '2 becomes 20.' },
      { node: 'term', text: 'findFirst() has its answer and stops the pipeline. 3, 4, 5 and 6 are never read.', kind: 'ok' },
    ],
    outcome: { text: 'Optional[20] after reading 2 elements', ok: true, facts: [['Elements read', '2 of 6']] },
    code: `Optional<Integer> first = List.of(1, 2, 3, 4, 5, 6).stream()
    .filter(x -> x % 2 == 0)   // runs for 1, 2
    .map(x -> x * 10)          // runs for 2 only
    .findFirst();              // stops after 20`,
  },
  {
    id: 'noterm', label: 'No terminal operation',
    intro: 'Stream.of("a", "b").peek(System.out::println).map(String::toUpperCase); and nothing else.',
    nodes: [
      { id: 'src', label: 'Source', sub: '["a", "b"]' },
      { id: 'peek', label: 'peek', sub: 'println' },
      { id: 'map', label: 'map', sub: 'toUpperCase' },
      { id: 'term', label: '(no terminal)', sub: 'nobody pulls', state: 'skipped' },
      PIPE,
    ],
    steps: [
      { node: 'src', text: 'Stream.of creates the source.' },
      { node: 'peek', text: 'peek(...) returns a new stream object that remembers the action. It does not print.' },
      { node: 'map', text: 'map(...) also just records itself.' },
      { node: 'pipe', text: 'With no terminal operation, nothing ever asks for an element.', kind: 'warn' },
      { node: 'term', text: 'The statement ends. Nothing is printed, and the stream is simply garbage.', kind: 'bad' },
    ],
    outcome: { text: 'Nothing printed', ok: false, facts: [['Intermediate ops', 'lazy: only describe work']] },
    code: `Stream.of("a", "b")
    .peek(System.out::println)
    .map(String::toUpperCase);   // no terminal: prints nothing

Stream.of("a", "b")
    .peek(System.out::println)
    .map(String::toUpperCase)
    .toList();                   // prints a, b`,
  },
  {
    id: 'sorted', label: 'sorted() barrier',
    intro: 'Stream.of(3, 1, 2).map(x -> x * 2).sorted().findFirst()',
    nodes: [
      { id: 'src', label: 'Source', sub: '[3, 1, 2]' },
      { id: 'map', label: 'map', sub: 'x * 2' },
      { id: 'sorted', label: 'sorted()', sub: 'stateful: needs every element' },
      { id: 'term', label: 'findFirst()' },
      PIPE,
    ],
    steps: [
      { node: 'term', text: 'findFirst() asks for one element.' },
      { node: 'src', text: 'Source gives 3.' },
      { node: 'map', text: '3 becomes 6.' },
      { node: 'sorted', text: 'sorted() cannot pass anything on yet: the smallest element might still be coming. It buffers 6.', kind: 'warn' },
      { node: 'src', text: 'So the source is drained: 1 and 2 follow, mapped to 2 and 4, and buffered too.' },
      { node: 'sorted', text: 'Source exhausted. sorted() sorts [6, 2, 4] into [2, 4, 6] and only now starts emitting.', kind: 'tx' },
      { node: 'term', text: 'findFirst() takes 2 and stops. Short-circuiting saved nothing upstream of sorted().', kind: 'ok' },
    ],
    outcome: { text: 'Optional[2] after reading all 3', ok: true, facts: [['Stateful ops', 'sorted, distinct: buffer before emitting'], ['On an infinite stream', 'never finishes', 'warn']] },
    code: `Stream.of(3, 1, 2)
    .map(x -> x * 2)
    .sorted()        // reads EVERYTHING first
    .findFirst();    // Optional[2]

// Infinite source + sorted() never finishes:
// Stream.iterate(1, x -> x + 1).sorted().findFirst();`,
  },
  {
    id: 'reuse', label: 'Reusing a stream',
    intro: 'A Stream<Order> is stored in a variable and used twice.',
    nodes: [
      { id: 'src', label: 'orders.stream()', sub: 'stored in a variable' },
      { id: 'one', label: 'First terminal op', sub: 's.count()' },
      { id: 'two', label: 'Second terminal op', sub: 's.anyMatch(...)' },
      PIPE,
    ],
    steps: [
      { node: 'src', text: 'Stream<Order> s = orders.stream();' },
      { node: 'one', text: 's.count() runs the pipeline and consumes the stream.', kind: 'ok' },
      { node: 'pipe', text: 'The stream is now marked as linked or consumed.', kind: 'tx' },
      { node: 'two', text: 's.anyMatch(Order::isLate) throws IllegalStateException: stream has already been operated upon or closed.', kind: 'bad' },
    ],
    outcome: { text: 'IllegalStateException', ok: false, facts: [['Fix', 'call orders.stream() again, or Supplier<Stream<Order>>']] },
    code: `Stream<Order> s = orders.stream();
long n = s.count();
boolean late = s.anyMatch(Order::isLate);  // IllegalStateException

// A stream is single-use. Ask the collection again:
boolean late2 = orders.stream().anyMatch(Order::isLate);`,
  },
  {
    id: 'parallel', label: 'Parallel side effects',
    intro: 'IntStream.range(0, 10_000).parallel().forEach(results::add), where results is a plain ArrayList.',
    nodes: [
      { id: 'src', label: 'range(0, 10_000)', sub: 'split into chunks' },
      { id: 'w1', label: 'Worker 1', sub: 'common ForkJoinPool' },
      { id: 'w2', label: 'Worker 2', sub: 'common ForkJoinPool' },
      { id: 'list', label: 'ArrayList', sub: 'not thread-safe' },
      PIPE,
    ],
    steps: [
      { node: 'pipe', text: 'parallel() splits the range with its Spliterator and runs chunks on ForkJoinPool.commonPool().', kind: 'tx' },
      { node: 'src', text: 'The range is split into chunks, one per worker.' },
      { node: 'w1', text: 'Worker 1 calls results.add(i) for its chunk.' },
      { node: 'w2', text: 'At the same moment, worker 2 calls results.add(j).' },
      { node: 'list', text: 'Both read the same size and write to the same slot, or one resizes the array under the other.', kind: 'bad' },
      { node: 'pipe', text: 'Result: fewer than 10,000 elements, nulls, or an ArrayIndexOutOfBoundsException. It changes from run to run.', kind: 'bad' },
    ],
    outcome: { text: 'Lost elements (non-deterministic)', ok: false, facts: [['Fix', 'collect: .boxed().toList()'], ['Rule', 'no shared mutable state in lambdas']] },
    code: `List<Integer> results = new ArrayList<>();
IntStream.range(0, 10_000).parallel()
    .forEach(results::add);        // race: wrong size or exception

List<Integer> ok = IntStream.range(0, 10_000).parallel()
    .boxed()
    .toList();                     // each worker builds its own part`,
  },
];

export const lesson = {
  prefix: 'st',
  description: 'Java streams explained: lazy evaluation, element-by-element processing, short-circuiting, stateful operations like sorted(), single use, and when parallel streams go wrong.',
  versions: ['Java 25', 'since Java 8'],
  basics: {
    what: [
      'A stream is a pipeline for processing a sequence of elements: a source (a collection, an array, a range, a file), zero or more intermediate operations (filter, map, sorted...), and one terminal operation (toList, count, findFirst, forEach...).',
      'A stream does not store data and never changes its source. It is lazy: the intermediate operations only describe the work, and nothing runs until the terminal operation asks for elements.',
    ],
    how: [
      'Each intermediate operation returns a new stream that remembers what to do. Building the pipeline does no work.',
      'The terminal operation starts pulling elements from the source, one at a time.',
      'Each element passes through the whole chain (filter, then map, then...) before the next element is read. This is called vertical, or element-by-element, processing.',
      'Short-circuiting operations such as findFirst, anyMatch and limit stop pulling as soon as they have their answer.',
      'Stateful operations such as sorted and distinct have to see many or all elements before they can pass any on.',
      'Once the terminal operation finishes, the stream is used up and cannot be reused.',
    ],
    terms: [
      ['Intermediate operation', 'Returns a new stream and runs lazily: filter, map, flatMap, sorted, distinct, limit, peek.'],
      ['Terminal operation', 'Produces a result or a side effect and triggers the work: toList, collect, reduce, count, forEach, findFirst, anyMatch.'],
      ['Short-circuiting', 'Can finish without reading the whole source: findFirst, findAny, anyMatch, allMatch, noneMatch, limit.'],
      ['Stateless vs stateful', 'filter and map look at one element at a time. sorted and distinct need to remember earlier elements.'],
      ['Parallel stream', 'Splits the source and processes chunks on the common ForkJoinPool. Only worth it for large, CPU-bound, easily split work.'],
    ],
    example: {
      title: 'Smallest example',
      code: `record Order(String customer, int cents, boolean paid) { }

List<String> bigSpenders = orders.stream()
    .filter(Order::paid)
    .filter(o -> o.cents() > 10_000)
    .map(Order::customer)
    .distinct()
    .sorted()
    .toList();          // unmodifiable List (Java 16+)`,
    },
    readMore: [
      { title: 'java.util.stream package overview', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/package-summary.html', note: 'laziness, side effects, parallelism' },
      { title: 'Stream interface', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Stream.html', note: 'Java 25 API' },
      { title: 'JEP 485: Stream Gatherers', url: 'https://openjdk.org/jeps/485', note: 'custom intermediate operations' },
      { title: 'Gatherers', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Gatherers.html', note: 'windowFixed, fold, mapConcurrent' },
    ],
  },
  sayIt: 'A stream is a lazy pipeline: intermediate operations like filter and map only describe the work, and nothing runs until a terminal operation such as toList or findFirst pulls elements through, one element at a time. Short-circuiting operations stop early, while stateful ones like sorted must read everything first. A stream can be used only once, and lambdas in it should have no side effects. Parallel streams use the common ForkJoinPool, so I only use them for large, CPU-bound work with no shared mutable state.',
  demoTitle: 'Follow elements through the pipeline',
  demoIntro: 'Pick a scenario and step through it to see which stage touches which element, and when.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Stream scenarios'),
  code: [
    {
      label: 'Side effects',
      bad: { title: 'Mutating outside state from a lambda', code: `Map<String, Integer> totals = new HashMap<>();
orders.stream()
    .forEach(o -> totals.merge(
        o.customer(), o.cents(),
        Integer::sum));
// breaks as soon as someone adds .parallel()` },
      good: { title: 'Let the collector build the result', code: `Map<String, Integer> totals = orders.stream()
    .collect(Collectors.groupingBy(
        Order::customer,
        Collectors.summingInt(Order::cents)));
// safe sequential or parallel` },
    },
    {
      label: 'flatMap and mapMulti',
      lang: 'java',
      code: `record Order(List<Line> lines) { }

// One order -> many lines, flattened into one stream
List<Line> all = orders.stream()
    .flatMap(o -> o.lines().stream())
    .toList();

// Java 16+: mapMulti pushes 0..n results without
// creating a small stream per element
List<Line> paid = orders.stream()
    .<Line>mapMulti((o, sink) -> {
      for (Line l : o.lines()) if (l.paid()) sink.accept(l);
    })
    .toList();`,
    },
    {
      label: 'Gatherers (Java 24+)',
      lang: 'java',
      code: `// Built-in gatherers add operations streams lacked.
List<List<Integer>> pairs = Stream.of(1, 2, 3, 4, 5)
    .gather(Gatherers.windowFixed(2))
    .toList();          // [[1, 2], [3, 4], [5]]

List<List<Integer>> sliding = Stream.of(1, 2, 3, 4)
    .gather(Gatherers.windowSliding(3))
    .toList();          // [[1, 2, 3], [2, 3, 4]]`,
    },
    {
      label: 'Parallel done right',
      lang: 'java',
      code: `// Good fit: big array, CPU-bound, no shared state,
// and an associative reduction.
long primes = LongStream.rangeClosed(2, 20_000_000)
    .parallel()
    .filter(Primes::isPrime)
    .count();

// Poor fit: blocking I/O on the common pool, which
// every other parallel stream in the JVM shares.
// urls.parallelStream().map(http::get).toList();  // avoid`,
    },
  ],
  misconceptions: [
    { wrong: 'Each stage processes the whole list before the next stage starts.', right: 'Elements go through the pipeline one at a time: filter then map for element 1, then for element 2, and so on. Only stateful operations like sorted() collect everything before passing it on.' },
    { wrong: 'peek() is a good way to debug or to trigger side effects.', right: 'peek only runs if a terminal operation pulls elements, and may not run at all: since Java 9, count() on a sized source can skip the pipeline entirely. Use it only for debugging, never for logic.' },
    { wrong: 'A stream can be reused if you keep a reference to it.', right: 'Streams are single-use. A second terminal operation throws IllegalStateException. Create a new stream from the source, or keep a Supplier<Stream<T>>.' },
    { wrong: 'parallel() always makes it faster.', right: 'It adds splitting and merging costs and uses the shared common ForkJoinPool. It helps only for large, CPU-heavy work on easily split sources such as arrays or ranges. Small lists, LinkedList, Stream.iterate, blocking I/O and order-sensitive operations often make it slower.' },
    { wrong: 'stream().toList() and collect(Collectors.toList()) are the same.', right: 'Stream.toList() (Java 16+) returns an unmodifiable list. Collectors.toList() makes no promise about mutability; in practice it returns an ArrayList, and code that later adds to it breaks if you switch to toList().' },
  ],
  followUps: [
    { q: 'How does a parallel stream decide how to split the work?', a: 'The source\'s Spliterator splits itself in halves recursively (trySplit), and the chunks run as ForkJoin tasks on ForkJoinPool.commonPool(), which has (CPU cores − 1) worker threads by default plus the calling thread. Array-backed sources split evenly and cheaply. Linked structures and iterate() split badly.' },
    { q: 'Why must the function passed to reduce be associative?', a: 'In a parallel stream, each chunk is reduced separately and the partial results are combined. That only gives the same answer as the sequential version if (a op b) op c equals a op (b op c), and if the identity really is neutral. Subtraction, or an identity of 1 for a sum, gives wrong parallel results.' },
    { q: 'When would you still use a plain for loop?', a: 'When you need checked exceptions, early return or break with complex conditions, indexes, or several mutable results at once. Also in very hot code where the JIT does not remove the stream overhead. Readability is the main test: a stream should read like a description of the result.' },
    { q: 'What are stream gatherers?', a: 'Gatherers (JEP 485, final in Java 24) let you write custom intermediate operations with Stream.gather(...), the way collectors let you write custom terminal ones. The JDK ships some in Gatherers: windowFixed, windowSliding, fold, scan and mapConcurrent.' },
    { q: 'What does findAny give you that findFirst does not?', a: 'In a parallel stream, findAny can return whichever matching element any worker finds first, so it does less coordination. findFirst must respect encounter order. On a sequential stream both usually return the first match.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `Stream.of("a", "bb", "ccc", "dd")
    .filter(s -> {
      System.out.println("f " + s);
      return s.length() > 1;
    })
    .map(s -> {
      System.out.println("m " + s);
      return s.toUpperCase();
    })
    .findFirst()
    .ifPresent(System.out::println);`,
      options: ['f a\nf bb\nf ccc\nf dd\nm bb\nm ccc\nm dd\nBB', 'f a\nf bb\nm bb\nBB', 'f a\nm a\nf bb\nm bb\nBB', 'f bb\nm bb\nBB'],
      answer: 1,
      explain: 'Elements flow one at a time. "a" is filtered out, "bb" passes and is mapped, and findFirst stops the pipeline, so "ccc" and "dd" are never read.',
    },
    {
      q: 'What is printed?',
      code: `Stream.of(1, 2, 3)
    .peek(System.out::println)
    .map(x -> x * 2);
System.out.println("done");`,
      options: ['done', '1\n2\n3\ndone', '2\n4\n6\ndone', 'Compile error: unused stream'],
      answer: 0,
      explain: 'There is no terminal operation, so the pipeline never runs and peek never prints.',
    },
    {
      q: 'What is printed?',
      code: `Stream.of(3, 1, 2)
    .peek(x -> System.out.println("p " + x))
    .sorted()
    .forEach(x -> System.out.println("f " + x));`,
      options: ['p 3\nf 3\np 1\nf 1\np 2\nf 2', 'p 1\nf 1\np 2\nf 2\np 3\nf 3', 'p 3\np 1\np 2\nf 1\nf 2\nf 3', 'f 1\nf 2\nf 3\np 3\np 1\np 2'],
      answer: 2,
      explain: 'sorted() is stateful: it must receive every element (so all the peeks run first, in source order) before it can emit the smallest one.',
    },
    {
      q: 'Java 25. What is printed?',
      code: `long n = List.of(1, 2, 3).stream()
    .peek(System.out::println)
    .count();
System.out.println(n);`,
      options: ['1\n2\n3\n3', '3\n1\n2\n3', '3', '0'],
      answer: 2,
      explain: 'Since Java 9, count() may compute the size straight from a sized source without running the pipeline, so peek does not run. This is why peek must never carry real logic.',
    },
  ],
  quiz: [
    {
      q: 'Which of these is a terminal operation?',
      options: ['map', 'reduce', 'filter', 'sorted'],
      answer: 1,
      explain: 'reduce produces a result and triggers the pipeline. The others are intermediate.',
    },
    {
      q: 'Which thread pool does a parallel stream use by default?',
      options: ['A new thread per element', 'The Spring task executor', 'ForkJoinPool.commonPool(), shared by the whole JVM', 'A virtual thread per chunk'],
      answer: 2,
      explain: 'All parallel streams share the common pool, which is why blocking I/O inside them hurts everyone.',
    },
    {
      q: 'Which source splits worst for a parallel stream?',
      options: ['An int[] array', 'IntStream.range(0, n)', 'An ArrayList', 'A LinkedList'],
      answer: 3,
      explain: 'A linked list must be walked to find its middle, so splitting is slow and uneven. Arrays and ranges split in constant time.',
    },
    {
      q: 'What does stream.toList() (Java 16+) return?',
      options: ['An unmodifiable List', 'A mutable ArrayList', 'A LinkedList', 'A List view backed by the stream'],
      answer: 0,
      explain: 'Calling add on it throws UnsupportedOperationException. Use collect(Collectors.toCollection(ArrayList::new)) if you need a mutable list.',
    },
    {
      q: 'Why is reduce(0, (a, b) -> a - b) a bug in a parallel stream?',
      options: ['Subtraction overflows', 'Subtraction is not associative, so combining partial results gives a different answer', 'reduce cannot be used with parallel streams', '0 is not a valid identity for integers'],
      answer: 1,
      explain: 'Parallel reduction combines chunk results in an unspecified grouping, which only works for associative operations with a true identity.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
