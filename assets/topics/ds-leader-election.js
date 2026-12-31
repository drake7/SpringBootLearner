// Distributed systems: leader election with a coordination service, session loss, split brain and fencing.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const COORD = { id: 'zk', lane: 'side', label: 'Coordination service', sub: 'ZooKeeper: 3 or 5 servers' };

const SCENARIOS = [
  {
    id: 'elect', label: 'Choose a leader',
    intro: 'Three copies of a payout service start. Only one of them may run the payout job.',
    nodes: [
      { id: 'a', label: 'copy A', sub: 'gets number 1' },
      { id: 'b', label: 'copy B', sub: 'gets number 2' },
      { id: 'c', label: 'copy C', sub: 'gets number 3' },
      { id: 'lead', label: 'A leads', sub: 'lowest number' },
      COORD,
    ],
    steps: [
      { node: 'zk', text: 'Each copy creates a small entry under /election. The service adds a rising number to the name.', kind: 'tx' },
      { node: 'a', text: 'A was first and has number 1.' },
      { node: 'b', text: 'B has number 2 and watches entry 1.' },
      { node: 'c', text: 'C has number 3 and watches entry 2, not entry 1.' },
      { node: 'lead', text: 'The lowest number is the leader. All copies reach the same answer without talking to each other.', kind: 'ok' },
    ],
    outcome: { text: 'One leader, everyone agrees', ok: true, facts: [['Entry type', 'ephemeral and sequential'], ['Each copy watches', 'only the one before it']] },
  },
  {
    id: 'crash', label: 'The leader crashes',
    intro: 'Copy A loses power in the middle of the day.',
    nodes: [
      { id: 'a', label: 'A is gone', sub: 'no heartbeats' },
      { id: 'gone', label: 'entry 1 removed', sub: 'session timed out' },
      { id: 'b', label: 'B is told', sub: 'and checks the list' },
      { id: 'lead', label: 'B leads' },
      COORD,
    ],
    steps: [
      { node: 'a', text: 'A no longer sends heartbeats.' },
      { node: 'zk', text: 'The service waits for the session timeout, for example 10 seconds.', kind: 'tx' },
      { node: 'gone', text: 'The entry was tied to the session, so it disappears by itself.' },
      { node: 'b', text: 'Only B was watching entry 1, so only B wakes up.' },
      { node: 'lead', text: 'B has the lowest number now and starts to lead. C noticed nothing.', kind: 'ok' },
    ],
    outcome: { text: 'New leader after the timeout', ok: true, facts: [['Gap without a leader', 'about the session timeout'], ['Woken up', 'one copy, not all']] },
  },
  {
    id: 'herd', label: 'Everyone watches the leader',
    intro: 'Another team has 1,000 copies, and each of them watches the leader entry.',
    nodes: [
      { id: 'die', label: 'leader stops' },
      { id: 'all', label: '999 wake up', sub: 'at the same moment' },
      { id: 'ask', label: '999 list calls', sub: 'each returns 999 names' },
      { id: 'slow', label: 'timeouts', sub: 'sessions are lost' },
      COORD,
    ],
    steps: [
      { node: 'die', text: 'One entry disappears.' },
      { node: 'all', text: 'All the others are told at once.', kind: 'warn' },
      { node: 'ask', text: 'Each of them reads the whole list to learn that it is not the leader.', kind: 'bad' },
      { node: 'zk', text: 'The service has to send almost a million names.', kind: 'bad' },
      { node: 'slow', text: 'Heartbeats are answered late, more sessions end, and the next wave starts.', kind: 'bad' },
    ],
    outcome: { text: 'Herd effect overloads the service', ok: false, facts: [['Fix', 'watch only the entry before yours'], ['Then', 'one crash wakes one copy']] },
  },
  {
    id: 'zombie', label: 'The leader that was only asleep',
    intro: 'Leader A freezes for 20 seconds in a garbage collection pause. The session timeout is 10 seconds.',
    nodes: [
      { id: 'pause', label: 'A freezes', sub: '20 s' },
      { id: 'b', label: 'B leads', sub: 'token 34' },
      { id: 'wake', label: 'A wakes up', sub: 'still thinks it leads' },
      { id: 'db', label: 'database', sub: 'rejects token 33' },
      COORD,
    ],
    steps: [
      { node: 'pause', text: 'From the outside, a frozen process looks the same as a dead one.' },
      { node: 'zk', text: 'The session of A ends.', kind: 'tx' },
      { node: 'b', text: 'B becomes leader and gets a higher number, token 34.' },
      { node: 'wake', text: 'A continues with the next line of code, which writes a payout.', kind: 'warn' },
      { node: 'db', text: 'The write carries token 33. The database has already seen 34, so it refuses. This is called fencing.', kind: 'ok' },
    ],
    outcome: { text: 'Old leader is fenced off', ok: true, facts: [['Without a token', 'two leaders write'], ['Rule', 'the resource checks the token']] },
  },
];

export const lesson = {
  prefix: 'dslead',
  description: 'Distributed systems: leader election with ZooKeeper. Ephemeral sequential entries, session timeouts, the herd effect, split brain and fencing tokens, with Apache Curator in Java.',
  versions: ['Distributed systems', 'Apache Curator'],
  basics: {
    what: [
      'Some work must be done by exactly one machine: running a payout job, or deciding who owns which data. The machines have to agree on who that is, even when some of them fail.',
      'Reaching agreement is hard to write yourself. So we use a small, very reliable service for it, such as ZooKeeper, etcd or Consul.',
    ],
    how: [
      'Each copy registers an entry that lives only as long as its connection.',
      'The entry with the lowest number is the leader.',
      'Every other copy watches the entry just before its own.',
      'When the leader fails, its entry disappears and the next copy takes over.',
      'A leader can lose its role without noticing, so give each leader a rising number and let the database check it.',
    ],
    terms: [
      ['Ephemeral entry', 'Removed when the session of its owner ends.'],
      ['Session timeout', 'How long silence is accepted before a copy counts as dead.'],
      ['Quorum', 'A majority. 5 servers keep working when 2 fail.'],
      ['Split brain', 'Two machines both believe that they are the leader.'],
      ['Fencing token', 'A rising number that lets a resource refuse an old leader.'],
    ],
    example: {
      title: 'Smallest example (Curator)',
      code: `LeaderLatch latch = new LeaderLatch(client, "/payouts/leader", podName);
latch.start();

if (latch.hasLeadership()) {
    runPayouts();
}`,
    },
    readMore: [
      { title: 'ZooKeeper recipes', url: 'https://zookeeper.apache.org/doc/current/recipes', note: 'Leader election and the herd effect' },
      { title: 'Leader latch', url: 'https://curator.apache.org/docs/recipes-leader-latch', note: 'Apache Curator: how to use it and handle lost connections' },
    ],
  },
  sayIt: 'When one job must run on only one copy, I use a coordination service such as ZooKeeper, or a Kubernetes lease. Each copy creates an ephemeral, numbered entry. The lowest number leads, and every copy watches only the one before it, so a crash wakes one copy and not all of them. The part people forget is a leader that was paused: it can wake up after somebody else took over and still write. So I give each leader a rising token, and the database refuses writes with an older one. If the job is only a nightly task, I first ask whether a database lock would be enough.',
  demoTitle: 'Who is in charge?',
  demoIntro: 'Elect a leader, lose it, and meet one that comes back.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Leader election scenarios'),
  code: [
    {
      label: 'Check at the resource',
      bad: { title: 'Trust the leader', code: `if (latch.hasLeadership()) {
    // a 20 s pause here, and another copy leads now
    payouts.send(batch);
}` },
      good: { title: 'Fence with a token', code: `long token = leadership.token();      // rises with each new leader
int rows = jdbc.sql("""
        UPDATE payout_control
           SET last_token = :t, last_batch = :b
         WHERE last_token <= :t""")
    .param("t", token).param("b", batch.id())
    .update();
if (rows == 0) throw new NoLongerLeaderException();` },
    },
    {
      label: 'When a database lock is enough',
      note: 'PostgreSQL gives the lock to one session. It is released when that transaction ends.',
      code: `@Transactional
@Scheduled(cron = "0 0 2 * * *")
public void nightlyPayouts() {
    boolean mine = jdbc.sql("SELECT pg_try_advisory_xact_lock(4711)")
        .query(Boolean.class).single();
    if (!mine) return;          // another copy is running it
    createPayoutRows();         // database work only, unique per account and day
}`,
    },
  ],
  misconceptions: [
    { wrong: 'With a leader election there is never more than one leader.', right: 'For a short time there can be two: a new one, and an old one that has not noticed. Fence the resource.' },
    { wrong: 'A short session timeout is better.', right: 'A long pause or a slow network then looks like a crash, and leadership keeps moving.' },
    { wrong: 'Four coordination servers are safer than three.', right: 'Both survive only one failure, because a majority of four is three. Use 3 or 5.' },
    { wrong: 'A coordination service is a good place for data.', right: 'It is made for small facts such as "who leads". Keep business data in a database.' },
  ],
  followUps: [
    { q: 'Why must a majority agree?', a: 'Two majorities of the same group always share at least one server. So two halves of a split network can never both choose a leader.' },
    { q: 'How do you do this on Kubernetes?', a: 'With a Lease object. One pod writes its name and renews it every few seconds. If it stops, another pod takes the lease over. Client libraries include this.' },
    { q: 'What should a leader do when it loses the connection?', a: 'Stop leading work at once, and check again after reconnecting. It cannot know whether somebody else has taken over.' },
    { q: 'Can you avoid having a leader?', a: 'Often. Let all copies take work from a queue, or give each copy its own part of the data. That also scales better.' },
  ],
  quiz: [
    {
      q: 'Why should each copy watch only the entry before its own?',
      options: ['It uses less disk', 'So that a crash wakes up one copy, not all of them', 'So that there are two leaders', 'ZooKeeper allows only one watch'],
      answer: 1, explain: 'If all copies watch the leader, they all react at once and overload the service.',
    },
    {
      q: 'A leader freezes for longer than its session timeout and then continues. What protects the data?',
      options: ['A longer log', 'Restarting the followers', 'More followers', 'A fencing token that the database checks'],
      answer: 3, explain: 'The old leader does not know that it was replaced. The resource has to refuse it.',
    },
    {
      q: 'You run 5 coordination servers. How many can fail?',
      options: ['2', '1', '3', '4'],
      answer: 0, explain: 'Three of five are still a majority.',
    },
    {
      q: 'What removes the entry of a crashed leader?',
      options: ['The new leader', 'An administrator', 'The coordination service, when the session times out', 'The database'],
      answer: 2, explain: 'The entry is ephemeral. It exists only as long as the session.',
    },
    {
      q: 'A nightly job may run once. You have one PostgreSQL database and 3 pods. What is the simplest solution?',
      options: ['A ZooKeeper cluster', 'A database lock, plus rows that are unique per day', 'Only run one pod', 'A random wait in each pod'],
      answer: 1, explain: 'You already have a place where all the pods meet. The unique key covers the remaining cases.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
