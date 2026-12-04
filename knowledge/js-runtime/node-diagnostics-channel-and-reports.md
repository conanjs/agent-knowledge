---
schema: knowledge-doc/v1
type: how-to
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (undici 7.30.1), measured 2026-12-04 on Windows 11 x64 and in node:24.22.1-bookworm-slim (linux amd64), also with a 128 MiB container limit", "Node.js 26.14.0 from its docs, not run"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [node, diagnostics-channel, tracing-channel, observability, diagnostic-report, oom, containers]
derived-from: [js-runtime/node-diagnostics-channel-and-reports-deep-dive.md]
ranked-sources: true
---

# Trace requests with diagnostics_channel and capture diagnostic reports in Node.js

## Summary
**TL;DR:** Subscribe to Node.js's built-in channels (`http.client.*`, `http.server.*`, and undici's `undici:*` for `fetch`) and wrap your own async work in a `TracingChannel` to see one request's lifecycle without patching code; on Node.js 24 the `TracingChannel` API and every built-in channel are still experimental ✅[^dc24]. For crashes, start the process with `--report-uncaught-exception --report-on-fatalerror` and, in a container, a `--max-old-space-size` below the container limit with room to spare (Step 6), or a heap OOM (out of memory) becomes a kernel kill with no report ✅[^report24] ✅[^lab] ✅[^lab-oom].
**Use this when:** adding request tracing to a service or library; checking what an APM (application performance monitoring) agent can see; setting up crash and OOM evidence for a production Node.js process.
**Not this doc:** event order tables, stability per version and every lab case → [node-diagnostics-channel-and-reports-deep-dive.md](node-diagnostics-channel-and-reports-deep-dive.md).

## Goal & prerequisites
End state: one script prints the channel events of an outgoing `http.get`, a `fetch` and your own traced function in order, with a request ID carried through `AsyncLocalStorage`; the service writes a JSON report on an uncaught exception and on a heap OOM, also inside a memory-limited container.
- Node.js 24.22.1 (`node:diagnostics_channel` is stable; `tracingChannel` and `bindStore` are Stability 1, experimental) ✅[^dc24]. On 26.8.0 and later `TracingChannel` is stable ✅[^dc26].
- For the container steps: Docker with a Node.js image, and permission to set `--memory`.
- A writable folder for reports.

## Steps
1. **Subscribe to the built-in HTTP channels** before any request starts; subscribers run synchronously inside `publish()` and messages sent with nobody subscribed are lost ✅[^dc24] ✅[^lab]:
   ```js
   const dc = require('node:diagnostics_channel');
   for (const n of ['http.client.request.start', 'http.client.response.finish',
                    'http.server.request.start', 'http.server.response.finish',
                    'undici:request:create', 'undici:request:headers']) {
     dc.subscribe(n, (msg) => console.log(n, Object.keys(msg)));
   }
   ```
   Keep the `undici:*` names: for one loopback `fetch` on 24.22.1, `fetch` published undici's `undici:*` channels plus `net.client.socket`, never `http.client.*` ✅[^lab] ✅[^undici]. Corrected on 2026-12-04: this sentence said "`fetch` publishes only those"; the lab's d01 log also shows `net.client.socket` for the `fetch`.
2. **Wrap your own async function in a `TracingChannel`**, created once at module top level, named `tracing:<module>.<function>:<event>` by passing `'<module>.<function>'` ✅[^dc24]:
   ```js
   const tc = dc.tracingChannel('mylib.fetchUser');
   const fetchUser = (id) => tc.hasSubscribers ? tc.tracePromise(loadUser, { id }, null, id) : loadUser(id);
   ```
3. **Subscribe to the trace before calls start**: a subscriber added while a trace runs gets nothing from that trace ✅[^dc24] ✅[^lab].
   ```js
   tc.subscribe({ start: (c) => {}, end: (c) => {}, asyncStart: (c) => {}, asyncEnd: (c) => {}, error: (c) => console.error(c.error) });
   ```
4. **Carry a request ID** with `AsyncLocalStorage`: `tc.start.bindStore(als, (ctx) => ({ requestId: ctx.id }))`; `tracePromise` runs the function through `runStores` on `start`, so `als.getStore()` holds the value inside the function, before and after its `await` ✅[^dc24] ✅[^lab].
5. **Turn on crash reports** at start-up: `node --report-uncaught-exception --report-on-fatalerror --report-directory=/var/reports --report-exclude-env --report-exclude-network app.js`. The two exclude flags keep environment variables and network interfaces out of the file ✅[^report24] ✅[^lab].
6. **In a container, set the heap limit below the memory limit, with room to spare**, for example `--max-old-space-size=64` under `docker run --memory=128m --memory-swap=128m` ✅[^lab]. Without it, Node.js 24.22.1 picked a 259 MiB heap limit in a 128 MiB container and was killed by the kernel first ✅[^lab] ✅[^lab-oom] (`m02.inspect-oomkilled-exitcode.txt:1`). Below the limit is not always enough: in the same 128 MiB container the lab's heap-filling script wrote its report with heap limits of 64, 96, 112 and 120 MiB, and with 122 MiB or more it was killed by the kernel with no report (two runs each up to 128 MiB) ✅[^lab-t205] (`h120-r1.reports.txt:1`, `h122-r1.inspect-oomkilled-exitcode.txt:1`). Only that script was measured; how much room an application with more memory outside the V8 heap needs was not. Corrected on 2026-12-04 (T-205): this step's title read "set the heap limit below the memory limit", and only 64 MiB of 128 MiB had been measured.
7. **Optional, Linux and macOS only:** `--report-on-signal` writes a report on `SIGUSR2` from a running process; Windows does not support it ✅[^report24] ✅[^lab]. The lab ran this step on Linux only; the Windows limit comes from the docs, and macOS was not run.

## Verify
| Check | Command or action | Expected result (24.22.1 lab) |
|---|---|---|
| HTTP channels fire | Run steps 1 with a local server and one `http.get` | `http.client.request.start` … `http.server.request.start` … `http.client.response.finish` with status 200 ✅[^lab] |
| `fetch` channels fire | Same with `fetch` | `undici:request:create` … `undici:request:headers` (status 200), no `http.client.*` ✅[^lab] |
| Trace order | Steps 2–3 around an `async` function | `start`, `end`, then `asyncStart`, `asyncEnd` before the caller's `await` resumes; on rejection `error` before `asyncStart` ✅[^lab] |
| Context carried | Step 4, log `als.getStore()` after an `await` inside the function | The bound value (`trace-1` in the lab) ✅[^lab] |
| Crash report | `node --report-uncaught-exception --report-directory=r crash.js` | stderr `Writing Node.js report to file: report.<date>.<time>.<pid>.0.001.json`, `header.event` `Exception` ✅[^lab] |
| Heap OOM report | `node --report-on-fatalerror --max-old-space-size=32 oom.js` | `trigger` `OOMError`, `event` `Allocation failed - JavaScript heap out of memory`, `javascriptHeap.memoryLimit` 234881024 ✅[^lab] |
| Container OOM report | Step 6 in a 128 MiB container | A report with `resourceUsage.constrained_memory` 134217728 ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| No `http.client.*` events for outgoing calls | The code uses `fetch` (undici) ✅[^lab] | Also subscribe to `undici:*` channels ✅[^undici] |
| A trace shows no events even though the subscriber exists | It subscribed after the trace began ✅[^lab] | Subscribe at start-up ✅[^dc24] |
| Messages missing at start-up | Published before `subscribe` ✅[^lab] | Load the instrumentation first, for example with `--require` (analysis, ours) |
| Server events look out of order | `http.server.response.created` fired before `http.server.request.start` ✅[^lab] | Correlate by the `request` object, not arrival order (analysis, ours) |
| No `child_process` event | `spawnSync` publishes none; `spawn` does ✅[^lab] | Trace the synchronous call yourself (analysis, ours) |
| Exit code 137 and no report in a container | Kernel OOM kill before V8's limit; heap limit 259 MiB vs 128 MiB ✅[^lab] ✅[^lab-oom] ✅[^docker-oom] | Step 6 ✅[^lab] |
| Exit code 139 after `Node.js report completed`, `OOMKilled` `false` (Linux container) | After a heap OOM Node.js calls `abort()`; as the container's PID 1 its own `SIGABRT` is ignored, and glibc's fallback `hlt` instruction ends it with `SIGSEGV` (128 + 11) ✅[^abort-src] ✅[^lab-t206] | Nothing is broken: the report was written. Start the container with `docker run --init` to get the plain abort code 134 (128 + 6), as in the lab ✅[^lab-t206] |
| The report's `resourceUsage.rss` is above the container limit | `rss` is in bytes and counts resident file pages too, mostly the `node` binary; in the lab those pages were not charged to the container's memory cgroup, whose usage stayed below the limit ✅[^rss-src] ✅[^lab-t206] | Compare the limit with the cgroup's `memory.current` and `memory.stat` (`anon`, `file`), not with `rss` (analysis, ours) |
| Uncaught exception, no report | Only `--report-on-fatalerror` was set ✅[^lab] | Add `--report-uncaught-exception` ✅[^report24] |
| `constrained_memory` reads 18446744073709552000 | No container limit (18446744073709551615) parsed as a double ✅[^lab] | Read it as a string or `BigInt` (analysis, ours) |
| `tracePromise` on a function returning a non-promise behaves differently on 26 | From v26.0.0 the value is returned as-is with a warning and no async events ✅[^dc26]; 24.22.1 still published them ✅[^lab] | Return a promise from traced functions |

## Rollback
Remove the `--report-*` and `--max-old-space-size` flags from the start command, and call `unsubscribe` with the same handler (or handler object for a `TracingChannel`) that was subscribed ✅[^dc24].

## Takeaways
- Subscribe to `undici:*` as well as `http.client.*` to see all outgoing HTTP from Node.js 24. [rule-candidate]
- In memory-limited containers, set `--max-old-space-size` below the container limit with room to spare, or the kernel may kill the process first and no OOM report is written: in a 128 MiB container, 120 MiB still left room for the lab's script and 122 MiB did not (Step 6). [rule-candidate] Corrected on 2026-12-04 (T-205): this read "set `--max-old-space-size` below the container limit".
- Use `--report-exclude-env` in production so reports do not carry secrets from the environment. [rule-candidate]
- Treat `TracingChannel` and the built-in channels as experimental on Node.js 24; pin behaviour with tests.

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Node.js diagnostics_channel docs (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/diagnostics_channel.md) — Node.js project, 2026. Rank 1. Backs: Summary, Goal & prerequisites, Steps 1–4, Troubleshooting, Rollback. [^dc24]
- [Node.js diagnostics_channel docs (current, v26.14.0)](https://nodejs.org/api/diagnostics_channel.html) — Node.js project, living (read 2026-12-04, v26.14.0). Rank 1. Backs: Goal & prerequisites (stable in v26.8.0), Troubleshooting (non-thenable change). [^dc26]
- [Node.js diagnostic report docs (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/report.md) — Node.js project, 2026. Rank 1. Backs: Summary, Steps 5 and 7, Troubleshooting. [^report24]
- [undici "Diagnostics Channel Support" (v7.30.1, bundled in Node.js 24.22.1)](https://github.com/nodejs/undici/blob/v7.30.1/docs/docs/api/DiagnosticsChannel.md) — Node.js project (undici), 2026. Rank 1. Backs: Step 1, Troubleshooting. [^undici]
- Lab: `research/js-runtime/node-diagnostics-channel-2026-12-04/` (`run-lab.mjs`, `run-oom-container.sh`, `cases/`, `README.md`, `out/`), 2026-12-04, Node.js 24.22.1 on Windows 11 x64 and in `node:24.22.1-bookworm-slim`, with and without `--memory=128m`, one run per case. Rank 1. Primary measurement. Backs: every ✅[^lab]. [^lab]
- Lab re-run (T-202): `research/js-runtime/node-diagnostics-channel-2026-12-04/t200-rerun/` (`run-oom.sh`, `README.md`, `out/`), 2026-12-04, the same image (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`), Docker Desktop 29.9.2 on WSL 2: m03 (`--max-old-space-size=512`) and m02 (default heap limit) under `--memory=128m --memory-swap=128m --network none`, in named containers kept for `docker inspect`. Both: `OOMKilled` `true`, exit code 137 (`out/m03.inspect-oomkilled-exitcode.txt:1`, `out/m02.inspect-oomkilled-exitcode.txt:1`), no output from Node.js (`out/m03.docker-logs.txt:2`, `out/m02.docker-logs.txt:2`) and no report (`out/m03.reports.txt:1`, `out/m02.reports.txt:1`); one run each. Rank 1. Primary measurement. Backs: the kernel out-of-memory kill behind exit 137. [^lab-oom]
- Lab re-run (T-205): `research/js-runtime/node-diagnostics-channel-2026-12-04/t205-rerun/` (`run-heap.sh`, `README.md`, `out/`), 2026-12-04, the same image and Docker Desktop: `oom.js` under `--memory=128m --memory-swap=128m --network none` with `--max-old-space-size` 64 to 256, in named containers kept for `docker inspect`. A report and `OOMKilled` `false` at 64, 96, 112 and 120 (two runs each); no report, `OOMKilled` `true` and exit 137 at 122, 124, 126 and 128 (two runs each) and 160, 192 and 256 (one run each) (`out/h<MiB>-<run>.reports.txt:1`, `out/h<MiB>-<run>.inspect-oomkilled-exitcode.txt:1`). Rank 1. Primary measurement. Backs: Step 6, how close to the container limit the heap limit could go. [^lab-t205]
- [Resource constraints](https://docs.docker.com/engine/containers/resource_constraints/) — Docker Inc., living, read 2026-12-04 from `docker/docs` at commit `c44db82915fe71f916cb73776aa5e45a1ab5bb9f` (excerpt `research/_audit/t201-sources-2026-12-04/t202/docker-docs-resource-constraints.txt`), and [`daemon/monitor.go` at docker-v29.9.2](https://github.com/moby/moby/blob/docker-v29.9.2/daemon/monitor.go) — Moby project, 2026 (excerpt `research/_audit/t201-sources-2026-12-04/t202/moby-daemon-monitor.txt`). Rank 1. Backs: by default an out-of-memory error in a container makes the kernel kill processes in it (`resource_constraints.md:89`), and the Docker daemon sets `State.OOMKilled` when the runtime reports an OOM event for the container (`monitor.go:191–199`). [^docker-oom]
- Lab re-run (T-206): `research/js-runtime/node-diagnostics-channel-2026-12-04/t206-rerun/` (`run-t206.sh`, `cases/`, `README.md`, `out/`), 2026-12-04, the same image and Docker Desktop, `--memory=128m --memory-swap=128m --network none`, one run per case: after a heap OOM with a report, exit 139 with `node` as PID 1 (`out/e1-pid1-report.inspect-oomkilled-exitcode.txt:1`) and 134 under `--init` (`out/e3-init-report.run.txt:29`); the kernel's general protection fault in `abort()` (`out/dmesg-read2.txt:7`, `out/l1-libc-at.txt:7–8`); `rss` versus the cgroup's `memory.current`, `anon` and `file` (`out/r3-probe-96.run.txt:14`). Rank 1. Primary measurement. Backs: Troubleshooting, the 139 and `rss` rows. [^lab-t206]
- Node.js `src/node_errors.cc` and `src/util.h` at [v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_errors.cc), glibc [`stdlib/abort.c` at glibc-2.36](https://github.com/bminor/glibc/blob/glibc-2.36/stdlib/abort.c), Linux [`kernel/signal.c` at v6.18](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/kernel/signal.c?h=v6.18) with `kernel/fork.c` and `arch/x86/kernel/traps.c`, and [signal(7)](https://man7.org/linux/man-pages/man7/signal.7.html) — Node.js project 2026, GNU C Library 2022, Linux kernel 2025, Linux man-pages 6.19 2026; read 2026-12-04 (excerpt `research/_audit/t201-sources-2026-12-04/t206/node-oom-abort-exit-code.txt`). Rank 1. Backs: Troubleshooting, the 139 row. [^abort-src]
- Node.js [`src/node_report.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_report.cc), libuv [`src/unix/linux.c` at v1.52.1](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/linux.c) and Linux [`Documentation/admin-guide/cgroup-v2.rst` at v6.18](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/Documentation/admin-guide/cgroup-v2.rst?h=v6.18) — Node.js project 2026, libuv project 2026, Linux kernel 2025; read 2026-12-04 (excerpt `research/_audit/t201-sources-2026-12-04/t206/node-report-rss-unit.txt`). Rank 1. Backs: Troubleshooting, the `rss` row (bytes from `/proc/self/stat`; memory charged to the cgroup that instantiated it). [^rss-src]
- `knowledge/js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- [node-diagnostics-channel-and-reports-deep-dive.md](node-diagnostics-channel-and-reports-deep-dive.md)
- [node-permission-model.md](node-permission-model.md) — the permission checks report on `node:permission-model:*` channels (audit mode, and enforce mode before each denial)
- [node-worker-default-heap-limit.md](node-worker-default-heap-limit.md)
- [js-runtime index](index.md)
