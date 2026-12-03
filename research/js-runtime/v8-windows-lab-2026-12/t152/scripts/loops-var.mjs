// Run: node --allow-natives-syntax loops-var.mjs   (loops-bench.mjs with other loop counts and another loop body; more warm-up, 7 timed rounds)
const bodies = {
  'sum': {
    'for': (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; },
    'forEach': (a) => { let s = 0; a.forEach((v) => { s += v; }); return s; },
    'reduce': (a) => a.reduce((s, v) => s + v, 0),
  },
  'odd squares': {
    'for': (a) => { let s = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v & 1) s += v * v; } return s; },
    'forEach': (a) => { let s = 0; a.forEach((v) => { if (v & 1) s += v * v; }); return s; },
    'reduce': (a) => a.reduce((s, v) => (v & 1 ? s + v * v : s), 0),
  },
};
const tier = (f) => { const s = %GetOptimizationStatus(f); return s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : 'Ignition'; };
const median = (xs) => [...xs].sort((x, y) => x - y)[xs.length >> 1];
let check = 0;
for (const [bname, forms] of Object.entries(bodies))
  for (const [n, calls] of [[1_000_000, 5], [100_000, 200], [10_000, 2000], [100, 200_000]]) {
    const arr = Array.from({ length: n }, (_, i) => i % 100);
    const times = Object.fromEntries(Object.keys(forms).map((k) => [k, []]));
    const warm = Math.min(15, Math.ceil(30000 / calls));   // warm-up rounds: up to 30 000 calls, at most 15 rounds
    for (let round = 0; round < warm + 7; round++)
      for (const [name, f] of Object.entries(forms)) {
        const t0 = process.hrtime.bigint();
        for (let r = 0; r < calls; r++) check += f(arr);
        if (round >= warm) times[name].push(Number(process.hrtime.bigint() - t0) / 1e6);
      }
    const m = Object.fromEntries(Object.entries(times).map(([k, v]) => [k, median(v)]));
    console.log(`${bname.padEnd(12)} ${String(n).padStart(7)} items x ${String(calls).padStart(6)} calls: for ${m.for.toFixed(1).padStart(6)} ms, forEach ${m.forEach.toFixed(1).padStart(6)} ms (x${(m.forEach / m.for).toFixed(2)}), reduce ${m.reduce.toFixed(1).padStart(6)} ms (x${(m.reduce / m.for).toFixed(2)}); tiers after: ${Object.keys(forms).map((k) => tier(forms[k])).join('/')}`);
  }
console.log('checksum', check);
