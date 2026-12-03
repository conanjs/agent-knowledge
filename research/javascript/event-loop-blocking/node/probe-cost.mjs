// probe-cost.mjs: what does measuring cost? An otherwise idle process runs windows of `--ms` each, with one meter on at a
// time: none, the probe heartbeat at 1 ms and 10 ms, monitorEventLoopDelay at resolution 1 and 10 ms, and (Node.js >= 24.19)
// monitorEventLoopDelay({ samplePerIteration: true }). Per window: ELU, CPU time (process.cpuUsage) and loop iterations.
// Each meter's own ELU is the share of wall time its callbacks keep the loop out of the kernel's poll call.
// Usage: node probe-cost.mjs [--ms=3000] [--rounds=2]
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { startHeartbeat, runtimeInfo, emit } from '../lib/probe.mjs';
import { sleep, arg, window, r3 } from './common.mjs';

const ms = arg('ms', 3000); const rounds = arg('rounds', 2);
emit({ case: 'probe-cost', ...runtimeInfo(), ms, rounds });
const loops = () => performance.nodeTiming.uvMetricsInfo?.loopCount ?? NaN;

const meters = {
  none: () => ({ stop() {} }),
  'probe-1ms': () => { const hb = startHeartbeat({ intervalMs: 1 }); return { stop: () => hb.stop() } },
  'probe-10ms': () => { const hb = startHeartbeat({ intervalMs: 10 }); return { stop: () => hb.stop() } },
  'eld-res1': () => { const h = monitorEventLoopDelay({ resolution: 1 }); h.enable(); return { stop: () => h.disable() } },
  'eld-res10': () => { const h = monitorEventLoopDelay({ resolution: 10 }); h.enable(); return { stop: () => h.disable() } },
  'eld-iteration': () => { const h = monitorEventLoopDelay({ samplePerIteration: true }); h.enable(); return { stop: () => h.disable() } },
};
for (let r = 1; r <= rounds; r++) {
  for (const [name, start] of Object.entries(meters)) {
    await sleep(200);
    const l0 = loops(); const w = window(); const m = start();
    await sleep(ms);
    m.stop(); const s = w.stop(); const l = loops() - l0;
    emit({ kind: 'window', round: r, meter: name, ...s, cpuMsPerSec: r3(((s.cpuUserMs + s.cpuSystemMs) * 1000) / s.wallMs), loopIterations: l });
  }
}
