<!-- Part of deep dive B (downloads-and-the-main-thread-deep-dive.md), area download-browser (W5): Chrome, Edge, Firefox, WebKit.
     Numbers: Phase 2 pass of 2026-12-03 (download-browser/out/): Chrome and Edge headless 08:07–08:19 and 09:51–09:59,
     Chrome focused window and WebKit visible window 09:47–09:51, Firefox 161.0.1 headless 10:03–10:34 (re-run after the first attempt failed: see the notes). One run at a time. -->

## 1. Mental model

### Browsers: the verdict on "downloading needs no Web Worker"

The hypothesis, for a page: a download does not occupy the page's main thread (the one thread that runs the page's JavaScript, style, layout and paint), because the browser's network threads do the work. Split into the same three claims as the server part, the browsers answer differently:

| Claim | Chrome 158 and Edge 158 (Blink) | Firefox 161.0.1 (Gecko) | WebKit (Playwright build 2311) |
|---|---|---|---|
| "Streaming a download never stalls the main thread for long" | Mostly: a body reader's largest gap was 18.1–31.8 ms over 256 MiB (mebibytes; 3 runs; Edge 68 ms, 1 GiB (gibibyte) in Chrome 131.5 ms), and the main thread was busy 63–64% of the download ✅[^db-lab] | Holds: body reader 4.5–7.8 ms over 256 MiB (3 runs) ✅[^db-lab] | Not tested as streaming: WebKit handed the 256 MiB body to the reader as one chunk; largest gap 78 ms ✅[^db-lab] |
| "The network work runs on background threads" | Half true. Sockets, HTTP (Hypertext Transfer Protocol) parsing and gzip decoding run in a separate network process ✅[^db-chr-netsvc] ✅[^db-chr-urlreq]; but the page's main thread pulls every body chunk out of a 2 MiB (mebibyte) shared-memory pipe and copies it ✅[^db-chr-pipeconsumer] ✅[^db-lab] | Mostly true: sockets on the parent process's socket thread ✅[^db-ff-lingo]; body chunks are read on a background task queue ✅[^db-ff-fetchdriver]; only the start and the finish of `arrayBuffer()`, `text()` and `json()` run on the main thread ✅[^db-ff-bodyconsumer] | Half true. Sockets in the Networking process ✅[^db-wk-netloader]; chunks are delivered to the page's process by message ✅[^db-wk-resloader], and a worker's fetch is loaded through the page's main thread ✅[^db-wk-workerloader] ✅[^db-lab] |
| "So no worker is needed" | Only for `blob()` (bytes go to the browser process) and readers that keep nothing. `arrayBuffer()`, `text()` and `json()` stalled 101–269 ms per call ✅[^db-lab] | Mostly: `arrayBuffer()` (4.2 ms in 2 of 3 runs) and `blob()` (4.4–5.8 ms) leave the main thread free; `text()` (573–1,386 ms) and `json()` (234–267 ms) do not ✅[^db-lab] | No: even a worker's download waits for the page's main thread ✅[^db-lab] |

In one sentence: in every browser the bytes cross the network without the page, but Chrome and Edge make the page's main thread unpack every chunk, every browser converts the whole body (`text()`, `json()`) on the thread that asked, and in WebKit a worker does not take the download off the page's main thread.

### The stock room, the conveyor belt and the cashier

**Analogy:** the network process is a stock room; the page's main thread is the shop's only cashier. In Chrome a conveyor belt of fixed length (the Mojo data pipe, 2 MiB) runs from the stock room to the till, and the cashier must take each box off the belt and unpack it between customers. When the cashier is busy, the belt fills and the stock room stops loading. In Firefox a helper unpacks the boxes in the back and calls the cashier only to open and close the order. In WebKit the stock room sends boxes in batches, and even an order placed by a second cashier (a worker) is handed over through the first cashier's till.

**Artifact:** a Chrome trace of `fetch()` + `arrayBuffer()` of 256 MiB (`out/trace-chrome-arrayBuffer-256M-1.out`), time each thread spent in tasks during the download ✅[^db-lab]:
```text
Renderer / CrRendererMain 159 ms of 166 ms (96%), 482 tasks
Service: network.mojom.NetworkService / Chrome_ChildIOThread 45.9 ms
main events: SimpleWatcher::OnHandleReady ×263 95.3 ms
```
`CrRendererMain` is the page's main thread; the network service's IO (input/output) thread read the sockets; `SimpleWatcher::OnHandleReady` is the main thread taking data off the pipe.

### The same kinds of cost, in a page

The server part's four kinds of main-thread cost apply unchanged; browsers add a fifth, made visible by workers:

| Kind | What it looks like in a page | Example from the browser lab ✅[^db-lab] |
|---|---|---|
| (a) One long stall | One heartbeat gap, one long task (over 50 ms), one long animation frame (LoAF, a frame whose work took over 50 ms) | Chrome `json()` of 64 MiB: one gap of 234–251 ms (3 runs) |
| (b) Many short slices | Main thread busy most of the time, small gaps | Chrome body reader, 256 MiB: 63–64% busy in 1,006–3,800 tasks of at most 4.7 ms |
| (c) Garbage-collection (GC) pauses | Inside other tasks, longer with big object graphs | Chrome `json()`: a 30.2 ms major GC and 12 minor GCs (22.8 ms) inside the parse task |
| (d) One-off work at the end | A long task right before the body promise resolves | Chrome `arrayBuffer()` of 256 MiB without the eager buffer: the final copy, 116.1 ms in a trace |
| (e) Structured-clone deserialization | A long task when a worker's `message` arrives | Chrome: a 64 MiB JSON (JavaScript Object Notation) object posted from a worker: largest gap 244.1–252.7 ms (3 runs); the deserialize task took 263.9 ms in a trace |

## 2. Concept architecture

### Browsers: who does what during a download

From source at the pinned revisions (Chromium tag `158.0.8127.108`, Firefox `FIREFOX_161_0_RELEASE`, WebKit `WebKit-7625.1.29`) and the lab:

| Step | Chrome and Edge | Firefox | WebKit |
|---|---|---|---|
| Read the socket, TLS (Transport Layer Security), HTTP parsing | network service process, IO thread ✅[^db-chr-netsvc] | parent process, socket thread ✅[^db-ff-lingo] | Networking process ✅[^db-wk-netloader] |
| gzip / brotli decoding | network service by default ✅[^db-chr-urlreq]; a renderer thread-pool thread with the `RendererSideContentDecoding` feature ✅[^db-chr-features] ✅[^db-lab] | content process, off the main thread ✅[^db-ff-channelchild] | ⚠️ unverified (not read; the lab only shows the page's gaps) |
| Hand the bytes to the page's process | 2 MiB Mojo data pipe, reads of up to 64 KB (kilobytes) ✅[^db-chr-urlreq] ✅[^db-chr-loadparams] | inter-process messages to a background task queue ✅[^db-ff-fetchdriver] | one message per chunk; bodies over 1 MB (megabyte) typed `application/octet-stream` (or audio, video) batched every 50 ms ✅[^db-wk-netloader] ✅[^db-wk-loaderstrategy] |
| Take each chunk into the page | **main thread** ✅[^db-chr-pipeconsumer] ✅[^db-lab] | background queue ✅[^db-ff-bodyconsumer] | main run loop of the page's process ✅[^db-wk-resloader] (inferred from its assertions) |
| Start a body method | main thread (the document's networking task runner) ✅[^db-chr-fetchmgr] | **main thread**, also for a worker's call ✅[^db-ff-bodyconsumer] | main thread ⚠️ unverified (not read; follows from the row above) |
| Join the chunks (`arrayBuffer()`) | main thread: one more copy at the end ✅[^db-chr-dataloader] | background; adopted without a copy ✅[^db-ff-bodyutil] | page's thread: buffer built at the end ✅[^db-wk-bodyconsumer] |
| Decode text, parse JSON | main thread ✅[^db-chr-body] | main thread ✅[^db-ff-bodyconsumer] | main thread ✅[^db-lab] |
| Keep a `Blob` | browser process ✅[^db-chr-blob] | ⚠️ unverified (not read) | ⚠️ unverified (not read) |
| A worker's `fetch` | the worker thread ✅[^db-lab] | the worker thread, but the body methods start on the page's main thread ✅[^db-ff-bodyconsumer] ✅[^db-lab] | loaded by a loader on the page's main thread, chunks posted to the worker ✅[^db-wk-workerloader] ✅[^db-lab] |

### What each body method costs the page's main thread

| Method | Chrome and Edge | Firefox | WebKit |
|---|---|---|---|
| `blob()` | almost nothing, if called within 50 ms of the headers (bytes go to the browser process) | nothing measurable: 4.4–5.8 ms for 256 MiB (3 runs) | a 65 ms gap for 256 MiB (1 run) |
| `arrayBuffer()`, XHR (XMLHttpRequest) `arraybuffer` | every chunk read and copied, plus a final copy | start and finish only | gap 56–59 ms for 256 MiB (1 run each) |
| `response.body` reader | one `Uint8Array` copy and one promise per chunk | per-chunk promise only | one chunk for the whole body here |
| `text()` | per-chunk decoding plus the final string | whole-body decoding at the end | 413 ms gap for 256 MiB (1 run) |
| `json()` | as `text()`, then one parse | as `text()`, then one parse | 282 ms gap for 64 MiB (1 run) |

Sources: §3; numbers: §4 ✅[^db-lab].

### Names to look for in a Chromium trace

| Process / thread | Did what in the lab ✅[^db-lab] |
|---|---|
| `Renderer / CrRendererMain` | the page's main thread: pipe reads (`SimpleWatcher::OnHandleReady`), text decoding (`TextResourceDecoder::Decode`), the final join (`ResponseBodyLoader::DidFinishLoadingBody`), JSON parsing, deserializing worker messages (`SerializedScriptValueFactory::deserialize`) |
| `Service: network.mojom.NetworkService / Chrome_ChildIOThread` | socket reads and writes into the pipe: 12–75 ms per 256 MiB |
| `Renderer / DedicatedWorker thread` | a worker's fetch and `arrayBuffer()` |
| `Renderer / ThreadPoolForegroundWorker` | gzip decoding when `RendererSideContentDecoding` is on: 859 ms for 256 MiB |
| `Browser / ThreadPoolForegroundWorker` | blob storage: 190 ms for a 256 MiB `blob()` |

## 3. How it works

### Chrome and Edge: the network service and the 2 MiB data pipe

1. **Where the sockets are.** The network service runs out of process on desktop: "The out-of-process configuration is preferred for isolation and stability, and is the default on most platforms." It runs on "the IO thread of the utility process" ✅[^db-chr-netsvc].
2. **How the body leaves it.** The network service writes the body into a Mojo data pipe (a shared-memory ring buffer between two processes): "The URLLoader then grabs an IPC buffer from the pipe, and passes a 64KB body read request down through the URLRequest all the way down to the HttpStreamParser." ✅[^db-chr-urlreq]
3. **How big the pipe is.** `constexpr uint32_t kLargerDataPipeAllocationSize = 2 * 1024 * 1024;` is the size the URL loader asks for ✅[^db-chr-loadparams] ✅[^db-chr-urlloader] (ChromeOS and 32-bit builds use 512 KiB, kibibytes).
4. **Backpressure.** "The pipe may apply back pressure, to limit the amount of unconsumed data that can be in shared memory buffers at once." ✅[^db-chr-urlreq] A full pipe stops the network service from reading the socket.

### Chrome and Edge: the main thread empties the pipe

1. **Who reads the pipe.** Blink's `DataPipeBytesConsumer` is woken by a `mojo::SimpleWatcher` that runs on the task runner it was given: `watcher_(FROM_HERE, mojo::SimpleWatcher::ArmingPolicy::MANUAL, task_runner_)` ✅[^db-chr-pipeconsumer]. For a page, the fetch uses the document's networking task runner: `GetExecutionContext()->GetTaskRunner(TaskType::kNetworking)` ✅[^db-chr-fetchmgr], which is the main thread.
2. **What the trace shows.** Every 256 MiB body produced hundreds to thousands of `SimpleWatcher::OnHandleReady` tasks on `CrRendererMain` (263 for `arrayBuffer()`, 502 for a body reader, 97,253 with gzip) ✅[^db-lab].
3. **Consequence.** While the main thread runs something else, nobody empties the pipe: the download stops after about 5 MiB (§4) ✅[^db-lab].

### Chrome and Edge: the eager buffer and `Cache-Control: no-store`

1. **Eager reading.** For a fetch, Blink wraps the body in a `BufferingBytesConsumer`, which "reads chunks from |bytes_consumer| as soon as they get available to relieve backpressure." ✅[^db-chr-fetchmgr]
2. **When it is skipped.** Only when the response carries `Cache-Control: no-store` or the request has an integrity value: `response_has_no_store_header_ = response.CacheControlContainsNoStore();` ✅[^db-chr-fetchmgr].
3. **Its rules.** It starts 50 ms after the headers (`constexpr int32_t kDelayMilliseconds = 50;`), copies each chunk into a garbage-collected heap vector (`chunk->append_range(p);`), and stops at 55 MiB (`kMaxBufferSize = 55 * 1024 * 1024`, with the feature `BufferedBytesConsumerLimitSize` marked "stable") ✅[^db-chr-buffering]. Its read loop takes everything the pipe holds in one task.
4. **What changes in the lab.** With the default `no-cache` header, the body reader's largest gap was 18.1–31.8 ms (3 runs); with `no-store`, 7.7 ms (1 run) ✅[^db-lab]. One more copy and fewer, longer tasks: 1,006 tasks against 3,800 in the two traces ✅[^db-lab].

### Chrome and Edge: what each body method does per chunk

- **`arrayBuffer()`** appends every chunk (`buffer_->Append(data);`), then allocates one `ArrayBuffer` and copies the whole body into it (`CHECK(buffer_->GetBytes(result->ByteSpan()));`) ✅[^db-chr-dataloader]. That final copy is one task: 59.8 ms (with the eager buffer) and 116.1 ms (with `no-store`) in two traces of 256 MiB ✅[^db-lab].
- **`text()`** decodes each chunk (`Append(decoder_->Decode(base::as_bytes(buffer)))`) ✅[^db-chr-dataloader] and builds the string at the end; **`json()`** then parses it in one call: `FromJSONString(Resolver()->GetScriptState(), string);` ✅[^db-chr-body].
- **A `response.body` reader** gets a new `Uint8Array` per chunk: `array = DOMUint8Array::CreateOrNull(base::as_bytes(buffer));` ✅[^db-chr-streambuf], and each `read()` settles one promise: "Resolve promise with «[ "value" → chunk, "done" → false ]»." ✅[^db-streams-spec]
- **XHR** appends every chunk ("Append bytes to this's received bytes.") and fires `progress` about every 50 ms ✅[^db-xhr-spec]; Chrome's trace showed 7,158 `ResponseBodyLoader::OnStateChange` events and a 58.2 ms final task ✅[^db-lab].
- **The spec frame:** `json()` and `text()` convert a fully read body in a task on the page's event loop: "Let successSteps given a byte sequence bytes be to queue a fetch task to run processBody given bytes, with taskDestination." ✅[^db-fetch-spec]

### Chrome and Edge: `blob()` goes to the browser process

`blob()` first tries to take the body without reading it (`consumer_->DrainAsBlobDataHandle();`), and otherwise hands the data pipe itself to the browser's blob registry (`registry->RegisterFromStream(`) ✅[^db-chr-dataloader]. "In Chrome, after blob creation the actual blob 'data' gets transported to and lives in the browser process." ✅[^db-chr-blob] Once the eager buffer has started, the pipe can no longer be handed over: "We intentionally return an empty handle here, because returning a DataPipe may activate back pressure." ✅[^db-chr-buffering] So `blob()` keeps the bytes off the main thread only when it is called within 50 ms of the headers, or the response is `no-store` (§4) ✅[^db-lab].

### Chrome and Edge: content decoding

"As body bytes are received, they're passed through the filters at the URLRequestJob layer and the decoded bytes are passed back to the URLRequest::Delegate." ✅[^db-chr-urlreq] That layer is in the network service. Chromium 158 also has `BASE_FEATURE(kRendererSideContentDecoding, base::FEATURE_DISABLED_BY_DEFAULT);`, which moves decoding to "the decoding thread" in the renderer ✅[^db-chr-features]; a field trial can turn it on, and the lab's fresh profiles had no field-trial configuration. Lab: by default a 256 MiB gzip body reached the page's main thread as 97,253 pipe reads; with the feature on, 4,598 ✅[^db-lab].

### Firefox: reading off the main thread, start and finish on it

1. **Sockets** are read by the socket thread: "From the main process, a thread that handles opening and reading from the sockets for network communication." ✅[^db-ff-lingo]
2. **Delivery to the page's process** goes to a background task queue: `// Try to retarget off main thread.` and, in `OnDataAvailable`, `// NB: This can be called on any thread!` ✅[^db-ff-fetchdriver]. Decompression runs in the content process inside the same listener chain (`rv = DoApplyContentConversions(nextListener, getter_AddRefs(listener),`) ✅[^db-ff-channelchild].
3. **A body method starts on the main thread.** `BodyConsumer` dispatches its start there, also when a worker called it: `aRv = aMainThreadEventTarget->Dispatch(r.forget(), NS_DISPATCH_NORMAL);` ✅[^db-ff-bodyconsumer]. It then reads off the main thread again: `// Try to retarget, otherwise fall back to main thread.` ✅[^db-ff-bodyconsumer]
4. **The finish runs on the main thread.** `arrayBuffer()` adopts the filled buffer without a copy (`JS::NewArrayBufferWithContents(aCx, aInputLength, std::move(aInput));`) ✅[^db-ff-bodyutil]; `text()` and `json()` decode (and parse) the whole body there (`BodyUtil::ConsumeText`, `BodyUtil::ConsumeJson`) ✅[^db-ff-bodyconsumer].
5. **Progress** still hops to the main thread per data message: "OnTransportAndData will be run on retargeted thread if applicable, however OnStatus/OnProgress event can only be fired on main thread." ✅[^db-ff-channelchild] Its cost was not isolated.

The source was read at `FIREFOX_161_0_RELEASE`; the Phase 2 runs used Firefox 161.0.1 (a dot release; the files were not re-read at its tag).

### WebKit: the Networking process, 50 ms batches, and workers routed through the page

1. **Chunks by message.** The Networking process sends each chunk to the page's process (`sendDidReceiveDataMessage(buffer);`) ✅[^db-wk-netloader], to a `WebResourceLoader` whose methods assert the main run loop (`RELEASE_ASSERT(RunLoop::isMain());`) ✅[^db-wk-resloader].
2. **Batching.** For a fetch or XHR whose response is larger than 1 MB and typed audio, video or `application/octet-stream`, the Networking process buffers the data and sends it as one contiguous buffer when a timer fires ✅[^db-wk-netloader]; the timer is `mediaMaximumBufferingTime { 50_ms }` ✅[^db-wk-loaderstrategy]. The lab's binary body was `application/octet-stream`, and a body reader received the whole 256 MiB as one chunk ✅[^db-lab].
3. **The body** is appended in the page's process (`m_buffer.append(buffer);`) and becomes an `ArrayBuffer` at the end (`return m_buffer.takeBufferAsArrayBuffer();`) ✅[^db-wk-bodyconsumer].
4. **A worker's fetch goes through the page's main thread.** `WorkerThreadableLoader` creates the real loader in a task that asserts `ASSERT(isMainThread());`, then `m_mainThreadLoader = DocumentThreadableLoader::create(`, and forwards each chunk in `MainThreadBridge::didReceiveData` ✅[^db-wk-workerloader]. The lab confirms it (§4): with the page blocked for 1000 ms, a worker's response headers arrived after 1000 ms, and a worker that was already reading received all its bytes only after the block ✅[^db-lab].

### Workers and `postMessage`: transfer versus structured clone

A value posted to another thread is rebuilt in a task on the receiving side: "Let deserializeRecord be StructuredDeserializeWithTransfer(serializeWithTransferResult, targetRealm)." ✅[^db-html-messaging] An `ArrayBuffer` in the transfer list moves without a copy; anything else is copied, and the page pays the deserialization on its main thread. For a parsed JSON object that is about as long as parsing it (§4) ✅[^db-lab]. Transfer rules in Node.js: [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md) (`JN-W3`).

## 4. Worked examples

### The browser lab in one paragraph

The runner (`tools/browser-run.mjs`) opens one page in a real browser with a throwaway profile; the page and its data come from a Node.js server in the runner's process on 127.0.0.1, so serving bytes never runs in the page ✅[^db-lab]. The server (`download-browser/routes.mjs`) sends N bytes of random data (`application/octet-stream`), ASCII text, about 64 MiB of JSON (703,553 objects), or a gzip body of random hex text (about 1.8 times smaller), optionally at 50 MB/s (megabytes per second), with `Cache-Control: no-cache` (default) or `no-store`. The page (`dlb-main.mjs`) runs a 1 ms timer heartbeat (`lib/probe.mjs`), records `requestAnimationFrame` (rAF) gaps, `long-animation-frame` (LoAF) and `longtask` entries (Chrome and Edge), `performance.memory`, and the variant's own timings; the server reports its MB/s and a send timeline. `trace-run.mjs` records a Chromium trace over the DevTools protocol and sums the time each thread spent in tasks. Phase 2: Chrome 158.0.8127.108 and Edge 158.0.4370.45 headless (3 runs of the core cases, 1 of the rest), the same Chrome in a focused visible window (1 run), WebKit (Playwright build 2311, WebKit 625.1.21+) in a visible window (1 run), Firefox 161.0.1 headless (3 runs of the core cases, 1 of the rest). One-minute load averages: Chrome headless 2.05–6.91 (load gate not reached in 5 of 50 runs), Edge 2.14–2.61, traces 1.93–6.55 (gate not reached in 4 of 17), Chrome focused 1.97–3.30, WebKit 2.22–2.84, Firefox 2.06–17.04 (load gate not reached in 29 of 41 runs; the worst run, 17.04, was one `worker-arrayBuffer-clone` run).

### Calibration: what each method reports for a known block

`busyWait` blocks of 20, 50, 100 and 250 ms inside the page; one-minute load 2.05–2.73 over these runs ✅[^db-lab]:

| Browser (runs) | Idle gap p50 (ms) | Largest gap for the 250 ms block (ms) | Gaps ≥ 16 ms / ≥ 50 ms | LoAF entries / largest (ms) |
|---|---|---|---|---|
| Chrome headless (3) | 4.5–4.6 | 250.1–250.2 | 4 / 3 | 3 / 254.6–263.7 |
| Edge headless (1) | 4.5 | 250.2 | 4 / 3 | 2 / 250.1 |
| Chrome focused window (1) | 4.6 | 250.2 | 5 / 3 | 3 / 254.6 |
| WebKit visible window (1) | 8 | 256 | 4 / 3 | not supported |
| Firefox headless (3) | 4.1 | 250.4–252.4 | 4–6 / 3 | not supported |

The heartbeat resolved every block from 20 ms up; LoAF and long tasks report blocks of 50 ms and more. WebKit gave whole milliseconds and an idle gap of 8 ms, so its heartbeat cannot see blocks under about 8 ms ✅[^db-lab]. Firefox times are read with `privacy.reduceTimerPrecision=false` (set by the runner).

### 256 MiB into a page: one row per body method

Largest heartbeat gap (ms) during the download, with the number of runs in brackets. One-minute load: Chrome headless 2.05–6.91, Edge 2.14–2.61, Chrome focused 1.97–3.30, Firefox 2.64–6.04, WebKit 2.22–2.84 ✅[^db-lab]:

| Body method | Chrome headless | Edge headless (1) | Chrome focused (1) | Firefox headless | WebKit visible (1) |
|---|---|---|---|---|---|
| `blob()` | 5.4–8.9 (3) | 5.5 | 5.3 | 4.4–5.8 (3) | 65 |
| `blob()`, 1 GiB | 5.5 (1) | — | — | 7.3 (1) | — |
| `arrayBuffer()` | 101–179.9 (3); long task 94–103 | 81.7 | 136.5 | 4.2 in 2 of 3; 77.3 in the third | 59 |
| `arrayBuffer()`, `no-store` | 117.7 (1) | — | — | — | — |
| body reader, chunks discarded | 18.1–31.8 (3) | 68 | 44.5 | 4.5–7.8 (3) | 78 |
| body reader, `no-store` | 7.7 (1) | — | — | — | — |
| body reader, 1 GiB | 131.5 (1) | — | — | — | — |
| reader keeping chunks, joined at the end | 136.3 (1; join 131.9 ms) | — | — | 70.1 (1; join 68.2 ms) | 74 (join 39 ms) |
| XHR `arraybuffer` | 72.2 (1) | — | — | 40 (1) | 56 |
| `text()` (ASCII) | 215.2–269.4 (3) | 205.4 | 97.6 | 572.5–1,385.5 (3) | 413 |
| `text()`, `no-store` | 121.2 (1) | — | — | — | — |
| `json()`, 64 MiB | 234–250.9 (3) | 238.1 | 242.3 | 233.5–266.6 (3) | 282 |

Where the gap fell: in Chrome the `arrayBuffer()` and `text()` gaps began 5–86 ms into a 195–327 ms download and ran into the final copy; that is the eager buffer's read loop plus the end-of-body work. With `no-store` the `arrayBuffer()` gap began at 43 ms and ended with the body ✅[^db-lab]. Memory (`performance.memory.usedJSHeapSize` peak): 256.5–256.6 MiB for `arrayBuffer()` and `text()`, 0.6 MiB for `blob()` (the bytes live in the browser process), 165.9–169.6 MiB for a body reader that kept nothing, 778.8 MiB for a 1 GiB reader, 512.7 MiB for keep-and-join ✅[^db-lab].

### A Chrome trace: where the time went

One trace run per case (one-minute load 1.93–6.55; the load gate was not reached in 4 of the 17 traces); busy = time `CrRendererMain` spent in tasks during the download ✅[^db-lab]:

| Case | Main thread busy | Tasks | Longest task | Other threads |
|---|---|---|---|---|
| idle page (heartbeat only) | 3% (39.2 of 1,504 ms) | 543 | 2.2 ms | — |
| `blob()` | 2% (4.2 of 211 ms) | 90 | 2.6 ms | browser thread pool 190.3 ms (blob storage) |
| `blob()` called 200 ms late | 21% (111.2 of 539 ms) | 4,945 | 2.4 ms | the same, plus the main thread copying the eagerly buffered body back out |
| `blob()` 200 ms late, `no-store` | 3% (13.4 of 408 ms) | 162 | 3.1 ms | — |
| `arrayBuffer()` | 96% (159 of 166 ms) | 482 | 59.8 ms (final copy) | network IO thread 45.9 ms |
| `arrayBuffer()`, `no-store` | 93% (199.7 of 215 ms) | 1,132 | 116.1 ms (final copy) | network IO thread 31.1 ms |
| body reader | 64% (74.9 of 116 ms) | 1,006 | 4.7 ms | network IO thread 53.8 ms |
| body reader, `no-store` | 63% (67.8 of 108 ms) | 3,800 | 2.3 ms | network IO thread 12.2 ms |
| `text()` | 98% (269 of 275 ms) | 23 | 185.4 ms (`TextResourceDecoder::Decode` 34.8 ms inside) | — |
| XHR `arraybuffer` | 28% (144.7 of 519 ms) | 3,440 | 58.2 ms (final) | — |
| `json()`, 64 MiB | 99% (283.9 of 286 ms) | 28 | 233.1 ms (major GC 30.2 ms inside) | — |
| worker, `arrayBuffer()` transferred | 2% (4 of 181 ms) | 75 | 1.6 ms | `DedicatedWorker thread` 178.1 ms |
| worker, `arrayBuffer()` cloned | 20% (60.7 of 304 ms) | 100 | 56 ms (`SerializedScriptValueFactory::deserialize` 55.4) | worker 199.4 ms |
| worker, `json()` object posted | 33% (269.3 of 808 ms) | 208 | 263.9 ms (deserialize, 14 minor GCs 51.5 ms inside) | worker 299.4 ms |
| Edge `arrayBuffer()` | 94% (236.8 of 252 ms) | 2,224 | 97.9 ms (final copy) | network IO thread 52.7 ms |

Tracing slows the page, so take times from the heartbeat tables and the split of work from this one. A heartbeat gap can be longer than the longest task: tasks of the networking queue ran back to back before the timer got a turn ✅[^db-lab].

### 64 MiB of JSON: the parse is the block, with GC inside

`json()` of 64 MiB: largest gap 234–250.9 ms in Chrome (3 runs), 238.1 ms in Edge, 242.3 ms in the focused window, 233.5–266.6 ms (3 runs) in Firefox, 282 ms in WebKit ✅[^db-lab]. Split in two steps (`text()`, then `JSON.parse`, 1 run): 97.1 ms of reading and decoding, then a 208 ms parse in Chrome; 178.9 ms, then a 175.3 ms parse in Firefox ✅[^db-lab]. The trace puts a 30.2 ms major GC and 12 minor GCs (22.8 ms) inside the parse task ✅[^db-lab]. The server part measured the same order of cost for `JSON.parse` of 100 MB in Node.js, Bun and Deno.

### Block the page for 1000 ms: does the download keep going?

The page ran `busyWait(1000)` right after `arrayBuffer()` was called (`arrayBuffer-blocked-after-call`), or right after the headers (`arrayBuffer-main-blocked`); the server logged `[ms since its first write, bytes sent]` every 50 ms; one-minute load 2.29–6.75 over these runs ✅[^db-lab]:

| Browser | Server timeline | Reading |
|---|---|---|
| Chrome headless (3 runs) | `[1003,5242880]`, `[1004,5242880]`, `[1004,5242880]`: 5 MiB sent, then nothing until the block ended | the main thread empties the pipe; a blocked page stops its download |
| Chrome focused (1) | `[[0,1048576],[1002,4194304],[1053,177209344],[1093,268435456]]` | same |
| Edge (1) | `[1004,5242880]` | same |
| Firefox (3 runs) | `[1004,5242880]`, `[1002,5242880]`, `[1018,5242880]` | the start of `arrayBuffer()` waits for the main thread (§3), so the body is not being read yet |
| WebKit (1) | `[[0,1048576],[51,264241152],[51,268435456]]` | everything sent during the block; the body promise resolved 47 ms after it |

With the block right after the headers, WebKit's server sent 154 MB in the first 51 ms and the rest by 174 ms, during the block ✅[^db-lab].

### Workers: what moves and what comes back

Worker variants: the worker fetches and posts the result; `deliverMs` = the page's receive time minus the worker's send time. One-minute load: Chrome 2.63–3.57, Edge 2.28–2.49, WebKit 2.31–2.76, Firefox 3.06–17.04 (one clone run at 17.04, which explains the wide Firefox clone range) ✅[^db-lab]:

| Case | Chrome headless (3) | Edge (1) | Firefox | WebKit (1) |
|---|---|---|---|---|
| `arrayBuffer()` 256 MiB, transferred: page's largest gap / `deliverMs` | 5.4–8.3 / 1.3–2.5 | 5.4 / 0.3 | 4.4–8 / 0.6–0.8 (3) | 9 / 1 |
| the same, cloned (no transfer list) | 64.9–100 / 43.7–54.7 | 58.5 / 54.6 | 97.1–232.8 / 166.5–340.2 (3) | 110 / 222 |
| `json()` 64 MiB, object posted back | 244.1–252.7 / 207.4–218 | 281.2 / 226.7 | 260.8–314.9 / 521.7–600.1 (3) | 228 / 864 |
| `json()` on the page, for comparison | 234–250.9 | 238.1 | 233.5–266.6 ms (3 runs) | 282 |
| raw JSON bytes transferred, parsed on the page | parse 245 ms (1) | — | parse 247.3 ms (1) | — |

Blocking the page for 1000 ms while the worker downloads ✅[^db-lab]:

| Browser | Worker reading with a body reader, page blocked after the headers | Worker's `arrayBuffer()`, page blocked right after asking |
|---|---|---|
| Chrome headless (1) | all 268,435,456 bytes by 116 ms, during the block | headers 6.8 ms, body 164.4 ms |
| Chrome focused (1) | all bytes by 111 ms | — |
| Firefox (1 run) | all bytes by 266 ms, during the block | headers 20.3 ms, body 1,188 ms (the server had sent everything by 98 ms) |
| WebKit (1) | worker timeline `[[1063,268435456]]`: nothing until the block ended, although the server had sent everything by 50 ms | headers after 1000 ms, then body 231 ms |

### gzip: which thread inflates

256 MiB of random hex text sent as gzip (1.83:1), `arrayBuffer()`, 1 run each; one-minute load 2.19–6.09 ✅[^db-lab]:

| Browser | Page MB/s (decoded) | Largest gap (ms) | Where the decoding ran |
|---|---|---|---|
| Chrome, default | 149 | 182 (end) | network service; the page's main thread took 97,253 pipe reads (37% busy in a trace) |
| Chrome, `RendererSideContentDecoding` on | 273 | 111.2 (end) | renderer thread pool, 859.3 ms; main thread 21% busy, 4,598 pipe reads |
| Firefox | 314 | 4.6 | off the main thread (source) |
| WebKit | 333 | 128 | ⚠️ unverified (no trace) |

Why Chrome's default path delivered the decoded body in such small pieces and so slowly is ⚠️ unverified (the network service's decoder was not traced in detail).

### At 50 MB/s, a network-like rate

256 MiB at 50 MB/s takes 5.4 s; Chrome headless, 1 run each, one-minute load 2.29–2.6 ✅[^db-lab]: a body reader's largest gap was 14.2 ms; `arrayBuffer()` showed nothing until the end and then one 254.4 ms gap. Firefox `arrayBuffer()` at 50 MB/s: largest gap 11.9 ms (1 run, one-minute load 8.8–9.14). A slower link spreads the per-chunk work thin but leaves the end-of-body copy, as in the server part.

### Runnable: measuring a download in a page

An excerpt of the lab's page script (`download-browser/dlb-main.mjs` lines 197–200, 219–220, 224–227 and the variant at 71–75), with comments added and the memory and rAF lines left out. These lines ran in every Phase 2 run as part of the page; on their own they need the script's helpers (`now`, `sleep`, `keep`, `url`), so the runnable form is the page itself, started by the commands below:
```js
// long animation frames and long tasks (Chrome, Edge)
const sup = (globalThis.PerformanceObserver && PerformanceObserver.supportedEntryTypes) || [];
const loafs = sup.includes('long-animation-frame') ? [] : null; const lts = sup.includes('longtask') ? [] : null;
if (loafs) new PerformanceObserver((l) => loafs.push(...l.getEntries())).observe({ type: 'long-animation-frame', buffered: true });
if (lts) new PerformanceObserver((l) => lts.push(...l.getEntries())).observe({ type: 'longtask', buffered: true });
// the download window, with the 1 ms heartbeat of lib/probe.mjs
const hb = startHeartbeat({ intervalMs: 1, longGapMs: 50 });
performance.mark('dlb:start'); const tStart = now();
// … one variant, for example:
//   const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
//   const ab = await r.arrayBuffer(); const tB = now(); keep = ab;
const tEnd = now(); performance.mark('dlb:end');
await sleep(300);                       // late work (GC, the final copy) still lands in the window
const gaps = hb.stop();                 // gapP50, gapP99, gapMax, gapsOver16/50, longSpans, openGapMs
```
Run one case (each command ran in the Phase 2 pass through `tools/quiet.sh`; `case.sh` starts headless Chrome on the lab page and lists the variants):
```sh
sh download-browser/case.sh chrome arrayBuffer 256M          # browser, variant, size [rate] [gzip,nostore,rscd]
DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node download-browser/trace-run.mjs --browser=chrome
```

### Runnable: a worker that transfers the bytes back

An excerpt of `download-browser/dlb-worker.mjs` (lines 8–9, 11, 24–25 and 30; the heartbeat and the other modes left out, a comment added), the path the mode `arrayBuffer-transfer` takes; the whole file ran as the worker in every Phase 2 worker case:
```js
self.onmessage = async (e) => {
  const { mode, url } = e.data; const now = () => performance.now();
  const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
  // …
  payload = await r.arrayBuffer(); facts.bodyMs = r1(now() - tH); facts.bytes = payload.byteLength;
  if (mode !== 'arrayBuffer-clone') transfer = [payload];
  // …
  self.postMessage({ facts, payload, sentAt }, transfer);   // transfer list: moved, not copied
};
```

## 5. Reference & invariants

### Verdict per browser and body method

Largest main-thread gap (ms), Phase 2; runs and load as in §4 ✅[^db-lab]:

| Body method | Chrome (3 runs unless 1) | Edge (1) | Firefox | WebKit (1) | Cause |
|---|---|---|---|---|---|
| `blob()` 256 MiB | 5.4–8.9 | 5.5 | 4.4–5.8 (3) | 65 | Chrome, Edge: none (browser process) |
| body reader 256 MiB | 18.1–31.8 | 68 | 4.5–7.8 (3) | 78 | slices (Chrome 63–64% busy) |
| `arrayBuffer()` 256 MiB | 101–179.9 | 81.7 | 4.2 in 2 of 3; 77.3 in the third | 59 | Chrome, Edge: reads + final copy on the main thread |
| `text()` 256 MiB | 215.2–269.4 | 205.4 | 572.5–1,385.5 (3) | 413 | decoding on the main thread |
| `json()` 64 MiB | 234–250.9 | 238.1 | 233.5–266.6 (3) | 282 | parse + GC |
| worker, bytes transferred | 5.4–8.3 | 5.4 | 4.4–8 | 9 | none |
| worker, parsed object posted | 244.1–252.7 | 281.2 | 260.8–314.9 | 228 | deserialization (kind e) |
| page blocked 1000 ms | download stops at 5 MiB | stops at 5 MiB | stops at 5 MiB (body method not started) | keeps going | who empties the buffers |

### Constants

| Constant | Value | Source |
|---|---|---|
| Chromium body pipe | 2 MiB (512 KiB on ChromeOS and 32-bit) | ✅[^db-chr-loadparams] |
| Chromium network read size | up to 64 KB | ✅[^db-chr-urlreq] |
| Blink eager buffer | starts 50 ms after the headers, up to 55 MiB, skipped for `no-store` | ✅[^db-chr-buffering] ✅[^db-chr-fetchmgr] |
| Chrome blob memory | 2 GB on 64-bit desktop, then disk | ✅[^db-chr-blob] |
| XHR `progress` | about every 50 ms | ✅[^db-xhr-spec] |
| WebKit batching | 50 ms, for fetch/XHR bodies over 1 MB typed audio, video or `application/octet-stream` | ✅[^db-wk-netloader] ✅[^db-wk-loaderstrategy] |

### Invariants

- Turning the whole body into one value (`text()`, `json()`, a cloned message) runs in one task on the thread that asked, in every browser ✅[^db-fetch-spec] ✅[^db-html-messaging] ✅[^db-lab].
- In Chrome and Edge, every chunk of a page's fetch is read on the page's main thread, except a `blob()` body handed over before the eager buffer starts ✅[^db-chr-pipeconsumer] ✅[^db-chr-dataloader] ✅[^db-lab].
- In Firefox every body method starts on the page's main thread, also for a worker ✅[^db-ff-bodyconsumer].
- In WebKit every fetch, also a worker's, is loaded through the page's main thread ✅[^db-wk-workerloader] ✅[^db-lab].
- A transferred `ArrayBuffer` costs the receiver about 1 ms; a clone costs a copy of the whole value ✅[^db-lab].

## 6. Trade-offs, pitfalls & misconceptions

### "Native code does it, so it is off the main thread"

In Chrome and Edge the per-chunk work is C++, and it runs on `CrRendererMain`: 96% busy during a 256 MiB `arrayBuffer()` ✅[^db-chr-pipeconsumer] ✅[^db-lab]. "Done by the browser" says which language, not which thread.

### Moving `json()` to a worker and posting the object back

The page then deserializes the object in one task, about as long as parsing it: 207–218 ms against 234–251 ms in Chrome; in WebKit the delivery took 864 ms ✅[^db-lab] ✅[^db-html-messaging]. Post a summary, the fields the page needs, or transferred bytes.

### `Cache-Control` changes how Chrome slices the work

With `no-cache` (or no header) Chrome's eager buffer reads in bursts: the body reader's largest gap was 18.1–31.8 ms, against 7.7 ms with `no-store` ✅[^db-chr-fetchmgr] ✅[^db-lab]. It also decides whether a late `blob()` stays off the main thread (21% against 3% busy) ✅[^db-lab].

### `blob()`: cheap in Chrome and Edge (when called early) and in Firefox, not in WebKit

Chrome and Edge: 2% busy and no gap over 9 ms for 256 MiB, when `blob()` runs within 50 ms of the headers ✅[^db-chr-buffering] ✅[^db-lab]. WebKit showed a 65 ms gap for the same call ✅[^db-lab]. Firefox: 4.4–5.8 ms (3 runs) ✅[^db-lab].

### A blocked page stops its own download in Chrome and Edge

The pipe holds 2 MiB; after about 5 MiB the server could not send more until a 1000 ms block ended, in all 5 Chromium runs ✅[^db-lab]. WebKit kept receiving during the block ✅[^db-lab]. Firefox stopped too when the page blocked right after calling `arrayBuffer()` (3 of 3 runs at 5 MiB), because that call starts on the main thread ✅[^db-ff-bodyconsumer] ✅[^db-lab].

### In WebKit a worker does not isolate a download from the page

A worker's download received nothing until the page's 1000 ms block ended, and its headers arrived only after the block when the page blocked right after asking ✅[^db-wk-workerloader] ✅[^db-lab]. Keep the page's main thread free even when the download runs in a worker.

### In Firefox a worker's `arrayBuffer()` needs the page's main thread to start

✅[^db-ff-bodyconsumer] With the page blocked for 1000 ms right after asking, the worker got its headers in 20.3 ms but its `arrayBuffer()` took 1,188 ms, although the server had sent everything by 98 ms ✅[^db-lab]. A worker that reads `response.body` with a reader kept going (all bytes by 266 ms during a block) ✅[^db-lab].

### A heartbeat gap is not one task

In a body-reader trace the longest task was 4.7 ms, but the heartbeat saw gaps of 16.1 ms: networking tasks ran back to back before the timer task ✅[^db-lab]. Read a gap as "how long a timer waited", and use a trace to find the tasks.

### gzip in Chrome: tens of thousands of tiny tasks

By default a 256 MiB gzip body reached the page as 97,253 pipe reads (37% busy) and only 149 MB/s ✅[^db-lab]. With the `RendererSideContentDecoding` field trial the decoding moved to a renderer pool thread and the page reached 273 MB/s ✅[^db-chr-features] ✅[^db-lab]. A user's Chrome may be in either group.

### A body reader that keeps nothing still fills the heap

Each chunk is a new `Uint8Array` ✅[^db-chr-streambuf]: `usedJSHeapSize` peaked at 165.9–169.6 MiB for 256 MiB and 778.8 MiB for 1 GiB ✅[^db-lab]. The garbage is collected later, in pauses of the page.

### A slower link does not remove the final copy

At 50 MB/s Chrome's `arrayBuffer()` showed no gap until the end, then 254.4 ms (1 run) ✅[^db-lab].

### A browser-handled download runs no page code per chunk

When the browser itself saves the file (`<a download>`, a response with `Content-Disposition: attachment`), the HTML Standard says the user agent should "Run implementation-defined steps to save response for later use.", in steps that run in parallel with the page ✅[^db-html-download]. No body method and no per-chunk event reaches the page. Not measured: headless Chrome would have needed a download folder set over the DevTools protocol, or would have saved into the user's Downloads folder ⚠️ unverified for main-thread cost.

### Headless and windowed Chrome agree on the shape

The focused window gave the same pattern as headless (`blob()` 5.3 ms, `arrayBuffer()` 136.5 ms, `json()` 242.3 ms, worker transfer 5.5 ms; 1 run each) ✅[^db-lab]. WebKit ran only windowed; Firefox only headless.

## References (part)

- [Network Service README (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/README.md) — Chromium project, 2026. Rank 1 (tier B: the project's own repository). Backs: §1, §2, §3: out-of-process network service on the IO thread (L44, L51). [^db-chr-netsvc]
- [Life of a URLRequest (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/net/docs/life-of-a-url-request.md) — Chromium project, 2026. Rank 1 (tier B). Backs: §1, §2, §3, §5: data pipe, 64 KB reads, backpressure (L301–308); filters in the network service (L427–428). [^db-chr-urlreq]
- [`services/network/public/cpp/features.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/public/cpp/features.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §2, §3, §6: `kRendererSideContentDecoding` disabled by default (L308–310). [^db-chr-features]
- [`services/network/public/cpp/loading_params.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/public/cpp/loading_params.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §2, §3, §5: 2 MiB pipe, 512 KiB on ChromeOS and 32-bit (L16–45). [^db-chr-loadparams]
- [`services/network/url_loader.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/url_loader.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §3: the body pipe asks for the larger size (L1241–1242). [^db-chr-urlloader]
- [`data_pipe_bytes_consumer.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/loader/fetch/data_pipe_bytes_consumer.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §1, §2, §3, §5, §6: pipe read by a `SimpleWatcher` on the given task runner (L43–47). [^db-chr-pipeconsumer]
- [`fetch_manager.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/fetch_manager.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §3, §5, §6: eager buffer unless `no-store` (L814, L842–858), networking task runner (L854). [^db-chr-fetchmgr]
- [`buffering_bytes_consumer.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/loader/fetch/buffering_bytes_consumer.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §3, §5, §6: 50 ms delay (L16), copy per chunk (L236), no pipe once buffering (L163–164); 55 MiB cap in `buffering_bytes_consumer.h` (L37), feature status in `runtime_enabled_features.json5` (L1027–1028). [^db-chr-buffering]
- [`fetch_data_loader.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/fetch_data_loader.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §2, §3, §5: `arrayBuffer()` append and final copy (L224, L240), `blob()` drain and `RegisterFromStream` (L54, L92), per-chunk text decoding (L501). [^db-chr-dataloader]
- [`body.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/body.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §2, §3: `json()` parses in one call (L197). [^db-chr-body]
- [`body_stream_buffer.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/body_stream_buffer.cc) — Chromium project, 2026. Rank 1 (tier B). Backs: §3, §6: one `Uint8Array` per chunk (L599). [^db-chr-streambuf]
- [Blob storage README (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/storage/browser/blob/README.md) — Chromium project, 2026. Rank 1 (tier B). Backs: §2, §3, §5: blob data lives in the browser process (L23–24); 2 GB in memory on 64-bit desktop (L84). [^db-chr-blob]
- [Necko Lingo (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/netwerk/docs/necko_lingo.md) — Mozilla, 2026. Rank 1 (tier B). Backs: §1, §2, §3: socket thread of the main (parent) process (L198); OMT (L181). [^db-ff-lingo]
- [`dom/fetch/FetchDriver.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/fetch/FetchDriver.cpp#L1419-L1423) — Mozilla, 2026. Rank 1 (tier B). Backs: §1, §2, §3: body delivery retargeted off the main thread (L1419–1423, L1492). [^db-ff-fetchdriver]
- [`dom/base/BodyConsumer.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyConsumer.cpp#L317-L318) — Mozilla, 2026. Rank 1 (tier B). Backs: §1, §2, §3, §5, §6: start dispatched to the main thread (L317–318), off-main reading (L543–549), text and JSON on the main thread (L711, L716). [^db-ff-bodyconsumer]
- [`dom/base/BodyUtil.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyUtil.cpp#L364) — Mozilla, 2026. Rank 1 (tier B). Backs: §2, §3: `arrayBuffer()` adopts the buffer (L364). [^db-ff-bodyutil]
- [`netwerk/protocol/http/HttpChannelChild.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/netwerk/protocol/http/HttpChannelChild.cpp#L632) — Mozilla, 2026. Rank 1 (tier B). Backs: §2, §3: decompression in the content process (L632); progress on the main thread (L721–722). [^db-ff-channelchild]
- [`NetworkResourceLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/NetworkProcess/NetworkResourceLoader.cpp#L962-L978) — WebKit project, 2026. Rank 1 (tier B). Backs: §1, §2, §3, §5: batching rule for fetch/XHR media and octet-stream bodies over 1 MB (L962–978), buffer and timer (L1183–1185, L1682–1697), one message per chunk otherwise (L1710). [^db-wk-netloader]
- [`WebLoaderStrategy.h` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/WebProcess/Network/WebLoaderStrategy.h#L104) — WebKit project, 2026. Rank 1 (tier B). Backs: §2, §3, §5: `mediaMaximumBufferingTime { 50_ms }` (L104). [^db-wk-loaderstrategy]
- [`WebResourceLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/WebProcess/Network/WebResourceLoader.cpp#L265) — WebKit project, 2026. Rank 1 (tier B). Backs: §1, §2, §3: chunk receipt in the page's process (L265), main-run-loop assertions (L97). [^db-wk-resloader]
- [`WorkerThreadableLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/loader/WorkerThreadableLoader.cpp#L183-L190) — WebKit project, 2026. Rank 1 (tier B). Backs: §1, §2, §3, §5, §6: a worker's fetch loaded on the main thread (L183–188), chunks forwarded (L265–267). [^db-wk-workerloader]
- [`FetchBodyConsumer.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/Modules/fetch/FetchBodyConsumer.cpp#L430-L455) — WebKit project, 2026. Rank 1 (tier B). Backs: §2, §3: append, `ArrayBuffer` at the end (L436, L454). [^db-wk-bodyconsumer]
- [Fetch Standard, "fully read" and "consume body"](https://fetch.spec.whatwg.org/#body-fully-read) — WHATWG, living standard (read 2026-12-03). Rank 1. Backs: §3, §5: the conversion runs in a fetch task on the page's event loop. [^db-fetch-spec]
- [Streams Standard, `ReadableStreamDefaultReader.read()`](https://streams.spec.whatwg.org/#default-reader-read) — WHATWG, living standard. Rank 1. Backs: §3: one promise per chunk. [^db-streams-spec]
- [XMLHttpRequest Standard, `send()`](https://xhr.spec.whatwg.org/#the-send()-method) — WHATWG, living standard. Rank 1. Backs: §3, §5: bytes appended; `progress` about every 50 ms. [^db-xhr-spec]
- [HTML Standard, message port post message steps](https://html.spec.whatwg.org/multipage/web-messaging.html#message-port-post-message-steps) — WHATWG, living standard. Rank 1. Backs: §3, §5, §6: deserialization on the receiving side. [^db-html-messaging]
- [HTML Standard, handle as a download](https://html.spec.whatwg.org/multipage/links.html#handle-as-a-download) — WHATWG, living standard. Rank 1. Backs: §6: a browser-handled download is saved by implementation-defined steps in parallel. [^db-html-download]
- Lab: `research/javascript/event-loop-blocking/download-browser/` (`routes.mjs`, `page.js`, `dlb-main.mjs`, `dlb-worker.mjs`, `case.sh`, `trace-run.mjs`, `pass.sh`, `aggregate.mjs`, `summarize.mjs`; outputs in `out/`), Phase 2 pass of 2026-12-03: Chrome 158.0.8127.108 and Edge 158.0.4370.45 headless (`--headless=new` with `--disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows`), Chrome 158 in a focused visible window, WebKit (Playwright build 2311, WebKit 625.1.21+) in a visible window, Firefox 161.0.1 headless (`privacy.reduceTimerPrecision=false`); macOS 26.1, Apple M2; page server in Node.js on 127.0.0.1 (HTTP/1.1, no TLS); one run at a time, 3 runs for core Chrome and Firefox cases, 1 for the rest; Firefox: the first attempt failed in every run (a staged update hung at each start) and the 41 Firefox runs were re-run on 161.0.1 at 10:03–10:34, all exit 0; Chromium and WebKit: 111 headless and 28 windowed runs, all exit 0; one-minute load 1.93–6.91 (Chromium and WebKit), 2.06–17.04 (load gate not reached in 29 of 41 runs; the worst run, 17.04, was one `worker-arrayBuffer-clone` run) (Firefox). Backs: every ✅[^db-lab]. [^db-lab]

## Notes for the assembler

- **Verdict for the Summary and the top of `## 1.`:** merge my table "Browsers: the verdict" into W4's runtime table (same three claims: background threads / no long stall / no worker needed). One sentence: in every browser the bytes cross the network without the page, but Chrome and Edge make the page's main thread unpack every chunk (63–96% busy at loopback speed), every browser converts the whole body (`text()`, `json()`) on the thread that asked (205–1,386 ms for 256 MiB of text, 234–282 ms for 64 MiB of JSON), and in WebKit a worker's download waits for the page's main thread.
- **Kinds of cost:** I reuse W4's (a)–(d) unchanged and add (e) structured-clone deserialization (worker results). W4's worker rows ("parsed object posted back", 180–482 ms) are kind (e) too: one table, five kinds.
- **Terms I define that others also define:** heartbeat gap (deep dive A owns it), LoAF and long task (W3, deep dive A), worker transfer versus clone (W4 uses the same words). Terms only here: Mojo data pipe, eager buffer (`BufferingBytesConsumer`), busy % from a Chromium trace, OMT (off main thread).
- **Cross-area facts to line up:** `json()` of large JSON blocks 230–450 ms in every runtime and browser (W4 §4, my §4); posting a parsed object from a worker costs about one parse (W4: 180–482 ms; here 207–264 ms in Chrome); the final `arrayBuffer()` copy exists in Node.js (W4: 88–108 ms) and Chrome (59.8–116.1 ms in traces), not in Bun, Deno or Firefox; at 50 MB/s the end copy stays (W4: Node.js 111–127 ms; Chrome 254.4 ms).
- **Phase 2 changed these Phase 1 conclusions:**
  - Chrome `arrayBuffer()` 256 MiB: largest gap 101–179.9 ms (3 runs), not about 75 ms; it starts during the transfer (the eager buffer's reads run back to back) and runs into the final copy. Long tasks 94–103 ms. Phase 1 called it "one stall at the end".
  - Chrome `text()` 256 MiB: 215.2–269.4 ms, not 165 ms; the biggest task was a 185.4 ms read-and-decode task, not the end.
  - Chrome body reader, 1 GiB: 131.5 ms and a 778.8 MiB heap peak, not 70 ms.
  - Chrome at 50 MB/s: final gap 254.4 ms, not 116.5 ms.
  - WebKit (new): a worker's download waits for the page's main thread (source claim confirmed); WebKit keeps receiving when the page is blocked (unlike Chrome); WebKit batched the binary body into one 256 MiB chunk; `blob()` is not cheap in WebKit (65 ms).
  - Firefox (161.0 in Phase 1, 161.0.1 in Phase 2): no conclusion changed. `arrayBuffer()` stayed free of gaps in 2 of 3 runs (the third, 3.6 times slower, had gaps of 69–77 ms mid-download: cause not examined); `text()` 256 MiB blocked 572.5–1,385.5 ms (Phase 1: 536–576); the worker start pitfall repeated (1,188 ms).
- **Not run or not counted:** browser-handled downloads (`<a download>`); HTTPS in browsers; Windows, x64, Android; Firefox windowed; WebKit headless; WebKit and Edge with 3 runs. In Firefox 29 of 41 runs did not reach the load gate (one-minute load up to 17.04): its ranges are wider than Chrome's.
- **Relative links** assume the doc sits in `knowledge/js-runtime/event-loop-blocking/`.
