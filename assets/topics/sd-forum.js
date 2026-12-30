// System design case: a public discussion forum (posts, comments, votes, a ranked front page).
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const STORE = { id: 'db', lane: 'side', label: 'Posts database', sub: 'posts, comments, votes' };

const SCENARIOS = [
  {
    id: 'read', label: 'Open the front page',
    intro: '10 million people a day look at about 20 pages each. That is about 2,300 page views per second, against 1 new post.',
    nodes: [
      { id: 'user', label: 'reader', sub: 'not logged in' },
      { id: 'cdn', label: 'CDN', sub: 'page cached for 30 s' },
      { id: 'web', label: 'forum service', sub: 'on a miss' },
      { id: 'cache', label: 'ranked list', sub: 'in Redis' },
      STORE,
    ],
    steps: [
      { node: 'user', text: 'Most visitors only read, and they all see the same front page.' },
      { node: 'cdn', text: 'A copy that is up to 30 seconds old is fine, so the CDN answers most of them.', kind: 'ok' },
      { node: 'web', text: 'Once the copy expires, a request reaches the service.' },
      { node: 'cache', text: 'The ranked list of post ids is already calculated.' },
      { node: 'db', text: 'The 25 posts are loaded by primary key, or from the cache.', kind: 'tx' },
    ],
    outcome: { text: 'Reads rarely reach the database', ok: true, facts: [['Reads', 'about 2,300/s'], ['New posts', 'about 1/s']] },
  },
  {
    id: 'rank', label: 'Rank while reading',
    intro: 'The first version sorts all posts by score each time someone opens the front page.',
    nodes: [
      { id: 'open', label: 'GET /hot' },
      { id: 'score', label: 'score every post', sub: 'votes and age' },
      { id: 'sort', label: 'sort 2 million rows', sub: 'per request' },
      { id: 'job', label: 'ranking job', sub: 'every minute instead' },
      STORE,
    ],
    steps: [
      { node: 'open', text: 'The score falls with age, so it changes all the time.' },
      { node: 'score', text: 'An index cannot help, because the formula contains the current time.' },
      { node: 'db', text: 'Thousands of requests per second each do this work.', kind: 'bad' },
      { node: 'sort', text: 'The database runs at 100% CPU and posting stops working too.', kind: 'bad' },
      { node: 'job', text: 'Calculate the list once a minute from recent posts and share it with everyone.' },
    ],
    outcome: { text: 'Sorting per request melts the database', ok: false, facts: [['Fix', 'rank in the background'], ['Cost', 'a list up to 1 minute old']] },
  },
  {
    id: 'vote', label: 'Vote',
    intro: 'A post goes viral and receives 2,000 votes per second. Each user may vote once.',
    nodes: [
      { id: 'tap', label: 'user votes' },
      { id: 'row', label: 'vote row', sub: 'unique (post, user)' },
      { id: 'event', label: 'vote event', sub: 'to a queue' },
      { id: 'sum', label: 'counter', sub: 'updated in batches' },
      STORE,
    ],
    steps: [
      { node: 'tap', text: 'The app shows the vote at once and sends it.' },
      { node: 'row', text: 'The key (post, user) makes a second vote replace the first.' },
      { node: 'db', text: 'Votes are separate rows, so 2,000 users do not wait for each other.', kind: 'tx' },
      { node: 'event', text: 'The change goes to a queue. Updating one counter row 2,000 times per second would make them queue for its lock.' },
      { node: 'sum', text: 'A worker adds up a second of votes and writes the counter once.', kind: 'ok' },
    ],
    outcome: { text: 'One row per vote, counter in batches', ok: true, facts: [['Exact', 'the vote rows'], ['Slightly late', 'the number on screen']] },
  },
  {
    id: 'comments', label: 'A thread with 20,000 comments',
    intro: 'Comments answer other comments, many levels deep.',
    nodes: [
      { id: 'open', label: 'open the post' },
      { id: 'top', label: 'best 50 threads', sub: 'first page' },
      { id: 'more', label: '"load more replies"', sub: 'per branch' },
      { id: 'write', label: 'new comment', sub: 'parent id + path' },
      STORE,
    ],
    steps: [
      { node: 'open', text: 'Sending 20,000 comments would take seconds, and nobody reads them all.' },
      { node: 'top', text: 'Send the best 50 top-level comments with a few replies each.' },
      { node: 'db', text: 'A path such as 0007/0002 is stored per comment, so one index range returns a whole branch.', kind: 'tx' },
      { node: 'more', text: 'Deeper replies load when someone opens them.', kind: 'ok' },
      { node: 'write', text: 'A new comment appears for its author at once, and for others with the next refresh.' },
    ],
    outcome: { text: 'Load the tree in pieces', ok: true, facts: [['First page', '50 threads'], ['Then', 'branches on demand']] },
  },
];

export const lesson = {
  prefix: 'sdforum',
  description: 'System design case study: a public discussion forum. Requirements, load estimate, API, data model, a ranked front page, votes on a viral post and deep comment threads.',
  versions: ['System design case'],
  basics: {
    what: [
      'Design a public forum. People write posts, comment on them, and vote. The front page shows popular recent posts first.',
      'Many more people read than write, and a page that is a few seconds old is fine. Those two facts shape the design.',
    ],
    how: [
      'Agree on the scope: post, comment, vote, front page. Leave out search, chat and moderation tools.',
      'Estimate: 10M daily users × 20 views = 200M views, about 2,300 per second. 20M votes per day is about 230 per second.',
      'Start simple: one service, one relational database, one cache.',
      'Prepare the ranked list in the background, so reading it is cheap.',
      'Check the weak points: a viral post, a very long thread, a lost cache.',
    ],
    terms: [
      ['Read-heavy', 'Far more reads than writes.'],
      ['Hot row', 'One row that many requests want to change.'],
      ['Denormalised counter', 'A stored total, so you do not count rows each time.'],
      ['Materialised path', 'The position in a tree, stored as text you can index.'],
    ],
    example: {
      title: 'The API', lang: 'text',
      code: `GET  /posts?sort=hot&after=cursor
POST /posts                       {title, body}
GET  /posts/{id}/comments?after=cursor
POST /posts/{id}/comments         {parentId, body}
PUT  /posts/{id}/vote             {value: 1 | 0 | -1}`,
    },
    readMore: [
      { title: 'Redis sorted sets', url: 'https://redis.io/docs/latest/develop/data-types/sorted-sets/', note: 'Keep a ranked list and read the top entries' },
      { title: 'LIMIT and OFFSET', url: 'https://www.postgresql.org/docs/current/queries-limit.html', note: 'PostgreSQL: why large offsets are slow' },
    ],
  },
  sayIt: 'This is a read-heavy system: about 2,300 page views per second and one new post. So I keep posts, comments and votes in a relational database and make reading cheap. A background job ranks recent posts every minute and stores the list in Redis, and a CDN caches the public pages for 30 seconds. A vote is a row with a unique key on post and user, so nobody can vote twice, and the visible counter is updated in batches to avoid a hot row on viral posts. Comments load in pages, best threads first. If Redis is lost, I can rebuild everything in it from the database.',
  demoTitle: 'Four requests through the forum',
  demoIntro: 'Read, rank, vote and open a huge thread.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Discussion forum scenarios'),
  code: [
    {
      label: 'Data model', lang: 'text',
      code: `post     (id PK, author_id, title, body, score, comment_count, created_at)
comment  (id PK, post_id, parent_id, path, author_id, body, created_at)
         index (post_id, path)
vote     (post_id, user_id, value,  PRIMARY KEY (post_id, user_id))`,
    },
    {
      label: 'One vote per user', lang: 'text',
      bad: { title: 'Counts twice', code: `UPDATE post SET score = score + 1
WHERE id = 42;
-- a double tap or a retry adds 2,
-- and every voter waits for this row` },
      good: { title: 'Safe to repeat', code: `INSERT INTO vote (post_id, user_id, value)
VALUES (42, 7, 1)
ON CONFLICT (post_id, user_id)
DO UPDATE SET value = EXCLUDED.value;
-- a worker updates post.score in batches` },
    },
    {
      label: 'Rank in the background',
      note: 'Newer posts need fewer votes to rank high.',
      code: `@Scheduled(fixedDelay = 60_000)
void rank() {
    for (Post p : posts.createdSince(Instant.now().minus(Duration.ofDays(2)))) {
        double hours = Duration.between(p.createdAt(), Instant.now()).toMinutes() / 60.0;
        redis.opsForZSet().add("hot", p.id().toString(), p.score() / Math.pow(hours + 2, 1.5));
    }
    redis.opsForZSet().removeRange("hot", 0, -1001);   // keep the best 1,000
}`,
    },
  ],
  misconceptions: [
    { wrong: 'A forum with 10 million users needs microservices.', right: 'With one new post per second, one application and one database are enough. Caching does the heavy work.' },
    { wrong: 'The vote count must be exact on screen.', right: 'Each vote must be stored exactly once. The number shown may be a second late.' },
    { wrong: 'The front page must be calculated for each visitor.', right: 'Visitors who are not logged in share one list. Prepare it once.' },
    { wrong: 'Load all comments and build the tree in the browser.', right: 'This fails on the most popular posts, which are the ones people open.' },
  ],
  followUps: [
    { q: 'What if a personal front page is needed?', a: 'Keep a ranked list per topic, and merge the lists of the topics a user follows when they open the page. Cache the result for a minute.' },
    { q: 'How do you stop fake votes?', a: 'Rate limit by account and address, give new accounts less weight, and check for patterns in the background. Keep the vote rows, so you can remove bad ones and recount.' },
    { q: 'How do you add search?', a: 'Send new and changed posts to a search index through events. The database stays the source of truth.' },
    { q: 'What happens when the cache is empty after a restart?', a: 'Let one request rebuild each entry while others wait or get a slightly old copy. Run the ranking job before the service takes traffic.' },
  ],
  review: [
    {
      title: 'The viral post',
      brief: 'A post reaches the news. Voting on it times out, but the rest of the site works.',
      evidence: [
        { label: 'Vote handler', lang: 'text', code: `BEGIN;
INSERT INTO vote ...;
UPDATE post SET score = score + 1 WHERE id = 42;
COMMIT;` },
        { label: 'Database', lang: 'log', code: `WARN 480 sessions waiting for a row lock on post id=42
INFO CPU 22%, disk 15%` },
      ],
      diagnosis: {
        prompt: 'What is the bottleneck?',
        options: [
          { text: 'Every vote updates the same row, so transactions wait for each other.', points: 50, why: 'Right. The machine is mostly idle while sessions queue for one lock.' },
          { text: 'The database server is too small.', points: 5, why: 'CPU and disk are nearly idle.' },
          { text: 'The vote table needs an index.', points: 5, why: 'The wait is on the post row.' },
          { text: 'Too few application servers.', points: 0, why: 'More servers would add more waiting sessions.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'Store the vote row only, and let a worker add up votes and update the score about once a second.', points: 50, why: 'Best. Votes stay exact, and the hot row is written once per second.' },
          { text: 'Keep the count only in Redis with INCR.', points: 25, why: 'Quick, but if Redis loses data the count is gone unless you can rebuild it.' },
          { text: 'Shard the database by post id.', points: 5, why: 'The viral post is still one row on one shard.' },
          { text: 'Increase the lock timeout.', points: 0, why: 'Users wait longer for the same result.' },
        ],
      },
      explain: 'Write separate rows, then add them up in the background.',
    },
    {
      title: 'Page 5,000',
      brief: 'A crawler walks through old posts. The database gets slower the further it goes.',
      evidence: [
        { label: 'Query', lang: 'text', code: `SELECT * FROM post ORDER BY created_at DESC
LIMIT 25 OFFSET 125000;        -- 1.9 s
LIMIT 25 OFFSET 0;             -- 2 ms` },
      ],
      diagnosis: {
        prompt: 'Why is page 5,000 slow?',
        options: [
          { text: 'The database still has to go through the 125,000 skipped rows.', points: 50, why: 'Right. OFFSET throws rows away after reading them.' },
          { text: 'Old posts are stored on a slower disk.', points: 5, why: 'The time grows with the offset, not with age.' },
          { text: 'There is no index on created_at.', points: 15, why: 'Then page 1 would be slow as well.' },
          { text: 'The crawler opens too many connections.', points: 5, why: 'A single query takes 1.9 seconds.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Cursor paging on (created_at, id), and a rate limit for crawlers.', points: 50, why: 'Best. Each page starts right where the last one ended.' },
          { text: 'Cache all pages.', points: 10, why: 'Pages shift with every new post, so the cache hardly helps.' },
          { text: 'Allow only the first 100 pages.', points: 25, why: 'Reasonable for people, but old posts can no longer be reached by listing.' },
          { text: 'Add a read replica.', points: 10, why: 'The slow query just moves to another machine.' },
        ],
      },
      explain: 'Page with a cursor over an indexed, unique order.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
