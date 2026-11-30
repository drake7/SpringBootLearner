// Concurrency: CompletableFuture. The demo follows asynchronous pipelines: composing calls, running
// them in parallel, which pool runs the work, handling failures and timeouts, and errors that vanish.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const POOL = { id: 'pool', lane: 'side', label: 'Executor', sub: 'who runs each stage' };

const SCENARIOS = [
  {
    id: 'compose', label: 'thenApply or thenCompose',
    intro: 'A product page needs the product, then its price. Both lookups are asynchronous and return CompletableFuture.',
    nodes: [
      { id: 'product', label: 'findProduct(id)', sub: 'CF<Product>' },
      { id: 'apply', label: 'thenApply(price)', sub: 'CF<CF<Price>>' },
      { id: 'compose', label: 'thenCompose(price)', sub: 'CF<Price>' },
      { id: 'use', label: 'thenAccept(render)', sub: 'one flat chain' },
      POOL,
    ],
    steps: [
      { node: 'product', text: 'The first call returns a future that will hold the product.' },
      { node: 'apply', text: 'thenApply maps the result with a plain function. If that function itself returns a future, you get a future of a future.', kind: 'warn' },
      { node: 'compose', text: 'thenCompose is for functions that return a future: it waits for the inner one and gives a flat CompletableFuture<Price>.', kind: 'ok' },
      { node: 'use', text: 'The rest of the chain works with the price directly.', kind: 'ok' },
      { node: 'pool', text: 'thenApply is like map, thenCompose is like flatMap. Each stage runs when the previous one completes.', kind: 'tx' },
    ],
    outcome: { text: 'Flat CompletableFuture<Price>', ok: true, facts: [['thenApply', 'map: T → U'], ['thenCompose', 'flatMap: T → CF<U>']] },
    code: `CompletableFuture<Price> price =
    catalog.findProduct(id)                       // CF<Product>
        .thenCompose(p -> pricing.priceFor(p));  // CF<Price>, not CF<CF<Price>>`,
  },
  {
    id: 'parallel', label: 'Calls in parallel',
    intro: 'A dashboard needs orders (300 ms), invoices (200 ms) and messages (100 ms). They do not depend on each other.',
    nodes: [
      { id: 'start', label: 'start all three', sub: 'supplyAsync × 3' },
      { id: 'allof', label: 'allOf(a, b, c)', sub: 'completes when all do' },
      { id: 'join', label: 'join each result', sub: 'already complete' },
      { id: 'time', label: 'about 300 ms', sub: 'instead of 600 ms' },
      POOL,
    ],
    steps: [
      { node: 'start', text: 'Each call is started straight away on an executor, so all three run at the same time.' },
      { node: 'allof', text: 'allOf returns a future that completes when every input has completed. It holds no value itself (Void).' },
      { node: 'join', text: 'After it completes, join() on each original future returns immediately with its value.', kind: 'ok' },
      { node: 'time', text: 'The total is the slowest call, not the sum.', kind: 'ok' },
      { node: 'pool', text: 'If any input fails, allOf completes exceptionally too. anyOf completes with the first to finish.', kind: 'tx' },
    ],
    outcome: { text: '300 ms instead of 600 ms', ok: true, facts: [['allOf', 'CF<Void>, completes when all do'], ['Total time', 'the slowest call']] },
    code: `var orders   = CompletableFuture.supplyAsync(() -> orderClient.recent(user), io);
var invoices = CompletableFuture.supplyAsync(() -> billing.open(user), io);
var messages = CompletableFuture.supplyAsync(() -> inbox.unread(user), io);

Dashboard d = CompletableFuture.allOf(orders, invoices, messages)
    .thenApply(v -> new Dashboard(orders.join(), invoices.join(), messages.join()))
    .join();`,
  },
  {
    id: 'commonpool', label: 'Blocking work on the common pool',
    intro: 'A service calls supplyAsync(() -> httpClient.get(...)) without an executor, on a 4-core machine. 50 requests arrive at once.',
    nodes: [
      { id: 'default', label: 'no executor given', sub: 'ForkJoinPool.commonPool()' },
      { id: 'small', label: '3 worker threads', sub: 'cores − 1' },
      { id: 'blocked', label: 'all 3 blocked on HTTP', sub: '47 tasks waiting' },
      { id: 'others', label: 'parallel streams stall', sub: 'same shared pool' },
      POOL,
    ],
    steps: [
      { node: 'default', text: 'Async methods without an Executor argument run on ForkJoinPool.commonPool().' },
      { node: 'small', text: 'The common pool is sized for CPU work: usually one thread fewer than the number of cores.', kind: 'warn' },
      { node: 'blocked', text: 'Each blocking HTTP call holds a worker. With three workers, only three requests make progress; the rest queue.', kind: 'bad' },
      { node: 'others', text: 'Everything else in the JVM that uses the common pool, such as parallel streams, now waits behind slow HTTP calls.', kind: 'bad' },
      { node: 'pool', text: 'Pass an executor meant for blocking work to every async call that blocks: a bounded pool or virtual threads.', kind: 'tx' },
    ],
    outcome: { text: 'Common pool blocked by I/O', ok: false, facts: [['Default executor', 'ForkJoinPool.commonPool()'], ['Fix', 'pass an I/O executor']] },
    code: `// blocks the shared common pool
CompletableFuture.supplyAsync(() -> http.get(url));

// a dedicated executor for blocking calls
ExecutorService io = Executors.newVirtualThreadPerTaskExecutor();
CompletableFuture.supplyAsync(() -> http.get(url), io);`,
  },
  {
    id: 'errors', label: 'Handling failures',
    intro: 'The price call throws an exception. The chain has a fallback with exceptionally().',
    nodes: [
      { id: 'fail', label: 'priceFor() throws', sub: 'future fails' },
      { id: 'skip', label: 'thenApply skipped', sub: 'failure passes along' },
      { id: 'recover', label: 'exceptionally(e → cached)', sub: 'recovered' },
      { id: 'done', label: 'chain completes', sub: 'with the cached price' },
      POOL,
    ],
    steps: [
      { node: 'fail', text: 'The stage fails. The future now holds the exception instead of a value.', kind: 'warn' },
      { node: 'skip', text: 'Later stages like thenApply do not run; the failure travels down the chain, like an exception up a call stack.' },
      { node: 'recover', text: 'exceptionally() runs only on failure and replaces it with a value. handle() runs either way and sees both.', kind: 'ok' },
      { node: 'done', text: 'The chain ends normally with a fallback price.', kind: 'ok' },
      { node: 'pool', text: 'join() throws CompletionException and get() throws ExecutionException; the real exception is the cause.', kind: 'tx' },
    ],
    outcome: { text: 'Fallback value used', ok: true, facts: [['exceptionally', 'failure → value'], ['join()', 'wraps in CompletionException']] },
    code: `Price p = pricing.priceFor(sku)
    .thenApply(this::applyDiscount)              // skipped on failure
    .exceptionally(e -> cache.lastKnown(sku))   // runs only on failure
    .join();`,
  },
  {
    id: 'timeout', label: 'Timeouts',
    intro: 'A recommendations call sometimes takes 2 s. The page must render within 500 ms.',
    nodes: [
      { id: 'call', label: 'recommendations()', sub: 'slow today' },
      { id: 'timer', label: 'completeOnTimeout', sub: '500 ms' },
      { id: 'fallback', label: 'empty list', sub: 'page renders' },
      { id: 'late', label: 'real result arrives', sub: 'ignored' },
      POOL,
    ],
    steps: [
      { node: 'call', text: 'The call is started asynchronously.' },
      { node: 'timer', text: 'completeOnTimeout completes the future with a default value if it is not done in 500 ms. orTimeout fails it with TimeoutException instead.' },
      { node: 'fallback', text: 'After 500 ms the page continues with an empty recommendations block.', kind: 'ok' },
      { node: 'late', text: 'When the real answer arrives, the future is already complete, so it is ignored. The underlying call is not cancelled, so it still needs its own timeout.', kind: 'warn' },
      { node: 'pool', text: 'Timing out a future does not stop the work behind it. Set timeouts on the client too.', kind: 'tx' },
    ],
    outcome: { text: 'Fallback after 500 ms', ok: true, facts: [['completeOnTimeout', 'default value'], ['orTimeout', 'TimeoutException']] },
    code: `List<Product> recs = recommendations(user)
    .completeOnTimeout(List.of(), 500, TimeUnit.MILLISECONDS)
    .join();`,
  },
  {
    id: 'lost', label: 'Failures nobody sees',
    intro: 'An audit write is fired with runAsync(...).thenRun(...) and the returned future is not kept. The audit store rejects every write.',
    nodes: [
      { id: 'fire', label: 'runAsync(audit)', sub: 'future discarded' },
      { id: 'fail', label: 'audit throws', sub: 'stored in the future' },
      { id: 'nobody', label: 'no join, no handler', sub: 'nothing logged' },
      { id: 'weeks', label: 'weeks of missing audit', sub: 'found by accident' },
      POOL,
    ],
    steps: [
      { node: 'fire', text: 'The work is started and the future is thrown away.' },
      { node: 'fail', text: 'The audit call fails, and the exception is stored in the future.', kind: 'warn' },
      { node: 'nobody', text: 'Nobody calls join() and there is no exceptionally or whenComplete, so the failure is never seen.', kind: 'bad' },
      { node: 'weeks', text: 'The audit trail has been empty for weeks before anyone notices.', kind: 'bad' },
      { node: 'pool', text: 'Every fire-and-forget chain should end with a stage that logs and counts failures.', kind: 'tx' },
    ],
    outcome: { text: 'Failure never noticed', ok: false, facts: [['Exceptions', 'live in the future'], ['Fix', 'whenComplete / exceptionally that logs']] },
    code: `CompletableFuture.runAsync(() -> audit.write(event), io)
    .whenComplete((v, e) -> {
        if (e != null) { log.error("audit failed", e); auditFailures.increment(); }
    });`,
  },
];

export const lesson = {
  prefix: 'cf',
  description: 'CompletableFuture explained: supplyAsync and executors, thenApply versus thenCompose, running calls in parallel with allOf, exception handling with exceptionally and handle, completeOnTimeout and orTimeout, the common pool trap, and lost failures.',
  versions: ['Java 25'],
  basics: {
    what: [
      'A CompletableFuture is a value that will be available later, plus a way to say what should happen next when it arrives. It lets you start several pieces of work, combine their results, and handle failures, without blocking a thread at each step.',
      'It is the standard way in Java to run independent calls in parallel and compose asynchronous steps. Spring\'s @Async methods and many clients return it.',
    ],
    how: [
      'supplyAsync(supplier, executor) runs the supplier on the executor and returns a future of its result. Without an executor, it uses ForkJoinPool.commonPool().',
      'thenApply transforms the result, thenCompose chains another asynchronous call, thenCombine merges two futures, and thenAccept consumes the result.',
      'allOf waits for several futures; anyOf for the first. After allOf completes, join() on each input returns its value at once.',
      'If a stage throws, later stages are skipped and the failure is carried along. exceptionally recovers, handle and whenComplete see both outcomes.',
      'completeOnTimeout and orTimeout bound how long you wait. join() and get() block and wrap failures in CompletionException or ExecutionException.',
    ],
    terms: [
      ['supplyAsync / runAsync', 'Start work that returns a value / returns nothing.'],
      ['thenApply', 'Transform the result (map).'],
      ['thenCompose', 'Chain a call that returns a future (flatMap).'],
      ['thenCombine', 'Combine the results of two independent futures.'],
      ['allOf / anyOf', 'Wait for all / for the first of several futures.'],
      ['exceptionally / handle', 'Recover from a failure / handle success and failure together.'],
      ['Common pool', 'The JVM-wide ForkJoinPool used when no executor is given.'],
    ],
    example: {
      title: 'Smallest example',
      code: `ExecutorService io = Executors.newVirtualThreadPerTaskExecutor();

CompletableFuture<User> user   = CompletableFuture.supplyAsync(() -> users.find(id), io);
CompletableFuture<Cart> cart   = CompletableFuture.supplyAsync(() -> carts.find(id), io);

Checkout checkout = user.thenCombine(cart, Checkout::new)
    .orTimeout(1, TimeUnit.SECONDS)
    .exceptionally(e -> Checkout.unavailable())
    .join();`,
    },
    readMore: [
      { title: 'CompletableFuture', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/CompletableFuture.html', note: 'Java 25 API: every stage method, default executor, timeouts' },
      { title: 'ExecutorService', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ExecutorService.html', note: 'Java 25 API: executors to pass to async methods' },
    ],
  },
  sayIt: 'CompletableFuture lets me start work asynchronously and describe what happens next without blocking. I use thenApply to transform a result and thenCompose when the next step is itself asynchronous, thenCombine or allOf to run independent calls in parallel so the total time is the slowest call, and exceptionally or handle to recover from failures, which otherwise skip the rest of the chain. Without an executor, async methods use the common ForkJoinPool, which is small and shared, so blocking I/O always gets its own executor, often virtual threads. I bound waits with orTimeout or completeOnTimeout, remembering that this does not cancel the underlying call, and I never leave a chain without something that logs failures.',
  demoTitle: 'Follow the pipeline',
  demoIntro: 'Pick a scenario and step through how async stages run, combine and fail.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'CompletableFuture scenarios'),
  code: [
    {
      label: 'Executors',
      note: 'Blocking work needs its own executor.',
      bad: { title: 'Default common pool', code: `CompletableFuture.supplyAsync(() -> jdbc.query(sql));     // blocks a common pool worker` },
      good: { title: 'Dedicated executor', code: `CompletableFuture.supplyAsync(() -> jdbc.query(sql), dbExecutor);` },
    },
    {
      label: 'Parallel calls',
      note: 'Start everything first, then wait once.',
      bad: { title: 'Sequential by accident', code: `String a = CompletableFuture.supplyAsync(this::callA, io).join();   // waits
String b = CompletableFuture.supplyAsync(this::callB, io).join();   // then starts B` },
      good: { title: 'All started together', code: `var a = CompletableFuture.supplyAsync(this::callA, io);
var b = CompletableFuture.supplyAsync(this::callB, io);
Result r = a.thenCombine(b, Result::new).join();` },
    },
    {
      label: 'Cheat sheet',
      lang: 'text',
      code: `T → U                        thenApply
T → CompletableFuture<U>     thenCompose
T, U → V (two futures)       thenCombine
T → nothing                  thenAccept
wait for many                allOf (then join each), anyOf
failure → value              exceptionally
(value, error) → value       handle
side effect on either        whenComplete
bound the wait               orTimeout / completeOnTimeout
*Async variants              run the stage on an executor instead of the completing thread`,
    },
  ],
  misconceptions: [
    { wrong: 'supplyAsync without an executor creates a new thread.', right: 'It uses ForkJoinPool.commonPool(), a small pool shared by the whole JVM.' },
    { wrong: 'orTimeout cancels the slow work.', right: 'It only completes the future exceptionally. The underlying call keeps running unless it has its own timeout.' },
    { wrong: 'allOf returns all the results.', right: 'It returns CompletableFuture<Void>. Read each result from the original futures after it completes.' },
    { wrong: 'Exceptions in async stages are logged automatically.', right: 'They are stored in the future. If no stage handles them and nobody joins, they disappear.' },
    { wrong: 'thenApply runs on the executor given to supplyAsync.', right: 'Non-async stages run on whichever thread completes the previous stage, or on the caller if it is already complete. Use the *Async variants with an executor to control it.' },
  ],
  followUps: [
    { q: 'What is the difference between join() and get()?', a: 'Both block for the result. get() throws checked ExecutionException and InterruptedException; join() throws unchecked CompletionException. Both carry the original exception as the cause.' },
    { q: 'How does cancel() behave?', a: 'cancel completes the future with a CancellationException; it does not interrupt the thread doing the work. Dependent stages see the cancellation as a failure.' },
    { q: 'CompletableFuture or virtual threads?', a: 'With virtual threads, plain blocking code in parallel tasks is often simpler to read and debug. CompletableFuture is still useful for composing results, timeouts and fallbacks, and is the type many APIs return.' },
    { q: 'What is StructuredTaskScope?', a: 'A preview API (still preview in Java 25) for running subtasks as a unit: if one fails, the others are cancelled, and the scope waits for all before returning. It aims to make concurrent code as easy to reason about as sequential code.' },
    { q: 'How do you keep trace and security context in async stages?', a: 'Pass a context-aware executor, for example Spring\'s with a TaskDecorator, or wrap tasks with context propagation, so MDC and tracing data move to the thread that runs each stage.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `try {
    CompletableFuture.supplyAsync(() -> { throw new IllegalStateException("x"); }).join();
} catch (Exception e) {
    System.out.println(e.getClass().getSimpleName() + " / "
        + e.getCause().getClass().getSimpleName());
}`,
      options: ['IllegalStateException / null', 'ExecutionException / IllegalStateException', 'CompletionException / IllegalStateException', 'RuntimeException / IllegalStateException'],
      answer: 2,
      explain: 'join() wraps the failure in an unchecked CompletionException. get() would use ExecutionException.',
    },
    {
      q: 'What is printed?',
      code: `int r = CompletableFuture.supplyAsync(() -> 1 / 0)
    .exceptionally(e -> -1)
    .thenApply(x -> x * 10)
    .join();
System.out.println(r);`,
      options: ['-10', '-1', 'ArithmeticException', '0'],
      answer: 0,
      explain: 'The division fails, exceptionally recovers with -1, and the chain continues: -1 × 10.',
    },
    {
      q: 'What is printed?',
      code: `var a = CompletableFuture.supplyAsync(() -> "a");
var b = CompletableFuture.supplyAsync(() -> "b");
System.out.println(CompletableFuture.allOf(a, b).join());`,
      options: ['[a, b]', 'null', 'ab', 'a'],
      answer: 1,
      explain: 'allOf returns CompletableFuture<Void>, so join() returns null. Read a.join() and b.join() for the values.',
    },
  ],
  quiz: [
    {
      q: 'The next step returns CompletableFuture<Price>. Which method keeps the result flat?',
      options: ['thenApply', 'thenCompose', 'thenAccept', 'whenComplete'],
      answer: 1,
      explain: 'thenCompose flattens a function that returns a future. thenApply would give CompletableFuture<CompletableFuture<Price>>.',
    },
    {
      q: 'supplyAsync is called without an executor. Where does the task run?',
      options: ['A new platform thread', 'The calling thread', 'A virtual thread', 'ForkJoinPool.commonPool()'],
      answer: 3,
      explain: 'Async methods without an Executor use the common pool.',
    },
    {
      q: 'Three independent calls take 100, 200 and 300 ms. Started together and combined with allOf, how long does it take?',
      options: ['About 300 ms', 'About 600 ms', 'About 100 ms', 'About 200 ms'],
      answer: 0,
      explain: 'They run in parallel, so the total is the slowest call.',
    },
    {
      q: 'What does orTimeout(500, MILLISECONDS) do when the call takes 2 s?',
      options: ['Interrupts the thread doing the call', 'Returns null', 'Completes the future with a TimeoutException; the call keeps running', 'Retries the call'],
      answer: 2,
      explain: 'Only the future is completed. Stopping the actual work needs a timeout in the client.',
    },
    {
      q: 'Which method runs only when the previous stage failed and turns the failure into a value?',
      options: ['thenApply', 'exceptionally', 'thenCombine', 'thenRun'],
      answer: 1,
      explain: 'exceptionally is the catch block of a future chain. handle runs on both success and failure.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
