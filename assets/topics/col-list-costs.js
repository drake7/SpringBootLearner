// Collections: ArrayList, LinkedList and friends. The demo follows operations through memory:
// indexed access, inserting at the front, growth, queues and stacks, removing while looping, and
// copy-on-write lists.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const MEMORY = { id: 'memory', lane: 'side', label: 'Memory layout', sub: 'array vs linked nodes' };

const SCENARIOS = [
  {
    id: 'getindex', label: 'Indexed loop over a LinkedList',
    intro: 'A report loops for (int i = 0; i < list.size(); i++) list.get(i) over 100,000 orders held in a LinkedList.',
    nodes: [
      { id: 'get', label: 'get(i)', sub: 'walk from nearest end' },
      { id: 'walk', label: 'up to 50,000 hops', sub: 'per call' },
      { id: 'total', label: 'O(n²) overall', sub: 'billions of hops' },
      { id: 'fix', label: 'ArrayList, or iterate', sub: 'for-each' },
      MEMORY,
    ],
    steps: [
      { node: 'get', text: 'LinkedList has no index. get(i) starts at the head or tail, whichever is closer, and follows links.' },
      { node: 'walk', text: 'In the middle of the list that is about 50,000 pointer hops for one element.', kind: 'warn' },
      { node: 'memory', text: 'Each node is a separate object somewhere on the heap, so every hop is likely a cache miss.', kind: 'warn' },
      { node: 'total', text: 'The loop does this for every index: quadratic time. The report takes minutes.', kind: 'bad' },
      { node: 'fix', text: 'Use ArrayList, where get(i) is one array read, or iterate with for-each, which walks the links once.', kind: 'ok' },
    ],
    outcome: { text: 'Quadratic loop', ok: false, facts: [['LinkedList.get', 'O(n)'], ['ArrayList.get', 'O(1)']] },
    code: `for (Order o : orders) total += o.amount();     // fine for any list
for (int i = 0; i < orders.size(); i++) orders.get(i);   // O(n²) on LinkedList`,
  },
  {
    id: 'front', label: 'Inserting at the front',
    intro: 'A feed keeps the newest 10,000 events first, calling list.add(0, event) on an ArrayList for each new event.',
    nodes: [
      { id: 'add0', label: 'add(0, e)', sub: 'make room at index 0' },
      { id: 'shift', label: 'shift every element', sub: 'System.arraycopy' },
      { id: 'cost', label: 'O(n) per insert' },
      { id: 'deque', label: 'ArrayDeque.addFirst', sub: 'O(1)' },
      MEMORY,
    ],
    steps: [
      { node: 'add0', text: 'An ArrayList stores elements in one array, in order.' },
      { node: 'shift', text: 'Inserting at the front moves every element one slot right. arraycopy is fast, but it is still n moves.', kind: 'warn' },
      { node: 'memory', text: 'The copy is sequential memory, which CPUs handle very well, so modest sizes are fine.' },
      { node: 'cost', text: 'At large sizes and high rates, the shifting dominates.', kind: 'bad' },
      { node: 'deque', text: 'ArrayDeque is a circular array: addFirst and addLast are O(1). LinkedList also is, but uses more memory and is slower to traverse.', kind: 'ok' },
    ],
    outcome: { text: 'Every insert shifts the array', ok: false, facts: [['ArrayList.add(0, e)', 'O(n)'], ['ArrayDeque.addFirst', 'O(1)']] },
    code: `Deque<Event> feed = new ArrayDeque<>();
feed.addFirst(event);
if (feed.size() > 10_000) feed.removeLast();`,
  },
  {
    id: 'growth', label: 'ArrayList growth',
    intro: 'A batch job adds 5 million rows to new ArrayList<>().',
    nodes: [
      { id: 'start', label: 'first add', sub: 'capacity 10' },
      { id: 'full', label: 'array full', sub: 'grow by 50%' },
      { id: 'copies', label: 'about 30 resizes', sub: 'copy each time' },
      { id: 'presize', label: 'new ArrayList<>(5_000_000)' },
      MEMORY,
    ],
    steps: [
      { node: 'start', text: 'An empty ArrayList allocates a 10-slot array on the first add.' },
      { node: 'full', text: 'When it is full, add allocates an array about 1.5 times larger and copies everything over.' },
      { node: 'copies', text: 'Growing to 5 million takes about 30 reallocations, with the old arrays left for the garbage collector.', kind: 'warn' },
      { node: 'memory', text: 'Amortised, add is still O(1), but large copies cause allocation spikes and GC pressure.' },
      { node: 'presize', text: 'When the size is known, pass it to the constructor or call ensureCapacity; trimToSize releases spare room.', kind: 'ok' },
    ],
    outcome: { text: 'Repeated copies while growing', ok: true, facts: [['Growth', 'about 1.5x'], ['Amortised add', 'O(1)']] },
    code: `List<Row> rows = new ArrayList<>(expectedCount);   // no regrowth`,
  },
  {
    id: 'queue', label: 'Stacks and queues',
    intro: 'Old code uses java.util.Stack for an undo stack and LinkedList as a work queue.',
    nodes: [
      { id: 'stack', label: 'Stack', sub: 'synchronised Vector' },
      { id: 'linked', label: 'LinkedList queue', sub: 'node per element' },
      { id: 'deque', label: 'ArrayDeque', sub: 'push, pop, offer, poll' },
      { id: 'concurrent', label: 'shared between threads?', sub: 'BlockingQueue' },
      MEMORY,
    ],
    steps: [
      { node: 'stack', text: 'Stack extends Vector, so every call is synchronised, and it exposes index methods a stack should not have.', kind: 'warn' },
      { node: 'linked', text: 'LinkedList works as a queue, but allocates a node object per element.' },
      { node: 'memory', text: 'ArrayDeque keeps elements in one circular array: less memory, better cache behaviour.', kind: 'ok' },
      { node: 'deque', text: 'Use ArrayDeque for both: push/pop as a stack, offer/poll as a queue. It does not accept null.', kind: 'ok' },
      { node: 'concurrent', text: 'None of these are for producer-consumer work across threads. Use ArrayBlockingQueue or LinkedBlockingQueue there.', kind: 'tx' },
    ],
    outcome: { text: 'ArrayDeque for single-thread stacks and queues', ok: true, facts: [['Avoid', 'Stack, LinkedList as queue'], ['Across threads', 'BlockingQueue']] },
    code: `Deque<Command> undo = new ArrayDeque<>();
undo.push(cmd);
Command last = undo.pop();

Queue<Job> work = new ArrayDeque<>();
work.offer(job);
Job next = work.poll();      // null when empty`,
  },
  {
    id: 'remove', label: 'Removing in a loop',
    intro: 'Code removes cancelled orders with for (int i = 0; i < list.size(); i++) if (cancelled) list.remove(i). Some cancelled orders survive.',
    nodes: [
      { id: 'remove', label: 'remove(i)', sub: 'later elements shift left' },
      { id: 'skip', label: 'i++ skips one', sub: 'neighbour missed' },
      { id: 'slow', label: 'O(n) per removal' },
      { id: 'removeif', label: 'removeIf(Order::cancelled)', sub: 'one pass' },
      MEMORY,
    ],
    steps: [
      { node: 'remove', text: 'Removing index i shifts every later element one place to the left.' },
      { node: 'skip', text: 'The element that moved into position i is never checked, because the loop moves on to i + 1.', kind: 'bad' },
      { node: 'memory', text: 'Each removal also copies the rest of the array, so many removals are O(n²).', kind: 'warn' },
      { node: 'slow', text: 'The code is both wrong and slow.', kind: 'bad' },
      { node: 'removeif', text: 'removeIf checks every element once and compacts the array in a single pass.', kind: 'ok' },
    ],
    outcome: { text: 'Adjacent items skipped', ok: false, facts: [['Bug', 'index shifts after remove'], ['Fix', 'removeIf']] },
    code: `orders.removeIf(Order::cancelled);`,
  },
  {
    id: 'cow', label: 'CopyOnWriteArrayList',
    intro: 'Event listeners are kept in a CopyOnWriteArrayList. Later someone uses the same type to buffer 50,000 incoming metrics per second.',
    nodes: [
      { id: 'read', label: 'iterate listeners', sub: 'no locking, snapshot' },
      { id: 'write', label: 'add(metric)', sub: 'copies the whole array' },
      { id: 'cost', label: 'huge copies per second' },
      { id: 'right', label: 'listeners: yes', sub: 'buffers: queue' },
      MEMORY,
    ],
    steps: [
      { node: 'read', text: 'Iteration works on a snapshot array, so readers never lock and never see ConcurrentModificationException.', kind: 'ok' },
      { node: 'write', text: 'Every write copies the entire array, then swaps the reference.', kind: 'warn' },
      { node: 'memory', text: 'At 50,000 adds per second over a growing list, that is gigabytes of copying.', kind: 'bad' },
      { node: 'cost', text: 'CPU and GC are overwhelmed.', kind: 'bad' },
      { node: 'right', text: 'It fits rarely-changed, often-read lists such as listeners. For buffers use a concurrent queue.', kind: 'tx' },
    ],
    outcome: { text: 'Copy per write overwhelms the JVM', ok: false, facts: [['Good for', 'many reads, rare writes'], ['Write cost', 'O(n) copy']] },
    code: `List<Listener> listeners = new CopyOnWriteArrayList<>();      // right
Queue<Metric> buffer = new ConcurrentLinkedQueue<>();           // for high write rates`,
  },
];

export const lesson = {
  prefix: 'ls',
  description: 'ArrayList versus LinkedList and other Java lists explained: indexed access costs, inserting at the front, ArrayList growth, ArrayDeque for stacks and queues, removing while looping with removeIf, CopyOnWriteArrayList, and sequenced collections.',
  versions: ['Java 25'],
  basics: {
    what: [
      'Java has several list and queue implementations with very different costs. Choosing well matters more for speed than micro-optimising code.',
      'In practice ArrayList is the default list and ArrayDeque the default stack or queue. LinkedList is rarely the best choice.',
    ],
    how: [
      'ArrayList stores elements in one array: get(i) is O(1), add at the end is amortised O(1), inserting or removing in the middle shifts elements, O(n).',
      'LinkedList stores a node object per element with links both ways: get(i) is O(n), and insert or remove is O(1) only when you are already at the position.',
      'ArrayDeque is a circular array with O(1) add and remove at both ends.',
      'CopyOnWriteArrayList copies the array on every write: fast, safe reads, expensive writes.',
      'Since Java 21, lists, deques and some sets implement SequencedCollection with getFirst, getLast and reversed.',
    ],
    terms: [
      ['Amortised O(1)', 'Usually constant, with occasional expensive steps averaged out.'],
      ['Capacity', 'Size of the backing array, not the number of elements.'],
      ['Cache locality', 'Data close together in memory is much faster to read.'],
      ['Deque', 'Double-ended queue: add and remove at both ends.'],
      ['Copy-on-write', 'Writes create a new copy, so readers keep a stable snapshot.'],
      ['SequencedCollection', 'Collections with a defined first and last element.'],
    ],
    example: {
      title: 'Smallest example',
      code: `List<Order> orders = new ArrayList<>(expected);   // default list
orders.add(order);
orders.getFirst();                                 // Java 21+
orders.reversed();                                 // a reversed view

Deque<Task> todo = new ArrayDeque<>();             // stack or queue
todo.offerLast(task);
Task next = todo.pollFirst();`,
    },
    readMore: [
      { title: 'ArrayList', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html', note: 'Java 25 API: capacity and costs' },
      { title: 'ArrayDeque', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html', note: 'Java 25 API: resizable deque' },
      { title: 'CopyOnWriteArrayList', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/CopyOnWriteArrayList.html', note: 'Java 25 API: snapshot iteration' },
      { title: 'JEP 431', url: 'https://openjdk.org/jeps/431', note: 'OpenJDK: sequenced collections' },
    ],
  },
  sayIt: 'ArrayList is my default list: it is one array, so get by index is O(1), appends are amortised O(1) with growth of about 1.5 times, and iteration is very cache friendly; inserting or removing in the middle shifts elements, which is O(n) but a fast memory copy. LinkedList has O(n) indexed access and a node object per element, so an indexed loop over it is quadratic; its O(1) inserts only help when you already hold an iterator at the position. For stacks and queues I use ArrayDeque, not Stack or LinkedList, and BlockingQueue across threads. I remove with removeIf rather than index loops, presize lists when I know the size, and keep CopyOnWriteArrayList for read-mostly lists like listeners, since every write copies the array.',
  demoTitle: 'Follow the operation',
  demoIntro: 'Pick a scenario and step through what each operation costs in memory and time.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'List cost scenarios'),
  code: [
    {
      label: 'Costs',
      lang: 'text',
      code: `                     ArrayList     LinkedList    ArrayDeque
get(i)               O(1)          O(n)          n/a
add at end           O(1)*         O(1)          O(1)*
add at front         O(n)          O(1)          O(1)*
remove in middle     O(n)          O(n) to find  n/a
memory per element   ~4-8 bytes    ~24+ bytes    ~4-8 bytes
iteration            fast          slow (cache)  fast
* amortised`,
    },
    {
      label: 'Removing',
      note: 'Let the collection do it.',
      bad: { title: 'Index loop', code: `for (int i = 0; i < items.size(); i++) {
    if (items.get(i).expired()) items.remove(i);   // skips neighbours
}` },
      good: { title: 'removeIf', code: `items.removeIf(Item::expired);` },
    },
    {
      label: 'Sequenced',
      note: 'Java 21 unified first and last.',
      code: `List<String> list = new ArrayList<>(List.of("a", "b", "c"));
list.getFirst();      // "a"
list.getLast();       // "c"
list.reversed();      // view: [c, b, a]

LinkedHashMap<String, Integer> m = new LinkedHashMap<>();
m.firstEntry();       // also sequenced (SequencedMap)`,
    },
  ],
  misconceptions: [
    { wrong: 'LinkedList is faster for inserts and removes.', right: 'Only at a position you already hold. Finding the position is O(n), and node allocation and cache misses make it slow in practice.' },
    { wrong: 'ArrayList.add is always O(1).', right: 'Amortised O(1); occasionally it copies the whole array to grow.' },
    { wrong: 'Stack is the right class for a stack.', right: 'It is a synchronised legacy Vector. Use ArrayDeque.' },
    { wrong: 'CopyOnWriteArrayList is a general thread-safe list.', right: 'It is for read-mostly data. Each write copies the whole array.' },
    { wrong: 'new ArrayList<>(n) creates a list with n elements.', right: 'It creates an empty list with capacity n. size() is 0.' },
  ],
  followUps: [
    { q: 'When is LinkedList actually the right choice?', a: 'Rarely: when you insert and remove at positions reached through a ListIterator in a long list, and never need indexed access. Even then, measure.' },
    { q: 'What is the RandomAccess interface?', a: 'A marker on lists like ArrayList whose get(i) is fast, so algorithms can choose indexed loops over iterators.' },
    { q: 'How do List.of and Arrays.asList differ?', a: 'List.of is unmodifiable and rejects nulls. Arrays.asList is fixed-size but allows set, and writes through to the array.' },
    { q: 'How do you make a thread-safe list?', a: 'Collections.synchronizedList (lock per call, and lock manually while iterating), CopyOnWriteArrayList for read-mostly data, or a concurrent queue if it is really a queue.' },
    { q: 'What does subList return?', a: 'A view of a range of the original list. Changing the original structurally makes the view fail with ConcurrentModificationException.' },
  ],
  quiz: [
    {
      q: 'What does get(i) cost on a LinkedList of n elements?',
      options: ['O(1)', 'O(n)', 'O(log n)', 'O(n²)'],
      answer: 1,
      explain: 'It walks from the nearer end, up to n/2 links.',
    },
    {
      q: 'Which class is the recommended single-threaded stack in modern Java?',
      options: ['Stack', 'Vector', 'LinkedList', 'ArrayDeque'],
      answer: 3,
      explain: 'ArrayDeque has O(1) push and pop without legacy synchronisation.',
    },
    {
      q: 'What is the safest way to remove all expired items from a list?',
      options: ['list.removeIf(Item::expired)', 'A for loop with remove(i)', 'A for-each loop with list.remove(item)', 'Clearing and rebuilding with indexes'],
      answer: 0,
      explain: 'removeIf is correct and does it in one pass.',
    },
    {
      q: 'When is CopyOnWriteArrayList a good fit?',
      options: ['High-rate producer buffers', 'Large lists edited constantly', 'Rarely changed lists iterated by many threads, such as listeners', 'Sorting large data'],
      answer: 2,
      explain: 'Reads are cheap snapshots; writes copy the whole array.',
    },
    {
      q: 'Roughly how does ArrayList grow when its array is full?',
      options: ['By one slot', 'By about 1.5 times', 'By 10 slots', 'It cannot grow'],
      answer: 1,
      explain: 'The new capacity is about 1.5 times the old one, so adds are amortised O(1).',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
