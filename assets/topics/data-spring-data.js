// Data: Spring Data JPA repositories. The demo follows a repository call through the generated proxy
// and into JPA, and shows the surprises: query parsing at startup, save() on assigned ids,
// paging cost, bulk updates that skip the persistence context, and derived deletes.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const PROXY = { id: 'proxy', lane: 'side', label: 'Repository proxy', sub: 'generated at startup, backed by SimpleJpaRepository' };

const SCENARIOS = [
  {
    id: 'derived', label: 'Derived query',
    intro: 'interface CustomerRepository extends JpaRepository<Customer, Long> { List<Customer> findByEmailAndActiveTrue(String email); }',
    nodes: [
      { id: 'boot', label: 'startup', sub: 'scan repository interfaces' },
      { id: 'parse', label: 'parse method name', sub: 'findBy · Email · And · ActiveTrue' },
      { id: 'jpql', label: 'build query', sub: 'where email = ?1 and active = true' },
      { id: 'call', label: 'findByEmailAndActiveTrue(...)' },
      { id: 'sql', label: 'SQL', sub: 'select ... from customer where ...' },
      PROXY,
    ],
    steps: [
      { node: 'boot', text: 'At startup, Spring Data finds the interface and creates a proxy for it. You never write the class.' },
      { node: 'parse', text: 'Each query method name is split into a subject (find) and property expressions joined by And / Or.' },
      { node: 'jpql', text: 'Every property is checked against the Customer entity, and a query is prepared.', kind: 'ok' },
      { node: 'call', text: 'At run time, your call goes to the proxy.' },
      { node: 'proxy', text: 'The proxy binds the email parameter and runs the prepared query through the EntityManager.', kind: 'tx' },
      { node: 'sql', text: 'Hibernate turns it into SQL. The results are managed entities.', kind: 'ok' },
    ],
    outcome: { text: 'Query built at startup', ok: true, facts: [['Keywords', 'And, Or, Between, LessThan, Like, In, IsNull, OrderBy...'], ['Too long a name?', 'switch to @Query']] },
    code: `interface CustomerRepository extends JpaRepository<Customer, Long> {
    List<Customer> findByEmailAndActiveTrue(String email);
    Optional<Customer> findFirstByCityOrderByCreatedAtDesc(String city);
    long countByActiveFalse();
    boolean existsByEmail(String email);
}`,
  },
  {
    id: 'typo', label: 'Typo in a method name',
    intro: 'Someone adds List<Customer> findByEmial(String email) to the repository.',
    nodes: [
      { id: 'boot', label: 'startup', sub: 'create repository proxies' },
      { id: 'parse', label: 'parse findByEmial', sub: 'property "emial"' },
      { id: 'check', label: 'check Customer', sub: 'no such property' },
      { id: 'fail', label: 'APPLICATION FAILED TO START' },
      PROXY,
    ],
    steps: [
      { node: 'boot', text: 'Repositories are created while the context starts.' },
      { node: 'parse', text: 'The method name gives the property path "emial".' },
      { node: 'check', text: 'Customer has no property with that name.', kind: 'bad' },
      { node: 'proxy', text: 'Query creation fails, so the repository bean cannot be created.', kind: 'tx' },
      { node: 'fail', text: 'No property \'emial\' found for type \'Customer\'. The mistake is caught at startup, not in production traffic.', kind: 'ok' },
    ],
    outcome: { text: 'Startup fails: No property emial found', ok: false, facts: [['Also checked at startup', 'JPQL in @Query'], ['Not checked', 'native SQL in @Query(nativeQuery = true)']] },
    code: `List<Customer> findByEmial(String email);
// Startup: Could not create query for method ... findByEmial(String);
//   No property 'emial' found for type 'Customer'`,
  },
  {
    id: 'assigned', label: 'save() with an assigned id',
    intro: 'Order uses a UUID set in the constructor (no @GeneratedValue, no @Version). The code calls orders.save(new Order(...)).',
    nodes: [
      { id: 'save', label: 'save(order)' },
      { id: 'isnew', label: 'isNew(order)?', sub: 'id is not null → false' },
      { id: 'merge', label: 'em.merge(order)', sub: 'SELECT by id first' },
      { id: 'insert', label: 'INSERT', sub: 'row did not exist' },
      { id: 'fix', label: 'Persistable / @Version', sub: 'tell Spring it is new' },
      PROXY,
    ],
    steps: [
      { node: 'save', text: 'save() must decide between persist (new) and merge (existing).' },
      { node: 'proxy', text: 'By default, an entity is new when its id is null (or its @Version is null).', kind: 'tx' },
      { node: 'isnew', text: 'The UUID is already set, so Spring Data thinks the order exists.', kind: 'warn' },
      { node: 'merge', text: 'merge loads the row by id to copy state onto it: an extra SELECT for every new order.', kind: 'bad' },
      { node: 'insert', text: 'The SELECT finds nothing, so Hibernate inserts. It works, but every insert costs two round trips.', kind: 'warn' },
      { node: 'fix', text: 'Add a @Version field, or implement Persistable.isNew(), so save() can call persist directly.', kind: 'ok' },
    ],
    outcome: { text: 'Extra SELECT before every INSERT', ok: false, facts: [['Rule', 'new = id null, or @Version null'], ['Fix', '@Version, or implement Persistable<ID>']] },
    code: `@Entity
class Order implements Persistable<UUID> {
    @Id private UUID id = UUID.randomUUID();
    @Transient private boolean isNew = true;

    @Override public boolean isNew() { return isNew; }

    @PostLoad @PostPersist
    void markNotNew() { isNew = false; }
}`,
  },
  {
    id: 'page', label: 'Page vs Slice',
    intro: 'An infinite-scroll feed calls findByCity("Pune", PageRequest.of(0, 20)). The method returns Page<Customer>. The table has 5 million rows.',
    nodes: [
      { id: 'call', label: 'findByCity(city, page 0, size 20)' },
      { id: 'data', label: 'content query', sub: 'limit 20 offset 0' },
      { id: 'count', label: 'count query', sub: 'count(*) over all matches' },
      { id: 'slice', label: 'Slice<T>', sub: 'fetch 21, no count' },
      PROXY,
    ],
    steps: [
      { node: 'call', text: 'The caller asks for the first 20 rows.' },
      { node: 'data', text: 'The content query reads 20 rows. Fast with an index.', kind: 'ok' },
      { node: 'proxy', text: 'Page also promises getTotalElements() and getTotalPages(), so the proxy must know the total.', kind: 'tx' },
      { node: 'count', text: 'A second query counts every matching row, which can be the slow part on a big table.', kind: 'warn' },
      { node: 'slice', text: 'Slice reads size + 1 rows to know whether there is a next page, and runs no count. Ideal for "load more".', kind: 'ok' },
    ],
    outcome: { text: '2 queries for a Page', ok: true, facts: [['Slice', '1 query, hasNext() only'], ['Deep pages', 'offset gets slow: use keyset pagination']] },
    code: `Page<Customer>  findByCity(String city, Pageable p);   // content + count
Slice<Customer> findSliceByCity(String city, Pageable p); // content only

// Keyset ("seek") pagination for deep scrolling
List<Customer> findTop20ByCityAndIdGreaterThanOrderByIdAsc(String city, long lastId);`,
  },
  {
    id: 'modifying', label: 'Bulk update, then read',
    intro: 'In one transaction: load product 7 (price 100), run @Modifying @Query("update Product p set p.price = p.price * 1.1"), then read product 7\'s price again.',
    nodes: [
      { id: 'load', label: 'findById(7)', sub: 'managed, price 100' },
      { id: 'bulk', label: '@Modifying update', sub: 'straight to the database' },
      { id: 'db', label: 'database row', sub: 'price 110' },
      { id: 'read', label: 'product.getPrice()', sub: 'still 100' },
      { id: 'fix', label: 'clearAutomatically = true' },
      PROXY,
    ],
    steps: [
      { node: 'load', text: 'Product 7 is managed in the persistence context with price 100.' },
      { node: 'bulk', text: 'A bulk JPQL update runs as one SQL UPDATE, bypassing the persistence context.' },
      { node: 'db', text: 'In the database, the price is now 110.', kind: 'ok' },
      { node: 'read', text: 'The managed object was not refreshed, and findById would return it from the cache. The code sees 100.', kind: 'bad' },
      { node: 'proxy', text: 'Spring Data can clear the persistence context after the update.', kind: 'tx' },
      { node: 'fix', text: 'clearAutomatically = true detaches everything, so the next read loads 110. flushAutomatically = true writes pending changes first.', kind: 'ok' },
    ],
    outcome: { text: 'Stale value read', ok: false, facts: [['Fix', '@Modifying(clearAutomatically = true, flushAutomatically = true)'], ['Needs', 'a transaction']] },
    code: `@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Product p set p.price = p.price * :factor where p.category = :c")
int reprice(@Param("c") String category, @Param("factor") BigDecimal factor);`,
  },
  {
    id: 'deleteby', label: 'Derived delete',
    intro: 'A nightly job calls sessions.deleteByExpiresAtBefore(now). 10,000 sessions have expired.',
    nodes: [
      { id: 'call', label: 'deleteByExpiresAtBefore(now)' },
      { id: 'select', label: 'SELECT matching sessions', sub: '10,000 entities loaded' },
      { id: 'each', label: 'em.remove() each', sub: '10,000 DELETEs' },
      { id: 'bulk', label: '@Modifying @Query delete', sub: '1 DELETE' },
      PROXY,
    ],
    steps: [
      { node: 'call', text: 'A derived delete method looks like one statement.' },
      { node: 'select', text: 'It first loads every matching entity, so that lifecycle callbacks and cascades can run.', kind: 'warn' },
      { node: 'each', text: 'Then it removes them one at a time: 10,001 statements and 10,000 objects in memory.', kind: 'bad' },
      { node: 'proxy', text: 'This is correct when cascades or @PreRemove matter, but expensive for plain cleanup.', kind: 'tx' },
      { node: 'bulk', text: 'For cleanup jobs, a @Modifying JPQL delete runs a single DELETE ... WHERE.', kind: 'ok' },
    ],
    outcome: { text: '10,001 statements', ok: false, facts: [['Bulk delete', '1 statement, no cascades or callbacks'], ['Also', 'deleteAllInBatch() for whole tables']] },
    code: `// Loads, then deletes one by one
long deleteByExpiresAtBefore(Instant t);

// One statement
@Modifying
@Query("delete from Session s where s.expiresAt < :t")
int purgeExpired(@Param("t") Instant t);`,
  },
];

export const lesson = {
  prefix: 'sd',
  description: 'Spring Data JPA explained: repository proxies, derived queries checked at startup, @Query, save() and isNew, Page vs Slice, projections, @Modifying bulk updates, and the default transactions of repository methods.',
  versions: ['Spring Boot 4.x', 'Spring Data JPA 4.x', 'Hibernate 7'],
  basics: {
    what: [
      'Spring Data JPA lets you declare a repository interface and generates the implementation. You get CRUD methods, paging and sorting for free, and you add queries by naming a method or writing @Query.',
      'It does not replace JPA. Every repository call ends up as EntityManager operations, so persistence-context rules (managed entities, dirty checking, lazy loading) still apply.',
    ],
    how: [
      'At startup, Spring Data creates a proxy for every interface that extends Repository (usually JpaRepository<T, ID>). Built-in methods are implemented by SimpleJpaRepository.',
      'Query methods are derived from their names (findByEmailAndActiveTrue), declared with @Query in JPQL or native SQL, or written by hand in a custom fragment. Derived and JPQL queries are checked at startup.',
      'save() calls persist for a new entity and merge for an existing one. An entity is new when its id is null, or its @Version is null, unless it implements Persistable.',
      'Repository methods are transactional by default: reads are read-only, and save and delete get a normal transaction. Calls from a @Transactional service join the service\'s transaction.',
      'Projections return only some columns: an interface or record whose properties match the selected fields.',
    ],
    terms: [
      ['JpaRepository', 'The usual base interface: CRUD, paging and sorting, flush, and batch deletes.'],
      ['Derived query', 'A query built from the method name, such as findTop10ByCityOrderByNameAsc.'],
      ['@Query', 'Declares JPQL (or native SQL with nativeQuery = true) on a repository method.'],
      ['Page / Slice', 'Paged results. Page also runs a count query; Slice only knows whether there is a next page.'],
      ['Projection', 'A record or interface return type with fewer fields than the entity.'],
      ['@Modifying', 'Marks an UPDATE or DELETE @Query, which runs in bulk and bypasses the persistence context.'],
    ],
    example: {
      title: 'Smallest example',
      code: `public interface CustomerRepository extends JpaRepository<Customer, Long> {

    Optional<Customer> findByEmail(String email);

    Slice<Customer> findByCityOrderByIdAsc(String city, Pageable page);

    @Query("select new com.acme.CustomerName(c.id, c.name) from Customer c where c.active = true")
    List<CustomerName> activeNames();
}

record CustomerName(long id, String name) { }`,
    },
    readMore: [
      { title: 'Spring Data JPA reference', url: 'https://docs.spring.io/spring-data/jpa/reference/', note: 'repositories, query methods, projections, transactions' },
      { title: 'SQL databases in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/data/sql.html', note: 'Spring Boot reference: repository scanning and JPA setup' },
    ],
  },
  sayIt: 'Spring Data JPA generates repository implementations from interfaces. Query methods are derived from names or written with @Query, and both are validated at startup, so a typo fails the build instead of production. save() persists new entities and merges existing ones, deciding by a null id or version, which matters for assigned ids. Repository methods run in read-only transactions by default and join my service transaction. I return projections when I only need a few columns, use Slice or keyset paging instead of Page when the count is expensive, and remember that @Modifying bulk queries bypass the persistence context.',
  demoTitle: 'Follow a repository call',
  demoIntro: 'Pick a scenario and step through what the repository proxy does with your method, before and during the call.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Spring Data scenarios'),
  code: [
    {
      label: 'Projections',
      note: 'Loading full entities for a list screen costs memory, dirty-checking snapshots, and extra lazy loads.',
      bad: { title: 'Entities for a read-only list', code: `List<Customer> all = customers.findByActiveTrue();
return all.stream()
    .map(c -> new Row(c.getId(), c.getName(), c.getOrders().size()))  // lazy load per row
    .toList();` },
      good: { title: 'A record projection', code: `record CustomerRow(long id, String name, long orderCount) { }

@Query("""
    select new com.acme.CustomerRow(c.id, c.name, count(o))
    from Customer c left join c.orders o
    where c.active = true
    group by c.id, c.name""")
List<CustomerRow> activeRows();` },
    },
    {
      label: 'Service and repository',
      note: 'The repository is for data access. Rules and multi-step changes belong in a transactional service.',
      bad: { title: 'Business logic in the controller', code: `@PostMapping("/{id}/deactivate")
void deactivate(@PathVariable long id) {
    Customer c = customers.findById(id).orElseThrow();  // tx 1, read-only
    c.setActive(false);
    customers.save(c);                                  // tx 2, merge
    audit.save(new AuditEntry(id, "deactivated"));      // tx 3
}` },
      good: { title: 'One service transaction', code: `@Transactional
public void deactivate(long id) {
    Customer c = customers.findById(id).orElseThrow();
    c.setActive(false);                                 // dirty checking
    audit.save(new AuditEntry(id, "deactivated"));      // same transaction
}` },
    },
    {
      label: 'Custom fragment',
      lang: 'java',
      code: `// When a query is too dynamic for a method name or @Query
interface CustomerSearch {
    List<Customer> search(CustomerFilter f);
}

class CustomerSearchImpl implements CustomerSearch {   // "Impl" suffix is found automatically
    @PersistenceContext EntityManager em;
    public List<Customer> search(CustomerFilter f) {
        var cb = em.getCriteriaBuilder();
        // build predicates only for the filters that are set
        ...
    }
}

interface CustomerRepository extends JpaRepository<Customer, Long>, CustomerSearch { }`,
    },
  ],
  misconceptions: [
    { wrong: 'You must call save() after changing an entity you loaded.', right: 'Inside a transaction the entity is managed, and dirty checking writes the change. save() on it just returns it.' },
    { wrong: 'save() always runs an INSERT for a new object.', right: 'It calls merge when the id is already set (and there is no null @Version), which costs an extra SELECT. Implement Persistable or add @Version for assigned ids.' },
    { wrong: 'Derived delete methods run one DELETE statement.', right: 'They load the matching entities and remove them one by one, so callbacks and cascades run. Use a @Modifying @Query for bulk deletes.' },
    { wrong: 'Page is always the right return type for paging.', right: 'Page runs a count query on every call. Slice, or keyset pagination, avoids it when the total is not needed.' },
    { wrong: 'Repository methods are not transactional unless you add @Transactional.', right: 'SimpleJpaRepository is transactional: read-only for queries, read-write for save and delete. Your own @Transactional on a service widens the boundary.' },
  ],
  followUps: [
    { q: 'How do you avoid N+1 with Spring Data?', a: 'Use @EntityGraph(attributePaths = ...) on the repository method or a join fetch in @Query, or return a projection. Measure with SQL logging or Hibernate statistics.' },
    { q: 'What is the difference between findById and getReferenceById?', a: 'findById loads the entity (or returns empty). getReferenceById returns a lazy proxy without a query, useful to set a foreign key: order.setCustomer(customers.getReferenceById(id)). Touching its fields later loads it, or throws if it does not exist.' },
    { q: 'How do you write a dynamic search with optional filters?', a: 'Use Specifications (JpaSpecificationExecutor), Query by Example, Querydsl, or a custom repository fragment with the Criteria API. Avoid string-building JPQL.' },
    { q: 'How does auditing work?', a: 'Enable it with @EnableJpaAuditing, add @EntityListeners(AuditingEntityListener.class) and fields like @CreatedDate and @LastModifiedBy. An AuditorAware bean supplies the current user.' },
    { q: 'Why does saveAll not batch inserts?', a: 'Batching depends on Hibernate, not on saveAll: set hibernate.jdbc.batch_size, and use SEQUENCE ids, since IDENTITY forces immediate inserts.' },
  ],
  quiz: [
    {
      q: 'When is a derived query like findByEmial checked?',
      options: ['On the first call', 'At application startup', 'Only in tests', 'Never'],
      answer: 1,
      explain: 'Query creation happens when the repository is created, so an unknown property fails startup.',
    },
    {
      q: 'An entity has an id set in its constructor and no @Version. What does save() do?',
      options: ['persist', 'Throws an exception', 'Nothing', 'merge, with a SELECT first'],
      answer: 3,
      explain: 'A non-null id makes Spring Data treat it as existing, so it merges.',
    },
    {
      q: 'Which return type avoids the extra count query?',
      options: ['Slice<T>', 'Page<T>', 'List<T> with Pageable is not allowed', 'Stream<T>'],
      answer: 0,
      explain: 'Slice only fetches one extra row to answer hasNext().',
    },
    {
      q: 'After a @Modifying bulk update, a managed entity in the same transaction shows the old value. Why?',
      options: ['The update was rolled back', 'The update ran on a different database', 'Bulk JPQL updates bypass the persistence context', 'Dirty checking reverted it'],
      answer: 2,
      explain: 'Use clearAutomatically = true so the next read reloads it.',
    },
    {
      q: 'What transaction does a plain findById call use when no service transaction is active?',
      options: ['None', 'A read-only transaction', 'A new read-write transaction', 'The previous request\'s transaction'],
      answer: 1,
      explain: 'Query methods in SimpleJpaRepository are @Transactional(readOnly = true).',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
