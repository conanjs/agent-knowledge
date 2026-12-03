import { monitorEventLoopDelay, performance } from 'node:perf_hooks';

const R = 10;                                    // resolution in ms
const h = monitorEventLoopDelay({ resolution: R });
h.enable();
let elu0 = performance.eventLoopUtilization();

setInterval(() => {                              // one report per second
  const elu = performance.eventLoopUtilization(elu0);
  elu0 = performance.eventLoopUtilization();
  console.log(JSON.stringify({
    eluPct: +(elu.utilization * 100).toFixed(1),
    maxMs: +(h.max / 1e6).toFixed(1),            // longest tick-to-tick time: interval + delay
    p99Ms: +(h.percentile(99) / 1e6).toFixed(1),
    samples: h.count,
  }));
  h.reset();                                     // next window starts fresh
}, 1000).unref();

// demo load: a 100 ms block every 1.5 s, for 4.5 s
const t = setInterval(() => { const e = performance.now() + 100; while (performance.now() < e); }, 1500);
setTimeout(() => clearInterval(t), 4500);
