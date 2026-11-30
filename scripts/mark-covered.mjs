// Marks source-index items as covered when their lesson is ready, and refreshes content/coverage.json.
// Usage: node scripts/mark-covered.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { allLessons } = await import(pathToFileURL(path.join(ROOT, 'assets/lessons.js')).href);
const ready = new Set(allLessons().filter((l) => l.ready).map((l) => l.id));
const idxPath = path.join(ROOT, 'content/source-index.json');
const items = JSON.parse(await readFile(idxPath, 'utf8'));
for (const it of items) if (ready.has(it.lesson)) it.covered = true;
await writeFile(idxPath, JSON.stringify(items, null, 1) + '\n');
const covPath = path.join(ROOT, 'content/coverage.json');
const cov = JSON.parse(await readFile(covPath, 'utf8'));
for (const [id, c] of Object.entries(cov)) c.covered = items.filter((i) => i.lesson === id && !i.dupOf && i.covered).length;
await writeFile(covPath, JSON.stringify(cov, null, 1) + '\n');
console.log([...ready].map((id) => `${id}: ${cov[id]?.covered}/${cov[id]?.unique}`).join(', '));
