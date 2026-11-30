// Dev helper: prints nothing; used by lesson authoring to check that correct answers are spread out.
// Usage: node scripts/spread-answers.mjs <lesson-id>  → lists the answer index of each quiz/predict item.
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { lesson } = await import(pathToFileURL(path.join(ROOT, 'assets/topics', `${process.argv[2]}.js`)).href);
for (const k of ['quiz', 'predict']) if (lesson[k]) console.log(k, lesson[k].map((q) => q.answer).join(' '));
