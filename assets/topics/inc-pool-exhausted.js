// Incidents: connection pool exhausted. The demo follows HikariCP connections during an outage:
// a slow dependency inside a transaction, the split-transaction fix, open-in-view, an oversized
// pool, a leak, and the metrics that warn early.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const POOL = { id: 'pool', lane: 'side', label: 'HikariCP pool', sub: '10 connections' };

const SCENARIOS = [
  {
    id: 'incident', label: 'The incident: a slow provider',
    intro: 'At 13:05 the payment provider\'s latency rises from 300 ms to 8 s. Within a minute, even GET /balance starts failing after 30 seconds.',
    nodes: [
      { id: 'pay', label: 'POST /payments', sub: '@Transactional' },
      { id: 'call', label: 'calls provider', sub: '8 s, connection held' },
      { id: 'wait', label: 'other requests wait', sub: 'pending: 140' },
      { id: 'fail', label: 'SQLTransientConnectionException', sub: 'after 30 s' },
      POOL,
    ],
    steps: [
      { node: 'pay', text: 'Each payment opens a transaction, which takes a connection from the pool.' },
      { node: 'call', text: 'Inside that transaction it calls the provider over HTTP. The connection is held, idle, for the full 8 seconds.', kind: 'bad' },
      { node: 'pool', text: 'At 2 payments per second, all 10 connections are soon held by threads waiting on the provider.' },
      { node: 'wait', text: 'Every other request, even simple balance reads, queues for a connection.' },
      { node: 'fail', text: 'After connectionTimeout (30 s by default) they fail. One slow dependency has taken down the whole API.', kind: 'bad' },
    ],
    outcome: { text: 'Whole API down from one slow dependency', ok: false, facts: [['Held by', 'remote call inside a transaction'], ['Symptom', 'pending threads, 30 s errors']] },
    code: `HikariPool-1 - Connection is not available, request timed out after 30000ms
  (total=10, active=10, idle=0, waiting=140)`,
  },
  {
    id: 'split', label: 'Fix: no remote calls inside transactions',
    intro: 'The payment flow is split: a short transaction to record the payment, the provider call with no connection held, and a second short transaction to save the result.',
    nodes: [
      { id: 'tx1', label: 'tx 1: save PENDING', sub: '5 ms' },
      { id: 'call', label: 'call provider', sub: 'no connection held' },
      { id: 'tx2', label: 'tx 2: save result', sub: '5 ms' },
      { id: 'ok', label: 'other requests unaffected', sub: 'pool mostly idle' },
      POOL,
    ],
    steps: [
      { node: 'tx1', text: 'A short transaction stores the payment as PENDING with its idempotency key, then returns the connection.' },
      { node: 'pool', text: 'The connection goes back to the pool after milliseconds.' },
      { node: 'call', text: 'The slow provider call now only ties up an HTTP thread, with a timeout and a bulkhead limiting how many can wait.' },
      { node: 'tx2', text: 'Another short transaction stores the outcome.' },
      { node: 'ok', text: 'Even with an 8-second provider, balance reads stay fast.', kind: 'ok' },
    ],
    outcome: { text: 'Connections held for milliseconds', ok: true, facts: [['Rule', 'no I/O to other systems in a transaction'], ['Plus', 'timeouts and bulkheads']] },
    code: `public PaymentView pay(PaymentRequest req) {
    Payment p = tx.execute(s -> payments.save(Payment.pending(req)));   // short
    ChargeResult r = psp.charge(p);                                    // no connection held
    return tx.execute(s -> payments.save(p.complete(r))).view();       // short
}`,
  },
  {
    id: 'osiv', label: 'Open-in-view holds the connection',
    intro: 'A statement endpoint returns entities with lazy collections. Spring Boot\'s open-in-view is on (the default) and logs a warning at startup that nobody read.',
    nodes: [
      { id: 'req', label: 'GET /statements/{id}', sub: 'session opened' },
      { id: 'svc', label: 'service returns entity', sub: 'tx ends' },
      { id: 'json', label: 'JSON serialization', sub: 'lazy loads 400 rows' },
      { id: 'resp', label: 'response written', sub: 'connection held throughout' },
      POOL,
    ],
    steps: [
      { node: 'req', text: 'Open-in-view opens a persistence session for the whole web request.' },
      { node: 'svc', text: 'The service transaction ends, but the session stays open.' },
      { node: 'json', text: 'Jackson touches lazy collections, which run more queries during rendering.' },
      { node: 'pool', text: 'The connection stays checked out until the response is fully written, including to slow mobile clients.', kind: 'bad' },
      { node: 'resp', text: 'Under load, requests hold connections far longer than their queries need. Set spring.jpa.open-in-view=false and return DTOs.', kind: 'bad' },
    ],
    outcome: { text: 'Connection held until response written', ok: false, facts: [['Default', 'open-in-view true'], ['Fix', 'false + DTO queries']] },
    code: `spring:
  jpa:
    open-in-view: false`,
  },
  {
    id: 'bigpool', label: 'Making the pool bigger',
    intro: 'The first reaction was to raise maximum-pool-size from 10 to 100. The service runs 20 pods; PostgreSQL allows 500 connections.',
    nodes: [
      { id: 'cfg', label: 'pool 100 per pod', sub: '× 20 pods' },
      { id: 'demand', label: '2,000 connections wanted', sub: 'DB allows 500' },
      { id: 'db', label: 'database overloaded', sub: 'too many clients' },
      { id: 'worse', label: 'every service slows', sub: 'shared database' },
      POOL,
    ],
    steps: [
      { node: 'cfg', text: 'Each pod may now open 100 connections.' },
      { node: 'pool', text: 'With the slow provider still inside transactions, pools grow to their maximum.' },
      { node: 'demand', text: '20 × 100 = 2,000, four times what the database accepts.' },
      { node: 'db', text: 'New connections are refused, and the many active ones compete for CPU and locks.', kind: 'bad' },
      { node: 'worse', text: 'Other services on the same database fail too. A bigger pool moved the queue to the database.', kind: 'bad' },
    ],
    outcome: { text: 'Database refuses new connections', ok: false, facts: [['Budget', 'pods × pool ≤ DB limit'], ['Small pools', 'are usually faster']] },
    code: `max connections needed = pods × maximum-pool-size (+ admin, migrations, other services)
20 × 100 = 2,000  >  max_connections = 500`,
  },
  {
    id: 'leak', label: 'Finding a leaked connection',
    intro: 'Once a day the pool slowly fills and never recovers until restart. You set a leak detection threshold.',
    nodes: [
      { id: 'code', label: 'report job', sub: 'dataSource.getConnection()' },
      { id: 'never', label: 'never closed', sub: 'on an error path' },
      { id: 'warn', label: 'leak warning', sub: 'after 60 s' },
      { id: 'fix', label: 'try-with-resources', sub: 'or JdbcClient' },
      POOL,
    ],
    steps: [
      { node: 'code', text: 'A reporting job gets a connection directly from the DataSource.' },
      { node: 'never', text: 'When the report query fails, the close() call is skipped.' },
      { node: 'pool', text: 'With leak-detection-threshold set, Hikari notices a connection out for longer than 60 seconds.' },
      { node: 'warn', text: 'It logs a warning with the stack trace of where the connection was taken.' },
      { node: 'fix', text: 'The line is found and fixed with try-with-resources, or by using JdbcClient, which closes for you.', kind: 'ok' },
    ],
    outcome: { text: 'Leak traced to one line', ok: true, facts: [['Setting', 'leak-detection-threshold'], ['Prefer', 'JdbcClient / JPA, not raw connections']] },
    code: `spring:
  datasource:
    hikari:
      leak-detection-threshold: 60000   # ms; warns with the borrowing stack trace`,
  },
  {
    id: 'metrics', label: 'Seeing it coming',
    intro: 'After the incident, the team adds alerts on Hikari\'s Micrometer metrics.',
    nodes: [
      { id: 'expose', label: 'Actuator metrics', sub: 'hikaricp.connections.*' },
      { id: 'pending', label: 'pending > 0 for 1 min', sub: 'alert' },
      { id: 'usage', label: 'usage time p99 up', sub: 'who holds them?' },
      { id: 'act', label: 'act early', sub: 'before 30 s errors' },
      POOL,
    ],
    steps: [
      { node: 'expose', text: 'Spring Boot publishes Hikari metrics automatically when Actuator and Micrometer are present.' },
      { node: 'pool', text: 'Active, idle and pending connections, acquire time and usage time are all measured.' },
      { node: 'pending', text: 'Threads waiting for a connection is the earliest sign of trouble.' },
      { node: 'usage', text: 'Rising usage time points at long transactions, often a remote call inside one.' },
      { node: 'act', text: 'The on-call engineer sees it minutes before customers do.', kind: 'ok' },
    ],
    outcome: { text: 'Alert fires before users notice', ok: true, facts: [['Watch', 'pending, acquire, usage'], ['Alert', 'pending > 0 sustained']] },
    code: `hikaricp_connections_pending{pool="HikariPool-1"} > 0   for 1m
histogram_quantile(0.99, rate(hikaricp_connections_usage_seconds_bucket[5m])) > 1`,
  },
];

export const lesson = {
  prefix: 'pe',
  description: 'Production incident: HikariCP connection pool exhausted in a Spring Boot payment service. Remote calls inside transactions, connectionTimeout errors, open-in-view, pool sizing against database limits, leak detection, and Hikari metrics and alerts.',
  versions: ['Java 25', 'Spring Boot 4.x', 'HikariCP'],
  basics: {
    what: [
      'A connection pool keeps a few database connections open and lends them to requests. Spring Boot uses HikariCP, with 10 connections by default.',
      'When every connection is busy, new requests wait, then fail. Because every endpoint shares the pool, one slow feature can take down the whole service.',
    ],
    how: [
      'A transaction holds its connection from start to end, including any time spent waiting on other systems.',
      'When all connections are out, callers wait up to connectionTimeout (30 seconds by default) and then get SQLTransientConnectionException.',
      'The common causes: remote calls inside transactions, long-running transactions, open-in-view holding connections during rendering, and leaks.',
      'Bigger pools rarely help. Total connections across all pods must fit the database\'s limit, and databases slow down with too many active connections.',
      'Watch pending connections and usage time, and keep transactions short.',
    ],
    terms: [
      ['maximum-pool-size', 'Most connections one pool may open.'],
      ['connectionTimeout', 'How long a caller waits for a connection.'],
      ['Pending', 'Threads waiting for a connection.'],
      ['Usage time', 'How long a connection is held.'],
      ['Leak', 'A connection borrowed and never returned.'],
      ['Open-in-view', 'Keeps the JPA session open for the whole web request.'],
    ],
    example: {
      title: 'Smallest example',
      code: `spring:
  datasource:
    hikari:
      maximum-pool-size: 10
      connection-timeout: 3000         # fail fast (ms) instead of queueing for 30 s
      leak-detection-threshold: 60000
  jpa:
    open-in-view: false`,
    },
    readMore: [
      { title: 'Data access: configure a DataSource', url: 'https://docs.spring.io/spring-boot/reference/data/sql.html', note: 'Spring Boot reference: connection pools and HikariCP settings' },
      { title: 'HikariCP configuration', url: 'https://github.com/brettwooldridge/HikariCP#gear-configuration-knobs-baby', note: 'HikariCP README: timeouts, pool size, leak detection' },
      { title: 'About pool sizing', url: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing', note: 'HikariCP wiki: why smaller pools are often faster' },
    ],
  },
  sayIt: 'When Hikari reports "connection is not available, request timed out after 30000ms", every request is queueing for one of a few connections. The usual cause is something holding connections far longer than its queries: in our incident, a payment method was @Transactional and called the provider inside the transaction, so when the provider slowed to 8 seconds all ten connections sat idle and the whole API failed. The fix was short transactions around a remote call made with no connection held, plus timeouts and a bulkhead on the provider client. I also turn off open-in-view, use leak detection, and alert on pending connections and usage time. I do not fix it by enlarging the pool, because pods times pool size must fit the database limit, and too many connections slow the database down.',
  demoTitle: 'Replay the incident',
  demoIntro: 'Step through how the pool filled up, and the changes that keep connections free.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Connection pool scenarios'),
  code: [
    {
      label: 'Transaction boundaries',
      note: 'A transaction should contain database work only.',
      bad: { title: 'Remote call inside', code: `@Transactional
public PaymentView pay(PaymentRequest req) {
    Payment p = payments.save(Payment.pending(req));
    ChargeResult r = psp.charge(p);          // seconds, connection held
    p.complete(r);
    return p.view();
}` },
      good: { title: 'Split around the call', code: `public PaymentView pay(PaymentRequest req) {
    Payment p = paymentTx.createPending(req);     // @Transactional, short
    ChargeResult r = psp.charge(p);               // timeout + bulkhead
    return paymentTx.complete(p.id(), r);         // @Transactional, short
}` },
    },
    {
      label: 'Thread dump clue',
      lang: 'text',
      code: `"http-nio-8080-exec-37" WAITING
   at java.util.concurrent.SynchronousQueue.poll
   at com.zaxxer.hikari.util.ConcurrentBag.borrow
   at com.zaxxer.hikari.pool.HikariPool.getConnection     <- waiting for a connection

"http-nio-8080-exec-12" RUNNABLE
   at java.net.SocketInputStream.read
   at ...PspClient.charge                                 <- holding one, waiting on HTTP
   at ...PaymentService.pay (Transactional)`,
    },
    {
      label: 'Incident checklist',
      lang: 'text',
      code: `1. Confirm: hikaricp pending > 0, "request timed out after" in logs
2. Thread dump: who holds connections, and what are they waiting on?
3. Mitigate: shed load or open a circuit breaker on the slow dependency
4. Fix: move remote calls out of transactions, add timeouts and bulkheads
5. Harden: open-in-view false, leak detection, shorter connection-timeout
6. Check budget: pods × pool size vs database max connections`,
    },
  ],
  misconceptions: [
    { wrong: 'More connections means more throughput.', right: 'Beyond a small number the database does more context switching and lock contention. Fix how long connections are held.' },
    { wrong: 'The database is slow, so it\'s a database problem.', right: 'Usually the database is idle; connections are held by code waiting on something else.' },
    { wrong: 'Virtual threads remove pool limits.', right: 'They make waiting cheap for threads, but connections are still limited; many virtual threads can queue on a small pool.' },
    { wrong: 'A 30-second connection timeout is safe.', right: 'It turns a short outage into 30-second hangs and huge queues. Fail fast and shed load.' },
  ],
  followUps: [
    { q: 'How do you choose a pool size?', a: 'Start small (around 10), measure pending and usage under load, and keep pods × pool within the database\'s limit with room for admin connections.' },
    { q: 'What is a bulkhead?', a: 'A limit on how many concurrent calls go to one dependency, so a slow provider cannot consume every thread.' },
    { q: 'How do read replicas help?', a: 'A separate pool for read-only queries on replicas keeps heavy reads from starving writes on the primary.' },
    { q: 'What else holds connections unexpectedly?', a: 'Streaming large result sets, @Transactional on controllers, and batch jobs sharing the API\'s pool.' },
  ],
  review: [
    {
      title: 'API down during a provider slowdown',
      brief: 'For 25 minutes every endpoint failed after 30 seconds, including endpoints that never call the payment provider. The database CPU stayed at 12%.',
      evidence: [
        { label: 'Log', lang: 'log', code: `13:06:41 HikariPool-1 - Connection is not available, request timed out after 30000ms (total=10, active=10, idle=0, waiting=143)` },
        { label: 'PaymentService.java', code: `@Transactional
public PaymentView pay(PaymentRequest req) {
    Payment p = payments.save(Payment.pending(req));
    ChargeResult r = pspClient.charge(p);    // provider p99: 8.2 s at 13:05
    return payments.save(p.complete(r)).view();
}` },
        { label: 'Metrics', lang: 'text', code: `hikaricp_connections_usage_seconds p99: 0.04 s -> 8.3 s at 13:05
db cpu: 12%` },
      ],
      diagnosis: {
        prompt: 'What exhausted the pool?',
        options: [
          { text: 'Each payment held a connection for the whole provider call. When the provider slowed to 8 s, all 10 connections were held by idle transactions, and every other request queued behind them.', points: 50, why: 'Right. Usage time matches provider latency while the database is idle.' },
          { text: 'The database was overloaded.', points: 5, why: 'CPU at 12% says otherwise.' },
          { text: 'A connection leak.', points: 15, why: 'Connections came back, just slowly; usage tracks provider latency.' },
          { text: 'The pool is too small.', points: 15, why: 'Any size fills if each request holds a connection for 8 s.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Split pay() into two short transactions around the provider call, add a timeout and bulkhead on the provider client, and lower connection-timeout so callers fail fast.', points: 50, why: 'Best. A slow provider can no longer hold database connections.' },
          { text: 'Raise maximum-pool-size to 100.', points: 10, why: 'Delays the failure and risks the database limit.' },
          { text: 'Raise connection-timeout to 120 s.', points: 0, why: 'Longer hangs, bigger queues.' },
          { text: 'Restart pods when it happens.', points: 5, why: 'Not a fix.' },
        ],
      },
      explain: 'Never hold a database connection while waiting on another system.',
    },
    {
      title: 'Bigger pool, bigger outage',
      brief: 'After raising the pool size, a smaller slowdown caused failures in three other services that share the same PostgreSQL instance.',
      evidence: [
        { label: 'Config change', lang: 'yaml', code: `spring.datasource.hikari.maximum-pool-size: 10 -> 100   # payment-service, 20 pods` },
        { label: 'PostgreSQL log', lang: 'log', code: `FATAL: sorry, too many clients already
max_connections = 500` },
      ],
      diagnosis: {
        prompt: 'Why did other services fail?',
        options: [
          { text: '20 pods × 100 connections can demand 2,000 connections from a database that allows 500, so the payment service used up the database\'s connections and others were refused.', points: 50, why: 'Right. The bigger pool exported the queue to the database.' },
          { text: 'The other services have leaks.', points: 5, why: 'They failed only when payments scaled up.' },
          { text: 'PostgreSQL crashed.', points: 10, why: 'It refused new clients; it did not crash.' },
          { text: 'Network partition.', points: 0, why: 'No evidence.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Revert to a small pool, set a connection budget per service (pods × pool), fix the long transactions, and consider PgBouncer if many pods are needed.', points: 50, why: 'Best. Protects the shared database and fixes the real cause.' },
          { text: 'Raise max_connections to 3,000.', points: 10, why: 'Each connection costs database memory; it gets slower, not faster.' },
          { text: 'Give each service its own database today.', points: 15, why: 'Large change that does not fix long transactions.' },
          { text: 'Lower the pool to 1.', points: 5, why: 'Serialises all database work.' },
        ],
      },
      explain: 'Connections are a shared budget across every pod and service.',
    },
    {
      title: 'Pool slowly fills once a day',
      brief: 'Every day around 02:00 active connections rise by one or two and never drop. By evening the service fails until restarted.',
      evidence: [
        { label: 'ReportJob.java', code: `Connection c = dataSource.getConnection();
PreparedStatement ps = c.prepareStatement(SQL);
ResultSet rs = ps.executeQuery();      // throws on bad data some nights
write(rs);
c.close();` },
        { label: 'Metrics', lang: 'text', code: `hikaricp_connections_active (idle traffic): 0 -> 2 at 02:00, stays 2
... 8 at 18:00, 10 at 21:00` },
      ],
      diagnosis: {
        prompt: 'Where do the connections go?',
        options: [
          { text: 'When the query throws, c.close() is skipped, so the job leaks a connection each time it fails.', points: 50, why: 'Right. Active connections never return after 02:00.' },
          { text: 'The report query is slow.', points: 10, why: 'Slow queries return connections eventually.' },
          { text: 'Hikari\'s maxLifetime is too long.', points: 5, why: 'Lifetime does not reclaim borrowed connections.' },
          { text: 'Open-in-view.', points: 5, why: 'This is a scheduled job, not a web request.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Use try-with-resources (or JdbcClient), add leak-detection-threshold to catch future leaks, and run the report on a separate small pool.', points: 50, why: 'Best. Fixes the leak, detects others, and isolates batch work.' },
          { text: 'Restart the service nightly.', points: 5, why: 'Hides the bug.' },
          { text: 'Increase the pool to 20.', points: 5, why: 'Leaks still fill it, just later.' },
          { text: 'Catch the exception and ignore it.', points: 10, why: 'Still leaks unless close() runs.' },
        ],
      },
      explain: 'Always release connections in finally (try-with-resources), and let Hikari detect leaks.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
