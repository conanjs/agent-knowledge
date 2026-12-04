---
schema: knowledge-doc/v1
type: concept
topic: js-runtime/event-loop-blocking
status: verified
applies-to: ["Node.js 24.22.1 (libuv 1.52.1, undici 7.30.1), Bun 1.4.5, Deno 2.9.8 (Tokio 1.47.1): linux arm64 containers", "Chrome 158.0.8127.108, Edge 158.0.4370.45, Firefox 161.0.1, WebKit (Playwright build 2311)", "lab 2026-12-03, Apple M2 laptop, macOS 26.1, one run at a time", "second lab 2026-12-03, Windows 11 x64 laptop (Intel Core i7-10750H): the three server runtimes natively and in WSL2 containers, Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless, each run started below 20 % total CPU", "WebKit part of the second lab, 2026-12-03 18:23–18:47, on the same Windows 11 x64 laptop: Playwright's WebKit build 2311 in a visible window and headless through Playwright, each run started below 20 % total CPU"]
last-verified: 2026-12-04
last-updated: 2026-12-03
tags: [event-loop, main-thread, download, fetch, worker-threads, web-workers, structured-clone, nodejs, bun, deno, chrome, firefox, webkit]
derived-from: [js-runtime/event-loop-blocking/downloads-and-the-main-thread-deep-dive.md]
ranked-sources: true
---

# Downloads and the main thread

## Summary
**TL;DR:** The network transport (socket reads, TLS (Transport Layer Security) decryption, HTTP (Hypertext Transfer Protocol) parsing) leaves the main JavaScript thread only where another thread or process does it: browsers and Bun's `fetch`. Node.js, Deno, Chrome, Edge and WebKit still hand every chunk to the main thread, but in slices short enough that streaming over loopback never held a server's timers for long (Deno's other sockets still waited up to 109 ms) ✅[^lab]. A second lab on Windows x64 found the same split; natively there, though, Node.js's timers waited about 25 ms per loop turn while streaming ✅[^lab-win]. WebKit there (build 2311) kept its macOS verdicts but held the page far longer on gzip, `text()` and `blob()`, for reasons not examined ✅[^lab-win]. The long stalls come from turning the whole body into one value (copies, text decoding, `JSON.parse`) and from deserializing a worker's posted result. A worker removes them only when its result comes back transferred or summarized ✅[^lab].
**Use this when:** deciding whether a download in Node.js, Bun, Deno or a page needs a worker; explaining why a server's cheap endpoint or a page stutters while a large body arrives; choosing between `arrayBuffer()`, `text()`, `json()`, `blob()`, a body reader and streaming to a file.
**Not this doc:**
- how to measure blocking → [measure-event-loop-blocking.md](measure-event-loop-blocking.md);
- what each meter reports → [event-loop-lag-metrics.md](event-loop-lag-metrics.md);
- what runs on the JavaScript thread besides downloads → [what-runs-on-the-event-loop-thread.md](what-runs-on-the-event-loop-thread.md);
- every measurement and source line → [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md).

## Problem
A common claim says: "Purely downloading a file needs no worker, because the network I/O (input/output) and buffering run on native or operating-system threads and never occupy the main JavaScript thread." It misleads in three ways.

1. **The transport is not always off the thread.** In Node.js, libuv reads sockets on the loop thread ✅[^libuv-design]. TLS decryption runs inside that read ✅[^node-tls]. Deno runs its whole HTTP client on the JavaScript thread ✅[^deno-tokio].
2. **Even where the transport is elsewhere, every chunk may come back to the main thread.** Chrome's page main thread empties the data pipe chunk by chunk ✅[^chr-pipeconsumer]. During a 256 MiB (mebibyte) `arrayBuffer()` it was 96% busy ✅[^lab].
3. **The worst stalls are not the download at all.** They come from the work after the last byte, which the claim leaves out:
   - Node.js `arrayBuffer()` blocked 88–108 ms for 256 MiB;
   - `json()` of 64–100 MB (megabytes) blocked 186–452 ms in every runtime and browser (Firefox: 234–267 ms in its first runs, 186–190 ms in a re-run on a quiet machine) ✅[^lab].

   Moving that work to a worker and posting the parsed object back brings most of the cost back as deserialization (§Edge cases).

So the honest answer is narrower:
- **Streaming** a download needs no worker.
- **Buffering, decoding or parsing** a large body on the main thread does block it, and a worker helps only with the right hand-back.

## Mental model
**Analogy:** packets arrive at a loading dock (the kernel's socket buffer) without anyone from the office. The main JavaScript thread is the only clerk at the counter.
- **Node.js and Deno:** the clerk walks to the dock for every box, unwraps it (TLS), reads the label (HTTP) and puts the contents on the counter. Each trip is short, so customers rarely wait, but the clerk is seldom idle.
- **Bun's `fetch` and the browsers' network processes:** a second clerk in the back does the unwrapping.
- **Chrome:** the back room is joined to the counter by a short conveyor belt, which the clerk must still empty box by box. If the clerk stops, the belt fills and the back room stops loading.
- **Every runtime:** whoever asks for "the whole order as one parcel" (`text()`, `json()`) waits while it is packed at their own counter.

**Artifact:** the data server's log while a Chrome page busy-waited 1000 ms right after calling `arrayBuffer()` on a 256 MiB body. Each pair is `[ms since the first write, bytes sent]` ✅[^lab]. The log:
```text
[1003,5242880]    5 MiB sent, then nothing until the page's block ended (3 of 3 headless runs)
```
The same body in WebKit was fully sent during the block (`[51,268435456]`) ✅[^lab]; on Windows 11 x64 (WebKit build 2311, 2026-12-03, 3 runs) it was all sent by 464–545 ms, still during the block ✅[^lab-win]. Whoever drains the buffers decides whether a busy page stops its own download.

## How it works
Four actors take part in every download:
- **Transport**: its job is to get the bytes from the socket, decrypt and parse HTTP, via a poller (epoll or kqueue) or a separate network process.
- **Delivery**: its job is to hand each chunk to the runtime's JavaScript side, via a callback, a shared-memory pipe or an inter-process message.
- **Conversion**: its job is to turn the bytes into the value your code asked for, via `arrayBuffer()`, `text()`, `json()` or `blob()`.
- **Hand-back** (only with a worker): its job is to move the result to another thread, via `postMessage`, by transfer or by structured clone.

```
[network]──▶ Transport ──▶ Delivery ──▶ Conversion ──▶ your code
             (socket,       (chunks to    (one value:    │
              TLS, HTTP)     JS side)      copy, decode,  └─ worker? ── Hand-back ──▶ other thread
                                           parse)                       (transfer: ~1 ms; clone: ~one parse)
```

### Where each actor runs

| Runtime / browser | Transport | Delivery | Conversion and end work |
|---|---|---|---|
| Node.js | main thread: libuv reads up to 32 × 64 KiB (kibibytes) per readable event ✅[^libuv-stream]; OpenSSL decrypts 16 KiB at a time ✅[^node-tls] | main: one JavaScript call per read ✅[^node-streambase]; `fetch` copies each chunk twice (WebAssembly parser memory, web stream) ✅[^undici-h1] ✅[^undici-fetch] | main: `arrayBuffer()` joins once, then copies again ✅[^undici-body]; gzip inflates on the libuv pool ✅[^node-zlib] |
| Bun `fetch` | "HTTP Client" thread with its own loop ✅[^bun-httpthread] | that thread buffers the decoded bytes and posts one task to the JavaScript thread ✅[^bun-tasklet] | `arrayBuffer()` adopts the buffer without a copy ✅[^bun-blob]; `json()` parses on the JavaScript thread ✅[^bun-json] |
| Bun `node:http` | main: built on `node:net`/`node:tls` ✅[^bun-httpclient] | main | your code |
| Deno | main: a current-thread Tokio runtime runs hyper, rustls and gzip ✅[^deno-tokio] ✅[^deno-fetch] | main: one op per read of at most 64 KiB, or one op for the whole body ✅[^deno-streams] | main: `JSON.parse` on the JavaScript thread ✅[^deno-body] |
| Chrome, Edge | network service process ✅[^chr-netsvc] | **page main thread** empties a 2 MiB data pipe ✅[^chr-loadparams] ✅[^chr-pipeconsumer] | main: `arrayBuffer()` ends with a whole-body copy ✅[^chr-dataloader]; `blob()` can hand the bytes to the browser process ✅[^chr-blob] |
| Firefox | socket thread of the parent process ✅[^ff-lingo] | background task queue ✅[^ff-fetchdriver] | start on the main thread, also for a worker's call; decoding and parsing on the thread that asked (the main thread for a page); `arrayBuffer()` adopts the buffer ✅[^ff-bodyconsumer] ✅[^ff-bodyutil] |
| WebKit | Networking process ✅[^wk-netloader] | messages to the page's main run loop ✅[^wk-resloader]; a worker's fetch is loaded through the page's main thread ✅[^wk-workerloader] | page's thread: the buffer becomes an `ArrayBuffer` at the end ✅[^wk-bodyconsumer] |

In every browser, `text()` and `json()` convert a fully read body in a task on the event loop of whoever asked ✅[^fetch-spec]. A posted value is rebuilt on the receiving side ✅[^html-messaging]. In Node.js the thread pool serves `fs`, some crypto, `dns.lookup()` and `zlib`, not sockets ✅[^node-cli]. The server rows were also measured on Windows x64, natively and in WSL2 (Windows Subsystem for Linux 2) containers, with the same split: for a 256 MiB `fetch` + `arrayBuffer()` natively, the main thread used 0–15 ms of CPU in Bun, 219–234 ms in Deno (other threads 0–16 ms) and 548–624 ms in Node.js ✅[^lab-win].

### Five kinds of main-thread cost

The kinds tell apart "busy" and "blocked". A *gap* is the time between two callbacks of a 1 ms timer heartbeat.

| Kind | What you see | Typical size in the lab |
|---|---|---|
| (a) one long stall | one gap the size of the work | `json()` of 100 MB: 407–452 ms in Node.js ✅[^lab] |
| (b) many short slices | ELU (event-loop utilization) near 1, small gaps | Node.js streaming 1 GiB (gibibyte): ELU 0.967–0.983, largest gap 6.9–13.1 ms ✅[^lab] |
| (c) garbage-collection (GC) pauses | short while streaming, longer with big object graphs | Node.js streaming on loopback: ≤ 3.7 ms (4.6 ms at 50 megabytes per second); inside Chrome's `json()` task: a 30.2 ms major collection ✅[^lab] |
| (d) one-off end work | a gap right before the body promise resolves | Node.js `arrayBuffer()` 256 MiB: 88–108 ms ✅[^lab] |
| (e) structured-clone deserialization | a gap when a worker's message arrives | parsed JSON (JavaScript Object Notation) from a worker: 180–482 ms (servers), 244–253 ms (Chrome) ✅[^lab] |

## Worked example
The same task in three runtimes: `fetch` a 256 MiB binary body over loopback and call `arrayBuffer()`. All values are ranges over 3 runs of the lab's main pass (Phase 2, one run at a time), at a one-minute load of 2.1–3.6 (servers) and 2.13–2.97 (Chrome headless: the `arrayBuffer()` runs, the trace and the worker runs) ✅[^lab].

**Node.js 24.22.1**
1. **Headers** arrive after 11–23 ms.
2. **Delivery:** the body arrives in reads of up to 64 KiB (at least 4,096 of them), each a JavaScript call on the main thread. undici parses and copies each chunk there ✅[^undici-h1] ✅[^undici-fetch].
3. **End work:** after the last byte, undici joins the chunks with `Buffer.concat`, then copies them into a new `ArrayBuffer` ✅[^undici-body]. The heartbeat records one gap of 88.1–107.5 ms, ending with the body. Timed alone, the two steps take 36.4–41.7 ms and 65.4–71.3 ms.
4. **Totals:** 281.5–318.7 ms for the download; main-thread CPU (central processing unit) time 270–300 ms; peak resident memory 870–883 MB, about three times the body.

**Bun 1.4.5**
1. **Transport:** the "HTTP Client" thread reads, parses and buffers the body ✅[^bun-httpthread]; it used 70–90 ms of CPU over the three runs ✅[^lab].
2. **Delivery:** the main thread does no per-chunk work and adopts the finished buffer at the end ✅[^bun-blob]. It used 0–20 ms of CPU.
3. **Gaps:** the largest was 4.4–4.8 ms.
4. **Totals:** 91.7–109.0 ms for the download; peak resident memory 308 MB.

**Chrome 158 (headless)**
1. **Transport:** the network service reads the socket.
2. **Delivery:** the page's main thread empties the 2 MiB pipe: 263 pipe-read tasks in a trace ✅[^chr-pipeconsumer].
3. **End work:** the page builds the final `ArrayBuffer` with one more copy ✅[^chr-dataloader].
4. **Gaps:** 101–179.9 ms (3 runs). In one trace the main thread was busy 159 of 166 ms, with a 59.8 ms final copy; the network service's IO thread used 45.9 ms.

**The same 256 MiB fetched in a worker and transferred back:** the page's largest gap was 5.4–8.3 ms in Chrome, and the transfer took 1.3–2.5 ms. Node.js's main thread used 10–20 ms of CPU ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `text()` on binary data | Node.js blocked 2,927–2,956 ms for 256 MiB; 64 MiB of random bytes decoded in 574–739 ms against 12–43 ms for 100 MB of ASCII ✅[^lab] | every invalid UTF-8 byte becomes a replacement character, and decoding runs in one piece on the asking thread ✅[^fetch-spec] |
| `json()` of a large body | 238.7–452.3 ms for 100 MB (Node.js, Bun, Deno); 233.5–282 ms for 64 MiB (Chrome, Edge, Firefox, WebKit) ✅[^lab]; 186.3–190.1 ms in Firefox's quiet re-run ✅[^lab]. Also measured on Windows x64, whose CPU parsed about twice as slowly: 527.6–808.3 ms for 100 MB natively, in the same order (Bun, Deno, Node.js), and 389.1–578.4 ms for 64 MiB in Chrome, Edge and Firefox, 556–625 ms in WebKit (build 2311) ✅[^lab-win] | `JSON.parse` runs on the thread that asked, with GC inside it ✅[^bun-json] ✅[^deno-body] |
| Parsed object posted back from a worker | the receiver blocks about one parse: 373.5–419.8 ms in Node.js, 244.1–252.7 ms in Chrome; WebKit delivered it in 864 ms ✅[^lab] (1,602–1,795 ms on Windows 11 x64, WebKit build 2311 ✅[^lab-win]) | structured clone deserializes the whole value on the receiving side ✅[^html-messaging] |
| Chrome/Edge page blocked during a download | the download stops after 4 to 5 MiB until the page is free (6 of 6 Chromium runs: 5 MiB headless, 4 MiB in the focused window); WebKit keeps receiving ✅[^lab]. On Windows x64, a page blocked right after the headers stopped at 6 MiB in Chrome, Edge and Firefox (3 of 3 runs each), while WebKit (build 2311) received everything by 422–674 ms, during the block ✅[^lab-win] | the page's main thread empties the 2 MiB pipe ✅[^chr-loadparams] ✅[^chr-pipeconsumer] |
| Firefox page blocked right after calling `arrayBuffer()` | also stops at 5 MiB (3 of 3 runs), and at 5 or 6 MiB in the quiet re-run (3 of 3 runs) ✅[^lab] | the start of every body method is dispatched to the main thread ✅[^ff-bodyconsumer] |
| Worker download in WebKit while the page is blocked | the worker received nothing until the page's 1000 ms block ended ✅[^lab]; on Windows 11 x64 (WebKit build 2311, 3 runs) the same: the server had sent everything by 370–810 ms, yet the worker's first bytes came at 1,022–1,194 ms, after the block ended at 1,022–1,024 ms ✅[^lab-win] | the worker's fetch is loaded through the page's main thread ✅[^wk-workerloader] |
| Chrome `Cache-Control` | body reader gaps 18.1–31.8 ms with `no-cache`, 7.7 ms with `no-store`; a late `blob()` kept the page 21% busy against 3% ✅[^lab] | an eager buffer reads in bursts 50 ms after the headers, unless the response is `no-store` ✅[^chr-fetchmgr] ✅[^chr-buffering] |
| Deno during a full-speed `node:http` download | other sockets of the process waited 39–44 ms (74–109 ms over HTTPS, encrypted HTTP) while timers stayed under 6 ms; `DENO_TOKIO_EVENT_INTERVAL=1` brought the wait to 3.6–5.2 ms ✅[^lab]. Natively on Windows x64 (Windows, 1 run, 2026-12-04): 223.4 ms (364.3 ms over HTTPS), and 54 ms (83.9 ms) with `DENO_TOKIO_EVENT_INTERVAL=1` ✅[^lab-win] | Tokio polls for I/O events every 61 scheduler ticks by default, and Deno reads that override ✅[^tokio-builder] ✅[^deno-tokio] |
| Deno one-off costs | 39.8–44.6 ms at the first HTTPS request; 37.8–45.7 ms to start a worker ✅[^lab] | not measured: the cause (no profile was taken) |
| gzip | Node.js inflates on the libuv pool but still handles 15.5 KiB chunks on the main thread; Deno decodes on the main thread in 4 KiB chunks; Chrome's page took 97,253 pipe reads for 256 MiB ✅[^lab]. Natively on Windows x64 (Windows, 1 run), Deno's gzip `fetch` reader made a cheap request wait 537.2 ms (macOS containers 9.7–17.6 ms) ✅[^lab-win] | where each runtime decodes ✅[^node-zlib] ✅[^deno-fetch] ✅[^chr-urlreq] |
| A slow link (50 MB/s) | slices nearly vanish (Node.js ELU 0.165–0.168), but Node.js `json()` still blocked 422.3–473.3 ms and Chrome's `arrayBuffer()` ended with 254.4 ms ✅[^lab]. On Windows x64 (Windows, 1 run): the 256 MiB bodies arrived at 49–50 MB/s in every runtime and page (the JSON body at 37 MB/s, macOS 40–41); Node.js `json()` blocked 696.2 ms natively and Chrome's `arrayBuffer()` ended with 105.8 ms ✅[^lab-win] | end work depends on body size, not link speed |
| A delayed or lossy link (servers; emulated round trip of 20 ms, or 50 ms with 1% loss) | throughput fell to 128–153 MB/s and 15.9–33.3 MB/s. Node.js ELU fell to 0.3–0.4 and 0.1–0.2, and the p99 gap of every case was 5–15.5 ms. Node.js `arrayBuffer()` still ended with 266–368 ms (225–335 ms on the same runner's plain loopback). Deno's `node:http` socket delay fell to 15.0–25.1 ms in 5 of 6 runs, close to Node.js on the same link. Stray gaps of 14–39 ms appeared in every runtime, also where the main thread does no per-chunk work ✅[^lab]. Also measured in WSL2 on Windows x64 with every loopback packet delayed 25 ms and 1% lost: 16–32 MB/s, streaming gaps of only 2.2–10.7 ms, yet Node.js `arrayBuffer()` ended with 429.6–450 ms and `json()` blocked 595.9–959.6 ms ✅[^lab-win] | the link sets the speed and spreads the slices; end work depends on body size, and Deno's delay needs a socket that is always ready ✅[^tokio-builder] |
| Native Windows x64 (servers on loopback) | Node.js's heartbeat gap was 23–32 ms at the median while streaming, and a cheap request waited 25–34 ms at the median and up to 54 ms (macOS containers: worst 4.0–7.7 ms). Deno's `arrayBuffer()` ended with a 57.8–63.4 ms gap, which no container showed, and Deno's other sockets waited up to 164–174.5 ms during a `node:http` download ✅[^lab-win] | libuv's Windows loop handles up to 8 rounds of finished reads after each poll and one more before the next poll (8 or 9 between two timer runs), each followed by up to 32 reads of 64 KiB, before it runs timers once per turn ✅[^libuv-wincore]; not measured: where Deno's end gap is spent |
| Bun `node:http` instead of `fetch` | reads and TLS on the main thread: 240–270 ms of CPU per 1 GiB, 430–450 ms over TLS ✅[^lab] | it is built on `node:net`/`node:tls` ✅[^bun-httpclient] |
| A heartbeat read right after a block | the block can be lost: a 631.2 ms block once read as 16.15 ms (Phase 1, one run, load 4.62) ✅[^lab] | a gap is recorded only when the next tick runs; read the probe after one more timer turn |
| Firefox numbers | the first runs' ranges were wider than Chrome's: 29 of 41 Firefox runs started above the load gate (one-minute load up to 15.3) ✅[^lab]. A re-run of the same 41 runs on a quiet machine started every run below a one-minute load of 2.0. Its body-method and worker ranges were narrower and ended lower, also where the first runs had reached their 3.0 gate: `text()` of 256 MiB 110.9–129.9 ms (first runs 572.5–1,385.5 ms), `json()` of 64 MiB 186.3–190.1 ms (233.5–266.6 ms), `arrayBuffer()` 4.2–4.4 ms in 3 of 3 runs (4.2 ms in 2 of 3, 77.3 ms in the other), a cloned 256 MiB worker result's page gap 35.5–38.8 ms (97.1–232.8 ms) ✅[^lab]. The verdicts held ✅[^lab] | the machine was in use during the first runs; what slowed which case (the load, or another difference between the two passes) was not examined |
| WebKit pages on Windows x64 (WebKit build 2311, 2026-12-03, visible window, 3 runs) | the page's heartbeat idled at 15–16 ms (macOS 8 ms). gzip `arrayBuffer()` held the page 12,975–13,450 ms although the server had sent its 147 MB by 2,189–2,216 ms (macOS 128 ms), and `text()` of 256 MiB 1,652–2,445 ms (macOS 413 ms), far beyond this CPU's 1.8–2.6 times slower parsing and cloning ✅[^lab-win] | not explained: no profile or trace was taken |
| Page downloads in a visible window on Windows x64 (Windows, 1 run, 2026-12-04; Chrome and Edge focused, Firefox visible) | `json()` of 64 MiB held the page 418.3 ms in Chrome, 450.7 ms in Edge and 414 ms in Firefox (macOS Chrome focused: 242.3 ms), and a parsed 64 MiB object posted from a worker 531.8, 641.3 and 575.5 ms (macOS Chrome: 241.6 ms). The end-of-body gap of `arrayBuffer()` 256M was 88.5 ms in Chrome (macOS 136.5 ms) at 281 MB/s (macOS 1,138 MB/s); `blob()` and a transferred worker buffer kept the page's largest gap at 5.1 to 7.3 ms ✅[^lab-win] (Corrected on 2026-12-04: this said "under 7.3 ms"; Firefox's transferred buffer reached 7.32 ms, printed 7.3) | analysis, ours: parsing on this PC costs about twice the Mac's (418.3 against 242.3 ms for `json()`, 531.8 against 241.6 ms for the worker object, Chrome, one run each), as on the native servers (Node.js `json()` at 50 MB/s: 696.2 against 422.3–473.3 ms); the faster end of `arrayBuffer()` came with a slower download, and which side set its pace was not examined |
| A download the browser saves itself (`<a download>`) | no body method and no per-chunk event reaches the page ✅[^html-download]. In Chrome and Edge the page's main thread stayed 4–5% busy while 256 MiB were saved (an idle page: 3%), largest gap 5.4–21.4 ms for 256 MiB and 1 GiB (3 runs each), and the download kept flowing through a 1000 ms page block, finishing in 198–329 ms ✅[^lab]. Firefox (largest gap 4.2–44.4 ms; done in 391–518 ms during a block) and WebKit (10–12 ms; 112–136 ms during a block; 1 GiB: 9–12 ms, done in 469–886 ms) behaved the same, 3 runs each ✅[^lab]. So did headless WebKit build 2311 on Windows 11 x64: largest gap 17–18 ms for 256 MiB and 1 GiB, 256 MiB done in 514–668 ms during a block, 1 GiB done in 2,630–3,343 ms, after the block, having kept flowing through it, 3 runs each ✅[^lab-win] | the browser process writes the file (in Chrome its thread pool worked 193–245 ms) |
| HTTPS in a Chrome, Edge, Firefox or WebKit page | no new main-thread stall; Firefox: 4.2–7.1 ms over HTTPS against 4.7–8.5 ms over HTTP (3 runs each) ✅[^lab]. WebKit: 70–76 ms (`arrayBuffer()`, the end-of-body gap) and 22–35 ms (body reader) over HTTPS against 50–67 ms and 53–82 ms over HTTP, 3 runs each, headless; certificate errors were ignored there (`ignoreHTTPSErrors` on a throwaway context that reached only the loopback lab server), the TLS handshake and decryption still ran ✅[^lab]. On Windows 11 x64 (WebKit build 2311, headless, 3 runs each): 161–166 ms and 17–23 ms over HTTPS against 157–171 ms and 37–99 ms over HTTP, so no new stall there either; HTTPS reached only 92–93 MB/s on the page against 216–309 MB/s over HTTP, a pace not examined ✅[^lab-win]. Chrome and Edge: largest gaps 63.4–81.4 ms (`arrayBuffer()`) and 8.7–29.9 ms (body reader) over HTTPS, against 70.5–124 ms and 23.9–83.1 ms over HTTP (3 runs each) ✅[^lab] | the network service decrypts, and the page gets decrypted bytes through the same pipe ✅[^chr-urlreq]; in WebKit the Networking process loads the resource ✅[^wk-netloader]; HTTPS arrived in smaller pieces, so the eager buffer's bursts were shorter ✅[^lab] |
| Network conditions behind these numbers | every run stayed on one machine: loopback with no latency or loss, unlimited or 50 MB/s, and for the servers also loopback with emulated delay and loss (netem); servers over HTTP and HTTPS, pages over plain HTTP, and Chrome, Edge, Firefox and WebKit pages over HTTPS too ✅[^lab]. Chrome pages also ran behind a user-level proxy that held every chunk 10 or 25 ms each way (measured round trip 21.9–25.8 and 51.8–54.1 ms), with the server sending at 140 or 25 MB/s, 3 runs per case: the p99 gap fell to 5.3–5.4 ms at the slower setting, `blob()` stayed at 10.7 ms or less, and `arrayBuffer()` ended with one 200.8–216.6 ms gap (101–179.9 ms on plain loopback) ✅[^lab]. The Windows x64 runs used plain HTTP on loopback, and netem in WSL2 ✅[^lab-win] | not measured: a real network. The proxy adds delay only: it cannot drop packets or delay the TCP (Transmission Control Protocol) handshake, and TCP's own windows never see the delay ✅[^lab] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Stream (body reader, `pipeline` to a file) instead of `arrayBuffer()`/`text()`/`json()` | no end-of-body stall; memory stays near one chunk: Node.js streaming 1 GiB with `node:http` or a `fetch` reader peaked at 153–175 MB of resident memory ✅[^lab] | per-chunk work remains on the main thread in Node.js, Deno and Chrome; code must handle chunks |
| `blob()` in a page | Chrome and Edge keep the bytes in the browser process (2% busy for 256 MiB when called within 50 ms of the headers); Firefox 4.4–5.8 ms (4.2 ms in the quiet re-run) ✅[^lab] ✅[^chr-blob] | late `blob()` in Chrome costs a copy back out of the eager buffer; WebKit showed a 65 ms gap ✅[^lab] (234–261 ms on Windows 11 x64, WebKit build 2311, not explained ✅[^lab-win]) |
| Worker, result transferred | page or main thread stays free (gap 5.4–8.3 ms in Chrome; 10–20 ms of CPU in Node.js) ✅[^lab] | not faster: Node.js 766–919 MB/s in the worker against 842–954 MB/s on the main thread ✅[^lab]; workers "do not help much with I/O-intensive work" ✅[^node-workers]; in WebKit it does not isolate the download |
| Worker, parsed object posted back | the parse moves off the main thread | the receiver pays a deserialization of about one parse (kind e) ✅[^lab] |
| Worker, summary posted back | Node.js main thread: largest gap 5.4–7.0 ms ✅[^lab] | the main thread gets only the fields it asked for |
| Node.js `node:http` instead of `fetch` | fewer copies; 2,114–2,475 MB/s against 1,838–1,921 MB/s for a `fetch` reader (1 GiB) ✅[^lab] | a lower-level API (application programming interface): no web streams, no `json()` |
| Deno `DENO_TOKIO_EVENT_INTERVAL=1` | other sockets answered within 3.6–5.2 ms during a full-speed download ✅[^lab] | more frequent I/O polling; Tokio's documentation warns of "extra synchronization and syscall overhead" ✅[^tokio-builder]; not listed in `deno --help` |

## Takeaways
- Stream large downloads (a body reader, `stream.pipeline` to a file) instead of `arrayBuffer()`, `text()` or `json()` when the body can exceed a few megabytes and the thread serves other work. [rule-candidate]
- Never call `text()` on binary data; use `arrayBuffer()` or a reader. [rule-candidate]
- Parse large JSON in a worker only if the worker posts back a summary or transferred bytes, not the parsed object. [rule-candidate]
- Put `ArrayBuffer` results in the transfer list of `postMessage`. [rule-candidate]
- In a page that only stores or hands on a downloaded file, use `blob()`, called right after the headers. [rule-candidate]
- Do not block a page's main thread while it downloads: Chrome and Edge stop at about 5 MiB (6 MiB on Windows), and Firefox stopped too (5 or 6 MiB on macOS, 6 MiB on Windows).
- In WebKit, keep the page's main thread free even when a worker downloads.
- Judge a server under download load with a cheap request from another process, not only a timer heartbeat; in Deno only the request showed the 39–109 ms waits (164–175 ms natively on Windows).
- A slower network does not remove end-of-body costs; size the body, not the link.

## Verification status
- Verified: 136 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [libuv design overview (v1.52.1)](https://github.com/libuv/libuv/blob/v1.52.1/docs/src/design.rst) — libuv project, 2026. Rank 1. Backs: Problem, How it works: "network I/O is **always** performed in a single thread, each loop's thread". [^libuv-design]
- [libuv `src/unix/stream.c` (v1.52.1), `uv__read`](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/stream.c#L1024-L1049) — libuv project, 2026. Rank 1. Backs: How it works: 32 reads of 64 KiB per readable event. [^libuv-stream]
- [libuv `src/win/core.c` and `src/win/tcp.c` (v1.52.1), the Windows loop and TCP reads](https://github.com/libuv/libuv/blob/v1.52.1/src/win/core.c#L705-L755) — libuv project, 2026. Rank 1. Backs: Edge cases: up to 8 rounds of queued requests after each poll (L733–737) and one round before the poll, so 8 or 9 between two timer runs, timers once at the end of the turn (L749–750); the 32 reads of 64 KiB per finished TCP read are in `src/win/tcp.c` (L1096–1100). [^libuv-wincore]
- [Node.js `src/stream_base.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/stream_base.cc#L720-L760) — Node.js project, 2026. Rank 1. Backs: How it works: one JavaScript call per read. [^node-streambase]
- [Node.js `src/crypto/crypto_tls.cc` (v24.22.1), `TLSWrap::ClearOut`](https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_tls.cc#L857-L878) — Node.js project, 2026. Rank 1. Backs: Problem, How it works: `SSL_read` in the read path, 16 KiB pieces. [^node-tls]
- [Node.js `src/node_zlib.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_zlib.cc#L554-L594) — Node.js project, 2026. Rank 1. Backs: How it works, Edge cases: asynchronous `zlib` work on the pool. [^node-zlib]
- [Node.js command-line API, `UV_THREADPOOL_SIZE` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md#L4138-L4151) — Node.js project, 2026. Rank 1. Backs: How it works: the APIs that use the pool. [^node-cli]
- [Node.js worker threads (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/worker_threads.md#L31-L33) — Node.js project, 2026. Rank 1. Backs: Trade-offs: workers and I/O. [^node-workers]
- [undici `lib/dispatcher/client-h1.js` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/dispatcher/client-h1.js#L67-L336) — Node.js project, 2026. Rank 1. Backs: How it works, Worked example: WebAssembly parser and its copy. [^undici-h1]
- [undici `lib/web/fetch/index.js` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/index.js#L2094) — Node.js project, 2026. Rank 1. Backs: How it works, Worked example: per-chunk copy into the web stream. [^undici-fetch]
- [undici `lib/web/fetch/util.js` and `body.js` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/undici/src/lib/web/fetch/util.js#L988-L998) — Node.js project, 2026. Rank 1. Backs: How it works, Worked example: `Buffer.concat`, then `new Uint8Array(bytes).buffer`. [^undici-body]
- [Bun `src/http/HTTPThread.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/http/HTTPThread.rs#L1240-L1270) — Oven, 2026. Rank 1. Backs: How it works, Worked example: the "HTTP Client" thread. [^bun-httpthread]
- [Bun `src/runtime/webcore/fetch/FetchTasklet.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/fetch/FetchTasklet.rs#L2552-L2700) — Oven, 2026. Rank 1. Backs: How it works: buffer and post a task. [^bun-tasklet]
- [Bun `src/runtime/webcore/Blob.rs` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/runtime/webcore/Blob.rs#L6287-L6289) — Oven, 2026. Rank 1. Backs: How it works, Worked example: `arrayBuffer()` adopts the buffer. [^bun-blob]
- [Bun `src/jsc/bindings/bindings.cpp` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/jsc/bindings/bindings.cpp#L2750) — Oven, 2026. Rank 1. Backs: How it works, Edge cases: `json()` parses on the JavaScript thread. [^bun-json]
- [Bun `src/js/node/_http_client.ts` (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/js/node/_http_client.ts#L2-L3) — Oven, 2026. Rank 1. Backs: How it works, Edge cases: `node:http` on `node:net`/`node:tls`. [^bun-httpclient]
- [Deno `runtime/tokio_util.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/runtime/tokio_util.rs#L11-L42) — Deno authors, 2026. Rank 1. Backs: Problem, How it works, Edge cases: current-thread runtime, event interval override. [^deno-tokio]
- [Deno `ext/fetch/lib.rs` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/lib.rs#L625) — Deno authors, 2026. Rank 1. Backs: How it works, Edge cases: `fetch` op, hyper client, gzip decoder. [^deno-fetch]
- [Deno `ext/web/06_streams.js` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/web/06_streams.js#L1380-L1383) — Deno authors, 2026. Rank 1. Backs: How it works: whole body in one op; 64 KiB reads. [^deno-streams]
- [Deno `ext/fetch/22_body.js` (v2.9.8)](https://github.com/denoland/deno/blob/v2.9.8/ext/fetch/22_body.js#L442-L475) — Deno authors, 2026. Rank 1. Backs: How it works, Edge cases: `JSONParse` on the JavaScript thread. [^deno-body]
- [Tokio `runtime/builder.rs` (tokio-1.47.1), `event_interval`](https://github.com/tokio-rs/tokio/blob/tokio-1.47.1/tokio/src/runtime/builder.rs#L1005-L1032) — Tokio project, 2025. Rank 1. Tier B: the project's own repository. Backs: Edge cases, Trade-offs: the default of 61 ticks and its overhead. [^tokio-builder]
- [Network Service README (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/README.md) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: out-of-process network service. [^chr-netsvc]
- [Life of a URLRequest (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/net/docs/life-of-a-url-request.md) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: Edge cases: decoding filters in the network service; TLS sockets in //net, which the network service wraps (L67, L512–515). [^chr-urlreq]
- [`services/network/public/cpp/loading_params.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/services/network/public/cpp/loading_params.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works, Edge cases: the 2 MiB pipe. [^chr-loadparams]
- [`data_pipe_bytes_consumer.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/loader/fetch/data_pipe_bytes_consumer.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: Problem, How it works, Worked example, Edge cases: the pipe is read on the page's task runner. [^chr-pipeconsumer]
- [`fetch_manager.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/fetch_manager.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: Edge cases: eager buffer unless `no-store`. [^chr-fetchmgr]
- [`buffering_bytes_consumer.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/loader/fetch/buffering_bytes_consumer.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: Edge cases: 50 ms delay, copy per chunk. [^chr-buffering]
- [`fetch_data_loader.cc` (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/fetch/fetch_data_loader.cc) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works, Worked example: the final `ArrayBuffer` copy. [^chr-dataloader]
- [Blob storage README (Chromium 158.0.8127.108)](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/storage/browser/blob/README.md) — Chromium project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works, Trade-offs: blob data lives in the browser process. [^chr-blob]
- [Necko Lingo (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/netwerk/docs/necko_lingo.md) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: the socket thread. [^ff-lingo]
- [`dom/fetch/FetchDriver.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/fetch/FetchDriver.cpp#L1419-L1423) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: delivery off the main thread. [^ff-fetchdriver]
- [`dom/base/BodyConsumer.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyConsumer.cpp#L317-L318) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works, Edge cases: body methods start on the main thread. [^ff-bodyconsumer]
- [`dom/base/BodyUtil.cpp` (Firefox 161.0)](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/base/BodyUtil.cpp#L364) — Mozilla, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: `arrayBuffer()` adopts the buffer. [^ff-bodyutil]
- [`NetworkResourceLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/NetworkProcess/NetworkResourceLoader.cpp#L962-L978) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: the Networking process. [^wk-netloader]
- [`WebResourceLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebKit/WebProcess/Network/WebResourceLoader.cpp#L265) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: chunks on the main run loop. [^wk-resloader]
- [`WorkerThreadableLoader.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/loader/WorkerThreadableLoader.cpp#L183-L190) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works, Edge cases: a worker's fetch loaded on the main thread. [^wk-workerloader]
- [`FetchBodyConsumer.cpp` (WebKit-7625.1.29)](https://github.com/WebKit/WebKit/blob/WebKit-7625.1.29/Source/WebCore/Modules/fetch/FetchBodyConsumer.cpp#L430-L455) — WebKit project, 2026. Rank 1. Tier B: the project's own repository. Backs: How it works: `ArrayBuffer` at the end. [^wk-bodyconsumer]
- [Fetch Standard, "fully read" and "consume body"](https://fetch.spec.whatwg.org/#body-fully-read) — WHATWG, living standard (read 2026-12-03). Rank 1. Backs: How it works, Edge cases: the conversion runs in a task of the asking event loop. [^fetch-spec]
- [HTML Standard, message port post message steps](https://html.spec.whatwg.org/multipage/web-messaging.html#message-port-post-message-steps) — WHATWG, living standard. Rank 1. Backs: How it works, Edge cases: deserialization on the receiving side. [^html-messaging]
- [HTML Standard, handle as a download](https://html.spec.whatwg.org/multipage/links.html#handle-as-a-download) — WHATWG, living standard. Rank 1. Backs: Edge cases: a browser-handled download. [^html-download]
- Lab: `research/javascript/event-loop-blocking/download-server/` and `research/javascript/event-loop-blocking/download-browser/` (scripts, `pass.sh`, outputs in `out/`). Phase 2 passes of 2026-12-03, one run at a time.
  - **Servers:** 01:10–01:29; Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8 in linux arm64 containers; 165 runs, all exit 0; one-minute load 1.89–3.83.
  - **Servers over an emulated link:** 13:39–14:31, tc netem on the data port in a loopback-only network namespace (`download-server/netem-case.sh`, `netem-pass.sh`, outputs `out/net-*`); 81 runs, all exit 0; load gate reached in 43; one-minute load 2.0–8.2.
  - **Browsers:** Chrome 158.0.8127.108 and Edge 158.0.4370.45 headless, Chrome focused, WebKit visible (load 1.93–6.91); Firefox 161.0.1 headless, 41 runs, load gate missed in 29, one-minute load up to 17.04.
  - **Firefox quiet re-run (22:41–22:52, tracker T-167):** the same 41 Firefox runs (`download-browser/t167-pass.sh`, outputs `out-t167.tar.gz` and `out-t167-summary.txt`), screen unlocked, load gate one-minute load below 2.0, waited for up to 600 s: reached in 41 of 41, all exit 0, one-minute load 1.53–2.48.
  - **Added the same day (11:23–11:56):** HTTPS and browser-saved downloads in headless Chrome, Edge and Firefox, browser-saved downloads in headless WebKit (`download-browser/pass-extra*.sh`), 78 runs, all exit 0, one-minute load 2.37–6.74.
  - **Headless WebKit over HTTPS and its 1 GiB download (13:31–14:06):** 19 runs, all exit 0 (one page error, not counted), one-minute load 2.38–5.96.
  - **Chrome behind a delay proxy (16:39–16:49, tracker T-169):** `tools/delay-proxy.mjs` (a Node.js TCP proxy on 127.0.0.1 that holds each chunk 0, 10 or 25 ms each way) in front of the page server, `download-browser/dly-pass.sh`, outputs `out/dly-*`; 27 runs, all exit 0; load gate reached in 22; one-minute load 2.22–5.32.
  - **Earlier run:** one Phase 1 run (2026-12-03 00:22, load 4.62) for the probe-timing case.

  Backs: every ✅[^lab]. [^lab]
- Lab, Windows: `research/javascript/event-loop-blocking/windows/` (`RESULTS.md`, `pass.ps1`, `pass.log`, ported tools in `tools/`, raw outputs in `download-server/` and `download-browser/` as `out.tar.gz`), second lab of 2026-12-03, download parts 14:44–15:25, on Windows 11 Pro x64 (Intel Core i7-10750H, 12 logical CPUs): Node.js 24.22.1, Bun 1.4.5 and Deno 2.9.8 natively and in Docker Desktop's WSL2 VM (linux amd64; shaped cases with `tc` netem `delay 25ms loss 1%` on `lo`); Chrome 158.0.8127.89, Edge 158.0.4370.45 and Firefox 161.0 headless. One run at a time, 3 runs per case, each started below 20 % total CPU: 162 server and 72 page runs, all exit 0. WebKit part, 18:23–18:47: Playwright's WebKit build 2311 (playwright-core 1.61.1) in a visible window and headless through Playwright, 75 page runs, all exit 0, each started below 20 % total CPU (§9 of `RESULTS.md`). Windowed and extra part, 2026-12-04 00:33–00:51: Chrome and Edge in a focused window, Firefox in a visible one (11 page cases each), headless gzip, 50 MB/s and 1 GiB pages, and 26 native server cases (1 GiB, HTTPS, 50 MB/s, gzip, `DENO_TOKIO_EVENT_INTERVAL=1`); one run per case (V's shortened plan), each started below 20 % total CPU; 77 of 78 runs valid (Deno's HTTPS `fetch` refused the lab's CA-flagged certificate, so that case has no value); numbers printed by `tools/compare-t168b.mjs` (`compare-t168b.txt`; raw outputs `download-browser/out-t168b.tar.gz`, `download-server/out-t168b.tar.gz`; §10 of `RESULTS.md`). Rank 1. Primary measurement. Backs: every ✅[^lab-win]. [^lab-win]
- `knowledge/js-runtime/event-loop-blocking/downloads-and-the-main-thread-deep-dive.md` — the deep dive this doc was synthesized from: every table, trace and source line, with Phase 1 values on record.

## Related
- [downloads-and-the-main-thread-deep-dive.md](downloads-and-the-main-thread-deep-dive.md): deep dive B, the full evidence behind this doc.
- [measuring-event-loop-blocking-deep-dive.md](measuring-event-loop-blocking-deep-dive.md): deep dive A, on detecting and measuring blocking.
- [what-runs-on-the-event-loop-thread.md](what-runs-on-the-event-loop-thread.md): which work runs on the JavaScript thread in each runtime and browser.
- [measure-event-loop-blocking.md](measure-event-loop-blocking.md): how to measure whether an operation blocks, and for how long.
- [event-loop-lag-metrics.md](event-loop-lag-metrics.md): the meters and what they report.
- [nodejs-streams-buffers-and-io.md](../../javascript/best-practices/nodejs-streams-buffers-and-io.md): backpressure and joining chunks once (`JN-S3`).
- [nodejs-worker-threads.md](../../javascript/best-practices/nodejs-worker-threads.md): transferring buffers to workers (`JN-W3`).
- [nodejs-event-loop-and-threads.md](../../javascript/best-practices/nodejs-event-loop-and-threads.md): the libuv pool (`JN-E1`).
- [browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md): long tasks and `scheduler.yield` (`JB-R7`).
- [blocking-in-async-runtimes.md](../../concurrency/blocking-in-async-runtimes.md): the cross-language concept.
