// Run: node --allow-natives-syntax deopt.mjs   (it re-runs itself once per case with --allow-natives-syntax --trace-deopt-verbose)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const cases = {
  wrongMap() {
    function getX(o) { return o.x; }
    %PrepareFunctionForOptimization(getX);
    getX({ x: 1 }); getX({ x: 2 });
    %OptimizeFunctionOnNextCall(getX); getX({ x: 3 });
    getX({ y: 0, x: 4 });                 // another shape: y then x
  },
  smiOverflow() {
    function inc(a) { return a + 1; }
    %PrepareFunctionForOptimization(inc);
    inc(1); inc(2);
    %OptimizeFunctionOnNextCall(inc); inc(3);
    inc(2 ** 31 - 1);                     // largest small integer in this build; +1 leaves the range
  },
  outOfBounds() {
    function at(a, i) { return a[i]; }
    const arr = [10, 20, 30];
    %PrepareFunctionForOptimization(at);
    at(arr, 0); at(arr, 1);
    %OptimizeFunctionOnNextCall(at); at(arr, 2);
    at(arr, 3);                           // one past the end
  },
  noFeedback() {
    function pick(o, useY) { if (useY) return o.y; return o.x; }
    %PrepareFunctionForOptimization(pick);
    pick({ x: 1, y: 2 }, false); pick({ x: 1, y: 2 }, false);
    %OptimizeFunctionOnNextCall(pick); pick({ x: 1, y: 2 }, false);
    pick({ x: 1, y: 2 }, true);           // the o.y branch never ran before
  },
  notASmi() {
    function half(n) { return n >> 1; }
    %PrepareFunctionForOptimization(half);
    half(8); half(10);
    %OptimizeFunctionOnNextCall(half); half(12);
    half(7.5);                            // a double where only small integers were seen
  },
  wrongCallTarget() {
    function run(fn) { return fn(); }
    const a = () => 1, b = () => 2;
    %PrepareFunctionForOptimization(run);
    run(a); run(a);
    %OptimizeFunctionOnNextCall(run); run(a);
    run(b);                               // a different function at the same call site
  },
  lazy() {
    class P { m() { return 1; } }
    function change() { P.prototype.m = function () { return 2; }; }
    function callM(o, f) { const r = o.m(); f(); return r + o.m(); }
    const o = new P();
    %PrepareFunctionForOptimization(callM);
    callM(o, () => {}); callM(o, () => {});
    %OptimizeFunctionOnNextCall(callM); callM(o, () => {});
    callM(o, change);                     // change() replaces P.prototype.m while callM is running
  },
};
const name = process.argv[2];
if (name) { cases[name](); }
else {
  for (const c of Object.keys(cases)) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-deopt-verbose',
      fileURLToPath(import.meta.url), c], { encoding: 'utf8' });
    const lines = r.stdout.split(/\r?\n/).filter((l) => /\[bailout \(|deoptimize at|marking dependent/.test(l))
      .map((l) => l.trim().replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '').replace(/ \(sfi = (?:0x[0-9a-f]+|[0-9A-F]{16})\)/g, '')
        .replace(/, FP to SP delta.*\]$/, ']').replace(/file:\/\/\S*\//, ''));
    console.log(`--- ${c}\n${lines.join('\n')}`);
  }
}
