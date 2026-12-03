---
schema: knowledge-doc/v1
type: concept
topic: js-runtime/event-loop-blocking
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1), Bun 1.4.5 (JavaScriptCore), Deno 2.9.8 (V8 15.0, Tokio 1.47.1): linux arm64 containers", "Chrome 158.0.8127.108 and Edge 158.0.4370.45 (headless and focused window), Firefox 161.0.1 (headless), WebKit 625.1.21+ (Playwright build 2311, visible window)", "lab 2026-12-03, Apple M2, macOS 26.1, one run at a time; sources read at Node.js v24.22.1, libuv v1.52.1, bun-v1.4.5, Deno v2.9.8, Chromium 158.0.8127.108, FIREFOX_161_0_RELEASE, WebKit-7625.1.29", "second lab 2026-12-03 on Windows 11 x64 (Intel Core i7-10750H): Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8 natively and in WSL2 containers, headless Chrome, Edge and Firefox; each run started below 20 % total CPU", "WebKit part of the second lab, 2026-12-03 18:23–18:47, on the same Windows 11 x64 laptop: Playwright's WebKit build 2311 in a visible window, each run started below 20 % total CPU"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [event-loop, javascript-thread, main-thread, libuv, thread-pool, tokio, nodejs, bun, deno, chrome, firefox, webkit, worker-threads, web-workers, garbage-collection, timers]
derived-from: [js-runtime/event-loop-blocking/measuring-event-loop-blocking-deep-dive.md, js-runtime/event-loop-blocking/downloads-and-the-main-thread-deep-dive.md]
ranked-sources: true
---

# What runs on the event-loop thread

## Summary
**TL;DR:** In Node.js, Bun, Deno and every browser, one thread runs all your JavaScript callbacks, and it also does more of the runtime's own work than the word "async" suggests. Node.js and Deno read sockets, decrypt TLS (Transport Layer Security) and parse HTTP (Hypertext Transfer Protocol) on that thread ✅[^libuv-design] ✅[^deno-tokio]. Only work that a runtime hands to a helper leaves it: Node.js's thread pool (files, `dns.lookup()`, some crypto, `zlib`) ✅[^node-cli], Bun's "HTTP Client" thread for `fetch` ✅[^bun-httpthread], the browsers' network processes ✅[^chr-netsvc]. Whatever comes back as a JavaScript value (parsing, decoding, a posted message) is finished on the thread that asked, and garbage-collection pauses stop it too ✅[^lab].
**Use this when:** you need to know whether an operation can delay timers, requests or rendering; you explain why an `async` API (application programming interface) still blocked; you choose between a thread pool, a worker and a separate process; you read a per-thread CPU (central processing unit) or trace profile.
**Not this doc:**
- whether a download needs a worker, and its five kinds of main-thread cost → [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md);
- how to measure blocking → [measure-event-loop-blocking.md](measure-event-loop-blocking.md);
- what each meter reports → [event-loop-lag-metrics.md](event-loop-lag-metrics.md).

## Problem
"It is async, so it runs in the background" and "the runtime has threads, so my code runs in parallel" are the usual assumptions. Both misplace work.

1. **`async` moves nothing by itself.** An `async function` that loops for 150 ms before its first `await` blocked the Node.js loop for 150.3–150.4 ms ✅[^lab]. Only the part of an API that the runtime hands to a helper leaves the thread.
2. **Helpers take a short, fixed list of jobs.** Node.js's pool serves files, `dns.lookup()`, some crypto and `zlib` ✅[^node-cli], and libuv calls its size "quite limited" ✅[^libuv-design]. Everything else (your callbacks, promise reactions, timers, and in most runtimes the network) takes turns on one thread.
3. **Every async call ends on the JavaScript thread.** `await fs.promises.readFile(...)` reads on a pool thread, but the following `JSON.parse` of 32.6 MB (megabytes) blocked the loop 188.5–200.8 ms ✅[^lab]. Garbage-collection pauses stop that thread too ✅[^lab].
4. **Each runtime and browser splits the work differently.** A rule learned in one (for example "`fetch` runs on its own thread", true for Bun) is wrong in another ✅[^bun-httpthread] ✅[^deno-tokio]. For downloads the per-runtime consequences are in [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md).

Without the right map, people add workers for plain I/O (input/output), which Node.js's documentation says they "do not help much with" ✅[^node-workers], or they wrap a synchronous call in a promise and expect it to stop blocking.

## Mental model
**Analogy:** a shop with one counter clerk and a back office. Only the clerk may talk to customers: every callback, every promise reaction and every value handed to your code goes through the clerk. The back office (a thread pool, a network thread, a separate network process, the garbage collector's helpers) does jobs that never need a customer. An `async` API is a ticket: "we will call you back". It promises a callback, not a helper. Some shops send the delivery van to the back office (Bun's `fetch`, browsers); others make the clerk unload it (Node.js and Deno sockets). Every shop makes the clerk unpack a parcel that must become one value.

**Artifact:** CPU time per thread while `fetch()` downloaded 256 MiB (mebibytes) and `arrayBuffer()` returned it, read from `/proc/self/task/*/stat` (10 ms ticks). Main-thread ranges over 3 runs per runtime of the lab's main pass (Phase 2, one run at a time); helper threads from one run ✅[^lab].

```text
Node.js 24.22.1  main thread 270–300 ms   "V8Worker" 130 ms (garbage-collector helper)
Bun 1.4.5        main thread   0–20 ms    "HTTP Client" 70 ms
Deno 2.9.8       main thread  80–100 ms   no other thread did network work
```

Same bytes, same API, three different clerks' loads: Bun's `fetch` runs on its own thread, Node.js and Deno run it on the JavaScript thread.

## How it works
Three places can run a piece of work. Each runtime decides which, per API.

| Place | What it is | Examples |
|---|---|---|
| **The JavaScript thread** (Node.js "loop thread", a page's "main thread") | runs every callback, microtask and timer, plus the runtime work done between them | your code; `JSON.parse`; socket reads in Node.js and Deno |
| **A helper thread in the same process** | a pool or dedicated thread that never runs your JavaScript and posts results back | Node.js's libuv pool; Bun's "HTTP Client" and "Bun Pool"; Deno's blocking pool; garbage-collection (GC) helpers |
| **Another process** | a separate program that talks by IPC (inter-process communication) | Chrome's network service; Firefox's parent process; WebKit's Networking process |

### Where each kind of work runs

| Work | Node.js | Bun | Deno | Chrome, Edge page | Firefox page | WebKit page |
|---|---|---|---|---|---|---|
| Your callbacks, microtasks | JS thread ✅[^libuv-design] | JS thread ✅[^bun-evloop] | JS thread ✅[^deno-tokio] | main thread ✅[^html-loop] | main thread ✅[^html-loop] | main thread ✅[^html-loop] |
| Timers | JS thread (libuv) ✅[^libuv-design] | JS thread ✅[^bun-evloop] | JS thread (Tokio sleeps) ✅[^deno-reactor] | main thread ✅[^html-timers] | main thread ✅[^html-timers] | main thread ✅[^html-timers] |
| Network I/O: sockets, TLS, HTTP parsing | JS thread ✅[^libuv-design] ✅[^node-tls] | JS thread for `node:net` and `node:http`; "HTTP Client" thread for `fetch` ✅[^bun-httpclient] ✅[^bun-httpthread] | JS thread ✅[^deno-tokio] | network service process ✅[^chr-netsvc] | parent process, socket thread ✅[^ff-lingo] | Networking process ✅[^wk-netloader] |
| File system | libuv pool ✅[^node-cli] | "Bun Pool" ✅[^bun-threadpool] | Tokio blocking pool ✅[^deno-tokio] | — | — | — |
| DNS (domain name system) lookup (`getaddrinfo`) | libuv pool (`dns.lookup()`) ✅[^node-cli] | not read | Tokio blocking pool ✅[^hyperutil] | not read | not read | not read |
| `zlib`, password hashing (async APIs) | libuv pool ✅[^node-cli] | not read | not read | — | — | — |
| `JSON.parse`, text decoding, structured-clone rebuild | JS thread ✅[^lab] | JS thread ✅[^lab] | JS thread ✅[^lab] | main thread ✅[^html-messaging] ✅[^lab] | main thread ✅[^lab] | main thread ✅[^lab] |
| GC pauses | JS thread; helpers do concurrent work ✅[^lab] | JS thread; "HeapHelper" threads mark ✅[^riptide] | JS thread; V8 platform workers ✅[^deno-setup] | main thread (inside tasks) ✅[^lab] | not traced | not traced |
| A worker's JavaScript | its own thread and loop ✅[^lab] | its own thread ✅[^lab] | its own thread ✅[^lab] | its own thread ✅[^lab] | its own thread ✅[^lab] | its own thread ✅[^lab], but its `fetch` loads through the main thread ✅[^wk-workerloader] |

"Not read" means the source for that path was not examined; "not traced" means no thread-level trace was taken in that browser. How a response body travels from those network threads into JavaScript (pipes, per-chunk tasks, end copies) is the job of [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md) (§How it works).

### Node.js: one loop thread, one small pool

- **The loop thread does the network.** libuv's design notes: "libuv uses a thread pool to make asynchronous file I/O operations possible, but network I/O is **always** performed in a single thread, each loop's thread." ✅[^libuv-design] The same loop runs timers ("Due timers are run if the loop was run with `UV_RUN_DEFAULT`.") ✅[^libuv-design]. TLS decryption and HTTP parsing run inside those reads, on the same thread ✅[^node-tls] ✅[^undici-h1].
- **The pool does what has no asynchronous system API.** The Node.js docs list "Node.js APIs that use the threadpool are:" all `fs` APIs except watchers and the synchronous ones, asynchronous crypto such as `crypto.pbkdf2()` and `crypto.scrypt()`, `dns.lookup()`, and the asynchronous `zlib` APIs ✅[^node-cli]. libuv warns that "the thread pool size is quite limited" ✅[^libuv-design]; saturation by `pbkdf2` is `JN-E1` in [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md).
- **V8's helpers do part of the GC.** While Node.js streamed 1 GiB (gibibyte), the `V8Worker` threads used 160–310 ms of CPU for concurrent GC work ✅[^lab]; the pause itself still stops the loop (§Edge cases).
- **A `worker_threads` Worker** is a second loop on a second thread: a worker spinning 500 ms of each second read 0.499–0.500 ELU (event-loop utilization) from its parent, while the parent read 0.001 ✅[^lab].

### Bun: a JavaScript thread, an HTTP thread and a pool

- **The `bun` thread** runs JavaScript, the timer heap and the uSockets event loop, so `Bun.serve`, `node:net` and the `node:http` client run there ✅[^bun-evloop]. The `node:http` client is "built on top of node:net / node:tls sockets" ✅[^bun-httpclient].
- **The "HTTP Client" thread** runs `fetch()`: its own event loop, socket reads, TLS and HTTP parsing; it starts with the first `fetch()` ✅[^bun-httpthread]. Its results reach the JavaScript thread as tasks on a concurrent queue ✅[^bun-evloop]; turning them into chunks still cost the JavaScript thread 30.1–33.8 ms per 256 MiB with a body reader ✅[^lab].
- **"Bun Pool N"** threads run asynchronous file operations, up to one per CPU ✅[^bun-threadpool] ✅[^bun-workpool]. A 16 MiB `fs.promises.readFile` cost the pool 8.1–11.2 ms and the JavaScript thread 1.9–2.8 ms ✅[^lab].
- **"HeapHelper" threads** mark for JavaScriptCore's collector, which "reduces worst-case pause times by allowing the app to run concurrently to the collector" ✅[^riptide]. With 400 MB of short-lived objects they used 642–813 ms against 303–312 ms on the JavaScript thread ✅[^lab]. "JITWorker" threads compile (0.7–10.3 ms per lab step) ✅[^lab].

### Deno: one current-thread Tokio runtime

- **JavaScript and the network share one thread.** Deno's Tokio setup states it: "this is a current_thread runtime, so JS/V8 always runs on the thread that calls `block_on`, not on a pool thread." ✅[^deno-tokio] Timers are Tokio sleeps on that runtime ✅[^deno-reactor]. During a 256 MiB `fetch` no other thread read the socket ✅[^lab].
- **The runtime looks for new socket events every 61 scheduler ticks** ("By default, the event interval is `61` for all scheduler types.") ✅[^tokio-builder], and Deno lets `DENO_TOKIO_EVENT_INTERVAL` override it ✅[^deno-tokio]. Its effect on other sockets during a fast download is in [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md).
- **The blocking pool** (threads named `tokio-runtime-w`, at most 32 on Linux) runs asynchronous file operations ✅[^deno-tokio]. A 16 MiB read cost the pool 2.9–8.7 ms and the JavaScript thread 1.3–1.8 ms ✅[^lab]. DNS resolution goes there too, through hyper-util's `spawn_blocking` ✅[^hyperutil].
- **V8 platform workers** (capped at 4) do background GC and compilation ✅[^deno-setup]. They used 215–238 ms for 400 MB of short-lived objects, against 289–322 ms on the JavaScript thread ✅[^lab].

### Browsers: the main thread also paints

- **The page's main thread** runs each task, then all microtasks that task queued, and at each rendering opportunity the rendering steps: `requestAnimationFrame` (rAF) callbacks, style, layout, paint ✅[^html-loop]. Timers are tasks on that loop, clamped to 4 ms when nested: "If nestingLevel is greater than 5, and timeout is less than 4, then set timeout to 4." ✅[^html-timers] A 100 ms block in a timer made the longest gap between two frames 100.2–114.7 ms in headless Chrome instead of 16.7 ms ✅[^lab].
- **Chrome and Edge** run the network in a separate process: "The out-of-process configuration is preferred for isolation and stability, and is the default on most platforms." ✅[^chr-netsvc] Blob storage runs in the browser process too ✅[^chr-blob]. A response body still enters the page on its main thread; the pipe, the eager buffer and the costs are in [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md).
- **Firefox** reads sockets on the socket thread: "From the main process, a thread that handles opening and reading from the sockets for network communication." ✅[^ff-lingo] Body data is delivered off the main thread, but each body method starts with a task on the main thread, also when a worker calls it; `text()` and `json()` then decode and parse on the thread that asked ✅[^ff-fetchdriver] ✅[^ff-bodyconsumer].
- **WebKit** reads in the Networking process ✅[^wk-netloader]; a worker's `fetch` is loaded by a loader created on the page's main thread ✅[^wk-workerloader].
- **Workers** run on their own thread. In Chrome a worker spinning three 250 ms loops saw gaps of 250.2–250.4 ms in its own heartbeat, while the page's heartbeat stayed at 5.5–8.9 ms ✅[^lab]. A Chrome worker's `fetch` ran on the worker thread: `DedicatedWorker thread` busy 178.1 ms, page main thread 4 ms ✅[^lab].
- **A posted value is rebuilt on the receiving thread:** "Let deserializeRecord be StructuredDeserializeWithTransfer(serializeWithTransferResult, targetRealm)." ✅[^html-messaging]

## Worked example
One Node.js run: read a 32.6 MB JSON (JavaScript Object Notation) file with `await fs.promises.readFile`, then `JSON.parse` it, with a 1 ms heartbeat and ELU around the whole operation. Node.js 24.22.1 in the container, 3 runs, one-minute load 1.93–2.38 ✅[^lab].

1. **The call.** `readFile` queues file-system requests to the libuv pool; the loop thread returns to its other work ✅[^node-cli] ✅[^libuv-design].
2. **The read.** A pool thread reads the file: 16.5–34.7 ms. The loop is free meanwhile ✅[^lab].
3. **The callback.** When the pool finishes, the loop thread resolves the promise and runs the code after `await` ✅[^libuv-design].
4. **The parse.** `JSON.parse` runs on the loop thread in one piece: 188.5–200.8 ms ✅[^lab].
5. **What the meters saw.** The longest heartbeat gap was 189.0–201.0 ms (the parse) and ELU over the operation 0.96–0.98 ✅[^lab]. The read cost the loop almost nothing; the parse cost it everything.

The same lab placed the pool's effect beside its absence, in the same container and at the same load ✅[^lab].

| Operation | Longest heartbeat gap | ELU |
|---|---|---|
| `zlib.gzipSync`, 32 MiB | 60.9–66.0 ms | 1 |
| `zlib.gzip` (callback, pool), same buffer | 4.7–5.4 ms | 0.038–0.053 |
| `crypto.pbkdf2Sync`, 300,000 SHA-512 iterations | 84.2–86.1 ms | 1 |
| `crypto.pbkdf2` (callback, pool), same work | 3.8–5.0 ms | 0.007–0.020 |

The callback versions took about as long (61.1–68.2 ms and 78.6–83.0 ms) but on a pool thread, so the loop stayed free ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| An `async function` that computes before its first `await` | Node.js loop blocked 150.3–150.4 ms for a 150 ms loop ✅[^lab] | code before the first `await` runs synchronously on the calling thread |
| `*Sync` APIs in a handler | `gzipSync` and `pbkdf2Sync` block for their whole duration (60.9–66.0 ms, 84.2–86.1 ms) ✅[^lab] | they run on the calling thread; see `JN-E6` in [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md) |
| A full pool | other pool work (files, `dns.lookup()`) waits behind long jobs | the pool is small and shared ✅[^libuv-design] ✅[^node-cli]; measured in `JN-E1` |
| A forced full garbage collection | Node.js `gc` entries of 58.0, 65.4 and 80.4 ms matched heartbeat gaps of 58.2, 65.5 and 80.5 ms ✅[^lab] | helper threads shorten pauses, but the JavaScript thread still stops for each pause |
| GC inside a page's `JSON.parse` | a 30.2 ms major collection ran inside Chrome's parse task ✅[^lab] | the pause belongs to whatever task allocated |
| Deno timers versus Deno sockets | timers kept firing while other sockets waited during a fast download (numbers in [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md)) ✅[^lab] | the event interval of 61 ticks ✅[^tokio-builder]; not measured: why the timers were not delayed too |
| A Firefox worker's `arrayBuffer()` while the page is blocked | the worker's body waited for the page: 1,188 ms during a 1000 ms block ✅[^lab] | the body method's start runs on the page's main thread ✅[^ff-bodyconsumer] |
| A WebKit worker's download while the page is blocked | the worker's download waits for the page's main thread; the measured case is in the Edge cases of [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md). On Windows 11 x64 (WebKit build 2311, 2026-12-03, 3 runs) it waited too: the worker's first bytes came at 1,022–1,194 ms, after the page's 1000 ms block ✅[^lab-win] | the worker's `fetch` is loaded on the main thread ✅[^wk-workerloader] |
| Microtask chains | every microtask a task queued runs before the next task, timer or rendering step ✅[^html-loop] | Node.js's version of this, and `setImmediate` as the way out, is `JN-E3` in [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md) |
| The same work on Windows x64 | the split held natively and in WSL2 (Windows Subsystem for Linux 2) containers: for a 256 MiB `fetch` + `arrayBuffer()` natively, the main thread used 0–15 ms of CPU in Bun, 219–234 ms in Deno (other threads 0–16 ms) and 548–624 ms in Node.js; in WSL2 Bun's `HTTP Client` thread took 150–260 ms ✅[^lab-win] | libuv performs network I/O on each loop's thread on every platform, with I/O completion ports as its Windows backend ✅[^libuv-design] |
| Which part of a page's GC runs on helper threads | not measured: the browser traces counted GC events on the main thread only | — |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| The async (pool) form of a Node.js API | the loop stays free: `zlib.gzip` gap 4.7–5.4 ms against 60.9–66.0 ms ✅[^lab] | the pool is shared and small; results still come back to the loop ✅[^libuv-design] |
| A worker thread or Web Worker | CPU work leaves the JavaScript thread (worker ELU 0.499–0.500, parent 0.001) ✅[^lab] | no faster I/O ✅[^node-workers]; results come back by copy unless transferred ✅[^html-messaging]; in WebKit its `fetch` still needs the page's main thread ✅[^wk-workerloader] |
| Bun `fetch` instead of `node:http` | network work off the JavaScript thread ✅[^bun-httpthread] | only for `fetch`; chunks are still built on the JavaScript thread ✅[^lab] |

## Takeaways
- Treat "async" as "calls you back later", not "runs elsewhere": check which thread the API's work uses before relying on it. [rule-candidate]
- Never call `*Sync` file, crypto or `zlib` APIs on a server's request path; use the callback or promise form, which runs on the pool. [rule-candidate]
- Expect parsing, decoding and message deserialization to run on the thread that asked, in every runtime and browser; move them only together with the code that uses the result.
- In Node.js and Deno, socket reads, TLS and HTTP parsing share the JavaScript thread with your callbacks; keep each callback short under network load.
- Use a worker for CPU work, not for I/O; transfer `ArrayBuffer` results. [rule-candidate]
- Do not assume a Web Worker is independent of the page: in WebKit its `fetch`, and in Firefox the start of its body methods, run on the page's main thread.

## Verification status
- Verified: 133 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [libuv design overview (v1.52.1)](https://github.com/libuv/libuv/blob/v1.52.1/docs/src/design.rst) — libuv project, 2026. Rank 1. Backs: Summary, Problem, How it works, Worked example, Edge cases, Trade-offs: sockets on the loop thread (L73–78, L140–141), timers in the loop (L90–91), the pool for file I/O and DNS (L150–168). [^libuv-design]
- [Node.js command-line API, `UV_THREADPOOL_SIZE` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md#L4138-L4151) — Node.js project, 2026. Rank 1. Backs: Summary, Problem, How it works, Worked example, Edge cases: the APIs that use the pool. [^node-cli]
- [Node.js worker threads (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/worker_threads.md#L31-L33) — Node.js project, 2026. Rank 1. Backs: Problem, Trade-offs: workers and I/O-intensive work. [^node-workers]
- [Node.js `src/crypto/crypto_tls.cc` (v24.22.1), `TLSWrap::ClearOut`](https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_tls.cc#L857-L878) — Node.js project, 2026. Rank 1. Backs: How it works: `SSL_read` in the read path. [^node-tls]
- [undici `lib/dispatcher/client-h1.js` (bundled in Node.js v24.22.1, undici 7.30.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/dispatcher/client-h1.js#L67-L336) — Node.js project, 2026. Rank 1. Backs: How it works: HTTP parsing (llhttp in WebAssembly) on the main thread. [^undici-h1]
- [src/http/HTTPThread.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPThread.rs) — Oven, 2026. Rank 1. Backs: Summary, Problem, How it works, Trade-offs: the "HTTP Client" thread with its own loop (L1240, L1270, L1291). [^bun-httpthread]
- [src/event_loop/README.md at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/event_loop/README.md) — Oven, 2026. Rank 1. Backs: How it works: the JavaScript thread's loop and its concurrent task queue (L26). [^bun-evloop]
- [src/js/node/_http_client.ts at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/_http_client.ts) — Oven, 2026. Rank 1. Backs: How it works, Edge cases: `node:http` built on `node:net`/`node:tls` sockets (L2–3). [^bun-httpclient]
- [src/threading/ThreadPool.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/threading/ThreadPool.rs) — Oven, 2026. Rank 1. Backs: How it works: pool threads named `Bun Pool` (L229). [^bun-threadpool]
- [src/threading/work_pool.rs at bun-v1.4.5](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/threading/work_pool.rs) — Oven, 2026. Rank 1. Backs: How it works: up to one pool thread per CPU (L138). [^bun-workpool]
- [runtime/tokio_util.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs) — Deno authors, 2026. Rank 1. Backs: Summary, Problem, How it works: current-thread runtime with JavaScript on the `block_on` thread (L29, L41–43), blocking pool of 32 (L54–63), the event-interval override. [^deno-tokio]
- [libs/core/reactor_tokio.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/core/reactor_tokio.rs) — Deno authors, 2026. Rank 1. Backs: How it works: Deno timers are `tokio::time::sleep_until` (L26). [^deno-reactor]
- [libs/core/runtime/setup.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/libs/core/runtime/setup.rs) — Deno authors, 2026. Rank 1. Backs: How it works: V8 platform workers capped at 4 (L120–121, L203). [^deno-setup]
- [hyper-util `src/rt/tokio.rs` and `src/client/legacy/connect/dns.rs` (v0.1.21)](https://github.com/hyperium/hyper-util/blob/v0.1.21/src/rt/tokio.rs#L127) — hyper project, 2025. Rank 1. Tier B: the project's own repository. Backs: How it works: `getaddrinfo` via `spawn_blocking` (`dns.rs` L118). [^hyperutil]
- [Tokio `runtime/builder.rs` (tokio-1.47.1), `event_interval`](https://github.com/tokio-rs/tokio/blob/tokio-1.47.1/tokio/src/runtime/builder.rs#L1005-L1032) — Tokio project, 2025. Rank 1. Tier B: the project's own repository. Backs: How it works, Edge cases: the default of 61 ticks. [^tokio-builder]
- [HTML Standard: event loops](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model) — WHATWG, living standard. Rank 1. Backs: How it works, Edge cases: task, microtask checkpoint, update the rendering. [^html-loop]
- [HTML Standard: timers](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timer-initialisation-steps) — WHATWG, living standard. Rank 1. Backs: How it works: timers as tasks, the 4 ms clamp. [^html-timers]
- [HTML Standard, message port post message steps](https://html.spec.whatwg.org/multipage/web-messaging.html#message-port-post-message-steps) — WHATWG, living standard. Rank 1. Backs: How it works, Trade-offs: deserialization on the receiving side. [^html-messaging]
- [Network Service README (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/README.md) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: Summary, How it works: out-of-process network service. [^chr-netsvc]
- [Blob storage README (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/storage/browser/blob/README.md) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works, Trade-offs: blob data lives in the browser process. [^chr-blob]
- [Necko Lingo (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/netwerk/docs/necko_lingo.md) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: the socket thread. [^ff-lingo]
- [`dom/fetch/FetchDriver.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/fetch/FetchDriver.cpp#L1419-L1423) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: body delivery off the main thread. [^ff-fetchdriver]
- [`dom/base/BodyConsumer.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyConsumer.cpp#L317-L318) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works, Edge cases: body methods start on the main thread. [^ff-bodyconsumer]
- [`NetworkResourceLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/NetworkProcess/NetworkResourceLoader.cpp#L962-L978) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: the Networking process. [^wk-netloader]
- [`WorkerThreadableLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/loader/WorkerThreadableLoader.cpp#L183-L190) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works, Edge cases, Trade-offs: a worker's fetch loaded on the main thread. [^wk-workerloader]
- [Introducing Riptide: WebKit's Retreating Wavefront Concurrent Garbage Collector](https://webkit.org/blog/7122/introducing-riptide-webkits-retreating-wavefront-concurrent-garbage-collector/) — WebKit project blog, 2017. Rank 4. Tier B: project engineering blog. Backs: How it works: concurrent, parallel marking in JavaScriptCore. [^riptide]
- Lab: `research/javascript/event-loop-blocking/` areas `node/`, `bun-deno/`, `browser/`, `download-server/` and `download-browser/` (scripts, `pass.sh`, outputs in `out/`). Phase 2 passes of 2026-12-03, one run at a time.
  - **Node.js:** 00:46–00:57, Node.js 24.22.1 in `node:24.22.1-bookworm-slim` (linux arm64, OrbStack VM, 8 vCPUs), one-minute load 1.79–2.98.
  - **Bun and Deno:** 00:57–01:10, Bun 1.4.5 and Deno 2.9.8 in containers, threads read from `/proc/self/task/*/schedstat`, one-minute load 1.85–4.31.
  - **Downloads in servers:** 01:10–01:29, the same three runtimes, threads read from `/proc/self/task/*/stat`, one-minute load 1.89–3.83.
  - **Browsers:** 03:42–10:34, Chrome 158.0.8127.108 and Edge 158.0.4370.45 headless (traces over the DevTools protocol), Chrome focused window, WebKit visible window, Firefox 161.0.1; one-minute load 1.65–6.91 (Firefox download runs up to 17.04).

  Backs: every ✅[^lab]. [^lab]
- Lab, Windows: `research/javascript/event-loop-blocking/windows/` (`RESULTS.md`, `pass.ps1`, `pass.log`, ported tools in `tools/`, raw outputs as `out.tar.gz` per area), second lab of 2026-12-03 14:17 to 15:28 on Windows 11 Pro x64 (Intel Core i7-10750H, 12 logical CPUs): Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8 natively (main-thread CPU from `process.threadCpuUsage()`) and in Docker Desktop's WSL2 VM (linux amd64, threads from `/proc`); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless. One run at a time, 3 runs per case, each started below 20 % total CPU; all runs exit 0. WebKit part, 18:23–18:47: Playwright's WebKit build 2311 (playwright-core 1.61.1) in a visible window, all exit 0, each started below 20 % total CPU (§9 of `RESULTS.md`). Rank 1. Primary measurement. Backs: every ✅[^lab-win]. [^lab-win]
- `knowledge/js-runtime/event-loop-blocking/measuring-event-loop-blocking-deep-dive.md` and `knowledge/js-runtime/event-loop-blocking/downloads-and-the-main-thread-deep-dive.md` — the deep dives this doc was synthesized from: thread tables, traces and source lines in full.

## Related
- [measuring-event-loop-blocking-deep-dive.md](measuring-event-loop-blocking-deep-dive.md): deep dive A, detecting and measuring blocking.
- [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md): deep dive B, downloads in servers and pages.
- [downloads-and-the-main-thread.md](downloads-and-the-main-thread.md): the download verdict and its five kinds of cost.
- [measure-event-loop-blocking.md](measure-event-loop-blocking.md): how to measure whether an operation blocks.
- [event-loop-lag-metrics.md](event-loop-lag-metrics.md): the meters and what they report.
- [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md): pool saturation (`JN-E1`), microtask starvation (`JN-E3`), `*Sync` APIs (`JN-E6`).
- [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md): moving CPU work to workers and transferring buffers.
- [browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md): long tasks and yielding (`JB-R7`).
- [blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md): the cross-language concept.
- [event-loop-and-scheduling.md](../../bun/internals/event-loop-and-scheduling.md): Bun's event loop.
- [runtime-architecture.md](../../deno/internals/runtime-architecture.md): Deno's runtime.
- [io-multiplexing-epoll-io-uring.md](../../linux/networking/io-multiplexing-epoll-io-uring.md): epoll and kqueue.
