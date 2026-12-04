#!/usr/bin/env node
// trace-run.mjs (area download-browser): run one download case (env DLB_CASE, as case.sh sets it) in HEADLESS Chrome or Edge
// while recording a Chromium trace over the DevTools protocol (Tracing.start / Tracing.end), then summarize what ran on which
// thread of which process during the page's download window (performance.mark 'dlb:start' to 'dlb:tail').
//
//   DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' \
//     node download-browser/trace-run.mjs --browser=chrome|edge [--browser-flags="--x --y"] [--save=<file.json>]
//
// stdout: line 1 = the page's JSON line (dlb-main.mjs; its timings are slowed by tracing: use case.sh runs for timings),
//         line 2 = {"trace": …}: per thread busy time of top-level tasks inside the window, the renderer main thread's longest
//         tasks with the heaviest events nested in them, and its garbage-collection events.
// Why a separate runner: tools/browser-run.mjs opens the DevTools protocol only in windowed modes and cannot record traces.
// It does not take the lab lock itself: run it through tools/timed.sh or tools/quiet.sh. Throwaway profile, 127.0.0.1 only.
// Added 2026-12-03 (11:30) for two cases that were "not measured" in Phase 2; without these flags the runner behaves as before:
//   --no-trace           no Tracing.start: a plain timing run (stdout: the page's JSON line only).
//   --https              serve the page and the bodies over HTTPS with the lab's throwaway certificate (certs/cert.pem, key.pem)
//                        and trust only that certificate: --ignore-certificate-errors-spki-list=<base64 SHA-256 of its
//                        SubjectPublicKeyInfo>, computed here from cert.pem (never a blanket --ignore-certificate-errors).
//   --download-dir=DIR   allow browser-handled downloads into DIR (Browser.setDownloadBehavior, eventsEnabled) for the page
//                        variants download-attr and download-attr-blocked: the runner records Browser.downloadProgress and answers
//                        the page's GET /dl/wait?id= when the download is completed; DIR is emptied after the run.
//
// WINDOWS COPY (tracker T-168, the rest; 2026-12-03) of download-browser/trace-run.mjs for Windows 11 x64. Changes, all marked
// "Windows:":
//   - BIN: the Windows installs of Chrome and Edge;
//   - paths: HERE and LAB_ROOT from fileURLToPath (this file sits in windows/tools/, so LAB_ROOT is two levels up); routes.mjs
//     is imported from the lab's download-browser/ folder with pathToFileURL; certs/ is read from the lab folder;
//   - the browser is spawned with windowsHide (headless only); the throwaway profile folder is %TEMP%\r1203-t168b-trace-*;
//   - shutdown: child.kill('SIGTERM') ends only chrome.exe's first process on Windows, so the whole process tree is ended
//     (taskkill /T /F), then every process whose command line names this run's profile folder, then the profile folder and the
//     download folder's files are deleted with retries; the [trace-run] line reports "stragglers killed=N profile removed=…".
//   - --save=<file>: as before (the raw trace events as {"traceEvents": […]}); the Windows pass writes it to the lab scratch
//     folder outside the repository and packs it later.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));   // Windows: file URL -> Windows path
const LAB_ROOT = path.resolve(HERE, '..', '..');                // Windows: windows/tools/ -> the lab folder
const BIN = {   // Windows: install paths
  chrome: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  edge: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
};
const opt = { browser: 'chrome', browserFlags: '', save: null, wait: 60000, trace: true, https: false, downloadDir: null };
for (const a of process.argv.slice(2)) {
  if (a.startsWith('--browser=')) opt.browser = a.slice(10);
  else if (a.startsWith('--browser-flags=')) opt.browserFlags = a.slice(16);
  else if (a.startsWith('--save=')) opt.save = a.slice(7);
  else if (a.startsWith('--wait=')) opt.wait = Number(a.slice(7));
  else if (a === '--no-trace') opt.trace = false;
  else if (a === '--https') opt.https = true;
  else if (a.startsWith('--download-dir=')) opt.downloadDir = path.resolve(a.slice(15));
}
if (!BIN[opt.browser]) { console.error('usage: see the header of trace-run.mjs'); process.exit(2); }
const routes = await import(pathToFileURL(path.join(LAB_ROOT, 'download-browser', 'routes.mjs')).href);   // Windows

const pageHtml = `<!doctype html><meta charset="utf-8"><title>dlb trace page</title>
<script>
const __out = [];
for (const k of ['log', 'info', 'warn', 'error']) console[k] = (...a) => { __out.push(a.map((v) => typeof v === 'string' ? v : JSON.stringify(v)).join(' ')); };
globalThis.__finish = () => fetch('/result', { method: 'POST', body: JSON.stringify({ out: __out.join('\\n') }) });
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
let spkiFlag = [];
let server;
if (opt.https) {
  const certPem = fs.readFileSync(path.join(LAB_ROOT, 'certs', 'cert.pem')); const keyPem = fs.readFileSync(path.join(LAB_ROOT, 'certs', 'key.pem'));
  server = https.createServer({ cert: certPem, key: keyPem }, handler);
  const spki = new crypto.X509Certificate(certPem).publicKey.export({ type: 'spki', format: 'der' });
  spkiFlag = ['--ignore-certificate-errors-spki-list=' + crypto.createHash('sha256').update(spki).digest('base64')];
} else server = http.createServer(handler);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `${opt.https ? 'https' : 'http'}://127.0.0.1:${server.address().port}`;
// browser-handled downloads: the page long-polls GET /dl/wait?id=<id> (routes.mjs); the runner fills globalThis.__dlbDone
globalThis.__dlbDone = new Map();
const downloads = new Map();   // guid -> { id, t0, samples: [[ms, receivedBytes]], ... }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r1203-t168b-trace-'));   // Windows: a prefix the pass's cleanup knows
const port = 9900 + Math.floor(Math.random() * 90);
const args = ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(dir, 'profile')}`, '--no-first-run',
  '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
  '--disable-default-apps', '--no-pings', '--enable-precise-memory-info', '--window-size=760,420',
  '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
  ...spkiFlag, ...opt.browserFlags.split(/\s+/).filter(Boolean), 'about:blank'];
const child = spawn(BIN[opt.browser], args, { stdio: 'ignore', windowsHide: true });   // Windows: windowsHide (headless)
// Windows: end the process tree, then any process whose command line names this run's profile folder (run once)
let stopped = null;
const cleanup = () => {
  if (stopped !== null) return stopped;
  try { spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true }); } catch { /* already gone */ }
  const ps = `Get-CimInstance Win32_Process -Filter "Name='${path.basename(BIN[opt.browser])}'" | Where-Object { $_.CommandLine -like '*${path.basename(dir)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true });
  stopped = (r.stdout || '').trim().split(/\s+/).filter(Boolean).length;
  return stopped;
};
process.on('exit', cleanup);

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  await new Promise((r) => setTimeout(r, 250));
  try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; } catch { /* not up yet */ }
}
if (!wsUrl) { console.error('no DevTools endpoint'); process.exit(1); }
const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let nextId = 1; const pending = new Map(); const events = []; let traceDone;
const traceComplete = new Promise((r) => { traceDone = r; });
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Tracing.dataCollected') { for (const e of m.params.value) events.push(e); }
  else if (m.method === 'Tracing.tracingComplete') traceDone();
  else if (m.method === 'Browser.downloadWillBegin') {
    let id = null; try { id = new URL(m.params.url).searchParams.get('id'); } catch { /* no id */ }
    downloads.set(m.params.guid, { id, t0: performance.now(), samples: [], file: m.params.suggestedFilename });
  } else if (m.method === 'Browser.downloadProgress') {
    const d = downloads.get(m.params.guid); if (!d) return;
    const t = performance.now() - d.t0;
    if (!d.samples.length || t - d.samples[d.samples.length - 1][0] >= 50 || m.params.state !== 'inProgress') d.samples.push([Math.round(t), m.params.receivedBytes]);
    if (m.params.state === 'completed' || m.params.state === 'canceled') {
      globalThis.__dlbDone.set(d.id, { state: m.params.state, receivedBytes: m.params.receivedBytes, totalBytes: m.params.totalBytes,
        browserMs: Math.round(t * 10) / 10, progressEvents: d.samples.length, timeline: d.samples.filter((x, i, a) => a.length <= 40 || i % Math.ceil(a.length / 40) === 0 || i === a.length - 1) });
    }
  }
};
const cdp = (method, params = {}) => new Promise((r) => { const id = nextId++; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });

if (opt.downloadDir) {
  fs.mkdirSync(opt.downloadDir, { recursive: true });
  const dr = await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: opt.downloadDir, eventsEnabled: true });
  if (dr.error) { console.error('Browser.setDownloadBehavior failed: ' + JSON.stringify(dr.error)); process.exit(1); }
}
const categories = ['toplevel', 'blink.user_timing', 'devtools.timeline', 'v8', 'disabled-by-default-v8.gc', 'loading', 'blink', 'mojom', 'netlog', 'net', '__metadata'];
if (opt.trace) {
  const st = await cdp('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordContinuously', includedCategories: categories } });
  if (st.error) { console.error('Tracing.start failed: ' + JSON.stringify(st.error)); process.exit(1); }
}
await cdp('Target.createTarget', { url: `${base}/page` });
const timer = setTimeout(() => resolveResult(null), opt.wait);
const r = await result; clearTimeout(timer);
await new Promise((res) => setTimeout(res, 200));
if (opt.trace) {
  await cdp('Tracing.end');
  await Promise.race([traceComplete, new Promise((res) => setTimeout(res, 20000))]);
}
const killed = cleanup(); server.close();   // Windows: tree kill and sweep (see the header)
await new Promise((res) => setTimeout(res, 900));
if (opt.downloadDir) {   // empty the download folder (after the browser has let go of the file); Windows: with retries
  for (const f of fs.readdirSync(opt.downloadDir)) { try { fs.rmSync(path.join(opt.downloadDir, f), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } catch { /* reported below */ } }
}
let removed = false;
try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); removed = !fs.existsSync(dir); } catch { /* reported below */ }
const dlLeft = opt.downloadDir ? fs.readdirSync(opt.downloadDir).length : 0;
if (!r) { console.error(`[trace-run] no result; stragglers killed=${killed} profile removed=${removed}`); process.exit(1); }
process.stdout.write(r.out + '\n');
console.error(`[trace-run] browser=${opt.browser} https=${opt.https} trace=${opt.trace} downloads=${downloads.size} base=${base} stragglers killed=${killed} profile removed=${removed}` + (opt.downloadDir ? ` download files left=${dlLeft}` : ''));
if (!opt.trace) process.exit(0);
if (opt.save) { fs.mkdirSync(path.dirname(path.resolve(opt.save)), { recursive: true }); fs.writeFileSync(opt.save, JSON.stringify({ traceEvents: events })); }

// ---------- analysis ----------
const pname = new Map(); const tname = new Map();
for (const e of events) {
  if (e.ph !== 'M') continue;
  if (e.name === 'process_name') pname.set(e.pid, e.args?.name);
  if (e.name === 'process_labels' && !pname.get(e.pid)) pname.set(e.pid, e.args?.labels);
  if (e.name === 'thread_name') tname.set(e.pid + ':' + e.tid, e.args?.name);
}
const mark = (n) => events.find((e) => e.name === n && (e.cat || '').includes('blink.user_timing'));
const mS = mark('dlb:start'); const mE = mark('dlb:end'); const mT = mark('dlb:tail');
if (!mS || !mT) { console.log(JSON.stringify({ trace: { error: 'marks not found', events: events.length } })); process.exit(0); }
const W0 = mS.ts; const W1 = mT.ts; const WE = mE ? mE.ts : W1;
const mainKey = mS.pid + ':' + mS.tid;
const label = (k) => { const [pid] = k.split(':'); return `${pname.get(Number(pid)) || 'pid ' + pid} / ${tname.get(k) || 'tid ' + k.split(':')[1]}`; };

// complete events (X) and B/E pairs → intervals per thread
const byThread = new Map();
const open = new Map();
for (const e of events) {
  if (e.ph === 'X' && typeof e.dur === 'number') {
    const k = e.pid + ':' + e.tid; if (!byThread.has(k)) byThread.set(k, []);
    byThread.get(k).push({ name: e.name, cat: e.cat, ts: e.ts, end: e.ts + e.dur, args: e.args });
  } else if (e.ph === 'B' || e.ph === 'E') {
    const k = e.pid + ':' + e.tid; if (!open.has(k)) open.set(k, []);
    if (e.ph === 'B') open.get(k).push(e);
    else { const b = open.get(k).pop(); if (b) { if (!byThread.has(k)) byThread.set(k, []); byThread.get(k).push({ name: b.name, cat: b.cat, ts: b.ts, end: e.ts, args: b.args }); } }
  }
}
const clip = (iv, a = W0, b = W1) => Math.max(0, Math.min(iv.end, b) - Math.max(iv.ts, a));
const isTop = (iv) => iv.cat && iv.cat.split(',').includes('toplevel') && /RunTask|RunNormalPriorityTask|ThreadPool_RunTask|MessageLoop|ThreadControllerImpl/.test(iv.name);
const r1 = (x) => Math.round(x * 10) / 10;
const ms = (us) => r1(us / 1000);

// busy time per thread: union of top-level task intervals inside the window [a, b] (default: start mark to tail mark)
function busy(ivs, a = W0, b = W1) {
  const tops = ivs.filter(isTop).filter((iv) => clip(iv, a, b) > 0).sort((x, y) => x.ts - y.ts);
  let total = 0; let curS = -1; let curE = -1; let n = 0; let max = 0; let over16 = 0; let over50 = 0;
  for (const iv of tops) {
    const d = iv.end - iv.ts; if (d > max) max = d; if (d >= 16000) over16++; if (d >= 50000) over50++; n++;
    const s = Math.max(iv.ts, a); const e = Math.min(iv.end, b);
    if (s > curE) { if (curE > curS) total += curE - curS; curS = s; curE = e; } else if (e > curE) curE = e;
  }
  if (curE > curS) total += curE - curS;
  return { tasks: n, busyMs: ms(total), maxTaskMs: ms(max), tasksOver16ms: over16, tasksOver50ms: over50, tops };
}
const threads = [];
for (const [k, ivs] of byThread) {
  const b = busy(ivs); const d = busy(ivs, W0, WE);
  if (b.busyMs >= 1) threads.push({ thread: label(k), main: k === mainKey, tasks: b.tasks, busyMs: b.busyMs, busyDownloadMs: d.busyMs, maxTaskMs: b.maxTaskMs, over16: b.tasksOver16ms, over50: b.tasksOver50ms });
}
threads.sort((a, b) => b.busyMs - a.busyMs);

// renderer main thread: longest tasks and the heaviest events nested in them; GC events; event totals by name
const mainIvs = byThread.get(mainKey) || [];
const mb = busy(mainIvs); const mbd = busy(mainIvs, W0, WE);
const longest = [...mb.tops].sort((a, b) => (b.end - b.ts) - (a.end - a.ts)).slice(0, 5).map((t) => {
  const inner = new Map();
  for (const iv of mainIvs) if (iv !== t && iv.ts >= t.ts && iv.end <= t.end && !isTop(iv)) inner.set(iv.name, (inner.get(iv.name) || 0) + (iv.end - iv.ts));
  const src = t.args?.src_func || t.args?.src_file || t.args?.task?.posted_from?.function_name || undefined;
  return { atMs: ms(t.ts - W0), durMs: ms(t.end - t.ts), postedFrom: src, inner: [...inner].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, d]) => `${n} ${ms(d)}`) };
});
const gcNames = /^(MinorGC|MajorGC|V8\.GC_SCAVENGER$|V8\.GC_MARK_COMPACTOR$|V8\.GC_MC_BACKGROUND|V8\.GCScavenger|V8\.GCFinalizeMC|V8\.GCIncrementalMarking|V8\.GCCompactor|BlinkGC\.AtomicPauseMarkTransitiveClosure|CppGC\.AtomicMark|V8\.GC_HEAP_EXTERNAL_PROLOGUE|V8\.GC_SCAVENGER_SCAVENGE$)$/;
const gc = new Map();
for (const iv of mainIvs) {
  if (!/GC|Scaveng|Sweep|Marking|MarkCompact/.test(iv.name) || clip(iv) <= 0) continue;
  const g = gc.get(iv.name) || { n: 0, totalMs: 0, maxMs: 0 }; g.n++; g.totalMs += (iv.end - iv.ts) / 1000; g.maxMs = Math.max(g.maxMs, (iv.end - iv.ts) / 1000); gc.set(iv.name, g);
}
const gcTop = [...gc].sort((a, b) => b[1].totalMs - a[1].totalMs).slice(0, 10).map(([n, g]) => ({ name: n, n: g.n, totalMs: r1(g.totalMs), maxMs: r1(g.maxMs), key: gcNames.test(n) }));
const byName = new Map();
for (const iv of mainIvs) { const c = clip(iv, W0, WE); if (c <= 0 || isTop(iv)) continue; const x = byName.get(iv.name) || { n: 0, us: 0 }; x.n++; x.us += c; byName.set(iv.name, x); }
const mainNames = [...byName].sort((a, b) => b[1].us - a[1].us).slice(0, 15).map(([n, x]) => `${n} ×${x.n} ${ms(x.us)} ms`);

console.log(JSON.stringify({ trace: {
  browser: opt.browser, events: events.length, windowMs: ms(W1 - W0), downloadMs: ms(WE - W0),
  rendererMain: { thread: label(mainKey), tasks: mb.tasks, busyMs: mb.busyMs, maxTaskMs: mb.maxTaskMs, tasksOver16ms: mb.tasksOver16ms, tasksOver50ms: mb.tasksOver50ms,
    download: { tasks: mbd.tasks, busyMs: mbd.busyMs, busyPct: Math.round(100 * mbd.busyMs / ms(WE - W0)) } },
  threads: threads.slice(0, 14), longestMainTasks: longest, mainGc: gcTop, mainEventTotalsInDownload: mainNames,
} }));
process.exit(0);
