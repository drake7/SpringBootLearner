// System design case: video on demand (upload, transcoding pipeline, adaptive streaming, CDN).
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const STORE = { id: 'store', lane: 'side', label: 'Object storage', sub: 'originals and segments' };

const SCENARIOS = [
  {
    id: 'pipeline', label: 'Prepare a video',
    intro: 'A studio uploads a two-hour film as a 50 GB file. Viewers have phones, laptops and televisions.',
    nodes: [
      { id: 'upload', label: 'upload in parts', sub: 'resumes after a break' },
      { id: 'split', label: 'split', sub: '1,200 pieces of 6 s' },
      { id: 'encode', label: 'encode in parallel', sub: '5 qualities' },
      { id: 'list', label: 'write playlists', sub: 'state READY' },
      STORE,
    ],
    steps: [
      { node: 'upload', text: 'The file goes to storage in parts. If the connection drops, only the missing parts are sent again.' },
      { node: 'store', text: 'The original is kept, so new formats can be made later.', kind: 'tx' },
      { node: 'split', text: 'Two hours are 7,200 seconds, which gives 1,200 pieces of 6 seconds.' },
      { node: 'encode', text: '1,200 × 5 = 6,000 small jobs run on many machines. A failed job repeats only one piece.', kind: 'ok' },
      { node: 'list', text: 'Playlists name all the pieces. When everything is there, the film becomes visible.' },
    ],
    outcome: { text: '6,000 small jobs instead of one', ok: true, facts: [['Speed', 'limited by the number of machines'], ['Failure', 'repeat one piece']] },
  },
  {
    id: 'play', label: 'Press play',
    intro: 'A viewer in Madrid starts the film.',
    nodes: [
      { id: 'press', label: 'press play' },
      { id: 'api', label: 'playback service', sub: 'may they watch?' },
      { id: 'list', label: 'playlist', sub: 'all qualities' },
      { id: 'cdn', label: 'CDN in Madrid', sub: 'sends segments' },
      STORE,
    ],
    steps: [
      { node: 'press', text: 'The app asks to play film 88.' },
      { node: 'api', text: 'The service checks subscription and country, and returns a signed link.' },
      { node: 'list', text: 'The player reads which qualities and segments exist.' },
      { node: 'cdn', text: 'It loads one segment after another from a place nearby.', kind: 'ok' },
      { node: 'store', text: 'Storage is asked only for segments that the CDN does not have yet.', kind: 'tx' },
    ],
    outcome: { text: 'Services decide, the CDN delivers', ok: true, facts: [['Your servers', 'a few small calls'], ['CDN', 'nearly all of the traffic']] },
  },
  {
    id: 'adapt', label: 'The train enters a tunnel',
    intro: 'The viewer is on a train, and the connection falls from 8 to 1 Mbps.',
    nodes: [
      { id: 'good', label: '1080p at 5 Mbps', sub: 'segment 40' },
      { id: 'measure', label: 'player measures', sub: 'slower download' },
      { id: 'low', label: '360p at 0.8 Mbps', sub: 'segment 41' },
      { id: 'back', label: '1080p again', sub: 'segment 55' },
      STORE,
    ],
    steps: [
      { node: 'good', text: 'The player has about 20 seconds of video in its buffer.' },
      { node: 'measure', text: 'The next segment takes much longer to arrive.', kind: 'warn' },
      { node: 'low', text: 'The player asks for the same moment in a smaller size. The picture is softer, but it keeps playing.', kind: 'ok' },
      { node: 'store', text: 'This works because every quality is cut at the same points in time.', kind: 'tx' },
      { node: 'back', text: 'When the connection recovers, it moves up again.' },
    ],
    outcome: { text: 'Softer picture, no pause', ok: true, facts: [['Who decides', 'the player, per segment'], ['Name', 'adaptive bitrate streaming']] },
  },
  {
    id: 'origin', label: 'Without a CDN',
    intro: 'A team wants to save money and streams straight from its own servers. 10 million people watch one hour a day.',
    nodes: [
      { id: 'viewers', label: '417,000 at once', sub: 'on average' },
      { id: 'band', label: '2.1 Tbps', sub: 'at 5 Mbps each' },
      { id: 'far', label: 'long distance', sub: 'slow start, pauses' },
      { id: 'fail', label: 'evening peak', sub: '3 times more' },
      STORE,
    ],
    steps: [
      { node: 'viewers', text: '10 million hours spread over 24 hours are about 417,000 viewers at any moment.' },
      { node: 'band', text: 'At 5 Mbps each, that is about 2.1 terabits per second.', kind: 'bad' },
      { node: 'store', text: 'It adds up to 22.5 petabytes per day leaving your data centre.' },
      { node: 'far', text: 'Viewers on other continents wait for every segment to cross the ocean.' },
      { node: 'fail', text: 'In the evening it is three times as much, and playback stops for everyone.', kind: 'bad' },
    ],
    outcome: { text: 'No data centre can carry this', ok: false, facts: [['Per day', '22.5 PB'], ['Fix', 'CDN, filled before release']] },
  },
];

export const lesson = {
  prefix: 'sdvideo',
  description: 'System design case study: a video on demand service. Resumable uploads, a parallel transcoding pipeline, adaptive bitrate streaming with playlists and segments, CDN delivery and bandwidth estimates.',
  versions: ['System design case'],
  basics: {
    what: [
      'Design a service where studios upload films and viewers all over the world watch them.',
      'Preparing a video is slow and happens once. Watching happens millions of times. So do as much work as possible before anyone presses play.',
    ],
    how: [
      'Agree on the scope: upload, prepare, browse, play. Leave out live streams, comments and recommendations.',
      'Estimate the bandwidth, because it decides the design: 10M viewers × 1 hour × 5 Mbps is 22.5 PB per day.',
      'Cut each video into short segments and encode them in several qualities.',
      'Deliver the segments through a CDN, over normal HTTP.',
      'Let the player choose the quality for each segment.',
    ],
    terms: [
      ['Transcoding', 'Converting a video to other formats and sizes.'],
      ['Bitrate', 'Data per second of video. More looks better.'],
      ['Segment', 'A few seconds of video in one file.'],
      ['Playlist (manifest)', 'A text file that lists qualities or segments.'],
      ['Adaptive bitrate', 'The player changes quality as the network changes.'],
    ],
    example: {
      title: 'A master playlist (HLS)', lang: 'text',
      code: `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360
360p.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
1080p.m3u8`,
    },
    readMore: [
      { title: 'HTTP Live Streaming (RFC 8216)', url: 'https://www.rfc-editor.org/rfc/rfc8216', note: 'Master and media playlists' },
      { title: 'What is Amazon CloudFront?', url: 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html', note: 'How a CDN delivers files' },
    ],
  },
  sayIt: 'I split this into preparing and watching. A film is uploaded in parts to object storage, cut into six-second segments, and encoded in several qualities by many workers in parallel, so one failure repeats only one small job. The film becomes visible when all segments and playlists exist. For watching, my services only check the subscription and return a signed playlist link. The segments come from a CDN, because 10 million hours a day at 5 Mbps is more than 20 petabytes, which no data centre of mine could send. The player picks the quality for each segment, so a bad connection gives a softer picture and not a pause.',
  demoTitle: 'From one large file to smooth playback',
  demoIntro: 'Prepare a film, play it, lose the signal, and try it without a CDN.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Video on demand scenarios'),
  code: [
    {
      label: 'Finish the pipeline once',
      note: 'Jobs can run twice, so count finished pieces by their unique key.',
      bad: { title: 'Count messages', code: `void onPieceDone(PieceDone e) {
    int left = counter.decrement(e.videoId());
    if (left == 0) videos.markReady(e.videoId());   // a repeat makes it READY too early
}` },
      good: { title: 'Count unique pieces', code: `@Transactional
void onPieceDone(PieceDone e) {
    Video video = videos.lock(e.videoId());                      // one at a time per video
    pieces.insertIfAbsent(e.videoId(), e.index(), e.quality());  // unique key
    if (pieces.count(e.videoId()) == video.expectedPieces()) {
        videos.markReady(e.videoId());
    }
}` },
    },
    {
      label: 'Bandwidth estimate', lang: 'text',
      code: `10,000,000 viewers x 1 hour per day
1 hour at 5 Mbps = 3,600 s x 5 Mb = 18,000 Mb = 2.25 GB
per day:  10,000,000 x 2.25 GB   = 22.5 PB
average:  10,000,000 / 24        = about 417,000 viewers at once
          417,000 x 5 Mbps       = about 2.1 Tbps, times 3 in the evening`,
    },
    {
      label: 'Data model', lang: 'text',
      code: `video    (id, title, state, original_key, duration_s, expected_pieces)
piece    (video_id, idx, quality, object_key,  PRIMARY KEY (video_id, idx, quality))
progress (user_id, video_id, position_s, updated_at)   -- "continue watching"`,
    },
  ],
  misconceptions: [
    { wrong: 'Streaming needs a special always-open connection.', right: 'Most video on demand is a series of normal HTTP downloads, which is why a CDN can cache it.' },
    { wrong: 'The server chooses the quality.', right: 'The player does. Only the player knows its network, buffer and screen.' },
    { wrong: 'Encode when somebody asks for it.', right: 'Popular videos should be ready before release. Encoding on demand can make sense for rare formats of old videos.' },
    { wrong: 'Shorter segments are always better.', right: 'They react faster, but mean more requests and less efficient compression. A few seconds is a common choice.' },
  ],
  followUps: [
    { q: 'How do you prepare for a big release?', a: 'Copy the first segments, or the whole film, to CDN locations before it goes live. Otherwise all locations ask your storage at the same time.' },
    { q: 'How do you save the watch position?', a: 'The player sends it every 10 seconds or so. Store the latest value per user and video in a key-value store. Losing one update does not matter.' },
    { q: 'How do you stop people from sharing links?', a: 'Use signed links that expire soon, and encrypt the segments with keys that are only given to logged-in viewers (DRM).' },
    { q: 'How do you keep storage costs down?', a: 'Keep all qualities for popular videos. For rarely watched ones keep fewer, and move the originals to a cheaper storage class.' },
  ],
  review: [
    {
      title: 'Playback stops on trains',
      brief: 'Mobile users report many pauses. Users at home are happy.',
      evidence: [
        { label: 'Playlist', lang: 'text', code: `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
1080p.m3u8` },
        { label: 'Player metrics', lang: 'text', code: `home:   bandwidth 60 Mbps,  pauses 0.1 per hour
mobile: bandwidth 2.5 Mbps, pauses 9 per hour` },
      ],
      diagnosis: {
        prompt: 'Why does it pause?',
        options: [
          { text: 'There is only one quality, and it needs twice the bandwidth that these users have.', points: 50, why: 'Right. The player has nothing smaller to switch to.' },
          { text: 'The CDN is too slow.', points: 10, why: 'Users at home get 60 Mbps from the same CDN.' },
          { text: 'The segments are too long.', points: 15, why: 'Shorter ones would react faster, but there is only one quality to pick.' },
          { text: 'The phones are too old.', points: 0, why: 'The bandwidth numbers explain it.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Encode several qualities, from about 0.4 to 5 Mbps, cut at the same points, and list all of them in the master playlist.', points: 50, why: 'Best. The player can now adapt at each segment.' },
          { text: 'Lower the only quality to 2 Mbps.', points: 15, why: 'Fewer pauses, but a worse picture for everyone, and still pauses at 1 Mbps.' },
          { text: 'Buffer for two minutes before playing.', points: 10, why: 'Nobody waits that long, and the buffer still runs empty.' },
          { text: 'Tell users to find Wi-Fi.', points: 0, why: 'That is not a design.' },
        ],
      },
      explain: 'Offer several qualities and let the player choose for each segment.',
    },
    {
      title: 'The pipeline starts from zero',
      brief: 'Encoding a film takes 9 hours on one large machine. Twice a week the job dies and starts again.',
      evidence: [
        { label: 'Log', lang: 'log', code: `INFO  encode film-311 started 08:00
INFO  progress 81%
ERROR machine reclaimed by the cloud provider 15:20
INFO  encode film-311 started 15:24
INFO  progress 0%` },
      ],
      diagnosis: {
        prompt: 'What is the design problem?',
        options: [
          { text: 'One long job holds all the progress, so any failure loses hours of work.', points: 50, why: 'Right. The unit of work is too large.' },
          { text: 'The cloud provider is unreliable.', points: 15, why: 'Machines do disappear. The design has to expect it.' },
          { text: 'The machine is too small.', points: 10, why: 'A faster one still loses everything when it stops.' },
          { text: 'The film file is damaged.', points: 0, why: 'It reached 81% without a problem.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'Cut the film into short pieces, encode them as separate jobs from a queue, and save each finished piece.', points: 50, why: 'Best. It is faster and loses only seconds of work. It also allows cheap machines that can be taken away.' },
          { text: 'Pay for machines that are never reclaimed.', points: 20, why: 'Fewer failures, but still 9 hours, and crashes still happen.' },
          { text: 'Save a checkpoint every hour.', points: 25, why: 'Better than nothing, but still slow and limited to one machine.' },
          { text: 'Restart the job automatically.', points: 5, why: 'It already does, from zero.' },
        ],
      },
      explain: 'Many small jobs that can repeat are better than one large one.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
