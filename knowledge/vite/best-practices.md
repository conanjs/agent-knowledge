---
schema: knowledge-doc/v1
type: reference
topic: vite
status: verified
applies-to: ["Vite 8 (vite.dev read 2026-12-16, pages labelled v8.4.2; source at tag v8.4.4)", "Rolldown ~1.5.0 (the range vite 8.4.4 declares)", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)", "Vitest 5.1.2 (vitest.dev read 2026-12-16)", "vitest 5.1.2 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vitest, best-practices, catalog, dev-server, build, configuration, plugins, ssr, migration]
ranked-sources: true
---

# Vite best practices

## Summary
**TL;DR:** Thirty-eight practices for projects built with Vite 8 and tested with Vitest 5, each with the situation it applies to, what to do, when it matters, and the evidence: an official page or the v8.4.4 source, often with a lab run of this knowledge base, through the doc that explains it ✅[^lab]. Most come down to four rules: keep the dev server private and its caches intact, treat everything that reaches the browser bundle as public, let Vite's defaults (chunking, minifiers, security lists) stand until a measurement or a named need says otherwise, and upgrade one supported major at a time with a build and a smoke test.
**Use this when:** you set up, review or upgrade a Vite project, or need one line to justify a review comment.
**Not this doc:** the explanation behind each practice → the doc in its Evidence column; where each topic sits in the official docs → `vite/learning-path.md`; general JavaScript practices → `javascript/best-practices/`.

## Scope
Practices `VB-1` to `VB-38`, grouped by area. **Applies:** `always` (no reason to do otherwise), `exposed` (the dev server is reachable from other machines), `deploy` (the build is served to users), `library` (the project publishes a package), `plugin` (you write or add a plugin), `SSR` (server-side rendering or a backend renders the HTML), `upgrade` (moving between majors), `tests` (the project runs Vitest). Every practice is backed by a doc under `knowledge/vite/`; paths below are relative to that folder.

## Catalog
### Dev server

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-1 | Opening the dev server to a phone, a VM or a container | Keep `server.host`, `server.allowedHosts` and `server.cors` at their defaults until a named need; then list exact hosts and origins, never `true`; never expose the dev server to the public internet | exposed | `allowedHosts: true` lets any website send requests through DNS rebinding and download the source code; the docs recommend an explicit list ✅[^server-opts]; a request with `Host: evil.example` got `403 Blocked request` while `localhost` got 200 ✅[^lab]; `dev-server/server-and-optimize-deps-options.md` |
| VB-2 | Adding a path to `server.fs.deny` | Copy the default list into your value | always | Setting it replaces the default list (which holds `.env`, `.env.*`, certificate and key files, `.npmrc` and `.git`, among others) entirely ✅[^server-opts]; with the defaults, `/.env` and `/@fs/<root>/.env` answered `403 Restricted` ✅[^lab]; `dev-server/server-and-optimize-deps-options.md` |
| VB-3 | Writing import paths | Write the extension and the exact letter case; import from the defining file, not a barrel file | always | An extensionless import costs file system checks per guessed extension, and importing one API through a barrel fetches and transforms every file it re-exports ✅[^perf]; wrong letter case can fail the build on a case-sensitive file system with `ENOENT` or `Module not found` ✅[^trouble]; `performance-and-troubleshooting/dev-and-build-performance.md`, `performance-and-troubleshooting/troubleshooting.md`, `js-runtime/barrel-files.md` |
| VB-4 | Using browser DevTools with the dev server | Leave "Disable Cache" off | always | It can have a big impact on startup and full-reload times ✅[^perf]; pre-bundled dependencies were served with `Cache-Control: max-age=31536000,immutable` and source modules with `no-cache` ✅[^lab]; `dev-server/how-the-dev-server-serves-modules.md` |
| VB-5 | The dev server feels slow | Measure first (`vite --debug plugin-transform`, `vite --profile`); warm up only the few slow, frequently used files that `vite --debug transform` names | always | The performance guide's own sequence: log transform times, then list those files under `server.warmup.clientFiles`, adding only frequently used files so startup is not overloaded ✅[^perf][^server-opts]; `performance-and-troubleshooting/dev-and-build-performance.md` |

### Dependency pre-bundling and HMR

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-6 | A dependency is reached only through a plugin transform or a dynamic import | Add it to `optimizeDeps.include` when it is large or CommonJS; never `exclude` a CommonJS dependency | always | The docs' rule for imports the initial scan cannot discover ✅[^depopt]; in the lab, a late CommonJS dependency logged `dependency optimized: picomatch` ✅[^lab]; `dev-server/dependency-pre-bundling.md` |
| VB-7 | After `npm link`, unlink, or editing an installed package | Start once with `vite --force` | always | `--force` regenerates the dependency cache, and a linked package must be ESM or listed in `include` ✅[^shared][^prebundle]; `dev-server/dependency-pre-bundling.md` |
| VB-8 | Using `import.meta.hot` in your own code | Guard every use with `if (import.meta.hot)`; pass `accept()` dependency paths as string literals | always | `accept()` arguments are read by a lexer, and a non-literal throws `import.meta.hot.accept() can only accept string literals or an Array of string literals.` ✅[^hmr-ts]; the guard is the API's documented form ✅[^hmr-api]; `dev-server/import-meta-hot-api.md` |
| VB-9 | An edit reloads the whole page | Add an `accept` at the nearest sensible module, or let the framework plugin do it; break circular imports, found with `vite --debug hmr` | always | The update walk reaches a module that accepts nothing and has no importers, so the page reloads ✅[^hmr-ts]; inside a circular dependency a full reload also happens ✅[^trouble]; a non-accepting module produced `full-reload` while a self-accepting one produced `js-update` ✅[^lab]; `dev-server/hot-module-replacement.md` |

### Configuration and environment variables

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-10 | Choosing what goes into a `VITE_` variable | Treat every `VITE_` value as public; keep secrets unprefixed, and expose one unprefixed value with `define`, never with `envPrefix: ''` | always | `VITE_` variables end up in the client bundle ✅[^env]; an unprefixed `DB_PASSWORD` was `undefined` and its value appeared 0 times in the bundle, and `envPrefix: ''` was refused ✅[^lab]; `configuration/env-variables-and-modes.md` |
| VB-11 | Setting up a repository | Add `*.local` to `.gitignore`; restart the dev server after editing a `.env` file | always | `.env.*.local` files can hold secrets, and the files are loaded at startup ✅[^env]; `configuration/env-variables-and-modes.md` |
| VB-12 | Reading `.env` values inside `vite.config.*` | Use the function form and `loadEnv(mode, …)`, not `process.env` | always | The config is resolved before the `.env` files are loaded, so `process.env` lacks them ✅[^cfg]; `configuration/config-loading-and-modes.md` |
| VB-13 | A staging or test build | Pick env files with `--mode`; pick development or production behaviour with `NODE_ENV` (only `NODE_ENV=development` is accepted from a `.env` file) | always | The mode and `NODE_ENV` are separate ✅[^env]; v8.4.4 applies only `development` from a file ✅[^configts]; `--mode staging` still built with `PROD=true` ✅[^lab]; `configuration/config-loading-and-modes.md` |
| VB-14 | Setting `root` or aliases | Give `root` and alias replacements absolute paths | always | A relative `root` resolved against the folder `vite` started in, and `vite build --config sub/vite.config.js` from the parent failed with `[UNRESOLVED_ENTRY]` ✅[^lab]; `resolve.alias` values are used as-is, so aliases to file system paths must be absolute ✅[^shared]; `configuration/shared-and-resolve-options.md` |
| VB-15 | A TypeScript project | Set `isolatedModules` and use `import type`; run `tsc --noEmit` (or `vue-tsc -b`) in the build script | always | Vite only transpiles `.ts` and does not type-check; the guide asks for `isolatedModules` and suggests `tsc --noEmit` beside the build ✅[^feat]; `configuration/shared-and-resolve-options.md` |

### Production build and deploy

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-16 | Deploying a new build over an old one | Serve `index.html` with `Cache-Control: no-cache`; handle `vite:preloadError` (for example, reload the page) | deploy | Otherwise old assets stay referenced, and a user on the old code can hit an import error for a deleted chunk, which `vite:preloadError` reports ✅[^vite-build]; `build/build-options.md`, `build/production-build-pipeline.md` |
| VB-17 | Hosting the built site | Deploy `dist/` to a static host or your server; never serve production from `vite preview` | deploy | The CLI page says it is not designed as a production server ✅[^vite-cli]; `build/build-options.md` |
| VB-18 | Supporting older browsers | Treat `build.target` as syntax lowering only; add polyfills yourself or through `@vitejs/plugin-legacy` | deploy | By default Vite handles syntax transforms only and does not cover polyfills ✅[^vite-build]; `build/production-build-pipeline.md` |
| VB-19 | Building a runtime URL under a non-root `base` | Concatenate from `import.meta.env.BASE_URL`, written exactly in that form | deploy | It is replaced statically and must appear as-is ✅[^vite-build]; vite 8.4.4 also replaced the bracket form by inlining the whole env object, which the docs do not promise ✅[^lab]; `build/production-build-pipeline.md` |
| VB-20 | Splitting chunks | Leave chunking to Rolldown's automatic rules; for a manual group, write it under `output.codeSplitting` and check side-effect order or set `output.strictExecutionOrder` | always | Manual splitting can run side effects before their modules are used, and `strictExecutionOrder` keeps source order at a bundle-size cost ✅[^rolldown-codesplitting]; two lazy routes sharing a module got a common `shared-*.js` chunk on their own ✅[^lab]; `build/production-build-pipeline.md` |
| VB-21 | Referencing an image, font or file | Import it from code; keep `public/` for files that must keep their exact name, and reference those as `/name`, never `public/name` | always | Imported assets get hashed names; `public/` files are copied as-is ✅[^vite-assets]; `public/robots.txt` landed unhashed in `dist/` ✅[^lab]; `build/css-and-static-assets.md` |
| VB-22 | Publishing a library | Externalize every runtime dependency your consumers provide (with a UMD global each) and keep `"type": "module"` in `package.json` | library | The guide's library setup ✅[^vite-build]; without `"type": "module"` the files became `my-lib.mjs` and `my-lib.umd.js`, so the `exports` paths must change ✅[^lab]; `build/build-a-library.md` |

### Plugins

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-23 | A hook handles only some modules | Give it a `filter`; repeat the check inside the handler if the plugin supports Vite older than 6.3.0 | plugin | Rolldown evaluates a filter on the Rust side and calls the handler only when it matches ✅[^rd-hook-filters]; a filtered `transform` ran only for `main.js` ✅[^lab]; `plugins/virtual-modules-and-hook-filters.md` |
| VB-24 | Providing a virtual module | Resolve `virtual:x` to `\0virtual:x`; never put `\0` on ids of real files | plugin | The `\0` prefix is the Rollup ecosystem's convention ✅[^rd-plugin-api]; in dev the importing module was served with the import rewritten to `/@id/__x00__virtual:hello`, and that URL returned the module's code ✅[^lab]; `plugins/virtual-modules-and-hook-filters.md` |
| VB-25 | Ordering plugins and limiting them to dev or build | Use `enforce` for the plugin's tier, `order` for one hook, `apply` for serve or build | plugin | The documented resolved order ✅[^api-plugin]; the lab saw pre → normal → post, and an `apply: 'serve'` plugin skipped in build ✅[^lab]; `plugins/plugin-hooks-and-order.md` |
| VB-26 | Adding a Rollup plugin to a Vite 8 config | Check it for `moduleParsed` and bundle–output coupling first; put build-only ones under `build.rolldownOptions.plugins` | plugin | A Rollup plugin should work if it does not use `moduleParsed` and has no strong coupling between bundle-phase and output-phase hooks ✅[^api-plugin]; `build.rollupOptions` is deprecated and renamed `build.rolldownOptions` ✅[^mig8]; `plugins/rollup-plugin-compatibility.md` |

### Server-side rendering and backends

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-27 | Loading the server entry in dev | Use the SSR environment's `runner.import`, not `ssrLoadModule`, and add `import.meta.hot.accept()` to the server entry | SSR | `runner.import` is the modern replacement for `server.ssrLoadModule`, and without the accept a server file change invalidates the whole server module graph ✅[^env-frameworks]; `environments-and-ssr/server-side-rendering.md` |
| VB-28 | A plugin or project with more than one server environment | Tell environments apart with `this.environment`, not the `ssr` flag; set `builder` (or `vite build --app`) so custom environments are built | SSR | The boolean cannot say which server environment a hook runs in ✅[^env-plugins]; `vite build` builds only `client` or `ssr` until `builder` is set ✅[^env-frameworks]; `environments-and-ssr/environments-and-module-runners.md` |
| VB-29 | A backend renders the HTML in production | Generate tags from `.vite/manifest.json`, following `imports` recursively for CSS | SSR | `build.manifest: true` writes the manifest that maps non-hashed asset file names to hashed ones ✅[^vite-build-options] (`build/build-options.md`); the guide's tag list for an entry includes the shared chunk's stylesheet ✅[^backend]; `environments-and-ssr/backend-integration.md` |

### Performance, versions and upgrades

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-30 | Choosing a Vite version | Stay on a line that still gets fixes: on 2026-12-16, `vite@8.4` for regular patches | always | `8.4` gets regular patches, `7.3` and `8.3` important fixes and security, `6.4` and `8.2` security only ✅[^releases]; `versions-and-migration.md` |
| VB-31 | Upgrading across majors | Go one major at a time with that major's migration guide; after 7 → 8, rename `rollupOptions` and `esbuild` keys to their Rolldown and Oxc names | upgrade | Vite 8 still converts the old `esbuild` settings, but they are deprecated ✅[^mig8]; a feature deprecated in a minor is removed in the next major, whose migration guide lists the removal ✅[^releases]; `versions-and-migration.md` |
| VB-32 | After upgrading to Vite 8 | Build and smoke-test the app, not only type-check it | upgrade | The default import from a CommonJS module changed in Vite 8, which may break code that imports CommonJS modules ✅[^mig8]; types stay the same, so (our reading) only running the code shows a break; `performance-and-troubleshooting/troubleshooting.md` |

### Testing with Vitest

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-33 | Adding Vitest to a Vite project | Keep one source of Vite config: a `test` block in `vite.config`, or a `vitest.config` that merges `vite.config` with `mergeConfig` | tests | A `vitest.config` replaces the `vite.config` entirely unless it merges it ✅[^v-config]; a `define` in `vite.config.js` reached the test code ✅[^lab]; `vitest/vitest-config-essentials.md` |
| VB-34 | Mocking a module | Write `vi.mock` at the top level; pass outer values to its factory through `vi.hoisted` | tests | The factory cannot use variables defined outside it, except those of a `vi.hoisted` call declared before the `vi.mock` ✅[^v-vi]; a `vi.mock` written below the import still replaced the module: the mocked `random()` returned exactly `0.99` ✅[^lab]; `vitest/how-vitest-runs-tests.md` |
| VB-35 | Speeding tests up with `isolate: false` | Run `vitest doctor` first; keep isolation for files that mutate module state or rely on their own `vi.mock` | tests | The performance guide offers `isolate: false` only for projects that don't rely on side effects and clean up their state, and `vitest doctor` reports whether the tests pass with it ✅[^v-perf]; the mock-leak case is in `vitest/how-vitest-runs-tests.md` (Edge cases) |
| VB-36 | Choosing a pool | Stay on the default `forks` pool; move to `threads` only for code that needs no process APIs, no `TZ` change and no native library | tests | `forks` runs each file in a child process, `threads` uses `worker_threads` ✅[^v-pool]; under `threads`, a `TZ` set in a test has no effect on `Date` ✅[^v-errors]; inside a test `isMainThread` was `true` and `process.send` a function ✅[^lab]; `vitest/how-vitest-runs-tests.md` |
| VB-37 | Measuring coverage | Set `coverage.include` to your source pattern | tests | Without it only files imported during the run are reported, so untested files do not appear ✅[^v-coverage]; `vitest/vitest-config-essentials.md` |
| VB-38 | Testing browser-only behaviour | Use browser mode with `browser.provider` set explicitly (`playwright` or `webdriverio` in CI), not `jsdom` or `happy-dom` | tests | CI and headless mode need `playwright` or `webdriverio` ✅[^v-browser]; `jsdom` and `happy-dom` emulate a browser by providing browser APIs ✅[^v-env]; `vitest/vitest-config-essentials.md` |

## Lookup notes
- Lab results hold for vite 8.4.4 on Windows 11 x64 with Node.js 24.22.1; after an upgrade, re-run the probe the practice's doc names (`lab-setup.md` lists them).
- Open questions the research left (the default `build.target` Baseline date, the `optimizeDeps.entries` default, per-environment `handleHotUpdate`) are in the subtopic deep dives; none changes a practice here.

## Takeaways
- Review a new Vite project against `VB-1`, `VB-10`, `VB-16` and `VB-30` first, and its tests against `VB-33`: they cover source exposure, leaked secrets, broken tabs after a deploy and an unsupported version.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]
- [Server Options (docs/config/server-options.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/config/server-options.md) — Vite project, 2026. Rank 1. Backs: VB-1, VB-2, VB-5. [^server-opts]
- [Performance](https://vite.dev/guide/performance) — Vite project, living. Rank 1. Backs: VB-3, VB-4, VB-5. [^perf]
- [Troubleshooting](https://vite.dev/guide/troubleshooting) — Vite project, living. Rank 1. Backs: VB-3, VB-9. [^trouble]
- [Dep Optimization Options](https://vite.dev/config/dep-optimization-options) — Vite project, living. Rank 1. Backs: VB-6. [^depopt]
- [Shared Options](https://vite.dev/config/shared-options) — Vite project, living. Rank 1. Backs: VB-7 (`--force` and `cacheDir`), VB-14 (aliases). [^shared]
- [Dependency Pre-Bundling](https://vite.dev/guide/dep-pre-bundling) — Vite project, living. Rank 1. Backs: VB-7 (linked packages). [^prebundle]
- [HMR API](https://vite.dev/guide/api-hmr) — Vite project, living. Rank 1. Backs: VB-8. [^hmr-api]
- [packages/vite/src/node/server/hmr.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/server/hmr.ts) — Vite project, 2026. Rank 1. Backs: VB-8, VB-9. [^hmr-ts]
- [Env Variables and Modes](https://vite.dev/guide/env-and-mode) — Vite project, living. Rank 1. Backs: VB-10, VB-11, VB-13. [^env]
- [Configuring Vite](https://vite.dev/config/) — Vite project, living. Rank 1. Backs: VB-12. [^cfg]
- [packages/vite/src/node/config.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/config.ts) — Vite project, 2026. Rank 1. Backs: VB-13. [^configts]
- [Features](https://vite.dev/guide/features) — Vite project, living. Rank 1. Backs: VB-15. [^feat]
- [Building for Production](https://vite.dev/guide/build) — Vite project, living. Rank 1. Backs: VB-16, VB-18, VB-19, VB-22. [^vite-build]
- [Command Line Interface](https://vite.dev/guide/cli) — Vite project, living. Rank 1. Backs: VB-17. [^vite-cli]
- [codeSplitting (OutputOptions)](https://rolldown.rs/reference/OutputOptions.codeSplitting) — Rolldown project, living. Rank 1. Backs: VB-20. [^rolldown-codesplitting]
- [Static Asset Handling](https://vite.dev/guide/assets) — Vite project, living. Rank 1. Backs: VB-21. [^vite-assets]
- [Plugin API](https://vite.dev/guide/api-plugin) — Vite project, living. Rank 1. Backs: VB-25, VB-26. [^api-plugin]
- [Plugin API](https://rolldown.rs/apis/plugin-api) — Rolldown project, living. Rank 1. Backs: VB-24. [^rd-plugin-api]
- [Plugin Hook Filters](https://rolldown.rs/apis/plugin-api/hook-filters) — Rolldown project, living. Rank 1. Backs: VB-23. [^rd-hook-filters]
- [Build Options](https://vite.dev/config/build-options) — Vite project, living. Rank 1. Backs: VB-29. [^vite-build-options]
- [Environment API for Frameworks](https://vite.dev/guide/api-environment-frameworks) — Vite project, living. Rank 1. Backs: VB-27, VB-28. [^env-frameworks]
- [Environment API for Plugins](https://vite.dev/guide/api-environment-plugins) — Vite project, living. Rank 1. Backs: VB-28. [^env-plugins]
- [Backend Integration](https://vite.dev/guide/backend-integration) — Vite project, living. Rank 1. Backs: VB-29. [^backend]
- [Releases](https://vite.dev/releases) — Vite project, living. Rank 1. Backs: VB-30, VB-31. [^releases]
- [Migration from v7](https://vite.dev/guide/migration) — Vite project, living. Rank 1. Backs: VB-26, VB-31, VB-32 (the CommonJS default-import change). [^mig8]
- [Configuring Vitest](https://vitest.dev/config/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: VB-33. [^v-config]
- [vi (docs/api/vi.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/api/vi.md) — Vitest project, tag v5.1.2. Rank 1. Backs: VB-34. [^v-vi]
- [Improving Performance](https://vitest.dev/guide/improving-performance) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: VB-35. [^v-perf]
- [pool](https://vitest.dev/config/pool) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: VB-36. [^v-pool]
- [Common Errors](https://vitest.dev/guide/common-errors) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: VB-36 (`TZ` under `threads`). [^v-errors]
- [Coverage](https://vitest.dev/guide/coverage) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: VB-37. [^v-coverage]
- [Browser Mode](https://vitest.dev/guide/browser/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: VB-38. [^v-browser]
- [Test Environment](https://vitest.dev/guide/environment) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: VB-38. [^v-env]

## Related
- `vite/learning-path.md` — where each practice's topic sits in the official docs.
- `vite/versions-and-migration.md` — the upgrade checklist behind VB-30 to VB-32.
- `vite/vitest/` — the Vitest docs behind VB-33 to VB-38.
- `js-runtime/barrel-files.md` — why barrel files cost load time, behind VB-3.
- `nestjs/best-practices.md` — the same catalog shape for NestJS.
