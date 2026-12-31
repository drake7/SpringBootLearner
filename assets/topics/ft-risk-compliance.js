// Fintech: fraud, KYC/AML, PCI and Canadian regulators, from an engineer's view. Facts checked December 2026.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CASES = { id: 'cases', lane: 'side', label: 'Decision record', sub: 'inputs, rule version, result' };

const SCENARIOS = [
  {
    id: 'onboard', label: 'A new customer',
    intro: 'A person opens an account in the app. The law says we must know who they are.',
    nodes: [
      { id: 'form', label: 'name, birth date, address' },
      { id: 'verify', label: 'verify identity', sub: 'ID or credit file' },
      { id: 'screen', label: 'sanctions lists', sub: 'similar names too' },
      { id: 'level', label: 'risk level', sub: 'sets limits' },
      CASES,
    ],
    steps: [
      { node: 'form', text: 'We ask only for what we need.' },
      { node: 'verify', text: 'An approved method proves that the person is real and is who they say.' },
      { node: 'screen', text: 'A similar name is not proof. It goes to a person to decide.', kind: 'warn' },
      { node: 'cases', text: 'We store what we checked, when, and with which version of the lists.', kind: 'tx' },
      { node: 'level', text: 'Low risk gets normal limits. Higher risk gets lower limits and more checks.', kind: 'ok' },
    ],
    outcome: { text: 'Account open with fitting limits', ok: true, facts: [['KYC', 'know your customer'], ['Repeats', 'lists change, so screen again']] },
  },
  {
    id: 'fraud', label: 'A payment in 100 ms',
    intro: 'A customer sends $2,900 to a new receiver at 03:00 from a new phone.',
    nodes: [
      { id: 'pay', label: 'payment' },
      { id: 'signals', label: 'signals', sub: 'device, speed, receiver' },
      { id: 'score', label: 'rules + model', sub: 'score 87' },
      { id: 'step', label: 'ask for more proof', sub: 'not a flat no' },
      CASES,
    ],
    steps: [
      { node: 'pay', text: 'The decision must come before the money leaves.' },
      { node: 'signals', text: 'Counters such as "payments in the last hour" are kept ready in a fast store.' },
      { node: 'score', text: 'Rules catch known patterns, and a model scores the rest.' },
      { node: 'cases', text: 'Score, inputs and versions are saved, so we can explain the decision later.', kind: 'tx' },
      { node: 'step', text: 'The customer confirms with a passkey. Good customers continue, and stolen accounts stop here.', kind: 'ok' },
    ],
    outcome: { text: 'Extra check, then sent', ok: true, facts: [['Three answers', 'allow, challenge, block'], ['If scoring is down', 'a rule agreed with risk']] },
  },
  {
    id: 'aml', label: 'Many small deposits',
    intro: 'One customer deposits $3,400 in cash three times in one day.',
    nodes: [
      { id: 'd1', label: '$3,400 x 3', sub: 'same day' },
      { id: 'window', label: 'add up 24 hours', sub: '$10,200' },
      { id: 'report', label: 'large cash report', sub: 'to FINTRAC' },
      { id: 'suspicion', label: 'suspicious?', sub: 'an analyst decides' },
      CASES,
    ],
    steps: [
      { node: 'd1', text: 'Each deposit is below $10,000, so a check per transaction sees nothing.' },
      { node: 'window', text: 'The 24-hour rule adds transactions together. The total is $10,000 or more.', kind: 'warn' },
      { node: 'report', text: 'A large cash transaction report is due.' },
      { node: 'suspicion', text: 'Splitting on purpose is a warning sign. A suspicious transaction report has no minimum amount.' },
      { node: 'cases', text: 'The app must not tell the customer about such a report, so support screens hide it too.', kind: 'tx' },
    ],
    outcome: { text: 'Reported by the 24-hour total', ok: true, facts: [['Check', 'totals, not single payments'], ['Never', 'tip off the customer']] },
  },
  {
    id: 'pci', label: 'Keeping card numbers out',
    intro: 'We want to charge cards without our servers ever seeing a card number.',
    nodes: [
      { id: 'page', label: 'our checkout page' },
      { id: 'field', label: 'provider\'s card field', sub: 'inside a frame' },
      { id: 'token', label: 'token tok_8f', sub: 'useless to a thief' },
      { id: 'server', label: 'our server', sub: 'charges the token' },
      CASES,
    ],
    steps: [
      { node: 'page', text: 'Our page loads a card field that belongs to the provider.' },
      { node: 'field', text: 'The card number goes straight from the browser to the provider.' },
      { node: 'token', text: 'We get a token that only works with our account.' },
      { node: 'server', text: 'Our servers, logs and backups never hold a card number.', kind: 'ok' },
      { node: 'cases', text: 'PCI rules still apply to us, but to far fewer systems.', kind: 'tx' },
    ],
    outcome: { text: 'Small PCI scope', ok: true, facts: [['Never store', 'the security code (CVV)'], ['Still in scope', 'the page that loads the field']] },
  },
];

export const lesson = {
  prefix: 'ftrisk',
  description: 'Fraud checks, KYC and AML, PCI scope and Canadian regulators (FINTRAC, Bank of Canada, OSFI), explained for engineers.',
  versions: ['Canada', 'Checked December 2026'],
  related: ['sec-authn-authz', 'sec-jwt-oauth2', 'sec-method-security', 'mp-caching'],
  basics: {
    what: [
      'Money attracts criminals, so financial companies must know their customers, watch transactions and protect card data. Much of this is law, and engineers build it.',
      'You do not need to be a lawyer. You need to know which rules shape a design, and when to ask the compliance team.',
    ],
    how: [
      'KYC: verify who the customer is before they can move money.',
      'AML: watch for money laundering, report what the law requires, and keep the records.',
      'Fraud: decide in milliseconds whether to allow, challenge or block a payment.',
      'PCI DSS: the card industry\'s security standard. The best plan is to let card numbers touch as few systems as possible.',
      'In every area, store why a decision was made. You will be asked months later.',
    ],
    terms: [
      ['FINTRAC', 'Canada\'s financial intelligence unit. It receives AML reports.'],
      ['RPAA', 'Retail Payment Activities Act. Payment service providers register with the Bank of Canada, manage operational risk and protect customer funds.'],
      ['OSFI', 'The regulator of federal banks and insurers. Its guideline E-21 covers operational resilience, with full adherence expected since September 1, 2026.'],
      ['STR', 'Suspicious transaction report. No minimum amount.'],
      ['Tokenization', 'Replacing a card number with a stand-in value.'],
      ['False positive', 'A good customer treated as a fraudster.'],
    ],
    example: {
      title: 'A decision you can explain later',
      code: `record RiskDecision(
    UUID paymentId,
    Outcome outcome,              // ALLOW, CHALLENGE, BLOCK
    int score,
    List<String> reasons,         // "NEW_DEVICE", "NEW_RECEIVER"
    String ruleSetVersion,
    String modelVersion,
    Instant decidedAt) {}`,
    },
    readMore: [
      { title: 'The 24-hour rule', url: 'https://fintrac-canafe.canada.ca/guidance-directives/transaction-operation/24hour/1-eng', note: 'FINTRAC: when to add transactions together' },
      { title: 'Suspicious transaction reports', url: 'https://fintrac-canafe.canada.ca/guidance-directives/transaction-operation/str-dod/str-dod-eng', note: 'FINTRAC' },
      { title: 'Retail payments supervision', url: 'https://www.bankofcanada.ca/2026/11/frequently-asked-questions-about-retail-payments-supervision/', note: 'Bank of Canada: questions about the RPAA' },
      { title: 'RPAA: incidents and safeguarding', url: 'https://laws.justice.gc.ca/eng/acts/R-7.36/page-2.html', note: 'sections 18 and 20' },
      { title: 'OSFI guideline E-21', url: 'https://www.osfi-bsif.gc.ca/en/news/backgrounder-guideline-e-21-operational-risk-resilience', note: 'dates and purpose' },
      { title: 'Why the security code must not be stored', url: 'https://www.pcisecuritystandards.org/faqs/1533/', note: 'PCI Security Standards Council' },
    ],
  },
  sayIt: 'I treat compliance as design input. For onboarding, I verify identity, screen against sanctions lists, give the customer a risk level and screen again when the lists change. For payments, a rules engine and a model decide before the money leaves, with three answers: allow, challenge or block. For AML I work on totals over 24 hours, not single transactions, and I make sure no screen tips off the customer. For cards I use the provider\'s hosted fields and tokens, so card numbers never reach our servers and the PCI scope stays small. In every case I store the inputs, the rule version and the reason, because an auditor will ask, and I agree with the risk team what happens when a check is down.',
  demoTitle: 'Four checks an engineer builds',
  demoIntro: 'Opening an account, a risky payment, split cash deposits and card data.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Risk and compliance scenarios'),
  code: [
    {
      label: 'Card data in logs',
      note: 'Logs are the most common place where card numbers leak.',
      bad: { title: 'Log the request', code: `log.info("charge request {}", request);
// charge request ChargeRequest[pan=4111111111111111, cvv=123, ...]` },
      good: { title: 'Never have the data', code: `record ChargeRequest(String cardToken, long amount, String currency) {}

log.info("charge payment={} amount={} {}", paymentId, r.amount(), r.currency());
// plus a scanner that alerts when a log line looks like a card number` },
    },
    {
      label: '24-hour total',
      lang: 'sql',
      note: 'Simplified. FINTRAC lets each company define one fixed 24-hour window and has rules for the person, the receiver and third parties. The compliance team owns the exact logic.',
      code: `select customer_id, sum(amount) as total, count(*) as deposits
from cash_deposit
where received_at >= :windowStart
  and received_at <  :windowStart + interval '24 hours'
group by customer_id
having sum(amount) >= 1000000;     -- 10,000.00 CAD in cents`,
    },
  ],
  misconceptions: [
    { wrong: 'Using a payment provider means PCI does not concern us.', right: 'The scope gets smaller, not zero. The page that loads the card field still matters.' },
    { wrong: 'We may store the CVV if it is encrypted.', right: 'Not after authorization, in any form.' },
    { wrong: 'Block everything that looks risky.', right: 'Every false positive is a real customer who may leave. Measure both fraud and wrongly blocked payments.' },
    { wrong: 'Only transactions of $10,000 or more matter for AML.', right: 'Smaller ones add up over 24 hours, and suspicious ones have no minimum.' },
  ],
  followUps: [
    { q: 'The fraud service is down. Do payments continue?', a: 'It is a business decision made in advance. A common answer is to allow small payments to known receivers and hold the rest, and to log each payment that skipped the check.' },
    { q: 'How do you release a new fraud rule?', a: 'Run it in shadow mode first: it scores real traffic without acting. Compare the results, turn it on for a small share, and keep a quick way back.' },
    { q: 'What must a payment provider do after an incident in Canada?', a: 'Under the RPAA, an incident with a material impact on users must be reported to the Bank of Canada and to the affected parties without delay. So the incident process needs that step.' },
    { q: 'How does the cloud fit in?', a: 'Banks answer to OSFI for their suppliers too. Expect questions about where data is stored, how you would leave a supplier, and what happens when it fails.' },
  ],
  quiz: [
    { q: 'A customer makes three cash deposits of $3,400 in one day. What should the system do?', options: ['Nothing, each is below $10,000', 'Block the account', 'Add them up and prepare a large cash report', 'Ask the customer to explain in the app'], answer: 2, explain: 'The 24-hour rule adds them to $10,200. An analyst may also file a suspicious transaction report.' },
    { q: 'What may you store after a card payment is authorized?', options: ['A token and the last four digits', 'The encrypted CVV', 'The PIN block', 'The full magnetic stripe'], answer: 0, explain: 'The security code, PIN data and full track data must not be stored after authorization, even encrypted.' },
    { q: 'Support opens a customer page after a suspicious transaction report was filed. What should the page show?', options: ['A red banner with the report', 'The report number only', 'A message to send to the customer', 'Nothing about the report'], answer: 3, explain: 'Telling the customer can be an offence. Only the compliance team sees it.' },
    { q: 'How do you release a new fraud rule most safely?', options: ['Turn it on at night', 'Run it in shadow mode and compare first', 'Test it only on old data', 'Turn it on for new customers'], answer: 1, explain: 'Shadow mode shows what it would have done to real traffic before any customer is affected.' },
    { q: 'Which design keeps the PCI scope smallest?', options: ['Encrypt card numbers in our database', 'Send card numbers through our API over TLS', 'Use the provider\'s hosted card field and store tokens', 'Store card numbers in a separate schema'], answer: 2, explain: 'Systems that never touch card numbers are mostly out of scope.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
