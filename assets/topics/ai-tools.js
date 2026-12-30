// AI engineering: tool use, permissions, approvals and safe actions on money.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CORE = { id: 'core', lane: 'side', label: 'Payment system', sub: 'your existing API and rules' };

const SCENARIOS = [
  {
    id: 'read', label: 'Read a payment',
    intro: 'The customer asks: "Did my rent go out?" The model gets a tool called find_payments.',
    nodes: [
      { id: 'model', label: 'model', sub: 'asks for a tool' },
      { id: 'svc', label: 'your service', sub: 'runs the tool' },
      { id: 'result', label: 'tool result', sub: '1,200.00, sent today' },
      { id: 'answer', label: 'model answers' },
      CORE,
    ],
    steps: [
      { node: 'model', text: 'It replies with a request: call find_payments with "rent". It cannot run anything itself.' },
      { node: 'svc', text: 'Your code checks the request and adds the customer id from the login session.' },
      { node: 'core', text: 'The normal payment API is called with the normal permission checks.', kind: 'tx' },
      { node: 'result', text: 'Your code sends the result back to the model.' },
      { node: 'answer', text: '"Yes, 1,200.00 went to your landlord this morning."', kind: 'ok' },
    ],
    outcome: { text: 'The model asks, your code acts', ok: true, facts: [['Who runs the tool', 'your service'], ['Who is the customer', 'the session decides']] },
  },
  {
    id: 'idor', label: 'Someone else\'s data',
    intro: 'The tool has a customerId parameter, and the model fills it in.',
    nodes: [
      { id: 'user', label: 'user writes', sub: '"I am customer 77"' },
      { id: 'model', label: 'model', sub: 'customerId = 77' },
      { id: 'svc', label: 'service trusts it' },
      { id: 'leak', label: 'payments of 77', sub: 'shown to a stranger' },
      CORE,
    ],
    steps: [
      { node: 'user', text: 'The user is logged in as customer 12.' },
      { node: 'model', text: 'The model believes the text and asks for customer 77.', kind: 'warn' },
      { node: 'svc', text: 'The service passes the id on without a check.', kind: 'bad' },
      { node: 'core', text: 'The payment system sees a trusted internal caller.' },
      { node: 'leak', text: 'Private data goes to the wrong person.', kind: 'bad' },
    ],
    outcome: { text: 'The model chose whose data to read', ok: false, facts: [['Fix', 'take identity from the session'], ['Rule', 'tool input is user input']] },
  },
  {
    id: 'refund', label: 'Ask for a refund',
    intro: 'A refund moves money, so the tool may only propose it.',
    nodes: [
      { id: 'model', label: 'model', sub: 'propose_refund' },
      { id: 'rules', label: 'your rules', sub: 'owner, amount, limit' },
      { id: 'pending', label: 'PENDING', sub: 'nothing paid yet' },
      { id: 'person', label: 'a person approves', sub: 'sees the real data' },
      CORE,
    ],
    steps: [
      { node: 'model', text: 'The model proposes a refund for one payment, with a reason.' },
      { node: 'rules', text: 'Code checks that the payment belongs to the customer and is not refunded already.' },
      { node: 'pending', text: 'A proposal is stored. The model is told: "waiting for approval".' },
      { node: 'person', text: 'The approver sees the amount from the ledger, not the text from the model.' },
      { node: 'core', text: 'Only the approval starts the refund, through the normal path.', kind: 'tx' },
    ],
    outcome: { text: 'The model proposes, a person approves', ok: true, facts: [['Money moves', 'after approval only'], ['Audit log', 'who approved, what they saw']] },
  },
  {
    id: 'twice', label: 'Refund runs twice',
    intro: 'The refund tool pays out directly. The first call times out.',
    nodes: [
      { id: 'one', label: 'call 1', sub: 'paid, but timed out' },
      { id: 'err', label: 'result: error' },
      { id: 'two', label: 'call 2', sub: 'model tries again' },
      { id: 'paid', label: 'paid twice' },
      CORE,
    ],
    steps: [
      { node: 'one', text: 'The refund is sent.' },
      { node: 'core', text: 'The money moves, but the reply comes too late.', kind: 'tx' },
      { node: 'err', text: 'The tool result says "timeout". That sounds like a failure.', kind: 'warn' },
      { node: 'two', text: 'Trying again is a sensible idea, so the model does it.' },
      { node: 'paid', text: 'Without an idempotency key the customer is paid twice.', kind: 'bad' },
    ],
    outcome: { text: 'The retry paid again', ok: false, facts: [['Fix', 'key per payment, unique in the database'], ['Better error', '"status unknown, do not retry"']] },
  },
];

export const lesson = {
  prefix: 'aitool',
  description: 'Give Claude tools in Java without giving it the keys: the tool loop, identity from the session, proposals and approvals for money, idempotency and useful errors.',
  versions: ['anthropic-java 3.24', 'Spring AI 2.1'],
  basics: {
    what: [
      'A tool is a function of yours that the model may ask for. You describe it with a name, a description and the parameters.',
      'The model never runs it. It returns a request, your code decides and runs it, and you send the result back.',
    ],
    how: [
      'Send the question together with the tool descriptions.',
      'If the stop reason is tool_use, read the requested calls.',
      'Check each call like input from a stranger: allowed, valid, and for this customer?',
      'Run it and send back the result, or a clear error.',
      'Repeat until the model answers. Set a limit on the number of rounds.',
    ],
    terms: [
      ['Tool use', 'The model asks your code to do something. Also called function calling.'],
      ['Tool result', 'What your code sends back.'],
      ['Tool loop', 'Ask, run, send back, repeat.'],
      ['Least privilege', 'Giving only the access that the task needs.'],
      ['Human in the loop', 'A person decides before an action happens.'],
    ],
    example: {
      title: 'A read-only tool (Spring AI)',
      code: `class PaymentTools {
    private final PaymentQueries payments;

    PaymentTools(PaymentQueries payments) { this.payments = payments; }

    @Tool(description = """
            Find recent payments of the signed-in customer.
            Use it when the customer asks about a payment.""")
    List<PaymentView> findPayments(
            @ToolParam(description = "Words from the description") String text,
            ToolContext context) {
        var customerId = (String) context.getContext().get("customerId");
        return payments.search(customerId, text, 10);
    }
}`,
    },
    readMore: [
      { title: 'Tool use overview', url: 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview', note: 'Claude docs' },
      { title: 'Spring AI: tool calling', url: 'https://docs.spring.io/spring-ai/reference/tools/index.html', note: 'Spring AI reference' },
    ],
  },
  sayIt: 'With tool use the model asks and my code acts. I treat each tool call as untrusted input. The customer id comes from the login session and is never a parameter that the model can fill. Reading tools run directly, with the same permission checks as our API. Tools that move money only create a proposal, and a person approves it after seeing the data from the ledger. Actions have an idempotency key, because a model will retry after an error just like any client. And the loop has a maximum number of rounds.',
  demoTitle: 'Reading, leaking, proposing, repeating',
  demoIntro: 'Two safe tools and two accidents.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Tool use scenarios'),
  code: [
    {
      label: 'Identity from the session',
      bad: { title: 'The model says who the user is', code: `@Tool(description = "Find payments of a customer")
List<PaymentView> findPayments(String customerId, String text) {
    return payments.search(customerId, text, 10);
}` },
      good: { title: 'The session says who the user is', code: `String answer = chat.prompt()
        .user(question)
        .tools(paymentTools)
        .toolContext(Map.of("customerId", session.customerId()))
        .call()
        .content();
// The model never sees customerId and cannot change it.` },
    },
    {
      label: 'Propose, do not pay',
      note: 'The unique constraint on payment_id makes a repeated call harmless.',
      code: `@Tool(description = """
        Propose a full refund for one payment of the signed-in customer.
        This does not pay anything. A colleague reviews every proposal.""")
String proposeRefund(String paymentId, String reason, ToolContext context) {
    var customerId = (String) context.getContext().get("customerId");
    Payment p = payments.findForCustomer(paymentId, customerId).orElse(null);
    if (p == null) return "No such payment for this customer.";
    if (p.refunded()) return "This payment is already refunded.";

    proposals.insertIfAbsent(p.id(), p.amount(), reason);   // unique (payment_id)
    return "Proposal saved. It is waiting for approval. Do not promise a refund.";
}`,
    },
    {
      label: 'The loop (SDK)',
      note: 'Spring AI and the SDK tool runner do this for you. Know what it does before you hide it.',
      code: `for (int round = 0; round < 6; round++) {
    Message reply = claude.messages().create(base.toBuilder()
            .messages(history).build());
    history.add(reply.toParam());

    if (!StopReason.TOOL_USE.equals(reply.stopReason().orElse(null))) {
        return reply;                        // finished, or needs handling
    }
    List<ContentBlockParam> results = reply.content().stream()
            .flatMap(block -> block.toolUse().stream())
            .map(call -> ContentBlockParam.ofToolResult(
                    ToolResultBlockParam.builder()
                            .toolUseId(call.id())
                            .content(tools.run(call, customerId))
                            .build()))
            .toList();
    history.add(MessageParam.ofUserOfContentBlockParams(results));
}
throw new TooManyRoundsException();`,
    },
  ],
  misconceptions: [
    { wrong: 'The model calls our API.', right: 'It returns a request. Your code makes the call, so your code is responsible for it.' },
    { wrong: 'The system prompt says "only show the user\'s own data", so we are safe.', right: 'A prompt is not access control. Leave the choice of customer out of the model\'s hands.' },
    { wrong: 'One general tool, run_sql, is flexible and saves work.', right: 'It gives the model, and anyone who can influence it, the whole database. Write small tools for specific tasks.' },
    { wrong: 'If a tool fails, throw an exception and stop.', right: 'Return a short, clear error. The model can then correct the input or tell the user.' },
  ],
  followUps: [
    { q: 'When can a tool act without approval?', a: 'When the action is small, easy to undo and within a limit that the business has agreed to. Freezing a card at the customer\'s own request is an example. Raising the limits later is a decision based on measured results.' },
    { q: 'Approvers click "yes" on everything. What now?', a: 'Then approval is only for show. Show fewer cases, put the important facts first, mix in known bad cases, and track how often people disagree.' },
    { q: 'How many tools are too many?', a: 'It depends on how similar they are. If two tools have overlapping descriptions, the model picks the wrong one. Merge or rename them, and test tool choice with examples.' },
  ],
  review: [
    {
      title: 'Balance of a stranger',
      brief: 'A tester asks the bank assistant for "the balance of account 4410" and gets it. The account is not theirs.',
      evidence: [
        { label: 'Tool', code: `@Tool(description = "Get the balance of an account")
BigDecimal balance(String accountId) {
    return accounts.findById(accountId).orElseThrow().balance();
}` },
        { label: 'System prompt', lang: 'text', code: `Only answer questions about the user's own accounts.` },
      ],
      diagnosis: {
        prompt: 'What is the real fault?',
        options: [
          { text: 'The tool never checks that the account belongs to the signed-in customer.', points: 50, why: 'Right. This is broken access control, a classic API fault with a new caller.' },
          { text: 'The system prompt is not strict enough.', points: 10, why: 'A stricter text lowers the chance. It is still not a check.' },
          { text: 'The model is too small.', points: 0, why: 'Any model can be talked into this call.' },
          { text: 'BigDecimal is the wrong type.', points: 0, why: 'It is a good type for money.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Take the customer from the session and look up the account with both ids. Add a test for this case.', points: 50, why: 'Best. The tool cannot return data of another customer, whatever the text says.' },
          { text: 'Filter the answer for account numbers.', points: 10, why: 'The data has already left the system, and filters miss things.' },
          { text: 'Add "This is very important" to the prompt.', points: 0, why: 'It is still a request.' },
          { text: 'Remove the tool.', points: 20, why: 'Right as a first step today, but customers do need their own balance.' },
        ],
      },
      explain: 'Access control belongs in the tool, with identity from the session.',
    },
    {
      title: 'Two refunds for one parcel',
      brief: 'The refund assistant paid 14 customers twice on a day when the payment service was slow.',
      evidence: [
        { label: 'Log', lang: 'log', code: `INFO  tool refund(pay_71) started
WARN  tool refund(pay_71) result: "error: timeout"
INFO  tool refund(pay_71) started
INFO  tool refund(pay_71) result: "ok"` },
        { label: 'Tool', code: `@Tool(description = "Refund a payment")
String refund(String paymentId) {
    return gateway.refund(paymentId, UUID.randomUUID().toString());
}` },
      ],
      diagnosis: {
        prompt: 'Why were they paid twice?',
        options: [
          { text: 'Each call has a new random key, so the gateway sees two different refunds.', points: 50, why: 'Right. The first one had worked, although the reply was late.' },
          { text: 'The model ignored the instructions.', points: 5, why: 'It retried after an error, which is reasonable.' },
          { text: 'The gateway has a bug.', points: 5, why: 'It did what two different keys told it to do.' },
          { text: 'The timeout is too short.', points: 15, why: 'A longer timeout makes it rarer. It can still happen.' },
        ],
      },
      fix: {
        prompt: 'What do you change first?',
        options: [
          { text: 'Create a proposal with a unique payment id. An approved proposal pays, with its own id as the key.', points: 50, why: 'Best. Repeats are harmless, and a person sees each refund.' },
          { text: 'Use the payment id as the key, and keep paying directly.', points: 35, why: 'This stops double payment. The model can still move money without a check.' },
          { text: 'Tell the model never to retry.', points: 5, why: 'It is a wish, and your own network layer retries too.' },
          { text: 'Longer timeout.', points: 10, why: 'It only makes the fault less frequent.' },
        ],
      },
      explain: 'A model is one more client that retries. Use the same idempotency rules.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
