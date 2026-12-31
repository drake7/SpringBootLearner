// Animated pictures for lessons where the idea is about things moving. Shown under "See it move".
// Lesson id -> a scene for lib/scene.js, which explains the format.
const label = (x, y, text, a = 'start') => ({ t: 'text', x, y, text, a, c: '' });
import { SYSTEM_SCENES } from './scenes-system.js';

/* ---------- HashMap: 8 buckets, threshold 6 ---------- */
// Buckets are what hash & 7 and hash & 15 give for these spread hashes.
const KEYS = [['cat', 18], ['dog', 5], ['owl', 10], ['bee', 7], ['ant', 24], ['fox', 13], ['elk', 3]];
const hashmap = (() => {
  const row = (n) => ({ x: n < 8 ? 78 : 278, y: 34 + (n % 8) * 34 });
  const slots = (from, to) => Object.fromEntries(Array.from({ length: to - from }, (_, n) => { const p = row(n + from); return [`b${n + from}`, { x: p.x - 40, y: p.y, w: 32, h: 28, text: n + from, c: 'wait' }]; }));
  const place = (size, upto) => { const depth = {}; return Object.fromEntries(KEYS.slice(0, upto).map(([k, h]) => { const b = h % size, d = depth[b] = (depth[b] ?? -1) + 1, p = row(b); return [k, { x: p.x + 8 + d * 52, y: p.y, w: 44, h: 26, text: k }]; })); };
  const at = (n, size, c) => ({ ...place(size, n), [KEYS[n - 1][0]]: { ...place(size, n)[KEYS[n - 1][0]], c } });
  const plain = Object.fromEntries(KEYS.map(([k]) => [k, { c: '' }]));
  const settle = (n) => Object.fromEntries(KEYS.slice(0, n).map(([k]) => [k, { c: '' }]));
  return { title: 'Seven puts into a HashMap', h: 314, start: { ...slots(0, 8), in: { x: 200, y: 306, text: 'size 0, resize above 6', t: 'text' } },
    steps: [
      ['The table starts here with 8 buckets. With a load factor of 0.75, it grows once it holds more than 6 keys.'],
      ['put("cat"). Its hash is 18, and 18 & 7 is 2, so it goes straight to bucket 2. Nothing is searched.', { ...at(1, 8, 'now'), in: { text: 'size 1, resize above 6' } }],
      ['put("dog"). 5 & 7 is 5, so bucket 5.', { ...settle(1), ...at(2, 8, 'now'), cat: { c: '' }, in: { text: 'size 2, resize above 6' } }],
      ['put("owl"). 10 & 7 is 2 as well. That\'s a collision, so owl joins the list in bucket 2. A get there compares hashes, then calls equals.', { ...settle(2), owl: at(3, 8, 'bad').owl, cat: { c: 'wait' }, dog: { c: '' }, in: { text: 'size 3, resize above 6' } }],
      ['Three more keys. fox collides with dog in bucket 5. The map now holds 6, which is the limit.', { ...settle(3), ...Object.fromEntries(['bee', 'ant', 'fox'].map((k) => [k, { ...place(8, 6)[k], c: 'now' }])), in: { text: 'size 6, resize above 6' } }],
      ['put("elk") makes 7. That\'s over the limit, so the table doubles to 16 buckets.', { ...settle(6), elk: { ...place(8, 7).elk, c: 'bad' }, ...slots(8, 16), in: { text: 'size 7, table doubled' } }],
      ['Each key now uses one more bit of its hash. It either stays where it is or moves up by exactly 8. owl goes from 2 to 10, ant from 0 to 8, fox from 5 to 13.', { ...plain, ...place(16, 7), owl: { ...place(16, 7).owl, c: 'ok' }, ant: { ...place(16, 7).ant, c: 'ok' }, fox: { ...place(16, 7).fox, c: 'ok' }, in: { text: 'size 7, resize above 12' } }],
      ['cat stayed in bucket 2, because that extra bit is 0 in its hash. Both collisions are gone, so every get is one jump again.', { ...settle(7), in: { text: 'size 7, resize above 12' } }],
    ] };
})();

/* ---------- thread pool: core 2, queue 3, max 4 ---------- */
const pool = (() => {
  const T = [[75, 80], [158, 80], [242, 80], [325, 80]], Q = [120, 200, 280];
  const task = (n, x, y, c = 'now') => ({ [`t${n}`]: { x, y, w: 40, h: 26, text: `#${n}`, c } });
  const thread = (n, c = '') => ({ [`w${n}`]: { x: T[n][0], y: T[n][1], w: 72, h: 74, text: `thread ${n + 1}`, c: 'area' } });
  const run = (n, k, c) => task(n, T[k][0], T[k][1] + 12, c), wait = (n, k) => task(n, Q[k], 186, 'wait');
  return { title: 'A pool with 2 core threads, a queue of 3 and a maximum of 4', h: 250,
    start: { l1: label(8, 20, 'Threads'), l2: label(8, 146, 'Queue'), ...Object.fromEntries(Q.map((x, i) => [`q${i}`, { x, y: 186, w: 72, h: 44, c: 'area' }])) },
    steps: [
      ['No tasks yet, so no threads. The pool creates them only when work arrives.'],
      ['Tasks 1 and 2 arrive. Each gets a new core thread.', { ...thread(0), ...thread(1), ...run(1, 0), ...run(2, 1) }],
      ['Task 3 arrives. Both core threads are busy, so it waits in the queue. The pool does not add a third thread yet.', { ...run(1, 0, 'ok'), ...run(2, 1, 'ok'), ...wait(3, 0) }],
      ['Tasks 4 and 5 fill the queue.', { ...wait(4, 1), ...wait(5, 2) }],
      ['Task 6 arrives. Only now, with the queue full, does the pool add a thread. Task 6 runs at once, ahead of 3, 4 and 5.', { ...thread(2), ...run(6, 2) }],
      ['Task 7 gets thread 4, which is the maximum.', { ...run(6, 2, 'ok'), ...thread(3), ...run(7, 3) }],
      ['Task 8 has nowhere to go. The pool rejects it, and by default execute() throws RejectedExecutionException.', { ...run(7, 3, 'ok'), ...task(8, 360, 226, 'bad'), l3: label(330, 230, 'rejected', 'end') }],
      ['Task 1 finishes. Its thread takes the oldest waiting task, 3, and the queue moves up.', { t1: null, t8: null, l3: null, ...run(3, 0), ...wait(4, 0), ...wait(5, 1) }],
      ['With an unbounded queue, tasks 6 and 7 would have waited too. The queue never fills, so the maximum never matters.', { ...run(3, 0, 'ok') }],
    ] };
})();

/* ---------- generational GC ---------- */
const gc = (() => {
  const E = (n) => ({ x: 48 + (n % 4) * 42, y: 66 + Math.floor(n / 4) * 38 }), S0 = [248, 66], S1 = [248, 150], obj = (p, c = '', text = '') => ({ x: p[0] ?? p.x, y: p[1] ?? p.y, w: 32, h: 28, text, c });
  const fill = (tag, live) => Object.fromEntries(Array.from({ length: 8 }, (_, n) => [`${tag}${n}`, obj(E(n), '', live[n] || '')]));
  const dead = (tag, live) => Object.fromEntries(Array.from({ length: 8 }, (_, n) => n).filter((n) => !live[n]).map((n) => [`${tag}${n}`, { c: 'gone' }]));
  const drop = (tag, live) => Object.fromEntries(Array.from({ length: 8 }, (_, n) => n).filter((n) => !live[n]).map((n) => [`${tag}${n}`, null]));
  const A = { 2: 'A', 5: 'B' }, B = { 1: 'C' };
  return { title: 'Where objects go as they get older', h: 220,
    start: { eden: { x: 111, y: 90, w: 190, h: 150, text: 'Eden', c: 'area' }, s0: { x: 260, y: 56, w: 92, h: 72, text: 'Survivor 1', c: 'area' }, s1: { x: 260, y: 136, w: 92, h: 72, text: 'Survivor 2', c: 'area' }, old: { x: 352, y: 96, w: 80, h: 152, text: 'Old', c: 'area' } },
    steps: [
      ['The heap is split by age. New objects start in eden.'],
      ['The app creates objects until eden is full. Most are needed only for a moment.', fill('a', A)],
      ['Young collection. It follows references from the roots. Only A and B are still in use. Everything else is garbage.', { ...dead('a', A), a2: { c: 'ok' }, a5: { c: 'ok' } }],
      ['A and B are copied out, and eden is empty again. The six dead objects cost nothing. The work depends on what survives.', { ...drop('a', A), a2: { x: 240, y: 64 }, a5: { x: 280, y: 64 } }],
      ['Eden fills again.', { ...fill('b', B), a2: { c: '' }, a5: { c: '' } }],
      ['The next collection finds C alive in eden and A alive in survivor 1. B is no longer used.', { ...dead('b', B), b1: { c: 'ok' }, a2: { c: 'ok' }, a5: { c: 'gone' } }],
      ['The live ones are copied to the other survivor space, so there are never gaps to fill.', { ...drop('b', B), a5: null, a2: { x: 240, y: 144 }, b1: { x: 280, y: 144 } }],
      ['A keeps surviving, collection after collection. Then it\'s promoted to the old generation, which is collected less often.', { a2: { x: 352, y: 80, c: 'now' }, b1: { c: '' } }],
      ['Trouble starts when short-lived objects get promoted too. Old fills up, and a full collection stops every thread.', { a2: { x: 334, c: '' }, ...Object.fromEntries([[370, 80], [334, 116], [370, 116], [334, 152], [370, 152]].map((p, n) => [`o${n}`, obj(p, 'bad')])) }],
    ] };
})();

/* ---------- Kafka: 3 partitions, one group ---------- */
const kafka = (() => {
  const P = [52, 112, 172], rec = (p, n, text, c = '') => ({ x: 104 + n * 38, y: P[p], w: 34, h: 28, text, c });
  const con = (id, y, text, c = 'ink') => ({ [id]: { x: 356, y, w: 76, h: 34, text, c } }), line = (p, y, c = 'now') => ({ [`arrow${p}`]: { t: 'line', x: 262, y: P[p], x2: 316, y2: y, head: 1, c } });
  return { title: 'One topic, three partitions, one consumer group', h: 212,
    start: { ...Object.fromEntries(P.map((y, i) => [`p${i}`, { x: 172, y, w: 180, h: 44, c: 'area' }])), ...Object.fromEntries(P.map((y, i) => [`n${i}`, label(10, y + 4, `P${i}`)])) },
    steps: [
      ['The topic has three partitions. Each is a separate log that only grows at the end.'],
      ['A record for account A arrives. The hash of its key picks partition 0.', { a1: rec(0, 0, 'A1', 'now') }],
      ['The next records are for B and C. Their keys pick partitions 2 and 1.', { a1: { c: '' }, b1: rec(2, 0, 'B1', 'now'), c1: rec(1, 0, 'C1', 'now') }],
      ['More events for A. The same key always gives the same partition, so A1, A2 and A3 stay in order.', { b1: { c: '' }, c1: { c: '' }, a2: rec(0, 1, 'A2', 'now'), a3: rec(0, 2, 'A3', 'now'), b2: rec(2, 1, 'B2') }],
      ['One consumer joins the group. It gets all three partitions.', { a2: { c: '' }, a3: { c: '' }, ...con('x', 112, 'consumer 1'), ...line(0, 112), ...line(1, 112), ...line(2, 112) }],
      ['Two more join, and the group rebalances. Now each has one partition, so they work in parallel.', { ...con('x', 52, 'consumer 1'), ...con('y', 112, 'consumer 2'), ...con('w', 172, 'consumer 3'), ...line(0, 52), ...line(1, 112), ...line(2, 172) }],
      ['Consumer 1 has processed A1 and A2, but has committed only A1. Then it crashes.', { a1: { c: 'ok' }, a2: { c: 'now' }, x: { c: 'bad' }, arrow0: { c: 'bad' } }],
      ['Partition 0 moves to consumer 2, which starts after the last commit. So A2 is processed again. That\'s why consumers must handle duplicates.', { x: null, ...line(0, 104), a2: { c: 'bad' } }],
    ] };
})();

/* ---------- pass by value ---------- */
const byValue = {
  title: 'What the method really receives', h: 210,
  start: { l1: label(20, 20, 'Caller'), l2: label(190, 20, 'Method'), l3: label(300, 20, 'Heap'), list: { x: 60, y: 90, w: 76, h: 40, text: 'names' }, obj: { x: 340, y: 90, w: 84, h: 44, text: '["Ana"]', c: 'wait' }, r1: { t: 'line', x: 98, y: 90, x2: 298, y2: 90, head: 1 } },
  steps: [
    ['names is not the list. It holds a reference, which is a value that leads to the list on the heap.'],
    ['Call add(names). Java copies the reference into the parameter p. The list itself isn\'t copied.', { p: { x: 220, y: 150, w: 60, h: 40, text: 'p', c: 'now' }, r2: { t: 'line', x: 250, y: 146, x2: 316, y2: 113, head: 1, c: 'now' } }],
    ['p.add("Bo") follows the reference and changes the list. There\'s only one list, so the caller sees the change.', { obj: { text: '["Ana", "Bo"]', w: 100, c: 'now' }, r1: { x2: 290 } }],
    ['Now the method runs p = new ArrayList<>(). That makes a second list and points p at it.', { obj: { c: 'wait' }, obj2: { x: 340, y: 172, w: 84, h: 40, text: '[ ]', c: 'now' }, r2: { x: 250, y: 152, x2: 298, y2: 168 } }],
    ['Only the copy changed. names still leads to the first list. If Java passed by reference, the caller would now see the empty one.', { obj2: { c: '' }, list: { c: 'ok' }, obj: { c: 'ok' }, r1: { c: 'ok' }, r2: { c: '' } }],
    ['The method returns, and p is gone. The second list has no references left, so the garbage collector can have it.', { p: null, r2: null, obj2: { c: 'gone' } }],
  ] };

/* ---------- LLM: one token at a time. The percentages are made up for the picture. ---------- */
const tokens = (() => {
  const word = (id, x, text, c = '') => ({ [id]: { x, y: 34, w: text.length * 8 + 18, h: 32, text, c } });
  const bars = (list, pick) => Object.fromEntries(list.flatMap(([t, p], i) => { const y = 104 + i * 32, w = p * 2.1; return [[`t${i}`, { t: 'text', x: 118, y: y + 4, text: t, a: 'end' }], [`g${i}`, { x: 130 + w / 2, y, w, h: 20, c: i === pick ? 'now' : 'wait' }], [`v${i}`, { t: 'text', x: 140 + w, y: y + 4, text: p + '%', a: 'start' }]]; }));
  return { title: 'How an answer gets written', h: 200,
    start: { ...word('a', 31, 'The'), ...word('b', 95, 'payment'), ...word('c', 159, 'was') },
    steps: [
      ['The model gets the text so far. It doesn\'t plan a whole sentence. It works out what could come next. The percentages here are made up.'],
      ['It gives every possible next token a chance. For this text, "declined" is the most likely.', bars([['declined', 52], ['sent', 31], ['purple', 1]], -1)],
      ['One is picked, usually a likely one. That\'s also why the same question can get two different answers.', bars([['declined', 52], ['sent', 31], ['purple', 1]], 0)],
      ['The new token joins the text, and the whole thing goes round again.', { ...word('d', 226, 'declined', 'now'), ...bars([['because', 64], ['by', 22], ['today', 6]], -1) }],
      ['Another token. A long answer takes longer because each one needs its own round.', { ...word('d', 226, 'declined'), ...word('e', 309, 'because', 'now'), ...bars([['of', 45], ['the', 40], ['your', 9]], -1) }],
      ['Notice what never happened: nobody looked up the payment. If the real reason isn\'t in the request, the model writes one that sounds likely.', { ...word('e', 309, 'because'), ...bars([['of', 45], ['the', 40], ['your', 9]], 1) }],
    ] };
})();

export const SCENES = { 'col-hashmap': hashmap, 'cc-thread-pools': pool, 'jvm-gc': gc, 'mp-kafka': kafka, 'core-pass-by-value': byValue, 'ai-llm': tokens, ...SYSTEM_SCENES };
