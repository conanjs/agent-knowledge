// watchdog-worker.mjs: a worker thread notices that the main thread is stuck (Bun, Deno, Node.js).
// The main thread bumps a shared counter every 5 ms; the worker checks it every 10 ms.
import { Worker } from 'node:worker_threads';
const counter = new Int32Array(new SharedArrayBuffer(4));
const w = new Worker(`
  const { workerData, parentPort } = require('node:worker_threads');
  const c = new Int32Array(workerData);
  let seen = Atomics.load(c, 0), since = performance.now(), stalled = false;
  setInterval(() => {                       // a timer, so the worker's own event loop stays free
    const v = Atomics.load(c, 0), t = performance.now();
    if (v !== seen) { if (stalled) parentPort.postMessage({ stallMs: Math.round(t - since) }); seen = v; since = t; stalled = false; }
    else if (!stalled && t - since >= 50) { stalled = true; console.error('main thread stuck for ' + Math.round(t - since) + ' ms'); }
  }, 10);`, { eval: true, workerData: counter.buffer });
const bump = setInterval(() => Atomics.add(counter, 0, 1), 5);
w.on('message', (m) => { console.log(JSON.stringify(m)); clearInterval(bump); w.terminate(); });
// demo: a 300 ms block on the main thread
setTimeout(() => { const end = performance.now() + 300; while (performance.now() < end); }, 300);
