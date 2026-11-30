// Batch and file transfer: restart, skip and retry. The demo follows a failing job: restarting from
// the saved position, a repository that saved nothing, skipping bad lines, retrying deadlocks,
// finding the bad item in a failed write, and duplicates from non-transactional writers.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CTX = { id: 'ctx', lane: 'side', label: 'ExecutionContext', sub: 'saved each commit' };

const SCENARIOS = [
  {
    id: 'resume', label: 'Restart from the saved position',
    intro: 'An import of 10,000 lines failed at line 3,650 because the database was briefly down. The operator restarts it with the same parameters.',
    nodes: [
      { id: 'failed', label: 'execution 1 FAILED', sub: '3,600 committed' },
      { id: 'restart', label: 'execution 2 starts', sub: 'same JobInstance' },
      { id: 'open', label: 'reader.open(context)', sub: 'skips 3,600 lines' },
      { id: 'finish', label: 'COMPLETED', sub: 'no duplicates' },
      CTX,
    ],
    steps: [
      { node: 'failed', text: 'Each commit stored the reader\'s position, so the last value saved is 3,600.' },
      { node: 'restart', text: 'Starting the job with the same identifying parameters creates a new execution of the same, failed instance.' },
      { node: 'ctx', text: 'Spring Batch loads the step\'s ExecutionContext from the last committed chunk.' },
      { node: 'open', text: 'The FlatFileItemReader reads its saved count and skips the lines already processed.', kind: 'ok' },
      { node: 'finish', text: 'Lines 3,601 to 10,000 are imported. No row is written twice.', kind: 'ok' },
    ],
    outcome: { text: 'Resumes where it stopped', ok: true, facts: [['Restart', 'same parameters, new execution'], ['Position', 'from the ExecutionContext']] },
    code: `# the context saved for the step, roughly
customerCsv.read.count = 3600`,
  },
  {
    id: 'resourceless', label: 'Nothing was saved',
    intro: 'A Spring Boot 4 service uses spring-boot-starter-batch only. After the same failure, the restart imports from line 1 again.',
    nodes: [
      { id: 'repo', label: 'resourceless repository', sub: 'the default' },
      { id: 'lost', label: 'no state survives' },
      { id: 'again', label: 'starts at line 1', sub: 'duplicates' },
      { id: 'jdbc', label: 'spring-boot-starter-batch-jdbc' },
      CTX,
    ],
    steps: [
      { node: 'repo', text: 'Spring Batch 6 uses a resourceless job repository unless you configure a JDBC or MongoDB one.' },
      { node: 'ctx', text: 'The step\'s progress lived only in memory and was lost when the process ended.', kind: 'bad' },
      { node: 'lost', text: 'The new process has no record of the failed instance or its position.', kind: 'bad' },
      { node: 'again', text: 'The import starts from the first line and inserts 3,600 duplicates, or fails on unique keys.', kind: 'bad' },
      { node: 'jdbc', text: 'Use spring-boot-starter-batch-jdbc so job metadata lives in the database and restart works.', kind: 'ok' },
    ],
    outcome: { text: 'Restart starts from scratch', ok: false, facts: [['Default repo', 'resourceless'], ['For restart', 'JDBC job repository']] },
    code: `<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-batch-jdbc</artifactId>
</dependency>`,
  },
  {
    id: 'skip', label: 'Skipping bad lines',
    intro: 'The vendor file has a few malformed lines. The step is fault tolerant and skips FlatFileParseException up to 10 times.',
    nodes: [
      { id: 'bad', label: 'line 812 malformed' },
      { id: 'skip', label: 'skipped, counted', sub: '1 of 10' },
      { id: 'listener', label: 'SkipListener', sub: 'error table' },
      { id: 'limit', label: '11th skip fails the step' },
      CTX,
    ],
    steps: [
      { node: 'bad', text: 'The reader throws FlatFileParseException for line 812.' },
      { node: 'skip', text: 'Because that exception is skippable, the step skips the line and carries on.', kind: 'ok' },
      { node: 'listener', text: 'A SkipListener records the line and the reason in an error table for someone to fix.', kind: 'ok' },
      { node: 'ctx', text: 'Skip counts for read, process and write are stored with the step execution.' },
      { node: 'limit', text: 'The limit applies across all skips; the eleventh skippable error fails the step, so a broken file cannot pass silently.', kind: 'tx' },
    ],
    outcome: { text: 'Bad lines skipped and recorded', ok: true, facts: [['Skip', 'specific exceptions only'], ['Limit', 'fails on limit + 1']] },
    code: `.<VendorLine, Vendor>chunk(100).transactionManager(tx)
.reader(vendorReader()).writer(vendorWriter())
.faultTolerant()
.skipPolicy(new LimitCheckingExceptionHierarchySkipPolicy(Set.of(FlatFileParseException.class), 10))
.skipListener(new ErrorTableSkipListener(jdbc))`,
  },
  {
    id: 'retry', label: 'Retrying a deadlock',
    intro: 'Writes occasionally fail with DeadlockLoserDataAccessException when another job updates the same rows.',
    nodes: [
      { id: 'deadlock', label: 'write hits a deadlock' },
      { id: 'rollback', label: 'chunk rolled back' },
      { id: 'again', label: 'retried', sub: 'up to 3 times' },
      { id: 'ok', label: 'succeeds on retry 2' },
      CTX,
    ],
    steps: [
      { node: 'deadlock', text: 'The database chose this transaction as the deadlock victim. Trying again will probably work.' },
      { node: 'rollback', text: 'The chunk\'s transaction is rolled back first.' },
      { node: 'again', text: 'A retry policy for this exception makes the step write the same items again, without rereading them.', kind: 'ok' },
      { node: 'ctx', text: 'The reader position is unaffected, because the items are already held by the step.' },
      { node: 'ok', text: 'Retry suits transient errors; skip suits bad data. Never retry a parse error: it fails the same way every time.', kind: 'tx' },
    ],
    outcome: { text: 'Transient error retried', ok: true, facts: [['Retry', 'transient errors'], ['Skip', 'bad data']] },
    code: `.faultTolerant()
.retryPolicy(RetryPolicy.builder()
    .maxRetries(3)
    .includes(Set.of(DeadlockLoserDataAccessException.class))
    .build())`,
  },
  {
    id: 'scan', label: 'Which item broke the write?',
    intro: 'A chunk of 100 fails in the writer with a skippable DataIntegrityViolationException. Only one of the 100 rows is bad.',
    nodes: [
      { id: 'fail', label: 'write(100 items) fails' },
      { id: 'rollback', label: 'chunk rolled back' },
      { id: 'onebyone', label: 'rewrite one item per transaction' },
      { id: 'found', label: 'bad item skipped', sub: '99 written' },
      CTX,
    ],
    steps: [
      { node: 'fail', text: 'The writer gets the whole list, so the exception does not say which item was bad.' },
      { node: 'rollback', text: 'The chunk transaction rolls back.' },
      { node: 'onebyone', text: 'Spring Batch then writes the items again one at a time, each in its own transaction, to isolate the failure.', kind: 'warn' },
      { node: 'ctx', text: 'This "scan" is slower, and the writer and processor may run more than once for the same items.' },
      { node: 'found', text: 'The single bad item is skipped and 99 are written. Writers and processors must therefore be safe to repeat.', kind: 'tx' },
    ],
    outcome: { text: 'Bad item isolated by rewriting one by one', ok: true, facts: [['Cost', 'one transaction per item during scan'], ['Requires', 'repeatable processor and writer']] },
    code: `// keep processors free of side effects: they may run again during a scan
ItemProcessor<Order, Invoice> processor = order -> Invoice.from(order);   // pure`,
  },
  {
    id: 'external', label: 'Writing outside the transaction',
    intro: 'A step\'s writer calls a partner REST API for each chunk. The process is killed after the call but before the chunk commits.',
    nodes: [
      { id: 'call', label: 'partner API called', sub: 'not transactional' },
      { id: 'crash', label: 'crash before commit' },
      { id: 'restart', label: 'restart repeats the chunk' },
      { id: 'dupe', label: 'partner receives it twice' },
      CTX,
    ],
    steps: [
      { node: 'call', text: 'The database transaction cannot undo a call to another system.' },
      { node: 'crash', text: 'The process dies before the chunk\'s commit.', kind: 'warn' },
      { node: 'ctx', text: 'The saved position still points before this chunk.' },
      { node: 'restart', text: 'On restart the chunk is read, processed and written again.', kind: 'warn' },
      { node: 'dupe', text: 'The partner gets the same records twice. Send an idempotency key per record (for example the record id) so repeats are harmless.', kind: 'bad' },
    ],
    outcome: { text: 'Duplicates at the partner', ok: false, facts: [['Guarantee', 'at-least-once for external writes'], ['Fix', 'idempotent writes, keys']] },
    code: `partner.post(record, Map.of("Idempotency-Key", "invoice-" + record.id()));`,
  },
];

export const lesson = {
  prefix: 'br',
  description: 'Spring Batch restart, skip and retry explained: ExecutionContext and restart position, the resourceless default repository in Spring Batch 6, skip policies and limits, retry for transient errors, chunk scanning to find bad items, and idempotent writers.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Batch 6.x'],
  basics: {
    what: [
      'Batch jobs fail: files contain bad lines, databases deadlock, networks drop. Spring Batch lets a job restart where it stopped, skip bad records, and retry transient errors.',
      'Getting these right is the difference between a job someone can rerun safely at 3 a.m. and one that duplicates or loses data.',
    ],
    how: [
      'Readers and writers that implement ItemStream save their position in the step\'s ExecutionContext before each commit. Restarting the same job instance restores it.',
      'Restart needs a persistent JobRepository (JDBC or MongoDB). Spring Batch 6\'s default repository is resourceless and keeps nothing.',
      'A fault-tolerant step can skip chosen exceptions up to a limit, and retry chosen exceptions a number of times. Skip bad data; retry transient errors.',
      'When a write fails with a skippable error, Spring Batch rolls back and rewrites the chunk one item at a time to find the bad item, so processors and writers must be safe to repeat.',
      'Anything written outside the chunk transaction, such as calls to other systems, may happen twice after a restart, so make it idempotent.',
    ],
    terms: [
      ['ItemStream', 'Interface with open, update and close for saving reader or writer state.'],
      ['ExecutionContext', 'Key-value state saved with a step or job execution.'],
      ['Fault tolerant', 'A step configured with skip and retry rules.'],
      ['Skip limit', 'How many skips are allowed before the step fails.'],
      ['Retry policy', 'Which exceptions to retry and how often.'],
      ['Scan', 'Rewriting a failed chunk item by item to find the culprit.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Bean
Step importVendors(JobRepository repo, PlatformTransactionManager tx) {
    return new StepBuilder("importVendors", repo)
        .<VendorLine, Vendor>chunk(200).transactionManager(tx)
        .reader(vendorReader())          // a named, restartable reader
        .processor(this::toVendor)
        .writer(vendorWriter())
        .faultTolerant()
        .skipPolicy(new LimitCheckingExceptionHierarchySkipPolicy(Set.of(FlatFileParseException.class), 20))
        .retryPolicy(RetryPolicy.builder().maxRetries(3)
            .includes(Set.of(TransientDataAccessException.class)).build())
        .build();
}`,
    },
    readMore: [
      { title: 'Configuring skip logic', url: 'https://docs.spring.io/spring-batch/reference/step/chunk-oriented-processing/configuring-skip.html', note: 'Spring Batch reference: skip policies and limits' },
      { title: 'Configuring retry logic', url: 'https://docs.spring.io/spring-batch/reference/step/chunk-oriented-processing/retry-logic.html', note: 'Spring Batch reference: retry policies' },
      { title: 'ItemStream', url: 'https://docs.spring.io/spring-batch/reference/readers-and-writers/item-stream.html', note: 'Spring Batch reference: saving state for restart' },
      { title: 'Configuring the job repository', url: 'https://docs.spring.io/spring-batch/reference/job/configuring-infrastructure.html', note: 'Spring Batch reference: resourceless, JDBC and MongoDB repositories' },
    ],
  },
  sayIt: 'Restart in Spring Batch works because stateful readers and writers implement ItemStream and save their position in the step ExecutionContext before every chunk commit; running the same job instance again restores that position. That requires a persistent repository, and in Spring Batch 6 the default is resourceless, so in Boot I add the batch JDBC starter. For bad data I make the step fault tolerant and skip only specific exceptions, with a limit and a SkipListener that records the rejects, so a broken file fails instead of passing quietly. For transient errors like deadlocks I retry a few times. When a skippable error happens in the writer, Spring Batch rolls back and rewrites the chunk item by item to find the bad one, so processors and writers must be repeatable. Anything outside the chunk transaction, like a partner API, may see duplicates after a restart, so I send idempotency keys.',
  demoTitle: 'Follow the failure',
  demoIntro: 'Pick a scenario and step through what Spring Batch saves, skips, retries and repeats.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Restart, skip and retry scenarios'),
  code: [
    {
      label: 'Custom reader',
      note: 'A reader without saved state restarts from the beginning.',
      bad: { title: 'Plain ItemReader', code: `class ApiPageReader implements ItemReader<Order> {
    private int page = 0;            // lost on restart
    public Order read() { ... }
}` },
      good: { title: 'ItemStream with saved state', code: `class ApiPageReader implements ItemStreamReader<Order> {
    private int page;
    public void open(ExecutionContext ctx) { page = ctx.getInt("apiPage.page", 0); }
    public void update(ExecutionContext ctx) { ctx.putInt("apiPage.page", page); }   // before each commit
    public Order read() { ... }
}` },
    },
    {
      label: 'Recording skips',
      code: `class ErrorTableSkipListener implements SkipListener<VendorLine, Vendor> {
    private final JdbcClient jdbc;
    ErrorTableSkipListener(JdbcClient jdbc) { this.jdbc = jdbc; }

    @Override public void onSkipInRead(Throwable t) {
        jdbc.sql("insert into import_errors(phase, message) values ('read', ?)")
            .param(t.getMessage()).update();
    }
    @Override public void onSkipInWrite(Vendor item, Throwable t) {
        jdbc.sql("insert into import_errors(phase, item_id, message) values ('write', ?, ?)")
            .params(item.id(), t.getMessage()).update();
    }
}`,
    },
    {
      label: 'Decision guide',
      lang: 'text',
      code: `Error                                   Action
Malformed line, failed validation       skip (with a limit) and record
Deadlock, lock timeout, brief outage    retry a few times
Database down for minutes               fail the job, restart later
Bug in your code                        fail, fix, restart
External write after a crash            make it idempotent`,
    },
  ],
  misconceptions: [
    { wrong: 'Restart reruns the whole job.', right: 'It resumes from the last committed chunk of the failed step; completed steps are not repeated by default.' },
    { wrong: 'Skipping Exception.class makes jobs robust.', right: 'It hides bugs and real outages as "skips". Skip only specific data errors.' },
    { wrong: 'Retry and skip are interchangeable.', right: 'Retry is for errors that may succeed next time; skip is for items that will always fail.' },
    { wrong: 'A processor runs exactly once per item.', right: 'During retries and write scans, processing can be repeated, so it must not have side effects.' },
    { wrong: 'Restart works with any custom reader.', right: 'Only if it saves and restores its position through ItemStream.' },
  ],
  followUps: [
    { q: 'How do you stop a running job gracefully?', a: 'With JobOperator.stop(executionId): the step finishes its current chunk and ends as STOPPED, which can be restarted later.' },
    { q: 'Can a completed step be rerun on restart?', a: 'Not by default. allowStartIfComplete(true) makes a step run again on every restart, useful for set-up steps.' },
    { q: 'What happens if the process is killed with kill -9?', a: 'The execution stays STARTED in the repository. An operator must mark it FAILED (JobOperator or repository update) before restarting.' },
    { q: 'How do you keep a list of rejected records?', a: 'Use a SkipListener to write each skipped item and its error to a table or file, and alert on the skip count.' },
    { q: 'Should the job repository share the business database?', a: 'Often yes, so job metadata and business data can commit in one transaction. With separate databases, a crash between the two commits can leave them inconsistent.' },
  ],
  review: [
    {
      title: 'Restart imported everything twice',
      brief: 'After a failed nightly import, the operator restarted it. The restart began from the first line and duplicated 40,000 customers.',
      evidence: [
        { label: 'pom.xml', lang: 'text', code: `<artifactId>spring-boot-starter-batch</artifactId>
<artifactId>spring-boot-starter-data-jpa</artifactId>` },
        { label: 'Log', lang: 'log', code: `Job: [importJob] launched with parameters: [{businessDate=2026-11-29}]
Step: [importCustomers] executed ... read=40000 write=40000   (restart)
No previous execution found for importJob` },
      ],
      diagnosis: {
        prompt: 'Why did restart start over?',
        options: [
          { text: 'Only the core batch starter is present, so the job repository is resourceless. No execution or position was stored, so the "restart" was treated as a new run.', points: 50, why: 'Right. "No previous execution found" is the clue.' },
          { text: 'The parameters were different.', points: 15, why: 'businessDate is the same.' },
          { text: 'The reader has saveState disabled.', points: 25, why: 'Possible in general, but then the previous execution would still be found.' },
          { text: 'JPA cleared the tables.', points: 0, why: 'Unrelated.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Use spring-boot-starter-batch-jdbc so job metadata is stored, and make the writer idempotent (upsert by customer id) as a second line of defence.', points: 50, why: 'Best. Restart works and duplicates cannot happen even if it fails again.' },
          { text: 'Delete the imported rows before each run.', points: 15, why: 'Throws away good work and can delete real data.' },
          { text: 'Never restart; always rerun manually.', points: 5, why: 'Same duplication problem.' },
          { text: 'Add a unique constraint only.', points: 30, why: 'Prevents duplicates but the restart then fails on every row.' },
        ],
      },
      explain: 'Restart needs persisted job metadata, and writers should be safe to repeat.',
    },
    {
      title: 'Restartable job ignores its position',
      brief: 'A job that pages through a partner API was restarted after failing on page 140 of 200. It fetched from page 1 again.',
      evidence: [
        { label: 'PartnerOrderReader.java', code: `@Component
class PartnerOrderReader implements ItemReader<Order> {
  private int page = 0;
  private Iterator<Order> current = Collections.emptyIterator();
  public Order read() {
    if (!current.hasNext()) current = client.page(page++).iterator();
    return current.hasNext() ? current.next() : null;
  }
}` },
        { label: 'Repository', lang: 'text', code: `BATCH_STEP_EXECUTION_CONTEXT for importPartnerOrders:
{"batch.taskletType": "...", "batch.stepType": "..."}    (no reader keys)` },
      ],
      diagnosis: {
        prompt: 'Why did it start from page 1?',
        options: [
          { text: 'The reader is a plain ItemReader, not an ItemStream, so it never saved its page in the ExecutionContext. A new instance starts at page 0.', points: 50, why: 'Right. The saved context has no reader keys.' },
          { text: 'The job repository is resourceless.', points: 15, why: 'The context table exists and has data, so it is a JDBC repository.' },
          { text: 'The partner API reset its pages.', points: 5, why: 'The reader asked for page 0.' },
          { text: 'The chunk size was too large.', points: 0, why: 'Unrelated to restart position.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Implement ItemStreamReader: restore the page in open() and save it in update(), and make the bean @StepScope so each execution gets fresh state.', points: 50, why: 'Best. Restart resumes at the saved page.' },
          { text: 'Store the page in a static field.', points: 5, why: 'Lost on process restart and shared between executions.' },
          { text: 'Write the page to a log and edit code on restart.', points: 0, why: 'Manual and error prone.' },
          { text: 'Make the step allowStartIfComplete.', points: 10, why: 'Controls rerunning completed steps, not position.' },
        ],
      },
      explain: 'Only ItemStream components take part in restart.',
    },
    {
      title: 'Job completed but 30% of records are missing',
      brief: 'A vendor import reports COMPLETED every night. Finance finds that about 30% of invoices never arrived.',
      evidence: [
        { label: 'Step config', code: `.faultTolerant()
.skip(Exception.class)
.skipLimit(Integer.MAX_VALUE)` },
        { label: 'Step execution', lang: 'text', code: `status=COMPLETED read=12000 write=8400 read_skip=0 process_skip=3600 write_skip=0` },
      ],
      diagnosis: {
        prompt: 'What is going wrong?',
        options: [
          { text: 'Every exception is skippable with no real limit, so a processing bug affecting 30% of items is silently skipped and the job still completes.', points: 50, why: 'Right. 3,600 process skips with status COMPLETED.' },
          { text: 'The writer drops items.', points: 10, why: 'write_skip is 0; the losses are in processing.' },
          { text: 'The reader is not restartable.', points: 5, why: 'The job did not restart.' },
          { text: 'The chunk size is too small.', points: 0, why: 'Unrelated.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Skip only specific data exceptions with a small limit, record skips with a SkipListener, and fail or alert when skips exceed a threshold (for example a custom exit status).', points: 50, why: 'Best. Data problems are visible and bugs fail loudly.' },
          { text: 'Remove skip entirely.', points: 25, why: 'Safe but one bad line now stops the whole import.' },
          { text: 'Lower the limit to 5,000.', points: 10, why: 'Still hides most of the problem.' },
          { text: 'Rerun the job twice.', points: 0, why: 'The same items fail the same way.' },
        ],
      },
      explain: 'Skips are data loss by design. Keep them narrow, recorded and alerted on.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
