// Staff skills: leading a migration across teams.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const TRUTH = { id: 'truth', lane: 'side', label: 'Source of truth', sub: 'only one at a time' };

const SCENARIOS = [
  {
    id: 'steps', label: 'Moving a ledger safely',
    intro: 'Balances move from an old database to a new ledger service, while payments keep running.',
    nodes: [
      { id: 'dual', label: 'write to both', sub: 'old one decides' },
      { id: 'copy', label: 'copy history', sub: 'in small parts' },
      { id: 'compare', label: 'compare', sub: 'until 14 clean days' },
      { id: 'read', label: 'switch: 1%, 10%, 100%', sub: 'by customer' },
      TRUTH,
    ],
    steps: [
      { node: 'dual', text: 'New writes go to the old ledger, and an outbox sends them to the new one.' },
      { node: 'copy', text: 'Old entries are copied with their original ids, so repeats do no harm.' },
      { node: 'compare', text: 'A job compares every balance. Each difference is a bug to fix before the next step.' },
      { node: 'read', text: 'Customers move in small groups. A switch sends a group back in seconds.' },
      { node: 'truth', text: 'For each customer the truth moves once, at a known time.', kind: 'ok' },
    ],
    outcome: { text: 'Moved without a maintenance window', ok: true, facts: [['Way back', 'at each step'], ['Proof', '14 days without differences']] },
  },
  {
    id: 'bigbang', label: 'All in one weekend',
    intro: 'The same move, planned as one switch on Saturday night.',
    nodes: [
      { id: 'stop', label: 'stop payments', sub: 'Saturday 22:00' },
      { id: 'copy', label: 'copy everything', sub: 'takes 9 hours, not 4' },
      { id: 'open', label: 'open anyway', sub: 'Sunday 08:00' },
      { id: 'wrong', label: 'wrong balances', sub: 'no way back' },
      TRUTH,
    ],
    steps: [
      { node: 'stop', text: 'No payments at all. This also breaks the promise of instant payments.' },
      { node: 'copy', text: 'Production has more data than the test system.', kind: 'warn' },
      { node: 'open', text: 'There is no time left for checks.' },
      { node: 'truth', text: 'New payments are now only in the new ledger.', kind: 'tx' },
      { node: 'wrong', text: 'At noon wrong balances appear. Going back would lose the morning\'s payments.', kind: 'bad' },
    ],
    outcome: { text: 'Stuck between two ledgers', ok: false, facts: [['Risk', 'all customers at once'], ['Missing', 'a tested way back']] },
  },
  {
    id: 'people', label: 'Teams that do not move',
    intro: 'Six teams must change to the new service. After two months, two have done it.',
    nodes: [
      { id: 'ask', label: '"please migrate"', sub: 'in a newsletter' },
      { id: 'why', label: 'ask why', sub: 'no time, no benefit' },
      { id: 'help', label: 'do the hard part', sub: 'tool + pull requests' },
      { id: 'end', label: 'end date', sub: 'agreed with leaders' },
      TRUTH,
    ],
    steps: [
      { node: 'ask', text: 'For the other teams it is extra work without a gain.', kind: 'warn' },
      { node: 'why', text: 'Each needs about a week, and nobody has planned it.' },
      { node: 'help', text: 'A script makes 80% of the change. We open the pull requests for them.' },
      { node: 'end', text: 'Directors agree on a date and put the rest into the quarter\'s plan.' },
      { node: 'truth', text: 'The old service is turned off. Only now is the migration done.', kind: 'ok' },
    ],
    outcome: { text: 'All six moved, old service off', ok: true, facts: [['Lower', 'the cost for others'], ['Done means', 'the old one is gone']] },
  },
  {
    id: 'stop', label: 'When to stop',
    intro: 'Half-way through, the comparison still shows 40 new differences every day.',
    nodes: [
      { id: 'see', label: '40 differences a day' },
      { id: 'press', label: '"the date is fixed"' },
      { id: 'rule', label: 'agreed rule', sub: 'no switch above zero' },
      { id: 'replan', label: 'new plan', sub: 'smaller first group' },
      TRUTH,
    ],
    steps: [
      { node: 'see', text: 'The number is not falling.', kind: 'warn' },
      { node: 'press', text: 'The project manager wants to continue.' },
      { node: 'rule', text: 'The rule was written down at the start, so this is not about opinions.' },
      { node: 'truth', text: 'The old ledger stays the truth. No customer is affected.', kind: 'tx' },
      { node: 'replan', text: 'We tell leaders early, with the cause, a new date and what can still go live.', kind: 'ok' },
    ],
    outcome: { text: 'Late, but with correct balances', ok: true, facts: [['Agree early', 'on the stop rule'], ['Tell leaders', 'before they ask']] },
  },
];

export const lesson = {
  prefix: 'stmig',
  description: 'Leading a migration as a staff engineer: dual writes, comparison, gradual switch, a tested way back, and getting other teams to move.',
  versions: ['Staff skills', 'Fintech'],
  codeTitle: 'Templates and code',
  related: ['ft-saga-outbox', 'ft-reconciliation', 'ft-ledger', 'batch-scaling'],
  basics: {
    what: [
      'Large companies change slowly because old systems still run the business. Moving off them, without stopping, is typical staff work.',
      'The technical part is known. The hard part is people: many teams must spend time on something that helps them only later.',
    ],
    how: [
      'Say why now: what does the old system cost each month?',
      'Move in small steps, and make sure each one can be undone.',
      'Run old and new side by side, and compare until the results are the same.',
      'Switch small groups first. Agree in advance on what makes you stop.',
      'Finish: turn the old system off. A half-finished migration costs more than none.',
    ],
    terms: [
      ['Dual write', 'Writing to old and new during the move. Use an outbox, so one cannot miss.'],
      ['Backfill', 'Copying the old data.'],
      ['Shadow read', 'Reading from the new system too, and only comparing the answers.'],
      ['Cutover', 'The moment the new system becomes the truth.'],
      ['Strangler pattern', 'Replacing an old system piece by piece behind the same front door.'],
      ['Long tail', 'The last few users who are the hardest to move.'],
    ],
    example: {
      title: 'Shadow read',
      code: `Money balance(UUID customer) {
    Money old = oldLedger.balance(customer);
    if (flags.isOn("ledger-shadow", customer)) {
        executor.submit(() -> {                       // never slows the customer
            Money fresh = newLedger.balance(customer);
            if (!fresh.equals(old)) differences.record(customer, old, fresh);
        });
    }
    return flags.isOn("ledger-new", customer) ? newLedger.balance(customer) : old;
}`,
    },
    readMore: [
      { title: 'Strangler fig pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig', note: 'Azure Architecture Center' },
    ],
  },
  sayIt: 'I led it in small steps that we could each undo. First the old system stayed the truth and an outbox copied new writes to the new one. Then we copied the history, compared every balance daily, and fixed differences until we had two clean weeks. Only then did we switch, one percent of customers first, with a flag to go back in seconds. We had written the stop rule before we started, so when differences did not fall, moving the date was not an argument. The people part took longer. Other teams had no time, so we wrote a tool, opened the pull requests ourselves, and agreed on an end date with their directors. It was done when the old system was off.',
  demoTitle: 'Four moments in a migration',
  demoIntro: 'The safe path, the risky weekend, teams that wait, and the decision to stop.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Migration scenarios'),
  code: [
    {
      label: 'One-page plan',
      lang: 'text',
      code: `Why now      Old ledger: $30,000 a month, 3 incidents a quarter
Done means   Old database deleted. Not "new service is live"
Steps        1 dual write   2 copy   3 compare   4 switch   5 delete
Go on when   0 unexplained differences for 14 days
Stop when    any wrong balance reaches a customer
Way back     flag per customer, tested every week until step 5
Who moves    6 teams, name and date for each
Weekly note  % moved, differences, next risk. Five lines`,
    },
    {
      label: 'Switching',
      bad: { title: 'One switch for all', code: `ledger.source=new        # restart everything, hope` },
      good: { title: 'Stable groups', code: `boolean useNew(UUID customer) {
    int bucket = Math.floorMod(customer.hashCode(), 100);  // same customer, same group
    return bucket < config.percentOnNewLedger();           // 0, 1, 10, 50, 100
}` },
    },
  ],
  misconceptions: [
    { wrong: 'The migration is done when the new system is live.', right: 'It is done when the old one is off. Until then you pay for both.' },
    { wrong: 'A rollback plan in a document is enough.', right: 'Try it in production with a small group, more than once.' },
    { wrong: 'Teams will move because the new system is better.', right: 'They move when it is cheap for them and in their plan.' },
    { wrong: 'Rewrite everything at the same time.', right: 'Move first with the same behaviour. Improve later. Otherwise you cannot compare.' },
  ],
  followUps: [
    { q: 'What if old and new differ because the old one is wrong?', a: 'List it as a known difference with a decision from the business. Then either copy the old behaviour for now, or fix it in both before the switch.' },
    { q: 'How do you get time from other teams?', a: 'Show their leaders the cost of staying, do most of the work for them, and ask for a date in the plan rather than a favour.' },
    { q: 'How do you report progress?', a: 'A short weekly note with the same few numbers. Bad news goes in the first line.' },
    { q: 'When is a migration not worth it?', a: 'When the old system is stable, cheap and rarely changed. Saying "we should not do this" is also staff work.' },
  ],
  review: [
    {
      title: 'Stuck at 80%',
      brief: 'The migration started 14 months ago. 80% of traffic uses the new service. Both systems cost money, and nobody is working on the rest.',
      evidence: [
        { label: 'What is left', lang: 'text', code: `team A : monthly report, 2 days of work, "not a priority"
team B : uses a field that the new service does not have
team C : no longer exists, the job still runs every night` },
        { label: 'Cost', lang: 'text', code: `old system: $22,000 a month + 1 on-call rotation` },
      ],
      diagnosis: {
        prompt: 'Why is it stuck?',
        options: [
          { text: 'Nobody owns the end. The remaining cases need three different answers, and the cost of keeping the old system is not visible to those teams.', points: 50, why: 'Right. The last part is about people and decisions.' },
          { text: 'The new service is not good enough.', points: 10, why: 'It carries 80% of the traffic. One field is missing.' },
          { text: 'The teams are lazy.', points: 0, why: 'They have other priorities, and nobody changed that.' },
          { text: '80% is enough.', points: 5, why: 'You still pay for two systems.' },
        ],
      },
      fix: {
        prompt: 'What do you do?',
        options: [
          { text: 'Take ownership: do team A\'s change yourself, add team B\'s field, find out who needs team C\'s job and stop it if nobody does, and agree on a switch-off date with the leaders who pay the $22,000.', points: 50, why: 'Best. One answer per case, and a date.' },
          { text: 'Announce that the old system goes off on Friday.', points: 5, why: 'It breaks a report and loses trust.' },
          { text: 'Send another reminder.', points: 5, why: 'Fourteen months show that this does not work.' },
          { text: 'Ask for a bigger team.', points: 10, why: 'The work left is small. Decisions are missing.' },
        ],
      },
      explain: 'The last 20% needs an owner, not more code.',
    },
    {
      title: 'Double postings during the move',
      brief: 'During the dual-write step, the new ledger shows 63 payments twice. The old one is correct.',
      evidence: [
        { label: 'Backfill', code: `for (Entry e : oldLedger.entriesSince(start)) {
    newLedger.insert(new Entry(UUID.randomUUID(), e.account(), e.amount()));
}` },
        { label: 'Timeline', lang: 'text', code: `10:00 dual write turned on
10:05 backfill starts with start = yesterday 00:00, end = now` },
      ],
      diagnosis: {
        prompt: 'Why are payments there twice?',
        options: [
          { text: 'Payments from 10:00 on came through the dual write and again through the backfill, and the new random ids hide that they are the same.', points: 50, why: 'Right. The two ways overlap, and nothing recognises a repeat.' },
          { text: 'Customers paid twice.', points: 5, why: 'The old ledger is correct.' },
          { text: 'The dual write sends each payment twice.', points: 15, why: 'Then more than the overlap would be affected.' },
          { text: 'The database has a bug.', points: 0, why: 'It stored what it was given.' },
        ],
      },
      fix: {
        prompt: 'What do you do?',
        options: [
          { text: 'Keep the original entry id with a unique key in the new ledger, load the affected data again, and let the comparison prove that it is clean.', points: 50, why: 'Best. The overlap is then harmless, however often you run it.' },
          { text: 'Delete the 63 rows by hand.', points: 15, why: 'It works today and fails in the next run.' },
          { text: 'End the backfill at exactly 10:00.', points: 20, why: 'Better, but payments in progress at 10:00 can still be missed or doubled.' },
          { text: 'Ignore it, the new ledger is not live.', points: 0, why: 'It will be, with wrong balances.' },
        ],
      },
      explain: 'Let the steps overlap, and make repeats harmless.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
