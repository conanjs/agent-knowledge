// require(esm) and CommonJS/ESM interop lab driver (T-127).
// Usage: node run-lab.mjs <label> [--work <dir>]. Uses the Node.js binary that runs it.
// fixtures/dual/packages is copied to node_modules in the work folder (node_modules is ignored by git).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2];
if (!label) throw new Error('usage: node run-lab.mjs <label> [--work <dir>]');
const wi = process.argv.indexOf('--work');
const WORK = wi > 0 ? path.resolve(process.argv[wi + 1]) : path.join(os.tmpdir(), `require-esm-lab-${label}`);
fs.rmSync(WORK, { recursive: true, force: true });
fs.cpSync(path.join(LAB, 'fixtures'), WORK, { recursive: true });
fs.renameSync(path.join(WORK, 'dual', 'packages'), path.join(WORK, 'dual', 'node_modules'));

const norm = (s) => {
  let out = s;
  const forms = new Set([WORK, WORK.replace(/\\/g, '/'), fs.realpathSync(WORK)]);
  for (const f of [...forms]) { forms.add(f[0].toLowerCase() + f.slice(1)); forms.add('file:///' + f.replace(/\\/g, '/').replace(/^\//, '')); }
  for (const f of [...forms].sort((a, b) => b.length - a.length)) out = out.split(f).join('<WORK>');
  return out.split(process.execPath).join('<node>').replace(/\(node:\d+\)/g, '(node:<pid>)');
};
const lines = [`# require(esm) lab: ${label}\nnode ${process.version} | v8 ${process.versions.v8} | ${process.platform} ${process.arch} | ${os.release()}\nrun at ${new Date().toISOString()} (UTC)\n`];
function run(id, dir, args) {
  const r = spawnSync(process.execPath, args, { cwd: path.join(WORK, dir), encoding: 'utf8', timeout: 30000 });
  lines.push(`## ${id}\n$ node ${args.join(' ')}   (cwd ${dir}/)\nexit: ${r.status}\n--- stdout\n${norm(r.stdout).trimEnd()}\n--- stderr\n${norm(r.stderr).trimEnd()}\n`);
}
run('r01-namespace-shape', 'ns', ['main.cjs']);
run('r02-tla-caught', 'tla', ['main.cjs']);
run('r03-tla-uncaught', 'tla', ['uncaught.cjs']);
run('r04-tla-print-required-tla', 'tla', ['--experimental-print-required-tla', 'uncaught.cjs']);
run('r05-tla-require-after-import', 'tla', ['after-import.cjs']);
run('r06-module-exports-string', 'mexp', ['main.cjs']);
run('r07-module-exports-string-import', 'mexp', ['main.mjs']);
run('r08-dual-package', 'dual', ['main.mjs']);
run('r09-features-default', 'flag', ['main.cjs']);
run('r10-features-no-require-module', 'flag', ['--no-require-module', 'main.cjs']);
run('r11-old-flag-name', 'flag', ['--no-experimental-require-module', 'main.cjs']);
run('r12-trace-require-module', 'flag', ['--trace-require-module=all', 'main.cjs']);
run('r13-import-commonjs', 'cjsimport', ['main.mjs']);
run('r14-syntax-detection', 'detect', ['main.cjs']);
run('r15-cycle', 'cycle', ['main.cjs']);
const outDir = path.join(LAB, 'out', label);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'results.txt'), lines.join('\n'));
console.log('wrote', path.relative(LAB, path.join(outDir, 'results.txt')));
