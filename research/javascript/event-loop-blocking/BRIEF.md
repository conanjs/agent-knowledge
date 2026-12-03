# Brief: event-loop blocking across Node.js, Bun, Deno and browsers (shared by every agent of this run)

Written 2026-12-02 by the coordinator. Read all of it before you start. Paths below are relative to the worktree root
`~/workspace/agent-knowledge/.claude/worktrees/js-event-loop-blocking-125208` (call it `$W`); the lab folder
`research/javascript/event-loop-blocking/` is `$LAB`.

## 1. What V (the owner) asked for

Deep-dive articles and synthesized docs about **event-loop blocking** in JavaScript, across Node.js, Bun, Deno and browsers:

1. **Detection and measurement.** How to tell whether an operation really blocks the event loop, and how to measure how long
   (event-loop lag / delay).
2. **Best practices and runnable code** for measuring blocking, in server runtimes and in browsers, including profiling.
3. **Hypothesis check, with proof.** "Purely downloading a file needs no worker thread / Web Worker, because network I/O and
   buffering are done asynchronously by C++ / OS background threads (libuv, the OS network stack, browser network threads)
   without occupying the main JavaScript thread." Prove or disprove it rigorously, with the mechanism and with measurements,
   including the edge cases where downloading still puts pressure on the main thread: per-chunk callbacks, garbage-collection
   pauses, large buffer allocations and copies, decoding and parsing, TLS (Transport Layer Security) decryption, compression.

## 2. Doc map (what will be written, and by whom)

All docs go to `knowledge/js-runtime/event-loop-blocking/` (a new subtopic). The knowledge base is in English.

| Doc | Schema / type | Built from areas |
|---|---|---|
| `measuring-event-loop-blocking-deep-dive.md` (deep dive A) | `deep-dive/v1`, `ranked-sources: true` | `node` (W1), `bun-deno` (W2), `browser` (W3) |
| `downloads-and-the-main-thread-deep-dive.md` (deep dive B) | `deep-dive/v1`, `ranked-sources: true` | `download-server` (W4), `download-browser` (W5) |
| `what-runs-on-the-event-loop-thread.md` | `knowledge-doc/v1` concept | synthesized later from A and B |
| `event-loop-lag-metrics.md` | `knowledge-doc/v1` reference | synthesized later from A |
| `measure-event-loop-blocking.md` | `knowledge-doc/v1` how-to | synthesized later from A |
| `downloads-and-the-main-thread.md` | `knowledge-doc/v1` concept | synthesized later from B |
| `index.md` | `topic-index/v1` | coordinator |

**Phases.**
- **Phase 1 (now):** research and lab building for your area. Output: your area folder with scripts, a `pass.sh`, preliminary
  outputs, and `findings.md` (format in §6). **No doc text yet.**
- **Phase 2:** the coordinator runs every area's `pass.sh` as one sequential background job on a quiet machine (one timing run
  at a time, load gate, `uptime` logged). Only the numbers of this pass are quoted in the docs.
- **Phase 3:** the coordinator messages you to write your part of the deep dive from your findings and the Phase 2 outputs.

**Existing docs: link to them, never copy them** (knowledge-base rule KB-8). Read their Summary and the parts named here so you
know what is already covered:
- `knowledge/javascript/best-practices/nodejs-event-loop-and-threads.md`: `JN-E1` (thread-pool saturation by `pbkdf2`),
  `JN-E3` (microtask starvation; `setImmediate` yielding; cross-engine microtask timings), `JN-E6` (`*Sync` APIs in handlers).
- `knowledge/javascript/best-practices/browser-rendering-and-interaction.md`: `JB-R7` (long tasks over 50 ms, `scheduler.yield`),
  `JB-R8` (`isInputPending` outdated), `JB-R9` (input-to-paint time, INP).
- `knowledge/javascript/best-practices/nodejs-streams-buffers-and-io.md` (backpressure, `Buffer.concat` once),
  `nodejs-worker-threads.md` (moving CPU work to workers, transferring buffers), `measuring-performance.md` (`JE-M13`: headless
  Chrome and background tabs; `JE-M10`/`JE-M11`: reading heap and buffer memory).
- `knowledge/concurrency/blocking-in-async-runtimes.md` (cross-language concept), `knowledge/javascript/node/node-services-deep-dive.md`
  §1 (runtime model, a 200 ms block delaying a health check), `knowledge/bun/internals/event-loop-and-scheduling.md`,
  `knowledge/deno/internals/runtime-architecture.md`, `knowledge/linux/networking/io-multiplexing-epoll-io-uring.md`.
New material may restate one line of these with a link; anything longer is a link.

## 3. Knowledge-base rules that shape your findings

- **Own words.** Quotes at most 2 sentences, always with their source. Never paste documentation text.
- **Every claim is one of:** verified by a lab run (script + output in your folder), verified by a source (URL + exact quote),
  or marked unverified. No claim from memory without one of these.
- **Source ranks** (`frameworks/knowledge/schemas/_system.md` §4.1; read §4.1). Run
  `node $W/frameworks/knowledge/tools/classify-source/classify-source.mjs <url> …` for every URL you keep. Tier B (no rule)
  ratings that earlier docs of this knowledge base used: project docs and source of the project the claim is about are Rank 1
  (`docs.libuv.org`, `bun.com/docs`, `docs.deno.com`, `chromium.googlesource.com`, `source.chromium.org`, `searchfox.org` for
  Firefox source, W3C/WHATWG specs at `w3c.github.io`, `html.spec.whatwg.org`, `fetch.spec.whatwg.org`, `streams.spec.whatwg.org`);
  `web.dev` is Rank 4; `developer.chrome.com` is Rank 1 for a claim about Chrome's own behaviour or API and Rank 4 for general
  advice; MDN is Rank 3; GitHub issues, pull requests and discussions, Stack Overflow, Medium and personal blogs are Rank 6.
  The deep dives use the six numbered headings; the mechanism section (`## 3. How it works`) and reference section
  (`## 5.`) may cite only Rank 1 to 4, mental model and worked examples Rank 1 to 5, and the pitfalls section (`## 6.`) Rank 1 to 6.
  So a mechanism claim needs a Rank 1 to 4 source or a lab result.
- **Source code as evidence:** link the file at the exact released tag of the build the lab ran, never `main`, e.g.
  `https://github.com/nodejs/node/blob/v24.22.1/src/node_perf.cc`, `https://github.com/libuv/libuv/blob/v1.52.1/src/unix/stream.c`,
  `https://github.com/oven-sh/bun/blob/bun-v1.4.5/...`, `https://github.com/denoland/deno/blob/v2.9.8/...`; for Chromium a tag or
  commit matching Chrome 158 if you can find it (otherwise say which revision you read). Quote the line(s) that back the claim.
- **Plain English for readers:** every abbreviation spelled out at first use (ELU = event-loop utilization); every technical term
  gets a one-line analogy and a concrete artifact (code, an output line). Put these in findings so writers can reuse them.
- **No company names, hosts or secrets.**
- **Conflicts:** when sources disagree or a source disagrees with the lab, record both with ranks; do not pick silently.

## 4. Lab rules

**Where.** Your area folder `$LAB/<area>/`. Do not edit other areas' folders. Shared files in `$LAB/lib/` and `$LAB/tools/`
belong to the coordinator: you may add new files there with your area as prefix (`lib/node-…`), but do not change existing
ones; if one needs a change, say so in your final report.

**Shared helpers.**
- `lib/probe.mjs`: `startHeartbeat({ intervalMs, longGapMs })` (a self-re-arming timer; reports gaps between ticks: p50, p90,
  p99, max, counts over 16/50/100 ms, the long spans with start times, and marks), `busyWait(ms)`, `runtimeInfo()`, `emit(obj)`
  (one JSON line), `yieldToLoop()`. It runs unchanged in Node.js, Bun, Deno and pages (`import '/lab/lib/probe.mjs'` in a page).
  Use it in every area so numbers compare across runtimes; put each runtime's native metric beside it. Smoke run (2026-12-02,
  a 100 ms `busyWait` inside a 1 ms heartbeat): max gap 101.5 ms (Node.js 24.22.1 macOS), 103.2 ms (Node.js container),
  100.3 ms (Bun), 103.6 ms (Deno), 100.3 ms (headless Chrome 158), 101.9 ms (headless Firefox 161). Gap floor (p50): 1.2 ms on
  macOS Node.js, **3 ms in every Linux container** (so a container heartbeat cannot resolve blocks under about 3 ms; find out
  why if your area depends on it), about 4 to 4.5 ms in pages (nested-timer clamp).
- `tools/browser-run.mjs`: runs one script in a real browser page served from `127.0.0.1` with a throwaway profile; prints the
  page's `console.log` lines. Read its header. Added for this run: `--routes=<file.mjs>` (your module's
  `export async function handle(req, res, url)` answers extra requests, return `true` when handled), `--coi` (cross-origin
  isolation headers), and `/lab/<path>` serving any file of `$LAB` (module imports, worker scripts). Async scripts set
  `globalThis.__manualFinish = true` and call `__finish()` at the end.
- `tools/timed.sh <cmd…>`: runs one command while holding the machine-wide lab lock (shared with other sessions' labs).
  **Every run whose result is a time goes through it**, including your preliminary runs.
- `tools/quiet.sh <out-base> <cmd…>`: the Phase 2 wrapper (lock + load gate + `uptime` before/after + `.out/.err/.rc/.load`).
  You only reference it in `pass.sh`; do not run whole passes yourself.
- `tools/make-cert.sh`: already run; `certs/cert.pem` and `certs/key.pem` are a throwaway self-signed pair for `localhost` and
  `127.0.0.1` (git-ignored). Clients must trust it explicitly (`NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem`, a `ca` option,
  `--cert` for Deno, `NODE_EXTRA_CA_CERTS` also works in Bun); never disable certificate checks globally.

**Runtimes on this Mac (Apple M2, 8 cores, macOS 26.1; nothing may be downloaded or installed: no image pulls, no npm/jsr packages).**
- Node.js in a container (primary Linux build):
  `docker run --rm --network none -v "$LAB":/lab -w /lab node:24.22.1-bookworm-slim node <script>`
  (Node.js 24.22.1, V8 13.6.233.17, libuv 1.52.1, OpenSSL 3.5.9; the Docker VM is OrbStack, 8 CPUs, 8 GB memory).
  `node:24.22.1-alpine` also exists.
- Node.js on macOS (kqueue instead of epoll): `~/.nvm/versions/node/v22.23.4/bin/node`, `v24.22.1`, `v25.7.0`.
- Bun 1.4.5 (JavaScriptCore): `docker run --rm --network none -v "$LAB":/lab -w /lab oven/bun:1.4.5 bun <script>`.
- Deno 2.9.8 (V8 15.0): `docker run --rm --network none -e DENO_NO_UPDATE_CHECK=1 -v "$LAB":/lab -w /lab denoland/deno:alpine-2.9.8 deno run -A <script>`.
- Browsers, headless now: `node tools/browser-run.mjs --browser=chrome|edge|firefox --mode=headless --browser-flags="--disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows" [--module] [--routes=<area>/routes.mjs] [--coi] <script.js>`
  (Chrome 158.0.8127.108, Edge 158.0.4370.45, Firefox 161.0; the Firefox flags do not apply to Firefox, pass none). The runner
  turns Firefox's timer-precision reduction off (`privacy.reduceTimerPrecision=false`): say so wherever a Firefox time is used.
- **Windowed runs are deferred** (V's decision: headless now, windowed later). WebKit (Playwright's build 2311) runs only in
  `--mode=visible`, so it is windowed too. Write the windowed commands into `pass.sh` under a line `# WINDOWED` (Chrome
  `--mode=visible` or `focused`, WebKit `--mode=visible`), but do not run them. They will be run when V is at the keyboard.
- Also available if useful: the macOS `jsc` shell (`/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc`).

**Isolation and network.** Containers run with `--network none` (loopback works inside, so a server and a client can be two
processes in one container). Browser pages talk only to the runner's `127.0.0.1` server. Web research may read public
documentation and source sites; nothing else goes out. Never put anything personal in a URL.

**Discipline.**
- Log `uptime` before and after each preliminary timing run, next to its output, in `<area>/prelim/`.
- Calibrate every method against a known truth first: `busyWait(5|20|50|100|250)` at known times, and report what the method
  says for each. A method is only trusted for the sizes it resolved.
- One run at most 60 s; your whole `pass.sh` at most about 15 minutes; 3 repetitions per timing case unless a case is costly.
  Keep each process under 1.5 GB of memory (the Docker VM has 8 GB).
- `/tmp` is wiped on reboot: keep everything in `$LAB`. Large generated files go to a git-ignored folder; tell the coordinator
  its name.
- Lines of `pass.sh`: `"$Q" "$LAB/<area>/out/<case>-<n>" <command…>` with `Q="$LAB/tools/quiet.sh"`; the script sets `LAB` and
  `Q` itself and is runnable as `sh <area>/pass.sh` from `$LAB`. Headless lines first, then `# WINDOWED` lines.
- Raw outputs are one JSON object per line where possible (`emit`), so writers can quote exact values.

## 5. Your area's questions

### W1 `node`: detecting and measuring blocking in Node.js
- Define precisely: event-loop delay (lag), event-loop utilization (ELU), a "block" vs ordinary busy time; why an async API can
  still block (its synchronous part), and why a fast call can still saturate the loop (many short callbacks).
- `perf_hooks.monitorEventLoopDelay({ resolution })`: how Node.js 24 implements it (source at `v24.22.1`), what exactly one
  sample is, units (nanoseconds), the default and minimum resolution, what it misses or over-reports; percentiles, `max`,
  `exceeds`, `reset()`. Calibrate at resolutions 1, 10 and 20 ms against known blocks of 5, 20, 50, 100 and 250 ms.
- `performance.eventLoopUtilization()`: how it is computed (libuv `uv_metrics_idle_time`), delta usage, what values a 100 ms
  block in a 1 s window gives; in a worker (`worker.performance.eventLoopUtilization()`); why ELU near 1 with low CPU is possible
  (`spawnSync` example in the docs).
- The probe heartbeat at 1 ms and 10 ms intervals: accuracy and its own cost (ELU and `process.cpuUsage()` with the probe on
  versus off). Why the container gap floor is 3 ms.
- Garbage collection as blocking: `PerformanceObserver` with `entryTypes: ['gc']` (kinds, durations), `--trace-gc`.
- **Finding the culprit**: `--cpu-prof` (+ `--cpu-prof-interval`), parsing the `.cpuprofile` with a small script to show the top
  self-time function of a known block; `node --report-on-signal` / `process.report` while the main thread is blocked (does the
  report get the blocking function's JavaScript stack?); a watchdog in a worker thread that detects a stalled main thread
  (shared-memory heartbeat with `Atomics`) and whether it can capture the main thread's stack (for example
  `inspector.Session#connectToMainThread()` + `Debugger.pause`, or `Profiler`); `--trace-event-categories`. Verify each
  empirically and record which ones fail.
- Production metrics: OpenTelemetry semantic conventions for Node.js runtime metrics (`nodejs.eventloop.*`), what they are
  built on. Thresholds: find what official sources say about what counts as too long on a server; do not invent one.
- Matrix: the container build first; then host 22.23.4, 24.22.1 and 25.7.0 for API availability and defaults.

### W2 `bun-deno`: detecting and measuring blocking in Bun and Deno
- Run the probe calibration (blocks of 5, 20, 50, 100, 250 ms; heartbeat at 1 and 10 ms) in Bun 1.4.5 and Deno 2.9.8.
- Which Node.js measurement APIs exist and work in each (by running them, then by their docs and source at the pinned tags):
  `perf_hooks.monitorEventLoopDelay` (present? accurate? zeros? throws?), `performance.eventLoopUtilization`,
  `PerformanceObserver` `gc` entries, `process.cpuUsage`, `setImmediate`. Build a support matrix with the exact behaviour.
- Profiling and finding the culprit: Bun (`--inspect`, a CPU-profile flag if 1.4.5 has one: check `bun --help`, JavaScriptCore
  environment variables documented by Bun), Deno (`--inspect`, CPU profiling flag if 2.9.8 has one: check `deno run --help`,
  `--v8-flags=--prof`/`--trace-gc`, built-in OpenTelemetry: does it export any event-loop metric?). Verify what works headless in
  a container.
- Architecture, from source at the tags: which thread runs JavaScript, which runs the event loop's I/O polling, what goes to a
  thread pool (Bun's thread pool and its HTTP client thread; Deno's tokio current-thread runtime and `spawn_blocking` pool; V8
  platform threads for garbage collection). This feeds both deep dives: write it carefully, with quotes.
- Timer granularity of `setTimeout(fn, 1)` in each runtime (the gap floor), and what it means for a heartbeat probe there.

### W3 `browser`: detecting and measuring blocking in browser pages
- APIs and what they report, with spec (Rank 1) and support: Long Tasks (`longtask`, threshold, attribution), Long Animation
  Frames (`long-animation-frame`: `duration`, `blockingDuration`, `renderStart`, `styleAndLayoutStart`, `scripts[]` with
  `invoker`, `sourceURL`, `forcedStyleAndLayoutDuration`), Event Timing (`event`, `durationThreshold` minimum 16 ms, how INP is
  derived), `requestAnimationFrame` gaps, timer and `MessageChannel` heartbeats, `scheduler.postTask` / `scheduler.yield`
  (only as the fix; link `JB-R7`), `performance.now()` resolution with and without cross-origin isolation.
- Support matrix measured in Chrome 158, Edge 158 and Firefox 161 headless (`PerformanceObserver.supportedEntryTypes`, plus
  whether entries actually arrive); WebKit prepared as a windowed command.
- Calibration: blocks of 20, 50, 100 and 250 ms placed in a timer task, in a `requestAnimationFrame` callback, in a microtask
  chain, and as forced style/layout; for each, what `longtask`, LoAF (`blockingDuration` and script attribution), rAF gaps
  and the heartbeat report. Check whether headless Chrome produces animation frames and LoAF entries at all, and say so.
- Event Timing / INP needs trusted input: script-dispatched events do not count. Find out whether trusted input can be sent in
  headless mode (the runner opens the DevTools protocol only for windowed modes; you may write a separate small runner in your
  folder that starts headless Chrome with `--remote-debugging-port` and uses `Input.dispatchMouseEvent`); otherwise prepare it
  as a windowed command.
- A busy Web Worker does not delay the page's main thread: show it (heartbeat on the main thread while a worker spins), and
  measure the worker's own loop with the probe inside the worker.
- Profiling: how to find the blocking script (LoAF script attribution; a DevTools Performance trace; recording a trace over
  the DevTools protocol, `Tracing.start`, from your runner if feasible), and field measurement (the `web-vitals` library's
  attribution build: cite its official repository).

### W4 `download-server`: does downloading block the event loop in Node.js, Bun and Deno?
- **Mechanism from source at the tags**, per runtime: who reads the socket (libuv polls sockets with epoll/kqueue **on the loop
  thread**, and the thread pool is not used for network I/O: find libuv's own statement), where the read buffer comes from
  (64 KiB `alloc_cb`?), where TLS decryption runs (Node.js `TLSWrap`/OpenSSL on the main thread?), HTTP parsing (llhttp in
  `node:http`; what undici's `fetch` uses), decompression (`zlib` streams on the thread pool), file writes
  (`fs.createWriteStream` on the thread pool). Bun: is `fetch` served by a separate HTTP client thread (source at `bun-v1.4.5`)?
  What does Bun's `node:http` client use? Deno: are `fetch` socket reads and rustls decryption polled on the JavaScript thread
  by the current-thread tokio runtime, or elsewhere?
- **Lab design**: a server process (separate from the client process, same container) that serves N bytes at an optional rate
  limit, plain HTTP and HTTPS, optional gzip, plus a large JSON body. A client that measures on its own main thread, while
  downloading: the probe (1 ms heartbeat: max and p99 gap, long spans), ELU and `monitorEventLoopDelay` where available, GC
  entries (Node.js: `PerformanceObserver` `gc`; other runtimes: their trace flags if they work), peak `rss`/`heapUsed`/
  `external`/`arrayBuffers`, throughput, chunk count and mean chunk size, and the latency of a cheap HTTP endpoint served by
  the same client process during the download (the realistic "server that also downloads" case).
- **Variants** (keep the set small enough for ≤ 15 minutes): `node:http` get with chunks discarded; piped to a file with
  `stream.pipeline`; chunks collected and joined with `Buffer.concat`; `fetch` + `arrayBuffer()`; `fetch` body reader loop
  discarding; `fetch` + `text()`; `fetch` + `json()` of a large JSON body; HTTPS for the discard and `arrayBuffer` cases;
  gzip-encoded body through `fetch`; SHA-256 of each chunk; the `arrayBuffer` and `json` cases moved into a worker thread with
  the result transferred (or structured-cloned, to show that cost). Sizes: 256 MiB and 1 GiB for bytes (fewer for slow cases),
  about 64 to 128 MiB of JSON. Rates: unlimited loopback, and a limit of about 50 MB/s that models a real network.
  Run the same client in Node.js 24.22.1 (container), Bun 1.4.5 and Deno 2.9.8 (use `fetch` everywhere, `node:http` where the
  runtime supports it).
- **Verdict**: a table per runtime: which variants keep the main thread responsive (max gap and p99) and which do not, and the
  measured cause (allocation, copy, parse, decrypt, garbage collection). State exactly which part of the hypothesis holds and
  which does not, and what a worker thread changes (it does not make I/O faster; it moves per-chunk and parsing work).

### W5 `download-browser`: does downloading block the main thread in browsers?
- **Mechanism from sources**: Chrome's network service (separate process) and how response bytes reach the renderer (Mojo data
  pipes), where gzip/brotli decoding happens, what `response.blob()` keeps in the browser process versus `arrayBuffer()` in
  the renderer's memory, which steps of `text()`/`json()` run on the main thread; Firefox (Necko on the socket thread of the
  parent process, data sent to the content process); WebKit (the Networking process). Rank 1 sources: Chromium docs and source,
  searchfox, WebKit source, the Fetch and Streams specs.
- **Lab**: a `routes.mjs` for the runner serving N bytes at an optional rate, optional gzip, and a large JSON body. Page
  variants: `arrayBuffer()`, `blob()`, `text()`, `json()`, a body reader loop discarding chunks, a reader loop that keeps chunks
  and joins them, `XMLHttpRequest` with `responseType = 'arraybuffer'`, a dedicated Worker that downloads with `arrayBuffer()`
  and transfers the result, a Worker that runs `json()` and posts the object back (structured clone on the main thread). Sizes
  64 MiB, 256 MiB and 1 GiB (as far as the browser allows), rates unlimited and about 50 MB/s.
- **Metrics on the main thread during the download**: the probe heartbeat, `requestAnimationFrame` gaps, `long-animation-frame`
  and `longtask` entries (Chrome and Edge), memory where readable (`performance.memory` with the runner's precise-memory flag;
  `measureUserAgentSpecificMemory()` needs `--coi`). Chrome 158, Edge 158 and Firefox 161 headless now; WebKit and windowed
  Chrome prepared under `# WINDOWED`.
- **A browser-handled download** (`<a download>` or a navigation to an attachment) runs no page JavaScript per chunk: back it
  with a source; measure it only if headless allows it without extra setup.
- **Verdict** as in W4, per browser.

## 6. `findings.md` format (your Phase 1 deliverable, in `$LAB/<area>/findings.md`)

1. **Answers**: each question of your area → a short answer → the evidence ids that back it.
2. **Sources**: a table: id (`<area>-s<n>`), URL, title, publisher, year, rank (and why, for tier B), the exact quote (≤ 2
   sentences), what it backs.
3. **Lab results**: id (`<area>-l<n>`), script, exact command, runtime build, date, `uptime` before/after, the raw output lines
   that matter (copied exactly), what they show. Mark these as preliminary.
4. **Mechanism notes**: how it works, step by step, each step with an evidence id.
5. **Edge cases and misconceptions**, each with evidence.
6. **Unverified or open**: what you could not check and why; what needs windowed runs or other hardware (Windows, x64).
7. **Proposed outline** for your part of the deep dive: `###` subsections under the six headings (`1. Mental model`,
   `2. Concept architecture`, `3. How it works`, `4. Worked examples`, `5. Reference & invariants`,
   `6. Trade-offs, pitfalls & misconceptions`), with the evidence ids each would use, plus a list of analogies and artifacts.

Your final report to the coordinator (your last message): at most 40 lines: the key answers with numbers, the files you made,
how long `pass.sh` takes, anything in shared files that needs changing, and open problems. Do not paste whole findings.
