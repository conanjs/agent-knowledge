// Starts in a visible front tab: warms f1 up (60,000 calls, status every 5,000), then calls it in batches of 100,000 on a 250 ms timer
// for about 20 s. The runner hides the tab after a few seconds. In the first batch that sees the tab hidden, f2 (the same body, a
// different function, never called before) gets the same warm-up; from then on every batch also times 100,000 calls of f2.
// Per batch: seconds since start, visibilityState, hasFocus, status and ms of f1, then of f2 (41 = TurboFan code, 25 = Maglev code on V8 15.8).
globalThis.__manualFinish = true;
function f1(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
function f2(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
const st = (f) => eval('%GetOptimizationStatus(f)');
let acc = 0; const start = performance.now(); const rows = [];
function warm(f, name) {
  const seen = [];
  for (let n = 1; n <= 60000; n++) { acc += f(n, 3); if (n % 5000 === 0) seen.push(st(f)); }
  rows.push(`${((performance.now() - start) / 1000).toFixed(1)}s ${name} warm-up (${document.visibilityState}): ${seen.join(' ')}`);
}
function time(f) { const t0 = performance.now(); for (let k = 0; k < 100000; k++) acc += f(k, 3); return (performance.now() - t0).toFixed(1); }
warm(f1, 'f1');
let f2Started = false;
function batch() {
  const at = ((performance.now() - start) / 1000).toFixed(1);
  const vis = document.visibilityState;
  if (vis === 'hidden' && !f2Started) { f2Started = true; warm(f2, 'f2'); }
  let row = `${at}s ${vis} focus=${document.hasFocus()} f1 ${st(f1)} ${time(f1)}ms`;
  if (f2Started) row += ` f2 ${st(f2)} ${time(f2)}ms`;
  rows.push(row);
  if (performance.now() - start < 20000) setTimeout(batch, 250); else { console.log(rows.join('\n')); console.log('checksum ' + acc); __finish(); }
}
batch();
