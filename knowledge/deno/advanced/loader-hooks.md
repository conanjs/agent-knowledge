---
schema: knowledge-doc/v1
type: how-to
topic: deno/advanced
status: draft
applies-to: ["Deno ≥ 2.8.0 (registerHooks); measured in Deno 2.9.8"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [deno/advanced/loader-hooks-deep-dive.md]
tags: [deno, loader-hooks, registerHooks, node-module, preload, import-flag, virtual-modules, module-aliasing, test-mocks]
ranked-sources: true
---

# Adding module loader hooks to a Deno program with registerHooks

## Summary
**TL;DR:** Put `registerHooks({ resolve, load })` from `node:module` in its own loader file and pass it with `--import` (alias `--preload`) to `deno run`, `deno test`, `deno bench` or `deno serve`. The `resolve` hook maps a specifier to a URL (uniform resource locator), the `load` hook returns `{ format, source }`, and each must call `next*()` or return `shortCircuit: true`. Declare every bare name and every `npm:`/`jsr:` package in `deno.json` first, because Deno checks static imports before any hook function runs (measured with a loader that registers only a resolve hook), and do not use `module.register()`, which is a silent no-op in 2.9.8.
**Use this when:** you need a virtual module, an alias, a custom file format, or a module mock in tests, without changing the importing code.
**Not this doc:** why it behaves this way, the full lab and version history → `deno/advanced/loader-hooks-deep-dive.md`; specifiers and the `imports` map → `deno/modules/module-specifiers-and-imports.md`.

## Goal & prerequisites
- **End state:** a loader file whose hooks serve a virtual module and turn `.txt` files into JSON (JavaScript Object Notation) modules, used by both `deno run` and `deno test`.
- **Versions:** Deno 2.8.0 or later; `registerHooks` arrived in 2.8.0 ✅[^v280], and 2.9.0 fixed nested imports and import attributes in ESM (ECMAScript module) hooks ✅[^v290]. The steps were run in Deno 2.9.8 ✅[^run].
- **Permissions:** `--allow-read` when a hook reads files itself or serves a file outside the static module graph ✅[^run].

## Steps
1. Write `loader.mjs`; each hook either delegates with `next*()` or returns `shortCircuit: true` ✅[^hooks]:
   ```js
   import { registerHooks } from "node:module";
   import { readFileSync } from "node:fs";
   import { fileURLToPath } from "node:url";
   registerHooks({
     resolve(specifier, context, nextResolve) {
       if (specifier === "virtual:config") return { url: "virtual:config", shortCircuit: true };
       return nextResolve(specifier, context);
     },
     load(url, context, nextLoad) {
       if (url === "virtual:config")
         return { format: "module", source: 'export default { mode: "virtual", port: 8080 };', shortCircuit: true };
       if (url.endsWith(".txt")) {
         const lines = readFileSync(fileURLToPath(url), "utf8").trim().split("\n");
         return { format: "json", source: JSON.stringify({ lines }), shortCircuit: true };
       }
       return nextLoad(url, context);
     },
   });
   ```
2. Import through the hooks from the application: `import config from "virtual:config";` and `import words from "./words.txt" with { type: "json" };` ✅[^run].
3. To alias a bare name such as `greeting`, first declare it in `deno.json` (`"imports": { "greeting": "./greeting-placeholder.mjs" }`), then re-point it in `resolve` with `return nextResolve("./greeting-impl.mjs", context)` ✅[^run]. Without the `imports` entry, a static import fails with the same error whether or not the loader is given ✅[^run].
4. If generated source imports an `npm:` or `jsr:` package, add it to `imports` in `deno.json` (for example `"lodash-es": "npm:lodash-es@latest"`), import it by the mapped name in the generated code ✅[^hooks]. Offline, the mapping alone still failed in the lab because the package had never been fetched ✅[^run]; run `deno install` once with network access, and the same case then runs offline: with `"lodash-es": "npm:lodash-es@4"` mapped, `deno install` fetched 4.18.1 and wrote `deno.lock`, and the generated `import _ from "lodash-es"` loaded with `--network none` ✅[^dl]. (Updated on 2026-12-04 from the T-200 re-run: this read "fetching it first with network access (for example `deno install`) should fix that", marked unverified with the note "not run: needs `lodash-es` from the npm registry".)
5. Run with the loader preloaded: `deno run --allow-read --import ./loader.mjs main.mjs` ✅[^hooks] ✅[^run].
6. For a test mock, write a loader whose `load` replaces the real module's source, then run `deno test --import ./mock-loader.mjs service_test.mjs` ✅[^run].
7. When stacking loaders (`--import ./a.mjs --import ./b.mjs`), remember the last one given runs first ✅[^hooks] ✅[^run].

## Verify
- `deno run --allow-read --import ./loader.mjs main.mjs` prints ✅[^run]:
  ```
  config: {"mode":"virtual","port":8080}
  words: {"lines":["alpha","beta","gamma"]}
  ```
- `deno test --import ./mock-loader.mjs service_test.mjs` prints `ok | 1 passed | 0 failed`, and the same command without `--import` fails with the real module's error (`Error: real database called`) ✅[^run].
- Feature check: `deno eval 'import m from "node:module"; console.log(typeof m.registerHooks)'` prints `function` in 2.9.8 ✅[^run]. (The lab ran the longer `deno eval 'import m, { Module } from "node:module"; console.log(typeof Module.register, typeof m.register, typeof m.registerHooks)'`, which printed `undefined undefined function`; the one-value form above was not run as written.)

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `error: Import "greeting" not a dependency`, the same with or without `--import` ✅[^run] | Static bare name missing from `deno.json`; Deno builds and checks the entry module's graph with its own resolver before V8 asks the resolve hook, and with no load hook registered that check's error ends the run ✅[^src-graph] (updated on 2026-12-04: this read "Deno rejects it before the hooks are consulted", marked unverified as our analysis) | Declare the name in `imports` (step 3), or reach it with dynamic `import()` ✅[^run] |
| `TypeError: Could not find constraint 'lodash-es@latest' in the list of packages.` ✅[^hooks] ✅[^run] | `npm:`/`jsr:`/`https:` specifier only in hook-generated source ✅[^hooks] | Step 4: map it in `imports` and import the mapped name ✅[^hooks] |
| Same error naming the mapped version, offline ✅[^run] | Package mapped but not in the cache; the lab ran with no network ✅[^run] | Run `deno install` once with network access, then run: the same case printed `loaded: [ "default" ]` offline ✅[^dl] (updated on 2026-12-04: this read "Fetch it with network access, then run", marked unverified as not run) |
| `[ERR_MODULE_NOT_FOUND] Cannot find module 'file:///deno-dir/npm/registry.npmjs.org/<pkg>/<version>/index.js'` from hook-generated source ✅[^dl] | `deno.lock` pins the package, but `DENO_DIR` does not hold it (a fresh cache or container) ✅[^dl] | Run `deno install` with network access in that environment, or reuse the filled `DENO_DIR` |
| `Requires read access to "<file>"` on a hook-resolved import ✅[^run] | The file is outside the statically checked graph ✅[^run] | Add `--allow-read` (narrowed to the folder) |
| Hooks from `register("./hooks.mjs", import.meta.url)` never run; no error ✅[^run] | Deno does not implement async `module.register()` ✅[^hooks] | Rewrite as synchronous `registerHooks()` ✅[^hooks] |
| `error: unexpected argument '--experimental-loader' found` (also for `--loader`), exit 1 ✅[^rerun] | A Node.js-style loader flag; `deno run` in 2.9.8 accepts neither, and through `NODE_OPTIONS` it is ignored without a message ✅[^rerun] | Port the hooks to `registerHooks()` in a loader file and pass it with `--import` (steps 1 and 5) |
| The other loader's result wins | LIFO order: the last `--import` runs first ✅[^hooks] ✅[^run] | Reorder the flags or delegate with `next*()` |

## Rollback
- Drop the `--import` flag: the program loads the real modules again, as the test without the loader showed ✅[^run].
- In code, call `deregister()` on the object `registerHooks()` returned ✅[^hooks].

## Takeaways
- Keep hooks in a separate loader file passed with `--import`, so static imports of the entry module are covered. [rule-candidate]
- Declare every bare name and registry package in `deno.json` before a hook touches it. [rule-candidate]
- Detect support with `typeof registerHooks`, never `typeof register`.
- Remember that hooks stack last in, first out (LIFO).

## Verification status
- Verified: 42 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/deno/loader-hooks-2026-12-04/` — lab run on 2026-12-04 in `denoland/deno:alpine-2.9.8` (Deno 2.9.8, V8 15.0.245.2-rusty, TypeScript 6.0.3, x86_64, `--network none`): scripts `run.sh`, `extra.sh`, cases, raw outputs. [^run]
- [Loader hooks](https://docs.deno.com/runtime/reference/loader_hooks/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: hook contract, `--import`/`--preload`, subcommands, LIFO, generated-source fix, `module.register()` not implemented, `deregister()`. [^hooks]
- [Deno v2.8.0 release notes](https://github.com/denoland/deno/releases/tag/v2.8.0) — Deno project, 2026. Rank 1. Backs: `registerHooks` introduced. [^v280]
- [Deno v2.9.0 release notes](https://github.com/denoland/deno/releases/tag/v2.9.0) — Deno project, 2026. Rank 1. Backs: nested imports and import attributes in hooks. [^v290]
- `research/deno/loader-hooks-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, case D5, same image (`sha256:75749604…`, `--network none`): raw output `out/d5.txt`, `--experimental-loader` lines 11–17, `--loader` lines 20–22, `NODE_OPTIONS` lines 25–27 (program ran, hooks never ran). [^rerun]
- [cli/module_loader.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/cli/module_loader.rs) with `cli/lib/worker.rs`, `ext/node/ops/module_hooks.rs` and `cli/graph_util.rs` at the same tag — Deno project, 2026, read 2026-12-04. Rank 1. Backs: Troubleshooting, the graph step before the resolve hook; excerpts and line numbers in `research/_audit/t201-sources-2026-12-04/deno/t201-loader-hooks-graph-before-hooks.txt`. [^src-graph]
- `research/deno/loader-hooks-2026-12-04/t200-dl/` — lab re-run of 2026-12-04 for T-200, case D9, same image (`sha256:75749604…`), `lodash-es` downloaded with V's approval: `out/d9net.txt` (with network, `deno install`: `+ npm:lodash-es 4.18.1` line 15, `deno.lock` lines 20–35), `out/d9.txt` (`--network none`: `loaded: [ "default" ]` exit 0 lines 3–5; empty `DENO_DIR`: `ERR_MODULE_NOT_FOUND` exit 1 lines 18–22). [^dl]
- `deno/advanced/loader-hooks-deep-dive.md` — the deep dive this how-to was synthesized from.

## Related
- `deno/advanced/loader-hooks-deep-dive.md` — mechanism, version history, all lab cases.
- `deno/modules/module-specifiers-and-imports.md` — the `imports` map.
- `deno/testing/` — `deno test` itself.
