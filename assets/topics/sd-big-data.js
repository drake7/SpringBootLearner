// System design: big data processing. The demo runs a nightly batch, a stream with windows, late
// events, and the lambda and kappa architectures.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const RAW = { id: 'raw', lane: 'side', label: 'Raw events', sub: 'kept unchanged' };

const SCENARIOS = [
  {
    id: 'batch', label: 'Batch: every night',
    intro: 'A payment company needs a settlement report for each merchant. It handles 300 million payments per day.',
    nodes: [
      { id: 'collect', label: 'a day of files', sub: 'complete at midnight' },
      { id: 'split', label: 'split the work', sub: '200 workers' },
      { id: 'group', label: 'group by merchant', sub: 'and add up' },
      { id: 'report', label: 'report at 03:00', sub: 'exact' },
      RAW,
    ],
    steps: [
      { node: 'raw', text: 'All payments are stored as they arrive and never changed.' },
      { node: 'collect', text: 'After midnight, the job reads the whole day.' },
      { node: 'split', text: 'Each worker takes a part, so more data only needs more workers.' },
      { node: 'group', text: 'Partial sums for the same merchant are brought together.' },
      { node: 'report', text: 'The result is complete and exact, but hours old. If the job has a bug, fix it and run it again.', kind: 'ok' },
    ],
    outcome: { text: 'Exact, but hours later', ok: true, facts: [['Good for', 'settlement, billing, training data'], ['Not for', 'reacting now']] },
  },
  {
    id: 'stream', label: 'Stream: every second',
    intro: 'The fraud team wants an alert when a card is used more than 5 times in a minute.',
    nodes: [
      { id: 'event', label: 'card event', sub: 'one at a time' },
      { id: 'log', label: 'event log', sub: 'Kafka, keyed by card' },
      { id: 'window', label: 'count per minute', sub: 'state per card' },
      { id: 'alert', label: 'alert', sub: 'within a second' },
      RAW,
    ],
    steps: [
      { node: 'event', text: 'Each payment is sent as an event the moment it happens.' },
      { node: 'log', text: 'Events of one card stay in order on one partition.' },
      { node: 'window', text: 'The job keeps a small counter for each card and minute.' },
      { node: 'alert', text: 'The sixth use triggers an alert while the thief is still in the shop.', kind: 'ok' },
      { node: 'raw', text: 'The same events are also stored for later analysis.', kind: 'tx' },
    ],
    outcome: { text: 'Alert within a second', ok: true, facts: [['Good for', 'fraud, monitoring, live counters'], ['Harder', 'late data, state, restarts']] },
  },
  {
    id: 'late', label: 'Late events',
    intro: 'A terminal in a tunnel loses its connection. A payment made at 12:00:30 arrives at 12:03.',
    nodes: [
      { id: 'made', label: 'paid at 12:00:30', sub: 'event time' },
      { id: 'arrive', label: 'arrives at 12:03', sub: 'processing time' },
      { id: 'wrong', label: 'counted in 12:03', sub: 'by arrival' },
      { id: 'right', label: 'counted in 12:00', sub: 'by event time' },
      RAW,
    ],
    steps: [
      { node: 'made', text: 'The event carries the time at which it happened.' },
      { node: 'arrive', text: 'It reaches the system two and a half minutes later.' },
      { node: 'wrong', text: 'Grouping by arrival time puts it into the wrong minute.', kind: 'bad' },
      { node: 'right', text: 'Group by event time, and wait a while before closing a window. How long you wait is a trade between speed and completeness.', kind: 'ok' },
      { node: 'raw', text: 'Events that come even later are fixed by a later run over the raw data.' },
    ],
    outcome: { text: 'Count by event time, wait a little', ok: true, facts: [['Watermark', '"I think I have seen everything up to 12:01"'], ['After that', 'correct it later']] },
  },
  {
    id: 'lambda', label: 'Lambda: both paths',
    intro: 'A dashboard must show today live, and the past exactly.',
    nodes: [
      { id: 'batch', label: 'batch layer', sub: 'exact, every night' },
      { id: 'speed', label: 'speed layer', sub: 'roughly right, now' },
      { id: 'serve', label: 'serving layer', sub: 'past + today' },
      { id: 'twice', label: 'same logic twice', sub: 'two codebases' },
      RAW,
    ],
    steps: [
      { node: 'raw', text: 'Each event goes into both paths.' },
      { node: 'batch', text: 'The batch layer recalculates everything up to last night.' },
      { node: 'speed', text: 'The speed layer covers the hours since then.' },
      { node: 'serve', text: 'Queries combine both, so the answer is fresh, and exact for the past.', kind: 'ok' },
      { node: 'twice', text: 'The price: the same rules are written and fixed in two places.', kind: 'warn' },
    ],
    outcome: { text: 'Fresh and exact, two codebases', ok: true, facts: [['Gain', 'errors are fixed every night'], ['Price', 'double logic']] },
  },
  {
    id: 'kappa', label: 'Kappa: one path',
    intro: 'The team keeps only the stream job and finds a bug in last month\'s numbers.',
    nodes: [
      { id: 'job', label: 'stream job v1', sub: 'has a bug' },
      { id: 'v2', label: 'stream job v2', sub: 'starts from the past' },
      { id: 'catch', label: 'catches up', sub: 'writes a new table' },
      { id: 'switch', label: 'readers switch', sub: 'v1 is deleted' },
      RAW,
    ],
    steps: [
      { node: 'job', text: 'Version 1 has rounded some amounts wrongly.', kind: 'bad' },
      { node: 'raw', text: 'All events are still in the log, because it is kept long enough.', kind: 'tx' },
      { node: 'v2', text: 'Version 2 starts at the oldest event and reads everything again.' },
      { node: 'catch', text: 'It runs next to version 1 until it has caught up.' },
      { node: 'switch', text: 'Readers move to the new table. One codebase served both live data and history.', kind: 'ok' },
    ],
    outcome: { text: 'Replay the log to fix history', ok: true, facts: [['Gain', 'one codebase'], ['Needs', 'a log that keeps history']] },
  },
];

export const lesson = {
  prefix: 'sdbig',
  description: 'System design: big data processing. Batch versus stream, windows and late events, event time versus processing time, and the lambda and kappa architectures.',
  versions: ['System design'],
  basics: {
    what: [
      'Some data is too large or too fast for one database: clicks, sensor readings, card events. You store it raw and calculate results from it.',
      'You can process it in batches, which is exact but late, or as a stream, which is quick but harder to get exact.',
    ],
    how: [
      'Store raw events and never change them. Any result can then be calculated again.',
      'Batch: read a large, finished set of data on a schedule.',
      'Stream: handle each event as it arrives and keep a little state, such as a count per minute.',
      'Lambda runs both and combines the answers. Kappa runs only the stream and replays it when needed.',
    ],
    terms: [
      ['Volume, velocity, variety', 'How much, how fast and how mixed the data is.'],
      ['Window', 'A slice of time you calculate over, such as one minute.'],
      ['Event time', 'When it happened.'],
      ['Processing time', 'When your system saw it.'],
      ['Watermark', 'The job\'s estimate that all events up to a time have arrived.'],
      ['Data lake', 'Cheap storage for raw files, often object storage.'],
    ],
    example: {
      title: 'Which one?', lang: 'text',
      code: `Monthly invoices           batch    must be exact, nobody waits
Block a stolen card        stream   worthless an hour later
Dashboard: today + past    both     lambda, or kappa with replay`,
    },
    readMore: [
      { title: 'Big data architectures', url: 'https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures', note: 'Azure Architecture Center: lambda and kappa' },
    ],
  },
  sayIt: 'First I ask how fresh the result has to be. If hours are fine, I run a batch job over the raw data, because it is exact and easy to repeat. If somebody must react within seconds, I process a stream, with state per key and windows based on event time so late events land in the right place. If I need both, lambda combines a nightly exact view with a live one, but the logic exists twice. I would rather use kappa, a single stream job that I can replay from the log. In every case the raw events are kept unchanged, so I can always calculate again.',
  demoTitle: 'Late and exact, or now and rough?',
  demoIntro: 'The same payment events, processed in five ways.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Big data scenarios'),
  code: [
    {
      label: 'Count per minute (Kafka Streams)',
      note: 'The grace period is how long the window waits for late events.',
      code: `builder.stream("card-events", Consumed.with(Serdes.String(), cardEventSerde))
    .groupByKey()                                        // key = card id
    .windowedBy(TimeWindows.ofSizeAndGrace(
        Duration.ofMinutes(1), Duration.ofMinutes(5)))
    .count()
    .toStream()
    .filter((card, count) -> count > 5)
    .foreach((card, count) -> alerts.raise(card.key(), count));`,
    },
    {
      label: 'Keep the raw events', lang: 'text',
      bad: { title: 'Only the result', code: `UPDATE merchant_total
SET amount = amount + 5000
WHERE merchant_id = 9 AND day = '2026-12-30';
-- a bug last week? the inputs are gone` },
      good: { title: 'Events first', code: `events/2026/12/30/part-0001   (never changed)
   -> job -> merchant_total
-- a bug last week? fix the job and run it again` },
    },
  ],
  misconceptions: [
    { wrong: 'Streaming replaces batch.', right: 'Many jobs do not need fresh results. Batch is cheaper, and easier to check and repeat.' },
    { wrong: 'Events arrive in the order they happened.', right: 'Phones go offline and networks retry. Use the time inside the event.' },
    { wrong: 'Lambda architecture has to do with AWS Lambda.', right: 'It is only the same name. It means a batch path and a speed path side by side.' },
    { wrong: 'You need big data tools for a few million rows.', right: 'One relational database handles that well. Say so in the interview.' },
  ],
  followUps: [
    { q: 'How do stream jobs survive a crash?', a: 'They save their state and their position in the log at regular checkpoints. After a restart they continue from the last checkpoint, and results must be safe to write twice.' },
    { q: 'What if one key gets most of the events?', a: 'One worker becomes the bottleneck. Split the key into parts, count each part, and add the parts together in a second step.' },
    { q: 'How long should you wait for late events?', a: 'Look at how late they usually are. Wait long enough for most of them, publish the result, and correct it later if needed.' },
    { q: 'Where do the results go?', a: 'Into a store that fits the reader: a key-value store for a live counter, or a column store for analysts who ask many different questions.' },
  ],
  quiz: [
    {
      q: 'Merchant payouts are calculated once a day and must be exact. What fits best?',
      options: ['A batch job over the full day', 'A stream with 1-second windows', 'A CDN', 'A cache with a TTL'],
      answer: 0, explain: 'Nobody needs the result earlier, and a finished day of data makes it exact.',
    },
    {
      q: 'A payment made at 12:00:30 arrives at 12:03. Which minute should count it?',
      options: ['12:03, when it arrived', 'Both', 'None, it is too late', '12:00, using the event time'],
      answer: 3, explain: 'Event time gives the same answer however slow the network was.',
    },
    {
      q: 'What is the main drawback of the lambda architecture?',
      options: ['It cannot show live data', 'The same logic is maintained in two paths', 'It loses raw events', 'It needs a relational database'],
      answer: 1, explain: 'The batch and speed layers must agree, and every fix is made twice.',
    },
    {
      q: 'How does kappa correct a bug in old results?',
      options: ['It edits the results by hand', 'It waits for the nightly batch', 'It replays the event log through the fixed job', 'It cannot'],
      answer: 2, explain: 'This only works if the log keeps the events for long enough.',
    },
    {
      q: 'Why keep raw events after calculating the totals?',
      options: ['To make queries faster', 'Because the broker requires it', 'To save storage', 'So you can recalculate after a bug or a new question'],
      answer: 3, explain: 'Totals cannot be turned back into the events they came from.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
