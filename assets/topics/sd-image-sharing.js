// System design case: an image sharing social network (upload, follow, home feed).
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const META = { id: 'db', lane: 'side', label: 'Databases', sub: 'posts, follows, feeds' };

const SCENARIOS = [
  {
    id: 'upload', label: 'Upload a photo',
    intro: '10 million photos a day are about 116 per second. At 2 MB each, that is 20 TB per day.',
    nodes: [
      { id: 'app', label: 'phone', sub: 'asks to upload' },
      { id: 'url', label: 'post service', sub: 'presigned URL' },
      { id: 'store', label: 'object storage', sub: 'gets the bytes' },
      { id: 'resize', label: 'image worker', sub: '3 sizes' },
      META,
    ],
    steps: [
      { node: 'app', text: 'The phone asks for permission to upload one file.' },
      { node: 'url', text: 'The service creates a post in state UPLOADING and returns a link that is valid for a few minutes.' },
      { node: 'store', text: 'The phone sends 2 MB straight to storage. Your servers never carry it.', kind: 'ok' },
      { node: 'resize', text: 'Storage reports the new file, and a worker makes small, medium and large versions.' },
      { node: 'db', text: 'The post becomes READY. Only then do followers see it.', kind: 'tx' },
    ],
    outcome: { text: 'Bytes go around your servers', ok: true, facts: [['Uploads', 'about 116/s'], ['New data', '20 TB per day']] },
  },
  {
    id: 'pull', label: 'Build the feed when opened',
    intro: 'A user follows 500 people and opens the app.',
    nodes: [
      { id: 'open', label: 'open the app' },
      { id: 'follows', label: 'load follows', sub: '500 people' },
      { id: 'posts', label: 'latest posts', sub: 'of each one' },
      { id: 'merge', label: 'merge and sort', sub: 'show 20' },
      META,
    ],
    steps: [
      { node: 'open', text: 'A billion feed loads a day are about 11,600 per second.' },
      { node: 'follows', text: 'First find out who this user follows.' },
      { node: 'posts', text: 'Then fetch recent posts for 500 authors.', kind: 'warn' },
      { node: 'db', text: 'That is up to 5.8 million author lookups per second, mostly for the same posts again.', kind: 'bad' },
      { node: 'merge', text: 'The feed is right, but too slow and too expensive.', kind: 'bad' },
    ],
    outcome: { text: 'Every open repeats the work', ok: false, facts: [['Good', 'posting is cheap'], ['Bad', 'reading is 100 times more common']] },
  },
  {
    id: 'push', label: 'Prepare the feed',
    intro: 'Now the work is done once, when somebody posts. The author has 200 followers.',
    nodes: [
      { id: 'post', label: 'post is ready' },
      { id: 'queue', label: 'queue', sub: 'one event' },
      { id: 'fan', label: 'feed worker', sub: '200 feed entries' },
      { id: 'read', label: 'open the app', sub: 'read one list' },
      META,
    ],
    steps: [
      { node: 'post', text: 'The author gets an answer without waiting for the rest.' },
      { node: 'queue', text: 'An event starts the work in the background.' },
      { node: 'fan', text: 'The post id is added to the feed of each follower.' },
      { node: 'db', text: 'A feed is a short list of post ids, limited to a few hundred.', kind: 'tx' },
      { node: 'read', text: 'Opening the app reads one ready list and loads 20 posts from the cache.', kind: 'ok' },
    ],
    outcome: { text: 'Feed read is one lookup', ok: true, facts: [['Name', 'fan-out on write'], ['Cost', 'one write per follower']] },
  },
  {
    id: 'celebrity', label: 'The celebrity',
    intro: 'An account with 80 million followers posts a photo.',
    nodes: [
      { id: 'post', label: 'star posts' },
      { id: 'flood', label: '80 million writes', sub: 'for one photo' },
      { id: 'late', label: 'friends wait', sub: 'queue is full' },
      { id: 'mix', label: 'mix at read time', sub: 'stars are pulled' },
      META,
    ],
    steps: [
      { node: 'post', text: 'One photo starts a very large job.' },
      { node: 'flood', text: 'At 100,000 writes per second it takes more than 13 minutes.', kind: 'bad' },
      { node: 'late', text: 'Posts of normal users wait behind it.', kind: 'bad' },
      { node: 'mix', text: 'Do not push posts of very large accounts. When a feed is opened, add the latest posts of the few stars this user follows.', kind: 'ok' },
      { node: 'db', text: 'Those posts are the same for everyone, so they come from the cache.', kind: 'tx' },
    ],
    outcome: { text: 'Push for most, pull for stars', ok: true, facts: [['Push', 'normal accounts'], ['Pull', 'above, say, 100,000 followers']] },
  },
];

export const lesson = {
  prefix: 'sdimage',
  description: 'System design case study: an image sharing social network. Direct uploads, image processing, CDN, and the home feed with fan-out on write, fan-out on read and the celebrity problem.',
  versions: ['System design case'],
  basics: {
    what: [
      'Design an app where people post photos, follow each other, and scroll through a home feed.',
      'Two parts are interesting: moving a lot of image data, and building a feed that opens at once.',
    ],
    how: [
      'Agree on the scope: post a photo, follow, home feed. Leave out stories, messages and ads.',
      'Estimate: 100M daily users open the feed 10 times, about 11,600 loads per second, against 116 new photos.',
      'Send bytes directly between phones and storage, and serve them through a CDN.',
      'Do the feed work once when a photo is posted, because reading is 100 times more common.',
      'Treat very large accounts differently.',
    ],
    terms: [
      ['Fan-out on write', 'On posting, add the post to each follower\'s feed (push).'],
      ['Fan-out on read', 'On opening, collect posts from everyone followed (pull).'],
      ['Presigned URL', 'A short-lived link that allows one upload or download.'],
      ['Metadata', 'The details about a photo, without the bytes.'],
    ],
    example: {
      title: 'The API', lang: 'text',
      code: `POST /posts               -> {postId, uploadUrl}
PUT  <uploadUrl>          the photo, straight to storage
GET  /feed?after=cursor   -> 20 posts with CDN image links
PUT  /users/{id}/follow
DELETE /users/{id}/follow`,
    },
    readMore: [
      { title: 'Presigned URLs', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html', note: 'Amazon S3 user guide' },
      { title: 'What is Amazon CloudFront?', url: 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html', note: 'Serving images close to users' },
    ],
  },
  sayIt: 'Phones upload directly to object storage with a presigned URL, a worker creates a few sizes, and a CDN serves them, so my services only handle metadata. The main question is the feed. Reads beat writes by about 100 to 1, so when somebody posts, a worker adds the post id to the feed list of each follower, and opening the app is one lookup. For accounts with millions of followers that would be a flood of writes, so I do not push those. I merge their latest posts in when the feed is read. A feed that is a few seconds behind is fine, but the author should see their own post at once.',
  demoTitle: 'One photo, many feeds',
  demoIntro: 'Upload a photo, then try three ways to build the feed.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Image sharing scenarios'),
  code: [
    {
      label: 'Hybrid feed',
      code: `// when a post becomes READY
void onPostReady(PostReady event) {
    if (follows.countFollowers(event.authorId()) > 100_000) return;   // pulled later
    follows.forEachFollowerBatch(event.authorId(), 1_000, followers ->
        feeds.addToAll(followers, event.postId()));                   // safe to repeat
}

// when a user opens the app
List<Post> feed(long userId) {
    List<Long> pushed = feeds.latest(userId, 100);
    List<Long> pulled = posts.latestIdsOf(follows.starsFollowedBy(userId), 20);
    return posts.loadNewest(pushed, pulled, 20);                      // merge by time
}`,
    },
    {
      label: 'Data model', lang: 'text',
      code: `post     (id, author_id, caption, image_key, state, created_at)
follow   (follower_id, followee_id)   PRIMARY KEY both, index both ways
feed     (user_id, post_id)           newest first, max 500, can be rebuilt

image_key: posts/9f3c/{small|medium|large}.jpg   -> served by the CDN`,
    },
    {
      label: 'Who carries the bytes', lang: 'text',
      bad: { title: 'Through your servers', code: `phone -> API server -> storage
116 uploads/s x 2 MB = 232 MB/s through your pods
one slow phone keeps a connection busy for a minute` },
      good: { title: 'Straight to storage', code: `phone -> API server : "may I upload?"  (1 KB)
phone -> storage    : 2 MB, with a presigned URL
storage -> worker   : "file arrived"` },
    },
  ],
  misconceptions: [
    { wrong: 'Push is always better than pull.', right: 'Push is good for normal accounts. For stars, and for users who never open the app, it is wasted work.' },
    { wrong: 'Store a full copy of each post in every feed.', right: 'Store ids. A deleted or edited post would otherwise live on in millions of copies.' },
    { wrong: 'The feed store must never lose data.', right: 'It can be rebuilt from posts and follows. Those two must be safe.' },
    { wrong: 'A post is visible when the upload starts.', right: 'Show it to others when all sizes exist, or they will see broken images.' },
  ],
  followUps: [
    { q: 'What happens to feeds when somebody deletes a post?', a: 'Mark the post as deleted. Feeds hold only ids, so the post is skipped when it is loaded. Old ids disappear over time. Remove the images from storage and from the CDN too.' },
    { q: 'How would you rank the feed instead of sorting by time?', a: 'Use the feed list as candidates, give each post a score from simple signals such as closeness and age, and sort the best 100 when the feed is read.' },
    { q: 'How do you treat users who have not opened the app for months?', a: 'Do not push to them. Build their feed by pull when they come back.' },
    { q: 'Which data store fits the feed lists?', a: 'A key-value or wide-column store with the user id as the key, for example Redis lists or Cassandra. It is a simple lookup with many writes.' },
  ],
  review: [
    {
      title: 'Feeds are 20 minutes late',
      brief: 'On the evening of a football final, normal users complain that posts of friends arrive much too late.',
      evidence: [
        { label: 'Feed queue', lang: 'log', code: `INFO fan-out post=771 author=star_player followers=81,000,000
WARN queue delay 21 min, 214,000 posts waiting` },
        { label: 'Worker', code: `for (long follower : follows.followersOf(authorId)) {
    feeds.add(follower, postId);
}` },
      ],
      diagnosis: {
        prompt: 'Why are normal posts late?',
        options: [
          { text: 'A few huge accounts fill the queue with tens of millions of feed writes each.', points: 50, why: 'Right. Small jobs wait behind very large ones.' },
          { text: 'The CDN is slow.', points: 0, why: 'Images load. The posts are missing from the lists.' },
          { text: 'Too many photos are uploaded.', points: 10, why: 'Uploads are a small part. The followers multiply the work.' },
          { text: 'The follow table needs an index.', points: 10, why: 'Reading the followers is not the slow part. Writing 81 million entries is.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'Skip the push for very large accounts and merge their posts when a feed is read.', points: 50, why: 'Best. One cached read replaces 81 million writes.' },
          { text: 'Put big accounts in their own slower queue.', points: 35, why: 'Friends arrive on time again, but the 81 million writes remain.' },
          { text: 'Add 10 times more workers.', points: 15, why: 'Expensive, and the feed store becomes the next limit.' },
          { text: 'Switch everyone to pull.', points: 10, why: 'Every feed open becomes expensive again.' },
        ],
      },
      explain: 'Push for normal accounts, pull for the very large ones.',
    },
    {
      title: 'Broken images in new posts',
      brief: 'Followers see new posts with an empty grey box for up to a minute.',
      evidence: [
        { label: 'Order of steps', lang: 'text', code: `1. POST /posts saves the post
2. event PostCreated -> fan-out to followers
3. phone uploads the photo
4. worker creates the sizes` },
      ],
      diagnosis: {
        prompt: 'What is wrong?',
        options: [
          { text: 'The post reaches followers before the photo has been uploaded and resized.', points: 50, why: 'Right. The event is sent at step 1, and the image exists after step 4.' },
          { text: 'The CDN has cached an error.', points: 20, why: 'That can make it worse, but it starts with publishing too early.' },
          { text: 'The phones are too slow.', points: 5, why: 'Slow uploads are normal, and the design has to allow for them.' },
          { text: 'Storage is not durable.', points: 0, why: 'The images do appear later.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Give the post a state (UPLOADING, READY) and start the fan-out when it becomes READY.', points: 50, why: 'Best. Unfinished uploads never reach anyone, and a job can clean them up.' },
          { text: 'Wait 60 seconds before the fan-out.', points: 10, why: 'Too long for most posts and too short for some.' },
          { text: 'Upload through the API server instead.', points: 15, why: 'This fixes the order, but your servers now carry all the bytes.' },
          { text: 'Show a loading animation.', points: 5, why: 'Followers still see posts that may never finish.' },
        ],
      },
      explain: 'Publish the event when the thing is ready, not when it is requested.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
