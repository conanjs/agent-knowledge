#!/usr/bin/env node
// browser-run.mjs: run one JavaScript file inside a page of a real browser and print what it wrote with console.log.
// The page is served from a local HTTP server on 127.0.0.1 and posts its output back, so no browser-specific protocol is
// needed to read the result. Every run uses a throwaway profile folder.
//
//   node browser-run.mjs --browser=<chrome|edge|firefox|webkit> --mode=<headless|visible|hidden-tab|minimized|occluded|
//        hidden-then-visible|visible-then-hidden|unfocused|focused> [--module] [--js-flags=a,b] [--settle=<ms>] [--wait=<ms>]
//        [--show-after=<ms>] [--hide-after=<ms>] [--browser-flags="--x --y"] <script.js>
//
// Modes: headless (chrome, edge, firefox); visible (all); hidden-tab, minimized, occluded (chrome and edge only: they use the
// DevTools protocol over a WebSocket to open a second tab, minimize the window, or cover it with another window).
// In the three hidden modes the page first waits until document.visibilityState is "hidden", then --settle ms more
// (default 3000), and only then loads and runs the script.
// Added 2026-11-28 (evening), chrome and edge only:
//   visible-then-hidden: the script runs at once in the front tab of a visible window; --hide-after ms (default 5000) after the page
//     reported that the script started, a second tab (about:blank) is opened in front with Target.createTarget. Valid: visible at
//     the start of the script, hidden at its end.
//   unfocused: the test page is the front tab of a fully visible window; a second, small window of the same Chrome is opened with
//     Target.createTarget (newWindow), placed beside the first with Browser.setWindowBounds (no overlap) and activated. The page waits
//     until visibilityState is "visible" and document.hasFocus() is false, then --settle ms, then runs the script (no navigation:
//     the script is inserted into the same document). Valid: visible
//     and not focused at start and end.
//   focused-nav (added 2026-11-29): like focused, but the start page is the waiting page, which polls every 200 ms until the
//     page is visible and has the focus, waits --settle ms with that state holding, and then navigates to the page that holds the
//     script, with location.replace (--nav=replace, default) or location.href = (--nav=href), to the same origin (--nav-to=same,
//     default), to 127.0.0.1 on another port (--nav-to=port) or to localhost on another port (--nav-to=host). The renderer process
//     ids (SystemInfo.getProcessInfo) are read before the navigation and after the result and printed in the [run] line.
//   direct (added 2026-11-29): Chrome is started on the page that holds the script (as in visible), with the DevTools port open
//     and the renderer ids read as in focused-nav. Valid: visible and focused at start and end.
//   focused: the comparison for unfocused: the same window, no second window, the test tab is activated; the page waits until it is
//     visible and has the focus, then --settle ms. Valid: visible and focused at start and end.
// --activate-front (hidden-tab): the tab opened in front is also activated (Target.activateTarget) and its document.hasFocus() is
//   read over the protocol and printed in the [run] line.
// Added 2026-12-02 for the event-loop-blocking lab (research/javascript/event-loop-blocking/):
//   --routes=<file.mjs>  a module whose `export async function handle(req, res, url)` may answer extra requests (return true
//                        when it did); used to serve large or slow responses to the page.
//   --coi                serve the page with Cross-Origin-Opener-Policy: same-origin and Cross-Origin-Embedder-Policy: require-corp
//                        (cross-origin isolation: finer performance.now(), SharedArrayBuffer, measureUserAgentSpecificMemory).
//   /lab/<path>          every page can load files of the lab folder (the parent of tools/), e.g. import '/lab/lib/probe.mjs'
//                        from a --module script, or new Worker('/lab/browser/worker.js').
// stdout: the script's console.log lines. stderr: one line "[run] ..." with the page's visibility at start and end.
// A script that finishes asynchronously sets globalThis.__manualFinish = true at its start and calls __finish() when done.
//
// WINDOWS COPY (tracker T-168, 2026-12-03): a copy of tools/browser-run.mjs for Windows 11 x64. Changes, all marked "Windows:":
//   - BIN: the Windows installs of Chrome, Edge and Firefox (WebKit: see "WebKit added" below);
//   - screenLocked(): macOS ioreg replaced by "is LogonUI.exe running" (it runs while the Windows session is locked). Only the
//     headless mode was run on Windows, so the guard is logged in the [run] line but does not refuse or invalidate a headless run;
//   - paths: LAB_ROOT and the --routes import use fileURLToPath / pathToFileURL (a file URL's pathname is not a Windows path);
//     LAB_ROOT is the lab folder, two levels up from windows/tools/; the windowed-mode lock lives in %TEMP%;
//   - shutdown: the browser's whole process tree is ended (taskkill /T /F), then every process whose command line names this run's
//     throwaway profile folder (Firefox's launcher process may have left the browser process running), then the folder is deleted
//     with retries; Firefox gets -wait-for-browser so that its launcher process stays the parent of the browser process.
// WebKit added 2026-12-03 (tracker T-168, WebKit part), all marked "Windows WebKit:":
//   - BIN.webkit: Playwright's WebKit build 2311 for Windows, <browsers folder>\webkit-2311\Playwright.exe, where the browsers
//     folder is the environment variable PLAYWRIGHT_BROWSERS_PATH (the variable Playwright itself reads), else Playwright's
//     default %LOCALAPPDATA%\ms-playwright;
//   - launch: like the macOS runner's pw_run.sh (the browser's own binary, the start URL as its last argument, no Playwright
//     driver), plus --user-data-dir=<this run's throwaway folder>\wkprofile so that nothing is kept between runs. No
//     --inspector-pipe, --headless or --disable-accelerated-compositing (Playwright adds those when it drives WebKit itself);
//   - spawned without windowsHide (that flag asks Windows to start a GUI program's window hidden);
//   - shutdown: after the tree kill, every process whose executable lies in the webkit-2311 folder (Playwright.exe,
//     WebKitWebProcess.exe, WebKitNetworkProcess.exe, WebKitGPUProcess.exe) is ended, and the [run] line reports how many were
//     left before and after that sweep ("webkit processes swept=N left=M").
// Windowed Chrome, Edge and Firefox added 2026-12-03 (tracker T-168, the rest), marked "Windows windowed:":
//   - the browser is spawned with windowsHide only in mode headless. windowsHide makes Node.js start the process with
//     STARTUPINFO wShowWindow = SW_HIDE, which Windows applies to a GUI program's first window; before this change every
//     Chrome, Edge and Firefox run was headless, so it did not matter (WebKit already ran without it).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, execFileSync, spawnSync } from 'node:child_process';

// Guards (added 2026-11-28): a run is refused while the macOS screen is locked (exit 3), windowed runs take a machine-wide lock so that
// only one browser window is open at a time, and a run whose page did not report the visibility its mode needs is marked INVALID (exit 4).
// Windows: the session is locked while LogonUI.exe runs.
function screenLocked() {
  try { return /LogonUI\.exe/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq LogonUI.exe', '/NH'], { encoding: 'utf8', windowsHide: true })); } catch { return null; }
}
const LOCK_DIR = path.join(os.tmpdir(), 'perf-reviewer', 'locks', 'lab.lock');   // Windows: %TEMP% instead of /tmp
async function takeLabLock(maxMs) {
  if (process.env.LAB_LOCK_HELD) return false;
  // Windows WebKit: the parent folder must exist, or mkdirSync fails with ENOENT and the loop below waits the full 20 minutes
  // as if the lock were held (the first windowed smoke run on 2026-12-03 hung that way; macOS had /tmp/perf-reviewer/locks already)
  fs.mkdirSync(path.dirname(LOCK_DIR), { recursive: true });
  const t0 = Date.now();
  for (;;) {
    try { fs.mkdirSync(LOCK_DIR); fs.writeFileSync(path.join(LOCK_DIR, 'pid'), String(process.pid)); return true; } catch { /* held */ }
    try { const pid = Number(fs.readFileSync(path.join(LOCK_DIR, 'pid'), 'utf8')); try { process.kill(pid, 0); } catch { fs.rmSync(LOCK_DIR, { recursive: true, force: true }); continue; } } catch { /* pid file not written yet */ }
    if (Date.now() - t0 > maxMs) { console.error('[run] NOT RUN: the lab lock was busy for ' + maxMs + ' ms'); process.exit(5); }
    await new Promise((r) => setTimeout(r, 500 + Math.random() * 500));
  }
}
let holdsLock = false;
process.on('exit', () => { if (holdsLock) { try { fs.rmSync(LOCK_DIR, { recursive: true, force: true }); } catch { /* ignore */ } } });

// Windows WebKit: Playwright's browsers folder (PLAYWRIGHT_BROWSERS_PATH, else Playwright's default under %LOCALAPPDATA%)
const WK_DIR = path.join(process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.LOCALAPPDATA || os.homedir(), 'ms-playwright'), 'webkit-2311');
const BIN = {   // Windows: the installed browsers; WebKit is Playwright's build 2311 (see the header)
  chrome: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  edge: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  firefox: 'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
  webkit: path.join(WK_DIR, 'Playwright.exe'),
};
const opt = { browser: 'chrome', mode: 'headless', module: false, jsFlags: '', settle: 3000, wait: 240000, browserFlags: '', showAfter: 6000, hideAfter: 5000, allowLocked: false, allowInvalid: false };
let file = null;
for (const a of process.argv.slice(2)) {
  if (a === '--module') opt.module = true;
  else if (a.startsWith('--browser=')) opt.browser = a.slice(10);
  else if (a.startsWith('--mode=')) opt.mode = a.slice(7);
  else if (a.startsWith('--js-flags=')) opt.jsFlags = a.slice(11);
  else if (a.startsWith('--settle=')) opt.settle = Number(a.slice(9));
  else if (a.startsWith('--wait=')) opt.wait = Number(a.slice(7));
  else if (a.startsWith('--show-after=')) opt.showAfter = Number(a.slice(13));
  else if (a.startsWith('--hide-after=')) opt.hideAfter = Number(a.slice(13));
  else if (a === '--activate-front') opt.activateFront = true;
  else if (a.startsWith('--nav=')) opt.nav = a.slice(6);           // focused-nav: replace (location.replace) or href (location.href = ...)
  else if (a.startsWith('--nav-to=')) opt.navTo = a.slice(9);      // focused-nav: same (same origin), port (127.0.0.1, another port), host (localhost, another port)   // hidden-tab: also activate the tab in front (its window takes the focus)
  else if (a.startsWith('--routes=')) opt.routes = a.slice(9);
  else if (a === '--coi') opt.coi = true;
  else if (a === '--allow-locked') opt.allowLocked = true;    // run although the screen is locked (for studying that state)
  else if (a === '--allow-invalid') opt.allowInvalid = true;  // do not fail when the page's visibility is not what the mode needs
  else if (a.startsWith('--browser-flags=')) opt.browserFlags = a.slice(16);
  else file = a;
}
if (!file || !BIN[opt.browser]) { console.error('usage: see the header of browser-run.mjs'); process.exit(2); }
const chromium = opt.browser === 'chrome' || opt.browser === 'edge';
// hidden-then-visible: like hidden-tab, and --show-after ms after the script may start (default 6000) the test tab is brought to the front again
const hiddenModes = ['hidden-tab', 'minimized', 'occluded', 'hidden-then-visible'];
const focusModes = ['unfocused', 'focused', 'focused-nav', 'direct'];
const wantFocus = opt.mode !== 'unfocused';
const cdpModes = [...hiddenModes, 'visible-then-hidden', ...focusModes];   // modes driven over the DevTools protocol
if (cdpModes.includes(opt.mode) && !chromium) { console.error('mode ' + opt.mode + ' needs chrome or edge'); process.exit(2); }
if (opt.mode === 'headless' && opt.browser === 'webkit') { console.error('webkit runs only in mode visible here'); process.exit(2); }

const src = fs.readFileSync(file, 'utf8').replace(/<\/script/gi, '<\\/script');
const prelude = `
const __out = [];
const __meta = { visStart: document.visibilityState, focusStart: document.hasFocus(), query: location.search };
fetch('/started', { method: 'POST' }).catch(() => {});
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
`;
const pageHtml = `<!doctype html><meta charset="utf-8"><title>lab page</title>
<script>${prelude}</script>
<script${opt.module ? ' type="module"' : ''}>
${src}
;if (!globalThis.__manualFinish) globalThis.__finish();
</script>`;
// unfocused and focused: no navigation (a navigation from a waiting page to the test page left the tier lower in a smoke run): the
// test page itself holds the script back until the state is reached and has held for --settle ms, then inserts it as a <script> element.
const gatedHtml = `<!doctype html><meta charset="utf-8"><title>lab page (gated)</title>
<script>${prelude}</script>
<script type="text/plain" id="lab-src">
${src}
;if (!globalThis.__manualFinish) globalThis.__finish();
</script>
<script>
(() => {
  const want = '${opt.mode}'; const settle = ${opt.settle}; const max = 20000; const t0 = Date.now(); let since = null;
  const ok = () => document.visibilityState === 'visible' && document.hasFocus() === (want === 'focused');
  (function check() {
    since = ok() ? (since ?? Date.now()) : null;
    if ((since !== null && Date.now() - since >= settle) || Date.now() - t0 > max) {
      __meta.query = '?hiddenReached=' + (since !== null) + '&waitedMs=' + (Date.now() - t0);
      __meta.visStart = document.visibilityState; __meta.focusStart = document.hasFocus();
      const el = document.createElement('script'); ${opt.module ? "el.type = 'module'; " : ''}el.textContent = document.getElementById('lab-src').textContent;
      document.documentElement.appendChild(el);
    } else setTimeout(check, 200);
  })();
})();
</script>`;
const waitHtml = `<!doctype html><meta charset="utf-8"><title>lab page (waiting to be hidden)</title><script>
const p = new URLSearchParams(location.search); const settle = Number(p.get('settle')); const max = 20000; const want = p.get('want') || 'hidden';
const t0 = Date.now(); let hiddenAt = null;
const reached = () => want === 'hidden' ? document.visibilityState === 'hidden'
  : document.visibilityState === 'visible' && document.hasFocus() === (want === 'focused');
(function check() {
  if (!reached()) hiddenAt = want === 'hidden' ? hiddenAt : null;    // the focus modes need the state to hold for the whole settle time
  if (reached() && hiddenAt === null) hiddenAt = Date.now();
  if ((hiddenAt !== null && Date.now() - hiddenAt >= settle) || Date.now() - t0 > max) {
    const dest = (p.get('to') || '') + '/page?hiddenReached=' + (hiddenAt !== null) + '&waitedMs=' + (Date.now() - t0);
    if (p.get('nav') === 'href') location.href = dest; else location.replace(dest);
  } else setTimeout(check, 200);
})();
</script>`;

let resolveResult; let resolveStarted;
const started = new Promise((r) => { resolveStarted = r; });
const result = new Promise((r) => { resolveResult = r; });
const LAB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');   // Windows: windows/tools/ -> the lab folder
const routes = opt.routes ? await import(pathToFileURL(path.resolve(opt.routes)).href) : null;
const coiHeaders = opt.coi ? { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin' } : {};
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8' };
const handler = async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  for (const [k, v] of Object.entries(coiHeaders)) res.setHeader(k, v);
  if (routes && await routes.handle(req, res, url)) return;
  if (url.pathname.startsWith('/lab/')) {
    const f = path.resolve(LAB_ROOT, '.' + decodeURIComponent(url.pathname.slice(4)));
    if (!f.startsWith(LAB_ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store');
    return res.end(fs.readFileSync(f));
  }
  if (req.method === 'POST' && url.pathname === '/result') {
    let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => { res.end('ok'); resolveResult(JSON.parse(body)); });
  } else if (req.method === 'POST' && url.pathname === '/started') { res.end('ok'); resolveStarted(Date.now());
  } else if (url.pathname === '/page') { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(pageHtml);
  } else if (url.pathname === '/gated') { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(gatedHtml);
  } else if (url.pathname === '/wait') { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(waitHtml);
  } else { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end('<!doctype html><title>blank</title>'); }
};
const server = http.createServer(handler);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const server2 = http.createServer(handler);   // a second origin for focused-nav --nav-to=port|host
await new Promise((r) => server2.listen(0, '127.0.0.1', r));
const navTo = opt.navTo === 'port' ? `http://127.0.0.1:${server2.address().port}` : opt.navTo === 'host' ? `http://localhost:${server2.address().port}` : '';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brun-'));
const debugPort = 9500 + Math.floor(Math.random() * 400);
const extra = opt.browserFlags.split(/\s+/).filter(Boolean);
let args; const env = { ...process.env };
const startUrl = hiddenModes.includes(opt.mode) ? `${base}/blank`
  : opt.mode === 'focused-nav' ? `${base}/wait?want=focused&settle=${opt.settle}&nav=${opt.nav || 'replace'}&to=${encodeURIComponent(navTo)}`
  : opt.mode === 'direct' ? `${base}/page` : focusModes.includes(opt.mode) ? `${base}/gated` : `${base}/page`;
if (chromium) {
  args = ['--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--disable-extensions', '--disable-default-apps', '--no-pings', '--enable-precise-memory-info', `--user-data-dir=${path.join(dir, 'profile')}`,
    '--window-size=760,420', '--window-position=40,60', ...extra];
  if (opt.jsFlags) args.push(`--js-flags=${opt.jsFlags.split(/[ ,]+/).filter(Boolean).join(' ')}`);
  if (opt.mode === 'headless') args.push('--headless=new');
  if (cdpModes.includes(opt.mode)) args.push(`--remote-debugging-port=${debugPort}`);
  args.push(startUrl);
} else if (opt.browser === 'firefox') {
  const prof = path.join(dir, 'ffprofile'); fs.mkdirSync(prof);
  const prefs = { 'browser.shell.checkDefaultBrowser': false, 'browser.aboutwelcome.enabled': false, 'browser.startup.homepage_override.mstone': 'ignore',
    'datareporting.policy.dataSubmissionEnabled': false, 'datareporting.healthreport.uploadEnabled': false, 'toolkit.telemetry.enabled': false,
    'toolkit.telemetry.unified': false, 'toolkit.telemetry.reportingpolicy.firstRun': false, 'app.update.auto': false, 'app.update.enabled': false,
    'browser.tabs.warnOnClose': false, 'browser.sessionstore.resume_from_crash': false, 'extensions.update.enabled': false,
    'browser.newtabpage.enabled': false, 'browser.startup.page': 0, 'app.normandy.enabled': false, 'network.captive-portal-service.enabled': false,
    'network.connectivity-service.enabled': false, 'browser.safebrowsing.malware.enabled': false, 'browser.safebrowsing.phishing.enabled': false,
    // timers: Firefox rounds performance.now() to 1 ms by default; the lab asks for its finest setting
    'privacy.reduceTimerPrecision': false, 'privacy.resistFingerprinting': false };
  fs.writeFileSync(path.join(prof, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
  args = ['--no-remote', '-wait-for-browser', '--profile', prof, ...extra];   // Windows: -wait-for-browser (see the header)
  if (opt.mode === 'headless') args.push('--headless');
  args.push('--new-window', startUrl);
} else { args = [...extra, `--user-data-dir=${path.join(dir, 'wkprofile')}`, startUrl]; }   // Windows WebKit: throwaway profile
if (opt.browser === 'webkit' && !fs.existsSync(BIN.webkit)) { console.error('[run] NOT RUN: no WebKit at ' + BIN.webkit + ' (set PLAYWRIGHT_BROWSERS_PATH)'); process.exit(2); }

const lockedAtStart = screenLocked();
// Windows: the lock guard refuses only windowed runs (headless pages do not depend on the screen)
if (lockedAtStart && !opt.allowLocked && opt.mode !== 'headless') { console.error('[run] NOT RUN: the screen is locked'); process.exit(3); }
if (opt.mode !== 'headless') holdsLock = await takeLabLock(20 * 60 * 1000);
const child = spawn(BIN[opt.browser], args, { stdio: 'ignore', env, windowsHide: opt.mode === 'headless' });   // Windows windowed: window shown unless headless (WebKit is never headless here)
// Windows: end the browser's process tree, then any process still naming this run's profile folder, then delete the folder.
// Windows WebKit: then every process started from the webkit-2311 folder, and a count of those still alive afterwards.
async function stopBrowser() {
  try { spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true }); } catch { /* already gone */ }
  const ps = `Get-CimInstance Win32_Process -Filter "Name='${path.basename(BIN[opt.browser])}'" | Where-Object { $_.CommandLine -like '*${path.basename(dir)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true });
  const left = (r.stdout || '').trim().split(/\s+/).filter(Boolean);
  let wkNote = '';
  if (opt.browser === 'webkit') {
    const sel = `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith('${WK_DIR.replace(/'/g, "''")}\\', [StringComparison]::OrdinalIgnoreCase) }`;
    const sweep = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `${sel} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.Name }`], { encoding: 'utf8', windowsHide: true });
    await new Promise((res) => setTimeout(res, 500));
    const after = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `@(${sel}).Count`], { encoding: 'utf8', windowsHide: true });
    const swept = (sweep.stdout || '').trim().split(/\s+/).filter(Boolean);
    wkNote = `; webkit processes swept=${swept.length}${swept.length ? ' (' + swept.join(',') + ')' : ''} left=${(after.stdout || '').trim()}`;
  }
  await new Promise((res) => setTimeout(res, 900));
  let removed = false;
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); removed = !fs.existsSync(dir); } catch { /* reported below */ }
  return `stragglers killed=${left.length} profile removed=${removed}${wkNote}`;
}
let cdpNote = ''; let readRenderers = null;
if (cdpModes.includes(opt.mode)) {
  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    await new Promise((r) => setTimeout(r, 300));
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json()).webSocketDebuggerUrl; } catch { /* not up yet */ }
  }
  if (!wsUrl) { console.error('no DevTools endpoint'); child.kill('SIGTERM'); process.exit(1); }
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let nextId = 1; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const cdp = (method, params = {}) => new Promise((r) => { const id = nextId++; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const waitUrl = `${base}/wait?settle=${opt.settle}`;
  if (opt.mode === 'visible-then-hidden' || focusModes.includes(opt.mode)) {
    // the test page is the start page: find its tab
    let t = null;
    for (let i = 0; i < 40 && !t; i++) {
      const ts = (await cdp('Target.getTargets')).result.targetInfos.filter((x) => x.type === 'page' && x.url.startsWith(base));
      if (ts.length) t = ts[0].targetId; else await new Promise((r) => setTimeout(r, 250));
    }
    if (!t) { console.error('test tab not found'); child.kill('SIGTERM'); process.exit(1); }
    let firstCpu = null;   // renderer id -> CPU seconds at the first reading; the second reading names the renderer that used the most CPU since
    readRenderers = async () => {
      const r = await cdp('SystemInfo.getProcessInfo'); if (!r.result) return 'error ' + JSON.stringify(r.error);
      const rs = r.result.processInfo.filter((x) => x.type === 'renderer');
      const ids = rs.map((x) => x.id).sort((a, b) => a - b).join(',');
      if (!firstCpu) { firstCpu = new Map(rs.map((x) => [x.id, x.cpuTime])); return ids; }
      const busy = rs.map((x) => ({ id: x.id, d: x.cpuTime - (firstCpu.get(x.id) ?? 0) })).sort((a, b) => b.d - a.d)[0];
      return ids + `; busiest renderer since the first reading: ${busy.id} (${busy.d.toFixed(2)} s CPU, ${firstCpu.has(busy.id) ? 'already there at the first reading' : 'new since the first reading'})`;
    };
    if (opt.mode === 'visible-then-hidden') {
      started.then(() => setTimeout(() => { cdp('Target.createTarget', { url: 'about:blank' }); }, opt.hideAfter));
      cdpNote = `second tab opened in front about ${opt.hideAfter} ms after the script started`;
    } else if (opt.mode === 'focused' || opt.mode === 'focused-nav' || opt.mode === 'direct') {
      await cdp('Target.activateTarget', { targetId: t });
      cdpNote = 'test tab activated, no second window' + (opt.mode === 'focused-nav' ? `, navigation ${opt.nav || 'replace'} to ${opt.navTo || 'same'} origin` : '');
      cdpNote += '; renderer ids at the start: ' + await readRenderers();
    } else {
      const w = (await cdp('Browser.getWindowForTarget', { targetId: t })).result;
      const t2 = (await cdp('Target.createTarget', { url: 'about:blank', newWindow: true })).result.targetId;
      const w2 = (await cdp('Browser.getWindowForTarget', { targetId: t2 })).result;
      const b = w.bounds;
      const nb = { left: b.left + b.width + 40, top: b.top, width: 360, height: 240 };
      await cdp('Browser.setWindowBounds', { windowId: w2.windowId, bounds: nb });
      await cdp('Target.activateTarget', { targetId: t2 });
      const b2 = (await cdp('Browser.getWindowBounds', { windowId: w2.windowId })).result.bounds;
      const overlap = b2.left < b.left + b.width && b.left < b2.left + b2.width && b2.top < b.top + b.height && b.top < b2.top + b2.height;
      cdpNote = `second window at ${b2.left},${b2.top} ${b2.width}x${b2.height} beside the test window at ${b.left},${b.top} ${b.width}x${b.height}, overlap=${overlap}, second window activated`;
    }
  } else {
  const t = (await cdp('Target.createTarget', { url: waitUrl })).result.targetId;
  await new Promise((r) => setTimeout(r, 800));
  if (opt.mode === 'hidden-tab' || opt.mode === 'hidden-then-visible') {
    const front = (await cdp("Target.createTarget", { url: "about:blank" })).result.targetId;   // a new foreground tab (another site, so another renderer process) hides the test tab
    cdpNote = 'second tab opened in front';
    if (opt.activateFront) {
      await cdp('Target.activateTarget', { targetId: front });
      const s2 = (await cdp('Target.attachToTarget', { targetId: front, flatten: true })).result.sessionId;
      const ev = await new Promise((r) => { const id = nextId++; pending.set(id, r); ws.send(JSON.stringify({ id, sessionId: s2, method: 'Runtime.evaluate', params: { expression: 'document.hasFocus()' } })); });
      cdpNote += '; front tab activated, its document.hasFocus()=' + (ev.result && ev.result.result ? ev.result.result.value : '?');
    }
    if (opt.mode === 'hidden-then-visible') {
      setTimeout(() => { cdp('Target.activateTarget', { targetId: t }); }, opt.settle + opt.showAfter + 1200);
      cdpNote += `; test tab brought to the front again about ${opt.showAfter} ms after the script could start`;
    }
  } else if (opt.mode === 'minimized') {
    const w = (await cdp('Browser.getWindowForTarget', { targetId: t })).result;
    const r = await cdp('Browser.setWindowBounds', { windowId: w.windowId, bounds: { windowState: 'minimized' } });
    cdpNote = 'window minimized' + (r.error ? ' (error: ' + r.error.message + ')' : '');
  } else {
    const w = (await cdp('Browser.getWindowForTarget', { targetId: t })).result;
    const t2 = (await cdp('Target.createTarget', { url: 'about:blank', newWindow: true })).result.targetId;
    const w2 = (await cdp('Browser.getWindowForTarget', { targetId: t2 })).result;
    const b = w.bounds;
    await cdp('Browser.setWindowBounds', { windowId: w2.windowId, bounds: { left: b.left - 20, top: Math.max(b.top - 20, 25), width: b.width + 40, height: b.height + 40 } });
    await cdp('Target.activateTarget', { targetId: t2 });
    cdpNote = 'second window placed over the test window';
  }
  }
}
const timer = setTimeout(() => resolveResult(null), opt.wait);
const r = await result; clearTimeout(timer);
if (readRenderers) { try { cdpNote += '; after the result: ' + await readRenderers(); } catch { /* ignore */ } }
const lockedAtEnd = screenLocked();   // Windows: read before the shutdown (which starts PowerShell)
const cleanup = await stopBrowser();   // Windows: replaces child.kill('SIGTERM') and the single rmSync
cdpNote += (cdpNote ? '; ' : '') + cleanup;
server.close(); server2.close();
if (!r) { console.error(`[run] no result within ${opt.wait} ms (browser=${opt.browser} mode=${opt.mode}) ${cdpNote}`); process.exit(1); }
const hiddenRun = hiddenModes.includes(opt.mode);
const qq = new URLSearchParams(r.meta.query || '');
let invalid = '';
if (lockedAtEnd && !opt.allowLocked && opt.mode !== 'headless') invalid = 'the screen was locked when the run ended';   // Windows: not for headless
else if (opt.mode === 'visible' && (r.meta.visStart !== 'visible' || r.meta.visEnd !== 'visible')) invalid = 'the page was not visible for the whole run (window covered or minimized?)';
else if (hiddenRun && opt.mode !== 'hidden-then-visible' && (qq.get('hiddenReached') !== 'true' || r.meta.visStart !== 'hidden' || r.meta.visEnd !== 'hidden')) invalid = 'the page did not report hidden at start and end';
else if (opt.mode === 'hidden-then-visible' && qq.get('hiddenReached') !== 'true') invalid = 'the page never reported hidden';
else if (opt.mode === 'visible-then-hidden' && (r.meta.visStart !== 'visible' || r.meta.visEnd !== 'hidden')) invalid = 'the page was not visible at start and hidden at end';
else if (focusModes.includes(opt.mode) && ((opt.mode !== 'direct' && qq.get('hiddenReached') !== 'true') || r.meta.visStart !== 'visible' || r.meta.visEnd !== 'visible'
  || r.meta.focusStart !== wantFocus || r.meta.focusEnd !== wantFocus)) invalid = 'the page was not visible and ' + (wantFocus ? 'focused' : 'unfocused') + ' at start and end';
process.stdout.write(r.out + '\n');
const q = new URLSearchParams(r.meta.query || '');
console.error(`[run] browser=${opt.browser} mode=${opt.mode} locked=${lockedAtStart}/${lockedAtEnd} visibility start=${r.meta.visStart} end=${r.meta.visEnd} focus start=${r.meta.focusStart} end=${r.meta.focusEnd}` +
  (hiddenModes.includes(opt.mode) || focusModes.includes(opt.mode) ? ` hiddenReached=${q.get('hiddenReached')} waitedMs=${q.get('waitedMs')}` : '') + (cdpNote ? ` (${cdpNote})` : '') + ` ua=${r.meta.ua}`);
if (invalid) { console.error('[run] INVALID: ' + invalid); if (!opt.allowInvalid) process.exit(4); }
process.exit(0);
