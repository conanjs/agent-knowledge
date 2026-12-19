---
schema: knowledge-doc/v1
type: how-to
topic: vite/environments-and-ssr
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; module-runner source and runtimes guide at tag v8.4.4)", "@vitejs/plugin-react 6.3.0 README", "Cloudflare Vite plugin docs read 2026-12-16", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16; dev-mode SSR rerun 2026-12-19)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [vite, vite-8, ssr, middleware-mode, module-runner, ssrLoadModule, ssr-manifest, ssr-external, noExternal]
derived-from: [vite/environments-and-ssr/environments-and-ssr-deep-dive.md]
ranked-sources: true
---

# Server-side rendering with Vite 8

## Summary
**TL;DR:** In dev, run Vite in middleware mode inside your own Node.js server, pass `index.html` through `transformIndexHtml`, and load the server entry with the SSR environment's `runner.import(url)`, the modern replacement for `server.ssrLoadModule` ✅[^env-frameworks]. For production, build twice, `vite build --outDir dist/client` and `vite build --outDir dist/server --ssr src/entry-server.js`, and import the built entry instead ✅[^ssr-guide].
**Use this when:** you set up SSR (server-side rendering) by hand on Vite 8 without a meta-framework, move a dev server off `ssrLoadModule`, or decide which dependencies the SSR build bundles.
**Not this doc:** what environments and module runners are → `vite/environments-and-ssr/environments-and-module-runners.md`; a non-JavaScript backend that renders its own HTML → `vite/environments-and-ssr/backend-integration.md`; the client build's `build.*` options → `vite/build/build-options.md` (that doc does not cover SSR builds; `build.ssr`, `build.ssrManifest` and `build.ssrEmitAssets` are covered here, in step 4).

## Goal & prerequisites
**End state:** one `server.js` that, in dev, renders each page through Vite with HMR (hot module replacement), and in production renders from `dist/client/index.html` and `dist/server/entry-server.js`.

- Vite 8 and a Node.js HTTP framework that accepts Connect middleware (the guides use Express-style `app.use`).
- `index.html` with an `<!--ssr-outlet-->` placeholder where the app HTML goes.
- `src/entry-server.js` exporting `render(url)`, which returns the app's HTML for that URL, and a client entry that hydrates it.

## Steps
1. **Make the server entry accept its own updates.** With an HMR-capable environment, add this to `src/entry-server.js`; without it, a server file change invalidates the entire server module graph ✅[^env-frameworks]:
   ```js
   if (import.meta.hot) import.meta.hot.accept()
   ```
2. **Create Vite in middleware mode and render each request** in `server.js`:
   ```js
   import fs from 'node:fs'
   import path from 'node:path'
   import express from 'express'
   import { createServer, isRunnableDevEnvironment } from 'vite'

   const app = express()
   const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
   app.use(vite.middlewares)                       // mount once; survives restarts

   app.use('*', async (req, res) => {
     const url = req.originalUrl
     const raw = fs.readFileSync(path.resolve(import.meta.dirname, 'index.html'), 'utf-8')
     const template = await vite.transformIndexHtml(url, raw)   // adds the HMR client
     const ssr = vite.environments.ssr
     if (!isRunnableDevEnvironment(ssr)) throw new Error('ssr is not runnable')
     const { render } = await ssr.runner.import('/src/entry-server.js')
     res.status(200).set({ 'Content-Type': 'text/html' })
        .end(template.replace('<!--ssr-outlet-->', await render(url)))
   })
   ```
   - The SSR guide's example creates `app` with `express()` from the `express` package ✅[^ssr-guide].
   - `appType: 'custom'` turns off Vite's own HTML serving so your server takes control, and `vite.middlewares` is a Connect instance that keeps the same reference across server restarts ✅[^ssr-guide]; `vite.httpServer` is `null` in middleware mode ✅[^js-api].
   - If you proxy Vite's WebSocket through your server, pass the parent server as `middlewareMode: { server: parentServer }` ✅[^js-api].
   - `transformIndexHtml` injects the Vite HMR client and applies plugins' HTML transforms, such as the global preambles of `@vitejs/plugin-react` ✅[^env-frameworks].
   - The implicit `ssr` environment is a `RunnableDevEnvironment` by default in dev, and `isRunnableDevEnvironment` guards access to its runner ✅[^env-frameworks]. What `runner.import` does, and when the runner and its source map support are set up → `vite/environments-and-ssr/environments-and-module-runners.md` (How it works, step 4).
3. **If the code still calls `vite.ssrLoadModule`, plan its replacement.** The SSR guide's dev example still uses it ✅[^ssr-guide], but importing from a module runner has replaced it; its deprecation is only planned for a future major, so it works today ✅[^changes-ssr-runner].
   - Find the remaining uses with `future.removeSsrLoadModule: "warn"` in the config ✅[^changes-ssr-runner].
   - Remove `server.ssrFixStacktrace` and `server.ssrRewriteStacktrace` calls: the module runner does not need them unless `sourcemapInterceptor` is `false` ✅[^changes-ssr-runner].
4. **Add the two build scripts** (the SSR guide's) to `package.json` ✅[^ssr-guide]:
   ```json
   "build:client": "vite build --outDir dist/client --ssrManifest",
   "build:server": "vite build --outDir dist/server --ssr src/entry-server.js"
   ```
   - `--ssr` marks an SSR build and should also name the SSR entry ✅[^ssr-guide]. Its config form, `build.ssr` (default `false`), takes the entry as a string, while `true` requires the entry in `input` or `build.rolldownOptions.input` ✅[^build-options].
   - SSR builds are not minified (`build.minify` defaults to `false` for them, `'oxc'` for the client) and do not emit static assets unless `build.ssrEmitAssets` (default `false`) is set; that option will be replaced by `build.emitAssets` once the Environment API is stable ✅[^build-options].
   - `--ssrManifest` is optional: it writes `dist/client/.vite/ssr-manifest.json`, which maps module IDs to their chunks and asset files ✅[^ssr-guide]; in config, `build.ssrManifest` defaults to `false`, `true` writes `.vite/ssr-manifest.json`, and a string is the path relative to `build.outDir` ✅[^build-options].
5. **Add the production branch** to `server.js`: use `dist/client/index.html` as the template and `await import('./dist/server/entry-server.js')` instead of the dev-time import, and move the creation and every use of the Vite dev server behind dev-only branches ✅[^ssr-guide]. Serving the files in `dist/client` is then up to your server.
6. **Optional: preload what each page needs.** Frameworks collect the module IDs used during a render; with them and the SSR manifest the server can render preload directives for files used by async routes, or send 103 Early Hints ✅[^ssr-guide].
7. **Guard server-only and client-only code** with `import.meta.env.SSR`: the build replaces it statically, so the unused branch is tree-shaken ✅[^ssr-guide].
8. **Decide which dependencies the SSR build bundles** with the `ssr.*` options ✅[^ssr-options]:

   | Option | Type | Default and effect |
   |---|---|---|
   | `ssr.external` | `string[] \| true` | By default every dependency is externalized except linked ones; `true` externalizes all, linked ones included; names listed here win over `ssr.noExternal` ✅[^ssr-options] |
   | `ssr.noExternal` | `string \| RegExp \| (string \| RegExp)[] \| true` | Listed dependencies are bundled in the build; `true` externalizes nothing except names listed in `ssr.external`, and with `ssr.target: 'node'` Node.js built-ins are also externalized by default; with both set to `true`, `ssr.noExternal` wins ✅[^ssr-options] |
   | `ssr.target` | `'node' \| 'webworker'` | `node` ✅[^ssr-options] |
   | `ssr.resolve.conditions` | `string[]` | `['module', 'node', 'development\|production']`, or with `'browser'` instead of `'node'` for `webworker`; affects only non-externalized dependencies in the SSR build ✅[^ssr-options] |
   | `ssr.resolve.externalConditions` | `string[]` | `['node', 'module-sync']`; applies to the SSR import (including `ssrLoadModule`) of externalized direct dependencies; run Node.js with the same `--conditions` values in dev and build ✅[^ssr-options] |

   So a dependency the build leaves external is imported from the built entry at run time, and how a CommonJS package behaves there is a question of Node.js interop (see `js-runtime/require-esm-and-cjs-interop.md`).

## Verify
| Command | Expected |
|---|---|
| `curl http://localhost:<port>/` while `server.js` runs in dev | The page HTML with your app's markup in place of `<!--ssr-outlet-->`, and a script tag for the HMR client that `transformIndexHtml` injected ✅[^env-frameworks] |
| `npm run build:client` | `dist/client/.vite/ssr-manifest.json` exists ✅[^ssr-guide] |
| `npx vite build --ssr src/entry-server.js`, with `ssr: { noExternal: true }` and the default `ssr.target` (lab, vite 8.4.4) | Exit 0 and `dist/entry-server.js`, with `lodash-es` bundled into it while `import … from "node:fs"` and `import … from "path"` stayed imports ✅[^lab] |
| `node -e "import('./dist/entry-server.js').then(m => console.log('render():', m.render()))"` (lab entry: `chunk([1, 2, 3], 2)` from `lodash-es`, `typeof readFileSync`, `path.sep.length`, `import.meta.env.SSR`) | `render(): <p>[[1,2],[3]] function 1 SSR=true</p>` ✅[^lab]: the bundled dependency works and `import.meta.env.SSR` became `true` |
| `DEBUG=vite:* node dev.mjs` in `ssr/` (`createServer` with `middlewareMode: true`, `appType: 'custom'`, `logLevel: 'silent'`, `ssr: { noExternal: true }`; calls `server.ssrLoadModule('/src/entry-server.js')`, then `createServerModuleRunner(server.environments.ssr).import('/src/entry-server.js')`; lab rerun 2026-12-19, vite 8.4.4, Node.js 24.22.1) | Both calls print `<p>[[1,2],[3]] function 1 SSR=true</p>` (~4.6 s; 640 `lodash-es` files transformed through Vite, then served from memory cache; the 2026-12-16 90 s silence did not reproduce) ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Editing a module that only the server imports does not refresh the browser | By default an update to an SSR-only module does not reload the page ✅[^ssr-guide] | Framework integrations usually handle it; in a low-level setup, add a plugin that reloads the browser when an SSR-only module changes ✅[^ssr-guide] |
| Every server file change re-evaluates the whole server module graph | The server entry does not accept updates ✅[^env-frameworks] | Step 1 |
| The browser throws `@vitejs/plugin-react can't detect preamble. Something is wrong.` | The SSR app does not call `transformIndexHtml`, so the React refresh preamble is missing ✅[^plugin-react] | Import `@vitejs/plugin-react/preamble` from the client entry ✅[^plugin-react], or call `transformIndexHtml` as in step 2 |
| Code loaded with `ssrLoadModule` cannot reach a custom environment whose runner runs in another thread or process | `ssrLoadModule` imports only into the `ssr` environment and runs modules only in the Vite dev server's process ✅[^changes-ssr-runner] | Use that environment's runner, step 2 |
| `vite build` produces no output for a custom server environment | Plain `vite build` does not build custom environments: the rule → `vite/environments-and-ssr/environments-and-module-runners.md` (How it works, step 8) | Set `builder`, run `vite build --app`, or use `createBuilder()`, as described there |
| With `ssr.target: 'webworker'`, a package's browser build lands in the SSR bundle (a Rank 6 report: `solid-js` with `isServer` `false`, and `renderToString` threw) | The `webworker` default conditions include `'browser'` ✅[^ssr-options]; the report says Vite gives the SSR environment the client resolve conditions there ✅[^solid-pr] | The report's fix adds the `worker` condition, under which `solid-js` puts its server build, to the SSR environment's conditions on Vite 6 and later ✅[^solid-pr] |
| A condition set in top-level `resolve.conditions` seems ignored in the SSR build | The SSR guide (Rank 1) says the SSR build resolves package entries with `resolve.conditions` by default ✅[^ssr-guide]; a Rank 6 pull request reports that since Vite 6 the top-level option no longer reaches the SSR environment, reproduced on Vite 6 to 8 ✅[^solid-pr] | The guide governs by rank; setting `ssr.resolve.conditions` explicitly avoids depending on either |
| `ssr.noExternal: true`, the default `ssr.target` (`node`) and a Node.js built-in import, on vite 8.4.4 | One lab build: exit 0, and `import … from "node:fs"` and `import … from "path"` stayed imports ✅[^lab], the behaviour the SSR options page gives for `ssr.target: 'node'` ✅[^ssr-options] | Nothing to fix in this case. The run settles the conflict below for this one case only; it is one run, not a rule |
| `ssr.noExternal: true` and a Node.js built-in import, in any case other than the lab run above ⚖️ open conflict (both Rank 1) | The SSR guide's "SSR Bundle" section, which names webworker runtimes as one case for bundling into a single file, says that `ssr.noExternal: true` throws an error if any Node.js built-ins are imported ✅[^ssr-guide]. The SSR options page says that with `ssr.target: 'node'` the built-ins are also externalized by default ✅[^ssr-options] | No Rank 1 source settles it; check the build output of your own setup |

## Takeaways
- Load the server entry with the SSR environment's `runner.import`, not `ssrLoadModule`, in new code. [rule-candidate]
- Add `import.meta.hot.accept()` to the server entry of an HMR-capable environment. [rule-candidate]
- Build client and server separately (`--outDir dist/client`, `--outDir dist/server --ssr <entry>`), or set `builder` when there are custom environments.
- Check which dependencies the server bundle includes after changing `ssr.noExternal` or `ssr.target`.

## Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Environment API for Frameworks](https://vite.dev/guide/api-environment-frameworks) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, Steps 1–2, Verify (dev), Troubleshooting (server graph). [^env-frameworks]
- [Server-Side Rendering (SSR)](https://vite.dev/guide/ssr) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, Steps 2–7 (incl. `express()`), Verify (SSR manifest), Troubleshooting (SSR-only edits, `resolve.conditions`, `ssr.noExternal`). [^ssr-guide]
- [JavaScript API](https://vite.dev/guide/api-javascript) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Step 2 (`httpServer`, WebSocket proxy). [^js-api]
- [SSR Using ModuleRunner API](https://vite.dev/changes/ssr-using-modulerunner) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Step 3, Troubleshooting (`ssrLoadModule` reach). [^changes-ssr-runner]
- [Build Options](https://vite.dev/config/build-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Step 4 (`build.minify`, `build.ssrEmitAssets`, `build.ssrManifest`). [^build-options]
- [SSR Options](https://vite.dev/config/ssr-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Step 8, Troubleshooting (`webworker` conditions, `ssr.noExternal`). [^ssr-options]
- [@vitejs/plugin-react README](https://github.com/vitejs/vite-plugin-react/blob/plugin-react@6.3.0/packages/plugin-react/README.md) — Vite project, plugin-react 6.3.0, 2026. Rank 1. Backs: Troubleshooting (missing preamble). [^plugin-react]
- [fix: resolve the solid-js server build for webworker SSR targets (#442)](https://github.com/solidjs/solid-vite-plugin/pull/442) — solid-vite-plugin pull request, read 2026-12-16. Rank 6. Backs: Troubleshooting (`webworker` conditions, `resolve.conditions`). [^solid-pr]
- `vite/environments-and-ssr/environments-and-ssr-deep-dive.md` — the judged deep dive this doc was synthesized from.

- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/` (including the 2026-12-19 `ssr/dev.mjs` rerun in `README.md`). [^lab]

## Related
- `vite/environments-and-ssr/environments-and-module-runners.md` — what the `ssr` environment and its runner are.
- `vite/environments-and-ssr/javascript-api.md` — `createServer`, `transformIndexHtml`, `ssrLoadModule` and `createBuilder` signatures.
- `vite/build/build-options.md` — the client build's options; `build.ssr`, `build.ssrManifest` and `build.ssrEmitAssets` are covered in step 4 of this doc.
- `js-runtime/require-esm-and-cjs-interop.md` — how Node.js loads the CommonJS dependencies an SSR build leaves external.
- `javascript/best-practices/browser-loading-and-delivery.md` — preload and early hints in the browser.
