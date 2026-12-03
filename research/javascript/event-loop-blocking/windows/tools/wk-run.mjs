#!/usr/bin/env node
// wk-run.mjs (WINDOWS COPY, tracker T-168 WebKit part, 2026-12-03): download-browser/wk-run.mjs for Windows 11 x64. It runs one
// download case (env DLB_CASE) in HEADLESS WebKit (Playwright build 2311) through an installed playwright-core 1.61.1 package,
// as the macOS run did for the browser-saved download (variants download-attr, download-attr-blocked) and HTTPS (--https) cases.
// Changes from the macOS file, all marked "Windows:":
//   - playwright-core: the package folder comes from the environment variable PLAYWRIGHT_CORE (the folder that holds its
//     index.mjs), not from a path in the user's home; Playwright finds WebKit through PLAYWRIGHT_BROWSERS_PATH as usual;
//   - paths: fileURLToPath / pathToFileURL; LAB_ROOT is the lab folder, two levels up from windows/tools/; routes.mjs and the
//     certificate (certs/, made by tools/make-cert.sh) are read from the lab folder;
//   - after the browser closes, every process whose executable lies in <PLAYWRIGHT_BROWSERS_PATH>\webkit-2311 is ended, and the
//     [wk-run] line reports "webkit processes swept=N left=M".
// Playwright itself starts WebKit on Windows with --inspector-pipe --disable-accelerated-compositing --headless
// --no-startup-window (playwright-core 1.61.1, WebKit defaultArgs). stdout: the page's JSON line and the requests line.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LAB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');   // Windows: windows/tools/ -> the lab folder
const PW_DIR = process.env.PLAYWRIGHT_CORE;                                                 // Windows: the playwright-core package folder
if (!PW_DIR || !fs.existsSync(path.join(PW_DIR, 'index.mjs'))) { console.error('[wk-run] set PLAYWRIGHT_CORE to the playwright-core package folder'); process.exit(2); }
const WK_DIR = path.join(process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.LOCALAPPDATA || os.homedir(), 'ms-playwright'), 'webkit-2311');
const opt = { https: false, wait: 60000 };
for (const a of process.argv.slice(2)) {
  if (a.startsWith('--wait=')) opt.wait = Number(a.slice(7));
  else if (a === '--https') opt.https = true;
}
const routes = await import(pathToFileURL(path.join(LAB_ROOT, 'download-browser', 'routes.mjs')).href);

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
  ? https.createServer({ cert: fs.readFileSync(path.join(LAB_ROOT, 'certs', 'cert.pem')), key: fs.readFileSync(path.join(LAB_ROOT, 'certs', 'key.pem')) }, handler)
  : http.createServer(handler);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `${opt.https ? 'https' : 'http'}://127.0.0.1:${port}`;

globalThis.__dlbDone = new Map();
const { webkit } = await import(pathToFileURL(path.join(PW_DIR, 'index.mjs')).href);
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
// Windows: end anything still running from the WebKit folder, and count what is left
const sel = `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith('${WK_DIR.replace(/'/g, "''")}\\', [StringComparison]::OrdinalIgnoreCase) }`;
const sweep = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `${sel} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.Name }`], { encoding: 'utf8', windowsHide: true });
await new Promise((res) => setTimeout(res, 500));
const after = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `@(${sel}).Count`], { encoding: 'utf8', windowsHide: true });
const swept = (sweep.stdout || '').trim().split(/\s+/).filter(Boolean);
const wkNote = `webkit processes swept=${swept.length}${swept.length ? ' (' + swept.join(',') + ')' : ''} left=${(after.stdout || '').trim()}`;
if (!r) { console.error('[wk-run] no result within ' + opt.wait + ' ms; ' + wkNote); process.exit(1); }
process.stdout.write(r.out + '\n');
const foreign = requests.filter((u) => !u.startsWith(base + '/'));
process.stdout.write(JSON.stringify({ requests: { count: requests.length, origin: base, allToLabOrigin: foreign.length === 0, foreign: foreign.slice(0, 5) } }) + '\n');
console.error(`[wk-run] webkit (playwright-core ${JSON.parse(fs.readFileSync(path.join(PW_DIR, 'package.json'), 'utf8')).version}, revision 2311) headless downloads=${downloads} base=${base} ${wkNote} ua=${r.ua}`);
process.exit(0);
