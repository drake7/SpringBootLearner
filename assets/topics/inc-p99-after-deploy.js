// Incident: API p99 jumped after a deploy. The demo replays the investigation: the latency
// shape, comparing slow and fast traces, an N+1 hidden in a mapper, the fix, rollback and other suspects.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const TRACES = { id: 'traces', lane: 'side', label: 'Traces and metrics', sub: 'the evidence' };

const SCENARIOS = [
  {
    id: 'timeline', label: 'What the dashboard shows',
    intro: 'Release 4.12 of the accounts API went out at 14:00. At 14:20 the latency alert fires. Errors are flat.',
    nodes: [
      { id: 'deploy', label: '14:00 deploy', sub: 'release 4.12' },
      { id: 'p50', label: 'p50 flat', sub: '45 ms before and after' },
      { id: 'p99', label: 'p99 up', sub: '180 ms to 1.4 s' },
      { id: 'shape', label: 'tail only', sub: 'some requests, not all' },
      TRACES,
    ],
    steps: [
      { node: 'deploy', text: 'The only change in the window is the release.' },
      { node: 'traces', text: 'Latency percentiles are split by endpoint. Only GET /accounts/{id}/statement moved.' },
      { node: 'p50', text: 'The median did not change, so most requests are as fast as before.' },
      { node: 'p99', text: 'The slowest 1% became eight times slower.', kind: 'bad' },
      { node: 'shape', text: 'A tail-only change points at something that depends on the request, such as data size, not at a slower machine.' },
    ],
    outcome: { text: 'p99 up, median flat', ok: false, facts: [['Scope', 'one endpoint'], ['Shape', 'tail only, data-dependent']] },
    code: `histogram_quantile(0.99, sum by (le, uri) (rate(http_server_requests_seconds_bucket{uri="/accounts/{id}/statement"}[5m])))`,
  },
  {
    id: 'compare', label: 'Slow traces vs fast traces',
    intro: 'The tracing backend lets you filter the statement endpoint by duration.',
    nodes: [
      { id: 'fast', label: 'fast trace', sub: '40 ms, 3 SQL spans' },
      { id: 'slow', label: 'slow trace', sub: '1.3 s, 412 SQL spans' },
      { id: 'pattern', label: 'repeated query', sub: 'select ... from card where account_id=?' },
      { id: 'who', label: 'large customers', sub: 'hundreds of cards' },
      TRACES,
    ],
    steps: [
      { node: 'traces', text: 'Pick a few traces above p99 and a few at the median for the same endpoint.' },
      { node: 'fast', text: 'Fast traces show three database calls.' },
      { node: 'slow', text: 'Slow traces show hundreds of nearly identical database calls, each a few milliseconds.', kind: 'bad' },
      { node: 'pattern', text: 'They are the same SELECT with a different id each time.' },
      { node: 'who', text: 'Slow requests belong to corporate accounts with many cards. Small accounts barely notice.' },
    ],
    outcome: { text: 'Slow traces full of queries', ok: false, facts: [['Signal', 'span count grows with data'], ['Suspect', 'N+1']] },
    code: `-- the same statement, 412 times in one request
select c.* from card c where c.account_id = ?`,
  },
  {
    id: 'cause', label: 'Finding the change',
    intro: 'The release diff is large. Search it for anything touching the statement response.',
    nodes: [
      { id: 'diff', label: 'StatementMapper diff', sub: 'new field' },
      { id: 'lazy', label: 'lazy collection', sub: 'tx.getCard().getLimits()' },
      { id: 'loop', label: 'inside a loop', sub: 'per transaction' },
      { id: 'nplus1', label: 'N+1 queries', sub: 'one per row' },
      TRACES,
    ],
    steps: [
      { node: 'diff', text: 'A product request added "card limit" to each statement line.' },
      { node: 'lazy', text: 'The mapper reads a lazy association for each line.' },
      { node: 'loop', text: 'It runs once per transaction row, so Hibernate loads each card\'s limits separately.' },
      { node: 'nplus1', text: 'One query for the page plus one per row: the classic N+1, invisible in tests with three rows.', kind: 'bad' },
      { node: 'traces', text: 'The span count per request matches the number of statement lines, which confirms it.' },
    ],
    outcome: { text: 'A new field caused N+1 queries', ok: false, facts: [['Hidden by', 'small test data'], ['Shows in', 'span count, SQL logs']] },
    code: `// release 4.12
lines.stream().map(tx -> new StatementLine(
    tx.getAmount(), tx.getPostedAt(),
    tx.getCard().getLimits().daily()))      // lazy load per row
  .toList();`,
  },
  {
    id: 'fix', label: 'Fixing the query',
    intro: 'The team fixes the mapper and adds a guard so the regression cannot return silently.',
    nodes: [
      { id: 'graph', label: '@EntityGraph / join fetch', sub: 'load cards with lines' },
      { id: 'page', label: 'paged statement', sub: 'max 200 lines' },
      { id: 'test', label: 'query-count test', sub: 'fails on N+1' },
      { id: 'p99ok', label: 'p99 back to 170 ms', sub: '3 queries per request' },
      TRACES,
    ],
    steps: [
      { node: 'graph', text: 'The repository method fetches the needed cards and limits in the same query.' },
      { node: 'page', text: 'The statement is paginated, so even the largest customer has a bounded amount of work.' },
      { node: 'test', text: 'An integration test with hundreds of rows asserts the number of statements executed.' },
      { node: 'traces', text: 'After the canary release, slow traces show three SQL spans again.' },
      { node: 'p99ok', text: 'The tail matches the median again, for big and small customers alike.', kind: 'ok' },
    ],
    outcome: { text: 'One query per page', ok: true, facts: [['Fix', 'fetch plan + paging'], ['Guard', 'query-count test']] },
    code: `@EntityGraph(attributePaths = { "card", "card.limits" })
Page<Txn> findByAccountId(long accountId, Pageable page);`,
  },
  {
    id: 'rollback', label: 'Mitigate before root cause',
    intro: 'At 14:20 you do not yet know about the N+1. Corporate customers are complaining.',
    nodes: [
      { id: 'alert', label: 'SLO alert', sub: 'p99 > 500 ms' },
      { id: 'decide', label: 'only change: 4.12', sub: 'roll back' },
      { id: 'restore', label: 'latency restored', sub: '14:31' },
      { id: 'investigate', label: 'investigate calmly', sub: 'traces kept' },
      TRACES,
    ],
    steps: [
      { node: 'alert', text: 'The alert fires on the user-facing objective, not on CPU.' },
      { node: 'decide', text: 'The release is the only change and it is reversible, so roll it back first.' },
      { node: 'restore', text: 'Eleven minutes later the tail is normal again.', kind: 'ok' },
      { node: 'traces', text: 'The slow traces from the bad window are still stored for analysis.' },
      { node: 'investigate', text: 'Root cause is found without customers waiting. Next time a canary with an automatic latency check would stop it at 5% of traffic.', kind: 'ok' },
    ],
    outcome: { text: 'Rolled back before root cause', ok: true, facts: [['First', 'restore service'], ['Then', 'diagnose from saved evidence']] },
    code: `kubectl rollout undo deployment/accounts-api
kubectl rollout status deployment/accounts-api`,
  },
  {
    id: 'other', label: 'Other usual suspects',
    intro: 'Not every p99 jump after a deploy is N+1. The same method narrows any of them down.',
    nodes: [
      { id: 'sync', label: 'new remote call', sub: 'no timeout' },
      { id: 'gc', label: 'GC pauses', sub: 'more memory per request' },
      { id: 'cold', label: 'cold pods', sub: 'JIT, empty caches' },
      { id: 'pool', label: 'pool waits', sub: 'longer transactions' },
      TRACES,
    ],
    steps: [
      { node: 'traces', text: 'Compare slow and fast traces: which span grew?' },
      { node: 'sync', text: 'A new HTTP span with long, variable durations means a remote call that needs a timeout or should move off the request path.' },
      { node: 'gc', text: 'Gaps with no span, at the same moment across requests, line up with GC pauses in the GC log.' },
      { node: 'cold', text: 'Slowness only in a pod\'s first minutes means warm-up: JIT, connection pools and caches.' },
      { node: 'pool', text: 'Time spent before the first SQL span is waiting for a connection; check Hikari pending threads.' },
    ],
    outcome: { text: 'Same method, different causes', ok: true, facts: [['Method', 'compare slow vs fast traces'], ['Look for', 'which span grew']] },
    code: `hikaricp_connections_pending   jvm_gc_pause_seconds   http_client_requests_seconds`,
  },
];

export const lesson = {
  prefix: 'pn',
  description: 'Production incident: API p99 latency jumped after a deploy. Reading latency percentiles, comparing slow and fast distributed traces, finding an N+1 query introduced by a mapper change, fixing it with an entity graph and paging, rolling back first, and other causes such as remote calls, GC, cold pods and pool waits.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'p99 latency is the time under which 99% of requests finish. It shows the experience of your slowest users, which averages and medians hide.',
      'When p99 moves right after a deploy, the release is the first suspect, but you still need evidence of which part of it.',
    ],
    how: [
      'Split latency by endpoint and compare percentiles: a tail-only change means some requests do more work, often depending on data size.',
      'Pull traces above p99 and traces near the median for the same endpoint, and compare which spans grew or multiplied.',
      'Many near-identical SQL spans per request is an N+1: a lazy association read in a loop.',
      'Mitigate first by rolling back a reversible release; diagnose from saved traces afterwards.',
      'Fix with a fetch plan (join fetch or @EntityGraph) and paging, and add a test that checks query counts with realistic data.',
    ],
    terms: [
      ['p99', '99th percentile latency.'],
      ['Tail latency', 'The slowest few percent of requests.'],
      ['Span', 'One timed step inside a trace, like a SQL call.'],
      ['N+1', 'One query for a list, then one per item.'],
      ['Canary', 'Release to a small share of traffic first.'],
      ['SLO', 'A target such as p99 under 500 ms.'],
    ],
    example: {
      title: 'Enabling the evidence',
      lang: 'yaml',
      code: `management:
  tracing:
    sampling:
      probability: 0.1          # keep a sample of traces
  metrics:
    distribution:
      percentiles-histogram:
        http.server.requests: true   # lets you compute p99 per endpoint`,
    },
    readMore: [
      { title: 'Observability', url: 'https://docs.spring.io/spring-boot/reference/actuator/observability.html', note: 'Spring Boot reference: observations and tracing' },
      { title: 'Metrics in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/actuator/metrics.html', note: 'Spring Boot reference: HTTP server metrics and histograms' },
      { title: 'Spring Data JPA query methods', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html', note: 'Spring Data JPA reference: @EntityGraph and fetch plans' },
    ],
  },
  sayIt: 'When p99 jumps after a deploy, I first mitigate: if the release is the only change and reversible, I roll back and keep the evidence. Then I check the shape. If the median is flat and only the tail moved on one endpoint, some requests are doing more work, usually in proportion to their data. I compare traces above p99 with traces at the median for the same endpoint. In this case the slow ones had hundreds of identical SQL spans: a new field in a mapper read a lazy association per row, an N+1 that tests with three rows never showed. The fix was an entity graph plus paging, and a query-count test with realistic data. For next time, a canary with an automatic latency check would have stopped it at a few percent of traffic.',
  demoTitle: 'Replay the incident',
  demoIntro: 'Step through the investigation from the alert to a fix that stays fixed.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'p99 after deploy scenarios'),
  code: [
    {
      label: 'Fetching',
      note: 'Load what the response needs in one round trip, and bound the size.',
      bad: { title: 'Lazy load per row', code: `List<Txn> txns = repo.findAllByAccountId(id);           // all rows
return txns.stream().map(t -> line(t, t.getCard().getLimits())).toList();   // +1 query each` },
      good: { title: 'Fetch plan and paging', code: `@EntityGraph(attributePaths = { "card", "card.limits" })
Page<Txn> findByAccountId(long accountId, Pageable page);

Page<Txn> txns = repo.findByAccountId(id, PageRequest.of(p, 200, Sort.by("postedAt").descending()));` },
    },
    {
      label: 'Query-count test',
      code: `@Test
void statementUsesConstantQueries() {
    seedAccountWithTransactions(500);
    Statistics stats = sessionFactory.getStatistics();
    stats.clear();
    service.statement(ACCOUNT_ID, 0);
    assertThat(stats.getPrepareStatementCount()).isLessThanOrEqualTo(3);
}
// needs spring.jpa.properties.hibernate.generate_statistics=true in the test profile`,
    },
    {
      label: 'Triage order',
      lang: 'text',
      code: `1. Mitigate     roll back / shift traffic if the release is the only change
2. Shape        which endpoint? tail only or everything?
3. Compare      slow traces vs median traces: which span grew or multiplied?
4. Prove        diff, SQL logs, GC log, pool metrics
5. Prevent      realistic test data, query-count tests, canary with latency check`,
    },
  ],
  misconceptions: [
    { wrong: 'Average latency is enough to catch regressions.', right: 'A tail regression for 1% of requests barely moves the average. Watch p95 and p99 per endpoint.' },
    { wrong: 'Find the root cause before rolling back.', right: 'Restore service first when a rollback is safe; keep traces and logs to diagnose afterwards.' },
    { wrong: 'N+1 only matters for huge tables.', right: 'It scales with rows per request, so it hits your biggest customers first.' },
    { wrong: 'Passing tests means no performance regression.', right: 'Tests with three rows cannot show N+1. Use realistic data and check query counts.' },
  ],
  followUps: [
    { q: 'Why not just set FetchType.EAGER?', a: 'It loads the association everywhere, even where it is not needed, and can still cause extra queries. Choose the fetch plan per use case.' },
    { q: 'What does hibernate.default_batch_fetch_size do?', a: 'It loads lazy associations for many parents in one IN query, turning N+1 into roughly N/batch+1. Helpful, but an explicit fetch plan is clearer.' },
    { q: 'How would a canary have helped?', a: 'Only a small share of traffic gets the release; an automatic check compares its p99 with the stable version and rolls back if it is worse.' },
    { q: 'How do you compute p99 across many pods?', a: 'Aggregate histogram buckets and compute the quantile from them. Averaging each pod\'s p99 gives a wrong answer.' },
  ],
  review: [
    {
      title: 'Statement page slow for big customers',
      brief: 'After release 4.12, the statement endpoint\'s p99 rose from 180 ms to 1.4 s. The median is unchanged and there are no errors.',
      evidence: [
        { label: 'Trace comparison', lang: 'text', code: `trace (p50)   42 ms    spans: http 1, sql 3
trace (p99) 1310 ms    spans: http 1, sql 412   (same query 409x: select ... from card_limit where card_id=?)` },
        { label: 'StatementMapper.java (4.12)', code: `return txns.stream().map(t -> new StatementLine(
    t.getAmount(), t.getPostedAt(),
    t.getCard().getLimits().daily()))
  .toList();` },
      ],
      diagnosis: {
        prompt: 'Why did only the tail slow down?',
        options: [
          { text: 'The new field reads a lazy association per row, so requests with many rows run hundreds of extra queries: an N+1 that grows with account size.', points: 50, why: 'Right. The span count matches the row count.' },
          { text: 'The database is overloaded.', points: 10, why: 'Then every request would be slower, including the median.' },
          { text: 'GC pauses from the release.', points: 10, why: 'GC pauses show as gaps, not as hundreds of SQL spans.' },
          { text: 'The network to the database got slower.', points: 5, why: 'Fast traces still make 3 quick queries.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Fetch cards and limits with the transactions using an entity graph or join fetch, paginate the statement, and add a query-count test with hundreds of rows.', points: 50, why: 'Best. Constant queries, bounded work, and a guard against regressions.' },
          { text: 'Make the association EAGER.', points: 15, why: 'Affects every query on that entity and may still issue extra selects.' },
          { text: 'Add a cache in front of the endpoint.', points: 10, why: 'Hides the problem for repeat views only.' },
          { text: 'Increase the database pool.', points: 0, why: 'The queries are not waiting for connections.' },
        ],
      },
      explain: 'Compare slow and fast traces; work that multiplies with data is the tell.',
    },
    {
      title: 'Spikes only right after each rollout',
      brief: 'Every deploy causes two minutes of p99 above 2 s, then everything is normal. Steady-state latency is fine.',
      evidence: [
        { label: 'Latency by pod age', lang: 'text', code: `pod age 0-60 s     p99 2300 ms
pod age 60-120 s   p99  900 ms
pod age > 5 min    p99  160 ms` },
        { label: 'Deployment', lang: 'yaml', code: `readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  initialDelaySeconds: 5
# load balancer sends full traffic as soon as the pod is ready` },
      ],
      diagnosis: {
        prompt: 'What causes the spikes?',
        options: [
          { text: 'New pods take full traffic while still cold: code is interpreted until the JIT compiles it, and connection pools, clients and caches fill on the first requests.', points: 50, why: 'Right. Latency depends on pod age, not on load.' },
          { text: 'A memory leak.', points: 5, why: 'A leak gets worse with age, not better.' },
          { text: 'The database is slow during deploys.', points: 10, why: 'Old pods stay fast during the same window.' },
          { text: 'Readiness probes are too slow.', points: 15, why: 'They pass quickly; the problem is what happens after.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Run a warm-up of key endpoints and pre-create pool connections before reporting ready, ramp traffic to new pods gradually, and consider a CDS or AOT cache for faster startup.', points: 50, why: 'Best. Users never hit a cold pod at full load.' },
          { text: 'Add more replicas.', points: 15, why: 'Each new pod is still cold.' },
          { text: 'Increase initialDelaySeconds to 120.', points: 20, why: 'Delays readiness but does not warm anything.' },
          { text: 'Disable the JIT.', points: 0, why: 'Makes everything permanently slow.' },
        ],
      },
      explain: 'Split latency by pod age; a curve that falls over minutes is warm-up.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
