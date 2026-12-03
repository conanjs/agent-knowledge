---
schema: knowledge-doc/v1
type: reference
topic: js-runtime/event-loop-blocking
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1) in node:24.22.1-bookworm-slim, linux arm64; Node.js 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1 arm64", "Bun 1.4.5 (JavaScriptCore) and Deno 2.9.8 (V8 15.0, tokio 1.47.1) in Linux containers", "Chrome 158.0.8127.108 and Edge 158.0.4370.45 (headless and windowed), Firefox 161.0.1 (headless and windowed), WebKit 625.1.21 (Playwright build 2311, windowed)", "Lab: Phase 2 pass of 2026-12-03 on an Apple M2 (containers in an OrbStack VM with 8 vCPUs), one timing run at a time, one-minute load 1.65 to 4.31", "Second lab of 2026-12-03 on Windows 11 x64 (Intel Core i7-10750H): Node.js 24.22.1 (22.23.4 and 25.7.0 for API presence), Bun 1.4.5 and Deno 2.9.8 natively and in WSL2 containers; Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless; each run started below 20 % total CPU", "WebKit part of the second lab, 2026-12-03 18:23 to 18:47, on the same Windows 11 x64 PC: Playwright's WebKit build 2311 in a visible, focused window, each run started below 20 % total CPU"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [event-loop, event-loop-delay, event-loop-utilization, monitorEventLoopDelay, perf_hooks, heartbeat, long-tasks, long-animation-frames, event-timing, inp, opentelemetry, cpu-profile, nodejs, bun, deno, chrome, firefox, webkit]
derived-from: [js-runtime/event-loop-blocking/measuring-event-loop-blocking-deep-dive.md]
ranked-sources: true
---

# Event-loop lag metrics: what each meter reports

## Summary
**TL;DR:** Lookup tables for every meter of event-loop blocking:
- in server runtimes: Node.js's delay histogram and event-loop utilization, garbage-collection entries, CPU (central processing unit) profiles, trace events, OpenTelemetry names and a watchdog worker, each with its Bun and Deno behaviour;
- in pages: `longtask`, Long Animation Frames, Event Timing and INP, frame gaps, heartbeats and clock resolution.

Each row says what one value is, its unit and limits, what it misses, and where it worked in the lab. The meter that worked everywhere was a self-re-arming timer (a heartbeat): it read a 100 ms block as 100.0 to 104.1 ms in Node.js, Bun and Deno ✅[^lab], and as 100.1 to 102.0 ms on Windows x64, natively and in WSL2 (Windows Subsystem for Linux 2) containers ✅[^lab-win]. Bun's and Deno's delay histograms and utilization did not report the same block correctly ✅[^lab].

**Use this when:**
- you pick or read an event-loop metric (`monitorEventLoopDelay`, `eventLoopUtilization`, `nodejs.eventloop.*`, `longtask`, `long-animation-frame`, `event` entries);
- you port such a metric to Bun or Deno;
- a heartbeat floor or a calibration value needs explaining.

**Not this doc:**
- the steps to measure an operation → [measure-event-loop-blocking.md](measure-event-loop-blocking.md);
- which work runs on the JavaScript thread → [what-runs-on-the-event-loop-thread.md](what-runs-on-the-event-loop-thread.md);
- the mechanisms, source lines and every measurement → [measuring-event-loop-blocking-deep-dive.md](measuring-event-loop-blocking-deep-dive.md).

## Scope
**Covered.** Every meter the lab ran against known blocks: a busy loop of 5, 20, 50, 100 or 250 ms whose length is known.
- **Server runtimes:** Node.js 24.22.1 in a linux arm64 container, Node.js 22.23.4, 24.22.1 and 25.7.0 on macOS, Bun 1.4.5 and Deno 2.9.8 in containers. Also measured on Windows x64: the same three runtimes natively and in WSL2 containers (floors and calibration of Catalog 2, 6 and 7) ✅[^lab-win].
- **Pages:** headless Chrome 158, Edge 158 and Firefox 161.0.1, a Chrome window with the focus, and WebKit in a visible window (WebKit runs only windowed here). Also measured on Windows x64: headless Chrome, Edge and Firefox, and WebKit build 2311 in a visible, focused window ✅[^lab-win].

**Lab conditions** (Phase 2 pass of 2026-12-03, one timing run at a time, 3 runs per timing case unless a cell says otherwise; loads below) ✅[^lab].

| Runs | One-minute load |
|---|---|
| Node.js | 1.79 to 2.98 |
| Bun and Deno | 1.85 to 4.31 (the load gate, below 3.0, was missed in 1 of 109 runs) |
| Browsers | 1.65 to 3.87 for timing runs |

The Windows x64 runs used a CPU gate instead: each started only when total CPU use over 2 s was below 20 % (5.7 to 19.9 % at the start of the 155 server-runtime and page runs quoted here), 3 runs per case ✅[^lab-win].

Firefox timing runs had the timer-precision reduction turned off (`privacy.reduceTimerPrecision=false`, a 20 µs clock); the clock-resolution row uses Firefox's defaults. Calibration values (Catalog 7 and 8) are Phase 2 ranges in ms over 3 runs (Node.js: 3 runs × 3 to 5 trials); a block runs in a timer callback unless the row names another placement.

**Terms** (each with an everyday picture and an example).
- **Block:** one uninterrupted stretch during which the thread cannot start its next callback. Like a single cashier serving one customer for a long time while the queue waits. Example: `busyWait(100)` inside a timer callback is a 100 ms block.
- **Heartbeat:** a timer that re-arms itself and records the time between its ticks; a tick that comes late shows how long the thread was busy. Like a metronome that falls silent while someone holds it. Example: with a 1 ms interval, one gap of 101 ms means about 100 ms of block.
- **R:** the resolution, the interval of a meter's own timer. Like how often a guard looks at the clock: a guard who looks every 10 minutes misses a 5-minute absence. Example: `monitorEventLoopDelay({ resolution: 10 })`.
- **ELU:** event-loop utilization, the share of a time window the loop spent running callbacks instead of waiting for events. Like the share of a shift a waiter spent serving rather than standing at the bar. Example: 0.25 means busy for a quarter of the window.
- **GC:** garbage collection, the engine freeing memory that nothing uses any more; parts of it pause JavaScript. Like a cleaning crew that closes the room for a moment.
- **LoAF:** Long Animation Frames, a browser report for each frame that took 50 ms or more, naming the scripts that ran in it. Like a train-delay report that lists who held the doors. Example: an entry with `duration` 100 and one script whose `invoker` is `TimerHandler:setTimeout`.
- **INP:** Interaction to Next Paint, the time from a person's click, tap or key press to the next picture on screen, taken from the worst interaction of a page visit (one in every 50 interactions is ignored). Like timing a waiter from your raised hand to the plate arriving.
- **rAF:** `requestAnimationFrame`, a callback the browser runs once before each frame it draws; the time between two of them is the frame gap. Like the gap between two frames of a film. Example: about 16.7 ms between callbacks at 60 frames per second.
- **p50 / p99:** the 50th and 99th percentiles: half of the values are at or below p50, 99 % at or below p99. Example: of 100 samples where only one is a 100 ms block, p99 can still look normal; only `max` shows the block.
- **vCPU:** virtual CPU (central processing unit), a processor core as a virtual machine sees it.

**Not covered:**
- Not measured: bare-metal Linux (the Linux runs were containers in two VMs, OrbStack on macOS and WSL2 on Windows), Safari itself, phones; on Windows: an unfocused WebKit window, visible Chrome, Edge and Firefox windows, GC pause timing (only the count of `gc` entries was read: 6 to 8 in Node.js, 0 in Bun and Deno), CPU profiles and the watchdog.
- How to fix a block: `JB-R7` and `JN-E6` (see Related).

## Catalog

### 1. Server meters: what one value is

| Meter | One value is | Unit | Default and limits | Misses |
|---|---|---|---|---|
| Heartbeat: a `setTimeout` chain re-armed every 1 ms, recording the gap between its callbacks (`lib/probe.mjs`) | the time between two of its own callbacks | ms | the interval you choose; floor per platform in table 6 ✅[^lab] | blocks near or below the floor; at 1 ms it costs Node.js ELU 0.016 to 0.039 and 24 to 45 ms of CPU per second ✅[^lab] |
| `monitorEventLoopDelay()`, interval mode (Node.js) | the time between two ticks of a repeating libuv timer: interval plus delay ✅[^histogram-inl] | ns ✅[^perfhooks] | `resolution` default 10 ms, an integer of at least 1 ✅[^eld-js]; lowest value 1000 ns ✅[^node-perf]; highest `INT64_MAX`, so `exceeds` stays 0 ✅[^histogram-h] | a block before the first tick after `enable()` or `reset()` (that tick records nothing) ✅[^histogram-inl]; blocks shorter than R |
| `monitorEventLoopDelay({ samplePerIteration: true })` (Node.js 24.19.0 and later ✅[^perfhooks]) | per loop turn: prepare minus the previous check, plus any poll overrun ✅[^histogram-cc] | ns | not comparable with interval mode ✅[^perfhooks] | blocks inside I/O (input/output) callbacks when no timer is due soon; counts an idle wait after a new file descriptor as delay ✅[^lab] |
| `performance.eventLoopUtilization()` | active ÷ (active + idle) since a start point ✅[^elu-js]; idle is only time inside a poll with a non-zero timeout ✅[^uv-core] ✅[^uv-metrics] | ratio 0 to 1, plus ms | pass an earlier result to get one window ✅[^perfhooks] | how long any one block was |
| `worker.performance.eventLoopUtilization()` | the same, for a worker, read from its parent ✅[^node-worker] | ratio | — | — |
| `PerformanceObserver` with `entryTypes: ['gc']` (Node.js) | one GC pause of the thread, with `detail.kind` (major, minor, incremental, weak callbacks) ✅[^perfhooks] | ms | recorded only while someone observes `gc` ✅[^node-perf] | every pause that is not a GC |
| `--cpu-prof` (Node.js, Bun, Deno) | one call-stack sample per interval, written as a `.cpuprofile` (`nodes`, `samples`, `timeDeltas`) ✅[^node-cli] ✅[^bun-bench] ✅[^deno-cpuprof] | µs between samples | `--cpu-prof-interval`, default 1000 µs ✅[^node-cli] ✅[^bun-bench] ✅[^deno-cpuprof]; V8 interrupts the JavaScript thread with `SIGPROF` ✅[^v8-sampler] | spacing finer than the platform's wake-up grain ✅[^lab] |
| `--trace-event-categories` (Node.js) | trace spans; the histogram's `delay`, `min`, `max`, `mean`, `stddev` counters in category `node.perf.event_loop` ✅[^node-perf] | µs | the docs' category list does not name `node.perf.event_loop` ✅[^node-tracing] | the function: a span names the loop phase (`RunTimers`) ✅[^lab] |
| OpenTelemetry `nodejs.eventloop.delay.min`, `.max`, `.mean`, `.stddev`, `.p50`, `.p90`, `.p99` | one statistic of the delay histogram per export ✅[^otel-semconv] | s (gauge) | status "Development" ✅[^otel-semconv]; the JavaScript collector uses R = 10 ms, skips an export with fewer than 5 samples and resets after each ✅[^otel-js] | the resolution is not subtracted ✅[^otel-js]; the blind spot after each reset |
| OpenTelemetry `nodejs.eventloop.utilization`, `nodejs.eventloop.time` | ELU; active or idle time by `nodejs.eventloop.state` ✅[^otel-semconv] | ratio; s (counter) | status "Development" ✅[^otel-semconv] | as ELU |
| Watchdog worker with a shared-memory pulse (`Atomics`) | time since the main thread last bumped a shared counter | ms | its own timer (10 ms in the lab) ✅[^lab] | nothing about the stall, as long as its own event loop stays free ✅[^lab] |
| Watchdog + `inspector.Session#connectToMainThread()` + `Debugger.pause` (Node.js) | the main thread's call frames at the pause ✅[^node-inspector] | — | requests reach the thread as V8 interrupts ✅[^node-mti] | a pause during a long native call (not measured) |
| `--report-on-signal` (Node.js) | one diagnostic report | — | `SIGUSR2` by default, off ✅[^node-cli] | the block: a JavaScript listener writes the report after it ends ✅[^node-report] |

### 2. Server meters: behaviour per runtime (measured)

| Meter | Node.js 22.23.4 / 24.22.1 / 25.7.0 | Bun 1.4.5 | Deno 2.9.8 |
|---|---|---|---|
| Heartbeat | works ✅[^lab] | works ✅[^lab] | works ✅[^lab] |
| `monitorEventLoopDelay`, one 100 ms block, R = 10 ms, `max` | 100.27 to 112.72 ms ✅[^lab]; also measured on Windows x64: 115.8 to 116.2 ms ✅[^lab-win] | 80.09 to 91.68 ms: records only the lateness beyond R ✅[^bun-timer] ✅[^lab]; Windows x64: 97.4 to 99.2 ms ✅[^lab-win] | 0.093 to 0.153 ms: samples a `yield_now()` round trip ✅[^tokio-eld] ✅[^lab]; Windows x64: 0 to 100.2 ms ✅[^lab-win] |
| — calls to `monitorEventLoopDelay()` | a new histogram each ✅[^eld-js] | one shared object; `enable()` resets it ✅[^bun-meld] ✅[^bun-hist] | a `tokio_eld` histogram each ✅[^deno-eldop] |
| — `resolution: 0` | `ERR_OUT_OF_RANGE` (0.5 too) ✅[^lab] | `ERR_OUT_OF_RANGE` ✅[^lab] | accepted; `enable()` panics and exits 1 (one preliminary run) ✅[^lab] |
| — `samplePerIteration: true` | ignored / honoured / ignored, without an error ✅[^lab] | not read ✅[^bun-meld] | not read ✅[^deno-perfhooks] |
| ELU, window holding the 100 ms block | 0.313 to 0.319 (24.22.1) ✅[^lab]; Windows x64: 0.322 to 0.326 ✅[^lab-win] | always 0 ✅[^bun-compat]; also on Windows x64 ✅[^lab-win] | always 0 ✅[^deno-perfhooks] ✅[^lab]; also on Windows x64 ✅[^lab-win] |
| Worker ELU, half-busy worker | 0.480 to 0.484 ✅[^lab] | 0, plus a `NotImplementedError` warning ✅[^lab] | 0 ✅[^lab] |
| Loop busy time some other way | — | none | `DENO_TOKIO_METRICS=1` prints tokio's `total_busy_duration` (undocumented) ✅[^deno-tokio] |
| GC pauses | `gc` entries; `NODE_PERFORMANCE_GC_MINOR_MARK_SWEEP` only in 24.22.1 ✅[^lab] | no `gc` entries ✅[^bun-compat]; `BUN_JSC_logGC=1` log ✅[^bun-jscopts] | `gc` listed, never emitted ✅[^deno-perfhooks] ✅[^lab]; `--v8-flags=--trace-gc` log ✅[^lab] |
| `--cpu-prof` | `(idle)` samples; sum of deltas is right ✅[^lab] | no idle samples; also `--cpu-prof-md` ✅[^bun-bench] ✅[^lab] | `(idle)` samples; not listed in `deno run --help` ✅[^deno-cpuprof] ✅[^lab] |
| Pause the culprit from outside | worker + `connectToMainThread()` ✅[^node-inspector] | `--inspect` + `Debugger.pause` answers only after the block ✅[^lab] | `--inspect` + `Debugger.pause` answers in 0 to 1 ms ✅[^lab] |
| `connectToMainThread()` from a worker | works ✅[^lab] | returns; `Debugger.enable` then fails ✅[^lab] | throws "not supported" ✅[^lab] |
| OpenTelemetry loop metric | `nodejs.eventloop.*` ✅[^otel-semconv] | none ✅[^lab] | none; `OTEL_DENO=true` exports `v8js.gc.duration` (buckets 0.01, 0.1, 1, 10 s), memory and HTTP metrics ✅[^deno-otel] ✅[^lab] |
| `performance.nodeTiming` | real values ✅[^perfhooks] | placeholders (`idleTime` 1) ✅[^lab] | `{}` ✅[^lab] |

### 3. Page detectors: what one entry is

| Detector | One entry or value is | Threshold | Resolution or rounding | Misses |
|---|---|---|---|---|
| `longtask` | one task with the microtasks it queued ✅[^longtasks] | 50 ms or more: the algorithm and Chrome 158 test `>=` ✅[^longtasks] ✅[^cr-loaf-monitor] | whole ms in the lab ✅[^lab] | the script: attribution name "unknown", container "window" ✅[^longtasks]; tasks under 50 ms; workers |
| `long-animation-frame` (LoAF) | one frame, or one task after which no frame is needed (`renderStart` 0) ✅[^loaf-spec] ✅[^loaf-chrome] | frame of 50 ms or more ✅[^cr-loaf-monitor] | 0.1 ms ✅[^lab] | scripts under 5 ms (counted, not listed) ✅[^cr-loaf-monitor]; workers in Chrome 158 ✅[^cr-features] |
| `event` (Event Timing) | one trusted input event, from its timestamp to the next paint ✅[^event-timing] | `durationThreshold` at least 16 ms; 104 ms without one ✅[^event-timing] ✅[^cr-perfobs] ✅[^ff-perfmain] | rounded to the nearest 8 ms ✅[^event-timing]; Chrome filters the rounded value ✅[^cr-winperf], Firefox the raw one ✅[^ff-eventtiming] | script-dispatched events ✅[^event-timing] ✅[^ff-eventtiming]; continuous events such as `mousemove` and `wheel` ✅[^event-timing] |
| INP | the page's slowest interaction, ignoring one per 50 interactions ✅[^inp] | — | from Event Timing | as Event Timing |
| rAF gap | the time between two frame callbacks | one frame | p50 16.7 ms headless in Chrome, Edge and Firefox; 17 ms in WebKit ✅[^lab]; 6.9 to 7.0 ms on a 144 Hz Windows display in Chrome, Edge and Firefox, while WebKit there stayed at 16 ms (not explained) ✅[^lab-win] | work that ends before the next frame is due |
| Timer heartbeat in a page | the gap between two timer callbacks | — | at least 4 ms after five nested timers ✅[^html-timers] | blocks under about 20 ms; it waits behind higher-priority continuations and input ✅[^cr-framesched] ✅[^cr-taskprio] |
| `MessageChannel` heartbeat | the gap between two self-posted messages | — | floor 0 ms, p99 0.1 ms in Chrome and Edge ✅[^lab] | nothing, but it keeps the thread fully busy ✅[^lab] |
| `performance.now()` | one timestamp | — | coarsened to 100 µs, or 5 µs with cross-origin isolation (spec minimum) ✅[^hrtime] | — |

### 4. Page detectors: support (measured)

| API or behaviour | Chrome 158.0.8127.108 | Edge 158.0.4370.45 | Firefox 161.0.1 | WebKit 625.1.21 |
|---|---|---|---|---|
| `longtask` entries ✅[^lab] | yes | yes | no ✅[^ff-perfobs] | no |
| LoAF entries ✅[^lab] | yes | yes | no ✅[^ff-perfobs] | no |
| Event Timing entries from trusted input ✅[^lab] | yes | yes | yes | listed, not exercised |
| A 100 ms handler (`duration` 104) reaches a default (104 ms) observer ✅[^lab] | yes | yes | no | not run |
| `scheduler.yield`, `scheduler.postTask` ✅[^lab] | yes | yes | yes | no |
| `performance.now()` step, without / with cross-origin isolation ✅[^lab] | 0.1 / 0.005 ms | 0.1 / 0.005 ms | 1 / 0.02 ms with default prefs ✅[^ff-prefs] ✅[^ff-rfp] | 1 ms / not run |
| A GC entry type in `supportedEntryTypes` ✅[^lab] | none | none | none | none |
| The rows above, also measured on Windows x64 (headless Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0; WebKit build 2311 in a visible window) ✅[^lab-win] | same | same | same | same |
| Entry types inside a dedicated Worker ✅[^lab] | mark, measure, resource | mark, measure, resource | 8 listed, not exercised | mark, measure, navigation, resource |
| Published support | LoAF since 123 ✅[^loaf-chrome] | LoAF since 123 ✅[^mdn-loaf] | no Long Tasks or LoAF ✅[^mdn-longtask] ✅[^mdn-loaf] | Safari: Event Timing since 26.2 ✅[^mdn-event]; no Long Tasks or LoAF ✅[^mdn-longtask] |

### 5. LoAF fields

| Field | Meaning | Lab value, headless Chrome 158 |
|---|---|---|
| `duration` | from the frame's first task to the end of rendering ✅[^loaf-spec] | 100.1 to 113.5 ms for a 100 ms timer block ✅[^lab] |
| `blockingDuration` | rendering time is added to the longest task; then 50 ms is taken off each task longer than 50 ms, and the rest is summed ✅[^loaf-spec] ✅[^cr-loaf-monitor] | 50 ms for 100 ms; 200 to 200.9 ms for 250 ms; 0 for 5 ms chunks in 50 to 105 ms frames ✅[^lab] |
| `renderStart`, `styleAndLayoutStart` | start of the rendering step and of its style and layout; 0 without rendering ✅[^loaf-spec] | `renderStart` 0 for a 100 ms block with nothing to render ✅[^lab] |
| `firstUIEventTimestamp` | timestamp of the first user-interface (UI) event whose listener ran in the frame ✅[^loaf-spec] | set for every frame that ran an event listener; 0 for the page-load frame ✅[^lab] |
| `scripts[].invoker`, `invokerType` | the entry point, and one of 6 kinds ✅[^loaf-spec] | `TimerHandler:setTimeout`, `FrameRequestCallback`, `BUTTON#b.onclick`, `Scheduler.yield.then` ✅[^lab] |
| `scripts[].sourceURL`, `sourceFunctionName`, `sourceCharPosition` | where the entry point is ✅[^loaf-spec] | the character offset of the blocking arrow function; the name empty for arrow functions ✅[^lab] |
| `scripts[].forcedStyleAndLayoutDuration` | forced style and layout inside the script ✅[^loaf-spec] | 101 to 101.3 ms of a 101.2 to 101.7 ms layout loop ✅[^lab] |

### 6. Heartbeat floor per platform

| Platform | Idle floor of a 1 ms timer chain (p50) | 10 ms chain (p50) | Blocks it resolves | Cause of the floor |
|---|---|---|---|---|
| Node.js 24.22.1, macOS 26.1 | 1.30 to 1.31 ms ✅[^lab] | 12.08 to 12.10 ms ✅[^lab] | 20 ms and more always; a 5 ms block hidden in 3 of 9 trials ✅[^lab] | not investigated |
| Node.js 24.22.1, Linux container | 2.98 to 3.00 ms ✅[^lab] | 13.42 to 13.65 ms ✅[^lab] | 20 ms and more; a 5 ms block hidden in 4 of 9 ✅[^lab] | an idle vCPU waking up: `Atomics.wait(1 ms)` took 2.98 to 2.99 ms too ✅[^lab] |
| Bun 1.4.5, Linux container | 2.987 to 2.997 ms ✅[^lab] | 13.05 to 13.39 ms ✅[^lab] | 20 ms and more, read as block + 0.06 to 4.1 ms ✅[^lab] | the same; 1.053 ms with a spinning worker on the same CPU ✅[^lab] |
| Deno 2.9.8, Linux container | 2.985 to 3.004 ms ✅[^lab] | 13.37 to 13.56 ms ✅[^lab] | 20 ms and more, read as block + 0.13 to 3.5 ms ✅[^lab] | the same; 2.058 ms with a busy CPU; tokio sleeps work at millisecond granularity ✅[^tokio-sleep] |
| Node.js 24.22.1, Windows 11 x64 native | 15.514 to 15.539 ms ✅[^lab-win] | 15.535 to 15.568 ms ✅[^lab-win] | 20 ms and more, read as 20.1 to 35.2 ms; a 5 ms block (15.8 to 20.6 ms) is lost among idle ticks ✅[^lab-win] | the operating system's sleep step: `Atomics.wait(0.1 ms)` took 15.5 ms too ✅[^lab-win] |
| Deno 2.9.8, Windows 11 x64 native | 15.492 to 15.548 ms ✅[^lab-win] | 15.533 to 15.569 ms ✅[^lab-win] | 20 ms and more, read as 20.2 to 35.2 ms; idle gaps reach 16 to 17 ms ✅[^lab-win] | the same step ✅[^lab-win] |
| Bun 1.4.5, Windows 11 x64 native | 1.556 to 1.583 ms ✅[^lab-win] | 10.997 to 11.053 ms ✅[^lab-win] | 5 ms and more, read as 6.7 to 6.8 ms for 5 ms ✅[^lab-win] | not traced; `Atomics.wait(1 ms)` took 1.001 ms ✅[^lab-win] |
| Node.js, Bun and Deno in WSL2 containers (Windows x64) | 1.086 to 1.143 ms; Deno 2.134 to 2.168 ms ✅[^lab-win] | 10.139 to 10.225 ms ✅[^lab-win] | 20 ms and more, read as 20.1 to 22.3 ms ✅[^lab-win] | a cheap idle-vCPU wake-up: `Atomics.wait(1 ms)` 1.08 to 1.11 ms ✅[^lab-win] |
| Chrome and Edge 158 pages | 4.5 to 4.6 ms ✅[^lab]; also on Windows x64: 4.6 ms ✅[^lab-win] | — | 20 ms and more, read as 20.3 to 24.0 ms; run p99 9.9 to 10.2 ms ✅[^lab] | the HTML nested-timer clamp of 4 ms ✅[^html-timers] |
| Firefox 161.0.1 page | 4.06 ms ✅[^lab]; Windows x64 (161.0): 4.52 ms ✅[^lab-win] | — | 20 ms and more, read as 20.02 to 23.98 ms; run p99 9.1 to 14.8 ms ✅[^lab] | the same clamp ✅[^html-timers] |
| WebKit 625.1.21 page, visible window | 8 ms ✅[^lab]; Windows 11 x64 (build 2311, focused window): 16 ms ✅[^lab-win] | — | 20 ms and more, read as 20 to 26 ms (1 ms clock) ✅[^lab]; on Windows 32 to 47 ms ✅[^lab-win] | not checked; on Windows the run loop waits in whole milliseconds and never calls `timeBeginPeriod` ✅[^wk-runloopwin] |

### 7. Calibration: what each meter reported for known blocks (ms)

| Meter (platform) | 5 ms | 20 ms | 100 ms | 250 ms |
|---|---|---|---|---|
| Heartbeat 1 ms (Node.js, container) ✅[^lab] | 5.2–7.3, hidden 4 of 9 | 20.1–20.4 | 100.0–100.1 | 250.0–250.1 |
| Heartbeat 1 ms (Bun) ✅[^lab] | 8.27–8.91 | 20.23–23.92 | 100.06–104.10 | 250.09–253.08 |
| Heartbeat 1 ms (Deno) ✅[^lab] | 8.40–9.04 | 20.20–23.52 | 100.19–100.31 | 250.13–250.37 |
| Heartbeat 1 ms (Node.js, Windows x64 native) ✅[^lab-win] | 15.8–20.6, lost among idle ticks | 20.1–35.2 | 100.1–100.2 | 250.1 |
| Heartbeat 1 ms (Node.js, WSL2 container) ✅[^lab-win] | 6.1–6.5 | 20.1–21.4 | 100.1–101.3 | 250.1–251.3 |
| Heartbeat 1 ms (Deno, Windows x64 native) ✅[^lab-win] | 5.4–6.0, hidden by 16–17 ms idle gaps | 20.2–35.2 | 100.2–100.4 | 250.2–250.3 |
| Histogram `max`, R = 1 (Node.js, container) ✅[^lab] | 5.1–9.3 | 20.0–24.4 | 100.1–103.4 | 250.1–252.4 |
| Histogram `max`, R = 10 (Node.js, container) ✅[^lab] | 14.1–16.3, hidden 10 of 15 | 20.1–33.7 | 100.1–112.1 | 250.1–262.7 |
| Histogram `max`, R = 20 (Node.js, container) ✅[^lab] | 27.3–30.1, hidden 13 of 15 | 29.7–46.6, hidden 3 of 15 | 100.1–123.5 | 250.2–276.3 |
| Histogram, `samplePerIteration` (Node.js, container) ✅[^lab] | 6.0–24.1 | 21.0–30.2 | 100.6–109.9 | 253.6–259.9 |
| Histogram `max`, R = 10 (Bun) ✅[^lab] | 4.82–5.34 | 10.20–17.94 | 90.07–90.11 | 240.08–246.24 |
| Histogram `max`, R = 10 (Deno) ✅[^lab] | 0.02–0.34 | 0.01–0.15 | 0.01–0.03 | 0.01 |
| Histogram `max`, R = 10 (Node.js, Windows x64 native) ✅[^lab-win] | 19.7–24.8 | 35.1–36.2 | 115.2–116.7 | 264.8–266.2 |
| Histogram `max`, R = 1 (Deno, Windows x64 native) ✅[^lab-win] | 5.3 | 20.2–20.4 | 100.2 | 250.2 |
| Timer heartbeat (Chrome headless page) ✅[^lab] | — | 20.5–20.7 | 100.1–100.3 | 250.1–251 |
| Timer heartbeat (Chrome headless page, Windows x64) ✅[^lab-win] | — | 20.1–20.3 | 100.2 | 250.2–251.3 |
| Timer heartbeat (Firefox headless page) ✅[^lab] | — | 20.02–22.64 | 102.54–103.2 | 251.02–253.46 |
| Timer heartbeat (WebKit page) ✅[^lab] | — | 20–21 | 102–103 | 252–253 |
| Timer heartbeat (WebKit page, Windows x64, build 2311) ✅[^lab-win] | — | 46–47 | 123–127 | 265–280 |
| rAF max gap (Chrome headless) ✅[^lab] | — | 24.6–27.5 | 100.2–114.7 | 255.8–258.1 |
| `longtask` `duration` (Chrome headless) ✅[^lab] | — | no entry | 100 | 250 |
| LoAF `blockingDuration` (Chrome headless) ✅[^lab] | — | no entry | 50 | 200–200.9 |
| Event Timing `duration`, click handler (Chrome headless, 1 run) ✅[^lab] | — | 24 | 104 | 248 |
| Event Timing `duration`, click handler (Chrome visible window, 1 run) ✅[^lab] | — | 48, 56 | 120, 128 | 280, 288 |

### 8. Other known blocks and pauses

| Known block | Meter | Reading |
|---|---|---|
| 100 ms inside a 1 s window (Node.js, container) ✅[^lab] | ELU | 0.114 to 0.119 |
| 100 ms inside a 1 s window (Node.js, container) ✅[^lab] | histogram p99 / mean / `max`, R = 10 | 12.5–14.3 / 12.7–12.9 / 100.6–106.7 ms |
| Forced full GC of a ~300 MB heap (Node.js) ✅[^lab] | `gc` entry / heartbeat gap | 58.0, 65.4, 80.4 / 58.2, 65.5, 80.5 ms |
| 200 ms block (Deno) ✅[^lab] | tokio `total_busy_duration` per 0.5 s interval | 201.3 to 203.3 ms |
| 303 to 305 ms block (Node.js) ✅[^lab] | trace `RunTimers` span / histogram `delay` counter | 308.0–310.5 / 314.4–322.5 ms |
| 500 ms in `slowCulprit()` (Node.js, `--cpu-prof`) ✅[^lab] | self / total time of `slowCulprit` | 488.4–501.4 / 500.2–501.4 ms |
| 300 ms in `checksumAll()` (Bun / Deno, `--cpu-prof`) ✅[^lab] | self time from deltas capped at 2 × median / sum of deltas | 300.9–304.4 / 286.2–299.1 ms |
| 1000 ms block (Node.js watchdog, 100 ms threshold) ✅[^lab] | detection after the block began / `Debugger.paused` after detection | 100.4–111.5 / 20.4–20.8 ms; top frame `slowCulprit` |
| 2000 ms block (Node.js `--report-on-signal`, signal at 309 to 317 ms) ✅[^lab] | report written after the signal | 1697 to 1707 ms, empty JavaScript stack |
| 100 ms, rAF callback (Chrome headless) ✅[^lab] | LoAF `blockingDuration` / rAF max gap | 50.1–50.3 / 100.1–100.2 ms |
| 101 to 102 ms forced style and layout (Chrome headless) ✅[^lab] | `longtask` / LoAF `forcedStyleAndLayoutDuration` | 102–103 / 101–101.3 ms |

## Lookup notes
- **The mean and p99 hide a block; `max` does not.**
  - One 100 ms block in a 1 s window gave a p99 of 12.5 to 14.3 ms and a mean of 12.7 to 12.9 ms, against a `max` of 100.6 to 106.7 ms (Node.js, R = 10) ✅[^lab].
  - `@fastify/under-pressure` 9.2.2 compares the mean minus R with its limit ✅[^under-pressure]; a short block barely moves a mean.
  - Alert on `max` per window, or on the count of samples over a line.
- **The histogram's p50 or `min` is not the delay.**
  - In Node.js one sample is interval plus delay: idle p50 at R = 10 was 13.4 to 13.9 ms in the container and 12.0 ms on macOS ✅[^lab].
  - The OpenTelemetry collector exports these raw values, so an idle process reports `delay.min` of about 0.010 s ✅[^otel-js].
- **Blind spot after `enable()` and `reset()`.** The first tick only sets a reference ✅[^histogram-inl].
  - A 100 ms block right after `enable()` read 14.7 to 14.8 ms in interval mode and 100.1 ms in per-iteration mode (Node.js) ✅[^lab].
  - Bun and Deno saw 0 of 15 such blocks ✅[^lab].
  - Any exporter that resets once per window loses a block that ran in the same timer turn as the reset.
- **Bun records only the excess.** A block of B ms appears as a value between B − R and B: 90.07 to 90.11 ms for 100 ms at R = 10. An on-time tick records nothing ✅[^bun-timer] ✅[^bun-hist] ✅[^lab].
- **Deno's histogram misses most blocks.**
  - It caught 1 of 36 calibration blocks of 20 ms or more in the macOS containers ✅[^lab]. Natively on Windows it caught 16 of 36 (12 of 12 at R = 1, 0 of 12 at R = 20), in WSL2 2 of 36 ✅[^lab-win]. It is less blind at R = 1 there, but still not a meter to alert on.
  - For a 50 ms block, how often it was seen depended on where the block ran: 0 of 15 in a `setImmediate` callback and in a worker `message` handler, 8 of 15 in a `setTimeout` callback, 15 of 15 after `await fetch()` ✅[^lab].
  - The reason: one sample is a `yield_now()` round trip, timed after the tick ✅[^tokio-eld] ✅[^tokio-yield].
  - After a block, `interval` fires the missed ticks in a burst ✅[^tokio-interval], so `count` grows while `max` stays in microseconds.
- **ELU 1 is not "blocked", and ELU 0 is not "idle".**
  - In Node.js, `spawnSync('sleep 1')` gave ELU 1 with 2.9 to 6.2 ms of CPU ✅[^lab]. A chain of short `setImmediate` steps gave ELU 1 with a longest gap of 4.0 to 5.3 ms ✅[^lab].
  - In Bun and Deno ELU is 0 under any load ✅[^bun-compat] ✅[^deno-perfhooks] ✅[^lab].
- **`exceeds` is not an alarm.** The Node.js 24.22.1 docs describe "the maximum 1 hour event loop delay threshold" ✅[^perfhooks], but the build's bound is `INT64_MAX` ✅[^histogram-h]. The 1 hour bound was Node.js 14's ✅[^node14]. Both are Rank-1 sources, and the build's source governs. After a 1 s block, `exceeds` was still 0 in 6 of 6 runs ✅[^lab].
- **Per-iteration sampling misses blocks in I/O callbacks.** A 100 ms block in an `fs.readFile` callback read 3.5 to 10.1 ms. An idle 300 ms after opening a TCP (Transmission Control Protocol) listener read 316.7 to 325.1 ms (Node.js) ✅[^lab].
- **Supported entry types are not evidence.** Deno lists `gc` and never emits an entry ✅[^lab]. WebKit lists `event`, but the lab never sent it trusted input.
- **The container floor moves with machine load.** It is the VM's idle-vCPU wake-up, the same in Node.js, Bun, Deno and `Atomics.wait` ✅[^lab]. Do not compare idle and loaded heartbeat values. Treat blocks under about 20 ms as below a container probe's resolution.
  - The 3 ms belongs to the OrbStack VM: the WSL2 VM on Windows idled at 1.08 to 1.14 ms (Deno's timers 2.13 to 2.17 ms) ✅[^lab-win].
- **Native Windows sleeps in 15.5 ms steps (Node.js, Deno).** Any timer of 0 to 10 ms and `Atomics.wait` slept 15.39 to 15.58 ms; the histogram's idle p50 was 15.56 to 15.61 ms in Node.js 22, 24 and 25, R = 20 waited two steps (31.1 ms), and a 1 ms heartbeat there cannot see blocks under about 16 ms ✅[^lab-win]. Bun slept in 1.6 ms steps on the same machine ✅[^lab-win].
- **The rAF step follows the display.** On a 144 Hz Windows laptop, headless frames came every 6.9 to 7.0 ms, not 16.7 ✅[^lab-win].
- **`--cpu-prof-interval` cannot go below the wake-up grain.** In the container, both 100 µs and 1000 µs gave 2.1 to 3.0 ms between Node.js samples, and Bun's sampler ran at 3 ms ✅[^lab].
  - Read Bun's self time from deltas capped at twice the median: its Markdown report said 504.4 to 506.8 ms for a 300 ms block.
  - Read Deno's from the sum of deltas: its report multiplies samples by 1 ms ✅[^lab].
- **`--report-on-signal` is not a hang dump.** It arrived after the block, with an empty JavaScript stack ✅[^lab] ✅[^node-report].
- **Exactly 50 ms is unreliable for `longtask`.** A block the page timed at 50 ms got a `longtask` entry in 5 of 9 Chrome runs over three placements. LoAF still listed all of those frames ✅[^lab]. Calibrate with 100 ms blocks. Not measured: whether the loop ended just under 50 ms on Chrome's own clock.
- **The Long Tasks specification disagrees with itself on "or equal".** Its definition says "exceeds 50ms", while its algorithm and Chrome report 50 ms ✅[^longtasks] ✅[^cr-loaf-monitor]. LoAF lists scripts "greater than 5 milliseconds" ✅[^loaf-spec], while Chromium keeps 5 ms exactly ✅[^cr-loaf-monitor].
- **Headless understates INP.** A visible Chrome window added 20 to 48 ms of presentation to the same click handlers: a 50 ms handler read 72 to 80 ms against 48 ms headless, and the INP estimate was 288 against 256 ✅[^lab].
  - Chrome ends the duration at the display compositor's presentation timestamp ✅[^cr-winperf]. The visible Firefox window added nothing (presentation −2.5 to 5.3 ms) ✅[^lab].
  - Not measured: whether the extra time is the display pipeline.
- **8 ms rounding makes derived phases negative.** "Presentation" (`duration` minus the processing end) was −2.0 to −2.6 ms for 50 and 250 ms handlers in every headless browser and in the visible Firefox window; the visible Chrome window's added presentation kept its phases positive ✅[^lab].
- **Script-dispatched input is invisible to Event Timing.** `el.click()` and `dispatchEvent` produced no entry and did not raise `interactionCount`, while LoAF still listed both handlers (200.5 to 200.7 ms frames) ✅[^lab] ✅[^event-timing].
- **`scheduler.yield()` makes a timer heartbeat over-report.** 250 ms of 5 ms chunks with `scheduler.yield()` between them gave no long task and LoAF `blockingDuration` 0, yet a 251.4 to 252.5 ms timer gap and a 105.2 to 105.6 ms rAF gap in Chrome ✅[^lab].
  - Continuations rank above timers ✅[^sched-api] ✅[^cr-framesched] ✅[^cr-taskprio].
  - Rendering is raised only after 100 ms without a frame ✅[^cr-mtsched].
  - Read that gap as "a timer had to wait", not "a task was long".
- **A `MessageChannel` heartbeat is a load generator.** It sent 3,908,842 messages in one ~11 s Chrome run. In Firefox it cut rendering to a rAF p50 of 66.72 ms (181 frames instead of 585 to 589) ✅[^lab].
- **Default Firefox and WebKit time to the millisecond** without cross-origin isolation ✅[^lab] ✅[^ff-prefs]; WebKit on Windows too ✅[^lab-win].
- **WebKit's 8 ms floor.** The window was visible but not focused. Not measured: whether focus or WebKit's timer policy causes it. On Windows 11 x64 (WebKit build 2311, a visible and focused window) the floor was 16 ms, the step native Node.js and Deno slept in there too ✅[^lab-win]; WebKit's Windows run loop waits in whole milliseconds and never calls `timeBeginPeriod` ✅[^wk-runloopwin]. Not measured: an unfocused window on Windows.
- **No official server threshold exists.** The Node.js guide asks only that callbacks "complete quickly" ✅[^dont-block], and the OpenTelemetry conventions give no number ✅[^otel-semconv]. The 50 ms long-task line is a browser rule (`JB-R7`).

## Takeaways
- Read a delay histogram's `max` per window (Node.js), never its mean or p99 alone. [rule-candidate]
- Calibrate any meter against known 100 ms busy-wait blocks before trusting it, and never use 50 ms blocks to test `longtask`. [rule-candidate]
- Do not alert on `monitorEventLoopDelay` or `eventLoopUtilization` in Bun or Deno: use a heartbeat. [rule-candidate]
- Do not start a measured block in the same turn as `enable()` or `reset()`. [rule-candidate]
- In a page, use LoAF `scripts[]` to name the entry point, Event Timing with trusted input for wait time, and judge INP in a real window.
- Treat a heartbeat gap below about 20 ms as noise in OrbStack containers, in pages and in native Windows Node.js and Deno (idle ticks of 15.5 ms), and below about 5 ms on macOS Node.js; check the floor of your own platform first (Catalog 6).
- Do not leave a `MessageChannel` heartbeat running. [rule-candidate]

## Verification status
- Verified: 308 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [Performance measurement APIs (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/perf_hooks.html) — Node.js project, 2026. Rank 1. Backs: Catalog 1 and 2 units, iteration mode, ELU windows, GC kinds; Lookup notes `exceeds`. [^perfhooks]
- [lib/internal/perf/event_loop_delay.js at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/perf/event_loop_delay.js) — Node.js project, 2026. Rank 1. Backs: Catalog 1 and 2 resolution default and minimum. [^eld-js]
- [src/histogram-inl.h at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/histogram-inl.h) — Node.js project, 2026. Rank 1. Backs: Catalog 1 one sample, first tick; Lookup notes. [^histogram-inl]
- [src/histogram.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/histogram.cc) — Node.js project, 2026. Rank 1. Backs: Catalog 1 per-iteration sample. [^histogram-cc]
- [src/histogram.h at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/histogram.h) — Node.js project, 2026. Rank 1. Backs: Catalog 1 highest value; Lookup notes `exceeds`. [^histogram-h]
- [src/node_perf.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_perf.cc) — Node.js project, 2026. Rank 1. Backs: Catalog 1 lowest value, GC callbacks, trace counters. [^node-perf]
- [src/node_perf.cc at v14.21.3](https://github.com/nodejs/node/blob/v14.21.3/src/node_perf.cc) — Node.js project, 2023. Rank 1. Backs: Lookup notes the old 1 hour bound. [^node14]
- [lib/internal/perf/event_loop_utilization.js at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/perf/event_loop_utilization.js) — Node.js project, 2026. Rank 1. Backs: Catalog 1 ELU formula. [^elu-js]
- [Worker threads (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/worker_threads.html) — Node.js project, 2026. Rank 1. Backs: Catalog 1 worker ELU. [^node-worker]
- [Command-line API (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/cli.html) — Node.js project, 2026. Rank 1. Backs: Catalog 1 `--cpu-prof-interval`, `--report-on-signal`. [^node-cli]
- [Trace events (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/tracing.html) — Node.js project, 2026. Rank 1. Backs: Catalog 1 categories. [^node-tracing]
- [Inspector (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/inspector.html) — Node.js project, 2026. Rank 1. Backs: Catalog 1 and 2 `connectToMainThread`. [^node-inspector]
- [src/inspector/main_thread_interface.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/inspector/main_thread_interface.cc) — Node.js project, 2026. Rank 1. Backs: Catalog 1 requests as V8 interrupts. [^node-mti]
- [lib/internal/process/report.js at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/report.js) — Node.js project, 2026. Rank 1. Backs: Catalog 1 signal listener; Lookup notes. [^node-report]
- [deps/v8/src/libsampler/sampler.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/libsampler/sampler.cc) — Node.js project (copy of V8), 2026. Rank 1. Backs: Catalog 1 `SIGPROF` sampling. [^v8-sampler]
- [Don't Block the Event Loop (or the Worker Pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) — Node.js project, living. Rank 1. Backs: Lookup notes no numeric threshold. [^dont-block]
- [Metrics operations](https://docs.libuv.org/en/v1.x/metrics.html) — libuv project, living. Rank 1. Backs: Catalog 1 idle time in the kernel's event provider. [^uv-metrics]
- [src/unix/core.c at v1.52.1](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/core.c) — libuv project, 2026. Rank 1. Backs: Catalog 1 idle time only for a non-zero poll timeout. [^uv-core]
- [Semantic conventions for Node.js runtime metrics (v1.45.0)](https://github.com/open-telemetry/semantic-conventions/blob/v1.45.0/docs/runtime/nodejs-metrics.md) — OpenTelemetry, 2026. Rank 1. Tier B: the project's own specification. Backs: Catalog 1 and 2 metric names, status; Lookup notes. [^otel-semconv]
- [instrumentation-runtime-node 0.38.0: eventLoopDelayCollector.ts](https://github.com/open-telemetry/opentelemetry-js-contrib/blob/instrumentation-runtime-node-v0.38.0/packages/instrumentation-runtime-node/src/metrics/eventLoopDelayCollector.ts) — OpenTelemetry, 2026. Rank 1. Tier B: the project's own source. Backs: Catalog 1 collector defaults; Lookup notes raw values. [^otel-js]
- [under-pressure 9.2.2: index.js](https://github.com/fastify/under-pressure/blob/v9.2.2/index.js) — Fastify project, 2026. Rank 1. Tier B: the project's own source. Backs: Lookup notes mean minus resolution. [^under-pressure]
- [docs/runtime/nodejs-compat.mdx at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/nodejs-compat.mdx) — Oven, 2026. Rank 1. Backs: Catalog 2 ELU zeros, no `gc` entries; Lookup notes. [^bun-compat]
- [src/js/internal/perf_hooks/monitorEventLoopDelay.ts at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/internal/perf_hooks/monitorEventLoopDelay.ts) — Oven, 2026. Rank 1. Backs: Catalog 2 shared histogram, only `resolution` read. [^bun-meld]
- [src/runtime/timer/mod.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/timer/mod.rs) — Oven, 2026. Rank 1. Backs: Catalog 2 lateness beyond the resolution; Lookup notes. [^bun-timer]
- [src/jsc/bindings/JSNodePerformanceHooksHistogramPrototype.cpp at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/JSNodePerformanceHooksHistogramPrototype.cpp) — Oven, 2026. Rank 1. Backs: Catalog 2 reset on `enable()`; Lookup notes on-time ticks ignored. [^bun-hist]
- [docs/project/benchmarking.mdx at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/project/benchmarking.mdx) — Oven, 2026. Rank 1. Backs: Catalog 1 and 2 `--cpu-prof`, `--cpu-prof-md`, interval. [^bun-bench]
- [src/jsc/bindings/ZigGlobalObject.cpp at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/ZigGlobalObject.cpp) — Oven, 2026. Rank 1. Backs: Catalog 2 `BUN_JSC_*` options. [^bun-jscopts]
- [ext/node/polyfills/perf_hooks.js at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/ext/node/polyfills/perf_hooks.js) — Deno authors, 2026. Rank 1. Backs: Catalog 2 ELU stub, `gc` listed, only `resolution` read; Lookup notes. [^deno-perfhooks]
- [ext/node/ops/perf_hooks.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/ext/node/ops/perf_hooks.rs) — Deno authors, 2026. Rank 1. Backs: Catalog 2 `tokio_eld` histogram. [^deno-eldop]
- [tokio-eld 0.3.0, src/lib.rs](https://docs.rs/crate/tokio-eld/0.3.0/source/src/lib.rs) — crate author (published source), 2024. Rank 1. Backs: Catalog 2 yield round trip; Lookup notes. [^tokio-eld]
- [tokio::task::yield_now (tokio 1.47.1)](https://docs.rs/tokio/1.47.1/tokio/task/fn.yield_now.html) — tokio project, 2025. Rank 1. Backs: Lookup notes back of the pending queue. [^tokio-yield]
- [tokio::time::interval (tokio 1.47.1)](https://docs.rs/tokio/1.47.1/tokio/time/fn.interval.html) — tokio project, 2025. Rank 1. Backs: Lookup notes missed ticks burst. [^tokio-interval]
- [tokio::time::sleep (tokio 1.47.1)](https://docs.rs/tokio/1.47.1/tokio/time/fn.sleep.html) — tokio project, 2025. Rank 1. Backs: Catalog 6 millisecond granularity. [^tokio-sleep]
- [runtime/tokio_util.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs) — Deno authors, 2026. Rank 1. Backs: Catalog 2 `DENO_TOKIO_METRICS`. [^deno-tokio]
- [ext/telemetry/lib.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/ext/telemetry/lib.rs) — Deno authors, 2026. Rank 1. Backs: Catalog 2 `v8js.gc.duration` buckets. [^deno-otel]
- [CPU profiling](https://docs.deno.com/runtime/fundamentals/cpu_profiling/) — Deno project, living (read 2026-12-03). Rank 1. Tier B: the project's own docs. Backs: Catalog 1 and 2 `--cpu-prof` flags and interval. [^deno-cpuprof]
- [Long Tasks API](https://wicg.github.io/longtasks/) — WICG (Web Platform Incubator Community Group), Draft Community Group Report 2026-11-23. Rank 1. Backs: Catalog 3 definition, threshold, attribution; Lookup notes. [^longtasks]
- [Long Animation Frames API](https://w3c.github.io/long-animation-frames/) — W3C Editor's Draft, 2026-10-20. Rank 1. Backs: Catalog 3 and 5 frames, fields, blocking duration, 5 ms scripts; Lookup notes. [^loaf-spec]
- [Event Timing API](https://w3c.github.io/event-timing/) — W3C Editor's Draft, 2026-11-13. Rank 1. Backs: Catalog 3 trusted input, thresholds, 8 ms rounding, excluded events; Lookup notes. [^event-timing]
- [High Resolution Time](https://w3c.github.io/hr-time/#dfn-coarsen-time) — W3C Editor's Draft, 2026-11-06. Rank 1. Backs: Catalog 3 clock coarsening. [^hrtime]
- [HTML Standard: timers](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timer-initialisation-steps) — WHATWG, living. Rank 1. Backs: Catalog 3 and 6 the 4 ms clamp. [^html-timers]
- [Prioritized Task Scheduling](https://wicg.github.io/scheduling-apis/) — WICG Draft Community Group Report, 2025-05-30. Rank 1. Backs: Lookup notes continuation priority. [^sched-api]
- [animation_frame_timing_monitor.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/frame/animation_frame_timing_monitor.cc#40) — The Chromium Authors, 2026. Rank 1. The project's own source. Backs: Catalog 3 and 5 thresholds and blocking computation; Lookup notes. [^cr-loaf-monitor]
- [runtime_enabled_features.json5 at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/runtime_enabled_features.json5#4282) — The Chromium Authors, 2026. Rank 1. Backs: Catalog 3 no LoAF in workers. [^cr-features]
- [performance_observer.h and .cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/timing/performance_observer.h#42) — The Chromium Authors, 2026. Rank 1. Backs: Catalog 3 Chrome's 104 and 16 ms. [^cr-perfobs]
- [window_performance.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/timing/window_performance.cc#1258) — The Chromium Authors, 2026. Rank 1. Backs: Catalog 3 rounding before the threshold; Lookup notes presentation timestamp. [^cr-winperf]
- [main_thread_scheduler_impl.h at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/main_thread/main_thread_scheduler_impl.h#113) — The Chromium Authors, 2026. Rank 1. Backs: Lookup notes 100 ms rendering starvation line. [^cr-mtsched]
- [frame_scheduler_impl.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/main_thread/frame_scheduler_impl.cc#1174) — The Chromium Authors, 2026. Rank 1. Backs: Catalog 3 and Lookup notes continuation, timer and input priorities. [^cr-framesched]
- [task_priority.h at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/common/task_priority.h#14) — The Chromium Authors, 2026. Rank 1. Backs: Catalog 3 and Lookup notes priority values. [^cr-taskprio]
- [Long Animation Frames API (Chrome)](https://developer.chrome.com/docs/web-platform/long-animation-frames) — Chrome for Developers (Google), 2024, updated 2024-10-14. Rank 1. Chrome's own documentation, for Chrome's behaviour. Backs: Catalog 3 frames without rendering; Catalog 4 Chrome 123. [^loaf-chrome]
- [PerformanceObserver.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceObserver.cpp#L135) — Mozilla, 2026. Rank 1. The project's own source. Backs: Catalog 4 no `longtask` or LoAF. [^ff-perfobs]
- [PerformanceEventTiming.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceEventTiming.cpp#L150) — Mozilla, 2026. Rank 1. Backs: Catalog 3 untrusted events dropped, raw-duration filter. [^ff-eventtiming]
- [PerformanceMainThread.h at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceMainThread.h#L139) — Mozilla, 2026. Rank 1. Backs: Catalog 3 Firefox's 104 and 16 ms. [^ff-perfmain]
- [StaticPrefList.yaml at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/modules/libpref/init/StaticPrefList.yaml#L18637) — Mozilla, 2026. Rank 1. Backs: Catalog 4 the 1000 µs default precision and the 20 µs clamp; Lookup notes. [^ff-prefs]
- [nsRFPService.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/toolkit/components/resistfingerprinting/nsRFPService.cpp#L894) — Mozilla, 2026. Rank 1. Backs: Catalog 4 20 µs with cross-origin isolation. [^ff-rfp]
- [`RunLoopWin.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WTF/wtf/win/RunLoopWin.cpp#L76-L105) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: Catalog 6 and Lookup notes, the WebKit floor on Windows: the run loop waits with `MsgWaitForMultipleObjectsEx` (L89) for a timeout in whole milliseconds (L93–105); the file has no `timeBeginPeriod` or `SetTimer` call. [^wk-runloopwin]
- [PerformanceLongTaskTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: Catalog 4 published support. [^mdn-longtask]
- [PerformanceLongAnimationFrameTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: Catalog 4 published support. [^mdn-loaf]
- [PerformanceEventTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: Catalog 4 Safari 26.2. [^mdn-event]
- [Interaction to Next Paint (INP)](https://web.dev/articles/inp) — web.dev (Google), 2022, updated 2025-09-02. Rank 4. Backs: Catalog 3 the INP definition. [^inp]
- Lab: `research/javascript/event-loop-blocking/node/`, `bun-deno/` and `browser/` (scripts, `pass.sh`, outputs in `out/`), Phase 2 pass of 2026-12-03, one timing run at a time under the lab lock.
  - **Node.js:** 24.22.1 (V8 13.6.233.17, libuv 1.52.1) in `node:24.22.1-bookworm-slim`, and 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1; 00:46 to 00:57; one-minute load 1.79 to 2.98.
  - **Bun and Deno:** Bun 1.4.5+a7733435c and Deno 2.9.8 (V8 15.0.245.2-rusty) in an OrbStack VM with 8 vCPUs; 00:57 to 01:10; load 1.85 to 4.31. The Deno `resolution: 0` case comes from one preliminary Phase 1 run (not a timing case).
  - **Browsers:** Chrome 158.0.8127.108 and Edge 158.0.4370.45 (headless and windowed), Firefox 161.0.1 (headless and windowed), WebKit 625.1.21 (Playwright build 2311, windowed); 03:42 to 10:04; load 1.65 to 3.87 for timing runs.

  Apple M2. Backs: every ✅[^lab]. [^lab]
- Lab, Windows: `research/javascript/event-loop-blocking/windows/` (`RESULTS.md`, `pass.ps1`, `pass.log`, ported tools in `tools/`, raw outputs in `node/`, `bun-deno/` and `browser/` as `out.tar.gz`), second lab of 2026-12-03 14:17 to 15:28 on Windows 11 Pro x64 (Intel Core i7-10750H, 12 logical CPUs): Node.js 24.22.1 (22.23.4 and 25.7.0 for API presence), Bun 1.4.5 and Deno 2.9.8 natively and in Docker Desktop's WSL2 VM (linux amd64); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless. One run at a time, 3 runs per timing case (the API-presence and support checks once), each started below 20 % total CPU; all runs exit 0. WebKit part, 18:23 to 18:47: Playwright's WebKit build 2311 (playwright-core 1.61.1) in a visible, focused window, 12 runs for this doc, all exit 0, each started below 20 % total CPU (§9 of `RESULTS.md`). Rank 1. Primary measurement. Backs: every ✅[^lab-win]. [^lab-win]
- `knowledge/js-runtime/event-loop-blocking/measuring-event-loop-blocking-deep-dive.md` — deep dive A, the source this doc was synthesized from: mechanisms, source lines, full calibration tables, Phase 1 values on record.

## Related
- [measuring-event-loop-blocking-deep-dive.md](measuring-event-loop-blocking-deep-dive.md): deep dive A, the full evidence behind these tables.
- [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md): deep dive B, the same meters applied to downloads.
- [measure-event-loop-blocking.md](measure-event-loop-blocking.md): the steps to measure whether an operation blocks.
- [what-runs-on-the-event-loop-thread.md](what-runs-on-the-event-loop-thread.md): which work runs on the JavaScript thread.
- [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md): the download verdict per runtime and browser.
- [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md): thread-pool saturation (`JN-E1`), microtask starvation (`JN-E3`), `*Sync` calls in handlers (`JN-E6`).
- [browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md): long tasks and `scheduler.yield` (`JB-R7`), `isInputPending` (`JB-R8`), INP (`JB-R9`).
- [measuring-performance.md](../../javascript/best-practices/measuring-performance.md): headless Chrome and background tabs (`JE-M13`).
- [blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md): the cross-language concept.
