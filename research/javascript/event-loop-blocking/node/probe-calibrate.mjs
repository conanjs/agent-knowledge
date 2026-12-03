// probe-calibrate.mjs: calibrates the shared heartbeat probe (lib/probe.mjs) against known blocks, at 1 ms and 10 ms intervals.
// For each interval I and block B, `trials` times: start the heartbeat, idle 50 ms, wait a random phase within I, spin
// busyWait(B) in a timer callback, idle 50 ms, stop. Prints the longest gap and the gap minus the interval.
// Usage: node probe-calibrate.mjs [--intervals=1,10] [--blocks=5,20,50,100,250] [--trials=3]
import { startHeartbeat, busyWait, runtimeInfo, emit } from '../lib/probe.mjs';
import { sleep, arg, r3 } from './common.mjs';

const intervals = arg('intervals', [1, 10]);
const blocks = arg('blocks', [5, 20, 50, 100, 250]);
const trials = arg('trials', 3);
emit({ case: 'probe-calibrate', ...runtimeInfo(), intervals, blocks, trials });

for (const I of intervals) {
  { const hb = startHeartbeat({ intervalMs: I, longGapMs: 4 }); await sleep(1000); const s = hb.stop(); delete s.longSpans; emit({ kind: 'idle', intervalMs: I, ...s }); }
  for (const B of blocks) {
    for (let t = 1; t <= trials; t++) {
      const hb = startHeartbeat({ intervalMs: I, longGapMs: Math.min(B, 4) });
      await sleep(50); const phase = r3(Math.random() * I); await sleep(phase);
      hb.mark('block'); busyWait(B); hb.mark('end');
      await sleep(50);
      const s = hb.stop();
      emit({ kind: 'block', intervalMs: I, blockMs: B, trial: t, gapMax: s.gapMax, gapMaxMinusInterval: r3(s.gapMax - I),
        gapP50: s.gapP50, ticks: s.ticks, gapsOver16: s.gapsOver16, excessMs: s.excessMs });
    }
  }
}
