---
schema: knowledge-doc/v1
type: case-study
topic: js-runtime
status: verified
applies-to: ["Node.js 26.0.0–26.15.0 (V8 14.6.202.33–14.6.202.34-node.58) and Node.js 27.0.0-alpha.0.0.0–27.0.0-alpha.0.3.0; fixed in 26.15.1 (V8 14.6.202.34-node.59) and 27.0.0-alpha.0.4.0", "Measured 2026-12-25 in official node:24.22.1-bookworm-slim, node:26.15.0-bookworm-slim, and node:26.15.1-bookworm-slim Linux x64 containers (libstdc++.so.6)"]
last-verified: 2026-12-25
last-updated: 2026-12-25
tags: [v8, nodejs, nodejs-26, security, cve-2026-143945, json-parse, handlescope, use-after-free, cwe-416, memory-corruption]
derived-from: [js-runtime/v8-json-parse-handlescope-uaf-deep-dive.md]
ranked-sources: true
---

# Case study: CVE-2026-143945 — V8 `JSON.parse()` `HandleScope` use-after-free in Node.js 26

## Summary
**TL;DR:** On 2026-12-17 the Node.js project published an out-of-cycle critical security advisory for CVE-2026-143945 (CVSS 9.8 Critical, CWE-416) affecting every Node.js 26.x release before `26.15.1` and Node.js 27 alpha releases before `27.0.0-alpha.0.4.0` ✅[^advisory] ✅[^cve]. Six early-return error paths in V8 14.6's iterative JSON parser destroyed a `std::vector<JsonContinuation>` in front-to-back order on `libstdc++` and MSVC STL, breaking V8's `HandleScope` LIFO invariant, freeing active handle blocks, and corrupting process memory even when `JSON.parse()` was wrapped in `try/catch` ✅[^jp26] ✅[^handles] ✅[^apih] ✅[^libstdcxx] ✅[^msvcstl]. Node.js 22 and 24 were unaffected because their older V8 builds predate the regression ✅[^advisory] ✅[^jp24].
**Use this when:** triaging Node.js 26 runtime exposure, explaining why `try/catch`, framework body parsers, and reverse proxies do not replace upgrading to `26.15.1`+, or designing C++ RAII wrappers around stack-disciplined engine scopes.
**Not this doc:** line-by-line C++ pointer trace, `HandleScopeImplementer::IterateThis` GC root analysis, full 41-case lab matrix, and reviver threshold sweeps → [v8-json-parse-handlescope-uaf-deep-dive.md](v8-json-parse-handlescope-uaf-deep-dive.md).

## Context
Any Node.js 26 service (`26.0.0` through `26.15.0`) or early Node.js 27 alpha (`≤ 27.0.0-alpha.0.3.0`) that parses untrusted JSON via `JSON.parse()` or a framework's JSON body parser was exposed over the network without authentication ✅[^advisory] ✅[^cve]. Official Node.js 26 release builds ship V8 14.6 compiled with `v8_enable_v8_checks=0`, `v8_enable_pointer_compression=0`, and `v8_enable_sandbox=0`, and on Linux link GNU `libstdc++.so.6` ✅[^gypi] ✅[^lab]. Node.js 24 (`24.22.1`, V8 13.6) and Node.js 22 were unaffected ✅[^advisory] ✅[^jp24].

## Symptom
When a vulnerable Node.js 26 process parsed a deeply nested, malformed JSON input inside `try { JSON.parse(input); } catch {}`, `JSON.parse()` threw a standard `SyntaxError` as expected, yet the process continued running with corrupted V8 handle memory ✅[^advisory] ✅[^lab]. In lab runs on `node:26.15.0-bookworm-slim`:

- Parsing `'[1,\n'.repeat(8000) + '1]'` (32,002 bytes) inside `try/catch` caused the immediately following `payload.split('\n')` to return a `String` (`"\u0000\u0000\u0000"`) with `Array.isArray(parts) === false`, then aborted with `Assertion failed: result->IsPromise()` at `../src/module_wrap.cc:937` (exit code `139`, SIGSEGV) ✅[^lab].
- A local `node:http` server wrapping `JSON.parse(body)` in `try/catch` caught the `SyntaxError`, returned HTTP `400` carrying silently corrupted `body.split('\n')` metadata (`bodyLinesIsArray: false, bodyLinesLength: 3`), and stayed alive in a corrupted state ✅[^lab].
- With a 3-argument reviver `(k, v, ctx) => v` (or a cold 2-argument reviver on its first call), the same crash occurred at depth `1,050` (`4,202` bytes) without needing a stack overflow ✅[^lab2].
- Disabling JIT (`--no-maglev --no-turbofan`) and enabling `--permission` both still exited `139` ✅[^lab].

Upstream, the Node.js security team reproduced both remote process crashes (DoS) and a working remote code execution (RCE) exploit against an official `26.15.0` binary under specific conditions: an endpoint echoing parsed JSON back (controlling response size), a build-specific exploit, and direct reachability without an HTTP reverse proxy such as nginx ✅[^advisory]. Red Hat rated the same flaw CVSS 3.1 `8.1` Important (`AC:H`) to reflect those binary-specific and ASLR/NX constraints on the RCE chain, while OpenJS CNA rated it CVSS 3.0 `9.8` Critical (`AC:L`) ✅[^cve] ✅[^redhat].

## Root cause
V8's `HandleScope` manages temporary `Address*` handle slots in heap-allocated blocks of `kHandleBlockSize = 1022` pointers (`8,176` bytes on 64-bit) and requires strictly nested LIFO closing ✅[^handles] ✅[^apih]. Analogy: dismantling scaffolding floors from the bottom floor up while upper floors are still occupied removes the supports underneath every active crew and leaves their work markers pointing at lumber already hauled away.

1. **Regression (`50eba5e6c269`, 2025-10-16):** V8 replaced `void Expect()` / `ExpectNext()` in `JsonParser::ParseJsonValue()` with six `EXPECT_RETURN_ON_ERROR` / `EXPECT_NEXT_RETURN_ON_ERROR` early-return macros (`v26.15.0` `json-parser.cc` lines `2017`, `2025`, `2123`, `2132`, `2154`, `2206`) ✅[^v8-reg] ✅[^jp26].
2. **Bypassed LIFO unwind:** Only `case JsonToken::EOS:` (`json-parser.cc:2081–2087`) kept the manual `while (!cont_stack.empty())` unwind loop; the six macros returned `{}` directly into `~std::vector<JsonContinuation>()` ✅[^jp26].
3. **STL destruction order mismatch:** ISO C++ leaves `~vector()` element destruction order unspecified ✅[^cppstd]. Chromium's LLVM `libc++` destroys elements backward (accidentally LIFO), masking the bug in V8 CI ✅[^libcxx]. GNU `libstdc++` and MSVC STL destroy elements forward (`0 → N-1`), closing the outermost `HandleScope` first ✅[^libstdcxx] ✅[^msvcstl].
4. **Release-build UAF and root blindness:** Because Node.js builds with `V8_ENABLE_CHECKS` off, `~HandleScope()` skips `CHECK_EQ(scope_level_, level)` ✅[^handles] ✅[^gypi]. Closing the outermost scope calls `DeleteExtensions()`, freeing inner blocks via `DeleteArray()`. Subsequent inner destructors then restore `HandleScopeData::next` and `limit` into freed memory and pop the caller's live block (`B0`) off `blocks_` into `spare_`, making enclosing handles invisible to GC (`IterateThis()` scans only `blocks_`) and exposing `B0` to aliasing and freed chunks to CWE-416 reuse ✅[^apih] ✅[^apic] ✅[^cve].

Counter-cases measured on `26.15.0` confirm all prerequisites: `'[\n'.repeat(10000)` (hitting `case EOS`) and `'{"a":\n'.repeat(10000) + '1}'` (allocating 0 handles per level, staying inside one block) both exited `0` without corruption, whereas `'{"k":1,"a":\n'.repeat(10000)` (1 handle per level) exited `139` on all five object error sites ✅[^lab] ✅[^lab2].

## Fix
- **Upstream V8 fix (`c00d450dc609`, 2026-10-01):** Encapsulated `cont_stack` and `cont` in a single RAII class `JsonContinuations` (`v26.15.1` `deps/v8/src/json/json-parser.h:257–336`) whose destructor explicitly pops every continuation back-to-front (`while (!stack_.empty()) Pop();`) on every exit path, enforcing LIFO `HandleScope` destruction independently of `std::vector` ✅[^v8-fix] ✅[^jph26fix].
- **Node.js releases:** Backported to **Node.js `26.15.1`** (`V8 14.6.202.34-node.59`, commit `d89041a063`) and **Node.js `27.0.0-alpha.0.4.0`** (commit `7cc626d987`) on 2026-12-17 ✅[^rel26151] ✅[^rel27a4].
- **Operational remediation:** Upgrade Node.js 26 to `26.15.1` or later, rebuild container images built on older `node:26` layers, and restart every running Node.js process ✅[^advisory]. In lab re-runs on `node:26.15.1-bookworm-slim`, all 41 cases (including all six error sites, HTTP server, reviver shortcuts, and GC/JIT/permission probes) exited `0` with intact results ✅[^lab] ✅[^lab2].

## Timeline
| When | Event |
|---|---|
| 2025-10-16 | V8 commit `50eba5e6c269` introduces `EXPECT_*_RETURN_ON_ERROR` early returns in `ParseJsonValue()` ✅[^v8-reg] |
| 2026-10-01 | V8 commit `c00d450dc609` introduces RAII `JsonContinuations` to guarantee LIFO `HandleScope` teardown ✅[^v8-fix] |
| 2026-12-03 | CVE-2026-143945 reserved by OpenJS CNA ✅[^cve] |
| 2026-12-17 | Node.js `26.15.1` and `27.0.0-alpha.0.4.0` ship the backport (`c00d450dc609`); Node.js publishes the out-of-cycle critical security advisory after confirming RCE impact ✅[^advisory] ✅[^rel26151] ✅[^rel27a4] |

## Generalized lesson
JavaScript-level error handling (`try/catch`), framework input parsers, and runtime seat belts (`--permission`) operate above native engine memory invariants and cannot recover from a C++ memory-safety failure inside V8; runtime patching and full process restarts are mandatory for engine CVEs ✅[^advisory] ✅[^lab]. At the C++ implementation level, never store stack-disciplined RAII guards (such as V8 `HandleScope`) inside a raw `std::vector` whose destruction order is unspecified across standard libraries — encapsulate teardown in a dedicated RAII wrapper so every early return preserves LIFO order ✅[^cppstd] ✅[^v8-fix]. For the full V8 mechanism and GC root mechanics, see [v8-json-parse-handlescope-uaf-deep-dive.md](v8-json-parse-handlescope-uaf-deep-dive.md) and [v8-memory-and-startup-deep-dive.md](v8-memory-and-startup-deep-dive.md).

## Takeaways
- Upgrade all Node.js 26 deployments below `26.15.1` (and 27 alpha below `27.0.0-alpha.0.4.0`), rebuild Docker images, and restart every running process; Node.js 22 and 24 do not carry this bug ✅[^advisory]. [rule-candidate]
- Do not treat `try/catch`, framework JSON body parsers, `--permission`, or an HTTP reverse proxy as a substitute for patching native V8 parser vulnerabilities ✅[^advisory] ✅[^lab]. [rule-candidate]
- In C++, wrap any container of LIFO-dependent RAII resources in a custom destructor that explicitly unwinds back-to-front instead of relying on `std::vector::~vector()` order ✅[^cppstd] ✅[^v8-fix]. [rule-candidate]

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-25

## References
- [Node.js 26.15.1 fixes a critical vulnerability in JSON.parse](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability) — The Node.js Project, 2026-12-17. Rank 1. Backs: Summary, Context, Symptom, Fix, Timeline, Generalized lesson, Takeaways. [^advisory]
- [CVE-2026-143945 JSON record (CVE 5.2)](https://cveawg.mitre.org/api/cve/CVE-2026-143945) — OpenJS Foundation CNA via MITRE CVE API, 2026-12-17. Rank 1. Backs: Summary, Context, Symptom, Root cause, Timeline. [^cve]
- [V8 commit `50eba5e6c269`: `[json] Parser: Early return if Expect() fails`](https://github.com/v8/v8/commit/50eba5e6c269c71d6e0e758b84fafe8d5c37d210) — Patrick Thier (V8 team), 2025-10-16. Rank 1. Backs: Root cause, Timeline. [^v8-reg]
- [V8 commit `c00d450dc609`: `[json] Encapsulate continuation stack in JsonContinuations`](https://github.com/v8/v8/commit/c00d450dc6098c50b94569ec8ae8a5c0ca77cb7f) — Patrick Thier (V8 team), 2026-10-01. Rank 1. Backs: Fix, Timeline, Generalized lesson, Takeaways. [^v8-fix]
- [`deps/v8/src/json/json-parser.cc` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/json/json-parser.cc) — Node.js / V8 project, 2026. Rank 1. Backs: Summary, Root cause. [^jp26]
- [`deps/v8/src/json/json-parser.h` (Node.js v26.15.1)](https://github.com/nodejs/node/blob/v26.15.1/deps/v8/src/json/json-parser.h) — Node.js / V8 project, 2026. Rank 1. Backs: Fix. [^jph26fix]
- [`deps/v8/src/json/json-parser.cc` (Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/json/json-parser.cc) — Node.js / V8 project, 2026. Rank 1. Backs: Summary, Context. [^jp24]
- [`deps/v8/src/handles/handles-inl.h` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/handles/handles-inl.h) — Node.js / V8 project, 2026. Rank 1. Backs: Summary, Root cause. [^handles]
- [`deps/v8/src/api/api.h` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/api/api.h) — Node.js / V8 project, 2026. Rank 1. Backs: Summary, Root cause. [^apih]
- [`deps/v8/src/api/api.cc` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/api/api.cc) — Node.js / V8 project, 2026. Rank 1. Backs: Root cause. [^apic]
- [`tools/v8_gypfiles/features.gypi` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/tools/v8_gypfiles/features.gypi) — Node.js project, 2026. Rank 1. Backs: Context, Root cause. [^gypi]
- [Node.js v26.15.1 release notes](https://github.com/nodejs/node/releases/tag/v26.15.1) — Node.js project, 2026-12-17. Rank 1. Backs: Fix, Timeline. [^rel26151]
- [Node.js v27.0.0-alpha.0.4.0 release notes](https://github.com/nodejs/node/releases/tag/v27.0.0-alpha.0.4.0) — Node.js project, 2026-12-17. Rank 1. Backs: Fix, Timeline. [^rel27a4]
- [ISO C++ Working Draft: Container requirements (`[container.reqmts]`)](https://eel.is/c++draft/container.reqmts) — ISO/IEC JTC1/SC22/WG21, living (read 2026-12-25). Rank 1. Backs: Root cause, Generalized lesson, Takeaways. [^cppstd]
- [GNU `libstdc++` `stl_construct.h` (GCC 14.2.0)](https://github.com/gcc-mirror/gcc/blob/releases/gcc-14.2.0/libstdc++-v3/include/bits/stl_construct.h) — GNU GCC project, 2024. Rank 1. Backs: Summary, Root cause. [^libstdcxx]
- [MSVC STL `xmemory` (`vs-2022-17.12`)](https://github.com/microsoft/STL/blob/vs-2022-17.12/stl/inc/xmemory) — Microsoft, 2024. Rank 1. Backs: Summary, Root cause. [^msvcstl]
- [LLVM `libc++` `libcxx/include/vector` (`llvmorg-19.1.7`)](https://github.com/llvm/llvm-project/blob/llvmorg-19.1.7/libcxx/include/vector) — LLVM project, 2025. Rank 1. Backs: Root cause. [^libcxx]
- Lab Part 1: `research/js-runtime/cve-2026-143945-2026-12-25/` (`out/node-24.22.1.txt`, `out/node-26.15.0.txt`, `out/node-26.15.1.txt`), 2026-12-25. Rank 1. Primary measurement. Backs: Context, Symptom, Root cause, Fix, Generalized lesson, Takeaways. [^lab]
- Lab Part 2: `research/js-runtime/cve-2026-143945-2026-12-25/` (`out/node-26.15.0-part2.txt`, `out/node-26.15.1-part2.txt`), 2026-12-25. Rank 1. Primary measurement. Backs: Symptom, Root cause, Fix. [^lab2]
- [CVE-2026-143945 - Red Hat Customer Portal](https://access.redhat.com/security/cve/cve-2026-143945) — Red Hat Product Security, 2026. Rank 4. Backs: Symptom (Red Hat CVSS 3.1 `8.1` Important / `AC:H` assessment). [^redhat]
- `knowledge/js-runtime/v8-json-parse-handlescope-uaf-deep-dive.md` — the deep dive this case study was synthesized from.

## Related
- [v8-json-parse-handlescope-uaf-deep-dive.md](v8-json-parse-handlescope-uaf-deep-dive.md) — full C++ line trace, GC root analysis, and 41-case lab matrix
- [node-permission-model.md](node-permission-model.md) — why Node.js `--permission` is a seat belt rather than a sandbox
- [v8-memory-and-startup-deep-dive.md](v8-memory-and-startup-deep-dive.md) — V8 heap spaces and GC roots
- [js-runtime index](index.md)
