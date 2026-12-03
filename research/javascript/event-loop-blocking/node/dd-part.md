## 1. Mental model

### Node.js: one waiter, a metronome and a timesheet

Node.js runs every JavaScript callback of a process on one thread, the event-loop thread ✅[^n-dontblock]. Picture one waiter
serving every table. Two numbers describe how that waiter is doing:

- **Event-loop delay (lag):** how late the waiter gets back to something that was due. Node.js measures it with a metronome: a
  timer that should fire every R milliseconds (R is the *resolution*). If a tick due at 10 ms runs at 107 ms, the waiter was held
  up for about 97 ms ✅[^n-histogram-inl].
- **Event-loop utilization (ELU):** the share of the shift the waiter was *not* standing idle at the bar, waiting for the
  kernel to report new input. A value of 0.1 means busy 10 % of the time ✅[^n-perfhooks].

Artifact (Node.js 24.22.1 in a Linux container, Phase 2 pass, 3 runs, one-minute load 1.97 to 2.66): one 100 ms block inside a
1 s window gave ELU 0.114 to 0.119, a histogram `max` of 100.6 to 106.7 ms, and a histogram p99 (99th percentile) of only 12.5
to 14.3 ms ✅[^n-lab]. One long tick among about 80 short ones is invisible to p99; it is visible to `max` and to ELU.

### Node.js: a block versus a busy loop

A **block** is one uninterrupted stretch of the thread (one callback, one synchronous call, one garbage-collection pause): no
other callback can start until it ends. **Busy time** is many short callbacks back to back. Both drive ELU to 1, but only the
block makes anyone wait long. The same second of work, two shapes (container, 3 runs, load 1.97 to 2.66) ✅[^n-lab]:

| Work (1 s in total) | ELU | Longest heartbeat gap | Histogram `max` (R = 10 ms) |
|---|---|---|---|
| A `setImmediate` chain of 0.5 ms steps (one step per loop turn) | 1 | 4.03 to 5.27 ms | 11.9 to 12.2 ms |
| The same 2000 × 0.5 ms steps queued at once (all run in one check phase) | 1 | 1004.8 to 1007.2 ms | 11.7 to 12.0 ms (the block came before the histogram's first sample, see §6) |

A *heartbeat* here is a self-re-arming 1 ms timer that records the gap between its runs (`lib/probe.mjs`, the shared probe of
this lab); a gap far above the interval means the thread was held.

### Node.js: "async" does not mean "off the thread"

Only the part of an API that Node.js hands to another thread leaves the loop. The `async` keyword moves nothing. Container,
3 runs, load 1.93 to 2.38, longest heartbeat gap while each operation ran ✅[^n-lab]:

| Operation | Time | Longest gap | ELU over the operation |
|---|---|---|---|
| `zlib.gzipSync` of 32 MiB | 60.6 to 65.4 ms | 60.9 to 66.0 ms | 1 |
| `zlib.gzip` (callback) of the same buffer | 61.1 to 68.2 ms | 4.7 to 5.4 ms | 0.038 to 0.053 |
| `crypto.pbkdf2Sync`, 300,000 SHA-512 iterations | 83.3 to 86.0 ms | 84.2 to 86.1 ms | 1 |
| `crypto.pbkdf2` (callback), same work | 78.6 to 83.0 ms | 3.8 to 5.0 ms | 0.007 to 0.020 |
| `await fs.promises.readFile` (32.6 MB JSON), then `JSON.parse` | read 16.5 to 34.7 ms, parse 188.5 to 200.8 ms | 189.0 to 201.0 ms | 0.96 to 0.98 |
| An `async function` that loops 150 ms before its first `await` | 150.2 ms | 150.3 to 150.4 ms | 1 |

Which APIs use the thread pool, and why `*Sync` calls do not belong in request handlers, is covered in `JN-E1` and `JN-E6` of
[nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md); moving CPU work to a
worker is `JN-W1` in [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md).

## 2. Concept architecture

### Node.js: the meters and what one value of each means

| Meter | One value is | Unit | Sees a block that… | Misses |
|---|---|---|---|---|
| Heartbeat probe (`setTimeout` chain, `lib/probe.mjs`) | the time between two of its own callbacks | ms | is longer than the platform's timer floor (§3) | nothing at start: it counts from its own start time |
| `perf_hooks.monitorEventLoopDelay({ resolution })` (interval mode, default) | the time between two ticks of a repeating libuv timer: interval + delay ✅[^n-histogram-inl] | ns ✅[^n-perfhooks] | is clearly longer than R | a block before the first tick after `enable()` or `reset()`; blocks shorter than R (§4) |
| `monitorEventLoopDelay({ samplePerIteration: true })` (24.19.0 and later ✅[^n-perfhooks]) | per loop turn: (prepare − previous check) + poll overrun ✅[^n-histogram-cc] | ns | runs in a timer or immediate callback | blocks inside I/O callbacks when no timer is due soon; reports idle waits after watcher changes as delay (§3) |
| `performance.eventLoopUtilization()` | active / (active + idle) since a start point ✅[^n-elu-js] | ratio, ms | always (it is a time share) | *how long* any one block was |
| `worker.performance.eventLoopUtilization()` | the same, for a worker, read from its parent ✅[^n-worker-docs] | ratio | worker blocks | — |
| `PerformanceObserver({ entryTypes: ['gc'] })` | one garbage-collection pause on the thread ✅[^n-perf-cc] | ms | GC pauses | everything else |

### Node.js: the culprit-finding tools and which thread does the work

| Tool | Where it runs | Works while the loop is blocked? | Names the function? |
|---|---|---|---|
| `--cpu-prof` (V8 CPU profile) | a sampler thread that interrupts the JavaScript thread with a signal ✅[^n-sampler] | yes | yes, with self and total time |
| Watchdog worker + `inspector.Session#connectToMainThread()` | a worker thread; requests reach the main thread as V8 interrupts ✅[^n-mti] | yes | yes (`Debugger.pause` call frames, or a `Profiler` run) |
| `--report-on-signal` | a JavaScript signal listener on the event loop ✅[^n-report-js] | no: written after the block ends | no |
| `--trace-event-categories` | Node.js and V8 trace points | yes (recorded, read after exit) | no: names the loop phase (`RunTimers`) |

## 3. How it works

### Node.js: ELU comes from libuv's idle time

- Node.js turns on libuv's idle-time metric for the main loop (`uv_loop_configure(uv_default_loop(), UV_METRICS_IDLE_TIME);`,
  `src/node.cc` line 1606) ✅[^n-node-cc] and for every worker loop (`src/node_worker.cc` line 177) ✅[^n-node-worker-cc].
- libuv's `uv_metrics_idle_time` returns "the amount of time the event loop has been idle in the kernel's event provider
  (e.g. `epoll_wait`)", and the call is thread safe ✅[^n-uv-metrics].
- libuv stamps the entry time only for a poll with a non-zero timeout ("Only need to set the provider_entry_time if
  timeout != 0.", `src/unix/core.c` line 1062) ✅[^n-uv-core] and adds `exit_time - entry_time` after it (`src/uv-common.c`
  line 1013) ✅[^n-uv-common].
- `eventLoopUtilization()` returns idle = that sum and active = time since the loop started − idle
  (`const active = now[0] * 1e3 + now[1] / 1e6 - loopStart - loopIdleTime;`) ✅[^n-elu-js]. Passing an earlier result gives the
  delta for the window since then ✅[^n-perfhooks].
- Consequences, each measured (container, 3 runs, load 1.97 to 2.66) ✅[^n-lab]:
  - `spawnSync('sleep', ['1'])` gives ELU 1 with only 2.9 to 6.2 ms of CPU time: the thread waits in a system call, not in the
    poll. The Node.js docs use the same example ✅[^n-perfhooks].
  - A loop with immediates pending polls with timeout 0, because libuv's rule is "If there are any idle handles active, the
    timeout is 0." ✅[^n-uv-design]. A zero-timeout poll adds no idle time, so the saturated chain of §1 reads ELU 1.
  - A worker spinning 500 ms of every 1000 ms read 0.499 to 0.500 from its parent; the parent's own ELU stayed 0.001.
  - At the top level of the main module (before the first loop turn) all three values are 0 on Node.js 22.23.4, 24.22.1 and
    25.7.0 (lab), as the docs say for bootstrap ✅[^n-perfhooks].

### Node.js: one histogram sample (interval mode)

1. `monitorEventLoopDelay()` takes `resolution` (default 10, validated as an integer ≥ 1:
   `validateInteger(resolution, 'options.resolution', 1);`) ✅[^n-eld-js]. R = 0 and R = 0.5 throw `ERR_OUT_OF_RANGE` on all
   three builds ✅[^n-lab].
2. `enable()` starts a repeating libuv timer of R ms and unreferences it, so it never keeps the process alive
   (`uv_timer_start(&timer_, TimerCB, interval_, interval_);` then `uv_unref(...)`, `src/histogram.cc` lines 2429 to 2430)
   ✅[^n-histogram-cc].
3. Each tick calls `RecordDelta()`: if there was a previous tick, it records `time - prev_` in nanoseconds; then it stores the
   current time as `prev_` (`src/histogram-inl.h` lines 176 to 192) ✅[^n-histogram-inl]. So one sample is the interval plus the
   delay, and the first tick after `enable()` or `reset()` records nothing.
4. libuv re-arms a repeating timer from the current loop time before calling it (`uv_timer_again(handle);` then
   `handle->timer_cb(handle);`) ✅[^n-uv-timer]: a block of B ms gives one long sample, then normal samples again (no burst of
   catch-up ticks).
5. The histogram is created with `Histogram::Options { 1000 }` (lowest discernible value 1000 ns) ✅[^n-perf-cc] and the
   default highest value `std::numeric_limits<int64_t>::max()` ✅[^n-histogram-h]; `exceeds` counts values above the highest
   value, so in practice it stays 0 (a 1 s block left it at 0 in 6 of 6 runs) ✅[^n-lab].
6. The same callback emits trace counters (`delay`, `min`, `max`, `mean`, `stddev`) in the `node.perf.event_loop` trace
   category ✅[^n-perf-cc].

### Node.js: per-iteration sampling and its two blind spots

With `samplePerIteration: true`, a prepare hook stamps the time and reads `uv_backend_timeout()`; a check hook records
(prepare − previous check) plus any part of the poll phase that ran past that timeout ✅[^n-histogram-cc]. The docs warn that
the two modes "produce significantly different results and should not be compared directly" ✅[^n-perfhooks].

Measured in the container, 3 runs, one-minute load 1.96 to 2.54 ✅[^n-lab]:

- **A block in an I/O callback is missed** when the poll did not overrun its timeout. I/O callbacks run inside the poll phase,
  so their time only counts as overrun. With no timer due (libuv polls with an infinite timeout, ✅[^n-uv-design]) or with a
  1 s timer pending, a 100 ms block in an `fs.readFile` callback read 3.5 to 10.1 ms in 3 of 3 runs; with a 5 ms interval
  running it read 96.2 to 96.3 ms ✅[^n-lab].
- **An idle wait can count as delay.** The public `uv_backend_timeout()` returns 0 while file-descriptor changes are queued
  (`/* Need to call uv_run to update the backend fd state. */ return 0;`) ✅[^n-uv-core], although the loop itself then polls
  with the real timeout. An idle 300 ms after starting a TCP listener read 316.7 to 325.1 ms in 3 of 3 runs, against 10.1 ms
  for the same idle wait without a new listener; the first idle 500 ms of a fresh process read 504.4 to 510.9 ms ✅[^n-lab].

### Node.js: GC entries are main-thread pauses

Node.js installs V8 garbage-collection prologue and epilogue callbacks; the prologue stamps the start
(`performance_last_gc_start_mark = PERFORMANCE_NOW();`) and the epilogue builds the `gc` entry, only when someone observes
`gc` entries ✅[^n-perf-cc]. The duration is therefore the pause of the JavaScript thread. A forced full collection
(`global.gc()` with `--expose-gc`, ~300 MB heap) gave entries of 58.0, 65.4 and 80.4 ms and heartbeat gaps of 58.2, 65.5 and
80.5 ms (3 runs, load 2.50 to 2.63) ✅[^n-lab]. Entries carry `detail.kind` (major, minor, incremental, weak callbacks) and
`detail.flags` ✅[^n-perfhooks]; Node.js 24.22.1 also has a `NODE_PERFORMANCE_GC_MINOR_MARK_SWEEP` kind that 22.23.4 and 25.7.0
lack ✅[^n-lab].

### Node.js: reaching a busy main thread, and why a signal report cannot

- An inspector session that a worker connects to the main thread posts each request with
  `agent_->env()->RequestInterrupt(...)` ✅[^n-mti], which calls V8's `isolate()->RequestInterrupt(...)` ✅[^n-env-cc]. V8 runs
  interrupts at its checks inside running JavaScript, so `Debugger.enable` and `Debugger.pause` reach a thread stuck in a loop;
  `pause` is defined as "Stops on the next JavaScript statement." ✅[^n-pdl]. Measured: §4.
- `--report-on-signal` installs `process.on(sig, signalHandler)`, and the handler calls
  `nr.writeReport(sig, 'Signal', null, '')` ✅[^n-report-js]. A JavaScript listener runs only when the loop is free, so the
  report waits for the block to end (§4).
- The CPU profiler's sampler sends `SIGPROF` to the JavaScript thread (`pthread_kill(platform_data()->vm_tself(), SIGPROF);`)
  ✅[^n-sampler], so it samples a thread in a tight loop. Between samples the sampling thread waits with a timed condition
  variable (`running_cond_.WaitFor(&running_mutex_, nextSampleTime - now)`) ✅[^n-cpu-profiler], so its spacing can be no finer
  than the platform's timer wake-up (§3, next).

### Node.js: where the 3 ms floor in Linux containers comes from

All Linux containers of this lab ran in one OrbStack virtual machine (VM) with 8 virtual CPUs (vCPUs). There, every short sleep
lasts about 3 ms, with or without the event loop (3 runs each, load 2.07 to 2.98) ✅[^n-lab]:

| Requested | `setTimeout` chain, container (p50) | `Atomics.wait`, container (p50) | `setTimeout` chain, macOS (p50) | `Atomics.wait`, macOS (p50) |
|---|---|---|---|---|
| 0.1 ms | — | 2.98 ms | — | 0.16 ms |
| 1 ms | 2.98 to 3.00 ms | 2.98 to 2.99 ms | 1.30 to 1.31 ms | 1.52 ms |
| 2 ms | 3.00 ms | 2.99 ms | 2.57 ms | 3.02 ms |
| 5 ms | 6.35 to 6.40 ms | 6.24 to 6.28 ms | 6.32 to 6.33 ms | 7.52 ms |
| 10 ms | 13.44 to 13.65 ms | 13.43 to 13.60 ms | 12.08 to 12.10 ms | 13.93 to 14.54 ms |

`Atomics.wait` is a kernel wait on shared memory with no event loop involved, so the floor is not Node.js's or libuv's. With 8
spinning worker threads (no vCPU ever idle) the container's `setTimeout(1)` p50 fell to 1.07 ms and `Atomics.wait(0.1)` to
0.155 ms; with 1 spinning worker it stayed 3.0 ms (preliminary: Phase 1, one run each, one-minute load 10.9 and 9.3)
✅[^n-prelim]. So the floor comes from waking an idle vCPU, and it shrinks when the machine is busy. macOS sleeps also
overshoot, more for longer waits (the table's macOS columns); its cause was not investigated ⚠️ unverified.

## 4. Worked examples

### Node.js: calibrating the histogram and the heartbeat against known blocks

A known block is `busyWait(B)`: a loop that spins B ms. Each cell: 3 runs × 5 trials for the histogram, 3 runs × 3 trials for
the heartbeat; the block starts at a random point within one interval. "Hidden" counts trials whose result was at or below the
idle maximum of the same run, so the block could not be told from noise. Node.js 24.22.1; container (linux arm64) and macOS
26.1 (arm64); one-minute load 1.93 to 2.66 ✅[^n-lab].

| Meter | Idle p50 (container / macOS) | B = 5 ms | B = 20 ms | B = 100 ms | B = 250 ms |
|---|---|---|---|---|---|
| Histogram R = 1 ms | 3.0 / 1.29 | 5.1–9.3 / 5.1–7.2 (1 of 15 hidden on each) | 20.0–24.4 / 20.0–21.4 | 100.1–103.4 / 100.1–101.4 | 250.1–252.4 / 250.1–251.4 |
| Histogram R = 10 ms | 13.4–13.9 / 12.0 | 14.1–16.3 / 12.1–14.8 (hidden 10 / 11 of 15) | 20.1–33.7 / 20.1–31.6 | 100.1–112.1 / 101.5–110.2 | 250.1–262.7 / 252.7–261.5 |
| Histogram R = 20 ms | 26.7–27.6 / 22.1 | 27.3–30.1 / 22.1–25.3 (hidden 13 / 7 of 15) | 29.7–46.6 / 22.1–39.9 (hidden 3 / 3 of 15) | 100.1–123.5 / 100.1–119.3 | 250.2–276.3 / 250.3–269.7 |
| Histogram, `samplePerIteration` (container only) | — | 6.0–24.1 | 21.0–30.2 | 100.6–109.9 | 253.6–259.9 |
| Heartbeat 1 ms | 3.0 / 1.30–1.31 | 5.2–7.3 / 5.2–6.8 (hidden 4 / 3 of 9) | 20.1–20.4 / 20.1–21.5 | 100.0–100.1 / 100.0–101.3 | 250.0–250.1 / 250.0–251.4 |
| Heartbeat 10 ms | 13.4–14.3 / 12.1 | 13.3–15.9 / 12.1–12.7 (hidden 7 / 7 of 9) | 21.4–33.5 / 20.1–30.3 | 103.9–113.5 / 100.0–109.8 | 254.7–262.0 / 251.3–258.9 |

All values are the per-trial maximum in ms. Reading: the result is B plus between 0 and R plus the platform floor. `max − R`
under-reports a block by up to R, `max` over-reports it by up to R. A block is only resolved when it is clearly longer than R.

### Node.js: one window, three readings (runnable)

`node/snippets/meters.mjs` reports ELU, the histogram's `max` and p99 once per second, then calls `reset()`; a demo load blocks
100 ms every 1.5 s:

```js
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';

const R = 10;                                    // resolution in ms
const h = monitorEventLoopDelay({ resolution: R });
h.enable();
let elu0 = performance.eventLoopUtilization();

setInterval(() => {                              // one report per second
  const elu = performance.eventLoopUtilization(elu0);
  elu0 = performance.eventLoopUtilization();
  console.log(JSON.stringify({
    eluPct: +(elu.utilization * 100).toFixed(1),
    maxMs: +(h.max / 1e6).toFixed(1),            // longest tick-to-tick time: interval + delay
    p99Ms: +(h.percentile(99) / 1e6).toFixed(1),
    samples: h.count,
  }));
  h.reset();                                     // next window starts fresh
}, 1000).unref();

// demo load: a 100 ms block every 1.5 s, for 4.5 s
const t = setInterval(() => { const e = performance.now() + 100; while (performance.now() < e); }, 1500);
setTimeout(() => clearInterval(t), 4500);
```

Output on macOS (Node.js 24.22.1, a functional check, not a timing run; in the container the third window read ELU 9.5 %
and `max` 30.4 ms, the same pattern):

```
{"eluPct":0.6,"maxMs":12.4,"p99Ms":12.1,"samples":86}
{"eluPct":11.2,"maxMs":104.4,"p99Ms":13.4,"samples":77}
{"eluPct":9.5,"maxMs":12.1,"p99Ms":12.1,"samples":84}
{"eluPct":0.4,"maxMs":12.3,"p99Ms":12.1,"samples":85}
```

The second window shows the block in ELU and `max`, not in p99. The third window had a block too (ELU 9.5 %): at 3000 ms the
block and the report ran in the same timer turn, block first. The histogram had no tick between the block and `reset()`, and
the first tick after `reset()` only sets a new reference (§3), so the block's delay reached no window ✅[^n-lab]. Every
exporter that resets once per window inherits this blind spot.

### Node.js: GC pauses, two views (runnable)

`node/snippets/gc.mjs` (run with `node --expose-gc gc.mjs`) prints every GC entry of 5 ms or more:

```js
import { PerformanceObserver, constants } from 'node:perf_hooks';

const kinds = { [constants.NODE_PERFORMANCE_GC_MAJOR]: 'major', [constants.NODE_PERFORMANCE_GC_MINOR]: 'minor',
  [constants.NODE_PERFORMANCE_GC_INCREMENTAL]: 'incremental', [constants.NODE_PERFORMANCE_GC_WEAKCB]: 'weakcb' };
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (e.duration >= 5) console.log(`gc ${kinds[e.detail.kind] ?? e.detail.kind} ${e.duration.toFixed(1)} ms at ${e.startTime.toFixed(0)}`);
  }
}).observe({ entryTypes: ['gc'] });

// demo: keep ~2.5 million small objects, then force a full collection (run with --expose-gc)
const keep = []; for (let i = 0; i < 2.5e6; i++) keep.push({ i });
setTimeout(() => globalThis.gc?.(), 10);
```

The lab version (`node/gc-observe.mjs`) runs a 1 ms heartbeat beside the observer (container, 3 runs, load 2.50 to 2.63)
✅[^n-lab]:

| Phase | GC entries | Longest heartbeat gap |
|---|---|---|
| 1 s of short-lived allocation | 419 to 433 minor collections, longest 0.8 to 1.6 ms | 3.9 to 5.2 ms |
| Heap grown to 318 to 339 MB | minor up to 7.8 to 14.0 ms, major up to 8.1 to 17.8 ms | 15.4 to 20.8 ms |
| `global.gc()` on that heap | one major, 58.0 to 80.4 ms | 58.2 to 80.5 ms |

V8's `--trace-gc` line shows why natural major collections stay short: marking is spread over many small steps and finished by
one shorter pause ✅[^n-lab]:

```
Mark-Compact 293.9 (369.1) -> 263.9 (393.0) MB, pooled: 0 MB, 14.76 / 0.00 ms  (+ 2.2 ms in 544 steps since start of marking, biggest step 0.1 ms, walltime since start of marking 66 ms)
```

Counting collections, rather than timing them, is `JE-M5` in
[measuring-performance.md](../../javascript/best-practices/measuring-performance.md).

### Node.js: finding `slowCulprit` three ways

The target (`node/culprit-target.mjs`) calls `slowCulprit()`, a named loop, for a known time. Container, 3 runs per tool,
load 1.79 to 2.43 ✅[^n-lab].

**1. CPU profile.** `node/cpuprof-case.sh` runs:

```sh
node --cpu-prof --cpu-prof-dir=prof --cpu-prof-interval=1000 culprit-target.mjs --block=500
node cpuprofile-top.mjs prof --top=5     # self time and total time per function
```

`slowCulprit` had 488.4 to 501.4 ms self time and 500.2 to 501.4 ms total time of a 503 to 506 ms block; the
`performance.now` calls inside it showed up separately as `now` with 47.2 to 65.7 ms self time. In the container the median
spacing between samples was 2487 to 2897 µs at the default 1000 µs interval and 2070 to 2996 µs at 100 µs (the VM floor of
§3). On macOS the spacing followed the request: 125 µs at 100 µs and 1250 µs at 1000 µs (preliminary: Phase 1, one run each,
one-minute load 6.4) ✅[^n-prelim]. The interval flag and its 1000 µs default are documented ✅[^n-cli].

**2. A watchdog worker that pauses the main thread.** `node/snippets/watchdog-min.mjs`:

```js
import { Worker } from 'node:worker_threads';

const beat = new Int32Array(new SharedArrayBuffer(4));
setInterval(() => Atomics.add(beat, 0, 1), 5).unref();          // the main thread's pulse

new Worker(`
const { workerData: beat, parentPort } = require('node:worker_threads');
const { Session } = require('node:inspector/promises');
let last = Atomics.load(beat, 0), since = Date.now(), done = false;
const t = setInterval(async () => {
  const v = Atomics.load(beat, 0);
  if (v !== last) { last = v; since = Date.now(); return; }
  if (done || Date.now() - since < 100) return;                // stalled for 100 ms?
  done = true;               // keep the interval: a Session alone does not keep the worker alive
  const s = new Session(); s.connectToMainThread();
  const paused = new Promise((r) => s.once('Debugger.paused', r));
  await s.post('Debugger.enable'); await s.post('Debugger.pause');
  const { params } = await paused;
  const frames = params.callFrames.slice(0, 3).map((f) => (f.functionName || '(anonymous)') + ':' + (f.location.lineNumber + 1));
  await s.post('Debugger.resume'); s.disconnect();
  parentPort.postMessage(frames); clearInterval(t);
}, 5);`, { eval: true, workerData: beat })
  .on('message', (frames) => console.log('main thread was stuck in:', frames));

function slowCulprit(ms) { const e = performance.now() + ms; while (performance.now() < e); }
setTimeout(() => slowCulprit(1000), 300);
```

It prints `main thread was stuck in: [ 'slowCulprit:25', '(anonymous):26', 'listOnTimeout:685' ]` (container and macOS,
functional check) ✅[^n-lab]. The lab version (`node/watchdog.mjs`, 1000 ms block, 100 ms threshold) detected the stall 100.4
to 111.5 ms after the block began, received `Debugger.paused` 20.4 to 20.8 ms after detection with `slowCulprit :5` (the loop
line) as the top frame, and held the main thread paused for 0.08 to 0.10 ms before the resume reply, in 3 of 3 runs. Its
`--capture=profile` variant (`Profiler.start` at detection, `Profiler.stop` when the pulse returned) credited `slowCulprit`
with 868.5 to 889.0 ms self time ✅[^n-lab]. The API is documented as connecting "a session to the main thread inspector
back-end" from a worker ✅[^n-inspector].

**3. Trace events.** `node --trace-event-categories v8,node,node.perf.event_loop …` with the histogram on recorded a
`RunTimers` span of 308.0 to 310.5 ms (category `node,node.environment`) for a 303 to 305 ms block, and the histogram's
`delay` counter peaked at 314.4 to 322.5 ms ✅[^n-lab]. It shows the loop phase, not the function.

**What failed: `--report-on-signal`.** `SIGUSR2` sent 309 to 317 ms into a 2000 ms block produced a report 1697 to 1707 ms
after the signal, 6 to 7 ms after the block ended, with an empty JavaScript stack (`{"message":"","errorProperties":{}}`), in
3 of 3 runs; sent while idle, the report came 2 ms after the signal ✅[^n-lab].

### Node.js: what measuring costs

An otherwise idle process, 2 s windows. Container: 3 runs × 2 windows, load 1.98 to 2.45; macOS: 1 run × 2 windows, load
2.30 ✅[^n-lab]:

| Meter | ELU, container | CPU ms per s, container | ELU, macOS | CPU ms per s, macOS |
|---|---|---|---|---|
| none | 0 to 0.001 | 0.1 to 0.9 | 0 to 0.001 | 0.3 to 0.5 |
| heartbeat 1 ms | 0.016 to 0.026 | 23.8 to 44.8 | 0.037 to 0.039 | 32.5 to 42.3 |
| heartbeat 10 ms | 0.008 to 0.010 | 11.9 to 14.4 | 0.008 to 0.014 | 7.6 to 14.0 |
| histogram R = 1 ms | 0.005 to 0.007 | 10.6 to 14.0 | 0.023 to 0.024 | 16.9 to 17.7 |
| histogram R = 10 ms | 0.003 to 0.004 | 5.7 to 9.3 | 0.004 to 0.005 | 3.8 to 4.9 |
| `samplePerIteration` | 0 to 0.001 | 0.7 to 1.4 | 0 to 0.001 | 0.3 to 0.7 |

The 1 ms heartbeat ran about 333 loop turns per second in the container (its 3 ms floor) and about 785 on macOS.

## 5. Reference & invariants

### Node.js: API reference (Node.js 24.22.1 unless noted)

| API | Unit | Default / limits | Builds checked (22.23.4 / 24.22.1 / 25.7.0) |
|---|---|---|---|
| `monitorEventLoopDelay({ resolution })` | ns ✅[^n-perfhooks] | R = 10 ms, integer ≥ 1 ✅[^n-eld-js] | yes / yes / yes; 38 to 43 samples in 500 ms idle ✅[^n-lab] |
| `monitorEventLoopDelay({ samplePerIteration: true })` | ns | added in 24.19.0 ✅[^n-perfhooks] | silently ignored (interval mode, 24 to 25 samples in 300 ms) / honoured / silently ignored ✅[^n-lab] |
| histogram `min`, `max`, `mean`, `stddev`, `percentile(p)`, `count`, `exceeds`, `reset()` | ns | `exceeds` bound is `INT64_MAX` ✅[^n-histogram-h] | all |
| histogram `cdf`, `ccdf`, `countAt`, `export` | — | — | no / yes / no ✅[^n-lab] |
| `performance.eventLoopUtilization([u1[, u2]])` | ms and ratio | 0/0/0 before the first loop turn ✅[^n-perfhooks] | all ✅[^n-lab] |
| `perf_hooks.eventLoopUtilization` (alias) | — | — | no / yes / yes ✅[^n-lab] |
| `worker.performance.eventLoopUtilization()` | ms and ratio | — | all ✅[^n-lab] |
| `performance.nodeTiming.uvMetricsInfo` | counts | `loopCount`, `events`, `eventsWaiting` ✅[^n-perfhooks] | all ✅[^n-lab] |
| `PerformanceObserver` `gc` entries | ms | kinds major, minor, incremental, weakcb (+ minor-mark-sweep in 24.22.1) | all ✅[^n-lab] |
| `inspector.Session#connectToMainThread()`, `node:inspector/promises` | — | worker only ✅[^n-inspector] | all ✅[^n-lab] |
| `--cpu-prof`, `--cpu-prof-interval` | µs | 1000 µs ✅[^n-cli] | all ✅[^n-lab] |
| `--report-on-signal`, `--report-signal` | — | `SIGUSR2`, off by default ✅[^n-cli] | all ✅[^n-lab] |
| `--trace-event-categories` | — | categories listed in the tracing docs ✅[^n-tracing] | all ✅[^n-lab] |

### Node.js: OpenTelemetry metric names

The OpenTelemetry (OTel) semantic conventions v1.45.0 define, all with "Development" status ✅[^n-otel-semconv]:

- `nodejs.eventloop.delay.min`, `.max`, `.mean`, `.stddev`, `.p50`, `.p90`, `.p99`: gauges in seconds, read from
  `monitorEventLoopDelay`. The spec says they are separate values because Node.js "only returns single values through
  `perf_hooks.monitorEventLoopDelay([options])` and not the entire histogram".
- `nodejs.eventloop.utilization`: a gauge in [0, 1] from `eventLoopUtilization`.
- `nodejs.eventloop.time`: a counter in seconds with the attribute `nodejs.eventloop.state` = `active` or `idle`.

The JavaScript implementation (`@opentelemetry/instrumentation-runtime-node` 0.38.0) builds the delay gauges from one interval
histogram with `resolution: monitoringPrecision` (default 10 ms), divides by 1e9, skips an export with fewer than 5 samples
and calls `reset()` after each export ✅[^n-otel-js]. It does not subtract the resolution, so an idle process reports
`delay.min` of about 0.010 s.

### Node.js: invariants

- One interval-mode sample = interval + delay; the first tick after `enable()` or `reset()` records nothing ✅[^n-histogram-inl].
- A block shorter than R may be invisible; `max` lies between B and B + R + floor (§4) ✅[^n-lab].
- ELU idle time is only time spent inside a poll call with a non-zero timeout ✅[^n-uv-core]; ELU 1 says "never idle", not
  "CPU busy" and not "blocked" ✅[^n-lab].
- A `gc` entry's duration equals the main-thread pause (within 0.25 ms of the heartbeat gap in 3 of 3 forced runs) ✅[^n-lab].
- No Node.js document gives a server threshold for event-loop delay: the official guide asks only that "each of your
  JavaScript callbacks should complete quickly" ✅[^n-dontblock].

## 6. Trade-offs, pitfalls & misconceptions

- **"The histogram's min or p50 is the delay."** It is interval + delay: idle p50 at R = 10 ms was 13.4 to 13.9 ms in the
  container and 12.0 ms on macOS ✅[^n-lab]. OTel exports the raw value ✅[^n-otel-js]; `@fastify/under-pressure` 9.2.2
  reports `Math.max(0, histogram.mean / 1e6 - resolution)` ✅[^n-under-pressure]. Two tools, two conventions for the same
  histogram: compare like with like.
- **"p99 or the mean shows the block."** One 100 ms block in 1 s: p99 12.5 to 14.3 ms, mean 12.7 to 12.9 ms, max 100.6 to
  106.7 ms ✅[^n-lab]. A mean-based limit (as in under-pressure) needs a long block to move. Alert on `max` per window, or on
  the count of samples over a line.
- **`exceeds` as an alarm.** The docs say it counts delays over "the maximum 1 hour event loop delay threshold"
  ✅[^n-perfhooks]; in 24.22.1 the bound is `INT64_MAX` ✅[^n-histogram-h], and the 1 hour bound (`3.6e12` ns) belongs to
  Node.js 14 ✅[^n-node14]. Both are Rank 1; the source code of the build governs, so the doc sentence is stale. It stayed 0
  after a 1 s block in 6 of 6 runs ✅[^n-lab].
- **Blind spot after `enable()` and `reset()`.** `spawnSync('sleep 1')` and the 1 s batch of §1, started right after
  `enable()`, left the histogram with 2 to 3 samples and a `max` of 11.2 to 12.0 ms in 3 of 3 runs; a 100 ms block right after
  `enable()` read 14.7 to 14.8 ms in interval mode and 100.1 ms in iteration mode ✅[^n-lab]. Exporters that `reset()` per
  window lose blocks that start just after the reset (§4).
- **Stopping a meter in the callback that ends the block.** The histogram then never sees it (count 0 in the no-grace run).
  The shared heartbeat now records the open gap at `stop()` (`openGapMs`), so it caught the same blocks: 1009.4 ms for
  `spawnSync`, 1004.4 ms for the batch (1 run, load 2.30) ✅[^n-lab].
- **`samplePerIteration` is not a drop-in replacement.** It misses blocks in I/O callbacks, reports idle waits after new
  file descriptors as delay (316.7 to 325.1 ms for 300 ms of idle), and Node.js 22.23.4 and 25.7.0 ignore the option without
  an error ✅[^n-lab].
- **ELU 1 is neither "CPU 100 %" nor "blocked".** `spawnSync` gave ELU 1 with 2.9 to 6.2 ms of CPU; the saturated chain gave
  ELU 1 with a longest gap of 4.0 to 5.3 ms ✅[^n-lab].
- **A 1 ms heartbeat is not free.** It added ELU 0.016 to 0.039 and 24 to 45 ms of CPU per second to an idle process
  (§4) ✅[^n-lab].
- **The container floor moves with machine load.** Idle-VM heartbeat values cannot be compared with values from a loaded VM
  (§3); bare-metal Linux was not available to check ⚠️ unverified.
- **`--cpu-prof-interval` cannot beat the platform's wake-up grain.** In the quiet VM, both 100 µs and 1000 µs gave 2.1 to
  3.0 ms between samples ✅[^n-lab].
- **Self time splits the culprit** across the builtins it calls (`now`: 47 to 72 ms of the 500 ms block); read total time
  too ✅[^n-lab].
- **`--report-on-signal` is not a hang dump** (§4): late and without a JavaScript stack ✅[^n-lab].
- **A watchdog must keep its own worker alive.** An inspector `Session` waiting for a reply does not keep the worker's event
  loop alive: with the worker's interval cleared before `Debugger.enable`, the worker exited with code 0 and printed nothing
  (functional check, container) ✅[^n-lab]. The pause also holds the main thread until `Debugger.resume` arrives; a watchdog
  that dies in between would leave it paused ⚠️ unverified (not tested).
- **A native call cannot be interrupted.** V8 interrupts run at checks inside JavaScript ✅[^n-env-cc]; a watchdog's pause
  during a long `zlib.gzipSync` or `spawnSync` should wait for the call to return ⚠️ unverified (not run).
- **`uvMetricsInfo.loopCount` is 32-bit.** Node.js copies it with `static_cast<int32_t>(metrics.loop_count)` ✅[^n-perf-cc],
  so it wraps after 2^31 loop turns (source only, not run).
- **No official threshold.** Neither the Node.js docs ✅[^n-dontblock], nor the OTel conventions ✅[^n-otel-semconv], give a
  number; under-pressure's limits default to 0, meaning off, and its README example uses `maxEventLoopDelay: 1000`
  ✅[^n-under-pressure]. The 50 ms long-task line is a browser rule (`JB-R7` in
  [browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md)).
- **Microtask chains** do not yield to timers at all: `JN-E3` in
  [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md).

## References (part)

- [Performance measurement APIs (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/perf_hooks.html) — Node.js project, 2026. Rank 1. Backs: §1 ELU; §2 meters; §3 ELU, iteration mode, GC kinds; §5 API table; §6 `exceeds`. [^n-perfhooks]
- [lib/internal/perf/event_loop_delay.js at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/perf/event_loop_delay.js) — Node.js project, 2026. Rank 1. Backs: §3 resolution default and minimum (lines 87 to 89); §5. [^n-eld-js]
- [src/node_perf.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_perf.cc) — Node.js project, 2026. Rank 1. Backs: §3 histogram options and trace counters (lines 289 to 313), GC callbacks (lines 152 to 165, 194 to 245); §6 `loopCount` cast (line 284). [^n-perf-cc]
- [src/histogram-inl.h at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/histogram-inl.h) — Node.js project, 2026. Rank 1. Backs: §1; §2; §3 `RecordDelta` (lines 176 to 192); §5. [^n-histogram-inl]
- [src/histogram.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/histogram.cc) — Node.js project, 2026. Rank 1. Backs: §2; §3 interval timer (lines 2425 to 2431), iteration hooks (lines 2504 to 2529). [^n-histogram-cc]
- [src/histogram.h at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/histogram.h) — Node.js project, 2026. Rank 1. Backs: §3 and §6 highest value (lines 30 to 33). [^n-histogram-h]
- [src/node_perf.cc at v14.21.3](https://github.com/nodejs/node/blob/v14.21.3/src/node_perf.cc) — Node.js project, 2023. Rank 1. Backs: §6 the 1 hour bound (lines 422 to 430). [^n-node14]
- [lib/internal/perf/event_loop_utilization.js at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/perf/event_loop_utilization.js) — Node.js project, 2026. Rank 1. Backs: §2; §3 ELU formula (lines 33 to 54). [^n-elu-js]
- [src/node.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node.cc) — Node.js project, 2026. Rank 1. Backs: §3 idle metric on the main loop (line 1606). [^n-node-cc]
- [src/node_worker.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_worker.cc) — Node.js project, 2026. Rank 1. Backs: §3 idle metric on worker loops (line 177). [^n-node-worker-cc]
- [lib/internal/process/report.js at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/report.js) — Node.js project, 2026. Rank 1. Backs: §2; §3 signal listener (lines 138 to 156). [^n-report-js]
- [src/inspector/main_thread_interface.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/inspector/main_thread_interface.cc) — Node.js project, 2026. Rank 1. Backs: §2; §3 `RequestInterrupt` (lines 207 to 219). [^n-mti]
- [src/env.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc) — Node.js project, 2026. Rank 1. Backs: §3 V8 interrupt (line 1638); §6 native calls. [^n-env-cc]
- [deps/v8/include/js_protocol.pdl at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/include/js_protocol.pdl) — Node.js project (copy of V8), 2026. Rank 1. Backs: §3 `Debugger.pause` (lines 297 to 298). [^n-pdl]
- [deps/v8/src/libsampler/sampler.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/libsampler/sampler.cc) — Node.js project (copy of V8), 2026. Rank 1. Backs: §2; §3 `SIGPROF` sampling (line 601). [^n-sampler]
- [deps/v8/src/profiler/cpu-profiler.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/profiler/cpu-profiler.cc) — Node.js project (copy of V8), 2026. Rank 1. Backs: §3 timed wait between samples (lines 316 to 320). [^n-cpu-profiler]
- [Command-line API (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/cli.html) — Node.js project, 2026. Rank 1. Backs: §4 `--cpu-prof-interval`; §5. [^n-cli]
- [Inspector (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/inspector.html) — Node.js project, 2026. Rank 1. Backs: §4; §5 `connectToMainThread`. [^n-inspector]
- [Trace events (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/tracing.html) — Node.js project, 2026. Rank 1. Backs: §5 categories. [^n-tracing]
- [Worker threads (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/worker_threads.html) — Node.js project, 2026. Rank 1. Backs: §2 worker ELU. [^n-worker-docs]
- [Don't Block the Event Loop (or the Worker Pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) — Node.js project, living. Rank 1. Backs: §1 one thread; §5 and §6 no numeric threshold. [^n-dontblock]
- [Metrics operations](https://docs.libuv.org/en/v1.x/metrics.html) — libuv project, living. Rank 1. Backs: §3 `uv_metrics_idle_time`. [^n-uv-metrics]
- [Design overview: the I/O loop](https://docs.libuv.org/en/v1.x/design.html) — libuv project, living. Rank 1. Backs: §3 poll-timeout rules. [^n-uv-design]
- [src/unix/core.c at v1.52.1](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/core.c) — libuv project, 2026. Rank 1. Backs: §3 idle stamping (lines 1059 to 1066), `uv_backend_timeout` (lines 414 to 419); §5. [^n-uv-core]
- [src/uv-common.c at v1.52.1](https://github.com/libuv/libuv/blob/v1.52.1/src/uv-common.c) — libuv project, 2026. Rank 1. Backs: §3 idle accumulation (lines 991 to 1015). [^n-uv-common]
- [src/timer.c at v1.52.1](https://github.com/libuv/libuv/blob/v1.52.1/src/timer.c) — libuv project, 2026. Rank 1. Backs: §3 repeating timers (lines 185 to 193). [^n-uv-timer]
- [Semantic conventions for Node.js runtime metrics (v1.45.0)](https://github.com/open-telemetry/semantic-conventions/blob/v1.45.0/docs/runtime/nodejs-metrics.md) — OpenTelemetry, 2026. Rank 1 (tier B: the project's own specification). Backs: §5 metric names; §6 no threshold. [^n-otel-semconv]
- [instrumentation-runtime-node 0.38.0: eventLoopDelayCollector.ts](https://github.com/open-telemetry/opentelemetry-js-contrib/blob/instrumentation-runtime-node-v0.38.0/packages/instrumentation-runtime-node/src/metrics/eventLoopDelayCollector.ts) — OpenTelemetry, 2026. Rank 1 (tier B: the project's own source). Backs: §5 implementation; §6 raw values. [^n-otel-js]
- [under-pressure 9.2.2: index.js](https://github.com/fastify/under-pressure/blob/v9.2.2/index.js) — Fastify project, 2026. Rank 1 (tier B: the project's own source and README). Backs: §6 `mean − resolution` (line 169), defaults 0 (README line 83). [^n-under-pressure]
- Lab: `research/javascript/event-loop-blocking/node/` (scripts, `pass.sh`, `pass-gc-rerun.sh`, outputs in `out/`, runnable snippets in `snippets/` with their check output), Phase 2 pass of 2026-12-03 00:46 to 00:57 (GC lines re-run 01:29 to 01:30), Node.js 24.22.1 in `node:24.22.1-bookworm-slim` (V8 13.6.233.17, libuv 1.52.1, linux arm64, OrbStack VM, 8 vCPUs), Node.js 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1 arm64 (Apple M2), one run at a time, load gate reached for every run, one-minute load 1.79 to 2.98 at the start of the runs (at most 3.52 at their end). Rank 1 (primary measurement). Backs: every ✅[^n-lab]. [^n-lab]
- Lab, preliminary: the same folder, `prelim/` (Phase 1, 2026-12-03 00:01 to 00:25, one run per case, one-minute load 2.6 to 12.3; quoted only where Phase 2 has no run: spinning-worker floor test, macOS CPU-profile spacing). Rank 1 (primary measurement). Backs: §3 floor under load; §4 macOS profile spacing. [^n-prelim]

## Notes for the assembler

- **Terms defined here** (define once in the merged doc): event-loop delay, ELU, resolution R, block vs busy time, heartbeat
  probe (W2 and W3 use the same `lib/probe.mjs`), GC pause, vCPU / VM, self vs total time. Abbreviations spelled out here:
  ELU, OTel, VM, vCPU, p50/p99.
- **Cross-area facts to line up:** the ~3 ms container floor (here: a VM idle-wake effect, gone with all vCPUs busy, Phase 1
  only) should match W2's Bun/Deno container gap floor; the probe's `openGapMs` fix (W4's finding) is relied on in §6; W3's
  `requestAnimationFrame`/LoAF material is the browser counterpart of the §2 tables (one cross-runtime "which meter sees what"
  table would help); `worker.performance.eventLoopUtilization()` has no Bun/Deno equivalent unless W2 found one.
- **Phase 2 changed these Phase 1 conclusions:** (1) container `--cpu-prof` spacing at the default 1000 µs is 2.5 to 2.9 ms
  on a quiet machine (Phase 1, under load, had 1.07 ms); (2) the container floor is not a strict 3 ms grid: 10 ms sleeps last
  13.4 to 13.6 ms, and macOS sleeps of 2 ms or more overshoot too; (3) forced full GC 58 to 80 ms (Phase 1 under load: 58 to
  149 ms); (4) with the updated probe, the heartbeat no longer loses a block that ends just before `stop()`; only the
  histogram does; (5) idle histogram p50 at R = 10 ms is 13.4 to 13.9 ms (container), 12.0 ms (macOS).
- **For the merged Summary:** "watch `max` per window and ELU, not p99"; "the first sample after `enable()`/`reset()` is
  blind"; "`--report-on-signal` cannot see a blocked loop; a watchdog worker with `connectToMainThread()` can"; "no official
  server threshold exists".
- Snippets were run as shown (container and macOS, `node/snippets/check-c24.txt`, `check-h24.txt`); they are functional
  checks, not timing runs; their numbers are not quoted as measurements except as example output.
