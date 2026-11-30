// Microservices: the circuit breaker. The demo walks the breaker through its states (CLOSED, OPEN,
// HALF_OPEN) and shows the settings that decide when it opens, including the defaults that surprise
// people: slow calls, low traffic, and which exceptions count as failures.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CB = { id: 'cb', lane: 'side', label: 'CircuitBreaker', sub: 'CLOSED → OPEN → HALF_OPEN' };

const SCENARIOS = [
  {
    id: 'closed', label: 'Closed: counting',
    intro: 'Orders calls the pricing service through a circuit breaker with a count-based sliding window of the last 100 calls and a failure rate threshold of 50%.',
    nodes: [
      { id: 'call', label: 'pricing call', sub: 'through the breaker' },
      { id: 'pass', label: 'CLOSED', sub: 'call allowed' },
      { id: 'record', label: 'result recorded', sub: 'success or failure' },
      { id: 'rate', label: 'failure rate 4%', sub: 'below 50%' },
      CB,
    ],
    steps: [
      { node: 'call', text: 'Each call to pricing goes through the circuit breaker first.' },
      { node: 'pass', text: 'In the CLOSED state every call is let through to pricing.', kind: 'ok' },
      { node: 'record', text: 'The outcome is added to the sliding window: success, failure (an exception) or slow call.' },
      { node: 'rate', text: '4 of the last 100 calls failed. That is far below the threshold, so nothing changes.', kind: 'ok' },
      { node: 'cb', text: 'CLOSED is normal operation. The breaker only watches and counts.', kind: 'tx' },
    ],
    outcome: { text: 'Calls pass, failures counted', ok: true, facts: [['Window', 'last 100 calls (default)'], ['Threshold', '50% failures (default)']] },
    code: `resilience4j:
  circuitbreaker:
    instances:
      pricing:
        sliding-window-type: COUNT_BASED
        sliding-window-size: 100
        failure-rate-threshold: 50`,
  },
  {
    id: 'open', label: 'Opening',
    intro: 'Pricing starts failing. Within the window, 60 of the last 100 calls throw exceptions.',
    nodes: [
      { id: 'fail', label: 'failures pile up', sub: '60 of 100' },
      { id: 'trip', label: 'OPEN', sub: '60% ≥ 50%' },
      { id: 'reject', label: 'CallNotPermittedException', sub: 'no call is made' },
      { id: 'fallback', label: 'fallback', sub: 'last known price' },
      CB,
    ],
    steps: [
      { node: 'fail', text: 'Pricing returns errors and timeouts. Each one is recorded as a failure.', kind: 'warn' },
      { node: 'trip', text: 'Once at least the minimum number of calls is recorded and the failure rate reaches 50%, the breaker moves to OPEN.', kind: 'bad' },
      { node: 'reject', text: 'While OPEN, calls are rejected straight away with CallNotPermittedException. Pricing gets no traffic, which gives it room to recover.', kind: 'warn' },
      { node: 'fallback', text: 'The caller answers from a fallback, here a cached price, in microseconds instead of waiting for a timeout.', kind: 'ok' },
      { node: 'cb', text: 'OPEN protects both sides: the caller keeps its threads and the failing service gets a break.', kind: 'tx' },
    ],
    outcome: { text: 'Calls rejected in microseconds', ok: true, facts: [['Exception', 'CallNotPermittedException'], ['Stays open', '60 s (waitDurationInOpenState default)']] },
    code: `@CircuitBreaker(name = "pricing", fallbackMethod = "cachedPrice")
public Price price(String sku) {
    return pricingClient.price(sku);
}

// Same parameters plus the exception
Price cachedPrice(String sku, Throwable t) {
    return priceCache.lastKnown(sku);
}`,
  },
  {
    id: 'halfopen', label: 'Half-open: trying again',
    intro: 'The breaker has been OPEN for 60 s. Pricing has been fixed in the meantime.',
    nodes: [
      { id: 'wait', label: 'after 60 s', sub: 'waitDurationInOpenState' },
      { id: 'half', label: 'HALF_OPEN', sub: '10 trial calls allowed' },
      { id: 'trial', label: 'trial calls', sub: '10 of 10 succeed' },
      { id: 'close', label: 'CLOSED', sub: 'normal traffic again' },
      CB,
    ],
    steps: [
      { node: 'wait', text: 'The open period ends. By default the breaker moves on when the next call arrives; it can also be set to switch automatically.' },
      { node: 'half', text: 'In HALF_OPEN a small number of calls (10 by default) are let through as a test. Others are still rejected.', kind: 'warn' },
      { node: 'trial', text: 'The trial calls succeed, so the failure rate of the trial is below the threshold.', kind: 'ok' },
      { node: 'close', text: 'The breaker closes and all traffic flows again. Had the trial failed, it would have gone back to OPEN for another 60 s.', kind: 'ok' },
      { node: 'cb', text: 'HALF_OPEN tests recovery with a few calls instead of sending the full load at a service that may still be broken.', kind: 'tx' },
    ],
    outcome: { text: 'Back to CLOSED after 10 good trial calls', ok: true, facts: [['Trial calls', '10 (default)'], ['Trial fails', 'back to OPEN']] },
    code: `resilience4j.circuitbreaker.instances.pricing:
  wait-duration-in-open-state: 30s
  permitted-number-of-calls-in-half-open-state: 5
  automatic-transition-from-open-to-half-open-enabled: true`,
  },
  {
    id: 'slow', label: 'Slow, not failing',
    intro: 'Pricing does not fail. It answers every call correctly in 8 seconds. The read timeout is 10 s. The breaker uses the default slow call settings.',
    nodes: [
      { id: 'calls', label: 'every call 8 s', sub: 'all succeed' },
      { id: 'count', label: 'not slow by default', sub: 'threshold is 60 s' },
      { id: 'threads', label: 'threads held', sub: 'breaker stays CLOSED' },
      { id: 'tuned', label: 'slow threshold 2 s', sub: 'opens at 50% slow' },
      CB,
    ],
    steps: [
      { node: 'calls', text: 'Every call returns a correct price, just very slowly.', kind: 'warn' },
      { node: 'count', text: 'The default slowCallDurationThreshold is 60 s, so an 8 s call counts as a normal success.', kind: 'warn' },
      { node: 'threads', text: 'Nothing is recorded as bad, the breaker stays CLOSED, and every request holds a thread for 8 seconds.', kind: 'bad' },
      { node: 'tuned', text: 'With slowCallDurationThreshold at 2 s and slowCallRateThreshold at 50%, the breaker opens when half the calls are slow.', kind: 'ok' },
      { node: 'cb', text: 'A breaker can open on slow calls as well as on failures, but only if you set a threshold that means something for your service.', kind: 'tx' },
    ],
    outcome: { text: 'Opens on slow calls, not just errors', ok: true, facts: [['slowCallDurationThreshold', '60 s default'], ['slowCallRateThreshold', '100% default']] },
    code: `resilience4j.circuitbreaker.instances.pricing:
  slow-call-duration-threshold: 2s
  slow-call-rate-threshold: 50`,
  },
  {
    id: 'lowtraffic', label: 'Low traffic',
    intro: 'An internal admin service calls a reporting API about 20 times an hour. The reporting API is down. The breaker uses the default minimumNumberOfCalls.',
    nodes: [
      { id: 'few', label: '20 calls an hour', sub: 'all fail' },
      { id: 'min', label: 'minimum 100 calls', sub: 'rate not calculated yet' },
      { id: 'never', label: 'stays CLOSED', sub: 'for about 5 hours' },
      { id: 'fix', label: 'time-based window', sub: 'minimum 5 calls' },
      CB,
    ],
    steps: [
      { node: 'few', text: 'Every call fails, but there are not many of them.', kind: 'warn' },
      { node: 'min', text: 'The breaker does not calculate a failure rate until it has seen minimumNumberOfCalls, which is 100 by default.', kind: 'warn' },
      { node: 'never', text: 'At 20 calls an hour that takes about five hours. Every call until then waits for its full timeout.', kind: 'bad' },
      { node: 'fix', text: 'For low traffic, use a time-based window (for example the last 60 seconds) with a small minimum such as 5 calls.', kind: 'ok' },
      { node: 'cb', text: 'Size the window and the minimum for the traffic each dependency really gets.', kind: 'tx' },
    ],
    outcome: { text: 'Never opens at low traffic', ok: false, facts: [['minimumNumberOfCalls', '100 default'], ['Fix', 'TIME_BASED window, small minimum']] },
    code: `resilience4j.circuitbreaker.instances.reports:
  sliding-window-type: TIME_BASED
  sliding-window-size: 60          # seconds
  minimum-number-of-calls: 5`,
  },
  {
    id: 'clienterr', label: '404s open the breaker',
    intro: 'A bot requests prices for thousands of SKUs that do not exist. Pricing correctly answers 404, which the client turns into HttpClientErrorException. All exceptions count as failures by default.',
    nodes: [
      { id: 'bot', label: 'bot traffic', sub: 'unknown SKUs' },
      { id: 'nf', label: '404 Not Found', sub: 'pricing is healthy' },
      { id: 'opened', label: 'OPEN', sub: 'failures > 50%' },
      { id: 'users', label: 'real users', sub: 'get fallback prices' },
      CB,
    ],
    steps: [
      { node: 'bot', text: 'Most traffic in the window now comes from the bot.' },
      { node: 'nf', text: 'Pricing works fine and says these SKUs do not exist. The client throws an exception for each 404.', kind: 'warn' },
      { node: 'opened', text: 'Every exception is recorded as a failure by default, so the failure rate passes 50% and the breaker opens.', kind: 'bad' },
      { node: 'users', text: 'Real customers now see cached or missing prices because of the bot, while pricing is perfectly healthy.', kind: 'bad' },
      { node: 'cb', text: 'Count only failures that say the dependency is unhealthy: timeouts, connection errors, 5xx. Ignore client errors.', kind: 'tx' },
    ],
    outcome: { text: 'Breaker opened by 404s', ok: false, facts: [['Default', 'every exception is a failure'], ['Fix', 'ignore-exceptions: client errors']] },
    code: `resilience4j.circuitbreaker.instances.pricing:
  record-exceptions:
    - org.springframework.web.client.HttpServerErrorException
    - org.springframework.web.client.ResourceAccessException
  ignore-exceptions:
    - org.springframework.web.client.HttpClientErrorException`,
  },
];

export const lesson = {
  prefix: 'cb',
  description: 'The circuit breaker pattern with Resilience4j in Spring Boot: CLOSED, OPEN and HALF_OPEN, sliding windows, failure and slow call thresholds, minimum number of calls, fallbacks, which exceptions to record, and how breakers combine with timeouts and retries.',
  versions: ['Spring Boot 4.x', 'Resilience4j 2'],
  basics: {
    what: [
      'A circuit breaker sits in front of calls to a dependency and stops making those calls when most of them fail. Instead of waiting for timeouts again and again, callers get an immediate error or a fallback.',
      'It protects your service (threads are not tied up waiting) and the dependency (it gets fewer calls while it recovers). It then tests, with a few calls, whether the dependency is back.',
    ],
    how: [
      'CLOSED: calls pass through and their outcomes are recorded in a sliding window, either the last N calls or the last N seconds.',
      'When the window has at least minimumNumberOfCalls and the failure rate (or the slow call rate) reaches its threshold, the breaker moves to OPEN.',
      'OPEN: calls are rejected immediately with CallNotPermittedException, and a fallback can answer instead. After waitDurationInOpenState it moves to HALF_OPEN.',
      'HALF_OPEN: a few trial calls are let through. If they succeed, it goes back to CLOSED; if they fail, back to OPEN.',
      'Each dependency, and often each important operation, gets its own breaker instance, so one failing endpoint does not block the others.',
    ],
    terms: [
      ['CLOSED', 'Normal state. Calls pass through and are counted.'],
      ['OPEN', 'Calls are rejected at once without calling the dependency.'],
      ['HALF_OPEN', 'A few trial calls decide whether to close or open again.'],
      ['Sliding window', 'The recent calls used to compute rates: count-based (last 100 calls by default) or time-based (last N seconds).'],
      ['minimumNumberOfCalls', 'Calls needed before any rate is calculated. Default 100.'],
      ['Slow call', 'A call that takes longer than slowCallDurationThreshold (60 s by default). Can open the breaker even when it succeeds.'],
      ['Fallback', 'The answer you give instead: cached data, a default, or a clear error.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// With the Resilience4j Spring Boot starter on the classpath
@CircuitBreaker(name = "pricing", fallbackMethod = "cachedPrice")
public Price price(String sku) {
    return pricingClient.price(sku);        // client has its own timeouts
}

Price cachedPrice(String sku, Throwable t) {
    return priceCache.lastKnown(sku);
}

# application.yaml
resilience4j.circuitbreaker.instances.pricing:
  failure-rate-threshold: 50
  slow-call-duration-threshold: 2s
  slow-call-rate-threshold: 50
  minimum-number-of-calls: 20
  wait-duration-in-open-state: 30s`,
    },
    readMore: [
      { title: 'Resilience4j CircuitBreaker', url: 'https://resilience4j.readme.io/docs/circuitbreaker', note: 'Resilience4j docs: states, sliding windows, every setting with its default' },
      { title: 'Resilience4j Retry', url: 'https://resilience4j.readme.io/docs/retry', note: 'Resilience4j docs: combining retries with a breaker' },
      { title: 'Resilience features', url: 'https://docs.spring.io/spring-framework/reference/core/resilience.html', note: 'Spring Framework reference: built-in @Retryable and @ConcurrencyLimit' },
    ],
  },
  sayIt: 'A circuit breaker records the outcome of calls to a dependency in a sliding window. When enough calls have been seen and the failure rate or slow call rate passes a threshold, it opens, and calls fail immediately with a fallback instead of waiting for timeouts. After a wait it goes half-open and lets a few trial calls decide whether to close again. In Resilience4j I tune the defaults: the slow call threshold is 60 seconds, the minimum is 100 calls, and every exception counts as a failure, so I set a real slow threshold, size the window for the traffic, and record only server errors and timeouts. The breaker sits outside the retry and always next to proper timeouts.',
  demoTitle: 'Follow the breaker',
  demoIntro: 'Pick a scenario and step through how the breaker counts calls, opens, tests recovery, and where its defaults catch people out.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Circuit breaker scenarios'),
  code: [
    {
      label: 'Fallback',
      note: 'A fallback should be honest and cheap. Do not call another slow service from it.',
      bad: { title: 'Fallback that hides everything', code: `Price fallback(String sku, Throwable t) {
    return Price.ZERO;      // free products during an outage
}` },
      good: { title: 'Safe answer, by exception type', code: `Price fallback(String sku, CallNotPermittedException e) {
    return priceCache.lastKnown(sku);   // breaker open: serve cached data
}

Price fallback(String sku, Exception e) {
    throw new PriceUnavailableException(sku, e);  // let checkout refuse clearly
}` },
    },
    {
      label: 'Order of decorators',
      note: 'By default the retry wraps the breaker, so the breaker records every attempt and stops further attempts once it opens.',
      bad: { title: 'Retry around everything, no timeout', code: `// Each "attempt" waits the client's default timeout,
// and retries continue against an open breaker's fallback` },
      good: { title: 'Timeout, retry, breaker', code: `// Resilience4j's default aspect order (outermost first):
// Retry( CircuitBreaker( RateLimiter( TimeLimiter( Bulkhead( call )))))
//
// Each attempt is a call the breaker records. Once it opens,
// further attempts fail with CallNotPermittedException,
// so do not retry on that exception.
resilience4j.retry.instances.pricing:
  ignore-exceptions:
    - io.github.resilience4j.circuitbreaker.CallNotPermittedException` },
    },
    {
      label: 'States',
      lang: 'text',
      code: `             failure or slow rate ≥ threshold
   CLOSED  ───────────────────────────────▶  OPEN
     ▲                                         │
     │ trial calls succeed                     │ after waitDurationInOpenState
     │                                         ▼
     └─────────────────────────────────  HALF_OPEN
                  trial calls fail  ──▶  back to OPEN

Special states: DISABLED (always allow), FORCED_OPEN (always reject),
METRICS_ONLY (record, never open)`,
    },
  ],
  misconceptions: [
    { wrong: 'A circuit breaker replaces timeouts.', right: 'It only counts what calls report. Without a timeout, a hung call never finishes, so it is never recorded and the breaker never opens.' },
    { wrong: 'The defaults are fine for most services.', right: 'A 60 s slow call threshold and a minimum of 100 calls mean slow or low-traffic dependencies may never trip the breaker. Tune per dependency.' },
    { wrong: 'Every exception should count as a failure.', right: 'A 404 or a validation error says the request was wrong, not that the service is down. Record only timeouts, connection errors and 5xx.' },
    { wrong: 'One breaker per service is enough.', right: 'If one slow endpoint shares a breaker with a fast one, both get blocked. Use separate instances per dependency and per important operation.' },
    { wrong: 'An open breaker means the problem is solved.', right: 'It limits the damage. Users still get fallbacks, so alert on state changes and fix the cause.' },
  ],
  followUps: [
    { q: 'How do you choose the thresholds?', a: 'From the dependency\'s normal behavior: a slow call threshold above its usual p99, a failure rate that normal blips do not reach, and a window and minimum that fill within a minute or so at real traffic. Then watch state transitions in metrics.' },
    { q: 'What is a good fallback?', a: 'Cached or stale data, a default that is safe for the business, a reduced feature, or a fast, clear error. Never one that silently does something wrong, such as a zero price, and never one that calls another fragile service.' },
    { q: 'How is a breaker different from a retry?', a: 'A retry tries again because the failure might be brief. A breaker stops trying because the failure looks lasting. They work together: retries for blips, the breaker to stop retrying a dead dependency.' },
    { q: 'What happens with many pods?', a: 'Each pod has its own breaker and opens on its own observations. That is usually fine; with low traffic per pod, use a time-based window so each pod has enough data.' },
    { q: 'How do you monitor breakers?', a: 'Resilience4j publishes Micrometer metrics such as state, failure rate and not-permitted calls. Alert on transitions to OPEN and expose the state on the Actuator health endpoint if needed.' },
  ],
  review: [
    {
      title: 'Checkout crawled for an hour, breaker stayed closed',
      brief: 'The pricing service had a database problem and answered every call correctly but in 6 to 9 seconds. Checkout latency went from 300 ms to 9 s. The circuit breaker never opened.',
      evidence: [
        { label: 'application.yaml', lang: 'yaml', code: `resilience4j.circuitbreaker.instances.pricing:
  failure-rate-threshold: 50
# read timeout on the pricing client: 10 s` },
        { label: 'Breaker metrics', lang: 'text', code: `state CLOSED   failure rate 0.4%   slow call rate 0%   calls 48,000` },
        { label: 'Pricing latency', lang: 'text', code: `p50 7.1 s   p99 8.9 s   errors 0.4%` },
      ],
      diagnosis: {
        prompt: 'Why did the breaker not open?',
        options: [
          { text: 'Calls were slow but successful. The default slow call threshold is 60 s, so 8 s calls counted as normal successes, and the failure rate stayed tiny.', points: 50, why: 'Right. The slow call rate of 0% gives it away.' },
          { text: 'The sliding window is too small.', points: 10, why: '48,000 calls were recorded. There was enough data.' },
          { text: 'Breakers only open on exceptions.', points: 20, why: 'Resilience4j can open on slow calls too, if the threshold is set.' },
          { text: 'The 10 s read timeout should be longer.', points: 0, why: 'A longer timeout would make checkout even slower.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Set slowCallDurationThreshold near pricing\'s normal p99 (for example 1 s) and slowCallRateThreshold to 50, lower the read timeout to about 2 s, and serve cached prices from the fallback.', points: 50, why: 'Best. The breaker now reacts to slowness, and calls are bounded either way.' },
          { text: 'Lower the failure rate threshold to 10%.', points: 10, why: 'There were almost no failures to count.' },
          { text: 'Lower the read timeout to 2 s only.', points: 35, why: 'Calls now time out and are recorded as failures, so the breaker opens. Configuring slow calls catches it earlier.' },
          { text: 'Add more checkout pods.', points: 5, why: 'Every pod waits on the same slow service.' },
        ],
      },
      explain: 'Slow is the new down. Give the breaker a slow call threshold that matches the dependency, and keep timeouts short.',
    },
    {
      title: 'Customers saw cached prices while pricing was healthy',
      brief: 'For 20 minutes, product pages showed "price may be out of date". The pricing team saw no errors on their side. A partner was running a catalog sync that requested many retired SKUs.',
      evidence: [
        { label: 'PricingClient.java', code: `@CircuitBreaker(name = "pricing", fallbackMethod = "cached")
public Price price(String sku) {
  return rest.get().uri("/prices/{sku}", sku).retrieve().body(Price.class);
}` },
        { label: 'Client log', lang: 'log', code: `HttpClientErrorException$NotFound: 404 Not Found on GET /prices/SKU-00172
CircuitBreaker 'pricing' changed state from CLOSED to OPEN` },
        { label: 'application.yaml', lang: 'yaml', code: `resilience4j.circuitbreaker.instances.pricing:
  failure-rate-threshold: 50
  # record-exceptions / ignore-exceptions not set` },
      ],
      diagnosis: {
        prompt: 'Why did the breaker open?',
        options: [
          { text: 'By default every exception is recorded as a failure. The partner\'s 404s (HttpClientErrorException) pushed the failure rate over 50%, although pricing was healthy.', points: 50, why: 'Right. The log shows 404s right before the state change.' },
          { text: 'Pricing was failing and its team missed it.', points: 5, why: 'Pricing answered every request correctly, with 404 for unknown SKUs.' },
          { text: 'The failure rate threshold is too low.', points: 20, why: 'A higher threshold delays it, but 404s still count as failures.' },
          { text: 'The breaker should be per SKU.', points: 10, why: 'Far too many breakers, and the real issue is what counts as a failure.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Ignore HttpClientErrorException and record only server errors and connection or timeout errors, and map 404 to "no price" in the client.', points: 50, why: 'Best. The breaker now measures the health of pricing, not the quality of requests.' },
          { text: 'Block the partner.', points: 15, why: 'Ends this incident, but any caller with bad SKUs can trigger it again.' },
          { text: 'Raise minimumNumberOfCalls to 1,000.', points: 10, why: 'Takes longer to trip, still trips on 404s.' },
          { text: 'Remove the circuit breaker.', points: 0, why: 'Loses protection against real outages.' },
        ],
      },
      explain: 'A breaker should count failures that mean the dependency is unhealthy. Client errors are the caller\'s problem.',
    },
    {
      title: 'Price lookups blocked because reports were slow',
      brief: 'The pricing service has a fast /prices endpoint and a slow /reports export. During month-end, reports timed out, and soon product pages also fell back to cached prices.',
      evidence: [
        { label: 'PricingClient.java', code: `@CircuitBreaker(name = "pricing", fallbackMethod = "cachedPrice")
public Price price(String sku) { ... }            // ~20 ms

@CircuitBreaker(name = "pricing", fallbackMethod = "noReport")
public Report monthlyReport(YearMonth m) { ... } // 5-40 s` },
        { label: 'Breaker events', lang: 'log', code: `CircuitBreaker 'pricing' recorded a failure: ReadTimeout on /reports/2026-11
CircuitBreaker 'pricing' changed state from CLOSED to OPEN
CircuitBreaker 'pricing' rejected call to price(): CallNotPermittedException` },
      ],
      diagnosis: {
        prompt: 'What is the cause?',
        options: [
          { text: 'Both methods share one breaker instance named "pricing". Report timeouts opened it, and the open breaker then rejected the healthy price calls too.', points: 50, why: 'Right. The same name means the same state.' },
          { text: 'The pricing service was down.', points: 10, why: 'Only the report endpoint was slow; /prices was fine.' },
          { text: 'The report timeout is too short.', points: 25, why: 'A longer timeout reduces report failures, but the shared breaker remains the real problem.' },
          { text: 'Fallback methods cannot be shared.', points: 5, why: 'They are not shared here; the breaker is.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Give each operation its own breaker instance (pricing-prices, pricing-reports) with settings that fit it, and its own bulkhead for the slow report call.', points: 50, why: 'Best. A failing report export can no longer block price lookups.' },
          { text: 'Remove the breaker from reports.', points: 25, why: 'Price lookups are safe again, but report calls lose protection.' },
          { text: 'Raise the failure threshold to 90%.', points: 10, why: 'Still one shared state for very different endpoints.' },
          { text: 'Run reports at night.', points: 20, why: 'Avoids the overlap, but the coupling stays.' },
        ],
      },
      explain: 'A breaker instance is a shared state. Separate operations with different health and latency need separate breakers.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
