// The e10 probe (tier.js), started 10000 ms after the page's script began (setTimeout); nothing else changed.
globalThis.__manualFinish = true;
setTimeout(() => {
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0; const seen = [];
for (let n = 1; n <= 60000; n++) {
  acc += hot(n, 3);
  if (n % 5000 === 0) seen.push(eval('%GetOptimizationStatus(hot)'));
}
const t0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const t1 = performance.now();
console.log('status every 5000 calls:', seen.join(' '), '| final', eval('%GetOptimizationStatus(hot)'), '| 200k calls ms', (t1 - t0).toFixed(1), '| visibility', document.visibilityState, 'hasFocus', document.hasFocus(), acc);
__finish(); }, 10000);
