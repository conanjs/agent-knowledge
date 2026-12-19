# Research plan: Vite in the knowledge base

Status: **approved, running** · Written 2026-12-16 · V asked on 2026-12-16 for Vite to be researched end to end, collected, compiled and synthesized into a topic with best practices. That request is the approval of each run's `plan.md` when it stays inside sections 2 to 5 of this plan.

## 1. Goal

A new topic `knowledge/vite/`: how Vite's dev server and production build work, how it is configured and extended, how it runs server-side code, where it is slow or fails and how to upgrade it, plus one overview of Vitest. One research run per subtopic group (a verified deep dive), each synthesized into small typed docs, then a topic index, a learning path and numbered best practices.

| In scope | Out of scope |
|---|---|
| Vite core as documented on vite.dev and in the `vitejs/vite` repository at a release tag | Meta-frameworks built on Vite (Nuxt, SvelteKit, Astro, React Router, TanStack Start), VitePress |
| The bundler and transformer Vite ships with (Rolldown, Oxc, Lightning CSS) as far as Vite uses them | Rolldown's and Oxc's own standalone APIs in depth |
| Framework plugins only as examples (`@vitejs/plugin-react`, `@vitejs/plugin-vue`) | Vue itself (its own session writes `knowledge/vue/`), React itself (`knowledge/nextjs-react/` or similar, another session) |
| Vitest: one overview (what it reuses from Vite, config, pools, environments, browser mode, mocking, coverage) | Vitest in depth (a topic of its own later, if V asks) |

Already in the knowledge base, to link rather than repeat:

| Existing doc | What it already covers |
|---|---|
| `javascript/modules/` | ES modules, `import`/`export`, dynamic `import()` |
| `js-runtime/require-esm-and-cjs-interop.md` (and its deep dive) | CommonJS and ES module interop in Node.js |
| `js-runtime/barrel-files.md` | Why barrel files cost tools that load modules one by one (cites the Vite performance page) |
| `js-runtime/subpath-imports.md` | `#` imports, `paths` and conditions across tools |
| `javascript/best-practices/browser-loading-and-delivery.md` | Browser loading, preload and delivery practices |
| `bun/bundler/`, `deno/` | Other runtimes' bundlers and dev servers, for comparison only |
| `vue/` (being written by another session on 2026-12-16) | Vue single-file components and `@vitejs/plugin-vue` usage: link by path, never write there |

## 2. Versions (from the official pages, read 2026-12-16)

| Item | Version | Source |
|---|---|---|
| Vite, current major | **8**; latest **8.4.4** (2026-12-15); 8.0.0 released 2026-03-12 | `npm view vite` dist-tags and time (npm registry); "Announcing Vite 8" and "Announcing Vite 8.4" posts on vite.dev/blog |
| Supported lines | Regular patches for `vite@8.4`; important fixes and security patches for `vite@7.3` and `vite@8.3`; security patches for `vite@6.4` and `vite@8.2` | https://vite.dev/releases (page header showed docs v8.4.2 on 2026-12-16) |
| Next | `8.4.0-beta.2` is the `beta` tag; no Vite 9 pre-release published | npm dist-tags |
| Node.js | `^20.19.0 \|\| >=22.12.0` | `engines` of vite@8.4.4 |
| Bundler | Rolldown `~1.5.0` (latest 1.5.0); Oxc transforms inside Rolldown | `dependencies` of vite@8.4.4 |
| CSS | Lightning CSS `^1.33.0` and PostCSS `^8.5.35` are dependencies | same |
| esbuild | optional peer `^0.27.0 \|\| ^0.28.0` (no longer a dependency) | `peerDependencies` of vite@8.4.4 |
| Vitest | **5.1.2** (5.0.0 on 2026-09-03); peers `vite ^6.4.0 \|\| ^7.0.0 \|\| ^8.0.0`; Node `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0` | `npm view vitest` |
| Framework plugin example | `@vitejs/plugin-react` 6.3.1 | npm |

Every run re-checks the versions its sources describe and writes them into `applies-to`.

## 3. Target layout

```
knowledge/vite/
├── index.md                          topic index
├── learning-path.md                  reference: reading order + map of the vite.dev guide and config sections
├── best-practices.md                 reference: VB-1 … VB-n, each with evidence
├── versions-and-migration.md         reference: release lines, support policy, v6 → v7 → v8 changes
├── dev-server/                       run R1
├── build/                            run R2
├── configuration/                    run R3
├── plugins/                          run R4
├── environments-and-ssr/             run R5
├── performance-and-troubleshooting/  run R6
└── vitest/                           run R7
```

Each subtopic holds `index.md`, the run's `<subject>-deep-dive.md` (`deep-dive/v1`, `ranked-sources: true`) and the typed docs synthesized from it. The typed docs below are provisional: synthesis decides the final split (`deep-dive.schema.md` §Synthesis).

## 4. Runs

All runs: `research-orchestrator`, `MODE: full-verified`, `CAP` 4, run folder `research/vite/<slug>-2026-12-16`, `topic:` the subtopic folder (scaffolded before the runs start).

| Run | Slug / topic | Question | Must cover | Provisional typed docs |
|---|---|---|---|---|
| R1 | `dev-server` / `vite/dev-server` | How does Vite's dev server serve an app? | Native ES modules served on demand, the transform pipeline, dependency pre-bundling (discovery, `optimizeDeps`, re-runs, the `.vite/deps` cache, browser cache headers), the module graph, HMR (boundaries, propagation, `import.meta.hot` API, full-reload fallback), `server.*` options (`fs`, `proxy`, `warmup`, `watch`) | concept: how the dev server serves modules; concept: dependency pre-bundling; reference: `import.meta.hot` API; reference: server and optimizeDeps options |
| R2 | `build` / `vite/build` | What does `vite build` do in Vite 8? | Rolldown as the bundler and Oxc as the transformer, what replaced Rollup and esbuild, chunking (`build.rolldownOptions`, code splitting, manual/advanced chunks), CSS (code splitting, Lightning CSS, CSS modules, preprocessors), static assets (`public/`, `?url`, `?raw`, inlining limit), module preload, library mode, `build.target` and browser support, `@vitejs/plugin-legacy`, `vite preview` | concept: the production build pipeline; reference: build options; reference: CSS and asset handling; how-to: build a library |
| R3 | `configuration` / `vite/configuration` | How is Vite configured? | `vite.config.*` and how it is loaded (bundled, runner, native), `defineConfig`, conditional and async config, modes, `.env` files and their load order, `import.meta.env`, `envPrefix`, `loadEnv`, `define`, `resolve.alias`, `resolve.conditions` and related resolve options, TypeScript handling (transpile only, `tsconfig` fields Vite reads) | concept: config loading and modes; reference: env variables and modes; reference: shared and resolve options |
| R4 | `plugin-api` / `vite/plugins` | How do Vite plugins work? | The Rollup-compatible hooks Vite calls in dev and in build, Vite-specific hooks (`config`, `configResolved`, `configureServer`, `transformIndexHtml`, `handleHotUpdate`/`hotUpdate`, …), ordering (`enforce`, hook `order`), `apply`, hook filters, virtual modules, conventions, Rolldown plugin compatibility | reference: plugin hooks and order; how-to: write a plugin; concept: virtual modules and hook filters |
| R5 | `environments-and-ssr` / `vite/environments-and-ssr` | How does Vite run code outside the browser? | The Environment API (environments, per-environment config and plugins, `ModuleRunner`, its status), SSR (`ssrLoadModule`, middleware mode, `ssr.external`/`noExternal`, SSR build, manifest), backend integration (`build.manifest`, dev script tags), the JavaScript API (`createServer`, `build`, `preview`, `resolveConfig`, `mergeConfig`, `loadConfigFromFile`) | concept: environments and module runners; how-to: server-side rendering with Vite; how-to: backend integration; reference: JavaScript API |
| R6 | `performance-and-troubleshooting` / `vite/performance-and-troubleshooting` | Where is Vite slow or broken, and how do you upgrade it? | The official performance guide (warmup, plugin cost, barrel files, explicit imports, resolve extensions), the troubleshooting page (pre-bundling misses, CommonJS interop and `require`, HMR full reloads, circular imports, large builds), the migration guides v5 → v6 → v7 → v8 and the support policy | reference: troubleshooting (symptom, cause, fix); root `versions-and-migration.md`; feeds `best-practices.md` |
| R7 | `vitest` / `vite/vitest` | What is Vitest and what does it reuse from Vite? | Shared config and transform pipeline, test environments, pools and isolation, projects, mocking, coverage providers, browser mode, what changed in Vitest 5 | concept: Vitest overview; reference: Vitest config essentials |

**Order.** All seven orchestrators write their `plan.md` first, in parallel (no web access). After each plan is checked, the runs go in two waves so that this session and eight sibling sessions do not overload the same sites: wave A = R1, R2, R3, R4; wave B = R5, R6, R7. Each deep dive is synthesized as soon as its run passes.

**Decisions on the run plans (2026-12-16).** All seven `plan.md` files were checked against this section and stay in scope. Two plans asked for more ground-truth sources; since a worker's seeds do not count against `CAP`, both get extra seeds, not a higher cap: R6 adds `https://v7.vite.dev/guide/migration` and `https://v6.vite.dev/guide/migration` (so 5 → 6 stays covered); R7 adds `https://vitest.dev/guide/coverage` and `https://vitest.dev/guide/browser/`.

**After the runs.** Synthesis per run; then `versions-and-migration.md`, `learning-path.md` (reading order and a map of the vite.dev Guide, Config, Plugins and API pages to the docs) and `best-practices.md` (`VB-1` …, each with its evidence: a doc and its source, or a lab run).

## 5. Lab

Where the docs do not settle a behaviour claim (for example when the dev server reloads the page instead of applying HMR, or what a pre-bundling miss looks like), run it once in a small project under `research/vite/lab-2026-12-16/` with the exact versions in section 2, on Node.js 24 on Windows 11; record versions and output in the doc; delete `node_modules/`, `dist/` and `.vite/` afterwards and keep only the sources and captured output.

## 6. Cost estimate

From the orchestrator's measured figures (a worker about 135k tokens at CAP 4; a judge round about 2,600 tokens per claim, at most 80 claims) and the software-roles outcome (runs measured 0.64M to 1.06M tokens each, syntheses about 0.23M each):

| Part | Arithmetic | Tokens |
|---|---|---|
| One run | 4 × 135k + 208k + ~250k orchestrator and patches | ~1.0M |
| Seven runs | 7 × 1.0M | ~7.0M |
| Syntheses | 7 × ~0.2M | ~1.4M |
| Root docs, lab, review | estimate | ~0.4M |
| **Total** | | **~8.8M** |

## 7. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Vite changed its bundler between majors (Rollup and esbuild in v7, Rolldown and Oxc in v8) | Blogs and answers describe the old pipeline | Rank 1 pages for core sections; older claims only under pitfalls, with the version they hold for |
| The Environment API is partly experimental | Docs drift between minors | `applies-to` names 8.4; the doc states what the page marks experimental |
| Sibling sessions fetch at the same time | 429 answers | The fetch tool backs off; runs go in two waves |
| The live docs track the latest minor (v8.4.2 when read) | A claim may already differ in 8.4.4 | Source code at tag `v8.4.4` where a claim depends on code |

## 8. Done means

- Each subtopic has a deep dive with judge verdict PASS (`status: verified`), or `draft` with a **Known issues:** line.
- Typed docs for each run, a topic index, a learning path, `versions-and-migration.md` and `best-practices.md` with evidence per practice.
- `pnpm run verify-before-commit` passes; the `review-knowledge-doc` skill ran; one local commit on the branch, no push.
