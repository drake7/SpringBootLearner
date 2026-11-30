// Concurrency: synchronizers from java.util.concurrent. The demo follows threads coordinating with
// CountDownLatch, Semaphore, CyclicBarrier and BlockingQueue, including the classic latch hang.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const JUC = { id: 'juc', lane: 'side', label: 'java.util.concurrent', sub: 'ready-made coordination' };

const SCENARIOS = [
  {
    id: 'latch', label: 'CountDownLatch',
    intro: 'At startup, a service warms three caches in parallel and must not accept traffic until all three are done. It uses a CountDownLatch with a count of 3.',
    nodes: [
      { id: 'start', label: 'latch(3)', sub: '3 warm-up tasks start' },
      { id: 'await', label: 'main: await()', sub: 'waits for zero' },
      { id: 'down', label: 'each task: countDown()', sub: '3 → 2 → 1 → 0' },
      { id: 'go', label: 'count is 0', sub: 'main continues' },
      JUC,
    ],
    steps: [
      { node: 'start', text: 'The latch starts at 3, one for each task.' },
      { node: 'await', text: 'The main thread calls await() and waits until the count reaches zero.' },
      { node: 'down', text: 'Each task calls countDown() when it finishes. The count can only go down.' },
      { node: 'go', text: 'At zero, await() returns and the service reports ready.', kind: 'ok' },
      { node: 'juc', text: 'A latch is single-use: once it reaches zero it stays open. For repeated rounds, use CyclicBarrier or Phaser.', kind: 'tx' },
    ],
    outcome: { text: 'Main continues after all 3 count down', ok: true, facts: [['Count', 'only goes down'], ['Reuse', 'not possible']] },
    code: `CountDownLatch done = new CountDownLatch(3);
for (Cache c : List.of(products, prices, stock)) {
    executor.submit(() -> {
        try { c.warm(); } finally { done.countDown(); }
    });
}
done.await();     // returns once all three have counted down`,
  },
  {
    id: 'hang', label: 'Latch that never opens',
    intro: 'Same warm-up, but countDown() is the last line of each task instead of being in finally. The prices warm-up throws an exception.',
    nodes: [
      { id: 'two', label: '2 tasks count down', sub: 'count 1' },
      { id: 'fail', label: 'prices throws', sub: 'countDown() skipped' },
      { id: 'stuck', label: 'await() blocks', sub: 'count stays 1' },
      { id: 'fix', label: 'finally + timeout', sub: 'fail fast instead' },
      JUC,
    ],
    steps: [
      { node: 'two', text: 'Two tasks finish and count down.' },
      { node: 'fail', text: 'The third throws before reaching countDown(). The exception is captured in its Future, which nobody checks.', kind: 'bad' },
      { node: 'stuck', text: 'The count stays at 1 forever, so the main thread waits forever and the service never becomes ready.', kind: 'bad' },
      { node: 'fix', text: 'Count down in finally, and wait with a timeout: await(30, SECONDS) returns false if it did not open.', kind: 'ok' },
      { node: 'juc', text: 'Every wait in production code should have a timeout, so a bug turns into an error instead of a hang.', kind: 'tx' },
    ],
    outcome: { text: 'await() hangs forever', ok: false, facts: [['Cause', 'countDown not in finally'], ['Fix', 'finally + await with timeout']] },
    code: `if (!done.await(30, TimeUnit.SECONDS)) {
    throw new IllegalStateException("cache warm-up did not finish in 30 s");
}`,
  },
  {
    id: 'semaphore', label: 'Semaphore',
    intro: 'A partner API allows at most 5 concurrent calls per client. 40 request threads want to call it at once. A Semaphore with 5 permits guards the call.',
    nodes: [
      { id: 'many', label: '40 threads', sub: 'want to call' },
      { id: 'acquire', label: 'tryAcquire(2 s)', sub: '5 permits' },
      { id: 'five', label: '5 calls in flight', sub: 'others wait' },
      { id: 'release', label: 'release() in finally', sub: 'next one goes' },
      JUC,
    ],
    steps: [
      { node: 'many', text: 'Many threads arrive at the same moment.' },
      { node: 'acquire', text: 'Each must take a permit before calling. Only 5 permits exist.' },
      { node: 'five', text: 'Five calls run; the rest wait, up to 2 seconds, for a permit.', kind: 'warn' },
      { node: 'release', text: 'Each finished call returns its permit in finally, letting the next thread in.', kind: 'ok' },
      { node: 'juc', text: 'A semaphore limits concurrency, not rate. It is the core of a bulkhead, and works well with virtual threads.', kind: 'tx' },
    ],
    outcome: { text: 'At most 5 calls at once', ok: true, facts: [['Permits', 'not tied to a thread'], ['Always', 'release in finally']] },
    code: `private final Semaphore permits = new Semaphore(5);

Quote quote(Order o) throws InterruptedException {
    if (!permits.tryAcquire(2, TimeUnit.SECONDS)) throw new BusyException();
    try {
        return partner.quote(o);
    } finally {
        permits.release();
    }
}`,
  },
  {
    id: 'barrier', label: 'CyclicBarrier',
    intro: 'A simulation runs in rounds on 4 worker threads. Each round, every worker must finish its part before any starts the next round.',
    nodes: [
      { id: 'work', label: '4 workers, round 1', sub: 'different speeds' },
      { id: 'wait', label: 'await() at the barrier', sub: '3 waiting, 1 working' },
      { id: 'trip', label: '4th arrives', sub: 'barrier action runs' },
      { id: 'next', label: 'all start round 2', sub: 'barrier resets' },
      JUC,
    ],
    steps: [
      { node: 'work', text: 'Each worker handles its slice of round 1.' },
      { node: 'wait', text: 'Fast workers call await() and wait for the rest.' },
      { node: 'trip', text: 'When the last of the 4 arrives, the optional barrier action runs once, for example to merge results.', kind: 'ok' },
      { node: 'next', text: 'All 4 are released together, and the barrier resets for the next round.', kind: 'ok' },
      { node: 'juc', text: 'If one worker fails or times out, the barrier breaks and the others get BrokenBarrierException instead of waiting forever.', kind: 'tx' },
    ],
    outcome: { text: 'All 4 workers start round 2 together', ok: true, facts: [['Reusable', 'yes, resets each round'], ['On failure', 'BrokenBarrierException']] },
    code: `CyclicBarrier barrier = new CyclicBarrier(4, () -> merge(results));

Runnable worker = () -> {
    for (int round = 0; round < 10; round++) {
        computeSlice(round);
        barrier.await();          // wait for the other 3
    }
};`,
  },
  {
    id: 'queue', label: 'Bounded BlockingQueue',
    intro: 'A file reader produces 50,000 lines a second; the database writer can store 5,000. They are connected by an ArrayBlockingQueue with capacity 1,000.',
    nodes: [
      { id: 'produce', label: 'reader: put()', sub: '50,000 lines/s' },
      { id: 'full', label: 'queue full', sub: '1,000 items' },
      { id: 'block', label: 'put() blocks', sub: 'reader slows down' },
      { id: 'steady', label: 'steady flow', sub: '5,000 lines/s, memory flat' },
      JUC,
    ],
    steps: [
      { node: 'produce', text: 'The reader puts lines into the queue much faster than the writer takes them.' },
      { node: 'full', text: 'The queue fills up to its capacity.', kind: 'warn' },
      { node: 'block', text: 'put() waits for space, so the reader is held back to the writer\'s speed. This is backpressure.', kind: 'ok' },
      { node: 'steady', text: 'Memory use stays flat. With an unbounded queue, the backlog would grow until the heap ran out.', kind: 'ok' },
      { node: 'juc', text: 'take() blocks when empty, put() when full; offer and poll with timeouts give up instead.', kind: 'tx' },
    ],
    outcome: { text: 'Producer slowed to consumer speed', ok: true, facts: [['Bounded queue', 'built-in backpressure'], ['Unbounded', 'risk of OutOfMemoryError']] },
    code: `BlockingQueue<String> lines = new ArrayBlockingQueue<>(1_000);

// producer
for (String line : file) lines.put(line);      // waits when full

// consumer
while (true) writer.save(lines.take());         // waits when empty`,
  },
];

export const lesson = {
  prefix: 'su',
  description: 'Java synchronizers explained: CountDownLatch, Semaphore, CyclicBarrier, Phaser, Exchanger and BlockingQueue, with examples of waiting for startup tasks, limiting concurrent calls, running in rounds, backpressure, and why every wait needs a timeout.',
  versions: ['Java 25'],
  basics: {
    what: [
      'Synchronizers are ready-made objects in java.util.concurrent that let threads wait for each other in common patterns, without hand-written wait and notify.',
      'Each one answers a different question: wait until N things are done (CountDownLatch), allow at most N at once (Semaphore), wait until all N arrive, again and again (CyclicBarrier, Phaser), or hand work from producers to consumers (BlockingQueue).',
    ],
    how: [
      'CountDownLatch starts at a count; threads call countDown() and waiters call await() until it reaches zero. It cannot be reset.',
      'Semaphore holds permits; acquire() takes one, release() returns one. Any thread can release, so always release in finally after a successful acquire.',
      'CyclicBarrier lets a fixed number of threads wait for each other at a point, runs an optional action, then resets. Phaser is a flexible version where parties can join and leave.',
      'BlockingQueue implementations such as ArrayBlockingQueue and LinkedBlockingQueue block producers when full and consumers when empty. A bounded queue gives natural backpressure.',
      'All of them have timed versions (await with a timeout, tryAcquire, offer and poll). Use them so a lost signal becomes an error, not a hang.',
    ],
    terms: [
      ['CountDownLatch', 'One-shot gate that opens when a count reaches zero.'],
      ['Semaphore', 'A set of permits limiting how many threads proceed at once.'],
      ['CyclicBarrier', 'A reusable meeting point for a fixed number of threads.'],
      ['Phaser', 'A reusable barrier where the number of parties can change.'],
      ['BlockingQueue', 'A thread-safe queue whose put and take wait when full or empty.'],
      ['Backpressure', 'Slowing producers down to the speed of consumers.'],
    ],
    example: {
      title: 'Smallest example',
      code: `ExecutorService pool = Executors.newFixedThreadPool(3);
CountDownLatch ready = new CountDownLatch(3);

for (String name : List.of("products", "prices", "stock")) {
    pool.submit(() -> {
        try {
            warm(name);
        } finally {
            ready.countDown();
        }
    });
}

if (!ready.await(30, TimeUnit.SECONDS)) {
    throw new IllegalStateException("warm-up timed out");
}`,
    },
    readMore: [
      { title: 'CountDownLatch', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/CountDownLatch.html', note: 'Java 25 API: one-shot gates and memory effects' },
      { title: 'Semaphore', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/Semaphore.html', note: 'Java 25 API: permits, fairness, tryAcquire' },
      { title: 'CyclicBarrier', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/CyclicBarrier.html', note: 'Java 25 API: barrier actions and broken barriers' },
      { title: 'java.util.concurrent', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/package-summary.html', note: 'Java 25 API: overview of synchronizers and queues' },
    ],
  },
  sayIt: 'For coordination I use the java.util.concurrent synchronizers instead of wait and notify. A CountDownLatch waits until N tasks are done and is single-use; a Semaphore limits how many threads can do something at once, which is how I cap calls to a fragile dependency; a CyclicBarrier makes a fixed group wait for each other each round and resets; and a bounded BlockingQueue connects producers and consumers with built-in backpressure. Two rules: release or count down in finally, because a missed signal leaves others waiting forever, and always wait with a timeout so a bug becomes an error instead of a hang.',
  demoTitle: 'Follow the coordination',
  demoIntro: 'Pick a scenario and step through threads waiting for each other with each synchronizer.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Synchronizer scenarios'),
  code: [
    {
      label: 'Signals in finally',
      note: 'A missed countDown or release leaves other threads waiting forever.',
      bad: { title: 'Signal on the happy path only', code: `executor.submit(() -> {
    warm(cache);
    latch.countDown();       // skipped if warm() throws
});` },
      good: { title: 'Signal on every path', code: `executor.submit(() -> {
    try {
        warm(cache);
    } finally {
        latch.countDown();
    }
});` },
    },
    {
      label: 'Queues',
      note: 'Bound the queue so a slow consumer slows the producer instead of filling the heap.',
      bad: { title: 'Unbounded backlog', code: `BlockingQueue<Event> q = new LinkedBlockingQueue<>();   // capacity Integer.MAX_VALUE` },
      good: { title: 'Bounded, with a timeout', code: `BlockingQueue<Event> q = new ArrayBlockingQueue<>(10_000);
if (!q.offer(event, 100, TimeUnit.MILLISECONDS)) {
    dropped.increment();     // or reject upstream
}` },
    },
    {
      label: 'Choosing',
      lang: 'text',
      code: `Wait until N tasks finish, once         CountDownLatch
Allow at most N at the same time        Semaphore
N threads meet every round              CyclicBarrier
Parties join and leave between rounds   Phaser
Hand work from producers to consumers   BlockingQueue (bounded)
Wait for results of N tasks             ExecutorService.invokeAll / CompletableFuture.allOf`,
    },
  ],
  misconceptions: [
    { wrong: 'A CountDownLatch can be reset and reused.', right: 'It is one-shot. Use CyclicBarrier or Phaser for repeated rounds.' },
    { wrong: 'A Semaphore permit belongs to the thread that acquired it.', right: 'Permits are just a count. Any thread can release, which is why releasing without acquiring silently adds permits.' },
    { wrong: 'A Semaphore limits requests per second.', right: 'It limits how many run at the same time. Rate limiting needs a different tool, such as a token bucket.' },
    { wrong: 'LinkedBlockingQueue is bounded.', right: 'Without a capacity argument it is effectively unbounded (Integer.MAX_VALUE).' },
    { wrong: 'await() without a timeout is fine if the code is correct.', right: 'Bugs, exceptions and lost signals happen. A timeout turns a silent hang into a visible error.' },
  ],
  followUps: [
    { q: 'CountDownLatch or CompletableFuture.allOf?', a: 'If the tasks return results or may fail, CompletableFuture.allOf (or invokeAll) is better, because it carries results and exceptions. A latch only counts, so failures must be tracked separately.' },
    { q: 'How do you implement a bulkhead with plain Java?', a: 'A Semaphore with N permits around the call, tryAcquire with a short timeout, and release in finally. It works the same with platform and virtual threads.' },
    { q: 'What is the difference between CyclicBarrier and Phaser?', a: 'A CyclicBarrier has a fixed number of parties. A Phaser lets parties register and deregister between phases, and supports tiering for large numbers of parties.' },
    { q: 'What does a SynchronousQueue do?', a: 'It has no capacity: each put waits for a matching take. Executors.newCachedThreadPool uses it, so every new task either goes straight to an idle thread or creates a new one.' },
    { q: 'What memory guarantees do these give?', a: 'Actions before countDown happen-before await returns; actions before release happen-before a later acquire succeeds; putting into a BlockingQueue happens-before the element is taken.' },
  ],
  quiz: [
    {
      q: 'Which synchronizer limits a call to at most 10 concurrent executions?',
      options: ['CountDownLatch', 'Semaphore', 'CyclicBarrier', 'Exchanger'],
      answer: 1,
      explain: 'A Semaphore with 10 permits lets at most 10 threads proceed at the same time.',
    },
    {
      q: 'A task throws before calling countDown(). What happens to await() with no timeout?',
      options: ['It returns immediately', 'It throws the task\'s exception', 'It counts the failure as done', 'It waits forever'],
      answer: 3,
      explain: 'The count never reaches zero. Count down in finally and wait with a timeout.',
    },
    {
      q: 'Which one resets automatically after all parties arrive?',
      options: ['CyclicBarrier', 'CountDownLatch', 'Semaphore', 'LinkedBlockingQueue'],
      answer: 0,
      explain: 'A CyclicBarrier is reusable: it trips, runs its action, and resets for the next round.',
    },
    {
      q: 'A fast producer and a slow consumer share a queue. Which choice stops memory from growing without limit?',
      options: ['new LinkedBlockingQueue<>()', 'new ConcurrentLinkedQueue<>()', 'new ArrayBlockingQueue<>(1000)', 'new ArrayList<>()'],
      answer: 2,
      explain: 'A bounded blocking queue makes put() wait when full, slowing the producer.',
    },
    {
      q: 'What does semaphore.release() do if the thread never acquired a permit?',
      options: ['Throws IllegalMonitorStateException', 'Adds a permit, raising the limit', 'Nothing', 'Blocks'],
      answer: 1,
      explain: 'Permits are a count with no owner. Releasing without acquiring adds a permit, a common bug.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
