// JVM: reading heap and thread dumps. The demo follows an engineer diagnosing a live JVM: taking
// thread dumps, a BLOCKED chain, a deadlock, a CPU-burning thread, virtual threads, and reading a heap dump.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const JVM = { id: 'jvm', lane: 'side', label: 'Running JVM', sub: 'payments-api pod' };

const SCENARIOS = [
  {
    id: 'take', label: 'Taking thread dumps properly',
    intro: 'The API has stopped answering but the process is alive. You have a few minutes before someone restarts it.',
    nodes: [
      { id: 'pid', label: 'find the pid', sub: 'jcmd -l' },
      { id: 'd1', label: 'dump 1', sub: 'Thread.print' },
      { id: 'd2', label: 'dumps 2 and 3', sub: '5 s apart' },
      { id: 'compare', label: 'compare', sub: 'same stack = stuck' },
      JVM,
    ],
    steps: [
      { node: 'pid', text: 'jcmd with no arguments lists Java processes in the container.' },
      { node: 'jvm', text: 'A thread dump is cheap: a short pause while every thread\'s stack is printed.' },
      { node: 'd1', text: 'jcmd <pid> Thread.print > dump1.txt captures states, stacks and locks.' },
      { node: 'd2', text: 'Two more a few seconds apart turn a snapshot into a trend.' },
      { node: 'compare', text: 'Threads with the same stack in all three are stuck; threads that change are working. Save the dumps before the restart.', kind: 'ok' },
    ],
    outcome: { text: 'Three dumps show the stuck threads', ok: true, facts: [['Tool', 'jcmd Thread.print'], ['Take', '3 dumps, 5 s apart']] },
    code: `for i in 1 2 3; do jcmd 1 Thread.print -l > /dumps/threads-$i.txt; sleep 5; done`,
  },
  {
    id: 'blocked', label: 'A BLOCKED chain',
    intro: '180 request threads are not making progress. The dumps show most of them in the same place.',
    nodes: [
      { id: 'many', label: '180 threads BLOCKED', sub: 'waiting to lock <0x7a1>' },
      { id: 'holder', label: 'one thread holds <0x7a1>', sub: 'inside synchronized post()' },
      { id: 'io', label: 'holder is in socket read', sub: 'calling the bank API' },
      { id: 'fix', label: 'no I/O under a lock', sub: 'narrow the lock' },
      JVM,
    ],
    steps: [
      { node: 'many', text: 'Search for "waiting to lock": 180 threads wait for the same monitor address.' },
      { node: 'holder', text: 'Search for "locked <0x7a1>": one thread owns it, inside LedgerService.post, a synchronized method.' },
      { node: 'io', text: 'The owner is RUNNABLE in SocketInputStream.read: it is waiting on a slow external call while holding the lock.', kind: 'bad' },
      { node: 'jvm', text: 'Every other request needs that lock, so the whole service stalls behind one slow call.' },
      { node: 'fix', text: 'Do the remote call outside the lock, lock per account rather than globally, and add a timeout.', kind: 'bad' },
    ],
    outcome: { text: 'One lock holder blocks 180 threads', ok: false, facts: [['Search', '"waiting to lock" / "locked"'], ['Cause', 'slow I/O inside a lock']] },
    code: `"http-nio-8080-exec-91" BLOCKED
   - waiting to lock <0x00000007a1> (a com.acme.ledger.LedgerService)
"http-nio-8080-exec-3" RUNNABLE
   at sun.nio.ch.SocketDispatcher.read0
   at com.acme.bank.BankClient.post(BankClient.java:58)
   - locked <0x00000007a1> (a com.acme.ledger.LedgerService)`,
  },
  {
    id: 'deadlock', label: 'A deadlock',
    intro: 'Two transfers run at once: A→B and B→A. Each locks its source account first, then its destination.',
    nodes: [
      { id: 't1', label: 'thread 1 locks A', sub: 'wants B' },
      { id: 't2', label: 'thread 2 locks B', sub: 'wants A' },
      { id: 'report', label: 'dump says', sub: '"Found one Java-level deadlock"' },
      { id: 'fix', label: 'lock in id order', sub: 'always lower id first' },
      JVM,
    ],
    steps: [
      { node: 't1', text: 'Thread 1 holds account A\'s lock and waits for B.' },
      { node: 't2', text: 'Thread 2 holds B and waits for A. Neither can continue, ever.' },
      { node: 'jvm', text: 'The JVM detects monitor and ReentrantLock deadlocks when you take a thread dump.' },
      { node: 'report', text: 'The end of the dump lists both threads and the locks they hold and want.', kind: 'bad' },
      { node: 'fix', text: 'Always acquire account locks in a fixed order (for example by account id), or use database row locks in a consistent order.', kind: 'ok' },
    ],
    outcome: { text: 'Transfers deadlocked', ok: false, facts: [['Shown as', 'Found one Java-level deadlock'], ['Fix', 'consistent lock order']] },
    code: `Found one Java-level deadlock:
"transfer-2": waiting to lock monitor 0x... (object 0x...a1, a com.acme.Account), which is held by "transfer-1"
"transfer-1": waiting to lock monitor 0x... (object 0x...b2, a com.acme.Account), which is held by "transfer-2"`,
  },
  {
    id: 'cpu', label: 'One thread burning a core',
    intro: 'CPU is at 100% on one core. Latency is fine for most requests, but one request never finishes.',
    nodes: [
      { id: 'top', label: 'top -H -p <pid>', sub: 'thread 4821 at 99%' },
      { id: 'hex', label: '4821 = 0x12d5', sub: 'nid in the dump' },
      { id: 'stack', label: 'stack of nid=0x12d5', sub: 'regex matcher loop' },
      { id: 'cause', label: 'catastrophic backtracking', sub: 'on a long reference' },
      JVM,
    ],
    steps: [
      { node: 'top', text: 'top -H shows per-thread CPU; one native thread id is hot.' },
      { node: 'hex', text: 'Thread dumps show native ids in hex as nid, so convert 4821 to 0x12d5.' },
      { node: 'jvm', text: 'Take a dump and search for nid=0x12d5.' },
      { node: 'stack', text: 'The thread is RUNNABLE deep inside java.util.regex, in every dump.' },
      { node: 'cause', text: 'A nested-quantifier pattern validating payment references backtracks exponentially on a long input. Simplify the pattern and cap input length.', kind: 'bad' },
    ],
    outcome: { text: 'Regex loop burns a CPU core', ok: false, facts: [['Map', 'top -H id → hex nid'], ['State', 'RUNNABLE in every dump']] },
    code: `printf '%x\\n' 4821     # 12d5
grep -A 15 'nid=0x12d5' threads-1.txt`,
  },
  {
    id: 'virtual', label: 'Virtual threads are missing',
    intro: 'The service runs request handling on virtual threads. jcmd Thread.print shows only a few carrier threads and nothing about the stuck requests.',
    nodes: [
      { id: 'print', label: 'Thread.print', sub: 'platform threads only' },
      { id: 'file', label: 'Thread.dump_to_file', sub: '-format=json' },
      { id: 'all', label: 'all threads listed', sub: 'virtual included' },
      { id: 'found', label: 'stuck requests found', sub: 'waiting on a semaphore' },
      JVM,
    ],
    steps: [
      { node: 'print', text: 'The classic dump format does not list virtual threads that are not mounted.' },
      { node: 'file', text: 'jcmd <pid> Thread.dump_to_file -format=json writes every thread, including virtual ones, grouped by container.' },
      { node: 'jvm', text: 'Thousands of virtual threads are in the file.' },
      { node: 'all', text: 'Grouping by stack shows 3,000 waiting in the same place.' },
      { node: 'found', text: 'They all wait on a rate-limiter semaphore around the provider client. The limit was set to 1 by mistake.', kind: 'ok' },
    ],
    outcome: { text: 'Virtual threads included', ok: true, facts: [['Use', 'Thread.dump_to_file -format=json'], ['Not', 'Thread.print alone']] },
    code: `jcmd 1 Thread.dump_to_file -format=json /dumps/threads.json`,
  },
  {
    id: 'heapread', label: 'Reading a heap dump',
    intro: 'A heap dump from an OutOfMemoryError opens in Eclipse MAT. The histogram\'s top entry is byte[] with 1.6 GB.',
    nodes: [
      { id: 'histo', label: 'histogram', sub: 'byte[] 1.6 GB' },
      { id: 'dom', label: 'dominator tree', sub: 'one object retains 1.5 GB' },
      { id: 'path', label: 'path to GC roots', sub: 'exclude weak refs' },
      { id: 'owner', label: 'StatementCache.entries', sub: 'PDFs kept forever' },
      JVM,
    ],
    steps: [
      { node: 'histo', text: 'byte[] is almost always the biggest class; it tells you what, not who.' },
      { node: 'dom', text: 'The dominator tree ranks objects by retained size: a ConcurrentHashMap retains 1.5 GB.' },
      { node: 'path', text: 'The path to GC roots shows who references that map.' },
      { node: 'jvm', text: 'It is a field of a singleton bean, alive as long as the application.' },
      { node: 'owner', text: 'StatementCache keeps every generated PDF statement. The leak has a name and a line.', kind: 'ok' },
    ],
    outcome: { text: 'Retainer found, not just the biggest class', ok: true, facts: [['Histogram', 'what'], ['Dominator + root path', 'who']] },
    code: `Dominator tree (retained heap)
com.acme.statements.StatementCache @ 0x6c1        1,532 MB
  └ java.util.concurrent.ConcurrentHashMap        1,532 MB
      └ 48,211 × byte[] (PDF bodies)`,
  },
];

export const lesson = {
  prefix: 'dd',
  description: 'Reading thread dumps and heap dumps for Spring Boot services: taking dumps with jcmd, thread states, BLOCKED lock chains, deadlock reports, mapping CPU-hot threads, virtual threads with Thread.dump_to_file, and heap dump histograms, dominator trees and GC root paths.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'A thread dump shows what every thread is doing right now: its state, stack and locks. It answers "why is it stuck or slow?".',
      'A heap dump shows every live object and who references it. It answers "what is using the memory?".',
    ],
    how: [
      'Use jcmd: Thread.print for a thread dump, Thread.dump_to_file -format=json to include virtual threads, GC.heap_dump for a heap dump, GC.class_histogram for a quick count.',
      'Take several thread dumps a few seconds apart. A thread with the same stack every time is stuck.',
      'Key states: RUNNABLE (running or in native I/O), BLOCKED (waiting for a monitor), WAITING / TIMED_WAITING (parked, sleeping, waiting on a condition).',
      'Follow locks: "waiting to lock <addr>" points to the thread showing "locked <addr>". The JVM reports deadlocks at the end of the dump.',
      'In a heap dump, the histogram says what is big; the dominator tree and path to GC roots say who keeps it alive.',
    ],
    terms: [
      ['RUNNABLE', 'Running on CPU or blocked in native I/O.'],
      ['BLOCKED', 'Waiting to enter a synchronized block.'],
      ['WAITING', 'Parked until another thread signals it.'],
      ['nid', 'Native thread id, in hex.'],
      ['Retained size', 'Memory freed if this object were collected.'],
      ['GC root', 'Static field, live thread or other starting point.'],
    ],
    example: {
      title: 'Smallest example',
      code: `jcmd -l                                         # list JVMs
jcmd <pid> Thread.print -l > threads.txt        # thread dump with locks
jcmd <pid> Thread.dump_to_file -format=json t.json   # includes virtual threads
jcmd <pid> GC.class_histogram | head -20        # quick memory view
jcmd <pid> GC.heap_dump /dumps/app.hprof        # full heap dump`,
    },
    readMore: [
      { title: 'The jcmd command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html', note: 'Java SE 25: Thread.print, Thread.dump_to_file, GC.heap_dump' },
      { title: 'Thread.State', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Thread.State.html', note: 'Java SE 25 API: what each thread state means' },
      { title: 'Virtual threads', url: 'https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html', note: 'Java SE 25 core libraries guide: observing virtual threads' },
      { title: 'Troubleshooting memory leaks', url: 'https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html', note: 'Oracle Java SE 25 troubleshooting guide: heap dumps and histograms' },
    ],
  },
  sayIt: 'When a service hangs, I take three thread dumps with jcmd a few seconds apart before anyone restarts it. Threads with the same stack every time are stuck. If many are BLOCKED, I follow "waiting to lock" to the thread that shows "locked" on the same address; usually it is doing slow I/O inside a lock. Deadlocks are reported at the end of the dump, and the fix is a consistent lock order. For CPU spikes, I map the hot thread from top -H to the hex nid in the dump. With virtual threads I use Thread.dump_to_file in JSON, since the classic dump does not show them. For memory, the histogram tells me which classes are big, but the dominator tree and the path to GC roots tell me which field keeps them alive, and that is what I fix.',
  demoTitle: 'Read the dump',
  demoIntro: 'Pick a scenario and step through what to search for and what it means.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Thread and heap dump scenarios'),
  code: [
    {
      label: 'Lock order',
      note: 'Two locks taken in different orders will eventually deadlock.',
      bad: { title: 'Source first', code: `void transfer(Account from, Account to, BigDecimal amt) {
    synchronized (from) {
        synchronized (to) { move(from, to, amt); }
    }
}` },
      good: { title: 'Fixed order', code: `void transfer(Account from, Account to, BigDecimal amt) {
    Account first  = from.id() < to.id() ? from : to;
    Account second = first == from ? to : from;
    synchronized (first) {
        synchronized (second) { move(from, to, amt); }
    }
}` },
    },
    {
      label: 'What to search for',
      lang: 'text',
      code: `Question                     Search the thread dump for
Who holds the lock?          "locked <0x...>" matching "waiting to lock <0x...>"
Deadlock?                    "Found one Java-level deadlock" (end of dump)
Waiting for DB connection?   HikariPool.getConnection
Waiting on a remote call?    SocketDispatcher.read / SocketInputStream.read
Hot CPU thread?              nid=0x<hex of top -H thread id>
Pool sizes?                  count threads by name prefix (http-nio, task-, kafka)`,
    },
  ],
  misconceptions: [
    { wrong: 'RUNNABLE means the thread is using CPU.', right: 'Threads blocked in native socket reads also show RUNNABLE. Check the stack.' },
    { wrong: 'One thread dump is enough.', right: 'One dump is a snapshot. Several dumps show which threads are actually stuck.' },
    { wrong: 'The biggest class in the histogram is the leak.', right: 'Usually byte[] or String. The dominator tree shows the owner.' },
    { wrong: 'jstack shows all virtual threads.', right: 'Use jcmd Thread.dump_to_file with JSON output to include them.' },
  ],
  followUps: [
    { q: 'How do you get a thread dump from a pod?', a: 'kubectl exec into the container and run jcmd (it must be in the image), or expose Actuator\'s threaddump endpoint to operators only.' },
    { q: 'Is taking a heap dump safe in production?', a: 'It pauses the JVM for seconds and writes a large file. Take it from an instance out of rotation, and protect the file: it contains secrets and customer data.' },
    { q: 'What does a pinned virtual thread look like?', a: 'Diagnostics such as JFR events show a virtual thread stuck on its carrier while blocking; JDK 24 removed most pinning caused by synchronized.' },
    { q: 'Which tools read heap dumps?', a: 'Eclipse MAT, VisualVM or IntelliJ\'s profiler. MAT\'s leak suspects report is a good start.' },
  ],
  review: [
    {
      title: 'All requests hang after the bank slows down',
      brief: 'When the partner bank API slowed to 20 seconds, the ledger service stopped answering any request, including reads.',
      evidence: [
        { label: 'Thread dump (excerpt, same in 3 dumps)', lang: 'text', code: `"http-nio-8080-exec-1..199" BLOCKED (on object monitor)
   at com.acme.ledger.LedgerService.post(LedgerService.java:40)
   - waiting to lock <0x00000007a1> (a com.acme.ledger.LedgerService)

"http-nio-8080-exec-200" RUNNABLE
   at sun.nio.ch.SocketDispatcher.read0(Native Method)
   at com.acme.bank.BankClient.confirm(BankClient.java:58)
   at com.acme.ledger.LedgerService.post(LedgerService.java:44)
   - locked <0x00000007a1> (a com.acme.ledger.LedgerService)` },
        { label: 'LedgerService.java', code: `public synchronized Receipt post(Entry e) {
    Receipt r = bankClient.confirm(e);    // no timeout
    repo.save(e.withReceipt(r));
    return r;
}` },
      ],
      diagnosis: {
        prompt: 'Why does everything hang?',
        options: [
          { text: 'post() is synchronized on the singleton service and calls the bank inside the lock with no timeout, so one slow call blocks all 199 other threads.', points: 50, why: 'Right. One holder in a socket read, everyone else waiting to lock the same address.' },
          { text: 'A deadlock between threads.', points: 10, why: 'No cycle; just one holder and many waiters.' },
          { text: 'The database is slow.', points: 5, why: 'The holder is in a socket read to the bank.' },
          { text: 'CPU starvation.', points: 0, why: 'Threads are blocked, not running.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Remove the global lock (use per-account database locking or idempotency), call the bank outside any lock with a timeout and circuit breaker.', points: 50, why: 'Best. One slow call can no longer serialise the service.' },
          { text: 'Increase Tomcat threads to 1,000.', points: 5, why: 'More threads waiting on the same lock.' },
          { text: 'Replace synchronized with ReentrantLock.', points: 15, why: 'Same global serialisation, unless you also change what is locked.' },
          { text: 'Restart when it happens.', points: 0, why: 'Not a fix.' },
        ],
      },
      explain: 'Never hold a lock while waiting on another system.',
    },
    {
      title: 'Transfers stuck forever',
      brief: 'A handful of internal transfers never complete. Their threads are still alive hours later.',
      evidence: [
        { label: 'End of thread dump', lang: 'text', code: `Found one Java-level deadlock:
=============================
"transfer-worker-2":
  waiting to lock monitor 0x... (object 0x...a1, a com.acme.Account),
  which is held by "transfer-worker-5"
"transfer-worker-5":
  waiting to lock monitor 0x... (object 0x...b2, a com.acme.Account),
  which is held by "transfer-worker-2"` },
        { label: 'Log', lang: 'log', code: `transfer-worker-2  transfer ACC-11 -> ACC-42 started
transfer-worker-5  transfer ACC-42 -> ACC-11 started` },
      ],
      diagnosis: {
        prompt: 'What happened?',
        options: [
          { text: 'Two opposite transfers locked their source accounts first and then waited for each other\'s, a classic lock-order deadlock.', points: 50, why: 'Right. The JVM reports the cycle explicitly.' },
          { text: 'The database deadlock detector failed.', points: 10, why: 'These are Java monitors, not database locks.' },
          { text: 'Threads are starved of CPU.', points: 0, why: 'They are waiting on locks.' },
          { text: 'A missing @Transactional.', points: 5, why: 'Unrelated to Java monitors.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Acquire account locks in a consistent order (by account id), or rely on database row locks taken in id order; add a test that runs opposite transfers concurrently.', points: 50, why: 'Best. The cycle cannot form.' },
          { text: 'Use tryLock with a timeout and retry.', points: 30, why: 'Avoids hanging forever, but can livelock and needs careful retries.' },
          { text: 'Run transfers on one thread.', points: 15, why: 'Avoids deadlock but kills throughput.' },
          { text: 'Restart the workers nightly.', points: 0, why: 'Transfers stay stuck until then.' },
        ],
      },
      explain: 'Deadlocks need a cycle; a fixed lock order removes it.',
    },
    {
      title: 'Heap dump points at byte[]',
      brief: 'After an OutOfMemoryError the team opened the heap dump. The histogram shows byte[] at 1.6 GB, and they concluded "the JVM needs more memory".',
      evidence: [
        { label: 'Histogram', lang: 'text', code: `class              instances   shallow
byte[]             61,442      1.61 GB
String             902,110     21 MB` },
        { label: 'Dominator tree', lang: 'text', code: `StatementCache @0x6c1 (singleton bean)       retained 1.53 GB
  └ ConcurrentHashMap entries: 48,211 PDF byte[] values` },
      ],
      diagnosis: {
        prompt: 'What does the dump actually show?',
        options: [
          { text: 'Most of the byte[] memory is retained by one StatementCache map holding 48,211 generated PDFs, a cache with no limit on a singleton.', points: 50, why: 'Right. The dominator tree names the owner.' },
          { text: 'The heap is simply too small.', points: 10, why: 'A bigger heap fills with more PDFs.' },
          { text: 'String deduplication is off.', points: 0, why: 'Strings are 21 MB.' },
          { text: 'A Metaspace problem.', points: 0, why: 'These are heap arrays.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Stop caching full PDFs in memory: store them in object storage and cache only small metadata with a bounded Caffeine cache.', points: 50, why: 'Best. Memory no longer grows with statements generated.' },
          { text: 'Double the heap.', points: 10, why: 'Delays the next OOM.' },
          { text: 'Clear the map every hour.', points: 20, why: 'Bounded in time, but spikes can still OOM.' },
          { text: 'Compress the PDFs in memory.', points: 15, why: 'Smaller, still unbounded.' },
        ],
      },
      explain: 'The histogram says what; the dominator tree says who. Fix the who.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
