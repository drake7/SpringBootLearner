// Incidents: duplicate payments after retry. The demo follows a card charge through timeouts,
// retries and redelivery, and the idempotency fixes that make repeats harmless.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const PSP = { id: 'psp', lane: 'side', label: 'Payment provider', sub: 'charges the card' };

const SCENARIOS = [
  {
    id: 'timeout', label: 'The incident: timeout, then retry',
    intro: 'Friday evening, the payment provider is slow. The checkout app shows "Something went wrong" and customers tap Pay again.',
    nodes: [
      { id: 'app', label: 'app: POST /payments', sub: '₹4,999' },
      { id: 'svc', label: 'payment service', sub: '5 s read timeout' },
      { id: 'err', label: '504 to the app', sub: 'outcome unknown' },
      { id: 'again', label: 'customer taps Pay again', sub: 'new request' },
      { id: 'twice', label: 'charged twice', sub: '₹9,998 taken' },
      PSP,
    ],
    steps: [
      { node: 'app', text: 'The app sends the payment.' },
      { node: 'svc', text: 'The service asks the provider to charge the card.' },
      { node: 'psp', text: 'The provider charges the card after 6 seconds, but the service stopped waiting at 5.' },
      { node: 'err', text: 'The service treats the timeout as failure and answers 504. It does not know the charge succeeded.', kind: 'bad' },
      { node: 'again', text: 'The app (or the customer) retries. To the service it looks like a brand new payment.' },
      { node: 'twice', text: 'A second charge goes through. Support tickets and chargebacks follow.', kind: 'bad' },
    ],
    outcome: { text: 'Customer charged twice', ok: false, facts: [['Root cause', 'timeout ≠ failure'], ['Missing', 'idempotency key']] },
    code: `02 Dec 19:41:07 POST /payments order=8812 amount=4999 -> calling PSP
02 Dec 19:41:12 PSP read timeout after 5000 ms -> 504
02 Dec 19:41:15 POST /payments order=8812 amount=4999 -> calling PSP
02 Dec 19:41:16 PSP charge ch_2 succeeded
(PSP dashboard: ch_1 succeeded 19:41:13, ch_2 succeeded 19:41:16)`,
  },
  {
    id: 'idemkey', label: 'Fix 1: an idempotency key',
    intro: 'The app now creates one Idempotency-Key per checkout and sends it with every attempt. The service records keys in a table with a unique constraint.',
    nodes: [
      { id: 'first', label: 'attempt 1', sub: 'key K, row IN_PROGRESS' },
      { id: 'retry', label: 'attempt 2', sub: 'same key K' },
      { id: 'lookup', label: 'insert fails', sub: 'key exists' },
      { id: 'answer', label: 'return stored result', sub: 'or 409 while in progress' },
      PSP,
    ],
    steps: [
      { node: 'first', text: 'Before calling the provider, the service inserts (K, request hash, IN_PROGRESS). The unique key means only one request can own K.' },
      { node: 'psp', text: 'The provider charges once. When the result arrives, the row is updated to SUCCEEDED with the response.' },
      { node: 'retry', text: 'The retry carries the same key.' },
      { node: 'lookup', text: 'The insert hits the unique constraint, so the service reads the existing row instead of charging.' },
      { node: 'answer', text: 'It returns the stored response, or 409 if the first attempt is still running. A different body with the same key gets 422.', kind: 'ok' },
    ],
    outcome: { text: 'Retry returns the first result', ok: true, facts: [['Key', 'one per checkout, from the client'], ['Guard', 'unique constraint']] },
    code: `create table idempotency_keys (
  key          varchar(64) primary key,
  request_hash char(64)    not null,
  status       varchar(16) not null,     -- IN_PROGRESS, SUCCEEDED, FAILED
  response     jsonb,
  created_at   timestamptz not null default now()
);`,
  },
  {
    id: 'pspkey', label: 'Fix 2: pass the key to the provider',
    intro: 'Even with your own table, a crash between the provider call and your update could lose the result. Most providers accept an idempotency key too.',
    nodes: [
      { id: 'call', label: 'charge with key K', sub: 'header to provider' },
      { id: 'crash', label: 'service crashes', sub: 'before saving result' },
      { id: 'recover', label: 'recovery job retries', sub: 'same key K' },
      { id: 'same', label: 'provider returns ch_1', sub: 'no new charge' },
      PSP,
    ],
    steps: [
      { node: 'call', text: 'The service sends its key with the charge request.' },
      { node: 'psp', text: 'The provider charges and remembers the key with the result.' },
      { node: 'crash', text: 'The pod dies before the result is stored. The row is stuck IN_PROGRESS.' },
      { node: 'recover', text: 'A recovery job finds old IN_PROGRESS rows and repeats the call with the same key.' },
      { node: 'same', text: 'The provider recognises the key and returns the original charge instead of making a new one.', kind: 'ok' },
    ],
    outcome: { text: 'Provider deduplicates too', ok: true, facts: [['End to end', 'same key at every hop'], ['Recovery', 'safe to repeat']] },
    code: `restClient.post().uri("/v1/charges")
    .header("Idempotency-Key", payment.idempotencyKey())
    .body(chargeRequest)
    .retrieve()
    .body(ChargeResponse.class);`,
  },
  {
    id: 'unknown', label: 'Fix 3: treat timeouts as unknown',
    intro: 'The provider times out and does not support idempotency keys. The service must not guess.',
    nodes: [
      { id: 'timeout', label: 'read timeout', sub: 'outcome unknown' },
      { id: 'mark', label: 'status PENDING', sub: 'tell the app "processing"' },
      { id: 'query', label: 'query provider by reference', sub: 'GET /charges?ref=8812' },
      { id: 'settle', label: 'mark SUCCEEDED', sub: 'no second charge' },
      PSP,
    ],
    steps: [
      { node: 'timeout', text: 'A timeout means "I don\'t know", not "it failed".' },
      { node: 'mark', text: 'The payment is stored as PENDING and the app shows "processing" instead of an error with a retry button.' },
      { node: 'query', text: 'A reconciliation job asks the provider about the payment by your own reference.' },
      { node: 'psp', text: 'The provider says the charge succeeded.' },
      { node: 'settle', text: 'The payment is completed. Only a confirmed failure allows a new charge.', kind: 'ok' },
    ],
    outcome: { text: 'Status checked before retrying', ok: true, facts: [['States', 'PENDING, SUCCEEDED, FAILED'], ['Retry only', 'after confirmed failure']] },
    code: `enum PaymentStatus { PENDING, SUCCEEDED, FAILED }   // never jump from timeout to FAILED`,
  },
  {
    id: 'library', label: 'A retry annotation on a charge',
    intro: 'To cope with network blips, someone added @Retryable to the method that calls the provider.',
    nodes: [
      { id: 'call', label: 'charge()', sub: '@Retryable(IOException)' },
      { id: 'blip', label: 'connection reset', sub: 'after request sent' },
      { id: 'again', label: 'retried automatically', sub: 'no key' },
      { id: 'dup', label: 'two charges', sub: 'silently' },
      PSP,
    ],
    steps: [
      { node: 'call', text: 'The request is sent to the provider.' },
      { node: 'psp', text: 'The provider processes it.' },
      { node: 'blip', text: 'The connection drops before the response arrives, raising IOException.' },
      { node: 'again', text: 'The retry interceptor calls charge() again without any idempotency key.', kind: 'bad' },
      { node: 'dup', text: 'The card is charged twice and the logs show only one successful call. Only retry calls that are idempotent.', kind: 'bad' },
    ],
    outcome: { text: 'Library retried a charge', ok: false, facts: [['Safe to retry', 'GET, or keyed POST'], ['Unsafe', 'plain POST that moves money']] },
    code: `@Retryable(includes = IOException.class, maxRetries = 2)   // dangerous without a key
public ChargeResponse charge(ChargeRequest request) { ... }`,
  },
  {
    id: 'redelivery', label: 'A redelivered payment event',
    intro: 'Payouts are triggered from a Kafka topic. During a rebalance, a consumer processed a message but its offset was not committed.',
    nodes: [
      { id: 'consume', label: 'PayoutRequested #551', sub: 'payout sent' },
      { id: 'rebalance', label: 'rebalance', sub: 'offset not committed' },
      { id: 'again', label: '#551 delivered again', sub: 'other consumer' },
      { id: 'dedupe', label: 'processed_events check', sub: 'already done' },
      PSP,
    ],
    steps: [
      { node: 'consume', text: 'The consumer handles event 551 and triggers the payout.' },
      { node: 'psp', text: 'The payout is sent once.' },
      { node: 'rebalance', text: 'Partitions move before the offset commit, which is normal with at-least-once delivery.' },
      { node: 'again', text: 'Another consumer receives event 551 again.' },
      { node: 'dedupe', text: 'It inserts the event id into processed_events in the same transaction as the payout record, hits the unique key, and skips.', kind: 'ok' },
    ],
    outcome: { text: 'Redelivered event ignored', ok: true, facts: [['Kafka', 'at-least-once by default'], ['Consumer', 'must be idempotent']] },
    code: `@Transactional
void onPayoutRequested(PayoutRequested e) {
    if (processedEvents.insertIfAbsent(e.eventId()) == 0) return;   // already handled
    payouts.create(e);
}`,
  },
];

export const lesson = {
  prefix: 'du',
  description: 'Production incident: duplicate payments after retries in a Spring Boot payment service. Timeouts treated as failures, client and library retries, idempotency keys with unique constraints, passing keys to payment providers, reconciliation of unknown outcomes, and idempotent Kafka consumers.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Framework 7.x'],
  basics: {
    what: [
      'In payments, the worst bug is not a failed charge but a double one. It usually starts with a timeout followed by a retry.',
      'Networks cannot tell you whether a request that timed out was processed. The fix is to make repeats harmless (idempotent), not to stop retrying.',
    ],
    how: [
      'Treat a timeout as "unknown". Store the payment as pending and find out what happened before charging again.',
      'Have the client send an idempotency key per logical payment and reuse it on every retry. Store it with a unique constraint before doing the work.',
      'Pass the same key to the payment provider, so the provider also refuses to charge twice.',
      'Only retry automatically when the call is idempotent: reads, or writes protected by a key.',
      'Message consumers see redeliveries. Record processed event ids in the same transaction as the side effect.',
    ],
    terms: [
      ['Idempotent', 'Doing it twice has the same effect as once.'],
      ['Idempotency key', 'Client-chosen id for one logical operation.'],
      ['Unknown outcome', 'A timeout: it may or may not have happened.'],
      ['Reconciliation', 'Comparing your records with the provider\'s.'],
      ['At-least-once', 'Messages may be delivered more than once.'],
      ['Dedup table', 'Unique ids of work already done.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@PostMapping("/payments")
ResponseEntity<PaymentView> pay(@RequestHeader("Idempotency-Key") String key,
                                @RequestBody @Valid PaymentRequest req) {
    return idempotency.execute(key, req, () -> payments.charge(req));
    // execute(): insert key (unique) -> run once -> store response
    //            existing key -> same body: stored response; still running: 409; different body: 422
}`,
    },
    readMore: [
      { title: 'The Idempotency-Key HTTP header (IETF draft)', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/', note: 'IETF HTTPAPI working group draft' },
      { title: 'Resilience features: @Retryable', url: 'https://docs.spring.io/spring-framework/reference/core/resilience.html', note: 'Spring Framework 7 reference: retry and concurrency limits' },
      { title: 'RFC 9110: idempotent methods', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#name-idempotent-methods', note: 'IETF: which HTTP methods are idempotent' },
    ],
  },
  sayIt: 'Duplicate payments almost always come from a timeout followed by a retry: the provider charged, we stopped waiting, reported failure, and the retry charged again. A timeout is an unknown outcome, not a failure. I fix it at three levels. The client sends an idempotency key per checkout and reuses it on every retry; the service inserts the key with a unique constraint before calling the provider and replays the stored response for repeats, returning 409 while in progress and 422 for a different body. The same key goes to the provider, so a crash-and-retry is still safe. Unknown outcomes become PENDING and are reconciled by querying the provider. Automatic retries are only allowed on idempotent calls, and Kafka consumers record processed event ids in the same transaction as the payout.',
  demoTitle: 'Replay the incident',
  demoIntro: 'Step through how the double charge happened, then how each fix makes a repeat harmless.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Duplicate payment scenarios'),
  code: [
    {
      label: 'Claiming a key',
      note: 'Let the database decide who owns the key, not a read-then-write.',
      bad: { title: 'Check, then insert', code: `if (!keys.existsById(key)) {          // two retries can both pass this
    keys.save(new IdempotencyKey(key, IN_PROGRESS));
    return charge(req);
}` },
      good: { title: 'Insert, let the constraint decide', code: `int claimed = jdbc.sql("""
        insert into idempotency_keys(key, request_hash, status)
        values (?, ?, 'IN_PROGRESS') on conflict (key) do nothing""")
    .params(key, sha256(req)).update();
if (claimed == 0) return replayOrReject(key, req);   // 200 stored / 409 / 422
return chargeAndStore(key, req);` },
    },
    {
      label: 'Incident checklist',
      lang: 'text',
      code: `1. Stop the bleeding: turn off automatic retries on charge calls
2. Find duplicates: same order/customer/amount within N minutes, confirmed at the provider
3. Refund duplicates and notify customers
4. Ship idempotency keys (client -> service -> provider)
5. Add reconciliation for PENDING payments
6. Alert on duplicate-charge detector and on PENDING older than X minutes`,
    },
  ],
  misconceptions: [
    { wrong: 'A timeout means the payment failed.', right: 'It means you do not know. Find out before charging again.' },
    { wrong: 'Retries are always safe with backoff.', right: 'Backoff spaces retries out; only idempotency makes them safe.' },
    { wrong: 'Disabling the Pay button fixes double charges.', right: 'It helps, but network retries, app restarts and server retries still happen.' },
    { wrong: 'Exactly-once Kafka means my side effects run once.', right: 'Kafka transactions cover Kafka writes, not calls to a bank or provider. Consumers still need dedupe.' },
  ],
  followUps: [
    { q: 'How long do you keep idempotency keys?', a: 'At least as long as clients may retry, typically 24 hours to a few days, then expire them with a scheduled cleanup.' },
    { q: 'Where does the key come from?', a: 'The client generates a UUID per logical payment (per checkout), stores it locally, and reuses it until it gets a final answer.' },
    { q: 'What if two requests with the same key arrive at once?', a: 'Only one insert succeeds. The other gets 409 and retries later, receiving the stored result.' },
    { q: 'How do you find existing duplicates?', a: 'Reconcile with the provider\'s settlement file or API: group by order or customer, amount and short time window, then confirm each pair.' },
  ],
  review: [
    {
      title: 'Double charges on a slow evening',
      brief: 'On a busy Friday, 312 customers were charged twice. All duplicates are seconds apart. The provider\'s latency was high at the time.',
      evidence: [
        { label: 'Service log', lang: 'log', code: `19:41:07 order=8812 calling PSP
19:41:12 order=8812 PSP read timeout (5000 ms) -> HTTP 504
19:41:15 order=8812 calling PSP
19:41:16 order=8812 charge ch_2 OK` },
        { label: 'Provider dashboard', lang: 'text', code: `ch_1  order 8812  ₹4,999  succeeded 19:41:13
ch_2  order 8812  ₹4,999  succeeded 19:41:16` },
        { label: 'App code', lang: 'text', code: `onError(504) -> showRetryButton()     // each tap = new POST, no key` },
      ],
      diagnosis: {
        prompt: 'What caused the duplicates?',
        options: [
          { text: 'The service reported a timeout as failure, although the provider charged at 19:41:13, and the retry was a new request with nothing linking it to the first.', points: 50, why: 'Right. ch_1 succeeded after the timeout; ch_2 is the retry.' },
          { text: 'The provider has a bug that charges twice.', points: 10, why: 'It received two separate requests.' },
          { text: 'The database committed the order twice.', points: 5, why: 'The duplicates are at the provider, from two calls.' },
          { text: 'The timeout is too short; 30 s would fix it.', points: 20, why: 'It reduces how often it happens, but any timeout can still precede a success.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Idempotency keys from the app, claimed with a unique constraint and passed to the provider; timeouts stored as PENDING and reconciled; the app shows "processing" instead of a retry button.', points: 50, why: 'Best. A retry can never create a second charge.' },
          { text: 'Raise the timeout to 30 seconds.', points: 15, why: 'Fewer timeouts, same flaw.' },
          { text: 'Refund duplicates every night.', points: 10, why: 'Customers still see double charges.' },
          { text: 'Disable the retry button.', points: 20, why: 'Helps, but other retries (network, app restart) remain.' },
        ],
      },
      explain: 'A timeout is an unknown outcome. Make repeats idempotent end to end.',
    },
    {
      title: 'Duplicates with no visible retries',
      brief: 'Duplicate charges continue after the app was fixed. Logs show one "charge OK" per order, but the provider sees two requests.',
      evidence: [
        { label: 'PspClient.java', code: `@Retryable(includes = { IOException.class, ResourceAccessException.class }, maxRetries = 2)
public ChargeResponse charge(ChargeRequest req) {
    return restClient.post().uri("/v1/charges").body(req)
        .retrieve().body(ChargeResponse.class);
}` },
        { label: 'Debug log', lang: 'log', code: `I/O error on POST request for ".../v1/charges": Connection reset
(retrying, attempt 2)
charge OK ch_9` },
      ],
      diagnosis: {
        prompt: 'Where is the second charge coming from?',
        options: [
          { text: '@Retryable repeats the POST after a connection reset. The first request may already have reached the provider, and nothing marks the two as the same payment.', points: 50, why: 'Right. The retry is inside the service, so the app sees one call.' },
          { text: 'The app still retries.', points: 10, why: 'It was fixed, and logs show one service call per order.' },
          { text: 'The provider replays webhooks.', points: 5, why: 'Webhooks do not create charges.' },
          { text: 'RestClient sends every request twice.', points: 0, why: 'Only on retry.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Send the payment\'s idempotency key to the provider on every attempt, so library retries become safe; otherwise remove retries from the charge call and use status queries.', points: 50, why: 'Best. Retries stay useful without duplicating money movement.' },
          { text: 'Lower maxRetries to 1.', points: 10, why: 'One retry can still double charge.' },
          { text: 'Catch IOException and return success.', points: 0, why: 'Hides failures.' },
          { text: 'Add a circuit breaker.', points: 15, why: 'Limits load during outages; does not prevent duplicates.' },
        ],
      },
      explain: 'Only retry operations that are idempotent, and make writes idempotent with keys.',
    },
    {
      title: 'Payout sent twice after a deploy',
      brief: 'During a rolling deploy, 40 suppliers received their payout twice. Payouts are triggered by Kafka events.',
      evidence: [
        { label: 'Listener', code: `@KafkaListener(topics = "payout-requested")
void on(PayoutRequested e) {
    bankClient.sendPayout(e.supplierId(), e.amount());
    payouts.save(Payout.sent(e));
}` },
        { label: 'Consumer log', lang: 'log', code: `pod-a  handled offset 18831 (event 551)
pod-a  shutting down, partitions revoked
pod-b  partitions assigned, resuming at offset 18831
pod-b  handled offset 18831 (event 551)` },
      ],
      diagnosis: {
        prompt: 'Why was event 551 paid twice?',
        options: [
          { text: 'pod-a processed the event but stopped before committing the offset, so pod-b received it again, and the listener has no record of events already handled.', points: 50, why: 'Right. At-least-once delivery plus a non-idempotent listener.' },
          { text: 'The producer sent the event twice.', points: 15, why: 'Both pods handled the same offset, so it is one message.' },
          { text: 'Kafka lost the offset.', points: 10, why: 'The commit never happened; nothing was lost.' },
          { text: 'The bank API is not transactional.', points: 10, why: 'True, which is why the consumer must dedupe.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Insert the event id into a processed_events table with a unique key in the same transaction as the payout record, skip if it exists, and pass the event id as the idempotency key to the bank.', points: 50, why: 'Best. Redeliveries are harmless at both your side and the bank\'s.' },
          { text: 'Commit the offset before calling the bank.', points: 15, why: 'Then a crash loses payouts instead of duplicating them.' },
          { text: 'Avoid rolling deploys.', points: 5, why: 'Rebalances also happen for other reasons.' },
          { text: 'Use one consumer only.', points: 10, why: 'Restarts still redeliver.' },
        ],
      },
      explain: 'With at-least-once delivery, the consumer must make repeats harmless.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
