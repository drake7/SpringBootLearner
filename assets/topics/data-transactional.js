// Flagship lesson: @Transactional (proxy trap, propagation, rollback rules).
// The flow diagram is driven by a small, deterministic model of Spring's TransactionInterceptor +
// AbstractPlatformTransactionManager, so every outcome shown is computed, not hard-coded.
import { h } from '../lib/dom.js';
import { renderFlow } from '../lib/flow.js';
import { codeBlock } from '../quiz.js';
import { renderLesson } from '../lib/kit.js';

// ---------------------------------------------------------------------------
// Simulation engine (pure; exported so tests can assert outcomes)
// ---------------------------------------------------------------------------
export const DEFAULTS = {
  entry: 'proxy',      // 'proxy': controller calls placeOrder() on the bean | 'self': process() calls this.placeOrder()
  call: 'proxy',       // 'proxy': record() on another bean (AuditService) | 'self': this.record() inside OrderService
  prop: 'REQUIRED',    // propagation on record(): REQUIRED | REQUIRES_NEW | NESTED
  tm: 'jpa',           // 'jpa': JpaTransactionManager (Boot default with JPA) | 'jdbc': DataSourceTransactionManager
  throwAt: 'none',     // 'none' | 'inner' (record() throws) | 'outer' (placeOrder() throws after record())
  exType: 'runtime',   // 'runtime' (IllegalStateException) | 'checked' (IOException)
  rollbackFor: false,  // rollbackFor = Exception.class on both methods
  catchInner: false,   // placeOrder() wraps the record() call in try/catch
};

class SimEx extends Error {
  constructor(name, checked) { super(name); this.exName = name; this.checked = checked; }
}

export function simulate(input) {
  const cfg = { ...DEFAULTS, ...input };
  const log = [];
  const db = { orders: 'none', audit_log: 'none' };
  let txSeq = 0, held = 0, peak = 0, cur = null;
  const NODE = { Controller: 'controller', TxManager: 'txm', 'placeOrder()': 'svc', OrderService: 'svc', 'record()': 'rec' };
  const say = (who, msg, kind = '', node = NODE[who]) => log.push({ who, msg, kind, node, db: { ...db } });
  const rollbackOn = (ex) => !ex.checked || cfg.rollbackFor;
  const mkEx = () => (cfg.exType === 'checked' ? new SimEx('IOException', true) : new SimEx('IllegalStateException', false));

  function begin(why) {
    held++; peak = Math.max(peak, held);
    const tx = { id: `T${++txSeq}`, conn: `conn-${held}`, rollbackOnly: false, writes: [] };
    say('TxManager', `Begin ${tx.id} on ${tx.conn} (${why}).`, 'tx');
    return tx;
  }
  function release() { held--; }
  function rollback(tx, why) {
    tx.writes.forEach((w) => { db[w] = 'rolledback'; });
    tx.writes = [];
    release();
    say('TxManager', `Roll back ${tx.id}: ${why}.`, 'bad');
  }
  function commit(tx) {
    if (tx.rollbackOnly) {
      rollback(tx, 'it was marked rollback-only by a participant');
      throw new SimEx('UnexpectedRollbackException', false);
    }
    tx.writes.forEach((w) => { db[w] = 'committed'; });
    release();
    say('TxManager', `Commit ${tx.id}.`, 'ok');
  }

  // Spring Data's SimpleJpaRepository.save() is itself @Transactional (REQUIRED):
  // it joins a running transaction, or opens and commits its own.
  function save(table, who) {
    if (cur) {
      cur.writes.push(table);
      db[table] = 'pending';
      say(who, `repo.save() → INSERT ${table}, pending in ${cur.id}.`);
    } else {
      const tx = begin('repository save() is @Transactional on its own');
      tx.writes.push(table);
      db[table] = 'pending';
      say(who, `repo.save() → INSERT ${table} with no outer transaction.`, 'warn');
      commit(tx);
    }
  }

  // What the transactional proxy does around a method call.
  function intercept(method, prop, body) {
    const proxyNode = method === 'placeOrder' ? 'proxyA' : 'proxyB';
    const sayP = (msg, kind = '') => say('Proxy', msg, kind, proxyNode);
    sayP(`Intercepts ${method}(): @Transactional(${prop}).`, 'proxy');
    if (prop === 'NESTED' && cur && cfg.tm === 'jpa') {
      say('TxManager', 'JpaTransactionManager refuses NESTED: nestedTransactionAllowed is false by default since Spring Framework 7.', 'bad');
      throw new SimEx('NestedTransactionNotSupportedException', false);
    }
    if (prop === 'NESTED' && cur) {
      const mark = cur.writes.length;
      say('TxManager', `Create savepoint SP1 inside ${cur.id} (same connection).`, 'tx');
      try { body(); } catch (ex) {
        if (rollbackOn(ex)) {
          cur.writes.splice(mark).forEach((w) => { db[w] = 'rolledback'; });
          say('TxManager', `Roll back to SP1: ${method}() work undone, ${cur.id} carries on.`, 'bad');
        } else {
          say('TxManager', 'Release SP1: checked exception, no rollback rule matched, work kept.');
        }
        throw ex;
      }
      say('TxManager', 'Release SP1.');
      return;
    }
    if (prop === 'REQUIRES_NEW') {
      const outer = cur;
      if (outer) say('TxManager', `Suspend ${outer.id} (its connection stays checked out).`, 'warn');
      const tx = begin('REQUIRES_NEW: a separate physical transaction');
      cur = tx;
      try { body(); } catch (ex) {
        cur = outer;
        if (rollbackOn(ex)) rollback(tx, `${ex.exName} matches the rollback rules`);
        else { say('TxManager', `${ex.exName} is checked and no rollbackFor matches, so commit.`, 'warn'); commit(tx); }
        if (outer) say('TxManager', `Resume ${outer.id}.`);
        throw ex;
      }
      cur = outer;
      commit(tx);
      if (outer) say('TxManager', `Resume ${outer.id}.`);
      return;
    }
    // REQUIRED, or NESTED with no existing transaction (behaves like REQUIRED)
    if (cur) {
      const tx = cur;
      say('TxManager', `Participate in existing ${tx.id}.`);
      try { body(); } catch (ex) {
        if (rollbackOn(ex)) {
          tx.rollbackOnly = true;
          sayP(`${ex.exName} leaves ${method}(): mark ${tx.id} rollback-only (global).`, 'bad');
        } else {
          sayP(`${ex.exName} is checked: no rollback rule matched, ${tx.id} not marked.`, 'warn');
        }
        throw ex;
      }
      return;
    }
    const tx = begin(prop === 'NESTED' ? 'NESTED with no outer transaction acts like REQUIRED' : 'new transaction');
    cur = tx;
    try { body(); } catch (ex) {
      cur = null;
      if (rollbackOn(ex)) rollback(tx, `${ex.exName} matches the rollback rules`);
      else { say('TxManager', `${ex.exName} is checked and no rollbackFor matches, so commit.`, 'warn'); commit(tx); }
      throw ex;
    }
    cur = null;
    commit(tx);
  }

  const recordBody = () => {
    save('audit_log', 'record()');
    if (cfg.throwAt === 'inner') { const ex = mkEx(); say('record()', `throws ${ex.exName}.`, 'bad'); throw ex; }
  };
  const callRecord = () => {
    if (cfg.call === 'self') {
      say('OrderService', 'this.record(): a plain Java call. No proxy, so @Transactional on record() is ignored.', 'warn');
      recordBody();
    } else {
      intercept('auditService.record', cfg.prop, recordBody);
    }
  };
  const placeOrderBody = () => {
    save('orders', 'placeOrder()');
    if (cfg.catchInner) {
      try { callRecord(); } catch (ex) { say('placeOrder()', `catch (${ex.exName}) { log and carry on }`, 'warn'); }
    } else callRecord();
    if (cfg.throwAt === 'outer') { const ex = mkEx(); say('placeOrder()', `throws ${ex.exName}.`, 'bad'); throw ex; }
  };

  let outcome;
  try {
    if (cfg.entry === 'proxy') {
      say('Controller', 'Calls orderService.placeOrder().');
      intercept('placeOrder', 'REQUIRED', placeOrderBody);
    } else {
      say('Controller', 'Calls orderService.process() (no @Transactional).');
      say('OrderService', 'process() calls this.placeOrder(): no proxy, so no transaction starts.', 'warn');
      placeOrderBody();
    }
    outcome = { ok: true, text: '200 OK' };
    say('Controller', 'Returns 200 OK.', 'ok');
  } catch (ex) {
    outcome = { ok: false, text: ex.exName };
    say('Controller', `Receives ${ex.exName}.`, 'bad');
  }
  return { cfg, log, db, outcome, peakConnections: peak, transactions: txSeq };
}

// Java source matching the current configuration, shown next to the demo.
export function configCode(c) {
  const ex = c.exType === 'checked' ? 'IOException' : 'IllegalStateException';
  const thr = c.exType === 'checked' ? ' throws IOException' : '';
  const rb = c.rollbackFor ? ', rollbackFor = Exception.class' : '';
  const tx = (p) => {
    const args = [p === 'REQUIRED' ? null : `propagation = ${p}`, c.rollbackFor ? 'rollbackFor = Exception.class' : null].filter(Boolean);
    return args.length ? `@Transactional(${args.join(', ')})` : '@Transactional';
  };
  const recordCall = c.call === 'self' ? 'this.record(id);' : 'auditService.record(id);';
  const call = c.catchInner
    ? `try {\n      ${recordCall}\n    } catch (Exception e) {\n      log.warn("audit failed", e);\n    }`
    : recordCall;
  const record = `  ${tx(c.prop)}\n  public void record(long id)${thr} {\n    auditRepo.save(new AuditEntry(id));${c.throwAt === 'inner' ? `\n    throw new ${ex}("audit");` : ''}\n  }`;
  const entry = c.entry === 'self' ? '  public void process(OrderRequest r)' + thr + ' {\n    this.placeOrder(r);   // self-invocation\n  }\n\n' : '';
  return `@Service\nclass OrderService {\n${entry}  ${tx('REQUIRED')}\n  public void placeOrder(OrderRequest r)${thr} {\n    long id = orderRepo.save(new Order(r)).getId();\n    ${call}${c.throwAt === 'outer' ? `\n    throw new ${ex}("payment");` : ''}\n  }\n${c.call === 'self' ? `\n${record}\n` : ''}}\n${c.call === 'proxy' ? `\n@Service\nclass AuditService {\n${record}\n}\n` : ''}`;
}

// ---------------------------------------------------------------------------
// Demo UI
// ---------------------------------------------------------------------------
// Fixed scenarios. Every step, the DB state and the outcome come from simulate(),
// so the diagram can't drift from the model that tests/tx-model.mjs checks.
const SCENARIOS = [
  { id: 'happy', label: 'Happy path', cfg: {},
    intro: 'placeOrder() saves an order and calls auditService.record(). Both run in one transaction.' },
  { id: 'self', label: 'Self-invocation', cfg: { entry: 'self', throwAt: 'outer' },
    intro: 'The controller calls process(), which calls this.placeOrder(). Then placeOrder() throws.' },
  { id: 'swallow', label: 'Swallowed exception', cfg: { throwAt: 'inner', catchInner: true },
    intro: 'record() (REQUIRED) throws, and placeOrder() catches it and carries on.' },
  { id: 'checked', label: 'Checked exception', cfg: { throwAt: 'outer', exType: 'checked' },
    intro: 'placeOrder() throws IOException, a checked exception, using the default rollback rules.' },
  { id: 'new', label: 'REQUIRES_NEW', cfg: { prop: 'REQUIRES_NEW', throwAt: 'outer' },
    intro: 'record() uses REQUIRES_NEW. Afterwards placeOrder() throws an unchecked exception.' },
  { id: 'nested', label: 'NESTED (Boot 4)', cfg: { prop: 'NESTED' },
    intro: 'record() uses NESTED with JpaTransactionManager, the default when Spring Boot uses JPA.' },
];

const STATE_TEXT = { committed: '✓ Committed', rolledback: '✗ Rolled back', pending: '… Pending', none: '– Not written' };

function nodesFor(cfg) {
  return [
    { id: 'controller', label: 'Controller' },
    cfg.entry === 'self'
      ? { id: 'proxyA', label: 'TX proxy', sub: 'process() has no @Transactional; this.placeOrder() skips it', state: 'skipped' }
      : { id: 'proxyA', label: 'TX proxy', sub: 'around placeOrder()' },
    { id: 'svc', label: cfg.entry === 'self' ? 'OrderService.process() → placeOrder()' : 'OrderService.placeOrder()', sub: '@Transactional' },
    cfg.call === 'self'
      ? { id: 'proxyB', label: 'TX proxy', sub: 'this.record() skips it', state: 'skipped' }
      : { id: 'proxyB', label: 'TX proxy', sub: 'around record()' },
    { id: 'rec', label: `${cfg.call === 'self' ? 'OrderService' : 'AuditService'}.record()`, sub: `@Transactional(${cfg.prop})` },
    { id: 'txm', lane: 'side', label: 'Transaction manager', sub: cfg.tm === 'jpa' ? 'JpaTransactionManager' : 'DataSourceTransactionManager' },
  ];
}

function dbTable(db, label) {
  return h('table', { class: 'tx-db' },
    h('caption', null, label),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Table'), h('th', { scope: 'col' }, 'Row'))),
    h('tbody', null, Object.entries(db).map(([t, s]) => h('tr', { class: `st-${s}` },
      h('th', { scope: 'row' }, h('code', null, t)), h('td', { dataset: { table: t } }, STATE_TEXT[s])))));
}

function demo(root) {
  const scenarios = SCENARIOS.map((s) => {
    const cfg = { ...DEFAULTS, ...s.cfg };
    const r = simulate(cfg);
    const last = r.log.length - 1;
    return {
      id: s.id, label: s.label, intro: s.intro,
      nodes: nodesFor(cfg),
      steps: r.log.map((e) => ({ node: e.node, text: e.msg, kind: e.kind === 'proxy' ? 'tx' : e.kind })),
      panel: (i) => {
        const db = i < 0 ? { orders: 'none', audit_log: 'none' } : r.log[i].db;
        const done = i === last;
        return h('div', { class: 'tx-result' },
          dbTable(db, done ? 'Database after the request' : 'Database so far'),
          done ? h('dl', { class: 'tx-facts' },
            h('div', null, h('dt', null, 'Caller gets'), h('dd', { class: r.outcome.ok ? 'ok' : 'bad', dataset: { outcome: r.outcome.text } }, r.outcome.ok ? '✓ ' : '✗ ', r.outcome.text)),
            h('div', null, h('dt', null, 'Physical transactions'), h('dd', null, String(r.transactions))),
            h('div', null, h('dt', null, 'Connections held at once'), h('dd', { class: r.peakConnections > 1 ? 'warn' : '' }, String(r.peakConnections), r.peakConnections > 1 ? ' ⚠ pool risk' : ''))) : null);
      },
      extra: () => h('details', { class: 'tx-codebox' }, h('summary', null, 'Java for this scenario'), codeBlock(configCode(cfg), 'java', 'Java for this scenario')),
    };
  });
  return renderFlow(root, { scenarios, label: '@Transactional scenarios' });
}

// ---------------------------------------------------------------------------
// Lesson content (all original wording)
// ---------------------------------------------------------------------------
export const lesson = {
  prefix: 'tx',
  description: '@Transactional explained with a live proxy demo: self-invocation, REQUIRED vs REQUIRES_NEW vs NESTED, rollback rules for checked exceptions, and UnexpectedRollbackException.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Java 25'],
  basics: {
    what: [
      'A transaction groups several database writes so they succeed or fail together. Either every write is committed, or none of them is (they are rolled back).',
      '@Transactional is how Spring lets you ask for that without writing begin, commit and rollback yourself. You put it on a public method or a class, and Spring wraps the call in a transaction.',
    ],
    how: [
      'At startup Spring sees @Transactional on a bean and hands out a proxy for that bean instead of the bean itself.',
      'When another bean calls the method, the call reaches the proxy first.',
      'The proxy asks the transaction manager to start a transaction, or to join one that is already running. The propagation setting decides which.',
      'The proxy calls your real method. Repositories you call inside it share the same connection and transaction.',
      'When the method returns, the proxy commits. If it throws an unchecked exception or an Error, the proxy rolls back. A checked exception commits unless you set rollbackFor.',
    ],
    terms: [
      ['Proxy', 'A generated wrapper object that Spring injects in place of your bean. It runs the transaction logic around each call.'],
      ['Transaction manager', 'The component that really begins, commits and rolls back. With JPA it is JpaTransactionManager; with plain JDBC it is DataSourceTransactionManager.'],
      ['Propagation', 'What to do if a transaction already exists. REQUIRED (the default) joins it, REQUIRES_NEW suspends it and starts a fresh one, and NESTED uses a savepoint.'],
      ['Rollback rules', 'Which exceptions cause a rollback. The default is RuntimeException and Error only. Change it with rollbackFor or noRollbackFor.'],
      ['Self-invocation', 'A call from one method to another in the same object (this.method()). It never reaches the proxy, so no transaction rules apply to it.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Service
class TransferService {
  private final Accounts repo;

  TransferService(Accounts repo) {
    this.repo = repo;
  }

  // Both updates commit, or neither.
  @Transactional
  public void move(long from, long to,
                   long cents) {
    repo.debit(from, cents);
    // If credit() throws, the debit
    // is rolled back too.
    repo.credit(to, cents);
  }
}`,
    },
    readMore: [
      { title: 'Using @Transactional', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html', note: 'Spring reference' },
      { title: 'How declarative transactions work (proxies)', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html', note: 'Spring reference' },
      { title: 'Transaction propagation', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html', note: 'Spring reference' },
      { title: 'Rolling back a declarative transaction', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html', note: 'Spring reference' },
      { title: '@Transactional Javadoc', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/annotation/Transactional.html', note: 'every attribute and its default' },
    ],
  },
  sayIt: '@Transactional is applied by a proxy. The proxy starts or joins a transaction before the call and commits or rolls back after it. So it only applies when the call goes through the proxy: a this.method() call inside the same class skips it. By default it rolls back only for unchecked exceptions and Errors, so a checked exception commits.',
  demoTitle: 'Follow the call',
  demoIntro: 'Pick a scenario, then step through the call. Each step lights up the component that acts, and the table shows which rows survive.',
  demo,
  code: [
    {
      label: 'Self-invocation',
      note: 'The classic bug: the annotated method is called from inside its own class, so no transaction is ever started.',
      bad: { title: 'No transaction: the order stays saved when payment fails', code: `@Service
public class OrderService {

  public void process(OrderRequest r) {
    validate(r);
    // this.placeOrder(): skips the proxy
    placeOrder(r);
  }

  @Transactional
  public void placeOrder(OrderRequest r) {
    // repository commits on its own
    orders.save(new Order(r));
    // throws, but nothing rolls back
    payments.charge(r);
  }
}` },
      good: { title: 'Call through a bean, or use TransactionTemplate', code: `@Service
public class OrderService {
  // separate bean, so its proxy is used
  private final OrderWriter writer;

  public void process(OrderRequest r) {
    validate(r);
    writer.placeOrder(r);
  }
}

@Service
class OrderWriter {
  @Transactional
  public void placeOrder(OrderRequest r) {
    orders.save(new Order(r));
    // throws, so the order rolls back
    payments.charge(r);
  }
}

// Or programmatic, with no proxy at all
tx.executeWithoutResult(status -> {
  orders.save(new Order(r));
  payments.charge(r);
});` },
    },
    {
      label: 'Rollback rules',
      code: `// Default: rolls back on RuntimeException
// and Error only
@Transactional
public void pay(Order o)
    throws PaymentDeclinedException {
  repo.save(o);
  // a checked exception: this COMMITS
  gateway.charge(o);
}

@Transactional(rollbackFor = Exception.class)
public void payStrict(Order o)
    throws PaymentDeclinedException { ... }

// Spring Framework 6.2+: change the
// default for the whole application
@Configuration
@EnableTransactionManagement(
    rollbackOn = RollbackOn.ALL_EXCEPTIONS)
class TxConfig { }`,
    },
    {
      label: 'REQUIRES_NEW vs NESTED',
      code: `@Service
class AuditService {
  // A separate physical transaction on a
  // SECOND connection. It commits even if
  // the caller later rolls back.
  @Transactional(
      propagation = Propagation.REQUIRES_NEW)
  public void record(long orderId) {
    auditRepo.save(new AuditEntry(orderId));
  }
}

@Service
class LineItemService {
  // A savepoint inside the caller's
  // transaction, on the same connection.
  // A failure undoes only this part, and it
  // rolls back with the caller.
  // Works with DataSourceTransactionManager.
  // Off by default on JpaTransactionManager
  // (Spring Framework 7).
  @Transactional(
      propagation = Propagation.NESTED)
  public void addLine(long id, Line l) {
    jdbc.update("insert ...", id, l.sku());
  }
}`,
    },
    {
      label: 'See it in the logs',
      lang: 'yaml',
      code: `# application.yml
logging:
  level:
    # "Getting transaction for [...]"
    org.springframework.transaction.interceptor: TRACE
    org.springframework.orm.jpa.JpaTransactionManager: DEBUG

# DEBUG lines to look for:
#   Creating new transaction with name [...]
#   Participating in existing transaction
#   Suspending current transaction,
#     creating new transaction
#   Setting JPA transaction on
#     EntityManager [...] rollback-only`,
    },
  ],
  misconceptions: [
    { wrong: 'Putting @Transactional on a method is enough.', right: 'Only calls that go through the Spring proxy are intercepted. A this.method() call inside the bean skips it. Private methods are never intercepted. Since Spring Framework 6.0, class-based (CGLIB) proxies also cover protected and package-private methods, while interface-based JDK proxies only see interface methods.' },
    { wrong: 'Any exception thrown out of the method rolls the transaction back.', right: 'By default only RuntimeException and Error trigger a rollback. A checked exception commits whatever was written and still reaches the caller. Use rollbackFor, or RollbackOn.ALL_EXCEPTIONS (Spring Framework 6.2+) to change the default everywhere.' },
    { wrong: 'If I catch the inner method\'s exception, the outer transaction is fine.', right: 'With REQUIRED, the inner proxy has already marked the shared transaction rollback-only before your catch runs. When the outer method returns normally, the commit turns into a rollback and the caller gets UnexpectedRollbackException.' },
    { wrong: 'REQUIRES_NEW is a harmless way to make something commit independently.', right: 'It suspends the outer transaction but keeps its connection, then takes a second one. With N concurrent requests and a pool of N connections, every request can end up waiting for its second connection: a pool deadlock. The inner transaction also can\'t see the outer one\'s uncommitted rows.' },
    { wrong: 'NESTED is the same as REQUIRES_NEW.', right: 'NESTED is one physical transaction with a savepoint. A failure rolls back to the savepoint, and everything still rolls back if the outer transaction does. It needs JDBC savepoints. JpaTransactionManager disables it by default as of Spring Framework 7, because a savepoint can\'t undo the EntityManager\'s in-memory state.' },
  ],
  followUps: [
    { q: 'How do you prove a transaction is actually active?', a: 'Call TransactionSynchronizationManager.isActualTransactionActive() in the method, or turn on DEBUG for the transaction manager and look for "Creating new transaction" vs "Participating in existing transaction". In a test, assert that a write is rolled back after a forced exception.' },
    { q: 'Where should @Transactional go: controller, service or repository?', a: 'On the service method that represents one business use case, because that is the unit that must succeed or fail together. Spring Data repository methods are already transactional (reads are readOnly), so annotating the repository adds nothing. Keep controllers free of transactions so the connection isn\'t held while serializing the response.' },
    { q: 'What does readOnly = true actually do?', a: 'It\'s a hint, not a lock. Hibernate skips dirty checking and sets the session flush mode to MANUAL, and the JDBC connection may be marked read-only, which some drivers use to route to a replica. It doesn\'t stop a native UPDATE on every database, so don\'t rely on it for safety.' },
    { q: 'What happens with @Async or a new thread inside a transactional method?', a: 'Transactions are bound to the current thread (via ThreadLocal). Work on another thread runs outside the caller\'s transaction, can\'t see its uncommitted rows, and isn\'t rolled back with it. Hand off only after commit, for example with @TransactionalEventListener(phase = AFTER_COMMIT).' },
    { q: 'Is it OK to call a payment API or publish to Kafka inside the transaction?', a: 'It\'s risky. The DB connection and row locks are held for the whole remote call, and a rollback can\'t undo the remote side effect. Use the outbox pattern (write an event row in the same transaction and publish it afterwards), or publish after commit and make the consumer idempotent.' },
    { q: 'Does the isolation attribute always apply?', a: 'Only when that call starts a new physical transaction. A method that joins an existing transaction inherits the outer isolation level. It only fails loudly if you enable validateExistingTransaction on the transaction manager.' },
  ],
  predict: [
    {
      q: 'record() is @Transactional (REQUIRED) on another bean and throws IllegalStateException. The orders table starts empty. What is printed?',
      code: `@Transactional
public void place() {
  orders.save(new Order("A1"));
  try {
    // throws IllegalStateException
    audit.record("A1");
  } catch (IllegalStateException e) {
    System.out.println("caught");
  }
  System.out.println("done");
}

// caller (not transactional)
try {
  service.place();
  System.out.println("ok");
} catch (Exception e) {
  System.out.println(
      e.getClass().getSimpleName());
}
System.out.println(orders.count());`,
      options: ['caught\ndone\nok\n1', 'caught\ndone\nUnexpectedRollbackException\n0', 'caught\ndone\nok\n0', 'caught\nIllegalStateException\n0'],
      answer: 1,
      explain: 'The inner proxy marked the shared transaction rollback-only before the catch ran. place() returns normally, the commit becomes a rollback, and UnexpectedRollbackException reaches the caller. Nothing was committed, so the count is 0.',
    },
    {
      q: 'Default rollback rules, and no global RollbackOn setting. The orders table starts empty. What is printed?',
      code: `@Transactional
public void place() throws Exception {
  orders.save(new Order("B7"));
  throw new Exception("declined");
}

// caller
try {
  service.place();
} catch (Exception e) {
  System.out.println(e.getMessage());
}
System.out.println(orders.count());`,
      options: ['declined\n0', 'declined\n1', '1', 'UnexpectedRollbackException\n0'],
      answer: 1,
      explain: 'java.lang.Exception is checked, so the default rules commit. The caller still sees the exception, and the row was committed: "declined" then 1.',
    },
    {
      q: 'audit.record() is REQUIRES_NEW and returns normally. Both tables start empty. What is printed?',
      code: `@Transactional
public void place() {
  orders.save(new Order("C3"));
  audit.record("C3");  // REQUIRES_NEW
  throw new IllegalStateException("stock");
}

// caller
try {
  service.place();
} catch (RuntimeException e) {
  System.out.println(e.getMessage());
}
System.out.println(
    orders.count() + " " + audits.count());`,
      options: ['stock\n0 0', 'stock\n1 1', 'stock\n0 1', '0 1'],
      answer: 2,
      explain: 'The audit row committed in its own transaction before place() threw. The outer transaction then rolled back the order. Output: "stock", then "0 1".',
    },
  ],
  review: [
    {
      title: 'Order saved even though payment failed',
      brief: 'Support reports orders in CONFIRMED state with no payment. The payment client threw, but the order row is still there.',
      evidence: [
        { label: 'OrderService.java', code: `@Service
public class OrderService {
  public void checkout(Cart cart) {
    var order = toOrder(cart);
    persist(order);
  }

  @Transactional
  public void persist(Order order) {
    orderRepo.save(order);
    // throws PaymentException
    // (extends RuntimeException)
    paymentClient.charge(order);
  }
}` },
        { label: 'Log (JpaTransactionManager at DEBUG)', lang: 'log', code: `DEBUG JpaTransactionManager : Creating new transaction with name [SimpleJpaRepository.save]
DEBUG JpaTransactionManager : Committing JPA transaction on EntityManager [...]
ERROR OrderController       : checkout failed: PaymentException: card declined` },
      ],
      diagnosis: {
        prompt: 'What is the root cause?',
        options: [
          { text: 'checkout() calls this.persist(), which bypasses the proxy, so persist() never runs in a transaction.', points: 50, why: 'Right. The only transaction in the log is the repository\'s own one around save(), which committed straight away.' },
          { text: 'PaymentException is checked, so the rollback rules skip it.', points: 10, why: 'It extends RuntimeException, so it would roll back if a transaction existed. You\'re right to think about rollback rules, but that\'s not the cause here.' },
          { text: 'The database is in auto-commit mode.', points: 15, why: 'The symptom looks like auto-commit, but the real reason is that no Spring transaction wraps both calls. The log shows the repository\'s own transaction.' },
          { text: 'The isolation level is too low.', points: 0, why: 'Isolation controls what concurrent transactions can see. It has nothing to do with whether a rollback happens.' },
        ],
      },
      fix: {
        prompt: 'Which fix would you ship?',
        options: [
          { text: 'Move persist() to its own bean (or put @Transactional on checkout()), so the call goes through a proxy.', points: 50, why: 'Best. The transaction boundary now really wraps save() and charge().' },
          { text: 'Wrap the body of checkout() in TransactionTemplate.executeWithoutResult(...).', points: 40, why: 'This works and is explicit. It\'s slightly more code than fixing the boundary, but it\'s a fine answer.' },
          { text: 'Inject the bean into itself with @Lazy @Autowired OrderService self and call self.persist().', points: 25, why: 'It works, but it hides the design problem and confuses readers. Interviewers treat it as a workaround.' },
          { text: 'Add rollbackFor = Exception.class to persist().', points: 0, why: 'Rollback rules don\'t matter when no transaction starts.' },
        ],
      },
      explain: 'Self-invocation is a plain Java call on "this", so the proxy\'s TransactionInterceptor never runs. Spring Data\'s save() started and committed its own transaction, and nothing undid it when charge() threw.',
    },
    {
      title: 'Nightly import imports nothing',
      brief: 'The import is meant to skip bad rows and keep the good ones. Instead every run ends with an exception, and the table is empty.',
      evidence: [
        { label: 'ImportJob.java', code: `@Transactional
public void importAll(List<Row> rows) {
  for (Row r : rows) {
    try {
      // @Transactional (REQUIRED); may throw
      // ValidationException (unchecked)
      rowService.importRow(r);
    } catch (ValidationException e) {
      log.warn("skipping row {}", r.id());
    }
  }
}` },
        { label: 'Log', lang: 'log', code: `WARN  ImportJob : skipping row 1842
ERROR ImportJob : org.springframework.transaction.UnexpectedRollbackException:
      Transaction silently rolled back because it has been marked as rollback-only` },
      ],
      diagnosis: {
        prompt: 'Why does everything roll back?',
        options: [
          { text: 'importRow() joins the outer transaction. When it throws, its proxy marks the shared transaction rollback-only, so the final commit becomes a rollback.', points: 50, why: 'Exactly. Catching the exception afterwards can\'t clear the rollback-only flag.' },
          { text: 'The exception is swallowed, so Spring never sees it.', points: 20, why: 'The outer proxy doesn\'t see it, but the inner proxy did, and that is what matters. Half right.' },
          { text: 'The transaction times out on large files.', points: 0, why: 'A timeout would show a TransactionTimedOutException, not a rollback-only message.' },
          { text: 'The connection pool is exhausted.', points: 0, why: 'Pool exhaustion shows up as SQLTransientConnectionException after connectionTimeout.' },
        ],
      },
      fix: {
        prompt: 'Best fix for "skip bad rows, keep good ones"?',
        options: [
          { text: 'Remove @Transactional from importAll() so each importRow() call commits or rolls back on its own.', points: 50, why: 'Best. Each row is its own unit of work, and only one connection is used at a time.' },
          { text: 'Keep the outer transaction and make importRow() REQUIRES_NEW.', points: 35, why: 'Good rows commit, but the outer transaction holds a connection for the whole run while each row takes a second one.' },
          { text: 'Set globalRollbackOnParticipationFailure = false on the transaction manager.', points: 15, why: 'It changes the behaviour for the whole app and can commit half-done row work. Too blunt.' },
          { text: 'Add noRollbackFor = ValidationException.class on importRow().', points: 20, why: 'This stops the rollback-only mark, but any partial writes from the bad row then commit too.' },
        ],
      },
      explain: 'With REQUIRED, the inner method takes part in the outer physical transaction. A rollback-triggering exception that leaves the inner proxy marks that transaction rollback-only, and the outer commit then fails with UnexpectedRollbackException.',
    },
    {
      title: 'Checkout hangs under load',
      brief: 'Load test at 40 concurrent users: requests stall for 30 s and fail. The CPU on the app and the DB is idle. Hikari maximumPoolSize = 10.',
      evidence: [
        { label: 'CheckoutService.java', code: `@Transactional
public Receipt checkout(Cart cart) {
  var order = orderRepo.save(toOrder(cart));
  // REQUIRES_NEW
  auditService.record(order.getId());
  return receipt(order);
}` },
        { label: 'Log', lang: 'log', code: `WARN  HikariPool-1 : Connection is not available, request timed out after 30000ms
      (total=10, active=10, idle=0, waiting=31)
ERROR CheckoutController : SQLTransientConnectionException` },
      ],
      diagnosis: {
        prompt: 'What is going on?',
        options: [
          { text: 'Each request holds one connection for checkout() and then waits for a second one for REQUIRES_NEW. With 10+ concurrent requests, all 10 are held and every request waits: a pool deadlock.', points: 50, why: 'Right. active=10, idle=0 and an idle CPU is the signature.' },
          { text: 'The pool is too small for 40 users.', points: 25, why: 'A bigger pool only moves the threshold. The root cause is needing two connections per request.' },
          { text: 'A database-level deadlock between orders and audit_log.', points: 10, why: 'The DB would detect that and kill one transaction quickly. Here the wait is in the pool, on the app side.' },
          { text: 'Slow queries.', points: 0, why: 'The CPU is idle and the waits are for a connection, not for query results.' },
        ],
      },
      fix: {
        prompt: 'The audit row only needs to exist for successful checkouts. What do you change?',
        options: [
          { text: 'Drop REQUIRES_NEW: write the audit row in the same transaction (REQUIRED), so it commits or rolls back with the order.', points: 50, why: 'Best. One connection per request, and the audit row matches the order exactly.' },
          { text: 'Keep REQUIRES_NEW and size the pool to threads × (connections per request − 1) + 1.', points: 30, why: 'This is HikariCP\'s formula for avoiding the deadlock. It works, but it treats the symptom and keeps the extra connection.' },
          { text: 'Use NESTED instead.', points: 20, why: 'It avoids the second connection, but on JpaTransactionManager it is off by default and fails unless you enable it.' },
          { text: 'Raise connectionTimeout to 60 s.', points: 0, why: 'The requests just wait longer before failing.' },
        ],
      },
      explain: 'REQUIRES_NEW suspends the outer transaction but can\'t give back its connection. Under concurrency equal to the pool size, every thread holds one connection and waits for another, and nobody makes progress until connectionTimeout.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
