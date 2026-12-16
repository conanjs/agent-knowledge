---
schema: knowledge-doc/v1
type: reference
topic: vite/plugins
status: verified
applies-to: ["vite 8.x (vite.dev pages shown as v8.4.2; source read at tag v8.4.4)", "rolldown 1.x", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, plugins, rolldown, hooks, enforce, apply, hook-order, hotupdate]
derived-from: [vite/plugins/plugin-api-deep-dive.md]
ranked-sources: true
---

# Vite 8 plugin hooks and plugin order

## Summary
**TL;DR:** A Vite 8 plugin is a Rolldown plugin object plus Vite-only options and hooks ✅[^api-plugin]. Vite sorts plugins into tiers by `enforce`, then sorts each hook again by its own `order` ✅[^api-plugin][^plugins-index-ts]. In the dev server, `options` and `buildStart` run once at server start, `resolveId`, `load` and `transform` run per module request, and `moduleParsed` never runs ✅[^api-plugin]; `buildStart` runs for the client environment only, unless the plugin sets `perEnvironmentStartEndDuringDev: true` ✅[^env-plugins].
**Use this when:** you need the exact place, timing, kind or return value of a plugin hook, or the order in which Vite runs several plugins.
**Not this doc:** writing a plugin step by step → `vite/plugins/write-a-vite-plugin.md`; virtual modules and hook filters → `vite/plugins/virtual-modules-and-hook-filters.md`; whether a Rollup plugin works in Vite 8 → `vite/plugins/rollup-plugin-compatibility.md`.

## Scope
Vite 8 as shown on vite.dev (v8.4.2) and its source at tag v8.4.4, with Rolldown 1.x as the bundler. Vite 8 uses Rolldown and Oxc based tools instead of esbuild and Rollup ✅[^migration]. Two families of hooks: the **Rolldown hooks** (Rolldown splits them into build hooks and output generation hooks) and the **Vite specific hooks**, which Rollup ignores ✅[^rd-plugin-api][^api-plugin]. A **global** hook runs once; a **per-environment** hook runs once per environment and sees it as `this.environment` ✅[^env-plugins]. An environment is like one delivery address for the same parcel of code: the client (the browser) is one, a server-side rendering (SSR) runtime can be another. HMR = Hot Module Replacement. The Environment API itself is out of scope.

## Catalog

### Plugin object fields
| Field | Values | Effect |
|---|---|---|
| `name` | string, required | Shows up in warnings and errors ✅[^api-plugin] |
| `enforce` | `'pre'` · `'post'` · unset | Which tier of the resolved plugin list the plugin sits in (table below) ✅[^api-plugin] |
| `apply` | `'serve'` · `'build'` · `(config: UserConfig, env: ConfigEnv) => boolean` | Whether the plugin runs in dev, build or under a condition; by default a plugin runs in both serve and build ✅[^plugin-ts] |
| `applyToEnvironment` | `(environment: PartialEnvironment) => boolean \| PluginOption \| Promise<boolean>` | Whether the plugin is active for one environment, or which plugin replaces it there ✅[^env-plugins] |
| `perEnvironmentStartEndDuringDev` | `true` | `buildStart` and `buildEnd` run in dev for every environment, not only the client ✅[^env-plugins]; marked `@experimental` ✅[^plugin-ts] |
| `perEnvironmentWatchChangeDuringDev`, `sharedDuringBuild` | boolean | Marked `@experimental` ✅[^plugin-ts] |
| any hook as `{ handler, order, filter }` | object hook | `handler` is the actual hook method ✅[^rd-plugin-api]; `order: 'pre' \| 'post'` is allowed on all plugin hooks ✅[^rd-objecthook]; `filter` declares when the hook is called ✅[^api-plugin] |

### Resolved plugin order
| Position | Plugins |
|---|---|
| 1 | Alias ✅[^api-plugin] |
| 2 | User plugins with `enforce: 'pre'` ✅[^api-plugin] |
| 3 | Vite core plugins ✅[^api-plugin] |
| 4 | User plugins without `enforce` ✅[^api-plugin] |
| 5 | Vite build plugins, included only when the command is `build` or some environment is bundled ✅[^api-plugin][^plugins-index-ts] |
| 6 | User plugins with `enforce: 'post'` ✅[^api-plugin] |
| 7 | Vite post build plugins (minify, manifest, reporting) ✅[^api-plugin] |
| 8 | Internal server-only plugins (`clientInjectionsPlugin`, `cssAnalysisPlugin`, `importAnalysisPlugin`), always applied after everything else ✅[^plugins-index-ts] |

### Per-hook order inside that list
| Object hook `order` | Position among the plugins that have this hook |
|---|---|
| `'pre'` | First; several `'pre'` hooks keep the user's order ✅[^plugins-index-ts][^rd-objecthook] |
| unset | Kept where the enforce-ordered list puts it ✅[^plugins-index-ts] |
| `'post'` | Last; several `'post'` hooks keep the user's order ✅[^plugins-index-ts][^rd-objecthook] |

### Hook filter properties
| Hook | Filter properties | Notes |
|---|---|---|
| `resolveId` | `id` ✅[^rd-hook-filters] | Must be a RegExp: the id is the raw import text, not an absolute path ✅[^rd-hook-filters] |
| `load` | `id` ✅[^rd-hook-filters] | A string is a glob ✅[^rd-hook-filters] |
| `transform` | `id`, `moduleType`, `code` ✅[^rd-hook-filters] | A string `id` is a glob ✅[^rd-hook-filters] |
| `renderChunk` | `code` ✅[^rd-hook-filters] | — |
| any of the above | — | Which versions support filters, and the `and`, `or`, `not` limits → `vite/plugins/virtual-modules-and-hook-filters.md` (Edge cases) |

### Hook kinds
| Kind | How the hooks of several plugins run |
|---|---|
| `first` | In turn, until one returns something other than `null` or `undefined` ✅[^rd-plugin-api] |
| `sequential` | All of them, in plugin order; each async one waits for the one before ✅[^rd-plugin-api] |
| `parallel` | In plugin order, without waiting for an async hook before starting the next ✅[^rd-plugin-api] |

### Rolldown hooks in the dev server
| Hook | When the dev server calls it |
|---|---|
| `options` | Once, at server start ✅[^api-plugin] |
| `buildStart` | Once, at server start ✅[^api-plugin]; for the client environment only unless the plugin sets `perEnvironmentStartEndDuringDev: true` ✅[^env-plugins] |
| `resolveId`, `load`, `transform` | On each module request, with an extended options parameter that carries Vite-specific properties ✅[^api-plugin] |
| `buildEnd` | At server close ✅[^api-plugin]; client environment only unless the same flag is set ✅[^env-plugins] |
| `closeBundle` | At server close ✅[^api-plugin] |
| `moduleParsed` | Never: Vite avoids full AST (abstract syntax tree) parses in dev for performance ✅[^api-plugin] |
| output generation hooks other than `closeBundle` | Never ✅[^api-plugin] |

### Vite specific hooks
| Hook | When it runs | May return | Kind | Scope |
|---|---|---|---|---|
| `config` | Before the config is resolved; gets the raw user config and the config env (mode and command) ✅[^api-plugin] | A partial config, deeply merged (recommended), or nothing after mutating the config directly ✅[^api-plugin]; the v8.4.4 type is `Omit<UserConfig, 'plugins'>` ✅[^plugin-ts] | async, sequential ✅[^api-plugin] | global ✅[^api-plugin] |
| `configResolved` | After the config is resolved, to read and store the final config ✅[^api-plugin] | `void \| Promise<void>` ✅[^api-plugin] | async, parallel ✅[^api-plugin] | global ✅[^api-plugin] |
| `configureServer` | Dev server only, before Vite's internal middlewares are installed; not called in the production build ✅[^api-plugin] | Optionally a function, called after the internal middlewares are installed, to add post middleware ✅[^api-plugin] | async, sequential ✅[^api-plugin] | global ✅[^api-plugin] |
| `configurePreviewServer` | The same, for the preview server ✅[^api-plugin] | The same ✅[^api-plugin] | async, sequential ✅[^api-plugin] | global ✅[^api-plugin] |
| `closeServer` | After the dev server has been torn down, with `context.reason` `'restart'` or `'close'` ✅[^api-plugin] | `void \| Promise<void>` ✅[^api-plugin] | async, parallel ✅[^api-plugin] | global ✅[^api-plugin] |
| `transformIndexHtml` | No `order`: after the HTML has been transformed; `order: 'pre'`: before HTML processing, so an injected script goes through the plugins pipeline; `order: 'post'`: after all hooks with no order ✅[^api-plugin] | A string, `HtmlTagDescriptor[]` or `{ html, tags }` ✅[^api-plugin] | async, sequential ✅[^api-plugin] | per-environment ✅[^api-plugin] |
| `handleHotUpdate` | See Lookup notes | `Array<ModuleNode> \| void \| Promise<…>` ✅[^api-plugin] | async, sequential ✅[^api-plugin] | disputed: see Lookup notes |
| `hotUpdate` | On a file change, once per environment, in series, in the order of `server.environments` ✅[^env-plugins]; also for `'create'` and `'delete'` watch events, not only `'update'` ✅[^hotupdate-change] | `Array<EnvironmentModuleNode> \| void \| Promise<…>` ✅[^env-plugins] | async, sequential ✅[^env-plugins] | per-environment ✅[^env-plugins] |
| `applyToEnvironment` | At config time, currently after `configResolved`; Vite may move it earlier ✅[^env-plugins] | `boolean \| PluginOption \| Promise<boolean>` ✅[^env-plugins] | async, sequential ✅[^env-plugins] | per-environment ✅[^env-plugins] |

## Lookup notes
- **Order and `apply`, observed.** In the lab (vite 8.4.4), four plugins listed in the array order `normal`, `post` (`enforce: 'post'`), `pre` (`enforce: 'pre'`) and a fourth with `apply: 'serve'` ran their `buildStart` and `transform` hooks as `pre`, `normal`, `post` in `vite build`, where the `apply: 'serve'` plugin did not run at all; in the dev server the fourth plugin ran too, between `normal` and `post` ✅[^lab].
- **`enforce` is not hook order.** Hooks still follow their own `order` attribute ✅[^api-plugin]. A reporter on Vite 4.3.0-beta.5 expected a `enforce: 'pre'` plugin's `transform` to get the raw HTML of a `file.html?raw` import and got `export default "<html ..>"` instead ✅[^vite-12856]. A Vite maintainer answered that this is expected, because the core plugin for `?raw` adds `export default` in its `load` hook, which runs before `transform`; the maintainer showed the example working with `load` and said that maybe the reporter could implement their own query ✅[^vite-12856] (Rank 6).
- **`this.environment`** is available in all non-global hooks, not in `config`, `configResolved`, `configureServer` and similar ✅[^plugin-ts]. All Rolldown hooks are per-environment, as are the Vite-specific hooks that handle modules ✅[^env-plugins].
- **Plugins returned per environment.** A plugin returned from `applyToEnvironment` or `perEnvironmentPlugin` should not use Vite-specific hooks ✅[^env-plugins].
- **No plugins from `config`.** User plugins are resolved before `config` runs, so plugins injected there have no effect ✅[^api-plugin].
- **Parallel hooks run in series in Vite 8.** All parallel hooks in Rollup work as sequential hooks ✅[^migration]; Rolldown deprecates the hook option `sequential` and says hooks always work as `sequential: true` ✅[^rd-objecthook].
- **`transformIndexHtml` details.** A tag descriptor returned with no `injectTo` is prepended to `<head>` (`'head-prepend'`) ✅[^api-plugin]. The hook is not called when a framework handles entry files itself (for example SvelteKit), and in dev some `resolveId` calls get an absolute path to a generic root `index.html` as importer ✅[^api-plugin]. `@vitejs/plugin-react` 6.3.0 uses the object form with `order: 'pre'` in full bundle mode; its source comment says that in that mode Vite only transforms or bundles the scripts injected with `order: 'pre'` ✅[^plugin-react].
- **`hotUpdate` runs several times per change**, once per environment; the docs' examples return early when `this.environment.name !== 'client'` ✅[^env-plugins].
- **`handleHotUpdate` or `hotUpdate`.** Deprecating `handleHotUpdate` is planned for a future major; Vite does not recommend moving away from it yet, and `future.removePluginHookHandleHotUpdate: "warn"` lets a project try it ✅[^hotupdate-change]. `hotUpdate` sees only the current environment's modules, plus `create` and `delete` events ✅[^hotupdate-change]. `@vitejs/plugin-vue` 6.1.1 still implements `handleHotUpdate` ✅[^plugin-vue].
- **⚖️ open conflict: is `handleHotUpdate` per-environment?** Vite's Plugin API page lists it with Scope: Per-environment ✅[^api-plugin] (Rank 1). Vite's `hotUpdate` change note says it is called once for all environments, with modules mixing client and SSR information ✅[^hotupdate-change] (Rank 1). No Rank 1 source settles it.

## Takeaways
- Set `enforce` to choose a plugin's tier and `order` on the object hook to move one hook; they are separate controls.
- In dev, put per-module work in `resolveId`, `load` or `transform`; never rely on `moduleParsed` or output generation hooks other than `closeBundle`. [rule-candidate]
- Inject plugins through the `plugins` option, not from the `config` hook. [rule-candidate]

## Verification status
- Verified: 102 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Plugin API](https://vite.dev/guide/api-plugin) — Vite team, 2026. Rank 1. Backs: Summary, Scope, Catalog (fields, order, dev hooks, Vite specific hooks), Lookup notes. [^api-plugin]
- [Environment API for Plugins](https://vite.dev/guide/api-environment-plugins) — Vite team, 2026. Rank 1. Backs: Summary (`buildStart` per environment), Scope, Catalog (`applyToEnvironment`, the dev flag, `hotUpdate`), Lookup notes. [^env-plugins]
- [Migration from v7](https://vite.dev/guide/migration) — Vite team, 2026. Rank 1. Backs: Scope (Rolldown in Vite 8), Lookup notes (sequential hooks). [^migration]
- [HMR hotUpdate Plugin Hook (docs/changes/hotupdate-hook.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/changes/hotupdate-hook.md) — Vite team, 2026. Rank 1. Backs: Catalog (`hotUpdate` events), Lookup notes (deprecation plan, open conflict). [^hotupdate-change]
- [packages/vite/src/node/plugin.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/plugin.ts) — Vite team, 2026. Rank 1. Backs: Catalog (`apply`, experimental flags, `config` return type), Lookup notes (`this.environment`). [^plugin-ts]
- [packages/vite/src/node/plugins/index.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/plugins/index.ts) — Vite team, 2026. Rank 1. Backs: Summary, Catalog (resolved order, per-hook order). [^plugins-index-ts]
- [Plugin API](https://rolldown.rs/apis/plugin-api) — Rolldown team, 2026. Rank 1. Backs: Scope (hook families), Catalog (object hooks, hook kinds). [^rd-plugin-api]
- [Plugin Hook Filters](https://rolldown.rs/apis/plugin-api/hook-filters) — Rolldown team, 2026. Rank 1. Backs: Catalog (hook filter properties). [^rd-hook-filters]
- [Type Alias: ObjectHook](https://rolldown.rs/reference/TypeAlias.ObjectHook) — Rolldown team, 2026. Rank 1. Backs: Catalog (`order`), Lookup notes (`sequential` deprecation). [^rd-objecthook]
- [plugin-react src/index.ts at plugin-react@6.3.0](https://github.com/vitejs/vite-plugin-react/blob/plugin-react@6.3.0/packages/plugin-react/src/index.ts) — Vite team, 2026. Rank 1. Backs: Lookup notes (`transformIndexHtml` in full bundle mode). [^plugin-react]
- [plugin-vue src/index.ts at plugin-vue@6.1.1](https://github.com/vitejs/vite-plugin-vue/blob/plugin-vue@6.1.1/packages/plugin-vue/src/index.ts) — Vite team, 2026. Rank 1. Backs: Lookup notes (`handleHotUpdate` still used). [^plugin-vue]
- [plugin, can't pre transform assets imported with query modifiers `?raw`](https://github.com/vitejs/vite/issues/12856) — Vite issue tracker, 2023. Rank 6. Backs: Lookup notes (`enforce` versus hook order). [^vite-12856]
- `vite/plugins/plugin-api-deep-dive.md` — the judged deep dive this doc was synthesized from.

- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/plugins/write-a-vite-plugin.md` — the hooks used in one plugin, step by step.
- `vite/plugins/virtual-modules-and-hook-filters.md` — `filter` and virtual module ids in depth.
- `vite/plugins/rollup-plugin-compatibility.md` — Rollup and Rolldown plugins in Vite 8.
- `vite/environments-and-ssr/index.md` — the Environment API behind `this.environment`.
- `vite/dev-server/index.md` — HMR and the module graph.
