---
schema: knowledge-doc/v1
type: how-to
topic: vite/plugins
status: verified
applies-to: ["vite 8.x (vite.dev pages shown as v8.4.2; source read at tag v8.4.4)", "rolldown 1.x", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, plugins, how-to, virtual-modules, hook-filters, configureServer, middleware, hmr, vite-plugin-inspect]
derived-from: [vite/plugins/plugin-api-deep-dive.md]
ranked-sources: true
---

# Writing a Vite 8 plugin

## Summary
**TL;DR:** Write a factory function that takes options and returns the plugin object, or several ✅[^api-plugin]. Give each hook that handles only some modules a `filter`, resolve a virtual module to a `\0`-prefixed id, keep dev-only work in a plugin with `apply: 'serve'`, and add middleware in `configureServer` ✅[^api-plugin][^plugin-ts]. Check the result with vite-plugin-inspect at `localhost:5173/__inspect/` ✅[^inspect].
**Use this when:** you write a project-local or published Vite 8 plugin, or review one before it slows the dev server.
**Not this doc:** every hook's timing and return value → `vite/plugins/plugin-hooks-and-order.md`; why filters and `\0` work → `vite/plugins/virtual-modules-and-hook-filters.md`; reusing a Rollup plugin → `vite/plugins/rollup-plugin-compatibility.md`.

## Goal & prerequisites
**End state:** a plugin `vite-plugin-app-info` in the project that serves a virtual module `virtual:app-info`, replaces an `__APP_VERSION__` token in source files, answers `GET /__app-info` in the dev server and greets the browser over the HMR (Hot Module Replacement) connection.

**Prerequisites:**
- Vite 8 and `@rolldown/pluginutils` (for `exactRegex`) ✅[^api-plugin]; `vite-plugin-inspect` 11.3.3 for the Verify step ✅[^inspect].
- First check that no plugin already does the job: Vite's Plugins page lists the official plugins (`@vitejs/plugin-vue`, `@vitejs/plugin-vue-jsx`, `@vitejs/plugin-react`, `@vitejs/plugin-react-swc`, `@vitejs/plugin-rsc`, `@vitejs/plugin-legacy`) and points to the Vite Plugin Registry for community plugins ✅[^plugins-page].
- **Naming, if you publish it.** A Vite-only plugin uses the `vite-plugin-` prefix and keyword and says in its docs why it is Vite-only; a plugin for one framework puts the framework in the prefix (`vite-plugin-vue-`, `vite-plugin-react-`, `vite-plugin-svelte-`) ✅[^api-plugin]. A plugin with no Vite specific hooks follows Rolldown's conventions instead (`vite/plugins/rollup-plugin-compatibility.md`).

## Steps
The code below is assembled from the documented APIs cited in each step. Put together as one file (steps 1 to 6), it ran once in the lab with vite 8.4.4; the Verify table gives what it printed ✅[^lab].

1. **Create the factory.** A plugin is an object whose `name` is required, and the common convention is a factory function that takes options and returns it ✅[^api-plugin]. Create `vite-plugin-app-info.js`:
   ```js
   import { exactRegex } from '@rolldown/pluginutils'

   export default function appInfo(options = {}) {
     const version = options.version ?? '0.0.0'
     const publicId = 'virtual:app-info'
     const resolvedId = '\0' + publicId
     const main = { name: 'vite-plugin-app-info' }
     // steps 2–3 add hooks to `main`, step 4 adds `dev`
     return main
   }
   ```
2. **Serve the virtual module.** Add `resolveId` and `load` as object hooks with an `exactRegex` filter, and return the `\0`-prefixed id from `resolveId` ✅[^api-plugin]:
   ```js
   main.resolveId = { filter: { id: exactRegex(publicId) }, handler: () => resolvedId }
   main.load = {
     filter: { id: exactRegex(resolvedId) },
     handler: () => `export const version = ${JSON.stringify(version)}`,
   }
   ```
3. **Add a filtered `transform`.** The filter lets Rolldown skip the call into JavaScript for modules it does not match ✅[^rd-hook-filters]; repeat the check inside the handler to stay backward compatible with older versions ✅[^api-plugin] (which versions support filters → `vite/plugins/virtual-modules-and-hook-filters.md`, Edge cases):
   ```js
   main.transform = {
     filter: {
       id: { include: /\.[jt]sx?$/, exclude: /\/node_modules\// },
       code: { include: '__APP_VERSION__' },
     },
     handler(code) {
       if (!code.includes('__APP_VERSION__')) return
       return { code: code.replaceAll('__APP_VERSION__', JSON.stringify(version)) }
     },
   }
   ```
4. **Add a dev-only plugin with middleware.** `apply` is `'serve'`, `'build'` or a function, and by default a plugin runs in both serve and build ✅[^plugin-ts]; `'serve'` limits this one to the dev server. Middleware added in `configureServer` runs before Vite's internal middlewares; to run after them, return a function from the hook ✅[^api-plugin]. Add before `return main`:
   ```js
   const dev = {
     name: 'vite-plugin-app-info:dev',
     apply: 'serve',
     configureServer(server) {
       server.middlewares.use((req, res, next) => {
         if (req.url !== '/__app-info') return next()
         res.setHeader('Content-Type', 'application/json')
         res.end(JSON.stringify({ version }))
       })
     },
   }
   ```
5. **Greet the browser.** Inside `configureServer`, broadcast with `server.ws.send(event, data)`; the client listens with `import.meta.hot.on(event, cb)`, and the reverse direction uses `import.meta.hot.send` and `server.ws.on(event, (data, client) => …)` ✅[^api-plugin]. Prefix the event name to avoid collisions with other plugins ✅[^api-plugin]:
   ```js
   server.ws.on('connection', () => server.ws.send('app-info:hello', { version }))
   ```
   In app code: `if (import.meta.hot) import.meta.hot.on('app-info:hello', (d) => console.log('app-info', d.version))`. To type the payload, augment `CustomEventMap` in `'vite/types/customEvent.d.ts'`, keeping the `.d.ts` extension in the module name ✅[^api-plugin]. For an environment other than the client, `environment.hot` gives the same messaging, for environments that support HMR ✅[^env-plugins].
6. **Return both plugins.** Replace `return main` with `return [main, dev]`: the `plugins` option accepts several plugins as one element and flattens them ✅[^api-plugin].
7. **Register it** in `vite.config.js`: `plugins: [appInfo({ version: '1.2.0' })]`. Falsy entries are ignored, so `cond && appInfo()` switches the plugin on or off ✅[^api-plugin].
8. **Use it** in app code: `import { version } from 'virtual:app-info'` and `console.log(version, __APP_VERSION__)`.
9. **If the plugin keeps state**, key it by `this.environment`, for example in a `Map<Environment, State>`, because one plugin instance serves several environments ✅[^env-plugins]; set `perEnvironmentStartEndDuringDev: true` if that state is created in `buildStart` ✅[^env-plugins].
10. **If the plugin compares paths with resolved ids**, run them through `normalizePath` from `vite` first: Vite resolves ids with POSIX (Portable Operating System Interface) `/` separators ✅[^api-plugin].

## Verify
| Check | Command or action | Expected |
|---|---|---|
| Virtual module served in dev | `npx vite`, open the app with the browser's network panel | A request for `/@id/__x00__virtual:app-info`: the dev server's encoding of a `\0` id ✅[^api-plugin] |
| Plugin output | the browser console | `1.2.0 1.2.0` and `app-info 1.2.0`, from steps 2, 3 and 5. The lab checked the pieces without a browser: `/src/main.js` was served as `import { version } from "/@id/__x00__virtual:app-info"` followed by `console.log(version, "1.2.0")`, the virtual module as `export const version = "1.2.0"`, and a WebSocket client with protocol `vite-hmr` received `{"type":"custom","event":"app-info:hello","data":{"version":"1.2.0"}}`; `vite build` emitted ``console.log(`1.2.0`,`1.2.0`)`` ✅[^lab] |
| Middleware | `curl http://localhost:5173/__app-info` | `{"version":"1.2.0"}`, as in the lab run ✅[^lab] |
| Each plugin's effect on each module | add `Inspect()` from `vite-plugin-inspect` to `plugins`, run the dev server, open `localhost:5173/__inspect/` | The inspector lists the modules ✅[^inspect] |
| The build | `Inspect({ build: true, outputDir: '.vite-inspect' })`, `vite build`, then `npx serve .vite-inspect` | The inspector client for the build ✅[^inspect] |
| Transform time | `vite --debug plugin-transform` | How long each file takes to transform; treat the numbers as rough estimates, since async operations give inaccurate timings ✅[^perf]. `-f, --filter <filter>` filters debug logs ✅[^cli] |
| CPU (central processing unit) profile | `vite --profile`, visit the site, press `p` + `enter` | A `.cpuprofile` to open in a tool such as speedscope ✅[^perf] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| The site takes long to open after `vite` starts | The dev server awaits `buildStart`, `config` and `configResolved` at startup ✅[^perf] | Keep them short; import large dependencies used only in some cases dynamically ✅[^perf] |
| Some files load slower than others | Work in `resolveId`, `load` or `transform` ✅[^perf]; the longer a file takes to transform, the bigger the request waterfall when the browser loads the site ✅[^perf] | Check for a keyword in the code or the id's extension before the full transformation; call `this.resolve` only when needed ✅[^perf]; add a hook `filter` |
| A hook runs for every module | No `filter`: the filter is what lets Rolldown call the handler only when it matches, saving the Rust–JavaScript communication overhead ✅[^api-plugin][^rd-hook-filters] | Add a filter; wrap a third-party plugin that ships none with `withFilter` ✅[^voidzero] |
| The filter has no effect, or `and`, `or` or `not` filter expressions fail | A version or expression limit of hook filters → `vite/plugins/virtual-modules-and-hook-filters.md` (Edge cases) | Keep the same check in the handler ✅[^api-plugin]; use `include` and `exclude` |
| Other plugins try to resolve the virtual id | The resolved id lacks `\0` ✅[^rd-plugin-api] | Return `'\0' + id` from `resolveId` |
| Sourcemaps break for a module derived from a real file | `\0` used on it ✅[^rd-plugin-api] | Drop the prefix there; the convention is for virtual modules only ✅[^rd-plugin-api] |
| `moduleParsed` never runs in dev | Vite avoids full AST (abstract syntax tree) parses in dev ✅[^api-plugin] | Do the work in `transform` |
| State created in `buildStart` exists only for the client | `buildStart` and `buildEnd` run in dev for the client environment only ✅[^env-plugins] | Set `perEnvironmentStartEndDuringDev: true` ✅[^env-plugins] |
| A plugin added from the `config` hook does nothing | User plugins are resolved before `config` runs ✅[^api-plugin] | Return it from the factory (step 6) |
| A plugin changes the config in `configResolved` | `configResolved` is for reading and storing the final config; `config` is where it changes, by returning a partial config that is deeply merged ✅[^api-plugin] | Move the change to `config`; mutate there directly only when merging does not work ✅[^api-plugin] |
| A `enforce: 'pre'` plugin's `transform` gets `export default "<html ..>"` for a `?raw` import | `enforce` sets the plugin's tier; each hook still follows its own `order` ✅[^api-plugin] | The reported case and a maintainer's answer → `vite/plugins/plugin-hooks-and-order.md` (Lookup notes, "`enforce` is not hook order") |
| A stored dev server is `undefined` in other hooks | `configureServer` is not called in the production build ✅[^api-plugin] | Guard against its absence, or `apply: 'serve'` (step 4) |
| A loader's output is not treated as JavaScript | Rolldown sets the module type from the resolved id's extension ✅[^migration] | Return `moduleType: 'js'` with the code from `load` or `transform` ✅[^migration] |
| Path comparisons with resolved ids fail on Windows | Vite resolves ids with POSIX `/` separators ✅[^api-plugin] | `normalizePath` (step 10) |
| A `hotUpdate` hook runs several times per change | It is called once per environment, in series ✅[^env-plugins] | Return early when `this.environment.name !== 'client'`, as the docs' examples do ✅[^env-plugins] |
| `transformIndexHtml` is not called | A framework handles entry files itself, for example SvelteKit ✅[^api-plugin] | Hook into that framework instead |

## Takeaways
- Return plugins from a factory; put dev-only behaviour in a separate plugin with `apply: 'serve'`.
- Filter every per-module hook and keep `buildStart`, `config` and `configResolved` short. [rule-candidate]
- Prefix custom event names with the plugin's name. [rule-candidate]

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Plugin API](https://vite.dev/guide/api-plugin) — Vite team, 2026. Rank 1. Backs: Summary, Goal & prerequisites, Steps, Verify, Troubleshooting. [^api-plugin]
- [Environment API for Plugins](https://vite.dev/guide/api-environment-plugins) — Vite team, 2026. Rank 1. Backs: Steps 9, Troubleshooting (`buildStart`, `hotUpdate`). [^env-plugins]
- [Plugins](https://vite.dev/plugins/) — Vite team, 2026. Rank 1. Backs: Goal & prerequisites (official plugins). [^plugins-page]
- [Migration from v7](https://vite.dev/guide/migration) — Vite team, 2026. Rank 1. Backs: Troubleshooting (`moduleType`). [^migration]
- [Performance](https://vite.dev/guide/performance) — Vite team, 2026. Rank 1. Backs: Verify (timing, profile), Troubleshooting (slow hooks). [^perf]
- [Command Line Interface](https://vite.dev/guide/cli) — Vite team, 2026. Rank 1. Backs: Verify (`--filter`). [^cli]
- [packages/vite/src/node/plugin.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/plugin.ts) — Vite team, 2026. Rank 1. Backs: Summary, Steps 4 (`apply`). [^plugin-ts]
- [Plugin API](https://rolldown.rs/apis/plugin-api) — Rolldown team, 2026. Rank 1. Backs: Troubleshooting (`\0`). [^rd-plugin-api]
- [Plugin Hook Filters](https://rolldown.rs/apis/plugin-api/hook-filters) — Rolldown team, 2026. Rank 1. Backs: Steps 3, Troubleshooting (filters skip the call). [^rd-hook-filters]
- [vite-plugin-inspect 11.3.3 README](https://unpkg.com/vite-plugin-inspect@11.3.3/README.md) — vite-plugin-inspect maintainers, 2026. Rank 1. Backs: Summary, Goal & prerequisites, Verify. [^inspect]
- [Announcing Rolldown 1.0](https://voidzero.dev/posts/announcing-rolldown-1-0) — VoidZero, 2026. Rank 4. Backs: Troubleshooting (`withFilter`). [^voidzero]
- `vite/plugins/plugin-api-deep-dive.md` — the judged deep dive this doc was synthesized from.

- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/plugins/plugin-hooks-and-order.md` — every hook's timing, kind and return value.
- `vite/plugins/virtual-modules-and-hook-filters.md` — the mechanism behind steps 2 and 3.
- `vite/plugins/rollup-plugin-compatibility.md` — when an existing Rollup plugin does the job.
- `vite/performance-and-troubleshooting/index.md` — performance beyond plugins.
