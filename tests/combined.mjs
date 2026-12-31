// Checks the built site (dist/) in a real browser: moving between courses, saved progress,
// backups, and page width on phone and desktop. Run `npm run build` first.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = 8099, URL0 = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: ROOT, env: { ...process.env, PORT } });
await new Promise((r) => srv.stdout.once('data', r));
const problems = [], ok = (c, m) => { if (!c) problems.push(m); };
const browser = await chromium.launch();
try {
  for (const [label, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]]) {
    const ctx = await browser.newContext({ viewport, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => problems.push(`${label} ${page.url()}: ${e.message}`));
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`${label}: HTTP ${r.status()} ${r.url()}`); });
    const fits = async (n) => { const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(w <= 0, `${label} ${n}: ${w}px too wide`); if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${label}-${n}.png`) }); };
    // Java
    await page.goto(URL0); await page.waitForSelector('.hub'); await fits('home');
    await page.click('.hub a[href="/java"]'); await page.waitForSelector('main[data-route="/java"]'); await fits('java');
    // DSA: guest profile, plan, problem page with its editor, then back home
    await page.goto(URL0); await page.click('.hub a[href="/dsa"]');
    await page.waitForSelector('header.top nav');
    // Approach chapter: short address, finder, worked example, drill
    await page.goto(`${URL0}/approach`); await page.waitForURL('**/dsa#/approach'); await page.waitForSelector('.seven'); await fits('approach');
    for (const t of ['A list or a string', 'A run of neighbours', 'No, and removing']) await page.click(`.finder .opts button:has-text("${t}")`);
    ok((await page.textContent('.finder h3')) === 'Sliding window', `${label}: the pattern finder ended in the wrong place`);
    await page.locator('.finder .mini .v-ctl').evaluate((e) => e.closest('.mini').scrollIntoView({ block: 'center' }));
    await page.waitForFunction(() => /Step [2-9]/.test(document.querySelector('.finder .v-pos').textContent), null, { timeout: 15000 }); // it plays by itself
    await page.click('.finder a:text-is("Open the lesson")'); await page.waitForURL('**/dsa#/lesson/3');
    await page.goto(`${URL0}/finder`); await page.waitForURL('**/dsa#/approach/finder'); await page.waitForSelector('.seven');
    await page.waitForFunction(() => Math.abs(document.getElementById('part-finder').getBoundingClientRect().top) < 200);
    await page.click('.worked summary:has-text("balanced")'); await page.click('.worked[open] button:text-is("Show every step")');
    ok(await page.locator('.worked[open] pre.code').count() === 1 && await page.locator('.worked[open] ol li').count() === 7, `${label}: the worked example did not open fully`); await fits('approach-example');
    for (let i = 0; i < 12; i++) { await page.locator('#part-drill .opts button').first().click(); await page.click('#part-drill button.primary'); }
    ok(/of 12 right/.test(await page.textContent('#part-drill h3')), `${label}: the drill did not finish`);
    for (const u of ['/l/col-hashmap', '/fde/chapters/08-graphql/n-plus-one/']) {
      await page.goto(URL0 + u); await page.locator('.scene').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.waitForFunction(() => /Step [2-9]/.test(document.querySelector('.sc-ctl span').textContent), null, { timeout: 15000 }); await fits('scene');
    }
    await page.goto(`${URL0}/dsa`); await page.waitForSelector('header.top nav'); await fits('dsa');
    await page.click('header.top nav a[href="#/plan"]'); await page.waitForURL('**/dsa#/plan'); await fits('dsa-plan');
    const id = await page.evaluate(async () => (await (await fetch('/dsa/site.json')).json()).problems[0].id);
    await page.goto(`${URL0}/dsa#/p/${id}`); await page.waitForSelector('.CodeMirror', { state: 'attached' }); await fits('dsa-problem');
    await page.click('.site .home-link'); await page.waitForSelector('.hub');
    ok((await page.textContent('.hub')).includes('0 of 84 days done'), `${label}: DSA progress missing on the home page`);
    // FDE: mark a topic, follow a link with a trailing slash, search, then back home
    await page.click('.hub a[href="/fde"]'); await fits('fde');
    await page.click('.map ol a'); await page.waitForSelector('[data-track] button'); await fits('fde-chapter');
    await page.click('[data-track] button[data-value="done"]');
    await page.click('a:text-is("All courses")'); await page.waitForSelector('.hub');
    ok((await page.textContent('.hub')).includes('1 topic known'), `${label}: FDE progress missing on the home page`);
    // Backup: copy, move to a fresh browser, import
    await page.click('a[href="/backup"]'); await fits('backup');
    await page.click('text=Copy backup'); const text = await page.evaluate(() => navigator.clipboard.readText());
    const other = await (await browser.newContext({ viewport })).newPage();
    await other.goto(`${URL0}/backup`); await other.fill('#bk-text', text); await other.click('text=Check backup'); await other.click('text=Import this progress');
    await other.waitForSelector('.hub'); const hub = await other.textContent('.hub');
    ok(hub.includes('1 topic known') && hub.includes('0 of 84 days done'), `${label}: import did not carry over`);
    await other.goto(`${URL0}/dsa`); await other.waitForSelector('header.top nav');
    await ctx.close();
  }
} catch (e) { problems.push(e.message.split('\n').slice(0, 6).join(' | ')); }
await browser.close(); srv.kill();
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log('combined site: ok');
