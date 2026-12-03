// api-matrix.mjs: which Node.js measurement APIs exist in this runtime, and what they report for a KNOWN block.
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Runs in Bun 1.4.5, Deno 2.9.8 and Node.js.
// One JSON line per API: { api, present, ...what it returned }. Known truths: busyWait(100) blocks the thread for 100 ms of
// CPU (central processing unit) time, and a 300 ms window with one 100 ms block has a utilization of about 1/3.
// Deno: run with --v8-flags=--expose-gc so that globalThis.gc exists (Bun has Bun.gc).
import { busyWait, runtimeInfo, emit } from '../lib/probe.mjs';

const info = runtimeInfo();
const out = (api, obj) => emit({ runtime: info.runtime, version: info.version, api, ...obj });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : x);
const safe = async (api, fn) => { try { await fn(); } catch (e) { out(api, { present: 'throws', error: `${e?.name}: ${e?.message}`.slice(0, 200) }); } };
const forceGc = () => (globalThis.Bun ? Bun.gc(true) : typeof globalThis.gc === 'function' ? globalThis.gc() : 'no gc()');

// 1. performance.eventLoopUtilization on the GLOBAL performance object, before node:perf_hooks is imported.
out('global performance.eventLoopUtilization (before importing node:perf_hooks)', { present: typeof performance.eventLoopUtilization });

const ph = await import('node:perf_hooks');
await sleep(50);

// 2. eventLoopUtilization: delta over a 300 ms window holding one 100 ms block.
await safe('perf_hooks.performance.eventLoopUtilization', async () => {
  const elu = ph.performance.eventLoopUtilization;
  if (typeof elu !== 'function') return out('perf_hooks.performance.eventLoopUtilization', { present: false });
  const a = elu();
  await sleep(100); busyWait(100); await sleep(100);
  const d = elu(a);
  out('perf_hooks.performance.eventLoopUtilization', { present: true, first: a, delta: d, expected: 'utilization about 0.33 (100 ms busy in a 300 ms window)' });
});
out('global performance.eventLoopUtilization (after importing node:perf_hooks)', { present: typeof performance.eventLoopUtilization });

// 3. monitorEventLoopDelay: one histogram over a window with one 100 ms block; is it a new object per call?
await safe('perf_hooks.monitorEventLoopDelay', async () => {
  if (typeof ph.monitorEventLoopDelay !== 'function') return out('perf_hooks.monitorEventLoopDelay', { present: false });
  const h = ph.monitorEventLoopDelay({ resolution: 10 });
  const h2 = ph.monitorEventLoopDelay({ resolution: 20 });
  h.enable();
  await sleep(100); busyWait(100); await sleep(100);
  h.disable();
  out('perf_hooks.monitorEventLoopDelay', {
    present: true, sameObjectOnSecondCall: h === h2, ctor: h?.constructor?.name,
    countAfter100msBlock: Number(h.count), minMs: r3(h.min / 1e6), maxMs: r3(h.max / 1e6), meanMs: r3(h.mean / 1e6),
    p99Ms: r3(h.percentile(99) / 1e6), exceeds: Number(h.exceeds), expected: 'max about 100 ms (Node.js records the whole interval, about 100 + resolution)',
  });
  let bad; try { ph.monitorEventLoopDelay({ resolution: 0 }); bad = 'accepted'; } catch (e) { bad = `${e.name} ${e.code ?? ''}`.trim(); }
  out('perf_hooks.monitorEventLoopDelay({resolution:0})', { present: true, result: bad });
});

// 4. createHistogram + recordDelta (the building block for a hand-made delay monitor).
await safe('perf_hooks.createHistogram', async () => {
  if (typeof ph.createHistogram !== 'function') return out('perf_hooks.createHistogram', { present: false });
  const h = ph.createHistogram();
  h.recordDelta(); busyWait(20); h.recordDelta();
  out('perf_hooks.createHistogram', { present: true, recordDeltaAfter20msMs: r3(h.max / 1e6), count: Number(h.count) });
});

// 5. PerformanceObserver gc entries.
await safe('PerformanceObserver gc', async () => {
  const PO = ph.PerformanceObserver;
  const supported = PO?.supportedEntryTypes ?? null;
  const globalSupported = globalThis.PerformanceObserver?.supportedEntryTypes ?? null;
  const entries = [];
  let observeError = null;
  const obs = new PO((list) => { for (const e of list.getEntries()) entries.push({ name: e.name, duration: r3(e.duration), kind: e.detail?.kind ?? e.kind ?? null }); });
  try { obs.observe({ entryTypes: ['gc'] }); } catch (e) { observeError = `${e.name}: ${e.message}`; }
  let junk = [];
  for (let i = 0; i < 40; i++) { junk.push(new Array(50000).fill(i)); if (junk.length > 10) junk = []; }
  const gcResult = forceGc();
  await sleep(200);
  obs.disconnect();
  out('PerformanceObserver gc', {
    present: Array.isArray(supported) && supported.includes('gc'), perfHooksSupportedEntryTypes: supported,
    globalSupportedEntryTypes: globalSupported, observeError, forcedGc: gcResult === undefined ? 'called' : String(gcResult),
    entriesReceived: entries.length, firstEntries: entries.slice(0, 3),
  });
});

// 6. process.cpuUsage: user CPU of a 100 ms busyWait (expected about 100000 µs).
await safe('process.cpuUsage', async () => {
  const proc = globalThis.process ?? (await import('node:process')).default;
  if (typeof proc.cpuUsage !== 'function') return out('process.cpuUsage', { present: false });
  const a = proc.cpuUsage(); busyWait(100); const d = proc.cpuUsage(a);
  out('process.cpuUsage', { present: true, deltaAfter100msBusy: d, expected: 'user about 100000 µs' });
  const t0 = performance.now(); const c0 = proc.cpuUsage(); await sleep(100); const c1 = proc.cpuUsage(c0);
  out('process.cpuUsage idle', { present: true, deltaAfter100msSleep: c1, wallMs: r3(performance.now() - t0) });
});

// 7. process.resourceUsage, process.memoryUsage, process.hrtime.bigint.
await safe('process.resourceUsage', async () => {
  const proc = globalThis.process ?? (await import('node:process')).default;
  const ru = typeof proc.resourceUsage === 'function' ? proc.resourceUsage() : null;
  out('process.resourceUsage', { present: !!ru, sample: ru && { userCPUTime: ru.userCPUTime, systemCPUTime: ru.systemCPUTime, maxRSS: ru.maxRSS, voluntaryContextSwitches: ru.voluntaryContextSwitches, involuntaryContextSwitches: ru.involuntaryContextSwitches } });
  const mu = typeof proc.memoryUsage === 'function' ? proc.memoryUsage() : null;
  out('process.memoryUsage', { present: !!mu, keys: mu && Object.keys(mu), sample: mu });
  out('process.hrtime.bigint', { present: typeof proc.hrtime?.bigint === 'function' });
});

// 8. setImmediate: present? cost of one loop turn (1000 chained immediates).
await safe('setImmediate', async () => {
  if (typeof setImmediate !== 'function') return out('setImmediate', { present: false });
  const t0 = performance.now();
  await new Promise((resolve) => { let n = 0; const step = () => (++n < 1000 ? setImmediate(step) : resolve()); setImmediate(step); });
  const per = (performance.now() - t0) / 1000;
  // setImmediate scheduled from a timer runs before a 0 ms timer scheduled at the same time?
  const order = await new Promise((resolve) => setTimeout(() => { const o = []; setTimeout(() => o.push('timeout'), 0); setImmediate(() => o.push('immediate')); setTimeout(() => resolve(o), 20); }, 5));
  out('setImmediate', { present: true, meanMsPerChainedImmediate: r3(per), orderFromInsideATimer: order.join(' ') });
});

// 9. performance.timerify + 'function' entries; performance.nodeTiming.
await safe('performance.timerify', async () => {
  const p = ph.performance;
  out('performance.timerify', { present: typeof p.timerify === 'function' });
  out('performance.nodeTiming', { present: !!p.nodeTiming, keys: p.nodeTiming ? Object.keys(p.nodeTiming).concat(Object.keys(Object.getPrototypeOf(p.nodeTiming) ?? {})).slice(0, 20) : null, idleTime: p.nodeTiming?.idleTime ?? null, loopStart: p.nodeTiming?.loopStart ?? null });
});

// 10. A worker's own ELU (worker.performance.eventLoopUtilization) while the worker spins 100 ms.
await safe('worker.performance.eventLoopUtilization', async () => {
  const { Worker } = await import('node:worker_threads');
  const code = `const { parentPort } = require('node:worker_threads'); parentPort.on('message', (ms) => { const e = performance.now() + ms; while (performance.now() < e); parentPort.postMessage('done'); });`;
  const w = new Worker(code, { eval: true });
  await new Promise((r) => w.once('online', r));
  const has = typeof w.performance?.eventLoopUtilization === 'function';
  let delta = null;
  if (has) {
    const a = w.performance.eventLoopUtilization();
    w.postMessage(100);
    await new Promise((r) => w.once('message', r));
    await sleep(100);
    delta = w.performance.eventLoopUtilization(a);
  }
  await w.terminate();
  out('worker.performance.eventLoopUtilization', { present: has, deltaAfter100msWorkerSpin: delta });
});

// 11. node:inspector Session and connectToMainThread (needed by a watchdog that wants the main thread's stack).
await safe('node:inspector', async () => {
  const ins = await import('node:inspector');
  const S = ins.Session ?? ins.default?.Session;
  out('node:inspector', { present: typeof S === 'function', connectToMainThread: typeof S?.prototype?.connectToMainThread, url: typeof (ins.url ?? ins.default?.url) });
});

// 12. Heap statistics (to put a GC or allocation figure next to a gap).
await safe('v8.getHeapStatistics', async () => {
  const v8 = await import('node:v8');
  const f = v8.getHeapStatistics ?? v8.default?.getHeapStatistics;
  const s = typeof f === 'function' ? f() : null;
  out('v8.getHeapStatistics', { present: typeof f === 'function', used_heap_size: s?.used_heap_size ?? null, total_heap_size: s?.total_heap_size ?? null });
});

// 13. Runtime-specific extras.
if (globalThis.Bun) {
  const jsc = await import('bun:jsc');
  out('bun:jsc', { present: true, exports: Object.keys(jsc).filter((k) => /heap|memory|profile|sampling|gc/i.test(k)).sort() });
  out('Bun.nanoseconds', { present: typeof Bun.nanoseconds === 'function' });
}
if (globalThis.Deno) {
  out('Deno.memoryUsage', { present: typeof Deno.memoryUsage === 'function', sample: typeof Deno.memoryUsage === 'function' ? Deno.memoryUsage() : null });
  out('Deno.metrics', { present: typeof Deno.metrics });
}
