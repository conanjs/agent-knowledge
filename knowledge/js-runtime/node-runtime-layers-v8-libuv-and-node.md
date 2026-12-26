---
schema: knowledge-doc/v1
type: concept
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6, libuv 1.52.1) on macOS arm64", "ECMAScript (ECMA-262, living, read 2026-12-20)", "HTML Standard (living, read 2026-12-19)"]
last-verified: 2026-12-21
last-updated: 2026-12-21
tags: [nodejs, v8, libuv, isolate, context, microtask, microtask-policy, task, macrotask, settimeout, heap, external-memory, buffer, worker-threads, thread-pool, embedder, host]
---

# Who owns what in Node.js: V8, libuv and Node's own code

## Summary
**TL;DR:** A Node.js process is three layers. **V8** runs JavaScript: the language's built-ins, the heap of JavaScript objects with its garbage collector, and the microtask queue. **libuv** is the event loop: it waits for I/O and timers, and owns a pool of threads for blocking work. **Node.js** itself (C++ and JavaScript) joins them: it provides every API that is not in the language (`setTimeout`, `process`, `fs`, `Buffer`, `Worker`), decides **when** V8's microtask queue is drained, and keeps the next-tick queue. V8 has no timers, no event loop and no workers of its own: a bare V8 context has `Promise` but no `setTimeout` and no `queueMicrotask`. "Macrotask" is not a term of any standard; browsers have *tasks* (HTML Standard), Node.js has libuv *phases*.
**Use this when:** deciding which layer a behaviour belongs to (and so which docs or source to read), reading `process.memoryUsage()`, counting the threads of a Node.js process, or explaining why promise callbacks run where they do.
**Not this doc:** the order of callbacks inside the loop → [event-loop-ticks-nexttick-and-timers-deep-dive.md](event-loop-ticks-nexttick-and-timers-deep-dive.md); how V8's garbage collector works → [v8-memory-and-startup-deep-dive.md](v8-memory-and-startup-deep-dive.md).

## Problem
"The event loop", "the microtask queue", "the heap" and "workers" are often all credited to V8. Then questions such as "why does `setTimeout` behave differently in a browser", "why does my 100 MB `Buffer` not show in `heapUsed`" or "who runs promise callbacks" have no clear answer, because each belongs to a different layer with a different owner and source tree.

## Mental model
A restaurant: **V8** is the cook, who knows every recipe (the language) and keeps a small order pad of follow-ups (microtasks), but never leaves the kitchen and has no clock. **libuv** is the door and the bell: it watches who arrives, what is ready and which alarm rang. **Node.js** is the manager who hired both: it tells the cook what to cook when the bell rings, tells the cook when to work through the order pad, and owns everything in the building that is not cooking.

```
┌──────────────────────────── one Node.js process ─────────────────────────────┐
│  Your JavaScript                                                             │
│  ───────────────────────────────────────────────────────────────────────────  │
│  Node.js JavaScript (lib/): timers lists, next-tick queue, streams, fs, …    │
│  Node.js C++ (src/): bindings, InternalCallbackScope, Worker, Buffer memory  │
│  ───────────────────────────────┬─────────────────────────────────────────── │
│  V8 (deps/v8)                   │  libuv (deps/uv)                           │
│  • runs JavaScript, compiles it │  • the event loop and its phases           │
│  • ECMAScript built-ins         │  • timers, sockets, files, signals         │
│  • heap of JS objects + GC      │  • thread pool (4 threads by default)      │
│  • microtask queue              │  • threads, mutexes (used by Workers too)  │
└─────────────────────────────────┴────────────────────────────────────────────┘
```

## How it works
1. **V8 implements the language only.** ECMAScript defines promises and "jobs", but leaves scheduling to the host: jobs "are scheduled for execution by ECMAScript host environments", through host hooks such as `HostEnqueuePromiseJob` ✅[^ecma]. Timers, I/O and `queueMicrotask` are not in ECMAScript; the HTML Standard defines `setTimeout` and `queueMicrotask` for browsers ✅[^html-loop], and Node.js implements its own versions. In a V8 context created without Node's globals, `Promise`, `Array`, `Atomics` and `WebAssembly` existed, while `queueMicrotask`, `setTimeout`, `setImmediate`, `process`, `fetch` and `Buffer` were `undefined` ✅[^lab].
2. **The microtask queue is V8's, but V8 drains it only when the embedder says so.** V8 offers three policies: explicit ("microtasks are invoked with the `Isolate::PerformMicrotaskCheckpoint()` method"), scoped, and auto ("when the script call depth decrements to zero") ✅[^v8-microtask]. Node.js sets `kExplicit` ✅[^node-h]. So in Node.js, microtasks run only where Node's code calls a checkpoint:

   | Where Node.js drains microtasks | Source |
   |---|---|
   | When a callback from C++ into JavaScript returns and no next-tick is pending | `InternalCallbackScope::Close` → `PerformCheckpoint` ✅[^node-callback] |
   | After each drain of the next-tick queue | `processTicksAndRejections` → `runMicrotasks()` → `PerformCheckpoint` ✅[^node-taskq] ✅[^node-taskq-cc] |
   | Between two timers and between two immediates | `runNextTicks()` ✅[^node-timers-src] |
   | For a `vm` context with `microtaskMode: 'afterEvaluate'`: right after its script ran, on that context's own queue | `node_contextify.cc` ✅[^node-contextify] |

   Microtasks never interrupt running JavaScript: a promise callback queued before 30 ms of synchronous work had not run when the work ended ✅[^lab].
3. **libuv knows nothing about JavaScript.** Its loop calls C callbacks in phases (timers, pending, idle, prepare, poll, check, close) ✅[^uv-core]. Microtasks and next-ticks are not libuv phases; they run in Node's wrapper around each callback (point 2). The loop is not a separate thread: Node.js calls `uv_run` on the main thread ✅[^node-embed], libuv calls a C callback, Node's C++ calls into V8, the JavaScript runs and returns, and the loop continues, all on that one thread. Only the thread pool works elsewhere; when a pool thread finishes, it wakes the loop (`uv_async_send`) and the result's callback runs on the loop thread ✅[^uv-threadpool].
4. **Timers are Node.js on top of libuv.** `setTimeout` is JavaScript in Node's `lib/timers.js`; it keeps lists of timers and arms one libuv timer ✅[^node-timers-src]. A browser implements `setTimeout` from the HTML Standard instead ✅[^html-timers], which is why the two differ (1 ms minimum in Node.js, 4 ms nesting clamp in browsers).
5. **Memory has two owners.** V8 owns the heap of JavaScript objects: "An isolate is a VM instance with its own heap" ✅[^v8-embed]; `heapTotal` and `heapUsed` "refer to V8's memory usage" ✅[^node-process]. The bytes of a `Buffer` or `ArrayBuffer` are allocated by Node's allocator outside that heap and reported as `external` and `arrayBuffers` ✅[^node-process] ✅[^node-env-cc]. `rss` is the whole process: both, plus code and native memory ✅[^node-process].
6. **Three kinds of threads, three owners.**

   | Threads | Owner | What they run | Size |
   |---|---|---|---|
   | The main thread | the process | your JavaScript and the event loop | 1 |
   | V8 platform threads | created by Node.js for V8 (`NodePlatform`) | V8's background jobs (garbage collection, compilation) | `--v8-pool-size`, default 4 ✅[^node-platform] ✅[^node-cli] |
   | libuv thread pool | libuv | blocking work behind async APIs: `fs`, `dns.lookup`, some `crypto`, `zlib` | `UV_THREADPOOL_SIZE`, default 4, started on first use ✅[^uv-threadpool] ✅[^node-cli] |
   | Worker threads | Node.js (`worker_threads`) | JavaScript, each with its own V8 isolate and its own libuv loop | one per `new Worker()` ✅[^node-worker-cc] |

   Sampled with the macOS tool `sample`, which lists every thread of a process with its call stack ✅[^lab-threads].

   | Thread name | Count | Stack when the server is idle | Who sets the name |
   |---|---|---|---|
   | main thread | 1 | `node::Start` → `SpinEventLoopInternal` → `uv_run` → `uv__io_poll` → `kevent` (asleep in the kernel) | the process |
   | `V8Worker` | 4 | `PlatformWorkerThread` → `BlockingPop` → `uv_cond_wait` (waiting for a task) | `node_platform.cc` ✅[^node-platform] |
   | `DelayedTaskSchedulerWorker` | 1 | its own small `uv_run` → `uv__io_poll` → `kevent`: it holds V8's delayed tasks | `node_platform.cc` ✅[^node-platform] |
   | `SignalInspector` | 1 | `StartIoThreadMain` → `uv_sem_wait`: waits for the signal that starts the debugger | `inspector_agent.cc` ✅[^node-inspector] |
   | `libuv-worker` | 4, only after the pool's first use | `worker` → `uv_cond_wait` (waiting for work) | `threadpool.c` ✅[^uv-threadpool] |

   That is the 7 threads counted before the first `fs` call and the 11 after it. With six `pbkdf2` jobs queued, the four `libuv-worker` threads were inside `node::crypto::…PBKDF2…` → `SHA512_Final` while the main thread stayed in `kevent`; with a timer callback computing for 3 s, the main thread was in `uv_run` → `uv__run_timers` → `Environment::RunTimers` → JavaScript code and every other thread was still waiting ✅[^lab-threads].

7. **A Worker is a Node.js feature built from both libraries.** `new Worker()` starts an operating-system thread with libuv (`uv_thread_create_ex`), creates a new libuv loop (`uv_loop_init`) and a new V8 isolate (`NewIsolate`) on it ✅[^node-worker-cc]. So a worker has its own heap, globals, microtask queue, next-tick queue and event loop. V8 has no `Worker` API; the browser's `Worker` comes from the HTML Standard, not from V8 ✅[^lab].
8. **Node's JavaScript half and C++ half meet in three ways.** The next-tick queue and the timer lists are ordinary JavaScript objects in the V8 heap, managed by JavaScript in `lib/` ✅[^node-taskq] ✅[^node-timers-src]. The C++ half reaches them like this:

   | Bridge | Example |
   |---|---|
   | JavaScript hands C++ a function to call later | `setTickCallback(processTicksAndRejections)` and `setupTimers(processImmediate, processTimers)` at startup; C++ then calls `tick_callback_function()` and `timers_callback_function()` ✅[^node-taskq] ✅[^node-bootstrap] ✅[^node-callback] |
   | C++ exposes functions to JavaScript (`internalBinding`) | `runMicrotasks`, `enqueueMicrotask` from `internalBinding('task_queue')` ✅[^node-taskq] |
   | A small array both sides read and write | `tickInfo[kHasTickScheduled]`: JavaScript sets it to 1 when the next-tick queue is not empty, and C++ reads it in `InternalCallbackScope::Close` to choose between a plain microtask checkpoint and the tick callback ✅[^node-taskq] ✅[^node-callback] |

   So one C++ call into `processTimers` or `processImmediate` runs many JavaScript callbacks. They are not separate calls from C++, which is why that JavaScript calls `runNextTicks()` itself between two callbacks: it runs microtasks when no next-tick is pending, then, if a next-tick is pending, the full drain loop ✅[^node-taskq].

## Worked example
One script on Node.js 24.22.1, macOS arm64 ✅[^lab].

| Step | Output | Which layer explains it |
|---|---|---|
| Bare V8 context | `Promise: function … queueMicrotask: undefined, setTimeout: undefined, process: undefined` | V8 has the language only (point 1) |
| Promise queued, then 30 ms of synchronous work | `promise callback ran during 30 ms of synchronous code: false` | Node.js drains microtasks only at its checkpoints (point 2) |
| `vm` context with `microtaskMode: 'afterEvaluate'` | right after `runInContext` returned: `["vm script end","microtask inside vm"]` | a second queue, drained by Node.js after the script |
| `Buffer.alloc(100 MB)` | `heapUsed` −1.3 MB, `external` +100.0 MB, `arrayBuffers` +100.0 MB | Buffer bytes live outside the V8 heap (point 5) |
| 1,000,000 small objects | `heapUsed` +38.2 MB, `external` 0 | JavaScript objects live in the V8 heap |
| Threads (`ps -M`) | 7 at start → 11 after 8 `fs.readFile` calls → 12 with one Worker | +4 = libuv's pool starting on first use; +1 = the worker (point 6) |
| Worker sets `globalThis.counter` to 100; main had set 1 | worker reports 100, main still reads 1; a `SharedArrayBuffer` written by the worker reads 42 on main | own isolate, own globals; only shared memory is shared (point 7) |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "Macrotask" | No standard defines it. Browsers: *tasks* from many sources (timers, user events, network, messages), not only timers ✅[^html-loop]. Node.js: no task queue, the callbacks of libuv's phases | The word is informal shorthand for "not a microtask" |
| The same V8 in a browser | Microtasks, timers and workers behave by the HTML Standard, because the browser is the host there ✅[^html-loop] | The host decides scheduling, not V8 (point 1) |
| ES module top level, or code inside `.then` | Promise callbacks run before `process.nextTick` ones | That code already runs inside a microtask drain; see the ticks deep dive |
| A big `Buffer` and `--max-old-space-size` | The limit applies to V8's heap, not to `Buffer` bytes | Different owner (point 5) |
| 8 slow `fs` calls at once | 4 run, 4 wait | libuv's pool has 4 threads by default (point 6) |
| A worker's heap limit | Its own, separate from the main thread's | Own isolate; sizes: [node-worker-default-heap-limit.md](node-worker-default-heap-limit.md) |

## Takeaways
- Language feature (promises, `async`/`await`, `Atomics`): V8 and ECMAScript. Anything about I/O, time, processes or threads: Node.js, usually on libuv.
- Promise callbacks are V8's queue drained on Node's schedule; they are not a libuv phase.
- `heapUsed` is not the process's memory: add `external`, and read `rss` for the total.
- A Node.js process has more than one thread even without workers, but only one runs your JavaScript.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-21
- Source read at Node.js v24.22.1; lab run on Node.js 24.22.1, macOS arm64, 2026-12-20. Not run on Windows or Linux (thread counts differ by platform).

## References
- [ECMAScript: Jobs and Host Operations to Enqueue Jobs](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-jobs) — Ecma TC39, living. Rank 1. Backs: "Jobs are scheduled for execution by ECMAScript host environments"; the host hooks `HostEnqueuePromiseJob` and others. [^ecma]
- [HTML Standard: Event loops](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model) — WHATWG, living. Rank 1. Backs: tasks and task sources, microtask checkpoint, `queueMicrotask`. [^html-loop]
- [HTML Standard: Timers](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timers) — WHATWG, living. Rank 1. Backs: `setTimeout` is defined by HTML. [^html-timers]
- [`deps/v8/include/v8-microtask.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/include/v8-microtask.h) — V8 as bundled in Node.js. Rank 1. Backs: the three `MicrotasksPolicy` values and their descriptions. [^v8-microtask]
- [Getting started with embedding V8](https://v8.dev/docs/embed) — V8 project, living. Rank 1. Backs: "An isolate is a VM instance with its own heap". [^v8-embed]
- [`src/node.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node.h) — Node.js source. Rank 1. Backs: `IsolateSettings.policy = v8::MicrotasksPolicy::kExplicit`. [^node-h]
- [`src/api/callback.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/api/callback.cc) — Node.js source. Rank 1. Backs: `InternalCallbackScope::Close` calls `PerformCheckpoint` when no tick is scheduled, else `tick_callback_function()`. [^node-callback]
- [`lib/internal/process/task_queues.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/task_queues.js) — Node.js source. Rank 1. Backs: `processTicksAndRejections` calls `runMicrotasks()` after the next-tick queue; `runNextTicks`; `tickInfo[kHasTickScheduled]`; `setTickCallback`; the `task_queue` binding. [^node-taskq]
- [`src/node_task_queue.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_task_queue.cc) — Node.js source. Rank 1. Backs: `runMicrotasks` is `GetMicrotaskQueue()->PerformCheckpoint`. [^node-taskq-cc]
- [`lib/internal/timers.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/timers.js) — Node.js source. Rank 1. Backs: timer lists in JavaScript, `runNextTicks()` between timers and immediates. [^node-timers-src]
- [`lib/internal/bootstrap/node.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/bootstrap/node.js) — Node.js source. Rank 1. Backs: `setupTimers(processImmediate, processTimers)`. [^node-bootstrap]
- [`src/node_contextify.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_contextify.cc) — Node.js source. Rank 1. Backs: a `vm` context's own `MicrotaskQueue` with `kExplicit`, checkpoint after `script->Run`. [^node-contextify]
- [`deps/uv/src/unix/core.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/core.c) — libuv 1.52.1. Rank 1. Backs: `uv_run` phases. [^uv-core]
- [`src/api/embed_helpers.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/api/embed_helpers.cc) — Node.js source. Rank 1. Backs: `SpinEventLoopInternal` calls `uv_run(env->event_loop(), UV_RUN_DEFAULT)`. [^node-embed]
- [`deps/uv/src/threadpool.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/threadpool.c) — libuv 1.52.1. Rank 1. Backs: 4 default threads, `UV_THREADPOOL_SIZE`, maximum 1024, started on first use; a finished work item is handed back with `uv_async_send` and its callback runs in `uv__work_done` on the loop thread. [^uv-threadpool]
- [`src/node_platform.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_platform.cc) — Node.js source. Rank 1. Backs: `NodePlatform` creates V8's worker threads with `uv_thread_create`; the thread names `V8Worker` and `DelayedTaskSchedulerWorker`. [^node-platform]
- [`src/inspector_agent.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/inspector_agent.cc) — Node.js source. Rank 1. Backs: `StartIoThreadMain` names its thread `SignalInspector`. [^node-inspector]
- [`src/node_worker.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_worker.cc) — Node.js source. Rank 1. Backs: `uv_loop_init`, `NewIsolate` and `uv_thread_create_ex` for each worker. [^node-worker-cc]
- [`src/api/environment.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/api/environment.cc) — Node.js source. Rank 1. Backs: `NodeArrayBufferAllocator::Allocate`, `SetMicrotasksPolicy(s.policy)`. [^node-env-cc]
- [Process: `process.memoryUsage()`](https://nodejs.org/docs/latest-v24.x/api/process.html#processmemoryusage) — Node.js docs, v24. Rank 1. Backs: meanings of `heapTotal`, `heapUsed`, `external`, `arrayBuffers`, `rss`. [^node-process]
- [Command-line API](https://nodejs.org/docs/latest-v24.x/api/cli.html) — Node.js docs, v24. Rank 1. Backs: `--v8-pool-size` ("V8's thread pool size which will be used to allocate background jobs"), `UV_THREADPOOL_SIZE` and the APIs that use libuv's pool. [^node-cli]
- Lab [`research/js-runtime/ticks-lab/`](../../research/js-runtime/ticks-lab/README.md): `layers.cjs`, `layers-output.txt`; Node.js 24.22.1, macOS arm64, 2026-12-20. Rank 1 (primary measurement). Backs: the Worked example and the measured claims in How it works. [^lab]
- Lab [`research/js-runtime/callback-path-lab/threads/`](../../research/js-runtime/callback-path-lab/README.md): `sample-threads.sh` with `idle-server.cjs`, `busy-js.cjs`, `busy-pool.cjs` and their outputs; Node.js 24.22.1, macOS 26.1 arm64, 2026-12-21. Rank 1 (primary measurement). Backs: the thread names, counts and stacks. [^lab-threads]

## Related
- [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md) — the call chain from libuv to a JavaScript callback, the kernel poll call and the thread pool, step by step.
- [event-loop-ticks-nexttick-and-timers-deep-dive.md](event-loop-ticks-nexttick-and-timers-deep-dive.md) — the order of callbacks inside the loop, phase by phase.
- [v8-memory-and-startup-deep-dive.md](v8-memory-and-startup-deep-dive.md) — how V8 manages its heap.
- [worker-thread-pools.md](worker-thread-pools.md) and [node-worker-default-heap-limit.md](node-worker-default-heap-limit.md) — sizing workers and their heaps.
- [../javascript/best-practices/nodejs-event-loop-and-threads.md](../javascript/best-practices/nodejs-event-loop-and-threads.md) — rules for keeping the loop and the pools free.
