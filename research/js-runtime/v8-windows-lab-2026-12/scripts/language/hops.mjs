// Microtask hops: how many turns a competing microtask chain gets while each variant finishes.
async function countTicks(work) {
  let ticks = 0, done = false; const spin = () => { if (!done) { ticks++; queueMicrotask(spin); } };
  queueMicrotask(spin); await work(); done = true; return ticks;
}
const n = 1000, values = Array.from({ length: n }, (_, i) => i);
const syncAdd = (a, b) => a + b, asyncAdd = async (a, b) => a + b;
console.log('sync loop, no await           ', await countTicks(async () => { let s = 0; for (const v of values) s = syncAdd(s, v); return s; }));
console.log('await on each plain value     ', await countTicks(async () => { let s = 0; for (const v of values) s += await v; return s; }));
console.log('await asyncAdd() per element  ', await countTicks(async () => { let s = 0; for (const v of values) s = await asyncAdd(s, v); return s; }));
console.log('for await over a plain array  ', await countTicks(async () => { let s = 0; for await (const v of values) s += v; return s; }));
const p = () => Promise.resolve(1), viaReturn = async () => p(), viaReturnAwait = async () => await p();
console.log('await f(), f returns p        ', await countTicks(async () => { for (let i = 0; i < n; i++) await viaReturn(); }));
console.log('await f(), f does return await', await countTicks(async () => { for (let i = 0; i < n; i++) await viaReturnAwait(); }));
