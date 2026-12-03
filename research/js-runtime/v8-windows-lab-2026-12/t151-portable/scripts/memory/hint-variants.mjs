import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name);
const lines = ['function plain() { return 1; }','function neverCalled() { return 3; }','plain();'];
writeFileSync(tmp('h.js'), ['//# allFunctionsCalledOnLoad', ...lines].join('\n'));
writeFileSync(tmp('h.mjs'), ['//# allFunctionsCalledOnLoad', ...lines].join('\n'));
writeFileSync(tmp('n.js'), lines.join('\n'));
writeFileSync(tmp('viavm.js'), `const vm=require('vm');const fs=require('fs');new vm.Script(fs.readFileSync(process.argv[2],'utf8'),{filename:'/tmp/inner.js'}).runInThisContext();`);
writeFileSync(tmp('viareq.js'), `require(process.argv[2]);`);
function ev(args, label) {
  execFileSync(process.execPath, ['--log-function-events',`--logfile=${tmp('fe.log')}`,'--no-logfile-per-isolate',...args]);
  const e={}; for (const l of readFileSync(tmp('fe.log'),'utf8').split('\n')) { const f=l.split(','); if (f[0]==='function' && ['plain','neverCalled'].includes(f[7])) (e[f[7]]??=[]).push(f[1]); }
  console.log(label.padEnd(34), 'plain:', e.plain?.join('>'), '| neverCalled:', e.neverCalled?.join('>')); rmSync(tmp('fe.log'));
}
ev([tmp('n.js')], 'CJS main, no hint');
ev([tmp('h.js')], 'CJS main, hint');
ev([tmp('viareq.js'),tmp('h.js')], 'require(hinted)');
ev([tmp('h.mjs')], 'ESM main, hint');
ev([tmp('viavm.js'),tmp('h.js')], 'vm.Script, hint');
ev([tmp('viavm.js'),tmp('n.js')], 'vm.Script, no hint');
