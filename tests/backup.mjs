// Unit checks for progress backups: a round trip, and bad input that must be refused.
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
const { COURSES, makeBackup, parseBackup, applyBackup } = await import('../assets/lib/backup.js');
const user = { name: 'Ana', progress: {}, drafts: {}, days: { 1: '2026-12-01' }, tasks: {}, active: [], mocks: [] };
const good = { 'sbjip.progress.v1': { xp: 5, lessons: { a: { done: true } }, badges: {} }, 'dsa-daily': { now: 'Ana', users: { Ana: user } }, 'fde-notes-progress': { 'x/0': 'done', 'x/1': 'revise' } };
for (const c of COURSES) mem.set(c.key, JSON.stringify(good[c.key]));
mem.set('unrelated', '1');
const text = JSON.stringify(makeBackup());
assert.ok(!text.includes('unrelated'));
mem.clear(); applyBackup(parseBackup(text));
for (const c of COURSES) assert.deepEqual(JSON.parse(mem.get(c.key)), good[c.key]);
const wrap = (data) => JSON.stringify({ app: 'interview-prep', version: 1, data });
for (const bad of ['', 'nope', '[]', '{}', 'null', wrap({}), wrap({ other: {} }), wrap({ 'fde-notes-progress': { a: '<b>' } }), wrap({ 'dsa-daily': { users: { A: {} } } }), wrap({ 'sbjip.progress.v1': [] })]) assert.throws(() => parseBackup(bad), Error, bad);
console.log('backup: ok');
