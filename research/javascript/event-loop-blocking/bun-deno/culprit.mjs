// culprit.mjs: a program with ONE known blocking function, used to check that a CPU profile names it.
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Runs in Bun, Deno and Node.js.
// `checksumAll` spins about 300 ms inside a timer callback; everything else is idle. The heartbeat reports the gap, and a
// profile written with --cpu-prof should put `checksumAll` at the top of self time.
import { startHeartbeat, runtimeInfo, emit } from '../lib/probe.mjs';

function checksumAll(rounds) {              // the culprit: pure JavaScript work on the main thread
  let h = 0;
  const end = performance.now() + rounds;
  while (performance.now() < end) for (let i = 0; i < 1000; i++) h = (h * 31 + i) | 0;
  return h;
}
function handleReport() { return checksumAll(300); }   // what a request handler or a timer would call

const hb = startHeartbeat({ intervalMs: 1, longGapMs: 50 });
await new Promise((r) => setTimeout(r, 200));
hb.mark('handleReport');
const h = await new Promise((r) => setTimeout(() => r(handleReport()), 0));
await new Promise((r) => setTimeout(r, 200));
const s = hb.stop();
emit({ ...runtimeInfo(), case: 'culprit', checksum: h, gapMax: s.gapMax, longSpans: s.longSpans, marks: s.marks });
