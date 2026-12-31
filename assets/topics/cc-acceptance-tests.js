// Building with an AI agent: acceptance tests from the spec, and ports and adapters so that tests stay quick.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const APP = { id: 'app', lane: 'side', label: 'Business rules', sub: 'plain Java, no Spring' };

const SCENARIOS = [
  {
    id: 'accept', label: 'Example to test',
    intro: 'The spec says: the 4th instant transfer of 40.00 costs 0.40. This line becomes a test before any code exists.',
    nodes: [
      { id: 'row', label: 'row of the spec', sub: '4th, 40.00, 0.40' },
      { id: 'test', label: 'acceptance test', sub: 'through the API' },
      { id: 'red', label: 'it fails', sub: '404, no endpoint' },
      { id: 'goal', label: 'a clear goal', sub: 'for you and the agent' },
      APP,
    ],
    steps: [
      { node: 'row', text: 'Use the numbers of the spec exactly as they are.' },
      { node: 'test', text: 'The test calls the API like a real client and checks the fee.' },
      { node: 'red', text: 'It fails, for the right reason: the feature is missing.' },
      { node: 'app', text: 'It says nothing about classes, so the inside can still change freely.', kind: 'tx' },
      { node: 'goal', text: 'The agent now has something it can run to see whether it is finished.', kind: 'ok' },
    ],
    outcome: { text: 'A failing test that defines "done"', ok: true, facts: [['Level', 'from outside, few of them'], ['Source', 'the spec, not the code']] },
  },
  {
    id: 'mirror', label: 'A test that copies the code',
    intro: 'The agent wrote the code first, and then a test for it.',
    nodes: [
      { id: 'code', label: 'code exists', sub: 'no maximum fee' },
      { id: 'calc', label: 'test calculates', sub: 'amount × 0.01' },
      { id: 'green', label: 'green', sub: '50.00 = 50.00' },
      { id: 'spec', label: 'spec says 10.00' },
      APP,
    ],
    steps: [
      { node: 'code', text: 'The maximum was forgotten.' },
      { node: 'app', text: 'The rule in the code is amount × 0.01.', kind: 'warn' },
      { node: 'calc', text: 'The test uses the same formula for the expected value.', kind: 'bad' },
      { node: 'green', text: 'Both make the same mistake, so the test passes.', kind: 'bad' },
      { node: 'spec', text: 'A fixed number from the spec, 10.00, would have found it.' },
    ],
    outcome: { text: 'The test repeats the bug', ok: false, facts: [['Rule', 'expected values are fixed numbers'], ['From', 'the spec']] },
  },
  {
    id: 'ports', label: 'Ports and adapters',
    intro: 'The rules should be tested in milliseconds, without a database or web server.',
    nodes: [
      { id: 'web', label: 'web adapter', sub: 'controller' },
      { id: 'in', label: 'port in', sub: 'use case interface' },
      { id: 'out', label: 'port out', sub: '"how many this month?"' },
      { id: 'db', label: 'database adapter', sub: 'JPA' },
      APP,
    ],
    steps: [
      { node: 'web', text: 'The controller only translates HTTP into a call.' },
      { node: 'in', text: 'The interface says what the application can do.' },
      { node: 'app', text: 'The rules are plain Java. They know neither HTTP nor SQL.', kind: 'tx' },
      { node: 'out', text: 'What they need from outside is an interface that belongs to them.' },
      { node: 'db', text: 'The adapter implements it. In a unit test, a small fake takes its place.', kind: 'ok' },
    ],
    outcome: { text: 'Rules tested without Spring', ok: true, facts: [['Other name', 'hexagonal architecture'], ['Arrows', 'point towards the rules']] },
  },
  {
    id: 'leak', label: 'A rule in the controller',
    intro: 'The agent puts the free limit into the controller, because this is the shortest way.',
    nodes: [
      { id: 'ctrl', label: 'controller', sub: 'if (count < 3)' },
      { id: 'job', label: 'scheduled transfers', sub: 'no controller' },
      { id: 'pay', label: 'customer pays', sub: 'for a free transfer' },
      { id: 'guard', label: 'architecture test', sub: 'fails the build' },
      APP,
    ],
    steps: [
      { node: 'ctrl', text: 'It works for calls through the API.' },
      { node: 'job', text: 'Transfers planned for later start inside the application and never pass the controller.', kind: 'warn' },
      { node: 'pay', text: 'They are charged, although they should be free.', kind: 'bad' },
      { node: 'app', text: 'The rule belongs here, where every way in must pass.' },
      { node: 'guard', text: 'A test that checks package dependencies stops some of these mistakes. Review has to find the rest.' },
    ],
    outcome: { text: 'Rule skipped by the second way in', ok: false, facts: [['Fix', 'rules only in the domain'], ['Tell the agent', 'where code belongs']] },
  },
];

export const lesson = {
  prefix: 'ccacc',
  description: 'Acceptance tests from a spec for Spring Boot 4 and AI agents: fixed examples as the definition of done, tests that do not mirror the code, and ports and adapters (hexagonal architecture).',
  versions: ['Spring Boot 4.x', 'JUnit', 'Claude Code'],
  basics: {
    what: [
      'An acceptance test checks a feature from outside, with the examples that you agreed on. When it passes, the feature is done.',
      'For an AI agent this is very valuable. It gets a check that it can run by itself, and one that it did not invent.',
    ],
    how: [
      'Take the most important examples of the spec, and write one test for each.',
      'Call the application the way a client does.',
      'Check that each test fails for the right reason before you build anything.',
      'Keep these tests few. Edge cases go into quick unit tests.',
      'Put business rules into plain classes, with interfaces (ports) for everything outside.',
    ],
    terms: [
      ['Acceptance test', 'Shows from outside that a feature works as agreed.'],
      ['Port', 'An interface that belongs to the application.'],
      ['Adapter', 'Code that connects a port to HTTP, a database or another service.'],
      ['Domain', 'The business rules, without any framework.'],
      ['Fake', 'A simple working replacement for tests, such as a map instead of a database.'],
    ],
    example: {
      title: 'Where code belongs', lang: 'text',
      code: `domain/              FeePolicy, Transfer             plain Java
application/         QuoteFeeService, ports           calls the domain
adapter/in/web/      FeeController                    HTTP
adapter/out/db/      JpaTransferHistory               SQL`,
    },
    readMore: [
      { title: 'Testing Spring Boot applications', url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html', note: 'Spring Boot reference: RestTestClient, slices and mocks' },
    ],
  },
  sayIt: 'I turn the key examples of the spec into acceptance tests before there is any code. They call the API like a client and compare with fixed numbers from the spec. I never calculate the expected value with the same formula, because then the test repeats the bug. With an AI agent this gives a goal it can check by itself, but did not define itself. Inside, I use ports and adapters: the rules are plain Java, the controller and the database are adapters around them. So most edge cases are unit tests that run in milliseconds, and only a few tests start the whole application.',
  demoTitle: 'Tests that define "done"',
  demoIntro: 'Two ways to write the test, and two places to put the rule.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Acceptance test scenarios'),
  code: [
    {
      label: 'Acceptance test',
      note: 'transfers.completed(…) is a small helper of this test that saves finished transfers.',
      code: `@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
class InstantFeeIT {

    @Autowired RestTestClient client;
    @Autowired TransferFixtures transfers;

    @Test
    void fourthInstantTransferOfTheMonthCostsOnePercent() {
        transfers.completed("acc-7", 3);

        client.get().uri("/accounts/acc-7/instant-fee?amount=40.00")
            .exchange()
            .expectStatus().isOk()
            .expectBody().jsonPath("$.fee").isEqualTo("0.40");
    }
}`,
    },
    {
      label: 'Fixed numbers',
      bad: { title: 'Repeats the formula', code: `var amount = new BigDecimal("5000.00");
var expected = amount.multiply(new BigDecimal("0.01"));

assertThat(policy.feeFor(amount, 3)).isEqualByComparingTo(expected);
// 50.00 = 50.00: green, and wrong` },
      good: { title: 'Uses the spec', code: `@ParameterizedTest
@CsvSource({
    // used, amount,  fee
    "2,   40.00,   0.00",
    "3,   40.00,   0.40",
    "3,   10.00,   0.25",
    "3, 5000.00,  10.00",
})
void feeFollowsTheSpec(int used, BigDecimal amount, BigDecimal fee) {
    assertThat(policy.feeFor(amount, used)).isEqualByComparingTo(fee);
}` },
    },
    {
      label: 'A port and its fake',
      code: `// application: says what it needs, not how it is stored
public interface TransferHistory {
    int instantTransfersIn(YearMonth month, String accountId);
}

// unit test: no database
TransferHistory history = (month, accountId) -> 3;
var service = new QuoteFeeService(history, new FeePolicy(), clock);`,
    },
  ],
  misconceptions: [
    { wrong: 'Every rule needs a test through the API.', right: 'Use a few from outside to show that everything is connected. Edge cases belong in unit tests.' },
    { wrong: 'If the agent writes many tests, quality is high.', right: 'The number says little. Ask where the expected values come from.' },
    { wrong: 'Ports and adapters are needed for every small service.', right: 'If a service only stores and returns data, three layers are enough. It pays off when there are real rules.' },
    { wrong: 'A failing test is enough to start.', right: 'It must fail for the right reason. A wrong URL also gives a red test.' },
  ],
  followUps: [
    { q: 'May the agent write the acceptance tests?', a: 'Yes, from the spec. Read them carefully before any code is written, because everything after this depends on them.' },
    { q: 'What if the agent changes a test to make it pass?', a: 'Say that acceptance tests may not be changed while building, and enforce it with a hook. In review, look at the changes in tests first.' },
    { q: 'What does contract-first mean?', a: 'You agree on the OpenAPI description before the code. Clients can start at once, and tests can check that the service keeps to it.' },
    { q: 'H2 or a real database for these tests?', a: 'A real one in a container where you can, because H2 behaves differently for locks, types and some SQL.' },
  ],
  quiz: [
    {
      q: 'Where should the expected value in a test come from?',
      options: ['The same formula as the code', 'A fixed number from the spec', 'The current output of the code', 'A random value'],
      answer: 1, explain: 'It has to be independent of the code, or it cannot find a mistake there.',
    },
    {
      q: 'In ports and adapters, which class may use @RestController?',
      options: ['FeePolicy in the domain', 'The TransferHistory port', 'The transfer entity', 'The web adapter'],
      answer: 3, explain: 'Frameworks stay in the adapters. The domain is plain Java.',
    },
    {
      q: 'Why does an acceptance test help an AI agent so much?',
      options: ['The agent can check by itself whether it is done', 'It makes the model faster', 'It replaces the spec', 'It prevents all bugs'],
      answer: 0, explain: 'Without a check to run, "looks finished" is all that the agent has.',
    },
    {
      q: 'A new acceptance test is red with "connection refused". What next?',
      options: ['Start to write the feature', 'Delete the test', 'Fix the test setup, because this is not the failure you wanted', 'Ignore it'],
      answer: 2, explain: 'It should fail because the feature is missing, not because the setup is broken.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
