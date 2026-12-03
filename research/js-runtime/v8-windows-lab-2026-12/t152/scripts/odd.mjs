// odd.mjs (T-152): the odd-squares half of loops-var.mjs, with knobs, to find what makes E9n slower than E9c.
// Run: node --allow-natives-syntax odd.mjs [mod] [rows] [fresh] [body]
//   mod   the items are i % mod (loops-var.mjs: 100)
//   rows  item counts in run order (loops-var.mjs: 1000000,100000,10000,100); the calls per row are loops-var.mjs's
//   fresh 0: one set of functions for every row, as loops-var.mjs; 1: new functions per row, each from new source
//         text (a tag comment), so each row starts with an empty feedback vector
//   body  odd: if (v & 1) s += v * v (loops-var.mjs 'odd squares') | sum: s += v
// Same timing as loops-var.mjs: warm-up rounds up to 30 000 calls (at most 15), then 7 timed rounds, medians.
const mod = Number(process.argv[2] ?? 100);
const rows = (process.argv[3] ?? '1000000,100000,10000,100').split(',').map(Number);
const fresh = process.argv[4] === '1';
const body = process.argv[5] ?? 'odd';
const CALLS = { 1000000: 5, 100000: 200, 10000: 2000, 100: 200000 };
const src = body === 'odd'
  ? { for: 'let s = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v & 1) s += v * v; } return s;',
      forEach: 'let s = 0; a.forEach((v) => { if (v & 1) s += v * v; }); return s;',
      reduce: 'return a.reduce((s, v) => (v & 1 ? s + v * v : s), 0);' }
  : { for: 'let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s;',
      forEach: 'let s = 0; a.forEach((v) => { s += v; }); return s;',
      reduce: 'return a.reduce((s, v) => s + v, 0);' };
const make = (tag) => Object.fromEntries(Object.entries(src).map(([k, b]) => [k, new Function('a', `/* ${k} ${tag} */ ${b}`)]));
const tier = (f) => { const s = %GetOptimizationStatus(f); return s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : 'Ignition'; };
const median = (xs) => [...xs].sort((x, y) => x - y)[xs.length >> 1];
let check = 0;
let forms = make('all');
console.log(`odd.mjs mod=${mod} rows=${rows.join(',')} fresh=${fresh ? 1 : 0} body=${body} | Smi max on this build: ${%IsSmi(2 ** 31 - 1) ? '2**31-1' : %IsSmi(2 ** 30 - 1) ? '2**30-1' : '?'}`);
for (const n of rows) {
  if (fresh) forms = make(`row ${n}`);
  const calls = CALLS[n] ?? Math.max(5, Math.round(2e7 / n));
  const arr = Array.from({ length: n }, (_, i) => i % mod);
  const times = Object.fromEntries(Object.keys(forms).map((k) => [k, []]));
  const warm = Math.min(15, Math.ceil(30000 / calls));
  for (let round = 0; round < warm + 7; round++)
    for (const [name, f] of Object.entries(forms)) {
      const t0 = process.hrtime.bigint();
      for (let r = 0; r < calls; r++) check += f(arr);
      if (round >= warm) times[name].push(Number(process.hrtime.bigint() - t0) / 1e6);
    }
  const m = Object.fromEntries(Object.entries(times).map(([k, v]) => [k, median(v)]));
  const s = forms.for(arr);
  console.log(`${body.padEnd(4)} ${String(n).padStart(7)} items x ${String(calls).padStart(6)} calls: for ${m.for.toFixed(1).padStart(6)} ms, forEach ${m.forEach.toFixed(1).padStart(6)} ms, reduce ${m.reduce.toFixed(1).padStart(6)} ms; tiers after: ${Object.keys(forms).map((k) => tier(forms[k])).join('/')}; s at the end of one call ${s} (a Smi here: ${%IsSmi(s)})`);
}
console.log('checksum', check);
