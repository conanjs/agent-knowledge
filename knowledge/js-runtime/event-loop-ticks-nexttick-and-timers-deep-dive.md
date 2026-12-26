---
schema: deep-dive/v1
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (libuv 1.52.1, V8 13.6) on macOS arm64", "Chromium 156 page", "HTML Standard (living, read 2026-12-19)", "Windows 11 x64 and Linux arm64 for the rows that name them"]
last-verified: 2026-12-21
last-updated: 2026-12-21
synthesized-into: []
ranked-sources: true
tags: [nodejs, event-loop, libuv, tick, process-nexttick, microtask, queuemicrotask, promise, settimeout, setimmediate, timers, html-event-loop, browser, esm, commonjs]
---

# Ticks, `process.nextTick`, microtasks and timers: Node.js and the browser, from source

## Summary
**TL;DR:** "Tick" has four meanings, and most confusion comes from mixing them. In Node.js, after **every** callback that libuv hands to JavaScript, Node drains the **next-tick queue** completely, then V8's **microtask queue** (promise reactions, `queueMicrotask`, `await` continuations), and repeats until both are empty; only then does the loop continue. So `process.nextTick` usually runs before promise callbacks, but not always: code already running inside a microtask (an ES module's top level, a `.then` callback, an `await` continuation) sees promises first. Timers live in the loop's **timers phase**, which libuv 1.52 runs once before the loop and then at the end of every loop iteration. `setTimeout(fn, 0)` becomes `setTimeout(fn, 1)` in Node.js, measured against a millisecond clock, so the real wait was 0.02 to 5.2 ms (p50 1.18 ms). Browsers have no next-tick queue and no `setImmediate`; they run one task, then a microtask checkpoint, then maybe rendering. Their `setTimeout(fn, 0)` really is 0 ms, except that from the 6th level of nested timers on it is at least 4 ms.
**Use this when:** predicting the order of callbacks in Node.js or a page, explaining "after one tick" or "on the next tick", choosing between `process.nextTick`, `queueMicrotask`, `setImmediate` and `setTimeout(0)`, or reading Node.js code that batches work until `process.nextTick` (HTTP writes, stream resume).
**Depth:** the four meanings of "tick"; one libuv 1.52.1 loop iteration step by step from `uv_run`; what each phase holds and what one "operation" is; the C++ glue (`InternalCallbackScope::Close`) and the JS drain loop (`processTicksAndRejections`) that decide nextTick versus microtask order; ten order cases measured in CommonJS, ES modules, I/O callbacks, microtasks and between timers; `setTimeout` coercion, timer lists and the millisecond clock from source; the HTML event loop and timer clamp measured in Chromium 156; a Node.js-versus-browser matrix; a worked example where Node's HTTP layer uses `process.nextTick` to merge two writes into one HTTP chunk.

## 1. Mental model

### "Tick": four meanings

| Who says it | What it means | Example |
|---|---|---|
| libuv and the Node.js guide | **One iteration of the event loop**: one pass through all phases. The guide says `setImmediate()` "fires on the following iteration or 'tick' of the event loop" ✅[^node-guide] | `setImmediate(f)` from a timer runs in the check phase of the same or the next iteration |
| libuv's clock | The loop's cached timestamp is taken "at the start of the event loop tick" ✅[^uv-docs] | Timers compare against this cached time (§3.3) |
| Node.js's `process.nextTick` | Not a loop iteration at all: the callback runs "after the current operation is completed, regardless of the current phase", where an operation is "a transition from the underlying C/C++ handler, and handling the JavaScript that needs to be executed" ✅[^node-guide] | A `nextTick` queued in a timer callback runs before the next timer callback (§5, case E) |
| Everyday speech ("after one tick") | Usually "a bit later", without saying which queue | Ambiguous: say "after the current callback", "in the next microtask checkpoint" or "in the next loop iteration" instead |

The Node.js guide itself admits that `process.nextTick()` "fires more immediately than `setImmediate()`" and that "the names should be swapped", but they will not change ✅[^node-guide].

**Analogy:** a waiter (the JavaScript thread) works a restaurant. A **loop iteration** is one round of the whole floor: kitchen hatch (timers), new customers at the door (I/O, the poll phase), the "ready now" bell (check, `setImmediate`), tables leaving (close callbacks). After **every single table** he serves, before walking on, he first does everything on his **sticky notes** (next-tick queue), then everything on the **order pad** (microtasks), and goes back to the sticky notes if serving the pad produced new ones. A browser waiter has no sticky notes, only the order pad, and after each table he may also redecorate the room (rendering).

## 2. Concept architecture

### The actors

| Actor | What it is | Default / when empty |
|---|---|---|
| **libuv loop** (`uv_run`, `deps/uv/src/unix/core.c`) | C library that waits for I/O and timers and calls back into Node.js in fixed phases ✅[^uv-core] | Exits when nothing keeps it alive (no active handles or requests) ✅[^uv-core] |
| **Timers** (`lib/internal/timers.js`) | All `setTimeout`/`setInterval` timers, grouped into one list per duration, driven by one libuv timer ✅[^node-timers-src] | Durations below 1, above 2,147,483,647 or not a number become 1 ✅[^node-timers-src] ✅[^node-timers-api] |
| **Immediates** | `setImmediate` callbacks, run by `processImmediate` in the check phase ✅[^node-timers-src] | — |
| **Next-tick queue** (`lib/internal/process/task_queues.js`) | A JavaScript queue (`FixedQueue`) owned by Node.js, filled by `process.nextTick(cb, ...args)` ✅[^node-taskq] | Empty: `hasTickScheduled` is false, and Node runs only the V8 microtask checkpoint after a callback ✅[^node-callback] |
| **Microtask queue** | V8's queue: promise reactions (`then`/`catch`/`finally`, `await` continuations) and `queueMicrotask` ✅[^node-process] | Drained completely by each checkpoint, including microtasks queued during the drain ✅[^html-loop] |
| **`InternalCallbackScope::Close`** (`src/api/callback.cc`) | The C++ step that runs when a callback from libuv into JavaScript returns: it drains the queues ✅[^node-callback] | — |
| **`processTicksAndRejections`** | The JavaScript drain loop that `Close` calls when ticks or rejections are pending ✅[^node-taskq] | — |

## 3. How it works

### 3.1 One loop iteration in Node.js 24 (libuv 1.52.1)

`uv_run` in default mode, from source ✅[^uv-core].

```
uv_run(loop, UV_RUN_DEFAULT)
 ├─ once, before the loop: update time, run due timers        ← "timers can run before entering the loop"
 └─ while (loop alive):
     1. pending      I/O callbacks deferred from the last iteration
     2. idle, prepare (internal)
     3. poll         wait for I/O up to the next timer's due time, then run I/O callbacks
     4. pending      up to 8 more rounds of deferred callbacks (for example write callbacks)
     5. check        setImmediate callbacks
     6. closing      'close' callbacks
     7. update time, run due timers
```

- Since libuv 1.45.0 (Node.js 20), timers run **after** the poll phase in each iteration; for backward compatibility libuv still runs them once before entering the loop ✅[^node-guide] ✅[^uv-core].
- The poll phase blocks only "until the soonest timer's threshold is reached", and runs I/O callbacks synchronously until the queue is empty or a system-dependent limit is hit ✅[^node-guide].
- **After every JavaScript callback** in any phase (a timer, an immediate, an I/O callback), the queues of §3.2 are drained before the next callback of the same phase. For timers and immediates this is explicit in JavaScript: `listOnTimeout` and `processImmediate` call `runNextTicks()` between two callbacks ✅[^node-timers-src].

**Where the loop's clock is refreshed.** Timers are compared with `loop->time`, a cached reading of the system clock in whole milliseconds, not with the clock itself (§3.3). "Update time" in step 7 refreshes that cache just before the due check, because the sleep in poll and the callbacks of the check and close steps have used up real time since the last reading. The places that refresh it ✅[^uv-core] ✅[^uv-kqueue] ✅[^node-env].

| When | Code | Why there |
|---|---|---|
| Before the timers that run once ahead of the loop | `uv__update_time` in `uv_run` | first reading |
| After every kernel poll call, even one that did not wait | `uv__io_poll_check` | "there is no guarantee that the operating system didn't reschedule our process while in the syscall" |
| Before the timers at the end of each iteration | `uv__update_time` in `uv_run` | so that timers which became due during the iteration are seen |
| Whenever Node.js needs "now" for a timer: a new `setTimeout`, the argument of `processTimers` | `GetNowUint64` calls `uv_update_time` | a new timer must start from the real time |

Nothing refreshes it between the timers step and the next poll, yet poll does not oversleep. The wait is computed from the cached time (`timeout - loop->time`), then corrected inside poll: `base = loop->time` is saved at entry, the clock is refreshed after each kernel call, and the time already gone is subtracted (`diff = loop->time - base; if (diff >= timeout) return; timeout -= diff`) ✅[^uv-kqueue]. Node.js also turns on libuv's idle-time metric, which makes poll start with one call that does not wait (`timeout = 0`), so the correction happens before any sleep ✅[^uv-kqueue] ✅[^node-cc]. Measured: timer A due at 10 ms blocks for 30 ms, timer B is due at 20 ms ✅[^lab-ticks].

| A's callback | A ended at | B ran at | B after A | Why |
|---|---|---|---|---|
| does not touch timers | 41.1 ms | 41.2 ms | 0.1 ms | the libuv timer is re-armed for a moment already past; poll's first call does not wait, the refreshed clock shows the wait is over, poll returns |
| creates (and clears) a timer before it ends | 41.1 ms | 42.4 ms | 1.2 ms | creating a timer refreshed the clock, so `RunTimers` saw that B was overdue and re-armed the libuv timer with its minimum of 1 ms (`duration_ms > 0 ? duration_ms : 1`) |

In both cases B ran one loop iteration after A, not in the same timers step, because `processTimers` received "now" once, before A ran.

### 3.2 What runs after a callback: next-tick queue, then microtasks, repeated

When a callback from libuv returns, `InternalCallbackScope::Close` does this ✅[^node-callback].

1. If **no next-tick is scheduled**, it runs V8's microtask checkpoint (`PerformCheckpoint`).
2. If next-ticks (or unhandled-rejection warnings) are pending, it calls `processTicksAndRejections` ✅[^node-callback].

`processTicksAndRejections` ✅[^node-taskq].

```js
do {
  while ((tock = queue.shift()) !== null) { /* run one nextTick callback */ }   // drain the next-tick queue
  runMicrotasks();                                                             // then drain V8's queue
} while (!queue.isEmpty() || (hasRejectionToWarn() && processPromiseRejections()));
```

Consequences:

| Situation | Order | Why |
|---|---|---|
| A callback (or a CommonJS main script) queued both kinds | all next-ticks, then all microtasks | inner `while` first, then `runMicrotasks()` ✅[^node-taskq] |
| A next-tick queues another next-tick | runs in the same inner `while`, before any microtask | the queue is re-read until empty ✅[^node-taskq] |
| A microtask queues another microtask | runs in the same `runMicrotasks()` | V8 drains its queue fully ✅[^html-loop] |
| A microtask queues a next-tick | waits until V8's queue is empty, then the outer `do … while` runs it | the next-tick queue is only checked between drains ✅[^node-taskq] |
| An ES module's top level queues both | microtasks first | "ESM modules are processed already as part of the microtask queue", so Node is already draining it ✅[^node-process] |
| 100,000 next-ticks queued one by one | all run before a due timer | the loop does not continue until the queue is empty; covered with measurements in `JN-E3` of [nodejs-event-loop-and-threads.md](../javascript/best-practices/nodejs-event-loop-and-threads.md) |

The Node.js docs summarize the same rule: "every time the 'next tick queue' is drained, the microtask queue is drained immediately after", so in CommonJS `process.nextTick()` callbacks run before `queueMicrotask()` ones, and in ES modules the reverse ✅[^node-process].

**Both queues are first in, first out.** `queue.shift()` takes the oldest next-tick and `process.nextTick()` appends at the end (`queue.push`), so a next-tick queued by a next-tick runs after the ones already waiting, in the same drain ✅[^node-taskq]. A promise callback queued by a next-tick goes to V8's queue and waits until the next-tick queue is empty. One script, with `tick1` and `tick2` queued first ✅[^lab-ticks].

| # | Printed | Why there |
|---|---|---|
| 1 | `tick1` (it queues `tick3` and `promiseA`) | oldest next-tick |
| 2 | `tick2` | queued before `tick3` |
| 3 | `tick3` | appended during the drain; the inner `while` continues until the queue is empty |
| 4 | `promiseB` (queued by the main script) | `runMicrotasks()`; older than `promiseA` |
| 5 | `promiseA` (it queues `tick4` and `promiseC`) | same drain |
| 6 | `promiseC` | queued during V8's drain; V8 continues until its queue is empty |
| 7 | `tick4` | the outer `do … while (!queue.isEmpty())` goes round again |

**The flag between JavaScript and C++ is separate from the loop condition.** `process.nextTick()` sets `tickInfo[kHasTickScheduled]` to 1 when the queue goes from empty to non-empty, and `processTicksAndRejections` sets it back to 0 when it ends ✅[^node-taskq]. Only C++ uses it as a decision: when a callback returns, `InternalCallbackScope::Close` reads the flag. If it is 0, C++ runs the microtask checkpoint itself and does not call any JavaScript; it then reads the flag again, because a microtask may have called `process.nextTick()`. If the flag is 1 (at the first or the second reading), C++ calls the JavaScript function `processTicksAndRejections` ✅[^node-callback]. Inside that function the loop does not read the flag: it asks the queue itself (`queue.shift()`, `queue.isEmpty()`). The flag lets C++ skip the call of that JavaScript function after the many callbacks that queued no next-tick.

Two different things are both loosely called "calling JavaScript" here. `PerformCheckpoint` is a call from Node's C++ into V8's C++; it runs JavaScript only if the microtask queue holds something, and it returns at once when the queue is empty. Calling `processTicksAndRejections` means entering one specific JavaScript function of Node.js, which then calls `runMicrotasks()`, the same `PerformCheckpoint` reached from JavaScript ✅[^node-callback] ✅[^node-taskq]. So with the flag at 0, microtasks still run, but Node's own drain function does not. Counted exactly for 1,000 immediates, one per loop iteration: 1 call of `processTicksAndRejections` when each queues nothing, 1 when each queues a promise callback, 1,001 when each queues a next-tick (the 1 is the measuring code). The saving is not visible in time: one loop iteration took 13,200 to 18,000 ns in all three cases. Counts, timing and more cases: [node-callback-scheduling-cases.md](node-callback-scheduling-cases.md).

### 3.3 Timers from source

1. **Coercion.** The `Timeout` constructor does `after *= 1`, then `if (!(after >= 1 && after <= TIMEOUT_MAX)) after = 1`, with a `TimeoutOverflowWarning` above the maximum and a one-time `TimeoutNegativeWarning` for negatives ✅[^node-timers-src]. The API docs: "When delay is larger than 2147483647 or less than 1 or NaN, the delay will be set to 1. Non-integer delays are truncated to an integer." ✅[^node-timers-api]
2. **Lists by duration.** `insert()` truncates the delay (`MathTrunc`), stamps `_idleStart` with the loop's current time and appends the timer to the list for that duration; a priority queue of lists keyed by expiry drives one libuv timer (`scheduleTimer`) ✅[^node-timers-src].
3. **A millisecond clock.** libuv keeps `loop->time = uv__hrtime(UV_CLOCK_FAST) / 1000000`, whole milliseconds, "cached at the start of the event loop tick" ✅[^uv-internal] ✅[^uv-docs]. Node refreshes it before reading it for a new timer (`GetNowUint64` calls `uv_update_time` then `uv_now`) ✅[^node-env]. Expiry is `start + msecs` in whole milliseconds, so a 1 ms timer set at 10.98 ms real time is due at 11 ms: 0.02 ms later (case G's minimum).
4. **When due timers run.** In the timers step of §3.1; each list runs its due timers in order, with `runNextTicks()` between them ✅[^node-timers-src].
5. **`setTimeout(0)` versus `setImmediate`.** Inside I/O callbacks, immediate first, always. From the main module, it depends on whether 1 ms passed before the pre-loop timer check ✅[^node-guide] ✅[^lab-ticks].

### 3.4 The browser: tasks, microtask checkpoints, rendering, clamped timers

The HTML Standard's event loop, in short ✅[^html-loop].

1. Take one **task** from a task queue (a timer, a message, an input event, a network callback) and run it.
2. **Microtask checkpoint:** run microtasks until the queue is empty. A checkpoint also happens whenever script finishes and the JavaScript execution context stack becomes empty ("clean up after running script") ✅[^html-loop].
3. If the page has a **rendering opportunity**: update the rendering (`requestAnimationFrame` callbacks, style, layout, paint). Detail and measurements: [measuring-event-loop-blocking-deep-dive.md](event-loop-blocking/measuring-event-loop-blocking-deep-dive.md).

There is no next-tick queue and no `setImmediate` (`typeof process` and `typeof setImmediate` were both `undefined` in Chromium 156) ✅[^lab-browser]. `MessageChannel` is the usual stand-in for "run as a new task soon".

**Timers** ✅[^html-timers].
- "If timeout is less than 0, then set timeout to 0." There is no 1 ms minimum.
- "If nestingLevel is greater than 5, and timeout is less than 4, then set timeout to 4." The nesting level counts timers that were created by timer callbacks.

Measured in Chromium 156, tab visible ✅[^lab-browser].

| Case | Result |
|---|---|
| Order from one task | `sync > promise > queueMicrotask > timeout0 > messageChannel` |
| Queued inside a microtask | `promise > queueMicrotask > timeout0` |
| Two 5 ms timers, the first queues a promise | `t1 > t1-promise > t2` (a checkpoint after each task) |
| Set with 1, then 0, then -5 | `set with 0 > set with -5 > set with 1` (0 is really less than 1) |
| 50 separate `setTimeout(0)` from fresh tasks | min 0.00, p50 0.00, max 0.10 ms (0.1 ms clock) |
| A chain of nested `setTimeout(0)` from a fresh task, 3 runs | levels 1–6: 0.00–0.10 ms; levels 7–10: 4.4–4.6 ms |
| `setInterval(0)` from a fresh task | gaps 0.10, 0, 0, 0, 0, 0, then 4.6, 4.5 ms |

The 7th timer is the first one created by a callback whose nesting level is above 5, so it is the first one clamped. A chain that starts inside a task that is itself a nested timer inherits that level and is clamped sooner: a first attempt that started after several chained `await`ed timers was clamped from its 3rd step ✅[^lab-browser].

### 3.5 Each phase, and what one "operation" is

An **operation** is one call from C++ (libuv or Node's own C++) into a JavaScript function, until that function returns ✅[^node-guide]. The next-tick queue and the microtask queue are not phases: they are drained at the end of every operation, in whatever phase it happened ✅[^node-callback].

```
libuv (C) is in the poll phase and has two finished file reads
  │
  ├─ operation 1: C++ calls the JS callback of read A
  │     JS runs to the end ............ "io-A callback"
  │     └─ on return: next-tick queue . "io-A nextTick"
  │                   microtasks ...... "io-A promise"     (repeat until both are empty)
  │
  ├─ operation 2: C++ calls the JS callback of read B
  │     JS runs to the end ............ "io-B callback"
  │     └─ on return: next-tick queue . "io-B nextTick"
  │                   microtasks ...... "io-B promise"
  │
  └─ poll has nothing more → check phase: "io-A immediate", "io-B immediate" → … → timers: "io-A timeout 0", "io-B timeout 0"
```

The lab printed exactly this order ✅[^lab-ops]. An operation is the **outermost** call only: a JavaScript function that returns to other JavaScript does not end it. `process.nextTick(cb)` itself only appends `cb` to the queue and returns; a main script that calls a function which calls `process.nextTick` printed the function's line, then the rest of the script, then the callback, because the whole script is one operation ✅[^lab-ops].

**An operation is not the same thing as the C++ callback that libuv calls: it happens inside it.** libuv calls a C++ function of Node.js (the "C callback"); that function calls a JavaScript function through `MakeCallback`, which opens an `InternalCallbackScope`; when the JavaScript function returns to C++, the scope closes and drains the two queues; only then does the C++ function return to libuv ✅[^node-callback].

```
uv__io_poll                                   libuv, poll phase
└─ read_cb(stream, nread, buf)                the C callback: a C++ function of Node.js, called by libuv
   └─ OnUvRead → … → MakeCallback             Node.js C++
      ├─ InternalCallbackScope opens          ← the operation starts
      │    onStreamRead → your 'data' listener    JavaScript
      │    (JavaScript returns to C++)
      └─ InternalCallbackScope::Close         ← the operation ends: next-ticks, then microtasks
   (read_cb returns to libuv)
```

"When a callback returns" in this doc always means the middle step: the JavaScript function returning to C++. One C callback usually holds one operation, but not always: a C callback that calls no JavaScript (the empty idle callback) holds none, and a JavaScript call made from C++ while another one is still running (a nested scope) does not drain, because `Close` returns early when `async_callback_scope_depth() > 1` ✅[^node-callback]. `RunTimers` and `CheckImmediate` open one scope for a whole batch of timers or immediates, which is why Node's JavaScript drains between them by hand (`runNextTicks`).

Two details of the poll step ✅[^uv-core] ✅[^uv-timer].
- **How long poll may wait:** 0 (do not wait) when the loop is stopping, has no active handles or requests, or has pending callbacks, idle handles or closing handles; otherwise the time to the nearest timer: 0 if one is already due, and without any timer it waits until an I/O event arrives. Measured on Linux with strace: `epoll_pwait(…, 300)` with only a 300 ms timer, a single `epoll_pwait(…, 0)` with a `setImmediate` pending, and `epoll_pwait(…, -1)` with only a listening server. Each wait is preceded by one call with timeout 0, because Node.js turns on libuv's idle-time metric ([libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §3.2).
- **The up-to-8 extra pending rounds:** a callback that ran in poll can queue new pending callbacks (the source names write callbacks). libuv runs the pending queue again right after poll, at most 8 times, "to avoid loop starvation": so they do not wait a full iteration, and a chain of them cannot hold the loop forever. Timers and immediates are a special case: one C++ call runs many JavaScript callbacks (`processTimers`, `processImmediate`), so Node drains the two queues itself between callbacks with `runNextTicks()` ✅[^node-timers-src].

What each box of the loop diagram is:

| Phase | What libuv does there | What Node.js puts there | Example |
|---|---|---|---|
| **timers** | Runs every libuv timer whose due time is at or before the loop's cached time (`uv__run_timers`) ✅[^uv-core] | One libuv timer for all JavaScript timers; its callback `RunTimers` calls `processTimers`, which runs each due `setTimeout`/`setInterval` callback ✅[^node-env] ✅[^node-timers-src] | `setTimeout(f, 100)`: `f` runs in the first timers phase at or after 100 ms; a long callback elsewhere delays it ✅[^node-guide] |
| **pending callbacks** | Runs I/O callbacks that an earlier step put off (`uv__run_pending`) ✅[^uv-core] | Nothing from JavaScript directly | Some systems report a TCP `ECONNREFUSED` here; write-completion callbacks are run up to 8 extra rounds after poll (only for a write that finished inside `uv_write()`) ✅[^node-guide] ✅[^uv-core] |
| **idle, prepare** | Runs idle handles, then prepare handles, once each, just before poll ✅[^uv-core] | "Only used internally" ✅[^node-guide]. Node starts an empty idle handle while `setImmediate` callbacks are pending: "needed only to stop the event loop from blocking in poll" ✅[^node-env] | Not reachable from JavaScript |
| **poll** | Asks the operating system for I/O events (`uv__io_poll`) and runs their callbacks. It may **sleep** here: the wait is the time to the nearest timer, or 0 when the loop is stopping, has nothing active, has idle handles, pending callbacks or closing handles (`uv__backend_timeout`) ✅[^uv-core] | Almost all I/O callbacks: socket data, new connections, file and DNS results ✅[^node-guide] | With only a 50 ms timer pending, the loop slept in poll and the timer ran at 51.1 ms; with a `setImmediate` always pending, the loop made about 3,500 iterations in the same 50 ms ✅[^lab-ops] |
| **check** | Runs check handles right after poll (`uv__run_check`) ✅[^uv-core] | One check handle whose callback `CheckImmediate` runs the `setImmediate` queue ✅[^node-env] | `setImmediate(f)` from an I/O callback runs here, before any timer ✅[^lab-ops] |
| **close callbacks** | Finishes handles that were closed and calls their close callbacks (`uv__run_closing_handles`) ✅[^uv-core] | `'close'` events of handles closed abruptly, for example `socket.destroy()`; other `'close'` events go through `process.nextTick()` ✅[^node-guide] | In the lab: socket data (poll) → immediate (check) → socket `'close'` → `setTimeout(0)` (timers) ✅[^lab-ops] |

## 4. Worked examples

### 4.1 Ten cases, measured

Node.js 24.22.1, libuv 1.52.1, macOS arm64 ✅[^lab-ticks].

| Case | Where the code runs | Order printed |
|---|---|---|
| A | CommonJS main script | `sync > nextTick > promise > queueMicrotask > immediate > timeout0` |
| J | ES module top level | `sync > promise > queueMicrotask > nextTick > immediate > timeout0` |
| B | CommonJS main: a next-tick and a promise that each queue one of each | `tick1 > tick-from-tick1 > promise1 > promise-from-tick1 > promise-from-promise1 > tick-from-promise1` |
| C | inside a `.then` callback | `promise > queueMicrotask > nextTick` |
| D | inside an `fs.readFile` callback | `nextTick > promise > immediate > timeout0` |
| E | two 5 ms timers and two immediates; `t1` and `i1` queue more | `i1 > i1-promise > i2 > t1 > t1-tick > t1-promise > t2` |
| F | timers set with 1, 0, -5, 0.5, 2 (in that order) | `set with 1 > set with 0 > set with -5 > set with 0.5 > set with 2` |
| G | 200 chained `setTimeout(fn, 0)`: real delay | min 0.024 ms, p50 1.182, p90 1.220, max 5.176 |
| H | 100,000 chained next-ticks versus a 0 ms timer | the timer ran after all 100,000 |
| I | `setTimeout(0)` and `setImmediate` from a main module, 40 fresh processes | immediate first 39 times, timeout first once |

How each follows from §3.1 and §3.2:

- **A versus J:** the same code; only the module type differs. In J the module body itself runs inside V8's microtask drain, so promises queued there run in that drain, before Node gets back to its next-tick queue (§3.2) ✅[^lab-ticks] ✅[^node-process].
- **B:** `tick1` runs; its new next-tick runs in the same inner loop; `runMicrotasks()` then runs `promise1`, `promise-from-tick1` and `promise-from-promise1` (queued during the drain); `tick-from-promise1` waits for the outer loop ✅[^lab-ticks] ✅[^node-taskq].
- **C:** the same rule as the last line of B: inside a microtask, a next-tick waits for V8's queue to empty ✅[^lab-ticks].
- **D:** inside an I/O callback (poll phase), the check phase (immediates) comes before the timers of the same iteration, so `setImmediate` always wins there ✅[^lab-ticks]; the guide states the same ✅[^node-guide].
- **E:** immediates run in the check phase, before the 5 ms timers are due; between `t1` and `t2` (same list) Node runs `runNextTicks()`, so `t1`'s next-tick and promise run before `t2` ✅[^lab-ticks] ✅[^node-timers-src].
- **F:** 0, -5 and 0.5 all become 1 (§3.3), so they join the existing 1 ms list behind `set with 1`, in insertion order ✅[^lab-ticks] ✅[^node-timers-src]. Node also printed `TimeoutNegativeWarning: -5 is a negative number. Timeout duration was set to 1.` ✅[^lab-ticks].
- **G:** "1 ms" is measured on a whole-millisecond clock (§3.3), so the wait can be far below 1 ms when the call happens just before the millisecond changes ✅[^lab-ticks].
- **I:** the guide calls this order "non-deterministic" from the main module ✅[^node-guide]. On this machine the pre-loop timer check usually came before 1 ms had passed, so the timer was not due yet and the check phase ran first ✅[^lab-ticks].

**The same lab on Windows 11** (x64, Node.js 24.22.1, libuv 1.52.1) ✅[^lab-win]. Cases A to F, H and J printed the same orders as on macOS. What differed is time:

| Measurement | macOS arm64 | Windows 11 x64 |
|---|---|---|
| G: real delay of `setTimeout(fn, 0)`, 200 chained runs | min 0.024, p50 1.182, p90 1.220, max 5.176 ms | min 0.033, p50 15.486, p90 16.012, max 16.441 ms |
| I: `setTimeout(0)` versus `setImmediate` from the main module, 40 processes | immediate first 39 times | immediate first 36 times |
| A 50 ms timer with nothing else pending | ran after 51.1 ms | ran after 62.4 ms |
| Two 100 ms timers created about 1 ms apart (`NODE_DEBUG=timer`) | A at 112 ms, B at 113 ms | A at 122 ms, B at 137 ms |
| A refused TCP connect, next to a 0 ms timer and a `setImmediate` | `'error'` arrives in poll | order printed: `nextTick`, `timeout 0`, `error event: ECONNREFUSED`, `immediate` |

So the order rules of §3 held on Windows, while a timer that had to wait in poll ran up to about 16 ms late there. Why the wait is longer on Windows was not examined.

### 4.2 Node's HTTP layer batches writes until `process.nextTick`

A NestJS 11.2.4 `@Sse()` endpoint on Fastify 5.12.5 writes the response headers, then two pieces of body (`"\n"` and the first event) in one synchronous call chain, inside a promise reaction (Nest subscribes in a `.then`). Every response and socket write was traced, with the client in a separate process ✅[^lab-wire].

| Time (server) | What runs | Effect |
|---|---|---|
| 69.566 ms | `res.writeHead(200)`, then `res.flushHeaders()` | `_send('')` puts the header text in front of an empty body and writes it: **kernel write 1**, 279 bytes |
| 71.933 ms | `res.write("\n")` | `write_()` sees the socket not corked: `msg.cork()` and `process.nextTick(connectionCorkNT, msg)` ✅[^node-http-src]; chunked and corked, so `"\n"` goes into `kChunkedBuffer`, not to the socket |
| 72.256 ms | `res.write("event: connected …")` (same synchronous chain: the stream emits `data` at once) | corked, so it is appended to `kChunkedBuffer` |
| 72.386 ms | a `Promise.then` queued right after | runs **before** the next-tick, because all of this is already inside a microtask (§3.2, case C) |
| 72.484 ms | `connectionCorkNT` → `res.uncork()` | writes one chunk size for both pieces (`37` = 55 bytes), the pieces, `\r\n`, then `socket.uncork()` ✅[^node-http-src] |
| 72.681 ms | **kernel write 2**: one `writev` of 5 pieces, 61 bytes | `37\r\n` + `\n` + `event: connected…\n\n` + `\r\n` |
| 72.782 ms | a `process.nextTick` queued right after the writes | runs after `connectionCorkNT`, which was queued first |

The client process read the bytes as two reads: 279 bytes of headers, then 61 bytes holding the one chunk ✅[^lab-wire]. So:

- **One HTTP chunk** is a server-side effect: Node's `write_()` corks the response for "the rest of the current operation" (until `process.nextTick`) and joins every chunked write made in that window ✅[^node-http-src].
- **How many TCP reads the client sees** is not a property of the HTTP response: TCP delivers a byte stream, and a read returns whatever has arrived. When the client ran in the **same** process as the server, it could only read after the server's JavaScript finished, so headers and the chunk came in **one** read ✅[^lab-wire].
- The headers left alone because `flushHeaders()` sent them before any body write. Without it, `_send` would put the headers in front of the first body bytes ("a shameful hack to get the headers and first body chunk onto the same packet", in the source) ✅[^node-http-src].

### 4.3 Three phases with concrete cases: timers, pending, idle and prepare

**Timers: one libuv timer for all JavaScript timers.** Node keeps its own table of timer lists and arms a single libuv timer for the earliest expiry (`uv_timer_start(timer_handle(), RunTimers, duration_ms, 0)`) ✅[^node-env]. In the timers phase libuv runs every timer whose `timeout` is not after `loop->time` (`if (handle->timeout > loop->time) break;`) ✅[^uv-timer]; for Node that is this one timer, whose callback calls `processTimers(now)` ✅[^node-timers-src]. Three timers, traced with `NODE_DEBUG=timer` ✅[^lab-phases].

| Loop time | Trace line | Meaning |
|---|---|---|
| start | `no 100 list was found in insert, creating a new one`, then the same for 250 | A and B share the 100 ms list; C gets the 250 ms list |
| 112 ms | `process timer lists 112`, `timeout callback 100` → `A (100 ms)` | the libuv timer fired; A is due |
| 112 ms | `100 list wait because diff is 99` | B was inserted 1 ms after A, so it has waited only 99 ms: the list is re-armed for 1 ms later |
| 113 ms | `process timer lists 113`, `timeout callback 100` → `B (100 ms)`, `100 list empty` | B runs; the list is removed |
| 265 ms | `process timer lists 265`, `timeout callback 250` → `C (250 ms)` | the libuv timer, re-armed for the 250 ms list, fires |

Whether a second timer runs in the same timers phase depends on whether it is due at that moment. `listOnTimeout` walks its list and stops at the first timer that is not due: it sets `list.expiry = MathMax(timer._idleStart + msecs, now + 1)` and returns, and `RunTimers` re-arms the libuv timer for at least 1 ms ✅[^node-timers-src] ✅[^node-env]. libuv collected its due timers before calling any of them, so the re-armed timer waits for a later timers phase ✅[^uv-timer]. Measured, with A queuing a `setImmediate` ✅[^lab-phases].

| Timers A and B, both 100 ms | Order printed | Loop iterations between A and B |
|---|---|---|
| created in the same millisecond | A, B, then A's immediate | 0: same phase, same `processTimers` call |
| B created 3 ms after A | A, A's immediate, then B | 2: B waits for a later timers phase; poll sleeps only until B is due |

**Pending callbacks: callbacks libuv itself puts off.** libuv never calls some callbacks from inside the function that caused them; it puts the handle on `loop->pending_queue` (`uv__io_feed`) and calls it later from `uv__run_pending` ✅[^uv-core]. Two cases in the Unix source:

| Case | Where | What the source says |
|---|---|---|
| A write finished | `uv__write_req_finish` in `stream.c` | "Add it to the write_completed_queue where it will have its callback called in the near future", then `uv__io_feed` ✅[^uv-stream] |
| A refused connection reported at once by `connect()` | `uv__tcp_connect` in `tcp.c` | "If we get ECONNREFUSED (Solaris) or EINVAL (OpenBSD) wait until the next tick to report the error. Solaris and OpenBSD wants to report immediately -- other unixes want to wait." The error is stored in `delayed_error` and the handle is fed to the pending queue ✅[^uv-tcp] |

So for a server that answers a request: the `data` callback runs in poll and calls `socket.write(reply)`. A reply that the kernel takes at once, the usual case, creates no libuv request: Node.js calls the write callback itself, after the current JavaScript. A reply with a rest that must wait gets its callback in a later poll phase, when the socket is writable again. Only a write whose rest is written inside `uv_write()` itself gets its callback from the pending queue: the up-to-8 rounds after poll (§3.5) run it in the same iteration, before `setImmediate` callbacks. All three were measured ([libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §3.6, §4.2, §4.3). The reason to defer is the same in both cases: the caller of `uv_write()` or `uv_tcp_connect()` must get its return value before its callback runs, on every operating system. Native stacks that show a callback coming from the pending queue (a shutdown, a failed pipe connect) are in [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md).

**Idle and prepare: hooks around the sleep.** `uv__run_idle` and `uv__run_prepare` call every started idle and prepare handle once per iteration, just before poll ✅[^uv-watcher]. Their effect on the loop matters more than their callbacks: a started idle handle makes the poll timeout 0 (`uv__queue_empty(&loop->idle_handles)` is one of the conditions for waiting) ✅[^uv-core]. Node.js uses exactly that: while `setImmediate` callbacks are pending it starts an idle handle with an empty callback, "needed only to stop the event loop from blocking in poll", and stops it when none are left ✅[^node-env]. Counted with libuv's own loop counter ✅[^lab-phases].

| Pending work | Loop iterations in 50 ms |
|---|---|
| only a 50 ms timer | 2 on macOS; 1 on Linux; 1 on Windows 11 (the loop slept in poll) ✅[^lab-win] |
| a 50 ms timer and a `setImmediate` always pending | 3,406 on macOS; 52,509 and 76,307 on Linux (two runs); 28,603 on Windows 11 |

Node.js also starts one prepare handle and a second check handle at startup (`StartProfilerIdleNotifier`): the first tells V8 "idle" before poll and the second "not idle" after, so that the CPU profiler can mark the time spent waiting ✅[^node-env].

## 5. Reference & invariants

### Node.js versus the browser

| Topic | Node.js 24 | Browser (HTML Standard, Chromium 156) |
|---|---|---|
| Loop shape | libuv phases: timers, pending, poll, check, close ✅[^uv-core] | One task per turn, then a microtask checkpoint, then maybe rendering ✅[^html-loop] |
| After each callback | next-tick queue, then microtasks, repeated ✅[^node-taskq] | microtasks only ✅[^html-loop] |
| `process.nextTick` | Yes; before promises except inside a microtask or ESM top level | Does not exist ✅[^lab-browser] |
| `queueMicrotask`, promises | V8's queue, drained fully ✅[^node-process] | Same, drained fully ✅[^html-loop] |
| `setImmediate` | Check phase ✅[^node-guide] | Does not exist ✅[^lab-browser] |
| `setTimeout(fn, 0)` | Becomes 1 ms, on a millisecond clock ✅[^node-timers-src] | 0 ms; at least 4 ms from nesting level 6 ✅[^html-timers] ✅[^lab-browser] |
| Negative delay | 1 ms plus a warning ✅[^lab-ticks] | 0 ms ✅[^html-timers] |
| `setTimeout(0)` versus a 1 ms timer set first | the 1 ms timer first (same list) ✅[^lab-ticks] | the 0 ms timer first ✅[^lab-browser] |
| Rendering between tasks | None | `requestAnimationFrame`, style, layout, paint at rendering opportunities ✅[^html-loop] |
| Return value of `setTimeout` | a `Timeout` object (`ref`, `unref`, `refresh`) ✅[^node-timers-api] | a number ✅[^lab-browser] |

## 6. Trade-offs, pitfalls & misconceptions

### Edge cases

| Case | Node.js | Browser |
|---|---|---|
| Recursive `process.nextTick` | Starves timers and I/O; use `setImmediate` to yield (`JN-E3`) | n/a |
| Recursive microtasks | Starve the loop in both | Starve rendering too |
| `await` in a loop over resolved values | Never yields to timers or I/O | Never yields to tasks or rendering |
| `process.nextTick` inside `.then` | Runs after all pending microtasks (case C) | n/a |
| `process.nextTick` at an ES module's top level | Runs after the module's promises (case J) | n/a |
| `setTimeout(fn, 0)` at the main module next to `setImmediate` | Order not fixed (case I) | n/a |
| `setTimeout(fn, 0.5)` | 1 ms list (case F) | Ran before a 1 ms timer set first, like 0 (0.5 and 0.9 measured) ✅[^lab-browser] |
| Deep `setTimeout(0)` chains for polling | 1 ms per step | 4 ms per step from level 6 |
| Many writes to one HTTP response in one callback | Joined into one chunk by the cork until `nextTick` (§4.2) | n/a |

### Takeaways
- Say which queue you mean: "after the current callback" (next-tick queue), "at the next microtask checkpoint", or "in the next loop iteration".
- In libraries that must run in both CommonJS and ES modules, or in both Node.js and browsers, prefer `queueMicrotask`; the Node.js docs call it the portable choice ✅[^node-process].
- Do not use `setTimeout(fn, 0)` as a precise delay in either runtime: Node rounds to a 1 ms list on a millisecond clock, browsers clamp nested chains to 4 ms.
- To yield to I/O in Node.js, use `setImmediate`; to yield to rendering in a page, end the task (a message or `scheduler.yield()`), never a microtask.

## References
- [`lib/internal/process/task_queues.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/process/task_queues.js) — Node.js source, tag v24.22.1. Rank 1. Backs: `processTicksAndRejections` (drain next-ticks, then `runMicrotasks()`, loop), `runNextTicks`, `nextTick`, `queueMicrotask`. [^node-taskq]
- [`src/api/callback.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/api/callback.cc) — Node.js source. Rank 1. Backs: `InternalCallbackScope::Close` runs `PerformCheckpoint` when no tick is scheduled, else calls the tick callback. [^node-callback]
- [`lib/internal/timers.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/timers.js) — Node.js source. Rank 1. Backs: `Timeout` coercion (`after *= 1`, set to 1), `insert()` with `MathTrunc` and `getLibuvNow()`, timer lists and `scheduleTimer`, `runNextTicks()` in `processTimers`, `listOnTimeout` and `processImmediate`. [^node-timers-src]
- [`src/env.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc) — Node.js source. Rank 1. Backs: `Environment::GetNowUint64` calls `uv_update_time` then `uv_now`; one timer handle with `RunTimers`; a check handle with `CheckImmediate`; the idle handle started in `ToggleImmediateRef` so poll does not block; `ScheduleTimer`; the prepare and check handles of `StartProfilerIdleNotifier`. [^node-env]
- [`lib/_http_outgoing.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/_http_outgoing.js) — Node.js source. Rank 1. Backs: `write_()` corks and queues `connectionCorkNT` on `process.nextTick`; chunked writes go to `kChunkedBuffer` while corked; `uncork()` writes one size line for the buffer; `_send` puts unsent headers in front of the first data; `flushHeaders()` calls `_send('')`. [^node-http-src]
- [`deps/uv/src/unix/core.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/core.c) — libuv 1.52.1 as bundled in Node.js. Rank 1. Backs: `uv_run` phase order, timers once before the loop and after close callbacks, up to 8 extra pending rounds; `uv__run_pending`, `uv__io_feed`, `uv__backend_timeout`; the three `uv__update_time` calls in `uv_run` and the one in `uv__io_poll_check` with its comment. [^uv-core]
- [`deps/uv/src/timer.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/timer.c) — libuv 1.52.1. Rank 1. Backs: `uv__next_timeout` returns -1 (block indefinitely) with no timer, 0 when the nearest timer is due, else the difference. [^uv-timer]
- [`deps/uv/src/unix/stream.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/stream.c) — libuv 1.52.1. Rank 1. Backs: `uv__write_req_finish` queues the finished write and calls `uv__io_feed`. [^uv-stream]
- [`deps/uv/src/unix/tcp.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/tcp.c) — libuv 1.52.1. Rank 1. Backs: `uv__tcp_connect` stores `ECONNREFUSED` in `delayed_error` and feeds the pending queue; the quoted comment. [^uv-tcp]
- [`deps/uv/src/unix/loop-watcher.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/loop-watcher.c) — libuv 1.52.1. Rank 1. Backs: `uv__run_idle`, `uv__run_prepare` and `uv__run_check` call each started handle once. [^uv-watcher]
- [`deps/uv/src/unix/kqueue.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/kqueue.c) — libuv 1.52.1. Rank 1. Backs: in `uv__io_poll`, `base = loop->time`, the first call with `timeout = 0` under `UV_METRICS_IDLE_TIME`, and `diff = loop->time - base; if (diff >= timeout) return; timeout -= diff`. [^uv-kqueue]
- [`src/node.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node.cc) — Node.js source. Rank 1. Backs: `uv_loop_configure(uv_default_loop(), UV_METRICS_IDLE_TIME)`. [^node-cc]
- [`deps/uv/src/unix/internal.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/internal.h) — libuv 1.52.1. Rank 1. Backs: `uv__update_time` stores `uv__hrtime(UV_CLOCK_FAST) / 1000000`. [^uv-internal]
- [libuv: Event loop, `uv_now`](https://docs.libuv.org/en/v1.x/loop.html) — libuv docs, v1.x. Rank 1. Backs: "The timestamp is cached at the start of the event loop tick". [^uv-docs]
- [The Node.js Event Loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick) — Node.js project, living. Rank 1. Backs: phases; timers after poll since libuv 1.45.0 (Node.js 20) and once before the loop; `process.nextTick` "not technically part of the event loop", "operation" definition; `setImmediate` "following iteration or 'tick'"; "the names should be swapped"; main-module order non-deterministic, I/O-cycle order immediate first. [^node-guide]
- [Process: When to use `queueMicrotask()` vs. `process.nextTick()`](https://nodejs.org/docs/latest-v24.x/api/process.html#when-to-use-queuemicrotask-vs-processnexttick) — Node.js docs, v24. Rank 1. Backs: drained in that order after each next-tick drain; CommonJS versus ES module order; `queueMicrotask` as the portable choice. [^node-process]
- [Timers: `setTimeout`](https://nodejs.org/api/timers.html#settimeoutcallback-delay-args) — Node.js docs, current. Rank 1. Backs: delay below 1, above 2,147,483,647 or NaN set to 1; non-integers truncated; `Timeout` object. [^node-timers-api]
- [HTML Standard: Event loops](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model) — WHATWG, living. Rank 1. Backs: task, microtask checkpoint, "clean up after running script", rendering opportunity and update the rendering; microtask queue drained fully. [^html-loop]
- [HTML Standard: Timers](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timers) — WHATWG, living. Rank 1. Backs: negative timeout set to 0; nesting level above 5 and timeout below 4 set to 4. [^html-timers]
- Lab [`research/js-runtime/ticks-lab/`](../../research/js-runtime/ticks-lab/README.md), Node.js part: `order.cjs`, `order.mjs`, `output.txt`; Node.js 24.22.1, macOS arm64, 2026-12-19. Rank 1 (primary measurement). Backs: §4.1 cases A–J, §3.3, §5 Node.js column; `tick-spawns.cjs` for the seven-line order in §3.2; `stale-time.cjs` for the two rows on a slow timer in §3.1. [^lab-ticks]
- Lab [`research/js-runtime/ticks-lab/`](../../research/js-runtime/ticks-lab/README.md), operations part: `operations.cjs`, `operations-output.txt`, `main-script.cjs`; Node.js 24.22.1, macOS arm64, 2026-12-20. Rank 1 (primary measurement). Backs: §3.5 (order across two I/O callbacks; poll, check, close, timers order; poll sleeping versus spinning). [^lab-ops]
- Lab [`research/js-runtime/ticks-lab/`](../../research/js-runtime/ticks-lab/README.md), phases part: `timers-one-handle.cjs` (with `NODE_DEBUG=timer`), `loop-count.cjs`, `timers-same-phase.cjs` and their output files; Node.js 24.22.1, macOS arm64, 2026-12-20. Rank 1 (primary measurement). Backs: §4.3 timer trace and loop iteration counts. [^lab-phases]
- Lab [`research/js-runtime/ticks-lab/`](../../research/js-runtime/ticks-lab/README.md), Windows part: the same scripts run once on Windows 11 (10.0.26300, x64, Node.js 24.22.1, libuv 1.52.1), outputs in [`windows/`](../../research/js-runtime/ticks-lab/windows/README.md), 2026-12-20. Rank 1 (primary measurement). Backs: the Windows table in §4.1 and the Windows loop counts in §4.3. [^lab-win]
- Lab [`research/js-runtime/ticks-lab/`](../../research/js-runtime/ticks-lab/README.md), browser part: `browser.js`, `browser-output.txt`; Chromium 156.0.8078.129, visible tab, 2026-12-19. Rank 1 (primary measurement). Backs: §3.4 table, §5 browser column. [^lab-browser]
- Lab [`research/nestjs/sse-wire-lab/`](../../research/nestjs/sse-wire-lab/README.md): `trace.cjs`, `client.cjs`, `trace-output.txt`; Node.js 24.22.1, NestJS 11.2.4, Fastify 5.12.5, 2026-12-19. Rank 1 (primary measurement). Backs: §4.2. [^lab-wire]

## Related
- [node-callback-scheduling-cases.md](node-callback-scheduling-cases.md) — a catalog of concrete cases run against these rules: call counts, callbacks that queue or cancel their own kind, where `await` resumes, errors, rejections, process lifetime.
- [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md) — the C and C++ call chain behind each phase's callbacks, with native stacks.
- [node-runtime-layers-v8-libuv-and-node.md](node-runtime-layers-v8-libuv-and-node.md) — which layer owns the microtask queue, timers, memory and threads.
- [javascript/async/event-loop-and-async-await.md](../javascript/async/event-loop-and-async-await.md) — microtasks and `async`/`await` without Node's next-tick queue.
- [javascript/best-practices/nodejs-event-loop-and-threads.md](../javascript/best-practices/nodejs-event-loop-and-threads.md) — `JN-E3`: yield with `setImmediate`, not `nextTick` or microtasks.
- [event-loop-blocking/measuring-event-loop-blocking-deep-dive.md](event-loop-blocking/measuring-event-loop-blocking-deep-dive.md) — the browser's rendering steps and how blocked loops are measured.
- [web-apis/sse-on-the-wire.md](../web-apis/server-sent-events/sse-on-the-wire.md) and [nestjs/request-pipeline/sse-handler-lifecycle.md](../nestjs/request-pipeline/sse-handler-lifecycle.md) — the SSE response whose writes §4.2 traces.
