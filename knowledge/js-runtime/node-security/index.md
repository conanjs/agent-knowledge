---
schema: topic-index/v1
kind: subtopic
topic: js-runtime/node-security
last-updated: 2026-12-25
---

# Node.js runtime security internals (Q4 2026)

Source-verified and lab-reproduced investigations of the Node.js Q4 2026 security release waves (October 21, November 11, December 9, and December 17, 2026) across Node.js `22.x`, `24.x`, and `26.x`. Four deep dives cover native memory safety and parser re-entrancy (`CVE-2026-143941`, `CVE-2026-111497`, `CVE-2026-123864`), TLS identity/renegotiation/session-resumption/destroy bypasses (`CVE-2026-143942`, `CVE-2026-143943`, `CVE-2026-143947`, `CVE-2026-144277`, `CVE-2026-144276`, `CVE-2026-144283`, `CVE-2026-143938`, `CVE-2026-143940`, `CVE-2026-143937`), OpenSSL PEM interactive blocking and DNS NUL-byte C-string truncation (`CVE-2026-143948`, `CVE-2026-105482`), and Permission Model check-vs-use bypasses plus `net.Server` Worker `blockList` loss (`CVE-2026-143946`, `CVE-2026-123873`, `CVE-2026-143949`); one reference doc synthesizes the fleet triage matrix. Labs ran on 2026-12-25 against official `node:24.22.0-bookworm-slim`, `node:24.22.1-bookworm-slim`, `node:24.24.0-bookworm-slim`, and `node:26.15.0-bookworm-slim` containers (`--network none`) plus native Windows 11 `x64` (`v24.22.1`), with scripts and raw outputs preserved under `research/js-runtime/node-q4-2026-security-2026-12-25/`. Not covered inside this subfolder: V8 14.6 `JSON.parse()` `HandleScope` use-after-free (`CVE-2026-143945`), which lives in the parent `js-runtime/` folder (`../v8-json-parse-handlescope-uaf-deep-dive.md` and `../v8-json-parse-handlescope-uaf.md`), and the baseline Node.js 24 Permission Model architecture (`../node-permission-model-deep-dive.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [node-q4-2026-security-matrix.md](node-q4-2026-security-matrix.md) | reference | Unified Q4 2026 Node.js CVE triage and root-cause matrix: minimum safe versions (`22.24.0`, `24.24.0`, `26.15.1`), affected lines, preconditions, and lookup gotchas across all four release waves | verified |
| [native-memory-and-reentrancy-deep-dive.md](native-memory-and-reentrancy-deep-dive.md) | deep-dive | HTTP/2 `respondWithFD()` weak `FileHandle` UAF (`CVE-2026-143941`), Brotli 8-byte buffer overflow / Node2Shell (`CVE-2026-111497`, Express 5 vs 4 and `fetch()` reachability), and HTTPS zero-length TLS write `llhttp_execute()` re-entrancy (`CVE-2026-123864`) | verified |
| [tls-identity-and-session-resumption-deep-dive.md](tls-identity-and-session-resumption-deep-dive.md) | deep-dive | TLS 1.2 mTLS renegotiation sticky `authorized` (`CVE-2026-143942`), bracketed IPv6 DNS SAN confusion (`CVE-2026-143943` + Oct 2026 IP lineage), session-cache & resumption bypasses (`CVE-2026-143947`, `CVE-2026-144277`, `CVE-2026-144276`), `'secureConnection'` destroy race (`CVE-2026-144283`), and SNI CA/CRL/PSK context gaps | verified |
| [openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md](openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md) | deep-dive | OpenSSL `PEM_def_callback()` event-loop freeze on `Proc-Type`/`DEK-Info` public PEM keys (`CVE-2026-143948`, Linux pipe/TTY/`O_NONBLOCK` and Windows `conin$` labs) and `dns.resolve*()`/`reverse()` NUL-byte truncation in c-ares (`CVE-2026-105482`) | verified |
| [permission-model-bypasses-and-worker-blocklist-deep-dive.md](permission-model-bypasses-and-worker-blocklist-deep-dive.md) | deep-dive | Node.js 26 `ReadFileJob`/`WriteFileJob` double-copy Buffer TOCTOU (`CVE-2026-143946`), `v8.setHeapSnapshotNearHeapLimit()` write-time bypass (`CVE-2026-123873`), and `net.Server` `blockList` drop on `worker_threads` transfer (`CVE-2026-143949`), tied to Oct/Nov Permission Model CVEs | verified |

## References
- [Node.js Security Releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) — The Node.js Project, 2026. Backs: subtopic scope.
- `research/js-runtime/node-q4-2026-security-2026-12-25/` — cached upstream source files, reproduction lab scripts, and raw outputs across all four tracks.

## Related
- [../index.md](../index.md) — JavaScript runtime internals (V8 internals, Permission Model, event loop).
- [../v8-json-parse-handlescope-uaf-deep-dive.md](../v8-json-parse-handlescope-uaf-deep-dive.md) — `CVE-2026-143945` (Node.js 26 V8 `JSON.parse()` `HandleScope` UAF).
- [../v8-json-parse-handlescope-uaf.md](../v8-json-parse-handlescope-uaf.md) — `CVE-2026-143945` synthesized case study.
- [../node-permission-model-deep-dive.md](../node-permission-model-deep-dive.md) — Node.js 24 Permission Model architecture and documented escape hatches.
