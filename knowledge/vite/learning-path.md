---
schema: knowledge-doc/v1
type: reference
topic: vite
status: verified
applies-to: ["Vite 8 (vite.dev read 2026-12-16, pages labelled v8.4.2; source at tag v8.4.4)", "vite.dev sitemap read 2026-12-16 (58 English pages)", "Vitest 5.1.2"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, learning-path, map, documentation, coverage]
ranked-sources: true
---

# Vite learning path and map of the official documentation

## Summary
**TL;DR:** A reading order for Vite 8 in seven stages, and a map of the vite.dev Guide (24 pages), Config (8 pages), Breaking Changes (6 pages), Plugins and Releases pages to the docs in this knowledge base that explain or test the same ground ✅[^sitemap]. Where no doc exists here yet, the map says so; read the official page.
**Use this when:** you start learning Vite, look for the doc that covers a vite.dev page, or check what this topic has not covered yet.
**Not this doc:** the numbered practices → `vite/best-practices.md`; release lines and upgrades → `vite/versions-and-migration.md`; running the lab probes → `vite/lab-setup.md`.

## Scope
The English pages listed in the vite.dev sitemap on 2026-12-16: 24 under `/guide/`, 8 under `/config/`, 6 under `/changes/`, plus `/plugins/`, `/releases` and the blog ✅[^sitemap]. Paths in the tables are relative to `knowledge/vite/`. "Covered" means a doc here explains the topic from the official pages and source, often with a lab run; it does not replace the official page's full API details.

## Catalog
### Reading order

| Stage | Goal | Read here | Then the official pages | Self-check |
|---|---|---|---|---|
| 1. The dev server | How a page loads unbundled modules, why dependencies are pre-bundled, how an edit reaches the page | `dev-server/how-the-dev-server-serves-modules.md`, `dev-server/dependency-pre-bundling.md`, `dev-server/hot-module-replacement.md` | Why Vite, Features, Dependency Pre-Bundling, HMR API | Explain why editing a module with no `accept` up to the entry reloads the page |
| 2. Configuration | Config file loading, modes and `NODE_ENV`, `.env` files, resolve options | `configuration/config-loading-and-modes.md`, `configuration/env-variables-and-modes.md`, `configuration/shared-and-resolve-options.md` | Configuring Vite, Shared Options, Env Variables and Modes | Say what `vite build --mode staging` sets `import.meta.env.PROD` to, and why |
| 3. The production build | Rolldown and Oxc, chunks, preload, CSS and assets, options, library mode | `build/production-build-pipeline.md`, `build/css-and-static-assets.md`, `build/build-options.md`, `build/build-a-library.md` | Building for Production, Static Asset Handling, Build Options, Deploying a Static Site | Predict which files `dist/` holds for an app with two lazy routes sharing a module |
| 4. Plugins | Hooks, order, filters, virtual modules, Rollup plugin compatibility | `plugins/plugin-hooks-and-order.md`, `plugins/virtual-modules-and-hook-filters.md`, `plugins/write-a-vite-plugin.md`, `plugins/rollup-plugin-compatibility.md` | Using Plugins, Plugin API, Plugins | Explain why a virtual module id starts with `\0` and what URL the browser requests for it |
| 5. Beyond the browser | Environments and module runners, SSR, backend integration, the JavaScript API | `environments-and-ssr/environments-and-module-runners.md`, `environments-and-ssr/server-side-rendering.md`, `environments-and-ssr/backend-integration.md`, `environments-and-ssr/javascript-api.md` | Environment API (5 pages), Server-Side Rendering, Backend Integration, JavaScript API, SSR Options | Say which tags a backend prints in dev and which it reads from the manifest in production |
| 6. Operating it | Performance, failures, upgrades, practices | `performance-and-troubleshooting/dev-and-build-performance.md`, `performance-and-troubleshooting/troubleshooting.md`, `versions-and-migration.md`, `best-practices.md` | Performance, Troubleshooting, Migration from v7, Releases | Name the Vite lines that still get fixes on 2026-12-16 |
| 7. Testing | Vitest on top of Vite | `vitest/how-vitest-runs-tests.md`, `vitest/vitest-config-essentials.md` | vitest.dev Guide | Say what a `define` in `vite.config.js` does inside a Vitest test |

### Map of the official documentation

| vite.dev page | Covered here by |
|---|---|
| Guide → Getting Started (`/guide/`) | Not covered (scaffolding a project); the lab's setup is in `lab-setup.md` |
| Guide → Philosophy | Not covered |
| Guide → Why Vite | `dev-server/how-the-dev-server-serves-modules.md` |
| Guide → Features | Bare imports and HMR: `dev-server/`; TypeScript handling: `configuration/shared-and-resolve-options.md`; CSS, assets, `?inline`, glob and dynamic import rules: `build/css-and-static-assets.md`, `build/build-options.md` |
| Guide → CLI | `--mode` and `--configLoader`: `configuration/config-loading-and-modes.md`; `vite preview`: `build/build-options.md`; `--debug`, `--profile`: `performance-and-troubleshooting/dev-and-build-performance.md` |
| Guide → Using Plugins | `plugins/plugin-hooks-and-order.md` (`enforce`, `apply`), `plugins/write-a-vite-plugin.md` |
| Guide → Dependency Pre-Bundling | `dev-server/dependency-pre-bundling.md` |
| Guide → Static Asset Handling | `build/css-and-static-assets.md` |
| Guide → Building for Production | `build/production-build-pipeline.md`, `build/build-options.md`, `build/build-a-library.md` |
| Guide → Deploying a Static Site | `build/build-options.md` (`vite preview`, `base`); the GitHub Pages example is in `build/build-deep-dive.md` |
| Guide → Env Variables and Modes | `configuration/env-variables-and-modes.md`, `configuration/config-loading-and-modes.md` |
| Guide → Server-Side Rendering | `environments-and-ssr/server-side-rendering.md` |
| Guide → Backend Integration | `environments-and-ssr/backend-integration.md` |
| Guide → Troubleshooting | `performance-and-troubleshooting/troubleshooting.md` |
| Guide → Performance | `performance-and-troubleshooting/dev-and-build-performance.md` |
| Guide → Migration from v7 | `versions-and-migration.md` |
| Guide → Plugin API | `plugins/` (all four docs) |
| Guide → HMR API | `dev-server/import-meta-hot-api.md`, `dev-server/hot-module-replacement.md` |
| Guide → JavaScript API | `environments-and-ssr/javascript-api.md` |
| Guide → Environment API (overview, Plugins, Frameworks, Runtimes) | `environments-and-ssr/environments-and-module-runners.md`; the plugin side (`this.environment`, `applyToEnvironment`): `plugins/plugin-hooks-and-order.md`, `plugins/write-a-vite-plugin.md` |
| Guide → Environment API → Using Environment Instances | `dev-server/how-the-dev-server-serves-modules.md`, `dev-server/hot-module-replacement.md` (the module graph and transform requests per environment) |
| Config → Configuring Vite | `configuration/config-loading-and-modes.md` |
| Config → Shared Options | `configuration/shared-and-resolve-options.md`, `configuration/env-variables-and-modes.md` |
| Config → Server Options | `dev-server/server-and-optimize-deps-options.md` |
| Config → Build Options | `build/build-options.md` |
| Config → Preview Options | Not covered (only the `vite preview` command) |
| Config → Dep Optimization Options | `dev-server/server-and-optimize-deps-options.md` |
| Config → SSR Options | `environments-and-ssr/server-side-rendering.md` |
| Config → Worker Options | Not covered (only `worker.rollupOptions` renamed to `rolldownOptions`, in `versions-and-migration.md`) |
| Breaking Changes (overview) | `environments-and-ssr/environments-and-module-runners.md` |
| Breaking Changes → HMR `hotUpdate` Plugin Hook | `plugins/plugin-hooks-and-order.md` |
| Breaking Changes → SSR Using `ModuleRunner` API | `environments-and-ssr/server-side-rendering.md`, `environments-and-ssr/javascript-api.md` |
| Breaking Changes → `this.environment` in Hooks | The topic, from the Environment API pages rather than this change page: `plugins/plugin-hooks-and-order.md`, `plugins/write-a-vite-plugin.md` |
| Breaking Changes → Shared Plugins During Build | The topic (`builder.sharedConfigBuild`, `sharedDuringBuild`), from the Environment API pages: `environments-and-ssr/environments-and-module-runners.md` |
| Breaking Changes → Move to Per-environment APIs | The topic, from the Environment API pages: `environments-and-ssr/environments-and-module-runners.md` |
| Plugins | `plugins/write-a-vite-plugin.md` (official plugins, the registry) |
| Releases | `versions-and-migration.md` |

## Lookup notes
- The live vite.dev pages were labelled v8.4.2 when read on 2026-12-16, while the latest release was 8.4.4; claims that depend on code were read at tag v8.4.4 instead (each subtopic's deep dive says which).
- Each subtopic folder holds one deep dive (`*-deep-dive.md`) with the full, judged narrative and its sources; the typed docs are the short versions to cite.

## Takeaways
- Read stages 1 to 3 before writing any plugin or SSR code: the later stages assume the module graph, `import.meta.env` and the build output.
- Use the map to find the doc for a vite.dev page; where it says "Not covered", read the official page.

## Verification status
- Verified: 2 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [vite.dev sitemap](https://vite.dev/sitemap.xml) — Vite project, read 2026-12-16. Rank 1. Backs: Summary and Scope (page counts); the English page list is saved as `research/vite/vite-dev-sitemap-2026-12-16.txt`. [^sitemap]


## Related
- `vite/index.md` — the topic index.
- `vite/best-practices.md` — the numbered practices.
- `nestjs/learning-path.md` — the same kind of map for NestJS.
