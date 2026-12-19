---
schema: deep-dive/v1
topic: vite/performance-and-troubleshooting
status: verified
applies-to: ["vite 8.x (checked against 8.4.4)", "vite 7.x and 6.x (migration sections)", "rolldown-vite 7.x (gradual migration)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vite/performance-and-troubleshooting/dev-and-build-performance.md, on: 2026-12-16 }
  - { path: vite/performance-and-troubleshooting/troubleshooting.md, on: 2026-12-16 }
  - { path: vite/versions-and-migration.md, on: 2026-12-16 }
tags: [vite, rolldown, oxc, lightningcss, performance, troubleshooting, migration, dependency-pre-bundling, hmr, release-policy]
ranked-sources: true
---

# Vite 8 performance, troubleshooting and upgrading from Vite 5, 6 and 7

## Summary

**TL;DR:** Vite 8 uses Rolldown and Oxc based tools instead of esbuild and Rollup, and still accepts the old `esbuild` and `optimizeDeps.esbuildOptions` settings by converting them, but both are deprecated ✅[^mig8]. Vite's performance guide (§5.2) and troubleshooting page (§5.3) give a documented fix for each slow start, slow page load, slow build and common error. On the saved release page, `vite@8.4` gets regular patches, `vite@7.3` and `vite@8.3` important fixes and security patches, and `vite@6.4` and `vite@8.2` security patches only ✅[^releases].

**Use this when:** a Vite 6, 7 or 8 project starts slowly, loads pages slowly, builds slowly or fails with one of the errors in §5.3; when you plan an upgrade 5→6, 6→7 or 7→8; or when you need to know whether a release line still gets patches.

**Depth:** Vite's performance guide rule by rule; every entry of the troubleshooting page with a fix, as symptom, cause and fix; the main breaking changes of the three migration guides (7→8 in detail, 6→7 and 5→6 in summary); the support policy and release dates; measured build-time reports; and the misconceptions that cost time during an upgrade. How the dev server, the build, configuration, plugins and the Environment API work is left to the sibling subtopics (see Related).

## 1. Mental model

**The problem.** Vite's performance guide warns that, while Vite is fast by default, performance issues can creep in as a project's requirements grow, and names slow server starts, slow page loads and slow builds; it also explains that the dev server only transforms files as the browser requests them, which lets it start up quickly ✅[^perf].

**The thesis.** This doc's working model follows from that: a page load in dev costs roughly the number of files the page pulls in times the time each takes to resolve and transform, and most rules in §5.2 cut one of the two. The failures in §5.3 group into operating-system limits (file descriptors, file watchers), the dependency optimizer's cache, module-format and letter-case mismatches, and the browser or network; the upgrade sections (§5.4 to §5.6) add the defaults that each new major changed.

**Analogy.** Think of a kitchen that cooks every dish only when a table orders it. It opens at once, but a table that orders 200 dishes waits for all of them, and a dish that needs another dish first (an import found only after a transform) makes the queue longer. A barrel file is a menu item that brings the whole menu to the table; warm-up is preparing the popular dishes before the doors open.

**Scope.** Vite 8 (8.4.4 on 2026-12-16) and the upgrade path from Vite 5. The core sections state what Vite's own pages say; field reports and community answers are kept in §6.

## 2. Concept architecture

- **Dev server.** It transforms files on request, can pre-transform files it expects the browser to ask for soon, and can warm up chosen files (`server.warmup`) by transforming and caching them in advance ✅[^perf][^server].
- **Dependency optimizer (dependency pre-bundling).** The dev server caches pre-bundled dependencies hard and answers source files with fast 304 responses ✅[^perf]; in Vite 8, Rolldown does the dependency optimization instead of esbuild ✅[^mig8].
- **Hot module replacement (HMR).** An update is either handled by Vite or a plugin, or the page fully reloads ✅[^trouble].
- **Build toolchain.** Vite 8 makes Vite the build tool, Rolldown the bundler and Oxc the compiler of one toolchain ✅[^ann8]. In it, Oxc does the JavaScript transforms, the Oxc Minifier minifies JavaScript and Lightning CSS minifies CSS by default (§5.4).
- **Release lines.** The supported ranges follow a rule: the Current Minor gets regular fixes; the Previous Major (only its latest minor) and the Previous Minor get important fixes and security patches; the Second-to-last Major (only its latest minor) and the Second-to-last Minor get security patches; all versions before these are no longer supported ✅[^releases]. For what major, minor and patch mean, see `versioning/semantic-versioning.md`.

## 3. How it works

### 3.1 The request waterfall and warm-up

Vite learns what a file imports only after transforming it, so with `main.js -> BigComponent.vue -> big-utils.js -> large-data.json`, `big-utils.js` waits for `BigComponent.vue` and so on down the chain, an internal waterfall even with pre-transformation built in; listing `big-utils.js` in `server.warmup` has it ready and cached when requested, and `--open` or `server.open` warms up the app's entry point or the URL to open ✅[^perf].

### 3.2 Resolving implicit import paths and barrel files

Vite "guesses" a missing extension from `resolve.extensions` (default `['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json']`) with one filesystem check per guess (§4.1). A barrel file re-exports the APIs of other files in its directory, and importing one API from it makes every file in the barrel be fetched and transformed, since any may hold that API or run side effects on initialization, so the initial page load fetches more files than it needs ✅[^perf]. Why barrels cost this much in general is in `js-runtime/barrel-files.md`.

### 3.3 When the optimizer cache is invalidated

The hash that invalidates optimized dependencies is built from the package lock contents, the patches applied to dependencies and the Vite config options that affect bundling of node modules, so Vite re-bundles on the next server start after an npm override but does not invalidate when you use `npm link` ✅[^trouble].

### 3.4 Why HMR falls back to a full reload

If HMR is not handled by Vite or a plugin, a full reload is the only way to refresh the state, and if it is handled but within a circular dependency, Vite also reloads fully to recover the execution order ✅[^trouble].

### 3.5 The Vite 8 compatibility layer

Vite 8 converts `optimizeDeps.esbuildOptions` to `optimizeDeps.rolldownOptions` and the `esbuild` option to `oxc` automatically, and the converted options can be read in a plugin's `configResolved` hook as `config.optimizeDeps.rolldownOptions` and `config.oxc` ✅[^mig8].

### 3.6 CommonJS default imports in Vite 8

The default import from a CommonJS (CJS) module is now handled in a consistent way: it is the importee's `module.exports` when the importer is `.mjs` or `.mts`, when the importer's closest `package.json` has `"type": "module"`, or when the importee's `module.exports.__esModule` is not `true`, and otherwise it is `module.exports.default` ✅[^mig8]. For CJS and ES module (ESM) interop in Node.js itself, see `js-runtime/require-esm-and-cjs-interop.md`.

## 4. Worked examples

### 4.1 Six filesystem checks for one import

`import './Component'` for a file named `Component.jsx` makes Vite check `./Component`, then the `.mjs`, `.js`, `.mts` and `.ts` extensions, and find `./Component.jsx` on the 6th check, while `import './Component.jsx'` needs no guessing ✅[^perf].

### 4.2 Choosing files to warm up

In the guide's `vite --debug transform` log, `/@vite/client` takes 28.72ms, `/src/components/BigComponent.vue` 62.95ms and `/src/utils/big-utils.js` 102.54ms, and the config then lists those two source files under `server.warmup.clientFiles` ✅[^perf]:

```js
// vite.config.js
export default defineConfig({
  server: {
    warmup: {
      clientFiles: ['./src/components/BigComponent.vue', './src/utils/big-utils.js'],
    },
  },
})
```

### 4.3 Recording a CPU profile

Start `vite --profile --open` (or `vite build --profile`), let the app finish loading, press `p` in the terminal to stop the Node.js inspector and `q` to stop the server, then upload the `vite-profile.cpuprofile` written in the root folder (or `<name>.cpuprofile` with `--profile <name>`) to speedscope.app with its BROWSE button ✅[^trouble]. General profiling method is in `performance/measurement/profiling-and-flame-graphs.md`.

### 4.4 From rolldown-vite to Vite 8

A project on the `rolldown-vite` technical preview reads only the migration-guide sections marked NRV and moves by replacing `"vite": "npm:rolldown-vite@7.2.2"` with `"vite": "^8.0.0"` in `devDependencies` ✅[^mig8].

### 4.5 Build times reported for Rolldown

During the preview and beta phases of rolldown-vite, the Vite 8 announcement reports Linear's production build dropping from 46s to 6s, a 57% build-time reduction at Ramp, up to 38% at Mercedes-Benz.io and 64% at Beehiiv ✅[^ann8]. §6.5 explains why your own gain may be smaller.

## 5. Reference & invariants

### 5.1 Versions and support (as saved on 2026-12-16)

| Release line | What it gets |
|---|---|
| `vite@8.4` | regular patches |
| `vite@7.3`, `vite@8.3` | important fixes and security patches |
| `vite@6.4`, `vite@8.2` | security patches |
| anything older | no longer supported; users should upgrade ✅[^releases] |

- **Release dates:** 8.4.4 on 2026-12-15, 8.0.0 on 2026-03-12, 7.0.0 on 2025-06-24 and 6.0.0 on 2024-11-26 ✅[^changelog].
- **Node.js:** the 8.4.4 package declares `"engines": { "node": "^20.19.0 || >=22.12.0" }`, the same floor of 20.19+ / 22.12+ that Vite 7 set when it dropped Node.js 18 ✅[^pkg][^mig7].
- **Deprecations and types:** a feature deprecated in a minor keeps working with a type or logged warning and is removed in the next major, whose Migration Guide lists the removal; TypeScript definitions may change incompatibly between minors, and you can use a semver range that locks the current minor ✅[^releases].
- **Experimental features and pre-releases:** experimental features may change between minors, so users must pin their Vite version when they rely on them, and for pre-releases the page says "Do not use pre-releases in production" and "Always pin to exact versions" ✅[^releases].

### 5.2 Performance rules

- **Browser:** the guide recommends a dev-only browser profile without extensions, or incognito mode, and asks you to check that "Disable Cache" is not enabled in the browser's dev tools while you work with the dev server ✅[^perf].
- **Plugins:** the `buildStart`, `config` and `configResolved` hooks should not run long and extensive operations, because dev server startup awaits them, and `vite --debug plugin-transform` or `vite-plugin-inspect` show each file's transform time, as a rough estimate ✅[^perf].
- **Imports and barrel files:** explicit import paths (`import './Component.jsx'`) are usually better; if you narrow `resolve.extensions` you have to make sure it still works for files in `node_modules`; plugin authors should call `this.resolve` only when needed; and TypeScript users enable `"moduleResolution": "bundler"` and `"allowImportingTsExtensions": true` to use `.ts` and `.tsx` extensions directly; and if possible you should avoid barrel files and import each API directly, e.g. `import { slash } from './utils/slash.js'` ✅[^perf].
- **Warm-up:** add only frequently used files, so the dev server is not overloaded on startup; `clientFiles` and `ssrFiles` accept file paths or tinyglobby patterns relative to the root ✅[^server].
- **Less work:** use CSS instead of Sass, Less or Stylus when possible, and import SVGs as strings or URLs instead of transforming them into UI framework components ✅[^perf].

### 5.3 Troubleshooting: symptom, cause, fix

Rows come from Vite's troubleshooting page; the WSL2 row adds the server-options page.

| Symptom | Cause | Fix |
|---|---|---|
| `Error: Cannot find module 'C:\foo\bar&baz\vite\bin\vite.js'` | the project path contains `&`, which does not work with npm on Windows | switch to another package manager (pnpm, yarn) or remove `&` from the path ✅[^trouble] |
| `Error [ERR_REQUIRE_ESM]` or "This package is ESM only but it was tried to load by require" for the config | an ESM-only package is imported by `require` | the page recommends converting the config to ESM: add `"type": "module"` to the nearest `package.json`, or rename it to `vite.config.mjs` / `vite.config.mts` ✅[^trouble] |
| Requests stall forever (Linux) | file descriptor and inotify limits, because Vite does not bundle most files and the browser requests many | raise them, e.g. `ulimit -Sn 10000`, `sysctl fs.inotify.max_queued_events=16384`, `fs.inotify.max_user_instances=8192`, `fs.inotify.max_user_watches=524288`, then restart the browser ✅[^trouble] |
| `Error: ENOSPC: System limit for number of file watchers reached` (Linux) | too many files for the file watcher limit, around 8,192-10,000 by default | raise `fs.inotify.max_user_watches` (e.g. 524288), exclude folders with `server.watch.ignored`, or use `server.watch.usePolling`, which uses more CPU ✅[^trouble] |
| Network requests stop loading | with a self-signed SSL certificate, Chrome ignores the caching directives Vite relies on | use a trusted certificate ✅[^trouble] |
| `Server responded with status code 431` | Node.js limits request header size to mitigate CVE-2018-12121 | reduce the header size (e.g. delete a long cookie) or use `--max-http-header-size` ✅[^trouble] |
| Requests stall in a Dev Container or with VS Code port forwarding | VS Code port forwarding does not support IPv6 | set `server.host` to `127.0.0.1` ✅[^trouble] |
| `Error: EISDIR: illegal operation on a directory, watch ...` | the file system does not support file system events (e.g. a VirtualBox shared folder) | enable `server.watch.usePolling`, which leads to high CPU use ✅[^trouble] |
| A change is detected but HMR does not work | the file is imported with a different letter case (`'./Foo.js'` for `src/foo.js`) | fix the import's case ✅[^trouble] |
| No change is detected on WSL2 (Windows Subsystem for Linux 2) | WSL2 does not report edits made by Windows applications | edit with WSL2 applications and move the project off the Windows filesystem (recommended), or set `usePolling: true`, at high CPU use ✅[^trouble][^server] |
| A full reload happens instead of HMR | the update is not handled, or is handled inside a circular dependency (§3.4) | break the loop; `vite --debug hmr` logs the circular dependency path ✅[^trouble] |
| CORS (cross-origin resource sharing) error when opening the built HTML | it was opened with the `file://` protocol | access it over http, most easily with `npx vite preview` ✅[^trouble] |
| `ENOENT: no such file or directory` or `Module not found` in a build | developed on a case-insensitive file system (Windows, macOS), built on a case-sensitive one (Linux) | make the imports' letter case correct ✅[^trouble] |
| `TypeError: Failed to fetch dynamically imported module` | version skew after a deploy, poor network, or browser extensions blocking requests | keep the previous deployment's chunks for a while, use a service worker, prefetch dynamic chunks, or reload on a failed dynamic import; against extensions, rename chunks with `build.rolldownOptions.output.chunkFileNames` ✅[^trouble] |
| Outdated pre-bundled dependencies after linking a local package | `npm link` does not change the optimizer hash (§3.3) | force re-optimization with `vite --force` on the next start; the page recommends overrides instead ✅[^trouble] |
| `Module "fs" has been externalized for browser compatibility` | Vite does not polyfill Node.js modules | avoid Node.js modules in browser code (or add polyfills by hand), and report it when a browser library imports one ✅[^trouble] |
| `With statements cannot be used with the "esm" output format due to strict mode` or `Cannot create property 'foo' on boolean 'false'` | code that only runs in sloppy mode, while ESM is always strict | inside dependencies, patch them with `patch-package`, `yarn patch` or `pnpm patch` ✅[^trouble] |
| `Element type is invalid ... but got: object` or `foo is not a function` | the default import returns `module.exports` for a CJS module where `module.exports.default` was expected | see §3.6 for when this happens in Vite 8 ✅[^trouble] |

### 5.4 Upgrading 7→8

- **Order and target:** a project on Vite 6 applies the 6→7 guide first; the default `build.target` (`'baseline-widely-available'`) moves Chrome 107 → 111, Edge 107 → 111, Firefox 104 → 114 and Safari 16.0 → 16.4 ✅[^mig8].
- **Optimizer and transforms:** `optimizeDeps.esbuildOptions` and `esbuild` are deprecated and the guide encourages moving to `optimizeDeps.rolldownOptions` and `oxc`; esbuild plugins convert with partial support only, `esbuild.supported` is not supported by Oxc, `esbuild.banner` and `esbuild.footer` become a custom plugin using the `transform` hook, and Oxc does not lower native decorators yet, with Babel or SWC as the workaround ✅[^mig8].
- **esbuild and minifiers:** esbuild is an optional dependency, so a plugin calling the deprecated `transformWithEsbuild` needs esbuild installed as a devDependency (`transformWithOxc` is recommended); the Oxc Minifier minifies JavaScript, with `esbuild.drop` moving to `build.rolldownOptions.output.minify.compress.drop*`; and Lightning CSS minifies CSS by default, `build.cssMinify: 'esbuild'` switches back, and CSS bundles might grow slightly ✅[^mig8].
- **CJS and output:** the change in §3.6 may break code that imports CJS modules, and the deprecated `legacy.inconsistentCjsInterop: true` restores the old behaviour temporarily; format sniffing between the `browser` and `module` fields is gone, `require` calls to externalized modules stay `require` (`esmExternalRequirePlugin` converts them), and `import.meta.url` becomes `undefined` in UMD and IIFE output ✅[^mig8].
- **Renamed and removed options:** `build.rollupOptions` → `build.rolldownOptions` and `worker.rollupOptions` → `worker.rolldownOptions` (deprecated names), `build.commonjsOptions` is a no-op, `build.rollupOptions.watch.chokidar` is replaced by `build.rolldownOptions.watch.watcher`, and the object form of `output.manualChunks` is removed while its function form is deprecated in favour of Rolldown's `codeSplitting` ✅[^mig8].
- **API, plugins and dropped features:** `build()` throws a `BundleError` whose `.errors` holds the individual errors; a plugin turning other content into JavaScript may need to return `moduleType: 'js'`; a URL passed to `import.meta.hot.accept` is no longer supported; `output.format` `'system'` and `'amd'` and ES5 output through plugin-legacy are not supported; and passing several versions of one browser to `build.target` now errors ✅[^mig8].
- **Install size and React plugin:** Vite 8 is about 15 MB larger than Vite 7 (about 10 MB from `lightningcss`, now a normal dependency, and about 5 MB from the Rolldown binary), and `@vitejs/plugin-react` v5 still works with Vite 8, so the plugin can be upgraded afterwards ✅[^ann8].

### 5.5 Upgrading 6→7

- **Node.js and target:** Node.js 18 is no longer supported and 20.19+ / 22.12+ is required; the default `build.target` moves Chrome 87 → 107, Edge 88 → 107, Firefox 78 → 104 and Safari 14.0 → 16.0, and `'modules'`, the default's name in Vite 5, is no longer available, replaced by `'baseline-widely-available'` ✅[^mig7].
- **Removals and behaviour:** Sass legacy API support, `splitVendorChunkPlugin` (use `build.rollupOptions.output.manualChunks`), hook-level `enforce` / `transform` on `transformIndexHtml` (use `order` / `handler`) and `legacy.proxySsrExternalModules` are removed; `optimizeDeps.entries` values are always treated as globs; and some middlewares now run before `configureServer` / `configurePreviewServer`, so a route that must not get `server.cors` / `preview.cors` headers needs them removed ✅[^mig7].
- **Vitest:** Vite 7.0 is supported from Vitest 3.2 ✅[^ann7].

### 5.6 Upgrading 5→6

- **`resolve.conditions`:** only users who set `resolve.conditions`, `ssr.resolve.conditions` or `ssr.resolve.externalConditions` are affected, and a custom value must now include the conditions no longer added internally, e.g. `['custom', ...defaultClientConditions]` ✅[^mig6].
- **JSON, Sass, library CSS, PostCSS:** `json.stringify: true` no longer disables `json.namedExports` and the new default `'auto'` stringifies only large JSON files; Sass uses the modern API by default; the library-mode CSS file is named after `"name"` in `package.json` (`build.lib.cssFileName: 'style'` keeps `style.css`); and TypeScript PostCSS configs need `tsx` or `jiti`, YAML ones `yaml` ✅[^mig6].
- **Smaller changes:** `build.cssMinify` is on for SSR (server-side rendering) builds too, the minimum terser is 5.16.0, `commonjsOptions.strictRequires` defaults to `true`, range and incremental braces in globs are gone, `fs.cachedChecks` is removed, and an update to an SSR-only module no longer triggers a full page reload in the client ✅[^mig6].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "Vite 8 can still build with Rollup"

The belief is false: Vite 8 uses Rolldown and Oxc based tools instead of esbuild and Rollup, and `build.rollupOptions` is only a deprecated name for `build.rolldownOptions` ✅[^mig8]. In discussion #22820, a user on Vite 8.1.0 whose Qwik build broke asked for a Rollup switch; one reply claims a `builder: 'rollup'` option (Rank 6, wrong per the Rank 1 guide above), while other replies state that no config flag, environment variable or `rollupOptions` setting brings Rollup back and that the realistic options are keeping that build on Vite 7 or fixing the break ✅[^disc22820]. What to do instead: for larger or more complex projects the Vite team recommends first switching to `rolldown-vite` on Vite 7, so Rolldown problems show up apart from the other Vite 8 changes, then upgrading ✅[^ann8].

### 6.2 Running Vite 8 for dev and Vite 7 for the build

⚖️ open conflict. One reply in discussion #22820 proposes installing Vite 7 under an npm alias (`"vite7": "npm:vite@^7.1.0"`) and running `vite7 build` while dev stays on Vite 8 ✅[^disc22820] (Rank 6). A later reply says this is technically possible only if the two are isolated, e.g. in separate workspace packages, and that the two configurations should not be treated as interchangeable ✅[^disc22820] (Rank 6). No Rank 1 page addresses the setup.

### 6.3 Misconception: "the compatibility layer makes old options behave exactly as before"

The belief is false in two documented cases: `esbuild.supported` is not supported by Oxc (§5.4), and a migration of eight SvelteKit sites found that the layer handles an empty `drop` array differently from Vite 7's esbuild, so the author passes `undefined` instead of `[]` outside production ✅[^sveltekit] (Rank 6). The author names no failure beyond the different handling. What to do instead: move to the native keys listed in §5.4, as the guide encourages.

### 6.4 Misconception: "type checking catches the CommonJS interop change"

The belief is false: in the eight-site migration, the Vite 8 default-import change broke two projects at runtime with `Cannot read properties of undefined` on older packages with ambiguous CJS exports, only a full build-and-smoke-test cycle found it because the types stay correct, and the author warns not to ship `legacy.inconsistentCjsInterop: true` ✅[^sveltekit] (Rank 6). What to do instead: build and smoke-test after the upgrade, then fix each affected import (the author used an explicit `resolve.alias` to one package's ESM build and replaced the other package).

### 6.5 Misconception: "Rolldown makes my build 10-30x faster"

The belief mixes two numbers: the announcement's "10-30x" is a benchmark of Rolldown against Rollup, while its company reports are 38-64% shorter builds, or 46s to 6s for Linear ✅[^ann8]. The eight-site migration saw builds drop mostly 10-15%, and its author notes that Vite 8's gains are in the bundling phase and that Rolldown's `PLUGIN_TIMINGS` warnings showed one plugin taking 71% of a build, so if plugins dominate a build the wall-clock improvement will be smaller than the headline numbers suggest ✅[^sveltekit] (Rank 6). What to do instead: when a Vite 8 build does not feel much faster, read the plugin timings, as the author advises.

### 6.6 Misconception: "tree shaking makes barrel files free in dev"

The belief is false for the dev server: as §3.2 states from Vite's guide, importing one API from a barrel makes every file in it be fetched and transformed, so the initial page load is slower. A case study outside Vite found that unbundled scenarios, local development included, get no tree shaking, and that removing one library's barrels brought 179 loaded modules down to 45 ✅[^barrelcase] (Rank 6). What to do instead: import from the file that defines the API (§5.2).

### 6.7 Misconception: "`vite --force` or a cache wipe fixes `504 Outdated Optimize Dep` for good"

The belief is false for at least one open case: issue #22303 (Vite 8.0.9) reports that a lazily imported module reaching a dependency subpath the optimizer had not seen re-runs the optimizer mid-navigation, so the browser gets `504 Outdated Optimize Dep` and the dynamic import fails; the workaround of listing every subpath in `optimizeDeps.include` is error-prone, and a race after `vite --force` (#14284) is listed as another 504 trigger ✅[^issue22303] (Rank 6). The harm: a rarely visited lazy route fails to load in dev. What to do instead: add the missed subpaths to `optimizeDeps.include`, and keep `vite --force` for the documented `npm link` case (§5.3).

### 6.8 Misconception: "the default `build.target` still covers the same browsers"

The belief is false after each recent major: Vite 7 replaced `'modules'` with `'baseline-widely-available'`, and Vite 8 raised it again to browsers that, in the guide's words, were all released about two and a half years ago ✅[^mig7][^mig8]. The saved pages do not say what breaks for users of older browsers; a reply in discussion #22820 advises checking browser targets explicitly ✅[^disc22820] (Rank 6). What to do instead: set `build.target` yourself when you must support browsers older than the default.

### 6.9 What replaces `manualChunks`

Vite 8's guide names Rolldown's `codeSplitting` option, and it governs for Vite 8; the Vite 7 Rolldown integration guide names `advancedChunks` (Rank 1, but for `rolldown-vite` on Vite 7), and a reply in discussion #22820 repeats `advancedChunks` for Vite 8 (Rank 6, superseded by the Vite 8 guide) ✅[^mig8][^rolldown7][^disc22820].

### 6.10 Can Node.js `require` ESM in Vite 8's supported versions?

⚖️ open conflict. The troubleshooting page says that in Node.js <=22 ESM files cannot be loaded by `require` by default ✅[^trouble] (Rank 1). The Vite 8 announcement says the required ranges, 20.19+ and 22.12+, ensure Node.js supports `require(esm)` without a flag ✅[^ann8] (Rank 1). No saved Node.js page settles it. Either way, converting the config to ESM (§5.3) avoids the error.

### 6.11 Lightning CSS: default minifier, "experimental" in the performance guide

The performance guide still suggests trying "the experimental support for LightningCSS", while the 7→8 guide makes Lightning CSS the default CSS minifier and warns that CSS bundles might grow slightly; the two speak of different jobs and neither says the other is wrong ✅[^perf][^mig8].

### 6.12 The CJS default-import entry states no conditions

The troubleshooting page says the default import returns the `module.exports` object for CJS modules, while the 7→8 guide, also Rank 1, gives the conditions under which that holds (§3.6) ✅[^trouble][^mig8]. Read the troubleshooting entry as the symptom and the guide as the rule.

### 6.13 Vitest 3 and Vite 8

Vitest 3.x does not support Vite 8's Rolldown bundler, and the eight-site author recommends upgrading Vitest to 4.x on Vite 7 first, as a separate step ✅[^sveltekit] (Rank 6).

## References

- [Performance | Vite](https://vite.dev/guide/performance) — Vite project, living. Rank 1. Backs: §1, §2, §3.1-3.2, §4.1-4.2, §5.2, §6.11. [^perf]
- [Troubleshooting | Vite](https://vite.dev/guide/troubleshooting) — Vite project, living. Rank 1. Backs: §2, §3.3-3.4, §4.3, §5.3, §6.10, §6.12. [^trouble]
- [Migration from v7 | Vite](https://vite.dev/guide/migration) — Vite project, living. Rank 1. Backs: Summary, §2, §3.5-3.6, §4.4, §5.4, §6.1, §6.8, §6.9, §6.11, §6.12. [^mig8]
- [Migration from v6 | Vite 7 docs](https://v7.vite.dev/guide/migration) — Vite project, 2025. Rank 1. Backs: §5.1, §5.5, §6.8. [^mig7]
- [Migration from v5 | Vite 6 docs](https://v6.vite.dev/guide/migration) — Vite project, 2024. Rank 1. Backs: §5.6. [^mig6]
- [Releases | Vite](https://vite.dev/releases) — Vite project, living. Rank 1. Backs: Summary, §2, §5.1. [^releases]
- [Server Options | Vite](https://vite.dev/config/server-options) — Vite project, living. Rank 1. Backs: §2, §5.2, §5.3 (WSL2 row). [^server]
- [vite package.json at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/package.json) — Vite project, 2026. Rank 1. Backs: §5.1 (Node.js engines). [^pkg]
- [vite CHANGELOG.md at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/CHANGELOG.md) — Vite project, 2026. Rank 1. Backs: §5.1 (release dates). [^changelog]
- [Vite 8.0 is out!](https://vite.dev/blog/announcing-vite8) — Vite team, 2026. Rank 1. Backs: §2, §4.5, §5.4, §6.1, §6.5, §6.10. [^ann8]
- [Vite 7.0 is out!](https://vite.dev/blog/announcing-vite7) — Vite team, 2025. Rank 1. Backs: §5.5 (Vitest). [^ann7]
- [Rolldown Integration | Vite 7 docs](https://v7.vite.dev/guide/rolldown) — Vite project, 2025. Rank 1. Backs: §6.9. [^rolldown7]
- [504 Outdated Optimize Dep on lazy-route navigation (vitejs/vite issue #22303)](https://github.com/vitejs/vite/issues/22303) — issue reporter, 2026. Rank 6. Backs: §6.7. [^issue22303]
- [I there a way in Vite 8.1.0 to use Rollup temporarily? (vitejs/vite discussion #22820)](https://github.com/vitejs/vite/discussions/22820) — discussion participants, 2026. Rank 6. Backs: §6.1, §6.2, §6.8, §6.9. [^disc22820]
- [Migrating 8 SvelteKit Sites to Vite 8 in a day: What We Learned](https://dev.to/rickcogley/migrating-8-sveltekit-sites-to-vite-8-in-a-day-what-we-learned-4le8) — Rick Cogley, 2026. Rank 6. Backs: §6.3-6.5, §6.13. [^sveltekit]
- [Barrel files: A case study](https://dev.to/thepassle/barrel-files-a-case-study-o5p) — Pascal Schilp, 2024. Rank 6. Backs: §6.6. [^barrelcase]

## Related

- `vite/performance-and-troubleshooting/dev-and-build-performance.md` — the performance advice and measuring tools as lookup tables.
- `vite/performance-and-troubleshooting/troubleshooting.md` — symptom, cause and fix for each failure.
- `vite/versions-and-migration.md` — release lines and the 5→6, 6→7 and 7→8 upgrades.
- `vite/performance-and-troubleshooting/index.md`: this subtopic.
- `vite/index.md` — the Vite topic, and the sibling subtopics `vite/dev-server/`, `vite/build/`, `vite/configuration/`, `vite/plugins/` and `vite/environments-and-ssr/`, which explain the mechanisms this doc only troubleshoots.
- `js-runtime/barrel-files.md` — why barrel files are costly in general.
- `js-runtime/require-esm-and-cjs-interop.md` — CommonJS and ES module interop in Node.js, including `require(esm)`.
- `javascript/best-practices/browser-loading-and-delivery.md` — browser loading practices that already cite Vite's guide on barrels.
- `javascript/modules/es-modules.md` — the ES modules the dev server serves.
- `performance/measurement/profiling-and-flame-graphs.md` — reading the CPU profiles from §4.3.
- `versioning/semantic-versioning.md` — what a major, minor and patch line mean for §5.1.
