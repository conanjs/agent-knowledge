// thread-cpu-check.mjs: does process.threadCpuUsage() report the MAIN thread only? (tracker T-106, 2026-12-03; not a timing run)
// Known truth: a Worker spins 500 ms while the main thread sleeps 700 ms, then the main thread spins 300 ms.
// Expected if the API is per thread: main about 300 ms, process about 800 ms (Windows updates thread times per clock tick,
// about 15.6 ms, so each figure is a multiple of it). Runs in Node.js, Bun and Deno. One JSON line.
import { Worker } from 'node:worker_threads';
import process from 'node:process';
import { busyWait, runtimeInfo, emit } from '../../lib/probe.mjs';

const ms = (a, b) => Math.round(((b.user - a.user) + (b.system - a.system)) / 1000);
const t0 = process.threadCpuUsage(); const p0 = process.cpuUsage();
const w = new Worker('const e = Date.now() + 500; while (Date.now() < e); require("node:worker_threads").parentPort.postMessage(1);', { eval: true });
await new Promise((r) => setTimeout(r, 700));
const t1 = process.threadCpuUsage(); const p1 = process.cpuUsage();
busyWait(300);
const t2 = process.threadCpuUsage(); const p2 = process.cpuUsage();
await w.terminate();
emit({ case: 'thread-cpu-check', ...runtimeInfo(),
  workerSpins500_mainSleeps700: { mainThreadMs: ms(t0, t1), processMs: ms(p0, p1) },
  mainSpins300: { mainThreadMs: ms(t1, t2), processMs: ms(p1, p2) },
  verdict: Math.abs(ms(t0, t1)) < 100 && ms(p0, p1) > 400 && ms(t1, t2) > 250 ? 'per-thread' : 'NOT per-thread (or noisy)' });
