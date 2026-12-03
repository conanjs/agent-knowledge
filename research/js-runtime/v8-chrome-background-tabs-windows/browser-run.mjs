// browser-run.mjs, Windows port (agent-knowledge tracker item T-53: Chrome background tabs on Windows).
//
// Runs one probe script in a page of the installed Chrome, in one window state, and prints the lines the script wrote
// with console.log. The macOS runner of knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md section 6.2 was not in
// the repository; this one is written from that section's method text. Its two macOS parts are replaced:
//   - the screen-lock check: win32.ps1 `state` (input desktop name, WTS session lock flag, LogonUI.exe, display power);
//   - window placement: CDP Browser.setWindowBounds / Target.activateTarget, plus win32.ps1 for HWND_TOPMOST and the
//     foreground window, because on Windows a window covered by any other window counts as occluded (hidden).
//
// Usage: node browser-run.mjs --mode=<mode> [options] <script.js>
//   modes: visible             Chrome started on the page that holds the script inline (the macOS front-tab mode)
//          focused             front tab, focused window; the script is inserted as a <script> element (no navigation)
//          unfocused           front tab of a visible window; a second small window beside it has the focus
//          hidden-tab          a second tab (about:blank) in front of the test tab
//          minimized           the test window minimized
//          occluded            a second Chrome window placed over the test window (both HWND_TOPMOST, cover on top)
//          visible-then-hidden focused front tab; --hide-after ms after the script started, about:blank opens in front
//          hidden-then-visible tab behind another tab; --show-after ms after the script started, the test tab is brought
//                              to the front again (Target.activateTarget; T-153, the macOS hidden-then-visible mode)
//          headless            --headless=new, Chrome started on the page that holds the script inline
//   options: --settle=3000      ms the wanted state must hold before the script is inserted
//            --hide-after=5000  visible-then-hidden only
//            --show-after=6000  hidden-then-visible only
//            --load=insert      insert (default): <script> element, same document; replace: location.replace() to the
//                               inline page (the macOS method, which adds the same-site navigation effect); href:
//                               location.href = the same address (the macOS navigation case (c), T-153)
//            --nav-to=same      with --load=replace or href, where the waiting page navigates (T-189, the macOS
//                               cross-origin and cross-site checks): same (default) /page on the same origin; origin
//                               http://127.0.0.1:<second port>/page (another origin, the same site); site
//                               http://localhost:<second port>/page (another site); the second server answers as the first
//            --flag=<chrome flag>  repeatable, e.g. --flag=--disable-renderer-backgrounding
//            --js-flags=<extra V8 flags>  appended to --allow-natives-syntax
//            --timeout=60000    ms to wait for the script's result
//            --max-wait=20000   ms the waiting page waits for the state before it gives up (the run is then INVALID)
//            --sample=0         ms between renderer priority samples while the script runs (0: only at ready and end)
//            --wait-quiet=<pct> wait up to 180 s for whole-machine CPU use below pct (Windows has no load average)
//            --gate=<pct>       T-189: before Chrome starts (and before --wait-quiet), read Get-Counter (win32.ps1
//                               cpucounter: '\Processor(_Total)\% Processor Time', two samples 1 s apart, their mean,
//                               and the chrome.exe share of the machine) and record it; with pct > 0 repeat until the
//                               mean is below pct; 0 records one reading and does not wait
//            --gate-chrome=<pct>  with --gate > 0: also wait until the chrome.exe processes use below pct of the machine
//            --gate-wait=600000 ms the gate waits; then the run is refused (NOT RUN, exit code 4)
//            --profile-root=<dir>  where the throwaway profiles go (default: profiles\ next to this script)
//            --label=<text>  --out=<file.jsonl>  --keep-profile
//   Renderer readings: priority class and EcoQoS of every renderer at launch, ready, every --sample ms, hidden+1s,
//   shown+1s and end; at ready, hidden+1s, shown+1s and end also the main thread (CrRendererMain) of each (T-189).
//   T53_FAKE_LOCKED=1 in the environment makes the screen check fail, to test the NOT RUN path.
// Exit codes: 0 valid run, 2 run marked INVALID, 3 NOT RUN (screen locked or display off), 4 NOT RUN (the --gate CPU
// use stayed at or above its threshold for --gate-wait ms), 1 error.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import readline from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PWSH = process.env.PWSH || 'pwsh';
const MODES = ['visible', 'focused', 'unfocused', 'hidden-tab', 'minimized', 'occluded', 'visible-then-hidden', 'hidden-then-visible', 'headless'];
const TEST = { left: 20, top: 20, width: 900, height: 640 };      // DIPs; the screen is 1536 x 864 DIPs at 125 %
const SIDE = { left: 940, top: 20, width: 520, height: 380 };
const COVER = { left: 0, top: 0, width: 1100, height: 790 };

// ---------- arguments ----------
const opt = { mode: '', settle: 3000, hideAfter: 5000, showAfter: 6000, load: 'insert', flags: [], jsFlags: '', timeout: 60000, maxWait: 20000,
  sample: 0, label: '', out: '', keepProfile: false, waitQuiet: 0, script: '', navTo: 'same', gate: -1, gateChrome: 0, gateWait: 600000, profileRoot: '' };
for (const a of process.argv.slice(2)) {
  const m = /^--([a-z-]+)(?:=(.*))?$/s.exec(a);
  if (!m) { opt.script = a; continue; }
  const [, k, v = ''] = m;
  if (k === 'mode') opt.mode = v; else if (k === 'settle') opt.settle = Number(v); else if (k === 'hide-after') opt.hideAfter = Number(v);
  else if (k === 'load') opt.load = v; else if (k === 'flag') opt.flags.push(v); else if (k === 'js-flags') opt.jsFlags = v;
  else if (k === 'timeout') opt.timeout = Number(v); else if (k === 'max-wait') opt.maxWait = Number(v);
  else if (k === 'sample') opt.sample = Number(v); else if (k === 'label') opt.label = v; else if (k === 'out') opt.out = v;
  else if (k === 'wait-quiet') opt.waitQuiet = Number(v); else if (k === 'show-after') opt.showAfter = Number(v);
  else if (k === 'keep-profile') opt.keepProfile = true; else if (k === 'nav-to') opt.navTo = v; else if (k === 'gate') opt.gate = Number(v);
  else if (k === 'gate-chrome') opt.gateChrome = Number(v); else if (k === 'gate-wait') opt.gateWait = Number(v); else if (k === 'profile-root') opt.profileRoot = v;
  else { console.error('unknown option --' + k); process.exit(1); }
}
if (!MODES.includes(opt.mode) || !opt.script) { console.error('usage: node browser-run.mjs --mode=<' + MODES.join('|') + '> [options] <script.js>'); process.exit(1); }
if (!['insert', 'replace', 'href'].includes(opt.load)) { console.error('--load must be insert, replace or href'); process.exit(1); }
if (!['same', 'origin', 'site'].includes(opt.navTo) || (opt.navTo !== 'same' && opt.load === 'insert')) { console.error('--nav-to must be same, origin or site, and needs --load=replace or href'); process.exit(1); }

const runId = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
const scriptText = fs.readFileSync(opt.script, 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[run]', ...a);
const windowed = opt.mode !== 'headless';

// ---------- win32.ps1 helper (persistent; holds the keep-awake state while it runs) ----------
class Helper {
  constructor() {
    this.p = spawn(PWSH, ['-NoProfile', '-NonInteractive', '-File', path.join(HERE, 'win32.ps1'), 'serve'], { stdio: ['pipe', 'pipe', 'inherit'] });
    this.pending = new Map(); this.id = 0;
    this.ready = new Promise((res, rej) => {
      this.p.on('error', rej);
      readline.createInterface({ input: this.p.stdout }).on('line', (l) => {
        let m; try { m = JSON.parse(l); } catch { return; }
        if (m.ready) return res();
        const cb = this.pending.get(m.id); if (!cb) return;
        this.pending.delete(m.id); m.ok ? cb.res(m.result) : cb.rej(new Error(m.error));
      });
    });
  }
  call(cmd, args = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.p.stdin.write(JSON.stringify({ id, cmd, ...args }) + '\n'); });
  }
  close() { try { this.p.stdin.end(); } catch {} }
}

// ---------- Chrome DevTools protocol over the browser endpoint ----------
class CDP {
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('websocket: ' + (e.message || e.type))); });
    return new CDP(ws);
  }
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = {};
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.method && this.handlers[m.method]) this.handlers[m.method](m.params);
      if (m.id && this.pending.has(m.id)) { const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
    };
  }
  on(method, fn) { this.handlers[method] = fn; }
  send(method, params = {}, sessionId) {
    const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
  close() { try { this.ws.close(); } catch {} }
}

// ---------- pages ----------
const esc = (s) => s.replace(/<\/script/gi, '<\\/script');
const PRELUDE = `
const __o = [];
const __post = (p, o) => { try { fetch(p, { method: 'POST', body: JSON.stringify(o), keepalive: true }); } catch (e) {} };
const __state = () => ({ vis: document.visibilityState, focus: document.hasFocus(), t: Math.round(performance.now()) });
console.log = (...a) => { __o.push(a.join(' ')); };
globalThis.__finish = () => { if (globalThis.__finished) return; globalThis.__finished = true; __post('/done', { lines: __o, end: __state() }); };
`;
const head = (title, bg) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="background:${bg};font:16px sans-serif"><h1>${title}</h1>`;
const pageInline = () => head(`T53 test ${runId}`, '#fff') +
  `<script>${PRELUDE}__post('/event', Object.assign({ ev: 'start', how: 'inline' }, __state()));</script>\n<script>${esc(scriptText)}</script>\n` +
  `<script>if (!globalThis.__manualFinish) __finish();</script></body></html>`;
const pageWait = () => head(`T53 test ${runId}`, '#fff') +
  `<script type="text/plain" id="probe">${esc(scriptText)}</script>\n<script>${PRELUDE}
(() => {
  const p = new URLSearchParams(location.search); const settle = Number(p.get('settle')); const max = Number(p.get('max'));
  const want = p.get('want'); const load = p.get('load'); const to = p.get('to') || ''; const t0 = Date.now(); let since = null;
  const reached = () => want === 'hidden' ? document.visibilityState === 'hidden'
    : document.visibilityState === 'visible' && document.hasFocus() === (want === 'focused');
  const go = (ok) => {
    const st = Object.assign({ ev: 'start', how: load, reached: ok, waitedMs: Date.now() - t0 }, __state());
    if (load === 'replace' || load === 'href') { st.ev = 'navigate'; st.to = to || 'same'; __post('/event', st); if (load === 'href') location.href = to + '/page'; else location.replace(to + '/page'); return; }
    __post('/event', st);
    const s = document.createElement('script'); s.textContent = document.getElementById('probe').textContent; document.body.appendChild(s);
    if (!globalThis.__manualFinish) __finish();
  };
  (function check() {
    if (reached()) { if (since === null) { since = Date.now(); __post('/event', Object.assign({ ev: 'ready' }, __state())); } } else since = null;
    if (since !== null && Date.now() - since >= settle) return go(true);
    if (Date.now() - t0 > max) return go(false);
    setTimeout(check, 200);
  })();
})();
</script></body></html>`;

// ---------- server ----------
const events = []; let done = null; const listeners = new Set();
const emit = () => { for (const f of listeners) f(); };
const waitFor = (pred, ms) => new Promise((res) => {
  if (pred()) return res(true);
  const f = () => { if (pred()) { listeners.delete(f); clearTimeout(t); res(true); } };
  const t = setTimeout(() => { listeners.delete(f); res(false); }, ms); listeners.add(f);
});
// one handler for both servers: --nav-to=origin or site navigates to the second one, whose pages post their events to it
const handler = (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'POST') {
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => {
      let o = {}; try { o = JSON.parse(body); } catch {}
      if (u.pathname === '/done') done = { ...o, at: Date.now() }; else events.push({ ...o, path: u.pathname, at: Date.now() });
      res.writeHead(204, { 'access-control-allow-origin': '*' }); res.end(); emit();
    });
    return;
  }
  const html = (s) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(s); };
  if (u.pathname === '/page') return html(pageInline());
  if (u.pathname === '/wait') return html(pageWait());
  if (u.pathname === '/cover') return html(head(`T53 cover ${runId}`, '#fde') + '</body></html>');
  if (u.pathname === '/side') return html(head(`T53 side ${runId}`, '#def') + '</body></html>');
  res.writeHead(404); res.end();
};
const server = http.createServer(handler);
const server2 = http.createServer(handler);

// ---------- helpers ----------
function cpuBusy(ms) {
  const snap = () => os.cpus().reduce((a, c) => { const t = c.times; a.idle += t.idle; a.total += t.user + t.nice + t.sys + t.idle + t.irq; return a; }, { idle: 0, total: 0 });
  const a = snap();
  return sleep(ms).then(() => { const b = snap(); return Math.round(1000 * (1 - (b.idle - a.idle) / (b.total - a.total))) / 10; });
}
async function waitFile(f, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { const s = fs.readFileSync(f, 'utf8').split(/\r?\n/); if (s[1]) return s; } catch {} await sleep(50); }
  throw new Error('no ' + f);
}

async function main() {
  const helper = new Helper(); await helper.ready;
  const record = { run: runId, label: opt.label, mode: opt.mode, script: path.basename(opt.script), settle: opt.settle, load: opt.load,
    hideAfter: opt.mode === 'visible-then-hidden' ? opt.hideAfter : undefined,
    showAfter: opt.mode === 'hidden-then-visible' ? opt.showAfter : undefined, flags: opt.flags, jsFlags: opt.jsFlags,
    navTo: opt.load === 'insert' ? undefined : opt.navTo, startedAt: new Date().toISOString(), samples: [], windows: {} };
  record.machine = { os: `${os.type()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0].model, threads: os.cpus().length, memGB: Math.round(os.totalmem() / 2 ** 30 * 10) / 10, node: process.version };
  record.screenBefore = await helper.call('state');
  if (process.env.T53_FAKE_LOCKED) record.screenBefore = { ...record.screenBefore, ok: false, fake: true };   // tests the refusal path
  if (windowed && !record.screenBefore.ok) {
    log(`NOT RUN mode=${opt.mode}: screen locked or display off`, JSON.stringify(record.screenBefore));
    if (opt.out) fs.appendFileSync(opt.out, JSON.stringify({ ...record, verdict: 'NOT RUN' }) + '\n');
    helper.close(); process.exit(3);
  }
  // --gate=<pct> (T-189): Get-Counter's whole-machine CPU use (mean of two 1 s samples) and the chrome.exe share, read
  // until below the thresholds or for --gate-wait ms; every reading is kept as [total, chrome]
  if (opt.gate >= 0) {
    const t0 = Date.now(); const pass = (c) => !c.error && (opt.gate <= 0 || c.total < opt.gate) && (opt.gateChrome <= 0 || c.chrome < opt.gateChrome);
    let c = await helper.call('cpucounter'); const readings = [[c.total, c.chrome]];
    while (opt.gate > 0 && !pass(c) && Date.now() - t0 < opt.gateWait) { c = await helper.call('cpucounter'); readings.push([c.total, c.chrome]); }
    record.gate = { threshold: opt.gate, chromeThreshold: opt.gateChrome, passed: pass(c), waitedMs: Date.now() - t0, readings, last: c };
    if (opt.gate > 0 && !pass(c)) {
      log(`NOT RUN mode=${opt.mode}: CPU use ${c.total} % (chrome.exe ${c.chrome} %) not below ${opt.gate} %${opt.gateChrome > 0 ? ' / ' + opt.gateChrome + ' %' : ''} for ${opt.gateWait} ms`);
      if (opt.out) fs.appendFileSync(opt.out, JSON.stringify({ ...record, verdict: 'NOT RUN', reason: 'machine not quiet (--gate)' }) + '\n');
      helper.close(); process.exit(4);
    }
  }
  record.cpuBusyBefore = await cpuBusy(1000);
  // --wait-quiet=<percent>: wait (up to 180 s) until the whole-machine CPU use over one second is below the threshold
  if (opt.waitQuiet > 0) {
    const t0 = Date.now();
    while (record.cpuBusyBefore >= opt.waitQuiet && Date.now() - t0 < 180000) record.cpuBusyBefore = await cpuBusy(1000);
    record.quietWaitMs = Date.now() - t0; record.quietThreshold = opt.waitQuiet;
    if (record.cpuBusyBefore >= opt.waitQuiet) log(`machine not quiet after 180 s (CPU ${record.cpuBusyBefore} %), running anyway; the record says so`);
  }
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let base2 = null;
  if (opt.load !== 'insert' && opt.navTo !== 'same') {
    await new Promise((r) => server2.listen(0, '127.0.0.1', r));
    base2 = `http://${opt.navTo === 'site' ? 'localhost' : '127.0.0.1'}:${server2.address().port}`;
    record.navToUrl = base2;
  }
  const bases = [base, base2].filter(Boolean);
  const hideBase = (s) => (base2 ? s.replace(base2, '<server2>') : s).replace(base, '<server>');
  const profile = path.join(opt.profileRoot || path.join(HERE, 'profiles'), runId);
  record.profileRoot = path.dirname(profile);
  fs.mkdirSync(profile, { recursive: true });
  const jsFlags = '--allow-natives-syntax' + (opt.jsFlags ? ',' + opt.jsFlags : '');
  const direct = opt.mode === 'visible' || opt.mode === 'headless';
  const args = [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    `--js-flags=${jsFlags}`, ...opt.flags,
    ...(windowed ? [`--window-position=${TEST.left},${TEST.top}`, `--window-size=${TEST.width},${TEST.height}`] : ['--headless=new']),
    direct ? `${base}/page` : 'about:blank'];
  record.chromeArgs = args.map((a) => a.replace(profile, '<profile>').replace(base, '<server>'));
  const chrome = spawn(CHROME, args, { stdio: 'ignore' });
  let exited = false; chrome.on('exit', () => { exited = true; });
  let cdp, verdict = 'VALID', reason = '';
  const timers = [];
  try {
    const [port, wsPath] = await waitFile(path.join(profile, 'DevToolsActivePort'), 15000);
    cdp = await CDP.connect(`ws://127.0.0.1:${port}${wsPath}`);
    const ver = await cdp.send('Browser.getVersion'); record.chromeVersion = ver.product; record.v8Version = ver.jsVersion;
    const sample = async (tag) => {
      try {
        const info = (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
        const procs = info.filter((p) => p.type === 'renderer' || p.type === 'browser');
        const pri = await helper.call('procinfo', { pids: procs.map((p) => p.id), threads: tag !== 'launch' && tag !== 'periodic' });
        const arr = Array.isArray(pri) ? pri : [pri];
        record.samples.push({ tag, at: Date.now(), procs: procs.map((p) => ({ type: p.type, pid: p.id, cpuTime: p.cpuTime, ...(arr.find((x) => x && x.pid === p.id) || {}) })) });
      } catch (e) { record.samples.push({ tag, error: String(e) }); }
    };
    const findWin = async (marker, ms = 8000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) { const r = await helper.call('find', { title: marker }); const l = Array.isArray(r) ? r : (r ? [r] : []); if (l.length) return l[0]; await sleep(100); }
      throw new Error('window not found: ' + marker);
    };
    const pageTarget = async () => (await cdp.send('Target.getTargets')).targetInfos.find((t) => t.type === 'page' && (t.url.startsWith(base + '/wait') || bases.some((b) => t.url.startsWith(b + '/page'))));
    await sample('launch');
    // renderer priority: at launch, once the wanted state is reached (1 s into the settle time), every --sample ms, at
    // the hiding (visible-then-hidden), and at the end
    waitFor(() => events.some((e) => e.ev === 'ready' || e.ev === 'start'), opt.maxWait + 15000).then(async (ok) => { if (ok) { await sleep(direct ? 0 : 1000); if (!done) await sample('ready'); } });

    if (!direct) {
      const want = { focused: 'focused', unfocused: 'unfocused', 'visible-then-hidden': 'focused' }[opt.mode] || 'hidden';
      // Order matters: Chromium's Windows occlusion tracker recalculates on window events (show, location change,
      // foreground change) but not on a z-order-only change, so each window is made topmost BEFORE it is moved.
      const { targetId } = await cdp.send('Target.createTarget', { url: `${base}/wait?want=${want}&settle=${opt.settle}&max=${opt.maxWait}&load=${opt.load}${base2 ? '&to=' + encodeURIComponent(base2) : ''}` });
      const { windowId } = await cdp.send('Browser.getWindowForTarget', { targetId });
      const hwnd = await findWin(`T53 test ${runId}`);
      await helper.call('topmost', { hwnd, on: true });
      await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
      await cdp.send('Browser.setWindowBounds', { windowId, bounds: TEST });
      await cdp.send('Target.activateTarget', { targetId });
      record.windows.testForeground = await helper.call('foreground', { hwnd });
      if (opt.mode === 'hidden-tab' || opt.mode === 'hidden-then-visible') {
        await cdp.send('Target.createTarget', { url: 'about:blank' });
      } else if (opt.mode === 'minimized') {
        await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
      } else if (opt.mode === 'occluded' || opt.mode === 'unfocused') {
        const other = opt.mode === 'occluded' ? { path: '/cover', marker: `T53 cover ${runId}`, b: COVER } : { path: '/side', marker: `T53 side ${runId}`, b: SIDE };
        const t2 = (await cdp.send('Target.createTarget', { url: base + other.path, newWindow: true })).targetId;
        const w2 = (await cdp.send('Browser.getWindowForTarget', { targetId: t2 })).windowId;
        const h2 = await findWin(other.marker);
        await helper.call('topmost', { hwnd: h2, on: true });
        await cdp.send('Browser.setWindowBounds', { windowId: w2, bounds: other.b });
        await cdp.send('Target.activateTarget', { targetId: t2 });
        record.windows.otherForeground = await helper.call('foreground', { hwnd: h2 });
        record.windows.other = await helper.call('win', { hwnd: h2 });
        record.windows.otherBoundsCdp = (await cdp.send('Browser.getWindowBounds', { windowId: w2 })).bounds;
      }
      record.windows.test = await helper.call('win', { hwnd });
      record.windows.testBoundsCdp = (await cdp.send('Browser.getWindowBounds', { windowId })).bounds;
      record.windows.zorder = await helper.call('zorder', { n: 6 });
      if (opt.mode === 'visible-then-hidden') {
        await waitFor(() => events.some((e) => e.ev === 'start'), opt.maxWait + opt.settle + 5000);
        await sleep(opt.hideAfter);
        await cdp.send('Target.createTarget', { url: 'about:blank' });
        record.hiddenAt = Date.now();
        sleep(1000).then(() => { if (!done) sample('hidden+1s'); });
      }
      if (opt.mode === 'hidden-then-visible') {
        await waitFor(() => events.some((e) => e.ev === 'start'), opt.maxWait + opt.settle + 5000);
        await sleep(opt.showAfter);
        await cdp.send('Target.activateTarget', { targetId });
        record.shownAt = Date.now();
        sleep(1000).then(() => { if (!done) sample('shown+1s'); });
      }
    } else if (windowed) {
      const t = await pageTarget();
      if (t) { try { record.windows.test = await helper.call('win', { hwnd: await findWin(`T53 test ${runId}`, 3000) }); } catch {} }
    }
    if (opt.sample > 0) { const iv = setInterval(() => { if (!done) sample('periodic'); }, opt.sample); timers.push(iv); }
    const got = await waitFor(() => done !== null, opt.timeout);
    if (!got) { verdict = 'INVALID'; reason = 'timeout: no result in ' + opt.timeout + ' ms'; }
    await sample('end');
    // which renderer process holds the test page: a 300 ms trace on the test page's own session after the result; its
    // TracingStartedInBrowser event lists the page's frames with their url and processId (devtools.timeline category)
    try {
      const t = await pageTarget(); if (!t) throw new Error('no test page target');
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
      const evs = []; let complete; const completed = new Promise((r) => { complete = r; });
      cdp.on('Tracing.dataCollected', (p) => evs.push(...p.value)); cdp.on('Tracing.tracingComplete', () => complete());
      await cdp.send('Tracing.start', { categories: '-*,devtools.timeline,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' }, sessionId);
      await sleep(300); await cdp.send('Tracing.end', {}, sessionId); await Promise.race([completed, sleep(5000)]);
      const frames = evs.find((e) => e.name === 'TracingStartedInBrowser')?.args?.data?.frames || [];
      record.frames = frames.map((f) => ({ url: hideBase(f.url || ''), processId: f.processId, parent: f.parent || null }));
      record.testPid = frames.find((f) => bases.some((b) => (f.url || '').startsWith(b)) && !f.parent)?.processId ?? null;
    } catch (e) { record.testPidError = String(e); }
  } catch (e) {
    verdict = 'INVALID'; reason = 'error: ' + (e && e.stack || e);
  } finally {
    for (const t of timers) clearInterval(t);
    record.screenAfter = await helper.call('state').catch((e) => ({ error: String(e) }));
    record.cpuBusyAfter = await cpuBusy(500);
    try { if (cdp) await Promise.race([cdp.send('Browser.close'), sleep(3000)]); } catch {}
    if (cdp) cdp.close();
    for (let i = 0; i < 100 && !exited; i++) await sleep(100);
    if (!exited) spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
    for (let i = 0; i < 50 && !exited; i++) await sleep(100);
    server.close(); if (base2) server2.close(); helper.close();
    if (!opt.keepProfile) fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
  // ---------- verdict: the page must report the state of its mode when the script started and when it ended ----------
  // after a navigation (--load=replace or href) the start state is, as before T-153, the waiting page's state when it
  // navigated; the probe page's own start event must then also report the visibility of the mode. Its focus is recorded
  // (probeStart), not checked: on Windows the first script of the navigated page read hasFocus() false in 15 of 15 smoke
  // runs of 2026-12-03 although the window kept the focus (true again by the end).
  const nav = events.find((e) => e.ev === 'navigate');
  const pageStart = events.find((e) => e.ev === 'start');
  const start = nav || pageStart;
  if (nav) record.probeStart = pageStart ? { vis: pageStart.vis, focus: pageStart.focus, t: pageStart.t } : null;
  const end = done && done.end;
  record.events = events.map(({ path: _p, ...e }) => e); record.end = end || null; record.lines = done ? done.lines : [];
  if (verdict === 'VALID') {
    const exp = {
      visible: [['visible'], ['visible']], focused: [['visible', true], ['visible', true]], unfocused: [['visible', false], ['visible', false]],
      'hidden-tab': [['hidden'], ['hidden']], minimized: [['hidden'], ['hidden']], occluded: [['hidden'], ['hidden']],
      'visible-then-hidden': [['visible', true], ['hidden']], 'hidden-then-visible': [['hidden'], ['visible']], headless: [null, null] }[opt.mode];
    const ok = (st, e) => !e || (st && st.vis === e[0] && (e.length < 2 || st.focus === e[1]));
    if (start && start.reached === false) { verdict = 'INVALID'; reason = 'state not reached within --max-wait'; }
    else if (!ok(start, exp[0])) { verdict = 'INVALID'; reason = `start state ${start && start.vis}/${start && start.focus}, wanted ${exp[0]}`; }
    else if (nav && exp[0] && !(pageStart && pageStart.vis === exp[0][0])) { verdict = 'INVALID'; reason = `probe page start ${pageStart ? pageStart.vis : 'missing'}, wanted ${exp[0][0]}`; }
    else if (!ok(end, exp[1])) { verdict = 'INVALID'; reason = `end state ${end && end.vis}/${end && end.focus}, wanted ${exp[1]}`; }
    else if (windowed && record.screenAfter && record.screenAfter.ok === false) { verdict = 'INVALID'; reason = 'screen locked or display off at the end'; }
  }
  // the test page's renderer (pid from the trace) and its priority class and EcoQoS state at each sample
  const withProcs = record.samples.filter((s) => s.procs); const lastS = withProcs.at(-1);
  const test = record.testPid ? { pid: record.testPid } : null;
  // (T-189) with the main thread's base priority and its own power throttling setting where it was read
  const mainOf = (x) => (x && x.main ? (x.main.error ? ' main ?' : ` main ${x.main.base}/${x.main.ecoQoS}`) : '');
  if (test) test.byTag = withProcs.map((s) => { const x = s.procs.find((y) => y.pid === test.pid); return `${s.tag} ${x ? x.priority + '/EcoQoS ' + x.ecoQoS + mainOf(x) : 'absent'}`; });
  record.testRenderer = test;
  record.verdict = verdict; record.reason = reason; record.finishedAt = new Date().toISOString();
  log(`${opt.label ? opt.label + ' ' : ''}mode=${opt.mode} load=${opt.load}${record.navTo && record.navTo !== 'same' ? ' to=' + record.navTo : ''} flags=${opt.flags.join(' ') || '-'} js=${jsFlags} ${record.chromeVersion || ''}` +
    `${record.gate ? ` gate=${record.gate.last.total}%/chrome ${record.gate.last.chrome}% (waited ${record.gate.waitedMs} ms)` : ''} cpuBusyBefore=${record.cpuBusyBefore}% ${verdict}${reason ? ' (' + reason + ')' : ''}`);
  if (start) log(`start ${start.vis} focus=${start.focus}${start.waitedMs !== undefined ? ' waited ' + start.waitedMs + ' ms' : ''}${nav && pageStart ? ' | probe page start ' + pageStart.vis + ' focus=' + pageStart.focus : ''} | end ${end ? end.vis + ' focus=' + end.focus : '-'}`);
  log(test ? `test renderer pid ${test.pid} (${lastS ? lastS.procs.filter((x) => x.type === 'renderer').length : '?'} renderers): ${test.byTag.join(' | ')}` : 'test renderer not found ' + (record.testPidError || ''));
  for (const l of record.lines) console.log(l);
  if (opt.out) fs.appendFileSync(opt.out, JSON.stringify(record) + '\n');
  process.exit(verdict === 'VALID' ? 0 : 2);
}
main().catch((e) => { console.error(e); process.exit(1); });
