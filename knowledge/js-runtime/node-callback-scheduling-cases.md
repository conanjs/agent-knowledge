---
schema: knowledge-doc/v1
type: reference
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (libuv 1.52.1, V8 13.6) on macOS arm64", "Chromium 156 for the browser rows"]
last-verified: 2026-12-21
last-updated: 2026-12-21
tags: [nodejs, event-loop, call-stack, blocking, async-listener, capture-rejections, process-nexttick, microtask, promise, await, setimmediate, settimeout, setinterval, eventemitter, unhandled-rejection, uncaught-exception, beforeexit, unref, top-level-await, http-parser, native-stack, precise-coverage]
---

# Node.js callback scheduling: a catalog of cases

## Summary
**TL;DR:** A lookup table of "what runs when" cases in Node.js, each run on Node.js 24.22.1 and tied to the source line that explains it: how often C++ really calls Node's JavaScript drain function, what happens when a callback queues or cancels another of its own kind, where the code after `await` runs, which dispatches are synchronous although they look like events, what a throwing callback does to the queues, when a rejection counts as unhandled, and what keeps the process alive.
**Use this when:** you can state the rule (next-ticks, then microtasks, after each call from C++) but need the answer for one concrete situation, or want a script that proves it.
**Not this doc:** the rules themselves → [event-loop-ticks-nexttick-and-timers-deep-dive.md](event-loop-ticks-nexttick-and-timers-deep-dive.md); the call chain below a callback → [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md).

## Scope
Node.js 24.22.1 on macOS arm64, CommonJS unless a row says ES module; each row was run on 2026-12-21 and the scripts are in the lab ✅[^lab]. Rows marked "browser" were run in a visible Chromium 156 tab ✅[^lab-browser]. Terms: an *operation* is one call from C++ into JavaScript, up to the moment that JavaScript function returns; the *gap* is the moment that call returns to C++, where Node.js drains the next-tick queue and then the microtask queue. Not covered: worker threads, `async_hooks`, Windows and Linux timing.

## Catalog

### A. The gap: who drains, and how often C++ calls JavaScript
Exact call counts from V8's precise coverage, for 1,000 `setImmediate` callbacks (each count includes 1 call made by the measuring code) ✅[^lab].

| 1,000 immediates | Calls of `processTicksAndRejections` | Calls of `runNextTicks` | Calls of `processImmediate` |
|---|---|---|---|
| one per loop iteration, empty body | 1 | 0 | 1,001 |
| one per loop iteration, each queues a promise callback | 1 | 0 | 1,001 |
| one per loop iteration, each queues a `process.nextTick` | 1,001 | 0 | 1,001 |
| all in one check phase, empty body | 1 | 1,000 | 2 |
| all in one check phase, each queues a promise callback | 1 | 1,000 | 2 |
| all in one check phase, each queues a `process.nextTick` | 1,001 | 1,000 | 2 |

| Case | Result | Why |
|---|---|---|
| A callback queued nothing | C++ runs V8's microtask checkpoint and calls no JavaScript | `Close` reads `has_tick_scheduled()`; when false it calls `GetMicrotaskQueue()->PerformCheckpoint(isolate)`, a C++ call into V8 ✅[^node-callback] |
| A callback queued only promise callbacks | They run in that checkpoint; Node's drain function is still not called | the flag is set only by `process.nextTick()` ✅[^node-taskq] |
| A callback queued a next-tick | C++ calls the JavaScript function `processTicksAndRejections` once | flag is 1 ✅[^node-callback] |
| Time per loop iteration for the three cases | 13,200 to 18,000 ns in all three, no stable difference in 3 rounds of 200,000 | one loop iteration costs far more than the call the flag saves ✅[^lab] |
| Many timers or immediates in one phase | one operation; `runNextTicks()` runs between two callbacks | `processTimers`, `listOnTimeout`, `processImmediate` ✅[^node-timers-src] |

### B. A callback that queues or cancels its own kind

| Case | Result | Why |
|---|---|---|
| A next-tick queues a next-tick | same drain, after the ones already waiting | `queue.shift()` until empty ✅[^node-taskq] |
| A microtask queues a microtask, 100,000 deep | all run before a due 0 ms timer and before an immediate | V8 drains its queue fully ✅[^lab] |
| An immediate queues an immediate | 1 loop iteration later | `processImmediate` empties the list first: "Clear the linked list early in case new `setImmediate()` calls occur while immediate callbacks are executed" ✅[^node-timers-src] |
| A timer callback calls `setTimeout(fn, 0)` | 1 loop iteration later, 1.31 ms later | 0 becomes 1 ms; the new timer is not due at the "now" given to `processTimers` ✅[^node-timers-src] |
| Three immediates queued together; the first calls `clearImmediate` on the second | ran: A, C | the loop skips an immediate whose `_destroyed` is set ✅[^node-timers-src] |
| Three timers due together; the first calls `clearTimeout` on the second | ran: A, C | a cleared timer is removed from its list before the loop reaches it ✅[^lab] |
| `setInterval(fn, 20)` whose callback blocks 15 ms | gaps between starts: 20.5 to 20.7 ms | the next start is counted from the start of the callback: `start = getLibuvNow()` before the call, `insert(timer, timer._idleTimeout, start)` after ✅[^node-timers-src] |
| `setInterval(fn, 20)` whose callback blocks 50 ms | gaps: 50.0 to 50.1 ms, back to back | the next run is already overdue; missed runs are not queued up ✅[^lab] |
| The same two intervals in a browser | gaps 19.5 to 20.6 ms, and 50.0 to 50.1 ms | same behaviour in Chromium 156 ✅[^lab-browser] |

### C. Where the code runs (native stack, innermost first)

| Code | Frames above `uv_run` or `node::Start` | Meaning |
|---|---|---|
| A next-tick queued by the main script | `InternalCallbackScope::Close` ← `~InternalCallbackScope` ← `node::StartExecution` ← `node::LoadEnvironment` | the main script is one operation, opened by `StartExecution` before the loop starts ✅[^node-cc] |
| After `await null` in the main script | `MicrotaskQueue::PerformCheckpoint` ← `InternalCallbackScope::Close` ← `node::StartExecution` | the same gap; the loop has not started yet |
| After `await` of a promise resolved by a `setTimeout` callback | `PerformCheckpoint` ← `InternalCallbackScope::Close` ← `node::Environment::RunTimers` ← `uv__run_timers` | resumes in the gap of the timers operation |
| After `await fs.promises.readFile()` | `PerformCheckpoint` ← `InternalCallbackScope::Close` ← `node::fs::FileHandle::CloseReq::Resolve` ← `uv__work_done` ← `uv__async_io` ← `uv__io_poll` | C++ resolves the promise in the poll phase; no user function is called directly, the continuation runs in the gap |
| Inside an HTTP `'request'` handler | `Parser::on_headers_complete` ← `Parser::Execute` ← `Parser::OnStreamRead` ← `LibuvStreamWrap::OnUvRead` ← `uv__stream_io` ← `uv__io_poll` | the HTTP parser reads the socket in C++ and calls JavaScript from inside its parse |
| A next-tick queued by that handler | `InternalCallbackScope::Close` ← `InternalMakeCallback` ← `Parser::OnStreamRead` | it waits until the parser has finished the chunk: the handler was called in a scope with `kSkipTaskQueues`, which does not drain ✅[^node-http-parser] |
| An `async` `'data'` listener, the part before its first `await` | `uv__io_poll`, called directly, under `StreamBase::CallJSOnreadMethod`; loop +0 | an async function runs like a plain call until its first `await`, then returns a promise: the operation ends there |
| A next-tick queued in that first part | runs before the part after the `await` | the listener has returned, so the gap of the socket operation drains it |
| The part after `await fs.promises.readFile()` | loop +4; `uv__io_poll`, as a microtask in the gap, under `fs::FileHandle::CloseReq::Resolve` | another operation, 4 loop iterations later |
| The part after `await` of a 5 ms timer | loop +5; `uv__run_timers`, as a microtask in the gap, under `Environment::RunTimers` | a third operation, in another phase |

All rows: ✅[^lab].

### D. Dispatch that looks asynchronous but is a plain call

| Case | Result | Why |
|---|---|---|
| `emitter.emit('x')` with a listener that queues a next-tick | `before emit > listener > after emit > nextTick queued by listener` | "The `EventEmitter` calls all listeners synchronously in the order in which they were registered" ✅[^node-events] |
| Browser: `el.click()` called from script, two listeners, the first queues a microtask | `listener 1, listener 2, after el.click(), microtask from listener 1` | the microtask checkpoint needs an empty JavaScript stack, and the calling script is still on it ✅[^html-loop] ✅[^lab-browser] |
| Browser: a task that queues a microtask and posts a message | `task A start, task A end, microtask queued in A, task B (message)` | one checkpoint after each task ✅[^lab-browser] |

### E. Errors and rejections

| Case | Result | Why |
|---|---|---|
| Rejected promise, `.catch` added in the same synchronous code | no event | handler present before the queues are drained |
| `.catch` added in a next-tick, or two microtasks later | no event | unhandled rejections are processed only after next-ticks and microtasks are drained: the drain loop ends with `processPromiseRejections()` ✅[^node-taskq] ✅[^node-promises] |
| `.catch` added in a `setImmediate` or a `setTimeout` | `unhandledRejection`, later `rejectionHandled` | the drain of the operation that rejected has ended ✅[^node-promises] |
| A next-tick throws; two next-ticks and a promise callback wait behind it | `uncaughtException`, then `tick2`, then the promise, then the immediate | after a handled error Node.js queues an empty immediate "by ensuring that the next Immediate cycle isn't empty" so the remaining ticks are processed ✅[^node-execution] |
| A promise callback throws; another waits behind it | `promiseB` runs; then `unhandledRejection` for the throw | a throw in a `then` callback rejects the derived promise; V8 goes on with its queue |
| An `async` listener throws after an `await` | `unhandledRejection`; no `'error'` event, no `uncaughtException` | the emitter called the listener long ago and ignores the promise it returned: "Using `async` functions with event handlers is problematic, because it can lead to an unhandled rejection in case of a thrown exception" ✅[^node-events] |
| A plain listener throws | `uncaughtException` | the throw passes through `emit()` up to C++ |
| The same `async` throw on an emitter created with `{ captureRejections: true }` | an `'error'` event on the emitter | the option installs "a `.then(undefined, handler)` handler on the `Promise`" ✅[^node-events] |

All rows: ✅[^lab]. With no `unhandledRejection` listener the default mode ends the process: [promise-rejections.md](promise-rejections.md).

### F. What keeps the process alive
The loop is alive while it has active and referenced handles, active requests, pending callbacks or closing handles ✅[^uv-core]. When `uv_run` returns, Node.js emits `'beforeExit'`, runs the loop again if that made it alive, and otherwise emits `'exit'` ✅[^node-embed].

| Case | Exit code | Output | Why |
|---|---|---|---|
| `await new Promise(() => {})` in an async function | 0 | `before await`, then the `exit` event | a pending promise is an object in the heap, not a handle or request |
| The same `await` at the top level of an ES module | 13 | `Warning: Detected unsettled top-level await` | exit code 13: "await was used outside of a function in the top-level code, but the passed Promise never settled" ✅[^node-process] |
| A 50 ms timer | 0 | `timer ran` | the timer handle is referenced while a referenced timer exists |
| A 50 ms timer with `.unref()` | 0 | exits at once; the callback never runs | "will not require the Node.js event loop to remain active" ✅[^node-timers-api] |
| A `setImmediate` with `.unref()` | 0 | exits at once; the callback never runs | same ✅[^node-timers-api] |
| A listening server with `.unref()` and a 30 ms timer | 0 | exits after the timer | nothing else is referenced |
| A `'beforeExit'` listener that schedules a timer twice | 0 | `beforeExit 1`, `timer 1`, `beforeExit 2`, `timer 2`, `beforeExit 3`, `exit` | "can make asynchronous calls, and thereby cause the Node.js process to continue" ✅[^node-process] |
| `process.exit(0)` with a pending timer and a pending next-tick | 0 | only the `exit` event | "any additional work still queued in the event loop" is abandoned ✅[^node-process] |

All rows: ✅[^lab].

### G. While JavaScript runs on the main thread

| Case | Result | Why |
|---|---|---|
| A client in another process sends 5 chunks of 4 bytes, 10 ms apart, while the server's JavaScript blocks for 150 ms | one `'data'` event with 20 bytes, 150 ms after the block started | the kernel receives into the socket's buffer without the thread; the next poll reads everything that arrived |
| A thread pool job (`crypto.pbkdf2`, 222 ms when run alone) started just before the main thread blocks until 668 ms | its callback ran at 668 ms | the job ran on a pool thread during the block; only the callback needs the main thread |
| A 10 ms timer, an immediate and a promise callback queued before a 100 ms block | all ran at 100 ms, in the order promise, immediate, timer | everything that must run JavaScript waits for the stack to return to `uv_run` |
| All threads of an idle server, sampled for 1 s | main thread: `uv_run` → `uv__io_poll` → `kevent`; 4 `V8Worker`, 4 `libuv-worker` and 2 helper threads all waiting | an idle process runs no code at all: every thread sleeps in the kernel ✅[^lab-threads] |
| The same sample while a timer callback computes for 3 s | main thread: `uv_run` → `uv__run_timers` → `Environment::RunTimers` → JavaScript code; all other threads still waiting | JavaScript runs on the main thread only ✅[^lab-threads] |
| The same sample while six `crypto.pbkdf2` jobs run | 4 `libuv-worker` threads in `PBKDF2…` → `SHA512_Final`; main thread in `kevent` | pool work runs C code on other threads and never JavaScript ✅[^lab-threads] |

All rows: ✅[^lab].

### H. The stack starts shallow in every operation

| Case | Result | Why |
|---|---|---|
| A function that calls itself directly | `RangeError: Maximum call stack size exceeded` after 10,382 nested calls | every call adds a frame |
| 100,000 callbacks, each scheduling the next with `setImmediate`, `process.nextTick` or `queueMicrotask` | 3 JavaScript frames at call 1, at call 1,000 and at call 100,000 | each callback is called by the drain loop or by libuv after the previous one returned |
| A listener that calls `emit()` for its own event | `RangeError` after 2,831 nested emits | `emit()` is a plain call (D) |
| An `async` function that calls itself after `await null`, 100,000 deep | completes: 100,001 calls | each part after an `await` starts from a fresh, shallow stack |
| The same `async` function without any `await` | `RangeError` after 8,897 nested calls | without an `await` an async function runs synchronously to its end |

All rows: ✅[^lab].

## Lookup notes
- The call counts in A include one call per step made by the measuring code itself (it prints a line), so read 1 as "none" and 1,001 as "one per callback".
- "1 loop iteration later" is counted with libuv's own counter, `performance.nodeTiming.uvMetricsInfo.loopCount`.
- The stacks in C drop V8's own frames and the frames of the report call; `~InternalCallbackScope` is the C++ destructor that runs `Close`.
- Timing rows are from one machine; the order rows do not depend on timing.

## Takeaways
- A promise callback alone never makes C++ call Node's drain function; only `process.nextTick()` raises the flag.
- "Queued by its own kind" has two answers: next-ticks and microtasks run in the same drain, immediates and timers run in a later loop iteration.
- Code after `await` runs in the gap of whichever operation resolved the promise; a pending promise keeps nothing alive.
- An HTTP handler is not the outermost call: its next-ticks wait for the parser.
- `emit()` is a function call. Nothing is queued unless the listener queues it.
- An `async` listener ends its operation at its first `await`; what follows runs in other operations, and a throw there is a rejection, not an event.
- A blocked main thread does not stop the kernel or the pool threads; it only delays every callback.

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-21
- Every row was run on Node.js 24.22.1, macOS arm64, on 2026-12-21; browser rows in Chromium 156.0.8078.129, tab visible. Not run on Linux or Windows.

## References
- Lab [`research/js-runtime/scheduling-cases-lab/`](../../research/js-runtime/scheduling-cases-lab/README.md): `call-counts.cjs`, `gap-cost.cjs`, `spawn-and-clear.cjs`, `where-await-resumes.cjs`, `rejections-and-throws.cjs`, `loop-alive.cjs`, `while-js-runs.cjs`, `stack-depth.cjs`, `async-listener.cjs` and their outputs; Node.js 24.22.1, macOS arm64, 2026-12-21. Rank 1 (primary measurement). Backs: every Node.js row. [^lab]
- Lab [`research/js-runtime/scheduling-cases-lab/`](../../research/js-runtime/scheduling-cases-lab/README.md), browser part: `browser.js`, `browser-output.txt`; Chromium 156.0.8078.129, visible tab, 2026-12-21. Rank 1 (primary measurement). Backs: the browser rows in B and D. [^lab-browser]
- Lab [`research/js-runtime/callback-path-lab/threads/`](../../research/js-runtime/callback-path-lab/README.md): `sample-threads.sh` and its three outputs; Node.js 24.22.1, macOS 26.1 arm64, 2026-12-21. Rank 1 (primary measurement). Backs: the three sampled rows in G. [^lab-threads]
- [`src/api/callback.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/api/callback.cc) — Node.js source. Rank 1. Backs: `InternalCallbackScope::Close`: early return when `async_callback_scope_depth() > 1 || skip_task_queues_`; `PerformCheckpoint` when no tick is scheduled; the call of `tick_callback_function()`. [^node-callback]
- [`lib/internal/process/task_queues.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/task_queues.js) — Node.js source. Rank 1. Backs: `nextTick` sets the flag when the queue was empty; the drain loop and its end condition `hasRejectionToWarn() && processPromiseRejections()`. [^node-taskq]
- [`lib/internal/timers.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/timers.js) — Node.js source. Rank 1. Backs: `processImmediate` (list cleared early, `_destroyed` check, `runNextTicks`), `listOnTimeout` (`start = getLibuvNow()` for repeating timers, `insert(timer, timer._idleTimeout, start)`), `processTimers`. [^node-timers-src]
- [`lib/internal/process/promises.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/promises.js) — Node.js source. Rank 1. Backs: `unhandledRejection` stores the promise and sets the flag; `handledRejection` removes it; `processPromiseRejections` emits the events. [^node-promises]
- [`lib/internal/process/execution.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/execution.js) — Node.js source. Rank 1. Backs: after a handled uncaught exception, `require('timers').setImmediate(noop)` with the quoted comment. [^node-execution]
- [`src/node.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node.cc) — Node.js source. Rank 1. Backs: `StartExecution` opens an `InternalCallbackScope`. [^node-cc]
- [`src/node_http_parser.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_http_parser.cc) — Node.js source. Rank 1. Backs: parser callbacks run in `InternalCallbackScope(this, InternalCallbackScope::kSkipTaskQueues)`; `OnStreamRead` calls `Execute` and then `MakeCallback`. [^node-http-parser]
- [`src/api/embed_helpers.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/api/embed_helpers.cc) — Node.js source. Rank 1. Backs: `SpinEventLoopInternal`: `uv_run`, `uv_loop_alive`, `EmitProcessBeforeExit`, loop again while alive. [^node-embed]
- [`deps/uv/src/unix/core.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/core.c) — libuv 1.52.1. Rank 1. Backs: `uv__loop_alive`. [^uv-core]
- [Events: Asynchronous vs. synchronous](https://nodejs.org/docs/latest-v24.x/api/events.html#asynchronous-vs-synchronous) — Node.js docs, v24. Rank 1. Backs: listeners are called synchronously in registration order; async listeners and unhandled rejections; `captureRejections`. [^node-events]
- [Process](https://nodejs.org/docs/latest-v24.x/api/process.html) — Node.js docs, v24. Rank 1. Backs: `'beforeExit'`, `'exit'` listeners, exit code 13. [^node-process]
- [Timers](https://nodejs.org/docs/latest-v24.x/api/timers.html) — Node.js docs, v24. Rank 1. Backs: `timeout.unref()` and `immediate.unref()`. [^node-timers-api]
- [HTML Standard: Event loops](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model) — WHATWG, living. Rank 1. Backs: "clean up after running script" performs a microtask checkpoint only when the JavaScript execution context stack is empty. [^html-loop]

## Related
- [event-loop-ticks-nexttick-and-timers-deep-dive.md](event-loop-ticks-nexttick-and-timers-deep-dive.md) — the rules these cases apply.
- [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md) — the frames below a callback, and how to read these stacks.
- [node-runtime-layers-v8-libuv-and-node.md](node-runtime-layers-v8-libuv-and-node.md) — who owns the two queues.
- [promise-rejections.md](promise-rejections.md) — unhandled rejection modes and floating promises.
- [../javascript/async/event-loop-and-async-await.md](../javascript/async/event-loop-and-async-await.md) — `async`/`await` basics.
