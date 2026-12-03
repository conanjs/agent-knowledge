// api-matrix.mjs: which event-loop measurement APIs and flags this Node.js build has, and their defaults. One JSON line.
// Checks by calling the APIs (not by reading docs): monitorEventLoopDelay (default resolution inferred from samples in 500 ms
// of idle; invalid resolutions; whether { samplePerIteration: true } is honoured or silently ignored), eventLoopUtilization
// (performance.*, the perf_hooks.* alias, a worker's), histogram extras, uvMetricsInfo, 'gc' entries and GC kind constants,
// inspector connectToMainThread, process.report, and the profiling / report / trace flags listed by `node --help`.
// Usage: node api-matrix.mjs
import * as ph from 'node:perf_hooks';
import { Worker } from 'node:worker_threads';
import { spawnSync } from 'node:child_process';
import inspector from 'node:inspector';
import { runtimeInfo, emit } from '../lib/probe.mjs';
import { sleep, r3 } from './common.mjs';

const eluTop = ph.performance.eventLoopUtilization(); // at module top level: before the main module's first loop turn?
const out = { case: 'api-matrix', ...runtimeInfo(), eluAtTopLevel: { idle: r3(eluTop.idle), active: r3(eluTop.active), utilization: r3(eluTop.utilization) } };
const tryErr = (f) => { try { f(); return 'ok'; } catch (e) { return e.code ?? String(e); } };

out.monitorEventLoopDelay = typeof ph.monitorEventLoopDelay;
{ const h = ph.monitorEventLoopDelay(); h.enable(); await sleep(500); h.disable();
  out.eldDefault = { samplesIn500ms: h.count, minMs: r3(h.min / 1e6), p50Ms: r3(h.percentile(50) / 1e6) }; }
out.eldResolution0 = tryErr(() => ph.monitorEventLoopDelay({ resolution: 0 }));
out.eldResolution0_5 = tryErr(() => ph.monitorEventLoopDelay({ resolution: 0.5 }));
out.eldResolution1 = tryErr(() => ph.monitorEventLoopDelay({ resolution: 1 }));
out.eldSamplePerIterationArg = tryErr(() => ph.monitorEventLoopDelay({ samplePerIteration: true }));
{ // honoured? In iteration mode an idle 300 ms wait on one timer gives a handful of samples; in interval mode (10 ms) about 25.
  const h = ph.monitorEventLoopDelay({ samplePerIteration: true }); h.enable(); await sleep(300); h.disable();
  out.eldSamplePerIterationSamplesIn300ms = h.count; out.eldSamplePerIterationHonoured = h.count < 10;
}
{ const h = ph.createHistogram(); out.histogramExtras = Object.fromEntries(['cdf', 'ccdf', 'countAt', 'export', 'add', 'reset', 'percentiles'].map((m) => [m, typeof h[m] === 'function' || h[m] instanceof Map])); }
out.performanceEventLoopUtilization = typeof ph.performance.eventLoopUtilization;
out.perfHooksEventLoopUtilizationAlias = typeof ph.eventLoopUtilization;
out.uvMetricsInfo = ph.performance.nodeTiming.uvMetricsInfo ?? null;
{ const w = new Worker('setTimeout(() => {}, 50)', { eval: true }); await new Promise((r) => w.once('online', r));
  out.workerPerformanceEventLoopUtilization = typeof w.performance?.eventLoopUtilization; await new Promise((r) => w.once('exit', r)); }
out.supportedEntryTypes = ph.PerformanceObserver.supportedEntryTypes;
out.gcKindConstants = Object.keys(ph.constants).filter((k) => k.startsWith('NODE_PERFORMANCE_GC_') && !k.includes('FLAGS'));
out.connectToMainThread = typeof inspector.Session.prototype.connectToMainThread;
out.inspectorPromises = await import('node:inspector/promises').then(() => true, () => false);
out.processReport = process.report ? { signal: process.report.signal, reportOnSignal: process.report.reportOnSignal } : null;
const help = spawnSync(process.execPath, ['--help'], { encoding: 'utf8' }).stdout;
out.helpFlags = Object.fromEntries(['--cpu-prof', '--cpu-prof-interval', '--heap-prof', '--report-on-signal', '--report-signal', '--trace-event-categories', '--diagnostic-dir', '--watch'].map((f) => [f, help.includes(f + ' ') || help.includes(f + '=') || help.includes(f + '\n')]));
const v8opts = spawnSync(process.execPath, ['--v8-options'], { encoding: 'utf8' }).stdout;
out.v8Flags = Object.fromEntries(['--trace-gc', '--trace-gc-verbose', '--prof'].map((f) => [f, v8opts.includes(f + ' ') || v8opts.includes(f + '\n')]));
emit(out);
