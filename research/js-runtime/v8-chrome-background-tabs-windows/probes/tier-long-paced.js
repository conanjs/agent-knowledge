// tier-long.js with one change (T-189): while the page is visible, the next batch starts 1 000 ms after this batch
// started, so batches start 1 s apart, as a hidden tab's timer throttling runs tier-long.js's 250 ms timer (its hidden
// batches of 2026-12-03 started at 0.0, 1.0, 2.0 ... s). While hidden it keeps tier-long.js's 250 ms timer, so the
// throttling spaces it as before. (The macOS tier-long-1s.js used setTimeout(batch, 1000): 1 s plus the batch time.)
// Per batch, as tier-long.js: seconds since start, document.visibilityState, %GetOptimizationStatus of the function
// (41 = TurboFan code, 25 = Maglev code on V8 15.8), batch time in ms.
globalThis.__manualFinish = true;
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0, n = 0; const rows = []; const start = performance.now();
function batch() {
  const t0 = performance.now();
  for (let k = 0; k < 100000; k++) acc += hot(n++, 3);
  const t1 = performance.now();
  rows.push(((t0 - start) / 1000).toFixed(1) + 's ' + document.visibilityState + ' ' + eval('%GetOptimizationStatus(hot)') + ' ' + (t1 - t0).toFixed(1) + 'ms');
  if (t1 - start < 16000) setTimeout(batch, document.visibilityState === 'hidden' ? 250 : Math.max(0, 1000 - (performance.now() - t0)));
  else { console.log(rows.join('\n')); console.log('calls ' + n + ' checksum ' + acc); __finish(); }
}
batch();
