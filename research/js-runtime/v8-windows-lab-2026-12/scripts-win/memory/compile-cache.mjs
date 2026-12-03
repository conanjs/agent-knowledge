// Node.js module compile cache (module.enableCompileCache): import time of a generated 3,000-function
// ES module with no cache, with an empty cache directory, and with a filled one.
// Each timed row: 9 fresh processes; median printed (the "filled" row has one warm-up that fills the cache).
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync, readdirSync } from 'node:fs';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const N = 3000;
const body = (i) => Array.from({ length: 20 }, (_, k) => `  x = (x * ${k + 3} + ${i}) % 1000003;`).join('\n');
const defs = Array.from({ length: N }, (_, i) => `function f${i}(x) {\n${body(i)}\n  return x;\n}`).join('\n');
const calls = Array.from({ length: N }, (_, i) => `s += f${i}(${i});`).join('\n');
writeFileSync('D:/Company/labs-windows/js/tmp/big.mjs', `${defs}\nlet s = 0;\n${calls}\nexport default s;\n`);
writeFileSync('D:/Company/labs-windows/js/tmp/entry.mjs', `
import module from 'node:module';
const dir = process.argv[2];
const status = dir === 'off' ? null : module.enableCompileCache(dir);
const t0 = performance.now();
await import('file:///D:/Company/labs-windows/js/tmp/big.mjs');
const ms = performance.now() - t0;
console.log(JSON.stringify({ ms, status: status && Object.keys(module.constants.compileCacheStatus).find((k) => module.constants.compileCacheStatus[k] === status.status) }));
`);
const run = (dir) => JSON.parse(execFileSync(process.execPath, ['D:/Company/labs-windows/js/tmp/entry.mjs', dir], { encoding: 'utf8' }));
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const row = (label, fn) => { const r = Array.from({ length: 9 }, fn); const t = r.map((x) => x.ms);
  console.log(`${label.padEnd(24)} status ${String(r[0].status).padEnd(8)} median ${median(t).toFixed(1).padStart(5)} ms  sorted runs [${t.map((x) => x.toFixed(1)).join(', ')}]`); };
run('off');
row('no compile cache', () => run('off'));
row('empty cache each time', () => { rmSync('D:/Company/labs-windows/js/tmp/ncc', { recursive: true, force: true }); return run('D:/Company/labs-windows/js/tmp/ncc'); });
rmSync('D:/Company/labs-windows/js/tmp/ncc', { recursive: true, force: true });
run('D:/Company/labs-windows/js/tmp/ncc');                                  // fills the cache
row('cache already filled', () => run('D:/Company/labs-windows/js/tmp/ncc'));
console.log(`cache directory holds ${readdirSync('D:/Company/labs-windows/js/tmp/ncc', { recursive: true }).length} entries`);
