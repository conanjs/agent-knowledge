---
schema: knowledge-doc/v1
type: reference
topic: vite/performance-and-troubleshooting
status: verified
applies-to: ["vite 8.x (checked against 8.4.4)", "vite 7.x and 6.x (migration sections)", "rolldown-vite 7.x (gradual migration)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, performance, dev-server, warmup, barrel-files, resolve-extensions, profiling, plugins, lightningcss, rolldown]
derived-from: [vite/performance-and-troubleshooting/performance-and-troubleshooting-deep-dive.md]
ranked-sources: true
---

# Vite dev-server and build performance advice

## Summary
**TL;DR:** Vite's performance guide targets slow server starts, slow page loads and slow builds ✅[^perf]. Most of its advice comes with a condition or a reason, for example a browser profile without extensions when extensions slow a large app, and warm-up only for frequently used files; some is only hedged, such as explicit import paths ("usually better", since every guessed extension costs a filesystem check) and avoiding barrel files ("if possible", since one import pulls in the whole barrel) ✅[^perf]. Measure first with `vite --debug plugin-transform`, `vite --debug transform` or `vite --profile` ✅[^perf][^trouble].
**Use this when:** a Vite dev server starts or reloads slowly, the first page load fetches many files, a plugin may be slow, or you want numbers before changing a config.
**Not this doc:** how one module request is served and cached → `vite/dev-server/how-the-dev-server-serves-modules.md`; when pre-bundled dependencies are rebuilt → `vite/dev-server/dependency-pre-bundling.md`; error messages and their fixes → `vite/performance-and-troubleshooting/troubleshooting.md`; why barrel files are costly in general → `js-runtime/barrel-files.md`.

## Scope
The advice on Vite's Performance page and the CPU (central processing unit) profiling steps on its Troubleshooting page, read 2026-12-16 (docs navigation v8.4.2, package 8.4.4), plus the build times the Vite 8 announcement reports for Rolldown. This doc is a `reference`, not a `concept`: it is a list of independent pieces of advice, each with the condition or hedge the guide gives it, and the one mechanism behind several of them is short: the dev server only transforms files as the browser requests them, which lets it start quickly ✅[^perf], and it learns what a file imports only after transforming it, so a slow file delays the files it imports ✅[^perf]. That serving mechanism is explained in `vite/dev-server/how-the-dev-server-serves-modules.md`. HMR means hot module replacement; a barrel file is a file that re-exports the APIs (application programming interfaces) of other files in its directory ✅[^perf].

## Catalog
### Measuring before changing anything
| Tool | What it shows | How to run it | Read it with |
|---|---|---|---|
| `vite --debug plugin-transform` or `vite-plugin-inspect` | How long each file takes to transform ✅[^perf] | Start the dev server with the flag, or install the plugin ✅[^perf] | Timings are a rough estimate, because asynchronous operations tend to give inaccurate timings ✅[^perf] |
| `vite --debug transform` | One log line per transformed file, for example `vite:transform 102.54ms /src/utils/big-utils.js` ✅[^perf] | Start the dev server with the flag and load the page ✅[^perf] | Pick the slow, frequently used files as warm-up candidates (row "Warm up" below) ✅[^perf] |
| `vite --profile --open` / `vite build --profile` | A CPU profile of the dev server or the build ✅[^trouble] | Let the app finish loading, press `p` to stop the Node.js inspector, then `q` to stop the server; `vite-profile.cpuprofile` is written in the root folder, or `<name>.cpuprofile` with `--profile <name>` ✅[^trouble] | Upload it to speedscope.app with its BROWSE button ✅[^trouble]; reading flame graphs → `performance/measurement/profiling-and-flame-graphs.md` |

### Advice, with its condition or hedge
| Area | Advice | Applies when | Why |
|---|---|---|---|
| Browser | Use a dev-only browser profile without extensions, or incognito mode ✅[^perf] | In these cases: browser extensions interfere with requests and slow down startup and reload times for a large app, especially with the browser dev tools open ✅[^perf] | The extensions' work slows startup and reloads ✅[^perf] |
| Browser | Keep "Disable Cache" off in the browser dev tools ✅[^perf] | While you work with the Vite dev server ✅[^perf] | The dev server caches pre-bundled dependencies hard and answers source files with fast `304` responses; disabling the cache can have a big impact on startup and full-page reload times ✅[^perf] |
| Plugins | Keep long and extensive operations out of the `buildStart`, `config` and `configResolved` hooks ✅[^perf] | Any plugin you write or install | Dev server startup awaits these hooks, which delays when you can open the site ✅[^perf] |
| Resolve | Write explicit import paths, for example `import './Component.jsx'` ✅[^perf] | It is usually better ✅[^perf] | `import './Component'` for `Component.jsx` takes 6 filesystem checks with the default `resolve.extensions` (`['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json']`); the explicit path needs no guessing ✅[^perf] |
| Resolve | Narrow `resolve.extensions` ✅[^perf] | Only while it still works for files in `node_modules` ✅[^perf] | Fewer filesystem checks in general ✅[^perf]; the option itself → `vite/configuration/shared-and-resolve-options.md` |
| Resolve | Call `this.resolve` only when needed ✅[^perf] | You write a plugin ✅[^perf] | So fewer of the filesystem checks in the row above run |
| Resolve | Enable `"moduleResolution": "bundler"` and `"allowImportingTsExtensions": true` ✅[^perf] | You use TypeScript and want to write `.ts` and `.tsx` extensions directly ✅[^perf] | So explicit import paths can name `.ts` and `.tsx` files too |
| Barrel files | Avoid barrel files and import each API from its own file, for example `import { slash } from './utils/slash.js'` ✅[^perf] | If possible ✅[^perf] | Importing one API from a barrel makes every file in it be fetched and transformed, since any may hold that API or run side effects on initialization, so the initial page load fetches more files than it needs ✅[^perf]; the general cost → `js-runtime/barrel-files.md` |
| Warm-up | List files under `server.warmup.clientFiles` (or `ssrFiles`), as file paths or tinyglobby patterns relative to the root ✅[^server] | Only frequently used files, so the dev server is not overloaded on startup ✅[^perf][^server] | With `main.js -> BigComponent.vue -> big-utils.js -> large-data.json`, `big-utils.js` waits for `BigComponent.vue` to be transformed, an internal waterfall even with pre-transformation; a warmed-up file is ready and cached when requested ✅[^perf] |
| Warm-up | Start with `--open` or set `server.open` ✅[^perf] | You open the app from the dev server | Vite warms up the app's entry point or the URL to open ✅[^perf] |
| Less work | Use CSS (Cascading Style Sheets) instead of Sass, Less or Stylus ✅[^perf] | When possible ✅[^perf] | So each request has less to transform |
| Less work | Import SVGs (Scalable Vector Graphics) as strings or URLs (Uniform Resource Locators) instead of transforming them into UI (user interface) framework components ✅[^perf] | You use React, Vue or a similar framework ✅[^perf] | Same reason as the row above |
| Native tooling | Try the experimental Lightning CSS support ✅[^perf] | Larger applications: the guide says native tooling may be worth its cost there ✅[^perf] | In Vite 8 it already minifies CSS by default; see Lookup notes |

Example of the warm-up config the guide derives from its `vite --debug transform` log (`/@vite/client` 28.72 ms, `/src/components/BigComponent.vue` 62.95 ms, `/src/utils/big-utils.js` 102.54 ms) ✅[^perf]:

```js
// vite.config.js
export default defineConfig({
  server: { warmup: { clientFiles: ['./src/components/BigComponent.vue', './src/utils/big-utils.js'] } },
})
```

### Build times reported for Rolldown
| Who | Result | When |
|---|---|---|
| Linear | Production build from 46 s to 6 s ✅[^ann8] | During the preview and beta phases of `rolldown-vite` ✅[^ann8] |
| Ramp | 57% shorter build ✅[^ann8] | Same ✅[^ann8] |
| Mercedes-Benz.io | Up to 38% shorter ✅[^ann8] | Same ✅[^ann8] |
| Beehiiv | 64% shorter ✅[^ann8] | Same ✅[^ann8] |

## Lookup notes
- **"10-30x faster" is not a promise for your build.** The Vite 8 announcement opens with "up to 10-30x faster builds" and, further down, gives 10-30x as a benchmark of Rolldown against Rollup, while its company reports are the 38-64% and 46 s to 6 s in the table above ✅[^ann8]. A migration of eight SvelteKit sites saw builds drop mostly 10-15%; its author notes that Vite 8's gains are in the bundling phase, that Rolldown's `PLUGIN_TIMINGS` warnings showed one plugin taking 71% of a build, and that when plugins dominate a build the wall-clock gain will be smaller than the headline numbers ✅[^sveltekit] (Rank 6). So when a Vite 8 build does not feel much faster, read the plugin timings first.
- **Tree shaking does not make barrel files free in dev.** A case study outside Vite found that unbundled scenarios, local development included, get no tree shaking, and that removing one library's barrels brought 179 loaded modules down to 45 ✅[^barrelcase] (Rank 6). This agrees with the guide's barrel row above.
- **Lightning CSS: "experimental" in one page, the default in another.** The performance guide still suggests trying "the experimental support for LightningCSS" ✅[^perf], while the 7→8 migration guide makes Lightning CSS the default CSS minifier and warns that CSS bundles might grow slightly ✅[^mig8]. The two speak of different jobs (processing against minifying) and neither says the other is wrong. The `build.cssMinify` option → `vite/build/build-options.md`.

## Takeaways
- Measure with `vite --debug plugin-transform` or `vite --profile` before changing config; treat transform timings as rough. [rule-candidate]
- Write explicit import paths with their extension, and import from the defining file rather than a barrel. [rule-candidate]
- Warm up only the few slow, frequently used files that `vite --debug transform` shows.
- Keep `config`, `configResolved` and `buildStart` hooks short in your own plugins. [rule-candidate]
- Expect a Vite 8 build-time gain in the bundling phase only; slow plugins keep their cost.

## Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Performance | Vite](https://vite.dev/guide/performance) — Vite project, living. Rank 1. Backs: Summary, Scope, measuring, every advice row, warm-up example, Lookup notes (Lightning CSS). [^perf]
- [Troubleshooting | Vite](https://vite.dev/guide/troubleshooting) — Vite project, living. Rank 1. Backs: Summary, CPU profile row. [^trouble]
- [Server Options | Vite](https://vite.dev/config/server-options) — Vite project, living. Rank 1. Backs: warm-up row. [^server]
- [Migration from v7 | Vite](https://vite.dev/guide/migration) — Vite project, living. Rank 1. Backs: Lookup notes (Lightning CSS default). [^mig8]
- [Vite 8.0 is out!](https://vite.dev/blog/announcing-vite8) — Vite team, 2026. Rank 1. Backs: build times, Lookup notes (10-30x). [^ann8]
- [Migrating 8 SvelteKit Sites to Vite 8 in a day: What We Learned](https://dev.to/rickcogley/migrating-8-sveltekit-sites-to-vite-8-in-a-day-what-we-learned-4le8) — Rick Cogley, 2026. Rank 6. Backs: Lookup notes (build gains, plugin timings). [^sveltekit]
- [Barrel files: A case study](https://dev.to/thepassle/barrel-files-a-case-study-o5p) — Pascal Schilp, 2024. Rank 6. Backs: Lookup notes (barrels in dev). [^barrelcase]
- `vite/performance-and-troubleshooting/performance-and-troubleshooting-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/performance-and-troubleshooting/troubleshooting.md` — error messages, their causes and fixes.
- `vite/dev-server/how-the-dev-server-serves-modules.md` — on-demand transforms, `304` responses and the module graph.
- `vite/dev-server/server-and-optimize-deps-options.md` — `server.warmup`, `server.open` and the other `server.*` options.
- `vite/build/build-options.md` — `build.cssMinify` and the minifiers.
- `js-runtime/barrel-files.md` — why barrel files cost tools that load modules one by one.
- `performance/measurement/profiling-and-flame-graphs.md` — reading the `.cpuprofile`.
- `vite/performance-and-troubleshooting/performance-and-troubleshooting-deep-dive.md` — the full narrative.
