import { EventEmitter } from 'node:events';
import { setTimeout as tick } from 'node:timers/promises';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };
const bus = new EventEmitter();

function startJob() {
  const cache = new Array(1_000_000).fill(0);          // about 8 MB
  const timer = setInterval(() => cache.length, 1000);  // the timer callback captures cache
  timer.unref();                                        // lets the process exit at the end
  const onEvent = () => cache.length;                   // so does the listener
  bus.on('tick', onEvent);
  return { stop() { clearInterval(timer); bus.off('tick', onEvent); } };
}
const base = mib();
const report = (label) => console.log(`${label.padEnd(44)} +${(mib() - base).toFixed(1)} MiB, listeners on bus: ${bus.listenerCount('tick')}`);

startJob();                                            // handle thrown away at once
await tick(0);
report('job 1 started, its handle discarded:');
let job2 = startJob();
await tick(0);
report('job 2 started, handle kept:');
job2.stop();
await tick(0);
report('job 2 stopped, handle still kept:');
job2 = null;
await tick(0);
report('job 2 handle dropped:');
