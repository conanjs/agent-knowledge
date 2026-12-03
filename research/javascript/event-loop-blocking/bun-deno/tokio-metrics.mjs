// tokio-metrics.mjs: two known blocks (200 ms at t = 1.1 s, 100 ms at t = 2.1 s) in an otherwise idle Deno program, run with
// DENO_TOKIO_METRICS=1 DENO_TOKIO_METRICS_INTERVAL=500. Deno then prints tokio's RuntimeMetrics to stderr every 500 ms;
// total_busy_duration / elapsed of each interval is a utilization figure for the one thread that runs JavaScript.
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Deno only.
import { busyWait, emit } from '../lib/probe.mjs';
const t0 = performance.now();
const at = () => Math.round(performance.now() - t0);
setTimeout(() => { const s = at(); busyWait(200); emit({ case: 'tokio-metrics-block', blockMs: 200, startMs: s }); }, 1100);
setTimeout(() => { const s = at(); busyWait(100); emit({ case: 'tokio-metrics-block', blockMs: 100, startMs: s }); }, 2100);
setTimeout(() => emit({ case: 'tokio-metrics-end', atMs: at() }), 3300);
