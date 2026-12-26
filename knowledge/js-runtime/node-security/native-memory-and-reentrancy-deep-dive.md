---
schema: deep-dive/v1
topic: js-runtime/node-security
status: verified
applies-to: ["Node.js 22.x (< 22.24.0), 24.x (< 24.24.0), 26.x (< 26.15.0); lab measured on Node.js 24.22.0, 24.22.1 and 24.24.0"]
last-updated: 2026-12-25
last-verified: 2026-12-25
synthesized-into:
  - { path: js-runtime/node-security/node-q4-2026-security-matrix.md, on: 2026-12-25 }
tags: [nodejs, security, use-after-free, buffer-overflow, reentrancy, http2, brotli, tls, llhttp, libuv]
ranked-sources: true
---

# Native Memory Safety and Parser Re-entrancy Vulnerabilities in Node.js (Q4 2026)

## Summary

**TL;DR:** Three high-severity Q4 2026 Node.js security vulnerabilities break memory safety beneath JavaScript's garbage-collected boundary across distinct native subsystems: **CVE-2026-143941** (fixed December 9, 2026 in `v22.24.0` / `v24.24.0` / `v26.15.0`) is a use-after-free of an in-flight `libuv` `uv_fs_t` read request when an HTTP/2 `stream.respondWithFD()` stream is reset while a weak `FileHandle` wrapper is garbage-collected; **CVE-2026-111497** (fixed October 21, 2026 in `v22.23.4` / `v24.22.1` / `v26.12.1`; CVSS v4.0 9.2, CISA KEV) is a heap out-of-bounds write in the bundled Google Brotli decoder (`deps/brotli/c/dec/decode.c`) where an invalid block switch is misclassified as "needs more input," overflowing an 8-byte internal buffer into adjacent `BrotliDecoderState` fields and pointers; and **CVE-2026-123864** (fixed November 11, 2026 in `v22.23.5` / `v24.22.3` / `v26.13.1`; CVSS v3.0 8.1) is an HTTPS zero-length TLS write re-entrancy flaw in `TLSWrap::DoWrite()` that synchronously calls `ClearOut()` inside `llhttp`'s `on_body` callback, re-entering `llhttp_execute()` and causing a use-after-free and out-of-bounds heap read into the request body. Because all three corrupt or dereference native C/C++ memory outside V8's managed heap, JavaScript `try/catch` blocks and `'error'` listeners cannot prevent crashes, heap disclosure, or code execution on unpatched runtimes.

**Use this when:** Investigating or remediating the October, November, and December 2026 Node.js security releases; auditing native C/C++ lifetime, parser re-entrancy, or streaming decompression invariants in Node.js bindings; assessing real-world reachability of Brotli decompression through Express 5 (`body-parser`) and built-in `fetch()` (undici); or verifying runtime patch presence across Node.js `22.x`, `24.x`, and `26.x`.

**Depth:** End-to-end C, C++, and JavaScript source walkthroughs across `src/node_file.{h,cc}`, `lib/internal/http2/core.js`, `src/base_object-inl.h`, `deps/brotli/c/dec/{decode.c,state.h,state.c}`, `src/node_zlib.cc`, `deps/undici/src/lib/web/fetch/index.js`, `expressjs/body-parser`, `src/crypto/crypto_tls.{h,cc}`, `src/node_http_parser.cc`, and `lib/_http_outgoing.js`; exact vulnerable-vs-patched diffs; non-destructive diagnostic labs measured across `node:24.22.0`, `node:24.22.1`, and `node:24.24.0`; full version/CVSS/CWE matrices; and common reachability misconceptions.

## 1. Mental model

JavaScript developers rely on V8's memory safety: objects stay alive as long as references exist, array bounds are checked, and callbacks cannot corrupt C pointers. Node.js, however, bridges V8 to native C and C++ libraries (`libuv`, `brotli`, `OpenSSL`, `llhttp`, `nghttp2`) that manually manage heap ownership, fixed-size struct buffers, and single-entry state machines. Each of these three Q4 2026 vulnerabilities breaks one of those three native contracts:

1. **CVE-2026-143941 — Orphaned async work ticket (`FileHandle` / `libuv` UAF):** Think of a coat-check counter where the clerk hands your coat to a runner in the back room (`libuv` thread pool) and writes the shelf tag on a sticky note stuck only to your receipt (`FileHandle`'s JS wrapper). If you tear up your receipt and walk away (`RST_STREAM` -> `releaseFD()` -> V8 GC), the janitor sweeps up the shelf tag (`~FileHandle()` frees `FileHandleReadWrap` and its embedded `uv_fs_t`), and when the runner walks back out and tries to read the torn-up tag, the whole desk crashes (`SIGSEGV`).
   - **Concrete artifact:** In `src/node_file.h` (`v24.22.1`), `FileHandleReadWrap` held only a raw `FileHandle* file_handle_` pointer while `FileHandle` itself called `MakeWeak()` in its constructor; `v24.24.0` adds `BaseObjectPtr<FileHandle> in_flight_handle_` so V8 cannot collect the handle while `uv_fs_read` is pending on the thread pool ✅ [^1] [^4] [^5] [^6] [^7].

2. **CVE-2026-111497 — Unbounded error-to-retry loop into a tiny staging tray (Brotli OOB write):** Think of a mail-sorting machine with an 8-letter staging tray (`s->buffer.u8[8]`) right next to the dial that records how many letters are in the tray (`s->buffer_length`) and the routing levers (`ringbuffer`, `htree_command`). Whenever a parcel is unreadable only because it is incomplete, the machine puts the next byte into the tray and tries again. If a permanently malformed block-switch command is mislabeled as "incomplete — need more mail" instead of "reject," the machine keeps stuffing bytes past slot 7, overwriting the slot-counter dial (`buffer_length`) itself and then walking over the routing pointers sitting immediately after it in `BrotliDecoderStateStruct`.
   - **Concrete artifact:** In `deps/brotli/c/dec/decode.c` (`v24.22.0`), `DecodeBlockTypeAndLength()` returned `BROTLI_FALSE` when `max_block_type <= 1`, which `BROTLI_SAFE(...)` converted into `BROTLI_DECODER_NEEDS_MORE_INPUT`; `BrotliDecoderDecompressStream()` then repeatedly executed `s->buffer.u8[s->buffer_length] = **next_in; s->buffer_length++;` with only a debug-only `BROTLI_DCHECK(s->buffer_length < 8)` guard compiled out of release builds ✅ [^3] [^10] [^11] [^12].

3. **CVE-2026-123864 — Reading the next page out loud while the editor is mid-sentence (TLS-to-`llhttp` re-entrancy):** Think of a translator reading a sealed envelope (`TLSWrap::ClearOut()` decrypting TLS record 1 into buffer A) aloud to a stenographer (`llhttp_execute()`). Halfway through a sentence (`on_body`), the listener hands the translator an empty reply slip (`res.flushHeaders()` / zero-length write -> `TLSWrap::DoWrite(length == 0)`). Instead of waiting until the current envelope finishes, the translator immediately rips open the next envelope (`ClearOut()` -> `SSL_read()` decrypting TLS record 2 into a temporary heap buffer B) and forces the same stenographer to parse record 2 mid-sentence (`llhttp_execute()` re-entry). When the inner call finishes, buffer B is freed, yet the stenographer's bookmark still points into freed buffer B — so when the outer call resumes, it copies freed or unrelated heap memory into the HTTP request body.
   - **Concrete artifact:** In `src/crypto/crypto_tls.cc` (`v24.22.1`), `TLSWrap::DoWrite()` unconditionally called `ClearOut()` when `length == 0` even while `cycle_depth_ > 0`; `v24.22.3` both guards `if (cycle_depth_ == 0) ClearOut();` in `crypto_tls.cc` and adds `IsInCurrentBuffer()` + `HPE_REENTRANT_EXECUTE` span validation in `src/node_http_parser.cc` ✅ [^2] [^17] [^18] [^19] [^20].

## 2. Concept architecture

All three vulnerabilities occur at a C/C++ boundary where an asynchronous or streaming state machine crosses between V8 JavaScript execution and native memory.

### CVE-2026-143941: `respondWithFD()` ownership graph and GC race

```mermaid
flowchart TD
    Req["HTTP/2 stream handler calls stream.respondWithFD(fd)"] --> StartPipe["lib/internal/http2/core.js: startFilePipe()"]
    StartPipe --> FH["new FileHandle(fd, offset, length)<br/>C++ FileHandle ctor calls MakeWeak()"]
    StartPipe --> SP["new StreamPipe(handle, stream[kHandle])<br/>pipe.start() -> FileHandle::ReadStart()"]
    SP --> Libuv["current_read_->Dispatch(uv_fs_read, fd_, ...)<br/>uv_fs_t queued on libuv thread pool"]
    RST["Remote client sends RST_STREAM"] --> Unpipe["StreamPipe::Unpipe() -> onFileUnpipe()"]
    Unpipe -->|"respondWithFD: ownsFd == false"| Release["handle.releaseFD() (sync)<br/>No strong JS or C++ ref to FileHandle"]
    Unpipe -->|"respondWithFile: ownsFd == true"| CloseAsync["handle.close() (async CloseReq)"]
    Release -->|"v24.22.1 (vulnerable)"| GC["V8 GC collects FileHandle -> ~FileHandle()<br/>destroys current_read_ (frees uv_fs_t)"]
    GC --> UAF["libuv thread pool completes uv_fs_read<br/>dereferences freed uv_fs_t -> SIGSEGV"]
    Release -->|"v24.24.0 (patched)"| Rooted["FileHandleReadWrap::in_flight_handle_<br/>(BaseObjectPtr increases refcount -> ClearWeak)"]
    Rooted --> SafeDone["uv_fs_read callback moves in_flight_handle_ to local keep_alive<br/>FileHandle stays alive until callback exits"]
```

The critical architectural detail is how Node.js's `BaseObjectPtr<T>` interacts with V8 garbage collection: a `FileHandle` calls `MakeWeak()` in its constructor so unused file handles can be reclaimed, while constructing a strong `BaseObjectPtr<FileHandle>` calls `increase_refcount()`, clearing weakness until every strong `BaseObjectPtr` is destroyed ✅ [^6] [^9].

### CVE-2026-111497: Brotli streaming decoder state layout and reachability

```mermaid
flowchart LR
    subgraph Ingress["Untrusted Brotli entry points"]
        E5["Express 5 (body-parser >= 2.2.0)<br/>POST Content-Encoding: br"]
        Fetch["Node.js built-in fetch() (undici)<br/>Response Content-Encoding: br"]
        Direct["Direct node:zlib<br/>createBrotliDecompress / brotliDecompress*"]
    end
    Ingress --> Zlib["src/node_zlib.cc -> BrotliDecoderDecompressStream()"]
    Zlib --> Proc["ProcessCommandsInternal(safe=1)<br/>block_length[t] == 0 with num_block_types[t] == 1"]
    Proc -->|"v24.22.0"| FalseRet["DecodeBlockTypeAndLength() returns BROTLI_FALSE<br/>BROTLI_SAFE maps to NEEDS_MORE_INPUT"]
    FalseRet --> OOB["s->buffer.u8[s->buffer_length++] = **next_in<br/>Overflows 8-byte buffer into buffer_length & struct pointers"]
    Proc -->|"v24.22.1+"| ErrRet["DecodeBlockTypeAndLength() returns<br/>BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH (-17)<br/>BROTLI_SAFE_WITH_STATUS aborts decoding"]
```

In `struct BrotliDecoderStateStruct` (`deps/brotli/c/dec/state.h`), the 8-byte `buffer.u8[8]` staging array sits immediately before `brotli_reg_t buffer_length`, followed by ring-buffer dimensions, error/remaining-length counters, and raw heap pointers (`uint8_t* ringbuffer`, `uint8_t* ringbuffer_end`, `HuffmanCode* htree_command`, `const uint8_t* context_lookup`, `uint8_t* context_map_slice`, `uint8_t* dist_context_map_slice`) ✅ [^12]. Overwriting byte 8 corrupts `buffer_length` itself, turning a sequential overflow into controlled overwrites across the decoder state struct ✅ [^3] [^10] [^12].

### CVE-2026-123864: `TLSWrap::Cycle()` -> `llhttp_execute()` re-entrancy loop

```mermaid
sequenceDiagram
    participant Net as TCP Socket (2 TLS records in enc_in_)
    participant TLS as TLSWrap (cycle_depth_ = 1)
    participant Parser as HTTP Parser (src/node_http_parser.cc)
    participant JS as JS Request Handler

    Net->>TLS: OnStreamRead -> TLSWrap::Cycle() (++cycle_depth_ -> 1)
    TLS->>TLS: ClearOut() -> SSL_read() decrypts Record 1
    TLS->>Parser: EmitRead(buf1) -> Parser::OnStreamRead() -> Execute(buf1)
    Parser->>JS: on_headers_complete -> 'request' handler (calls res.flushHeaders())
    Parser->>JS: on_body(at_in_buf1) -> req 'data' listener
    JS->>TLS: Zero-length write (res.end / second flushHeaders) -> TLSWrap::DoWrite(length == 0)
    Note over TLS: v24.22.1: unconditionally calls ClearOut() while cycle_depth_ == 1!
    TLS->>TLS: Nested ClearOut() -> SSL_read() decrypts Record 2 into Malloc() buf2
    TLS->>Parser: Nested EmitRead(buf2) -> Parser::OnStreamRead() -> Execute(buf2)
    Parser-->>TLS: Inner Execute() updates llhttp span pointer into buf2; OnScopeLeave frees buf2!
    Note over Parser: Outer llhttp_execute() resumes with dangling pointer into freed buf2
    Parser->>JS: on_body() -> Buffer::Copy(env, dangling_at, len) copies freed/unrelated heap!
```

On patched runtimes (`v24.22.3+`), two independent barriers stop this sequence: `TLSWrap::DoWrite()` skips `ClearOut()` whenever `cycle_depth_ != 0` (deferring remaining decryption to the enclosing `TLSWrap::Cycle()` loop after JS returns), and `Parser::Proxy::Raw()` checks `IsInCurrentBuffer(at, length)` before every data callback, returning `HPE_USER` with `HPE_REENTRANT_EXECUTE` if a nested `Execute()` ever leaves `llhttp` pointing outside the active buffer ✅ [^18] [^20].

## 3. How it works

### 3.1 CVE-2026-143941: HTTP/2 `respondWithFD()` weak `FileHandle` UAF

When an HTTP/2 server responds with `stream.respondWithFD(fd)`, `processRespondWithFD()` in `lib/internal/http2/core.js` invokes `startFilePipe()`, which creates an internal `FileHandle` and connects it to the HTTP/2 stream handle via a native `StreamPipe` ✅ [^8]:

```js
// lib/internal/http2/core.js (v24.22.1)
function startFilePipe(self, fd, offset, length) {
  const handle = new FileHandle(fd, offset, length);
  handle.onread = onPipedFileHandleRead;
  handle.stream = self;

  const pipe = new StreamPipe(handle, self[kHandle]);
  pipe.onunpipe = onFileUnpipe;
  pipe.start();
  trackWriteState(self, 1);
}
```

In `src/node_file.cc`, the `FileHandle` constructor immediately marks its V8 persistent handle weak (`MakeWeak()`) so that unreferenced handles can be finalized by garbage collection ✅ [^6]. When `pipe.start()` calls `FileHandle::ReadStart()`, Node.js allocates or reuses a `FileHandleReadWrap` (a `ReqWrap<uv_fs_t>` subclass), stores it in `FileHandle::current_read_`, and dispatches `uv_fs_read` to the `libuv` worker thread pool ✅ [^6]. Prior to `v24.24.0`, `FileHandleReadWrap` stored only a raw pointer `FileHandle* file_handle_` and held no strong reference keeping `FileHandle` alive ✅ [^4] [^6].

The ownership gap opens when a client sends an HTTP/2 `RST_STREAM` frame while `uv_fs_read` is still executing on a `libuv` worker thread ✅ [^1]:

1. `StreamPipe` tears down and invokes `onFileUnpipe()` (`lib/internal/http2/core.js`) ✅ [^8]:
   ```js
   function onFileUnpipe() {
     const stream = this.sink[kOwner];
     if (stream.ownsFd)
       this.source.close().catch(stream.destroy.bind(stream));
     else
       this.source.releaseFD();
   }
   ```
2. For `stream.respondWithFD()`, `stream.ownsFd` is `false` (unlike `stream.respondWithFile()`, which sets `this.ownsFd = true`) ✅ [^8]. Consequently, `onFileUnpipe()` calls `this.source.releaseFD()` synchronously instead of scheduling an async `FileHandle::CloseReq`, and drops the `StreamPipe`.
3. No JavaScript variable or C++ strong pointer references the `FileHandle` anymore. Because `FileHandle` called `MakeWeak()`, V8 garbage collection is free to collect the JS wrapper and invoke `~FileHandle()` while `uv_fs_read` is still in flight ✅ [^1] [^6].
4. `~FileHandle()` destroys `BaseObjectPtr<FileHandleReadWrap> current_read_`, which runs `~FileHandleReadWrap()` and frees the embedded `uv_fs_t` struct that the `libuv` thread pool still holds a pointer to ✅ [^1] [^4] [^6].
5. When the worker thread finishes reading and posts completion back to the event loop, `libuv` dereferences the freed `uv_fs_t`, terminating the server process with `SIGSEGV` ✅ [^1].

#### Before/after patch diff (`v24.22.1` -> `v24.24.0`)

In `src/node_file.h`, `FileHandleReadWrap` gains a strong `BaseObjectPtr<FileHandle>` ✅ [^5]:

```diff
--- a/src/node_file.h (v24.22.1)
+++ b/src/node_file.h (v24.24.0)
@@ -316,6 +320,10 @@ class FileHandleReadWrap final : public ReqWrap<uv_fs_t> {
  private:
   FileHandle* file_handle_;
+  // Keeps the FileHandle alive while the read is in the thread pool. Without
+  // it the handle can be garbage collected mid-read, which frees this wrap
+  // (and the uv_fs_t libuv still references) through FileHandle::current_read_.
+  BaseObjectPtr<FileHandle> in_flight_handle_;
   uv_buf_t buffer_;
```

In `src/node_file.cc`, `FileHandle::ReadStart()` roots `this` into `in_flight_handle_` before `Dispatch(uv_fs_read, ...)` and moves it into a stack-local `keep_alive` inside the completion callback so the `FileHandle` remains strongly rooted until after the callback returns ✅ [^7] [^9]:

```diff
--- a/src/node_file.cc (v24.22.1)
+++ b/src/node_file.cc (v24.24.0)
@@ -622,12 +623,17 @@ int FileHandle::ReadStart() {
   current_read_ = std::move(read_wrap);
+  current_read_->in_flight_handle_.reset(this);
   FS_ASYNC_TRACE_BEGIN0(UV_FS_READ, current_read_.get())
   current_read_->Dispatch(
       uv_fs_read, fd_, &current_read_->buffer_, 1, read_offset_,
       uv_fs_callback_t{[](uv_fs_t* req) {
         FileHandle* handle;
+        // Keep the handle alive until this callback is done, even if nothing
+        // else references it anymore.
+        BaseObjectPtr<FileHandle> keep_alive;
         {
           FileHandleReadWrap* req_wrap = FileHandleReadWrap::from_req(req);
+          keep_alive = std::move(req_wrap->in_flight_handle_);
           FS_ASYNC_TRACE_END1(
               req->fs_type, req_wrap, "result", static_cast<int>(req->result))
           handle = req_wrap->file_handle_;
```

### 3.2 CVE-2026-111497: Bundled Brotli decoder invalid block-switch OOB write

In Google's Brotli decoder (`deps/brotli/c/dec/state.c` and `decode.c`), each compressed metablock tracks three independent block-type streams: literals (`tree_type = 0`), insert-and-copy commands (`tree_type = 1`), and distances (`tree_type = 2`) ✅ [^10] [^13]. At metablock start (`BrotliDecoderStateMetablockBegin`), `num_block_types[0..2]` are initialized to `1` and `block_length[0..2]` are initialized to `BROTLI_BLOCK_SIZE_CAP` (`1U << 24` = 16,777,216) ✅ [^12] [^13]. When a metablock declares only one block type for a stream (`num_block_types[t] == 1`), no block-type or block-length Huffman trees exist for `t`, and a valid stream must never exhaust `block_length[t]` and trigger a block switch ✅ [^10] [^11].

In vulnerable Brotli (`1.0.3`–`1.0.9`, `1.1.0`, `1.2.0`, bundled in Node.js `< 22.23.4`, `< 24.22.1`, `< 26.12.1`), a malformed stream can cause `s->block_length[t]` to reach `0` while `s->num_block_types[t] <= 1`, invoking `DecodeLiteralBlockSwitch`, `DecodeCommandBlockSwitch`, or `DecodeDistanceBlockSwitch` in safe streaming mode (`safe = 1`) ✅ [^3] [^10] [^25]. Two defects then combine (CWE-252 + CWE-787) ✅ [^25]:

1. **Error misclassification (`DecodeBlockTypeAndLength` + `BROTLI_SAFE`):** `DecodeBlockTypeAndLength()` returned a boolean `BROTLI_FALSE` both for genuine end-of-input (`!SafeReadSymbol` / `!SafeReadBlockLength`) and for the impossible format error `if (max_block_type <= 1) return BROTLI_FALSE;` ✅ [^10]. All three callers invoked it through the `BROTLI_SAFE(METHOD)` macro, which treats any `BROTLI_FALSE` return in safe mode as `result = BROTLI_DECODER_NEEDS_MORE_INPUT; goto saveStateAndReturn;` ✅ [^10].
2. **Unchecked staging-buffer growth (`BrotliDecoderDecompressStream`):** Brotli's streaming loop assumes that `BROTLI_DECODER_NEEDS_MORE_INPUT` can always be resolved within at most 64 bits (8 bytes), so it maintains an 8-byte internal staging union `s->buffer.u8[8]` in `BrotliDecoderStateStruct` ✅ [^12]. When the decoder is already reading from `s->buffer` (`s->buffer_length != 0`) and receives `BROTLI_DECODER_NEEDS_MORE_INPUT` while `*available_in != 0`, it appends one more byte from the attacker's input stream and retries ✅ [^10]:
   ```c
   // deps/brotli/c/dec/decode.c (v24.22.0)
   } else if (*available_in != 0) {
     result = BROTLI_DECODER_SUCCESS;
     BROTLI_DCHECK(s->buffer_length < 8);
     s->buffer.u8[s->buffer_length] = **next_in;
     s->buffer_length++;
     BrotliBitReaderSetInput(br, &s->buffer.u8[0], s->buffer_length);
     (*next_in)++;
     (*available_in)--;
     continue;
   }
   ```
   Because `BROTLI_DCHECK` is a debug-only assertion compiled out of release builds, and because the invalid block switch returns `BROTLI_DECODER_NEEDS_MORE_INPUT` on every retry regardless of how many bytes are buffered, the loop never terminates until `*available_in` is exhausted — writing attacker-controlled bytes past `s->buffer.u8[7]` straight into `s->buffer_length` (immediately adjacent at offset +8) and then across the subsequent fields and heap pointers of `BrotliDecoderStateStruct` ✅ [^3] [^10] [^12].

#### Before/after patch diff (`v24.22.0` -> `v24.22.1`)

The patch introduces a dedicated format error code `BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH = -17` (taking the previously reserved `-17` slot in `deps/brotli/c/include/brotli/decode.h` and exported as `zlib.constants.BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH` in `src/node_zlib.cc`), changes `DecodeBlockTypeAndLength()` and its wrappers to return `BrotliDecoderErrorCode`, and replaces `BROTLI_SAFE` with `BROTLI_SAFE_WITH_STATUS` at all three block-switch call sites ✅ [^11] [^14] [^15]:

```diff
--- a/deps/brotli/c/dec/decode.c (v24.22.0)
+++ b/deps/brotli/c/dec/decode.c (v24.22.1)
@@ -1180,7 +1180,7 @@ static BrotliDecoderErrorCode DecodeContextMap(...)
-static BROTLI_INLINE BROTLI_BOOL DecodeBlockTypeAndLength(
+static BROTLI_INLINE BrotliDecoderErrorCode DecodeBlockTypeAndLength(
     int safe, BrotliDecoderState* s, int tree_type) {
   ...
   if (max_block_type <= 1) {
-    return BROTLI_FALSE;
+    return BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH;
   }
   ...
-    if (!SafeReadSymbol(type_tree, br, &block_type)) return BROTLI_FALSE;
+    if (!SafeReadSymbol(type_tree, br, &block_type)) {
+      return BROTLI_DECODER_NEEDS_MORE_INPUT;
+    }
     if (!SafeReadBlockLength(s, &s->block_length[tree_type], len_tree, br)) {
       s->substate_read_block_length = BROTLI_STATE_READ_BLOCK_LENGTH_NONE;
       BrotliBitReaderRestoreState(br, &memento);
-      return BROTLI_FALSE;
+      return BROTLI_DECODER_NEEDS_MORE_INPUT;
     }
   ...
-  return BROTLI_TRUE;
+  return BROTLI_DECODER_SUCCESS;
 }
```

```diff
--- a/deps/brotli/c/dec/decode.c (v24.22.0)
+++ b/deps/brotli/c/dec/decode.c (v24.22.1)
+#define BROTLI_SAFE_WITH_STATUS(METHOD)         \
+  {                                             \
+    BrotliDecoderErrorCode status;              \
+    if (safe) {                                 \
+      status = Safe##METHOD;                    \
+    } else {                                    \
+      status = METHOD;                          \
+    }                                           \
+    if (status != BROTLI_DECODER_SUCCESS) {     \
+      result = status;                          \
+      goto saveStateAndReturn;                  \
+    }                                           \
+  }
```

Each of the three block-switch invocations (`CommandBegin` for `DecodeCommandBlockSwitch`, `CommandPostDecodeLiterals` for `DecodeDistanceBlockSwitch`, and `NextLiteralBlock` for `DecodeLiteralBlockSwitch`) now uses `BROTLI_SAFE_WITH_STATUS(...)` so `BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH` immediately aborts the stream as a permanent error instead of growing `s->buffer` ✅ [^11].

### 3.3 CVE-2026-123864: HTTPS zero-length TLS write re-entrancy into `llhttp_execute()`

In `src/crypto/crypto_tls.cc`, inbound TLS bytes are processed inside `TLSWrap::Cycle()`, which tracks recursion with `cycle_depth_` (`if (++cycle_depth_ > 1) return;`) and calls `ClearIn()`, `ClearOut()`, `ClearIn()`, `FlushPendingShutdown()`, and `EncOut()` ✅ [^18]. Inside `ClearOut()`, a `for (;;)` loop calls `SSL_read()` to decrypt cleartext chunks and passes each chunk to the active `StreamListener` via `EmitRead(avail, buf)` ✅ [^17]. For an HTTPS server, that listener is the HTTP `Parser` in `src/node_http_parser.cc` ✅ [^19].

Look at how `Parser::OnStreamAlloc()` and `Parser::OnStreamRead()` manage read buffers in `src/node_http_parser.cc` ✅ [^19]:

```cpp
// src/node_http_parser.cc (v24.22.1)
uv_buf_t OnStreamAlloc(size_t suggested_size) override {
  if (binding_data_->parser_buffer_in_use)
    return uv_buf_init(Malloc(suggested_size), suggested_size);
  binding_data_->parser_buffer_in_use = true;
  if (binding_data_->parser_buffer.empty())
    binding_data_->parser_buffer.resize(kAllocBufferSize);
  return uv_buf_init(binding_data_->parser_buffer.data(), kAllocBufferSize);
}
```

When an outer `OnStreamRead()` is executing `llhttp_execute(&parser_, buf1, len1)`:
1. `binding_data_->parser_buffer_in_use` is `true` (holding `buf1`), and `TLSWrap::cycle_depth_` is `1` ✅ [^18] [^19].
2. `llhttp_execute()` invokes `Parser::on_body(at, length)`, which synchronously calls JavaScript (`MakeCallback(kOnBody)`) ✅ [^19].
3. If JavaScript running inside that `on_body` callback issues a zero-length write to the `TLSSocket` — reachable through `OutgoingMessage` paths that invoke `this._send('')`, such as `res.flushHeaders()` followed by `res.end(chunk)` or a second `res.flushHeaders()` (`lib/_http_outgoing.js`) — execution enters `TLSWrap::DoWrite()` with `length == 0` ✅ [^2] [^17] [^21].
4. In `v24.22.1`, `TLSWrap::DoWrite()` had a special case for `length == 0` intended to pump pending handshake traffic: it called `ClearOut()` **directly**, bypassing `TLSWrap::Cycle()`'s `cycle_depth_` recursion guard ✅ [^2] [^17].
5. Because `enc_in_` already holds the next TLS record sent by the client, the nested `ClearOut()` calls `SSL_read()`, allocates a **second, heap-allocated `Malloc()` buffer (`buf2`)** (since `parser_buffer_in_use` is already `true`), and synchronously re-enters `Parser::OnStreamRead()` -> `Parser::Execute(buf2, len2)` -> `llhttp_execute(&parser_, buf2, len2)` on the **same `llhttp_t` parser instance** ✅ [^2] [^17] [^19].
6. When the nested `OnStreamRead()` exits, its `OnScopeLeave` lambda executes `free(buf2)` ✅ [^19]. Yet `llhttp`'s internal span state (`span_pos0`) was overwritten during the nested execution to point into `buf2`. When control returns to the outer `llhttp_execute()`, `llhttp` flushes the span and calls `Parser::on_body(at, length)` using that dangling pointer into freed `buf2` (and computing a bogus length against `buf1`), causing `Buffer::Copy(env, at, length)` to copy freed or adjacent heap memory — potentially containing other connections' requests or TLS private keys — straight into the JavaScript `req` body stream ✅ [^2] [^19] [^20].

#### Before/after patch diff (`v24.22.1` -> `v24.22.3`)

The November 11, 2026 release fixed the bug at **both** layers — preventing the re-entrant `ClearOut()` in `src/crypto/crypto_tls.cc` and hardening `src/node_http_parser.cc` against any future re-entrant `Execute()` ✅ [^18] [^20]:

```diff
--- a/src/crypto/crypto_tls.cc (v24.22.1)
+++ b/src/crypto/crypto_tls.cc (v24.22.3)
@@ -1145,7 +1219,11 @@ int TLSWrap::DoWrite(WriteWrap* w,
   if (length == 0) {
     Debug(this, "Empty write");
-    ClearOut();
+    // When the write comes from JS running inside Cycle(), for example from a
+    // stream listener in ClearOut(), the cycle reads and encrypts any pending
+    // data once that JS returns. Reading here would hand the next record to
+    // the listener while it is still processing the current one.
+    if (cycle_depth_ == 0) ClearOut();
     if (BIO_pending(enc_out_) == 0) {
```

```diff
--- a/src/node_http_parser.cc (v24.22.1)
+++ b/src/node_http_parser.cc (v24.22.3)
@@ -870,8 +877,13 @@ class Parser : public AsyncWrap, public StreamListener {
   Local<Value> Execute(const char* data, size_t len) {
     EscapableHandleScope scope(env()->isolate());

+    // A callback can run JS that executes the parser again, for example by
+    // pushing data into the socket synchronously. Restore the caller's buffer
+    // afterwards so that its own callbacks are checked against it.
+    const char* const outer_data = current_buffer_data_;
+    const size_t outer_len = current_buffer_len_;
     current_buffer_len_ = len;
     current_buffer_data_ = data;
@@ -901,8 +913,8 @@ class Parser : public AsyncWrap, public StreamListener {
-    current_buffer_len_ = 0;
-    current_buffer_data_ = nullptr;
+    current_buffer_len_ = outer_len;
+    current_buffer_data_ = outer_data;
```

```diff
--- a/src/node_http_parser.cc (v24.22.1)
+++ b/src/node_http_parser.cc (v24.22.3)
@@ -1134,12 +1141,31 @@ class Parser : public AsyncWrap, public StreamListener {
     static int Raw(llhttp_t* p, Args ... args) {
       Parser* parser = ContainerOf(&Parser::parser_, p);
       if (parser->is_being_freed_) {
         return 0;
       }
+      if (!parser->IsInCurrentBuffer(args...)) {
+        llhttp_set_error_reason(
+            p, "HPE_REENTRANT_EXECUTE:Parser re-entered in the middle of data");
+        return HPE_USER;
+      }
       int rv = (parser->*Member)(std::forward<Args>(args)...);
       ...
     }
   };

+  bool IsInCurrentBuffer() const {
+    return true;
+  }
+  bool IsInCurrentBuffer(const char* at, size_t length) const {
+    const uintptr_t begin = reinterpret_cast<uintptr_t>(current_buffer_data_);
+    const uintptr_t pos = reinterpret_cast<uintptr_t>(at);
+    return pos >= begin && pos - begin <= current_buffer_len_ &&
+           length <= current_buffer_len_ - (pos - begin);
+  }
```

## 4. Worked examples

All three labs below were executed in isolated Linux containers (`node:24.22.0-bookworm-slim`, `node:24.22.1-bookworm-slim`, and `node:24.24.0-bookworm-slim`) as non-destructive diagnostic verifications (no memory-corruption payloads or crash triggers against unpatched builds).

### Lab 1: CVE-2026-111497 patch marker, `fetch()` Brotli reachability, and async error semantics

**Goal:** Verify runtime detection of the `BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH` fix between `v24.22.0` and `v24.22.1`, measure whether built-in `fetch()` (undici) decompresses `Content-Encoding: br` even when `br` was not advertised in `Accept-Encoding`, and confirm that `try/catch` does not catch streaming decompression errors.

**Command:**

```powershell
foreach ($tag in @("24.22.0-bookworm-slim", "24.22.1-bookworm-slim", "24.24.0-bookworm-slim")) {
  docker run --rm -v "${labDir}:/labs:ro" "node:$tag" node /labs/lab1-brotli-audit.mjs
}
```

**Observed output (exit code `0` on all three images):**

```text
--- node:24.22.0-bookworm-slim ---
{"node":"v24.22.0","brotliBlockSwitchConstant":null,"patchedForCve2026111497":false}
fetch-reachability: {"requests":[{"path":"/default","acceptEncoding":"gzip, deflate"},{"path":"/identity","acceptEncoding":"identity"}],"defaultDecoded":{"ok":true,"encoding":"br","note":"valid brotli payload"},"identityDecoded":{"ok":true,"encoding":"br","note":"valid brotli payload"}}
benign-invalid-brotli: {"syncThrew":false,"errInfo":{"code":"Z_BUF_ERROR","errno":-5,"message":"unexpected end of file"}}

--- node:24.22.1-bookworm-slim ---
{"node":"v24.22.1","brotliBlockSwitchConstant":-17,"patchedForCve2026111497":true}
fetch-reachability: {"requests":[{"path":"/default","acceptEncoding":"gzip, deflate"},{"path":"/identity","acceptEncoding":"identity"}],"defaultDecoded":{"ok":true,"encoding":"br","note":"valid brotli payload"},"identityDecoded":{"ok":true,"encoding":"br","note":"valid brotli payload"}}
benign-invalid-brotli: {"syncThrew":false,"errInfo":{"code":"Z_BUF_ERROR","errno":-5,"message":"unexpected end of file"}}

--- node:24.24.0-bookworm-slim ---
{"node":"v24.24.0","brotliBlockSwitchConstant":-17,"patchedForCve2026111497":true}
...
```

**Takeaways verified by Lab 1:**
- `zlib.constants.BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH` is absent (`undefined`) on `v24.22.0` and equals `-17` on `v24.22.1` and `v24.24.0`, matching `src/node_zlib.cc` and `deps/brotli/c/include/brotli/decode.h` ✅ [^14] [^15].
- Even over cleartext `http://` (where undici sends `accept-encoding: gzip, deflate`) and even when the caller explicitly passes `headers: { 'accept-encoding': 'identity' }`, `fetch()` unconditionally pipes any `Content-Encoding: br` response through `zlib.createBrotliDecompress()` ✅ [^16].
- A `try/catch` around `dec.write(...)` did not catch the benign malformed-stream failure (`syncThrew: false`); the error arrived asynchronously on the `'error'` event (`Z_BUF_ERROR`, `errno: -5`).

### Lab 2: CVE-2026-123864 zero-length native `TLSWrap` write trace and parser guard check

**Goal:** Instrument `res.socket._handle` (`TLSWrap` vs `TCPWrap`) to observe which `OutgoingMessage` call sequences emit `totalBytes: 0` directly to the native `TLSWrap::DoWrite()` path, and verify the presence of `HPE_REENTRANT_EXECUTE` in the Node.js binary across `v24.22.1` (vulnerable) vs `v24.24.0` (patched).

**Command:**

```powershell
foreach ($tag in @("24.22.1-bookworm-slim", "24.24.0-bookworm-slim")) {
  docker run --rm -v "${labDir}:/labs:ro" "node:$tag" node /labs/lab2-https-tls-audit.mjs
}
```

**Observed output (exit code `0` on both images):**

```json
// node:24.22.1-bookworm-slim (excerpt)
{
  "node": "v24.22.1",
  "hasHpeReentrantExecuteGuardInBinary": false,
  "results": [
    {
      "label": "https", "mode": "no-content-204",
      "resp": { "status": 204, "body": "" },
      "nativeWrites": [
        { "phase": "flushHeaders", "method": "writeUtf8String", "totalBytes": 111 },
        { "phase": "end", "method": "writeLatin1String", "totalBytes": 0 }
      ]
    },
    {
      "label": "https", "mode": "double-flush",
      "resp": { "status": 200, "body": "" },
      "nativeWrites": [
        { "phase": "flushHeaders", "method": "writeUtf8String", "totalBytes": 131 },
        { "phase": "flushHeaders-second", "method": "writeUtf8String", "totalBytes": 0 },
        { "phase": "end", "method": "writeLatin1String", "totalBytes": 5 }
      ]
    },
    {
      "label": "http", "mode": "no-content-204",
      "resp": { "status": 204, "body": "" },
      "nativeWrites": [
        { "phase": "flushHeaders", "method": "writeUtf8String", "totalBytes": 111 }
      ]
    }
  ]
}
```

On `node:24.24.0-bookworm-slim`, `hasHpeReentrantExecuteGuardInBinary` flips from `false` to `true`, confirming the `src/node_http_parser.cc` `HPE_REENTRANT_EXECUTE` guard compiled into the runtime ✅ [^20]. Moreover, `no-content-204` (`res.statusCode = 204; res.flushHeaders(); res.end('ok')`) and `double-flush` both drove `totalBytes: 0` calls directly into `TLSSocket._handle` (`writeLatin1String` / `writeUtf8String` -> `TLSWrap::DoWrite(length == 0)`), whereas cleartext `node:http` uses `TCPWrap` directly without `TLSWrap` or `ClearOut()` ✅ [^2] [^17] [^21].

### Lab 3: CVE-2026-143941 HTTP/2 `respondWithFD()` vs `respondWithFile()` ownership and patched cancellation

**Goal:** Confirm the `stream.ownsFd` ownership split (`false` for `respondWithFD()`, `true` for `respondWithFile()`) on both `v24.22.1` and `v24.24.0`, and verify on patched `v24.24.0` that 20 consecutive `RST_STREAM` (`NGHTTP2_CANCEL = 8`) cancellations of a 256 KiB `respondWithFD()` transfer with forced garbage collection (`--expose-gc`) complete cleanly with exit code `0`.

**Command:**

```powershell
docker run --rm -v "${labDir}:/labs:ro" node:24.22.1-bookworm-slim node /labs/lab3-http2-fd-audit.mjs
docker run --rm -v "${labDir}:/labs:ro" node:24.24.0-bookworm-slim node --expose-gc /labs/lab3-http2-fd-audit.mjs --test-cancel
```

**Observed output (exit code `0` on both runs):**

```json
// node:24.24.0-bookworm-slim (--expose-gc --test-cancel)
{
  "node": "v24.24.0",
  "serverLog": [
    { "route": "/fd", "ownsFd": false },
    { "route": "/file", "ownsFd": true },
    { "route": "/fd-cancel", "ownsFd": false }
  ],
  "downloads": {
    "fd": { "route": "/fd", "bytes": 262144 },
    "file": { "route": "/file", "bytes": 262144 }
  },
  "cancelVerification": {
    "iterations": 20,
    "rstCode": 8,
    "survivedWithGc": true
  }
}
```

On `v24.22.1`, baseline downloads also confirm `ownsFd: false` on `/fd` versus `ownsFd: true` on `/file`, matching `lib/internal/http2/core.js`'s `onFileUnpipe()` branch (`releaseFD()` vs `close()`) ✅ [^8]. On `v24.24.0`, `FileHandleReadWrap::in_flight_handle_` keeps every `FileHandle` strongly rooted across all 20 forced-GC cancellations without crashing ✅ [^5] [^7].

## 5. Reference & invariants

### Vulnerability and release matrix

| CVE | Release Date | Node.js Severity | CVE CVSS / CWE | Affected Node.js Lines | Fixed Node.js Versions | Root-Cause Files |
|---|---|---|---|---|---|---|
| **CVE-2026-111497** ✅ [^3] [^25] | 2026-10-21 | High | CVSS v4.0 **9.2** Critical; CWE-787, CWE-252; **CISA KEV** (2026-10-27) | `22.x < 22.23.4`, `24.x < 24.22.1`, `26.x < 26.12.1` (upstream Brotli `1.0.3–1.0.9`, `1.1.0`, `1.2.0`) | `v22.23.4`, `v24.22.1`, `v26.12.1` | `deps/brotli/c/dec/decode.c`, `deps/brotli/c/include/brotli/decode.h`, `src/node_zlib.cc` ✅ [^10] [^11] [^14] [^15] |
| **CVE-2026-123864** ✅ [^2] [^26] | 2026-11-11 | High | CVSS v3.0 **8.1** High; CWE-416 | `22.x < 22.23.5`, `24.x < 24.22.3`, `26.x < 26.13.1` | `v22.23.5`, `v24.22.3`, `v26.13.1` | `src/crypto/crypto_tls.cc`, `src/node_http_parser.cc` ✅ [^17] [^18] [^19] [^20] |
| **CVE-2026-143941** ✅ [^1] [^27] | 2026-12-09 | High | CVSS v3.0 **7.5** High; CWE-416 | `22.x < 22.24.0`, `24.x < 24.24.0`, `26.x < 26.15.0` | `v22.24.0`, `v24.24.0`, `v26.15.0` | `src/node_file.h`, `src/node_file.cc` ✅ [^4] [^5] [^6] [^7] |

*Note:* Upgrading to **`v22.24.0+`**, **`v24.24.0+`**, or **`v26.15.0+`** remediates all three vulnerabilities together ✅ [^1] [^2] [^3].

### Attack preconditions and exposure scope

| CVE | Remote & Unauthenticated? | Transport Scope | Application Preconditions | Primary Impact |
|---|---|---|---|---|
| **CVE-2026-143941** ✅ [^1] | Yes | HTTP/2 over TLS and cleartext (`h2c`), default settings | Server serves responses via `stream.respondWithFD()` | Process crash (`SIGSEGV`, remote DoS) |
| **CVE-2026-111497** ✅ [^3] [^16] [^22] | Yes | Any transport feeding untrusted Brotli bytes to `node:zlib` | Any server/client decompressing attacker-controlled Brotli (`node:zlib`, Express 5 `body-parser >= 2.2.0` with default `inflate: true`, or `fetch()` / undici receiving `Content-Encoding: br`) | Heap corruption, crash, memory disclosure, or RCE |
| **CVE-2026-123864** ✅ [^2] | Yes | `node:https` only (cleartext `node:http` is **not** affected) | Handler calls `res.flushHeaders()` before request body ends and later calls `res.end()` with a non-empty chunk; reading leaked bytes requires an endpoint that echoes or stores request body data | Cross-connection heap memory disclosure (other users' requests, TLS private keys) and UAF |

### Core native C/C++ invariants enforced by the patches

1. **Async thread-pool rooting invariant (`src/node_file.{h,cc}`):** Any weak `BaseObject` (such as `FileHandle`, which calls `MakeWeak()`) that owns a `ReqWrap<uv_fs_t>` dispatched to `libuv` MUST be strongly rooted via `BaseObjectPtr<T>` for the entire lifetime of the in-flight request — from before `Dispatch()` until after the `uv_fs_cb` callback finishes accessing the handle ✅ [^5] [^7] [^9].
2. **Error-vs-retry separation invariant (`deps/brotli/c/dec/decode.c`):** A streaming parser backed by a fixed-size internal staging buffer (`s->buffer.u8[8]`) MUST NEVER collapse a permanent format error (`max_block_type <= 1`) into a retriable "needs more input" status (`BROTLI_DECODER_NEEDS_MORE_INPUT`), and bounds assumptions (`s->buffer_length < 8`) MUST NOT rely solely on debug-only assertions (`BROTLI_DCHECK`) ✅ [^10] [^11] [^12].
3. **Single-entry stream cycle and parser span invariant (`src/crypto/crypto_tls.cc`, `src/node_http_parser.cc`):** `TLSWrap::DoWrite(length == 0)` MUST NOT invoke `ClearOut()` when `cycle_depth_ > 0` (already inside `TLSWrap::Cycle()`), and every `llhttp` data callback in `Parser::Proxy::Raw()` MUST verify `IsInCurrentBuffer(at, length)` against the saved `current_buffer_data_` / `current_buffer_len_` of the currently executing `Execute()` frame ✅ [^18] [^20].

## 6. Trade-offs, pitfalls & misconceptions

- **Misconception: "Wrapping decompression, HTTP/2 handlers, or HTTPS handlers in `try/catch` or `process.on('uncaughtException')` protects against these vulnerabilities."**
  False. All three bugs occur in native C/C++ memory below V8. `SIGSEGV` from a freed `uv_fs_t` (CVE-2026-143941) terminates the OS process immediately without throwing a JS exception; Brotli's OOB write (CVE-2026-111497) corrupts `BrotliDecoderStateStruct` on the native heap before any JS callback runs; and TLS-to-`llhttp` re-entrancy (CVE-2026-123864) silently hands a valid JS `Buffer` containing leaked heap bytes to `req`'s `'data'` handler with no error thrown at all. Even for benign invalid Brotli streams, Lab 1 confirms that `createBrotliDecompress()` reports errors asynchronously via `'error'` events (`syncThrew: false`), not synchronous exceptions.

- **Nuance on Express `express.json()` and `Content-Encoding: br` reachability (Express 5 vs Express 4):**
  A common over-generalization is that "every Express app using `express.json()` is automatically exposed to CVE-2026-111497." Source verification shows a sharp version split:
  - **Express 5 (`express@5.1.0+`, which depends on `body-parser: ^2.2.0`):** **Exposed by default.** `body-parser@2.2.0`'s `lib/read.js` explicitly handles `case 'br': return zlib.createBrotliDecompress()` whenever `inflate` is left at its default (`true`) ✅ [^22] [^24]. Passing `{ inflate: false }` to `express.json()` / `bodyParser.json()` rejects compressed request bodies with HTTP `415` before reaching `node:zlib` ✅ [^22].
  - **Express 4 (`body-parser@1.20.x`):** **Not exposed via `body-parser` alone.** `body-parser@1.20.3`'s `lib/read.js` `switch (encoding)` handles only `'deflate'`, `'gzip'`, and `'identity'`, rejecting `'br'` with HTTP `415 unsupported content encoding "br"` ✅ [^23]. Express 4 apps are still exposed if they call `fetch()`, `node:zlib`, or third-party middleware that invokes `zlib.createBrotliDecompress()`.

- **Pitfall: Assuming `fetch()` only decompresses Brotli on HTTPS or when `Accept-Encoding: br` is sent.**
  In Node.js's bundled `undici` (`deps/undici/src/lib/web/fetch/index.js`), `fetch()` automatically sends `Accept-Encoding: br, gzip, deflate` for `https:` URLs and `Accept-Encoding: gzip, deflate` for `http:` URLs ✅ [^16]. However, the response-decoding path checks only the server's `Content-Encoding` response header and invokes `zlib.createBrotliDecompress()` for `br` unconditionally ✅ [^16]. As Lab 1 demonstrates, even `fetch('http://...', { headers: { 'accept-encoding': 'identity' } })` still feeds a server's `Content-Encoding: br` body into `node:zlib`. Any Node.js service that calls `fetch()` on untrusted, user-supplied, or redirect-followed URLs (webhooks, link previews, SSRF-adjacent fetches, OAuth/JWKS discovery) is therefore a client-side attack surface for CVE-2026-111497 on unpatched runtimes.

- **Pitfall: Confusing `stream.respondWithFile()` and `stream.respondWithFD()` across the Nov vs Dec 2026 HTTP/2 CVEs.**
  In `CVE-2026-143941` (December 9, 2026), `stream.respondWithFD()` is specifically highlighted because `stream.ownsFd` is `false`, causing `onFileUnpipe()` to call synchronous `releaseFD()` and drop the `FileHandle` immediately on `RST_STREAM` ✅ [^1] [^8]. However, **both** `respondWithFile()` and `respondWithFD()` were separately affected by two earlier November 11, 2026 HTTP/2 vulnerabilities — `CVE-2026-123874` (`Http2Stream` UAF on reset during pending write) and `CVE-2026-123875` (`StreamPipe` NULL dereference on cancel) ✅ [^2]. Applications using either API must be on `v22.24.0+` / `v24.24.0+` / `v26.15.0+`.

- **Temporary architectural mitigations when an immediate Node.js upgrade is delayed:**
  - *For CVE-2026-123864:* Terminating TLS at a reverse proxy or load balancer (such as nginx, Envoy, or a cloud ALB) and running Node.js over cleartext `node:http` on loopback removes `TLSWrap` from the request path completely, neutralizing the `TLSWrap::DoWrite()` -> `ClearOut()` re-entrancy vector ✅ [^2].
  - *For CVE-2026-111497:* Reject inbound `Content-Encoding: br` at the edge proxy or pass `{ inflate: false }` to Express 5 / `body-parser` JSON/urlencoded/text/raw parsers ✅ [^22]; for outbound `fetch()`, proxy or strip `Content-Encoding: br` at an egress gateway until Node.js is upgraded to `v22.23.4+` / `v24.22.1+` / `v26.12.1+`.
  - *For CVE-2026-143941:* Avoid `stream.respondWithFD()` (or terminate HTTP/2 at a reverse proxy speaking HTTP/1.1 to Node.js) until Node.js is upgraded to `v22.24.0+` / `v24.24.0+` / `v26.15.0+`.

## References

- [Wednesday, December 9, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: CVE-2026-143941 advisory details, mechanism, affected lines, and fixed versions (`v22.24.0`, `v24.24.0`, `v26.15.0`). [^1]
- [Wednesday, November 11, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: CVE-2026-123864 advisory details, preconditions, cleartext `node:http` non-impact, fixed versions (`v22.23.5`, `v24.22.3`, `v26.13.1`), and related HTTP/2 CVEs CVE-2026-123874 and CVE-2026-123875. [^2]
- [Wednesday, October 21, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: CVE-2026-111497 advisory details, Brotli 8-byte buffer overflow summary, affected lines, and fixed versions (`v22.23.4`, `v24.22.1`, `v26.12.1`). [^3]
- [Node.js `src/node_file.h` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_file.h) — Node.js Project, 2026. Rank 1. Backs: Vulnerable `FileHandleReadWrap` storing only raw `FileHandle* file_handle_`. [^4]
- [Node.js `src/node_file.h` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/src/node_file.h) — Node.js Project, 2026. Rank 1. Backs: Patched `FileHandleReadWrap::in_flight_handle_` (`BaseObjectPtr<FileHandle>`). [^5]
- [Node.js `src/node_file.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_file.cc) — Node.js Project, 2026. Rank 1. Backs: `FileHandle` constructor calling `MakeWeak()`, `~FileHandle()`, and vulnerable `FileHandle::ReadStart()` dispatching `uv_fs_read`. [^6]
- [Node.js `src/node_file.cc` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/src/node_file.cc) — Node.js Project, 2026. Rank 1. Backs: Patched `FileHandle::ReadStart()` rooting `in_flight_handle_` and moving it to `keep_alive` in the `uv_fs_read` callback. [^7]
- [Node.js `lib/internal/http2/core.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/http2/core.js) — Node.js Project, 2026. Rank 1. Backs: `startFilePipe()`, `onFileUnpipe()` (`ownsFd` check calling `close()` vs `releaseFD()`), and `respondWithFD()` vs `respondWithFile()`. [^8]
- [Node.js `src/base_object-inl.h` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/base_object-inl.h) — Node.js Project, 2026. Rank 1. Backs: `BaseObjectPtrImpl` incrementing/decrementing strong refcount to keep weak `BaseObject` instances rooted against V8 GC. [^9]
- [Node.js `deps/brotli/c/dec/decode.c` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/deps/brotli/c/dec/decode.c) — Google Brotli / Node.js, 2026. Rank 1. Backs: Vulnerable `DecodeBlockTypeAndLength()` returning `BROTLI_FALSE`, `BROTLI_SAFE` mapping to `BROTLI_DECODER_NEEDS_MORE_INPUT`, and `BrotliDecoderDecompressStream()` `s->buffer.u8[s->buffer_length++]` loop. [^10]
- [Node.js `deps/brotli/c/dec/decode.c` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/brotli/c/dec/decode.c) — Google Brotli / Node.js, 2026. Rank 1. Backs: Patched `DecodeBlockTypeAndLength()` returning `BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH` and `BROTLI_SAFE_WITH_STATUS` at all three block-switch call sites. [^11]
- [Node.js `deps/brotli/c/dec/state.h` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/deps/brotli/c/dec/state.h) — Google Brotli / Node.js, 2026. Rank 1. Backs: `BrotliDecoderStateStruct` memory layout (`buffer.u8[8]` immediately preceding `buffer_length`, ring-buffer fields, and heap pointers) and `BROTLI_BLOCK_SIZE_CAP`. [^12]
- [Node.js `deps/brotli/c/dec/state.c` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/deps/brotli/c/dec/state.c) — Google Brotli / Node.js, 2026. Rank 1. Backs: `BrotliDecoderStateMetablockBegin()` initializing `num_block_types[0..2] = 1` and `block_length[0..2] = BROTLI_BLOCK_SIZE_CAP`. [^13]
- [Node.js `deps/brotli/c/include/brotli/decode.h` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/brotli/c/include/brotli/decode.h) — Google Brotli / Node.js, 2026. Rank 1. Backs: `BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH` assigned error code `-17`. [^14]
- [Node.js `src/node_zlib.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_zlib.cc) — Node.js Project, 2026. Rank 1. Backs: `NODE_DEFINE_CONSTANT(target, BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH)` exposed on `zlib.constants`. [^15]
- [Node.js `deps/undici/src/lib/web/fetch/index.js` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/deps/undici/src/lib/web/fetch/index.js) — Undici / Node.js, 2026. Rank 1. Backs: Default `Accept-Encoding` (`br, gzip, deflate` on HTTPS vs `gzip, deflate` on HTTP) and unconditional `Content-Encoding: br` decompression via `zlib.createBrotliDecompress()`. [^16]
- [Node.js `src/crypto/crypto_tls.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_tls.cc) — Node.js Project, 2026. Rank 1. Backs: Vulnerable `TLSWrap::DoWrite()` unconditionally calling `ClearOut()` on `length == 0`, and `ClearOut()` calling `SSL_read()` + `EmitRead()`. [^17]
- [Node.js `src/crypto/crypto_tls.cc` (v24.22.3)](https://github.com/nodejs/node/blob/v24.22.3/src/crypto/crypto_tls.cc) — Node.js Project, 2026. Rank 1. Backs: Patched `if (cycle_depth_ == 0) ClearOut();` in `TLSWrap::DoWrite()` and `TLSWrap::Cycle()` `cycle_depth_` recursion tracking. [^18]
- [Node.js `src/node_http_parser.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_http_parser.cc) — Node.js Project, 2026. Rank 1. Backs: `Parser::OnStreamAlloc()` (`Malloc()` fallback when `parser_buffer_in_use`), `Parser::OnStreamRead()` `free(buf.base)`, `Parser::Execute()`, and `Parser::on_body()` calling `Buffer::Copy(env, at, length)`. [^19]
- [Node.js `src/node_http_parser.cc` (v24.22.3)](https://github.com/nodejs/node/blob/v24.22.3/src/node_http_parser.cc) — Node.js Project, 2026. Rank 1. Backs: Patched `outer_data`/`outer_len` save-restore in `Execute()` and `IsInCurrentBuffer()` raising `HPE_REENTRANT_EXECUTE`. [^20]
- [Node.js `lib/_http_outgoing.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/_http_outgoing.js) — Node.js Project, 2026. Rank 1. Backs: `OutgoingMessage.prototype.flushHeaders()` and `OutgoingMessage.prototype.end()` calling `this._send('')`. [^21]
- [Express `body-parser` `lib/read.js` (v2.2.0)](https://github.com/expressjs/body-parser/blob/v2.2.0/lib/read.js) — Express.js Project, 2025. Rank 1. Backs: Express 5 `body-parser@2.2.0` `case 'br': return zlib.createBrotliDecompress()` with default `inflate: true` and `inflate: false` HTTP 415 bypass. [^22]
- [Express `body-parser` `lib/read.js` (1.20.3)](https://github.com/expressjs/body-parser/blob/1.20.3/lib/read.js) — Express.js Project, 2024. Rank 1. Backs: Express 4 `body-parser@1.20.3` supporting only `deflate` and `gzip` and rejecting `br` with HTTP 415. [^23]
- [Express `package.json` (v5.1.0)](https://github.com/expressjs/express/blob/v5.1.0/package.json) — Express.js Project, 2025. Rank 1. Backs: Express `5.1.0` depending on `"body-parser": "^2.2.0"`. [^24]
- [CVE-2026-111497 Official CVE Record](https://cveawg.mitre.org/api/cve/CVE-2026-111497) — CVE Program (CNA / CISA ADP), 2026. Rank 1. Backs: CVSS v4.0 9.2 Critical vector, CWE-787, CWE-252, CISA KEV addition (`2026-10-27`), and upstream Google Brotli affected version ranges. [^25]
- [CVE-2026-123864 Official CVE Record](https://cveawg.mitre.org/api/cve/CVE-2026-123864) — CVE Program (CNA), 2026. Rank 1. Backs: CVSS v3.0 8.1 High vector, CWE-416, and affected/fixed Node.js version ranges. [^26]
- [CVE-2026-143941 Official CVE Record](https://cveawg.mitre.org/api/cve/CVE-2026-143941) — CVE Program (CNA), 2026. Rank 1. Backs: CVSS v3.0 7.5 High vector, CWE-416, and affected/fixed Node.js version ranges. [^27]

**Local lab artifacts:**
- `research/js-runtime/node-q4-2026-security-2026-12-25/track1-memory/labs/lab1-brotli-audit.mjs` — Diagnostic lab verifying `BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH`, undici `fetch()` `Content-Encoding: br` reachability, and async error handling.
- `research/js-runtime/node-q4-2026-security-2026-12-25/track1-memory/labs/out/lab1-brotli-audit.txt` — Captured Lab 1 outputs across `node:24.22.0-bookworm-slim`, `node:24.22.1-bookworm-slim`, and `node:24.24.0-bookworm-slim`.
- `research/js-runtime/node-q4-2026-security-2026-12-25/track1-memory/labs/lab2-https-tls-audit.mjs` — Diagnostic lab tracing native `TLSWrap` vs `TCPWrap` zero-length writes and `HPE_REENTRANT_EXECUTE` binary presence.
- `research/js-runtime/node-q4-2026-security-2026-12-25/track1-memory/labs/out/lab2-https-tls-audit.txt` — Captured Lab 2 outputs across `node:24.22.1-bookworm-slim` and `node:24.24.0-bookworm-slim`.
- `research/js-runtime/node-q4-2026-security-2026-12-25/track1-memory/labs/lab3-http2-fd-audit.mjs` — Diagnostic lab comparing `respondWithFD()` vs `respondWithFile()` `ownsFd` semantics and patched `RST_STREAM` + GC cancellation.
- `research/js-runtime/node-q4-2026-security-2026-12-25/track1-memory/labs/out/lab3-http2-fd-audit.txt` — Captured Lab 3 outputs across `node:24.22.1-bookworm-slim` and `node:24.24.0-bookworm-slim`.

## Related

- [Node.js Q4 2026 Security Releases: CVE Triage and Root-Cause Matrix](./node-q4-2026-security-matrix.md) — Unified reference matrix synthesized from the four Q4 2026 security deep dives.

- [OpenSSL PEM Passphrase Blocking and c-ares DNS NUL-Byte Truncation in Node.js](./openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md) — Sibling Q4 2026 Node.js security deep dive covering FFI blocking and C-string truncation bugs (`CVE-2026-143948` and `CVE-2026-105482`).
- [V8 `JSON.parse` `HandleScope` Use-After-Free Deep Dive](../v8-json-parse-handlescope-uaf-deep-dive.md) — Companion deep dive on native V8 handle lifetime and memory safety.
- [What Runs on the Event Loop Thread](../event-loop-blocking/what-runs-on-the-event-loop-thread.md) — Context on `libuv` worker thread pool offloading versus synchronous main-thread C++ callbacks.
