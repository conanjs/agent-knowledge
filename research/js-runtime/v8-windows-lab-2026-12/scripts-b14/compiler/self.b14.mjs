// Run: node --allow-natives-syntax self.mjs   (does TurboFan compile the function itself?)
const tier = (f) => { const s = %GetOptimizationStatus(f); return s & 32 ? 'TurboFan' : s & 16 ? 'Maglev' : 'not optimized'; };
const subjects = {
  tryCatch: [function tc(a) { try { if (a < 0) throw new Error('neg'); return a; } catch (e) { return 0; } }, (f) => f(1)],
  tryCatchThrows: [function tct(a) { try { throw new Error('x'); } catch (e) { return a; } }, (f) => f(1)],
  tryFinally: [function tf(a) { let r = 0; try { r = a * 2; } finally { r += 1; } return r; }, (f) => f(1)],
  generator: [function* gen(n) { for (let i = 0; i < n; i++) yield i; }, (f) => { let s = 0; for (const v of f(3)) s += v; return s; }],
  asyncFn: [async function af(a) { const b = await a; return b + 1; }, (f) => f(1)],
  argumentsObj: [function ao() { let s = 0; for (let i = 0; i < arguments.length; i++) s += arguments[i]; return s; }, (f) => f(1, 2, 3)],
  forOf: [function fo(arr) { let s = 0; for (const v of arr) s += v; return s; }, (f) => f([1, 2, 3])],
  forIn: [function fi(o) { let s = 0; for (const k in o) s += o[k]; return s; }, (f) => f({ a: 1, b: 2 })],
  withEval: [new Function('a', 'return eval("a + 1");'), (f) => f(1)],
  withStatement: [new Function('o', 'with (o) { return x + 1; }'), (f) => f({ x: 1 })],
};
for (const [name, [f, use]] of Object.entries(subjects)) {
  %PrepareFunctionForOptimization(f);
  for (let i = 0; i < 20; i++) use(f);
  %OptimizeFunctionOnNextCall(f); use(f);
  for (let i = 0; i < 100; i++) use(f);
  console.log(`${name.padEnd(15)} ${tier(f)}`);
}
