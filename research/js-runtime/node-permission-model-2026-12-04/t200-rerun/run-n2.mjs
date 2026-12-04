// T-200 lab L6, case N2 driver. Runs inside node:24.22.1-bookworm-slim:
//   node run-n2.mjs smoke   -> out/smoke.txt
//   node run-n2.mjs n2      -> out/n2-results.txt
// Each case is one `node` command run without a shell; output shows command, exit code, stdout, stderr.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NODE = process.execPath;
const LIBC = '/usr/lib/x86_64-linux-gnu/libc.so.6';
const stage = process.argv[2];
const lines = [`# T-200 L6 ${stage}`, `node ${process.version} | v8 ${process.versions.v8} | uv ${process.versions.uv} | ${process.platform} ${process.arch} | kernel ${os.release()} | uid ${process.getuid()}`, `run at ${new Date().toISOString()}`, ''];

function run(id, args) {
  const r = spawnSync(NODE, args, { cwd: HERE, encoding: 'utf8', timeout: 30000 });
  const shown = 'node ' + args.join(' ');
  lines.push(`## ${id}\n$ ${shown}\nexit: ${r.status}${r.signal ? ' signal ' + r.signal : ''}\n--- stdout\n${(r.stdout ?? '').trimEnd()}\n--- stderr\n${(r.stderr ?? '').trimEnd().replace(/\(node:\d+\)/g, '(node:<pid>)')}\n`);
}

if (stage === 'smoke') {
  run('smoke-version', ['-v']);
  run('smoke-libc', ['-e', `const fs=require('node:fs');const p=${JSON.stringify(LIBC)};console.log(p, '->', fs.realpathSync(p), fs.statSync(p).size, 'bytes');console.log('glibc', process.report.getReport().header.glibcVersionRuntime)`]);
  run('smoke-flags', ['--permission-audit', '--allow-addons', '-e', 'console.log("flags accepted; process.permission present:", process.permission !== undefined)']);
} else if (stage === 'n2') {
  const C = path.join('cases', 'dlopen.js');
  run('n2a-no-flags', [C, LIBC]);
  run('n2b-permission', ['--permission', C, LIBC]);
  run('n2c-permission-audit', ['--permission-audit', C, LIBC]);
  run('n2d-permission-audit-allow-addons', ['--permission-audit', '--allow-addons', C, LIBC]);
} else {
  throw new Error('usage: node run-n2.mjs smoke|n2');
}
const out = path.join(HERE, 'out', stage === 'smoke' ? 'smoke.txt' : 'n2-results.txt');
fs.writeFileSync(out, lines.join('\n'));
console.log(`wrote ${path.relative(HERE, out)}`);
