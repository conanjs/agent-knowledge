// The probe of the compiler deep dive, run inside a dedicated Worker of the page; the page reports its own visibility.
globalThis.__manualFinish = true;
const src = `
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0; const seen = [];
for (let n = 1; n <= 60000; n++) { acc += hot(n, 3); if (n % 5000 === 0) seen.push(eval('%GetOptimizationStatus(hot)')); }
const t0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const t1 = performance.now();
postMessage('worker: status every 5000 calls: ' + seen.join(' ') + ' | final ' + eval('%GetOptimizationStatus(hot)') + ' | 200k calls ms ' + (t1 - t0).toFixed(1) + ' | ' + acc);
`;
const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
w.onmessage = (e) => { console.log(e.data); console.log('page visibility: ' + document.visibilityState); __finish(); };
w.onerror = (e) => { console.log('worker error: ' + e.message); __finish(); };
