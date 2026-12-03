# Findings, area `bun-deno` (W2): detecting and measuring event-loop blocking in Bun 1.4.5 and Deno 2.9.8

Phase 1, 2026-12-03; saved by the coordinator from W2's report (the harness asks subagents to return findings as text).

**Runtimes and machine.**
- `oven/bun:1.4.5`: Bun 1.4.5+a7733435c, JavaScriptCore, linux arm64.
- `denoland/deno:alpine-2.9.8`: Deno 2.9.8, V8 15.0.245.2-rusty, linux aarch64.
- Both ran in OrbStack's Linux VM (kernel 7.2.12-orbstack, 8 CPUs) on an Apple M2, with `--network none`.
- Node.js 24.22.1 (`node:24.22.1-bookworm-slim`) ran some scripts as a reference.

**All lab numbers are preliminary.** Each case ran once, while four other agents shared the machine; the 1-minute load average was 2.8 to 6.9. Phase 2 (`pass.sh`) runs each case 3 times. In `prelim/*.out`, "uptime before" was logged *before* waiting for the lab lock and "uptime after" right after the run.

**Abbreviations.**
- ELU = event-loop utilization (share of time the loop was busy rather than waiting).
- mELD = `perf_hooks.monitorEventLoopDelay()`.
- GC = garbage collection; JS = JavaScript; CPU = central processing unit; VM = virtual machine.
- OTel / OTLP = OpenTelemetry / OpenTelemetry Protocol; CDP = Chrome DevTools Protocol.
- HDR histogram = High Dynamic Range histogram (about 3 significant digits over a huge value range).

## 1. Answers

**A1. Probe calibration (blocks of 5, 20, 50, 100 and 250 ms; heartbeat at 1 and 10 ms).** Evidence: l1.
- In both runtimes, every block of 20 ms or more appears as one gap of the block + 0.07 to 3.2 ms (1 ms heartbeat) or + 0.1 to 10.1 ms (10 ms heartbeat).
- A 5 ms block is not resolved: its gap (8.7 to 12.8 ms) is no larger than the noise gaps in the same window (6.9 to 18.6 ms).
- Gap floor p50: 3.0 ms at a 1 ms interval, 11.8 to 12.3 ms at 10 ms.

**A2a. mELD in Bun.** Evidence: l2, l3, l4, l5, s3, s4, s5, s26.
- Present and working, but it records only `actual interval − resolution`, and only when that is positive. So `max` under-reports a block by up to `resolution`:

  | Resolution | 20 ms block | 100 ms block |
  |---|---|---|
  | 1 | – | 99.1 |
  | 10 | – | 94.7 (l2), 85.5 (l4) |
  | 20 | 4.9 (missed) | 82.8 |

- Node.js records the whole interval: a 100 ms block gives 105.05 at resolution 10.
- `min` and `p50` are 0.03 to 2.3 ms in Bun and 10.5 ms in Node.js.
- One module-level histogram: a second call returns the same object and changes the resolution that the next `enable()` uses.
- A block before the first tick after `enable()` is never recorded.
- `resolution: 0` throws `RangeError ERR_OUT_OF_RANGE`.

**A2b. mELD in Deno.** Evidence: l2, l3, l5, s16 to s20, s27.
- Present, with plausible-looking numbers, but it misses most blocks:
  - at resolutions 10 and 20, the max was 2.5 ms or less (mostly 0.1 ms or less) for every block from 5 to 250 ms;
  - at resolution 1 it caught 20, 50 and 250 ms but missed 100 ms.
- By where the block ran (resolution 10, 50 ms block, 5 windows each):

  | Source | Caught |
  |---|---|
  | `setTimeout`, `setImmediate`, `fs.readFile`, worker message | 0/5 |
  | `setInterval` | 2/5 |
  | HTTP handler | 3/5 |
  | after `await fetch()` | 5/5 |

- Cause: the `tokio-eld` crate takes the clock after each interval tick, calls `yield_now()`, and records the time until it is polled again. It never measures how late the tick fired.
- `resolution: 0` crashes the process (Rust panic, exit 1).

**A2c. `performance.eventLoopUtilization()`.** Evidence: l4, s1, s2, s16.
- In both runtimes it exists only after `node:perf_hooks` is imported and always returns `{ idle: 0, active: 0, utilization: 0 }` (hard-coded stubs).
- Node.js gives 0.326 for a 100 ms block in a window of about 309 ms.
- Worker variant:
  - Bun prints `NotImplementedError: worker_threads.Worker.performance is not yet implemented in Bun.` and returns zeros;
  - Deno returns zeros silently;
  - Node.js gives 0.506.

**A2d. `PerformanceObserver` `gc` entries.** Evidence: l4, s1, s16.
- Bun: `gc` is not in `supportedEntryTypes`, and observing gives 0 entries (documented as never emitted).
- Deno: `gc` is listed, `observe()` accepts it, and 0 entries arrive after a forced GC.
- Node.js: 8 entries.

**A2e. Other APIs.** Evidence: l4, s1.
- `process.cpuUsage()` works in both. A 100 ms busy wait gives user 99,976 µs (Bun), 102,154 µs (Deno) and 106,843 µs (Node.js); it counts all threads.
- `setImmediate`: 1,000 chained immediates cost 0.001 ms each in Bun and 0.003 ms in Deno. Scheduled from a timer callback, it runs before a 0 ms timer.
- `createHistogram().recordDelta()` works: 20.0 ms for a 20 ms block.
- `process.resourceUsage`, `process.memoryUsage`, `process.hrtime.bigint`, `v8.getHeapStatistics` and `performance.timerify` exist.
- `performance.nodeTiming` is a placeholder: Bun gives `idleTime` 1 and `loopStart` 1; Deno gives `{}`.

**A3a. Profiling in Bun.** Evidence: l8, l11, l7, l15, s11, s12, s13.
- `bun --cpu-prof [--cpu-prof-md] [--cpu-prof-interval=µs] [--cpu-prof-dir] [--cpu-prof-name]` works headless in a container and puts the culprit first.
- The `.cpuprofile` has no idle samples, so idle time is charged to neighbouring samples:
  - the Markdown report gives the 300 ms culprit 410.8 ms, and a one-sample `stringify` 204 ms;
  - the sampling period followed the VM's wake-up time: 287 samples in one run, 101 in another, for the same 300 ms.
- Read it with deltas capped at twice the median (`selfMsCapped`: 301.7 ms).
- `--cpu-prof-name=x.cpuprofile` writes `x.cpuprofile.cpuprofile`.
- `BUN_JSC_logGC=1` (a JavaScriptCore option through Bun's `BUN_JSC_` prefix) logs every collection with `cycle … ms`.
- `--inspect` (WebKit Inspector Protocol) with `Debugger.pause` during a 3 s busy loop:
  - the reply arrived only when the loop ended;
  - with `Debugger.setBreakpointsActive` it paused at the next statement after the block (`PauseOnNextStatement`, frame `(anonymous)`), never inside the culprit;
  - without it, it did not pause at all.

**A3b. Profiling in Deno.** Evidence: l8, l9, l7, l11, l15, s25.
- The `--cpu-prof*` flags work headless, although `deno run --help` lists none of them (0 matches).
- The profile has `(idle)` samples. The culprit had 496 samples but 292.5 ms by time deltas; the median delta was 0.028 ms, so V8 timestamps come in bunches.
- The Markdown report shows 496 ms for a 300 ms block: read the time deltas, not samples × interval.
- `--v8-flags=--prof` writes `isolate-*-v8.log`, but Deno has no `--prof-process`, and Node 24's tick processor cannot read V8 15.0 logs (96 of 113 ticks unaccounted).
- `--v8-flags=--trace-gc` prints one line per GC with its pause. A forced full GC printed `79.89 / 0.00 ms`; the heartbeat saw 80.73 ms.
- `--inspect` plus `Debugger.pause` from another process interrupts the busy loop: paused 1 ms after the request, stack `checksumAll > handleReport > (anonymous) > invokeCallback > cb`.

**A3c. Watchdog thread.** Evidence: l10.
- A worker polling a shared `Atomics` counter detects a 300 ms stall in every runtime: after 51 ms (Bun), 60 ms (Deno) and 57 ms (Node.js), measuring it as 305, 301 and 306 ms.
- Reading the main thread's stack from that worker works only in Node.js (`connectToMainThread` + `Debugger.pause` → `checksumAll`).
- Deno: `Error: connectToMainThread not supported`.
- Bun: `connectToMainThread()` returns, but `Debugger.enable` fails with `-32000 … requires an active inspector (call inspector.open() first)`, even after `inspector.open()` on the main thread.

**A3d. Built-in production metrics.** Evidence: l13, l14, s24, s14.
- Deno OTel (`OTEL_DENO=true`) exports `v8js.gc.duration` (buckets 0.01, 0.1, 1 and 10 s), `v8js.memory.*` and `http.server.*`. It has no event-loop metric: three 200 ms blocks left no trace.
- Undocumented `DENO_TOKIO_METRICS=1` (interval `DENO_TOKIO_METRICS_INTERVAL`) prints tokio `RuntimeMetrics` to stderr.
  - `total_busy_duration` / `elapsed` per interval works as a utilization figure for the JS thread.
  - With 500 ms intervals it read 202.8 ms for the 200 ms block and 100.9 ms for the 100 ms block, against 0.35 to 1.9 ms when idle.
- Bun has no built-in event-loop metrics export.

**A4. Architecture.** Evidence: l12, s6 to s10, s14, s15, s22, s23, s28.
- **Bun:**
  - One JS thread (`bun`) runs JavaScript, the timers and the uSockets loop (servers, plus the `node:net` and `node:http` clients).
  - `fetch()` runs on a separate `HTTP Client` thread with its own loop: socket, TLS and HTTP parsing. It is started on first use, copies each chunk into a per-request buffer, and posts one task to the JS thread.
  - Async `fs` runs on the `Bun Pool N` work pool.
  - JavaScriptCore runs GC marking on `HeapHelper` threads and JIT compilation on `JITWorker` threads.
- **Deno:**
  - One JS thread (`deno`) runs V8 and the tokio current-thread runtime, so socket reads, HTTP parsing and rustls decryption for `fetch` and `Deno.serve` are polled on the JS thread.
  - `fs` uses tokio's blocking pool (`tokio-runtime-w`, at most 32 threads).
  - 4 `V8 DefaultWorke` threads run background GC and compilation.
- 256 MiB `fetch()` with a discarding reader:
  - Bun: main thread 45.7 ms CPU plus `HTTP Client` 34.8 ms;
  - Deno: main thread 114.7 ms and no other network thread.

**A5. Timer granularity (gap floor).** Evidence: l6, s21, s22.
- `setTimeout(fn, 1)` chained has a p50 of 3.0 ms in Bun, Deno and Node.js. `Atomics.wait(1 ms)` also takes 3.0 ms, so the floor is below the runtimes.
- It is the VM waking an idle CPU: pinned to one CPU with a spinning worker on that CPU, both drop to 1.053 ms. A spinner on another CPU does not help.
- Deno's timers are tokio sleeps (1 ms granularity by design).
- `setImmediate` and `MessageChannel` turns take 1 to 11 µs, so the floor comes from sleeping, not from the loop.
- Consequence for a heartbeat in a container: trust only blocks of about 20 ms or more.

## 2. Sources

All URLs went through `classify-source.mjs` on 2026-12-03. Line numbers refer to the pinned tag.

| Id | URL | Publisher, year | Rank | Exact quote (2 sentences at most) | Backs |
|---|---|---|---|---|---|
| s1 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/nodejs-compat.mdx | Oven, 2026 | 1 (A) | L132: "Bun never emits `gc`, `dns` or `resource` entries. `eventLoopUtilization()` always returns zeros, and `performance.nodeTiming` holds placeholder values." L164: "`worker.performance.eventLoopUtilization()` is a stub." | A2 |
| s2 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/perf_hooks.ts | Oven, 2026 | 1 (A) | L119–124: `function eventLoopUtilization(_utilization1, _utilization2) { return { idle: 0, active: 0, utilization: 0, };` | A2c |
| s3 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/internal/perf_hooks/monitorEventLoopDelay.ts | Oven, 2026 | 1 (A) | L57: `validateInteger(resolutionOption, "options.resolution", 1);` L61: `if (!eventLoopDelayHistogram) {` (one module-level histogram, returned at L68) | A2a |
| s4 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/timer/mod.rs | Oven, 2026 | 1 (A) | L447–453: `if self.last_fire_ns > 0 { let expected_ns = u64::from(self.resolution_ms) * 1_000_000; … if actual_ns > expected_ns { let delay_ns = … actual_ns.saturating_sub(expected_ns)` | A2a |
| s5 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/JSNodePerformanceHooksHistogramPrototype.cpp | Oven, 2026 | 1 (A) | L475–476: "// Reset histogram data on enable" `histogram->reset();` L512: `if (!histogram \|\| delay_ns <= 0) return;` (L441–444: HDR range 1 ns to 1 h, 3 figures) | A2a |
| s6 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPThread.rs | Oven, 2026 | 1 (A) | L1240: `.spawn(move \|\| on_start(opts_copy));` L1270: `Output::Source::configure_named_thread(bun_core::zstr!("HTTP Client"));` (own loop: L1291 `mini_event_loop::init_global`) | A4 |
| s7 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/fetch/FetchTasklet.rs | Oven, 2026 | 1 (A) | L2552: "Called from HTTP thread. Handles HTTP events received from socket." L1023–1024: "HTTP thread `callback()` writes N bytes to the buffer and enqueues this onProgressUpdate task (under mutex)." | A4 (L2663 `scheduled.write(chunk)`, L2700 `.post(ct)`) |
| s8 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/threading/ThreadPool.rs + …/work_pool.rs | Oven, 2026 | 1 (A) | ThreadPool.rs L229: `name: "Bun Pool",`; work_pool.rs L138: `max_threads: u32::from(bun_core::get_thread_count()),` | A4 |
| s9 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/event_loop/README.md | Oven, 2026 | 1 (A) | L26: "Thread-safe queue for tasks enqueued from worker threads or async operations. These are moved to the main task queue before processing." | A4 |
| s10 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/_http_client.ts | Oven, 2026 | 1 (A) | L2–3: "This is a port of Node.js's lib/_http_client.js built on top of node:net / node:tls sockets and the llhttp HTTPParser binding" | A4 (W4) |
| s11 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/project/benchmarking.mdx | Oven, 2026 | 1 (A) | L226: "`--cpu-prof` writes a `.cpuprofile` file you can open in Chrome DevTools (Performance tab → Load profile) or VS Code's CPU profiler." | A3a |
| s12 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/debugger.mdx | Oven, 2026 | 1 (A) | L3: "Debug your Bun code with an interactive debugger using WebKit Inspector Protocol" | A3a |
| s13 | https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/ZigGlobalObject.cpp | Oven, 2026 | 1 (A) | L306: "// JSC options come from BUN_JSC_* (applied in the callback below), not JSC_*." | A3a |
| s14 | https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs | Deno authors, 2026 | 1 (A) | L41–43: "this is a current_thread runtime, so JS/V8 always runs on the thread that calls `block_on`, not on a pool thread." L54–55: "The default value is 512, which is an unhelpfully large thread pool. We don't ever want to have more than a couple dozen threads." | A4 (32 on non-Windows, L63); A3d (`DENO_TOKIO_METRICS`, L95–98, L148) |
| s15 | https://github.com/denoland/deno/blob/v2.9.8/libs/core/runtime/setup.rs | Deno authors, 2026 | 1 (A) | L120–121: "Custom V8 platform implementation that queues immediate foreground tasks for synchronous draining, and spawns delayed tasks on tokio." L203: "Cap V8 platform thread pool to 4 threads (like Node.js)." | A4 |
| s16 | https://github.com/denoland/deno/blob/v2.9.8/ext/node/polyfills/perf_hooks.js | Deno authors, 2026 | 1 (A) | L203–204: "// TODO(@marvinhagemeister): Return actual non-stubbed values" `return { idle: 0, active: 0, utilization: 0 };` L68: `const NODE_ENTRY_TYPES = ["http2", "function", "gc", "http", "dns", "net"];` | A2b, A2c, A2d |
| s17 | https://github.com/denoland/deno/blob/v2.9.8/ext/node/ops/perf_hooks.rs | Deno authors, 2026 | 1 (A) | L46: `eld: RefCell::new(tokio_eld::EldHistogram::new(resolution as usize)?),` | A2b |
| s18 | https://docs.rs/crate/tokio-eld/0.3.0/source/src/lib.rs | crate author, 2024 | 1 (A, `docs.rs/`) | L109–115: `interval.tick().await; let clock = tokio::time::Instant::now(); tokio::task::yield_now().await; … ht.record(clock.elapsed().as_nanos() as u64);` | A2b |
| s19 | https://docs.rs/tokio/1.47.1/tokio/task/fn.yield_now.html | tokio, 2025 | 1 (A) | "The current task will be re-added as a pending task at the back of the pending queue. Any other pending tasks will be scheduled." | A2b |
| s20 | https://docs.rs/tokio/1.47.1/tokio/time/fn.interval.html | tokio, 2025 | 1 (A) | "The first tick completes immediately. The default MissedTickBehavior is Burst" | A2b |
| s21 | https://docs.rs/tokio/1.47.1/tokio/time/fn.sleep.html | tokio, 2025 | 1 (A) | "Sleep operates at millisecond granularity and should not be used for tasks that require high-resolution timers." | A5 |
| s22 | https://github.com/denoland/deno/blob/v2.9.8/libs/core/reactor_tokio.rs | Deno authors, 2026 | 1 (A) | L26: `sleep: Box::pin(tokio::time::sleep_until(deadline)),` | A5 |
| s23 | https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/lib.rs | Deno authors, 2026 | 1 (A) | L1095: `let mut builder = HyperClientBuilder::new(TokioExecutor::new());` | A4 |
| s24 | https://github.com/denoland/deno/blob/v2.9.8/ext/telemetry/lib.rs | Deno authors, 2026 | 1 (A) | L3352–3355: `.f64_histogram("v8js.gc.duration")` … `.with_boundaries(vec![0.01, 0.1, 1.0, 10.0])` | A3d |
| s25 | https://docs.deno.com/runtime/fundamentals/cpu_profiling/ | Deno, living (read 2026-12-03) | 1 (tier B, rule 2: the project's own docs) | "Use the --cpu-prof flag to capture a CPU profile during program execution" and "Sampling interval in microseconds. Default is 1000 (1ms)." | A3b |
| s26 | https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html | OpenJS, living | 1 (A) | "The sampling rate in milliseconds for interval-based sampling. Must be greater than zero." "The delays will be reported in nanoseconds." | A2 reference (`samplePerIteration`, added in v24.19.0, is read by neither s3 nor s16 L293) |
| s27 | https://github.com/denoland/deno/blob/v2.9.8/Cargo.lock | Deno authors, 2026 | 1 (A) | `name = "tokio-eld"` / `version = "0.3.0"` (also tokio 1.47.1, hyper 1.11.1, hyper-util 0.1.21, rustls 0.23.40) | pins s18–s21 |
| s28 | https://webkit.org/blog/7122/introducing-riptide-webkits-retreating-wavefront-concurrent-garbage-collector/ | WebKit blog, 2017 | 4 (tier B, project engineering blog) | "Riptide reduces worst-case pause times by allowing the app to run concurrently to the collector." "Marking is parallelized on up to eight logical CPUs." | A4 (`HeapHelper`) |

## 3. Lab results (preliminary)

Command abbreviations:
- `BUN` = `docker run --rm --network none -v $LAB:/lab -w /lab oven/bun:1.4.5 bun`
- `DENO` = `docker run --rm --network none -e DENO_NO_UPDATE_CHECK=1 -v $LAB:/lab -w /lab denoland/deno:alpine-2.9.8 deno run -A`
- `NODE` = `docker run --rm --network none -v $LAB:/lab -w /lab node:24.22.1-bookworm-slim node`

Every timing run went through `tools/timed.sh`. The `x-*` files are from 2026-12-02 23:58 to 2026-12-03 00:02; the rest are from 2026-12-03.

### l1. Heartbeat calibration
- Run: `calib.mjs mode=hb interval=1|10`; files `calib-hb{1,10}-{bun,deno}-1.out`; load1 3.0–3.45.
- Each cell: gap containing the block (largest other gap in the same window), in ms.

| Block | Bun, 1 ms | Bun, 10 ms | Deno, 1 ms | Deno, 10 ms |
|---|---|---|---|---|
| 5 | 9.18 (12.61) | 12.51 (13.25) | 8.74 (6.94) | 12.79 (18.62) |
| 20 | 20.08 (7.06) | 22.61 (12.66) | 22.99 (6.46) | 24.70 (12.92) |
| 50 | 50.10 (6.16) | 52.09 (12.47) | 53.21 (4.91) | 54.48 (14.80) |
| 100 | 100.11 (5.12) | 103.10 (12.97) | 100.20 (5.19) | 100.37 (12.64) |
| 250 | 250.07 (4.88) | 250.12 (12.47) | 253.10 (6.97) | 260.11 (14.90) |

Raw line, Bun, 1 ms, 100 ms block: `"blockActualMs":100.005,"gapCoveringBlockMs":100.11,"errorMs":0.105,"maxOtherGapMs":5.12,"gapP50":3,"gapP99":5.12,"ticks":134`

### l2. mELD calibration
- Run: `calib.mjs mode=eld resolution=1|10|20`, no heartbeat running.
- Files: `x-eld10-{bun,deno}.out` (load1 2.85–2.92) and `calib-eld{1,20}-{bun,deno}-1.out` (load1 4.45–4.75).
- Each cell: histogram `max` in ms.

| Block | Bun r1 | Bun r10 | Bun r20 | Deno r1 | Deno r10 | Deno r20 |
|---|---|---|---|---|---|---|
| 5 | 13.893 | 2.789 | 4.915 | 7.04 | 2.454 | 0.707 |
| 20 | 19.102 | 19.254 | 4.948 | 20.236 | 0.022 | 0.094 |
| 50 | 49.111 | 40.109 | 44.593 | 50.334 | 0.053 | 0.013 |
| 100 | 99.113 | 94.742 | 82.829 | 0.009 | 0.078 | 0.013 |
| 250 | 249.097 | 244.582 | 244.802 | 250.314 | 0.009 | 0.104 |

- Bun `p50`: 1.4–2.8 ms (resolutions 10 and 20), 2.0 ms (resolution 1).
- Deno `p50`: 0–0.007 ms. Deno's `count` at resolution 10 grows with the block (42, 43, 45, 51, 66): missed ticks fire in a burst.
- Raw line, Deno r10, 250 ms: `"count":66,"min":0,"max":0.009,…,"maxMinusBlockMs":-249.999`
- Node.js reference (l4), resolution 10, 100 ms block: `"minMs":10.535,"maxMs":105.054,"meanMs":17.228`

### l3. mELD by the callback the block runs in
- Run: `eld-sources.mjs resolution=10` (50 ms block, 5 windows); files `eld-sources-r10-{bun,deno}-1.out`; load1 2.84–3.32.
- Deno, max per window in ms:
  - `setTimeout`: `[0.026,0.006,0.03,0.014,0.009]`
  - `setInterval`: `[50.205,0.007,0.021,50.199,0.01]`
  - `setImmediate`: `[0.007,0.012,0.007,0.01,0.005]`
  - `fs.readFile`: `[0.01,0.1,0.066,0.054,0.039]`
  - worker message: `[0.071,0.008,0.081,0.02,0.01]`
  - HTTP handler: `[2.968,51.041,50.631,50.599,0.163]`
  - after `fetch`: `[50.768,50.842,50.606,50.633,50.707]`
  - synchronous, right after `enable()`: `[0.006,0.009,0.032,0.01,0.011]`
- Bun: 5/5 for every source (max 40.2–54.7 ms), except synchronous right after `enable()`: `[2.572,2.381,13.605,3.612,2.472]`.

### l4. API matrix
- Run: `api-matrix.mjs`; files `x-api-bun.out`, `x-api-deno.out` (Deno with `--v8-flags=--expose-gc`) and `api-matrix-node-1.out` (`node --expose-gc`); load1 3.26–4.60.
- Raw lines:
  - Bun ELU: `"first":{"idle":0,"active":0,"utilization":0},"delta":{"idle":0,"active":0,"utilization":0}`
  - Deno ELU: same as Bun.
  - Node.js ELU: `"delta":{"idle":208.450052,"active":100.71790099947262,"utilization":0.32577083110436234}`
  - Bun mELD: `"sameObjectOnSecondCall":true,"ctor":"Histogram","countAfter100msBlock":8,"minMs":0.95,"maxMs":85.454`
  - Deno mELD: `"sameObjectOnSecondCall":false,"ctor":"EventLoopDelayHistogram","countAfter100msBlock":31,"minMs":0,"maxMs":0.723`
  - Bun `gc`: `"present":false,…"perfHooksSupportedEntryTypes":["dns","function","http","http2","mark","measure","net","quic","resource"],…"entriesReceived":0`
  - Deno `gc`: `"present":true,…["mark","measure","http2","function","gc","http","dns","net"],…"forcedGc":"called","entriesReceived":0`
  - Node.js `gc`: `"entriesReceived":8`
  - Worker ELU: Bun prints the NotImplementedError above, then `{"idle":0,"active":0,"utilization":0}`; Deno gives zeros; Node.js gives `"utilization":0.5058494426290999`.
  - Bun `cpuUsage`: `{"user":99976,"system":0}`; Deno: `{"user":102154,"system":0}`.
  - Bun `setImmediate`: `"meanMsPerChainedImmediate":0.001,"orderFromInsideATimer":"immediate timeout"`; Deno: `0.003`, same order.
  - Global `performance.eventLoopUtilization` before importing `node:perf_hooks`: `"undefined"` in Bun and Deno, `"function"` in Node.js.

### l5. mELD with `resolution: 0`
- Run: `eld-resolution0.mjs`; file `eld-resolution0.out` (not a timing run).
- Deno: `created`, `enabled`, then `thread 'main' (6) panicked at …/tokio-eld-0.3.0/src/lib.rs:107:9:`, `` `period` must be non-zero. ``, `# exit: 1`.
- Bun: `throws at creation: RangeError ERR_OUT_OF_RANGE`. Node.js (l4): the same.

### l6. Timer floor
- Run: `timer-floor.mjs [spinner=1] [n=…]`.
- Files: `x-floor-{bun,deno,node}.out` (load1 3.87–4.91); `x-floor-spin-{bun,deno}.out` (spinner, 8 CPUs; load1 3.65–4.78); `x-floor-cpuset0-bun.out` (`--cpuset-cpus=0`, with and without spinner; load1 3.35–3.66).
- p50 in ms (p99):

| Mechanism | Bun | Deno | Node.js | Bun, 1 CPU | Bun, 1 CPU + spinner |
|---|---|---|---|---|---|
| `setTimeout(fn, 1)` | 3.000 (5.748) | 2.998 (5.670) | 2.993 (4.676) | 2.986 (3.670) | 1.053 (1.082) |
| `setTimeout(fn, 0)` | 2.983 | 2.999 | 2.997 | 2.998 | 1.053 |
| `setTimeout(fn, 10)` | 11.878 | 11.840 | 12.084 | 11.855 | 10.056 |
| `setImmediate` | 0.001 | 0.006 | 0.003 | 0.003 | 0.000 |
| `MessageChannel` | 0.002 | 0.011 | 0.002 | 0.001 | 0.001 |
| `Atomics.wait` 1 ms | 2.991 | 2.994 | 2.996 | 2.997 | 1.053 |

- Environment: `"timerslack_ns":"50000","clocksource":"arch_sys_counter","nproc":8`.
- Spinner on another CPU: `setTimeout(fn, 1)` p50 3.0 (Bun) and 2.999 (Deno).

### l7. GC as blocking
- Run: `gc-pause.mjs`. Bun with `-e BUN_JSC_logGC=1` (`gc-bun-1.out`, load1 4.08–4.23); Deno with `--v8-flags=--expose-gc,--trace-gc` (`gc-deno-1.out`, load1 3.48 → 2.70).
- Deno writes its trace lines to stdout, sometimes on the same line as the JSON: extract the JSON with `grep -o '{"runtime".*'`.
- Churn phase:
  - Bun: `"tasks":447,"maxTaskMs":14.952,"gapP99":8.47,"gapMax":19.36`; JavaScriptCore log: 105 `EdenCollection` and 96 `FullCollection`, `cycle` p50 3.70 ms, p90 7.19 ms.
  - Deno: `"tasks":387,"maxTaskMs":9.758,"gapP99":10.18,"gapMax":13.59`; V8 trace: 118 pauses, p50 1.04 ms, p90 1.72 ms.
- Forced full GC with 3 million live objects:
  - Bun: `"forcedFullGcMs":72.44,"gapMax":72.61`; log `cycle 71.320051ms END]`.
  - Deno: `"forcedFullGcMs":80.006,"gapMax":80.73`; trace `Mark-Compact 232.9 (282.5) -> 232.7 (282.3) MB, pooled: 0.0 MB, 79.89 / 0.00 ms`.

### l8. Culprit via `--cpu-prof`
- Run: `culprit.mjs` (`checksumAll` 300 ms inside a timer) and the parser `cpuprofile-top.mjs`.
- Files: `culprit-{bun,deno}-1.out` (load1 3.07–5.28), `culprit-parse.out`, `culprit-parse-2.out`, `culprit-bun-2-smoke.out`; profiles in `profiles/`.
- Heartbeat gaps: Bun 302.57 ms, Deno 302.47 ms; the second Bun run 302.43 ms.
- Bun run 1: `"samples":289,"medianDeltaMs":1.045,"hasIdleNode":false,"top":[{"fn":"checksumAll culprit.mjs:7","selfSamples":287,"selfMs":503.8,"selfMsCapped":301.7,…},{"fn":"push :0","selfSamples":1,"selfMs":111.1,"selfMsCapped":2.1,…}`
- Bun run 2: `"samples":103,…{"fn":"checksumAll …","selfSamples":101,"selfMs":499.7,…,"meanDeltaMs":4.948}`
- Deno: `"samples":646,"medianDeltaMs":0.028,"hasIdleNode":true,"top":[{"fn":"checksumAll culprit.mjs:7","selfSamples":496,"selfMs":292.5,…},{"fn":"(idle) :0","selfSamples":128,"selfMs":382.9,…}`
- Markdown reports:
  - Bun: `| 56.6% | 410.8ms | … | \`checksumAll\` |` and `| 28.1% | 204.0ms | … | \`stringify\` | \`[native code]\` |`
  - Deno: `| 96.5% | 496.00ms | 96.9% | 498.00ms | \`checksumAll\` |`

### l9. Deno `--v8-flags=--prof`
- File `deno-v8-prof.out`: the run wrote `isolate-*-v8.log` (637 KB, 113 `tick,` lines; deleted afterwards).
- Node 24 `--prof-process`: `Testing v8 version different from logging version`, `Error: unknown code state: o+`, `(113 ticks, 96 unaccounted, 0 excluded)`.
- Deno: `error: V8 did not recognize flag '--prof-process'`.

### l10. Watchdog
- Run: `watchdog.mjs [open=1]`; files `watchdog-{bun,deno,node}-1.out` and `watchdog-open-bun-1.out`; load1 4.8–6.9.
- Bun: `"blockMs":303,"connectToMainThread":"ok","debuggerEnable":"error: Inspector error -32000: Inspector method \"Debugger.enable\" requires an active inspector (call inspector.open() first)","detectedAfterMs":51,"stallSeenMs":305`
- Bun with `open=1`: the same error, `"detectedAfterMs":57,"stallSeenMs":303`.
- Deno: `"inspectorError":"Error: connectToMainThread not supported","detectedAfterMs":60,"stallSeenMs":301`
- Node.js: `"debuggerEnable":"ok","detectedAfterMs":57,"pauseReply":"ok","pausedFrames":["checksumAll","(anonymous)","listOnTimeout","processTimers"],"stallSeenMs":306`

### l11. External debugger pause
- Run: `busy-target.mjs` (3 s `checksumAll` called from `handleReport`, then `afterBlock` 300 ms later) and `inspect-pause-client.mjs` as a second process in the same container.
- Deno, CDP (`inspect-pause-deno-1.out`): `"pauseSentAtMs":1947,"pauseReplyAtMs":1948,"pausedEventAtMs":1948,"pausedReason":"other","frames":["checksumAll","handleReport","(anonymous)","invokeCallback","cb"]`
- Bun, WebKit protocol:
  - runs 1 and 2: `"pauseSentAtMs":1811,"pauseReplyAtMs":3700` (run 2: `3751`), `"pausedEventAtMs":null`;
  - run 3, with `Debugger.setBreakpointsActive` (`inspect-pause-bun-3.out`, load1 6.48 → 3.73): `"pauseSentAtMs":1808,"pauseReplyAtMs":3718,"pausedEventAtMs":4035,"pausedReason":"PauseOnNextStatement","frames":["(anonymous)"]`. It paused when the `afterBlock` timer ran, not inside the block.

### l12. Threads and CPU per thread
- Run: `threads.mjs` plus `byte-server.mjs` (a separate process); CPU from `/proc/self/task/*/schedstat`; files `threads-{bun,deno}-1.out`; load1 5.08–5.26.
- Bun:
  - start: `["Bun Pool 0","Bun Pool 1","JITWorker","bun","mi-scavenger"]`
  - `fs.promises.readFile` 16 MiB: `{"Bun Pool N":10.3,"bun (main JS thread)":2.1}`
  - fetch 256 MiB: `"wallMs":101.8,"newThreadNames":["HTTP Client","HeapHelper"],"cpuMsByThreadDuringStep":{"bun (main JS thread)":45.7,"HTTP Client":34.8,"HeapHelper":8.9,"JITWorker":2},"chunks":2045,"meanChunkKiB":128.2`
  - 400 MB of garbage: `{"HeapHelper":655,"bun (main JS thread)":298,"JSCWarmUp":12.8,…}`
  - finally: 7 × `HeapHelper`, 3 × `JITWorker`, `HTTP Client`, …
- Deno:
  - start: 4 × `V8 DefaultWorke`, `deno`, 3 × `tokio-runtime-w`
  - `fs.promises.readFile`: `{"tokio-runtime-w":3.4,"deno (main JS thread)":1.3}`
  - fetch 256 MiB: `"wallMs":146.1,"newThreadNames":[],"cpuMsByThreadDuringStep":{"deno (main JS thread)":114.7,"V8 DefaultWorke":19.6},"chunks":4501,"meanChunkKiB":58.2`
  - garbage: `{"deno (main JS thread)":335.5,"V8 DefaultWorke":233.6}`
  - Worker: `worker-1`
- A smoke run of the Deno side (64 MiB fetch) agreed: main thread 35.6 ms, V8 workers 12.4 ms.

### l13. Deno OTel
- Run: `otel-receiver.mjs` plus `otel-app.mjs`, `OTEL_DENO=true OTEL_EXPORTER_OTLP_PROTOCOL=http/json OTEL_METRIC_EXPORT_INTERVAL=1000`; file `otel-deno-1.out`.
- Result: `"metricNames":["http.server.active_requests","http.server.request.body.size","http.server.request.duration","http.server.response.body.size","v8js.gc.duration","v8js.memory.heap.limit","v8js.memory.heap.size","v8js.memory.space.available_size","v8js.memory.space.physical_size"],…"eventLoopMetrics":[]`
- One GC data point: `{"type":"minor","count":"5","sumS":0.009944794,"maxS":0.005451099,"bounds":[0.01,0.1,1,10],"buckets":["5","0","0","0","0"]}`

### l14. Deno tokio metrics
- Run: `tokio-metrics.mjs` (blocks of 200 ms at 1123 ms and 100 ms at 2124 ms) with `DENO_TOKIO_METRICS=1 DENO_TOKIO_METRICS_INTERVAL=500`; file `tokio-metrics-deno-1.out`; load1 3.19 → 3.92.
- `total_busy_duration` / `elapsed` per interval, in order:
  - `69.795948ms / 516.70913ms` (startup)
  - `1.904894ms / 512.190227ms`
  - **`202.834466ms / 505.753679ms`** (the 200 ms block)
  - `350.288µs / 506.795667ms`
  - **`100.940696ms / 502.931255ms`** (the 100 ms block)
  - `743.491µs / 508.753934ms`
- `mean_poll_duration: 0ns` and `poll_count_histogram: []`: the poll-time histogram is not enabled.

### l15. Help texts
- File `help-texts.out`.
- Bun lists `--cpu-prof`, `--cpu-prof-md` and `--cpu-prof-interval=<val> … (default: 1000)`, the `--heap-prof*` flags, the `--inspect*` flags, and `--expose-gc … Has no effect on Bun.gc().`
- `deno run --help | grep -c cpu-prof` prints `0`.

### l16. Heartbeat cost (smoke only)
- File `calib-cost-deno-smoke.out`, Deno, over 2 s:
  - no heartbeat: 0.04–0.08 % of a core;
  - 10 ms heartbeat: 2.17 % (76 ticks/s);
  - 1 ms heartbeat: 4.98 % (320 ticks/s).
- Bun's figures come only from `pass.sh`.

## 4. Mechanism notes

**Bun:**
1. The `bun` thread runs JavaScript, the timer heap and the uSockets loop (epoll): `Bun.serve`, `node:net` and the `node:http` client and server (l12, s10; existing doc `knowledge/bun/internals/event-loop-and-scheduling.md`).
2. Async `fs` work runs on the work pool, threads named `Bun Pool N`, up to one per CPU (s8). A 16 MiB read cost 10.3 ms on the pool and 2.1 ms on the main thread (l12).
3. The first `fetch()` starts the `HTTP Client` thread, which has its own loop (s6). That thread reads the socket, decrypts TLS and parses HTTP. For each chunk it appends the bytes to the request's buffer under a mutex and posts one task to the JS thread's concurrent queue, unless a task is already pending (s7, s9). The JS thread then turns the buffered bytes into JS chunks. For 256 MiB: 34.8 ms on `HTTP Client` and 45.7 ms on the main thread (l12).
4. JavaScriptCore marks the heap concurrently and in parallel on `HeapHelper` threads (s28; 655 ms there against 298 ms on the main thread, l12). The main thread still pauses for each collection; a forced full collection blocked it for 72 ms (l7). JIT compilation runs on `JITWorker` threads.
5. mELD is one timer in that heap (s4, s5):
   - every `resolution` ms it computes `now − last fire` and records only the excess over `resolution`;
   - ticks that arrive on time record nothing;
   - a block of B ms appears as a value between B − resolution and B;
   - the first tick after `enable()` records nothing (l2, l3).
6. ELU and `gc` entries are not implemented (s1, s2).

**Deno:**
1. The `deno` thread runs V8 and the tokio current-thread runtime (s14). `fetch` uses hyper-util, whose connection tasks run on that same runtime (s23). So socket reads, HTTP parsing and rustls decryption happen on the JS thread: 114.7 ms for 256 MiB, with no other network thread (l12).
2. Blocking file work runs on tokio's blocking pool, threads named `tokio-runtime-w`, at most 32 (s14). A 16 MiB read cost 3.4 ms there (l12).
3. The V8 platform has 4 worker threads (`V8 DefaultWorke`) for background GC and compilation. Foreground tasks are drained on the JS thread (s15). With 400 MB of garbage: 335.5 ms on `deno`, 233.6 ms on the V8 workers (l12).
4. Timers are tokio sleeps (s22), with millisecond granularity (s21).
5. mELD is `tokio-eld` (s17, s18):
   - each sample is: wait for the interval tick, read the clock, call `yield_now()`, record the time until the task is polled again;
   - `yield_now()` puts the task behind tasks that are already pending (s19), so a JS block counts only if the JS task happened to be pending at that moment;
   - a block that starts later delays the next tick, and that lateness is never measured;
   - missed ticks then burst (s20), each recording microseconds;
   - a period of zero makes tokio panic, which crashes Deno (l5).
6. ELU is a stub, and `gc` entries are declared but never produced (s16, l4). OTel has no event-loop metric (s24, l13). `DENO_TOKIO_METRICS` reports busy time per interval (s14, l14).

**Heartbeat (both runtimes).** A `setTimeout` chain measures the time between callbacks. On a free thread the gap is the floor (3 ms in this VM, l6). If JavaScript runs for B ms, the next callback is late by about B, so one gap is about B plus the floor (l1). It does not depend on how the runtime builds its loop, which is why it was the only detector that behaved the same in Bun, Deno and Node.js.

## 5. Edge cases and misconceptions

| # | Misconception | What is true | Evidence |
|---|---|---|---|
| E1 | "Deno supports mELD, so I can alert on its `max`." | It misses most blocks (0/5 for timer-, immediate-, fs- and worker-driven blocks). | l2, l3, s18 |
| E2 | "mELD numbers are comparable across runtimes." | One sample means three different things: Node.js records the whole interval (`min` 10.5 ms at resolution 10); Bun records the excess (`p50` about 2 ms, `max` low by up to `resolution`); Deno records a yield round trip (µs). | l2, l4, s4, s18 |
| E3 | "Two Bun histograms are independent." | Bun returns the same object; the second call changes the next `enable()`'s resolution, and `enable()` resets the data. | l4, s3, s5 |
| E4 | "A block right after `enable()` is recorded." | Not in Bun: 0/5. | l3, s4 |
| E5 | "`resolution: 0` is rejected." | Node.js and Bun throw; Deno crashes. | l5 |
| E6 | "ELU 0 means idle." | In Bun and Deno it is always 0, workers too; Bun prints a warning for workers. | l4, s1, s2, s16 |
| E7 | "`gc` is listed, so entries will arrive." | Deno lists `gc` and never emits it. | l4, s16 |
| E8 | "`process.cpuUsage()` measures the loop." | It sums all threads: `HeapHelper` used 655 ms while the main thread used 298 ms. | l12 |
| E9 | "The profile report gives the culprit's milliseconds." | Bun charges idle time to nearby samples and its sampling period varies (287 or 101 samples for the same 300 ms). Deno's report multiplies samples by 1 ms (496 ms for 300 ms). Use capped deltas for Bun and raw deltas for Deno. | l8 |
| E10 | "`--cpu-prof-name=x.cpuprofile` names the file." | Bun appends `.cpuprofile` again. | l8 |
| E11 | "`--prof` plus `node --prof-process` works for Deno." | The V8 versions differ; 96 of 113 ticks are unaccounted. | l9 |
| E12 | "A watchdog worker can read the main thread's stack anywhere." | Only Node.js; stall detection itself works everywhere. | l10 |
| E13 | "A debugger always shows what is blocking." | Deno pauses inside the loop within 1 ms. Bun answers after the block and pauses only at the next statement. | l11 |
| E14 | "The 3 ms floor is a runtime timer limit." | It is the VM waking an idle CPU; 1.05 ms when the CPU never idles. Blocks under about 20 ms are below the probe's resolution there. | l6 |
| E15 | "Bun's `fetch` is fully off the main thread." | The socket, TLS and parsing are; moving chunks into JS still took 45.7 ms per 256 MiB on the main thread. `node:http` is not on the `HTTP Client` thread at all. | l12, s6, s7, s10 |
| E16 | "Deno's tokio threads read sockets." | It is a current-thread runtime; `tokio-runtime-w` is the blocking pool for file work. | s14, l12 |
| E17 | "Deno OTel shows event-loop lag." | It has no such metric, and the `v8js.gc.duration` buckets start at 10 ms. | l13, s24 |

## 6. Unverified or open

- Native macOS Bun and Deno: no binaries on the host, and installing is not allowed. Windows and x64: not run.
- Exactly why Deno's mELD caught the fetch-driven and HTTP-handler blocks: consistent with s19 (the JS task already pending), but the scheduling path was not traced.
- The extra `deno` thread in the GC step: unexplained.
- JavaScriptCore `logGC` fields other than `cycle … ms` (for example `p=`) were not interpreted.
- Heartbeat cost (`mode=cost`): only a Deno smoke run so far; Bun's figures come in Phase 2.
- Not tried: `bun:jsc` `startSamplingProfiler`; Deno `SIGUSR1` plus `Debugger.pause` on an already-blocked process.
- Both culprit-reading rules (Bun: capped deltas; Deno: raw deltas) rest on one Bun run, one Bun smoke run and one Deno run; Phase 2 adds 3 more of each.

## 7. Proposed outline (this area's part of deep dive A)

**`## 1. Mental model`**
- `### One thread runs your JavaScript in Bun and Deno too` (A4; l12; s6, s14). Analogy: a single cook with back-room helpers; in Bun, a courier for `fetch`.
- `### A heartbeat is the detector that works everywhere` (l1, l6). Analogy: a metronome.

**`## 2. Concept architecture`**
- `### Threads in a Bun process` (s6–s9, s28, l12).
- `### Threads in a Deno process` (s14, s15, s22, s23, l12).

**`## 3. How it works`**
- `### What one mELD sample is, per runtime` (s4, s5, s18–s20, s26).
- `### Why Deno's histogram misses blocks` (s18–s20; l2, l3).
- `### Where GC pauses land` (s28, s24; l7, l12).
- `### What a CPU profile samples` (s11, s25; l8).

**`## 4. Worked examples`**
- `### Calibrating the probe in Bun and Deno` (l1)
- `### A 100 ms block through three histograms` (l2, l4)
- `### Naming the culprit with --cpu-prof` (l8)
- `### A watchdog worker` (l10)
- `### Pausing a blocked Deno process from outside` (l11)
- `### Deno utilization from tokio metrics` (l14)

**`## 5. Reference & invariants`**
- `### Support matrix` (l4, l5, s1–s3, s16, s17)
- `### Profiling and tracing flags` (l15, s11–s13, s25; l7, l9)
- `### Timer floor per mechanism` (l6, s21)

**`## 6. Trade-offs, pitfalls & misconceptions`**: E1 to E17.

**Analogies and artifacts for writers.**

| Term | Analogy | Artifact |
|---|---|---|
| Event-loop delay | A bus due every 10 minutes; the delay is how late it arrives | Bun `"max":94.742` for a 100 ms block (l2) |
| Heartbeat | A metronome that should tick every 1 ms | `"gapCoveringBlockMs":100.11,"gapP50":3` (l1) |
| Gap floor | The finest step of a stopwatch | 3.0 ms, 1.053 ms with a busy CPU (l6) |
| HDR histogram | A tally sheet whose rows widen for bigger values | Bun: 1 ns to 1 h, 3 figures (s5 L441–444) |
| Deno eld sample | Timing your wait after rejoining the back of a queue, not how late you arrived | `ht.record(clock.elapsed()…)` after `yield_now()` (s18) |
| ELU | Share of the cook's shift spent cooking | Node.js `0.3257` against `0` (l4) |
| Current-thread runtime | One cook who also answers the phone and opens deliveries | fetch CPU all on `deno` (l12) |
| Blocking pool | Back-room helpers | `tokio-runtime-w` 3.4 ms (l12) |
| Bun `HTTP Client` thread | A courier who unwraps parcels into a tray | 34.8 ms CPU (l12) |
| Concurrent GC helpers | Cleaners working while the shop is open | `HeapHelper` 655 ms against 298 ms (l12) |
| Sampling profiler | A photographer snapping the call stack every millisecond | 287 of 289 samples (l8) |
| Watchdog | A guard checking that a counter keeps moving | `"detectedAfterMs":51` (l10) |
| VM idle-wake latency | A guard who needs 2 ms to wake up | `Atomics.wait` 1 ms → 2.991 ms (l6) |

## Files

- Scripts: `calib.mjs` (modes `hb`, `eld`, `cost`), `api-matrix.mjs`, `eld-sources.mjs`, `eld-resolution0.mjs`, `timer-floor.mjs`, `gc-pause.mjs`, `culprit.mjs`, `cpuprofile-top.mjs`, `watchdog.mjs`, `busy-target.mjs`, `inspect-pause-client.mjs`, `threads.mjs`, `byte-server.mjs`, `otel-receiver.mjs`, `otel-app.mjs`, `tokio-metrics.mjs`.
- `prelim.sh`: the Phase 1 wrapper. `pass.sh`: Phase 2.
- `prelim/`, `profiles/`; Phase 2 writes `out/` and `out/profiles/`.
