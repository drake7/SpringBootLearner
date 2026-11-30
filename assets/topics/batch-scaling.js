// Batch and file transfer: scaling Spring Batch. The demo follows a slow job through the scaling
// options: a multi-threaded step, its read and write bottleneck, partitioning, the connection
// pool limit, parallel steps, and remote processing.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const POOL = { id: 'pool', lane: 'side', label: 'Threads and connections', sub: 'TaskExecutor, DataSource pool' };

const SCENARIOS = [
  {
    id: 'multithread', label: 'Multi-threaded step',
    intro: 'A step enriches 2 million orders; the processor calls a pricing library that takes 5 ms per item. A TaskExecutor is added to the step.',
    nodes: [
      { id: 'read', label: 'main thread reads' },
      { id: 'process', label: 'workers process in parallel', sub: 'processor must be thread safe' },
      { id: 'write', label: 'main thread writes' },
      { id: 'faster', label: 'processing time divided' },
      POOL,
    ],
    steps: [
      { node: 'read', text: 'In Spring Batch 6, the step\'s main thread still reads items in order.' },
      { node: 'process', text: 'With a TaskExecutor, items are handed to worker threads, so the processor runs concurrently and must not share mutable state.', kind: 'warn' },
      { node: 'pool', text: 'Worker threads do not join the chunk transaction. A processor that needs a transaction must start its own.' },
      { node: 'write', text: 'The main thread writes the chunk, so the reader and writer need not be thread safe.' },
      { node: 'faster', text: 'For a slow processor this is the easiest speed-up. If reading or writing is the bottleneck, it does not help.', kind: 'ok' },
    ],
    outcome: { text: 'Processing runs in parallel', ok: true, facts: [['Concurrent', 'the processor'], ['Serial', 'read and write']] },
    code: `.<Order, PricedOrder>chunk(200).transactionManager(tx)
.reader(orderReader())
.processor(pricingProcessor())      // must be thread safe
.writer(orderWriter())
.taskExecutor(new SimpleAsyncTaskExecutor("batch-"))`,
  },
  {
    id: 'bottleneck', label: 'Reading is the bottleneck',
    intro: 'Adding 16 threads to an export step changes nothing. Profiling shows 90% of the time is in the database reader.',
    nodes: [
      { id: 'profile', label: 'reader: 90% of time' },
      { id: 'serial', label: 'one reader, one thread' },
      { id: 'idle', label: 'workers mostly idle' },
      { id: 'partition', label: 'split the data instead', sub: 'partitioning' },
      POOL,
    ],
    steps: [
      { node: 'profile', text: 'Measure first: where does the step spend its time?' },
      { node: 'serial', text: 'The reader runs on one thread and cannot go faster by adding processing threads.', kind: 'warn' },
      { node: 'pool', text: 'The 16 worker threads wait for items most of the time.', kind: 'bad' },
      { node: 'idle', text: 'Throughput is unchanged.', kind: 'bad' },
      { node: 'partition', text: 'To parallelise reading and writing too, split the input into independent ranges, each with its own reader and writer.', kind: 'ok' },
    ],
    outcome: { text: 'More threads, same speed', ok: false, facts: [['Rule', 'scale the bottleneck'], ['Next option', 'partitioning']] },
    code: `select count(*), min(id), max(id) from orders where status = 'NEW';   -- decide ranges`,
  },
  {
    id: 'partition', label: 'Partitioning',
    intro: 'The export is partitioned by id range into 8 partitions, run by 8 threads in one JVM.',
    nodes: [
      { id: 'manager', label: 'manager step', sub: 'Partitioner' },
      { id: 'ranges', label: '8 id ranges', sub: 'each in its own context' },
      { id: 'workers', label: '8 worker step executions', sub: 'own reader and writer' },
      { id: 'done', label: 'manager waits for all' },
      POOL,
    ],
    steps: [
      { node: 'manager', text: 'A Partitioner creates one ExecutionContext per partition, for example minId and maxId.' },
      { node: 'ranges', text: 'gridSize suggests how many partitions to create.' },
      { node: 'workers', text: 'Each partition runs the worker step with its own step-scoped reader and writer, reading only its range.', kind: 'ok' },
      { node: 'pool', text: 'A TaskExecutor runs the partitions in parallel threads, or remote workers run them in other processes.' },
      { node: 'done', text: 'Each partition is a separate step execution, so a failed partition can be restarted on its own.', kind: 'ok' },
    ],
    outcome: { text: 'Reads and writes in parallel', ok: true, facts: [['Unit', 'one step execution per partition'], ['Restart', 'per partition']] },
    code: `@Bean
Step exportManager(JobRepository repo, Step exportWorker, TaskExecutor batchExecutor) {
    return new StepBuilder("exportManager", repo)
        .partitioner("exportWorker", new IdRangePartitioner(jdbc))
        .step(exportWorker)
        .gridSize(8)
        .taskExecutor(batchExecutor)
        .build();
}`,
  },
  {
    id: 'connections', label: 'Not enough connections',
    intro: 'The partitioned step runs 16 partitions in parallel. The Hikari pool has the default maximum of 10 connections.',
    nodes: [
      { id: 'threads', label: '16 partitions running' },
      { id: 'wait', label: '6 wait for a connection' },
      { id: 'timeout', label: 'connection timeouts', sub: 'after 30 s' },
      { id: 'size', label: 'pool ≥ threads', sub: '+ job repository' },
      POOL,
    ],
    steps: [
      { node: 'threads', text: 'Each partition needs a connection for reading and another for its chunk transaction.' },
      { node: 'pool', text: 'Only 10 connections exist, also shared with the job repository updates.', kind: 'warn' },
      { node: 'wait', text: 'Several partitions block waiting for a free connection.', kind: 'bad' },
      { node: 'timeout', text: 'Some fail with connection timeouts, and the job is slower than with fewer threads.', kind: 'bad' },
      { node: 'size', text: 'Size the pool for the concurrency, or limit concurrency to what the database can handle. More threads than the database can serve only adds waiting.', kind: 'ok' },
    ],
    outcome: { text: 'Threads starved of connections', ok: false, facts: [['Rule', 'pool size ≥ parallel work'], ['Real limit', 'the database']] },
    code: `spring:
  datasource:
    hikari:
      maximum-pool-size: 24     # 8 partitions x 2 connections + job repository + headroom`,
  },
  {
    id: 'split', label: 'Independent steps in parallel',
    intro: 'A nightly job loads customers, products and prices from three separate files, then builds a report from all three.',
    nodes: [
      { id: 'split', label: 'split flow', sub: 'three flows at once' },
      { id: 'flows', label: 'customers | products | prices' },
      { id: 'join', label: 'wait for all three' },
      { id: 'report', label: 'report step' },
      POOL,
    ],
    steps: [
      { node: 'split', text: 'The three loads do not depend on each other.' },
      { node: 'flows', text: 'A split runs them as parallel flows on a TaskExecutor.', kind: 'ok' },
      { node: 'pool', text: 'Each flow uses its own thread and its own connections.' },
      { node: 'join', text: 'The job continues only when all flows have finished; if one fails, the job fails.' },
      { node: 'report', text: 'Total time becomes the slowest load plus the report, instead of the sum of all three.', kind: 'ok' },
    ],
    outcome: { text: 'Independent work overlaps', ok: true, facts: [['Use', 'split with flows'], ['Joins', 'before the next step']] },
    code: `Flow loads = new FlowBuilder<SimpleFlow>("loads")
    .split(batchExecutor)
    .add(flow(loadCustomers), flow(loadProducts), flow(loadPrices))
    .build();

return new JobBuilder("nightly", repo).start(loads).next(buildReport).end().build();`,
  },
  {
    id: 'remote', label: 'Beyond one machine',
    intro: 'Processing is CPU heavy (fraud scoring) and one machine is fully used. The team considers remote chunking and remote partitioning.',
    nodes: [
      { id: 'cpu', label: 'one JVM at 100% CPU' },
      { id: 'chunking', label: 'remote chunking', sub: 'send items to workers' },
      { id: 'partitioning', label: 'remote partitioning', sub: 'send ranges to workers' },
      { id: 'choose', label: 'prefer partitioning', sub: 'less traffic' },
      POOL,
    ],
    steps: [
      { node: 'cpu', text: 'Threads cannot help once all cores are busy.' },
      { node: 'chunking', text: 'Remote chunking: the manager reads and sends chunks of items over a message broker; workers process and write them.' },
      { node: 'partitioning', text: 'Remote partitioning: the manager sends only partition descriptions; each worker reads, processes and writes its own range.' },
      { node: 'pool', text: 'Both use Spring Batch Integration with a broker, and workers must share the job repository.' },
      { node: 'choose', text: 'Partitioning moves far less data over the network. Chunking fits when the input can only be read in one place.', kind: 'tx' },
    ],
    outcome: { text: 'Scale out with workers', ok: true, facts: [['Remote chunking', 'items travel'], ['Remote partitioning', 'only ranges travel']] },
    code: `// worker side of remote partitioning (Spring Batch Integration)
@Bean
Step worker(RemotePartitioningWorkerStepBuilderFactory factory) {
    return factory.get("worker")
        .inputChannel(requests)
        .<Txn, Score>chunk(500).transactionManager(tx)
        .reader(rangeReader()).processor(scorer()).writer(scoreWriter())
        .build();
}`,
  },
];

export const lesson = {
  prefix: 'bs',
  description: 'Scaling Spring Batch jobs: multi-threaded steps (parallel processing in Spring Batch 6), finding the bottleneck, partitioning by range with step-scoped readers, connection pool sizing, parallel flows with split, and remote chunking versus remote partitioning.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Batch 6.x'],
  basics: {
    what: [
      'Scaling a batch job means finishing the same work in less time by doing parts of it in parallel, on more threads or more machines.',
      'Spring Batch offers several techniques, each suited to a different bottleneck.',
    ],
    how: [
      'A multi-threaded step adds a TaskExecutor; in Spring Batch 6 the processor runs on worker threads while reading and writing stay on the main thread.',
      'Partitioning splits the input (for example by id range or file) into independent partitions, each processed by its own step execution with its own reader and writer, locally or on remote workers.',
      'Parallel steps (split flows) run independent steps at the same time.',
      'Remote chunking sends items to worker processes; remote partitioning sends only partition descriptions.',
      'Every parallel option needs enough database connections and a thread-safe design. Measure the bottleneck before choosing.',
    ],
    terms: [
      ['TaskExecutor', 'Spring\'s abstraction for running work on threads.'],
      ['Partitioner', 'Creates an ExecutionContext per partition.'],
      ['gridSize', 'The suggested number of partitions.'],
      ['Manager / worker', 'The step that splits work, and the steps that do it.'],
      ['Split flow', 'Running several flows of steps in parallel.'],
      ['Step scope', 'A bean created per step execution, able to read partition values.'],
    ],
    example: {
      title: 'Smallest example',
      code: `class IdRangePartitioner implements Partitioner {
    public Map<String, ExecutionContext> partition(int gridSize) {
        long min = 1, max = 2_000_000, size = (max - min) / gridSize + 1;
        Map<String, ExecutionContext> parts = new HashMap<>();
        for (int i = 0; i < gridSize; i++) {
            ExecutionContext ctx = new ExecutionContext();
            ctx.putLong("minId", min + i * size);
            ctx.putLong("maxId", Math.min(max, min + (i + 1) * size - 1));
            parts.put("partition" + i, ctx);
        }
        return parts;
    }
}`,
    },
    readMore: [
      { title: 'Scaling and parallel processing', url: 'https://docs.spring.io/spring-batch/reference/scalability.html', note: 'Spring Batch reference: multi-threaded steps, local chunking, partitioning' },
      { title: 'Late binding', url: 'https://docs.spring.io/spring-batch/reference/step/late-binding.html', note: 'Spring Batch reference: step scope and stepExecutionContext values' },
      { title: 'Spring Batch Integration', url: 'https://docs.spring.io/spring-batch/reference/spring-batch-integration.html', note: 'Spring Batch reference: remote chunking and partitioning' },
    ],
  },
  sayIt: 'I measure first, then scale the bottleneck. If the processor is slow, a multi-threaded step is the simplest option; in Spring Batch 6 the processor runs on worker threads while reading and writing stay on the main thread, so the processor must be thread safe and cannot rely on the chunk transaction. If reading or writing is the bottleneck, I partition: a Partitioner splits the input into ranges, and each partition runs as its own step execution with a step-scoped reader and writer, which also makes restart per partition. Independent steps can run in parallel with a split. Beyond one machine I prefer remote partitioning, where only range descriptions travel, over remote chunking, where items travel. In every case the connection pool must match the parallelism, because the database is usually the real limit.',
  demoTitle: 'Follow the scaling choice',
  demoIntro: 'Pick a scenario and step through where the work runs and what limits it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Batch scaling scenarios'),
  code: [
    {
      label: 'Worker reader',
      note: 'Step scope lets each partition read its own range.',
      code: `@Bean
@StepScope
JdbcCursorItemReader<Order> rangeReader(DataSource ds,
        @Value("#{stepExecutionContext['minId']}") long minId,
        @Value("#{stepExecutionContext['maxId']}") long maxId) {
    return new JdbcCursorItemReaderBuilder<Order>()
        .name("rangeReader")
        .dataSource(ds)
        .sql("select * from orders where id between ? and ? order by id")
        .queryArguments(minId, maxId)
        .rowMapper(new DataClassRowMapper<>(Order.class))
        .build();
}`,
    },
    {
      label: 'Thread safety',
      note: 'The processor is shared by all worker threads.',
      bad: { title: 'Shared mutable state', code: `class PricingProcessor implements ItemProcessor<Order, PricedOrder> {
    private final SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd");   // not thread safe
    private int count;                                                         // racy
    public PricedOrder process(Order o) { count++; ... }
}` },
      good: { title: 'Stateless', code: `class PricingProcessor implements ItemProcessor<Order, PricedOrder> {
    private static final DateTimeFormatter FMT = DateTimeFormatter.ISO_LOCAL_DATE;   // immutable
    public PricedOrder process(Order o) { return pricing.price(o); }                // no fields changed
}` },
    },
    {
      label: 'Choosing',
      lang: 'text',
      code: `Bottleneck                     Technique
slow processor                 multi-threaded step (or local chunking)
slow reader or writer          partitioning (local threads)
independent steps              split flow
one machine at full CPU        remote partitioning (or remote chunking)
the database itself            fewer, larger chunks; indexes; less parallelism`,
    },
  ],
  misconceptions: [
    { wrong: 'More threads always make a batch job faster.', right: 'Only if the bottleneck is parallelisable and the database and pools can keep up.' },
    { wrong: 'In a multi-threaded step every component must be thread safe.', right: 'In Spring Batch 6 the processor runs concurrently; the reader and writer run on the main thread.' },
    { wrong: 'Partitions share one reader.', right: 'Each partition has its own step-scoped reader and writer, reading only its range.' },
    { wrong: 'Remote chunking and remote partitioning move the same data.', right: 'Remote chunking sends every item over the broker; remote partitioning sends only partition descriptions.' },
    { wrong: 'Parallelism removes the need for restartability.', right: 'Each partition is a step execution that must still save state and be restartable.' },
  ],
  followUps: [
    { q: 'How do you choose partition boundaries?', a: 'Use ranges that give equal work, such as id ranges from min and max, or one partition per file. Skewed partitions leave threads idle while one runs long.' },
    { q: 'What is local chunking?', a: 'A Spring Batch 6 feature that processes whole chunks in parallel worker threads in the same JVM, with each worker managing the transaction around its chunk.' },
    { q: 'How does a multi-threaded step affect restart?', a: 'Items are processed out of order, so a precise restart position is harder to guarantee; partitioning keeps clean restart semantics per partition.' },
    { q: 'Can you partition by file?', a: 'Yes. MultiResourcePartitioner creates one partition per file matching a pattern, and each worker reads its file.' },
    { q: 'Would virtual threads help a batch job?', a: 'For processors that wait on I/O they let you use many concurrent tasks cheaply, but database pool size and the database still cap throughput.' },
  ],
  quiz: [
    {
      q: 'In a Spring Batch 6 multi-threaded step, which component runs on several threads at once?',
      options: ['The reader', 'The processor', 'The writer', 'The job repository'],
      answer: 1,
      explain: 'Reading and writing stay on the main thread; processing is distributed.',
    },
    {
      q: 'Reading from the database takes 90% of a step\'s time. Which technique helps most?',
      options: ['A bigger thread pool on the step', 'A larger chunk size only', 'More retries', 'Partitioning the input by range'],
      answer: 3,
      explain: 'Partitioning gives each range its own reader, so reading runs in parallel.',
    },
    {
      q: 'What does a Partitioner return?',
      options: ['One ExecutionContext per partition', 'A list of threads', 'The items to process', 'A transaction manager'],
      answer: 0,
      explain: 'Each context, such as minId and maxId, drives one worker step execution.',
    },
    {
      q: '16 partitions run in parallel with a pool of 10 connections. What happens?',
      options: ['The job runs 16 times faster', 'The pool grows automatically', 'Partitions wait for connections and may time out', 'Spring Batch reduces the grid size'],
      answer: 2,
      explain: 'Size the pool for the parallelism, or reduce parallelism.',
    },
    {
      q: 'Why is remote partitioning usually preferred over remote chunking?',
      options: ['It needs no broker', 'Only partition descriptions travel, not every item', 'It does not need a job repository', 'It is single threaded'],
      answer: 1,
      explain: 'Workers read their own data, which avoids sending all items through the broker.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
