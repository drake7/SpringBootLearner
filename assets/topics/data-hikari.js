// Data: connection pooling with HikariCP. The demo follows connections in and out of the pool and
// shows how pools run dry: slow work inside transactions, leaks, oversized pools, stale connections
// and pool-locking.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const POOL = { id: 'pool', lane: 'side', label: 'HikariPool', sub: '10 connections by default, fixed size' };

const SCENARIOS = [
  {
    id: 'borrow', label: 'Borrow and return',
    intro: 'A request runs a @Transactional service method that executes two quick queries. The pool has 10 idle connections.',
    nodes: [
      { id: 'tx', label: 'transaction begins', sub: 'getConnection()' },
      { id: 'borrow', label: 'borrow', sub: 'idle → in use (9 idle)' },
      { id: 'sql', label: '2 queries', sub: 'about 3 ms' },
      { id: 'ret', label: 'commit + close()', sub: 'back to idle' },
      POOL,
    ],
    steps: [
      { node: 'tx', text: 'The transaction manager asks the DataSource for a connection when the transaction starts.' },
      { node: 'borrow', text: 'Hikari hands out an idle connection. Opening a new TCP connection and logging in would take far longer.', kind: 'ok' },
      { node: 'sql', text: 'Both queries run on that same connection.' },
      { node: 'ret', text: 'At commit, the connection is closed from the app\'s point of view, which returns it to the pool.', kind: 'ok' },
      { node: 'pool', text: 'The connection is held only for the length of the transaction. Short transactions mean a small pool goes a long way.', kind: 'tx' },
    ],
    outcome: { text: 'Held for 5 ms, then returned', ok: true, facts: [['maximumPoolSize', '10 (default)'], ['minimumIdle', 'same as max: a fixed-size pool']] },
    code: `spring:
  datasource:
    url: jdbc:postgresql://db/orders
    hikari:
      maximum-pool-size: 10
      connection-timeout: 30000   # ms to wait for a free connection`,
  },
  {
    id: 'slowtx', label: 'HTTP call inside a transaction',
    intro: 'A @Transactional checkout method saves the order and then calls a payment API, which is slow today (20 s). 10 checkouts arrive at once, then an 11th request.',
    nodes: [
      { id: 'save', label: 'save order', sub: 'connection borrowed' },
      { id: 'http', label: 'payment API call', sub: '20 s, connection still held' },
      { id: 'all', label: '10 checkouts', sub: '10 of 10 in use' },
      { id: 'wait', label: '11th request', sub: 'waits for a connection' },
      { id: 'fail', label: 'timeout after 30 s' },
      POOL,
    ],
    steps: [
      { node: 'save', text: 'The transaction starts and borrows a connection to save the order.' },
      { node: 'http', text: 'The payment call runs inside the transaction, so the connection stays borrowed while nothing is sent to the database.', kind: 'warn' },
      { node: 'all', text: 'Ten slow checkouts hold all ten connections.', kind: 'bad' },
      { node: 'wait', text: 'Any other request, even a simple product page, now waits for a free connection.' },
      { node: 'fail', text: 'After connectionTimeout it fails: Connection is not available, request timed out after 30000ms.', kind: 'bad' },
      { node: 'pool', text: 'The database is idle. The pool is empty because connections are held, not used.', kind: 'tx' },
    ],
    outcome: { text: 'Request timed out after 30000ms', ok: false, facts: [['Fix', 'call slow services outside the transaction'], ['Also', 'timeouts on every HTTP client']] },
    code: `// Holds a connection for the whole payment call
@Transactional
public void checkout(Cart c) {
    orders.save(Order.from(c));
    payments.charge(c);          // 20 s HTTP call
}

// Short transactions around the remote call
public void checkout(Cart c) {
    long id = orderTx.createPending(c);   // @Transactional, ms
    var result = payments.charge(c);       // no connection held
    orderTx.markPaid(id, result);          // @Transactional, ms
}`,
  },
  {
    id: 'leak', label: 'Leak detection',
    intro: 'A rarely used admin export gets a connection from the DataSource by hand and forgets to close it on one path. leakDetectionThreshold is set to 20000 ms.',
    nodes: [
      { id: 'get', label: 'dataSource.getConnection()', sub: 'by hand' },
      { id: 'forget', label: 'early return', sub: 'close() never called' },
      { id: 'timer', label: '20 s later', sub: 'still borrowed' },
      { id: 'warn', label: 'WARN: leak detection triggered', sub: 'with the borrower\'s stack trace' },
      POOL,
    ],
    steps: [
      { node: 'get', text: 'The connection is borrowed outside any Spring-managed transaction.' },
      { node: 'forget', text: 'An early return skips close(). The connection never comes back.', kind: 'bad' },
      { node: 'pool', text: 'Hikari records where each connection was borrowed and starts a timer.', kind: 'tx' },
      { node: 'timer', text: 'The connection has been out longer than the threshold.', kind: 'warn' },
      { node: 'warn', text: 'Hikari logs a possible leak with the stack trace of the code that borrowed it, pointing straight at the bug.', kind: 'ok' },
    ],
    outcome: { text: 'Leak warning with stack trace', ok: true, facts: [['Default', '0 = off'], ['Minimum', '2000 ms'], ['Real fix', 'try-with-resources or JdbcTemplate']] },
    code: `spring.datasource.hikari.leak-detection-threshold=20000

// WARN ... Connection leak detection triggered for org.postgresql...
//   on thread http-nio-8080-exec-7, stack trace follows
//   at com.acme.admin.ExportService.export(ExportService.java:42)`,
  },
  {
    id: 'oversize', label: 'Bigger pool, more pods',
    intro: 'To "fix" timeouts, the pool was raised to 50. The service then autoscaled to 12 pods. PostgreSQL allows 100 connections (max_connections default).',
    nodes: [
      { id: 'pods', label: '12 pods × 50', sub: '600 connections wanted' },
      { id: 'db', label: 'PostgreSQL', sub: 'max_connections = 100' },
      { id: 'refuse', label: 'too many clients', sub: 'new pods cannot connect' },
      { id: 'fix', label: 'small pools + budget', sub: 'pods × pool ≤ DB limit' },
      POOL,
    ],
    steps: [
      { node: 'pods', text: 'Each pod has its own pool. Fixed-size pools open all their connections at startup.' },
      { node: 'db', text: 'The database allows 100 connections in total, shared by every client.', kind: 'warn' },
      { node: 'refuse', text: 'Once the limit is reached, new connections are refused: FATAL: sorry, too many clients already.', kind: 'bad' },
      { node: 'pool', text: 'More connections than CPU cores cannot run queries faster anyway. They queue inside the database instead of in the pool.', kind: 'tx' },
      { node: 'fix', text: 'Keep pools small, budget pods × pool size against the database limit, and use a proxy such as PgBouncer when there are many instances.', kind: 'ok' },
    ],
    outcome: { text: 'Database refuses new connections', ok: false, facts: [['Starting point', '(cores × 2) + effective spindles'], ['Remember', 'every pod has its own pool']] },
    code: `# Budget: 12 pods × 8 = 96 connections, under max_connections = 100
spring.datasource.hikari.maximum-pool-size=8`,
  },
  {
    id: 'lifetime', label: 'Idle connections cut by the network',
    intro: 'A load balancer between app and database drops idle TCP connections after 10 minutes. Hikari keeps connections up to maxLifetime (30 min by default).',
    nodes: [
      { id: 'idle', label: 'connection idle 12 min' },
      { id: 'lb', label: 'load balancer', sub: 'dropped the TCP session' },
      { id: 'check', label: 'borrow: validate', sub: 'fails, retry another' },
      { id: 'fix', label: 'maxLifetime < limit', sub: 'and keepaliveTime' },
      POOL,
    ],
    steps: [
      { node: 'idle', text: 'Overnight, some connections sit unused for longer than 10 minutes.' },
      { node: 'lb', text: 'The load balancer silently forgets them. Neither side is told.', kind: 'warn' },
      { node: 'check', text: 'When one is borrowed, Hikari\'s validation finds it dead, logs a warning suggesting a shorter maxLifetime, and tries another. The first requests in the morning are slow.', kind: 'bad' },
      { node: 'pool', text: 'maxLifetime should be several seconds shorter than any database or network time limit.', kind: 'tx' },
      { node: 'fix', text: 'Set maxLifetime below the limit, and keepaliveTime (2 min by default) to keep idle connections active.', kind: 'ok' },
    ],
    outcome: { text: 'Stale connections, slow first requests', ok: false, facts: [['maxLifetime default', '30 min'], ['keepaliveTime default', '2 min']] },
    code: `spring:
  datasource:
    hikari:
      max-lifetime: 540000      # 9 min, below the 10 min idle cut-off
      keepalive-time: 120000    # 2 min`,
  },
  {
    id: 'poollock', label: 'Two connections per thread',
    intro: 'Each order request runs in a transaction and calls an audit method with Propagation.REQUIRES_NEW, which needs a second connection. 10 requests arrive together; the pool has 10.',
    nodes: [
      { id: 'outer', label: '10 outer transactions', sub: '10 of 10 in use' },
      { id: 'inner', label: 'REQUIRES_NEW audit', sub: 'needs an 11th' },
      { id: 'stuck', label: 'all 10 threads wait', sub: 'nobody can finish' },
      { id: 'fail', label: 'timeouts after 30 s' },
      POOL,
    ],
    steps: [
      { node: 'outer', text: 'Each request borrows one connection for its outer transaction.', kind: 'ok' },
      { node: 'inner', text: 'Each then asks for a second connection for the audit transaction. None are free.', kind: 'warn' },
      { node: 'stuck', text: 'Every thread holds one connection and waits for another. None can finish, so none return a connection.', kind: 'bad' },
      { node: 'fail', text: 'All ten fail with a connection timeout. This is pool-locking.', kind: 'bad' },
      { node: 'pool', text: 'If each thread may need C connections, the pool needs at least threads × (C − 1) + 1. Better: avoid nested connections.', kind: 'tx' },
    ],
    outcome: { text: 'Every thread waits for a second connection', ok: false, facts: [['Minimum pool', 'threads × (C − 1) + 1'], ['Better', 'audit in the same transaction, or after commit']] },
    code: `@Transactional
public void placeOrder(...) {
    orders.save(order);
    audit.record(order);       // @Transactional(propagation = REQUIRES_NEW)
}                              // a second connection per request`,
  },
];

export const lesson = {
  prefix: 'hk',
  description: 'Database connection pooling with HikariCP explained: borrowing and returning, pool size and the sizing formula, connectionTimeout, leak detection, maxLifetime and keepalive, pool-locking, and why long transactions drain the pool.',
  versions: ['Spring Boot 4.x', 'HikariCP', 'PostgreSQL / MySQL'],
  basics: {
    what: [
      'A connection pool keeps a set of open database connections and lends them to threads that need one. Opening a connection (TCP, TLS, login) takes milliseconds to tens of milliseconds; borrowing one from a pool takes microseconds.',
      'HikariCP is the pool Spring Boot uses by default. When it runs out of connections, every request that needs the database waits, so the pool is often the first place an outage shows up.',
    ],
    how: [
      'The pool opens up to maximumPoolSize connections (10 by default). By default minimumIdle equals the maximum, so it is a fixed-size pool, which the HikariCP authors recommend.',
      'A thread borrows a connection with getConnection() and returns it with close(). In Spring, the transaction manager does both at the start and end of each transaction.',
      'If no connection is free, the thread waits up to connectionTimeout (30 seconds by default) and then gets an SQLException.',
      'Connections are retired after maxLifetime (30 minutes by default) and kept active with keepaliveTime (2 minutes), so that firewalls and databases do not cut them unexpectedly.',
      'A small pool is usually faster than a big one. The database can only work on about as many queries as it has cores; extra connections only queue inside it.',
    ],
    terms: [
      ['maximumPoolSize', 'The most connections the pool will open. Default 10.'],
      ['connectionTimeout', 'How long getConnection() waits for a free connection before failing. Default 30 s.'],
      ['maxLifetime', 'The longest a connection is kept. Default 30 min; set it below any database or network limit.'],
      ['leakDetectionThreshold', 'Logs a warning with a stack trace when a connection is out longer than this. Default 0 (off).'],
      ['Pool-locking', 'Threads that each hold one connection and wait for another, so none can finish.'],
      ['Pool sizing formula', 'A starting point: connections ≈ (core_count × 2) + effective_spindle_count, then measure.'],
    ],
    example: {
      title: 'Smallest example',
      code: `spring:
  datasource:
    url: jdbc:postgresql://db/orders
    username: orders
    hikari:
      pool-name: orders-pool
      maximum-pool-size: 10
      connection-timeout: 3000          # fail fast instead of piling up for 30 s
      max-lifetime: 1500000             # 25 min, below the infrastructure limit
      leak-detection-threshold: 20000   # useful in staging
# with Actuator, pool metrics appear as hikaricp.connections.*`,
    },
    readMore: [
      { title: 'HikariCP', url: 'https://github.com/brettwooldridge/HikariCP', note: 'README: every setting with its default' },
      { title: 'About Pool Sizing', url: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing', note: 'HikariCP wiki: why smaller pools are faster, pool-locking' },
      { title: 'SQL databases in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/data/sql.html', note: 'Spring Boot reference: connection pool configuration' },
    ],
  },
  sayIt: 'Spring Boot uses HikariCP, a fixed-size pool of 10 connections by default. A transaction borrows a connection at its start and returns it at commit, so the pool size limits how many transactions run at once, and anything slow inside a transaction, like an HTTP call, holds a connection while doing nothing. When the pool is empty, requests wait up to connectionTimeout and then fail. I keep pools small, budget pods times pool size against the database limit, set maxLifetime below network timeouts, watch the active and pending metrics, and use leak detection to find code that never returns connections.',
  demoTitle: 'Follow the connections',
  demoIntro: 'Pick a scenario and step through connections leaving and returning to the pool, or not returning.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Connection pool scenarios'),
  code: [
    {
      label: 'Timeouts',
      note: 'A 30-second wait for a connection usually means the service is already down; failing fast keeps threads free.',
      bad: { title: 'Defaults everywhere', code: `# connection-timeout 30 s, no HTTP client timeouts
# During a partner outage: requests pile up, threads and connections are
# all waiting, and the service stops answering health checks` },
      good: { title: 'Bounded waits', code: `spring.datasource.hikari.connection-timeout=2000

@Bean
RestClient payments(RestClient.Builder b) {
    var rf = new SimpleClientHttpRequestFactory();
    rf.setConnectTimeout(Duration.ofSeconds(1));
    rf.setReadTimeout(Duration.ofSeconds(3));
    return b.requestFactory(rf).baseUrl("https://pay.example").build();
}` },
    },
    {
      label: 'Watch the pool',
      note: 'Pending threads are the early warning, long before timeouts.',
      bad: { title: 'Only logs', code: `// You learn about pool problems from
// "Connection is not available, request timed out after 30000ms"
// in the error log, after users have seen 500s` },
      good: { title: 'Metrics and alerts', code: `# Micrometer metrics exposed through Actuator / Prometheus
hikaricp_connections_active{pool="orders-pool"}
hikaricp_connections_pending{pool="orders-pool"}     # alert when > 0 for a while
hikaricp_connections_acquire_seconds{pool="orders-pool"}
hikaricp_connections_usage_seconds{pool="orders-pool"}  # how long connections are held` },
    },
    {
      label: 'Sizing',
      lang: 'text',
      code: `Start:     pool ≈ (CPU cores of the DB × 2) + effective spindles
           e.g. 8 cores, SSD  ->  about 16-20 connections for the whole database

Budget:    sum over all services and pods of maximumPoolSize
           must stay below the database's max_connections (minus admin headroom)

Nested:    if a thread can hold C connections at once,
           pool ≥ threads × (C − 1) + 1  to avoid pool-locking

Then:      load test, watch pending and acquire time, adjust`,
    },
  ],
  misconceptions: [
    { wrong: 'More connections means more throughput.', right: 'The database can only execute about as many queries as it has cores. Beyond that, extra connections add context switching and lock contention. Small pools with a queue in front are usually faster.' },
    { wrong: 'Connection timeouts mean the database is slow.', right: 'Often the database is idle and connections are held by code that is doing something else: a remote call, a big loop, or a leak inside a transaction.' },
    { wrong: 'minimumIdle should be low to save resources.', right: 'HikariCP recommends leaving it unset so the pool is fixed-size. A variable pool adds connection churn exactly when load spikes.' },
    { wrong: 'Each pod can size its pool independently.', right: 'All pods share the database\'s connection limit. Pods × pool size is the number that matters.' },
    { wrong: 'close() on a pooled connection is optional.', right: 'close() is how the connection goes back. Without it the connection leaks, and after a few leaks the pool is empty.' },
  ],
  followUps: [
    { q: 'How do you size a pool for a service?', a: 'Start from the database: about cores × 2 connections in total, divided between all services and pods. Then load test and watch active, pending and acquire time. Raise the size only when the database has spare capacity.' },
    { q: 'What does open-in-view have to do with the pool?', a: 'With open-in-view, the persistence context, and with it a connection once one has been used, stays attached until the response is written. Slow rendering or slow clients then hold connections. Turning it off returns connections at the end of the transaction.' },
    { q: 'Do virtual threads change pool sizing?', a: 'No. Virtual threads make waiting cheap, but the database still has the same capacity. Thousands of virtual threads will simply wait on the same small pool, so the pool or a semaphore is what protects the database.' },
    { q: 'When would you use PgBouncer or a similar proxy?', a: 'When many instances each need a few connections and the total would exceed what the database can handle. The proxy multiplexes many client connections onto fewer server connections, usually in transaction mode.' },
    { q: 'What happens to borrowed connections on graceful shutdown?', a: 'Spring waits for in-flight requests (with server.shutdown=graceful), their transactions finish and return connections, and then the pool is closed, which closes all physical connections.' },
  ],
  review: [
    {
      title: 'Whole service down during a partner outage',
      brief: 'The payment provider was slow for 15 minutes. During that time the entire order service returned 500s, including endpoints that never call the payment provider.',
      evidence: [
        { label: 'Error log', lang: 'log', code: `ERROR o.h.engine.jdbc.spi.SqlExceptionHelper :
HikariPool-1 - Connection is not available, request timed out after 30000ms
(total=10, active=10, idle=0, waiting=187)` },
        { label: 'CheckoutService.java', code: `@Transactional
public Receipt checkout(Cart cart) {
  Order o = orders.save(Order.from(cart));
  PaymentResult r = paymentClient.charge(cart.total());  // no read timeout set
  o.markPaid(r.id());
  return Receipt.of(o);
}` },
        { label: 'Database metrics', lang: 'text', code: `CPU 4%   active queries 0-1   locks waiting 0` },
      ],
      diagnosis: {
        prompt: 'Why did unrelated endpoints fail?',
        options: [
          { text: 'Checkout holds a connection for the whole payment call. With the provider slow, all 10 connections were held idle, and every other request waited for one and timed out.', points: 50, why: 'Right. active=10 while the database was idle shows connections held, not used.' },
          { text: 'The database was overloaded.', points: 5, why: 'Database CPU was 4% with no active queries.' },
          { text: 'The pool size of 10 is simply too small for the traffic.', points: 20, why: 'A bigger pool would only delay it: the payment calls would hold those connections too.' },
          { text: 'The connection timeout of 30 s is too short.', points: 0, why: 'A longer wait makes the pile-up worse.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Split the transaction: save the pending order, call the provider outside any transaction with connect and read timeouts, then mark it paid in a second short transaction.', points: 50, why: 'Best. Connections are only held for database work, and the remote call is bounded.' },
          { text: 'Add a read timeout to the payment client only.', points: 30, why: 'Limits the damage, but each checkout still holds a connection for up to that timeout.' },
          { text: 'Raise maximumPoolSize to 50.', points: 10, why: 'Takes longer to drain, and adds load to the database for every pod.' },
          { text: 'Add a circuit breaker and nothing else.', points: 25, why: 'Helps once the breaker opens, but calls still hold connections until then.' },
        ],
      },
      explain: 'A transaction should contain database work only. Remote calls inside it turn a partner\'s slowness into your outage.',
    },
    {
      title: 'New pods cannot start after scaling out',
      brief: 'For a sale, the order service was scaled from 4 to 20 pods. New pods crash on startup; the old ones keep working.',
      evidence: [
        { label: 'New pod log', lang: 'log', code: `HikariPool-1 - Exception during pool initialization.
org.postgresql.util.PSQLException: FATAL: sorry, too many clients already` },
        { label: 'Configuration', lang: 'yaml', code: `spring.datasource.hikari.maximum-pool-size: 20
# other services using the same database: 3 × 2 pods × 10
# PostgreSQL max_connections: 200` },
      ],
      diagnosis: {
        prompt: 'What is the cause?',
        options: [
          { text: '20 pods × 20 connections = 400, plus 60 from other services, far above max_connections = 200. Fixed-size pools try to open all their connections at startup.', points: 50, why: 'Right. The connection budget was never recalculated for 20 pods.' },
          { text: 'The database is down.', points: 0, why: 'Old pods keep working, and the error is a connection limit.' },
          { text: 'A connection leak in the new release.', points: 10, why: 'A leak would empty one pod\'s pool, not stop new pods from connecting.' },
          { text: 'The pods start too fast.', points: 15, why: 'Startup order does not change the total number of connections wanted.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Lower the pool to about 6 per pod so the total fits with headroom, and add PgBouncer if the service needs to scale further.', points: 50, why: 'Best. Small pools per pod are enough when transactions are short, and the total stays under the limit.' },
          { text: 'Raise max_connections to 1,000.', points: 15, why: 'Each PostgreSQL connection is a process with its own memory; the database gets slower, not faster.' },
          { text: 'Set minimumIdle to 1 so pods open fewer connections at startup.', points: 20, why: 'Startup works, but under load the pools still grow past the limit.' },
          { text: 'Scale back to 4 pods.', points: 10, why: 'Ends the incident but not the problem.' },
        ],
      },
      explain: 'Pool size is a shared budget. Every scale-out must fit pods × pool size under the database limit.',
    },
    {
      title: 'Timeouts only under load, with an idle database',
      brief: 'Under load tests, order creation times out at about 10 concurrent users, while the database is almost idle. With 5 users, everything is fast.',
      evidence: [
        { label: 'Thread dump (excerpt)', lang: 'text', code: `"http-nio-8080-exec-3" WAITING
  at com.zaxxer.hikari.pool.HikariPool.getConnection
  at ...JpaTransactionManager.doBegin
  at com.acme.audit.AuditService.record      (REQUIRES_NEW)
  at com.acme.orders.OrderService.place      (@Transactional)
... the same for exec-1 to exec-10` },
        { label: 'Pool metrics', lang: 'text', code: `active 10   idle 0   pending 10` },
      ],
      diagnosis: {
        prompt: 'What is happening?',
        options: [
          { text: 'Pool-locking: each request holds one connection for its order transaction and waits for a second for the REQUIRES_NEW audit. With 10 requests and 10 connections, nobody can proceed.', points: 50, why: 'Right. Every thread is waiting inside place() for a second connection.' },
          { text: 'A database deadlock.', points: 15, why: 'The database is idle. The wait is in the pool, not in database locks.' },
          { text: 'The audit table is missing an index.', points: 5, why: 'The threads never reach the audit query.' },
          { text: 'Too many HTTP threads.', points: 20, why: 'Fewer threads would hide it, but the nested connection is the cause.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Record the audit entry after commit (an @TransactionalEventListener) or in the same transaction, so a request never needs two connections at once.', points: 50, why: 'Best. One connection per request removes pool-locking completely.' },
          { text: 'Size the pool to threads × (2 − 1) + 1 for the expected concurrency.', points: 30, why: 'Avoids the lock, but every request still needs two connections.' },
          { text: 'Lower connectionTimeout so it fails faster.', points: 10, why: 'Fails faster, but still fails.' },
          { text: 'Remove @Transactional from place().', points: 5, why: 'Breaks atomicity of the order creation.' },
        ],
      },
      explain: 'REQUIRES_NEW borrows a second connection while the first is held. Under load, that is enough to lock the pool.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
