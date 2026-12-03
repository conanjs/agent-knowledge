// Permission-model lab driver (T-126). Usage: node run-lab.mjs <label> [--work <dir>]
// Runs every case with the Node.js binary that runs this script and writes out/<label>/results.txt.
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2];
if (!label) throw new Error('usage: node run-lab.mjs <label> [--work <dir>]');
const wi = process.argv.indexOf('--work');
const WORK = wi > 0 ? path.resolve(process.argv[wi + 1]) : path.join(os.tmpdir(), `perm-lab-${label}`);
const NODE = process.execPath;
const isWin = process.platform === 'win32';

fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(path.join(WORK, 'app'), { recursive: true });
for (const f of fs.readdirSync(path.join(LAB, 'cases'))) fs.copyFileSync(path.join(LAB, 'cases', f), path.join(WORK, 'app', f));
fs.mkdirSync(path.join(WORK, 'granted'));
fs.mkdirSync(path.join(WORK, 'secret'));
fs.writeFileSync(path.join(WORK, 'granted', 'inside.txt'), 'granted file\n');
fs.writeFileSync(path.join(WORK, 'secret', 'secret.txt'), 'secret outside the grant\n');
fs.writeFileSync(path.join(WORK, 'secret', 'app.env'), 'LAB_SECRET=from-env-file\n');
const setupNotes = [];
spawnSync(NODE, ['-e', "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1]);d.exec('create table t(v text)');d.prepare('insert into t values (?)').run('row outside the grant');d.close()", path.join(WORK, 'secret', 'data.db')]);
for (const [name, target, type] of [
  ['link-abs', path.join(WORK, 'secret', 'secret.txt'), 'file'],
  ['link-rel', path.join('..', 'secret', 'secret.txt'), 'file'],
  ['dirlink', path.join(WORK, 'secret'), isWin ? 'junction' : 'dir'],
]) {
  try { fs.symlinkSync(target, path.join(WORK, 'granted', name), type); setupNotes.push(`symlink granted/${name} -> ${target} (${type}): created`); }
  catch (e) { setupNotes.push(`symlink granted/${name} -> ${target} (${type}): ${e.code}`); }
}
// A local package with a bin, installed from a folder (no registry access).
const src = path.join(WORK, 'hello-src');
fs.mkdirSync(src);
fs.writeFileSync(path.join(src, 'package.json'), JSON.stringify({ name: 'hello-bin', version: '1.0.0', bin: { 'hello-bin': 'cli.js' } }));
fs.copyFileSync(path.join(LAB, 'cases', 'npx-cli.js'), path.join(src, 'cli.js'));
fs.copyFileSync(path.join(LAB, 'cases', 'npx-lib.js'), path.join(src, 'lib.js'));
const proj = path.join(WORK, 'npxproj');
fs.mkdirSync(proj);
fs.writeFileSync(path.join(proj, 'package.json'), JSON.stringify({ name: 'npxproj', version: '1.0.0', private: true }));
const npmDir = isWin ? path.join(path.dirname(NODE), 'node_modules', 'npm') : path.join(path.dirname(NODE), '..', 'lib', 'node_modules', 'npm');
const npmCli = path.join(npmDir, 'bin', 'npm-cli.js');
const npxCli = path.join(npmDir, 'bin', 'npx-cli.js');
const npmEnv = { ...process.env, npm_config_cache: path.join(WORK, 'npm-cache'), npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false' };
const inst = spawnSync(NODE, [npmCli, 'install', '--offline', '--no-audit', '--no-fund', '../hello-src'], { cwd: proj, env: npmEnv, encoding: 'utf8' });
setupNotes.push(`npm install --offline ../hello-src: exit ${inst.status}`);

const norm = (s) => {
  let out = s;
  const forms = new Set([WORK, WORK.replace(/\\/g, '/'), WORK.replace(/\\/g, '\\\\'), fs.realpathSync(WORK)]);
  if (isWin) for (const f of [...forms]) forms.add(f[0].toLowerCase() + f.slice(1));
  for (const f of [...forms].sort((a, b) => b.length - a.length)) out = out.split(f).join('<WORK>');
  for (const f of [NODE, NODE.replace(/\\/g, '/')]) out = out.split(f).join('<node>');
  return out.replace(/\(node:\d+\)/g, '(node:<pid>)').replace(/\/tmp\/node-[^\s]*/g, '<tmp>').replace(/ws:\/\/127\.0\.0\.1:\d+\/[0-9a-f-]+/g, 'ws://127.0.0.1:<port>/<uuid>');
};

const lines = [];
const header = `# Permission-model lab: ${label}\nnode ${process.version} | v8 ${process.versions.v8} | uv ${process.versions.uv} | ${process.platform} ${process.arch} | ${os.release()}\nrun at ${new Date().toISOString()}\n\nSetup:\n${setupNotes.map((n) => '- ' + norm(n)).join('\n')}\n`;
lines.push(header);

function run(id, args, opts = {}) {
  const r = spawnSync(opts.exe ?? NODE, args, { cwd: opts.cwd ?? WORK, env: opts.env ?? process.env, encoding: 'utf8', timeout: 30000 });
  const shown = (opts.exe ? '' : 'node ') + args.map((a) => (/[\s*]/.test(a) ? `'${a}'` : a)).join(' ');
  lines.push(`## ${id}\n$ ${norm(shown)}${opts.cwd ? `   (cwd ${norm(opts.cwd)})` : ''}\nexit: ${r.status}${r.signal ? ' signal ' + r.signal : ''}\n--- stdout\n${norm(r.stdout ?? '').trimEnd()}\n--- stderr\n${norm(r.stderr ?? '').trimEnd()}\n`);
  return r;
}

const S = path.join('secret', 'secret.txt');
run('c00-no-flag', ['app/read.js', S]);
run('c01-denied-read', ['--permission', 'app/read.js', S]);
run('c02-granted-read', ['--permission', '--allow-fs-read=granted', 'app/read.js', 'granted/inside.txt', S]);
run('c03-has-scopes', ['--permission', '--allow-fs-read=granted', 'app/has.js']);
run('c04-audit-with-subscriber', ['--permission-audit', 'app/audit.js']);
run('c05-audit-no-subscriber', ['--permission-audit', 'app/read.js', S]);
run('c06-permission-and-audit', ['--permission', '--permission-audit', 'app/read.js', S]);
run('c06b-audit-and-permission', ['--permission-audit', '--permission', 'app/read.js', S]);
run('c06c-audit-has-publishes', ['--permission-audit', 'app/audit-has.js']);
run('c07-symlinks-in-grant', ['--permission', '--allow-fs-read=granted', 'app/read.js', 'granted/link-abs', 'granted/link-rel', 'granted/dirlink/secret.txt']);
run('c08-worker-default', ['--permission', '--allow-worker', '--allow-fs-read=granted', 'app/worker.js', 'default']);
run('c09-worker-execArgv-empty', ['--permission', '--allow-worker', '--allow-fs-read=granted', 'app/worker.js', 'empty']);
run('c10-worker-execArgv-explicit', ['--permission', '--allow-worker', '--allow-fs-read=granted', 'app/worker.js', 'explicit']);
run('c11-worker-not-allowed', ['--permission', '--allow-fs-read=granted', 'app/worker.js', 'default']);
run('c12-drop-exact-grant', ['--permission', '--allow-fs-read=granted', 'app/drop.js', 'granted']);
run('c13-drop-file-inside-grant', ['--permission', '--allow-fs-read=granted', 'app/drop.js', 'granted/inside.txt']);
run('c14-fd-ops', ['--permission', '--allow-fs-read=granted', '--allow-fs-write=granted', 'app/fdops.js']);
run('c15-env-file-outside-grant', ['--permission', '--env-file=secret/app.env', 'app/env.js']);
run('c16-child-process', ['--permission', '--allow-child-process', '--allow-fs-read=app', 'app/child.js']);
run('c17-net-loopback', ['--permission', 'app/net.js']);
run('c18-sqlite-outside-grant', ['--permission', 'app/sqlite.js', path.join('secret', 'data.db')]);

// c19: process._debugProcess against an unrestricted process of the same user.
const target = spawn(NODE, ['-e', 'setTimeout(() => {}, 8000)'], { stdio: ['ignore', 'ignore', 'pipe'] });
let targetErr = '';
target.stderr.on('data', (d) => { targetErr += d; });
await new Promise((r) => setTimeout(r, 500));
run('c19-inspector-and-debugProcess', ['--permission', 'app/inspector.js', String(target.pid)]);
await new Promise((r) => setTimeout(r, 1500));
target.kill();
await new Promise((r) => target.on('exit', r));
lines.push(`## c19b-target-process-stderr (target ran without --permission)\n${norm(targetErr).trimEnd() || '(empty)'}\n`);

// npx (npm exec) with --node-options, offline, on the local bin installed above.
run('c20-npx-baseline', [npxCli, '--offline', 'hello-bin'], { cwd: proj, env: npmEnv });
run('c21-npx-permission', [npxCli, '--offline', '--node-options=--permission', 'hello-bin'], { cwd: proj, env: npmEnv });
run('c22-npx-permission-allow-proj', [npxCli, '--offline', `--node-options=--permission --allow-fs-read=${WORK}`, 'hello-bin'], { cwd: proj, env: npmEnv });

const outDir = path.join(LAB, 'out', label);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'results.txt'), lines.join('\n'));
console.log(`wrote ${path.relative(LAB, path.join(outDir, 'results.txt'))}`);
