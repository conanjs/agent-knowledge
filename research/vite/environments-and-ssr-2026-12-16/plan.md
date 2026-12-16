# Plan: Vite 8 environments, SSR, backend integration and the JavaScript API

**Request (V, 2026-12-16):** "Research Vite (the current major, Vite 8; latest 8.4.4 released 2026-12-15) end to end and turn the result into a knowledge-base topic with best practices." This run covers how Vite runs code outside the browser and is driven from code.

## Question
How does Vite 8 (8.4.4) run and build code for targets other than the browser, and how is it driven from code? Covers the Environment API and module runners, server-side rendering (SSR), backend integration through the manifest, and the JavaScript API, with the rules and pitfalls a user must know.

## Sub-questions per profile
- **taxonomy** (seeds: https://vite.dev/guide/api-environment , https://vite.dev/changes/): fix the vocabulary as Vite 8 names it: environment, the default `client` and `ssr` environments, per-environment config (`environments.<name>`), `DevEnvironment`, `ModuleRunner`, module runner transport, "runnable" vs other dev environments, the `ssrLoadModule` successor, `hotUpdate`, `this.environment`, shared plugins during build, `createBuilder`. For each, which parts the docs mark experimental, release candidate (RC) or stable in Vite 8, and which "changes" pages exist and their status (opt-in, future default, deprecated).
- **ground-truth** (seeds: https://vite.dev/guide/ssr , https://vite.dev/guide/api-javascript , https://vite.dev/guide/api-environment-runtimes , https://vite.dev/config/ssr-options): the exact mechanism and values: middleware mode (`server.middlewareMode`, `appType: 'custom'`), `ssrLoadModule` and the module-runner way that replaces it, `transformIndexHtml`, `ssr.external` / `ssr.noExternal` (types, defaults, `true`), `ssr.target`, `ssr.resolve.conditions` / `externalConditions`, `vite build --ssr`, `build.ssrManifest` and the SSR manifest shape, preload directives, `import.meta.env.SSR`; `ModuleRunner` constructor options and transports (`createServerModuleRunner`, custom transports, runtimes other than Node.js); signatures and return values of `createServer`, `build`, `createBuilder`, `preview`, `resolveConfig`, `mergeConfig`, `loadConfigFromFile`, `loadEnv`, `searchForWorkspaceRoot`, `transformWithOxc` and the deprecated esbuild helper. Prefer the vitejs/vite source at tag v8.4.4 when a claim depends on code.
- **practitioner** (seeds: https://vite.dev/guide/backend-integration , https://vite.dev/guide/api-environment-frameworks): how it is used in practice: backend integration (`build.manifest`, `manifest.json` entries and their fields, the dev-mode script tags, `@vite/client`, the React refresh preamble, rendering the production tags from the manifest), and how frameworks use environments (dev SSR with a runnable environment, a custom environment for another runtime, the build app with `createBuilder`). Real inputs and outputs for worked examples.
- **pitfall** (seed: https://vite.dev/changes/ssr-using-modulerunner): misconceptions and failures: what breaks when moving from `ssrLoadModule` to a module runner, CommonJS dependencies in SSR and `ssr.noExternal`, `ssr.target: 'webworker'` expectations, HMR and module invalidation in SSR, the manifest in dev vs build, wrong assumptions that an experimental API is stable, deprecated helpers, plugins that assume one environment. Each with the harm and what to do instead.

## Out of scope
- The plain dev server (pre-bundling, module graph, HMR client API), build options (chunking, CSS, library mode, targets), configuration loading, modes and `.env` files, and the plugin API in general: sibling runs (`vite/dev-server/`, `vite/build/`, `vite/configuration/`, `vite/plugins/`). Mentioned only where an SSR or environment rule needs them.
- Meta-frameworks built on these APIs (Nuxt, SvelteKit, Astro, React Router and so on), Vitest (`vite/vitest/`), and the Vite 7 to 8 migration in general (`vite/versions-and-migration.md`, a later run).
- The JavaScript module system and CommonJS interop themselves: link instead.

## Existing docs to link (not repeat)
- `knowledge/vite/environments-and-ssr/index.md`: the target subtopic (scaffolded, empty).
- `knowledge/vite/index.md` and sibling subtopics `knowledge/vite/dev-server/`, `knowledge/vite/build/`, `knowledge/vite/configuration/`, `knowledge/vite/plugins/` (scaffolded, empty).
- `knowledge/javascript/modules/es-modules.md`: ES modules and dynamic `import()`.
- `knowledge/js-runtime/require-esm-and-cjs-interop.md` (and its deep dive): CommonJS and ES module interop in Node.js, behind `ssr.external` choices.
- `knowledge/javascript/best-practices/browser-loading-and-delivery.md`: browser loading and preload, for the preload directives.
- `knowledge/bun/bundler/fullstack-dev-server-and-html.md`: Bun's Vite-like dev server, for comparison only.

## Settings
- `topic:` `vite/environments-and-ssr`
- `MODE:` full-verified
- `CAP:` 4 sources per profile
- `applies-to` expected: `["vite 8.4.x"]` (rolldown ~1.5.0)
- Seeds: as listed per profile above. Workers are told to back off on HTTP 429 (eight other sessions fetch at the same time) and to prefer the vitejs/vite source at tag `v8.4.4` for code claims.
- Probes: `node24` probes where a claim is about what the JavaScript API returns (`mergeConfig`, `loadEnv`, `build.manifest` output) and Docker is available.

## Token estimate
- 4 workers x about 135k = about 540k.
- Judge: at most 80 claims x about 2,600 = about 210k per round; 1 round expected, up to 3 (2 patch rounds) = 210k to 630k.
- Orchestrator (reading passages, writing, checks): about 200k to 300k.
- Total: about 1.0M expected, about 1.5M worst case.
