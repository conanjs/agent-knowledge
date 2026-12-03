// spin-worker.mjs (W3): runs inside a dedicated module Worker. Measures the worker's own event loop with the probe heartbeat
// (1 ms) while it runs three 250 ms busyWait blocks, then posts the summary to the page.
import { startHeartbeat, busyWait, runtimeInfo } from '/lab/lib/probe.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hb = startHeartbeat({ intervalMs: 1, longGapMs: 20 });
await sleep(300);
const blocks = [];
postMessage({ phase: 'start' });
for (let i = 0; i < 3; i++) { await sleep(100); const s = performance.now(); busyWait(250); blocks.push(Math.round((performance.now() - s) * 100) / 100); }
await sleep(300);
postMessage({ hb: hb.stop(), blocks, info: { ...runtimeInfo(), supportedEntryTypesInWorker: globalThis.PerformanceObserver?.supportedEntryTypes ?? null } });
