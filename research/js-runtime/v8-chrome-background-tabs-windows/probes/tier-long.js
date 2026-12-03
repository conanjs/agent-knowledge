// Calls one small function in batches on a timer for about 16 s and records, per batch: seconds since start,
// document.visibilityState, %GetOptimizationStatus of the function (41 = TurboFan code, 25 = Maglev code on V8 15.8), batch time in ms.
globalThis.__manualFinish = true;
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0, n = 0; const rows = []; const start = performance.now();
function batch() {
  const t0 = performance.now();
  for (let k = 0; k < 100000; k++) acc += hot(n++, 3);
  const t1 = performance.now();
  rows.push(((t0 - start) / 1000).toFixed(1) + 's ' + document.visibilityState + ' ' + eval('%GetOptimizationStatus(hot)') + ' ' + (t1 - t0).toFixed(1) + 'ms');
  if (t1 - start < 16000) setTimeout(batch, 250); else { console.log(rows.join('\n')); console.log('calls ' + n + ' checksum ' + acc); __finish(); }
}
batch();
