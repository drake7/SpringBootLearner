// Fintech: the life of a card payment.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const STATE = { id: 'state', lane: 'side', label: 'Our payment record', sub: 'one state machine' };

const SCENARIOS = [
  {
    id: 'happy', label: 'Pay and get paid',
    intro: 'A customer buys shoes for $120.00 online. The shop ships two days later.',
    nodes: [
      { id: 'auth', label: 'authorize', sub: 'bank holds $120' },
      { id: 'capture', label: 'capture', sub: 'when shipped' },
      { id: 'clear', label: 'clearing', sub: 'card network' },
      { id: 'settle', label: 'settlement', sub: 'money arrives, minus fees' },
      STATE,
    ],
    steps: [
      { node: 'auth', text: 'The customer\'s bank approves and holds the amount. No money has moved.' },
      { node: 'state', text: 'We store AUTHORIZED, the expiry time and the provider\'s reference.', kind: 'tx' },
      { node: 'capture', text: 'When the shoes ship, we ask for the money.' },
      { node: 'clear', text: 'The network passes the details between the banks.' },
      { node: 'settle', text: 'One bank transfer covers many payments, with fees taken off. We match it line by line.', kind: 'ok' },
    ],
    outcome: { text: 'Captured and settled', ok: true, facts: [['Customer sees', 'a hold, then a charge'], ['Shop gets', 'amount minus fees, later']] },
  },
  {
    id: 'expired', label: 'The hold expires',
    intro: 'The same order, but the shoes are out of stock for ten days.',
    nodes: [
      { id: 'auth', label: 'authorize', sub: 'valid about 7 days' },
      { id: 'wait', label: 'waiting for stock', sub: 'day 10' },
      { id: 'capture', label: 'capture', sub: 'rejected' },
      { id: 'again', label: 'authorize again', sub: 'may be declined' },
      STATE,
    ],
    steps: [
      { node: 'auth', text: 'The hold has an end date that depends on the network and the type of payment.' },
      { node: 'wait', text: 'Nobody watches the date.' , kind: 'warn' },
      { node: 'capture', text: 'The hold is gone, so the capture fails.', kind: 'bad' },
      { node: 'state', text: 'The state should have moved to EXPIRED by itself on day 7.', kind: 'tx' },
      { node: 'again', text: 'We need a new authorization, and the customer may no longer have the money.' },
    ],
    outcome: { text: 'Capture refused, sale at risk', ok: false, facts: [['Fix', 'store the expiry and act before it'], ['Or', 'authorize at shipping time']] },
  },
  {
    id: 'refund', label: 'A partial refund',
    intro: 'The customer sends back one item and gets $45.00 of the $120.00 back.',
    nodes: [
      { id: 'ask', label: 'refund $45', sub: 'key R-7' },
      { id: 'limit', label: 'captured - refunded', sub: '120 - 0 >= 45' },
      { id: 'send', label: 'provider refund', sub: 'a new movement' },
      { id: 'done', label: 'customer paid back', sub: 'days later' },
      STATE,
    ],
    steps: [
      { node: 'ask', text: 'A refund has its own id and its own idempotency key.' },
      { node: 'limit', text: 'All refunds together can never be more than what was captured.' },
      { node: 'state', text: 'We reserve the $45 first, so two support agents cannot refund the same money.', kind: 'tx' },
      { node: 'send', text: 'The refund is a new payment in the other direction. The original stays as it was.' },
      { node: 'done', text: 'It can still fail, for example when the card was closed, so we track it to the end.', kind: 'ok' },
    ],
    outcome: { text: '$45 returned, $75 still captured', ok: true, facts: [['Before capture', 'cancel the hold instead'], ['After capture', 'refund']] },
  },
  {
    id: 'chargeback', label: 'A chargeback',
    intro: 'Weeks later the customer tells their bank that they never bought the shoes.',
    nodes: [
      { id: 'dispute', label: 'bank opens dispute' },
      { id: 'taken', label: '$120 taken back', sub: 'plus a fee' },
      { id: 'proof', label: 'send evidence', sub: 'before the deadline' },
      { id: 'result', label: 'won or lost', sub: 'weeks later' },
      STATE,
    ],
    steps: [
      { node: 'dispute', text: 'The dispute arrives as a webhook with a reason and a deadline.' },
      { node: 'taken', text: 'The money leaves our account at once, before anyone decides who is right.', kind: 'warn' },
      { node: 'state', text: 'We book it to a "disputed" account and stop any refund, so we do not pay twice.', kind: 'tx' },
      { node: 'proof', text: 'Delivery proof, login history and emails go to the bank.' },
      { node: 'result', text: 'If we win the money returns. If we lose it becomes a cost.', kind: 'ok' },
    ],
    outcome: { text: 'Tracked until won or lost', ok: true, facts: [['Danger', 'refund and chargeback together'], ['Missed deadline', 'lost automatically']] },
  },
];

export const lesson = {
  prefix: 'ftpay',
  description: 'How card payments work for engineers: authorization, capture, clearing, settlement, refunds, chargebacks, and the state machine behind them.',
  versions: ['Fintech'],
  related: ['inc-duplicate-payments', 'web-idempotency', 'mp-timeouts-retries', 'sd-marketplace'],
  basics: {
    what: [
      'A card payment is not one step. First the bank promises the money (authorization), then you ask for it (capture), and days later it arrives (settlement).',
      'Each step can fail or happen late. Good payment code is a state machine that knows which steps are allowed next.',
    ],
    how: [
      'Authorize: the customer\'s bank checks the card and holds the amount.',
      'Capture: you claim all or part of it, often when you ship.',
      'Clearing and settlement: networks and banks exchange details, then move the money in bulk.',
      'Refund: a new payment back to the customer. Cancel (void) is only possible before capture.',
      'Chargeback: the customer\'s bank takes the money back, and you can answer with evidence.',
    ],
    terms: [
      ['Issuer', 'The customer\'s bank, which gave them the card.'],
      ['Acquirer', 'The shop\'s bank or provider.'],
      ['Network', 'Visa, Mastercard and others, which connect the two.'],
      ['PSP', 'Payment service provider: one API in front of all this.'],
      ['Interchange', 'The part of the fee that goes to the issuer.'],
      ['Webhook', 'A call from the provider to tell you what happened. It can come twice or out of order.'],
    ],
    example: {
      title: 'Allowed moves', lang: 'text',
      code: `CREATED    -> AUTHORIZED | DECLINED | UNKNOWN
UNKNOWN    -> AUTHORIZED | DECLINED      (ask the provider)
AUTHORIZED -> CAPTURED | CANCELED | EXPIRED
CAPTURED   -> SETTLED
SETTLED    -> DISPUTED -> WON | LOST
Refunds are separate records linked to the payment`,
    },
    readMore: [
      { title: 'Place a hold on a payment method', url: 'https://docs.stripe.com/payments/place-a-hold-on-a-payment-method', note: 'Stripe: authorization windows per card network' },
      { title: 'Authorize and capture', url: 'https://stripe.com/resources/more/authorize-and-capture', note: 'Stripe: how card payments move money' },
    ],
  },
  sayIt: 'I separate promise, claim and money. Authorization is the issuer\'s promise and only holds the funds. Capture claims them, usually at shipping, and must happen before the hold expires, often about seven days for online cards. Settlement is when the money arrives in bulk, minus fees, and we match it line by line. I model this as a state machine with allowed transitions, an idempotency key on every call, and an UNKNOWN state for timeouts. Webhooks can repeat or arrive out of order, so they only trigger a transition that is allowed. Refunds are their own records, limited to what was captured, and a dispute blocks refunds so we never pay the customer twice.',
  demoTitle: 'One payment, four endings',
  demoIntro: 'A normal sale, an expired hold, a partial refund and a chargeback.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Card payment scenarios'),
  code: [
    {
      label: 'Webhooks',
      bad: { title: 'Trust the order', code: `void onWebhook(Event e) {
    payment.setStatus(e.status());   // a late "authorized" overwrites "captured"
    repo.save(payment);
}` },
      good: { title: 'Verify, dedupe, check the move', code: `@Transactional
void onWebhook(String body, String signature) {
    Event e = verifier.verify(body, signature);          // reject forged calls
    if (!events.insertIfAbsent(e.id())) return;          // seen before
    Payment p = repo.lockByReference(e.reference());
    if (p.status().canMoveTo(e.status())) p.moveTo(e.status());
    else log.info("ignored {} -> {} for {}", p.status(), e.status(), p.id());
}` },
    },
    {
      label: 'State machine',
      code: `enum Status {
    CREATED, UNKNOWN, AUTHORIZED, DECLINED, CAPTURED, CANCELED, EXPIRED, SETTLED, DISPUTED, WON, LOST;

    boolean canMoveTo(Status next) {
        return switch (this) {
            case CREATED    -> next == AUTHORIZED || next == DECLINED || next == UNKNOWN;
            case UNKNOWN    -> next == AUTHORIZED || next == DECLINED;
            case AUTHORIZED -> next == CAPTURED || next == CANCELED || next == EXPIRED;
            case CAPTURED   -> next == SETTLED;
            case SETTLED    -> next == DISPUTED;
            case DISPUTED   -> next == WON || next == LOST;
            default         -> false;
        };
    }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'Once authorized, the money is ours.', right: 'It is only held. Without a capture before the expiry, it goes back.' },
    { wrong: 'A refund cancels the original payment.', right: 'It is a new movement. Both stay in the ledger, and the original fee is often not returned.' },
    { wrong: 'Webhooks arrive once and in order.', right: 'Expect repeats, delays and any order. Deduplicate and check the transition.' },
    { wrong: 'The bank deposit equals the day\'s sales.', right: 'It is sales minus fees, refunds and disputes, often for a different day.' },
  ],
  followUps: [
    { q: 'When do you authorize for a pre-order?', a: 'Not months ahead, because the hold expires. Save the card with the customer\'s consent and authorize close to shipping.' },
    { q: 'What if capture times out?', a: 'The result is unknown. Ask the provider by our reference, or repeat with the same idempotency key. Never capture with a new key.' },
    { q: 'How do you support a second provider?', a: 'Put an interface with our own states in front of both, store which provider holds each payment, and send later steps to that one. Only new payments can be routed freely.' },
    { q: 'How is a debit payment different?', a: 'It depends on the network. Debit usually takes the money from the account quickly and has different dispute rules, so do not assume card-style holds.' },
  ],
  quiz: [
    { q: 'A shop authorizes on Monday and captures 10 days later. The capture fails. What is the most likely reason?', options: ['The customer asked for a chargeback', 'The authorization expired', 'Settlement was late', 'The webhook was missed'], answer: 1, explain: 'Online card holds are often valid for about 7 days, depending on the network and payment type.' },
    { q: 'The order is authorized but not captured, and the customer cancels. What do you do?', options: ['Refund the payment', 'Capture, then refund', 'Wait for a chargeback', 'Cancel the authorization'], answer: 3, explain: 'No money has moved, so release the hold. There is nothing to refund.' },
    { q: 'A payment is CAPTURED. A webhook "authorized" arrives now. What should the code do?', options: ['Ignore it and log it', 'Set the status to AUTHORIZED', 'Capture again', 'Refund the payment'], answer: 0, explain: 'Late events are normal. CAPTURED to AUTHORIZED is not an allowed move.' },
    { q: 'A customer opens a dispute, and support also wants to refund. What is the risk?', options: ['The hold expires', 'The fee is charged twice', 'The customer gets the money twice', 'The card is blocked'], answer: 2, explain: 'The dispute already took the money. A refund on top pays the customer a second time.' },
    { q: 'Which rule must hold for partial refunds?', options: ['Only one refund per payment', 'Refunds must be on the same day', 'All refunds together are at most the captured amount', 'Refunds need a new authorization'], answer: 2, explain: 'Reserve the amount before calling the provider, so parallel refunds cannot pass the limit.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
