// Concurrency: thread pools. The demo follows tasks into a ThreadPoolExecutor and shows the rules that
// surprise people: queue before extra threads, unbounded queues, rejection policies, hidden exceptions
// from submit(), and shutting down cleanly.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const TPE = { id: 'tpe', lane: 'side', label: 'ThreadPoolExecutor', sub: 'core → queue → max → reject' };

const SCENARIOS = [
  {
    id: 'rules', label: 'Where a task goes',
    intro: 'A ThreadPoolExecutor has corePoolSize 4, maximumPoolSize 8 and an ArrayBlockingQueue of 10. 19 long tasks arrive, one after another.',
    nodes: [
      { id: 'core', label: 'tasks 1-4', sub: 'new core threads' },
      { id: 'queue', label: 'tasks 5-14', sub: 'queued' },
      { id: 'extra', label: 'tasks 15-18', sub: 'extra threads, up to 8' },
      { id: 'reject', label: 'task 19', sub: 'rejected' },
      TPE,
    ],
    steps: [
      { node: 'core', text: 'While fewer than corePoolSize threads exist, each new task starts a new thread.' },
      { node: 'queue', text: 'Once the core threads are busy, new tasks go into the queue. The pool prefers queuing to adding threads.', kind: 'warn' },
      { node: 'extra', text: 'Only when the queue is full does the pool add threads beyond the core, up to maximumPoolSize.' },
      { node: 'reject', text: 'With all 8 threads busy and the queue full, the 19th task is handed to the rejection policy. The default throws RejectedExecutionException.', kind: 'bad' },
      { node: 'tpe', text: 'So the order is: core threads, then the queue, then extra threads, then rejection.', kind: 'tx' },
    ],
    outcome: { text: '19th task rejected', ok: false, facts: [['Order', 'core, queue, max, reject'], ['Default policy', 'AbortPolicy: throws']] },
    code: `var pool = new ThreadPoolExecutor(
    4, 8, 60, TimeUnit.SECONDS,
    new ArrayBlockingQueue<>(10));

// tasks 1-4: threads 1-4      tasks 5-14: queue 1-10
// tasks 15-18: threads 5-8    task 19: RejectedExecutionException`,
  },
  {
    id: 'unbounded', label: 'Unbounded queue',
    intro: 'Notifications are sent with Executors.newFixedThreadPool(10). The SMS provider slows to 2 s per message while 500 messages a second keep arriving.',
    nodes: [
      { id: 'busy', label: '10 threads busy', sub: '5 messages/s handled' },
      { id: 'grow', label: 'queue grows', sub: '+495 per second' },
      { id: 'late', label: 'messages hours late', sub: 'still queued' },
      { id: 'oom', label: 'heap fills', sub: 'OutOfMemoryError' },
      TPE,
    ],
    steps: [
      { node: 'busy', text: 'Ten threads at 2 s per message handle 5 messages a second.' },
      { node: 'grow', text: 'newFixedThreadPool uses an unbounded queue, so nothing is ever rejected. The backlog grows by about 495 tasks a second.', kind: 'warn' },
      { node: 'late', text: 'Messages wait for hours, long after anyone cares, and all of it is invisible unless you watch the queue size.', kind: 'bad' },
      { node: 'oom', text: 'Millions of queued tasks fill the heap. A restart loses every one of them.', kind: 'bad' },
      { node: 'tpe', text: 'Bound the queue and decide what happens when it is full: reject, slow the caller, or drop with a metric.', kind: 'tx' },
    ],
    outcome: { text: 'Queue grows until the heap fills', ok: false, facts: [['newFixedThreadPool', 'unbounded queue'], ['Fix', 'bounded queue + rejection policy']] },
    code: `// unbounded: never rejects, can grow until OutOfMemoryError
ExecutorService pool = Executors.newFixedThreadPool(10);

// bounded, with an explicit choice when full
var pool = new ThreadPoolExecutor(10, 10, 0, TimeUnit.SECONDS,
    new ArrayBlockingQueue<>(5_000),
    new ThreadPoolExecutor.CallerRunsPolicy());`,
  },
  {
    id: 'maxnever', label: 'maximumPoolSize ignored',
    intro: 'A pool is configured with core 8, max 64 and a LinkedBlockingQueue with no capacity, hoping it will grow to 64 under load.',
    nodes: [
      { id: 'core', label: '8 core threads busy' },
      { id: 'queue', label: 'queue never full', sub: 'capacity Integer.MAX_VALUE' },
      { id: 'never', label: 'threads 9-64', sub: 'never created' },
      { id: 'fix', label: 'bounded queue', sub: 'or core = max' },
      TPE,
    ],
    steps: [
      { node: 'core', text: 'Under load, all 8 core threads are busy.' },
      { node: 'queue', text: 'New tasks go to the queue, which in practice never fills.', kind: 'warn' },
      { node: 'never', text: 'Extra threads are only added when the queue is full, so the pool never grows past 8. The max of 64 has no effect.', kind: 'bad' },
      { node: 'fix', text: 'If you want growth, use a bounded queue. If you want a fixed size, set core equal to max.', kind: 'ok' },
      { node: 'tpe', text: 'Spring Boot\'s default task executor has 8 core threads and an unbounded queue, so it behaves exactly like this.', kind: 'tx' },
    ],
    outcome: { text: 'Never more than 8 threads', ok: false, facts: [['Unbounded queue', 'max pool size has no effect'], ['Boot default', 'core 8, unbounded queue']] },
    code: `spring:
  task:
    execution:
      pool:
        core-size: 8
        max-size: 32
        queue-capacity: 500      # bounded, so max-size can take effect`,
  },
  {
    id: 'callerruns', label: 'CallerRunsPolicy',
    intro: 'An import reads a file and submits one task per row. The pool and its queue are full. The rejection policy is CallerRunsPolicy.',
    nodes: [
      { id: 'full', label: 'pool and queue full' },
      { id: 'caller', label: 'reader runs the task', sub: 'on its own thread' },
      { id: 'slow', label: 'reader slows down', sub: 'no new submissions' },
      { id: 'catch', label: 'pool catches up', sub: 'nothing dropped' },
      TPE,
    ],
    steps: [
      { node: 'full', text: 'The reader submits faster than the pool can process.', kind: 'warn' },
      { node: 'caller', text: 'Instead of throwing, CallerRunsPolicy runs the rejected task on the thread that submitted it.' },
      { node: 'slow', text: 'While the reader is busy running a task, it cannot submit more. This is natural backpressure.', kind: 'ok' },
      { node: 'catch', text: 'The pool drains part of its queue in the meantime. No task is lost.', kind: 'ok' },
      { node: 'tpe', text: 'Do not use it when the caller is a request thread that must answer quickly; there, rejecting fast may be better.', kind: 'tx' },
    ],
    outcome: { text: 'Submitter slowed down, nothing dropped', ok: true, facts: [['AbortPolicy', 'throw (default)'], ['CallerRunsPolicy', 'run on the submitting thread']] },
    code: `new ThreadPoolExecutor(8, 8, 0, TimeUnit.SECONDS,
    new ArrayBlockingQueue<>(1_000),
    new ThreadPoolExecutor.CallerRunsPolicy());

// others: DiscardPolicy (drop silently), DiscardOldestPolicy (drop the oldest queued)`,
  },
  {
    id: 'hidden', label: 'Exception hidden by submit()',
    intro: 'A nightly cleanup runs with executor.submit(task). The returned Future is ignored. The task throws a NullPointerException.',
    nodes: [
      { id: 'submit', label: 'submit(task)', sub: 'Future ignored' },
      { id: 'throw', label: 'task throws NPE' },
      { id: 'stored', label: 'stored in the Future', sub: 'not logged' },
      { id: 'silent', label: 'nothing in the logs', sub: 'cleanup never runs' },
      TPE,
    ],
    steps: [
      { node: 'submit', text: 'submit() wraps the task in a FutureTask and returns a Future.' },
      { node: 'throw', text: 'The task fails.', kind: 'warn' },
      { node: 'stored', text: 'The FutureTask catches the exception and keeps it until someone calls get(). Nobody does.', kind: 'bad' },
      { node: 'silent', text: 'No stack trace, no error. The cleanup has been failing every night unnoticed.', kind: 'bad' },
      { node: 'tpe', text: 'execute() lets the exception reach the thread\'s uncaught exception handler, which logs it. With submit(), check the Future or handle errors inside the task.', kind: 'tx' },
    ],
    outcome: { text: 'Exception never logged', ok: false, facts: [['submit()', 'exception kept in the Future'], ['execute()', 'goes to the uncaught handler']] },
    code: `executor.submit(() -> cleanup());       // failure disappears

executor.execute(() -> cleanup());      // failure is logged by the default handler

executor.submit(() -> {                 // or handle it yourself
    try { cleanup(); }
    catch (Exception e) { log.error("cleanup failed", e); throw e; }
});`,
  },
  {
    id: 'shutdown', label: 'Shutting down',
    intro: 'An application stops. Its executor has 3 tasks running and 20 queued.',
    nodes: [
      { id: 'shut', label: 'shutdown()', sub: 'no new tasks' },
      { id: 'finish', label: 'running and queued', sub: 'allowed to finish' },
      { id: 'await', label: 'awaitTermination(30 s)', sub: 'wait, bounded' },
      { id: 'now', label: 'shutdownNow()', sub: 'interrupt the rest' },
      TPE,
    ],
    steps: [
      { node: 'shut', text: 'shutdown() stops accepting tasks but lets running and queued ones complete.' },
      { node: 'finish', text: 'The 3 running tasks finish and the queue drains.' },
      { node: 'await', text: 'awaitTermination waits up to a limit for that to happen.', kind: 'ok' },
      { node: 'now', text: 'If time runs out, shutdownNow() interrupts running tasks and returns the queued ones, so they can be logged or saved.', kind: 'warn' },
      { node: 'tpe', text: 'Spring-managed executors do this for you on context close. Executors you create yourself are your job, or use try-with-resources (ExecutorService is AutoCloseable).', kind: 'tx' },
    ],
    outcome: { text: 'Clean shutdown, nothing silently lost', ok: true, facts: [['shutdown()', 'graceful'], ['shutdownNow()', 'interrupts, returns queued tasks']] },
    code: `executor.shutdown();
if (!executor.awaitTermination(30, TimeUnit.SECONDS)) {
    List<Runnable> notRun = executor.shutdownNow();
    log.warn("{} tasks not run", notRun.size());
}

// or, for a short-lived executor
try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {
    ex.submit(task1);
    ex.submit(task2);
}   // close() waits for both`,
  },
];

export const lesson = {
  prefix: 'tp',
  description: 'Java thread pools explained: how ThreadPoolExecutor uses core size, queue and max size, why unbounded queues hide overload, rejection policies like CallerRunsPolicy, exceptions hidden by submit(), shutdown, Spring Boot\'s default task executor, and sizing pools.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'A thread pool keeps a set of threads and a queue of tasks. Instead of creating a thread per task, you submit tasks and the pool runs them on its threads.',
      'Pools limit how many tasks run at once and reuse threads, which saves the cost of creating them. Their settings decide what happens under overload, which is where most pool bugs come from.',
    ],
    how: [
      'ThreadPoolExecutor creates threads up to corePoolSize, then queues tasks, then adds threads up to maximumPoolSize only when the queue is full, then rejects.',
      'With an unbounded queue (newFixedThreadPool, Spring Boot\'s default executor) the pool never grows past its core size and never rejects; the queue just grows.',
      'When a task is rejected, the RejectedExecutionHandler decides: throw (default), run on the caller, discard, or discard the oldest.',
      'submit() returns a Future that holds the result or the exception; execute() returns nothing and lets exceptions reach the thread\'s uncaught handler.',
      'Shut pools down with shutdown and awaitTermination. In Spring, inject the auto-configured executor or define one as a bean so the container closes it.',
    ],
    terms: [
      ['corePoolSize', 'Threads kept even when idle (unless core timeout is allowed).'],
      ['maximumPoolSize', 'The most threads, reached only when the queue is full.'],
      ['Work queue', 'Where tasks wait for a free thread. Bounded or unbounded.'],
      ['Rejection policy', 'What happens when threads and queue are full.'],
      ['Future', 'A handle to a task\'s result or exception.'],
      ['Thread starvation deadlock', 'Tasks waiting for other tasks that cannot run because the pool is full of waiters.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Bean
ThreadPoolTaskExecutor reportExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setCorePoolSize(4);
    ex.setMaxPoolSize(8);
    ex.setQueueCapacity(100);                                    // bounded
    ex.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
    ex.setThreadNamePrefix("report-");
    ex.setWaitForTasksToCompleteOnShutdown(true);
    ex.setAwaitTerminationSeconds(30);
    return ex;
}`,
    },
    readMore: [
      { title: 'ThreadPoolExecutor', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html', note: 'Java 25 API: core and maximum sizes, queuing, rejected tasks' },
      { title: 'Executors', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/Executors.html', note: 'Java 25 API: what each factory method creates' },
      { title: 'ExecutorService', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ExecutorService.html', note: 'Java 25 API: shutdown, awaitTermination, close' },
      { title: 'Task execution and scheduling', url: 'https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html', note: 'Spring Boot reference: the auto-configured executor and its properties' },
    ],
  },
  sayIt: 'A ThreadPoolExecutor fills core threads first, then queues, and only adds threads up to the maximum when the queue is full; after that it rejects. That means with an unbounded queue, like newFixedThreadPool or Spring Boot\'s default executor, the max size never matters and overload shows up as a growing queue and eventually memory problems. So I bound queues, pick a rejection policy on purpose, often CallerRunsPolicy for backpressure, and monitor active threads and queue size. I remember that submit hides exceptions in the Future, never block pool tasks on other tasks in the same pool, and shut pools down with shutdown and awaitTermination. For blocking I/O-heavy work, virtual threads plus a semaphore are often simpler than tuning pools.',
  demoTitle: 'Follow the task',
  demoIntro: 'Pick a scenario and step through where a submitted task goes, and what happens when the pool is overloaded or the task fails.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Thread pool scenarios'),
  code: [
    {
      label: 'Sizing',
      note: 'Size from the kind of work, then measure.',
      bad: { title: 'One big pool for everything', code: `ExecutorService shared = Executors.newFixedThreadPool(200);
// CPU work, slow HTTP calls and file I/O all compete for the same threads` },
      good: { title: 'Separate pools by kind of work', code: `// CPU-bound: about the number of cores
var cpu = Executors.newFixedThreadPool(Runtime.getRuntime().availableProcessors());

// blocking I/O: virtual threads, limited per dependency
var io = Executors.newVirtualThreadPerTaskExecutor();
var partnerLimit = new Semaphore(20);` },
    },
    {
      label: 'Failures',
      note: 'Never ignore the Future of a task that can fail.',
      bad: { title: 'Fire and forget with submit', code: `executor.submit(this::syncCatalog);    // exception kept in an ignored Future` },
      good: { title: 'Failures are seen', code: `CompletableFuture.runAsync(this::syncCatalog, executor)
    .exceptionally(e -> { log.error("catalog sync failed", e); return null; });` },
    },
    {
      label: 'Rules',
      lang: 'text',
      code: `new task arrives
  threads < core            → start a new thread
  else queue not full       → queue it
  else threads < max        → start an extra thread
  else                      → rejection policy

Executors.newFixedThreadPool(n)     core = max = n, unbounded queue
Executors.newCachedThreadPool()     core 0, no max limit, SynchronousQueue
Executors.newSingleThreadExecutor() 1 thread, unbounded queue
Spring Boot default executor        core 8, unbounded queue (virtual threads if enabled)`,
    },
  ],
  misconceptions: [
    { wrong: 'The pool grows to maximumPoolSize when core threads are busy.', right: 'It queues first. Extra threads are created only when the queue is full.' },
    { wrong: 'newFixedThreadPool protects the service from overload.', right: 'Its queue is unbounded, so it accepts everything. Overload becomes a growing backlog and memory pressure.' },
    { wrong: 'Exceptions in pool tasks are always logged.', right: 'With submit() they are stored in the Future and only appear when get() is called.' },
    { wrong: 'More threads means more throughput.', right: 'For CPU work, more threads than cores only adds switching. For I/O, the limit is usually the dependency.' },
    { wrong: 'newCachedThreadPool is safe for bursts.', right: 'It creates a new thread whenever none is idle, with no upper limit, so a burst of slow tasks can create thousands of threads.' },
  ],
  followUps: [
    { q: 'How do you size a pool?', a: 'For CPU-bound work, about the number of cores. For blocking work, roughly threads = throughput × time per task, bounded by what the dependency can take. Then measure active threads, queue size and latency.' },
    { q: 'What is thread starvation deadlock?', a: 'Tasks in a pool submit subtasks to the same pool and block waiting for them. When all threads are blocked waiting, the subtasks sit in the queue forever. Use separate pools or non-blocking composition.' },
    { q: 'What does @Async use in Spring Boot?', a: 'The auto-configured AsyncTaskExecutor: a ThreadPoolTaskExecutor with 8 core threads and an unbounded queue, or virtual threads when spring.threads.virtual.enabled is true. Configure it, or give @Async the name of your own executor.' },
    { q: 'Do virtual threads replace thread pools?', a: 'For blocking I/O, mostly: create one virtual thread per task and limit access to scarce resources with semaphores or connection pools. CPU-bound work still belongs on a small pool sized to the cores.' },
    { q: 'How do you pass context like trace ids into pool threads?', a: 'With a TaskDecorator in Spring, or context-propagation libraries, which copy MDC, security and tracing context from the submitting thread and clear it after the task.' },
  ],
  review: [
    {
      title: 'Order service ran out of memory during an email outage',
      brief: 'The email provider was slow for two hours. Order confirmation emails are sent with @Async. The order service then crashed with OutOfMemoryError; after the restart, no pending emails were sent.',
      evidence: [
        { label: 'Code and config', code: `@Async
public void sendConfirmation(Order o) { mail.send(render(o)); }   // 10 s per mail during the outage

# application.yaml: no spring.task.execution settings` },
        { label: 'Metrics before the crash', lang: 'text', code: `executor_active_threads{name="applicationTaskExecutor"}   8
executor_queued_tasks{name="applicationTaskExecutor"}    412,300
jvm_memory_used_bytes{area="heap"}                       97%` },
      ],
      diagnosis: {
        prompt: 'Why did the service run out of memory?',
        options: [
          { text: 'Boot\'s default executor has 8 threads and an unbounded queue. With mail at 10 s each, only 8 run at a time, and every new order adds a task with its rendered email to the queue, which grew until the heap was full.', points: 50, why: 'Right. 8 active threads and 412,300 queued tasks.' },
          { text: 'Each email allocates too much memory.', points: 15, why: 'The total is the problem: hundreds of thousands of queued emails.' },
          { text: '@Async creates a new thread per call.', points: 10, why: 'It uses the shared executor; there are exactly 8 threads.' },
          { text: 'The heap is too small.', points: 5, why: 'Any heap would fill eventually.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Write the email to an outbox table in the order transaction and send it from a scheduled sender with a bounded pool, timeouts and retries, so pending emails survive restarts and the queue cannot grow in memory.', points: 50, why: 'Best. The backlog lives in the database, bounded in memory, and nothing is lost.' },
          { text: 'Set queue-capacity and a rejection policy on the executor.', points: 35, why: 'Memory is safe, but rejected or queued emails are still lost on overload or restart.' },
          { text: 'Raise the core size to 200.', points: 10, why: 'More threads waiting on a slow provider; the queue still grows.' },
          { text: 'Increase the heap.', points: 0, why: 'Delays the crash.' },
        ],
      },
      explain: 'An unbounded in-memory queue turns a slow dependency into an outage and loses work on restart. Bound it, or move the backlog to durable storage.',
    },
    {
      title: 'Nightly report hangs every time',
      brief: 'A report job splits work into regions and each region into stores. It hangs at random points and never finishes. CPU is idle.',
      evidence: [
        { label: 'ReportJob.java', code: `ExecutorService pool = Executors.newFixedThreadPool(8);

Report run() throws Exception {
  List<Future<RegionReport>> regions = new ArrayList<>();
  for (Region r : regions()) regions.add(pool.submit(() -> region(r)));
  return merge(regions);
}

RegionReport region(Region r) throws Exception {
  List<Future<StoreReport>> stores = new ArrayList<>();
  for (Store s : r.stores()) stores.add(pool.submit(() -> store(s)));   // same pool
  return combine(stores);          // calls future.get() on each
}` },
        { label: 'Thread dump', lang: 'text', code: `"pool-1-thread-1..8" WAITING
  at java.util.concurrent.FutureTask.get
  at ReportJob.combine
  at ReportJob.region
queue size: 214 (all store tasks)` },
      ],
      diagnosis: {
        prompt: 'Why does it hang?',
        options: [
          { text: 'Thread starvation deadlock: 8 region tasks fill all 8 threads and block on get() for store tasks, which are queued in the same pool and can never run.', points: 50, why: 'Right. All threads wait in combine() while 214 store tasks sit in the queue.' },
          { text: 'A database lock.', points: 5, why: 'Threads wait on FutureTask.get, not on the database.' },
          { text: 'The pool is too small for the data.', points: 25, why: 'A bigger pool hides it until there are more regions than threads.' },
          { text: 'Futures are not thread safe.', points: 0, why: 'They are.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Never block a pool thread on work queued in the same pool: run store tasks in a separate executor, or compose with CompletableFuture so region results are built without blocking.', points: 50, why: 'Best. No thread waits on tasks that need its own pool.' },
          { text: 'Use a cached thread pool.', points: 25, why: 'It would not deadlock, but thread count becomes unbounded.' },
          { text: 'Add a timeout to get().', points: 20, why: 'Turns the hang into failures; the design still deadlocks.' },
          { text: 'Raise the pool to 64.', points: 15, why: 'Works until there are 64 regions.' },
        ],
      },
      explain: 'Tasks that wait for other tasks in the same bounded pool can take every thread and wait forever.',
    },
    {
      title: 'Search index silently stopped updating',
      brief: 'Product changes stopped appearing in search three weeks ago. No errors were logged anywhere. Restarting did not help.',
      evidence: [
        { label: 'IndexUpdater.java', code: `@EventListener
void onChange(ProductChanged e) {
  executor.submit(() -> index.update(toDocument(e)));
}` },
        { label: 'What changed three weeks ago', lang: 'text', code: `Product.brand became optional (nullable)
toDocument() calls e.brand().name()` },
      ],
      diagnosis: {
        prompt: 'Why is there no error?',
        options: [
          { text: 'toDocument() now throws a NullPointerException inside the task. submit() stores it in a Future that is ignored, so nothing is ever logged.', points: 50, why: 'Right. Every failing task disappears silently.' },
          { text: 'The search cluster is rejecting updates.', points: 10, why: 'It would return errors, and the code never reaches the cluster.' },
          { text: 'The event listener is not called.', points: 20, why: 'Possible, but the change in brand handling fits exactly.' },
          { text: 'Log level is too high.', points: 5, why: 'Nothing is logged at any level.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Handle the null brand, and make failures visible: use execute() or a CompletableFuture with exceptionally() that logs and counts failures, plus an alert on the failure metric.', points: 50, why: 'Best. Fixes the bug and ensures the next one is seen.' },
          { text: 'Fix the null check only.', points: 30, why: 'Fixes this case. The next failure will be just as silent.' },
          { text: 'Call get() right after submit().', points: 15, why: 'Errors are seen, but the listener now blocks and the executor is pointless.' },
          { text: 'Reindex everything nightly.', points: 10, why: 'Hides the problem for a day at a time.' },
        ],
      },
      explain: 'submit() keeps exceptions in the Future. If nobody reads it, failures vanish.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
