// Run: node --allow-natives-syntax calls.mjs   (re-runs each case with --trace-turbo-inlining --trace-deopt)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const sloppyArgs = new Function('a', 'a = 2; return arguments[0];');   // sloppy mode: arguments aliases a
let kept;
const T = {
  fewerArgs:   { target: function fewer(a, b, c) { return a + (b ?? 0) + (c ?? 0); }, call: (f) => f(1) },
  moreArgs:    { target: function more(a) { return a; },                    call: (f) => f(1, 2, 3) },
  rest:        { target: function rest(...xs) { return xs.length; },        call: (f) => f(1, 2, 3) },
  arguments:   { target: function args() { return arguments.length + arguments[0]; }, call: (f) => f(1, 2) },
  argumentsEscapes: { target: function esc() { kept = arguments; return arguments[0]; }, call: (f) => f(1, 2) },
  sloppyArguments:  { target: sloppyArgs,                                   call: (f) => f(1) },
  bound:       { target: function add(a, b) { return a + b; }.bind(null, 1), call: (f) => f(2) },
  closure:     { target: ((n) => function closure(a) { return a + n; })(5), call: (f) => f(1) },
  applyArray:  { target: function sum3(a, b, c) { return a + b + c; },      call: (f) => f.apply(null, [1, 2, 3]) },
  spreadCall:  { target: function sum3(a, b, c) { return a + b + c; },      call: (f) => f(...[1, 2, 3]) },
  callMethod:  { target: function sum3(a, b, c) { return a + b + c; },      call: (f) => f.call(null, 1, 2, 3) },
  tryCatch:    { target: function tc(a) { try { if (a < 0) throw new Error('neg'); return a; } catch (e) { return 0; } }, call: (f) => f(1) },
  generator:   { target: function* gen() { yield 1; yield 2; },              call: (f) => { let s = 0; for (const v of f()) s += v; return s; } },
  asyncFn:     { target: async function af(a) { return a + 1; },          call: (f) => f(1) },
};
const name = process.argv[2];
if (name) {
  const { target, call } = T[name];
  const direct = (x) => call(x);                                          // `call` is the arrow in the table
  %PrepareFunctionForOptimization(direct);
  for (let i = 0; i < 50; i++) direct(target);
  %OptimizeFunctionOnNextCall(direct); direct(target);
  for (let i = 0; i < 1000; i++) direct(target);
  console.log(`STATUS ${%GetOptimizationStatus(direct) & 64 ? 'TurboFan' : 'not TurboFan'}`);
} else {
  for (const c of Object.keys(T)) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining', '--trace-deopt',
      fileURLToPath(import.meta.url), c], { encoding: 'utf8' });
    const lines = r.stdout.split(/\r?\n/);
    const status = lines.find((l) => l.startsWith('STATUS')).slice(7);
    const inlined = lines.filter((l) => /^Inlining (?:0x[0-9a-f]+|[0-9A-F]{16})/.test(l)).map((l) => l.match(/<SharedFunctionInfo ?(\w*)>/)[1] || '(anonymous)').filter((n) => n !== 'call');
    const deopts = lines.filter((l) => /\[bailout/.test(l)).map((l) => l.match(/reason: ([^)]*)\)/)[1]);
    console.log(`${c.padEnd(17)} caller ${status}; target inlined: ${inlined.join(', ') || 'none'}; deopts: ${deopts.join(', ') || 'none'}`);
  }
}
