// Rough cost of the gap after a callback: nothing queued, one promise queued, one next-tick queued.
// Each immediate runs in its own loop iteration, so each is one call from C++ into JavaScript.
const { performance } = require('node:perf_hooks');
const N = 200000; const noop = () => {};
function chain(body) { return new Promise((resolve) => { let i = 0; const t0 = performance.now();
  const step = () => { body(); if (++i < N) setImmediate(step); else resolve((performance.now() - t0) * 1e6 / N); }; setImmediate(step); }); }
(async () => {
  const rows = [['nothing queued', noop], ['one promise callback queued', () => { Promise.resolve().then(noop); }], ['one process.nextTick queued', () => { process.nextTick(noop); }]];
  for (let round = 1; round <= 3; round++) {
    const res = []; for (const [label, body] of rows) res.push(`${label}: ${(await chain(body)).toFixed(0)} ns`);
    console.log(`round ${round} (per loop iteration)  ` + res.join(' | '));
  }
})();
