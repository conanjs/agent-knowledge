---
schema: deep-dive/v1
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1, undici 7.30.1), measured 2026-12-04 natively on Windows 11 Pro x64 and in node:24.22.1-bookworm-slim (linux amd64), with and without a 128 MiB container memory limit", "Node.js 26.14.0: docs only, not run"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: js-runtime/node-diagnostics-channel-and-reports.md, on: 2026-12-04 }
tags: [node, diagnostics-channel, tracing-channel, observability, apm, opentelemetry, diagnostic-report, oom, containers, undici]
ranked-sources: true
---

# diagnostics_channel, TracingChannel and diagnostic reports in Node.js 24

## Summary
**TL;DR:** `node:diagnostics_channel` is a stable, in-process publish/subscribe bus: libraries publish named messages, and observability tools (application performance monitoring, APM, agents and OpenTelemetry instrumentations) subscribe without patching code ✅[^dc24]. On Node.js 24.22.1 `TracingChannel` (five channels around one call) is still Stability 1 (experimental); it is marked stable in v26.8.0 ✅[^dc24] ✅[^dc26]. The lab logged one `http.get` and one `fetch` on loopback: `fetch` publishes undici's own `undici:*` channels, never `http.client.*`; the server publishes `http.server.response.created` before `http.server.request.start`; a trace whose subscribers arrive after it started publishes nothing at all ✅[^lab]. A diagnostic report (one JSON, JavaScript Object Notation, file) is written on an uncaught exception with `--report-uncaught-exception` and on a V8 heap out-of-memory with `--report-on-fatalerror`, but in a 128 MiB container Node.js's default heap limit was 259 MiB, so the kernel killed the process (exit 137) before V8 failed, and no report was written ✅[^lab] ✅[^lab-oom] (`m02.inspect-oomkilled-exitcode.txt:1`).

**Use this when:** you instrument a library or service with `diagnostics_channel` or `TracingChannel`; you write or debug an APM or OpenTelemetry integration that relies on Node.js's built-in channels; you need crash or out-of-memory evidence from production (`process.report`); a container dies with exit code 137 and no report.

**Depth:** the channel API and its delivery rules (synchronous, dropped without subscribers, subscriber errors); `TracingChannel` event order for `tracePromise`, `traceSync` and `traceCallback`, context propagation with `bindStore` and `AsyncLocalStorage`, late subscribers; built-in channels (HTTP, net, undici/`fetch`, child process, worker, module) and their stability; diagnostic report triggers, the fields that show the heap limit, the container limit and libuv handles, and the container out-of-memory (OOM) trap. Lab: 9 channel and report cases on Windows and Linux, 4 cases in a 128 MiB container; re-runs: two OOM cases kept for `docker inspect` (T-202), 11 heap limits in the 128 MiB container and every `child_process` API (T-205), and why a process that wrote its report exits with 139 and what the report's `rss` counts (T-206).

## 1. Mental model

**Analogy (analysis, ours):** `diagnostics_channel` is a building's intercom with named rooms. A library speaks into a room only if someone is listening (`hasSubscribers`), and the words are not recorded: someone who walks in later hears nothing of what was said ✅[^dc24] ✅[^lab]. A `TracingChannel` is five rooms for one task (`start`, `end`, `asyncStart`, `asyncEnd`, `error`), and the same event object is handed from room to room ✅[^dc24]. A diagnostic report is a different tool: a flight recorder that writes one snapshot (stacks, heap, handles, limits) when the process crashes or is asked ✅[^report24].

**Concrete artifact** (lab case d02, `tracePromise` around an `async` function that awaits 5 ms) ✅[^lab]:

```text
start(id=1)
  fn body before await, store=trace-1
end(id=1)
  caller: tracePromise returned
  fn body after await, store=trace-1
asyncStart(id=1, result=value)
asyncEnd(id=1, result=value)
  caller: awaited result
```

## 2. Concept architecture

| Actor | Role |
|---|---|
| Publisher (Node.js core, undici, a library) | Gets a channel by name, checks `hasSubscribers`, calls `publish(message)` ✅[^dc24] |
| Subscriber (APM agent, OpenTelemetry instrumentation, your code) | `subscribe(name, fn)`; runs synchronously inside `publish` ✅[^dc24] |
| `TracingChannel` | Wraps a call in `start`/`end` (synchronous part) and `asyncStart`/`asyncEnd` (continuation), plus `error`; channel names `tracing:<name>:<event>` ✅[^dc24] |
| Store binding (`bindStore`, `runStores`) | Sets an `AsyncLocalStorage` value for the duration of a trace; experimental on 24 ✅[^dc24] |
| `process.report` and `--report-*` flags | Write a JSON report on an uncaught exception, a fatal error, a signal or an API call ✅[^report24] |

### Stability on 24.22.1 and 26.14.0 (docs)

| Part | 24.22.1 | 26.14.0 |
|---|---|---|
| `diagnostics_channel` module, `Channel`, `subscribe`, `publish` | Stable since v19.2.0 / v18.13.0 ✅[^dc24] | Stable ✅[^dc26] |
| `tracingChannel()`, `TracingChannel` | Experimental ✅[^dc24] | Stable since v26.8.0 ✅[^dc26] |
| `bindStore`, `unbindStore`, `runStores` | Experimental ✅[^dc24] | Experimental ✅[^dc26] |
| `boundedChannel()`, `BoundedChannel`, `withStoreScope` | Absent ✅[^dc24] | Experimental ✅[^dc26] |
| Built-in channels: console, crypto, HTTP, HTTP/2, modules, net, UDP (User Datagram Protocol), process, Web Locks, worker thread, SQLite | Each Experimental ✅[^dc24] | The same sections Experimental, plus a Test Runner section (added v26.1.0 / v24.16.0 per the 26 docs, not listed on the 24.22.1 page) ✅[^dc26] ✅[^dc24] |
| undici channels (`fetch`) | Documented by undici, "Stability: Experimental" ✅[^undici] | — |
| Diagnostic report | Stable ✅[^report24] | Stable; adds `--report-on-process-timeout` ✅[^report26] |

## 3. How it works

### Delivery rules of a plain channel

1. `publish()` calls the subscribers synchronously, in the publisher's context ✅[^dc24].
2. A message published with no subscriber is gone: in the lab, `publish({n:1})` before `subscribe` and `publish({n:2})` after it delivered only `got 2`; `hasSubscribers` was `false` before ✅[^lab].
3. A subscriber that throws does not stop the others or the publisher; the error goes to `'uncaughtException'` ✅[^dc24]. Measured: the second subscriber ran, `publish()` returned, and the `uncaughtException` handler printed `subscriber failed` after that ✅[^lab].

### TracingChannel event order (measured on 24.22.1, Windows and Linux alike)

| Method | Order | Notes |
|---|---|---|
| `tracePromise`, resolving | `start` → (function's synchronous part) → `end` → caller gets the promise → (function resumes) → `asyncStart` → `asyncEnd` → caller's `await` resumes ✅[^lab] | `end` marks the promise being returned, not the function's `return` ✅[^dc24] |
| `tracePromise`, rejecting | `start` → `end` → `error` → `asyncStart` → `asyncEnd` → caller's `catch` ✅[^lab] | `asyncStart`/`asyncEnd` also carry the `error` field ✅[^lab] |
| `traceSync` | `start` → `end` (with `result`) ✅[^lab] | — |
| `traceCallback` (callback last, position `-1`) | `start` → `end` → `asyncStart` (with `result`) → the callback runs → `asyncEnd` ✅[^lab] | For callbacks, `asyncEnd` is when the callback returns ✅[^dc24] |
| `tracePromise` on a function returning a plain value | 24.22.1 returned an object (`typeof` `object` in the lab; a promise per the 24.22.1 docs' "Returns: {Promise}") and still published `asyncStart`/`asyncEnd` with `result=plain` ✅[^lab] | From v26.0.0 the value is returned as-is with a warning and no async events ✅[^dc26] |

All events of one call share one context object, extended with `result` or `error` ✅[^dc24] ✅[^lab].

### Context propagation

`tc.start.bindStore(als, (ctx) => ({ traceId: 'trace-' + ctx.id }))` made `als.getStore()` return `trace-1` inside the traced function both before and after its `await` ✅[^lab]. `tracePromise` runs the function through `runStores` on the `start` channel, which is what sets the bound stores ✅[^dc24].

### Late subscribers

Events are published only if subscribers exist before the trace starts; later subscribers see only later traces ✅[^dc24]. Measured: subscribing all five handlers while a traced promise was pending delivered nothing for that trace, not even `asyncStart`/`asyncEnd`; the next trace delivered all four ✅[^lab]. Subscribing only to `asyncEnd` before the trace was enough: `hasSubscribers` was `true` and `asyncEnd` arrived ✅[^lab].

### Built-in channels for one request (lab case d01, loopback)

| # | `http.get` | `fetch` |
|---|---|---|
| 1 | `net.client.socket` | `undici:request:create` |
| 2 | `http.client.request.created` | `undici:client:beforeConnect` |
| 3 | `http.client.request.start` | `net.client.socket` |
| 4 | `net.server.socket` | `net.server.socket` |
| 5 | `http.server.response.created` | `undici:client:connected` |
| 6 | `http.server.request.start` | `undici:client:sendHeaders` |
| 7 | (server handler) | `http.server.response.created`, `http.server.request.start`, (server handler) |
| 8 | `http.server.response.finish` | `http.server.response.finish` |
| 9 | `http.client.response.finish` (status 200) | `undici:request:headers` (status 200), `undici:request:trailers` |

✅[^lab]. Two things a tool author must know: `fetch` never publishes `http.client.*` (its channels are undici's, documented by undici, not in the Node.js page) ✅[^lab] ✅[^undici]; and `http.server.response.created` came before `http.server.request.start` for both requests ✅[^lab], although the docs list them the other way round ✅[^dc24].

Other built-ins measured: `child_process.spawn()` published `child_process`, `tracing:child_process.spawn:start` and `:end`; `spawnSync()` published none of them; `new Worker` published `worker_threads`; `require()` published `tracing:module.require:start`/`:end` (for built-ins too, with `id` `node:child_process`), and `import()` published `tracing:module.import:asyncStart`/`:asyncEnd` ✅[^lab] ✅[^dc24].

### Diagnostic reports

| Trigger | Flag or call | Measured on 24.22.1 |
|---|---|---|
| Uncaught exception | `--report-uncaught-exception` | Report with `event` and `trigger` `Exception`, `javascriptStack.message` `Error: lab uncaught exception`, the open TCP (Transmission Control Protocol) server listed as an active `tcp` handle with its port ✅[^lab] |
| Fatal error (V8 heap limit) | `--report-on-fatalerror` | With `--max-old-space-size=32`: `event` `Allocation failed - JavaScript heap out of memory`, `trigger` `OOMError`, `javascriptStack.message` `No stack.`, `javascriptHeap.memoryLimit` 234881024 ✅[^lab] |
| Uncaught exception with only `--report-on-fatalerror` | — | No report ✅[^lab] |
| Signal | `--report-on-signal` (default `SIGUSR2`) | Linux: `event` `SIGUSR2`, `trigger` `Signal` ✅[^lab]; not supported on Windows, per the docs (the lab did not run this case on Windows) ✅[^report24] |
| API | `process.report.getReport()` / `writeReport()` | `event` `JavaScript API`, `trigger` `GetReport` ✅[^lab] ✅[^report24] |

`--report-exclude-env` and `--report-exclude-network` removed `environmentVariables` and `header.networkInterfaces` ✅[^lab] ✅[^report24]. The thread writing a report waits for reports from its workers, which appear under `workers` ✅[^report24].

**Fields that answer "how much memory could it use?"** (analysis, ours, from the lab values):
- `javascriptHeap.memoryLimit`: V8's heap limit in bytes. 4496293888 by default both on the Windows laptop (`total_memory` 34136264704) and in the Linux VM, virtual machine, (`total_memory` 16658464768); 234881024 with `--max-old-space-size=32`; 271581184 (259 MiB) by default in a 128 MiB container; 70254592 with `--max-old-space-size=64` ✅[^lab].
- `resourceUsage.constrained_memory`: the container limit, 134217728 in the 128 MiB container and 18446744073709551615 (no limit) in an unlimited one; absent on Windows ✅[^lab]. A JSON parser that uses doubles turns the no-limit value into 18446744073709552000 ✅[^lab].
- `resourceUsage.rss`: the process's resident set size in bytes, file-backed pages included. Node.js writes the value of libuv's `uv_resident_set_memory()`, which on Linux reads field 24 of `/proc/self/stat` (a page count) and multiplies it by the page size; `maxRss` is `getrusage`'s `ru_maxrss`, in KiB, times 1024 ✅[^rss-src]. Measured: a `getReport()` call gave `rss` 47419392, between two reads of `/proc/self/stat` field 24 times 4096 (46342144 and 47419392) ✅[^lab-t206] (`t206-rerun/out/r3-probe-96.run.txt:3`). Added on 2026-12-04 (T-206).
- `rss` is not what a container limit counts. In the 128 MiB container, the reports after a heap OOM showed `rss` from 108032000 to 167694336 bytes, above the 134217728-byte limit at heap limits of 96 to 120 MiB ✅[^lab-t205] (`h096-r1.reports.txt:7`, `h120-r1.reports.txt:7`). A probe that grew the heap the same way showed why: at heap used ≥ 88 MiB, `rss` was 148525056 bytes, of which `RssFile` was 47697920 (43986944 of them the `node` binary), while the container cgroup's `memory.current` was 105033728, with `anon` 101322752 and `file` 0; the report written a moment later had `rss` 155435008 ✅[^lab-t206] (`t206-rerun/out/r3-probe-96.run.txt:14`, `t206-rerun/out/r3-probe-96.reports.txt:7`). In all 35 probe lines of three runs, the cgroup's `file` was 0 or 4096 bytes while `RssFile` was 36.8 to 45.6 MiB ✅[^lab-t206]. When one of those runs was OOM-killed, the kernel's log gave the cgroup's usage as 131072 kB of a 131072 kB limit, with `anon` 131248128 and `file` 0, and the killed process's `file-rss` as 46444 kB ✅[^lab-t206] (`t206-rerun/out/oomblock-read4.txt:32`, `:35–36`, `:100`). The cgroup v2 docs say memory is charged to the cgroup that instantiated it ✅[^rss-src]; the resident pages of the `node` binary were not charged to this container. Not determined: which cgroup holds those pages, and whether a cold page cache, where the container itself would load and be charged for them, moves the 120–122 MiB edge measured below. Added on 2026-12-04 (T-206): the T-205 re-run recorded these `rss` values without interpreting them.
- `libuv`: one entry per handle with `type` and `is_active`; the crash report had one active `tcp` handle ✅[^lab].

### The container OOM trap

| Container limit | Heap flag | Result | Report |
|---|---|---|---|
| 128 MiB | none (heap limit 259 MiB) | exit 137 | none ✅[^lab] |
| 128 MiB | `--max-old-space-size=512` | exit 137 | none ✅[^lab] |
| 128 MiB | `--max-old-space-size=64` | `FATAL ERROR: Reached heap limit`, report written, then exit 139 | yes, `trigger` `OOMError`, `constrained_memory` 134217728 ✅[^lab] |
| 128 MiB | `--max-old-space-size` 64, 96, 112 or 120 (two runs each) | `FATAL ERROR: … Allocation failed - JavaScript heap out of memory` (`Reached heap limit` in 5 runs, `Ineffective mark-compacts near heap limit` in both 96 MiB runs and one 112 MiB run), report written, then exit 139; `OOMKilled` `false` | yes, `trigger` `OOMError`, `constrained_memory` 134217728 ✅[^lab-t205] (`h120-r1.reports.txt:1`, `:7`; `h120-r1.inspect-oomkilled-exitcode.txt:1`) |
| 128 MiB | `--max-old-space-size` 122, 124, 126 or 128 (two runs each), 160, 192 or 256 (one run each) | exit 137, `OOMKilled` `true`, no output from Node.js | none ✅[^lab-t205] (`h122-r1.inspect-oomkilled-exitcode.txt:1`, `h122-r1.reports.txt:1`) |

Exit 137 is 128 + 9, a `SIGKILL`: the Node.js docs give a process ended by a fatal signal the exit code 128 plus the signal's number, and `SIGKILL` is 9 ✅[^exit-codes]. With `--memory-swap` equal to `--memory`, that is the kernel's out-of-memory killer acting before V8 reached its own limit ✅[^lab-oom] (`m03.inspect-oomkilled-exitcode.txt:1`, `m02.inspect-oomkilled-exitcode.txt:1`) ✅[^docker-oom]. `--report-on-fatalerror` covers "internal errors within the Node.js runtime, such as out of memory" ✅[^report24]; a kernel kill is outside Node.js, so the heap limit has to sit below the container limit, with room to spare, for a report to exist: with the lab's script in a 128 MiB container, a report was written at each tested heap limit up to 120 MiB (64, 96, 112, 120) and at none of the tested limits from 122 MiB up (122 to 256, and the earlier 512 and default rows) ✅[^lab] ✅[^lab-oom] ✅[^lab-t205]. Only that script was measured; how much room an application with more memory outside the V8 heap needs was not. Updated on 2026-12-04 (T-205): the "(analysis, ours)" labels were removed, because the exit-code sources and the heap-limit runs now show both claims; the second claim read "so the heap limit has to sit below the container limit for a report to exist (analysis, ours, backed by the three rows above)", which only 64 MiB had shown. Settled on 2026-12-04 (T-202): both claims were marked unverified, because the original run recorded only `exit: 137` and the "kernel OOM killer" text beside it was the script's own `echo`; a re-run of m03 and m02 in containers kept for `docker inspect` read `OOMKilled` `true` and exit code 137, with no output from Node.js and no report.

**Why the rows with a report end in 139.** After a heap OOM, Node.js's handler prints `FATAL ERROR`, writes the report if `--report-on-fatalerror` is set, prints the native stack and calls `abort()` ✅[^abort-src]. glibc's `abort()` raises `SIGABRT` (6) and, if the process is still running, executes the `hlt` instruction ✅[^abort-src]. In these runs `node` was the container's first process (PID 1 of its PID namespace). The kernel marks that process `SIGNAL_UNKILLABLE` and drops a signal it sends itself when the signal has its default action, so the `SIGABRT` does nothing; `hlt` in user mode is a general protection fault, which the kernel logs and answers with a forced `SIGSEGV` (11) that clears the mark and ends the process: 128 + 11 = 139 ✅[^abort-src] ✅[^exit-codes]. Measured with `--max-old-space-size=64` in the same 128 MiB container ✅[^lab-t206]:

| How `node` was started | Exit code | Report |
|---|---|---|
| As PID 1, `--report-on-fatalerror` | 139, `OOMKilled` `false` (`t206-rerun/out/e1-pid1-report.inspect-oomkilled-exitcode.txt:1`) | yes |
| As PID 1, no report flag | 139 (`t206-rerun/out/e2-pid1-noreport.run.txt:27`) | no |
| `docker run --init` (Docker's init is PID 1) | 134 = 128 + 6, `SIGABRT` (`t206-rerun/out/e3-init-report.run.txt:29`) | yes |
| Under `sh -c` (the shell is PID 1) | the shell saw status 134 and printed `Aborted (core dumped)` (`t206-rerun/out/e4-sh-report.run.txt:29–30`) | yes |

The kernel log of the Docker Desktop virtual machine showed, for each PID 1 run, `general protection fault … in libc.so.6[2650f,…]` (`t206-rerun/out/dmesg-read2.txt:7–8`), and the image's `libc.so.6` holds `0xf4` (HLT) at file offset `0x2650f`, 0x170 bytes into `abort` (`t206-rerun/out/l1-libc-at.txt:7–8`) ✅[^lab-t206]. So the report is not what turns 134 into 139: the report flag made no difference, and running `node` under an init process gives the plain abort code. `--abort-on-uncaught-exception` takes another path: V8 crashes with `int3` (`--hard-abort` is on by default), `SIGTRAP` (5), and the container exited with 133 both as PID 1 and under `--init` ✅[^abort-src] ✅[^lab-t206] (`t206-rerun/out/e5-pid1-abort.run.txt:13`, `t206-rerun/out/e6-init-abort.run.txt:13`). Limits: one run per case; the kernel source read was upstream Linux 6.18 and glibc 2.36, not the WSL 2 kernel's or Debian's patched sources. Added on 2026-12-04 (T-206): the T-205 re-run recorded exit 139 after each report without a reason.

## 4. Worked examples

### Instrumenting your own async function

```js
const dc = require('node:diagnostics_channel');
const queryChannel = dc.tracingChannel('mydb.query');   // tracing:mydb.query:start, …
function query(sql) {
  if (!queryChannel.hasSubscribers) return runQuery(sql);
  return queryChannel.tracePromise(runQuery, { sql }, null, sql);
}
```

Analysis, ours, following the docs' advice to create channels once at the top of a file and to name tracing channels `tracing:module.function:<event>` ✅[^dc24]; `hasSubscribers` on a `TracingChannel` is true when any of its five channels has a subscriber ✅[^dc24] ✅[^lab].

### Reading a crash report

From lab case d05 (Linux): `header.event` `Exception`, `javascriptStack.message` `Error: lab uncaught exception`, `javascriptHeap.usedMemory` 5085448 of `memoryLimit` 4496293888, `libuv` with 3 `async`, 1 `timer`, 1 `tcp` (active, 127.0.0.1) and 1 `pipe` handle, plus 2 `check`, 1 `idle`, 1 `prepare` and the `loop` entry ✅[^lab].

## 5. Reference & invariants

- Subscribing to one `TracingChannel` event is enough to make the whole trace publish that event ✅[^lab].
- A trace's subscribers are fixed when it starts ✅[^dc24] ✅[^lab].
- `fetch` → `undici:*` channels; `http.request`/`http.get` → `http.client.*` ✅[^lab].
- Only `spawn` (and the APIs built on it) publish `child_process`; `spawnSync` does not ✅[^lab]. `exec`, `execFile` and `fork` each published `child_process`, `tracing:child_process.spawn:start` and `tracing:child_process.spawn:end`, from inside `spawn` (the subscriber's stack showed `spawn < execFile < exec`, `spawn < execFile` and `spawn < fork`), and `execSync` and `execFileSync` published nothing, on Linux and Windows alike ✅[^lab-t205] (`cp-linux.txt:10–30`, `cp-win.txt:10–30`); in Node.js 24.22.1's JavaScript library (`lib/`), no other file creates a channel named for child processes ✅[^cp-src] (channels that native code registers were not searched). Settled on 2026-12-04 by the T-205 re-run: the lab had run `spawn` and `spawnSync` only, and the sentence said that `exec`, `execFile` and `fork` publish it too "is inferred from their being built on `spawn`, not measured", marked unverified.
- No report without the matching flag; `--report-on-fatalerror` does not cover uncaught exceptions ✅[^lab].
- No report when the kernel kills the process ✅[^lab] ✅[^lab-oom] (`m03.reports.txt:1`, `m02.reports.txt:1`).
- After a heap OOM, Node.js ends with `abort()`. In the lab's Linux container (x86_64, glibc 2.36) that gave exit 134 (`SIGABRT`) when another process was PID 1 (Docker's `--init`, or `sh`), and 139 (`SIGSEGV`) when `node` itself was PID 1 ✅[^abort-src] ✅[^lab-t206].
- `resourceUsage.rss` and `maxRss` are bytes ✅[^rss-src] ✅[^lab-t206].

## 6. Trade-offs, pitfalls & misconceptions

- **"TracingChannel is stable."** Only from v26.8.0; on 24 it is experimental ✅[^dc24] ✅[^dc26].
- **"Subscribing to `http.client.*` covers outgoing HTTP."** Not for `fetch` ✅[^lab].
- **"Late subscribers catch up."** They never receive earlier messages or the rest of a running trace ✅[^lab].
- **"`--report-on-fatalerror` catches every OOM."** Not a container kill ✅[^lab] ✅[^lab-oom].
- **"Exit 139 means Node.js crashed on a bad pointer."** After a written OOM report it is Node.js's own `abort()`, turned into `SIGSEGV` because `node` ran as the container's PID 1; under `--init` the same run exited 134 ✅[^abort-src] ✅[^lab-t206]. Check `docker inspect` (`OOMKilled` `false`) and the `Node.js report completed` line before reading 139 as a separate crash (analysis, ours, for the advice).
- **"The report's `rss` is above the container limit, so the limit did not hold."** `rss` also counts resident file pages, mostly the `node` binary, that were not charged to the container's memory cgroup; the cgroup's own count stayed below its limit ✅[^rss-src] ✅[^lab-t206]. Compare a container limit with the cgroup's `memory.current` and `memory.stat`, not with `rss` (analysis, ours).
- **Order assumptions:** the server's `response.created` preceded `request.start` on 24.22.1 ✅[^lab]; match server events by the `request` object, not by arrival order (analysis, ours).
- **Privacy:** a report includes environment variables and network interfaces unless excluded ✅[^report24]; the Windows report still named the host in `header.host` ✅[^lab].
- Results come from one run per case on 24.22.1, except the T-205 heap-limit runs (two per limit up to 128 MiB, one above) ✅[^lab-t205]; 26.x was not run ✅[^lab]. Updated on 2026-12-04 (T-205): this read "Results come from one run per case on 24.22.1; 26.x was not run". The T-206 cases also ran once each ✅[^lab-t206] (added on 2026-12-04).

## References
- [Node.js diagnostics_channel docs (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/diagnostics_channel.md) — Node.js project, 2026. Rank 1. Backs: §1–§6: stability, publish and subscribe rules, subscriber errors, TracingChannel events and naming, `runStores`, late subscribers, built-in channel lists. [^dc24]
- [Node.js diagnostics_channel docs (current, v26.14.0)](https://nodejs.org/api/diagnostics_channel.html) — Node.js project, living (read 2026-12-04, v26.14.0). Rank 1. Backs: §2 stability table, §3 `tracePromise` non-thenable change, §6. [^dc26]
- [Node.js diagnostic report docs (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/report.md) — Node.js project, 2026. Rank 1. Backs: §1–§3, §6: triggers, flags, Windows signal limit, workers, fields, privacy. [^report24]
- [Node.js diagnostic report docs (current, v26.14.0)](https://nodejs.org/api/report.html) — Node.js project, living (read 2026-12-04, v26.14.0). Rank 1. Backs: §2 `--report-on-process-timeout`. [^report26]
- [undici "Diagnostics Channel Support" (v7.30.1, bundled in Node.js 24.22.1)](https://github.com/nodejs/undici/blob/v7.30.1/docs/docs/api/DiagnosticsChannel.md) — Node.js project (undici), 2026. Rank 1. Backs: §2, §3: undici channel names and stability. [^undici]
- Lab: `research/js-runtime/node-diagnostics-channel-2026-12-04/` (`run-lab.mjs`, `run-oom-container.sh`, `cases/`, `README.md`; raw outputs and report files in `out/win-24.22.1/`, `out/linux-24.22.1/`, `out/linux-24.22.1-mem128m/`), 2026-12-04: Node.js 24.22.1 natively on Windows 11 Pro x64 and in `node:24.22.1-bookworm-slim` (linux amd64), 9 cases (8 on Windows), plus 4 cases with `--memory=128m --memory-swap=128m`, one run each. Rank 1. Primary measurement. Backs: every ✅[^lab]. [^lab]
- Lab re-run (T-202): `research/js-runtime/node-diagnostics-channel-2026-12-04/t200-rerun/` (`run-oom.sh`, `README.md`, `out/`), 2026-12-04, the same image (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`), Docker Desktop 29.9.2 on WSL 2: m03 (`--max-old-space-size=512`) and m02 (default heap limit) under `--memory=128m --memory-swap=128m --network none`, in named containers kept for `docker inspect`. Both: `OOMKilled` `true`, exit code 137 (`out/m03.inspect-oomkilled-exitcode.txt:1`, `out/m02.inspect-oomkilled-exitcode.txt:1`), no output from Node.js (`out/m03.docker-logs.txt:2`, `out/m02.docker-logs.txt:2`) and no report (`out/m03.reports.txt:1`, `out/m02.reports.txt:1`); one run each. Rank 1. Primary measurement. Backs: the kernel out-of-memory kill behind exit 137. [^lab-oom]
- [Resource constraints](https://docs.docker.com/engine/containers/resource_constraints/) — Docker Inc., living, read 2026-12-04 from `docker/docs` at commit `c44db82915fe71f916cb73776aa5e45a1ab5bb9f` (excerpt `research/_audit/t201-sources-2026-12-04/t202/docker-docs-resource-constraints.txt`), and [`daemon/monitor.go` at docker-v29.9.2](https://github.com/moby/moby/blob/docker-v29.9.2/daemon/monitor.go) — Moby project, 2026 (excerpt `research/_audit/t201-sources-2026-12-04/t202/moby-daemon-monitor.txt`). Rank 1. Backs: by default an out-of-memory error in a container makes the kernel kill processes in it (`resource_constraints.md:89`), and the Docker daemon sets `State.OOMKilled` when the runtime reports an OOM event for the container (`monitor.go:191–199`). [^docker-oom]
- Lab re-run (T-205): `research/js-runtime/node-diagnostics-channel-2026-12-04/t205-rerun/` (`run-heap.sh`, `run-cp.sh`, `cases/cp-channels.js`, `README.md`, `out/`), 2026-12-04, the same image (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`), Docker Desktop 29.9.2 on WSL 2, and Node.js 24.22.1 on the Windows 11 host. Heap limits: `oom.js` under `--memory=128m --memory-swap=128m --network none` with `--max-old-space-size` 64 to 256, in named containers kept for `docker inspect`: a report and `OOMKilled` `false` at 64, 96, 112 and 120 (two runs each), no report and `OOMKilled` `true`, exit 137, at 122, 124, 126 and 128 (two runs each) and 160, 192 and 256 (one run each) (`out/h<MiB>-<run>.reports.txt:1`, `out/h<MiB>-<run>.inspect-oomkilled-exitcode.txt:1`). Child processes: `cp-channels.js` subscribed to every `child_process` channel and called each API once (`out/cp-linux.txt`, `out/cp-win.txt`). Rank 1. Primary measurement. Backs: §3 the container OOM trap rows and the headroom; §5 the `exec`, `execFile` and `fork` events. [^lab-t205]
- [Node.js process docs, "Exit codes" (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/process.md) — Node.js project, 2026, read 2026-12-04 (excerpt `research/_audit/t201-sources-2026-12-04/t205/node-doc-process-exit-codes.txt`), and [signal(7)](https://man7.org/linux/man-pages/man7/signal.7.html) — Linux man-pages 6.19, 2026-02-08, read 2026-12-04 (excerpt `research/_audit/t201-sources-2026-12-04/t205/man7-signal7.txt`). Rank 1. Backs: §3: a fatal signal gives exit code 128 plus the signal's number (`process.md:4614–4620`); `SIGKILL` is signal 9 on x86 and ARM. [^exit-codes]
- [`lib/internal/child_process.js`](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/child_process.js) and [`lib/child_process.js`](https://github.com/nodejs/node/blob/v24.22.1/lib/child_process.js) at v24.22.1 — Node.js project, 2026, read 2026-12-04 (excerpts `research/_audit/t201-sources-2026-12-04/t205/node-internal-child_process.txt`, `node-child_process.txt`). Rank 1. Backs: §5: `internal/child_process.js` creates the `child_process` channel and the `child_process.spawn` tracing channel (`:67–69`), and a search of all 376 `lib/**/*.js` files at the tag found no other channel with `child_process` in its name (`research/_audit/t201-sources-2026-12-04/t205/node-lib-channel-grep.txt`); `exec` calls `execFile`, which calls `spawn`, and `fork` returns `spawn(…)` (`child_process.js:174`, `:234–238`, `:349`). [^cp-src]
- Lab re-run (T-206): `research/js-runtime/node-diagnostics-channel-2026-12-04/t206-rerun/` (`run-t206.sh`, `cases/rss-probe.js`, `cases/elf-at.js`, `rm-containers.sh`, `README.md`, `out/`), 2026-12-04, the same image (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`, glibc `2.36-9+deb12u14`), Docker Desktop 29.9.2 on WSL 2 (kernel 6.18.58.1-microsoft-standard-WSL2, cgroup v2), all under `--memory=128m --memory-swap=128m --network none`, one run per case. Exit codes after a heap OOM with `--max-old-space-size=64`: `node` as PID 1 with and without `--report-on-fatalerror` (e1, e2: 139), under `--init` (e3: 134) and under `sh -c` (e4: 134); `--abort-on-uncaught-exception` as PID 1 and under `--init` (e5, e6: 133) (`out/<case>.run.txt`, `out/<case>.inspect-oomkilled-exitcode.txt:1`). The VM's kernel log (`out/dmesg-read2.txt`, `out/oomblock-read4.txt`) and the byte and symbol at the faulting `libc.so.6` offset (`out/l1-libc-at.txt`). `rss-probe.js` with heap limits 120, 64 and 96 MiB (r1 was OOM-killed): `/proc` and cgroup memory every 8 MiB of heap, and `getReport()`'s `rss` between two `/proc/self/stat` reads (`out/r1-probe-120.run.txt`, `out/r2-probe-64.run.txt`, `out/r3-probe-96.run.txt`, `out/<case>.reports.txt`). Rank 1. Primary measurement. Backs: §3 the `rss` fields and why the report rows end in 139; §5; §6. [^lab-t206]
- Node.js, glibc and Linux sources on the abort path, read 2026-12-04 (excerpt `research/_audit/t201-sources-2026-12-04/t206/node-oom-abort-exit-code.txt`): [`src/node_errors.cc`](https://github.com/nodejs/node/blob/v24.22.1/src/node_errors.cc) and [`src/util.h`](https://github.com/nodejs/node/blob/v24.22.1/src/util.h) at v24.22.1 — Node.js project, 2026 (the OOM handler writes the report, then `abort()`: `node_errors.cc` 617–651, `util.h` 132–151); [`stdlib/abort.c`](https://github.com/bminor/glibc/blob/glibc-2.36/stdlib/abort.c) and [`sysdeps/x86_64/abort-instr.h`](https://github.com/bminor/glibc/blob/glibc-2.36/sysdeps/x86_64/abort-instr.h) at glibc-2.36 — GNU C Library, 2022 (`SIGABRT`, then `hlt`: `abort.c` 79–108); [`kernel/signal.c`](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/kernel/signal.c?h=v6.18), [`kernel/fork.c`](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/kernel/fork.c?h=v6.18) and [`arch/x86/kernel/traps.c`](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/arch/x86/kernel/traps.c?h=v6.18) at Linux v6.18 — Linux kernel, 2025 (a namespace's init is `SIGNAL_UNKILLABLE` and ignores default-action signals from inside: `fork.c` 2383–2386, `signal.c` 84–104, 2950–2961; a user-mode general protection fault logs a line and forces `SIGSEGV`, clearing the mark: `traps.c` 783–823, `signal.c` 1282–1327); [pid_namespaces(7)](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html) (lines 113–117) and [signal(7)](https://man7.org/linux/man-pages/man7/signal.7.html) (`SIGTRAP` 5, `SIGABRT` 6, `SIGSEGV` 11) — Linux man-pages 6.19, 2026; V8 in Node.js v24.22.1, [`deps/v8/src/base/platform/platform-posix.cc`](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/base/platform/platform-posix.cc) and its callers (`--abort-on-uncaught-exception` calls `OS::Abort()`, which with `--hard-abort`, on by default, runs `int3`; excerpt `research/_audit/t201-sources-2026-12-04/t206/v8-abort-on-uncaught-exception.txt`). Rank 1. Backs: §3 why the report rows end in 139, the `--abort-on-uncaught-exception` contrast; §5; §6. [^abort-src]
- Sources for `resourceUsage.rss`, read 2026-12-04 (excerpt `research/_audit/t201-sources-2026-12-04/t206/node-report-rss-unit.txt`): [`src/node_report.cc`](https://github.com/nodejs/node/blob/v24.22.1/src/node_report.cc) at Node.js v24.22.1 — Node.js project, 2026 (`rss` is `uv_resident_set_memory()`, lines 645–649; `maxRss` is `ru_maxrss * 1024`, line 673); [`src/unix/linux.c`](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/linux.c) at libuv v1.52.1 — libuv project, 2026 (field 24 of `/proc/self/stat` times the page size, lines 1640–1673); [getrusage(2)](https://man7.org/linux/man-pages/man2/getrusage.2.html) (`ru_maxrss` in KiB) and [proc_pid_stat(5)](https://man7.org/linux/man-pages/man5/proc_pid_stat.5.html) (field 24 counts pages of text, data and stack) — Linux man-pages 6.19, 2026; [`Documentation/admin-guide/cgroup-v2.rst`](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/Documentation/admin-guide/cgroup-v2.rst?h=v6.18) at Linux v6.18, "Memory Ownership" — Linux kernel, 2025 (memory is charged to the cgroup that instantiated it, lines 1938–1954). The report docs give no unit for these fields. Rank 1. Backs: §3 the `rss` fields; §5; §6. [^rss-src]

## Related
- [node-diagnostics-channel-and-reports.md](node-diagnostics-channel-and-reports.md) — the how-to synthesized from this deep dive
- [node-permission-model-deep-dive.md](node-permission-model-deep-dive.md) — the permission checks publish on `node:permission-model:*` channels (audit mode, and enforce mode before each denial)
- [node-worker-default-heap-limit.md](node-worker-default-heap-limit.md) — heap limits in memory-limited containers
- [../javascript/best-practices/nodejs-event-loop-and-threads.md](../javascript/best-practices/nodejs-event-loop-and-threads.md) — `AsyncLocalStorage` and profiling
- [js-runtime index](index.md)
