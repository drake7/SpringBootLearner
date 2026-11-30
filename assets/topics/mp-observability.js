// Microservices: observability with Micrometer in Spring Boot. The demo follows a request through
// metrics, traces and logs, and shows what goes wrong: broken propagation, high-cardinality tags,
// averages that hide slow requests, and sampling.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const OBS = { id: 'obs', lane: 'side', label: 'Micrometer', sub: 'one Observation, metrics and spans' };

const SCENARIOS = [
  {
    id: 'trace', label: 'One trace, three services',
    intro: 'A checkout request goes gateway → orders → payments. All three use Spring Boot with Micrometer Tracing and the auto-configured RestClient.Builder.',
    nodes: [
      { id: 'gw', label: 'gateway', sub: 'starts trace abc123' },
      { id: 'orders', label: 'orders', sub: 'child span' },
      { id: 'pay', label: 'payments', sub: 'child span, 1.8 s' },
      { id: 'view', label: 'trace view', sub: 'where the time went' },
      OBS,
    ],
    steps: [
      { node: 'gw', text: 'The gateway creates a trace id and a first span for the incoming request.' },
      { node: 'orders', text: 'The outgoing call carries the trace context in a header (for example the W3C traceparent header). Orders continues the same trace with a child span.' },
      { node: 'pay', text: 'Orders calls payments the same way. Each span records its start, duration and tags.' },
      { node: 'view', text: 'The tracing backend joins the spans into one timeline: of the 2.1 s, 1.8 s were spent in payments.', kind: 'ok' },
      { node: 'obs', text: 'Spring instruments incoming requests and clients built from the auto-configured builders with Observations, which produce both timers and spans.', kind: 'tx' },
    ],
    outcome: { text: 'One trace, three services', ok: true, facts: [['Trace id', 'shared by all spans of a request'], ['Span', 'one unit of work, with timing']] },
    code: `<!-- OpenTelemetry tracing with OTLP export -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-opentelemetry</artifactId>
</dependency>

management.tracing.sampling.probability: 1.0      # keep every trace (dev)`,
  },
  {
    id: 'broken', label: 'Client built by hand',
    intro: 'Same chain, but orders creates its payments client with RestClient.create(...) instead of the injected builder.',
    nodes: [
      { id: 'gw', label: 'gateway', sub: 'trace abc123' },
      { id: 'orders', label: 'orders', sub: 'trace abc123' },
      { id: 'nohdr', label: 'no trace header', sub: 'plain client' },
      { id: 'pay', label: 'payments', sub: 'new trace f00d99' },
      OBS,
    ],
    steps: [
      { node: 'gw', text: 'The trace starts at the gateway as before.' },
      { node: 'orders', text: 'Orders joins it, because incoming requests are instrumented automatically.' },
      { node: 'nohdr', text: 'The hand-built client has no observation support, so no trace header is sent.', kind: 'bad' },
      { node: 'pay', text: 'Payments starts a brand-new trace. In the trace view, checkout seems to end in orders, and the slow part is in a different trace.', kind: 'bad' },
      { node: 'obs', text: 'Build HTTP clients from the auto-configured RestClient.Builder or WebClient.Builder, so propagation is added for you.', kind: 'tx' },
    ],
    outcome: { text: 'Trace breaks at payments', ok: false, facts: [['Cause', 'client not from the Boot builder'], ['Fix', 'inject RestClient.Builder']] },
    code: `// Breaks propagation
RestClient payments = RestClient.create("http://payments");

// Propagates trace context
@Bean
RestClient payments(RestClient.Builder builder) {
    return builder.baseUrl("http://payments").build();
}`,
  },
  {
    id: 'logs', label: 'Logs with trace ids',
    intro: 'A customer reports a failed checkout. Support has the trace id from the error page. Logs from all services go to one log store.',
    nodes: [
      { id: 'report', label: 'error page', sub: 'shows trace abc123' },
      { id: 'search', label: 'search logs', sub: 'traceId = abc123' },
      { id: 'lines', label: '14 log lines', sub: 'from 3 services' },
      { id: 'cause', label: 'root cause', sub: 'card declined, retried' },
      OBS,
    ],
    steps: [
      { node: 'report', text: 'The error response includes the trace id, so the customer can quote it.' },
      { node: 'search', text: 'With Micrometer Tracing, Spring Boot puts the trace and span ids into the logging context and the default log pattern.' },
      { node: 'lines', text: 'One search returns every log line written for that request, across all services, in order.', kind: 'ok' },
      { node: 'cause', text: 'The lines show the card was declined and then retried by mistake.', kind: 'ok' },
      { node: 'obs', text: 'Metrics say something is wrong, traces say where, and logs say why. The trace id links all three.', kind: 'tx' },
    ],
    outcome: { text: 'All log lines for one request found', ok: true, facts: [['Log fields', 'traceId and spanId'], ['Tip', 'return the trace id in error responses']] },
    code: `2026-11-30T10:04:05.120Z  INFO [orders,abc123,7f1e] c.a.o.CheckoutService : placing order 5512
2026-11-30T10:04:06.930Z  WARN [payments,abc123,9b20] c.a.p.CardService    : declined: insufficient funds`,
  },
  {
    id: 'cardinality', label: 'A tag per user',
    intro: 'To see slow customers, a developer adds the user id as a tag on a checkout timer. There are 2 million users. Metrics are scraped by Prometheus.',
    nodes: [
      { id: 'tag', label: 'tag userId', sub: 'on a timer' },
      { id: 'series', label: '1 series per value', sub: 'per pod, per bucket' },
      { id: 'explode', label: 'millions of series', sub: 'Prometheus memory climbs' },
      { id: 'right', label: 'userId on the span', sub: 'not on the metric' },
      OBS,
    ],
    steps: [
      { node: 'tag', text: 'Every distinct combination of tag values becomes a separate time series.' },
      { node: 'series', text: 'Each new user creates new series on every pod, and histograms multiply that by the number of buckets.', kind: 'warn' },
      { node: 'explode', text: 'The metric store fills with millions of series. Queries slow down and memory runs out; the app\'s own heap grows too.', kind: 'bad' },
      { node: 'right', text: 'Keep metric tags to small, fixed sets (status, method, URI template). Put ids on spans and logs, where each value is just data.', kind: 'ok' },
      { node: 'obs', text: 'Observations split this for you: low-cardinality key values go to metrics and spans, high-cardinality ones only to spans.', kind: 'tx' },
    ],
    outcome: { text: 'Millions of time series', ok: false, facts: [['Rule', 'bounded tag values on metrics'], ['Ids go to', 'spans and logs']] },
    code: `Observation.createNotStarted("checkout", registry)
    .lowCardinalityKeyValue("payment.method", method)   // card, wallet, …: metrics + spans
    .highCardinalityKeyValue("user.id", userId)         // spans only
    .observe(() -> checkout.run(cart));`,
  },
  {
    id: 'average', label: 'Average latency',
    intro: 'The dashboard shows the average checkout latency: 120 ms, well within target. Customers complain that checkout is often slow.',
    nodes: [
      { id: 'avg', label: 'average 120 ms', sub: 'looks fine' },
      { id: 'dist', label: 'real distribution', sub: '97% fast, 3% very slow' },
      { id: 'hist', label: 'histogram', sub: 'percentiles per URI' },
      { id: 'p99', label: 'p99 = 4 s', sub: 'the real problem' },
      OBS,
    ],
    steps: [
      { node: 'avg', text: 'An average mixes many fast requests with a few very slow ones.', kind: 'warn' },
      { node: 'dist', text: 'Most checkouts take 30 ms; 3% wait for a lock and take about 4 s. The average hides them.', kind: 'bad' },
      { node: 'hist', text: 'With a histogram, the backend can compute percentiles across all pods.' },
      { node: 'p99', text: 'The 99th percentile is 4 s: one in a hundred checkouts is very slow. That is the number to alert on.', kind: 'ok' },
      { node: 'obs', text: 'http.server.requests is a timer. Publish a histogram and alert on high percentiles and error rates, not averages.', kind: 'tx' },
    ],
    outcome: { text: 'p99 of 4 s hidden by a 120 ms average', ok: false, facts: [['Watch', 'p95 and p99, error rate'], ['Across pods', 'histograms, not pre-computed percentiles']] },
    code: `management:
  metrics:
    distribution:
      percentiles-histogram:
        http.server.requests: true

# PromQL: p99 over all pods
histogram_quantile(0.99, sum by (le, uri) (rate(http_server_requests_seconds_bucket[5m])))`,
  },
  {
    id: 'sampling', label: 'Sampling',
    intro: 'Production uses the default tracing settings. A customer quotes the trace id of a failed checkout, but the tracing backend has no such trace.',
    nodes: [
      { id: 'req', label: 'request', sub: 'trace id created' },
      { id: 'decide', label: 'sampled? 10%', sub: 'this one: no' },
      { id: 'missing', label: 'no spans exported', sub: 'logs still have the id' },
      { id: 'tune', label: 'choose a rate', sub: 'or keep errors' },
      OBS,
    ],
    steps: [
      { node: 'req', text: 'Every request gets a trace id, which also appears in the logs.' },
      { node: 'decide', text: 'By default Spring Boot samples only 10% of requests, to avoid overwhelming the trace backend.', kind: 'warn' },
      { node: 'missing', text: 'This request was not sampled, so its spans were never exported. The logs, with the trace id, are still there.', kind: 'bad' },
      { node: 'tune', text: 'Set the probability for your traffic and budget, or use tail-based sampling in a collector to keep all slow and failed traces.', kind: 'ok' },
      { node: 'obs', text: 'Metrics are not sampled: every request is counted, whatever the trace sampling.', kind: 'tx' },
    ],
    outcome: { text: '90% of traces not kept', ok: false, facts: [['Default', '10% (sampling.probability 0.1)'], ['Better', 'tail sampling for errors in a collector']] },
    code: `management.tracing.sampling.probability: 0.2

# OpenTelemetry Collector: keep every error trace, sample the rest
#   processors: tail_sampling with a status_code policy`,
  },
];

export const lesson = {
  prefix: 'ob',
  description: 'Observability for Spring Boot microservices: Micrometer metrics, Observations, distributed tracing with OpenTelemetry, trace context propagation, trace ids in logs, metric cardinality, percentiles and histograms, and trace sampling.',
  versions: ['Spring Boot 4.x', 'Micrometer', 'OpenTelemetry'],
  basics: {
    what: [
      'Observability means you can tell what a running system is doing from the outside. In practice it rests on three signals: metrics (numbers over time), traces (the path and timing of one request across services) and logs (events with details).',
      'Spring Boot uses Micrometer for all of this. One Observation of a piece of work, such as an HTTP request, produces a timer metric and a trace span, and puts the trace id into the logs.',
    ],
    how: [
      'With Actuator, Spring Boot records metrics such as http.server.requests (count, duration, status, URI) and JVM, pool and cache metrics, and exports them, for example to Prometheus.',
      'Add a tracer (OpenTelemetry or Brave) and every incoming request starts or continues a trace. Clients built from the auto-configured builders send the trace context to the next service.',
      'Trace and span ids are added to log lines, so a trace id leads to every log line of a request.',
      'Metric tags must have a small, fixed set of values. User ids, order ids and raw URLs belong on spans and logs, not on metrics.',
      'Latency is judged by percentiles (p95, p99) from histograms, not averages. Traces are sampled (10% by default); metrics count every request.',
    ],
    terms: [
      ['Metric', 'A number measured over time, such as request count or latency, with tags.'],
      ['Trace', 'All the spans of one request across services, sharing one trace id.'],
      ['Span', 'One timed unit of work inside a trace, such as an HTTP call or a query.'],
      ['Propagation', 'Passing the trace context to the next service, usually in a header.'],
      ['Cardinality', 'How many distinct values a tag can have. High cardinality explodes the number of time series.'],
      ['p99', 'The latency that 99% of requests are faster than.'],
      ['Sampling', 'Keeping only some traces to limit cost.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// Custom observation: a timer and a span from one call
@Service
class Checkout {
    private final ObservationRegistry registry;
    Checkout(ObservationRegistry registry) { this.registry = registry; }

    Receipt run(Cart cart) {
        return Observation.createNotStarted("checkout", registry)
            .lowCardinalityKeyValue("payment.method", cart.method())
            .highCardinalityKeyValue("cart.id", cart.id())
            .observe(() -> doCheckout(cart));
    }
}

# application.yaml
management:
  endpoints.web.exposure.include: health,prometheus
  tracing.sampling.probability: 0.1`,
    },
    readMore: [
      { title: 'Observability', url: 'https://docs.spring.io/spring-boot/reference/actuator/observability.html', note: 'Spring Boot reference: Observations and the ObservationRegistry' },
      { title: 'Tracing', url: 'https://docs.spring.io/spring-boot/reference/actuator/tracing.html', note: 'Spring Boot reference: tracers, sampling, propagation, log correlation' },
      { title: 'Metrics', url: 'https://docs.spring.io/spring-boot/reference/actuator/metrics.html', note: 'Spring Boot reference: supported metrics and exporters' },
      { title: 'Micrometer documentation', url: 'https://docs.micrometer.io/micrometer/reference/', note: 'Micrometer: meters, tags and histograms' },
    ],
  },
  sayIt: 'I use metrics to know something is wrong, traces to see where, and logs to see why. Spring Boot does most of it through Micrometer: an Observation around each request produces a timer like http.server.requests and a trace span, and the trace id goes into every log line. Traces only connect across services if the context is propagated, so I build clients from the auto-configured builders. On metrics I keep tags low-cardinality and put ids on spans instead, and I alert on percentiles and error rates from histograms, never on averages. Traces are sampled, 10% by default, so for errors I prefer tail sampling in a collector.',
  demoTitle: 'Follow the signals',
  demoIntro: 'Pick a scenario and step through how a request shows up in metrics, traces and logs, and where the picture goes wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Observability scenarios'),
  code: [
    {
      label: 'Tags',
      note: 'Every distinct tag combination is a separate time series.',
      bad: { title: 'Unbounded tags', code: `Timer.builder("checkout")
    .tag("user", userId)          // millions of values
    .tag("path", request.getRequestURI())   // /orders/5512, /orders/5513, …
    .register(registry);` },
      good: { title: 'Bounded tags', code: `Timer.builder("checkout")
    .tag("payment.method", method)          // a handful of values
    .tag("outcome", ok ? "success" : "failure")
    .register(registry);
// ids go on the span: highCardinalityKeyValue("user.id", userId)` },
    },
    {
      label: 'Clients',
      note: 'Only clients built from Boot\'s builders propagate the trace and record client metrics.',
      bad: { title: 'Hand-built client', code: `RestClient client = RestClient.create("http://inventory");` },
      good: { title: 'From the builder', code: `@Bean
RestClient inventory(RestClient.Builder builder) {
    return builder.baseUrl("http://inventory").build();
}
// adds http.client.requests metrics and trace headers` },
    },
    {
      label: 'Alerts',
      lang: 'text',
      code: `Golden signals per service
  traffic      rate(http_server_requests_seconds_count[5m])
  errors       share of status=5xx
  latency      p99 from http_server_requests_seconds_bucket
  saturation   hikaricp_connections_pending, jvm memory, CPU, Kafka lag

Alert on symptoms users feel (errors, p99), page on SLO burn,
and use traces and logs to find the cause.`,
    },
  ],
  misconceptions: [
    { wrong: 'Average latency tells you how fast the service is.', right: 'Averages hide the slow tail. Use p95 and p99 from histograms.' },
    { wrong: 'Adding ids as metric tags makes debugging easier.', right: 'It creates a time series per value and can take down the metrics system. Ids belong on spans and logs.' },
    { wrong: 'Tracing works across services once the dependency is added.', right: 'Only if the context is propagated. Clients built by hand, thread pools and messaging need instrumentation too.' },
    { wrong: 'Every request has a trace in the backend.', right: 'By default only 10% are sampled. The trace id still appears in logs for every request.' },
    { wrong: 'Percentiles from each pod can be averaged.', right: 'Percentiles cannot be combined. Publish histograms and compute percentiles in the backend across all pods.' },
  ],
  followUps: [
    { q: 'What is the difference between monitoring and observability?', a: 'Monitoring checks known questions, such as "is the error rate above 1%". Observability is being able to answer new questions about unexpected behavior from the data you already collect, usually by moving between metrics, traces and logs.' },
    { q: 'What is a Micrometer Observation?', a: 'An API for timing a piece of work once and letting handlers turn it into metrics, spans and log context. Spring uses it for HTTP servers and clients, data access and messaging, and you can create your own with the ObservationRegistry.' },
    { q: 'How does trace context get through Kafka?', a: 'Spring Kafka can add the trace context to record headers when sending and continue the trace when receiving, once observation is enabled on the template and the listener container.' },
    { q: 'Head-based or tail-based sampling?', a: 'Head-based decides at the start of a request, which is cheap but can drop the rare failing request. Tail-based decides after seeing the whole trace, usually in a collector, so it can keep every error or slow trace.' },
    { q: 'What are SLOs and error budgets?', a: 'An SLO is a target such as 99.9% of checkouts succeed in under 1 s over 30 days. The error budget is the 0.1% allowed to fail. Alerting on how fast the budget is being used catches real problems without paging for every blip.' },
  ],
  quiz: [
    {
      q: 'Orders and payments both have tracing, but every trace stops at orders. What is the most likely cause?',
      options: ['Sampling is set to 10%', 'Orders builds its payments client by hand instead of from the auto-configured builder', 'Payments has no Actuator', 'The log pattern is wrong'],
      answer: 1,
      explain: 'Propagation is added to clients built from Boot\'s builders. A hand-built client sends no trace header, so payments starts a new trace.',
    },
    {
      q: 'Which value is safe to use as a metric tag?',
      options: ['The user id', 'The full request URL', 'The order id', 'The HTTP status code'],
      answer: 3,
      explain: 'Status codes have a small, fixed set of values. Ids and raw URLs create a new time series for each value.',
    },
    {
      q: 'What fraction of requests does Spring Boot sample for tracing by default?',
      options: ['10%', '1%', '100%', 'None until configured'],
      answer: 0,
      explain: 'The default sampling probability is 0.1. Set management.tracing.sampling.probability to change it.',
    },
    {
      q: 'Average latency is 120 ms but users complain about slow checkouts. What should you look at?',
      options: ['The minimum latency', 'Request count', 'p99 latency from a histogram', 'JVM uptime'],
      answer: 2,
      explain: 'A few very slow requests barely move the average. High percentiles show them.',
    },
    {
      q: 'In an Observation, where does a highCardinalityKeyValue end up?',
      options: ['In metrics only', 'In spans only, not in metrics', 'Nowhere unless sampled', 'In both metrics and spans'],
      answer: 1,
      explain: 'Low-cardinality values go to metrics and spans; high-cardinality values are kept off metrics so they cannot explode the number of series.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
