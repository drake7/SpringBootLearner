// Fintech: reconciliation and audit trails.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BREAKS = { id: 'breaks', lane: 'side', label: 'Break list', sub: 'every open difference' };

const SCENARIOS = [
  {
    id: 'match', label: 'A normal morning',
    intro: 'The payment provider sends yesterday\'s settlement file with 50,000 lines. We compare it with our ledger.',
    nodes: [
      { id: 'load', label: 'load file', sub: 'check count and total' },
      { id: 'normal', label: 'same format', sub: 'both sides' },
      { id: 'match', label: 'match by reference', sub: 'then amount' },
      { id: 'bank', label: 'match the deposit', sub: 'file total = bank line' },
      BREAKS,
    ],
    steps: [
      { node: 'load', text: 'The file\'s own line count and total are checked first. A half-loaded file would create thousands of false alarms.' },
      { node: 'normal', text: 'Both sides get the same currency format, time zone and reference.' },
      { node: 'match', text: '49,990 lines match by reference and amount.' },
      { node: 'breaks', text: '10 lines do not match. Each becomes a break with a reason and an owner.', kind: 'warn' },
      { node: 'bank', text: 'The file total, minus fees, equals the deposit in our bank account.', kind: 'ok' },
    ],
    outcome: { text: '49,990 matched, 10 to explain', ok: true, facts: [['Three sides', 'ledger, provider file, bank'], ['Automatic', '99.98%']] },
  },
  {
    id: 'timing', label: 'Only a timing difference',
    intro: 'A payment at 23:58 in Toronto is in our ledger for Monday, but not in the provider\'s Monday file.',
    nodes: [
      { id: 'ours', label: 'our ledger', sub: 'Monday 23:58' },
      { id: 'theirs', label: 'provider file', sub: 'uses UTC: Tuesday' },
      { id: 'wait', label: 'wait one file', sub: 'expected break' },
      { id: 'closed', label: 'matched on Tuesday' },
      BREAKS,
    ],
    steps: [
      { node: 'ours', text: 'We book it on Monday, Toronto time.' },
      { node: 'theirs', text: 'In UTC it is already Tuesday, so it goes into the next file.' },
      { node: 'breaks', text: 'A break opens with the reason "timing" and a limit of two days.', kind: 'warn' },
      { node: 'wait', text: 'Nobody needs to work on it yet.' },
      { node: 'closed', text: 'The next file contains it, and the break closes by itself.', kind: 'ok' },
    ],
    outcome: { text: 'Closed by the next file', ok: true, facts: [['Rule', 'give each reason a time limit'], ['After the limit', 'a person looks']] },
  },
  {
    id: 'missing', label: 'They have it, we do not',
    intro: 'The provider file contains a $75.00 charge that is not in our ledger.',
    nodes: [
      { id: 'file', label: 'file has ch_88', sub: '$75.00' },
      { id: 'ledger', label: 'ledger: nothing' },
      { id: 'cause', label: 'find the cause', sub: 'timeout at 10:14' },
      { id: 'repair', label: 'post the missing journal', sub: 'approved by a second person' },
      BREAKS,
    ],
    steps: [
      { node: 'file', text: 'The customer\'s card was charged.' },
      { node: 'ledger', text: 'Our payment is still PENDING.' },
      { node: 'breaks', text: 'This is a real break: a customer paid and got nothing.', kind: 'bad' },
      { node: 'cause', text: 'The log shows a timeout. We never asked for the result.' },
      { node: 'repair', text: 'A journal records the payment and links to the break. The timeout handling gets a ticket.', kind: 'ok' },
    ],
    outcome: { text: 'Customer credited, cause fixed', ok: true, facts: [['Fix', 'the data and the bug'], ['Never', 'delete the break']] },
  },
  {
    id: 'audit', label: 'Who changed this?',
    intro: 'An auditor asks who raised a customer\'s limit from $1,000 to $50,000 in March, and why.',
    nodes: [
      { id: 'ask', label: 'auditor\'s question' },
      { id: 'log', label: 'application log?', sub: 'deleted after 30 days' },
      { id: 'trail', label: 'audit trail', sub: 'append-only' },
      { id: 'answer', label: 'who, what, when, why' },
      BREAKS,
    ],
    steps: [
      { node: 'ask', text: 'The change is nine months old.' },
      { node: 'log', text: 'Application logs are for debugging. They are short-lived and not complete.', kind: 'bad' },
      { node: 'trail', text: 'The audit trail was written in the same transaction as the change.' },
      { node: 'answer', text: 'It shows the old and new value, the person, the approver and the case number.' },
      { node: 'breaks', text: 'A daily check also compares the trail with the current limits. Any gap becomes a break.', kind: 'ok' },
    ],
    outcome: { text: 'Answered in one query', ok: true, facts: [['Written', 'in the same transaction'], ['Protected', 'no update, no delete']] },
  },
];

export const lesson = {
  prefix: 'ftrecon',
  description: 'Reconciliation for fintech engineers: matching ledger, provider files and bank deposits, handling breaks, and building an audit trail.',
  versions: ['Fintech'],
  related: ['batch-restart', 'sftp-reliability', 'batch-scaling', 'inc-duplicate-payments'],
  basics: {
    what: [
      'Reconciliation compares your records with someone else\'s, line by line, to prove that both tell the same story about the money.',
      'It finds the bugs that tests miss. Every difference is called a break and must be explained.',
    ],
    how: [
      'Load the outside file completely, and check its count and total.',
      'Bring both sides to the same format, currency and day.',
      'Match exactly by reference first. Then use careful rules for the rest, such as same amount and same day.',
      'Turn everything else into a break with a reason, an owner and a time limit.',
      'Fix breaks with new journals, never by editing, and count them on a dashboard.',
    ],
    terms: [
      ['Break', 'A difference between two records.'],
      ['Three-way match', 'Ledger, provider file and bank statement all agree.'],
      ['Settlement file', 'The provider\'s list of payments behind one deposit.'],
      ['Aging', 'How long breaks have been open.'],
      ['Four-eyes rule', 'A second person must approve a manual change.'],
      ['Audit trail', 'A permanent record of who changed what, when and why.'],
    ],
    example: {
      title: 'Find both kinds of missing lines', lang: 'sql',
      code: `select coalesce(l.reference, f.reference) as reference,
       case when f.reference is null then 'MISSING_AT_PROVIDER'
            when l.reference is null then 'MISSING_IN_LEDGER'
            else 'AMOUNT_DIFFERS' end as reason
from ledger_day l
full outer join provider_file f on f.reference = l.reference
where l.reference is null
   or f.reference is null
   or l.amount <> f.amount or l.currency <> f.currency;`,
    },
    readMore: [
      { title: 'Payout reconciliation report', url: 'https://docs.stripe.com/reports/payout-reconciliation', note: 'Stripe: what a provider\'s settlement report contains' },
      { title: 'Spring Batch reference', url: 'https://docs.spring.io/spring-batch/reference/', note: 'restartable jobs for large files' },
    ],
  },
  sayIt: 'Reconciliation is how I prove the system is right, not just that it ran. Each day I match three sides: our ledger, the provider\'s settlement file and the bank deposit. I check the file\'s own totals before loading, bring both sides to one format, and match by reference and amount. What is left becomes a break with a reason, an owner and a time limit. Timing breaks close by themselves; real ones get a new journal with a second person\'s approval and a ticket for the cause. I watch the match rate and the age of open breaks. The audit trail is written in the same transaction as the change and cannot be edited, because application logs are not evidence.',
  demoTitle: 'From file to answer',
  demoIntro: 'A normal day, a harmless difference, a real one, and an auditor\'s question.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Reconciliation scenarios'),
  code: [
    {
      label: 'Matching',
      bad: { title: 'Match by amount', code: `for (Line f : file)
    ledger.stream()
        .filter(l -> l.amount() == f.amount())   // many payments are $9.99
        .findFirst()
        .ifPresent(l -> l.markMatched());` },
      good: { title: 'Match by reference, then explain', code: `Map<String, Entry> open = byReference(ledgerDay);
for (Line f : file) {
    Entry e = open.remove(f.reference());
    if (e == null)                        breaks.open(f, MISSING_IN_LEDGER);
    else if (!e.money().equals(f.money())) breaks.open(e, f, AMOUNT_DIFFERS);
    else                                  matches.add(e.id(), f.id());
}
open.values().forEach(e -> breaks.open(e, MISSING_AT_PROVIDER));` },
    },
    {
      label: 'Audit trail',
      code: `@Transactional
void changeLimit(UUID customer, Money newLimit, Approval approval) {
    if (approval.requestedBy().equals(approval.approvedBy()))
        throw new FourEyesException();
    Money old = limits.get(customer);
    limits.set(customer, newLimit);
    audit.append(new AuditEvent("LIMIT_CHANGED", customer, old, newLimit,
        approval.requestedBy(), approval.approvedBy(), approval.reason(), clock.instant()));
}
// The application's database user has INSERT and SELECT on audit_event, nothing else`,
    },
  ],
  misconceptions: [
    { wrong: 'If the totals match, everything is fine.', right: 'Two errors can cancel each other out. Compare line by line.' },
    { wrong: 'Reconciliation is a job for finance.', right: 'Finance uses it, but engineers build it, and it is the best alarm for payment bugs.' },
    { wrong: 'Small breaks can be ignored.', right: 'A one-cent break every day is a bug. The amount is small, but the cause may not be.' },
    { wrong: 'Application logs are an audit trail.', right: 'They can be lost, sampled or deleted. An audit trail is complete and protected.' },
  ],
  followUps: [
    { q: 'How do you reconcile real-time payments?', a: 'Compare small windows during the day, for example every five minutes with a short delay, and keep a full daily check as the final word.' },
    { q: 'What if the file arrives twice?', a: 'Store the file\'s id and checksum with a unique constraint, and give each line a key. A second load changes nothing.' },
    { q: 'What do you alert on?', a: 'A missing file, a match rate below normal, the value of open breaks, and any break older than its limit.' },
    { q: 'How do personal data deletion and audit records fit together?', a: 'Keep personal data out of the audit event and store an id instead. Then you can delete the personal data when the law allows it and keep the record.' },
  ],
  review: [
    {
      title: 'Nine thousand breaks on Tuesday',
      brief: 'The daily job usually finds about 10 breaks. Today it reports 9,412, all MISSING_AT_PROVIDER. The provider says everything is normal.',
      evidence: [
        { label: 'Job log', lang: 'log', code: `02:00:01 found settlement_0412.csv (18.2 MB)
02:00:09 loaded 40588 lines
02:00:31 breaks: MISSING_AT_PROVIDER=9412` },
        { label: 'Last lines of the file', lang: 'text', code: `ch_40587,1299,CAD
ch_40588,45
(expected trailer: TRAILER,50000,<total>)` },
      ],
      diagnosis: {
        prompt: 'What happened?',
        options: [
          { text: 'The job read the file while it was still being uploaded. The last line is cut and the trailer is missing.', points: 50, why: 'Right. 40,588 + 9,412 = 50,000.' },
          { text: 'The provider lost 9,412 payments.', points: 5, why: 'The missing trailer shows the file is not complete.' },
          { text: 'There is a time zone difference.', points: 10, why: 'That moves some lines around midnight, not a fifth of the day.' },
          { text: 'Our ledger has duplicates.', points: 5, why: 'The two numbers add up to exactly 50,000.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Check the trailer\'s count and total before matching, load only complete files, make a re-run safe, and close today\'s false breaks by running again.', points: 50, why: 'Best. A bad file stops at the door.' },
          { text: 'Start the job at 04:00.', points: 15, why: 'It helps until the upload is late again.' },
          { text: 'Close the breaks by hand.', points: 5, why: 'Slow, and real ones could be hidden among them.' },
          { text: 'Ignore days with more than 1,000 breaks.', points: 0, why: 'That hides the worst days.' },
        ],
      },
      explain: 'Prove the input is complete before you trust the result.',
    },
    {
      title: 'Matched, but wrong',
      brief: 'A customer complains about a missing $9.99 refund. Reconciliation shows 100% matched for that day.',
      evidence: [
        { label: 'Matching rule', lang: 'sql', code: `-- step 2: whatever is left after matching by reference
update ledger_day l set matched = true
from provider_file f
where l.amount = f.amount and l.day = f.day;` },
        { label: 'Data', lang: 'text', code: `ledger   : refund r_1 9.99, refund r_2 9.99
provider : refund r_1 9.99` },
      ],
      diagnosis: {
        prompt: 'Why was the missing refund not found?',
        options: [
          { text: 'The second rule matches by amount and day only, so r_2 was paired with a line that already belonged to r_1.', points: 50, why: 'Right. One provider line was used twice.' },
          { text: 'The provider paid r_2 later.', points: 10, why: 'Then it should show as a timing break, not as matched.' },
          { text: 'The refund was never sent.', points: 20, why: 'Maybe, but the question is why the check stayed silent.' },
          { text: 'Rounding.', points: 0, why: 'The amounts are equal.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Use each provider line at most once, send loose matches to a person as suggestions, and re-run past days with the new rule.', points: 50, why: 'Best. It also finds older hidden cases.' },
          { text: 'Remove all rules except the exact one.', points: 30, why: 'Safe, but more manual work where references are missing.' },
          { text: 'Pay the refund and close the case.', points: 10, why: 'The customer is happy, and the blind spot stays.' },
          { text: 'Add the hour to the rule.', points: 10, why: 'Less likely, still wrong for busy hours.' },
        ],
      },
      explain: 'A loose rule hides exactly the errors you are looking for.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
