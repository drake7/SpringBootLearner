// Fintech: SLOs, disaster recovery and consistency across regions.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LEDGER = { id: 'ledger', lane: 'side', label: 'Ledger database', sub: 'one writer' };

const SCENARIOS = [
  {
    id: 'budget', label: 'An error budget',
    intro: 'Our goal: 99.95% of payment requests succeed over 30 days. We handle 10 million requests in that time.',
    nodes: [
      { id: 'slo', label: 'goal 99.95%' },
      { id: 'budget', label: '5,000 failures', sub: 'allowed in 30 days' },
      { id: 'burn', label: 'bad deploy', sub: '3,500 failures' },
      { id: 'decide', label: '1,500 left', sub: 'slow down releases' },
      LEDGER,
    ],
    steps: [
      { node: 'slo', text: 'The goal is agreed with the business, from the customer\'s point of view.' },
      { node: 'budget', text: '0.05% of 10 million is 5,000 failed requests.' },
      { node: 'burn', text: 'One deploy uses 70% of the budget in an hour.', kind: 'bad' },
      { node: 'ledger', text: 'Wrong balances are not part of this budget. The goal for those is zero.', kind: 'tx' },
      { node: 'decide', text: 'The team now puts reliability work first. Nobody has to argue about it.', kind: 'ok' },
    ],
    outcome: { text: '70% of the budget spent', ok: false, facts: [['Budget', '5,000 of 10 million'], ['Correctness', 'has no error budget']] },
  },
  {
    id: 'async', label: 'Failover with async copies',
    intro: 'The Montreal region fails. Our copy in Calgary is 3 seconds behind.',
    nodes: [
      { id: 'main', label: 'Montreal', sub: 'down' },
      { id: 'lag', label: 'last 3 seconds', sub: 'not copied' },
      { id: 'switch', label: 'Calgary takes over' },
      { id: 'repair', label: 'find lost payments', sub: 'from provider files' },
      LEDGER,
    ],
    steps: [
      { node: 'main', text: 'The region stops answering.', kind: 'bad' },
      { node: 'lag', text: 'About 600 payments were confirmed but not yet copied.' },
      { node: 'ledger', text: 'Calgary starts writing without them.', kind: 'warn' },
      { node: 'switch', text: 'Service is back in 5 minutes. That is the recovery time (RTO).' },
      { node: 'repair', text: 'We rebuild the missing payments from the provider\'s records and the outbox topic.', kind: 'ok' },
    ],
    outcome: { text: 'Back in 5 minutes, 3 seconds to repair', ok: true, facts: [['RTO', '5 minutes'], ['RPO', '3 seconds of data']] },
  },
  {
    id: 'sync', label: 'Synchronous copies',
    intro: 'Now each commit waits until a second data centre in the same region has it too.',
    nodes: [
      { id: 'write', label: 'commit' },
      { id: 'copy', label: 'second data centre', sub: '+1 to 2 ms' },
      { id: 'fail', label: 'first one fails' },
      { id: 'on', label: 'second continues', sub: 'nothing lost' },
      LEDGER,
    ],
    steps: [
      { node: 'write', text: 'A payment is only confirmed when two places have it.' },
      { node: 'copy', text: 'Inside one region this costs a millisecond or two. Between distant regions it can cost tens of milliseconds per commit.' },
      { node: 'fail', text: 'The first data centre loses power.', kind: 'bad' },
      { node: 'ledger', text: 'The copy has every confirmed payment.', kind: 'tx' },
      { node: 'on', text: 'It becomes the new writer.', kind: 'ok' },
    ],
    outcome: { text: 'No confirmed payment lost', ok: true, facts: [['RPO', 'zero for one data centre'], ['Cost', 'slower commits']] },
  },
  {
    id: 'split', label: 'Two writers',
    intro: 'The link between two regions breaks. Both think the other is dead, and both accept payments.',
    nodes: [
      { id: 'cut', label: 'link broken' },
      { id: 'a', label: 'Montreal writes', sub: 'pays out $100' },
      { id: 'b', label: 'Calgary writes', sub: 'pays out $100' },
      { id: 'fix', label: 'one writer by vote', sub: 'old one is locked out' },
      LEDGER,
    ],
    steps: [
      { node: 'cut', text: 'Both regions are healthy but cannot see each other.', kind: 'warn' },
      { node: 'a', text: 'The customer has $100 and withdraws it in one region.' },
      { node: 'b', text: 'The same $100 is withdrawn in the other.' },
      { node: 'ledger', text: 'Two histories exist, and no merge can take the cash back.', kind: 'bad' },
      { node: 'fix', text: 'A majority vote picks one writer, and the storage rejects the old one. The other side stops writing until the link is back.' },
    ],
    outcome: { text: 'Same $100 paid twice', ok: false, facts: [['Name', 'split brain'], ['For money', 'choose consistency']] },
  },
];

export const lesson = {
  prefix: 'ftrel',
  description: 'Reliability for payment systems: SLOs and error budgets, RTO and RPO, failover, synchronous and asynchronous copies, and split brain.',
  versions: ['Fintech'],
  related: ['mp-observability', 'mp-graceful-shutdown', 'mp-circuit-breaker', 'data-isolation', 'sd-quality', 'sd-scale-data'],
  basics: {
    what: [
      'Payment systems must stay up and stay right. These are two different goals, and sometimes you must choose between them.',
      'A staff engineer turns "it must never fail" into numbers that the business agrees to and pays for.',
    ],
    how: [
      'Choose what to measure from the customer\'s side, such as "payment confirmed within 2 seconds".',
      'Set a goal (SLO). What is left over is the error budget.',
      'For disasters, agree on two numbers: how long you may be down (RTO) and how much data you may lose (RPO).',
      'Pick the cheapest recovery setup that meets both numbers.',
      'Practise the failover. A plan nobody has tried does not count.',
    ],
    terms: [
      ['SLI', 'What you measure, such as the share of successful payments.'],
      ['SLO', 'Your goal for it, such as 99.95% in 30 days.'],
      ['SLA', 'A contract with penalties. Usually looser than the SLO.'],
      ['RTO', 'Recovery time objective: how long you may be down.'],
      ['RPO', 'Recovery point objective: how much data, in time, you may lose.'],
      ['Fencing', 'Making sure an old writer can no longer write.'],
    ],
    example: {
      title: 'From goal to minutes', lang: 'text',
      code: `Goal      Down per 30 days
99.9 %    43 minutes
99.95 %   22 minutes
99.99 %   4 minutes 19 seconds

Goals multiply: three services in a row at 99.9 % give about 99.7 %`,
    },
    readMore: [
      { title: 'Site Reliability Workbook', url: 'https://sre.google/workbook/index/', note: 'Google: SLOs and error budgets in practice' },
      { title: 'Disaster recovery options', url: 'https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html', note: 'AWS: from backups to active/active' },
    ],
  },
  sayIt: 'I separate availability from correctness. Availability gets an SLO from the customer\'s view, for example 99.95% of payments confirmed over 30 days, and the error budget decides when we stop releasing features. Wrong balances get no budget. For disasters I ask the business for an RTO and an RPO per flow, because the ledger and the statement page do not need the same. For the ledger I copy synchronously between data centres in one region, so a confirmed payment is not lost, and asynchronously to a second region, with a repair process for the last seconds. There is only one writer, with a vote and fencing against split brain. If the regions cannot talk, I refuse some payments rather than pay twice. And we practise the failover.',
  demoTitle: 'Up, or right?',
  demoIntro: 'An error budget, a regional failover, safe copies and two writers.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Reliability scenarios'),
  code: [
    {
      label: 'Alert on budget use',
      lang: 'yaml',
      note: 'A burn rate of 14.4 uses 2% of a 30-day budget in one hour. That is worth waking someone.',
      code: `# Prometheus rule for a 99.95 % goal
- alert: PaymentsBurningBudgetFast
  expr: >
    sum(rate(payments_total{result="error"}[1h]))
      / sum(rate(payments_total[1h])) > 14.4 * 0.0005
    and
    sum(rate(payments_total{result="error"}[5m]))
      / sum(rate(payments_total[5m])) > 14.4 * 0.0005
  labels:
    severity: page`,
    },
    {
      label: 'Degrade on purpose',
      bad: { title: 'One failure stops everything', code: `Limits l = limitsClient.get(customer);    // down
Rewards r = rewardsClient.get(customer);  // down
return pay(customer, amount, l, r);       // no payments at all` },
      good: { title: 'Decide per dependency', code: `Rewards r = tryGet(() -> rewardsClient.get(customer), Rewards.NONE);  // nice to have

Limits l;
try {
    l = limitsClient.get(customer);
} catch (UnavailableException e) {
    l = Limits.emergency();               // small amount, agreed with risk
    metrics.counter("payments.emergency_limits").increment();
}
return pay(customer, amount, l, r);` },
    },
  ],
  misconceptions: [
    { wrong: 'We need 100% uptime.', right: 'Nobody can deliver it, and each extra nine costs much more. Agree on a number.' },
    { wrong: 'We have backups, so we have disaster recovery.', right: 'Only if you have restored them, and know how long it takes.' },
    { wrong: 'Active/active in two regions is always best.', right: 'For balances it brings conflicts or slow commits. Often one writer with a tested failover is better.' },
    { wrong: 'RTO and RPO are the same for the whole company.', right: 'Set them per flow. A ledger and a marketing page have different needs.' },
  ],
  followUps: [
    { q: 'How do you run an active/active ledger?', a: 'Give each account a home region that does all its writes. Transfers between regions use an in-transit account and messages, like transfers between two banks.' },
    { q: 'How do you test failover without hurting customers?', a: 'Start in a test system, then do planned switches in quiet hours with a way back, then make it routine. Measure the real RTO each time.' },
    { q: 'What do regulators expect in Canada?', a: 'OSFI\'s guideline E-21 asks federal banks and insurers to be resilient, with full adherence since September 1, 2026. In practice: know your critical operations, how much disruption is acceptable, and test it.' },
    { q: 'Your SLO is met, but customers complain. What now?', a: 'The SLI measures the wrong thing. Look at one customer\'s path, for example payments that stay "processing" for hours count as successes in many dashboards.' },
  ],
  review: [
    {
      title: 'Failover worked, balances did not',
      brief: 'After a regional failover, 412 customers see money that they had already spent. The dashboard shows a successful failover with an RTO of 4 minutes.',
      evidence: [
        { label: 'Runbook', lang: 'text', code: `1. Promote the Calgary replica
2. Point DNS to Calgary
3. Check that /health is green
4. Announce: recovered` },
        { label: 'Replica at promotion', lang: 'text', code: `replication mode : asynchronous
lag at failure   : 2.8 s
lost commits     : 412 payments (confirmed to customers)` },
      ],
      diagnosis: {
        prompt: 'What was missed?',
        options: [
          { text: 'Asynchronous copying lost the last 2.8 seconds, and the runbook has no step to find and repair confirmed payments that are missing.', points: 50, why: 'Right. The plan covered RTO and forgot RPO.' },
          { text: 'DNS changed too slowly.', points: 5, why: 'That affects downtime, not balances.' },
          { text: 'The health check is wrong.', points: 15, why: 'It is too weak, but it did not lose the data.' },
          { text: 'Customers paid twice.', points: 5, why: 'The payments are missing from our side.' },
        ],
      },
      fix: {
        prompt: 'What do you propose?',
        options: [
          { text: 'Rebuild the 412 payments from provider records now, add that step to the runbook, agree on an RPO with the business, and compare the cost of synchronous copies for the ledger.', points: 50, why: 'Best. It repairs today and puts the real decision in front of the right people.' },
          { text: 'Make all copies between the regions synchronous today.', points: 20, why: 'It may be right for the ledger, but it slows each commit and needs a decision.' },
          { text: 'Never fail over again.', points: 0, why: 'Then a region failure stops all payments.' },
          { text: 'Correct the 412 balances by hand.', points: 15, why: 'It helps those customers. The next failover does the same.' },
        ],
      },
      explain: 'A failover is finished when the money is right, not when the page is green.',
    },
    {
      title: 'Four nines, please',
      brief: 'A director asks for 99.99% for "the whole platform" by next quarter. Last quarter payments had 99.93%.',
      evidence: [
        { label: 'Causes of failed payments', lang: 'text', code: `bad deploys              61 %
card provider outages    27 %
database failover         8 %
other                     4 %` },
        { label: 'Facts', lang: 'text', code: `card provider's SLA      : 99.9 %, one provider
deploys                  : all servers at once
rollback                 : manual, about 25 minutes` },
      ],
      diagnosis: {
        prompt: 'What is the honest reading of this data?',
        options: [
          { text: 'Deploys cause most failures and can be fixed soon, but 99.99% is out of reach while each payment depends on one provider that promises 99.9%.', points: 50, why: 'Right. You cannot be better than something you always need.' },
          { text: 'The database must be replaced first.', points: 5, why: 'It causes 8%.' },
          { text: 'The provider is the main problem.', points: 15, why: 'It is second. Deploys cause more than twice as much.' },
          { text: '99.99% is possible with more servers.', points: 0, why: 'None of the causes is a lack of servers.' },
        ],
      },
      fix: {
        prompt: 'What do you answer?',
        options: [
          { text: 'Propose goals per flow, start with gradual deploys and automatic rollback, show the cost of a second provider, and let the director choose the target from those options.', points: 50, why: 'Best. A clear first step and an informed decision.' },
          { text: 'Agree, and work it out later.', points: 0, why: 'You promise something you know you cannot deliver.' },
          { text: 'Say it is impossible.', points: 10, why: 'It is true today, but it offers no way forward.' },
          { text: 'Stop deploys for the quarter.', points: 15, why: 'It hides the problem and stops the business.' },
        ],
      },
      explain: 'Turn a wish into options with costs. That is staff-level work.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
