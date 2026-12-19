# Research plan: Vite 8 performance, troubleshooting and upgrading

- Request (V, 2026-12-16): research Vite (current major Vite 8; latest 8.4.4, released 2026-12-15) end to end for a knowledge-base topic with best practices. This run: performance, troubleshooting, and upgrading (migration guides 5→6, 6→7, 7→8, and the release and support policy).
- Run folder: `research/vite/performance-and-troubleshooting-2026-12-16`
- Doc: `doc.md`, `schema: deep-dive/v1`, `topic: vite/performance-and-troubleshooting` (exists, scaffolded, no docs yet).
- Will be synthesized into: a troubleshooting reference (symptom, cause, fix), the topic-level `vite/versions-and-migration.md` reference, and evidence for the topic's numbered best practices.

## Question

When a Vite 8 project is slow (dev server or build) or fails (CLI, config, dev server, HMR, build, optimized dependencies), what is the symptom, its cause and its documented fix; and what changed, broke and replaced what between Vite 5→6, 6→7 and 7→8, and which release lines get which patches on 2026-12-16?

## Sub-questions per profile

- **taxonomy** — Fix the vocabulary the other workers search with, from the project's own pages: the names Vite uses for dependency pre-bundling / "optimized dependencies" (`optimizeDeps`), warm-up (`server.warmup`), HMR boundary and full page reload, Rolldown, Oxc, `build.target` values (`'modules'` vs `'baseline-widely-available'`), the Environment API names only as far as migration notes use them, and the release-policy terms (supported lines, "regular patches", "important fixes and security patches", "security patches", end of life). Also the version facts: 8.0.0 date, 7.0.0 date, current line support table, Node.js engines range.
- **ground-truth** — The official text, rule by rule: (a) the performance guide — browser setup (extensions, cache), auditing configured plugins, reducing resolve operations and explicit import paths (`resolve.extensions`), avoiding barrel files, warming up frequently used files, using fewer or native tools (Lightning CSS, Rolldown/Oxc), profiling with `vite --profile` and `DEBUG`/`--debug` logs; (b) the troubleshooting page, every entry by section (CLI, config, dev server, HMR, build, optimized dependencies, performance, others), each as symptom, cause, fix, with exact option names and error messages; (c) the migration guides 7→8 (vite.dev), 6→7 (v7.vite.dev) and 5→6 (v6.vite.dev): removed and renamed options, default changes (`build.target`, `resolve.conditions`, JSON, Sass API, etc.), Node.js floors, Rolldown/Oxc replacing Rollup/esbuild and the compatibility layer, each with the guide's modal verb.
- **practitioner** — How the changes land in real projects: the Vite 8 and Vite 7 announcement posts (build-time numbers the team reports, why Rolldown, the transition path such as `rolldown-vite`), Rolldown's own migration/compatibility notes for options that changed (`build.rollupOptions` → `build.rolldownOptions`, `esbuild` → `oxc`, `optimizeDeps.esbuildOptions`), and dated, named reports from maintainers or framework teams of measured dev or build speed-ups and upgrade steps.
- **pitfall** — Misconceptions and failure stories with the harm they cause: e.g. "tree shaking makes barrel files free in dev", "adding everything to `optimizeDeps.include` fixes slow loads", "clearing `node_modules/.vite` fixes 'outdated optimize dep' for good", "an HMR full reload is a Vite bug" (when it is a non-boundary module or a circular import), "Vite 8 still honours `esbuild`/`rollupOptions` exactly as before", "the default `build.target` still covers older browsers", out-of-memory on large builds and `--max-old-space-size`; from vitejs/vite issues and discussions, maintainers' posts and well-sourced write-ups, each with what breaks, for whom and what to do instead.

## Out of scope

- How the dev server, the build, configuration loading, the plugin API and SSR / the Environment API work: sibling runs (`vite/dev-server/`, `vite/build/`, `vite/configuration/`, `vite/plugins/`, `vite/environments-and-ssr/`). This doc cites them only for a symptom, its cause and its fix.
- Vitest (`vite/vitest/`), meta-frameworks built on Vite, Vue.
- Migration guides before 5→6 (4→5 and older), and Rolldown/Oxc internals beyond what the migration guides state.
- Why barrel files are costly in general: `knowledge/js-runtime/barrel-files.md` covers it; this doc states only what Vite's guide says and links there.
- CommonJS/ES module interop in Node.js (`require(esm)`, dual packages): `knowledge/js-runtime/require-esm-and-cjs-interop.md` covers it; this doc covers only Vite's symptoms (a CommonJS dependency not pre-bundled, `require` in the browser) and links there.
- General profiling method and flame graphs: `knowledge/performance/measurement/profiling-and-flame-graphs.md`.

## Existing docs to link (`## Related`)

- `knowledge/vite/index.md` and the sibling subtopic indexes `knowledge/vite/{dev-server,build,configuration,plugins,environments-and-ssr}/index.md`
- `knowledge/js-runtime/barrel-files.md`
- `knowledge/js-runtime/require-esm-and-cjs-interop.md`
- `knowledge/javascript/best-practices/browser-loading-and-delivery.md` (JB-L6 already cites Vite's performance guide for barrels)
- `knowledge/javascript/modules/es-modules.md`
- `knowledge/performance/measurement/profiling-and-flame-graphs.md`
- `knowledge/versioning/semantic-versioning.md` (what a major, minor and patch line means for the support table)

## Settings

- MODE: `full-verified`
- CAP: 4 per profile — **ground-truth needs 5** (see decision below).
- Seeds:
  - taxonomy: https://vite.dev/releases , https://vite.dev/guide/philosophy
  - ground-truth: https://vite.dev/guide/performance , https://vite.dev/guide/troubleshooting , https://vite.dev/guide/migration , proposed: https://v7.vite.dev/guide/migration , https://v6.vite.dev/guide/migration
  - practitioner: https://vite.dev/blog/announcing-vite8 , https://vite.dev/blog/announcing-vite7
  - pitfall: none (the worker searches vitejs/vite issues and discussions)
- Workers are told: eight other sessions fetch at the same time; on HTTP 429, back off (wait, then one retry), never retry hard.
- Claim budget: at most 80 ✅ claims across a wide scope (performance guide, troubleshooting page, three migration guides, support policy). Priority: troubleshooting entries and 7→8 changes first, then performance rules, then 6→7 and 5→6 changes; lower-priority migration details that do not fit are listed in the report as not covered.

## Decision for V

The ground-truth sub-question needs five official pages (performance, troubleshooting, three migration guides) but CAP is 4. Proposed: CAP 5 for ground-truth only, with the two older migration guides added as its seeds. Alternative: keep CAP 4 and drop the 5→6 guide (the doc then covers 6→7 and 7→8 only).

## Token estimate

- Workers: 4 × ~135k = ~540k (ground-truth at CAP 5: ~+30k).
- Judge: ~80 claims × ~2,600 = ~210k per round; 1 to 3 rounds = ~210k–630k.
- Orchestrator (reading passages, writing, patching): ~150k–250k.
- Total: ~0.9M (one judge round) to ~1.45M (two patch rounds).
