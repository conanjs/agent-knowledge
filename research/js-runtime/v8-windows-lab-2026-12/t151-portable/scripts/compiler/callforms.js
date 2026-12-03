// Run: node --allow-natives-syntax callforms.js   (a CommonJS script; re-runs itself with --trace-turbo-inlining)
const { spawnSync } = require('node:child_process');
if (process.argv[2] !== 'child') {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining', __filename, 'child'], { encoding: 'utf8' });
  let inlined = false;
  for (const l of r.stdout.split(/\r?\n/)) {
    if (/^Inlining (?:0x[0-9a-f]+|[0-9A-F]{16}).*sum3/.test(l)) inlined = true;
    const m = l.match(/^(\w+) +(TurboFan|not TurboFan)$/);
    if (m) { console.log(`${m[1].padEnd(15)} ${m[2]}, sum3 inlined: ${inlined ? 'yes' : 'no'}`); inlined = false; }
  }
  process.exit(0);
}
function sum3(a, b, c) { return a + b + c; }
var arr = [1, 2, 3];
const bound = sum3.bind(null, 1);
const forms = {
  direct() { return sum3(1, 2, 3); },
  callMethod() { return sum3.call(null, 1, 2, 3); },
  boundFn() { return bound(2, 3); },
  spreadLiteral() { return sum3(...[1, 2, 3]); },
  applyLiteral() { return sum3.apply(null, [1, 2, 3]); },
  spreadVariable() { return sum3(...arr); },
  applyVariable() { return sum3.apply(null, arr); },
  applyArguments() { return sum3.apply(null, arguments); },
  spreadRest(...xs) { return sum3(...xs); },
};
for (const [name, f] of Object.entries(forms)) {
  %PrepareFunctionForOptimization(f);
  for (let i = 0; i < 50; i++) f(1, 2, 3);
  %OptimizeFunctionOnNextCall(f); f(1, 2, 3);
  const s = %GetOptimizationStatus(f);
  console.log(`${name.padEnd(15)} ${s & 64 ? 'TurboFan' : 'not TurboFan'}`);
}
