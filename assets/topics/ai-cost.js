// AI engineering: token cost, prompt caching, batches, model choice and latency.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BILL = { id: 'bill', lane: 'side', label: 'Monthly bill', sub: '1 million questions' };

const SCENARIOS = [
  {
    id: 'plain', label: 'No caching',
    intro: 'Each question sends 10,000 tokens of policy, 200 tokens of question and gets 400 tokens back. Model: Claude Opus 5.6.',
    nodes: [
      { id: 'policy', label: 'policy text', sub: '10,000 tokens' },
      { id: 'q', label: 'question', sub: '200 tokens' },
      { id: 'out', label: 'answer', sub: '400 tokens' },
      { id: 'sum', label: '$48,800', sub: 'per month' },
      BILL,
    ],
    steps: [
      { node: 'policy', text: 'The same policy is sent and paid for a million times.', kind: 'warn' },
      { node: 'q', text: 'Input: 10,200 million tokens at $4 per million is $40,800.' },
      { node: 'out', text: 'Output: 400 million tokens at $20 per million is $8,000.' },
      { node: 'bill', text: 'More than 80% of the bill is the repeated policy.', kind: 'tx' },
      { node: 'sum', text: 'Find the biggest part before you optimise anything.' },
    ],
    outcome: { text: '$48,800 a month', ok: false, facts: [['Repeated text', '$40,000'], ['Answers', '$8,000']] },
  },
  {
    id: 'cache', label: 'With prompt caching',
    intro: 'The same traffic, with the policy marked as cacheable. Questions arrive all day, so the cache stays warm.',
    nodes: [
      { id: 'first', label: 'first call', sub: 'writes the cache, 1.25x' },
      { id: 'next', label: 'next calls', sub: 'read it, 0.05x' },
      { id: 'q', label: 'question', sub: 'after the cached part' },
      { id: 'sum', label: 'about $10,800', sub: 'per month' },
      BILL,
    ],
    steps: [
      { node: 'first', text: 'The first call pays a little more to store the policy.' },
      { node: 'next', text: 'Later calls read it for $0.20 per million tokens instead of $4.', kind: 'ok' },
      { node: 'q', text: 'Changing text must come after the stable text, or nothing matches.' },
      { node: 'bill', text: 'Policy $2,000, questions $800, answers $8,000, plus a few cache writes.', kind: 'tx' },
      { node: 'sum', text: 'The quality is the same, because the model reads the same text.', kind: 'ok' },
    ],
    outcome: { text: 'About $10,800, same answers', ok: true, facts: [['Saved', 'about 78%'], ['Also', 'faster start, and more room in the rate limit']] },
  },
  {
    id: 'broken', label: 'A cache that never hits',
    intro: 'Caching is switched on, but the bill goes up.',
    nodes: [
      { id: 'time', label: '"Now: 10:41:07"', sub: 'first line of the prompt' },
      { id: 'policy', label: 'policy text', sub: 'after the clock' },
      { id: 'miss', label: 'new text each time', sub: 'no match' },
      { id: 'write', label: 'pays 1.25x', sub: 'on every call' },
      BILL,
    ],
    steps: [
      { node: 'time', text: 'Someone put the current time at the top.' },
      { node: 'policy', text: 'The cache matches from the start, so everything after the clock is new too.', kind: 'warn' },
      { node: 'miss', text: 'cache_read_input_tokens is 0 in each response.', kind: 'bad' },
      { node: 'write', text: 'Every call writes a new cache entry and pays extra for it.', kind: 'bad' },
      { node: 'bill', text: 'Nobody watched the hit rate, so it took a month to notice.', kind: 'bad' },
    ],
    outcome: { text: 'Paying extra for no hits', ok: false, facts: [['Fix', 'stable text first, clock last'], ['Watch', 'cache_read_input_tokens']] },
  },
  {
    id: 'route', label: 'The right model for each job',
    intro: 'The team compares models on its own test set, by cost per correct answer.',
    nodes: [
      { id: 'sort', label: 'sorting', sub: 'small model passes' },
      { id: 'draft', label: 'drafting', sub: 'needs the larger model' },
      { id: 'night', label: 'nightly reports', sub: 'batch, half price' },
      { id: 'sum', label: 'cost per solved case' },
      BILL,
    ],
    steps: [
      { node: 'sort', text: 'The small model reaches the target, at about 1/40 of the token price.', kind: 'ok' },
      { node: 'draft', text: 'It fails the target for drafts, so those stay on the larger model.' },
      { node: 'night', text: 'Nobody waits for the reports, so they run as a batch at half price.' },
      { node: 'bill', text: 'A cheap model that needs a second try, or a person, is not cheap.', kind: 'tx' },
      { node: 'sum', text: 'Compare cost per solved case, including the time of people.', kind: 'ok' },
    ],
    outcome: { text: 'Choose per task, with the test set', ok: true, facts: [['Order', 'cache, trim, batch, then effort and model'], ['Unit', 'cost per solved case']] },
  },
];

export const lesson = {
  prefix: 'aicost',
  description: 'Estimate and reduce the cost of an AI feature: tokens, prompt caching with worked numbers, batches, effort, model choice and response time.',
  versions: ['Prices checked 30 Dec 2026'],
  basics: {
    what: [
      'You pay for tokens: a price for input and a higher price for output. Thinking counts as output.',
      'A staff engineer should be able to estimate the monthly bill on a whiteboard and name the biggest part of it.',
    ],
    how: [
      'Multiply: requests × tokens × price, for input and output.',
      'First use the changes that do not affect quality: caching, removing text that nobody needs, batches.',
      'Then try a lower effort level or a smaller model, and check the test set each time.',
      'For speed: write shorter answers, stream them, cache the prompt, and run independent calls in parallel.',
      'Set a budget and an alert for each feature.',
    ],
    terms: [
      ['MTok', 'One million tokens, the unit in price lists.'],
      ['Prompt caching', 'Reusing the start of a prompt that was sent before.'],
      ['Cache hit rate', 'The share of input tokens that came from the cache.'],
      ['Batch API', 'Work without a waiting user, at half price.'],
      ['Time to first token', 'How long until the first words appear.'],
      ['Rate limit', 'The most requests or tokens per minute.'],
    ],
    example: {
      title: 'Price list used here (per million tokens)', lang: 'text',
      code: `                    input   cache read   output
Claude Opus 5.6     $4.00   $0.20        $20.00
Claude Sonnet 5.6   $2.00   $0.10        $10.00
Claude Haiku 5.5    $0.10   $0.01        $0.50
  (Haiku: prompts up to 100,000 tokens)

Cache write, 5 minutes: 1.25 x input price
Batch: half price. Check the current list before you decide.`,
    },
    readMore: [
      { title: 'Pricing', url: 'https://platform.claude.com/docs/en/about-claude/pricing', note: 'Claude docs, always check here' },
      { title: 'Prompt caching', url: 'https://platform.claude.com/docs/en/build-with-claude/prompt-caching', note: 'Claude docs' },
      { title: 'Batch processing', url: 'https://platform.claude.com/docs/en/build-with-claude/batch-processing', note: 'Claude docs' },
    ],
  },
  sayIt: 'I estimate requests times tokens times price, and find the biggest part. Usually it is the same long instructions sent again and again, so prompt caching comes first: stable text at the start, changing text at the end. In our example that cuts the bill by about 78% with the same answers. Work that nobody waits for goes to the batch API at half price. Only then do I lower the effort or try a smaller model, and the test set decides. The number I report is cost per solved case, because a cheap answer that a person has to redo is expensive.',
  demoTitle: 'One million questions a month',
  demoIntro: 'The same feature with and without caching, a common mistake, and model choice.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Cost scenarios'),
  code: [
    {
      label: 'Make the cache work',
      bad: { title: 'The clock comes first', code: `String system = "Now: " + Instant.now() + "\\n" + POLICY;
// Each request starts with different text, so nothing is reused.` },
      good: { title: 'Stable text first', code: `MessageCreateParams params = MessageCreateParams.builder()
        .model("claude-opus-5-6")
        .maxTokens(16000L)
        .systemOfTextBlockParams(List.of(
                TextBlockParam.builder()
                        .text(POLICY)                  // the same for everyone
                        .cacheControl(CacheControlEphemeral.builder().build())
                        .build()))
        .addUserMessage("Today is " + LocalDate.now() + ". " + question)
        .build();` },
    },
    {
      label: 'Measure each call',
      note: 'The three input numbers add up to the whole prompt. Use a feature tag, never a customer id.',
      code: `void record(String feature, Usage u) {
    count(feature, "input", u.inputTokens());
    count(feature, "cache_read", u.cacheReadInputTokens().orElse(0L));
    count(feature, "cache_write", u.cacheCreationInputTokens().orElse(0L));
    count(feature, "output", u.outputTokens());
}

void count(String feature, String kind, long tokens) {
    meters.counter("ai.tokens", "feature", feature, "kind", kind)
            .increment(tokens);
}`,
    },
    {
      label: 'Nightly batch',
      note: 'Results can come back in any order. Match them by custom id.',
      code: `BatchCreateParams.Builder batch = BatchCreateParams.builder();
for (Report r : reports) {
    batch.addRequest(BatchCreateParams.Request.builder()
            .customId(r.id())
            .params(BatchCreateParams.Request.Params.builder()
                    .model("claude-opus-5-6")
                    .maxTokens(16000L)
                    .addUserMessage(promptFor(r))
                    .build())
            .build());
}
MessageBatch created = claude.messages().batches().create(batch.build());`,
    },
  ],
  misconceptions: [
    { wrong: 'The smallest model is always the cheapest choice.', right: 'Not if it needs retries or a person has to fix the result. Compare the cost per solved case.' },
    { wrong: 'Prompt caching returns old answers.', right: 'It reuses the reading of the prompt. The answer is written new each time.' },
    { wrong: 'Input is cheap, so long prompts do not matter.', right: 'In the example the repeated input was more than 80% of the bill.' },
    { wrong: 'A faster model fixes a slow feature.', right: 'Measure first. The time may be spent in your own lookups, in a long answer, or in calls that could run in parallel.' },
  ],
  followUps: [
    { q: 'How do you stop one feature from using the whole budget?', a: 'Give each feature its own workspace or key with a spend limit, count tokens per feature, and alert at 50% and 80%. Decide in advance what happens at 100%.' },
    { q: 'When does caching not pay off?', a: 'When the text is used only once in the cache time, or is shorter than the minimum size. A write costs 1.25 times the input price, so one read within five minutes already pays it back.' },
    { q: 'How do you argue for the cost to management?', a: 'Compare it with today: minutes per case times the cost of an hour, and the error rate. Then show the cost per solved case with the feature, including the review by people.' },
  ],
  quiz: [
    { q: '500,000 calls, each with 2,000 input tokens, at $4 per million. What does the input cost?', options: ['$400', '$1,000', '$4,000', '$40,000'], answer: 2, explain: '500,000 × 2,000 = 1,000 million tokens. 1,000 × $4 = $4,000.' },
    { q: 'cache_read_input_tokens is always 0. What do you check first?', options: ['If something at the start of the prompt changes each time', 'If the answer is too long', 'If the API key is new', 'If streaming is on'], answer: 0, explain: 'The cache matches from the first token. A date, an id or a changing tool list at the front breaks it.' },
    { q: 'Which job fits the batch API?', options: ['Chat with a customer', 'A fraud decision during a card payment', 'Autocomplete', 'Summaries of yesterday\'s 40,000 calls'], answer: 3, explain: 'Nobody is waiting, so half the price is worth the delay.' },
    { q: 'What do you try before moving to a smaller model?', options: ['Training your own model', 'Caching and removing text that is not needed', 'Turning off the test set', 'A lower max_tokens'], answer: 1, explain: 'These save money without touching quality.' },
    { q: 'Model A costs 1 cent and solves 50% of cases. Model B costs 4 cents and solves 90%. A person fixes the rest for 2 dollars each. Which is cheaper per 100 cases?', options: ['A, by far', 'They cost the same', 'It cannot be calculated', 'B, by far'], answer: 3, explain: 'A: $1 + 50 × $2 = $101. B: $4 + 10 × $2 = $24.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
