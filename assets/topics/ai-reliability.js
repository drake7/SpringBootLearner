// AI engineering: timeouts, rate limits, refusals, fallbacks and degraded modes.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CORE = { id: 'core', lane: 'side', label: 'Dispute process', sub: 'must work without AI' };

const SCENARIOS = [
  {
    id: 'down', label: 'The model is down',
    intro: 'The API returns 529 (overloaded) for 20 minutes. New disputes keep coming in.',
    nodes: [
      { id: 'call', label: 'model call', sub: '529' },
      { id: 'retry', label: 'two retries', sub: 'with growing waits' },
      { id: 'open', label: 'circuit breaker opens', sub: 'stop asking' },
      { id: 'manual', label: 'manual form', sub: 'category left empty' },
      CORE,
    ],
    steps: [
      { node: 'call', text: 'The call fails.' },
      { node: 'retry', text: 'The SDK tries again with short waits. That is enough for a brief problem.' },
      { node: 'open', text: 'After several failures the breaker stops the calls, so requests do not pile up.' },
      { node: 'core', text: 'The dispute is saved anyway. This never depended on the model.', kind: 'tx' },
      { node: 'manual', text: 'Staff choose the category by hand, as they did last year. A job fills in the rest later.', kind: 'ok' },
    ],
    outcome: { text: 'Slower work, no lost disputes', ok: true, facts: [['Rule', 'save first, enrich later'], ['Plan', 'a mode without AI, tested']] },
  },
  {
    id: 'limit', label: 'Rate limit',
    intro: 'At 09:00 a job sends 5,000 letters for analysis. The customer chat uses the same account.',
    nodes: [
      { id: 'job', label: 'import job', sub: '5,000 calls at once' },
      { id: 'r429', label: '429', sub: 'too many requests' },
      { id: 'chat', label: 'customer chat', sub: 'gets 429 too' },
      { id: 'fix', label: 'separate limits', sub: 'chat first' },
      CORE,
    ],
    steps: [
      { node: 'job', text: 'All the calls start in the same minute.', kind: 'warn' },
      { node: 'r429', text: 'The limit applies to the whole organisation, not to one feature.' },
      { node: 'chat', text: 'Customers see errors because of a background job.', kind: 'bad' },
      { node: 'fix', text: 'Use the batch API for the job, and give each workspace its own limit.' },
      { node: 'core', text: 'Your limits decide who waits: the job, never the customer.', kind: 'tx' },
    ],
    outcome: { text: 'A background job blocked the customers', ok: false, facts: [['Fix', 'batch for jobs, a limit per workspace'], ['On 429', 'wait as long as retry-after says']] },
  },
  {
    id: 'refuse', label: 'The model declines',
    intro: 'A customer describes a scam in detail. The response has the stop reason refusal.',
    nodes: [
      { id: 'msg', label: 'scam report', sub: 'with details' },
      { id: 'ref', label: 'refusal', sub: 'HTTP 200' },
      { id: 'code', label: 'check stop reason' },
      { id: 'person', label: 'person takes over' },
      CORE,
    ],
    steps: [
      { node: 'msg', text: 'The text contains the instructions of the scammer.' },
      { node: 'ref', text: 'A safety check stops the answer. This can also happen with a harmless request.', kind: 'warn' },
      { node: 'code', text: 'The code sees "refusal" and does not read the content.' },
      { node: 'person', text: 'The case goes to a person, or to a fallback model that was tested.', kind: 'ok' },
      { node: 'core', text: 'The report is saved as usual.', kind: 'tx' },
    ],
    outcome: { text: 'Handled like any other result', ok: true, facts: [['Do not', 'show an empty reply'], ['Track', 'the refusal rate per feature']] },
  },
  {
    id: 'bad', label: 'It answers, but worse',
    intro: 'After a model change the share of corrected drafts goes from 8% to 21%. There are no errors.',
    nodes: [
      { id: 'green', label: 'all dashboards green', sub: 'no errors, fast' },
      { id: 'corr', label: 'corrections 21%', sub: 'was 8%' },
      { id: 'flag', label: 'switch back', sub: 'one setting' },
      { id: 'learn', label: 'new test examples' },
      CORE,
    ],
    steps: [
      { node: 'green', text: 'Normal monitoring only sees status codes and time.', kind: 'warn' },
      { node: 'corr', text: 'A quality number shows the problem: people rewrite more drafts.' },
      { node: 'flag', text: 'The model name is a setting, so going back takes a minute.', kind: 'ok' },
      { node: 'core', text: 'People were checking the drafts, so no wrong letter was sent.', kind: 'tx' },
      { node: 'learn', text: 'The corrected drafts become new examples in the test set.' },
    ],
    outcome: { text: 'Found by a quality number', ok: true, facts: [['Alert on', 'corrections, refusals, "unclear"'], ['Roll back', 'model and prompt together']] },
  },
];

export const lesson = {
  prefix: 'airel',
  description: 'Keep a product working when the model is slow, limited, refusing or worse than yesterday: timeouts, retries, 429 and 529, fallbacks, quality alerts and a mode without AI.',
  versions: ['anthropic-java 3.24', 'Resilience4j'],
  basics: {
    what: [
      'A model API is a remote dependency. It can be slow, limited or unavailable, like any other.',
      'It also has two failures of its own: it can decline to answer, and it can answer badly while everything looks healthy.',
    ],
    how: [
      'Decide what the product does without AI, and test that mode.',
      'Save the business data before you call the model.',
      'Set a timeout that fits the user. Retry only errors that can go away.',
      'Use a circuit breaker and a limit on calls in progress.',
      'Treat a refusal, a cut-off and a schema failure as normal results with a path of their own.',
      'Alert on quality numbers as well as on errors.',
    ],
    terms: [
      ['429', 'You are over your limit. Wait as long as retry-after says.'],
      ['529', 'The API is overloaded for everyone.'],
      ['Refusal', 'The model declines. It arrives as HTTP 200 with a stop reason.'],
      ['Fallback', 'What you use when the first choice fails: another model, or no AI.'],
      ['Degraded mode', 'The product works with fewer features.'],
      ['Bulkhead', 'A limit that stops one feature from using all the capacity.'],
    ],
    example: {
      title: 'What to retry', lang: 'text',
      code: `400  bad request        do not retry, fix the code
401  bad key            do not retry, alert
429  over the limit     retry after the time in retry-after
500  server error       retry, a few times
529  overloaded         retry, a few times
200 + refusal           do not repeat it, use the fallback
200 + max_tokens        treat as incomplete`,
    },
    readMore: [
      { title: 'Errors', url: 'https://platform.claude.com/docs/en/api/errors', note: 'Claude docs: codes and SDK retries' },
      { title: 'Rate limits', url: 'https://platform.claude.com/docs/en/api/rate-limits', note: 'Claude docs' },
      { title: 'Resilience4j circuit breaker', url: 'https://resilience4j.readme.io/docs/circuitbreaker', note: 'official docs' },
    ],
  },
  sayIt: 'The first question I ask is what the product does when the model is not there. The business record is saved first, and AI only adds to it, so an outage means slower work and not lost work. Around the call I put a timeout, the few retries of the SDK, a circuit breaker and a limit per feature. Batch jobs never share a limit with customers. Refusals and cut-off answers are normal results with their own path. And because a model can get worse without any error, I alert on how often people correct it, and I can switch back with one setting.',
  demoTitle: 'Four bad days',
  demoIntro: 'An outage, a rate limit, a refusal and a silent loss of quality.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Reliability scenarios'),
  code: [
    {
      label: 'Save first, then ask',
      bad: { title: 'No model, no dispute', code: `public void submit(String message) {
    Triage t = triage.classify(message);      // throws when the API is down
    disputes.save(new Dispute(message, t.category()));
}` },
      good: { title: 'AI only adds to it', code: `public void submit(String message) {
    Dispute d = disputes.save(Dispute.unsorted(message));
    events.publish(new DisputeCreated(d.id()));      // outbox, same transaction
}
// A listener asks the model and fills in the category.
// If that fails, the dispute stays in the manual queue.` },
    },
    {
      label: 'One result type',
      note: 'The caller has to handle each case, and the compiler checks it.',
      code: `sealed interface Outcome {
    record Ok(Triage triage) implements Outcome {}
    record NeedsPerson(String why) implements Outcome {}
}

Outcome tryTriage(String message) {
    try {
        return new Outcome.Ok(triage.classify(message));
    } catch (UnusableAnswerException e) {      // refusal, cut-off, schema
        return new Outcome.NeedsPerson("stop reason " + e.reason());
    } catch (CallNotPermittedException e) {    // circuit breaker is open
        return new Outcome.NeedsPerson("AI is paused");
    } catch (AnthropicException e) {           // after the SDK retries
        return new Outcome.NeedsPerson("AI is not available");
    }
}`,
    },
    {
      label: 'Alerts', lang: 'text',
      code: `Page someone
  disputes waiting for a category > 500 for 15 minutes

Look at it today
  corrected drafts      > 12%   (normal 8%)
  "unclear" share       > 15%   (normal 6%)
  refusals              > 2%
  cost per case         > 1.5 x last week

Not a page: single 429 or 529 responses. The retries handle them.`,
    },
  ],
  misconceptions: [
    { wrong: 'A second AI provider is our whole backup plan.', right: 'It helps, but it needs its own prompts, tests and approval. Your basic plan should be a mode without AI.' },
    { wrong: 'If a call fails, retry until it works.', right: 'That makes an overload worse and multiplies the cost. Retry a few times, then use the fallback.' },
    { wrong: 'No errors means that the feature works.', right: 'A worse answer is still HTTP 200. Measure how often people correct it.' },
    { wrong: 'A 429 with no retry-after header will pass in a few seconds.', right: 'It can mean that the monthly spend limit is reached. Then it stays until someone raises the limit.' },
  ],
  followUps: [
    { q: 'How do you choose the timeout?', a: 'From the user. If a person can wait 10 seconds, the whole operation with retries must fit in 10 seconds. Work that needs longer goes to the background.' },
    { q: 'Would you fall back to a smaller model?', a: 'Only if it has passed the same test set for this task. A fallback that nobody tested is a second incident.' },
    { q: 'How do you test the mode without AI?', a: 'Switch the feature off in production for an hour, at a planned time. The staff must be able to work, and the queue must catch up afterwards.' },
  ],
  review: [
    {
      title: 'No loans this afternoon',
      brief: 'The model API was slow for two hours. Nobody could submit a loan application.',
      evidence: [
        { label: 'Code', code: `@PostMapping("/applications")
Application submit(@RequestBody ApplicationForm form) {
    String summary = claudeHelper.summarise(form);   // used by staff later
    return applications.save(form, summary);
}` },
        { label: 'Metrics', lang: 'text', code: `model call p95     58 s     (normal 4 s)
busy threads       200 of 200
applications/min   0        (normal 35)` },
      ],
      diagnosis: {
        prompt: 'What is the design fault?',
        options: [
          { text: 'Submitting an application waits for a summary that is only nice to have.', points: 50, why: 'Right. An optional extra has become a requirement.' },
          { text: 'The provider should not be slow.', points: 5, why: 'It will be at times. The design has to expect it.' },
          { text: '200 threads are too few.', points: 10, why: 'More threads would only fill up a bit later.' },
          { text: 'The summary prompt is too long.', points: 5, why: 'A shorter one still fails when the API is slow.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Save the application first, and create the summary in the background with a timeout and retries.', points: 50, why: 'Best. The model can be away for a day and applications still come in.' },
          { text: 'Add a 10-second timeout and save without a summary.', points: 35, why: 'A good first step today. Each customer still waits up to 10 seconds.' },
          { text: 'Add more pods.', points: 5, why: 'They would wait as well.' },
          { text: 'Use a second provider.', points: 10, why: 'More complex, and the summary still blocks the form.' },
        ],
      },
      explain: 'Optional AI work must not block the main business process.',
    },
    {
      title: 'The 09:00 problem',
      brief: 'Every Monday at 09:00 the customer chat fails for ten minutes.',
      evidence: [
        { label: 'Log', lang: 'log', code: `08:59:58 INFO  letter-import starting 5000 letters, parallel=200
09:00:04 WARN  chat 429 rate_limit_error retry-after=21
09:00:05 WARN  letter-import 429, retry immediately` },
      ],
      diagnosis: {
        prompt: 'What causes this?',
        options: [
          { text: 'The import uses up the shared limit, and its immediate retries keep it full.', points: 50, why: 'Right. Both features share one limit, and the job ignores retry-after.' },
          { text: 'Too many customers chat on Mondays.', points: 5, why: 'The log shows 200 parallel calls from the import.' },
          { text: 'The API key has expired.', points: 0, why: 'That would be a 401, all day.' },
          { text: 'The chat prompt is too long.', points: 5, why: 'It only fails while the import runs.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Move the import to the batch API, and give chat its own workspace with reserved capacity.', points: 50, why: 'Best. The job costs half, and it cannot take capacity from the customers.' },
          { text: 'Start the import at 03:00.', points: 25, why: 'It helps until something else runs at 03:00, or the job is started by hand.' },
          { text: 'Ask for a higher limit.', points: 15, why: 'The job will use that too.' },
          { text: 'Limit the import to 10 calls at a time, and respect retry-after.', points: 35, why: 'Much better behaviour. The two still share one limit.' },
        ],
      },
      explain: 'Separate background work from customers, and respect retry-after.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
