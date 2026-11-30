// Data: lazy vs eager loading, N+1 queries and LazyInitializationException. The demo counts the
// SQL statements a list screen really runs, and compares the usual fixes.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LOG = { id: 'log', lane: 'side', label: 'SQL log', sub: 'count the statements, not the method calls' };

const SCENARIOS = [
  {
    id: 'lazy', label: 'Loop over a lazy association',
    intro: 'The orders page loads 50 orders with findAll(), then prints order.getCustomer().getName() for each. customer is a LAZY @ManyToOne, and every order has a different customer.',
    nodes: [
      { id: 'list', label: 'findAll()', sub: '1 SELECT orders' },
      { id: 'loop', label: 'for each order' },
      { id: 'proxy', label: 'getCustomer().getName()', sub: 'proxy not loaded' },
      { id: 'one', label: 'SELECT customer where id = ?', sub: 'once per order' },
      { id: 'total', label: '51 statements' },
      LOG,
    ],
    steps: [
      { node: 'list', text: 'One query loads 50 orders. Each customer field holds an uninitialized proxy with just the id.' },
      { node: 'loop', text: 'The code walks the list.' },
      { node: 'proxy', text: 'Reading the name forces the proxy to load.', kind: 'warn' },
      { node: 'one', text: 'Hibernate runs a SELECT for that one customer. Then the next order does the same.', kind: 'bad' },
      { node: 'total', text: '1 query for the list + N = 50 queries for the customers.', kind: 'bad' },
      { node: 'log', text: 'The code looks like one call. Only the SQL log or statement counts show the real cost.', kind: 'tx' },
    ],
    outcome: { text: '51 queries', ok: false, facts: [['Grows with', 'page size'], ['Each query', 'a network round trip']] },
    code: `List<Order> orders = orderRepo.findAll();          // 1 query
for (Order o : orders) {
    System.out.println(o.getCustomer().getName()); // +1 query per order
}`,
  },
  {
    id: 'joinfetch', label: 'Fix: join fetch',
    intro: 'Same page, but the repository method uses @Query("select o from Order o join fetch o.customer").',
    nodes: [
      { id: 'query', label: 'join fetch o.customer' },
      { id: 'sql', label: '1 SELECT with JOIN', sub: 'orders + customers' },
      { id: 'loop', label: 'for each order' },
      { id: 'init', label: 'getCustomer().getName()', sub: 'already loaded' },
      LOG,
    ],
    steps: [
      { node: 'query', text: 'join fetch tells Hibernate to load the customer in the same query.' },
      { node: 'sql', text: 'One SELECT returns orders joined with their customers.', kind: 'ok' },
      { node: 'loop', text: 'The loop runs as before.' },
      { node: 'init', text: 'Every customer is a real, initialized object. No further SQL.', kind: 'ok' },
      { node: 'log', text: 'One statement for the whole page.', kind: 'tx' },
    ],
    outcome: { text: '1 query', ok: true, facts: [['Same with', '@EntityGraph(attributePaths = "customer")'], ['Good for', 'to-one associations']] },
    code: `@Query("select o from Order o join fetch o.customer")
List<Order> findAllWithCustomer();

// or, without JPQL
@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);`,
  },
  {
    id: 'batch', label: 'Fix: batch fetching',
    intro: 'Same lazy loop, with spring.jpa.properties.hibernate.default_batch_fetch_size=50.',
    nodes: [
      { id: 'list', label: 'findAll()', sub: '1 SELECT orders' },
      { id: 'first', label: 'first getCustomer().getName()' },
      { id: 'in', label: 'SELECT customer where id in (...)', sub: 'up to 50 ids' },
      { id: 'rest', label: 'other 49 orders', sub: 'already loaded' },
      LOG,
    ],
    steps: [
      { node: 'list', text: 'The list loads as before, with 50 customer proxies.' },
      { node: 'first', text: 'The first proxy is touched.' },
      { node: 'in', text: 'Hibernate loads that customer together with up to 49 other uninitialized customers in the context, using one IN query.', kind: 'ok' },
      { node: 'rest', text: 'The rest of the loop finds them loaded.', kind: 'ok' },
      { node: 'log', text: '1 + 1 statements instead of 1 + 50, without changing a single query.', kind: 'tx' },
    ],
    outcome: { text: '2 queries', ok: true, facts: [['Per association', '@BatchSize(size = 50)'], ['Works with', 'collections and paging']] },
    code: `# application.yml
spring:
  jpa:
    properties:
      hibernate.default_batch_fetch_size: 50`,
  },
  {
    id: 'paging', label: 'Join fetch a collection with paging',
    intro: 'findAll(PageRequest.of(0, 20)) on @Query("select o from Order o join fetch o.items"). There are 100,000 orders.',
    nodes: [
      { id: 'query', label: 'join fetch o.items + page 20' },
      { id: 'rows', label: 'one row per item', sub: 'LIMIT would cut orders apart' },
      { id: 'mem', label: 'load everything', sub: 'page in memory' },
      { id: 'fix', label: 'page ids, then fetch', sub: 'or batch fetching' },
      LOG,
    ],
    steps: [
      { node: 'query', text: 'The join returns one row per item, so an order with 5 items is 5 rows.' },
      { node: 'rows', text: 'SQL LIMIT 20 would count rows, not orders, and could split an order\'s items.', kind: 'warn' },
      { node: 'mem', text: 'So Hibernate fetches all matching rows and applies the page in memory, logging HHH90003004 (firstResult/maxResults specified with collection fetch; applying in memory).', kind: 'bad' },
      { node: 'log', text: 'The query has no LIMIT. With 100,000 orders, memory and response time explode.', kind: 'tx' },
      { node: 'fix', text: 'Page over order ids first, then load those orders with their items in a second query, or rely on batch fetching.', kind: 'ok' },
    ],
    outcome: { text: 'Paging done in memory', ok: false, facts: [['Make it fail fast', 'hibernate.query.fail_on_pagination_over_collection_fetch=true'], ['Fix', 'two queries: ids, then join fetch where id in :ids']] },
    code: `@Query("select o.id from Order o where o.status = :s")
Page<Long> pageIds(Status s, Pageable p);

@Query("select distinct o from Order o join fetch o.items where o.id in :ids")
List<Order> findWithItems(List<Long> ids);`,
  },
  {
    id: 'bags', label: 'Fetch two collections',
    intro: 'Order has List<Item> items and List<Payment> payments. A query join fetches both.',
    nodes: [
      { id: 'query', label: 'join fetch items, join fetch payments' },
      { id: 'product', label: 'items × payments rows', sub: 'cartesian product' },
      { id: 'err', label: 'MultipleBagFetchException' },
      { id: 'fix', label: 'one join fetch per query', sub: 'or Set, or batch fetching' },
      LOG,
    ],
    steps: [
      { node: 'query', text: 'Two to-many joins in one query.' },
      { node: 'product', text: 'Each order row is repeated for every item × payment combination. 10 items and 10 payments become 100 rows.', kind: 'warn' },
      { node: 'err', text: 'A List without an order column is a "bag", and Hibernate cannot rebuild two bags from such rows: cannot simultaneously fetch multiple bags.', kind: 'bad' },
      { node: 'log', text: 'Switching to Set removes the exception but keeps the huge cartesian result.', kind: 'tx' },
      { node: 'fix', text: 'Fetch one collection per query (both run in the same persistence context), or use batch fetching for the second.', kind: 'ok' },
    ],
    outcome: { text: 'MultipleBagFetchException', ok: false, facts: [['Hiding it with Set', 'still N × M rows'], ['Fix', 'separate queries, or batch fetching']] },
    code: `@Query("select distinct o from Order o join fetch o.items where o.id in :ids")
List<Order> withItems(List<Long> ids);

@Query("select distinct o from Order o join fetch o.payments where o.id in :ids")
List<Order> withPayments(List<Long> ids);   // same entities, payments filled in`,
  },
  {
    id: 'dto', label: 'Fix: DTO projection',
    intro: 'The page only shows order id, total and customer name. The query selects a record directly.',
    nodes: [
      { id: 'query', label: 'select new OrderRow(...)' },
      { id: 'sql', label: '1 SELECT, 3 columns', sub: 'join done in SQL' },
      { id: 'rows', label: 'List<OrderRow>', sub: 'plain records' },
      { id: 'json', label: 'serialize', sub: 'no lazy surprises' },
      LOG,
    ],
    steps: [
      { node: 'query', text: 'The JPQL constructor expression asks for exactly the fields the page needs.' },
      { node: 'sql', text: 'One SELECT with a join, reading three columns.', kind: 'ok' },
      { node: 'rows', text: 'The results are records, not entities: nothing is managed, snapshotted or lazily loaded.', kind: 'ok' },
      { node: 'json', text: 'Serializing them can never trigger a query.', kind: 'ok' },
      { node: 'log', text: 'For read-only screens this is usually the fastest and safest choice.', kind: 'tx' },
    ],
    outcome: { text: '1 query, 3 columns', ok: true, facts: [['Best for', 'lists, reports, API responses'], ['Not for', 'changing data (no dirty checking)']] },
    code: `record OrderRow(long id, long totalCents, String customerName) { }

@Query("""
    select new com.acme.OrderRow(o.id, o.totalCents, c.name)
    from Order o join o.customer c
    where o.status = :status""")
List<OrderRow> rows(Status status);`,
  },
];

export const lesson = {
  prefix: 'np',
  description: 'The N+1 query problem in JPA explained: lazy and eager loading, LazyInitializationException, join fetch, entity graphs, batch fetching, DTO projections, paging with collection fetches, and MultipleBagFetchException.',
  versions: ['Spring Boot 4.x', 'Hibernate 7', 'Spring Data JPA 4.x'],
  basics: {
    what: [
      'The N+1 problem is when code runs one query to load a list and then one more query per element to load an association. Fifty orders become 51 queries. It hides behind ordinary getter calls and gets worse as data grows.',
      'It comes from lazy loading working as designed, in the wrong place. EAGER loading does not cure it: it moves the extra queries to every place the entity is loaded.',
    ],
    how: [
      'A LAZY association is a placeholder (a proxy or an uninitialized collection). It loads with its own SELECT the first time you touch it, if the persistence context is still open.',
      'If the context is closed, touching it throws LazyInitializationException. If it is open, each touch costs a query, which in a loop becomes N+1.',
      'Fix it by deciding per use case what to load: join fetch or an @EntityGraph to load an association in the same query, batch fetching to load many proxies with one IN query, or a DTO projection that selects only the needed columns.',
      'Find it by looking at the SQL, not the code: SQL logging, Hibernate statistics, or a test that asserts the number of statements.',
    ],
    terms: [
      ['N+1', '1 query for a list plus N queries for an association of each element.'],
      ['Lazy loading', 'Loading an association only when it is first accessed.'],
      ['join fetch', 'A JPQL join that also initializes the association in the result.'],
      ['@EntityGraph', 'Declares which associations a repository method should fetch, without writing JPQL.'],
      ['Batch fetching', 'Loading up to N uninitialized proxies or collections with one IN query (default_batch_fetch_size or @BatchSize).'],
      ['DTO projection', 'Selecting plain records instead of entities, with exactly the columns needed.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// N+1: 1 query + 1 per order
orderRepo.findAll().forEach(o -> print(o.getCustomer().getName()));

// 1 query
@EntityGraph(attributePaths = "customer")
List<Order> findAll();

// or a projection
@Query("select new com.acme.OrderRow(o.id, c.name) from Order o join o.customer c")
List<OrderRow> rows();`,
    },
    readMore: [
      { title: 'Hibernate ORM 7.0 User Guide', url: 'https://docs.hibernate.org/orm/7.0/userguide/html_single/', note: 'see the Fetching chapter: join fetch, batch fetching, entity graphs' },
      { title: 'Spring Data JPA reference', url: 'https://docs.spring.io/spring-data/jpa/reference/', note: 'entity graphs and projections on repository methods' },
      { title: 'Jakarta Persistence 3.2', url: 'https://jakarta.ee/specifications/persistence/3.2/', note: 'fetch types and entity graphs in the specification' },
    ],
  },
  sayIt: 'N+1 means one query for a list and one more per row for a lazy association, usually from a loop or from JSON serialization. I keep associations LAZY and fetch per use case: join fetch or an entity graph for to-one associations, batch fetching for collections and paging, and DTO projections for read-only screens. I never join fetch a collection together with paging, because Hibernate then pages in memory, and I never fetch two bags at once. I catch regressions by asserting statement counts in tests rather than trusting the code to look efficient.',
  demoTitle: 'Count the queries',
  demoIntro: 'Pick a scenario and step through how many SQL statements a list screen really runs.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'N+1 scenarios'),
  code: [
    {
      label: 'Serialization',
      note: 'Returning entities from a controller lets Jackson walk lazy associations, one query at a time.',
      bad: { title: 'Return entities', code: `@GetMapping("/orders")
List<Order> orders() {
    return orderRepo.findAll();   // Jackson touches customer and items per order
}` },
      good: { title: 'Return a projection', code: `@GetMapping("/orders")
List<OrderRow> orders() {
    return orderRepo.rows(Status.OPEN);   // one query, plain records
}` },
    },
    {
      label: 'Fixing LazyInitializationException',
      note: 'EAGER and open-in-view make the exception go away by adding queries everywhere.',
      bad: { title: 'Make it EAGER', code: `@OneToMany(mappedBy = "order", fetch = FetchType.EAGER)
private List<Item> items;
// every Order query now loads items too, often one query per order` },
      good: { title: 'Fetch for this use case', code: `@EntityGraph(attributePaths = "items")
Optional<Order> findWithItemsById(long id);

@Transactional(readOnly = true)
public OrderDetails details(long id) {
    return toDetails(orders.findWithItemsById(id).orElseThrow());
}` },
    },
    {
      label: 'Guard against regressions',
      lang: 'java',
      code: `@DataJpaTest
class OrderQueriesTest {
    @Autowired EntityManagerFactory emf;
    @Autowired OrderRepository orders;

    @Test
    void listPageRunsOneQuery() {
        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();

        orders.rows(Status.OPEN);

        assertThat(stats.getPrepareStatementCount()).isEqualTo(1);
    }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'FetchType.EAGER fixes N+1.', right: 'EAGER loads the association every time the entity is loaded, and for queries it usually does so with extra SELECTs per row. It turns a local problem into a global one.' },
    { wrong: 'N+1 only happens in loops I wrote.', right: 'Serializers, toString, equals and mapping libraries also walk associations. Returning entities from a controller is a common hidden loop.' },
    { wrong: 'join fetch works fine with paging.', right: 'With a collection fetch, Hibernate cannot apply LIMIT in SQL and pages in memory after loading every row. Page over ids, then fetch.' },
    { wrong: 'Changing List to Set fixes MultipleBagFetchException properly.', right: 'It removes the exception but keeps the cartesian product: N × M rows per parent. Fetch collections in separate queries instead.' },
    { wrong: 'Open-in-view solves lazy loading.', right: 'It only keeps the session open longer, so lazy loads happen during rendering, outside your transaction, still one query at a time.' },
  ],
  followUps: [
    { q: 'How do you detect N+1 in a running system?', a: 'Look for many similar queries per request in the SQL log or APM traces, enable Hibernate statistics, and add tests that assert the statement count for important endpoints.' },
    { q: 'join fetch, entity graph or batch fetching: how do you choose?', a: 'join fetch or an entity graph for to-one associations and single-entity detail views. Batch fetching as a global safety net, and for collections and paged lists. DTO projections for read-only lists.' },
    { q: 'Why does join fetch sometimes return duplicate parents?', a: 'A to-many join returns one row per child. Hibernate 6 and later de-duplicate entity results automatically, but SQL row counts, and therefore paging, are still per child.' },
    { q: 'Is the second-level cache a fix for N+1?', a: 'It can make the extra lookups cheap for rarely changing reference data, but it does not remove the extra calls and adds invalidation problems. Fix the fetch plan first.' },
    { q: 'What is the difference between a fetch graph and a load graph?', a: 'With a fetch graph, attributes in the graph are loaded eagerly and all others are treated as lazy. With a load graph, attributes in the graph are eager and others keep their mapped fetch type.' },
  ],
  review: [
    {
      title: 'Orders page takes 4 seconds',
      brief: 'The admin orders page lists 200 orders. It was fast in testing and got slower every month in production.',
      evidence: [
        { label: 'SQL log (excerpt)', lang: 'log', code: `select o.id, o.total_cents, o.customer_id from orders o order by o.created_at desc limit 200
select c.id, c.name from customer c where c.id=?
select c.id, c.name from customer c where c.id=?
select c.id, c.name from customer c where c.id=?
... (197 more)` },
        { label: 'OrderController.java', code: `@GetMapping("/admin/orders")
List<OrderView> list() {
  return orders.findTop200ByOrderByCreatedAtDesc().stream()
      .map(o -> new OrderView(o.getId(), o.getTotalCents(), o.getCustomer().getName()))
      .toList();
}` },
      ],
      diagnosis: {
        prompt: 'What is happening?',
        options: [
          { text: 'N+1: customer is a lazy @ManyToOne, and getCustomer().getName() loads each customer with its own query.', points: 50, why: 'Right. 1 query for orders plus 200 for customers, and it grew as more distinct customers placed orders.' },
          { text: 'The orders table is missing an index on created_at.', points: 15, why: 'Worth checking, but the log shows the main cost is the 200 extra customer queries.' },
          { text: 'The connection pool is too small.', points: 10, why: 'All queries run on one connection in sequence. More connections would not help.' },
          { text: 'Hibernate is not caching customers.', points: 5, why: 'A cache would hide it, but the fetch plan is the real problem.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'A projection query that joins customer and selects id, total and customer name into OrderView.', points: 50, why: 'Best. One query, three columns, no entities to manage.' },
          { text: '@EntityGraph(attributePaths = "customer") on the repository method.', points: 40, why: 'Good: one query with a join. Still loads full entities.' },
          { text: 'Set hibernate.default_batch_fetch_size=50.', points: 30, why: 'Reduces 200 queries to about 4. A good safety net, not the most direct fix.' },
          { text: 'Make customer EAGER.', points: 0, why: 'Every query that loads orders now loads customers, often still one by one.' },
        ],
      },
      explain: 'The loop looked innocent. The SQL log tells the real story, and a projection fixes this screen without changing the mapping for everyone else.',
    },
    {
      title: 'Memory spike after a "performance fix"',
      brief: 'To stop N+1 on items, a developer added join fetch o.items to the paged order search. Now the service sometimes runs out of memory.',
      evidence: [
        { label: 'OrderRepository.java', code: `@Query(value = "select o from Order o join fetch o.items where o.status = :s",
       countQuery = "select count(o) from Order o where o.status = :s")
Page<Order> search(Status s, Pageable page);` },
        { label: 'Application log', lang: 'log', code: `WARN  HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory` },
        { label: 'SQL log', lang: 'log', code: `select o.*, i.* from orders o join item i on i.order_id=o.id where o.status=?
-- no LIMIT / OFFSET` },
      ],
      diagnosis: {
        prompt: 'Why does memory spike?',
        options: [
          { text: 'With a collection join fetch, Hibernate cannot page in SQL, so it loads every matching order and item and applies the page in memory.', points: 50, why: 'Right. The warning and the missing LIMIT both say so.' },
          { text: 'The count query is too slow.', points: 10, why: 'It may be slow, but it does not load entities into memory.' },
          { text: 'Item has too many columns.', points: 5, why: 'Wider rows hurt a little. Loading all rows is the real problem.' },
          { text: 'Page objects are cached by Spring.', points: 0, why: 'Spring does not cache query results here.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Page over order ids first, then load those orders with their items in a second query (where id in :ids).', points: 50, why: 'Best. Real SQL paging, and items still in one query.' },
          { text: 'Remove the join fetch and set hibernate.default_batch_fetch_size.', points: 40, why: 'Simple and safe: SQL paging works, and items load in a few IN queries.' },
          { text: 'Set hibernate.query.fail_on_pagination_over_collection_fetch=true.', points: 25, why: 'A good guard rail for the future, but on its own it makes this endpoint fail.' },
          { text: 'Increase the heap.', points: 0, why: 'The query still loads every matching row, so it only delays the crash.' },
        ],
      },
      explain: 'join fetch is great for to-one associations and single entities. With collections and paging, split ids and data, or use batch fetching.',
    },
    {
      title: 'Everything got slower after an EAGER change',
      brief: 'A LazyInitializationException appeared on the order details page. Someone changed Order.items and Item.product to EAGER. The error is gone, but several unrelated endpoints are now slow.',
      evidence: [
        { label: 'Diff', code: `-  @OneToMany(mappedBy = "order")
+  @OneToMany(mappedBy = "order", fetch = FetchType.EAGER)
   private List<Item> items;
...
-  @ManyToOne(fetch = FetchType.LAZY)
+  @ManyToOne(fetch = FetchType.EAGER)
   private Product product;` },
        { label: 'Metrics', lang: 'text', code: `GET /orders/count-by-status   p95  40 ms -> 900 ms
GET /customers/{id}/orders    p95  60 ms -> 1.4 s
SQL statements per request:   3 -> 140` },
      ],
      diagnosis: {
        prompt: 'Why did unrelated endpoints slow down?',
        options: [
          { text: 'EAGER applies to every load of Order and Item, so every endpoint that touches orders now loads items and products too, often one query per row.', points: 50, why: 'Right. A fix for one page changed the fetch plan of the whole application.' },
          { text: 'The database got slower at the same time.', points: 5, why: 'The statement count per request jumped from 3 to 140. That is the application.' },
          { text: 'EAGER disables the first-level cache.', points: 0, why: 'It does not.' },
          { text: 'The new data volume caused it.', points: 15, why: 'Volume makes it worse, but the jump lines up with the change.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Revert to LAZY, and load items and products for the details page with an @EntityGraph inside a @Transactional service method.', points: 50, why: 'Best. The details page gets exactly what it needs and nothing else changes.' },
          { text: 'Revert to LAZY and enable open-in-view.', points: 15, why: 'The exception disappears, but the details page still lazily loads per row during rendering.' },
          { text: 'Keep EAGER and add batch fetching.', points: 25, why: 'Fewer queries, but every endpoint still loads data it does not use.' },
          { text: 'Keep EAGER and add a cache.', points: 5, why: 'Hides the symptom and adds invalidation problems.' },
        ],
      },
      explain: 'Fetch type is global; fetch plans should be per use case. Keep mappings LAZY and fetch what each screen needs.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
