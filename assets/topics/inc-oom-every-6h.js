// Incidents: OOM every 6 hours. The demo replays an investigation: the rising floor, the
// histogram, the cause (a metrics tag per account id), the fix, and proving it stays fixed.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const HEAP = { id: 'heap', lane: 'side', label: 'Heap after GC', sub: 'live set' };

const SCENARIOS = [
  {
    id: 'timeline', label: 'The incident: a six-hour cycle',
    intro: 'Since Tuesday\'s release, account-service pods restart with OutOfMemoryError roughly every six hours. Each restart drops a few hundred requests.',
    nodes: [
      { id: 'start', label: 'pod starts', sub: 'live set 300 MB' },
      { id: 'climb', label: 'floor climbs', sub: '+250 MB per hour' },
      { id: 'thrash', label: 'GC runs constantly', sub: 'p99 latency x8' },
      { id: 'oom', label: 'OutOfMemoryError', sub: 'about 6 h after start' },
      HEAP,
    ],
    steps: [
      { node: 'start', text: 'After a restart the service is fast and the live set is small.' },
      { node: 'climb', text: 'The heap-after-GC floor rises steadily with traffic, not with time of day alone.' },
      { node: 'heap', text: 'Something created per request is never released.' },
      { node: 'thrash', text: 'As the heap fills, GC runs more often for less gain, and latency climbs.' },
      { node: 'oom', text: 'The pod dies, restarts, and the cycle begins again. The interval is just heap size divided by leak rate.', kind: 'bad' },
    ],
    outcome: { text: 'OOM every six hours', ok: false, facts: [['Signal', 'rising floor after GC'], ['Started', 'with Tuesday\'s release']] },
    code: `jvm_gc_live_data_size_bytes   09:00 0.31 GB   11:00 0.82 GB   13:00 1.30 GB   15:00 OOM`,
  },
  {
    id: 'histogram', label: 'Looking at the histogram',
    intro: 'Before the next restart, the on-call engineer takes two class histograms an hour apart.',
    nodes: [
      { id: 'h1', label: 'histogram at 10:00', sub: 'jcmd GC.class_histogram' },
      { id: 'h2', label: 'histogram at 11:00', sub: 'same command' },
      { id: 'diff', label: 'what grew?', sub: 'Meter$Id, Tag, Timer' },
      { id: 'lead', label: 'lead: metrics', sub: 'millions of meters' },
      HEAP,
    ],
    steps: [
      { node: 'h1', text: 'A histogram counts live objects per class, without a full heap dump.' },
      { node: 'h2', text: 'An hour later, the same command.' },
      { node: 'diff', text: 'The fastest-growing classes are Micrometer meter ids, tags and timers, not business objects.' },
      { node: 'heap', text: 'Each meter holds its own histogram buckets, so each one costs kilobytes.' },
      { node: 'lead', text: 'The app is creating new meters all the time. Metrics should be a fixed set.', kind: 'ok' },
    ],
    outcome: { text: 'Histogram points at metrics', ok: true, facts: [['Tool', 'GC.class_histogram twice'], ['Grew', 'Micrometer meters']] },
    code: `num   #instances   #bytes   class name
 1:    2,104,331   168 MB    io.micrometer.core.instrument.ImmutableTag
 2:      701,442   112 MB    io.micrometer.core.instrument.Meter$Id
 3:      701,440   ...       io.micrometer...PrometheusTimer`,
  },
  {
    id: 'cause', label: 'The cause: a tag per account id',
    intro: 'Tuesday\'s release changed how the service calls the core-banking API.',
    nodes: [
      { id: 'code', label: 'uri("/accounts/" + id)', sub: 'string built by hand' },
      { id: 'obs', label: 'client observation', sub: 'uri tag = full path' },
      { id: 'meter', label: 'new timer per path', sub: '/accounts/10001, /10002…' },
      { id: 'leak', label: 'meters kept forever', sub: 'registry holds them' },
      HEAP,
    ],
    steps: [
      { node: 'code', text: 'The new code concatenates the account id into the URI string.' },
      { node: 'obs', text: 'RestClient\'s metrics tag requests with the URI template. With no template, the expanded path is all it has.' },
      { node: 'meter', text: 'Every distinct account id now creates a distinct timer.', kind: 'bad' },
      { node: 'leak', text: 'The meter registry keeps every meter for the life of the process.' },
      { node: 'heap', text: 'Millions of customers mean millions of meters, and the heap fills in about six hours. The Prometheus scrape grows too.', kind: 'bad' },
    ],
    outcome: { text: 'A new meter per account id', ok: false, facts: [['Cause', 'high-cardinality tag'], ['Trigger', 'URI built by concatenation']] },
    code: `// before (template kept):  restClient.get().uri("/accounts/{id}", id)
// after (Tuesday):          restClient.get().uri("/accounts/" + id)     <- uri tag per account`,
  },
  {
    id: 'fix', label: 'The fix: templates and a guard rail',
    intro: 'The team restores URI templates and adds a meter filter so a future mistake cannot explode the registry.',
    nodes: [
      { id: 'tmpl', label: 'uri("/accounts/{id}", id)', sub: 'one tag value' },
      { id: 'filter', label: 'MeterFilter limit', sub: 'max 100 uri values' },
      { id: 'test', label: 'test asserts', sub: 'meter count bounded' },
      { id: 'flat', label: 'meter count flat', sub: 'heap floor flat' },
      HEAP,
    ],
    steps: [
      { node: 'tmpl', text: 'With a URI template the tag is "/accounts/{id}" for every account.' },
      { node: 'filter', text: 'A MeterFilter caps the number of distinct uri values and denies the rest.' },
      { node: 'test', text: 'An integration test calls the client with 500 ids and asserts there is one timer.' },
      { node: 'heap', text: 'The live set stays flat at about 300 MB.' },
      { node: 'flat', text: 'No more restarts, and the monitoring system is no longer flooded.', kind: 'ok' },
    ],
    outcome: { text: 'Meter count stays flat', ok: true, facts: [['Rule', 'tags from bounded sets'], ['Guard', 'MeterFilter.maximumAllowableTags']] },
    code: `@Bean
MeterFilter limitClientUris() {
    return MeterFilter.maximumAllowableTags("http.client.requests", "uri", 100, MeterFilter.deny());
}`,
  },
  {
    id: 'mitigate', label: 'Mitigating before the fix ships',
    intro: 'The fix needs a release. The service must survive the afternoon peak first.',
    nodes: [
      { id: 'rollback', label: 'roll back Tuesday\'s release', sub: 'fastest real fix' },
      { id: 'or', label: 'or: rolling restarts', sub: 'every 4 h, one pod at a time' },
      { id: 'dump', label: 'keep one heap dump', sub: 'for the postmortem' },
      { id: 'ok', label: 'peak survived', sub: 'no dropped requests' },
      HEAP,
    ],
    steps: [
      { node: 'rollback', text: 'If the previous version is safe, rolling back removes the leak immediately.' },
      { node: 'or', text: 'If not, schedule rolling restarts before pods reach the limit, so no pod dies under load.' },
      { node: 'heap', text: 'Restarts reset the live set; they do not fix anything.' },
      { node: 'dump', text: 'Keep the heap dump from one OOM for the postmortem and for a regression test.' },
      { node: 'ok', text: 'Customers see no errors while the real fix is reviewed.', kind: 'ok' },
    ],
    outcome: { text: 'Peak survived while fixing', ok: true, facts: [['First', 'roll back if possible'], ['Restarts', 'controlled, temporary']] },
    code: `kubectl rollout undo deployment/account-service
# or, temporary:
kubectl rollout restart deployment/account-service   # scheduled before the heap fills`,
  },
  {
    id: 'other', label: 'Other per-request growth to rule out',
    intro: 'Before blaming metrics, the engineer checked the usual suspects. These are the other common causes of a "restart every N hours" pattern.',
    nodes: [
      { id: 'cache', label: 'unbounded caches', sub: 'map keyed by request' },
      { id: 'tl', label: 'ThreadLocals', sub: 'never removed' },
      { id: 'session', label: 'HTTP sessions', sub: 'created by mistake, long timeout' },
      { id: 'plans', label: 'query or regex', sub: 'compiled per request and kept' },
      HEAP,
    ],
    steps: [
      { node: 'cache', text: 'Maps used as caches with request-specific keys grow without bound.' },
      { node: 'tl', text: 'ThreadLocals on pooled threads keep their values between requests.' },
      { node: 'session', text: 'A stateless API that accidentally creates sessions keeps one per caller until timeout.' },
      { node: 'plans', text: 'Building SQL or patterns with literal values instead of parameters can grow internal caches.' },
      { node: 'heap', text: 'All of them show the same rising floor. The histogram or heap dump tells you which one it is.' },
    ],
    outcome: { text: 'Same symptom, several causes', ok: true, facts: [['Common thread', 'unbounded per-request state'], ['Decide with', 'histogram or dump']] },
    code: `jcmd <pid> GC.class_histogram | head -25   # run twice, compare`,
  },
];

export const lesson = {
  prefix: 'sx',
  description: 'Production incident: Spring Boot service OOM every six hours. Rising heap floor after GC, comparing class histograms, high-cardinality Micrometer tags from URIs built without templates, MeterFilter limits, mitigation by rollback or controlled restarts, and other per-request leaks.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Micrometer'],
  basics: {
    what: [
      'An OutOfMemoryError on a regular schedule means something grows with every request and is never released. The interval is just heap size divided by the leak rate.',
      'A surprisingly common cause in Spring services is metrics: a tag whose values are unbounded, like an account id, creates a new meter for every value.',
    ],
    how: [
      'Confirm the pattern: heap used after GC (the live set) rises steadily between restarts.',
      'Take two class histograms (jcmd GC.class_histogram) some time apart and see which classes grow.',
      'Metrics tags must come from small, fixed sets: HTTP method, status, URI template, outcome. Never ids, emails or raw paths.',
      'Spring\'s HTTP client metrics use the URI template as the uri tag. Building the URI by concatenation loses the template.',
      'Mitigate first (roll back, or controlled restarts), keep the evidence, then fix and add a guard rail.',
    ],
    terms: [
      ['Live set', 'Heap still used right after a GC.'],
      ['Class histogram', 'Count and size of live objects per class.'],
      ['Meter', 'One metric time series, e.g. a timer with tags.'],
      ['Cardinality', 'Number of distinct values a tag can take.'],
      ['URI template', 'Path with placeholders, like /accounts/{id}.'],
      ['MeterFilter', 'Micrometer hook to rename, limit or deny meters.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// good: template preserved, one meter for all accounts
Account a = restClient.get()
    .uri("/accounts/{id}", accountId)
    .retrieve()
    .body(Account.class);`,
    },
    readMore: [
      { title: 'Metrics in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/actuator/metrics.html', note: 'Spring Boot reference: supported metrics and HTTP client tags' },
      { title: 'Micrometer meter filters', url: 'https://docs.micrometer.io/micrometer/reference/concepts/meter-filters.html', note: 'Micrometer docs: maximumAllowableTags and deny filters' },
      { title: 'The jcmd command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html', note: 'Java SE 25: GC.class_histogram and GC.heap_dump' },
    ],
  },
  sayIt: 'For an OOM every few hours, I first confirm a rising live set after GC, which means per-request state is being kept. I take two class histograms an hour apart; in our case the fastest-growing classes were Micrometer meter ids and tags. A release had changed RestClient calls from a URI template to string concatenation, so the uri tag held every account id and the registry created a new timer per customer. We mitigated by rolling back, kept one heap dump, then restored templates, added a MeterFilter that caps uri tag values, and a test asserting the meter count stays bounded. I also keep a short list of other usual causes: unbounded caches, ThreadLocals in pooled threads, accidental sessions, and SQL or patterns built with literal values.',
  demoTitle: 'Replay the incident',
  demoIntro: 'Step through the investigation from symptom to cause to a fix that stays fixed.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'OOM every six hours scenarios'),
  code: [
    {
      label: 'Tags',
      note: 'A tag value set must be small and known in advance.',
      bad: { title: 'Unbounded tag', code: `Counter.builder("payments.created")
    .tag("customer", customerId)       // millions of values
    .register(registry).increment();` },
      good: { title: 'Bounded tags', code: `Counter.builder("payments.created")
    .tag("channel", channel.name())    // WEB, APP, API
    .tag("currency", currency)         // a few dozen
    .register(registry).increment();
// per-customer detail belongs in logs or traces, not metrics` },
    },
    {
      label: 'Regression test',
      code: `@Test
void accountCallsShareOneTimer(@Autowired MeterRegistry registry) {
    for (long id = 1; id <= 500; id++) client.account(id);
    assertThat(registry.find("http.client.requests").timers()).hasSize(1);
}`,
    },
    {
      label: 'Postmortem summary',
      lang: 'text',
      code: `Impact      account-service OOM every ~6 h, ~300 failed requests per restart, 3 days
Cause       URI built by concatenation -> uri tag per account -> unbounded meters
Detection   late: no alert on live-set growth; noticed from restarts
Fixes       URI templates; MeterFilter cap on uri tag; test on meter count
Follow-ups  alert on jvm_gc_live_data_size slope; review new tags in code review`,
    },
  ],
  misconceptions: [
    { wrong: 'Regular OOMs mean the heap is too small.', right: 'A steady climb means a leak. A bigger heap only stretches the interval.' },
    { wrong: 'Metrics are free.', right: 'Each meter with histograms costs memory in the app and series in the monitoring system.' },
    { wrong: 'Tags are a good place for ids.', right: 'Ids belong in logs and traces. Tags must have low cardinality.' },
    { wrong: 'Scheduled restarts fixed it.', right: 'They only hide it until traffic grows.' },
  ],
  followUps: [
    { q: 'How would you alert on this earlier?', a: 'Alert on the slope of the live set after GC (for example jvm_gc_live_data_size over hours), and on the number of meters or series per service.' },
    { q: 'Why does Spring use the URI template as the tag?', a: 'Because the template has a small, fixed set of values, while the expanded URI includes ids and query values.' },
    { q: 'How do you find per-customer latency without tags?', a: 'Use tracing and logs with the customer id, and sample; metrics answer aggregate questions.' },
    { q: 'What if a library creates high-cardinality meters?', a: 'Use MeterFilter to remove the tag (ignoreTags) or cap its values, and report the issue upstream.' },
  ],
  review: [
    {
      title: 'Restart every six hours after a release',
      brief: 'Pods hit OutOfMemoryError about six hours after each start. The only change was a new client for the core-banking API.',
      evidence: [
        { label: 'CoreBankingClient.java (new)', code: `Account account(long id) {
    return restClient.get().uri("/accounts/" + id).retrieve().body(Account.class);
}` },
        { label: 'Prometheus', lang: 'text', code: `count(http_client_requests_seconds_count{service="account-service"})
Mon: 42     Wed: 1,840,551` },
        { label: 'Histogram growth (1 h)', lang: 'text', code: `+701,000 io.micrometer.core.instrument.Meter$Id
+2,100,000 io.micrometer.core.instrument.ImmutableTag` },
      ],
      diagnosis: {
        prompt: 'What is growing?',
        options: [
          { text: 'Micrometer meters: building the URI by concatenation makes the uri tag the full path, so every account id creates a new timer that is kept for the process lifetime.', points: 50, why: 'Right. Series count went from 42 to 1.8 million.' },
          { text: 'Hibernate\'s session cache.', points: 5, why: 'The growing classes are meter ids and tags.' },
          { text: 'HTTP connection pool leak.', points: 10, why: 'Connections are not in the histogram growth.' },
          { text: 'Account objects cached in memory.', points: 10, why: 'Account is not among the growing classes.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Use uri("/accounts/{id}", id), add a MeterFilter capping uri tag values, add a test that many ids produce one timer, and alert on live-set slope.', points: 50, why: 'Best. Fixes the cause and guards against repeats.' },
          { text: 'Turn off HTTP client metrics.', points: 15, why: 'Removes useful latency data.' },
          { text: 'Raise heap to 8 GB.', points: 5, why: 'Restarts every day instead of every six hours.' },
          { text: 'Restart pods every four hours.', points: 10, why: 'Mitigation only.' },
        ],
      },
      explain: 'Metrics tags must have bounded values; URI templates keep them bounded.',
    },
    {
      title: 'Monitoring bill triples',
      brief: 'The observability vendor\'s bill tripled and Prometheus scrapes of the payments service time out. Heap use is also creeping up.',
      evidence: [
        { label: 'PaymentMetrics.java', code: `registry.timer("payment.latency",
    "merchant", merchantId,
    "customer", customerId,
    "status", status).record(duration);` },
        { label: 'Scrape', lang: 'text', code: `payment_latency_seconds_bucket ... 9.4 million series
scrape duration: 48 s (timeout 30 s)` },
      ],
      diagnosis: {
        prompt: 'Why did series explode?',
        options: [
          { text: 'Tags include merchantId and customerId, whose combinations are effectively unbounded; each combination is a separate timer with its own buckets.', points: 50, why: 'Right. Cardinality is the product of all tag values.' },
          { text: 'The scrape interval is too short.', points: 10, why: 'Frequency does not create series.' },
          { text: 'Histogram buckets are too fine.', points: 15, why: 'Multiplies the cost, but the root is the tags.' },
          { text: 'Prometheus is under-provisioned.', points: 5, why: 'It is being flooded.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Remove customer and merchant tags, keep status and a bounded merchant tier, and put per-merchant and per-customer detail in traces and logs.', points: 50, why: 'Best. Metrics stay cheap and still answer aggregate questions.' },
          { text: 'Sample 10% of payments.', points: 10, why: 'Same cardinality, less accuracy.' },
          { text: 'Raise the scrape timeout.', points: 5, why: 'Hides the cost.' },
          { text: 'Drop histograms only.', points: 20, why: 'Reduces size but series count is still unbounded.' },
        ],
      },
      explain: 'Cardinality multiplies across tags. Keep each tag small.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
