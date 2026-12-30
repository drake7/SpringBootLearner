// AI engineering: calling the Claude API from Java, stop reasons, streaming and timeouts.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const API = { id: 'api', lane: 'side', label: 'Claude API', sub: 'POST /v1/messages' };

const SCENARIOS = [
  {
    id: 'ok', label: 'A normal call',
    intro: 'A Spring service asks Claude to explain a payment status.',
    nodes: [
      { id: 'svc', label: 'PaymentHelpService' },
      { id: 'sdk', label: 'Java SDK', sub: 'adds key, timeout, retries' },
      { id: 'stop', label: 'check stop reason', sub: 'end_turn' },
      { id: 'text', label: 'read the text', sub: 'from the content blocks' },
      API,
    ],
    steps: [
      { node: 'svc', text: 'The service builds a request: model, token limit, instructions and the user message.' },
      { node: 'sdk', text: 'The SDK sends it. The key comes from the environment, never from the code.' },
      { node: 'api', text: 'Claude answers with a list of content blocks, a stop reason and the token usage.', kind: 'tx' },
      { node: 'stop', text: 'end_turn means that Claude finished on its own.', kind: 'ok' },
      { node: 'text', text: 'Only now does the service read the text blocks.', kind: 'ok' },
    ],
    outcome: { text: 'Finished answer, safe to use', ok: true, facts: [['Check first', 'stop reason'], ['Log', 'request id, tokens, time']] },
  },
  {
    id: 'cut', label: 'The answer is cut off',
    intro: 'The token limit is set to 200 to save money.',
    nodes: [
      { id: 'svc', label: 'maxTokens = 200' },
      { id: 'part', label: 'half an answer', sub: 'HTTP 200' },
      { id: 'stop', label: 'stop reason', sub: 'max_tokens' },
      { id: 'cust', label: 'customer', sub: '"You must not"' },
      API,
    ],
    steps: [
      { node: 'svc', text: 'The limit covers the thinking and the answer together.' },
      { node: 'api', text: 'Claude reaches 200 tokens and is stopped in the middle.', kind: 'warn' },
      { node: 'part', text: 'The HTTP status is still 200, so nothing looks wrong.' },
      { node: 'stop', text: 'The stop reason says max_tokens, but nobody reads it.', kind: 'bad' },
      { node: 'cust', text: 'The customer sees half a sentence about their money.', kind: 'bad' },
    ],
    outcome: { text: 'HTTP 200, unusable answer', ok: false, facts: [['Fix', 'give room, and check the stop reason'], ['To get short answers', 'ask for them in the prompt']] },
  },
  {
    id: 'stream', label: 'Streaming',
    intro: 'An answer takes 9 seconds. The user is watching.',
    nodes: [
      { id: 'ask', label: 'user asks' },
      { id: 'first', label: 'first words', sub: 'shown as they arrive' },
      { id: 'more', label: 'text keeps coming' },
      { id: 'done', label: 'stream ends', sub: 'check the stop reason' },
      API,
    ],
    steps: [
      { node: 'ask', text: 'Without streaming the screen is empty until the whole answer is ready.' },
      { node: 'api', text: 'With streaming, the API sends small events while Claude is writing.', kind: 'tx' },
      { node: 'first', text: 'The user starts to read early. The total time is the same.', kind: 'ok' },
      { node: 'more', text: 'Long requests also survive better, because the connection is not silent.' },
      { node: 'done', text: 'The stop reason comes at the end. Do not save or act on the text before that.' },
    ],
    outcome: { text: 'Same total time, much shorter wait', ok: true, facts: [['Use for', 'text a person reads'], ['Skip for', 'short answers read by code']] },
  },
  {
    id: 'pool', label: 'Called inside a transaction',
    intro: 'The call sits in an @Transactional method. The connection pool has 10 connections.',
    nodes: [
      { id: 'tx', label: 'transaction opens', sub: 'takes a connection' },
      { id: 'wait', label: 'wait 9 seconds', sub: 'connection held' },
      { id: 'pool', label: 'pool empty', sub: '10 of 10 in use' },
      { id: 'all', label: 'other endpoints fail' },
      API,
    ],
    steps: [
      { node: 'tx', text: 'The method opens a transaction and reads the payment.' },
      { node: 'api', text: 'It then calls the model while the transaction is still open.', kind: 'warn' },
      { node: 'wait', text: 'The database connection does nothing for 9 seconds.' },
      { node: 'pool', text: 'Ten slow questions are enough to use up the pool.', kind: 'bad' },
      { node: 'all', text: 'Payments that have nothing to do with AI start to fail.', kind: 'bad' },
    ],
    outcome: { text: 'A slow model call blocks payments', ok: false, facts: [['Fix', 'read, commit, then call'], ['Also', 'limit the calls in progress']] },
  },
];

export const lesson = {
  prefix: 'aicall',
  description: 'Call the Claude API from Java and Spring Boot: the request and response, stop reasons, streaming, timeouts, and why a model call must never sit inside a database transaction.',
  versions: ['anthropic-java 3.24', 'Spring AI 2.1'],
  basics: {
    what: [
      'The Messages API is one HTTP endpoint. You send a list of messages and get one message back.',
      'In Java you have two good choices: the official Anthropic Java SDK, or Spring AI, which uses that SDK underneath and gives you Spring-style beans.',
    ],
    how: [
      'Create one client bean and share it. It keeps a connection pool.',
      'Choose a model, a token limit and an effort level. Effort controls how much the model thinks.',
      'Put lasting rules in the system prompt, and the current question in a user message.',
      'Check the stop reason before you use the text.',
      'Log the request id, the model, the token usage and the time of each call.',
    ],
    terms: [
      ['System prompt', 'Instructions for the whole conversation, written by you.'],
      ['Content block', 'One part of a response: text, thinking or a tool call.'],
      ['Stop reason', 'Why the model stopped. A 200 status alone does not mean success.'],
      ['max_tokens', 'The hard limit for one response, thinking included.'],
      ['Effort', 'A setting from low to max. Higher is more thorough, slower and more expensive.'],
      ['Streaming', 'Receiving the answer in pieces while it is written.'],
    ],
    example: {
      title: 'Client as a Spring bean',
      code: `@Bean
AnthropicClient claude() {
    return AnthropicOkHttpClient.builder()
            .fromEnv()                          // reads ANTHROPIC_API_KEY
            .timeout(Duration.ofSeconds(20))    // per attempt
            .maxRetries(2)
            .build();
}`,
    },
    readMore: [
      { title: 'Java SDK', url: 'https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/java', note: 'Claude docs' },
      { title: 'Handling stop reasons', url: 'https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons', note: 'Claude docs' },
      { title: 'Spring AI: Anthropic chat', url: 'https://docs.spring.io/spring-ai/reference/integrations/models/anthropic/chat.html', note: 'Spring AI reference' },
    ],
  },
  sayIt: 'I treat the model as a slow external dependency. One shared client with a timeout and a small number of retries. I check the stop reason before I use the text, because a cut-off answer also returns HTTP 200. I stream when a person is waiting. And I never call the model inside a database transaction: read the data, commit, call the model, then write the result in a new transaction. Otherwise ten slow answers can empty the connection pool.',
  demoTitle: 'Four calls to the API',
  demoIntro: 'A good call, a cut-off answer, a stream, and a call in the wrong place.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'API call scenarios'),
  code: [
    {
      label: 'First call (SDK)',
      code: `MessageCreateParams params = MessageCreateParams.builder()
        .model("claude-opus-5-6")
        .maxTokens(16000L)
        .outputConfig(OutputConfig.builder()
                .effort(OutputConfig.Effort.LOW)
                .build())
        .system("You explain card payments in plain words. Use three sentences or fewer.")
        .addUserMessage(prompt)
        .build();

Message reply = claude.messages().create(params);

StopReason stop = reply.stopReason().orElse(null);
if (!StopReason.END_TURN.equals(stop)) {
    throw new UnusableAnswerException(stop);
}
String text = reply.content().stream()
        .flatMap(block -> block.text().stream())
        .map(TextBlock::text)
        .collect(Collectors.joining());`,
    },
    {
      label: 'Outside the transaction',
      bad: { title: 'Holds a connection while waiting', code: `@Transactional
public void explain(String paymentId) {
    Payment p = payments.get(paymentId);
    String text = claudeHelper.explain(p);   // 9 seconds
    p.setExplanation(text);
}` },
      good: { title: 'Two short transactions', code: `public void explain(String paymentId) {
    Payment p = paymentReader.read(paymentId);     // short transaction
    String text = claudeHelper.explain(p);         // no transaction
    paymentWriter.saveExplanation(paymentId, text); // short transaction
}` },
    },
    {
      label: 'Same call (Spring AI)',
      note: 'Starter: spring-ai-starter-model-anthropic. Set spring.ai.anthropic.chat.model yourself. The default in 2.1.1 is an older small model.',
      code: `@Service
class PaymentHelpService {
    private final ChatClient chat;

    PaymentHelpService(ChatClient.Builder builder) {
        this.chat = builder
                .defaultSystem("You explain card payments in plain words.")
                .build();
    }

    String explain(String prompt) {
        return chat.prompt().user(prompt).call().content();
    }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'HTTP 200 means the answer is good.', right: 'It means that the request was processed. The stop reason tells you if the answer was finished, cut off or refused.' },
    { wrong: 'A low max_tokens is the way to get short answers.', right: 'It cuts the answer off. Ask for a short answer in the prompt, and keep the limit as a safety net.' },
    { wrong: 'Streaming makes the model faster.', right: 'The total time is the same. The user just sees the first words sooner.' },
    { wrong: 'The API key can go into the mobile app or the web page.', right: 'Anyone can read it there and spend your money. Calls go through your backend.' },
  ],
  followUps: [
    { q: 'SDK or Spring AI?', a: 'Spring AI fits when the team wants Spring beans, observability and the option to change provider. The SDK fits when you need the newest API features at once. Both can live in one project.' },
    { q: 'How many retries?', a: 'The SDK already retries connection errors, timeouts, 429 and server errors, twice by default. Do not add another retry layer around it, or attempts multiply.' },
    { q: 'Do virtual threads help?', a: 'Yes, a waiting call then does not block a platform thread. You still need a limit on calls in progress, because rate limits and cost have not changed.' },
  ],
  quiz: [
    { q: 'A response has status 200 and stop reason max_tokens. What do you do?', options: ['Show it, 200 is success', 'Treat it as incomplete', 'Retry with the same limit', 'Delete the API key'], answer: 1, explain: 'The text was cut off. Raise the limit, or treat the call as failed.' },
    { q: 'Where does the model call belong?', options: ['Inside the @Transactional method that saves the result', 'In a database trigger', 'In the browser, with the API key', 'Between two short transactions'], answer: 3, explain: 'Read and commit, call the model, then write. No connection is held while you wait.' },
    { q: 'When is streaming worth it?', options: ['A user is reading a long answer on screen', 'A nightly job labels messages', 'Code needs one word: YES or NO', 'You want to pay less'], answer: 0, explain: 'It shortens the wait for a person. It does not change the price or the total time.' },
    { q: 'The SDK client has a 20-second timeout and 2 retries. How long can one call take, roughly?', options: ['20 seconds', '22 seconds', 'A little over 60 seconds', 'It never ends'], answer: 2, explain: 'Three attempts of up to 20 seconds, plus the waits between them. Plan the timeout of your own endpoint around that.' },
    { q: 'What should every call log?', options: ['The full card number, for support', 'Request id, model, tokens and time', 'Only errors', 'The API key'], answer: 1, explain: 'With these four you can explain cost, slowness and incidents. Keep personal data out of logs.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
