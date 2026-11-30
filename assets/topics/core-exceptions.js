// Java core: exceptions and try-with-resources. The demo follows an exception up the call stack:
// checked versus unchecked, a swallowed exception, a lost cause, resources closed with suppressed
// exceptions, return in finally, and an ignored InterruptedException.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const STACK = { id: 'stack', lane: 'side', label: 'Call stack', sub: 'where the exception travels' };

const SCENARIOS = [
  {
    id: 'kinds', label: 'Checked and unchecked',
    intro: 'A service reads a file (IOException, checked) and validates an amount (IllegalArgumentException, unchecked). The method is @Transactional.',
    nodes: [
      { id: 'checked', label: 'IOException', sub: 'must be caught or declared' },
      { id: 'unchecked', label: 'IllegalArgumentException', sub: 'no declaration needed' },
      { id: 'tx', label: 'Spring rollback rule', sub: 'unchecked and Error by default' },
      { id: 'choice', label: 'choose deliberately', sub: 'recoverable vs bug' },
      STACK,
    ],
    steps: [
      { node: 'checked', text: 'Checked exceptions extend Exception but not RuntimeException. The compiler forces callers to catch them or declare throws.' },
      { node: 'unchecked', text: 'Unchecked exceptions extend RuntimeException. They usually mean a programming error or a broken precondition.' },
      { node: 'stack', text: 'Both travel up the stack the same way at runtime; the difference is only checked by the compiler.' },
      { node: 'tx', text: 'Spring\'s @Transactional rolls back by default on RuntimeException and Error, not on checked exceptions, unless you set rollbackFor.', kind: 'warn' },
      { node: 'choice', text: 'Use checked exceptions for conditions a caller can really handle; most application code uses unchecked ones with clear types.', kind: 'tx' },
    ],
    outcome: { text: 'Same at runtime, different for the compiler', ok: true, facts: [['Checked', 'Exception, not Runtime'], ['Rollback default', 'unchecked only']] },
    code: `@Transactional(rollbackFor = IOException.class)   // roll back on the checked one too
void importFile(Path p) throws IOException { ... }`,
  },
  {
    id: 'swallow', label: 'Swallowed exception',
    intro: 'A sync job wraps each record in try { ... } catch (Exception e) { } to "keep going". One day no records sync and there is nothing in the logs.',
    nodes: [
      { id: 'throw', label: 'SQLException on every record' },
      { id: 'catch', label: 'catch (Exception e) { }', sub: 'empty' },
      { id: 'silent', label: 'job reports success', sub: 'nothing synced' },
      { id: 'fix', label: 'log, count, rethrow', sub: 'or fail the job' },
      STACK,
    ],
    steps: [
      { node: 'throw', text: 'A schema change makes every insert fail.' },
      { node: 'stack', text: 'Each exception travels only as far as the empty catch block.' },
      { node: 'catch', text: 'The catch block does nothing, so the information is gone.', kind: 'bad' },
      { node: 'silent', text: 'The job finishes "successfully" with zero records synced.', kind: 'bad' },
      { node: 'fix', text: 'If you continue past a failure, log it with the exception, count failures, and fail the run above a threshold.', kind: 'ok' },
    ],
    outcome: { text: 'Failures invisible', ok: false, facts: [['Smell', 'empty catch block'], ['Minimum', 'log with the exception']] },
    code: `try {
    sync(record);
} catch (DataAccessException e) {
    failures++;
    log.warn("Sync failed for {}", record.id(), e);   // the exception as last argument logs the stack trace
}`,
  },
  {
    id: 'cause', label: 'Losing the cause',
    intro: 'A repository catches SQLException and throws new StorageException("save failed"). On-call sees only that message.',
    nodes: [
      { id: 'root', label: 'SQLException', sub: 'unique key violated' },
      { id: 'wrap', label: 'new StorageException(msg)', sub: 'no cause' },
      { id: 'log', label: 'log: "save failed"', sub: 'root cause gone' },
      { id: 'fix', label: 'pass the cause', sub: 'new StorageException(msg, e)' },
      STACK,
    ],
    steps: [
      { node: 'root', text: 'The database reports exactly what went wrong: a duplicate order number.' },
      { node: 'wrap', text: 'Translating to a domain exception is good practice, but here the original is not passed on.', kind: 'warn' },
      { node: 'stack', text: 'The new exception\'s stack trace starts in the repository and has no "Caused by" section.', kind: 'bad' },
      { node: 'log', text: 'The log says only "save failed". Diagnosing takes hours.', kind: 'bad' },
      { node: 'fix', text: 'Always pass the original as the cause. The log then shows the full chain, ending with the SQL error.', kind: 'ok' },
    ],
    outcome: { text: 'Root cause lost', ok: false, facts: [['Rule', 'wrap with the cause'], ['Log shows', 'Caused by: ...']] },
    code: `catch (SQLException e) {
    throw new StorageException("Saving order " + id + " failed", e);
}`,
  },
  {
    id: 'twr', label: 'try-with-resources',
    intro: 'Code opens a Connection and a PreparedStatement in try-with-resources. The query throws, and closing the statement throws too.',
    nodes: [
      { id: 'open', label: 'open conn, then stmt' },
      { id: 'body', label: 'query throws', sub: 'primary exception' },
      { id: 'close', label: 'close stmt, then conn', sub: 'reverse order' },
      { id: 'suppressed', label: 'close error suppressed', sub: 'attached to primary' },
      STACK,
    ],
    steps: [
      { node: 'open', text: 'Resources are created in order; each must implement AutoCloseable.' },
      { node: 'body', text: 'The query fails. This is the exception that matters.' },
      { node: 'close', text: 'Before the exception leaves the block, resources are closed in reverse order: statement first, then connection.', kind: 'ok' },
      { node: 'suppressed', text: 'The statement\'s close also throws. Instead of replacing the query error, it is added with addSuppressed.', kind: 'ok' },
      { node: 'stack', text: 'The caller gets the query exception, and getSuppressed() holds the close failure. Old finally blocks often lost the original.', kind: 'tx' },
    ],
    outcome: { text: 'Closed in reverse, nothing lost', ok: true, facts: [['Close order', 'reverse of opening'], ['Close errors', 'getSuppressed()']] },
    code: `try (Connection c = ds.getConnection();
     PreparedStatement ps = c.prepareStatement(sql)) {
    return ps.executeQuery();   // if this throws, ps then c are closed
}`,
  },
  {
    id: 'finally', label: 'return in finally',
    intro: 'A helper returns a default from finally "to be safe". A NullPointerException is thrown in the try block.',
    nodes: [
      { id: 'throw', label: 'NPE in try' },
      { id: 'finally', label: 'finally { return -1; }' },
      { id: 'gone', label: 'exception discarded', sub: 'caller gets -1' },
      { id: 'fix', label: 'no return in finally', sub: 'only cleanup' },
      STACK,
    ],
    steps: [
      { node: 'throw', text: 'The try block throws, and the JVM runs finally before propagating.' },
      { node: 'finally', text: 'finally completes with a return statement.', kind: 'warn' },
      { node: 'stack', text: 'A finally that completes abruptly, by return or throw, replaces whatever the try was doing. The NPE is dropped.', kind: 'bad' },
      { node: 'gone', text: 'The caller receives -1 as if all was well. The bug is hidden.', kind: 'bad' },
      { node: 'fix', text: 'Use finally only for cleanup, or better, try-with-resources. Compilers and linters warn about this.', kind: 'ok' },
    ],
    outcome: { text: 'Exception silently discarded', ok: false, facts: [['Cause', 'return in finally'], ['Rule', 'finally for cleanup only']] },
    code: `int parse(String s) {
    try {
        return Integer.parseInt(s.strip());
    } finally {
        return -1;   // always wins, hides every exception
    }
}`,
  },
  {
    id: 'interrupted', label: 'Ignoring InterruptedException',
    intro: 'A worker loop calls queue.take() and catches InterruptedException with an empty block. During shutdown the application hangs.',
    nodes: [
      { id: 'interrupt', label: 'shutdownNow() interrupts' },
      { id: 'catch', label: 'catch and ignore', sub: 'flag cleared' },
      { id: 'loop', label: 'loop continues', sub: 'blocks again' },
      { id: 'fix', label: 'restore and exit', sub: 'Thread.currentThread().interrupt()' },
      STACK,
    ],
    steps: [
      { node: 'interrupt', text: 'Shutdown interrupts the worker thread to ask it to stop.' },
      { node: 'stack', text: 'take() throws InterruptedException, and clears the thread\'s interrupt flag when it does.' },
      { node: 'catch', text: 'The empty catch drops the request. The flag is now false.', kind: 'bad' },
      { node: 'loop', text: 'The loop calls take() again and blocks. Shutdown waits for the timeout or hangs.', kind: 'bad' },
      { node: 'fix', text: 'Either exit the loop, or restore the flag with Thread.currentThread().interrupt() so code above can see it.', kind: 'ok' },
    ],
    outcome: { text: 'Shutdown hangs', ok: false, facts: [['Interrupt', 'a request to stop'], ['Fix', 'restore the flag or exit']] },
    code: `while (!Thread.currentThread().isInterrupted()) {
    try {
        handle(queue.take());
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();   // keep the request visible
        break;
    }
}`,
  },
];

export const lesson = {
  prefix: 'ex',
  description: 'Java exceptions explained: checked versus unchecked, Spring rollback rules, swallowed exceptions, wrapping with a cause, try-with-resources with reverse close order and suppressed exceptions, return in finally, and handling InterruptedException.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'An exception signals that something went wrong. It stops normal execution and travels up the call stack until a catch block handles it, or the thread ends.',
      'Java has checked exceptions, which the compiler makes you handle or declare, and unchecked exceptions (RuntimeException and its subclasses) that it does not.',
    ],
    how: [
      'Throwable has two branches: Error for serious JVM problems you should not catch, and Exception. RuntimeException, under Exception, is the root of unchecked exceptions.',
      'Catch an exception only where you can do something useful: recover, retry, translate it, or add context. Otherwise let it propagate.',
      'When translating, pass the original as the cause so the stack trace keeps the full chain.',
      'try-with-resources closes every AutoCloseable resource in reverse order, even on exceptions, and records close failures as suppressed exceptions.',
      'finally always runs; use it only for cleanup. A return or throw inside finally replaces the original outcome.',
    ],
    terms: [
      ['Checked exception', 'Must be caught or declared with throws.'],
      ['Unchecked exception', 'A RuntimeException; no declaration required.'],
      ['Cause', 'The underlying exception wrapped by another, shown as "Caused by".'],
      ['Suppressed exception', 'A secondary exception attached to the primary one.'],
      ['AutoCloseable', 'Interface required for try-with-resources.'],
      ['Multi-catch', 'catch (A | B e) handles several types in one block.'],
    ],
    example: {
      title: 'Smallest example',
      code: `List<String> readLines(Path file) {
    try (BufferedReader r = Files.newBufferedReader(file)) {
        return r.lines().toList();
    } catch (IOException e) {
        throw new UncheckedIOException("Cannot read " + file, e);   // keep the cause
    }
}`,
    },
    readMore: [
      { title: 'Exceptions', url: 'https://docs.oracle.com/javase/tutorial/essential/exceptions/index.html', note: 'The Java Tutorials: exceptions and try-with-resources' },
      { title: 'Throwable', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Throwable.html', note: 'Java 25 API: causes and suppressed exceptions' },
      { title: 'Rolling back a declarative transaction', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html', note: 'Spring Framework reference: default rollback rules' },
    ],
  },
  sayIt: 'Checked exceptions are enforced by the compiler and suit conditions a caller can really handle; unchecked ones signal bugs or broken preconditions, and most application code uses specific unchecked types. At runtime they behave the same, but Spring\'s @Transactional only rolls back on unchecked exceptions by default. I catch only where I can add value, I never swallow exceptions, and when I translate one I pass the original as the cause. For resources I use try-with-resources, which closes them in reverse order and keeps close failures as suppressed exceptions instead of losing the original. I never return from finally, because it discards the exception, and when I catch InterruptedException I restore the interrupt flag or exit.',
  demoTitle: 'Follow the exception',
  demoIntro: 'Pick a scenario and step through where the exception goes, and what is kept or lost.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Exception scenarios'),
  code: [
    {
      label: 'Resources',
      note: 'Let the language close things.',
      bad: { title: 'Manual finally', code: `InputStream in = Files.newInputStream(p);
try {
    return in.readAllBytes();
} finally {
    in.close();          // if this throws, it replaces the read error
}` },
      good: { title: 'try-with-resources', code: `try (InputStream in = Files.newInputStream(p)) {
    return in.readAllBytes();
}                        // close errors become suppressed` },
    },
    {
      label: 'Translate',
      note: 'Add context, keep the cause.',
      bad: { title: 'Cause dropped', code: `catch (IOException e) {
    throw new ReportException("failed");
}` },
      good: { title: 'Specific type, context, cause', code: `catch (IOException e) {
    throw new ReportException("Report " + reportId + " could not be written to " + path, e);
}` },
    },
    {
      label: 'Custom exception',
      code: `public class InsufficientFundsException extends RuntimeException {
    private final AccountId account;
    private final Money shortBy;

    public InsufficientFundsException(AccountId account, Money shortBy) {
        super("Account " + account + " is short by " + shortBy);
        this.account = account;
        this.shortBy = shortBy;
    }
    public AccountId account() { return account; }
    public Money shortBy() { return shortBy; }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'Catching Exception everywhere makes code robust.', right: 'It hides bugs and catches things you cannot handle. Catch specific types where you can act.' },
    { wrong: 'finally does not run if the try block returns.', right: 'It runs on return, on exceptions and on break. Only System.exit or a JVM crash skips it.' },
    { wrong: 'A changed variable in finally changes the returned value.', right: 'The return value is computed before finally runs. Changing a local primitive in finally has no effect on it.' },
    { wrong: '@Transactional rolls back on every exception.', right: 'By default only on RuntimeException and Error. Checked exceptions commit unless rollbackFor says otherwise.' },
    { wrong: 'Exceptions are too slow to use.', right: 'Throwing is not free, mostly due to stack trace capture, but for genuinely exceptional cases the cost does not matter. Do not use them for normal control flow.' },
  ],
  followUps: [
    { q: 'Should you ever catch Throwable or Error?', a: 'Almost never. Errors like OutOfMemoryError leave the JVM in an unknown state. Top-level frameworks may catch them to log before exiting.' },
    { q: 'What is exception chaining?', a: 'Wrapping one exception in another as its cause. The stack trace prints each level with "Caused by", so context is added without losing the root.' },
    { q: 'What happens to an exception in a thread nobody joins?', a: 'It ends that thread and goes to the thread\'s UncaughtExceptionHandler, which by default prints it. With an ExecutorService, it is stored in the Future instead.' },
    { q: 'Can you rethrow a checked exception from a lambda?', a: 'Not from the standard functional interfaces, which do not declare checked exceptions. Wrap it in an unchecked one, such as UncheckedIOException, or use a custom interface.' },
    { q: 'When is a custom exception type worth it?', a: 'When callers or handlers treat it differently, for example mapping it to a specific HTTP status, or when it carries useful data like the account and amount.' },
  ],
  predict: [
    {
      q: 'What does f() return?',
      code: `static int f() {
    int x = 1;
    try {
        return x;
    } finally {
        x = 2;
    }
}`,
      options: ['2', '1', 'It does not compile', '0'],
      answer: 1,
      explain: 'The return value 1 is saved before finally runs. Changing x afterwards does not affect it.',
    },
    {
      q: 'R prints "close " plus its name when closed. What is printed?',
      code: `try (R a = new R("a"); R b = new R("b")) {
    System.out.print("body ");
}`,
      options: ['body close a close b', 'close a close b body', 'close b close a body', 'body close b close a'],
      answer: 3,
      explain: 'Resources are closed after the body, in reverse order of declaration.',
    },
    {
      q: 'R\'s close() throws IllegalStateException. What is printed?',
      code: `try (R a = new R("a")) {
    throw new RuntimeException("body");
} catch (Exception e) {
    System.out.println(e.getMessage() + " " + e.getSuppressed().length);
}`,
      options: ['body 1', 'body 0', 'close a 1', 'close a 0'],
      answer: 0,
      explain: 'The body exception is primary; the close failure is attached to it as a suppressed exception.',
    },
  ],
  quiz: [
    {
      q: 'Which of these is a checked exception?',
      options: ['NullPointerException', 'IOException', 'IllegalStateException', 'ArithmeticException'],
      answer: 1,
      explain: 'IOException extends Exception but not RuntimeException, so the compiler checks it.',
    },
    {
      q: 'A @Transactional method throws a checked exception with default settings. What happens to the transaction?',
      options: ['It rolls back', 'It is suspended', 'It is retried', 'It commits'],
      answer: 3,
      explain: 'By default Spring rolls back only on unchecked exceptions and errors.',
    },
    {
      q: 'Why pass the original exception when throwing a new one?',
      options: ['To keep the root cause in the stack trace', 'To make it checked', 'To avoid a compiler error', 'To make it faster'],
      answer: 0,
      explain: 'The cause appears as "Caused by" and shows what really failed.',
    },
    {
      q: 'What happens to an exception from the try block if finally executes return?',
      options: ['It is rethrown after the return', 'It becomes suppressed', 'It is discarded', 'The program exits'],
      answer: 2,
      explain: 'An abrupt finally replaces the try block\'s outcome, losing the exception.',
    },
    {
      q: 'What should a worker do when it catches InterruptedException and cannot exit immediately?',
      options: ['Ignore it', 'Restore the flag with Thread.currentThread().interrupt()', 'Call System.exit', 'Throw an Error'],
      answer: 1,
      explain: 'Restoring the flag keeps the stop request visible to the code above.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
