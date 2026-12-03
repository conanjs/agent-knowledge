// watchdog.mjs: can a worker thread notice that the main thread is stuck, and can it read the main thread's stack?
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Runs in Bun, Deno and Node.js.
// The main thread bumps a shared counter every 5 ms (Atomics.add). The worker reads it every 10 ms; when the counter has
// not moved for 50 ms it reports a stall, and (step 2) asks node:inspector, connected to the main thread, to pause it and
// name the function on top of its stack. The main thread then runs `checksumAll` for 300 ms inside a timer callback.
//   open=1   the main thread calls inspector.open() first (Bun forwards a Session's Debugger commands only after that)
import { Worker } from 'node:worker_threads';
import { runtimeInfo, emit } from '../lib/probe.mjs';

function checksumAll(ms) { let h = 0; const end = performance.now() + ms; while (performance.now() < end) for (let i = 0; i < 1000; i++) h = (h * 31 + i) | 0; return h; }

const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const openInspector = argv.includes('open=1');
let opened = null;
if (openInspector) { // Bun: Session forwards Debugger commands only after inspector.open() on the main thread
  try { const ins = await import('node:inspector'); ins.open(0, '127.0.0.1'); opened = 'ok ' + ins.url(); } catch (e) { opened = e.name + ': ' + e.message; }
}
const sab = new SharedArrayBuffer(8);
const counter = new Int32Array(sab);
const workerSrc = `
const { parentPort, workerData } = require('node:worker_threads');
const counter = new Int32Array(workerData.sab);
const report = {};
let session = null;
try {
  const inspector = require('node:inspector');
  session = new inspector.Session();
  session.connectToMainThread();
  report.connectToMainThread = 'ok';
  session.on('Debugger.paused', (m) => {
    const f = m.params.callFrames?.[0];
    report.pausedTopFrame = f ? (f.functionName || '(anonymous)') + ' line ' + (f.location?.lineNumber + 1) : 'no frames';
    report.pausedFrames = (m.params.callFrames || []).slice(0, 4).map((c) => c.functionName || '(anonymous)');
    session.post('Debugger.resume', () => {});
  });
  session.post('Debugger.enable', (err) => { report.debuggerEnable = err ? 'error: ' + (err.message || err) : 'ok'; });
} catch (e) { report.inspectorError = e.name + ': ' + e.message; }
let last = Atomics.load(counter, 0), lastChange = performance.now(), stalled = false, stallStart = 0;
const ia = new Int32Array(new SharedArrayBuffer(4));
const end = performance.now() + workerData.runMs;
function loop() {
  while (performance.now() < end) {
    Atomics.wait(ia, 0, 0, 10);
    const v = Atomics.load(counter, 0), t = performance.now();
    if (v !== last) {
      if (stalled) { report.stallSeenMs = Math.round(t - stallStart); stalled = false; }
      last = v; lastChange = t;
    } else if (!stalled && t - lastChange >= 50) {
      stalled = true; stallStart = lastChange; report.detectedAfterMs = Math.round(t - lastChange);
      if (session && report.debuggerEnable === 'ok') {
        try { session.post('Debugger.pause', (err) => { report.pauseReply = err ? 'error: ' + (err.message || err) : 'ok'; }); }
        catch (e) { report.pauseError = e.name + ': ' + e.message; }
        // Give the worker's own event loop a turn so that inspector replies and events can arrive.
        return setTimeout(loop, 0);
      }
    }
  }
  parentPort.postMessage(report);
}
setTimeout(loop, 20);
`;
const worker = new Worker(workerSrc, { eval: true, workerData: { sab, runMs: 1500 } });
const ticker = setInterval(() => Atomics.add(counter, 0, 1), 5);
await new Promise((r) => worker.once('online', r));
await new Promise((r) => setTimeout(r, 300));
const t0 = performance.now();
const h = await new Promise((r) => setTimeout(() => r(checksumAll(300)), 0));
const blockMs = Math.round(performance.now() - t0);
const report = await new Promise((r) => worker.once('message', r));
clearInterval(ticker);
await worker.terminate();
emit({ ...runtimeInfo(), case: 'watchdog', inspectorOpenOnMain: opened, blockMs, checksum: h, ...report });
