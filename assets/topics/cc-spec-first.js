// Building with an AI agent: discover the rules with examples and write a spec before any code.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SPEC = { id: 'spec', lane: 'side', label: 'Spec file', sub: 'doc/specs/instant-fee.md' };

const SCENARIOS = [
  {
    id: 'prompt', label: 'One vague prompt',
    intro: 'You ask an AI agent: "Add a fee for instant transfers." The business rule is not written down anywhere.',
    nodes: [
      { id: 'ask', label: 'one sentence' },
      { id: 'guess', label: 'agent guesses', sub: '1% of the amount' },
      { id: 'tests', label: 'tests pass', sub: 'they check the guess' },
      { id: 'prod', label: 'production', sub: '50 EUR fee' },
      SPEC,
    ],
    steps: [
      { node: 'ask', text: 'You know that there is a maximum fee. The agent does not.' },
      { node: 'spec', text: 'Nothing is written down, so there is nothing to check against.' },
      { node: 'guess', text: 'The agent fills the gap with something that sounds right.', kind: 'warn' },
      { node: 'tests', text: 'It also writes the tests, from the same guess. Everything is green.', kind: 'bad' },
      { node: 'prod', text: 'A customer sends 5,000 EUR and pays 50 instead of 10.', kind: 'bad' },
    ],
    outcome: { text: 'Green tests, wrong rule', ok: false, facts: [['Problem', 'the guess tested itself'], ['Fix', 'agree on examples first']] },
  },
  {
    id: 'map', label: 'Rules and examples',
    intro: 'Now you spend 20 minutes with the product owner. For each rule you ask: "Can you give me an example?"',
    nodes: [
      { id: 'story', label: 'story', sub: 'pay a fee for speed' },
      { id: 'rules', label: 'rules', sub: '1%, min 0.25, max 10' },
      { id: 'ex', label: 'examples', sub: '5,000 EUR costs 10' },
      { id: 'open', label: 'open questions', sub: 'refunds?' },
      SPEC,
    ],
    steps: [
      { node: 'story', text: 'Start with who needs it, and why.' },
      { node: 'rules', text: 'Write down each rule in one line.' },
      { node: 'ex', text: 'An example with real numbers shows misunderstandings that a rule hides.', kind: 'ok' },
      { node: 'open', text: '"Do we return the fee if the transfer fails?" Nobody knows yet, so write the question down.', kind: 'warn' },
      { node: 'spec', text: 'Rules, examples and open questions go into a file in the repository.', kind: 'tx' },
    ],
    outcome: { text: 'Rules with examples, gaps visible', ok: true, facts: [['Name', 'Example Mapping'], ['Too many questions', 'the story is not ready']] },
  },
  {
    id: 'interview', label: 'Let the agent ask',
    intro: 'You are alone, and have only a rough idea. You ask the agent to interview you.',
    nodes: [
      { id: 'ask', label: '"interview me"', sub: 'until you can write it' },
      { id: 'qs', label: 'agent asks', sub: 'limits, rounding, errors' },
      { id: 'you', label: 'you decide', sub: 'or ask the business' },
      { id: 'fresh', label: 'new session', sub: 'builds from the file' },
      SPEC,
    ],
    steps: [
      { node: 'ask', text: 'Say that it should ask questions and not write code yet.' },
      { node: 'qs', text: '"What happens at exactly 25 EUR?" An agent is good at finding such edges.' },
      { node: 'you', text: 'The answers are yours. Do not let the agent answer business questions itself.', kind: 'warn' },
      { node: 'spec', text: 'It writes the spec. You read every line and correct it.', kind: 'tx' },
      { node: 'fresh', text: 'A fresh session starts with the spec only, without the long discussion.', kind: 'ok' },
    ],
    outcome: { text: 'The agent asks, you decide', ok: true, facts: [['Agent', 'finds gaps'], ['You', 'own the answers']] },
  },
  {
    id: 'change', label: 'The rule changes',
    intro: 'Two months later the maximum fee goes from 10 to 8 EUR.',
    nodes: [
      { id: 'edit', label: 'change the spec', sub: 'one line, one example' },
      { id: 'test', label: 'test fails', sub: 'expects 8, gets 10' },
      { id: 'code', label: 'change the code' },
      { id: 'pr', label: 'one pull request', sub: 'spec, test, code' },
      SPEC,
    ],
    steps: [
      { node: 'edit', text: 'Start with the spec, not with the code.' },
      { node: 'spec', text: 'The history of the file shows what changed, and when.', kind: 'tx' },
      { node: 'test', text: 'The changed example becomes a changed test, which fails.' },
      { node: 'code', text: 'The code follows.' },
      { node: 'pr', text: 'A reviewer sees the rule and the code side by side.', kind: 'ok' },
    ],
    outcome: { text: 'Spec, test and code stay together', ok: true, facts: [['First', 'the spec'], ['Then', 'the test, then the code']] },
  },
];

export const lesson = {
  prefix: 'ccspec',
  description: 'Spec-driven development for Spring Boot with an AI agent: find business rules with Example Mapping, write a short spec with concrete examples, and keep spec, tests and code together.',
  versions: ['Claude Code', 'Java 25'],
  basics: {
    what: [
      'An AI agent writes code quickly. It cannot know the business rules that are only in somebody\'s head, so it guesses, and the guess often looks fine.',
      'Spec-driven development means that you first agree on the rules, with examples, in a short file. The agent then builds from this file, and you check against it.',
    ],
    how: [
      'Discover: collect rules, examples and open questions.',
      'Write them into a spec in the repository.',
      'Turn the examples into acceptance tests (next lesson).',
      'Build in small test-first steps.',
      'Review the result against the spec.',
    ],
    terms: [
      ['Spec', 'A short text that says what must be true, with examples.'],
      ['Example Mapping', 'A short meeting that collects rules, examples and questions for one story.'],
      ['Acceptance criteria', 'Conditions that decide whether a feature is done.'],
      ['Open question', 'Something nobody can answer yet. It must stay visible.'],
    ],
    example: {
      title: 'A small spec', lang: 'text',
      code: `# Fee for instant transfers

Rule 1: The first 3 instant transfers in a month are free.
Rule 2: After that the fee is 1% of the amount.
Rule 3: The fee is at least 0.25 EUR and at most 10.00 EUR.

| Transfer this month | Amount   | Fee   |
| 3rd                 | 40.00    | 0.00  |
| 4th                 | 40.00    | 0.40  |
| 4th                 | 10.00    | 0.25  |
| 4th                 | 5,000.00 | 10.00 |

Not included: transfers in other currencies
Open: do we return the fee when a transfer fails?`,
    },
    readMore: [
      { title: 'Best practices for Claude Code', url: 'https://code.claude.com/docs/en/best-practices', note: 'Specific prompts, being interviewed, and building from a spec' },
      { title: 'GitHub Spec Kit', url: 'https://github.github.com/spec-kit/', note: 'A toolkit for the specify, plan, tasks and implement steps' },
    ],
  },
  sayIt: 'When I build with an AI agent, I put my effort into saying what is right. I collect the rules with the business and ask for an example with real numbers for each one, because examples uncover misunderstandings. That goes into a short spec in the repository, together with what is not included and which questions are open. The agent can interview me to find gaps, but the business decisions stay with people. Then the examples become tests, and the agent builds against them. When a rule changes, I change the spec first, then the test, then the code, all in one pull request.',
  demoTitle: 'From a sentence to a spec',
  demoIntro: 'The same feature, first without and then with agreed examples.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Spec-driven development scenarios'),
  code: [
    {
      label: 'The prompt', lang: 'text',
      bad: { title: 'Leaves the rules open', code: `Add a fee for instant transfers.` },
      good: { title: 'Asks for a spec first', code: `I want to add a fee for instant transfers.
Do not write code yet.

Interview me, one question at a time, until you can
write a spec with rules, a table of examples,
what is not included, and open questions.
Do not answer business questions yourself.
Then write it to doc/specs/instant-fee.md.` },
    },
    {
      label: 'Rule or example?', lang: 'text',
      code: `Rule:     "The fee is at most 10.00 EUR."
Example:  5,000.00 EUR on the 4th transfer costs 10.00 EUR

Rule:     "The first 3 per month are free."
Example:  the 3rd costs 0.00, the 4th costs 0.40 (amount 40.00)
Question: is it a calendar month, and in which time zone?`,
    },
  ],
  misconceptions: [
    { wrong: 'A spec is a 30-page document.', right: 'One page per story is enough: rules, examples, limits and questions.' },
    { wrong: 'The agent can write the spec alone.', right: 'It can write the text. Only people know what the business wants.' },
    { wrong: 'With a good spec, tests are not needed.', right: 'The spec says what is right. Tests show that the code does it, today and next year.' },
    { wrong: 'This is the old waterfall model.', right: 'You do it for one small story at a time, within an hour, and change it when you learn more.' },
  ],
  followUps: [
    { q: 'When is a spec too much?', a: 'For a small fix that you can describe in one sentence with a clear result. Write a failing test and go.' },
    { q: 'Where should specs live?', a: 'In the repository next to the code, so they are versioned, reviewed, and easy for the agent to read.' },
    { q: 'How do you know that a story is ready?', a: 'Every rule has at least one example, and no open question would change the design. If there are many rules, split the story.' },
    { q: 'What if the spec and the code disagree?', a: 'Find out which one the business wants, and fix the other one. Turning the examples into tests makes a difference visible at once.' },
  ],
  quiz: [
    {
      q: 'The agent wrote the code and the tests from a vague prompt, and all tests pass. What do you know?',
      options: ['The feature is correct', 'The rule is documented', 'The code does what the agent assumed', 'It is safe to release'],
      answer: 2, explain: 'Code and tests come from the same guess, so they agree with each other.',
    },
    {
      q: 'What is the best way to check that everybody understands "the fee is at most 10 EUR"?',
      options: ['A concrete example, such as 5,000 EUR costs 10 EUR', 'A longer rule', 'A class diagram', 'A larger model'],
      answer: 0, explain: 'Numbers leave little room for different readings.',
    },
    {
      q: 'Nobody knows whether the fee is returned after a failed transfer. What do you do?',
      options: ['Let the agent decide', 'Leave it out silently', 'Return it, to be safe', 'Write it down as an open question and ask the business'],
      answer: 3, explain: 'A visible question gets an answer. A hidden guess becomes a bug.',
    },
    {
      q: 'The maximum fee changes. What do you change first?',
      options: ['The production code', 'The spec', 'The database', 'The API version'],
      answer: 1, explain: 'Then the test, which now fails, and then the code.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
