#!/usr/bin/env node
// wk-run.mjs (area download-browser): run one download case (env DLB_CASE) in HEADLESS WebKit through the playwright-core
// 1.61.1 package already on this Mac (pnpm store; its browsers.json expects WebKit revision 2311, the build in
// ~/Library/Caches/ms-playwright/webkit-2311; nothing is installed or downloaded). Added 2026-12-03 12:00 for one case:
//   browser-saved downloads (<a download>, page variants download-attr and download-attr-blocked): a context with
//   acceptDownloads; the runner answers the page's GET /dl/wait when download.path() resolves (the file is complete),
//   then deletes the file.
// --https (added 2026-12-03 13:30, tracker T-171, approved by V): the page and the bodies over HTTPS with the lab certificate.
//   The throwaway context uses ignoreHTTPSErrors: true (no keychain or trust setting is touched), so WebKit skips certificate
//   verification; the TLS handshake and decryption still run. Every request of the context is recorded, and the second stdout
//   line says whether all of them went to the lab server's own origin (https://127.0.0.1:<port>).
// stdout: the page's JSON line. It does not take the lab lock: run it through tools/quiet.sh or tools/timed.sh.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const LAB_ROOT = path.resolve(HERE, '..');
const PW = path.join(os.homedir(), 'Library/pnpm/store/v11/links/@/playwright-core/1.61.1/18c2a23d26543584ecd378a964afb75fb452e07c662808f689f8ccf7073b2238/node_modules/playwright-core/index.mjs');
const opt = { https: false, wait: 60000 };
for (const a of process.argv.slice(2)) {
  if (a.startsWith('--wait=')) opt.wait = Number(a.slice(7));
  else if (a === '--https') opt.https = true;
}
const CASE = JSON.parse(process.env.DLB_CASE || '{}');
const routes = await import(new URL('file://' + path.join(HERE, 'routes.mjs')).href);

const pageHtml = `<!doctype html><meta charset="utf-8"><title>dlb webkit page</title>
<script>
const __out = [];
for (const k of ['log', 'info', 'warn', 'error']) console[k] = (...a) => { __out.push(a.map((v) => typeof v === 'string' ? v : JSON.stringify(v)).join(' ')); };
globalThis.__finish = () => fetch('/result', { method: 'POST', body: JSON.stringify({ out: __out.join('\\n'), ua: navigator.userAgent }) });
addEventListener('error', (e) => { __out.push('UNCAUGHT ' + (e.error && e.error.stack || e.message)); __finish(); });
</script>
<script type="module">
try { const m = await import('/lab/download-browser/dlb-main.mjs'); await m.main(); } catch (e) { console.log('ERROR ' + (e && e.stack || e)); }
__finish();
</script>`;

let resolveResult; const result = new Promise((r) => { resolveResult = r; });
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const handler = async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (await routes.handle(req, res, url)) return;
  if (url.pathname.startsWith('/lab/')) {
    const f = path.resolve(LAB_ROOT, '.' + decodeURIComponent(url.pathname.slice(4)));
    if (!f.startsWith(LAB_ROOT + path.sep) || !fs.existsSync(f)) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store');
    return res.end(fs.readFileSync(f));
  }
  if (req.method === 'POST' && url.pathname === '/result') {
    let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => { res.end('ok'); resolveResult(JSON.parse(body)); });
    return;
  }
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(url.pathname === '/page' ? pageHtml : '<!doctype html><title>blank</title>');
};
const server = opt.https
  ? https.createServer({ cert: fs.readFileSync(path.join(LAB_ROOT, 'certs/cert.pem')), key: fs.readFileSync(path.join(LAB_ROOT, 'certs/key.pem')) }, handler)
  : http.createServer(handler);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `${opt.https ? 'https' : 'http'}://127.0.0.1:${port}`;

globalThis.__dlbDone = new Map();
const { webkit } = await import(PW);
const browser = await webkit.launch({ headless: true });
const ctx = await browser.newContext({ acceptDownloads: true, ignoreHTTPSErrors: opt.https });
const requests = [];
ctx.on('request', (q) => requests.push(q.url()));
const page = await ctx.newPage();
let downloads = 0;
page.on('download', async (d) => {
  downloads++; const t0 = performance.now();
  const p = await d.path();                 // resolves when the download has completed
  const t = performance.now() - t0; let bytes = 0; try { bytes = fs.statSync(p).size; } catch { /* gone */ }
  globalThis.__dlbDone.set('*', { state: 'completed', receivedBytes: bytes, browserMs: Math.round(t * 10) / 10, progressEvents: 1, timeline: [[0, 0], [Math.round(t), bytes]] });
  await d.delete();
});
const timer = setTimeout(() => resolveResult(null), opt.wait);
await page.goto(`${base}/page`);
const r = await result; clearTimeout(timer);
await ctx.close(); await browser.close(); server.close();
if (!r) { console.error('[wk-run] no result within ' + opt.wait + ' ms'); process.exit(1); }
process.stdout.write(r.out + '\n');
const foreign = requests.filter((u) => !u.startsWith(base + '/'));
process.stdout.write(JSON.stringify({ requests: { count: requests.length, origin: base, allToLabOrigin: foreign.length === 0, foreign: foreign.slice(0, 5) } }) + '\n');
console.error(`[wk-run] webkit (playwright-core 1.61.1, revision 2311) headless downloads=${downloads} base=${base} ua=${r.ua}`);
process.exit(0);
