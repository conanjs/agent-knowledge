---
schema: deep-dive/v1
topic: js-runtime/event-loop-blocking
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1, OpenSSL 3.5.9, undici 7.30.1), linux arm64 container", "Bun 1.4.5 (revision a7733435), linux arm64 container", "Deno 2.9.8 (V8 15.0.245.2, Tokio 1.47.1, hyper-util 0.1.21, rustls 0.23.40), linux arm64 container", "Chrome 158.0.8127.108 and Edge 158.0.4370.45 headless; Chrome 158 in a focused window", "Firefox 161.0.1 headless", "WebKit (Playwright build 2311, WebKit 625.1.21+) in a visible window, and headless for the browser-saved download and HTTPS cases", "lab 2026-12-03 on one Apple M2 laptop, macOS 26.1, one run at a time; server runtimes at one-minute load 1.89–3.83 (the emulated-link pass 2.0–8.2), Chromium and WebKit 1.93–6.91 (the delay-proxy pass 2.22–5.32), Firefox 2.06–17.04 (its quiet re-run, 22:41–22:52: 1.53–2.48)", "second lab 2026-12-03 on a Windows 11 Pro x64 laptop (Intel Core i7-10750H, 12 logical CPUs): Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8 natively and in Docker Desktop's WSL2 VM (linux amd64), Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless; one run at a time, each started below 20 % total CPU", "the same Windows laptop, 2026-12-03 18:23–18:47: WebKit (Playwright build 2311, browserVersion 26.5) in a visible, focused window, and headless through Playwright's launcher (playwright-core 1.61.1) for the browser-saved download and HTTPS cases; one run at a time, each started below 20 % total CPU"]
last-updated: 2026-12-03
last-verified: 2026-12-03
synthesized-into:
  - { path: js-runtime/event-loop-blocking/downloads-and-the-main-thread.md, on: 2026-12-03 }
  - { path: js-runtime/event-loop-blocking/what-runs-on-the-event-loop-thread.md, on: 2026-12-03 }
tags: [event-loop, main-thread, blocking, download, fetch, streams, nodejs, bun, deno, chrome, edge, firefox, webkit, worker-threads, web-workers, structured-clone, libuv, tokio]
ranked-sources: true
---

# Downloads and the main thread: Node.js, Bun, Deno and browsers

## Summary
**TL;DR:** The claim that a download needs no worker because background threads do the network work is half right. Sockets and TLS (Transport Layer Security) are handled off the JavaScript thread only in browsers and in Bun's `fetch`. Node.js, Deno, Chrome, Edge and WebKit still hand every chunk to the main thread. They do it in short slices, so a streamed download over loopback never held a server runtime's timers for long: the largest gap was 4.5–21.6 ms over 1 GiB (gibibyte), plus a one-off 40–45 ms at Deno's first HTTPS (encrypted HTTP) request, though Deno's other sockets waited up to 109 ms ✅[^ds-lab]. The long stalls come from turning the whole body into one value on the thread that asked: Node.js `arrayBuffer()` copies 256 MiB (mebibytes) in 88–108 ms, `json()` of 64–100 MB (megabytes) blocks for 234–452 ms (186–190 ms in Firefox's quiet re-run), and deserializing a worker's posted object costs about one parse ✅[^ds-lab] ✅[^db-lab] ✅[^db-ff-quiet]. A worker removes these stalls only when its result comes back transferred or summarized. A second lab on a Windows 11 x64 laptop (natively and in WSL2, Windows Subsystem for Linux 2, containers; headless Chrome, Edge and Firefox) found the same thread placement and the same end-of-body stalls, slower in milliseconds on its slower CPU; natively, though, Node.js's loop turned only about every 25 ms while streaming, and Deno's `arrayBuffer()` ended with a 58–63 ms gap ✅[^lab-win]. WebKit on that laptop (build 2311, later the same day) kept its macOS behaviour, a download that goes on while the page is blocked and a worker's download routed through the page, but its heartbeat idled at Windows' 16 ms timer tick, and gzip, `text()` and `blob()` stalled the page far longer than the slower CPU explains (gzip 12,975–13,450 ms against 128 ms); why was not examined ✅[^lab-win].

**Use this when:** deciding whether a download in a server (Node.js, Bun, Deno) or a page (Chrome, Edge, Firefox, WebKit) needs a worker thread or Web Worker; explaining why a cheap endpoint or a page stutters while a large body arrives; choosing between `arrayBuffer()`, `text()`, `json()`, `blob()`, a body reader and streaming to a file; or reviewing code that posts large results between threads.

**Depth:** which thread reads the socket, decrypts TLS, parses HTTP (Hypertext Transfer Protocol), decompresses, and builds the body value in each runtime and browser. This is taken from source at the pinned tags, then checked by measurement: a heartbeat, a cheap endpoint called from another process, CPU (central processing unit) time per thread, Chromium traces, and GC (garbage collection) logs. It covers five kinds of main-thread cost, worker variants with transfer and with structured clone, a page blocked for 1000 ms, a 50 MB/s (megabytes per second) rate, an emulated link with a 20 ms round trip, or 50 ms with 1% loss (servers), gzip, and runnable snippets. A second lab on Windows 11 x64 (2026-12-03, Intel Core i7-10750H, 162 server and 72 page download runs under a CPU gate) repeated the core cases natively, in WSL2 containers and over a shaped WSL2 loopback (§4, "A second machine: Windows 11 x64"); it ran no HTTPS, gzip, 50 MB/s, 1 GiB, WebKit or windowed case. A WebKit part on the same laptop followed (18:23–18:47, 87 runs): every WebKit page case of the macOS lab, gzip, HTTPS and the 1 GiB browser-saved download included, in a visible window, and the browser-saved download and HTTPS cases headless through Playwright, as on macOS. How to measure blocking in general is the companion [deep dive A](measuring-event-loop-blocking-deep-dive.md).

## 1. Mental model

### The verdict, per runtime and browser

The hypothesis: "Purely downloading a file needs no worker thread or Web Worker, because network I/O (input/output) and buffering run on C++ or operating-system threads without occupying the main JavaScript thread." Split into four questions, the lab answers them like this. The numbers come from the lab's main pass (Phase 2: one run at a time, each behind a load gate that waited up to 50 s for the one-minute load average to fall below 3.0, then ran anyway), 3 runs per case unless the cell says otherwise. Firefox cells also give a re-run on a quiet machine, labelled "quiet re-run" (load gate below 2.0, reached in all 41 runs; see the caveat below the table) ✅[^db-ff-quiet]. All traffic stayed on one machine (loopback, no latency or loss); the servers were measured over HTTP and HTTPS, the pages over plain HTTP only.

| Runtime / browser | Network transport (socket, TLS, HTTP parsing) off the JavaScript thread? | Per-chunk delivery on the JavaScript thread? | Long stalls from end-of-body work? | What a worker changes |
|---|---|---|---|---|
| Node.js 24.22.1 | No: libuv polls and reads the socket on the loop thread; TLS and parsing run there too ✅[^ds-libuv-design] ✅[^ds-node-tls] | Yes: one JavaScript call per 64 KiB (kibibyte) read (16 KiB with TLS). At loopback speed ELU (event-loop utilization) was 0.97–0.98, with largest gaps of 6.9–19.6 ms over 1 GiB ✅[^ds-lab] | Yes: `arrayBuffer()` of 256 MiB 88–108 ms (two copies), `json()` of 100 MB 407–452 ms, binary `text()` of 256 MiB 2,927–2,956 ms ✅[^ds-lab] | Moves the per-chunk and end work: main-thread CPU 10–20 ms. A parsed object posted back costs 374–420 ms to deserialize (kind e) ✅[^ds-lab] |
| Bun 1.4.5 `fetch` | Yes: a thread named "HTTP Client" reads, decrypts, parses and decompresses ✅[^ds-bun-httpthread] | No for `arrayBuffer()`: main-thread CPU 0–20 ms for 256 MiB. A body reader gets 64 KiB chunks ✅[^ds-lab] | Only the parse: `json()` 239–298 ms. `arrayBuffer()` showed no gap over 4.8 ms ✅[^ds-lab] | Little to move but the parse. A posted object costs 180–200 ms ✅[^ds-lab] |
| Bun 1.4.5 `node:http` | No: `node:net`/`node:tls` sockets on the JavaScript thread ✅[^ds-bun-httpclient] | Yes: 510 KiB chunks, main-thread CPU 240–270 ms per 1 GiB ✅[^ds-lab] | Whatever your code does with the chunks | Not run |
| Deno 2.9.8 | No: one thread runs Tokio, hyper, rustls and gzip ✅[^ds-deno-tokio] | Yes: reads of 58–64 KiB (4 KiB after gzip). During a `node:http` download, other sockets waited up to 39–109 ms ✅[^ds-lab] | Only decode and parse: `json()` 356–385 ms; `arrayBuffer()` 8.5–11.6 ms ✅[^ds-lab] | Moves the work. Starting a worker blocked 38–46 ms, and a posted object 444–482 ms ✅[^ds-lab] |
| Chrome 158 / Edge 158 | Yes: the network service process ✅[^db-chr-netsvc] | Yes: the page's main thread takes every chunk out of a 2 MiB shared-memory pipe; 63–96% busy ✅[^db-chr-pipeconsumer] ✅[^db-lab] | Yes: `arrayBuffer()` of 256 MiB 101–180 ms (Edge 82 ms, 1 run), `text()` 205–269 ms, `json()` of 64 MiB 234–251 ms. `blob()` 5.4–8.9 ms ✅[^db-lab] | Moves it: a transferred result costs the page 5.4–8.3 ms; a posted object 244–253 ms ✅[^db-lab] |
| Firefox 161.0.1 | Yes: the socket thread of the parent process ✅[^db-ff-lingo] | No: chunks are read on a background queue; only the start, the finish and a progress notification per data message run on the main thread ✅[^db-ff-fetchdriver] ✅[^db-ff-bodyconsumer] ✅[^db-ff-channelchild] | `text()` of 256 MiB 573–1,386 ms, `json()` 234–267 ms. `arrayBuffer()` 4.2 ms in 2 of 3 runs ✅[^db-lab]. Quiet re-run, load gate 2.0: `text()` 111–130 ms, `json()` 186–190 ms, `arrayBuffer()` 4.2–4.4 ms in 3 of 3 runs ✅[^db-ff-quiet] | Moves the parse, but a worker's body method starts on the page's main thread. A posted object costs 261–315 ms ✅[^db-ff-bodyconsumer] ✅[^db-lab] (quiet re-run: 235–241 ms ✅[^db-ff-quiet]) |
| WebKit (Playwright 2311) | Yes: the Networking process ✅[^db-wk-netloader] | Yes: chunks arrive by message on the page's main run loop, batched every 50 ms for large binary bodies ✅[^db-wk-resloader] ✅[^db-wk-loaderstrategy] | `text()` 413 ms, `json()` 282 ms, `arrayBuffer()` 59 ms (1 run each) ✅[^db-lab]. Windows 11 x64, WebKit build 2311, 2026-12-03 (3 runs each): 1,652–2,445, 556–625 and 161–169 ms ✅[^lab-win] | Does not isolate: a worker's fetch is loaded through the page's main thread ✅[^db-wk-workerloader] ✅[^db-lab]; on Windows too ✅[^lab-win] |

Two browser cases were added after Phase 2, on the same machine (2026-12-03 11:23–11:56, 78 runs, all exit 0): HTTPS (encrypted HTTP) in Chrome, Edge and Firefox, and a download that the browser saves itself (`<a download>`) in Chrome, Edge, Firefox and WebKit; WebKit over HTTPS and a 1 GiB WebKit download followed at 13:31–14:06 (19 runs, all exit 0, one page error not counted). TLS added no new main-thread stall, and a browser-saved download left the page's main thread as idle as an empty page and kept flowing while the page was blocked (§3, §4) ✅[^db-lab].

Firefox caveat: 29 of the 41 Firefox runs started without reaching the load gate. The one-minute load was up to 15.3 when a run started (17.04 at most), median 4.0, while the owner used the machine, so the first Firefox ranges are wider than the others. A re-run of the same 41 runs on a quiet machine followed (2026-12-03 22:41–22:52, tracker T-167): each run waited for a one-minute load below 2.0, for up to 600 s, with the screen unlocked. All 41 reached that gate (35 without waiting, the longest wait 210 s) at a one-minute load of 1.53–1.98 when a run started (median 1.77), and all exited 0 ✅[^db-ff-quiet]. In §4's body-method and page-worker tables every re-run value was below the first runs' highest, and every 3-run range narrower, also where the first runs had reached the 3.0 gate: `json()` of 64 MiB 186.3–190.1 ms against 233.5–266.6 ms. The largest change in milliseconds was `text()` of 256 MiB, 110.9–129.9 ms against 572.5–1,385.5 ms ✅[^db-lab] ✅[^db-ff-quiet]. The verdicts of the Firefox row held ✅[^db-ff-quiet].

**Also measured on Windows x64.** A second lab on the same day ran the core server and page cases on a Windows 11 x64 laptop: natively, in WSL2 containers, and over a shaped WSL2 loopback; pages headless in Chrome, Edge and Firefox (§4, "A second machine") ✅[^lab-win]. Every row of the table above that it could repeat held there (WebKit and HTTPS were not run in that part; WebKit, HTTPS included, followed later, see below): Bun's `fetch` kept the main thread almost idle, Deno and Node.js did the network work on it, the end-of-body steps blocked the thread that asked, Chrome and Edge paid `arrayBuffer()`'s final copy on the page while Firefox did not, and a blocked page stopped its own `fetch` download in all three browsers ✅[^lab-win]. Three conditions differ:
- **Native Node.js streams in turns of about 25 ms**, not in slices of a few milliseconds: libuv's Windows loop runs timers once after several rounds of completed reads (§3) ✅[^lab-win] ✅[^ds-libuv-wincore].
- **Native Deno's `arrayBuffer()` ends with a 58–63 ms gap**, which the containers did not show ✅[^lab-win].
- **Milliseconds are not comparable:** the laptop's CPU took 1.8–2.6 times as long as the M2 to parse and clone, so compare orders and ratios between runtimes, not raw times ✅[^lab-win].

**WebKit on the same laptop** (Windows 11 x64, WebKit build 2311, 2026-12-03 18:23–18:47; a visible window, and headless through Playwright for the browser-saved download and HTTPS cases; 3 runs per case) ✅[^lab-win]: the WebKit row held. A page blocked for 1000 ms kept receiving its own download, a worker's download waited for the page's main thread, and HTTPS added no new stall. Two things differ. The page's heartbeat idled at 16 ms, likely Windows' timer tick (§3), so it read every calibration block 1 to 31 ms longer than it was. And gzip `arrayBuffer()` (12,975–13,450 ms), `text()` (1,652–2,445 ms) and `blob()` (234–261 ms) held the page 3.8 to about 100 times as long as on macOS, far beyond the CPU ratio; the causes were not examined (§4, "A second machine").

**The answer in one paragraph.**
- **What holds:** in every runtime and browser the bytes travel through the kernel without JavaScript. Browsers and Bun's `fetch` also move socket reads, TLS and HTTP parsing to other threads or processes. A streamed download never held a server runtime's timers for long (4.5–21.6 ms over 1 GiB, plus Deno's one-off 40–45 ms at its first HTTPS request) ✅[^ds-lab]. That holds for the Linux containers on both machines; natively on Windows, Node.js's timers waited about 25 ms per turn and up to 32–49 ms ✅[^lab-win].
- **What does not hold:** "without occupying the main thread". Node.js, Deno, Bun's `node:http`, Chrome, Edge and WebKit deliver every chunk on the main thread: busy, though in short slices.
- **Where the long stalls come from:** every runtime and browser turns a whole body into one value on the thread that asked (for `text()` and `json()` in all of them; a costly end of `arrayBuffer()` only in Node.js, Chrome, Edge and WebKit). The copies, the text decoding, the parse and the structured-clone deserialization are the long stalls. They do not shrink on a slower link: not at 50 MB/s, and not with an emulated RTT of 20 ms, or 50 ms with 1% loss (Node.js `arrayBuffer()`, §4) ✅[^ds-lab] ✅[^db-lab].
- **What a worker changes:** it removes those stalls only when the result comes back transferred or summarized. In WebKit it does not even take the download off the page's main thread ✅[^db-wk-workerloader].
- **Two surprises:**
  - Deno delays other sockets during a full-speed download, while its timers look healthy. On a delayed, lossy link its `node:http` delay fell to the level of the other runtimes (§4) ✅[^ds-lab].
  - A blocked Chrome or Edge page stops its own download after about 5 MiB ✅[^ds-lab] ✅[^db-lab]; on Windows, Chrome, Edge and Firefox all stopped at about 6 MiB ✅[^lab-win]. WebKit kept downloading during the block, on macOS and on Windows ✅[^db-lab] ✅[^lab-win].

### The loading dock and the clerk

**Analogy:** the operating system's network stack is a loading dock. Parcels (packets) arrive and wait in a bin (the socket's receive buffer) without anyone from the office. The main JavaScript thread is the only clerk at the counter.
- **Node.js and Deno:** the same clerk walks to the dock, opens each box (TLS), reads the label (HTTP) and puts the contents on the counter (a chunk for your code). Each trip is short, so customers (other callbacks) never wait long, but the clerk is rarely idle.
- **Bun's `fetch`:** a second clerk, "HTTP Client", unpacks everything and hands over a full box or a stack of boxes.
- **Browsers:** the network process is a stock room, joined to the till by a conveyor belt of fixed length (Chrome's 2 MiB data pipe).
  - In Chrome the cashier (the page's main thread) must take each box off the belt between customers; a busy cashier lets the belt fill, and the stock room stops loading.
  - In Firefox a helper unpacks in the back and calls the cashier only to open and close the order.
  - In WebKit boxes come in batches, and even an order placed by a second cashier (a worker) goes through the first cashier's till.

How the kernel fills the receive buffer is covered in [io-multiplexing-epoll-io-uring.md](../../linux/networking/io-multiplexing-epoll-io-uring.md); this lab did not trace it.

**Artifact (servers):** CPU time per thread during `fetch` + `arrayBuffer()` of 256 MiB, one Phase 2 run each (`out/bun-fetch-ab-256m-3.out`, `deno-…-2.out`, `node-…-2.out`) ✅[^ds-lab]:
```text
Bun:     "threads":{"mainThreadMs":0,"otherThreadsMs":70,"byName":{"HTTP Client":70}}
Deno:    "threads":{"mainThreadMs":100,"otherThreadsMs":0,"byName":{}}
Node.js: "threads":{"mainThreadMs":270,"otherThreadsMs":130,"byName":{"V8Worker":130}}
```
**Artifact (Chrome):** a trace of `fetch()` + `arrayBuffer()` of 256 MiB (`out/trace-chrome-arrayBuffer-256M-1.out`), time each thread spent in tasks during the download ✅[^db-lab]:
```text
Renderer / CrRendererMain 159 ms of 166 ms (96%), 482 tasks
Service: network.mojom.NetworkService / Chrome_ChildIOThread 45.9 ms
main events: SimpleWatcher::OnHandleReady ×263 95.3 ms
```
`CrRendererMain` is the page's main thread, and the network service's IO thread read the sockets. `SimpleWatcher::OnHandleReady` is the main thread taking data off the pipe.

### Five kinds of main-thread cost

"Busy" and "blocked" are different things. A heartbeat (a timer re-armed every 1 ms; the time between two of its callbacks is a *gap*) and a cheap request sent from another process tell them apart.

| Kind | What it looks like | Server example | Browser example |
|---|---|---|---|
| (a) One long stall | One gap the size of the work | Node.js `json()` of 100 MB: one gap of 407–452 ms ✅[^ds-lab] | Chrome `json()` of 64 MiB: one gap of 234–251 ms ✅[^db-lab] |
| (b) Many short slices | High ELU or busy share, small gaps | Node.js `node:http` 1 GiB: ELU 0.967–0.983, largest gap 6.9–13.1 ms ✅[^ds-lab] | Chrome body reader 256 MiB: 63–64% busy in 1,006–3,800 tasks of at most 4.7 ms ✅[^db-lab] |
| (c) Garbage-collection pauses | Short while streaming; longer with a big object graph | Node.js streaming on loopback: pauses ≤ 3.7 ms (4.6 ms at 50 MB/s); during `json()` up to 23.1 ms ✅[^ds-lab] | Chrome `json()`: a 30.2 ms major GC and 12 minor GCs (22.8 ms) inside the parse task ✅[^db-lab] |
| (d) One-off work at the end | A gap right before the body promise resolves | Node.js `arrayBuffer()` 256 MiB: 88–108 ms ✅[^ds-lab] | Chrome `arrayBuffer()` 256 MiB with `no-store`: final copy 116.1 ms in a trace ✅[^db-lab] |
| (e) Structured-clone deserialization | A gap when a worker's `message` arrives | Parsed 100 MB JSON (JavaScript Object Notation) posted from a worker: Node.js 374–420 ms, Bun 180–200 ms, Deno 444–482 ms ✅[^ds-lab] | 64 MiB JSON object posted from a worker: Chrome 244–253 ms; the deserialize task took 263.9 ms in a trace ✅[^db-lab] |

**Cheap-endpoint latency** is how long a trivial `GET /ping`, sent from another process every 10 ms, waited for its answer. It is a customer at the counter: it sees what the clerk's own clock (the heartbeat) can miss (§3, Deno).

## 2. Concept architecture

### Server runtimes: who does what during a download

Which thread runs each step, from source at the pinned tags. The whole thread layout of Bun and Deno is in [deep dive A](measuring-event-loop-blocking-deep-dive.md); this table keeps the download path.

| Step | Node.js `node:http` | Node.js `fetch` (undici) | Bun `fetch` | Bun `node:http` | Deno `fetch` and `node:http` |
|---|---|---|---|---|---|
| Wait for "readable" (epoll/kqueue) | main ✅[^ds-libuv-design] | main | HTTP Client ✅[^ds-bun-httpctx] | main ✅[^ds-bun-httpclient] | main ✅[^ds-deno-tokio] |
| `read()` from the socket | main, 64 KiB (kibibytes) per read ✅[^ds-libuv-stream] | main | HTTP Client, 512 KiB buffer ✅[^ds-bun-recvbuf] | main, 512 KiB buffer | main, ≤ 64 KiB ✅[^ds-deno-streams] |
| TLS decryption | main, OpenSSL ✅[^ds-node-tls] | main | HTTP Client, BoringSSL ✅[^ds-bun-usockets] | main ✅[^ds-bun-usockets] | main, rustls ✅[^ds-deno-proxy] |
| HTTP parsing | main, native llhttp ✅[^ds-node-httpclient] | main, llhttp in WebAssembly ✅[^ds-undici-h1] | HTTP Client, picohttp ✅[^ds-bun-picohttp] | main, llhttp | main, hyper / llhttp op ✅[^ds-deno-fetch] ✅[^ds-deno-nodehttp] |
| gzip decoding | — | libuv thread pool ✅[^ds-node-zlib] | HTTP Client ✅[^ds-bun-httpctx] | — | main ✅[^ds-deno-fetch] |
| Writing to a file | libuv thread pool ✅[^ds-node-cli] | pool | — | — | Tokio blocking pool (deep dive A) |
| Body assembly for `arrayBuffer()` | your code | main: two whole-body copies ✅[^ds-undici-body] | HTTP Client buffer, adopted without a copy ✅[^ds-bun-blob] | your code | one op, one growing buffer ✅[^ds-deno-streams] |
| `JSON.parse` for `json()` | your code | main | main ✅[^ds-bun-json] | your code | main ✅[^ds-deno-body] |

Cells without their own footnote follow from the sources of the cells beside them, and the per-thread CPU of §4 confirms each column ✅[^ds-lab]. Only DNS (domain name system) resolution leaves Deno's main thread: hyper-util runs `getaddrinfo` on Tokio's blocking pool ✅[^ds-hyperutil].

### Browsers: who does what during a download

From source at the pinned revisions (Chromium tag `158.0.8127.108`, Firefox `FIREFOX_161_0_RELEASE`, WebKit `WebKit-7625.1.29`) and the lab:

| Step | Chrome and Edge | Firefox | WebKit |
|---|---|---|---|
| Read the socket, TLS, HTTP parsing | network service process, IO thread ✅[^db-chr-netsvc] | parent process, socket thread ✅[^db-ff-lingo] | Networking process ✅[^db-wk-netloader] |
| gzip / brotli decoding | network service by default ✅[^db-chr-urlreq]; a renderer thread-pool thread with the `RendererSideContentDecoding` feature ✅[^db-chr-features] ✅[^db-lab] | content process, off the main thread ✅[^db-ff-channelchild] | not read in source (open) |
| Hand the bytes to the page's process | 2 MiB Mojo data pipe, reads of up to 64 KB (kilobytes) ✅[^db-chr-urlreq] ✅[^db-chr-loadparams] | inter-process messages to a background task queue ✅[^db-ff-fetchdriver] | one message per chunk; bodies over 1 MB (megabyte) typed `application/octet-stream` (or audio, video) batched every 50 ms ✅[^db-wk-netloader] ✅[^db-wk-loaderstrategy] |
| Take each chunk into the page | **main thread** ✅[^db-chr-pipeconsumer] ✅[^db-lab] | background queue ✅[^db-ff-bodyconsumer] | main run loop of the page's process ✅[^db-wk-resloader] (inferred from its assertions) |
| Start a body method | main thread (the document's networking task runner) ✅[^db-chr-fetchmgr] | **main thread**, also for a worker's call ✅[^db-ff-bodyconsumer] | not read in source (open; it would follow from the row above) |
| Join the chunks (`arrayBuffer()`) | main thread: one more copy at the end ✅[^db-chr-dataloader] | background; adopted without a copy ✅[^db-ff-bodyutil] | page's thread: buffer built at the end ✅[^db-wk-bodyconsumer] |
| Decode text, parse JSON | main thread ✅[^db-chr-body] | main thread ✅[^db-ff-bodyconsumer] | main thread ✅[^db-lab] |
| Keep a `Blob` | browser process ✅[^db-chr-blob] | not read in source (open) | not read in source (open) |
| A worker's `fetch` | the worker thread ✅[^db-lab] | the worker thread, but the body methods start on the page's main thread ✅[^db-ff-bodyconsumer] ✅[^db-lab] | loaded by a loader on the page's main thread, chunks posted to the worker ✅[^db-wk-workerloader] ✅[^db-lab] |

### Browsers: what each body method costs the page's main thread

| Method | Chrome and Edge | Firefox | WebKit |
|---|---|---|---|
| `blob()` | almost nothing, if called within 50 ms of the headers (bytes go to the browser process) | nothing measurable: 4.4–5.8 ms for 256 MiB (3 runs; quiet re-run 4.2 ms, 3 runs) | a 65 ms gap for 256 MiB (1 run) |
| `arrayBuffer()`, XHR (XMLHttpRequest) `arraybuffer` | every chunk read and copied, plus a final copy | start and finish only | gap 56–59 ms for 256 MiB (1 run each) |
| `response.body` reader | one `Uint8Array` copy and one promise per chunk | per-chunk promise only | one chunk for the whole body here |
| `text()` | per-chunk decoding plus the final string | whole-body decoding at the end | 413 ms gap for 256 MiB (1 run) |
| `json()` | as `text()`, then one parse | as `text()`, then one parse | 282 ms gap for 64 MiB (1 run) |

Sources: §3; numbers: §4 ✅[^db-lab] ✅[^db-ff-quiet].

### Thread names to look for

| Runtime | Thread | Did what in the lab |
|---|---|---|
| Node.js | main (`node`) | socket reads, TLS, parsing, copies, your callbacks ✅[^ds-lab] |
| Node.js | `libuv-worker` | gzip inflation (120 ms per 100 MB), file writes (520–580 ms per 1 GiB) ✅[^ds-lab] |
| Node.js | `V8Worker` | concurrent GC work (160–310 ms per 1 GiB streamed) ✅[^ds-lab] |
| Node.js | `WorkerThread` | a `worker_threads` worker ✅[^ds-lab] |
| Bun | `HTTP Client` | everything of `fetch` up to the buffered bytes (120–160 ms per 1 GiB) ✅[^ds-lab] |
| Bun | `HeapHelper`, `JITWorker` | GC marking, compilation ✅[^ds-lab] |
| Deno | main (`deno`) | everything of `fetch` and `node:http` ✅[^ds-lab] |
| Deno | `V8 DefaultWorke`, `worker-1` | background GC and compilation; a worker ✅[^ds-lab] |
| Chrome | `Renderer / CrRendererMain` | the page's main thread: pipe reads (`SimpleWatcher::OnHandleReady`), text decoding (`TextResourceDecoder::Decode`), the final join (`ResponseBodyLoader::DidFinishLoadingBody`), JSON parsing, deserializing worker messages (`SerializedScriptValueFactory::deserialize`) ✅[^db-lab] |
| Chrome | `Service: network.mojom.NetworkService / Chrome_ChildIOThread` | socket reads and writes into the pipe: 12–75 ms per 256 MiB with `fetch` (110.4 ms with XHR, 153.7 ms with gzip) ✅[^db-lab] |
| Chrome | `Renderer / DedicatedWorker thread` | a worker's fetch and `arrayBuffer()` ✅[^db-lab] |
| Chrome | `Renderer / ThreadPoolForegroundWorker` | gzip decoding with `RendererSideContentDecoding` on: 859 ms for 256 MiB ✅[^db-lab] |
| Chrome | `Browser / ThreadPoolForegroundWorker` | blob storage: 190 ms for a 256 MiB `blob()` ✅[^db-lab] |

Server names come from `/proc/self/task/*/stat` on Linux; Chrome names from a DevTools trace.

## 3. How it works

### Node.js: one read, from epoll to a `'data'` event

1. **The kernel** reports the socket readable to libuv's poller, on the loop thread. libuv's design notes say so directly: "libuv uses a thread pool to make asynchronous file I/O operations possible, but network I/O is **always** performed in a single thread, each loop's thread." ✅[^ds-libuv-design]
2. **libuv** reads up to 32 times per readable event, each into a buffer it asks for with a suggested size of 64 KiB: `count = 32;` and `stream->alloc_cb((uv_handle_t*)stream, 64 * 1024, &buf);` ✅[^ds-libuv-stream]. The bytes move from the kernel into that buffer inside `read()`, on the main thread.
3. **Node.js** gives each read a slice of a 64 KiB slab (`static constexpr size_t kSlabSize = 64 * 1024;`) and calls JavaScript once per read: `stream->CallJSOnreadMethod(nread, ab, offset);` ✅[^ds-node-slab] ✅[^ds-node-streambase].
4. **With TLS,** the read callback first runs OpenSSL, 16 KiB at a time (`kClearOutChunkSize = 16384`): `read = SSL_read(ssl_.get(), out, sizeof(out));` ✅[^ds-node-tls]. The lab saw those pieces. 1 GiB arrived as 65,537 chunks of 16 KiB instead of about 16,400 of 64 KiB. The main thread used 620–680 ms of CPU instead of 410–480 ms ✅[^ds-lab].
5. **The HTTP client** parses each chunk from JavaScript (`const ret = parser.execute(d);`) ✅[^ds-node-httpclient]. The parser copies each body piece into a new `Buffer` before your `'data'` handler sees it: `Buffer::Copy(env, at, length)` ✅[^ds-node-httpparser].

### Node.js `fetch` (undici): the copies

- **Parsing:** undici runs llhttp compiled to WebAssembly on the main thread and copies each socket chunk into WebAssembly memory first: `new Uint8Array(llhttp.memory.buffer, currentBufferPtr, currentBufferSize).set(chunk)` ✅[^ds-undici-h1].
- **Per chunk:** each body chunk is copied once more into the web stream: `const buffer = new Uint8Array(bytes)` ✅[^ds-undici-fetch].
- **At the end of `arrayBuffer()`:** the chunks are joined once (`successSteps(Buffer.concat(bytes, byteLength))`), then copied again (`return new Uint8Array(bytes).buffer`) ✅[^ds-undici-body]. Both run on the main thread after the last byte; §4 times them.
- **gzip:** undici pipes the body through a `zlib` stream (`decoders.push(zlib.createGunzip({`) ✅[^ds-undici-fetch], whose work Node.js schedules on the libuv pool (`ScheduleWork();` → `uv_queue_work(`) ✅[^ds-node-zlib]. The main thread still handles every output chunk: 15.4–15.5 KiB on average in the lab ✅[^ds-lab].

### Node.js: what goes to the thread pool

The Node.js docs list the APIs (application programming interfaces) that use the pool: "Node.js APIs that use the threadpool are:" all `fs` APIs except watchers and the synchronous ones, some crypto, `dns.lookup()` and the asynchronous `zlib` APIs ✅[^ds-node-cli]. Sockets are not in the list. In the lab, writing 1 GiB with `stream.pipeline(res, fs.createWriteStream(…))` put 520–580 ms on `libuv-worker` threads and lowered ELU to 0.668–0.694 ✅[^ds-lab]. The pool and its four-thread default are covered in [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md) (`JN-E1`).

### Node.js on Windows: completion ports, and timers once per turn

On Windows, libuv waits on an I/O completion port (IOCP), a queue of finished operations, instead of epoll or kqueue; its design notes name "IOCP on Windows" beside them as the backends ✅[^ds-libuv-design]. For a TCP socket it keeps a zero-byte read posted (`handle->flags |= UV_HANDLE_ZERO_READ;`, then `buf.len = 0;`), so a finished read only says that data has arrived; the loop then reads the bytes itself (step 3) ✅[^ds-libuv-wintcp]. Analogy: instead of walking to the dock to see whether a parcel came, the clerk waits for a slip saying one has, then carries the parcels in himself. The network work still runs on the loop thread ✅[^ds-libuv-design]. Natively, Node.js's main thread used 328–423 ms of CPU for a 256 MiB `node:http` download ✅[^lab-win]. One loop turn in libuv 1.52.1, the version Node.js 24.22.1 ships:
1. **Wait on the port** and take up to 128 finished operations at once: `OVERLAPPED_ENTRY overlappeds[128];` filled by `GetQueuedCompletionStatusEx(loop->iocp,` ✅[^ds-libuv-wincore].
2. **Process the queued requests for up to 8 rounds:** `for (r = 0; r < 8 && loop->pending_reqs_tail != NULL; r++)`, a limit the comment above it explains as "a small fixed number of times to avoid loop starvation" ✅[^ds-libuv-wincore].
3. **For each finished TCP read, keep reading** ("Do nonblocking reads until the buffer is empty"): up to `count = 32;` reads, each into a buffer asked for with `handle->alloc_cb((uv_handle_t*) handle, 65536, &buf);`, each handed to the read callback, which is JavaScript in Node.js ✅[^ds-libuv-wintcp].
4. **Run the timers once,** at the end of the turn: `uv__run_timers(loop);` comes after the poll and the rounds ✅[^ds-libuv-wincore].

`uv_run` also processes the queued requests once before it waits on the port, so a turn can hold 8 or 9 such rounds: up to 8 × 32 × 64 KiB = 16 MiB, or 18 MiB, before a timer runs ✅[^ds-libuv-wincore]. At the 625–637 MB/s that native Node.js reached over loopback, 16 to 18 MiB take about 26 to 30 ms, close to the heartbeat's median gap of 23–26 ms during the stream (§4) ✅[^lab-win]. The match is arithmetic only: the batches themselves were not traced, and the Linux path, which also reads 32 × 64 KiB per event (step 2 of the epoll path above), was not compared in source to explain why its turns stayed short.

### Bun `fetch`: the HTTP Client thread

1. The first `fetch()` starts a thread named "HTTP Client": `Output::Source::configure_named_thread(bun_core::zstr!("HTTP Client"));` ✅[^ds-bun-httpthread]. Its sockets live on that thread's own loop: `.init(http::http_thread().uws_loop(), None, owner_ptr);` ✅[^ds-bun-httpctx].
2. **On that thread:**
   - uSockets reads into a 512 KiB buffer (`#define LIBUS_RECV_BUFFER_LENGTH 524288`) ✅[^ds-bun-recvbuf].
   - BoringSSL decrypts ("us_internal_ssl_on_data decrypts then re-enters us_dispatch_data with plaintext.") ✅[^ds-bun-usockets].
   - picohttp parses ✅[^ds-bun-picohttp].
   - gzip, deflate, brotli or zstd are decoded (`.decompress_bytes(incoming_data, true, usize::MAX)?;`) ✅[^ds-bun-httpctx].
3. The decoded bytes are appended to a per-request buffer, and one task is posted to the JavaScript thread. The handler is marked "Called from HTTP thread. Handles HTTP events received from socket." ✅[^ds-bun-tasklet].
4. `arrayBuffer()` takes over that buffer (`core::mem::take(&mut self.scheduled_response_buffer.list);`) and wraps it as an `ArrayBuffer` without copying it ✅[^ds-bun-blob]. A body reader gets whatever has built up. Receiving pauses at 256 KiB buffered (`BODY_HIGH_WATER_MARK: usize = 256 * 1024`) ✅[^ds-bun-signals].
5. `json()` still parses on the JavaScript thread: `JSValue result = JSONParseWithException(globalObject, str);` ✅[^ds-bun-json].

### Bun `node:http` and `node:https`: on the JavaScript thread

Bun's `node:http` client is not built on `fetch`. Its header says it is "built on top of node:net / node:tls sockets and the llhttp HTTPParser binding" ✅[^ds-bun-httpclient]. So socket reads, TLS and parsing run on the main thread's loop. The lab agrees. 1 GiB through `node:http` used 240–270 ms of main-thread CPU, no "HTTP Client" time, and chunks of about 510 KiB. Through `node:https` it used 430–450 ms ✅[^ds-lab].

### Deno: one thread runs it all

1. Deno's event loop is a current-thread Tokio runtime: `tokio::runtime::Builder::new_current_thread()`. Its comment says "JS/V8 always runs on the thread that calls `block_on`" ✅[^ds-deno-tokio].
2. **`fetch` runs on that runtime too:**
   - `fetch` is an async op on it (`pub async fn op_fetch_send(`), using a hyper client built with `HyperClientBuilder::new(TokioExecutor::new())` ✅[^ds-deno-fetch].
   - hyper-util spawns the connection task onto the same runtime (`tokio::spawn(fut);`) ✅[^ds-hyperutil].
   - TLS is rustls (`use tokio_rustls::TlsConnector;`) ✅[^ds-deno-proxy].
   - gzip is decoded inside the body reader (`DecodeKind::Gzip => box_reader_body(GzipDecoder::new(reader)),`) ✅[^ds-deno-fetch].
3. `arrayBuffer()`, `text()` and `json()` read the whole body in one op ("fast path, read whole body in a single op call"), into a buffer that starts at 64 KiB and grows ✅[^ds-deno-streams]. Socket reads happen between JavaScript turns, so the heartbeat keeps running: the largest gap was 8.5–11.6 ms for 256 MiB ✅[^ds-lab].
4. `json()` decodes and parses on the JavaScript thread: `return JSONParse(chunkToString(bytes));` ✅[^ds-deno-body]. Deno's `node:http` client is `node:net` plus a native llhttp op: `this.onSocket(net.createConnection(opts));` ✅[^ds-deno-nodehttp].

### Deno: other sockets wait while one socket is always ready

Tokio's scheduler checks for new I/O events only every few task polls. Its documentation says it "Sets the number of scheduler ticks after which the scheduler will poll for external events (timers, I/O, and so on)." and "By default, the event interval is `61` for all scheduler types." ✅[^ds-tokio-builder]. Deno passes 61 and lets an environment variable override it: `.event_interval(tokio_env("DENO_TOKIO_EVENT_INTERVAL", event_interval))` ✅[^ds-deno-tokio].

During a full-speed `node:http` download, the cheap endpoint of the same Deno process waited up to 39–44 ms (median 1.9–33.8 ms). The timer heartbeat's largest gap stayed at 5.4–5.8 ms ✅[^ds-lab]. With `DENO_TOKIO_EVENT_INTERVAL=1` the cheap endpoint's worst wait fell to 3.6–5.2 ms. Throughput stayed about the same: 2,561–2,711 MB/s against 2,719–2,876 MB/s ✅[^ds-lab]. So the delay comes from how often the runtime looks for new socket events, not from one long JavaScript task. The variable is not listed in `deno --help` (2.9.8) ✅[^ds-lab]. One question stays open (not checked): Deno's timers are Tokio sleeps ([deep dive A](measuring-event-loop-blocking-deep-dive.md)), so why did they keep firing while the socket events waited? The scheduler path was not traced.

### Chrome and Edge: the network service and the 2 MiB data pipe

1. **Where the sockets are.** The network service runs out of process on desktop: "The out-of-process configuration is preferred for isolation and stability, and is the default on most platforms." It runs on "the IO thread of the utility process" ✅[^db-chr-netsvc].
2. **How the body leaves it.** The network service writes the body into a Mojo data pipe, a shared-memory ring buffer between two processes. In Chromium's words: "The URLLoader then grabs an IPC buffer from the pipe, and passes a 64KB body read request down through the URLRequest all the way down to the HttpStreamParser." ✅[^db-chr-urlreq]
3. **How big the pipe is.** The URL loader asks for `constexpr uint32_t kLargerDataPipeAllocationSize = 2 * 1024 * 1024;` ✅[^db-chr-loadparams] ✅[^db-chr-urlloader]. ChromeOS and 32-bit builds use 512 KiB.
4. **Backpressure.** "The pipe may apply back pressure, to limit the amount of unconsumed data that can be in shared memory buffers at once." ✅[^db-chr-urlreq] A full pipe stops the network service from reading the socket.

### Chrome and Edge: the main thread empties the pipe

1. **Who reads the pipe.** Blink's `DataPipeBytesConsumer` is woken by a `mojo::SimpleWatcher`, which runs on the task runner it was given: `watcher_(FROM_HERE, mojo::SimpleWatcher::ArmingPolicy::MANUAL, task_runner_)` ✅[^db-chr-pipeconsumer]. For a page, the fetch uses the document's networking task runner, which is the main thread: `GetExecutionContext()->GetTaskRunner(TaskType::kNetworking)` ✅[^db-chr-fetchmgr].
2. **What the trace shows.** Every 256 MiB body produced hundreds to tens of thousands of `SimpleWatcher::OnHandleReady` tasks on `CrRendererMain`: 263 for `arrayBuffer()`, 502 for a body reader, 97,253 with gzip ✅[^db-lab].
3. **Consequence.** While the main thread runs something else, nobody empties the pipe, and the download stops after about 5 MiB (§4) ✅[^db-lab]; about 6 MiB on Windows ✅[^lab-win].

### Chrome and Edge: the eager buffer and `Cache-Control: no-store`

1. **Eager reading.** For a fetch, Blink wraps the body in a `BufferingBytesConsumer`, which "reads chunks from |bytes_consumer| as soon as they get available to relieve backpressure." ✅[^db-chr-fetchmgr]
2. **When it is skipped.** Only when the response carries `Cache-Control: no-store` or the request has an integrity value: `response_has_no_store_header_ = response.CacheControlContainsNoStore();` ✅[^db-chr-fetchmgr].
3. **Its rules** ✅[^db-chr-buffering]:
   - It starts 50 ms after the headers (`constexpr int32_t kDelayMilliseconds = 50;`).
   - It copies each chunk into a garbage-collected heap vector (`chunk->append_range(p);`).
   - It stops at 55 MiB (`kMaxBufferSize = 55 * 1024 * 1024`; the feature `BufferedBytesConsumerLimitSize` is marked "stable").
   - Its read loop takes everything the pipe holds in one task.
4. **What changes in the lab.** With the default `no-cache` header, the body reader's largest gap was 18.1–31.8 ms (3 runs); with `no-store`, 7.7 ms (1 run) ✅[^db-lab]. The eager buffer adds one more copy and makes fewer, longer tasks: 1,006 tasks against 3,800 in the two traces ✅[^db-lab].

### Chrome and Edge: what each body method does per chunk

- **`arrayBuffer()`** appends every chunk (`buffer_->Append(data);`), then allocates one `ArrayBuffer` and copies the whole body into it (`CHECK(buffer_->GetBytes(result->ByteSpan()));`) ✅[^db-chr-dataloader]. That final copy is one task: 59.8 ms (with the eager buffer) and 116.1 ms (with `no-store`) in two traces of 256 MiB ✅[^db-lab].
- **`text()`** decodes each chunk (`Append(decoder_->Decode(base::as_bytes(buffer)))`) ✅[^db-chr-dataloader] and builds the string at the end. **`json()`** then parses it in one call: `FromJSONString(Resolver()->GetScriptState(), string);` ✅[^db-chr-body].
- **A `response.body` reader** gets a new `Uint8Array` per chunk (`array = DOMUint8Array::CreateOrNull(base::as_bytes(buffer));`) ✅[^db-chr-streambuf]. Each `read()` settles one promise: "Resolve promise with «[ "value" → chunk, "done" → false ]»." ✅[^db-streams-spec]
- **XHR** appends every chunk ("Append bytes to this's received bytes.") and fires `progress` about every 50 ms ✅[^db-xhr-spec]. Chrome's trace showed 7,158 `ResponseBodyLoader::OnStateChange` events and a 58.2 ms final task ✅[^db-lab].
- **The spec frame:** `json()` and `text()` convert a fully read body in a task on the page's event loop: "Let successSteps given a byte sequence bytes be to queue a fetch task to run processBody given bytes, with taskDestination." ✅[^db-fetch-spec]

### Chrome and Edge: `blob()` goes to the browser process

- **How it avoids the page:** `blob()` first tries to take the body without reading it (`consumer_->DrainAsBlobDataHandle();`). Otherwise it hands the data pipe itself to the browser's blob registry (`registry->RegisterFromStream(`) ✅[^db-chr-dataloader]. "In Chrome, after blob creation the actual blob 'data' gets transported to and lives in the browser process." ✅[^db-chr-blob]
- **When it stops working:** once the eager buffer has started, the pipe can no longer be handed over: "We intentionally return an empty handle here, because returning a DataPipe may activate back pressure." ✅[^db-chr-buffering]
- **So:** `blob()` keeps the bytes off the main thread only when it is called within 50 ms of the headers, or when the response is `no-store` (§4) ✅[^db-lab].

### Chrome and Edge: content decoding

"As body bytes are received, they're passed through the filters at the URLRequestJob layer and the decoded bytes are passed back to the URLRequest::Delegate." ✅[^db-chr-urlreq] That layer is in the network service.

Chromium 158 also has `BASE_FEATURE(kRendererSideContentDecoding, base::FEATURE_DISABLED_BY_DEFAULT);`, which moves decoding to "the decoding thread" in the renderer ✅[^db-chr-features]. A field trial can turn it on; the lab's fresh profiles had no field-trial configuration.

Lab: by default a 256 MiB gzip body reached the page's main thread as 97,253 pipe reads; with the feature on, as 4,598 ✅[^db-lab].

### Chrome and Edge: HTTPS and downloads the browser saves itself

- **TLS stays in the network service.** "The network service, which lives in //services/network/, wraps //net/ objects" ✅[^db-chr-urlreq]. In //net, a TLS connection is a socket layer under HTTP: "Once that's done, the SSL socket is passed back to the HttpStreamFactory::Job that initiated the request, and things proceed just as with HTTP." ✅[^db-chr-urlreq] So the page receives already-decrypted bytes through the same data pipe. Lab: no TLS-related event appeared on `CrRendererMain` in HTTPS traces, and the page's largest gaps were no larger than over plain HTTP (§4) ✅[^db-lab].
- **A browser-saved download never enters the page.** For `<a download>` the HTML Standard hands the response to implementation-defined steps that save it ✅[^db-html-download]. Lab: while 256 MiB were saved, the page's main thread was busy 4–5% of the time (an idle page: 3%), and a browser thread-pool thread worked 193–245 ms writing the file ✅[^db-lab].
- **Firefox behaves the same.** Over HTTPS its page showed no larger gaps than over HTTP, and a browser-saved download left its page idle and kept flowing through a page block ✅[^db-lab]. The source path for Firefox's TLS (the socket thread of the parent process, §2) was not traced.

### Firefox: reading off the main thread, start and finish on it

1. **Sockets** are read by the socket thread: "From the main process, a thread that handles opening and reading from the sockets for network communication." ✅[^db-ff-lingo]
2. **Delivery to the page's process** goes to a background task queue: `// Try to retarget off main thread.` and, in `OnDataAvailable`, `// NB: This can be called on any thread!` ✅[^db-ff-fetchdriver]. Decompression runs in the content process inside the same listener chain (`rv = DoApplyContentConversions(nextListener, getter_AddRefs(listener),`) ✅[^db-ff-channelchild].
3. **A body method starts on the main thread,** also when a worker called it. `BodyConsumer` dispatches its start there (`aRv = aMainThreadEventTarget->Dispatch(r.forget(), NS_DISPATCH_NORMAL);`) and then reads off the main thread again (`// Try to retarget, otherwise fall back to main thread.`) ✅[^db-ff-bodyconsumer].
4. **The finish runs on the thread that asked.** The completed body is first reported on the main thread; for a page the finish runs right there, and for a worker it is passed to the worker's thread (the `// Web Worker.` branch of `OnStreamComplete`). `arrayBuffer()` adopts the filled buffer without a copy (`JS::NewArrayBufferWithContents(aCx, aInputLength, std::move(aInput));`) ✅[^db-ff-bodyutil]. `text()` and `json()` decode, and for `json()` parse, the whole body on that thread (`BodyUtil::ConsumeText`, `BodyUtil::ConsumeJson`) ✅[^db-ff-bodyconsumer].
5. **Progress** still hops to the main thread per data message: "OnTransportAndData will be run on retargeted thread if applicable, however OnStatus/OnProgress event can only be fired on main thread." ✅[^db-ff-channelchild] Its cost was not isolated.

The source was read at `FIREFOX_161_0_RELEASE`. The Phase 2 runs used Firefox 161.0.1, a dot release whose files were not re-read at its own tag.

### WebKit: the Networking process, 50 ms batches, and workers routed through the page

1. **Chunks by message.** The Networking process sends each chunk to the page's process (`sendDidReceiveDataMessage(buffer);`) ✅[^db-wk-netloader]. It goes to a `WebResourceLoader`, whose methods assert the main run loop (`RELEASE_ASSERT(RunLoop::isMain());`) ✅[^db-wk-resloader].
2. **Batching.** Some bodies are batched: a fetch or XHR response larger than 1 MB and typed audio, video or `application/octet-stream`. The Networking process buffers its data and sends one contiguous buffer when a timer fires ✅[^db-wk-netloader]. The timer is `mediaMaximumBufferingTime { 50_ms }` ✅[^db-wk-loaderstrategy]. The lab's binary body was `application/octet-stream`, and a body reader received the whole 256 MiB as one chunk ✅[^db-lab].
3. **The body** is appended in the page's process (`m_buffer.append(buffer);`) and becomes an `ArrayBuffer` at the end (`return m_buffer.takeBufferAsArrayBuffer();`) ✅[^db-wk-bodyconsumer].
4. **A worker's fetch goes through the page's main thread.** `WorkerThreadableLoader` creates the real loader in a task that asserts `ASSERT(isMainThread());`, then runs `m_mainThreadLoader = DocumentThreadableLoader::create(` and forwards each chunk in `MainThreadBridge::didReceiveData` ✅[^db-wk-workerloader]. The lab confirms it (§4), on macOS and on Windows. With the page blocked for 1000 ms, a worker's response headers arrived after 1000 ms. A worker that was already reading received all its bytes only after the block ✅[^db-lab] ✅[^lab-win].
5. **On Windows the run loop waits in whole milliseconds.** WebKit's Windows run loop waits for its next timer with `::MsgWaitForMultipleObjectsEx(0, nullptr, timeout, QS_ALLINPUT, MWMO_INPUTAVAILABLE);`, where `msTillNextTimer()` gives the wait in whole milliseconds; the file never calls `timeBeginPeriod` or `SetTimer` ✅[^db-wk-runloopwin]. For a process that has not called `timeBeginPeriod`, "Windows does not guarantee a higher resolution than the default system resolution." ✅[^db-ms-timebeginperiod] On the Windows laptop the page's heartbeat idled at 15–16 ms, the step native Node.js and Deno slept there too ✅[^lab-win]. How WebCore's page timers reach this run loop, and Playwright's patches to it, were not read, so that the system tick alone sets the 16 ms is not confirmed.

### Workers and `postMessage`: transfer versus structured clone

A value posted to another thread is rebuilt in a task on the receiving side: "Let deserializeRecord be StructuredDeserializeWithTransfer(serializeWithTransferResult, targetRealm)." ✅[^db-html-messaging]
- **Transferred:** an `ArrayBuffer` in the transfer list moves without a copy.
- **Cloned:** anything else is copied, and the receiver pays the deserialization on its own thread. For a parsed JSON object that takes about as long as parsing it, in servers and in pages (§4) ✅[^ds-lab] ✅[^db-lab].

Transfer rules in Node.js: [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md) (`JN-W3`).

## 4. Worked examples

### The two labs

**Server runtimes.** Each case is one container with three processes ✅[^ds-lab]:
- a data server (Node.js 24.22.1), serving one of these over plain HTTP or HTTPS, optionally at 50 MB/s:
  - N bytes,
  - a 100 MB JSON (JavaScript Object Notation) file of 388,132 records,
  - that file as 18,129,238 bytes of gzip;
- a pinger (Node.js) that calls `GET /ping` on the measured process every 10 ms;
- the measured client, the same script in Node.js, Bun and Deno.

The client records:
- the 1 ms heartbeat: largest gap, 99th-percentile (p99) gap, and long gaps;
- ELU and `monitorEventLoopDelay`, where they work;
- GC entries;
- peak memory;
- CPU per thread;
- its cheap endpoint's latency.

The servers are separate processes, so their work never lands on the measured loop. Scripts are in `research/javascript/event-loop-blocking/download-server/` (`client.mjs`, `server.mjs`, `pinger.mjs`, `pass.sh`).

**Browsers.** The runner (`tools/browser-run.mjs`) opens one page in a real browser with a throwaway profile ✅[^db-lab]. The page and its data come from a Node.js server inside the runner's process on 127.0.0.1, so serving bytes never runs in the page.
- **What the server sends** (`download-browser/routes.mjs`):
  - N bytes of random data (`application/octet-stream`),
  - ASCII text,
  - about 64 MiB of JSON (703,553 objects),
  - a gzip body of random hex text (about 1.8 times smaller),
  - optionally at 50 MB/s, with `Cache-Control: no-cache` (default) or `no-store`.
- **What the page records** (`dlb-main.mjs`):
  - a 1 ms timer heartbeat;
  - `requestAnimationFrame` (rAF) gaps;
  - `long-animation-frame` (LoAF, a frame whose work took over 50 ms) and `longtask` entries (Chrome and Edge);
  - `performance.memory`.
- **Traces:** `trace-run.mjs` records a Chromium trace over the DevTools protocol and sums the time each thread spent in tasks.

**Load.** Each table below gives the one-minute load average of its runs. The deep dive A covers the measuring methods themselves.

### Calibration: what each method reports for a known block

Busy-wait blocks inside the measured process, 3 runs per server runtime; one-minute load 1.9–3.0 ✅[^ds-lab]:

| Block | Heartbeat gap: Node.js / Bun / Deno (ms) | Pinger's worst wait: Node.js / Bun / Deno (ms) |
|---|---|---|
| 5 ms | 7.2–8.1 / 5.2–8.0 / 6.0–9.6 | below 15 in all runs |
| 20 ms | 20.4–23.2 / 20.3–21.5 / 21.7–23.2 | 17.3–19.4 (2 of 3) / 17.0–20.0 (2 of 3) / 15.1–21.2 (2 of 3) |
| 50 ms | 50.4–52.9 / 50.2–54.7 / 50.2–50.4 | 42.0–50.6 / 42.6–47.3 / 45.7–47.9 |
| 100 ms | 100.2–105.4 / 100.2–101.2 / 100.3–105.6 | 95.5–99.6 / 92.1–96.2 / 96.4–101.3 |
| 250 ms | 250.3–252.3 / 250.1–251.2 / 250.2–255.4 | 247.6–249.5 / 241.4–247.1 / 247.0–249.3 |

The pinger reads a little less than the block, because a request that arrives partway through waits only for the rest. Blocks under about 5 ms are below the containers' 3 ms heartbeat floor (deep dive A). `monitorEventLoopDelay` agreed in Node.js (max 259.1–261.8 ms) and Bun (241.5–249.8 ms), but not in Deno (6.5–100.3 ms; deep dive A explains why) ✅[^ds-lab].

In pages: 20, 50, 100 and 250 ms blocks; one-minute load 2.05–2.73, and every Firefox calibration run reached the load gate ✅[^db-lab]. The Firefox quiet re-run has its own row: 3 runs, load gate 2.0 reached in 3 of 3, one-minute load 1.71–2.48 ✅[^db-ff-quiet]. "Windows" rows here and below: Windows 11 x64, WebKit build 2311, 2026-12-03, 3 runs, each started below 20 % total CPU (§4, "A second machine") ✅[^lab-win]:

| Browser (runs) | Idle gap p50 (ms) | Largest gap for the 250 ms block (ms) | Gaps ≥ 16 ms / ≥ 50 ms | LoAF entries / largest (ms) |
|---|---|---|---|---|
| Chrome headless (3) | 4.5–4.6 | 250.1–250.2 | 4 / 3 | 3 / 254.6–263.7 |
| Edge headless (1) | 4.5 | 250.2 | 4 / 3 | 2 / 250.1 |
| Chrome focused window (1) | 4.6 | 250.2 | 5 / 3 | 3 / 254.6 |
| WebKit visible window (1) | 8 | 256 | 4 / 3 | not supported |
| WebKit visible window, Windows (3) | 15–16 | 263–265 | not counted (the idle gap itself is 15–16 ms) | not supported |
| Firefox headless (3) | 4.1 | 250.4–252.4 | 4–6 / 3 | not supported |
| Firefox headless, quiet re-run (3) | 4.1 | 250.1–254.1 | 4 / 3 | not supported |

- The heartbeat resolved every block from 20 ms up. LoAF and long tasks report blocks of 50 ms and more.
- WebKit gave whole milliseconds and an idle gap of 8 ms, so its heartbeat cannot see blocks under about 8 ms ✅[^db-lab]. On Windows its idle gap was 15–16 ms (§3), so there it cannot see blocks under about 16 ms ✅[^lab-win].
- Firefox times were read with `privacy.reduceTimerPrecision=false`, set by the runner.

### Server runtimes: streaming 1 GiB, busy but not blocked

Unlimited loopback, chunks discarded, 3 runs each; one-minute load 2.1–3.8 ✅[^ds-lab]:

| Runtime, API | MB/s | Largest gap (ms) | p99 gap (ms) | Cheap endpoint worst (ms) | Main-thread CPU / window (ms) | Other threads (ms) |
|---|---|---|---|---|---|---|
| Node.js `node:http` | 2,114–2,475 | 6.9–13.1 | 3.1–6.8 | 4.0–6.6 | 410–480 / 434–508 | V8Worker 160–180 |
| Node.js `fetch` reader | 1,838–1,921 | 15.0–19.6 | 3.7–4.2 | 4.1–7.7 | 480–560 / 559–584 | V8Worker 270–310 |
| Node.js `node:https` | 1,522–1,639 | 13.2–16.1 | 3.6–4.2 | 4.0–7.3 | 620–680 / 655–706 | V8Worker 190–200 |
| Node.js `node:http` → file | 867–881 | 5.2–6.1 | 3.6–3.8 | 1.8–4.2 | 800–860 / 1,219–1,238 | libuv-worker 520–580 |
| Node.js `node:http` + SHA-256 (Secure Hash Algorithm) hash per chunk | 1,232–1,268 | 4.6–8.3 | 2.9–3.8 | 5.7–9.5 | 820–860 / 847–871 | V8Worker 170–190 |
| Bun `fetch` reader | 2,835–3,606 | 4.5–4.9 | 2.4–3.8 | 0.8–3.4 | 110–140 / 298–379 | HTTP Client 120–160 |
| Bun `node:http` | 3,423–3,970 | 12.0–15.7 | 5.4–11.4 | 4.2–19.0 | 240–270 / 271–314 | none for the network |
| Bun `node:https` | 2,211–2,335 | 13.0–21.6 | 3.9–8.2 | 6.9–16.1 | 430–450 / 460–486 | none for the network |
| Deno `fetch` reader | 3,698–4,510 | 9.3–11.7 | 2.9–6.1 | 5.2–6.0 | 220–270 / 238–290 | V8 DefaultWorke 120–130 |
| Deno `node:http` | 2,719–2,876 | 5.4–5.8 | 2.7–4.1 | **39.0–44.0** | 350–390 / 373–395 | V8 DefaultWorke 70–80 |
| Deno `node:https` | 1,384–1,506 | 39.8–44.6 (at the start) | 3.3–4.9 | **74.1–108.5** | 690–760 / 713–776 | V8 DefaultWorke 100–120 |

Node.js ELU was 0.967–0.983 for `node:http`, 0.969–0.983 for the `fetch` reader and 0.976–0.987 for `node:https`. The main thread was busy almost all the time, in slices of a few milliseconds ✅[^ds-lab]. Node.js GC entries per 1 GiB through `node:http`: total 23.2–31.1 ms, longest 1.3–2.2 ms. The longest over all unlimited-loopback streaming cases was 3.7 ms; the 50 MB/s body reader had one of 4.6 ms ✅[^ds-lab].

### gzip: which thread inflates

Servers: 100 MB of JSON sent as 18,129,238 bytes of gzip and read with a body reader, 3 runs each; one-minute load 2.4–3.0 ✅[^ds-lab]:

| Runtime | MB/s (decoded) | Largest gap (ms) | Chunks reaching JavaScript | Where the CPU went (ms) |
|---|---|---|---|---|
| Node.js | 261–269 | 15.2–16.6 | 15.4–15.5 KiB on average | main 180–190, libuv-worker 120 |
| Bun | 603–663 | 4.3–5.2 | 64.1 KiB | main 20, HTTP Client 110–120 |
| Deno | 353–371 | 12.3–16.1 | 4 KiB | main 260–270 |

Browsers: 256 MiB of random hex text sent as gzip (1.83:1), `arrayBuffer()`, 1 run each; one-minute load 2.19–6.09 (the Firefox run did not reach the load gate) ✅[^db-lab]. The Firefox quiet re-run has its own row: 1 run, load gate 2.0 reached, one-minute load 1.83–1.86 ✅[^db-ff-quiet]:

| Browser | Page MB/s (decoded) | Largest gap (ms) | Where the decoding ran |
|---|---|---|---|
| Chrome, default | 149 | 182 (end) | network service; the page's main thread took 97,253 pipe reads (37% busy in a trace) |
| Chrome, `RendererSideContentDecoding` on | 273 | 111.2 (end) | renderer thread pool, 859.3 ms; main thread 21% busy, 4,598 pipe reads |
| Firefox | 314 | 4.6 | off the main thread (source) |
| Firefox, quiet re-run | 327 | 4.1 | off the main thread (source) |
| WebKit | 333 | 128 | not traced (open) |
| WebKit, Windows (3) | 18–19 | 12,975–13,450, from 815–894 ms; `arrayBuffer()` resolved at 14,330–14,738 ms, the server was done at 2,189–2,216 ms | not traced (open) |

One question stays open (not checked): why Chrome's default path delivered the decoded body in such small pieces and so slowly. The network service's decoder was not traced in detail. Why WebKit on Windows held the page for about 13 s was not examined either (§4, "A second machine").

### A 256 MiB `arrayBuffer()` in a server runtime: where the end work lands

`fetch` + `arrayBuffer()`, unlimited loopback, 3 runs each; one-minute load 2.1–3.6 ✅[^ds-lab]:

| Runtime | Total (ms) | Largest gap (ms) | When | Main-thread CPU (ms) | Peak RSS, resident set size (MB) |
|---|---|---|---|---|---|
| Node.js | 281.5–318.7 | 88.1–107.5 | ends with the body (gap starts at 193–214 ms, body done at 281–318 ms) | 270–300 | 870–883 |
| Node.js over HTTPS | 341.5–424.9 | 60.2–111.2 | same | 330–410 | 924–929 |
| Bun | 91.7–109.0 | 4.4–4.8 | — | 0–20 | 308 |
| Deno | 84.0–111.5 | 8.5–11.6 | — | 80–100 | 334 |

The same steps timed alone, with no network (`end-costs.mjs`, 3 runs, one-minute load 2.17–2.95) ✅[^ds-lab]:

| Step after the last byte | Node.js (ms) | Bun (ms) | Deno (ms) |
|---|---|---|---|
| `Buffer.concat` of 4,096 × 64 KiB | 36.4–41.7 | 23.5–26.3 | 49.0–49.2 |
| `new Uint8Array(joined).buffer` | 65.4–71.3 | 29.5–33.3 | 49.0–51.5 |
| `TextDecoder` of 100 MB ASCII | 25.6–31.6 | 20.3–42.9 | 11.7–23.7 |
| `TextDecoder` of 64 MiB random bytes | 720.7–739.3 | 574.2–590.9 | 688.2–699.5 |
| `JSON.parse` of 100 MB (388,132 records) | 365.4–406.5 | 205.8–215.4 | 293.1–336.6 |
| `structuredClone` of the parsed array | 746.3–778.8 | 857.6–872.9 | 757.0–864.9 |

Node.js's two copies add up to 102–113 ms. That matches the 88–108 ms gap at the end of its `arrayBuffer()`. Bun and Deno do neither copy on the main thread (§3).

### Browsers: 256 MiB into a page, one row per body method

Largest heartbeat gap (ms) during the download; the number of runs is in brackets ✅[^db-lab]. One-minute load: Chrome headless 2.05–6.91, Edge 2.14–2.61, Chrome focused 1.97–3.30, WebKit 2.22–2.84, Firefox 2.64–6.04. Firefox runs that missed the load gate: `blob()` 3 of 3, `arrayBuffer()` 2 of 3, body reader 1 of 3, `text()` 3 of 3, `blob()` 1 GiB 1 of 1; `json()`, keep-and-join and XHR reached it. The column "Firefox headless, quiet re-run" holds the re-run of the same 18 runs: load gate 2.0 reached in 18 of 18, one-minute load 1.61–2.06 ✅[^db-ff-quiet]. The last column is WebKit on Windows (Windows 11 x64, WebKit build 2311, 2026-12-03, a visible, focused window, 3 runs) ✅[^lab-win].

| Body method | Chrome headless | Edge headless (1) | Chrome focused (1) | Firefox headless | Firefox headless, quiet re-run | WebKit visible (1) | WebKit visible, Windows (3) |
|---|---|---|---|---|---|---|---|
| `blob()` | 5.4–8.9 (3) | 5.5 | 5.3 | 4.4–5.8 (3) | 4.2 (3) | 65 | 234–261 |
| `blob()`, 1 GiB | 5.5 (1) | — | — | 7.3 (1) | 5.2 (1) | — | — |
| `arrayBuffer()` | 101–179.9 (3); long task 94–103 | 81.7 | 136.5 | 4.2 in 2 of 3; 77.3 in run 1 | 4.2–4.4 (3) | 59 | 161–169, at the end |
| `arrayBuffer()`, `no-store` | 117.7 (1) | — | — | — | — | — | — |
| body reader, chunks discarded | 18.1–31.8 (3) | 68 | 44.5 | 4.5–7.8 (3) | 4.4–4.7 (3) | 78 | 27–43 |
| body reader, `no-store` | 7.7 (1) | — | — | — | — | — | — |
| body reader, 1 GiB | 131.5 (1) | — | — | — | — | — | — |
| reader keeping chunks, joined at the end | 136.3 (1; join 131.9 ms) | — | — | 70.1 (1; join 68.2 ms) | 27.5 (1; join 26.1 ms) | 74 (join 39 ms) | 62–65 (join 49–53 ms) |
| XHR `arraybuffer` | 72.2 (1) | — | — | 40 (1) | 20.4 (1) | 56 | 125–138 |
| `text()` (ASCII) | 215.2–269.4 (3) | 205.4 | 97.6 | 572.5–1,385.5 (3) | 110.9–129.9 (3) | 413 | 1,652–2,445 |
| `text()`, `no-store` | 121.2 (1) | — | — | — | — | — | — |
| `json()`, 64 MiB | 234–250.9 (3) | 238.1 | 242.3 | 233.5–266.6 (3) | 186.3–190.1 (3) | 282 | 556–625 |

The first Firefox `arrayBuffer()` run, the only one of the three that reached the load gate, took about five times as long as the other two (body 811.9 ms against 145–163.2 ms) and had gaps of 69–77 ms in the middle of the download. Its cause was not examined ✅[^db-lab]. In the quiet re-run all three `arrayBuffer()` runs reached the 2.0 gate, their bodies took 105.6–111.7 ms, and no gap exceeded 4.4 ms: the slow run did not recur in 3 runs, and its cause is still not examined ✅[^db-ff-quiet].

**Where the gap fell.** In Chrome the `arrayBuffer()` and `text()` gaps began 5–86 ms into a 195–327 ms download and ran into the final copy. That is the eager buffer's read loop plus the end-of-body work. With `no-store`, the `arrayBuffer()` gap began at 43 ms and ended with the body ✅[^db-lab].

**Memory** (`performance.memory.usedJSHeapSize` peak) ✅[^db-lab]:
- 256.5–256.6 MiB for `arrayBuffer()` and `text()`;
- 0.6 MiB for `blob()`, whose bytes live in the browser process;
- 165.9–169.6 MiB for a body reader that kept nothing, and 778.8 MiB for a 1 GiB reader;
- 512.7 MiB for keep-and-join.

### A Chrome trace: where the time went

One trace run per case; one-minute load 1.93–6.55 (the load gate was not reached in 4 of the 17 traces). "Busy" is the time `CrRendererMain` spent in tasks during the download ✅[^db-lab]:

| Case | Main thread busy | Tasks | Longest task | Other threads |
|---|---|---|---|---|
| idle page (heartbeat only) | 3% (39.2 of 1,504 ms) | 543 | 2.2 ms | — |
| `blob()` | 2% (4.2 of 211 ms) | 90 | 2.6 ms | browser thread pool 190.3 ms (blob storage) |
| `blob()` called 200 ms late | 21% (111.2 of 539 ms) | 4,945 | 2.4 ms | the same, plus the main thread copying the eagerly buffered body back out |
| `blob()` 200 ms late, `no-store` | 3% (13.4 of 408 ms) | 162 | 3.1 ms | browser thread pool 189.1 ms (blob storage) |
| `arrayBuffer()` | 96% (159 of 166 ms) | 482 | 59.8 ms (final copy) | network IO thread 45.9 ms |
| `arrayBuffer()`, `no-store` | 93% (199.7 of 215 ms) | 1,132 | 116.1 ms (final copy) | network IO thread 31.1 ms |
| body reader | 64% (74.9 of 116 ms) | 1,006 | 4.7 ms | network IO thread 53.8 ms |
| body reader, `no-store` | 63% (67.8 of 108 ms) | 3,800 | 2.3 ms | network IO thread 12.2 ms |
| `text()` | 98% (269 of 275 ms) | 23 | 185.4 ms (`TextResourceDecoder::Decode` 34.8 ms inside) | network IO thread 71.2 ms |
| XHR `arraybuffer` | 28% (144.7 of 519 ms) | 3,440 | 58.2 ms (final) | network service thread pool 325.6 ms, network IO thread 110.4 ms |
| `json()`, 64 MiB | 99% (283.9 of 286 ms) | 28 | 233.1 ms (major GC 30.2 ms inside) | three renderer thread-pool threads, 32.9–35.3 ms each |
| worker, `arrayBuffer()` transferred | 2% (4 of 181 ms) | 75 | 1.6 ms | `DedicatedWorker thread` 178.1 ms |
| worker, `arrayBuffer()` cloned | 20% (60.7 of 304 ms) | 100 | 56 ms (`SerializedScriptValueFactory::deserialize` 55.4) | worker 199.4 ms |
| worker, `json()` object posted | 33% (269.3 of 808 ms) | 208 | 263.9 ms (deserialize, 14 minor GCs 51.5 ms inside) | worker 299.4 ms |
| Edge `arrayBuffer()` | 94% (236.8 of 252 ms) | 2,224 | 97.9 ms (final copy) | network IO thread 52.7 ms |

Tracing slows the page, so take times from the heartbeat tables and the split of work from this one. A heartbeat gap can be longer than the longest task, because tasks of the networking queue ran back to back before the timer got a turn ✅[^db-lab].

### Large JSON: the parse is the block, with GC inside

Servers: `fetch` + `json()` of 100 MB, and the same body read with `text()` then `JSON.parse` timed alone, 3 runs each ✅[^ds-lab]:

| Runtime | `json()` largest gap (ms) | `JSON.parse` alone (ms) | Cheap endpoint worst (ms) | One-minute load |
|---|---|---|---|---|
| Node.js | 407.2–452.3 | 371.6–385.0 | 413.3–445.7 | 2.3–2.9 |
| Bun | 238.7–298.3 | 211.0–231.1 | 231.6–291.7 | 2.2–3.1 (gate not reached in 1 of 3 runs) |
| Deno | 355.6–385.2 | 335.0–337.6 | 355.5–387.0 | 2.4–2.8 |

GC inside that gap ✅[^ds-lab]:
- **Node.js:** GC entries up to 14.7–23.1 ms each, totalling 85–110.5 ms.
- **Deno** (`--trace-gc` log, one run): 10 collections, total 101.6 ms, longest 31 ms.
- **Bun** (`BUN_JSC_logGC=1` log, one run, whole run): 2 collections, longest 4.4 ms.

Pages: `json()` of 64 MiB had a largest gap of 234–250.9 ms in Chrome (3 runs), 238.1 ms in Edge, 242.3 ms in the focused window, 233.5–266.6 ms in Firefox (3 runs, all reaching the load gate; quiet re-run, gate 2.0 reached in 3 of 3: 186.3–190.1 ms ✅[^db-ff-quiet]) and 282 ms in WebKit ✅[^db-lab] (556–625 ms on Windows 11 x64, WebKit build 2311, 3 runs ✅[^lab-win]). Split into two steps (`text()`, then `JSON.parse`, 1 run):
- Chrome: 97.1 ms of reading and decoding, then a 208 ms parse;
- Firefox: 178.9 ms, then a 175.3 ms parse ✅[^db-lab]; quiet re-run (1 run, gate 2.0 reached, one-minute load 1.81–1.91): 63.9 ms, then a 166.6 ms parse ✅[^db-ff-quiet].

The trace puts a 30.2 ms major GC and 12 minor GCs (22.8 ms) inside Chrome's parse task ✅[^db-lab].

`text()` of 100 MB of ASCII in servers took 25.8–37.2 ms (Node.js), 4.0–4.4 ms (Bun) and 12.4–25.5 ms (Deno). Bun adopted the bytes as a string with 0–10 ms of main-thread CPU ✅[^ds-lab]. Decoding 256 MiB of random bytes with `text()` in Node.js blocked for 2,927.2–2,955.7 ms ✅[^ds-lab].

### Block the page for 1000 ms: does the download keep going?

The page ran `busyWait(1000)` right after calling `arrayBuffer()` (`arrayBuffer-blocked-after-call`), or right after the headers (`arrayBuffer-main-blocked`). The server logged `[ms since its first write, bytes sent]` every 50 ms. One-minute load 2.29–6.75 over these runs ✅[^db-lab]. The Firefox quiet re-run has its own row: load gate 2.0 reached in 3 of 3, one-minute load 1.88–2.19 ✅[^db-ff-quiet]. The Windows row: Windows 11 x64, WebKit build 2311, 2026-12-03 ✅[^lab-win]:

| Browser | Server timeline | Reading |
|---|---|---|
| Chrome headless (3 runs) | `[1003,5242880]`, `[1004,5242880]`, `[1004,5242880]`: 5 MiB sent, then nothing until the block ended | the main thread empties the pipe, so a blocked page stops its download |
| Chrome focused (1) | `[[0,1048576],[1002,4194304],[1053,177209344],[1093,268435456]]` | same |
| Edge (1) | `[1004,5242880]` | same |
| Firefox (3 runs; none reached the load gate) | `[1004,5242880]`, `[1002,5242880]`, `[1018,5242880]` | the start of `arrayBuffer()` waits for the main thread (§3), so the body is not being read yet |
| Firefox, quiet re-run (3 runs; all reached the load gate) | `[1002,6291456]`, `[1001,5242880]`, `[1002,6291456]`: 5 or 6 MiB, then nothing until the block ended | same |
| WebKit (1) | `[[0,1048576],[51,264241152],[51,268435456]]` | everything was sent during the block; the body promise resolved 47 ms after it |
| WebKit, Windows (3) | everything by 464–545 ms, for example `[[0,1048576],[50,32505856],[105,41943040],…,[545,268435456]]` | everything was sent during the block; the body promise resolved 151–308 ms after it |

With the block right after the headers, WebKit's server sent 154 MB in the first 51 ms and the rest by 174 ms, all during the block ✅[^db-lab]. On Windows (WebKit build 2311, 3 runs) it sent everything by 422–674 ms, also during the block, and the body resolved 162–172 ms after it ✅[^lab-win].

### Chrome and Edge: a download the browser saves, and HTTPS against HTTP

Added after Phase 2 (2026-12-03 11:23–11:38): headless, `download-browser/trace-run.mjs` (`--download-dir`, `--https`), one run at a time through `tools/quiet.sh`, 3 runs per timing case, one-minute load 2.37–5.41 (load gate not reached in 6 of 51 runs) ✅[^db-lab].

A download the browser saves (`<a download>` on an attachment; the browser writes the file, the page waits for the runner's word that it completed):

| Case | Chrome (3 runs) | Edge (3 runs) |
|---|---|---|
| 256 MiB: page's largest gap / time to complete | 5.4–5.5 ms / 209–440 ms | 10.3–12.7 ms / 225–248 ms |
| 1 GiB: page's largest gap / time to complete | 5.4 ms / 724–805 ms | 10.9–21.4 ms / 784–805 ms |
| 256 MiB, page busy-waits 1000 ms 100 ms after the click: time to complete | 201–230 ms, during the block | 198–329 ms, during the block |
| Trace (1 run): page main thread busy / other threads | 4% (9.2 of 256 ms); browser thread pool 244.6 ms, network service 58.7 ms | 5% (12 of 230 ms); browser thread pool 193.2 ms, network service 56.8 ms |

Unlike `fetch` (5 MiB, then nothing until the block ended, above), a browser-saved download kept flowing while the page was blocked: the server sent the last byte after 199–226 ms in Chrome and 161–273 ms in Edge ✅[^db-lab]. The page's `usedJSHeapSize` stayed at 0.7–1.2 MiB ✅[^db-lab].

HTTPS against plain HTTP, the same runner and the same 256 MiB bodies; largest heartbeat gap ✅[^db-lab]:

| Case | Chrome HTTPS (3) | Chrome HTTP (3) | Edge HTTPS (3) | Edge HTTP (3) |
|---|---|---|---|---|
| `arrayBuffer()` | 63.4–75.6 ms | 79.3–101.3 ms | 67.4–81.4 ms | 70.5–124 ms |
| body reader, chunks discarded | 12–29.9 ms | 23.9–56.5 ms | 8.7–16 ms | 42.3–83.1 ms |
| body reader: chunks (median size) | 2,576–2,778 (64 KiB) | 661–817 (128 KiB) | 1,991–3,172 (64 KiB) | 581–761 (128–192 KiB) |

Firefox 161.0.1 and WebKit (2026-12-03 11:44–11:56, one-minute load 2.44–6.74, load gate not reached in 7 of 27 runs) ✅[^db-lab]; the last column is WebKit on Windows 11 x64 (WebKit build 2311, headless through Playwright with playwright-core 1.61.1, 2026-12-03 18:42–18:47, each run started below 20 % total CPU) ✅[^lab-win]:

| Case | Firefox (3 runs each) | WebKit (3 runs each) | WebKit, Windows (3 runs each) |
|---|---|---|---|
| Browser-saved download, 256 MiB: page's largest gap / time to complete | 5.4–21.8 ms / 339–603 ms | 10–12 ms (8 ms clock floor) / 127–145 ms | 17 ms (16 ms clock floor) / 581–823 ms |
| The same, 1 GiB | 4.2–44.4 ms / 1,111–1,582 ms | 9–12 ms / 469–886 ms; with a 1000 ms page block: done in 553–755 ms, during the block | 17–18 ms / 2,999–3,233 ms; with a 1000 ms page block: done at 2,630–3,343 ms, after the block, having kept flowing during it (366–498 MB sent within the server's first 1,100 ms) |
| 256 MiB, page blocked 1000 ms after the click: time to complete | 391–518 ms, during the block | 112–136 ms, during the block | 514–668 ms, during the block |
| `arrayBuffer()` 256 MiB, largest gap: HTTPS / HTTP | 4.2–5.6 ms / 5.1–6.4 ms | 70–76 ms / 50–67 ms | 161–166 ms / 157–171 ms |
| Body reader 256 MiB, largest gap: HTTPS / HTTP | 4.6–7.1 ms / 4.7–8.5 ms | 22–35 ms / 53–82 ms | 17–23 ms / 37–99 ms |

Firefox ran in `download-browser/ff-run.mjs` with a throwaway profile: download prefs in `user.js`, and the lab certificate trusted for that one `127.0.0.1:<port>` in the profile's `cert_override.txt`. That file's lines are "host:port:originAttributes \t sSHA256OIDString \t fingerprint \t" ✅[^db-ff-certoverride]; without the entry the page did not load within 15 s (one control run) ✅[^db-lab]. WebKit ran headless in `download-browser/wk-run.mjs` through the playwright-core 1.61.1 package already on the Mac, whose expected WebKit build is the installed revision 2311 ✅[^db-lab]. WebKit over HTTPS (13:31–14:06, one-minute load 2.38–5.96, load gate not reached in 7 of 19 runs) used Playwright's `ignoreHTTPSErrors: true` on a throwaway context whose only origin was the loopback lab server: all 7 requests of every HTTPS run went to `https://127.0.0.1:<port>`, so the ignore exposed nothing else. Certificate errors were ignored, but the TLS handshake and decryption still ran, in WebKit's Networking process ✅[^db-lab] ✅[^db-wk-netloader]. HTTPS was slower in WebKit (593–720 against 1,021–1,667 MB/s for `arrayBuffer()`) but added no new stall: the largest `arrayBuffer()` gap stayed the one at the end of the body, though at 70–76 ms against 50–67 ms over HTTP, and the reader's largest gap was shorter; 1 of the 4 HTTPS reader runs failed with "TypeError: Load failed" after the server had sent 254.8 MB and is not counted ✅[^db-lab]. On Windows HTTPS was slower still (92–93 against 216–309 MB/s for `arrayBuffer()`) and again added no new stall: the largest `arrayBuffer()` gap came at the end of the body; no run failed there ✅[^lab-win].

In traces (1 run each), the page's main thread was busy 61–72% over HTTPS (Chrome: 65% for `arrayBuffer()`, 61% for the reader; Edge: 72% and 59%), against 55–96% over HTTP; its events were pipe reads, microtask checkpoints, the final copy and GC, none for decryption ✅[^db-lab]. HTTPS delivered smaller pieces (about four times as many pipe reads), which cut the eager buffer's bursts into shorter tasks. The certificate was the lab's own, trusted only through `--ignore-certificate-errors-spki-list` on a throwaway profile ✅[^db-lab].

### Workers: what moves and what comes back

Servers: `worker_threads` in all three runtimes, 3 runs each; one-minute load 2.3–3.0 ✅[^ds-lab]:

| Case | Node.js | Bun | Deno |
|---|---|---|---|
| Worker: `fetch` + `arrayBuffer()` 256 MiB, transferred back | gap 6.6–13.7 ms; main CPU 10–20 ms | 4.5–5.2 ms; main 0–10 ms | 40.7–45.7 ms, at the worker's start; main 10–20 ms |
| Worker: `json()`, the object posted back (kind e) | 373.5–419.8 ms | 180.0–200.3 ms | 443.9–482.1 ms (+ 37.8–44.2 ms at start) |
| Worker: `json()`, a summary posted back | 5.4–7.0 ms; main 10–20 ms | not run | not run |

The worker did not download faster: Node.js reached 766–919 MB/s in the worker against 842–954 MB/s on the main thread ✅[^ds-lab]. The Node.js docs say workers "do not help much with I/O-intensive work" ✅[^ds-node-workers]. What a worker moves is the per-chunk work and the end-of-body work.

Pages: the worker fetches and posts the result; `deliverMs` is the page's receive time minus the worker's send time. One-minute load: Chrome 2.63–3.57, Edge 2.28–2.49, WebKit 2.31–2.76. The last column is WebKit on Windows 11 x64 (WebKit build 2311, 2026-12-03, a visible window, 3 runs, each started below 20 % total CPU) ✅[^lab-win]. Firefox 3.06–17.04: none of these Firefox worker runs reached the load gate. The slowest clone run (gap 232.8 ms, delivery 340.2 ms) ran while the load rose from 14.18 to 17.04, but another started at 15.34 and was the fastest of the three (gap 97.1 ms, delivery 166.5 ms), so the cause of the wide Firefox clone range was not established ✅[^db-lab]. The column "Firefox, quiet re-run" holds the re-run of the same 10 runs: load gate 2.0 reached in 10 of 10, one-minute load 1.53–1.96. Each of its three clone runs was faster than every first run (gap 35.5–38.8 ms, delivery 69.4–71.2 ms): against the re-run all three first runs were slow, at a one-minute load of 3.06–17.04, the one that started at 15.34 included. What slowed them (the load, or another difference between the two passes), and by such different amounts, was not examined ✅[^db-ff-quiet]:

| Case | Chrome headless (3) | Edge (1) | Firefox (3) | Firefox, quiet re-run (3) | WebKit (1) | WebKit, Windows (3) |
|---|---|---|---|---|---|---|
| `arrayBuffer()` 256 MiB, transferred: page's largest gap / `deliverMs` | 5.4–8.3 / 1.3–2.5 | 5.4 / 0.3 | 4.4–8 / 0.6–0.8 | 4.1–4.3 / 0.6 | 9 / 1 | 17 / 1–8 |
| the same, cloned (no transfer list) | 64.9–100 / 43.7–54.7 | 58.5 / 54.6 | 97.1–232.8 / 166.5–340.2 | 35.5–38.8 / 69.4–71.2 | 110 / 222 | 46–64 / 144–154 |
| `json()` 64 MiB, object posted back (kind e) | 244.1–252.7 / 207.4–218 | 281.2 / 226.7 | 260.8–314.9 / 521.7–600.1 | 235.3–240.7 / 479.9–510.2 | 228 / 864 | 471–483 / 1,602–1,795 |
| `json()` on the page, for comparison | 234–250.9 | 238.1 | 233.5–266.6 | 186.3–190.1 | 282 | 556–625 |
| raw JSON bytes transferred, parsed on the page | parse 245 ms (1) | — | parse 247.3 ms (1) | parse 202.8 ms (1) | — | — |

Blocking the page for 1000 ms while a worker downloads ✅[^db-lab]; the Firefox quiet re-run has its own row (1 run each, load gate 2.0 reached in both, one-minute load 1.70–1.81) ✅[^db-ff-quiet]; the Windows row: Windows 11 x64, WebKit build 2311, 2026-12-03 ✅[^lab-win]:

| Browser | Worker reading with a body reader, page blocked after the headers | Worker's `arrayBuffer()`, page blocked right after asking |
|---|---|---|
| Chrome headless (1) | all 268,435,456 bytes by 116 ms, during the block | headers 6.8 ms, body 164.4 ms |
| Chrome focused (1) | all bytes by 111 ms | — |
| Firefox (1 run each; the reader run reached the load gate, the `arrayBuffer()` run did not) | all bytes by 266 ms, during the block | headers 20.3 ms, body 1,188 ms (the server had sent everything by 98 ms) |
| Firefox, quiet re-run (1 run each; both reached the load gate) | all bytes by 211 ms, during the block | headers 2.6 ms, body 1,152.3 ms (the server had sent everything by 54 ms) |
| WebKit (1) | worker timeline `[[1063,268435456]]`: nothing until the block ended, although the server had sent everything by 50 ms | headers after 1000 ms, then body 231 ms |
| WebKit, Windows (3) | first bytes at 1,022–1,194 ms and all by 1,167–1,302 ms, after the block, although the server had sent everything by 370–810 ms | headers after 1,002–1,003 ms, then body 862–965 ms |

### At 50 MB/s, a network-like rate

256 MiB at 50 MB/s takes 5.4 s. Servers, 3 runs each; one-minute load 2.3–3.1 ✅[^ds-lab]:

| Runtime | `fetch` reader: largest gap / cheap endpoint worst (ms) | `fetch` + `arrayBuffer()`: largest gap (ms) |
|---|---|---|
| Node.js | 16.1–16.9 / 5.5–8.9 (ELU 0.165–0.168) | 111.2–127.3, at the end |
| Bun | 7.7–11.4 / 3.3–6.2 | 6.1–9.0 |
| Deno | 8.7–14.5 / 4.1–7.0 | 9.6–14.8 |

Pages ✅[^db-lab]:
- **Chrome headless** (1 run each, load 2.29–2.6): a body reader's largest gap was 14.2 ms. `arrayBuffer()` showed nothing until the end, then one 254.4 ms gap.
- **Firefox `arrayBuffer()`**: largest gap 11.9 ms (1 run, one-minute load 8.8–9.14, load gate not reached); quiet re-run: 7 ms (1 run, one-minute load 1.83–1.98, load gate 2.0 reached) ✅[^db-ff-quiet].

A slower link spreads the per-chunk work thin: Node.js ELU fell from about 0.97 to 0.17. It does not shrink the work done after the last byte. Node.js `json()` at 50 MB/s still blocked 422.3–473.3 ms ✅[^ds-lab].

### Servers over a delayed, lossy link (netem)

The passes above ran on plain loopback. A second server pass (2026-12-03 13:39–14:31) put a network emulator in the way ✅[^ds-lab]:
- **How:** each case ran in containers that share one network namespace with loopback only (no network).
  - `tc` netem delayed, and dropped, only the data server's traffic (port 18080, both directions).
  - The pinger's requests to the client's cheap endpoint stayed on plain loopback, so they still measure the client, not the link.
  - netem on loopback delays each direction, so the round-trip time (RTT) is twice the delay.
  - Scripts: `download-server/netem-case.sh` and `netem-pass.sh`.
- **Conditions:**
  - plain loopback, the control from the same runner;
  - `delay 10ms`: RTT about 20 ms;
  - `delay 25ms loss 1%`: RTT about 50 ms. netem dropped 20–40 of the 4,782–5,245 packets on the data port (both directions) per run.
- **Cases:** Node.js, Bun and Deno, each with a `fetch` body reader, `fetch` + `arrayBuffer()`, and a `node:http` client discarding chunks. 256 MiB each, 3 runs each: 81 runs, all exit 0.
- **Load:** the gate was reached in 43 of the 81 runs (one-minute load 2.0–8.2), so the ranges are wider than in the main pass.

Each cell gives the three conditions in order: loopback / RTT 20 ms / RTT 50 ms with 1% loss. Values are ranges over 3 runs ✅[^ds-lab]:

| Runtime, case | MB/s | Largest gap (ms) | p99 gap (ms) | Cheap endpoint worst (ms) |
|---|---|---|---|---|
| Node.js `fetch` reader | 236–1,045 / 134–153 / 16.4–20.4 | 14.9–309 / 17.2–30.9 / 21–38.3 | 12–67.7 / 9.5–10.9 / 7.2–8.3 | 10–378 / 17–34.1 / 19.3–27.3 |
| Node.js `fetch` + `arrayBuffer()` | 376–522 / 128–134 / 18.9–21.2 | 225–335 / 266–316 / 340–368 (end of body) | 9.6–22.1 / 10.8–12.9 / 9.3–10 | 225–335 / 256–313 / 329–361 |
| Node.js `node:http` | 912–1,366 / 137–149 / 20.2–22.7 | 10.1–10.8 / 13.2–26.5 / 19.3–30 | 6.2–10.5 / 9.8–11.9 / 6.7–8 | 8.6–15 / 13.1–33.2 / 14.6–27.5 |
| Bun `fetch` reader | 2,000–2,372 / 142–150 / 17.7–23 | 3.9–4.6 / 6.8–10.1 / 21.6–26.9 | 3.9–4.4 / 5.5–6.4 / 5–6.3 | 0.9–3.8 / 6.3–8.4 / 12.7–20 |
| Bun `fetch` + `arrayBuffer()` | 1,806–2,100 / 137–147 / 15.9–22.7 | 4.3–5.6 / 9.8–18.9 / 15–29.8 | 3.9–4.6 / 5.6–9 / 5.3–7.1 | 1.1–2 / 10.3–13.1 / 14.7–29.8 |
| Bun `node:http` | 1,604–2,262 / 143–150 / 19.7–33.3 | 12.4–24.9 / 15–22.6 / 14.3–39 | 12.4–24.9 / 11.2–11.7 / 7.1–8.8 | 9.8–12.3 / 11.8–18.6 / 12.5–50 |
| Deno `fetch` reader | 809–1,820 / 145–151 / 19.3–23.5 | 13–42.4 / 12–18.9 / 20.3–79.3 | 13–19.4 / 5.7–7 / 6.2–7.5 | 6–47.5 / 13–19.9 / 20.1–114 |
| Deno `fetch` + `arrayBuffer()` | 1,078–1,267 / 146–148 / 21.5–23.7 | 16.6–20.3 / 18–26.1 / 24.2–37.8 | 16.6–20.3 / 9.2–15.5 / 6.7–8.6 | 9.6–17.7 / 18.7–28.8 / 12.1–37.3 |
| Deno `node:http` | 1,034–1,310 / 146–150 / 18.9–23.3 | 7.4–8.2 / 11.2–51.5 / 16.6–25.8 | 5.5–6.3 / 6.2–9.1 / 7.6–8.2 | 57.2–115 / 15–99.3 / 20–25.1 |

What the link changes and what it does not ✅[^ds-lab]:
- **The link sets the speed.** All three runtimes ran at 128–153 MB/s with an RTT of 20 ms, and at 15.9–33.3 MB/s with an RTT of 50 ms and 1% loss.
- **The slices thin out.** Node.js ELU fell from 0.9–1 on loopback to 0.3–0.4 (RTT 20 ms) and to 0.1–0.2 (RTT 50 ms with loss). On the lossy link the p99 gap was 5–10 ms in every case.
- **The largest gap did not shrink.** Over the 8–17 s downloads on the lossy link, every case had gaps of 14–39 ms, and one Deno reader run had 79.3 ms.
  - These gaps appeared also in Bun's `arrayBuffer()`, whose main thread does no per-chunk work by the source reading (§3). Its main thread still used CPU in proportion to the window: 20–30 ms over 0.13–0.15 s (loopback), 140–160 ms over 1.8–2.0 s (RTT 20 ms), 670–1,150 ms over 11.8–16.9 s (RTT 50 ms with loss) ✅[^ds-lab], about 60 to 80 ms per second, of the same order as the 1 ms heartbeat and the pinger's requests that the client process serves; that split was not traced.
  - So gaps of this size occur without per-chunk work; a likely reading is that a longer window collects more stray gaps. Their cause was not traced.
- **The end work stays.** Node.js `arrayBuffer()` ended with one gap of 225–335 ms (loopback), 266–316 ms (RTT 20 ms) and 340–368 ms (RTT 50 ms with loss). Bun and Deno `arrayBuffer()` showed no end gap in any condition.
  - This runner's loopback end gap (225–335 ms) is larger than the main pass's 88–108 ms. The runs differ in container layout (client, server and namespace in separate containers) and in load (2.8–5.4 against 2.3–2.9). The cause was not isolated.
- **Deno's socket delay shrank on the slower links**, as expected when the data socket is no longer always ready (Tokio's event interval, next section); readiness itself was not measured. The worst wait for `node:http` was:
  - 57.2–115 ms on loopback;
  - 15.0–17.2 ms in 2 of 3 runs at an RTT of 20 ms. The third run, at a load of 4.4, also had heartbeat gaps of 46.7–51.5 ms and a 99.3 ms wait;
  - 20.0–25.1 ms at an RTT of 50 ms with loss, about the level of Node.js on the same link (14.6–27.5 ms).
- **One outlier:** one loopback Node.js reader run, at a load of 4.8, reached only 236 MB/s and had a 308.6 ms gap. The other two ran at 1,014–1,045 MB/s with gaps of 14.9–25 ms.

### Pages over a delayed link (user-level proxy)

The browser runs above used plain loopback. A later pass (2026-12-03 16:39–16:49, tracker T-169) put a delay between Chrome and the page server ✅[^db-lab]:
- **Why a proxy.** A first attempt used the macOS packet filter's dummynet pipes. Its round-trip check read 0.2–3.4 ms, the same as plain loopback, so nothing was delayed and its runs are not used (`download-browser/t108-attempt-1/README.md`) ✅[^db-lab].
- **How.** `tools/delay-proxy.mjs` is a Node.js TCP (Transmission Control Protocol) proxy on 127.0.0.1, run as a normal user ✅[^db-lab]:
  - Think of a courier who holds every parcel for 10 ms before passing it on, in the order received.
  - It holds every chunk it reads, in each direction, for the set one-way delay, then writes it on unchanged.
  - It stops reading while the other side cannot take more bytes, so its memory stays bounded.
  - The runner keeps its server on one port (`LAB_PORT`) and opens the page on the proxy's port (`LAB_PUBLIC_PORT`), so the page and every request it makes cross the proxy. Each run's `.err` line ends with `via=127.0.0.1:18091`.
- **Bandwidth** comes from the server's own send rate (`case.sh`'s rate, bytes per second); the proxy adds only delay.
- **Check before each condition** (`tools/delay-proxy-check.mjs`, results in `out/dly-rtt-checks.txt`) ✅[^db-lab]:
  - a TCP connect plus a 1-byte request and a 1-byte reply through the proxy, 5 times;
  - a 32 MiB transfer through the proxy, whose SHA-256 hash matched the bytes sent in every condition.
- **Conditions** (the delays of the server netem pass), with the measured connect plus reply ✅[^db-lab]:

  | Condition | One-way delay | Server rate | Connect + reply, 5 tries (ms) |
  |---|---|---|---|
  | proxy alone | 0 ms | unlimited | 3.6, then 0.6 four times |
  | RTT about 20 ms | 10 ms | 140 MB/s | 21.9–25.8 (median 22.8) |
  | RTT about 50 ms | 25 ms | 25 MB/s | 51.8–54.1 (median 52.2) |

  The delayed readings were 1.8–5.8 ms above twice the delay, the medians 2.8 and 2.2 ms above. The proxy rounds each wait up to whole milliseconds, and the first try also sets up the connection.
- **Cases:** Chrome 158.0.8127.108 headless, 256 MiB, with `arrayBuffer()`, a body reader that discards its chunks, and `blob()`. 3 runs per case per condition: 27 runs, all exit 0 (`download-browser/dly-pass.sh`, outputs `out/dly-*`, ranges in `out/dly-aggregate.txt`) ✅[^db-lab].
- **Load:** the gate was reached in 22 of the 27 runs; one-minute load 2.22–5.32 ✅[^db-lab].

**What a user-level proxy cannot model.** It sees a stream of bytes, not packets, so ✅[^db-lab]:
- **No packet loss.** It cannot drop a TCP segment, so the 1% loss of the server pass has no counterpart here.
- **No delayed handshake.** The browser's connect completes at once against the proxy. Over a real link the connect costs one more round trip. Here the response headers arrived about one round trip after `fetch()`: 23.3–28.5 ms at an RTT of 20 ms (9 runs), and 53.4–58 ms at 50 ms (7 of 9 runs; 86.9 and 103.9 ms in the other two).
- **No real TCP over the delay.** Both legs of the proxy are plain loopback, so TCP's congestion and receive windows never see the delay.
- **No bottleneck queue.** The bandwidth is the server pacing itself.

So a real network with latency and loss was still not measured for pages.

**Largest heartbeat gap (ms)**, 3 runs per cell; the first column is the main pass on plain loopback (§4, "Browsers: 256 MiB into a page") ✅[^db-lab]:

| Body method | Loopback, main pass | Proxy, no delay | RTT 20 ms, 140 MB/s | RTT 50 ms, 25 MB/s |
|---|---|---|---|---|
| `blob()` | 5.4–8.9 | 5.5–5.7 | 5.4–9.4 | 5.5–10.7 |
| body reader, chunks discarded | 18.1–31.8 | 10.6–24.6 | 10.6–18.2 | 14.4–34.7 |
| `arrayBuffer()` | 101–179.9 | 74.3–87.9 | 83.1–223.4 | 200.8–216.6 |
| `arrayBuffer()`, longest long task | 94–103 (2 per run) | 69–84 (1 per run) | 78–221 (1 per run) | 198–214 (1 per run) |

**p99 gap and page speed** (decoded bytes over the download window), same runs ✅[^db-lab]:

| Body method | Loopback, main pass | Proxy, no delay | RTT 20 ms, 140 MB/s | RTT 50 ms, 25 MB/s |
|---|---|---|---|---|
| `blob()`: p99 (ms) / MB/s | 5.3–5.4 / 585–1,521 | 5.3–5.7 / 1,267–1,867 | 5.3–5.5 / 138 | 5.4 / 25 |
| body reader: p99 (ms) / MB/s | 18.1–31.8 / 1,901–2,728 | 10.1–24.6 / 1,675–1,820 | 5.6–13.2 / 138 | 5.3–5.4 / 25 |
| `arrayBuffer()`: p99 (ms) / MB/s | 101–179.9 / 1,281–1,378 | 8.2–25.4 / 1,014–1,155 | 5.7–8.8 / 124–133 | 5.3–5.4 / 24 |

What the delay changes and what holds ✅[^db-lab]:
- **The proxy alone adds no main-thread cost.** With no delay, every largest gap stayed within or below the main pass's range, at 1,014–1,867 MB/s. The proxy is a separate process.
- **The rate sets the speed.** The page received 124–138 MB/s and 24–25 MB/s; the server sent at 140 and 25 MB/s.
- **The slices thin out.** At an RTT of 50 ms, the p99 gap of all three methods was 5.3–5.4 ms, close to the page's timer floor of about 4.5 ms.
- **`blob()` stays cheap:** largest gap 10.7 ms or less in every condition, heap peak 0.6–0.9 MiB.
- **A body reader still shows stray gaps.** Over a 10.7 s download at an RTT of 50 ms its largest gap was 14.4–34.7 ms while its p99 was 5.3–5.4 ms. The server pass on its slow link showed the same pattern (stray gaps of 14–39 ms). Their cause was not traced.
- **The end work stays and moves to the end.** On plain loopback the `arrayBuffer()` gap began 5–86 ms into the transfer. Over the delayed links each run had one long task. It began when the last bytes arrived and lasted to the end of the body:
  - at 1,939–1,944.6 ms after `fetch()` (RTT 20 ms); `blob()` and reader runs of that condition had their last byte at 1,942.1–1,946.1 ms;
  - at 10,783.6–10,815.5 ms (RTT 50 ms), against 10,787.1–10,834.9 ms.
- **That end gap was longer on the slow link:** 200.8–216.6 ms at 25 MB/s, against 74.3–87.9 ms through the proxy with no delay. This matches the single loopback run at 50 MB/s, which ended with 254.4 ms (§4, "At 50 MB/s"). Why the final task takes longer when the body arrives slowly was not traced.
- **Memory held:** `arrayBuffer()` peaked at 256.6–256.9 MiB of JavaScript heap in every condition.

### Deno: the event-interval A/B

Deno `node:http` 1 GiB, the cheap endpoint's wait, 3 runs each; one-minute load 2.18–3.83 ✅[^ds-lab]:

| Setting | Median wait (ms) | Worst wait (ms) | Heartbeat largest gap (ms) | MB/s |
|---|---|---|---|---|
| default (61) | 1.9–33.8 | 39.0–44.0 | 5.4–5.8 | 2,719–2,876 |
| `DENO_TOKIO_EVENT_INTERVAL=1` | 1.4–1.5 | 3.6–5.2 | 5.2–8.7 | 2,561–2,711 |
| default, `node:https` | 39.7–54.9 | 74.1–108.5 | 39.8–44.6 (start) | 1,384–1,506 |
| `=1`, `node:https` | 2.1–2.2 | 38.8–44.1 (the start) | 38.0–61.4 (start) | 1,461–1,535 |

### A second machine: Windows 11 x64, natively and in WSL2

**Set-up** (measured ✅[^lab-win]):
- **Machine:** a Windows 11 Pro x64 laptop, Intel Core i7-10750H (6 cores, 12 logical CPUs), on mains power; the download parts ran on 2026-12-03 between 14:44 and 15:25.
- **Gate:** Windows has no load average, so each run started only when total CPU use over 2 s was below 20 %; all 234 download runs (162 server runs, calibration and end-cost runs included, and 72 page runs) passed on the first try.
- **Servers natively:** the data server and the pinger are Node.js 24.22.1 processes on `127.0.0.1`; the measured client is Node.js 24.22.1, Bun 1.4.5 or Deno 2.9.8. Main-thread CPU comes from `process.threadCpuUsage()`, which reported the calling thread alone in all three runtimes; "other threads" is the process total minus that. Thread names exist only in the containers (`/proc`).
- **Servers in WSL2:** the macOS layout, one container per case with `--network none`, linux amd64 images, in Docker Desktop's WSL2 VM. These rows are the like-for-like comparison with the macOS container rows.
- **Sizes:** 256 MiB for bytes and the same 100 MB JSON; the macOS streaming table used 1 GiB, so compare MB/s and gaps, not totals.
- **Speed:** this CPU took 1.8–2.1 times as long as the M2 for `json()` and 1.9–2.6 times for `JSON.parse` alone (ratios of range midpoints), so the orders and ratios between runtimes carry over, the milliseconds do not.

**Servers, natively on Windows** (3 runs each; "endpoint" is the pinger's wait for `GET /ping` on the measured process ✅[^lab-win]):

| Runtime, case | MB/s | Largest gap (ms) | Heartbeat p50 while streaming (ms) | Endpoint p50 / worst (ms) | Main thread / other threads CPU (ms) |
|---|---|---|---|---|---|
| Node.js `node:http`, chunks discarded | 625–637 | 32–33.9 | 23.1–26.3 | 24.8–27.6 / 30.3–32.4 | 328–423 / 77–173 |
| Node.js `fetch` body reader | 493–527 | 41–49.4 | 24.3–32.4 | 31.3–33.5 / 38–54.1 | 469–516 / 203–282 |
| Node.js `fetch` + `arrayBuffer()` | 427–446 | 126.7–134.3, ending with the body | 28.9–31.2 | 31.1–33.3 / 118.5–125.3 | 548–624 / 326–407 |
| Node.js `fetch` + `json()`, 100 MB | 97–105 | 745.8–808.3 | 9.8–33.1 | 35–38.4 / 762–819.8 | 921–1,016 / 297–483 |
| Node.js worker, `arrayBuffer()` transferred | 386–414 | 16–16.6 | 14–14.3 | 0.7 / 1.1–1.8 | 0–16 / 828–1,016 |
| Bun `node:http` | 239–275 | 5.5–11.8 | 1.61–1.62 | 1.1–1.2 / 2.6–6.1 | 94–282 / 0–78 |
| Bun `fetch` body reader | 251–398 | 3.5–6.8 | 1.6–1.61 | 0.9–1 / 1.9–3.5 | 171–281 / 234–250 |
| Bun `fetch` + `arrayBuffer()` | 1,887–2,466 | 2.2–2.8 | 1.78–1.92 | 0.7–1 / 1.1–1.4 | 0–15 / 78–94 |
| Bun `fetch` + `json()`, 100 MB | 156–175 | 527.6–584.5 | 1.92 | 0.7–1 / 515.4–583.4 | 515–562 / 266–313 |
| Bun worker, transferred | 1,934–2,182 | 2.6–6.0 | — | 0.6–0.8 / 1–1.3 | 0 / 78–125 |
| Deno `node:http` | 608–682 | 14.3–15.5 | 2.38–2.53 | 3.2–35.2 / **164–174.5** | 297–344 / 110–234 |
| Deno `fetch` body reader | 298–365 | 15.8–16.3 | 1.29–1.3 | 1.3–1.5 / 10–15 | 328–359 / 31–64 |
| Deno `fetch` + `arrayBuffer()` | 404–679 | 57.8–63.4, ending with the body | 2.02–2.04 | 1.1–1.3 / 49–55.5 | 219–234 / 0–16 |
| Deno `fetch` + `json()`, 100 MB | 106–119 | 649.7–677.4 | 2.0–3.2 | 0.9–1.1 / 635.3–671 | 703–734 / 126–188 |
| Deno worker, transferred | 813–873 | 38.5–47.2, at the worker's start | — | 0.8–0.9 / 1.3–2.0 | 0–78 / 250–313 |

**Servers in WSL2 containers**, beside the macOS (OrbStack) container values of this section's tables (3 runs each ✅[^lab-win] ✅[^ds-lab]):

| Runtime, case | MB/s | Largest gap (ms) | Endpoint worst (ms) | Main / other threads CPU (ms) | macOS container |
|---|---|---|---|---|---|
| Node.js `node:http` | 941–1,199 | 5–6.9 | 5.5–9.9 | 216–273 / 134–157 | 1 GiB: gap 6.9–13.1, endpoint 4.0–6.6 |
| Node.js `fetch` reader | 846–857 | 10.6–10.7 | 7.4–13.5 | 309–312 / 225–250 | 1 GiB: gap 15.0–19.6, endpoint 4.1–7.7 |
| Node.js `fetch` + `arrayBuffer()` | 263–297 | **424.5–488.5**, ending with the body | 422.9–487.1 | 898–1,013 / 273–288 | gap 88.1–107.5 at the end, main 270–300 |
| Node.js `fetch` + `json()` | 84–95 | 855.4–944.1 | 850.3–943.6 | 1,048–1,189 / 437–513 | 407.2–452.3 |
| Node.js worker, transferred | 257–300 | 4.6–6.2 | 1–3.1 | 68–73 / 1,155–1,327 | 6.6–13.7, main 10–20 |
| Bun `fetch` reader | 1,241–1,281 | 3.6–3.8 | 2.2–2.8 | 100–107 / 139–155 | 1 GiB: gap 4.5–4.9 |
| Bun `fetch` + `arrayBuffer()` | 952–1,563 | 1.6–1.7 | 1–1.3 | 17–22 / 158–272 | 4.4–4.8, main 0–20 |
| Bun `fetch` + `json()` | 143–153 | 581.4–595.5 | 579–593.5 | 577–593 / 353–434 | 238.7–298.3 |
| Deno `node:http` | 886–1,094 | 5.6–6.6 | 17.9–48.6 | 230–280 / 52–57 | 1 GiB: gap 5.4–5.8, endpoint 39.0–44.0 |
| Deno `fetch` + `arrayBuffer()` | 974–1,056 | 16–20.1 | 16.1–21.9 | 240–260 / 4–21 | 8.5–11.6, main 80–100 |
| Deno `fetch` + `json()` | 108–118 | 760.6–835.3 | 759.7–834.9 | 820–910 / 260–294 | 355.6–385.2 |
| Deno worker, transferred | 1,096–1,246 | 34–39.3, at the worker's start | 33.1–36 | 20–30 / 217–255 | 40.7–45.7 at the start |

In the containers, the "other threads" were the ones named in §2: Bun's `HTTP Client` (150–260 ms for a 256 MiB `arrayBuffer()`), Node.js's `V8Worker` (120–260 ms in the `node:http`, body-reader and `arrayBuffer()` cases, 410–480 ms with `json()`) and its `WorkerThread` (860–1,020 ms in the worker case) ✅[^lab-win].

**End costs timed alone** (`end-costs.mjs`, no network, natively, 3 runs; ms ✅[^lab-win]):

| Step after the last byte | Node.js | Bun | Deno | macOS container: Node.js / Bun / Deno |
|---|---|---|---|---|
| `Buffer.concat` of 4,096 × 64 KiB | 61.6–69.9 | 53.9–55.5 | 58.2–61.5 | 36.4–41.7 / 23.5–26.3 / 49.0–49.2 |
| `new Uint8Array(joined).buffer` | 45.7–48.0 | 48.2–66.7 | 45.9–48.1 | 65.4–71.3 / 29.5–33.3 / 49.0–51.5 |
| `TextDecoder` of 64 MiB random bytes | 889.0–925.6 | 938.4–952.8 | 911.3–938.7 | 720.7–739.3 / 574.2–590.9 / 688.2–699.5 |
| `JSON.parse` of 100 MB | 718.8–777.0 | 544.8–569.4 | 618.6–638.3 | 365.4–406.5 / 205.8–215.4 / 293.1–336.6 |
| `structuredClone` of the parsed array | 1,459.5–1,478.1 | 1,661.2–1,707.2 | 1,404.5–1,463.2 | 746.3–778.8 / 857.6–872.9 / 757.0–864.9 |

**What held, and under which conditions** (measured ✅[^lab-win]):
- **Which thread does the network work:** as on macOS, natively and in WSL2. Bun's `fetch` + `arrayBuffer()` cost the main thread 0–15 ms natively; Deno did the same download on its main thread (219–234 ms, other threads 0–16 ms); Node.js delivered every chunk on its main thread (ELU 0.89–0.98 while streaming natively).
- **Streaming natively in Node.js is not short slices.** The heartbeat's median gap was 23–32 ms and the cheap endpoint's median wait 25–34 ms in every native Node.js streaming case; its worst wait was 30–54 ms, against 4.0–7.7 ms in the macOS containers and 5.5–13.5 ms in WSL2. The mechanism is libuv's Windows loop (§3, "Node.js on Windows") ✅[^ds-libuv-wincore].
- **A timer heartbeat still misses Deno's socket delay, more so natively:** during a `node:http` download the heartbeat's largest gap was 14.3–15.5 ms while the cheap endpoint waited up to 164–174.5 ms (WSL2: 17.9–48.6; macOS: 39–44).
- **The end of `arrayBuffer()`:** Node.js ended with 126.7–134.3 ms natively, its two copies alone taking 107.3–116.7 ms there, summed per run (macOS: 88–108 ms gap, 102–113 ms copies). Bun showed no end gap anywhere. Deno showed none in either container set, but natively a 57.8–63.4 ms gap ended its body, close to its 58.2–61.5 ms `Buffer.concat` alone; whether Deno's Windows build joins the chunks on the main thread was not traced.
- **`json()` of 100 MB** blocked in every runtime, in the same order as on macOS (Bun shortest, Node.js longest): 527.6–584.5, 649.7–677.4 and 745.8–808.3 ms natively for Bun, Deno and Node.js.
- **A worker with a transferred result** left the main thread free: Node.js's largest gap was one 15.5 ms timer step (16–16.6 ms, deep dive A explains the step), Bun's 2.6–6.0 ms; Deno again paid 38.5–47.2 ms at the worker's start (macOS 40.7–45.7).
- **Not explained:** in WSL2, Node.js's `fetch` + `arrayBuffer()` ended with a 424.5–488.5 ms gap, about 3.5 times the native value and about 4.7 times the macOS value (ratios of the range midpoints; the range ends give 3.2–3.9 and 3.9–5.5 times), with 898–1,013 ms of main-thread CPU for the download; loopback throughput was also far below macOS's (Node.js `node:http` 625–637 MB/s natively and 941–1,199 MB/s in WSL2, against 2,114–2,475). Neither was examined.

**Over a shaped loopback in WSL2** (netem `delay 25ms loss 1%` on `lo` of one shared network namespace; 3 runs per case, 45 runs; 0.70 % of packets dropped) ✅[^lab-win]. Unlike the macOS emulated link, which shaped only the data server's port, this shaped every loopback packet, the pinger's included, so each request and reply waits 25 ms and the cheap endpoint measures the link too.
- **The link set the speed:** 16–32 MB/s, close to macOS's 15.9–33.3 MB/s at an RTT of 50 ms with 1% loss.
- **Streaming slices thinned out:** Node.js ELU 0.039–0.063, and the largest streaming gaps stayed at 2.2–10.7 ms in all runtimes apart from Deno's 36 ms worker start. The 14–39 ms stray gaps of the macOS lossy link did not appear.
- **The end work did not shrink:** Node.js `arrayBuffer()` still ended with 429.6–450 ms, and `json()` blocked 595.9–959.6 ms across the three runtimes.
- **The cheap endpoint's median was the round trip** (50.7–50.9 ms), and its worst waits of 305–404 ms appeared in every runtime, also in Bun cases whose main thread stayed free: they came from lost packets on the link, not from the event loop. Their retransmission timing was not examined.

**Pages on Windows, headless** (`download-browser/page.js`, 3 runs per browser; largest heartbeat gap in ms; macOS from the tables above, Firefox's quiet re-run in parentheses ✅[^lab-win] ✅[^db-lab] ✅[^db-ff-quiet]):

| Case | Chrome | Edge | Firefox | macOS Chrome / Edge / Firefox |
|---|---|---|---|---|
| page MB/s, 256 MiB `arrayBuffer()` | 250–325 | 264–285 | 216–236 | about 820–1,380 (Chrome) |
| `blob()` | 6.6–6.8 | 6.6–7.0 | 5.0–5.5 | 5.4–8.9 / 5.5 / 4.4–5.8 (4.2) |
| `arrayBuffer()` | 85.3–96.3, at the end (long task 81–91) | 89.8–136, at the end (long task 86–131) | 5.1–5.9 | 101–179.9 / 81.7 / 4.2 in 2 of 3 runs (4.2–4.4 in 3 of 3) |
| body reader, chunks discarded | 16.7–22.9 | 17.4–22.7 | 5.3–6.7 | 18.1–31.8 / 68 / 4.5–7.8 (4.4–4.7) |
| `text()`, ASCII | 80.2–101.1 | 78.6–89.7 | 242.7–258.7 | 215.2–269.4 / 205.4 / 572.5–1,385.5 (110.9–129.9) |
| `json()`, 64 MiB | 476.4–549.6 | 510.1–578.4 | 389.1–415.2 | 234–250.9 / 238.1 / 233.5–266.6 (186.3–190.1) |
| worker `arrayBuffer()`, transferred: page gap / `deliverMs` | 6.5–7.1 / 0.4–0.5 | 6.4–6.5 / 0.3–0.5 | 5.2–5.8 / 1–1.3 | 5.4–8.3 / 1.3–2.5 (Chrome) |
| page blocked 1000 ms after the headers: server timeline | `[1004,6291456]`, rest by 1,704–1,797 ms | `[1004,6291456]`, rest by 1,650–1,689 ms | `[1004–1005,6291456]`, rest by 1,807–1,887 ms | about 5 MiB, then nothing until the block ended; Firefox, 1 run in each pass: `[1002,6291456]` (6 MiB) |

- **The page verdicts held:** Chrome and Edge copied the eagerly buffered body on the page's main thread at the end of `arrayBuffer()`, Firefox did not; `blob()` and a transferred worker result kept the page free; a page blocked after the headers stopped its own download until the block ended, after 6 MiB in all three browsers (3 of 3 runs each) ✅[^lab-win]. Why 6 MiB rather than macOS Chrome's and Edge's 5 MiB was not examined; macOS Firefox, blocked after the headers, also stopped at 6 MiB, in its first run and in its quiet re-run ✅[^db-lab] ✅[^db-ff-quiet].
- **Memory** (`usedJSHeapSize` peak): 256.5–257.3 MiB for `arrayBuffer()` and `text()`, 0.6 MiB for `blob()`, 135.4–153.8 MiB for a discarding body reader, as on macOS ✅[^lab-win].
- **Speed:** the loopback page downloads were 3 to 5 times slower than on macOS, and every write of the page server met back-pressure, so the streams spread over about a second. `text()` therefore left a shorter final gap than on macOS (in Firefox only against the loaded first runs: its quiet macOS re-run read 110.9–129.9 ms, against 242.7–258.7 ms here ✅[^db-ff-quiet]), while the 64 MiB `json()` parse took about twice as long, the CPU ratio of the servers ✅[^lab-win]. Whether the macOS server writes met back-pressure was not checked.

**WebKit pages on Windows** (later the same day; measured ✅[^lab-win]):
- **Set-up:** Playwright's WebKit build 2311 (playwright-core 1.61.1 lists it as WebKit 26.5; the Windows files carry no version number), 2026-12-03 18:23–18:47. The main-pass cases ran in a visible window, started like the macOS runner starts it (WebKit's own `Playwright.exe` with a throwaway profile, no Playwright driver); the browser-saved download and HTTPS cases ran headless through Playwright's launcher, as on macOS. 3 runs per case, 75 page runs, all exit 0, each started below 20 % total CPU (5.1–18.1 %). Before and after every visible run the session was unlocked and the display on, and the page was visible and focused (on macOS: visible, not focused); the display ran at 144 Hz.
- **Where the values are:** in the rows and columns marked "Windows" in the tables of this section (calibration, gzip, body methods, the blocked page, browser-saved downloads and HTTPS, workers) and of §5.
- **What held:** the WebKit row of §1. A page blocked for 1000 ms kept receiving its own download, a worker's download waited for the page's main thread, a browser-saved download left the page at its floor and kept flowing during a block, HTTPS added no new stall, and a transferred worker result left the page at its floor (17 ms).
- **The floor:** an idle gap of 15–16 ms against macOS's 8 ms, so every gap reads up to about one 15.6 ms tick long; the run loop's whole-millisecond waits are the likely reason (§3).
- **Chunks:** a discarding body reader got 10–12 chunks of a median 17.8–22.3 MB, 51 to 68 ms of data each at 327–349 MB/s, close to the 50 ms batch timer (§3; our arithmetic). macOS got the body as one chunk; why the two differ was not examined.
- **Not explained** (no profile or trace was taken; the explanations offered are our hypotheses, unchecked):
  - gzip `arrayBuffer()` held the page for 12,975–13,450 ms, although the server had sent its 147 MB by 2,189–2,216 ms (macOS: 128 ms). The lab sends this body as `text/plain`, so WebKit's 50 ms batching, which covers only octet-stream and media bodies (§3), does not apply; perhaps the Windows port's network layer then hands the page many small pieces.
  - `text()` held it for 1,652–2,445 ms, 5.0 times macOS's 413 ms where the CPU ratio is 1.8–2.6; also a `text/plain` body.
  - `blob()` held it for 234–261 ms (macOS 65), and 244–252 ms when called late (macOS 76), although that body is octet-stream and batched.
  - HTTPS reached 92–93 MB/s against 216–309 over HTTP; which side set that pace was not examined.

**Not run on Windows:** in the server runtimes and in Chrome, Edge and Firefox: HTTPS, gzip, the 50 MB/s rate, 1 GiB streaming, `node:http` to a file, hashing per chunk, keep-and-join, XHR, `no-store`, a page blocked right after calling `arrayBuffer()`, worker clone and object-posting cases, browser-saved downloads, traces, and windowed browsers. In WebKit, which ran all its macOS page cases there (above): traces, and an unfocused window ✅[^lab-win].

### Runnable: which thread did the work (servers)

This snippet is Linux only, because it reads `/proc`, and runs unchanged in Node.js, Bun and `deno run -A`. It is trimmed from `client.mjs`, and this form ran once in each runtime on 2026-12-03 (`download-server/snippets/thread-cpu.mjs`):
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
Its first functional run in Bun printed `268435456 { "main JS thread": 10, "HTTP Client": 30 }` (output not stored). A second run, stored in `download-server/snippets/check-snippets.txt` (2026-12-03 11:17, one-minute load 4.3 to 5.5), printed `{ "main JS thread": 10, "HTTP Client": 180 }` in Bun, `{ "main JS thread": 210 }` in Deno and `{ main JS thread: 1150, V8Worker: 410 }` in Node.js. Each is one run that includes the first request's start-up work, so they show which thread worked, not how much; the measured ranges are in the tables above. The resolution is one clock tick (10 ms), so use downloads of 100 MB or more.

### Runnable: the cheap endpoint's latency, from another process (servers)

A timer heartbeat inside the process missed Deno's socket delay (§3); a request from outside does not. Run this in a second process against the app's `/ping` route (`download-server/snippets/ping.mjs`). It ran against a test app that busy-waits 200 ms per second (`download-server/snippets/blocky-app.mjs`) and printed `{ n: 200, p50: 1.1, max: 200.7 }` (output not stored); the stored second run (`check-snippets.txt`) printed `{ n: 195, p50: 1.1, max: 201.9 }`:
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

These are the two steps undici runs after the last byte, without any network (`download-server/snippets/end-copy.mjs`, trimmed from `end-costs.mjs`; it ran once in Node.js 24.22.1):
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

### Runnable: measuring a download in a page

This is an excerpt of the lab's page script (`download-browser/dlb-main.mjs` lines 197–200, 219–220, 224–227, and the variant at 71–75). Comments were added, and the memory and rAF lines were left out. These lines ran in every Phase 2 browser run as part of the page. On their own they need the script's helpers (`now`, `sleep`, `keep`, `url`), so the runnable form is the page itself, started by the commands below:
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
To run one case: each command below ran in the Phase 2 pass through `tools/quiet.sh`. `case.sh` starts headless Chrome on the lab page and lists the variants:
```sh
sh download-browser/case.sh chrome arrayBuffer 256M          # browser, variant, size [rate] [gzip,nostore,rscd]
DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node download-browser/trace-run.mjs --browser=chrome
```

### Runnable: a worker that transfers the bytes back (pages)

This is an excerpt of `download-browser/dlb-worker.mjs` (lines 8–9, 11, 24–25 and 30), showing the path the mode `arrayBuffer-transfer` takes. The heartbeat and the other modes were left out, and a comment was added. The whole file ran as the worker in every Phase 2 browser worker case:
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

### Largest main-thread gap per body reader

Servers, 3 runs each, one-minute load 1.89–3.83 ✅[^ds-lab]; the Windows values are in §4 ("A second machine"). "Stream" means the code handles each chunk and keeps nothing.

| Body reader | Node.js | Bun | Deno | Cause of the gap |
|---|---|---|---|---|
| Stream, 1 GiB (`node:http` / `fetch` reader) | 6.9–13.1 / 15.0–19.6 | 12.0–15.7 / 4.5–4.9 | 5.4–5.8 / 9.3–11.7 | none; slices (Node.js ELU 0.97–0.98) |
| Stream over TLS, 1 GiB (`node:https`) | 13.2–16.1 | 13.0–21.6 | 39.8–44.6 (start only) | TLS on the main thread, except Bun `fetch` |
| `arrayBuffer()`, 256 MiB | 88.1–107.5 | 4.4–4.8 | 8.5–11.6 | Node.js: concat + copy after the last byte |
| `text()`, 100 MB ASCII | 25.8–37.2 | 4.0–4.4 | 12.4–25.5 | decoding |
| `json()`, 100 MB | 407.2–452.3 | 238.7–298.3 | 355.6–385.2 | `JSON.parse` (+ GC inside it) |
| Worker, bytes transferred back | 6.6–13.7 | 4.5–5.2 | 40.7–45.7 (worker start) | none / starting the worker |
| Worker, parsed object posted back | 373.5–419.8 | 180.0–200.3 | 443.9–482.1 | deserializing the clone (kind e) |
| Cheap endpoint during a 1 GiB stream (worst wait) | 4.0–6.6 (`node:http`); 4.1–7.7 (`fetch`) | 4.2–19.0 (`node:http`); 0.8–3.4 (`fetch`) | 39.0–44.0 (`node:http`); 5.2–6.0 (`fetch`) | Deno: Tokio event interval (§3) |

Browsers, runs and load as in §4. Firefox: 29 of its 41 runs missed the load gate (per case in §4) ✅[^db-lab]; its quiet re-run, in the column "Firefox, quiet re-run", reached the 2.0 gate in 41 of 41 ✅[^db-ff-quiet]; the Windows values are in §4 ("A second machine"), apart from WebKit's, which have their own column here (Windows 11 x64, WebKit build 2311, 2026-12-03, 3 runs ✅[^lab-win]):

| Body method | Chrome (3 runs unless 1) | Edge (1) | Firefox | Firefox, quiet re-run | WebKit (1) | WebKit, Windows (3) | Cause |
|---|---|---|---|---|---|---|---|
| `blob()` 256 MiB | 5.4–8.9 | 5.5 | 4.4–5.8 (3) | 4.2 (3) | 65 | 234–261 | Chrome, Edge: none (browser process); WebKit on Windows: not explained |
| body reader 256 MiB | 18.1–31.8 | 68 | 4.5–7.8 (3) | 4.4–4.7 (3) | 78 | 27–43 | slices (Chrome 63–64% busy) |
| `arrayBuffer()` 256 MiB | 101–179.9 | 81.7 | 4.2 in 2 of 3; 77.3 in run 1 | 4.2–4.4 (3) | 59 | 161–169 | Chrome, Edge: reads + final copy on the main thread |
| `text()` 256 MiB | 215.2–269.4 | 205.4 | 572.5–1,385.5 (3) | 110.9–129.9 (3) | 413 | 1,652–2,445 | decoding on the main thread |
| `json()` 64 MiB | 234–250.9 | 238.1 | 233.5–266.6 (3) | 186.3–190.1 (3) | 282 | 556–625 | parse + GC |
| worker, bytes transferred | 5.4–8.3 | 5.4 | 4.4–8 | 4.1–4.3 | 9 | 17 (the heartbeat floor) | none |
| worker, parsed object posted | 244.1–252.7 | 281.2 | 260.8–314.9 | 235.3–240.7 | 228 | 471–483 | deserialization (kind e) |
| page blocked 1000 ms | download stops at 5 MiB | stops at 5 MiB | stops at 5 MiB (body method not started) | stops at 5 or 6 MiB (body method not started) | keeps going | keeps going | who empties the buffers |

### Constants

| Constant | Value | Source |
|---|---|---|
| libuv reads per readable event, buffer size asked | 32, 64 KiB each | ✅[^ds-libuv-stream] |
| Node.js read slab | 64 KiB | ✅[^ds-node-slab] |
| Node.js TLS plaintext read | 16 KiB per `SSL_read` | ✅[^ds-node-tls] |
| Bun receive buffer (uSockets) | 512 KiB | ✅[^ds-bun-recvbuf] |
| Bun `fetch` body high-water mark | 256 KiB | ✅[^ds-bun-signals] |
| Deno body read / reader chunk | 64 KiB, growing for whole-body reads | ✅[^ds-deno-streams] |
| Tokio event interval in Deno | 61 ticks; `DENO_TOKIO_EVENT_INTERVAL` overrides | ✅[^ds-deno-tokio] ✅[^ds-tokio-builder] |
| Chromium body pipe | 2 MiB (512 KiB on ChromeOS and 32-bit) | ✅[^db-chr-loadparams] |
| Chromium network read size | up to 64 KB | ✅[^db-chr-urlreq] |
| Blink eager buffer | starts 50 ms after the headers, up to 55 MiB, skipped for `no-store` | ✅[^db-chr-buffering] ✅[^db-chr-fetchmgr] |
| Chrome blob memory | 2 GB on 64-bit desktop, then disk | ✅[^db-chr-blob] |
| XHR `progress` | about every 50 ms | ✅[^db-xhr-spec] |
| WebKit batching | 50 ms, for fetch/XHR bodies over 1 MB typed audio, video or `application/octet-stream` | ✅[^db-wk-netloader] ✅[^db-wk-loaderstrategy] |

### Invariants

- **Where socket reads run:** in Node.js and Deno on the main thread; only file work, `zlib`, DNS and some crypto go to a pool ✅[^ds-libuv-design] ✅[^ds-node-cli] ✅[^ds-hyperutil].
- **Bun:** `fetch` reads, decrypts, parses and decompresses on its "HTTP Client" thread; Bun's `node:http`/`node:https` do not ✅[^ds-bun-httpthread] ✅[^ds-bun-httpclient].
- **Chrome and Edge:** every chunk of a page's fetch is read on the page's main thread, except a `blob()` body handed over before the eager buffer starts ✅[^db-chr-pipeconsumer] ✅[^db-chr-dataloader] ✅[^db-lab].
- **Firefox:** every body method starts on the page's main thread, also for a worker ✅[^db-ff-bodyconsumer].
- **WebKit:** every fetch, also a worker's, is loaded through the page's main thread ✅[^db-wk-workerloader] ✅[^db-lab]; on Windows a worker's download also waited for the page's main thread ✅[^lab-win].
- **Whole-body conversion:** turning the whole body into one value (`JSON.parse`, text decoding, the final `arrayBuffer()` copies of undici and Chrome, structured-clone deserialization) runs in one piece on the thread that asked ✅[^ds-undici-body] ✅[^db-fetch-spec] ✅[^db-html-messaging].
  - Its cost grows with the body size and does not depend on the link speed (§4, 50 MB/s) ✅[^ds-lab] ✅[^db-lab].
- **Posted values:** a transferred `ArrayBuffer` costs the receiver about 1 ms; a clone costs a copy of the whole value, and a parsed object about one parse ✅[^ds-lab] ✅[^db-lab].
- **Chunk sizes seen by JavaScript:**
  - Node.js: 64 KiB (`node:http`), 16 KiB over TLS, 15.5 KiB after gzip;
  - Bun: 64 KiB with `fetch`, 510 KiB with `node:http`;
  - Deno: 58–64 KiB, 4 KiB after gzip;
  - WebKit: one 256 MiB chunk for a batched binary body ✅[^ds-lab] ✅[^db-lab]; on Windows (WebKit build 2311) 10–12 chunks of a median 17.8–22.3 MB ✅[^lab-win].

## 6. Trade-offs, pitfalls & misconceptions

### "Async" or "native code" means it runs off the main thread

Only for some work.
- **Node.js and Deno:** an asynchronous socket read is non-blocking, not off-thread. The read itself, TLS and parsing run on the main thread between your callbacks ✅[^ds-libuv-design] ✅[^ds-deno-tokio].
- **Chrome and Edge:** the per-chunk work is C++, and it runs on `CrRendererMain`, 96% busy during a 256 MiB `arrayBuffer()` ✅[^db-chr-pipeconsumer] ✅[^db-lab]. "Done by the runtime" says which language does the work, not which thread.
- **What really runs elsewhere:** file writes, `zlib`, Bun's `fetch`, the browsers' network processes, Firefox's chunk reading and Chrome's `blob()` ✅[^ds-node-cli] ✅[^ds-bun-httpthread] ✅[^db-ff-fetchdriver].

### On native Windows, Node.js streams in turns of about 25 ms

"Busy but never blocked for long" was measured in Linux containers. Natively on Windows, libuv's loop processes up to 8 or 9 rounds of finished reads before it runs timers once (§3) ✅[^ds-libuv-wincore], and during a 256 MiB loopback download the heartbeat's median gap was 23–32 ms, a cheap request waited 25–34 ms at the median and up to 54 ms ✅[^lab-win]. A Node.js service on Windows that downloads at full speed answers other requests only every few tens of milliseconds; measure it from another process, and do not carry the containers' millisecond figures over.

### ELU near 1 is not a block

Node.js streaming 1 GiB reached an ELU of 0.967–0.983. The largest gap was 6.9–13.1 ms, and the cheap endpoint never waited more than 6.6 ms ✅[^ds-lab]. ELU says how busy the loop is, not how long anything waited. Report both, and add a latency taken from outside the process.

### A timer heartbeat can miss socket delays

In Deno, the heartbeat showed 5.4–5.8 ms while a cheap HTTP request to the same process waited 39–44 ms ✅[^ds-lab]. Natively on Windows the gap widened: 14.3–15.5 ms on the heartbeat against waits of up to 164–174.5 ms ✅[^lab-win]. Measure the latency of a real request too (§4, `ping.mjs`).

### A heartbeat gap is not one task

In a Chrome body-reader trace the longest task was 4.7 ms, but the heartbeat saw gaps of 16.1 ms: networking tasks ran back to back before the timer task ✅[^db-lab]. Read a gap as "how long a timer waited", and use a trace to find the tasks.

### Read a probe only after one more timer turn

A heartbeat records a gap only when its next tick runs. A block that ends right before the code reads the probe, in the same task, is lost. Preliminary (Phase 1, one run, one-minute load 4.62): Node.js `fetch` + `json()` showed a largest gap of 16.15 ms while the pinger waited 631.2 ms ✅[^ds-prelim]. Wait one timer turn (`await new Promise((r) => setTimeout(r, 2))`) or count the open gap at stop. The shared probe of the lab now does the second (`openGapMs`) ✅[^ds-lab].

### Moving `json()` to a worker and posting the object back

It moves the parse but brings back a deserialization of similar cost (kind e):
- servers: 373.5–419.8 ms (Node.js), 180.0–200.3 ms (Bun), 443.9–482.1 ms (Deno) ✅[^ds-lab];
- Chrome: 207–218 ms of delivery against 234–251 ms for parsing on the page; in WebKit the delivery took 864 ms ✅[^db-lab] ✅[^db-html-messaging], and 1,602–1,795 ms on Windows 11 x64 (WebKit build 2311, 3 runs) ✅[^lab-win].

Post a summary or only the fields the page needs, transfer the raw bytes, or keep the object in the worker. Posting a summary cost Node.js's main thread 5.4–7.0 ms ✅[^ds-lab].

### `text()` on binary data

Every invalid UTF-8 byte becomes a replacement character, and decoding is 20 to 90 times slower per byte: 64 MiB of random bytes took 574–739 ms, against 12–43 ms for 100 MB of ASCII (§4) ✅[^ds-lab]. Use `arrayBuffer()` or a reader for binary data.

### Node.js `fetch().arrayBuffer()` holds about three times the body

For 256 MiB, peak RSS was 870–883 MB in Node.js, against 308 MB in Bun and 334 MB in Deno ✅[^ds-lab]. The chunks, the joined `Buffer` and the final copy live at the same time (§3). For large bodies, stream to a file or a reader. Joining once is covered in [nodejs-streams-buffers-and-io.md](../../javascript/best-practices/nodejs-streams-buffers-and-io.md) (`JN-S3`).

### A body reader that keeps nothing still fills a page's heap

Each chunk is a new `Uint8Array` ✅[^db-chr-streambuf]. `usedJSHeapSize` peaked at 165.9–169.6 MiB for 256 MiB, and at 778.8 MiB for 1 GiB ✅[^db-lab]. The garbage is collected later, in pauses of the page.

### One-off costs at the start in Deno

The first HTTPS request blocked the main thread for 39.8–44.6 ms (`node:https`) and 40.9–44.0 ms (`fetch`) at the start of the download, in every run. Starting a worker blocked it for 37.8–45.7 ms ✅[^ds-lab]. One question stays open (not checked): the cause of the HTTPS one, either the handshake or loading certificates. No profile was taken.

### A slow link does not remove the end-of-body costs

At 50 MB/s the per-chunk slices nearly vanish (Node.js ELU 0.17). The end work stays:
- Node.js `json()` still blocked for 422.3–473.3 ms, and `arrayBuffer()` for 111.2–127.3 ms at the end ✅[^ds-lab];
- Chrome's `arrayBuffer()` showed no gap until the end, then 254.4 ms (1 run) ✅[^db-lab];
- over an emulated link with an RTT of 20 ms, or 50 ms with 1% loss, Node.js `arrayBuffer()` still ended with 266–368 ms (225–335 ms on the same runner's plain loopback). Meanwhile the p99 gap of every case was 5.5–15.5 ms (RTT 20 ms) and 5–10 ms (RTT 50 ms with loss) (§4) ✅[^ds-lab];
- on the shaped WSL2 loopback of the Windows lab (25 ms per packet, 1% loss), Node.js ELU fell to 0.04–0.06, yet `arrayBuffer()` still ended with 429.6–450 ms and `json()` blocked 595.9–959.6 ms across the three runtimes (§4) ✅[^lab-win];
- in a Chrome page behind a delay proxy (RTT about 50 ms, 25 MB/s), the p99 gap fell to 5.3–5.4 ms, yet `arrayBuffer()` still ended with one 200.8–216.6 ms gap, 3 runs (§4) ✅[^db-lab].

### `Cache-Control` changes how Chrome slices the work

With `no-cache`, or with no header, Chrome's eager buffer reads in bursts: the body reader's largest gap was 18.1–31.8 ms, against 7.7 ms with `no-store` ✅[^db-chr-fetchmgr] ✅[^db-lab]. The header also decides whether a late `blob()` stays off the main thread (21% busy against 3%) ✅[^db-lab].

### `blob()`: cheap in Chrome and Edge (when called early) and in Firefox, not in WebKit

- **Chrome and Edge:** 2% busy and no gap over 9 ms for 256 MiB, when `blob()` runs within 50 ms of the headers ✅[^db-chr-buffering] ✅[^db-lab].
- **WebKit:** a 65 ms gap for the same call ✅[^db-lab]; on Windows 11 x64 (WebKit build 2311, 3 runs) 234–261 ms, and why was not examined ✅[^lab-win].
- **Firefox:** 4.4–5.8 ms (3 runs, none reaching the load gate) ✅[^db-lab]; 4.2 ms in the quiet re-run (3 runs, all reaching the load gate 2.0) ✅[^db-ff-quiet].

### A blocked page stops its own download in Chrome and Edge

The pipe holds 2 MiB. After 4 to 5 MiB the server could not send more until a 1000 ms block ended, in all 6 Chromium runs (5 MiB in the five headless runs, 4 MiB in the focused Chrome window) ✅[^db-lab]. WebKit kept receiving during the block ✅[^db-lab], on Windows too (WebKit build 2311, 3 of 3 runs) ✅[^lab-win]. Firefox stopped too when the page blocked right after calling `arrayBuffer()` (3 of 3 runs, at 5 MiB; in the quiet re-run 3 of 3, at 5 MiB once and 6 MiB twice ✅[^db-ff-quiet]), because that call starts on the main thread ✅[^db-ff-bodyconsumer] ✅[^db-lab]. On Windows a page blocked for 1000 ms right after the headers stopped its download at 6 MiB in Chrome, Edge and Firefox alike (3 of 3 runs each) ✅[^lab-win].

### In WebKit a worker does not isolate a download from the page

A worker's download received nothing until the page's 1000 ms block ended. When the page blocked right after asking, its headers arrived only after the block ✅[^db-wk-workerloader] ✅[^db-lab]. The same held on Windows 11 x64 (WebKit build 2311, 3 runs each): the reading worker's first bytes came at 1,022–1,194 ms, the asking worker's headers at 1,002–1,003 ms ✅[^lab-win]. Keep the page's main thread free even when the download runs in a worker.

### In Firefox a worker's `arrayBuffer()` needs the page's main thread to start

The start of every body method is dispatched to the page's main thread ✅[^db-ff-bodyconsumer]. With the page blocked for 1000 ms right after asking, the worker got its headers in 20.3 ms, but its `arrayBuffer()` took 1,188 ms. The server had sent everything by 98 ms ✅[^db-lab]. The quiet re-run gave the same picture: headers in 2.6 ms, `arrayBuffer()` 1,152.3 ms, the server done by 54 ms ✅[^db-ff-quiet]. A worker that reads `response.body` with a reader kept going: it had all its bytes by 266 ms, during the block ✅[^db-lab] (quiet re-run: 211 ms ✅[^db-ff-quiet]).

### gzip: tiny chunks in Chrome and in Deno

- **Chrome:** by default a 256 MiB gzip body reached the page as 97,253 pipe reads (37% busy), at only 149 MB/s ✅[^db-lab]. With the `RendererSideContentDecoding` field trial, decoding moved to a renderer pool thread and the page reached 273 MB/s ✅[^db-chr-features] ✅[^db-lab]. A user's Chrome may be in either group.
- **Deno:** 100 MB of decoded JSON reached a body reader as about 24,500 reads of 4 KiB, all decoded on the main thread (260–270 ms of CPU). Bun delivered 64.1 KiB chunks with 20 ms on the main thread ✅[^ds-lab].

### A browser-handled download runs no page code per chunk

When the browser itself saves the file (`<a download>`, or a response with `Content-Disposition: attachment`), the HTML Standard says the user agent should "Run implementation-defined steps to save response for later use.", in steps that run in parallel with the page ✅[^db-html-download]. No body method and no per-chunk event reaches the page. Measured in headless Chrome and Edge with a download folder set over the DevTools protocol (§4): the page's main thread stayed as idle as an empty page, and the download kept flowing while the page was blocked for 1000 ms ✅[^db-lab]. Firefox (profile download prefs) and WebKit (headless, through an installed Playwright package) gave the same picture: no gap above 44.4 ms over 256 MiB and 1 GiB, and completion during a 1000 ms page block (§4) ✅[^db-lab].

### Headless and windowed Chrome agree on the shape

The focused window gave the same pattern as headless, 1 run each ✅[^db-lab]:
- `blob()` 5.3 ms,
- `arrayBuffer()` 136.5 ms,
- `json()` 242.3 ms,
- worker transfer 5.5 ms.

In the main pass WebKit ran only windowed, and Firefox only headless; the WebKit browser-saved download and HTTPS cases ran headless (§4).

## Verification status
- Verified: 471 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03
- **Measured, servers:**
  - Phase 2 pass of 2026-12-03 01:10–01:29 (`research/javascript/event-loop-blocking/download-server/out/`).
  - Builds: Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8, in linux arm64 containers (OrbStack virtual machine, 8 CPUs) on an Apple M2 laptop with macOS 26.1.
  - One run at a time, 3 runs per case (1 for the GC-log cases): 165 runs, all exit 0.
  - The load gate (one-minute load below 3.0) was reached in 162; in `bun-fetch-json-2`, `bun-fetch-text-2` and `deno-https-http-discard-1g-2` it was not reached after a 50 s wait. One-minute load 1.89–3.83.
  - Emulated link (§4): netem pass of 2026-12-03 13:39–14:31 (`out/net-*`, scripts `netem-case.sh` and `netem-pass.sh`). Same builds, 81 runs, all exit 0. Load gate reached in 43; one-minute load 2.0–8.2.
- **Measured, browsers:** Phase 2 pass of 2026-12-03 (`research/javascript/event-loop-blocking/download-browser/out/`), one run at a time.
  - Chrome 158.0.8127.108 and Edge 158.0.4370.45 headless: 08:07–08:19 and 09:51–09:59.
  - Chrome in a focused window and WebKit (Playwright build 2311) in a visible window: 09:47–09:51.
  - Chromium and WebKit: 111 headless and 28 windowed runs, all exit 0, one-minute load 1.93–6.91.
  - Firefox 161.0.1 headless: 10:03–10:34, 41 runs, all exit 0. The first attempt failed in every run (a staged update hung at each start) and was re-run.
  - Added after Phase 2 for two cases that were open: HTTPS in Chrome and Edge, and browser-saved downloads (`<a download>`) in Chrome and Edge, 2026-12-03 11:23–11:38 (`download-browser/pass-extra.sh`), 51 runs, all exit 0, one-minute load 2.37–5.41, load gate not reached in 6.
  - Added the same way for Firefox 161.0.1 (HTTPS and browser-saved downloads, `download-browser/pass-extra-firefox.sh`, 21 runs) and WebKit (browser-saved downloads, `download-browser/pass-extra-webkit.sh`, 6 runs), 11:44–11:56, all exit 0, one-minute load 2.44–6.74, load gate not reached in 7.
  - WebKit over HTTPS and the 1 GiB WebKit download (tracker T-171, approved by the owner; `download-browser/pass-extra-webkit2.sh`), 13:31–14:06, 19 runs, all exit 0 (one page error, not counted), one-minute load 2.38–5.96, load gate not reached in 7. Certificate errors were ignored for WebKit (`ignoreHTTPSErrors` on a loopback-only context); no keychain or trust setting was touched.
  - Chrome headless behind a user-level delay proxy (tracker T-169, `download-browser/dly-pass.sh`, `tools/delay-proxy.mjs`), 16:39–16:49: proxy alone, RTT about 20 ms at 140 MB/s, RTT about 50 ms at 25 MB/s; 27 runs, all exit 0, load gate reached in 22, one-minute load 2.22–5.32. The round trip measured through the proxy before each condition: 0.6 ms, 21.9–25.8 ms and 51.8–54.1 ms. An earlier attempt with macOS dummynet delayed nothing and is not used.
  - Firefox load: the load gate was not reached in 29 of the 41 runs. The one-minute load was up to 15.3 at the start of a run (17.04 at most, median 4.0) while the owner used the machine. A re-run on a quiet machine followed (next bullet).
  - Firefox 161.0.1 headless, quiet re-run (tracker T-167, `download-browser/t167-pass.sh`; outputs in `download-browser/out-t167.tar.gz`, table in `out-t167-summary.txt`): 2026-12-03 22:41–22:52, the same 41 command lines, one run at a time, screen unlocked (`NEEDS_SCREEN=1`), load gate one-minute load below 2.0, waited for up to 600 s (`LOAD_LIMIT=2.0`, `LOAD_WAIT=600`). 41 runs, all exit 0; the gate was reached in all 41, 35 without waiting, the longest wait 210 s; one-minute load 1.53–1.98 at the start of a run (median 1.77), 1.53–2.48 with the readings after each run. Its values stand beside the first ones, labelled "quiet re-run".
- **Measured, Windows x64** (second lab, tracker T-168; `research/javascript/event-loop-blocking/windows/RESULTS.md` and its raw outputs):
  - 2026-12-03, download parts 14:44–15:25, on Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 logical CPUs), 31.8 GB, mains power.
  - Builds: Node.js 24.22.1, Bun 1.4.5+a7733435c and Deno 2.9.8 natively; the same three in Docker Desktop 4.96.3's WSL2 VM (kernel 6.18.58.1-microsoft-standard-WSL2, 12 vCPUs, linux amd64 images pinned by digest); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless.
  - CPU gate instead of the load gate: a run started only when total CPU use over 2 s was below 20 %. 162 server runs (native, WSL2, shaped WSL2 loopback, end costs) and 72 page runs, 3 per case, all exit 0, every gate reached on the first try.
  - Six end-cost runs first logged as exit 0 had not started (a script error); they were repeated, and only the repeats are quoted.
  - WebKit part (tracker T-168, approved by the owner), 2026-12-03 18:23–18:47, on the same laptop: Playwright's WebKit build 2311 (playwright-core 1.61.1) in a visible, focused window for the main-pass cases (51 page runs) and headless through Playwright for the browser-saved download and HTTPS cases (24 runs), 3 per case, all exit 0, each started below 20 % total CPU, the screen unlocked and the display on before and after each visible run; HTTPS with the lab's throwaway loopback certificate, errors ignored only in a throwaway Playwright context; no profiles or traces.
  - Not measured there: HTTPS, gzip, the 50 MB/s rate, 1 GiB streaming, file writes, hashing, keep-and-join, XHR, `no-store`, worker clone and object-posting cases, browser-saved downloads, traces, WebKit, windowed browsers, thread names outside the containers (WebKit, and in WebKit HTTPS, gzip, keep-and-join, XHR, the worker clone and object-posting cases and browser-saved downloads, were measured in the WebKit part above); not examined: the WSL2 Node.js `arrayBuffer()` end gap of 424.5–488.5 ms, the slower loopback throughput, and where Deno's native 58–63 ms end gap is spent.
- **Read:**
  - source at the tags of the measured builds: libuv v1.52.1 (its Windows `src/win/core.c` and `src/win/tcp.c` on 2026-12-03), Node.js v24.22.1 (with undici 7.30.1), bun-v1.4.5, Deno v2.9.8, hyper-util v0.1.21, tokio-1.47.1, Chromium 158.0.8127.108, WebKit-7625.1.29 (its Windows `Source/WTF/wtf/win/RunLoopWin.cpp` on 2026-12-03; Playwright's patches for build 2311 were not read);
  - Microsoft's `timeBeginPeriod` reference, read 2026-12-03;
  - Firefox at `FIREFOX_161_0_RELEASE`, while the runs used 161.0.1;
  - the WHATWG Fetch, Streams, XMLHttpRequest and HTML standards, read 2026-12-03.
- **Open (not checked), stated without a claim in the text above:**
  - why Deno's timers keep firing while socket events wait (§3);
  - the cause of Deno's 40–45 ms block at the first HTTPS request (§6);
  - where WebKit decodes gzip, where it starts a body method, and where Firefox and WebKit keep a `Blob` (§2);
  - why WebKit on Windows held the page so long for gzip, `text()` and `blob()`, and why its HTTPS was slow (§4, "A second machine");
  - why Chrome's default gzip path delivers tiny pieces (§4);
  - the cause of the first Firefox `arrayBuffer()` run's 69–77 ms gaps, which did not recur in the 3 runs of the quiet re-run (§4);
  - what slowed the first Firefox runs against the quiet re-run, also in cases that had reached the 3.0 gate, and why `text()` changed by the most milliseconds (§1, §4);
  - how the kernel fills the receive buffer, which was not traced (§1).
- **Not run:**
  - macOS kqueue builds of the server runtimes, bare-metal Linux, Android (Windows x64 was measured natively and in WSL2, see above);
  - a real network with latency or loss (for the servers, netem on loopback emulated one, in OrbStack and in WSL2, §4; for Chrome pages, a user-level proxy added delay only: no loss, no delayed handshake, §4);
  - pages over a delayed link in Edge, Firefox and WebKit, and the other body methods over it;
  - a 1 GiB `arrayBuffer()` in the server runtimes (memory cap);
  - Bun's HTTP/2 and HTTP/3 `fetch` paths;
  - the worker-summary case in Bun and Deno;
  - Firefox windowed, and WebKit headless for the main-pass cases (only the browser-saved download and HTTPS cases ran headless);
  - 3 runs of WebKit and Edge for the main-pass cases on macOS (Windows ran WebKit 3 times per case).
- **Preliminary runs:** the Phase 1 runs (single runs on a loaded machine) stay on record in `research/javascript/event-loop-blocking/download-server/findings.md` and `research/javascript/event-loop-blocking/download-browser/findings.md`. Where they differ notably from Phase 2, Phase 2 governs this doc:
  - Node.js `arrayBuffer()` of 256 MiB: end gap 246.6 ms in Phase 1, 88–108 ms in Phase 2. The cause held: concat plus copy timed alone gave 102–113 ms in Phase 2.
  - Node.js `json()` of 100 MB: 583 ms against 407–452 ms.
  - Single gaps seen in Phase 1 did not come back:
    - Node.js file write: 29.3 ms, now 5.2–6.1 ms;
    - SHA-256 per chunk: 36.7 ms, now 4.6–8.3 ms;
    - a 62.9 ms span at the start of `text()`: now absent;
    - Bun worker: 22.1 ms, now 4.5–5.2 ms.
  - Deno gzip: the cheap endpoint waited 89 ms in Phase 1, and 9.7–17.6 ms in Phase 2.
  - Node.js worker throughput: faster than the main thread in Phase 1 (775 against 504 MB/s), not faster in Phase 2 (766–919 against 842–954 MB/s).
  - Chrome `arrayBuffer()` of 256 MiB: about 75 ms in Phase 1, called "one stall at the end"; 101–180 ms in Phase 2, starting during the transfer.
  - Chrome `text()` of 256 MiB: 165 ms against 215–269 ms.
  - Chrome body reader of 1 GiB: 70 ms against 131.5 ms.
  - Chrome at 50 MB/s: final gap 116.5 ms against 254.4 ms.
  - Firefox `text()` of 256 MiB: 536–576 ms (Firefox 161.0) against 572.5–1,385.5 ms (161.0.1, loaded machine), and 110.9–129.9 ms in the quiet re-run (161.0.1, one-minute load below 2.0 at each start).

## References
- [libuv design overview (v1.52.1)](https://github.com/libuv/libuv/blob/v1.52.1/docs/src/design.rst) — libuv project, 2026. Rank 1. Backs: §1, §2, §3, §5, §6: sockets polled with epoll/kqueue, IOCP on Windows (L73–76); network I/O on each loop's thread (L140–141); file I/O on the pool (L151–152). [^ds-libuv-design]
- [libuv `src/unix/stream.c` (v1.52.1), `uv__read`](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/stream.c#L1024-L1049) — libuv project, 2026. Rank 1. Backs: §2, §3, §5: `count = 32;`, 64 KiB suggested read size. [^ds-libuv-stream]
- [libuv `src/win/core.c` (v1.52.1), `uv_run` and `uv__poll`](https://github.com/libuv/libuv/blob/v1.52.1/src/win/core.c#L705-L755) — libuv project, 2026. Rank 1. Backs: §1, §3, §4, §6: up to 128 completions per wait (L430, L466), up to 8 rounds of queued requests after each poll (L733–737) and one round before the poll, so 8 or 9 between two timer runs, timers once at the end of the turn (L749–750). [^ds-libuv-wincore]
- [libuv `src/win/tcp.c` (v1.52.1), TCP read completion](https://github.com/libuv/libuv/blob/v1.52.1/src/win/tcp.c#L1096-L1100) — libuv project, 2026. Rank 1. Backs: §3: a zero-byte read kept posted on each socket (`uv__tcp_queue_read`, L559–561); up to 32 non-blocking reads of 64 KiB after each finished read (L1096–1100). [^ds-libuv-wintcp]
- [Node.js `src/env.cc` and `src/env.h` (v24.22.1), `StreamReadSlab`](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc#L804-L872) — Node.js project, 2026. Rank 1. Backs: §3, §5: 64 KiB read slab (`env.h` L296). [^ds-node-slab]
- [Node.js `src/stream_base.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/stream_base.cc#L720-L760) — Node.js project, 2026. Rank 1. Backs: §3: one JavaScript call per read. [^ds-node-streambase]
- [Node.js `lib/_http_client.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/_http_client.js#L807-L814) — Node.js project, 2026. Rank 1. Backs: §2, §3: `parser.execute(d)` per socket chunk. [^ds-node-httpclient]
- [Node.js `src/node_http_parser.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_http_parser.cc#L517-L531) — Node.js project, 2026. Rank 1. Backs: §3: `Buffer::Copy` per body piece. [^ds-node-httpparser]
- [Node.js `src/crypto/crypto_tls.cc` (v24.22.1), `TLSWrap::ClearOut`](https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_tls.cc#L857-L878) — Node.js project, 2026. Rank 1. Backs: §1, §2, §3, §5: `SSL_read` in the read path, 16 KiB pieces (`crypto_tls.h` L165). [^ds-node-tls]
- [Node.js `src/node_zlib.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_zlib.cc#L554-L594) — Node.js project, 2026. Rank 1. Backs: §2, §3: asynchronous `zlib` writes scheduled on the pool (`threadpoolwork-inl.h` L37 `uv_queue_work`). [^ds-node-zlib]
- [Node.js command-line API, `UV_THREADPOOL_SIZE` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md#L4138-L4151) — Node.js project, 2026. Rank 1. Backs: §2, §3, §5, §6: the APIs that use the pool. [^ds-node-cli]
- [Node.js worker threads (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/worker_threads.md#L31-L33) — Node.js project, 2026. Rank 1. Backs: §4: workers "do not help much with I/O-intensive work". [^ds-node-workers]
- [undici `lib/dispatcher/client-h1.js` (bundled in Node.js v24.22.1, undici 7.30.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/dispatcher/client-h1.js#L67-L336) — Node.js project, 2026. Rank 1. Backs: §2, §3: llhttp in WebAssembly; copy into WebAssembly memory. [^ds-undici-h1]
- [undici `lib/web/fetch/index.js` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/index.js#L2094) — Node.js project, 2026. Rank 1. Backs: §3: per-chunk `new Uint8Array(bytes)`; gzip through `zlib.createGunzip` (L2243–2282). [^ds-undici-fetch]
- [undici `lib/web/fetch/util.js` and `body.js` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/util.js#L988-L998) — Node.js project, 2026. Rank 1. Backs: §2, §3, §5: `Buffer.concat`, then `new Uint8Array(bytes).buffer` (`body.js` L329–331). [^ds-undici-body]
- [Bun `src/http/HTTPThread.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPThread.rs#L1240-L1270) — Oven, 2026. Rank 1. Backs: §1, §3, §5, §6: the "HTTP Client" thread. [^ds-bun-httpthread]
- [Bun `src/http/HTTPContext.rs` and `src/http/lib.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPContext.rs#L597) — Oven, 2026. Rank 1. Backs: §2, §3: `fetch` sockets on the HTTP thread's loop; decompression there (`lib.rs` L4757). [^ds-bun-httpctx]
- [Bun `packages/bun-usockets/src/libusockets.h` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/packages/bun-usockets/src/libusockets.h#L95) — Oven, 2026. Rank 1. Backs: §2, §3, §5: 512 KiB receive buffer. [^ds-bun-recvbuf]
- [Bun `packages/bun-usockets/src/crypto/openssl.c` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/packages/bun-usockets/src/crypto/openssl.c#L54-L57) — Oven, 2026. Rank 1. Backs: §2, §3: TLS decrypted on the loop that owns the socket. [^ds-bun-usockets]
- [Bun `src/http/lib.rs` (bun-v1.4.5), response parsing](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/lib.rs#L3826) — Oven, 2026. Rank 1. Backs: §2, §3: picohttp. [^ds-bun-picohttp]
- [Bun `src/runtime/webcore/fetch/FetchTasklet.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/fetch/FetchTasklet.rs#L2552-L2700) — Oven, 2026. Rank 1. Backs: §3: the HTTP thread buffers the body and posts a task. [^ds-bun-tasklet]
- [Bun `src/runtime/webcore/Blob.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/Blob.rs#L6287-L6289) — Oven, 2026. Rank 1. Backs: §2, §3: `arrayBuffer()` adopts the buffer (`FetchTasklet.rs` L885). [^ds-bun-blob]
- [Bun `src/http/Signals.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/Signals.rs#L17) — Oven, 2026. Rank 1. Backs: §3, §5: 256 KiB high-water mark. [^ds-bun-signals]
- [Bun `src/jsc/bindings/bindings.cpp` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/bindings.cpp#L2750) — Oven, 2026. Rank 1. Backs: §2, §3: `json()` parses on the JavaScript thread. [^ds-bun-json]
- [Bun `src/js/node/_http_client.ts` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/_http_client.ts#L2-L3) — Oven, 2026. Rank 1. Backs: §1, §2, §3, §5: `node:http` on `node:net`/`node:tls`. [^ds-bun-httpclient]
- [Deno `runtime/tokio_util.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs#L11-L42) — Deno authors, 2026. Rank 1. Backs: §1, §2, §3, §5, §6: current-thread runtime; event interval 61 and `DENO_TOKIO_EVENT_INTERVAL`. [^ds-deno-tokio]
- [Deno `ext/fetch/lib.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/lib.rs#L625) — Deno authors, 2026. Rank 1. Backs: §2, §3: `op_fetch_send`; hyper client (L1095); gzip decoder (L1367). [^ds-deno-fetch]
- [hyper-util `src/rt/tokio.rs` and `src/client/legacy/connect/dns.rs` (v0.1.21)](https://github.com/hyperium/hyper-util/blob/v0.1.21/src/rt/tokio.rs#L127) — hyper project, 2025. Rank 1. Tier B: the project's own repository. Backs: §2, §3, §5: connection task on the same runtime; `getaddrinfo` via `spawn_blocking` (`dns.rs` L118). [^ds-hyperutil]
- [Deno `ext/fetch/proxy.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/proxy.rs#L28-L38) — Deno authors, 2026. Rank 1. Backs: §2, §3: rustls. [^ds-deno-proxy]
- [Deno `ext/web/06_streams.js` and `libs/core/io/buffer_strategy.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/web/06_streams.js#L1380-L1383) — Deno authors, 2026. Rank 1. Backs: §2, §3, §5: whole body in one op; 64 KiB buffers and reads (L1159; `buffer_strategy.rs` L4). [^ds-deno-streams]
- [Deno `ext/fetch/22_body.js` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/22_body.js#L442-L475) — Deno authors, 2026. Rank 1. Backs: §2, §3: `JSONParse` on the JavaScript thread. [^ds-deno-body]
- [Deno `ext/node/polyfills/_http_client.js` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/node/polyfills/_http_client.js#L870) — Deno authors, 2026. Rank 1. Backs: §2, §3: `node:http` on `node:net` and an llhttp op (L1221). [^ds-deno-nodehttp]
- [Tokio `runtime/builder.rs` (tokio-1.47.1), `event_interval`](https://github.com/tokio-rs/tokio/blob/tokio-1.47.1/tokio/src/runtime/builder.rs#L1005-L1032) — Tokio project, 2025. Rank 1. Tier B: the project's own repository. Backs: §3, §5: "the scheduler will poll for external events (timers, I/O, and so on)" every 61 ticks by default. [^ds-tokio-builder]
- [Network Service README (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/README.md) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3: out-of-process network service on the IO thread (L44, L51). [^db-chr-netsvc]
- [Life of a URLRequest (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/net/docs/life-of-a-url-request.md) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3, §5: data pipe, 64 KB reads, backpressure (L301–308); filters in the network service (L427–428); the network service wraps //net (L67) and TLS sockets proceed "just as with HTTP" (L512–515). [^db-chr-urlreq]
- [`services/network/public/cpp/features.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/public/cpp/features.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3, §6: `kRendererSideContentDecoding` disabled by default (L308–310). [^db-chr-features]
- [`services/network/public/cpp/loading_params.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/public/cpp/loading_params.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3, §5: 2 MiB pipe, 512 KiB on ChromeOS and 32-bit (L16–45). [^db-chr-loadparams]
- [`services/network/url_loader.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/url_loader.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §3: the body pipe asks for the larger size (L1241–1242). [^db-chr-urlloader]
- [`data_pipe_bytes_consumer.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/loader/fetch/data_pipe_bytes_consumer.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3, §5, §6: pipe read by a `SimpleWatcher` on the given task runner (L43–47). [^db-chr-pipeconsumer]
- [`fetch_manager.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/fetch_manager.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3, §5, §6: eager buffer unless `no-store` (L814, L842–858), networking task runner (L854). [^db-chr-fetchmgr]
- [`buffering_bytes_consumer.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/loader/fetch/buffering_bytes_consumer.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §3, §5, §6: 50 ms delay (L16), copy per chunk (L236), no pipe once buffering (L163–165); 55 MiB cap in `buffering_bytes_consumer.h` (L37); feature status in `runtime_enabled_features.json5` (L1027–1028). [^db-chr-buffering]
- [`fetch_data_loader.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/fetch_data_loader.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3, §5: `arrayBuffer()` append and final copy (L224, L240), `blob()` drain and `RegisterFromStream` (L54, L92), per-chunk text decoding (L501). [^db-chr-dataloader]
- [`body.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/body.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3: `json()` parses in one call (L197). [^db-chr-body]
- [`body_stream_buffer.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/body_stream_buffer.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §3, §6: one `Uint8Array` per chunk (L599). [^db-chr-streambuf]
- [Blob storage README (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/storage/browser/blob/README.md) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3, §5: blob data lives in the browser process (L23–24); 2 GB in memory on 64-bit desktop (L84). [^db-chr-blob]
- [Necko Lingo (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/netwerk/docs/necko_lingo.md) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3: socket thread of the main (parent) process (L198). [^db-ff-lingo]
- [`dom/fetch/FetchDriver.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/fetch/FetchDriver.cpp#L1419-L1423) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3, §6: body delivery retargeted off the main thread (L1419–1423, L1492). [^db-ff-fetchdriver]
- [`dom/base/BodyConsumer.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyConsumer.cpp#L317-L318) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3, §5, §6: start dispatched to the main thread (L317–318), off-main reading (L543–549), completion reported on the main thread and passed to a worker (L206–227), text and JSON on the asking thread (L711, L716). [^db-ff-bodyconsumer]
- [`security/manager/ssl/nsCertOverrideService.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/security/manager/ssl/nsCertOverrideService.cpp#L251-L255) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: §4: the line format of a profile's `cert_override.txt` (L251–255). [^db-ff-certoverride]
- [`dom/base/BodyUtil.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyUtil.cpp#L364) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3: `arrayBuffer()` adopts the buffer (L364). [^db-ff-bodyutil]
- [`netwerk/protocol/http/HttpChannelChild.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/netwerk/protocol/http/HttpChannelChild.cpp#L632) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3: decompression in the content process (L632); progress on the main thread (L721–722). [^db-ff-channelchild]
- [`NetworkResourceLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/NetworkProcess/NetworkResourceLoader.cpp#L962-L978) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3, §5: batching rule for fetch/XHR media and octet-stream bodies over 1 MB (L962–978), buffer and timer (L1183–1185, L1682–1697), one message per chunk otherwise (L1710). [^db-wk-netloader]
- [`WebLoaderStrategy.h` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/WebProcess/Network/WebLoaderStrategy.h#L104) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3, §5: `mediaMaximumBufferingTime { 50_ms }` (L104). [^db-wk-loaderstrategy]
- [`WebResourceLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/WebProcess/Network/WebResourceLoader.cpp#L265) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3: chunk receipt in the page's process (L265), main-run-loop assertions (L97). [^db-wk-resloader]
- [`WorkerThreadableLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/loader/WorkerThreadableLoader.cpp#L183-L190) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: §1, §2, §3, §5, §6: a worker's fetch loaded on the main thread (L183–188), chunks forwarded (L265–267). [^db-wk-workerloader]
- [`FetchBodyConsumer.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/Modules/fetch/FetchBodyConsumer.cpp#L430-L455) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: §2, §3: append, `ArrayBuffer` at the end (L436, L454). [^db-wk-bodyconsumer]
- [`RunLoopWin.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WTF/wtf/win/RunLoopWin.cpp#L76-L105) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: §3: the Windows run loop waits with `MsgWaitForMultipleObjectsEx` (L89) for a timeout in whole milliseconds (L93–105); the file has no `timeBeginPeriod` or `SetTimer` call. [^db-wk-runloopwin]
- [timeBeginPeriod function (timeapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/timeapi/nf-timeapi-timebeginperiod) — Microsoft, living. Rank 1. Backs: §3: a process that has not called it gets no guarantee of more than the default system resolution (Remarks). [^db-ms-timebeginperiod]
- [Fetch Standard, "fully read" and "consume body"](https://fetch.spec.whatwg.org/#body-fully-read) — WHATWG, living standard (read 2026-12-03). Rank 1. Backs: §3, §5: the conversion runs in a fetch task on the page's event loop. [^db-fetch-spec]
- [Streams Standard, `ReadableStreamDefaultReader.read()`](https://streams.spec.whatwg.org/#default-reader-read) — WHATWG, living standard. Rank 1. Backs: §3: one promise per chunk. [^db-streams-spec]
- [XMLHttpRequest Standard, `send()`](https://xhr.spec.whatwg.org/#the-send%28%29-method) — WHATWG, living standard. Rank 1. Backs: §3, §5: bytes appended; `progress` about every 50 ms. [^db-xhr-spec]
- [HTML Standard, message port post message steps](https://html.spec.whatwg.org/multipage/web-messaging.html#message-port-post-message-steps) — WHATWG, living standard. Rank 1. Backs: §3, §5, §6: deserialization on the receiving side. [^db-html-messaging]
- [HTML Standard, handle as a download](https://html.spec.whatwg.org/multipage/links.html#handle-as-a-download) — WHATWG, living standard. Rank 1. Backs: §6: a browser-handled download is saved by implementation-defined steps in parallel. [^db-html-download]
- Lab, servers: `research/javascript/event-loop-blocking/download-server/` (`client.mjs`, `server.mjs`, `pinger.mjs`, `worker.mjs`, `end-costs.mjs`, `pass.sh`, `aggregate.mjs`, `snippets/`; outputs in `out/`). Phase 2 pass of 2026-12-03 01:10–01:29. Builds: Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1, OpenSSL 3.5.9, undici 7.30.1) in `node:24.22.1-bookworm-slim`; Bun 1.4.5 (a7733435) in `oven/bun:1.4.5`; Deno 2.9.8 (V8 15.0.245.2) in `denoland/deno:alpine-2.9.8`. Linux arm64 containers (OrbStack virtual machine, 8 CPUs) on an Apple M2 laptop with macOS 26.1. One run at a time, 3 runs per case (GC-log cases 1), 165 runs, all exit 0; load gate reached in 162; one-minute load 1.89–3.83. Emulated-link pass (`netem-case.sh`, `netem-pass.sh`; outputs `out/net-*`): 2026-12-03 13:39–14:31, tc netem in a loopback-only network namespace (`linlab:1`, a local image that has `tc`), 81 runs, all exit 0, load gate reached in 43, one-minute load 2.0–8.2. The snippets ran once each as functional checks; the environment-variable list of `deno --help` (2.9.8) was read on 2026-12-03. Backs: every ✅[^ds-lab]. [^ds-lab]
- Lab, servers, preliminary: `research/javascript/event-loop-blocking/download-server/prelim/v1-probe-not-flushed/` (Phase 1, 2026-12-03 00:22, one run, one-minute load 4.62, same builds). Backs: §6, the probe read too early. [^ds-prelim]
- Lab, browsers: `research/javascript/event-loop-blocking/download-browser/` (`routes.mjs`, `page.js`, `dlb-main.mjs`, `dlb-worker.mjs`, `case.sh`, `trace-run.mjs`, `pass.sh`, `aggregate.mjs`, `summarize.mjs`; outputs in `out/`). Phase 2 pass of 2026-12-03, macOS 26.1, Apple M2, page server in Node.js on 127.0.0.1 (HTTP/1.1, no TLS):
  - Chrome 158.0.8127.108 and Edge 158.0.4370.45 headless (`--headless=new` with `--disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows`);
  - Chrome 158 in a focused visible window;
  - WebKit (Playwright build 2311, WebKit 625.1.21+) in a visible window;
  - Firefox 161.0.1 headless (`privacy.reduceTimerPrecision=false`).

  One run at a time; 3 runs for core Chrome and Firefox cases, 1 for the rest. Chromium and WebKit: 111 headless and 28 windowed runs, all exit 0, one-minute load 1.93–6.91. Firefox: 41 runs re-run at 10:03–10:34 after a failed first attempt, all exit 0; load gate not reached in 29; one-minute load up to 15.3 at the start of a run (17.04 at most, median 4.0). Chrome headless behind `tools/delay-proxy.mjs` (`dly-pass.sh`, `dly-aggregate.mjs`, outputs `out/dly-*`), 16:39–16:49: 27 runs, all exit 0, load gate reached in 22, one-minute load 2.22–5.32. Backs: every ✅[^db-lab]. [^db-lab]
- Lab, browsers, Firefox quiet re-run (tracker T-167): `research/javascript/event-loop-blocking/download-browser/t167-pass.sh` (the 41 Firefox lines of `pass.sh`, through `tools/quiet.sh` and `case.sh`, into `out-t167/`); outputs archived in `download-browser/out-t167.tar.gz`, and `download-browser/out-t167-summary.txt` is the output of `node download-browser/summarize.mjs download-browser/out-t167`. 2026-12-03 22:41–22:52 (local time, UTC+7), macOS 26.1, Apple M2, Firefox 161.0.1 headless (`privacy.reduceTimerPrecision=false`), page server in Node.js on 127.0.0.1 (HTTP/1.1, no TLS), as in the first pass. One run at a time, `NEEDS_SCREEN=1` (screen unlocked), `LOAD_LIMIT=2.0` (one-minute load average), `LOAD_WAIT=600` (seconds). 41 runs, all exit 0; load gate reached in 41, 35 of them without waiting, the longest wait 210 s; one-minute load 1.53–1.98 at the start of a run, 1.53–2.48 with the readings after each run. Backs: every ✅[^db-ff-quiet]. [^db-ff-quiet]
- Lab, Windows: `research/javascript/event-loop-blocking/windows/` (`RESULTS.md`, `pass.ps1`, `pass.log`, `pass-conditions.txt`, the ported tools in `tools/` including `run-case.mjs` and `tc.Dockerfile`, the Windows `download-server/client.mjs`; raw outputs in `download-server/` and `download-browser/` as `out.tar.gz`). Second lab of 2026-12-03, download parts 14:44–15:25, on Windows 11 Pro x64 (Intel Core i7-10750H, 6 cores, 12 logical CPUs). Builds: Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8 natively (server and pinger in Node.js on `127.0.0.1`) and in Docker Desktop's WSL2 VM (linux amd64 images pinned by digest, `--network none`; the shaped cases share one namespace with `tc` netem `delay 25ms loss 1%` on `lo`); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless. One run at a time, 3 runs per case, each started below 20 % total CPU: 162 server and 72 page runs, all exit 0, none above the gate. WebKit part, 18:23–18:47: Playwright's WebKit build 2311 (playwright-core 1.61.1) in a visible window (`tools/browser-run.mjs`) and headless through Playwright (`tools/wk-run.mjs`), 3 runs per case, 75 page runs, all exit 0, each started below 20 % total CPU (§9 of `RESULTS.md`). Rank 1. Primary measurement. Backs: every ✅[^lab-win]. [^lab-win]

## Related
- [measuring-event-loop-blocking-deep-dive.md](measuring-event-loop-blocking-deep-dive.md): deep dive A, which covers how to detect and measure blocking in Node.js, Bun, Deno and browsers, the heartbeat, ELU and `monitorEventLoopDelay`, and the full thread layout of Bun and Deno.
- [index.md](index.md): the event-loop-blocking subtopic.
- [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md): the libuv pool (`JN-E1`), yielding (`JN-E3`), `*Sync` APIs (`JN-E6`).
- [nodejs-streams-buffers-and-io.md](../../javascript/best-practices/nodejs-streams-buffers-and-io.md): backpressure, joining chunks once (`JN-S3`).
- [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md): moving CPU work to workers, transferring buffers (`JN-W3`).
- [browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md): long tasks and `scheduler.yield` (`JB-R7`), input-to-paint time (`JB-R9`).
- [measuring-performance.md](../../javascript/best-practices/measuring-performance.md): headless Chrome and background tabs (`JE-M13`), heap and buffer memory (`JE-M10`, `JE-M11`).
- [blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md): the cross-language concept.
- [node-services-deep-dive.md](../../javascript/node/node-services-deep-dive.md): §1, the Node.js runtime model.
- [event-loop-and-scheduling.md](../../bun/internals/event-loop-and-scheduling.md): Bun's event loop.
- [runtime-architecture.md](../../deno/internals/runtime-architecture.md): Deno's crates, ops and Tokio runtime.
- [io-multiplexing-epoll-io-uring.md](../../linux/networking/io-multiplexing-epoll-io-uring.md): epoll and kqueue.
