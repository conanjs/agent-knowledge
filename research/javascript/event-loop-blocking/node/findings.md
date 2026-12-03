# Findings, area `node` (W1): detecting and measuring event-loop blocking in Node.js
Phase 1, 2026-12-03; saved by the coordinator from W1's report (the harness asks subagents to return findings as text).
All lab numbers are PRELIMINARY: one-minute load average 2.6 to 12.3 at start, with other areas running. Docs quote only the Phase 2 pass.
- Primary build: Node.js 24.22.1 in `node:24.22.1-bookworm-slim` (V8 13.6.233.17, libuv 1.52.1, linux arm64, OrbStack VM, 8 vCPUs).
- Host builds: 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1 arm64 (M2).

Abbreviations:
- ELU = event-loop utilization; GC = garbage collection
- vCPU = virtual CPU; VM = virtual machine
- CDP = Chrome DevTools Protocol; OTel = OpenTelemetry
- µs = microsecond; ns = nanosecond
- R = histogram resolution (timer interval); B = known block length

## 1. Answers
**Q1 Definitions.**
- **Delay (lag):** how late the loop returns to a due callback. A Node.js histogram sample = interval + delay, measured from one tick to the next. Idle p50 at R=10: 12.2 ms in the container, 11.04 ms on macOS (s3, s4, l1, l2).
- **ELU:** the share of wall time spent outside the kernel poll call when that call has a non-zero timeout (s1, s8, s10, s11). 100 ms block in 1 s → 0.116 / 0.131; 250 ms → 0.261 / 0.27. The meters themselves add about 0.02 (l6, l7).
- **Block vs busy.**
  - A block is one uninterrupted stretch: one long heartbeat gap, a large `max`.
  - Busy (saturation) is many short callbacks back to back: ELU near 1, but short gaps.
  - Same 1 s of work two ways: a chain of 0.5 ms immediates gave ELU 1 and max gap 4.26 ms; 2000 queued at once gave ELU 1 and a 1008 ms gap (l7).
- **Async can still block.** Only the part handed to another thread leaves the loop (l10).
  - `gzip` and `pbkdf2` callback forms: max gap 4.4 / 4.2 ms. Their Sync forms: 62 / 83 ms.
  - `readFile` took 12.8 ms off the loop, then `JSON.parse` blocked 225 ms.
  - An `async function` with a loop before its first await: 150.7 ms gap.
- **A fast call can still saturate.** If short steps arrive faster than they finish, the loop never idles (ELU 1), and new work waits in the queue.

**Q2 `monitorEventLoopDelay`.**
- Implementation (s3, s4, s5, s6):
  - Interval mode uses a repeating libuv timer of R ms, unref'd.
  - Each tick runs `RecordDelta()`: `now - prev`, skipped on the first tick after `enable()`/`reset()`.
  - Histogram range: lowest 1000 ns, highest INT64_MAX, 3 significant figures.
- Units and limits: ns. Default R=10; R must be an integer ≥ 1. R=0 and R=0.5 throw `ERR_OUT_OF_RANGE` on all three builds (s1, s2, l16).
- Accuracy: max ≈ B + (0..R) + floor (l1, l2).
  - R=1: B=5 → 6.2–8.0 (container) / 5.2–6.4 (macOS); B=100 → 100.1–103.0 / 100.1–101.3.
  - R=10: B=5 invisible (12.4–15.4 vs idle max 12.5; macOS 11.05–11.44 vs 11.05); B=100 → 104.6–107.5.
  - R=20: B=20 sometimes invisible (macOS 21.05 in 3/5 trials).
  - So `max − R` under-reports and `max` over-reports, each by up to R.
- Percentiles and mean hide single blocks: max 109.3 but p99 12.36 and mean 13.0 (l7).
- `exceeds` stayed 0 after a 1 s block. It counts values above INT64_MAX ns (s6). The docs' "1 hour" (s1) is Node 14's 3.6e12 bound (s7). Two Rank 1 sources conflict; the tag's source code is current, the doc is stale.
- Blind spot: blocks before the first tick after `enable()`/`reset()` are lost (l6, l7, l8).
  - `spawnSync` / batch measured right after `enable()`: count 0, max 0.
  - Block right after `enable()`: interval 12.7 ms, iteration 100.1 ms.
- `samplePerIteration` (added in 24.19.0, s1) records, per iteration, (prepare − previous check) + (poll time − timeout, if positive) (s5).
  - Seen: a 100 ms block in a timer or immediate callback (100.2–105.2 ms).
  - Missed: a block in an I/O callback with no timer or a 1 s timer pending (3.3–5.1 ms). Seen with a 5 ms interval running (96.1–96.4).
  - False positive: it reads the public `uv_backend_timeout()`, which returns 0 while watcher changes are queued (s11b). An idle 300 ms after a new TCP listener recorded 306.2 ms; the same idle without a listener recorded 5.1; interval mode recorded 15.0 (l8 c3). The process's first idle 500 ms recorded 503 ms (l3).
  - Costs about nothing when idle (l9).
  - Ignored silently on 22.23.4 and 25.7.0: 26 and 25 samples in 300 ms, i.e. interval mode (l16).

**Q3 ELU.**
- Formula (s3b, s8, s9, s11, s11c): active = (hrtime − loop start) − idle; idle = `uv_metrics_idle_time`. libuv counts idle only around polls with a non-zero timeout. Node turns the metric on for the main loop and for every worker loop.
- Delta use: `a = eventLoopUtilization(); …; eventLoopUtilization(a)`.
- At module top level it returns 0/0/0 on all builds (l16; s1).
- Worker, read from the main thread: 0.501 / 0.503 for 500 ms of spinning per second; main thread 0.001 (l7, l6, s25).
- `spawnSync('sleep', ['1'])` → ELU 1 with 3.0–6.2 ms CPU (l6, l7; the docs' own example, s1).
- Saturation also reads 1: with idle handles active the poll timeout is 0 (s13), and a zero-timeout poll is not counted as idle (s11).

**Q4 Probe heartbeat.**
- Accuracy (l4): at 1 ms, gapMax ≈ B + 0–3 ms in the container and B + 0–1.2 ms on macOS. At 10 ms, B=5 is invisible on macOS (11.05–11.08 vs p50 11.03) and borderline in the container (13.0–15.9).
- The probe counts from its own start, so it has no blind spot: it caught `spawnSync` 1011.7 and the batch 1053.8 (l6).
- Cost on an idle process (l9):

| Meter | ELU, container | CPU ms/s, container | ELU, macOS | CPU ms/s, macOS |
|---|---|---|---|---|
| Probe 1 ms | 0.015–0.024 | 24–37 | 0.033–0.042 | 29–35 |
| Probe 10 ms | 0.008–0.010 | 13 | 0.006–0.015 | 5–7.6 |
| Histogram R=1 | 0.006–0.007 | 13–15 | 0.028–0.042 | 16.5 |
| Histogram R=10 | 0.004–0.005 | 7–11 | 0.004–0.008 | 3.2–3.7 |
| Iteration mode | ≈0 | — | ≈0 | — |
| Nothing | 0 | 0.4 | 0 | 0.1–0.2 |

- The 3 ms floor (l5, l17):
  - In the container, `Atomics.wait` (futex, no event loop) of 0.1, 1 and 2 ms all last p50 3.0 ms; 5 ms → 6.0; 10 ms → 11.9. `setTimeout` shows the same.
  - With 8 spinning workers: `setTimeout(1)` p50 1.07 ms, `Atomics.wait(0.1)` 0.155 ms. With 1 spinning worker: still 3.0.
  - Cause: waking an idle vCPU in this VM. macOS gives 1.16 / 0.13 ms.
  - The floor is load-dependent, so idle and loaded p50 values cannot be compared.

**Q5 GC.**
- Entries carry `detail.kind`: major, minor, minor-mark-sweep (24.22.1 only), incremental, weakcb; plus `flags` (s1, l16).
- Duration = time between V8's GC prologue and epilogue on the main thread (s3c).
- Forced full GC of a ~300 MB heap: entry 148.7 ms vs gap 148.9; another run 58.4 vs 58.5 (l11).
- Churn: 372 and 414 minor GCs, max 2.5 ms.
- Growth to 320 MB: minor up to 14.0 ms, major up to 8.2 ms, heartbeat max 14.6 ms.
- `--trace-gc` line: "+ 2.3 ms in 543 steps since start of marking, biggest step 0.1 ms, walltime since start of marking 46 ms", then a 7.54 ms final pause (l11).

**Q6 Finding the culprit** (l12–l15).
- **`--cpu-prof`** (interval default 1000 µs, s15):
  - `slowCulprit`: 489–497 ms self (53–58 %), 500–502 ms total. `now` (performance.now, called inside it): 42–67 ms self.
  - Sample spacing: 100 µs requested → median 125 µs on macOS, 2875–2942 µs in the container (timed wait, s19c). 1000 µs requested → 1071 µs (container), 1250 µs (macOS).
  - The sampler uses SIGPROF, so it samples a busy thread (s19b).
- **`--report-on-signal` fails** (s16):
  - SIGUSR2 sent 306–310 ms into a 2000 ms block: report written 1705–1709 ms after the signal, 7–9 ms after the block ended.
  - `javascriptStack` = `{"message":"","errorProperties":{}}`.
  - Control (signal while idle): written 7 ms after the signal.
  - Cause: the handler is a JavaScript `process.on(signal)` listener.
- **Watchdog** (Atomics counter, 5 ms checks, 100 ms threshold):
  - Detection 99.6–106.8 ms after the block started.
  - `connectToMainThread` + `Debugger.enable` + `Debugger.pause` → `Debugger.paused` 21.6–21.7 ms after detection; frames `slowCulprit :5` (the loop line), `(anonymous) :26`, `runNextTicks`, `processTimers`. The main thread stayed paused 0.08 ms before resume.
  - `Profiler.start` at detection, `stop` at recovery → `slowCulprit` 871.9 ms self.
  - Why it works: the inspector reaches a busy main thread through `RequestInterrupt` → V8 interrupt (s17), and `Debugger.pause` "Stops on the next JavaScript statement" (s19).
- **Trace events** (`--trace-event-categories v8,node,node.perf.event_loop`):
  - `RunTimers` span 310.2 ms (category `node,node.environment`).
  - `node.perf.event_loop` `delay` counter max 312.6 ms (emitted by the histogram callback, s3). This category is missing from the docs (s20).
  - Shows the loop phase, not the function.

**Q7 Production.**
- OTel semconv v1.45.0 (s21):
  - `nodejs.eventloop.delay.{min,max,mean,stddev,p50,p90,p99}`: gauges, in seconds, from `monitorEventLoopDelay`.
  - `nodejs.eventloop.utilization`: gauge.
  - `nodejs.eventloop.time`: counter in seconds, attribute `nodejs.eventloop.state` = active / idle.
  - All "Development" status.
- OTel JS `instrumentation-runtime-node` 0.38.0 (s22): `resolution = monitoringPrecision` (default 10), divides by 1e9, skips collections with fewer than 5 samples, calls `reset()` after each export, and does not subtract R, so an idle `delay.min` ≈ 0.010–0.012 s.
- `@fastify/under-pressure` 9.2.2 reports `mean/1e6 − resolution` (s23).
- No official threshold:
  - Node.js guide: "each of your JavaScript callbacks should complete quickly" (s24).
  - perf_hooks docs and OTel: none.
  - under-pressure: defaults 0 (off); its README example uses `maxEventLoopDelay: 1000` (s23).
  - The 50 ms line is browser-only (link `JB-R7`).

**Q8 Matrix** (l16).
- On all three builds: `monitorEventLoopDelay` (≈10 ms default, 42–46 samples in 500 ms), `performance.eventLoopUtilization`, the worker ELU, `nodeTiming.uvMetricsInfo`, `gc` entries, `connectToMainThread`, `inspector/promises`, `--cpu-prof`, `--cpu-prof-interval`, `--report-on-signal` (SIGUSR2, off by default), `--trace-event-categories`, `--trace-gc`.
- Only in 24.22.1: `samplePerIteration`, histogram `cdf`/`ccdf`/`countAt`/`export`, `GC_MINOR_MARK_SWEEP` (absent in 25.7.0 too), the `quic` entry type.
- Missing in 22.23.4: the `perf_hooks.eventLoopUtilization` alias.

## 2. Sources
Tier B = the project's own docs or source for a claim about that project → Rank 1. Line anchors are at the tag in the URL (checked 2026-12-03).
- **s1** https://nodejs.org/docs/v24.22.1/api/perf_hooks.html — Node.js, 2026, Rank 1 (A).
  - "Creates a histogram object that samples and reports the event loop delay over time. The delays will be reported in nanoseconds."
  - "It represents the percentage of time the event loop has spent outside the event loop's event provider (e.g. `epoll_wait`)."
  - "The number of times the event loop delay exceeded the maximum 1 hour event loop delay threshold."
  - "The two sampling modes produce significantly different results and should not be compared directly."
- **s2** https://github.com/nodejs/node/blob/v24.22.1/lib/internal/perf/event_loop_delay.js#L87-L89 — Rank 1 (A). "const { samplePerIteration = false, resolution = 10 } = options;" / "validateInteger(resolution, 'options.resolution', 1);"
- **s3** https://github.com/nodejs/node/blob/v24.22.1/src/node_perf.cc#L289-L313 — Rank 1. "uint64_t delta = histogram.RecordDelta();" / "}, Histogram::Options { 1000 });"
- **s3b** same file #L272-L276. "uint64_t idle_time = uv_metrics_idle_time(env->event_loop());"
- **s3c** same file #L152-L165. "env->performance_state()->performance_last_gc_start_mark = PERFORMANCE_NOW();" (the epilogue builds the entry at L194–231; the callbacks are added at L242–245).
- **s4** https://github.com/nodejs/node/blob/v24.22.1/src/histogram-inl.h#L176-L192 — "if (prev_ > 0) {" / "delta = time - prev_;"
- **s5** https://github.com/nodejs/node/blob/v24.22.1/src/histogram.cc#L2425-L2431 (iteration mode L2504–L2529) — "uv_timer_start(&timer_, TimerCB, interval_, interval_);" / "uv_unref(reinterpret_cast<uv_handle_t*>(&timer_));" / "uint64_t latency = self->prepare_time_ - self->check_time_;"
- **s6** https://github.com/nodejs/node/blob/v24.22.1/src/histogram.h#L30-L33 — "int64_t highest = std::numeric_limits<int64_t>::max();"
- **s7** https://github.com/nodejs/node/blob/v14.21.3/src/node_perf.cc#L422-L430 — "interval, 1, 3.6e12, 3) {}"
- **s8** https://github.com/nodejs/node/blob/v24.22.1/lib/internal/perf/event_loop_utilization.js#L33-L54 — "const active = now[0] * 1e3 + now[1] / 1e6 - loopStart - loopIdleTime;"
- **s9** https://github.com/nodejs/node/blob/v24.22.1/src/node.cc#L1606 — "uv_loop_configure(uv_default_loop(), UV_METRICS_IDLE_TIME);" (worker loops: node_worker.cc L177).
- **s10** https://docs.libuv.org/en/v1.x/metrics.html — libuv, Rank 1 (B). "Retrieve the amount of time the event loop has been idle in the kernel's event provider (e.g. `epoll_wait`). The call is thread safe."
- **s11** https://github.com/libuv/libuv/blob/v1.52.1/src/unix/core.c#L1059-L1066 — "Only need to set the provider_entry_time if timeout != 0."
- **s11b** same file #L414-L419 (`uv_backend_timeout`) — "/* Need to call uv_run to update the backend fd state. */" "return 0;"
- **s11c** https://github.com/libuv/libuv/blob/v1.52.1/src/uv-common.c#L991-L1015 — "loop_metrics->provider_idle_time += exit_time - entry_time;"
- **s12** https://github.com/libuv/libuv/blob/v1.52.1/src/timer.c#L185-L193 — "uv_timer_again(handle);" "handle->timer_cb(handle);" (re-arms from the current time: no catch-up).
- **s13** https://docs.libuv.org/en/v1.x/design.html — Rank 1 (B). "If there are any idle handles active, the timeout is 0." / "If none of the above cases matches, the timeout of the closest timer is taken, or if there are no active timers, infinity."
- **s14** https://github.com/libuv/libuv/blob/v1.52.1/src/unix/linux.c#L1608-L1627 — "Prefer CLOCK_MONOTONIC_COARSE if available but only when it has millisecond granularity or better." (Not the cause of the 3 ms floor: `Atomics.wait` shows it too.)
- **s15** https://nodejs.org/docs/v24.22.1/api/cli.html — "Specify the sampling interval in microseconds for the CPU profiles generated by `--cpu-prof`. The default is 1000 microseconds."
- **s16** https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/report.js#L138-L156 — "process.on(sig, signalHandler);" / "nr.writeReport(sig, 'Signal', null, '');"
- **s17** https://github.com/nodejs/node/blob/v24.22.1/src/inspector/main_thread_interface.cc#L207-L219 — "agent_->env()->RequestInterrupt([weak_self](Environment*) {" (env.cc L1638: "isolate()->RequestInterrupt(…").
- **s18** https://nodejs.org/docs/v24.22.1/api/inspector.html — "Connects a session to the main thread inspector back-end. An exception will be thrown if this API was not called on a Worker thread."
- **s19** https://github.com/nodejs/node/blob/v24.22.1/deps/v8/include/js_protocol.pdl#L297-L298 — "# Stops on the next JavaScript statement." "command pause"
- **s19b** https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/libsampler/sampler.cc#L601 — "pthread_kill(platform_data()->vm_tself(), SIGPROF);"
- **s19c** https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/profiler/cpu-profiler.cc#L316-L320 — "running_cond_.WaitFor(&running_mutex_, nextSampleTime - now)) {"
- **s20** https://nodejs.org/docs/v24.22.1/api/tracing.html — "`node.perf`: Enables capture of [Performance API] measurements."
- **s21** https://github.com/open-telemetry/semantic-conventions/blob/v1.45.0/docs/runtime/nodejs-metrics.md — OTel, Rank 1 (B). "The metrics for eventloop delay are split into separated values instead of a single histogram, because node runtime only returns single values through `perf_hooks.monitorEventLoopDelay([options])` and not the entire histogram"
- **s22** https://github.com/open-telemetry/opentelemetry-js-contrib/blob/instrumentation-runtime-node-v0.38.0/packages/instrumentation-runtime-node/src/metrics/eventLoopDelayCollector.ts#L36-L38 (README L59) — Rank 1 (B). "if (this._histogram.count < 5) return; // Don't return histogram data if we have less than 5 samples" / "this._histogram.reset();"
- **s23** https://github.com/fastify/under-pressure/blob/v9.2.2/index.js#L169 (README L83) — Rank 1 (B). "eventLoopDelay = Math.max(0, histogram.mean / 1e6 - resolution)" / "The default value for `maxEventLoopDelay`, `maxHeapUsedBytes`, `maxRssBytes`, and `maxEventLoopUtilization` is `0`."
- **s24** https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop — Rank 1 (B; earlier docs rate it the same). "You should make sure you never block the Event Loop. In other words, each of your JavaScript callbacks should complete quickly."
- **s25** https://nodejs.org/docs/v24.22.1/api/worker_threads.html — "The same call as [`perf_hooks` `eventLoopUtilization()`], except the values of the worker instance are returned."

Not usable: chromedevtools.github.io/devtools-protocol/v8/* returned 404 on 2026-12-03; s19 replaces it.

## 3. Lab results (PRELIMINARY)
Common setup:
- Container command: `docker run --rm --network none -v $LAB:/lab -w /lab node:24.22.1-bookworm-slim node …`
- Host command: `~/.nvm/versions/node/v24.22.1/bin/node`
- Every run: `sh node/prelim.sh <name> <cmd>`. uptime is in `prelim/<name>.load`; the load shown is the one-minute value at start → end.

Runs:
- **l1** `eld-calibrate.mjs` (interval mode, R=1/10/20, 5 trials), `eld-calibrate-interval-c1`, load 3.83→3.16:
  - `{"kind":"idle","resolutionMs":10,"idleMs":500,"count":41,"exceeds":0,"minMs":10.699,"p50Ms":12.173,…,"maxMs":12.485,…}`
  - R=10 B=5 max 12.911 / 12.362 / 15.434 / 13.885 / 12.788
  - R=10 B=100 max 107.545 / 106.234 / 107.348 / 104.595 / 105.185
  - `{"kind":"exceeds-check","blockMs":1000,"count":4,"exceeds":0,…,"maxMs":1007.682,…}`
- **l2** the same on the host, `eld-calibrate-interval-h24-1`, load 9.44→7.17:
  - R=1 idle p50 1.158
  - R=10 B=5 max 11.051 / 11.092 / 11.051 / 11.248 / 11.444
  - R=20 B=20 max 21.201 / 21.053 / 22.348 / 38.47 / 39.354
- **l3** `--iteration=true`, `eld-calibrate-iteration-c1`, load 12.28→11.59:
  - `{"kind":"idle","resolutionMs":0,"idleMs":500,"count":1,…,"maxMs":503.054}`
  - B=100 → 102.0–105.0; B=250 → 252.2–255.2
- **l4** `probe-calibrate.mjs`, `probe-calibrate-c1` (load 4.06) and `-h24-1` (7.17):
  - Container idle 1 ms: `"gapP50":3,"gapP99":3.63`; B=100 → 100.1 / 100.02 / 100.05
  - Host: `"gapP50":1.17`; B=100 → 101.22 / 101.22 / 101.17; at 10 ms, B=5 → 11.05 / 11.08 / 11.06
- **l5** `timer-floor.mjs`, `timer-floor-c1` (load 3.00) and `timer-floor-mac24-1` (2.56):
  - Container: `{"kind":"setTimeout-chain","requestedMs":1,"gapMs":{…"p50":2.994…}}` and `{"kind":"Atomics.wait","requestedMs":0.1,"sleptMs":{…"p50":2.993…}}`; 5 ms → 6.003; 10 ms → 11.862
  - Host: setTimeout(1) p50 1.158; `Atomics.wait(0.1)` p50 0.13
- **l6** `elu-calibrate.mjs --grace=0`, `elu-calibrate-nograce-c1`, load 11.59:
  - spawnSync: `"elu":1,…,"cpuUserMs":3.019,…,"hbGapMax":1011.66,…,"eldCount":0,"eldMaxMs":0`
  - batch: `"hbGapMax":1053.81,…,"eldCount":0`
  - 100 ms block: `"elu":0.131`
  - The script's first version printed `hbGapMax:null` here; that output file was overwritten.
- **l7** `elu-calibrate.mjs` (grace 30 ms), `elu-calibrate-c1`, load 5.31:
  - 100 ms: `"elu":0.116,…,"hbGapMax":103.32,…,"eldCount":78,"eldMaxMs":109.314,"eldP99Ms":12.362,"eldMeanMs":12.995`
  - Saturated: `"elu":1,…,"hbGapMax":4.26`
  - Batch: `"elu":1,…,"hbGapMax":1008.05,…,"eldMaxMs":12.034`
  - spawnSync: ELU 1, CPU 6.2 ms, eldMax 9.683
  - Worker: `"workerElu":0.501,…,"mainElu":0.001`
- **l8** `eld-iteration-edge.mjs` (B=100), `-c2` (load 4.70) and `-c3` (load 3.19). c3 results:

| Case | iteration max (ms) | interval max (ms) |
|---|---|---|
| right-after-enable | 100.139 | 12.755 (lost) |
| timer | 105.185 | 104.989 |
| immediate | 105.054 | 106.496 |
| io-no-timer | 5.108 (missed) | 109.052 |
| io-1s-timer | 5.083 (missed) | 106.365 |
| idle-no-block | 5.104 | 12.82 |
| idle-after-new-listener | 306.184 (false) | 15.049 |
| io-5ms-interval | 96.403 | 121.7 |

  Run c1, without warm-up, also lost the I/O blocks in interval mode.
- **l9** `probe-cost.mjs`, `probe-cost-c1` (3 s windows, load 3.52) and `-h24-1` (2 s windows, load 4.31): figures are in the Q4 table.
- **l10** `async-sync-part.mjs`, load 5.31:
  - `{"name":"gzipSync-32MiB","opMs":62.121,"elu":1,…,"hbGapMax":62.44}`
  - `{"name":"gzip-callback-32MiB","opMs":68.418,"elu":0.044,…,"hbGapMax":4.44}`
  - pbkdf2Sync 82.86 / pbkdf2 callback 4.24
  - `{"name":"readFile-then-JSON.parse",…,"hbGapMax":225.82,…,"bytes":32555561,"readMs":12.783,"parseMs":225.15}`
  - async-function loop 150.73
- **l11** `gc-observe.mjs --expose-gc` (`gc-observe-c1`, load 7.15) and with `--trace-gc` (`gc-trace-gc-c1`):
  - c1 forced: `"gcCallMs":148.761,…"durMs":148.731,…"overlappingGapMs":148.94`
  - trace-gc run forced: 58.416 / 58.53
  - Churn: minor 372, max 2.511
  - Growth: minor max 13.982, major max 8.189, hbGapMax 14.61
  - trace line: `Mark-Compact 230.3 (318.3) -> 204.7 (335.7) MB, pooled: 0 MB, 7.54 / 0.00 ms  (+ 2.3 ms in 543 steps since start of marking, biggest step 0.1 ms, walltime since start of marking 46 ms)`
- **l12** `cpuprof-case.sh <µs>` (500 ms block). Files: container `cpuprof-1000-c1`, `-100-c1`, `-100-c2`; host `cpuprof-100-h24-1`, `-1000-h24-1`.
  - Container 1000 µs: `{"samples":502,"profileMs":921,"medianSampleIntervalUs":1071} {"rank":1,"function":"slowCulprit culprit-lib.mjs:3","selfMs":489,"selfPct":53.1}`
  - Container 100 µs: `"medianSampleIntervalUs":2942`; slowCulprit self 492.5, total 501.5
  - Host 100 µs: `"samples":6529,…,"medianSampleIntervalUs":125`; self 494.7, total 499.9
- **l13** `report-driver.mjs`, `report-block-c1`/`-c2` and `report-idle-c1`:
  - c2: `"signalSentWallMs":1796231704433,"blockStartWallMs":1796231704123,"blockEndWallMs":1796231706133,…,"dumpAfterSignalMs":1709,"dumpAfterBlockEndMs":9,…,"jsStackRaw":"{\"message\":\"\",\"errorProperties\":{}}","mentionsSlowCulprit":false`
  - c1: 1705 / 7
  - idle: `"dumpAfterSignalMs":7`
- **l14** `watchdog.mjs`:
  - none: `"detectedAfterBlockStartMs":106.803`
  - pause c1: `101.805`, `"pausedAfterDetectMs":21.675,"frames":["slowCulprit :5","(anonymous) :26","runNextTicks :65","processTimers :615"]`
  - pause c2: 21.621, `"pauseHeldMs":0.079`
  - profile: `"profileTop":[{"function":"slowCulprit:3","selfMs":871.9},…]`
  - The CDP `url` field was empty.
- **l15** `trace-case.sh`, load 5.07: `{"span":{"name":"RunTimers","cat":"node,node.environment","durMs":310.2,…}}`, `"node,node.perf,node.perf.event_loop/delay.value":312558760`
- **l16** `api-matrix.mjs` on c24, h22, h24, h25: results in Q8 (e.g. h22 `"eldSamplePerIterationSamplesIn300ms":26,"eldSamplePerIterationHonoured":false`).
- **l17** `timer-floor.mjs --spin-workers=1|8`, load ~9–11:
  - spin 1: setTimeout(1) p50 3, `Atomics.wait(0.1)` p50 2.999
  - spin 8: `{"kind":"setTimeout-chain","requestedMs":1,"gapMs":{…"p50":1.07…}}`, `{"kind":"Atomics.wait","requestedMs":0.1,"sleptMs":{…"p50":0.155…}}`

## 4. Mechanism notes
1. **Loop phases:** timers → pending → idle → prepare → poll timeout → kernel poll + I/O callbacks → check → close (s13). JavaScript runs in these phases, on one thread (s24).
2. **ELU:** the idle metric is on for every loop (s9). libuv stamps time around the poll only when the timeout is non-zero (s11, s11c). So callbacks, zero-timeout polls and synchronous child processes count as active (s8, l7).
3. **Interval histogram:**
   - A repeating timer, unref'd (s5).
   - `RecordDelta` = now − prev (s4).
   - libuv re-arms the timer before its callback runs (s12), so one block gives one long sample and no catch-up burst.
   - Each sample also emits trace counters (s3, l15).
4. **Iteration histogram:** (prepare − last check) + poll overrun past `uv_backend_timeout()` (s5, s11b). Work in the poll phase counts only as overrun; queued watcher changes turn idle time into delay (l3, l8).
5. **Probe:** a self re-arming `setTimeout`, measured from its own start. The floor is the platform's timer wake-up (l5, l17).
6. **GC entry:** prologue → epilogue on the main thread (s3c); it matches the heartbeat gap within 0.2 ms (l11).
7. **CPU profile:** SIGPROF samples the busy thread (s19b); a timed wait sets the spacing between samples (s19c, l12).
8. **Watchdog:** messages reach the main thread through `RequestInterrupt` → V8 interrupt inside running JavaScript (s17); `Debugger.pause` stops at the next statement (s19, l14). The report on signal is a loop listener instead (s16, l13).

## 5. Edge cases and misconceptions (each with evidence)
- Histogram min/p50 = interval + delay, not delay (l1). OTel exports it raw; under-pressure subtracts R (s22, s23).
- p99 and mean hide a single block (l7). Use max per window, or a count of samples over a line.
- `exceeds` stays 0. The "1 hour" doc text is stale (s1 vs s6, s7; l1).
- Blocks shorter than R are invisible. A block right after `enable()`/`reset()` is lost. OTel resets after every export (l1, l2, l6, l8; s22).
- A meter stopped in the same callback as the block never sees it (l6).
- `samplePerIteration`: misses blocks in I/O callbacks, reports false delays after watcher changes, and is ignored on 22.23.4 and 25.7.0 (l3, l8, l16; s1 warns the modes are not comparable).
- ELU 1 ≠ CPU 100 % (spawnSync used 6 ms CPU). ELU 1 ≠ blocked (saturated chain: max gap 4.26 ms) (l7).
- A 1 ms probe costs ELU +0.015–0.042 and 24–37 ms CPU per second (l9).
- The container's 3 ms floor depends on load (l5, l17).
- `--cpu-prof-interval` below the platform's wake-up grid has no effect: 100 µs → 2.9 ms in the VM (l12).
- Self time splits the culprit across the builtins it calls (`now` 42–67 ms): read total time (l12).
- `--report-on-signal` is not a hang dump (l13).
- The inspector pause holds the main thread until the worker sends resume. A watchdog that dies in between would leave the process paused (not tested; l14).
- `uvMetricsInfo.loopCount` is cast to int32 (https://github.com/nodejs/node/blob/v24.22.1/src/node_perf.cc#L284, "buffer[0] = static_cast<int32_t>(metrics.loop_count);"), so it wraps after 2^31 iterations. Source only; not run.
- No official server threshold exists (s21, s23, s24).

## 6. Unverified or open
- Not available: bare-metal Linux, x64, Windows. The VM explanation rests on l17 only.
- Why the CDP call frames had an empty `url`.
- Watchdog capture during a long native call (`gzipSync`, `spawnSync`). The interrupt needs a JavaScript check, so it is expected to wait until the call returns. Not run.
- Forced GC varied 58–149 ms under load 6.7–7.2: Phase 2 needs quiet runs.
- Only default V8 GC flags were tested.
- No windowed runs are needed.

## 7. Proposed outline (deep dive A, node part)
- `## 1.` `### The waiter and the metronome` (s1, s24, l7); `### Block versus busy` (l7)
- `## 2.` `### Three meters in Node.js` (s1, s3, s5, s8); `### Where the culprit tools sit` (s16, s17, s19b)
- `## 3.`
  - `### ELU from libuv's idle time` (s9, s10, s11, s11c, s8)
  - `### One histogram sample` (s3, s4, s5, s12)
  - `### Iteration mode` (s5, s11b, s13, l8)
  - `### GC pauses as entries` (s3c, l11)
  - `### Reaching a busy main thread` (s17, s19, l14; vs s16, l13)
- `## 4.` `### Calibrating the meters` (l1, l2, l3, l4); `### A 100 ms block in one second` (l7); `### Async vs sync` (l10); `### Finding slowCulprit three ways` (l12, l14, l15)
- `## 5.` `### API table` (s1, s2, l16); `### OTel metric names and sources` (s21, s22)
- `## 6.` The §5 list, including the `exceeds` doc/source conflict and the two "delay" conventions.

Analogies and artifacts:
- **Delay:** a metronome tick due every 10 ms arrives at 107.5 ms → `{"resolutionMs":10,"blockMs":100,"maxMs":107.545}`.
- **ELU:** the share of a shift the waiter was not idle at the bar → `"elu":0.116`.
- **Percentile:** of 78 lap times, p99 is 12.36 ms while the slowest lap was 109.3 ms.
- **Saturation:** a waiter who never stops but visits every table each round → `"elu":1,"hbGapMax":4.26`.
- **Blind spot:** a stopwatch started after the runner left → `right-after-enable interval max 12.755`.
- **Watchdog:** a lifeguard counting arm strokes; no stroke for 100 ms → pull the swimmer up and look → `"frames":["slowCulprit :5",…]`.
- **CPU profile:** photos of the call stack. Self = top of the photo, total = anywhere in it → `selfMs 492.5, totalMs 501.5`.
- **GC pause:** the cleaning crew closes the dining room → `"durMs":148.731,"overlappingGapMs":148.94`.
- **VM wake-up grid:** a porter who checks the door every 3 ms → `Atomics.wait(0.1)` p50 2.993 ms.
