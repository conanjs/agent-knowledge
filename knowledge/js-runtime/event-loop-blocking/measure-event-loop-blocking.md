---
schema: knowledge-doc/v1
type: how-to
topic: js-runtime/event-loop-blocking
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1) in a linux arm64 container; Node.js 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1 arm64", "Bun 1.4.5 (JavaScriptCore) and Deno 2.9.8 (V8 15.0, tokio 1.47.1) in linux arm64 containers", "Chrome 158.0.8127.108, Edge 158.0.4370.45, Firefox 161.0.1, WebKit 625.1.21 (Playwright build 2311)", "Lab 2026-12-03: Apple M2, containers in an OrbStack VM with 8 vCPUs, one timing run at a time", "Second lab 2026-12-03: Windows 11 x64 (Intel Core i7-10750H), Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8 natively and in WSL2 containers, Chrome, Edge and Firefox headless, each run started below 20 % total CPU", "WebKit part of the second lab, 2026-12-03 18:23 to 18:47, on the same Windows 11 x64 PC: Playwright's WebKit build 2311 in a visible, focused window, each run started below 20 % total CPU"]
last-verified: 2026-12-04
last-updated: 2026-12-03
tags: [event-loop, blocking, event-loop-delay, event-loop-utilization, monitorEventLoopDelay, heartbeat, cpu-profile, watchdog, inspector, nodejs, bun, deno, tokio, long-animation-frames, long-tasks, event-timing]
derived-from: [js-runtime/event-loop-blocking/measuring-event-loop-blocking-deep-dive.md]
ranked-sources: true
---

# Measuring event-loop blocking and finding the function that blocks

## Summary
**TL;DR:** Check the meter first: a known 100 ms busy-wait must read about 100 to 104 ms. Then measure with a heartbeat, a timer that re-arms itself and reports late ticks; it works the same in Node.js, Bun, Deno and pages ✅[^lab]. In Node.js, add the delay histogram's per-window `max` and event-loop utilization. Then name the function: `--cpu-prof` in the three server runtimes; a watchdog worker that pauses the Node.js main thread; `--inspect` plus `Debugger.pause` in Deno; Long Animation Frames scripts and a trace in Chrome ✅[^lab]. In Bun and Deno, utilization always reads 0. Bun's histogram reads low by up to its resolution, and Deno's caught 1 of 36 known blocks ✅[^lab].
**Use this when:** you suspect an operation stalls a server or a page and need three answers: does it block, for how long, and which function does it.
**Not this doc:**
- what each meter reports, its unit and its limits → [event-loop-lag-metrics.md](event-loop-lag-metrics.md);
- which work runs on the JavaScript thread at all → [what-runs-on-the-event-loop-thread.md](what-runs-on-the-event-loop-thread.md);
- downloads → [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md);
- how to fix a block → the best-practice docs under Related;
- every measurement and source line → [measuring-event-loop-blocking-deep-dive.md](measuring-event-loop-blocking-deep-dive.md).

## Goal & prerequisites

**End state.** For one suspect operation you have:
1. a meter checked against a known block;
2. the length of each block it caused;
3. the name of the function that ran during the block.

**Terms used below.**
- **Block:** a stretch of time in which the one thread that runs your JavaScript cannot start its next callback. Picture a waiter who serves every table: a block is the time he spends at one table while the others wait ✅[^node-dontblock].
- **Heartbeat, gap, floor:** a timer that re-arms itself every 1 ms (or 10 ms) and records the time between two of its callbacks, the **gap**. It is a metronome; a late tick is the block. Its **floor** is the gap when nothing runs ✅[^lab].
- **Delay histogram (`monitorEventLoopDelay`) and resolution R:** Node.js's built-in meter. It runs its own repeating timer every R ms and records how long each tick took ✅[^node-histogram-inl].
- **ELU (event-loop utilization):** the share of time the loop was not waiting for input ✅[^node-perfhooks].
- **CPU (central processing unit) profile:** a file of call-stack samples taken about every millisecond. **Self time** counts the samples where a function is on top of the stack, **total time** those where it is anywhere on the stack ✅[^node-cli].
- **Watchdog worker:** a second thread that watches a counter the main thread bumps. When the counter stops moving, the main thread is blocked ✅[^lab].

**Versions and tools.** No packages are needed. The lab scripts named below are in `research/javascript/event-loop-blocking/`.

| You run | Tested build | Notes |
|---|---|---|
| Node.js | 24.22.1; also 22.23.4 and 25.7.0 | `samplePerIteration` only from 24.19.0 ✅[^node-perfhooks] |
| Bun | 1.4.5 | `--cpu-prof` flags as in Node.js ✅[^bun-bench] |
| Deno | 2.9.8 | `--cpu-prof*` work but `deno run --help` lists none of them ✅[^deno-cpuprof] ✅[^lab] |
| A page | Chrome and Edge 158 for `longtask` and LoAF (Long Animation Frames); Firefox 161 and WebKit have neither | Event Timing needs trusted input ✅[^lab] ✅[^event-timing] |

**Know your floor before you trust a number.** The idle heartbeat gap was 1.3 ms in Node.js on macOS. In every Linux container of the lab (all in one OrbStack virtual machine on the Mac) it was about 3 ms, for Node.js, Bun and Deno alike, and for `Atomics.wait` too, because an idle virtual CPU takes that long to wake there; a native Linux host was not measured. In pages it was 4.5 ms (Chrome), 4.06 ms (Firefox) and 8 ms (WebKit) ✅[^lab]. Pages clamp nested timers to 4 ms after five levels ✅[^html-timers]. Where the floor is 3 ms or more, treat blocks under about 20 ms as below the meter's resolution ✅[^lab]. A second lab on Windows 11 x64 found other floors there ✅[^lab-win].
- **Native Node.js and Deno:** about 15.5 ms. Every sleep, a `setTimeout` of 1 or 10 ms and even `Atomics.wait`, lasted one 15.5 ms step, so a 1 ms heartbeat there is blind to blocks under about 16 ms: a 5 ms block read 15.8 to 20.6 ms, inside the idle ticks' own spread.
- **Native Bun:** about 1.6 ms.
- **Linux containers in WSL2** (Windows Subsystem for Linux 2, Docker Desktop's VM): about 1.1 ms, Deno's timers 2.1 ms.
- **Pages:** 4.6 ms (Chrome, Edge) and 4.52 ms (Firefox), close to macOS's 4.5 and 4.06 ms. WebKit (build 2311, a visible window, measured later that day): 16 ms against 8 ms on macOS, so a 20 ms block read 32 to 47 ms there.

## Steps

### Node.js

1. **Calibrate the heartbeat against a known block.** Save these two lines at the top of a test script. Below them, add a 100 ms busy-wait (`while (performance.now() < end);`) and a later `clearInterval(probe)`:
   ```js
   let last = performance.now();
   const probe = setInterval(() => { const gap = performance.now() - last; last += gap; if (gap >= 20) console.log(`event loop blocked for ~${Math.round(gap)} ms`); }, 1);
   ```
   Run it with `node test.mjs`. It must print one line of about 100 ms (Verify, check 1). The same two lines ran unchanged in Bun and Deno ✅[^lab]; the complete file that ran, with the busy-wait added, is `bun-deno/snippets/howto-heartbeat.mjs`.

2. **Measure the suspect operation with the heartbeat.** Start the probe, then run the operation. Each printed gap is one block. Its length is the gap minus up to one floor: at a 1 ms interval, blocks of 20 ms and more read 0 to 4 ms long ✅[^lab], and up to one 15.5 ms step long in native Node.js and Deno on Windows (a 20 ms block read 20.1 to 35.2 ms) ✅[^lab-win].

3. **Add the delay histogram and ELU per window.** This compact form reports the histogram's `max` and ELU once a second:
   ```js
   import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
   const h = monitorEventLoopDelay({ resolution: 10 }); h.enable(); let e0 = performance.eventLoopUtilization();
   setInterval(() => { const e = performance.eventLoopUtilization(e0); e0 = performance.eventLoopUtilization();
     console.log(JSON.stringify({ maxMs: +(h.max / 1e6).toFixed(1), eluPct: +(e.utilization * 100).toFixed(1) })); h.reset(); }, 1000).unref();
   ```
   Add it to the process you measure: its timer is `unref()`ed, so on its own the process exits before the first report. It ran once in the Node.js container as a correctness check, with a demo load added (`bun-deno/snippets/howto-meters.mjs`) ✅[^lab]. Read it as follows:
   - **Read `max`, not p99 (the 99th percentile) or the mean.** One 100 ms block in 1 s left p99 at 12.5 to 14.3 ms and the mean at 12.7 to 12.9 ms, while `max` read 100.6 to 106.7 ms ✅[^lab].
   - **One sample is interval plus delay** ✅[^node-histogram-inl]. So `max` lies between the block and the block + R + floor, and blocks shorter than R can hide: at R = 10 ms a 5 ms block was hidden in 10 of 15 trials ✅[^lab]. Use `resolution: 1` for short blocks.
   - **The first tick after `enable()` or `reset()` records nothing** ✅[^node-histogram-inl]. Enable the histogram well before the operation. A block that runs in the same timer turn as `reset()` reaches no window ✅[^lab].
   - **ELU is a time share, not CPU use.** ELU 1 means "never idle": `spawnSync('sleep 1')` gave ELU 1 with only 2.9 to 6.2 ms of CPU time ✅[^lab].

4. **Rule out garbage collection (GC).** Observe GC pauses with `new PerformanceObserver(cb).observe({ entryTypes: ['gc'] })`; the lab file is `node/snippets/gc.mjs`. Each entry's duration is the main thread's pause ✅[^node-perf-cc] ✅[^lab]. Alternatively, run `node --trace-gc app.mjs` for one line per collection ✅[^lab].

5. **Name the function with a CPU profile.**
   ```sh
   node --cpu-prof --cpu-prof-dir=prof app.mjs
   node research/javascript/event-loop-blocking/node/cpuprofile-top.mjs prof --top=5
   ```
   The second command prints self and total time per function. You can also load the `.cpuprofile` in the Chrome DevTools Performance panel ✅[^node-cli] ✅[^lab]. Read total time as well as self time: the builtins a culprit calls take part of its self time ✅[^lab].

6. **In a running service, use a watchdog worker.** `node/snippets/watchdog-min.mjs` notices a stalled pulse. It then connects to the main thread with `inspector.Session#connectToMainThread()`, sends `Debugger.enable` and `Debugger.pause`, and prints the paused call frames ✅[^node-inspector] ✅[^lab]. The requests reach a thread stuck in JavaScript as V8 interrupts ✅[^node-mti]. Three rules:
   - Keep the worker's interval running, because an inspector session does not keep the worker alive.
   - Do not block the worker's own event loop.
   - Resume at once ✅[^lab].

   Do not use `--report-on-signal` for this: its handler is a JavaScript listener that runs only after the block ✅[^node-report-js].

### Bun: what changes

7. **Measure.** The heartbeat of step 1 works as is ✅[^lab].
   - Skip ELU: Bun returns zeros, also for workers ✅[^bun-compat].
   - Bun's histogram records only the lateness beyond R, and nothing for an on-time tick ✅[^bun-timer]. So a block reads up to R short (step 3's code at R = 10: 100 ms → 90.07 to 90.11 ms). At R = 1 it reads the block minus 0.9 ms ✅[^lab].
   - Every call to `monitorEventLoopDelay()` returns the same object ✅[^bun-meld].

8. **Name the function.**
   - Run `bun --cpu-prof --cpu-prof-dir=prof app.ts`.
   - Read the culprit's share of samples, or deltas capped at twice the median (field `selfMsCapped` of `bun-deno/cpuprofile-top.mjs`). Do not read the Markdown report's milliseconds: the profile has no idle samples, so idle time is charged to its neighbours ✅[^lab].
   - Log collections with `BUN_JSC_logGC=1`. JavaScriptCore options come from `BUN_JSC_*` variables ✅[^bun-jscopts].
   - A watchdog worker detects the stall (`bun-deno/snippets/watchdog-worker.mjs`) but cannot read the main thread's stack. `--inspect` plus `Debugger.pause` answers only after the block ✅[^lab].

### Deno: what changes

9. **Measure.** The heartbeat works as is ✅[^lab]. Do not use `monitorEventLoopDelay`: it times one `yield_now()` round trip after each tick ✅[^tokio-eld] and caught 1 of 36 known blocks ✅[^lab] (16 of 36 natively on Windows x64, still not reliable ✅[^lab-win]). Do not use ELU either: it is a stub that returns 0 ✅[^deno-perfhooks]. For a utilization figure, use tokio's own counters, which Deno prints when asked ✅[^deno-tokio]. The commands:
   ```sh
   DENO_TOKIO_METRICS=1 DENO_TOKIO_METRICS_INTERVAL=500 deno run -A app.ts 2> metrics.txt
   grep -E "^ *(total_busy_duration|elapsed):" metrics.txt | paste - -
   ```
   `total_busy_duration` divided by `elapsed` is the JavaScript thread's busy share per interval ✅[^lab]. Deno's environment-variable page did not list the variable on 2026-12-03 ✅[^deno-env], so treat it as a debugging switch.

10. **Name the function.**
    - Run `deno run -A --cpu-prof --cpu-prof-dir=prof app.ts`.
    - Read the sum of the time deltas. The Markdown report multiplies samples by the nominal 1 ms ✅[^lab].
    - Log collections with `--v8-flags=--trace-gc` ✅[^lab].
    - To see the block while it happens, start with `--inspect` (default `127.0.0.1:9229` ✅[^lab]). From a Chrome DevTools Protocol client, send `Debugger.enable`, then `Debugger.pause` during the block, then read the call frames of `Debugger.paused` and send `Debugger.resume`. The client used was `bun-deno/inspect-pause-client.mjs` ✅[^lab].

### A browser page

11. **Measure.** Test each detector with a 100 ms busy-wait in a timer callback, not a 50 ms one: a 50 ms block got a `longtask` entry in only 5 of 9 Chrome runs ✅[^lab]. Then observe:
    - `long-animation-frame` (Chrome, Edge): `duration`, and `blockingDuration`, which is about the block minus 50 ms for one long task ✅[^loaf-spec].
    - `longtask`: names the frame only ✅[^longtasks].
    - A timer heartbeat (every browser, floor 4 to 8 ms) or gaps between `requestAnimationFrame` callbacks ✅[^lab].
    - `event` entries with `durationThreshold: 16`, only for trusted input such as a person, WebDriver or the DevTools protocol ✅[^event-timing] ✅[^lab].

    The fields of each are in [event-loop-lag-metrics.md](event-loop-lag-metrics.md).

12. **Name the function.**
    - A LoAF entry's `scripts[]` gives the entry point: `invoker`, `sourceURL`, `sourceCharPosition` and `forcedStyleAndLayoutDuration` ✅[^loaf-spec]. In the lab it named the listener (`BUTTON#b.onclick`), not the function the listener called ✅[^lab].
    - Record a DevTools Performance trace (over the protocol: `Tracing.start` ✅[^cdp-tracing]) or a CPU profile; they name the function ✅[^lab].
    - In the field, the `web-vitals` attribution build attaches LoAF entries to the slowest interaction ✅[^webvitals].

## Verify

Expected results from the lab's Phase 2 pass (ranges over 3 runs unless noted). If yours are far off, your meter is the problem, not the code: see Troubleshooting.

| # | Check | Expected |
|---|---|---|
| 1 | Heartbeat (step 1) with a 100 ms busy-wait | Node.js 1 ms heartbeat: 100.0 to 100.1 ms (container), 100.0 to 101.3 ms (macOS). Bun 100.06 to 104.10 ms, Deno 100.19 to 100.31 ms ✅[^lab]. Also measured on Windows x64: 100.1 to 102.0 ms in all three, natively and in WSL2 ✅[^lab-win] |
| 2 | Heartbeat with a 20 ms busy-wait | Node.js 20.1 to 20.4 ms. Bun 20.23 to 23.92 ms and Deno 20.20 to 23.52 ms, where the largest idle gap in the same window was 5.09 to 7.00 ms ✅[^lab] |
| 3 | Node.js histogram, R = 10 ms, one 100 ms block | `max` 100.1 to 112.1 ms; idle p50 13.4 to 13.9 ms in the container (interval plus delay) ✅[^lab] |
| 4 | Node.js ELU, one 100 ms block in a 1 s window | 0.114 to 0.119 ✅[^lab] |
| 5 | Bun histogram, R = 10 ms, one 100 ms block | `max` 90.07 to 90.11 ms (low by R); ELU 0 ✅[^lab] |
| 6 | Deno `DENO_TOKIO_METRICS` interval holding a 200 ms block | `total_busy_duration` 201.3 to 203.3 ms of about 505 ms; idle intervals 0.29 to 1.73 ms ✅[^lab] |
| 7 | Node.js `gc` entry for a forced full collection (`--expose-gc`, ~300 MB heap) | 58.0 to 80.4 ms, within 0.25 ms of the heartbeat gap ✅[^lab] |
| 8 | Node.js `--cpu-prof` (default 1000 µs interval) on a 503 to 505 ms block in `slowCulprit` | `slowCulprit` first: 488.4 to 501.4 ms self, 500.2 to 501.4 ms total ✅[^lab] |
| 9 | Bun and Deno `--cpu-prof` on a 300 ms block in `checksumAll` | `checksumAll` first in 3 of 3 runs. Bun capped deltas 300.9 to 304.4 ms; Deno sum of deltas 286.2 to 299.1 ms ✅[^lab] |
| 10 | Node.js watchdog (100 ms threshold, 1000 ms block) | stall seen 100.4 to 111.5 ms after the block began; `Debugger.paused` 20.4 to 20.8 ms later with `slowCulprit` on top, in 3 of 3 runs ✅[^lab] |
| 11 | Deno `--inspect`, `Debugger.pause` during a 3 s block | `Debugger.paused` 0 to 2 ms after the request; top frame `checksumAll` (3 of 3) ✅[^lab] |
| 12 | Chrome, 100 ms block in a timer callback | `longtask` 100 ms (3 of 3); LoAF `blockingDuration` 50 with script `TimerHandler:setTimeout`; timer heartbeat 100.1 to 100.3 ms (Firefox 102.54 to 103.2, WebKit 102 to 103) ✅[^lab]; WebKit on Windows 11 x64 (build 2311): 123 to 127 ms ✅[^lab-win]. In a focused window on Windows 11 x64 (Windows, 1 run, 2026-12-04): LoAF `duration` 104.6 ms in Chrome and 100.1 ms in Edge for the same block, `blockingDuration` 50 in both (macOS Chrome focused, 3 runs: `duration` 100.1 to 113.5 ms), and frames 7.1 to 7.3 ms apart (rAF gap p90) on the 144 Hz display against 17.5 to 17.6 ms on the Mac ✅[^lab-win] |

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Idle heartbeat gaps of about 15.5 ms on Windows (Node.js, Deno) | natively, Windows woke every sleep of the lab's laptop in 15.5 ms steps, `Atomics.wait` included; Bun slept in 1.6 ms steps and WSL2 containers in 1.1 ms ✅[^lab-win] | report only gaps of about 20 ms and more, expect a block to read up to one step (about 16 ms) long, and do not compare these gaps with macOS or Linux values |
| Idle heartbeat gaps of about 3 ms; small blocks never stand out | an idle virtual CPU takes about 3 ms to wake in the lab's VM; the floor moved to 1.053 ms only when the CPU never idled ✅[^lab] | accept blocks of about 20 ms and more as the resolution there; do not keep CPUs busy to hide it |
| `--cpu-prof-interval=100` gives no more samples in a container | the sampler waits on a timer, so samples came 2.1 to 3.0 ms apart at both 100 and 1000 µs ✅[^lab] ✅[^node-cpu-profiler] | profile longer runs, or on a host with a finer timer (1250 µs spacing at 1000 µs on macOS, one run) ✅[^lab] |
| Node.js histogram `max` about 12 ms although the process froze for 1 s | the block ran before the first tick after `enable()` or `reset()`; `spawnSync` and a 1 s batch read 11.2 to 12.0 ms ✅[^lab] | enable early, do not reset in the turn that blocks, and keep a heartbeat beside it |
| p99 looks normal while users wait | one block is one sample: p99 12.5 to 14.3 ms beside a 100 ms block ✅[^lab] | alert on `max` per window, or on the count of samples over a line |
| ELU near 1 with low CPU | the thread waits in a system call (`spawnSync`), outside the poll ✅[^lab] ✅[^node-elu-js] | check for synchronous calls; ELU is a time share |
| ELU always 0 | Bun and Deno return a hard-coded 0 ✅[^bun-compat] ✅[^deno-perfhooks] | use the heartbeat; in Deno also `DENO_TOKIO_METRICS` |
| Deno histogram near 0 ms through 250 ms stalls | it samples a `yield_now()` round trip ✅[^tokio-eld]; it caught 1 of 36 blocks ✅[^lab] | do not use it in Deno |
| Bun histogram `max` short of the block by about R | it records lateness beyond R only ✅[^bun-timer] | add up to R, or use `resolution: 1` |
| Profile report shows more milliseconds than the block lasted (Bun: 504 to 507 ms for 300) | no idle samples; gaps charged to neighbours ✅[^lab] | count samples or cap deltas at twice the median |
| Deno profile report disagrees with the block (248 to 304 ms for 300) | the report multiplies samples by 1 ms ✅[^lab] | sum the time deltas |
| Bun wrote `x.cpuprofile.cpuprofile` | Bun appends `.cpuprofile` to `--cpu-prof-name` (preliminary run) ✅[^lab] | pass the name without the extension |
| `--report-on-signal` report is late and has no JavaScript stack | its handler runs after the block: 1697 to 1707 ms after the signal, empty stack, 3 of 3 runs ✅[^lab] ✅[^node-report-js] | use the watchdog worker of step 6 |
| Watchdog exits silently or misses the stall | the worker's interval was cleared before the inspector replied, or the worker blocked its own loop ✅[^lab] | keep a timer in the worker; never busy-wait there |
| Bun or Deno watchdog cannot read the stack | Bun: `Debugger.enable` fails (`requires an active inspector`); Deno: `connectToMainThread not supported` ✅[^lab] | use `--cpu-prof`; in Deno, `--inspect` from outside |
| Bun `Debugger.pause` replies only after the block | Bun's inspector answers when the JavaScript thread returns to its loop, then pauses in the next callback ✅[^lab] | use `--cpu-prof` |
| Deno crashes after `monitorEventLoopDelay({ resolution: 0 }).enable()` | tokio panics on a zero period (preliminary run, exit 1) ✅[^lab] | use a resolution of 1 or more (Node.js and Bun reject 0) |
| Page: a 50 ms block has no `longtask` entry | the 50 ms test runs on Chrome's clock; 5 of 9 runs got one ✅[^lab] | calibrate with 100 ms |
| Page: no `event` entries | script-dispatched events (`el.click()`) are not trusted ✅[^event-timing] | click through WebDriver, the DevTools protocol or by hand |
| Page: interactions look faster headless than in a window | a visible Chrome window added 20 to 48 ms of presentation ✅[^lab] ✅[^cr-winperf] | judge INP (Interaction to Next Paint) in a real window or in the field |
| Page: a 250 ms heartbeat gap but no long task, under `scheduler.yield()` | yield continuations run before timer tasks ✅[^lab] | read it as "a timer had to wait", not "a task was long" |
| Firefox or WebKit: no `longtask` or LoAF | not supported there ✅[^lab] | use the heartbeat, `requestAnimationFrame` gaps and Event Timing |
| Not measured | bare-metal Linux; on Windows, an unfocused WebKit window, CPU profiles and the watchdog (visible Chrome, Edge and Firefox windows ran once per case on 2026-12-04); a watchdog pause during a long native call; why Deno's busy-CPU timer floor is 2.058 ms ✅[^lab] ✅[^lab-win] | measure on your own platform before relying on the floor values |

## Rollback

- Stop the meters in code: `h.disable()`, `clearInterval(probe)`, `observer.disconnect()`, `worker.terminate()` ✅[^node-perfhooks].
- Remove `--cpu-prof*`, `--inspect`, `--trace-gc`, `BUN_JSC_logGC` and `DENO_TOKIO_METRICS` from start commands, and delete the `.cpuprofile` files.
- If you keep a probe in production, budget for its cost, measured on an idle Node.js process in the container ✅[^lab]. It adds:
  - 1 ms heartbeat: 24 to 45 ms of CPU per second;
  - 10 ms heartbeat: 12 to 14 ms per second;
  - histogram at R = 10: 6 to 9 ms per second.
- In Bun and Deno a 1 ms heartbeat cost 1.6 to 4.4 % of one core ✅[^lab]. A 10 ms heartbeat still catches blocks of 20 ms and more ✅[^lab].

## Takeaways
- Calibrate every meter with a known 100 ms busy-wait before trusting it; expect about 100 to 104 ms. [rule-candidate]
- Use a heartbeat as the one meter that behaves the same in Node.js, Bun, Deno and pages; report gaps of 20 ms and more.
- In Node.js, alert on the histogram's `max` per window, never on p99 or the mean, and keep it enabled long before the operation. [rule-candidate]
- Do not ship dashboards on `eventLoopUtilization()` in Bun or Deno, or on `monitorEventLoopDelay` in Deno; they read 0 or near 0 during stalls. [rule-candidate]
- Name the culprit with `--cpu-prof`. Read self and total time; in Bun count samples, in Deno sum deltas.
- In a live Node.js service, catch the stack with a watchdog worker and `connectToMainThread()`, not with `--report-on-signal`.
- In pages, use LoAF `scripts[]` for the entry point and a trace for the function; test Event Timing with trusted input only. [rule-candidate]

## Verification status
- Verified: 121 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Performance measurement APIs (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/perf_hooks.html) — Node.js project, 2026. Rank 1. Backs: Goal & prerequisites (ELU, `samplePerIteration`), Rollback. [^node-perfhooks]
- [src/histogram-inl.h at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/histogram-inl.h) — Node.js project, 2026. Rank 1. Backs: Goal & prerequisites, Steps: one sample is interval plus delay, nothing on the first tick (lines 176 to 192). [^node-histogram-inl]
- [lib/internal/perf/event_loop_utilization.js at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/perf/event_loop_utilization.js) — Node.js project, 2026. Rank 1. Backs: Troubleshooting: active time is time since start minus poll idle time (lines 33 to 54). [^node-elu-js]
- [src/node_perf.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_perf.cc) — Node.js project, 2026. Rank 1. Backs: Steps: `gc` entries from V8 GC callbacks (lines 152 to 165, 194 to 245). [^node-perf-cc]
- [Command-line API (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/cli.html) — Node.js project, 2026. Rank 1. Backs: Goal & prerequisites, Steps: `--cpu-prof` and its flags. [^node-cli]
- [Inspector (v24.22.1)](https://nodejs.org/docs/v24.22.1/api/inspector.html) — Node.js project, 2026. Rank 1. Backs: Steps: `Session#connectToMainThread()`. [^node-inspector]
- [src/inspector/main_thread_interface.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/inspector/main_thread_interface.cc) — Node.js project, 2026. Rank 1. Backs: Steps: worker requests reach the main thread as V8 interrupts (lines 207 to 219). [^node-mti]
- [lib/internal/process/report.js at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/report.js) — Node.js project, 2026. Rank 1. Backs: Steps, Troubleshooting: the report is written by a JavaScript signal listener (lines 138 to 156). [^node-report-js]
- [deps/v8/src/profiler/cpu-profiler.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/profiler/cpu-profiler.cc) — Node.js project (copy of V8), 2026. Rank 1. Backs: Troubleshooting: the sampler waits on a timed condition variable between samples (lines 316 to 320). [^node-cpu-profiler]
- [Don't Block the Event Loop (or the Worker Pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) — Node.js project, living. Rank 1. Backs: Goal & prerequisites: one thread runs the JavaScript callbacks. [^node-dontblock]
- [docs/runtime/nodejs-compat.mdx at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/nodejs-compat.mdx) — Oven, 2026. Rank 1. Backs: Steps, Troubleshooting: ELU always zero, worker ELU a stub. [^bun-compat]
- [src/js/internal/perf_hooks/monitorEventLoopDelay.ts at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/internal/perf_hooks/monitorEventLoopDelay.ts) — Oven, 2026. Rank 1. Backs: Steps: one shared histogram object (L54–68). [^bun-meld]
- [src/runtime/timer/mod.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/timer/mod.rs) — Oven, 2026. Rank 1. Backs: Steps, Troubleshooting: records `actual − resolution` only (L430–464). [^bun-timer]
- [docs/project/benchmarking.mdx at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/project/benchmarking.mdx) — Oven, 2026. Rank 1. Backs: Goal & prerequisites: `--cpu-prof` writes a Chrome DevTools `.cpuprofile`. [^bun-bench]
- [src/jsc/bindings/ZigGlobalObject.cpp at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/ZigGlobalObject.cpp) — Oven, 2026. Rank 1. Backs: Steps: JavaScriptCore options from `BUN_JSC_*` (L306). [^bun-jscopts]
- [runtime/tokio_util.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs) — Deno authors, 2026. Rank 1. Backs: Steps: `DENO_TOKIO_METRICS` and its interval (L95–98, L148). [^deno-tokio]
- [ext/node/polyfills/perf_hooks.js at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/ext/node/polyfills/perf_hooks.js) — Deno authors, 2026. Rank 1. Backs: Steps, Troubleshooting: the ELU stub (L203–204). [^deno-perfhooks]
- [tokio-eld 0.3.0, src/lib.rs](https://docs.rs/crate/tokio-eld/0.3.0/source/src/lib.rs) — crate author (published source), 2024. Rank 1. Backs: Steps, Troubleshooting: tick, clock, `yield_now()`, record (L101–118). [^tokio-eld]
- [Environment variables](https://docs.deno.com/runtime/reference/env_variables/) — Deno project, living (read 2026-12-03). Rank 1. Tier B: the project's own docs. Backs: Steps: `DENO_TOKIO_METRICS` is not listed. [^deno-env]
- [CPU profiling](https://docs.deno.com/runtime/fundamentals/cpu_profiling/) — Deno project, living (read 2026-12-03). Rank 1. Tier B: the project's own docs. Backs: Goal & prerequisites: Deno's `--cpu-prof` flags. [^deno-cpuprof]
- [Long Tasks API](https://wicg.github.io/longtasks/) — WICG (Web Platform Incubator Community Group), Draft Community Group Report 2026-11-23. Rank 1. Backs: Steps: attribution names the frame, not the script. [^longtasks]
- [Long Animation Frames API](https://w3c.github.io/long-animation-frames/) — W3C Editor's Draft, 2026-10-20. Rank 1. Backs: Steps: `blockingDuration` and `scripts[]` fields. [^loaf-spec]
- [Event Timing API](https://w3c.github.io/event-timing/) — W3C Editor's Draft, 2026-11-13. Rank 1. Backs: Goal & prerequisites, Steps, Troubleshooting: trusted events only, 16 ms minimum threshold. [^event-timing]
- [HTML Standard: timers](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timer-initialisation-steps) — WHATWG, living. Rank 1. Backs: Goal & prerequisites: the 4 ms clamp after five nested timers. [^html-timers]
- [window_performance.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/timing/window_performance.cc#1258) — The Chromium Authors, 2026. Rank 1. Backs: Troubleshooting: Event Timing ends at the presentation timestamp (lines 905–906). [^cr-winperf]
- [Chrome DevTools Protocol: Tracing.start](https://chromedevtools.github.io/devtools-protocol/tot/Tracing/#method-start) — ChromeDevTools, living. Rank 1. Backs: Steps: recording a trace over the protocol. [^cdp-tracing]
- [web-vitals](https://github.com/GoogleChrome/web-vitals#attribution-build) — GoogleChrome (the library's own repository), v6.2.3, 2026. Rank 1. Backs: Steps: the attribution build attaches LoAF entries. [^webvitals]
- Lab: `research/javascript/event-loop-blocking/node/`, `bun-deno/` and `browser/` (scripts, `pass.sh`, outputs in `out/`, snippets in `snippets/`).
  - **Node.js:** Phase 2 pass of 2026-12-03 00:46 to 00:57, GC lines re-run 01:29 to 01:30. Node.js 24.22.1 in `node:24.22.1-bookworm-slim`, plus 22.23.4, 24.22.1 and 25.7.0 on macOS 26.1. One-minute load 1.79 to 2.98.
  - **Bun and Deno:** Phase 2 pass of 2026-12-03 00:57 to 01:10. Bun 1.4.5, Deno 2.9.8, Node.js 24.22.1 as reference. 109 runs, load gate reached in 108, one-minute load 1.85 to 4.31.
  - **Browsers:** Phase 2 pass of 2026-12-03 03:42 to 10:04. Chrome 158.0.8127.108, Edge 158.0.4370.45, Firefox 161.0.1, WebKit 625.1.21. One-minute load 1.65 to 3.87 for the timing runs (before and after each run).
  - **Conditions:** Apple M2; containers in an OrbStack VM with 8 vCPUs and `--network none`; one timing run at a time under a load gate.
  - **Preliminary (Phase 1, one run each):** quoted where marked: the macOS profile spacing, Bun's double `.cpuprofile` suffix, Deno's `resolution: 0` crash, Deno's help text.
  - **Snippet checks (correctness only, no timing quoted):** this doc's two snippets (`bun-deno/snippets/howto-heartbeat.mjs` in Node.js, Bun and Deno; `howto-meters.mjs` in Node.js) ran once on 2026-12-03 10:55, output in `bun-deno/snippets/check-howto.txt`.

  Backs: every ✅[^lab]. [^lab]
- Lab, Windows: `research/javascript/event-loop-blocking/windows/` (`RESULTS.md`, `pass.ps1`, `pass.log`, ported tools in `tools/`, raw outputs in `node/`, `bun-deno/` and `browser/` as `out.tar.gz`), second lab of 2026-12-03 14:17 to 15:28 on Windows 11 Pro x64 (Intel Core i7-10750H, 12 logical CPUs): Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8 natively and in Docker Desktop's WSL2 VM (linux amd64); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless. One run at a time, 3 runs per timing case (the API-presence and support checks once), each started below 20 % total CPU; all runs exit 0. WebKit part, 18:23 to 18:47: Playwright's WebKit build 2311 (playwright-core 1.61.1) in a visible, focused window, 12 runs for this doc, all exit 0, each started below 20 % total CPU (§9 of `RESULTS.md`). Windowed part, 2026-12-04 00:33 to 00:51: Chrome and Edge in a focused window, Firefox in a visible one, one run per case (V's shortened plan), each started below 20 % total CPU, all exit 0, numbers printed by `tools/compare-t168b.mjs` (`compare-t168b.txt`, raw outputs `browser/out-t168b.tar.gz`, §10 of `RESULTS.md`). Rank 1. Primary measurement. Backs: every ✅[^lab-win]. [^lab-win]
- `knowledge/js-runtime/event-loop-blocking/measuring-event-loop-blocking-deep-dive.md` — the deep dive this doc was synthesized from: every calibration table, source line and snippet, with Phase 1 values on record.

## Related
- [measuring-event-loop-blocking-deep-dive.md](measuring-event-loop-blocking-deep-dive.md) — deep dive A, the full evidence behind every step.
- [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md) — deep dive B, these meters applied to downloads.
- [event-loop-lag-metrics.md](event-loop-lag-metrics.md) — the meters as lookup tables.
- [what-runs-on-the-event-loop-thread.md](what-runs-on-the-event-loop-thread.md) — which work runs on the JavaScript thread, per runtime and browser.
- [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md) — the download verdict.
- [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md) — thread-pool saturation (`JN-E1`), `setImmediate` yielding (`JN-E3`), `*Sync` calls in handlers (`JN-E6`).
- [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md) — moving CPU work off the main thread.
- [browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md) — long tasks and `scheduler.yield` (`JB-R7`), INP (`JB-R9`).
- [measuring-performance.md](../../javascript/best-practices/measuring-performance.md) — headless Chrome and background tabs (`JE-M13`).
- [blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md) — the same problem in other languages.
- [debugging-profiling-and-telemetry.md](../../deno/advanced/debugging-profiling-and-telemetry.md) — Deno's inspector and `--cpu-prof` in general.
- [watch-hot-and-debugging.md](../../bun/fundamentals/watch-hot-and-debugging.md) — Bun's inspector.
