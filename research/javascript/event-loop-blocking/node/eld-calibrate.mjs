// eld-calibrate.mjs: calibrates perf_hooks.monitorEventLoopDelay against known blocks.
// For each resolution R and block size B, `trials` times: a fresh histogram is enabled, the loop idles 4R + 20 ms, then a
// timer callback at a random phase within one R spins busyWait(B), the loop idles 4R + 20 ms again, and the histogram is
// read (nanoseconds, printed in ms). One idle window per resolution gives the baseline (what a sample is with no block).
// Usage: node eld-calibrate.mjs [--res=1,10,20] [--blocks=5,20,50,100,250] [--trials=5] [--iteration=false]
//   --iteration=true uses { samplePerIteration: true } (Node.js >= 24.19.0); then --res is only a label.
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { busyWait, runtimeInfo, emit } from '../lib/probe.mjs';
import { sleep, arg, eldMs, r3 } from './common.mjs';

const resList = arg('res', [1, 10, 20]);
const blocks = arg('blocks', [5, 20, 50, 100, 250]);
const trials = arg('trials', 5);
const iteration = arg('iteration', false);
emit({ case: 'eld-calibrate', mode: iteration ? 'samplePerIteration' : 'interval', ...runtimeInfo(), resList, blocks, trials });

const make = (R) => (iteration ? monitorEventLoopDelay({ samplePerIteration: true }) : monitorEventLoopDelay({ resolution: R }));

for (const R of (iteration ? [0] : resList)) {
  const idleMs = Math.max(500, 50 * R);
  // Baseline: the loop idles with only the histogram's own timer (interval mode) or a keep-alive timer (iteration mode).
  {
    const h = make(R); h.enable(); await sleep(idleMs); h.disable();
    emit({ kind: 'idle', resolutionMs: R, idleMs, ...eldMs(h) });
  }
  for (const B of blocks) {
    for (let t = 1; t <= trials; t++) {
      const h = make(R); h.enable();
      await sleep(4 * R + 20);
      const phase = r3(Math.random() * Math.max(R, 1));
      await sleep(phase);
      busyWait(B);
      await sleep(4 * R + 20);
      h.disable();
      const s = eldMs(h);
      emit({ kind: 'block', resolutionMs: R, blockMs: B, trial: t, phaseMs: phase, ...s,
        maxMinusResolutionMs: r3(s.maxMs - R), maxOverBlock: r3(s.maxMs / B) });
    }
  }
}
// exceeds: the docs say it counts delays over "the maximum 1 hour event loop delay threshold"; print it once more after a 1 s block.
{
  const h = make(10); h.enable(); await sleep(30); busyWait(1000); await sleep(30); h.disable();
  emit({ kind: 'exceeds-check', blockMs: 1000, ...eldMs(h) });
}
