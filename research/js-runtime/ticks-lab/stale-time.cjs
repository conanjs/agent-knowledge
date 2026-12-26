// After a slow timer callback, when does the next timer (already overdue) run?
// A is due at 10 ms and blocks for 30 ms. B is due at 20 ms, so it is overdue when A ends (~40 ms).
const { performance } = require('node:perf_hooks');
const loops = () => performance.nodeTiming.uvMetricsInfo.loopCount;
function block(ms) { const t = performance.now(); while (performance.now() - t < ms); }

function run(label, refreshAtEnd, next) {
  const t0 = performance.now(); let aEnd, la;
  setTimeout(() => {
    block(30);
    if (refreshAtEnd) clearTimeout(setTimeout(() => {}, 1e6));   // creating a timer makes Node.js refresh the loop time
    aEnd = performance.now() - t0; la = loops();
  }, 10);
  setTimeout(() => {
    const now = performance.now() - t0;
    console.log(`${label}: A ended at ${aEnd.toFixed(1)} ms; B (due at 20 ms) ran at ${now.toFixed(1)} ms = ${(now - aEnd).toFixed(1)} ms after A ended, ${loops() - la} loop iteration(s) later`);
    next && setTimeout(next, 30);
  }, 20);
}
run('A does not touch timers        ', false,
  () => run('A creates a timer before it ends', true,
    () => run('A does not touch timers (again) ', false)));
