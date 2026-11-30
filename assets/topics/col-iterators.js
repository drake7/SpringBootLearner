// Collections: fail-fast versus fail-safe iterators. The demo follows an iterator while the collection
// changes: removing in a for-each loop, the second-to-last element surprise, Iterator.remove,
// another thread changing a list, snapshot iteration, and weakly consistent iteration.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const MODCOUNT = { id: 'modcount', lane: 'side', label: 'modCount', sub: 'structural change counter' };

const SCENARIOS = [
  {
    id: 'foreach', label: 'Removing in for-each',
    intro: 'for (String s : list) if (s.equals("a")) list.remove(s); runs on an ArrayList [a, b, c].',
    nodes: [
      { id: 'create', label: 'iterator created', sub: 'remembers modCount = 3' },
      { id: 'remove', label: 'list.remove("a")', sub: 'modCount = 4' },
      { id: 'next', label: 'next() compares', sub: '3 ≠ 4' },
      { id: 'cme', label: 'ConcurrentModificationException' },
      MODCOUNT,
    ],
    steps: [
      { node: 'create', text: 'A for-each loop uses an Iterator, which copies the list\'s modCount when created.' },
      { node: 'remove', text: 'Removing through the list itself is a structural change, so the list increments modCount.' },
      { node: 'modcount', text: 'The iterator\'s expected count is now stale.', kind: 'warn' },
      { node: 'next', text: 'On the next call to next(), the iterator compares the two counts.' },
      { node: 'cme', text: 'They differ, so it throws ConcurrentModificationException. Despite the name, one thread is enough.', kind: 'bad' },
    ],
    outcome: { text: 'ConcurrentModificationException', ok: false, facts: [['Cause', 'list changed outside the iterator'], ['Threads involved', 'just one']] },
    code: `List<String> list = new ArrayList<>(List.of("a", "b", "c"));
for (String s : list) {
    if (s.equals("a")) list.remove(s);   // next() then throws
}`,
  },
  {
    id: 'secondlast', label: 'The second-to-last element',
    intro: 'The same loop, but it removes "b", the second-to-last element. No exception is thrown.',
    nodes: [
      { id: 'remove', label: 'remove("b") at cursor 2', sub: 'size becomes 2' },
      { id: 'hasnext', label: 'hasNext(): cursor != size', sub: '2 != 2 is false' },
      { id: 'exit', label: 'loop ends quietly' },
      { id: 'missed', label: '"c" never visited' },
      MODCOUNT,
    ],
    steps: [
      { node: 'remove', text: 'After returning "b", the iterator\'s cursor is 2. The removal shrinks the list to size 2.' },
      { node: 'hasnext', text: 'hasNext only checks cursor against size, not modCount. 2 equals 2, so it returns false.', kind: 'warn' },
      { node: 'modcount', text: 'next() is never called again, so the modCount check never runs.', kind: 'warn' },
      { node: 'exit', text: 'The loop ends with no exception.' },
      { node: 'missed', text: '"c" was never processed. Fail-fast is best effort, not a guarantee, so never rely on the exception.', kind: 'bad' },
    ],
    outcome: { text: 'No exception, element skipped', ok: false, facts: [['Fail-fast', 'best effort only'], ['Result', '[a, c], c not visited']] },
    code: `for (String s : list) {
    if (s.equals("b")) list.remove(s);   // no exception; "c" is skipped
}`,
  },
  {
    id: 'iterremove', label: 'Iterator.remove',
    intro: 'The loop is rewritten with an explicit Iterator and it.remove().',
    nodes: [
      { id: 'next', label: 'it.next()', sub: 'returns "a"' },
      { id: 'remove', label: 'it.remove()', sub: 'updates both counts' },
      { id: 'continue', label: 'iteration continues', sub: 'no exception' },
      { id: 'twice', label: 'remove() twice', sub: 'IllegalStateException' },
      MODCOUNT,
    ],
    steps: [
      { node: 'next', text: 'The iterator returns the current element.' },
      { node: 'remove', text: 'it.remove() removes that element through the iterator.' },
      { node: 'modcount', text: 'The iterator updates its expected modCount to match, and adjusts its cursor.', kind: 'ok' },
      { node: 'continue', text: 'The loop continues correctly over the remaining elements.', kind: 'ok' },
      { node: 'twice', text: 'remove() may be called once per next(). Calling it again, or before next(), throws IllegalStateException.', kind: 'warn' },
    ],
    outcome: { text: 'Safe removal while iterating', ok: true, facts: [['Allowed', 'it.remove() once per next()'], ['Simpler', 'removeIf']] },
    code: `for (Iterator<String> it = list.iterator(); it.hasNext(); ) {
    if (it.next().equals("a")) it.remove();
}

list.removeIf("a"::equals);   // same, shorter`,
  },
  {
    id: 'threads', label: 'Another thread writes',
    intro: 'A singleton keeps an ArrayList of active jobs. A status endpoint iterates it while worker threads add and remove jobs.',
    nodes: [
      { id: 'iterate', label: 'endpoint iterates' },
      { id: 'write', label: 'worker adds a job' },
      { id: 'outcomes', label: 'CME, or worse', sub: 'stale or broken reads' },
      { id: 'fix', label: 'a concurrent collection', sub: 'or a lock and a copy' },
      MODCOUNT,
    ],
    steps: [
      { node: 'iterate', text: 'The status endpoint loops over the list.' },
      { node: 'write', text: 'A worker thread modifies the list at the same time.' },
      { node: 'modcount', text: 'modCount is a plain int, not volatile, so the reader may or may not notice the change.', kind: 'warn' },
      { node: 'outcomes', text: 'Sometimes ConcurrentModificationException, sometimes missing or duplicated entries, sometimes nulls. Fail-fast is not a thread-safety mechanism.', kind: 'bad' },
      { node: 'fix', text: 'Use a concurrent collection, or guard all access with one lock and iterate over a copy taken under that lock.', kind: 'ok' },
    ],
    outcome: { text: 'Unpredictable failures across threads', ok: false, facts: [['Fail-fast', 'a bug detector, not a lock'], ['Fix', 'concurrent collections']] },
    code: `private final Set<Job> active = ConcurrentHashMap.newKeySet();   // weakly consistent iteration`,
  },
  {
    id: 'snapshot', label: 'Snapshot iteration',
    intro: 'The loop for (String s : cow) cow.add("x"); runs on a CopyOnWriteArrayList [a, b].',
    nodes: [
      { id: 'snap', label: 'iterator holds array [a, b]' },
      { id: 'add', label: 'add("x") twice', sub: 'new arrays each time' },
      { id: 'done', label: 'loop runs twice', sub: 'adds not seen' },
      { id: 'result', label: 'list is [a, b, x, x]' },
      MODCOUNT,
    ],
    steps: [
      { node: 'snap', text: 'The iterator keeps a reference to the array as it was when iteration started.' },
      { node: 'add', text: 'Each add creates a new, longer array and swaps it into the list.' },
      { node: 'modcount', text: 'There is no modCount check: the iterator\'s snapshot never changes. This is often called fail-safe.', kind: 'ok' },
      { node: 'done', text: 'The loop sees only a and b, so it runs twice and ends. No infinite loop, no exception.', kind: 'ok' },
      { node: 'result', text: 'The list ends as [a, b, x, x]. The iterator\'s own remove is not supported.', kind: 'tx' },
    ],
    outcome: { text: 'Iterates the snapshot', ok: true, facts: [['Sees', 'the list at iterator creation'], ['it.remove()', 'UnsupportedOperationException']] },
    code: `List<String> cow = new CopyOnWriteArrayList<>(List.of("a", "b"));
for (String s : cow) cow.add("x");
System.out.println(cow);   // [a, b, x, x]`,
  },
  {
    id: 'weak', label: 'Weakly consistent iteration',
    intro: 'A ConcurrentHashMap of sessions is iterated while other threads add and remove sessions.',
    nodes: [
      { id: 'walk', label: 'iterator walks bins' },
      { id: 'change', label: 'concurrent puts and removes' },
      { id: 'maybe', label: 'may or may not see them' },
      { id: 'never', label: 'never throws', sub: 'each element at most once' },
      MODCOUNT,
    ],
    steps: [
      { node: 'walk', text: 'The iterator traverses the live table, bin by bin.' },
      { node: 'change', text: 'Other threads modify the map during the traversal.' },
      { node: 'modcount', text: 'Concurrent collections do not use modCount checks at all.' },
      { node: 'maybe', text: 'Changes in bins not yet visited may appear; changes behind the iterator do not.', kind: 'tx' },
      { node: 'never', text: 'No exception, and no element is returned twice. Results reflect some state during the iteration, not one instant.', kind: 'ok' },
    ],
    outcome: { text: 'Live view, never throws', ok: true, facts: [['Guarantee', 'no CME, no duplicates'], ['Not', 'a point-in-time snapshot']] },
    code: `for (Map.Entry<String, Session> e : sessions.entrySet()) {
    if (e.getValue().expired()) sessions.remove(e.getKey());   // allowed
}`,
  },
];

export const lesson = {
  prefix: 'it',
  description: 'Fail-fast versus fail-safe iterators in Java explained: modCount and ConcurrentModificationException, the second-to-last element case, Iterator.remove and removeIf, why fail-fast is not thread safety, copy-on-write snapshots, and weakly consistent concurrent iterators.',
  versions: ['Java 25'],
  basics: {
    what: [
      'An iterator walks through a collection one element at a time; a for-each loop uses one behind the scenes.',
      'Collections differ in what happens if they change during iteration: some fail fast with an exception, some iterate a snapshot, and some tolerate changes.',
    ],
    how: [
      'Standard collections such as ArrayList and HashMap keep a modCount. Their iterators check it in next() and throw ConcurrentModificationException if the collection was changed by anything but the iterator.',
      'The check is best effort: some changes go unnoticed, so the exception is a bug detector, not a guarantee.',
      'To remove while iterating, use Iterator.remove or, simpler, removeIf.',
      'CopyOnWriteArrayList iterates a snapshot taken when the iterator was created. Concurrent collections such as ConcurrentHashMap have weakly consistent iterators that never throw.',
      'None of the fail-fast behaviour makes a collection safe for multiple threads.',
    ],
    terms: [
      ['Iterator', 'An object with hasNext, next and optional remove.'],
      ['Fail-fast', 'Throws ConcurrentModificationException after detecting a change.'],
      ['modCount', 'A counter of structural changes kept by many collections.'],
      ['Structural change', 'Adding or removing elements, not just setting a value.'],
      ['Fail-safe (snapshot)', 'Iterates a copy, so changes are not seen.'],
      ['Weakly consistent', 'Iterates live data, tolerating concurrent changes.'],
    ],
    example: {
      title: 'Smallest example',
      code: `List<Order> orders = new ArrayList<>(load());

// wrong: may throw ConcurrentModificationException or skip elements
// for (Order o : orders) if (o.cancelled()) orders.remove(o);

orders.removeIf(Order::cancelled);                          // right
orders.replaceAll(o -> o.withStatus(Status.CHECKED));       // in-place update`,
    },
    readMore: [
      { title: 'Iterator', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Iterator.html', note: 'Java 25 API: remove and its rules' },
      { title: 'ArrayList', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html', note: 'Java 25 API: fail-fast iterators are best effort' },
      { title: 'java.util.concurrent', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/package-summary.html', note: 'Java 25 API: weakly consistent iterators' },
    ],
  },
  sayIt: 'Most java.util collections have fail-fast iterators. The collection counts structural changes in modCount; the iterator remembers the value and checks it in next(), throwing ConcurrentModificationException if something other than the iterator changed the collection. That happens even in one thread, for example removing inside a for-each loop. The check is best effort: removing the second-to-last element ends the loop silently and skips the last one, so I never rely on the exception. To remove while iterating I use Iterator.remove or removeIf. Fail-fast is not thread safety; across threads I use concurrent collections. CopyOnWriteArrayList iterates a snapshot and never sees later changes, while ConcurrentHashMap iterators are weakly consistent: they never throw and may or may not reflect concurrent updates.',
  demoTitle: 'Follow the iterator',
  demoIntro: 'Pick a scenario and step through what the iterator checks and what happens when the collection changes.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Iterator scenarios'),
  code: [
    {
      label: 'Changing while looping',
      note: 'Use the collection\'s bulk methods.',
      bad: { title: 'Modify inside for-each', code: `for (String key : map.keySet()) {
    if (expired(key)) map.remove(key);          // ConcurrentModificationException
}` },
      good: { title: 'Bulk operations', code: `map.keySet().removeIf(this::expired);
map.entrySet().removeIf(e -> e.getValue() == 0);
map.replaceAll((k, v) -> v * 2);` },
    },
    {
      label: 'Adding while looping',
      note: 'Collect first, then add.',
      code: `List<Task> followUps = new ArrayList<>();
for (Task t : tasks) {
    if (t.needsReview()) followUps.add(t.reviewTask());
}
tasks.addAll(followUps);

// or with an index-free ListIterator
for (ListIterator<Task> it = tasks.listIterator(); it.hasNext(); ) {
    Task t = it.next();
    if (t.needsReview()) it.add(t.reviewTask());   // inserted after t, not visited
}`,
    },
    {
      label: 'Iterator kinds',
      lang: 'text',
      code: `Fail-fast         ArrayList, HashMap, HashSet, TreeMap ...
                  throws CME (best effort), it.remove() allowed
Snapshot          CopyOnWriteArrayList, CopyOnWriteArraySet
                  iterates a copy, never throws, it.remove() unsupported
Weakly consistent ConcurrentHashMap, ConcurrentLinkedQueue, ConcurrentSkipListMap
                  live, never throws, each element at most once`,
    },
  ],
  misconceptions: [
    { wrong: 'ConcurrentModificationException only happens with multiple threads.', right: 'Most often it is one thread modifying a collection inside its own for-each loop.' },
    { wrong: 'Fail-fast iterators always detect modifications.', right: 'Detection is best effort; removing the second-to-last element, or changes from other threads, can go unnoticed.' },
    { wrong: 'Catching ConcurrentModificationException is a valid fix.', right: 'It signals a bug. Change how the collection is modified instead.' },
    { wrong: 'set(i, value) during iteration throws CME.', right: 'Replacing an element is not a structural change, so it does not change modCount.' },
    { wrong: 'Fail-safe iterators show the latest data.', right: 'Snapshot iterators show the collection as it was when the iterator was created.' },
  ],
  followUps: [
    { q: 'Why is it called ConcurrentModificationException if one thread causes it?', a: '"Concurrent" means the modification happened during the iteration, not necessarily from another thread.' },
    { q: 'Does a stream detect modification of its source?', a: 'Streams over standard collections check modCount at the end of traversal and throw ConcurrentModificationException if the source changed. Never modify the source in a stream pipeline.' },
    { q: 'How does Collections.synchronizedList handle iteration?', a: 'Each method is synchronised, but iteration is not. You must hold the list\'s lock for the whole loop: synchronized (list) { for (...) }.' },
    { q: 'What does ListIterator add over Iterator?', a: 'Moving backwards, getting indexes, and set and add at the current position.' },
    { q: 'What is a Spliterator?', a: 'An iterator that can split itself for parallel processing and report characteristics like SIZED or ORDERED. Streams are built on it.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `List<String> list = new ArrayList<>(List.of("a", "b", "c"));
for (String s : list) {
    if (s.equals("b")) list.remove(s);
}
System.out.println(list);`,
      options: ['ConcurrentModificationException', '[a, b, c]', '[a]', '[a, c]'],
      answer: 3,
      explain: 'After removing the second-to-last element, hasNext() returns false, so next() never runs its check.',
    },
    {
      q: 'What is printed?',
      code: `List<String> cow = new CopyOnWriteArrayList<>(List.of("a", "b"));
for (String s : cow) cow.add("x");
System.out.println(cow);`,
      options: ['[a, b, x, x]', 'It never ends', 'ConcurrentModificationException', '[a, b, x]'],
      answer: 0,
      explain: 'The iterator walks the original two-element snapshot, so "x" is added twice.',
    },
    {
      q: 'What happens?',
      code: `Iterator<String> it = new ArrayList<>(List.of("a")).iterator();
it.remove();`,
      options: ['The list becomes empty', 'IllegalStateException', 'ConcurrentModificationException', 'Nothing'],
      answer: 1,
      explain: 'remove() must follow a call to next().',
    },
  ],
  quiz: [
    {
      q: 'What does a fail-fast iterator compare in next()?',
      options: ['The element\'s hashCode', 'The collection\'s modCount with the value it expected', 'The thread id', 'The size with the capacity'],
      answer: 1,
      explain: 'A mismatch means the collection was structurally changed outside the iterator.',
    },
    {
      q: 'Which is the safest way to remove matching elements from an ArrayList?',
      options: ['for-each with list.remove', 'Index loop from 0 with remove(i)', 'Catch ConcurrentModificationException', 'list.removeIf(predicate)'],
      answer: 3,
      explain: 'removeIf handles everything in one pass.',
    },
    {
      q: 'Is fail-fast iteration a thread-safety mechanism?',
      options: ['No, it is a best-effort bug detector', 'Yes, it locks the list', 'Yes, for reads only', 'Only for HashMap'],
      answer: 0,
      explain: 'Cross-thread changes may go unnoticed and corrupt results.',
    },
    {
      q: 'What does a CopyOnWriteArrayList iterator see after another thread adds an element?',
      options: ['The new element', 'An exception', 'The list as it was when the iterator was created', 'A blocked iterator'],
      answer: 2,
      explain: 'It iterates a snapshot.',
    },
    {
      q: 'Which collection has weakly consistent iterators?',
      options: ['ArrayList', 'ConcurrentHashMap', 'HashSet', 'TreeMap'],
      answer: 1,
      explain: 'java.util.concurrent collections tolerate concurrent modification during iteration.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
