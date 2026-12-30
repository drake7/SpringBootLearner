// AI engineering: structured outputs, validation and wrong values in valid JSON.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DB = { id: 'db', lane: 'side', label: 'Dispute record', sub: 'used by other systems' };

const SCENARIOS = [
  {
    id: 'text', label: 'Parsing free text',
    intro: 'A service sorts dispute messages. The prompt says "reply with JSON".',
    nodes: [
      { id: 'msg', label: 'customer message' },
      { id: 'reply', label: 'model reply', sub: '"Sure! Here is the JSON:"' },
      { id: 'parse', label: 'parser', sub: 'unexpected character' },
      { id: 'retry', label: 'retry and hope' },
      DB,
    ],
    steps: [
      { node: 'msg', text: '"I did not make this payment."' },
      { node: 'reply', text: 'Most replies are pure JSON. Some have a friendly sentence in front.', kind: 'warn' },
      { node: 'parse', text: 'The parser fails on those.', kind: 'bad' },
      { node: 'retry', text: 'A retry costs money and may fail again.' },
      { node: 'db', text: 'Some disputes are never recorded.', kind: 'bad' },
    ],
    outcome: { text: 'Works until it does not', ok: false, facts: [['Problem', 'a request in the prompt is only a wish'], ['Fix', 'send a schema']] },
  },
  {
    id: 'schema', label: 'With a schema',
    intro: 'The service sends a schema made from a Java record.',
    nodes: [
      { id: 'rec', label: 'Java record', sub: 'becomes a schema' },
      { id: 'reply', label: 'JSON that fits', sub: 'known fields and types' },
      { id: 'stop', label: 'check stop reason' },
      { id: 'rules', label: 'check the values', sub: 'your own rules' },
      DB,
    ],
    steps: [
      { node: 'rec', text: 'The SDK turns the record into a JSON schema and sends it with the request.' },
      { node: 'reply', text: 'The API holds the model to that shape while it writes.', kind: 'ok' },
      { node: 'stop', text: 'A refusal, a cut-off or a rare schema failure shows up here.' },
      { node: 'rules', text: 'The shape is right. Now check the meaning, for example that the payment exists.' },
      { node: 'db', text: 'Only checked data is saved.', kind: 'tx' },
    ],
    outcome: { text: 'Right shape, then checked values', ok: true, facts: [['Schema guarantees', 'fields and types'], ['Schema does not guarantee', 'that the values are true']] },
  },
  {
    id: 'wrong', label: 'Valid but wrong',
    intro: 'The JSON fits the schema perfectly. The amount in it is wrong.',
    nodes: [
      { id: 'msg', label: '"I paid 45, not 54"' },
      { id: 'json', label: '{ "amount": 54 }', sub: 'valid JSON' },
      { id: 'check', label: 'compare with payment', sub: 'ledger says 54.00' },
      { id: 'human', label: 'show both to a person' },
      DB,
    ],
    steps: [
      { node: 'msg', text: 'The customer claims that the amount is wrong.' },
      { node: 'json', text: 'The model fills in the charged amount, not the claimed one.', kind: 'warn' },
      { node: 'check', text: 'The amount never had to come from the model. The ledger has it.' },
      { node: 'human', text: 'The claimed amount is a statement by the customer, so it is stored as that, with the quote.', kind: 'ok' },
      { node: 'db', text: 'Money values in the record come from the ledger.', kind: 'tx' },
    ],
    outcome: { text: 'Take money values from the ledger', ok: true, facts: [['Rule', 'do not ask the model for what you already know'], ['Keep', 'the exact quote as evidence']] },
  },
  {
    id: 'unsure', label: 'When it is unclear',
    intro: 'A message says only: "This is not right, please help."',
    nodes: [
      { id: 'msg', label: 'unclear message' },
      { id: 'force', label: 'four categories', sub: 'none fits' },
      { id: 'other', label: 'add UNCLEAR', sub: 'with a reason' },
      { id: 'queue', label: 'human queue' },
      DB,
    ],
    steps: [
      { node: 'msg', text: 'There is not enough information to choose.' },
      { node: 'force', text: 'If the schema offers only four categories, the model has to pick a wrong one.', kind: 'bad' },
      { node: 'other', text: 'A value for "I cannot tell" gives it an honest way out.', kind: 'ok' },
      { node: 'queue', text: 'Those messages go to a person.' },
      { node: 'db', text: 'The share of UNCLEAR is a useful number to watch.', kind: 'tx' },
    ],
    outcome: { text: 'Always offer an honest way out', ok: true, facts: [['Without it', 'silent wrong labels'], ['With it', 'a queue you can measure']] },
  },
];

export const lesson = {
  prefix: 'aistruct',
  description: 'Get typed data from Claude in Java with structured outputs, check stop reasons, validate the values, and leave room for "unclear". With a dispute triage example.',
  versions: ['anthropic-java 3.24', 'Spring AI 2.1'],
  basics: {
    what: [
      'Often the reader of the answer is code, not a person. Then you want data with known fields, not a paragraph.',
      'With structured outputs you send a schema, and the API makes the model write JSON that follows it. In Java the schema can come from a record.',
    ],
    how: [
      'Write a small record. Use an enum where only some values make sense.',
      'Pass the record to the request. The SDK makes the schema and parses the answer.',
      'Check the stop reason before you read the result.',
      'Check the values with normal code: does the id exist, is the amount possible, is the quote really in the message?',
      'Add a value for "unclear", and send those cases to a person.',
    ],
    terms: [
      ['Schema', 'A description of the fields and types that are allowed.'],
      ['Structured output', 'A response that must follow your schema.'],
      ['Extraction', 'Pulling fields out of free text.'],
      ['Classification', 'Choosing one label from a list.'],
      ['Validation', 'Checking that a value makes sense, not only that it fits.'],
    ],
    example: {
      title: 'The type you want back',
      code: `enum Category { FRAUD, NOT_RECEIVED, DUPLICATE, WRONG_AMOUNT, UNCLEAR }

record Triage(
        Category category,
        String quote,      // the words that support the choice
        String reason) {}`,
    },
    readMore: [
      { title: 'Structured outputs', url: 'https://platform.claude.com/docs/en/build-with-claude/structured-outputs', note: 'Claude docs, with a Java tab' },
      { title: 'Troubleshooting structured outputs', url: 'https://platform.claude.com/docs/en/build-with-claude/structured-outputs/troubleshooting', note: 'when a response does not match' },
    ],
  },
  sayIt: 'When code reads the answer, I send a schema instead of asking for JSON in the prompt. In Java that is a record, and the SDK gives me the typed object. I check the stop reason first, because a refusal or a cut-off answer is not usable. Then I validate the values, because valid JSON can still be wrong. I do not ask the model for facts we already have, such as the amount, and I always include an "unclear" value so it does not have to guess.',
  demoTitle: 'From a message to a record',
  demoIntro: 'Free text, a schema, a wrong value and an unclear message.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Structured output scenarios'),
  code: [
    {
      label: 'Typed result (SDK)',
      code: `Triage triage(String message) {
    StructuredMessageCreateParams<Triage> params = MessageCreateParams.builder()
            .model("claude-haiku-5-5")
            .maxTokens(4000L)
            .system(TRIAGE_PROMPT)
            .addUserMessage("<message>\\n" + message + "\\n</message>")
            .outputConfig(Triage.class)
            .build();

    StructuredMessage<Triage> reply = claude.messages().create(params);

    StopReason stop = reply.stopReason().orElse(null);
    if (!StopReason.END_TURN.equals(stop)) {
        throw new UnusableAnswerException(stop);
    }
    return reply.content().stream()
            .flatMap(block -> block.text().stream())
            .reduce((first, last) -> last)
            .orElseThrow()
            .text();                       // a Triage, not a String
}`,
    },
    {
      label: 'Check the values',
      note: 'The quote check is cheap and catches invented evidence.',
      code: `Triage checked(String message, Triage t) {
    boolean quoted = !t.quote().isBlank() && message.contains(t.quote());
    if (t.category() != Category.UNCLEAR && !quoted) {
        return new Triage(Category.UNCLEAR, "", "The quote is not in the message");
    }
    return t;
}`,
    },
    {
      label: 'Same idea (Spring AI)',
      code: `Triage t = chat.prompt()
        .system(TRIAGE_PROMPT)
        .user(message)
        .call()
        .entity(Triage.class);
// entity() turns the reply into the record.
// You still have to check the values.`,
    },
  ],
  misconceptions: [
    { wrong: 'If the JSON is valid, the data is correct.', right: 'The schema controls the shape only. A wrong amount is still a valid number.' },
    { wrong: 'Adding "confidence": 0.93 tells me when to trust it.', right: 'The model writes that number like any other text. Measure on labelled examples how often it is right at each level before you use it.' },
    { wrong: 'With a schema I can skip the stop reason.', right: 'A refusal or a cut-off can still happen, and newer models have a stop reason for a schema that was not met.' },
    { wrong: 'Ask for every field, it might be useful.', right: 'Each field costs tokens and can be wrong. Ask only for what you use.' },
  ],
  followUps: [
    { q: 'Which model would you use for this?', a: 'Start by measuring a small one, because sorting short messages is an easy, high-volume task. If the test set shows too many errors, move up. Compare the cost per correct result.' },
    { q: 'What if a new category appears next year?', a: 'Watch the UNCLEAR share. When it grows, read those messages, add the category and new test examples, and run the old ones again.' },
    { q: 'Can the schema hold personal data?', a: 'Keep it out. Schemas are cached separately from messages. Personal data belongs in the message, and only if it is needed.' },
  ],
  review: [
    {
      title: 'Disputes disappear',
      brief: 'About 2% of dispute messages never reach the disputes team.',
      evidence: [
        { label: 'Log', lang: 'log', code: `INFO  triage reply status=200 stop_reason=end_turn
ERROR JsonParseException: Unrecognized token 'Here'
WARN  message 55102 skipped` },
        { label: 'Prompt', lang: 'text', code: `Sort the message into a category.
Reply ONLY with JSON. No other text!!!` },
      ],
      diagnosis: {
        prompt: 'What is the cause?',
        options: [
          { text: 'JSON is only requested in the prompt, so some replies have extra text, and failures are skipped.', points: 50, why: 'Right. There are two faults: a weak contract, and code that drops messages.' },
          { text: 'The model is overloaded.', points: 0, why: 'The calls return 200 and end normally.' },
          { text: 'The JSON library is out of date.', points: 5, why: 'The parser is right. The text is not JSON.' },
          { text: 'The prompt needs more exclamation marks.', points: 0, why: 'More emphasis does not make it a guarantee.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'A schema from a Java record, and any failed message goes to the human queue.', points: 50, why: 'Best. The shape is enforced, and no customer message can be lost.' },
          { text: 'Cut everything before the first "{".', points: 15, why: 'It hides this case and breaks on the next one.' },
          { text: 'Retry up to ten times.', points: 10, why: 'Slower and more expensive, and messages can still be dropped.' },
          { text: 'A schema, but keep skipping failures.', points: 30, why: 'Far fewer failures, but the rest is still lost silently.' },
        ],
      },
      explain: 'Enforce the shape with a schema, and never drop a customer message.',
    },
    {
      title: 'Fraud marked as "duplicate"',
      brief: 'An audit finds 40 fraud reports with the label DUPLICATE.',
      evidence: [
        { label: 'Schema', code: `enum Category { DUPLICATE, NOT_RECEIVED, WRONG_AMOUNT }
record Triage(Category category) {}` },
        { label: 'Message', lang: 'text', code: `"Two payments to a shop I have never heard of.
I did not make them!"` },
      ],
      diagnosis: {
        prompt: 'Why did this happen?',
        options: [
          { text: 'The schema has no value for fraud or for "unclear", so the model had to choose a wrong one.', points: 50, why: 'Right. The schema forced the mistake.' },
          { text: 'The model cannot understand fraud.', points: 5, why: 'The message is clear. The right answer was not allowed.' },
          { text: 'The JSON was invalid.', points: 0, why: 'It was valid. That is why nobody noticed.' },
          { text: 'The token limit was too low.', points: 0, why: 'The answers were complete.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'Add FRAUD and UNCLEAR, ask for a quote, and add these 40 messages to the test set.', points: 50, why: 'Best. It fixes the cause, gives evidence, and stops the fault from coming back.' },
          { text: 'Add FRAUD only.', points: 30, why: 'It fixes this case. The next missing category will fail in the same way.' },
          { text: 'Move to the largest model.', points: 5, why: 'It would have the same three options.' },
          { text: 'Ask for a confidence score.', points: 10, why: 'It might show some doubt, but the right label is still missing.' },
        ],
      },
      explain: 'A schema without an honest way out turns doubt into wrong data.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
