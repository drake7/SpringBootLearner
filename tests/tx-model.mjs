// Asserts the @Transactional model against known Spring behaviour. Prints only failures.
import { simulate } from '../assets/topics/data-transactional.js';
const cases = [
  ['happy path', {}, { orders: 'committed', audit_log: 'committed' }, '200 OK', 1, 1],
  ['outer runtime rolls back both', { throwAt: 'outer' }, { orders: 'rolledback', audit_log: 'rolledback' }, 'IllegalStateException'],
  ['checked commits', { throwAt: 'outer', exType: 'checked' }, { orders: 'committed', audit_log: 'committed' }, 'IOException'],
  ['checked + rollbackFor', { throwAt: 'outer', exType: 'checked', rollbackFor: true }, { orders: 'rolledback', audit_log: 'rolledback' }, 'IOException'],
  ['swallowed REQUIRED', { throwAt: 'inner', catchInner: true }, { orders: 'rolledback', audit_log: 'rolledback' }, 'UnexpectedRollbackException'],
  ['swallowed checked REQUIRED', { throwAt: 'inner', catchInner: true, exType: 'checked' }, { orders: 'committed', audit_log: 'committed' }, '200 OK'],
  ['swallowed REQUIRES_NEW', { prop: 'REQUIRES_NEW', throwAt: 'inner', catchInner: true }, { orders: 'committed', audit_log: 'rolledback' }, '200 OK', 2, 2],
  ['REQUIRES_NEW survives outer', { prop: 'REQUIRES_NEW', throwAt: 'outer' }, { orders: 'rolledback', audit_log: 'committed' }, 'IllegalStateException'],
  ['NESTED jpa refused', { prop: 'NESTED' }, { orders: 'rolledback', audit_log: 'none' }, 'NestedTransactionNotSupportedException'],
  ['NESTED jpa refused but caught', { prop: 'NESTED', catchInner: true }, { orders: 'committed', audit_log: 'none' }, '200 OK'],
  ['NESTED jdbc swallowed', { prop: 'NESTED', tm: 'jdbc', throwAt: 'inner', catchInner: true }, { orders: 'committed', audit_log: 'rolledback' }, '200 OK', 1, 1],
  ['NESTED jdbc outer fails', { prop: 'NESTED', tm: 'jdbc', throwAt: 'outer' }, { orders: 'rolledback', audit_log: 'rolledback' }, 'IllegalStateException'],
  ['self call swallowed', { call: 'self', throwAt: 'inner', catchInner: true }, { orders: 'committed', audit_log: 'committed' }, '200 OK'],
  ['self entry outer throws', { entry: 'self', throwAt: 'outer' }, { orders: 'committed', audit_log: 'committed' }, 'IllegalStateException', 2],
  ['self entry inner REQUIRED throws', { entry: 'self', throwAt: 'inner' }, { orders: 'committed', audit_log: 'rolledback' }, 'IllegalStateException'],
];
let fail = 0;
for (const [name, cfg, db, out, tx, peak] of cases) {
  const r = simulate(cfg);
  const errs = [];
  for (const k of Object.keys(db)) if (r.db[k] !== db[k]) errs.push(`${k}=${r.db[k]} (want ${db[k]})`);
  if (r.outcome.text !== out) errs.push(`outcome=${r.outcome.text} (want ${out})`);
  if (tx != null && r.transactions !== tx) errs.push(`tx=${r.transactions} (want ${tx})`);
  if (peak != null && r.peakConnections !== peak) errs.push(`peak=${r.peakConnections} (want ${peak})`);
  if (errs.length) { fail++; console.log(`FAIL ${name}: ${errs.join('; ')}`); }
}
process.exit(fail ? 1 : 0);
