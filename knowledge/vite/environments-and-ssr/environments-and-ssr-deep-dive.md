---
schema: deep-dive/v1
topic: vite/environments-and-ssr
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; module-runner source and runtimes guide at tag v8.4.4)", "@vitejs/plugin-react 6.3.0 README", "Cloudflare Vite plugin docs read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vite/environments-and-ssr/environments-and-module-runners.md, on: 2026-12-16 }
  - { path: vite/environments-and-ssr/server-side-rendering.md, on: 2026-12-16 }
  - { path: vite/environments-and-ssr/backend-integration.md, on: 2026-12-16 }
  - { path: vite/environments-and-ssr/javascript-api.md, on: 2026-12-16 }
tags: [vite, vite-8, environment-api, ssr, module-runner, backend-integration, manifest, javascript-api, createBuilder, hmr]
ranked-sources: true
---

# Vite 8 environments, server-side rendering, backend integration and the JavaScript API

## Summary

**TL;DR:** Vite 8 runs code for targets other than the browser through *environments*: on top of one shared HTTP server, middlewares, resolved config and plugin pipeline, the dev server holds a set of independent dev environments ✅[^env-api]. Server code is loaded through a *module runner*, whose `runner.import(url)` is the modern replacement for `server.ssrLoadModule` ✅[^env-frameworks]. The Environment API is generally in the release candidate phase, and some specific APIs are still experimental ✅[^env-api].

**Use this when:** you write a server-side rendering (SSR) dev server or production server on Vite 8, run server code in another runtime (a worker thread, Cloudflare's workerd), drive Vite from code (`createServer`, `build`, `createBuilder`, `mergeConfig`, `loadEnv`), integrate Vite with a backend that renders its own HTML from `manifest.json`, or write a plugin that must tell environments apart.

**Depth:** the vocabulary (environment, `DevEnvironment` kinds, module runner, transports, global and per-environment hooks, `ViteBuilder`); the dev SSR request flow, the module runner and its transports, the app build and the two-build SSR path, backend integration; worked examples (a sample manifest and the tags it yields, a dev SSR middleware, a worker-thread runner, an HTTP-only runner, a Cloudflare Worker environment, a programmatic app build); the `ssr.*` and SSR-related `build.*` options, the JavaScript API signatures, the `ModuleRunnerOptions` at v8.4.4, and the rules a user must follow; misconceptions, edge cases and the conflicts between Vite's own pages. Not covered: the plain dev server, build options in general, configuration loading and `.env` files, the plugin API in general, meta-frameworks and Vitest (see Related).

## 1. Mental model

**The problem.** Until Vite 5 there were two implicit environments, `client` and, optionally, `ssr`, and Vite 5 did not allow apps that run in more environments (a browser, a Node server and an edge server, for example) to be properly represented ✅[^env-api]. Before the Environment API, the Vite dev server always ran server code in Node.js, even for apps deployed to Cloudflare Workers ✅[^cf-blog].

**The thesis.** Vite 6 formalized environments, so users and framework authors can create as many environments as needed to map the way their apps work in production; each dev environment is configured to match the production environment as closely as possible and is connected to a dev runtime where the code is executed ✅[^env-api].

**Analogy.** Think of one kitchen (the Vite server: one config, one plugin pipeline, one HTTP server) that cooks for several dining rooms (environments). Each room has its own waiter (a module runner) who fetches dishes from the kitchen and serves them in that room's way: the browser room, the Node.js room next door, a workerd room across the street.

**Scope and status.** For a single-page or multi-page app, no new environment APIs are exposed to the config, and Vite applies the options to a `client` environment internally, and the Environment API is in the release candidate phase: Vite will maintain stability in the APIs between major releases, some specific APIs are still considered experimental, and Vite plans to stabilize them, with potential breaking changes, in a future major release ✅[^env-api]. Whether to switch to them now is an open conflict within the same page (§6.3).

## 2. Concept architecture

### 2.1 Environments and their configuration

- **`client` and `ssr`.** In a typical SSR app, `client` runs the app in the browser, and `ssr` runs it in Node (or other server runtimes) to render pages before sending them to the browser ✅[^env-api].
- **Which ones exist.** `client` and a server environment named `ssr` are always present during dev; during build, `client` is always present and `ssr` only when explicitly configured (with `environments.ssr` or, for backward compatibility, `build.ssr`); and an app does not need to use the `ssr` name for its SSR environment ✅[^env-api].
- **`environments`.** Several environments are configured with the `environments` config option; when not explicitly documented, an environment inherits the top-level config options, while a small number of top-level options, like `optimizeDeps`, only apply to the `client` environment; the top-level `ssr` property is going to be deprecated once the Environment API is stable ✅[^env-api].

### 2.2 Dev environment kinds (communication levels)

The Environment API provides three kinds of communication levels: `RunnableDevEnvironment`, `FetchableDevEnvironment`, and a raw `DevEnvironment` that implements neither interface, for which communication is set up manually ✅[^env-frameworks].

- **`RunnableDevEnvironment`** communicates arbitrary JavaScript values (importing a module returns its real, live exports); the implicit `ssr` environment and other non-`client` environments use it by default during dev; and it requires the runner's runtime to be the same as the Vite server's ✅[^env-frameworks].
- **`FetchableDevEnvironment`** communicates only through serialized `Request`/`Response` objects over the Fetch API, which suits a runtime that cannot run Vite directly, such as Cloudflare Workers ✅[^env-frameworks].

### 2.3 Module runner, evaluator and transports

- **Module runner, evaluator, transport.** A module runner is instantiated in the target runtime, and its APIs come from `vite/module-runner`, an entry point kept as lightweight as possible; the `client` environment's module runner is implemented by importing the virtual module `/@vite/client`; the evaluator executes the code (Vite exports `ESModulesEvaluator`, which uses `new AsyncFunction`); the runner's `ModuleRunnerTransport` talks to the environment via an RPC or direct function calls and is coupled with a `HotChannel` instance on the server ✅[^env-runtimes].

### 2.4 Plugins and builds

- **Global and per-environment hooks.** Global hooks (config resolution and server hooks) are called a single time; per-environment hooks are called once for each environment and expose it through `this.environment`; all Rolldown hooks are per-environment ✅[^env-plugins].
- **`ViteBuilder`.** In the app build, Vite creates a `ViteBuilder` instance, the build-time equivalent of a `ViteDevServer` ✅[^env-frameworks].

## 3. How it works

### 3.1 A dev SSR request through a runnable environment

1. **Middleware mode.** Vite is created with `server: { middlewareMode: true }` and `appType: 'custom'`, which disables Vite's own HTML serving logic so the parent server can take control; `vite.middlewares` is a Connect instance and stays the same reference when the server restarts, so mounting it once remains valid ✅[^ssr-guide].
2. **HTML.** The handler reads `index.html` and calls `transformIndexHtml(url, template)`, which injects the Vite HMR (hot module replacement) client and applies HTML transforms from plugins, such as the global preambles from `@vitejs/plugin-react` ✅[^env-frameworks].
3. **Server entry.** `runner.import(url)` fetches, transforms and evaluates a module from the Vite module graph and returns the instantiated module with full HMR support; the runner is created lazily on first access, and creating it enables source map support by calling `process.setSourceMapsEnabled`, or by overriding `Error.prepareStackTrace` if that is not available; the entry's `render(url)` then returns the app HTML, which replaces the `<!--ssr-outlet-->` placeholder in the template ✅[^env-frameworks].

**On a file change.** The HMR algorithm runs for each environment in series, in the order of `server.environments`, so the `hotUpdate` hook is called multiple times ✅[^env-plugins]. What happens to the server entry and to the browser is in §5.4 and §6.2.

### 3.2 The module runner and its transport

- A module runner differs from `server.ssrLoadModule` because its implementation is decoupled from the server, so library and framework authors can implement their own layer of communication between the Vite server and the runner; when a transport does not implement `invoke`, its `send` and `connect` methods are required and Vite constructs `invoke` internally; HMR support requires `send` and `connect` ✅[^env-runtimes].
- `createServerModuleRunner(environment, options = {})` is marked `@experimental` in the v8.4.4 source and creates a runner that supports HMR; it always passes a transport built on the environment's `hot` channel and `createNodeImportMeta`, and sets `rolldownRuntime` to `environment.config.isBundled` unless the options override it; HMR is off when `server.hmr` is `false` or `options.hmr` is `false`, and without a `sourcemapInterceptor` option it uses `'node'` when `process.setSourceMapsEnabled` exists, a `prepareStackTrace` interceptor otherwise ✅[^src-server-runner].

### 3.3 Building environments

- **Legacy and app builds.** `vite build` and `vite build --ssr` still build only the `client` or only the `ssr` environment; when the `builder` option is set (even to `{}`, which is what `vite build --app` does), `vite build` builds the entire app, which will become the default in a future major, building environments in series in the order of the `environments` record by default ✅[^env-frameworks].
- **`buildApp` and manifests.** Plugin `buildApp` hooks with order `'pre'` or `null` run first, then the configured `builder.buildApp`, then hooks with order `'post'`, and `environment.isBuilt` lets a plugin avoid building twice; once built, an environment's manifest is on `environment.manifest` regardless of the `build.manifest` option ✅[^env-frameworks].
- **Plugins during build.** By default Vite creates a new `ResolvedConfig` per environment during build; a project opts in to sharing the full config and plugin pipeline with `builder.sharedConfigBuild: true`, and a plugin with `sharedDuringBuild: true` ✅[^env-plugins].

### 3.4 Production SSR with two builds

- The SSR guide's scripts run `vite build --outDir dist/client` and `vite build --outDir dist/server --ssr src/entry-server.js`, where the `--ssr` flag marks an SSR build and should also specify the SSR entry; in production the server uses `dist/client/index.html` as the template and `import('./dist/server/entry-server.js')` instead of `vite.ssrLoadModule`, with the Vite dev server moved behind dev-only branches ✅[^ssr-guide].
- **SSR manifest.** `--ssrManifest` on the client build generates `dist/client/.vite/ssr-manifest.json`, which maps module IDs to their associated chunks and asset files; frameworks must collect the module IDs used during a render, and with them the server can render preload directives for files used by async routes, or 103 Early Hints; and `import.meta.env.SSR` is statically replaced during build, which allows tree-shaking of unused branches ✅[^ssr-guide].

### 3.5 Backend integration

- **Setup.** `build.manifest: true` generates `.vite/manifest.json` in `outDir`, the example sets `server.cors.origin` to the origin the browser accesses, and unless the module preload polyfill is disabled the app entry imports `vite/modulepreload-polyfill`.
- **Dev.** The backend's HTML template loads `/@vite/client` and the app entry as module scripts from the Vite dev server, and for assets such as images to load, either proxy static asset requests to the Vite server or set `server.origin` ✅[^backend].
- **Production.** The manifest is a `Record<name, chunk>` of `ManifestChunk` objects whose only required field is `file`; entry and dynamic entry chunks are keyed by their `src` path relative to the project root, non-entry chunks by the generated file's base name prefixed with `_`, and worker chunks by the generated file name prefixed with `_worker_` ✅[^backend].

## 4. Worked examples

### 4.1 From a manifest to HTML tags (backend integration)

An excerpt of the guide's sample `.vite/manifest.json`:

```json
{
  "_shared-B7PI925R.js": { "file": "assets/shared-B7PI925R.js", "name": "shared", "css": ["assets/shared-ChJ_j-JJ.css"] },
  "baz.js": { "file": "assets/baz-B2H3sXNv.js", "name": "baz", "src": "baz.js", "isDynamicEntry": true },
  "views/bar.js": { "file": "assets/bar-gkvgaI9m.js", "name": "bar", "src": "views/bar.js", "isEntry": true,
                    "imports": ["_shared-B7PI925R.js"], "dynamicImports": ["baz.js"] },
  "views/foo.js": { "file": "assets/foo-BRBmoGS9.js", "name": "foo", "src": "views/foo.js", "isEntry": true,
                    "imports": ["_shared-B7PI925R.js"], "css": ["assets/foo-5UjPuW-k.css"] }
}
```

For the entry `views/foo.js`, the guide's tags are:

```html
<link rel="stylesheet" href="assets/foo-5UjPuW-k.css" />
<link rel="stylesheet" href="assets/shared-ChJ_j-JJ.css" />
<script type="module" src="assets/foo-BRBmoGS9.js"></script>
<!-- optional -->
<link rel="modulepreload" href="assets/shared-B7PI925R.js" />
```

These are the guide's tags for `views/foo.js`; for `views/bar.js`, which has no CSS of its own, the guide lists only the shared stylesheet, the `bar` script and the optional `modulepreload` of the shared chunk; the `importedChunks` helper its template uses to follow `imports` is for illustration and is not provided by Vite ✅[^backend].

### 4.2 A dev SSR middleware on a runnable environment named `server`

```js
const viteServer = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  environments: { server: {} }, // modules run in the same process as the Vite server
})
const serverEnvironment = viteServer.environments.server

app.use('*', async (req, res) => {
  const url = req.originalUrl
  let template = fs.readFileSync(path.resolve(import.meta.dirname, 'index.html'), 'utf-8')
  template = await viteServer.transformIndexHtml(url, template)
  const { render } = await serverEnvironment.runner.import('/src/entry-server.js')
  const html = template.replace(`<!--ssr-outlet-->`, await render(url))
  res.status(200).set({ 'Content-Type': 'text/html' }).end(html)
})
```

This is the frameworks guide's example, shortened; the guide notes that TypeScript may need a cast to `RunnableDevEnvironment`, or an `isRunnableDevEnvironment` guard, to reach `runner` ✅[^env-frameworks].

### 4.3 A module runner in a worker thread

The runner side builds a transport from `parentPort` (`connect` registers `onMessage` and `onDisconnection`, `send` posts the message) and creates `new ModuleRunner({ transport, createImportMeta: createNodeImportMeta }, new ESModulesEvaluator())`; the server side registers the environment under `environments.worker.dev.createEnvironment` ✅[^env-runtimes-src].

### 4.4 An HTTP-only runner

A runner whose transport implements only `invoke`, posting each payload to `http://my-vite-server/invoke` with `fetch`, sets `hmr: false` because HMR requires `transport.connect`, and on the server `customEnvironment.hot.handleInvoke(payload)` answers the request ✅[^env-runtimes].

### 4.5 A Cloudflare Worker as an environment

Adding a Worker with the Cloudflare Vite plugin creates an extra environment named after the Worker with dashes replaced by underscores, so the Worker `my-worker` is configured under `environments.my_worker`, where the docs' example sets a `define` replacement; with TanStack Start or React Router v8, the docs assign the Worker to the `ssr` environment with `cloudflare({ viteEnvironment: { name: "ssr" } })`, so its configuration merges with the framework's SSR configuration ✅[^cf-envs].

### 4.6 A programmatic app build

```js
import { createBuilder } from 'vite'

const builder = await createBuilder()
await builder.buildApp()
```

`createBuilder` resolves the config and returns a `ViteBuilder`, whose `buildApp()` builds every configured environment and is the programmatic equivalent of `vite build --app`, while `builder.build(environment)` builds a single one ✅[^env-frameworks].

## 5. Reference & invariants

### 5.1 SSR options

| Option | Type | Default and behaviour |
|---|---|---|
| `ssr.external` | `string[] \| true` | By default every dependency is externalized except linked dependencies; `true` externalizes all, linked ones included; names listed here take priority over `ssr.noExternal` ✅[^ssr-options] |
| `ssr.noExternal` | `string \| RegExp \| (string \| RegExp)[] \| true` | Listed dependencies are not externalized and get bundled in build; `true` externalizes none except names listed in `ssr.external`; when both are `true`, `ssr.noExternal` wins and nothing is externalized ✅[^ssr-options] |
| `ssr.target`, `ssr.resolve.conditions`, `ssr.resolve.externalConditions` | `'node' \| 'webworker'`; `string[]`; `string[]` | `ssr.target` defaults to `node`; the conditions default to `['module', 'node', 'development\|production']` (`['module', 'browser', 'development\|production']` for `webworker`) and only affect non-externalized dependencies during the SSR build; the external conditions default to `['node', 'module-sync']` and apply to the SSR import (including `ssrLoadModule`) of externalized direct dependencies ✅[^ssr-options] |
| `build.ssr`, `build.ssrManifest`, `build.ssrEmitAssets`, `build.minify` | `boolean \| string` each; `boolean`; `boolean \| 'oxc' \| 'terser' \| 'esbuild'` | `build.ssr` and `build.ssrManifest` default to `false`; for `build.ssr` a string names the SSR entry and `true` requires the entry in `input` or `build.rolldownOptions.input`; for `build.ssrManifest` `true` writes `.vite/ssr-manifest.json` and a string is the path relative to `build.outDir`; SSR builds do not emit static assets unless `build.ssrEmitAssets` (default `false`) is set, and it will be replaced by `build.emitAssets` once the Environment API is stable; `build.minify` defaults to `'oxc'` for the client build and `false` for the SSR build ✅[^build-options] |

### 5.2 JavaScript API signatures

| Function | Signature and result |
|---|---|
| `createServer`, `build`, `preview` | `createServer(inlineConfig?: InlineConfig): Promise<ViteDevServer>`; `build(inlineConfig?: InlineConfig): Promise<RolldownOutput \| RolldownOutput[] \| RolldownWatcher>`; `preview(inlineConfig?: InlineConfig): Promise<PreviewServer>` ✅[^js-api] |
| `resolveConfig`, `mergeConfig` | `resolveConfig(inlineConfig, command: 'build' \| 'serve', defaultMode = 'development', defaultNodeEnv = 'development', isPreview = false): Promise<ResolvedConfig>`, where `command` is `serve` in dev and preview; `mergeConfig(defaults, overrides, isRoot = true): Record<string, any>`, with `isRoot` set to `false` when merging, for example, two `build` options ✅[^js-api] |
| `loadEnv`, `searchForWorkspaceRoot` | `loadEnv(mode, envDir, prefixes = 'VITE_'): Record<string, string>` merges `.env` files with the matching `process.env` variables, by default only those prefixed `VITE_`; `searchForWorkspaceRoot(current, root = searchForPackageRoot(current)): string` looks for a `workspaces` field, `lerna.json` or `pnpm-workspace.yaml`, else falls back to `root` ✅[^js-api] |
| `transformWithOxc`, `transformWithEsbuild`, `loadConfigFromFile` | `transformWithOxc(code, filename, options?, inMap?): Promise<Omit<OxcTransformResult, 'errors'> & { warnings: string[] }>`; `transformWithEsbuild` has the same parameters, returns `Promise<ESBuildTransformResult>` and is deprecated in favour of `transformWithOxc`; `loadConfigFromFile(configEnv, configFile?, configRoot = process.cwd(), logLevel?, customLogger?)` loads a config file with Rolldown and returns `{ path, config, dependencies }` or `null` ✅[^js-api] |

On the dev server, `transformIndexHtml(url, html, originalUrl?)` returns `Promise<string>` and `ssrLoadModule(url, options?: { fixStacktrace?: boolean })` returns `Promise<Record<string, any>>`; `InlineConfig` extends `UserConfig` with `configFile`, where `false` disables automatic config file resolution, and `ViteDevServer.httpServer` is `null` in middleware mode ✅[^js-api].

### 5.3 `ModuleRunnerOptions` at v8.4.4

| Field | Type | Default |
|---|---|---|
| `transport` (required), `sourcemapInterceptor`, `hmr` | `ModuleRunnerTransport`; `false \| 'node' \| 'prepareStackTrace' \| InterceptorOptions`; `boolean \| ModuleRunnerHmr` | the interceptor prefers `node` if `process.setSourceMapsEnabled` is available, else `prepareStackTrace`; `hmr` defaults to `true` ✅[^src-runner-types] |
| `createImportMeta`, `evaluatedModules`, `rolldownRuntime` | `(modulePath) => ModuleRunnerImportMeta \| Promise<…>`; `EvaluatedModules`; `boolean` | `createDefaultImportMeta`; a separate module cache per runner; `false` (when `true`, modules come as a Rolldown bundle with its own dev runtime, and HMR follows that runtime's module graph) ✅[^src-runner-types] |

### 5.4 Rules

- When `createServer` and `build` run in the same Node.js process, set `process.env.NODE_ENV` or the `mode` of both to `development`, or spawn a child process; with middleware mode and a WebSocket proxy, the parent HTTP server should be provided in `middlewareMode` (`middlewareMode: { server: parentServer }`); and `mergeConfig` accepts only config in object form (call a callback config first), and skips `null` and `undefined` values in `overrides` ✅[^js-api].
- When setting `ssr.resolve.externalConditions`, run Node with the same `--conditions` values in both dev and build ✅[^ssr-options].
- `dispatchFetch` requires an instance of the global `Request` and a returned instance of the global `Response`, otherwise Vite throws a `TypeError` ✅[^env-frameworks].
- `HotChannel` transports have `server.fs` restrictions by default, and a transport not exposed over the network (worker threads, in-process calls) can set `skipFsCheck: true`; when a `HotChannel` has `on`/`off` methods, make sure they implement the `vite:client:connect` and `vite:client:disconnect` events, and the `HotChannelClient` object passed to the event handler must have the same reference for the same connection ✅[^env-runtimes].
- With HMR-capable environments, you should add `import.meta.hot.accept()` in the server entry; without it, server file changes invalidate the entire server module graph ✅[^env-frameworks].
- With `@vitejs/plugin-react` behind a backend, add the React refresh preamble script (it imports `/@react-refresh` and sets `window.__vite_plugin_react_preamble_installed__ = true`) before the dev scripts, since the plugin cannot modify HTML the backend serves ✅[^backend].
- In production, render the entry's CSS, then the CSS of recursively imported chunks, then the entry script, then optional `modulepreload` links, the order the guide recommends for optimal performance; with the experimental `build.chunkImportMap`, inject `importmap.json` as a `<script type="importmap">` before any `<script type="module">` or `<link rel="modulepreload">` ✅[^backend].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

- **"`server.ssrLoadModule` is still the way to load server code."** Wrong for new code: the changes page says `server.ssrLoadModule` has been replaced by importing from a module runner, and its deprecation is only planned for a future major, so it still works today; the harm of staying on it: it imports modules only into the `ssr` environment and runs them only in the Vite dev server's process, so it cannot reach a custom environment whose runner runs in another thread or process ✅[^changes-ssr-runner]. Instead, import with `moduleRunner.import(url)`, set `future.removeSsrLoadModule: "warn"` to find the remaining uses, and drop the `server.ssrFixStacktrace` and `server.ssrRewriteStacktrace` calls, which the module runner does not need unless `sourcemapInterceptor` is `false` ✅[^changes-ssr-runner].
- **"`vite build` builds every environment."** Wrong: `vite build` and `vite build --ssr` still build only `client` or only `ssr`, and the standalone `build` function cannot build arbitrary environments, so a custom environment is left out of the build; instead, set `builder` (or run `vite build --app`), or call `createBuilder()` and `builder.buildApp()` ✅[^env-frameworks].
- **"A plugin can tell environments apart with the `ssr` flag."** Vite's plugin guide says an `ssr` boolean was enough to identify the current environment only while there were two environments (`client` and `ssr`); with more environments, such as `ssr` next to a Worker environment, a boolean no longer says which one a hook runs in. Instead, read `this.environment`, which plugin hooks now expose, and use the environment-scoped APIs that replaced the ones taking an `ssr` boolean (for example `environment.moduleGraph.getModuleByUrl(url)`) ✅[^env-plugins].
- **"A release-candidate API is a stable API."** Not for every part: the `FetchableDevEnvironment` class is an implementation detail that might change at any moment, so use `createFetchableDevEnvironment` and `isFetchableDevEnvironment`, as the guide's example does, rather than the class ✅[^env-frameworks]; `createServerModuleRunner` is marked `@experimental` (§3.2); and the changes listed under Considering are often experimental APIs that Vite does not recommend switching to yet ✅[^changes]. The harm, as the docs state it, is that such APIs may change.
- **"With `ssr.target: 'webworker'`, the server build of a package is resolved."** A Rank 6 pull request reports that with `ssr.target: 'webworker'` Vite gives the SSR environment the client resolve conditions (the Rank 1 default for `webworker` includes `'browser'`, §5.1); the harm it reports: the SSR build bundled the browser build of `solid-js`, so `isServer` was `false` and `renderToString` threw; its fix adds the `worker` condition, under which `solid-js` puts its server build, to the SSR environment's conditions on Vite 6 and later ✅[^solid-pr].
- **"A module's exports object stays current across a full reload."** It does not: on a full-reload event the runner re-executes the affected modules and overrides the exports object instead of updating it, so call `import` again or read the module from `evaluatedModules` if you rely on the latest exports ✅[^env-runtimes].

### 6.2 Edge cases and trade-offs

- **SSR-only edits do not refresh the browser.** By default, updating a module imported only by the SSR environment does not reload the page in the browser; framework integrations usually handle this, and a low-level SSR setup can add a plugin that reloads the browser when an SSR-only module changes ✅[^ssr-guide].
- **Missing React preamble in SSR.** An SSR app that does not call `transformIndexHtml` can import `@vitejs/plugin-react/preamble` from its client entry, otherwise the browser throws `@vitejs/plugin-react can't detect preamble. Something is wrong.` ✅[^plugin-react]. The backend-integration guide gives only the inline preamble script (§5.4); the two pages cover different setups rather than disagree.
- **The SSR guide still uses `vite.ssrLoadModule`** in its dev example ✅[^ssr-guide]. This is the older path, which the changes page (Rank 1) says the module runner has replaced (§6.1).
- **The runtimes guide's `ModuleRunnerOptions` lists four fields** (`transport`, `sourcemapInterceptor`, `hmr`, `evaluatedModules`), while its own example passes `createImportMeta` ✅[^env-runtimes]. The v8.4.4 source also has `createImportMeta` and `rolldownRuntime` (§5.3), so trust the source's list.
- **`hotUpdate` and the SSR runner cache** ⚖️ open conflict, both Rank 6, in the same Astro pull request. Its changelog entry says returning an empty array from `hotUpdate` for SSR-only changes left the runner's evaluated module cache stale, so requests kept returning old content, and that returning the SSR-only modules fixes it ✅[^astro-pr]. A commit in the same pull request says returning them triggers a heavy full reload of the module runner that clears the entire evaluation cache, which broke end-to-end tests, and instead invalidates the runner's `evaluatedModules` cache for each changed module, returns `[]`, and sends a full reload through `environment.hot` for non-runnable environments such as workerd ✅[^astro-pr].

### 6.3 Open conflicts and rank decisions

- **Adopt the Environment API now?** ⚖️ open conflict, both Rank 1, same page. The release-candidate banner says Vite will maintain stability in the APIs between major releases ✅[^env-api]. The Backward Compatibility section says "We don't recommend switching to Environment API yet" ✅[^env-api].
- **Which dev environment kind to build on?** ⚖️ open conflict, both Rank 1, same page. The frameworks guide recommends `FetchableDevEnvironment` over `RunnableDevEnvironment`, since the latter is possible only in a limited set of runtimes ✅[^env-frameworks]. It also says it is looking for feedback on the `FetchableDevEnvironment` proposal ✅[^env-frameworks].
- **What `runner.import` returns.** ⚖️ open conflict, both Rank 1. The runtimes guide's signature is `import<T = any>(url: string): Promise<T>` ✅[^env-runtimes]. The frameworks guide's is `import(url: string): Promise<Record<string, any>>` ✅[^env-frameworks].
- **The third parameter of `runInlinedModule`.** ⚖️ open conflict, both Rank 1. The runtimes guide documents it as `id`, the ID that was used to fetch the module ✅[^env-runtimes]. The v8.4.4 source declares `module: Readonly<EvaluatedModuleNode>` ✅[^src-runner-types].
- **`ssr.noExternal: true` and Node.js built-ins.** ⚖️ open conflict, both Rank 1. The SSR guide says it throws an error if any Node.js built-ins are imported ✅[^ssr-guide]. The SSR options page says that with `ssr.target: 'node'`, Node.js built-ins are also externalized by default ✅[^ssr-options].
- **Does `resolve.conditions` reach the SSR environment?** The SSR guide (Rank 1) says package entry resolution uses the conditions set in `resolve.conditions` for the SSR build by default ✅[^ssr-guide]. A Rank 6 pull request reports that since Vite 6 the top-level `resolve.conditions` no longer reaches the SSR environment, reproduced on Vite 6 to 8 with its issue's config ✅[^solid-pr]. The guide governs by rank; setting `ssr.resolve.conditions` explicitly avoids depending on either.

## References

- [Environment API](https://vite.dev/guide/api-environment) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: release-candidate status, the history of environments, `environments` config and inheritance, which environments exist, the `ssr` property's deprecation, the "don't switch yet" note. [^env-api]
- [Environment API for Frameworks](https://vite.dev/guide/api-environment-frameworks) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: communication levels, `runner.import`, the dev SSR example, `FetchableDevEnvironment`, the app build, `buildApp`, `environment.manifest`, `createBuilder`. [^env-frameworks]
- [Environment API for Plugins](https://vite.dev/guide/api-environment-plugins) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: global and per-environment hooks, `this.environment`, `hotUpdate` order, shared plugins during build. [^env-plugins]
- [Environment API for Runtimes](https://vite.dev/guide/api-environment-runtimes) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: module runner, evaluator, transports, `HotChannel` rules, full-reload behaviour, the HTTP runner, the documented option list and signatures. [^env-runtimes]
- [`docs/guide/api-environment-runtimes.md` at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/api-environment-runtimes.md) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: the worker-thread runner example. [^env-runtimes-src]
- [`packages/vite/src/module-runner/types.ts` at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/module-runner/types.ts) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: `ModuleRunnerOptions`, `ModuleRunnerHmr`, `runInlinedModule`. [^src-runner-types]
- [`packages/vite/src/node/ssr/runtime/serverModuleRunner.ts` at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/ssr/runtime/serverModuleRunner.ts) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: `createServerModuleRunner` and its defaults. [^src-server-runner]
- [Server-Side Rendering (SSR)](https://vite.dev/guide/ssr) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: middleware mode, the two-build production path, the SSR manifest, `import.meta.env.SSR`, SSR-only updates, `ssr.noExternal: true`, resolve conditions. [^ssr-guide]
- [JavaScript API](https://vite.dev/guide/api-javascript) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: the API signatures, `InlineConfig`, `NODE_ENV` note, WebSocket proxy note, `mergeConfig` rules. [^js-api]
- [SSR Options](https://vite.dev/config/ssr-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: `ssr.*` types and defaults, the `--conditions` rule. [^ssr-options]
- [Build Options](https://vite.dev/config/build-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: `build.ssr`, `build.ssrManifest`, `build.ssrEmitAssets`, `build.minify` defaults. [^build-options]
- [Backend Integration](https://vite.dev/guide/backend-integration) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: `build.manifest`, dev script tags, the React preamble, the manifest format and keys, the tag order and the worked tags, import maps. [^backend]
- [SSR Using ModuleRunner API](https://vite.dev/changes/ssr-using-modulerunner) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: `ssrLoadModule` replaced, planned deprecation, `future.removeSsrLoadModule`, stack traces. [^changes-ssr-runner]
- [Breaking Changes](https://vite.dev/changes/) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Planned and Considering changes, experimental status. [^changes]
- [@vitejs/plugin-react README](https://github.com/vitejs/vite-plugin-react/blob/plugin-react@6.3.0/packages/plugin-react/README.md) — Vite project, plugin-react 6.3.0, 2026. Rank 1. Backs: the `preamble` import and the missing-preamble error. [^plugin-react]
- [Vite environments (Cloudflare Vite plugin)](https://developers.cloudflare.com/workers/vite-plugin/reference/vite-environments/) — Cloudflare, living, read 2026-12-16. Rank 1. Backs: the Worker environment name and `viteEnvironment.name`. [^cf-envs]
- ["Just use Vite"… with the Workers runtime](https://blog.cloudflare.com/introducing-the-cloudflare-vite-plugin) — Cloudflare blog, 2025-04-08. Rank 4. Backs: server code always ran in Node.js before the Environment API. [^cf-blog]
- [Fix dev server serving stale content for files outside project root (#16757)](https://github.com/withastro/astro/pull/16757) — Astro project pull request, read 2026-12-16. Rank 6. Backs: the `hotUpdate` and runner-cache conflict. [^astro-pr]
- [fix: resolve the solid-js server build for webworker SSR targets (#442)](https://github.com/solidjs/solid-vite-plugin/pull/442) — solid-vite-plugin pull request, read 2026-12-16. Rank 6. Backs: `webworker` conditions and the `solid-js` failure. [^solid-pr]

[^env-api]: https://vite.dev/guide/api-environment
[^env-frameworks]: https://vite.dev/guide/api-environment-frameworks
[^env-plugins]: https://vite.dev/guide/api-environment-plugins
[^env-runtimes]: https://vite.dev/guide/api-environment-runtimes
[^env-runtimes-src]: https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/api-environment-runtimes.md
[^src-runner-types]: https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/module-runner/types.ts
[^src-server-runner]: https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/ssr/runtime/serverModuleRunner.ts
[^ssr-guide]: https://vite.dev/guide/ssr
[^js-api]: https://vite.dev/guide/api-javascript
[^ssr-options]: https://vite.dev/config/ssr-options
[^build-options]: https://vite.dev/config/build-options
[^backend]: https://vite.dev/guide/backend-integration
[^changes-ssr-runner]: https://vite.dev/changes/ssr-using-modulerunner
[^changes]: https://vite.dev/changes/
[^plugin-react]: https://github.com/vitejs/vite-plugin-react/blob/plugin-react@6.3.0/packages/plugin-react/README.md
[^cf-envs]: https://developers.cloudflare.com/workers/vite-plugin/reference/vite-environments/
[^cf-blog]: https://blog.cloudflare.com/introducing-the-cloudflare-vite-plugin
[^astro-pr]: https://github.com/withastro/astro/pull/16757
[^solid-pr]: https://github.com/solidjs/solid-vite-plugin/pull/442

## Related

- `vite/environments-and-ssr/environments-and-module-runners.md` — environments, module runners and transports explained.
- `vite/environments-and-ssr/server-side-rendering.md` — the SSR dev server and production build step by step.
- `vite/environments-and-ssr/backend-integration.md` — a non-JavaScript backend with Vite's dev server and manifest.
- `vite/environments-and-ssr/javascript-api.md` — the JavaScript API signatures and `ModuleRunnerOptions` as lookup tables.
- `vite/environments-and-ssr/index.md` — this subtopic.
- `vite/index.md` and the sibling subtopics `vite/dev-server/`, `vite/build/` (the production build deep dive, `vite/build/build-deep-dive.md`), `vite/configuration/`, `vite/plugins/`.
- `javascript/modules/es-modules.md` — ES modules and dynamic `import()`.
- `js-runtime/require-esm-and-cjs-interop.md` and `js-runtime/require-esm-and-cjs-interop-deep-dive.md` — CommonJS and ES module interop in Node.js, behind `ssr.external` choices.
- `javascript/best-practices/browser-loading-and-delivery.md` — browser loading and preload, for the preload directives.
- `bun/bundler/fullstack-dev-server-and-html.md` — Bun's Vite-like dev server, for comparison.
