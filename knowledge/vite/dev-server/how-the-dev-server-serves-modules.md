---
schema: knowledge-doc/v1
type: concept
topic: vite/dev-server
status: verified
applies-to: ["vite 8.4 (source and docs at tag v8.4.4; vite.dev pages as rendered for v8.4.2)", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, dev-server, native-esm, transform-pipeline, module-graph, http-caching]
derived-from: [vite/dev-server/dev-server-deep-dive.md]
ranked-sources: true
---

# How the Vite dev server serves modules

## Summary
**TL;DR:** By default the Vite dev server does not bundle your app: it pre-bundles your dependencies and serves your source code on demand over native ES modules (ESM), transforming each file as the browser requests it ✅[^why]. Each request either gets a `304 Not Modified` from a cache check or goes through the plugin pipeline (resolve, load, transform), which also records the module's imports in the module graph ✅[^transform-ts][^env-inst]. Pre-bundled dependencies are sent with `max-age=31536000,immutable`, every other transformed module with `no-cache` ✅[^transform-ts].
**Use this when:** you need to know what happens to one module request in `vite` dev, why an import in the browser's network panel looks different from your source, which responses the browser caches, or why a slow file delays the files it imports.
**Not this doc:** how dependencies get pre-bundled and when that cache is rebuilt → `vite/dev-server/dependency-pre-bundling.md`; what happens after an edit → `vite/dev-server/hot-module-replacement.md`; the `server.*` options → `vite/dev-server/server-and-optimize-deps-options.md`; the opt-in `experimental.bundledDev` mode and its effect on HMR → `vite/dev-server/hot-module-replacement.md` Edge cases; separately, the Why page names a "full bundle mode", in which the dev server bundles code similarly to production, as a direction the team is exploring ✅[^why].

## Problem
Traditional bundlers process the entire application before anything can be shown in the browser, so the larger the app, the longer the wait ✅[^why]. Serving files to the browser as they are is not enough either: a bare import such as `import { someMethod } from 'my-dep'` is not supported by native ES imports and throws in the browser ✅[^features]. And a file's imports are known only after it is transformed, so one slow transform delays everything it imports ✅[^perf]. Without knowing the request path, a rewritten URL, a `304`, or a slow first page load looks like magic.

## Mental model
**Analogy:** a bundle-based dev server is a print shop that reprints the whole book before you can read page one. The Vite dev server is a librarian who hands you each page as you reach it, after correcting it for your reader (the transform), and keeps the reference books (your dependencies) pre-bound on a shelf with a "never changes" label (the `immutable` cache header).

**Artifact:** one import, on disk and as the dev server sent it in the first of two lab runs (vite 8.4.4) ✅[^lab]:
```js
// src/main.js on disk
import { chunk } from 'lodash-es'
// src/main.js as served by the dev server (path shortened)
import { chunk } from "/@fs/D:/…/lab-2026-12-16/node_modules/.vite/deps/lodash-es.js?v=ed753f9a"
```

## How it works
**5 actors:**
- **Browser** — its job: ask for each module, via an HTTP (Hypertext Transfer Protocol) `GET` for the module's URL.
- **Cached-transform middleware** (`cachedTransformMiddleware`) — its job: answer a repeat request early, via the `If-None-Match` header and the etags stored in the module graph.
- **Transform middleware** (`transformMiddleware`) — its job: produce the module's code and cache headers, via `environment.transformRequest(url)`.
- **Plugin pipeline** — its job: resolve, load and transform the module, via the environment's plugins.
- **Module graph** — its job: remember what each module imports and its transformed code, via one module node per module.

```
[Browser]                [cachedTransformMiddleware]     [transformMiddleware]          [Plugin pipeline + module graph]
GET /src/main.js
If-None-Match: <etag>
   │ ═══ HTTP to localhost ═══▶
   │                      etag matches a module with
   │                      this URL, not CSS? ── yes ──▶ 304 (end)
   │                                  │ no
   │                                  └───────────────▶ transformRequest(url) ──────▶ resolve → load → transform
   │                                                                                 imports rewritten;
   │                                                                                 node + etag stored
   │                                                    Cache-Control:
   │                                                    dep URL → max-age=31536000,immutable
   │                                                    other   → no-cache
   ◀═══════════════════════════════════════════════════ 200 + code
```

1. **Browser → server (network).** The browser requests a module URL; on a repeat request it sends the etag it got last time in `If-None-Match`.
2. **Cached-transform middleware (server, local work from here).**
   - A request whose `Sec-Fetch-Dest` names a document (`document`, `iframe`, `frame` or `fencedframe`) skips this check ✅[^transform-ts].
   - Otherwise, if `If-None-Match` equals the stored transform etag of the module with that URL, it answers `304` at once ✅[^transform-ts].
   - CSS requests are the exception: the browser may mix the etags of direct and imported CSS, so they get their own etag check by URL inside the transform middleware ✅[^transform-ts].
3. **Transform middleware → plugin pipeline.**
   - It calls `environment.transformRequest(url)`, which processes the URL through the environment's plugin pipeline (resolve, load, transform) ✅[^env-inst][^transform-ts].
   - TypeScript is transpiled with Oxc Transformer; Vite does no type checking ✅[^features].
   - Bare imports are detected in all served source files, and a pre-bundled dependency's import is rewritten to a URL such as `/node_modules/.vite/deps/my-dep.js?v=f3sf2ebd`, which the browser can import ✅[^features].
   - In the lab, a plugin's virtual module (`virtual:hello`, resolved to `\0virtual:hello`) was imported as `import msg from "/@id/__x00__virtual:hello"` in the served code, and that URL returned the module's code ✅[^lab]. The `\0` convention and that URL form: `vite/plugins/virtual-modules-and-hook-filters.md`.
4. **Plugin pipeline → module graph.** `transformRequest` records the module's imports and other metadata in the module graph ✅[^env-inst]. Each node holds `importers` and `importedModules` as sets of nodes, the cached result of the processed code, and the HMR (hot module replacement) fields `acceptedHmrDeps` and `isSelfAccepting` ✅[^env-inst]; the HMR walk uses them (`vite/dev-server/hot-module-replacement.md`).
5. **Transform middleware → browser (network).**
   - A URL with a dependency version query, or inside the optimized deps directory, is sent with `Cache-Control: max-age=31536000,immutable`; every other transformed module with `no-cache` ✅[^transform-ts].
   - How long the browser then keeps a dependency, and what invalidates it, is in How it works 4 of `vite/dev-server/dependency-pre-bundling.md`.
   - A `no-cache` module is asked for again on each load, so step 2's `304` is what saves the transform for source files (our reading of the two headers).
6. **Browser.** It parses the module, finds its imports, and goes back to step 1 for each one. Because imports are known only after a file is transformed, a slow transform delays everything it imports: an internal request waterfall, even with Vite's built-in pre-transformation ✅[^perf].

## Worked example
One lab script, vite 8.4.4 on Windows 11 x64 with Node.js 24.22.1, started the dev server with `createServer`, fetched `/src/main.js` (shown in the Mental model), then fetched the import URL it found there ✅[^lab]. The first two requests (How it works 3 and 5) are tabulated for both runs of that script in the Worked example of `vite/dev-server/dependency-pre-bundling.md`: the `lodash-es` import came back rewritten to a `.vite/deps/lodash-es.js?v=…` URL, and that URL came back `200` with `max-age=31536000,immutable`. The same script then made one more request:

| Request | What came back |
|---|---|
| `GET /src/card.module.css` | `Content-Type: text/javascript`, in both runs ✅[^lab] |

In that project the `node_modules` folder sat one level above the project root (`app/`), and the rewritten URL carried the absolute file path after `/@fs/`, not the `/node_modules/.vite/deps/…` shape of the docs' example. The last request shows a CSS module reaching the browser as JavaScript. In a second lab project, `/src/main.js` itself was served with `Cache-Control: no-cache` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A CSS file requested both directly and through an import | The early `304` is skipped; the transform middleware checks its etag by URL ✅[^transform-ts] | The browser may send the imported CSS module's etag for the direct request ✅[^transform-ts] |
| A request for a document (`Sec-Fetch-Dest` `document`, `iframe`, `frame` or `fencedframe`) | Skips the early `304` check ✅[^transform-ts] | — |
| DevTools "Disable Cache" on | Can have a big impact on startup and full-reload times ✅[^perf] | The `immutable` dependency responses and `304`s no longer save requests (our reading) |
| A self-signed HTTPS certificate in Chrome | Requests can stop loading ✅[^trouble] | Chrome ignores the caching directives Vite relies on; use a trusted certificate ✅[^trouble] |
| A browser extension such as an ad-blocker | Can block the Vite client's requests: a white screen with no logged errors ✅[^trouble] | Try disabling the extensions ✅[^trouble] |
| Many unbundled files on Linux | Many requests need many file descriptors; the file descriptor limit and the inotify limits can stall requests forever ✅[^trouble] | Vite does not bundle most files; raise the limits, for example `ulimit -Sn 10000` and `sudo sysctl fs.inotify.max_user_watches=524288` ✅[^trouble] |
| Extensionless import of a `.jsx` file | With the default `resolve.extensions`, costs 6 file system checks ✅[^perf] | Prefer `import './Component.jsx'`; narrowing `resolve.extensions` also helps but must still work for files in `node_modules` ✅[^perf] |
| Importing one API through a barrel file | Fetches and transforms every file the barrel re-exports ✅[^perf] | Import the individual module; in depth: `js-runtime/barrel-files.md` |
| A request that matches `server.proxy` | Not transformed by Vite ✅[^server-opts] | It is forwarded to the proxy target |
| An import with the wrong letter case | A project developed on a case-insensitive file system (Windows, macOS) and built on a case-sensitive one (Linux) can fail the build with `ENOENT: no such file or directory` or `Module not found` ✅[^trouble] | Make sure every import has the correct letter case ✅[^trouble] |
| Long operations in a plugin's `buildStart`, `config` or `configResolved` | Delay startup | Startup awaits these hooks, so they should not run long operations ✅[^perf] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Warm up with `server.warmup.clientFiles` | Listed files are transformed and cached before they are requested ✅[^server-opts] | Add only frequently used files, so as not to overload the server on startup ✅[^server-opts] |
| No warm-up | Nothing extra to transform at startup | The first request for a slow file waits for its transform, and so do the files it imports (How it works 6) |

`--open` or `server.open` also warms the entry point or the URL it opens ✅[^perf]. To find files worth warming up, `vite --debug transform` logs the transform time per file, for example `vite:transform 102.54ms /src/utils/big-utils.js`; for plugins, `vite --debug plugin-transform` or `vite-plugin-inspect` shows how long it takes to transform a file ✅[^perf].

## Takeaways
- Leave DevTools' "Disable Cache" off while you use the dev server. [rule-candidate]
- Write import paths with their extension and the exact letter case. [rule-candidate]
- Import modules directly instead of through barrel files in code served by the dev server.
- A slow transform shows up as a waterfall, not as one slow request: measure with `vite --debug transform` before adding warm-up entries.

## Verification status
- Verified: 43 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Why Vite](https://vite.dev/guide/why) — Vite project, living. Rank 1. Backs: Summary (full bundle mode), Problem. [^why]
- [Features](https://vite.dev/guide/features) — Vite project, living. Rank 1. Backs: Problem (bare imports), How it works 3. [^features]
- [Performance](https://vite.dev/guide/performance) — Vite project, living. Rank 1. Backs: Problem, How it works 6, Edge cases, Trade-offs. [^perf]
- [Server Options (docs/config/server-options.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/config/server-options.md) — Vite project, 2026. Rank 1. Backs: Edge cases (proxy), Trade-offs (warm-up). [^server-opts]
- [Using Environment Instances (docs/guide/api-environment-instances.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/api-environment-instances.md) — Vite project, 2026. Rank 1. Backs: Summary, How it works 3–4. [^env-inst]
- [Troubleshooting (docs/guide/troubleshooting.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/troubleshooting.md) — Vite project, 2026. Rank 1. Backs: Edge cases. [^trouble]
- [packages/vite/src/node/server/middlewares/transform.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/server/middlewares/transform.ts) — Vite project, 2026. Rank 1. Backs: Summary, How it works 2, 3 and 5, Edge cases. [^transform-ts]
- `vite/dev-server/dev-server-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/dev-server/dependency-pre-bundling.md` — where the `.vite/deps` files come from.
- `vite/dev-server/hot-module-replacement.md` — how the module graph is used after an edit.
- `vite/plugins/virtual-modules-and-hook-filters.md` — virtual modules and the `/@id/__x00__` URL.
- `js-runtime/barrel-files.md` — why barrel files cost requests and transforms.
- `javascript/modules/es-modules.md` — the native module system the dev server relies on.
