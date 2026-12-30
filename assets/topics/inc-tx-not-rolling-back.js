// Incidents: @Transactional not rolling back. The demo follows a two-leg ledger transfer that
// half-commits: checked exceptions, self-invocation, swallowed errors, rollback-only surprises,
// side effects on other threads, and the fixed version.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DB = { id: 'db', lane: 'side', label: 'Ledger database', sub: 'debits and credits' };

const SCENARIOS = [
  {
    id: 'checked', label: 'A checked exception',
    intro: 'LedgerService.transfer() debits account A, then credits account B. Crediting a frozen account throws AccountFrozenException, which extends Exception.',
    nodes: [
      { id: 'start', label: 'transfer() starts', sub: 'transaction begins' },
      { id: 'debit', label: 'debit A ₹10,000', sub: 'row written' },
      { id: 'credit', label: 'credit B', sub: 'AccountFrozenException' },
      { id: 'commit', label: 'proxy commits', sub: 'checked exception' },
      DB,
    ],
    steps: [
      { node: 'start', text: 'The transactional proxy opens a transaction.' },
      { node: 'debit', text: 'The debit row is written.' },
      { node: 'credit', text: 'The credit fails with a checked exception.' },
      { node: 'commit', text: 'By default Spring rolls back only for RuntimeException and Error. For a checked exception it commits, then rethrows.', kind: 'bad' },
      { node: 'db', text: '₹10,000 left account A and arrived nowhere. The ledger no longer balances.', kind: 'bad' },
    ],
    outcome: { text: 'Debit kept, credit missing', ok: false, facts: [['Default', 'rollback on unchecked only'], ['Fix', 'rollbackFor or ALL_EXCEPTIONS']] },
    code: `@Transactional
public void transfer(long from, long to, BigDecimal amount) throws AccountFrozenException {
    ledger.debit(from, amount);
    ledger.credit(to, amount);      // throws a checked exception -> commit!
}`,
  },
  {
    id: 'selfcall', label: 'Called from inside the class',
    intro: 'A new public method handleRequest() validates input and then calls this.transfer(), which is the @Transactional one.',
    nodes: [
      { id: 'ctrl', label: 'controller', sub: 'calls handleRequest()' },
      { id: 'proxy', label: 'proxy', sub: 'no annotation here' },
      { id: 'inner', label: 'this.transfer()', sub: 'bypasses proxy' },
      { id: 'saves', label: 'each save auto-commits', sub: 'no transaction' },
      DB,
    ],
    steps: [
      { node: 'ctrl', text: 'The controller calls handleRequest() on the proxy.' },
      { node: 'proxy', text: 'handleRequest() is not transactional, so the proxy just calls through.' },
      { node: 'inner', text: 'this.transfer() is a plain call on the real object. The @Transactional advice never runs.', kind: 'bad' },
      { node: 'saves', text: 'Each repository call runs in its own short transaction and commits immediately.' },
      { node: 'db', text: 'When the credit fails, the debit is already committed. Annotate the entry point or move transfer() to another bean.', kind: 'bad' },
    ],
    outcome: { text: 'Each save committed alone', ok: false, facts: [['Cause', 'self-invocation'], ['Spot it', 'no "Creating new transaction" in logs']] },
    code: `logging.level.org.springframework.transaction.interceptor=TRACE
# a transactional call logs "Getting transaction for [...LedgerService.transfer]"`,
  },
  {
    id: 'swallow', label: 'An exception caught and logged',
    intro: 'To "avoid 500s", someone wrapped the body of transfer() in try/catch and logged the error.',
    nodes: [
      { id: 'debit', label: 'debit A', sub: 'written' },
      { id: 'credit', label: 'credit B fails', sub: 'DataIntegrityViolation' },
      { id: 'catch', label: 'catch (Exception e)', sub: 'log.error, return' },
      { id: 'commit', label: 'proxy commits', sub: 'method returned normally' },
      DB,
    ],
    steps: [
      { node: 'debit', text: 'The debit is written.' },
      { node: 'credit', text: 'The credit throws a runtime exception, which would normally cause a rollback.' },
      { node: 'catch', text: 'The catch block logs it and the method returns normally.', kind: 'bad' },
      { node: 'commit', text: 'The proxy only sees a normal return, so it commits.' },
      { node: 'db', text: 'Half a transfer is committed, and the API even answers 200. Rethrow, or call setRollbackOnly().', kind: 'bad' },
    ],
    outcome: { text: 'Error logged, half a transfer committed', ok: false, facts: [['Proxy sees', 'normal return'], ['Fix', 'rethrow']] },
    code: `try {
    ledger.debit(from, amount);
    ledger.credit(to, amount);
} catch (Exception e) {
    log.error("transfer failed", e);
    throw new TransferFailedException(e);   // runtime: proxy rolls back
}`,
  },
  {
    id: 'rollbackonly', label: 'Rollback-only surprise',
    intro: 'transfer() calls feeService.charge(), also @Transactional (REQUIRED). The fee call fails; transfer() catches it and carries on without a fee.',
    nodes: [
      { id: 'outer', label: 'transfer()', sub: 'transaction T' },
      { id: 'inner', label: 'feeService.charge()', sub: 'joins T, throws' },
      { id: 'mark', label: 'T marked rollback-only', sub: 'by inner proxy' },
      { id: 'commit', label: 'outer tries to commit', sub: 'UnexpectedRollbackException' },
      DB,
    ],
    steps: [
      { node: 'outer', text: 'The outer method starts transaction T.' },
      { node: 'inner', text: 'The fee service joins T and throws a runtime exception.' },
      { node: 'mark', text: 'Its proxy cannot roll back a transaction it did not start, so it marks T rollback-only.' },
      { node: 'commit', text: 'The outer method caught the exception and returns normally, so its proxy tries to commit.' },
      { node: 'db', text: 'T is rolled back anyway, and the caller gets UnexpectedRollbackException. Data is safe, but the error is confusing.', kind: 'ok' },
    ],
    outcome: { text: 'Whole transfer rolled back, loudly', ok: true, facts: [['Joined tx', 'one fate for all'], ['If fee is optional', 'REQUIRES_NEW or no catch']] },
    code: `org.springframework.transaction.UnexpectedRollbackException:
  Transaction silently rolled back because it has been marked as rollback-only`,
  },
  {
    id: 'async', label: 'Side effect on another thread',
    intro: 'Inside transfer(), notifier.sendSms() is @Async. The transfer later fails and rolls back.',
    nodes: [
      { id: 'tx', label: 'transfer() transaction', sub: 'debit + credit' },
      { id: 'sms', label: '@Async sendSms()', sub: 'other thread, now' },
      { id: 'fail', label: 'later failure', sub: 'rollback' },
      { id: 'customer', label: 'customer told "sent"', sub: 'money not moved' },
      DB,
    ],
    steps: [
      { node: 'tx', text: 'The transfer writes both legs.' },
      { node: 'sms', text: 'The SMS is queued on another thread, which knows nothing about the transaction.', kind: 'bad' },
      { node: 'fail', text: 'A limit check fails afterwards and the transaction rolls back.' },
      { node: 'db', text: 'The ledger is correct: nothing moved.' },
      { node: 'customer', text: 'But the customer already received "₹10,000 sent". Publish an event and send it with @TransactionalEventListener after commit.', kind: 'bad' },
    ],
    outcome: { text: 'Customer notified of a rolled-back transfer', ok: false, facts: [['Rule', 'side effects after commit'], ['Tool', '@TransactionalEventListener']] },
    code: `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void on(TransferCompleted e) { sms.send(e.customerPhone(), e.message()); }`,
  },
  {
    id: 'fixed', label: 'The fixed transfer',
    intro: 'The team switches to unchecked domain exceptions, sets rollback for all exceptions, and moves notifications after commit.',
    nodes: [
      { id: 'proxy', label: 'proxy starts tx', sub: 'rollbackOn ALL' },
      { id: 'debit', label: 'debit A', sub: 'written' },
      { id: 'credit', label: 'credit B fails', sub: 'any exception' },
      { id: 'rollback', label: 'rollback', sub: 'event discarded' },
      DB,
    ],
    steps: [
      { node: 'proxy', text: 'The controller calls the service through the proxy, so the transaction starts.' },
      { node: 'debit', text: 'The debit is written.' },
      { node: 'credit', text: 'The credit fails.' },
      { node: 'rollback', text: 'Any exception rolls back, and the TransferCompleted event is never delivered.' },
      { node: 'db', text: 'Neither leg is stored, no SMS is sent, and the client gets a clear error.', kind: 'ok' },
    ],
    outcome: { text: 'Both legs rolled back', ok: true, facts: [['Config', 'rollbackOn = ALL_EXCEPTIONS'], ['Notify', 'after commit']] },
    code: `@Configuration
@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)
class TxConfig { }`,
  },
];

export const lesson = {
  prefix: 'rb',
  description: 'Production incident: @Transactional not rolling back in a Spring Boot ledger. Checked exceptions and the default rollback rules, rollbackOn ALL_EXCEPTIONS, self-invocation, swallowed exceptions, rollback-only and UnexpectedRollbackException, async side effects, and @TransactionalEventListener.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Framework 7.x'],
  basics: {
    what: [
      'A money transfer has two legs: a debit and a credit. Both must commit or neither. When @Transactional silently fails to roll back, the ledger stops balancing.',
      'The causes are few and repeat across teams: checked exceptions, calls that bypass the proxy, swallowed exceptions, and side effects outside the transaction.',
    ],
    how: [
      '@Transactional works through a proxy. The proxy starts the transaction, calls your method, and commits or rolls back depending on how the method ends.',
      'By default it rolls back only on RuntimeException and Error. Checked exceptions commit unless you add rollbackFor or switch to RollbackOn.ALL_EXCEPTIONS.',
      'A call from inside the same object (this.method()) skips the proxy, so no transaction starts there.',
      'If you catch an exception and return normally, the proxy sees success and commits.',
      'Work on other threads (@Async, executors) and calls to other systems are not part of the transaction. Do them after commit.',
    ],
    terms: [
      ['Rollback rule', 'Which exceptions cause rollback.'],
      ['Self-invocation', 'A method calling another method on this.'],
      ['Rollback-only', 'A joined transaction that can no longer commit.'],
      ['REQUIRED', 'Join the current transaction or start one.'],
      ['REQUIRES_NEW', 'Suspend the current one and start a separate transaction.'],
      ['AFTER_COMMIT', 'Run a listener only if the transaction commits.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Service
class LedgerService {
    private final LedgerRepository ledger;
    private final ApplicationEventPublisher events;

    @Transactional(rollbackFor = Exception.class)
    public void transfer(long from, long to, BigDecimal amount) {
        ledger.debit(from, amount);
        ledger.credit(to, amount);
        events.publishEvent(new TransferCompleted(from, to, amount));   // delivered after commit
    }
}`,
    },
    readMore: [
      { title: 'Using @Transactional', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html', note: 'Spring Framework reference: proxies, self-invocation, rollbackOn' },
      { title: 'Rolling back a declarative transaction', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html', note: 'Spring Framework reference: default rollback rules' },
      { title: 'Transaction-bound events', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html', note: 'Spring Framework reference: @TransactionalEventListener' },
    ],
  },
  sayIt: 'When a ledger half-commits, I check four things. First, the exception type: Spring rolls back only on unchecked exceptions by default, so a checked exception commits the debit; I use unchecked domain exceptions or set rollbackOn ALL_EXCEPTIONS. Second, whether the call went through the proxy: self-invocation means no transaction at all, which TRACE logs on the transaction interceptor show quickly. Third, swallowed exceptions: a catch that returns normally means commit, so rethrow or mark rollback-only. Fourth, side effects: SMS, emails and calls to other systems are outside the transaction, so I publish events and handle them with @TransactionalEventListener after commit. A joined REQUIRED call that fails marks the whole transaction rollback-only, which surfaces as UnexpectedRollbackException if the outer code catches and continues.',
  demoTitle: 'Replay the incident',
  demoIntro: 'Step through each way the transfer half-commits, then the fixed version.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Transaction rollback scenarios'),
  code: [
    {
      label: 'Domain exceptions',
      note: 'Unchecked domain exceptions roll back with no extra configuration.',
      bad: { title: 'Checked', code: `public class InsufficientFundsException extends Exception { ... }   // commits by default` },
      good: { title: 'Unchecked', code: `public class InsufficientFundsException extends RuntimeException { ... }   // rolls back` },
    },
    {
      label: 'Test that proves rollback',
      code: `@SpringBootTest
class LedgerServiceRollbackTest {
    @Autowired LedgerService service;
    @Autowired LedgerRepository ledger;

    @Test
    void failedCreditLeavesNoDebit() {
        assertThatThrownBy(() -> service.transfer(A, FROZEN, new BigDecimal("10000")))
            .isInstanceOf(AccountFrozenException.class);
        assertThat(ledger.entriesFor(A)).isEmpty();      // not @Transactional on the test!
    }
}`,
    },
    {
      label: 'Triage checklist',
      lang: 'text',
      code: `1. Which exception? checked -> commits by default
2. Through the proxy? self-call, private/final method, new LedgerService()
3. Caught and swallowed? proxy sees normal return
4. Right transaction manager? two DataSources, wrong @Transactional("...")
5. Other threads or systems? @Async, executors, HTTP calls, Kafka sends
6. Proof: TRACE org.springframework.transaction.interceptor`,
    },
  ],
  misconceptions: [
    { wrong: '@Transactional rolls back on any exception.', right: 'Only on RuntimeException and Error, unless you configure rollback rules.' },
    { wrong: 'Annotating a method always makes it transactional.', right: 'Only calls through the Spring proxy are; internal calls are not.' },
    { wrong: 'Catching the exception keeps the transaction healthy.', right: 'Returning normally commits partial work; in a joined transaction it may still be rollback-only.' },
    { wrong: 'A @Transactional test proves rollback works.', right: 'Test transactions roll back everything anyway. Test without @Transactional and assert the data.' },
  ],
  followUps: [
    { q: 'When would you use REQUIRES_NEW?', a: 'For work that must be kept even if the caller rolls back, such as an audit record of a failed attempt. Beware it holds a second connection.' },
    { q: 'Why might @Transactional on a private method do nothing?', a: 'Proxies cannot intercept private methods. Since Spring 6, protected and package-visible methods work with class-based proxies, but private never does.' },
    { q: 'How do you keep a database write and a Kafka message consistent?', a: 'Use the transactional outbox: write the message to an outbox table in the same transaction and publish it afterwards.' },
    { q: 'What about two databases in one transfer?', a: 'Avoid it, or use a saga with compensations. Distributed (XA) transactions are rarely worth the cost.' },
  ],
  review: [
    {
      title: 'Ledger out of balance by ₹4.2 lakh',
      brief: 'The nightly reconciliation shows debits without matching credits. All affected transfers went to frozen accounts.',
      evidence: [
        { label: 'LedgerService.java', code: `@Transactional
public void transfer(long from, long to, BigDecimal amount) throws AccountFrozenException {
    ledger.debit(from, amount);
    accounts.assertNotFrozen(to);         // throws AccountFrozenException
    ledger.credit(to, amount);
}` },
        { label: 'AccountFrozenException.java', code: `public class AccountFrozenException extends Exception { ... }` },
        { label: 'Log', lang: 'log', code: `TRACE ...TransactionInterceptor : Completing transaction for [LedgerService.transfer] after exception: AccountFrozenException` },
      ],
      diagnosis: {
        prompt: 'Why did the debits stay?',
        options: [
          { text: 'AccountFrozenException is checked, and Spring commits on checked exceptions by default. The debit was committed before the exception reached the caller.', points: 50, why: 'Right. "Completing transaction" after a checked exception means commit.' },
          { text: 'The method is not called through the proxy.', points: 10, why: 'The interceptor log shows it is.' },
          { text: 'The database does not support transactions.', points: 5, why: 'Other rollbacks work.' },
          { text: 'The credit was written to the wrong account.', points: 0, why: 'The credit never happened.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Make domain exceptions unchecked (or set rollbackOn = ALL_EXCEPTIONS), check the frozen state before debiting, add a rollback test without @Transactional, and repair the affected entries.', points: 50, why: 'Best. Fixes this class of bug and the data.' },
          { text: 'Add rollbackFor = AccountFrozenException.class to this method only.', points: 30, why: 'Fixes this case; the next checked exception has the same bug.' },
          { text: 'Catch the exception and manually reverse the debit.', points: 10, why: 'Fragile and can fail itself.' },
          { text: 'Run reconciliation more often.', points: 5, why: 'Detects, does not prevent.' },
        ],
      },
      explain: 'Checked exceptions commit by default. Make rollback rules explicit.',
    },
    {
      title: 'Refactor broke atomicity',
      brief: 'After adding input validation, failed transfers leave debits behind. Nothing changed in transfer() itself.',
      evidence: [
        { label: 'LedgerService.java', code: `public TransferResult handle(TransferRequest req) {
    validator.validate(req);
    return this.transfer(req.from(), req.to(), req.amount());
}

@Transactional
public TransferResult transfer(long from, long to, BigDecimal amount) { ... }` },
        { label: 'TransferController.java', code: `return ledgerService.handle(req);   // was: ledgerService.transfer(...)` },
      ],
      diagnosis: {
        prompt: 'What broke?',
        options: [
          { text: 'The controller now calls handle(), which calls this.transfer() inside the object, bypassing the proxy, so transfer() runs with no transaction.', points: 50, why: 'Right. Classic self-invocation.' },
          { text: 'The validator rolls back the transaction.', points: 5, why: 'There is no transaction to roll back.' },
          { text: 'transfer() must be private.', points: 0, why: 'Private would make it worse.' },
          { text: 'The isolation level changed.', points: 5, why: 'No configuration changed.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Put @Transactional on handle() (the entry point) or move validation to the controller and keep calling transfer() through the proxy; add a rollback test.', points: 50, why: 'Best. The transaction covers the whole operation.' },
          { text: 'Inject the service into itself and call self.transfer().', points: 25, why: 'Works but is confusing and easy to break again.' },
          { text: 'Switch to AspectJ weaving.', points: 15, why: 'Heavy change for a one-line fix.' },
          { text: 'Add @Transactional to the repository methods.', points: 10, why: 'Each still commits separately.' },
        ],
      },
      explain: 'Transactions start at proxy boundaries. Put them on the method callers actually call.',
    },
    {
      title: 'Customers told about failed transfers',
      brief: 'Customers receive "Transfer successful" SMS messages for transfers that do not appear in their statements.',
      evidence: [
        { label: 'LedgerService.java', code: `@Transactional
public void transfer(long from, long to, BigDecimal amount) {
    ledger.debit(from, amount);
    ledger.credit(to, amount);
    notifier.sendTransferSms(from, amount);   // @Async
    limits.recordDailyUsage(from, amount);    // can throw LimitExceededException (runtime)
}` },
        { label: 'Log', lang: 'log', code: `10:02:11.120 [task-3] SMS sent to +91-98xxxxx210: ₹10,000 sent
10:02:11.124 [http-7] Rolling back JDBC transaction ... LimitExceededException` },
      ],
      diagnosis: {
        prompt: 'Why did the SMS go out?',
        options: [
          { text: 'The SMS is sent on another thread immediately, before the transaction decides. The later LimitExceededException rolls back the ledger but cannot unsend the SMS.', points: 50, why: 'Right. The SMS is 4 ms before the rollback.' },
          { text: 'The rollback did not work.', points: 5, why: 'It did; the statements are correct.' },
          { text: 'The SMS provider is retrying.', points: 0, why: 'One SMS, sent once.' },
          { text: '@Async joins the transaction.', points: 10, why: 'It cannot; it runs on another thread.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Publish a TransferCompleted event and send the SMS from a @TransactionalEventListener(phase = AFTER_COMMIT), also moving the limit check before the ledger writes.', points: 50, why: 'Best. Notifications only follow committed transfers.' },
          { text: 'Remove @Async.', points: 20, why: 'The SMS still goes out before the failure.' },
          { text: 'Send a correction SMS on rollback.', points: 15, why: 'Customers still get the wrong first message.' },
          { text: 'Delay the SMS by 5 seconds.', points: 5, why: 'Timing hacks are not consistency.' },
        ],
      },
      explain: 'Side effects outside the database belong after commit.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
