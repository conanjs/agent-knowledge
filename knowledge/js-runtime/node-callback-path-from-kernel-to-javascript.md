---
schema: knowledge-doc/v1
type: concept
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (libuv 1.52.1, V8 13.6) on macOS arm64", "libuv design document (v1.x, read 2026-12-20)"]
last-verified: 2026-12-21
last-updated: 2026-12-21
tags: [nodejs, libuv, event-loop, callback, handle, request, kqueue, epoll, poll, pending-queue, thread-pool, uv-async, native-stack, process-report, settimeout, setimmediate, sockets, fs]
---

# From the kernel to your callback: the call path inside one Node.js thread

## Summary
**TL;DR:** A JavaScript callback in Node.js is the innermost call of a chain on **one thread**: `uv_run` (libuv's loop, C) → a libuv phase function → a **C callback** that Node.js registered with libuv → Node's C++ wrapper → V8 → Node's own JavaScript → your function. libuv never sees JavaScript: it stores a C function pointer per *handle* (a long-lived thing such as a socket or timer) or *request* (one operation such as a write), and calls it. In the poll phase libuv makes one system call (`kevent` on macOS, `epoll_pwait` on Linux) that sleeps and returns the list of file descriptors that are ready; nothing is attached to the kernel. Work that has no such readiness call (files, `dns.lookup`, heavy `crypto`) runs on libuv's thread pool, whose threads only hand the result back; the callback still runs on the loop thread.
**Use this when:** reading a native stack or a diagnostic report, explaining what "the loop calls a callback" means, or deciding whether an API can block the main thread.
**Not this doc:** which layer owns what → [node-runtime-layers-v8-libuv-and-node.md](node-runtime-layers-v8-libuv-and-node.md); the order of callbacks → [event-loop-ticks-nexttick-and-timers-deep-dive.md](event-loop-ticks-nexttick-and-timers-deep-dive.md).

## Problem
Diagrams of the event loop show boxes ("timers", "poll", "check") and say "callbacks run here". They do not say whose callbacks, written in which language, called by whom, on which thread. Without that, "libuv calls the socket's callback", "the write callback is deferred" and "the thread pool does the work" cannot be told apart.

## Mental model
A callback is "a function you give to someone else to call later". Node.js has that relationship **three times, stacked**:

```
your JavaScript   gives a function to   Node's JavaScript   (socket.on('data', fn), setTimeout(fn))
Node's JavaScript gives a function to   Node's C++          (handle.onread = onStreamRead, setupTimers(…))
Node's C++        gives a C function to libuv               (uv_read_start(stream, alloc_cb, read_cb))
```

When something happens, the calls go back down the same ladder: libuv calls the C function, which calls Node's JavaScript, which calls yours. One waiter (the thread) walks the floor: checking the stations is libuv, serving a table is your JavaScript. While he serves, nobody checks the stations.

**Stored links and nested calls are two pictures of the same mechanism, at two different moments.** They do not contradict each other.

| | Stored links | Nested calls |
|---|---|---|
| When | all the time the callback waits, also while the loop sleeps | only while the callback runs |
| What it is | data in memory: each level holds a pointer to the next level | the thread's call stack: each function has called the next one and waits for it to return |
| Where | a libuv handle (C struct), a C++ object, then JavaScript objects in the V8 heap | one stack, on the main thread |
| Is your function wrapped? | No. One C++ function serves every socket; your function is only a value in a list | Yes, in the sense that its call sits inside all the calls below it |
| How to see it | a heap snapshot: the chain of references from a garbage-collector root to your function | a native stack plus a JavaScript stack |

When the kernel reports the socket, libuv and Node.js follow the stored links one by one, and each step is a function call, so the chain of pointers is replayed as a chain of nested calls. When your function returns, the calls return in reverse order, the stack is back at `uv_run`, and only the stored links remain for the next event. Both pictures are printed in the Worked example.

- **Handle**: a C struct for a long-lived object that can produce callbacks while active: a TCP socket, a timer, a check or idle handle ✅[^uv-design].
- **Request**: a C struct for one short operation, with its own callback: one write, one connect, one file read ✅[^uv-design].

Five words that are easy to mix up ✅[^uv-unix-h] ✅[^uv-win-h] ✅[^lab]:

| Word | What it is | Where it lives | Example |
|---|---|---|---|
| **Socket** | One end of a network connection: the kernel's buffers and connection state | kernel | a TCP connection `127.0.0.1:58104 → :58105` |
| **File descriptor** (fd) | On Unix, Linux and macOS: a small integer by which a process names one of its open kernel objects (file, socket, pipe, kqueue) | the number is in the process; the table it indexes is in the kernel | `12` for the listening socket, `15` for an accepted one |
| **`HANDLE`, `SOCKET`** | The Windows counterpart of a file descriptor: an opaque value that names a kernel object | same split | libuv's Windows TCP handle stores a `SOCKET` |
| **libuv handle** | A C struct in the process's own memory that libuv uses to track something long-lived and to remember its C callbacks. It *contains* an fd when it stands for a kernel object (`io_watcher.fd`), and none otherwise | process memory | `uv_tcp_t` (has an fd), `uv_timer_t`, `uv_idle_t`, `uv_check_t` (no fd) |
| **Node.js handle object** | A JavaScript object backed by a C++ object that owns one libuv handle | V8 heap + C++ | `socket._handle`, an instance of `TCP`; `socket._handle.fd` was `15` |

So "handle" in libuv and Node.js is not the Windows `HANDLE`: it is the library's own bookkeeping record, on every operating system. A `setTimeout` added no libuv handle and no fd in the lab: JavaScript timers are objects in Node's lists behind one shared `uv_timer_t` ✅[^lab].

## How it works
1. **Everything below runs on the loop's thread.** Node.js calls `uv_run` from the main thread (`SpinEventLoopInternal`) ✅[^node-embed]; every stack printed from inside a JavaScript callback had `uv_run` → `node::SpinEventLoopInternal` → `node::Start` below it, on thread 0 ✅[^lab]. libuv's design states it: "network I/O is always performed in a single thread, each loop's thread" ✅[^uv-design]. A sample of every thread of an idle server shows the same from outside: the main thread sits in `uv_run` → `uv__io_poll` → `kevent`, and the other ten threads wait for work ([node-runtime-layers-v8-libuv-and-node.md](node-runtime-layers-v8-libuv-and-node.md), point 6).
2. **Your function is not wrapped one-to-one in C++; each level stores a pointer to the level above.** libuv stores a C function pointer per handle or request. Node.js passes a C++ function with a C-compatible signature: a lambda without captures in `ReadStart`, or a static member such as `static void RunTimers(uv_timer_t* handle)` ✅[^node-stream-wrap] ✅[^node-env-h]. That one function serves every socket; it finds the right objects by following pointers:

   | From | Stored link | To |
   |---|---|---|
   | libuv handle `uv_tcp_t` | `handle->data` (set in `HandleWrap`) ✅[^node-handle-wrap] | the C++ object `TCPWrap` |
   | C++ object | a `v8::Global<v8::Object>` (`persistent_handle_`) ✅[^node-base-object] | the JavaScript object `TCP` (`socket._handle`) |
   | JavaScript `TCP` object | property `onread = onStreamRead`, and `[owner_symbol] = socket` ✅[^node-net] | Node's JavaScript function and the `Socket` |
   | `Socket` (an event emitter) | its listener list | your function: `socket.listeners('data')[0] === onData` was `true` ✅[^lab] |

   A heap snapshot shows the same chain from V8's side. The shortest path from the garbage collector's roots to a waiting `'data'` listener was `(GC roots)` → `(Global handles)` → `TCP` → `owner_symbol` → `Socket` → `_events` → `data` → the listener ✅[^lab]. "Global handles" are the references that C++ holds: a persistent handle is what C++ uses "to keep a reference to an object for more than one function call" ✅[^v8-embed]. So the JavaScript side hangs from one C++ reference per socket, and that reference lives as long as the libuv handle does.

   | Waiting callback | Path from a root (measured) | What it shows |
   |---|---|---|
   | socket `'data'` listener | `(Global handles)` → `TCP` → `owner_symbol` → `Socket` → `_events.data` | kept alive by the C++ wrapper of the socket |
   | server `'connection'` listener | `(Global handles)` → `TCP` → `owner_symbol` → `Server` → `_events.connection` | the same, through the listening socket |
   | `setTimeout` callback, 10 minutes away | Node's timer table `timerListMap[600000]` → `TimersList` → `Timeout` → `_onTimeout` | kept by a JavaScript table of Node.js; no C++ object per timer |
   | async function paused at `await` of a promise that a timer will resolve | … → `Timeout` → `_onTimeout` (the promise's resolve function) → `Promise` → `PromiseReaction` → `Generator` → the function | a paused async function is an object hanging from the promise it waits for |
   | async function paused at `await` of a promise nobody can settle | not in the heap any more | nothing points to it, so it was collected; this is also why such a process exits |

   "A C callback" in this doc therefore means "a function libuv calls through a C function pointer"; in Node.js it is written in C++.
3. **Asking the kernel is one system call that returns a list.** libuv tells the kernel which file descriptors it cares about (`EV_ADD` with kqueue, `EPOLL_CTL_ADD` with epoll), at the start of the next poll, not when the handle starts. On Linux, libuv 1.52.1 sends these registrations through an `io_uring` in one `io_uring_enter` call when the kernel allows it, and with plain `epoll_ctl` calls otherwise, as inside a Docker container with the default system-call filter (measured: [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §3.3). In the poll phase `uv__io_poll` calls `kevent(…, timeout)` or `epoll_pwait(…, timeout)`: the thread sleeps inside the kernel until a watched descriptor is ready or the timeout passes. The call returns an array of (descriptor, flags). For each entry libuv looks up its own table, `w = loop->watchers[fd]`, and calls `uv__io_cb(loop, w, events)` ✅[^uv-kqueue] ✅[^uv-linux]. The sockets are non-blocking and "polled using the best mechanism available on the given platform: epoll on Linux, kqueue on OSX and other BSDs, event ports on SunOS and IOCP on Windows" ✅[^uv-design].

   **Windows asks a different question.** Unix reports *readiness* ("this socket can be read now"), and libuv then reads. Windows I/O completion ports (IOCP) report *completion* ("the operation you started has finished"). libuv attaches each socket to the loop's port (`CreateIoCompletionPort`), starts operations in advance (for a TCP read, a `WSARecv` of zero bytes with an `OVERLAPPED` structure, which completes when data is there), and in the poll step sleeps in `GetQueuedCompletionStatusEx(loop->iocp, …, timeout)`. That call returns the finished operations; libuv maps each back to its request (`container_of(overlapped, uv_req_t, …)`), queues it (`uv__insert_pending_req`) and runs the callbacks in `uv__process_reqs`. The loop has the same order of steps: process requests, idle, prepare, poll, process requests again, check, endgames (closing), timers ✅[^uv-win-core] ✅[^uv-win-tcp]. From source only; not run on Windows. Detail of each step: [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §3.5.
4. **A socket read, level by level.**

   | Level | Code | What it does |
   |---|---|---|
   | libuv, poll phase | `uv__io_poll` → `uv__stream_io` → `uv__read` | reads the bytes with `read()`, then calls `stream->read_cb(stream, nread, &buf)` ✅[^uv-stream] |
   | Node.js C++ | the C function given to `uv_read_start` in `LibuvStreamWrap::ReadStart`, which calls `OnUvRead` → `EmitToJSStreamListener::OnStreamRead` → `StreamBase::CallJSOnreadMethod` → `MakeCallback` ✅[^node-stream-wrap] ✅[^node-stream-base] | wraps the bytes and enters V8 inside an `InternalCallbackScope` ✅[^node-callback] |
   | Node.js JavaScript | `onStreamRead` in `lib/internal/stream_base_commons.js` | pushes the chunk into the stream, which emits `'data'` ✅[^node-commons] |
   | Your JavaScript | the `'data'` listener | runs; when the chain returns to C++, next-ticks and microtasks are drained |

   The printed stack inside a `'data'` listener matched this table: `CallJSOnreadMethod` ← `OnStreamRead` ← `OnUvRead` ← `ReadStart` ← `uv__stream_io` ← `uv__io_poll` ← `uv_run` ✅[^lab].
5. **A timer and an immediate are the same pattern with another phase function.** Node.js has one libuv timer handle whose C callback is `Environment::RunTimers`, and one check handle whose C callback is `Environment::CheckImmediate` ✅[^node-env]. In the timers phase `uv__run_timers` calls `RunTimers`, which calls the JavaScript function `processTimers`, which calls each due `setTimeout` callback; in the check phase `uv__run_check` calls `CheckImmediate`, which calls `processImmediate` ✅[^lab]. "The timer's callback" (C) and "your timer callback" (JavaScript) are two ends of one call chain in the same phase.
6. **A write has two paths.** `socket.write()` reaches `StreamBase::Write`, which first tries a direct write (`DoTryWrite`, libuv's `uv_try_write`) ✅[^node-stream-base] ✅[^node-stream-wrap]. If the kernel took all the bytes, no request and no libuv callback exist: Node's JavaScript calls its internal callback at once ("The write (or its failure) completed synchronously") ✅[^node-commons]. Otherwise the rest goes to `uv_write2(req, stream, bufs, n, send_handle, AfterUvWrite)`: `AfterUvWrite` is the C callback (type `uv_write_cb`) that libuv calls when the write finishes, and it leads to the JavaScript `oncomplete` function ✅[^node-stream-wrap] ✅[^uv-h]. Measured with a 64 MiB write to a client that does not read: the kernel took 506,916 bytes at once on macOS (2,621,440 on Linux), and the callback's stack was `AfterUvWrite` ← `uv__write_callbacks` ← `uv__stream_io` ← `uv__io_poll` ← `uv_run`, the poll phase ([libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §4.2). These byte counts are Unix results: on Windows 11 the first try took all 67,108,864 bytes of the same write, so no request was made ✅[^lab-win].
7. **The pending queue holds C callbacks that libuv will not call inside the function that caused them.** When a request finishes or fails *during* the call that started it, libuv records the result and puts the handle on the pending queue (`uv__io_feed`); `uv__run_pending` later calls the same `uv__stream_io` with a made-up "writable" event, and that function calls the request's C callback ✅[^uv-core] ✅[^uv-stream]. Cases in the Unix source: a write that finished inside `uv_write`, a shutdown requested with nothing left to write, a pipe connect that failed, and a TCP connect that the system refused at once ✅[^uv-stream] ✅[^uv-pipe] ✅[^uv-tcp]. The design document describes the phase the same way: "All I/O callbacks are called right after polling for I/O, for the most part. There are cases, however, in which calling such a callback is deferred for the next loop iteration" ✅[^uv-design]. Seen from JavaScript ✅[^lab]. The first case, a write that finished inside `uv_write`, was reproduced in two ways: `child.send(message, handle, cb)` (Node.js skips `uv_try_write` when a handle is sent), and a TCP write whose rest fitted between two system calls (3 of 1,080 writes on macOS, 12 of 1,080 on Linux). Both gave `AfterUvWrite` ← `uv__write_callbacks` ← `uv__stream_io` ← `uv_run` ([libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §4.3).

   | Callback | Stack under Node's C++ callback | Phase |
   |---|---|---|
   | `child.send(message, handle, cb)` | `AfterUvWrite` ← `uv__write_callbacks` ← `uv__stream_io` ← `uv_run` | pending |
   | `socket.end(cb)` (shutdown) | `AfterUvShutdown` ← `uv__stream_io` ← `uv_run` | pending |
   | `'error'` of a Unix socket connect to a missing path (`ENOENT`) | `AfterConnect` ← `uv__stream_io` ← `uv_run` | pending |
   | `'error'` of a TCP connect to a closed port (`ECONNREFUSED`, macOS) | `AfterConnect` ← `uv__stream_io` ← `uv__io_poll` ← `uv_run` | poll |

8. **Idle, prepare and check handles are hooks around the sleep, created by Node.js at startup.** A new process had 1 timer, 2 check, 1 idle, 1 prepare and 3 async handles before any user code asked for one ✅[^lab]. Their roles ✅[^node-env] ✅[^uv-design].

   | Handle | libuv calls it | Node.js uses it for |
   |---|---|---|
   | check (immediates) | "right after the loop has blocked for I/O" | `CheckImmediate` → the `setImmediate` queue |
   | idle | "on every loop iteration, if they are active" | an empty callback, started only while immediates are pending: an active idle handle makes the poll timeout 0. In the lab it changed from inactive to active once a `setImmediate` was queued |
   | prepare + a second check | "right before the loop will block for I/O" / right after | tell V8's CPU profiler that the time spent waiting in poll is idle time |

   Why each exists, with a case:
   - **Idle.** `setImmediate` callbacks run in the check step, which comes after poll, and poll may sleep. libuv cannot see Node's queue of immediates (it is a JavaScript list), so by its own rules it would sleep until the next timer or I/O event, and an "immediate" could wait that long. libuv does have a rule that an active idle handle forbids sleeping. Node.js uses the handle as a switch: when the number of pending immediates goes from 0 to 1 it starts the idle handle (`toggleImmediateRef(true)`), and when none are left it stops it ✅[^node-timers-js] ✅[^node-env]. The callback is empty because the handle is wanted only for that rule.
   - **Prepare and the second check.** A CPU profiler interrupts the thread about once a millisecond and notes which function is running. A thread asleep in `kevent()` is inside native code, so those samples would look like Node.js itself being busy. Node.js calls `isolate->SetIdle(true)` in the prepare callback (just before the sleep) and `SetIdle(false)` in the check callback (just after), and V8 labels the samples in between `(idle)` ✅[^node-env]. Measured with `node --cpu-prof` on a script that waits 500 ms and then computes for 300 ms: `(idle)` 502 ms, the script's function 292 ms, `(program)` 8 ms ✅[^lab].

9. **The thread pool is for work that cannot be polled.** For files "there are no platform-specific file I/O primitives libuv could rely on", so libuv runs "blocking file I/O operations in a thread pool" ✅[^uv-design]. The path of one `fs.readFile`:

   | Step | Thread | What happens |
   |---|---|---|
   | 1 | main | Node's C++ calls `uv_fs_read(loop, req, …, cb)`; libuv puts the request on the pool's queue (`uv__work_submit`) and returns at once ✅[^uv-fs] |
   | 2 | pool | a waiting worker wakes (`uv_cond_wait`), takes the request and runs `w->work(w)`: the blocking `read()` system call. This thread sleeps in the kernel until the disk answers; the main thread keeps running the loop ✅[^uv-threadpool] |
   | 3 | pool | the worker puts the finished request on the loop's "done" list and calls `uv_async_send`, which writes to a descriptor the loop watches ✅[^uv-threadpool] ✅[^uv-async] |
   | 4 | main | the poll phase sees that descriptor: `uv__io_poll` → `uv__async_io` → `uv__work_done` → the request's C callback → Node's C++ (`FSReqCallback::Resolve`) → your callback ✅[^lab] |

   Six `crypto.pbkdf2` jobs on the default 4 threads finished as four (510–530 ms) and then two (953–963 ms), while a 10 ms interval on the main thread ran 84 times; the same job with `pbkdf2Sync` blocked the main thread for 425 ms ✅[^lab].

## Worked example
**The two pictures for one socket** (Node.js 24.22.1, macOS) ✅[^lab].

Stored links, while the connection is open and nothing happens (from a heap snapshot):

```
(GC roots)
 └ (Global handles)              references held by C++
    └ TCP                        JavaScript object, socket._handle
       └ [owner_symbol] Socket
          └ _events
             └ data: myDataListener
```

Nested calls, at the moment the listener runs (native stack, then JavaScript stack, outermost first):

```
OS   start
 C++  node::Start
  C++  node::NodeMainInstance::Run
   C++  node::SpinEventLoopInternal
    C    uv_run                                        the loop
     C    uv__io_poll                                  poll phase
      C    uv__stream_io
       C++  node::LibuvStreamWrap::ReadStart           the C callback given to libuv
        C++  node::LibuvStreamWrap::OnUvRead
         C++  node::EmitToJSStreamListener::OnStreamRead
          C++  node::StreamBase::CallJSOnreadMethod
           C++  node::AsyncWrap::MakeCallback
            C++  node::InternalMakeCallback             the operation starts
             ---- V8 enters JavaScript ----
              JS   TCP.onStreamRead                     Node's JavaScript; `this` is the TCP object
               JS   Readable.push
                JS   readableAddChunkPushByteMode
                 JS   addChunk
                  JS   Socket.emit                      looks up _events.data
                   JS   Socket.myDataListener           your function
```

Nineteen frames, one thread. `uv_run` is the fifth from the outside, so the loop cannot take its next step until everything above it has returned: this is what "JavaScript that runs long blocks the loop" means.

**From `listen()` to the first chunk**, for `net.createServer((socket) => socket.on('data', onData)).listen(port)` (Node.js 24.22.1, macOS) ✅[^lab]:

| # | Where | What happens |
|---|---|---|
| 1 | your JS → Node JS | `listen()` creates `new TCP(TCPConstants.SERVER)`; before that `server._handle` was `null` ✅[^node-net] |
| 2 | Node C++ → libuv | `TCPWrap` calls `uv_tcp_init`: a `uv_tcp_t` handle now exists; `handle->data` points to the wrapper ✅[^node-tcp-wrap] ✅[^node-handle-wrap] |
| 3 | libuv → kernel | bind creates the socket (`socket()`), which gives the fd: `12` in the lab ✅[^uv-tcp] |
| 4 | Node C++ → libuv → kernel | `uv_listen(handle, backlog, OnConnection)`: libuv calls `listen(fd)`, stores `OnConnection` as `connection_cb`, and calls `uv__io_start(…, POLLIN)`, which only records the interest: `loop->watchers[fd] = w` ✅[^node-tcp-wrap] ✅[^uv-tcp] ✅[^uv-core] |
| 5 | libuv → kernel, poll phase | `uv__io_poll` registers the fd with the kernel (`EV_ADD`) and sleeps in `kevent()` ✅[^uv-kqueue] |
| 6 | kernel | a client connects; the kernel finishes the TCP handshake by itself and marks fd 12 readable |
| 7 | kernel → libuv | `kevent()` returns `[(12, readable)]`; `loop->watchers[12]` → `uv__server_io` → `accept()` gives a new fd (`15`) → `connection_cb` ✅[^uv-stream] |
| 8 | Node C++ → Node JS → your JS | `OnConnection` creates a new `TCPWrap` and `TCP` object, `uv_accept`s into it, and calls the JavaScript `onconnection`, which builds the `Socket` and emits `'connection'`: your function runs and registers `onData` ✅[^node-connection-wrap] ✅[^node-net] |
| 9 | Node JS → Node C++ → libuv | the stream starts flowing: `socket._handle.readStart()` → `uv_read_start(stream, alloc_cb, read_cb)` stores the two C callbacks in the handle and records interest in fd 15 ✅[^node-net] ✅[^uv-stream] |
| 10 | libuv → kernel, next poll | fd 15 is registered; the thread sleeps in `kevent()` again |
| 11 | kernel → libuv → … → your JS | bytes arrive; `kevent()` returns `[(15, readable)]`; `uv__stream_io` → `read(15)` → `read_cb` → `OnUvRead` → `onStreamRead` → `'data'` → `onData(chunk)` (point 4) |

At step 11 `lsof` showed the kernel's side of the same process: fd `12` `TCP … (LISTEN)`, fd `15` `TCP … (ESTABLISHED)`, and `KQUEUE` descriptors ✅[^lab].

**Then one request that the server answers by closing** ✅[^lab]:

```
main thread
uv_run
 ├─ poll: kevent() returns "this socket is readable"
 │    uv__stream_io → read() → read_cb (Node C++) → onStreamRead (Node JS) → your 'data' listener
 │        your listener calls sock.end(cb)
 │          → uv_shutdown(): nothing left to write, so libuv only feeds the pending queue and returns
 │        your listener returns → next-ticks, microtasks
 ├─ pending (the extra rounds after poll): uv__stream_io → shutdown() → AfterUvShutdown (Node C++)
 │        → Node JS → your cb                      stack: AfterUvShutdown ← uv__stream_io ← uv_run
 ├─ check: CheckImmediate → processImmediate → any setImmediate callbacks
 └─ timers: RunTimers → processTimers → any due setTimeout callbacks
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A small `socket.write(data, cb)` | No libuv callback is involved; the stream calls `cb` after the current code, not inside `write()` | `uv_try_write` took all the bytes (point 6); the JavaScript stream layer keeps the "never inside the call" rule itself |
| A refused TCP connection | macOS and Linux: reported in poll (on Linux `connect()` returned `EINPROGRESS`, measured). Solaris: `connect()` fails at once and libuv defers it through the pending queue ("wait until the next tick to report the error") | libuv hides the difference: JavaScript gets an asynchronous `'error'` either way ✅[^uv-tcp] ✅[^lab] |
| More than 4 slow `fs` or `crypto` calls at once | The 5th waits for a free pool thread | default pool size 4 (point 9) |
| `dns.lookup` versus `dns.resolve` | `lookup` uses the pool (`getaddrinfo` is a blocking call); the design lists "DNS functions (getaddrinfo and getnameinfo)" among pool work ✅[^uv-design] | no readiness call exists for it |
| Windows | Completion instead of readiness (point 3); `socket._handle.fd` is -1 there for a socket that Node.js created: the getter returns a stored field, not the `SOCKET` ([libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §3.5) | the `fd` value is measured on Windows 11 (-1 for the server, the accepted and the client socket) ✅[^lab-win]; the poll step is from source |
| A stack with no `uv__io_poll` frame between Node's C++ callback and `uv_run` | It came from the pending queue. On macOS `uv__stream_io` shows directly under `uv_run`; on Linux the shutdown callback shows no `uv__stream_io` frame at all, so read the missing `uv__io_poll`, not the present `uv__stream_io` | `uv__run_pending` is a static function placed inside `uv_run` by the compiler; it and `uv__io_poll` are the only callers of `uv__io_cb` ✅[^uv-core] ✅[^uv-kqueue]. Linux stacks: [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §4.4 |

## Takeaways
- While a callback waits it is only data: a chain of pointers from a C++ reference to your function. While it runs, that chain is replayed as nested calls on one stack.
- "libuv calls a callback" always means a C function that Node.js registered; your function is at the end of that chain, on the same thread.
- Polling is one sleeping system call that returns a list of ready descriptors; libuv maps each to its handle.
- The pending queue exists so that a C callback never runs inside the libuv function that requested the operation.
- Pool threads do blocking work and wake the loop; they never run JavaScript.
- `process.report.getReport().nativeStack` shows this chain for any callback, without a debugger.

## Verification status
- Verified: 80 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-21
- Source read at Node.js v24.22.1 (libuv 1.52.1); stacks, handles and thread pool timing measured on Node.js 24.22.1, macOS arm64, 2026-12-20. Linux (epoll) is measured with strace and gdb in [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) (Node.js 24.22.1, kernel 7.2 arm64, 2026-12-20). Windows (IOCP): the poll step is from source only; the `fd` value and the write results were measured on Windows 11 x64 with the same Node.js, 2026-12-20.

## References
- [libuv: Design overview](https://docs.libuv.org/en/v1.x/design.html) — libuv docs, v1.x. Rank 1. Backs: handles and requests; single-threaded polling with epoll, kqueue, event ports, IOCP; the loop's steps (pending, idle, prepare, check); file I/O and DNS on the thread pool. [^uv-design]
- [`deps/uv/src/unix/kqueue.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/kqueue.c) — libuv 1.52.1. Rank 1. Backs: `uv__io_poll` registers with `EV_ADD`, calls `kevent` with the timeout, then `w = loop->watchers[fd]` and `uv__io_cb`. [^uv-kqueue]
- [`deps/uv/src/unix/linux.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/linux.c) — libuv 1.52.1. Rank 1. Backs: `epoll_ctl(EPOLL_CTL_ADD)`, `epoll_pwait`, `loop->watchers[fd]`, `uv__io_cb`. [^uv-linux]
- [`deps/uv/src/unix/core.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/core.c) — libuv 1.52.1. Rank 1. Backs: `uv_run`, `uv__run_pending` calling `uv__io_cb(loop, w, POLLOUT)`, `uv__io_feed`, `uv__io_cb` dispatch to `uv__stream_io` and `uv__async_io`. [^uv-core]
- [`deps/uv/src/unix/stream.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/stream.c) — libuv 1.52.1. Rank 1. Backs: `uv__stream_io` (read, write, write callbacks, drain), `stream->read_cb`, `uv__write_req_finish` and `uv_shutdown` feeding the pending queue, `req->cb(req, req->error)`. [^uv-stream]
- [`deps/uv/src/unix/pipe.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/pipe.c) — libuv 1.52.1. Rank 1. Backs: "Force callback to run on next tick in case of error" with `uv__io_feed` in `uv_pipe_connect`. [^uv-pipe]
- [`deps/uv/src/unix/tcp.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/tcp.c) — libuv 1.52.1. Rank 1. Backs: `ECONNREFUSED` stored in `delayed_error` and fed to the pending queue; the quoted comment. [^uv-tcp]
- [`deps/uv/src/threadpool.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/threadpool.c) — libuv 1.52.1. Rank 1. Backs: the `worker` loop (`uv_cond_wait`, `w->work(w)`, insert into `loop->wq`, `uv_async_send`), `uv__work_done`, 4 default threads. [^uv-threadpool]
- [`deps/uv/src/unix/async.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/async.c) — libuv 1.52.1. Rank 1. Backs: `uv_async_send` writes to the loop's wake-up descriptor. [^uv-async]
- [`deps/uv/src/unix/fs.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/fs.c) — libuv 1.52.1. Rank 1. Backs: file requests with a callback go through `uv__work_submit`. [^uv-fs]
- [`deps/uv/include/uv.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/include/uv.h) — libuv 1.52.1. Rank 1. Backs: the C callback types `uv_read_cb`, `uv_write_cb`, `uv_connect_cb`, `uv_timer_cb`, `uv_check_cb`. [^uv-h]
- [`deps/uv/include/uv/unix.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/include/uv/unix.h) — libuv 1.52.1. Rank 1. Backs: `struct uv__io_s` with `int fd`; streams contain `uv__io_t io_watcher` and `connection_cb`; timer handles contain `timer_cb` and `timeout`, no fd. [^uv-unix-h]
- [`deps/uv/include/uv/win.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/include/uv/win.h) — libuv 1.52.1. Rank 1. Backs: `SOCKET socket` in the TCP handle; `HANDLE iocp` in the loop. [^uv-win-h]
- [`deps/uv/src/win/core.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/core.c) — libuv 1.52.1. Rank 1. Backs: the Windows `uv_run` step order; `GetQueuedCompletionStatusEx(loop->iocp, …, timeout)`; `uv__insert_pending_req`. [^uv-win-core]
- [`deps/uv/src/win/tcp.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/tcp.c) — libuv 1.52.1. Rank 1. Backs: `CreateIoCompletionPort((HANDLE)socket, loop->iocp, …)`; the zero-byte overlapped `WSARecv` in `uv__tcp_queue_read`. [^uv-win-tcp]
- [`src/tcp_wrap.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/tcp_wrap.cc) — Node.js source. Rank 1. Backs: `uv_tcp_init`, `uv_tcp_bind`, `uv_listen(…, OnConnection)`, `uv_tcp_connect(…, AfterConnect)`. [^node-tcp-wrap]
- [`src/connection_wrap.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/connection_wrap.cc) — Node.js source. Rank 1. Backs: `OnConnection` instantiates the client object, calls `uv_accept`, then `MakeCallback(onconnection)`. [^node-connection-wrap]
- [`src/handle_wrap.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/handle_wrap.cc) — Node.js source. Rank 1. Backs: `handle_->data = this`. [^node-handle-wrap]
- [`src/base_object.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/base_object.h) — Node.js source. Rank 1. Backs: `v8::Global<v8::Object> persistent_handle_`. [^node-base-object]
- [`src/env.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/env.h) — Node.js source. Rank 1. Backs: `static void RunTimers(uv_timer_t* handle)`, `static void CheckImmediate(uv_check_t* handle)`. [^node-env-h]
- [`lib/net.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/net.js) — Node.js source. Rank 1. Backs: `new TCP(TCPConstants.SERVER)`, `_handle.onconnection = onconnection`, `_handle[owner_symbol] = self`, `_handle.onread = onStreamRead`, `socket._handle.readStart()`. [^node-net]
- [`lib/internal/timers.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/timers.js) — Node.js source. Rank 1. Backs: `if (immediateInfo[kRefCount]++ === 0) binding.toggleImmediateRef(true)` and the matching `toggleImmediateRef(false)`. [^node-timers-js]
- [Getting started with embedding V8: Handles and garbage collection](https://v8.dev/docs/embed) — V8 project, living. Rank 1. Backs: "Use a persistent handle when you need to keep a reference to an object for more than one function call". [^v8-embed]
- [`src/stream_wrap.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/stream_wrap.cc) — Node.js source. Rank 1. Backs: `ReadStart` passing two C functions to `uv_read_start`; `OnUvRead`; `uv_try_write`; `uv_write(…, AfterUvWrite)`; `uv_shutdown` with `AfterUvShutdown`. [^node-stream-wrap]
- [`src/stream_base.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/stream_base.cc) — Node.js source. Rank 1. Backs: `StreamBase::Write` trying `DoTryWrite` first; `CallJSOnreadMethod` using `MakeCallback`; `OnStreamAfterReqFinished` calling `oncomplete`. [^node-stream-base]
- [`lib/internal/stream_base_commons.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/stream_base_commons.js) — Node.js source. Rank 1. Backs: `onStreamRead`, `onWriteComplete`, `afterWriteDispatched` ("completed synchronously"). [^node-commons]
- [`src/api/callback.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/api/callback.cc) — Node.js source. Rank 1. Backs: `InternalMakeCallback` creates an `InternalCallbackScope`. [^node-callback]
- [`src/env.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc) — Node.js source. Rank 1. Backs: `InitializeLibuv` (timer, check, idle, prepare, async handles; `StartProfilerIdleNotifier` and its comment), `RunTimers`, `CheckImmediate`, `ToggleImmediateRef`. [^node-env]
- [`src/api/embed_helpers.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/api/embed_helpers.cc) — Node.js source. Rank 1. Backs: `SpinEventLoopInternal` calls `uv_run`. [^node-embed]
- Lab [`research/js-runtime/callback-path-lab/`](../../research/js-runtime/callback-path-lab/README.md): `native-stacks.cjs`, `thread-pool.cjs`, `fds-and-handles.cjs`, `profiler-idle.cjs`, `heap-paths.cjs`, `full-stack.cjs` and their outputs; Node.js 24.22.1, macOS arm64, 2026-12-20. Rank 1 (primary measurement). Backs: every stack, the handle counts, the fd numbers and `lsof` lines, the thread pool timings and the CPU profile totals. [^lab]
- Lab [`research/js-runtime/callback-path-lab/windows/`](../../research/js-runtime/callback-path-lab/windows/README.md): `win-handles.cjs`, `big-write.cjs` and their outputs; Node.js 24.22.1, Windows 11 Pro 10.0.26300 x64, 2026-12-20. Rank 1 (primary measurement). Backs: the `fd` value and the 64 MiB write on Windows. [^lab-win]

## Related
- [node-callback-scheduling-cases.md](node-callback-scheduling-cases.md) — what else happens while the listener runs, why chained callbacks do not grow the stack, and async listeners.
- [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) — the same path on Linux (epoll, measured with strace) and Windows (IOCP, from source), and the three write paths measured.
- [node-runtime-layers-v8-libuv-and-node.md](node-runtime-layers-v8-libuv-and-node.md) — which layer owns the queues, memory and threads.
- [event-loop-ticks-nexttick-and-timers-deep-dive.md](event-loop-ticks-nexttick-and-timers-deep-dive.md) — phase order, next-ticks and microtasks.
- [node-diagnostics-channel-and-reports.md](node-diagnostics-channel-and-reports.md) — the diagnostic report this lab reads.
- [../javascript/best-practices/nodejs-event-loop-and-threads.md](../javascript/best-practices/nodejs-event-loop-and-threads.md) — rules that follow from the thread pool's size.
