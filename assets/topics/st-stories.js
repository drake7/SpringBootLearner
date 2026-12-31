// Staff skills: stories about influence, conflict and incidents.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const NOTES = { id: 'notes', lane: 'side', label: 'Interviewer\'s notes', sub: 'what they can quote' };

const SCENARIOS = [
  {
    id: 'shape', label: 'A story that works',
    intro: '"Tell me about a time you influenced a team that did not report to you."',
    nodes: [
      { id: 'situation', label: 'situation', sub: '2 sentences' },
      { id: 'choice', label: 'the hard choice', sub: 'why it was not easy' },
      { id: 'action', label: 'what I did', sub: 'most of the time' },
      { id: 'result', label: 'result + lesson', sub: 'a number' },
      NOTES,
    ],
    steps: [
      { node: 'situation', text: '"Checkout and wallet blamed each other for duplicate payments, about 300 a month."' },
      { node: 'choice', text: '"I could fix our side, or spend a month getting both to share one solution."' },
      { node: 'action', text: '"I put both teams\' logs on one page. Then the argument was about data, not blame."' },
      { node: 'result', text: '"Four a month after one quarter. Next time I would invite the mobile team on day one."' },
      { node: 'notes', text: '"Works across teams, uses data, honest about mistakes."', kind: 'ok' },
    ],
    outcome: { text: 'Clear in about two minutes', ok: true, facts: [['Say', '"I" for your part, "we" for the team'], ['Stop', 'and let them ask']] },
  },
  {
    id: 'vague', label: 'A story that does not',
    intro: 'The same project, told differently.',
    nodes: [
      { id: 'history', label: 'five minutes of history' },
      { id: 'we', label: '"we did..."', sub: 'who is we?' },
      { id: 'tech', label: 'details of Kafka' },
      { id: 'end', label: '"and it went well"' },
      NOTES,
    ],
    steps: [
      { node: 'history', text: 'The interviewer still does not know the problem.' },
      { node: 'we', text: 'It is not clear what the candidate did.', kind: 'warn' },
      { node: 'tech', text: 'Interesting, but the question was about influence.' },
      { node: 'end', text: 'No number and no lesson.' },
      { node: 'notes', text: '"Could not find their own part. No result."', kind: 'bad' },
    ],
    outcome: { text: 'Good work, no evidence', ok: false, facts: [['Fix', 'start with the problem'], ['Fix', 'end with a number']] },
  },
  {
    id: 'incident', label: 'An incident you led',
    intro: '"Tell me about your worst outage."',
    nodes: [
      { id: 'impact', label: 'impact first', sub: 'customers, money' },
      { id: 'lead', label: 'how you led', sub: 'roles, updates' },
      { id: 'stop', label: 'stop the damage', sub: 'before the cause' },
      { id: 'learn', label: 'what changed after' },
      NOTES,
    ],
    steps: [
      { node: 'impact', text: '"312 customers were charged twice in 40 minutes."' },
      { node: 'lead', text: '"I gave one person the logs and one the provider, and wrote to support every 15 minutes."' },
      { node: 'stop', text: '"We turned off retries first. We found the cause an hour later."' },
      { node: 'learn', text: '"All refunds were done the same day. Now a check finds duplicates within five minutes."' },
      { node: 'notes', text: '"Calm, customers first, fixed the system and did not blame a person."', kind: 'ok' },
    ],
    outcome: { text: 'Leadership under pressure', ok: true, facts: [['Order', 'impact, stop, cause, change'], ['Include', 'your own mistake']] },
  },
  {
    id: 'follow', label: 'The second question',
    intro: 'After the story, interviewers go deeper. This is where the level is decided.',
    nodes: [
      { id: 'why', label: '"why that way?"' },
      { id: 'other', label: '"what did the other side think?"' },
      { id: 'again', label: '"what would you change?"' },
      { id: 'after', label: '"is it still in use?"' },
      NOTES,
    ],
    steps: [
      { node: 'why', text: 'Have the option you did not choose ready, and the reason.' },
      { node: 'other', text: 'Explain their view fairly. They should agree with your version.' },
      { node: 'again', text: 'Name something real. "Nothing" sounds as if you did not learn.' },
      { node: 'after', text: 'A result that lasted without you is the strongest sign.' },
      { node: 'notes', text: '"Knows the details, was really there, thinks about others."', kind: 'ok' },
    ],
    outcome: { text: 'Depth proves the story is yours', ok: true, facts: [['Prepare', 'three questions per story'], ['Only tell', 'what you really did']] },
  },
];

export const lesson = {
  prefix: 'ststory',
  description: 'Behavioural interviews for staff engineers: how to build true stories about influence, conflict, incidents and failure, with follow-up questions.',
  versions: ['Staff skills'],
  codeTitle: 'Templates',
  related: ['st-role', 'inc-duplicate-payments', 'inc-pool-exhausted', 'st-migration'],
  basics: {
    what: [
      'Behavioural questions ask for real examples from your past, because they show how you work with people.',
      'For a staff role they carry a lot of weight. Prepare six true stories, and you can answer most questions with them.',
    ],
    how: [
      'List six projects or moments: influence, conflict, incident, failure, unclear problem, helping someone grow.',
      'Write each as situation, hard choice, action, result, lesson.',
      'Add one number and one honest mistake to each.',
      'Say it aloud in two minutes. Cut the history.',
      'Prepare three follow-up questions per story.',
    ],
    terms: [
      ['STAR', 'Situation, task, action, result: a common order for answers. Amazon recommends it.'],
      ['Influence', 'People changed what they do, and you were not their manager.'],
      ['Conflict', 'Two good people wanted different things. Not a fight.'],
      ['Blameless review', 'Looking for what in the system allowed the mistake, not who made it.'],
      ['Leadership principles', 'Amazon\'s list of values. Its interviewers are each given some to check.'],
    ],
    example: {
      title: 'One story on one card', lang: 'text',
      code: `Title       Duplicate payments
Fits        influence, conflict, data, customer first
Situation   2 teams blamed each other, 300 duplicates a month
Choice      Fix our side only, or get both to share one key
Action      One page with both logs. Proposal. Built the library
Result      4 a month after one quarter. Still in use
Mistake     Forgot the mobile team, lost two weeks
They ask    Why not at the provider? What did wallet want?`,
    },
    readMore: [
      { title: 'Amazon SDE III interview prep', url: 'https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/software-development-engineer-iii', note: 'official: five interviews, two or three behavioural questions in each' },
      { title: 'Shopify technical interviews', url: 'https://shopify.engineering/nail-your-technical-shopify-interview', note: 'official, July 2022: the Life Story and the technical deep dive' },
      { title: 'Blameless postmortems', url: 'https://sre.google/sre-book/postmortem-culture/', note: 'Google SRE book' },
    ],
  },
  sayIt: 'Two teams were blaming each other for about 300 duplicate payments a month. I could have fixed only our side, but the problem would have stayed. So I put the logs of both teams on one page, and it became clear that each retry created a new key. I wrote a two-page proposal for one shared key, asked each team what would make it hard for them, and changed the plan for wallet, because they could not release before a freeze. My team built the library, and I paired with one engineer from each team for the first use. After a quarter we were down to four a month, and it is still in use. I forgot the mobile team at the start, which cost two weeks. Now I list everyone who touches the flow first.',
  demoTitle: 'What the interviewer hears',
  demoIntro: 'A good story, a weak one, an incident and the questions that follow.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Story scenarios'),
  code: [
    {
      label: 'Six stories',
      lang: 'text',
      code: `1. Influence     A team that did not report to you changed its way of working
2. Conflict      You disagreed with someone good. How did it end?
3. Incident      You led while things were broken
4. Failure       Your decision was wrong. What did it cost?
5. Unclear goal  Nobody knew what to build. How did you find out?
6. Growth        Someone does bigger work now because of you

For fintech, make sure that at least two are about money,
risk, audit or a regulator.`,
    },
    {
      label: 'Conflict',
      lang: 'text',
      bad: { title: 'Sounds like blame', code: `"The architect was wrong, but nobody listened to me.
In the end they saw that I was right."` },
      good: { title: 'Sounds like staff', code: `"The architect wanted one shared database, because
audit is easier. I wanted separate ones, because
releases were blocking each other.
We listed what each of us was afraid of. We chose
separate databases with one audit feed.
They were right about one thing: reports became harder.
We fixed that in the next quarter."` },
    },
  ],
  misconceptions: [
    { wrong: 'I can make it up as I go.', right: 'Under stress you will tell the history and forget the result. Practise aloud.' },
    { wrong: 'Never show weakness.', right: 'An honest mistake with a lesson builds trust. Perfect stories sound invented.' },
    { wrong: 'Always say "we", to be modest.', right: 'Say "we" for the team\'s result and "I" for your part. They are hiring you.' },
    { wrong: 'A bigger project makes a better story.', right: 'Choose the one with a hard choice and people who disagreed.' },
  ],
  followUps: [
    { q: 'Tell me about a time you failed.', a: 'Choose a real decision with a real cost. Use most of the time for how you noticed it, what you told people, and what you changed.' },
    { q: 'How do you help others grow?', a: 'Give one person as the example: what they could not do before, what you handed over, and what they lead now.' },
    { q: 'Tell me about a time you said no.', a: 'Show that you understood the need, offered another way, and stayed on good terms.' },
    { q: 'What if I cannot share details from my company?', a: 'Change names and round the numbers, and say that you did so. Never share secrets. How you handle this is also a signal, above all in finance.' },
  ],
  quiz: [
    { q: 'Which part of a two-minute story should be the longest?', options: ['The company\'s history', 'The technology', 'What you did, and why', 'The thank you at the end'], answer: 2, explain: 'They want to know how you work. Two sentences of background are enough.' },
    { q: 'Asked about a conflict, you should...', options: ['Explain the other person\'s view fairly', 'Say that you never have conflicts', 'Prove that you were right', 'Choose a story about a rude person'], answer: 0, explain: 'If the other person would agree with your version, you show maturity.' },
    { q: 'In an incident story, what comes first?', options: ['The root cause', 'The stack trace', 'Who made the mistake', 'The impact on customers'], answer: 3, explain: 'It shows your priorities and tells the listener why it matters.' },
    { q: 'Which result is strongest for a staff role?', options: ['"The code was very clean"', '"Three teams still use it, and incidents fell by half"', '"My manager was happy"', '"We finished on time"'], answer: 1, explain: 'It is a number, it goes beyond your team, and it lasted.' },
    { q: 'You have no story for a question. What do you do?', options: ['Invent one', 'Change the subject', 'Say so, and offer the closest real one', 'Speak in general about what you would do, as if it had happened'], answer: 2, explain: 'Honesty is safe. Invented stories break at the second question.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
