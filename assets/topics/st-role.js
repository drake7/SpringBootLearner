// Staff skills: what the level means and how the interview rounds test it.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SIGNAL = { id: 'signal', lane: 'side', label: 'What they write down', sub: 'evidence of level' };

const SCENARIOS = [
  {
    id: 'loop', label: 'A typical product company',
    intro: 'Rounds differ by company. This is a common shape for a staff role.',
    nodes: [
      { id: 'screen', label: 'recruiter call', sub: 'level and pay' },
      { id: 'code', label: 'coding', sub: '1 or 2 rounds' },
      { id: 'design', label: 'system design', sub: '1 or 2 rounds' },
      { id: 'lead', label: 'past project + leadership', sub: 'often decides the level' },
      SIGNAL,
    ],
    steps: [
      { node: 'screen', text: 'Ask which level the role is, what the rounds are, and whether AI tools are allowed.' },
      { node: 'code', text: 'You must still pass. Clean, tested code and clear thinking count more than tricks.' },
      { node: 'design', text: 'You lead the conversation: you ask, set the scope and name the trade-offs.' },
      { node: 'lead', text: 'One project in depth: why it mattered, what you decided, and what others did because of you.' },
      { node: 'signal', text: 'Strong coding with a thin project story often leads to an offer one level lower.', kind: 'ok' },
    ],
    outcome: { text: 'Level decided by design and leadership', ok: true, facts: [['Coding', 'needed, not enough'], ['Level', 'comes from scope']] },
  },
  {
    id: 'bank', label: 'A large bank',
    intro: 'Candidates for senior developer roles at Canadian banks often report panels and fewer coding puzzles.',
    nodes: [
      { id: 'screen', label: 'HR or manager call' },
      { id: 'panel', label: 'technical panel', sub: 'two or more people' },
      { id: 'real', label: 'real situations', sub: 'production, stakeholders' },
      { id: 'director', label: 'director', sub: 'fit and leadership' },
      SIGNAL,
    ],
    steps: [
      { node: 'screen', text: 'Titles differ. "Lead", "Principal" and "VP" can all mean staff-level work, so ask about scope.' },
      { node: 'panel', text: 'Expect Java, Spring, SQL and questions about systems on your resume.' },
      { node: 'real', text: 'How did you handle an outage? How do you work with risk and audit teams?' },
      { node: 'director', text: 'Short answers, business results and calm judgment.' },
      { node: 'signal', text: 'They look for someone who can deliver inside rules, not around them.', kind: 'ok' },
    ],
    outcome: { text: 'Experience and judgment lead', ok: true, facts: [['Prepare', 'production stories'], ['Source', 'candidate reports, so ask the recruiter']] },
  },
  {
    id: 'down', label: 'Offered one level lower',
    intro: 'A strong engineer gets good feedback, but the offer is for a senior role.',
    nodes: [
      { id: 'story', label: '"I built the service"' },
      { id: 'ask', label: 'who else changed?', sub: 'no clear answer' },
      { id: 'scope', label: 'one team, one service' },
      { id: 'offer', label: 'senior offer' },
      SIGNAL,
    ],
    steps: [
      { node: 'story', text: 'The story shows good work by one person.' },
      { node: 'ask', text: 'The interviewer asks how other teams were affected.' , kind: 'warn' },
      { node: 'signal', text: 'The notes say: "Excellent engineer. No evidence of influence beyond the team."', kind: 'bad' },
      { node: 'scope', text: 'The work did affect three teams, but the candidate never said so.' },
      { node: 'offer', text: 'The level follows the evidence, not the talent.' },
    ],
    outcome: { text: 'Right skills, missing evidence', ok: false, facts: [['Say', 'who changed what because of you'], ['Bring', 'numbers']] },
  },
  {
    id: 'ai', label: 'AI in the interview',
    intro: 'The rules now differ so much that you must ask each company.',
    nodes: [
      { id: 'forbid', label: 'not allowed', sub: 'Scotiabank' },
      { id: 'depends', label: 'depends on the round', sub: 'Instacart' },
      { id: 'must', label: 'required in one round', sub: 'DoorDash' },
      { id: 'ask', label: 'ask in writing' },
      SIGNAL,
    ],
    steps: [
      { node: 'forbid', text: 'Scotiabank\'s application page says the use of AI is prohibited during recruitment.' },
      { node: 'depends', text: 'Instacart says the interviewer will tell you, and has an AI helper built into its coding tool.' },
      { node: 'must', text: 'DoorDash wrote in March 2026 that its coding round is now a working session where you must use AI tools.' },
      { node: 'ask', text: 'Ask the recruiter for the rule of each round.' },
      { node: 'signal', text: 'With AI, they watch how you check its work. Without it, they watch how you think.', kind: 'ok' },
    ],
    outcome: { text: 'Practise both ways', ok: true, facts: [['Checked', 'December 2026'], ['Never', 'use it secretly']] },
  },
];

export const lesson = {
  prefix: 'strole',
  description: 'What staff engineer means, the four common types, and how interview rounds in Canada test for the level.',
  versions: ['Staff skills', 'Checked December 2026'],
  codeTitle: 'Templates',
  related: [{ href: '/canada', title: 'Company guide: 50 Canadian employers' }, 'st-design-doc', 'st-stories', 'ai-lead', 'sd-requirements'],
  basics: {
    what: [
      'A senior engineer makes a team successful. A staff engineer makes several teams successful, usually without being anyone\'s manager.',
      'In interviews, coding and design get you through the door. Your level is decided by scope: how big and unclear the problems were, and how many people your decisions changed.',
    ],
    how: [
      'Know which type of staff engineer the company needs. The job post usually shows it.',
      'Prepare one large project in depth, with numbers, mistakes and people.',
      'In system design, lead. Do not wait for the next question.',
      'Practise coding enough that it cannot stop you.',
      'Ask about level, rounds and AI rules in the first call.',
    ],
    terms: [
      ['Tech lead', 'Guides one team or a group of teams. The most common type.'],
      ['Architect', 'Owns the direction of one critical area, such as payments or storage.'],
      ['Solver', 'Goes from one hard problem to the next.'],
      ['Right hand', 'Extends the reach of a senior leader. Found in large companies.'],
      ['Scope', 'The size of the problem and the number of teams it touches.'],
      ['Down-leveling', 'An offer one level below the one you applied for.'],
    ],
    example: {
      title: 'Same work, two levels', lang: 'text',
      code: `Senior: "I built an idempotency service for payments."

Staff:  "Four teams had duplicate payments, about 300 a month.
         I showed them it was one problem, wrote the proposal,
         and got them to agree on one key format.
         My team built the library, theirs adopted it in a quarter.
         Duplicates fell to 4 a month. I would involve the
         mobile team earlier next time."`,
    },
    readMore: [
      { title: 'Staff archetypes', url: 'https://staffeng.com/guides/staff-archetypes/', note: 'Will Larson: the four types' },
      { title: 'DoorDash on AI in interviews', url: 'https://careersatdoordash.com/?p=15763', note: 'company blog, March 2026' },
      { title: 'Scotiabank: how to apply', url: 'https://www.scotiabank.com/careers/en/careers/how-to-apply.html', note: 'official steps and AI rule' },
      { title: 'Instacart: AI guidelines for candidates', url: 'https://www.instacart.careers/ai-usage-guide', note: 'official' },
    ],
  },
  sayIt: 'For me, staff means making several teams better, not only writing the hardest code. I work mostly as a tech lead and architect for payment systems: I find a problem that crosses teams, write down the options, get agreement, and stay with it until it works in production. A good example is a problem that four teams each saw as their own small bug. I connected the dots, proposed one shared solution, built the first version with my team, and helped the others adopt it. I still write code, mainly where the risk is highest. I measure myself by what other teams can do afterwards without me.',
  demoTitle: 'What each round is for',
  demoIntro: 'Two kinds of interview loops, a lost level, and today\'s AI rules.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Staff interview scenarios'),
  code: [
    {
      label: 'First call',
      lang: 'text',
      code: `Questions for the recruiter
1. Which level is this role, and what is the level above and below?
2. What are the rounds, and what does each one look for?
3. Is there a coding round? In which language and tool?
4. Are AI tools allowed? Is that different per round?
5. How many teams does this person influence?
6. What should be different one year after they start?
7. What is the pay range? (In Ontario, most public job posts must show it.)`,
    },
    {
      label: '8-week plan',
      lang: 'text',
      code: `Week 1    Choose 10 companies in three groups: practice, good, dream
Week 1-2  Ledger, payment flows, Canadian rails (this course)
Week 2-6  Three coding problems a week, 45 minutes each
Week 3-5  Two system designs a week, spoken out loud, one from fintech
Week 4    Write your main project story. Tell it to a friend
Week 5    Write six short stories (see "Stories that show leadership")
Week 6    Two mock interviews. Start with the practice companies
Week 7-8  Good and dream companies, close together, so offers overlap`,
    },
  ],
  misconceptions: [
    { wrong: 'Staff is senior with more years.', right: 'It is a different job. The unit of work is several teams, not one service.' },
    { wrong: 'Staff engineers do not code in interviews.', right: 'Most product companies still have at least one coding round for staff.' },
    { wrong: 'The title tells you the level.', right: 'A bank\'s "VP" or "Lead" may match another company\'s "Staff". Compare scope and pay.' },
    { wrong: 'If I do well, they will notice my scope.', right: 'Interviewers write down what you say. Say who changed what because of you.' },
  ],
  followUps: [
    { q: 'Why do you want a staff role?', a: 'Talk about the problems you want to work on, such as making payments reliable across teams, not about the title or being "ready".' },
    { q: 'How do you spend your week?', a: 'Give a real split, for example a third design and review, a third building, a third helping other teams and planning. Then say what you stopped doing to make room.' },
    { q: 'I never had the title. Can I apply?', a: 'Yes. Show work of that size: a problem across teams, a written decision, and a result that lasted.' },
    { q: 'What if they offer a lower level?', a: 'Ask which evidence was missing. Sometimes one more conversation can add it. If not, compare the pay and the time to promotion, and decide calmly.' },
  ],
  quiz: [
    { q: 'Which sentence shows staff-level scope best?', options: ['I rewrote the payment service in Java 25', 'Three teams adopted the retry standard I proposed, and incidents fell by half', 'I closed the most tickets in my team', 'I know Kafka very well'], answer: 1, explain: 'It shows influence beyond the team and a result.' },
    { q: 'A job post says: "own the direction of our ledger across all products". Which type is it?', options: ['Solver', 'Right hand', 'Architect', 'Junior tech lead'], answer: 2, explain: 'An architect owns the direction of one critical area.' },
    { q: 'What should you ask about AI tools before a coding round?', options: ['Whether they are allowed in this round', 'Nothing, just use them quietly', 'Nothing, they are always forbidden', 'Which one the interviewer likes'], answer: 0, explain: 'In December 2026, some companies forbid them, some allow them in certain rounds, and at least one requires them.' },
    { q: 'In a system design round, the interviewer is silent. What does a staff candidate do?', options: ['Wait for the next question', 'Draw more boxes', 'Ask for the solution', 'Lead: state assumptions, choose, and name the trade-offs'], answer: 3, explain: 'Leading an unclear conversation is part of what they test.' },
    { q: 'You are offered a senior role instead of staff. What is the best first step?', options: ['Decline at once', 'Ask which evidence was missing', 'Accept at once', 'Complain about the interviewer'], answer: 1, explain: 'The answer helps you now, and in your next interview too.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
