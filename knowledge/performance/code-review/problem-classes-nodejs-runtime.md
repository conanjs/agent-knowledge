---
schema: knowledge-doc/v1
type: reference
topic: performance/code-review
status: verified
applies-to: ["Node.js 24 (API docs v24.22.3, read 2026-11-26; lab on Node.js 24.22.1 with V8 13.6.233.17 and libuv 1.52.1)", "libuv 1.x documentation (living)", "lab re-run 2026-11-27 on Node.js 22.23.4, 24.22.1 (macOS arm64, linux x64 emulated), 25.7.0 and Electron 43.7.7 (Node.js 24.21.0 API)", "and on Node.js 24.22.3 linux x64 with pointer compression (emulated)", "and one trial in Google Chrome 158.0.8127.89 (V8 15.8, headless page)", "run of 2026-12-02 on Windows 11 x64 (Intel Core i7-10750H) with Node.js 22.23.4, 24.22.1 and 25.7.0", "run of 2026-12-03 (E7w): Electron 45.6.0 from npm (not Authenticode-signed; Node.js 24.23.0 API, V8 15.6.75.63, libuv 1.52.1) as Node on Windows 11 x64 native, Smart App Control off"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [performance, code-review, nodejs, event-loop, libuv, thread-pool, buffers, worker-threads, async-hooks, source-maps]
ranked-sources: true
---

# Performance problem classes in the Node.js 24 runtime

## Summary
**TL;DR:** Node.js runs JavaScript on one thread and sends file, DNS, crypto and compression work to a small shared libuv thread pool. Six code shapes waste that design: slow pool tasks that make unrelated file reads wait, "yielding" through `process.nextTick` or promises that never lets I/O run, an `async_hooks` hook that fires for every promise, a small `Buffer` view that keeps a large buffer alive, a large buffer copied into a worker instead of moved, and `--enable-source-maps` on a service that reads `Error.stack` often. Each row gives the signal, the fix, the cost as a count, and the check; five rows have a lab run on Node.js 24.22.1.
**Use this when:** you review Node.js 24 service code, its `NODE_OPTIONS`, Dockerfile `CMD` or start script, and the code uses `crypto`, `zlib`, `fs`, `dns`, `process.nextTick`, `async_hooks`, `Buffer` views or `worker_threads`.
**Not this doc:** the first catalog (`*Sync` calls in handlers, ignored `write()` false, CPU work on the event loop, concat on an accumulator) → `problem-classes.md`; how the event loop, pool and streams work, with measurements → `../../javascript/node/node-services-deep-dive.md` and `../../javascript/node/data-wrangling-deep-dive.md`; sizing worker-thread pools in containers → `../../js-runtime/worker-thread-pools.md`; V8 compiler and object shapes → `problem-classes-javascript-engine.md` and `../../js-runtime/v8-hidden-classes.md`; password hashing per request → `problem-classes-network-and-delivery.md` (`slow-hash-per-request`).

## Scope
The domain is the Node.js 24 runtime around the JavaScript engine: the event loop and its queues, the libuv thread pool, `Buffer` memory, streams, worker messages, module loading and runtime flags. Analogy: a restaurant with one waiter (the event loop) and four cooks (the thread pool). The waiter must never cook, and four slow dishes keep every other order waiting. Concrete example: four `crypto.pbkdf2` calls at once hold all four default pool threads, so an unrelated `fs.readFile` waits for one of them (lab run 1).

Covered: six classes in three groups (event loop and thread pool; buffers and worker messages; runtime flags). Not covered: V8 optimization (the JavaScript engine catalog), language-level patterns (the JavaScript language catalog), container CPU and heap limits (the containers catalog), and shapes already in other catalogs (see "Belongs to an existing class").

Notation (each symbol is a count read from the code or its workload):

| Symbol | Meaning | Worked example |
|---|---|---|
| p | Threads in the libuv pool (`UV_THREADPOOL_SIZE`) | Node.js 24 default: p = 4 |
| t | Pool tasks that run long (hashing, compressing a large body) in flight at once | 4 logins hashing at once: t = 4 = p, so every other pool task queues |
| n | Steps, chunks, messages or async resources the code creates | A loop of 100,000 `process.nextTick` steps: n = 100,000 |
| s | Bytes in one buffer or message | A 10 MiB file buffer: s = 10,485,760 |
| k | Steps run between two yields to the event loop | `setImmediate` after every 1,000 items: k = 1,000 |

Terms:

| Term | Plain meaning | Analogy | Concrete example |
|---|---|---|---|
| Event loop | The single thread that runs JavaScript callbacks one after another | One waiter serving all tables | An HTTP handler, a timer callback |
| libuv thread pool | A fixed set of background threads for work the operating system cannot do asynchronously | Four cooks in the kitchen | `fs.readFile`, `dns.lookup`, `crypto.scrypt`, `zlib.gzip` |
| Next tick queue, microtask queue | Queues that run completely after the current callback, before the loop moves on | Orders the waiter takes before leaving the table | `process.nextTick(f)`; `queueMicrotask(f)`; `await` continuations |
| Async resource | An object `async_hooks` tracks because it may call back later | A ticket for each pending order | A promise, a timer, a socket |
| Buffer pool | A pre-allocated block that small `Buffer`s are carved from | One sheet of paper cut into sticky notes | `Buffer.from('abc')` sits in a 64 KiB block |
| View | A `Buffer` or typed array that points into another buffer's memory, without its own copy | A window onto a shared wall | `big.subarray(0, 16)` |
| Transfer | Moving an `ArrayBuffer` to another thread, so the sender loses it and nothing is copied | Handing over the box instead of photocopying its contents | `port.postMessage(ab, [ab])` |
| Source map | A file that maps compiled JavaScript positions to the original source | A translation table | `dist/app.js.map` for TypeScript output |

## Catalog

**Event loop and thread pool**

| Class | Signals in code | Fix | Before → after | Check |
|---|---|---|---|---|
| `threadpool-saturation` | Many concurrent `crypto.pbkdf2`, `crypto.scrypt`, `crypto.randomBytes` or `crypto.generateKeyPair` calls; async `zlib.gzip` / `deflate` / `brotliCompress` of each response; `Promise.all` over many `fs.promises` calls; outgoing HTTP or database connections to host names (they resolve through `dns.lookup`); no `UV_THREADPOOL_SIZE` in the deploy environment, or `process.env.UV_THREADPOOL_SIZE = …` set in code | Set `UV_THREADPOOL_SIZE` in the environment before the process starts; cap concurrent pool-heavy calls (a semaphore of at most p); move CPU-heavy hashing or compression to worker threads (`../../js-runtime/worker-thread-pools.md`); cache compressed output; resolve hosts with `dns.resolve*` or a cached lookup | When t ≥ p long tasks are in flight, every other pool task (a file read, a DNS lookup) waits for one to finish → waits only when t exceeds the larger pool or the capped concurrency. In Node.js 24, the CLI page lists as pool users all `fs` APIs other than the file watchers and the explicitly synchronous ones, asynchronous `crypto` APIs "such as" `pbkdf2`, `scrypt`, `randomBytes`, `randomFill` and `generateKeyPair`, `dns.lookup`, and all `zlib` APIs other than the explicitly synchronous ones ✅[^node-cli]; its default is 4 threads, and one slow API degrades "seemingly unrelated" pool APIs ✅[^node-cli]; libuv's pool is global, its maximum 1024 ✅[^libuv-tp]; each long task shrinks the pool by one until it ends ✅[^node-dontblock]; `dns.lookup` is a synchronous `getaddrinfo` call on the pool, and other networking APIs call it internally ✅[^node-dns]; `dns.resolve*` does not use the pool ✅[^node-dns]; zlib docs strongly recommend caching compression results ✅[^node-zlib] | Lab run 1: a file read issued after 4 `pbkdf2` calls waits for one of them with the default pool, not with p = 8; in production, latency of a cheap file-reading endpoint while hashing load runs |
| `microtask-starvation` | A recursive `process.nextTick(step)` or `queueMicrotask(step)` used to "break up" long work; an `async` loop over a large array whose `await`s only meet already-resolved values (`await cache.get(k)` on an in-memory cache, `await Promise.resolve()`); a promise chain built per item | Yield to the event loop with `setImmediate` every k steps (for example `await new Promise((r) => setImmediate(r))`), or move the work to a worker thread | Timers and I/O wait until all n steps finish → wait for at most one batch of k steps. The next tick queue is "fully drained" before the event loop continues, and each time that queue is drained the microtask queue is drained immediately after ✅[^node-process]; recursive `process.nextTick` calls can "starve" I/O by keeping the loop from its poll phase ✅[^node-loop-guide]; the same guide recommends `setImmediate()` "in all cases" because it is easier to reason about ✅[^node-loop-guide]. The pages state the starvation for `process.nextTick` only; for `queueMicrotask` and promise continuations the evidence here is lab run 2, not a page | Lab run 2: 100,000 recursive `nextTick` or `queueMicrotask` steps all run before a 0 ms timer, `setImmediate` steps do not; in production, `perf_hooks.monitorEventLoopDelay()` samples the event loop delay (resolution default 10 ms in Node.js 24) ✅[^node-perf] |
| `async-hook-per-resource` | `async_hooks.createHook({ init, before, after, destroy }).enable()` in application code or an in-house tracing or context library; a `destroy` hook; `executionAsyncResource()` used to carry request context; `--no-async-context-frame` in `NODE_OPTIONS` | Use `AsyncLocalStorage` for request context; Diagnostics Channel or `process.getActiveResourcesInfo()` for diagnostics; if a hook must stay, `trackPromises: false` and no `destroy` hook | Hook callbacks for every async resource, promises included → none. The Node.js 24 docs do not recommend `createHook`, citing "performance implications" ✅[^node-asynchooks]; promises are not tracked by default because V8's promise introspection is expensive, and `createHook` turns that tracking on (`trackPromises` defaults to `true`) ✅[^node-asynchooks]; the `destroy` hook adds tracking of promises through the garbage collector ✅[^node-asynchooks]; `AsyncLocalStorage` is "a performant and memory safe implementation" ✅[^node-alsctx]; the CLI page says `--no-async-context-frame` (added in v24.0.0) disables `AsyncLocalStorage` backed by `AsyncContextFrame` and uses the prior `async_hooks` implementation, so without the flag Node.js 24 uses the `AsyncContextFrame` one ✅[^node-cli]. The Async hooks page gives no "added in" version for `trackPromises`: check it on your minor version of Node.js 24 (the lab ran 24.22.1) | Lab run 3: an `init` hook counts 2004 calls for 1,000 `await`s, 0 with `trackPromises: false` (the same on Node.js 24.21.0 in Electron 43.7.7 and on 25.7.0; on Node.js 22.23.4 the option had no effect: 2003 calls ✅[^lab-matrix]); grep dependencies and `NODE_OPTIONS` for `createHook` and `--no-async-context-frame` |

**Buffers and worker messages**

| Class | Signals in code | Fix | Before → after | Check |
|---|---|---|---|---|
| `retained-buffer-view` | A small `buf.subarray(a, b)` or deprecated `buf.slice(a, b)` of a large file, socket or body buffer stored in a long-lived `Map`, cache or session; many small `Buffer.from(string)` or `Buffer.allocUnsafe(n)` values kept for the life of the process; `Buffer.from(view)` used to "detach" a view | Copy what is kept into its own memory: `Buffer.allocUnsafeSlow(len)` plus `view.copy(own)`; or keep a string or number instead of bytes | Retained memory per kept entry = the whole parent buffer (s bytes) or a whole pool block → the entry's own length. `subarray` returns a `Buffer` that "references the same memory as the original" ✅[^node-buffer]; in Node.js 24, `Buffer.poolSize` defaults to 65,536 bytes (raised from 8,192 in v24.18.0), and `allocUnsafe` uses the pool for sizes below half of it (`poolSize >>> 1`), while `from(array)`, `from(string)` and `concat` "may" use it like `allocUnsafe` does ✅[^node-buffer]; the lab read 65,536 on Node.js 24.22.1 and 24.21.0 (Electron 43.7.7), and 8,192 on Node.js 22.23.4 and 25.7.0 ✅[^lab-matrix]; for memory kept "for an indeterminate amount of time", the docs suggest `Buffer.allocUnsafeSlow()` and copying out ✅[^node-buffer] | Lab run 4: compare `entry.buffer.byteLength` with `entry.length` for stored entries (10,485,760 against 16 for a view); a heap snapshot shows the retained `ArrayBuffer` size |
| `worker-message-copy` | `worker.postMessage(bigBuffer)` or `port.postMessage({ data: arrayBuffer })` with no transfer list, once per task; large arrays or objects posted to a worker for every job; small pooled `Buffer`s (`Buffer.from`, `allocUnsafe`) posted to workers | Pass the `ArrayBuffer` in `transferList` when the sender owns it (`Buffer.alloc`, `allocUnsafeSlow`, `new ArrayBuffer`); a `SharedArrayBuffer` for data many threads read; send a path or an id and let the worker read the data | s bytes copied per message, n messages → 0 bytes copied (ownership moves). An `ArrayBuffer` not in `transferList` is copied, a transferred one is unusable on the sending side ✅[^node-worker]; a `Buffer` from the internal pool cannot be transferred and is cloned, which "sends a copy of the entire `Buffer` pool" ✅[^node-worker]; buffers from `Buffer.alloc()` or `allocUnsafeSlow()` can be transferred, and that makes every other view of them unusable ✅[^node-worker]; a `SharedArrayBuffer` is accessible from both threads ✅[^node-worker] | Lab run 5: after a transfer the sender's `byteLength` is 0, after a clone it is unchanged; count bytes posted per task |

**Runtime flags**

| Class | Signals in code | Fix | Before → after | Check |
|---|---|---|---|---|
| `source-maps-on-hot-stacks` | `--enable-source-maps` in `NODE_OPTIONS`, a Dockerfile `CMD` or a `start` script of a service that reads `err.stack` often: every handled error logged with its stack, errors used for control flow, `new Error().stack` read per call to find the caller | Read `stack` only for errors that are logged and kept; stop building errors for expected outcomes; or turn source maps off in the hot service and map stack traces when they are read | Possible source-map latency at each of n `Error.stack` reads per request → none, or only for logged errors. The Node.js 24 docs say enabling source maps "can introduce latency to your application when `Error.stack` is accessed", and ask applications that access it frequently to weigh the performance implications; the page also says the flag enables caching of source maps, and gives no per-read cost ✅[^node-cli] | Count `stack` reads per request in a CPU profile or a counter; compare a profile with and without the flag on the same load |

## Lookup notes
- **Sizes decide.** `threadpool-saturation` matters when t can reach p under real load; `microtask-starvation` when n steps take longer than the latency budget of other clients; the buffer and message classes when s or the number of kept entries is large.
- **Not a problem when.**

| Class | Not a problem when |
|---|---|
| `threadpool-saturation` | Pool work is rare or short; the process does one job at a time (a CLI or a batch script); network sockets, which do not use the pool, are the only I/O; `fs.readFile` reads into memory one chunk at a time, letting the event loop turn between chunks, which gives it "less impact" on other pool activity ✅[^node-fs] (it still buffers the whole file in memory) |
| `microtask-starvation` | n is small, or the loop awaits real I/O on each step (each wait returns to the event loop); `nextTick` is used once, for example to emit an event after the caller attached its handlers ✅[^node-process] |
| `async-hook-per-resource` | The hook runs only in a debugging session or a test; context comes from `AsyncLocalStorage` on Node.js 24 without `--no-async-context-frame`, so backed by `AsyncContextFrame` ✅[^node-cli]; the application has few promises per request |
| `retained-buffer-view` | The view lives only for one request; the parent buffer is kept anyway; the kept data is tiny and few, so one pool block (64 KiB on Node.js 24.22.1, 8 KiB on 22.23.4 and 25.7.0 ✅[^lab-matrix]) is an acceptable cost |
| `worker-message-copy` | Messages are small; the sender must keep its copy; the data is posted once at worker start-up |
| `source-maps-on-hot-stacks` | Stacks are read only for rare, logged failures; the service is a CLI or a development build |

- **Belongs to an existing class.**
  - `Buffer.concat([acc, chunk])` or `body += chunk` per `'data'` event → `allocation-gc` (catalog `problem-classes.md`). `Buffer.concat` returns a new `Buffer` ✅[^node-buffer], so with n chunks of c bytes the per-chunk form copies c·n(n+1)/2 bytes against c·n for one concat at the end (arithmetic: a 1 MiB body in 64 KiB chunks, n = 16, copies 136 × 64 KiB = 8.5 MiB against 1 MiB). String `+=` on `Buffer` chunks can also split multi-byte characters; `readable.setEncoding` decodes them properly ✅[^node-stream].
  - `readdir` then `stat` on each entry only to tell files from folders → `io-batching-n-plus-one` (`problem-classes.md`): with `withFileTypes: true` the result holds `fs.Dirent` objects ✅[^node-fs], so n + 1 calls become 1 when only the type is needed.
  - `require()` inside a handler → `startup-cold-start`: modules are cached after the first load and later calls do not run the module code again ✅[^node-modules], so the cost is the first, synchronous load at request time. `import(\`./m.mjs?${Date.now()}\`)` per request → `caching-recomputation`: modules are loaded again when the specifier's query or fragment differs ✅[^node-esm].
  - `zlib.gzipSync`, `crypto.pbkdf2Sync`, `execSync` or `spawnSync` in a handler → `blocking-in-async`; the docs show `spawnSync` driving event-loop utilization to 1 while the CPU is mostly idle ✅[^node-perf].
  - A large `JSON.stringify` or `res.json(allRows)` → `payload-overfetch` and `concurrency-backpressure` (CPU on the event loop).
  - `fs.watchFile` → `polling-event-rate`: `fs.watch()` is more efficient, and `watchFile` polls with a default interval of 5007 ms ✅[^node-fs].
  - A tiny `highWaterMark` → `unbuffered-io`. Since Node.js v22.0.0 the byte-stream default is 64 KiB on non-Windows platforms and 16 KiB on Windows, and 16 objects in object mode ✅[^node-stream]; it is a threshold, not a memory limit ✅[^node-stream].
  - `new Worker()` per task → `parallelism-overhead`. Per-request bcrypt or `scrypt` → `slow-hash-per-request` (`problem-classes-network-and-delivery.md`), which also fills the pool. Timers never cleared → `resource-leak`.
- **Lab runs (Node.js 24.22.1, image `node:24.22.1-alpine`, V8 13.6.233.17, libuv 1.52.1, 8 CPUs visible, `--network none`, 2026-11-26).** Each run was repeated 3 times with the same output. Commands run from the script's folder: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node <script>.mjs`. These scripts print counts, sizes and the order of events, not times, so their results do not depend on the machine or its load; they gave the same output in the first run (2026-11-26 and 2026-11-27) and in the re-run (2026-11-28, after the restart) ✅[^lab-matrix].
  - Run 1. With the default pool, a `fs.readFile` and a `dns.lookup('localhost')` issued after four `crypto.pbkdf2` calls each waited until at least one hash finished; with `UV_THREADPOOL_SIZE=8` neither waited ✅[^lab]. The first version of the script printed how many hashes finished first (2 and 1 of 4); those counts vary, so the script prints only whether it waited.
<details><summary>threadpool.mjs and output</summary>

```js
import crypto from 'node:crypto';
import fs from 'node:fs';
import dns from 'node:dns';
let hashed = 0;
const seen = {};
for (let i = 0; i < 4; i++) {
  crypto.pbkdf2('pw', 'salt', 1_000_000, 64, 'sha512', () => { hashed++; });
}
fs.readFile(new URL(import.meta.url), () => { seen.readFile = hashed; });
dns.lookup('localhost', () => { seen.lookup = hashed; });
process.on('exit', () => {
  const size = process.env.UV_THREADPOOL_SIZE ?? 'unset (4)';
  console.log(`UV_THREADPOOL_SIZE=${size}: fs.readFile waited for a pbkdf2: ${seen.readFile > 0}; dns.lookup waited for a pbkdf2: ${seen.lookup > 0}`);
});
```

Run as `node threadpool.mjs`, then as `sh -c 'UV_THREADPOOL_SIZE=8 node threadpool.mjs'`:

```text
UV_THREADPOOL_SIZE=unset (4): fs.readFile waited for a pbkdf2: true; dns.lookup waited for a pbkdf2: true
UV_THREADPOOL_SIZE=8: fs.readFile waited for a pbkdf2: false; dns.lookup waited for a pbkdf2: false
```
</details>

  - Run 2. 100,000 steps scheduled recursively with `process.nextTick` or `queueMicrotask` all ran before a 0 ms timer; the same steps scheduled with `setImmediate` let the timer run in between ✅[^lab].
<details><summary>starve.mjs and output</summary>

```js
const N = 100_000;
function trial(name, schedule) {
  return new Promise((resolve) => {
    let n = 0;
    let timerSawN = -1;
    setTimeout(() => { timerSawN = n; }, 0);
    const step = () => {
      if (++n < N) schedule(step);
      else setTimeout(() => resolve(`${name}: all ${N} steps ran before the 0 ms timer: ${timerSawN === N}`), 20);
    };
    schedule(step);
  });
}
console.log(await trial('process.nextTick', (f) => process.nextTick(f)));
console.log(await trial('queueMicrotask  ', (f) => queueMicrotask(f)));
console.log(await trial('setImmediate    ', (f) => setImmediate(f)));
```

```text
process.nextTick: all 100000 steps ran before the 0 ms timer: true
queueMicrotask  : all 100000 steps ran before the 0 ms timer: true
setImmediate    : all 100000 steps ran before the 0 ms timer: false
```
</details>

  - Run 3. A hook with only an `init` callback was called 2004 times for an `async` loop of 1,000 `await Promise.resolve(i)`, and 0 times with `trackPromises: false` ✅[^lab]; on Node.js 22.23.4, 2004 and 2003 times ✅[^lab-matrix].
<details><summary>hooks.mjs and output</summary>

```js
import { createHook } from 'node:async_hooks';
async function work(n) { for (let i = 0; i < n; i++) await Promise.resolve(i); }
async function count(opts) {
  let inits = 0;
  const h = createHook({ init() { inits++; }, ...opts });
  h.enable();
  await work(1000);
  h.disable();
  return inits;
}
console.log('init calls for 1000 awaits, default hook:', await count({}));
console.log('init calls for 1000 awaits, trackPromises: false:', await count({ trackPromises: false }));
```

```text
init calls for 1000 awaits, default hook: 2004
init calls for 1000 awaits, trackPromises: false: 0
```
</details>

  - Run 4. A 14-character `Buffer.from(string)` sits in a 65,536-byte pool block; a 16-byte `subarray` of a 10 MiB buffer keeps all 10,485,760 bytes reachable; `Buffer.from(view)` lands in a pool block again; only `Buffer.allocUnsafeSlow(16)` plus `copy` owns exactly 16 bytes ✅[^lab]. On Node.js 22.23.4 and 25.7.0 the pool block was 8,192 bytes; the view and the copy gave the same numbers ✅[^lab-matrix].
<details><summary>buffers.mjs and output</summary>

```js
import { Buffer } from 'node:buffer';
console.log('Buffer.poolSize:', Buffer.poolSize);
const small = Buffer.from('session-id-123');
console.log('Buffer.from(14-char string): length', small.length, 'backing ArrayBuffer', small.buffer.byteLength);
const big = Buffer.alloc(10 * 1024 * 1024);
const view = big.subarray(0, 16);
console.log('big.subarray(0, 16) of 10 MiB: length', view.length, 'backing ArrayBuffer', view.buffer.byteLength);
const pooledCopy = Buffer.from(view);
console.log('Buffer.from(view): backing ArrayBuffer', pooledCopy.buffer.byteLength);
const own = Buffer.allocUnsafeSlow(16);
view.copy(own);
console.log('Buffer.allocUnsafeSlow(16) + copy: backing ArrayBuffer', own.buffer.byteLength);
```

```text
Buffer.poolSize: 65536
Buffer.from(14-char string): length 14 backing ArrayBuffer 65536
big.subarray(0, 16) of 10 MiB: length 16 backing ArrayBuffer 10485760
Buffer.from(view): backing ArrayBuffer 65536
Buffer.allocUnsafeSlow(16) + copy: backing ArrayBuffer 16
```
</details>

  - Run 5. Posting a 1 MiB `ArrayBuffer` without a transfer list left the sender's copy intact (a clone); with a transfer list the sender's `byteLength` became 0; a 5-byte pooled `Buffer` arrived with a 65,536-byte backing `ArrayBuffer` ✅[^lab] (8,192 bytes on Node.js 22.23.4 and 25.7.0 ✅[^lab-matrix]).
<details><summary>transfer.mjs and output</summary>

```js
import { MessageChannel } from 'node:worker_threads';
import { Buffer } from 'node:buffer';
const { port1, port2 } = new MessageChannel();
const got = [];
port2.on('message', (m) => {
  got.push(m);
  if (got.length === 3) {
    console.log('received clone:', got[0].byteLength, '| received transfer:', got[1].byteLength,
      '| received 5-byte pooled Buffer: length', got[2].length, 'backing ArrayBuffer', got[2].buffer.byteLength);
    port1.close();
  }
});
const a = new ArrayBuffer(1 << 20);
port1.postMessage(a);
console.log('cloned 1 MiB ArrayBuffer, sender byteLength after post:', a.byteLength);
const b = new ArrayBuffer(1 << 20);
port1.postMessage(b, [b]);
console.log('transferred 1 MiB ArrayBuffer, sender byteLength after post:', b.byteLength);
const pooled = Buffer.from('hello');
port1.postMessage(pooled);
```

```text
cloned 1 MiB ArrayBuffer, sender byteLength after post: 1048576
transferred 1 MiB ArrayBuffer, sender byteLength after post: 0
received clone: 1048576 | received transfer: 1048576 | received 5-byte pooled Buffer: length 5 backing ArrayBuffer 65536
```
</details>

- **Corrections found while checking the sources (2026-11-26).**
  - The `Buffer` pool default is 64 KiB (65,536 bytes) from Node.js 24.18.0; before that it was 8,192 ✅[^node-buffer]; lab run 4 shows 65,536 on 24.22.1 ✅[^lab], and 24.22.3 printed 65,536 too ✅[^lab-matrix]. Node.js 25.7.0 printed 8,192, like 22.23.4 ✅[^lab-matrix], so a newer major version does not imply the larger pool: read `Buffer.poolSize` on the version in use.
  - Setting `process.env.UV_THREADPOOL_SIZE` inside the program "is not guaranteed to work", because the pool may already exist ✅[^node-cli]. Set it in the environment of the process.
  - `dns.lookup` reads `/etc/hosts` and runs on the pool; `dns.resolve*` always queries the network and ignores `/etc/hosts` ✅[^node-dns], so switching changes behaviour, not only cost.
  - `AsyncLocalStorage` on Node.js 24 uses the `async_hooks`-based implementation only with `--no-async-context-frame` ✅[^node-cli]; advice that it is slow because of `async_hooks` describes that older implementation.
  - One `setTimeout` per item is not a cost class in Node.js: the timer code keeps lists keyed by duration and a binary heap whose operations are worst-case O(log n) ✅[^node-timers-src]. The cost of many timers is memory and missing `clearTimeout`, which is `resource-leak`.
  - For code running at the top level of a CommonJS module, `process.nextTick` callbacks run before `queueMicrotask` ones; in ES modules the reverse, because ESM code already runs inside the microtask drain ✅[^node-process]; either way both queues drain before I/O.
- **What the sources do not say.**
  - No recommended `UV_THREADPOOL_SIZE` value. The libuv page gives only the default 4 and the maximum 1024 ✅[^libuv-tp]; the KB's measurement shows a larger pool barely helping once cores are busy → `../../javascript/node/node-services-deep-dive.md`.
  - No number for the latency of source maps, the overhead of `async_hooks`, or the length at which a next tick queue becomes harmful.
  - The Node.js "Don't block the event loop" guide names the pool size k and gives no default; the default 4 comes from the CLI page ✅[^node-cli] and libuv ✅[^libuv-tp].
  - `--inspect` in production is a security issue, not a performance class: binding the inspector to a public address allows remote code execution ✅[^node-cli].

**Other builds and versions (2026-11-27).** The five scripts above ran again, unchanged, on six more builds. `threadpool.mjs` ran 3 times per build with the pool unset and 3 times with `UV_THREADPOOL_SIZE=8`, with 8 CPUs visible in every build, and gave the same output each time; the other scripts ran once (on E9, `threadpool.mjs` once unset and once with 8). No script prints a time, so all ran on the emulated x64 build too. E7 is Electron's Node mode: its thread pool, worker messages and `Buffer` are Electron's build, and its results say nothing about a Node.js release. E9 has pointer compression on, as E7 has, in a Node.js build: it gave E0's output for all five scripts, so on that build (V8 13.6, emulated) pointer compression changed none of these results ✅[^lab-matrix]. The five scripts cannot run in a browser page as they are: they need Node.js APIs (`node:crypto`, `node:dns` and `node:fs` for the thread pool, `node:async_hooks`, `Buffer`, `node:worker_threads`, `process.nextTick` and `setImmediate`). The `queueMicrotask` trial of `starve.mjs` is plain JavaScript: run alone in Chrome 158 (E10: `chrome --headless=new --user-data-dir=<an empty folder> --virtual-time-budget=120000 --dump-dom file://<page>`, the script inlined as a module script, its `console.log` lines read from the dumped page), all 100,000 steps ran before the 0 ms timer there too, so a long microtask chain blocks timers in that browser as well ✅[^lab-matrix]. The result is an order of events, not a time or a tier: it was the same in 3 of 3 runs with the Chrome flag `--disable-renderer-backgrounding` in the first run (2026-11-27), and in the re-run (2026-11-28, after the restart) in 3 of 3 runs with that flag and 3 of 3 in default headless mode ✅[^lab-matrix] (default headless Chrome can run V8 in a Maglev-only efficiency mode when the renderer is treated as a background process).

| Id | Build | Differs from E0 |
|---|---|---|
| E0 | Node.js 24.22.1, V8 13.6.233.17, libuv 1.52.1, linux arm64 container | baseline (the runs above) |
| E1 | Node.js 24.22.1, libuv 1.52.1, macOS 26.1 arm64 | operating system |
| E2 | Node.js 24.22.1, libuv 1.52.1, linux x64 container emulated on arm64 | CPU architecture, emulated |
| E3 | Node.js 22.23.4, V8 12.4.254.21, libuv 1.51.0, macOS arm64 | older Node.js, V8 and libuv |
| E4 | Node.js 25.7.0, V8 14.1.146.11, libuv 1.51.0, macOS arm64 | newer Node.js and V8, older libuv |
| E7 | Electron 43.7.7 run as Node (Node.js 24.21.0 API, V8 15.0.245.31, libuv 1.52.1), macOS arm64 | Electron, pointer compression on, V8 sandbox on |
| E9 | Node.js 24.22.3, V8 13.6.233.17-node.63, libuv 1.52.1, linux x64 container emulated on arm64: the Node.js project's unofficial pointer-compression build | against E2: pointer compression on only (sandbox off), and a newer 24.22 patch |
| E10 | Google Chrome 158.0.8127.89, V8 15.8.62.31, macOS 26.1 arm64, headless page | a browser: no Node.js API |

| Script (claim) | E1 | E2 | E3 | E4 | E7 | E9 | E10 | W (Windows x64: 24 · 22 · 25) |
|---|---|---|---|---|---|---|---|---|
| `threadpool.mjs` (a read and a lookup wait behind 4 hashes with p = 4, not with p = 8) | same | same | same | same | same | same | cannot run | same · same · same |
| `starve.mjs` (`nextTick` and `queueMicrotask` steps run before a 0 ms timer) | same | same | same | same | same | same | same (`queueMicrotask` trial only) | same · same · same |
| `hooks.mjs` (`init` calls with and without `trackPromises`) | same | same | differs | same | same | same | cannot run | same · as E3 · same |
| `buffers.mjs` (pool block size, view retention, own copy) | same | same | differs | differs | same | same | cannot run | same · as E3 · as E4 |
| `transfer.mjs` (clone, transfer, pooled `Buffer` backing) | same | same | differs | differs | same | same | cannot run | same · as E3 · as E4 |

What differs:
- `hooks.mjs`, E3: with `trackPromises: false` the hook got 0 `init` calls on E0 and 2003 on Node.js 22.23.4: the option is not honoured there. The default hook got 2004 on both. Side check, not a script: `node --help` on 22.23.4 lists `--experimental-async-context-frame` and no `--no-async-context-frame`; 24.22.1 and 25.7.0 list `--no-async-context-frame`.
- `buffers.mjs`, E3 and E4: `Buffer.poolSize` is 65,536 on E0 and 8,192 on Node.js 22.23.4 and 25.7.0, and the 14-character string and `Buffer.from(view)` sit in an 8,192-byte block. The view (10,485,760) and the own copy (16) are unchanged.
- `transfer.mjs`, E3 and E4: the 5-byte pooled `Buffer` arrives with a 65,536-byte backing `ArrayBuffer` on E0 and an 8,192-byte one on Node.js 22.23.4 and 25.7.0. The clone and the transfer are unchanged.

<details><summary>Differing output (E3 and E4)</summary>

`<Node.js 22.23.4>/bin/node hooks.mjs`:
```text
init calls for 1000 awaits, default hook: 2004
init calls for 1000 awaits, trackPromises: false: 2003
```
`<Node.js 22.23.4 or 25.7.0>/bin/node buffers.mjs` (both print the same):
```text
Buffer.poolSize: 8192
Buffer.from(14-char string): length 14 backing ArrayBuffer 8192
big.subarray(0, 16) of 10 MiB: length 16 backing ArrayBuffer 10485760
Buffer.from(view): backing ArrayBuffer 8192
Buffer.allocUnsafeSlow(16) + copy: backing ArrayBuffer 16
```
`<Node.js 22.23.4 or 25.7.0>/bin/node transfer.mjs` (both print the same):
```text
cloned 1 MiB ArrayBuffer, sender byteLength after post: 1048576
transferred 1 MiB ArrayBuffer, sender byteLength after post: 0
received clone: 1048576 | received transfer: 1048576 | received 5-byte pooled Buffer: length 5 backing ArrayBuffer 8192
```
</details>

**Windows x64 (2026-12-02).** The five scripts ran again on 2026-12-02 on Windows 11 x64 with the official Node.js 24.22.1, 22.23.4 and 25.7.0 zips (libuv 1.52.1, 1.51.0 and 1.51.0), on an Intel Core i7-10750H laptop with 12 logical CPUs and 31.8 GB, on AC power. Column W of the matrix gives 24.22.1 against the baseline, 22.23.4 against E3 and 25.7.0 against E4; method in [v8-compiler-pipeline-deep-dive.md](../../js-runtime/v8-compiler-pipeline-deep-dive.md) §6.5 ✅[^lab-windows]. None of the five scripts prints a time, and on each version each gave the output that the same version gave on macOS (E1, E3, E4):
- `threadpool.mjs` ran 3 times with the pool unset and 3 times with `UV_THREADPOOL_SIZE=8` set in the process's environment (the doc's `sh -c` form does not exist in a Windows shell). With the pool unset, `fs.readFile` and `dns.lookup('localhost')` waited for a `pbkdf2` in every run; with 8 they did not.
- `hooks.mjs`: 2004 and 0 on 24.22.1 and 25.7.0; 2003 with `trackPromises: false` on 22.23.4, as on E3.
- The `Buffer` pool block was 65,536 bytes on 24.22.1 and 8,192 bytes on 22.23.4 and 25.7.0, as on E3 and E4.

What `process.memoryUsage()` reports on Windows when buffers are freed is in [v8-memory-and-startup-deep-dive.md](../../js-runtime/v8-memory-and-startup-deep-dive.md) §6.5.

**Electron 45.6.0 on Windows (E7w, 2026-12-03).** The five scripts in the npm Electron 45.6.0 (Node.js 24.23.0 API, V8 15.6.75.63, libuv 1.52.1, not Authenticode-signed), run as Node (`ELECTRON_RUN_AS_NODE=1`) on the same laptop, Windows 11 x64 native with Smart App Control off; `threadpool.mjs` 3 times unset and 3 times with `UV_THREADPOOL_SIZE=8`, the others once ✅[^lab-windows-electron]. All five gave E7's result:
- `threadpool.mjs`: with the pool unset, `fs.readFile` and `dns.lookup` waited for a `pbkdf2` in every run; with 8 they did not;
- `starve.mjs`: the `nextTick` and `queueMicrotask` steps all ran before the 0 ms timer, the `setImmediate` steps did not;
- `hooks.mjs`: 2004 and 0;
- `buffers.mjs` and `transfer.mjs`: a 65,536-byte pool block, the 10 MiB parent kept by a 16-byte view, and the sender's `byteLength` 0 after a transfer.

**Calibration state (2026-11-26).** Each class of this catalog has one known-bad sample in round 3 of the review-agent calibration, and some of its "Not a problem when" rows have a trap sample. In that round (one run per arm) the agent with the skill filed all 96 planted problems of the thirteen domain catalogs under the right class id, and without the skill 86 of them. Results per catalog, and the limits of the round: [perf-reviewer-calibration.md](perf-reviewer-calibration.md) §6.5.

## Takeaways
- Count the long pool tasks (hashing, compression, DNS lookups) a request can start; if they can reach the pool size, unrelated file and DNS work queues behind them. [rule-candidate]
- A loop that "yields" with `process.nextTick`, `queueMicrotask` or `await` on resolved values does not yield to I/O; only `setImmediate` or real I/O does. [rule-candidate]
- A `Buffer` you keep or post is only as small as its backing `ArrayBuffer`: copy kept slices out, and transfer large buffers to workers. [rule-candidate]

## Verification status
- Verified: 66 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03
- Re-run on 2026-11-28, after a restart of the lab machine: the five scripts were extracted from this doc and run again (screen unlocked; no script prints a time). Results re-run: 5 baseline results (E0, three runs each, `threadpool.mjs` unset and with 8), 30 cells on E1, E2, E3, E4, E7 and E9 (three runs on E1, E3, E4 and E7, one on E2 and E9), and in Chrome 158 (E10) the `queueMicrotask` trial alone (3 runs in default headless, 3 with `--disable-renderer-backgrounding`) and the four scripts that need Node.js APIs, which print nothing there: 40 results, all 40 matching the doc (the 5 differing cells differ as stated). Nothing in this doc changed except this bullet and the dates.
- Matrix re-run on 2026-11-27: 5 scripts on 6 more builds, 30 script-and-build results (56 process runs, `threadpool.mjs` 6 times per build and 2 on E9): 25 same, 5 differ, 0 could not run. In Chrome 158 (E10): 4 scripts cannot run (Node.js APIs), 1 same (the `queueMicrotask` trial alone, which also gave the baseline line on E1). Not run on 2026-11-28: Windows; native x64 hardware (E2 and E9 are emulated, and both default to `--no-turbofan` there) (Windows x64 run on 2026-12-02: Lookup notes and the bullet below); a pointer-compression build on arm64 other than Chrome and Electron; Firefox and Safari themselves, and this doc's own scripts on their engines (an engine-neutral cross-check of the rules on SpiderMonkey and JavaScriptCore, run on 2026-11-28, is in `../../js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md`); V8 versions outside 12.4 to 15.8 (15.8 for one trial only); another CPU count or `UV_THREADPOOL_SIZE` than 8 CPUs with 4 and 8 threads.
- Windows x64, run of 2026-12-02 (tracker item T-53, Node.js part; Lookup notes): the five scripts on Windows 11 x64 with Node.js 22.23.4, 24.22.1 and 25.7.0, each once per version, `threadpool.mjs` 3 times unset and 3 times with 8. Column W: every cell gave the baseline's result on 24.22.1 and E3's or E4's on 22.23.4 and 25.7.0. No timing script, so no native Linux x64 run. Not run here: arm64 Windows.
- Electron 45.6.0 natively on Windows x64 (E7w), run of 2026-12-03 (tracker item T-53, Electron part; Lookup notes): the npm package `electron@45.6.0` (not Authenticode-signed) as Node on Windows 11 x64 with Smart App Control off, the five scripts, `threadpool.mjs` 3 times unset and 3 times with 8, the others once. Against E7: 5 of 5 the same. Not run here: arm64 Windows.

## References
- Lab runs on Node.js 24.22.1 (image `node:24.22.1-alpine`, V8 13.6.233.17, libuv 1.52.1, linux arm64, 8 CPUs, Apple M2 under Docker, `--network none`), 2026-11-26; scripts and exact output in Lookup notes. Rank 1. Backs: Lookup notes, lab runs 1–5 and corrections. [^lab]
- Lab matrix: the five scripts re-run on 2026-11-27 in six environments (E0 above; Node.js 24.22.1 on macOS 26.1 arm64 and on linux x64 emulated; Node.js 22.23.4; Node.js 25.7.0; Electron 43.7.7 as Node with the Node.js 24.21.0 API), then E9 (Node.js 24.22.3, V8 13.6.233.17-node.63, linux x64 emulated, pointer compression on, sandbox off), 8 CPUs, then the `queueMicrotask` trial in E10 (Google Chrome 158.0.8127.89, V8 15.8.62.31, headless page, macOS arm64); table and differing output in Lookup notes. Rank 1 (primary measurement). Backs: Catalog, async-hook-per-resource and retained-buffer-view; Lookup notes. [^lab-matrix]
- Lab, Windows x64, 2026-12-02: the five scripts on Windows 11 Pro 10.0.26300 x64 (ASUS ROG Strix G512LI, Intel Core i7-10750H, 31.8 GB, AC power, power plan "Performance") with the official Node.js 22.23.4, 24.22.1 and 25.7.0 `win-x64` zips (SHA-256 checked), called directly, as Windows copies of the scripts; method in `../../js-runtime/v8-compiler-pipeline-deep-dive.md` §6.5; outputs and run log in [`research/js-runtime/v8-windows-lab-2026-12/matrix-w/`](../../../research/js-runtime/v8-windows-lab-2026-12/matrix-w/README.md) and [`research/js-runtime/v8-windows-lab-2026-12/t55-wsl/`](../../../research/js-runtime/v8-windows-lab-2026-12/t55-wsl/README.md). [^lab-windows]
- Lab, Electron 45.6.0 on Windows x64, 2026-12-03: Windows 11 x64 native (Smart App Control off, `VerifiedAndReputablePolicyState` 0), the laptop of the 2026-12-02 run; `npm install electron` (45.6.0) in a lab folder, unpacked by the package's own `install.js` run with Node.js 24.22.1, from the cached `electron-v45.6.0-win32-x64.zip` (SHA-256 `db3d574a51ccedc5b113002b364a9f5d89def2764dc42f9c3bbcf4fb49759ce9`, the value in the package's `checksums.json`); `electron.exe` `NotSigned` (`Get-AuthenticodeSignature`); its fuse wire read from the file: `RunAsNode` on and every fuse at the default listed on Electron's Fuses page (read 2026-12-03; linked in the References of `../../js-runtime/v8-object-and-value-representation-deep-dive.md`); `process.versions`: electron 45.6.0, node 24.23.0, v8 15.6.75.63-electron.46fec525e2404bf6; run as Node with `ELECTRON_RUN_AS_NODE=1`, called directly, on the Windows copies of the scripts (method in `../../js-runtime/v8-compiler-pipeline-deep-dive.md` §6.5), once per script (three times where the 2026-12-02 run repeated one), while other jobs ran on the machine; no timing script; outputs and run log in [`research/js-runtime/v8-windows-lab-2026-12/electron-runs/`](../../../research/js-runtime/v8-windows-lab-2026-12/electron-runs/README.md). [^lab-windows-electron]
- [Command-line API: UV_THREADPOOL_SIZE, --enable-source-maps, --no-async-context-frame, --inspect](https://nodejs.org/docs/latest-v24.x/api/cli.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, threadpool-saturation, async-hook-per-resource, source-maps-on-hot-stacks; Lookup notes. [^node-cli]
- [Thread pool work scheduling](https://docs.libuv.org/en/v1.x/threadpool.html) — libuv project, v1.x, living. Rank 1. Backs: Catalog, threadpool-saturation; Lookup notes. [^libuv-tp]
- [DNS: Implementation considerations](https://nodejs.org/docs/latest-v24.x/api/dns.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, threadpool-saturation; Lookup notes, corrections. [^node-dns]
- [Zlib: Threadpool usage and performance considerations](https://nodejs.org/docs/latest-v24.x/api/zlib.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, threadpool-saturation. [^node-zlib]
- [Don't Block the Event Loop (or the Worker Pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) — Node.js project, living. Rank 1. Backs: Catalog, threadpool-saturation. [^node-dontblock]
- [The Node.js Event Loop, Timers, and process.nextTick()](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick) — Node.js project, living. Rank 1. Backs: Catalog, microtask-starvation. [^node-loop-guide]
- [Process: process.nextTick and queueMicrotask](https://nodejs.org/docs/latest-v24.x/api/process.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, microtask-starvation; Lookup notes. [^node-process]
- [Performance measurement APIs](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, microtask-starvation check; Lookup notes. [^node-perf]
- [Async hooks](https://nodejs.org/docs/latest-v24.x/api/async_hooks.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, async-hook-per-resource. [^node-asynchooks]
- [Asynchronous context tracking](https://nodejs.org/docs/latest-v24.x/api/async_context.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, async-hook-per-resource. [^node-alsctx]
- [Buffer](https://nodejs.org/docs/latest-v24.x/api/buffer.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, retained-buffer-view; Lookup notes. [^node-buffer]
- [Worker threads: port.postMessage and transferring Buffers](https://nodejs.org/docs/latest-v24.x/api/worker_threads.html) — Node.js project, v24.22.3. Rank 1. Backs: Catalog, worker-message-copy. [^node-worker]
- [Stream](https://nodejs.org/docs/latest-v24.x/api/stream.html) — Node.js project, v24.22.3. Rank 1. Backs: Lookup notes, existing classes. [^node-stream]
- [File system](https://nodejs.org/docs/latest-v24.x/api/fs.html) — Node.js project, v24.22.3. Rank 1. Backs: Lookup notes. [^node-fs]
- [Modules: CommonJS modules, Caching](https://nodejs.org/docs/latest-v24.x/api/modules.html) — Node.js project, v24.22.3. Rank 1. Backs: Lookup notes, existing classes. [^node-modules]
- [Modules: ECMAScript modules, URLs](https://nodejs.org/docs/latest-v24.x/api/esm.html) — Node.js project, v24.22.3. Rank 1. Backs: Lookup notes, existing classes. [^node-esm]
- [lib/internal/timers.js](https://github.com/nodejs/node/blob/v24.x/lib/internal/timers.js) — Node.js project source, v24.x branch. Rank 1. Backs: Lookup notes, corrections. [^node-timers-src]

## Related
- [../../js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md](../../js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md) — which of the rules measured on V8 also hold on SpiderMonkey (Firefox 161) and JavaScriptCore (the macOS framework's shell, Bun, a WebKit page): 33 engine-neutral checks.
- [problem-classes.md](problem-classes.md) — the first catalog; `blocking-in-async`, `concurrency-backpressure` and `allocation-gc` cover the neighbouring Node.js shapes.
- [perf-reviewer-calibration.md](perf-reviewer-calibration.md) — the review agent built on these catalogs, and how it scored.
- [problem-classes-network-and-delivery.md](problem-classes-network-and-delivery.md) — `slow-hash-per-request` and `small-socket-writes`.
- [problem-classes-javascript-engine.md](problem-classes-javascript-engine.md) — V8 compiler and object-shape classes.
- [../../javascript/node/node-services-deep-dive.md](../../javascript/node/node-services-deep-dive.md) — the runtime model and a thread-pool measurement.
- [../../javascript/node/data-wrangling-deep-dive.md](../../javascript/node/data-wrangling-deep-dive.md) — streams, backpressure and `pipeline`.
- [../../js-runtime/worker-thread-pools.md](../../js-runtime/worker-thread-pools.md) — sizing worker-thread pools in CPU-limited containers.
- [../../js-runtime/node-worker-default-heap-limit.md](../../js-runtime/node-worker-default-heap-limit.md) — the default heap limit of worker threads.
- [../../concurrency/blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md) — why blocking work stalls an event loop.
- [../../js-runtime/v8-memory-and-startup-deep-dive.md](../../js-runtime/v8-memory-and-startup-deep-dive.md) — V8 heap and start-up internals.
