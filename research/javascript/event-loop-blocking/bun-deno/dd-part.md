<!-- Part of deep dive A (measuring-event-loop-blocking-deep-dive.md), area bun-deno (W2). Numbers: Phase 2 pass of
2026-12-03 00:57–01:10 unless labelled preliminary. Footnote prefix: bd-. -->

## 1. Mental model

### Bun and Deno: one thread still runs your JavaScript

Bun and Deno sell speed, but they keep Node.js's basic shape. One thread runs every JavaScript (JS) callback, and
helper threads do work that JS never sees ✅[^bd-lab] ✅[^bd-deno-tokio]. Picture a restaurant with one cook: helpers in the
back room fetch ingredients and wash pans, but every dish passes through the cook's hands. If the cook spends 300 ms
on one dish, every other order waits 300 ms.

Artifact: the thread names in a Bun and a Deno process, read from `/proc/self/task/*/comm` at start-up (Phase 2, 3 of 3
runs each) ✅[^bd-lab]:
```
bun : ["Bun Pool 0","Bun Pool 1","JITWorker","bun","mi-scavenger"]
deno: ["V8 DefaultWorke" ×4, "deno", "tokio-runtime-w" ×3]
```
`bun` and `deno` are the threads that run JavaScript. Section 2 lists what the others do.

### Bun and Deno: the heartbeat is the detector that works everywhere

A heartbeat is a timer that re-arms itself every 1 ms and records the time between two callbacks (the gap). Think of a
metronome that should tick every millisecond: when the cook is busy, the next tick comes late, and the late gap is the
block. It uses only `setTimeout` and `performance.now()`, so the same code ran in Bun 1.4.5, Deno 2.9.8 and Node.js
24.22.1 ✅[^bd-lab]. The Node.js-specific detectors are a different story. In Bun and Deno, `perf_hooks.monitorEventLoopDelay()`
measures something else in each runtime, and `performance.eventLoopUtilization()` always returns zero
✅[^bd-bun-perfhooks] ✅[^bd-deno-perfhooks]. Section 4 and section 5 give the numbers.

## 2. Concept architecture

These two tables are also the thread maps for the download deep dive (`downloads-and-the-main-thread-deep-dive.md`).
The CPU (central processing unit) column is time spent on each thread during one lab step, read from
`/proc/self/task/<tid>/schedstat`, in 3 Phase 2 runs (one-minute load 2.07–2.83) ✅[^bd-lab].

### Bun 1.4.5: threads in one process

| Thread name | Job | Source | CPU in the lab |
|---|---|---|---|
| `bun` | Runs JS, the timer heap and the uSockets event loop (epoll on Linux): `Bun.serve`, `node:net`, the `node:http` client and server | ✅[^bd-bun-evloop] ✅[^bd-bun-httpclient] | 16 MiB `fs.promises.readFile`: 1.9–2.8 ms; 256 MiB `fetch`: 30.1–33.8 ms |
| `HTTP Client` | Runs `fetch()`: its own event loop, socket reads, TLS (Transport Layer Security) decryption, HTTP parsing. It is started on the first `fetch()` | ✅[^bd-bun-httpthread] ✅[^bd-bun-fetchtasklet] | 256 MiB `fetch`: 33.2–36.6 ms |
| `Bun Pool N` | Work pool for async file operations, up to one thread per CPU | ✅[^bd-bun-threadpool] ✅[^bd-bun-workpool] | 16 MiB read: 8.1–11.2 ms |
| `HeapHelper` (7 seen) | JavaScriptCore garbage collection (GC) marking, concurrent and parallel | ✅[^bd-riptide] | 400 MB of short-lived objects: 642–813 ms (main thread 303–312 ms) |
| `JITWorker` (3 seen) | JavaScriptCore background compilation by the just-in-time (JIT) compilers | ✅[^bd-lab] | 0.7–10.3 ms per step |
| `mi-scavenger` | Allocator housekeeping | ✅[^bd-lab] | ≤ 1.9 ms |

How a `fetch()` chunk reaches JavaScript. The `HTTP Client` thread appends the bytes to the request's buffer under a lock.
It then posts one task to the JS thread's concurrent queue, unless a task is already pending
✅[^bd-bun-fetchtasklet] ✅[^bd-bun-evloop]. The source puts it as "Called from HTTP thread. Handles HTTP events received
from socket." ✅[^bd-bun-fetchtasklet]. The JS thread then turns the buffered bytes into JS chunks. That copy is why
the main thread still spent 30.1–33.8 ms per 256 MiB, as much as the `HTTP Client` thread itself ✅[^bd-lab]. Bun's
`node:http` client does not use this thread. It is "built on top of node:net / node:tls sockets", which run on the JS
thread's loop ✅[^bd-bun-httpclient]. That path was not measured here ⚠️ unverified (no lab case).

### Deno 2.9.8: threads in one process

| Thread name | Job | Source | CPU in the lab |
|---|---|---|---|
| `deno` | Runs V8 **and** the tokio current-thread runtime: timers, socket reads, HTTP parsing and rustls TLS decryption for `fetch` and `Deno.serve` | ✅[^bd-deno-tokio] ✅[^bd-deno-fetch] ✅[^bd-deno-reactor] | 256 MiB `fetch`: 50.4–70.1 ms; no other thread read the socket, and no thread was created |
| `tokio-runtime-w` | tokio's blocking pool, for async file operations; at most 32 threads on Linux | ✅[^bd-deno-tokio] | 16 MiB read: 2.9–8.7 ms (main thread 1.3–1.8 ms) |
| `V8 DefaultWorke` ×4 | V8 platform workers: background GC and compilation. The pool is capped at 4 | ✅[^bd-deno-setup] | 400 MB of short-lived objects: 215–238 ms (main thread 289–322 ms) |
| `worker-1`, … | One thread per `Worker` | ✅[^bd-lab] | — |

The tokio set-up file states the key fact in one comment: "this is a current_thread runtime, so JS/V8 always runs on
the thread that calls `block_on`, not on a pool thread." ✅[^bd-deno-tokio]. `fetch` builds its hyper-util client with
`TokioExecutor::new()` ✅[^bd-deno-fetch], so connection tasks are polled by that same single-threaded runtime. A
current-thread runtime is one cook who also answers the phone and opens the deliveries. A slow callback delays the
socket reads too. Deno's architecture in general: [runtime-architecture.md](../../deno/internals/runtime-architecture.md).

### Where each detector sits

| Detector | Where it runs | What it can see |
|---|---|---|
| Heartbeat (`setTimeout` chain) | A JS timer on the JS thread | Any block of the JS thread, in both runtimes ✅[^bd-lab] |
| Bun `monitorEventLoopDelay` | A native timer in Bun's timer heap | Lateness beyond `resolution` ✅[^bd-bun-timer] |
| Deno `monitorEventLoopDelay` | A tokio task from the `tokio-eld` crate | One `yield_now()` round trip ✅[^bd-tokio-eld] |
| `eventLoopUtilization()` (ELU, event-loop utilization) | Stub in both runtimes | Nothing: always 0 ✅[^bd-bun-perfhooks] ✅[^bd-deno-perfhooks] |
| Deno `DENO_TOKIO_METRICS=1` | tokio's runtime counters | Busy time of the JS thread per interval ✅[^bd-deno-tokio] ✅[^bd-lab] |
| Watchdog worker | Another thread, with shared memory | That the JS thread stopped, and for how long ✅[^bd-lab] |
| `--cpu-prof` | A sampling profiler | Which function was running ✅[^bd-bun-bench] ✅[^bd-deno-cpuprof] |

## 3. How it works

### Bun: what one `monitorEventLoopDelay` sample is

1. `monitorEventLoopDelay()` returns one module-level histogram. Every later call returns the same object (3 of 3 runs)
   ✅[^bd-bun-meld] ✅[^bd-lab]. The histogram is an HDR (High Dynamic Range) histogram, from 1 ns to 1 hour with 3
   significant digits ✅[^bd-bun-hist]: a tally sheet whose rows get wider for bigger values.
2. `enable()` resets the data and puts one native timer, `EventLoopDelayMonitor`, into the loop's timer heap
   ✅[^bd-bun-hist] ✅[^bd-bun-timer].
3. Each time it fires, it computes `actual = now − last fire`. If `actual > resolution`, it records `actual − resolution`
   in nanoseconds: `actual_ns.saturating_sub(expected_ns)` ✅[^bd-bun-timer]. An on-time tick records nothing, because the
   recorder ignores `delay_ns <= 0` ✅[^bd-bun-hist]. The first fire after `enable()` records nothing either
   (`if self.last_fire_ns > 0`) ✅[^bd-bun-timer].
4. Consequences, measured (Phase 2, 3 runs each; detail in section 4) ✅[^bd-lab]:
   - A block of B ms appears as a value between B − resolution and B. Blocks started from a timer showed almost exactly
     B − resolution: 100 ms gave 90.07–90.11 at resolution 10.
   - `min` (0.04–2.3 ms) and `p50` (2.0–9.5 ms) are the VM's timer lateness, not the interval.
   - A block that starts before the first tick after `enable()` is never seen: 0 of 15 windows.

Node.js records the whole interval instead, so its `min` is about the resolution. Its docs say "The delays will be
reported in nanoseconds." ✅[^bd-node-perfhooks]. The Node.js mechanism is the `node` part of this deep dive.

### Deno: what one `monitorEventLoopDelay` sample is, and why it misses blocks

1. `monitorEventLoopDelay({ resolution })` wraps `tokio_eld::EldHistogram::new(resolution)` ✅[^bd-deno-eldop] ✅[^bd-deno-perfhooks].
   Version 0.3.0 is pinned in Deno's lockfile ✅[^bd-deno-cargo].
2. `enable()` spawns a tokio task that loops: `interval.tick().await; let clock = tokio::time::Instant::now();
   tokio::task::yield_now().await;` then records `clock.elapsed()` ✅[^bd-tokio-eld].
3. `yield_now()` puts the task at "the back of the pending queue". Only "other pending tasks" run before it is polled
   again ✅[^bd-tokio-yield]. So one sample is the time those already-pending tasks took, usually a few microseconds.
4. A JS block counts only when the task that runs JS was already pending at that moment. A block that starts later,
   between two ticks, only delays the next tick. The clock starts **after** the tick, so that lateness is never
   recorded ✅[^bd-tokio-eld].
5. After a block, tokio's `interval` fires the missed ticks back to back. The docs: "The default MissedTickBehavior is
   Burst" ✅[^bd-tokio-interval]. Each burst tick records microseconds, so `count` grows with the block: 41 → 66 samples
   for blocks of 5 → 250 ms at resolution 10 ✅[^bd-lab].
6. `resolution: 0` reaches `tokio::time::interval(0)`, which panics. In Deno this crashes the process (preliminary,
   section 6) ✅[^bd-prelim].

An analogy for step 4: you measure how long you wait after rejoining the back of a queue, not how late you arrived.

### Deno: tokio busy time as a utilization figure

Deno's CLI runs inside a tokio runtime that can print tokio's `RuntimeMetrics` when `DENO_TOKIO_METRICS` is set. The
print interval comes from `DENO_TOKIO_METRICS_INTERVAL` (default 1000 ms) ✅[^bd-deno-tokio]. The current-thread runtime
has one worker: the JS thread. So `total_busy_duration` divided by `elapsed` is the share of the interval that thread
spent working, the same idea as ELU. The release build of 2.9.8 prints it (3 of 3 runs) ✅[^bd-lab]. Deno's
environment-variable page does not mention it (read 2026-12-03) ⚠️ unverified as a supported interface. Treat it as a
debugging switch.

### Bun and Deno: where garbage-collection pauses land

- JavaScriptCore's collector, Riptide, "reduces worst-case pause times by allowing the app to run concurrently to the
  collector" ✅[^bd-riptide]. Most marking ran on `HeapHelper` threads: 642–813 ms there against 303–312 ms on the
  main thread ✅[^bd-lab].
- V8's background work in Deno runs on the 4 platform workers ✅[^bd-deno-setup]: 215–238 ms there against 289–322 ms
  on `deno` ✅[^bd-lab].
- The main thread still stops for each pause. A forced, synchronous full collection is one block of the size the
  engine's log reports. Bun with `BUN_JSC_logGC=1` (JavaScriptCore options come from `BUN_JSC_*` variables
  ✅[^bd-bun-jscopts]) and Deno with `--v8-flags=--trace-gc` both print one line per collection (section 4).

### Bun and Deno: what the CPU profilers record

`--cpu-prof` writes a `.cpuprofile` in the Chrome DevTools format ✅[^bd-bun-bench] ✅[^bd-deno-cpuprof]: a call
tree (`nodes`), a list of `samples` (a node id each) and `timeDeltas` (time since the previous sample). Picture a
photographer who photographs the call stack about every millisecond. Self time can be computed two ways: samples ×
interval, or the sum of the deltas. The runtimes differ in what the samples cover ✅[^bd-lab]:

- **Deno (V8)** records `(idle)` samples while the thread waits. The sum of deltas is right: 286–299 ms for a 300 ms
  block in 3 of 3 runs.
- **Bun (JavaScriptCore)** records no idle samples, so the gap before or after an idle stretch is charged to a
  neighbouring JS sample. Its sampling period followed the VM's 3 ms timer floor: 101–102 samples for 300 ms, median delta 3.0 ms.
  Capping each delta at twice the median removes the idle time: 300.9–304.4 ms.

### The container's 3 ms timer floor

In the lab's Linux VM (virtual machine), a 1 ms sleep takes about 3 ms, whatever asks for it:
`setTimeout(fn, 1)` in Bun, Deno and Node.js, and `Atomics.wait` for 1 ms, which bypasses every event loop ✅[^bd-lab].
So the floor sits below the runtimes. It is the VM waking an idle CPU. With the container pinned to one CPU and a worker
spinning on that CPU, so it never idles, `Atomics.wait(1 ms)` takes 1.053 ms in both runtimes, and Bun's `setTimeout(fn, 1)`
does too. A spinner on another CPU does not help ✅[^bd-lab]. Deno's `setTimeout(fn, 1)` stays at 2.058 ms even then.
tokio's sleep "operates at millisecond granularity" ✅[^bd-tokio-sleep], and Deno's timers are tokio sleeps
✅[^bd-deno-reactor]. Why the extra millisecond appears in Deno is ⚠️ unverified (not traced in the tokio driver).
Analogy: a guard who sleeps between rounds and needs 2 ms to wake when the alarm rings.

## 4. Worked examples

All numbers in this section come from the Phase 2 pass: 3 runs per case, one run at a time in Linux containers
(OrbStack, 8 CPUs, Apple M2). Load is given per example ✅[^bd-lab].

### Bun and Deno: calibrating the heartbeat

`calib.mjs mode=hb` puts one known block (`busyWait`) in a 200 ms idle window and finds the gap that contains it.
"Other" is the largest of the window's remaining gaps: the noise the block must stand out from. Ranges over 3 runs;
one-minute load 1.85–4.31 (the load gate, under 3.0, was missed in 1 of 12 runs, at load 3.13–3.15).

| Block | Bun, 1 ms | Bun, 10 ms | Deno, 1 ms | Deno, 10 ms |
|---|---|---|---|---|
| 5 ms | 8.27–8.91 (other 4.17–17.16) | 11.85–12.94 (14.96–15.20) | 8.40–9.04 (5.65–6.62) | 11.25–12.86 (15.19–16.65) |
| 20 ms | 20.23–23.92 (5.09–7.00) | 22.43–31.04 (15.12–16.80) | 20.20–23.52 (6.13–6.37) | 20.27–25.60 (15.17–15.35) |
| 50 ms | 50.09–53.01 | 50.18–59.77 | 50.15–50.35 | 50.35–61.67 |
| 100 ms | 100.06–104.10 | 107.58–113.04 | 100.19–100.31 | 104.40–108.80 |
| 250 ms | 250.09–253.08 | 250.06–259.57 | 250.13–250.37 | 250.26–257.72 |

Reading it:
- At a 1 ms interval, every block of 20 ms or more came out as block + 0.06 to 4.1 ms, in both runtimes.
- At 10 ms the error grows to + 13.0 ms, and the idle gaps themselves are 11.6–14.6 ms (p50).
- A 5 ms block was the largest gap of its window in 5 of 6 runs at 1 ms. Once, in Bun, a 17.16 ms noise gap was larger.
  So below about 20 ms a single gap cannot be told apart from timer noise in this VM.

A minimal heartbeat. It is a trimmed form of the shared probe `lib/probe.mjs`, and it ran unchanged in Bun 1.4.5,
Deno 2.9.8 and Node.js 24.22.1 (`bun-deno/snippets/heartbeat.mjs`) ✅[^bd-lab]:
```js
const INTERVAL_MS = 1, REPORT_MS = 20;
let last = performance.now(), running = true;
function tick() {
  const now = performance.now(), gap = now - last;
  if (gap >= REPORT_MS) console.log(JSON.stringify({ blockedForMs: Math.round(gap), at: new Date().toISOString() }));
  last = now;
  if (running) setTimeout(tick, INTERVAL_MS);
}
setTimeout(tick, INTERVAL_MS);
// demo: block the thread for 100 ms after 200 ms, stop the probe after 500 ms
setTimeout(() => { const end = performance.now() + 100; while (performance.now() < end); }, 200);
setTimeout(() => { running = false; }, 500);
```
Output lines (Bun, Deno): `{"blockedForMs":100,…}`, `{"blockedForMs":105,…}`.

The heartbeat's own cost, from `process.cpuUsage()` over 2 s of idle time, whole process (load 2.09–2.81):

| | No heartbeat | 10 ms heartbeat | 1 ms heartbeat |
|---|---|---|---|
| Bun, % of one core | 0.40–0.73 | 1.13–1.32 (75–76 ticks/s) | 1.63–1.99 (334–337 ticks/s) |
| Deno, % of one core | 0.03–0.13 | 2.25–2.73 (75–76 ticks/s) | 4.28–4.41 (321–330 ticks/s) |

The tick rates show the floor again: a "1 ms" heartbeat ticks about 330 times per second, not 1,000.

### One 100 ms block through three histograms

`api-matrix.mjs` enables `monitorEventLoopDelay({ resolution: 10 })`, then runs 100 ms idle, a 100 ms block and 100 ms
idle (load 1.85–2.68):

| Runtime | `max` (ms) | `min` (ms) | samples |
|---|---|---|---|
| Node.js 24.22.1 | 100.27–112.72 | 10.13–10.36 | 14 |
| Bun 1.4.5 | 80.09–91.68 | 0.67–2.85 | 6–8 |
| Deno 2.9.8 | 0.093–0.153 | 0 | 30–31 |

Full calibration, `calib.mjs mode=eld`: `max` in ms for the window holding each block, 3 runs (load 2.17–3.04):

| Block | Bun r1 | Bun r10 | Bun r20 | Deno r1 | Deno r10 | Deno r20 |
|---|---|---|---|---|---|---|
| 5 | 4.15–4.34 | 4.82–5.34 | 9.02–10.24 | 0.02, 0.47, 7.54 | 0.02–0.34 | 0.49–1.27 |
| 20 | 19.18–19.19 | 10.20–17.94 | 10.10–14.44 | 0.02–0.03 | 0.01–0.15 | 0.01–0.05 |
| 50 | 49.06–49.08 | 45.18–47.30 | 30.05–36.76 | 0.01–0.03 | 0.01–0.62 | 0.01–0.03 |
| 100 | 99.05–99.10 | 90.07–90.11 | 80.12–84.97 | 0.02, **100.26**, 0.03 | 0.01–0.03 | 0.01 |
| 250 | 249.06–249.09 | 240.08–246.24 | 235.61–247.96 | 0.02–0.40 | 0.01 | 0.01–0.05 |

Bun's `max` tracks the block minus up to one resolution. Deno saw 1 of 36 blocks of 20 ms or more.

### Deno: which blocks `monitorEventLoopDelay` sees

`eld-sources.mjs` runs a 50 ms block from different callbacks at resolution 10. There are 5 fresh windows per run and
3 runs, and a window counts as "seen" when `max` ≥ 40 ms (load 2.20–2.81):

| Where the block runs | Bun | Deno |
|---|---|---|
| `setTimeout` callback | 15/15 | 8/15 |
| `setInterval` callback | 15/15 | 9/15 |
| `setImmediate` callback | 15/15 | 0/15 |
| after `await fs.readFile` | 15/15 | 1/15 |
| worker `message` handler | 15/15 | 0/15 |
| HTTP handler (request from `fetch`) | 15/15 | 12/15 |
| after `await fetch()` (client side) | 15/15 | 15/15 |
| synchronously, right after `enable()` | 0/15 | 0/15 |

In Deno the result depends on the phase of the block against the interval task, as section 3 explains. So the
histogram cannot be trusted as an alarm.

### Deno: utilization from tokio metrics around two known blocks

The command, as run in the pass:
```sh
DENO_TOKIO_METRICS=1 DENO_TOKIO_METRICS_INTERVAL=500 deno run -A bun-deno/tokio-metrics.mjs 2> /tmp/m.txt
grep -E "^ *(total_busy_duration|elapsed|total_polls_count|total_park_count):" /tmp/m.txt | paste - - - -
```
`tokio-metrics.mjs` blocks for 200 ms at about 1.1 s and for 100 ms at about 2.1 s. Each line is one 0.5 s interval
(3 runs, load 2.05–2.83):

| Interval | `total_busy_duration` | `elapsed` |
|---|---|---|
| start-up | 28.2–54.0 ms | 504–511 ms |
| idle | 0.5–1.7 ms | 505–513 ms |
| holds the 200 ms block | **201.3–203.3 ms** | 505–511 ms |
| idle | 0.50–0.62 ms | 503–511 ms |
| holds the 100 ms block | **101.5–101.9 ms** | 504–513 ms |
| idle | 0.29–1.09 ms | 505–513 ms |

So the interval that held the 200 ms block ran at about 40 % utilization, against 0.1–0.3 % when idle.

### Bun and Deno: naming the culprit with `--cpu-prof`

`culprit.mjs` runs `checksumAll()` for 300 ms inside a timer callback. The commands, as in `pass.sh`:
```sh
bun --cpu-prof --cpu-prof-md --cpu-prof-dir=bun-deno/out/profiles --cpu-prof-name=culprit-bun-1 bun-deno/culprit.mjs
deno run -A --cpu-prof --cpu-prof-md --cpu-prof-dir=bun-deno/out/profiles --cpu-prof-name=culprit-deno-1.cpuprofile bun-deno/culprit.mjs
```
Then `cpuprofile-top.mjs <file.cpuprofile>` (in `bun-deno/`, 40 lines) computes self time per function three ways.
Load 2.34–2.86:

| | Bun 1.4.5 | Deno 2.9.8 |
|---|---|---|
| Heartbeat gap (truth) | 300.20–302.06 ms | 302.23–303.24 ms |
| Top function | `checksumAll`, 3/3 runs | `checksumAll`, 3/3 runs |
| Samples in it (whole profile) | 101–102 (102–105) | 248–304 (399–453) |
| Markdown report "Self" | 504.4–506.8 ms | 248–304 ms |
| Sum of time deltas | 394.5–502.1 ms | 286.2–299.1 ms |
| Deltas capped at 2 × median | **300.9–304.4 ms** | 286.2–299.1 ms |
| Idle samples in the file | none | `(idle)` node, 143–155 samples |

Rules that follow:
- Both tools name the right function.
- For Bun, read the capped deltas or the sample share, not the report's milliseconds.
- For Deno, read the sum of the deltas. Its report multiplies samples by the nominal 1 ms.

### Bun and Deno: a watchdog worker

A second thread can notice that the JS thread has stopped, because shared memory keeps working while the JS thread is
blocked. A trimmed form of `bun-deno/watchdog.mjs` (`bun-deno/snippets/watchdog-worker.mjs`) ran in all three
runtimes and printed `main thread stuck for 50–57 ms` then `{"stallMs":305}` / `{"stallMs":311}` ✅[^bd-lab]:
```js
import { Worker } from 'node:worker_threads';
const counter = new Int32Array(new SharedArrayBuffer(4));
const w = new Worker(`
  const { workerData, parentPort } = require('node:worker_threads');
  const c = new Int32Array(workerData);
  let seen = Atomics.load(c, 0), since = performance.now(), stalled = false;
  setInterval(() => {                       // a timer, so the worker's own event loop stays free
    const v = Atomics.load(c, 0), t = performance.now();
    if (v !== seen) { if (stalled) parentPort.postMessage({ stallMs: Math.round(t - since) }); seen = v; since = t; stalled = false; }
    else if (!stalled && t - since >= 50) { stalled = true; console.error('main thread stuck for ' + Math.round(t - since) + ' ms'); }
  }, 10);`, { eval: true, workerData: counter.buffer });
const bump = setInterval(() => Atomics.add(counter, 0, 1), 5);
w.on('message', (m) => { console.log(JSON.stringify(m)); clearInterval(bump); w.terminate(); });
setTimeout(() => { const end = performance.now() + 300; while (performance.now() < end); }, 300); // demo block
```
In the pass (`watchdog.mjs`, 300 ms block, load 2.30–2.86), detection took 50–64 ms in every runtime. The worker
then tried to read the main thread's stack through `node:inspector`:

| Runtime | `Session#connectToMainThread()` + `Debugger.pause` |
|---|---|
| Node.js 24.22.1 | Stack `checksumAll > (anonymous) > listOnTimeout > processTimers` in 2 of 3 runs. In the third, the lab script's own busy loop kept the worker from receiving the `Debugger.enable` reply in time |
| Bun 1.4.5 | `connectToMainThread()` returns, then `Debugger.enable` fails: `requires an active inspector (call inspector.open() first)`. Same with `inspector.open()` on the main thread (3 of 3 runs each) |
| Deno 2.9.8 | `Error: connectToMainThread not supported` (3 of 3) |

### Bun and Deno: pausing a blocked process from a debugger

A second process in the same container attaches to `--inspect` while the target runs a 3 s busy loop. It sends
`Debugger.pause` 1.8–1.95 s after its start (load 2.16–2.79; client: `bun-deno/inspect-pause-client.mjs`):

| | Deno 2.9.8 (Chrome DevTools Protocol, CDP) | Bun 1.4.5 (WebKit Inspector Protocol) |
|---|---|---|
| Reply to `Debugger.pause` | 0–1 ms later | 1.88–1.89 s later, when the block ended |
| `Debugger.paused` | 0–2 ms later, reason `other` | about 0.3 s after the block, reason `PauseOnNextStatement` |
| Top frames | `checksumAll`, `handleReport`, `(anonymous)`, `invokeCallback`, `cb` (3/3) | `(anonymous)` (3/3): the next timer callback, not the culprit |

Deno's inspector interrupts running JavaScript, so a debugger shows the blocking stack during the block. Bun's inspector
does not answer until the JS thread returns to its loop. Bun pauses at all only when the client activated breakpoints
(`Debugger.setBreakpointsActive`) before `Inspector.initialized`. Without them, preliminary runs never paused
✅[^bd-prelim]. Setting up the inspectors: [debugging-profiling-and-telemetry.md](../../deno/advanced/debugging-profiling-and-telemetry.md),
[watch-hot-and-debugging.md](../../bun/fundamentals/watch-hot-and-debugging.md).

### Bun and Deno: a forced full collection as one block

`gc-pause.mjs` keeps 3 million small objects alive, then forces one full collection with `Bun.gc(true)` or `gc()`
(load 2.26–3.22):

| | Bun (`BUN_JSC_logGC=1`) | Deno (`--v8-flags=--expose-gc,--trace-gc`) |
|---|---|---|
| Measured around the call | 51.8–89.2 ms | 67.4–74.2 ms |
| Heartbeat gap | 52.0–89.6 ms | 68.0–74.9 ms |
| Engine log | `cycle 50.968824ms END`, `63.851199`, `69.250490` (within 1.1 ms of the measured block in 2 of 3 runs; 25 ms short in the 89 ms run) | `Mark-Compact … 73.10 / 0.00 ms`, `73.98`, `67.26` |
| 2 s of allocation churn | longest task 4.8–7.3 ms, longest gap 9.3–11.4 ms; `cycle` p50 3.8–4.5 ms | longest task 9.9–11.0 ms, longest gap 13.4–16.2 ms; pause p50 1.27–1.37 ms, p90 1.81–1.82 ms |

## 5. Reference & invariants

### Support matrix: Node.js measurement APIs in Bun 1.4.5 and Deno 2.9.8

Each check ran against a known 100 ms block, 3 runs per runtime (load 1.85–2.68) ✅[^bd-lab]. Sources:
✅[^bd-bun-compat] ✅[^bd-bun-perfhooks] ✅[^bd-bun-meld] ✅[^bd-deno-perfhooks] ✅[^bd-deno-eldop].

| API | Node.js 24.22.1 | Bun 1.4.5 | Deno 2.9.8 |
|---|---|---|---|
| `monitorEventLoopDelay()` | Works: whole interval | Works: lateness beyond `resolution`; one shared object | Present; samples a yield round trip, so misses most blocks |
| — with `resolution: 0` | `RangeError ERR_OUT_OF_RANGE` | `RangeError ERR_OUT_OF_RANGE` | accepted; `enable()` crashes the process (preliminary) ✅[^bd-prelim] |
| `performance.eventLoopUtilization()` | 0.313–0.319 for the window | always 0; absent until `node:perf_hooks` is imported | always 0; absent until `node:perf_hooks` is imported |
| `worker.performance.eventLoopUtilization()` | 0.480–0.484 | 0, plus a `NotImplementedError` warning on stderr | 0 |
| `PerformanceObserver` `gc` entries | 8 entries | `gc` not supported; 0 entries | `gc` listed in `supportedEntryTypes`; 0 entries |
| `createHistogram().recordDelta()` | 20.0 ms for 20 ms | 20.0 ms | 20.0 ms |
| `process.cpuUsage()` (all threads) | user 104,048–112,018 µs for 100 ms | user 97,057–100,149 µs | user 101,898–102,149 µs |
| `setImmediate` (1,000 chained) | 0.003–0.005 ms each | 0.001 ms each | 0.003–0.005 ms each |
| `performance.nodeTiming` | real values | placeholders (`idleTime` 1, `loopStart` 1) | `{}` |
| `node:inspector` `connectToMainThread` | works | present; `Debugger.enable` fails | throws "not supported" |
| Built-in metrics export | — | none for the loop | OpenTelemetry: GC and heap, no loop metric; tokio metrics on stderr |

Bun documents its gaps: "`eventLoopUtilization()` always returns zeros" ✅[^bd-bun-compat]. Deno's stub carries
`// TODO(@marvinhagemeister): Return actual non-stubbed values` ✅[^bd-deno-perfhooks]. Neither implementation reads
Node.js 24's `samplePerIteration` option. Bun reads only `options.resolution` ✅[^bd-bun-meld], Deno only
`resolution` ✅[^bd-deno-perfhooks], while Node.js 24.19 added it ✅[^bd-node-perfhooks]. More on Bun's Node.js
compatibility: [nodejs-compatibility.md](../../bun/node-compat/nodejs-compatibility.md).

### Profiling and tracing switches

| Goal | Bun 1.4.5 | Deno 2.9.8 |
|---|---|---|
| CPU profile | `--cpu-prof`, `--cpu-prof-md`, `--cpu-prof-dir`, `--cpu-prof-name` (`.cpuprofile` appended), `--cpu-prof-interval` (µs, default 1000) ✅[^bd-bun-bench] | Same flag names, not listed in `deno run --help` ✅[^bd-deno-cpuprof] ✅[^bd-prelim] |
| GC log | `BUN_JSC_logGC=1` (stderr; JavaScriptCore option through `BUN_JSC_`) ✅[^bd-bun-jscopts] | `--v8-flags=--trace-gc` (stdout) ✅[^bd-lab] |
| Pause the culprit from outside | No: pauses only after the block | `--inspect` + `Debugger.pause` |
| Loop utilization | none | `DENO_TOKIO_METRICS=1` (undocumented) ✅[^bd-deno-tokio] |
| Exported metrics | none | `OTEL_DENO=true`: `v8js.gc.duration` with buckets at 0.01, 0.1, 1 and 10 s, so every GC under 10 ms lands in one bucket; `v8js.memory.*`; `http.server.*`; no event-loop metric ✅[^bd-deno-otel] ✅[^bd-lab] |
| V8 tick log | — | `--v8-flags=--prof` writes `isolate-*-v8.log`; Deno has no `--prof-process`, and Node.js 24's processor left 96 of 113 ticks unaccounted (preliminary) ✅[^bd-prelim] |

The OpenTelemetry run used `OTEL_EXPORTER_OTLP_PROTOCOL=http/json` to a local receiver (one run, load 1.97–2.05). It
received exactly these nine metric names: `http.server.active_requests`, `http.server.request.body.size`,
`http.server.request.duration`, `http.server.response.body.size`, `v8js.gc.duration`, `v8js.memory.heap.limit`,
`v8js.memory.heap.size`, `v8js.memory.space.available_size`, `v8js.memory.space.physical_size` ✅[^bd-lab].

### Timer floor per wake-up mechanism

p50 of 300 chained callbacks (100 for `Atomics.wait`), 3 runs each, load 2.26–2.82 ✅[^bd-lab]:

| Mechanism | Bun | Deno | Node.js | One CPU kept busy: Bun / Deno |
|---|---|---|---|---|
| `setTimeout(fn, 1)` | 2.987–2.997 ms | 2.985–3.004 ms | 2.991–2.996 ms | 1.053 / 2.058 ms |
| `setTimeout(fn, 0)` | 2.980–2.992 ms | 2.993–3.001 ms | 2.994–2.998 ms | 1.053 / 2.058–2.059 ms |
| `setTimeout(fn, 10)` | 13.05–13.39 ms | 13.37–13.56 ms | 13.42–13.52 ms | 10.053 / 10.06 ms |
| `setImmediate` | 0.001 ms | 0.003–0.006 ms | 0.004–0.009 ms | — |
| `MessageChannel` round trip | 0.001–0.002 ms | 0.006–0.011 ms | 0.002–0.003 ms | — |
| `Atomics.wait` 1 ms | 2.984–2.999 ms | 2.976–2.997 ms | 2.986–2.996 ms | 1.053 / 1.053 ms |

With one CPU but no spinner, Bun stayed at 2.984–2.997 ms. The floor comes from sleeping, not from the loop, which
turns over in 1 to 11 µs.

## 6. Trade-offs, pitfalls & misconceptions

| Misconception | What is true | Evidence |
|---|---|---|
| "Deno supports `monitorEventLoopDelay`, so I can alert on its `max`." | It caught 1 of 36 calibration blocks of 20 ms or more. Depending on the callback, it caught 0 to 15 of 15 blocks of 50 ms. A dashboard stays near 0 ms through 250 ms stalls. | ✅[^bd-lab] ✅[^bd-tokio-eld] |
| "`monitorEventLoopDelay` numbers compare across runtimes." | One sample means three things. Node.js: the whole interval. Bun: only the lateness, so `max` is low by up to `resolution` and `min` is 0.04–2.9 ms. Deno: a yield round trip in µs. | ✅[^bd-lab] ✅[^bd-bun-timer] ✅[^bd-tokio-eld] |
| "Two Bun monitors are independent." | Bun returns one shared object. A second call changes the resolution of the next `enable()`, and `enable()` resets the data. | ✅[^bd-bun-meld] ✅[^bd-bun-hist] |
| "A block right after `enable()` is recorded." | Not in Bun or Deno: 0 of 15 windows each. | ✅[^bd-lab] |
| "`resolution: 0` is rejected." | Deno accepts it. `enable()` then panics with `` `period` must be non-zero `` from `tokio-eld-0.3.0/src/lib.rs:107:9`, exit 1 (preliminary, not a timing case). | ✅[^bd-prelim] |
| "ELU 0 means an idle loop." | It is 0 in Bun and Deno whatever the load, in workers too. | ✅[^bd-lab] ✅[^bd-bun-compat] |
| "`supportedEntryTypes` includes `gc`, so GC entries will come." | Deno lists `gc` and never emits one. | ✅[^bd-lab] ✅[^bd-deno-perfhooks] |
| "`process.cpuUsage()` shows how busy the loop was." | It sums all threads. Bun's GC helpers used 642–813 ms while the JS thread used 303–312 ms. | ✅[^bd-lab] |
| "The profiler's Markdown report gives the culprit's time." | Both reports put the culprit first. Bun's says 504–507 ms for a 300 ms block (idle time charged to samples). Deno's multiplies samples by 1 ms: 248–304 ms, and 496 ms in one preliminary run. | ✅[^bd-lab] ✅[^bd-prelim] |
| "`--cpu-prof-name=x.cpuprofile` sets the file name." | Bun appends `.cpuprofile` again, giving `x.cpuprofile.cpuprofile` (preliminary). Deno keeps the name. | ✅[^bd-prelim] |
| "A worker can always grab the stuck thread's stack." | Only Node.js can. Stall detection itself works everywhere. A watchdog must not block its own event loop either, or it misses the inspector replies. | ✅[^bd-lab] |
| "A debugger always shows what is blocking." | Deno shows the blocking frame at once. Bun answers only after the block and then pauses in the next callback. | ✅[^bd-lab] |
| "The 3 ms heartbeat floor in containers is a runtime limit." | It is the VM waking an idle CPU. It is the same in Node.js, Bun, Deno and `Atomics.wait`. Do not keep CPUs busy to hide it; treat blocks under about 20 ms as below the probe's resolution there. | ✅[^bd-lab] |
| "Bun's `fetch` runs fully off the main thread." | Socket, TLS and parsing do. Moving the chunks into JS still cost the main thread 30–34 ms per 256 MiB. Bun's `node:http` client stays on the JS thread's sockets. | ✅[^bd-lab] ✅[^bd-bun-httpclient] |
| "Deno's tokio threads read the sockets." | The runtime is current-thread. `tokio-runtime-w` is the blocking pool for file work. | ✅[^bd-deno-tokio] ✅[^bd-lab] |
| "Deno's OpenTelemetry export shows event-loop lag." | It has no loop metric. `v8js.gc.duration` buckets start at 10 ms. | ✅[^bd-deno-otel] ✅[^bd-lab] |

## References (part)

- [docs/runtime/nodejs-compat.mdx at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/nodejs-compat.mdx) — Oven, 2026. Rank 1. Backs: §5 support matrix (ELU zeros, no `gc` entries, worker ELU stub). [^bd-bun-compat]
- [src/js/node/perf_hooks.ts at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/perf_hooks.ts) — Oven, 2026. Rank 1. Backs: §1, §2, §5 `eventLoopUtilization` stub (L119–124). [^bd-bun-perfhooks]
- [src/js/internal/perf_hooks/monitorEventLoopDelay.ts at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/internal/perf_hooks/monitorEventLoopDelay.ts) — Oven, 2026. Rank 1. Backs: §3, §5, §6 shared histogram, default 10, minimum 1, only `resolution` read (L54–68). [^bd-bun-meld]
- [src/runtime/timer/mod.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/timer/mod.rs) — Oven, 2026. Rank 1. Backs: §2, §3, §6 `EventLoopDelayMonitor::on_fire` records `actual − resolution`, nothing on the first fire (L430–464). [^bd-bun-timer]
- [src/jsc/bindings/JSNodePerformanceHooksHistogramPrototype.cpp at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/JSNodePerformanceHooksHistogramPrototype.cpp) — Oven, 2026. Rank 1. Backs: §3, §6 HDR range, reset on `enable()`, `delay_ns <= 0` ignored (L441–444, L475–476, L512). [^bd-bun-hist]
- [src/http/HTTPThread.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPThread.rs) — Oven, 2026. Rank 1. Backs: §2 the `HTTP Client` thread with its own loop (L1240, L1270, L1291). [^bd-bun-httpthread]
- [src/runtime/webcore/fetch/FetchTasklet.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/fetch/FetchTasklet.rs) — Oven, 2026. Rank 1. Backs: §2 chunk hand-off from the HTTP thread to the JS thread (L1023–1025, L2552, L2663, L2700). [^bd-bun-fetchtasklet]
- [src/threading/ThreadPool.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/threading/ThreadPool.rs) — Oven, 2026. Rank 1. Backs: §2 pool threads named `Bun Pool` (L229). [^bd-bun-threadpool]
- [src/threading/work_pool.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/threading/work_pool.rs) — Oven, 2026. Rank 1. Backs: §2 up to one pool thread per CPU (L138). [^bd-bun-workpool]
- [src/event_loop/README.md at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/event_loop/README.md) — Oven, 2026. Rank 1. Backs: §2 the concurrent task queue fed by other threads (L26). [^bd-bun-evloop]
- [src/js/node/_http_client.ts at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/_http_client.ts) — Oven, 2026. Rank 1. Backs: §2, §6 `node:http` client built on `node:net`/`node:tls` sockets (L2–3). [^bd-bun-httpclient]
- [docs/project/benchmarking.mdx at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/project/benchmarking.mdx) — Oven, 2026. Rank 1. Backs: §2, §3, §5 `--cpu-prof` writes a Chrome DevTools `.cpuprofile`, `--cpu-prof-md`. [^bd-bun-bench]
- [src/jsc/bindings/ZigGlobalObject.cpp at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/ZigGlobalObject.cpp) — Oven, 2026. Rank 1. Backs: §3, §5 JavaScriptCore options come from `BUN_JSC_*` (L306). [^bd-bun-jscopts]
- [runtime/tokio_util.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs) — Deno authors, 2026. Rank 1. Backs: §1, §2, §3, §5, §6 current-thread runtime with JS on the `block_on` thread (L29, L41–43), blocking pool of 32 (L54–63), `DENO_TOKIO_METRICS` (L95–98, L148). [^bd-deno-tokio]
- [libs/core/runtime/setup.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/core/runtime/setup.rs) — Deno authors, 2026. Rank 1. Backs: §2, §3 V8 platform workers capped at 4, foreground tasks drained on the JS thread (L120–121, L203). [^bd-deno-setup]
- [ext/node/polyfills/perf_hooks.js at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/ext/node/polyfills/perf_hooks.js) — Deno authors, 2026. Rank 1. Backs: §1, §2, §3, §5, §6 ELU stub (L203–204), `gc` in `NODE_ENTRY_TYPES` (L68), `monitorEventLoopDelay` wrapper (L292–296). [^bd-deno-perfhooks]
- [ext/node/ops/perf_hooks.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/ext/node/ops/perf_hooks.rs) — Deno authors, 2026. Rank 1. Backs: §3, §5 `EldHistogram` built on `tokio_eld` (L46). [^bd-deno-eldop]
- [tokio-eld 0.3.0, src/lib.rs](https://docs.rs/crate/tokio-eld/0.3.0/source/src/lib.rs) — crate author (published source), 2024. Rank 1. Backs: §2, §3, §6 tick, clock, `yield_now()`, record (L101–118). [^bd-tokio-eld]
- [tokio::task::yield_now (tokio 1.47.1)](https://docs.rs/tokio/1.47.1/tokio/task/fn.yield_now.html) — tokio project, 2025. Rank 1. Backs: §3 the yielding task goes to the back of the pending queue. [^bd-tokio-yield]
- [tokio::time::interval (tokio 1.47.1)](https://docs.rs/tokio/1.47.1/tokio/time/fn.interval.html) — tokio project, 2025. Rank 1. Backs: §3 missed ticks burst by default. [^bd-tokio-interval]
- [tokio::time::sleep (tokio 1.47.1)](https://docs.rs/tokio/1.47.1/tokio/time/fn.sleep.html) — tokio project, 2025. Rank 1. Backs: §3 millisecond granularity of tokio sleeps. [^bd-tokio-sleep]
- [libs/core/reactor_tokio.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/core/reactor_tokio.rs) — Deno authors, 2026. Rank 1. Backs: §2, §3 Deno timers are `tokio::time::sleep_until` (L26). [^bd-deno-reactor]
- [ext/fetch/lib.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/lib.rs) — Deno authors, 2026. Rank 1. Backs: §2 hyper-util client on `TokioExecutor` (L1095). [^bd-deno-fetch]
- [ext/telemetry/lib.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/ext/telemetry/lib.rs) — Deno authors, 2026. Rank 1. Backs: §5, §6 `v8js.gc.duration` and its bucket boundaries (L3352–3355). [^bd-deno-otel]
- [Cargo.lock at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/Cargo.lock) — Deno authors, 2026. Rank 1. Backs: §3 pins tokio-eld 0.3.0 and tokio 1.47.1. [^bd-deno-cargo]
- [CPU profiling](https://docs.deno.com/runtime/fundamentals/cpu_profiling/) — Deno project, living (read 2026-12-03). Rank 1 (tier B: the project's own docs). Backs: §2, §3, §5 `--cpu-prof` flags, default interval 1000 µs. [^bd-deno-cpuprof]
- [Performance measurement APIs (Node.js 24)](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html) — OpenJS Foundation, living. Rank 1. Backs: §3, §5 nanoseconds, resolution above zero, `samplePerIteration` added in v24.19.0. [^bd-node-perfhooks]
- [Introducing Riptide: WebKit's Retreating Wavefront Concurrent Garbage Collector](https://webkit.org/blog/7122/introducing-riptide-webkits-retreating-wavefront-concurrent-garbage-collector/) — WebKit project blog, 2017. Rank 4 (tier B: project engineering blog). Backs: §2, §3 concurrent, parallel marking in JavaScriptCore. [^bd-riptide]
- Lab: `research/javascript/event-loop-blocking/bun-deno/` (scripts, `pass.sh`, outputs in `out/`, profiles in `out/profiles/`, snippets in `snippets/`), Phase 2 pass of 2026-12-03 00:57–01:10. Builds: Bun 1.4.5+a7733435c (`oven/bun:1.4.5`, JavaScriptCore, linux arm64), Deno 2.9.8 (`denoland/deno:alpine-2.9.8`, V8 15.0.245.2-rusty), Node.js 24.22.1 (`node:24.22.1-bookworm-slim`) as reference. OrbStack Linux VM, kernel 7.2.12, 8 CPUs, Apple M2, `--network none`. 109 runs, one at a time, all exit 0; one-minute load 1.85–4.31, load gate (under 3.0) reached in 108 of 109. Snippet check of 2026-12-03 01:32 (correctness only). Backs: every ✅[^bd-lab]. [^bd-lab]
- Lab, preliminary: the same folder, `prelim/` (Phase 1, 2026-12-02 23:58 to 2026-12-03 00:35, one run each, one-minute load 2.7–6.9). Quoted only for cases with no Phase 2 run: `resolution: 0` (`eld-resolution0.out`, not a timing case), `--v8-flags=--prof` (`deno-v8-prof.out`), help texts (`help-texts.out`), Bun's inspector without `Debugger.setBreakpointsActive` (`inspect-pause-bun-{1,2}.out`), Bun's double `.cpuprofile` suffix and Deno's 496 ms Markdown figure (`culprit-*-1.out`, `culprit-parse.out`). [^bd-prelim]

## Notes for the assembler

- **Terms defined here** that others may define too:
  - heartbeat, gap and gap floor (W1 and W3 use the same probe);
  - ELU (event-loop utilization) and HDR (High Dynamic Range) histogram (W1 owns the Node.js meaning);
  - VM idle-wake latency;
  - sampling profiler / `.cpuprofile` format (W1 for Node.js);
  - current-thread runtime;
  - CDP (Chrome DevTools Protocol): W1 and W3 may define it first.
- **One merged table:** §5's support matrix already has a Node.js 24.22.1 column from my runs (`api-matrix-node-*`).
  Line it up with W1's Node.js numbers: ELU 0.313–0.319 and `monitorEventLoopDelay` max 100.27–112.72 at resolution 10 for a
  100 ms block (my script), next to W1's calibration.
- **Cross-area facts:**
  - (a) The 3 ms container floor and its cause: §3 "The container's 3 ms timer floor" and the §5 table. W1 asked why; the
    one-CPU-plus-spinner result (1.053 ms) answers it for Node.js too, because `Atomics.wait` behaves the same in all three.
    Deno's busy-CPU floor is 2.058 ms.
  - (b) The thread tables in `## 2.` are the ones W4 links from deep dive B (Bun `HTTP Client` thread; Deno's fetch on the
    JS thread).
  - (c) Pages clamp nested timers to about 4 ms (W3): a different cause from (a).
- **Phase 2 changed these Phase 1 conclusions** (findings.md says otherwise):
  - Deno's `monitorEventLoopDelay` at resolution 1 caught 1 of 12 blocks (Phase 1: 3 of 4). Its per-source counts are
    8/15 (setTimeout), 9/15 (setInterval), 1/15 (fs) and 12/15 (HTTP handler); Phase 1 had 0/5, 2/5, 0/5 and 3/5. The
    conclusion "do not alert on it" stands.
  - Deno's profile Markdown report: 248–304 ms in Phase 2, not 496 ms.
  - Bun's sampler ran at about 3 ms in all three Phase 2 runs.
  - The 5 ms block was the largest gap in 5 of 6 windows at 1 ms.
  - Bun fetch: main thread 30–34 ms (Phase 1: 46 ms), mean chunk 64–70 KiB (Phase 1: 128 KiB).
  - `setTimeout(fn, 10)` floor: 13.0–13.6 ms (Phase 1: 11.9 ms).
- **For the merged Summary:**
  - In Bun and Deno, only the heartbeat and a watchdog worker behave like their Node.js counterparts.
  - `eventLoopUtilization()` is always 0 in both.
  - Deno's `monitorEventLoopDelay` misses most blocks.
  - Bun's under-reports by up to `resolution`.
  - To name the culprit: `--cpu-prof` in both; in Deno also `--inspect` + `Debugger.pause` during the block.
