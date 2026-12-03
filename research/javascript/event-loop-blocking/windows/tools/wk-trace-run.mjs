#!/usr/bin/env node
// wk-trace-run.mjs (tracker T-168, the rest; 2026-12-03, Windows only): runs one page in Playwright's WebKit (build 2311) through
// playwright-core 1.61.1 and records WebKit's own Web Inspector instruments while the page works, to explain the WebKit
// results of windows/RESULTS.md §9.5 (gzip stall, text(), blob(), MessageChannel, rAF at 60 Hz, HTTPS at about 100 MB/s).
// These are profiling runs: the instruments cost time on the page, so their timings are not the measurement.
//
//   set PLAYWRIGHT_CORE=<playwright-core package folder>  PLAYWRIGHT_BROWSERS_PATH=<folder that holds webkit-2311>
//   DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":"gzip"}' node windows/tools/wk-trace-run.mjs [--headed] [--https]
//   node windows/tools/wk-trace-run.mjs --script=browser/calib-mc.js [--headed]
//   options: --instruments=timeline,cpu,script (default: all three)  --save=<file.json> (the raw instrument data)  --wait=<ms>
//
// Page: with DLB_CASE (no --script) the download page of download-browser (dlb-main.mjs, served with download-browser/routes.mjs,
// as windows/tools/wk-run.mjs); with --script=<file> that module script, run as tools/browser-run.mjs runs it (console.log
// captured, __manualFinish / __finish()). In both, the page waits for a go signal, so that the instruments start on the same
// document before its script runs (a navigation can move the page to a new WebContent process and lose them).
// How the instruments are reached: Playwright has no public API for WebKit's inspector protocol (its CDPSession is for
// Chromium only). In the in-process mode of playwright-core, page._connection.toImpl(page) returns the server-side Page; its
// delegate (WKPage) holds _session, the WKSession of the page target, whose send() and events speak WebKit's inspector
// protocol (domains listed in webkit-2311\protocol.json). This is an internal of playwright-core 1.61.1, not a stable API:
// the runner checks each step and stops with exit code 2 when the internals differ.
// Instruments (protocol.json of build 2311):
//   cpu       CPUProfiler.startTracking: trackingUpdate events (about every 500 ms) with the WebContent process's CPU usage in
//             percent and per-thread usage of its non-main threads ("Does not include the main thread"); main ≈ usage - Σ threads.
//   timeline  Timeline.start (maxCallStackDepth 5): eventRecorded records (TimerFire, EventDispatch, FunctionCall,
//             FireAnimationFrame, RenderingFrame, Layout, Paint, …) with start and end times and nested children.
//   script    ScriptProfiler.startTracking({ includeSamples: true }): JavaScript evaluation events and sampled stacks.
// Headless as wk-run.mjs (Playwright adds --inspector-pipe, on Windows --disable-accelerated-compositing, --headless,
// --no-startup-window); --headed: a visible window driven by Playwright (still --disable-accelerated-compositing, so it is not
// the window of tools/browser-run.mjs --browser=webkit --mode=visible, which runs Playwright.exe without any flag).
// stdout: the page's lines, then {"inspector": …} (summary), then {"requests": …}. stderr: one [wk-trace-run] line.
// After the browser closes, every process whose executable lies in <PLAYWRIGHT_BROWSERS_PATH>\webkit-2311 is ended and counted.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LAB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PW_DIR = process.env.PLAYWRIGHT_CORE;
if (!PW_DIR || !fs.existsSync(path.join(PW_DIR, 'index.mjs'))) { console.error('[wk-trace-run] set PLAYWRIGHT_CORE to the playwright-core package folder'); process.exit(2); }
const WK_DIR = path.join(process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.LOCALAPPDATA || os.homedir(), 'ms-playwright'), 'webkit-2311');
const opt = { https: false, headed: false, wait: 90000, script: null, save: null, instruments: ['timeline', 'cpu', 'script'] };
for (const a of process.argv.slice(2)) {
  if (a.startsWith('--wait=')) opt.wait = Number(a.slice(7));
  else if (a === '--https') opt.https = true;
  else if (a === '--headed') opt.headed = true;
  else if (a.startsWith('--script=')) opt.script = a.slice(9);
  else if (a.startsWith('--save=')) opt.save = a.slice(7);
  else if (a.startsWith('--instruments=')) opt.instruments = a.slice(14).split(',').filter(Boolean);
}
const routes = await import(pathToFileURL(path.join(LAB_ROOT, 'download-browser', 'routes.mjs')).href);

// The page: a prelude that captures console.log and posts the result, then a module script that waits for __labGo().
const prelude = `
const __out = []; const __meta = {};
const __fmt = (v) => typeof v === 'string' ? v : (() => { try { return JSON.stringify(v) ?? String(v); } catch { return String(v); } })();
for (const k of ['log', 'info', 'warn', 'error']) console[k] = (...a) => { __out.push(a.map(__fmt).join(' ')); };
let __sent = false;
globalThis.__finish = () => {
  if (__sent) return; __sent = true;
  __meta.visEnd = document.visibilityState; __meta.focusEnd = document.hasFocus(); __meta.ua = navigator.userAgent;
  fetch('/result', { method: 'POST', body: JSON.stringify({ out: __out.join('\\n'), meta: __meta }) });
};
addEventListener('error', (e) => { __out.push('UNCAUGHT ' + (e.error && e.error.stack || e.message)); globalThis.__finish(); });
addEventListener('unhandledrejection', (e) => { __out.push('UNHANDLED REJECTION ' + (e.reason && e.reason.stack || e.reason)); globalThis.__finish(); });
globalThis.__labGoP = new Promise((r) => { globalThis.__labGo = () => { __meta.visStart = document.visibilityState; __meta.focusStart = document.hasFocus(); r(); }; });
`;
const body = opt.script
  ? `await globalThis.__labGoP;\n${fs.readFileSync(opt.script, 'utf8').replace(/<\/script/gi, '<\\/script')}\n;if (!globalThis.__manualFinish) globalThis.__finish();`
  : `await globalThis.__labGoP;\ntry { const m = await import('/lab/download-browser/dlb-main.mjs'); await m.main(); } catch (e) { console.log('ERROR ' + (e && e.stack || e)); }\n__finish();`;
const pageHtml = `<!doctype html><meta charset="utf-8"><title>wk trace page</title>\n<script>${prelude}</script>\n<script type="module">\n${body}\n</script>`;

let resolveResult; const result = new Promise((r) => { resolveResult = r; });
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const handler = async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (await routes.handle(req, res, url)) return;
  if (url.pathname.startsWith('/lab/')) {
    const f = path.resolve(LAB_ROOT, '.' + decodeURIComponent(url.pathname.slice(4)));
    if (!f.startsWith(LAB_ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store');
    return res.end(fs.readFileSync(f));
  }
  if (req.method === 'POST' && url.pathname === '/result') {
    let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { res.end('ok'); resolveResult(JSON.parse(b)); });
    return;
  }
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(url.pathname === '/page' ? pageHtml : '<!doctype html><title>blank</title>');
};
const server = opt.https
  ? https.createServer({ cert: fs.readFileSync(path.join(LAB_ROOT, 'certs', 'cert.pem')), key: fs.readFileSync(path.join(LAB_ROOT, 'certs', 'key.pem')) }, handler)
  : http.createServer(handler);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `${opt.https ? 'https' : 'http'}://127.0.0.1:${server.address().port}`;

globalThis.__dlbDone = new Map();
const pwVersion = JSON.parse(fs.readFileSync(path.join(PW_DIR, 'package.json'), 'utf8')).version;
const { webkit } = await import(pathToFileURL(path.join(PW_DIR, 'index.mjs')).href);
const browser = await webkit.launch({ headless: !opt.headed });
const ctx = await browser.newContext({ acceptDownloads: true, ignoreHTTPSErrors: opt.https });
const requests = [];
ctx.on('request', (q) => requests.push(q.url()));
const page = await ctx.newPage();
await page.goto(`${base}/page`);

// the page target's inspector session (playwright-core internals, see the header)
let session = null; let why = '';
try {
  const impl = page._connection?.toImpl?.(page);
  const wk = impl && (impl.delegate || impl._delegate);
  session = wk && wk._session;
  if (!session || typeof session.send !== 'function' || typeof session.on !== 'function') why = `internals differ: impl=${impl?.constructor?.name} delegate=${wk?.constructor?.name} session=${session?.constructor?.name}`;
} catch (e) { why = String(e); }
if (why) { console.error('[wk-trace-run] NOT RUN: ' + why); await browser.close(); server.close(); process.exit(2); }

const raw = { cpu: [], timeline: [], scriptEvents: [], scriptSamples: null, commands: {} };
session.on('CPUProfiler.trackingUpdate', (e) => raw.cpu.push(e.event));
session.on('Timeline.eventRecorded', (e) => raw.timeline.push(e.record));
session.on('ScriptProfiler.trackingUpdate', (e) => raw.scriptEvents.push(e.event));
let spDone; const spComplete = new Promise((r) => { spDone = r; });
session.on('ScriptProfiler.trackingComplete', (e) => { raw.scriptSamples = e.samples || null; spDone(); });
const cmd = async (m, p = {}) => { try { await session.send(m, p); raw.commands[m] = 'ok'; } catch (e) { raw.commands[m] = 'error: ' + String(e.message || e).slice(0, 200); } };
const want = (i) => opt.instruments.includes(i);
if (want('cpu')) await cmd('CPUProfiler.startTracking');
if (want('script')) await cmd('ScriptProfiler.startTracking', { includeSamples: true });
if (want('timeline')) await cmd('Timeline.start', { maxCallStackDepth: 5 });
const tGo = Date.now();
await page.evaluate(() => globalThis.__labGo());
const timer = setTimeout(() => resolveResult(null), opt.wait);
const r = await result; clearTimeout(timer);
const tDone = Date.now();
if (want('timeline')) await cmd('Timeline.stop');
if (want('script')) await cmd('ScriptProfiler.stopTracking');
if (want('cpu')) await cmd('CPUProfiler.stopTracking');
if (want('script')) await Promise.race([spComplete, new Promise((res) => setTimeout(res, 10000))]);
await ctx.close(); await browser.close(); server.close();

// end anything still running from the WebKit folder, and count what is left (as wk-run.mjs)
const sel = `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith('${WK_DIR.replace(/'/g, "''")}\\', [StringComparison]::OrdinalIgnoreCase) }`;
const sweep = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `${sel} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.Name }`], { encoding: 'utf8', windowsHide: true });
await new Promise((res) => setTimeout(res, 500));
const after = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `@(${sel}).Count`], { encoding: 'utf8', windowsHide: true });
const swept = (sweep.stdout || '').trim().split(/\s+/).filter(Boolean);
const wkNote = `webkit processes swept=${swept.length}${swept.length ? ' (' + swept.join(',') + ')' : ''} left=${(after.stdout || '').trim()}`;
if (!r) { console.error(`[wk-trace-run] no result within ${opt.wait} ms; ${wkNote}`); process.exit(1); }

// ---------- summary ----------
const r1 = (x) => Math.round(x * 10) / 10;
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const dur = (x) => (x.endTime && x.startTime ? (x.endTime - x.startTime) * 1000 : 0);
const summary = { instruments: opt.instruments, commands: raw.commands, wallMs: tDone - tGo };
if (want('cpu')) {
  const ups = raw.cpu.map((e) => { const other = (e.threads || []).reduce((s, t) => s + (t.usage || 0), 0); return { t: e.timestamp, usage: e.usage, other, main: Math.max(0, e.usage - other), threads: e.threads || [] }; });
  const byThread = new Map();
  for (const u of ups) for (const t of u.threads) { const k = `${t.type || ''}:${t.name}`; const x = byThread.get(k) || { name: t.name, type: t.type, n: 0, sum: 0, max: 0 }; x.n++; x.sum += t.usage; x.max = Math.max(x.max, t.usage); byThread.set(k, x); }
  summary.cpu = { updates: ups.length, intervalMs: ups.length > 1 ? r1(1000 * (ups[ups.length - 1].t - ups[0].t) / (ups.length - 1)) : null,
    usageMax: r1(Math.max(0, ...ups.map((u) => u.usage))), mainEstimateMax: r1(Math.max(0, ...ups.map((u) => u.main))),
    timeline: ups.map((u) => [r1(u.t), r1(u.usage), r1(u.main)]),   // [s, process %, main thread estimate %]
    threads: [...byThread.values()].sort((a, b) => b.sum - a.sum).slice(0, 12).map((x) => ({ name: x.name, type: x.type, meanPct: r1(x.sum / ups.length), maxPct: r1(x.max) })) };
}
if (want('timeline')) {
  const byType = new Map();
  for (const rec of raw.timeline) { const x = byType.get(rec.type) || { n: 0, totalMs: 0, maxMs: 0 }; const d = dur(rec); x.n++; x.totalMs += d; x.maxMs = Math.max(x.maxMs, d); byType.set(rec.type, x); }
  const childTypes = (rec, m = new Map()) => { for (const c of rec.children || []) { m.set(c.type, (m.get(c.type) || 0) + dur(c)); childTypes(c, m); } return m; };
  const starts = (type) => raw.timeline.filter((x) => x.type === type && x.startTime).map((x) => x.startTime).sort((a, b) => a - b);
  const gaps = (s) => s.slice(1).map((v, i) => (v - s[i]) * 1000);
  const fa = gaps(starts('FireAnimationFrame')); const rf = gaps(starts('RenderingFrame'));
  summary.timeline = { records: raw.timeline.length,
    byType: [...byType].sort((a, b) => b[1].totalMs - a[1].totalMs).map(([t, x]) => ({ type: t, n: x.n, totalMs: r1(x.totalMs), maxMs: r1(x.maxMs) })),
    longest: [...raw.timeline].sort((a, b) => dur(b) - dur(a)).slice(0, 8).map((rec) => ({ type: rec.type, ms: r1(dur(rec)), data: rec.data && Object.fromEntries(Object.entries(rec.data).filter(([, v]) => typeof v !== 'object').slice(0, 6)),
      children: [...childTypes(rec)].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, d]) => `${t} ${r1(d)}`) })),
    fireAnimationFrameGapMs: fa.length ? { n: fa.length, p50: r1(q(fa, 0.5)), p90: r1(q(fa, 0.9)) } : null,
    renderingFrameGapMs: rf.length ? { n: rf.length, p50: r1(q(rf, 0.5)), p90: r1(q(rf, 0.9)) } : null };
}
if (want('script')) {
  const traces = raw.scriptSamples?.stackTraces || [];
  const self = new Map();
  for (const st of traces) { const f = st.stackFrames?.[st.stackFrames.length - 1]; const k = f ? `${f.name || '(anonymous)'} ${String(f.url || '').replace(base, '')}:${f.line}` : '(no frame)'; self.set(k, (self.get(k) || 0) + 1); }
  summary.script = { evaluations: raw.scriptEvents.length, evaluationMs: r1(raw.scriptEvents.reduce((s, e) => s + dur(e), 0)), samples: traces.length,
    topSelf: [...self].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => ({ frame: k, samples: n })) };
}
if (opt.save) { fs.mkdirSync(path.dirname(path.resolve(opt.save)), { recursive: true }); fs.writeFileSync(opt.save, JSON.stringify({ base, case: process.env.DLB_CASE || null, script: opt.script, ...raw })); }
process.stdout.write(r.out + '\n');
process.stdout.write(JSON.stringify({ inspector: summary }) + '\n');
const foreign = requests.filter((u) => !u.startsWith(base + '/'));
process.stdout.write(JSON.stringify({ requests: { count: requests.length, origin: base, allToLabOrigin: foreign.length === 0, foreign: foreign.slice(0, 5) } }) + '\n');
const m = r.meta || {};
console.error(`[wk-trace-run] webkit (playwright-core ${pwVersion}, revision 2311) ${opt.headed ? 'headed' : 'headless'} https=${opt.https} visibility start=${m.visStart} end=${m.visEnd} focus start=${m.focusStart} end=${m.focusEnd} base=${base} ${wkNote} ua=${m.ua}`);
if (opt.headed && (m.visStart !== 'visible' || m.visEnd !== 'visible')) { console.error('[wk-trace-run] INVALID: the headed page was not visible at the start and the end'); process.exit(4); }
process.exit(0);
