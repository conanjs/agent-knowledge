---
schema: knowledge-doc/v1
type: concept
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1, measured 2026-12-04 on Windows 11 x64 and in node:24.22.1-bookworm-slim (linux amd64)", "Node.js 18.20.8 and 20.18.3: the dual and ESM-only packages only, measured 2026-12-04 in node:<version>-bookworm-slim (T-203)", "Node.js 20.19+, 22.12+, 25 and 26.14.0 from the docs' history, not run"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [node, esm, commonjs, require-esm, interop, dual-package, top-level-await]
derived-from: [js-runtime/require-esm-and-cjs-interop-deep-dive.md]
ranked-sources: true
---

# require(esm): loading ES modules from CommonJS in Node.js

## Summary
**TL;DR:** From Node.js 20.19, 22.12 and 23.0, `require()` loads an ECMAScript module (ESM) synchronously and returns its namespace object, unless top-level `await` appears anywhere in its import graph, which throws `ERR_REQUIRE_ASYNC_MODULE` ✅[^mod24]. On 24.22.1 the result held `default`, the named exports and `__esModule: true` (when there is a default export), and a package shipped only as ESM reached `import` and `require` callers as one module instance, while a classic dual CommonJS/ESM package loaded two ✅[^lab].
**Use this when:** a CommonJS (CJS) codebase needs an ESM-only dependency; you choose how a library ships; you meet `ERR_REQUIRE_ASYNC_MODULE`, `ERR_REQUIRE_CYCLE_MODULE` or `ERR_REQUIRE_ESM`.
**Not this doc:** ES modules in browsers → [../javascript/modules/es-modules.md](../javascript/modules/es-modules.md); every case, the version table and the switches → [require-esm-and-cjs-interop-deep-dive.md](require-esm-and-cjs-interop-deep-dive.md).

## Problem
Before require(esm), a CJS caller could reach ESM only through asynchronous `import()`, so libraries shipped two copies (CJS and ESM) chosen by `"require"` and `"import"` conditions ✅[^pkgex]. When an application loads both copies, `instanceof` fails across them and state set on one is missing on the other: the dual package hazard ✅[^pkgex] ✅[^lab]. require(esm) removes the reason for two copies, but it brings its own surprises: the value returned is a namespace, not the default export, and any top-level `await` deep in a dependency breaks `require()` ✅[^mod24] ✅[^lab].

## Mental model
**Analogy:** `import` is a mail order that may arrive later; `require()` is a shop counter where you leave with the item now. require(esm) lets the counter sell ESM items, except those whose making involves waiting (top-level `await`) (analysis, ours).

**Artifact** (lab case r01, fixture `ns/` simplified: class and function bodies and the `util.inspect` call left out, output joined on one line) ✅[^lab]:

```js
// point.mjs
export default class Point {}
export function distance() {}
// main.cjs
console.log(require('./point.mjs'));
// [Module: null prototype] { __esModule: true, default: [class Point], distance: [Function: distance] }
```

## How it works
Actors: the CommonJS loader (`require`, synchronous), the ESM loader (`import`, asynchronous) and the package's `"exports"` conditions.

1. **Which files count as ESM.** `.mjs`; `.js` under `"type": "module"`; or `.js` with ESM syntax when the nearest `package.json` does not say `"type": "commonjs"` ✅[^mod24]. Under `"type": "commonjs"`, ESM syntax gave `SyntaxError: Unexpected token 'export'` ✅[^lab].
2. **Synchronous evaluation.** The CommonJS loader asks the ESM loader to link and run the graph synchronously; if any module in it has top-level `await`, it throws `ERR_REQUIRE_ASYNC_MODULE` ✅[^mod24]. `--experimental-print-required-tla` prints where the `await` is when the error is uncaught ✅[^mod24] ✅[^lab].
3. **The value.** The namespace object, default in `.default`; `__esModule: true` is added when there is a default export and the module does not define `__esModule` itself ✅[^mod24] ✅[^lab]. An `export { X as 'module.exports' }` makes `require()` return `X` instead, and drops the other named exports unless they are properties of `X` ✅[^mod24] ✅[^lab].
4. **One module instance.** `require()` and `import()` of the same file share the module: the default class was identical, although the two namespace objects were not `===` ✅[^lab].
5. **The reverse direction.** `import` of CJS gives `module.exports` as default and as a `'module.exports'` key, plus named exports found by static analysis; exports built at run time are not found ✅[^esm24] ✅[^lab].
6. **Turning it off.** `--no-require-module` makes `process.features.require_module` `false` and `require()` of ESM throw `ERR_REQUIRE_ESM` ✅[^lab]; it also drops the `"module-sync"` condition from `require()` resolution ✅[^mod24].

## Worked example
A CJS service on Node.js 24.22.1 needs a dependency that ships only ESM (lab fixtures `dual/` and `tla/`).

1. `const { Thing, state } = require('esm-only')` works (the lab called `require` through `createRequire(import.meta.url)` in an `.mjs` file, `dual/main.mjs`, which is the same CommonJS `require()`; corrected on 2026-12-04: the step read as if a `.cjs` service had been run); `Thing` is the same class an `import` elsewhere in the process gets, so `new Thing() instanceof Thing` holds across both and `state` is shared ✅[^lab].
2. The same consumer of the old dual package `dual-two` (`"import": "./esm.mjs"`, `"require": "./cjs.cjs"`) gets a second copy: `instanceof` across the two was `false`, and a property set through the `import` copy was missing in the `require` copy ✅[^lab].
3. The dependency adds a top-level `await` three modules deep (`a.mjs → b.mjs → c.mjs`). `require('./a.mjs')` now throws `ERR_REQUIRE_ASYNC_MODULE … Use import() instead.` with `Required module:` naming `a.mjs` ✅[^lab].
4. `node --experimental-print-required-tla main.cjs` points at `c.mjs:1`, `await Promise.resolve();` ✅[^lab]. The fix is `await import()` at that call site, or removing the top-level `await` from the dependency ✅[^mod24].

## Edge cases
| Case | What happens (24.22.1) | Why |
|---|---|---|
| `require()` after `import()` already evaluated a graph with top-level `await` | Still `ERR_REQUIRE_ASYNC_MODULE` ✅[^lab] | The graph is checked, not its state: for a module already in the load cache and at least instantiated, `require()` calls `throwIfAsyncGraph` before it returns an evaluated module's namespace, and that check reads only `hasAsyncGraph`, V8's `IsGraphAsync()` for the graph, computed once ✅[^async-src] (settled on 2026-12-04 by T-203 from the v24.22.1 source; this read "(analysis, ours)", marked unverified) |
| ESM imports CJS that `require()`s the same ESM | `ERR_REQUIRE_CYCLE_MODULE` ✅[^lab] | Node.js throws when `require()` reaches an ES module whose evaluation has not finished; the docs give the reason that ES modules cannot be evaluated while they are already being evaluated, and say a `require()` done lazily in an inner function avoids the error ✅[^errors24] ✅[^cycle-src] (corrected on 2026-12-04 by T-203, from the v24.22.1 docs and source: this read "A cycle cannot be loaded synchronously (analysis, ours)", marked unverified) |
| Module exports its own `__esModule` | Kept as written (`false` stayed `false`) ✅[^lab] | Node.js adds the key only when absent ✅[^mod24] |
| `export { P as 'module.exports' }` without static properties | `const { distance } = require(...)` is `undefined` ✅[^lab] | Named exports are dropped for CJS callers ✅[^mod24] |
| `import { name } from './opaque.cjs'` where `module.exports = build()` | `SyntaxError: Named export 'name' not found …` ✅[^lab] | Static analysis cannot see run-time exports ✅[^esm24] |
| `--trace-require-module=all` | Prints an `ExperimentalWarning` calling the feature experimental ✅[^lab] | The warning text was not updated (analysis, ours) when the docs marked the feature stable in 24.15.0 ✅[^mod24] |
| `--no-experimental-require-module` (old name) | Still accepted, same effect as `--no-require-module` ✅[^lab] | Renamed in 24.15.0 ✅[^cli24] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Ship ESM only, no top-level `await` | One module instance for `import` and `require` callers ✅[^lab] | Unusable by `require()` on Node.js before 20.19 / 22.12 (on 20.17–20.18 and 22.0–22.11 only with `--experimental-require-module`) or with `--no-require-module` ✅[^mod24] ✅[^lab]. Measured on older lines: `require()` of the lab's ESM-only package threw `ERR_REQUIRE_ESM` on 18.20.8 and 20.18.3; 20.18.3 loaded it with `--experimental-require-module` and an `ExperimentalWarning`, and 18.20.8 rejected that flag as a bad option ✅[^t203] |
| Ship CJS and ESM through `"require"` / `"import"` | Works on old Node.js versions: on 18.20.8 and 20.18.3, `require()` of the lab's dual package loaded its CJS file and `import` its ESM file, as two copies (`instanceof` across them `false`), as on 24.22.1; versions before 18 were not run ✅[^t203] (settled on 2026-12-04 by the T-203 re-run; this read "(analysis, ours)", marked unverified) | Dual package hazard ✅[^pkgex] ✅[^lab] |
| ESM with `"module-sync"` condition | One ESM file matched by `import` and `require` ✅[^pkg24] | Throws for `require()` if its graph gains top-level `await` ✅[^pkg24] |

## Takeaways
- Do not use top-level `await` in a library meant to be `require()`d; one deep `await` breaks every CJS consumer. [rule-candidate]
- New libraries for Node.js 20.19+ / 22.12+ can ship ESM only and avoid the dual package hazard. [rule-candidate]
- When `require()`ing ESM, read `.default` for the default export unless the module exports `'module.exports'`.
- Do not test `__esModule` in hand-written CJS; the docs reserve it for transpiler output.

## Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Node.js modules docs, "Loading ECMAScript modules using `require()`" (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/modules.md#loading-ecmascript-modules-using-require) — Node.js project, 2026. Rank 1. Backs: Summary, Problem, How it works, Worked example, Edge cases, Trade-offs. [^mod24]
- [Node.js ECMAScript modules docs, "Interoperability with CommonJS" (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/esm.md#interoperability-with-commonjs) — Node.js project, 2026. Rank 1. Backs: How it works 5, Edge cases. [^esm24]
- [Node.js packages docs, "Conditional exports" (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/packages.md#conditional-exports) — Node.js project, 2026. Rank 1. Backs: Trade-offs (`"module-sync"`). [^pkg24]
- [Node.js command-line API (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md) — Node.js project, 2026. Rank 1. Backs: Edge cases (flag rename). [^cli24]
- [Node.js package configuration guide, "Dual packages" (commit 01d632c)](https://github.com/nodejs/package-examples/blob/01d632c10d89067a44c4c22b264b2c5a4effce5a/guide/07-dual-packages/README.md) — Node.js package maintenance, pathfinders and loaders teams, 2026 (commit of 2026-04-06; title corrected on 2026-12-04: was "Node.js package shipping patterns, 'Dual CommonJS/ES module packages'", but the guide's `SUMMARY.md` names the guide "Node.js package configuration guide" and this chapter "Dual packages"; the page itself says it is the old `packages.md` text kept temporarily, not to be followed for new packages). Rank 1. Backs: Problem, Trade-offs (dual package hazard). [^pkgex]
- Lab: `research/js-runtime/require-esm-2026-12-04/` (`run-lab.mjs`, `fixtures/`, `README.md`, `out/win-24.22.1/results.txt`, `out/linux-24.22.1/results.txt`), 2026-12-04, Node.js 24.22.1 on Windows 11 x64 and in `node:24.22.1-bookworm-slim`, 15 cases, one run each. Rank 1. Primary measurement. Backs: every ✅[^lab]. [^lab]
- Lab re-run for T-203: `research/js-runtime/require-esm-2026-12-04/t203-rerun/` (`run.sh`, `run-t203.mjs`, `consumers/`, `README.md`), 2026-12-04: the lab's `dual-two` and `esm-only` packages loaded by `require()`, `import()` and static `import` in `node:18.20.8-bookworm-slim` (`sha256:f9ab18e3…`), `node:20.18.3-bookworm-slim` (`sha256:ffc11dbf…`) and, as the control, `node:24.22.1-bookworm-slim` (`sha256:be8204d4…`), linux amd64, `--network none`, one run per case. Raw outputs `out/linux-18.20.8/results.txt` and `out/linux-20.18.3/results.txt`: dual package lines 11 (CommonJS consumer) and 20 (static import); ESM-only `ERR_REQUIRE_ESM` line 12; with `--experimental-require-module`, 18.20.8 `bad option` line 30, 20.18.3 loaded line 30 with the warning at line 32. Rank 1. Primary measurement. Backs: every ✅[^t203]. [^t203]
- [`lib/internal/modules/esm/loader.js` (v24.22.1), lines 260–294](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/modules/esm/loader.js#L260-L294) — Node.js project, 2026. Rank 1. Backs: Edge cases (the async-graph check on a cached module), with `lib/internal/modules/esm/module_job.js` lines 300–314 and `src/module_wrap.cc` lines 270–278 at the same tag. Excerpt: `research/_audit/t201-sources-2026-12-04/t203-node/node-require-async-graph.txt`. [^async-src]
- [`lib/internal/modules/cjs/loader.js` (v24.22.1), lines 1080–1089](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/modules/cjs/loader.js#L1080-L1089) — Node.js project, 2026. Rank 1. Backs: Edge cases (where `ERR_REQUIRE_CYCLE_MODULE` is thrown: a required ES module not yet evaluated), with `lib/internal/modules/esm/loader.js` lines 318–334 at the same tag. Excerpt: `research/_audit/t201-sources-2026-12-04/t203-node/node-require-cycle.txt`. [^cycle-src]
- [Node.js errors docs, `ERR_REQUIRE_CYCLE_MODULE` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/errors.md#err_require_cycle_module) — Node.js project, 2026. Rank 1. Backs: Edge cases (why a cycle through `require(esm)` is refused, and the lazy-`require()` way out). Excerpt: `research/_audit/t201-sources-2026-12-04/t203-node/node-require-cycle.txt`. [^errors24]
- `knowledge/js-runtime/require-esm-and-cjs-interop-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- [require-esm-and-cjs-interop-deep-dive.md](require-esm-and-cjs-interop-deep-dive.md)
- [../javascript/modules/es-modules.md](../javascript/modules/es-modules.md)
- [subpath-imports.md](subpath-imports.md)
- [js-runtime index](index.md)
