// Smoke test: loads every route at phone width and checks for console errors, broken
// requests, horizontal overflow, and a working demo → predict → assessment → score flow.
// Prints only problems. Exit code 1 on any problem.
// Run: node tests/smoke.mjs   (uses the preinstalled Playwright + Chromium)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
// Playwright is resolved like require() so a globally installed copy works without a package.json.
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Every route must be listed here. Lesson routes get the full interaction check.
const ROUTES = [
  '/',
  '/progress',
  '/c/java-core', '/c/collections', '/c/concurrency', '/c/jvm', '/c/modern-java', '/c/spring-core',
  '/c/spring-boot', '/c/web-rest', '/c/data', '/c/security', '/c/testing', '/c/microservices', '/c/incidents',
  '/l/data-transactional',
];

// Per-lesson demo checks: click a preset, expect a computed outcome.
const DEMO_CHECKS = {
  'data-transactional': [
    { preset: 'happy', outcome: '200 OK', table: { orders: '✓ Committed', audit_log: '✓ Committed' } },
    { preset: 'self', outcome: 'IllegalStateException', table: { orders: '✓ Committed' } },
    { preset: 'swallow', outcome: 'UnexpectedRollbackException', table: { orders: '✗ Rolled back' } },
    { preset: 'new', outcome: 'IllegalStateException', table: { orders: '✗ Rolled back', audit_log: '✓ Committed' } },
    { preset: 'nested', outcome: 'NestedTransactionNotSupportedException' },
  ],
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.xml': 'application/xml', '.txt': 'text/plain', '.json': 'application/json' };
async function tryFile(p) { try { const s = await stat(p); return s.isFile() ? p : null; } catch { return null; } }

// Mimics Vercel: exact file, then cleanUrls (.html), then SPA fallback to index.html (not for /assets).
const server = http.createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const safe = path.normalize(url).replace(/^(\.\.[/\\])+/, '');
  const base = path.join(ROOT, safe);
  if (!base.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  let file = (url === '/' ? await tryFile(path.join(ROOT, 'index.html')) : null)
    || (await tryFile(base)) || (await tryFile(base + '.html'));
  let status = 200;
  if (!file) {
    if (url.startsWith('/assets/')) { res.writeHead(404).end('not found'); return; }
    file = path.join(ROOT, 'index.html');
  }
  res.writeHead(status, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(await readFile(file));
});
await new Promise((r) => server.listen(0, r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const problems = [];
const fail = (route, msg) => problems.push(`${route}: ${msg}`);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });

async function checkLesson(page, route, id) {
  const demo = page.locator(`[data-demo="${id}"]`);
  if (!(await demo.count()) || !(await demo.locator('*').count())) { fail(route, 'demo did not render'); return; }
  for (const c of DEMO_CHECKS[id] || []) {
    await demo.locator(`[data-preset="${c.preset}"]`).click();
    const out = await demo.locator('[data-outcome]').getAttribute('data-outcome');
    if (out !== c.outcome) fail(route, `preset ${c.preset}: outcome "${out}", expected "${c.outcome}"`);
    for (const [t, want] of Object.entries(c.table || {})) {
      const got = (await demo.locator(`td[data-table="${t}"]`).textContent())?.trim();
      if (got !== want) fail(route, `preset ${c.preset}: ${t} "${got}", expected "${want}"`);
    }
  }
  // Answer every quiz/predict form (first option), then every review card.
  for (const form of await page.locator('form.qcard').all()) {
    await form.locator('input[type=radio]').first().check();
    await form.locator('button[type=submit]').click();
    if (!(await form.locator('.fb.ok, .fb.bad').count())) fail(route, 'quiz feedback missing');
  }
  for (const card of await page.locator('form.rcard').all()) {
    for (const fs of await card.locator('fieldset').all()) await fs.locator('input[type=radio]').first().check();
    await card.locator('button[type=submit]').click();
    if (!(await card.locator('.fb [class="pts"], .fb .pts').count())) fail(route, 'review score missing');
  }
  const done = await page.locator('.finish[data-complete="true"]').count();
  if (!done) fail(route, 'assessment did not complete');
  const xp = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('sbjip.progress.v1')).xp; } catch { return null; } });
  if (!(xp > 0)) fail(route, `XP not recorded (got ${xp})`);
  // Keyboard: the first preset button must be reachable and show a focus style.
  await page.locator('[data-preset]').first().focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  if (outline === 'none') fail(route, 'focused control has no visible outline');
}

for (const route of ROUTES) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') fail(route, `console error: ${m.text()}`); });
  page.on('pageerror', (e) => fail(route, `page error: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) fail(route, `HTTP ${r.status()} ${r.url()}`); });
  try {
    await page.goto(ORIGIN + route, { waitUntil: 'networkidle' });
    await page.waitForSelector('html[data-ready="true"]', { timeout: 5000 });
    const h1 = await page.locator('main h1').first().textContent();
    if (!h1?.trim()) fail(route, 'no h1');
    if (/not found/i.test(h1)) fail(route, 'rendered the 404 page');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 0) fail(route, `horizontal overflow of ${overflow}px at 390px`);
    const unlabeled = await page.evaluate(() => [...document.querySelectorAll('button, input, select')]
      .filter((el) => !(el.labels?.length || el.getAttribute('aria-label') || el.textContent.trim())).length);
    if (unlabeled) fail(route, `${unlabeled} controls without a label`);
    const m = route.match(/^\/l\/(.+)$/);
    if (m) await checkLesson(page, route, m[1]);
    // Prerendered HTML must carry real content before JS runs.
    const raw = await (await fetch(ORIGIN + route)).text();
    if (!/<!--ssr-->\s*[\s\S]*<h1>/.test(raw)) fail(route, 'prerendered HTML has no h1');
  } catch (e) {
    fail(route, `exception: ${e.message.split('\n')[0]}`);
  }
  await page.close();
}

// Sitemap must list every public route.
const sitemap = await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8').catch(() => '');
for (const r of ROUTES.filter((r) => r !== '/progress')) {
  if (!sitemap.includes(`${r === '/' ? '/' : r}</loc>`)) fail(r, 'missing from sitemap.xml');
}

await browser.close();
server.close();
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
