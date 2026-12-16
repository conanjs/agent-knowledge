# Plan: Vite 8 plugin API (deep dive)

- **Run:** `research/vite/plugin-api-2026-12-16`
- **Requested:** 2026-12-16, by V
- **Doc:** `RUN/doc.md`, `schema: deep-dive/v1`, `topic: vite/plugins` (existing, scaffolded, no docs yet)
- **Versions in scope:** Vite 8.x, latest 8.4.4 (2026-12-15), which depends on `rolldown ~1.5.0` (npm registry, 2026-12-16)
- **Later synthesized into (not this run):** a `reference` of plugin hooks and their order, a `how-to` for writing a plugin, a `concept` on virtual modules and hook filters

## Question

How does a Vite 8 plugin work end to end: what a plugin object is, which hooks Vite calls in dev and in build and in what order, how a plugin is ordered and applied conditionally, how hook filters and virtual modules work and why filters matter with Rolldown, how a plugin talks to the client, how plugins are named, and which Rollup plugins still work on Vite 8 (Rolldown)? What are the best practices and the common mistakes?

## Sub-questions per profile

### taxonomy
Fix the vocabulary before anything else. Find the official names and one-line definitions of: plugin object, plugin factory (a function returning the plugin), plugin preset (array of plugins), universal hooks (Rollup/Rolldown-compatible) vs Vite-specific hooks, `enforce`, `apply`, hook-level `order`, hook `filter`, virtual module and the `\0` prefix, `handleHotUpdate` vs `hotUpdate`, "Rolldown-compatible" vs "Rollup-compatible", the plugin naming conventions (`vite-plugin-*`, `rollup-plugin-*`, `rolldown-plugin-*`, framework prefixes such as `vite-plugin-vue-*`), and the categories on the Vite plugins page (official plugins, community plugins, Rollup/Rolldown plugins). Say which terms Vite 8 renamed or deprecated relative to Vite 5–7 (for example `handleHotUpdate` → `hotUpdate`, `rollupOptions` → `rolldownOptions` if the docs say so). Seeds: https://vite.dev/guide/using-plugins , https://vite.dev/plugins/

### ground-truth
The exact rules, from Vite's own docs and the vitejs/vite source at tag `v8.4.4`, plus rolldown.rs for Rolldown behaviour:
- the universal hooks Vite calls on dev-server start (`options`, `buildStart`), per module request (`resolveId`, `load`, `transform`), on close (`buildEnd`, `closeBundle`); which Rollup/Rolldown hooks Vite never calls in dev (for example `moduleParsed`, output-generation hooks) and why;
- every Vite-specific hook with its signature, kind (sequential, async, parallel) and when it runs: `config`, `configResolved`, `configureServer` (including the post-middleware form when it returns a function), `configurePreviewServer`, `transformIndexHtml` (the `order: 'pre' | 'post'` and `handler` object form and the tag-descriptor return), `hotUpdate`, `handleHotUpdate`;
- the resolved plugin order (alias, user `enforce: 'pre'`, Vite core, user plain, Vite build plugins, user `enforce: 'post'`, Vite post-build plugins) and how hook-level `order` and `sequential` interact with it;
- `apply: 'serve' | 'build'` and the function form `(config, { command, mode }) => boolean`;
- hook filters: the `filter` property on `resolveId`, `load`, `transform` (`id`, `code`, `moduleType` with `include`/`exclude`), the minimum Vite/Rolldown versions, and Rolldown's documented reason (skipping the JavaScript call across the Rust boundary);
- virtual modules: the `virtual:` user-facing prefix and the `\0` resolved-id convention, and what the `\0` makes other plugins and the dev server do;
- client–server communication: `server.ws.send` / `environment.hot.send`, `import.meta.hot.on`, `import.meta.hot.send`, custom event names and their typing (`CustomEventMap`);
- what Vite documents about Rollup plugin compatibility on Vite 8 (which Rollup plugins work, which hooks or options do not, `rolldownOptions.plugins`).
Seed: https://vite.dev/guide/api-plugin

### practitioner
How plugin authors actually write and ship plugins on Vite 8: the shape of a real plugin (factory, options, typed `Plugin` return), using `this.environment` and per-environment state (only to say where a plugin gets the environment; the Environment API itself is the sibling run's), `applyToEnvironment`, `perEnvironmentPlugin`, sharing state across environments, testing and debugging plugins (`vite-plugin-inspect`, `DEBUG=vite:*`), worked examples from official or maintainer-written plugins (`@vitejs/plugin-vue`, `@vitejs/plugin-react`, `vite-plugin-*` repos) showing a virtual module, a hook filter and a `transformIndexHtml` with real input and output. Seed: https://vite.dev/guide/api-environment-plugins

### pitfall
What goes wrong and why, each with its harm and the fix: slow plugins (heavy work in `buildStart`, `config`, `configResolved`; transforms that do not filter early; missing hook filters under Rolldown), the "Plugin Timings" or `vite --profile` evidence the Vite performance page gives, forgetting the `\0` prefix on a virtual module id, relying on build-only hooks during dev, `enforce` vs hook-level `order` confusion, `handleHotUpdate` still used where `hotUpdate` is expected, mutating config in `configResolved` instead of returning a partial from `config`, Rollup plugins that break under Rolldown, and misconceptions practitioners hold about any of these. Seed: https://vite.dev/guide/performance

## Out of scope

- The Environment API itself (environments, module runners, `this.environment` internals, `createServerModuleRunner`): sibling run for `vite/environments-and-ssr`. This doc says only where a plugin gets `this.environment` and links there.
- HMR as a whole (the client `import.meta.hot` API beyond custom events, the module graph, boundaries): `vite/dev-server`. Only the plugin side (`hotUpdate`, custom events) is covered here.
- Rolldown's bundling, chunking and output options: `vite/build`.
- Config file loading, modes, `.env`, `define`: `vite/configuration`.
- Dev and build performance beyond plugins: `vite/performance-and-troubleshooting`.
- Meta-frameworks built on Vite, Vitest's own plugin use, writing Rollup plugins for Rollup alone.

## Existing knowledge-base docs to link, not repeat

- `knowledge/vite/index.md`, `knowledge/vite/plugins/index.md` — topic and subtopic indexes (no docs yet).
- `knowledge/vite/environments-and-ssr/index.md` — the Environment API (sibling run).
- `knowledge/vite/dev-server/index.md` — HMR and the module graph.
- `knowledge/vite/build/index.md` — Rolldown and the production build.
- `knowledge/vite/performance-and-troubleshooting/index.md` — performance beyond plugins.
- `knowledge/js-runtime/barrel-files.md` — already cites Vite's performance page for barrel files; do not repeat.
- `knowledge/bun/bundler/plugins-and-macros.md` — Bun's `onResolve`/`onLoad` plugins and virtual modules, for comparison.
- `knowledge/deno/advanced/loader-hooks.md` — Deno/Node loader hooks and virtual modules, for comparison.

## Parameters

- **MODE:** `full-verified`
- **CAP:** 4 sources per profile
- **Seeds:**
  - taxonomy: https://vite.dev/guide/using-plugins , https://vite.dev/plugins/
  - ground-truth: https://vite.dev/guide/api-plugin
  - practitioner: https://vite.dev/guide/api-environment-plugins
  - pitfall: https://vite.dev/guide/performance
- **Source preferences:** vite.dev and the vitejs/vite source at tag `v8.4.4` are Rank 1 for Vite; rolldown.rs is Rank 1 for Rolldown behaviour (`rolldown ~1.5.0`). Code claims cite the source at `v8.4.4` over blog posts.
- **Fetching:** eight other research sessions are fetching at the same time; every worker is told to back off on HTTP 429 (wait, then one retry, then move on) rather than retry hard.
- **Probes:** likely `node24` probes for plugin order, `apply`, a virtual module and a hook filter, run against `vite@8.4.4` in the harness when Docker is available.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers × ~135k (CAP 4) | ~540k |
| Judge, round 1, ~80 claims × ~2.6k | ~210k |
| Up to 2 patch rounds, a fresh judge each | up to ~420k |
| Orchestrator (reading passages, writing, scripts) | ~150k |
| **Total** | **~900k expected (one judge round), up to ~1.3M** |
