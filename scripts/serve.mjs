// Local preview server with Vercel-like routing (no dependencies).
// Usage: node scripts/build-site.mjs, then node scripts/serve.mjs   then open http://localhost:8080
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', process.env.SITE_ROOT || 'dist');
const PORT = Number(process.env.PORT) || 8080;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.xml': 'application/xml', '.txt': 'text/plain', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const isFile = async (p) => { try { return (await stat(p)).isFile() ? p : null; } catch { return null; } };

http.createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const base = path.join(ROOT, path.normalize(url));
  if (!base.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  // exact file → cleanUrls (.html) → SPA fallback to index.html
  let file = (url === '/' ? path.join(ROOT, 'index.html') : null) || (await isFile(base)) || (await isFile(base + '.html')) || (await isFile(path.join(base, 'index.html')));
  if (!file) {
    if (/^\/(assets|dsa|fde)(\/|$)/.test(url)) { res.writeHead(404).end('not found'); return; }
    file = path.join(ROOT, 'index.html');
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(await readFile(file));
}).listen(PORT, () => console.log(`Serving on http://localhost:${PORT}  (Ctrl+C to stop)`));
