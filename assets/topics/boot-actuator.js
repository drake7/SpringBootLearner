// Spring Boot: Actuator. The demo follows a request to an actuator endpoint through exposure, access,
// health aggregation and sanitization, and shows the probe setup that causes restart storms.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const MGMT = { id: 'mgmt', lane: 'side', label: 'management.* settings', sub: 'exposure · access · show-details' };

const SCENARIOS = [
  {
    id: 'exposure', label: 'Endpoint not exposed',
    intro: 'spring-boot-starter-actuator was just added. Someone calls GET /actuator/env.',
    nodes: [
      { id: 'req', label: 'GET /actuator/env' },
      { id: 'exp', label: 'web exposure', sub: 'include = health' },
      { id: 'resp', label: '404 Not Found' },
      { id: 'fix', label: 'include: health,info,env', sub: 'and secure it' },
      MGMT,
    ],
    steps: [
      { node: 'req', text: 'The env endpoint exists in the app, but that does not mean it is reachable over HTTP.' },
      { node: 'exp', text: 'By default only health is exposed over HTTP and JMX.', kind: 'warn' },
      { node: 'resp', text: 'env is not exposed, so there is no web mapping for it: 404.', kind: 'bad' },
      { node: 'mgmt', text: 'Exposure is a list you control. exclude wins over include, and * means all.', kind: 'tx' },
      { node: 'fix', text: 'Expose only what you need, and protect everything except health with Spring Security.', kind: 'ok' },
    ],
    outcome: { text: '404 Not Found', ok: false, facts: [['Default web exposure', 'health'], ['Property', 'management.endpoints.web.exposure.include']] },
    code: `management:
  endpoints:
    web:
      exposure:
        include: health,info,prometheus   # never "*" on a public port`,
  },
  {
    id: 'details', label: 'Health shows only UP',
    intro: 'The app has a database and disk space checks. The load balancer calls GET /actuator/health with default settings.',
    nodes: [
      { id: 'req', label: 'GET /actuator/health' },
      { id: 'ind', label: 'health indicators', sub: 'db: UP · diskSpace: UP' },
      { id: 'agg', label: 'aggregate', sub: 'worst status wins' },
      { id: 'resp', label: '200', sub: '{"status":"UP"}' },
      MGMT,
    ],
    steps: [
      { node: 'req', text: 'An anonymous caller asks for health.' },
      { node: 'ind', text: 'Each health indicator runs: the database answers a validation query, disk space is above the threshold.', kind: 'ok' },
      { node: 'agg', text: 'The statuses are combined. All are UP, so the result is UP.', kind: 'ok' },
      { node: 'mgmt', text: 'show-details and show-components default to never, so the components are hidden.', kind: 'tx' },
      { node: 'resp', text: 'The response is only {"status":"UP"}. Use when-authorized to show details to operators.', kind: 'ok' },
    ],
    outcome: { text: '{"status":"UP"}', ok: true, facts: [['show-details default', 'never'], ['Options', 'never · when-authorized · always']] },
    code: `management:
  endpoint:
    health:
      show-details: when-authorized
      roles: OPS`,
  },
  {
    id: 'down', label: 'Database down',
    intro: 'The database stops answering. The load balancer keeps calling GET /actuator/health.',
    nodes: [
      { id: 'ind', label: 'health indicators', sub: 'db: DOWN · diskSpace: UP' },
      { id: 'agg', label: 'aggregate', sub: 'DOWN beats UP' },
      { id: 'map', label: 'status → HTTP', sub: 'DOWN → 503' },
      { id: 'lb', label: 'load balancer', sub: 'stops routing here' },
      MGMT,
    ],
    steps: [
      { node: 'ind', text: 'The db indicator cannot get a connection and reports DOWN.', kind: 'bad' },
      { node: 'agg', text: 'Statuses are sorted by severity and the first one wins: DOWN.', kind: 'warn' },
      { node: 'map', text: 'DOWN and OUT_OF_SERVICE map to HTTP 503. UP and UNKNOWN map to 200.', kind: 'bad' },
      { node: 'lb', text: 'The load balancer sees 503 and takes the instance out of rotation.', kind: 'ok' },
      { node: 'mgmt', text: 'Fine for a readiness check. Whether the database belongs in liveness is a different question (next scenario).', kind: 'tx' },
    ],
    outcome: { text: '503 Service Unavailable', ok: false, facts: [['Status order', 'DOWN, OUT_OF_SERVICE, UP, UNKNOWN'], ['Custom mapping', 'replaces the default DOWN and OUT_OF_SERVICE mappings']] },
    code: `HTTP/1.1 503 Service Unavailable
{ "status": "DOWN" }`,
  },
  {
    id: 'liveness', label: 'Database in the liveness probe',
    intro: 'Kubernetes uses /actuator/health/liveness. The team added the db indicator to the liveness group. The shared database has a 2-minute outage.',
    nodes: [
      { id: 'db', label: 'database outage' },
      { id: 'live', label: 'liveness group', sub: 'livenessState + db' },
      { id: 'k8s', label: 'kubelet', sub: 'liveness failed' },
      { id: 'restart', label: 'restart every pod', sub: 'nothing fixed' },
      MGMT,
    ],
    steps: [
      { node: 'db', text: 'The database is unreachable for every pod at the same moment.', kind: 'bad' },
      { node: 'live', text: 'Because db is part of the liveness group, liveness reports DOWN on all pods.', kind: 'bad' },
      { node: 'k8s', text: 'Kubernetes reads a failed liveness probe as "this process is broken".', kind: 'warn' },
      { node: 'restart', text: 'It restarts every pod. They come back, the database is still down, and they are restarted again.', kind: 'bad' },
      { node: 'mgmt', text: 'Liveness should only say whether this process itself is stuck. Put external systems in readiness, if anywhere.', kind: 'tx' },
    ],
    outcome: { text: 'Every pod restarted', ok: false, facts: [['Liveness', 'internal state only'], ['Readiness', 'dependencies the app needs']] },
    code: `management:
  endpoint:
    health:
      group:
        liveness:
          include: livenessState          # not db
        readiness:
          include: readinessState,db`,
  },
  {
    id: 'secrets', label: 'env endpoint and secrets',
    intro: 'An operator exposes env to debug a property and calls GET /actuator/env/spring.datasource.password.',
    nodes: [
      { id: 'req', label: 'GET /actuator/env/...password' },
      { id: 'find', label: 'property sources', sub: 'value found' },
      { id: 'san', label: 'sanitize', sub: 'show-values = never' },
      { id: 'resp', label: 'response', sub: '"value": "******"' },
      MGMT,
    ],
    steps: [
      { node: 'req', text: 'The env endpoint is exposed and the caller is authenticated.' },
      { node: 'find', text: 'The endpoint finds the key and shows which property source supplied it.', kind: 'ok' },
      { node: 'san', text: 'By default every value in env and configprops is replaced by ******.', kind: 'ok' },
      { node: 'resp', text: 'The caller sees where the value came from, but not the value.', kind: 'ok' },
      { node: 'mgmt', text: 'show-values can be when-authorized for a specific role. Setting it to always leaks secrets to anyone who can call it.', kind: 'tx' },
    ],
    outcome: { text: 'Values masked: ******', ok: true, facts: [['Property', 'management.endpoint.env.show-values'], ['Also masked', 'configprops, quartz']] },
    code: `management:
  endpoint:
    env:
      show-values: when-authorized
      roles: ADMIN`,
  },
  {
    id: 'port', label: 'Separate management port',
    intro: 'management.server.port=8081. The public ingress only routes to port 8080. A user tries https://shop.example/actuator/prometheus.',
    nodes: [
      { id: 'user', label: 'internet request', sub: ':8080/actuator/...' },
      { id: 'app', label: 'app port 8080', sub: 'no actuator here' },
      { id: 'mport', label: 'management port 8081', sub: 'cluster only' },
      { id: 'scrape', label: 'Prometheus scrape', sub: 'pod-ip:8081' },
      MGMT,
    ],
    steps: [
      { node: 'user', text: 'The request reaches the public port.' },
      { node: 'app', text: 'With a separate management port, actuator endpoints are not mapped on 8080 at all: 404.', kind: 'ok' },
      { node: 'mgmt', text: 'management.server.port moves every actuator endpoint to its own server.', kind: 'tx' },
      { node: 'mport', text: 'Port 8081 is only reachable inside the cluster.', kind: 'ok' },
      { node: 'scrape', text: 'Prometheus and the kubelet probes use 8081 directly.', kind: 'ok' },
    ],
    outcome: { text: 'Actuator only on 8081', ok: true, facts: [['Disable HTTP endpoints', 'management.server.port=-1'], ['Still needed', 'network policy or security on 8081']] },
    code: `management:
  server:
    port: 8081
  endpoints:
    web:
      exposure:
        include: health,prometheus`,
  },
];

export const lesson = {
  prefix: 'at',
  description: 'Spring Boot Actuator explained: endpoint exposure and access, health indicators and groups, liveness and readiness probes, status to HTTP mapping, sanitized env values, a separate management port, and Micrometer metrics.',
  versions: ['Spring Boot 4.x', 'Micrometer', 'Java 25'],
  basics: {
    what: [
      'Actuator adds production endpoints to a Spring Boot app: health, info, metrics, Prometheus scraping, environment and configuration views, loggers, thread dumps and more. You add spring-boot-starter-actuator and they are available under /actuator.',
      'They answer the questions operations ask: is the app up, is it ready for traffic, what is it doing, and how is it configured.',
    ],
    how: [
      'An endpoint must be both accessible and exposed to be reachable. By default only health is exposed, over HTTP and JMX. You choose more with management.endpoints.web.exposure.include.',
      'Access is controlled per endpoint with management.endpoint.<id>.access (none, read-only or unrestricted). shutdown and heapdump are not accessible by default.',
      'The health endpoint runs every HealthIndicator, sorts the statuses by severity, and returns the worst one. DOWN and OUT_OF_SERVICE map to HTTP 503, everything else to 200.',
      'Health groups give separate views. Boot provides liveness and readiness at /actuator/health/liveness and /actuator/health/readiness for Kubernetes probes.',
      'Metrics come from Micrometer. Add a registry such as micrometer-registry-prometheus and Boot configures it; the prometheus endpoint then serves the scrape format.',
    ],
    terms: [
      ['Exposure', 'Whether an endpoint is reachable over a technology (web or JMX). Default: only health.'],
      ['HealthIndicator', 'A bean that reports one component\'s health, such as db or diskSpace. Write your own by implementing health().'],
      ['Health group', 'A named subset of indicators, served at /actuator/health/<group>.'],
      ['Liveness', 'Is this process working, or should it be restarted? Internal state only.'],
      ['Readiness', 'Can this instance take traffic right now? A failing readiness takes it out of the load balancer without restarting it.'],
      ['Sanitization', 'env and configprops show ****** instead of values unless show-values allows it.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// build.gradle
implementation 'org.springframework.boot:spring-boot-starter-actuator'
runtimeOnly 'io.micrometer:micrometer-registry-prometheus'

# application.yml
management:
  endpoints.web.exposure.include: health,info,prometheus
  endpoint.health.probes.enabled: true

@Component
class PaymentGatewayHealthIndicator implements HealthIndicator {
    public Health health() {
        return gateway.ping()
            ? Health.up().build()
            : Health.down().withDetail("gateway", "no response").build();
    }
}`,
    },
    readMore: [
      { title: 'Actuator endpoints', url: 'https://docs.spring.io/spring-boot/reference/actuator/endpoints.html', note: 'Spring Boot reference: exposure, access, health, sanitization' },
      { title: 'Monitoring over HTTP', url: 'https://docs.spring.io/spring-boot/reference/actuator/monitoring.html', note: 'Spring Boot reference: base path, management port' },
      { title: 'Metrics', url: 'https://docs.spring.io/spring-boot/reference/actuator/metrics.html', note: 'Spring Boot reference: Micrometer registries and built-in metrics' },
    ],
  },
  sayIt: 'Actuator gives a Spring Boot app production endpoints. Only health is exposed by default; I expose the few I need, such as health, info and prometheus, secure the rest, and often move them to a separate management port. Health aggregates indicators and returns the worst status, with DOWN mapped to 503. For Kubernetes I use the liveness and readiness groups, keep liveness to the process\'s own state so a database outage does not restart every pod, and let readiness take the instance out of rotation instead. Metrics go through Micrometer, for example http.server.requests scraped by Prometheus.',
  demoTitle: 'Follow a request to /actuator',
  demoIntro: 'Pick a scenario and step through exposure, health aggregation, probes and sanitization.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Actuator scenarios'),
  code: [
    {
      label: 'Exposure',
      note: 'Exposing everything on the public port hands out heap dumps, environment and thread dumps.',
      bad: { title: 'Everything, on the app port', code: `management:
  endpoints:
    web:
      exposure:
        include: "*"
  endpoint:
    env:
      show-values: always` },
      good: { title: 'A short list, on its own port', code: `management:
  server:
    port: 8081
  endpoints:
    web:
      exposure:
        include: health,info,prometheus
  endpoint:
    health:
      show-details: when-authorized
      probes:
        enabled: true` },
    },
    {
      label: 'Probes',
      note: 'A dependency in liveness turns a dependency outage into a restart storm.',
      bad: { title: 'Database in liveness', code: `management.endpoint.health.group.liveness.include=livenessState,db

# Kubernetes
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8081 }` },
      good: { title: 'Dependencies in readiness only', code: `management.endpoint.health.group.liveness.include=livenessState
management.endpoint.health.group.readiness.include=readinessState,db

livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8081 }
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8081 }` },
    },
    {
      label: 'Custom endpoint and metric',
      lang: 'java',
      code: `@Component
@Endpoint(id = "featureflags")
class FeatureFlagsEndpoint {
    @ReadOperation                                  // GET /actuator/featureflags
    Map<String, Boolean> flags() { return flags.all(); }

    @WriteOperation                                 // POST, needs unrestricted access
    void set(@Selector String name, boolean on) { flags.set(name, on); }
}

@Service
class Checkout {
    private final Counter failed;
    Checkout(MeterRegistry registry) {
        failed = Counter.builder("checkout.failed")
            .tag("reason", "payment")
            .register(registry);
    }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'Adding the actuator starter exposes all endpoints over HTTP.', right: 'Only health is exposed by default. Every other endpoint has to be included explicitly.' },
    { wrong: 'The health endpoint shows the status of each component by default.', right: 'show-details and show-components default to never, so anonymous callers only see the overall status.' },
    { wrong: 'Liveness should check the database, so a broken app is restarted.', right: 'Restarting does not fix a database outage. All pods fail together and are restarted in a loop. Liveness covers the process itself; dependencies belong in readiness at most.' },
    { wrong: 'The env endpoint shows secrets in plain text.', right: 'Values in env and configprops are masked as ****** by default. The danger is changing show-values to always.' },
    { wrong: 'A health status of DOWN still returns HTTP 200.', right: 'DOWN and OUT_OF_SERVICE map to 503 by default, which is what load balancers and probes react to.' },
  ],
  followUps: [
    { q: 'How do you secure actuator endpoints?', a: 'Expose only what is needed, put them on a management port that is not public, and add a SecurityFilterChain that allows /actuator/health and requires a role for everything else, using EndpointRequest.toAnyEndpoint() to match them.' },
    { q: 'How do you change a log level in production without a restart?', a: 'Expose the loggers endpoint and POST {"configuredLevel":"DEBUG"} to /actuator/loggers/com.acme.orders. Remember to set it back, and protect the endpoint because it allows writes.' },
    { q: 'How do you write a health check for an external service?', a: 'Implement HealthIndicator, keep the check fast with a short timeout, and decide which group it belongs to. If the app can still serve some requests without it, consider reporting it as a detail rather than DOWN.' },
    { q: 'What does http.server.requests give you?', a: 'A timer per request, tagged with method, uri template, status, outcome and exception. From it you get request rate, error rate and latency percentiles per endpoint, the basis of most dashboards and alerts.' },
    { q: 'When does readiness switch to ACCEPTING_TRAFFIC?', a: 'After ApplicationReadyEvent, so after all runners have finished. During graceful shutdown it switches to REFUSING_TRAFFIC, so the load balancer stops sending new requests first.' },
  ],
  quiz: [
    {
      q: 'Which endpoints are exposed over HTTP by default?',
      options: ['All of them', 'Only health', 'health and info', 'None'],
      answer: 1,
      explain: 'Only health is exposed over HTTP and JMX until you include more.',
    },
    {
      q: 'The db indicator reports DOWN and everything else is UP. What does GET /actuator/health return?',
      options: ['200 with status UP', '200 with status DOWN', '500 Internal Server Error', '503 with status DOWN'],
      answer: 3,
      explain: 'The worst status wins, and DOWN maps to 503.',
    },
    {
      q: 'Where should a check of a shared database go for Kubernetes?',
      options: ['Readiness, if the app cannot serve without it', 'Liveness', 'Both liveness and readiness', 'The startup probe only'],
      answer: 0,
      explain: 'Readiness takes the instance out of traffic without restarting it. Liveness failures restart pods, which does not help.',
    },
    {
      q: 'What is shown for spring.datasource.password at /actuator/env by default?',
      options: ['The real value', 'Nothing, the key is removed', '******', 'A hash of the value'],
      answer: 2,
      explain: 'Values are sanitized by default. show-values controls this.',
    },
    {
      q: 'What do you need for /actuator/prometheus to work?',
      options: ['Nothing, it is built in and exposed', 'micrometer-registry-prometheus on the classpath and prometheus in the exposure list', 'A Prometheus server inside the app', 'spring-boot-starter-prometheus'],
      answer: 1,
      explain: 'The registry dependency enables the endpoint, and exposure makes it reachable over HTTP.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
