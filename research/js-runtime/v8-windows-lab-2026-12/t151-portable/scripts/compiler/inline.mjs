// Run: node --allow-natives-syntax inline.mjs   (re-runs each case with --trace-turbo-inlining)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const warm = (caller, arg) => {
  %PrepareFunctionForOptimization(caller);
  for (let i = 0; i < 20; i++) caller(arg);
  %OptimizeFunctionOnNextCall(caller); caller(arg);
};
const cases = {
  smallCallee() {
    function addOne(a) { return a + 1; }
    function caller(x) { return addOne(x) * 2; }
    warm(caller, 1);
  },
  longCommentShortBody() {
    // The body is one addition; the comment makes the source text about 2 000 characters long.
    const commented = new Function('a', '/*' + 'x'.repeat(2000) + '*/ return a + 1;');
    function caller(x) { return commented(x) * 2; }
    warm(caller, 1);
  },
  bigBody() {
    // 120 statements of arithmetic: well over 460 bytes of bytecode.
    const big = new Function('a', 'let t = a;' + 't = (t * 3 + 1) | 0;'.repeat(120) + 'return t;');
    function caller(x) { return big(x) * 2; }
    warm(caller, 1);
  },
  twoTargets() {
    const f = (a) => a + 1, g = (a) => a + 2;
    function caller(fn) { return fn(1); }
    %PrepareFunctionForOptimization(caller);
    for (let i = 0; i < 20; i++) { caller(f); caller(g); }
    %OptimizeFunctionOnNextCall(caller); caller(f);
  },
  closuresOfOneFunction() {
    const makeAdder = (n) => (a) => a + n; // every closure shares one function body
    const add1 = makeAdder(1), add2 = makeAdder(2);
    function caller(fn) { return fn(1); }
    %PrepareFunctionForOptimization(caller);
    for (let i = 0; i < 20; i++) { caller(add1); caller(add2); }
    %OptimizeFunctionOnNextCall(caller); caller(add1);
  },
  twoClassesOneMethodName() {
    class A { m() { return 1; } }
    class B { m() { return 2; } }
    function caller(o) { return o.m(); }
    const a = new A(), b = new B();
    %PrepareFunctionForOptimization(caller);
    for (let i = 0; i < 20; i++) { caller(a); caller(b); }
    %OptimizeFunctionOnNextCall(caller); caller(a);
  },
};
const name = process.argv[2];
if (name) cases[name]();
else for (const c of Object.keys(cases)) {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining',
    fileURLToPath(import.meta.url), c], { encoding: 'utf8' });
  const out = r.stdout.split(/\r?\n/).filter((l) => l && !/SharedFunctionInfo warm>/.test(l))
    .map((l) => l.replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) \{(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '{').replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, ''));
  console.log(`--- ${c}\n${out.join('\n')}`);
}
