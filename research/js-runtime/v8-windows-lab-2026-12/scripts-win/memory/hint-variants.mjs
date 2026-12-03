import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, rmSync } from 'node:fs';
const lines = ['function plain() { return 1; }','function neverCalled() { return 3; }','plain();'];
writeFileSync('D:/Company/labs-windows/js/tmp/h.js', ['//# allFunctionsCalledOnLoad', ...lines].join('\n'));
writeFileSync('D:/Company/labs-windows/js/tmp/h.mjs', ['//# allFunctionsCalledOnLoad', ...lines].join('\n'));
writeFileSync('D:/Company/labs-windows/js/tmp/n.js', lines.join('\n'));
writeFileSync('D:/Company/labs-windows/js/tmp/viavm.js', `const vm=require('vm');const fs=require('fs');new vm.Script(fs.readFileSync(process.argv[2],'utf8'),{filename:'D:/Company/labs-windows/js/tmp/inner.js'}).runInThisContext();`);
writeFileSync('D:/Company/labs-windows/js/tmp/viareq.js', `require(process.argv[2]);`);
function ev(args, label) {
  execFileSync(process.execPath, ['--log-function-events','--logfile=D:/Company/labs-windows/js/tmp/fe.log','--no-logfile-per-isolate',...args]);
  const e={}; for (const l of readFileSync('D:/Company/labs-windows/js/tmp/fe.log','utf8').split('\n')) { const f=l.split(','); if (f[0]==='function' && ['plain','neverCalled'].includes(f[7])) (e[f[7]]??=[]).push(f[1]); }
  console.log(label.padEnd(34), 'plain:', e.plain?.join('>'), '| neverCalled:', e.neverCalled?.join('>')); rmSync('D:/Company/labs-windows/js/tmp/fe.log');
}
ev(['D:/Company/labs-windows/js/tmp/n.js'], 'CJS main, no hint');
ev(['D:/Company/labs-windows/js/tmp/h.js'], 'CJS main, hint');
ev(['D:/Company/labs-windows/js/tmp/viareq.js','D:/Company/labs-windows/js/tmp/h.js'], 'require(hinted)');
ev(['D:/Company/labs-windows/js/tmp/h.mjs'], 'ESM main, hint');
ev(['D:/Company/labs-windows/js/tmp/viavm.js','D:/Company/labs-windows/js/tmp/h.js'], 'vm.Script, hint');
ev(['D:/Company/labs-windows/js/tmp/viavm.js','D:/Company/labs-windows/js/tmp/n.js'], 'vm.Script, no hint');
