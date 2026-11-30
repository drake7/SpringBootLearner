// Microservices: Kafka consumer groups, partitions and offsets. The demo follows records from producer
// to partition to consumer, and shows the usual surprises: idle consumers, key ordering, reprocessing
// after a crash, rebalance loops from slow processing, and where a new group starts reading.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BROKER = { id: 'broker', lane: 'side', label: 'Kafka broker', sub: 'keeps each group\'s offsets' };

const SCENARIOS = [
  {
    id: 'groups', label: 'Partitions and a group',
    intro: 'The topic orders has 6 partitions. The billing service runs 3 pods, all in consumer group billing.',
    nodes: [
      { id: 'topic', label: 'topic orders', sub: '6 partitions' },
      { id: 'assign', label: 'group billing', sub: '3 consumers' },
      { id: 'split', label: '2 partitions each', sub: 'P0-1, P2-3, P4-5' },
      { id: 'other', label: 'group shipping', sub: 'reads everything too' },
      BROKER,
    ],
    steps: [
      { node: 'topic', text: 'A topic is split into partitions. Each partition is an ordered log of records, numbered by offset.' },
      { node: 'assign', text: 'Consumers that share a group.id form a group. The group shares the work of reading the topic.' },
      { node: 'split', text: 'Each partition is assigned to exactly one consumer in the group, so each record is handled by one billing pod.', kind: 'ok' },
      { node: 'broker', text: 'For each group and partition, the broker stores the next offset to read. That is the group\'s position.', kind: 'tx' },
      { node: 'other', text: 'A different group, such as shipping, gets its own copy of every record and its own offsets. Groups do not affect each other.', kind: 'ok' },
    ],
    outcome: { text: 'Each partition read by one consumer', ok: true, facts: [['Scale limit', 'consumers per group ≤ partitions'], ['Fan-out', 'one group per service']] },
    code: `@KafkaListener(topics = "orders", groupId = "billing")
void onOrder(OrderPlaced event) {
    billing.invoice(event);
}

# 3 pods × concurrency 1 = 3 consumers for 6 partitions
spring.kafka.listener.concurrency: 1`,
  },
  {
    id: 'idle', label: 'More consumers than partitions',
    intro: 'Lag is growing, so billing is scaled from 3 to 8 pods. The topic still has 6 partitions.',
    nodes: [
      { id: 'scale', label: '8 consumers', sub: 'same group' },
      { id: 'rebal', label: 'rebalance', sub: 'partitions reassigned' },
      { id: 'six', label: '6 busy', sub: 'one partition each' },
      { id: 'idle', label: '2 idle', sub: 'no partition' },
      BROKER,
    ],
    steps: [
      { node: 'scale', text: 'Five new consumers join the group.' },
      { node: 'rebal', text: 'The group rebalances: partitions are spread across all members.', kind: 'warn' },
      { node: 'six', text: 'Six consumers get one partition each.' },
      { node: 'idle', text: 'The other two get nothing. A partition is never split between two consumers of the same group.', kind: 'bad' },
      { node: 'broker', text: 'The partition count is the upper limit on parallel consumers in a group. Plan it when creating the topic.', kind: 'tx' },
    ],
    outcome: { text: '2 consumers idle', ok: false, facts: [['Max useful consumers', '6 (the partition count)'], ['Options', 'more partitions or faster processing']] },
    code: `$ kafka-consumer-groups.sh --describe --group billing
TOPIC   PARTITION  CURRENT-OFFSET  LAG    CONSUMER-ID
orders  0          81200           3100   billing-1
...
orders  5          80950           2900   billing-6
# billing-7 and billing-8 have no partitions`,
  },
  {
    id: 'keys', label: 'Keys and ordering',
    intro: 'Order 42 produces three events: Placed, Paid, Shipped. They are sent with the order id as the record key.',
    nodes: [
      { id: 'send', label: 'key = order 42', sub: 'Placed, Paid, Shipped' },
      { id: 'hash', label: 'hash(key) % 6', sub: 'always partition 3' },
      { id: 'order', label: 'partition 3', sub: 'in offset order' },
      { id: 'consumer', label: 'one consumer', sub: 'reads them in order' },
      BROKER,
    ],
    steps: [
      { node: 'send', text: 'The producer sends three events, each with key "42".' },
      { node: 'hash', text: 'The default partitioner hashes the key, so the same key always lands in the same partition while the partition count stays the same.' },
      { node: 'order', text: 'Within a partition, records keep the order they were written in.', kind: 'ok' },
      { node: 'consumer', text: 'One consumer reads partition 3 and sees Placed, then Paid, then Shipped.', kind: 'ok' },
      { node: 'broker', text: 'Kafka only orders records within a partition. With no key, or a random one, events for the same order can be processed out of order by different consumers.', kind: 'tx' },
    ],
    outcome: { text: 'Events for one order stay in order', ok: true, facts: [['Ordering', 'per partition only'], ['Careful', 'adding partitions changes key → partition']] },
    code: `kafka.send("orders", order.id().toString(), new OrderPaid(order.id()));
//              topic    key: same key, same partition`,
  },
  {
    id: 'crash', label: 'Crash before commit',
    intro: 'A consumer reads offsets 100 to 149, processes them, and would commit offset 150 afterwards. It crashes after processing record 139.',
    nodes: [
      { id: 'poll', label: 'poll()', sub: 'offsets 100-149' },
      { id: 'work', label: 'processed 100-139', sub: 'invoices sent' },
      { id: 'crash', label: 'pod crashes', sub: 'no commit' },
      { id: 'again', label: 'new owner reads 100', sub: '100-139 again' },
      BROKER,
    ],
    steps: [
      { node: 'poll', text: 'The consumer gets a batch of 50 records. The committed offset for the group is still 100.' },
      { node: 'work', text: 'Forty records are processed and their side effects, such as invoices, have happened.' },
      { node: 'crash', text: 'The pod dies before offset 150 is committed.', kind: 'bad' },
      { node: 'broker', text: 'The broker only knows the last committed offset: 100.', kind: 'tx' },
      { node: 'again', text: 'After the rebalance, another consumer starts at 100 and processes 100 to 139 a second time.', kind: 'warn' },
    ],
    outcome: { text: 'Records 100-139 processed twice', ok: false, facts: [['Guarantee', 'at-least-once'], ['So', 'consumers must be idempotent']] },
    code: `// Make reprocessing harmless: remember what was handled
@KafkaListener(topics = "orders", groupId = "billing")
@Transactional
void onOrder(OrderPlaced e) {
    if (!processed.insertIfAbsent(e.eventId())) return;   // unique key
    billing.invoice(e);
}`,
  },
  {
    id: 'slowpoll', label: 'Processing too slow',
    intro: 'Each record calls a tax API that now takes 1 s. The consumer gets up to 500 records per poll. max.poll.interval.ms is 5 minutes.',
    nodes: [
      { id: 'batch', label: '500 records', sub: '1 s each' },
      { id: 'late', label: '8 min 20 s', sub: 'no poll() in that time' },
      { id: 'kicked', label: 'removed from group', sub: 'commit fails' },
      { id: 'loop', label: 'rebalance, repeat', sub: 'same records again' },
      BROKER,
    ],
    steps: [
      { node: 'batch', text: 'The listener works through the batch one record at a time.' },
      { node: 'late', text: 'The next poll() comes after 500 seconds, more than the 300 seconds allowed between polls.', kind: 'warn' },
      { node: 'broker', text: 'The group assumes the consumer is stuck, removes it, and gives its partitions to others.', kind: 'tx' },
      { node: 'kicked', text: 'When the consumer finally tries to commit, it no longer owns the partitions and the commit fails.', kind: 'bad' },
      { node: 'loop', text: 'The new owner gets the same 500 records and the same slow API, and is removed too. Nothing makes progress.', kind: 'bad' },
    ],
    outcome: { text: 'Rebalance loop, same records again', ok: false, facts: [['Rule', 'records per poll × time per record < max.poll.interval.ms'], ['Fix', 'fewer records per poll, faster work']] },
    code: `spring:
  kafka:
    consumer:
      max-poll-records: 50          # 50 × 1 s = 50 s, well under 5 min
      properties:
        max.poll.interval.ms: 300000`,
  },
  {
    id: 'newgroup', label: 'New group, where to start',
    intro: 'A new analytics service starts consuming orders with a new group id. The topic already holds 7 days of records. auto.offset.reset is left at its default.',
    nodes: [
      { id: 'join', label: 'group analytics', sub: 'no committed offsets' },
      { id: 'reset', label: 'auto.offset.reset', sub: 'latest (default)' },
      { id: 'skip', label: 'starts at the end', sub: '7 days skipped' },
      { id: 'early', label: 'earliest', sub: 'reads from the start' },
      BROKER,
    ],
    steps: [
      { node: 'join', text: 'The group has never committed an offset, so there is no position to resume from.' },
      { node: 'broker', text: 'The consumer has to decide where to start.', kind: 'tx' },
      { node: 'reset', text: 'With the default, latest, it starts after the last record that exists right now.', kind: 'warn' },
      { node: 'skip', text: 'The 7 days of history are never read by this group. For a report that needs them, that is data loss.', kind: 'bad' },
      { node: 'early', text: 'With earliest, a new group starts at the oldest record still kept. Committed offsets always take priority over this setting.', kind: 'ok' },
    ],
    outcome: { text: 'New group skips old records', ok: false, facts: [['Default', 'latest'], ['Applies', 'only when there is no committed offset']] },
    code: `spring.kafka.consumer.auto-offset-reset: earliest`,
  },
];

export const lesson = {
  prefix: 'kc',
  description: 'Kafka consumer groups explained for Spring Boot: topics, partitions and offsets, how partitions are assigned, why more consumers than partitions sit idle, key-based ordering, committing offsets, at-least-once reprocessing, max.poll.interval.ms rebalance loops and auto.offset.reset.',
  versions: ['Spring Boot 4.x', 'Spring for Apache Kafka 4', 'Apache Kafka 4.x'],
  basics: {
    what: [
      'Kafka stores records in topics. Each topic is split into partitions, and each partition is an append-only log where every record has a number, its offset.',
      'Consumers read in groups. The partitions of a topic are divided among the members of a group, so a group processes each record once, and different groups each get all records.',
    ],
    how: [
      'A producer picks the partition from the record key: the same key goes to the same partition, so records with one key keep their order. There is no ordering across partitions.',
      'Within a group, each partition is assigned to one consumer at a time. Consumers beyond the partition count have nothing to do.',
      'A consumer calls poll() to get a batch of records, processes them, and commits the offset of the next record to read. The broker stores that committed offset per group and partition.',
      'When consumers join, leave, or stop polling for longer than max.poll.interval.ms, the group rebalances and partitions move. The new owner starts at the last committed offset.',
      'Because a crash between processing and committing replays records, normal Kafka consumption is at-least-once. Consumers must handle duplicates.',
    ],
    terms: [
      ['Partition', 'An ordered log that is part of a topic. The unit of parallelism.'],
      ['Offset', 'The position of a record in its partition.'],
      ['Consumer group', 'Consumers with the same group.id that share the partitions of a topic.'],
      ['Committed offset', 'The next offset the group will read, stored by the broker.'],
      ['Lag', 'How far the committed offset is behind the end of the partition.'],
      ['Rebalance', 'Reassigning partitions when group membership changes.'],
      ['max.poll.interval.ms', 'The longest time allowed between poll() calls before the consumer is removed from the group. Default 5 minutes.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// Producer: the key decides the partition
kafka.send("orders", order.id().toString(), new OrderPlaced(order.id(), order.total()));

// Consumer: one group per service; Spring commits after the listener returns
@KafkaListener(topics = "orders", groupId = "billing")
void onOrder(OrderPlaced event) {
    billing.invoice(event);       // must be safe to run twice
}

# application.yaml
spring:
  kafka:
    bootstrap-servers: kafka:9092
    consumer:
      auto-offset-reset: earliest
      max-poll-records: 100`,
    },
    readMore: [
      { title: 'Kafka introduction', url: 'https://kafka.apache.org/44/getting-started/introduction/', note: 'Apache Kafka docs: topics, partitions, keys and consumer groups' },
      { title: 'Consumer configs', url: 'https://kafka.apache.org/44/configuration/consumer-configs/', note: 'Apache Kafka docs: every consumer setting with its default' },
      { title: 'Spring Boot Kafka support', url: 'https://docs.spring.io/spring-boot/reference/messaging/kafka.html', note: 'Spring Boot reference: auto-configuration and spring.kafka properties' },
      { title: 'Message listener containers', url: 'https://docs.spring.io/spring-kafka/reference/kafka/receiving-messages/message-listener-container.html', note: 'Spring for Apache Kafka: concurrency and ack modes' },
    ],
  },
  sayIt: 'A Kafka topic is split into partitions, and each partition is an ordered log addressed by offsets. Consumers with the same group id share the partitions, one consumer per partition, so the partition count caps parallelism, and records with the same key stay in order because they land in the same partition. The consumer commits the offset after processing, and the broker stores it per group, so after a crash or rebalance the next owner continues from there, which means some records can be processed twice. I size partitions for the parallelism I need, key by the entity that needs ordering, keep processing per poll well under max.poll.interval.ms, and make consumers idempotent.',
  demoTitle: 'Follow the records',
  demoIntro: 'Pick a scenario and step through how partitions, groups and offsets decide who reads what, and when records are read again.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Kafka consumer scenarios'),
  code: [
    {
      label: 'Keys',
      note: 'Key by the thing whose events must stay in order.',
      bad: { title: 'No key', code: `kafka.send("orders", new OrderShipped(orderId));
// spread across partitions: Shipped may be handled before Paid` },
      good: { title: 'Order id as key', code: `kafka.send("orders", orderId.toString(), new OrderShipped(orderId));
// every event of this order goes to one partition, in order` },
    },
    {
      label: 'Poll size',
      note: 'The whole batch from one poll must be processed within max.poll.interval.ms.',
      bad: { title: 'Defaults with slow work', code: `# max.poll.records 500, each record calls a 1 s API
# 500 s per batch > 300 s allowed: removed from the group, endless rebalances` },
      good: { title: 'Batch sized to the work', code: `spring.kafka.consumer.max-poll-records: 50

// and keep slow calls bounded
rf.setReadTimeout(Duration.ofSeconds(2));` },
    },
    {
      label: 'Lag',
      lang: 'text',
      code: `$ kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group billing

PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
0          120400          120410          10
1          118230          131900          13670   <- one hot or stuck partition
2          119950          119955          5

Lag on one partition: a hot key or a slow record.
Lag on all partitions: consumers too slow or too few.`,
    },
  ],
  misconceptions: [
    { wrong: 'Adding consumers always increases throughput.', right: 'Only up to the number of partitions. Extra consumers in the same group sit idle.' },
    { wrong: 'Kafka keeps messages in order.', right: 'Only within a partition. Use the same key for records that must be processed in order.' },
    { wrong: 'A record is consumed once and then deleted.', right: 'Records stay for the retention period no matter who read them. Each group just tracks its own offset.' },
    { wrong: 'Committing an offset means one record was acknowledged.', right: 'The committed offset is a position: everything before it counts as done for that group and partition.' },
    { wrong: 'A rebalance loop means the broker is unhealthy.', right: 'Usually the consumer takes longer than max.poll.interval.ms to process one poll\'s records and is removed from the group.' },
  ],
  followUps: [
    { q: 'How many partitions should a topic have?', a: 'Enough for the consumer parallelism you expect in the future, since adding partitions later changes which partition a key maps to. Too many add overhead on brokers and slow rebalances. Start from the target throughput divided by what one consumer can handle.' },
    { q: 'What causes a rebalance?', a: 'A consumer joining or leaving, a consumer missing heartbeats for longer than session.timeout.ms, a consumer not calling poll() within max.poll.interval.ms, or a change in subscribed partitions. Static membership and the newer consumer group protocol reduce how disruptive rebalances are.' },
    { q: 'How does Spring Kafka commit offsets?', a: 'Spring turns off Kafka\'s auto-commit and commits itself. With the default ack mode, BATCH, it commits after all records returned by a poll have been processed by the listener. MANUAL modes let the listener acknowledge explicitly.' },
    { q: 'How would you process one partition faster than a single thread can?', a: 'Process records in parallel by key within the consumer, for example with a key-ordered worker pool, and commit only offsets whose records are all done. Or increase partitions. Keep per-key ordering either way.' },
    { q: 'What is consumer lag telling you?', a: 'Lag growing on every partition means consumers are too slow or too few. Lag on one partition means a hot key or a record that is slow or failing. Alert on lag growth and on how old the oldest unprocessed record is.' },
  ],
  review: [
    {
      title: 'Scaled to 12 pods, lag still growing',
      brief: 'During a sale, lag on the payments-events topic grew to two hours. The team scaled the consumer from 4 to 12 pods. Lag kept growing at the same speed.',
      evidence: [
        { label: 'Topic', lang: 'text', code: `$ kafka-topics.sh --describe --topic payments-events
PartitionCount: 4   ReplicationFactor: 3` },
        { label: 'Consumer group', lang: 'text', code: `CONSUMER-ID       PARTITIONS
payments-1..4     one each
payments-5..12    (none)` },
        { label: 'Listener', code: `@KafkaListener(topics = "payments-events", groupId = "payments")
void on(PaymentEvent e) { ledger.post(e); }   // about 40 ms each` },
      ],
      diagnosis: {
        prompt: 'Why did scaling not help?',
        options: [
          { text: 'The topic has 4 partitions, so at most 4 consumers in the group can work. The 8 new pods got no partitions.', points: 50, why: 'Right. The group description shows 8 consumers with nothing assigned.' },
          { text: 'The new pods failed to connect to Kafka.', points: 10, why: 'They joined the group; they just got no partitions.' },
          { text: 'The ledger database is the bottleneck.', points: 20, why: 'Possibly later, but now 8 of 12 consumers do no work at all.' },
          { text: 'Rebalances are slowing everything down.', points: 15, why: 'Rebalances happen when scaling, but the main limit is the partition count.' },
        ],
      },
      fix: {
        prompt: 'What do you do?',
        options: [
          { text: 'Increase the partition count to fit the target parallelism, knowing new records for a key may go to a different partition, and plan the switch so per-key ordering is not broken (drain first, or accept it for this topic).', points: 50, why: 'Best. More partitions raise the parallelism limit, and the ordering effect is handled on purpose.' },
          { text: 'Process records in parallel inside each consumer, keeping per-key order.', points: 40, why: 'Works without changing the topic, but takes careful offset handling.' },
          { text: 'Scale to 24 pods.', points: 0, why: 'Still 4 partitions.' },
          { text: 'Raise max.poll.records.', points: 15, why: 'Bigger batches do not make 40 ms per record any faster.' },
        ],
      },
      explain: 'In a consumer group, parallelism is capped by the partition count. Plan partitions for the peak.',
    },
    {
      title: 'The same records processed again and again',
      brief: 'After the tax API slowed down, the invoicing consumer kept sending duplicate invoices and lag stopped moving. Logs show the group rebalancing every few minutes.',
      evidence: [
        { label: 'Consumer log', lang: 'log', code: `WARN  Consumer poll timeout has expired: time between poll() calls
      exceeded max.poll.interval.ms (300000). Leaving the group.
ERROR CommitFailedException: the group has already rebalanced and
      assigned the partitions to another member` },
        { label: 'Config and listener', code: `# spring.kafka.consumer.max-poll-records not set (500)

@KafkaListener(topics = "orders", groupId = "invoicing")
void on(OrderPlaced e) {
  Tax t = taxApi.calculate(e);      // now about 900 ms
  invoices.send(e, t);
}` },
      ],
      diagnosis: {
        prompt: 'What is going on?',
        options: [
          { text: '500 records × 0.9 s is about 450 s per poll, longer than max.poll.interval.ms (300 s). The consumer is removed from the group, cannot commit, and the next owner reprocesses the same batch.', points: 50, why: 'Right. The log says exactly that the poll interval was exceeded and the commit failed.' },
          { text: 'The broker is overloaded and dropping consumers.', points: 5, why: 'The consumer left the group itself because it did not poll in time.' },
          { text: 'session.timeout.ms is too low.', points: 15, why: 'Heartbeats run on a background thread; the problem is the time between polls.' },
          { text: 'The tax API returns duplicate results.', points: 0, why: 'The duplicates come from reprocessing the same records.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Lower max-poll-records (for example to 50), add a timeout to the tax client, and make invoicing idempotent by event id so a replay cannot send a second invoice.', points: 50, why: 'Best. Each poll finishes in time, slow calls are bounded, and replays are harmless.' },
          { text: 'Raise max.poll.interval.ms to 30 minutes.', points: 25, why: 'Stops the loop for now, but a stuck consumer is detected only after 30 minutes.' },
          { text: 'Raise session.timeout.ms.', points: 5, why: 'Not the timeout that is being hit.' },
          { text: 'Add more consumer pods.', points: 15, why: 'Each one has the same batch size and the same problem.' },
        ],
      },
      explain: 'Everything returned by one poll must be processed within max.poll.interval.ms, and consumers must be safe to run twice.',
    },
    {
      title: 'Orders shown as shipped, then paid',
      brief: 'Customers see order status jump backwards: "Shipped" changes to "Paid" a second later. It happens to about 2% of orders, more under load.',
      evidence: [
        { label: 'Producer', code: `kafka.send("order-status", new StatusChanged(orderId, status));   // no key` },
        { label: 'Consumer', code: `@KafkaListener(topics = "order-status", groupId = "status-view", concurrency = "6")
void on(StatusChanged e) {
  view.setStatus(e.orderId(), e.status());   // last write wins
}` },
        { label: 'Trace for one order', lang: 'text', code: `Paid     partition 2   consumed 10:04:05.120  by thread 3
Shipped  partition 5   consumed 10:04:05.090  by thread 1` },
      ],
      diagnosis: {
        prompt: 'What is the cause?',
        options: [
          { text: 'Records are sent without a key, so events for the same order land in different partitions. Different consumers read them in parallel with no ordering between them.', points: 50, why: 'Right. Paid and Shipped of one order are in partitions 2 and 5.' },
          { text: 'Kafka delivers records out of order within a partition.', points: 0, why: 'Order within a partition is guaranteed.' },
          { text: 'concurrency = 6 is too high.', points: 20, why: 'With concurrency 1 it would be ordered, but you would lose parallelism. The key is the real fix.' },
          { text: 'The view database has a race condition.', points: 15, why: 'The writes arrive in the wrong order before they reach the database.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Use the order id as the record key so all events for an order share a partition, and add a version or timestamp check in the view so an older status never overwrites a newer one.', points: 50, why: 'Best. Ordering per order is restored, and the view is protected against replays too.' },
          { text: 'Set concurrency to 1.', points: 20, why: 'Each pod still reads different partitions, and events of one order are spread across them, so they stay unordered.' },
          { text: 'Sleep 1 s before updating the view.', points: 0, why: 'Hides the race some of the time.' },
          { text: 'Add a version check in the view only.', points: 35, why: 'Prevents going backwards, but events still arrive out of order.' },
        ],
      },
      explain: 'Kafka orders records per partition. The key decides the partition, so key by whatever needs ordering.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
