#!/usr/bin/env node
// ff-run.mjs (area download-browser): run one download case (env DLB_CASE, as case.sh sets it) in HEADLESS Firefox, for the two
// Firefox cases that tools/browser-run.mjs cannot set up (added 2026-12-03 11:50):
//   --download-dir=DIR   a browser-saved download (<a download>, page variants download-attr and download-attr-blocked): the
//                        throwaway profile's user.js saves into DIR without asking; the runner polls DIR and answers the page's
//                        GET /dl/wait when the file has its full size and no ".part" file is left; DIR is emptied after the run.
//   --https              the page and the bodies over HTTPS with the lab certificate (certs/cert.pem); trusted only for this
//                        127.0.0.1:<port> through the profile's cert_override.txt (format of FIREFOX_161_0_RELEASE
//                        security/manager/ssl/nsCertOverrideService.cpp: "host:port \t OID.2.16.840.1.101.3.4.2.1 \t
//                        SHA-256 fingerprint \t"); nothing outside the throwaway profile is changed.
// The prefs are those of tools/browser-run.mjs (including privacy.reduceTimerPrecision=false). stdout: the page's JSON line.
// It does not take the lab lock: run it through tools/quiet.sh or tools/timed.sh. Throwaway profile, 127.0.0.1 only.
//
// WINDOWS COPY (tracker T-168, the rest; 2026-12-03) of download-browser/ff-run.mjs for Windows 11 x64. Changes, all marked
// "Windows:":
//   - FIREFOX: the Windows install; -wait-for-browser so that the launcher process stays the parent of the browser process
//     (as in windows/tools/browser-run.mjs); spawned with windowsHide (headless only);
//   - paths: HERE and LAB_ROOT from fileURLToPath (LAB_ROOT is two levels up from windows/tools/); routes.mjs imported from the
//     lab's download-browser/ folder; certs/ read from the lab folder; the throwaway folder is %TEMP%\r1203-t168b-ff-*;
//   - shutdown: the whole process tree is ended (taskkill /T /F), then every firefox.exe whose command line names this run's
//     profile folder, then the profile folder and the download folder's files are deleted with retries; the [ff-run] line
//     reports "stragglers killed=N profile removed=…".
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
const FIREFOX = 'C:\\Program Files\\Mozilla Firefox\\firefox.exe';   // Windows: install path
const opt = { https: false, downloadDir: null, wait: 60000 };
for (const a of process.argv.slice(2)) {
  if (a === '--https') opt.https = true;
  else if (a.startsWith('--download-dir=')) opt.downloadDir = path.resolve(a.slice(15));
  else if (a.startsWith('--wait=')) opt.wait = Number(a.slice(7));
  else if (a === '--no-override') opt.noOverride = true;   // control: HTTPS without the cert_override.txt entry (expect no result)
}
const CASE = JSON.parse(process.env.DLB_CASE || '{}');
const routes = await import(pathToFileURL(path.join(LAB_ROOT, 'download-browser', 'routes.mjs')).href);   // Windows

const pageHtml = `<!doctype html><meta charset="utf-8"><title>dlb firefox page</title>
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
const certPem = fs.readFileSync(path.join(LAB_ROOT, 'certs', 'cert.pem'));
const server = opt.https ? https.createServer({ cert: certPem, key: fs.readFileSync(path.join(LAB_ROOT, 'certs', 'key.pem')) }, handler) : http.createServer(handler);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `${opt.https ? 'https' : 'http'}://127.0.0.1:${port}`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r1203-t168b-ff-'));   // Windows: a prefix the pass's cleanup knows
const prof = path.join(dir, 'profile'); fs.mkdirSync(prof);
const prefs = { 'browser.shell.checkDefaultBrowser': false, 'browser.aboutwelcome.enabled': false, 'browser.startup.homepage_override.mstone': 'ignore',
  'datareporting.policy.dataSubmissionEnabled': false, 'datareporting.healthreport.uploadEnabled': false, 'toolkit.telemetry.enabled': false,
  'toolkit.telemetry.unified': false, 'toolkit.telemetry.reportingpolicy.firstRun': false, 'app.update.auto': false, 'app.update.enabled': false,
  'browser.tabs.warnOnClose': false, 'browser.sessionstore.resume_from_crash': false, 'extensions.update.enabled': false,
  'browser.newtabpage.enabled': false, 'browser.startup.page': 0, 'app.normandy.enabled': false, 'network.captive-portal-service.enabled': false,
  'network.connectivity-service.enabled': false, 'browser.safebrowsing.malware.enabled': false, 'browser.safebrowsing.phishing.enabled': false,
  'privacy.reduceTimerPrecision': false, 'privacy.resistFingerprinting': false };
if (opt.downloadDir) {
  fs.mkdirSync(opt.downloadDir, { recursive: true });
  Object.assign(prefs, { 'browser.download.folderList': 2, 'browser.download.dir': opt.downloadDir, 'browser.download.useDownloadDir': true,
    'browser.download.always_ask_before_handling_new_types': false, 'browser.helperApps.neverAsk.saveToDisk': 'application/octet-stream',
    'browser.download.alwaysOpenPanel': false, 'browser.download.manager.showWhenStarting': false, 'browser.download.start_downloads_in_tmp_dir': false });
}
fs.writeFileSync(path.join(prof, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
if (opt.https && !opt.noOverride) {
  const fp = new crypto.X509Certificate(certPem).fingerprint256;   // "AB:CD:…", the form nsIX509Cert.sha256Fingerprint has
  fs.writeFileSync(path.join(prof, 'cert_override.txt'), '# PSM Certificate Override Settings file\n# This is a generated file!  Do not edit.\n' +
    `127.0.0.1:${port}\tOID.2.16.840.1.101.3.4.2.1\t${fp}\t\n`);
}

// download watcher: full-size file and no ".part" file = completed
globalThis.__dlbDone = new Map();
let watch = null;
if (opt.downloadDir) {
  const want = routes.parseSize(CASE.size); let t0 = null; const samples = [];
  watch = setInterval(() => {
    let files = []; try { files = fs.readdirSync(opt.downloadDir); } catch { return; }
    if (!files.length) return;
    if (t0 === null) t0 = performance.now();
    let bytes = 0; let part = false; let full = false;
    for (const f of files) {
      let st; try { st = fs.statSync(path.join(opt.downloadDir, f)); } catch { continue; }
      if (f.endsWith('.part')) { part = true; bytes = Math.max(bytes, st.size); } else { bytes = Math.max(bytes, st.size); if (st.size === want) full = true; }
    }
    const t = performance.now() - t0;
    if (!samples.length || t - samples[samples.length - 1][0] >= 50) samples.push([Math.round(t), bytes]);
    if (full && !part && !globalThis.__dlbDone.has('*')) {
      samples.push([Math.round(t), bytes]);
      globalThis.__dlbDone.set('*', { state: 'completed', receivedBytes: bytes, browserMs: Math.round(t * 10) / 10, progressEvents: samples.length,
        timeline: samples.filter((x, i, a) => a.length <= 40 || i % Math.ceil(a.length / 40) === 0 || i === a.length - 1), files });
    }
  }, 5);
}

// Windows: -wait-for-browser, windowsHide (headless)
const child = spawn(FIREFOX, ['--no-remote', '-wait-for-browser', '--profile', prof, '--headless', '--new-window', `${base}/page`], { stdio: 'ignore', windowsHide: true });
const timer = setTimeout(() => resolveResult(null), opt.wait);
const r = await result; clearTimeout(timer);
if (watch) clearInterval(watch);
// Windows: end the process tree, then any firefox.exe whose command line names this run's profile folder
try { spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true }); } catch { /* gone */ }
const ps = `Get-CimInstance Win32_Process -Filter "Name='firefox.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(dir)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }`;
const killed = ((spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true }).stdout || '').trim().split(/\s+/).filter(Boolean)).length;
await new Promise((res) => setTimeout(res, 900));
server.close();
if (opt.downloadDir) for (const f of fs.readdirSync(opt.downloadDir)) { try { fs.rmSync(path.join(opt.downloadDir, f), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } catch { /* reported below */ } }
let removed = false;
try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); removed = !fs.existsSync(dir); } catch { /* reported below */ }
const dlLeft = opt.downloadDir ? fs.readdirSync(opt.downloadDir).length : 0;
if (!r) { console.error(`[ff-run] no result within ${opt.wait} ms; stragglers killed=${killed} profile removed=${removed}`); process.exit(1); }
process.stdout.write(r.out + '\n');
console.error(`[ff-run] https=${opt.https} download=${!!opt.downloadDir} base=${base} stragglers killed=${killed} profile removed=${removed}` + (opt.downloadDir ? ` download files left=${dlLeft}` : '') + ` ua=${r.ua}`);
process.exit(0);
