# Research plan: Vite 8 production build (`vite build`)

- Request (V, 2026-12-16): "Research Vite (the current major, Vite 8; latest 8.4.4 released 2026-12-15) end to end and turn the result into a knowledge-base topic with best practices." This run covers the production build only.
- Run folder: `research/vite/build-2026-12-16`
- Doc: `doc.md`, `schema: deep-dive/v1`, `topic: vite/build` (the folder exists, scaffolded, with no docs yet)
- MODE: `full-verified` · CAP: 4 sources per profile
- Later synthesis (not this run): a concept on the production build pipeline, a reference for build options, a reference for CSS and asset handling, a how-to for building a library.

## Question

What does `vite build` do in Vite 8 (8.4.4, with rolldown ~1.5.0, lightningcss ^1.33.0, postcss ^8.5.35; esbuild an optional peer ^0.27.0 || ^0.28.0; terser an optional peer), from the entry `index.html` to the files in `dist/`: which tool does each stage (Rolldown bundles, Oxc transforms and minifies), what replaced Rollup and esbuild from Vite 7 and what compatibility remains, how chunks, CSS and assets are produced and referenced, how library mode and browser targets change the output, and how the result is previewed and deployed under a base path; plus the rules a user must follow and the mistakes people make.

Where a claim depends on code (a default value, a fallback, a warning), prefer the `vitejs/vite` source at tag `v8.4.4` over a blog or answer.

## Sub-questions per profile

### `taxonomy` (seeds: https://vite.dev/guide/build , https://vite.dev/blog/announcing-vite8)
Name the parts of the Vite 8 production build and the exact terms Vite's own docs use for them, so later workers search for the right things:
- the pipeline's actors: Rolldown (bundler), Oxc (transformer and minifier), Lightning CSS, PostCSS, the optional esbuild and terser peers; what Vite 7 used instead (Rollup, esbuild) and what each Vite 8 term replaces;
- the option names as Vite 8 spells them: `build.rolldownOptions` vs `build.rollupOptions`, `build.target`, `build.minify`, `build.cssMinify`, `build.cssCodeSplit`, `build.assetsInlineLimit`, `build.modulePreload`, `build.lib`, `build.outDir` / `build.assetsDir`, `base`, and the name Vite 8 uses for manual / advanced chunk grouping;
- the categories of output: entry chunks, shared and dynamic-import chunks, CSS files, hashed assets, `public/` files, and the default browser baseline Vite names for `build.target`.

### `ground-truth` (seeds: https://vite.dev/config/build-options , https://vite.dev/guide/assets , https://vite.dev/guide/features)
Find the exact values, defaults and mechanisms, from Vite's docs and, where they are silent, the source at `v8.4.4`:
- every `build.*` option in scope: its type, default and what it changes (target and its default browser list, minify and cssMinify and which tool each value uses, rolldownOptions / rollupOptions, cssCodeSplit, assetsInlineLimit, modulePreload and its polyfill, lib with its formats and file names, sourcemap, manifest, emptyOutDir, chunkSizeWarningLimit);
- chunking: how Vite splits code at dynamic `import()`, how it preloads a dynamic chunk's dependencies, and how manual / advanced chunk grouping is configured in Vite 8;
- CSS: code splitting per chunk, CSS modules (`.module.css`), preprocessors (which must be installed), PostCSS, Lightning CSS as transformer and as minifier, and which is the default for each;
- static assets: `public/` (copied as-is, never hashed), importing an asset as a URL, `?url`, `?raw`, `?inline`, `?no-inline`, the inline limit and its exceptions, `new URL('./x.png', import.meta.url)` and which patterns of it Vite can transform;
- the fourth source, if the cap allows: `https://vite.dev/config/shared-options` for the `css.*` options (`css.transformer`, `css.lightningcss`, `css.modules`, `css.preprocessorOptions`) and `base`, or the source at `v8.4.4` for the default target, whichever the first three pages leave open.

### `practitioner` (seed: https://vite.dev/guide/static-deploy)
Find how a production build is run, checked and deployed in practice:
- `vite preview`: what it serves, its default port, what it is and is not for;
- the `base` option for a sub-path deploy (and the relative base), and deploying `dist/` to a static host;
- library mode in practice: `build.lib` with `entry`, `name`, `formats`, `fileName`, externalizing dependencies, the `package.json` `exports` Vite's guide recommends, and how CSS ships with a library;
- browser support in practice: when to set `build.target` and when `@vitejs/plugin-legacy` is needed (what it adds: legacy chunks, polyfills, `nomodule`), and how a team verifies the output;
- at most one or two engineering posts (Rank 4) from teams that moved a production build to Vite 8 / Rolldown, with their measured numbers and the steps they took.

### `pitfall` (seed: https://vite.dev/guide/migration)
Find what breaks and what people believe wrongly, each with its source and the harm it does:
- the Vite 7 to 8 migration: what was renamed, deprecated or removed in the build (`rollupOptions`, esbuild options, `manualChunks` forms, minify values that need an optional peer installed, CommonJS interop changes), and what still works through a compatibility layer;
- misconceptions to confirm or refute from sources: that `public/` files are processed or hashed; that `build.target` adds polyfills; that `vite preview` is a production server; that every dynamic `import()` with a variable path is split; that `?inline` / the inline limit applies the same to every file type; that `base` only affects HTML; that Rollup plugins and options all behave the same under Rolldown;
- known build failures and warnings (chunk-size warning, missing preprocessor, failed dynamic import after a redeploy, preload errors) and what Vite documents to do about them; GitHub issues are Rank 6 and may back only `## 6.`.

## Out of scope

- The dev server, dependency pre-bundling and HMR → sibling run for `knowledge/vite/dev-server/`.
- Config file loading, modes, `.env`, `import.meta.env`, `define` → `knowledge/vite/configuration/`; mentioned only where the build reads them (for example `base`, `mode`).
- The plugin API and hook order → `knowledge/vite/plugins/`; the build mentions Rollup-compatible plugins only for compatibility.
- The Environment API, SSR builds and the backend-integration manifest → `knowledge/vite/environments-and-ssr/`; `build.manifest` and `build.ssr` are listed as options only.
- Build performance tuning and troubleshooting in depth → `knowledge/vite/performance-and-troubleshooting/`.
- Vitest, meta-frameworks, Vue / React plugins.

### Existing docs to link instead of repeating
- `knowledge/javascript/modules/es-modules.md` — `import()` and `import.meta.url` as language features.
- `knowledge/javascript/best-practices/browser-loading-and-delivery.md` — `JB-L6`, loading route-only code on demand; the terms bundler and chunk; tree shaking.
- `knowledge/javascript/best-practices/browser-network-requests.md` — `JB-N1`, caching fingerprinted (hashed) assets as `immutable`.
- `knowledge/js-runtime/barrel-files.md` — barrels and tree shaking.
- `knowledge/bun/bundler/bun-build.md` — Bun's bundler, for comparison.
- `knowledge/vite/index.md` and the sibling subtopic indexes (`dev-server/`, `configuration/`, `plugins/`, `environments-and-ssr/`, `performance-and-troubleshooting/`).

No doc in `knowledge/` covers the Vite build yet; terms in use there: "bundler", "chunk", "tree shaking", "fingerprinted asset".

## Sources and ranks

- No rule in `source-ranks.json` covers `vite.dev`, `github.com/vitejs/`, `rolldown.rs` or `oxc.rs`: they are tier B, so the workers rate them (expected Rank 1, the project's own docs and source) and the judge re-rates them. The report will propose rules for `vite.dev /` and `github.com /vitejs/`; none is added.
- Workers must back off on HTTP 429 (eight other research sessions are fetching at the same time) rather than retry hard.

## Probes

Probes only where a claim is about what code does and the harness can run it offline (`node24`); a `vite build` probe needs `vite@8.4.4` installed in the image, so it is decided at step 5. Without one, the claims rest on the docs and the source at `v8.4.4`.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers × ~135k at CAP 4 | ~540k |
| Judge, one round, up to 80 claims × ~2,600 | ~210k |
| Orchestrator (reading passages, writing, checks) | ~250k |
| **Expected total (one judge round)** | **~1.0M** |
| Worst case (2 patch rounds, 3 judge rounds) | ~1.45M |
