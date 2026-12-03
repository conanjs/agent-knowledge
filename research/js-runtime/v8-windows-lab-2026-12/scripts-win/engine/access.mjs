const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
function bench(label, f, o) {
  for (let i = 0; i < 5000; i++) f(o); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) f(o); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${label}: median of 7 runs ${median(t).toFixed(1)} ms, reader TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
}
const reader = (tag) => new Function('o', `/* ${tag} */ let s = 0; for (let i = 0; i < 1e4; i++) s += o.a; return s;`);
class C { constructor() { this._a = 1; } get a() { return this._a; } }
const literal = { _a: 1, get a() { return this._a; } };
console.log('fast properties: class instance', %HasFastProperties(new C()), '| object literal with a getter', %HasFastProperties(literal));
bench('plain data property', reader(1), { a: 1 });
bench('getter on a class', reader(2), new C());
bench('getter in an object literal', reader(3), literal);
bench('Proxy with a get trap', reader(4), new Proxy({ a: 1 }, { get: (t, k) => t[k] }));
