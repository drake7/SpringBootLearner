// Incidents: Kafka consumer lag growing. The demo follows a payment-events consumer group: slow
// processing past max.poll.interval.ms, smaller polls, scaling past the partition count, a poison
// record, a hot key, and lag alerts.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BROKER = { id: 'broker', lane: 'side', label: 'Kafka', sub: 'payment-events, 12 partitions' };

const SCENARIOS = [
  {
    id: 'rebalance', label: 'The incident: a rebalance loop',
    intro: 'A fraud-scoring consumer started calling a new risk API that takes 600 ms per record. Lag on payment-events climbs from zero to 2 million in an hour.',
    nodes: [
      { id: 'poll', label: 'poll()', sub: 'up to 500 records' },
      { id: 'work', label: 'process each record', sub: '600 ms × 500 = 300 s' },
      { id: 'kicked', label: 'removed from group', sub: 'max.poll.interval.ms exceeded' },
      { id: 'redo', label: 'partitions reassigned', sub: 'offsets not committed' },
      { id: 'lag', label: 'same records again', sub: 'lag grows' },
      BROKER,
    ],
    steps: [
      { node: 'poll', text: 'Each poll returns up to max.poll.records, 500 by default.' },
      { node: 'work', text: 'Processing the batch takes about 300 s, the default max.poll.interval.ms.', kind: 'bad' },
      { node: 'broker', text: 'The consumer has not polled in time, so the group coordinator assumes it is stuck and removes it.' },
      { node: 'kicked', text: 'Its offset commit fails because it no longer owns the partitions.' },
      { node: 'redo', text: 'Another consumer gets the partitions and starts from the last committed offset, and hits the same limit.' },
      { node: 'lag', text: 'The group keeps rebalancing and reprocessing the same records. Nothing moves forward, and duplicates appear downstream.', kind: 'bad' },
    ],
    outcome: { text: 'Rebalance loop, lag climbs', ok: false, facts: [['Cause', 'batch time > max.poll.interval.ms'], ['Side effect', 'records processed twice']] },
    code: `WARN  ... consumer poll timeout has expired. This means the time between subsequent calls to poll()
was longer than the configured max.poll.interval.ms ... leaving the group.
ERROR ... CommitFailedException: Commit cannot be completed since the group has already rebalanced`,
  },
  {
    id: 'tune', label: 'Fix: smaller polls, bounded work',
    intro: 'The team lowers max.poll.records, puts a timeout on the risk API, and caches scores for repeat customers.',
    nodes: [
      { id: 'poll', label: 'poll() 50 records', sub: 'max.poll.records: 50' },
      { id: 'work', label: 'process', sub: '≤ 50 × 600 ms = 30 s' },
      { id: 'commit', label: 'commit offsets', sub: 'well within 300 s' },
      { id: 'steady', label: 'lag falls', sub: 'stable group' },
      BROKER,
    ],
    steps: [
      { node: 'poll', text: 'Each poll now returns at most 50 records.' },
      { node: 'work', text: 'The worst case is 30 seconds, with a 1-second timeout on each risk call.' },
      { node: 'commit', text: 'Offsets are committed after each batch, long before the poll interval runs out.' },
      { node: 'broker', text: 'The coordinator sees regular polls, so no rebalances happen.' },
      { node: 'steady', text: 'Throughput is now limited only by the risk API, and lag drains.', kind: 'ok' },
    ],
    outcome: { text: 'Polls stay within the interval', ok: true, facts: [['Budget', 'records × worst time < interval'], ['Plus', 'timeouts on every call']] },
    code: `spring:
  kafka:
    consumer:
      max-poll-records: 50
      properties:
        max.poll.interval.ms: 300000`,
  },
  {
    id: 'scale', label: 'Adding pods past the partition count',
    intro: 'To drain the backlog, the deployment was scaled from 4 to 10 pods, each with listener concurrency 3.',
    nodes: [
      { id: 'pods', label: '10 pods × 3 threads', sub: '30 consumers' },
      { id: 'assign', label: 'partition assignment', sub: '12 partitions' },
      { id: 'idle', label: '18 consumers idle', sub: 'no partitions' },
      { id: 'same', label: 'throughput unchanged', sub: 'max 12 in parallel' },
      BROKER,
    ],
    steps: [
      { node: 'pods', text: 'The group now has 30 consumer threads.' },
      { node: 'broker', text: 'Within a group, each partition is read by exactly one consumer.' },
      { node: 'assign', text: 'Twelve partitions can keep at most twelve consumers busy.' },
      { node: 'idle', text: 'Eighteen consumers get nothing and just add rebalance noise.', kind: 'bad' },
      { node: 'same', text: 'Throughput does not improve. Increase partitions (planned, it changes key placement) or process faster within each partition.', kind: 'bad' },
    ],
    outcome: { text: 'Extra consumers sit idle', ok: false, facts: [['Parallelism', '≤ partition count'], ['More partitions', 'plan for ordering']] },
    code: `consumers in group = pods × concurrency = 30
useful consumers     = min(30, partitions) = 12`,
  },
  {
    id: 'poison', label: 'A poison record',
    intro: 'One event has a malformed amount. The listener throws on it every time. The container uses DefaultErrorHandler with a dead-letter recoverer.',
    nodes: [
      { id: 'fail', label: 'record 7 at offset 9120', sub: 'throws' },
      { id: 'retry', label: 'retried', sub: 'back-off, 3 attempts' },
      { id: 'dlt', label: 'sent to payment-events.DLT', sub: 'with error headers' },
      { id: 'move', label: 'partition continues', sub: 'offset 9121' },
      BROKER,
    ],
    steps: [
      { node: 'fail', text: 'The listener fails on the bad record.' },
      { node: 'retry', text: 'The error handler seeks back and redelivers it a few times, in case the error is transient.' },
      { node: 'dlt', text: 'After the last attempt, DeadLetterPublishingRecoverer publishes it to a dead-letter topic with the exception in headers.' },
      { node: 'broker', text: 'The offset is committed past the bad record.' },
      { node: 'move', text: 'The partition keeps flowing, and an alert on the DLT tells someone to look at record 7.', kind: 'ok' },
    ],
    outcome: { text: 'Bad record parked, partition moves', ok: true, facts: [['Default', '10 attempts, then log and skip'], ['Better', 'DLT + alert']] },
    code: `@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var handler = new DefaultErrorHandler(
        new DeadLetterPublishingRecoverer(template), new FixedBackOff(1000L, 2L));   // 3 attempts
    handler.addNotRetryableExceptions(DeserializationException.class, ValidationException.class);
    return handler;
}`,
  },
  {
    id: 'hotkey', label: 'One hot partition',
    intro: 'Events are keyed by merchantId. A large marketplace merchant runs a flash sale and produces 70% of all events.',
    nodes: [
      { id: 'key', label: 'key = merchantId', sub: 'same key, same partition' },
      { id: 'hot', label: 'partition 4', sub: '70% of traffic' },
      { id: 'others', label: 'other 11 partitions', sub: 'nearly idle' },
      { id: 'lag', label: 'lag only on p4', sub: 'one consumer' },
      BROKER,
    ],
    steps: [
      { node: 'key', text: 'The key decides the partition, which keeps each merchant\'s events in order.' },
      { node: 'broker', text: 'All of the big merchant\'s events land on partition 4.' },
      { node: 'hot', text: 'One consumer thread must process 70% of the load alone.', kind: 'bad' },
      { node: 'others', text: 'The other consumers have little to do. Adding pods cannot help.' },
      { node: 'lag', text: 'Lag is huge on one partition and zero elsewhere. Choose a finer key (for example payment id) if per-merchant ordering is not truly needed.', kind: 'bad' },
    ],
    outcome: { text: 'One partition lags, others idle', ok: false, facts: [['Cause', 'skewed key'], ['Check', 'lag per partition']] },
    code: `kafka-consumer-groups --describe --group fraud-scoring
PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
4          1,204,331       2,981,004       1,776,673
5          880,120         880,131         11`,
  },
  {
    id: 'alert', label: 'Alerting on lag',
    intro: 'After the incident the team adds alerts on consumer lag and on how old the oldest unprocessed event is.',
    nodes: [
      { id: 'metric', label: 'records-lag-max', sub: 'Micrometer' },
      { id: 'trend', label: 'lag rising 10 min', sub: 'alert' },
      { id: 'age', label: 'oldest event > 5 min', sub: 'business alert' },
      { id: 'act', label: 'on-call acts', sub: 'before SLA breach' },
      BROKER,
    ],
    steps: [
      { node: 'metric', text: 'Spring Kafka registers the Kafka client metrics with Micrometer, including records-lag-max per consumer.' },
      { node: 'broker', text: 'An exporter (or the broker\'s tools) can also report lag per group and partition.' },
      { node: 'trend', text: 'Alert on lag that keeps rising, not on a fixed number: a spike that drains is fine.' },
      { node: 'age', text: 'For payments, time lag matters more: how long ago was the oldest unprocessed event produced?' },
      { node: 'act', text: 'The team hears about it minutes in, not from merchants an hour later.', kind: 'ok' },
    ],
    outcome: { text: 'Alert fires on rising lag', ok: true, facts: [['Watch', 'lag trend and time lag'], ['Per', 'partition, not just total']] },
    code: `max by (topic, partition) (kafka_consumer_fetch_manager_records_lag_max{client_id=~"fraud-scoring.*"})`,
  },
];

export const lesson = {
  prefix: 'kl',
  description: 'Production incident: Kafka consumer lag growing in a Spring Boot payments pipeline. max.poll.interval.ms and max.poll.records, rebalance loops, scaling beyond partitions, poison records with DefaultErrorHandler and dead-letter topics, hot partitions from skewed keys, and lag alerts.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring for Apache Kafka 4.x'],
  basics: {
    what: [
      'Consumer lag is how far a consumer group is behind the newest messages in a topic. In payments it means fraud checks, ledger updates or notifications arriving late.',
      'Lag grows when consumers process slower than producers write, or when they stop making progress at all.',
    ],
    how: [
      'A consumer polls a batch (max.poll.records, 500 by default) and must poll again within max.poll.interval.ms (5 minutes by default), or it is removed from the group.',
      'Removal triggers a rebalance. Uncommitted work is redelivered, so a slow batch can loop forever.',
      'Within a group, each partition is read by one consumer, so the partition count caps parallelism.',
      'A record that always fails is retried by Spring\'s DefaultErrorHandler (10 attempts by default), then logged and skipped. A dead-letter topic keeps it for later.',
      'Keys decide partitions. A skewed key puts most traffic on one partition and one consumer.',
    ],
    terms: [
      ['Consumer lag', 'Log-end offset minus committed offset.'],
      ['Consumer group', 'Consumers sharing a topic\'s partitions.'],
      ['Rebalance', 'Redistributing partitions among consumers.'],
      ['max.poll.interval.ms', 'Longest allowed gap between polls.'],
      ['Dead-letter topic', 'Where failed records are parked.'],
      ['Hot partition', 'A partition receiving most of the traffic.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@KafkaListener(topics = "payment-events", groupId = "fraud-scoring", concurrency = "3")
void onPayment(PaymentEvent event) {
    if (processed.alreadyHandled(event.id())) return;       // redeliveries happen
    riskClient.score(event);                                // has a timeout
}`,
    },
    readMore: [
      { title: 'Handling exceptions', url: 'https://docs.spring.io/spring-kafka/reference/kafka/annotation-error-handling.html', note: 'Spring for Apache Kafka reference: DefaultErrorHandler, dead letters' },
      { title: 'Spring Boot Kafka support', url: 'https://docs.spring.io/spring-boot/reference/messaging/kafka.html', note: 'Spring Boot reference: spring.kafka.* properties' },
    ],
  },
  sayIt: 'When lag grows I first check whether consumers are making progress at all. A classic loop is processing time per poll exceeding max.poll.interval.ms: the consumer is evicted, its commit fails, the partition moves, and the next consumer repeats the same batch, so I lower max.poll.records and bound every external call with a timeout. Next I check parallelism: a group can only use as many consumers as there are partitions, so adding pods past that does nothing. Then per-partition lag: if one partition dominates, the key is skewed. For records that always fail, I use DefaultErrorHandler with a short back-off and a dead-letter topic so one bad message does not block a partition. Consumers are idempotent because redelivery is normal, and I alert on lag trend and the age of the oldest unprocessed event.',
  demoTitle: 'Replay the incident',
  demoIntro: 'Step through how lag built up, and what fixes each cause.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Kafka consumer lag scenarios'),
  code: [
    {
      label: 'External calls in listeners',
      note: 'Every call inside a listener eats into the poll interval.',
      bad: { title: 'Unbounded', code: `@KafkaListener(topics = "payment-events")
void on(PaymentEvent e) {
    riskClient.score(e);                 // no timeout; risk API p99 = 4 s
}` },
      good: { title: 'Bounded', code: `@KafkaListener(topics = "payment-events")
void on(PaymentEvent e) {
    if (processed.alreadyHandled(e.id())) return;
    riskClient.score(e);                 // 1 s timeout, circuit breaker; fails into DLT path
}
// spring.kafka.consumer.max-poll-records: 50` },
    },
    {
      label: 'Triage checklist',
      lang: 'text',
      code: `1. Is the group stable? look for "leaving the group", CommitFailedException
2. Lag per partition: all partitions, or one hot one?
3. Consumers vs partitions: are some consumers idle?
4. Processing time per record: which call got slower?
5. Stuck offset? a poison record retried forever
6. After fixing: watch lag drain, check downstream for duplicates`,
    },
  ],
  misconceptions: [
    { wrong: 'More pods always drain lag faster.', right: 'Only up to the number of partitions in the topic.' },
    { wrong: 'Raising max.poll.interval.ms fixes slow consumers.', right: 'It hides stuck consumers for longer. Bound the work per poll instead.' },
    { wrong: 'A failing record is skipped immediately.', right: 'It is retried first (10 attempts by default), and with unlimited retries it blocks the partition.' },
    { wrong: 'Lag means Kafka is slow.', right: 'Lag is almost always about the consumer: slow processing, too few partitions, or no progress.' },
  ],
  followUps: [
    { q: 'How do you add partitions safely?', a: 'Adding partitions changes which partition a key maps to, so per-key ordering breaks during the change. Plan it, or create a new topic and migrate.' },
    { q: 'Blocking retries or non-blocking retry topics?', a: 'Blocking keeps order but stalls the partition. @RetryableTopic moves failures to delayed retry topics and keeps the main partition moving, at the cost of ordering.' },
    { q: 'When should you use batch listeners?', a: 'When the work benefits from batching, such as bulk database inserts. Error handling and dead letters are more complex.' },
    { q: 'What happens to lag during a deploy?', a: 'Each restart triggers a rebalance. Cooperative rebalancing and static membership reduce the pause.' },
  ],
  review: [
    {
      title: 'Fraud checks an hour behind',
      brief: 'After a release that added a call to a new risk API, payment-events lag climbed to 2 million. Logs show the same offsets processed repeatedly.',
      evidence: [
        { label: 'Log', lang: 'log', code: `11:02:14 consumer poll timeout has expired ... leaving the group
11:02:14 CommitFailedException: group has already rebalanced
11:02:19 partitions assigned: [payment-events-3, payment-events-4]
11:07:21 consumer poll timeout has expired ... leaving the group` },
        { label: 'Config', lang: 'yaml', code: `spring.kafka.consumer.max-poll-records: 500     # default
# max.poll.interval.ms: 300000 (default)
riskClient read timeout: none     # p50 = 600 ms` },
      ],
      diagnosis: {
        prompt: 'Why is no progress being made?',
        options: [
          { text: '500 records × ~600 ms is about 300 s, so consumers exceed max.poll.interval.ms, get evicted before committing, and the next consumer reprocesses the same batch.', points: 50, why: 'Right. Eviction, failed commit, reassignment, repeat.' },
          { text: 'The broker is overloaded.', points: 5, why: 'The logs point at consumer timeouts.' },
          { text: 'There are too few pods.', points: 15, why: 'More pods would also time out on 500-record batches.' },
          { text: 'A poison record.', points: 10, why: 'Many offsets are processed; it is time, not one record.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Set max-poll-records to around 50, add a short timeout and circuit breaker on the risk client, make the listener idempotent, and alert on rebalance rate and lag.', points: 50, why: 'Best. Each poll fits the interval and redeliveries are safe.' },
          { text: 'Set max.poll.interval.ms to 1 hour.', points: 15, why: 'Stops eviction but hides stuck consumers and slows recovery.' },
          { text: 'Scale to 50 pods.', points: 5, why: 'Only 12 partitions; and each would still time out.' },
          { text: 'Reset offsets to latest.', points: 0, why: 'Skips fraud checks on real payments.' },
        ],
      },
      explain: 'Keep the work per poll well inside max.poll.interval.ms.',
    },
    {
      title: 'One partition stuck for hours',
      brief: 'Lag on partition 7 grows while all other partitions are at zero. The consumer for partition 7 logs the same error continuously.',
      evidence: [
        { label: 'Config', code: `factory.setCommonErrorHandler(new DefaultErrorHandler(
    new FixedBackOff(5000L, FixedBackOff.UNLIMITED_ATTEMPTS)));` },
        { label: 'Log', lang: 'log', code: `Listener failed; offset 551203 partition 7: NumberFormatException: "12,50.00"
(retrying in 5000 ms)   x 2,100` },
      ],
      diagnosis: {
        prompt: 'Why is partition 7 stuck?',
        options: [
          { text: 'A malformed record always fails, and the error handler retries it forever, so the partition never moves past offset 551203.', points: 50, why: 'Right. Unlimited retries on a non-transient error.' },
          { text: 'The consumer for partition 7 is slow.', points: 10, why: 'It is fast; it keeps failing the same record.' },
          { text: 'Partition 7 is a hot partition.', points: 15, why: 'Other partitions are idle, but this one is not busy, it is blocked.' },
          { text: 'The broker lost data.', points: 0, why: 'The record is delivered every 5 s.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Limit retries, mark parsing and validation errors as not retryable, publish failures to a dead-letter topic with a DeadLetterPublishingRecoverer, and alert on DLT traffic.', points: 50, why: 'Best. Bad records are kept for review and the partition flows.' },
          { text: 'Catch every exception in the listener and ignore it.', points: 10, why: 'Data silently lost with no trail.' },
          { text: 'Skip the offset manually with kafka-consumer-groups.', points: 20, why: 'Fixes today, not the next bad record.' },
          { text: 'Increase the back-off to 60 s.', points: 0, why: 'Still stuck, just slower.' },
        ],
      },
      explain: 'Retry transient errors a few times; park permanent failures in a dead-letter topic.',
    },
    {
      title: 'Scaling out did nothing',
      brief: 'During a sale, lag rose. The team scaled the consumer from 4 to 16 pods; lag kept rising at the same rate.',
      evidence: [
        { label: 'Group describe', lang: 'text', code: `topic payment-events: 12 partitions
consumers: 48 (16 pods × concurrency 3), 36 with no assignment
lag by partition: p2 = 1,402,000; all others < 500` },
        { label: 'Producer', code: `kafkaTemplate.send("payment-events", event.merchantId(), event);` },
      ],
      diagnosis: {
        prompt: 'Why did scaling not help?',
        options: [
          { text: 'Nearly all lag is on one partition because events are keyed by merchant and one merchant dominates; one partition can only be consumed by one consumer, and extra consumers have no partitions.', points: 50, why: 'Right. Hot key plus partition-bound parallelism.' },
          { text: 'The pods were not ready yet.', points: 5, why: 'They joined; they have no partitions.' },
          { text: 'Concurrency 3 is too low.', points: 10, why: 'There are already more consumers than partitions.' },
          { text: 'The broker throttled consumers.', points: 5, why: 'Other partitions are near zero lag.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Key by payment id (or merchant plus a sub-key) if per-merchant order is not required, speed up per-record processing, and plan a partition increase; alert on per-partition lag.', points: 50, why: 'Best. Spreads load so parallelism can help.' },
          { text: 'Scale to 64 pods.', points: 0, why: 'Still 12 partitions, still one hot.' },
          { text: 'Give the big merchant its own topic only during sales.', points: 25, why: 'Works but adds operational complexity.' },
          { text: 'Raise max.poll.records.', points: 10, why: 'Does not move load off partition 2.' },
        ],
      },
      explain: 'Parallelism follows partitions and keys. Check lag per partition before scaling.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
