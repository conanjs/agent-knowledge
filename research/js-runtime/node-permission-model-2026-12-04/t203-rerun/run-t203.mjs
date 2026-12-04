// T-203 re-run of the permission-model lab (2026-12-04). Runs inside node:24.22.1-bookworm-slim:
//   node run-t203.mjs smoke  [--work <dir>] -> out/smoke.txt
//   node run-t203.mjs grants [--work <dir>] -> out/grants-results.txt   (claim 1: c04's audit messages as enforce-mode grants)
//   node run-t203.mjs npx    [--work <dir>] -> out/npx-results.txt      (claim 2: npx local bin with the project folder granted)
// The work folder is built like ../run-lab.mjs builds it (app/ = ../cases, secret/, hello-bin), plus a second
// project whose hello-bin is installed from a tarball (a copy) instead of from a folder (a symbolic link).
// Each case is one command run without a shell; the output shows command, exit code, stdout and stderr.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LAB = path.dirname(HERE);
const stage = process.argv[2];
const wi = process.argv.indexOf('--work');
const WORK = wi > 0 ? path.resolve(process.argv[wi + 1]) : path.join(os.tmpdir(), `perm-t203-${stage}`);
const NODE = process.execPath;
if (!['smoke', 'grants', 'npx'].includes(stage)) throw new Error('usage: node run-t203.mjs smoke|grants|npx [--work <dir>]');

// Work folder, as in ../run-lab.mjs (only the parts these cases use).
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(path.join(WORK, 'app'), { recursive: true });
for (const f of fs.readdirSync(path.join(LAB, 'cases'))) fs.copyFileSync(path.join(LAB, 'cases', f), path.join(WORK, 'app', f));
fs.mkdirSync(path.join(WORK, 'secret'));
fs.writeFileSync(path.join(WORK, 'secret', 'secret.txt'), 'secret outside the grant\n');
const setupNotes = [];
const src = path.join(WORK, 'hello-src');
fs.mkdirSync(src);
fs.writeFileSync(path.join(src, 'package.json'), JSON.stringify({ name: 'hello-bin', version: '1.0.0', bin: { 'hello-bin': 'cli.js' } }));
fs.copyFileSync(path.join(LAB, 'cases', 'npx-cli.js'), path.join(src, 'cli.js'));
fs.copyFileSync(path.join(LAB, 'cases', 'npx-lib.js'), path.join(src, 'lib.js'));
fs.chmodSync(path.join(src, 'cli.js'), 0o755);
const npmDir = path.join(path.dirname(NODE), '..', 'lib', 'node_modules', 'npm');
const npmCli = path.join(npmDir, 'bin', 'npm-cli.js');
const npxCli = path.join(npmDir, 'bin', 'npx-cli.js');
const npmEnv = { ...process.env, npm_config_cache: path.join(WORK, 'npm-cache'), npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false' };
// Project 1, as in the original lab: hello-bin installed from the folder (npm links it).
const proj = path.join(WORK, 'npxproj');
// Project 2: hello-bin installed from a tarball made by `npm pack` (npm copies it into node_modules).
const projTgz = path.join(WORK, 'npxproj-tgz');
if (stage !== 'grants') {
  for (const p of [proj, projTgz]) {
    fs.mkdirSync(p);
    fs.writeFileSync(path.join(p, 'package.json'), JSON.stringify({ name: path.basename(p), version: '1.0.0', private: true }));
  }
  const i1 = spawnSync(NODE, [npmCli, 'install', '--offline', '--no-audit', '--no-fund', '../hello-src'], { cwd: proj, env: npmEnv, encoding: 'utf8' });
  setupNotes.push(`npxproj: npm install --offline ../hello-src: exit ${i1.status}`);
  const pk = spawnSync(NODE, [npmCli, 'pack', '--offline', '--pack-destination', WORK], { cwd: src, env: npmEnv, encoding: 'utf8' });
  setupNotes.push(`hello-src: npm pack --offline: exit ${pk.status}, stdout ${JSON.stringify((pk.stdout ?? '').trim())}`);
  const i2 = spawnSync(NODE, [npmCli, 'install', '--offline', '--no-audit', '--no-fund', '../hello-bin-1.0.0.tgz'], { cwd: projTgz, env: npmEnv, encoding: 'utf8' });
  setupNotes.push(`npxproj-tgz: npm install --offline ../hello-bin-1.0.0.tgz: exit ${i2.status}`);
  for (const p of [proj, projTgz]) {
    for (const rel of [path.join('node_modules', 'hello-bin'), path.join('node_modules', '.bin', 'hello-bin')]) {
      const f = path.join(p, rel);
      const st = fs.lstatSync(f, { throwIfNoEntry: false });
      setupNotes.push(`${path.basename(p)}/${rel}: ${!st ? 'missing' : st.isSymbolicLink() ? `symbolic link -> ${fs.readlinkSync(f)} (realpath ${fs.realpathSync(f)})` : st.isDirectory() ? 'directory (not a link)' : 'file (not a link)'}`);
    }
  }
}

const norm = (s) => {
  let out = s;
  for (const f of [WORK, fs.realpathSync(WORK)].sort((a, b) => b.length - a.length)) out = out.split(f).join('<WORK>');
  return out.split(NODE).join('<node>').replace(/\(node:\d+\)/g, '(node:<pid>)');
};
const lines = [`# T-203 permission-model re-run: ${stage}\nnode ${process.version} | v8 ${process.versions.v8} | uv ${process.versions.uv} | ${process.platform} ${process.arch} | kernel ${os.release()} | uid ${process.getuid()}\nrun at ${new Date().toISOString()} (UTC)\nwork folder: ${WORK} (shown as <WORK>)\n\nSetup:\n${setupNotes.map((n) => '- ' + norm(n)).join('\n') || '- (work folder with app/ and secret/ only)'}\n`];

function run(id, args, opts = {}) {
  const r = spawnSync(NODE, args, { cwd: opts.cwd ?? WORK, env: opts.env ?? process.env, encoding: 'utf8', timeout: 60000 });
  const shown = 'node ' + args.map((a) => (/[\s*]/.test(a) ? `'${a}'` : a)).join(' ');
  lines.push(`## ${id}\n$ ${norm(shown)}   (cwd ${norm(opts.cwd ?? WORK)})\nexit: ${r.status}${r.signal ? ' signal ' + r.signal : ''}\n--- stdout\n${norm(r.stdout ?? '').trimEnd()}\n--- stderr\n${norm(r.stderr ?? '').trimEnd()}\n`);
}

const A = path.join('app', 'audit.js');
if (stage === 'smoke') {
  run('s01-version', ['-p', 'process.version + " npm " + require(process.argv[1]).version', path.join(npmDir, 'package.json')]);
  run('s02-flags-accepted', ['--permission', '--allow-fs-read=secret', '--allow-child-process', '--allow-worker', '-e', 'console.log("flags accepted; has(child):", process.permission.has("child"), "has(worker):", process.permission.has("worker"))']);
  run('s03-npx-baseline', [npxCli, '--offline', 'hello-bin'], { cwd: proj, env: npmEnv });
} else if (stage === 'grants') {
  // Claim 1. g01 repeats the original c04 (audit mode) in this run; g02 is the claim's grant set in enforce mode.
  run('g01-c04-audit-repeat', ['--permission-audit', A]);
  run('g02-enforce-claim-grants', ['--permission', '--allow-fs-read=secret', '--allow-child-process', '--allow-worker', A]);
  run('g03-enforce-claim-grants-plus-app', ['--permission', '--allow-fs-read=secret', '--allow-fs-read=app', '--allow-child-process', '--allow-worker', A]);
  // Controls: no grant, then each of the three grants left out in turn.
  run('g04-enforce-no-grants', ['--permission', A]);
  run('g05-enforce-without-fs-read', ['--permission', '--allow-child-process', '--allow-worker', A]);
  run('g06-enforce-without-child', ['--permission', '--allow-fs-read=secret', '--allow-worker', A]);
  run('g07-enforce-without-worker', ['--permission', '--allow-fs-read=secret', '--allow-child-process', A]);
} else {
  // Claim 2. The claim's command: grant only the project folder.
  run('n01-npx-baseline-link', [npxCli, '--offline', 'hello-bin'], { cwd: proj, env: npmEnv });
  run('n02-npx-grant-project-link', [npxCli, '--offline', `--node-options=--permission --allow-fs-read=${proj}`, 'hello-bin'], { cwd: proj, env: npmEnv });
  run('n03-npx-baseline-tgz', [npxCli, '--offline', 'hello-bin'], { cwd: projTgz, env: npmEnv });
  run('n04-npx-grant-project-tgz', [npxCli, '--offline', `--node-options=--permission --allow-fs-read=${projTgz}`, 'hello-bin'], { cwd: projTgz, env: npmEnv });
  run('n05-npx-grant-project-and-link-target', [npxCli, '--offline', `--node-options=--permission --allow-fs-read=${proj} --allow-fs-read=${src}`, 'hello-bin'], { cwd: proj, env: npmEnv });
  run('n06-npx-no-grant-tgz', [npxCli, '--offline', '--node-options=--permission', 'hello-bin'], { cwd: projTgz, env: npmEnv });
}
const out = path.join(HERE, 'out', stage === 'smoke' ? 'smoke.txt' : `${stage}-results.txt`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, lines.join('\n'));
console.log(`wrote ${path.relative(HERE, out)}`);
