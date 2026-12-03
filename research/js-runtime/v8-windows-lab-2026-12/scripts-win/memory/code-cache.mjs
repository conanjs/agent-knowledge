// vm.Script code cache: produce it, accept it, and get it rejected; then time compile + run with and without it.
// Each timed row: one warm-up, then 9 fresh processes; median printed.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const N = 3000;
const body = (i) => Array.from({ length: 20 }, (_, k) => `  x = (x * ${k + 3} + ${i}) % 1000003;`).join('\n');
const defs = Array.from({ length: N }, (_, i) => `function f${i}(x) {\n${body(i)}\n  return x;\n}`).join('\n');
const calls = Array.from({ length: N }, (_, i) => `s += f${i}(${i});`).join('\n');
writeFileSync('D:/Company/labs-windows/js/tmp/app.js', `${defs}\nvar s = 0;\n${calls}\n`);
writeFileSync('D:/Company/labs-windows/js/tmp/cc-child.mjs', `
import vm from 'node:vm';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const [mode, cacheFile, srcFile] = process.argv.slice(2);
const src = readFileSync(srcFile, 'utf8');
const cachedData = mode === 'use' && existsSync(cacheFile) ? readFileSync(cacheFile) : undefined;
const t0 = performance.now();
const script = new vm.Script(src, { filename: 'app.js', cachedData });
script.runInThisContext();
const ms = performance.now() - t0;
if (mode === 'make-before-run') writeFileSync(cacheFile, new vm.Script(src, { filename: 'app2.js' }).createCachedData());
if (mode === 'make-after-run') writeFileSync(cacheFile, script.createCachedData());
console.log(JSON.stringify({ ms, rejected: script.cachedDataRejected, bytes: cachedData?.length }));
`);
const child = (flags, ...args) => JSON.parse(execFileSync(process.execPath, [...flags, 'D:/Company/labs-windows/js/tmp/cc-child.mjs', ...args], { encoding: 'utf8' }));
child([], 'make-before-run', 'D:/Company/labs-windows/js/tmp/before.cache', 'D:/Company/labs-windows/js/tmp/app.js');
child([], 'make-after-run', 'D:/Company/labs-windows/js/tmp/after.cache', 'D:/Company/labs-windows/js/tmp/app.js');
const r1 = child([], 'use', 'D:/Company/labs-windows/js/tmp/after.cache', 'D:/Company/labs-windows/js/tmp/app.js');
console.log(`same source, same flags:   cachedDataRejected=${r1.rejected} (cache ${r1.bytes} bytes)`);
writeFileSync('D:/Company/labs-windows/js/tmp/app-edited.js', `${defs}\nvar s = 1;\n${calls}\n`);
const r2 = child([], 'use', 'D:/Company/labs-windows/js/tmp/after.cache', 'D:/Company/labs-windows/js/tmp/app-edited.js');
console.log(`one character changed:     cachedDataRejected=${r2.rejected} (same length)`);
writeFileSync('D:/Company/labs-windows/js/tmp/app-longer.js', `${defs}\nvar s = 10;\n${calls}\n`);
const r2b = child([], 'use', 'D:/Company/labs-windows/js/tmp/after.cache', 'D:/Company/labs-windows/js/tmp/app-longer.js');
console.log(`one character added:       cachedDataRejected=${r2b.rejected}`);
const r3 = child(['--no-lazy'], 'use', 'D:/Company/labs-windows/js/tmp/after.cache', 'D:/Company/labs-windows/js/tmp/app.js');
console.log(`run with --no-lazy:        cachedDataRejected=${r3.rejected}`);
const r4 = child([], 'use', 'D:/Company/labs-windows/js/tmp/before.cache', 'D:/Company/labs-windows/js/tmp/app.js');
console.log(`cache made before running: cachedDataRejected=${r4.rejected} (cache ${r4.bytes} bytes)`);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [label, mode, file] of [['no cache', 'none', ''], ['cache made before running', 'use', 'D:/Company/labs-windows/js/tmp/before.cache'], ['cache made after running', 'use', 'D:/Company/labs-windows/js/tmp/after.cache']]) {
  child([], mode, file, 'D:/Company/labs-windows/js/tmp/app.js');
  const t = Array.from({ length: 9 }, () => child([], mode, file, 'D:/Company/labs-windows/js/tmp/app.js').ms);
  console.log(`${label.padEnd(26)} compile + run median ${median(t).toFixed(1).padStart(5)} ms  sorted runs [${t.map((x) => x.toFixed(1)).join(', ')}]`);
}
