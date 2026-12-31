// Builds dist/, the whole site: Java at /, DSA at /dsa, FDE notes at /fde.
// Usage: node scripts/build-site.mjs   (needs `npm ci --prefix fde` first)
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist');
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT);

// Java: the static files as they are. Nothing else in the repo is published.
for (const f of ['assets', 'c', 'l', 'index.html', 'java.html', 'canada.html', 'progress.html', 'backup.html', 'robots.txt', 'sitemap.xml']) {
  await cp(path.join(ROOT, f), path.join(OUT, f), { recursive: true });
}

// DSA: the browser-only copy. Its page is served at /dsa with no trailing slash, so the
// relative file names need the folder in front. Each edit must match, or the build stops.
await cp(path.join(ROOT, 'dsa/docs'), path.join(OUT, 'dsa'), { recursive: true });
async function edit(file, pairs) {
  const p = path.join(OUT, 'dsa', file);
  let s = await readFile(p, 'utf8');
  for (const [from, to] of pairs) {
    if (!s.includes(from)) throw new Error(`dsa/docs/${file} no longer contains ${from}; update scripts/build-site.mjs`);
    s = s.replaceAll(from, to);
  }
  await writeFile(p, s);
}
// One header on every Java, AI and DSA page, so each course is one click away. FDE has its own, with a link home.
// The pages mark the current course themselves (assets/app.js and dsa/web/app.js).
const header = (stats) => `<header class="site"><a class="home-link" href="/"><i aria-hidden="true"></i>Interview prep</a><nav aria-label="Courses"><a href="/dsa#/approach" data-c="approach">Approach</a><a href="/dsa" data-c="dsa">DSA</a><a href="/java" data-c="java">Java</a><a href="/c/ai" data-c="ai">AI</a><a href="/fde" data-c="fde">FDE</a></nav>${stats}</header>`;
const BAR = header('');
const CSS = '<link rel="stylesheet" href="/assets/site.css">';
for (const dir of ['.', 'c', 'l']) {
  for (const f of await readdir(path.join(OUT, dir))) {
    if (!f.endsWith('.html')) continue;
    const p = path.join(OUT, dir, f), s = await readFile(p, 'utf8');
    const next = s.replace(/<header class="top">[\s\S]*?<\/header>/, header('<div id="stats" class="stats"></div>')).replace('<link rel="stylesheet" href="/assets/style.css">', (m) => CSS + m);
    if (!next.includes('class="site"') || !next.includes(CSS)) throw new Error(`${dir}/${f} has no header or stylesheet to replace`);
    await writeFile(p, next);
  }
}

// Short addresses to remember. Each is a small page that forwards to the right place.
for (const [name, to] of [['approach', '/dsa#/approach'], ['finder', '/dsa#/approach/finder']]) {
  await writeFile(path.join(OUT, `${name}.html`), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>How to approach a problem</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${to}"></head><body><p><a href="${to}">How to approach a problem</a></p></body></html>\n`);
}
await edit('index.html', [
  ['href="vendor/', 'href="/dsa/vendor/'], ['href="icon.svg"', 'href="/dsa/icon.svg"'], ['href="style.css"', 'href="/dsa/style.css"'],
  ['src="viz.js"', 'src="/dsa/viz.js"'], ['src="static-api.js"', 'src="/dsa/static-api.js"'], ['src="app.js"', 'src="/dsa/app.js"'],
  ['<body>', `<body>${BAR}`], ['<link rel="icon"', `${CSS}<link rel="icon"`],
]);
await edit('app.js', [['"vendor/', '"/dsa/vendor/'], ['src: "icon.svg"', 'src: "/dsa/icon.svg"']]);
await edit('static-api.js', [['fetch("site.json")', 'fetch("/dsa/site.json")'], ['new Worker("py-worker.js"', 'new Worker("/dsa/py-worker.js"']]);

// FDE notes: an Astro build served from a sub-path.
execFileSync('npm', ['run', 'build'], {
  cwd: path.join(ROOT, 'fde'), stdio: 'inherit', shell: process.platform === 'win32',
  env: { ...process.env, BASE_PATH: '/fde', SITE_URL: process.env.SITE_URL || 'https://javaspringinterviewprep.vercel.app' },
});
await cp(path.join(ROOT, 'fde/dist'), path.join(OUT, 'fde'), { recursive: true });
console.log('dist/ is ready');
