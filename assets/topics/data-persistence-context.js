// Data: persistence context and dirty checking. The demo follows entities in and out of the
// persistence context (the first-level cache) and shows when Hibernate writes SQL on its own.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const PC = { id: 'pc', lane: 'side', label: 'Persistence context', sub: 'one per transaction: id → managed entity + snapshot' };

const SCENARIOS = [
  {
    id: 'cache', label: 'find() twice',
    intro: 'Inside one @Transactional method: a = em.find(Customer.class, 1L); b = em.find(Customer.class, 1L); a == b?',
    nodes: [
      { id: 'find1', label: 'find(Customer, 1)', sub: 'first call' },
      { id: 'sql', label: 'SELECT ... where id = 1' },
      { id: 'find2', label: 'find(Customer, 1)', sub: 'second call' },
      { id: 'same', label: 'a == b', sub: 'true' },
      PC,
    ],
    steps: [
      { node: 'find1', text: 'The first find looks in the persistence context. Customer 1 is not there yet.' },
      { node: 'sql', text: 'So Hibernate runs one SELECT and builds the entity.' },
      { node: 'pc', text: 'The entity is stored under its id, together with a snapshot of its loaded values. It is now managed.', kind: 'tx' },
      { node: 'find2', text: 'The second find hits the persistence context. No SQL at all.', kind: 'ok' },
      { node: 'same', text: 'Both calls return the very same Java object. One row, one instance per persistence context.', kind: 'ok' },
    ],
    outcome: { text: '1 SELECT', ok: true, facts: [['a == b', 'true'], ['Scope', 'one transaction (one EntityManager)']] },
    code: `@Transactional
void demo() {
    Customer a = em.find(Customer.class, 1L);   // SELECT
    Customer b = em.find(Customer.class, 1L);   // no SQL
    System.out.println(a == b);                 // true
}`,
  },
  {
    id: 'dirty', label: 'Change without save()',
    intro: 'A @Transactional service loads customer 1, calls setName("Ana B."), and returns. There is no repository.save() call.',
    nodes: [
      { id: 'load', label: 'findById(1)', sub: 'managed + snapshot' },
      { id: 'set', label: 'setName("Ana B.")', sub: 'only Java memory' },
      { id: 'commit', label: 'commit', sub: 'flush first' },
      { id: 'update', label: 'UPDATE customer set name=?' },
      PC,
    ],
    steps: [
      { node: 'load', text: 'The loaded customer is managed, and Hibernate keeps a copy of its original values.' },
      { node: 'set', text: 'The setter only changes the Java object. No SQL yet.' },
      { node: 'commit', text: 'Before committing, the transaction manager flushes the persistence context.' },
      { node: 'pc', text: 'Dirty checking: every managed entity is compared with its snapshot. name differs.', kind: 'tx' },
      { node: 'update', text: 'Hibernate writes an UPDATE for the changed entity, then the transaction commits.', kind: 'ok' },
    ],
    outcome: { text: 'UPDATE without save()', ok: true, facts: [['save() needed for', 'new entities only'], ['readOnly = true', 'skips dirty checking']] },
    code: `@Transactional
public void rename(long id, String name) {
    Customer c = customers.findById(id).orElseThrow();
    c.setName(name);          // no save() needed
}                             // flush: UPDATE customer set name=? where id=?`,
  },
  {
    id: 'detached', label: 'Edit a detached entity',
    intro: 'A controller calls service.get(1) (transactional), changes the returned customer\'s name, and returns. Open-in-view is off.',
    nodes: [
      { id: 'get', label: 'service.get(1)', sub: '@Transactional' },
      { id: 'end', label: 'transaction ends', sub: 'context closed' },
      { id: 'set', label: 'controller: setName(...)', sub: 'detached object' },
      { id: 'none', label: 'no SQL', sub: 'change lost' },
      PC,
    ],
    steps: [
      { node: 'get', text: 'Inside the service, the customer is managed.' },
      { node: 'end', text: 'The transaction commits and the persistence context closes.' },
      { node: 'pc', text: 'The customer is now detached: nothing tracks it any more.', kind: 'tx' },
      { node: 'set', text: 'The controller changes it. That is just a field write on a plain object.', kind: 'warn' },
      { node: 'none', text: 'No flush will ever see this object, so the change never reaches the database.', kind: 'bad' },
    ],
    outcome: { text: 'Change lost', ok: false, facts: [['Fix', 'change it inside a @Transactional service method'], ['Or', 'merge() it back (copies onto a managed instance)']] },
    code: `// Controller
Customer c = service.get(1L);   // detached after the service returns
c.setName("Ana B.");            // nothing is saved

// Service, fixed
@Transactional
public void rename(long id, String name) {
    customers.findById(id).orElseThrow().setName(name);
}`,
  },
  {
    id: 'lazy', label: 'Lazy collection after the transaction',
    intro: 'Order.items is a lazy @OneToMany. The service returns an Order, and the controller calls order.getItems().size(). Open-in-view is off.',
    nodes: [
      { id: 'load', label: 'findById(order)', sub: 'items = proxy collection' },
      { id: 'end', label: 'transaction ends', sub: 'session closed' },
      { id: 'touch', label: 'getItems().size()', sub: 'needs a SELECT' },
      { id: 'ex', label: 'LazyInitializationException' },
      PC,
    ],
    steps: [
      { node: 'load', text: 'The Order is loaded. items is an uninitialized placeholder, not the real list.' },
      { node: 'end', text: 'The transaction and its persistence context close.' },
      { node: 'touch', text: 'size() needs the rows, so the collection tries to load them.' },
      { node: 'pc', text: 'There is no open session to run the SELECT.', kind: 'tx' },
      { node: 'ex', text: 'LazyInitializationException: failed to lazily initialize a collection ... no session.', kind: 'bad' },
    ],
    outcome: { text: 'LazyInitializationException', ok: false, facts: [['Fix', 'fetch what you need in the query (join fetch, entity graph) or return a DTO'], ['Not a fix', 'switching to EAGER everywhere']] },
    code: `@Query("select o from Order o join fetch o.items where o.id = :id")
Optional<Order> findWithItems(long id);

// or map to a DTO inside the transaction
record OrderView(long id, List<String> skus) { }`,
  },
  {
    id: 'autoflush', label: 'Query after persist',
    intro: 'In one transaction: persist(new Order(...)), then run the JPQL query select count(o) from Order o. Flush mode is the default, AUTO.',
    nodes: [
      { id: 'persist', label: 'persist(order)', sub: 'managed, no INSERT yet' },
      { id: 'query', label: 'JPQL count(Order)' },
      { id: 'flush', label: 'auto flush', sub: 'INSERT order' },
      { id: 'result', label: 'count', sub: 'includes the new order' },
      PC,
    ],
    steps: [
      { node: 'persist', text: 'persist makes the order managed. Hibernate usually delays the INSERT until flush.' },
      { node: 'query', text: 'A query on the order table is about to run.' },
      { node: 'pc', text: 'With FlushMode AUTO, Hibernate flushes pending changes that could affect the query result first.', kind: 'tx' },
      { node: 'flush', text: 'The INSERT is sent (still inside the uncommitted transaction).', kind: 'ok' },
      { node: 'result', text: 'The count sees the new order, so the query is consistent with what the code did.', kind: 'ok' },
    ],
    outcome: { text: 'Count includes the new order', ok: true, facts: [['FlushMode.COMMIT', 'only flushes at commit'], ['Native SQL', 'Hibernate may flush the whole context to be safe']] },
    code: `@Transactional
long create() {
    em.persist(new Order("ana"));                // no INSERT yet
    return em.createQuery("select count(o) from Order o", Long.class)
             .getSingleResult();                 // flush, then count
}`,
  },
  {
    id: 'bulk', label: 'Import 100,000 rows',
    intro: 'One transaction persists 100,000 entities in a loop, without flush() or clear().',
    nodes: [
      { id: 'loop', label: 'persist() × 100,000' },
      { id: 'grow', label: 'context keeps them all', sub: 'entities + snapshots' },
      { id: 'slow', label: 'flush checks every entity' },
      { id: 'oom', label: 'heap fills up' },
      { id: 'fix', label: 'flush() + clear() every 50', sub: 'plus jdbc.batch_size' },
      PC,
    ],
    steps: [
      { node: 'loop', text: 'Every persisted entity becomes managed and stays managed until the transaction ends.' },
      { node: 'grow', text: 'The persistence context holds 100,000 entities and their snapshots.', kind: 'warn' },
      { node: 'slow', text: 'Every flush, including auto flushes before queries, walks the whole context. It gets slower and slower.', kind: 'bad' },
      { node: 'oom', text: 'With big entities, the heap runs out before the commit.', kind: 'bad' },
      { node: 'pc', text: 'The first-level cache is meant for a unit of work, not for bulk processing.', kind: 'tx' },
      { node: 'fix', text: 'Every 50 rows, flush() to send the batch and clear() to detach the entities. Set hibernate.jdbc.batch_size to the same number.', kind: 'ok' },
    ],
    outcome: { text: 'Heap grows until OutOfMemoryError', ok: false, facts: [['Fix', 'flush() + clear() every N rows'], ['Also', 'spring.jpa.properties.hibernate.jdbc.batch_size=50']] },
    code: `@Transactional
void importAll(List<PriceRow> rows) {
    for (int i = 0; i < rows.size(); i++) {
        em.persist(toEntity(rows.get(i)));
        if (i % 50 == 49) {
            em.flush();   // send the pending INSERTs
            em.clear();   // detach them, free the memory
        }
    }
}`,
  },
];

export const lesson = {
  prefix: 'pc',
  description: 'JPA persistence context explained: entity states, the first-level cache, dirty checking, flush modes, detached entities and merge, LazyInitializationException, open-in-view, and flush/clear for bulk work.',
  versions: ['Spring Boot 4.x', 'Hibernate 7', 'Jakarta Persistence 3.2'],
  basics: {
    what: [
      'The persistence context is the set of entity objects that one EntityManager (one Hibernate session) is currently tracking. In a Spring app, there is normally one per transaction.',
      'It acts as a first-level cache, guaranteeing one Java object per database row, and as a change tracker: when it flushes, it writes the changes you made to managed entities, without any save call.',
    ],
    how: [
      'An entity is in one of four states. Transient: a new object JPA does not know. Managed: tracked by the current persistence context. Detached: was managed, but its context closed. Removed: scheduled for deletion.',
      'find, queries and persist return or create managed entities. Hibernate keeps a snapshot of each managed entity\'s loaded state.',
      'Flush compares every managed entity with its snapshot (dirty checking) and sends INSERT, UPDATE and DELETE statements. It happens before commit, and with the default AUTO mode also before queries whose results it could affect.',
      'When the transaction ends, the context closes and its entities become detached. Lazy associations can no longer be loaded, and changes are no longer tracked.',
      'Spring Boot enables open-in-view by default, which keeps the persistence context open until the web response is written, and logs a warning about it at startup.',
    ],
    terms: [
      ['Managed', 'Tracked by an open persistence context. Changes are saved at flush.'],
      ['Detached', 'Not tracked any more. Changes are ignored unless you merge it.'],
      ['Dirty checking', 'Comparing managed entities with their snapshots at flush time to find changes.'],
      ['Flush', 'Sending pending changes to the database as SQL. It does not commit.'],
      ['merge', 'Copies a detached object\'s state onto a managed instance and returns that managed instance.'],
      ['Open-in-view', 'Keeps the persistence context open for the whole web request (spring.jpa.open-in-view).'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Service
class CustomerService {
    private final CustomerRepository customers;

    @Transactional
    public void moveToCity(long id, String city) {
        Customer c = customers.findById(id).orElseThrow();  // managed
        c.setCity(city);                                    // tracked
    }   // commit -> flush -> UPDATE customer set city=? where id=?

    @Transactional
    public Customer register(String name) {
        return customers.save(new Customer(name));          // transient -> managed
    }
}`,
    },
    readMore: [
      { title: 'Jakarta Persistence 3.2', url: 'https://jakarta.ee/specifications/persistence/3.2/', note: 'the specification: entity lifecycle, EntityManager' },
      { title: 'Hibernate ORM 7.0 User Guide', url: 'https://docs.hibernate.org/orm/7.0/userguide/html_single/', note: 'see the Flushing and Persistence Context chapters' },
      { title: 'SQL databases in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/data/sql.html', note: 'Spring Boot reference: JPA setup and open-in-view' },
      { title: 'Spring Data JPA', url: 'https://docs.spring.io/spring-data/jpa/reference/', note: 'Spring Data JPA reference' },
    ],
  },
  sayIt: 'The persistence context is the set of managed entities in one EntityManager, usually one per transaction. It is a first-level cache, so finding the same id twice returns the same object without a second SELECT, and it tracks changes: at flush, Hibernate compares each managed entity with its snapshot and writes UPDATEs, so I do not call save for loaded entities. Flush happens before commit and, in AUTO mode, before queries that need it. Once the transaction ends, entities are detached: changes are ignored and lazy associations throw LazyInitializationException, so I fetch what I need inside the transaction or return DTOs. For bulk work I flush and clear in chunks.',
  demoTitle: 'Watch the persistence context',
  demoIntro: 'Pick a scenario and step through when Hibernate reads from its cache, tracks a change, or writes SQL on its own.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Persistence context scenarios'),
  code: [
    {
      label: 'Updating an entity',
      note: 'Calling save on a managed entity does nothing useful; what matters is that the change happens inside the transaction.',
      bad: { title: 'Load in one place, change in another', code: `// Controller
CustomerDto update(long id, CustomerDto in) {
    Customer c = service.load(id);      // detached on return
    c.setName(in.name());
    return toDto(service.save(c));      // merge: extra SELECT, copies every field
}` },
      good: { title: 'One transactional unit of work', code: `// Service
@Transactional
public CustomerDto rename(long id, String name) {
    Customer c = customers.findById(id).orElseThrow();
    c.setName(name);                    // dirty checking writes it
    return toDto(c);                    // build the DTO while managed
}` },
    },
    {
      label: 'Lazy loading',
      note: 'Open-in-view hides LazyInitializationException by running extra queries during view rendering, outside your transaction.',
      bad: { title: 'Relying on open-in-view', code: `# default: true, and Boot logs a warning
spring.jpa.open-in-view=true

// Controller serializes order.getItems() -> extra SELECTs
// while the response is written, holding a connection` },
      good: { title: 'Fetch on purpose', code: `spring.jpa.open-in-view=false

@EntityGraph(attributePaths = "items")
Optional<Order> findWithItemsById(long id);` },
    },
    {
      label: 'EntityManager operations',
      lang: 'java',
      code: `Customer c = new Customer("ana");   // transient
em.persist(c);                      // managed (INSERT at flush)

Customer same = em.find(Customer.class, c.getId());  // from the context, same object

em.detach(c);                       // detached: changes ignored
Customer managed = em.merge(c);     // copy onto a managed instance; c stays detached

em.remove(managed);                 // removed (DELETE at flush)

em.flush();                         // send SQL now, do not commit
em.clear();                         // detach everything`,
    },
  ],
  misconceptions: [
    { wrong: 'You must call save() after changing an entity.', right: 'A managed entity\'s changes are written at flush by dirty checking. save() is for new entities; for a managed one it is unnecessary.' },
    { wrong: 'flush() commits the transaction.', right: 'flush only sends SQL. The changes are still part of the open transaction and are undone by a rollback.' },
    { wrong: 'merge() attaches the object you pass in.', right: 'merge returns a different, managed instance and leaves your object detached. Keep using the returned instance.' },
    { wrong: 'The first-level cache is shared between requests.', right: 'It belongs to one persistence context, usually one transaction. A second-level cache is a separate, optional feature.' },
    { wrong: 'FetchType.EAGER fixes LazyInitializationException.', right: 'It loads the association on every query, often causing N+1 selects. Fetch what each use case needs with join fetch, entity graphs or DTO projections.' },
  ],
  followUps: [
    { q: 'What does @Transactional(readOnly = true) change for Hibernate?', a: 'Spring sets the session to read-only and the flush mode to manual, so Hibernate skips dirty checking and does not keep snapshots for loaded entities. That saves memory and CPU on read paths.' },
    { q: 'When does Hibernate run the INSERT for persist()?', a: 'Usually at the next flush. The exception is IDENTITY id generation: Hibernate must INSERT immediately to learn the id, which also prevents JDBC batching of inserts. Sequences avoid both problems.' },
    { q: 'Why is open-in-view considered harmful?', a: 'It holds a database connection for the whole request, including view rendering and serialization, and hides lazy loading that runs outside your transaction. Turn it off and fetch explicitly.' },
    { q: 'What is the difference between persist and merge?', a: 'persist makes the given new object managed and fails for a detached one. merge copies the state of any object onto a managed instance, loading or creating it, and returns that instance.' },
    { q: 'How can you see when Hibernate flushes?', a: 'Enable SQL logging (org.hibernate.SQL at debug) and statistics (hibernate.generate_statistics), or use a datasource proxy in tests to count statements per transaction.' },
  ],
  predict: [
    {
      q: 'What is printed, and how many SELECT statements run?',
      code: `@Transactional
void demo() {
    Customer a = em.find(Customer.class, 1L);
    Customer b = em.find(Customer.class, 1L);
    System.out.println(a == b);
}`,
      options: ['false, 2 SELECTs', 'true, 1 SELECT', 'true, 2 SELECTs', 'false, 1 SELECT'],
      answer: 1,
      explain: 'The second find is served from the persistence context, and it returns the same instance.',
    },
    {
      q: 'Which SQL runs when this method commits?',
      code: `@Transactional
public void rename(long id) {
    Customer c = customers.findById(id).orElseThrow();
    c.setName("Ana B.");
}`,
      options: ['SELECT, then UPDATE', 'Only the SELECT', 'SELECT, then DELETE and INSERT', 'Nothing: save() was never called'],
      answer: 0,
      explain: 'The customer is managed, so dirty checking finds the new name at flush and writes an UPDATE.',
    },
    {
      q: 'There is no @Transactional on this method and open-in-view is off. What is written to the database?',
      code: `public void rename(long id) {
    Customer c = customers.findById(id).orElseThrow();
    c.setName("Ana B.");
}`,
      options: ['An UPDATE when the method returns', 'An UPDATE at the next request', 'Nothing', 'LazyInitializationException'],
      answer: 2,
      explain: 'findById runs in its own short transaction. When it returns, the entity is detached, so the change is never flushed.',
    },
  ],
  quiz: [
    {
      q: 'Which entity state means "tracked, and changes will be flushed"?',
      options: ['Transient', 'Managed', 'Detached', 'Removed'],
      answer: 1,
      explain: 'Only managed entities take part in dirty checking.',
    },
    {
      q: 'What does em.flush() do?',
      options: ['Commits the transaction', 'Clears the first-level cache', 'Closes the EntityManager', 'Sends pending changes as SQL inside the current transaction'],
      answer: 3,
      explain: 'Flush writes SQL but does not commit. A rollback still undoes it.',
    },
    {
      q: 'You call merge(detachedCustomer). Which object is managed afterwards?',
      options: ['The instance returned by merge', 'detachedCustomer', 'Both', 'Neither until flush'],
      answer: 0,
      explain: 'merge copies the state onto a managed instance and returns it. The argument stays detached.',
    },
    {
      q: 'A lazy collection is read after the transaction ended (open-in-view off). What happens?',
      options: ['It returns an empty list', 'It loads with a new connection', 'LazyInitializationException', 'It returns null'],
      answer: 2,
      explain: 'Loading needs an open session, which is gone.',
    },
    {
      q: 'Why call flush() and clear() every N rows in a bulk import?',
      options: ['To commit every N rows', 'To keep the persistence context small and send SQL in batches', 'Because persist() needs it', 'To refresh entities from the database'],
      answer: 1,
      explain: 'Otherwise every entity and its snapshot stay in memory, and each flush gets slower.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
