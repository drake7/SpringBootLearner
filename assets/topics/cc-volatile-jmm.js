// Concurrency: volatile and the Java memory model. The demo follows writes and reads across threads
// and shows when a write becomes visible: stale flags, happens-before through volatile, double-checked
// locking, the limits of volatile, and final fields.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const JMM = { id: 'jmm', lane: 'side', label: 'Memory model', sub: 'visibility needs happens-before' };

const SCENARIOS = [
  {
    id: 'flag', label: 'Stop flag without volatile',
    intro: 'A worker loops while a plain boolean field running is true. After one second, main sets running = false.',
    nodes: [
      { id: 'loop', label: 'while (running) n++', sub: 'worker thread' },
      { id: 'jit', label: 'JIT compiles the loop', sub: 'reads running once' },
      { id: 'write', label: 'main: running = false' },
      { id: 'forever', label: 'worker never stops', sub: 'still true for it' },
      JMM,
    ],
    steps: [
      { node: 'loop', text: 'The worker reads running on every turn of a tight loop.' },
      { node: 'jit', text: 'Nothing in the loop synchronizes with other threads, so the JIT may read the field once and keep the value in a register.', kind: 'warn' },
      { node: 'write', text: 'Main writes false. Without a happens-before link, nothing obliges the worker to ever see it.' },
      { node: 'forever', text: 'On a real JDK this loop often runs forever. It works in a debugger, fails in production.', kind: 'bad' },
      { node: 'jmm', text: 'The memory model only promises visibility through happens-before: volatile, locks, thread start and join, and similar.', kind: 'tx' },
    ],
    outcome: { text: 'Worker never sees the stop flag', ok: false, facts: [['Cause', 'no happens-before between the threads'], ['Fix', 'volatile boolean']] },
    code: `static boolean running = true;     // not volatile

Thread w = new Thread(() -> { long n = 0; while (running) n++; });
w.start();
Thread.sleep(1000);
running = false;
w.join(3000);
System.out.println(w.isAlive());   // often true: still spinning`,
  },
  {
    id: 'volatile', label: 'volatile flag',
    intro: 'Same program, with running declared volatile.',
    nodes: [
      { id: 'loop', label: 'while (running)', sub: 'volatile read each time' },
      { id: 'write', label: 'running = false', sub: 'volatile write' },
      { id: 'hb', label: 'happens-before', sub: 'write → later reads' },
      { id: 'stop', label: 'worker stops', sub: 'within microseconds' },
      JMM,
    ],
    steps: [
      { node: 'loop', text: 'Every read of a volatile field must actually read the current value; the JIT cannot cache it.' },
      { node: 'write', text: 'Main\'s write to the volatile field is published to all threads.' },
      { node: 'hb', text: 'A write to a volatile field happens-before every later read of that field.', kind: 'tx' },
      { node: 'stop', text: 'The worker sees false on its next check and leaves the loop.', kind: 'ok' },
      { node: 'jmm', text: 'For a stop signal, interruption is often better still, since it also wakes threads blocked in sleep or wait.', kind: 'tx' },
    ],
    outcome: { text: 'Worker stops', ok: true, facts: [['volatile write', 'happens-before later reads'], ['Cost', 'small: no caching of that field']] },
    code: `static volatile boolean running = true;`,
  },
  {
    id: 'publish', label: 'Publishing data with volatile',
    intro: 'A loader thread fills a plain field config, then sets a volatile flag ready = true. A request thread waits for ready and then reads config.',
    nodes: [
      { id: 'data', label: 'config = load()', sub: 'plain write' },
      { id: 'flag', label: 'ready = true', sub: 'volatile write' },
      { id: 'see', label: 'reader sees ready', sub: 'volatile read' },
      { id: 'cfg', label: 'reader reads config', sub: 'fully loaded' },
      JMM,
    ],
    steps: [
      { node: 'data', text: 'The loader writes config, an ordinary field.' },
      { node: 'flag', text: 'Then it writes the volatile flag. Everything written before a volatile write is published along with it.' },
      { node: 'see', text: 'The reader reads ready and sees true.' },
      { node: 'cfg', text: 'Because the volatile write happens-before that read, the reader is guaranteed to see the config written before it.', kind: 'ok' },
      { node: 'jmm', text: 'Order matters: write the data first, the volatile flag last; read the flag first, the data after.', kind: 'tx' },
    ],
    outcome: { text: 'Reader sees the full config', ok: true, facts: [['Rule', 'writes before a volatile write are visible after the read'], ['Order', 'data, then flag']] },
    code: `Config config;                 // plain
volatile boolean ready;

// loader
config = load();
ready = true;

// reader
if (ready) use(config);        // sees the loaded config`,
  },
  {
    id: 'dcl', label: 'Double-checked locking',
    intro: 'A lazily created singleton uses double-checked locking, but the instance field is not volatile.',
    nodes: [
      { id: 'check', label: 'if (instance == null)', sub: 'no lock' },
      { id: 'create', label: 'T1: instance = new Svc()', sub: 'inside synchronized' },
      { id: 'reorder', label: 'reference visible early', sub: 'fields not yet' },
      { id: 'half', label: 'T2 uses a half-built object', sub: 'fields still default' },
      JMM,
    ],
    steps: [
      { node: 'check', text: 'The first check is done without the lock, to make later calls cheap.' },
      { node: 'create', text: 'T1 takes the lock and creates the object: allocate, run the constructor, store the reference.' },
      { node: 'reorder', text: 'Without volatile, those writes may become visible to other threads in a different order: the reference before the fields.', kind: 'warn' },
      { node: 'half', text: 'T2 skips the lock because instance is not null, and can see fields that are still null or zero.', kind: 'bad' },
      { node: 'jmm', text: 'Make the field volatile, or better use a holder class or let Spring create the singleton.', kind: 'tx' },
    ],
    outcome: { text: 'Another thread may see a half-built object', ok: false, facts: [['Fix', 'volatile instance field'], ['Simpler', 'holder class idiom']] },
    code: `private static volatile Svc instance;      // volatile is required

static Svc get() {
    Svc s = instance;
    if (s == null) {
        synchronized (Svc.class) {
            s = instance;
            if (s == null) instance = s = new Svc();
        }
    }
    return s;
}

// simpler: the JVM initializes classes lazily and safely
static final class Holder { static final Svc INSTANCE = new Svc(); }`,
  },
  {
    id: 'notatomic', label: 'volatile is not atomic',
    intro: 'Two threads each run count++ 100,000 times on a volatile int.',
    nodes: [
      { id: 'read', label: 'both read 500', sub: 'fresh value each' },
      { id: 'write', label: 'both write 501', sub: 'visible at once' },
      { id: 'lost', label: 'one increment lost' },
      { id: 'total', label: 'total about 190,000', sub: 'expected 200,000' },
      JMM,
    ],
    steps: [
      { node: 'read', text: 'volatile makes both threads read the latest value, but they can still read it at the same moment.' },
      { node: 'write', text: 'Both add one and write back 501.', kind: 'warn' },
      { node: 'lost', text: 'Two increments, one result. volatile gave visibility, not atomicity.', kind: 'bad' },
      { node: 'total', text: 'Thousands of updates are lost per run.', kind: 'bad' },
      { node: 'jmm', text: 'Use volatile for flags and single writes. For read-modify-write, use AtomicInteger, LongAdder, or a lock.', kind: 'tx' },
    ],
    outcome: { text: 'volatile count++ still loses updates', ok: false, facts: [['volatile', 'visibility and ordering'], ['Not', 'atomic compound actions']] },
    code: `static volatile int count;          // visible, not atomic
count++;                            // read, add, write

static final AtomicInteger safe = new AtomicInteger();
safe.incrementAndGet();             // one atomic step`,
  },
  {
    id: 'final', label: 'final fields',
    intro: 'An immutable Money object with final fields is created on one thread and passed to another through a plain, non-volatile field.',
    nodes: [
      { id: 'ctor', label: 'new Money(10, "EUR")', sub: 'final fields set' },
      { id: 'freeze', label: 'constructor ends', sub: 'final fields frozen' },
      { id: 'pass', label: 'shared via plain field', sub: 'no lock, no volatile' },
      { id: 'read', label: 'other thread reads', sub: 'sees 10 and EUR' },
      JMM,
    ],
    steps: [
      { node: 'ctor', text: 'The constructor sets the final fields.' },
      { node: 'freeze', text: 'The memory model gives final fields a special guarantee once the constructor has finished, as long as this did not escape during construction.' },
      { node: 'pass', text: 'The reference reaches the other thread without any synchronization.', kind: 'warn' },
      { node: 'read', text: 'The other thread is still guaranteed to see the correct values of the final fields.', kind: 'ok' },
      { node: 'jmm', text: 'This is why immutable objects with final fields are safe to share. Non-final fields get no such promise.', kind: 'tx' },
    ],
    outcome: { text: 'final fields seen fully initialized', ok: true, facts: [['Records', 'all fields are final'], ['Condition', 'this must not escape the constructor']] },
    code: `record Money(long amount, String currency) { }   // final fields

// safe to hand to other threads, even through a plain field`,
  },
];

export const lesson = {
  prefix: 'vm',
  description: 'volatile and the Java memory model explained: visibility, reordering and happens-before, stale stop flags, safe publication with volatile, double-checked locking, why volatile is not atomic, and the final field guarantee.',
  versions: ['Java 25'],
  basics: {
    what: [
      'Threads do not always see each other\'s writes straight away. CPUs keep values in caches and registers, and the compiler and CPU may reorder instructions as long as a single thread cannot tell.',
      'The Java memory model (JLS chapter 17) defines when a write by one thread must be visible to another. The key rule is happens-before: if action A happens-before action B, B sees A\'s effects.',
    ],
    how: [
      'Within one thread, each action happens-before the next. Across threads you need a link: unlocking a lock happens-before later locking it, and a volatile write happens-before later reads of that field.',
      'Starting a thread happens-before anything it does; everything a thread does happens-before another thread returns from join() on it. java.util.concurrent classes document similar guarantees.',
      'volatile makes every read see the latest write and stops the JIT from caching or reordering around it. It does not make compound actions like count++ atomic.',
      'Writes made before a volatile write are visible to a thread that later reads that volatile field. That is how one flag can safely publish other data.',
      'final fields that are set in the constructor are seen correctly by other threads once construction finishes, even without synchronization, provided this does not escape early.',
    ],
    terms: [
      ['Visibility', 'Whether one thread is guaranteed to see another thread\'s write.'],
      ['Reordering', 'The compiler or CPU running instructions in a different order than written.'],
      ['Happens-before', 'The ordering rule that guarantees visibility between two actions.'],
      ['volatile', 'A field whose reads and writes are never cached or reordered away.'],
      ['Data race', 'Two threads access the same field, at least one writes, with no happens-before between them.'],
      ['Safe publication', 'Sharing an object so that other threads see it fully constructed.'],
    ],
    example: {
      title: 'Smallest example',
      code: `class Poller implements Runnable {
    private volatile boolean running = true;   // visible to the worker

    public void run() {
        while (running) {
            pollOnce();
        }
    }

    public void stop() {
        running = false;                       // happens-before the next read
    }
}`,
    },
    readMore: [
      { title: 'Threads and locks (JLS 17)', url: 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-17.html', note: 'Java Language Specification: the memory model, 17.4.5 happens-before order' },
      { title: 'java.util.concurrent', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/package-summary.html', note: 'Java 25 API: memory consistency properties of the concurrency classes' },
    ],
  },
  sayIt: 'The Java memory model says a thread is only guaranteed to see another thread\'s write if there is a happens-before relation between them; otherwise caches, the JIT and the CPU may hide or reorder it. Happens-before comes from unlock then lock of the same lock, a volatile write then a read of it, thread start and join, and the concurrency utilities. volatile gives visibility and ordering for one field, which is right for flags and for publishing data written before the flag, but it does not make count++ atomic, so for that I use atomics or locks. final fields are safely visible after construction, which is why immutable objects are easy to share, and double-checked locking needs a volatile field or a holder class.',
  demoTitle: 'Follow the write',
  demoIntro: 'Pick a scenario and step through when one thread\'s write becomes visible to another, and when it may never be.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Memory model scenarios'),
  code: [
    {
      label: 'Flags',
      note: 'A field read in a loop by one thread and written by another must be volatile.',
      bad: { title: 'Plain field', code: `private boolean stopped;
void stop() { stopped = true; }
void run() { while (!stopped) work(); }   // may never see true` },
      good: { title: 'volatile field', code: `private volatile boolean stopped;
void stop() { stopped = true; }
void run() { while (!stopped) work(); }` },
    },
    {
      label: 'Counters',
      note: 'volatile is for visibility. Use atomics for read-modify-write.',
      bad: { title: 'volatile counter', code: `private volatile long hits;
void hit() { hits++; }          // updates lost under contention` },
      good: { title: 'Atomic counter', code: `private final LongAdder hits = new LongAdder();
void hit() { hits.increment(); }
long total() { return hits.sum(); }` },
    },
    {
      label: 'Happens-before',
      lang: 'text',
      code: `Program order        each action in a thread → the next one in that thread
Monitor lock         unlock(m)          → every later lock(m)
volatile             write(v)           → every later read(v)
Thread start         t.start()          → every action in t
Thread end           every action in t  → t.join() returning in another thread
Executors            submit(task)       → the task's actions
                     task's actions     → future.get() returning
Transitive           A → B and B → C   means A → C`,
    },
  ],
  misconceptions: [
    { wrong: 'volatile makes operations atomic.', right: 'Only single reads and writes. count++ on a volatile field still loses updates.' },
    { wrong: 'If it works on my machine, visibility is fine.', right: 'Visibility bugs depend on the JIT, the CPU and timing. Code without happens-before can break on another machine or after warm-up.' },
    { wrong: 'synchronized only matters for writes.', right: 'Readers must use the same lock too, or they may see stale values.' },
    { wrong: 'Double-checked locking is broken in Java.', right: 'It is correct with a volatile field. Without volatile it can publish a half-built object.' },
    { wrong: 'Immutable objects need synchronization to be shared.', right: 'Objects whose fields are final and set in the constructor are safe to share once constructed.' },
  ],
  followUps: [
    { q: 'What is a data race?', a: 'Two accesses to the same variable from different threads, at least one a write, with no happens-before between them. Programs without data races behave as if executed in some sequential order.' },
    { q: 'When is volatile enough?', a: 'When writes do not depend on the current value (setting a flag or replacing a reference) and the field is not part of an invariant with other fields.' },
    { q: 'What does AtomicInteger use under the hood?', a: 'Compare-and-set instructions: read the value, compute the new one, and write it only if the value has not changed, retrying otherwise. It has the visibility of a volatile field.' },
    { q: 'Why is the holder idiom thread safe?', a: 'Class initialization is done once, under a lock held by the JVM, and finishes before any thread can use the class. So the static field is created lazily and published safely without explicit synchronization.' },
    { q: 'Does Spring need you to worry about this?', a: 'Spring publishes singleton beans safely at startup. But mutable fields inside a singleton that change at runtime are shared by all request threads and need the same care as any shared state.' },
  ],
  predict: [
    {
      q: 'Two threads each run this 100,000 times. What does it print?',
      code: `static volatile int count = 0;

Runnable r = () -> { for (int i = 0; i < 100_000; i++) count++; };
Thread a = new Thread(r), b = new Thread(r);
a.start(); b.start(); a.join(); b.join();
System.out.println(count);`,
      options: ['Always 200000', 'Usually less than 200000', 'More than 200000', 'It does not compile'],
      answer: 1,
      explain: 'volatile makes reads and writes visible but count++ is read, add, write. Concurrent increments overwrite each other.',
    },
    {
      q: 'What does the started thread print?',
      code: `static int x = 0;              // not volatile

x = 42;
Thread t = new Thread(() -> System.out.println(x));
t.start();`,
      options: ['0 or 42, it depends', 'Always 0', 'Always 42', 'An exception'],
      answer: 2,
      explain: 'Thread.start() happens-before every action in the new thread, so the write of 42 is visible.',
    },
    {
      q: 'running is a plain boolean. After main sets it to false, what can happen?',
      code: `static boolean running = true;

new Thread(() -> { while (running) { } System.out.println("done"); }).start();
Thread.sleep(1000);
running = false;`,
      options: ['The loop may never end', '"done" is printed within a second', 'An IllegalStateException', 'The JVM exits immediately'],
      answer: 0,
      explain: 'Without volatile there is no happens-before, and the JIT may read the field only once. The loop can spin forever.',
    },
  ],
  quiz: [
    {
      q: 'What does volatile guarantee?',
      options: ['Atomic read-modify-write', 'Visibility and ordering of reads and writes to that field', 'Mutual exclusion', 'Faster access'],
      answer: 1,
      explain: 'A volatile write happens-before later reads of the field. It does not make compound actions atomic.',
    },
    {
      q: 'Which pair creates a happens-before relation?',
      options: ['Two writes to a plain field', 'Two reads of a volatile field', 'Two threads calling System.out.println', 'Unlocking a lock and a later lock of the same lock'],
      answer: 3,
      explain: 'Unlock happens-before every later lock of the same monitor or Lock.',
    },
    {
      q: 'Double-checked locking for a lazy singleton needs what to be correct?',
      options: ['A volatile instance field', 'A static method', 'A ReentrantLock', 'A final class'],
      answer: 0,
      explain: 'Without volatile, another thread can see the reference before the object\'s fields are visible.',
    },
    {
      q: 'Thread A writes data = 5, then a volatile ready = true. Thread B reads ready == true, then reads data. What does B see?',
      options: ['0 or 5', 'Always 0', 'Always 5', 'It may throw'],
      answer: 2,
      explain: 'Writes before a volatile write are visible to a thread that reads that volatile field and sees the write.',
    },
    {
      q: 'Which is safe to share between threads without synchronization?',
      options: ['A HashMap filled before sharing through a plain field', 'An object whose fields are all final and set in the constructor', 'An ArrayList', 'A plain long counter'],
      answer: 1,
      explain: 'The final field guarantee makes properly constructed immutable objects visible correctly without synchronization.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
