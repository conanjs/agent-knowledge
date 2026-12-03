---
schema: deep-dive/v1
topic: js-runtime/event-loop-blocking
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1) in node:24.22.1-bookworm-slim, linux arm64; Node.js 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1 arm64", "Bun 1.4.5 (JavaScriptCore) and Deno 2.9.8 (V8 15.0, tokio 1.47.1) in Linux containers", "Chrome 158.0.8127.108 and Edge 158.0.4370.45 (headless and windowed), Firefox 161.0.1 (headless and windowed), WebKit 625.1.21 (Playwright build 2311, windowed)", "Lab: Apple M2, 8 cores; containers in an OrbStack VM with 8 vCPUs, --network none; Phase 2 pass 2026-12-03, one timing run at a time under a load gate, one-minute load 1.65 to 3.23 for the quoted timing runs except where a table says otherwise", "Second lab, 2026-12-03 14:17 to 15:28: Windows 11 Pro x64 on an Intel Core i7-10750H (6 cores, 12 logical CPUs); Node.js 24.22.1 (22.23.4 and 25.7.0 for API presence), Bun 1.4.5 and Deno 2.9.8 natively and in Docker Desktop's WSL2 VM (linux amd64, 12 vCPUs); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless; one timing run at a time, each started below 20 % total CPU", "WebKit part of the second lab, 2026-12-03 18:23 to 18:47, on the same Windows 11 x64 PC: Playwright's WebKit build 2311 (playwright-core 1.61.1, which lists it as WebKit 26.5) in a visible, focused window, 3 runs per case, each started below 20 % total CPU", "Sources: Node.js v24.22.1, libuv v1.52.1, bun-v1.4.5, Deno v2.9.8, Chromium 158.0.8127.108 and Firefox FIREFOX_161_0_RELEASE source, WebKit's RunLoopWin.cpp at WebKit-7625.1.29; W3C, WHATWG and WICG specifications read 2026-12-02 and 2026-12-03, Microsoft's timeBeginPeriod reference read 2026-12-03"]
last-updated: 2026-12-03
last-verified: 2026-12-03
synthesized-into:
  - { path: js-runtime/event-loop-blocking/event-loop-lag-metrics.md, on: 2026-12-03 }
  - { path: js-runtime/event-loop-blocking/measure-event-loop-blocking.md, on: 2026-12-03 }
  - { path: js-runtime/event-loop-blocking/what-runs-on-the-event-loop-thread.md, on: 2026-12-03 }
tags: [javascript, event-loop, event-loop-delay, event-loop-utilization, monitorEventLoopDelay, perf_hooks, libuv, nodejs, bun, deno, tokio, long-tasks, long-animation-frames, event-timing, inp, heartbeat, cpu-profile, watchdog, garbage-collection, opentelemetry]
ranked-sources: true
---

# Measuring event-loop blocking in Node.js, Bun, Deno and browsers

## Summary
**TL;DR:** Every runtime here runs a program's JavaScript on one thread, so a block is any stretch that keeps that thread from its next callback; four questions find it: was one task long, was a frame late and who held it, how long did a person wait, how late did my own callback run. Only a self-re-arming timer (a heartbeat) works everywhere: it resolved blocks of about 20 ms and more against a floor of 1.3 ms on macOS Node.js, about 3 ms in every Linux container of the lab (all in one OrbStack virtual machine, where an idle virtual processor takes that long to wake; no native Linux host was measured) and 4 to 8 ms in pages ✅[^n-lab] ✅[^bd-lab] ✅[^br-lab]. A second run on a Windows 11 x64 laptop moved those floors: natively, Node.js and Deno sleep in steps of about 15.5 ms (so their 1 ms heartbeat cannot tell a block under about 16 ms from an idle tick), Bun in steps of about 1.6 ms, and the Linux containers of Windows Subsystem for Linux 2 (WSL2) gave about 1.1 ms (Deno's timers 2.1 ms) ✅[^lab-win]; WebKit pages on that laptop idled at 15 to 16 ms, against 8 ms on macOS ✅[^lab-win]. Node.js adds `monitorEventLoopDelay` (read `max` per window, not the 99th percentile, p99; blind before its first tick) and event-loop utilization; Bun's histogram under-reports by up to its resolution, Deno's caught 1 of 36 blocks in the macOS containers (16 of 36 natively on Windows: 12 of 12 at a 1 ms resolution, 0 of 12 at 20 ms), and both return utilization 0 ✅[^bd-lab] ✅[^lab-win]; Chrome and Edge add Long Tasks and Long Animation Frames (LoAF: which script held the frame), and Event Timing needs trusted input and a real window ✅[^br-lab]. To name the culprit: `--cpu-prof` in the three server runtimes, a watchdog worker that pauses the Node.js main thread through the inspector, `--inspect` + `Debugger.pause` in Deno, LoAF script attribution or a trace in Chrome; `--report-on-signal` waits for the block to end and shows no JavaScript stack ✅[^n-lab] ✅[^bd-lab].

**Use this when:** you need to tell whether code blocks the event loop and for how long; you choose or read an event-loop metric (`monitorEventLoopDelay`, `eventLoopUtilization`, the OpenTelemetry `nodejs.eventloop.*` metrics, `longtask`, `long-animation-frame`, `event` entries); you port such a metric to Bun or Deno; you must find which function held the thread; a heartbeat in a container or a page reports a floor you cannot explain.

**Depth:** definitions with analogies; what one value of each meter is, from the source at the released tags (Node.js and libuv, Bun, Deno and tokio, Chromium, Firefox, the W3C/WHATWG/WICG specifications); calibration of every meter against known blocks of 5 to 250 ms in Node.js, Bun, Deno, Chrome, Edge, Firefox and WebKit; the heartbeat floors and why they differ; cost of measuring; garbage-collection pauses; five ways to find the culprit and two that fail; trusted input and the window-versus-headless gap for Event Timing; a support matrix of the Node.js measurement application programming interfaces (APIs) in Node.js 22, 24, 25, Bun and Deno; runnable snippets. A second lab on Windows 11 x64 (2026-12-03, Intel Core i7-10750H, 389 runs under a CPU gate: 126 timing cases run 3 times, 11 API-presence and support checks once) repeated the floors, the calibration of the server meters natively and in WSL2 containers, and the headless browser cases (§4, "A second machine: Windows 11 x64"); WebKit followed the same evening (18:23 to 18:47, Playwright build 2311, its browser-area cases in a visible window, 3 runs each); visible Chrome, Edge and Firefox windows and the culprit-finding cases were not run there. Not covered: what downloading does to the main thread ([downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md)); how to fix a block (linked best-practice docs).

## 1. Mental model

### Four questions, four detectors

Every runtime in this doc runs a program's JavaScript on one thread: libuv's loop thread in Node.js ✅[^n-dontblock], the `bun` thread in Bun, the `deno` thread that also runs tokio in Deno ✅[^bd-deno-tokio], and the renderer's main thread in a page ✅[^br-html-loop]. A **block** is any stretch during which that thread cannot start its next callback. Four questions find one, and each has its own detector:

| Question | Detector | Server runtimes (Node.js, Bun, Deno) | Browsers |
|---|---|---|---|
| Was one task long? | a per-task duration | event-loop utilization (ELU) per window, the delay histogram's `max` (Node.js) | `longtask` entries (Chrome, Edge) |
| Was a frame late, and who held it? | a per-frame record with script attribution | no frames; a CPU (central processing unit) profile or a watchdog names the function | Long Animation Frames, LoAF (Chrome, Edge) |
| How long did a person wait? | input-to-response time | the latency of a cheap request served during the block | Event Timing, INP (Interaction to Next Paint) (Chrome, Edge, Firefox) |
| How late did my own callback run? | a heartbeat: a timer that re-arms itself and records the gap | every runtime | every browser; plus `requestAnimationFrame` gaps |

### Terms

Each term once, with an analogy and an artifact from the lab.

- **Event-loop delay (lag):** how late the thread gets back to something that was due. Analogy: one waiter serves every table; delay is how late he comes back to table 7. Artifact: Node.js's 10 ms histogram timer, due 10 ms after its last tick, ran 100.1 to 112.1 ms later after a 100 ms block ✅[^n-lab].
- **Resolution (R):** the interval of a delay meter's own timer. A block shorter than R can fall between two ticks and vanish: at R = 10 ms a 5 ms block was hidden in 10 of 15 Node.js trials in the container ✅[^n-lab].
- **Event-loop utilization (ELU):** the share of wall time the loop was not idle inside the kernel's wait for input. Analogy: the share of a shift the waiter was not standing at the bar. Artifact: one 100 ms block in a 1 s window gave ELU 0.114 to 0.119 ✅[^n-lab].
- **Heartbeat probe:** a timer that re-arms itself every 1 ms (or 10 ms) and records the time between two of its callbacks, the **gap**; the shared probe of the lab is `lib/probe.mjs`. Analogy: a metronome that should tick every millisecond; a late tick is the block. Artifact: `{"blockedForMs":100,…}` for a 100 ms block, in Bun, Deno and Node.js alike ✅[^bd-lab]. Its **floor** is its gap when nothing runs (§3).
- **Block versus busy:** a block is one uninterrupted stretch (one callback, one synchronous call, one garbage-collection pause); busy time is many short callbacks back to back. Both drive ELU to 1; only a block makes anyone wait long (§1 table below).
- **Garbage-collection (GC) pause:** the time the engine stops JavaScript to reclaim memory. Analogy: the cleaning crew closes the dining room. Artifact: a forced full collection of a ~300 MB Node.js heap made a 58.2 to 80.5 ms heartbeat gap ✅[^n-lab].
- **Virtual machine (VM), virtual CPU (vCPU):** the Linux containers of this lab ran inside one OrbStack VM with 8 vCPUs on an Apple M2. Waking an idle vCPU takes about 3 ms there, which sets the container floor (§3). On the Windows run the containers ran in **WSL2** (Windows Subsystem for Linux 2), Docker Desktop's Linux VM under Windows: a Linux guest room inside a Windows house. Artifact: kernel `6.18.58.1-microsoft-standard-WSL2`, 12 vCPUs, where the same idle floor was about 1.1 ms ✅[^lab-win].
- **Self time and total time:** a CPU profile photographs the call stack about every millisecond; a function's self time counts the photos where it is on top, its total time those where it is anywhere on the stack. Artifact: `slowCulprit` 488.4 to 501.4 ms self and 500.2 to 501.4 ms total in a 503 to 505 ms block (default 1000 µs interval), while the `performance.now` calls inside it got 47.2 to 65.7 ms of their own ✅[^n-lab].
- **Long task:** a task, with the microtasks it queued, of 50 ms or more in a page; a `longtask` entry names the frame, not the script ✅[^br-longtasks]. Analogy: a till receipt that says "this customer took 100 ms" but not what he bought.
- **Long Animation Frame (LoAF):** a frame, or a task after which no frame is needed, of 50 ms or more, with its blocking part and every script of 5 ms or more ✅[^br-loaf-spec]. Analogy: a delayed-train report naming the passenger who held the doors. Artifact: `TimerHandler:setTimeout`, file `calib-core.mjs`, character 4526 ✅[^br-lab].
- **Event Timing and INP:** Event Timing measures from an input event to the next paint, in 8 ms steps; INP is the page's slowest interaction, ignoring one per 50 ✅[^br-event-timing] ✅[^br-inp]. Analogy: a stopwatch from the press of a button to the next picture on screen.
- **Trusted input:** an event the browser itself created from a device or an automation input path (`isTrusted` true). Event Timing ignores events a script dispatches ✅[^br-event-timing].

### One thread runs your JavaScript, helpers do the rest

Node.js, Bun and Deno keep the same shape: one thread runs every JavaScript callback, and helper threads do work JavaScript never sees. Thread names read from `/proc/self/task/*/comm` at start-up (3 of 3 runs each) ✅[^bd-lab].

```
bun : ["Bun Pool 0","Bun Pool 1","JITWorker","bun","mi-scavenger"]
deno: ["V8 DefaultWorke" ×4, "deno", "tokio-runtime-w" ×3]
```

A page's main thread carries more: it also runs every event handler and `requestAnimationFrame` (rAF) callback, and the browser's own style, layout and paint. The HTML event loop runs one task, then every microtask that task queued, still inside the same task, and, at each rendering opportunity (about every 16.7 ms at 60 Hz), "update the rendering": rAF callbacks, style, layout, paint ✅[^br-html-loop]. The waiter must also repaint the room 60 times a second: in headless Chrome a 100 ms block in a timer callback made the longest gap between two frame callbacks 100.2 to 114.7 ms instead of 16.7 ms (3 runs, one-minute load 1.69 to 3.23) ✅[^br-lab].

### A block versus a busy loop

The same second of work, two shapes (Node.js 24.22.1 in the container, 3 runs, one-minute load 1.97 to 2.66) ✅[^n-lab].

| Work (1 s in total) | ELU | Longest heartbeat gap | Delay histogram `max` (R = 10 ms) |
|---|---|---|---|
| A `setImmediate` chain of 0.5 ms steps (one step per loop turn) | 1 | 4.03 to 5.27 ms | 11.9 to 12.2 ms |
| The same 2000 × 0.5 ms steps queued at once (all run in one check phase) | 1 | 1004.8 to 1007.2 ms | 11.7 to 12.0 ms (the block came before the histogram's first sample, §3) |

### "async" does not mean "off the thread"

Only the part of an API that the runtime hands to another thread leaves the loop; the `async` keyword moves nothing. Node.js, container, 3 runs, one-minute load 1.93 to 2.38, longest heartbeat gap while each operation ran ✅[^n-lab].

| Operation | Time | Longest gap | ELU over the operation |
|---|---|---|---|
| `zlib.gzipSync` of 32 MiB | 60.6 to 65.4 ms | 60.9 to 66.0 ms | 1 |
| `zlib.gzip` (callback) of the same buffer | 61.1 to 68.2 ms | 4.7 to 5.4 ms | 0.038 to 0.053 |
| `crypto.pbkdf2Sync`, 300,000 SHA-512 iterations | 83.3 to 86.0 ms | 84.2 to 86.1 ms | 1 |
| `crypto.pbkdf2` (callback), same work | 78.6 to 83.0 ms | 3.8 to 5.0 ms | 0.007 to 0.020 |
| `await fs.promises.readFile` (32.6 MB of JSON, JavaScript Object Notation), then `JSON.parse` | read 16.5 to 34.7 ms, parse 188.5 to 200.8 ms | 189.0 to 201.0 ms | 0.96 to 0.98 |
| An `async function` that loops 150 ms before its first `await` | 150.2 ms | 150.3 to 150.4 ms | 1 |

Which Node.js APIs use the thread pool and why `*Sync` calls do not belong in request handlers is `JN-E1` and `JN-E6` in [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md); moving CPU work to a worker is `JN-W1` in [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md); the same idea across languages is [blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md). In a page, the advice on long tasks (yield, keep tasks under 50 ms) is `JB-R7` and judging an interaction by input-to-paint time is `JB-R9`, both in [browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md).

## 2. Concept architecture

### Which meter sees what

One row per meter, one column per runtime or browser; the cells say what the meter did against known blocks in this lab (§4) and what it misses.

| Meter | Node.js | Bun 1.4.5 | Deno 2.9.8 | Chrome / Edge 158 | Firefox 161 | WebKit (windowed) |
|---|---|---|---|---|---|---|
| Timer heartbeat | works; floor 1.3 ms (macOS), 3 ms (OrbStack container), 15.5 ms (Windows native), 1.1 ms (WSL2 container) | works; floor 3 ms (OrbStack), 1.6 ms (Windows native), 1.1 ms (WSL2) | works; floor 3 ms (OrbStack), 15.5 ms (Windows native), 2.1 ms (WSL2) | works; floor 4.5 ms (4.6 ms on Windows) | works; floor 4.06 ms (4.52 ms on Windows) | works; floor 8 ms (16 ms on Windows) |
| Delay histogram (`monitorEventLoopDelay`) | interval + delay per sample; blind before the first tick and for blocks under R | records lateness beyond R only; low by up to R | samples a yield round trip; caught 1 of 36 blocks (OrbStack), 16 of 36 (Windows native), 2 of 36 (WSL2) | — | — | — |
| ELU (`eventLoopUtilization`) | works, also per worker | always 0 | always 0 (tokio busy time instead, undocumented) | — | — | — |
| GC pauses | `gc` performance entries | `BUN_JSC_logGC=1` log | `--v8-flags=--trace-gc` log; `gc` entries listed, never emitted | not visible to the page | not visible to the page | not visible to the page |
| `longtask` / LoAF | — | — | — | yes / yes | no / no | no / no |
| Event Timing (trusted input) | — | — | — | yes | yes | listed |
| rAF gaps | — | — | — | p50 16.7 ms (7.0 ms on a 144 Hz Windows display) | p50 16.7 ms (6.94 ms at 144 Hz) | p50 17 ms (16 ms at 144 Hz on Windows: about 60 Hz, not explained) |
| Watchdog worker (shared-memory pulse) | detects; can pause the main thread and read its stack | detects only | detects only | a worker heartbeat measures the worker, not tested as a watchdog | same | same |
| CPU profile names the function | `--cpu-prof` | `--cpu-prof` | `--cpu-prof` | DevTools `Profiler` or a trace | not tested | not tested |

Sources: Node.js ✅[^n-lab], Bun and Deno ✅[^bd-lab], browsers ✅[^br-lab], the Windows and WSL2 values ✅[^lab-win]; the Firefox gap in `longtask` and LoAF also follows from its source, whose list of valid entry types has neither ✅[^br-ff-perfobs]. No browser listed a GC entry type in `PerformanceObserver.supportedEntryTypes` (Chrome and Edge list 15 types, Firefox and WebKit 8, none for GC) ✅[^br-lab]; WebKit on Windows listed the same 8 ✅[^lab-win].

### Node.js: the meters and what one value of each means

| Meter | One value is | Unit | Sees a block that… | Misses |
|---|---|---|---|---|
| Heartbeat probe | the time between two of its own callbacks | ms | is longer than the platform floor (§3) | nothing at start: it counts from its own start time |
| `perf_hooks.monitorEventLoopDelay({ resolution })` (interval mode, the default) | the time between two ticks of a repeating libuv timer: interval + delay ✅[^n-histogram-inl] | ns ✅[^n-perfhooks] | is clearly longer than R | a block before the first tick after `enable()` or `reset()`; blocks shorter than R |
| `monitorEventLoopDelay({ samplePerIteration: true })` (24.19.0 and later ✅[^n-perfhooks]) | per loop turn: (prepare − previous check) + poll overrun ✅[^n-histogram-cc] | ns | runs in a timer or immediate callback | blocks inside input/output (I/O) callbacks when no timer is due soon; counts idle waits after watcher changes as delay |
| `performance.eventLoopUtilization()` | active / (active + idle) since a start point ✅[^n-elu-js] | ratio and ms | always (it is a time share) | how long any one block was |
| `worker.performance.eventLoopUtilization()` | the same, for a worker, read from its parent ✅[^n-worker-docs] | ratio | worker blocks | — |
| `PerformanceObserver({ entryTypes: ['gc'] })` | one GC pause on the thread ✅[^n-perf-cc] | ms | GC pauses | everything else |

### Bun 1.4.5 and Deno 2.9.8: threads in one process

The CPU (central processing unit) column is time spent on each thread during one lab step, read from `/proc/self/task/<tid>/schedstat`, in 3 Phase 2 runs (one-minute load 2.07 to 2.83) ✅[^bd-lab]. These tables are also the thread maps of [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md).

| Bun thread | Job | Source | CPU in the lab |
|---|---|---|---|
| `bun` | runs JavaScript, the timer heap and the uSockets event loop (epoll on Linux): `Bun.serve`, `node:net`, the `node:http` client and server | ✅[^bd-bun-evloop] ✅[^bd-bun-httpclient] | 16 MiB `fs.promises.readFile`: 1.9 to 2.8 ms; 256 MiB `fetch`: 30.1 to 33.8 ms |
| `HTTP Client` | runs `fetch()`: its own event loop, socket reads, TLS (Transport Layer Security) decryption, HTTP (Hypertext Transfer Protocol) parsing; started on the first `fetch()` | ✅[^bd-bun-httpthread] ✅[^bd-bun-fetchtasklet] | 256 MiB `fetch`: 33.2 to 36.6 ms |
| `Bun Pool N` | work pool for async file operations, up to one thread per CPU | ✅[^bd-bun-threadpool] ✅[^bd-bun-workpool] | 16 MiB read: 8.1 to 11.2 ms |
| `HeapHelper` (7 seen) | JavaScriptCore GC marking, concurrent and parallel | ✅[^bd-riptide] | 400 MB of short-lived objects: 642 to 813 ms (main thread 303 to 312 ms) |
| `JITWorker` (3 seen) | JavaScriptCore background compilation by the just-in-time (JIT) compilers | ✅[^bd-lab] | 0.7 to 10.3 ms per step |
| `mi-scavenger` | allocator housekeeping | ✅[^bd-lab] | at most 1.9 ms |

| Deno thread | Job | Source | CPU in the lab |
|---|---|---|---|
| `deno` | runs V8 **and** the tokio current-thread runtime: timers, socket reads, HTTP parsing and rustls TLS decryption for `fetch` and `Deno.serve` | ✅[^bd-deno-tokio] ✅[^bd-deno-fetch] ✅[^bd-deno-reactor] | 256 MiB `fetch`: 50.4 to 70.1 ms; no other thread read the socket |
| `tokio-runtime-w` | tokio's blocking pool, for async file operations; at most 32 threads on Linux | ✅[^bd-deno-tokio] | 16 MiB read: 2.9 to 8.7 ms (main thread 1.3 to 1.8 ms) |
| `V8 DefaultWorke` ×4 | V8 platform workers: background GC and compilation; the pool is capped at 4 | ✅[^bd-deno-setup] | 400 MB of short-lived objects: 215 to 238 ms (main thread 289 to 322 ms) |
| `worker-1`, … | one thread per `Worker` | ✅[^bd-lab] | — |

Two facts shape everything that follows for these runtimes. Bun's `HTTP Client` thread appends `fetch()` bytes to the request's buffer under a lock and posts one task to the JavaScript thread's concurrent queue ✅[^bd-bun-fetchtasklet] ✅[^bd-bun-evloop]; the JavaScript thread still turns them into chunks, which cost it 30.1 to 33.8 ms per 256 MiB ✅[^bd-lab]. Bun's `node:http` client does not use that thread: it is "built on top of node:net / node:tls sockets", which run on the JavaScript thread's loop ✅[^bd-bun-httpclient] (that path was not measured). Deno's tokio set-up says it in one comment: "this is a current_thread runtime, so JS/V8 always runs on the thread that calls `block_on`, not on a pool thread." ✅[^bd-deno-tokio]. A current-thread runtime is one cook who also answers the phone: a slow callback delays the socket reads too. More: [runtime-architecture.md](../../deno/internals/runtime-architecture.md), [event-loop-and-scheduling.md](../../bun/internals/event-loop-and-scheduling.md).

### Browsers: where each detector sits in the event loop

```
 task (timer, event handler, message) ──► microtask checkpoint      longtask: one task + its microtasks ≥ 50 ms
 task ──► microtasks                                                 LoAF: every task since the last frame + the
 ...                                                                       rendering step ≥ 50 ms; scripts ≥ 5 ms listed
 update the rendering: rAF callbacks ─► style ─► layout ─► paint     (a rAF callback counts as rendering time)
        │                                                     │
        └── rAF-gap meter: time between two frame callbacks   └──► presented on screen:
                                                                    Event Timing ends here (Chrome: the display
                                                                    compositor's presentation timestamp)
 heartbeat: a timer task re-armed every 1 ms (clamped to 4 ms): how late a normal-priority task gets to run
```

Sources: the loop ✅[^br-html-loop]; the long-task line in Chrome 158 ✅[^br-cr-loaf-monitor]; LoAF ✅[^br-loaf-spec]; Event Timing's end in Chrome ✅[^br-cr-winperf]; the 4 ms clamp ✅[^br-html-timers].

Published support agrees with the lab's matrix (§5): LoAF since Chrome 123 ✅[^br-loaf-chrome]; neither LoAF nor Long Tasks in Firefox or Safari; Event Timing in Chrome 76, Firefox 89 and Safari 26.2; `scheduler.yield` in Chrome and Edge 129 and Firefox 142, not Safari ✅[^br-mdn-longtask] ✅[^br-mdn-loaf] ✅[^br-mdn-event] ✅[^br-mdn-yield].

### The culprit-finding tools and which thread does the work

| Tool | Where it runs | Works while the thread is blocked? | Names the function? |
|---|---|---|---|
| `--cpu-prof` (Node.js, Bun, Deno) | a sampler that interrupts the JavaScript thread (V8: a `SIGPROF` signal ✅[^n-sampler]) | yes | yes, with self and total time |
| Node.js watchdog worker + `inspector.Session#connectToMainThread()` | a worker; its requests reach the main thread as V8 interrupts ✅[^n-mti] | yes | yes (`Debugger.pause` call frames, or a `Profiler` run) |
| Deno `--inspect` + `Debugger.pause` from another process | Deno's inspector | yes (reply in 0 to 1 ms) ✅[^bd-lab] | yes |
| Bun `--inspect` + `Debugger.pause` | Bun's inspector (WebKit Inspector Protocol) | no: answers after the block ✅[^bd-lab] | no: pauses in the next callback |
| Node.js `--report-on-signal` | a JavaScript signal listener on the event loop ✅[^n-report-js] | no: written after the block ends | no |
| Node.js `--trace-event-categories` | Node.js and V8 trace points | yes (recorded, read after exit) | no: names the loop phase (`RunTimers`) |
| LoAF `scripts[]` (Chrome, Edge) | the renderer's frame monitor ✅[^br-cr-loaf-monitor] | reported after the frame | names the entry point (listener, timer), not the function it calls |
| DevTools trace or `Profiler` over the DevTools protocol (Chrome) | the browser's tracing and V8's profiler | yes | yes |

## 3. How it works

### Node.js: ELU comes from libuv's idle time

- Node.js turns on libuv's idle-time metric for the main loop (`uv_loop_configure(uv_default_loop(), UV_METRICS_IDLE_TIME);`, `src/node.cc` line 1606) ✅[^n-node-cc] and for every worker loop (`src/node_worker.cc` line 177) ✅[^n-node-worker-cc].
- libuv's `uv_metrics_idle_time` returns "the amount of time the event loop has been idle in the kernel's event provider (e.g. `epoll_wait`)", and the call is thread safe ✅[^n-uv-metrics].
- libuv stamps the entry time only for a poll with a non-zero timeout ("Only need to set the provider_entry_time if timeout != 0.", `src/unix/core.c` line 1062) ✅[^n-uv-core] and adds `exit_time - entry_time` after it (`src/uv-common.c` line 1013) ✅[^n-uv-common].
- `eventLoopUtilization()` returns idle = that sum and active = time since the loop started − idle (`const active = now[0] * 1e3 + now[1] / 1e6 - loopStart - loopIdleTime;`) ✅[^n-elu-js]. Passing an earlier result gives the values for the window since then ✅[^n-perfhooks].
- Consequences, each measured (container, 3 runs, one-minute load 1.97 to 2.66) ✅[^n-lab].
  - `spawnSync('sleep', ['1'])` gives ELU 1 with only 2.9 to 6.2 ms of CPU time: the thread waits in a system call, not in the poll; the Node.js docs use the same example ✅[^n-perfhooks].
  - A loop with immediates pending polls with timeout 0, because "If there are any idle handles active, the timeout is 0." ✅[^n-uv-design]; a zero-timeout poll adds no idle time, so the saturated chain of §1 reads ELU 1.
  - A worker spinning 500 ms of every 1000 ms read 0.499 to 0.500 from its parent, while the parent's own ELU stayed 0.001.
  - At the top level of the main module (before the first loop turn) all three values are 0 on Node.js 22.23.4, 24.22.1 and 25.7.0, as the docs say for bootstrap ✅[^n-perfhooks].

### Node.js: one delay-histogram sample (interval mode)

1. `monitorEventLoopDelay()` takes `resolution` (default 10, validated as an integer ≥ 1: `validateInteger(resolution, 'options.resolution', 1);`) ✅[^n-eld-js]; R = 0 and R = 0.5 throw `ERR_OUT_OF_RANGE` on all three Node.js builds ✅[^n-lab].
2. `enable()` starts a repeating libuv timer of R ms and unreferences it, so it never keeps the process alive (`uv_timer_start(&timer_, TimerCB, interval_, interval_);` then `uv_unref(...)`, `src/histogram.cc` lines 2429 to 2430) ✅[^n-histogram-cc].
3. Each tick calls `RecordDelta()`: if there was a previous tick, it records `time - prev_` in nanoseconds, then stores the current time as `prev_` (`src/histogram-inl.h` lines 176 to 192) ✅[^n-histogram-inl]. One sample is therefore the interval plus the delay, and the first tick after `enable()` or `reset()` records nothing.
4. libuv re-arms a repeating timer from the current loop time before calling it (`uv_timer_again(handle);` then `handle->timer_cb(handle);`) ✅[^n-uv-timer]; a block of B ms gives one long sample, then normal samples again, with no burst of catch-up ticks.
5. The histogram is created with `Histogram::Options { 1000 }` (lowest discernible value 1000 ns) ✅[^n-perf-cc] and the default highest value `std::numeric_limits<int64_t>::max()` ✅[^n-histogram-h]; `exceeds` counts values above the highest value, so it stays 0 (a 1 s block left it at 0 in 6 of 6 runs) ✅[^n-lab].
6. The same callback emits trace counters (`delay`, `min`, `max`, `mean`, `stddev`) in the `node.perf.event_loop` trace category ✅[^n-perf-cc].

### Node.js: per-iteration sampling and its two blind spots

With `samplePerIteration: true`, a prepare hook stamps the time and reads `uv_backend_timeout()`; a check hook records (prepare − previous check) plus any part of the poll phase that ran past that timeout ✅[^n-histogram-cc]. The docs warn that the two modes "produce significantly different results and should not be compared directly" ✅[^n-perfhooks]. Measured in the container, 3 runs, one-minute load 1.96 to 2.54 ✅[^n-lab].

- **A block in an I/O callback is missed** when the poll did not overrun its timeout. I/O callbacks run inside the poll phase, so their time only counts as overrun. With no timer due (libuv then polls with an infinite timeout ✅[^n-uv-design]) or with a 1 s timer pending, a 100 ms block in an `fs.readFile` callback read 3.5 to 10.1 ms in 3 of 3 runs; with a 5 ms interval running it read 96.2 to 96.3 ms.
- **An idle wait can count as delay.** The public `uv_backend_timeout()` returns 0 while file-descriptor changes are queued (`/* Need to call uv_run to update the backend fd state. */ return 0;`) ✅[^n-uv-core], although the loop itself then polls with the real timeout. An idle 300 ms after starting a TCP (Transmission Control Protocol) listener read 316.7 to 325.1 ms in 3 of 3 runs, against 10.1 ms for the same idle wait without a new listener; the first idle 500 ms of a fresh process read 504.4 to 510.9 ms.

### Bun: one delay-histogram sample

1. `monitorEventLoopDelay()` returns one module-level histogram; every later call returns the same object (3 of 3 runs) ✅[^bd-bun-meld] ✅[^bd-lab]. It is an HDR (High Dynamic Range) histogram from 1 ns to 1 hour with 3 significant digits ✅[^bd-bun-hist]; a tally sheet whose rows get wider for bigger values.
2. `enable()` resets the data and puts one native timer, `EventLoopDelayMonitor`, into the loop's timer heap ✅[^bd-bun-hist] ✅[^bd-bun-timer].
3. Each time it fires it computes `actual = now − last fire`; if `actual > resolution` it records `actual − resolution` in nanoseconds (`actual_ns.saturating_sub(expected_ns)`) ✅[^bd-bun-timer]. An on-time tick records nothing, because the recorder ignores `delay_ns <= 0` ✅[^bd-bun-hist]; the first fire after `enable()` records nothing either (`if self.last_fire_ns > 0`) ✅[^bd-bun-timer].
4. Consequences (3 runs each, §4) ✅[^bd-lab]; a block of B ms appears as a value between B − R and B (100 ms gave 90.07 to 90.11 at R = 10); `min` (0.04 to 2.3 ms) and p50 (2.0 to 9.5 ms) are the VM's timer lateness, not the interval; a block that starts before the first tick after `enable()` was seen in 0 of 15 windows.

### Deno: one delay-histogram sample, and why it misses blocks

1. `monitorEventLoopDelay({ resolution })` wraps `tokio_eld::EldHistogram::new(resolution)` ✅[^bd-deno-eldop] ✅[^bd-deno-perfhooks]; version 0.3.0 is pinned in Deno's lockfile ✅[^bd-deno-cargo].
2. `enable()` spawns a tokio task that loops: `interval.tick().await; let clock = tokio::time::Instant::now(); tokio::task::yield_now().await;` then records `clock.elapsed()` ✅[^bd-tokio-eld].
3. `yield_now()` puts the task at "the back of the pending queue"; only "other pending tasks" run before it is polled again ✅[^bd-tokio-yield]. One sample is the time those already-pending tasks took, usually a few microseconds.
4. A JavaScript block counts only when the task that runs JavaScript was already pending at that moment. A block that starts between two ticks only delays the next tick, and the clock starts after the tick, so that lateness is never recorded ✅[^bd-tokio-eld]. Analogy: you measure how long you wait after rejoining the back of a queue, not how late you arrived.
5. After a block, tokio's `interval` fires the missed ticks back to back: "The default MissedTickBehavior is Burst" ✅[^bd-tokio-interval]. Each burst tick records microseconds, so `count` grows with the block: 41 → 66 samples for blocks of 5 → 250 ms at R = 10 ✅[^bd-lab].
6. `resolution: 0` reaches `tokio::time::interval(0)`, which panics with `` `period` must be non-zero `` from `tokio-eld-0.3.0/src/lib.rs:107:9` and exits 1 (preliminary: Phase 1, one run, not a timing case) ✅[^bd-prelim].

### Deno: tokio busy time as a utilization figure

Deno's command-line tool runs inside a tokio runtime that prints tokio's `RuntimeMetrics` when `DENO_TOKIO_METRICS` is set, every `DENO_TOKIO_METRICS_INTERVAL` ms (default 1000) ✅[^bd-deno-tokio]. The current-thread runtime has one worker, the JavaScript thread, so `total_busy_duration` divided by `elapsed` is that thread's busy share, the same idea as ELU; the release build of 2.9.8 prints it (3 of 3 runs) ✅[^bd-lab]. Deno's environment-variable page did not mention it on 2026-12-03, so whether it is a supported interface was not established: treat it as a debugging switch.

### Garbage-collection pauses: what each runtime exposes

- **Node.js** installs V8 GC prologue and epilogue callbacks; the prologue stamps the start (`performance_last_gc_start_mark = PERFORMANCE_NOW();`) and the epilogue builds the `gc` entry, only when someone observes `gc` entries ✅[^n-perf-cc]. The duration is the JavaScript thread's pause: a forced full collection (`global.gc()` with `--expose-gc`, ~300 MB heap) gave entries of 58.0, 65.4 and 80.4 ms and heartbeat gaps of 58.2, 65.5 and 80.5 ms (3 runs, one-minute load 2.50 to 2.63) ✅[^n-lab]. Entries carry `detail.kind` (major, minor, incremental, weak callbacks) and `detail.flags` ✅[^n-perfhooks]; 24.22.1 also has `NODE_PERFORMANCE_GC_MINOR_MARK_SWEEP`, which 22.23.4 and 25.7.0 lack ✅[^n-lab].
- **Bun:** JavaScriptCore's collector, Riptide, "reduces worst-case pause times by allowing the app to run concurrently to the collector" ✅[^bd-riptide]; most marking ran on `HeapHelper` threads, 642 to 813 ms there against 303 to 312 ms on the main thread ✅[^bd-lab]. `BUN_JSC_logGC=1` prints one line per collection (JavaScriptCore options come from `BUN_JSC_*` variables ✅[^bd-bun-jscopts]).
- **Deno:** V8's background work runs on the 4 platform workers ✅[^bd-deno-setup], 215 to 238 ms there against 289 to 322 ms on `deno` ✅[^bd-lab]; `--v8-flags=--trace-gc` prints one line per collection. Deno lists `gc` in `supportedEntryTypes` but never emits an entry ✅[^bd-lab] ✅[^bd-deno-perfhooks].
- In every runtime the main thread still stops for each pause; a forced, synchronous full collection is one block of the size the engine's log reports (§4).

### Reaching a busy main thread, and why a signal report cannot

- **Node.js inspector from a worker.** A session that a worker connects to the main thread posts each request with `agent_->env()->RequestInterrupt(...)` ✅[^n-mti], which calls V8's `isolate()->RequestInterrupt(...)` ✅[^n-env-cc]. V8 runs interrupts at its checks inside running JavaScript, so `Debugger.enable` and `Debugger.pause` reach a thread stuck in a loop; `pause` "Stops on the next JavaScript statement." ✅[^n-pdl]. A native call (for example a long `zlib.gzipSync`) has no such checks, so a pause request should wait for it to return; that case was not run.
- **Node.js `--report-on-signal`** installs `process.on(sig, signalHandler)`, and the handler calls `nr.writeReport(sig, 'Signal', null, '')` ✅[^n-report-js]. A JavaScript listener runs only when the loop is free, so the report waits for the block to end (§4).
- **Deno and Bun from an attached debugger** (measured, §4): Deno's inspector interrupts running JavaScript and returns the blocking stack within 0 to 2 ms; Bun's answers only after the JavaScript thread returns to its loop ✅[^bd-lab].

### CPU profilers: what the samples cover

- V8's sampler sends `SIGPROF` to the JavaScript thread (`pthread_kill(platform_data()->vm_tself(), SIGPROF);`) ✅[^n-sampler], so it samples a thread in a tight loop. Between samples the sampling thread waits with a timed condition variable (`running_cond_.WaitFor(&running_mutex_, nextSampleTime - now)`) ✅[^n-cpu-profiler], so its spacing can be no finer than the platform's timer wake-up (next subsection).
- `--cpu-prof` writes a `.cpuprofile` in the Chrome DevTools format in all three runtimes ✅[^n-cli] ✅[^bd-bun-bench] ✅[^bd-deno-cpuprof]; a call tree (`nodes`), the node of each sample (`samples`) and the time since the previous sample (`timeDeltas`). Self time can be computed as samples × interval or as the sum of the deltas; the two differ when the profiler skips idle time ✅[^bd-lab].
  - **Node.js and Deno (V8)** record `(idle)` samples while the thread waits, so the sum of deltas is right: Deno 286 to 299 ms for a 300 ms block in 3 of 3 runs.
  - **Bun (JavaScriptCore)** records no idle samples, so the gap before or after an idle stretch is charged to a neighbouring JavaScript sample; capping each delta at twice the median removes it (300.9 to 304.4 ms for 300 ms).

### Heartbeat floors, and where the 3 ms in containers comes from

The floor is the gap a heartbeat reports when nothing runs. One table for every environment of the macOS lab (p50 of the idle gap; 3 runs each unless noted); the Windows run's floors, native and in WSL2, are in §4 ("A second machine: Windows 11 x64"):

| Environment | `setTimeout(fn, 1)` chain | `Atomics.wait(1 ms)` | `setTimeout(fn, 10)` chain | With CPUs kept busy | Sources |
|---|---|---|---|---|---|
| Node.js 24.22.1, macOS | 1.30 to 1.31 ms | 1.52 ms | 12.08 to 12.10 ms | not run | ✅[^n-lab] |
| Node.js 24.22.1, Linux container | 2.98 to 3.00 ms (Node.js runs of the Bun and Deno lab: 2.991 to 2.996) | 2.98 to 2.99 ms | 13.42 to 13.65 ms | 1.07 ms with 8 spinning workers; 3.0 with 1 (preliminary) | ✅[^n-lab] ✅[^bd-lab] ✅[^n-prelim] |
| Bun 1.4.5, Linux container | 2.987 to 2.997 ms | 2.984 to 2.999 ms | 13.05 to 13.39 ms | 1.053 ms (one CPU, spinner on it) | ✅[^bd-lab] |
| Deno 2.9.8, Linux container | 2.985 to 3.004 ms | 2.976 to 2.997 ms | 13.37 to 13.56 ms | 2.058 ms (`Atomics.wait`: 1.053) | ✅[^bd-lab] |
| Chrome and Edge 158 pages (headless; Chrome focused window) | 4.5 to 4.6 ms (nested-timer clamp) | — | — | — | ✅[^br-lab] |
| Firefox 161.0.1 page | 4.06 ms (headless 3 of 3; visible window 1 run) | — | — | — | ✅[^br-lab] |
| WebKit page (visible window) | 8 ms | — | — | — | ✅[^br-lab] |

One-minute load: Node.js 2.07 to 2.98, Bun and Deno 2.26 to 2.82, browsers 1.69 to 3.87.

- **Containers: an idle vCPU waking up, not the runtimes.** `Atomics.wait` is a kernel wait on shared memory with no event loop involved, and it shows the same ~3 ms as every runtime's timers. With the container pinned to one CPU and a worker spinning on that CPU, `Atomics.wait(1 ms)` took 1.053 ms in Bun and Deno, and Bun's `setTimeout(fn, 1)` too; a spinner on another CPU did not help ✅[^bd-lab]. Deno's `setTimeout(fn, 1)` stayed at 2.058 ms even then; tokio's sleep "operates at millisecond granularity" ✅[^bd-tokio-sleep] and Deno's timers are tokio sleeps ✅[^bd-deno-reactor]; where Deno's extra millisecond comes from was not traced. Consequence: in this VM the floor depends on load, so idle and loaded heartbeat values cannot be compared, and a single gap under about 20 ms cannot be told from timer noise ✅[^bd-lab]. A native Linux host was not available.
- **The 3 ms is OrbStack's, not every VM's.** In the WSL2 VM of the Windows run the same images idled at 1.08 to 1.14 ms (`Atomics.wait` included), and a spinner on the one allowed CPU lowered that only to 1.06 ms, so waking an idle vCPU costs little there; Deno's `setTimeout(fn, 1)` kept its extra millisecond (2.13 to 2.17 ms) ✅[^lab-win].
- **Native Windows: the operating system's sleep step.** Node.js and Deno slept about 15.5 ms whatever they asked for, 1 ms, 10 ms or an `Atomics.wait` of 0.1 ms; since `Atomics.wait` involves no event loop, the step comes from how the operating system wakes a sleeping thread on that machine, not from libuv or tokio. Bun's process slept in steps of about 1.6 ms (`Atomics.wait(1 ms)`: 1.001 ms) ✅[^lab-win]. Not checked: Windows' documented timer interval, and why Bun's sleeps are finer. WebKit pages on the same PC idled at 15 to 16 ms (8 ms on macOS) ✅[^lab-win]. WebKit's Windows run loop waits for its next timer with `::MsgWaitForMultipleObjectsEx(0, nullptr, timeout, QS_ALLINPUT, MWMO_INPUTAVAILABLE);`, where `msTillNextTimer()` gives the wait in whole milliseconds, and the file never calls `timeBeginPeriod` or `SetTimer` ✅[^br-wk-runloopwin]; for a process that has not called `timeBeginPeriod`, "Windows does not guarantee a higher resolution than the default system resolution." ✅[^br-ms-timebeginperiod] (the page does not state that default's value). How WebCore's page timers reach this run loop, and Playwright's patches to it, were not read, so that the system tick alone sets WebKit's 16 ms is not confirmed.
- **The floor comes from sleeping, not from the loop.** `setTimeout(fn, 0)` behaves like 1 ms (2.980 to 3.001 ms in Bun, Deno and Node.js; 1.053 and 2.058 to 2.059 ms with the busy CPU), while `setImmediate` turns over in 0.001 to 0.009 ms and a `MessageChannel` round trip in 0.001 to 0.011 ms; `setTimeout(fn, 10)` fell to 10.053 (Bun) and 10.06 ms (Deno) with the busy CPU; with one CPU but no spinner, Bun stayed at 2.984 to 2.997 ms ✅[^bd-lab].
- **Longer sleeps overshoot too**, by 1.2 to 3.7 ms for 5 and 10 ms sleeps in the containers; on macOS `Atomics.wait` of 5 and 10 ms lasted 7.52 and 13.93 to 14.54 ms ✅[^n-lab]. The cause on macOS was not investigated.
- **Pages: the HTML clamp.** After five nested timers, "If nestingLevel is greater than 5, and timeout is less than 4, then set timeout to 4." ✅[^br-html-timers]. A page heartbeat therefore cannot tick every 1 ms; over a whole calibration run its p99 gap was 9.9 to 10.2 ms in Chrome and Edge and 9.1 to 14.8 ms in Firefox, so it too separates blocks of about 20 ms and more: 20 ms blocks in a timer, rAF or microtask placement read 20.0 to 24.0 ms in Chrome, Edge and Firefox and 20 to 26 ms in WebKit ✅[^br-lab] (32 to 47 ms in WebKit on Windows, with its 16 ms floor ✅[^lab-win]). A `MessageChannel` heartbeat has no clamp (floor 0 ms, p99 0.1 ms in Chrome and Edge) but is a busy loop, not a sleeping probe (§6). A rAF loop ticks once per frame: p50 16.7 ms in headless Chrome, Edge and Firefox, 17 ms in WebKit (1 ms clock); a block shows as the block plus up to one frame ✅[^br-lab]. The frame follows the display: on the Windows laptop, whose screen runs at 144 Hz, headless frames came every 6.9 to 7.0 ms ✅[^lab-win]. WebKit did not follow it: its frames came every 16 ms there, in the visible window and headless, which this lab did not explain ✅[^lab-win].

### Browsers: long tasks, the 50 ms line and frame-only attribution

- The Long Tasks specification defines a long task as an occurrence "whose duration exceeds 50ms", but its reporting algorithm aborts only when the duration "is less than the long tasks threshold of 50 ms", so 50 ms itself is reported ✅[^br-longtasks].
- In Chrome 158, long tasks come from the LoAF monitor behind the stable flag `LongTaskFromLongAnimationFrame` ✅[^br-cr-features]; the test is `task_duration >= kLongTaskDuration`, with `kLongTaskDuration = base::Milliseconds(50)` ✅[^br-cr-loaf-monitor].
- The algorithm sets the attribution name to "unknown" ✅[^br-longtasks], so an entry says which frame was busy, never which script; measured in Chrome (3 of 3 runs): `{"dur":100,"name":"self","attr":"unknown/window"}` ✅[^br-lab].

### Browsers: LoAF duration, blocking duration and script attribution

- A long animation frame is a frame, or a task after which no rendering is needed, "whose duration exceeds 50ms" ✅[^br-loaf-spec]; the algorithm and Chrome 158 use 50 ms or more (`if (current_frame_timing_info_->Duration() >= kLongAnimationFrameDuration)`) ✅[^br-cr-loaf-monitor].
- **`blockingDuration`:** the rendering time is added to the longest task; then 50 ms is subtracted from every task longer than 50 ms, and the remainders are summed ✅[^br-loaf-spec] ✅[^br-cr-loaf-monitor]. One 100 ms task gives about 50; a frame of many 5 ms tasks gives 0, however long the frame was.
- **`scripts[]`:** each script entry point of 5 ms or more is listed ✅[^br-cr-loaf-monitor] (the specification says "greater than 5 milliseconds" ✅[^br-loaf-spec]), with `invoker` (for example `TimerHandler:setTimeout`, `FrameRequestCallback`, `BUTTON#b.onclick`, `Scheduler.yield.then`), `invokerType` (classic-script, module-script, event-listener, user-callback, resolve-promise, reject-promise), `sourceURL`, `sourceFunctionName`, `sourceCharPosition`, and `forcedStyleAndLayoutDuration` ✅[^br-loaf-spec].
- A long task after which no frame is needed still produces a LoAF, with `renderStart` 0 ✅[^br-loaf-spec]; Chrome's documentation says these are included "to allow measuring of potentially blocking work" ✅[^br-loaf-chrome].

Measured in headless Chrome (3 runs, one-minute load 1.69 to 3.23) ✅[^br-lab].

| Block (busy loop) | LoAF `duration` | `blockingDuration` | Script attribution |
|---|---|---|---|
| 100 ms in a timer callback | 100.1 to 113.5 ms | 50 ms | `TimerHandler:setTimeout`, `calib-core.mjs`, character 4526 |
| 250 ms in a timer callback | 254.6 to 255.7 ms | 200 to 200.9 ms | same |
| 100 ms in a rAF callback | 113.4 to 116.2 ms | 50.1 to 50.3 ms | `FrameRequestCallback`, character 4678; counted as rendering time (`renderStart` 16.1 ms into the frame, rendering 100.1 ms) |
| 100 ms as ten promise reactions started by one timer | 104.6 to 109.3 ms | 50 to 50.1 ms | `TimerHandler:setTimeout`: the microtasks belong to the timer's task |
| about 101 ms of forced style and layout (write a width, read `offsetHeight`, 19 to 22 times) | 105 to 114.5 ms | 54.8 to 55.5 ms | `forcedStyleAndLayoutDuration` 101 to 101.3 ms of a 101.2 to 101.7 ms block |

`sourceCharPosition` pointed at the first character of the anonymous arrow function that blocked, and `sourceFunctionName` was empty for arrow functions. With no rAF loop and no heartbeat running, the 100 ms timer block gave `"dur":100.2,"blocking":50.2,…"renderStart":0` in Chrome and Edge (1 run each, load 2.19 to 2.83) ✅[^br-lab].

### Browsers: Event Timing and INP, trusted input, thresholds and 8 ms steps

- **Trusted input only:** "If event’s isTrusted attribute value is set to false, return false." ✅[^br-event-timing]; Firefox has the same check (`if (!aEvent->IsTrusted())`) ✅[^br-ff-eventtiming].
- **Thresholds:** an observer's `durationThreshold` is clamped to at least 16 ms, and without one the threshold is 104 ms ✅[^br-event-timing]; Chrome `kDefaultDurationThreshold = 104` and `std::max(16.0, …)` ✅[^br-cr-perfobs]; Firefox `kDefaultEventTimingDurationThreshold = 104` and `kDefaultEventTimingMinDuration = 16.0` ✅[^br-ff-perfmain].
- **8 ms steps:** the duration runs from the event's timestamp to the next paint after the event, "rounded to the nearest 8ms" ✅[^br-event-timing].
- **Rounded or raw comparison:** Chrome rounds first (`// Round to 8ms.`), then compares with 104 ✅[^br-cr-winperf]; Firefox compares the raw value (`return RawDuration().valueOr(0) >= aDuration;`) ✅[^br-ff-eventtiming]. So a 100 ms handler, whose rounded duration is 104 ms, reached Chrome's default observer but not Firefox's (§4).
- **End point in Chrome:** the display compositor's presentation feedback (`timing->presentation_time = presentation_details.presentation_feedback.timestamp;`) ✅[^br-cr-winperf]; that is why a visible window adds more than headless does (§4).
- **INP:** the slowest interaction of the page, except that "we ignore one highest interaction for every 50 interactions" ✅[^br-inp]. The 200 ms "good" line is in `JB-R9`.

### Browsers: clock resolution and cross-origin isolation

- High Resolution Time: "Let time resolution be 100 microseconds, or a higher implementation-defined value. If crossOriginIsolatedCapability is true, set time resolution to be 5 microseconds, or a higher implementation-defined value." ✅[^br-hrtime]
- Chrome and Edge follow it exactly: steps of 0.1 ms, and 0.005 ms with cross-origin isolation (the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers) ✅[^br-lab].
- Firefox with default prefs uses a 1 ms step without isolation and 0.02 ms with it ✅[^br-lab]; isolated pages get the unconditional 20 µs clamp (`aRTPCallerType == RTPCallerType::CrossOriginIsolated` → `UnconditionalAKAHighRes`) ✅[^br-ff-rfp], and the default precision pref `privacy.resistFingerprinting.reduceTimerPrecision.microseconds` is 1000 ✅[^br-ff-prefs]. The lab's own Firefox runs turn `privacy.reduceTimerPrecision` off, which gives a fixed 20 µs ✅[^br-ff-prefs].
- WebKit gave 1 ms steps without isolation (with isolation: not run) ✅[^br-lab], on Windows too ✅[^lab-win]. In default Firefox and in WebKit a page measures a block only to the nearest millisecond.

### Chrome: why `scheduler.yield()` chunks still look blocked to a timer heartbeat

`scheduler.yield()` ends the current task and continues in a new one; the continuation keeps the priority of the task that yielded ("user-visible" by default), and "Continuations have a higher effective priority than tasks with the same TaskPriority." ✅[^br-sched-api]. In Chrome 158 a user-visible continuation runs at `kNormalPriorityContinuation` while an ordinary task queue, timers included, falls through to `kNormalPriority` ✅[^br-cr-framesched]; the numbers are 6 and 7, and a lower number runs first ✅[^br-cr-taskprio]. Rendering is raised only after `kDefaultRenderingStarvationThreshold = base::Milliseconds(100)` without a frame ✅[^br-cr-mtsched]. Input is not held back that way: Chrome's input queue runs at `kHighestPriority` (value 1) ✅[^br-cr-framesched] ✅[^br-cr-taskprio]. Result (§4): no long task, but a 251.4 to 252.5 ms timer-heartbeat gap for 250 ms of 5 ms chunks ✅[^br-lab]. This is the page counterpart of yielding with `setImmediate` in Node.js (`JN-E3` in [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md)).

### Workers are a second loop on a second thread

A dedicated Worker (in a page) or a `worker_threads` Worker (in Node.js) runs its own event loop on its own thread, so its busy loop shows in its own heartbeat and its own ELU, not on the main thread (§4) ✅[^br-lab] ✅[^n-lab]. In Chrome 158 a worker cannot observe LoAF: the `LongAnimationFrameWorker` flag has status "test" ✅[^br-cr-features], and a worker listed only mark, measure and resource ✅[^br-lab]. To see blocking inside a worker, run a heartbeat inside it, or read `worker.performance.eventLoopUtilization()` from the Node.js parent.

## 4. Worked examples

### Calibrating every meter against known blocks

A known block is a busy loop of known length (`busyWait(ms)` of `lib/probe.mjs`). "Hidden" counts trials whose result was at or below the idle maximum of the same run, so the block could not be told from noise.

**Node.js 24.22.1**, container (linux arm64) and macOS 26.1 (arm64); 3 runs × 5 trials per histogram cell, 3 runs × 3 trials per heartbeat cell; the block starts at a random point within one interval; values are the per-trial maximum in ms; one-minute load 1.93 to 2.66 ✅[^n-lab].

| Meter | Idle p50 (container / macOS) | B = 5 ms | B = 20 ms | B = 100 ms | B = 250 ms |
|---|---|---|---|---|---|
| Histogram R = 1 ms | 3.0 / 1.29 | 5.1–9.3 / 5.1–7.2 (1 of 15 hidden on each) | 20.0–24.4 / 20.0–21.4 | 100.1–103.4 / 100.1–101.4 | 250.1–252.4 / 250.1–251.4 |
| Histogram R = 10 ms | 13.4–13.9 / 12.0 | 14.1–16.3 / 12.1–14.8 (hidden 10 / 11 of 15) | 20.1–33.7 / 20.1–31.6 | 100.1–112.1 / 101.5–110.2 | 250.1–262.7 / 252.7–261.5 |
| Histogram R = 20 ms | 26.7–27.6 / 22.1 | 27.3–30.1 / 22.1–25.3 (hidden 13 / 7 of 15) | 29.7–46.6 / 22.1–39.9 (hidden 3 / 3 of 15) | 100.1–123.5 / 100.1–119.3 | 250.2–276.3 / 250.3–269.7 |
| Histogram, `samplePerIteration` (container only) | — | 6.0–24.1 | 21.0–30.2 | 100.6–109.9 | 253.6–259.9 |
| Heartbeat 1 ms | 3.0 / 1.30–1.31 | 5.2–7.3 / 5.2–6.8 (hidden 4 / 3 of 9) | 20.1–20.4 / 20.1–21.5 | 100.0–100.1 / 100.0–101.3 | 250.0–250.1 / 250.0–251.4 |
| Heartbeat 10 ms | 13.4–14.3 / 12.1 | 13.3–15.9 / 12.1–12.7 (hidden 7 / 7 of 9) | 21.4–33.5 / 20.1–30.3 | 103.9–113.5 / 100.0–109.8 | 254.7–262.0 / 251.3–258.9 |

The result is B plus between 0 and R plus the platform floor: `max − R` under-reports a block by up to R, `max` over-reports it by up to R, and a block is resolved only when it is clearly longer than R. The same rule held on Windows with a floor of 15.5 ms natively and 1.1 ms in WSL2 (next subsections) ✅[^lab-win].

**Bun 1.4.5 and Deno 2.9.8 heartbeat** (`calib.mjs mode=hb`): one known block in a 200 ms idle window; "other" is the largest remaining gap, the noise the block must stand out from; 3 runs; one-minute load 1.85 to 4.31 (the load gate was missed in 1 of 12 runs, at 3.13 to 3.15) ✅[^bd-lab].

| Block | Bun, 1 ms | Bun, 10 ms | Deno, 1 ms | Deno, 10 ms |
|---|---|---|---|---|
| 5 ms | 8.27–8.91 (other 4.17–17.16) | 11.85–12.94 (14.96–15.20) | 8.40–9.04 (5.65–6.62) | 11.25–12.86 (15.19–16.65) |
| 20 ms | 20.23–23.92 (5.09–7.00) | 22.43–31.04 (15.12–16.80) | 20.20–23.52 (6.13–6.37) | 20.27–25.60 (15.17–15.35) |
| 50 ms | 50.09–53.01 | 50.18–59.77 | 50.15–50.35 | 50.35–61.67 |
| 100 ms | 100.06–104.10 | 107.58–113.04 | 100.19–100.31 | 104.40–108.80 |
| 250 ms | 250.09–253.08 | 250.06–259.57 | 250.13–250.37 | 250.26–257.72 |

At 1 ms every block of 20 ms or more came out as block + 0.06 to 4.1 ms in both runtimes in these OrbStack containers (Windows: §4, "A second machine"); a 5 ms block was the largest gap of its window in 5 of 6 runs (once, in Bun, a 17.16 ms noise gap was larger).

**One 100 ms block through three delay histograms** (`api-matrix.mjs`, R = 10 ms, 100 ms idle, the block, 100 ms idle; 3 runs, load 1.85 to 2.68) ✅[^bd-lab].

| Runtime | `max` (ms) | `min` (ms) | samples |
|---|---|---|---|
| Node.js 24.22.1 | 100.27 to 112.72 | 10.13 to 10.36 | 14 |
| Bun 1.4.5 | 80.09 to 91.68 | 0.67 to 2.85 | 6 to 8 |
| Deno 2.9.8 | 0.093 to 0.153 | 0 | 30 to 31 |

**Bun and Deno full histogram calibration** (`calib.mjs mode=eld`): `max` in ms for the window holding each block, 3 runs, load 2.17 to 3.04 ✅[^bd-lab].

| Block | Bun R1 | Bun R10 | Bun R20 | Deno R1 | Deno R10 | Deno R20 |
|---|---|---|---|---|---|---|
| 5 | 4.15–4.34 | 4.82–5.34 | 9.02–10.24 | 0.02, 0.47, 7.54 | 0.02–0.34 | 0.49–1.27 |
| 20 | 19.18–19.19 | 10.20–17.94 | 10.10–14.44 | 0.02–0.03 | 0.01–0.15 | 0.01–0.05 |
| 50 | 49.06–49.08 | 45.18–47.30 | 30.05–36.76 | 0.01–0.03 | 0.01–0.62 | 0.01–0.03 |
| 100 | 99.05–99.10 | 90.07–90.11 | 80.12–84.97 | 0.02, **100.26**, 0.03 | 0.01–0.03 | 0.01 |
| 250 | 249.06–249.09 | 240.08–246.24 | 235.61–247.96 | 0.02–0.40 | 0.01 | 0.01–0.05 |

Bun's `max` tracks the block minus up to one resolution; Deno saw 1 of 36 blocks of 20 ms or more (on Windows: 16 of 36 natively, 2 of 36 in WSL2, §4 "A second machine"). Where the block runs decides what Deno sees (`eld-sources.mjs`, a 50 ms block, R = 10, 5 fresh windows × 3 runs, "seen" when `max` ≥ 40 ms, load 2.20 to 2.81) ✅[^bd-lab].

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

**Browsers**: the same busy loop placed four ways; ranges over 3 runs; headless Chrome load 1.69 to 3.23, headless Edge 2.18 to 2.77, Chrome with the test tab in front in a focused window 2.02 to 2.89, WebKit in a visible window 1.97 to 2.50, headless Firefox 161.0.1 2.59 to 3.87 ✅[^br-lab]. The last WebKit value in each cell is WebKit on Windows 11 x64 (Playwright build 2311, visible and focused window, 3 runs, each started at 6.0 to 8.6 % total CPU) ✅[^lab-win].

| Block | `longtask` (Chrome / Edge / Chrome window) | LoAF `blockingDuration` (Chrome) | rAF max gap (Chrome / WebKit / WebKit on Windows) | Timer heartbeat max gap (Chrome / Firefox / WebKit / WebKit on Windows) |
|---|---|---|---|---|
| 20 ms, timer callback | none / none / none | no entry | 24.6–27.5 / 35–37 / 47–60 | 20.5–20.7 / 20.02–22.64 / 20–21 / 46–47 |
| 50 ms, timer callback | 1 of 3 / 1 of 3 / 1 of 3 runs | 0–0.1 (an entry in 3 of 3) | 57.7–62.8 / 51–54 / 76–93 | 50.1–50.7 / 52.92–54.12 / 50–54 / 76–81 |
| 100 ms, timer callback | 3 of 3, 100 ms, in all three | 50 | 100.2–114.7 / 101–104 / 123–138 | 100.1–100.3 / 102.54–103.2 / 102–103 / 123–127 |
| 250 ms, timer callback | 3 of 3, 250 ms | 200–200.9 | 255.8–258.1 / 251–254 / 265–280 | 250.1–251 / 251.02–253.46 / 252–253 / 265–280 |
| 50 ms, rAF callback | 2 of 3 / 3 of 3 / 3 of 3 | 0–0.2 | 50.1–50.2 / 50 / 61–63 | 50.3–52.8 / 51.26–53.86 / 55–56 / 60–79 |
| 100 ms, rAF callback | 3 of 3 | 50.1–50.3 | 100.1–100.2 / 100 / 110–111 | 100.3–104.2 / 102.1–104.04 / 100 / 125–127 |
| 50 ms, microtask chain | 2 of 3 / 2 of 3 / 1 of 3 | 0–0.1 | 57–60.6 / 55–56 / 75–79 | 50.1–50.3 / 50.16–53.44 / 50–52 / 75–79 |
| 100 ms, microtask chain | 3 of 3 | 50–50.1 | 109.2–113.6 / 105–106 / 125–142 | 100.1–100.4 / 101.48–103.92 / 102–104 / 124–127 |
| 101–102 ms forced layout | 3 of 3 (Chrome 102–103 ms) | 54.8–55.5 | 103.3–116.9 / 107–112 / 140–156 | 105.6–106.4 / 103.28–114.44 / 106–108 / 126–156 |

Every detector a browser has reported blocks of 100 ms and more within a few milliseconds. Blocks of 20 ms are invisible to `longtask` and LoAF by design and show only in the rAF gap and the heartbeat. A block of exactly 50 ms got a `longtask` entry in 5 of 9 Chrome runs over the three placements (6 of 9 in Chrome and 6 of 9 in Edge on Windows ✅[^lab-win]): Chrome tests `>= 50 ms` on its own clock while the page's loop stops when its 0.1 ms-step clock passes 50 (whether the loop then ends a little under 50 ms on Chrome's clock was not checked; no run read both clocks); LoAF still reported those frames, because a frame adds the wait for rendering. WebKit's numbers are whole milliseconds (1 ms clock). On Windows WebKit showed every block of 20 ms and more too, but its heartbeat read the timer, rAF and microtask blocks 1 to 31 ms longer than they were (macOS 0 to 6 ms longer) and its rAF gap 1 to 43 ms longer (macOS 0 to 17): both step in ticks of about 15.6 ms there (§3); its forced-layout block itself took 124 to 133 ms ✅[^lab-win]. Chrome's default headless mode (no backgrounding flags, 1 run, load 2.19 to 2.60) gave the same picture: 601 frames, rAF p50 16.7 ms, a 100 ms timer block → `longtask` 100, LoAF blocking 50.2 ✅[^br-lab].

### A minimal heartbeat (runnable in Node.js, Bun and Deno)

A trimmed form of `lib/probe.mjs` that ran unchanged in Bun 1.4.5, Deno 2.9.8 and Node.js 24.22.1 (`bun-deno/snippets/heartbeat.mjs`), printing `{"blockedForMs":100,…}` and `{"blockedForMs":105,…}` ✅[^bd-lab].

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

In a page the same code ticks at the 4 ms clamp at best (§3). The lab's full probe also records the open gap at `stop()` (`openGapMs`), so a block that ends just before the probe stops is not lost.

### Node.js: one window, three readings (runnable)

`node/snippets/meters.mjs` reports ELU, the histogram's `max` and p99 once per second, then calls `reset()`; a demo load blocks 100 ms every 1.5 s:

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

Output on macOS (Node.js 24.22.1; a functional check, not a timing run; in the container the third window read ELU 9.5 % and `max` 30.4 ms, the same pattern):

```
{"eluPct":0.6,"maxMs":12.4,"p99Ms":12.1,"samples":86}
{"eluPct":11.2,"maxMs":104.4,"p99Ms":13.4,"samples":77}
{"eluPct":9.5,"maxMs":12.1,"p99Ms":12.1,"samples":84}
{"eluPct":0.4,"maxMs":12.3,"p99Ms":12.1,"samples":85}
```

The second window shows the block in ELU and `max`, not in p99. The third window had a block too (ELU 9.5 %): at 3000 ms the block and the report ran in the same timer turn, block first, so the histogram had no tick between the block and `reset()`, and the first tick after `reset()` only sets a new reference (§3); the block's delay reached no window ✅[^n-lab]. Every exporter that resets once per window inherits this blind spot.

### Deno: utilization from tokio metrics around two known blocks

The command, as run in the pass:

```sh
DENO_TOKIO_METRICS=1 DENO_TOKIO_METRICS_INTERVAL=500 deno run -A bun-deno/tokio-metrics.mjs 2> /tmp/m.txt
grep -E "^ *(total_busy_duration|elapsed|total_polls_count|total_park_count):" /tmp/m.txt | paste - - - -
```

`tokio-metrics.mjs` blocks for 200 ms at about 1.1 s and for 100 ms at about 2.1 s; each line is one 0.5 s interval (3 runs, load 2.05 to 2.83) ✅[^bd-lab].

| Interval | `total_busy_duration` | `elapsed` |
|---|---|---|
| start-up | 28.2 to 54.0 ms | 504 to 511 ms |
| idle | 0.5 to 1.7 ms | 505 to 513 ms |
| holds the 200 ms block | **201.3 to 203.3 ms** | 505 to 511 ms |
| idle | 0.50 to 0.62 ms | 503 to 511 ms |
| holds the 100 ms block | **101.5 to 101.9 ms** | 504 to 513 ms |
| idle | 0.29 to 1.09 ms | 505 to 513 ms |

The interval holding the 200 ms block ran at about 40 % utilization, against 0.1 to 0.3 % when idle.

### Garbage-collection pauses, measured

`node/snippets/gc.mjs` (run with `node --expose-gc gc.mjs`; it printed `gc minor 8.9 ms …` and `gc major 29.1 ms …` on macOS, a functional check) prints every GC entry of 5 ms or more:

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

The lab version (`node/gc-observe.mjs`) runs a 1 ms heartbeat beside the observer (container, 3 runs, load 2.50 to 2.63) ✅[^n-lab].

| Phase | GC entries | Longest heartbeat gap |
|---|---|---|
| 1 s of short-lived allocation | 419 to 433 minor collections, longest 0.8 to 1.6 ms | 3.9 to 5.2 ms |
| Heap grown to 318 to 339 MB | minor up to 7.8 to 14.0 ms, major up to 8.1 to 17.8 ms | 15.4 to 20.8 ms |
| `global.gc()` on that heap | one major, 58.0 to 80.4 ms | 58.2 to 80.5 ms |

V8's `--trace-gc` line shows why natural major collections stay short: marking is spread over many small steps and finished by one shorter pause ✅[^n-lab].

```
Mark-Compact 293.9 (369.1) -> 263.9 (393.0) MB, pooled: 0 MB, 14.76 / 0.00 ms  (+ 2.2 ms in 544 steps since start of marking, biggest step 0.1 ms, walltime since start of marking 66 ms)
```

Bun and Deno, `gc-pause.mjs`: 3 million small objects kept alive, then one forced full collection with `Bun.gc(true)` or `gc()` (3 runs, load 2.26 to 3.22) ✅[^bd-lab].

| | Bun (`BUN_JSC_logGC=1`) | Deno (`--v8-flags=--expose-gc,--trace-gc`) |
|---|---|---|
| Measured around the call | 51.8 to 89.2 ms | 67.4 to 74.2 ms |
| Heartbeat gap | 52.0 to 89.6 ms | 68.0 to 74.9 ms |
| Engine log | `cycle 50.968824ms END`, `63.851199`, `69.250490` (within 1.1 ms of the measured block in 2 of 3 runs; 25 ms short in the 89 ms run) | `Mark-Compact … 73.10 / 0.00 ms`, `73.98`, `67.26` |
| 2 s of allocation churn | longest task 4.8 to 7.3 ms, longest gap 9.3 to 11.4 ms; `cycle` p50 3.8 to 4.5 ms | longest task 9.9 to 11.0 ms, longest gap 13.4 to 16.2 ms; pause p50 1.27 to 1.37 ms, p90 1.81 to 1.82 ms |

Counting collections rather than timing them is `JE-M5` in [measuring-performance.md](../../javascript/best-practices/measuring-performance.md); allocation habits that cause them are in [memory-and-garbage-collection.md](../../javascript/best-practices/memory-and-garbage-collection.md).

### Finding the culprit

**Node.js, CPU profile.** The target (`node/culprit-target.mjs`) calls `slowCulprit()`, a named loop, for a known time; `node/cpuprof-case.sh` runs:

```sh
node --cpu-prof --cpu-prof-dir=prof --cpu-prof-interval=1000 culprit-target.mjs --block=500
node cpuprofile-top.mjs prof --top=5     # self time and total time per function
```

At the default 1000 µs interval `slowCulprit` had 488.4 to 501.4 ms self time and 500.2 to 501.4 ms total time of a 503 to 505 ms block, with `now` (the `performance.now` calls inside it) at 47.2 to 65.7 ms self; at 100 µs, 490.6 to 497.3 ms self and 499.9 to 500.3 ms total of a 504 to 506 ms block, `now` 62.5 to 71.7 ms. In the container the median spacing between samples was 2487 to 2897 µs at the default 1000 µs interval and 2070 to 2996 µs at 100 µs, the VM floor of §3 (container, 3 runs each, load 1.84 to 2.43) ✅[^n-lab]. On macOS the spacing followed the request: 125 µs at 100 µs and 1250 µs at 1000 µs (preliminary: Phase 1, one run each, one-minute load 6.4) ✅[^n-prelim]. The interval flag and its 1000 µs default are documented ✅[^n-cli].

**Bun and Deno, CPU profile.** `culprit.mjs` runs `checksumAll()` for 300 ms inside a timer callback:

```sh
bun --cpu-prof --cpu-prof-md --cpu-prof-dir=bun-deno/out/profiles --cpu-prof-name=culprit-bun-1 bun-deno/culprit.mjs
deno run -A --cpu-prof --cpu-prof-md --cpu-prof-dir=bun-deno/out/profiles --cpu-prof-name=culprit-deno-1.cpuprofile bun-deno/culprit.mjs
```

Then `bun-deno/cpuprofile-top.mjs <file.cpuprofile>` computes self time three ways (3 runs, load 2.34 to 2.86) ✅[^bd-lab].

| | Bun 1.4.5 | Deno 2.9.8 |
|---|---|---|
| Heartbeat gap (truth) | 300.20 to 302.06 ms | 302.23 to 303.24 ms |
| Top function | `checksumAll`, 3/3 runs | `checksumAll`, 3/3 runs |
| Samples in it (whole profile) | 101 to 102 (102 to 105) | 248 to 304 (399 to 453) |
| Markdown report "Self" | 504.4 to 506.8 ms | 248 to 304 ms |
| Sum of time deltas | 394.5 to 502.1 ms | 286.2 to 299.1 ms |
| Deltas capped at 2 × median | **300.9 to 304.4 ms** | 286.2 to 299.1 ms |
| Idle samples in the file | none | `(idle)` node, 143 to 155 samples |

Both name the right function. For Bun read the capped deltas or the sample share, not the report's milliseconds; for Deno read the sum of the deltas (its report multiplies samples by the nominal 1 ms). Bun's sampler ran at the VM's 3 ms floor (median delta 3.0 ms).

**A watchdog worker that detects the stall (Node.js, Bun, Deno).** Shared memory keeps working while the JavaScript thread is blocked, so a second thread can notice that the main thread's pulse stopped. A trimmed form of `bun-deno/watchdog.mjs` (`bun-deno/snippets/watchdog-worker.mjs`) ran in all three runtimes and printed `main thread stuck for 50–57 ms`, then `{"stallMs":305}` / `{"stallMs":311}` ✅[^bd-lab].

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

**Node.js only: the watchdog pauses the main thread and reads its stack.** `node/snippets/watchdog-min.mjs`:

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

It prints `main thread was stuck in: [ 'slowCulprit:25', '(anonymous):26', 'listOnTimeout:685' ]` (container and macOS, a functional check) ✅[^n-lab]. The lab version (`node/watchdog.mjs`, 1000 ms block, 100 ms threshold; container, 3 runs, load 1.79 to 2.28) detected the stall 100.4 to 111.5 ms after the block began, received `Debugger.paused` 20.4 to 20.8 ms after detection with `slowCulprit :5` (the loop line) as the top frame, and held the main thread paused for 0.08 to 0.10 ms before the resume reply, in 3 of 3 runs; its `--capture=profile` variant (`Profiler.start` at detection, `Profiler.stop` when the pulse returned) credited `slowCulprit` with 868.5 to 889.0 ms self time ✅[^n-lab]. The API connects "a session to the main thread inspector back-end" from a worker ✅[^n-inspector]. The same attempt in the Bun and Deno lab's watchdog (`bun-deno/watchdog.mjs`, 300 ms block, load 2.30 to 2.86) ✅[^bd-lab].

| Runtime | `Session#connectToMainThread()` + `Debugger.pause` from a worker |
|---|---|
| Node.js 24.22.1 | stack `checksumAll > (anonymous) > listOnTimeout > processTimers` in 2 of 3 runs; in the third the lab script's own busy loop kept the worker from receiving the `Debugger.enable` reply in time |
| Bun 1.4.5 | `connectToMainThread()` returns, then `Debugger.enable` fails: `requires an active inspector (call inspector.open() first)`; same with `inspector.open()` on the main thread (3 of 3 runs each) |
| Deno 2.9.8 | `Error: connectToMainThread not supported` (3 of 3) |

**Bun and Deno: pausing from an attached debugger.** A second process in the same container attaches to `--inspect` while the target runs a 3 s busy loop and sends `Debugger.pause` 1.8 to 1.95 s after its start (load 2.16 to 2.79; client `bun-deno/inspect-pause-client.mjs`) ✅[^bd-lab].

| | Deno 2.9.8 (Chrome DevTools Protocol, CDP) | Bun 1.4.5 (WebKit Inspector Protocol) |
|---|---|---|
| Reply to `Debugger.pause` | 0 to 1 ms later | 1.88 to 1.89 s later, when the block ended |
| `Debugger.paused` | 0 to 2 ms later, reason `other` | about 0.3 s after the block, reason `PauseOnNextStatement` |
| Top frames | `checksumAll`, `handleReport`, `(anonymous)`, `invokeCallback`, `cb` (3/3) | `(anonymous)` (3/3): the next timer callback, not the culprit |

Bun pauses at all only when the client activated breakpoints (`Debugger.setBreakpointsActive`) before `Inspector.initialized`; without them, preliminary runs never paused ✅[^bd-prelim]. Setting up the inspectors: [debugging-profiling-and-telemetry.md](../../deno/advanced/debugging-profiling-and-telemetry.md), [watch-hot-and-debugging.md](../../bun/fundamentals/watch-hot-and-debugging.md).

**Node.js trace events.** `node --trace-event-categories v8,node,node.perf.event_loop …` with the histogram on recorded a `RunTimers` span of 308.0 to 310.5 ms (category `node,node.environment`) for a 303 to 305 ms block, and the histogram's `delay` counter peaked at 314.4 to 322.5 ms (3 runs, load 1.92 to 2.26) ✅[^n-lab]. It shows the loop phase, not the function.

**What failed: Node.js `--report-on-signal`.** `SIGUSR2` sent 309 to 317 ms into a 2000 ms block produced a report 1697 to 1707 ms after the signal, 6 to 7 ms after the block ended, with an empty JavaScript stack (`{"message":"","errorProperties":{}}`), in 3 of 3 runs (load 1.86 to 2.23); sent while idle, the report came 2 ms after the signal ✅[^n-lab].

**Chrome: finding `slowClickWork` three ways.** The page `browser/input-page.mjs` runs `slowClickWork(120)` inside an anonymous click listener (line 17); the function is defined on line 14 (headless Chrome, 1 run, load 2.28 to 2.34) ✅[^br-lab].

1. **LoAF:** `invoker "BUTTON#b.onclick"`, `sourceURL …/input-page.mjs`, duration 120.3 ms, blocking 71.1 ms; it names the listener, not the function it calls.
2. **A DevTools trace** recorded with `Tracing.start` over the protocol ✅[^br-cdp-tracing]; on the renderer main thread `RunTask` 121.06 ms, `EventDispatch` 120.35 ms `{"type":"click"}`, `FunctionCall` 120.33 ms `{"functionName":"","url":"/lab/browser/input-page.mjs","lineNumber":17}`, and CPU-profile chunks naming `slowClickWork` and `busyWait`. The trace is saved in `browser/big/`; opening it in the DevTools Performance panel was not checked.
3. **A CPU profile** from the protocol's `Profiler` domain at 100 µs sampling: `slowClickWork /lab/browser/input-page.mjs:14` 97.72 ms self time, then `now` 21.43 ms. `busyWait`, which does the looping, was not in the top five; whether V8 inlined it into `slowClickWork` was not checked.

In the field, the `web-vitals` library's attribution build (`import … from 'web-vitals/attribution'`) attaches the LoAF entries of the INP interaction ✅[^br-webvitals]; it was not run here, because the lab may not download packages.

### Browsers: one click, from input to the next paint

Trusted input needs a real input path. Chrome and Edge: the lab's runner (`browser/input-run.mjs`) clicks with the DevTools protocol command `Input.dispatchMouseEvent` ✅[^br-cdp-input] and types with `Input.dispatchKeyEvent`. Firefox: WebDriver BiDi `input.performActions` ✅[^br-bidi]. The WebDriver specification says its actions dispatch events with "the isTrusted attribute set to true" ✅[^br-webdriver]; no primary source says the same for the DevTools protocol, so that rests on the lab alone: every handler saw `isTrusted: true`, while the same handler called by `el.click()` saw `isTrusted: false` and produced no Event Timing entry ✅[^br-lab].

Click handlers that block for a known time, two clicks per size ✅[^br-lab].

| Handler | Headless Chrome / Edge (1 run each, load 2.52 to 2.71) | Chrome, visible window (1 run, load 1.65 to 1.70) | Firefox 161.0.1 headless / visible window (1 run each, load 2.06 to 2.75) |
|---|---|---|---|
| 20 ms | 24 ms (presentation 3.7 to 3.9) | 56, 48 ms (presentation 27.9 to 35.9) | 24 ms / 24 ms |
| 50 ms | 48 ms (presentation −2.0 to −2.3, a rounding artifact) | 80, 72 ms | 48 ms / 48 ms |
| 100 ms | 104 ms | 120, 128 ms | 104 ms / 104 ms |
| 250 ms | 248 ms | 288, 280 ms | 248 ms / 248 ms |
| keydown 150 ms | 152 ms (Edge once 168) | 184 ms | 152 ms / 152 ms |
| 2 × `el.click()` / `dispatchEvent`, 100 ms each | no entry; LoAF 200.5 to 200.7 ms with two `BUTTON#b.onclick` scripts | no entry; LoAF 200.6 ms | no entry |
| INP estimate (12 interactions: the slowest) | 256 (Chrome), 248 (Edge) | 288 | 248 / 248 |

- **A visible Chrome window added 20 to 48 ms** of presentation delay that headless Chrome did not, so headless numbers understate INP; Chrome ends the duration at the display compositor's presentation timestamp ✅[^br-cr-winperf]. Whether the extra time is the real display pipeline was not checked (no frame-timing trace was read).
- **The visible Firefox window did not add it:** its presentation part was −2.5 to 5.3 ms, as headless; why was not checked (Firefox's paint-time source was not read).
- **Default threshold:** the default observer (104 ms) received 26 entries in Chrome and Edge, the shortest 104 ms; in Firefox it received 8, the shortest 152 ms, headless and windowed alike: the 104 ms clicks were dropped ✅[^br-lab], the raw-versus-rounded comparison of §3.
- **LoAF and input:** every LoAF that ran an event listener had `firstUIEventTimestamp` set, the script clicks included; the page-load LoAF had 0 ✅[^br-lab].

### Browsers: the fix measured, and its side effects

250 ms of work split into 50 chunks of 5 ms inside one timer callback (advice: `JB-R7`); ranges over 3 runs, loads of the browser calibration table above ✅[^br-lab].

| Yield between chunks | Browser | `longtask` | LoAF | rAF max gap | Timer heartbeat max gap | Wall time for 250 ms of work |
|---|---|---|---|---|---|---|
| `await scheduler.yield()` | Chrome headless | none | 2 to 3 frames of 60.1 to 105.1 ms, blocking 0 | 105.2–105.6 | 251.4–252.5 | 251.2 to 251.9 ms |
| `await scheduler.yield()` | Edge headless | none | 2 to 3 frames of 50.1 to 105 ms, blocking 0 | 101.9–105.4 | 250.5–251.2 | 250.4 to 251 ms |
| `await scheduler.yield()` | Firefox headless | n/a | n/a | 50 in 3 of 3 | 251.6–254.7 | 250.4 to 250.5 ms |
| `await new Promise(r => setTimeout(r, 0))` | Chrome headless | none | none | 19.5–19.8 | 10.1–10.2 | 456.9 to 457.6 ms |
| same | Firefox headless | n/a | n/a | 19.2–19.6 | 9.1 | 444.5 to 444.9 ms |
| same (WebKit has no `scheduler.yield`; both rows used this fallback) | WebKit window | n/a | n/a | 22–24 | 12–14 | 599 to 600 ms |
| same, both rows (3 runs each) | WebKit window, Windows 11 x64 (build 2311) ✅[^lab-win] | n/a | n/a | 26–29 | 17–20 | 772 to 778 ms |

`scheduler.yield()` keeps every task short and lets input in, but a timer-based probe and the rendering still wait, in Chrome up to its 100 ms starvation line (§3). `setTimeout(0)` lets everything in but pays the 4 ms clamp per chunk: 1.8 times the wall time in Chrome, 2.4 times in WebKit, and 3.1 times in WebKit on Windows, where 772 to 778 ms is 15.4 to 15.6 ms per chunk, so each chunk ended on a tick (our arithmetic) ✅[^lab-win].

### A busy worker next to an idle main thread

A module Worker ran three 250 ms busy loops while the page ran a 1 ms heartbeat, a rAF loop and both observers; then the same loops ran on the main thread as a control ✅[^br-lab].

| Browser (runs, load) | Worker's own heartbeat max | Main heartbeat max | Main rAF max | Main long tasks / LoAFs | Control on main: heartbeat max, long tasks |
|---|---|---|---|---|---|
| Chrome headless (3, 2.47 to 2.91) | 250.2–250.4 | 5.5–8.9 | 17.5–17.6 | 0 / 0 | 250.7–252.0; 3 × 250 ms |
| Edge headless (3, 2.58 to 2.76) | 250.1–250.2 | 5.5 | 17.6–17.7 | 0 / 0 | 250.7–250.8; 3 × 250 ms |
| Chrome, focused window (1, 1.65 to 1.86) | 250.1 | 5.5 | 17.6 | 0 / 0 | 252.1; 3 × 250 ms |
| Firefox 161.0.1 headless (3, 2.34 to 2.64) | 253.1–256.8 | 5.0–14.0 | 17.8–21.2 | n/a | 252.6–254.0 |
| WebKit, visible window (1, 2.45 to 2.57) | 255 | 9 | 18 | n/a | 256 |
| WebKit, visible window, Windows 11 x64 (3, build 2311; 7.2 to 13.4 % total CPU at the start) ✅[^lab-win] | 252–254 | 17 | 26–30 | n/a | 279–280 |

In Node.js the same separation shows in ELU: a worker spinning 500 ms of each second read 0.499 to 0.500 from its parent while the parent read 0.001 (container, 3 runs, load 1.97 to 2.66) ✅[^n-lab]. A worker's busy loop does not delay the main thread; it does not help work that must touch the DOM (Document Object Model, the page's element tree), which only a page's main thread can.

### What measuring costs

An otherwise idle process, 2 s windows ✅[^n-lab] ✅[^bd-lab]. Node.js: container 3 runs × 2 windows, load 1.98 to 2.45; macOS 1 run × 2 windows, load 2.30. Bun and Deno: whole-process `process.cpuUsage()`, 3 runs, load 2.09 to 2.81.

| Meter | Node.js container: ELU / CPU ms per s | Node.js macOS: ELU / CPU ms per s | Bun, % of one core | Deno, % of one core |
|---|---|---|---|---|
| none | 0 to 0.001 / 0.1 to 0.9 | 0 to 0.001 / 0.3 to 0.5 | 0.40 to 0.73 | 0.03 to 0.13 |
| heartbeat 1 ms | 0.016 to 0.026 / 23.8 to 44.8 | 0.037 to 0.039 / 32.5 to 42.3 | 1.63 to 1.99 (334 to 337 ticks/s) | 4.28 to 4.41 (321 to 330 ticks/s) |
| heartbeat 10 ms | 0.008 to 0.010 / 11.9 to 14.4 | 0.008 to 0.014 / 7.6 to 14.0 | 1.13 to 1.32 (75 to 76 ticks/s) | 2.25 to 2.73 (75 to 76 ticks/s) |
| histogram R = 1 ms | 0.005 to 0.007 / 10.6 to 14.0 | 0.023 to 0.024 / 16.9 to 17.7 | — | — |
| histogram R = 10 ms | 0.003 to 0.004 / 5.7 to 9.3 | 0.004 to 0.005 / 3.8 to 4.9 | — | — |
| `samplePerIteration` | 0 to 0.001 / 0.7 to 1.4 | 0 to 0.001 / 0.3 to 0.7 | — | — |

The tick rates show the floor again: a "1 ms" heartbeat ran about 330 turns per second in the containers and about 785 on macOS.

### A second machine: Windows 11 x64, natively and in WSL2

The lab ran again on 2026-12-03, 14:17 to 15:28, on a Windows 11 Pro x64 laptop (Intel Core i7-10750H, 6 cores and 12 logical CPUs, on mains power). Native builds: Node.js 24.22.1 (22.23.4 and 25.7.0 only for API presence), Bun 1.4.5 and Deno 2.9.8. Containers: the same images for linux amd64 in Docker Desktop's WSL2 VM (12 vCPUs). Pages: headless Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0. Windows has no load average, so the load gate became a CPU gate: a run started only when total CPU use, averaged over 2 s across all 12 logical CPUs, was below 20 %. All 389 runs passed it on the first try (4.7 to 19.9 % before the run), one run at a time, 3 runs per timing case (126 cases); the 11 API-presence and support checks ran once ✅[^lab-win]. The macOS values above stay as measured; this subsection sets the second machine beside them. WebKit ran on the same PC later that evening ("WebKit pages, later the same day" below).

**Heartbeat floors** (p50 of the idle gap, ms, 3 runs each ✅[^lab-win]):

| Environment | `setTimeout(fn, 1)` chain | `setTimeout(fn, 0)` chain | `Atomics.wait(1 ms)` | `setTimeout(fn, 10)` chain | The macOS lab's 1 ms chain, for comparison |
|---|---|---|---|---|---|
| Node.js 24.22.1, Windows native | 15.514–15.539 | 15.511–15.539 | 15.523–15.566 | 15.535–15.568 | 1.30–1.31 (macOS) |
| Bun 1.4.5, Windows native | 1.556–1.583 | 1.552–1.579 | 1.001–1.002 | 10.997–11.053 | 2.987–2.997 (OrbStack) |
| Deno 2.9.8, Windows native | 15.492–15.548 | 15.463–15.541 | 15.386–15.576 | 15.533–15.569 | 2.985–3.004 (OrbStack) |
| Node.js 24.22.1, WSL2 container | 1.108–1.126 | 1.105–1.120 | 1.084–1.095 | 10.167–10.186 | 2.98–3.00 (OrbStack) |
| Bun 1.4.5, WSL2 container | 1.086–1.105 | 1.086–1.100 | 1.081–1.094 | 10.139–10.153 | 2.987–2.997 (OrbStack) |
| Deno 2.9.8, WSL2 container | 2.134–2.168 | 2.146–2.164 | 1.091–1.107 | 10.213–10.225 | 2.985–3.004 (OrbStack) |

- Natively, Node.js and Deno slept in 15.5 ms steps whatever they asked for: `setTimeout` of 0 to 10 ms, and `Atomics.wait` of 1 ms (in Node.js also of 0.1 and 10 ms), all gave 15.39 to 15.58 ms. `setImmediate` and a `MessageChannel` round trip still turned in 0.001 to 0.012 ms, so the loop itself is fast; only sleeping is coarse ✅[^lab-win].
- Node.js's default delay histogram idled at p50 15.557, 15.573 and 15.606 ms in Node.js 22.23.4, 24.22.1 and 25.7.0. All three accepted `samplePerIteration`; only 24.22.1 honoured it (1 sample in 300 ms against 18), as on macOS ✅[^lab-win].
- In WSL2 a 10 ms sleep overshot by 0.14 to 0.23 ms, against 3.05 to 3.65 ms in OrbStack ✅[^lab-win].

**Node.js calibration**, per-trial maximum in ms; 15 histogram trials and 9 heartbeat trials per cell over 3 runs ✅[^lab-win]. The macOS values are in the calibration table at the start of §4.

| Meter | Where | Idle p50 | B = 5 | B = 20 | B = 50 | B = 100 | B = 250 |
|---|---|---|---|---|---|---|---|
| Histogram R = 1 ms | Windows native | 15.48–15.54 | 15.5–21.2 | 20.1–36.1 | 50.1–50.2 | 100.1–115.7 | 250.2–265 |
| Histogram R = 1 ms | WSL2 | 1.1 | 6.1–6.5 | 20.1–21.3 | 50.1–51.3 | 100.1–101.3 | 250.1–251.4 |
| Histogram R = 10 ms | Windows native | 15.5–15.54 | 19.7–24.8 | 35.1–36.2 | 65–66.5 | 115.2–116.7 | 264.8–266.2 |
| Histogram R = 10 ms | WSL2 | 10.15–10.17 | 10.3–11.3 | 20.1–28.3 | 50.1–59.3 | 101.2–108.4 | 250.2–259.3 |
| Histogram R = 20 ms | Windows native | 31.08–31.24 | 31.6–36.4 | 31.3–52.6 | 50.1–81.5 | 100.1–131.3 | 250.2–281.8 |
| Histogram R = 20 ms | WSL2 | 20.17 | 20.2–23.2 | 20.4–35.2 | 50.1–67.2 | 100.1–116.3 | 255.3–268.4 |
| Heartbeat 1 ms | Windows native | 15.4–15.55 | 15.8–20.6 | 20.1–35.2 | 50.1–66 | 100.1–100.2 | 250.1 |
| Heartbeat 1 ms | WSL2 | 1.11 | 6.1–6.5 | 20.1–21.4 | 51.1–51.3 | 100.1–101.3 | 250.1–251.3 |
| Heartbeat 10 ms | Windows native | 15.5–15.58 | 19.9–21.6 | 34.8–36 | 65.3–66.1 | 115.2–116.3 | 264.9–266.7 |
| Heartbeat 10 ms | WSL2 | 10.19 | 10.3–14.5 | 21.2–28.2 | 50.1–56.2 | 100.1–108.2 | 250.1–256.3 |

- **Natively the floor is the 15.5 ms step.** R = 1 and R = 10 both wait one step, and R = 20 waits two (idle 31.1 to 31.2 ms). A 5 ms block read 15.5 to 21.2 ms, inside the idle ticks' own spread (p99 16.2 to 16.6 ms), so it cannot be told from noise; blocks of 20 ms and more stand out, read up to one step long ✅[^lab-win].
- **WSL2 is tighter than OrbStack**, because its floor is 1.1 ms: a 5 ms block read 6.1 to 6.5 ms at R = 1, against 5.1 to 9.3 ms in OrbStack ✅[^lab-win] ✅[^n-lab].
- **A 1 s block** gave `max` 1000.3 ms natively and 1001.4 to 1001.9 ms in WSL2, with `exceeds` 0, as on macOS ✅[^lab-win].
- **ELU, natively** (3 runs): idle 0.007 to 0.008; one 100 ms block in 1 s 0.104; a 250 ms block 0.25 to 0.251; `spawnSync` of a Node.js child that sleeps 1 s gave ELU 1 with 15 ms of CPU, the same "waiting counts as busy" as `spawnSync('sleep')` on macOS. A `setImmediate` chain of 0.5 ms steps gave ELU 1 with a longest heartbeat gap of 15.5 to 16.1 ms (OrbStack: 4.03 to 5.27), and the same 2000 steps queued at once 1007.1 to 1008.6 ms; a worker spinning 500 ms of each second read 0.495 to 0.497 while the main thread read 0 ✅[^lab-win].

**Bun and Deno heartbeat at 1 ms** (`calib.mjs mode=hb`: the gap that covers the block, ms; "other" is the largest remaining gap of the window; 3 runs ✅[^lab-win]):

| Block | Bun, Windows native | Deno, Windows native | Bun, WSL2 | Deno, WSL2 |
|---|---|---|---|---|
| idle p50 | 1.55–1.57 | 15.4–15.63 | 1.09–1.11 | 2.14–2.18 |
| 5 ms | 6.7–6.8 | 5.4–6.0 | 5.4–6.7 | 5.2–8.5 |
| 20 ms | 20.1–21.6 | 20.2–35.2 | 20.4–21.0 | 20.1–22.3 |
| 50 ms | 50.1–51.6 | 50.2–50.3 | 50.7–51.9 | 50.2–52.3 |
| 100 ms | 100.1–101.7 | 100.2–100.4 | 101.4–102.0 | 100.2 |
| 250 ms | 251.6–252.6 | 250.2–250.3 | 250.4–251.4 | 250.2–252.4 |
| largest other gap | 2.0–3.1 | 16–17 | 1.3–4.9 | 2.4–3.7 |

Natively a 5 ms block in Deno was shorter than its idle ticks (other gaps 16 to 17 ms), so it was hidden; in Bun it stood out ✅[^lab-win]. With a 10 ms interval the idle p50 was 10.96 to 11.08 ms (Bun) and 15.43 to 15.68 ms (Deno) natively ✅[^lab-win].

**Delay histograms and utilization in Bun and Deno** (measured ✅[^lab-win]):
- Bun's `max` tracked the block minus up to one resolution, natively and in WSL2, as in OrbStack: a 100 ms block read 100.2 to 100.7 ms (R = 1), 93.1 to 95.4 ms (R = 10) and 92.7 to 93.8 ms (R = 20) natively.
- Deno's histogram caught (`max` at least 0.8 × the block) 16 of 36 blocks of 20 ms or more natively: 12 of 12 at R = 1, 4 of 12 at R = 10, 0 of 12 at R = 20. In WSL2 it caught 2 of 36, in OrbStack 1 of 36. Natively it is less blind at R = 1, but still not a meter to alert on.
- One 100 ms block at R = 10 (`api-matrix.mjs`): `max` 115.8 to 116.2 ms in Node.js (macOS 100.27 to 112.72), 97.4 to 99.2 ms in Bun (OrbStack 80.09 to 91.68), and 0 to 100.2 ms in Deno (OrbStack 0.093 to 0.153). ELU 0.322 to 0.326 in Node.js and 0 in Bun and Deno; 6 to 8 `gc` entries in Node.js (6, 6 and 8 in its three runs), 0 in Bun and Deno.
- Per-thread CPU without `/proc`: `process.threadCpuUsage()` reported the calling thread alone in all three runtimes on Windows. With a worker spinning 500 ms while the main thread slept, the main thread read 15, 0 and 16 ms of 562, 515 and 563 ms of process CPU (Node.js, Bun, Deno).

**Pages, headless** (measured ✅[^lab-win]):
- **Support and clocks** matched macOS: Chrome and Edge listed the same 15 entry types and delivered `longtask` and LoAF entries; Firefox listed 8, without either; `performance.now()` stepped 0.1 ms (0.005 ms cross-origin isolated) in Chrome and Edge, and 1 ms (0.02 ms isolated) in Firefox with default prefs.
- **Floors:** the timer heartbeat idled at 4.6 ms (Chrome, Edge) and 4.52 ms (Firefox), with a run p99 of 11 to 11.4, 10.6 to 10.9 and 9.72 to 9.76 ms. The rAF gap was 6.9 to 7.0 ms, because the laptop's display runs at 144 Hz (reported refresh rate 144); a frame-based meter's step follows the display.
- **Calibration:**

| Block | `longtask` Chrome / Edge | LoAF `blockingDuration` Chrome / Edge | rAF max gap Chrome / Firefox | Timer heartbeat max gap Chrome / Firefox |
|---|---|---|---|---|
| 20 ms, timer callback | none / none | no entry | 20.3–26.4 / 24.5–25.3 | 20.1–20.3 / 20.1–21.3 |
| 50 ms, timer callback | 1 of 3 / 3 of 3 runs | 0–0.1 / 0.1–0.2 | 52–55.5 / 55.1–56.5 | 50.2–50.3 / 50.2–54.6 |
| 100 ms, timer callback | 3 of 3, 100 ms | 50–50.1 / 50–50.2 | 102–105.7 / 102–103 | 100.2 / 101.6–103.5 |
| 250 ms, timer callback | 3 of 3, 250 ms | 200–200.1 / 200.1–200.2 | 250.2–256.8 / 250.1–250.3 | 250.2–251.3 / 251.1–252.9 |
| 100 ms, rAF callback | 3 of 3 | 50.1–50.2 / 50–50.2 | 100.2–100.3 / 100.1–100.3 | 100.4–104.3 / 102.1–103.2 |
| 100 ms, microtask chain | 3 of 3 | 50–50.1 / 50.1 | 101.8–105.7 / 104.9–106 | 100.3–100.4 / 101.7–104.5 |
| about 100 ms of forced layout | 3 of 3, 102–106 / 101–111 ms | 59.9–64.3 / 58.6–68.1 | 106.3–112.6 / 105.3–110.9 | 111.8–115.9 / 106.2–109.8 |

  The macOS reading held: every detector reported blocks of 100 ms and more within a few milliseconds, 20 ms blocks showed only in the heartbeat and the rAF gap, and an exactly-50 ms block got a `longtask` entry in some runs only (6 of 9 in Chrome and in Edge over the three placements).
- **The fix:** 250 ms of 5 ms chunks with `scheduler.yield()` gave no long task and LoAF `blockingDuration` 0, yet a timer-heartbeat gap of 250.8 to 252.6 ms (Chrome, Edge) and 251 to 255.4 ms (Firefox); with `setTimeout(0)` between chunks the gap stayed at 9.8 to 11.5 ms and the work took 462.8 to 470.5 ms.
- **A busy worker** (250 ms of spinning) left the page's heartbeat at 5.9 to 8.1 ms in all three browsers, while the worker's own heartbeat read 250 to 253.2 ms.
- **Event Timing with trusted input** (the DevTools protocol in Chrome and Edge, WebDriver BiDi in Firefox; 3 runs × 2 clicks per size; `duration` in ms):

| Handler | Chrome | Edge | Firefox | macOS headless, Chrome / Firefox |
|---|---|---|---|---|
| click, 20 ms | 24 | 24 | 24 | 24 / 24 |
| click, 50 ms | 56 | 56 | 48 | 48 / 48 |
| click, 100 ms | 104–112 | 104 | 104 | 104 / 104 |
| click, 250 ms | 248–256 | 256 | 248 | 248 / 248 |
| keydown, 150 ms | 152–160 | 152–168 | 152 | 152 / 152 |
| INP estimate, 12 interactions | 256–264 | 256 | 248 | 256 / 248 |
| shortest entry at the default 104 ms threshold | 104 | 104 | 152 | 104 / 152 |

  Chrome and Edge put the 50 ms handler at 56 ms: at 144 Hz the next paint came 5.5 to 5.9 ms after the handler, which rounds up, where macOS rounded down to 48. Script clicks (`el.click()`, `dispatchEvent`) produced no entry in any browser, input delay stayed at 0 to 0.8 ms, and Firefox's default observer again dropped the 104 ms entries, as §3 predicts.

**WebKit pages, later the same day** (measured ✅[^lab-win]):
- **Set-up:** Playwright's WebKit build 2311, the build number of the macOS runs (playwright-core 1.61.1 lists it as WebKit 26.5; the Windows files carry no version number), 2026-12-03 18:23 to 18:47, after Playwright was installed. The browser-area cases (support, calibration, the `MessageChannel` heartbeat, the busy worker; 3 runs each, 12 runs) ran in a visible window started as on macOS: WebKit's own `Playwright.exe` with a throwaway profile, no Playwright driver. Every run started below 20 % total CPU (6.0 to 13.4 %) and exited 0; before and after each run the session was unlocked and the display on, and the page was visible and focused (on macOS: visible, not focused).
- **Support and clock:** the same 8 entry types, deliveries and missing features as on macOS (no `longtask`, no LoAF, no `scheduler`), and 1 ms `performance.now()` steps.
- **Floors:** the timer heartbeat idled at 16 ms (macOS 8 ms), with a p99 of 124 to 127 ms over a calibration run (macOS 50 to 52); rAF gaps were 16 ms (654 to 655 frames in a run of about 11 s) on the 144 Hz display, where headless Chrome, Edge and Firefox gave 6.9 to 7.0 ms. The 16 ms is the step native Node.js and Deno slept in on the same PC; §3 ("Native Windows") gives what WebKit's source shows about it.
- **Calibration, chunks, worker:** the values marked "Windows" in the browser calibration table, the fix table and the worker table above. Every block of 20 ms and more stood out, read 1 to 43 ms longer than it was (the paragraph after the calibration table); the busy worker left the page's heartbeat at its 17 ms floor.
- **Not explained** (no profile or trace was taken; the hypothesis offered is ours, unchecked): the `MessageChannel` heartbeat delivered 15,444 to 15,896 messages per run against 181,317 on macOS and read the 20 ms timer block as 31 to 46 ms (macOS 20), although its idle gap was 1 ms (p99 2 ms); and rAF ran at about 60 Hz on the 144 Hz display, visible and headless, perhaps because the Windows port paces rendering with its own 60 Hz timer.

**Not run on Windows:** visible Chrome, Edge and Firefox windows, so the macOS finding that a visible Chrome window adds 20 to 48 ms of presentation was not tested; the per-iteration histogram calibration (only its support was checked); GC observation, the watchdog, `--report-on-signal`, CPU profiles, traces, tokio metrics and OpenTelemetry; per-thread names (Windows has no `/proc`); bare-metal Linux (WSL2 is a VM); in WebKit, Event Timing with trusted input (not run in WebKit on macOS either), cross-origin isolation, entry types inside a Worker, and an unfocused window ✅[^lab-win].

### Browsers: minimal code (excerpts of the lab scripts)

These are verbatim excerpts of lab files that ran in every Phase 2 run; they were not run on their own, so they are not standalone programs.

**Observers and a rAF-gap meter** (`browser/calib-core.mjs`, lines 54 to 61):

```js
const supported = typeof PerformanceObserver !== 'undefined' ? PerformanceObserver.supportedEntryTypes : [];
const lt = []; const loaf = [];
if (supported.includes('longtask')) new PerformanceObserver((l) => lt.push(...l.getEntries())).observe({ type: 'longtask', buffered: true });
if (supported.includes('long-animation-frame')) new PerformanceObserver((l) => loaf.push(...l.getEntries())).observe({ type: 'long-animation-frame', buffered: true });

// requestAnimationFrame loop: the time of every frame callback (performance.now() at entry).
const raf = []; let rafOn = rafLoop;
if (rafLoop) { const f = () => { raf.push(performance.now()); if (rafOn) requestAnimationFrame(f); }; requestAnimationFrame(f); }
```

Read a LoAF entry's attribution with `x.blockingDuration`, `x.scripts[i].invoker`, `.sourceURL`, `.sourceCharPosition` and `.forcedStyleAndLayoutDuration` (lines 118 to 126 of the same file).

**Event Timing at the minimum threshold, plus the default threshold** (`browser/input-page.mjs`, lines 5 to 9):

```js
const sup = PerformanceObserver.supportedEntryTypes;
const ev = []; const fi = []; const loaf = []; const evDefault = [];
if (sup.includes('event')) new PerformanceObserver((l) => ev.push(...l.getEntries())).observe({ type: 'event', durationThreshold: 16, buffered: true });
// A second observer with no durationThreshold: the default threshold (104 ms in the spec and in Chromium).
if (sup.includes('event')) new PerformanceObserver((l) => evDefault.push(...l.getEntries())).observe({ type: 'event', buffered: true });
```

An entry's phases are `processingStart − startTime` (input delay), `processingEnd − processingStart` (processing), and the rest of `duration` (presentation).

**A trusted click over the DevTools protocol** (`browser/input-run.mjs`, lines 132 to 134; `s` sends a command to the page's session):

```js
await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
await s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
await s('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
```

The page heartbeat is `startHeartbeat()` of `lib/probe.mjs`; the CPU-profile and trace code is `browser/input-run.mjs`, lines 167 to 195.

## 5. Reference & invariants

### Support matrix: the Node.js measurement APIs in Node.js, Bun and Deno

Node.js columns: presence and defaults checked by calling each API on each build ✅[^n-lab]; values marked † in the Node.js column come from Node.js 24.22.1 runs of the Bun and Deno lab against a known 100 ms block ✅[^bd-lab]. Bun and Deno: 3 runs each against the same block, load 1.85 to 2.68 ✅[^bd-lab], with sources ✅[^bd-bun-compat] ✅[^bd-bun-perfhooks] ✅[^bd-bun-meld] ✅[^bd-deno-perfhooks] ✅[^bd-deno-eldop].

| API | Node.js 22.23.4 / 24.22.1 / 25.7.0 | Bun 1.4.5 | Deno 2.9.8 |
|---|---|---|---|
| `monitorEventLoopDelay()` | all three; one sample = interval + delay, in ns ✅[^n-perfhooks]; default R = 10 ms, integer ≥ 1 ✅[^n-eld-js] (38 to 43 samples in 500 ms idle) | lateness beyond R only; one shared object | present; samples a yield round trip, so misses most blocks |
| — with `resolution: 0` | `ERR_OUT_OF_RANGE` (also for 0.5) | `ERR_OUT_OF_RANGE` | accepted; `enable()` crashes the process (preliminary) ✅[^bd-prelim] |
| — with `samplePerIteration: true` | silently ignored (interval mode, 24 to 25 samples in 300 ms) / honoured (added in 24.19.0 ✅[^n-perfhooks]) / silently ignored | not read (only `options.resolution`) ✅[^bd-bun-meld] | not read (only `resolution`) ✅[^bd-deno-perfhooks] |
| histogram `exceeds` | bound `INT64_MAX` ✅[^n-histogram-h]; stays 0 | HDR range 1 ns to 1 hour ✅[^bd-bun-hist] | — |
| histogram `cdf`, `ccdf`, `countAt`, `export` | no / yes / no | not checked | not checked |
| `createHistogram().recordDelta()` | 20.0 ms for 20 ms † | 20.0 ms | 20.0 ms |
| `performance.eventLoopUtilization()` | all three; 0/0/0 before the first loop turn ✅[^n-perfhooks]; 0.313 to 0.319 for a window holding the block † | always 0; absent until `node:perf_hooks` is imported | always 0; absent until `node:perf_hooks` is imported |
| `perf_hooks.eventLoopUtilization` (alias) | no / yes / yes | not checked | not checked |
| `worker.performance.eventLoopUtilization()` | all three; 0.480 to 0.484 † | 0, plus a `NotImplementedError` warning on stderr | 0 |
| `PerformanceObserver` `gc` entries | all three (8 entries †); `NODE_PERFORMANCE_GC_MINOR_MARK_SWEEP` only in 24.22.1 | `gc` not supported; 0 entries | `gc` listed in `supportedEntryTypes`; 0 entries |
| `performance.nodeTiming` | real values; `uvMetricsInfo` (loop count, events) in all three ✅[^n-perfhooks] | placeholders (`idleTime` 1, `loopStart` 1) | `{}` |
| `process.cpuUsage()` (all threads) | user 104,048 to 112,018 µs for 100 ms † | user 97,057 to 100,149 µs | user 101,898 to 102,149 µs |
| `setImmediate` (1,000 chained) | 0.003 to 0.005 ms each † | 0.001 ms each | 0.003 to 0.005 ms each |
| `node:inspector` `Session#connectToMainThread()` | works in all three ✅[^n-inspector] | present; `Debugger.enable` fails | throws "not supported" |

Bun documents its gaps: "`eventLoopUtilization()` always returns zeros" ✅[^bd-bun-compat]. Deno's stub carries `// TODO(@marvinhagemeister): Return actual non-stubbed values` ✅[^bd-deno-perfhooks]. More on Bun's Node.js compatibility: [nodejs-compatibility.md](../../bun/node-compat/nodejs-compatibility.md).

### Profiling, tracing and export switches

| Goal | Node.js 24.22.1 | Bun 1.4.5 | Deno 2.9.8 |
|---|---|---|---|
| CPU profile | `--cpu-prof`, `--cpu-prof-dir`, `--cpu-prof-name`, `--cpu-prof-interval` (µs, default 1000) ✅[^n-cli] | `--cpu-prof`, `--cpu-prof-md`, `--cpu-prof-dir`, `--cpu-prof-name` (`.cpuprofile` appended), `--cpu-prof-interval` (µs, default 1000) ✅[^bd-bun-bench] | same flag names, not listed in `deno run --help` ✅[^bd-deno-cpuprof] ✅[^bd-prelim] |
| GC log | `--trace-gc` (stdout) ✅[^n-lab] | `BUN_JSC_logGC=1` (stderr) ✅[^bd-bun-jscopts] | `--v8-flags=--trace-gc` (stdout) ✅[^bd-lab] |
| Trace events | `--trace-event-categories` (the histogram's counters are in `node.perf.event_loop`, which the docs' category list does not name) ✅[^n-tracing] ✅[^n-perf-cc] | — | — |
| Report on a signal | `--report-on-signal`, `--report-signal` (default `SIGUSR2`, off) ✅[^n-cli]; useless during a block | — | — |
| Pause the culprit from outside | a worker with `connectToMainThread()` | no: pauses only after the block | `--inspect` + `Debugger.pause` |
| Loop utilization | `eventLoopUtilization()` | none | `DENO_TOKIO_METRICS=1` (undocumented) ✅[^bd-deno-tokio] |
| Exported metrics | OpenTelemetry `nodejs.eventloop.*` (next subsection) | none for the loop | `OTEL_DENO=true`: `v8js.gc.duration` with buckets at 0.01, 0.1, 1 and 10 s, `v8js.memory.*`, `http.server.*`; no event-loop metric ✅[^bd-deno-otel] ✅[^bd-lab] |
| V8 tick log | `--prof` | — | `--v8-flags=--prof` writes `isolate-*-v8.log`; no `--prof-process`, and Node.js 24's processor left 96 of 113 ticks unaccounted (preliminary) ✅[^bd-prelim] |

Deno's OpenTelemetry run used `OTEL_EXPORTER_OTLP_PROTOCOL=http/json` to a local receiver (one run, load 1.97 to 2.05) and received exactly nine metric names: `http.server.active_requests`, `http.server.request.body.size`, `http.server.request.duration`, `http.server.response.body.size`, `v8js.gc.duration`, `v8js.memory.heap.limit`, `v8js.memory.heap.size`, `v8js.memory.space.available_size`, `v8js.memory.space.physical_size` ✅[^bd-lab].

### OpenTelemetry metric names for Node.js

The OpenTelemetry (OTel) semantic conventions v1.45.0 define, all with "Development" status ✅[^n-otel-semconv].

- `nodejs.eventloop.delay.min`, `.max`, `.mean`, `.stddev`, `.p50`, `.p90`, `.p99`: gauges in seconds, read from `monitorEventLoopDelay`; separate values because Node.js "only returns single values through `perf_hooks.monitorEventLoopDelay([options])` and not the entire histogram".
- `nodejs.eventloop.utilization`: a gauge in [0, 1] from `eventLoopUtilization`.
- `nodejs.eventloop.time`: a counter in seconds with the attribute `nodejs.eventloop.state` = `active` or `idle`.

The JavaScript implementation (`@opentelemetry/instrumentation-runtime-node` 0.38.0) builds the delay gauges from one interval histogram with `resolution: monitoringPrecision` (default 10 ms), divides by 1e9, skips an export with fewer than 5 samples and calls `reset()` after each export ✅[^n-otel-js]. It does not subtract the resolution, so an idle process reports `delay.min` of about 0.010 s.

### Browsers: support matrix

Headless Chrome, Edge and Firefox, plus WebKit in a visible window (it runs only windowed here); one run per cell, one-minute load 1.70 to 5.87 (the support runs above the load gate measure clock steps and API presence, not time) ✅[^br-lab].

| | Chrome 158.0.8127.108 | Edge 158.0.4370.45 | Firefox 161.0.1 | WebKit (Playwright build 2311, WebKit 625.1.21) |
|---|---|---|---|---|
| `longtask` listed / entries arrive | yes / yes | yes / yes | no | no |
| `long-animation-frame` listed / entries arrive | yes / yes | yes / yes | no | no |
| `event`, `first-input` listed | yes | yes | yes | yes |
| `scheduler.postTask`, `scheduler.yield` | yes | yes | yes | no |
| `navigator.scheduling.isInputPending` | yes (outdated advice: `JB-R8`) | yes | no | no |
| `performance.memory` | yes | yes | no | no |
| `performance.measureUserAgentSpecificMemory` | only with cross-origin isolation | only with cross-origin isolation | no | no |
| `performance.now()` step, without / with cross-origin isolation | 0.1 / 0.005 ms | 0.1 / 0.005 ms | 1 / 0.02 ms (default prefs) | 1 ms / not run |
| Entry types inside a dedicated Worker | mark, measure, resource | mark, measure, resource | event, first-input, largest-contentful-paint, mark, measure, navigation, paint, resource (listed; not exercised) | mark, measure, navigation, resource |

Firefox's missing types match its source, whose list of valid type names has no `longtask` and no `long-animation-frame` ✅[^br-ff-perfobs] (source tag FIREFOX_161_0_RELEASE; the lab ran 161.0.1). WebKit build 2311 on Windows 11 x64 (3 runs, visible window) gave the same WebKit column in every row it checked; the cross-origin-isolated clock and the entry types inside a Worker were not checked there ✅[^lab-win].

### Browsers: detector reference

| Detector | Threshold | Time resolution | Blind to | Browsers |
|---|---|---|---|---|
| `longtask` | task + microtasks ≥ 50 ms (Chrome 158: `>=`) ✅[^br-cr-loaf-monitor] | whole ms in the lab | which script; anything under 50 ms; workers | Chrome, Edge |
| LoAF | frame ≥ 50 ms; scripts ≥ 5 ms (spec: > 5) ✅[^br-cr-loaf-monitor] ✅[^br-loaf-spec] | 0.1 ms | scripts under 5 ms (counted, not listed); workers in Chrome 158 | Chrome 123+, Edge |
| Event Timing | 16 ms minimum, 104 ms default ✅[^br-event-timing] | 8 ms steps ✅[^br-event-timing] | script-dispatched events; continuous events (`mousemove`, `pointermove`, `wheel`, …) ✅[^br-event-timing] | Chrome, Edge, Firefox; listed in WebKit |
| Timer heartbeat | none (your interval) | clamp 4 ms after 5 nested timers ✅[^br-html-timers]; 8 ms measured in WebKit (16 ms on Windows 11 x64 ✅[^lab-win]) | what runs at a higher priority than timers (yield continuations, input) | all |
| `MessageChannel` heartbeat | none | 0 ms floor in Chrome | nothing, but it keeps the thread 100 % busy | all |
| rAF gap | one frame (16.7 ms at 60 Hz) | one frame | work between frames that ends before the next frame is due | all |
| `performance.now()` | — | 0.1 ms, 5 µs isolated (Chrome) ✅[^br-hrtime]; 1 ms, 20 µs isolated (Firefox defaults) ✅[^br-ff-rfp] | — | all |

### Invariants

- Node.js: one interval-mode sample = interval + delay; the first tick after `enable()` or `reset()` records nothing ✅[^n-histogram-inl]. Bun: one sample = lateness beyond R; the first fire records nothing ✅[^bd-bun-timer]. Deno: one sample = a yield round trip ✅[^bd-tokio-eld].
- A block shorter than R may be invisible to a delay histogram; Node.js's `max` lies between B and B + R + floor ✅[^n-lab].
- ELU idle time is only time spent inside a poll call with a non-zero timeout ✅[^n-uv-core]; ELU 1 says "never idle", not "CPU busy" and not "blocked" ✅[^n-lab].
- A Node.js `gc` entry's duration equals the main-thread pause, within 0.25 ms of the heartbeat gap in 3 of 3 forced runs ✅[^n-lab].
- A microtask chain is part of the task that started it: its time goes to that task's `longtask` entry and to the timer's LoAF script ✅[^br-html-loop] ✅[^br-lab].
- LoAF `blockingDuration` is 0 for any frame made only of tasks under 50 ms, however late the frame is ✅[^br-loaf-spec].
- An Event Timing entry exists only for trusted input; `performance.interactionCount` counted 12 for the 12 trusted interactions and none of the script clicks ✅[^br-event-timing] ✅[^br-lab].
- `longtask` attribution never names a script ✅[^br-longtasks].
- No Node.js document gives a server threshold for event-loop delay: the official guide asks only that "each of your JavaScript callbacks should complete quickly" ✅[^n-dontblock].

## 6. Trade-offs, pitfalls & misconceptions

### Server runtimes

- **"The histogram's min or p50 is the delay."** In Node.js it is interval + delay: idle p50 at R = 10 ms was 13.4 to 13.9 ms in the container and 12.0 ms on macOS ✅[^n-lab]. OTel exports the raw value ✅[^n-otel-js]; `@fastify/under-pressure` 9.2.2 reports `Math.max(0, histogram.mean / 1e6 - resolution)` ✅[^n-under-pressure]. In Bun one sample is only the lateness (low by up to R, `min` 0.04 to 2.9 ms); in Deno a yield round trip in microseconds ✅[^bd-lab] ✅[^bd-bun-timer] ✅[^bd-tokio-eld]. Numbers from two tools or two runtimes do not compare.
- **"p99 or the mean shows the block."** One 100 ms block in 1 s: p99 12.5 to 14.3 ms, mean 12.7 to 12.9 ms, `max` 100.6 to 106.7 ms ✅[^n-lab]. A mean-based limit (as in under-pressure) needs a long block to move. Alert on `max` per window, or on the count of samples over a line.
- **Blind spot after `enable()` and `reset()`.** `spawnSync('sleep 1')` and the 1 s batch of §1, started right after `enable()`, left the Node.js histogram with 2 to 3 samples and a `max` of 11.2 to 12.0 ms in 3 of 3 runs; a 100 ms block right after `enable()` read 14.7 to 14.8 ms in interval mode and 100.1 ms in iteration mode ✅[^n-lab]; Bun and Deno saw 0 of 15 such blocks ✅[^bd-lab]. Exporters that `reset()` per window lose blocks that start just before the next tick (§4).
- **Stopping a meter in the callback that ends the block.** The Node.js histogram then never sees it (0 samples in the no-grace run); the shared heartbeat, which records the open gap at `stop()`, caught the same blocks: 1009.4 ms for `spawnSync`, 1004.4 ms for the batch (1 run, load 2.30) ✅[^n-lab].
- **`samplePerIteration` is not a drop-in replacement.** It misses blocks in I/O callbacks, counts idle waits after new file descriptors as delay (316.7 to 325.1 ms for 300 ms of idle), and Node.js 22.23.4 and 25.7.0 ignore the option without an error ✅[^n-lab].
- **"Deno supports `monitorEventLoopDelay`, so I can alert on its `max`."** It caught 1 of 36 calibration blocks of 20 ms or more in the macOS containers (16 of 36 natively on Windows, 12 of them at R = 1 ✅[^lab-win]) and, depending on the callback, 0 to 15 of 15 blocks of 50 ms; a dashboard stays near 0 ms through 250 ms stalls ✅[^bd-lab] ✅[^bd-tokio-eld].
- **"Two Bun monitors are independent."** Bun returns one shared object; a second call changes the resolution of the next `enable()`, and `enable()` resets the data ✅[^bd-bun-meld] ✅[^bd-bun-hist].
- **`exceeds` as an alarm.** Node.js's docs say it counts delays over "the maximum 1 hour event loop delay threshold" ✅[^n-perfhooks]; in 24.22.1 the bound is `INT64_MAX` ✅[^n-histogram-h], and the 1 hour bound (`3.6e12` ns) belongs to Node.js 14 ✅[^n-node14]. Both are Rank 1; the build's source code governs, so the doc sentence is stale. It stayed 0 after a 1 s block in 6 of 6 runs ✅[^n-lab].
- **"ELU 0 means an idle loop."** It is 0 in Bun and Deno whatever the load, in workers too ✅[^bd-lab] ✅[^bd-bun-compat]. And in Node.js **ELU 1 is neither "CPU 100 %" nor "blocked"**: `spawnSync` gave ELU 1 with 2.9 to 6.2 ms of CPU, the saturated chain ELU 1 with a longest gap of 4.0 to 5.3 ms ✅[^n-lab].
- **"`supportedEntryTypes` includes `gc`, so GC entries will come."** Deno lists `gc` and never emits one ✅[^bd-lab] ✅[^bd-deno-perfhooks].
- **"`process.cpuUsage()` shows how busy the loop was."** It sums all threads: Bun's GC helpers used 642 to 813 ms while the JavaScript thread used 303 to 312 ms ✅[^bd-lab].
- **A 1 ms heartbeat is not free.** It added ELU 0.016 to 0.039 and 24 to 45 ms of CPU per second to an idle Node.js process, and 1.6 to 4.4 % of one core in Bun and Deno ✅[^n-lab] ✅[^bd-lab].
- **"The 3 ms heartbeat floor in containers is a runtime limit."** It is the VM waking an idle CPU, the same in Node.js, Bun, Deno and `Atomics.wait`, and it moves with machine load (§3) ✅[^bd-lab]. Do not keep CPUs busy to hide it; treat blocks under about 20 ms as below the probe's resolution there. It is also OrbStack's number, not every VM's: WSL2 idled at about 1.1 ms ✅[^lab-win].
- **"A 1 ms heartbeat sees blocks of a few milliseconds everywhere."** Natively on Windows, Node.js and Deno sleep in 15.5 ms steps, so their idle ticks already read 15.4 to 17 ms and a 5 ms block disappears among them; there, report only gaps of about 20 ms and more, and expect a block to read up to one step long (20 ms read 20.1 to 35.2 ms) ✅[^lab-win]. Know the platform's floor before choosing a threshold.
- **`--cpu-prof-interval` cannot beat the platform's wake-up grain.** In the quiet VM, 100 µs and 1000 µs both gave 2.1 to 3.0 ms between samples in Node.js ✅[^n-lab], and Bun's sampler ran at 3 ms ✅[^bd-lab].
- **Self time splits the culprit** across the builtins it calls (`now`: 47 to 72 ms of a 500 ms block); read total time too ✅[^n-lab].
- **"The profiler's Markdown report gives the culprit's time."** Both reports put the culprit first, but Bun's says 504 to 507 ms for a 300 ms block (idle time charged to samples) and Deno's multiplies samples by 1 ms: 248 to 304 ms ✅[^bd-lab]. Bun also appends `.cpuprofile` to `--cpu-prof-name=x.cpuprofile`, giving `x.cpuprofile.cpuprofile` (preliminary) ✅[^bd-prelim].
- **`--report-on-signal` is not a hang dump**: late and without a JavaScript stack (§4) ✅[^n-lab].
- **"A worker can always grab the stuck thread's stack."** Only Node.js can; stall detection itself works everywhere ✅[^bd-lab]. A watchdog must keep its own worker alive: an inspector `Session` waiting for a reply does not, so with the worker's interval cleared before `Debugger.enable` the worker exited with code 0 and printed nothing (functional check, container) ✅[^n-lab]; and it must not block its own event loop, or it misses the inspector replies ✅[^bd-lab]. The pause holds the main thread until `Debugger.resume` arrives (0.08 to 0.10 ms here); a watchdog that died in between would leave it paused (not tested).
- **"A debugger always shows what is blocking."** Deno shows the blocking frame at once; Bun answers only after the block and then pauses in the next callback ✅[^bd-lab].
- **`uvMetricsInfo.loopCount` is 32-bit.** Node.js copies it with `static_cast<int32_t>(metrics.loop_count)` ✅[^n-perf-cc], so it wraps after 2^31 loop turns (source only, not run).
- **"Bun's `fetch` runs fully off the main thread."** Socket reads, TLS and parsing do; moving the chunks into JavaScript still cost the main thread 30 to 34 ms per 256 MiB, and Bun's `node:http` client stays on the JavaScript thread's sockets ✅[^bd-lab] ✅[^bd-bun-httpclient]. The download side is in [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md).
- **"Deno's tokio threads read the sockets."** The runtime is current-thread; `tokio-runtime-w` is the blocking pool for file work ✅[^bd-deno-tokio] ✅[^bd-lab].
- **"Deno's OpenTelemetry export shows event-loop lag."** It has no loop metric, and `v8js.gc.duration` buckets start at 10 ms ✅[^bd-deno-otel] ✅[^bd-lab].
- **No official threshold.** Neither the Node.js docs ✅[^n-dontblock] nor the OTel conventions ✅[^n-otel-semconv] give a number; under-pressure's limits default to 0, meaning off, and its README example uses `maxEventLoopDelay: 1000` ✅[^n-under-pressure]. The 50 ms long-task line is a browser rule (`JB-R7`).
- **Microtask chains** do not yield to timers at all: `JN-E3` in [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md).

### Browsers

- **"A 50 ms block is a long task."** Sometimes (5 of 9 Chrome runs); test a detector with 100 ms blocks (§4) ✅[^br-lab].
- **"`longtask` tells me which script."** No (`self`, `unknown`, `window`) ✅[^br-longtasks]; use LoAF `scripts[]` or a trace.
- **The specifications disagree with themselves and with Chromium on "or equal".** Long Tasks says "exceeds 50ms" but reports 50 ms ✅[^br-longtasks]; LoAF lists scripts "greater than 5 milliseconds" ✅[^br-loaf-spec] while Chromium keeps 5 ms exactly ✅[^br-cr-loaf-monitor]. All are Rank 1; Chromium's code is what ran.
- **Event Timing's default threshold differs between browsers:** Chrome filters the rounded duration, Firefox the raw one, so a `duration` 104 entry can be missing in Firefox (§3) ✅[^br-cr-winperf] ✅[^br-ff-eventtiming]; the specification's `duration` is the rounded value ✅[^br-event-timing].
- **Testing responsiveness with `el.click()`** measures nothing in Event Timing ✅[^br-lab]. Use trusted input: the DevTools protocol, WebDriver, or a person.
- **Headless Event Timing understates INP.** Presentation was about 4 ms headless against 20 to 48 ms in a visible Chrome window (§4) ✅[^br-lab]; judge INP in a real window or in the field.
- **8 ms rounding makes derived phases negative:** "presentation" was −2.0 to −2.6 ms for 50 and 250 ms handlers in every headless browser and in the visible Firefox window (the visible Chrome window added 20 to 48 ms, so its phases stayed positive) ✅[^br-lab]. Report `duration` as given and phases as approximate.
- **A `MessageChannel` heartbeat is a load generator.** It sent 3,908,842 (Chrome), 3,675,134 (Edge) and 181,317 (WebKit; 15,444 to 15,896 in WebKit on Windows ✅[^lab-win]) messages in one ~11 s run, and 6,017,106 in Firefox, where rendering fell to one frame per 66.72 ms at p50 (181 frames instead of 585 to 589; 1 run, load 2.50 to 2.54) ✅[^br-lab]. Use a timer heartbeat at 1 ms or more, or rAF gaps.
- **A timer heartbeat over-reports under `scheduler.yield()`:** it saw a 250 ms gap where no task exceeded 6 ms (§3, §4) ✅[^br-lab]. Read it as "a timer had to wait", not "a task was long".
- **Default Firefox and WebKit measure in whole milliseconds** without cross-origin isolation ✅[^br-lab].
- **WebKit's timer heartbeat floor was 8 ms**, twice Chrome's 4.5 ms, and `setTimeout(0)` chunks cost 599 to 600 ms for 250 ms of work ✅[^br-lab]. The window was visible but not focused; whether focus or WebKit's own timer policy causes it was not checked (no macOS WebKit source read). On Windows 11 x64 the floor was 16 ms in a visible, focused window and the chunks cost 772 to 778 ms ✅[^lab-win]; there WebKit's run loop waits in whole milliseconds and never calls `timeBeginPeriod` (§3) ✅[^br-wk-runloopwin]. Focus and platform were not separated: unfocused on macOS, focused on Windows.
- **"Headless browsers do not render."** They do here: 585 to 602 frames per ~10 s run at 16.7 ms in headless Chrome, Edge and Firefox, and LoAF entries with a rendering phase ✅[^br-lab]. Benchmark tiers in headless Chrome are a separate problem: `JE-M13` in [measuring-performance.md](../../javascript/best-practices/measuring-performance.md).
- **Workers have no LoAF in Chrome 158** ✅[^br-cr-features]; measure them with a heartbeat inside the worker.
- **`isInputPending()` still exists in Chrome 158** ✅[^br-lab], but gating yields on it is outdated advice (`JB-R8`).
- **Firefox version:** the Firefox numbers come from 161.0.1; the Firefox source quoted is tag FIREFOX_161_0_RELEASE (161.0). The Phase 1 runs on 161.0 gave the same support list, clock steps, Event Timing durations and `MessageChannel` effect ✅[^br-lab].

## Verification status

- **Measured, Node.js** (Phase 2, 2026-12-03 00:46 to 00:57; the four GC lines re-run 01:29 to 01:30 after a command fix): `research/javascript/event-loop-blocking/node/pass.sh` and `pass-gc-rerun.sh`, 65 runs, one at a time under the lab lock, all exit 0, load gate (one-minute load under 3.0) reached for every run, one-minute load 1.79 to 2.98 at the start of the runs (at most 3.52 at their end). Builds: Node.js 24.22.1 in `node:24.22.1-bookworm-slim` (V8 13.6.233.17, libuv 1.52.1, linux arm64); Node.js 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1 arm64. 3 repetitions per timing case; API presence once per build.
- **Measured, Bun and Deno** (Phase 2, 2026-12-03 00:57 to 01:10): `bun-deno/pass.sh`, 109 runs, all exit 0; load gate reached in 108 of 109; one-minute load 1.85 to 4.31. Builds: Bun 1.4.5+a7733435c (`oven/bun:1.4.5`), Deno 2.9.8 (`denoland/deno:alpine-2.9.8`, V8 15.0.245.2-rusty), Node.js 24.22.1 as reference; OrbStack VM, kernel 7.2.12, 8 vCPUs, `--network none`.
- **Measured, browsers** (Phase 2, 2026-12-03): headless Chrome 158.0.8127.108 and Edge 158.0.4370.45 03:42 to 08:07 (one support run re-run 09:51); windowed Chrome (focused tab, visible window) and WebKit (Playwright build 2311, WebKit 625.1.21, visible window) 09:41 to 09:47; Firefox 161.0.1 headless and visible window 09:59 to 10:04 (a first attempt on Firefox 161.0 hung in its updater and is not evidence). One-minute load 1.65 to 3.87 for every timing run quoted (before and after each run); the load gate was missed by two support runs (3.32 to 5.87), which give only clock steps and API presence, and by the visible-window Firefox calibration (3.14 at its start, 2.75 at its end), quoted only for its idle floor and heartbeat p99. Firefox runs set `privacy.reduceTimerPrecision=false` (20 µs clock) except the two default-prefs runs.
- **Measured, Windows x64** (second lab, 2026-12-03 14:17 to 15:28, tracker T-168; `research/javascript/event-loop-blocking/windows/RESULTS.md` and its raw outputs): Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 logical CPUs), 31.8 GB, mains power. Builds: Node.js 24.22.1 natively for every timing case (22.23.4 and 25.7.0 for API presence), Bun 1.4.5+a7733435c and Deno 2.9.8 natively; the same three in Docker Desktop 4.96.3's WSL2 VM (kernel 6.18.58.1-microsoft-standard-WSL2, 12 vCPUs, linux amd64 images pinned by digest); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless. CPU gate instead of the load gate: each run started only when total CPU use over 2 s was below 20 %; 389 runs over all areas, 126 timing cases run 3 times and 11 API-presence and support checks once (155 of them for this doc: Node.js 24, Bun and Deno 96, browsers 35, the 11 single runs among them), all exit 0, every gate reached on the first try (4.7 to 19.9 % before a run). 3 runs per timing case. Not measured there: WebKit (it ran later the same day, next item), visible browser windows (except WebKit's), the per-iteration histogram calibration, GC observation, the watchdog, `--report-on-signal`, CPU profiles, traces, tokio metrics, OpenTelemetry and per-thread names; Windows' documented timer interval and the cause of Bun's finer sleeps were not checked.
- **Measured, WebKit on Windows x64** (the same PC, 2026-12-03 18:23 to 18:47; `RESULTS.md` §9 and its raw outputs): Playwright's WebKit build 2311 (playwright-core 1.61.1, which lists it as WebKit 26.5), started as WebKit's own `Playwright.exe` with a throwaway profile in a visible window; 12 runs for this doc (support, calibration, `MessageChannel` calibration, worker; 3 each), all exit 0, every CPU gate reached on the first try (6.0 to 13.4 % before a run); before and after each run the session was unlocked, the display on, and the page visible and focused. No trace or profile was taken.
- **Functional checks, not timing runs:** `node/snippets/meters.mjs`, `gc.mjs` and `watchdog-min.mjs` (container and macOS, 2026-12-03, outputs in `node/snippets/check-*.txt`); `bun-deno/snippets/heartbeat.mjs` and `watchdog-worker.mjs` (Bun, Deno and Node.js, 2026-12-03 01:32). The browser code in §4 is excerpted from lab scripts that ran in every Phase 2 run, not run on its own.
- **Read on 2026-12-02 and 2026-12-03:** Node.js source at v24.22.1 (and `src/node_perf.cc` at v14.21.3) and the v24.22.1 docs; libuv at v1.52.1 and docs.libuv.org; Bun at bun-v1.4.5; Deno at v2.9.8, tokio-eld 0.3.0 and tokio 1.47.1 on docs.rs, docs.deno.com; Chromium at tag 158.0.8127.108; Firefox at FIREFOX_161_0_RELEASE; WebKit's `Source/WTF/wtf/win/RunLoopWin.cpp` at WebKit-7625.1.29 (2026-12-03; Playwright's patched build 2311 was not read); Microsoft's `timeBeginPeriod` reference (2026-12-03); the Long Tasks, Long Animation Frames, Event Timing, High Resolution Time, HTML, Prioritized Task Scheduling, WebDriver and WebDriver BiDi specifications; OpenTelemetry semantic conventions v1.45.0, `@opentelemetry/instrumentation-runtime-node` 0.38.0, `@fastify/under-pressure` 9.2.2; MDN compatibility tables and web.dev's INP article.
- **Preliminary runs** (Phase 1, the night of 2026-12-02 to 2026-12-03 before the pass, one run per case on a machine shared by five lab agents, one-minute load 2.6 to 12.3, in `research/javascript/event-loop-blocking/*/prelim/` and summarized in each area's `findings.md`). Quoted here only where Phase 2 has no run, labelled preliminary. Where they differ notably from Phase 2, both stay on record: (1) Node.js `--cpu-prof` spacing in the container at the default 1000 µs: 1.07 ms in Phase 1 under load, 2.5 to 2.9 ms in Phase 2 on a quiet machine, consistent with the load-dependent floor; (2) Node.js forced full GC of ~300 MB: 58 to 149 ms in Phase 1 (load 6.7 to 7.2), 58 to 80 ms in Phase 2; (3) the container's 10 ms sleeps: 11.9 ms in Phase 1, 13.0 to 13.65 ms in Phase 2 (Node.js, Bun and Deno), so "a strict 3 ms grid" was too neat; (4) Node.js idle histogram p50 at R = 10 ms: 12.2 ms (container) and 11.0 ms (macOS) in Phase 1, 13.4 to 13.9 and 12.0 ms in Phase 2; (5) Deno's `monitorEventLoopDelay` at R = 1 caught 3 of 4 blocks in Phase 1 and 1 of 12 in Phase 2, and its per-callback counts were 0/5 (`setTimeout`), 2/5 (`setInterval`), 0/5 (fs) and 3/5 (HTTP handler) in Phase 1 against 8/15, 9/15, 1/15 and 12/15 in Phase 2; the conclusion "do not alert on it" holds in both; (6) Deno's profile Markdown report: 496 ms in one Phase 1 run, 248 to 304 ms in Phase 2; (7) Chrome's 50 ms rAF block got a `longtask` in 3 of 3 Phase 1 runs and 2 of 3 Phase 2 runs; (8) Firefox's main thread beside a busy worker: unrelated 23 to 30 ms gaps in 4 of 5 Phase 1 runs (161.0, load 2.8 to 8.8), a main heartbeat max of 5.0 to 14.0 ms in 3 of 3 Phase 2 runs (161.0.1, load 2.34 to 2.64), so that pitfall was dropped; (9) Firefox's 50 ms keydown: 56 ms (once 48) in Phase 1, 48 ms headless and 56 ms in the visible window in Phase 2, all within the 8 ms step; (10) the shared heartbeat lost a block that ended just before `stop()` until `lib/probe.mjs` began recording the open gap; the Phase 2 runs use the fixed probe.
- **Not checked:** bare-metal Linux (the Linux runs were containers in two VMs: arm64 in OrbStack on macOS, amd64 in WSL2 on Windows; Windows x64 itself was measured, see above) ⚠️ unverified; why macOS sleeps of 2 ms or more overshoot ⚠️ unverified; where Deno's extra millisecond in `setTimeout(fn, 1)` comes from with a busy CPU ⚠️ unverified; whether `DENO_TOKIO_METRICS` is a supported interface ⚠️ unverified; a Node.js watchdog pause during a long native call, and a watchdog that dies between pause and resume ⚠️ unverified; Bun's `node:http` client path ⚠️ unverified; whether Chrome's busy loop ends under 50 ms on Chrome's own clock (the 50 ms coin toss) ⚠️ unverified; whether the extra Event Timing presentation time in a visible Chrome window is the display pipeline, and why the visible Firefox window adds none ⚠️ unverified; whether V8 inlined `busyWait` into `slowClickWork` ⚠️ unverified; whether WebKit's 8 ms floor comes from focus or WebKit's timer policy ⚠️ unverified; whether WebKit on Windows never asks for a finer system tick (only `RunLoopWin.cpp` was read, not how page timers reach it) ⚠️ unverified; why WebKit's `MessageChannel` heartbeat delivered 11 to 12 times fewer messages on Windows than on macOS, and why its rAF ran at about 60 Hz on a 144 Hz display ⚠️ unverified; opening the saved Chrome trace in DevTools ⚠️ unverified; the `web-vitals` attribution build (no package downloads allowed) ⚠️ unverified.

## References

- Lab, Node.js: `research/javascript/event-loop-blocking/node/` (scripts, `pass.sh`, `pass-gc-rerun.sh`, outputs in `out/`, runnable snippets in `snippets/` with their check output), Phase 2 pass of 2026-12-03 00:46 to 00:57 (GC lines re-run 01:29 to 01:30), Node.js 24.22.1 in `node:24.22.1-bookworm-slim` (V8 13.6.233.17, libuv 1.52.1, linux arm64, OrbStack VM, 8 vCPUs) and Node.js 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1 arm64 (Apple M2), one run at a time, load gate reached for every run, one-minute load 1.79 to 2.98 at the start of the runs. Rank 1 (primary measurement). Backs: every ✅[^n-lab]. [^n-lab]
- Lab, Node.js, preliminary: the same folder, `prelim/` (Phase 1, 2026-12-03 00:01 to 00:25, one run per case, one-minute load 2.6 to 12.3); quoted only where Phase 2 has no run: the spinning-worker floor test and the macOS CPU-profile spacing. Rank 1 (primary measurement). Backs: §3 floor under load; §4 macOS profile spacing. [^n-prelim]
- Lab, Bun and Deno: `research/javascript/event-loop-blocking/bun-deno/` (scripts, `pass.sh`, outputs in `out/`, profiles in `out/profiles/`, snippets in `snippets/`), Phase 2 pass of 2026-12-03 00:57 to 01:10; Bun 1.4.5+a7733435c (`oven/bun:1.4.5`, JavaScriptCore, linux arm64), Deno 2.9.8 (`denoland/deno:alpine-2.9.8`, V8 15.0.245.2-rusty), Node.js 24.22.1 (`node:24.22.1-bookworm-slim`) as reference; OrbStack Linux VM, kernel 7.2.12, 8 vCPUs, Apple M2, `--network none`; 109 runs, one at a time, all exit 0; one-minute load 1.85 to 4.31, load gate reached in 108 of 109; snippet check of 2026-12-03 01:32 (correctness only). Rank 1 (primary measurement). Backs: every ✅[^bd-lab]. [^bd-lab]
- Lab, Bun and Deno, preliminary: the same folder, `prelim/` (Phase 1, 2026-12-02 23:58 to 2026-12-03 00:35, one run each, one-minute load 2.7 to 6.9); quoted only for cases with no Phase 2 run: `resolution: 0` (not a timing case), `--v8-flags=--prof`, help texts, Bun's inspector without `Debugger.setBreakpointsActive`, Bun's double `.cpuprofile` suffix. Rank 1 (primary measurement). Backs: §3, §4, §5 and §6 where labelled preliminary. [^bd-prelim]
- Lab, browsers: `research/javascript/event-loop-blocking/browser/` (page scripts, `input-run.mjs`, `pass.sh`, outputs in `out/`, traces in `big/`), Phase 2 pass of 2026-12-03: headless Chrome 158.0.8127.108 and Edge 158.0.4370.45 03:42 to 08:07 (support-chrome-1 re-run 09:51); windowed Chrome (focused tab and visible window) and WebKit (Playwright build 2311, WebKit 625.1.21, visible window) 09:41 to 09:47; Firefox 161.0.1, headless and visible window, 09:59 to 10:04. macOS 26.1, Apple M2; one run at a time under the lab lock; one-minute load 1.65 to 3.87 for every timing run quoted (before and after each run); load gate missed by two support runs (3.32 to 5.87; clock steps and API presence only) and by the visible-window Firefox calibration (3.14 to 2.75; idle floor and heartbeat p99 only). Firefox runs set `privacy.reduceTimerPrecision=false` (20 µs clock), except the two default-prefs runs. Rank 1 (primary measurement). Backs: every ✅[^br-lab]. [^br-lab]
- Lab, Windows: `research/javascript/event-loop-blocking/windows/` (`RESULTS.md`, `pass.ps1`, `pass.log`, `pass-conditions.txt`, the ported tools in `tools/`, raw outputs in `node/`, `bun-deno/` and `browser/` as `out.tar.gz`), second lab of 2026-12-03 14:17 to 15:28 on Windows 11 Pro x64 (Intel Core i7-10750H, 6 cores, 12 logical CPUs): Node.js 24.22.1 (22.23.4 and 25.7.0 for API presence), Bun 1.4.5 and Deno 2.9.8 natively and in Docker Desktop's WSL2 VM (linux amd64, 12 vCPUs); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless (`privacy.reduceTimerPrecision=false` except the default-prefs run). One run at a time, 3 runs per timing case, each started below 20 % total CPU (389 runs over all areas: 126 timing cases × 3 and 11 single API-presence and support checks; none above the gate, all exit 0). WebKit part, 18:23 to 18:47: Playwright's WebKit build 2311 (playwright-core 1.61.1) in a visible window (`tools/browser-run.mjs`) and headless through Playwright (`tools/wk-run.mjs`), 87 runs over all areas (12 for this doc), all exit 0, each started below 20 % total CPU (§9 of `RESULTS.md`). Rank 1. Primary measurement. Backs: every ✅[^lab-win]. [^lab-win]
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
- [Semantic conventions for Node.js runtime metrics (v1.45.0)](https://github.com/open-telemetry/semantic-conventions/blob/v1.45.0/docs/runtime/nodejs-metrics.md) — OpenTelemetry, 2026. Rank 1. Tier B: the project's own specification. Backs: §5 metric names; §6 no threshold. [^n-otel-semconv]
- [instrumentation-runtime-node 0.38.0: eventLoopDelayCollector.ts](https://github.com/open-telemetry/opentelemetry-js-contrib/blob/instrumentation-runtime-node-v0.38.0/packages/instrumentation-runtime-node/src/metrics/eventLoopDelayCollector.ts) — OpenTelemetry, 2026. Rank 1. Tier B: the project's own source. Backs: §5 implementation; §6 raw values. [^n-otel-js]
- [under-pressure 9.2.2: index.js](https://github.com/fastify/under-pressure/blob/v9.2.2/index.js) — Fastify project, 2026. Rank 1. Tier B: the project's own source and README. Backs: §6 `mean − resolution` (line 169), defaults 0 (README line 83). [^n-under-pressure]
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
- [CPU profiling](https://docs.deno.com/runtime/fundamentals/cpu_profiling/) — Deno project, living (read 2026-12-03). Rank 1. Tier B: the project's own docs. Backs: §2, §3, §5 `--cpu-prof` flags, default interval 1000 µs. [^bd-deno-cpuprof]
- [Long Tasks API](https://wicg.github.io/longtasks/) — WICG (Web Platform Incubator Community Group), Draft Community Group Report 2026-11-23. Rank 1. Backs: §3 long tasks (definition "exceeds 50ms", report step "less than … 50 ms", attribution name "unknown"); §5; §6. [^br-longtasks]
- [Long Animation Frames API](https://w3c.github.io/long-animation-frames/) — W3C Editor's Draft, 2026-10-20. Rank 1. Backs: §2; §3 LoAF (definition, no-render frames, blockingDuration, scripts > 5 ms, invoker types, forcedStyleAndLayoutDuration); §5; §6. [^br-loaf-spec]
- [Event Timing API](https://w3c.github.io/event-timing/) — W3C Editor's Draft, 2026-11-13. Rank 1. Backs: §3 trusted only, 16/104 ms thresholds, 8 ms rounding; §5; §6. [^br-event-timing]
- [High Resolution Time](https://w3c.github.io/hr-time/#dfn-coarsen-time) — W3C Editor's Draft, 2026-11-06. Rank 1. Backs: §3 clock resolution; §5. [^br-hrtime]
- [HTML Standard: event loops](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model) — WHATWG, living. Rank 1. Backs: §1 task, microtask checkpoint, update the rendering; §2; §5. [^br-html-loop]
- [HTML Standard: timers](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timer-initialisation-steps) — WHATWG, living. Rank 1. Backs: §2, §3 the 4 ms clamp; §5. [^br-html-timers]
- [Prioritized Task Scheduling](https://wicg.github.io/scheduling-apis/) — WICG Draft Community Group Report, 2025-05-30. Rank 1. Backs: §3 yield continuation priority. [^br-sched-api]
- [animation_frame_timing_monitor.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/frame/animation_frame_timing_monitor.cc#40) — The Chromium Authors, 2026. Rank 1. The project's own source. Backs: §2; §3 thresholds 50/50/5 ms (lines 40–42), `>=` tests (lines 216, 444, 895), blocking computation (lines 223–225); §5; §6. [^br-cr-loaf-monitor]
- [runtime_enabled_features.json5 at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/runtime_enabled_features.json5#4282) — The Chromium Authors, 2026. Rank 1. Backs: §3 `LongTaskFromLongAnimationFrame` stable (line 4304), `LongAnimationFrameWorker` test (line 4282); §6. [^br-cr-features]
- [performance_observer.h and .cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/timing/performance_observer.h#42) — The Chromium Authors, 2026. Rank 1. Backs: §3 `kDefaultDurationThreshold = 104` (.h line 42), `std::max(16.0, …)` (.cc line 299). [^br-cr-perfobs]
- [window_performance.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/timing/window_performance.cc#1258) — The Chromium Authors, 2026. Rank 1. Backs: §2, §3 rounding to 8 ms before the 104 ms test (lines 1258–1263, 1308), end time from presentation feedback (lines 905–906); §4; §6. [^br-cr-winperf]
- [main_thread_scheduler_impl.h at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/main_thread/main_thread_scheduler_impl.h#113) — The Chromium Authors, 2026. Rank 1. Backs: §3 rendering starvation threshold 100 ms (lines 113–119). [^br-cr-mtsched]
- [frame_scheduler_impl.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/main_thread/frame_scheduler_impl.cc#1174) — The Chromium Authors, 2026. Rank 1. Backs: §3 continuation and normal priorities (lines 1174–1176, 1232), input at highest priority (lines 1206–1207). [^br-cr-framesched]
- [task_priority.h at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/common/task_priority.h#14) — The Chromium Authors, 2026. Rank 1. Backs: §3 `kHighestPriority = 1`, `kNormalPriorityContinuation = 6`, `kNormalPriority = 7` (lines 17, 22, 23). [^br-cr-taskprio]
- [Long Animation Frames API (Chrome)](https://developer.chrome.com/docs/web-platform/long-animation-frames) — Chrome for Developers (Google), 2024, updated 2024-10-14. Rank 1. Chrome's own documentation, for Chrome's behaviour. Backs: §2 shipped in Chrome 123; §3 frames without rendering. [^br-loaf-chrome]
- [web-vitals](https://github.com/GoogleChrome/web-vitals#attribution-build) — GoogleChrome (the library's own repository), v6.2.3, 2026. Rank 1. Backs: §4 attribution build and its LoAF entries. [^br-webvitals]
- [WebDriver](https://w3c.github.io/webdriver/#dfn-perform-implementation-specific-action-dispatch-steps) — W3C Browser Testing and Tools Working Group, Editor's Draft 2026-11-26. Rank 1. Backs: §4 WebDriver actions are trusted. [^br-webdriver]
- [WebDriver BiDi: input.performActions](https://w3c.github.io/webdriver-bidi/#command-input-performActions) — W3C Browser Testing and Tools Working Group, Editor's Draft 2026-11-26. Rank 1. Backs: §4 the Firefox input path. [^br-bidi]
- [Chrome DevTools Protocol: Input.dispatchMouseEvent](https://chromedevtools.github.io/devtools-protocol/tot/Input/#method-dispatchMouseEvent) — ChromeDevTools, living. Rank 1. Backs: §4 the Chrome and Edge input path. [^br-cdp-input]
- [Chrome DevTools Protocol: Tracing.start](https://chromedevtools.github.io/devtools-protocol/tot/Tracing/#method-start) — ChromeDevTools, living. Rank 1. Backs: §4 trace recording. [^br-cdp-tracing]
- [PerformanceObserver.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceObserver.cpp#L135) — Mozilla, 2026. Rank 1. The project's own source. Backs: §2 no `longtask`, no `long-animation-frame` (lines 129, 135). [^br-ff-perfobs]
- [PerformanceEventTiming.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceEventTiming.cpp#L150) — Mozilla, 2026. Rank 1. Backs: §3 untrusted events dropped (line 79), threshold compared with the raw duration (line 150); §6. [^br-ff-eventtiming]
- [PerformanceMainThread.h at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceMainThread.h#L139) — Mozilla, 2026. Rank 1. Backs: §3 Firefox's 104 and 16 ms (lines 139–140). [^br-ff-perfmain]
- [StaticPrefList.yaml at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/modules/libpref/init/StaticPrefList.yaml#L18637) — Mozilla, 2026. Rank 1. Backs: §3 the 20 µs unconditional clamp (lines 18637–18644) and the 1000 µs default precision (line 18729). [^br-ff-prefs]
- [nsRFPService.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/toolkit/components/resistfingerprinting/nsRFPService.cpp#L894) — Mozilla, 2026. Rank 1. Backs: §3, §5 cross-origin-isolated pages get 20 µs (lines 894–897). [^br-ff-rfp]
- [`RunLoopWin.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WTF/wtf/win/RunLoopWin.cpp#L76-L105) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: §3 native Windows and §6 the WebKit floor: the Windows run loop waits with `MsgWaitForMultipleObjectsEx` (L89) for a timeout in whole milliseconds (L93–105); the file has no `timeBeginPeriod` or `SetTimer` call. [^br-wk-runloopwin]
- [timeBeginPeriod function (timeapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/timeapi/nf-timeapi-timebeginperiod) — Microsoft, living. Rank 1. Backs: §3 native Windows: a process that has not called it gets no guarantee of more than the default system resolution (Remarks). [^br-ms-timebeginperiod]
- [PerformanceLongTaskTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: §2 support. [^br-mdn-longtask]
- [PerformanceLongAnimationFrameTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: §2 support. [^br-mdn-loaf]
- [PerformanceEventTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: §2 support (Chrome 76, Firefox 89, Safari 26.2). [^br-mdn-event]
- [Scheduler.yield(): browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: §2 support. [^br-mdn-yield]
- [Introducing Riptide: WebKit's Retreating Wavefront Concurrent Garbage Collector](https://webkit.org/blog/7122/introducing-riptide-webkits-retreating-wavefront-concurrent-garbage-collector/) — WebKit project blog, 2017. Rank 4. Tier B: project engineering blog. Backs: §2, §3 concurrent, parallel marking in JavaScriptCore. [^bd-riptide]
- [Interaction to Next Paint (INP)](https://web.dev/articles/inp) — web.dev (Google), 2022, updated 2025-09-02. Rank 4. Backs: §3 the INP definition. [^br-inp]

## Related

- [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md) — the companion deep dive: does downloading a file block the main thread, per runtime and browser, measured with the meters of this doc
- [index.md](index.md) — the event-loop-blocking subtopic and its typed docs
- [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md) — thread-pool saturation (`JN-E1`), microtask starvation and `setImmediate` yielding (`JN-E3`), `*Sync` calls in handlers (`JN-E6`)
- [browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md) — long tasks and `scheduler.yield` (`JB-R7`), `isInputPending` (`JB-R8`), input-to-paint time and INP (`JB-R9`)
- [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md) — moving CPU work to a worker (`JN-W1`), transferring buffers
- [nodejs-streams-buffers-and-io.md](../../javascript/best-practices/nodejs-streams-buffers-and-io.md) — backpressure, joining buffers once
- [measuring-performance.md](../../javascript/best-practices/measuring-performance.md) — counting before timing (`JE-M5`), headless Chrome and background tabs (`JE-M13`), reading heap and buffer memory
- [memory-and-garbage-collection.md](../../javascript/best-practices/memory-and-garbage-collection.md) — allocation habits behind GC pauses
- [node-services-deep-dive.md](../../javascript/node/node-services-deep-dive.md) — the Node.js runtime model in services, a 200 ms block delaying a health check
- [blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md) — the same problem in other languages' async runtimes
- [event-loop-and-scheduling.md](../../bun/internals/event-loop-and-scheduling.md) — Bun's event loop
- [runtime-architecture.md](../../deno/internals/runtime-architecture.md) — Deno's runtime architecture
- [io-multiplexing-epoll-io-uring.md](../../linux/networking/io-multiplexing-epoll-io-uring.md) — epoll and io_uring under libuv and tokio
