// Smoke check for browser-run.mjs, no timing: natives syntax works, the page state when the script starts, and 4 s later.
globalThis.__manualFinish = true;
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0; for (let n = 1; n <= 200000; n++) acc += hot(n, 3);   // enough CPU work to tell the test page's renderer apart
console.log('smoke start: status', eval('%GetOptimizationStatus(hot)'), '| visibility', document.visibilityState, 'hasFocus', document.hasFocus());
setTimeout(() => { console.log('smoke +4000 ms: visibility', document.visibilityState, 'hasFocus', document.hasFocus(), acc > 0); __finish(); }, 4000);
