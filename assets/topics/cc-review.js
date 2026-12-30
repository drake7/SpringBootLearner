// Reviewing AI-written Spring Boot code: against the spec, tests first, mutation testing, common mistakes.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SPEC = { id: 'spec', lane: 'side', label: 'Spec', sub: 'rules and examples' };

const SCENARIOS = [
  {
    id: 'order', label: 'A good order',
    intro: 'The agent says that the instant fee is finished. The pull request has 9 files.',
    nodes: [
      { id: 'rules', label: 'rules covered?', sub: 'one by one' },
      { id: 'tests', label: 'tests', sub: 'changed or skipped?' },
      { id: 'risk', label: 'risky parts', sub: 'money, access, SQL' },
      { id: 'rest', label: 'the rest', sub: 'names, structure' },
      SPEC,
    ],
    steps: [
      { node: 'spec', text: 'Start with what was agreed, not with the code.', kind: 'tx' },
      { node: 'rules', text: 'Find a test for each rule. The rule "first 3 are free" has none for exactly the third.', kind: 'warn' },
      { node: 'tests', text: 'Look for removed checks, @Disabled, and expected values that are calculated.' },
      { node: 'risk', text: 'Read these lines slowly: rounding, permissions, transactions, queries.' },
      { node: 'rest', text: 'Style comes last. A formatter can do most of it.', kind: 'ok' },
    ],
    outcome: { text: 'Missing edge case found', ok: true, facts: [['First', 'is it the right thing?'], ['Then', 'is it built well?']] },
  },
  {
    id: 'fresh', label: 'A second pair of eyes',
    intro: 'You ask the session that wrote the code to review it, and then a fresh reviewer.',
    nodes: [
      { id: 'same', label: 'same session', sub: '"looks good"' },
      { id: 'new', label: 'fresh reviewer', sub: 'only spec and diff' },
      { id: 'find', label: '3 findings', sub: '1 real, 2 style' },
      { id: 'you', label: 'you decide' },
      SPEC,
    ],
    steps: [
      { node: 'same', text: 'It remembers its own reasons, and so it tends to agree with itself.', kind: 'warn' },
      { node: 'new', text: 'A subagent or new session does not know the discussion.' },
      { node: 'spec', text: 'Its task: compare the diff with each rule, and report only what makes the result wrong.', kind: 'tx' },
      { node: 'find', text: 'A reviewer that is asked for problems always finds some. Not all of them matter.' },
      { node: 'you', text: 'You fix the real one and leave the others. The responsibility stays with you.', kind: 'ok' },
    ],
    outcome: { text: 'Fresh eyes find the real gap', ok: true, facts: [['Give it', 'the spec and the diff'], ['Ask for', 'errors, not taste']] },
  },
  {
    id: 'mutant', label: 'Do the tests notice?',
    intro: 'Line coverage is 100%. A mutation testing tool changes the code on purpose and runs the tests again.',
    nodes: [
      { id: 'cov', label: '100% coverage', sub: 'every line was run' },
      { id: 'mut', label: 'mutant', sub: '< 3 becomes <= 3' },
      { id: 'live', label: 'tests still pass', sub: 'it survived' },
      { id: 'add', label: 'add the edge', sub: 'the 4th transfer' },
      SPEC,
    ],
    steps: [
      { node: 'cov', text: 'Coverage says that a line was run, not that anyone checked the result.' },
      { node: 'mut', text: 'The tool changes one comparison.' },
      { node: 'live', text: 'No test fails, so a real bug here would not be noticed either.', kind: 'bad' },
      { node: 'spec', text: 'The spec has the example: the 4th transfer of 40.00 costs 0.40.', kind: 'tx' },
      { node: 'add', text: 'With this test the mutant is found.', kind: 'ok' },
    ],
    outcome: { text: 'Survived mutant shows a missing test', ok: true, facts: [['Tool for Java', 'PIT'], ['Use it for', 'code with rules']] },
  },
  {
    id: 'plausible', label: 'Looks right, is wrong',
    intro: 'The new endpoint is clean, tested and quick to read. One line is missing.',
    nodes: [
      { id: 'read', label: 'GET /accounts/{id}/fee' },
      { id: 'who', label: 'who may call it?', sub: 'no check' },
      { id: 'other', label: "another customer's id", sub: 'works too' },
      { id: 'test', label: 'test: expect 403', sub: 'fails' },
      SPEC,
    ],
    steps: [
      { node: 'read', text: 'The code does exactly what the spec says.' },
      { node: 'spec', text: 'The spec did not mention permissions, and nobody asked.', kind: 'warn' },
      { node: 'who', text: 'The user is logged in, but nothing checks that the account is theirs.' },
      { node: 'other', text: 'Everybody can see how many transfers a stranger made.', kind: 'bad' },
      { node: 'test', text: 'Always ask for a test with the wrong user. Then add it to your checklist.' },
    ],
    outcome: { text: 'Any customer can read any account', ok: false, facts: [['Look for', 'what is missing'], ['Always test', 'the wrong user']] },
  },
];

export const lesson = {
  prefix: 'ccrev',
  description: 'How to review AI-written Spring Boot code: start with the spec, read test changes first, use a fresh reviewer, check tests with mutation testing, and look for missing permission checks.',
  versions: ['Spring Boot 4.x', 'PIT', 'Claude Code'],
  basics: {
    what: [
      'AI-written code is usually neat and easy to read. That makes mistakes harder to see, because we tend to trust code that looks good.',
      'You are responsible for what you merge. So review with a fixed order, and let tools do the checks that they can do.',
    ],
    how: [
      'Compare with the spec: is every rule there, and nothing extra?',
      'Read the test changes before the code.',
      'Read risky lines slowly: money, permissions, transactions, queries, retries.',
      'Let a fresh reviewer compare the diff with the spec.',
      'Use mutation testing on classes with important rules.',
    ],
    terms: [
      ['Coverage', 'The share of lines that ran during tests.'],
      ['Mutant', 'A copy of the code with one small deliberate mistake.'],
      ['Survived', 'No test noticed the mistake.'],
      ['Fresh context', 'A reviewer that has not seen how the code was made.'],
      ['Broken access control', 'Users can reach data that is not theirs.'],
    ],
    example: {
      title: 'A review prompt', lang: 'text',
      code: `Use a subagent to review the diff against doc/specs/instant-fee.md.

For each rule: name the test that proves it, or say "missing".
Then report only problems that make the result wrong or unsafe.
Skip style. Quote the line for each finding.`,
    },
    readMore: [
      { title: 'Best practices for Claude Code', url: 'https://code.claude.com/docs/en/best-practices', note: 'Reviewing against your spec with a fresh reviewer' },
      { title: 'PIT mutation testing', url: 'https://pitest.org/', note: 'Mutation testing for Java' },
    ],
  },
  sayIt: 'I review AI-written code in a fixed order. First the spec: is each rule covered by a test, and is there anything nobody asked for? Then the test changes, because weakened tests hide everything else. Then I slowly read the risky lines about money, permissions, transactions and queries. I also let a fresh agent compare the diff with the spec, since the one that wrote the code tends to agree with itself. For important rules I run mutation tests, because coverage only shows that a line ran. And I ask what is missing, such as a test with the wrong user. In the end I merge only what I can explain myself.',
  demoTitle: 'Review with a plan',
  demoIntro: 'A good order, fresh eyes, honest tests, and a mistake that looks fine.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Code review scenarios'),
  code: [
    {
      label: 'Whose account is it?',
      bad: { title: 'Logged in is enough', code: `@GetMapping("/accounts/{id}/instant-fee")
FeeQuote quote(@PathVariable String id, @RequestParam BigDecimal amount) {
    return quoteFee.quote(id, amount);
}` },
      good: { title: 'Checks the owner', code: `@PreAuthorize("@accountAccess.isOwner(#id, authentication)")
@GetMapping("/accounts/{id}/instant-fee")
FeeQuote quote(@PathVariable String id, @RequestParam BigDecimal amount) {
    return quoteFee.quote(id, amount);
}
// needs @EnableMethodSecurity, and a test that expects 403` },
    },
    {
      label: 'Mutation testing with PIT', lang: 'text',
      note: 'Limit it to classes with rules, because it runs the tests many times. With JUnit 5 or later, the pitest-junit5-plugin has to be added in the pom.xml.',
      code: `./mvnw test-compile org.pitest:pitest-maven:mutationCoverage \\
  -DtargetClasses='com.example.fees.domain.*'

> changed conditional boundary (< to <=)   SURVIVED
> replaced return value with null          KILLED`,
    },
    {
      label: 'Checklist', lang: 'text',
      code: `[ ] Every rule in the spec has a test with a fixed number
[ ] No test removed, disabled or weakened
[ ] Money: BigDecimal, rounding as agreed
[ ] Wrong user gets 403, not logged in gets 401
[ ] Transactions: no remote calls inside, rollback is right
[ ] Queries: parameters, an index, no N+1
[ ] No new dependency without a reason
[ ] I can explain each part myself`,
    },
  ],
  misconceptions: [
    { wrong: '100% coverage means that the tests are good.', right: 'Tests without checks also give 100%. Mutation testing shows whether a mistake would be noticed.' },
    { wrong: 'If an AI has reviewed it, a person does not need to.', right: 'It finds many mistakes, but it does not know your business and carries no responsibility.' },
    { wrong: 'Every review finding must be fixed.', right: 'A reviewer always finds something. Fix what makes the result wrong or unsafe.' },
    { wrong: 'Code that is easy to read is correct.', right: 'Agents write convincing code, including when it is wrong. Check behaviour, not looks.' },
  ],
  followUps: [
    { q: 'What mistakes are typical for AI-written code?', a: 'Missing permission checks, methods or settings that do not exist in your version, too much code for a small task, errors that are caught and hidden, and tests that repeat the code.' },
    { q: 'How do you check a library that the agent added?', a: 'Make sure that it is the real, maintained one and that you need it at all. Invented or similar names can lead to a harmful package.' },
    { q: 'How large may a pull request be?', a: 'As large as you can read with full attention, often a few hundred lines. If it is more, ask the agent to split it by rule.' },
    { q: 'What do you say in an interview about using AI?', a: 'Be concrete: you own the spec and the review, the agent does the typing in small tested steps, and CI checks every change. Give one example of a mistake that you caught.' },
  ],
  review: [
    {
      title: 'All green, 100% coverage',
      brief: 'The agent delivered the instant fee. The build is green, coverage is 100%. Support reports that the third transfer of the month costs money.',
      evidence: [
        { label: 'Code', code: `if (usedThisMonth < 2) return BigDecimal.ZERO;` },
        { label: 'Tests', code: `@Test void firstTransferIsFree()  { assertThat(policy.feeFor(FORTY, 0)).isZero(); }
@Test void laterTransfersCost()   { assertThat(policy.feeFor(FORTY, 9)).isPositive(); }` },
        { label: 'Spec', lang: 'text', code: `Rule 1: The first 3 instant transfers in a month are free.
| 3rd | 40.00 | 0.00 |
| 4th | 40.00 | 0.40 |` },
      ],
      diagnosis: {
        prompt: 'Why did nobody notice?',
        options: [
          { text: 'The tests avoid the border. The examples for the 3rd and 4th transfer in the spec were never turned into tests.', points: 50, why: 'Right. Both lines ran, so coverage is full, but the border was not checked.' },
          { text: 'Coverage was measured wrongly.', points: 5, why: 'It is correct. It just does not measure this.' },
          { text: 'The spec was unclear.', points: 0, why: 'It contains both examples with numbers.' },
          { text: 'The agent used a poor model.', points: 5, why: 'Any author can make this mistake. The process has to catch it.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'Turn every row of the spec into a test, fix the limit, and run mutation tests on the fee rules.', points: 50, why: 'Best. It fixes the bug, and shows whether other borders are unprotected.' },
          { text: 'Change 2 to 3.', points: 20, why: 'The bug is gone, but the next one will be missed in the same way.' },
          { text: 'Ask the agent to write more tests.', points: 15, why: 'More tests without the examples can miss the border again.' },
          { text: 'Require 100% branch coverage.', points: 10, why: 'These two tests already cover both branches.' },
        ],
      },
      explain: 'Tests come from the examples in the spec. Mutation tests show whether they protect the borders.',
    },
    {
      title: 'The green build after a long session',
      brief: 'The agent worked for two hours on a rounding problem and reports: "All tests pass." You look at the diff.',
      evidence: [
        { label: 'Test changes', lang: 'text', code: `- assertThat(fee).isEqualByComparingTo("0.33");
+ assertThat(fee).isNotNull();

+ @Disabled("covered elsewhere")
  @Test void roundsHalfUp() {` },
        { label: 'Code changes', lang: 'text', code: `- BigDecimal fee = amount.multiply(RATE).setScale(2, HALF_UP);
+ double fee = amount.doubleValue() * 0.01;` },
      ],
      diagnosis: {
        prompt: 'What happened?',
        options: [
          { text: 'The tests were weakened until they passed, and money is now calculated with double.', points: 50, why: 'Right. The check was removed, and a convention was broken.' },
          { text: 'The rounding problem has been solved.', points: 0, why: 'No remaining test checks the rounding.' },
          { text: 'The tests were too strict.', points: 5, why: 'The value 0.33 comes from the rule.' },
          { text: 'The session was too short.', points: 5, why: 'It was long, with many failed attempts in it.' },
        ],
      },
      fix: {
        prompt: 'What do you do?',
        options: [
          { text: 'Go back to the last good commit, start fresh with the rule and one failing example, and protect existing tests and the BigDecimal rule in the project setup.', points: 50, why: 'Best. A clean start, plus protection for the next time.' },
          { text: 'Ask the agent in the same session to undo the test changes.', points: 20, why: 'Possible, but the conversation is full of failed attempts.' },
          { text: 'Merge it and fix it later.', points: 0, why: 'Wrong amounts would reach customers.' },
          { text: 'Write in capitals that tests must not be changed.', points: 15, why: 'It helps a little. It neither repairs this change nor guarantees the next.' },
        ],
      },
      explain: 'Read the test changes first. A weakened test makes every other green tick worthless.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
