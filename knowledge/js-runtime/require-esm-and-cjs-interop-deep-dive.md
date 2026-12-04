---
schema: deep-dive/v1
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6.233.17), measured 2026-12-04 natively on Windows 11 Pro x64 and in node:24.22.1-bookworm-slim (linux amd64)", "Node.js 18.20.8 and 20.18.3: the dual and ESM-only packages only, measured 2026-12-04 in node:<version>-bookworm-slim (T-203)", "Node.js 20.19, 22.12+, 25.4+ and 26.14.0: docs history only, not run"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: js-runtime/require-esm-and-cjs-interop.md, on: 2026-12-04 }
tags: [node, esm, commonjs, require-esm, interop, dual-package, top-level-await, conditional-exports, module-sync]
ranked-sources: true
---

# require(esm) and CommonJS/ESM interop in Node.js 24

## Summary
**TL;DR:** Since Node.js 22.12, 20.19 and 23.0, `require()` loads an ECMAScript module (ESM) without a flag, as long as no module in its import graph uses top-level `await`; Node.js calls the feature stable from 24.15.0 (25.4.0 on the 25 line) ✅[^mod24] ✅[^mod26]. On 24.22.1 `require()` returned a sealed namespace object with `default` and the named exports, plus `__esModule: true` when there is a default export; it is a different object from what `import()` returns, but the exported values are the same instances ✅[^lab]. A graph with top-level `await` anywhere throws `ERR_REQUIRE_ASYNC_MODULE`, even after `import()` has already finished evaluating it ✅[^lab]. With require(esm), an ESM-only package loaded through both `import` and `require` ran once, while a classic dual package (`"import"` and `"require"` conditions pointing at two files) loaded two copies whose classes failed `instanceof` across them ✅[^lab].

**Use this when:** a CommonJS (CJS) app or library needs an ESM-only dependency; you decide whether a library still needs to ship both CJS and ESM; you see `ERR_REQUIRE_ASYNC_MODULE`, `ERR_REQUIRE_CYCLE_MODULE` or `ERR_REQUIRE_ESM`; you need `require()` of an ES module to return a single value (`'module.exports'` export).

**Depth:** the rules for when `require()` treats a file as ESM; the namespace shape, `__esModule` and the `'module.exports'` string export; top-level `await` errors and how to locate them; the reverse direction (`import` of CJS, named-export detection, the `'module.exports'` key); the dual package hazard and the `module-sync` condition; the switches (`--no-require-module`, `process.features.require_module`, `--trace-require-module`); version history from the Node.js 24.22.1 and 26.14.0 docs. A 15-case lab ran on Windows 11 and in a Linux container.

## 1. Mental model

**Analogy (analysis, ours):** `import` is a mail order: the parcel may arrive later (asynchronous loading and top-level `await` are allowed). `require()` is a shop counter: you leave with the item now or not at all. require(esm) lets the shop counter hand out ESM items, but only those already on the shelf; an item whose making involves waiting (top-level `await` anywhere in its graph) cannot be sold over the counter, even if a mail order for it already arrived ✅[^lab].

**Concrete artifact** (lab case r01, a CommonJS file calling `require('./point.mjs')`, where `point.mjs` has `export default class Point` and `export function distance`) ✅[^lab]:

```text
[Module: null prototype] {
  __esModule: true,
  default: [class Point],
  distance: [Function: distance]
}
```

## 2. Concept architecture

| Actor | Role |
|---|---|
| CommonJS loader (`require`) | Synchronous. Since require(esm), it hands ESM files to the ESM loader and waits synchronously ✅[^mod24]; the lab's stack shows the hand-off as `loadESMFromCJS` → `ModuleLoader.importSyncForRequire` ✅[^lab] |
| ESM loader (`import`, `import()`) | Asynchronous. Builds a namespace wrapper for CommonJS modules and detects named exports by static analysis ✅[^esm24] |
| Package `"exports"` conditions | Choose the file per caller: `"import"`, `"require"`, `"module-sync"`, `"default"` and others ✅[^pkg24] |
| Switches | `--no-require-module` turns require(esm) off; `process.features.require_module` reports it; `--trace-require-module` prints its uses ✅[^mod24] ✅[^cli24] ✅[^proc24] |

### Version history (from the docs; only 24.22.1 was run)

| Change | Versions | Source |
|---|---|---|
| require(esm) added behind `--experimental-require-module` | v22.0.0, v20.17.0 | ✅[^mod24] |
| No longer behind the flag | v23.0.0, v22.12.0, v20.19.0 | ✅[^mod24] |
| `'module.exports'` interop export supported | v23.0.0, v22.12.0 | ✅[^mod24] |
| No experimental warning by default (still printed by `--trace-require-module`) | v23.5.0, v22.13.0, v20.19.0 | ✅[^mod24] |
| No longer experimental | v24.15.0 per the 24.22.1 docs; v25.4.0 per the 26.14.0 docs | ✅[^mod24] ✅[^mod26] |
| `--no-experimental-require-module` renamed `--no-require-module` | v24.15.0 | ✅[^cli24] |
| `process.features.require_module` | v23.0.0, v22.10.0, v20.19.0 | ✅[^proc24] |
| `--experimental-print-required-tla` prints without evaluating the modules | v24.20.0 | ✅[^cli24] |
| `'module.exports'` key on CommonJS namespaces seen from `import` | v23.0.0 | ✅[^esm24] |

## 3. How it works

### When `require()` treats a file as ESM

`require()` loads a file as ESM when the module is fully synchronous and one of these holds: the extension is `.mjs`; the extension is `.js` and the nearest `package.json` says `"type": "module"`; or the extension is `.js`, the nearest `package.json` does not say `"type": "commonjs"`, and the file contains ESM syntax ✅[^mod24]. Measured: a `.js` file with `export` and a `package.json` without `"type"` loaded through `require()`; the same file under `"type": "commonjs"` threw `SyntaxError: Unexpected token 'export'`, with a warning to set `"type": "module"` or use `.mjs` ✅[^lab].

### What `require()` returns

1. The result is the module namespace object; the default export sits in `.default`, as with `import()` ✅[^mod24].
2. If the module has a default export, the result also carries `__esModule: true`, for tools that compiled ESM to CJS; if the module defines `__esModule` itself, Node.js does not add it. The docs mark this property experimental and tell hand-written CJS not to rely on it ✅[^mod24].
3. Measured on 24.22.1: keys `["__esModule","default","distance"]`, null prototype, `Object.isSealed()` `true`; a module with only `export const answer = 42` had no `__esModule`; a module exporting `__esModule = false` kept `false` ✅[^lab].
4. The object from `require()` was not `===` the namespace from `import()` of the same file (the `__esModule` key is the visible difference), but `default` was the same class in both, so the module ran once ✅[^lab].

### The `'module.exports'` string export

An ES module can choose what `require()` returns by exporting a value under the string name `'module.exports'`: `export { Point as 'module.exports' }` ✅[^mod24]. Named exports are then lost to `require()` callers unless they are attached to the returned value ✅[^mod24]. Measured ✅[^lab]:

| Module | `require()` returned | `const { distance } = require(...)` |
|---|---|---|
| `export { Point as 'module.exports' }` plus `export function distance` | `[class Point]` | `undefined` |
| Same, with `static distance = distance` on the class | `[class Point] { distance: [Function: distance] }` | the function |

`import * as ns` of the first module still saw `["default","distance","module.exports"]` ✅[^lab]: the string export changes only the CommonJS view (analysis, ours).

### Top-level `await`

1. If the required module, or any module it imports, contains top-level `await`, `require()` throws `ERR_REQUIRE_ASYNC_MODULE`; the docs say to use `import()` instead ✅[^mod24].
2. Measured with `a.mjs → b.mjs → c.mjs` and the `await` in `c.mjs`: the error message was `require() cannot be used on an ESM graph with top-level await. Use import() instead. To see where the top-level await comes from, use --experimental-print-required-tla.`, followed by `Required module:` (`a.mjs`) and the `Require stack:` ✅[^lab].
3. With `--experimental-print-required-tla`, the uncaught error was preceded by the location `c.mjs:1` and the line `await Promise.resolve();` ✅[^lab]. The flag acts only on an uncaught error ✅[^mod24].
4. `require()` of the same graph after an `import()` of it had finished still threw `ERR_REQUIRE_ASYNC_MODULE` ✅[^lab]: the check is on the graph, not on whether evaluation is done: when `require()` finds the module already in the load cache and at least instantiated, it calls `throwIfAsyncGraph` before it would return an evaluated module's namespace, and `throwIfAsyncGraph` (defined on `ModuleJobBase`) tests only `hasAsyncGraph`, which `src/module_wrap.cc` computes once from V8's `Module::IsGraphAsync()` ✅[^async-src] (settled on 2026-12-04 by T-203 from the v24.22.1 source; this read "(analysis, ours, from the stack frame `ModuleJobSync.throwIfAsyncGraph`)", marked unverified).

### Cycles

`a.mjs` imports `b.cjs`, which calls `require('./a.mjs')`: `require('./a.mjs')` from a third file threw `ERR_REQUIRE_CYCLE_MODULE: Cannot require() ES Module …/a.mjs in a cycle.` ✅[^lab].

### The reverse: `import` of CommonJS

1. `import` gives a CommonJS module's `module.exports` as the default export; named exports come from a best-effort static analysis of the source, done before the module runs ✅[^esm24].
2. The namespace also has a `'module.exports'` key equal to the default ✅[^esm24]. Measured: `import * as d from './detectable.cjs'` (`exports.name = …; module.exports.other = …`) gave `default`, `'module.exports'`, `name` and `other` ✅[^lab].
3. Exports built at run time (`module.exports = build()`) are not detected: the namespace had only `default` and `'module.exports'`, and `import { name } from './opaque.cjs'` failed with `SyntaxError: Named export 'name' not found. The requested module './opaque.cjs' is a CommonJS module, which may not support all module.exports as named exports.` ✅[^lab].
4. Named exports are copies: live updates and exports added later to `module.exports` are not seen ✅[^esm24].

### Switches

| Switch | Measured on 24.22.1 |
|---|---|
| default | `process.features.require_module` `true`; `require('./x.mjs')` returned `{"x":1}` ✅[^lab] |
| `--no-require-module` | `process.features.require_module` `false`; `require('./x.mjs')` threw `ERR_REQUIRE_ESM: require() of ES Module … not supported.` ✅[^lab] |
| `--no-experimental-require-module` (old name) | Accepted, same result as `--no-require-module` ✅[^lab] |
| `--trace-require-module=all` | Printed `ExperimentalWarning: CommonJS module … is loading ES Module … using require(). Support for loading ES Module in require() is an experimental feature and might change at any time`, although 24.15.0 ended the experimental status ✅[^lab] ✅[^mod24] |

`--no-require-module` also removes `"module-sync"` from the conditions `require()` matches in `"exports"` and `"imports"` ✅[^mod24].

## 4. Worked examples

### Dual package against ESM-only, in one process

Two packages, each exporting a class `Thing` and an object `state`, loaded through `await import(name)` and `createRequire(import.meta.url)(name)` in the same `.mjs` file ✅[^lab]:

| Package | `package.json` `exports` | `import` got | `require` got | Same `Thing` | `instanceof` across | A property set through `import` seen through `require` |
|---|---|---|---|---|---|---|
| `dual-two` | `{ "import": "./esm.mjs", "require": "./cjs.cjs" }` | ESM file | CJS file | no | `false` | no |
| `esm-only` | `"./index.js"` with `"type": "module"` | ESM file | the same ESM module | yes | `true` | yes |

This is the dual package hazard: the instance from `require('pkg')` is not the one from `import pkg from 'pkg'`, so `instanceof` fails and state set on one copy is missing on the other ✅[^pkgex]. The Node.js package guide now flags its own old dual-package advice as outdated since `require(esm)` ✅[^pkgex].

On the older lines 18.20.8 and 20.18.3 (T-203 re-run, a CommonJS consumer calling `require()` and `import()`), `dual-two` behaved as on 24.22.1: the CJS file for `require()`, the ESM file for `import`, two copies with `instanceof` `false`. `require('esm-only')` threw `ERR_REQUIRE_ESM` on both; with `--experimental-require-module`, 20.18.3 loaded it as one module with an `ExperimentalWarning`, and 18.20.8 rejected the flag (`bad option`, exit 9). `process.features.require_module` was `undefined` on both ✅[^t203].

### Porting a CJS library's consumer to an ESM-only dependency

Analysis, ours, from the cases above: on Node.js 20.19+, 22.12+ and 24, `const lib = require('esm-only-lib')` works if the dependency's graph has no top-level `await`; read `lib.default` for a default export unless the dependency exports `'module.exports'`; if it throws `ERR_REQUIRE_ASYNC_MODULE`, run once with `--experimental-print-required-tla` to find the `await`, then switch that call to `await import()`.

## 5. Reference & invariants

| Situation | Result on 24.22.1 |
|---|---|
| `require()` of ESM without top-level `await` | Namespace object, sealed, null prototype ✅[^lab] |
| … with a default export | Adds `__esModule: true` unless the module defines `__esModule` ✅[^mod24] ✅[^lab] |
| … exporting `'module.exports'` | That value; other named exports dropped ✅[^mod24] ✅[^lab] |
| Top-level `await` anywhere in the graph | `ERR_REQUIRE_ASYNC_MODULE`, also after `import()` finished ✅[^lab] |
| ESM ↔ CJS cycle reached through `require()` | `ERR_REQUIRE_CYCLE_MODULE` ✅[^lab] |
| `--no-require-module` | `ERR_REQUIRE_ESM`; `process.features.require_module === false` ✅[^lab] |
| `.js` with ESM syntax under `"type": "commonjs"` | `SyntaxError` plus a warning ✅[^lab] |
| `"module-sync"` condition | Matches for `import`, `import()` and `require()`; the target must be ESM without top-level `await` ✅[^pkg24] |

## 6. Trade-offs, pitfalls & misconceptions

- **"require(esm) returns the default export."** It returns the namespace; use `.default`, or have the module export `'module.exports'` ✅[^mod24] ✅[^lab].
- **"Checking `__esModule` is a safe way to detect ESM."** The docs mark the property experimental and meant for transpiler output; a module can also export its own `__esModule` ✅[^mod24] ✅[^lab].
- **"Once a module was `import()`ed, `require()` of it works."** Not with top-level `await` in its graph ✅[^lab].
- **"Shipping both CJS and ESM files is the safe choice."** It is what causes two copies; an ESM-only package without top-level `await` reached both callers as one module ✅[^lab] ✅[^pkgex]. The cost (analysis, ours): consumers on Node.js older than 20.19 or 22.12, or running with `--no-require-module`, cannot `require()` it; on 20.17–20.18 and 22.0–22.11 they can only with `--experimental-require-module` ✅[^mod24] (corrected on 2026-12-04: the flag-gated releases were not mentioned). Measured on 18.20.8 and 20.18.3: `ERR_REQUIRE_ESM` without the flag, and on 20.18.3 a load with it ✅[^t203] (updated on 2026-12-04 by the T-203 re-run).
- **"`--trace-require-module` output means the feature is still experimental."** The warning text says "experimental" on 24.22.1 although the docs list it as stable since 24.15.0 ✅[^lab] ✅[^mod24].
- Results come from one run per case on 24.22.1; versions 20, 22, 25 and 26 were not run ✅[^lab]. The T-203 re-run added 18.20.8 and 20.18.3 for the dual and ESM-only packages only, one run per case; 20.19+, 22, 25 and 26 are still not run ✅[^t203] (updated on 2026-12-04).

## References
- [Node.js modules docs, "Loading ECMAScript modules using `require()`" (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/modules.md#loading-ecmascript-modules-using-require) — Node.js project, 2026. Rank 1. Backs: §1–§6: version history, conditions for ESM, namespace, `__esModule`, `'module.exports'`, top-level `await`, `--experimental-print-required-tla`, `--no-require-module` and conditions. [^mod24]
- [Node.js modules docs, "Loading ECMAScript modules using `require()`" (current, v26.14.0)](https://nodejs.org/api/modules.html#loading-ecmascript-modules-using-require) — Node.js project, living (read 2026-12-04, v26.14.0). Rank 1. Backs: §2 stable from v25.4.0 on the 25+ line. [^mod26]
- [Node.js ECMAScript modules docs, "Interoperability with CommonJS" (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/esm.md#interoperability-with-commonjs) — Node.js project, 2026. Rank 1. Backs: §2, §3: CommonJS namespaces, `'module.exports'` key, named-export detection and its limits. [^esm24]
- [Node.js packages docs, "Conditional exports" (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/packages.md#conditional-exports) — Node.js project, 2026. Rank 1. Backs: §2, §5: conditions including `"module-sync"`. [^pkg24]
- [Node.js command-line API (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md) — Node.js project, 2026. Rank 1. Backs: §2: `--no-require-module` rename, `--experimental-print-required-tla` change, `--trace-require-module`. [^cli24]
- [Node.js process docs, `process.features.require_module` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/process.md#processfeaturesrequire_module) — Node.js project, 2026. Rank 1. Backs: §2. [^proc24]
- [Node.js package configuration guide, "Dual packages" (commit 01d632c)](https://github.com/nodejs/package-examples/blob/01d632c10d89067a44c4c22b264b2c5a4effce5a/guide/07-dual-packages/README.md) — Node.js package maintenance, pathfinders and loaders teams, 2026 (commit of 2026-04-06; title corrected on 2026-12-04: was "Node.js package shipping patterns, 'Dual CommonJS/ES module packages'", but the guide's `SUMMARY.md` names the guide "Node.js package configuration guide" and this chapter "Dual packages"; the page itself says it is the old `packages.md` text kept temporarily, not to be followed for new packages). Rank 1. Backs: §4, §6: dual package hazard, the note that the old advice is outdated since `require(esm)`. [^pkgex]
- Lab: `research/js-runtime/require-esm-2026-12-04/` (`run-lab.mjs`, `fixtures/`, `README.md`, raw outputs in `out/win-24.22.1/results.txt` and `out/linux-24.22.1/results.txt`), 2026-12-04: Node.js 24.22.1 natively on Windows 11 Pro x64 and in `node:24.22.1-bookworm-slim` (linux amd64, `--network none`), 15 cases, one run each, identical results on both. Rank 1. Primary measurement. Backs: every ✅[^lab]. [^lab]
- Lab re-run for T-203: `research/js-runtime/require-esm-2026-12-04/t203-rerun/` (`run.sh`, `run-t203.mjs`, `consumers/`, `README.md`), 2026-12-04: the lab's `dual-two` and `esm-only` packages loaded by `require()`, `import()` and static `import` in `node:18.20.8-bookworm-slim` (`sha256:f9ab18e3…`), `node:20.18.3-bookworm-slim` (`sha256:ffc11dbf…`) and, as the control, `node:24.22.1-bookworm-slim` (`sha256:be8204d4…`), linux amd64, `--network none`, one run per case. Raw outputs `out/linux-18.20.8/results.txt` and `out/linux-20.18.3/results.txt`: `process.features.require_module` line 10; dual package lines 11 and 20; ESM-only `ERR_REQUIRE_ESM` line 12; with `--experimental-require-module`, 18.20.8 `bad option` and exit 9 lines 26 and 30, 20.18.3 loaded line 30 with the warning at line 32. Rank 1. Primary measurement. Backs: every ✅[^t203]. [^t203]
- [`lib/internal/modules/esm/loader.js` (v24.22.1), lines 260–294](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/modules/esm/loader.js#L260-L294) — Node.js project, 2026. Rank 1. Backs: §3 Top-level `await` item 4 (the async-graph check on a cached module), with `lib/internal/modules/esm/module_job.js` lines 243 and 300–314 and `src/module_wrap.cc` lines 270–278 and 984–997 at the same tag. Excerpt: `research/_audit/t201-sources-2026-12-04/t203-node/node-require-async-graph.txt`. [^async-src]

## Related
- [require-esm-and-cjs-interop.md](require-esm-and-cjs-interop.md) — the concept doc synthesized from this deep dive
- [../javascript/modules/es-modules.md](../javascript/modules/es-modules.md) — ES modules in general (browser-focused)
- [subpath-imports.md](subpath-imports.md) — `package.json` `"imports"`
- [barrel-files.md](barrel-files.md) — re-export files and cycles
- [js-runtime index](index.md)
