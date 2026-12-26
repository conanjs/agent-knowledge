---
schema: topic-index/v1
kind: topic
topic: js-runtime
last-updated: 2026-12-25
---

# JavaScript runtime internals

JavaScript runtime internals covers engine and Node.js behaviors that affect correctness, cancellation, async failures, and hot-path performance. It does not cover package-manager dispatch details; see the legacy Node.js reference below.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [v8-hidden-classes.md](v8-hidden-classes.md) | concept | Object shapes, V8 Maps, inline caches, dictionary mode, and stable-field construction | verified |
| [v8-compiler-pipeline-deep-dive.md](v8-compiler-pipeline-deep-dive.md) | deep-dive | How V8 13.6 in Node.js 24 runs JavaScript through Ignition, Sparkplug, Maglev and TurboFan, why it deoptimizes, how inlining and on-stack replacement work, and which old optimization advice no longer holds, checked in a lab and re-run on nine more builds, Chrome 158 among them: there code stays in Maglev in a hidden tab, in its workers and under Energy Saver, and sometimes in a headless run | verified |
| [v8-object-and-value-representation-deep-dive.md](v8-object-and-value-representation-deep-dive.md) | deep-dive | How V8 13.6 stores numbers, objects, arrays, strings and Maps, when each representation goes slow or comes back, bytes per element, and nine corrected beliefs, measured on Node.js 24.22.1; what pointer compression is for, what it costs, why Chrome has it on and Node.js off, with the same labs run on a pointer-compression Node.js build and in Chrome 158 | verified |
| [v8-memory-and-startup-deep-dive.md](v8-memory-and-startup-deep-dive.md) | deep-dive | How V8 manages memory in Node.js 24 (the scavenger, mark-compact, what keeps memory alive, weak references, external memory, heap flags) and how code gets ready to run (lazy parsing, code cache, snapshots, compile cache), with lab measurements and corrections; retained sizes and heap limits also measured on a pointer-compression Node.js build and in Chrome 158 | verified |
| [v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md](v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md) | deep-dive | Which of the V8-measured performance rules also hold on SpiderMonkey (Firefox 161) and JavaScriptCore (the macOS 26.1 framework's shell, Bun, a WebKit page): 33 engine-neutral checks of time, counts, bytes and liveness on six environments plus the SpiderMonkey shell, a verdict per rule, and the rules that matter mostly on V8 or would mislead elsewhere | verified |
| [promise-rejections.md](promise-rejections.md) | concept | Floating promises, unhandled rejection behavior, and why linting promise handling matters | verified |
| [subpath-imports.md](subpath-imports.md) | concept | `package.json` `imports`: why internal aliases start with `#`, versus `paths`, self-reference and relative paths | verified |
| [private-fields.md](private-fields.md) | concept | `#x` versus TypeScript `private`: runtime privacy, serialization leaks, measured performance | verified |
| [barrel-files.md](barrel-files.md) | concept | Re-export files (`index.ts`): measured load cost, cycles, and the alternative of importing the declaring file | verified |
| [enums-and-literal-unions.md](enums-and-literal-unions.md) | concept | `enum` vs `as const` object, `as const` array and literal union: erasability, measured emit, what a rename breaks, and which to pick (an object for codes the project owns and repeats) | verified |
| [abort-signal.md](abort-signal.md) | concept | AbortController and AbortSignal as a cancellation contract across fetch and own APIs | verified |
| [worker-thread-pools.md](worker-thread-pools.md) | concept | piscina task dispatch, `availableParallelism()` under a container CPU limit, measured worker sizing, and pool statistics that mislead | verified |
| [node-worker-default-heap-limit.md](node-worker-default-heap-limit.md) | concept | The heap limit a Node.js worker gets without `resourceLimits` in a memory-limited container: `clamp(limit ÷ 2, 256 MiB, 2 GiB)` per worker, why several workers can still get the container OOM-killed, measured at 11 limits | verified |
| [piscina-queue-size.md](piscina-queue-size.md) | concept | What piscina's `queueSize` counts (waiting tasks only, minus starting workers), why `maxQueue` is not enforced for tasks with an `AbortSignal`, and how `needsDrain` and `'drain'` really behave, measured on 5.3.2 | verified |
| [node-type-stripping.md](node-type-stripping.md) | reference | Node 24.12+ type stripping: what runs, what fails (enum, namespace, parameter property, `<T>x`, type imports, tsconfig, node_modules) and the one warning text found, measured on 24.22.1 | verified |
| [node-test-runner.md](node-test-runner.md) | reference | The built-in test runner on Node.js 22.23.4, 24.22.1, 25.7.0 and 26.14.0: which features each release has (24.22.1 has more than 25.7.0; 26.14.0 adds `--test-forbid-only` and folder arguments), mocking including timers and modules, snapshots and CRLF, coverage thresholds, reporters, and Windows glob and shell traps, measured on Windows 11 and in an Alpine container | verified |
| [windows-home-links-and-modes.md](windows-home-links-and-modes.md) | reference | Windows in Node 24: `os.homedir()` reads `USERPROFILE`, symlink and junction types, `fs.rename` over a directory, `chmod` as a read-only switch (docs and libuv source; to be run on the Windows runner) | verified |
| [atomic-symlink-swap.md](atomic-symlink-swap.md) | reference | Replacing a directory symlink in one step with `fs.renameSync` (macOS, measured); Windows untested, docs summarized in the Windows doc | verified |
| [yaml-comment-round-trip.md](yaml-comment-round-trip.md) | reference | `yaml` 2.9.1 keeps comments when a tool rewrites a hand-edited file, but not inline-comment spacing (measured) | verified |
| [eslint-nested-config-lookup.md](eslint-nested-config-lookup.md) | reference | Which `eslint.config.*` ESLint 10 uses per file: own folder, then parents; one root `eslint .` runs nested configs (measured) | verified |
| [eslint-custom-rules.md](eslint-custom-rules.md) | reference | Writing an ESLint rule and plugin, testing it with `RuleTester`, typed rules (typescript-eslint 8.73 needs TypeScript below 6.1), and the existing rules that already cover common checks | verified |
| [url-parser-differential-node-git.md](url-parser-differential-node-git.md) | reference | Node `URL` reads `\` as `/` and drops tabs and newlines, git does not: check the exact string (measured) | verified |
| [hash-input-and-realpath-case.md](hash-input-and-realpath-case.md) | reference | Lone surrogates hash the same through createHash, and realpathSync keeps typed case while .native returns disk case (measured) | verified |
| [node-permission-model-deep-dive.md](node-permission-model-deep-dive.md) | deep-dive | The Node.js permission model on 24.22.1, measured on Windows and Linux: scopes and flag versions, enforce and audit mode, `has()` and `drop()`, inheritance to children and workers, every escape hatch (workers, links, fds, `--env-file`, `node:sqlite`, `_debugProcess`, no network scope), `npx`, and the 25–26 changes from the docs | verified |
| [event-loop-ticks-nexttick-and-timers-deep-dive.md](event-loop-ticks-nexttick-and-timers-deep-dive.md) | deep-dive | The four meanings of "tick"; one libuv 1.52 loop iteration from `uv_run`; how `InternalCallbackScope::Close` and `processTicksAndRejections` order `process.nextTick` before microtasks, and why ES modules and code inside `.then` see the reverse; ten order cases measured; `setTimeout(0)` as 1 ms on a millisecond clock; the HTML event loop and the 4 ms nesting clamp measured in Chromium 156; Node's HTTP cork until `nextTick` joining two writes into one chunk | verified |
| [node-permission-model.md](node-permission-model.md) | concept | `--permission` is a seat belt, not a sandbox: what it denies, how audit mode works, and the measured leaks on 24.22.1 (a granted worker reads anything, `--permission` plus `--permission-audit` enforces nothing) | verified |
| [require-esm-and-cjs-interop-deep-dive.md](require-esm-and-cjs-interop-deep-dive.md) | deep-dive | require(esm) on Node.js 24.22.1, measured on Windows and Linux: which files load as ESM, the namespace and `__esModule`, the `'module.exports'` export, top-level `await` and cycle errors, `import` of CommonJS, the dual package hazard against ESM-only, the switches, and the version history from the docs | verified |
| [require-esm-and-cjs-interop.md](require-esm-and-cjs-interop.md) | concept | How `require()` loads ES modules since 20.19 / 22.12: what it returns, why top-level `await` anywhere breaks it, and why an ESM-only package avoids the dual package hazard (measured on 24.22.1) | verified |
| [node-diagnostics-channel-and-reports-deep-dive.md](node-diagnostics-channel-and-reports-deep-dive.md) | deep-dive | `diagnostics_channel`, `TracingChannel` and diagnostic reports on Node.js 24.22.1, measured on Windows, Linux and a 128 MiB container: delivery rules, trace event order, late subscribers, the HTTP, `fetch` (undici), child-process, worker and module channels, report triggers and fields, and why a container OOM leaves no report | verified |
| [node-diagnostics-channel-and-reports.md](node-diagnostics-channel-and-reports.md) | how-to | Trace one request with the built-in channels and a `TracingChannel`, carry a request ID, and capture crash and OOM reports, also inside a memory-limited container | verified |
| [v8-json-parse-handlescope-uaf-deep-dive.md](v8-json-parse-handlescope-uaf-deep-dive.md) | deep-dive | CVE-2026-143945 in Node.js 26 (`26.0.0`–`26.15.0`): V8 14.6 `JsonParser::ParseJsonValue()` early returns (`50eba5e6c269`), forward `~std::vector` teardown on `libstdc++`/MSVC STL vs. `libc++`, `HandleScope` LIFO violation and `DeleteExtensions` UAF, reviver depth cliff, `JsonContinuations` fix (`c00d450dc609` in `26.15.1`), measured in 41 Linux x64 container lab cases | verified |
| [v8-json-parse-handlescope-uaf.md](v8-json-parse-handlescope-uaf.md) | case-study | CVE-2026-143945 in Node.js 26: why caught `JSON.parse()` `SyntaxError`s still corrupt V8 handle memory, how the `JsonContinuations` fix in `26.15.1` closes it, and why `try/catch`, body parsers, `--permission`, and reverse proxies do not replace upgrading | verified |
| [Node.js / nvm / corepack / pnpm / yarn Architecture](../nodejs/node-nvm-corepack-pnpm-yarn-architecture.md) | legacy | Windows Node.js toolchain dispatch and Corepack behavior | — |

## Subtopics
| Subtopic | Summary |
|---|---|
| [event-loop-blocking/](event-loop-blocking/index.md) | Detecting and measuring event-loop blocking in Node.js, Bun, Deno and browsers, and whether a download needs a worker: two deep dives measured on 2026-12-03 and four typed docs |
| [node-security/](node-security/index.md) | Q4 2026 Node.js security internals (Oct–Dec 2026): native memory & re-entrancy (`CVE-2026-143941`, `111497`, `123864`), TLS identity/renegotiation/resumption/destroy (`CVE-2026-143942`, `143943`, `143947`, `144277`, `144276`, `144283`), OpenSSL PEM blocking & DNS NUL truncation (`CVE-2026-143948`, `105482`), Permission Model TOCTOU/near-heap-limit & Worker `blockList` drop (`CVE-2026-143946`, `123873`, `143949`), plus a unified triage reference matrix (4 deep dives + 1 reference, lab-measured on 2026-12-25) |

## References
- [V8 documentation](https://v8.dev/docs) — V8 team, living. Backs: topic scope.
- [Node.js API documentation](https://nodejs.org/api/) — Node.js project, living. Backs: topic scope.

## Related
- `operations/` — runtime configuration and logging practices that surround Node.js applications.
- `web-apis/` — HTTP API surface practices.
- `nodejs/node-nvm-corepack-pnpm-yarn-architecture.md` — legacy Node.js toolchain reference.
