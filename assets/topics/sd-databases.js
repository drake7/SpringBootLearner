// System design: choosing storage. The demo sends four kinds of data to the store that fits them:
// relational, key-value, wide-column and object storage, plus a wrong choice.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const QUERY = { id: 'query', lane: 'side', label: 'Access pattern', sub: 'how the data is read and written' };

const SCENARIOS = [
  {
    id: 'ledger', label: 'Money: relational',
    intro: 'A transfer takes 50 EUR from one account and adds it to another.',
    nodes: [
      { id: 'need', label: 'two rows change', sub: 'both or neither' },
      { id: 'rules', label: 'rules', sub: 'balance never below 0' },
      { id: 'ask', label: 'new questions', sub: 'by date, country, status' },
      { id: 'pick', label: 'relational database', sub: 'PostgreSQL' },
      QUERY,
    ],
    steps: [
      { node: 'need', text: 'If only one side is written, money disappears.' },
      { node: 'query', text: 'Many rows change together, and reports join several tables.', kind: 'tx' },
      { node: 'rules', text: 'Constraints in the database protect the data even when the code has a bug.' },
      { node: 'ask', text: 'Finance asks something new every month. SQL can answer without a redesign.' },
      { node: 'pick', text: 'ACID transactions, constraints and flexible queries all point the same way.', kind: 'ok' },
    ],
    outcome: { text: 'Relational: transactions and joins', ok: true, facts: [['Strength', 'ACID, constraints, any query'], ['Limit', 'writes go to one primary']] },
  },
  {
    id: 'session', label: 'Sessions: key-value',
    intro: 'Each request looks up a login session by its token, 50,000 times per second.',
    nodes: [
      { id: 'need', label: 'one key', sub: 'one small value' },
      { id: 'ttl', label: 'expires', sub: 'after 30 minutes' },
      { id: 'loss', label: 'if it is lost', sub: 'user logs in again' },
      { id: 'pick', label: 'key-value store', sub: 'Redis' },
      QUERY,
    ],
    steps: [
      { node: 'need', text: 'The token goes in and the session comes out. There are no joins and no searches.' },
      { node: 'query', text: 'Always by key, very often, and with low latency.', kind: 'tx' },
      { node: 'ttl', text: 'Old sessions should disappear without a cleanup job.' },
      { node: 'loss', text: 'Losing a few sessions is annoying, not a disaster, so memory is acceptable.' },
      { node: 'pick', text: 'An in-memory store with expiry fits exactly.', kind: 'ok' },
    ],
    outcome: { text: 'Key-value: one key, very fast', ok: true, facts: [['Strength', 'speed, expiry'], ['Limit', 'no queries on the value']] },
  },
  {
    id: 'events', label: 'Card events: wide-column',
    intro: 'Card terminals write 200,000 events per second. The app shows the latest 50 for one card.',
    nodes: [
      { id: 'need', label: 'huge write rate', sub: 'append only' },
      { id: 'key', label: 'partition: card id', sub: 'sorted by time' },
      { id: 'read', label: 'latest 50', sub: 'one partition' },
      { id: 'pick', label: 'wide-column store', sub: 'Cassandra' },
      QUERY,
    ],
    steps: [
      { node: 'need', text: 'Events are added and never changed, and one machine cannot take them all.' },
      { node: 'query', text: 'There is exactly one important read: newest events for one card.', kind: 'tx' },
      { node: 'key', text: 'The card id decides which machines hold the data, and time decides the order on disk.' },
      { node: 'read', text: 'The query touches one partition and reads 50 neighbouring rows.' },
      { node: 'pick', text: 'Writes scale by adding nodes. A different question later needs another table.', kind: 'ok' },
    ],
    outcome: { text: 'Wide-column: writes scale out', ok: true, facts: [['Strength', 'write volume, known queries'], ['Limit', 'no joins, design per query']] },
  },
  {
    id: 'files', label: 'Documents: object storage',
    intro: 'Customers upload passport photos of about 5 MB each.',
    nodes: [
      { id: 'file', label: '5 MB image', sub: 'written once, read rarely' },
      { id: 'object', label: 'object storage', sub: 'S3' },
      { id: 'meta', label: 'row in the database', sub: 'owner, key, status' },
      { id: 'url', label: 'presigned URL', sub: 'valid for 5 minutes' },
      QUERY,
    ],
    steps: [
      { node: 'file', text: 'The database never looks inside the image. It would only make backups and replicas larger.' },
      { node: 'query', text: 'Store and fetch the whole file, and search only its details.', kind: 'tx' },
      { node: 'object', text: 'Object storage is built for this: cheap, durable and practically without a size limit.' },
      { node: 'meta', text: 'The database keeps the object key and everything you filter on.' },
      { node: 'url', text: 'The app uploads and downloads directly with a short-lived link, so your servers do not carry the bytes.', kind: 'ok' },
    ],
    outcome: { text: 'File in object storage, details in SQL', ok: true, facts: [['Strength', 'price, durability, size'], ['Limit', 'no partial updates or queries']] },
  },
  {
    id: 'wrong', label: 'Chosen by fashion',
    intro: 'A team stores orders in a document database "because it scales". They have 40 orders per second.',
    nodes: [
      { id: 'doc', label: 'order document', sub: 'with a copy of the customer' },
      { id: 'change', label: 'customer moves', sub: '300 copies to update' },
      { id: 'report', label: 'finance report', sub: 'needs joins' },
      { id: 'code', label: 'joins in Java', sub: 'slow and wrong' },
      QUERY,
    ],
    steps: [
      { node: 'doc', text: 'Everything about an order is in one document, so reading one is quick.' },
      { node: 'change', text: 'Copied data has to be updated in many places.', kind: 'warn' },
      { node: 'query', text: 'Nobody listed the queries first, and half of them cross documents.' },
      { node: 'report', text: 'Finance wants revenue by customer, product and month.' },
      { node: 'code', text: 'The application loads thousands of documents and joins them itself.', kind: 'bad' },
    ],
    outcome: { text: 'Joins rebuilt in application code', ok: false, facts: [['Load', 'one PostgreSQL would do'], ['Rule', 'list the queries first']] },
  },
];

export const lesson = {
  prefix: 'sddb',
  description: 'System design: choosing a database. Relational, key-value, document, wide-column and object storage, matched to access patterns, with ACID, common mistakes and interview answers.',
  versions: ['System design'],
  basics: {
    what: [
      'No store is best at everything. Each one makes some reads and writes cheap and others hard.',
      'So start from the access pattern: what you write, how you look it up, how much there is, and what must never be wrong.',
    ],
    how: [
      'List the main reads and writes with rough numbers.',
      'Default to a relational database. It handles more load than most people expect.',
      'Pick something else for a clear reason: key lookups at very high rate, a write volume that one machine cannot take, or large files.',
      'Keep one store as the source of truth. Search indexes and caches are copies you can rebuild.',
    ],
    terms: [
      ['ACID', 'Atomic, consistent, isolated and durable transactions.'],
      ['Key-value', 'Find a value by its key. Redis, DynamoDB.'],
      ['Document', 'JSON-like records with flexible fields. MongoDB.'],
      ['Wide-column', 'Rows grouped by partition key and sorted inside. Cassandra.'],
      ['Object storage', 'Whole files addressed by a key. Amazon S3.'],
      ['Source of truth', 'The copy that wins when copies differ.'],
    ],
    example: {
      title: 'A quick guide', lang: 'text',
      code: `Money, orders, users          relational
Sessions, counters, cache     key-value
Product with varying fields   document, or JSON in PostgreSQL
Sensor and card events        wide-column
Photos, PDFs, backups         object storage
Search by words               search index (as a copy)`,
    },
    readMore: [
      { title: 'Presigned URLs', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html', note: 'Amazon S3 user guide: direct upload and download' },
      { title: 'Cassandra architecture', url: 'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html', note: 'Partitioning, replication and tunable consistency' },
    ],
  },
  sayIt: 'I choose storage from the access pattern. For accounts, payments and orders I use a relational database, because several rows change together and the business keeps asking new questions. I add a key-value store for sessions and hot lookups, and a wide-column store only when the write volume is beyond one primary and I know the queries in advance. Files go to object storage, with their details in the database, and clients upload directly with presigned URLs. One store is the source of truth, and caches and search indexes are copies I can rebuild.',
  demoTitle: 'Match the data to the store',
  demoIntro: 'Four good matches and one that hurts.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Database choice scenarios'),
  code: [
    {
      label: 'Relational: a safe transfer', lang: 'text',
      note: 'Both updates commit together, and the check stops an overdraft.',
      code: `BEGIN;
UPDATE account SET balance = balance - 5000
 WHERE id = 1 AND balance >= 5000;      -- 0 rows updated? ROLLBACK
UPDATE account SET balance = balance + 5000
 WHERE id = 2;
COMMIT;`,
    },
    {
      label: 'Wide-column: table per query', lang: 'text',
      note: 'The first key picks the partition. The second one sorts inside it.',
      code: `CREATE TABLE events_by_card (
  card_id  uuid,
  at       timestamp,
  event_id uuid,
  amount   bigint,
  PRIMARY KEY ((card_id), at, event_id)
) WITH CLUSTERING ORDER BY (at DESC, event_id ASC);

SELECT * FROM events_by_card WHERE card_id = ? LIMIT 50;`,
    },
    {
      label: 'Files: where the bytes go', lang: 'text',
      bad: { title: 'Bytes in the database', code: `CREATE TABLE document (
  id      bigint PRIMARY KEY,
  content bytea          -- 5 MB per row
);` },
      good: { title: 'Bytes in object storage', code: `CREATE TABLE document (
  id         bigint PRIMARY KEY,
  owner_id   bigint NOT NULL,
  object_key text   NOT NULL,   -- kyc/2026/12/9f3c.jpg
  status     text   NOT NULL    -- UPLOADING, READY
);` },
    },
  ],
  misconceptions: [
    { wrong: 'SQL databases do not scale.', right: 'One well-indexed primary with read replicas handles thousands of transactions per second. Most systems never need more.' },
    { wrong: 'NoSQL means no schema to think about.', right: 'You have to know your queries earlier, because the layout decides which ones are possible.' },
    { wrong: 'NoSQL databases have no transactions.', right: 'Several do, for example MongoDB and DynamoDB, with limits. Check what the product offers.' },
    { wrong: 'More kinds of database make a better design.', right: 'Each one needs backups, monitoring and somebody who knows it. Add one only for a reason you can name.' },
  ],
  followUps: [
    { q: 'How do you keep a search index in step with the database?', a: 'Write to the database only, then update the index from change events or an outbox. It will be slightly behind, and you can rebuild it from the source of truth.' },
    { q: 'What do the letters in ACID mean in practice?', a: 'Atomic: all or nothing. Consistent: constraints hold. Isolated: parallel transactions do not disturb each other, up to the isolation level. Durable: committed data survives a crash.' },
    { q: 'When is a document database a good choice?', a: 'When you read and write one whole thing at a time and its fields vary, such as a product catalogue or a form definition.' },
    { q: 'What if an upload is started but never finished?', a: 'Save the row as UPLOADING first, mark it READY when storage confirms the file, and clean up old unfinished ones with a job or a lifecycle rule.' },
  ],
  quiz: [
    {
      q: 'You need to debit one account and credit another. What matters most?',
      options: ['A flexible schema', 'A transaction over both rows', 'Very high write throughput', 'Expiry of old rows'],
      answer: 1, explain: 'Both changes must happen or neither. That is what ACID transactions give you.',
    },
    {
      q: 'Where should 5 MB ID photos be stored?',
      options: ['In a bytea column', 'In Redis', 'In the message broker', 'In object storage, with the key in the database'],
      answer: 3, explain: 'The database keeps the details that you search on, and the bytes stay out of it.',
    },
    {
      q: 'What should you write down before choosing a database?',
      options: ['The main reads and writes, with rough numbers', 'The vendor price list', 'The class diagram', 'The number of microservices'],
      answer: 0, explain: 'Access patterns decide which store makes your common operations cheap.',
    },
    {
      q: 'In Cassandra, events are partitioned by card id. Which query is a poor fit?',
      options: ['Latest 50 events for a card', 'Events for a card since Monday', 'All events above 1,000 EUR across all cards', 'Add an event to a card'],
      answer: 2, explain: 'It has no partition key, so every node would have to scan. Use another table or an analytics store.',
    },
    {
      q: 'Your app has 300 writes per second and needs reports with joins. Best start?',
      options: ['A sharded document database', 'Cassandra with 12 nodes', 'One relational primary with a replica for reports', 'Files in object storage'],
      answer: 2, explain: 'This is well within one relational database, and reports can read from the replica.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
