---
schema: deep-dive/v1
topic: vite/plugins
status: verified
applies-to: ["vite 8.x (vite.dev pages shown as v8.4.2; source read at tag v8.4.4)", "rolldown 1.x"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vite/plugins/plugin-hooks-and-order.md, on: 2026-12-16 }
  - { path: vite/plugins/write-a-vite-plugin.md, on: 2026-12-16 }
  - { path: vite/plugins/virtual-modules-and-hook-filters.md, on: 2026-12-16 }
  - { path: vite/plugins/rollup-plugin-compatibility.md, on: 2026-12-16 }
tags: [vite, plugins, rolldown, hooks, hook-filters, virtual-modules, hmr]
ranked-sources: true
---

# The Vite 8 plugin API: hooks, ordering, hook filters and virtual modules

## Summary

**TL;DR:** A Vite 8 plugin is a Rolldown plugin object (a `name` plus hooks) with extra Vite-only options and hooks; Vite runs the same plugin in the dev server and in the Rolldown build. Plugin order comes from `enforce` (per plugin) and then `order` (per hook); `apply` and `applyToEnvironment` decide where a plugin runs. Hook `filter`s let Rolldown skip calls into JavaScript, and virtual modules use a `virtual:` id that resolves to a `\0`-prefixed id.

**Use this when:** writing, reviewing or debugging a Vite 8 plugin; deciding whether a Rollup or Rolldown plugin works in Vite 8; choosing between `handleHotUpdate` and `hotUpdate`; finding why a plugin slows the dev server.

**Depth:** the plugin object and its conventions, every Vite-specific hook with type, kind and scope, which Rolldown hooks run in dev, how Vite orders plugins and hooks (docs and the v8.4.4 source), hook filters, virtual modules, plugin-to-client messages, per-environment state, Rollup/Rolldown compatibility, worked examples from the docs and from `@vitejs/plugin-react` and `@vitejs/plugin-vue`, and the known pitfalls. The Environment API itself, HMR (Hot Module Replacement) beyond the plugin hooks, and Rolldown's output options are in the docs listed under Related.

## 1. Mental model

**The problem.** A build tool needs a way for third parties to teach it new file types, new imports and new server behaviour, in development and in production, without forking the tool.

**The thesis.** Vite plugins extend Rolldown's plugin interface with a few extra Vite-specific options, so a plugin written once works for both dev and build. Since Vite 8, Rolldown is the bundler underneath: Vite 8 uses Rolldown and Oxc based tools instead of esbuild and Rollup. ✅[^api-plugin][^migration]

**Analogy.** Think of an assembly line. Each plugin is a station, and each hook is a kind of job (find the part, fetch the part, reshape the part). Every part travels past the stations in a fixed order; a station that only handles one kind of part puts a sign at its door (a hook filter) so the line does not stop there for other parts. Concrete artifact: a plugin whose `transform` has `filter: { id: /\.js$/ }` is only called for ids ending in `.js` (worked example in §4.2).

**Scope.** This doc covers the plugin side only. Where a plugin gets its environment (`this.environment`) is covered; the Environment API itself, the module graph and HMR boundaries, and Rolldown's chunking and output options are not (see Related).

## 2. Concept architecture

### The plugin object and its packaging

A plugin is an object whose `name` is required (it shows up in warnings and errors). It is common convention to author a plugin as a factory function that returns the plugin object and takes options. The `plugins` config option also accepts presets, several plugins as a single element, flattened internally, and ignores falsy plugins, which can switch a plugin on or off. ✅[^api-plugin]

### Two families of hooks

Rolldown splits its hooks into build hooks and output generation hooks; Vite calls these the Rolldown hooks. Vite specific hooks (`config`, `configResolved`, `configureServer`, `transformIndexHtml`, `handleHotUpdate` and others) serve Vite-specific purposes and are ignored by Rollup. ✅[^rd-plugin-api][^api-plugin]

Global hooks (config resolution and server hooks) are called once; per-environment hooks are called once per environment and expose it as `this.environment`. All Rolldown hooks are per-environment, as are the Vite-specific hooks that handle modules. The v8.4.4 source states the environment is available in all non-global hooks, not in `config`, `configResolved`, `configureServer` and similar. ✅[^env-plugins][^plugin-ts]

### Controls on a plugin and on a hook

| Control | Set on | What it decides |
|---|---|---|
| `enforce: 'pre' \| 'post'` | the plugin | which tier of the resolved plugin list the plugin sits in (§3.1) |
| `apply: 'serve' \| 'build' \| fn` | the plugin | whether the plugin runs in dev, build, or under a condition (§5.2) |
| `applyToEnvironment(env)` | the plugin | whether the plugin is active for one environment, or which plugin replaces it there (§3.6, §5.3) |
| object hook `{ handler, order, filter }` | one hook | `order` moves this hook first or last among the plugins that have it; `filter` says when it is called (§3.2, §3.7) |

Instead of a method, a hook can be an object with a `handler` property, which is the actual hook method; the object form lets a plugin add optional properties that control the hook. ✅[^rd-plugin-api]

### Virtual modules

A virtual module does not exist on the file system; a plugin resolves and provides it. Its user-facing id starts with `virtual:` by convention, and the plugin prefixes the resolved id with `\0`, a convention from the Rollup ecosystem. ✅[^rd-plugin-api]

### Naming and the plugin catalogue

- A plugin that uses no Vite specific hooks and can be a Compatible Rolldown Plugin should follow the Rolldown conventions: a `rolldown-plugin-` prefix and both the `rolldown-plugin` and `vite-plugin` keywords in `package.json`. A Vite-only plugin should use the `vite-plugin-` prefix and keyword and say in its docs why it is Vite-only; a plugin for one framework puts the framework in the prefix (`vite-plugin-vue-`, `vite-plugin-react-`, `vite-plugin-svelte-`). ✅[^api-plugin]
- Vite's Plugins page lists official plugins (`@vitejs/plugin-vue`, `@vitejs/plugin-vue-jsx`, `@vitejs/plugin-react`, `@vitejs/plugin-react-swc`, `@vitejs/plugin-rsc`, `@vitejs/plugin-legacy`), points to the Vite Plugin Registry for community plugins, and mentions Rolldown's built-in plugins. ✅[^plugins-page]

## 3. How it works

### 3.1 Vite builds one ordered plugin list

The docs give the resolved order: Alias; user plugins with `enforce: 'pre'`; Vite core plugins; user plugins without `enforce`; Vite build plugins; user plugins with `enforce: 'post'`; Vite post build plugins (minify, manifest, reporting). ✅[^api-plugin]

The v8.4.4 source (`resolvePlugins`) adds one tail: internal server-only plugins (`clientInjectionsPlugin`, `cssAnalysisPlugin`, `importAnalysisPlugin`) are always applied after everything else. Vite's build plugins are included only when the command is `build` or some environment is bundled. ✅[^plugins-index-ts]

### 3.2 Each hook gets its own order

`enforce` ordering is separate from hook ordering: hooks still follow their own `order` attribute, as usual for Rolldown hooks. ✅[^api-plugin] In the v8.4.4 source, for each hook name Vite walks the enforce-ordered list and puts plugins whose object hook has `order: 'pre'` first, `order: 'post'` last, and keeps the rest in place. ✅[^plugins-index-ts] Rolldown defines the same rule, adds that several `'pre'` or `'post'` hooks keep the user's order, and allows `order` on all plugin hooks. ✅[^rd-objecthook]

### 3.3 Hook kinds decide how several plugins' hooks run

Rolldown defines the kinds: `first` runs the hooks in turn until one returns something other than `null` or `undefined`; `sequential` runs all of them in plugin order, each async one waiting for the one before; `parallel` runs them in plugin order but does not wait for an async hook before starting the next. ✅[^rd-plugin-api] Rolldown deprecates the hook option `sequential`, keeps it only for Rollup plugin compatibility, and says hooks always work as `sequential: true`; Vite's migration guide says all parallel hooks in Rollup work as sequential hooks. ✅[^rd-objecthook][^migration]

### 3.4 The dev server: which Rolldown hooks run, and when

During dev, the Vite dev server creates a plugin container that invokes Rolldown build hooks the same way Rolldown does:

1. **Server start:** `options` and `buildStart` are called once.
2. **Each module request:** `resolveId`, `load` and `transform` are called, with an extended options parameter that carries Vite-specific properties.
3. **Server close:** `buildEnd` and `closeBundle` are called.
4. **Never in dev:** `moduleParsed`, because Vite avoids full AST (abstract syntax tree) parses for performance, and the output generation hooks other than `closeBundle`. ✅[^api-plugin]

Unless a plugin sets `perEnvironmentStartEndDuringDev: true`, `buildStart` and `buildEnd` are only called for the client environment. ✅[^env-plugins]

### 3.5 Vite specific hooks across the lifecycle

1. **`config`** modifies the config before it is resolved. It gets the raw user config and the config env (mode and command) and can return a partial config that is deeply merged, or mutate the config directly. User plugins are resolved before this hook runs, so injecting other plugins inside `config` has no effect. **`configResolved`** is then called after the config is resolved, to read and store the final config. ✅[^api-plugin]
2. **`configureServer`** is called before Vite's internal middlewares are installed, so its middlewares run first; a function it returns is called after the internal middlewares are installed, to add post middleware. `configurePreviewServer` does the same for the preview server. **`closeServer`** is called after the dev server has been torn down, with `context.reason` set to `'restart'` or `'close'`. ✅[^api-plugin]
3. **`transformIndexHtml`** with no `order` runs after the HTML has been transformed; `order: 'pre'` runs before HTML processing, so an injected script goes through the plugins pipeline; `order: 'post'` runs after all hooks with no order. ✅[^api-plugin]
4. **`applyToEnvironment`** is called at config time, currently after `configResolved` (Vite may move it earlier in the future). **`hotUpdate`**: when a file changes, the HMR algorithm runs for each environment in series, in the order of `server.environments`, so the hook is called several times. ✅[^env-plugins]

### 3.6 How a hook filter saves work

Rolldown introduced hook filters to reduce the communication overhead between the Rust and JavaScript runtimes: a plugin declares patterns that decide when a hook is called. ✅[^api-plugin] Rolldown evaluates the filter on the Rust side and calls the handler only when it matches. Several values in `include` match if any matches; `exclude` wins over `include`; several properties (say `id` and `code`) must all match. ✅[^rd-hook-filters]

### 3.7 How a virtual module id travels

Prefixing the resolved id with `\0` prevents other plugins from trying to process the id (node resolution, for example), and lets core features such as sourcemaps tell virtual modules from regular files. ✅[^rd-plugin-api] In the dev server, `\0` is not allowed in import URLs, so a `\0{id}` virtual id is encoded as `/@id/__x00__{id}` in the browser; it is decoded before it enters the plugins pipeline, so plugin hooks never see the encoded form. ✅[^api-plugin]

### 3.8 How a plugin talks to the browser

A plugin broadcasts with `server.ws.send(event, data)` and the client listens with `import.meta.hot.on(event, cb)`. The other way, the client sends with `import.meta.hot.send(event, data)` and the plugin listens with `server.ws.on(event, (data, client) => …)`, and can reply to that one client with `client.send`. ✅[^api-plugin] `environment.hot` gives the same messaging for a given environment, not only the client, and only for environments that support HMR. ✅[^env-plugins]

## 4. Worked examples

### 4.1 A virtual module

From Vite's Plugin API guide: ✅[^api-plugin]

```js
import { exactRegex } from '@rolldown/pluginutils'

export default function myPlugin() {
  const virtualModuleId = 'virtual:my-module'
  const resolvedVirtualModuleId = '\0' + virtualModuleId
  return {
    name: 'my-plugin', // required, will show up in warnings and errors
    resolveId: {
      filter: { id: exactRegex(virtualModuleId) },
      handler() { return resolvedVirtualModuleId },
    },
    load: {
      filter: { id: exactRegex(resolvedVirtualModuleId) },
      handler() { return `export const msg = "from virtual module"` },
    },
  }
}
```

Input, in app code: `import { msg } from 'virtual:my-module'; console.log(msg)`. Run: `resolveId` turns `virtual:my-module` into `\0virtual:my-module`; `load` returns the one-line module; the app logs `from virtual module`. In dev the browser requests it as `/@id/__x00__virtual:my-module` (the rule of §3.7 applied to this id).

### 4.2 A hook filter with two properties

From Rolldown's hook filter page: this filter matches a module only when its id ends in `.js`, its code contains `foo`, and its code does not contain `bar`. ✅[^rd-hook-filters]

```js
transform: {
  filter: {
    id: { include: /\.js$/, exclude: /\.ts$/ },
    code: { include: 'foo', exclude: 'bar' },
  },
  handler(code) { /* … */ },
}
```

Input `src/a.js` containing `foo()`: handler called. Input `src/b.js` containing `foo(); bar()`: not called, because `exclude` wins.

### 4.3 `transformIndexHtml`: a string, then tag descriptors

- **Return a string.** Vite's basic example replaces the page title: `transformIndexHtml(html) { return html.replace(/<title>(.*?)<\/title>/, '<title>Title replaced!</title>') }`. A descriptor returned with no `injectTo` is prepended to `<head>` (the type comment says `'head-prepend'`). ✅[^api-plugin] Input `<title>My app</title>`, output `<title>Title replaced!</title>`.
- **Return tag descriptors.** `@vitejs/plugin-react` 6.3.0 returns `[{ tag: 'script', attrs: { type: 'module' }, children: getPreambleCode(base) }]`, only when fast refresh is on and the dev server is not in bundled mode. For full bundle mode it uses the object form with `order: 'pre'`; its source comment says that in that mode Vite only transforms or bundles the scripts injected with `order: 'pre'`. ✅[^plugin-react]

### 4.4 The shape of two official plugins

- **plugin-react 6.3.0** exports a factory `viteReact(opts: Options = {}): Plugin[]` that returns several plugins, with `include` defaulting to `/\.[tj]sx?$/` and `exclude` to `/\/node_modules\//`. Its `transform` hook filters on `id` with `include` and `exclude` built by `makeIdFiltersToMatchWithQuery` from `@rolldown/pluginutils`, and it serves its refresh runtime through `resolveId` and `load` object hooks filtered with `exactRegex(runtimePublicPath)`. ✅[^plugin-react]
- **plugin-vue 6.1.1** exports `vuePlugin(rawOptions: Options = {}): Plugin<Api>`, a single plugin. It sets its `transform` filter at run time inside the `options` hook, from the current `include` (plus a `/[?&]vue\b/` query regex) and `exclude`; setting `include` or `exclude` on its API object after that hook throws. Its `resolveId` and `load` filter on its export-helper id or a `?vue` query and serve SFC (Single File Component) sub-part requests as virtual modules. ✅[^plugin-vue]

### 4.5 A loader that needs `moduleType: 'js'`

From Vite's migration guide: a `txt-loader` plugin's `load` hook, filtered on `/\.txt$/`, reads the file and returns `{ code: 'export default ' + JSON.stringify(content), moduleType: 'js' }`. ✅[^migration] Input `hello.txt` containing `hi`: the module becomes `export default "hi"`, marked as JavaScript.

### 4.6 Per-environment state

From the Environment API plugin guide: a factory keeps a `Map<Environment, { count: number }>`, sets `perEnvironmentStartEndDuringDev: true`, creates the entry in `buildStart`, counts in `transform` and logs `this.environment.name` and the count in `buildEnd`. ✅[^env-plugins] Output on server close: one line per environment, its name followed by the number of modules it transformed.

### 4.7 Inspecting and profiling a plugin

- `vite-plugin-inspect`: add `Inspect()` to `plugins`, run the dev server and open `localhost:5173/__inspect/` to see the modules; for a build, pass `build: true` with `outputDir: '.vite-inspect'`, run `vite build`, then `npx serve .vite-inspect`. ✅[^inspect]
- Transform timing: `vite --debug plugin-transform` or vite-plugin-inspect; async operations give inaccurate timings, so treat the numbers as rough estimates that still show the expensive operations. CPU profile: run `vite --profile`, visit the site, press `p` + `enter` to record a `.cpuprofile`, and open it in a tool such as speedscope. The CLI lists `-d, --debug [feat]` to show debug logs and `-f, --filter <filter>` to filter them. ✅[^perf][^cli]

## 5. Reference & invariants

### 5.1 Vite specific hooks

| Hook | Type (abridged) | Kind | Scope |
|---|---|---|---|
| `config` | `(config: UserConfig, env) => UserConfig \| null \| void` | async, sequential | global |
| `configResolved` | `(config: ResolvedConfig) => void \| Promise<void>` | async, parallel | global |
| `configureServer` | `(server: ViteDevServer) => (() => void) \| void \| Promise<…>` | async, sequential | global |
| `configurePreviewServer` | `(server: PreviewServer) => (() => void) \| void \| Promise<…>` | async, sequential | global |
| `closeServer` | `(context: { reason: 'restart' \| 'close' }) => void \| Promise<void>` | async, parallel | global |
| `transformIndexHtml` | `IndexHtmlTransformHook \| { order?: 'pre' \| 'post', handler }`, returning a string, `HtmlTagDescriptor[]` or `{ html, tags }` | async, sequential | per-environment |
| `handleHotUpdate` | `(ctx: HmrContext) => Array<ModuleNode> \| void \| Promise<…>` | async, sequential | see the open conflict in §6 |

The rows above are as Vite's Plugin API page lists them. ✅[^api-plugin]

| Hook | Type (abridged) | Kind | Scope |
|---|---|---|---|
| `hotUpdate` | `(this: { environment: DevEnvironment }, options: HotUpdateOptions) => Array<EnvironmentModuleNode> \| void \| Promise<…>` | async, sequential | per-environment |
| `applyToEnvironment` | `(environment: PartialEnvironment) => boolean \| PluginOption \| Promise<boolean>` | async, sequential | per-environment |

These two rows are as the Environment API plugin guide lists them. ✅[^env-plugins] `HotUpdateOptions.type` is `'create' | 'update' | 'delete'`: `hotUpdate` is also called for watch events other than `'update'`. ✅[^hotupdate-change]

### 5.2 Plugin-level options in the v8.4.4 source

`apply` is `'serve'`, `'build'`, or `(config: UserConfig, env: ConfigEnv) => boolean`, and by default a plugin runs in both serve and build. `config` may return `Omit<UserConfig, 'plugins'>`, a type with no `plugins` key. `sharedDuringBuild`, `perEnvironmentStartEndDuringDev` and `perEnvironmentWatchChangeDuringDev` are marked `@experimental`. ✅[^plugin-ts]

### 5.3 Rules and recommendations for plugin authors

1. **Return a partial from `config`.** The docs mark returning a partial config as recommended and say to mutate the config directly only when merging does not work. ✅[^api-plugin]
2. **Guard against a missing server.** `configureServer` is not called in the production build, so other hooks that use a stored server need to guard against its absence. ✅[^api-plugin]
3. **Keep startup hooks short and resolves few.** `buildStart`, `config` and `configResolved` should not run long and extensive operations: the dev server awaits them at startup, which delays when the site can be opened. `resolveId`, `load` and `transform` can make some files load slower; the page suggests, for example, checking whether the code contains a keyword or the id has a given extension before the full transformation, and tells plugin authors to make sure to call `this.resolve` only when needed. ✅[^perf]
4. **Hook filter support.** Filters are supported in Rollup 4.38.0+, Vite 6.3.0+ and all Rolldown versions. ✅[^rd-hook-filters] To stay backward compatible with older versions, also run the filter inside the hook handler. ✅[^api-plugin]
5. **Filter properties by hook:** `resolveId`: `id`; `load`: `id`; `transform`: `id`, `moduleType`, `code`; `renderChunk`: `code`. In `resolveId` the `id` filter must be a RegExp, because the id there is the raw import text, not an absolute path; elsewhere a string is a glob. ✅[^rd-hook-filters]
6. **Prefix custom event names** to avoid collisions with other plugins (the docs recommend it). Type their payloads by augmenting `CustomEventMap` in `'vite/types/customEvent.d.ts'`, keeping the `.d.ts` extension in the module name. ✅[^api-plugin]
7. **Key plugin state by environment.** One plugin instance serves several environments, so state needs to be keyed by `this.environment`, for example in a `Map<Environment, State>`. A plugin returned from `applyToEnvironment` or `perEnvironmentPlugin` should not use Vite-specific hooks. ✅[^env-plugins]
8. **Normalize paths before comparing them with resolved ids.** Vite resolves ids with POSIX separators, so for Vite plugins it is important to normalize paths first; `normalizePath` is exported from `vite`. ✅[^api-plugin]
9. **Declare the module type when converting to JavaScript.** Rolldown sets a module type from the resolved id's extension, so a `load` or `transform` hook that converts other content to JavaScript may need to return `moduleType: 'js'`. ✅[^migration]

### 5.4 Rollup and Rolldown plugin compatibility

- Many Rolldown or Rollup plugins work directly as Vite plugins (for example `@rollup/plugin-alias`, `@rollup/plugin-json`), but not all. One should work if it does not use `moduleParsed`, does not rely on Rolldown-specific options such as `transform.inject`, and has no strong coupling between bundle-phase and output-phase hooks. A plugin that only makes sense for the build can go under `build.rolldownOptions.plugins`, where it works like a Vite plugin with `enforce: 'post'` and `apply: 'build'`. ✅[^api-plugin]
- Not supported by Rolldown and so no longer by Vite: the `shouldTransformCachedModule`, `resolveImportMeta` and `renderDynamicImport` hooks. Deprecated and to be removed: `build.rollupOptions` (renamed `build.rolldownOptions`) and `worker.rollupOptions` (renamed `worker.rolldownOptions`). ✅[^migration]
- `handleHotUpdate` → `hotUpdate`: deprecating `handleHotUpdate` is planned for a future major; Vite does not recommend moving away from it yet, and a project can set `future.removePluginHookHandleHotUpdate` to `"warn"` to try it. ✅[^hotupdate-change]

## 6. Trade-offs, pitfalls & misconceptions

### Misconception: "Vite plugins are Rollup plugins"

- **The false belief.** Vite's Using Plugins page still says plugins are based on Rollup's plugin interface, and so does a header comment in the v8.4.4 `plugin.ts`. ✅[^using-plugins][^plugin-ts]
- **What is wrong, and what holds instead.** In Vite 8 the interface extends Rolldown's, not Rollup's: the Plugin API page says so, the v8.4.4 source declares `interface Plugin<A = any> extends RolldownPlugin<A>`, and Vite 8 uses Rolldown instead of Rollup. ✅[^api-plugin][^plugin-ts][^migration] Rolldown's interface is almost fully compatible with Rollup's, not fully. ✅[^rd-plugin-api]
- **The harm.** Rollup-only hooks stop working: `shouldTransformCachedModule`, `resolveImportMeta` and `renderDynamicImport` are no longer supported by Vite (§5.4). Rolldown also checks a plugin's sourcemap where Rollup does not, so an invalid map that Rollup accepts can fail the build. ✅[^migration][^rd-plugin-api]
- **Do instead.** Read Rolldown's plugin documentation first, as Vite's guide recommends, and check a Rollup plugin against the criteria in §5.4.

### Misconception: "`enforce: 'pre'` lets my `transform` see a module before any core plugin touched it"

- **The false belief.** A reporter on Vite 4.3.0-beta.5 expected a pre plugin's `transform` to get the original HTML of a `file.html?raw` import. ✅[^vite-12856]
- **What is wrong, and what holds instead.** A Vite maintainer answered that this is expected: the core plugin for `?raw` adds `export default` in its `load` hook, and `load` runs before `transform`; the pre plugin should use `load`, or define its own query. ✅[^vite-12856] As §3.2 shows, `enforce` places the plugin in the list, while each hook keeps its own order.
- **The harm.** The `transform` receives the already-transformed `export default "<html ..>"` instead of the HTML body. ✅[^vite-12856]
- **Do instead.** Do the work in `load`, or use a custom query.

### Misconception: "`handleHotUpdate` is deprecated in Vite 8, so a plugin must move to `hotUpdate` now"

- **What is wrong, and what holds instead.** The deprecation is only planned for a future major, and Vite does not recommend moving away from `handleHotUpdate` yet. What `hotUpdate` adds is that it sees only the current environment's modules, plus `create` and `delete` events. ✅[^hotupdate-change] The official `@vitejs/plugin-vue` 6.1.1 still implements `handleHotUpdate` and sends a `'file-changed'` event through `ctx.server.ws.send`. ✅[^plugin-vue]
- **The harm of porting carelessly.** `hotUpdate` is called once per environment, in series, so the same hook runs several times per change; the docs' examples return early when `this.environment.name !== 'client'`. ✅[^env-plugins]
- **Do instead.** Keep `handleHotUpdate` until the deprecation lands, or port to `hotUpdate` with an environment check.

### Report: "the old `handleHotUpdate` / `server.ws.send` API stopped full reloads" (Vite 7.x, Rank 6)

- **The belief.** A reporter saw edits to PHP files watched through Tailwind's `@source` trigger a CSS HMR update instead of a full page reload on Vite 7.3.1 (working on 7.0.6), and blamed `@tailwindcss/vite` for using `handleHotUpdate` and `server.ws.send`. ✅[^tw-19637]
- **What the maintainer said instead.** A Tailwind contributor said the plugin-side fix would be undone in the next version because it caused too many other problems: Tailwind only updates the CSS, the reload decision was Vite's, and Vite changed it in 7.1+; the suggested fix is a separate plugin that forces full reloads, such as `vite-plugin-full-reload`. ✅[^tw-19637] This is a Vite 7 report; no saved source confirms the behaviour on Vite 8.

### ⚖️ open conflict: is `handleHotUpdate` per-environment?

- Vite's Plugin API page lists `handleHotUpdate` with Scope: Per-environment. ✅[^api-plugin] (Rank 1)
- Vite's `hotUpdate` change note says `handleHotUpdate` is called once for all environments, with modules mixing client and SSR (server-side rendering) information. ✅[^hotupdate-change] (Rank 1)
- No saved Rank 1 source settles it; the doc takes no side.

### Hooks that do not run when you expect

- `buildStart` and `buildEnd` run in dev only for the client environment unless the plugin sets `perEnvironmentStartEndDuringDev: true` (§3.4), even though all Rolldown hooks are per-environment; a plugin that sets up per-environment state in `buildStart` without the flag gets it for the client only.
- A plugin that depends on `moduleParsed` or on output generation hooks other than `closeBundle` gets no call in dev (§3.4); this is why the compatibility criteria exclude `moduleParsed` and bundle-to-output coupling (§5.4).
- Plugins injected from the `config` hook have no effect (§3.5), and the v8.4.4 type leaves `plugins` out of `config`'s return value. ✅[^plugin-ts]
- `transformIndexHtml` is not called when a framework handles entry files itself (for example SvelteKit), and in dev some `resolveId` calls get an absolute path to a generic root `index.html` as importer, because the unbundled dev server cannot always derive the real one. ✅[^api-plugin]

### Forgetting the `\0` prefix, or using it on real files

Without `\0`, other plugins may try to process the virtual id (node resolution, for example), and sourcemaps cannot tell it from a regular file (§3.7). The opposite mistake: modules derived from a real file, such as the script of a `.vue` or `.svelte` SFC, do not need the convention, and using `\0` for them would prevent sourcemaps from working correctly. ✅[^rd-plugin-api]

### Slow plugins

- Vite's own plugins use regular expressions for code transformations in dev and a full parse only in build; community plugins' performance is out of Vite's control and can hurt the developer experience. The longer a file takes to transform, the bigger the request waterfall when the browser loads the site, and large dependencies used only in some cases should be dynamically imported to cut Node.js startup time. ✅[^perf]
- Hook filters keep JavaScript plugins out of the hot path, so adding plugins does not slow the build linearly; `withFilter` wraps plugins that ship no filters, on the consumer side. ✅[^voidzero]

### Hook filter limits in Vite

Composable filter expressions from `@rolldown/pluginutils` (`and`, `or`, `not`) are not yet supported in Vite or unplugin, only in Rolldown plugins, and the `moduleType` filter is ignored by Rollup and by Vite 7 and below, which have no module type concept. ✅[^rd-hook-filters]

### Rolldown behaviour that differs from Rollup

The `options` hook is called once when the watcher is created, not on every rebuild as in Rollup, and `writeBundle` is sequential by default, so plugins need no `sequential: true` for it. ✅[^rd-plugin-api]

### `shouldTransformCachedModule`: tracker vs source

Rolldown's Rollup-compatibility tracker listed `shouldTransformCachedModule` as not yet supported, noted Vite's worker plugins needed it, and was closed in September 2025 with the comment that all features required by Vite were complete. ✅[^rd-819] (Rank 6) The Rank 1 sources govern: Vite 8's migration guide lists the hook as not supported, and the v8.4.4 types declare it a no-op, while `@vitejs/plugin-vue` 6.1.1 still implements it. ✅[^migration][^plugin-ts][^plugin-vue]

### Rollup plugins with a Rolldown replacement

Rolldown's tracker lists `@rollup/plugin-alias` (use `resolve.alias`) and `@rollup/plugin-commonjs` as built into Rolldown, and `@rollup/plugin-typescript` as not yet compatible. ✅[^rd-819] (Rank 6)

## References

- [Plugin API](https://vite.dev/guide/api-plugin) — Vite team, 2026. Rank 1. Backs: the plugin interface, every Vite specific hook, dev hook calls, ordering, compatibility, hook filters, virtual modules, client-server messages. [^api-plugin]
- [Environment API for Plugins](https://vite.dev/guide/api-environment-plugins) — Vite team, 2026. Rank 1. Backs: global vs per-environment hooks, `hotUpdate`, per-environment state, `applyToEnvironment`, `environment.hot`. [^env-plugins]
- [Using Plugins](https://vite.dev/guide/using-plugins) — Vite team, 2026. Rank 1. Backs: the Rollup wording in §6. [^using-plugins]
- [Plugins](https://vite.dev/plugins/) — Vite team, 2026. Rank 1. Backs: the official plugins and plugin categories. [^plugins-page]
- [Migration from v7](https://vite.dev/guide/migration) — Vite team, 2026. Rank 1. Backs: Rolldown in Vite 8, unsupported hooks, `rolldownOptions` renames, sequential hooks, `moduleType: 'js'`. [^migration]
- [Performance](https://vite.dev/guide/performance) — Vite team, 2026. Rank 1. Backs: slow plugin hooks, transform timing, profiling. [^perf]
- [Command Line Interface](https://vite.dev/guide/cli) — Vite team, 2026. Rank 1. Backs: `--debug` and `--filter`. [^cli]
- [HMR hotUpdate Plugin Hook (docs/changes/hotupdate-hook.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/changes/hotupdate-hook.md) — Vite team, 2026. Rank 1. Backs: the planned `handleHotUpdate` deprecation and `HotUpdateOptions`. [^hotupdate-change]
- [packages/vite/src/node/plugin.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/plugin.ts) — Vite team, 2026. Rank 1. Backs: the Plugin type, `apply`, `config` return type, experimental flags, `shouldTransformCachedModule` no-op. [^plugin-ts]
- [packages/vite/src/node/plugins/index.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/plugins/index.ts) — Vite team, 2026. Rank 1. Backs: the resolved plugin list and per-hook sorting. [^plugins-index-ts]
- [Plugin API](https://rolldown.rs/apis/plugin-api) — Rolldown team, 2026. Rank 1. Backs: hook families and kinds, object hooks, the virtual module convention, Rollup differences. [^rd-plugin-api]
- [Plugin Hook Filters](https://rolldown.rs/apis/plugin-api/hook-filters) — Rolldown team, 2026. Rank 1. Backs: filter evaluation, matching rules, properties per hook, version support, Vite limits. [^rd-hook-filters]
- [Type Alias: ObjectHook](https://rolldown.rs/reference/TypeAlias.ObjectHook) — Rolldown team, 2026. Rank 1. Backs: hook-level `order` and the `sequential` deprecation. [^rd-objecthook]
- [plugin-react src/index.ts at plugin-react@6.3.0](https://github.com/vitejs/vite-plugin-react/blob/plugin-react@6.3.0/packages/plugin-react/src/index.ts) — Vite team, 2026. Rank 1. Backs: worked examples of a multi-plugin factory, filters and `transformIndexHtml`. [^plugin-react]
- [plugin-vue src/index.ts at plugin-vue@6.1.1](https://github.com/vitejs/vite-plugin-vue/blob/plugin-vue@6.1.1/packages/plugin-vue/src/index.ts) — Vite team, 2026. Rank 1. Backs: worked examples of a run-time filter and virtual sub-modules; `handleHotUpdate` and `shouldTransformCachedModule` still used. [^plugin-vue]
- [vite-plugin-inspect 11.3.3 README](https://unpkg.com/vite-plugin-inspect@11.3.3/README.md) — vite-plugin-inspect maintainers, 2026. Rank 1. Backs: inspecting plugins in dev and build. [^inspect]
- [Announcing Rolldown 1.0](https://voidzero.dev/posts/announcing-rolldown-1-0) — VoidZero, 2026. Rank 4. Backs: hook filters keeping JavaScript off the hot path, `withFilter`. [^voidzero]
- [[Tracking] Rollup Plugin Compat Status](https://github.com/rolldown/rolldown/issues/819) — Rolldown contributors, 2024. Rank 6. Backs: the compatibility tracker and its closing comment. [^rd-819]
- [@source file changes don't trigger full page reload on Vite 7.1+](https://github.com/tailwindlabs/tailwindcss/issues/19637) — Tailwind CSS issue tracker, 2026. Rank 6. Backs: the Vite 7 reload report. [^tw-19637]
- [plugin, can't pre transform assets imported with query modifiers `?raw`](https://github.com/vitejs/vite/issues/12856) — Vite issue tracker, 2023. Rank 6. Backs: the `enforce: 'pre'` misconception and the maintainer's answer. [^vite-12856]

## Related

- `vite/plugins/plugin-hooks-and-order.md` — the plugin fields, hooks and order as lookup tables.
- `vite/plugins/write-a-vite-plugin.md` — writing a plugin step by step, with troubleshooting.
- `vite/plugins/virtual-modules-and-hook-filters.md` — virtual modules and hook filters explained.
- `vite/plugins/rollup-plugin-compatibility.md` — Rollup and Rolldown plugins in Vite 8.
- `vite/plugins/index.md` and `vite/index.md`: the topic indexes.
- `vite/environments-and-ssr/index.md`: the Environment API (environments, module runners) this doc only touches.
- `vite/dev-server/index.md`: HMR and the module graph.
- `vite/build/index.md`: Rolldown and the production build.
- `vite/performance-and-troubleshooting/index.md`: performance beyond plugins.
- `js-runtime/barrel-files.md`: barrel files, which also cites Vite's performance page.
- `bun/bundler/plugins-and-macros.md`: Bun's `onResolve`/`onLoad` plugins and virtual modules, for comparison.
- `deno/advanced/loader-hooks.md`: Deno and Node loader hooks and virtual modules, for comparison.
