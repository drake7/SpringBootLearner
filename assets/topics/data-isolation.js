// Data: transaction isolation levels. The demo interleaves two transactions step by step and shows
// which anomalies each isolation level allows: dirty, non-repeatable and phantom reads, lost updates
// and write skew.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DB = { id: 'db', lane: 'side', label: 'Database', sub: 'locks or snapshots, depending on the level' };

const SCENARIOS = [
  {
    id: 'dirty', label: 'Dirty read',
    intro: 'READ UNCOMMITTED (on a database that supports it). T1 changes the balance of account 1 from 100 to 50 but has not committed. T2 reads it. Then T1 rolls back.',
    nodes: [
      { id: 't1w', label: 'T1: set balance = 50', sub: 'not committed' },
      { id: 't2r', label: 'T2: read balance', sub: 'sees 50' },
      { id: 't1rb', label: 'T1: rollback', sub: 'balance is 100 again' },
      { id: 't2use', label: 'T2: acts on 50', sub: 'a value that never existed' },
      DB,
    ],
    steps: [
      { node: 't1w', text: 'T1 updates the row but has not committed.' },
      { node: 't2r', text: 'At READ UNCOMMITTED, T2 may see the uncommitted change: 50.', kind: 'warn' },
      { node: 't1rb', text: 'T1 fails and rolls back. The committed balance was 100 the whole time.' },
      { node: 't2use', text: 'T2 already made a decision based on 50, for example declining a payment.', kind: 'bad' },
      { node: 'db', text: 'READ COMMITTED and stricter never show uncommitted data. PostgreSQL treats READ UNCOMMITTED as READ COMMITTED.', kind: 'tx' },
    ],
    outcome: { text: 'Read a value that never existed', ok: false, facts: [['Prevented by', 'READ COMMITTED and above'], ['Real use', 'almost never']] },
    code: `-- T1                               -- T2 (READ UNCOMMITTED)
update account set balance = 50
  where id = 1;
                                     select balance from account where id = 1; -- 50
rollback;                            -- the balance was never 50`,
  },
  {
    id: 'nonrepeat', label: 'Non-repeatable read',
    intro: 'READ COMMITTED (the PostgreSQL and Oracle default). T1 reads the balance twice. In between, T2 changes it to 50 and commits.',
    nodes: [
      { id: 't1a', label: 'T1: read balance', sub: '100' },
      { id: 't2', label: 'T2: set 50, commit' },
      { id: 't1b', label: 'T1: read balance again', sub: '50' },
      { id: 'rr', label: 'REPEATABLE READ', sub: 'would see 100 twice' },
      DB,
    ],
    steps: [
      { node: 't1a', text: 'T1 reads 100.' },
      { node: 't2', text: 'T2 updates the row to 50 and commits.' },
      { node: 'db', text: 'At READ COMMITTED, each statement sees the data committed before that statement started.', kind: 'tx' },
      { node: 't1b', text: 'T1\'s second read sees 50. Same transaction, same query, different answer.', kind: 'warn' },
      { node: 'rr', text: 'At REPEATABLE READ, T1 keeps reading from the snapshot taken at its first query, so it sees 100 both times.', kind: 'ok' },
    ],
    outcome: { text: '100, then 50', ok: false, facts: [['Allowed at', 'READ COMMITTED'], ['Prevented by', 'REPEATABLE READ and SERIALIZABLE']] },
    code: `@Transactional(isolation = Isolation.READ_COMMITTED)
void report(long id) {
    var a = accounts.balanceOf(id);   // 100
    // another transaction commits 50 here
    var b = accounts.balanceOf(id);   // 50
}`,
  },
  {
    id: 'phantom', label: 'Phantom read',
    intro: 'READ COMMITTED. T1 counts today\'s orders twice. In between, T2 inserts a new order and commits.',
    nodes: [
      { id: 't1a', label: 'T1: count orders today', sub: '3' },
      { id: 't2', label: 'T2: insert order, commit' },
      { id: 't1b', label: 'T1: count again', sub: '4' },
      { id: 'fix', label: 'snapshot or SERIALIZABLE', sub: 'count stays 3' },
      DB,
    ],
    steps: [
      { node: 't1a', text: 'T1 counts 3 orders matching its condition.' },
      { node: 't2', text: 'T2 inserts a new row that matches the same condition and commits.' },
      { node: 't1b', text: 'T1 counts 4. No existing row changed: a new one appeared, a "phantom".', kind: 'warn' },
      { node: 'db', text: 'The SQL standard allows phantoms at REPEATABLE READ, but snapshot-based implementations such as PostgreSQL\'s do not show them.', kind: 'tx' },
      { node: 'fix', text: 'A consistent snapshot (REPEATABLE READ in PostgreSQL and MySQL plain SELECTs) or SERIALIZABLE keeps the count at 3.', kind: 'ok' },
    ],
    outcome: { text: '3, then 4', ok: false, facts: [['Standard says', 'prevented only by SERIALIZABLE'], ['In practice', 'depends on the database']] },
    code: `select count(*) from orders where created_on = current_date;  -- 3
-- T2: insert into orders(...) values (...); commit;
select count(*) from orders where created_on = current_date;  -- 4 at READ COMMITTED`,
  },
  {
    id: 'lost', label: 'Lost update',
    intro: 'READ COMMITTED. Two requests each buy one unit of a product with stock 10. Both read the stock in Java, subtract 1, and save.',
    nodes: [
      { id: 't1r', label: 'T1: read stock', sub: '10' },
      { id: 't2r', label: 'T2: read stock', sub: '10' },
      { id: 't1w', label: 'T1: write 9, commit' },
      { id: 't2w', label: 'T2: write 9, commit', sub: 'overwrites T1' },
      { id: 'fix', label: 'stock = stock - 1', sub: 'or a lock / @Version' },
      DB,
    ],
    steps: [
      { node: 't1r', text: 'T1 loads the product: stock 10.' },
      { node: 't2r', text: 'T2 loads it too: stock 10. Nothing stops two readers.' },
      { node: 't1w', text: 'T1 sets 9 and commits.' },
      { node: 't2w', text: 'T2 also computed 9 from its old read and commits. T1\'s change is lost: two units sold, stock went down by one.', kind: 'bad' },
      { node: 'db', text: 'READ COMMITTED does not protect a read-modify-write done in application code. PostgreSQL REPEATABLE READ would abort T2 with a serialization error instead.', kind: 'tx' },
      { node: 'fix', text: 'Let the database do the arithmetic in one UPDATE, or use optimistic (@Version) or pessimistic locking.', kind: 'ok' },
    ],
    outcome: { text: 'Stock 9 instead of 8', ok: false, facts: [['Fix 1', 'update product set stock = stock - 1 where id = ? and stock > 0'], ['Fix 2', '@Version or select ... for update']] },
    code: `// Lost update
Product p = products.findById(id).orElseThrow();
p.setStock(p.getStock() - 1);          // based on a value that may be stale

// Atomic
@Modifying
@Query("update Product p set p.stock = p.stock - 1 where p.id = :id and p.stock > 0")
int takeOne(long id);                  // 0 = sold out`,
  },
  {
    id: 'skew', label: 'Write skew',
    intro: 'Rule: at least one doctor must be on call. Ana and Bo are on call. Both ask to go off at the same time, each in a REPEATABLE READ (snapshot) transaction.',
    nodes: [
      { id: 'ta', label: 'T-Ana: count on call', sub: '2, OK to leave' },
      { id: 'tb', label: 'T-Bo: count on call', sub: '2, OK to leave' },
      { id: 'wa', label: 'T-Ana: set Ana off' },
      { id: 'wb', label: 'T-Bo: set Bo off' },
      { id: 'res', label: 'both commit', sub: '0 on call' },
      DB,
    ],
    steps: [
      { node: 'ta', text: 'Ana\'s transaction sees 2 doctors on call, so leaving is allowed.' },
      { node: 'tb', text: 'Bo\'s transaction sees the same snapshot: 2 on call.' },
      { node: 'wa', text: 'Ana\'s row is updated.' },
      { node: 'wb', text: 'Bo\'s row is updated. The two transactions changed different rows, so there is no write conflict.' },
      { node: 'res', text: 'Both commit. Nobody is on call, although each transaction checked the rule.', kind: 'bad' },
      { node: 'db', text: 'Snapshot isolation does not prevent this. SERIALIZABLE does: one transaction fails and must be retried. Locking the rows you check also works.', kind: 'tx' },
    ],
    outcome: { text: 'Nobody on call', ok: false, facts: [['Prevented by', 'SERIALIZABLE (with retries)'], ['Or', 'select ... for update on the rows you check']] },
    code: `@Transactional(isolation = Isolation.SERIALIZABLE)   // caller retries on ConcurrencyFailureException
public void goOffCall(long doctorId) {
    if (doctors.countOnCall(shiftId) < 2) throw new IllegalStateException("last doctor");
    doctors.setOffCall(doctorId);
}`,
  },
];

export const lesson = {
  prefix: 'il',
  description: 'Transaction isolation levels explained: READ UNCOMMITTED, READ COMMITTED, REPEATABLE READ and SERIALIZABLE, dirty, non-repeatable and phantom reads, lost updates, write skew, database defaults, and @Transactional(isolation).',
  versions: ['Spring Framework 7', 'PostgreSQL / MySQL', 'Java 25'],
  basics: {
    what: [
      'Isolation decides what one transaction can see of other transactions that run at the same time. Full isolation would make every transaction behave as if it ran alone, which is safe but limits concurrency.',
      'The SQL standard defines four levels by which anomalies they allow. Each database implements them differently, so "REPEATABLE READ" in PostgreSQL and in MySQL do not behave the same.',
    ],
    how: [
      'READ UNCOMMITTED may show other transactions\' uncommitted changes (dirty reads). Most databases do not really offer it.',
      'READ COMMITTED shows only committed data, but each statement may see newer data than the previous one. It is the default in PostgreSQL, Oracle and SQL Server.',
      'REPEATABLE READ keeps reads of the same data stable within the transaction. MySQL InnoDB uses it by default. In PostgreSQL it is a full snapshot, and a conflicting update fails with a serialization error.',
      'SERIALIZABLE guarantees the result is the same as some one-at-a-time order. Databases enforce it with locks or by aborting transactions, so the application must retry.',
      'In Spring, @Transactional(isolation = ...) sets the level for that transaction. Isolation.DEFAULT, the default, uses the database\'s level.',
    ],
    terms: [
      ['Dirty read', 'Reading data another transaction has not committed yet.'],
      ['Non-repeatable read', 'Reading the same row twice and getting different values, because another transaction committed in between.'],
      ['Phantom read', 'Running the same query twice and getting new or missing rows.'],
      ['Lost update', 'Two transactions read, modify and write the same value; one write silently overwrites the other.'],
      ['Write skew', 'Two transactions read overlapping data, write different rows, and together break a rule each one checked.'],
      ['Snapshot isolation', 'Each transaction reads from a consistent snapshot. What PostgreSQL calls REPEATABLE READ.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Service
class ReportService {

    // Consistent numbers across several queries
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public DailyReport daily(LocalDate day) {
        long orders = orderRepo.countByDay(day);
        long revenue = orderRepo.sumByDay(day);   // same snapshot as the count
        return new DailyReport(day, orders, revenue);
    }
}`,
    },
    readMore: [
      { title: 'PostgreSQL: transaction isolation', url: 'https://www.postgresql.org/docs/current/transaction-iso.html', note: 'how each level behaves in PostgreSQL' },
      { title: 'MySQL InnoDB isolation levels', url: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html', note: 'MySQL 8.4 reference' },
      { title: 'Spring Isolation enum', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/annotation/Isolation.html', note: 'Spring Framework API' },
    ],
  },
  sayIt: 'Isolation controls what concurrent transactions see of each other. READ COMMITTED, the default in PostgreSQL and Oracle, prevents dirty reads but allows non-repeatable and phantom reads. REPEATABLE READ keeps a stable view, and in PostgreSQL and MySQL that is a snapshot. SERIALIZABLE prevents everything, including write skew, by aborting conflicting transactions, so callers must retry. None of the lower levels stops a lost update from a read-modify-write in Java, so for counters and stock I use an atomic UPDATE, optimistic locking with @Version, or SELECT FOR UPDATE.',
  demoTitle: 'Interleave two transactions',
  demoIntro: 'Pick a scenario and step through two transactions running at the same time, and see which anomaly the level allows.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Isolation scenarios'),
  code: [
    {
      label: 'Counters and stock',
      note: 'Raising the isolation level for this is heavy. Make the update itself safe.',
      bad: { title: 'Read-modify-write in Java', code: `@Transactional
public void redeem(long cardId, long cents) {
    GiftCard c = cards.findById(cardId).orElseThrow();
    if (c.getBalance() < cents) throw new InsufficientFunds();
    c.setBalance(c.getBalance() - cents);   // two requests can both pass the check
}` },
      good: { title: 'One conditional UPDATE', code: `@Modifying
@Query("""
    update GiftCard c set c.balance = c.balance - :cents
    where c.id = :id and c.balance >= :cents""")
int redeem(long id, long cents);

// service
if (cards.redeem(cardId, cents) == 0) throw new InsufficientFunds();` },
    },
    {
      label: 'SERIALIZABLE needs retries',
      note: 'At SERIALIZABLE the database may abort a correct transaction. Retrying it is part of the contract.',
      bad: { title: 'Serializable, no retry', code: `@Transactional(isolation = Isolation.SERIALIZABLE)
public void transfer(...) { ... }
// under load: "could not serialize access ..." reaches the user as a 500` },
      good: { title: 'Retry the whole transaction', code: `// Caller, outside the transaction: each attempt is a new transaction
for (int attempt = 1; ; attempt++) {
    try {
        transferService.transfer(from, to, cents);   // @Transactional(SERIALIZABLE)
        break;
    } catch (ConcurrencyFailureException e) {
        if (attempt == 3) throw e;
        Thread.sleep(20L * attempt);                 // small backoff
    }
}` },
    },
    {
      label: 'Levels and anomalies',
      lang: 'text',
      code: `                    dirty   non-repeatable   phantom   lost update*   write skew
READ UNCOMMITTED    yes     yes              yes       yes            yes
READ COMMITTED      no      yes              yes       yes            yes
REPEATABLE READ     no      no               std: yes  depends**      yes
SERIALIZABLE        no      no               no        no             no

*  for read-modify-write done in application code
** PostgreSQL aborts the second writer; MySQL InnoDB does not by default

Defaults: PostgreSQL, Oracle, SQL Server = READ COMMITTED; MySQL InnoDB = REPEATABLE READ`,
    },
  ],
  misconceptions: [
    { wrong: '@Transactional makes concurrent updates safe.', right: 'It makes a unit of work atomic. At the default level, two transactions can still read the same value and overwrite each other\'s update.' },
    { wrong: 'REPEATABLE READ means the same thing in every database.', right: 'PostgreSQL implements it as snapshot isolation with no phantoms and aborts on conflicting updates; MySQL InnoDB uses snapshots for plain reads but locking reads see the latest data. Check your database.' },
    { wrong: 'SERIALIZABLE just makes things slower.', right: 'It also makes the database abort transactions that could conflict. Without retry logic, users see errors under load.' },
    { wrong: 'Higher isolation is always safer, so use SERIALIZABLE everywhere.', right: 'It costs throughput and needs retries. Most code is fine at READ COMMITTED with targeted fixes: atomic updates, version checks or row locks where it matters.' },
    { wrong: 'Isolation.DEFAULT means READ COMMITTED.', right: 'It means "whatever the database or connection is set to", which differs between databases.' },
  ],
  followUps: [
    { q: 'What happens if you set an isolation level on a method that joins an existing transaction?', a: 'Nothing: the level applies only when a new transaction starts. By default Spring ignores it for a joined transaction; with validateExistingTransaction enabled on the transaction manager, a mismatch throws instead.' },
    { q: 'How does MVCC work?', a: 'Multi-version concurrency control keeps old row versions so readers see a consistent snapshot without blocking writers. Writers create new versions; old ones are cleaned up later (VACUUM in PostgreSQL, purge in InnoDB).' },
    { q: 'How do you prevent write skew without SERIALIZABLE?', a: 'Lock the rows the decision depends on with SELECT ... FOR UPDATE, materialize the rule as a row both transactions must update, or enforce it with a database constraint.' },
    { q: 'Which isolation level does a read-only report need?', a: 'If it runs several queries that must agree with each other, REPEATABLE READ (a snapshot) in a read-only transaction. A single query is consistent on its own at READ COMMITTED.' },
    { q: 'What exception do you get from a serialization failure in Spring?', a: 'The SQLException is translated into a ConcurrencyFailureException subtype, such as CannotAcquireLockException or PessimisticLockingFailureException, depending on the database error code. Retry on ConcurrencyFailureException.' },
  ],
  quiz: [
    {
      q: 'What is the default isolation level in PostgreSQL?',
      options: ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'],
      answer: 1,
      explain: 'PostgreSQL, Oracle and SQL Server default to READ COMMITTED. MySQL InnoDB defaults to REPEATABLE READ.',
    },
    {
      q: 'A transaction reads the same row twice and gets two different committed values. What is this called?',
      options: ['Dirty read', 'Phantom read', 'Write skew', 'Non-repeatable read'],
      answer: 3,
      explain: 'A phantom is about new or missing rows in a query result, not a changed row.',
    },
    {
      q: 'Two requests read stock 10, each subtract 1 in Java, and save. Stock ends at 9. Which fix needs no isolation change?',
      options: ['An atomic UPDATE stock = stock - 1', 'Isolation.READ_UNCOMMITTED', 'A bigger connection pool', 'Making the method synchronized'],
      answer: 0,
      explain: 'The database applies each decrement to the latest value. synchronized does not work across instances.',
    },
    {
      q: 'Which level prevents write skew?',
      options: ['READ COMMITTED', 'REPEATABLE READ (snapshot)', 'SERIALIZABLE', 'None of them'],
      answer: 2,
      explain: 'Snapshot isolation allows it because the two transactions write different rows.',
    },
    {
      q: 'What must an application do when using SERIALIZABLE?',
      options: ['Disable connection pooling', 'Retry transactions that fail with a serialization error', 'Use only read-only transactions', 'Avoid indexes'],
      answer: 1,
      explain: 'The database aborts transactions that could not be serialized. Retrying them is expected.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
