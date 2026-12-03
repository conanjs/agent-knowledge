<!-- Part of deep dive B (downloads-and-the-main-thread-deep-dive.md), area download-server (W4): Node.js, Bun and Deno.
     Numbers: Phase 2 pass of 2026-12-03 01:10–01:29 (download-server/out/), 3 runs per case unless stated, one run at a time. -->

## 1. Mental model

### Node.js, Bun and Deno: the verdict on "downloading needs no worker"

The hypothesis says: a pure HTTP (Hypertext Transfer Protocol) download does not occupy the main JavaScript thread, because the network work, including TLS (Transport Layer Security) decryption for HTTPS, happens in background threads. The lab split it into two claims and got two different answers.

| Claim | Node.js 24.22.1 | Bun 1.4.5 | Deno 2.9.8 |
|---|---|---|---|
| "Streaming a download never stalls the main thread for long" | Holds: largest gap 6.9–19.6 ms over 1 GiB (gibibyte), with or without TLS ✅[^ds-lab] | Holds: 4.5–21.6 ms ✅[^ds-lab] | Holds for timers: 5.4–11.7 ms, plus 40–45 ms once at the first HTTPS request ✅[^ds-lab]; but other sockets wait up to 39–109 ms (see §3) ✅[^ds-lab] |
| "The network work runs on background threads, not the main thread" | False: the main thread reads the socket, parses HTTP and decrypts TLS ✅[^ds-libuv-design] ✅[^ds-node-tls] | True for `fetch` (a thread named "HTTP Client") ✅[^ds-bun-httpthread]; false for `node:http` ✅[^ds-bun-httpclient] | False: one thread runs JavaScript and all network work ✅[^ds-deno-tokio] |
| "So no worker is needed" | True for streaming; false when the code buffers, decodes or parses the whole body at the end | Mostly true: only the parse stays on the main thread | Same as Node.js |

The long stalls come from one-off work after the last byte, not from the download: joining and copying a 256 MiB (mebibyte) body cost Node.js 88–108 ms, `json()` of 100 MB (megabytes) cost 239–452 ms across the three runtimes, and decoding 256 MiB of binary data as text cost 2,927–2,956 ms ✅[^ds-lab].

### The loading dock and the clerk

**Analogy:** the operating system's network stack is a loading dock. Parcels (packets) arrive and wait in a bin (the socket's receive buffer) without anyone from the office. The main JavaScript thread is the only clerk at the counter. In Node.js and Deno the same clerk walks to the dock, opens each box (TLS), reads the label (HTTP) and puts the contents on the counter (a chunk for your code). Each trip is short, so customers (other callbacks) never wait long, but the clerk is rarely idle. In Bun, `fetch` has a second clerk ("HTTP Client") who unpacks everything and hands over a full box or a stack of boxes.

**Artifact:** CPU (central processing unit) time per thread during `fetch` + `arrayBuffer()` of 256 MiB, one Phase 2 run each (`out/bun-fetch-ab-256m-3.out`, `deno-…-2.out`, `node-…-2.out`) ✅[^ds-lab]:
```text
Bun:     "threads":{"mainThreadMs":0,"otherThreadsMs":70,"byName":{"HTTP Client":70}}
Deno:    "threads":{"mainThreadMs":100,"otherThreadsMs":0,"byName":{}}
Node.js: "threads":{"mainThreadMs":270,"otherThreadsMs":130,"byName":{"V8Worker":130}}
```
That the kernel fills the receive buffer without any thread of the process is the usual model of Linux networking ⚠️ unverified in this lab (not traced); see [io-multiplexing-epoll-io-uring.md](../../linux/networking/io-multiplexing-epoll-io-uring.md).

### Busy is not blocked: four kinds of main-thread cost

| Kind | What it looks like | Example from the lab |
|---|---|---|
| (a) One long stall | One heartbeat gap the size of the work | `json()` of 100 MB: one gap of 407–452 ms in Node.js ✅[^ds-lab] |
| (b) Many short slices | ELU (event-loop utilization) near 1, small gaps; other requests barely delayed | Node.js `node:http` 1 GiB: ELU 0.967–0.983, largest gap 6.9–13.1 ms ✅[^ds-lab] |
| (c) Garbage-collection (GC) pauses | Short pauses while streaming; longer ones only with a big object graph | Node.js streaming: GC pauses ≤ 3.7 ms; during `json()`: up to 23.1 ms ✅[^ds-lab] |
| (d) One-off work at the end | A gap right before the body promise resolves | Node.js `arrayBuffer()` 256 MiB: 88–108 ms ✅[^ds-lab] |

## 2. Concept architecture

### Who does what during a download

Which thread runs each step, from source at the pinned tags; the thread architecture of Bun and Deno as a whole is in deep dive A (`bun-deno` part).

| Step | Node.js `node:http` | Node.js `fetch` (undici) | Bun `fetch` | Bun `node:http` | Deno `fetch` and `node:http` |
|---|---|---|---|---|---|
| Wait for "readable" (epoll/kqueue) | main ✅[^ds-libuv-design] | main | HTTP Client ✅[^ds-bun-httpctx] | main ✅[^ds-bun-httpclient] | main ✅[^ds-deno-tokio] |
| `read()` from the socket | main, 64 KiB (kibibyte) per read ✅[^ds-libuv-stream] | main | HTTP Client, 512 KiB buffer ✅[^ds-bun-recvbuf] | main, 512 KiB buffer | main, ≤ 64 KiB ✅[^ds-deno-streams] |
| TLS decryption | main, OpenSSL ✅[^ds-node-tls] | main | HTTP Client, BoringSSL ✅[^ds-bun-usockets] | main ✅[^ds-bun-usockets] | main, rustls ✅[^ds-deno-proxy] |
| HTTP parsing | main, native llhttp ✅[^ds-node-httpclient] | main, llhttp in WebAssembly ✅[^ds-undici-h1] | HTTP Client, picohttp ✅[^ds-bun-picohttp] | main, llhttp | main, hyper / llhttp op ✅[^ds-deno-fetch] ✅[^ds-deno-nodehttp] |
| gzip decoding | — | libuv thread pool ✅[^ds-node-zlib] | HTTP Client ✅[^ds-bun-httpctx] | — | main ✅[^ds-deno-fetch] |
| Writing to a file | libuv thread pool ✅[^ds-node-cli] | pool | — | — | Tokio blocking pool (deep dive A) |
| Body assembly for `arrayBuffer()` | your code | main: two whole-body copies ✅[^ds-undici-body] | HTTP Client buffer, adopted without a copy ✅[^ds-bun-blob] | your code | one op, one growing buffer ✅[^ds-deno-streams] |
| `JSON.parse` for `json()` | your code | main | main ✅[^ds-bun-json] | your code | main ✅[^ds-deno-body] |

Cells without their own footnote follow from the sources of the cells beside them; the per-thread CPU of §4 confirms each column ✅[^ds-lab]. Only DNS (domain name system) resolution leaves Deno's main thread: hyper-util runs `getaddrinfo` on Tokio's blocking pool ✅[^ds-hyperutil].

### Thread names to look for

Names as Linux shows them in `/proc/self/task/*/stat`, with the CPU time measured during the Phase 2 runs ✅[^ds-lab]:

| Runtime | Thread | Did what in the download lab |
|---|---|---|
| Node.js | main (`node`) | socket reads, TLS, parsing, copies, your callbacks |
| Node.js | `libuv-worker` | gzip inflation (120 ms per 100 MB), file writes (520–580 ms per 1 GiB) |
| Node.js | `V8Worker` | concurrent GC work (160–310 ms per 1 GiB streamed) |
| Node.js | `WorkerThread` | a `worker_threads` worker |
| Bun | `HTTP Client` | everything of `fetch` up to the buffered bytes (120–160 ms per 1 GiB) |
| Bun | `HeapHelper`, `JITWorker` | GC marking, compilation |
| Deno | main (`deno`) | everything of `fetch` and `node:http` |
| Deno | `V8 DefaultWorke`, `worker-1` | background GC and compilation; a worker |

## 3. How it works

### Node.js: one read, from epoll to a `'data'` event

1. **The kernel** reports the socket readable to libuv's poller, on the loop thread. libuv's design notes: "libuv uses a thread pool to make asynchronous file I/O operations possible, but network I/O is **always** performed in a single thread, each loop's thread." ✅[^ds-libuv-design]
2. **libuv** reads up to 32 times per readable event, each into a buffer it asks for with a suggested size of 64 KiB: `count = 32;` and `stream->alloc_cb((uv_handle_t*)stream, 64 * 1024, &buf);` ✅[^ds-libuv-stream]. The bytes move from the kernel into that buffer inside `read()`, on the main thread.
3. **Node.js** gives each read a slice of a 64 KiB slab (`static constexpr size_t kSlabSize = 64 * 1024;`) and calls JavaScript once per read: `stream->CallJSOnreadMethod(nread, ab, offset);` ✅[^ds-node-slab] ✅[^ds-node-streambase].
4. **With TLS,** the read callback first runs OpenSSL: `read = SSL_read(ssl_.get(), out, sizeof(out));`, 16 KiB at a time (`kClearOutChunkSize = 16384`) ✅[^ds-node-tls]. The lab saw the 16 KiB pieces: 1 GiB arrived as 65,537 chunks of 16 KiB instead of about 16,400 of 64 KiB, and the main thread used 620–680 ms of CPU instead of 410–480 ms ✅[^ds-lab].
5. **The HTTP client** parses each chunk from JavaScript (`const ret = parser.execute(d);`) ✅[^ds-node-httpclient]; the parser copies each body piece into a new `Buffer` before your `'data'` handler sees it: `Buffer::Copy(env, at, length)` ✅[^ds-node-httpparser].

### Node.js `fetch` (undici): the copies

- **Parsing:** undici runs llhttp compiled to WebAssembly on the main thread and copies each socket chunk into WebAssembly memory first: `new Uint8Array(llhttp.memory.buffer, currentBufferPtr, currentBufferSize).set(chunk)` ✅[^ds-undici-h1].
- **Per chunk:** each body chunk is copied once more into the web stream: `const buffer = new Uint8Array(bytes)` ✅[^ds-undici-fetch].
- **At the end of `arrayBuffer()`:** the chunks are joined once (`successSteps(Buffer.concat(bytes, byteLength))`), then copied again (`return new Uint8Array(bytes).buffer`) ✅[^ds-undici-body]. Both run on the main thread after the last byte; §4 measures them.
- **gzip:** undici pipes the body through a `zlib` stream (`decoders.push(zlib.createGunzip({`) ✅[^ds-undici-fetch], whose work Node.js schedules on the libuv pool (`ScheduleWork();` → `uv_queue_work(`) ✅[^ds-node-zlib]. The main thread still handles every output chunk: 15.4–15.5 KiB on average in the lab ✅[^ds-lab].

### Node.js: what goes to the thread pool

The Node.js docs list the APIs (application programming interfaces) that use the pool: "Node.js APIs that use the threadpool are:" all `fs` APIs except watchers and the synchronous ones, some crypto, `dns.lookup()` and the asynchronous `zlib` APIs ✅[^ds-node-cli]. Sockets are not in the list. In the lab, writing 1 GiB with `stream.pipeline(res, fs.createWriteStream(…))` put 520–580 ms on `libuv-worker` threads and lowered ELU to 0.668–0.694 ✅[^ds-lab]. The pool and its four-thread default are covered in [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md) (`JN-E1`).

### Bun `fetch`: the HTTP Client thread

1. The first `fetch()` starts a thread named "HTTP Client": `Output::Source::configure_named_thread(bun_core::zstr!("HTTP Client"));` ✅[^ds-bun-httpthread]. Its sockets live on that thread's own loop: `.init(http::http_thread().uws_loop(), None, owner_ptr);` ✅[^ds-bun-httpctx].
2. On that thread, uSockets reads into a 512 KiB buffer (`#define LIBUS_RECV_BUFFER_LENGTH 524288`) ✅[^ds-bun-recvbuf], BoringSSL decrypts ("us_internal_ssl_on_data decrypts then re-enters us_dispatch_data with plaintext.") ✅[^ds-bun-usockets], picohttp parses ✅[^ds-bun-picohttp] and gzip, deflate, brotli or zstd are decoded (`.decompress_bytes(incoming_data, true, usize::MAX)?;`) ✅[^ds-bun-httpctx].
3. The decoded bytes are appended to a per-request buffer, and one task is posted to the JavaScript thread: the handler is marked "Called from HTTP thread. Handles HTTP events received from socket." ✅[^ds-bun-tasklet].
4. `arrayBuffer()` takes over that buffer (`core::mem::take(&mut self.scheduled_response_buffer.list);`) and wraps it as an `ArrayBuffer` without copying it ✅[^ds-bun-blob]. A body reader gets whatever has built up; receiving pauses at 256 KiB buffered (`BODY_HIGH_WATER_MARK: usize = 256 * 1024`) ✅[^ds-bun-signals].
5. `json()` still parses on the JavaScript thread: `JSValue result = JSONParseWithException(globalObject, str);` ✅[^ds-bun-json].

### Bun `node:http` and `node:https`: on the JavaScript thread

Bun's `node:http` client is not built on `fetch`. Its header says it is "built on top of node:net / node:tls sockets and the llhttp HTTPParser binding" ✅[^ds-bun-httpclient], so socket reads, TLS and parsing run on the main thread's loop. The lab agrees: 1 GiB through `node:http` used 240–270 ms of main-thread CPU and no "HTTP Client" time, with chunks of about 510 KiB; through `node:https`, 430–450 ms ✅[^ds-lab].

### Deno: one thread runs it all

1. Deno's event loop is a current-thread Tokio runtime: `tokio::runtime::Builder::new_current_thread()`, and its comment says "JS/V8 always runs on the thread that calls `block_on`" ✅[^ds-deno-tokio].
2. `fetch` is an async op on that runtime (`pub async fn op_fetch_send(`), using a hyper client built with `HyperClientBuilder::new(TokioExecutor::new())` ✅[^ds-deno-fetch]. hyper-util spawns the connection task onto the same runtime (`tokio::spawn(fut);`) ✅[^ds-hyperutil]. TLS is rustls (`use tokio_rustls::TlsConnector;`) ✅[^ds-deno-proxy]; gzip is decoded inside the body reader (`DecodeKind::Gzip => box_reader_body(GzipDecoder::new(reader)),`) ✅[^ds-deno-fetch].
3. `arrayBuffer()`, `text()` and `json()` read the whole body in one op ("fast path, read whole body in a single op call") into a buffer that starts at 64 KiB and grows ✅[^ds-deno-streams]. Socket reads happen between JavaScript turns, so the heartbeat keeps running: largest gap 8.5–11.6 ms for 256 MiB ✅[^ds-lab].
4. `json()` decodes and parses on the JavaScript thread: `return JSONParse(chunkToString(bytes));` ✅[^ds-deno-body]. Deno's `node:http` client is `node:net` plus a native llhttp op: `this.onSocket(net.createConnection(opts));` ✅[^ds-deno-nodehttp].

### Deno: other sockets wait while one socket is always ready

Tokio's scheduler checks for new I/O events only every few task polls. Its documentation: "Sets the number of scheduler ticks after which the scheduler will poll for external events (timers, I/O, and so on)." and "By default, the event interval is `61` for all scheduler types." ✅[^ds-tokio-builder]. Deno passes 61 and lets an environment variable override it: `.event_interval(tokio_env("DENO_TOKIO_EVENT_INTERVAL", event_interval))` ✅[^ds-deno-tokio].

During a full-speed `node:http` download in Deno, the cheap endpoint of the same process waited up to 39–44 ms (median 1.9–33.8 ms), while the timer heartbeat's largest gap was 5.4–5.8 ms ✅[^ds-lab]. With `DENO_TOKIO_EVENT_INTERVAL=1` the cheap endpoint's worst wait fell to 3.6–5.2 ms at the same throughput (2,561–2,711 MB/s against 2,719–2,876 MB/s) ✅[^ds-lab]. So the delay comes from how often the runtime looks for new socket events, not from one long JavaScript task. Why Deno's timers, which are Tokio sleeps (deep dive A, `bun-deno` part), kept firing while the socket events waited is ⚠️ unverified (the scheduler path was not traced). The variable is not listed in `deno --help` (2.9.8) ✅[^ds-lab].

## 4. Worked examples

### The lab in one paragraph

Each case is one container with three processes: a data server (Node.js 24.22.1) that serves N bytes, a 100 MB JSON (JavaScript Object Notation) file or its 18 MB gzip form over plain HTTP or HTTPS, optionally at 50 MB/s; a pinger (Node.js) that calls `GET /ping` on the measured process every 10 ms; and the measured client, the same script in Node.js, Bun and Deno ✅[^ds-lab]. The client records the 1 ms heartbeat (largest gap, 99th-percentile (p99) gap, long gaps), ELU and `monitorEventLoopDelay` where they work, GC entries, peak memory, CPU per thread, and its cheap endpoint's latency. The servers are separate processes, so their work never lands on the measured loop. Scripts: `research/javascript/event-loop-blocking/download-server/` (`client.mjs`, `server.mjs`, `pinger.mjs`, `pass.sh`).

### Calibration: what each method reports for a known block

Busy-wait blocks inside the client, 3 runs per runtime; one-minute load 1.9–3.0 ✅[^ds-lab]:

| Block | Heartbeat gap: Node.js / Bun / Deno (ms) | Pinger's worst wait: Node.js / Bun / Deno (ms) |
|---|---|---|
| 5 ms | 7.2–8.1 / 5.2–8.0 / 6.0–9.6 | below 15 in all runs |
| 20 ms | 20.4–23.2 / 20.3–21.5 / 21.7–23.2 | 17.3–19.4 (2 of 3) / 17.0–20.0 (2 of 3) / 15.1–21.2 (2 of 3) |
| 50 ms | 50.4–52.9 / 50.2–54.7 / 50.2–50.4 | 42.0–50.6 / 42.6–47.3 / 45.7–47.9 |
| 100 ms | 100.2–105.4 / 100.2–101.2 / 100.3–105.6 | 95.5–99.6 / 92.1–96.2 / 96.4–101.3 |
| 250 ms | 250.3–252.3 / 250.1–251.2 / 250.2–255.4 | 247.6–249.5 / 241.4–247.1 / 247.0–249.3 |

The pinger reads a little less than the block because a request that arrives partway through waits only for the rest. Blocks under about 5 ms are below the containers' 3 ms heartbeat floor (deep dive A). `monitorEventLoopDelay` agreed in Node.js (max 259.1–261.8 ms) and Bun (241.5–249.8 ms) but not in Deno (6.5–100.3 ms; deep dive A explains why) ✅[^ds-lab].

### Streaming 1 GiB: busy, not blocked

Unlimited loopback, chunks discarded; one-minute load 2.1–3.8 over these 3-run cases ✅[^ds-lab]:

| Runtime, API | MB/s | Largest gap (ms) | p99 gap (ms) | Cheap endpoint worst (ms) | Main-thread CPU / window (ms) | Other threads (ms) |
|---|---|---|---|---|---|---|
| Node.js `node:http` | 2,114–2,475 | 6.9–13.1 | 3.1–6.8 | 4.0–6.6 | 410–480 / 434–508 | V8Worker 160–180 |
| Node.js `fetch` reader | 1,838–1,921 | 15.0–19.6 | 3.7–4.2 | 4.1–7.7 | 480–560 / 559–584 | V8Worker 270–310 |
| Node.js `node:https` | 1,522–1,639 | 13.2–16.1 | 3.6–4.2 | 4.0–7.3 | 620–680 / 655–706 | V8Worker 190–200 |
| Node.js `node:http` → file | 867–881 | 5.2–6.1 | 3.6–3.8 | 1.8–4.2 | 800–860 / 1,219–1,238 | libuv-worker 520–580 |
| Node.js `node:http` + SHA-256 per chunk | 1,232–1,268 | 4.6–8.3 | 2.9–3.8 | 5.7–9.5 | 820–860 / 847–871 | V8Worker 170–190 |
| Bun `fetch` reader | 2,835–3,606 | 4.5–4.9 | 2.4–3.8 | 0.8–3.4 | 110–140 / 298–379 | HTTP Client 120–160 |
| Bun `node:http` | 3,423–3,970 | 12.0–15.7 | 5.4–11.4 | 4.2–19.0 | 240–270 / 271–314 | none for the network |
| Bun `node:https` | 2,211–2,335 | 13.0–21.6 | 3.9–8.2 | 6.9–16.1 | 430–450 / 460–486 | none for the network |
| Deno `fetch` reader | 3,698–4,510 | 9.3–11.7 | 2.9–6.1 | 5.2–6.0 | 220–270 / 238–290 | V8 DefaultWorke 120–130 |
| Deno `node:http` | 2,719–2,876 | 5.4–5.8 | 2.7–4.1 | **39.0–44.0** | 350–390 / 373–395 | V8 DefaultWorke 70–80 |
| Deno `node:https` | 1,384–1,506 | 39.8–44.6 (at the start) | 3.3–4.9 | **74.1–108.5** | 690–760 / 713–776 | V8 DefaultWorke 100–120 |

Node.js ELU was 0.967–0.983 for `node:http`, 0.969–0.983 for the `fetch` reader and 0.976–0.987 for `node:https`: the main thread was busy almost all the time, in slices of a few milliseconds ✅[^ds-lab]. Node.js GC entries while streaming: total 23.2–31.1 ms, longest 1.3–2.2 ms per 1 GiB (`node:http`); longest 3.7 ms over all streaming cases ✅[^ds-lab].

### gzip: which thread inflates

100 MB of JSON sent as 18,129,238 bytes of gzip and read with a body reader; one-minute load 2.4–3.0 ✅[^ds-lab]:

| Runtime | MB/s (decoded) | Largest gap (ms) | Chunks reaching JavaScript | Where the CPU went (ms) |
|---|---|---|---|---|
| Node.js | 261–269 | 15.2–16.6 | 15.4–15.5 KiB on average | main 180–190, libuv-worker 120 |
| Bun | 603–663 | 4.3–5.2 | 64.1 KiB | main 20, HTTP Client 110–120 |
| Deno | 353–371 | 12.3–16.1 | 4 KiB | main 260–270 |

### A 256 MiB `arrayBuffer()`: where the end-of-body work lands

`fetch` + `arrayBuffer()`, unlimited loopback; one-minute load 2.1–3.6 ✅[^ds-lab]:

| Runtime | Total (ms) | Largest gap (ms) | When | Main-thread CPU (ms) | Peak RSS, resident set size (MB) |
|---|---|---|---|---|---|
| Node.js | 281.5–318.7 | 88.1–107.5 | ends with the body (gap starts at 193–214 ms, body done at 281–318 ms) | 270–300 | 870–883 |
| Node.js over HTTPS | 341.5–424.9 | 60.2–111.2 | same | 330–410 | 924–929 |
| Bun | 91.7–109.0 | 4.4–4.8 | — | 0–20 | 308 |
| Deno | 84.0–111.5 | 8.5–11.6 | — | 80–100 | 334 |

RSS is the memory the process held. The same steps timed alone, with no network (`end-costs.mjs`, 3 runs, load 2.17–2.95) ✅[^ds-lab]:

| Step after the last byte | Node.js (ms) | Bun (ms) | Deno (ms) |
|---|---|---|---|
| `Buffer.concat` of 4,096 × 64 KiB | 36.4–41.7 | 23.5–26.3 | 49.0–49.2 |
| `new Uint8Array(joined).buffer` | 65.4–71.3 | 29.5–33.3 | 49.0–51.5 |
| `TextDecoder` of 100 MB ASCII | 25.6–31.6 | 20.3–42.9 | 11.7–23.7 |
| `TextDecoder` of 64 MiB random bytes | 720.7–739.3 | 574.2–590.9 | 688.2–699.5 |
| `JSON.parse` of 100 MB (388,132 records) | 365.4–406.5 | 205.8–215.4 | 293.1–336.6 |
| `structuredClone` of the parsed array | 746.3–778.8 | 857.6–872.9 | 757.0–864.9 |

Node.js's two copies add up to 102–113 ms, which matches the 88–108 ms gap at the end of its `arrayBuffer()`; Bun and Deno do neither copy on the main thread (§3).

### 100 MB of JSON: the parse is the block

`fetch` + `json()`, and the same body read with `text()` then `JSON.parse` timed alone ✅[^ds-lab]:

| Runtime | `json()` largest gap (ms) | `JSON.parse` alone (ms) | Cheap endpoint worst (ms) | Load |
|---|---|---|---|---|
| Node.js | 407.2–452.3 | 371.6–385.0 | 413.3–445.7 | 2.3–2.9 |
| Bun | 238.7–298.3 | 211.0–231.1 | 231.6–291.7 | 2.2–3.1 (gate not reached in 1 of 3 runs) |
| Deno | 355.6–385.2 | 335.0–337.6 | 355.5–387.0 | 2.4–2.8 |

GC inside that gap: Node.js entries up to 14.7–23.1 ms (total 85–110.5 ms); Deno's `--trace-gc` log showed 10 collections, total 101.6 ms, longest 31 ms (one run); Bun's `BUN_JSC_logGC=1` log showed 2 collections over the whole run, longest 4.4 ms (one run) ✅[^ds-lab].

`text()` alone: 25.8–37.2 ms (Node.js), 4.0–4.4 ms (Bun), 12.4–25.5 ms (Deno) for 100 MB of ASCII. Bun adopted the bytes as a string with 0–10 ms of main-thread CPU ✅[^ds-lab]. Decoding 256 MiB of random bytes with `text()` in Node.js blocked for 2,927.2–2,955.7 ms ✅[^ds-lab].

### At 50 MB/s, a network-like rate

256 MiB at 50 MB/s takes 5.4 s; one-minute load 2.3–3.1 ✅[^ds-lab]:

| Runtime | `fetch` reader: largest gap / cheap endpoint worst (ms) | `fetch` + `arrayBuffer()`: largest gap (ms) |
|---|---|---|
| Node.js | 16.1–16.9 / 5.5–8.9 (ELU 0.165–0.168) | 111.2–127.3, at the end |
| Bun | 7.7–11.4 / 3.3–6.2 | 6.1–9.0 |
| Deno | 8.7–14.5 / 4.1–7.0 | 9.6–14.8 |

A slower link spreads the per-chunk work thin (Node.js ELU fell from about 0.97 to 0.17) but does not shrink the work done after the last byte: Node.js `json()` at 50 MB/s still blocked 422.3–473.3 ms ✅[^ds-lab].

### Worker threads: what moves and what comes back

`worker_threads` in all three runtimes; one-minute load 2.3–3.0 ✅[^ds-lab]:

| Case | Node.js | Bun | Deno |
|---|---|---|---|
| Worker: `fetch` + `arrayBuffer()` 256 MiB, transferred back | gap 6.6–13.7 ms; main CPU 10–20 ms | 4.5–5.2 ms; main 0–10 ms | 40.7–45.7 ms, at the worker's start; main 10–20 ms |
| Worker: `json()`, the object posted back (structured clone) | 373.5–419.8 ms | 180.0–200.3 ms | 443.9–482.1 ms (+ 37.8–44.2 ms at start) |
| Worker: `json()`, a summary posted back | 5.4–7.0 ms; main 10–20 ms | not run | not run |

The worker did not download faster: Node.js 766–919 MB/s in the worker against 842–954 MB/s on the main thread ✅[^ds-lab]. The Node.js docs say workers "do not help much with I/O-intensive work" ✅[^ds-node-workers]; what they move is the per-chunk and end-of-body work. Posting a parsed object back makes the main thread deserialize it, which costs about as much as parsing (§5). Transfer rules: [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md) (`JN-W3`).

### Deno: the event-interval A/B

Deno `node:http`, 1 GiB, cheap endpoint's wait, 3 runs each; one-minute load 2.18–3.83 ✅[^ds-lab]:

| Setting | Median wait (ms) | Worst wait (ms) | Heartbeat largest gap (ms) | MB/s |
|---|---|---|---|---|
| default (61) | 1.9–33.8 | 39.0–44.0 | 5.4–5.8 | 2,719–2,876 |
| `DENO_TOKIO_EVENT_INTERVAL=1` | 1.4–1.5 | 3.6–5.2 | 5.2–8.7 | 2,561–2,711 |
| default, `node:https` | 39.7–54.9 | 74.1–108.5 | 39.8–44.6 (start) | 1,384–1,506 |
| `=1`, `node:https` | 2.1–2.2 | 38.8–44.1 (the start) | 38.0–61.4 (start) | 1,461–1,535 |

### Runnable: which thread did the work

Linux only (it reads `/proc`); runs unchanged in Node.js, Bun and `deno run -A`. Trimmed from `client.mjs`; this form ran once in each runtime on 2026-12-03 (`download-server/snippets/thread-cpu.mjs`):
```js
import fs from 'node:fs';
import process from 'node:process';

function threadCpuMs() {
  const out = {};
  for (const tid of fs.readdirSync('/proc/self/task')) {
    const st = fs.readFileSync(`/proc/self/task/${tid}/stat`, 'utf8');
    const name = tid === String(process.pid) ? 'main JS thread' : st.slice(st.indexOf('(') + 1, st.lastIndexOf(')'));
    const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
    out[name] = (out[name] ?? 0) + (Number(f[11]) + Number(f[12])) * 10; // utime + stime, in 10 ms ticks
  }
  return out;
}

const before = threadCpuMs();
const ab = await (await fetch(process.argv[2])).arrayBuffer();
const after = threadCpuMs();
const delta = Object.entries(after).map(([k, v]) => [k, v - (before[k] ?? 0)]).filter(([, v]) => v > 0);
console.log(ab.byteLength, Object.fromEntries(delta));
```
Its one functional run in Bun printed `268435456 { "main JS thread": 10, "HTTP Client": 30 }`; the measured ranges are in the tables above. The resolution is one clock tick (10 ms), so use downloads of 100 MB or more.

### Runnable: the cheap endpoint's latency, from another process

A timer heartbeat inside the process missed Deno's socket delay (§3); a request from outside does not. Run this in a second process against the app's `/ping` route (`download-server/snippets/ping.mjs`; it ran once against a test app that busy-waits 200 ms per second and reported `{ n: 200, p50: 1.1, max: 200.7 }`):
```js
import http from 'node:http';

const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
const ping = () => new Promise((ok, fail) => {
  http.get({ host: '127.0.0.1', port: process.argv[2], path: '/ping', agent }, (res) => { res.resume(); res.on('end', ok); })
    .on('error', fail);
});
const lat = []; const end = Date.now() + Number(process.argv[3] ?? 3000);
while (Date.now() < end) {
  const t = performance.now();
  try { await ping(); } catch { break; }
  const ms = performance.now() - t; lat.push(ms);
  if (ms < 10) await new Promise((r) => setTimeout(r, 10 - ms));
}
lat.sort((a, b) => a - b);
console.log({ n: lat.length, p50: +lat[lat.length >> 1].toFixed(1), max: +lat.at(-1).toFixed(1) });
agent.destroy();
```

### Runnable: the copies at the end of Node.js `arrayBuffer()`

The two steps undici runs after the last byte, without any network (`download-server/snippets/end-copy.mjs`, trimmed from `end-costs.mjs`; ran once in Node.js 24.22.1):
```js
import { Buffer } from 'node:buffer';

const chunks = Array.from({ length: 4096 }, (_, i) => Buffer.alloc(65536, i & 255)); // 256 MiB in 64 KiB chunks
let t = performance.now();
const joined = Buffer.concat(chunks, 4096 * 65536);
const concatMs = performance.now() - t;
t = performance.now();
const ab = new Uint8Array(joined).buffer;
const copyMs = performance.now() - t;
console.log({ bytes: ab.byteLength, concatMs: Math.round(concatMs), copyMs: Math.round(copyMs) });
```

## 5. Reference & invariants

### Verdict per runtime and body reader

Largest main-thread gap (ms), Phase 2, 3 runs each, one-minute load 1.89–3.83 ✅[^ds-lab]. "Streams" means the code handles each chunk and keeps nothing.

| Body reader | Node.js | Bun | Deno | Cause of the gap |
|---|---|---|---|---|
| Stream, 1 GiB (`node:http` / `fetch` reader) | 6.9–13.1 / 15.0–19.6 | 12.0–15.7 / 4.5–4.9 | 5.4–5.8 / 9.3–11.7 | none; slices (Node.js ELU 0.97–0.98) |
| Stream over TLS, 1 GiB (`node:https`) | 13.2–16.1 | 13.0–21.6 | 39.8–44.6 (start only) | TLS on the main thread, except Bun `fetch` |
| `arrayBuffer()`, 256 MiB | 88.1–107.5 | 4.4–4.8 | 8.5–11.6 | Node.js: concat + copy after the last byte |
| `text()`, 100 MB ASCII | 25.8–37.2 | 4.0–4.4 | 12.4–25.5 | decoding |
| `json()`, 100 MB | 407.2–452.3 | 238.7–298.3 | 355.6–385.2 | `JSON.parse` (+ GC inside it) |
| Worker, bytes transferred back | 6.6–13.7 | 4.5–5.2 | 40.7–45.7 (worker start) | none / starting the worker |
| Worker, parsed object posted back | 373.5–419.8 | 180.0–200.3 | 443.9–482.1 | deserializing the clone |
| Cheap endpoint during a 1 GiB stream (worst wait) | 4.0–6.6 (`node:http`); 4.1–7.7 (`fetch`) | 4.2–19.0 (`node:http`); 0.8–3.4 (`fetch`) | 39.0–44.0 (`node:http`); 5.2–6.0 (`fetch`) | Deno: Tokio event interval (§3) |

### Invariants

- A socket read in Node.js and Deno runs on the main thread; only file work, `zlib` and DNS go to a pool ✅[^ds-libuv-design] ✅[^ds-node-cli] ✅[^ds-hyperutil].
- Bun `fetch` reads, decrypts, parses and decompresses on its "HTTP Client" thread; Bun `node:http`/`node:https` do not ✅[^ds-bun-httpthread] ✅[^ds-bun-httpclient].
- Whatever turns the whole body into one value (`JSON.parse`, text decoding, the copies of undici's `arrayBuffer()`, structured-clone deserialization) runs on the thread that asked for it, in one piece ✅[^ds-undici-body] ✅[^ds-bun-json] ✅[^ds-deno-body].
- Its cost grows with the body size and does not depend on the link speed (§4, 50 MB/s) ✅[^ds-lab].
- Chunk sizes seen by JavaScript: Node.js 64 KiB (`node:http`), 16 KiB over TLS, 15.5 KiB after gzip; Bun `fetch` 64 KiB, Bun `node:http` 510 KiB; Deno 58–64 KiB, 4 KiB after gzip ✅[^ds-lab].

## 6. Trade-offs, pitfalls & misconceptions

### "Async means it runs off the main thread"

Only for some work. In Node.js and Deno, an asynchronous socket read is non-blocking, not off-thread: the read itself, TLS and parsing run on the main thread between your callbacks ✅[^ds-libuv-design] ✅[^ds-deno-tokio]. File writes, `zlib` and Bun's `fetch` are the parts that really run elsewhere ✅[^ds-node-cli] ✅[^ds-bun-httpthread].

### ELU near 1 is not a block

Node.js streaming 1 GiB reached ELU 0.967–0.983 with a largest gap of 6.9–13.1 ms and a cheap endpoint never slower than 6.6 ms ✅[^ds-lab]. ELU says how busy the loop is, not how long anything waited. Report both, and add a latency taken from outside the process.

### A timer heartbeat can miss socket delays

In Deno, the heartbeat showed 5.4–5.8 ms while a cheap HTTP request to the same process waited 39–44 ms ✅[^ds-lab]. Measure the latency of a real request too (§4, `ping.mjs`).

### Read a probe only after one more timer turn

A heartbeat records a gap only when its next tick runs. A block that ends right before the code reads the probe, in the same task, is lost. Preliminary (Phase 1, one run, one-minute load 4.62): Node.js `fetch` + `json()` showed a largest gap of 16.15 ms while the pinger waited 631.2 ms ✅[^ds-prelim]. Wait one timer turn (`await new Promise((r) => setTimeout(r, 2))`) or count the open gap at stop; the shared probe now does the second (`openGapMs`) ✅[^ds-lab].

### `text()` on binary data

Every invalid UTF-8 byte becomes a replacement character, and decoding is 20 to 90 times slower per byte: 64 MiB of random bytes took 574–739 ms against 12–43 ms for 100 MB of ASCII (§4) ✅[^ds-lab]. Use `arrayBuffer()` or a reader for binary data.

### Node.js `fetch().arrayBuffer()` holds about three times the body

For 256 MiB, peak RSS was 870–883 MB in Node.js against 308 MB in Bun and 334 MB in Deno ✅[^ds-lab]: the chunks, the joined `Buffer` and the final copy live at the same time (§3). For large bodies, stream to a file or a reader; joining once is covered in [nodejs-streams-buffers-and-io.md](../../javascript/best-practices/nodejs-streams-buffers-and-io.md) (`JN-S3`).

### Posting a parsed object back from a worker

It moves the parse but brings back a deserialization of similar cost: 373.5–419.8 ms on Node.js's main thread for 388,132 records ✅[^ds-lab]. Post a summary, transfer bytes, or keep the object in the worker.

### One-off costs at the start in Deno

The first HTTPS request blocked the main thread 39.8–44.6 ms (`node:https`) and 40.9–44.0 ms (`fetch`) at the start of the download, in every run; starting a worker blocked it 37.8–45.7 ms ✅[^ds-lab]. The cause of the HTTPS one (handshake or certificate loading) is ⚠️ unverified: no profile was taken.

### A slow link does not remove the end-of-body costs

At 50 MB/s the per-chunk slices nearly vanish (ELU 0.17), but Node.js `json()` still blocked 422.3–473.3 ms and `arrayBuffer()` 111.2–127.3 ms at the end ✅[^ds-lab].

### Deno gzip arrives in 4 KiB chunks

100 MB of decoded JSON reached a Deno body reader as about 24,500 reads of 4 KiB, all decoded on the main thread (260–270 ms of CPU) ✅[^ds-lab]. In Bun the same body arrived in 64.1 KiB chunks with 20 ms on the main thread.

## References (part)

- [libuv design overview (v1.52.1)](https://github.com/libuv/libuv/blob/v1.52.1/docs/src/design.rst) — libuv project, 2026. Rank 1. Backs: §1, §2, §3, §5, §6: sockets polled with epoll/kqueue; "network I/O is **always** performed in a single thread, each loop's thread" (L140–141); file I/O on the pool (L151–152). [^ds-libuv-design]
- [libuv `src/unix/stream.c` (v1.52.1), `uv__read`](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/stream.c#L1024-L1049) — libuv project, 2026. Rank 1. Backs: §2, §3: `count = 32;`, 64 KiB suggested read size. [^ds-libuv-stream]
- [Node.js `src/env.cc` and `src/env.h` (v24.22.1), `StreamReadSlab`](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc#L804-L872) — Node.js project, 2026. Rank 1. Backs: §3: 64 KiB read slab (`env.h` L296). [^ds-node-slab]
- [Node.js `src/stream_base.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/stream_base.cc#L720-L760) — Node.js project, 2026. Rank 1. Backs: §3: one JavaScript call per read. [^ds-node-streambase]
- [Node.js `lib/_http_client.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/_http_client.js#L807-L814) — Node.js project, 2026. Rank 1. Backs: §2, §3: `parser.execute(d)` per socket chunk. [^ds-node-httpclient]
- [Node.js `src/node_http_parser.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_http_parser.cc#L517-L531) — Node.js project, 2026. Rank 1. Backs: §3: `Buffer::Copy` per body piece. [^ds-node-httpparser]
- [Node.js `src/crypto/crypto_tls.cc` (v24.22.1), `TLSWrap::ClearOut`](https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_tls.cc#L857-L878) — Node.js project, 2026. Rank 1. Backs: §1, §2, §3: `SSL_read` in the read path, 16 KiB pieces (`crypto_tls.h` L165). [^ds-node-tls]
- [Node.js `src/node_zlib.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_zlib.cc#L554-L594) — Node.js project, 2026. Rank 1. Backs: §2, §3: asynchronous `zlib` writes scheduled on the pool (`threadpoolwork-inl.h` L37 `uv_queue_work`). [^ds-node-zlib]
- [Node.js command-line API, `UV_THREADPOOL_SIZE` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md#L4138-L4151) — Node.js project, 2026. Rank 1. Backs: §2, §3, §5, §6: the APIs that use the pool. [^ds-node-cli]
- [Node.js worker threads (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/worker_threads.md#L31-L33) — Node.js project, 2026. Rank 1. Backs: §4: workers "do not help much with I/O-intensive work". [^ds-node-workers]
- [undici `lib/dispatcher/client-h1.js` (bundled in Node.js v24.22.1, undici 7.30.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/dispatcher/client-h1.js#L67-L336) — Node.js project, 2026. Rank 1. Backs: §2, §3: llhttp in WebAssembly; copy into WebAssembly memory. [^ds-undici-h1]
- [undici `lib/web/fetch/index.js` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/index.js#L2094) — Node.js project, 2026. Rank 1. Backs: §3: per-chunk `new Uint8Array(bytes)`; gzip through `zlib.createGunzip` (L2243–2282). [^ds-undici-fetch]
- [undici `lib/web/fetch/util.js` and `body.js` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/util.js#L988-L998) — Node.js project, 2026. Rank 1. Backs: §2, §3, §5: `Buffer.concat` then `new Uint8Array(bytes).buffer` (`body.js` L329–331). [^ds-undici-body]
- [Bun `src/http/HTTPThread.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPThread.rs#L1240-L1270) — Oven, 2026. Rank 1. Backs: §1, §3, §5, §6: the "HTTP Client" thread. [^ds-bun-httpthread]
- [Bun `src/http/HTTPContext.rs` and `src/http/lib.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPContext.rs#L597) — Oven, 2026. Rank 1. Backs: §2, §3: `fetch` sockets on the HTTP thread's loop; decompression there (`lib.rs` L4757). [^ds-bun-httpctx]
- [Bun `packages/bun-usockets/src/libusockets.h` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/packages/bun-usockets/src/libusockets.h#L95) — Oven, 2026. Rank 1. Backs: §2, §3: 512 KiB receive buffer. [^ds-bun-recvbuf]
- [Bun `packages/bun-usockets/src/crypto/openssl.c` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/packages/bun-usockets/src/crypto/openssl.c#L54-L57) — Oven, 2026. Rank 1. Backs: §2, §3: TLS decrypted on the loop that owns the socket. [^ds-bun-usockets]
- [Bun `src/http/lib.rs` (bun-v1.4.5), response parsing](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/lib.rs#L3826) — Oven, 2026. Rank 1. Backs: §2, §3: picohttp. [^ds-bun-picohttp]
- [Bun `src/runtime/webcore/fetch/FetchTasklet.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/fetch/FetchTasklet.rs#L2552-L2700) — Oven, 2026. Rank 1. Backs: §3: the HTTP thread buffers the body and posts a task. [^ds-bun-tasklet]
- [Bun `src/runtime/webcore/Blob.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/Blob.rs#L6287-L6289) — Oven, 2026. Rank 1. Backs: §2, §3: `arrayBuffer()` adopts the buffer (`FetchTasklet.rs` L885). [^ds-bun-blob]
- [Bun `src/http/Signals.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/Signals.rs#L17) — Oven, 2026. Rank 1. Backs: §3: 256 KiB high-water mark. [^ds-bun-signals]
- [Bun `src/jsc/bindings/bindings.cpp` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/bindings.cpp#L2750) — Oven, 2026. Rank 1. Backs: §2, §3, §5: `json()` parses on the JavaScript thread. [^ds-bun-json]
- [Bun `src/js/node/_http_client.ts` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/_http_client.ts#L2-L3) — Oven, 2026. Rank 1. Backs: §1, §2, §3, §5: `node:http` on `node:net`/`node:tls`. [^ds-bun-httpclient]
- [Deno `runtime/tokio_util.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs#L11-L42) — Deno authors, 2026. Rank 1. Backs: §1, §2, §3, §6: current-thread runtime; event interval 61 and `DENO_TOKIO_EVENT_INTERVAL`. [^ds-deno-tokio]
- [Deno `ext/fetch/lib.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/lib.rs#L625) — Deno authors, 2026. Rank 1. Backs: §2, §3: `op_fetch_send`; hyper client (L1095); gzip decoder (L1367). [^ds-deno-fetch]
- [hyper-util `src/rt/tokio.rs` and `src/client/legacy/connect/dns.rs` (v0.1.21)](https://github.com/hyperium/hyper-util/blob/v0.1.21/src/rt/tokio.rs#L127) — hyper project, 2025. Rank 1 (tier B: the project's own repository). Backs: §2, §3, §5: connection task on the same runtime; `getaddrinfo` via `spawn_blocking` (`dns.rs` L118). [^ds-hyperutil]
- [Deno `ext/fetch/proxy.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/proxy.rs#L28-L38) — Deno authors, 2026. Rank 1. Backs: §2, §3: rustls. [^ds-deno-proxy]
- [Deno `ext/web/06_streams.js` and `libs/core/io/buffer_strategy.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/web/06_streams.js#L1380-L1383) — Deno authors, 2026. Rank 1. Backs: §2, §3: whole body in one op; 64 KiB buffers and reads (L1159; `buffer_strategy.rs` L4). [^ds-deno-streams]
- [Deno `ext/fetch/22_body.js` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/22_body.js#L442-L475) — Deno authors, 2026. Rank 1. Backs: §2, §3, §5: `JSONParse` on the JavaScript thread. [^ds-deno-body]
- [Deno `ext/node/polyfills/_http_client.js` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/node/polyfills/_http_client.js#L870) — Deno authors, 2026. Rank 1. Backs: §2, §3: `node:http` on `node:net` and an llhttp op (L1221). [^ds-deno-nodehttp]
- [Tokio `runtime/builder.rs` (tokio-1.47.1), `event_interval`](https://github.com/tokio-rs/tokio/blob/tokio-1.47.1/tokio/src/runtime/builder.rs#L1005-L1032) — Tokio project, 2025. Rank 1 (tier B: the project's own repository). Backs: §3: "the scheduler will poll for external events (timers, I/O, and so on)" every 61 ticks by default. [^ds-tokio-builder]
- Lab: `research/javascript/event-loop-blocking/download-server/` (`client.mjs`, `server.mjs`, `pinger.mjs`, `worker.mjs`, `end-costs.mjs`, `pass.sh`, `aggregate.mjs`; outputs in `out/`), Phase 2 pass of 2026-12-03 01:10–01:29, Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1, OpenSSL 3.5.9, undici 7.30.1) in `node:24.22.1-bookworm-slim`, Bun 1.4.5 (a7733435) in `oven/bun:1.4.5`, Deno 2.9.8 (V8 15.0.245.2) in `denoland/deno:alpine-2.9.8`, linux arm64 containers (OrbStack virtual machine, 8 CPUs) on an Apple M2 laptop with macOS 26.1; one run at a time, 3 runs per case (GC-log cases 1), 165 runs, all exit 0, load gate (one-minute load below 3.0) reached in 162, one-minute load 1.89–3.83. Snippets in `snippets/` ran once each as functional checks; the environment-variable list of `deno --help` (2.9.8) was read on 2026-12-03. Backs: every ✅[^ds-lab]. [^ds-lab]
- Lab, preliminary: `research/javascript/event-loop-blocking/download-server/prelim/v1-probe-not-flushed/` (Phase 1, 2026-12-03 00:22, one run, one-minute load 4.62, same builds). Backs: §6, the probe read too early. [^ds-prelim]

## Notes for the assembler

- **Verdict for the Summary and the top of `## 1.`:** the table "Node.js, Bun and Deno: the verdict" (§1). In one sentence: streaming a download never stalled the main thread for long in any runtime, but only Bun's `fetch` keeps the network work off it; the long stalls are the one-off work after the last byte (`json()` 239–452 ms for 100 MB, Node.js `arrayBuffer()` copies 88–108 ms for 256 MiB, binary `text()` 2.9 s for 256 MiB), and in Deno a full-speed `node:http` download delays other sockets 39–109 ms.
- **Terms defined here that deep dive A also defines:** ELU, heartbeat gap, `monitorEventLoopDelay`, the 3 ms container floor. Define each once (A owns ELU and `monitorEventLoopDelay`); this part defines the cheap-endpoint latency, CPU per thread from `/proc`, and the four kinds of cost (a)–(d). W5's browser part should reuse (a)–(d).
- **Cross-area facts to line up:** the Bun thread names and Deno's single thread are also in W2's findings (A4, l12): this part keeps only the download path and links deep dive A. W2 found Deno timers are Tokio sleeps; this part's open question (why Deno's timers keep firing while socket events wait) sits next to that. W2's finding that Deno's `monitorEventLoopDelay` is `tokio-eld` explains this part's Deno calibration (6.5–100.3 ms for a 250 ms block). The `openGapMs` fix of `lib/probe.mjs` came from this area's §6 pitfall.
- **Phase 2 changed these Phase 1 conclusions** (Phase 1 lives only in `findings.md`):
  - Node.js `arrayBuffer()` end gap: 88–108 ms, not 246.6 ms. The cause holds: Phase 2's end-cost runs give 102–113 ms for concat plus copy.
  - The single unexplained gaps of Phase 1 did not come back: Node.js file 5.2–6.1 ms, SHA-256 4.6–8.3 ms, `text()` start span absent, Bun worker 4.5–5.2 ms.
  - Deno's gzip endpoint delay of 89 ms did not repeat (9.7–17.6 ms). The Deno socket delay holds for `node:http`/`node:https` only.
  - The worker was not faster than the main thread (766–919 against 842–954 MB/s).
  - The verdict on the hypothesis did not change.
- **Not run:** macOS (kqueue), Windows, x64, a real network with latency or loss, 1 GiB `arrayBuffer()` (memory cap), Bun HTTP/2 and HTTP/3 `fetch` paths, worker-summary in Bun and Deno.
- **Relative links** assume the doc sits in `knowledge/js-runtime/event-loop-blocking/`.
