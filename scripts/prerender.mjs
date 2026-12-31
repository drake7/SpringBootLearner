// Generates a static HTML page per route (for SEO and no-JS readers) plus sitemap.xml.
// Usage: SITE_URL=https://your-domain node scripts/prerender.mjs
// Output: index.html (refreshed in place), c/<id>.html, l/<id>.html, progress.html, sitemap.xml, robots.txt.
// Vercel's cleanUrls serves /l/<id> from l/<id>.html.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { CHAPTERS, SITE, allLessons, findLesson } from '../assets/lessons.js';
import { GROUPS, INTRO, PREP, CHECKED, NO_PROCESS, RTR_NOTE } from '../assets/canada-data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_URL = (process.env.SITE_URL || 'https://javaspringinterviewprep.vercel.app').replace(/\/$/, '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const template = (await readFile(path.join(ROOT, 'index.html'), 'utf8')).replace(/\n?<link rel="canonical"[^>]*>/g, '');
if (!template.includes('<!--ssr-->') || !template.includes('<!--/ssr-->')) throw new Error('index.html is missing <!--ssr--> markers');

function page({ title, description, urlPath, body }) {
  const fullTitle = title ? `${esc(title)} · ${SITE.name}` : 'Interview prep: Java, AI, DSA and FDE';
  return template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${fullTitle}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">\n<link rel="canonical" href="${SITE_URL}${urlPath}">`)
    .replace(/<!--ssr-->[\s\S]*?<!--\/ssr-->/, `<!--ssr-->\n${body}\n<!--/ssr-->`);
}

const hubBody = `<h1>Interview prep</h1>
<p>Four courses in one place.</p>
<ul><li><a href="/java">Java and Spring</a></li><li><a href="/c/ai">AI engineering with Claude</a></li><li><a href="/dsa">DSA Daily</a></li><li><a href="/dsa#/approach">How to approach a problem</a></li><li><a href="/fde">FDE Notes</a></li></ul>`;

const homeBody = () => `<h1>Interview-grade Java and Spring, learned by breaking things</h1>
<p>${esc(SITE.tagline)}</p>
<p><a href="/canada">${esc(INTRO.title)}</a></p>
<h2>Chapters</h2>
<ol>${CHAPTERS.map((c) => `<li><a href="/c/${c.id}">${c.n}. ${esc(c.title)}</a>: ${esc(c.blurb)}</li>`).join('')}</ol>`;

const chapterBody = (c) => `<p><a href="/java">All chapters</a></p>
<h1>${c.n}. ${esc(c.title)}</h1>
<p>${esc(c.blurb)}</p>
<ol>${c.lessons.map((l) => `<li>${l.ready ? `<a href="/l/${l.id}">${esc(l.title)}</a>` : `${esc(l.title)} (coming soon)`}</li>`).join('')}</ol>`;

const lessonBody = (meta, L) => `<p><a href="/c/${meta.chapter.id}">${meta.chapter.n}. ${esc(meta.chapter.title)}</a></p>
<h1>${esc(meta.title)}</h1>
<h2>Say it first</h2>
<blockquote>${esc(L.sayIt)}</blockquote>
<h2>${esc(L.codeTitle || 'Code')}</h2>
${L.code.map((c) => `<h3>${esc(c.label)}</h3>` + (c.bad
    ? `<pre><code>${esc(c.bad.code)}</code></pre><pre><code>${esc(c.good.code)}</code></pre>`
    : `<pre><code>${esc(c.code)}</code></pre>`)).join('\n')}
<h2>Things candidates get wrong</h2>
<ol>${L.misconceptions.map((m) => `<li><p><strong>Myth:</strong> ${esc(m.wrong)}</p><p><strong>Correction:</strong> ${esc(m.right)}</p></li>`).join('')}</ol>
<h2>Follow-up questions</h2>
${L.followUps.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n')}
${related(L.related)}<p>The interactive demo and scored review load with JavaScript.</p>`;

const link = (href, title) => `<a href="${esc(href)}">${esc(title)}</a>`;
const lessonLinks = (ids) => ids.map(findLesson).filter((l) => l?.ready).map((l) => link(`/l/${l.id}`, l.title)).join(', ');
function related(list = []) {
  const items = list.map((r) => (typeof r === 'string' ? (findLesson(r)?.ready ? link(`/l/${r}`, findLesson(r).title) : null) : link(r.href, r.title))).filter(Boolean);
  return items.length ? `<h2>Related lessons</h2>\n<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>\n` : '';
}

const canadaBody = () => `<p><a href="/java">All chapters</a></p>
<h1>${esc(INTRO.title)}</h1>
<p>${esc(INTRO.lead)}</p>
<p>Checked ${CHECKED}.</p>
<h2>How we chose</h2>
${INTRO.how.map((p) => `<p>${esc(p)}</p>`).join('')}
<h2>Good to know</h2>
<ul>${INTRO.facts.map(([t, d, u, src]) => `<li><strong>${esc(t)}:</strong> ${esc(d)} ${link(u, src)}</li>`).join('')}</ul>
<h2>What to study, in order</h2>
<ol>${INTRO.order.map(([t, d, ids]) => `<li><strong>${esc(t)}.</strong> ${esc(d)} ${lessonLinks(ids)}</li>`).join('')}</ol>
${GROUPS.map((g) => `<h2>${esc(g.title)}</h2>
<p>${esc(g.blurb)}</p>
${g.list.map((c) => `<h3>${esc(c.name)}</h3>
<p>${esc(c.where)}</p>
<ul>${[c.post && `Job post: ${esc(c.post)}`, c.titleOnly && `Listing seen, details not read: ${esc(c.titleOnly)}`, c.rtr && esc(RTR_NOTE), c.stated && `The company says: ${esc(c.stated)}`, c.reported && `Candidates say: ${esc(c.reported)}`, !c.stated && !c.reported && esc(NO_PROCESS), `Prepare: ${c.prep.map((k) => esc(PREP[k][0])).join(', ')}`].filter(Boolean).map((x) => `<li>${x}</li>`).join('')}</ul>
<p>${[...(c.links || []), ...(c.rlinks || [])].map(([t, u]) => link(u, t)).join(' · ')}</p>`).join('\n')}`).join('\n')}`;

const routes = [];
async function emit(rel, urlPath, html) {
  const file = path.join(ROOT, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html);
  routes.push(urlPath);
}

await rm(path.join(ROOT, 'c'), { recursive: true, force: true });
await rm(path.join(ROOT, 'l'), { recursive: true, force: true });

await emit('index.html', '/', page({ title: null, description: 'Java and Spring, coding interview and forward deployed engineering courses in one place.', urlPath: '/', body: hubBody }));
await emit('java.html', '/java', page({ title: 'Java and Spring', description: 'Interactive Java 25 and Spring Boot 4 interview prep: live demos, the traps interviewers set, and scored scenario reviews.', urlPath: '/java', body: homeBody() }));
await emit('canada.html', '/canada', page({ title: INTRO.title, description: INTRO.lead, urlPath: '/canada', body: canadaBody() }));
for (const c of CHAPTERS) {
  await emit(`c/${c.id}.html`, `/c/${c.id}`, page({ title: `${c.n}. ${c.title}`, description: `${c.title}: ${c.blurb}`, urlPath: `/c/${c.id}`, body: chapterBody(c) }));
}
for (const meta of allLessons().filter((l) => l.ready)) {
  const mod = await import(pathToFileURL(path.join(ROOT, 'assets/topics', `${meta.id}.js`)).href);
  await emit(`l/${meta.id}.html`, `/l/${meta.id}`, page({ title: meta.title, description: mod.lesson.description, urlPath: `/l/${meta.id}`, body: lessonBody(meta, mod.lesson) }));
}
await emit('progress.html', '/progress', page({ title: 'Your progress', description: 'Your XP, streak and badges.', urlPath: '/progress', body: '<h1>Your progress</h1><p>Progress is stored in your browser and loads with JavaScript.</p>' }));
await emit('backup.html', '/backup', page({ title: 'Back up or move your progress', description: 'Export or import your progress.', urlPath: '/backup', body: '<h1>Back up or move your progress</h1><p>This page needs JavaScript.</p>' }));
routes.splice(routes.indexOf('/progress'), 2); // personal pages: not in the sitemap
routes.push('/dsa', '/fde/'); // built by scripts/build-site.mjs

const today = new Date().toISOString().slice(0, 10);
await writeFile(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map((r) => `  <url><loc>${SITE_URL}${r === '/' ? '/' : r}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
await writeFile(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
console.log(`prerendered ${routes.length + 1} pages, sitemap has ${routes.length} urls`);
