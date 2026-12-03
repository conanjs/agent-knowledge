// timer-floor.mjs: where does the heartbeat's gap floor come from? Compares, on one machine:
//   1. setTimeout(fn, d) chains (libuv timer + epoll/kqueue timeout in ms) for d = 1, 2, 5, 10;
//   2. Atomics.wait() sleeps of the same lengths (a futex / condition-variable wait in the kernel, no event loop);
//   3. a setImmediate chain (no sleeping at all: the cost of one loop iteration);
//   4. how stale libuv's cached loop time is (setTimeout(...)._idleStart is libuv's `uv_now` after `uv_update_time`).
//   --spin-workers=k starts k worker threads that spin for the whole run (no vCPU goes idle): if the floor then drops,
//   it comes from waking an idle (virtual) CPU, not from timer bookkeeping.
// Usage: node timer-floor.mjs [--n=300] [--spin-workers=0]
import { performance } from 'node:perf_hooks';
import { readFileSync } from 'node:fs';
import { percentile, runtimeInfo, emit } from '../lib/probe.mjs';
import { Worker } from 'node:worker_threads';
import { arg, r3 } from './common.mjs';

const n = arg('n', 300);
const spin = arg('spin-workers', 0);
const spinners = Array.from({ length: spin }, () => new Worker('for (;;) {}', { eval: true }));
const stats = (xs) => { const s = Float64Array.from(xs).sort(); return { n: s.length, min: r3(s[0]), p10: r3(percentile(s, 10)), p50: r3(percentile(s, 50)), p90: r3(percentile(s, 90)), p99: r3(percentile(s, 99)), max: r3(s[s.length - 1]) }; };
let slack = null; try { slack = Number(readFileSync('/proc/self/timerslack_ns', 'utf8')); } catch {}
emit({ case: 'timer-floor', ...runtimeInfo(), timerslackNs: slack, spinWorkers: spin });

function timeoutChain(d) {
  return new Promise((resolve) => {
    const gaps = []; let last = performance.now();
    const tick = () => { const t = performance.now(); gaps.push(t - last); last = t; if (gaps.length < n) setTimeout(tick, d); else resolve(gaps); };
    setTimeout(tick, d);
  });
}
for (const d of [1, 2, 5, 10]) emit({ kind: 'setTimeout-chain', requestedMs: d, gapMs: stats(await timeoutChain(d)) });

const i32 = new Int32Array(new SharedArrayBuffer(4));
for (const d of [0.1, 1, 2, 5, 10]) {
  const xs = [];
  for (let i = 0; i < Math.min(n, 200); i++) { const t = performance.now(); Atomics.wait(i32, 0, 0, d); xs.push(performance.now() - t); }
  emit({ kind: 'Atomics.wait', requestedMs: d, sleptMs: stats(xs) });
}

{ // setImmediate chain: one loop iteration per step, nothing sleeps.
  const steps = 20000; const t0 = performance.now();
  await new Promise((resolve) => { let k = 0; const step = () => (++k < steps ? setImmediate(step) : resolve()); setImmediate(step); });
  emit({ kind: 'setImmediate-chain', steps, usPerIteration: r3(((performance.now() - t0) * 1000) / steps) });
}

{ // Staleness of libuv's millisecond loop clock: performance.now() minus the loop time, sampled in timer callbacks.
  const d = []; let base = null;
  await new Promise((resolve) => {
    const tick = () => {
      const t = setTimeout(() => {}, 1e6); const loopMs = t._idleStart; clearTimeout(t);
      const now = performance.now(); if (base === null) base = now - loopMs;
      d.push(now - loopMs - base);
      if (d.length < n) setTimeout(tick, 1); else resolve();
    };
    setTimeout(tick, 1);
  });
  emit({ kind: 'loop-clock-offset', note: 'performance.now() - libuv loop time, minus the first sample: its spread shows the ms truncation plus any lag of the clock libuv reads', offsetMs: stats(d) });
}
for (const w of spinners) w.terminate();
