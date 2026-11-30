// Concurrency: locks. The demo follows threads racing on shared state and shows how synchronized,
// ReentrantLock, tryLock and read-write locks fix or break it: lost updates, locking on the wrong
// object, unlock outside finally, and the read-to-write upgrade deadlock.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SHARED = { id: 'shared', lane: 'side', label: 'Shared state', sub: 'one heap, many threads' };

const SCENARIOS = [
  {
    id: 'race', label: 'Lost updates',
    intro: 'Two threads each run count++ one million times on a shared int field with no locking.',
    nodes: [
      { id: 'read', label: 'T1 reads 41', sub: 'T2 reads 41' },
      { id: 'add', label: 'both add 1', sub: '42 and 42' },
      { id: 'write', label: 'both write 42', sub: 'one increment lost' },
      { id: 'total', label: 'total about 1.6 million', sub: 'expected 2 million' },
      SHARED,
    ],
    steps: [
      { node: 'read', text: 'count++ is three steps: read the value, add one, write it back. Both threads can read the same value.', kind: 'warn' },
      { node: 'add', text: 'Each adds one to its own copy.' },
      { node: 'write', text: 'Both write 42. Two increments happened, but the field only went up by one.', kind: 'bad' },
      { node: 'total', text: 'Over two million increments, hundreds of thousands are lost. The exact number changes on every run.', kind: 'bad' },
      { node: 'shared', text: 'Any read-modify-write on shared state needs to be atomic: a lock, or an atomic class such as AtomicInteger or LongAdder.', kind: 'tx' },
    ],
    outcome: { text: 'Total below 2,000,000', ok: false, facts: [['count++', 'read, add, write: not atomic'], ['Fix', 'synchronized, a Lock, or AtomicInteger']] },
    code: `static int count = 0;

Runnable r = () -> { for (int i = 0; i < 1_000_000; i++) count++; };
Thread t1 = new Thread(r), t2 = new Thread(r);
t1.start(); t2.start(); t1.join(); t2.join();
System.out.println(count);    // e.g. 1601186, different each run`,
  },
  {
    id: 'sync', label: 'synchronized',
    intro: 'Same two threads, but the increment now happens in a synchronized block on a shared lock object.',
    nodes: [
      { id: 'enter', label: 'T1 enters', sub: 'holds the monitor' },
      { id: 'wait', label: 'T2 waits', sub: 'BLOCKED' },
      { id: 'exit', label: 'T1 exits', sub: 'write visible to T2' },
      { id: 'total', label: 'exactly 2,000,000' },
      SHARED,
    ],
    steps: [
      { node: 'enter', text: 'Only one thread at a time can hold the monitor of the lock object.' },
      { node: 'wait', text: 'The other thread waits until it is released, so the read-add-write cannot interleave.', kind: 'warn' },
      { node: 'exit', text: 'Leaving the block releases the monitor and makes T1\'s writes visible to the next thread that enters.', kind: 'ok' },
      { node: 'total', text: 'No updates are lost.', kind: 'ok' },
      { node: 'shared', text: 'A lock gives two things: mutual exclusion and visibility. Both threads must use the same lock object.', kind: 'tx' },
    ],
    outcome: { text: 'Exactly 2,000,000', ok: true, facts: [['Gives', 'mutual exclusion + visibility'], ['For a counter', 'AtomicInteger or LongAdder is simpler']] },
    code: `private static final Object LOCK = new Object();

synchronized (LOCK) { count++; }

// or, for a plain counter
private static final AtomicInteger count = new AtomicInteger();
count.incrementAndGet();`,
  },
  {
    id: 'wronglock', label: 'Locking the wrong object',
    intro: 'A static nextId field is incremented in a synchronized instance method. Two request threads each have their own IdGenerator instance.',
    nodes: [
      { id: 'a', label: 'thread A', sub: 'locks instance 1' },
      { id: 'b', label: 'thread B', sub: 'locks instance 2' },
      { id: 'both', label: 'both inside', sub: 'same static field' },
      { id: 'dup', label: 'duplicate ids', sub: 'same value twice' },
      SHARED,
    ],
    steps: [
      { node: 'a', text: 'A synchronized instance method locks this, the object it is called on.' },
      { node: 'b', text: 'Thread B calls it on a different instance, so it locks a different monitor and does not wait.', kind: 'warn' },
      { node: 'both', text: 'Both threads are inside the method at once, updating the same static field.', kind: 'bad' },
      { node: 'dup', text: 'Two orders get the same id.', kind: 'bad' },
      { node: 'shared', text: 'The lock must guard the data, not the method. Static data needs a static lock (or a synchronized static method).', kind: 'tx' },
    ],
    outcome: { text: 'Two threads inside at once', ok: false, facts: [['synchronized method', 'locks this'], ['static synchronized', 'locks the Class object']] },
    code: `class IdGenerator {
    private static long nextId = 1;

    synchronized long next() {        // locks this instance only
        return nextId++;              // shared by all instances
    }
}

// fix
private static final AtomicLong nextId = new AtomicLong(1);
long next() { return nextId.getAndIncrement(); }`,
  },
  {
    id: 'finally', label: 'unlock() not in finally',
    intro: 'A method takes a ReentrantLock, updates a cache, and calls unlock() at the end. One update throws an exception.',
    nodes: [
      { id: 'lock', label: 'lock.lock()', sub: 'T1 owns it' },
      { id: 'boom', label: 'exception', sub: 'unlock() skipped' },
      { id: 'held', label: 'lock still held', sub: 'by a thread that moved on' },
      { id: 'stuck', label: 'all others wait', sub: 'forever' },
      SHARED,
    ],
    steps: [
      { node: 'lock', text: 'T1 acquires the lock.' },
      { node: 'boom', text: 'An exception is thrown before the unlock() line. Unlike synchronized, a Lock is not released automatically.', kind: 'bad' },
      { node: 'held', text: 'The thread returns to its pool and serves other requests, still owning the lock.', kind: 'bad' },
      { node: 'stuck', text: 'Every other thread that calls lock() waits forever. The feature hangs until the service restarts.', kind: 'bad' },
      { node: 'shared', text: 'Always lock() right before try and unlock() in finally.', kind: 'tx' },
    ],
    outcome: { text: 'Lock never released', ok: false, facts: [['synchronized', 'released even on exceptions'], ['Lock', 'must unlock in finally']] },
    code: `lock.lock();
try {
    cache.refresh(key);
} finally {
    lock.unlock();
}`,
  },
  {
    id: 'trylock', label: 'tryLock with a timeout',
    intro: 'A report job needs a lock that a slow export sometimes holds for minutes. Requests should not hang behind it.',
    nodes: [
      { id: 'try', label: 'tryLock(1, SECONDS)', sub: 'held by export' },
      { id: 'wait', label: 'waits up to 1 s', sub: 'interruptible' },
      { id: 'false', label: 'returns false', sub: 'lock not acquired' },
      { id: 'answer', label: '"busy, try later"', sub: 'thread free again' },
      SHARED,
    ],
    steps: [
      { node: 'try', text: 'tryLock with a timeout asks for the lock but is ready to give up.' },
      { node: 'wait', text: 'It waits at most 1 second, and can be interrupted while waiting.' },
      { node: 'false', text: 'The export still holds the lock, so tryLock returns false.', kind: 'warn' },
      { node: 'answer', text: 'The caller answers at once instead of tying up a thread for minutes.', kind: 'ok' },
      { node: 'shared', text: 'ReentrantLock adds what synchronized lacks: timeouts, interruptible waits, fairness, several conditions.', kind: 'tx' },
    ],
    outcome: { text: 'Gives up after 1 s instead of hanging', ok: true, facts: [['tryLock()', 'returns true or false'], ['lockInterruptibly()', 'waits but can be interrupted']] },
    code: `if (lock.tryLock(1, TimeUnit.SECONDS)) {
    try {
        return buildReport();
    } finally {
        lock.unlock();
    }
}
throw new BusyException("report running, try again later");`,
  },
  {
    id: 'upgrade', label: 'Read lock to write lock',
    intro: 'A cache uses a ReentrantReadWriteLock. On a miss, the code holding the read lock tries to take the write lock to fill the entry.',
    nodes: [
      { id: 'read', label: 'readLock().lock()', sub: 'entry missing' },
      { id: 'write', label: 'writeLock().lock()', sub: 'needs no readers' },
      { id: 'self', label: 'waits for itself', sub: 'its own read lock' },
      { id: 'fix', label: 'release, then write', sub: 're-check inside' },
      SHARED,
    ],
    steps: [
      { node: 'read', text: 'Many threads can hold the read lock together. This one finds the entry missing.' },
      { node: 'write', text: 'The write lock is granted only when no thread holds the read lock.', kind: 'warn' },
      { node: 'self', text: 'This thread still holds a read lock, so it waits for itself. ReentrantReadWriteLock does not allow upgrading.', kind: 'bad' },
      { node: 'fix', text: 'Release the read lock first, take the write lock, and check again, since another thread may have filled the entry in between.', kind: 'ok' },
      { node: 'shared', text: 'Downgrading (write → read) is allowed. Upgrading is not. StampedLock can try a conversion.', kind: 'tx' },
    ],
    outcome: { text: 'Thread waits for itself forever', ok: false, facts: [['Upgrade', 'not supported'], ['Downgrade', 'allowed']] },
    code: `rw.readLock().lock();
try {
    V v = map.get(k);
    if (v != null) return v;
} finally {
    rw.readLock().unlock();          // release before writing
}
rw.writeLock().lock();
try {
    return map.computeIfAbsent(k, this::load);   // re-check under the write lock
} finally {
    rw.writeLock().unlock();
}`,
  },
];

export const lesson = {
  prefix: 'lk',
  description: 'Java locks explained: race conditions and lost updates, synchronized and intrinsic locks, ReentrantLock with tryLock, lockInterruptibly and fairness, unlock in finally, ReadWriteLock and why upgrades deadlock, StampedLock, and atomics.',
  versions: ['Java 25'],
  basics: {
    what: [
      'When several threads read and write the same data, their steps can interleave in ways that lose updates or expose half-finished changes. Locks make a block of code run by one thread at a time and make its writes visible to the next thread that takes the lock.',
      'Java has the built-in synchronized keyword and, in java.util.concurrent.locks, explicit locks such as ReentrantLock, ReentrantReadWriteLock and StampedLock, plus lock-free atomic classes.',
    ],
    how: [
      'synchronized locks an object\'s monitor: this for an instance method, the Class object for a static one, or any object you name. It is released automatically, even on exceptions.',
      'ReentrantLock does the same job explicitly and adds tryLock with a timeout, lockInterruptibly, optional fairness and several Condition objects. It must be released in a finally block.',
      'Both are reentrant: a thread that holds the lock can take it again without blocking itself.',
      'A ReadWriteLock lets many readers in at once but writers alone. It cannot upgrade a read lock to a write lock. StampedLock adds optimistic reads but is not reentrant.',
      'For single variables, atomic classes such as AtomicInteger, AtomicReference and LongAdder are simpler and usually faster than a lock.',
    ],
    terms: [
      ['Race condition', 'The result depends on how threads happen to interleave.'],
      ['Critical section', 'Code that must not be run by two threads at once.'],
      ['Monitor', 'The lock every Java object has, used by synchronized.'],
      ['Reentrant', 'The owning thread can acquire the lock again.'],
      ['Fair lock', 'Grants the lock in arrival order; slower, avoids starvation.'],
      ['Check-then-act', 'Checking a condition, then acting on it, as two separate steps that another thread can get between.'],
      ['CAS', 'Compare-and-set: the hardware instruction behind atomic classes.'],
    ],
    example: {
      title: 'Smallest example',
      code: `class Account {
    private final ReentrantLock lock = new ReentrantLock();
    private long balance;

    boolean withdraw(long amount) throws InterruptedException {
        if (!lock.tryLock(500, TimeUnit.MILLISECONDS)) return false;
        try {
            if (balance < amount) return false;   // check and act under one lock
            balance -= amount;
            return true;
        } finally {
            lock.unlock();
        }
    }
}`,
    },
    readMore: [
      { title: 'ReentrantLock', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html', note: 'Java 25 API: tryLock, fairness, the lock-try-finally idiom' },
      { title: 'ReentrantReadWriteLock', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/locks/ReentrantReadWriteLock.html', note: 'Java 25 API: reentrancy, downgrading, no upgrading' },
      { title: 'StampedLock', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/locks/StampedLock.html', note: 'Java 25 API: optimistic reads' },
      { title: 'Threads and locks (JLS 17)', url: 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-17.html', note: 'Java Language Specification: monitors and the memory model' },
    ],
  },
  sayIt: 'A race happens when threads interleave a read-modify-write, like count++, or a check-then-act, and updates get lost. A lock makes that sequence run by one thread at a time and publishes its writes to the next thread that takes the same lock. synchronized is simple and is released automatically; ReentrantLock adds tryLock with timeouts, interruptible waits, fairness and conditions, but must be unlocked in finally. The lock has to guard the data, so every access uses the same lock object. Read-write locks help when reads dominate, but you cannot upgrade a read lock to a write lock. For single counters or references I use atomics instead of locks.',
  demoTitle: 'Follow the threads',
  demoIntro: 'Pick a scenario and step through two threads meeting on shared data, with and without the right lock.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Lock scenarios'),
  code: [
    {
      label: 'Check-then-act',
      note: 'The check and the action must be one atomic step.',
      bad: { title: 'Two separate calls', code: `if (!map.containsKey(key)) {        // another thread can insert here
    map.put(key, load(key));
}` },
      good: { title: 'One atomic call', code: `map.computeIfAbsent(key, this::load);     // ConcurrentHashMap: atomic per key` },
    },
    {
      label: 'Lock idiom',
      note: 'lock() just before try, unlock() in finally.',
      bad: { title: 'Unlock can be skipped', code: `lock.lock();
update();          // throws: lock is never released
lock.unlock();` },
      good: { title: 'Always released', code: `lock.lock();
try {
    update();
} finally {
    lock.unlock();
}` },
    },
    {
      label: 'Choosing',
      lang: 'text',
      code: `One variable, simple update     AtomicInteger / AtomicLong / AtomicReference
High-contention counter         LongAdder
Short critical section          synchronized
Need timeout / interrupt        ReentrantLock.tryLock / lockInterruptibly
Many readers, few writers       ReentrantReadWriteLock (no upgrade)
Read-mostly, very hot path      StampedLock optimistic read (not reentrant)
Per-key updates in a map        ConcurrentHashMap.compute / merge`,
    },
  ],
  misconceptions: [
    { wrong: 'count++ on a volatile field is thread safe.', right: 'volatile makes each read and write visible, but read-add-write is still three steps. Use an atomic class or a lock.' },
    { wrong: 'Putting synchronized on the method protects the data.', right: 'Only if every access to that data uses the same lock. Instance methods lock this; different instances do not exclude each other.' },
    { wrong: 'ReentrantLock is always faster than synchronized.', right: 'Modern JVMs make synchronized cheap. Choose ReentrantLock for its features, not for speed.' },
    { wrong: 'A read lock can be upgraded to a write lock.', right: 'ReentrantReadWriteLock does not support it; trying blocks forever. Release the read lock first.' },
    { wrong: 'Using a thread-safe collection makes my code thread safe.', right: 'Each call is safe, but sequences of calls, such as containsKey then put, are not atomic.' },
  ],
  followUps: [
    { q: 'What does a lock guarantee besides mutual exclusion?', a: 'Visibility. Unlocking a lock happens-before every later locking of the same lock, so writes made inside are seen by the next thread that acquires it.' },
    { q: 'When would you use a fair lock?', a: 'When starvation is a real problem, for example a writer that never gets in. Fairness lowers throughput, so it is not the default.' },
    { q: 'What is a Condition?', a: 'A wait set attached to a Lock, like wait and notify for a monitor, but a lock can have several, such as notFull and notEmpty in a bounded buffer.' },
    { q: 'How do you lock across several JVMs?', a: 'Java locks only work inside one JVM. Across instances you use the database (row locks, optimistic versions, advisory locks) or a coordination service, and keep fencing in mind when a lock holder pauses.' },
    { q: 'Do locks work with virtual threads?', a: 'Yes. java.util.concurrent locks have always let a waiting virtual thread unmount. Since JDK 24, synchronized no longer pins a virtual thread to its carrier in most cases either.' },
  ],
  review: [
    {
      title: 'Overselling the last items',
      brief: 'During a flash sale, 23 orders were accepted for an item with 10 units in stock. The stock count is kept in memory per pod for the sale.',
      evidence: [
        { label: 'StockService.java', code: `private final Map<String, Integer> stock = new ConcurrentHashMap<>();

boolean reserve(String sku, int qty) {
  int left = stock.get(sku);
  if (left >= qty) {
    stock.put(sku, left - qty);
    return true;
  }
  return false;
}` },
        { label: 'Log excerpt', lang: 'log', code: `10:00:00.101 [exec-12] reserve sku=TV-55 left=1 -> ok
10:00:00.101 [exec-31] reserve sku=TV-55 left=1 -> ok
10:00:00.102 [exec-07] reserve sku=TV-55 left=1 -> ok` },
      ],
      diagnosis: {
        prompt: 'Why were more units sold than existed?',
        options: [
          { text: 'reserve() is check-then-act: several threads read the same count, all see enough stock, and all write back. ConcurrentHashMap makes each call safe, not the sequence.', points: 50, why: 'Right. Three threads read left=1 at the same millisecond.' },
          { text: 'ConcurrentHashMap is not thread safe.', points: 5, why: 'Each get and put is safe. The race is between the calls.' },
          { text: 'Integer caching causes wrong values.', points: 0, why: 'Values are correct; updates are lost.' },
          { text: 'The pods do not share the map.', points: 20, why: 'True and also a problem across pods, but the log shows the race inside one pod.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Make the reservation one atomic step: stock.compute(sku, ...) that only subtracts when enough is left, and move the authoritative count to the database with a conditional UPDATE for multiple pods.', points: 50, why: 'Best. Atomic per key inside the JVM, and correct across pods.' },
          { text: 'Mark reserve() synchronized.', points: 30, why: 'Fixes it within one pod, but serialises all SKUs and does not help across pods.' },
          { text: 'Use a Hashtable instead.', points: 5, why: 'Still two separate calls.' },
          { text: 'Make the map field volatile.', points: 0, why: 'The reference never changes; volatile does nothing here.' },
        ],
      },
      explain: 'Thread-safe collections make single calls atomic. Combine the check and the update into one atomic operation.',
    },
    {
      title: 'Price updates froze after one bad message',
      brief: 'After a malformed price message, no further price updates were applied, and requests that update prices started timing out. Other endpoints were fine. A restart fixed it.',
      evidence: [
        { label: 'PriceBook.java', code: `private final ReentrantLock lock = new ReentrantLock();

void apply(PriceUpdate u) {
  lock.lock();
  validate(u);              // throws on a malformed message
  prices.put(u.sku(), u.price());
  lock.unlock();
}` },
        { label: 'Thread dump (excerpt)', lang: 'text', code: `"price-consumer-1" WAITING (parking)
  - parking to wait for <0x00000007...> (a ReentrantLock$NonfairSync)
  at PriceBook.apply(PriceBook.java:12)
"http-nio-8080-exec-4" WAITING (parking)  ... same lock
... 38 threads waiting, no thread is inside apply()` },
      ],
      diagnosis: {
        prompt: 'What happened?',
        options: [
          { text: 'validate() threw after lock(), so unlock() never ran. The lock stayed held by a thread that had moved on, and every later caller waits for it forever.', points: 50, why: 'Right. Many waiters and nobody inside apply() is the signature of a leaked lock.' },
          { text: 'A deadlock between two locks.', points: 15, why: 'There is only one lock, and no thread holds it while waiting for another.' },
          { text: 'The price map is too large.', points: 0, why: 'Size does not block threads.' },
          { text: 'The consumer is too slow.', points: 10, why: 'It is not slow; it is waiting.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Validate before taking the lock, and use lock(); try { ... } finally { unlock(); } so the lock is released on every path.', points: 50, why: 'Best. No exception can leave the lock held, and the lock is held for less time.' },
          { text: 'Replace lock() with tryLock(5, SECONDS).', points: 20, why: 'Callers stop waiting forever, but the lock is still leaked and every update fails.' },
          { text: 'Catch the exception in apply() and log it.', points: 25, why: 'Works for this exception, not for the next unexpected one.' },
          { text: 'Restart pods automatically when updates stop.', points: 5, why: 'Treats the symptom.' },
        ],
      },
      explain: 'Explicit locks are not released by the JVM. Unlock in finally, every time.',
    },
    {
      title: 'Cache refresh hangs the service',
      brief: 'The first request after the config cache expires hangs, then every request touching config hangs. No CPU is used.',
      evidence: [
        { label: 'ConfigCache.java', code: `private final ReentrantReadWriteLock rw = new ReentrantReadWriteLock();

Config get(String key) {
  rw.readLock().lock();
  try {
    Config c = map.get(key);
    if (c == null || c.expired()) {
      rw.writeLock().lock();             // refresh
      try { c = load(key); map.put(key, c); }
      finally { rw.writeLock().unlock(); }
    }
    return c;
  } finally {
    rw.readLock().unlock();
  }
}` },
        { label: 'Thread dump (excerpt)', lang: 'text', code: `"exec-2" WAITING (parking)
  at ReentrantReadWriteLock$WriteLock.lock
  at ConfigCache.get(ConfigCache.java:9)
  Locked synchronizers: none   (holds a read lock)
"exec-5" WAITING (parking)  at ReentrantReadWriteLock$WriteLock.lock ...` },
      ],
      diagnosis: {
        prompt: 'Why does it hang?',
        options: [
          { text: 'Threads try to upgrade: they hold the read lock and ask for the write lock, which waits until there are no readers, including themselves. Once two do it, neither can ever proceed.', points: 50, why: 'Right. ReentrantReadWriteLock does not support upgrading.' },
          { text: 'load() is slow.', points: 10, why: 'The threads never get to call load().' },
          { text: 'Too many readers starve the writer.', points: 20, why: 'Related, but the threads are waiting on their own read locks.' },
          { text: 'The map is not thread safe.', points: 5, why: 'Not the cause of a hang with no CPU use.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Release the read lock before taking the write lock, then re-check the entry under the write lock before loading.', points: 50, why: 'Best. No thread ever waits for itself, and only one thread reloads.' },
          { text: 'Use a fair ReentrantReadWriteLock.', points: 5, why: 'Fairness does not allow upgrading.' },
          { text: 'Replace it with a ConcurrentHashMap and compute() to refresh.', points: 40, why: 'Also a good fix: per-key atomic refresh without explicit locks.' },
          { text: 'Use tryLock on the write lock.', points: 20, why: 'Avoids the hang, but refreshes then fail.' },
        ],
      },
      explain: 'Read locks cannot be upgraded. Let go of the read lock, take the write lock, and check again.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
