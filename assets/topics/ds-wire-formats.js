// Distributed systems: data on the wire. JSON and Protocol Buffers, schema changes, connection reuse.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const WIRE = { id: 'wire', lane: 'side', label: 'On the wire', sub: 'bytes between two services' };

const SCENARIOS = [
  {
    id: 'json', label: 'Send it as JSON',
    intro: 'A service sends {"id": 150, "currency": "EUR"} to another service.',
    nodes: [
      { id: 'obj', label: 'Java object' },
      { id: 'text', label: 'text', sub: '27 bytes' },
      { id: 'parse', label: 'parse text', sub: 'find names, read digits' },
      { id: 'obj2', label: 'object on the other side' },
      WIRE,
    ],
    steps: [
      { node: 'obj', text: 'Memory addresses mean nothing on another machine, so the object must become bytes.' },
      { node: 'text', text: 'JSON writes every field name in every message.' },
      { node: 'wire', text: 'Without spaces, this message has 27 bytes. Anyone can read it in a log.', kind: 'tx' },
      { node: 'parse', text: 'The receiver looks for names and turns "150" into a number.' },
      { node: 'obj2', text: 'Simple, readable and known everywhere.', kind: 'ok' },
    ],
    outcome: { text: '27 bytes, readable by anyone', ok: true, facts: [['Good for', 'public APIs, debugging'], ['Cost', 'size and parsing']] },
  },
  {
    id: 'proto', label: 'Send it as Protobuf',
    intro: 'The same message. Both sides have the schema: id is field 1, currency is field 2.',
    nodes: [
      { id: 'obj', label: 'generated class' },
      { id: 'bin', label: 'binary', sub: '8 bytes' },
      { id: 'read', label: 'read by number', sub: 'no names' },
      { id: 'obj2', label: 'typed object' },
      WIRE,
    ],
    steps: [
      { node: 'obj', text: 'The class was generated from a .proto file.' },
      { node: 'bin', text: 'Field 1 with 150 takes 3 bytes. Field 2 with "EUR" takes 5.' },
      { node: 'wire', text: 'Together 8 bytes: 08 96 01 12 03 45 55 52.', kind: 'tx' },
      { node: 'read', text: 'The numbers say which field it is. The names are only in the schema.' },
      { node: 'obj2', text: 'Smaller and quicker, but you cannot read it without the schema.', kind: 'ok' },
    ],
    outcome: { text: '8 bytes, schema needed', ok: true, facts: [['Good for', 'many calls between your services'], ['Cost', 'a build step, harder to debug']] },
  },
  {
    id: 'reuse', label: 'A field number is used again',
    intro: 'Field 3 was "discount" and has been deleted. A year later somebody uses 3 for "fee".',
    nodes: [
      { id: 'old', label: 'old sender', sub: '3 = discount 500' },
      { id: 'new', label: 'new receiver', sub: '3 = fee' },
      { id: 'wrong', label: 'fee = 500', sub: 'no error' },
      { id: 'res', label: 'reserved 3', sub: 'compiler refuses' },
      WIRE,
    ],
    steps: [
      { node: 'old', text: 'One service was not updated and still sends the discount.' },
      { node: 'wire', text: 'The message only says "field 3 is 500".', kind: 'tx' },
      { node: 'new', text: 'The new receiver reads field 3 as the fee.' },
      { node: 'wrong', text: 'The customer pays a fee of 5 euros. Nothing fails, nothing is logged.', kind: 'bad' },
      { node: 'res', text: 'When you delete a field, reserve its number. The compiler then stops anyone from using it again.' },
    ],
    outcome: { text: 'Wrong amount without any error', ok: false, facts: [['Rule', 'never reuse a field number'], ['Tool', 'reserved 3;']] },
  },
  {
    id: 'pool', label: 'A new connection each time',
    intro: 'Orders calls payments 1,000 times per second and opens a new connection for each call.',
    nodes: [
      { id: 'open', label: 'connect', sub: '1 round trip' },
      { id: 'tls', label: 'encryption', sub: '1 more round trip' },
      { id: 'ask', label: 'request', sub: '1 round trip' },
      { id: 'pool', label: 'keep it open', sub: 'reuse for the next call' },
      WIRE,
    ],
    steps: [
      { node: 'open', text: 'TCP needs one round trip before any data can be sent.' },
      { node: 'tls', text: 'TLS 1.3 adds one more.' },
      { node: 'ask', text: 'Only now does the real request start.' },
      { node: 'wire', text: 'With 20 ms per round trip, 40 of 60 ms are only preparation.', kind: 'bad' },
      { node: 'pool', text: 'A connection pool pays this price once. The next calls take 20 ms.', kind: 'ok' },
    ],
    outcome: { text: '60 ms becomes 20 ms with reuse', ok: true, facts: [['HTTP/1.1', 'one call at a time per connection'], ['HTTP/2', 'many calls share one']] },
  },
];

export const lesson = {
  prefix: 'dswire',
  description: 'Distributed systems: how services exchange data. JSON versus Protocol Buffers, safe schema changes, why field numbers must never be reused, and why connections should be reused.',
  versions: ['Distributed systems', 'Protocol Buffers'],
  basics: {
    what: [
      'Two services share no memory. Everything they tell each other has to be turned into bytes, sent, and read again.',
      'The format you choose decides how large messages are, how easy they are to debug, and what happens when one side is newer than the other.',
    ],
    how: [
      'Serialization turns an object into bytes. Deserialization is the way back.',
      'JSON is text with field names. Protobuf is binary with field numbers.',
      'Both sides are never updated at the same moment, so old and new versions must understand each other.',
      'Opening a connection costs time, so keep connections open and share them.',
    ],
    terms: [
      ['Serialization', 'Object to bytes.'],
      ['Schema', 'The agreed fields and types of a message.'],
      ['Backward compatible', 'New code can read old messages.'],
      ['Forward compatible', 'Old code can read new messages.'],
      ['Round trip', 'The time for a message to go there and back.'],
    ],
    example: {
      title: 'A Protobuf schema', lang: 'text',
      code: `syntax = "proto3";

message Payment {
  int64  id       = 1;
  string currency = 2;
  reserved 3;                // was: discount
  int64  fee_minor = 4;
}`,
    },
    readMore: [
      { title: 'Proto3 language guide', url: 'https://protobuf.dev/programming-guides/proto3/', note: 'Field numbers, reserved fields and safe changes' },
      { title: 'gRPC core concepts', url: 'https://grpc.io/docs/what-is-grpc/core-concepts/', note: 'Calls on top of Protobuf' },
    ],
  },
  sayIt: 'For public APIs I use JSON, because everybody can read it. Between my own services with a lot of traffic I use Protobuf: messages are much smaller and typed, and the schema is a contract. In both cases old and new versions run at the same time during a deploy, so I only add optional fields. In Protobuf the field number is the identity, so I never change one, and I reserve the numbers of deleted fields. I also reuse connections, since connecting and encryption can take longer than the call itself.',
  demoTitle: 'What really travels between services',
  demoIntro: 'One message in two formats, one dangerous change, and the cost of connecting.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Data format scenarios'),
  code: [
    {
      label: 'Change a message safely', lang: 'text',
      bad: { title: 'Breaks old services', code: `message Payment {
  int64  id        = 1;
  string currency  = 2;
  int64  fee_minor = 3;   // 3 used to be discount
}` },
      good: { title: 'Safe for both sides', code: `message Payment {
  int64  id        = 1;
  string currency  = 2;
  reserved 3;
  reserved "discount";
  int64  fee_minor = 4;   // new number
}` },
    },
    {
      label: 'Reuse the client',
      note: 'The JDK HttpClient keeps connections open, but only if you keep the client.',
      bad: { title: 'New client per call', code: `String load(URI uri) throws Exception {
    var client = HttpClient.newHttpClient();     // connects again every time
    return client.send(HttpRequest.newBuilder(uri).build(),
        BodyHandlers.ofString()).body();
}` },
      good: { title: 'One shared client', code: `private final HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofMillis(500)).build();

String load(URI uri) throws Exception {
    var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(2)).build();
    return client.send(request, BodyHandlers.ofString()).body();
}` },
    },
  ],
  misconceptions: [
    { wrong: 'Protobuf messages describe themselves.', right: 'They contain numbers, not names. Without the schema you cannot tell what field 3 means.' },
    { wrong: 'JSON is always too slow.', right: 'For most services, the database takes far longer than parsing. Measure before you change the format.' },
    { wrong: 'You can rename a Protobuf field number later.', right: 'The number is the field. Renaming the text is safe on the wire, changing the number is not.' },
    { wrong: 'Java serialization is fine between your own services.', right: 'It ties both sides to the same classes, and reading untrusted data with it is a known security risk.' },
  ],
  followUps: [
    { q: 'What happens to a field the receiver does not know?', a: 'Protobuf keeps unknown fields and ignores them in your code. For JSON it depends on the library. Spring Boot sets Jackson up to ignore them.' },
    { q: 'How do you manage schemas for events?', a: 'With a schema registry. It stores each version and rejects a new one that would break existing consumers.' },
    { q: 'Should you compress messages?', a: 'It helps for large text such as JSON lists. For small messages, compression costs more than it saves.' },
    { q: 'What if a message is very large?', a: 'Do not send it. Put the file into object storage and send its key.' },
  ],
  quiz: [
    {
      q: 'What identifies a field in a Protobuf message on the wire?',
      options: ['Its number', 'Its name', 'Its position in the file', 'Its Java type'],
      answer: 0, explain: 'That is why you never change or reuse a number.',
    },
    {
      q: 'You remove field 5 from a message. What should you add?',
      options: ['A comment', 'A new field 5', 'Nothing', 'reserved 5;'],
      answer: 3, explain: 'The compiler then refuses to use the number for something else.',
    },
    {
      q: 'During a rolling deploy, old code receives a message with a new field. What do you want?',
      options: ['An error', 'It ignores the field', 'It stops the deploy', 'It deletes the message'],
      answer: 1, explain: 'This is forward compatibility. Both versions run side by side for a while.',
    },
    {
      q: 'A call takes 60 ms, but the server needs 1 ms. The round trip is 20 ms. What is the likely reason?',
      options: ['JSON is slow', 'The server lies', 'A new encrypted connection for each call', 'Too many threads'],
      answer: 2, explain: 'Connecting and TLS take two round trips before the request even starts.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
