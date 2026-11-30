// Progress persistence. localStorage can throw (private mode, blocked storage),
// so every access is wrapped and the app works without it.
const KEY = 'sbjip.progress.v1';

function read() {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function write(p) {
  try { window.localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}

const empty = () => ({ xp: 0, lessons: {}, badges: {}, streak: { count: 0, last: null } });

let cache = null;
export function getProgress() {
  if (!cache) cache = { ...empty(), ...(read() || {}) };
  return cache;
}

const listeners = new Set();
export const onProgress = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
function save(p) { cache = p; write(p); listeners.forEach((fn) => fn(p)); }

export function localDay(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function dayDiff(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

// Streak counts consecutive local days with at least one finished assessment.
export function bumpStreak(p, today = localDay()) {
  const s = p.streak || { count: 0, last: null };
  if (s.last === today) return s;
  const gap = s.last ? dayDiff(s.last, today) : null;
  return { count: gap === 1 ? s.count + 1 : 1, last: today };
}

// Records a result. XP only rises when the best score improves, so replays can't farm XP.
export function recordResult(lessonId, part, { score, max, xp }) {
  const p = structuredClone(getProgress());
  const L = p.lessons[lessonId] || { best: {}, done: false };
  const prevBest = L.best[part] || 0;
  const pct = max ? score / max : 0;
  const earned = Math.max(0, Math.round(xp * pct) - Math.round(xp * prevBest));
  L.best[part] = Math.max(prevBest, pct);
  if (part === 'assessment') L.done = true;
  p.lessons[lessonId] = L;
  p.xp += earned;
  p.streak = bumpStreak(p);
  save(p);
  return { earned, pct, progress: p };
}

export function awardBadge(id) {
  const p = getProgress();
  if (p.badges[id]) return false;
  const next = structuredClone(p);
  next.badges[id] = localDay();
  save(next);
  return true;
}

export function resetProgress() { save(empty()); }
