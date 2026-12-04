const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const arr = Array.from({ length: 1e4 }, (_, i) => i & 1023);
const loops = {
  'for (let i = 0; ...)': (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; },
  'for...of': (a) => { let s = 0; for (const v of a) s += v; return s; },
  'forEach': (a) => { let s = 0; a.forEach((v) => { s += v; }); return s; },
  'for...in': (a) => { let s = 0; for (const k in a) s += a[k]; return s; },
};
for (const [label, f] of Object.entries(loops)) {
  for (let i = 0; i < 5000; i++) f(arr); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) f(arr); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${label}: median of 7 runs ${median(t).toFixed(1)} ms, TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
}
for (const k in [7]) console.log('for...in key:', JSON.stringify(k), typeof k);
