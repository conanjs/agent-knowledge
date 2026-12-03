// 1,000,000 reads of o.a: plain object, class getter, Proxy with no traps, Proxy with a get trap.
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
class G { constructor() { this._a = 1; } get a() { return this._a; } }
const objs = {
  plain: { a: 1 },
  getter: new G(),
  'proxy, no traps': new Proxy({ a: 1 }, {}),
  'proxy, get trap': new Proxy({ a: 1 }, { get: (t, k) => t[k] }),
};
for (const [name, o] of Object.entries(objs)) {
  // a fresh copy of the loop per case, so each one only ever sees one kind of receiver
  const read = new Function('o', 'let s = 0; for (let i = 0; i < 1000000; i++) s += o.a; return s;');
  for (let i = 0; i < 30; i++) read(o);
  const runs = []; for (let r = 0; r < 9; r++) { const t = process.hrtime.bigint(); read(o); runs.push(Number(process.hrtime.bigint() - t)); }
  console.log(`${name.padEnd(16)} ${(median(runs) / 1e6).toFixed(2)} ms per 1,000,000 reads (median of 9 after 30 warm-up calls)`);
}
