// Counts event loop iterations (libuv's own counter) while a 50 ms timer is pending.
const { performance } = require('node:perf_hooks');
const count = () => performance.nodeTiming.uvMetricsInfo.loopCount;
function run(label, withImmediate, next) {
  const c0 = count();
  let stop = false;
  const spin = () => { if (!stop) setImmediate(spin); };
  if (withImmediate) setImmediate(spin);
  setTimeout(() => { stop = true; console.log(`${label}: ${count() - c0} loop iterations in 50 ms`); next && setTimeout(next, 5); }, 50);
}
run('only a 50 ms timer', false, () => run('50 ms timer + a setImmediate always pending', true));
