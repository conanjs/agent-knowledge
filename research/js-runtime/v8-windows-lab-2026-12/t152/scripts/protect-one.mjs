// protect-one.mjs (T-152): one operation of protect.mjs alone (same warm-up and timing), for profiling and variants.
// Run: node --allow-natives-syntax protect-one.mjs <patch> <op> [len=10000] [kind=smi] [warm=3000] [timed=1000]
//   patch none | elements (Object.prototype[0] = 'x', protect.mjs line 4)
//   op    slice | map | spread
//   kind  smi: i (protect.mjs) | double: i + 0.5 | obj: { i } | str: 's' + i
const [patch = 'elements', op = 'slice'] = process.argv.slice(2, 4);
const len = Number(process.argv[4] ?? 1e4), kind = process.argv[5] ?? 'smi';
const warm = Number(process.argv[6] ?? 3000), timed = Number(process.argv[7] ?? 1000);
if (patch === 'elements') Object.prototype[0] = 'x';
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const val = { smi: (i) => i, double: (i) => i + 0.5, obj: (i) => ({ i }), str: (i) => 's' + i }[kind];
const arr = Array.from({ length: len }, (_, i) => val(i));
const ops = { spread: (a) => [...a].length, map: (a) => a.map((x) => x + 1).length, slice: (a) => a.slice().length };
const f = ops[op];
for (let i = 0; i < warm; i++) f(arr);
const t = [];
for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < timed; i++) f(arr); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
console.log(`patch=${patch} op=${op} len=${len} kind=${kind}: noElements=${%NoElementsProtector()} | median of 7 runs of ${timed} calls ${median(t).toFixed(1)} ms (${(median(t) * 1e6 / timed / len).toFixed(1)} ns per element), all ${t.map((x) => x.toFixed(1)).join(' ')}`);
