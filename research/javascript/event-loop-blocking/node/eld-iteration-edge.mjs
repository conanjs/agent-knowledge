// eld-iteration-edge.mjs: where in the loop a 100 ms block sits decides whether monitorEventLoopDelay sees it.
// samplePerIteration mode (Node.js >= 24.19) records, per loop iteration, the time from the previous check phase to this
// prepare phase, plus the part of the poll phase that ran past the poll timeout libuv computed. A block inside an I/O
// callback (which runs inside the poll phase) is therefore only counted when the poll overran its timeout.
// Each case runs once with { samplePerIteration: true } and once with { resolution: 10 } (interval mode), never both at
// once (the interval timer would change the poll timeout). Each case starts 30 ms after enable() (the first sample of
// either mode is only a reference point), except 'block-right-after-enable', which shows what that blind spot loses.
// Usage: node eld-iteration-edge.mjs [--block=100]
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { readFile } from 'node:fs';
import { createServer } from 'node:net';
import { busyWait, runtimeInfo, emit } from '../lib/probe.mjs';
import { sleep, arg, eldMs } from './common.mjs';

const B = arg('block', 100);
const self = new URL(import.meta.url).pathname;
emit({ case: 'eld-iteration-edge', ...runtimeInfo(), blockMs: B });

const cases = {
  // the block starts in the same callback that enabled the histogram, before its first sample (no warm-up)
  'block-right-after-enable': async () => { busyWait(B); await sleep(30); },
  // the block runs in a timer callback (timers phase, between check and the next prepare)
  'timer-callback': async () => { await sleep(20); busyWait(B); await sleep(20); },
  // the block runs in a setImmediate callback (check phase)
  'immediate-callback': async () => { await sleep(20); await new Promise((r) => setImmediate(() => { busyWait(B); r(); })); await sleep(20); },
  // the block runs in an fs callback (poll phase) while no timer is pending: libuv polls with an infinite timeout
  'io-callback-no-timer': () => new Promise((r) => readFile(self, () => { busyWait(B); readFile(self, () => r()); })),
  // the same, while a 1 s timer is pending: the poll timeout is about 1000 ms, longer than the block
  'io-callback-1s-timer-pending': () => new Promise((r) => { const t = setTimeout(() => {}, 1000); readFile(self, () => { busyWait(B); readFile(self, () => { clearTimeout(t); r(); }); }); }),
  // NO block: the loop idles 300 ms. A control for the next case.
  'idle-300ms-no-block': () => sleep(300),
  // NO block: a TCP server starts listening (a new file descriptor for libuv to register), then the loop idles 300 ms.
  // The histogram reads uv_backend_timeout(), which returns 0 while a watcher change is queued; the idle wait then
  // counts as delay (a false positive), although nothing ran.
  'idle-300ms-after-new-listener': () => new Promise((r) => { const srv = createServer().listen(0, '127.0.0.1', () => setTimeout(() => srv.close(r), 300)); }),
  // the same, while a 5 ms interval runs: the poll timeout is at most 5 ms, so the block overruns it
  'io-callback-5ms-interval': () => new Promise((r) => { const t = setInterval(() => {}, 5); readFile(self, () => { busyWait(B); setTimeout(() => { clearInterval(t); r(); }, 20); }); }),
};
for (const [name, run] of Object.entries(cases)) {
  for (const mode of ['samplePerIteration', 'interval-10ms']) {
    await sleep(50);
    const h = mode === 'samplePerIteration' ? monitorEventLoopDelay({ samplePerIteration: true }) : monitorEventLoopDelay({ resolution: 10 });
    h.enable();
    // Warm-up of 30 ms (3 samples at 10 ms) before the case, except for the case that tests the first-sample blind spot.
    const warm = name === 'block-right-after-enable' ? 0 : 30;
    if (warm) await sleep(warm);
    await run(); await sleep(mode === 'samplePerIteration' ? 0 : 25); h.disable();
    const s = eldMs(h);
    const noBlock = name.includes('no-block') || name.includes('new-listener');
    emit({ kind: 'case', name, mode, warmUpMs: warm, count: s.count, maxMs: s.maxMs, p50Ms: s.p50Ms, ...(noBlock ? { falseDelayOver50ms: s.maxMs >= 50 + (mode === 'samplePerIteration' ? 0 : 10) } : { seen: s.maxMs >= 0.8 * B }) });
  }
}
