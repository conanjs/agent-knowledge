// elu-calibrate.mjs: event-loop utilization (ELU) against known work, next to the heartbeat and monitorEventLoopDelay.
// Cases (each a ~1 s window measured with performance.eventLoopUtilization(start)):
//   idle; one 100 ms block; one 250 ms block; spawnSync('sleep', ['1']) (ELU 1 with little CPU);
//   saturated: a setImmediate chain of 0.5 ms steps for 1 s (busy all the time, but no single long block);
//   batch: 2000 x 0.5 ms immediates queued at once (the same work as one ~1 s block);
//   worker: the main thread reads worker.performance.eventLoopUtilization() of a worker that idles, then spins 500 ms of 1 s.
// Usage: node elu-calibrate.mjs [--skip-spawn] [--grace=30]
// WINDOWS COPY (tracker T-168, 2026-12-03) of node/elu-calibrate.mjs. Two changes: the import paths, and the spawnSync case:
// Windows has no `sleep` program on PATH, so the blocking child is `node -e "setTimeout(() => {}, 1000)"` (the same Node.js
// binary), case name spawnSync-node-sleep-1s. The main thread still waits about 1 s inside spawnSync with almost no CPU.
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import { startHeartbeat, busyWait, runtimeInfo, emit } from '../../lib/probe.mjs';
import { sleep, arg, window, eldMs, r3 } from '../../node/common.mjs';

const grace = arg('grace', 30); // ms the meters keep running after the case ends; --grace=0 shows the lost-block pitfall

emit({ case: 'elu-calibrate', ...runtimeInfo() });

async function measure(name, body) {
  await sleep(100);
  const h = monitorEventLoopDelay({ resolution: 10 }); h.enable();
  const hb = startHeartbeat({ intervalMs: 1, longGapMs: 50 });
  const w = window();
  await body();
  const s = w.stop();
  // Grace: a heartbeat or histogram only records a block when its next callback runs. Stopping them in the same
  // callback that ends the block would lose it (the first prelim run did that: see findings, node-l6).
  await sleep(grace);
  const g = hb.stop(); h.disable(); const e = eldMs(h);
  emit({ kind: 'case', name, graceMs: grace, ...s, hbGapMax: g.gapMax, hbGapP99: g.gapP99, hbGapsOver50: g.gapsOver50, eldCount: e.count, eldMaxMs: e.maxMs, eldP99Ms: e.p99Ms, eldMeanMs: e.meanMs });
}

await measure('idle-1s', () => sleep(1000));
await measure('block-100ms-in-1s', async () => { await sleep(450); busyWait(100); await sleep(450); });
await measure('block-250ms-in-1s', async () => { await sleep(375); busyWait(250); await sleep(375); });
if (!process.argv.includes('--skip-spawn')) await measure('spawnSync-node-sleep-1s', async () => { spawnSync(process.execPath, ['-e', 'setTimeout(() => {}, 1000)']); });
await measure('saturated-immediate-chain-1s', () => new Promise((resolve) => {
  const end = performance.now() + 1000;
  const step = () => { busyWait(0.5); if (performance.now() < end) setImmediate(step); else resolve(); };
  setImmediate(step);
}));
await measure('batch-2000x0.5ms-immediates', () => new Promise((resolve) => {
  let left = 2000;
  for (let i = 0; i < 2000; i++) setImmediate(() => { busyWait(0.5); if (--left === 0) resolve(); });
}));

// Worker ELU, read from the main thread.
const src = `
const { parentPort } = require('node:worker_threads');
const busy = (ms) => { const e = performance.now() + ms; while (performance.now() < e); };
parentPort.on('message', (m) => { if (m === 'spin') { setTimeout(() => busy(500), 250); } if (m === 'exit') process.exit(0); });
parentPort.postMessage('ready');`;
const worker = new Worker(src, { eval: true });
await new Promise((r) => worker.once('message', r));
await sleep(200);
for (const phase of ['worker-idle-1s', 'worker-spins-500ms-of-1s']) {
  const w0 = worker.performance.eventLoopUtilization(); const m = window();
  if (phase !== 'worker-idle-1s') worker.postMessage('spin');
  await sleep(1000);
  const we = worker.performance.eventLoopUtilization(w0); const ms = m.stop();
  emit({ kind: 'worker', name: phase, workerElu: r3(we.utilization), workerActiveMs: r3(we.active), workerIdleMs: r3(we.idle), mainElu: ms.elu });
}
worker.postMessage('exit');
