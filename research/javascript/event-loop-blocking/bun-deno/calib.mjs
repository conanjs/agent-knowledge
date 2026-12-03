// calib.mjs: calibrates two blocking detectors against known blocks, in Bun 1.4.5 and Deno 2.9.8 (runs in Node.js too).
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno).
//
//   mode=hb  interval=<ms>     the shared probe heartbeat (lib/probe.mjs) at that interval
//   mode=eld resolution=<ms>   node:perf_hooks monitorEventLoopDelay({ resolution }) on its own (no heartbeat running)
//   mode=cost                  what the heartbeat itself costs: process.cpuUsage() over 2 s of idle time with no heartbeat,
//                              a 10 ms heartbeat and a 1 ms heartbeat (no blocks)
//   blocks=5,20,50,100,250     the known blocks: busyWait(ms) on the main thread, one per window
//
// Each block sits in its own window: 200 ms idle, the block, 200 ms idle. One JSON line per block.
// hb:  gapCoveringBlockMs = the heartbeat gap that contains the block's start (what the probe says the block was);
//      maxOtherGapMs = the largest other gap in the window (the noise floor the block must stand out from).
// eld: the histogram of that window, in milliseconds (the API reports nanoseconds).
import { startHeartbeat, busyWait, runtimeInfo, emit } from '../lib/probe.mjs';
import { monitorEventLoopDelay } from 'node:perf_hooks';

const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const args = Object.fromEntries(argv.map((a) => a.split('=')));
const mode = args.mode ?? 'hb';
const blocks = (args.blocks ?? '5,20,50,100,250').split(',').map(Number);
const idleMs = Number(args.idle ?? 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : x);
const ms = (ns) => (ns === undefined || ns === null ? ns : r3(Number(ns) / 1e6));
const info = runtimeInfo();

await sleep(300); // let startup work (module loading, JIT warm-up of the timers) finish

if (mode === 'cost') {
  const proc = globalThis.process ?? (await import('node:process')).default;
  for (const intervalMs of [0, 10, 1, 0]) {
    const hb = intervalMs ? startHeartbeat({ intervalMs, longGapMs: 1e9 }) : null;
    const c0 = proc.cpuUsage(); const t0 = performance.now();
    await sleep(2000);
    const c = proc.cpuUsage(c0); const wallMs = performance.now() - t0;
    const s = hb?.stop();
    emit({ ...info, case: 'calib-cost', heartbeatIntervalMs: intervalMs || 'none', wallMs: r3(wallMs), userMs: r3(c.user / 1000), systemMs: r3(c.system / 1000),
      cpuPctOfOneCore: r3(((c.user + c.system) / 1000 / wallMs) * 100), ticks: s?.ticks ?? 0, ticksPerSecond: s ? r3(s.ticks / (wallMs / 1000)) : 0 });
  }
}

for (const blockMs of mode === 'cost' ? [] : blocks) {
  if (mode === 'hb') {
    const intervalMs = Number(args.interval ?? 1);
    const hb = startHeartbeat({ intervalMs, longGapMs: 0, keepSpans: 100000 });
    await sleep(idleMs);
    hb.mark('block');
    const t0 = performance.now(); busyWait(blockMs); const actual = performance.now() - t0;
    await sleep(idleMs);
    const s = hb.stop();
    const at = s.marks[0].atMs;
    const cover = s.longSpans.find((sp) => sp.startMs <= at && at < sp.startMs + sp.gapMs);
    const others = s.longSpans.filter((sp) => sp !== cover).map((sp) => sp.gapMs);
    emit({
      ...info, case: 'calib-hb', intervalMs, blockMs, blockActualMs: r3(actual),
      gapCoveringBlockMs: cover?.gapMs ?? null, errorMs: cover ? r3(cover.gapMs - actual) : null,
      maxOtherGapMs: Math.max(...others), gapP50: s.gapP50, gapP90: s.gapP90, gapP99: s.gapP99, gapMax: s.gapMax,
      ticks: s.ticks, gapsOver16: s.gapsOver16, gapsOver50: s.gapsOver50,
    });
  } else if (mode === 'eld') {
    const resolution = Number(args.resolution ?? 10);
    const h = monitorEventLoopDelay({ resolution });
    h.enable();
    await sleep(idleMs);
    const t0 = performance.now(); busyWait(blockMs); const actual = performance.now() - t0;
    await sleep(idleMs);
    h.disable();
    let p50, p99;
    try { p50 = h.percentile(50); p99 = h.percentile(99); } catch (e) { p50 = p99 = `throws ${e.name}`; }
    emit({
      ...info, case: 'calib-eld', resolution, blockMs, blockActualMs: r3(actual),
      count: h.count, min: ms(h.min), max: ms(h.max), mean: ms(h.mean), stddev: ms(h.stddev),
      p50: typeof p50 === 'string' ? p50 : ms(p50), p99: typeof p99 === 'string' ? p99 : ms(p99),
      exceeds: h.exceeds, maxMinusBlockMs: r3(Number(h.max) / 1e6 - actual),
    });
    h.reset();
  }
}
