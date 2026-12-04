// The probe, then more batches of calls on a timer for up to 20 s: does the status change while the tab stays hidden?
globalThis.__manualFinish = true;
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0; const seen = [];
for (let n = 1; n <= 60000; n++) {
  acc += hot(n, 3);
  if (n % 5000 === 0) seen.push(eval('%GetOptimizationStatus(hot)'));
}
const t0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const t1 = performance.now();
console.log('probe: status every 5000 calls:', seen.join(' '), '| final', eval('%GetOptimizationStatus(hot)'), '| 200k calls ms', (t1 - t0).toFixed(1), '| visibility', document.visibilityState);
const start = performance.now(); let batch = 0;
function more() {
  batch++;
  const b0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const b1 = performance.now();
  console.log(`batch ${batch} at ${((b0 - start) / 1000).toFixed(1)} s: 200k calls ms ${(b1 - b0).toFixed(1)}, status ${eval('%GetOptimizationStatus(hot)')}, visibility ${document.visibilityState}`);
  if (performance.now() - start < 20000) setTimeout(more, 0); else { console.log('checksum', acc); __finish(); }
}
setTimeout(more, 0);
