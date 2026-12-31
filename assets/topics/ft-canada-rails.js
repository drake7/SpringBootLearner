// Fintech: how money moves between banks in Canada. Facts checked December 2026.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BOC = { id: 'boc', lane: 'side', label: 'Bank of Canada', sub: 'settlement accounts' };

const SCENARIOS = [
  {
    id: 'batch', label: 'Payroll by batch',
    intro: 'A company pays 2,000 people by direct deposit. This uses the retail batch system (ACSS).',
    nodes: [
      { id: 'file', label: 'payment file', sub: '2,000 lines' },
      { id: 'bank', label: 'company\'s bank', sub: 'checks and sends' },
      { id: 'net', label: 'ACSS', sub: 'nets all banks' },
      { id: 'paid', label: 'employees paid' },
      BOC,
    ],
    steps: [
      { node: 'file', text: 'The company sends one file before the bank\'s cut-off time.' },
      { node: 'bank', text: 'The bank sorts the lines by receiving bank and exchanges them.' },
      { node: 'net', text: 'The system adds up who owes whom, so banks settle one net amount.' },
      { node: 'boc', text: 'The previous day\'s net amounts settle in the morning of the next business day.', kind: 'tx' },
      { node: 'paid', text: 'Some lines may come back later as returns, for example when an account is closed.', kind: 'ok' },
    ],
    outcome: { text: 'Cheap, in bulk, returns possible', ok: true, facts: [['Runs on', 'business days'], ['Design for', 'cut-offs and returns']] },
  },
  {
    id: 'rtr', label: 'Real-Time Rail',
    intro: 'A customer pays a supplier on a Sunday night over the Real-Time Rail (RTR), which launched on November 9, 2026.',
    nodes: [
      { id: 'send', label: 'sender\'s provider', sub: 'fraud checks first' },
      { id: 'exchange', label: 'RTR exchange', sub: 'ISO 20022 message' },
      { id: 'settle', label: 'clearing and settlement', sub: 'one payment at a time' },
      { id: 'receive', label: 'supplier has the money', sub: 'in seconds' },
      BOC,
    ],
    steps: [
      { node: 'send', text: 'All checks must finish before sending, because the payment cannot be revoked afterwards.' },
      { node: 'exchange', text: 'The message carries structured data such as an invoice number.' },
      { node: 'settle', text: 'The payment is accepted only if the sender\'s settlement account can cover it.' },
      { node: 'boc', text: 'There is no net amount to settle the next day.', kind: 'tx' },
      { node: 'receive', text: 'The money is final, at any hour and on any day.', kind: 'ok' },
    ],
    outcome: { text: 'Final in seconds, day and night', ok: true, facts: [['Runs', '24 hours, every day'], ['Mistakes', 'need a new payment back']] },
  },
  {
    id: 'pad', label: 'A pre-authorized debit comes back',
    intro: 'A gym takes $60 a month from a customer\'s account. After 70 days the customer says they had cancelled.',
    nodes: [
      { id: 'pull', label: 'debit $60', sub: 'pull payment' },
      { id: 'ok', label: 'gym credited' },
      { id: 'claim', label: 'customer\'s claim', sub: 'day 70' },
      { id: 'back', label: 'money goes back', sub: 'gym debited' },
      BOC,
    ],
    steps: [
      { node: 'pull', text: 'A pre-authorized debit (PAD) pulls money, based on an agreement.' },
      { node: 'ok', text: 'It looks complete after a few days.' },
      { node: 'claim', text: 'A consumer has 90 days to claim an unauthorized debit at their bank.', kind: 'warn' },
      { node: 'back', text: 'The gym loses the money again and must find out why.' },
      { node: 'boc', text: 'The return settles like any other batch item.', kind: 'tx' },
    ],
    outcome: { text: 'Returned after 70 days', ok: false, facts: [['Keep', 'proof of the agreement'], ['Never assume', 'a debit is final']] },
  },
  {
    id: 'choose', label: 'Choosing a rail',
    intro: 'Your product must pay out to customers. Which rail do you use?',
    nodes: [
      { id: 'need', label: 'what matters?' },
      { id: 'bulk', label: 'many, cheap, not urgent', sub: 'batch (AFT)' },
      { id: 'big', label: 'very large, urgent', sub: 'wire (Lynx)' },
      { id: 'now', label: 'right now, any day', sub: 'e-Transfer or RTR' },
      BOC,
    ],
    steps: [
      { node: 'need', text: 'Ask about size, speed, cost, and what happens when it goes wrong.' },
      { node: 'bulk', text: 'Payroll and bills fit the batch system.' },
      { node: 'big', text: 'Lynx sends large, urgent payments that cannot be reversed.' },
      { node: 'boc', text: 'Lynx participants settle over accounts at the Bank of Canada.', kind: 'tx' },
      { node: 'now', text: 'For instant payouts, check which rails the receiving bank supports, and keep a second choice.', kind: 'ok' },
    ],
    outcome: { text: 'Pick by speed, size and finality', ok: true, facts: [['Hide it behind', 'one payout interface'], ['Store', 'which rail each payout used']] },
  },
];

export const lesson = {
  prefix: 'ftrail',
  description: 'How money moves in Canada for fintech interviews: ACSS batch payments, Lynx wires, Interac, the Real-Time Rail launched in November 2026, and open banking status.',
  versions: ['Canada', 'Checked December 2026'],
  related: ['batch-basics', 'sftp-reliability', 'inc-duplicate-payments'],
  basics: {
    what: [
      'Banks move money between each other over shared systems called payment rails. Each rail has its own speed, cost and rules for mistakes.',
      'If you interview at a Canadian bank or fintech, knowing these names and their trade-offs shows that you understand the business.',
    ],
    how: [
      'ACSS (retail batch): cheques, direct deposits, pre-authorized debits, bill payments and Interac Debit. Banks settle net amounts the next business morning.',
      'Lynx: large, urgent wires. Payments are irrevocable.',
      'Interac e-Transfer: account-to-account payments by email or phone number, run by Interac Corp.',
      'Real-Time Rail (RTR): launched November 9, 2026. It clears and settles each payment in seconds, all day, every day, with ISO 20022 messages.',
      'The first eight RTR participants were mostly fintechs and smaller banks. Payments Canada expects the other institutions to join during 2027.',
    ],
    terms: [
      ['Push and pull', 'The payer sends money (push), or the receiver takes it (pull).'],
      ['Netting', 'Adding up what banks owe each other and paying only the difference.'],
      ['Finality', 'The point after which a payment cannot be undone.'],
      ['AFT', 'Automated funds transfer: direct deposits and pre-authorized debits in files.'],
      ['ISO 20022', 'A worldwide standard for structured payment messages.'],
      ['Confirmation of payee', 'Checking that the name matches the account before sending.'],
      ['Open banking', 'Called consumer-driven banking in Canada: sharing your bank data safely with other apps.'],
    ],
    example: {
      title: 'One interface, several rails',
      code: `interface PayoutRail {
    boolean supports(Payout p);          // amount, receiving bank, time
    RailResult send(Payout p);           // ACCEPTED, REJECTED or UNKNOWN
    Finality finality();                 // FINAL or RETURNABLE
}`,
    },
    readMore: [
      { title: 'Real-Time Rail', url: 'https://www.payments.ca/systems-services/payment-systems/real-time-rail-payment-system', note: 'Payments Canada: how it works and who takes part' },
      { title: 'RTR launch announcement', url: 'https://www.payments.ca/canada-launches-real-time-rail-bringing-247-payment-infrastructure-national-economy', note: 'Payments Canada, November 9, 2026' },
      { title: 'RTR By-law', url: 'https://laws-lois.justice.gc.ca/eng/regulations/SOR-2026-133/FullText.html', note: 'when a payment is final and irrevocable' },
      { title: 'Retail batch system', url: 'https://www.payments.ca/retail-payments', note: 'Payments Canada: what clears in ACSS' },
      { title: 'Payment systems in Canada', url: 'https://www.bankofcanada.ca/regulatory-oversight/financial-market-infrastructures/payment-systems-the-bank-of-canada-oversees/', note: 'Bank of Canada' },
      { title: 'Pre-authorized debits', url: 'https://www.payments.ca/payment-resources/support-guides/consumer-guides/pre-authorized-debit', note: 'the 90-day claim window' },
      { title: 'Consumer-driven banking', url: 'https://www.bankofcanada.ca/2026/11/bank-of-canada-launches-consultation-on-draft-supervisory-guidelines-related-to-accreditation/', note: 'Bank of Canada: accreditation rules still in draft, November 2026' },
    ],
  },
  sayIt: 'I choose a rail by speed, size, cost and finality. Batch payments through ACSS are cheap and fit payroll and bills, but they run on business days, have cut-offs, and can come back: a consumer can dispute a pre-authorized debit for 90 days. Lynx is for large urgent wires. The Real-Time Rail launched in November 2026 and settles each payment in seconds, all day, and it is final. That changes the design. Fraud checks must finish before sending, the service must be up on Sunday night, and a mistake needs a new payment back. I hide the rails behind one payout interface, store which rail was used, and keep a fallback while banks are still joining.',
  demoTitle: 'Four ways money moves',
  demoIntro: 'A payroll file, an instant payment, a debit that comes back, and how to choose.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Canadian payment rails'),
  code: [
    {
      label: 'Fallback',
      note: 'Only change rails when you know the first one did not send the money.',
      bad: { title: 'Fallback on any error', code: `try {
    return rtr.send(payout);
} catch (Exception e) {
    return batch.send(payout);   // a timeout may already have paid: now twice
}` },
      good: { title: 'Fallback only on a clear no', code: `RailResult r = rtr.send(payout);          // same payout id on every retry
return switch (r.status()) {
    case ACCEPTED -> r;
    case REJECTED -> batch.send(payout);  // surely not paid
    case UNKNOWN  -> {
        inquiries.schedule(payout.id());  // ask first, decide later
        yield r;
    }
};` },
    },
    {
      label: 'Business days',
      code: `/** Batch rails skip weekends and bank holidays. RTR does not. */
LocalDate settlementDate(ZonedDateTime sentAt, LocalTime cutOff, Set<LocalDate> holidays) {
    ZonedDateTime local = sentAt.withZoneSameInstant(ZoneId.of("America/Toronto"));
    LocalDate day = local.toLocalDate();
    if (!local.toLocalTime().isBefore(cutOff)) day = day.plusDays(1);
    while (!isBusinessDay(day, holidays)) day = day.plusDays(1);
    return nextBusinessDay(day, holidays);   // net amounts settle the next business morning
}`,
    },
  ],
  misconceptions: [
    { wrong: 'All Canadian banks are on the Real-Time Rail.', right: 'It started with eight participants, and others join during 2027. Check the current list before you promise instant payouts.' },
    { wrong: 'An instant payment can be reversed if it was fraud.', right: 'It is final. You can ask for the money back, but you cannot pull it back.' },
    { wrong: 'A pre-authorized debit is safe after a week.', right: 'A consumer has 90 days to claim an unauthorized one.' },
    { wrong: 'Open banking is live in Canada.', right: 'The law exists, but in November 2026 the Bank of Canada was still consulting on accreditation rules.' },
  ],
  followUps: [
    { q: 'What changes in your system for real-time payments?', a: 'No nightly window for maintenance, fraud decisions in milliseconds, enough money in the settlement account on weekends, and balances that are right all the time.' },
    { q: 'Why does ISO 20022 matter to a developer?', a: 'Names, addresses and invoice data arrive in fixed fields instead of free text, so matching payments to invoices can be automatic. Older systems may cut the data off, so store the full message.' },
    { q: 'How do you test a rail?', a: 'Use the provider\'s test system, a simulator that can reject, time out and repeat, and small real payments between your own accounts before launch.' },
    { q: 'What is a cut-off time?', a: 'The last moment to send a file for today. A file one minute late settles a business day later, so alert well before the cut-off.' },
  ],
  quiz: [
    { q: 'It is Saturday, and a customer needs $500 in another bank within a minute. Which rail fits?', options: ['ACSS batch', 'Real-Time Rail, if both sides support it', 'Cheque', 'Pre-authorized debit'], answer: 1, explain: 'RTR runs all day, every day. Batch waits for a business day.' },
    { q: 'Why must fraud checks run before an RTR payment is sent?', options: ['The payment is final and cannot be revoked', 'The message format needs it', 'RTR is slower than batch', 'The Bank of Canada approves each payment'], answer: 0, explain: 'The RTR by-law says a payment message cannot be amended or revoked after it is sent.' },
    { q: 'What does netting mean?', options: ['Sending payments over the internet', 'Checking the receiver\'s name', 'Rejecting duplicate payments', 'Banks settle only the difference they owe each other'], answer: 3, explain: 'ACSS works this way. It needs less money, but settlement comes later.' },
    { q: 'Your RTR call times out. What is the safe next step?', options: ['Send the payout by batch', 'Tell the customer it failed', 'Ask for the status with the same payout id', 'Send again with a new id'], answer: 2, explain: 'The result is unknown. A second rail or a new id can pay twice.' },
    { q: 'Which statement about pre-authorized debits is right?', options: ['They are push payments', 'They are final on the same day', 'They use Lynx', 'A consumer can claim an unauthorized one for 90 days'], answer: 3, explain: 'They are pull payments over the batch system, so plan for late returns.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
