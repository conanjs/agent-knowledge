// gc-observe.mjs: garbage collection as event-loop blocking, seen by PerformanceObserver 'gc' entries and the heartbeat.
// Phases (the heartbeat at 1 ms runs throughout; allocation is chunked with setImmediate so the allocation loop itself
// never holds the thread for more than a few ms):
//   churn:  1 s of short-lived allocation (young-generation collections, "scavenges");
//   growth: objects kept alive until about --retain-mb of heap (old-generation growth; V8 marks concurrently and pauses briefly);
//   forced: global.gc() on that heap (needs --expose-gc): one full, atomic collection on the main thread.
// For each phase: GC entries by kind (count, total and max duration) and the heartbeat's longest gaps; for the 5 longest GC
// entries, the longest heartbeat gap that overlaps them. Run with --trace-gc to get V8's own one-line-per-GC log on stdout.
// Usage: node [--expose-gc] [--trace-gc] gc-observe.mjs [--retain-mb=300]
import { PerformanceObserver, performance, constants } from 'node:perf_hooks';
import { startHeartbeat, runtimeInfo, emit } from '../lib/probe.mjs';
import { arg, r3 } from './common.mjs';

const retainMb = arg('retain-mb', 300);
const kindName = { [constants.NODE_PERFORMANCE_GC_MAJOR]: 'major', [constants.NODE_PERFORMANCE_GC_MINOR]: 'minor',
  [constants.NODE_PERFORMANCE_GC_INCREMENTAL]: 'incremental', [constants.NODE_PERFORMANCE_GC_WEAKCB]: 'weakcb' };
if (constants.NODE_PERFORMANCE_GC_MINOR_MARK_SWEEP !== undefined) kindName[constants.NODE_PERFORMANCE_GC_MINOR_MARK_SWEEP] = 'minor-mark-sweep';
emit({ case: 'gc-observe', ...runtimeInfo(), retainMb, exposeGc: typeof globalThis.gc === 'function', execArgv: process.execArgv });

let entries = [];
const obs = new PerformanceObserver((list) => { for (const e of list.getEntries()) entries.push({ start: e.startTime, dur: e.duration, kind: kindName[e.detail?.kind] ?? e.detail?.kind, flags: e.detail?.flags }); });
obs.observe({ entryTypes: ['gc'] });
const tick = () => new Promise((r) => setImmediate(r));

async function phase(name, body) {
  entries = [];
  const t0 = performance.now(); const hb = startHeartbeat({ intervalMs: 1, longGapMs: 8, keepSpans: 2000 });
  const info = await body();
  await new Promise((r) => setTimeout(r, 50));
  const g = hb.stop(); await tick();
  const spans = g.longSpans.map((s) => ({ from: t0 + s.startMs, to: t0 + s.startMs + s.gapMs, gap: s.gapMs }));
  const byKind = {};
  for (const e of entries) { const k = (byKind[e.kind] ??= { count: 0, totalMs: 0, maxMs: 0 }); k.count++; k.totalMs += e.dur; k.maxMs = Math.max(k.maxMs, e.dur); }
  for (const k of Object.values(byKind)) { k.totalMs = r3(k.totalMs); k.maxMs = r3(k.maxMs); }
  const longest = [...entries].sort((a, b) => b.dur - a.dur).slice(0, 5).map((e) => {
    const over = spans.filter((s) => s.from <= e.start + e.dur && s.to >= e.start);
    return { kind: e.kind, flags: e.flags, durMs: r3(e.dur), atMs: r3(e.start - t0), overlappingGapMs: over.length ? Math.max(...over.map((s) => s.gap)) : null };
  });
  const mu = process.memoryUsage();
  emit({ kind: 'phase', name, ...info, gcByKind: byKind, longestGc: longest, hbGapMax: g.gapMax, hbGapP99: g.gapP99,
    hbGapsOver16: g.gapsOver16, hbGapsOver50: g.gapsOver50, heapUsedMb: Math.round(mu.heapUsed / 2 ** 20), rssMb: Math.round(mu.rss / 2 ** 20) });
}

await phase('churn', async () => {
  const end = performance.now() + 1000; let made = 0;
  while (performance.now() < end) { let a = []; for (let i = 0; i < 20000; i++) a.push({ i, s: 'x' + i }); made += a.length; a = null; await tick(); }
  return { objectsMade: made };
});
const kept = [];
await phase('growth', async () => {
  // about 80 bytes per kept object (an object with two fields and a short string)
  const target = (retainMb * 2 ** 20) / 80; let i = 0;
  while (kept.length < target) { for (let k = 0; k < 20000; k++, i++) kept.push({ i, s: 'k' + i }); await tick(); }
  return { objectsKept: kept.length };
});
if (typeof globalThis.gc === 'function') {
  await phase('forced', async () => { const t = performance.now(); globalThis.gc(); return { gcCallMs: r3(performance.now() - t), objectsKept: kept.length }; });
}
obs.disconnect();
