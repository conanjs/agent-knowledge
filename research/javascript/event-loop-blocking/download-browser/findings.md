# Findings: W5 `download-browser`: does downloading block the page's main thread, and what does a Web Worker change?

Phase 1 findings for deep dive B, written 2026-12-03; saved by the coordinator from W5's report (the harness asks subagents to
return findings as text). **Every lab number is PRELIMINARY:** one repetition, headless, on a machine shared with four other
agents. The one-minute load average was 2.2–8.9 in round 1 and 2.8–6.4 in rounds 2/3, logged per run in `prelim/*.load`. Only
Phase 2 numbers (`pass.sh` → `out/`) may be quoted in docs.

**Terms for writers.** Each one needs its analogy in the doc.
- **Main thread** (`CrRendererMain` in Chrome traces): the one thread that runs the page's JavaScript, style, layout and paint.
  - Analogy: the shop's only cashier. The stock room (the network process) can be busy without the cashier, but every box the cashier must unpack delays the queue.
  - Artifact: `Renderer / CrRendererMain 115.5/121.1ms`.
- **Heartbeat gap:** the time between ticks of a timer re-armed every 1 ms (`lib/probe.mjs`). Pages clamp the timer to about 4 ms, so an idle gap is 4.0–4.6 ms. A gap of 75 ms means the thread was busy for about 70 ms.
- **LoAF (long animation frame)** and **long task:** browser entries for frames or tasks over 50 ms. Chrome and Edge only.
- **Busy %:** the share of the download window that `CrRendererMain` spent in top-level tasks, from a Chromium trace (`trace-run.mjs`). An idle page measures 2%.
- **Mojo data pipe:** Chromium's shared-memory ring buffer between processes, 2 MiB here.
  - Analogy: a conveyor belt of fixed length. When nobody unloads it, loading stops.
- **Backpressure:** a full buffer makes the producer wait. In this lab it shows as the server's send timeline stalling.
- **Structured clone / transfer:** `postMessage` copies a value (serialized on the sender, rebuilt on the receiver). A transfer list moves an `ArrayBuffer` instead of copying it.

## 1. Answers

**1. Does purely downloading block or occupy the main thread?**
- **The transport, no — in all three engines.**
  - Sockets, TLS and HTTP parsing run in Chrome's network-service process on its IO thread (s1, s2), on Firefox's parent-process socket thread (s13), and in WebKit's Networking process (s18).
  - Lab: the network service IO thread was busy 6–76 ms per 256 MiB (l9).
- **Getting the bytes into the page is browser-specific.**
  - **Chrome and Edge:** the main thread does it. It reads the 2 MiB pipe in `SimpleWatcher` tasks and copies each chunk (s5–s9). Measured busy share: 56–98% of a loopback-speed 256 MiB download (idle 2%), and 8% at 50 MB/s (l9).
  - **Firefox:** off the main thread (s14–s16). `arrayBuffer()` of 256 MiB had a max gap of 6.1 ms (l2).
  - **Evidence:** l2, l9.
- **What a stall looks like.** Each of these was measured:
  - **(a) One long stall:**
    - Chrome `arrayBuffer()` of 256 MiB: the end copy, 37–87 ms in traces; heartbeat max 74.7 ms; LoAF 86 ms.
    - Chrome `text()` of 256 MiB: up to 165 ms.
    - `json()` of 64 MiB: 228–302 ms in Chrome, 235–239 ms in Firefox.
    - Firefox `text()` of 256 MiB: 536–576 ms.
  - **(b) Many short slices:**
    - Chrome reader loop: 900–3,700 tasks per 256 MiB, max task 3–4 ms, 56–64% busy.
    - With the eager buffer, the slices get longer: reader p99 gap 37.5 ms.
    - gzip by default: 100,776 tasks, 33% busy.
  - **(c) GC:** inside the `json()` task, a major GC of 28–31 ms plus 12 minor GCs totalling 26 ms. A reader loop leaves 85–220 MiB of short-lived chunks on the heap.
  - **(d) One-off allocations and copies:** the end copy in (a); `reader-keep-join` joins in 59–69 ms with a 512 MiB peak.
  - **(e) Clone of a worker's result:** see question 4.
  - **Evidence:** l2, l3, l9.

**2. Which body method is cheap for the main thread?**
- **`blob()` in Chrome or Edge:** the pipe goes straight to the browser's blob registry (s9, s12). Busy 2–3%, max gap 7.5 ms for 256 MiB and 5.6 ms for 1 GiB. This holds only when `blob()` is called less than 50 ms after the headers or the response is `no-store`; 200 ms late it was 15% busy (s8; l2, l3, l9).
- **Reader loop:** only short slices (s11, s22), but its slicing depends on the header (l3).
- **Firefox `arrayBuffer()`:** cheap — no copy at the end (s16; l2).
- **`text()`, `json()` and XHR are never cheap.** The conversion runs on the page's event loop by spec (s21) and in every engine (s10, s15).

**3. Does the network keep flowing while the main thread is busy?**
- **Chrome and Edge: no.** The server stalled at 5–6 MiB (pipe plus socket buffers) until a 1000 ms block ended (s2, s5; l6).
- **Firefox: also no**, when `arrayBuffer()` had just been called. Its start runnable needs the main thread (s15; l6).
- **A worker's download in Chrome, Edge and Firefox kept flowing** while the page was blocked, once the worker had started reading with a stream reader (l7).

**4. What does a dedicated Worker change?**
- **Chrome and Edge:** the whole fetch moves to the worker thread. Main thread 3% busy, `DedicatedWorker thread` 207 ms (l9).
- **Getting the result back:**
  - Transfer list: 0.2–2.3 ms on the main thread.
  - Clone of 256 MiB: 43–72 ms (Chrome), 145–216 ms max gap (Firefox).
  - A parsed 64 MiB JSON object: rebuilt on the main thread in one task. Chrome 218–252 ms, about the same as `json()` on the main thread. Firefox max gap 274–389 ms, more than its `json()` (235–239 ms) (s24; l8).
  - **Rule:** use a worker for parsing only when the page receives bytes, a typed array or a small result — not the parsed graph.
- **Firefox:** a worker's `arrayBuffer()`, `json()` and `text()` start on the page's main thread (s15). A 1000 ms page block delayed the worker's body to 1165–1188 ms (l7).
- **WebKit:** a worker's fetch goes through the page's main thread (s19). Source only; windowed runs pending.

**5. Where does gzip or brotli decoding happen?**
- **Chrome:** in the network service by default (s3, s4), or in a renderer thread-pool thread with the `RendererSideContentDecoding` field trial (913 ms busy there; main thread 16% instead of 33%) (l5, l9).
- **Firefox:** in the content process, off the main thread (s17; l5).

**6. A browser-handled download** (`<a download>`, attachment): the spec saves the response "in parallel" through implementation-defined steps (s25), so no page script runs per chunk. **Not measured** (see section 6).

**7. Server throughput** (so a slow server is not mistaken for a slow page): the runner's Node.js server reached 754–4,048 MB/s. It is always faster than the page except where the page applies backpressure (rate-limited, blocked and gzip cases) (l10).

## 2. Sources

All tier B URLs (no rule in `source-ranks.json`) are rated **Rank 1** under tier B rule 2: the project's own repository or docs, for a claim about that project.

Revisions read:
- **Chromium:** tag `158.0.8127.108` (the lab's Chrome build).
- **Firefox:** `FIREFOX_161_0_RELEASE` (the lab's Firefox 161.0), in the official Git repository `mozilla-firefox/firefox`.
- **WebKit:** tag `WebKit-7625.1.29`. The Playwright build 2311 reports WebKit 625.1.21+, a trunk build, and 7625.1.29 is the nearest tag, so WebKit lines may differ slightly.

Line numbers refer to those revisions. Spec URLs are tier A, Rank 1 (`*.spec.whatwg.org` rule).

| id | URL | Title / publisher / year | Rank | Exact quote (≤ 2 sentences) | Backs |
|---|---|---|---|---|---|
| dlb-s1 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/README.md (l. 44, 51) | Network Service README / Chromium / 2026 tag | 1 | "The out-of-process configuration is preferred for isolation and stability, and is the default on most platforms." / "*In the out-of-process case*: The network service runs on the IO thread of the utility process" | Chrome reads sockets in a separate process, on its IO thread |
| dlb-s2 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/net/docs/life-of-a-url-request.md (l. 301-308) | Life of a URLRequest / Chromium | 1 | "The URLLoader then grabs an IPC buffer from the pipe, and passes a 64KB body read request down through the URLRequest all the way down to the HttpStreamParser." / "The pipe may apply back pressure, to limit the amount of unconsumed data that can be in shared memory buffers at once." | Body goes to the renderer through a Mojo data pipe, 64 KB reads, backpressure |
| dlb-s3 | same file (l. 427-428) | Life of a URLRequest, Filters / Chromium | 1 | "As body bytes are received, they're passed through the filters at the URLRequestJob layer and the decoded bytes are passed back to the URLRequest::Delegate." | gzip/brotli decoded in the network service |
| dlb-s4 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/public/cpp/features.cc (l. 308-310) | network features / Chromium | 1 | `BASE_FEATURE(kRendererSideContentDecoding, base::FEATURE_DISABLED_BY_DEFAULT);` / "When non-zero, a Mojo data pipe of this size will be used between the decoding thread and the data receiving thread." | Renderer-side decoding exists, off by default (a field trial can enable it; the lab's fresh profile has no seed) |
| dlb-s5 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/public/cpp/loading_params.cc (l. 20) and …/services/network/url_loader.cc (l. 1241-1242) | loading params, URLLoader / Chromium | 1 | `constexpr uint32_t kLargerDataPipeAllocationSize = 2 * 1024 * 1024;` / `options.capacity_num_bytes = GetDataPipeDefaultAllocationSize(DataPipeAllocationSize::kLargerSizeIfPossible);` | Body pipe holds 2 MiB on 64-bit macOS (512 KiB on ChromeOS and 32-bit, l. 32-39) |
| dlb-s6 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/loader/fetch/data_pipe_bytes_consumer.cc (l. 45-47) | DataPipeBytesConsumer / Chromium | 1 | `watcher_(FROM_HERE, mojo::SimpleWatcher::ArmingPolicy::MANUAL, task_runner_)` | Renderer reads the pipe in `SimpleWatcher` callbacks on the loader's task runner (main thread for a page: l9) |
| dlb-s7 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/fetch_manager.cc (l. 814, 843-854) | FetchManager / Chromium | 1 | `response_has_no_store_header_ = response.CacheControlContainsNoStore();` / "BufferingBytesConsumer reads chunks from |bytes_consumer| as soon as they get available to relieve backpressure." | Fetch bodies are read eagerly on the context's `kNetworking` task runner unless the response is `no-store` (or the request has integrity) |
| dlb-s8 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/loader/fetch/buffering_bytes_consumer.cc (l. 16, 163-164, 236), …/buffering_bytes_consumer.h (l. 37), …/platform/runtime_enabled_features.json5 (l. 1027-1028) | BufferingBytesConsumer / Chromium | 1 | `constexpr int32_t kDelayMilliseconds = 50;` / "We intentionally return an empty handle here, because returning a DataPipe may activate back pressure." | Eager buffer starts 50 ms after headers, copies each chunk into a GC'd heap vector (`chunk->append_range(p)`), caps at 55 MiB (`kMaxBufferSize = 55 * 1024 * 1024`, feature `BufferedBytesConsumerLimitSize` status "stable"); once started, the pipe can no longer be handed over |
| dlb-s9 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/fetch_data_loader.cc (l. 54, 92, 224, 240, 501) | FetchDataLoader / Chromium | 1 | `buffer_->Append(data);` … `CHECK(buffer_->GetBytes(result->ByteSpan()));` / `consumer_->DrainAsBlobDataHandle();` … `registry->RegisterFromStream(` | `arrayBuffer()` appends chunks and copies everything into one new ArrayBuffer at the end; `blob()` hands the pipe to the blob registry; `text()`/`json()` decode per chunk |
| dlb-s10 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/body.cc (l. 197) | Body / Chromium | 1 | `FromJSONString(Resolver()->GetScriptState(), string);` | `json()` parses the whole string in one call on the page's thread |
| dlb-s11 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/body_stream_buffer.cc (l. 599) | BodyStreamBuffer / Chromium | 1 | `array = DOMUint8Array::CreateOrNull(base::as_bytes(buffer));` | A `response.body` reader gets a new `Uint8Array` copy per chunk |
| dlb-s12 | https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/storage/browser/blob/README.md (l. 23-24, 84) | Blob storage README / Chromium | 1 | "In Chrome, after blob creation the actual blob 'data' gets transported to and lives in the browser process." / "If the architecture is 64-bit and NOT Chrome OS or Android: `2GB`" | Blob bytes live in the browser process (memory up to 2 GB, then disk) |
| dlb-s13 | https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/netwerk/docs/necko_lingo.md (l. 181, 198) | Necko Lingo / Mozilla | 1 | "From the main process, a thread that handles opening and reading from the sockets for network communication." / "Abbreviation for Off Main Thread." | Firefox sockets on the parent-process socket thread; "OMT" (off main thread) delivery |
| dlb-s14 | https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/fetch/FetchDriver.cpp (l. 1419-1422, 1492) | FetchDriver / Mozilla | 1 | `// Try to retarget off main thread.` / `// NB: This can be called on any thread!` | Fetch body data delivered to a stream-transport-service queue |
| dlb-s15 | https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyConsumer.cpp (l. 317-318, 463, 543-549, 711, 716) | BodyConsumer / Mozilla | 1 | `aRv = aMainThreadEventTarget->Dispatch(r.forget(), NS_DISPATCH_NORMAL);` / `// Try to retarget, otherwise fall back to main thread.` | Body consumption starts with a main-thread runnable (also from a worker), reads off the main thread, and decodes text / parses JSON on the main thread (`BodyUtil::ConsumeText`, `BodyUtil::ConsumeJson`) |
| dlb-s16 | https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyUtil.cpp (l. 364) | BodyUtil / Mozilla | 1 | `JS::NewArrayBufferWithContents(aCx, aInputLength, std::move(aInput));` | Firefox `arrayBuffer()` adopts the filled buffer, no end copy |
| dlb-s17 | https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/netwerk/protocol/http/HttpChannelChild.cpp (l. 632, 721-722) | HttpChannelChild / Mozilla | 1 | `rv = DoApplyContentConversions(nextListener, getter_AddRefs(listener),` / "OnTransportAndData will be run on retargeted thread if applicable, however OnStatus/OnProgress event can only be fired on main thread." | Decompression in the content process inside the retargeted listener chain; progress still hops to the main thread per data message |
| dlb-s18 | https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/NetworkProcess/NetworkResourceLoader.cpp (l. 1710) and …/Source/WebKit/WebProcess/Network/WebResourceLoader.cpp (l. 97, 265) | NetworkResourceLoader, WebResourceLoader / WebKit | 1 | `sendDidReceiveDataMessage(buffer);` / `RELEASE_ASSERT(RunLoop::isMain());` | Networking process sends each chunk by IPC to the WebContent process's main-run-loop loader (inferred from asserts; unmeasured) |
| dlb-s19 | https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/loader/WorkerThreadableLoader.cpp (l. 183-188, 265) | WorkerThreadableLoader / WebKit | 1 | `ASSERT(isMainThread());` … `m_mainThreadLoader = DocumentThreadableLoader::create(` / `void WorkerThreadableLoader::MainThreadBridge::didReceiveData(const SharedBuffer& data)` | WebKit loads a worker's fetch on the page's main thread and posts each chunk to the worker |
| dlb-s20 | https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/Modules/fetch/FetchBodyConsumer.cpp (l. 436, 454) | FetchBodyConsumer / WebKit | 1 | `m_buffer.append(buffer);` / `return m_buffer.takeBufferAsArrayBuffer();` | WebKit appends chunks and builds the ArrayBuffer at the end |
| dlb-s21 | https://fetch.spec.whatwg.org/#body-fully-read (+ #concept-body-consume-body) | Fetch Standard / WHATWG / living, read 2026-12-03 | 1 | "Let successSteps given a byte sequence bytes be to queue a fetch task to run processBody given bytes, with taskDestination." / "Otherwise, queue a global task on the networking task source with taskDestination and algorithm." | `json()`'s parse and `text()`'s UTF-8 decode run in a task on the page's event loop |
| dlb-s22 | https://streams.spec.whatwg.org/#default-reader-read | Streams Standard / WHATWG | 1 | "Resolve promise with «[ "value" → chunk, "done" → false ]»." | One promise (microtask turn) per chunk |
| dlb-s23 | https://xhr.spec.whatwg.org/#the-send()-method | XMLHttpRequest Standard / WHATWG | 1 | "If not roughly 50ms have passed since these steps were last invoked, then return." / "Append bytes to this's received bytes." | XHR `progress` about every 50 ms; all bytes accumulated |
| dlb-s24 | https://html.spec.whatwg.org/multipage/web-messaging.html#message-port-post-message-steps | HTML Standard / WHATWG | 1 | "Let deserializeRecord be StructuredDeserializeWithTransfer(serializeWithTransferResult, targetRealm)." | A posted value is rebuilt in a task on the receiving thread |
| dlb-s25 | https://html.spec.whatwg.org/multipage/links.html#handle-as-a-download | HTML Standard / WHATWG | 1 | "Run implementation-defined steps to save response for later use." | Browser-handled downloads save outside page script (the step runs "in parallel") |

## 3. Lab results (PRELIMINARY)

**Builds:** Chrome 158.0.8127.108 and Edge 158.0.4370.45 (`--headless=new` plus the three anti-throttling flags), and Firefox 161.0 headless (`privacy.reduceTimerPrecision=false`, set by the runner, applies to every Firefox time). All ran on macOS 26.1, Apple M2.

**Page server:** the runner's Node.js process on 127.0.0.1, HTTP/1.1, no TLS.

**Command forms:**
- One case: `sh tools/timed.sh sh download-browser/prelim-one.sh <out> sh download-browser/case.sh <browser> <variant> <size> [rate] [extra]`.
- Rounds 2/3, inside one lock hold: `ROUND2=1 sh tools/timed.sh sh download-browser/prelim.sh '<filter>'` and `sh tools/timed.sh sh download-browser/prelim-gzip.sh`.
- Traces: `DLB_CASE='{…}' node download-browser/trace-run.mjs --browser=chrome`.

**Uptime:** logged before and after every run, inside the lock, in `prelim/<run>.load`.

**Dates and rounds:**
- **Round 1:** 2026-12-03 00:04–00:14, every body sent `Cache-Control: no-store`, in `prelim/run1-nostore/`.
- **Rounds 2/3:** 00:15–00:34, `no-cache` by default plus explicit `nostore` cases.

**Full tables:** `prelim/summary-round2.txt`, `prelim/summary-traces-round2.txt` and `prelim/run1-nostore/summary-round1.txt`. Values below are copied exactly from the JSON lines.

- **dlb-l1 — calibration** (`calib`: 20, 50, 100 and 250 ms `busyWait` at known times):
  - **Chrome:** `"gapP50":4.6,"gapMax":250.2,"gapsOver16":4,"gapsOver50":3`, LoAF `"count":3,"maxDuration":254.7`, longtask `"count":3,"max":250`. Uptime before `load averages: 6.36 5.41 4.47`, after `5.60 5.28 4.44`.
  - **Firefox:** `"gapP50":4.06,"gapMax":250.78,"gapsOver16":4,"gapsOver50":3`.
  - **Readings:** the heartbeat resolves every block from 20 ms up (within 0.5–4 ms). LoAF and long tasks report blocks of 50 ms or more; the 50 ms block counts in some runs. In a loaded round-1 run Firefox showed a spurious 80.6 ms gap.
- **dlb-l2 — main-thread variants, round 2:**

| Case | Browser | Max gap (ms) | p99 gap (ms) | Notes |
|---|---|---|---|---|
| `arrayBuffer` 256M | Chrome | 74.7 | 9.5 | window 304.6 ms, 881 MB/s, LoAF max 86.4, heap max 256.5 MiB |
| `arrayBuffer` 256M | Edge | 131.4 | 131.4 | — |
| `arrayBuffer` 256M | Firefox | 6.08 | 4.3 | window 143.4 ms |
| `arrayBuffer` 64M | Chrome | 39 | — | — |
| `blob` 256M | Chrome | 7.5 | 7.3 | heap max 0.6 MiB |
| `blob` 1G | Chrome | 5.6 | — | window 1763 ms |
| `blob` 256M | Firefox | 15.92 | — | — |
| `text` 256M | Chrome | 164.6 | 164.6 | LoAF 2 entries, max 166.9 |
| `text` 256M | Edge | 157 | — | — |
| `text` 256M | Firefox | 535.64 | — | — |
| `json` 64M | Chrome | 232.8 | — | `"items":703553` |
| `json` 64M | Firefox | 239.4 | — | — |
| `json-split` 64M | Chrome | 236.6 | — | text 63 ms, then parse 227.7 ms |
| `reader-discard` 256M | Chrome | 37.5 | 37.5 | 1,014 chunks, median 131,072 bytes, max 2,097,152 bytes, heap 92.7 MiB |
| `reader-discard` 1G | Chrome | 70.4 | — | ≥50 ms gaps: 3 |
| `reader-discard` 256M | Firefox | 4.58 | — | — |
| `reader-keep-join` 256M | Chrome | 73.2 | — | join 59.4 ms, heap 512.7 MiB |
| `xhr-arraybuffer` 256M | Chrome | 73.6 | — | 10 progress events |

  Round 1 (Firefox): `xhr-arraybuffer` max 72.14 ms; `reader-keep-join` join 68.9 ms; `json-split` text 170.9 ms, then parse 202.9 ms.
- **dlb-l3 — response header, Chrome 256M** (`no-cache` → `no-store`):
  - `reader-discard`: p99 37.5 → 5.3 ms, ≥16 ms gaps 3 → 0, window 104.6 → 76.4 ms.
  - `text`: max 164.6 → 75.8 ms.
  - `arrayBuffer`: max 74.7 → 73.1 ms, window 304.6 → 139.5 ms.
  - `blob-late`: bodyMs 724 → 344.7 ms, max gap 7.8 → 5.4 ms.
- **dlb-l4 — 50 MB/s rate limit, Chrome:**
  - `arrayBuffer` 256M: max 116.5 ms (at the end), p99 5.4 ms.
  - `reader-discard`: max 9.8 ms.
  - Trace (round 1): main thread 8% busy over 5.5 s; the end task 158.9 ms.
  - Firefox `arrayBuffer` at 50 MB/s (round 1): max 49.1 ms.
- **dlb-l5 — gzip, round 3** (random hex text, 1.83:1, 147 MB on the wire for 256 MiB):
  - **Chrome:** window 1738 ms, 154 MB/s decoded, max 210 ms at the end.
  - **Chrome with `rscd`:** window 1008 ms, max 125 ms.
  - **Edge:** max 154.9 ms.
  - **Firefox `arrayBuffer`:** max 14.7 ms. **Firefox `text`:** max 748.64 ms.
  - The older 13.5:1 body (`prelim/run2-lcg-gzip/`) is not representative.
- **dlb-l6 — main thread blocked 1000 ms.** Server timeline points are `[ms, bytes]`:
  - **Chrome `arrayBuffer-blocked-after-call`:** `[[0,1048576],[1003,6291456],[1053,191889408],[1080,268435456]]`.
  - **Chrome `arrayBuffer-main-blocked`:** `[1003,5242880]`.
  - **Edge:** `[1003,5242880]`.
  - **Firefox `blocked-after-call`:** `[[0,1048576],[1002,6291456],[1052,149946368],…]`.
  - **Firefox `main-blocked`, round 1:** `[1002,8388608]`.
- **dlb-l7 — worker download while the page is blocked:**
  - **`worker-main-blocked`:**
    - Chrome: worker timeline `[[2,1048576],[54,115081216],[105,255852544],[108,268435456]]`.
    - Edge: all bytes by 84 ms.
    - Firefox (round 1): all bytes by 290 ms. Every one of these was during the 1000 ms block.
  - **`worker-start-main-blocked`:**
    - Chrome: worker `"headersMs":8.2,"bodyMs":167.6`.
    - Firefox: worker `"headersMs":3.6,"bodyMs":1165` (round 3: 1172.2) while the server finished at 95 ms (`[95,268435456]`).
- **dlb-l8 — result delivery** (`deliverMs` = receive time on the page minus the worker's send time):
  - **Transfer:** Chrome 2.3 ms, Edge 0.2 ms, Firefox 1.4 ms (round 1); page max gap 5.4–8.96 ms.
  - **Clone, 256 MiB:** Chrome 42.8 ms (max gap 77.7), Firefox 195.6 ms (max 144.64), Edge (round 1) max 166.1.
  - **`worker-json-clone` 64M:** Chrome `"deliverMs":218.4`, max 254.7; Firefox 554, max 274.44; Edge (round 1) max 291.7.
  - **`worker-json-bytes`:** Chrome parse on the page 240.4 ms; Firefox 241.4 ms.
- **dlb-l9 — Chrome traces, round 2.** Main-thread busy share during the download, task count, longest task:
  - **idle:** 2% (37.5 ms of 1504 ms).
  - **`arrayBuffer` 256M:** 96%, 23 tasks. One `SimpleWatcher::OnHandleReady` task of 51.3 ms, plus the end task 36.7 ms. Network service IO thread 51 ms.
  - **`arrayBuffer` 256M `nostore`:** 78%, 2,716 tasks, end task 31.7 ms.
  - **`reader-discard` 256M:** 56%, 163 tasks, max 4.3 ms, microtask checkpoints 37.6 ms.
  - **`text` 256M:** 98%, one 149.5 ms `SimpleWatcher` task (`TextResourceDecoder::Decode` 18.2 ms inside it), end task 54.6 ms.
  - **`json` 64M:** 99%, one 235.5 ms task including `MajorGC 27.9`; 12 minor GCs totalling 26.4 ms.
  - **`blob-late`:** 15% (5,019 tasks). **`blob-late nostore`:** 3%.
  - **`worker-arrayBuffer-transfer`:** 3%; `DedicatedWorker thread` 207.5 ms.
  - **`worker-arrayBuffer-clone`:** 26%; `SerializedScriptValueFactory::deserialize 71.8 ms`.
  - **`gzip` (round 3):** 33%, 102,676 tasks (`SimpleWatcher::OnHandleReady ×100776`); network service IO thread 149.9 ms.
  - **`gzip+rscd`:** 16%; `Renderer / ThreadPoolForegroundWorker 913.2 ms`.
  - **Round 1 (`no-store`):** `worker-json-clone` deserialize 251.7 ms with 14 minor GCs totalling 49.2 ms; Edge `arrayBuffer` 86%, end task 102 ms.
- **dlb-l10 — server MB/s** (`serverMBps`): 754–4,048 unthrottled; 50 at the rate limit; 94–178 for gzip (the page was the bottleneck).

## 4. Mechanism notes (step by step)

1. **Transport is off the renderer** in every engine:
   - Chrome: the network-service utility process, on its IO thread (s1).
   - Firefox: the parent-process socket thread (s13).
   - WebKit: the Networking process (s18).
   - Lab: the IO thread was busy 6–76 ms per 256 MiB (l9).
2. **Chrome: from the network service to the pipe.** The network service writes the body into a 2 MiB Mojo pipe in reads of up to 64 KB, and stops when the pipe is full (s2, s5).
3. **Chrome: who empties the pipe.** In the renderer, `SimpleWatcher` callbacks on the loader's task runner read the pipe (s6). For a document that is the main thread's `kNetworking` runner (s7). Lab: hundreds to 100k `OnHandleReady` tasks on `CrRendererMain` (l9).
4. **Chrome: the eager buffer.** Unless the response says `no-store`, `BufferingBytesConsumer` starts 50 ms after the headers. It drains whatever is available into GC'd vectors, up to 55 MiB (s7, s8). This gives fewer, longer main-thread tasks: 23 tasks and a 51 ms slice versus 2,716 tasks (l3, l9).
5. **Chrome: what each consumer does with a chunk** (s9–s11):
   - `arrayBuffer()` and XHR: append, then copy everything once at the end.
   - `text()`: decode each chunk, build the string at the end.
   - `json()`: then parse in one call.
   - Reader: one `Uint8Array` and one promise per chunk.
   - `blob()` called early: the pipe goes to the browser's blob registry, and the bytes live in the browser process (s12).
6. **Chrome: a blocked main thread is backpressure.** It stops the network after about 5–6 MiB (l6).
7. **Firefox.** `FetchDriver` delivers body data off the main thread (s14). Each body method dispatches its start to the main thread, reads off it, and finishes on it (s15):
   - `arrayBuffer()`: adopts the buffer without a copy (s16; l2).
   - `text()` and `json()`: decode and parse the whole body on the main thread (l2: 536–576 ms).
   - Decompression runs in the retargeted chain (s17; l5). Progress notifications still hop to the main thread (cost not isolated).
8. **WebKit (source only).** Chunks arrive by IPC at a main-run-loop loader (s18) and the ArrayBuffer is built at the end (s20). A worker's fetch is loaded through the page's main thread (s19).
9. **Spec frame.** The body conversion and any posted value are processed in tasks on the receiving event loop (s21, s24). The per-chunk promise is a microtask (s22).
10. **Workers in Chromium.** The fetch runs on the worker thread (l9). Delivering the result costs the receiver either the transfer (about 1 ms) or a full deserialize (l8).

## 5. Edge cases and misconceptions

- **"Native code does it, so it is off the main thread" — false for Chrome.** The renderer-side copy loop is C++ running on `CrRendererMain` (s6, s9; l9).
- **"Move `json()` to a worker."** Posting the parsed object back costs the main thread about as much as parsing it there: Chrome 218–252 ms versus 228–302 ms, and Firefox is worse (l8, s24). Send bytes, a transferred buffer, or a small derived result instead.
- **The `Cache-Control` header changes Chrome's main-thread slicing.** `no-store` disables the eager buffer, so the reader loop's p99 drops from 37.5 to 5.3 ms (s7; l3).
- **`blob()` is off-thread only if called early.** Waiting more than 50 ms after the headers lets the eager buffer start, after which the pipe cannot be handed over (s8; l3, l9).
- **A heartbeat gap can be longer than the longest task.** In the reader trace the max task was 4.3 ms but the max heartbeat gap was 36.8 ms: networking tasks ran back to back before the timer task (l2, l9). Read a gap as "time until a timer could run".
- **A blocked page stops its own download in Chrome and Edge.** It is not just slower afterwards (l6).
- **Firefox workers depend on the page's main thread** to start `arrayBuffer()`/`json()`/`text()` (s15; l7). Workaround (lab: no stall): read `response.body` with a reader in the worker.
- **gzip in Chrome by default floods the main thread with tiny chunks:** 100,776 tasks for 256 MiB (l9). The `RendererSideContentDecoding` field trial changes where the decoding runs (s4; l5). The 154 MB/s throughput cause is not established.
- **Rate matters.** At 50 MB/s the Chrome main thread was only 8% busy, but the end copy of `arrayBuffer()` grew to 116–159 ms (l4; cause not examined).
- **`performance.memory` counts ArrayBuffer bytes in Chrome** (256.5 MiB peak), and counts 0.6 MiB for a blob whose bytes live in the browser process (l2; consistent with `JE-M11`).
- **Earlier rAF numbers missed some gaps.** Before 2026-12-03 00:35, rAF gap stats dropped a gap that began before the window, so in blocked variants Firefox showed `raf.max` 17.4 ms. Fixed; round-3 recheck: 1000 ms.

## 6. Unverified or open

- **Windowed runs not done:** Chrome `focused` and all WebKit (`pass.sh # WINDOWED`). The WebKit main-thread-worker claim (s19) and WebKit's per-chunk main-thread work (s18) are source-only.
- **Browser-handled download** (`<a download>`) not measured. Headless Chrome needs `Browser.setDownloadBehavior` over the DevTools protocol, or would save into the user's Downloads folder. Backed by s25 only. A 2-line addition to `trace-run.mjs` could measure it, with a git-ignored download folder.
- **HTTPS/TLS in browsers** not tested (the self-signed certificate is not trusted by the browsers). TLS runs in the network process per s1 and s13 only.
- **Firefox:** no GC or long-task observation (no LoAF, no DevTools-protocol tracing); the cost of progress runnables (s17) not isolated.
- **Chrome default gzip** throughput (154 MB/s) is unexplained.
- **Renderer non-JS memory** (Oilpan vectors, SharedBuffer) and browser-process blob memory were not measured.
- **Other platforms:** Windows, x64 and Android (where the data pipe is smaller and the network service may run in-process, s1, s5) are not covered.
- **Repetitions:** each prelim case ran once; Phase 2 runs core cases ×3.

## 7. Proposed outline for deep dive B (browser part)

- **1. Mental model**
  - **### Three jobs in a download:** transport, delivery into the page, conversion. Uses s1, s13, s18, l9.
  - **### Five shapes of main-thread cost:** stall, slices, GC, one-off copy, clone. Uses l1, l2, l9.
- **2. Concept architecture**
  - **### Process and thread map per engine** (table). Uses s1, s2, s5, s13, s14, s18, s19.
  - **### What each body method does where** (table). Uses s9–s12, s15, s16, s20.
- **3. How it works**
  - **### Chrome: pipe, `SimpleWatcher`, eager buffer, end copy.** Uses s2, s5–s9, l9.
  - **### `blob()` and the browser-process blob store.** Uses s9, s12, l2, l3.
  - **### Firefox: off-main reading, main-thread start and finish.** Uses s14–s17, l2, l6, l7.
  - **### WebKit (source).** Uses s18–s20.
  - **### Content decoding.** Uses s3, s4, s17, l5.
  - **### Workers: where the fetch runs; transfer versus clone.** Uses s19, s24, l7, l8.
- **4. Worked examples**
  - **### 256 MiB `arrayBuffer()` in Chrome, trace walk-through.** Uses l2, l9.
  - **### 64 MiB `json()` with GC inside.** Uses l2, l9.
  - **### Worker `json()` plus `postMessage`.** Uses l8.
  - **### Block the page, watch the server stall.** Uses l6, l7.
- **5. Reference & invariants**
  - **### Per-browser × variant table** (Phase 2 numbers).
  - **### Constants:** 2 MiB pipe, 64 KB reads, 50 ms buffer delay, 55 MiB cap, 2 GB blob memory, XHR progress every 50 ms. Uses s2, s5, s8, s12, s23.
- **6. Trade-offs, pitfalls & misconceptions**
  - The edge cases of section 5, plus calibration limits (l1).

**Analogies:**
- Stock room and cashier (network process and main thread).
- Conveyor belt of fixed length (data pipe and backpressure).
- Unpacking the whole delivery at the till (end copy).
- Shipping a fully assembled bookcase versus the flat pack (posting a parsed object versus transferring bytes).

**Artifacts:**
- The trace line `SimpleWatcher::OnHandleReady ×2673 54.5 ms` on `CrRendererMain`.
- The server timeline `[1003,5242880]`.
- `deliverMs 218.4`.
- The `BufferingBytesConsumer` constants.
- `case.sh` and `trace-run.mjs` command lines.
