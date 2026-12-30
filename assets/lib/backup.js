// Export and import of progress for all three courses. Each course keeps its own
// localStorage key and format; a backup file just carries them side by side.
export const COURSES = [
  { key: 'sbjip.progress.v1', name: 'Java and Spring', say: (d) => plural(Object.values(d.lessons || {}).filter((l) => l?.done).length, 'lesson') + ' done' },
  { key: 'dsa-daily', name: 'DSA Daily', say: (d) => Object.values(d.users || {}).map((u) => `${u.name}: ${plural(Object.keys(u.days || {}).length, 'day')} done`).join(', ') || 'no profiles' },
  { key: 'fde-notes-progress', name: 'FDE Notes', say: (d) => plural(Object.values(d).filter((v) => v === 'done').length, 'topic') + ' known' },
];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function readCourse(key) {
  try { const v = JSON.parse(localStorage.getItem(key)); return isObj(v) ? v : null; } catch { return null; }
}

export function makeBackup() {
  const data = {};
  for (const c of COURSES) { const v = readCourse(c.key); if (v) data[c.key] = v; }
  return { app: 'interview-prep', version: 1, saved: new Date().toISOString(), data };
}

// Returns the courses found in a backup, or throws an Error with a message for the reader.
export function parseBackup(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error("That isn't a progress backup. Copy the whole text, or choose the downloaded file."); }
  if (!isObj(j) || j.app !== 'interview-prep' || j.version !== 1 || !isObj(j.data)) throw new Error("That isn't a progress backup from these sites.");
  const found = COURSES.filter((c) => isObj(j.data[c.key]) && valid(c.key, j.data[c.key]));
  if (!found.length) throw new Error('That backup has no progress in it.');
  return found.map((c) => ({ ...c, value: j.data[c.key], summary: c.say(j.data[c.key]) }));
}

function valid(key, d) {
  if (key === 'sbjip.progress.v1') return isObj(d.lessons) && isObj(d.badges) && typeof d.xp === 'number';
  if (key === 'dsa-daily') return isObj(d.users) && Object.values(d.users).every((u) => isObj(u) && ['progress', 'drafts', 'days', 'tasks'].every((k) => isObj(u[k])) && Array.isArray(u.active) && Array.isArray(u.mocks));
  return Object.values(d).every((v) => v === 'done' || v === 'revise');
}

export function applyBackup(items) {
  for (const i of items) localStorage.setItem(i.key, JSON.stringify(i.value));
}
