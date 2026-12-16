---
schema: knowledge-doc/v1
type: reference
topic: vite/environments-and-ssr
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; module-runner source and runtimes guide at tag v8.4.4)", "@vitejs/plugin-react 6.3.0 README", "Cloudflare Vite plugin docs read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, javascript-api, createServer, build, createBuilder, preview, resolveConfig, mergeConfig, loadEnv, module-runner]
derived-from: [vite/environments-and-ssr/environments-and-ssr-deep-dive.md]
ranked-sources: true
---

# Vite 8 JavaScript API and module runner API

## Summary
**TL;DR:** `createServer`, `build` and `preview` each take an optional `InlineConfig` and return a promise of a dev server, Rolldown output (or a watcher), and a preview server ✅[^js-api]; `createBuilder` returns a `ViteBuilder` whose `buildApp()` builds every environment ✅[^env-frameworks]. `resolveConfig`, `mergeConfig`, `loadEnv` and `transformWithOxc` are among the exported helpers ✅[^js-api], and the lightweight `vite/module-runner` entry point holds the API for running modules in the target runtime ✅[^env-runtimes].
**Use this when:** you drive Vite from a script (a custom dev server, a test harness, a build tool), merge configs in a plugin or framework, or create a module runner by hand.
**Not this doc:** how environments and runners fit together → `vite/environments-and-ssr/environments-and-module-runners.md`; `loadEnv`'s file order and filtering → `vite/configuration/env-variables-and-modes.md`; the SSR server that uses these calls → `vite/environments-and-ssr/server-side-rendering.md`.

## Scope
The functions exported by `vite` that the JavaScript API guide documents, the dev server methods an SSR server calls, `ViteBuilder`, and the module runner API in `vite/module-runner` and `createServerModuleRunner`, as published on vite.dev on 2026-12-16 (navigation showing v8.4.2) and in the source at tag v8.4.4. `createBuilder`'s full signature is not documented on the pages read, so only its result is listed.

## Catalog

**Server, build and preview**

| Function | Signature | Returns and notes |
|---|---|---|
| `createServer` | `createServer(inlineConfig?: InlineConfig)` | `Promise<ViteDevServer>` ✅[^js-api] |
| `build` | `build(inlineConfig?: InlineConfig)` | `Promise<RolldownOutput \| RolldownOutput[] \| RolldownWatcher>` ✅[^js-api]; cannot build arbitrary environments ✅[^env-frameworks] |
| `createBuilder` | not documented on the pages read | Resolves the config and returns a `ViteBuilder`, the build-time equivalent of `ViteDevServer` ✅[^env-frameworks] |
| `preview` | `preview(inlineConfig?: InlineConfig)` | `Promise<PreviewServer>` ✅[^js-api] |
| `InlineConfig` | `UserConfig` plus `configFile` | `configFile: false` disables automatic config file resolution ✅[^js-api] |

**Config helpers**

| Function | Signature | Returns and notes |
|---|---|---|
| `resolveConfig` | `resolveConfig(inlineConfig, command: 'build' \| 'serve', defaultMode = 'development', defaultNodeEnv = 'development', isPreview = false)` | `Promise<ResolvedConfig>`; `command` is `serve` in dev and preview ✅[^js-api] |
| `mergeConfig` | `mergeConfig(defaults, overrides, isRoot = true)` | `Record<string, any>`; pass `isRoot: false` when merging nested options, for example two `build` objects ✅[^js-api] |
| `loadConfigFromFile` | `loadConfigFromFile(configEnv, configFile?, configRoot = process.cwd(), logLevel?, customLogger?)` | Loads the config file with Rolldown; `{ path, config, dependencies }` or `null` ✅[^js-api] |
| `loadEnv` | `loadEnv(mode, envDir, prefixes = 'VITE_')` | `Record<string, string>`: the `.env` files merged with matching `process.env` variables, by default only those prefixed `VITE_` ✅[^js-api] |
| `searchForWorkspaceRoot` | `searchForWorkspaceRoot(current, root = searchForPackageRoot(current))` | `string`: looks for a `workspaces` field, `lerna.json` or `pnpm-workspace.yaml`, and falls back to `root` ✅[^js-api] |

**Transform helpers**

| Function | Signature | Returns and notes |
|---|---|---|
| `transformWithOxc` | `transformWithOxc(code, filename, options?, inMap?)` | `Promise<Omit<OxcTransformResult, 'errors'> & { warnings: string[] }>` ✅[^js-api] |
| `transformWithEsbuild` | Same parameters as `transformWithOxc` | `Promise<ESBuildTransformResult>`; deprecated in favour of `transformWithOxc` ✅[^js-api] |

**Dev server members used by an SSR server**

| Member | Signature or type | Returns and notes |
|---|---|---|
| `transformIndexHtml` | `transformIndexHtml(url, html, originalUrl?)` | `Promise<string>` ✅[^js-api]; injects the HMR (hot module replacement) client and plugins' HTML transforms ✅[^env-frameworks] |
| `ssrLoadModule` | `ssrLoadModule(url, options?: { fixStacktrace?: boolean })` | `Promise<Record<string, any>>` ✅[^js-api]; replaced by a module runner's `import`, deprecation planned for a future major ✅[^changes-ssr-runner] |
| `httpServer` | HTTP server or `null` | `null` in middleware mode ✅[^js-api] |
| `middlewares` | Connect instance | Same reference across server restarts ✅[^ssr-guide] |

**`ViteBuilder` and built environments**

| Member | Effect |
|---|---|
| `builder.buildApp()` | Builds every configured environment; the programmatic equivalent of `vite build --app` ✅[^env-frameworks] |
| `builder.build(environment)` | Builds one environment ✅[^env-frameworks] |
| `environment.isBuilt` | Lets a plugin's `buildApp` hook skip an environment already built ✅[^env-frameworks] |
| `environment.manifest` | The built environment's manifest, regardless of `build.manifest` ✅[^env-frameworks] |

**Environment helpers**

| Function or method | Effect |
|---|---|
| `isRunnableDevEnvironment(env)` | Guards access to `env.runner` ✅[^env-frameworks] |
| `createFetchableDevEnvironment(name, config, { handleRequest })`, `isFetchableDevEnvironment(env)` | Create and detect a fetchable environment, as in the frameworks guide's example ✅[^env-frameworks] |
| `env.dispatchFetch(request)` | Needs a global `Request` and a handler returning a global `Response`, or Vite throws a `TypeError` ✅[^env-frameworks] |
| `customEnvironment.hot.handleInvoke(payload)` | Answers an `invoke` payload a runner sent, for example over HTTP ✅[^env-runtimes] |

**Module runner (`vite/module-runner`)**

| Item | Signature or type | Default and notes |
|---|---|---|
| `new ModuleRunner(options, evaluator)` | `ModuleRunnerOptions`, an evaluator such as `new ESModulesEvaluator()` | `ESModulesEvaluator` runs code with `new AsyncFunction` ✅[^env-runtimes] |
| `runner.import(url)` | Two documented return types, see Lookup notes | Fetches, transforms and evaluates the module and returns it, with HMR ✅[^env-frameworks] |
| `transport` (required) | `ModuleRunnerTransport` | Without `invoke`, `send` and `connect` are required and Vite builds `invoke`; HMR needs `send` and `connect` ✅[^env-runtimes] |
| `sourcemapInterceptor` | `false \| 'node' \| 'prepareStackTrace' \| InterceptorOptions` | `node` when `process.setSourceMapsEnabled` exists, else `prepareStackTrace` ✅[^src-runner-types] |
| `hmr` | `boolean \| ModuleRunnerHmr` | `true` ✅[^src-runner-types] |
| `createImportMeta` | `(modulePath) => ModuleRunnerImportMeta \| Promise<…>` | `createDefaultImportMeta`; `createNodeImportMeta` for Node.js ✅[^src-runner-types][^env-runtimes-src] |
| `evaluatedModules` | `EvaluatedModules` | A separate module cache per runner ✅[^src-runner-types] |
| `rolldownRuntime` | `boolean` | `false`; with `true`, modules come as a Rolldown bundle with its own dev runtime, and HMR follows that runtime's module graph ✅[^src-runner-types] |

**`createServerModuleRunner(environment, options = {})` at v8.4.4** (marked `@experimental`) ✅[^src-server-runner]

| Aspect | Value |
|---|---|
| Transport | Always one built on the environment's `hot` channel ✅[^src-server-runner] |
| `createImportMeta` | `createNodeImportMeta` ✅[^src-server-runner] |
| `rolldownRuntime` | `environment.config.isBundled`, unless the options override it ✅[^src-server-runner] |
| HMR | Off when `server.hmr` is `false` or `options.hmr` is `false` ✅[^src-server-runner] |
| `sourcemapInterceptor` | Without the option: `'node'` when `process.setSourceMapsEnabled` exists, a `prepareStackTrace` interceptor otherwise ✅[^src-server-runner] |

## Lookup notes
- **`createServer` and `build` in one Node.js process.** Set `process.env.NODE_ENV` or the `mode` of both to `development`, or spawn a child process ✅[^js-api].
- **Middleware mode with a WebSocket proxy.** Provide the parent HTTP server as `middlewareMode: { server: parentServer }` ✅[^js-api].
- **`mergeConfig` inputs.** It accepts only config in object form, so call a callback config first, and it skips `null` and `undefined` values in `overrides` ✅[^js-api].
- **`loadEnv` details** (file order, `envPrefix`, the empty prefix) are in `vite/configuration/env-variables-and-modes.md`.
- **What `runner.import` returns** ⚖️ open conflict (both Rank 1). The runtimes guide: `import<T = any>(url: string): Promise<T>` ✅[^env-runtimes]. The frameworks guide: `import(url: string): Promise<Record<string, any>>` ✅[^env-frameworks].
- **The third parameter of `runInlinedModule`** ⚖️ open conflict (both Rank 1). The runtimes guide documents `id`, the ID used to fetch the module ✅[^env-runtimes]; the v8.4.4 source declares `module: Readonly<EvaluatedModuleNode>` ✅[^src-runner-types].
- **`ModuleRunnerOptions` in the runtimes guide** lists four fields (`transport`, `sourcemapInterceptor`, `hmr`, `evaluatedModules`), while its own example passes `createImportMeta` ✅[^env-runtimes]; the v8.4.4 source also has `createImportMeta` and `rolldownRuntime` ✅[^src-runner-types], so the Catalog follows the source.
- **The `FetchableDevEnvironment` class** is an implementation detail that might change at any moment ✅[^env-frameworks]; the Catalog lists the two functions the guide's example uses instead.

## Takeaways
- Pass `configFile: false` in `InlineConfig` when a script must not pick up the project's `vite.config.*`.
- Never run `createServer` and `build` in one process without aligning `NODE_ENV` or `mode`. [rule-candidate]
- Use `mergeConfig` with object configs only, and `isRoot: false` for nested options.
- Type `runner.import` results yourself: the two guides disagree on its return type.

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [JavaScript API](https://vite.dev/guide/api-javascript) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, Catalog (server, config and transform functions, dev server members), Lookup notes (`NODE_ENV`, WebSocket proxy, `mergeConfig`). [^js-api]
- [Environment API for Frameworks](https://vite.dev/guide/api-environment-frameworks) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, Catalog (`createBuilder`, `ViteBuilder`, environment helpers, `runner.import`), Lookup notes (`runner.import`, `FetchableDevEnvironment`). [^env-frameworks]
- [Environment API for Runtimes](https://vite.dev/guide/api-environment-runtimes) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, Catalog (module runner, transport, `handleInvoke`), Lookup notes (`runner.import`, `runInlinedModule`, option list). [^env-runtimes]
- [`docs/guide/api-environment-runtimes.md` at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/api-environment-runtimes.md) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: Catalog (`createNodeImportMeta`). [^env-runtimes-src]
- [`packages/vite/src/module-runner/types.ts` at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/module-runner/types.ts) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: Catalog (`ModuleRunnerOptions`), Lookup notes (`runInlinedModule`, option list). [^src-runner-types]
- [`packages/vite/src/node/ssr/runtime/serverModuleRunner.ts` at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/ssr/runtime/serverModuleRunner.ts) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: Catalog (`createServerModuleRunner`). [^src-server-runner]
- [Server-Side Rendering (SSR)](https://vite.dev/guide/ssr) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Catalog (`middlewares`). [^ssr-guide]
- [SSR Using ModuleRunner API](https://vite.dev/changes/ssr-using-modulerunner) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Catalog (`ssrLoadModule` replaced). [^changes-ssr-runner]
- `vite/environments-and-ssr/environments-and-ssr-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/configuration/env-variables-and-modes.md` — `loadEnv` and the `.env` files.
- `vite/configuration/config-loading-and-modes.md` — how the config that `resolveConfig` and `loadConfigFromFile` return is loaded.
- `vite/environments-and-ssr/environments-and-module-runners.md` — the mechanism behind the module runner API.
- `vite/environments-and-ssr/server-side-rendering.md` — these functions in an SSR server.
