// Testing: Mockito pitfalls. The demo follows stubs and verifications in payment-service unit tests:
// strict stubs, mixed matchers, BigDecimal equality, spies, over-mocking and argument captors.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const MOCK = { id: 'mock', lane: 'side', label: 'Mockito mock', sub: 'records calls, returns stubs' };

const SCENARIOS = [
  {
    id: 'strict', label: 'A stub nobody uses',
    intro: 'A test for refunds stubs fxService.rate(...) "just in case". The refund code never converts currency. The test uses MockitoExtension.',
    nodes: [
      { id: 'stub', label: 'when(fx.rate(INR, USD))', sub: 'stubbed' },
      { id: 'run', label: 'refund runs', sub: 'never calls fx' },
      { id: 'check', label: 'strict stubs check', sub: 'after the test' },
      { id: 'fail', label: 'UnnecessaryStubbingException', sub: 'test fails' },
      MOCK,
    ],
    steps: [
      { node: 'stub', text: 'The test sets up a stub.' },
      { node: 'run', text: 'The code under test never calls it.' },
      { node: 'mock', text: 'The mock remembers which stubs were used.' },
      { node: 'check', text: 'MockitoExtension uses strict stubs by default and checks for unused ones.' },
      { node: 'fail', text: 'The test fails, pointing at dead set-up code that would mislead the next reader. Delete the stub.', kind: 'ok' },
    ],
    outcome: { text: 'Unused stub flagged', ok: true, facts: [['Default', 'strict stubs with MockitoExtension'], ['Why', 'keeps tests honest']] },
    code: `org.mockito.exceptions.misusing.UnnecessaryStubbingException:
Unnecessary stubbings detected.
  1. -> at RefundServiceTest.refundsInFull(RefundServiceTest.java:31)`,
  },
  {
    id: 'matchers', label: 'Mixing matchers and values',
    intro: 'A stub is written as when(psp.charge(any(), 4999L)).thenReturn(ok).',
    nodes: [
      { id: 'stub', label: 'charge(any(), 4999L)', sub: 'one matcher, one value' },
      { id: 'parse', label: 'Mockito reads matchers', sub: 'expects 2, finds 1' },
      { id: 'error', label: 'InvalidUseOfMatchersException', sub: 'at stubbing' },
      { id: 'fix', label: 'charge(any(), eq(4999L))', sub: 'all matchers' },
      MOCK,
    ],
    steps: [
      { node: 'stub', text: 'The first argument uses a matcher, the second a raw value.' },
      { node: 'mock', text: 'Matchers are recorded on a stack while the arguments are evaluated.' },
      { node: 'parse', text: 'Mockito needs either all arguments as matchers or none.' },
      { node: 'error', text: 'It throws InvalidUseOfMatchersException: 2 matchers expected, 1 recorded.', kind: 'bad' },
      { node: 'fix', text: 'Wrap the raw value in eq(...).' },
    ],
    outcome: { text: 'Stubbing fails on mixed matchers', ok: false, facts: [['Rule', 'all matchers or none'], ['Fix', 'eq(value)']] },
    code: `when(psp.charge(any(), eq(4999L))).thenReturn(ok);`,
  },
  {
    id: 'bigdecimal', label: 'BigDecimal scale mismatch',
    intro: 'The test stubs fx.quote(new BigDecimal("100.00")). The code calls fx.quote(new BigDecimal("100")).',
    nodes: [
      { id: 'stub', label: 'stub quote(100.00)', sub: 'returns a quote' },
      { id: 'call', label: 'call quote(100)', sub: 'different scale' },
      { id: 'equals', label: 'equals() compares scale', sub: '100 ≠ 100.00' },
      { id: 'npe', label: 'null returned', sub: 'NullPointerException later' },
      MOCK,
    ],
    steps: [
      { node: 'stub', text: 'The stub matches arguments with equals().' },
      { node: 'call', text: 'The code passes the same amount with a different scale.' },
      { node: 'equals', text: 'BigDecimal.equals treats 100 and 100.00 as different values.' },
      { node: 'mock', text: 'No stub matches, so the mock returns its default: null for an object.' },
      { node: 'npe', text: 'The test fails far away with a NullPointerException. Match with compareTo instead.', kind: 'bad' },
    ],
    outcome: { text: 'Stub silently returns null', ok: false, facts: [['Cause', 'BigDecimal.equals checks scale'], ['Fix', 'argThat(compareTo)']] },
    code: `when(fx.quote(argThat(a -> a.compareTo(new BigDecimal("100")) == 0))).thenReturn(quote);`,
  },
  {
    id: 'spy', label: 'Stubbing a spy with when()',
    intro: 'A test spies on a real StatementService and stubs its download method, which calls an S3 bucket.',
    nodes: [
      { id: 'spy', label: 'spy(realService)', sub: 'real methods by default' },
      { id: 'when', label: 'when(spy.download(id))', sub: 'calls download!' },
      { id: 'real', label: 'real S3 call', sub: 'fails in test' },
      { id: 'fix', label: 'doReturn(...).when(spy)', sub: 'no real call' },
      MOCK,
    ],
    steps: [
      { node: 'spy', text: 'A spy wraps a real object and calls real methods unless stubbed.' },
      { node: 'when', text: 'when(spy.download(id)) evaluates spy.download(id) first, which runs the real method.', kind: 'bad' },
      { node: 'real', text: 'The real code tries to reach S3 and throws before the stub is even registered.' },
      { node: 'mock', text: 'doReturn(...).when(spy).download(id) registers the stub without calling the method.' },
      { node: 'fix', text: 'Better still, inject a fake storage client and avoid spying on the class under test.' },
    ],
    outcome: { text: 'Real method runs while stubbing', ok: false, facts: [['Spies', 'use doReturn'], ['Prefer', 'fakes over partial mocks']] },
    code: `doReturn(pdfBytes).when(statementSpy).download(statementId);`,
  },
  {
    id: 'overmock', label: 'Tests that mirror the code',
    intro: 'TransferService tests mock the repository and verify every call in order. A harmless refactor replaces findById + save with a single update query.',
    nodes: [
      { id: 'test', label: 'verify(repo).findById', sub: 'verify(repo).save' },
      { id: 'refactor', label: 'refactor', sub: 'one update query' },
      { id: 'red', label: '30 tests fail', sub: 'behaviour unchanged' },
      { id: 'fix', label: 'assert outcomes', sub: 'real repo in a slice' },
      MOCK,
    ],
    steps: [
      { node: 'test', text: 'The tests check how the service talks to its repository, call by call.' },
      { node: 'refactor', text: 'The implementation changes; balances are still correct.' },
      { node: 'mock', text: 'The mocks record different calls than the tests expect.' },
      { node: 'red', text: 'Thirty tests fail though nothing is broken, so people start ignoring failures.', kind: 'bad' },
      { node: 'fix', text: 'Mock only boundaries you do not own (provider, clock). Test persistence with a real database and assert balances.' },
    ],
    outcome: { text: 'Test breaks on harmless refactor', ok: false, facts: [['Smell', 'verifying internals'], ['Mock', 'external boundaries only']] },
    code: `// assert the outcome, not the conversation
assertThat(accounts.balanceOf(A)).isEqualByComparingTo("900.00");
assertThat(accounts.balanceOf(B)).isEqualByComparingTo("1100.00");`,
  },
  {
    id: 'captor', label: 'Checking what was sent out',
    intro: 'A test must prove that a refund posts exactly one ledger entry of −₹250 with the right reference to the external ledger API.',
    nodes: [
      { id: 'run', label: 'refund(…)', sub: 'calls ledgerClient.post' },
      { id: 'capture', label: 'ArgumentCaptor', sub: 'grabs the entry' },
      { id: 'assert', label: 'assert fields', sub: 'amount, reference, type' },
      { id: 'ok', label: 'exact entry verified', sub: 'one call only' },
      MOCK,
    ],
    steps: [
      { node: 'run', text: 'The service builds a ledger entry and posts it to an external API client, which is mocked.' },
      { node: 'mock', text: 'The mock records the argument it received.' },
      { node: 'capture', text: 'verify(ledgerClient).post(captor.capture()) checks there was exactly one call and captures the entry.' },
      { node: 'assert', text: 'AssertJ checks the amount with compareTo, the reference and the entry type.' },
      { node: 'ok', text: 'The test proves what leaves the service, without caring how it was built.', kind: 'ok' },
    ],
    outcome: { text: 'Exact ledger entry verified', ok: true, facts: [['Use for', 'calls to external systems'], ['Check', 'times(1), then fields']] },
    code: `ArgumentCaptor<LedgerEntry> entry = ArgumentCaptor.forClass(LedgerEntry.class);
verify(ledgerClient).post(entry.capture());
assertThat(entry.getValue().amount()).isEqualByComparingTo("-250.00");
assertThat(entry.getValue().reference()).isEqualTo("RF-8812");`,
  },
];

export const lesson = {
  prefix: 'mk',
  description: 'Mockito pitfalls in Spring Boot tests: strict stubs and UnnecessaryStubbingException, mixing matchers with values, BigDecimal equality in stubs, stubbing spies with doReturn, over-mocking and brittle verifications, ArgumentCaptor, and @MockitoBean.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Mockito 5.x'],
  basics: {
    what: [
      'Mockito creates stand-ins for collaborators so you can test one class alone. Used well, tests are fast and precise; used badly, they pass for the wrong reasons or break on every refactor.',
      'In payment code the usual mistakes involve money values, external calls and checking how code works instead of what it does.',
    ],
    how: [
      'mock(Type) or @Mock creates a mock. Unstubbed methods return defaults: 0, false, empty collections, or null for objects.',
      'when(...).thenReturn(...) stubs a call; verify(...) checks a call happened. Arguments are matched with equals() unless you use matchers.',
      'If you use any matcher in a call, every argument must be a matcher; wrap plain values in eq().',
      'With MockitoExtension, strict stubs are on: unused stubs and mismatched arguments fail the test.',
      'Mock what you do not own (payment provider, clock, message broker). Test your own persistence and logic with real objects.',
    ],
    terms: [
      ['Mock', 'Fake object that records calls and returns stubs.'],
      ['Stub', 'A canned answer for specific arguments.'],
      ['Spy', 'A real object with some methods stubbed.'],
      ['Matcher', 'any(), eq(), argThat() for flexible matching.'],
      ['ArgumentCaptor', 'Captures an argument for detailed assertions.'],
      ['@MockitoBean', 'Spring\'s way to put a mock into a test context.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@ExtendWith(MockitoExtension.class)
class RefundServiceTest {
    @Mock PaymentProvider provider;
    @Mock LedgerClient ledger;
    @InjectMocks RefundService service;

    @Test
    void refundsThroughProviderAndLedger() {
        when(provider.refund("ch_1", 25000L)).thenReturn(RefundResult.ok("re_1"));
        service.refund("ch_1", new BigDecimal("250.00"));
        verify(ledger).post(argThat(e -> e.amount().compareTo(new BigDecimal("-250")) == 0));
    }
}`,
    },
    readMore: [
      { title: 'Bean overriding in tests', url: 'https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/bean-overriding.html', note: 'Spring Framework reference: @MockitoBean and @MockitoSpyBean' },
      { title: 'BigDecimal', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html', note: 'Java SE 25 API: equals vs compareTo' },
    ],
  },
  sayIt: 'I use Mockito for boundaries I do not own: the payment provider, the clock, an external ledger API. With MockitoExtension strict stubs are on, so unused or mismatched stubs fail fast. The common traps: mixing raw values with matchers, which needs eq(); BigDecimal stubs that do not match because equals compares scale, so I match with compareTo; and stubbing spies with when(), which calls the real method, so I use doReturn or, better, a fake. I avoid verifying every internal call because those tests break on harmless refactors; I assert outcomes, and use ArgumentCaptor when I need to check exactly what was sent out. In Spring tests I use @MockitoBean, which replaced Boot\'s @MockBean, and keep mocks consistent to preserve context caching.',
  demoTitle: 'Follow the mock',
  demoIntro: 'Pick a scenario and step through what the mock records, matches and returns.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Mockito scenarios'),
  code: [
    {
      label: 'What to mock',
      note: 'Mock the edges of your system, not its middle.',
      bad: { title: 'Everything mocked', code: `@Mock AccountRepository accounts;
@Mock FeeCalculator fees;           // pure logic, why mock?
@Mock TransferValidator validator;  // pure logic
@InjectMocks TransferService service;
// test verifies 9 interactions and asserts nothing about balances` },
      good: { title: 'Boundaries mocked', code: `FeeCalculator fees = new FeeCalculator(RATE, CAP);         // real
TransferValidator validator = new TransferValidator(LIMITS); // real
@Mock PaymentProvider provider;                             // external
Clock clock = Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC);` },
    },
    {
      label: 'Quick fixes',
      lang: 'text',
      code: `Symptom                                   Likely cause / fix
UnnecessaryStubbingException              unused stub: delete it
PotentialStubbingProblem                  stub args differ from call args
InvalidUseOfMatchersException             mixed matchers and values: use eq()
NullPointerException from a mock          no stub matched (BigDecimal scale?)
Real method ran during stubbing           spy + when(): use doReturn()
Wanted but not invoked                    code path not reached, or wrong args`,
    },
  ],
  misconceptions: [
    { wrong: 'More mocks make a better unit test.', right: 'Mocking your own logic tests nothing real. Mock external boundaries.' },
    { wrong: 'A stub with new BigDecimal("100.00") matches 100.', right: 'equals() compares scale, so it does not. Use compareTo via argThat.' },
    { wrong: 'when(spy.method()) is safe.', right: 'It calls the real method first. Use doReturn().when(spy).method().' },
    { wrong: 'verify() is how you check behaviour.', right: 'Prefer asserting results; verify calls to external systems where the call is the behaviour.' },
  ],
  followUps: [
    { q: 'Can Mockito mock final classes and static methods?', a: 'Yes. Mockito 5 uses the inline mock maker by default, and mockStatic works in a try-with-resources block. Needing it often is a design smell.' },
    { q: 'How do you control time in tests?', a: 'Inject a java.time.Clock and pass Clock.fixed in tests instead of mocking LocalDateTime.now().' },
    { q: 'Mockito warns about a dynamically loaded agent on new JDKs. What do you do?', a: 'Configure Mockito as a Java agent in the build (Surefire argLine) as its documentation describes, since future JDKs will block dynamic loading.' },
    { q: 'When are spies acceptable?', a: 'Rarely, for legacy code you cannot restructure yet. Prefer a small fake or extracting the collaborator.' },
  ],
  quiz: [
    {
      q: 'What does MockitoExtension do with a stub that the test never uses?',
      options: ['Ignores it', 'Fails with UnnecessaryStubbingException', 'Logs a warning only', 'Uses it in the next test'],
      answer: 1,
      explain: 'Strict stubs are the default with the JUnit 5 extension.',
    },
    {
      q: 'Which stub is valid?',
      options: ['when(psp.charge(any(), 4999L))', 'when(psp.charge(req, anyLong()))', 'when(psp.charge(any, eq))', 'when(psp.charge(any(), eq(4999L)))'],
      answer: 3,
      explain: 'All arguments must be matchers once one is.',
    },
    {
      q: 'A stub for quote(new BigDecimal("100.00")) is not used when the code calls quote(new BigDecimal("100")). Why?',
      options: ['BigDecimal.equals compares scale, so the arguments differ', 'Mockito cannot stub BigDecimal', 'The mock was reset', 'Stubs only match primitives'],
      answer: 0,
      explain: 'Use argThat with compareTo for money values.',
    },
    {
      q: 'How do you stub a method on a spy without running the real method?',
      options: ['when(spy.m()).thenReturn(x)', 'verify(spy).m()', 'doReturn(x).when(spy).m()', 'spy.m() = x'],
      answer: 2,
      explain: 'doReturn registers the stub without invoking the method.',
    },
    {
      q: 'Which collaborator is the best candidate for a mock in a TransferService unit test?',
      options: ['FeeCalculator (pure logic)', 'The external payment provider client', 'BigDecimal', 'The DTO being returned'],
      answer: 1,
      explain: 'Mock what you do not own and cannot run cheaply.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
