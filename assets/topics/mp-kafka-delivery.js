// Microservices: Kafka delivery guarantees in Spring. The demo follows a record through error handling
// (blocking retries, dead-letter topics, non-blocking retry topics), the dual-write problem and the
// outbox, and Kafka transactions for exactly-once between topics.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LOG = { id: 'log', lane: 'side', label: 'Partition log', sub: 'the offset moves on only after a commit' };

const SCENARIOS = [
  {
    id: 'defaults', label: 'Default error handling',
    intro: 'A listener on topic orders throws an exception for one record because a referenced customer is missing. No error handler is configured, so Spring uses the DefaultErrorHandler.',
    nodes: [
      { id: 'fail', label: 'listener throws', sub: 'offset 500' },
      { id: 'retry', label: 'retried in place', sub: '9 retries, no delay' },
      { id: 'give', label: '10th failure', sub: 'error logged' },
      { id: 'skip', label: 'offset 501', sub: 'record 500 skipped' },
      LOG,
    ],
    steps: [
      { node: 'fail', text: 'The listener throws while handling the record at offset 500.', kind: 'warn' },
      { node: 'retry', text: 'The DefaultErrorHandler seeks back and redelivers the same record. Its default back off is FixedBackOff(0, 9): 9 retries with no wait.' },
      { node: 'give', text: 'After 10 failed deliveries in a few milliseconds it gives up and logs the failed record.', kind: 'bad' },
      { node: 'log', text: 'The offset is committed past the record so the partition can continue.', kind: 'tx' },
      { node: 'skip', text: 'Processing goes on at 501. Record 500 was never handled, and only a log line remembers it.', kind: 'bad' },
    ],
    outcome: { text: 'Record skipped after 10 quick attempts', ok: false, facts: [['Default back off', 'FixedBackOff(0, 9)'], ['After that', 'logged and skipped']] },
    code: `@KafkaListener(topics = "orders", groupId = "billing")
void on(OrderPlaced e) {
    Customer c = customers.find(e.customerId())
        .orElseThrow();          // fails 10 times in a row, then is skipped
    billing.invoice(e, c);
}`,
  },
  {
    id: 'dlt', label: 'Back off and dead-letter topic',
    intro: 'The error handler now waits between attempts and, after the last one, publishes the record to a dead-letter topic.',
    nodes: [
      { id: 'fail', label: 'listener throws', sub: 'offset 500' },
      { id: 'backoff', label: '2 retries', sub: '1 s, then 2 s' },
      { id: 'publish', label: 'orders-dlt', sub: 'same partition, error headers' },
      { id: 'next', label: 'offset 501', sub: 'partition continues' },
      LOG,
    ],
    steps: [
      { node: 'fail', text: 'The record fails as before.', kind: 'warn' },
      { node: 'backoff', text: 'The handler retries with an exponential back off, giving a short outage time to pass. The consumer\'s thread waits, so the whole partition waits.' },
      { node: 'publish', text: 'When retries run out, the DeadLetterPublishingRecoverer sends the record to orders-dlt, with headers holding the exception and the original topic, partition and offset.', kind: 'ok' },
      { node: 'log', text: 'Then the original offset is committed. Nothing is lost; the failed record is waiting in the DLT.', kind: 'tx' },
      { node: 'next', text: 'The listener carries on with offset 501. Someone can inspect, fix and replay the DLT later.', kind: 'ok' },
    ],
    outcome: { text: 'Sent to orders-dlt after 3 attempts', ok: true, facts: [['DLT name', '<topic>-dlt by default'], ['Partition', 'same as the original by default']] },
    code: `@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template);   // orders -> orders-dlt
    var backOff = new ExponentialBackOff(1000, 2.0);
    backOff.setMaxAttempts(2);                                       // 2 retries
    var handler = new DefaultErrorHandler(recoverer, backOff);
    handler.addNotRetryableExceptions(ValidationException.class);   // straight to the DLT
    return handler;
}`,
  },
  {
    id: 'nonblocking', label: 'Retry topics',
    intro: 'The billing listener uses @RetryableTopic. A record fails because a partner API is down for a few minutes. Other records in the partition are fine.',
    nodes: [
      { id: 'fail', label: 'orders: fails', sub: 'attempt 1' },
      { id: 'retrytopic', label: 'orders-retry', sub: 'waits, attempt 2, 3' },
      { id: 'goes', label: 'orders keeps moving', sub: 'offsets 501, 502 …' },
      { id: 'dlt', label: 'orders-dlt', sub: 'if every attempt fails' },
      LOG,
    ],
    steps: [
      { node: 'fail', text: 'The first attempt fails on the main topic.', kind: 'warn' },
      { node: 'retrytopic', text: 'Instead of retrying in place, Spring publishes the record to a retry topic, where it is consumed again after the back off.' },
      { node: 'log', text: 'The main topic\'s offset is committed straight away.', kind: 'tx' },
      { node: 'goes', text: 'Records after it are processed without waiting. A slow retry no longer blocks the partition.', kind: 'ok' },
      { node: 'dlt', text: 'If the last attempt fails, the record goes to the DLT. The cost: a retried record is processed after records that came later, so per-key order is lost.', kind: 'warn' },
    ],
    outcome: { text: 'Partition keeps moving while one record waits', ok: true, facts: [['Default', '3 attempts, 1 s apart'], ['Trade-off', 'no ordering for retried records']] },
    code: `@RetryableTopic(attempts = "4")      // 1 try + 3 retries via retry topics
@KafkaListener(topics = "orders", groupId = "billing")
void on(OrderPlaced e) {
    partnerApi.register(e);
}

@DltHandler
void failed(OrderPlaced e) {
    alerts.raise("billing failed for order " + e.orderId());
}`,
  },
  {
    id: 'dualwrite', label: 'Save, then send',
    intro: 'The order service saves an order in PostgreSQL and then publishes OrderPlaced to Kafka. Kafka is briefly unreachable after the database commit.',
    nodes: [
      { id: 'save', label: 'save order', sub: 'database commit' },
      { id: 'send', label: 'kafka.send()', sub: 'broker unreachable' },
      { id: 'lost', label: 'event lost', sub: 'no retry left' },
      { id: 'drift', label: 'shipping never knows', sub: 'order stuck' },
      LOG,
    ],
    steps: [
      { node: 'save', text: 'The order is committed in the database. That part is done.', kind: 'ok' },
      { node: 'send', text: 'The producer retries until delivery.timeout.ms (2 minutes by default) runs out, or the pod is restarted in the meantime.', kind: 'warn' },
      { node: 'lost', text: 'The send fails for good. There is nothing to roll back the database with, so the order exists but the event does not.', kind: 'bad' },
      { node: 'log', text: 'Kafka has no record of the order. Sending first and saving second only flips the problem: events for orders that do not exist.', kind: 'tx' },
      { node: 'drift', text: 'Shipping never hears of the order. Two systems that must agree are now out of sync.', kind: 'bad' },
    ],
    outcome: { text: 'Order saved, event never sent', ok: false, facts: [['Name', 'the dual-write problem'], ['Fix', 'transactional outbox']] },
    code: `@Transactional
public void place(Order o) {
    orders.save(o);
}   // commit

// later, outside the transaction
kafka.send("orders", o.id().toString(), new OrderPlaced(o.id()));   // may fail`,
  },
  {
    id: 'outbox', label: 'Transactional outbox',
    intro: 'The order service writes the order and an outbox row in one database transaction. A relay (a polling job or a CDC tool such as Debezium) publishes outbox rows to Kafka.',
    nodes: [
      { id: 'tx', label: 'one transaction', sub: 'order + outbox row' },
      { id: 'relay', label: 'relay reads outbox', sub: 'unsent rows' },
      { id: 'publish', label: 'publish to Kafka', sub: 'retries until acked' },
      { id: 'mark', label: 'mark sent', sub: 'or delete the row' },
      LOG,
    ],
    steps: [
      { node: 'tx', text: 'The order and the event are written in the same database transaction: both exist or neither does.', kind: 'ok' },
      { node: 'relay', text: 'The relay picks up rows that are not yet sent, in order.' },
      { node: 'publish', text: 'It publishes them, retrying while Kafka is unavailable. The event cannot be lost, because the row is still there.', kind: 'ok' },
      { node: 'mark', text: 'Only after Kafka acknowledges does the relay mark the row as sent. A crash just before that means the event is sent again.', kind: 'warn' },
      { node: 'log', text: 'So the outbox gives at-least-once delivery. Consumers deduplicate by event id.', kind: 'tx' },
    ],
    outcome: { text: 'Event sent at least once', ok: true, facts: [['Guarantee', 'no lost events, possible duplicates'], ['Consumers', 'deduplicate by event id']] },
    code: `@Transactional
public void place(Order o) {
    orders.save(o);
    outbox.save(new OutboxEvent(UUID.randomUUID(), "orders",
        o.id().toString(), json(new OrderPlaced(o.id()))));
}

// Relay (simplified): publish unsent rows, then mark them
for (OutboxEvent e : outbox.findUnsent(100)) {
    kafka.send(e.topic(), e.key(), e.payload()).get();   // wait for the ack
    outbox.markSent(e.id());
}`,
  },
  {
    id: 'eos', label: 'Exactly-once between topics',
    intro: 'A service reads payments, computes a ledger entry and writes it to ledger. Producer transactions are enabled, so the output and the consumer\'s offsets are committed together. Downstream consumers use isolation.level=read_committed.',
    nodes: [
      { id: 'read', label: 'read payments', sub: 'offset 900' },
      { id: 'write', label: 'write to ledger', sub: 'inside a transaction' },
      { id: 'offsets', label: 'send offsets', sub: 'in the same transaction' },
      { id: 'commit', label: 'commit', sub: 'all or nothing' },
      LOG,
    ],
    steps: [
      { node: 'read', text: 'The listener container starts a Kafka transaction and hands the record to the listener.' },
      { node: 'write', text: 'The ledger record is sent with the transactional producer. It is written, but marked as uncommitted.' },
      { node: 'offsets', text: 'The consumer\'s new offset (901) is added to the same transaction.' },
      { node: 'commit', text: 'The transaction commits: the output and the offset become visible together. If it crashes first, both are aborted and the record is read again.', kind: 'ok' },
      { node: 'log', text: 'read_committed consumers never see aborted output. This covers Kafka-to-Kafka work only; a database write or an email inside the listener is not part of it.', kind: 'tx' },
    ],
    outcome: { text: 'Output and offset committed together', ok: true, facts: [['Enable', 'spring.kafka.producer.transaction-id-prefix'], ['Readers', 'isolation.level=read_committed']] },
    code: `spring:
  kafka:
    producer:
      transaction-id-prefix: ledger-tx-     # turns on Kafka transactions
    consumer:
      isolation-level: read_committed       # default is read_uncommitted`,
  },
];

export const lesson = {
  prefix: 'kd',
  description: 'Kafka delivery guarantees with Spring for Apache Kafka: DefaultErrorHandler retries, back off and dead-letter topics, @RetryableTopic non-blocking retries, the dual-write problem and the transactional outbox, idempotent consumers, idempotent producers and exactly-once with Kafka transactions.',
  versions: ['Spring Boot 4.x', 'Spring for Apache Kafka 4', 'Apache Kafka 4.x'],
  basics: {
    what: [
      'Messaging systems give at-most-once (may lose, never repeats), at-least-once (never loses, may repeat) or exactly-once (each effect happens once) delivery. Kafka with Spring is at-least-once by default, so the real work is handling failures and duplicates.',
      'Delivery problems happen in three places: a listener that fails on a record, a service that must update its database and send an event together, and a pipeline that reads, transforms and writes Kafka records.',
    ],
    how: [
      'When a listener throws, Spring\'s DefaultErrorHandler redelivers the record (9 retries with no wait by default), then logs it and moves on. Configure a back off and a DeadLetterPublishingRecoverer so failed records go to a dead-letter topic instead of only a log line.',
      'Blocking retries hold up the whole partition. @RetryableTopic moves failed records to retry topics so the partition keeps going, at the cost of ordering for those records.',
      'Saving to a database and then sending to Kafka can lose events if the send fails. The transactional outbox writes the event into the same database transaction and publishes it afterwards.',
      'Kafka producers are idempotent by default (acks=all, enable.idempotence=true), so broker retries do not create duplicates in the log. Kafka transactions extend this to consume-transform-produce: output and offsets commit together.',
      'Exactly-once covers only Kafka. Anything else a consumer does, such as database writes or emails, must be made idempotent, usually with a processed-event table keyed by event id.',
    ],
    terms: [
      ['At-least-once', 'Nothing is lost, but a record may be processed more than once.'],
      ['DefaultErrorHandler', 'Spring Kafka\'s error handler: retries a failed record, then hands it to a recoverer.'],
      ['Dead-letter topic (DLT)', 'A topic for records that failed every attempt. <topic>-dlt by default.'],
      ['@RetryableTopic', 'Non-blocking retries through separate retry topics.'],
      ['Dual write', 'Updating a database and a message broker separately, so a crash can leave them out of sync.'],
      ['Transactional outbox', 'Writing the event to an outbox table in the same database transaction, then publishing it.'],
      ['read_committed', 'A consumer setting that hides records from aborted Kafka transactions.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// Retries with a back off, then the dead-letter topic
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var backOff = new ExponentialBackOff(1000, 2.0);
    backOff.setMaxAttempts(2);
    return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(template), backOff);
}

// Idempotent consumer: a replay does nothing
@KafkaListener(topics = "orders", groupId = "billing")
@Transactional
void on(OrderPlaced e) {
    if (processedEvents.insertIfAbsent(e.eventId())) {    // unique key on event_id
        billing.invoice(e);
    }
}`,
    },
    readMore: [
      { title: 'Handling exceptions', url: 'https://docs.spring.io/spring-kafka/reference/kafka/annotation-error-handling.html', note: 'Spring for Apache Kafka: DefaultErrorHandler and dead-letter publishing' },
      { title: 'Non-blocking retries', url: 'https://docs.spring.io/spring-kafka/reference/retrytopic.html', note: 'Spring for Apache Kafka: @RetryableTopic' },
      { title: 'Kafka design', url: 'https://kafka.apache.org/44/design/design/', note: 'Apache Kafka docs: delivery semantics, idempotence and transactions' },
      { title: 'Producer configs', url: 'https://kafka.apache.org/44/configuration/producer-configs/', note: 'Apache Kafka docs: acks, enable.idempotence and their defaults' },
    ],
  },
  sayIt: 'Kafka with Spring is at-least-once by default, so I design for duplicates and failures. For failing records I configure the DefaultErrorHandler with a back off and a dead-letter topic, because by default it retries nine times without waiting and then just logs and skips the record, and I mark errors that will never succeed as not retryable. If blocking a partition is too costly, @RetryableTopic retries through separate topics, giving up ordering for those records. When a service must save data and publish an event, I use a transactional outbox instead of a dual write. Exactly-once with Kafka transactions only covers Kafka-to-Kafka work, so every consumer with side effects deduplicates by event id.',
  demoTitle: 'Follow the record',
  demoIntro: 'Pick a scenario and step through what happens to a record when processing fails, when a database and Kafka must agree, and inside a Kafka transaction.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Kafka delivery scenarios'),
  code: [
    {
      label: 'Error handler',
      note: 'Limited retries with a back off, then a dead-letter topic. Never retry forever.',
      bad: { title: 'Retry forever', code: `new DefaultErrorHandler(new FixedBackOff(5000, FixedBackOff.UNLIMITED_ATTEMPTS));
// one bad record blocks its partition until someone notices the lag` },
      good: { title: 'Bounded, with a DLT', code: `var backOff = new ExponentialBackOff(1000, 2.0);
backOff.setMaxAttempts(3);
var handler = new DefaultErrorHandler(
    new DeadLetterPublishingRecoverer(template), backOff);
handler.addNotRetryableExceptions(ValidationException.class,
                                  InvalidPayloadException.class);` },
    },
    {
      label: 'Dual write',
      note: 'One transaction for the data and the event, then publish.',
      bad: { title: 'Two separate writes', code: `orders.save(order);                     // commits
kafka.send("orders", key, event);       // can fail after the commit` },
      good: { title: 'Outbox', code: `@Transactional
void place(Order o) {
    orders.save(o);
    outbox.save(OutboxEvent.of("orders", o.id(), new OrderPlaced(o.id())));
}
// a relay or CDC (Debezium) publishes outbox rows to Kafka` },
    },
    {
      label: 'Guarantees',
      lang: 'text',
      code: `Producer      acks=all + enable.idempotence=true (defaults)
              -> broker retries never duplicate a record in the log

Consumer      commit after processing (Spring default)
              -> at-least-once: replays after crashes and rebalances

Kafka -> Kafka  transactions (transaction-id-prefix) + read_committed
              -> output and offsets commit together: exactly-once

Kafka -> DB, email, HTTP
              -> not covered: deduplicate by event id`,
    },
  ],
  misconceptions: [
    { wrong: 'Spring Kafka stops on a failing record until it is fixed.', right: 'By default the DefaultErrorHandler tries 10 times quickly, logs the record and moves on. Without a recoverer, the record is effectively dropped.' },
    { wrong: 'Exactly-once means my listener runs once per record.', right: 'Kafka transactions make Kafka output and offsets atomic. The listener can still run more than once, and side effects outside Kafka repeat.' },
    { wrong: 'Sending the event after the database commit is safe enough.', right: 'A crash or broker outage between the two loses the event. Use an outbox, or CDC on the outbox table.' },
    { wrong: 'Retry topics are always better than blocking retries.', right: 'They keep the partition moving but give up ordering for retried records. For events that must be applied in order, blocking retries plus a DLT may be the right choice.' },
    { wrong: 'A dead-letter topic is the end of the story.', right: 'Records in the DLT need monitoring, an owner, and a way to replay them once the cause is fixed.' },
  ],
  followUps: [
    { q: 'What should go straight to the DLT without retries?', a: 'Errors that will fail the same way every time: bad payloads, deserialization and validation errors, unknown event types. Mark them not retryable. Retry only what can succeed later, such as timeouts and unavailable dependencies.' },
    { q: 'How do you replay a dead-letter topic?', a: 'Fix the cause, then run a small consumer, or a tool, that reads the DLT and republishes records to the original topic, relying on idempotent consumers. The DLT headers record where each record came from and why it failed.' },
    { q: 'Why can auto-created retry and DLT topics cause trouble?', a: 'Spring\'s auto-created retry topics have one partition by default, and the dead-letter recoverer publishes to the same partition number as the original record by default. Create these topics yourself with as many partitions as the source.' },
    { q: 'How does an idempotent producer avoid duplicates?', a: 'The broker gives the producer an id and tracks a sequence number per partition. If a retry sends a batch the broker has already written, the broker recognises the sequence and does not write it again.' },
    { q: 'Outbox with polling or with CDC?', a: 'Polling is simple and needs only the database, but adds query load and latency. CDC tools such as Debezium read the database\'s change log, so publishing is fast and in commit order, at the cost of running more infrastructure.' },
  ],
  review: [
    {
      title: 'One partition stopped for six hours',
      brief: 'Lag on partition 7 of the payments topic grew for six hours while all other partitions were fine. The consumer logs repeat the same error every 5 seconds.',
      evidence: [
        { label: 'KafkaConfig.java', code: `@Bean
DefaultErrorHandler errorHandler() {
  // "never lose a payment"
  return new DefaultErrorHandler(new FixedBackOff(5000, FixedBackOff.UNLIMITED_ATTEMPTS));
}` },
        { label: 'Consumer log', lang: 'log', code: `ERROR Listener failed; payments-7@88412
Caused by: InvalidFormatException:
  Cannot deserialize value of type 'BigDecimal' from String "12,50"
... same record, every 5 s, 4,300 times` },
      ],
      diagnosis: {
        prompt: 'Why is the partition stuck?',
        options: [
          { text: 'The error handler retries forever, and the record can never succeed because its payload is malformed. Blocking retries hold every later record in partition 7 behind it.', points: 50, why: 'Right. The same offset fails 4,300 times; nothing after it is processed.' },
          { text: 'The consumer for partition 7 crashed.', points: 10, why: 'It is alive and retrying the same record every 5 s.' },
          { text: 'Partition 7 has a hot key.', points: 15, why: 'A hot key makes lag grow slowly. Here not a single record moves.' },
          { text: 'The broker for partition 7 is down.', points: 5, why: 'The consumer is reading the record fine; the listener fails on it.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'A bounded back off with a DeadLetterPublishingRecoverer, payload errors marked not retryable so they go straight to payments-dlt, and an alert on DLT records.', points: 50, why: 'Best. Bad records leave the partition at once, nothing is lost, and someone is told.' },
          { text: 'Skip the record by moving the group\'s offset by hand.', points: 20, why: 'Unblocks this time, loses the payment, and the next bad record does it again.' },
          { text: 'Switch to @RetryableTopic with unlimited attempts.', points: 15, why: 'The partition moves, but the record cycles through retry topics forever.' },
          { text: 'Fix the producer that sent "12,50".', points: 30, why: 'Necessary too, but consumers must still survive bad records.' },
        ],
      },
      explain: 'Retry what can succeed later, a bounded number of times. Everything else belongs in a dead-letter topic, quickly.',
    },
    {
      title: 'Orders that shipping never received',
      brief: 'After a Kafka broker restart, 37 orders were placed and paid but never shipped. They are in the orders database; shipping has never heard of them.',
      evidence: [
        { label: 'OrderService.java', code: `public Order place(Cart cart) {
  Order o = tx.execute(s -> orders.save(Order.from(cart)));
  kafka.send("orders", o.id().toString(), new OrderPlaced(o.id()));
  return o;
}` },
        { label: 'Order service log', lang: 'log', code: `ERROR KafkaProducerException: Failed to send
Caused by: org.apache.kafka.common.errors.TimeoutException:
  Expiring 37 record(s) for orders-2: 120003 ms has passed since batch creation` },
      ],
      diagnosis: {
        prompt: 'What is the cause?',
        options: [
          { text: 'A dual write: the order is committed to the database, then sent to Kafka separately. When the send failed after delivery.timeout.ms, nothing put the event back, so the database and Kafka disagree.', points: 50, why: 'Right. The log shows 37 records expired after 120 s, matching the 37 lost orders.' },
          { text: 'Shipping\'s consumer skipped the records.', points: 10, why: 'The records never reached Kafka.' },
          { text: 'The producer is not idempotent.', points: 15, why: 'Idempotence prevents duplicates; it cannot deliver records that expired.' },
          { text: 'The broker restart lost committed records.', points: 5, why: 'The records were never acknowledged by the broker.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'A transactional outbox: write the order and an outbox row in one transaction, publish outbox rows with a relay or CDC, and make shipping deduplicate by event id. Then republish the 37 missing events.', points: 50, why: 'Best. Events can no longer be lost, and duplicates from the relay are harmless.' },
          { text: 'Raise delivery.timeout.ms to 10 minutes.', points: 15, why: 'Survives a longer outage, but a pod restart still loses pending events.' },
          { text: 'Send to Kafka first, then save the order.', points: 5, why: 'Now Kafka can have events for orders that were never saved.' },
          { text: 'Catch the send error and retry in a loop.', points: 20, why: 'Helps during short outages; a crash during the loop still loses the event.' },
        ],
      },
      explain: 'Writing to a database and Kafka separately cannot be made atomic. Put the event in the database transaction and publish it from there.',
    },
    {
      title: 'Duplicate emails with exactly-once turned on',
      brief: 'The notification service enabled Kafka transactions to get exactly-once. Customers still occasionally get two "order shipped" emails, always around deploys.',
      evidence: [
        { label: 'application.yaml', lang: 'yaml', code: `spring.kafka.producer.transaction-id-prefix: notif-tx-
spring.kafka.consumer.isolation-level: read_committed` },
        { label: 'Listener', code: `@KafkaListener(topics = "shipments", groupId = "notifications")
void on(Shipped e) {
  mail.send(e.customerEmail(), "Your order is on its way");
  kafka.send("notifications-sent", e.orderId(), new NotificationSent(e.orderId()));
}` },
        { label: 'Log around a deploy', lang: 'log', code: `10:02:11 mail sent order=5512
10:02:11 SIGTERM, container stopping; transaction aborted
10:02:19 (new pod) mail sent order=5512` },
      ],
      diagnosis: {
        prompt: 'Why are emails duplicated?',
        options: [
          { text: 'Kafka transactions only make the Kafka output and the offset atomic. The email was sent, then the transaction was aborted at shutdown, so the record was read again and the email was sent again.', points: 50, why: 'Right. Sending an email is outside Kafka and cannot be rolled back.' },
          { text: 'read_committed is not working.', points: 10, why: 'It works: the aborted NotificationSent record is hidden. The email is the problem.' },
          { text: 'The producer is not idempotent.', points: 10, why: 'The duplicate is an email, not a Kafka record.' },
          { text: 'Graceful shutdown is broken.', points: 25, why: 'A better shutdown makes it rarer, but any crash can still cause it.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Make the email step idempotent: record each sent notification by event id in a table (unique key) and skip ones already sent, or pass an idempotency key to the email provider.', points: 50, why: 'Best. A replay finds the record and sends nothing.' },
          { text: 'Send the email after the Kafka transaction commits.', points: 30, why: 'Duplicates turn into lost emails when the pod dies after the commit.' },
          { text: 'Turn transactions off again.', points: 10, why: 'Duplicates stay, and the Kafka output loses its guarantees too.' },
          { text: 'Increase the shutdown timeout.', points: 20, why: 'Fewer duplicates during deploys only.' },
        ],
      },
      explain: 'Exactly-once in Kafka stops at Kafka. Side effects elsewhere need their own idempotency.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
