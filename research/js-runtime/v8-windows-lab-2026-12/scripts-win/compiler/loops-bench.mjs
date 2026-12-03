// Run: node --allow-natives-syntax loops-bench.mjs
// Timing, measured on one machine: per workload, 1 warm-up round, then 9 rounds; the median per loop form.
const forms = {
  'for (let i ...)': (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; },
  'for...of': (a) => { let s = 0; for (const v of a) s += v; return s; },
  'forEach': (a) => { let s = 0; a.forEach((v) => { s += v; }); return s; },
  'reduce': (a) => a.reduce((s, v) => s + v, 0),
};
const tier = (f) => { const s = %GetOptimizationStatus(f); return s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : 'Ignition'; };
const median = (xs) => [...xs].sort((x, y) => x - y)[xs.length >> 1];
let check = 0;
// A: 20 calls per round over 1 000 000 items (few calls: the loop is optimized by OSR)
// B: 20 000 calls per round over 1 000 items (many calls: the whole function is optimized)
for (const [label, n, calls] of [['A: 1e6 items x 20 calls', 1_000_000, 20], ['B: 1e3 items x 20000 calls', 1_000, 20_000]]) {
  const arr = Array.from({ length: n }, (_, i) => i % 100);       // packed small integers
  const times = Object.fromEntries(Object.keys(forms).map((k) => [k, []]));
  for (let round = 0; round < 10; round++) {
    for (const [name, f] of Object.entries(forms)) {
      const t0 = process.hrtime.bigint();
      for (let r = 0; r < calls; r++) check += f(arr);
      if (round > 0) times[name].push(Number(process.hrtime.bigint() - t0) / 1e6);  // round 0 = warm-up
    }
  }
  console.log(label);
  for (const [name, ts] of Object.entries(times))
    console.log(`  ${name.padEnd(16)} median ${median(ts).toFixed(1).padStart(6)} ms per round   entry tier after: ${tier(forms[name])}`);
}
console.log('checksum', check);
