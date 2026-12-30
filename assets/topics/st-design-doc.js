// Staff skills: writing a design doc and defending the trade-offs.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DOC = { id: 'doc', lane: 'side', label: 'The document', sub: 'one source of truth' };

const SCENARIOS = [
  {
    id: 'good', label: 'A decision in two weeks',
    intro: 'Payments fail when the only card provider is down. Should we add a second one?',
    nodes: [
      { id: 'problem', label: 'one-page problem', sub: 'with numbers' },
      { id: 'talk', label: 'talk to 5 people', sub: 'before writing more' },
      { id: 'options', label: 'three options', sub: 'one is "do nothing"' },
      { id: 'decide', label: 'review and decide', sub: 'named decider' },
      DOC,
    ],
    steps: [
      { node: 'problem', text: 'Provider outages cost $90,000 in lost sales last year. Everyone agrees on the problem first.' },
      { node: 'talk', text: 'Finance, risk and support each add something the engineers did not know.' },
      { node: 'options', text: 'Do nothing, add a second provider for new payments, or use a routing service.' },
      { node: 'doc', text: 'Each option has its cost, its risk and what we give up.', kind: 'tx' },
      { node: 'decide', text: 'The meeting takes 40 minutes, because the hard talks happened before.', kind: 'ok' },
    ],
    outcome: { text: 'Decided, with the reasons written down', ok: true, facts: [['Length', 'about 4 pages'], ['Meeting', 'confirms, does not discover']] },
  },
  {
    id: 'surprise', label: 'The surprise in the meeting',
    intro: 'The same idea, but the author writes 20 pages alone and presents them to 15 people.',
    nodes: [
      { id: 'alone', label: 'three weeks alone' },
      { id: 'meeting', label: '15 people', sub: 'see it first time' },
      { id: 'risk', label: 'risk says no', sub: 'a contract rule' },
      { id: 'restart', label: 'start again' },
      DOC,
    ],
    steps: [
      { node: 'alone', text: 'The document is complete, with class diagrams.' },
      { node: 'doc', text: 'It explains how, but not why, and shows only one option.', kind: 'warn' },
      { node: 'meeting', text: 'People react to details, because they had no time to think.' },
      { node: 'risk', text: 'A contract with the current provider forbids part of the plan.', kind: 'bad' },
      { node: 'restart', text: 'One 20-minute talk in week one would have found this.' },
    ],
    outcome: { text: 'Three weeks lost', ok: false, facts: [['Missed', 'the people with a veto'], ['Fix', 'talk first, write second']] },
  },
  {
    id: 'pushback', label: 'Someone disagrees',
    intro: 'A respected engineer says: "We should build our own routing service."',
    nodes: [
      { id: 'hear', label: 'repeat their point', sub: 'until they say yes' },
      { id: 'what', label: 'what must be true?', sub: 'for them to be right' },
      { id: 'check', label: 'check with numbers', sub: '2 days' },
      { id: 'close', label: 'decide and note it' },
      DOC,
    ],
    steps: [
      { node: 'hear', text: 'Their worry is being locked in to one supplier. That is a fair point.' },
      { node: 'what', text: 'Building it pays off above about 2 million payments a month.' },
      { node: 'check', text: 'We are at 300,000 and growing 20% a year.' },
      { node: 'doc', text: 'The option goes into the document with the number that would change our mind.', kind: 'tx' },
      { node: 'close', text: 'They still prefer their idea, but they support the decision.', kind: 'ok' },
    ],
    outcome: { text: 'Disagreement became a condition', ok: true, facts: [['Look again', 'at 2 million payments a month'], ['Kept', 'the relationship']] },
  },
  {
    id: 'interview', label: 'In the interview',
    intro: 'The interviewer attacks your design: "Why not simply use one database?"',
    nodes: [
      { id: 'pause', label: 'do not defend yet' },
      { id: 'agree', label: 'say when they are right' },
      { id: 'trade', label: 'say what it costs' },
      { id: 'choose', label: 'choose, and say what would change it' },
      DOC,
    ],
    steps: [
      { node: 'pause', text: 'It is usually a test of how you think, not an attack.' },
      { node: 'agree', text: '"One database is simpler, and for the first year I would do that."' },
      { node: 'trade', text: '"It stops working when the ledger and reports fight for the same resources."' },
      { node: 'doc', text: 'You say aloud what you would write in a design document.', kind: 'tx' },
      { node: 'choose', text: '"So I start with one, and split the reports off at this load."', kind: 'ok' },
    ],
    outcome: { text: 'Calm, clear, open to change', ok: true, facts: [['Avoid', '"best practice" as a reason'], ['Use', 'numbers and conditions']] },
  },
];

export const lesson = {
  prefix: 'stdoc',
  description: 'How staff engineers write design docs, find objections early, compare options and defend trade-offs in interviews.',
  versions: ['Staff skills'],
  codeTitle: 'Templates',
  related: ['sd-requirements', 'st-migration', 'ft-reliability'],
  basics: {
    what: [
      'A design doc is a short text that helps people make a good decision and remember why they made it.',
      'For a staff engineer it is the main tool for influence. In interviews, the same skill appears as "tell me about a technical decision" and in every system design round.',
    ],
    how: [
      'Start with the problem and a number. If people do not agree on the problem, no solution will help.',
      'Talk to the people who can say no before you write the details.',
      'Compare at least three options. Doing nothing is one of them.',
      'Say what you give up with your choice, and what would change your mind.',
      'Name the decider and the date. Then write the decision down.',
    ],
    terms: [
      ['Non-goal', 'Something you leave out on purpose.'],
      ['Trade-off', 'What you give up to get something else.'],
      ['One-way door', 'A decision that is hard to undo. Take more time for these.'],
      ['ADR', 'Architecture decision record: one page for one decision.'],
      ['RFC', 'Request for comments: a proposal open for feedback.'],
      ['Decider', 'The one person who makes the call if people do not agree.'],
    ],
    example: {
      title: 'A good first paragraph', lang: 'text',
      code: `Card payments stop when our provider is down. This happened
4 times in the last 12 months, for 5.5 hours in total, and cost
about $90,000 in sales. This document proposes a second provider
for new payments only. It costs about 2 engineers for one quarter.
We need a decision from Priya by March 14, because the contract
renews on April 1.`,
    },
    readMore: [
      { title: 'Architecture decision records', url: 'https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record', note: 'Microsoft: what to write and why' },
      { title: 'Staff engineer guides', url: 'https://staffeng.com/guides/staff-archetypes/', note: 'Will Larson: how staff roles work' },
    ],
  },
  sayIt: 'I start with the problem in one page, with a number that shows why it matters. Before I write a solution, I talk to the people who could say no, such as risk, finance and the teams who will run it. Then I compare at least three options, including doing nothing, and I say what each one costs and what we give up. I name one decider and a date. When someone disagrees, I repeat their point until they feel understood, and I ask what must be true for them to be right. Often that becomes a condition in the document: if we reach this load, we look at it again. The decision and the reasons stay written down, so nobody repeats the discussion a year later.',
  demoTitle: 'How decisions get made, or not',
  demoIntro: 'A good process, a bad one, a disagreement and an interview question.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Design doc scenarios'),
  code: [
    {
      label: 'Design doc',
      lang: 'text',
      code: `Title, author, decider, date needed, status

1. Problem        What hurts, for whom, how much (a number)
2. Goals          How we will know that it worked
3. Non-goals      What we leave out on purpose
4. Options        A: do nothing   B: ...   C: ...
                  For each: cost, risk, time, what we give up
5. Proposal       Our choice, and what would change our mind
6. Money and risk Can it lose, double or delay money? Who checks?
7. Rollout        Steps, how to stop, how to go back
8. Open questions With an owner for each`,
    },
    {
      label: 'Defending a choice',
      note: 'These sentences also work in a system design round.',
      bad: { title: 'Sounds unsure or closed', code: `"Kafka is best practice."
"Everybody uses microservices."
"It scales."
"That would never happen."` },
      good: { title: 'Sounds like staff', code: `"I choose Kafka because three teams need the
 same events. With one consumer, a table is enough."
"This costs us an extra system to run."
"I would change my mind if we stay below 50 a second."
"That can happen. It would cost us X, and we would
 notice it by Y."` },
      lang: 'text',
    },
  ],
  misconceptions: [
    { wrong: 'A longer document is more convincing.', right: 'People read the first page. Put the problem, the choice and the cost there.' },
    { wrong: 'The meeting is where people agree.', right: 'The talks before the meeting do that. The meeting confirms it.' },
    { wrong: 'Showing other options makes me look unsure.', right: 'It shows that you looked. One option only raises the question of what you hide.' },
    { wrong: 'A trade-off means both options are fine.', right: 'It means you know the price of your choice and accept it.' },
  ],
  followUps: [
    { q: 'Tell me about a decision you got wrong.', a: 'Choose a real one. Say what you knew then, how you noticed, what you did, and what you do differently now. Do not blame others.' },
    { q: 'What if two teams cannot agree?', a: 'Write both views in one page, agree on what would decide it, get that data, and bring it to the named decider with your recommendation.' },
    { q: 'When do you not write a design doc?', a: 'When the change is small and easy to undo. A short note in the pull request is enough.' },
    { q: 'How do you convince a non-technical leader?', a: 'Talk about money, risk and time. "We lose $90,000 a year in outages" is better than "we have a single point of failure".' },
  ],
  review: [
    {
      title: 'The proposal nobody answers',
      brief: 'You shared a design document two weeks ago with 40 people. There are three comments about spelling, and no decision.',
      evidence: [
        { label: 'First lines', lang: 'text', code: `Migration to Event-Driven Architecture (v7)
1. Introduction to events
   Events are facts about something that happened...
(22 pages)` },
        { label: 'Message', lang: 'text', code: `"Hi all, please have a look at the doc when you have time. Thoughts welcome!"` },
      ],
      diagnosis: {
        prompt: 'Why is there no decision?',
        options: [
          { text: 'It does not say which problem it solves or who must decide what by when, so everyone thinks someone else will answer.', points: 50, why: 'Right. No problem, no decider, no date.' },
          { text: 'People do not like events.', points: 5, why: 'Nobody has said so.' },
          { text: 'It needs more technical detail.', points: 0, why: '22 pages is already too much for the first step.' },
          { text: 'Colleagues are too busy.', points: 15, why: 'True for everyone, which is why the ask must be clear and small.' },
        ],
      },
      fix: {
        prompt: 'What do you do?',
        options: [
          { text: 'Write one page with the problem, a number and three options, talk to the few people who can say no, and ask one named person to decide by a date.', points: 50, why: 'Best. A small, clear ask to the right people.' },
          { text: 'Invite all 40 people to a two-hour meeting.', points: 5, why: 'Expensive, and still without a decider.' },
          { text: 'Take silence as agreement and start.', points: 10, why: 'The objections will come later, when they cost more.' },
          { text: 'Send a reminder every week.', points: 10, why: 'The question is still unclear.' },
        ],
      },
      explain: 'Ask one person for one decision by one date.',
    },
    {
      title: 'Build or buy',
      brief: 'You must recommend how to add identity checks. Your team wants to build it. A supplier offers it as a service.',
      evidence: [
        { label: 'Facts', lang: 'text', code: `build : 3 engineers, about 9 months, then 1 to maintain
buy   : $0.90 per check, live in 6 weeks
volume: 4,000 checks a month, maybe 10,000 next year
one engineer costs about $200,000 a year` },
        { label: 'Team chat', lang: 'text', code: `"Building it would be much more fun, and we would own it."` },
      ],
      diagnosis: {
        prompt: 'What do the numbers say?',
        options: [
          { text: 'Buying costs about $43,000 a year now and $108,000 at 10,000 checks. Building costs about $450,000 first and $200,000 a year after.', points: 50, why: 'Right. 4,000 x 12 x 0.90 = 43,200, and 3 engineers for 9 months is 450,000.' },
          { text: 'Building is cheaper after one year.', points: 0, why: 'The yearly upkeep alone costs more than buying.' },
          { text: 'They cost about the same.', points: 5, why: 'The difference is large.' },
          { text: 'Nobody can say without more data.', points: 10, why: 'There is enough here for a first answer.' },
        ],
      },
      fix: {
        prompt: 'What do you recommend?',
        options: [
          { text: 'Buy, behind our own small interface, store our own copy of each result, and write down the volume at which we look again.', points: 50, why: 'Best. Fast now, and we can still leave later.' },
          { text: 'Build, because the team is motivated.', points: 5, why: 'Motivation matters, but this is not where the company wins.' },
          { text: 'Buy, and call the supplier directly from every service.', points: 20, why: 'The right choice, but leaving will be painful.' },
          { text: 'Wait until the volume is clear.', points: 5, why: 'Customers cannot open accounts in the meantime.' },
        ],
      },
      explain: 'Do the small calculation, choose, keep a way out, and say what would change your mind.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
