// Review variation of concat.mjs: larger sizes, and a loop that reads the string after every append.
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
function build(n) { let s = ''; for (let i = 0; i < n; i++) s += 'x'; s.charCodeAt(n >> 1); return s.length; }
function buildAndRead(n) { let s = '', c = 0; for (let i = 0; i < n; i++) { s += 'x'; c += s.charCodeAt(0); } return c; }
for (let i = 0; i < 5; i++) build(100_000);
for (const n of [100_000, 1_600_000, 3_200_000, 6_400_000, 12_800_000]) {
  const runs = []; for (let r = 0; r < 5; r++) { const t = process.hrtime.bigint(); build(n); runs.push(Number(process.hrtime.bigint() - t)); }
  console.log(`flatten once, n = ${String(n).padStart(9)}: median ${(median(runs) / n).toFixed(1)} ns per character (5 runs)`);
}
for (const n of [5_000, 10_000, 20_000, 40_000]) {
  const runs = []; for (let r = 0; r < 5; r++) { const t = process.hrtime.bigint(); buildAndRead(n); runs.push(Number(process.hrtime.bigint() - t)); }
  console.log(`read after every append, n = ${String(n).padStart(6)}: median ${(median(runs) / n).toFixed(1)} ns per character (5 runs)`);
}
