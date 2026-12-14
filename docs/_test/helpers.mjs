import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

// Playwright ortamda global kurulu (NODE_PATH); ESM import NODE_PATH'i görmediği için require ile alınır.
export const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath } from 'node:url';

export const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

// docs/ klasörünü sunan küçük statik sunucu; bilinmeyen yol → 404.html (Nginx error_page gibi).
export function startServer() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(DOCS, p);
    if (file.startsWith(DOCS) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      return res.end(fs.readFileSync(file));
    }
    res.writeHead(404, { 'Content-Type': TYPES['.html'] });
    res.end(fs.existsSync(path.join(DOCS, '404.html')) ? fs.readFileSync(path.join(DOCS, '404.html')) : 'yok');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () =>
    resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

// app.js'i tarayıcısız çalıştırıp globalThis.SiteRelease'i döndürür.
export function loadSiteRelease() {
  const ctx = { document: { readyState: 'loading', addEventListener() {} } };
  ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(DOCS, 'assets/app.js'), 'utf8'), ctx);
  return ctx.SiteRelease;
}
