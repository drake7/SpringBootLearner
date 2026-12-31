// Checks every animated scene: shapes have places, stay on the board, and boxes with text have room for it.
import { pictures } from '../assets/lib/scene.js';
import { SCENES } from '../assets/scenes.js';
import fde from '../fde/src/data/scenes.js';
const bad = [], types = {};
for (const [name, s] of [...Object.entries(SCENES), ...Object.entries(fde)]) pictures(s).forEach((pic, i) => {
  for (const [id, o] of Object.entries(pic)) {
    const at = `${name} step ${i + 1} ${id}`, box = (o.t || 'box') === 'box', w = (o.w ?? 60) / 2, h = (o.h ?? 34) / 2;
    const kind = types[`${name} ${id}`] ??= o.t || 'box'; if (kind !== (o.t || 'box')) bad.push(`${at}: the name is used for two different shapes`);
    if (!Number.isFinite(o.x) || !Number.isFinite(o.y)) bad.push(`${at}: no position`);
    else if (box && (o.x - w < 0 || o.x + w > 400 || o.y - h < 0 || o.y + h > s.h)) bad.push(`${at}: off the board`);
    if (box && o.text && String(o.text).length * 7.6 > (o.w ?? 60) + 2) bad.push(`${at}: "${o.text}" is too long`);
  }
});
if (bad.length) { console.log(bad.join('\n')); process.exit(1); }
console.log('scenes: ok');
