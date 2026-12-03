// access-one.mjs (T-152): one reader of access.mjs alone (same warm-up and timing), for profiling and variants.
// Run: node --allow-natives-syntax access-one.mjs <case>
//   literal   { _a: 1, get a() { return this._a; } }   (access.mjs 'getter in an object literal', dictionary mode)
//   literal-fast  the same object after %ToFastProperties   (fast mode, same getter)
//   dict-data { a: 1 } put in dictionary mode by delete      (dictionary mode, no getter)
//   plain     { a: 1 }
const which = process.argv[2] ?? 'literal';
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const reader = new Function('o', `/* ${which} */ let s = 0; for (let i = 0; i < 1e4; i++) s += o.a; return s;`);
const objs = {
  literal: () => ({ _a: 1, get a() { return this._a; } }),
  'literal-fast': () => { const o = { _a: 1, get a() { return this._a; } }; %ToFastProperties(o); return o; },
  'dict-data': () => { const o = { a: 1, b: 2 }; delete o.b; return o; },
  plain: () => ({ a: 1 }),
};
const o = objs[which]();
for (let i = 0; i < 5000; i++) reader(o); // warm-up, as access.mjs
const t = [];
for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) reader(o); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
console.log(`${which}: fast properties ${%HasFastProperties(o)} | median of 7 runs ${median(t).toFixed(1)} ms, all ${t.map((x) => x.toFixed(1)).join(' ')}, reader TurboFan=${!!(%GetOptimizationStatus(reader) & 64)}`);
