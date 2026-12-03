// watchdog.mjs: a worker thread watches the main thread through shared memory and, when the main thread stalls, tries to
// capture what it is running, with the inspector connected to the main thread from the worker.
//   Main thread: a 5 ms setInterval increments a shared counter (the heartbeat). After 300 ms it calls slowCulprit(--block).
//   Worker: every 5 ms (its own timers) it reads the counter; no change for --threshold ms → "stall detected". Then, by --capture:
//     none    detection only;
//     pause   inspector.Session#connectToMainThread() + Debugger.enable + Debugger.pause → the call frames of the paused
//             main thread, then Debugger.resume;
//     profile the same session + Profiler.start at detection, Profiler.stop when the counter moves again → top self-time function.
// Prints one JSON line: wall-clock times (performance.timeOrigin + performance.now(), comparable across threads) of block
// start/end, detection, pause; detection delay; captured frames or top functions; how much the capture lengthened the block.
// Usage: node watchdog.mjs [--capture=none|pause|profile] [--block=1000] [--threshold=100]
import { Worker } from 'node:worker_threads';
import { emit, runtimeInfo } from '../lib/probe.mjs';
import { arg, sleep, r3 } from './common.mjs';
import { slowCulprit, wallNow } from './culprit-lib.mjs';

const capture = arg('capture', 'pause'); const block = arg('block', 1000); const threshold = arg('threshold', 100);
const sab = new SharedArrayBuffer(4); const beat = new Int32Array(sab);
const worker = new Worker(new URL('./watchdog-worker.mjs', import.meta.url), { workerData: { sab, capture, threshold } });
const results = [];
worker.on('message', (m) => results.push(m));
await new Promise((r) => { const f = (m) => { if (m.ready) { worker.off('message', f); r(); } }; worker.on('message', f); });
const iv = setInterval(() => Atomics.add(beat, 0, 1), 5);
await sleep(300);
const t0 = wallNow();
slowCulprit(block);
const t1 = wallNow();
await sleep(300);
clearInterval(iv);
worker.postMessage('done');
await new Promise((r) => worker.on('exit', r));
const report = results.find((m) => m.stall) ?? {};
emit({ case: 'watchdog', capture, ...runtimeInfo(), blockRequestedMs: block, thresholdMs: threshold,
  blockActualMs: r3(t1 - t0),
  detectedAfterBlockStartMs: report.detectedWall ? r3(report.detectedWall - t0) : null,
  pausedAfterDetectMs: report.pausedWall ? r3(report.pausedWall - report.detectedWall) : null,
  // how long the main thread sat in the debugger pause (from the paused event reaching the worker to the resume reply):
  // extra blocking a work-bound culprit would suffer (this culprit is time-bound, so blockActualMs does not grow)
  pauseHeldMs: report.resumedWall ? r3(report.resumedWall - report.pausedWall) : null,
  frames: report.frames ?? null, profileTop: report.profileTop ?? null, errors: results.filter((m) => m.error).map((m) => m.error) });
