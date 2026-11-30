// Concurrency: virtual threads. The demo follows virtual threads mounting and unmounting on carrier
// threads, and shows where they help (blocking I/O), where they do not (CPU work), and the traps:
// pooling them, unbounded load on a database, pinning, and ThreadLocal caches.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CARRIERS = { id: 'carriers', lane: 'side', label: 'Carrier threads', sub: 'about one per core' };

const SCENARIOS = [
  {
    id: 'mount', label: 'Blocking without blocking',
    intro: '10,000 requests each call a service that takes 200 ms. Each runs on its own virtual thread. The machine has 8 cores, so there are about 8 carrier threads.',
    nodes: [
      { id: 'start', label: '10,000 virtual threads', sub: 'a few KB each' },
      { id: 'mount', label: 'mounted on a carrier', sub: 'runs Java code' },
      { id: 'block', label: 'HTTP call blocks', sub: 'virtual thread unmounts' },
      { id: 'resume', label: 'response arrives', sub: 'mounted again, continues' },
      CARRIERS,
    ],
    steps: [
      { node: 'start', text: 'A virtual thread is a Java object with a small, growable stack on the heap. Creating thousands is cheap.' },
      { node: 'mount', text: 'To run, the JVM mounts it on a carrier, an ordinary platform thread.' },
      { node: 'block', text: 'When it blocks on I/O, a lock or sleep, the JVM saves its stack and unmounts it. The carrier is free to run another virtual thread.', kind: 'ok' },
      { node: 'resume', text: 'When the response arrives, the virtual thread is mounted again, possibly on a different carrier, and continues where it was.', kind: 'ok' },
      { node: 'carriers', text: '8 carriers serve 10,000 waiting requests. The code stays plain blocking code, no callbacks.', kind: 'tx' },
    ],
    outcome: { text: '10,000 waits on 8 carrier threads', ok: true, facts: [['Good for', 'many tasks that mostly wait'], ['Code style', 'plain blocking code']] },
    code: `try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    for (int i = 0; i < 10_000; i++) {
        executor.submit(() -> http.send(request, BodyHandlers.ofString()));   // blocks cheaply
    }
}   // close() waits for all tasks`,
  },
  {
    id: 'cpu', label: 'CPU-bound work',
    intro: 'An image service resizes photos, pure CPU work of 500 ms each, and switches to virtual threads hoping for more throughput.',
    nodes: [
      { id: 'tasks', label: '1,000 resize tasks', sub: 'virtual threads' },
      { id: 'busy', label: '8 carriers busy', sub: 'never unmount' },
      { id: 'same', label: 'same throughput', sub: '8 at a time' },
      { id: 'right', label: 'pool sized to cores', sub: 'simpler, predictable' },
      CARRIERS,
    ],
    steps: [
      { node: 'tasks', text: 'Every task gets its own virtual thread.' },
      { node: 'busy', text: 'Resizing never blocks, so virtual threads never unmount. Only 8 can run at once, one per carrier.', kind: 'warn' },
      { node: 'same', text: 'Throughput is the same as a pool of 8 platform threads. Virtual threads do not add CPU.', kind: 'bad' },
      { node: 'right', text: 'For CPU work, keep a fixed pool sized to the cores, or use parallel streams.', kind: 'ok' },
      { node: 'carriers', text: 'Virtual threads make waiting cheap. They do not make computing faster.', kind: 'tx' },
    ],
    outcome: { text: 'No gain for CPU-bound work', ok: false, facts: [['Helps', 'I/O-bound, high concurrency'], ['No help', 'CPU-bound']] },
    code: `// CPU-bound: a small fixed pool is right
var cpu = Executors.newFixedThreadPool(Runtime.getRuntime().availableProcessors());`,
  },
  {
    id: 'database', label: 'Unlimited load on the database',
    intro: 'A Spring Boot service enables virtual threads. A traffic spike brings 5,000 concurrent requests, each running a query. The Hikari pool has 20 connections.',
    nodes: [
      { id: 'spike', label: '5,000 requests', sub: '5,000 virtual threads' },
      { id: 'pool', label: 'Hikari: 20 connections', sub: '4,980 waiting' },
      { id: 'timeout', label: 'connection timeouts', sub: 'after 30 s' },
      { id: 'limit', label: 'limit concurrency', sub: 'semaphore or pool' },
      CARRIERS,
    ],
    steps: [
      { node: 'spike', text: 'With platform threads, Tomcat\'s thread pool (200) would have limited how many requests ran at once. Now every request gets a thread.', kind: 'warn' },
      { node: 'pool', text: 'The real limit is now the connection pool. Thousands of virtual threads wait for 20 connections.', kind: 'warn' },
      { node: 'timeout', text: 'Most of them time out waiting. The database is no faster than before.', kind: 'bad' },
      { node: 'limit', text: 'Keep explicit limits around scarce resources: connection pools, semaphores per dependency, and request rate limits at the edge.', kind: 'ok' },
      { node: 'carriers', text: 'Virtual threads remove the thread limit. Any limit you relied on implicitly must become explicit.', kind: 'tx' },
    ],
    outcome: { text: 'Thousands wait for 20 connections', ok: false, facts: [['Old limit', 'thread pool size'], ['New limit', 'must be explicit']] },
    code: `spring.threads.virtual.enabled: true      # Tomcat and @Async use virtual threads

// protect a dependency explicitly
private final Semaphore reportsDb = new Semaphore(10);`,
  },
  {
    id: 'pooled', label: 'Pooling virtual threads',
    intro: 'A team replaces their fixed pool of 50 platform threads with Executors.newFixedThreadPool(50, Thread.ofVirtual().factory()).',
    nodes: [
      { id: 'pool', label: 'pool of 50 virtual threads' },
      { id: 'queue', label: 'tasks queue', sub: 'only 50 run' },
      { id: 'same', label: 'no improvement', sub: 'plus pool overhead' },
      { id: 'right', label: 'one per task', sub: 'newVirtualThreadPerTaskExecutor' },
      CARRIERS,
    ],
    steps: [
      { node: 'pool', text: 'Pools exist because platform threads are expensive. Virtual threads are not.' },
      { node: 'queue', text: 'The pool still lets only 50 tasks run; the rest queue as before.', kind: 'warn' },
      { node: 'same', text: 'Nothing is gained, and the 50 long-lived virtual threads keep their ThreadLocal values between tasks.', kind: 'bad' },
      { node: 'right', text: 'Create a new virtual thread for every task. If you need a concurrency limit, use a semaphore.', kind: 'ok' },
      { node: 'carriers', text: 'Never pool virtual threads. Limit the resource, not the threads.', kind: 'tx' },
    ],
    outcome: { text: 'Pooling removes the benefit', ok: false, facts: [['Rule', 'one virtual thread per task'], ['Limit with', 'Semaphore']] },
    code: `// do not
Executors.newFixedThreadPool(50, Thread.ofVirtual().factory());

// do
ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor();
Semaphore limit = new Semaphore(50);`,
  },
  {
    id: 'pinning', label: 'Pinning',
    intro: 'A virtual thread calls a native library through JNI, which then blocks for 2 s. On older JDKs, blocking inside synchronized had the same effect.',
    nodes: [
      { id: 'native', label: 'native frame on the stack' },
      { id: 'pinned', label: 'cannot unmount', sub: 'carrier pinned' },
      { id: 'fewer', label: 'one carrier lost', sub: 'for 2 s' },
      { id: 'jfr', label: 'JFR: jdk.VirtualThreadPinned', sub: 'find the cause' },
      CARRIERS,
    ],
    steps: [
      { node: 'native', text: 'While a native method or foreign function is on the stack, the JVM cannot move the virtual thread off its carrier.' },
      { node: 'pinned', text: 'If it blocks there, the carrier blocks with it. This is called pinning.', kind: 'warn' },
      { node: 'fewer', text: 'With 8 carriers, a few pinned threads noticeably reduce throughput; many can stall the application.', kind: 'bad' },
      { node: 'jfr', text: 'JDK Flight Recorder records a jdk.VirtualThreadPinned event with the stack, so you can find the code.', kind: 'ok' },
      { node: 'carriers', text: 'Since JDK 24, blocking inside synchronized no longer pins in most cases, so on Java 25 native code is the main remaining cause.', kind: 'tx' },
    ],
    outcome: { text: 'Carrier blocked while pinned', ok: false, facts: [['Main cause on 25', 'native or foreign calls that block'], ['Detect', 'JFR jdk.VirtualThreadPinned']] },
    code: `$ java -XX:StartFlightRecording=filename=rec.jfr ...
$ jfr print --events jdk.VirtualThreadPinned rec.jfr`,
  },
  {
    id: 'threadlocal', label: 'ThreadLocal caches',
    intro: 'A library caches a 1 MB buffer in a ThreadLocal, which was fine with 200 pooled threads. With virtual threads, 20,000 requests are in flight.',
    nodes: [
      { id: 'each', label: 'each thread gets its own', sub: 'new thread per request' },
      { id: 'many', label: '20,000 buffers', sub: 'about 20 GB' },
      { id: 'reuse', label: 'never reused', sub: 'thread ends after one task' },
      { id: 'fix', label: 'share or pass explicitly', sub: 'or ScopedValue' },
      CARRIERS,
    ],
    steps: [
      { node: 'each', text: 'A ThreadLocal holds one value per thread. With pooled threads, that meant 200 values reused for many requests.' },
      { node: 'many', text: 'With one virtual thread per request, every in-flight request creates its own buffer.', kind: 'bad' },
      { node: 'reuse', text: 'The thread ends after one task, so the cache never pays off; it only uses memory.', kind: 'bad' },
      { node: 'fix', text: 'Pool expensive objects explicitly, pass them as parameters, or for context data use ScopedValue (final in Java 25).', kind: 'ok' },
      { node: 'carriers', text: 'ThreadLocal still works on virtual threads; it is using it as a per-thread cache that stops making sense.', kind: 'tx' },
    ],
    outcome: { text: 'Per-thread caches explode memory', ok: false, facts: [['ThreadLocal', 'one value per thread'], ['Alternative', 'ScopedValue, explicit pools']] },
    code: `// per-thread cache: one per virtual thread, never reused
private static final ThreadLocal<byte[]> BUF = ThreadLocal.withInitial(() -> new byte[1 << 20]);

// context passing: ScopedValue
private static final ScopedValue<User> USER = ScopedValue.newInstance();
ScopedValue.where(USER, currentUser).run(() -> handle(request));`,
  },
];

export const lesson = {
  prefix: 'vt',
  description: 'Java virtual threads explained: carrier threads, mounting and unmounting, when they help (blocking I/O) and when they do not (CPU work), spring.threads.virtual.enabled, why not to pool them, limiting access to databases, pinning and JFR, and ThreadLocal versus ScopedValue.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Virtual threads are lightweight threads managed by the JVM rather than the operating system. You can have millions, so the simple "one thread per request" style scales to high concurrency.',
      'They became final in Java 21. On Java 25 they are the default choice for server code that spends most of its time waiting on I/O.',
    ],
    how: [
      'A virtual thread runs by being mounted on a carrier, a platform thread from a small ForkJoinPool with about one thread per core.',
      'When it blocks on I/O, a lock, sleep or a queue, the JVM unmounts it and saves its stack on the heap, freeing the carrier for other virtual threads.',
      'Create them with Thread.ofVirtual().start(...) or Executors.newVirtualThreadPerTaskExecutor(). In Spring Boot, spring.threads.virtual.enabled=true makes the web server and task executors use them.',
      'They do not speed up CPU work, and they remove the thread pool as an implicit limit, so scarce resources need explicit limits such as connection pools and semaphores.',
      'Do not pool them. Watch for pinning (blocking while a native frame is on the stack) and for ThreadLocal used as a per-thread cache.',
    ],
    terms: [
      ['Virtual thread', 'A cheap thread scheduled by the JVM.'],
      ['Platform thread', 'A classic thread backed one-to-one by an OS thread.'],
      ['Carrier thread', 'The platform thread a virtual thread runs on while mounted.'],
      ['Mount / unmount', 'Attaching a virtual thread to a carrier / detaching it while it waits.'],
      ['Pinning', 'A virtual thread that cannot unmount while blocked, holding its carrier.'],
      ['ScopedValue', 'An immutable, bounded alternative to ThreadLocal for passing context.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// Spring Boot: Tomcat, @Async and scheduling on virtual threads
spring.threads.virtual.enabled: true

// Plain Java
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    List<Future<Quote>> quotes = suppliers.stream()
        .map(s -> executor.submit(() -> s.quote(order)))   // blocking calls, in parallel
        .toList();
    for (Future<Quote> q : quotes) best = better(best, q.get());
}`,
    },
    readMore: [
      { title: 'Virtual threads', url: 'https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html', note: 'Java 25 core libraries guide: when and how to use them' },
      { title: 'Thread', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Thread.html', note: 'Java 25 API: Thread.ofVirtual, carrier threads' },
      { title: 'JEP 491', url: 'https://openjdk.org/jeps/491', note: 'OpenJDK: synchronized without pinning' },
      { title: 'Task execution and scheduling', url: 'https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html', note: 'Spring Boot reference: spring.threads.virtual.enabled' },
    ],
  },
  sayIt: 'Virtual threads are cheap threads managed by the JVM: when one blocks on I/O it unmounts from its carrier, which is a platform thread from a small pool about the size of the core count, so a few carriers can serve thousands of waiting requests with plain blocking code. They help I/O-bound, high-concurrency work and do nothing for CPU-bound work. In Spring Boot I turn them on with spring.threads.virtual.enabled. I never pool them; instead I put explicit limits on scarce resources, like the connection pool or a semaphore, because the thread pool no longer limits concurrency. I watch for pinning, which on Java 25 mostly means blocking in native code, using the JFR VirtualThreadPinned event, and I avoid ThreadLocal caches, using ScopedValue for context.',
  demoTitle: 'Follow the virtual thread',
  demoIntro: 'Pick a scenario and step through how virtual threads use carriers, and where they help or hurt.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Virtual thread scenarios'),
  code: [
    {
      label: 'Executors',
      note: 'One virtual thread per task; limits go on resources.',
      bad: { title: 'Pooled virtual threads', code: `ExecutorService ex = Executors.newFixedThreadPool(100, Thread.ofVirtual().factory());` },
      good: { title: 'Per task, with a resource limit', code: `ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor();
Semaphore partner = new Semaphore(100);

ex.submit(() -> {
    partner.acquire();
    try { return partnerClient.call(); }
    finally { partner.release(); }
});` },
    },
    {
      label: 'Context',
      note: 'ThreadLocal per-thread caches do not fit one-thread-per-task.',
      bad: { title: 'Expensive ThreadLocal cache', code: `static final ThreadLocal<SimpleDateFormat> FMT =
    ThreadLocal.withInitial(() -> new SimpleDateFormat("yyyy-MM-dd"));` },
      good: { title: 'Immutable, shared', code: `static final DateTimeFormatter FMT = DateTimeFormatter.ISO_LOCAL_DATE;   // thread safe` },
    },
    {
      label: 'When to use',
      lang: 'text',
      code: `Use virtual threads             Keep platform threads / pools
many concurrent requests        CPU-heavy computation
mostly waiting on I/O           long native calls (JNI)
blocking style code             a few long-running background loops

Always
  explicit limits on DBs and partners (pool sizes, semaphores)
  timeouts on every remote call
  JFR jdk.VirtualThreadPinned to find pinning`,
    },
  ],
  misconceptions: [
    { wrong: 'Virtual threads make code faster.', right: 'They raise how many tasks can wait at once. Each task runs at the same speed, and CPU-bound work gains nothing.' },
    { wrong: 'Virtual threads should be pooled like platform threads.', right: 'They are cheap to create. Pooling them limits concurrency for no benefit; use a semaphore to limit resources.' },
    { wrong: 'With virtual threads, reactive programming is pointless.', right: 'For most request-response services, blocking code on virtual threads is simpler. Reactive streams still fit streaming and backpressure-heavy pipelines.' },
    { wrong: 'synchronized always pins a virtual thread.', right: 'That was true before JDK 24. Since JEP 491, blocking inside synchronized generally unmounts as well.' },
    { wrong: 'Enabling virtual threads cannot overload anything.', right: 'It removes the request thread limit, so databases and partners can be hit much harder unless explicitly limited.' },
  ],
  followUps: [
    { q: 'How many carrier threads are there?', a: 'By default about as many as available processors, from a dedicated ForkJoinPool. The count can be tuned with jdk.virtualThreadScheduler system properties, but rarely needs to be.' },
    { q: 'Are virtual threads daemon threads?', a: 'Yes, always. They do not keep the JVM alive, so wait for their work (for example by closing the executor) before exiting.' },
    { q: 'How do you get a thread dump with many virtual threads?', a: 'jcmd <pid> Thread.dump_to_file -format=json <file> writes all threads, including virtual ones, grouped by their executor or scope.' },
    { q: 'What is structured concurrency?', a: 'StructuredTaskScope, still a preview API in Java 25, runs related subtasks on virtual threads as one unit: if one fails the others are cancelled, and the scope does not end until all are done.' },
    { q: 'Does Spring Data JPA work with virtual threads?', a: 'Yes. JDBC calls block, which is fine on virtual threads. The connection pool size remains the real limit on concurrent database work.' },
  ],
  quiz: [
    {
      q: 'What happens when a virtual thread blocks on a socket read?',
      options: ['Its carrier thread blocks too', 'It unmounts and the carrier runs other virtual threads', 'The JVM creates a new platform thread', 'An exception is thrown'],
      answer: 1,
      explain: 'Blocking I/O unmounts the virtual thread and frees the carrier.',
    },
    {
      q: 'Which workload benefits least from virtual threads?',
      options: ['Many slow HTTP calls', 'Waiting on database queries', 'Thousands of idle WebSocket connections', 'CPU-heavy image processing'],
      answer: 3,
      explain: 'CPU work never blocks, so there is nothing to unmount. Only as many run as there are cores.',
    },
    {
      q: 'How should you limit concurrent calls to a partner API when using virtual threads?',
      options: ['A Semaphore around the call', 'A fixed pool of virtual threads', 'Fewer carrier threads', 'Thread.sleep between calls'],
      answer: 0,
      explain: 'Limit the resource with a semaphore and keep one virtual thread per task.',
    },
    {
      q: 'In a Spring Boot 4 app, which property switches the web server and @Async to virtual threads?',
      options: ['server.tomcat.virtual=true', 'spring.task.virtual=true', 'spring.threads.virtual.enabled=true', 'java.virtual.threads=on'],
      answer: 2,
      explain: 'spring.threads.virtual.enabled=true, on Java 21 or later.',
    },
    {
      q: 'On Java 25, what is the main remaining cause of pinning?',
      options: ['Using synchronized', 'Blocking inside native or foreign calls', 'Using ReentrantLock', 'Calling Thread.sleep'],
      answer: 1,
      explain: 'Since JDK 24, synchronized no longer pins in most cases. Native frames on the stack still prevent unmounting.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
