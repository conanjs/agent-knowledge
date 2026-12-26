---
schema: knowledge-doc/v1
type: reference
topic: js-runtime/node-security
status: verified
applies-to: ["Node.js 22.x (≤ 22.24.0), 24.x (≤ 24.24.0), 26.x (≤ 26.15.1), 27.0.0-alpha (≤ 27.0.0-alpha.0.4.0)"]
last-verified: 2026-12-25
last-updated: 2026-12-25
tags: [nodejs, security, cve, reference, triage, v8, tls, http2, brotli, openssl, dns, permission-model]
derived-from:
  - js-runtime/node-security/native-memory-and-reentrancy-deep-dive.md
  - js-runtime/node-security/tls-identity-and-session-resumption-deep-dive.md
  - js-runtime/node-security/openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md
  - js-runtime/node-security/permission-model-bypasses-and-worker-blocklist-deep-dive.md
ranked-sources: true
---

# Node.js Q4 2026 Security Releases: CVE Triage and Root-Cause Matrix

## Summary
**TL;DR:** Between October 21 and December 17, 2026, the Node.js project published four security release waves covering 44 CVEs across active LTS and Current lines (`22.x`, `24.x`, `26.x`, and `27` alpha), culminating in minimum patched baselines **`v22.24.0`**, **`v24.24.0`**, **`v26.15.1`**, and **`v27.0.0-alpha.0.4.0`** ✅[^oct26] ✅[^nov26] ✅[^dec26] ✅[^dec17]. The highest-severity flaws span five recurring runtime failure classes: native memory safety and re-entrancy (`CVE-2026-143945`, `CVE-2026-111497`, `CVE-2026-123864`, `CVE-2026-143941`), TLS identity/renegotiation/session-resumption state leaks (`CVE-2026-143942`, `CVE-2026-143943`, `CVE-2026-143947`, `CVE-2026-144277`, `CVE-2026-144276`, `CVE-2026-144283`), synchronous OpenSSL interactive fallback (`CVE-2026-143948`), JS-to-C NUL-byte string truncation (`CVE-2026-105482`), and check-vs-use / transfer-serialization gaps (`CVE-2026-143946`, `CVE-2026-123873`, `CVE-2026-143949`) ✅[^oct26] ✅[^nov26] ✅[^dec26] ✅[^dec17].
**Use this when:** triaging a Node.js fleet against the Q4 2026 security advisories, checking which release lines are affected by a specific CVE, mapping an advisory to its underlying C++/JS subsystem and deep dive, or verifying whether an application-level workaround holds while upgrading.
**Not this doc:** line-by-line C/C++/JS source traces, patch diffs, and lab reproduction outputs → see the five deep dives linked in `## Related`.

## Scope
Covers the four official Node.js security releases published in Q4 2026: **October 21, 2026** (10 CVEs), **November 11, 2026** (16 CVEs), **December 9, 2026** (17 CVEs), and **December 17, 2026** (out-of-cycle critical fix, 1 CVE) across Node.js `22.x`, `24.x`, `26.x`, and `27.0.0-alpha` ✅[^oct26] ✅[^nov26] ✅[^dec26] ✅[^dec17].

## Catalog

### Minimum safe baselines by release line

| Release line | Oct 21, 2026 (10 CVEs) | Nov 11, 2026 (16 CVEs) | Dec 9, 2026 (17 CVEs) | Dec 17, 2026 (1 Critical) | Minimum safe version (as of 2026-12-25) |
|---|---|---|---|---|---|
| **Node.js 22.x** | `v22.23.4` ✅[^oct26] | `v22.23.5` ✅[^nov26] | `v22.24.0` ✅[^dec26] | Not affected ✅[^dec17] | **`v22.24.0+`** |
| **Node.js 24.x** | `v24.22.1` ✅[^oct26] | `v24.22.3` ✅[^nov26] | `v24.24.0` ✅[^dec26] | Not affected ✅[^dec17] | **`v24.24.0+`** |
| **Node.js 26.x** | `v26.12.1` ✅[^oct26] | `v26.13.1` ✅[^nov26] | `v26.15.0` ✅[^dec26] | `v26.15.1` ✅[^dec17] | **`v26.15.1+`** |
| **Node.js 27 alpha** | — | — | — | `v27.0.0-alpha.0.4.0` ✅[^dec17] | **`v27.0.0-alpha.0.4.0+`** |

### Core Q4 2026 CVEs by root-cause class

| CVE | Wave | Node severity (CVSS) | Affected lines | Fixed in | Failure class & root cause | Primary exposure / precondition | Deep dive |
|---|---|---|---|---|---|---|---|
| `CVE-2026-143945` | Dec 17 | Critical (9.8 CNA / 8.1 RH) ✅[^cve143945] | `26.0.0`–`26.15.0`, `27-alpha ≤ 0.3.0` ✅[^dec17] | `26.15.1`, `27.0.0-alpha.0.4.0` ✅[^dec17] | V8 14.6 `JsonParser::ParseJsonValue()` early returns destroy `std::vector<JsonContinuation>` front-to-back on `libstdc++`/MSVC STL, violating `HandleScope` LIFO and causing UAF ✅[^dec17] ✅[^cve143945] | Any `JSON.parse()` or framework body parser on untrusted JSON (`try/catch` does not help) ✅[^dec17] | [v8-json-parse-handlescope-uaf-deep-dive.md](../v8-json-parse-handlescope-uaf-deep-dive.md) |
| `CVE-2026-111497` | Oct 21 | High (CVSS 4.0 **9.2**, CISA KEV) ✅[^oct26] ✅[^cve111497] | `22.x`, `24.x`, `26.x` ✅[^oct26] | `22.23.4`, `24.22.1`, `26.12.1` ✅[^oct26] | Brotli `DecodeBlockTypeAndLength()` misclassifies invalid block switch as `NEEDS_MORE_INPUT`, overflowing 8-byte `s->buffer.u8` into `BrotliDecoderStateStruct` pointers ✅[^oct26] ✅[^cve111497] | `node:zlib` Brotli, Express 5 (`body-parser >= 2.2.0` default `inflate: true`), or `fetch()` (undici) receiving `Content-Encoding: br` ✅[^oct26] | [native-memory-and-reentrancy-deep-dive.md](native-memory-and-reentrancy-deep-dive.md) |
| `CVE-2026-123864` | Nov 11 | High (CVSS 3.0 8.1) ✅[^nov26] ✅[^cve123864] | `22.x`, `24.x`, `26.x` ✅[^nov26] | `22.23.5`, `24.22.3`, `26.13.1` ✅[^nov26] | `TLSWrap::DoWrite(length == 0)` calls `ClearOut()` inside `llhttp` `on_body`, re-entering `llhttp_execute()` and copying freed/unrelated heap into request body ✅[^nov26] | `node:https` only (not cleartext `http`); handler calls `res.flushHeaders()` before body end and `res.end(chunk)` ✅[^nov26] | [native-memory-and-reentrancy-deep-dive.md](native-memory-and-reentrancy-deep-dive.md) |
| `CVE-2026-143941` | Dec 9 | High (CVSS 3.0 7.5) ✅[^dec26] ✅[^cve143941] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | `FileHandle::ReadStart()` dispatches `uv_fs_read` with raw pointer on weak `FileHandle`; `RST_STREAM` drops JS ref, GC frees `uv_fs_t` before libuv callback -> SIGSEGV ✅[^dec26] | HTTP/2 server (`h2` or `h2c`) calling `stream.respondWithFD()` ✅[^dec26] | [native-memory-and-reentrancy-deep-dive.md](native-memory-and-reentrancy-deep-dive.md) |
| `CVE-2026-143942` | Dec 9 | High ✅[^dec26] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | `onServerSocketSecure()` sets `socket.authorized = true` on valid cert, never resets to `false` on TLS 1.2 renegotiation with untrusted cert ✅[^dec26] | TLS 1.2 enabled (`DEFAULT_MIN_VERSION`) + `requestCert: true` + `rejectUnauthorized: false` checking `socket.authorized` ✅[^dec26] | [tls-identity-and-session-resumption-deep-dive.md](tls-identity-and-session-resumption-deep-dive.md) |
| `CVE-2026-143943` | Dec 9 | High ✅[^dec26] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | Bracketed IPv6 (`[::1]` from `new URL().hostname`) fails `net.isIP()`; `checkServerIdentity()` skips IP SANs and matches `DNS:[::1]` (incomplete fix for `CVE-2026-106072`) ✅[^dec26] | Clients passing bracketed IPv6 hostnames to `tls.connect()` / `https.request()` / `checkServerIdentity()` ✅[^dec26] | [tls-identity-and-session-resumption-deep-dive.md](tls-identity-and-session-resumption-deep-dive.md) |
| `CVE-2026-143948` | Dec 9 | High ✅[^dec26] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | `TryParsePublicKeyInner()` in `deps/ncrypto` passes `cb = nullptr` to `PEM_bytes_read_bio()`; PEM `Proc-Type`/`DEK-Info` triggers `PEM_def_callback()`, blocking event loop on stdin/TTY ✅[^dec26] | Any sync or async public-key PEM parse (`createPublicKey`, `verify`, `publicEncrypt`/`Decrypt`, `encapsulate`) when stdin is idle pipe or TTY/console is attached ✅[^dec26] | [openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md](openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md) |
| `CVE-2026-105482` | Oct 21 | High ✅[^oct26] | `22.x`, `24.x`, `26.x` ✅[^oct26] | `22.23.4`, `24.22.1`, `26.12.1` ✅[^oct26] | `dns.resolve*()` and `dns.reverse()` pass length-prefixed JS string via `name.c_str()` to NUL-terminated c-ares / `uv_inet_pton`, truncating at `\0` (incomplete fix for `CVE-2026-48930`) ✅[^oct26] | Domain allowlist + `dns.resolve*()` or `dns.reverse()` on untrusted hostnames containing `\0` ✅[^oct26] | [openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md](openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md) |
| `CVE-2026-143947` | Dec 9 | Medium ✅[^dec26] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | External `'newSession'`/`'resumeSession'` cache loads session before SNI selection with no hostname binding, letting Tenant A mTLS resume on Tenant B ✅[^dec26] | Multi-tenant SNI (`addContext`) + external TLS session cache + mTLS ✅[^dec26] | [tls-identity-and-session-resumption-deep-dive.md](tls-identity-and-session-resumption-deep-dive.md) |
| `CVE-2026-144277` | Dec 9 | Medium ✅[^dec26] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | `session:1` wrapper binds claimed `servername` after failed CSI under `rejectUnauthorized: false`; later `rejectUnauthorized: true` resume skips CSI ✅[^dec26] | Resuming a session obtained from a `rejectUnauthorized: false` connection on a verified connection ✅[^dec26] | [tls-identity-and-session-resumption-deep-dive.md](tls-identity-and-session-resumption-deep-dive.md) |
| `CVE-2026-144276` | Dec 9 | Medium ✅[^dec26] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | Per-request `checkServerIdentity` reuse exemption set only in `https.request()`, skipped for `http.request({ protocol: 'https:', agent })` ✅[^dec26] | Calling `http.request()` with explicit `https.Agent` and per-request `checkServerIdentity` ✅[^dec26] | [tls-identity-and-session-resumption-deep-dive.md](tls-identity-and-session-resumption-deep-dive.md) |
| `CVE-2026-144283` | Dec 9 | Medium ✅[^dec26] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | HTTP/1.1 & HTTP/2 parsers attach before user `'secureConnection'` listeners; `socket.destroy()` closes async while coalesced requests still dispatch ✅[^dec26] | Rejecting clients via `socket.destroy()` inside `'secureConnection'` ✅[^dec26] | [tls-identity-and-session-resumption-deep-dive.md](tls-identity-and-session-resumption-deep-dive.md) |
| `CVE-2026-143946` | Dec 9 | Medium ✅[^dec26] | `26.x` only (`26.8.0`–`26.14.0`) ✅[^dec26] | `26.15.0` ✅[^dec26] | `ReadFileJob`/`WriteFileJob` copy JS `Buffer`/`Uint8Array` path twice; check Copy #2 in `run()`, open Copy #1 on thread pool (TOCTOU) ✅[^dec26] | Code under `--permission` mutating a `Buffer` path concurrently during `fs.readFile`/`writeFile` ✅[^dec26] | [permission-model-bypasses-and-worker-blocklist-deep-dive.md](permission-model-bypasses-and-worker-blocklist-deep-dive.md) |
| `CVE-2026-143949` | Dec 9 | Medium ✅[^dec26] | `24.x` (`24.20.0`–`24.23.0`), `26.x` (`26.6.0`–`26.14.0`) ✅[^dec26] | `24.24.0`, `26.15.0` ✅[^dec26] | `Server.prototype[kTransfer]` omits `blockList`; transferred listening server fails open in receiving Worker ✅[^dec26] | Transferring a `net.Server` with `blockList` via `worker.postMessage(..., [server])` ✅[^dec26] | [permission-model-bypasses-and-worker-blocklist-deep-dive.md](permission-model-bypasses-and-worker-blocklist-deep-dive.md) |
| `CVE-2026-123873` | Dec 9 | Low ✅[^dec26] | `22.x`, `24.x`, `26.x` ✅[^dec26] | `22.24.0`, `24.24.0`, `26.15.0` ✅[^dec26] | `NearHeapLimitCallback` resolves destination (`--diagnostic-dir` or CWD) lazily without re-checking `--allow-fs-write` ✅[^dec26] | Code under `--permission` using `v8.setHeapSnapshotNearHeapLimit()` + `process.chdir()` or `process.permission.drop()` ✅[^dec26] | [permission-model-bypasses-and-worker-blocklist-deep-dive.md](permission-model-bypasses-and-worker-blocklist-deep-dive.md) |

### Additional Q4 2026 CVEs in the same advisories (companion catalog)

| Wave | Additional CVEs (severity) | Subsystem |
|---|---|---|
| Oct 21, 2026 | `CVE-2026-105483` (High), `CVE-2026-106069` (High), `CVE-2026-106072` (Medium): non-canonical/fullwidth/octal IPv4 TLS SAN bypasses; `CVE-2026-105481` (Medium): idle keep-alive unsolicited response; `CVE-2026-106074` (Medium): `randomUUID`/`randomInt` snapshot entropy reuse; `CVE-2026-106070` (Low): `zlib.ZipFile` header error prefix bytes; `CVE-2026-106071` & `CVE-2026-106073` (Low): Permission Model wildcard radix & `fs.realpathSync` bypasses ✅[^oct26] | TLS, HTTP Agent, Crypto, zlib, Permission Model |
| Nov 11, 2026 | `CVE-2026-123863` (High), `CVE-2026-123865` (High), `CVE-2026-123866` (High), `CVE-2026-123874` (High), `CVE-2026-123828` (Medium), `CVE-2026-123868` (Medium), `CVE-2026-123875` (Medium): HTTP/2 memory/teardown/Alt-Svc flaws; `CVE-2026-126051` (High), `CVE-2026-123872` (High), `CVE-2026-123867` (Medium), `CVE-2026-123877` (Medium): TLS deferred-callback crash, reneg SNI switch, CA-only SNI, `https.Agent` `ca: []` key collision; `CVE-2026-123871` (Medium): proxy credential error leak; `CVE-2026-123829` & `CVE-2026-106071` (Low): Permission Model `fs.watch` & radix; `CVE-2026-123862` (Low): `zlib.params()` destroy crash ✅[^nov26] | HTTP/2, TLS, Proxy, Permission Model, zlib |
| Dec 9, 2026 | `CVE-2026-143884` (Medium) & `CVE-2026-143936` (Medium): HTTP/2 abandoned session hang & `maxSessionMemory` bypasses; `CVE-2026-144275` (Medium): proxy credential redaction bypass; `CVE-2026-143937` (Medium): PSK ticket cross-realm resumption; `CVE-2026-143938` (Medium) & `CVE-2026-143940` (Medium): `ca: []` and CRL-only SNI context bypasses ✅[^dec26] | HTTP/2, Proxy, TLS/SNI |

## Lookup notes
- **Node.js `22.x` and `24.x` vs `26.x` split:** `CVE-2026-143945` (V8 `JSON.parse()` UAF) and `CVE-2026-143946` (`ReadFileJob`/`WriteFileJob` TOCTOU) affect **`26.x` only** (plus `27` alpha for `143945`) because their underlying V8 14.6 and one-round-trip fs optimizations were never backported to `24.x` or `22.x` ✅[^dec17] ✅[^dec26]. `CVE-2026-143949` (`net.Server` `blockList` Worker transfer) affects `24.x` (`≥ 24.20.0`) and `26.x` (`≥ 26.6.0`), not `22.x` ✅[^dec26].
- **Express 5 vs Express 4 Brotli reachability (`CVE-2026-111497`):** Express 5 (`body-parser >= 2.2.0`) decompresses `Content-Encoding: br` by default (`inflate: true`); Express 4 (`body-parser@1.20.x`) rejects `br` with HTTP 415. Built-in `fetch()` (undici) decompresses `Content-Encoding: br` responses unconditionally even over `http://` or when `Accept-Encoding: identity` is set.
- **Rolling TLS session-cache compatibility (`v24.24.0+` / `v22.24.0+` / `v26.15.0+`):** The fixes for `CVE-2026-144277` and `CVE-2026-143947` change internal session prefixes to `session:2` and `server-session:2`; mixed-version clusters sharing an external session cache safely fall back to full handshakes, but custom code parsing `'newSession'` payloads as raw DER will break.
- **Changelog anomaly on `CVE-2026-123873`:** `v24.22.3`/`v26.13.1` listed `CVE-2026-123873` in changelog bullets, but the actual write-time check in `src/env.cc` shipped on December 9 in `v22.24.0`/`v24.24.0`/`v26.15.0`.

## Takeaways
- Patch all Node.js runtimes to at least **`v22.24.0`**, **`v24.24.0`**, or **`v26.15.1`** (and `v27.0.0-alpha.0.4.0` for alpha), rebuild container base images, and restart every long-running process ✅[^dec26] ✅[^dec17]. [rule-candidate]
- Do not rely on `try/catch`, framework body parsers, `--permission`, or HTTP reverse proxies as substitutes for patching native V8/Brotli/OpenSSL/libuv vulnerabilities ✅[^dec17] ✅[^dec26]. [rule-candidate]
- Enforce `minVersion: 'TLSv1.3'` and `rejectUnauthorized: true` wherever optional mTLS is not required, and never parse `'newSession'` buffers as raw ASN.1/DER ✅[^dec26]. [rule-candidate]

## Verification status
- Verified: 116 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-25

## References
- [Node.js 26.15.1 fixes a critical vulnerability in JSON.parse](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability) — The Node.js Project, 2026-12-17. Rank 1. Backs: Summary, Scope, Catalog (`CVE-2026-143945`), Lookup notes, Takeaways. [^dec17]
- [Wednesday, December 9, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) — The Node.js Project, 2026-12-09. Rank 1. Backs: Summary, Scope, Catalog (Dec 9 CVEs), Lookup notes, Takeaways. [^dec26]
- [Wednesday, November 11, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases) — The Node.js Project, 2026-11-11. Rank 1. Backs: Summary, Scope, Catalog (Nov 11 CVEs). [^nov26]
- [Wednesday, October 21, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases) — The Node.js Project, 2026-10-21. Rank 1. Backs: Summary, Scope, Catalog (Oct 21 CVEs). [^oct26]
- [CVE-2026-143945 Official CVE Record](https://cveawg.mitre.org/api/cve/CVE-2026-143945) — OpenJS Foundation CNA via MITRE CVE API, 2026. Rank 1. Backs: Catalog (`CVE-2026-143945` CVSS and root cause). [^cve143945]
- [CVE-2026-111497 Official CVE Record](https://cveawg.mitre.org/api/cve/CVE-2026-111497) — CVE Program (CNA / CISA ADP), 2026. Rank 1. Backs: Catalog (`CVE-2026-111497` CVSS 4.0 9.2 and CISA KEV). [^cve111497]
- [CVE-2026-123864 Official CVE Record](https://cveawg.mitre.org/api/cve/CVE-2026-123864) — CVE Program (CNA), 2026. Rank 1. Backs: Catalog (`CVE-2026-123864` CVSS 3.0 8.1). [^cve123864]
- [CVE-2026-143941 Official CVE Record](https://cveawg.mitre.org/api/cve/CVE-2026-143941) — CVE Program (CNA), 2026. Rank 1. Backs: Catalog (`CVE-2026-143941` CVSS 3.0 7.5). [^cve143941]
- `knowledge/js-runtime/node-security/native-memory-and-reentrancy-deep-dive.md` — synthesized source deep dive for Track 1 (HTTP/2 UAF, Brotli OOB write, HTTPS `llhttp` re-entrancy).
- `knowledge/js-runtime/node-security/tls-identity-and-session-resumption-deep-dive.md` — synthesized source deep dive for Track 2 (TLS identity, renegotiation, session resumption, and handshake-destroy bypasses).
- `knowledge/js-runtime/node-security/openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md` — synthesized source deep dive for Track 3 (OpenSSL PEM event-loop hang and DNS NUL-byte truncation).
- `knowledge/js-runtime/node-security/permission-model-bypasses-and-worker-blocklist-deep-dive.md` — synthesized source deep dive for Track 4 (Permission Model TOCTOU / near-heap-limit bypasses and Worker `blockList` drop).

## Related
- [native-memory-and-reentrancy-deep-dive.md](native-memory-and-reentrancy-deep-dive.md) — `CVE-2026-143941`, `CVE-2026-111497`, `CVE-2026-123864`
- [tls-identity-and-session-resumption-deep-dive.md](tls-identity-and-session-resumption-deep-dive.md) — `CVE-2026-143942`, `CVE-2026-143943`, `CVE-2026-143947`, `CVE-2026-144277`, `CVE-2026-144276`, `CVE-2026-144283`, and companion TLS CVEs
- [openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md](openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md) — `CVE-2026-143948` and `CVE-2026-105482`
- [permission-model-bypasses-and-worker-blocklist-deep-dive.md](permission-model-bypasses-and-worker-blocklist-deep-dive.md) — `CVE-2026-143946`, `CVE-2026-123873`, and `CVE-2026-143949`
- [v8-json-parse-handlescope-uaf-deep-dive.md](../v8-json-parse-handlescope-uaf-deep-dive.md) — `CVE-2026-143945` full C++ trace and 41-case lab
- [v8-json-parse-handlescope-uaf.md](../v8-json-parse-handlescope-uaf.md) — `CVE-2026-143945` synthesized case study
- [node-permission-model-deep-dive.md](../node-permission-model-deep-dive.md) — Node.js 24 Permission Model baseline architecture and escape hatches
