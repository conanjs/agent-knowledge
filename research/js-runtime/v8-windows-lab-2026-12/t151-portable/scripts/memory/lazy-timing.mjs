// Times loading (parse + compile + run) of a generated 3,000-function file in fresh processes.
// One warm-up run, then 9 measured runs per row; the median is printed.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name);
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const N = 3000;
const body = (i) => Array.from({ length: 20 }, (_, k) => `  x = (x * ${k + 3} + ${i}) % 1000003;`).join('\n');
function source(wrap, calledShare) {
  const defs = Array.from({ length: N }, (_, i) =>
    wrap ? `const f${i} = (function (x) {\n${body(i)}\n  return x;\n});` : `function f${i}(x) {\n${body(i)}\n  return x;\n}`);
  const called = Math.round(N * calledShare);
  const calls = Array.from({ length: called }, (_, i) => `s += f${i}(${i});`);
  return `${defs.join('\n')}\nlet s = 0;\n${calls.join('\n')}\nmodule.exports = s;\n`;
}
writeFileSync(tmp('child.js'), `const t0 = performance.now(); require(process.argv[2]); console.log((performance.now() - t0).toFixed(2));`);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const rows = [
  ['1% called, declarations', false, 0.01, []],
  ['1% called, declarations', false, 0.01, ['--no-lazy']],
  ['1% called, parenthesized', true, 0.01, []],
  ['1% called, parenthesized', true, 0.01, ['--max-lazy']],
  ['all called, declarations', false, 1, []],
  ['all called, declarations', false, 1, ['--no-lazy']],
  ['all called, parenthesized', true, 1, []],
  ['all called, parenthesized', true, 1, ['--max-lazy']],
];
for (const [label, wrap, share, flags] of rows) {
  const file = tmp(`gen-${wrap}-${share}.js`);
  writeFileSync(file, source(wrap, share));
  const run = () => +execFileSync(process.execPath, [...flags, tmp('child.js'), file], { encoding: 'utf8' });
  run(); // warm-up (file cache)
  const times = Array.from({ length: 9 }, run);
  console.log(`${label.padEnd(27)} ${(flags.join(' ') || '(default)').padEnd(11)} median ${median(times).toFixed(1).padStart(6)} ms  sorted runs [${times.map((t) => t.toFixed(1)).join(', ')}]`);
}
