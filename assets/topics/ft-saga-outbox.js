// Fintech: sagas and the outbox pattern, for money that crosses service boundaries.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SAGA = { id: 'saga', lane: 'side', label: 'Transfer record', sub: 'which step are we at?' };

const SCENARIOS = [
  {
    id: 'dual', label: 'The lost event',
    intro: 'The wallet service saves a debit and then publishes an event to Kafka. It crashes between the two.',
    nodes: [
      { id: 'save', label: 'commit debit', sub: 'database' },
      { id: 'crash', label: 'crash' },
      { id: 'publish', label: 'publish event', sub: 'never happens' },
      { id: 'other', label: 'payout service', sub: 'hears nothing' },
      SAGA,
    ],
    steps: [
      { node: 'save', text: 'The customer\'s balance goes down by $200.' },
      { node: 'crash', text: 'The pod is stopped by a deploy.', kind: 'bad' },
      { node: 'publish', text: 'The event only existed in memory, so it is gone.' },
      { node: 'other', text: 'Nobody sends the payout, and no error is logged.' },
      { node: 'saga', text: 'The transfer is stuck. The customer paid and nothing arrives.', kind: 'bad' },
    ],
    outcome: { text: 'Debited, but no payout', ok: false, facts: [['Name', 'dual write problem'], ['Cause', 'two systems, no shared transaction']] },
  },
  {
    id: 'outbox', label: 'With an outbox',
    intro: 'The same crash, but the event is first written to a table in the same database.',
    nodes: [
      { id: 'tx', label: 'one transaction', sub: 'debit + outbox row' },
      { id: 'crash', label: 'crash' },
      { id: 'relay', label: 'relay reads outbox', sub: 'after restart' },
      { id: 'other', label: 'payout service', sub: 'skips repeats' },
      SAGA,
    ],
    steps: [
      { node: 'tx', text: 'The debit and the event are saved together, or neither is.' },
      { node: 'crash', text: 'The pod stops, but the outbox row is safe.', kind: 'warn' },
      { node: 'relay', text: 'A relay finds the unsent row, publishes it and marks it as sent.' },
      { node: 'other', text: 'If the relay crashes before marking it, the event is sent twice. The consumer remembers event ids and skips the repeat.' },
      { node: 'saga', text: 'The transfer continues where it stopped.', kind: 'ok' },
    ],
    outcome: { text: 'Event delivered at least once', ok: true, facts: [['Producer', 'at least once'], ['Consumer', 'must skip repeats']] },
  },
  {
    id: 'compensate', label: 'A step fails',
    intro: 'A transfer to another bank: reserve the money, check for fraud, send it. The other bank says the account is closed.',
    nodes: [
      { id: 'reserve', label: 'reserve $200', sub: 'committed' },
      { id: 'fraud', label: 'fraud check', sub: 'passed' },
      { id: 'send', label: 'send to bank', sub: 'account closed' },
      { id: 'undo', label: 'release $200', sub: 'compensation' },
      SAGA,
    ],
    steps: [
      { node: 'reserve', text: 'The money moves to an in-transit account. The customer cannot spend it.' },
      { node: 'fraud', text: 'The check passes.' },
      { node: 'send', text: 'A clear "no" from the other bank. Nothing was sent.', kind: 'bad' },
      { node: 'saga', text: 'The state changes to COMPENSATING, so a restart knows what to do.', kind: 'tx' },
      { node: 'undo', text: 'A new journal moves the money back to the customer.', kind: 'ok' },
    ],
    outcome: { text: 'Money returned to the customer', ok: true, facts: [['Undo', 'a new journal, not a rollback'], ['Must', 'succeed in the end, so retry it']] },
  },
  {
    id: 'pivot', label: 'The point of no return',
    intro: 'The same transfer over an instant rail. After sending, updating our own ledger fails.',
    nodes: [
      { id: 'before', label: 'reserve, check', sub: 'can be undone' },
      { id: 'send', label: 'send payment', sub: 'final' },
      { id: 'after', label: 'post to ledger', sub: 'fails' },
      { id: 'retry', label: 'retry until done', sub: 'only forward' },
      SAGA,
    ],
    steps: [
      { node: 'before', text: 'Every step that might say no comes first.' },
      { node: 'send', text: 'The payment is final. From here we cannot go back.', kind: 'warn' },
      { node: 'after', text: 'The database is down for a minute.' , kind: 'bad' },
      { node: 'saga', text: 'The state is SENT. Releasing the money now would give the customer $200 for free.', kind: 'tx' },
      { node: 'retry', text: 'The remaining steps cannot be refused, only delayed. We repeat them until they work.', kind: 'ok' },
    ],
    outcome: { text: 'Finished by moving forward', ok: true, facts: [['Before the pivot', 'undo'], ['After the pivot', 'retry']] },
  },
];

export const lesson = {
  prefix: 'ftsaga',
  description: 'Sagas and the outbox pattern for payments: lost events, at-least-once delivery, compensation and the point of no return.',
  versions: ['Fintech', 'Spring Boot 4.x'],
  related: ['mp-kafka-delivery', 'web-idempotency', 'data-transactional', 'inc-duplicate-payments', 'sd-marketplace'],
  basics: {
    what: [
      'A transfer often touches several services and an outside bank. They cannot share one database transaction.',
      'A saga is a list of small transactions with a plan for each failure. An outbox makes sure the message that starts the next step is never lost.',
    ],
    how: [
      'Save the state of the whole transfer in one place, before the first step.',
      'Run each step as its own local transaction, safe to repeat.',
      'Write the event for the next step to an outbox table in the same transaction.',
      'Put steps that can fail before the step you cannot undo.',
      'Before that point, undo with new actions. After it, retry until done.',
    ],
    terms: [
      ['Dual write', 'Saving to two systems without a shared transaction. One can fail.'],
      ['Outbox', 'A table of messages to send, written with the business data.'],
      ['Relay', 'The process that reads the outbox and publishes, by polling or change data capture.'],
      ['Compensation', 'A new action that undoes a finished step.'],
      ['Pivot', 'The step after which the saga can only go forward.'],
      ['Orchestration', 'One component tells each service what to do. In choreography, services react to events.'],
    ],
    example: {
      title: 'Outbox table', lang: 'sql',
      code: `create table outbox (
  id           uuid primary key,        -- also the event id
  aggregate_id uuid        not null,    -- Kafka key, keeps order per transfer
  type         varchar(80) not null,
  payload      jsonb       not null,
  created_at   timestamptz not null default now(),
  sent_at      timestamptz
);
create index outbox_unsent on outbox (created_at) where sent_at is null;`,
    },
    readMore: [
      { title: 'Transactional outbox', url: 'https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html', note: 'AWS: the pattern and its trade-offs' },
      { title: 'Saga pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/saga', note: 'Azure Architecture Center: orchestration, pivot and compensation' },
    ],
  },
  sayIt: 'I do not try to make one transaction span services and banks. I use an orchestrated saga with a stored state, so a restart knows where it was. Each step is a local transaction that is safe to repeat, and it writes its event to an outbox in the same commit, which removes the dual write problem. The relay delivers at least once, so consumers store event ids and skip repeats. I order the steps so everything that can refuse, such as balance and fraud checks, comes before the pivot, which is sending the money. Before the pivot I compensate with new journals. After it I only move forward and retry, and I alert on transfers that stay in one state too long.',
  demoTitle: 'Where transfers break',
  demoIntro: 'A lost event, the outbox fix, an undo, and a step that cannot be undone.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Saga and outbox scenarios'),
  code: [
    {
      label: 'Outbox',
      bad: { title: 'Save, then publish', code: `@Transactional
void debit(Transfer t) {
    ledger.reserve(t);
    kafka.send("transfers", event(t));  // sent even if the commit fails later
}` },
      good: { title: 'Save both, publish later', code: `@Transactional
void debit(Transfer t) {
    ledger.reserve(t);
    outbox.add(event(t));               // same commit
}

@Scheduled(fixedDelay = 500)
@Transactional
void relay() {
    // SELECT ... WHERE sent_at IS NULL ORDER BY created_at
    // LIMIT 100 FOR UPDATE SKIP LOCKED
    for (OutboxRow row : outbox.lockNextBatch(100)) {
        kafka.send("transfers", row.aggregateId(), row.payload()).join();
        outbox.markSent(row.id());
    }
}` },
      note: 'With SKIP LOCKED, two relays can swap the order of events. If order per transfer matters, run one relay per partition or use change data capture.',
    },
    {
      label: 'Orchestrator',
      code: `void advance(Transfer t) {              // called again until the state is final
    switch (t.state()) {
        case CREATED      -> { ledger.reserve(t);  t.to(RESERVED); }
        case RESERVED     -> t.to(fraud.check(t).passed() ? READY : COMPENSATING);
        case READY        -> {
            switch (bank.send(t).status()) {    // same transfer id each time
                case ACCEPTED -> t.to(SENT);            // pivot: no way back
                case REJECTED -> t.to(COMPENSATING);
                case UNKNOWN  -> inquiries.schedule(t); // stay in READY
            }
        }
        case SENT         -> { ledger.complete(t); t.to(DONE); }
        case COMPENSATING -> { ledger.release(t);  t.to(FAILED); }
        case DONE, FAILED -> { }
    }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'kafka.send inside @Transactional is atomic with the database.', right: 'The message can leave before the commit, and the commit can still fail.' },
    { wrong: 'An outbox gives exactly-once delivery.', right: 'It gives at-least-once. The consumer makes repeats harmless.' },
    { wrong: 'Compensation is a rollback.', right: 'The first step was visible to others. Compensation is a new action, and both stay in the history.' },
    { wrong: 'Every step can be undone.', right: 'A final payment cannot. Put it last among the steps that can fail.' },
  ],
  followUps: [
    { q: 'Orchestration or choreography?', a: 'For money I prefer orchestration, because one place shows the state of every transfer. Choreography fits side effects such as emails.' },
    { q: 'What if compensation keeps failing?', a: 'Retry with growing waits, then alert a person. The money stays in the in-transit account, so nothing is lost while we look.' },
    { q: 'Why not two-phase commit?', a: 'Outside banks do not take part in it, and a failed coordinator can leave locks open in every service.' },
    { q: 'How do you clean the outbox?', a: 'Delete or archive sent rows after some days, in small batches. Partitioning by day makes this one quick command.' },
  ],
  review: [
    {
      title: 'Customers debited, payouts missing',
      brief: 'After each deploy, 5 to 10 transfers stay in RESERVED for ever. No errors are logged.',
      evidence: [
        { label: 'TransferService', code: `public void start(Transfer t) {
    tx.executeWithoutResult(s -> ledger.reserve(t));
    kafkaTemplate.send("transfer-reserved", t.id().toString(), event(t));
}` },
        { label: 'Log around a deploy', lang: 'log', code: `14:02:10.120 reserved transfer=77 amount=20000
14:02:10.121 SIGTERM received, shutting down
(no "transfer-reserved" record for 77 in Kafka)` },
      ],
      diagnosis: {
        prompt: 'Why are these transfers stuck?',
        options: [
          { text: 'The debit is committed, but the process stops before the event reaches Kafka, and nothing remembers that it still has to be sent.', points: 50, why: 'Right. This is the dual write problem.' },
          { text: 'Kafka loses messages during deploys.', points: 5, why: 'The record was never sent.' },
          { text: 'The consumer is too slow.', points: 5, why: 'There is no record to consume.' },
          { text: 'The database transaction rolled back.', points: 5, why: 'The ledger shows the reservation.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Write the event to an outbox in the same transaction, relay it, make the consumer skip known event ids, and alert on transfers that stay RESERVED for more than a few minutes.', points: 50, why: 'Best. It fixes the cause and shows the next problem early.' },
          { text: 'Send the event before the debit.', points: 5, why: 'Now a payout can happen without a debit, which is worse.' },
          { text: 'Add graceful shutdown.', points: 20, why: 'Useful, but a crash or a lost node still loses events.' },
          { text: 'Move kafkaTemplate.send into the transaction.', points: 10, why: 'The send still does not depend on the commit.' },
        ],
      },
      explain: 'If two systems must agree, write to one and let it feed the other.',
    },
    {
      title: 'Free money after a timeout',
      brief: 'Some customers got their money back and the receiver was paid too. All cases have a bank timeout.',
      evidence: [
        { label: 'Orchestrator', code: `try {
    bank.send(t);
    t.to(SENT);
} catch (Exception e) {
    ledger.release(t);     // give the money back
    t.to(FAILED);
}` },
        { label: 'Log', lang: 'log', code: `09:15:02 transfer=310 bank.send: Read timed out
09:15:02 transfer=310 released 50000 to customer
09:15:04 bank report: transfer=310 COMPLETED` },
      ],
      diagnosis: {
        prompt: 'What is wrong?',
        options: [
          { text: 'A timeout is treated as a refusal, so the saga compensates although the bank completed the payment.', points: 50, why: 'Right. The log shows COMPLETED two seconds later.' },
          { text: 'The bank processed the payment twice.', points: 5, why: 'Once. The second payout is our release.' },
          { text: 'The timeout is too short.', points: 15, why: 'A longer one makes it rarer but keeps the bug.' },
          { text: 'The ledger released twice.', points: 5, why: 'There is one release.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Compensate only after a clear refusal. For a timeout, keep the money reserved and ask the bank by transfer id until the answer is known.', points: 50, why: 'Best. Unknown gets its own path.' },
          { text: 'Retry the send with a new transfer id.', points: 0, why: 'That can pay the receiver twice.' },
          { text: 'Never compensate.', points: 10, why: 'Then refused transfers keep customers\' money.' },
          { text: 'Have support check every timeout.', points: 15, why: 'Safe but slow. Fine only as the last step.' },
        ],
      },
      explain: 'Undo only what you know did not happen.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
