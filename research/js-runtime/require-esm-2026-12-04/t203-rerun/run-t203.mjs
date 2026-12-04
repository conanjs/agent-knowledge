// T-203 re-run of the require(esm) lab's dual-package case on older Node.js lines (2026-12-04).
// Usage (inside a node:<version>-bookworm-slim container): node run-t203.mjs <label> [--work <dir>]
// Copies ../fixtures/dual/packages to <work>/node_modules and ./consumers/* to <work>, runs each case with the
// binary that runs this script, and writes out/<label>/results.txt (command, exit code, stdout, stderr).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LAB = path.dirname(HERE);
const label = process.argv[2];
if (!label) throw new Error('usage: node run-t203.mjs <label> [--work <dir>]');
const wi = process.argv.indexOf('--work');
const WORK = wi > 0 ? path.resolve(process.argv[wi + 1]) : path.join(os.tmpdir(), `require-esm-t203-${label}`);
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });
fs.cpSync(path.join(LAB, 'fixtures', 'dual', 'packages'), path.join(WORK, 'node_modules'), { recursive: true });
for (const f of fs.readdirSync(path.join(HERE, 'consumers'))) fs.copyFileSync(path.join(HERE, 'consumers', f), path.join(WORK, f));

const norm = (s) => {
  let out = s;
  for (const f of [WORK, fs.realpathSync(WORK)].sort((a, b) => b.length - a.length)) out = out.split('file://' + f).join('<WORK>').split(f).join('<WORK>');
  return out.split(process.execPath).join('<node>').replace(/\(node:\d+\)/g, '(node:<pid>)');
};
const lines = [`# require(esm) T-203 re-run: ${label}\nnode ${process.version} | v8 ${process.versions.v8} | ${process.platform} ${process.arch} | kernel ${os.release()}\nrun at ${new Date().toISOString()} (UTC)\nwork folder: ${WORK} (shown as <WORK>)\n`];
function run(id, args) {
  const r = spawnSync(process.execPath, args, { cwd: WORK, encoding: 'utf8', timeout: 30000 });
  lines.push(`## ${id}\n$ node ${args.join(' ')}   (cwd <WORK>)\nexit: ${r.status}${r.signal ? ' signal ' + r.signal : ''}\n--- stdout\n${norm(r.stdout ?? '').trimEnd()}\n--- stderr\n${norm(r.stderr ?? '').trimEnd()}\n`);
}
run('t01-cjs-consumer', ['both.cjs']);
run('t02-esm-consumer-static', ['esm-static.mjs']);
run('t03-cjs-consumer-experimental-flag', ['--experimental-require-module', 'both.cjs']);
const outDir = path.join(HERE, 'out', label);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'results.txt'), lines.join('\n'));
console.log('wrote', path.relative(HERE, path.join(outDir, 'results.txt')));
