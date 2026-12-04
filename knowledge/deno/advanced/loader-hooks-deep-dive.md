---
schema: deep-dive/v1
topic: deno/advanced
status: draft
applies-to: ["Deno 2.9.8 (registerHooks since 2.8.0, --import/--preload since 2.4.0)", "Node.js module.registerHooks as documented on nodejs.org/api, read 2026-12-04"]
last-updated: 2026-12-04
synthesized-into:
  - { path: deno/advanced/loader-hooks.md, on: 2026-12-04 }
tags: [deno, loader-hooks, registerHooks, node-module, resolve-hook, load-hook, preload, import-flag, virtual-modules, module-aliasing, test-mocks, lifo]
ranked-sources: true
---

# Deno loader hooks with module.registerHooks, end to end

## Summary
**TL;DR:** Deno 2.8.0 added the Node.js `module.registerHooks()` API (application programming interface): a synchronous `resolve` hook that turns an import specifier into a URL (uniform resource locator) and a `load` hook that returns the source and format for that URL. Hooks are best installed from a separate loader file passed with `--import` (alias `--preload`), work under `deno run`, `deno test`, `deno bench` and `deno serve`, and chain last in, first out (LIFO). In the 2.9.8 lab, virtual modules, a `.txt` file served as JSON (JavaScript Object Notation), and a test mock all worked; three traps showed up: a static import of a bare name missing from `deno.json` fails before any hook function is called (with a loader that registers only a resolve hook), `npm:` specifiers that appear only in hook-generated source fail with `Could not find constraint` until the package is mapped in `deno.json` and fetched once with network access, and `module.register()` exists but silently does nothing.
**Use this when:** you want module aliasing, virtual modules, a custom file format or test mocks in Deno without editing the importing code, or a Node.js loader does not behave the same under Deno.
**Depth:** the API shape and both hooks; preloading with `--import`; chaining order; how Deno's ahead-of-time module graph limits what hooks can do; version history from the release notes; six lab cases plus three follow-ups in Deno 2.9.8, each with raw output; a failure matrix.

## 1. Mental model

**Analogy:** think of module loading as a post office. The **resolve hook** is the address desk: a letter addressed "greeting" gets a full street address written on it. The **load hook** is the sorting room: for a given address it may hand over the real parcel from the shelf or a parcel it made up on the spot. Several clerks can stand in a line at each desk; the clerk who arrived last serves first and may pass the letter back down the line.

The catch in Deno: before the post office opens, a planner reads every address written on the outside of the letters (the static module graph) and refuses to open if one of them is unknown. Clerks only see letters that got past the planner.

| Term | Plain-English analogy | Concrete artifact (lab, Deno 2.9.8) |
|---|---|---|
| Specifier | The address as written on the letter | `"virtual:config"`, `"./words.txt"`, `"greeting"` |
| `resolve` hook | Address desk: writes the full address | `return nextResolve("./greeting-impl.mjs", context)` |
| `load` hook | Sorting room: hands over the parcel | `return { format: "json", source: JSON.stringify({ lines }), shortCircuit: true }` |
| `shortCircuit: true` | "I handled it, do not ask the clerks behind me" | Required when a hook does not call `next*()` |
| Loader file | The clerk's badge pinned on before opening | `deno run --import ./loader.mjs main.mjs` |
| LIFO chain | Last clerk in serves first | `--import a.mjs --import b.mjs` → `[B]` prints before `[A]` |

## 2. Concept architecture

Four actors take part in loading one module when hooks are installed:

- **The Deno CLI (command-line interface)** — its job: build the module graph from static imports and `deno.json` before code runs, via its resolver and the lockfile.
- **The loader file** — its job: install hooks before the entry module's imports evaluate, via `registerHooks()` in a file passed with `--import`.
- **The hook chain** — its job: map a specifier to a URL and a URL to source, via `resolve` and `load` functions called last-registered first.
- **Deno's default resolver and loader** — its job: handle anything the chain passes on, via the `nextResolve()` / `nextLoad()` call at the end of the chain.

```
[deno CLI — before run]       [loader file — first]      [hook chain — per import]        [default — last]
read main.mjs + deno.json
build static graph ──unknown bare name──▶ error, exit 1 (no hook ever runs)
        │ ok
        ▼
run --import files ─────────▶ registerHooks({resolve,load})
        │
        ▼
evaluate main.mjs: import "x" ───────────────────────▶ resolve(x) (last registered first)
                                                         │ nextResolve? ──────────────────▶ default resolve
                                                         ▼
                                                       load(url)  ── nextLoad? ───────────▶ read file
                                                         │
                                                         ▼
                                                       {format, source} → module evaluates
```

(Corrected on 2026-12-04 from the Deno 2.9.8 source: the diagram draws the static graph step before the `--import` files run. In 2.9.8 `deno run` evaluates the `--import` files first, then loads the entry module; loading it builds and checks its static graph with Deno's own resolver before V8 asks the resolve hook about any import ✅[^src-graph]. So the hooks are already registered when the graph step rejects an unknown bare name; what the graph step precedes is every call to a hook function. With a load hook registered, 2.9.8 makes that graph step best-effort and ignores its errors ✅[^src-graph]; that case was not run.)

## 3. How it works

### 3.1 The API
1. `registerHooks({ resolve, load })` comes from `node:module`; both hooks are optional, and the call returns an object whose `deregister()` removes them ✅[^hooks] ✅[^node]. Since 2.9.0 a call with neither hook is allowed ✅[^v290].
2. `resolve(specifier, context, nextResolve)` receives `context.conditions`, `context.parentURL` and `context.importAttributes`, and returns `{ url, shortCircuit }` ✅[^hooks]; Node.js also allows `format` (a hint for `load`) and `importAttributes` in the result ✅[^node].
3. `load(url, context, nextLoad)` receives `context.format`, `context.conditions` and `context.importAttributes`, and returns `{ source, format, shortCircuit }` ✅[^hooks]. The Deno page lists the formats `"module"`, `"commonjs"` and `"json"` ✅[^hooks]; Node.js lists more (`builtin`, `wasm`, `module-typescript` and others) ✅[^node], and Deno's page does not say whether it accepts those.
4. Every hook must either call its `next*()` function or return `shortCircuit: true`; the Deno page states "You must do one or the other." ✅[^hooks]. Node.js throws when a hook does neither ✅[^node].
5. The hooks are synchronous and run in the same thread as the application, for both ES modules (ECMAScript modules, `import`) and CommonJS (`require()`) ✅[^hooks].

### 3.2 Installing the hooks before anything imports
1. Hooks can be registered in the entry file, but the docs recommend a separate loader file preloaded with `--import`, an alias of `--preload`, so the hooks exist before any import runs ✅[^hooks]. The lab confirmed only that 2.9.8 accepts the alias: `--preload ./loader.mjs` and `--import ./loader.mjs` gave the same output in case c1 ✅[^run]. (Corrected on 2026-12-04: this read as proof that `--preload` installs the hooks, but in c1 both runs fail at the graph step, before any hook can run, so the identical output says nothing about the hooks; that `--preload` preloads them rests on the docs.)
2. The flag is available on `deno run`, `deno test`, `deno bench` and `deno serve`, and it can be repeated; loaders register in the order given ✅[^hooks]. The lab ran a mock loader under `deno test --import` (case c3) ✅[^run].
3. The `--preload`/`--import` flag itself arrived in 2.4.0 ✅[^v240]; 2.6.0 made `deno compile` honour `--preload` ✅[^v260]; 2.8.1 allowed `npm:` specifiers in `--preload` and `--import` ✅[^v281]; 2.9.2 made preload modules run under `--watch` ✅[^v292].

### 3.3 Chaining
1. Hooks form a chain run in LIFO (last in, first out) order: the hook registered last is called first and reaches earlier hooks through `next*()` ✅[^hooks] ✅[^node].
2. With repeated `--import` flags, the files register in the order given, which is the reverse of the order in which their hooks run ✅[^hooks]. In the lab, `--import ./loader-a.mjs --import ./loader-b.mjs` printed `[B] load hook called, calling next` before `[A] load hook called` ✅[^run].

### 3.4 Why Deno's module graph limits hooks
1. Deno analyses the module graph before execution, so `jsr:`, `npm:` and `https:` specifiers that appear only in hook-generated source are not resolved automatically; the error reads `Could not find constraint '<name>' in the list of packages.` ✅[^hooks].
2. The documented fix is to declare the package in the `imports` map of `deno.json` and import the mapped name; the docs call the error working as designed, because dependency resolution is driven by the lockfile ✅[^hooks].
3. The same ahead-of-time step also rejects a static import of a bare name that `deno.json` does not declare: case c1 failed with `error: Import "greeting" not a dependency` both with and without the loader, so the resolve hook never ran ✅[^run] (inferred: c1's loader logs nothing, and the error is identical to the run without it; had the hook run, it would have re-pointed `greeting`). The 2.9.8 source confirms that the cause is the graph step: the entry module is prepared by building its module graph with Deno's own resolver and validating its roots, and an error there fails the load; the resolve hook is called only afterwards, from V8's resolve callback ✅[^src-graph]. c1's loader registers only a resolve hook, so the validation error stands; with a load hook registered, the same preparation is best-effort and its errors are dropped ✅[^src-graph] (not run). (Updated on 2026-12-04 from the T-201 source reading: this read "That the cause is the graph step is our reading of the two outputs being identical ⚠️ unverified (analysis, ours).") Two ways round it worked: declare the bare name in `imports` and let the hook re-point it (case c1map), or reach it through dynamic `import()` (case c1, `main-dynamic.mjs`) ✅[^run].
4. A module that only the hooks know about is outside the statically checked graph, so reading it needs `--allow-read`: the dynamic `import("greeting")` failed with `Requires read access to "/w/c1/greeting-impl.mjs"` until the flag was added ✅[^run].
5. A `virtual:` specifier in a static import passed the graph step and was served by the hooks (case c2) ✅[^run]. (Note added on 2026-12-04: c2's loader also registers a load hook, and with a load hook 2.9.8 ignores graph-step errors (§2 note) ✅[^src-graph]; so c2 shows that the hooks served `virtual:`, not that `virtual:` passes the graph step on its own; that was not run.)

### 3.5 `module.register()`, the asynchronous API
1. The docs say Deno does not implement the asynchronous `module.register()` API and point to `registerHooks()` instead ✅[^hooks].
2. In 2.9.8 the named export still exists: `typeof register` printed `function`, and calling it did not throw ✅[^run]. Its hooks never ran: an `import("virtual:async")` that only the registered file could serve failed with `Unsupported scheme "virtual"`, and the hook's log line never printed ✅[^run]. `Module.register` and the default export's `register` were `undefined` ✅[^run]; 2.8.3 removed a `Module.register` stub ✅[^v283].
3. So feature detection on `typeof register === "function"` gives a false positive in 2.9.8 ✅[^run]; check for `registerHooks` instead.
4. The 2.8.0 and 2.8.1 release notes list `register()` fixes, including an `--experimental-loader` flag (§3.6) ✅[^v280] ✅[^v281]. Whether asynchronous `register()` hooks ran in any 2.8.x release was not tested (it needs a 2.8.x image). In 2.9.8, `deno run` does not accept the flag: `--experimental-loader ./hooks.mjs`, `--experimental-loader=./hooks.mjs` and `--loader ./hooks.mjs` each failed with `error: unexpected argument '…' found`, exit 1, and neither `deno --help` nor `deno run --help` mentions a loader ✅[^rerun]. Given through `NODE_OPTIONS="--experimental-loader ./hooks.mjs"`, or as Node-style arguments to a spawned `process.execPath`, the flag was dropped without a message: the program ran, and the async hooks never served `virtual:async` ✅[^rerun]. The "not implemented" statement above holds for the docs page and the 2.9.8 lab. (Updated on 2026-12-04 from the T-200 re-run, case D5: this read "Whether asynchronous `register()` hooks ran in any 2.8.x release, or whether `--experimental-loader` still works in 2.9.8, was not tested; the 'not implemented' statement above holds for the docs page and the 2.9.8 lab.")

### 3.6 Version history (release notes)
| Version | Change | Source |
|---|---|---|
| 2.4.0 | `--preload` / `--import` flag added | ✅[^v240] |
| 2.6.0 | `deno compile` supports `--preload` | ✅[^v260] |
| 2.8.0 | `module.registerHooks()` for CommonJS, then ESM `import()` support; `registerHooks()` in compiled binaries; fix for custom file type loaders. The same notes also list `module.register()` fixes: no panic when importing built-ins after `register()` (#33920), and `register()` hooks run in worker threads with a new `--experimental-loader` flag (#33906) | ✅[^v280] |
| 2.8.1 | `npm:` specifiers allowed in `--preload` and `--import`; `register` attached as a static on `Module` (#34305) | ✅[^v281] |
| 2.8.3 | `Module.register` stub no longer exposed; static module loads unblocked when `registerHooks` is active | ✅[^v283] |
| 2.9.0 | `registerHooks` with no hook allowed; import attributes and custom module types in ESM hooks; resolve hook works for nested imports | ✅[^v290] |
| 2.9.2 | Preload modules run under `--watch` | ✅[^v292] |

## 4. Worked examples

All cases ran on 2026-12-04 in `denoland/deno:alpine-2.9.8` (`deno 2.9.8 (stable, release, x86_64-unknown-linux-gnu)`, V8 15.0.245.2-rusty, TypeScript 6.0.3) with `--network none`; scripts and raw output are in `research/deno/loader-hooks-2026-12-04/` ✅[^run].

### 4.1 Virtual module and a `.txt` file served as JSON (case c2)
`loader.mjs` resolves `virtual:config` itself and, in `load`, turns any `.txt` URL into JSON:

```js
load(url, context, nextLoad) {
  if (url === "virtual:config")
    return { format: "module", source: 'export default { mode: "virtual", port: 8080 };', shortCircuit: true };
  if (url.endsWith(".txt")) {
    const lines = readFileSync(fileURLToPath(url), "utf8").trim().split("\n");
    return { format: "json", source: JSON.stringify({ lines }), shortCircuit: true };
  }
  return nextLoad(url, context);
}
```

```console
$ deno run --allow-read --import ./loader.mjs main.mjs
config: {"mode":"virtual","port":8080}
words: {"lines":["alpha","beta","gamma"]}
[exit 0]
```
`main.mjs` imports the text file with `with { type: "json" }`; the dynamic `import()` form gave the same output ✅[^run].

### 4.2 Test mock under `deno test --import` (case c3)
`service.mjs` imports `getUser` from `./db.mjs`, whose real version throws. `mock-loader.mjs` replaces the source of any URL ending in `/db.mjs`:

```console
$ deno test --import ./mock-loader.mjs service_test.mjs
userName uses the mocked db ... ok (20ms)
ok | 1 passed | 0 failed (25ms)
$ deno test service_test.mjs
error: Error: real database called
FAILED | 0 passed | 1 failed (4ms)
```
✅[^run]

### 4.3 Aliasing a bare name (cases c1, c1map)
```console
$ deno run --import ./loader.mjs main.mjs            # c1: "greeting" not in deno.json
error: Import "greeting" not a dependency
[exit 1]
$ deno run --import ./loader.mjs main.mjs            # c1map: "greeting" mapped to a placeholder
[resolve] greeting
hello, V (from greeting-impl.mjs)
$ deno run main.mjs                                  # c1map without the loader
hello, V (from greeting-placeholder.mjs)
```
✅[^run]

### 4.4 `npm:` in generated source (cases c4, c4b)
```console
$ GEN_SRC='import _ from "npm:lodash-es@latest"; export default _;' deno run --allow-env --import ./loader.mjs main.mjs
error: Uncaught (in promise) TypeError: Could not find constraint 'lodash-es@latest' in the list of packages.
$ GEN_SRC='import os from "node:os"; export const arch = os.arch();' deno run --allow-env --allow-sys --import ./loader.mjs main.mjs
loaded: [ "arch" ]
```
A `node:` built-in in generated source works; an `npm:` one does not ✅[^run]. With `"lodash-es": "npm:lodash-es@4"` in `deno.json` and the generated source importing `"lodash-es"` (case c4b), the offline lab still printed `Could not find constraint 'lodash-es@4'`, because the package was never fetched into the cache or lockfile ✅[^run]. The docs back the fix ✅[^hooks], and a T-200 re-run showed it working: `deno install` with network access fetched `lodash-es` 4.18.1 and wrote `deno.lock`, then the c4b command with `--network none` printed `loaded: [ "default" ]`, exit 0, and generated source calling `chunk([1, 2, 3, 4], 2)` printed `[[1,2],[3,4]]` ✅[^dl]. With the lockfile but an empty `DENO_DIR`, the error became `[ERR_MODULE_NOT_FOUND] Cannot find module 'file:///deno-dir/npm/registry.npmjs.org/lodash-es/4.18.1/index.js'` ✅[^dl]. (Updated on 2026-12-04 from the T-200 re-run, case D9: this read "Whether the documented fix then works after a `deno install` with network access was not run: it needs `lodash-es` from the npm registry.")

### 4.5 LIFO order (case c5)
```console
$ deno run --import ./loader-a.mjs --import ./loader-b.mjs main.mjs
[B] load hook called, calling next
[A] load hook called
[A] got back from next
[B] next returned: export default "from A";
result: from A
$ deno run --import ./loader-b.mjs --import ./loader-a.mjs main.mjs
[A] load hook called
[B] load hook called, calling next
[B] next returned: export default "original";
[A] got back from next
result: from A
```
In the swapped run, A is last registered, runs first, calls `nextLoad` (B, which reads the real file), then replaces the result ✅[^run].

## 5. Reference & invariants

| Item | Value | Source |
|---|---|---|
| Import | `import { registerHooks } from "node:module"` | ✅[^hooks] |
| `resolve` result | `{ url, shortCircuit }` (Node.js also: `format`, `importAttributes`) | ✅[^hooks] ✅[^node] |
| `load` result | `{ source, format, shortCircuit }`; `source` is `string \| Buffer \| null` on the Deno page | ✅[^hooks] |
| Formats listed by Deno | `"module"`, `"commonjs"`, `"json"` | ✅[^hooks] |
| Remove hooks | `const h = registerHooks(...); h.deregister()` | ✅[^hooks] ✅[^node] |
| Preload flags | `--import <file>`, alias `--preload`; repeatable | ✅[^hooks] |
| Subcommands with the flag | `run`, `test`, `bench`, `serve` | ✅[^hooks] |
| Order | LIFO: last registered runs first | ✅[^hooks] ✅[^run] |
| Async `module.register()` | Not implemented; in 2.9.8 the named export is a no-op | ✅[^hooks] ✅[^run] |
| First version with `registerHooks` | 2.8.0 | ✅[^v280] |
| Node.js status of `registerHooks` | Added in v23.5.0 and v22.15.0; Stability 1.2, release candidate | ✅[^node] |

**Invariants:**
- A hook either calls `next*()` or returns `shortCircuit: true` ✅[^hooks].
- Anything a static import names must survive Deno's graph step first: a declared bare name, a relative or absolute path, a built-in scheme, or a scheme Deno lets through such as `virtual:` (cases c1, c2) ✅[^run]. This holds for a loader with only a resolve hook; with a load hook registered, 2.9.8 ignores graph-step errors ✅[^src-graph] (not run; see §3.4 item 5 for what c2 does and does not show).
- Registry specifiers (`npm:`, `jsr:`, `https:`) are fixed before the program runs; hooks cannot add new ones ✅[^hooks].

## 6. Trade-offs, pitfalls & misconceptions

| Case | What happens | Why |
|---|---|---|
| Static import of a bare name not in `deno.json`, with a resolve hook | `error: Import "greeting" not a dependency`, exit 1, hook never called ✅[^run] | The entry module's graph is built and validated before V8 asks the resolve hook; with no load hook registered, the validation error ends the run ✅[^src-graph] (updated on 2026-12-04: this cell read "Graph step runs first ⚠️ unverified (analysis, ours)") |
| Bare name mapped in `imports`, re-pointed by the hook | Works; the hook's target wins ✅[^run] | The graph step accepts the mapped name, then the hook resolves it |
| `npm:x` only in generated source | `Could not find constraint 'x' in the list of packages.` ✅[^hooks] ✅[^run] | Registry packages are resolved before execution ✅[^hooks] |
| Same, with the name in `imports` but offline and never installed | Same error, naming the mapped version (`lodash-es@4`) ✅[^run] | The package was not fetched; after one `deno install` with network access the same case ran offline ✅[^dl] (updated on 2026-12-04: ended "the online fix was not run") |
| Hook serves a file outside the static graph | `Requires read access to "<path>"` until `--allow-read` ✅[^run] | A dynamic import whose target is not yet in the graph is loaded as the root of a new dynamic graph build, and Deno checks read permission for such roots (permission API name `import()`); files reached through the static graph skip that check ✅[^src-graph] (updated on 2026-12-04: this cell read "Not part of the checked graph ⚠️ unverified (analysis, ours)") |
| `module.register("./hooks.mjs", import.meta.url)` | Returns, no error, hooks never run ✅[^run] | Async API not implemented ✅[^hooks] |
| `deno run --experimental-loader ./hooks.mjs main.mjs` (Node.js style) | `error: unexpected argument '--experimental-loader' found`, exit 1; through `NODE_OPTIONS` or a spawned `process.execPath`, ignored without a message ✅[^rerun] | `deno run` in 2.9.8 accepts no such flag, and `deno --help` lists none ✅[^rerun]; preload a `registerHooks()` file with `--import` ✅[^hooks] |
| Two loaders both override the same file | The one registered last wins unless it delegates ✅[^run] | LIFO ✅[^hooks] |
| Hook neither calls `next*()` nor short-circuits | Error | Required by the contract ✅[^hooks] ✅[^node]; not run in the lab |

**Misconceptions:**
- "Deno has no `module.register`, so `typeof register` tells me which API to use." In 2.9.8 the named export is a function that does nothing ✅[^run].
- "`--import` order equals hook order." It is the reverse ✅[^hooks] ✅[^run].
- "A load hook can pull in any npm package it likes." Only packages already declared and installed can be used ✅[^hooks].

**Trade-offs:**

| Option | Gains | Costs |
|---|---|---|
| Loader file with `--import` | Hooks cover every import, including the entry module's static ones ✅[^hooks] | One more flag in every command and task |
| `registerHooks()` inside the entry file | No extra flag | Static imports evaluate before the hook code runs, so only dynamic `import()` is covered ✅[^node] |
| `imports` map instead of a resolve hook | Simple and checked ahead of time | No conditional logic |

## References
- `research/deno/loader-hooks-2026-12-04/` — lab run on 2026-12-04: `run.sh`, `extra.sh`, cases `c1` to `c6`, `c1map`, `c4b`, raw output in `output-2026-12-04.txt` and `output-extra-2026-12-04.txt`; `denoland/deno:alpine-2.9.8`, Deno 2.9.8, V8 15.0.245.2-rusty, TypeScript 6.0.3, x86_64, `--network none`. [^run]
- [Loader hooks](https://docs.deno.com/runtime/reference/loader_hooks/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: API, contexts, results, formats, preloading, subcommands, LIFO, generated-source limit and fix, `module.register()` not implemented. [^hooks]
- [Modules: node:module API, Customization hooks](https://nodejs.org/api/module.html) — Node.js project, living, retrieved 2026-12-04. Rank 1. Backs: `registerHooks` signature, extra result fields, format list, LIFO, chain errors, stability, versions added. [^node]
- [cli/module_loader.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/cli/module_loader.rs) with `cli/lib/worker.rs`, `cli/tools/run/mod.rs`, `ext/node/ops/module_hooks.rs`, `cli/graph_util.rs`, `libs/resolver/graph.rs`, `libs/resolver/file_fetcher.rs` and `runtime/permissions/lib.rs` at the same tag, and [deno_graph 0.111.1](https://github.com/denoland/deno_graph/tree/0.111.1) (the version 2.9.8 pins) — Deno project, 2026, read 2026-12-04. Rank 1. Backs: §2 correction, §3.4 item 3, §6 rows on the graph step and on read access; excerpts and line numbers in `research/_audit/t201-sources-2026-12-04/deno/t201-loader-hooks-graph-before-hooks.txt`. [^src-graph]
- [Deno v2.4.0 release notes](https://github.com/denoland/deno/releases/tag/v2.4.0) — Deno project, 2025. Rank 1. Backs: `--preload`/`--import` added. [^v240]
- [Deno v2.6.0 release notes](https://github.com/denoland/deno/releases/tag/v2.6.0) — Deno project, 2025. Rank 1. Backs: `--preload` in `deno compile`. [^v260]
- [Deno v2.8.0 release notes](https://github.com/denoland/deno/releases/tag/v2.8.0) — Deno project, 2026. Rank 1. Backs: `registerHooks` introduced. [^v280]
- [Deno v2.8.1 release notes](https://github.com/denoland/deno/releases/tag/v2.8.1) — Deno project, 2026. Rank 1. Backs: `npm:` in `--preload`/`--import`. [^v281]
- [Deno v2.8.3 release notes](https://github.com/denoland/deno/releases/tag/v2.8.3) — Deno project, 2026. Rank 1. Backs: `Module.register` stub removed. [^v283]
- [Deno v2.9.0 release notes](https://github.com/denoland/deno/releases/tag/v2.9.0) — Deno project, 2026. Rank 1. Backs: `registerHooks` fixes in 2.9.0. [^v290]
- [Deno v2.9.2 release notes](https://github.com/denoland/deno/releases/tag/v2.9.2) — Deno project, 2026. Rank 1. Backs: preload under `--watch`. [^v292]
- `research/deno/loader-hooks-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, case D5, on the same `denoland/deno:alpine-2.9.8` image (`sha256:75749604…`, linux/amd64, `--network none`; Deno 2.9.8), one run per case, with the lab's async `c6/hooks.mjs`: `run.sh`, `d5-steps.sh`, `d5/`, `README.md`; raw output `out/smoke.txt` (no "loader" in `deno --help` or `deno run --help`, lines 11–15) and `out/d5.txt` (`register()` baseline lines 6–8; `--experimental-loader` both forms lines 11–17; `--loader` lines 20–22; `NODE_OPTIONS` lines 25–27; spawned `process.execPath` lines 30–35). [^rerun]
- `research/deno/loader-hooks-2026-12-04/t200-dl/` — lab re-run of 2026-12-04 for T-200, case D9, same image (`sha256:75749604…`), with the `lodash-es` download approved by V: `d9run/` (copy of `c4b/` plus the written `deno.lock`), `run.sh`, `README.md`; raw output `out/d9net.txt` (with network: `+ npm:lodash-es 4.18.1` line 15, the lockfile lines 20–35), `out/d9.txt` (`--network none` on the filled `DENO_DIR`: `loaded: [ "default" ]` exit 0 lines 3–5, `[[1,2],[3,4]]` lines 8–11; empty `DENO_DIR`: `ERR_MODULE_NOT_FOUND` exit 1 lines 18–22). [^dl]

## Related
- `deno/advanced/loader-hooks.md` — the how-to synthesized from this dive.
- `deno/modules/module-specifiers-and-imports.md` — specifier kinds and the `imports` map the hooks depend on.
- `deno/internals/module-loading-and-type-checking.md` — the module graph built before execution.
- `deno/deno-lab-setup.md` — the lab container.
