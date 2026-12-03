// Is s += 'x' in a loop quadratic? Time per character at growing n, flattening included.
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
function build(n) { let s = ''; for (let i = 0; i < n; i++) s += 'x'; s.charCodeAt(n >> 1); return s.length; }
for (let i = 0; i < 5; i++) build(100_000);                         // warm-up
for (const n of [100_000, 200_000, 400_000, 800_000, 1_600_000]) {
  const runs = [];
  for (let r = 0; r < 7; r++) { const t = process.hrtime.bigint(); build(n); runs.push(Number(process.hrtime.bigint() - t)); }
  console.log(`n = ${String(n).padStart(9)}: median ${(median(runs) / n).toFixed(1)} ns per character (7 runs)`);
}
