function plain(a, b) { let s = a; s += b; return s; }
function withEval(a, b, code) { let s = a; s += b; if (code) eval(code); return s; }
const median = (x) => x.sort((p, q) => p - q)[x.length >> 1];
for (const f of [plain, withEval]) {
  for (let i = 0; i < 1e5; i++) f(i, 1, ''); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1e6; i++) f(i, 1, ''); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${f.name}: 1e6 calls, median of 7 runs ${median(t).toFixed(1)} ms, TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
}
