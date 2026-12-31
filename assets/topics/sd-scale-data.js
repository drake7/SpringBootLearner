// System design: scaling a database with indexes, replicas and shards, and what CAP means for each.
// The demo shows an index, stale replica reads, a good and a bad shard key, and a network partition.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const PRIMARY = { id: 'db', lane: 'side', label: 'Primary database', sub: 'accepts all writes' };

const SCENARIOS = [
  {
    id: 'index', label: 'First: an index',
    intro: 'The query "latest transfers of one account" takes 4 seconds. The table has 200 million rows.',
    nodes: [
      { id: 'query', label: 'WHERE account_id = 7', sub: 'ORDER BY created_at DESC' },
      { id: 'scan', label: 'full scan', sub: '200 million rows' },
      { id: 'index', label: 'index', sub: '(account_id, created_at)' },
      { id: 'fast', label: 'a few milliseconds', sub: 'reads 20 entries' },
      PRIMARY,
    ],
    steps: [
      { node: 'query', text: 'The app wants the 20 newest rows of one account.' },
      { node: 'scan', text: 'With no useful index, the database reads the whole table.', kind: 'bad' },
      { node: 'index', text: 'An index on account first and time second keeps those rows next to each other.' },
      { node: 'fast', text: 'The database jumps to account 7 and reads 20 entries in order.', kind: 'ok' },
      { node: 'db', text: 'Each index makes writes a little slower, so add only the ones that queries need.' },
    ],
    outcome: { text: '4 seconds down to milliseconds', ok: true, facts: [['Try first', 'cheapest fix'], ['Cost', 'slower writes, more disk']] },
  },
  {
    id: 'replica', label: 'Read replicas and lag',
    intro: 'Reads are 95% of the load, so two replicas are added. A user changes their address and reloads the page.',
    nodes: [
      { id: 'write', label: 'save new address' },
      { id: 'copy', label: 'copying', sub: '300 ms behind' },
      { id: 'read', label: 'page reload', sub: 'reads from a replica' },
      { id: 'old', label: 'old address shown', sub: '"it did not save!"' },
      PRIMARY,
    ],
    steps: [
      { node: 'write', text: 'The write goes to the primary.' },
      { node: 'db', text: 'The primary commits and answers without waiting for the replicas.', kind: 'tx' },
      { node: 'copy', text: 'The change travels to the replicas a moment later.' },
      { node: 'read', text: 'The reload arrives before the change does.' },
      { node: 'old', text: 'The user sees the old value and saves again.', kind: 'bad' },
    ],
    outcome: { text: 'User misses their own write', ok: false, facts: [['Fix', 'read your own data from the primary for a while'], ['Fine for', 'other people\'s data, reports']] },
  },
  {
    id: 'shard', label: 'Shard by account',
    intro: 'Writes now exceed what one primary can take. Data is split over 4 primaries by a hash of the account id.',
    nodes: [
      { id: 'key', label: 'hash(account 7)', sub: 'gives shard 2' },
      { id: 'route', label: 'router', sub: 'knows the map' },
      { id: 'one', label: 'shard 2', sub: 'has all of account 7' },
      { id: 'all', label: 'total per day', sub: 'asks all 4 shards' },
      PRIMARY,
    ],
    steps: [
      { node: 'db', text: 'One primary cannot take more writes, and replicas do not help with writes.' },
      { node: 'key', text: 'The shard key decides where a row lives. Hashing spreads accounts evenly.' },
      { node: 'route', text: 'The router sends the query to a single shard.' },
      { node: 'one', text: 'Everything for one account is together, so its queries stay fast.', kind: 'ok' },
      { node: 'all', text: 'Questions over all accounts must ask each shard and merge the answers.', kind: 'warn' },
    ],
    outcome: { text: 'One account, one shard', ok: true, facts: [['Gain', 'writes and data size'], ['Price', 'joins and transactions across shards']] },
  },
  {
    id: 'hot', label: 'A bad shard key',
    intro: 'Another team shards payments by date, with one shard for each month.',
    nodes: [
      { id: 'today', label: "today's payments", sub: 'all have the same month' },
      { id: 'hot', label: 'December shard', sub: '100% of writes' },
      { id: 'idle', label: '11 other shards', sub: 'nearly idle' },
      { id: 'fix', label: 'hash of account id', sub: 'spreads the writes' },
      PRIMARY,
    ],
    steps: [
      { node: 'today', text: 'New payments always carry the current date.' },
      { node: 'hot', text: 'So every write goes to the same shard.', kind: 'bad' },
      { node: 'idle', text: 'You pay for twelve machines and use one.' },
      { node: 'db', text: 'The write limit is exactly where it was before sharding.', kind: 'bad' },
      { node: 'fix', text: 'Pick a key with many values, even load, and presence in most queries.' },
    ],
    outcome: { text: 'One hot shard takes every write', ok: false, facts: [['Good key', 'many values, even load'], ['Watch', 'very large customers']] },
  },
  {
    id: 'cap', label: 'The network splits (CAP)',
    intro: 'Data is copied between Frankfurt and Dublin. The link between them breaks, and each side still has users.',
    nodes: [
      { id: 'split', label: 'link down', sub: 'both sides alive' },
      { id: 'balance', label: 'account balance', sub: 'must be right' },
      { id: 'likes', label: 'like counter', sub: 'must respond' },
      { id: 'heal', label: 'link back', sub: 'copies merge' },
      PRIMARY,
    ],
    steps: [
      { node: 'split', text: 'Neither side can know what the other one accepts.' },
      { node: 'db', text: 'Now you have to choose for each kind of data. While the link works, you can have both.', kind: 'tx' },
      { node: 'balance', text: 'Balances choose consistency: the side without the majority refuses writes.', kind: 'ok' },
      { node: 'likes', text: 'Likes choose availability: both sides keep counting.' },
      { node: 'heal', text: 'Afterwards the counters are merged. Balances need no repair.', kind: 'ok' },
    ],
    outcome: { text: 'Choose per kind of data', ok: true, facts: [['CP', 'refuse, stay correct'], ['AP', 'answer, repair later']] },
  },
];

export const lesson = {
  prefix: 'sdscale',
  description: 'System design: scaling a database step by step with indexes, read replicas and sharding. Replication lag, choosing a shard key, hot shards, quorums and the CAP theorem in plain words.',
  versions: ['System design', 'PostgreSQL'],
  basics: {
    what: [
      'When a database gets slow there is a ladder to climb. Each step helps with a different problem and costs more than the one before.',
      'An index makes one query cheaper. Replicas share the reads. Shards split the writes and the data.',
    ],
    how: [
      'Index the columns you filter on, then the ones you sort by.',
      'Cache answers that are read often and may be a little old.',
      'Add read replicas. They copy changes from the primary and are usually slightly behind.',
      'Shard as the last step. Each shard holds a part of the rows, chosen by a shard key.',
      'Once data is on several machines, the network between them can fail, and CAP describes the choice you then have.',
    ],
    terms: [
      ['Replication lag', 'How far a replica is behind the primary.'],
      ['Shard key', 'The column that decides where a row lives.'],
      ['Hot shard', 'One shard that gets most of the load.'],
      ['Partition (CAP)', 'The network splits and nodes cannot reach each other.'],
      ['Quorum', 'A majority of copies. If W + R > N, every read overlaps the latest acknowledged write.'],
      ['Failover', 'A replica becomes the new primary.'],
    ],
    example: {
      title: 'The ladder', lang: 'text',
      code: `Slow query            -> index
Same reads repeated   -> cache
Too many reads        -> read replicas
Too many writes       -> bigger machine, then shards
Too much data         -> archive old rows, then shards`,
    },
    readMore: [
      { title: 'Multicolumn indexes', url: 'https://www.postgresql.org/docs/current/indexes-multicolumn.html', note: 'PostgreSQL: why the leading column matters' },
      { title: 'Standby servers', url: 'https://www.postgresql.org/docs/current/warm-standby.html', note: 'PostgreSQL: asynchronous and synchronous replication' },
      { title: 'Write sharding', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html', note: 'DynamoDB: spreading a hot key' },
    ],
  },
  sayIt: 'I climb a ladder. First I look at the slow queries and add the right index. Then I cache what is read often. If reads are still the problem I add replicas, and I send a user\'s own fresh data to the primary because replicas lag. Only when writes or data size are beyond one machine do I shard, with a key that has many values, spreads load evenly and appears in most queries, such as the account id. When the network splits I choose per kind of data: balances refuse writes to stay correct, while counters keep working and are merged later.',
  demoTitle: 'Climb the ladder',
  demoIntro: 'Index, replicate, shard, and then lose the network.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Database scaling scenarios'),
  code: [
    {
      label: 'Index column order', lang: 'text',
      note: 'The column with the equals sign goes first, then the one you sort by.',
      bad: { title: 'Wrong order', code: `CREATE INDEX ON transfer (created_at, account_id);

SELECT * FROM transfer
WHERE account_id = 7
ORDER BY created_at DESC LIMIT 20;
-- walks newest rows of every account until it finds 20` },
      good: { title: 'Filter first, then sort', code: `CREATE INDEX ON transfer (account_id, created_at DESC);

SELECT * FROM transfer
WHERE account_id = 7
ORDER BY created_at DESC LIMIT 20;
-- jumps to account 7, reads 20 entries` },
    },
    {
      label: 'Read your own writes',
      note: 'After a write, send this user to the primary for a few seconds.',
      code: `Profile profile(long userId) {
    boolean justWrote = recentWrites.contains(userId);   // entry expires after 5 s
    return (justWrote ? primary : replica).findProfile(userId);
}`,
    },
    {
      label: 'Pick the shard',
      note: 'Many small buckets make it possible to move data later without rehashing everything.',
      code: `int bucket = Math.floorMod(Long.hashCode(accountId), 1024);  // fixed forever
String shard = bucketMap.get(bucket);                        // may change

// To add a shard, copy some buckets over and update the map.`,
    },
  ],
  misconceptions: [
    { wrong: 'Replicas help with a heavy write load.', right: 'Every replica applies every write. They only share the reads.' },
    { wrong: 'CAP means picking two of three for the whole system.', right: 'Partitions happen whether you like it or not. The choice is what each kind of data does during one.' },
    { wrong: 'Shard early to be ready.', right: 'It makes joins, transactions and reports harder from the first day. Use the cheaper steps first.' },
    { wrong: 'A replica is a backup.', right: 'A wrong DELETE is copied within a second. You still need backups that go back in time.' },
  ],
  followUps: [
    { q: 'Synchronous or asynchronous replication?', a: 'Asynchronous is quicker, but a crash can lose the last writes. Synchronous waits for a replica on each commit. For money, many teams use one synchronous replica nearby and asynchronous ones further away.' },
    { q: 'What if one customer is too large for a shard?', a: 'Give them their own shard, or add a second part to the key, such as customer plus month. Reads for that customer then have to combine several places.' },
    { q: 'What does W + R > N give you?', a: 'With 3 copies, writing to 2 and reading from 2 always overlaps in at least one copy that has the latest acknowledged write.' },
    { q: 'Is there a cost when the network is healthy?', a: 'Yes. Strong consistency across regions means waiting for the other region on each write. The PACELC idea describes this trade between latency and consistency.' },
  ],
  review: [
    {
      title: '"My change was not saved"',
      brief: 'After adding two read replicas, support gets tickets from users whose profile changes disappear and then come back a moment later.',
      evidence: [
        { label: 'Routing rule', lang: 'text', code: `INSERT, UPDATE, DELETE -> primary
SELECT                 -> replica-1, replica-2` },
        { label: 'Replica metrics', lang: 'text', code: `replica-1 lag: 250 ms (peak 1.8 s)
replica-2 lag: 310 ms (peak 2.1 s)
primary CPU:   35%` },
      ],
      diagnosis: {
        prompt: 'What is going on?',
        options: [
          { text: 'Users read from a replica that has not received their write yet.', points: 50, why: 'Right. Every SELECT goes to a replica, and the lag is up to 2 seconds.' },
          { text: 'The primary rolls back some writes.', points: 0, why: 'The change does appear later, so it was committed.' },
          { text: 'An index is missing on the profile table.', points: 5, why: 'That would make it slow, not old.' },
          { text: 'The two replicas are too far behind, so they are broken.', points: 20, why: 'Some lag is normal with asynchronous replication. The routing ignores it.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'For a few seconds after a user writes, read that user\'s data from the primary. Alert when lag grows.', points: 50, why: 'Best. It fixes what users notice and keeps the replicas useful.' },
          { text: 'Send all reads to the primary again.', points: 20, why: 'Correct, but it gives up the benefit of the replicas.' },
          { text: 'Make all replicas synchronous.', points: 15, why: 'Every write gets slower, and a slow replica can block commits.' },
          { text: 'Show a "please wait" message after saving.', points: 5, why: 'It hides the problem and guesses the lag.' },
        ],
      },
      explain: 'Replicas lag. Decide which reads can be old, and send the others to the primary.',
    },
    {
      title: 'Sharding did not help',
      brief: 'Payments were split over 8 shards. One shard runs at 95% CPU and the others at 5%.',
      evidence: [
        { label: 'Shard rule', lang: 'text', code: `shard = country_code
DE -> 1, FR -> 2, ES -> 3, IT -> 4, NL -> 5, BE -> 6, AT -> 7, PT -> 8` },
        { label: 'Payments by country', lang: 'text', code: `DE 88%   FR 5%   ES 2%   other 5%` },
      ],
      diagnosis: {
        prompt: 'Why is one shard hot?',
        options: [
          { text: 'The key has few values and one of them has most of the traffic.', points: 50, why: 'Right. 88% of payments share one key value.' },
          { text: 'Eight shards are too few.', points: 10, why: 'With 100 shards, Germany would still be on one.' },
          { text: 'Shard 1 has slower hardware.', points: 5, why: 'It also gets 88% of the work.' },
          { text: 'The router is overloaded.', points: 0, why: 'The CPU load is on the shard.' },
        ],
      },
      fix: {
        prompt: 'What do you do?',
        options: [
          { text: 'Shard by a hash of the account id through many small buckets, and move buckets over step by step.', points: 50, why: 'Best. Load is even, account queries stay on one shard, and you can move it live.' },
          { text: 'Shard by a random number.', points: 20, why: 'Even load, but every account query must ask all shards.' },
          { text: 'Buy a bigger machine for Germany.', points: 20, why: 'Useful for a few weeks. The skew remains.' },
          { text: 'Shard by payment date.', points: 0, why: 'All new writes would go to one shard.' },
        ],
      },
      explain: 'A good shard key has many values, spreads load evenly and appears in most queries.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
