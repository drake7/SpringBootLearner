// AI engineering: tokens, context, randomness and why a model makes things up.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const APP = { id: 'app', lane: 'side', label: 'Your service', sub: 'owns the data and the decisions' };

const SCENARIOS = [
  {
    id: 'answer', label: 'One answer',
    intro: 'A customer asks: "Why is my card payment pending?" The model builds the reply one small piece at a time.',
    nodes: [
      { id: 'text', label: 'question', sub: 'plain text' },
      { id: 'tok', label: 'tokens', sub: 'small pieces of text' },
      { id: 'model', label: 'model', sub: 'scores possible next tokens' },
      { id: 'pick', label: 'pick one', sub: 'add it, then repeat' },
      APP,
    ],
    steps: [
      { node: 'text', text: 'Your service sends instructions and the question as text.' },
      { node: 'tok', text: 'The text is cut into tokens. A token is often a short word or part of a word.' },
      { node: 'model', text: 'The model gives every possible next token a score, based on everything it has read so far.' },
      { node: 'pick', text: 'One token is chosen and added. Then the model runs again for the next one, until the answer is finished.' },
      { node: 'app', text: 'Your service receives text. It is likely text, not checked fact.', kind: 'tx' },
    ],
    outcome: { text: 'Likely text, one token at a time', ok: true, facts: [['You pay for', 'tokens in and tokens out'], ['Slow part', 'usually the tokens out']] },
  },
  {
    id: 'invent', label: 'It makes things up',
    intro: 'The customer asks about payment pay_881. Nobody gave the model any data about that payment.',
    nodes: [
      { id: 'q', label: 'question', sub: '"Where is pay_881?"' },
      { id: 'gap', label: 'no payment data', sub: 'in the request' },
      { id: 'guess', label: 'plausible reply', sub: '"It settles tomorrow"' },
      { id: 'cust', label: 'customer', sub: 'believes it' },
      APP,
    ],
    steps: [
      { node: 'q', text: 'The question needs a fact from your database.' },
      { node: 'gap', text: 'The model cannot see your database. It only sees the request.', kind: 'warn' },
      { node: 'guess', text: 'It may say that it does not know. It may also write something that sounds right.', kind: 'bad' },
      { node: 'cust', text: 'A wrong answer reads just as smoothly as a right one.', kind: 'bad' },
      { node: 'app', text: 'The fix is in your service: look the payment up and put the real status in the request.' },
    ],
    outcome: { text: 'Confident and wrong', ok: false, facts: [['Name', 'hallucination'], ['Fix', 'give it the facts, and allow "I do not know"']] },
  },
  {
    id: 'ground', label: 'Give it the facts',
    intro: 'The same question, but your service looks up the payment first.',
    nodes: [
      { id: 'look', label: 'look up pay_881', sub: 'normal Java code' },
      { id: 'ctx', label: 'context', sub: 'question + real status' },
      { id: 'model', label: 'model', sub: 'explains the status' },
      { id: 'cust', label: 'customer', sub: 'clear answer' },
      APP,
    ],
    steps: [
      { node: 'look', text: 'Code reads the payment: PENDING, waiting for the merchant to confirm.' },
      { node: 'ctx', text: 'The status goes into the request, next to the question.' },
      { node: 'model', text: 'Now the model only has to explain a fact that it can see.', kind: 'ok' },
      { node: 'cust', text: '"The shop has reserved the money but has not collected it yet."', kind: 'ok' },
      { node: 'app', text: 'Facts come from your system. Words come from the model.', kind: 'tx' },
    ],
    outcome: { text: 'Facts from you, words from the model', ok: true, facts: [['Name', 'grounding'], ['Remaining risk', 'smaller, not zero']] },
  },
  {
    id: 'memory', label: 'It does not remember',
    intro: 'The customer writes a second message: "And when will it arrive?"',
    nodes: [
      { id: 'one', label: 'request 1', sub: 'about pay_881' },
      { id: 'two', label: 'request 2', sub: 'only the new sentence' },
      { id: 'lost', label: '"What do you mean?"' },
      { id: 'full', label: 'request 2 again', sub: 'with the history' },
      APP,
    ],
    steps: [
      { node: 'one', text: 'The first request is answered.' },
      { node: 'two', text: 'The second request contains only "And when will it arrive?"', kind: 'warn' },
      { node: 'lost', text: 'The model has no memory of request 1, so "it" means nothing.', kind: 'bad' },
      { node: 'full', text: 'Send the earlier messages as well, and the answer makes sense.' },
      { node: 'app', text: 'Your service stores the conversation. A longer history costs more input tokens on every turn.', kind: 'tx' },
    ],
    outcome: { text: 'Your service keeps the history', ok: true, facts: [['API', 'stateless by default'], ['Cost', 'grows with each turn']] },
  },
];

export const lesson = {
  prefix: 'aillm',
  description: 'How a large language model works, for backend engineers: tokens, the context window, why answers vary, why models invent facts, and why your service must hold the state.',
  versions: ['AI foundations'],
  basics: {
    what: [
      'A large language model (LLM) reads text and predicts what text should come next. Claude is a family of such models, made by Anthropic.',
      'For a backend engineer it is a remote service: you send text over HTTPS and get text back. Unlike your other services, it can give a different answer to the same question, and it can be wrong without any error code.',
    ],
    how: [
      'Text is cut into tokens. You pay per token, and limits are counted in tokens.',
      'Everything the model should know for this answer has to be in the request. That space is called the context window.',
      'The model writes one token at a time, so long answers take longer.',
      'It learned from text up to a certain date. It does not know your customers, your database or yesterday\'s news.',
      'Your code decides what goes in, checks what comes out, and makes the final decision.',
    ],
    terms: [
      ['Token', 'A small piece of text. The unit for price, limits and speed.'],
      ['Context window', 'The most tokens a model can handle in one request, input and output together.'],
      ['Prompt', 'The text you send: instructions, data and the question.'],
      ['Hallucination', 'A made-up statement that sounds correct.'],
      ['Grounding', 'Giving the model the facts it needs to answer.'],
      ['Thinking', 'Working-out that the model does before the answer. It is paid as output tokens.'],
    ],
    example: {
      title: 'What the model really sees', lang: 'text',
      code: `Instructions: You explain card payments. Use only the data below.
              If the answer is not there, say so.
Data:         payment pay_881, PENDING, waiting for merchant
Question:     Why is my payment pending?`,
    },
    readMore: [
      { title: 'Models overview', url: 'https://platform.claude.com/docs/en/models/overview', note: 'current models, limits and prices' },
      { title: 'Context windows', url: 'https://platform.claude.com/docs/en/build-with-claude/context-windows', note: 'Claude docs' },
      { title: 'Reduce hallucinations', url: 'https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations', note: 'Claude docs' },
    ],
  },
  sayIt: 'A language model predicts the next piece of text from everything in the request. That explains most of its behaviour. It has no access to our database, so if a fact is missing it may invent one. It has no memory between calls, so our service sends the history. And two calls can give two different answers. So I treat it as an unreliable remote service that is very good with language: our code supplies the facts, checks the output and makes the decision.',
  demoTitle: 'What happens inside one request',
  demoIntro: 'A normal answer, an invented answer, a grounded answer and a follow-up question.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Language model scenarios'),
  code: [
    {
      label: 'Facts first',
      bad: { title: 'Hoping the model knows', code: `String prompt = "Where is payment " + paymentId + "?";
// The model has never seen this payment.` },
      good: { title: 'Look it up, then ask', code: `Payment p = payments.findForCustomer(paymentId, customerId)
        .orElseThrow(() -> new PaymentNotFoundException(paymentId));

String prompt = """
        Explain this payment status to the customer.
        Use only the data below. If something is missing, say so.

        status: %s
        waiting_for: %s
        """.formatted(p.status(), p.waitingFor());` },
    },
    {
      label: 'Estimate tokens and cost',
      note: 'Do this before the design meeting. Prices are for Claude Opus 5.6, checked on 30 December 2026.',
      lang: 'text',
      code: `100,000 questions a month
input   1,500 tokens each = 150M tokens x $4  per 1M = $600
output    300 tokens each =  30M tokens x $20 per 1M = $600
                                               total  $1,200 a month

Output includes the tokens the model spends on thinking.
Measure real requests. Do not trust this estimate for long.`,
    },
  ],
  misconceptions: [
    { wrong: 'The model looks up facts, like a database.', right: 'It predicts text from patterns. For facts about your business, look them up and put them in the request.' },
    { wrong: 'Setting temperature to 0 makes the output always the same.', right: 'It never promised that. Current Claude models also reject changed temperature settings. Design for answers that vary.' },
    { wrong: 'The model learns from my requests while I use it.', right: 'A request does not change the model. It knows what is in this request and what it learned in training.' },
    { wrong: 'A huge context window means I should send everything.', right: 'You pay for all of it on each call, and important details are easier to miss. Send what the question needs.' },
  ],
  followUps: [
    { q: 'How do you test something that gives different answers?', a: 'Run a fixed set of examples and measure how many are good enough. That is an evaluation, and it has its own lesson in this chapter.' },
    { q: 'Should we train our own model?', a: 'Almost never as a first step. Better instructions, better data in the request and tools solve most product problems. Training needs data, money and people to maintain it.' },
    { q: 'What do you do about the training cut-off date?', a: 'Never rely on the model for things that change, such as fees, exchange rates or rules. Fetch the current value and put it in the request.' },
  ],
  quiz: [
    { q: 'The model says "your refund arrives on Friday". No refund data was in the request. What happened?', options: ['The model read the database', 'The API returned an old cached answer', 'The model wrote plausible text without a source', 'The context window was full'], answer: 2, explain: 'It had no refund data, so the date is a guess.' },
    { q: 'A chat works for the first message and is confused by the second one. What is the likely cause?', options: ['The service does not send the earlier messages', 'The model is too small', 'The API key is shared', 'The answer was too long'], answer: 0, explain: 'The basic API is stateless. Each request must carry the history it needs.' },
    { q: 'Which part should code do, not the model?', options: ['Rewriting a message in a friendly tone', 'Calculating the interest on a loan', 'Summarising a long complaint', 'Finding the topic of an email'], answer: 1, explain: 'There is one correct number. Code gives it every time, cheaply, and you can test it.' },
    { q: 'What usually makes a response slow?', options: ['A short system prompt', 'JSON parsing', 'The size of your database', 'The number of tokens the model has to write'], answer: 3, explain: 'Tokens are written one after the other. Thinking counts too.' },
    { q: 'What is the best description of an LLM in an architecture review?', options: ['A database with a chat interface', 'A rules engine', 'A remote service that is good with language and sometimes wrong', 'A replacement for the backend'], answer: 2, explain: 'This leads to the right questions: which facts it gets, who checks the output, and what happens when it is wrong or down.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
