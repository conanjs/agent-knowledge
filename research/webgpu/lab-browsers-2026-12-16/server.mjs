// Lab server for knowledge/webgpu (TRACKER T-217), 2026-12-16.
// Usage: LAB_PROFILES=<empty scratch folder> [LAB_ONLY=mini|wave2] node server.mjs chrome edge firefox
// For each browser in turn: start it with a throw-away profile on http://127.0.0.1:<port>/index.html,
// kill only that instance's GPU process when the page asks (POST /crash), save what the page posts
// to out-<browser>.json, then end that instance and delete its profile.
import http from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const profilesRoot = process.env.LAB_PROFILES;
const only = process.env.LAB_ONLY ?? '';   // 'mini': the second, short run of C6 and C7; 'wave2': the probes W1-W11 for the two docs of 2026-12-16
if (!profilesRoot) throw new Error('set LAB_PROFILES to an empty scratch folder');

const BROWSERS = {
  chrome: {
    exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', image: 'chrome.exe', child: /--type=/,
    gpu: /--type=gpu-process/, args: (dir, url) => [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', url],
  },
  edge: {
    exe: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', image: 'msedge.exe', child: /--type=/,
    gpu: /--type=gpu-process/, args: (dir, url) => [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', url],
  },
  firefox: {
    exe: 'C:\\Program Files\\Mozilla Firefox\\firefox.exe', image: 'firefox.exe', child: /-contentproc/,
    gpu: /\bgpu"?\s*$/, args: (dir, url) => ['-no-remote', '-new-instance', '-profile', dir, url],
  },
};

const FIREFOX_PREFS = [
  'user_pref("browser.shell.checkDefaultBrowser", false);',
  'user_pref("browser.aboutwelcome.enabled", false);',
  'user_pref("trailhead.firstrun.didSeeAboutWelcome", true);',
  'user_pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);',
  'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
  'user_pref("browser.startup.homepage_override.mstone", "ignore");',
].join('\n');

function processes(image) {
  const ps = `Get-CimInstance Win32_Process -Filter "Name='${image}'" | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress`;
  const out = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', maxBuffer: 1 << 24 }).trim();
  if (!out) return [];
  const j = JSON.parse(out);
  return (Array.isArray(j) ? j : [j]).filter((p) => p.CommandLine);
}

// The instance's main process: a process of this image whose command line names our profile folder,
// that is not a child process, and whose parent is not another such process.
function mainProcess(b, dir) {
  const spec = BROWSERS[b];
  const ours = processes(spec.image).filter((p) => p.CommandLine.toLowerCase().includes(dir.toLowerCase()) && !spec.child.test(p.CommandLine));
  const ids = new Set(ours.map((p) => p.ProcessId));
  return ours.find((p) => !ids.has(p.ParentProcessId)) ?? ours[0] ?? null;
}

function killGpuProcess(b, dir) {
  const spec = BROWSERS[b];
  const main = mainProcess(b, dir);
  if (!main) return { error: 'main process not found' };
  const children = processes(spec.image).filter((p) => p.ParentProcessId === main.ProcessId);
  const gpu = children.find((p) => spec.gpu.test(p.CommandLine.trim()));
  if (!gpu) return { error: 'GPU process not found', main: main.ProcessId, children: children.map((p) => p.CommandLine.slice(-80)) };
  process.kill(gpu.ProcessId);
  return { killed: gpu.ProcessId, main: main.ProcessId, at: new Date().toISOString() };
}

function fileVersion(exe) {
  return execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Item '${exe}').VersionInfo.ProductVersion`], { encoding: 'utf8' }).trim();
}

const state = {};

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const b = url.searchParams.get('b');
  try {
    if (req.method === 'GET') {
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!['index.html', 'lab.js'].includes(name)) { res.writeHead(404).end(); return; }
      const body = await readFile(path.join(here, 'page', name));
      res.writeHead(200, { 'content-type': name.endsWith('.js') ? 'text/javascript' : 'text/html' }).end(body);
      return;
    }
    const s = state[b];
    if (!s) { res.writeHead(400).end('{}'); return; }
    const body = await readBody(req);
    let reply = { ok: true };
    if (url.pathname === '/result') s.phases[body.phase] = body.results;
    else if (url.pathname === '/crash') { reply = killGpuProcess(b, s.dir); s.crashes.push({ n: body.n, ...reply }); }
    else if (url.pathname === '/done') { s.done = true; s.resolveDone(); }
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply));
  } catch (e) {
    res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: String(e) }));
  }
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
console.log(`lab server on http://127.0.0.1:${port}`);

for (const b of process.argv.slice(2)) {
  const spec = BROWSERS[b];
  const dir = path.join(profilesRoot, b);
  await mkdir(dir, { recursive: true });
  if (b === 'firefox') await writeFile(path.join(dir, 'user.js'), FIREFOX_PREFS);
  let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });
  state[b] = { dir, phases: {}, crashes: [], done: false, resolveDone };
  const startedAt = new Date().toISOString();
  const pageUrl = `http://127.0.0.1:${port}/index.html?b=${b}${only ? `&only=${only}` : ''}`;
  const launcher = spawn(spec.exe, spec.args(dir, pageUrl), { stdio: 'ignore' });
  console.log(`${b}: started (pid ${launcher.pid})`);
  const timedOut = (await Promise.race([done.then(() => false), new Promise((r) => setTimeout(() => r(true), 180000))]));
  await new Promise((r) => setTimeout(r, 1500));
  const main = mainProcess(b, dir);
  const out = {
    browser: b, exe: spec.exe, fileVersion: fileVersion(spec.exe), startedAt, finishedAt: new Date().toISOString(),
    timedOut, crashes: state[b].crashes, phases: state[b].phases,
  };
  await writeFile(path.join(here, `out-${b}${only ? `-${only}` : ''}.json`), `${JSON.stringify(out, null, 2)}\n`);
  if (main) { try { execFileSync('taskkill', ['/PID', String(main.ProcessId), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ } }
  if (launcher.exitCode === null) { try { launcher.kill(); } catch { /* already gone */ } }
  for (let i = 0; i < 10; i += 1) {
    try { await rm(dir, { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 1000)); }
  }
  console.log(`${b}: ${timedOut ? 'TIMED OUT' : 'done'}; ${Object.keys(out.phases).join(', ')}`);
}
server.close();
