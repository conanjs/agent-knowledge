// gc-pause.mjs: garbage collection as main-thread blocking in Bun (JavaScriptCore) and Deno (V8), seen by the heartbeat and
// by each engine's own GC log. Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno).
// Run Bun with BUN_JSC_logGC=1, Deno with --v8-flags=--expose-gc,--trace-gc: the engine prints one line per collection,
// and the lines carry pause times to line up with the heartbeat's long gaps.
//   phase churn: 2 s of short tasks (setTimeout 0) that each allocate 20,000 small objects and drop them;
//                the heartbeat (1 ms) runs alongside. Reported: gaps, and the longest single task.
//   phase full:  keep `retainMb` (default 200) of small objects alive, then force one full collection on the main thread
//                and time it (Bun.gc(true) / gc()). The heartbeat sees the same pause as one long gap.
import { startHeartbeat, runtimeInfo, emit } from '../lib/probe.mjs';

const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const args = Object.fromEntries(argv.map((a) => a.split('=')));
const retainObjects = Number(args.retainObjects ?? 3_000_000);
const info = runtimeInfo();
const r3 = (x) => Math.round(x * 1000) / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fullGc = () => (globalThis.Bun ? Bun.gc(true) : globalThis.gc ? globalThis.gc() : null);
const mem = () => { const m = globalThis.process?.memoryUsage?.() ?? Deno.memoryUsage(); return { rssMb: r3(m.rss / 2 ** 20), heapUsedMb: r3(m.heapUsed / 2 ** 20) }; };

await sleep(200);
// Phase churn.
{
  const hb = startHeartbeat({ intervalMs: 1, longGapMs: 8 });
  let tasks = 0, maxTask = 0, sink = 0;
  const end = performance.now() + 2000;
  await new Promise((resolve) => {
    const work = () => {
      const t0 = performance.now();
      let a = [];
      for (let i = 0; i < 20000; i++) a.push({ i, s: 'x' + i, n: [i, i + 1] });
      sink += a.length; a = null;
      const d = performance.now() - t0; if (d > maxTask) maxTask = d; tasks++;
      if (performance.now() < end) setTimeout(work, 0); else resolve();
    };
    setTimeout(work, 0);
  });
  const s = hb.stop();
  emit({ ...info, case: 'gc-churn', tasks, maxTaskMs: r3(maxTask), gapP50: s.gapP50, gapP99: s.gapP99, gapMax: s.gapMax, gapsOver16: s.gapsOver16, longSpans: s.longSpans.slice(0, 12), sink, ...mem() });
}
await sleep(300);
// Phase full: a large live heap, then one forced full collection.
{
  const keep = new Array(retainObjects);
  for (let i = 0; i < retainObjects; i++) keep[i] = { i, s: 'k' + (i % 1000), next: null };
  for (let i = 1; i < retainObjects; i++) keep[i].next = keep[i - 1];
  const before = mem();
  await sleep(300);
  const hb = startHeartbeat({ intervalMs: 1, longGapMs: 8 });
  await sleep(100);
  hb.mark('forced full GC');
  const t0 = performance.now(); fullGc(); const gcMs = performance.now() - t0;
  await sleep(200);
  const s = hb.stop();
  emit({ ...info, case: 'gc-full', retainObjects, forcedFullGcMs: r3(gcMs), gapMax: s.gapMax, longSpans: s.longSpans, marks: s.marks, before, after: mem(), keepLen: keep.length });
}
