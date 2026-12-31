// System design: turning a vague prompt into requirements. The demo follows one prompt ("design a
// money transfer app") through features, quality targets, constraints and a sequence diagram.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const NOTES = { id: 'notes', lane: 'side', label: 'Your notes', sub: 'what you agreed with the interviewer' };

const SCENARIOS = [
  {
    id: 'jump', label: 'Jumping to boxes',
    intro: 'The prompt is "Design a money transfer app". The candidate starts drawing straight away.',
    nodes: [
      { id: 'prompt', label: 'vague prompt', sub: 'one sentence' },
      { id: 'boxes', label: 'draws services', sub: 'Kafka, Redis, 6 services' },
      { id: 'late', label: 'minute 25', sub: '"is this one country?"' },
      { id: 'redo', label: 'design changes', sub: 'time is gone' },
      NOTES,
    ],
    steps: [
      { node: 'prompt', text: 'The prompt leaves out who uses it, how much traffic there is and what must never go wrong.' },
      { node: 'boxes', text: 'Without those answers, every box on the board is a guess.', kind: 'warn' },
      { node: 'notes', text: 'Nothing has been written down, so nobody can check the design against a goal.' },
      { node: 'late', text: 'Halfway through, the interviewer mentions transfers between currencies.', kind: 'bad' },
      { node: 'redo', text: 'The core flow has to be redrawn, and there is no time left for depth.', kind: 'bad' },
    ],
    outcome: { text: 'Design built on guesses', ok: false, facts: [['Cost', 'about half the interview'], ['Fix', 'spend the first 5 minutes asking']] },
  },
  {
    id: 'features', label: 'Find the features',
    intro: 'Same prompt. This time you list who uses the system, what each of them does, and walk through one use case.',
    nodes: [
      { id: 'actors', label: 'actors', sub: 'sender, receiver, support' },
      { id: 'cases', label: 'use cases', sub: 'send, view history, refund' },
      { id: 'flow', label: 'one flow in steps', sub: 'send money' },
      { id: 'cut', label: 'scope cut', sub: 'refunds later' },
      NOTES,
    ],
    steps: [
      { node: 'actors', text: 'List everyone who touches the system, including staff and other systems.' },
      { node: 'cases', text: 'For each actor, name what they come to do.' },
      { node: 'flow', text: 'Walk one use case in order: choose receiver, enter amount, confirm, see the result.' },
      { node: 'cut', text: 'Offer to leave some features out, and get a clear yes.' },
      { node: 'notes', text: 'Three features are agreed and written where both of you can see them.', kind: 'ok' },
    ],
    outcome: { text: 'Three features agreed', ok: true, facts: [['In', 'send, history, notify'], ['Out', 'refunds, currency exchange']] },
    codeTitle: 'Notes for this scenario', lang: 'text',
    code: `In scope
  1. Send money to another user
  2. See my transfer history
  3. Get notified when money arrives
Out of scope (agreed)
  refunds, currency exchange, cards`,
  },
  {
    id: 'quality', label: 'Make quality measurable',
    intro: 'The interviewer says "it should be fast and reliable". You turn that into numbers.',
    nodes: [
      { id: 'vague', label: '"fast and reliable"', sub: 'cannot be tested' },
      { id: 'numbers', label: 'numbers', sub: 'p99, uptime, load' },
      { id: 'rank', label: 'ranked', sub: 'correctness first' },
      { id: 'design', label: 'design choices', sub: 'follow from the targets' },
      NOTES,
    ],
    steps: [
      { node: 'vague', text: 'Nobody can tell whether a design meets "fast". It needs a number and a percentile.', kind: 'warn' },
      { node: 'numbers', text: 'Suggest targets: confirm a transfer in under 500 ms at p99, 99.99% uptime, 200 transfers per second at peak.' },
      { node: 'rank', text: 'Ask which one wins in a conflict. For money, a correct answer matters more than a quick one.' },
      { node: 'notes', text: 'The targets go in the notes next to the features.' },
      { node: 'design', text: 'Now choices have reasons: transfers need a transaction, while history can be a few seconds old.', kind: 'ok' },
    ],
    outcome: { text: 'Targets you can design for', ok: true, facts: [['Latency', 'p99 under 500 ms'], ['Priority', 'correct before fast']] },
    codeTitle: 'Notes for this scenario', lang: 'text',
    code: `Transfer:  p99 < 500 ms, never applied twice, 99.99% available
History:   p99 < 300 ms, may lag by 5 s
Load:      2M transfers/day = about 23/s, plan for 200/s at peak`,
  },
  {
    id: 'constraints', label: 'Spot the constraints',
    intro: 'Some decisions are already made for you by law, by the business or by existing systems.',
    nodes: [
      { id: 'legal', label: 'legal', sub: 'data stays in the EU' },
      { id: 'business', label: 'business', sub: 'launch in 3 months' },
      { id: 'tech', label: 'technical', sub: 'existing core ledger' },
      { id: 'test', label: 'is it real?', sub: 'rule or habit' },
      NOTES,
    ],
    steps: [
      { node: 'legal', text: 'Regulation can decide where data lives and how long you keep it.' },
      { node: 'business', text: 'Budget and deadline limit how much you can build and run.' },
      { node: 'tech', text: 'The bank already has a ledger system, and you have to integrate with it.' },
      { node: 'test', text: 'Ask whether each one is a hard rule. "We always use Oracle" may only be a habit.', kind: 'warn' },
      { node: 'notes', text: 'Real constraints are listed. Around the ones that may change, keep the design loosely coupled.', kind: 'ok' },
    ],
    outcome: { text: 'Fixed decisions are known early', ok: true, facts: [['Hard', 'EU data, core ledger'], ['Soft', 'database vendor']] },
  },
];

export const lesson = {
  prefix: 'sdreq',
  description: 'System design interviews: gathering requirements. Turn a vague prompt into features, measurable quality targets and constraints, with use cases and a sequence of steps, before drawing any boxes.',
  versions: ['System design'],
  basics: {
    what: [
      'A design prompt is vague on purpose. Your first job is to find out what to build, how well it must work, and what is already decided.',
      'Those three answers have names: functional requirements, quality attributes and constraints.',
    ],
    how: [
      'List the actors, then the use cases for each actor.',
      'Walk through the main use case step by step. Each arrow between the user and the system usually becomes an API call.',
      'Turn words like "fast" into a number and a percentile, and ask which target wins when two of them conflict.',
      'List constraints from law, business and existing technology. Check which ones are real.',
      'Read the list back and get a yes before you draw.',
    ],
    terms: [
      ['Functional requirement', 'Something the system does, such as sending money.'],
      ['Quality attribute', 'How well it does it: speed, uptime, scale. Also called a non-functional requirement.'],
      ['Constraint', 'A decision already made that you must work within.'],
      ['Use case', 'One goal an actor wants to reach.'],
      ['Sequence diagram', 'Messages between actors and systems, in time order.'],
    ],
    example: {
      title: 'Smallest example', lang: 'text',
      code: `Prompt:      "Design a money transfer app"
Does:        send money, show history
How well:    p99 < 500 ms, 99.99% available, no double transfers
Fixed:       EU data only, must use the existing ledger`,
    },
    readMore: [
      { title: 'AWS Well-Architected Framework', url: 'https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html', note: 'Questions to ask about any workload' },
      { title: 'Service level objectives', url: 'https://sre.google/sre-book/service-level-objectives/', note: 'Google SRE book: choosing measurable targets' },
    ],
  },
  sayIt: 'Before I draw anything I want to agree on three things. First, the features: who uses this, what are the two or three things they must be able to do, and what can we leave out? Second, how well it must work: I will suggest numbers for latency, uptime and peak load, and I want to know which one matters most if they conflict. Third, what is already fixed, such as regulation or systems we must integrate with. I will write these down, and at the end I will check the design against the list.',
  demoTitle: 'From one sentence to a clear target',
  demoIntro: 'Step through what happens with and without a few good questions.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Requirement gathering scenarios'),
  code: [
    {
      label: 'Vague to testable', lang: 'text',
      note: 'If you cannot measure it, you cannot design for it.',
      bad: { title: 'Vague', code: `The system should be fast.
It should handle a lot of users.
It should never go down.` },
      good: { title: 'Testable', code: `p99 of "send money" < 500 ms, measured at the gateway
200 transfers/s at peak, growing 2x per year
99.99% of requests succeed over 30 days` },
    },
    {
      label: 'Use case to API', lang: 'text',
      note: 'Write the steps first. The endpoints fall out of them.',
      code: `Sender -> App:    choose receiver, amount
App    -> System: POST /transfers          (Idempotency-Key)
System -> App:    201 Created, status PENDING
System -> Ledger: debit and credit
System -> Receiver: "you received 50 EUR"
App    -> System: GET /transfers/{id}      status COMPLETED`,
    },
    {
      label: 'Quick load estimate', lang: 'text',
      code: `2,000,000 transfers per day
/ 86,400 seconds   = about 23 per second on average
x 8 for the peak   = about 200 per second
x 1 KB per record  = 2 GB per day, about 730 GB per year`,
    },
  ],
  misconceptions: [
    { wrong: 'Asking questions makes you look unsure.', right: 'Interviewers leave gaps to see whether you ask. Building the wrong thing looks far worse.' },
    { wrong: 'One latency number covers the whole system.', right: 'Targets belong to a feature. A transfer and a history page can have very different ones.' },
    { wrong: 'All quality targets can be maximised together.', right: 'They pull against each other. Stronger consistency usually costs latency or availability.' },
    { wrong: 'Every constraint is a rule.', right: 'Some are habits. Ask, because removing one can make the design much simpler.' },
  ],
  followUps: [
    { q: 'How long should this take in a 45 minute interview?', a: 'About five minutes. Agree on two or three features and the top quality targets, then move on. You can ask more as you go.' },
    { q: 'What if the interviewer says "you decide"?', a: 'State an assumption with a number, say why, and write it down. For example: "I will assume 200 transfers per second at peak."' },
    { q: 'Which requirements shape the architecture most?', a: 'Quality attributes. Many designs can do the features. The load, latency and uptime targets decide between them.' },
    { q: 'What if two requirements conflict?', a: 'Name the conflict and ask which one wins. If the interviewer has no view, pick the one that protects users or money, and say so.' },
  ],
  quiz: [
    {
      q: 'Which of these is a quality attribute, not a feature?',
      options: ['A user can cancel a transfer', 'Support staff can search transfers', '99% of transfers confirm within 500 ms', 'The receiver gets a push notification'],
      answer: 2, explain: 'It says how well the system works. The others say what it does.',
    },
    {
      q: 'The interviewer says "it must be highly available". What is the best reply?',
      options: ['Agree and add a load balancer', 'Suggest a number, such as 99.99% of requests over 30 days, and ask if that fits', 'Say that no system is ever fully available', 'Move on, because this is an operations topic'],
      answer: 1, explain: 'A number makes it testable, and it decides how much redundancy is worth paying for.',
    },
    {
      q: 'Customer data must stay inside the EU by law. What is this?',
      options: ['A constraint', 'A functional requirement', 'A use case', 'A latency target'],
      answer: 0, explain: 'The decision is already made and you have to design within it.',
    },
    {
      q: 'You expect 8.64 million requests per day. What is the average rate?',
      options: ['About 10 per second', 'About 1,000 per second', 'About 8,640 per second', 'About 100 per second'],
      answer: 3, explain: '8,640,000 / 86,400 seconds = 100. Then multiply by a peak factor.',
    },
    {
      q: 'What does a sequence diagram of the main use case give you?',
      options: ['The database indexes', 'The number of servers', 'The list of API calls and their order', 'The SLA'],
      answer: 2, explain: 'Each message from the user to the system usually becomes an API operation.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
