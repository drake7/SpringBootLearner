// Animated pictures for the system design and distributed systems lessons. lib/scene.js explains the format.
const text = (x, y, t, a = 'middle') => ({ t: 'text', x, y, text: t, a });
const box = (x, y, t, c = '', w = 84, h = 36) => ({ x, y, w, h, text: t, c });
const dot = (x, y, c = 'now', t = '', h = 20) => ({ t: 'dot', x, y, h, text: t, c });
const line = (x, y, x2, y2, c = '') => ({ t: 'line', x, y, x2, y2, head: 1, c });
const each = (list, f) => Object.fromEntries(list.map(f));

const edge = { title: 'What stands between a user and your servers', h: 236,
  start: { ana: box(42, 54, 'Ana', 'ink', 64), ben: box(42, 176, 'Ben', 'ink', 64), cdn: box(154, 54, 'CDN', '', 90), files: box(342, 54, 'File storage', '', 104), gw: box(154, 176, 'Gateway', '', 90), lb: box(248, 176, 'Balancer', '', 78), s1: box(352, 122, 'copy 1', '', 72, 32), s2: box(352, 172, 'copy 2', '', 72, 32), s3: box(352, 218, 'copy 3', '', 72, 32), p1: line(76, 54, 107, 54), p2: line(201, 54, 288, 54), p3: line(76, 176, 107, 176), p5: line(289, 168, 314, 130), p6: line(289, 176, 314, 173), p7: line(289, 184, 314, 212) },
  steps: [
    ['Files take the top path. API calls take the bottom one.'],
    ['Ana opens the page and asks for the logo. The nearest CDN server doesn\'t have it yet.', { m: dot(118, 34) }],
    ['So the CDN fetches it once from file storage, and keeps a copy.', { m: dot(286, 34), files: { c: 'now' } }],
    ['Ana gets the logo. The next person nearby gets it straight from the CDN, and your servers never hear about it.', { m: dot(100, 34, 'ok'), cdn: { c: 'ok' }, files: { c: '' } }],
    ['Now Ben checks his balance. That\'s private, so it must not be cached. The gateway checks who he is.', { m: dot(96, 156), cdn: { c: '' }, gw: { c: 'now' } }],
    ['The load balancer picks a healthy copy of the service.', { m: dot(306, 122, 'ok'), gw: { c: '' }, s1: { c: 'ok' } }],
    ['The next two requests go to copies 2 and 3, so the work is shared.', { s1: { c: 'wait' }, s2: { c: 'wait' }, s3: { c: 'wait' }, m2: dot(306, 172, 'ok'), m3: dot(306, 218, 'ok') }],
    ['Copy 2 stops answering its health check. The balancer leaves it out, and nobody has to do anything.', { s2: { c: 'bad' }, p6: { c: 'bad' }, m2: { y: 146 } }],
  ] };

/* A server that answers 4 requests a second. */
const quality = (() => {
  const slot = (n) => ({ x: 252 - n * 32, y: 76 }), q = (from, to, c = 'wait') => each(Array.from({ length: to - from }, (_, i) => i + from), (n) => [`r${n}`, { t: 'dot', ...slot(n), h: 24, c }]);
  const none = (from, to) => each(Array.from({ length: to - from }, (_, i) => i + from), (n) => [`r${n}`, null]);
  return { title: 'Why a busy server gets slow so suddenly', h: 176,
    start: { lane: { x: 140, y: 76, w: 264, h: 40, c: 'area' }, s1: box(336, 76, 'server', '', 84, 44), l1: text(8, 44, 'waiting', 'start'), rate: text(8, 134, 'arriving: 2 a second', 'start'), wait: text(8, 160, 'extra wait: none', 'start') },
    steps: [
      ['This server answers 4 requests a second. With 2 arriving, each is answered at once.', { r0: dot(294, 38, 'ok', '', 24) }],
      ['At 4 a second it\'s fully busy. It still keeps up, but there\'s nothing left for a bad moment.', { r0: { x: 336, y: 38 }, s1: { c: 'now' }, rate: { text: 'arriving: 4 a second' } }],
      ['Now 5 arrive each second. That\'s only one more than it can do, but every second one is left over.', { r0: null, ...q(0, 1), s1: { c: 'bad' }, rate: { text: 'arriving: 5 a second' }, wait: { text: 'extra wait: 0.25 seconds' } }],
      ['After 5 seconds, 5 are waiting. A new request has to wait for all of them, over a second.', { ...q(1, 5), wait: { text: 'extra wait: 1.25 seconds' } }],
      ['After 8 seconds it\'s 2 seconds. It won\'t settle. As long as more arrive than leave, the queue grows.', { ...q(5, 8, 'bad'), wait: { text: 'extra wait: 2 seconds' } }],
      ['Add a second server. Together they answer 8 a second, and the queue shrinks.', { s1: { y: 52, c: 'ok' }, s2: box(336, 102, 'server', 'ok', 84, 44), ...none(3, 8), wait: { text: 'extra wait: falling' } }],
      ['In under 3 seconds the queue is empty. That\'s why you plan for spare room instead of running at the limit.', { ...none(0, 3), s1: { c: '' }, s2: { c: '' }, wait: { text: 'extra wait: none' } }],
    ] };
})();

const scale = { title: 'Copies for reading, pieces for writing', h: 226,
  start: { app: box(46, 112, 'App', 'ink', 72), db: box(180, 112, 'Primary', '', 90, 44), l1: line(84, 112, 132, 112) },
  steps: [
    ['One database takes every read and every write. An index comes first. This is what comes after it.'],
    ['Reads become too many, so two replicas join. They copy every change from the primary.', { r1: box(334, 52, 'Replica 1', '', 90, 44), r2: box(334, 172, 'Replica 2', '', 90, 44), c1: line(228, 100, 286, 64), c2: line(228, 124, 286, 160) }],
    ['Ana changes her address. The write goes to the primary.', { db: { c: 'ok', text: 'new' }, m: dot(108, 90) }],
    ['Half a second later she opens her profile. The read goes to replica 1, which hasn\'t got the change yet. She sees the old address.', { r1: { c: 'bad', text: 'old' }, m: dot(276, 30, 'bad') }],
    ['The copy arrives. Replicas are usually only a little behind, but a user notices their own change. So send those reads to the primary.', { r1: { c: 'ok', text: 'new' }, r2: { c: 'ok', text: 'new' }, m: null, c1: { c: 'ok' }, c2: { c: 'ok' } }],
    ['Now writes are too many. Replicas don\'t help, because each of them has to do every write as well.', { db: { c: 'bad', text: 'Primary' }, r1: { c: 'bad', text: 'Replica 1' }, r2: { c: 'bad', text: 'Replica 2' }, c1: { c: 'bad' }, c2: { c: 'bad' } }],
    ['So split the rows. Each shard holds its own accounts, and takes only their writes.', { c1: null, c2: null, l1: { x2: 180, y2: 62 }, db: { x: 240, y: 48, w: 116, c: 'wait', text: 'accounts A–H' }, r1: { x: 240, y: 112, w: 116, c: 'wait', text: 'accounts I–Q' }, r2: { x: 240, y: 176, w: 116, c: 'wait', text: 'accounts R–Z' }, l2: line(84, 112, 180, 112), l3: line(84, 112, 180, 164) }],
    ['A write for Ana touches one shard only. But a question about all accounts now has to ask every shard. That\'s the price.', { db: { c: 'ok' }, m: dot(126, 60, 'ok') }],
  ] };

const arch = { title: 'A payment that needs to send an email', h: 200,
  start: { pay: box(66, 64, 'Payments', '', 96, 40), mail: box(330, 64, 'Email', '', 90, 40), l: line(116, 64, 282, 64) },
  steps: [
    ['The payment service calls the email service, and waits for its answer.'],
    ['Email goes down. The call hangs, and then fails.', { mail: { c: 'bad' }, l: { c: 'bad' }, m: dot(200, 40, 'bad') }],
    ['So the payment fails too, although nothing is wrong with payments. A receipt has stopped people from paying.', { pay: { c: 'bad' }, m: null }],
    ['Put a topic in between. Payments writes down what happened and is done.', { pay: { c: '' }, l: { x2: 156, c: '' }, topic: { x: 200, y: 66, w: 84, h: 108, text: 'topic', c: 'area' }, l2: line(244, 64, 282, 64), mail: { c: '' } }],
    ['Email goes down again. Payments keep going through, and their events wait in the topic.', { mail: { c: 'bad' }, l2: { c: 'bad' }, pay: { c: 'ok' }, e1: box(200, 54, 'paid 1', 'wait', 62, 22), e2: box(200, 79, 'paid 2', 'wait', 62, 22), e3: box(200, 104, 'paid 3', 'wait', 62, 22) }],
    ['Email comes back and works through what it missed. The receipts are late, but nobody lost a payment.', { mail: { c: 'ok' }, l2: { c: 'ok' }, e1: { x: 330, y: 104, c: 'ok' }, e2: { x: 330, y: 130, c: 'ok' }, e3: { x: 330, y: 156, c: 'ok' } }],
    ['Another service can listen as well. Payments doesn\'t have to know about it.', { fraud: box(200, 170, 'Fraud check', 'now', 104, 36), l3: line(200, 122, 200, 150, 'now') }],
  ] };

const bigData = (() => {
  const W = { a: 80, b: 200, c: 320 }, win = (k, t) => ({ [`w${k}`]: { x: W[k], y: 96, w: 108, h: 92, text: t, c: 'area' } });
  const ev = (id, k, n, t, c = '') => ({ [id]: box(W[k] + (n % 2 ? 26 : -26), 88 + Math.floor(n / 2) * 30, t, c, 48, 24) });
  return { title: 'Counting card payments per minute', h: 196,
    start: { ...win('a', '10:00'), ...win('b', '10:01'), ...win('c', '10:02'), clock: text(200, 22, 'clock 10:00:00') },
    steps: [
      ['A stream job counts events per minute. Each event carries the time it happened, and lands in that minute\'s window.'],
      ['Two payments happen at 10:00:10 and 10:00:40 and arrive at once.', { ...ev('e1', 'a', 0, ':10', 'now'), ...ev('e2', 'a', 1, ':40', 'now'), clock: { text: 'clock 10:00:45' } }],
      ['The clock moves on. A payment from 10:01:02 goes in the next window.', { e1: { c: '' }, e2: { c: '' }, ...ev('e3', 'b', 0, ':02', 'now'), clock: { text: 'clock 10:01:03' } }],
      ['Now one arrives late. It happened at 10:00:55, on a phone in a tunnel. If you count by arrival, it lands in the wrong minute.', { e3: { c: '' }, ...ev('e4', 'b', 1, ':55', 'bad'), clock: { text: 'clock 10:01:05' } }],
      ['Counting by event time puts it where it belongs. That works because the window stays open a little longer.', { ...ev('e4', 'a', 2, ':55', 'ok') }],
      ['At 10:01:10 the job decides it has waited long enough. It closes the window and publishes 3.', { wa: { c: 'ok', h: 92 }, ra: text(80, 166, 'result: 3'), clock: { text: 'clock 10:01:10' } }],
      ['Anything later than that is a decision: drop it, or publish a correction. A longer wait is more exact, but slower.', { e4: { c: '' }, ...ev('e5', 'b', 1, ':30', 'now'), clock: { text: 'clock 10:01:31' } }],
    ] };
})();

const chat = { title: 'A message to someone who goes offline', h: 236,
  start: { ana: box(46, 56, 'Ana', 'ink', 64), ben: box(46, 176, 'Ben', 'ink', 64), g1: box(156, 56, 'Gateway 1', '', 90), g2: box(156, 176, 'Gateway 2', '', 90), svc: box(274, 116, 'Chat service', '', 104, 40), db: { x: 344, y: 200, w: 104, h: 60, text: 'messages', c: 'area' }, g1l: line(203, 66, 236, 94), g2l: line(236, 138, 203, 164), dbl: line(300, 138, 318, 166), a1: line(80, 56, 108, 56), b1: line(80, 176, 108, 176) },
  steps: [
    ['Each phone keeps one connection open to a gateway. That\'s how the server can send something first.'],
    ['Ana sends "Lunch?". It goes through her gateway to the chat service.', { m: dot(232, 72, 'now', '', 22) }],
    ['The service gives it the next number in this chat, 41, and stores it.', { m: { x: 274, y: 78, text: 41, h: 28 }, s41: box(312, 206, '41', 'ok', 28, 24) }],
    ['Only now does Ana get her tick. If the server had crashed before this, her phone would simply send it again.', { m: null, tick: box(46, 92, 'sent', 'ok', 56, 24) }],
    ['Ben is on gateway 2, so the message goes there and to his phone.', { m: dot(100, 146, 'ok', 41, 28), svc: { c: '' } }],
    ['Ben enters the metro, and his connection drops. Ana sends 42 and 43. They\'re stored, and a push notification is sent.', { m: null, b1: { c: 'bad' }, ben: { c: 'gone' }, s41: { c: '' }, s42: box(344, 206, '42', 'now', 28, 24), s43: box(376, 206, '43', 'now', 28, 24) }],
    ['He\'s back. His phone says "my last one is 41", and gets everything after it.', { b1: { c: 'ok' }, ben: { c: 'ink' }, m: dot(84, 212, 'ok', 42, 28), m2: dot(116, 212, 'ok', 43, 28), s42: { c: 'ok' }, s43: { c: 'ok' } }],
    ['The numbers do all the work: order, gaps, catching up, and the unread count.', { m: { x: 60 }, m2: { x: 92 }, s42: { c: '' }, s43: { c: '' } }],
  ] };

const forum = (() => {
  const y = [44, 84, 124, 164], row = (id, n, t, c = '') => ({ [id]: box(292, y[n], t, c, 190, 32) });
  return { title: 'A front page that is ready before you ask', h: 196,
    start: { job: box(66, 124, 'Ranking job', '', 104, 40), read: box(66, 44, '2,300 readers', 'ink', 114, 36), ...row('a', 0, 'Rust 2.0 is out, 90'), ...row('b', 1, 'My bread failed, 60'), ...row('c', 2, 'Ask: best laptop?, 40'), ...row('d', 3, 'New job, day one, 12') },
    steps: [
      ['The list on the right is stored in Redis. Reading the front page means reading that list, nothing more.', { l: line(124, 44, 192, 44) }],
      ['People vote. "My bread failed" gets 70 more. Each vote is saved, but the order doesn\'t change yet.', { b: { text: 'My bread failed, 130', c: 'now' } }],
      ['Every minute, a job ranks the recent posts.', { job: { c: 'now' }, l2: line(120, 124, 192, 124, 'now') }],
      ['It writes the new order. Now everybody sees it.', { b: { y: y[0], c: 'ok' }, a: { y: y[1] } }],
      ['A new post takes off. One minute later it\'s near the top.', { b: { c: '' }, d: { text: 'New job, day one, 95', y: y[1], c: 'ok' }, a: { y: y[2] }, c: { y: y[3] } }],
      ['The ranking ran twice. Sorting for each of 2,300 readers a second would do the same work again and again.', { d: { c: '' }, job: { c: '' }, l2: { c: '' } }],
    ] };
})();

const images = (() => {
  const Y = [44, 104, 164], feed = (n) => ({ [`f${n}`]: { x: 316, y: Y[n], w: 160, h: 50, c: 'area' }, [`n${n}`]: text(212, Y[n] + 4, ['Ana', 'Ben', 'Cho'][n], 'end') });
  const post = (id, n, k, t, c = '') => ({ [id]: box(262 + k * 52, Y[n], t, c, 44, 34) });
  return { title: 'Where a home feed comes from', h: 204,
    start: { ...feed(0), ...feed(1), ...feed(2), ...post('o1', 0, 1, 'cat'), ...post('o2', 1, 1, 'sea'), ...post('o3', 2, 1, 'cake'), eva: box(56, 60, 'Eva', 'ink', 72) },
    steps: [
      ['Each person has a feed list, ready to read. All three of them follow Eva.'],
      ['Eva posts a photo of a dog.', { p: box(56, 104, 'dog', 'now', 44, 34) }],
      ['A worker puts it at the front of each follower\'s list. That\'s three small writes.', { p: null, o1: { x: 366 }, o2: { x: 366 }, o3: { x: 366 }, ...post('d1', 0, 0, 'dog', 'now'), ...post('d2', 1, 0, 'dog', 'now'), ...post('d3', 2, 0, 'dog', 'now') }],
      ['Ben opens the app. His feed is one read. People read about 100 times more than they post, so this is the right side to make cheap.', { d1: { c: '' }, d2: { c: 'ok' }, o2: { c: 'ok' }, d3: { c: '' } }],
      ['Now a star with 10 million followers posts. Doing the same would mean 10 million writes for one photo.', { d2: { c: '' }, o2: { c: '' }, star: box(56, 176, 'Star', 'ink', 72), sp: box(118, 176, 'gig', 'bad', 44, 34) }],
      ['So the star\'s photo stays in one place. When Ben opens the app, it\'s fetched and mixed into his list.', { sp: { c: 'ok' }, ...post('m', 1, 0, 'gig', 'ok'), d2: { x: 314 }, l: line(142, 170, 234, 116, 'ok') }],
      ['Write early for most people, look up late for the few with huge followings.', { m: { c: '' }, l: { c: '' } }],
    ] };
})();

const market = { title: 'One pair of shoes left, two buyers', h: 208,
  start: { a: box(52, 56, 'Ana', 'ink', 70), b: box(52, 152, 'Ben', 'ink', 70), db: { x: 330, y: 104, w: 120, h: 112, text: 'stock', c: 'area' }, n: box(330, 112, '1', '', 56, 48), la: line(90, 56, 266, 88), lb: line(90, 152, 266, 120) },
  steps: [
    ['Both press Buy in the same second.'],
    ['Each request reads the stock first. Both see 1, so both think they can have it.', { ra: box(178, 50, 'sees 1', 'now', 64, 28), rb: box(178, 158, 'sees 1', 'now', 64, 28) }],
    ['Both write 0 and confirm the order. One pair has been sold twice.', { n: { text: '0', c: 'bad' }, ra: { text: 'sold', c: 'bad' }, rb: { text: 'sold', c: 'bad' } }],
    ['Start again. This time each sends one command: take one, but only if there\'s at least one left.', { n: { text: '1', c: '' }, ra: { text: '−1 if ≥ 1', w: 84, c: 'wait' }, rb: { text: '−1 if ≥ 1', w: 84, c: 'wait' } }],
    ['The database runs them one after the other. Ana\'s comes first and changes one row.', { n: { text: '0', c: 'ok' }, ra: { text: '1 row', c: 'ok' }, la: { c: 'ok' } }],
    ['Ben\'s finds nothing left, so it changes no rows. He\'s told it\'s sold out, before anyone charges his card.', { rb: { text: '0 rows', c: 'bad' }, lb: { c: 'bad' } }],
    ['Then Ana\'s card is charged. If it\'s declined, her pair goes back on sale.', { ra: { text: 'reserved', c: 'ok' }, rb: { text: 'sold out', c: '' }, lb: { c: '' } }],
  ] };

const rides = (() => {
  const X = (c) => 60 + c * 56, Y = (r) => 36 + r * 44, cells = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`c${i}`, { x: X(i % 6), y: Y(Math.floor(i / 6)), w: 54, h: 42, c: 'area' }]));
  const near = [0, 1, 2, 6, 7, 8, 12, 13, 14], paint = (c) => each(near, (i) => [`c${i}`, { c }]);
  const car = (id, c, r, k = '', dx = 0) => ({ [id]: dot(X(c) + dx, Y(r), k, id.toUpperCase(), 24) });
  return { title: 'Finding a driver near you', h: 194,
    start: { ...cells, ...car('a', 0, 0), ...car('b', 2, 2), ...car('d', 4, 1), ...car('e', 5, 3), ...car('f', 3, 3) },
    steps: [
      ['The city is divided into cells. Each driver\'s phone sends its position every few seconds.'],
      ['Cars move, and drop out of one cell and into another. Only the latest position matters, so it lives in memory.', { a: { x: X(1), y: Y(0) }, b: { x: X(2), y: Y(1) }, d: { x: X(4), y: Y(2) }, e: { x: X(4), y: Y(3) }, f: { x: X(2), y: Y(3) } }],
      ['Ana wants a ride. She\'s in this cell.', { me: box(X(1) - 14, Y(1), 'Ana', 'ink', 34, 24) }],
      ['Read her cell and the ones around it. That\'s 9 lookups, however many drivers the city has.', paint('wait')],
      ['Two cars are in there, A and B. The others are never looked at.', { a: { c: 'now' }, b: { c: 'now' } }],
      ['Work out the driving time for those two only. B needs 3 minutes and A needs 6, because of a one-way street.', { a: { c: '' }, b: { c: 'ok' } }],
      ['B is marked as taken with an "only if still free" update, so two riders can never get the same car.', { ...paint('area'), b: { x: X(1) + 16, c: 'ok' } }],
    ] };
})();

const typeahead = (() => {
  const row = (id, y, p, l, c = '') => ({ [`${id}k`]: box(214, y, p, c, 48, 30), [`${id}v`]: box(320, y, l, c, 150, 30) }), hit = (id, c) => ({ [`${id}k`]: { c }, [`${id}v`]: { c } });
  return { title: 'Suggestions that are ready before you type', h: 194,
    start: { log: box(64, 150, 'searches', 'wait', 92, 34) },
    steps: [
      ['All day long, searches are written to a log.'],
      ['At night a job counts them, and stores the best answers for every beginning of a word.', { l: line(114, 150, 182, 120, 'now'), ...row('a', 44, 'c', 'car, cat, coffee', 'now'), ...row('b', 88, 'ca', 'car, cat, cake', 'now'), ...row('d', 132, 'cat', 'cat, cat food', 'now') }],
      ['Now someone types c. The service looks up one row.', { l: { c: '' }, ...hit('b', ''), ...hit('d', ''), ...hit('a', 'ok'), me: box(64, 44, 'c', 'ink', 92, 36) }],
      ['They go on typing: ca. Another row, already sorted. Nothing is counted or searched now.', { me: { text: 'ca' }, ...hit('a', ''), ...hit('b', 'ok') }],
      ['And cat. Each answer takes a millisecond or so on the server, so the list keeps up with their fingers.', { me: { text: 'cat' }, ...hit('b', ''), ...hit('d', 'ok') }],
      ['The slow answer to ca arrives after the one for cat. The page must ignore it, or the list jumps back.', { old: box(64, 88, 'late: ca', 'bad', 92, 28) }],
    ] };
})();

const video = (() => {
  const X = (n) => 110 + n * 56, Y = { hi: 78, mid: 118, lo: 158 }, cols = [0, 1, 2, 3, 4];
  const all = (f) => Object.fromEntries(Object.keys(Y).flatMap((q) => cols.map((n) => [`${q}${n}`, f(q, n)])));
  const pick = (q, n, c = 'ok') => ({ [`${q}${n}`]: { c } });
  return { title: 'How a film keeps playing when the signal drops', h: 186,
    start: { film: { x: X(2), y: 28, w: 276, h: 30, text: 'film', c: 'wait' } },
    steps: [
      ['A studio uploads one long file.'],
      ['It\'s cut into segments of about six seconds.', { film: null, ...each(cols, (n) => [`s${n}`, box(X(n), 28, n + 1, 'wait', 48, 30)]) }],
      ['Many workers encode them at the same time, each in several qualities. If one worker fails, only one small job is repeated.', { ...all((q, n) => box(X(n), Y[q], n + 1, '', 48, 30)), t1: text(72, 82, 'high', 'end'), t2: text(72, 122, 'medium', 'end'), t3: text(72, 162, 'low', 'end') }],
      ['Someone presses play. The signal is good, so the player asks for segment 1 in high quality, then 2.', { ...pick('hi', 0), ...pick('hi', 1, 'now') }],
      ['The train enters a tunnel, and segment 2 took too long to arrive. The player asks for segment 3 in low quality.', { ...pick('hi', 1), ...pick('lo', 2, 'now') }],
      ['The signal gets better. Segment 4 comes in medium, and 5 in high.', { ...pick('lo', 2), ...pick('mid', 3), ...pick('hi', 4) }],
      ['It got blurry for six seconds, but it never stopped. And the player made every choice, so the servers only had to hand out files.'],
    ] };
})();

const ring = (() => {
  const at = (deg, r = 82) => ({ x: Math.round(200 + r * Math.sin(deg * Math.PI / 180)), y: Math.round(118 - r * Math.cos(deg * Math.PI / 180)) });
  const server = (id, deg, c) => ({ [id]: { ...at(deg, 82), w: 34, h: 28, text: id, c } }), KEY = { k1: 20, k2: 42, k3: 80, k4: 115, k5: 133, k6: 200, k7: 270, k8: 305 };
  const keys = (own) => each(Object.entries(own), ([k, c]) => [k, { t: 'dot', ...at(KEY[k], 82), h: 14, text: '', c }]);
  return { title: 'Adding a server without moving everything', h: 236,
    start: { ring: { t: 'dot', x: 200, y: 118, h: 164, text: '', c: 'area' }, ...server('A', 60, 'now'), ...server('B', 150, 'ok'), ...server('C', 240, 'wait'), ...server('D', 330, 'bad') },
    steps: [
      ['The simple way is hash % 4. Add a fifth server and it becomes hash % 5, and about 80% of the keys move. A ring avoids that.'],
      ['Put the servers on a circle, then the keys. Each key belongs to the next server clockwise, shown here by its colour.', keys({ k1: 'now', k2: 'now', k3: 'ok', k4: 'ok', k5: 'ok', k6: 'wait', k7: 'bad', k8: 'bad' })],
      ['Add server E between A and B.', { ...server('E', 97, 'ink') }],
      ['Only the key between A and E changes hands. All the others stay where they are.', { k3: { c: 'ink', h: 20 } }],
      ['Now C fails. Its keys go to the next server, D.', { k3: { h: 14 }, C: { c: 'gone' }, k6: { c: 'bad', h: 20 } }],
      ['But D has to take all of C\'s work alone. So in practice each server gets many points on the ring, and a loss is shared by everyone.', { k6: { h: 14 } }],
    ] };
})();

const leader = { title: 'A leader that doesn\'t know it was replaced', h: 220,
  start: { zk: { x: 200, y: 44, w: 300, h: 64, text: 'coordination service', c: 'area' }, c1: box(80, 128, 'copy 1', '', 80), c2: box(200, 128, 'copy 2', '', 80), c3: box(320, 128, 'copy 3', '', 80) },
  steps: [
    ['Three copies of a payout job. Exactly one may run it.'],
    ['Each registers and gets a number. The entry disappears by itself if the copy stops answering.', { e1: box(104, 54, '#1', '', 52, 28), e2: box(200, 54, '#2', '', 52, 28), e3: box(296, 54, '#3', '', 52, 28) }],
    ['The lowest number leads. Copy 1 also gets token 33 to show with every write.', { e1: { c: 'ok' }, c1: { c: 'ok', text: '1: token 33', w: 100 }, db: box(200, 196, 'database: last token 33', '', 200, 34) }],
    ['Copy 1 freezes, perhaps in a long garbage collection. Its entry runs out.', { c1: { c: 'gone' }, e1: null }],
    ['Copy 2 has the lowest number now. It becomes leader with token 34, and starts paying.', { e2: { c: 'ok' }, c2: { c: 'ok', text: '2: token 34', w: 100 }, db: { text: 'database: last token 34', c: 'ok' } }],
    ['Copy 1 wakes up. It has no idea that time has passed, so it goes on paying where it stopped.', { c1: { c: 'bad' }, l: line(90, 148, 130, 178, 'bad') }],
    ['The database sees token 33 after it has seen 34, and refuses. Without that check, people would be paid twice.', { db: { text: 'refused: 33 is too old', c: 'bad' } }],
  ] };

export const SYSTEM_SCENES = { 'sd-edge': edge, 'sd-quality': quality, 'sd-scale-data': scale, 'sd-architecture': arch, 'sd-big-data': bigData, 'sd-chat': chat, 'sd-forum': forum, 'sd-image-sharing': images, 'sd-marketplace': market, 'sd-ride-sharing': rides, 'sd-typeahead': typeahead, 'sd-video': video, 'ds-consistent-hashing': ring, 'ds-leader-election': leader };
