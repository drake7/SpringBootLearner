// Progress is kept in this browser only.
const KEY = 'fde-notes-progress';
let memory = {};
export function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return memory; }
}
export function save(value) {
  memory = value;
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* storage is off */ }
}
