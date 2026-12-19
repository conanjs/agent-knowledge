---
schema: knowledge-doc/v1
type: concept
topic: vite/dev-server
status: verified
applies-to: ["vite 8.4 (source and docs at tag v8.4.4; vite.dev pages as rendered for v8.4.2)", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, dev-server, dependency-pre-bundling, optimizeDeps, cache, monorepo]
derived-from: [vite/dev-server/dev-server-deep-dive.md]
ranked-sources: true
---

# Dependency pre-bundling in the Vite dev server

## Summary
**TL;DR:** In dev, Vite pre-bundles your dependencies for two purposes: converting CommonJS and UMD (Universal Module Definition) packages to ES modules (ESM), and merging ESM packages with many internal modules into one module; the result is cached in `node_modules/.vite`, and the browser caches it through HTTP headers ✅[^prebundle]. Unless forced, Vite reuses that cache only while its lockfile hash and config hash still match ✅[^opt-index]. A dependency found after the server started makes Vite re-run the bundling and reload the page if needed ✅[^prebundle].
**Use this when:** the first page load shows `new dependencies optimized` and reloads, a linked package or an edited dependency stays stale, you wonder what `node_modules/.vite` holds and when it is rebuilt, or you choose between `optimizeDeps.include` and `exclude`.
**Not this doc:** how one request is served and cached → `vite/dev-server/how-the-dev-server-serves-modules.md`; every `optimizeDeps` option with its type and default → `vite/dev-server/server-and-optimize-deps-options.md`; CommonJS and ESM interop in Node.js → `js-runtime/require-esm-and-cjs-interop.md`.

## Problem
Native ES imports do not support bare imports such as `import { someMethod } from 'my-dep'`, which throw in the browser ✅[^features]. CommonJS and UMD packages are not ES modules at all ✅[^prebundle]. And a package that is valid ESM can still be too many files: `lodash-es` has over 600 internal modules, so `import { debounce } from 'lodash-es'` makes the browser fire 600+ HTTP requests at once and congests the network ✅[^prebundle]. Pre-bundling solves those three, but it adds a cache, and a cache that is stale, rebuilt late or never rebuilt is behind most "my dependency change did not show up" and "the page reloaded on first load" reports.

## Mental model
**Analogy:** a library that binds each loose-leaf reference book (a package of many files, or one written in an older format) into a single volume before opening day, writes down which edition of the catalog (the lockfile) and which binding rules (the config) it used, and rebinds only when one of those changes, or when a reader asks for a book that was not on the shelf.

**Artifact:** the deps cache after a lab run of vite 8.4.4 (the re-run of the Worked example, started with no `node_modules/.vite`) on a project that imports `lodash-es` ✅[^lab]:
```
node_modules/.vite/deps/
├── _metadata.json
├── lodash-es.js          ← the whole package as one file
├── lodash-es.js.map
└── package.json
```

## How it works
**4 actors:**
- **Dependency optimizer** — its job: decide whether the cache is still valid and when to re-bundle, via the lockfile hash and the config hash.
- **Automatic dependency discovery (the initial scan)** — its job: find the bare imports to pre-bundle, via a crawl of your source code.
- **Rolldown** — its job: bundle the found dependencies into the deps folder, via its build run.
- **Browser and dev server** — their job: request dependencies at their rewritten URLs and cache them, via HTTP.

```
vite (start)
  │
  ├─ lockfile hash + config hash match the cache? ── yes ──▶ reuse node_modules/.vite/deps
  │                                    │ no (or --force)
  │                                    ▼
  │                     crawl source for bare imports ──▶ Rolldown bundles them ──▶ deps/
  │
  ├─ browser requests modules ═══ HTTP ═══▶ imports rewritten to deps/<pkg>.js?v=<hash>
  │                                         sent with max-age=31536000,immutable
  │
  └─ a new bare import appears after start
        └─ wait 100 ms for more ─▶ re-bundle ─▶ full reload only if interop, metadata
                                               hash or an old dep's file hash changed
```

1. **Dependency optimizer: reuse or rebuild (local, at server start).**
   - Unless forced, Vite reuses the cached dependency metadata only when both its lockfile hash and its config hash still match; otherwise it logs `Re-optimizing dependencies because lockfile has changed` or `Re-optimizing dependencies because vite config has changed` ✅[^opt-index].
   - The lockfile hash reads the first file found in a list that includes `node_modules/.pnpm/lock.yaml`, `node_modules/.package-lock.json`, `node_modules/.yarn-state.yml` and `bun.lock`, re-sorted by the package manager named in `npm_config_user_agent`, and uses `yarn.lock` only as a fallback; for a format that names a patches directory, it adds each `.patch` file's name and modification time ✅[^opt-index].
   - The config hash covers `NODE_ENV` (or the mode) unless `keepProcessEnv` is set, `root`, `tsconfig`, `resolve`, `assetsInclude`, the plugin names, and `optimizeDeps` `include`, `exclude` and `rolldownOptions` ✅[^opt-index].
   - The client environment's cache lives in the `deps` subfolder of `cacheDir`; any other environment gets the same folder name with its own name appended, such as `deps_ssr` ✅[^opt-index].
   - So a change re-bundles on the next server start, not on every request: the troubleshooting guide says the hash depends on the package lock contents, the patches applied to dependencies and the config options that affect bundling node modules ✅[^trouble].
2. **Automatic dependency discovery (local).** With no cache, Vite crawls your source code for bare imports and uses them as entry points for the pre-bundle ✅[^prebundle].
3. **Rolldown (local).** It performs the pre-bundle ✅[^prebundle]. Rolldown is the single Rust bundler that replaced esbuild (used in dev) and Rollup (used for builds) ✅[^why]. On a cold start, by default (`holdUntilCrawlEnd: true`), Vite holds the first optimized result until all static imports are crawled, which avoids full-page reloads when newly discovered dependencies would generate new common chunks ✅[^depopt].
4. **Browser ↔ dev server (network).** A bare import is rewritten to a URL such as `/node_modules/.vite/deps/my-dep.js?v=f3sf2ebd` ✅[^features]. A URL with a dependency version query, or inside the optimized deps directory, is sent with `max-age=31536000,immutable` ✅[^transform-ts]. Once cached, these requests never hit the dev server again; the appended version query invalidates them when a different version is installed (as reflected in the lockfile) ✅[^prebundle]. That holds only while the browser cache is on and the `?v=` query is unchanged: with DevTools' cache disabled the browser asks again, which is the docs' procedure for debugging a locally edited dependency (Edge cases) (our reading).
5. **Dependency optimizer: late discovery (local, then a message to the browser).**
   - A new dependency import met after the server started, and not in the cache, makes Vite re-run the bundling and reload the page if needed ✅[^prebundle]. One example the docs give: an import created by a plugin transform, which the initial scan cannot see, so it is found only when the browser requests and Vite transforms the file ✅[^prebundle].
   - Vite waits 100 ms for more newly found dependencies before the re-bundle ✅[^opt-ts].
   - Afterwards, a full page reload is needed only when there is an interop mismatch, the metadata hash changed, or the file hash of a previously optimized dependency changed ✅[^opt-ts].
   - The reload first invalidates the whole module graph, because cached transform results hold imports resolved to old locations, then sends `full-reload` with path `*` to the page ✅[^opt-ts].
6. **Linked packages (monorepos).** Vite detects dependencies not resolved from `node_modules` and treats such a linked package as source code: it does not bundle it, and analyses its dependency list instead ✅[^prebundle]. That needs the linked package to be exported as ESM; if it is not, add it to `optimizeDeps.include` ✅[^prebundle]. After changing a linked package, restart the dev server with `--force` for the changes to take effect ✅[^prebundle].

## Worked example
The same lab script, run twice with vite 8.4.4 on Windows 11 x64 with Node.js 24.22.1, on a project whose `src/main.js` starts with `import { chunk } from 'lodash-es'`: a first run at 16:09, and a re-run at 17:11 after `node_modules/.vite` was deleted ✅[^lab]. Where the saved outputs differ, the row names the run.

| Step | Observed |
|---|---|
| 1. Dev server started through `createServer`, `/src/main.js` requested | First run: the optimizer logged `[optimizer] bundling dependencies...` (the re-run's saved output holds no log line) ✅[^lab] |
| 2. The served `/src/main.js` | Its `lodash-es` import rewritten to `/@fs/…/node_modules/.vite/deps/lodash-es.js?v=ed753f9a` in the first run, `?v=fc4d4610` in the re-run ✅[^lab] |
| 3. `GET` that URL | Both runs: `200` with `Cache-Control: max-age=31536000,immutable` ✅[^lab] |
| 4. `node_modules/.vite/deps` afterwards | Re-run (the first run did not list it): `_metadata.json`, `lodash-es.js`, `lodash-es.js.map` and `package.json` ✅[^lab] |

So the 600-plus internal modules of `lodash-es` that the docs count reached the browser as one file, with a header that lets the browser keep it without asking again. The `?v=` query differed between the two runs, whose caches were built separately ✅[^lab], so a rebuilt cache can come with a new URL, which the browser has not cached (our reading).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "Dependencies are pre-bundled once" | The Why page (Rank 1) says so ✅[^why]; it holds only while no new dependency appears, because the pre-bundling guide (Rank 1) re-runs the bundling for a dependency found after start ✅[^prebundle] | The two pages describe different moments of the same mechanism |
| The pre-bundling guide's list of what invalidates the cache | The guide (Rank 1) lists the lockfile content (for example `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`), the patches folder's modification time, relevant config fields and `NODE_ENV` ✅[^prebundle]; the v8.4.4 source (Rank 1) hashes files such as `node_modules/.package-lock.json`, uses `yarn.lock` only as a fallback, hashes each patch file's time, and leaves out `NODE_ENV` when `keepProcessEnv` is set ✅[^opt-index] | The source settles the detail; the guide's list holds as a summary of which kinds of change count |
| `npm link` (linking or unlinking) | Vite does not invalidate the optimized dependencies, so they are outdated ✅[^trouble] | Force re-optimization with `vite --force`, or use package-manager overrides, which the hash does detect ✅[^trouble] |
| Debugging a dependency by editing it locally | The docs' procedure: temporarily disable the browser cache in DevTools, restart with `--force`, and reload ✅[^prebundle] | Both the deps cache and the `immutable` browser cache hold the old copy (our reading of How it works 1 and 4) |
| Reloads on cold start, with `✨ new dependencies optimized: …` then `✨ optimized dependencies changed. reloading` | A full page reload ✅[^disc15834] | A Vite maintainer guesses these come from dependencies inside dynamic imports, which the scanner does not crawl, and recommends adding them to `optimizeDeps.include` (Rank 6, one discussion) ✅[^disc15834] |
| A module the scan cannot reach (`late.js`, not imported from the entry) is requested after the first optimization and imports a CommonJS package (`picomatch` 4.0.7) | In one lab run (with `optimizeDeps.force`), vite 8.4.4 logged `Forced re-optimization of dependencies` at start and, after the late request, `dependency optimized: picomatch`; it served `late.js` with the default import rewritten to `__vite__cjsImport0_picomatch` from `/@fs/…/node_modules/.vite/deps/picomatch.js?v=…`, and the HMR WebSocket received no message (`ws messages: []`) ✅[^lab] | So late discovery did not force a reload here, as How it works 5 allows: no interop mismatch or changed hash of an already optimized dependency was involved (our reading) |
| Excluding a CommonJS dependency | Not recommended: CommonJS dependencies should not be excluded ✅[^depopt] | A nested CommonJS dependency of an excluded ESM dependency should be included as `'esm-dep > cjs-dep'` ✅[^depopt] |
| `optimizeDeps.noDiscovery: true` | Only `include` is optimized, so CommonJS-only dependencies must be listed there ✅[^depopt] | Automatic discovery is off ✅[^depopt] |
| The production build | No pre-bundling: it applies only in development mode ✅[^prebundle] | — |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `include` an import the scan cannot discover | The right choice if the dependency is large (many internal modules) or CommonJS ✅[^prebundle] | `include` is part of the config hash ✅[^opt-index], so editing the list re-bundles at the next start |
| `exclude` it | For a small dependency that is already valid ESM: the browser loads it directly ✅[^prebundle] | Not for CommonJS dependencies ✅[^depopt] |
| `holdUntilCrawlEnd: true` (default) | Avoids full-page reloads when newly found dependencies would create new common chunks ✅[^depopt] | The browser waits for the crawl; when the scanner plus `include` find every dependency, turning it off lets the browser process more requests in parallel ✅[^depopt] |
| `holdUntilCrawlEnd: false` | More parallel requests ✅[^depopt] | A Vite maintainer notes it may cause more reloads than `true` (Rank 6) ✅[^disc15834] |
| `needsInterop: [...]` (experimental) | Forcing ESM interop can avoid full-page reloads on cold start ✅[^depopt] | Vite warns when a dependency needs it ✅[^depopt], so it is a list to keep up to date |

## Takeaways
- Add a dependency that is reached only through a plugin transform or a dynamic import to `optimizeDeps.include` when it is large or CommonJS. [rule-candidate]
- After `npm link`, unlink, or editing a linked or installed package, restart with `vite --force`. [rule-candidate]
- Do not `exclude` CommonJS dependencies.
- A reload on first load after `new dependencies optimized` is late discovery, not a hot module replacement (HMR) failure.

## Verification status
- Verified: 58 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Why Vite](https://vite.dev/guide/why) — Vite project, living. Rank 1. Backs: How it works 3 (Rolldown), Edge cases ("pre-bundled once"). [^why]
- [Features](https://vite.dev/guide/features) — Vite project, living. Rank 1. Backs: Problem, How it works 4. [^features]
- [Dependency Pre-Bundling](https://vite.dev/guide/dep-pre-bundling) — Vite project, living. Rank 1. Backs: Summary, Problem, How it works 2–6, Edge cases, Trade-offs. [^prebundle]
- [Dep Optimization Options](https://vite.dev/config/dep-optimization-options) — Vite project, living. Rank 1. Backs: How it works 3, Edge cases, Trade-offs. [^depopt]
- [Troubleshooting (docs/guide/troubleshooting.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/troubleshooting.md) — Vite project, 2026. Rank 1. Backs: How it works 1, Edge cases (`npm link`). [^trouble]
- [packages/vite/src/node/server/middlewares/transform.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/server/middlewares/transform.ts) — Vite project, 2026. Rank 1. Backs: How it works 4. [^transform-ts]
- [packages/vite/src/node/optimizer/index.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/optimizer/index.ts) — Vite project, 2026. Rank 1. Backs: Summary, How it works 1, Edge cases, Trade-offs. [^opt-index]
- [packages/vite/src/node/optimizer/optimizer.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/optimizer/optimizer.ts) — Vite project, 2026. Rank 1. Backs: How it works 5. [^opt-ts]
- [Defaulting `optimizeDeps.holdUntilCrawlEnd: false` (Discussion #15834)](https://github.com/vitejs/vite/discussions/15834) — Vite maintainer and users, 2024–2025 (opened 2024-02-08; the cited reply 2025-04-28). Rank 6. Backs: Edge cases (late dependencies on cold start), Trade-offs. [^disc15834]
- `vite/dev-server/dev-server-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/dev-server/how-the-dev-server-serves-modules.md` — the request path the rewritten imports go through.
- `vite/dev-server/server-and-optimize-deps-options.md` — every `optimizeDeps` option.
- `js-runtime/require-esm-and-cjs-interop.md` — CommonJS and ESM interop, which pre-bundling works around in the browser.
- `js-runtime/barrel-files.md` — the same many-files cost in your own code.
