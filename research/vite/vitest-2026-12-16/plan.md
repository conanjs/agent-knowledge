# Plan: Vitest overview (research run 2026-12-16)

## Question

What is Vitest 5 (current 5.1.2; 5.0.0 released 2026-09-03), the test runner built on Vite, and how does it work at overview depth: what it reuses from Vite and how `vitest.config` relates to `vite.config`; how tests run (workers, pools, isolation, parallelism, watch mode); test environments and browser mode; projects; mocking; coverage; what changed from Vitest 4 to 5; common errors and the performance guide?

The deep dive will later be synthesized into two typed docs under `knowledge/vite/vitest/`:
- a **concept**: the Vitest overview (mental model, parts, how a run works);
- a **reference**: Vitest config essentials (the options, defaults and rules a user sets most).

## Sub-questions per profile

| Profile | Sub-question | It must find |
|---|---|---|
| `taxonomy` | What are Vitest's parts and their official names in Vitest 5, and which ones come from Vite? | Definitions, from vitest.dev, of: Vitest and its relation to Vite (shared config file, plugins, `resolve`, transform pipeline, module runner); the `test` config key and `vitest/config`; test file, test runner, worker, pool (`forks`, `threads`, `vmThreads`, `vmForks`), isolation; test environment (`node`, `jsdom`, `happy-dom`, `edge-runtime`); browser mode and its providers; project (and its former name, workspace); mock function, spy, module mock, fake timers; coverage provider (`v8`, `istanbul`). Every name that was renamed or removed between Vitest 4 and 5, with its current name. |
| `ground-truth` | How does each part work in Vitest 5, with which defaults and rules? | Config file lookup and precedence (`vitest.config.*` over `vite.config.*`, `mergeConfig`, `defineConfig`), and what of the Vite config a test run uses; the default pool and what each pool does; `isolate`, file parallelism, worker count options and their defaults; how an environment is chosen (config, per-file comment) and what each provides; how `vi.mock` is hoisted and what a factory may reference; `vi.fn`, `vi.spyOn`, fake timers; coverage options (`coverage.provider`, `include`, thresholds) and how the two providers differ; browser mode providers and setup; watch mode re-running tests from the module graph. Exact defaults, option names and the docs' MUST/SHOULD/may. |
| `practitioner` | What do Vitest's own guides and release notes tell a user to do, and what changed in 5? | The Vitest 5 announcement and migration notes: breaking changes from 4 to 5, new and removed options, changed defaults, minimum Vite and Node.js versions; how to set up projects (root config, per-project config, shared options, `extends`); the performance guide's advice (pool choice, `isolate: false`, file parallelism, sharding, caching, what each trades away), each with the conditions it states. |
| `pitfall` | What do users get wrong with Vitest, and what breaks when they do? | The common-errors guide's entries (cause, symptom, fix); misconceptions such as "a `vitest.config` adds to `vite.config`", "`vi.mock` runs where it is written", "mocking a module also replaces calls inside that same module", "`jsdom`/`happy-dom` is a real browser", "`v8` and `istanbul` coverage report the same numbers", "turning off isolation is always safe"; for each the false belief, what holds instead, the harm (what breaks, for whom, how badly) and what to do instead, from a source. Conflicts between sources and between Vitest 4 and 5 behaviour. |

## Out of scope

- Vitest in depth: every config option, reporters, snapshot internals, benchmarking (`bench`), type testing, in-source testing, the UI, and the Node.js API of Vitest. At most one line each where the overview needs them.
- Migrating from Jest in detail (a pointer only, if a source gives one).
- Vite itself: dev server, build, configuration, plugins, environments and SSR, performance. Those are sibling subtopics of `knowledge/vite/`, researched in other runs; the doc links to their indexes and does not repeat them.
- Other test runners: linked for comparison only.

## Existing docs to link, not repeat

- `knowledge/vite/index.md` and `knowledge/vite/vitest/index.md`: the topic and this subtopic (no docs yet).
- `knowledge/vite/configuration/index.md`, `knowledge/vite/plugins/index.md`, `knowledge/vite/environments-and-ssr/index.md` (module runner), `knowledge/vite/performance-and-troubleshooting/index.md`: what Vitest reuses from Vite (indexes only so far; other runs are filling them).
- `knowledge/js-runtime/node-test-runner.md`: Node.js's built-in runner, for comparison.
- `knowledge/bun/testing/` (`bun-test-runner.md`, `mocks-snapshots-and-time.md`, `test-config-coverage-reporters.md`) and `knowledge/deno/testing/`: other runners, for comparison.
- `knowledge/nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md` and `knowledge/nestjs/project-structure/starting-a-new-project.md`: Vitest 5.1.2 used in a NestJS 12 project (lab results), for a worked context.
- `knowledge/js-runtime/worker-thread-pools.md`: worker threads in Node.js, background for the `threads` pool.

## Settings

- `topic:` `vite/vitest` (exists, scaffolded).
- `MODE`: `full-verified`.
- `CAP`: 4 sources per profile.
- `applies-to` (expected): Vitest 5.1.2; Vite 8.4.4 (Vitest's peer range `^6.4.0 || ^7.0.0 || ^8.0.0`); Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` (npm registry, 2026-12-16).
- Seeds:
  - `taxonomy`: https://vitest.dev/guide/why , https://vitest.dev/guide/
  - `ground-truth`: https://vitest.dev/config/ , https://vitest.dev/guide/features , https://vitest.dev/guide/environment , https://vitest.dev/guide/mocking
  - `practitioner`: https://vitest.dev/blog/vitest-5 , https://vitest.dev/guide/projects , https://vitest.dev/guide/improving-performance
  - `pitfall`: https://vitest.dev/guide/common-errors
- Workers are told that eight other research sessions fetch at the same time: on HTTP 429 they back off (wait, then one retry) rather than retry hard, and record the page as not saved.
- Probes: Vitest behaviour needs the `vitest` package installed; a probe is added only if the code harness can run it. Otherwise the doc relies on the saved pages alone.

## Risk to decide now

`ground-truth` has 4 seeds at a cap of 4, so it has no room for the browser mode, coverage, or parallelism/pool pages (https://vitest.dev/guide/browser/ , https://vitest.dev/guide/coverage , https://vitest.dev/guide/parallelism). The features page and the config page may cover them only briefly; and if https://vitest.dev/config/ is only an index of per-option pages, it adds little. Options:
- (a) keep CAP 4: browser mode and coverage get thin coverage, gaps listed in the report;
- (b) raise `ground-truth` alone to CAP 6 and add the coverage and browser mode pages as seeds (about +70k tokens).

The plan uses (a) unless V picks (b).

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers at CAP 4 (about 135k each) | about 540k |
| Judge, one round, up to 80 claims (about 2,600 per claim) | about 210k |
| Orchestrator (reading passages, writing, checks) | about 150k |
| **Total, one judge round** | **about 900k** |
| Worst case, 2 patch rounds (3 judge rounds) | about 1.3M |
| Option (b) adds | about 70k |
