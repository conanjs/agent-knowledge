---
schema: knowledge-doc/v1
type: reference
topic: vite/vitest
status: verified
applies-to: ["Vitest 5.1.2", "Vite >= 6.4.0 (peer dependency)", "Node.js >= 22.12.0", "vitest.dev docs read 2026-12-16", "vitest 5.1.2 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vitest, vite, config, mergeConfig, pool, isolate, maxWorkers, environment, projects, coverage, fsModuleCache, browser-mode]
derived-from: [vite/vitest/vitest-deep-dive.md]
ranked-sources: true
---

# Vitest 5 config essentials

## Summary
**TL;DR:** Vitest looks for `vitest.config.*` first and `vite.config.*` second, and a `vitest.config` replaces the `vite.config` entirely unless it merges it with `mergeConfig` ✅[^config]. The options a project sets first are `pool` (default `'forks'`), `isolate` (`true`), `maxWorkers`, `environment` (`node`), `projects`, `coverage.provider` (`'v8'`), `fsModuleCache` (`true`) and the `browser` block ✅[^pool][^isolate][^env][^cov-config][^fscache][^browser]; their types, defaults and effects are in the tables below.
**Use this when:** you write or review a Vitest config next to a `vite.config`, look up an option's default, or check whether a project in `test.projects` inherits the root config or gets its own Vite server.
**Not this doc:** why these options behave as they do (workers, isolation, hoisting) → `vite/vitest/how-vitest-runs-tests.md`; the Vitest 4 to 5 changes → `vite/vitest/vitest-deep-dive.md` §5.3; Vite's own config loading → `vite/configuration/config-loading-and-modes.md`.

## Scope
Vitest 5.1.2. Vitest 5.0 was announced on September 3, 2026, and Vitest 5 requires Vite >= 6.4.0 and Node.js >= 22.12.0 ✅[^blog]. Vite is a required peer dependency of `vitest`, not a direct one, so Vitest uses the Vite version installed in the project ✅[^mig]. The tables cover the config file lookup and merge, and the options a project sets first, each with type, default and effect; not every option. A **project** is one configuration among several run by one Vitest process, for a monorepo or for configs that differ in `resolve.alias`, `plugins` or `test.browser` ✅[^projects]. Analogy: one building (the Vitest process) with several apartments (projects) that may share a kitchen (the Vite server).

## Catalog
### Config file: lookup and merge
| Item | Rule | Source |
|---|---|---|
| Lookup without `--config` | `vitest.config.{ts,mts,cts,js,mjs,cjs}` first, then `vite.config.{ts,mts,cts,js,mjs,cjs}`, in the project root; with neither, Vitest runs without a config | ✅[^config] |
| Parent directories | Not searched since Vitest 5: from a subdirectory, pass the config explicitly and scope test discovery with `--dir` | ✅[^mig] |
| `vitest.config` next to `vite.config` | The `vitest.config` has the higher priority and overrides `vite.config`: all options in the `vite.config` are ignored | ✅[^config] |
| Keeping the `vite.config` | `export default mergeConfig(viteConfig, defineConfig({ test: { … } }))`, both helpers from `vitest/config` | ✅[^config] |
| Where Vitest's options go | Under the `test` property; `defineConfig` comes from `vitest/config` when you are not using Vite | ✅[^config] |
| Where Vite's options go | Options such as `define` and `resolve.alias` on the top level of the config, not within `test` | ✅[^config] |
| Tests-only settings in `vite.config` | Test `process.env.VITEST`, or the `mode`, which is `test` unless `--mode` overrides it; in the lab `import.meta.env.MODE` was `test` | ✅[^config] ✅[^lab] |
| Test file names | Must contain `.test.` or `.spec.`, by default | ✅[^guide] |
| Watch or run | `vitest` starts in watch mode in a development environment and in run mode in CI, continuous integration (`process.env.CI` present); `vitest watch` and `vitest run` choose explicitly | ✅[^features] |

### Options a project sets first
| Option | Type | Default (Vitest 5.1.2) | Effect |
|---|---|---|---|
| `pool` | `'threads' \| 'forks' \| 'vmThreads' \| 'vmForks'` ✅[^pool] | `'forks'`; command-line interface (CLI) `--pool=threads` ✅[^pool] | How test files run in parallel: `forks` and `vmForks` in child processes, `threads` and `vmThreads` in worker threads, the `vm*` pools inside a VM (virtual machine) context ✅[^pool][^parallelism] |
| `isolate` | `boolean` ✅[^isolate] | `true`; CLI `--no-isolate` or `--isolate=false` ✅[^isolate]; the lab's `configDefaults` printed `isolate true` ✅[^lab] | Each test file runs in an isolated environment; no effect on `vmThreads` and `vmForks` ✅[^isolate][^perf] |
| `maxWorkers` | `number \| string` ✅[^maxworkers] | With `watch` disabled, all available parallelism minus one core for the main thread; with `watch` enabled, half of it; minimum 1 in both ✅[^maxworkers] | Maximum concurrency of test workers; a percentage string such as `"50%"` is a share of `os.availableParallelism` ✅[^maxworkers] |
| `environment` | `node`, `jsdom`, `happy-dom`, `edge-runtime`, or a custom environment ✅[^env] | `node` ✅[^env]; the lab's `configDefaults` printed `environment node` ✅[^lab] | The globals for every test file of the project; `// @vitest-environment <name>` sets one file ✅[^env] |
| `clearMocks` | — | `true` since Vitest 5.0 ✅[^mig] | `vi.clearAllMocks()` before every test: recorded history cleared, implementations kept ✅[^mig] |
| `projects` | Inline project configs, config files, directories, or globs such as `packages/*` ✅[^projects] | Not set: the root config is not a project unless the configuration names it ✅[^projects] | Several project configurations in one Vitest process; formerly `workspace`, deprecated since 3.2 and functionally the same ✅[^projects] |
| `extends` (in an inline project) | `boolean`, or a path to a config file ✅[^shared] | `true` since Vitest 5.0 ✅[^projects] | The project inherits the root config; `false` inherits nothing ✅[^projects] |
| `sharedViteServer` | `boolean` ✅[^shared] | `true`; CLI `--sharedViteServer=false` ✅[^shared] | Inline projects that don't modify the Vite config reuse the declaring config's Vite server, so shared files are transformed once ✅[^mig] |
| `coverage.enabled` | `boolean` ✅[^cov-config] | `false` ✅[^cov-config] | Enables coverage collection ✅[^cov-config] |
| `coverage.provider` | `'v8' \| 'istanbul' \| 'custom'` ✅[^cov-config] | `'v8'` ✅[^cov-config] | `v8` collects coverage at runtime through `node:inspector` and runs source files as-is; `istanbul` transforms the source to add instrumentation and works on any JavaScript runtime ✅[^coverage] |
| `coverage.include` | `string[]` ✅[^cov-config] | Files imported during the run ✅[^coverage] | Uncovered files appear in the report only when this names a pattern that picks your source files ✅[^coverage] |
| `coverage.reportsDirectory` | `string` ✅[^cov-config] | `'./coverage'` ✅[^cov-config] | — |
| `coverage.reporter` | `string \| string[] \| [string, {}][]` ✅[^cov-config] | `['text', 'html', 'clover', 'json']` ✅[^cov-config] | The coverage reporters to use ✅[^cov-config] |
| `coverage.thresholds` | `number` for each metric, such as `coverage.thresholds.lines` ✅[^cov-config] | — | A positive value is the minimum percentage (`lines: 90` means 90% of lines covered); a negative value is the maximum number of uncovered items (`lines: -10` allows at most 10 uncovered lines) ✅[^cov-config] |
| `fsModuleCache` | `boolean` ✅[^fscache] | `true` ✅[^fscache] | Persists transformed modules on disk, so reruns and separate Vitest processes reuse them; stable in Vitest 5, previously `experimental.fsModuleCache` ✅[^blog]. One cache directory serves every project, and for now it does not affect the browser ✅[^fscache] |
| `fsModuleCachePath` | — | `node_modules` at the workspace root ✅[^fscache] | Moves the cache directory ✅[^fscache] |
| `browser.enabled` | — | — | `true` activates browser mode, with a provider and at least one browser instance ✅[^browser] |
| `browser.provider` | `preview`, `playwright` or `webdriverio` ✅[^browser] | See the open conflict in Lookup notes | Runs the tests in a browser; CI and headless mode need `playwright` or `webdriverio` ✅[^browser] |
| `api` (browser mode) | — | `23315` ✅[^browser] | The port browser mode is served on, away from the dev server ✅[^browser] |

### When an inline project shares the Vite server
| What the project sets | Shares the declaring config's server? |
|---|---|
| Nothing that modifies the Vite config | Yes ✅[^mig] |
| Vite-level options that change the server (`plugins`, `resolve` and so on) | No, it gets its own ✅[^shared] |
| An `extends` that doesn't point to the declaring config | No ✅[^shared] |
| `alias`, `browser`, `css`, `deps.moduleDirectories`, `deps.optimizer`, `mode` or `root` | No ✅[^shared] |
| `env`, `setupFiles`, `server.deps` or `environment` | Yes: each project keeps its own module resolution rules, module runner and module instances ✅[^shared] |

### What a project inherits from the root config
| Root setting or project kind | Inherited? |
|---|---|
| An inline project (`extends` defaults to `true`) | Yes, the root config ✅[^projects] |
| Arrays such as `setupFiles` | Concatenated with the project's own ✅[^projects] |
| `name`, `projects` | Never ✅[^projects] |
| The root `globalSetup` | No: it already runs once per run ✅[^projects] |
| `tags` | The project's own replace the inherited ones ✅[^projects] |
| A project referenced as a config file or a directory | Nothing ✅[^projects] |
| The root config itself | Not a project unless named; it influences only global options such as reporters and coverage ✅[^projects] |

## Lookup notes
- Every project needs a unique name, otherwise Vitest throws; `coverage`, `reporters`, `resolveSnapshotPath` and `attachmentsDir` are not allowed in a project config ✅[^projects].
- To see which projects share a server, run `DEBUG=vitest:projects vitest`; the projects guide's sample log has lines such as `vitest:projects inline project "unit" shares the Vite server of <root>/vitest.config.ts` and `vitest:projects creating a Vite server for project "pkg-a"` ✅[^projects].
- What an inline project inherits: the Vitest 5 announcement and the migration guide say all root options ✅[^blog][^mig]; the projects guide, the more specific Rank 1 page, lists the exceptions in the table above, which govern.
- With coverage options in dot notation on the command line, pass `--coverage.enabled`, not a single `--coverage` ✅[^cov-config].
- `istanbul` is not more accurate than `v8` in Vitest: since v3.2.0, Vitest remaps V8 coverage through the AST (abstract syntax tree) and produces reports identical to Istanbul's. `istanbul` runs slower and uses more memory, though it can be faster when instrumentation is limited to specific files, while `v8` can be slower when loading lots of different modules. Keep `v8` unless the runtime is not V8, such as Firefox or Bun ✅[^coverage].
- ⚖️ open conflict, `browser.provider`: the browser guide says Vitest always requires a provider to be defined ✅[^browser]; the same page says that with a browser name and no `browser.provider`, Vitest will try to run the browser using `preview` by default ✅[^browser]. No other Rank 1 page settles it, so set `browser.provider` explicitly, which satisfies both readings.
- The `pool` default does not appear in Vitest's exported `configDefaults`: the lab's `defaults.test.js` printed `configDefaults.pool undefined` ✅[^lab]; read it from the pool reference ✅[^pool].

## Takeaways
- Keep Vite options (`define`, `resolve.alias`, `plugins`) on the top level and only runner options under `test`. [rule-candidate]
- In a `vitest.config`, merge the `vite.config` with `mergeConfig`, or the app's plugins and aliases stop applying to tests. [rule-candidate]
- Set `coverage.include` to your source pattern so untested files show up in the report. [rule-candidate]
- Set `browser.provider` explicitly, and use `playwright` or `webdriverio` in CI.
- Give every project a unique `name`, and check sharing with `DEBUG=vitest:projects` when a project is slow to start.

## Verification status
- Verified: 88 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]
- [Getting Started](https://vitest.dev/guide/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: test file names. [^guide]
- [Migration Guide](https://vitest.dev/guide/migration) — Vitest project, 2026 (v5.1.2 docs). Rank 1. Backs: Scope, parent directories, `clearMocks`, `sharedViteServer`, server sharing, inheritance note. [^mig]
- [Configuring Vitest](https://vitest.dev/config/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Summary, config lookup and merge. [^config]
- [Features](https://vitest.dev/guide/features) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: watch and run modes. [^features]
- [Test Projects](https://vitest.dev/guide/projects) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Scope, `projects`, `extends`, inheritance, unique names, disallowed options, the debug log. [^projects]
- [Test Environment](https://vitest.dev/guide/environment) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Summary, `environment`. [^env]
- [Coverage](https://vitest.dev/guide/coverage) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: providers, `coverage.include`, the accuracy note. [^coverage]
- [Browser Mode](https://vitest.dev/guide/browser/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Summary, `browser.*`, `api` port, the provider conflict. [^browser]
- [pool](https://vitest.dev/config/pool) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Summary, `pool`. [^pool]
- [coverage](https://vitest.dev/config/coverage) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Summary, coverage options, thresholds, dot notation. [^cov-config]
- [maxWorkers (docs/config/maxworkers.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/maxworkers.md) — Vitest project, tag v5.1.2. Rank 1. Backs: `maxWorkers`. [^maxworkers]
- [isolate (docs/config/isolate.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/isolate.md) — Vitest project, tag v5.1.2. Rank 1. Backs: Summary, `isolate`. [^isolate]
- [Parallelism (docs/guide/parallelism.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/parallelism.md) — Vitest project, tag v5.1.2. Rank 1. Backs: `pool` effect. [^parallelism]
- [Vitest 5.0 is out!](https://vitest.dev/blog/vitest-5) — Vitest project, 2026-09-03. Rank 1. Backs: Scope, `fsModuleCache`, inheritance note. [^blog]
- [Improving Performance](https://vitest.dev/guide/improving-performance) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: `isolate` per pool. [^perf]
- [sharedViteServer](https://vitest.dev/config/sharedviteserver) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: `sharedViteServer`, `extends` type, server sharing. [^shared]
- [fsModuleCache (docs/config/fsmodulecache.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/fsmodulecache.md) — Vitest project, tag v5.1.2. Rank 1. Backs: Summary, `fsModuleCache`, `fsModuleCachePath`. [^fscache]
- `vite/vitest/vitest-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/vitest/how-vitest-runs-tests.md` — what these options change at run time: workers, isolation, environments, mocks.
- `vite/vitest/vitest-deep-dive.md` — the full narrative and the Vitest 4 to 5 changes.
- `vite/configuration/config-loading-and-modes.md` — how Vite loads `vite.config` and what a mode is.
- `vite/configuration/shared-and-resolve-options.md` — `define`, `resolve.alias` and the other top-level Vite options.
- `vite/vitest/index.md` — the subtopic index.
