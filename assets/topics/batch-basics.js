// Batch and file transfer: Spring Batch basics. The demo follows a job through its steps: a chunk
// being read, processed and written, a failure mid-run, a tasklet step, job parameters and job
// instances, Spring Boot starting jobs, and filtering items in a processor.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const REPO = { id: 'repo', lane: 'side', label: 'JobRepository', sub: 'executions, counts, state' };

const SCENARIOS = [
  {
    id: 'chunk', label: 'One chunk',
    intro: 'A step imports customers from a CSV file into a database with chunk size 100.',
    nodes: [
      { id: 'read', label: 'read 100 items', sub: 'one at a time' },
      { id: 'process', label: 'process each', sub: 'validate, map' },
      { id: 'write', label: 'write 100 together', sub: 'one batch insert' },
      { id: 'commit', label: 'commit', sub: 'then next chunk' },
      REPO,
    ],
    steps: [
      { node: 'read', text: 'The ItemReader returns one line at a time, mapped to a Customer, until 100 items are collected.' },
      { node: 'process', text: 'The optional ItemProcessor transforms or validates each item.' },
      { node: 'write', text: 'The ItemWriter receives the whole chunk and writes it in one go, for example a JDBC batch insert.' },
      { node: 'repo', text: 'Before the commit, the step stores its progress: read and write counts and the reader\'s position.' },
      { node: 'commit', text: 'The transaction commits the data and the progress together. Then the next chunk starts.', kind: 'ok' },
    ],
    outcome: { text: 'Read, process, write, commit per chunk', ok: true, facts: [['Transaction', 'one per chunk'], ['Chunk size', 'items per commit']] },
    code: `@Bean
Step importCustomers(JobRepository repo, PlatformTransactionManager tx) {
    return new StepBuilder("importCustomers", repo)
        .<CustomerLine, Customer>chunk(100).transactionManager(tx)
        .reader(csvReader())
        .processor(this::toCustomer)
        .writer(jdbcWriter())
        .build();
}`,
  },
  {
    id: 'failure', label: 'Failure in the middle',
    intro: 'The same step fails on chunk 37 because the database rejects a row. 3,600 customers were already written.',
    nodes: [
      { id: 'done', label: 'chunks 1 to 36', sub: 'committed' },
      { id: 'fail', label: 'chunk 37 fails', sub: 'rolled back' },
      { id: 'status', label: 'step and job FAILED' },
      { id: 'restart', label: 'restart later', sub: 'continues at chunk 37' },
      REPO,
    ],
    steps: [
      { node: 'done', text: 'Earlier chunks committed and stay in the database.' },
      { node: 'fail', text: 'The failing chunk\'s transaction rolls back, so none of its 100 rows are written.', kind: 'warn' },
      { node: 'repo', text: 'The repository still holds the last committed position: 3,600 items read.' },
      { node: 'status', text: 'The step and the job end with status FAILED.', kind: 'bad' },
      { node: 'restart', text: 'After fixing the data, running the same job instance again resumes from the saved position instead of starting over.', kind: 'ok' },
    ],
    outcome: { text: 'Only the failing chunk is lost', ok: true, facts: [['Committed', 'all earlier chunks'], ['Restart', 'from the last commit']] },
    code: `select step_name, status, read_count, write_count, commit_count
from batch_step_execution
where job_execution_id = 42;    -- FAILED, 3600, 3600, 36`,
  },
  {
    id: 'tasklet', label: 'A tasklet step',
    intro: 'Before the import, the job must empty a staging table. There are no items to read, just one action.',
    nodes: [
      { id: 'step', label: 'tasklet step' },
      { id: 'run', label: 'execute() once', sub: 'truncate staging' },
      { id: 'finished', label: 'RepeatStatus.FINISHED' },
      { id: 'next', label: 'next step: import' },
      REPO,
    ],
    steps: [
      { node: 'step', text: 'Not every step deals with items. A tasklet step runs a single piece of code.' },
      { node: 'run', text: 'The Tasklet\'s execute method runs inside a transaction.' },
      { node: 'finished', text: 'Returning FINISHED ends the step. CONTINUABLE would call it again, for work done in rounds.' },
      { node: 'repo', text: 'The step\'s status is recorded like any other step.' },
      { node: 'next', text: 'The job moves on to the chunk step. Use tasklets for clean-up, file moves or stored procedures.', kind: 'ok' },
    ],
    outcome: { text: 'Single action as a step', ok: true, facts: [['Tasklet', 'one action'], ['Chunk step', 'many items']] },
    code: `@Bean
Step clearStaging(JobRepository repo, PlatformTransactionManager tx, JdbcClient jdbc) {
    return new StepBuilder("clearStaging", repo)
        .tasklet((contribution, context) -> {
            jdbc.sql("truncate table customer_staging").update();
            return RepeatStatus.FINISHED;
        }, tx)
        .build();
}`,
  },
  {
    id: 'params', label: 'Running the job again',
    intro: 'The import job ran successfully with file=customers.csv. The next night the scheduler starts it with exactly the same parameters.',
    nodes: [
      { id: 'instance', label: 'JobInstance', sub: 'name + identifying params' },
      { id: 'found', label: 'already COMPLETED' },
      { id: 'refused', label: 'JobInstanceAlreadyCompleteException' },
      { id: 'fix', label: 'add a date parameter', sub: 'or an incrementer' },
      REPO,
    ],
    steps: [
      { node: 'instance', text: 'A job instance is identified by the job name plus its identifying parameters. Each run attempt is a job execution of that instance.' },
      { node: 'repo', text: 'The repository finds a completed instance with the same identity.', kind: 'warn' },
      { node: 'found', text: 'Spring Batch will not run a completed instance again; that protects against processing the same data twice.' },
      { node: 'refused', text: 'The launch fails with JobInstanceAlreadyCompleteException.', kind: 'bad' },
      { node: 'fix', text: 'Make each logical run distinct, for example with a businessDate parameter, or let a JobParametersIncrementer add one.', kind: 'ok' },
    ],
    outcome: { text: 'Completed instance cannot rerun', ok: false, facts: [['Identity', 'job name + identifying parameters'], ['New run', 'new parameter value']] },
    code: `JobParameters params = new JobParametersBuilder()
    .addLocalDate("businessDate", LocalDate.now())        // identifying
    .addString("file", "customers.csv", false)            // non-identifying
    .toJobParameters();`,
  },
  {
    id: 'boot', label: 'Spring Boot starts the job',
    intro: 'A Spring Boot application defines two jobs. It is started with java -jar app.jar --businessDate=2026-11-30.',
    nodes: [
      { id: 'startup', label: 'application starts' },
      { id: 'which', label: 'two jobs found', sub: 'which one?' },
      { id: 'args', label: '--businessDate', sub: 'becomes a property' },
      { id: 'fix', label: 'spring.batch.job.name', sub: 'and plain key=value args' },
      REPO,
    ],
    steps: [
      { node: 'startup', text: 'By default (spring.batch.job.enabled=true) Spring Boot runs a job at startup.' },
      { node: 'which', text: 'With more than one Job bean, set spring.batch.job.name to choose which one runs.', kind: 'warn' },
      { node: 'args', text: 'Arguments starting with -- are Spring properties, not job parameters, so businessDate never reaches the job.', kind: 'bad' },
      { node: 'repo', text: 'Without the parameter, the job may reuse an old instance identity or fail validation.' },
      { node: 'fix', text: 'Pass job parameters as businessDate=2026-11-30 without the dashes, and name the job explicitly.', kind: 'ok' },
    ],
    outcome: { text: 'Parameters passed the wrong way', ok: false, facts: [['Job parameter', 'key=value'], ['Spring property', '--key=value']] },
    code: `java -jar app.jar --spring.batch.job.name=importCustomers businessDate=2026-11-30,java.time.LocalDate`,
  },
  {
    id: 'filter', label: 'Filtering in the processor',
    intro: 'Some CSV lines are test accounts that must not be imported. The processor returns null for them.',
    nodes: [
      { id: 'read', label: 'line read' },
      { id: 'null', label: 'processor returns null' },
      { id: 'skipwrite', label: 'not passed to the writer' },
      { id: 'counted', label: 'filter count + 1' },
      REPO,
    ],
    steps: [
      { node: 'read', text: 'The reader returns a test account line like any other.' },
      { node: 'null', text: 'Returning null from an ItemProcessor means "drop this item".' },
      { node: 'skipwrite', text: 'The item is left out of the chunk handed to the writer. No error, no skip.', kind: 'ok' },
      { node: 'repo', text: 'The step execution records it in its filter count, separate from skips.' },
      { node: 'counted', text: 'Read count = write count + filter count + skips, which is a good sanity check after each run.', kind: 'tx' },
    ],
    outcome: { text: 'Item filtered, not failed', ok: true, facts: [['Filter', 'processor returns null'], ['Recorded as', 'filter count']] },
    code: `ItemProcessor<CustomerLine, Customer> processor = line ->
    line.email().endsWith("@test.example") ? null : Customer.from(line);`,
  },
];

export const lesson = {
  prefix: 'bj',
  description: 'Spring Batch 6 basics with Spring Boot 4: jobs, steps, chunk-oriented processing, ItemReader, ItemProcessor and ItemWriter, the JobRepository, job instances and parameters, tasklets, failures and restart position, and running jobs at startup.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Batch 6.x'],
  basics: {
    what: [
      'Spring Batch is a framework for jobs that process large amounts of data without a user waiting: nightly imports, exports, reconciliations and file processing.',
      'It gives you transactions per chunk, progress tracking, restart after failure, skip and retry, and scaling, so you only write the business logic.',
    ],
    how: [
      'A Job is a sequence of Steps. A chunk-oriented step reads items one by one, processes them, and writes them in chunks, committing one transaction per chunk.',
      'A tasklet step runs a single action instead, such as deleting a temp file or truncating a table.',
      'The JobRepository records every job instance, execution and step execution, with counts and saved state. A JDBC (or MongoDB) repository is needed for restart; the default in Spring Batch 6 keeps nothing.',
      'A job instance is identified by the job name and its identifying parameters. A completed instance cannot be run again.',
      'With Spring Boot, add spring-boot-starter-batch-jdbc for a database-backed repository; Boot runs a job at startup unless spring.batch.job.enabled=false.',
    ],
    terms: [
      ['Job', 'The whole batch process, made of steps.'],
      ['Step', 'One phase of a job: chunk-oriented or a tasklet.'],
      ['Chunk', 'A group of items written and committed together.'],
      ['JobInstance', 'One logical run: job name + identifying parameters.'],
      ['JobExecution', 'One attempt to run a job instance.'],
      ['ExecutionContext', 'Saved key-value state used to restart where a step stopped.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Configuration
class ImportJobConfig {
    @Bean
    Job importJob(JobRepository repo, Step clearStaging, Step importCustomers) {
        return new JobBuilder("importJob", repo)
            .start(clearStaging)
            .next(importCustomers)
            .build();
    }

    @Bean
    FlatFileItemReader<CustomerLine> csvReader(@Value("#{jobParameters['file']}") Resource file) { ... }
}`,
    },
    readMore: [
      { title: 'Spring Batch reference', url: 'https://docs.spring.io/spring-batch/reference/', note: 'Spring Batch reference: domain language, jobs and steps' },
      { title: 'Chunk-oriented processing', url: 'https://docs.spring.io/spring-batch/reference/step/chunk-oriented-processing.html', note: 'Spring Batch reference: read, process, write and commit' },
      { title: 'Batch applications', url: 'https://docs.spring.io/spring-boot/how-to/batch.html', note: 'Spring Boot how-to: data source, running from the command line, restart' },
    ],
  },
  sayIt: 'Spring Batch structures a batch process as a Job made of Steps. A chunk-oriented step reads items one at a time, optionally processes each, and writes them in chunks, with one transaction per chunk, so a failure only rolls back the current chunk. A tasklet step runs a single action. The JobRepository records job instances, executions, step counts and each reader\'s saved position, which is what makes restart work, so in production I use the JDBC repository. A job instance is the job name plus its identifying parameters; a completed instance cannot run again, so I include something like a business date. In Spring Boot the job runs at startup by default, I set spring.batch.job.name when there are several, and I pass job parameters as key=value, not as --properties. Returning null from a processor filters an item, which is counted separately from skips.',
  demoTitle: 'Follow the job',
  demoIntro: 'Pick a scenario and step through how a job reads, writes, commits and records its progress.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Spring Batch scenarios'),
  code: [
    {
      label: 'Reader and writer',
      note: 'Built-in components for files and databases.',
      code: `@Bean
@StepScope
FlatFileItemReader<CustomerLine> csvReader(@Value("#{jobParameters['file']}") Resource file) {
    return new FlatFileItemReaderBuilder<CustomerLine>()
        .name("customerCsv")
        .resource(file)
        .linesToSkip(1)
        .delimited().names("id", "name", "email")
        .targetType(CustomerLine.class)
        .build();
}

@Bean
JdbcBatchItemWriter<Customer> jdbcWriter(DataSource ds) {
    return new JdbcBatchItemWriterBuilder<Customer>()
        .dataSource(ds)
        .sql("insert into customer(id, name, email) values (:id, :name, :email)")
        .beanMapped()
        .build();
}`,
    },
    {
      label: 'Chunk size',
      note: 'A trade-off, not a magic number.',
      bad: { title: 'Extremes', code: `.<In, Out>chunk(1)         // a commit per item: slow
.<In, Out>chunk(100_000)   // huge transactions, long locks, big rollback on failure` },
      good: { title: 'Measured middle', code: `.<In, Out>chunk(500)       // start around 100-1000, measure throughput and lock time` },
    },
    {
      label: 'Dependencies',
      lang: 'text',
      code: `spring-boot-starter-batch          Spring Batch, resourceless job repository (no restart data)
spring-boot-starter-batch-jdbc     JDBC job repository and schema support (production)

spring.batch.job.enabled=true      run a job at startup (default)
spring.batch.job.name=importJob    required when several jobs exist`,
    },
  ],
  misconceptions: [
    { wrong: 'A batch job runs in one big transaction.', right: 'Each chunk is its own transaction, so a failure loses at most one chunk of work.' },
    { wrong: 'You can rerun a completed job with the same parameters.', right: 'A completed job instance is final. Change an identifying parameter to start a new instance.' },
    { wrong: 'Restart works with any job repository.', right: 'Restart needs persisted state. The resourceless default in Spring Batch 6 keeps nothing between runs.' },
    { wrong: 'Returning null from a processor is an error.', right: 'It filters the item out on purpose, and the step counts it as filtered.' },
    { wrong: 'A larger chunk is always faster.', right: 'Past a point, larger chunks only lengthen transactions and locks and make rollbacks bigger.' },
  ],
  followUps: [
    { q: 'What is @StepScope for?', a: 'It creates the bean when the step starts, so it can use late-bound values like job parameters, and gives each step execution its own instance.' },
    { q: 'How do you run a batch job on a schedule?', a: 'From an external scheduler (Kubernetes CronJob, enterprise scheduler) starting the application, or from @Scheduled code calling the JobOperator with a new parameter each time.' },
    { q: 'How do steps pass data to each other?', a: 'Through the job ExecutionContext for small values, promoted from a step with an ExecutionContextPromotionListener. Large data goes through files or tables.' },
    { q: 'How would you decide the next step based on a result?', a: 'With conditional flow: .on("FAILED").to(errorStep).from(step).on("*").to(nextStep), or a JobExecutionDecider.' },
    { q: 'What changed in Spring Batch 6?', a: 'Among other things: a resourceless job repository by default, JobOperator as the main launch API, Spring Framework 7 retry support, and local chunking for parallel processing.' },
  ],
  quiz: [
    {
      q: 'In a chunk-oriented step with chunk size 100, when is the transaction committed?',
      options: ['After every item', 'After every 100 items are written', 'Only at the end of the step', 'Only at the end of the job'],
      answer: 1,
      explain: 'One transaction per chunk: read 100, process, write, commit.',
    },
    {
      q: 'What identifies a JobInstance?',
      options: ['The execution id', 'The start time', 'The host name', 'The job name and its identifying parameters'],
      answer: 3,
      explain: 'Each attempt to run that instance is a separate JobExecution.',
    },
    {
      q: 'What does an ItemProcessor returning null do?',
      options: ['Filters the item out of the chunk', 'Fails the step', 'Skips and logs an error', 'Writes a null row'],
      answer: 0,
      explain: 'The item is not written and is counted as filtered.',
    },
    {
      q: 'A job fails in chunk 37 of 50. Which data is in the database?',
      options: ['Nothing; everything rolled back', 'All 50 chunks', 'Chunks 1 to 36', 'Chunks 1 to 37'],
      answer: 2,
      explain: 'Earlier chunks were committed; the failing one rolled back.',
    },
    {
      q: 'How do you pass a job parameter to a Spring Boot batch application on the command line?',
      options: ['--businessDate=2026-11-30', 'businessDate=2026-11-30', '-DbusinessDate=2026-11-30 only', 'In application.yaml'],
      answer: 1,
      explain: 'Arguments with -- become Spring properties and are not job parameters.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
