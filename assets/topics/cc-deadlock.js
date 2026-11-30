// Concurrency: deadlocks. The demo follows threads acquiring locks in different orders, and shows how
// to prevent, detect and avoid them: lock ordering, tryLock with back off, thread dumps, holding
// locks during slow calls, and calling unknown code under a lock.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LOCKS = { id: 'locks', lane: 'side', label: 'Locks held', sub: 'who owns what, who waits' };

const SCENARIOS = [
  {
    id: 'classic', label: 'Opposite lock order',
    intro: 'transfer(from, to) locks from, then to. Thread 1 transfers A → B while thread 2 transfers B → A at the same moment.',
    nodes: [
      { id: 't1a', label: 'T1 locks A' },
      { id: 't2b', label: 'T2 locks B' },
      { id: 't1b', label: 'T1 wants B', sub: 'held by T2' },
      { id: 't2a', label: 'T2 wants A', sub: 'held by T1' },
      { id: 'stuck', label: 'deadlock', sub: 'both wait forever' },
      LOCKS,
    ],
    steps: [
      { node: 't1a', text: 'T1 acquires the lock on account A.' },
      { node: 't2b', text: 'At the same time, T2 acquires the lock on account B.' },
      { node: 't1b', text: 'T1 now needs B and waits for T2.', kind: 'warn' },
      { node: 't2a', text: 'T2 needs A and waits for T1.', kind: 'warn' },
      { node: 'stuck', text: 'Each waits for the other. Neither can ever continue, and synchronized waits have no timeout.', kind: 'bad' },
      { node: 'locks', text: 'Deadlock needs four things at once: exclusive locks, holding while waiting, no forced release, and a cycle of waits. Break any one.', kind: 'tx' },
    ],
    outcome: { text: 'Both threads wait forever', ok: false, facts: [['Cause', 'locks taken in opposite orders'], ['Symptom', 'threads BLOCKED, no CPU']] },
    code: `void transfer(Account from, Account to, long amount) {
    synchronized (from) {
        synchronized (to) {          // T1: A then B, T2: B then A
            from.debit(amount);
            to.credit(amount);
        }
    }
}`,
  },
  {
    id: 'ordering', label: 'Global lock order',
    intro: 'Same transfers, but every thread locks the account with the lower id first, whichever direction the money goes.',
    nodes: [
      { id: 'sort', label: 'order by id', sub: 'A (1) before B (2)' },
      { id: 't1', label: 'T1 locks A', sub: 'then B' },
      { id: 't2', label: 'T2 wants A first', sub: 'waits, holds nothing' },
      { id: 'done', label: 'T1 finishes, T2 runs' },
      LOCKS,
    ],
    steps: [
      { node: 'sort', text: 'Both threads compute the same order: lower id first.' },
      { node: 't1', text: 'T1 takes A, then B.' },
      { node: 't2', text: 'T2 also starts with A, so it waits without holding anything T1 needs.', kind: 'ok' },
      { node: 'done', text: 'T1 completes and releases both; T2 then proceeds. No cycle can form.', kind: 'ok' },
      { node: 'locks', text: 'A consistent order for acquiring multiple locks removes the cycle condition.', kind: 'tx' },
    ],
    outcome: { text: 'Transfers complete', ok: true, facts: [['Rule', 'always the same lock order'], ['Key', 'a stable id, not identityHashCode']] },
    code: `void transfer(Account a, Account b, long amount) {
    Account first  = a.id() < b.id() ? a : b;
    Account second = a.id() < b.id() ? b : a;
    synchronized (first) {
        synchronized (second) {
            a.debit(amount);
            b.credit(amount);
        }
    }
}`,
  },
  {
    id: 'trylock', label: 'tryLock and back off',
    intro: 'Accounts use ReentrantLock. Each transfer takes the first lock, then tries the second with a timeout; if that fails it releases everything and retries after a random pause.',
    nodes: [
      { id: 'first', label: 'both take first lock' },
      { id: 'try', label: 'tryLock(second, 50 ms)', sub: 'both fail' },
      { id: 'release', label: 'release, random pause', sub: '10-40 ms' },
      { id: 'retry', label: 'retry', sub: 'one gets both' },
      LOCKS,
    ],
    steps: [
      { node: 'first', text: 'As before, each thread holds one lock and wants the other.' },
      { node: 'try', text: 'tryLock gives up after 50 ms instead of waiting forever.', kind: 'warn' },
      { node: 'release', text: 'Each releases what it holds and sleeps a random time. Without the randomness they could retry in lockstep forever (livelock).' },
      { node: 'retry', text: 'One thread retries first, gets both locks and finishes; then the other.', kind: 'ok' },
      { node: 'locks', text: 'Releasing held locks breaks the hold-and-wait condition. Lock ordering is still simpler when possible.', kind: 'tx' },
    ],
    outcome: { text: 'One backs off, both finish', ok: true, facts: [['Breaks', 'hold and wait'], ['Watch out', 'livelock without random back off']] },
    code: `while (true) {
    from.lock.lock();
    try {
        if (to.lock.tryLock(50, TimeUnit.MILLISECONDS)) {
            try { move(from, to, amount); return; }
            finally { to.lock.unlock(); }
        }
    } finally {
        from.lock.unlock();
    }
    Thread.sleep(ThreadLocalRandom.current().nextLong(10, 40));
}`,
  },
  {
    id: 'detect', label: 'Finding it in production',
    intro: 'Transfers have stopped. CPU is near zero. You take a thread dump with jcmd <pid> Thread.print.',
    nodes: [
      { id: 'symptom', label: 'requests hang', sub: 'CPU idle' },
      { id: 'dump', label: 'jcmd Thread.print', sub: 'or jstack' },
      { id: 'found', label: '"Found one Java-level deadlock"', sub: 'cycle listed' },
      { id: 'fix', label: 'fix lock order', sub: 'restart to recover' },
      LOCKS,
    ],
    steps: [
      { node: 'symptom', text: 'Hung requests with an idle CPU point to waiting, not working.' },
      { node: 'dump', text: 'A thread dump shows every thread\'s state and stack, and which monitors and locks it holds or waits for.' },
      { node: 'found', text: 'The JVM detects cycles among monitors and java.util.concurrent locks and prints them at the end of the dump.', kind: 'ok' },
      { node: 'fix', text: 'A Java deadlock cannot be broken from outside; the process must restart. The code fix is to remove the cycle.', kind: 'warn' },
      { node: 'locks', text: 'ThreadMXBean.findDeadlockedThreads() can check for the same thing from a health indicator.', kind: 'tx' },
    ],
    outcome: { text: 'Deadlock shown in the thread dump', ok: true, facts: [['Tool', 'jcmd <pid> Thread.print'], ['In code', 'ThreadMXBean.findDeadlockedThreads()']] },
    code: `Found one Java-level deadlock:
=============================
"transfer-1":
  waiting to lock monitor 0x... (object 0x...a8, a com.acme.Account),
  which is held by "transfer-2"
"transfer-2":
  waiting to lock monitor 0x... (object 0x...90, a com.acme.Account),
  which is held by "transfer-1"`,
  },
  {
    id: 'slowcall', label: 'Slow call under a lock',
    intro: 'A token cache refreshes its token inside a synchronized method, which calls the auth server. The auth server takes 8 s today. 200 request threads need a token.',
    nodes: [
      { id: 'holder', label: 'T1 refreshing', sub: 'holds the lock 8 s' },
      { id: 'others', label: '199 threads', sub: 'BLOCKED on the lock' },
      { id: 'pool', label: 'Tomcat pool exhausted', sub: 'service unresponsive' },
      { id: 'fix', label: 'call outside the lock', sub: 'swap the result in' },
      LOCKS,
    ],
    steps: [
      { node: 'holder', text: 'One thread takes the lock and makes a remote call while holding it.', kind: 'warn' },
      { node: 'others', text: 'Every other thread that needs a token waits for that lock, even those that would have been happy with the old token.', kind: 'bad' },
      { node: 'pool', text: 'All request threads end up waiting. This is not a deadlock, but for users it looks the same.', kind: 'bad' },
      { node: 'fix', text: 'Do slow work outside the lock and hold it only to swap in the result, or let one thread refresh while others keep using the old token.', kind: 'ok' },
      { node: 'locks', text: 'Keep critical sections short: no I/O, no remote calls, no sleeping while holding a lock.', kind: 'tx' },
    ],
    outcome: { text: 'Every thread waits on one slow call', ok: false, facts: [['Rule', 'no I/O under a lock'], ['Pattern', 'compute outside, publish inside']] },
    code: `private volatile Token token;
private final AtomicBoolean refreshing = new AtomicBoolean();

Token get() {
    Token t = token;
    if (t.expiresSoon() && refreshing.compareAndSet(false, true)) {
        try { token = auth.fetch(); }          // only one thread, no lock held
        finally { refreshing.set(false); }
    }
    return token;
}`,
  },
  {
    id: 'alien', label: 'Calling listeners under a lock',
    intro: 'A PriceBook notifies listeners while holding its lock. One listener updates a Cart, which locks itself and, elsewhere, the Cart reads prices from the PriceBook while holding the cart lock.',
    nodes: [
      { id: 'pb', label: 'T1: PriceBook lock', sub: 'calls listener' },
      { id: 'cart', label: 'T2: Cart lock', sub: 'reads a price' },
      { id: 'cycle', label: 'T1 wants Cart, T2 wants PriceBook' },
      { id: 'fix', label: 'notify after unlocking', sub: 'copy listeners first' },
      LOCKS,
    ],
    steps: [
      { node: 'pb', text: 'T1 updates a price and, still holding the PriceBook lock, calls the listeners, including the cart\'s.' },
      { node: 'cart', text: 'T2 is recalculating a cart: it holds the Cart lock and asks the PriceBook for a price.' },
      { node: 'cycle', text: 'The listener needs the Cart lock, the cart needs the PriceBook lock. A deadlock through code the PriceBook author never saw.', kind: 'bad' },
      { node: 'fix', text: 'Copy the listener list under the lock, release it, then call the listeners.', kind: 'ok' },
      { node: 'locks', text: 'Never call code you do not control (listeners, callbacks, overridable methods) while holding a lock.', kind: 'tx' },
    ],
    outcome: { text: 'Deadlock through a listener', ok: false, facts: [['Cause', 'alien method under a lock'], ['Fix', 'open calls: notify without locks']] },
    code: `void update(String sku, Price p) {
    List<PriceListener> toNotify;
    synchronized (this) {
        prices.put(sku, p);
        toNotify = List.copyOf(listeners);
    }
    toNotify.forEach(l -> l.priceChanged(sku, p));   // no lock held
}`,
  },
];

export const lesson = {
  prefix: 'dl',
  description: 'Java deadlocks explained: the four conditions, opposite lock order, global lock ordering, tryLock with random back off and livelock, finding deadlocks in thread dumps, holding locks during slow calls, and calling listeners under a lock.',
  versions: ['Java 25'],
  basics: {
    what: [
      'A deadlock is when two or more threads each hold a lock the other needs, so all of them wait forever. The process stays up but the affected work never finishes.',
      'Deadlocks are rare and timing-dependent, so they pass tests and appear under production load. Preventing them by design is much easier than debugging them.',
    ],
    how: [
      'Four conditions must hold together: locks are exclusive, a thread holds one lock while waiting for another, locks cannot be taken away, and the waits form a cycle.',
      'The usual prevention is a global lock order: whenever code needs several locks, it takes them in the same order, for example by id.',
      'Alternatively, use tryLock with a timeout: on failure, release everything, wait a random short time, and retry. The randomness avoids livelock.',
      'Keep critical sections small, never do I/O or call unknown code (listeners, callbacks) while holding a lock, and prefer higher-level tools such as concurrent collections and atomics.',
      'To diagnose, take a thread dump (jcmd <pid> Thread.print or jstack). The JVM reports Java-level deadlocks it finds at the end.',
    ],
    terms: [
      ['Deadlock', 'Threads waiting on each other in a cycle, forever.'],
      ['Livelock', 'Threads keep reacting to each other and retrying, but none makes progress.'],
      ['Starvation', 'A thread never gets the resource because others keep taking it.'],
      ['Lock ordering', 'Always acquiring multiple locks in one fixed order.'],
      ['Open call', 'Calling another object\'s method without holding any lock.'],
      ['Thread dump', 'A snapshot of all threads, their states, stacks and locks.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// Deadlock-free transfer: one global order, short critical section
void transfer(Account a, Account b, long amount) {
    Account first  = a.id() < b.id() ? a : b;
    Account second = first == a ? b : a;
    synchronized (first) {
        synchronized (second) {
            a.debit(amount);
            b.credit(amount);
        }
    }
}

// Check at runtime, for example from a health indicator
long[] ids = ManagementFactory.getThreadMXBean().findDeadlockedThreads();`,
    },
    readMore: [
      { title: 'ReentrantLock', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html', note: 'Java 25 API: tryLock with a timeout' },
      { title: 'Thread.State', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Thread.State.html', note: 'Java 25 API: BLOCKED and WAITING in thread dumps' },
      { title: 'Threads and locks (JLS 17)', url: 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-17.html', note: 'Java Language Specification: monitors' },
    ],
  },
  sayIt: 'A deadlock is a cycle of threads each holding a lock the next one needs, and it needs four conditions: exclusive locks, hold and wait, no preemption, and a circular wait. The standard prevention is a global lock order, for example always locking the lower account id first; the alternative is tryLock with a timeout, releasing everything and retrying after a random back off so it does not turn into livelock. I keep critical sections short, never do I/O or call listeners while holding a lock, and prefer concurrent collections and atomics. When it happens anyway, a thread dump from jcmd shows threads BLOCKED with no CPU, and the JVM prints the cycle at the end.',
  demoTitle: 'Follow the locks',
  demoIntro: 'Pick a scenario and step through how threads end up waiting on each other, and how to prevent or find it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Deadlock scenarios'),
  code: [
    {
      label: 'Lock order',
      note: 'Derive the order from the data, not from the direction of the call.',
      bad: { title: 'Order follows the arguments', code: `synchronized (from) {
    synchronized (to) { move(from, to); }
}` },
      good: { title: 'Order by a stable key', code: `var pair = from.id() < to.id() ? List.of(from, to) : List.of(to, from);
synchronized (pair.get(0)) {
    synchronized (pair.get(1)) { move(from, to); }
}` },
    },
    {
      label: 'Critical sections',
      note: 'Hold a lock only for memory operations.',
      bad: { title: 'Remote call under the lock', code: `synchronized Token token() {
    if (expired()) cached = authServer.fetchToken();   // seconds, lock held
    return cached;
}` },
      good: { title: 'Fetch outside, publish inside', code: `Token token() {
    Token t = cached;                     // volatile field
    if (!t.expired()) return t;
    Token fresh = authServer.fetchToken();   // no lock held
    cached = fresh;
    return fresh;
}` },
    },
    {
      label: 'Diagnose',
      lang: 'text',
      code: `Symptom: requests hang, CPU idle, thread count stable

1. jcmd <pid> Thread.print > dump.txt      (take 2-3, a few seconds apart)
2. Search for "Found one Java-level deadlock"
3. Otherwise look for many threads BLOCKED / WAITING on the same lock,
   and what the owning thread is doing (often I/O under the lock)

In code: ThreadMXBean.findDeadlockedThreads()`,
    },
  ],
  misconceptions: [
    { wrong: 'Deadlocks only happen with many locks.', right: 'Two locks taken in opposite orders by two threads are enough.' },
    { wrong: 'The JVM resolves deadlocks automatically.', right: 'It can detect and report them in a thread dump, but the threads stay stuck until the process restarts.' },
    { wrong: 'tryLock removes the problem completely.', right: 'Without random back off, threads can retry in lockstep forever. That is livelock.' },
    { wrong: 'If it is not a deadlock, locks are fine.', right: 'A lock held during a slow call makes every other thread wait. Not a deadlock, but just as bad for users.' },
    { wrong: 'Using identityHashCode gives a safe order.', right: 'Two objects can have the same identity hash. Use a real unique key, with a tie-breaker lock if needed.' },
  ],
  followUps: [
    { q: 'What are the four conditions for deadlock?', a: 'Mutual exclusion, hold and wait, no preemption, and circular wait. Removing any one prevents deadlock; lock ordering removes the circular wait.' },
    { q: 'How is a database deadlock different?', a: 'Databases detect deadlocks between transactions and abort one of them with an error, which the application can retry. Java does not abort threads for you.' },
    { q: 'What is lock striping?', a: 'Splitting one lock into several, each guarding part of the data, so threads touching different parts do not contend. ConcurrentHashMap uses per-bin locking along these lines.' },
    { q: 'Can virtual threads deadlock?', a: 'Yes, exactly like platform threads. They also show in thread dumps, though with many virtual threads you use jcmd Thread.dump_to_file for a full dump.' },
    { q: 'How do you test for deadlocks?', a: 'Stress tests with many threads and randomised timing, plus a check of ThreadMXBean.findDeadlockedThreads(). Code review of lock order is still the most reliable defense.' },
  ],
  review: [
    {
      title: 'Transfers stopped during payroll',
      brief: 'On payroll day, transfers between company and employee accounts stopped completing. CPU dropped to near zero. A restart fixed it until the next batch.',
      evidence: [
        { label: 'TransferService.java', code: `void transfer(Account from, Account to, long cents) {
  synchronized (from) {
    synchronized (to) {
      from.debit(cents); to.credit(cents);
    }
  }
}
// payroll: company → employees; refunds at the same time: employee → company` },
        { label: 'Thread dump', lang: 'text', code: `Found one Java-level deadlock:
"payroll-3": waiting to lock <...a8> (Account 1001), held by "refund-1"
"refund-1": waiting to lock <...90> (Account 7), held by "payroll-3"` },
      ],
      diagnosis: {
        prompt: 'What is the cause?',
        options: [
          { text: 'Locks are taken in argument order. Payroll locks company then employee, refunds lock employee then company, so concurrent transfers in opposite directions form a cycle.', points: 50, why: 'Right. The dump shows exactly that pair.' },
          { text: 'The payroll batch is too large.', points: 10, why: 'Size raises the chance but is not the cause.' },
          { text: 'synchronized is too slow.', points: 5, why: 'Speed is not the issue; the threads never proceed.' },
          { text: 'The database is locked.', points: 15, why: 'The dump shows Java monitors, not database waits.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Acquire both account locks in a fixed order by account id, whatever the direction of the transfer.', points: 50, why: 'Best. A global order makes the cycle impossible.' },
          { text: 'Run refunds at night.', points: 15, why: 'Avoids the overlap until another flow does the same.' },
          { text: 'Replace synchronized with tryLock and give up after 1 s.', points: 30, why: 'No hang, but transfers fail under contention unless retried with back off.' },
          { text: 'Use one global lock for all transfers.', points: 25, why: 'No deadlock, but all transfers become serial.' },
        ],
      },
      explain: 'When code takes more than one lock, it must always take them in the same order.',
    },
    {
      title: 'All requests slow when the auth server is slow',
      brief: 'The identity provider had 10-second latency for 15 minutes. All API requests became slow, even those with a valid cached token, and Tomcat ran out of threads.',
      evidence: [
        { label: 'TokenProvider.java', code: `public synchronized String bearer() {
  if (token == null || token.expiresWithin(Duration.ofMinutes(5))) {
    token = idp.requestToken();       // 10 s during the incident
  }
  return token.value();
}` },
        { label: 'Thread dump (excerpt)', lang: 'text', code: `"exec-17" RUNNABLE   at ...SocketInputStream.read  at TokenProvider.bearer
"exec-1..exec-199" BLOCKED   waiting to lock <...> (a TokenProvider)` },
      ],
      diagnosis: {
        prompt: 'Why were all requests slow?',
        options: [
          { text: 'The remote token request runs inside the synchronized method, so one thread holds the lock for 10 s while every other request, even with a still-valid token, waits for it.', points: 50, why: 'Right. One thread in socket read, 199 BLOCKED on the same lock.' },
          { text: 'A deadlock between request threads.', points: 15, why: 'No cycle: one thread is making progress, slowly.' },
          { text: 'The token expires too often.', points: 10, why: 'Refresh is rare; the problem is who waits during it.' },
          { text: 'Tomcat has too few threads.', points: 10, why: 'More threads would block the same way.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Refresh outside any lock: keep the token in a volatile field, let one thread refresh (guarded by an AtomicBoolean) while others keep using the still-valid token, and add a timeout to the IdP call.', points: 50, why: 'Best. Only one request waits for the IdP, and only when the token is actually expired.' },
          { text: 'Refresh the token on a scheduled task well before expiry.', points: 40, why: 'Also good: requests never refresh. Still needs a timeout and a fallback.' },
          { text: 'Lower the refresh margin to 1 minute.', points: 10, why: 'Refreshes less often; the lock problem stays.' },
          { text: 'Use ReentrantLock instead.', points: 5, why: 'Same lock held during the same slow call.' },
        ],
      },
      explain: 'A lock should only protect memory updates. Remote calls under a lock turn one slow dependency into a stalled service.',
    },
    {
      title: 'Random hangs after adding a price listener',
      brief: 'After the cart team registered a listener for price changes, the service hangs every few days. A thread dump shows a deadlock between PriceBook and Cart.',
      evidence: [
        { label: 'PriceBook.java', code: `public synchronized void update(String sku, Price p) {
  prices.put(sku, p);
  for (PriceListener l : listeners) l.priceChanged(sku, p);   // under the lock
}
public synchronized Price price(String sku) { return prices.get(sku); }` },
        { label: 'Cart.java', code: `public synchronized void priceChanged(String sku, Price p) { recalc(); }
public synchronized void recalc() { total = items.stream()
    .map(i -> priceBook.price(i.sku())) ... }` },
        { label: 'Thread dump', lang: 'text', code: `Found one Java-level deadlock:
"price-feed": waiting to lock Cart, held by "exec-42"
"exec-42":    waiting to lock PriceBook, held by "price-feed"` },
      ],
      diagnosis: {
        prompt: 'What is the cause?',
        options: [
          { text: 'PriceBook calls listeners while holding its lock. The feed thread holds PriceBook and needs Cart; a request thread in recalc() holds Cart and needs PriceBook.', points: 50, why: 'Right. Calling unknown code under a lock created a lock order nobody chose.' },
          { text: 'The listener list is not thread safe.', points: 15, why: 'A separate issue; the hang is a lock cycle.' },
          { text: 'Cart.recalc() is too slow.', points: 10, why: 'Speed is not the cause.' },
          { text: 'Too many listeners.', points: 5, why: 'One listener is enough.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'In update(), change the map and copy the listener list under the lock, then call the listeners after releasing it (open calls).', points: 50, why: 'Best. No lock is held while running foreign code, so no cycle can form through it.' },
          { text: 'Make Cart.priceChanged() not synchronized.', points: 25, why: 'Breaks this cycle, but other listeners can create new ones.' },
          { text: 'Use a ConcurrentHashMap for prices and keep the rest.', points: 20, why: 'Listeners are still called under the lock.' },
          { text: 'Notify listeners asynchronously on a separate thread.', points: 35, why: 'Also removes the cycle, at the cost of ordering and error handling.' },
        ],
      },
      explain: 'Never call code you do not control while holding a lock. Collect what to notify, release, then call.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
