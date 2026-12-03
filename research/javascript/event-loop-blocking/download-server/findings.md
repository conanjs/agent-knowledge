# W4 `download-server` findings (Phase 1): does downloading block the event loop in Node.js, Bun and Deno?

Saved by the coordinator from W4's report on 2026-12-03 (the harness asks subagents to return findings as text).

**Builds**, all linux arm64 containers in the OrbStack VM (8 CPUs) on an Apple M2 laptop, macOS 26.1:
- Node.js 24.22.1: V8 13.6.233.17, libuv 1.52.1, OpenSSL 3.5.9, bundled undici 7.30.1; image `node:24.22.1-bookworm-slim`.
- Bun 1.4.5: revision a7733435; image `oven/bun:1.4.5`.
- Deno 2.9.8: V8 15.0.245.2, Tokio 1.47.1, hyper-util 0.1.21, rustls 0.23.40; image `denoland/deno:alpine-2.9.8`.

All numbers are **preliminary**: Phase 1, one run per case unless stated, from 2026-12-03 00:29 to 00:35. The one-minute load average was 3.71 to 6.84, because other agents' labs shared the machine. Each run held the lab lock (`tools/timed.sh`), and `uptime` before and after each case is in `prelim/<case>.load`. Phase 2 replaces these numbers.

Terms (each with a one-line analogy for writers):
- **Gap:** the time between two heartbeat ticks. A teller's queue: a gap of 250 ms means nobody was served for 250 ms. Artifact: `"gapMax":246.6`.
- **ELU (event-loop utilization):** the share of time the loop was not waiting in the poller (`epoll`/`kqueue`). How busy the teller is, not how long one customer waited. Artifact: `"utilization":0.97746`.
- **Cheap endpoint latency:** how long a trivial `GET /ping`, sent from another process every 10 ms, waited.
- **Per-thread CPU:** `utime + stime` per thread, from `/proc/self/task/*/stat`, in 10 ms ticks. It shows which thread did the work. Artifact: `"threads":{"mainThreadMs":10,"byName":{"HTTP Client":60}}`.
- **Kinds of cost:** (a) one long stall, (b) many short slices that add up, (c) garbage-collection (GC) pauses, (d) one-off work after the last byte.

## 0. Verdict (from W4's report)

- **What holds:** pure streaming never produced a long stall in any runtime. Over 1 GiB of loopback, the largest gap was 7.4 ms in Node.js (`node:http`), 5.1 ms in Bun (`fetch` reader) and 7.9 ms in Deno (`node:http`) (l2, l6, l7).
- **What fails:**
  - **Node.js and Deno use the main thread for the downloading itself.** It reads the socket and parses HTTP; in Node.js it also decrypts TLS and copies each chunk. Node.js `node:http` at 1 GiB: ELU 0.98, main-thread CPU 430 ms of a 457 ms window: the thread was busy, just never for long at once.
  - **Only Bun's `fetch` does the downloading on another thread** ("HTTP Client", with its own loop; s16 to s18). 256 MiB with `arrayBuffer()` cost the main thread 10 ms of CPU (l6).
- **Where the real stalls come from:** one-off work after the last byte.
  - Node.js `fetch().arrayBuffer()` of 256 MiB blocked for 246.6 ms. Timed alone, `Buffer.concat` took 122 ms and the copy `new Uint8Array(...)` took 124 ms, which matches (l9). Bun and Deno stayed at 11 ms or less.
  - `json()` of 100 MB blocked for 583 ms in Node.js, 256 ms in Bun and 429 ms in Deno.
  - `text()` of 256 MiB of binary data blocked for 3,262 ms in Node.js.
  - Structured-cloning the parsed JSON back from a worker blocked the main thread for 419 ms (Node.js), 187 ms (Bun) and 480 ms (Deno).
  - GC paused for at most 2.3 ms while streaming. It reached about 31 ms only while 100 MB of JSON was being parsed (l2, l3, l10).
- **What a worker changes:** it moves the per-chunk work and the end-of-body work off the main thread. Node.js `worker-ab` cost the main thread 10 ms of CPU, with a largest gap of 4.9 ms. Posting the bytes back with a transfer costs nothing; posting a parsed object costs the deserialization above.
- **New finding (Deno 2.9.8).** During a full-speed `node:http` download, the cheap endpoint waited 30 to 106 ms while the timer heartbeat stayed under 10 ms. Tokio checks for I/O events only every 61 scheduler ticks (s24, s32). The undocumented `DENO_TOKIO_EVENT_INTERVAL=1` brought the maximum from 46.5 to 57.1 ms down to 3.9 to 4.3 ms, at the same throughput (A/B, 2 runs per setting, l8). A timer heartbeat can miss this kind of delay; the cheap endpoint's latency catches it.

## 1. Answers

1. **Who reads the socket?**
   - Node.js: libuv on the loop thread, which is the main thread (s1, s2, s4). In the lab, CPU went to the main thread and V8's GC helper threads ("V8Worker") only; no "libuv-worker" thread did any work during `node:http` or `fetch` (l2).
   - Bun `fetch`: a separate "HTTP Client" thread with its own uSockets loop (s16, s17). For a 1 GiB `fetch` reader, "HTTP Client" used 140 ms of CPU and the main thread 130 ms; for `arrayBuffer()` of 256 MiB, the main thread used 10 ms (l6).
   - Bun `node:http`/`node:https`: `node:net`/`node:tls` sockets on the main thread's loop (s22). The lab shows main 260 ms and "HTTP Client" none (l6).
   - Deno: one current-thread Tokio runtime on the JavaScript thread runs everything (s24 to s26). For `fetch` + `arrayBuffer()` of 256 MiB: main 110 ms, other threads 0 ms (l7).
   - The thread pool is not used for socket reads (s2, s11).
2. **Where does the read buffer come from?**
   - Node.js: libuv asks for 64 KiB per read, at most 32 reads per readable event (s4). Node.js 24.22.1 cuts reads from a 64 KiB slab (s5, s6). The lab mean was 64 KiB per chunk: 16,394 chunks for 1 GiB (l2).
   - Bun: a 512 KiB receive buffer (`LIBUS_RECV_BUFFER_LENGTH 524288`, `packages/bun-usockets/src/libusockets.h#L95`). Bun `node:http` chunks averaged 509 KiB (l6).
   - Deno: reads of at most 64 KiB, and at most one hyper frame per read (s29); the mean was 58 KiB (l7).
3. **Where does TLS decryption run?**
   - Node.js: on the main thread, inside the read callback, 16 KiB per `SSL_read` (s9). HTTPS at 1 GiB raised main-thread CPU from 430 to 630 ms; chunks became 16 KiB (65,537 chunks) (l2).
   - Bun `fetch`: on the HTTP thread (s17, s23); "HTTP Client" 120 ms, main 20 ms.
   - Bun `node:https`: on the main thread, 420 ms (l6).
   - Deno: rustls inside the connection task, on the main thread (s24, s26, s27): main 260 ms against 110 ms for plain HTTP (l7).
4. **Where does HTTP parsing run?**
   - Node.js `node:http`: native llhttp on the main thread; each body piece is copied into a new `Buffer` (s7, s8).
   - Node.js `fetch` (undici): llhttp compiled to WebAssembly, on the main thread. Each chunk is copied into WebAssembly memory, then copied again into the web stream (s13, s14).
   - Bun `fetch`: picohttp on the HTTP thread (`src/http/lib.rs#L3826`, `let parsed = match picohttp::Response::parse_parts(`).
   - Deno: hyper, on the main thread (s25, s26). Deno `node:http` uses a native llhttp op (s31).
5. **Where does decompression run?**
   - Node.js `fetch`: a `zlib` stream, whose work runs on the libuv pool (s10, s11, s14). For 18 MB of gzip giving 100 MB: libuv-worker 120 ms, main 190 ms. The main thread still handled about 6,300 output chunks of 15.5 KiB (l2).
   - Bun: on the HTTP thread (s17): "HTTP Client" 120 ms, main 20 ms (l6).
   - Deno: on the main thread (s25): main 260 ms, and 24,465 chunks of 4 KiB reached JavaScript (l7).
6. **Where do file writes run?** In Node.js, `fs.createWriteStream` writes run on the pool (s3, s11). For 1 GiB: libuv-worker 540 ms, main 850 ms (l2).
7. **Does downloading block?** See the verdict in §0 and the kinds (a) to (d):
   - **(a) one long stall:** never while streaming.
   - **(b) many short slices:**
     - Node.js reached ELU 0.98 at full loopback speed and 0.16 at 50 MB/s, with p99 gaps of 3 to 7 ms.
     - Deno's slices delay other sockets by 30 to 106 ms (l8).
   - **(c) GC:** at most 2.3 ms while streaming in Node.js, and at most 1.8 ms (whole run, JavaScriptCore log) in Bun. It reached 31.9 ms in Node.js and 30.8 ms in Deno only during `json()` of 100 MB (l2, l3, l10).
   - **(d) one-off end work:** the long stalls listed in §0 (l3, l6, l7, l9).
8. **What does a worker change?** It does not add network capacity (s12). It moves the per-chunk work and the end-of-body work:
   - Node.js `worker-ab`: main 10 ms of CPU, largest gap 4.9 ms. The worker downloaded at 775 MB/s and the main thread at 504 MB/s (one run each; the main-thread figure includes the 246 ms of end copies).
   - Transferring the bytes is free. Posting a parsed object back costs the main thread its deserialization: 419 ms (Node.js), 187 ms (Bun), 480 ms (Deno).
   - Posting a small summary instead: 5.4 ms (l5).

## 2. Sources

All links point at the tag of the build that ran. Every quote was copied from the file saved at that tag in `src-cache/`. Ranks come from `classify-source.mjs`: tier A everywhere, except hyper-util and Tokio, which are tier B rated as the project's own repository, so Rank 1.

**libuv v1.52.1**
- **download-server-s1.** https://github.com/libuv/libuv/blob/v1.52.1/docs/src/design.rst#L73-L75, Design overview, libuv, 2026, Rank 1. Quote: "all (network) I/O is performed on non-blocking sockets which are polled using the best mechanism available on the given platform: epoll on Linux, kqueue on OSX and other BSDs, event ports on SunOS and IOCP on Windows." Backs: sockets are polled, not read by a pool.
- **download-server-s2.** Same file #L140-L141. Quote: "libuv uses a thread pool to make asynchronous file I/O operations possible, but network I/O is **always** performed in a single thread, each loop's thread." Backs: socket reads run on the loop's thread.
- **download-server-s3.** Same file #L151-L152. Quote: "Unlike network I/O, there are no platform-specific file I/O primitives libuv could rely on, so the current approach is to run blocking file I/O operations in a thread pool." Backs: file writes go to the pool.
- **download-server-s4.** https://github.com/libuv/libuv/blob/v1.52.1/src/unix/stream.c#L1033-L1049, `uv__read`, Rank 1. Quote: "/* Prevent loop starvation when the data comes in as fast as (or faster than)" … `count = 32;` … `stream->alloc_cb((uv_handle_t*)stream, 64 * 1024, &buf);` Backs: at most 32 reads of 64 KiB per readable event.

**Node.js v24.22.1**
- **download-server-s5.** https://github.com/nodejs/node/blob/v24.22.1/src/env.cc#L804-L872 and `src/env.h#L296`, `StreamReadSlab`, Rank 1. Quote: `static constexpr size_t kSlabSize = 64 * 1024;` and "Reads that (mostly) fill their reservation get a zero-copy view into the slab." Backs: where read memory comes from.
- **download-server-s6.** https://github.com/nodejs/node/blob/v24.22.1/src/stream_base.cc#L723 and #L760. Quote: `return env->stream_read_slab().Allocate(env->isolate(), suggested_size);` and `stream->CallJSOnreadMethod(nread, ab, offset);` Backs: every read becomes a JavaScript call.
- **download-server-s7.** https://github.com/nodejs/node/blob/v24.22.1/lib/_http_client.js#L807-L814. Quote: `function socketOnData(d) {` … `const ret = parser.execute(d);` Backs: the `node:http` client parses from JavaScript.
- **download-server-s8.** https://github.com/nodejs/node/blob/v24.22.1/src/node_http_parser.cc#L529-L531. Quote: `Local<Value> buffer = Buffer::Copy(env, at, length).ToLocalChecked();` Backs: a copy per body piece, then a callback.
- **download-server-s9.** https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_tls.cc#L878 and `crypto_tls.h#L165`. Quote: `read = SSL_read(ssl_.get(), out, sizeof(out));` and `static constexpr int kClearOutChunkSize = 16384;` Backs: TLS decryption on the loop thread, 16 KiB at a time. The call chain is `OnStreamRead` → `Cycle()` (#L1287) → `ClearOut()`.
- **download-server-s10.** https://github.com/nodejs/node/blob/v24.22.1/src/node_zlib.cc#L582-L590 and `src/threadpoolwork-inl.h#L37`. Quote: "// async version" `ScheduleWork();` … "// thread pool!"; `int status = uv_queue_work(` Backs: stream decompression runs on the pool.
- **download-server-s11.** https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md#L4144-L4151, `UV_THREADPOOL_SIZE`. Quote: "Node.js APIs that use the threadpool are:" … "all `zlib` APIs, other than those that are explicitly synchronous". Backs: the pool list holds `fs`, crypto, `dns.lookup` and `zlib`, not sockets.
- **download-server-s12.** https://github.com/nodejs/node/blob/v24.22.1/doc/api/worker_threads.md#L31-L32. Quote: "Workers (threads) are useful for performing CPU-intensive JavaScript operations. They do not help much with I/O-intensive work." Backs: what a worker changes.

**undici 7.30.1, bundled in Node.js v24.22.1**
- **download-server-s13.** https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/dispatcher/client-h1.js#L89 and #L336. Quote: `mod = new WebAssembly.Module(require('../llhttp/llhttp_simd-wasm.js'))` and `new Uint8Array(llhttp.memory.buffer, currentBufferPtr, currentBufferSize).set(chunk)` Backs: `fetch` parses with WebAssembly and copies each chunk.
- **download-server-s14.** https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/index.js#L2094 and #L2243-L2282. Quote: `const buffer = new Uint8Array(bytes)` and `decoders.push(zlib.createGunzip({` Backs: a second copy per chunk; gzip through `zlib`.
- **download-server-s15.** https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/util.js#L998 and https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/body.js#L329-L343. Quote: `successSteps(Buffer.concat(bytes, byteLength))` and `return new Uint8Array(bytes).buffer` Backs: two whole-body copies at the end of `arrayBuffer()`.

**Bun bun-v1.4.5** (the native code is Rust at this tag)
- **download-server-s16.** https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPThread.rs#L1240-L1270. Quote: `Output::Source::configure_named_thread(bun_core::zstr!("HTTP Client"));` Backs: the HTTP thread and its name.
- **download-server-s17.** https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPContext.rs#L597 and `src/http/lib.rs#L4757`. Quote: `.init(http::http_thread().uws_loop(), None, owner_ptr);` and `.decompress_bytes(incoming_data, true, usize::MAX)?;` Backs: `fetch` sockets and decompression on the HTTP thread.
- **download-server-s18.** https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/fetch/FetchTasklet.rs#L2552 and #L2663. Quote: "/// Called from HTTP thread. Handles HTTP events received from socket." and `bun_core::handle_oom(scheduled.write(chunk));` Backs: the HTTP thread buffers the body and posts a task to the JavaScript thread (`src/jsc/VmHandle.rs#L180`, `el.concurrent_tasks.push(task);`).
- **download-server-s19.** `FetchTasklet.rs#L885` and https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/Blob.rs#L6287-L6289. Quote: `core::mem::take(&mut self.scheduled_response_buffer.list);` and `jsc::ArrayBuffer::from_default_allocator(cx.global(), TYPED_ARRAY_VIEW, bytes)` Backs: `arrayBuffer()` takes over the buffer with no copy.
- **download-server-s20.** https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/Signals.rs#L17. Quote: `pub const BODY_HIGH_WATER_MARK: usize = 256 * 1024;` Backs: a streamed body pauses at 256 KiB buffered.
- **download-server-s21.** https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/bindings.cpp#L2750. Quote: `JSValue result = JSONParseWithException(globalObject, str);` Backs: `json()` parses on the JavaScript thread.
- **download-server-s22.** https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/_http_client.ts#L2-L3. Quote: `// This is a port of Node.js's lib/_http_client.js built on top of node:net /` `// node:tls sockets and the llhttp HTTPParser binding,` Backs: Bun's `node:http` client is not `fetch`.
- **download-server-s23.** https://github.com/oven-sh/bun/blob/bun-v1.4.5/packages/bun-usockets/src/crypto/openssl.c#L56-L57. Quote: "and us_internal_ssl_on_data decrypts then re-enters us_dispatch_data with plaintext." Backs: TLS is decrypted on the loop that owns the socket.

**Deno v2.9.8, Tokio 1.47.1, hyper-util 0.1.21**
- **download-server-s24.** https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs#L11-L42. Quote: `(61, 31, 1024)`, `tokio::runtime::Builder::new_current_thread()` and `.event_interval(tokio_env("DENO_TOKIO_EVENT_INTERVAL", event_interval))`; comment: "this is a current_thread // runtime, so JS/V8 always runs on the thread that calls `block_on`". Backs: one thread; event interval 61; the environment override.
- **download-server-s25.** https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/lib.rs#L625, #L1095 and #L1367. Quote: `pub async fn op_fetch_send(`, `let mut builder = HyperClientBuilder::new(TokioExecutor::new());` and `DecodeKind::Gzip => box_reader_body(GzipDecoder::new(reader)),` Backs: an async op on that runtime; gzip decoded inside the body read.
- **download-server-s26.** https://github.com/hyperium/hyper-util/blob/v0.1.21/src/rt/tokio.rs#L127 and https://github.com/hyperium/hyper-util/blob/v0.1.21/src/client/legacy/connect/dns.rs#L118. Quote: `tokio::spawn(fut);` and `let blocking = tokio::task::spawn_blocking(move || {` Backs: the connection task runs on the same runtime; only `getaddrinfo` goes to the blocking pool.
- **download-server-s27.** https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/proxy.rs#L28-L38. Quote: `use hyper_rustls::HttpsConnector;` and `use tokio_rustls::TlsConnector;` Backs: rustls.
- **download-server-s28.** https://github.com/denoland/deno/blob/v2.9.8/ext/web/06_streams.js#L1380-L1383 and `libs/core/io/buffer_strategy.rs#L4`. Quote: "// fast path, read whole body in a single op call" and `const STANDARD_BUFFER_SIZE: usize = 64 * 1024;` Backs: `arrayBuffer()`, `text()` and `json()` read the body in one op.
- **download-server-s29.** `06_streams.js#L1159` and `ext/fetch/lib.rs#L797`. Quote: `const DEFAULT_CHUNK_SIZE = 64 * 1024; // 64 KiB` and `let len = min(limit, chunk.len());` Backs: reader chunk size.
- **download-server-s30.** https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/22_body.js#L442-L475. Quote: `return TypedArrayPrototypeGetBuffer(chunkToU8(bytes));` and `return JSONParse(chunkToString(bytes));` Backs: no copy for `arrayBuffer()`; JSON is parsed on the JavaScript thread.
- **download-server-s31.** https://github.com/denoland/deno/blob/v2.9.8/ext/node/polyfills/_http_client.js#L870 and #L1221. Quote: `this.onSocket(net.createConnection(opts));` and `const ret = parser.execute(d);` Backs: Deno's `node:http` client is `node:net` plus llhttp.
- **download-server-s32.** https://github.com/tokio-rs/tokio/blob/tokio-1.47.1/tokio/src/runtime/builder.rs#L1005-L1010. Quote: "Sets the number of scheduler ticks after which the scheduler will poll for external events (timers, I/O, and so on)." and "By default, the event interval is `61` for all scheduler types." Backs: the mechanism behind l8. `DENO_TOKIO_EVENT_INTERVAL` is not listed in `deno --help` (2.9.8).

## 3. Lab results (preliminary)

**How every case ran.** Command: `sh tools/timed.sh sh download-server/prelim-batch.sh "<case>-p1 <rt> <args>"`, run through `prelim-all.sh` in batches; each case is `sh download-server/dl.sh <rt> <args>`. One container (`--network none`) holds three processes:
- `server.mjs` (Node.js 24.22.1),
- `pinger.mjs` (Node.js 24.22.1),
- `client.mjs` in the runtime under test.

**What the client records:**
- the 1 ms heartbeat, flushed with one timer turn before `stop()`;
- ELU and `monitorEventLoopDelay` (resolution 10 ms);
- `gc` entries;
- per-thread CPU from `/proc`;
- peak memory;
- a 300 ms tail probe;
- the pinger's latencies, classified by send time.

Read the outputs with `node download-server/summarize.mjs download-server/prelim [filter]`. Columns below: largest gap / p99 gap (ms), pinger max, main-thread CPU / window.

**download-server-l1: calibration** (`variant=calib`, busy-wait blocks of 5, 20, 50, 100 and 250 ms).
- The probe found the 20 to 250 ms blocks in all three runtimes.
  - `node-calib-p1`: spans `1679.3:252`, `1280.2:100.5`, `926.8:52.4`.
  - Bun: 254.5, 100.5 and 50.3 ms. Deno: 253.8, 105.3 and 56.1 ms.
- The pinger maximum was 245.2 (Node.js), 250.2 (Bun) and 247.4 ms (Deno).
- `monitorEventLoopDelay` max: Node.js 259.8 ms, Bun 250.4 ms, Deno 0.6 ms. In an earlier Deno calibration run the value was 250.3 ms, so Deno's histogram is unreliable (W2 area).
- ELU: Node.js 0.2; Bun and Deno returned zeros.
- Main-thread CPU was 510, 510 and 530 ms against 425 ms of blocks. The rest is the probe and the endpoint.
- The 5 ms block cannot be told apart from the container's gap floor (idle p50 2.8 to 3.3 ms).
- Load: 5.01 before and after.

**download-server-l2: Node.js streaming**, unlimited loopback.

| Case | Throughput | Gaps (max / p99) | Pinger max | CPU | ELU | GC |
|---|---|---|---|---|---|---|
| `http-discard` 1 GiB | 2,349 MB/s | 7.4 / 4.5 | 5.4 | main 430 / 457 ms; V8Worker 190 ms; process system time 295 ms | 0.977 | 59 GCs, total 29.1 ms, max 2.3 ms |
| `fetch-reader` 1 GiB | 1,922 MB/s | 13.5 / 3.0 | 7.8 | main 520 / 559 ms | 0.976 | |
| HTTPS `http-discard` 1 GiB | 1,669 MB/s | 11.5 / 3.0 | 3.4 | main 630 ms; 65,537 chunks of 16 KiB | | |
| `http-file` 1 GiB | 827 MB/s | 29.3 / 3.9 | 4.4 | main 850 ms; libuv-worker 540 ms | 0.69 | |
| `http-sha256` 1 GiB | | 36.7 / 9.9 | 38.2 | main 1,050 ms | | |
| `fetch-gz-reader` | | 19.6 / 2.7 | 15 | main 190 ms; libuv-worker 120 ms | 0.49 | |

`http-discard` load: 6.84 before, 6.62 after.

**download-server-l3: Node.js whole body.**
- `http-concat` 256 MiB: `concatMs=57.63`; largest gap 59.3 ms.
- `fetch-ab` 256 MiB: `[286.4:246.6]`, with body-done at 531.7 ms; pinger 244.7 ms; peak rss 882 MB and `arrayBuffers` 785 MB (about 3× the body). Load 4.93 before, 4.70 after.
- HTTPS `fetch-ab` 256 MiB: 185.4 ms.
- `fetch-text` (100 MB of ASCII): an end span of 36.1 ms, and an unexplained 62.9 ms span at t = 0.
- `fetch-text-binary` 256 MiB: 3,261.8 ms.
- `fetch-json`: 583.0 ms; GC max 31.9 ms. Load 6.48 before, 6.84 after.
- `fetch-json-split`: `parseMs=403.24`; gap 431.9 ms.

**download-server-l4: Node.js at 50 MB/s** (256 MiB in 5.4 s).
- `fetch-reader`: 20.8 / 6.7; pinger 12.9; ELU 0.157.
- `fetch-ab`: an end span of 125.6 ms.
- `fetch-json`: an end span of 498.1 ms.

**download-server-l5: Node.js with a worker.**
- `worker-ab` 256 MiB: 4.9 / 4.7; main 10 ms; WorkerThread 300 ms.
- `worker-json-clone`: `[845.2:418.7]`; main 410 ms. Load 5.91 before, 5.84 after.
- `worker-json-summary`: 5.4 ms; main 20 ms.

**download-server-l6: Bun.**
- `fetch-reader` 1 GiB: 3,130 MB/s; 5.1 / 2.8; main 130 ms; "HTTP Client" 140 ms; 71 KiB per chunk.
- `fetch-ab` 256 MiB: 89 ms in total; 5.4 ms; main 10 ms; "HTTP Client" 60 ms; peak rss 308 MB. Load 4.74 before, 4.76 after.
- `fetch-text` (100 MB): 4.4 ms; main 20 ms.
- `fetch-json`: 256.3 ms; `json-split` `parseMs=207.91`.
- `node:http` 1 GiB: 3,682 MB/s; 10.7 / 6.5; main 260 ms; 509 KiB per chunk.
- `node:https` 1 GiB: 6.0 ms; main 420 ms.
- HTTPS `fetch-ab`: main 20 ms; "HTTP Client" 120 ms.
- `fetch-gz-reader`: main 20 ms; "HTTP Client" 120 ms.
- `worker-ab`: one unexplained 22.1 ms span.
- `worker-json-clone`: 186.5 ms.
- At 50 MB/s: `fetch-reader` 13.9 ms, `fetch-ab` 26.7 ms.

**download-server-l7: Deno.**
- `fetch-reader` 1 GiB: 4,380 MB/s; 14.0 / 4.6; main 230 ms.
- `fetch-ab` 256 MiB: 10.9 ms; main 110 ms; other threads 0 ms.
- `fetch-text`: 13.5 ms.
- `fetch-json`: 429.0 ms; `json-split` `parseMs=334.51`.
- `node:http` 1 GiB: 7.9 / 4.7, but pinger p90 40.5 and max 43.6 ms; main 390 ms. Load 5.06 before, 4.65 after.
- `node:https` 1 GiB: 46.9 ms at 6.1 ms after the start; pinger p50 41.9 ms, max 106.2 ms; main 730 ms.
- HTTPS `fetch-ab`: 42.5 ms at 9.2 ms after the start; main 260 ms; other threads 0 ms.
- `fetch-gz-reader`: 11.0 ms, pinger 89.1 ms (a second run: 8.0 ms); main 260 ms; 4 KiB per chunk.
- `worker-ab`: 36.9 ms at t = 0 (worker start).
- `worker-json-clone`: 480.4 ms.
- At 50 MB/s: `fetch-reader` 18.1 ms; `fetch-ab` 16.7 ms.
- `process.memoryUsage().arrayBuffers` was 0 in every Deno case.

**download-server-l8: Deno event interval, A/B** (`dl.sh deno-ei1 …` against the default; `prelim/ei-*`). Pinger p50 / max:
- `node:http` 1 GiB: default 6.8 / 57.1 and 31.3 / 46.5 ms; with `DENO_TOKIO_EVENT_INTERVAL=1`: 1.6 / 4.3 and 1.4 / 3.9 ms. Throughput 2,038 to 2,760 MB/s against 2,550 to 2,691 MB/s. The probe's largest gap stayed at 5 to 10 ms in all four runs.
- HTTPS: 51.9 / 88.4 ms against 2.1 / 39.2 ms; the 39 ms is the start span.
- Load 4.21 before and after (`ei-deno1-http-discard-1g-a`).

**download-server-l9: end costs alone** (`ec.sh <rt>` under `timed.sh`; `prelim/endcosts-*`), in ms:

| Step | Node.js | Bun | Deno |
|---|---|---|---|
| concat 256 MiB | 122.28 | 25.96 | 98.52 |
| `new Uint8Array` copy | 124.15 | 25.99 | 76.37 |
| decode 100 MB ASCII | 35.96 | 47.26 | 10.45 |
| decode 64 MiB random bytes | 750.17 | 603.05 | 707.86 |
| `JSON.parse` 100 MB | 458.32 | 282.4 | 308.22 |
| `structuredClone` | 837.68 | 896.96 | 903.45 |

The probe's gap matched each step within 3 ms. Node.js load: 6.28 before, 6.34 after.

**download-server-l10: GC logs** (`*-gctrace`).
- Bun (`BUN_JSC_logGC=1`, whole run): `fetch-reader` 1 GiB, 139 collections, total 74.6 ms, max 1.8 ms; `fetch-json`, 2 collections, max 2.9 ms.
- Deno (`--v8-flags=--trace-gc`, download window): `fetch-json`, 10 collections, total 108.6 ms, max 30.8 ms; `fetch-reader` 1 GiB, 29 collections, max 0.8 ms; `fetch-ab`, none.

**download-server-l11: the probe flaw** (`prelim/v1-probe-not-flushed/`, the probe stopped right after the body). Node.js `fetch-json`: largest gap 16.2 ms, while the pinger saw 631.2 ms. `fetch-ab`: 16.9 ms against 210.9 ms. (The coordinator fixed `lib/probe.mjs` on 2026-12-03 so that `stop()` records the open gap.)

## 4. Mechanism notes

**Node.js**
1. The kernel receives the data into the socket buffer; no JavaScript is involved. ⚠️ unverified here; link `knowledge/linux/networking/io-multiplexing-epoll-io-uring.md`.
2. `epoll` reports "readable" on the loop thread (s1, s2).
3. `uv__read` does up to 32 `read()` calls of 64 KiB each, into the slab; the kernel-to-user copy happens inside `read()` on the main thread (s4 to s6). l2 shows 295 ms of system time, attributed to the main thread by inference.
4. JavaScript `onread` → `parser.execute` → `on_body` → `Buffer::Copy` → the `'data'` event (s6 to s8).
5. With TLS, `SSL_read` runs 16 KiB at a time before step 4 (s9).
6. With `fetch`: a copy into WebAssembly memory, then `new Uint8Array` per chunk. At the end, `Buffer.concat` plus `new Uint8Array` (s13 to s15); that is l3's 246.6 ms, matching l9's 122 + 124 ms.
7. gzip runs as `zlib` work on the pool; its output comes back as roughly 16 KiB callbacks on the main thread (s10, s11, s14; l2).
8. File writes run on the pool (s3; l2).

**Bun**
1. `fetch` runs on the "HTTP Client" thread with its own loop: read (512 KiB buffer), BoringSSL, picohttp, decompression (s16, s17, s23).
2. The body is appended to a shared buffer, and a concurrent task wakes the JavaScript loop (s18).
3. `arrayBuffer()` takes over that buffer without a copy (s19). A reader receives what has built up, pausing at 256 KiB (s20).
4. `json()` parses on the JavaScript thread (s21).
5. `node:http`/`node:https` run on the JavaScript thread's loop (s22, s23).

**Deno**
1. Everything runs on one current-thread Tokio runtime on the JavaScript thread: hyper, rustls, gzip (s24 to s27). Only DNS (`getaddrinfo`) goes to the blocking pool (s26).
2. `arrayBuffer()`, `text()` and `json()` read the whole body in one op (`op_read_all`) into a 64 KiB buffer that grows. The JavaScript thread runs between socket reads, so no long gap appears (s28; l7).
3. A reader gets at most 64 KiB per op (s29).
4. Tokio polls for I/O every 61 ticks (s24, s32), so while one socket is always ready, other sockets wait (l8).

## 5. Edge cases and misconceptions

- **"Async means off the main thread":** false for socket reads in Node.js and Deno. It is true for Bun `fetch`, `fs`, and `zlib` in Node.js (l2, l6, l7).
- **ELU of 0.98 is not a block:** see l2. Report both the ELU and the largest gap.
- **A timer heartbeat misses I/O starvation in Deno.** Measure with a cheap endpoint (l7, l8).
- **A probe must be flushed before reading it** (l11).
- **The first HTTPS request in Deno** blocks for 42 to 47 ms (4 runs). The cause is unverified.
- **Starting a worker in Deno** blocks for 37 to 45 ms (l7).
- **Decoding binary data with `text()`** takes 3.26 s for 256 MiB (l3, l9).
- **Peak memory:** Node.js `fetch().arrayBuffer()` holds about 3× the body at its peak; Bun and Deno hold about 1.2× (l3, l6, l7).
- **Posting a parsed object from a worker** costs the main thread a deserialization. Post a summary, or transfer the bytes (l5).
- **A 50 MB/s link removes the slices but not the end costs** (l4).
- **Deno gzip** reaches JavaScript as 4 KiB chunks: 24,465 reads for 100 MB (l7).

## 6. Unverified or open

- Not run: macOS kqueue, Windows IOCP, x64, a real network (latency or loss), a 1 GiB `arrayBuffer()` (memory cap), and Bun's HTTP/2 and HTTP/3 `fetch` paths.
- Unexplained single gaps: Node.js `http-file` 29 ms, `http-sha256` 28 to 37 ms, `fetch-text` 63 ms at the start; Bun `worker-ab` 22 ms.
- Why Deno's timers keep ticking while I/O events lag: how Deno drives JavaScript timers belongs to W2.
- The 3 ms container gap floor belongs to W1.
- The machine was loaded during these runs (load average 3.7 to 6.8); Phase 2 decides.

## 7. Proposed outline (deep dive B, W4 part)

1. **Mental model**
   - "The loading dock and the clerk": the kernel buffer against the loop thread (s1, s2).
   - "Busy is not blocked": kinds (a) to (d) (l2, l3).
2. **Concept architecture**
   - Who does what, per runtime (s1 to s31; l2, l6, l7 per-thread CPU).
3. **How it works**
   - Node.js: one read, from `epoll` to `'data'` (s1, s4 to s9).
   - undici's copies (s13 to s15).
   - Pool work: `zlib` and files (s3, s10, s11).
   - Bun's HTTP Client thread (s16 to s21).
   - Bun `node:http` (s22, s23).
   - Deno's single thread and its event interval (s24 to s32).
4. **Worked examples**
   - Calibration (l1).
   - 1 GiB streamed (l2).
   - 256 MiB `arrayBuffer()` in three runtimes (l3, l6, l7, l9).
   - `json()` of 100 MB (l3, l6, l7).
   - 50 MB/s (l4).
   - Workers (l5).
   - Deno A/B (l8).
5. **Reference and invariants**
   - The verdict table.
   - The end-cost table (l9).
   - Thread names: Node.js `libuv-worker`, `V8Worker`, `WorkerThread`; Bun `HTTP Client`, `HeapHelper`, `JITWorker`; Deno `V8 DefaultWorke`, `worker-1`.
6. **Trade-offs, pitfalls and misconceptions**
   - The items of §5 above (l7, l8, l11).

**Analogies:**
- the loading dock and the clerk;
- a second clerk who unpacks parcels (Bun);
- one clerk who also unwraps and unzips everything (Deno);
- a doorbell checked every 61 parcels (Tokio's event interval);
- handing over a box against photocopying its contents (transfer against structured clone).

**Artifacts:** JSON lines from `prelim/*.out`, such as `"threads":{"mainThreadMs":10,"otherThreadsMs":70,"byName":{"JITWorker":10,"HTTP Client":60}}`.

## Files

- Lab: `server.mjs` (separate Node.js 24.22.1 process: bytes, JSON, gzip, HTTP and HTTPS, optional rate limit), `pinger.mjs` (a separate process that calls the cheap endpoint every 10 ms), `client.mjs` (runs unchanged in Node.js, Bun and Deno), `worker.mjs`.
- Runners: `run-case.sh` (inside the container), `dl.sh` (one case; also `*-gctrace` and `deno-ei<N>` modes), `prepare.mjs`, `end-costs.mjs`, `ec.sh`, `prelim-batch.sh`, `prelim-all.sh`.
- Results: `summarize.mjs`, `pass.sh`, and `prelim/` (`*-p1` runs, `ei-*` A/B, `endcosts-*`, and `v1-probe-not-flushed/` as evidence of the probe flaw).
- Git-ignored (`download-server/.gitignore`): `data/` (232 MB: the payloads, and a Node.js binary plus `libstdc++` copied from the local `node:24.22.1-bookworm-slim` image, so the same server and pinger run inside the Bun and Deno containers) and `src-cache/` (5 MB: the source files quoted, saved at their tags).
