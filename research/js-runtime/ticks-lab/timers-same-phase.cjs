// Is timer B run in the same timers phase as A, or one loop iteration later?
const { performance } = require('node:perf_hooks');
const loops = () => performance.nodeTiming.uvMetricsInfo.loopCount;
function wait(ms) { const t = Date.now(); while (Date.now() - t < ms); }
function run(label, gapMs, next) {
  let la;
  setTimeout(() => { la = loops(); setImmediate(() => console.log(`  [${label}] setImmediate queued by A`)); console.log(`  [${label}] A`); }, 100);
  wait(gapMs); // B is created gapMs later
  setTimeout(() => { console.log(`  [${label}] B  (loop iterations after A: ${loops() - la})`); next && setTimeout(next, 20); }, 100);
}
console.log('case 1: A and B created in the same millisecond');
run('same ms', 0, () => { console.log('case 2: B created 3 ms after A'); run('3 ms later', 3); });
