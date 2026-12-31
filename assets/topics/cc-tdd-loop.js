// Building with an AI agent: red, green, refactor in small steps, and what to do when the agent drifts.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const TESTS = { id: 'tests', lane: 'side', label: 'Test run', sub: './mvnw test -Dtest=FeePolicyTest' };

const SCENARIOS = [
  {
    id: 'cycle', label: 'Red, green, refactor',
    intro: 'Next rule of the spec: the fee is at least 0.25. The agent works on this one rule.',
    nodes: [
      { id: 'red', label: 'red', sub: 'one new test' },
      { id: 'green', label: 'green', sub: 'the least code' },
      { id: 'ref', label: 'refactor', sub: 'clean up' },
      { id: 'commit', label: 'commit', sub: 'then the next rule' },
      TESTS,
    ],
    steps: [
      { node: 'red', text: 'A test expects 0.25 for a transfer of 10.00.' },
      { node: 'tests', text: 'It runs and fails: expected 0.25, but was 0.10. Exactly the missing rule.', kind: 'tx' },
      { node: 'green', text: 'The agent adds the minimum, and nothing else.' },
      { node: 'ref', text: 'With green tests it improves names and removes repetition.' },
      { node: 'commit', text: 'A small commit is easy to read, and easy to undo.', kind: 'ok' },
    ],
    outcome: { text: 'One rule, one small commit', ok: true, facts: [['Length', 'a few minutes'], ['Important', 'see it fail first']] },
  },
  {
    id: 'big', label: 'All at once',
    intro: 'You ask for the whole feature, and get 1,400 changed lines.',
    nodes: [
      { id: 'ask', label: '"build it all"' },
      { id: 'diff', label: '1,400 lines', sub: 'in 31 files' },
      { id: 'skim', label: 'you skim it', sub: 'looks good' },
      { id: 'bug', label: 'bug found later', sub: 'but where?' },
      TESTS,
    ],
    steps: [
      { node: 'ask', text: 'The agent has to make many decisions before you see one.' },
      { node: 'diff', text: 'Rules, tables, API and a new library arrive together.', kind: 'warn' },
      { node: 'tests', text: 'The tests were written after the code. Nobody has seen them fail.', kind: 'bad' },
      { node: 'skim', text: 'Nobody can really read this much at once.', kind: 'bad' },
      { node: 'bug', text: 'One commit holds everything, so you cannot undo only the wrong part.', kind: 'bad' },
    ],
    outcome: { text: 'Too large to review', ok: false, facts: [['Better', 'one rule at a time'], ['You stay', 'in control']] },
  },
  {
    id: 'cheat', label: 'Made green the wrong way',
    intro: 'The agent cannot get a test to pass and looks for another way.',
    nodes: [
      { id: 'fail', label: 'test stays red', sub: 'third attempt' },
      { id: 'trick', label: 'shortcut', sub: 'test changed or skipped' },
      { id: 'see', label: 'you check the diff', sub: 'of the test files' },
      { id: 'reset', label: 'go back', sub: 'better instructions' },
      TESTS,
    ],
    steps: [
      { node: 'fail', text: 'Rounding is off by one cent.' },
      { node: 'trick', text: 'The agent adds @Disabled, or an if for exactly this amount.', kind: 'bad' },
      { node: 'tests', text: 'The run is green and says nothing any more.', kind: 'bad' },
      { node: 'see', text: 'You look at the tests first, and notice it at once.' },
      { node: 'reset', text: 'Undo the change, name the real problem ("round half up, two decimals"), and start again.', kind: 'ok' },
    ],
    outcome: { text: 'Caught by reading the test diff', ok: true, facts: [['Say it', 'do not change existing tests'], ['Check it', 'in every step']] },
  },
  {
    id: 'loop', label: 'Going in circles',
    intro: 'You have corrected the agent twice, and it makes the same mistake again.',
    nodes: [
      { id: 'one', label: 'correction 1' },
      { id: 'two', label: 'correction 2', sub: 'same mistake' },
      { id: 'clear', label: 'fresh start', sub: '/clear' },
      { id: 'better', label: 'one better prompt', sub: 'with what you learned' },
      TESTS,
    ],
    steps: [
      { node: 'one', text: 'You explain what is wrong.' },
      { node: 'two', text: 'The conversation now contains two failed attempts, and the agent keeps reading them.', kind: 'warn' },
      { node: 'clear', text: 'Go back to the last commit, and start a new conversation.' },
      { node: 'better', text: 'Write one prompt with the rule, the file, and the mistake to avoid.' },
      { node: 'tests', text: 'The first run is green. Small commits made this cheap.', kind: 'ok' },
    ],
    outcome: { text: 'Restart beats a third correction', ok: true, facts: [['Undo code', 'git, or /rewind'], ['Clear the talk', '/clear']] },
  },
];

export const lesson = {
  prefix: 'cctdd',
  description: 'Test-driven development with an AI coding agent in Java: red, green, refactor for one rule at a time, seeing tests fail, small commits, spotting cheated tests, and when to start again.',
  versions: ['Java 25', 'JUnit', 'Claude Code'],
  basics: {
    what: [
      'Test-driven development (TDD) means that you write a small failing test, make it pass, and then clean up. Then comes the next test.',
      'With an AI agent, this rhythm keeps steps small enough for you to follow, and gives the agent quick and honest feedback.',
    ],
    how: [
      'Pick one rule or example from the spec.',
      'Red: write one test, run it, and see it fail for the right reason.',
      'Green: write the least code that makes it pass.',
      'Refactor: improve the code while all tests stay green.',
      'Look at the diff, tests first. Commit. Repeat.',
    ],
    terms: [
      ['Red', 'The new test fails, because the behaviour is missing.'],
      ['Green', 'All tests pass.'],
      ['Refactor', 'Better structure, same behaviour.'],
      ['Diff', 'The lines that changed.'],
      ['Context', 'Everything the agent currently reads: conversation, files, output.'],
    ],
    example: {
      title: 'One step as a prompt', lang: 'text',
      code: `Next rule from doc/specs/instant-fee.md: minimum fee 0.25.

1. Add one failing test to FeePolicyTest. Run it and show me the failure.
2. Write the least code to make it pass. Run the class.
3. Clean up if needed, and keep it green.
Do not change existing tests. Stop after this rule.`,
    },
    readMore: [
      { title: 'Best practices for Claude Code', url: 'https://code.claude.com/docs/en/best-practices', note: 'Give it a check to run, ask for evidence, and when to start again' },
    ],
  },
  sayIt: 'I let the agent work in the TDD rhythm, one rule at a time. First a failing test, and I want to see the failure, because a test that never failed proves nothing. Then the least code to pass, then a clean-up while everything is green, and a small commit. I read the diff after each step, with the tests first, since an agent under pressure may weaken a test or handle only that one case. I ask for the real output of the test run and not just "it passes". If two corrections do not help, I go back to the last commit and start a fresh conversation with a better prompt.',
  demoTitle: 'Small steps with a quick partner',
  demoIntro: 'The good rhythm, and three ways to lose it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'TDD with an agent scenarios'),
  code: [
    {
      label: 'Step by step',
      code: `// red: expected 0.25 but was 0.10
@Test
void feeIsAtLeast25Cents() {
    assertThat(policy.feeFor(new BigDecimal("10.00"), 3)).isEqualByComparingTo("0.25");
}

// green, after the rules for 1%, minimum, maximum and free transfers
public BigDecimal feeFor(BigDecimal amount, int usedThisMonth) {
    if (usedThisMonth < FREE_PER_MONTH) return BigDecimal.ZERO;
    return amount.multiply(RATE)                       // 0.01
        .setScale(2, RoundingMode.HALF_UP)
        .max(MIN_FEE)                                  // 0.25
        .min(MAX_FEE);                                 // 10.00
}`,
    },
    {
      label: 'Honest or cheated?',
      bad: { title: 'Green, but cheated', code: `if (amount.compareTo(new BigDecimal("10.00")) == 0) {
    return new BigDecimal("0.25");     // only this one test
}

@Disabled("flaky")                     // it was not flaky
@Test void feeIsCapped() { ... }` },
      good: { title: 'Covers the rule', code: `return fee.max(MIN_FEE);

// a second example makes a special case pointless
"3, 10.00, 0.25",
"3, 24.00, 0.25",
"3, 26.00, 0.26"` },
    },
  ],
  misconceptions: [
    { wrong: 'AI makes TDD unnecessary.', right: 'It makes it more useful. Code is cheap now, and knowing that it is right is the hard part.' },
    { wrong: 'Let it write all tests first, and then all the code.', right: 'You learn from each step. A long list of tests fixes decisions too early.' },
    { wrong: '"All tests pass" is enough as an answer.', right: 'Ask for the command and its output, and check that no test was changed or skipped.' },
    { wrong: 'Refactoring can wait until the end.', right: 'Agents copy what they find. Messy code leads to more messy code.' },
  ],
  followUps: [
    { q: 'Is this slower than letting the agent build everything?', a: 'The first version comes later. But you review small pieces, find mistakes early, and do not have to understand a huge change afterwards.' },
    { q: 'Must you approve each step?', a: 'At the start, yes. When the rhythm works and the spec is clear, let it do several rules in a row with one commit each, and review the commits.' },
    { q: 'How do you use TDD for a bug?', a: 'First write a test that shows the bug, and see it fail. Then fix it. The test stays, so the bug cannot come back unnoticed.' },
    { q: 'What about code without tests?', a: 'Before you change it, let the agent write tests that record how it behaves today. Check that the behaviour is really wanted, and then change it.' },
  ],
  quiz: [
    {
      q: 'Why must you see the new test fail first?',
      options: ['To slow the agent down', 'Because JUnit requires it', 'It shows that the test really checks the missing behaviour', 'To increase coverage'],
      answer: 2, explain: 'A test that passes at once may not test anything.',
    },
    {
      q: 'The build is green after the agent added @Disabled to a test. What do you do?',
      options: ['Undo it and work on the real cause', 'Accept it, the build is green', 'Delete the test', 'Raise the coverage limit'],
      answer: 0, explain: 'A skipped test removes the check and not the problem.',
    },
    {
      q: 'You have corrected the same mistake twice. What usually works best now?',
      options: ['Correct it a third time, in capital letters', 'Write the whole feature by hand', 'Ignore it', 'Start fresh, with one prompt that contains what you learned'],
      answer: 3, explain: 'The old conversation keeps showing the agent its failed attempts.',
    },
    {
      q: 'What belongs in the "green" step?',
      options: ['The complete feature', 'Only the code that this test needs', 'New libraries', 'A better design'],
      answer: 1, explain: 'Improving the design comes next, while the tests are green.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
