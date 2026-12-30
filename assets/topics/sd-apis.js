// System design: choosing an API style. The demo compares REST, gRPC and webhooks/async replies,
// and shows long-running work and a breaking change.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CONTRACT = { id: 'contract', lane: 'side', label: 'API contract', sub: 'what callers may rely on' };

const SCENARIOS = [
  {
    id: 'rest', label: 'REST for the public',
    intro: 'Partners need to read and create transfers from any language.',
    nodes: [
      { id: 'client', label: 'partner app', sub: 'any language' },
      { id: 'resource', label: '/transfers/42', sub: 'a noun' },
      { id: 'method', label: 'GET', sub: 'safe, cacheable' },
      { id: 'resp', label: '200 + JSON', sub: 'standard status codes' },
      CONTRACT,
    ],
    steps: [
      { node: 'client', text: 'The caller only needs an HTTP client.' },
      { node: 'resource', text: 'The URL names a thing. The things in your domain become resources.' },
      { node: 'method', text: 'The method says what to do with it. GET changes nothing, so caches and retries are safe.' },
      { node: 'resp', text: 'The status code tells every tool on the way whether it worked.' },
      { node: 'contract', text: 'The contract is resources, methods and JSON fields, often described with OpenAPI.', kind: 'ok' },
    ],
    outcome: { text: 'Any client can call it', ok: true, facts: [['Good for', 'public and data-centred APIs'], ['Cost', 'text payloads, several calls per screen']] },
  },
  {
    id: 'grpc', label: 'gRPC between services',
    intro: 'The payment service asks the fraud service for a score 5,000 times per second.',
    nodes: [
      { id: 'proto', label: '.proto file', sub: 'defines the call' },
      { id: 'stub', label: 'generated stub', sub: 'looks like a method' },
      { id: 'wire', label: 'HTTP/2', sub: 'compact binary' },
      { id: 'server', label: 'fraud service', sub: 'deadline 100 ms' },
      CONTRACT,
    ],
    steps: [
      { node: 'proto', text: 'Both sides share one file that defines the methods and messages.' },
      { node: 'stub', text: 'Code generation gives the caller a typed method: score(request).' },
      { node: 'wire', text: 'Messages are small, and many calls share one connection.' },
      { node: 'server', text: 'A deadline travels with the call, so the server can stop when nobody is waiting.', kind: 'ok' },
      { node: 'contract', text: 'It looks like a local call, but it can still be slow, fail, or run twice. Handle all three.', kind: 'warn' },
    ],
    outcome: { text: 'Typed, compact internal calls', ok: true, facts: [['Good for', 'service to service, streaming'], ['Cost', 'browsers need a proxy (gRPC-Web)']] },
  },
  {
    id: 'long', label: 'Work that takes minutes',
    intro: 'A customer asks for a yearly statement, and building it takes about two minutes.',
    nodes: [
      { id: 'post', label: 'POST /statements' },
      { id: 'accepted', label: '202 Accepted', sub: 'Location: /statements/77' },
      { id: 'worker', label: 'background worker', sub: 'builds the file' },
      { id: 'poll', label: 'GET /statements/77', sub: 'RUNNING, then DONE' },
      CONTRACT,
    ],
    steps: [
      { node: 'post', text: 'Holding the connection open for two minutes would run into timeouts on the way.' },
      { node: 'accepted', text: 'Answer at once with an address where the status can be read.', kind: 'ok' },
      { node: 'worker', text: 'The work runs in the background, and a crash does not lose the job.' },
      { node: 'poll', text: 'The client asks for the status, or gets a webhook when it is done.' },
      { node: 'contract', text: 'Callers know up front that the answer comes later.', kind: 'ok' },
    ],
    outcome: { text: 'Fast reply, result later', ok: true, facts: [['Status code', '202 Accepted'], ['Result', 'poll or webhook']] },
  },
  {
    id: 'break', label: 'A breaking change',
    intro: 'The team renames the field amount to amountMinor and deploys on Friday.',
    nodes: [
      { id: 'deploy', label: 'field renamed', sub: 'amount is gone' },
      { id: 'old', label: 'old mobile app', sub: 'still reads amount' },
      { id: 'fail', label: 'shows 0.00', sub: 'for every transfer' },
      { id: 'fix', label: 'add, do not rename', sub: 'send both for a while' },
      CONTRACT,
    ],
    steps: [
      { node: 'deploy', text: 'The server and the web app change together, so tests pass.' },
      { node: 'contract', text: 'Other callers still depend on the old name.', kind: 'warn' },
      { node: 'old', text: 'Mobile users update when they like, and some never do.' },
      { node: 'fail', text: 'The missing field is read as zero.', kind: 'bad' },
      { node: 'fix', text: 'Add the new field, keep the old one, watch who still uses it, then remove it in a new version.' },
    ],
    outcome: { text: 'Old clients broken', ok: false, facts: [['Safe', 'adding optional fields'], ['Breaking', 'renaming, removing, changing meaning']] },
  },
];

export const lesson = {
  prefix: 'sdapi',
  description: 'System design: choosing an API style. REST for public APIs, gRPC between services, 202 Accepted for long-running work, pagination and idempotency, and changing an API without breaking clients.',
  versions: ['System design', 'Spring Boot 4.x'],
  basics: {
    what: [
      'An API is a contract. Callers build on it, so it is much harder to change than the code behind it.',
      'Two styles cover most interviews. REST models things, and callers act on them with HTTP methods. RPC models actions, and callers invoke them like functions.',
    ],
    how: [
      'Hide the inside. Expose what callers need, never your tables.',
      'Pick a style by audience: REST for outside callers and data, gRPC for calls between your own services.',
      'Page every list. Collections grow.',
      'Make retries safe with idempotent operations or an idempotency key.',
      'If the work is slow, reply 202 and let the caller fetch the result later.',
      'Change by adding. Version only when you must break something.',
    ],
    terms: [
      ['Resource', 'A thing with an address, such as /transfers/42.'],
      ['RPC', 'Remote procedure call: calling a function on another machine.'],
      ['Stub', 'Generated client code that hides the network.'],
      ['Idempotent', 'Doing it twice has the same effect as doing it once.'],
      ['Webhook', 'Your server calls the client when something happens.'],
    ],
    example: {
      title: 'The same action, two styles', lang: 'text',
      code: `REST   POST /transfers   {"to": "bo", "amountMinor": 5000}
gRPC   rpc CreateTransfer(CreateTransferRequest) returns (Transfer);`,
    },
    readMore: [
      { title: 'gRPC core concepts', url: 'https://grpc.io/docs/what-is-grpc/core-concepts/', note: 'Call types, deadlines and cancellation' },
      { title: 'Calling REST services', url: 'https://docs.spring.io/spring-boot/reference/io/rest-client.html', note: 'Spring Boot reference: RestClient and HTTP interfaces' },
    ],
  },
  sayIt: 'I pick the API style by who calls it. For partners, browsers and mobile I use REST, because every client speaks HTTP and GETs can be cached. Between our own services with a lot of traffic I use gRPC, since it gives a typed contract, small messages and deadlines. Whatever the style, lists are paged, writes accept an idempotency key so retries are safe, and work that takes longer than a few seconds returns 202 with a status URL. I evolve the contract by adding optional fields, because old mobile apps will keep calling it for years.',
  demoTitle: 'Pick a style, keep the contract',
  demoIntro: 'Follow one call in each style, then break a contract.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'API style scenarios'),
  code: [
    {
      label: 'Accept slow work',
      note: 'Save the job before you answer, so a crash cannot lose it.',
      code: `@PostMapping("/statements")
ResponseEntity<Void> create(@RequestBody StatementRequest request) {
    long id = jobs.save(request);                       // status QUEUED
    return ResponseEntity.accepted()
        .location(URI.create("/statements/" + id))
        .build();
}

@GetMapping("/statements/{id}")
StatementStatus status(@PathVariable long id) {         // QUEUED, RUNNING, DONE + url
    return jobs.status(id);
}`,
    },
    {
      label: 'Page with a cursor', lang: 'text',
      note: 'An offset makes the database walk past every skipped row, and shifts when new rows arrive.',
      bad: { title: 'Offset', code: `GET /transfers?page=5000&size=20

SELECT * FROM transfer
ORDER BY id DESC
LIMIT 20 OFFSET 100000;` },
      good: { title: 'Cursor', code: `GET /transfers?after=918273&size=20

SELECT * FROM transfer
WHERE id < 918273
ORDER BY id DESC
LIMIT 20;` },
    },
    {
      label: 'A gRPC contract', lang: 'text',
      code: `service FraudService {
  rpc Score(ScoreRequest) returns (ScoreReply);
}
message ScoreRequest {
  string transfer_id = 1;    // field numbers are the contract:
  int64 amount_minor = 2;    // never reuse or renumber them
}
message ScoreReply {
  int32 score = 1;
}`,
    },
  ],
  misconceptions: [
    { wrong: 'gRPC is always better because it is faster.', right: 'For a public API, being easy to call matters more. Browsers cannot call gRPC directly.' },
    { wrong: 'A remote call behaves like a local method.', right: 'It can time out after the work was done. Set deadlines and make retries safe.' },
    { wrong: 'You can expose your entities and change them later.', right: 'Then every table change becomes an API change. Keep separate response types.' },
    { wrong: 'Adding /v2 is free.', right: 'You now run two contracts until the last old client is gone.' },
  ],
  followUps: [
    { q: 'Where does GraphQL fit?', a: 'When many different screens need different slices of the same data. The client picks the fields in one request. You pay with harder caching and the need to limit expensive queries.' },
    { q: 'How do you make POST safe to retry?', a: 'The client sends a unique Idempotency-Key. The server stores it with the result, in the same transaction as the change, and returns the stored result for repeats.' },
    { q: 'Polling or webhooks?', a: 'Polling is simple and works behind firewalls. Webhooks are quicker and save calls, but need signatures, retries and an endpoint on the client side. Many payment APIs offer both.' },
    { q: 'How do you know when an old field can go?', a: 'Log which clients still use it, announce a date, and remove it in a new version when usage is close to zero.' },
  ],
  quiz: [
    {
      q: 'A report takes 3 minutes to build. What should POST /reports return?',
      options: ['200 after 3 minutes', '202 with a status URL', '504 Gateway Timeout', '204 No Content'],
      answer: 1, explain: 'Accept the work, then let the client check the status or wait for a webhook.',
    },
    {
      q: 'Which change is safe for existing clients?',
      options: ['Renaming a field', 'Changing cents to euros in the same field', 'Making an optional request field required', 'Adding an optional response field'],
      answer: 3, explain: 'Clients that ignore unknown fields keep working. The other three break or mislead callers.',
    },
    {
      q: 'What is the strongest reason to use gRPC between two internal services?',
      options: ['A shared typed contract, small messages and deadlines', 'Browsers call it directly', 'Responses are cached by CDNs', 'Calls cannot fail'],
      answer: 0, explain: 'These help most when both sides are yours and traffic is high.',
    },
    {
      q: 'Why does OFFSET 100000 get slow?',
      options: ['JSON gets larger', 'The connection pool is too small', 'The database still has to produce and skip those rows', 'It locks the table'],
      answer: 2, explain: 'A cursor on an indexed column starts at the right place instead.',
    },
    {
      q: 'The client times out on POST /transfers and does not know if it worked. What makes a retry safe?',
      options: ['A longer timeout', 'An idempotency key stored with the result', 'Using PUT without an id', 'Sending the request twice at once'],
      answer: 1, explain: 'The server recognises the repeat and returns the first result instead of moving money again.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
