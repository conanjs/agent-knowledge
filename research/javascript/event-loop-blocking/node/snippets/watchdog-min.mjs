import { Worker } from 'node:worker_threads';

const beat = new Int32Array(new SharedArrayBuffer(4));
setInterval(() => Atomics.add(beat, 0, 1), 5).unref();          // the main thread's pulse

new Worker(`
const { workerData: beat, parentPort } = require('node:worker_threads');
const { Session } = require('node:inspector/promises');
let last = Atomics.load(beat, 0), since = Date.now(), done = false;
const t = setInterval(async () => {
  const v = Atomics.load(beat, 0);
  if (v !== last) { last = v; since = Date.now(); return; }
  if (done || Date.now() - since < 100) return;                // stalled for 100 ms?
  done = true;               // keep the interval: a Session alone does not keep the worker alive
  const s = new Session(); s.connectToMainThread();
  const paused = new Promise((r) => s.once('Debugger.paused', r));
  await s.post('Debugger.enable'); await s.post('Debugger.pause');
  const { params } = await paused;
  const frames = params.callFrames.slice(0, 3).map((f) => (f.functionName || '(anonymous)') + ':' + (f.location.lineNumber + 1));
  await s.post('Debugger.resume'); s.disconnect();
  parentPort.postMessage(frames); clearInterval(t);
}, 5);`, { eval: true, workerData: beat })
  .on('message', (frames) => console.log('main thread was stuck in:', frames));

function slowCulprit(ms) { const e = performance.now() + ms; while (performance.now() < e); }
setTimeout(() => slowCulprit(1000), 300);
