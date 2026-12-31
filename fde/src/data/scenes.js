// Animated pictures for the notes. The format is explained in assets/lib/scene.js at the top of the repo.
const text = (x, y, t, a = 'start') => ({ t: 'text', x, y, text: t, a });

/* Three tasks, each: 10 of CPU, 80 of waiting, 10 of CPU. t is how far time has got. */
const waits = (() => {
  const K = 1.2, X = 20, part = (id, y, from, len, c, t) => { const w = Math.max(0, Math.min(len, t - from)) * K; return { [id]: { x: X + from * K + w / 2, y, w, h: 18, c } }; };
  const task = (id, y, s, t) => ({ ...part(`${id}a`, y, s, 10, 'ink', t), ...part(`${id}b`, y, s + 10, 80, 'wait', t), ...part(`${id}c`, y, s + 90, 10, 'ink', t) });
  const at = (t) => ({ ...task('s1', 46, 0, t), ...task('s2', 46, 100, t), ...task('s3', 46, 200, t), ...task('p1', 104, 0, t), ...task('p2', 126, 10, t), ...task('p3', 148, 20, t) });
  return { title: 'Three tasks that mostly wait', h: 196,
    start: { l1: text(X, 26, 'One after another'), l2: text(X, 84, 'Threads or asyncio'), k1: { x: 30, y: 184, w: 18, h: 12, c: 'ink' }, k2: text(46, 188, 'using the CPU'), k3: { x: 168, y: 184, w: 18, h: 12, c: 'wait' }, k4: text(184, 188, 'waiting for the network'), ...at(0) },
    steps: [
      ['Each task does a little work, waits for the network, then does a little more.'],
      ['The first task starts in both rows. Then it has nothing to do but wait.', at(10)],
      ['On top, the program waits too. Below, it uses that time to start tasks 2 and 3.', at(30)],
      ['At this point the top row has finished one task. Below, all three are nearly done.', at(100)],
      ['The bottom row finishes. The waits overlapped, but only one task ever used the CPU at a time.', { ...at(120), d2: text(X + 128 * K, 130, 'done', 'start') }],
      ['The top row takes more than twice as long, and it did exactly the same amount of work.', { ...at(300), d1: text(X + 300 * K, 26, 'done', 'end') }],
    ] };
})();

const names = { title: 'Names and objects', h: 200,
  start: { a: { x: 60, y: 60, w: 60, h: 36, text: 'a' }, ten: { x: 270, y: 32, w: 60, h: 36, text: 10, c: 'wait' }, r: { t: 'line', x: 92, y: 56, x2: 238, y2: 34, head: 1 } },
  steps: [
    ['a = 10. The name a points at an object that holds 10.'],
    ['a = a + 1. An int can\'t change, so Python builds a new object, 11.', { eleven: { x: 270, y: 88, w: 60, h: 36, text: 11, c: 'now' } }],
    ['Then the name moves to it. The object 10 was never changed.', { ten: { c: 'gone' }, eleven: { c: 'ok' }, r: { c: 'now', y: 64, y2: 86 } }],
    ['Now a list. nums points at it, and so does other, because other = nums copies the name, not the list.', { r: { c: '' }, eleven: { c: '' }, nums: { x: 60, y: 156, w: 72, h: 34, text: 'nums' }, other: { x: 340, y: 156, w: 72, h: 34, text: 'other' }, list: { x: 200, y: 156, w: 80, h: 36, text: '[ ]', c: 'wait' }, r1: { t: 'line', x: 96, y: 156, x2: 158, y2: 156, head: 1 }, r2: { t: 'line', x: 304, y: 156, x2: 242, y2: 156, head: 1 } }],
    ['nums.append(100) changes the list itself. No name moved, so other shows the 100 as well.', { list: { text: '[100]', c: 'now' } }],
  ] };

const copies = { title: 'Shallow and deep copies', h: 190,
  start: { l1: text(20, 20, 'original'), o: { x: 62, y: 52, w: 84, h: 36, text: 'outer list' }, i: { x: 300, y: 52, w: 84, h: 36, text: '[1, 2]', c: 'wait' }, r: { t: 'line', x: 104, y: 52, x2: 256, y2: 52, head: 1 } },
  steps: [
    ['A list can hold another list. Really, it holds a pointer to it.'],
    ['A shallow copy makes a new outer list and copies the pointer. Both now lead to the same inner list.', { l2: text(20, 104, 'shallow copy'), s: { x: 62, y: 136, w: 84, h: 36, text: 'outer list', c: 'now' }, rs: { t: 'line', x: 104, y: 130, x2: 262, y2: 72, head: 1, c: 'now' } }],
    ['Change the inner list through the copy, and the original changes too.', { i: { text: '[1, 99]', c: 'bad' }, s: { c: '' }, rs: { c: '' } }],
    ['A deep copy copies everything on the way down, so it gets an inner list of its own.', { l2: { text: 'deep copy' }, i: { text: '[1, 2]', c: 'wait' }, i2: { x: 300, y: 136, w: 84, h: 36, text: '[1, 2]', c: 'now' }, rs: { y: 136, x2: 256, y2: 136, c: 'now' } }],
    ['Change that one, and the original doesn\'t notice.', { i2: { text: '[1, 99]', c: 'ok' }, rs: { c: '' } }],
  ] };

/* Three orders with two products each: Pen Book, Pen Bag, Book Bag. */
const nPlusOne = (() => {
  const dots = (n) => ({ c: { text: `${n} ${n === 1 ? 'query' : 'queries'}` } });
  return { title: 'One query, then one more for every item', h: 200,
    start: { api: { x: 70, y: 110, w: 90, h: 130, text: 'GraphQL', c: 'area' }, db: { x: 330, y: 110, w: 90, h: 130, text: 'Database', c: 'area' }, c: text(200, 20, '0 queries', 'middle') },
    steps: [
      ['The client asks for three orders and the products in each. There are two products per order.'],
      ['First query: get the orders. Three come back.', { q0: { t: 'dot', x: 262, y: 60, h: 22, c: 'ok', text: '' }, ...dots(1), o: { x: 70, y: 84, w: 74, h: 28, text: '3 orders' } }],
      ['Each item now asks for its own product. Order 1 sends two queries.', { q1: { t: 'dot', x: 262, y: 88, h: 22, text: 1, c: 'now' }, q2: { t: 'dot', x: 236, y: 88, h: 22, text: 2, c: 'now' }, ...dots(3) }],
      ['Orders 2 and 3 do the same. Products 1, 2 and 3 are each fetched twice.', { q3: { t: 'dot', x: 262, y: 116, h: 22, text: 1, c: 'bad' }, q4: { t: 'dot', x: 236, y: 116, h: 22, text: 3, c: 'now' }, q5: { t: 'dot', x: 262, y: 144, h: 22, text: 2, c: 'bad' }, q6: { t: 'dot', x: 236, y: 144, h: 22, text: 3, c: 'bad' }, ...dots(7) }],
      ['That\'s 7 round trips for 6 items. With 4,000 items it would be 4,001.', {}],
      ['Now with a DataLoader. The items still ask one by one, but the loader holds their ids for a moment.', { ...dots(1), ...Object.fromEntries([1, 1, 2, 2, 3, 3].map((y, i) => [`q${i + 1}`, { x: 142 + (i % 2) * 24, y: 60 + y * 28, c: 'wait' }])) }],
      ['It drops the repeats and sends one query with ids 1, 2 and 3.', { q3: null, q5: null, q6: null, q1: { x: 216, y: 110, c: 'ok' }, q2: { x: 240, y: 110, c: 'ok' }, q4: { x: 264, y: 110, c: 'ok' }, ...dots(2) }],
      ['Two queries in total, whether there are 6 items or 4,000.', {}],
    ] };
})();

const vpc = (() => {
  const go = (x, y, c = 'now') => ({ m: { t: 'dot', x, y, h: 18, c } });
  return { title: 'Who can reach what', h: 232,
    start: { pub: { x: 140, y: 150, w: 130, h: 150, text: 'Public subnet', c: 'area' }, pri: { x: 310, y: 150, w: 130, h: 150, text: 'Private subnet', c: 'area' }, net: { x: 140, y: 24, w: 110, h: 32, text: 'Internet', c: 'ink' }, lb: { x: 140, y: 126, w: 104, h: 32, text: 'Load balancer' }, nat: { x: 140, y: 190, w: 104, h: 32, text: 'NAT gateway' }, app: { x: 310, y: 126, w: 104, h: 32, text: 'App server' }, dbs: { x: 310, y: 190, w: 104, h: 32, text: 'Database' } },
    steps: [
      ['The app and the database sit in a private subnet. Only the public subnet has a route to the internet.'],
      ['A visitor\'s request comes in through the internet gateway.', go(140, 56)],
      ['It reaches the load balancer, the only thing open to visitors.', { ...go(180, 104), lb: { c: 'ok' } }],
      ['The load balancer passes it to the app, inside the VPC.', { ...go(350, 104), lb: { c: '' }, app: { c: 'ok' } }],
      ['The app asks the database. That traffic never leaves the private subnet.', { ...go(350, 168), app: { c: '' }, dbs: { c: 'ok' } }],
      ['Next, the app needs a software update from the internet. It can\'t go out directly, so it goes to the NAT gateway.', { ...go(180, 168), dbs: { c: '' }, nat: { c: 'ok' } }],
      ['The NAT gateway sends the request out and passes the reply back.', go(60, 56)],
      ['Now a stranger tries to connect to the database. It has no public address and no route in, so nothing arrives.', { ...go(310, 56, 'bad'), nat: { c: '' } }],
    ] };
})();

export default { waits, names, copies, 'n-plus-one': nPlusOne, vpc };
