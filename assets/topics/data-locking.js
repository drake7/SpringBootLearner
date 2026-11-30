// Data: optimistic and pessimistic locking. The demo runs two transactions against the same rows and
// shows version checks, row locks, deadlocks and SKIP LOCKED work queues.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DB = { id: 'db', lane: 'side', label: 'Database', sub: 'row versions and row locks' };

const SCENARIOS = [
  {
    id: 'optimistic', label: 'Optimistic: @Version',
    intro: 'Product 7 has @Version (version 3). Two admins open the edit form, both see version 3, and both save.',
    nodes: [
      { id: 'a', label: 'A: save price 90', sub: 'where version = 3' },
      { id: 'av', label: 'row now version 4' },
      { id: 'b', label: 'B: save price 80', sub: 'where version = 3' },
      { id: 'zero', label: '0 rows updated' },
      { id: 'ex', label: 'ObjectOptimisticLockingFailureException' },
      DB,
    ],
    steps: [
      { node: 'a', text: 'A\'s update includes the version it read: update product set price = 90, version = 4 where id = 7 and version = 3.' },
      { node: 'av', text: 'One row matches, so A wins and the version becomes 4.', kind: 'ok' },
      { node: 'b', text: 'B sends the same kind of update, still expecting version 3.' },
      { node: 'zero', text: 'No row has id 7 and version 3 any more, so 0 rows are updated.', kind: 'warn' },
      { node: 'ex', text: 'Hibernate sees 0 rows and throws; Spring translates it to ObjectOptimisticLockingFailureException. B\'s change is not silently lost.', kind: 'bad' },
      { node: 'db', text: 'No locks were held while the admins were editing. The check happens only at write time.', kind: 'tx' },
    ],
    outcome: { text: 'ObjectOptimisticLockingFailureException', ok: false, facts: [['Holds locks', 'no'], ['Good for', 'rare conflicts, long user think time']] },
    code: `@Entity
class Product {
    @Id Long id;
    BigDecimal price;
    @Version Long version;   // checked and incremented on every update
}

// SQL: update product set price=?, version=4 where id=7 and version=3`,
  },
  {
    id: 'retry', label: 'Retry after a conflict',
    intro: 'Two requests add loyalty points to the same customer (@Version). The second gets an optimistic lock failure and retries the whole transaction.',
    nodes: [
      { id: 'first', label: 'attempt 1', sub: 'version conflict' },
      { id: 'reload', label: 'new transaction', sub: 'reload: points 150, version 5' },
      { id: 'apply', label: 'add 20 points', sub: 'where version = 5' },
      { id: 'ok', label: 'commit', sub: 'points 170' },
      DB,
    ],
    steps: [
      { node: 'first', text: 'The first attempt fails because another request already updated the customer.', kind: 'warn' },
      { node: 'db', text: 'Retrying is safe because nothing from the failed attempt was committed.', kind: 'tx' },
      { node: 'reload', text: 'The retry starts a new transaction and reads the current state, including the other request\'s points.' },
      { node: 'apply', text: 'It applies its change to the fresh data.', kind: 'ok' },
      { node: 'ok', text: 'The update matches the version and commits. Both requests\' points are kept.', kind: 'ok' },
    ],
    outcome: { text: 'Second attempt succeeds', ok: true, facts: [['Retry', 'the whole transaction, not just the save'], ['For user edits', 'return 409 and let the user decide']] },
    code: `for (int attempt = 1; ; attempt++) {
    try {
        loyalty.addPoints(customerId, 20);   // @Transactional
        break;
    } catch (ObjectOptimisticLockingFailureException e) {
        if (attempt == 3) throw e;
    }
}`,
  },
  {
    id: 'pessimistic', label: 'Pessimistic: SELECT FOR UPDATE',
    intro: 'Stock is 10. Two purchases load the product with @Lock(PESSIMISTIC_WRITE), subtract 1 in Java, and commit.',
    nodes: [
      { id: 't1', label: 'T1: select ... for update', sub: 'locks row, stock 10' },
      { id: 't2', label: 'T2: select ... for update', sub: 'waits' },
      { id: 't1c', label: 'T1: stock 9, commit', sub: 'lock released' },
      { id: 't2r', label: 'T2: reads stock 9', sub: 'writes 8' },
      DB,
    ],
    steps: [
      { node: 't1', text: 'T1 reads the row with a write lock.' },
      { node: 't2', text: 'T2 asks for the same lock and blocks.', kind: 'warn' },
      { node: 't1c', text: 'T1 writes 9 and commits, which releases the lock.', kind: 'ok' },
      { node: 't2r', text: 'T2 continues and reads the committed value, 9, and writes 8. No update is lost.', kind: 'ok' },
      { node: 'db', text: 'The cost is waiting: keep locked transactions short, and set a lock timeout so waiters do not hang.', kind: 'tx' },
    ],
    outcome: { text: 'Stock 8, T2 waited', ok: true, facts: [['Holds locks', 'until commit or rollback'], ['Good for', 'frequent conflicts on hot rows']] },
    code: `@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
@Query("select p from Product p where p.id = :id")
Optional<Product> findForUpdate(long id);   // select ... for update`,
  },
  {
    id: 'deadlock', label: 'Deadlock',
    intro: 'T1 transfers from account A to B and locks A, then B. At the same time T2 transfers from B to A and locks B, then A.',
    nodes: [
      { id: 't1a', label: 'T1 locks A' },
      { id: 't2b', label: 'T2 locks B' },
      { id: 't1b', label: 'T1 waits for B' },
      { id: 't2a', label: 'T2 waits for A' },
      { id: 'abort', label: 'deadlock detected', sub: 'one transaction aborted' },
      DB,
    ],
    steps: [
      { node: 't1a', text: 'T1 locks account A.' },
      { node: 't2b', text: 'T2 locks account B.' },
      { node: 't1b', text: 'T1 now needs B, held by T2. It waits.', kind: 'warn' },
      { node: 't2a', text: 'T2 needs A, held by T1. Each waits for the other forever.', kind: 'bad' },
      { node: 'db', text: 'The database detects the cycle.', kind: 'tx' },
      { node: 'abort', text: 'It aborts one transaction (PostgreSQL: ERROR: deadlock detected). Fix: always lock in the same order, for example by ascending id.', kind: 'bad' },
    ],
    outcome: { text: 'Deadlock: one transaction aborted', ok: false, facts: [['Fix', 'lock rows in a consistent order'], ['Spring exception', 'a ConcurrencyFailureException subtype']] },
    code: `@Transactional
public void transfer(long from, long to, long cents) {
    long first = Math.min(from, to), second = Math.max(from, to);
    Account a = accounts.findForUpdate(first).orElseThrow();   // always lower id first
    Account b = accounts.findForUpdate(second).orElseThrow();
    ...
}`,
  },
  {
    id: 'skip', label: 'Work queue with SKIP LOCKED',
    intro: 'Three worker pods poll a jobs table for pending jobs. Each runs select ... for update skip locked limit 10.',
    nodes: [
      { id: 'w1', label: 'worker 1', sub: 'locks jobs 1-10' },
      { id: 'w2', label: 'worker 2', sub: 'skips 1-10, locks 11-20' },
      { id: 'w3', label: 'worker 3', sub: 'locks 21-30' },
      { id: 'done', label: 'process + mark done', sub: 'commit releases locks' },
      DB,
    ],
    steps: [
      { node: 'w1', text: 'Worker 1 locks the first ten pending jobs.' },
      { node: 'w2', text: 'Worker 2 runs the same query. Without SKIP LOCKED it would wait; with it, locked rows are skipped and it takes the next ten.', kind: 'ok' },
      { node: 'w3', text: 'Worker 3 takes the next ten.', kind: 'ok' },
      { node: 'db', text: 'No job is handed to two workers, and nobody waits.', kind: 'tx' },
      { node: 'done', text: 'Each worker processes its jobs, marks them done and commits. If a worker crashes, its locks are released and the jobs become available again.', kind: 'ok' },
    ],
    outcome: { text: 'No job processed twice', ok: true, facts: [['Supported by', 'PostgreSQL, MySQL 8, Oracle'], ['Keep', 'transactions short; long jobs: mark as "taken" and commit first']] },
    code: `@Query(value = """
    select * from job
    where status = 'PENDING'
    order by id
    limit 10
    for update skip locked""", nativeQuery = true)
List<Job> claimBatch();   // call inside a @Transactional method`,
  },
];

export const lesson = {
  prefix: 'lk',
  description: 'Optimistic and pessimistic locking explained: @Version and optimistic lock failures, retries, SELECT FOR UPDATE with @Lock, lock timeouts, deadlocks and lock ordering, SKIP LOCKED work queues, and unique constraints.',
  versions: ['Spring Boot 4.x', 'Hibernate 7', 'PostgreSQL / MySQL'],
  basics: {
    what: [
      'Locking protects data that several transactions change at the same time. Without it, two users can read the same value, both change it, and one change silently disappears.',
      'There are two styles. Optimistic locking assumes conflicts are rare and checks for them when writing. Pessimistic locking assumes they are likely and locks rows while reading, so others wait.',
    ],
    how: [
      'Optimistic: add a @Version field. Hibernate adds "and version = ?" to every UPDATE and increments it. If another transaction changed the row first, 0 rows match and Spring throws ObjectOptimisticLockingFailureException.',
      'Pessimistic: load with @Lock(LockModeType.PESSIMISTIC_WRITE), which becomes SELECT ... FOR UPDATE. Other transactions trying to lock or update the row wait until you commit.',
      'Locks taken in different orders by different transactions can deadlock. The database aborts one of them; lock rows in a consistent order to avoid it.',
      'Some rules are best left to the database itself: a unique constraint stops double bookings, and an atomic UPDATE ... WHERE handles counters without any explicit lock.',
    ],
    terms: [
      ['@Version', 'A number or timestamp checked and incremented on every update of the entity.'],
      ['Optimistic lock failure', 'The update matched 0 rows because the version changed. Retry or report a conflict.'],
      ['PESSIMISTIC_WRITE', 'An exclusive row lock, SELECT ... FOR UPDATE, held until the transaction ends.'],
      ['Lock timeout', 'How long to wait for a lock before failing (jakarta.persistence.lock.timeout hint).'],
      ['Deadlock', 'Two transactions each waiting for a lock the other holds. The database aborts one.'],
      ['SKIP LOCKED', 'Skip rows other transactions have locked, instead of waiting. Ideal for job queues.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Entity
class Seat {
    @Id Long id;
    boolean taken;
    @Version Long version;
}

interface SeatRepository extends JpaRepository<Seat, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Seat s where s.id = :id")
    Optional<Seat> lockById(long id);
}`,
    },
    readMore: [
      { title: 'Jakarta Persistence 3.2', url: 'https://jakarta.ee/specifications/persistence/3.2/', note: 'the specification: @Version and lock modes' },
      { title: 'Hibernate ORM 7.0 User Guide', url: 'https://docs.hibernate.org/orm/7.0/userguide/html_single/', note: 'see the Locking chapter' },
      { title: 'PostgreSQL: explicit locking', url: 'https://www.postgresql.org/docs/current/explicit-locking.html', note: 'row-level locks and deadlocks' },
    ],
  },
  sayIt: 'For concurrent updates I choose between optimistic and pessimistic locking. Optimistic locking with @Version holds no locks; the update checks the version, and a conflict surfaces as ObjectOptimisticLockingFailureException, which I retry or turn into a 409. Pessimistic locking with @Lock(PESSIMISTIC_WRITE) issues SELECT FOR UPDATE, which makes others wait, so I keep those transactions short, set a lock timeout, and lock rows in a consistent order to avoid deadlocks. For job queues I use SKIP LOCKED, and for invariants like "one booking per seat" I rely on a unique constraint.',
  demoTitle: 'Two transactions, one row',
  demoIntro: 'Pick a scenario and step through how versions and row locks decide which transaction wins.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Locking scenarios'),
  code: [
    {
      label: 'Optimistic locking over HTTP',
      note: 'The version must travel with the form or the ETag, or the check compares against the wrong version.',
      bad: { title: 'Version reloaded on save', code: `@PutMapping("/products/{id}")
void update(@PathVariable long id, @RequestBody ProductForm f) {
    Product p = products.findById(id).orElseThrow();   // loads the latest version
    p.setPrice(f.price());                             // check can never fail
}` },
      good: { title: 'Client sends the version it saw', code: `@PutMapping("/products/{id}")
ResponseEntity<?> update(@PathVariable long id,
                         @RequestHeader("If-Match") long version,
                         @RequestBody ProductForm f) {
    Product p = products.findById(id).orElseThrow();
    if (!p.getVersion().equals(version))
        return ResponseEntity.status(HttpStatus.PRECONDITION_FAILED).build();
    p.setPrice(f.price());
    return ResponseEntity.noContent().build();
}` },
    },
    {
      label: 'Preventing double bookings',
      note: 'A check followed by an insert is a race. Let the database enforce uniqueness.',
      bad: { title: 'Check, then insert', code: `if (!bookings.existsByShowIdAndSeat(showId, seat)) {
    bookings.save(new Booking(showId, seat, user));   // two requests can both pass
}` },
      good: { title: 'Unique constraint', code: `@Table(uniqueConstraints =
    @UniqueConstraint(columnNames = { "show_id", "seat" }))
class Booking { ... }

try {
    bookings.saveAndFlush(new Booking(showId, seat, user));
} catch (DataIntegrityViolationException e) {
    throw new SeatTakenException(seat);
}` },
    },
    {
      label: 'Choosing a strategy',
      lang: 'text',
      code: `Atomic UPDATE ... WHERE    counters, stock, balances: one statement, no lock code
Unique constraint          "only one X per Y": seats, emails, idempotency keys
Optimistic (@Version)      user edits, rare conflicts, long think time; needs retry or 409
Pessimistic (FOR UPDATE)   hot rows with frequent conflicts; keep transactions short
SKIP LOCKED                job queues: many workers, no duplicates, no waiting
Distributed lock           only when the resource is not in one database`,
    },
  ],
  misconceptions: [
    { wrong: 'Optimistic locking locks the row.', right: 'It holds no lock. It detects a conflict at write time by checking the version, so it never blocks readers or writers.' },
    { wrong: '@Version is checked when the entity is loaded.', right: 'It is checked in the UPDATE (and DELETE) statement. A conflict appears at flush or commit.' },
    { wrong: 'Pessimistic locks are released when the method returns.', right: 'They are held until the transaction commits or rolls back. A long transaction holds them for its whole duration.' },
    { wrong: 'Deadlocks are a database bug.', right: 'They come from transactions locking the same rows in different orders. Lock in a consistent order and keep transactions short.' },
    { wrong: 'synchronized in Java prevents concurrent updates.', right: 'It only works inside one JVM. With several instances, use the database: constraints, version checks or row locks.' },
  ],
  followUps: [
    { q: 'When would you choose pessimistic over optimistic locking?', a: 'When conflicts are frequent, for example a hot row like a popular product\'s stock, so optimistic retries would keep failing. Also when a retry is expensive or has side effects you cannot repeat.' },
    { q: 'What is OPTIMISTIC_FORCE_INCREMENT for?', a: 'It increments the version of an entity even if it did not change, for example the parent Order when only its items change, so concurrent edits to the aggregate conflict.' },
    { q: 'How do you avoid waiting forever for a lock?', a: 'Set a lock timeout with the jakarta.persistence.lock.timeout hint or the database setting, or use NOWAIT / SKIP LOCKED. Handle the resulting exception as a conflict.' },
    { q: 'What happens to @Version with bulk JPQL updates?', a: 'Bulk updates bypass entities, so the version is not incremented unless you set it in the query (set p.version = p.version + 1) or use Hibernate\'s versioned update.' },
    { q: 'How would you implement a distributed lock?', a: 'Preferably avoid it by using the database (a row lock or advisory lock). If needed across systems, use a lease with a fencing token, for example via ShedLock, ZooKeeper or Redis, and design for the lock being lost.' },
  ],
  review: [
    {
      title: 'Two customers booked the same seat',
      brief: 'During a concert sale, support found several seats booked twice. The booking code checks availability before saving.',
      evidence: [
        { label: 'BookingService.java', code: `@Transactional
public Booking book(long showId, String seat, long userId) {
  if (bookings.existsByShowIdAndSeat(showId, seat)) {
    throw new SeatTakenException(seat);
  }
  return bookings.save(new Booking(showId, seat, userId));
}` },
        { label: 'Database', lang: 'text', code: `select show_id, seat, count(*) from booking group by 1, 2 having count(*) > 1;
 show_id | seat | count
     812 | C14  |     2
     812 | C15  |     2` },
      ],
      diagnosis: {
        prompt: 'Why did the check not help?',
        options: [
          { text: 'Check-then-insert is a race: two transactions both saw no booking, then both inserted. Nothing in the database prevents two rows for the same seat.', points: 50, why: 'Right. Each transaction checked a state the other was about to change.' },
          { text: 'The transaction isolation level was too low.', points: 20, why: 'Even REPEATABLE READ allows this, because the two inserts do not conflict. Only SERIALIZABLE would catch it, with retries.' },
          { text: 'existsBy... uses a cached result.', points: 5, why: 'It runs a query each time.' },
          { text: 'The save happened in a different transaction.', points: 0, why: 'Both run inside the same @Transactional method.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'A unique constraint on (show_id, seat), and turn DataIntegrityViolationException into SeatTakenException.', points: 50, why: 'Best. The database enforces the rule for every code path.' },
          { text: 'Lock the show row with PESSIMISTIC_WRITE before checking.', points: 35, why: 'Works, but serializes every booking for the show, which hurts during a sale.' },
          { text: 'Make book() synchronized.', points: 5, why: 'Only protects one instance; there are several.' },
          { text: 'Run the check twice.', points: 0, why: 'Still a race.' },
        ],
      },
      explain: 'Rules like "one booking per seat" belong in the schema. Code checks are for nice error messages, not for correctness.',
    },
    {
      title: 'Price edits overwrite each other',
      brief: 'Two merchandisers edited the same product at nearly the same time. The price change of the first disappeared, and nobody got an error.',
      evidence: [
        { label: 'ProductController.java', code: `@PutMapping("/products/{id}")
void update(@PathVariable long id, @RequestBody ProductForm f) {
  productService.update(id, f);   // loads the product, copies all fields from the form
}` },
        { label: 'Product.java', code: `@Entity
class Product {
  @Id Long id;
  String name;
  BigDecimal price;
  String description;
  // no @Version
}` },
      ],
      diagnosis: {
        prompt: 'Why was the first change lost?',
        options: [
          { text: 'Both forms were based on the same old data. The second save copied its stale price over the first change, and nothing detects that the row changed in between.', points: 50, why: 'Right. A classic lost update across two HTTP requests.' },
          { text: 'The first transaction was rolled back.', points: 5, why: 'It committed. The second one overwrote it.' },
          { text: 'Hibernate cached the old price.', points: 10, why: 'Each request loads the product fresh. The stale value came from the form.' },
          { text: 'The isolation level was READ COMMITTED.', points: 15, why: 'The two requests are separate transactions minutes apart. No isolation level covers that.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Add @Version, send it with the form (or as an ETag), compare it on save, and return 409 so the user can review the other change.', points: 50, why: 'Best. Conflicts are detected across requests, and the user decides.' },
          { text: 'Add @Version only.', points: 25, why: 'Protects concurrent transactions, but the service reloads the latest version before applying the form, so this case is still missed.' },
          { text: 'Lock the product with PESSIMISTIC_WRITE while the form is open.', points: 0, why: 'A lock cannot be held across HTTP requests and user think time.' },
          { text: 'Only update the fields that changed.', points: 30, why: 'Reduces the damage, but two changes to the same field still overwrite each other.' },
        ],
      },
      explain: 'Optimistic locking is the tool for user edits, but the version has to come from what the user saw, not from a fresh load.',
    },
    {
      title: 'Transfers fail with deadlocks under load',
      brief: 'The wallet service locks both accounts before moving money. In the load test about 2% of transfers fail.',
      evidence: [
        { label: 'PostgreSQL log', lang: 'log', code: `ERROR:  deadlock detected
DETAIL:  Process 4121 waits for ShareLock on transaction 99812; blocked by process 4180.
         Process 4180 waits for ShareLock on transaction 99807; blocked by process 4121.` },
        { label: 'TransferService.java', code: `@Transactional
public void transfer(long from, long to, long cents) {
  Account a = accounts.findForUpdate(from).orElseThrow();
  Account b = accounts.findForUpdate(to).orElseThrow();
  a.debit(cents);
  b.credit(cents);
}` },
      ],
      diagnosis: {
        prompt: 'Why the deadlocks?',
        options: [
          { text: 'Transfers A→B and B→A lock the same two rows in opposite orders, so each can hold one lock and wait for the other.', points: 50, why: 'Right. The lock order follows the transfer direction.' },
          { text: 'The pool is too small.', points: 5, why: 'That causes connection timeouts, not database deadlocks.' },
          { text: 'PESSIMISTIC_WRITE is buggy in Hibernate.', points: 0, why: 'The database detected a real lock cycle.' },
          { text: 'The isolation level is too low.', points: 10, why: 'Deadlocks come from lock order, at any isolation level.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Always lock the lower account id first, and retry the rare remaining failures.', points: 50, why: 'Best. A consistent order removes the cycle.' },
          { text: 'Switch to optimistic locking with retries.', points: 30, why: 'Works for low contention, but hot accounts will retry a lot.' },
          { text: 'Add a lock timeout of 1 second.', points: 15, why: 'Fails faster, but still fails.' },
          { text: 'Remove the locks.', points: 0, why: 'Brings back lost updates on balances.' },
        ],
      },
      explain: 'Deadlocks are about order. Sort the resources you lock, keep the transaction short, and treat the occasional failure as retryable.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
