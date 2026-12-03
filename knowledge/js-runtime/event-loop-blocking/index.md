---
schema: topic-index/v1
kind: subtopic
topic: js-runtime/event-loop-blocking
last-updated: 2026-12-03
---

# Event-loop blocking in Node.js, Bun, Deno and browsers

How to tell whether an operation blocks the thread that runs JavaScript, how long it blocks, and which function does it, in Node.js, Bun, Deno and browser pages; and whether a download needs a worker thread or Web Worker. Two deep dives hold the full investigation: every meter (`monitorEventLoopDelay`, event-loop utilization, garbage-collection entries, CPU profiles, a watchdog worker, `longtask`, Long Animation Frames, Event Timing, heartbeats) calibrated against known blocks, and the download path traced from source and measured per runtime and browser. Four typed docs distil them. Every number comes from one lab on an Apple M2 laptop, run one measurement at a time on 2026-12-03: Node.js 24.22.1 (and 22, 25 on macOS), Bun 1.4.5 and Deno 2.9.8 in Linux containers; Chrome 158, Edge 158 and Firefox 161.0.1 headless; Chrome in a focused window and WebKit (Playwright build 2311) in a visible window, with the later browser-saved download and HTTPS cases in headless WebKit; and the server downloads once more over an emulated link (netem on loopback: RTT 20 ms, and RTT 50 ms with 1% loss). A second lab the same day on a Windows 11 x64 laptop (Intel Core i7-10750H) repeated the core cases: Node.js, Bun and Deno natively and in WSL2 (Windows Subsystem for Linux 2) containers, the server downloads also over a shaped WSL2 loopback, and headless Chrome, Edge and Firefox, and later that evening WebKit (Playwright build 2311) in a visible window and headless; its results stand beside the macOS ones in each doc. Lab scripts and outputs: `research/javascript/event-loop-blocking/` (the Windows run in `windows/`). Not covered: windowed Chrome, Edge and Firefox on Windows, bare-metal Linux (both labs ran Linux in a VM), phones, physical networks, browsers over an emulated link, and the general event-loop phases (see the related docs).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [measuring-event-loop-blocking-deep-dive.md](measuring-event-loop-blocking-deep-dive.md) | deep-dive | Four questions and the detectors that answer them; what one value of each meter is, from source; calibration against blocks of 5 to 250 ms in Node.js, Bun, Deno, Chrome, Edge, Firefox and WebKit; heartbeat floors (1.3 ms macOS, about 3 ms in OrbStack containers, 4 to 8 ms in pages; on Windows 15.5 ms for native Node.js and Deno, 1.6 ms for Bun, 1.1 ms in WSL2 with Deno's timers at 2.1 ms, 16 ms in WebKit pages); finding the culprit five ways (two fail); window versus headless for Event Timing | verified |
| [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md) | deep-dive | Does a download block the main thread? Who reads the socket, decrypts TLS, parses HTTP, decompresses and builds the body in each runtime and browser; five kinds of main-thread cost measured; workers with transfer and with structured clone; a blocked page stopping its own download; the same verdicts on Windows x64, where native Node.js streams in turns of about 25 ms and WebKit holds the page far longer on gzip, `text()` and `blob()` | verified |
| [what-runs-on-the-event-loop-thread.md](what-runs-on-the-event-loop-thread.md) | concept | Which work runs on the JavaScript thread and which elsewhere, per runtime (libuv, Bun's threads, Deno's Tokio runtime) and per browser; why "async" does not mean "off the JavaScript thread" | verified |
| [event-loop-lag-metrics.md](event-loop-lag-metrics.md) | reference | Lookup tables for every server meter and page detector: what one sample is, unit, limits, what it misses, support per runtime and browser, heartbeat floors, calibration results | verified |
| [measure-event-loop-blocking.md](measure-event-loop-blocking.md) | how-to | Find out whether an operation blocks, for how long and which function does it: calibrate, measure, attribute, in Node.js, Bun, Deno and a page | verified |
| [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md) | concept | The answer to "a download needs no worker": half right; where each runtime and browser does the network work, the end-of-body stalls, and what a worker changes | verified |

## References
- [Don't Block the Event Loop (or the Worker Pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) — Node.js project, living. Backs: subtopic scope (server runtimes).
- [Long Animation Frames API](https://w3c.github.io/long-animation-frames/) — W3C Editor's Draft, living. Backs: subtopic scope (pages).
- `research/javascript/event-loop-blocking/` — the lab: brief, scripts, pass files, raw outputs and the per-area findings.

## Related
- [../index.md](../index.md) — JavaScript runtime internals (V8 deep dives, worker pools, promise rejections).
- [../../javascript/best-practices/nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md) — practices for the Node.js event loop and thread pool (microtask starvation, `setImmediate`, `*Sync` calls).
- [../../javascript/best-practices/browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md) — long tasks, `scheduler.yield()` and INP as practices.
- [../../concurrency/blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md) — the same problem in asyncio and Tokio.
- [../../javascript/async/event-loop-and-async-await.md](../../javascript/async/event-loop-and-async-await.md) — the event loop and microtasks in general.
