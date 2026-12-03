// culprit-target.mjs: a process with one known culprit. After `--delay` ms, a timer callback calls slowCulprit(), a named
// pure-JavaScript loop that holds the thread for `--block` ms; a cheaper innocentWork() runs 20 times for 5 ms each around it.
// Used by the culprit-finding cases: --cpu-prof (parsed by cpuprofile-top.mjs), --report-on-signal (report-driver.mjs),
// the watchdog worker (watchdog.mjs) and --trace-event-categories (trace-top.mjs).
// It prints JSON lines with the block's start and end on the performance.now() clock and on the wall clock (Date.now()).
// --eld enables monitorEventLoopDelay({ resolution: 10 }) (its samples are also trace counters: node.perf.event_loop).
// Usage: node [flags] culprit-target.mjs [--delay=200] [--block=1000] [--tail=200] [--eld]
import { emit } from '../lib/probe.mjs';
import { arg, sleep } from './common.mjs';
import { slowCulprit, innocentWork } from './culprit-lib.mjs';

const delay = arg('delay', 200); const block = arg('block', 1000); const tail = arg('tail', 200);
let eld = null;
if (process.argv.includes('--eld')) { const { monitorEventLoopDelay } = await import('node:perf_hooks'); eld = monitorEventLoopDelay({ resolution: 10 }); eld.enable(); }

for (let i = 0; i < 10; i++) { innocentWork(5); await sleep(5); }
await sleep(delay);
const t0 = performance.now(); const w0 = Date.now();
emit({ event: 'block-start', atMs: Math.round(t0), wallMs: w0, pid: process.pid });
slowCulprit(block);
const t1 = performance.now();
emit({ event: 'block-end', atMs: Math.round(t1), wallMs: Date.now(), blockMs: Math.round(t1 - t0) });
for (let i = 0; i < 10; i++) { innocentWork(5); await sleep(5); }
await sleep(tail);
if (eld) { eld.disable(); emit({ event: 'eld', maxMs: Math.round(eld.max / 1e4) / 100, count: eld.count }); }
