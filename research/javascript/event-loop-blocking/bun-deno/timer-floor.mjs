// timer-floor.mjs: the shortest gap each wake-up mechanism gives on an idle thread (the "gap floor" of a heartbeat probe).
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Runs in Bun, Deno and Node.js.
//   spinner=1   also runs a Worker that spins for the whole script, keeping one more CPU (central processing unit) of the
//               machine awake. If the floor then drops, the floor came from waking an idle CPU, not from the runtime's timers.
// One JSON line per mechanism: p50/p90/p99/max of N samples, in ms.
import { runtimeInfo, emit, percentile } from '../lib/probe.mjs';

const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const args = Object.fromEntries(argv.map((a) => a.split('=')));
const N = Number(args.n ?? 300);
const info = runtimeInfo();
const r3 = (x) => Math.round(x * 1000) / 1000;
const stats = (xs) => { const s = Float64Array.from(xs).sort(); return { n: xs.length, p50: r3(percentile(s, 50)), p90: r3(percentile(s, 90)), p99: r3(percentile(s, 99)), max: r3(s[s.length - 1]), min: r3(s[0]) }; };
const out = (mechanism, xs, extra = {}) => emit({ runtime: info.runtime, version: info.version, os: info.os, case: 'timer-floor', spinner: !!args.spinner, mechanism, ...stats(xs), ...extra });

let spinner = null;
if (args.spinner) {
  const { Worker } = await import('node:worker_threads');
  spinner = new Worker(`const { parentPort } = require('node:worker_threads'); const sab = new Int32Array(new SharedArrayBuffer(4)); parentPort.on('message', () => process.exit(0)); (function spin(){ const end = Date.now() + 5; while (Date.now() < end); setImmediate(spin); })();`, { eval: true });
  await new Promise((r) => spinner.once('online', r));
}

// Chained timers: the gap between one callback and the next.
async function chain(delay) {
  const xs = []; let last = performance.now();
  await new Promise((resolve) => {
    const tick = () => { const t = performance.now(); xs.push(t - last); last = t; if (xs.length < N) setTimeout(tick, delay); else resolve(); };
    setTimeout(tick, delay);
  });
  return xs;
}
await new Promise((r) => setTimeout(r, 200));
out('setTimeout(fn, 1) chained', await chain(1));
out('setTimeout(fn, 0) chained', await chain(0));
out('setTimeout(fn, 10) chained', await chain(10), { note: 'gap minus 10 is the lateness' });

// setImmediate chain (no timer: one loop turn each).
{
  const xs = []; let last = performance.now();
  await new Promise((resolve) => { const tick = () => { const t = performance.now(); xs.push(t - last); last = t; if (xs.length < N) setImmediate(tick); else resolve(); }; setImmediate(tick); });
  out('setImmediate chained', xs);
}
// MessageChannel ping-pong (a task without a timer; what browsers use for yielding).
{
  const xs = []; const mc = new MessageChannel(); let last = performance.now();
  await new Promise((resolve) => { mc.port1.onmessage = () => { const t = performance.now(); xs.push(t - last); last = t; if (xs.length < N) mc.port2.postMessage(0); else resolve(); }; mc.port2.postMessage(0); });
  mc.port1.close(); mc.port2.close();
  out('MessageChannel ping-pong', xs);
}
// A thread sleep of 1 ms that bypasses the event loop entirely: Atomics.wait on a value that never changes.
{
  const ia = new Int32Array(new SharedArrayBuffer(4)); const xs = [];
  for (let i = 0; i < 100; i++) { const t = performance.now(); Atomics.wait(ia, 0, 0, 1); xs.push(performance.now() - t); }
  out('Atomics.wait 1 ms (no event loop)', xs);
}
// Clock resolution: the smallest non-zero step of performance.now().
{
  const xs = []; let prev = performance.now();
  while (xs.length < 2000) { const t = performance.now(); if (t !== prev) { xs.push(t - prev); prev = t; } }
  out('performance.now() step', xs);
}
const procRead = async (p) => { try { return globalThis.Deno ? (await Deno.readTextFile(p)).trim() : (await import('node:fs')).readFileSync(p, 'utf8').trim(); } catch (e) { return `unreadable: ${e.name}`; } };
emit({ runtime: info.runtime, case: 'timer-floor-env', kernel: await procRead('/proc/version'), timerslack_ns: await procRead('/proc/self/timerslack_ns'), clocksource: await procRead('/sys/devices/system/clocksource/clocksource0/current_clocksource'), nproc: (await import('node:os')).cpus().length });
if (spinner) { spinner.postMessage('exit'); await spinner.terminate(); }
