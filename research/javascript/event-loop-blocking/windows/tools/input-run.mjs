#!/usr/bin/env node
// WINDOWS COPY (tracker T-168, 2026-12-03) of browser/input-run.mjs. Changes, each marked 'Windows:': the BIN paths; HERE and
// LAB_ROOT from fileURLToPath (this file sits in windows/tools/); the profile folder is %TEMP%\r1203-t106-input-*; Firefox gets
// -wait-for-browser so that its launcher process stays the parent of the browser process; the browser is stopped with
// taskkill /T /F plus a sweep for processes whose command line names the profile folder, and the folder is removed with retries.
// Added 2026-12-03 (tracker T-168, the rest), marked 'Windows windowed:' and 'Windows trace:':
//   - --visible: the browser is spawned without windowsHide (Node.js would start it with SW_HIDE, which Windows applies to a GUI
//     program's first window); the page's document.visibilityState and document.hasFocus() are read before the first input and
//     after the last, printed as a {"kind":"window"} line, and a --visible run whose page was not visible at both reads ends with
//     exit code 4 (INVALID, as tools/browser-run.mjs; windows/tools/quiet.ps1 repeats such a run up to 3 attempts);
//   - --trace-dir=<dir>: where --trace writes its trace file (default windows/tools/big/, as before).
// input-run.mjs (W3 browser area): sends TRUSTED input to a headless page and reads what Event Timing, first-input and LoAF report.
// tools/browser-run.mjs opens the DevTools protocol only in windowed modes, so this separate runner starts the browser itself:
//   chrome | edge : --headless=new --remote-debugging-port=<p>; clicks with Input.dispatchMouseEvent, keys with Input.dispatchKeyEvent
//                   (Chrome DevTools Protocol, CDP); optional --trace (Tracing.start around one 120 ms click, saved to browser/big/)
//                   and --profile (Profiler domain, 100 µs sampling, around one 120 ms click: top self-time functions).
//   firefox       : --headless --remote-debugging-port=<p> (WebDriver BiDi); clicks and keys with input.performActions.
// The page (input-page.mjs) blocks inside its click / keydown handler for 0, 20, 50, 100 and 250 ms (--sizes, --reps each),
// then two script-dispatched clicks (isTrusted false) with a 100 ms block, then reports. Output: one JSON line per item.
//   node browser/input-run.mjs --browser=chrome|edge|firefox [--sizes=0,20,50,100,250] [--reps=2] [--trace] [--profile]
//        [--browser-flags="..."] [--visible] [--script=<file.js> [--coi] [--ff-default-prefs]]
//   --script runs one module script (console.log captured, __finish() as in tools/browser-run.mjs) and no input; with
//   --ff-default-prefs Firefox keeps its default privacy.reduceTimerPrecision (the shared runner turns it off), to read
//   performance.now() resolution as a default Firefox gives it.   (--visible: a normal window instead of headless; only from pass.sh # WINDOWED)
// Pages talk only to this runner's 127.0.0.1 server; every run uses a throwaway profile folder.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = {
  chrome: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',             // Windows: install paths
  edge: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  firefox: 'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
};
const opt = { browser: 'chrome', sizes: [0, 20, 50, 100, 250], reps: 2, trace: false, profile: false, browserFlags: '' };
for (const a of process.argv.slice(2)) {
  if (a.startsWith('--browser=')) opt.browser = a.slice(10);
  else if (a.startsWith('--sizes=')) opt.sizes = a.slice(8).split(',').map(Number);
  else if (a.startsWith('--reps=')) opt.reps = Number(a.slice(7));
  else if (a === '--trace') opt.trace = true;
  else if (a === '--profile') opt.profile = true;
  else if (a === '--visible') opt.visible = true;              // windowed: no --headless (run only under the lab lock: tools/quiet.sh)
  else if (a.startsWith('--script=')) opt.script = a.slice(9);     // run this module script in the page instead of the input sequence
  else if (a === '--coi') opt.coi = true;                           // cross-origin isolation headers on every response
  else if (a === '--ff-default-prefs') opt.ffDefault = true;        // Firefox: keep the default timer-precision prefs
  else if (a.startsWith('--trace-dir=')) opt.traceDir = a.slice(12);  // Windows trace: where --trace writes its file
  else if (a.startsWith('--browser-flags=')) opt.browserFlags = a.slice(16);
}
if (!BIN[opt.browser]) { console.error('usage: see the header of input-run.mjs'); process.exit(2); }
const emit = (o) => console.log(JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HERE = path.dirname(fileURLToPath(import.meta.url)); const LAB_ROOT = path.resolve(HERE, '..', '..');   // Windows: windows/tools/

// --- the page server (127.0.0.1 only) ---
const PAGE = `<!doctype html><meta charset="utf-8"><title>input lab</title>
<style>body{margin:0;font:14px sans-serif} #b{position:absolute;left:20px;top:20px;width:200px;height:80px} #i{position:absolute;left:20px;top:140px;width:200px;height:30px}</style>
<button id="b">click me</button><input id="i">
<script type="module" src="/lab/browser/input-page.mjs"></script>`;
const SCRIPT_PAGE = opt.script ? `<!doctype html><meta charset="utf-8"><title>script lab</title>
<script>globalThis.__out = []; const __fmt = (v) => typeof v === 'string' ? v : JSON.stringify(v);
for (const k of ['log', 'info', 'warn', 'error']) console[k] = (...a) => { __out.push(a.map(__fmt).join(' ')); };
globalThis.__finish = () => { globalThis.__done = true; };
addEventListener('error', (e) => { __out.push('UNCAUGHT ' + (e.error && e.error.stack || e.message)); __finish(); });
addEventListener('unhandledrejection', (e) => { __out.push('UNHANDLED REJECTION ' + (e.reason && e.reason.stack || e.reason)); __finish(); });</script>
<script type="module">${fs.readFileSync(opt.script, 'utf8').replace(/<\/script/gi, '<\\/script')}
;if (!globalThis.__manualFinish) globalThis.__finish();</script>` : null;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (opt.coi) { res.setHeader('cross-origin-opener-policy', 'same-origin'); res.setHeader('cross-origin-embedder-policy', 'require-corp'); res.setHeader('cross-origin-resource-policy', 'same-origin'); }
  if (url.pathname.startsWith('/lab/')) {
    const f = path.resolve(LAB_ROOT, '.' + decodeURIComponent(url.pathname.slice(4)));
    if (!f.startsWith(LAB_ROOT + path.sep) || !fs.existsSync(f)) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', 'text/javascript'); res.setHeader('cache-control', 'no-store'); return res.end(fs.readFileSync(f));
  }
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(url.pathname === '/page' ? (SCRIPT_PAGE || PAGE) : '<!doctype html><title>blank</title>');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r1203-t106-input-'));   // Windows: removed by pass.ps1 cleanup if left
const port = 9100 + Math.floor(Math.random() * 300);
const extra = opt.browserFlags.split(/\s+/).filter(Boolean);
let child; let drv;

// A minimal JSON-over-WebSocket client (Node.js has a global WebSocket).
async function wsClient(url) {
  const ws = new WebSocket(url);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('websocket error ' + url)); });
  let id = 0; const pending = new Map(); const listeners = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id !== undefined && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else for (const l of listeners) l(m);
  };
  return {
    send(method, params = {}, extraFields = {}) { return new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params, ...extraFields })); }); },
    on(f) { listeners.push(f); }, close() { ws.close(); },
  };
}

if (opt.browser === 'firefox') {
  const prof = path.join(dir, 'ffprofile'); fs.mkdirSync(prof);
  const prefs = { 'browser.shell.checkDefaultBrowser': false, 'browser.aboutwelcome.enabled': false, 'datareporting.policy.dataSubmissionEnabled': false,
    'datareporting.healthreport.uploadEnabled': false, 'toolkit.telemetry.enabled': false, 'app.update.auto': false, 'app.update.enabled': false,
    'browser.startup.page': 0, 'app.normandy.enabled': false, 'network.captive-portal-service.enabled': false, 'network.connectivity-service.enabled': false,
    'browser.safebrowsing.malware.enabled': false, 'browser.safebrowsing.phishing.enabled': false, 'extensions.update.enabled': false,
    ...(opt.ffDefault ? {} : { 'privacy.reduceTimerPrecision': false, 'privacy.resistFingerprinting': false }) };
  fs.writeFileSync(path.join(prof, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
  child = spawn(BIN.firefox, ['--no-remote', '-wait-for-browser', '--profile', prof, ...(opt.visible ? [] : ['--headless']), `--remote-debugging-port=${port}`, '--width=800', '--height=600', ...extra, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: !opt.visible });   // Windows windowed: shown when --visible
  const wsUrl = await new Promise((r, j) => {
    let buf = ''; const t = setTimeout(() => j(new Error('no BiDi endpoint')), 30000);
    child.stderr.on('data', (d) => { buf += d; const m = /WebDriver BiDi listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(t); r(m[1]); } });
  });
  const c = await wsClient(wsUrl.replace(/\/$/, '') + '/session');
  const ns = await c.send('session.new', { capabilities: { alwaysMatch: {} } });
  if (ns.error) throw new Error('session.new: ' + JSON.stringify(ns));
  const tree = await c.send('browsingContext.getTree', {});
  const context = tree.result.contexts[0].context;
  await c.send('browsingContext.navigate', { context, url: `${base}/page`, wait: 'complete' });
  drv = {
    name: 'WebDriver BiDi input.performActions', browserVersion: ns.result.capabilities.browserVersion,
    async evalJs(expr) { const r = await c.send('script.evaluate', { expression: expr, target: { context }, awaitPromise: true }); if (r.error || r.result.type === 'exception') throw new Error(JSON.stringify(r)); return r.result.result.value; },
    async click(x, y) { const r = await c.send('input.performActions', { context, actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }] }] }); if (r.error) throw new Error(JSON.stringify(r)); },
    async key(ch) { const r = await c.send('input.performActions', { context, actions: [{ type: 'key', id: 'kbd', actions: [{ type: 'keyDown', value: ch }, { type: 'keyUp', value: ch }] }] }); if (r.error) throw new Error(JSON.stringify(r)); },
    async close() { try { await c.send('session.end', {}); } catch { /* ignore */ } c.close(); },
  };
} else {
  const args = ['--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--disable-default-apps', '--no-pings', `--user-data-dir=${path.join(dir, 'profile')}`, '--window-size=800,600', ...(opt.visible ? [] : ['--headless=new']), `--remote-debugging-port=${port}`, ...extra, `${base}/page`];
  child = spawn(BIN[opt.browser], args, { stdio: 'ignore', windowsHide: !opt.visible });   // Windows windowed: shown when --visible
  let wsUrl = null; let version = null;
  for (let i = 0; i < 100 && !wsUrl; i++) { await sleep(200); try { const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); wsUrl = v.webSocketDebuggerUrl; version = v.Browser; } catch { /* not up yet */ } }
  if (!wsUrl) throw new Error('no DevTools endpoint');
  const c = await wsClient(wsUrl);
  let targetId = null;
  for (let i = 0; i < 50 && !targetId; i++) { const t = (await c.send('Target.getTargets')).result.targetInfos.find((x) => x.type === 'page' && x.url.startsWith(base)); if (t) targetId = t.targetId; else await sleep(200); }
  const sessionId = (await c.send('Target.attachToTarget', { targetId, flatten: true })).result.sessionId;
  const s = (method, params = {}) => c.send(method, params, { sessionId });
  drv = {
    name: 'CDP Input.dispatchMouseEvent / dispatchKeyEvent', browserVersion: version, c, s,
    async evalJs(expr) { const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.error || r.result.exceptionDetails) throw new Error(JSON.stringify(r)); return r.result.result.value; },
    async click(x, y) {
      await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await s('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    },
    async key(ch) {
      const code = 'Key' + ch.toUpperCase(); const vk = ch.toUpperCase().charCodeAt(0);
      await s('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code, text: ch, windowsVirtualKeyCode: vk });
      await s('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code, windowsVirtualKeyCode: vk });
    },
    async close() { c.close(); },
  };
}

try {
  if (opt.script) {
    let ok = false;
    for (let i = 0; i < 300 && !ok; i++) { try { ok = await drv.evalJs('globalThis.__done === true'); } catch { /* not ready */ } if (!ok) await sleep(200); }
    const out = JSON.parse(await drv.evalJs('JSON.stringify(globalThis.__out || [])'));
    process.stdout.write(out.join('\n') + '\n');
    console.error(`[input-run] script mode: ${opt.script} browser=${opt.browser} ${drv.browserVersion} coi=${!!opt.coi} ffDefaultPrefs=${!!opt.ffDefault} finished=${ok}`);
    if (!ok) process.exitCode = 1;
    throw 'done';
  }
  for (let i = 0; i < 100; i++) { try { if (await drv.evalJs('globalThis.__ready === true')) break; } catch { /* page not ready */ } await sleep(100); }
  await sleep(500);
  const ua = await drv.evalJs('navigator.userAgent');
  const winState = async () => JSON.parse(await drv.evalJs('JSON.stringify({ visibility: document.visibilityState, focus: document.hasFocus() })'));   // Windows windowed
  const winStart = await winState();
  emit({ kind: 'input-run', browser: opt.browser, mode: opt.visible ? 'visible' : 'headless', browserVersion: drv.browserVersion, ua, input: drv.name, sizes: opt.sizes, reps: opt.reps });
  // Trusted clicks with a block in the click handler.
  for (let rep = 1; rep <= opt.reps; rep++) for (const ms of opt.sizes) { await drv.evalJs(`__lab.set(${ms}, 'click-${ms}-r${rep}')`); await drv.click(120, 60); await sleep(400); }
  // Trusted key presses with a block in the keydown handler.
  await drv.evalJs('__lab.focusInput()');
  for (const ms of [50, 150]) { await drv.evalJs(`__lab.set(${ms}, 'key-${ms}')`); await drv.key('a'); await sleep(400); }
  // Script-dispatched clicks (isTrusted false), 100 ms block each.
  await drv.evalJs(`__lab.untrustedClick(100, 'script-click-100')`); await sleep(400);

  if (opt.trace && drv.c) {
    // Record a DevTools trace around one trusted 120 ms click and find the long task and the function in it.
    const events = []; let done;
    const complete = new Promise((r) => { done = r; });
    drv.c.on((m) => { if (m.method === 'Tracing.dataCollected') events.push(...m.params.value); if (m.method === 'Tracing.tracingComplete') done(); });
    const cats = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'toplevel', 'v8.execute', 'blink.user_timing', 'latencyInfo', 'disabled-by-default-v8.cpu_profiler'];
    const st = await drv.c.send('Tracing.start', { traceConfig: { includedCategories: cats, recordMode: 'recordAsMuchAsPossible' }, transferMode: 'ReportEvents' });
    await sleep(300);
    await drv.evalJs(`__lab.set(120, 'traced-click-120')`); await drv.click(120, 60); await sleep(500);
    await drv.c.send('Tracing.end'); await complete;
    const traceDir = opt.traceDir ? path.resolve(opt.traceDir) : path.join(HERE, 'big');   // Windows trace: --trace-dir
    fs.mkdirSync(traceDir, { recursive: true });
    const traceFile = path.join(traceDir, `trace-${opt.browser}-${Date.now()}.json`);
    fs.writeFileSync(traceFile, JSON.stringify({ traceEvents: events }));
    const mainTids = new Set(events.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain').map((e) => `${e.pid}:${e.tid}`));
    const onMain = events.filter((e) => mainTids.has(`${e.pid}:${e.tid}`) && e.ph === 'X' && e.dur >= 50000);
    emit({ kind: 'trace', startError: st.error?.message || null, events: events.length, file: path.relative(LAB_ROOT, traceFile), rendererMainThreads: mainTids.size,
      longEventsOnRendererMain: onMain.map((e) => ({ name: e.name, cat: e.cat, durMs: Math.round(e.dur / 10) / 100,
        data: e.args?.data ? { type: e.args.data.type, functionName: e.args.data.functionName, url: e.args.data.url?.replace(base, ''), lineNumber: e.args.data.lineNumber } : undefined })) });
  }
  if (opt.profile && drv.s) {
    // CPU profile (Profiler domain, 100 µs sampling) around one trusted 120 ms click: self time per function.
    await drv.s('Profiler.enable'); await drv.s('Profiler.setSamplingInterval', { interval: 100 }); await drv.s('Profiler.start');
    await drv.evalJs(`__lab.set(120, 'profiled-click-120')`); await drv.click(120, 60); await sleep(300);
    const prof = (await drv.s('Profiler.stop')).result.profile;
    const self = new Map(); const byId = new Map(prof.nodes.map((n) => [n.id, n]));
    prof.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.replace(base, '')}:${n.callFrame.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + (prof.timeDeltas[i] || 0)); });
    const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, us]) => ({ fn: k, selfMs: Math.round(us / 10) / 100 }));
    emit({ kind: 'cpu-profile', samples: prof.samples.length, spanMs: Math.round((prof.endTime - prof.startTime) / 10) / 100, top });
  }
  await sleep(800);
  const res = JSON.parse(await drv.evalJs('__lab.finish()'));
  emit({ kind: 'handled', handled: res.handled });
  emit({ kind: 'seen', seen: res.seen });
  emit({ kind: 'event-entries', count: res.entries.length, entries: res.entries });
  emit({ kind: 'event-entries-default-threshold', ...res.defaultThreshold });
  emit({ kind: 'first-input', firstInput: res.firstInput });
  emit({ kind: 'interactions', interactionCount: res.interactionCount, interactionsSeen: res.interactionsSeen, inpEstimate: res.inpEstimate });
  emit({ kind: 'loaf', count: res.loaf.length, loaf: res.loaf });
  // Windows windowed: the window state before the first input and after the last; a --visible run needs "visible" at both
  const winEnd = await winState();
  emit({ kind: 'window', mode: opt.visible ? 'visible' : 'headless', start: winStart, end: winEnd });
  if (opt.visible && (winStart.visibility !== 'visible' || winEnd.visibility !== 'visible')) {
    console.error('[input-run] INVALID: the page was not visible at the start and the end of the input sequence'); process.exitCode = 4;
  }
} catch (e) {
  if (e !== 'done') { console.error('[input-run] ERROR ' + (e.stack || e)); process.exitCode = 1; }
} finally {
  try { await drv?.close(); } catch { /* ignore */ }
  // Windows: kill the process tree, then any process whose command line names the profile folder; remove it with retries
  try { spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true }); } catch { /* already gone */ }
  const ps = `Get-CimInstance Win32_Process -Filter "Name='${path.basename(BIN[opt.browser])}'" | Where-Object { $_.CommandLine -like '*${path.basename(dir)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }`;
  const left = (spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true }).stdout || '').trim().split(/\s+/).filter(Boolean);
  await sleep(900); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } catch { /* reported below */ }
  console.error(`[input-run] cleanup: stragglers killed=${left.length} profile removed=${!fs.existsSync(dir)}`);
}
