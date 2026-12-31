// Distributed systems: consistent hashing, virtual nodes, and routing in a sharded database such as MongoDB.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const KEYS = { id: 'keys', lane: 'side', label: 'Keys', sub: '1 million accounts' };

const SCENARIOS = [
  {
    id: 'modulo', label: 'hash % servers',
    intro: 'Keys are spread over 4 cache servers with hash(key) % 4. A fifth server is added.',
    nodes: [
      { id: 'four', label: 'hash % 4', sub: 'works well' },
      { id: 'five', label: 'hash % 5', sub: 'one server more' },
      { id: 'moved', label: '80% have moved', sub: 'cache misses' },
      { id: 'db', label: 'database', sub: 'gets it all' },
      KEYS,
    ],
    steps: [
      { node: 'keys', text: 'Every key has a home that can be calculated.' },
      { node: 'four', text: 'With 4 servers the load is even.' },
      { node: 'five', text: 'The formula changes, so almost every key gets a new home.' },
      { node: 'moved', text: 'Only 1 key in 5 stays where it was.', kind: 'bad' },
      { node: 'db', text: 'The caches look empty, and 800,000 keys are loaded from the database again.', kind: 'bad' },
    ],
    outcome: { text: '80% of keys move', ok: false, facts: [['Ideal', '20% move to the new server'], ['Cause', 'the number of servers is in the formula']] },
  },
  {
    id: 'ring', label: 'The ring',
    intro: 'Servers and keys are placed on a circle by their hash. A key belongs to the next server clockwise.',
    nodes: [
      { id: 'place', label: 'servers A to D', sub: 'on the circle' },
      { id: 'key', label: 'key k', sub: 'next one clockwise: C' },
      { id: 'add', label: 'E joins', sub: 'between B and C' },
      { id: 'few', label: 'only that part moves', sub: 'from C to E' },
      KEYS,
    ],
    steps: [
      { node: 'place', text: 'Each server has a position that depends only on its own name.' },
      { node: 'key', text: 'The rule does not contain the number of servers.' },
      { node: 'add', text: 'E takes a place on the circle.' },
      { node: 'few', text: 'Keys between B and E now belong to E. They came from C.' },
      { node: 'keys', text: 'All the other keys stay. This is consistent hashing.', kind: 'ok' },
    ],
    outcome: { text: 'Only one slice of keys moves', ok: true, facts: [['On average', '1/5 of the keys, with 5 servers'], ['Problem', 'the slices are uneven']] },
  },
  {
    id: 'virtual', label: 'Virtual nodes',
    intro: 'With one point per server, chance decides who gets a large slice. Now each server gets 200 points.',
    nodes: [
      { id: 'uneven', label: 'one point each', sub: 'one has 45%' },
      { id: 'many', label: '200 points each', sub: 'mixed on the circle' },
      { id: 'even', label: 'about 25% each' },
      { id: 'fail', label: 'B fails', sub: 'all others share' },
      KEYS,
    ],
    steps: [
      { node: 'uneven', text: 'Random positions give large and small gaps.', kind: 'warn' },
      { node: 'many', text: 'Many small slices per server even this out.' },
      { node: 'even', text: 'Each server has roughly the same share.', kind: 'ok' },
      { node: 'fail', text: 'When B fails, its 200 slices go to all the others, not to one neighbour.' },
      { node: 'keys', text: 'A larger server can simply get more points.' },
    ],
    outcome: { text: 'Even load, shared failure', ok: true, facts: [['Used by', 'Cassandra, many caches'], ['Large servers', 'more points']] },
  },
  {
    id: 'mongo', label: 'Queries in a sharded database',
    intro: 'A MongoDB collection of payments is sharded by accountId over 4 shards.',
    nodes: [
      { id: 'router', label: 'router (mongos)', sub: 'knows the map' },
      { id: 'one', label: 'find by accountId', sub: '1 shard' },
      { id: 'all', label: 'find by status', sub: '4 shards' },
      { id: 'bal', label: 'balancer', sub: 'moves ranges' },
      KEYS,
    ],
    steps: [
      { node: 'router', text: 'Applications talk to the router, never directly to a shard.' },
      { node: 'one', text: 'With the shard key in the query, one shard answers.', kind: 'ok' },
      { node: 'all', text: 'Without it, the router must ask every shard and merge.', kind: 'warn' },
      { node: 'keys', text: 'The map says which range of key values is on which shard.', kind: 'tx' },
      { node: 'bal', text: 'When a shard is added, ranges move over in the background.' },
    ],
    outcome: { text: 'Shard key in the query: one shard', ok: true, facts: [['With the key', 'targeted'], ['Without it', 'broadcast to all shards']] },
  },
];

export const lesson = {
  prefix: 'dshash',
  description: 'Distributed systems: consistent hashing and sharded storage. Why modulo hashing breaks when servers change, the hash ring, virtual nodes, and targeted versus broadcast queries in MongoDB.',
  versions: ['Distributed systems', 'MongoDB'],
  basics: {
    what: [
      'When data is on many servers, each key needs a home that everyone can work out. And when a server is added or lost, as few keys as possible should move.',
      'Consistent hashing does this. Some databases use it directly, and others keep a map of key ranges.',
    ],
    how: [
      'Simple way: hash(key) % number of servers. Any change in the number moves most keys.',
      'Ring: place servers and keys on a circle. Each key belongs to the next server clockwise.',
      'Give every server many points on the circle, so that the slices are even.',
      'Copies of a key go to the next servers on the ring.',
      'Alternative: a stored map from key ranges to servers, as in MongoDB. It is flexible, but the map must be kept safe.',
    ],
    terms: [
      ['Hash', 'A function that turns a key into an evenly spread number.'],
      ['Hash ring', 'All hash values arranged as a circle.'],
      ['Virtual node', 'One of many points that belong to the same server.'],
      ['Rebalancing', 'Moving data after servers change.'],
      ['Targeted query', 'It contains the shard key, so one shard can answer.'],
      ['Broadcast query', 'It has no shard key, so all shards are asked.'],
    ],
    example: {
      title: 'How many keys move from 4 to 5 servers?', lang: 'text',
      code: `hash % n           about 80%
consistent hashing about 20%  (the best possible)`,
    },
    readMore: [
      { title: 'Sharding', url: 'https://www.mongodb.com/docs/manual/sharding/', note: 'MongoDB manual: router, chunks, targeted and broadcast queries' },
      { title: 'Cassandra architecture', url: 'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html', note: 'The token ring and virtual nodes' },
    ],
  },
  sayIt: 'If I spread keys with hash modulo the number of servers, adding one server moves most of the keys. For a cache, that means a wave of misses hitting the database. With consistent hashing, servers and keys are on a ring and each key belongs to the next server clockwise, so going from 4 to 5 servers moves only about a fifth. I give each server many virtual nodes, which evens out the load and spreads the work of a failed server over all the others. In a sharded database I also make sure that common queries contain the shard key, because otherwise the router has to ask every shard.',
  demoTitle: 'Add a server without moving everything',
  demoIntro: 'Modulo, the ring, virtual nodes and a real sharded database.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Consistent hashing scenarios'),
  code: [
    {
      label: 'A hash ring in Java',
      code: `class HashRing {
    private final NavigableMap<Long, String> ring = new TreeMap<>();

    void add(String server) {
        for (int i = 0; i < 200; i++) ring.put(hash(server + "#" + i), server);
    }

    void remove(String server) {
        for (int i = 0; i < 200; i++) ring.remove(hash(server + "#" + i));
    }

    String serverFor(String key) {
        var next = ring.ceilingEntry(hash(key));                       // clockwise
        return (next != null ? next : ring.firstEntry()).getValue();   // around the end
    }

    private static long hash(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(UTF_8));
            return ByteBuffer.wrap(d).getLong();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}`,
    },
    {
      label: 'Queries on a sharded collection', lang: 'text',
      bad: { title: 'Asks every shard', code: `db.payments.find({ status: "FAILED" })

// no shard key: the router sends this
// to all shards and merges the answers` },
      good: { title: 'Asks one shard', code: `sh.shardCollection("bank.payments", { accountId: "hashed" })

db.payments.find({ accountId: 7, status: "FAILED" })` },
    },
  ],
  misconceptions: [
    { wrong: 'Consistent hashing means that no keys move.', right: 'Some must move, or the new server would be empty. It keeps the number as small as possible.' },
    { wrong: 'The ring alone gives even load.', right: 'You need virtual nodes. And even then, a single very popular key stays on one server.' },
    { wrong: 'Java\'s hashCode() is good enough for a ring.', right: 'Similar strings get similar values, so they end up close together. Use a hash that spreads them well.' },
    { wrong: 'A sharded database makes all queries faster.', right: 'Queries without the shard key can get slower, because every shard has to answer.' },
  ],
  followUps: [
    { q: 'How do you handle one very popular key?', a: 'Copy it: keep it in a local cache on every caller, or store it under several names and pick one at random.' },
    { q: 'Where do replicas go on the ring?', a: 'On the next different physical servers clockwise, best in different zones. Skip virtual nodes of a server that you already have.' },
    { q: 'Ring or stored map?', a: 'A ring needs no central map and suits caches. A map lets you move a single busy range and supports range queries, but all routers need the current version.' },
    { q: 'How do you move data while the system is running?', a: 'Copy the range, apply the changes made in the meantime, switch the map, then delete the old copy. Requests with an old map are sent to the new place.' },
  ],
  quiz: [
    {
      q: 'You use hash(key) % 4 and add a fifth server. About how many keys move?',
      options: ['5%', '20%', '80%', 'None'],
      answer: 2, explain: 'Only 1 in 5 hash values gives the same result for % 4 and % 5.',
    },
    {
      q: 'And with consistent hashing?',
      options: ['About 20%', 'About 80%', 'All of them', 'None'],
      answer: 0, explain: 'The new server takes its fair share, one fifth, and nothing else moves.',
    },
    {
      q: 'What do virtual nodes improve?',
      options: ['Encryption', 'They spread load evenly, also when a server fails', 'They make keys shorter', 'They remove the need for replicas'],
      answer: 1, explain: 'Many small slices even out, and a failed server\'s slices go to many others.',
    },
    {
      q: 'A MongoDB collection is sharded by accountId. Which query asks all shards?',
      options: ['find({accountId: 7})', 'find({accountId: 7, status: "NEW"})', 'find({accountId: {$in: [7]}})', 'find({status: "NEW"})'],
      answer: 3, explain: 'Without the shard key, the router cannot know where to look.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
