---
schema: knowledge-doc/v1
type: concept
topic: vite/plugins
status: verified
applies-to: ["vite 8.x (vite.dev pages shown as v8.4.2; source read at tag v8.4.4)", "rolldown 1.x", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, plugins, rolldown, virtual-modules, hook-filters, performance]
derived-from: [vite/plugins/plugin-api-deep-dive.md]
ranked-sources: true
---

# Virtual modules and hook filters in Vite 8 plugins

## Summary
**TL;DR:** A virtual module is code a plugin makes up for an import that has no file: its user-facing id starts with `virtual:` and the plugin resolves it to the same id prefixed with `\0`, so other plugins leave it alone ✅[^rd-plugin-api]. A hook filter declares, next to the hook, which modules the hook is for; in a build, Rolldown checks it on the Rust side and calls the JavaScript handler only when it matches, which cuts the cost of crossing between the two runtimes ✅[^api-plugin][^rd-hook-filters].
**Use this when:** a plugin must provide generated code, you see `/@id/__x00__…` in the browser's network panel, or a plugin's `resolveId`, `load` or `transform` runs for far more modules than it handles.
**Not this doc:** where these hooks sit in the plugin lifecycle → `vite/plugins/plugin-hooks-and-order.md`; the filter properties each hook accepts → the same doc's Catalog; a full plugin built step by step → `vite/plugins/write-a-vite-plugin.md`.

## Problem
Two separate costs show up as soon as a plugin does more than one thing.

1. **Code with no file.** A plugin may want app code to `import` something it generates, such as a runtime helper. A virtual module does not exist on the file system; a plugin resolves and provides it ✅[^rd-plugin-api]. Without a marker on its id, other plugins treat it like a path: they may try to process it (node resolution, for example), and sourcemaps cannot tell it from a regular file ✅[^rd-plugin-api].
2. **Hooks called for every module.** Vite 8 runs on Rolldown ✅[^migration], and Rolldown introduced hook filters to reduce the communication overhead between the Rust and JavaScript runtimes ✅[^api-plugin]. Vite's own plugins use regular expressions in dev and a full parse only in build, while community plugins' performance is out of Vite's control and can hurt the developer experience ✅[^perf].

## Mental model
**Analogy:** a parcel sorting line. Each plugin is a station that only handles some parcels. A station puts a sign at its door saying which parcels it takes (the hook filter), so the conveyor (Rolldown) does not stop at the station for any other parcel. A parcel that has no street address at all gets a red "no address" stamp (`\0`), so the address-lookup station and the label printer (node resolution, sourcemaps) do not try to handle it.

**Artifact:** a `transform` hook in object form; the `filter` is data the caller reads before deciding to call `handler` ✅[^rd-plugin-api][^rd-hook-filters].
```js
transform: {
  filter: { id: /\.md$/ },            // checked before any JavaScript runs
  handler(code, id) { /* only ids ending in .md get here */ },
}
```

## How it works
**5 actors:**
- **App code** — its job: ask for a module, via an `import` statement.
- **Browser and Vite dev server** — their job: fetch and serve modules in dev, via HTTP requests for module URLs.
- **Hook caller** — its job: decide which plugin hooks to call, via each object hook's `filter` (Rolldown in a build; Vite's plugin container in dev).
- **The plugin** — its job: resolve and provide the virtual module, via its `resolveId` and `load` handlers.
- **Other plugins and core features** — their job: resolve real paths and build sourcemaps, via their own hooks.

The dev server, where the import travels as a URL:
```
[Browser]                     [Dev server = hook caller in dev]          [Plugin (JS)]
GET /src/main.js ───────────▶ transform main.js, meets import 'virtual:x'
                              resolveId filter exactRegex('virtual:x')?
                                match ─────────────────────────────────▶ handler → '\0virtual:x'
                              rewrite the import → /@id/__x00__virtual:x
◀──────────────────────────── main.js with the rewritten import
GET /@id/__x00__virtual:x ──▶ decode → \0virtual:x
                              load filter exactRegex('\0virtual:x')?
                                match ─────────────────────────────────▶ handler → module code
                              transform filters of other plugins:
                              no match → their handlers are not called
◀──────────────────────────── module code
```
In a build there is no URL step: the `/@id/__x00__` encoding exists only during dev, in the browser ✅[^api-plugin], and Rolldown calls `resolveId`, `load` and `transform` itself.

1. **App code.** `main.js` imports the user-facing id, which starts with `virtual:` by convention ✅[^rd-plugin-api].
2. **Dev server, serving the importer: `resolveId` filter.**
   - In dev, Vite's dev server creates a plugin container that invokes the Rolldown build hooks the same way Rolldown does, and calls `resolveId`, `load` and `transform` on each incoming module request ✅[^api-plugin].
   - In `resolveId` the `id` filter must be a RegExp, because the id there is the raw import text, not an absolute path ✅[^rd-hook-filters]; so `exactRegex('virtual:x')` is tested against `virtual:x`, before any `\0` or URL encoding exists.
3. **Plugin: `resolveId` handler.** It returns the id with a `\0` prefix, a convention from the Rollup ecosystem ✅[^rd-plugin-api]. From here on, the prefix keeps other plugins from processing the id and lets core features such as sourcemaps tell it from a regular file ✅[^rd-plugin-api].
4. **Dev server → browser: the rewritten import.** `\0` is not allowed in import URLs, so in the browser a `\0{id}` virtual id is encoded as `/@id/__x00__{id}` ✅[^api-plugin]. In the lab (vite 8.4.4), `/src/main.js` was served with its import of `virtual:hello` already rewritten to `/@id/__x00__virtual:hello` ✅[^lab]: the browser learns the encoded URL from the served importer, so it can request it only after `resolveId` has returned the `\0` id.
5. **Browser → dev server: `load`.** The server decodes the requested URL before it enters the plugins pipeline, so plugin hooks never see the encoded form ✅[^api-plugin]. The `load` filter matches the `\0` id and the handler returns the module's code ✅[^api-plugin].
6. **`transform` filters of every plugin.** Several values in `include` match if any matches; `exclude` wins over `include`; several properties (say `id` and `code`) must all match ✅[^rd-hook-filters]. Where the filter is checked differs between build and dev:
   - **Build (Rolldown).** Rolldown evaluates the filter on the Rust side and calls the handler only when it matches ✅[^rd-hook-filters]. Hook filters keep JavaScript plugins out of the hot path, so adding plugins does not slow the build linearly ✅[^voidzero].
   - **Dev (Vite's plugin container).** The saved Vite and Rolldown pages do not say where the dev server's plugin container evaluates a filter. In the lab, a `transform` with `filter: { id: /main\.js$/ }` ran once per plugin in dev, while the dev server served both `/src/main.js` and the virtual module, and once per plugin, for `main.js` only, in `vite build` ✅[^lab]; so the filter was honoured in dev as well, whatever side evaluates it.

The same rules on Rolldown's own example: a filter of `id: { include: /\.js$/, exclude: /\.ts$/ }` and `code: { include: 'foo', exclude: 'bar' }` calls the handler for `src/a.js` containing `foo()`, and not for `src/b.js` containing `foo(); bar()`, because `exclude` wins ✅[^rd-hook-filters].

## Worked example
Vite's Plugin API guide gives this plugin, here condensed ✅[^api-plugin]:
```js
import { exactRegex } from '@rolldown/pluginutils'
const id = 'virtual:my-module'
export default () => ({
  name: 'my-plugin',
  resolveId: { filter: { id: exactRegex(id) }, handler: () => '\0' + id },
  load: { filter: { id: exactRegex('\0' + id) }, handler: () => 'export const msg = "from virtual module"' },
})
```
App code: `import { msg } from 'virtual:my-module'; console.log(msg)`.

| Step | Actor | Value |
|---|---|---|
| 1 | App code | imports `virtual:my-module` |
| 2 | `resolveId` filter (dev: while the server transforms the importing module) | `exactRegex('virtual:my-module')` matches the raw import text; the handler is called ✅[^rd-hook-filters] |
| 3 | `resolveId` handler | returns `\0virtual:my-module` ✅[^api-plugin] |
| 4 | Dev server | serves the importer with the import rewritten to `/@id/__x00__virtual:my-module`, the browser form of a `\0` id ✅[^api-plugin] |
| 5 | Browser (dev) | requests `/@id/__x00__virtual:my-module`; the server decodes it to `\0virtual:my-module` before the plugins run ✅[^api-plugin] |
| 6 | `load` filter, then handler | matches `\0virtual:my-module`; returns `export const msg = "from virtual module"` ✅[^api-plugin] |
| 7 | Browser console | `from virtual module` ✅[^api-plugin] |

For any other import in the same app, say `import { createApp } from 'vue'`, the `resolveId` filter does not match, so this plugin's JavaScript handler is not called for it ✅[^rd-hook-filters].

A virtual module of the same kind (`virtual:hello`, resolved to `\0virtual:hello` by hooks without filters) ran in the lab with vite 8.4.4: in dev, the rewritten URL `/@id/__x00__virtual:hello` returned the `load` handler's code, and in `vite build` the module was bundled ✅[^lab]. The same run's import rewrite and filtered `transform` are in How it works, steps 4 and 6.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The resolved id has no `\0` | Other plugins may try to process it (node resolution, for example); sourcemaps cannot tell it from a regular file ✅[^rd-plugin-api] | The prefix is the signal both look for ✅[^rd-plugin-api] |
| `\0` on a module derived from a real file, such as the script of a `.vue` or `.svelte` SFC (Single File Component) | Sourcemaps stop working correctly ✅[^rd-plugin-api] | Such modules do not need the convention ✅[^rd-plugin-api] |
| A string as the `id` filter of `resolveId` | Not allowed: it must be a RegExp ✅[^rd-hook-filters] | The id there is the raw import text; in other hooks a string is a glob ✅[^rd-hook-filters] |
| The plugin runs on Vite older than 6.3.0 or Rollup older than 4.38.0 | The filter is not supported there; every Rolldown version supports it ✅[^rd-hook-filters] | Also run the filter's check inside the handler to stay backward compatible ✅[^api-plugin] |
| `and`, `or`, `not` from `@rolldown/pluginutils` | Not yet supported in Vite or unplugin, only in Rolldown plugins ✅[^rd-hook-filters] | — |
| A `moduleType` filter | Ignored by Rollup and by Vite 7 and below ✅[^rd-hook-filters] | They have no module type concept ✅[^rd-hook-filters] |
| A filter built from user options | `@vitejs/plugin-vue` 6.1.1 sets its `transform` filter inside the `options` hook from the current `include` (plus a `/[?&]vue\b/` query regex) and `exclude`; setting them on its API object after that hook throws ✅[^plugin-vue]. `@vitejs/plugin-react` 6.3.0 adds a React Compiler plugin only when `opts.compiler` is set; that plugin's `transform` filters on `id` with `include` and `exclude` built by `makeIdFiltersToMatchWithQuery` ✅[^plugin-react] | A filter is data read before the call, so it has to be complete before the first module is transformed: this is a reading of the plugin-vue code, not a stated rule |
| A third-party plugin ships no filters | `withFilter` wraps it on the consumer side ✅[^voidzero] | — |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Hook `filter` | Rolldown skips the call into JavaScript when the filter does not match ✅[^rd-hook-filters] | The version floor and the missing `and`, `or`, `not` in Vite, listed under Edge cases |
| Check inside the handler (a keyword in the code, an extension on the id) | The Performance page suggests it before the full transformation ✅[^perf]; works on any version | The handler is still called for every module, so the runtime crossing still happens |
| Both | Backward compatible, as the Plugin API page advises ✅[^api-plugin] | The condition is written twice |

## Takeaways
- Give every hook that handles only some modules a `filter`, and repeat the check inside the handler if the plugin supports Vite older than 6.3.0. [rule-candidate]
- Resolve virtual ids to `\0` + the `virtual:` id; never put `\0` on ids derived from a real file. [rule-candidate]
- Use a RegExp, such as `exactRegex(id)`, for `resolveId` id filters.

## Verification status
- Verified: 49 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Plugin API](https://vite.dev/guide/api-plugin) — Vite team, 2026. Rank 1. Backs: Summary, Problem, How it works (`/@id/__x00__`), Worked example, Edge cases, Trade-offs. [^api-plugin]
- [Migration from v7](https://vite.dev/guide/migration) — Vite team, 2026. Rank 1. Backs: Problem (Rolldown in Vite 8). [^migration]
- [Performance](https://vite.dev/guide/performance) — Vite team, 2026. Rank 1. Backs: Problem, Trade-offs. [^perf]
- [Plugin API](https://rolldown.rs/apis/plugin-api) — Rolldown team, 2026. Rank 1. Backs: Summary, Problem, Mental model, How it works (the `\0` convention), Edge cases. [^rd-plugin-api]
- [Plugin Hook Filters](https://rolldown.rs/apis/plugin-api/hook-filters) — Rolldown team, 2026. Rank 1. Backs: Summary, How it works (evaluation and matching), Worked example, Edge cases, Trade-offs. [^rd-hook-filters]
- [plugin-react src/index.ts at plugin-react@6.3.0](https://github.com/vitejs/vite-plugin-react/blob/plugin-react@6.3.0/packages/plugin-react/src/index.ts) — Vite team, 2026. Rank 1. Backs: Edge cases (the React Compiler plugin's filter). [^plugin-react]
- [plugin-vue src/index.ts at plugin-vue@6.1.1](https://github.com/vitejs/vite-plugin-vue/blob/plugin-vue@6.1.1/packages/plugin-vue/src/index.ts) — Vite team, 2026. Rank 1. Backs: Edge cases (a run-time filter). [^plugin-vue]
- [Announcing Rolldown 1.0](https://voidzero.dev/posts/announcing-rolldown-1-0) — VoidZero, 2026. Rank 4. Backs: How it works, Edge cases (`withFilter`). [^voidzero]
- `vite/plugins/plugin-api-deep-dive.md` — the judged deep dive this doc was synthesized from.

- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/plugins/plugin-hooks-and-order.md` — the hooks, their order and the filter fields.
- `vite/plugins/write-a-vite-plugin.md` — a plugin with a virtual module and a filtered `transform`, step by step.
- `vite/performance-and-troubleshooting/index.md` — performance beyond plugins.
- `bun/bundler/plugins-and-macros.md` — Bun's `onResolve`/`onLoad` plugins and virtual modules, for comparison.
- `deno/advanced/loader-hooks.md` — Deno and Node loader hooks and virtual modules, for comparison.
