import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
const h = monitorEventLoopDelay({ resolution: 10 }); h.enable(); let e0 = performance.eventLoopUtilization();
setInterval(() => { const e = performance.eventLoopUtilization(e0); e0 = performance.eventLoopUtilization();
  console.log(JSON.stringify({ maxMs: +(h.max / 1e6).toFixed(1), eluPct: +(e.utilization * 100).toFixed(1) })); h.reset(); }, 1000).unref();
// --- demo below this line (not part of the how-to snippet): a 100 ms busy-wait every 1.5 s, for 4.5 s
const t = setInterval(() => { const end = performance.now() + 100; while (performance.now() < end); }, 1500);
setTimeout(() => clearInterval(t), 4600);
