---
schema: deep-dive/v1
topic: vite/vitest
status: draft
applies-to: ["Vitest 5.1.2", "Vite >= 6.4.0 (peer dependency)", "Node.js >= 22.12.0", "vitest.dev docs read 2026-12-16"]
last-updated: 2026-12-16
synthesized-into: []
tags: [vitest, vite, testing, test-runner, pools, isolation, mocking, coverage, browser-mode, projects]
ranked-sources: true
---

# Vitest 5 overview: the test runner that reuses Vite

## Summary
**TL;DR:** Vitest is a testing framework powered by Vite: it reads your Vite config and runs your test files through the same transform pipeline and plugins as your app ✅[^why][^guide]. Test files run in parallel workers, by default each in a separate child process (the `forks` pool) ✅[^parallelism]. Vitest 5 (current 5.1.2) needs Vite >= 6.4.0 and Node.js >= 22.12.0, and it changes several defaults: `clearMocks` and a project's `extends` are now `true`, inline projects that don't change the Vite config share the declaring config's Vite server, and a nested `vi.mock` now throws; §1, §3 and §5 cite each one.
**Use this when:** setting up or reviewing a Vitest config next to a `vite.config`; choosing a pool, an environment or browser mode; writing module mocks; reading coverage numbers; upgrading from Vitest 4 to 5; diagnosing a slow or flaky Vitest suite.
**Depth:** an overview, not every option. It covers how the config file is found and merged, the four pools and isolation, worker counts, test environments, browser mode, projects and the shared Vite server, `vi.mock` hoisting and factories, spies and fake timers, the two coverage providers, the file-system module cache, the main Vitest 4 to 5 changes, a defaults table, common errors, six misconceptions, and the conflicts between Vitest's own pages.

## 1. Mental model

**Problem and thesis.** Test files use the same TypeScript, JSX and aliased imports as the app, so a runner first has to transform them. Vitest uses the Vite dev server to transform files during testing, so the runner itself does not deal with transforming source files; it uses the same configuration as your app (through `vite.config.js`), shares one transformation pipeline across dev, build and test, and is extended with the same plugin API as Vite ✅[^why]. It reads `vite.config.*` by default, so existing Vite plugins and configuration work out of the box, and a dedicated `vitest.config.*` may hold test-specific settings ✅[^guide].

**Analogy.** Vite is a kitchen that prepares dishes (modules) for the dining room (the dev server) and for take-away (the build). Vitest is a food inspector who works inside that same kitchen: it tastes dishes made with the same recipes and tools (config, transformers, resolvers, plugins) instead of cooking its own copies. A new recipe in the kitchen (a plugin, an alias) is what the inspector tastes next.

**Concrete artifact.** One `vitest.config.js` that merges the app's `vite.config` and adds a `test` block (§4.1) is the whole setup: the app's options apply to the tests, and the `test` block holds the runner's options.

**Scope.** Vitest 5.0 was announced on September 3, 2026, and Vitest 5 requires Vite >= 6.4.0 and Node.js >= 22.12.0 ✅[^blog]. Vite is no longer a direct dependency of `vitest` but a required peer dependency, so Vitest uses the Vite version installed in your project ✅[^mig]. Out of scope: every config option, reporters, snapshots, benchmarking, type testing, the UI, and Vite itself (see Related).

## 2. Concept architecture

What Vitest takes from Vite: Vite's config, transformers, resolvers and plugins, so the tests use the same setup as the app ✅[^features]. The parts Vitest adds on top:

| Part | What it is |
|---|---|
| Config file | `vite.config.*` or `vitest.config.*`; Vitest's own options live under the `test` property, and `defineConfig` comes from `vitest/config` when you are not using Vite ✅[^config] |
| Test file | a file Vitest collects by its name (rule in §5.2) |
| Pool and worker | how test files run in parallel across workers; the four pools are in §3.3 |
| Isolation | each file gets its own environment, so one file's changes do not reach another (§3.3) |
| Test environment | the `environment` option: `node` (the default), `jsdom` and `happy-dom` (both emulate a browser by providing browser APIs), `edge-runtime` (emulates Vercel's edge-runtime); environments exist only when tests run in Node.js, and `browser` is not one ✅[^env] |
| Browser mode | runs tests in a browser through a provider: `preview`, `playwright` or `webdriverio` ✅[^browser] |
| Project | several project configurations in one Vitest process, for monorepos or for different configs such as `resolve.alias`, `plugins` or `test.browser`; formerly called `workspace`, which is deprecated since 3.2 and functionally the same ✅[^projects] |
| Coverage provider | native coverage via `v8`, or instrumented coverage via `istanbul` ✅[^features] |

**Analogy for the pool.** The pool is a set of checkout lanes: each lane (worker) serves one test file at a time, and the pool type decides whether a lane is a separate shop (a child process) or another till in the same shop (a worker thread).

**The `vi` helper and the mock family.** `vi.fn()` creates a spy on a function, or without one, and records every call's arguments, returns and instances. `vi.spyOn()` creates a spy on a method or getter/setter of an object and returns a mock function. `vi.mock(path)` substitutes every import of that path with another module. `vi.useFakeTimers()` wraps all further calls to timers (`setTimeout`, `setInterval`, `setImmediate`, their `clear*` functions, and `Date`) until `vi.useRealTimers()` is called, and is based on `@sinonjs/fake-timers` ✅[^vi].

## 3. How it works

### 3.1 Finding and merging the config

Without an explicit `--config`, Vitest looks for `vitest.config.{ts,mts,cts,js,mjs,cjs}` first and `vite.config.{ts,mts,cts,js,mjs,cjs}` second in the project root, and runs without a config if it finds neither. A `vitest.config.ts` has the higher priority and overrides `vite.config.ts`, so all options in the `vite.config` are ignored; a separate `vitest.config` can bring them back with `mergeConfig` from `vitest/config` (§4.1). Inside a `vite.config.ts`, `process.env.VITEST` or the `mode` property (set to `test` unless `--mode` overrides it) applies configuration to tests only ✅[^config].

Vitest 5 no longer searches parent directories for config files: from a subdirectory, pass the config explicitly and scope test discovery with `--dir` ✅[^mig].

### 3.2 Watch mode and run mode

`vitest` starts in watch mode by default in a development environment and in run mode in CI (when `process.env.CI` is present); `vitest watch` and `vitest run` choose the mode explicitly. When you change a source or test file, Vitest searches the module graph and reruns only the related tests, the way HMR works in Vite ✅[^features].

### 3.3 Pools, workers and isolation

**The four pools.** `threads` cannot use process APIs such as `process.chdir()`, changing `process.env.TZ` does not change a worker thread's time zone, and native libraries such as Prisma, bcrypt and canvas can segfault in multiple threads, for which the docs advise the `forks` pool. `forks` uses `child_process` instead of `worker_threads`: communication with the main process is slower than with `threads`, and process APIs are available. `vmThreads` runs tests in a VM context (a sandbox) inside a threads pool: faster, but the VM module is unstable with ESM code and tests leak memory, so workers restart when they exceed `vmMemoryLimit`. `vmForks` is the same with `child_process`, with the same pitfalls, and recycles a worker more cheaply because only the child process has to exit ✅[^pool].

**Isolation per pool.** By default every test file runs in an isolated environment: a separate Worker in `threads`, a separate forked child process in `forks`, and a separate VM context in `vmThreads`, which still uses workers for parallelism ✅[^perf]. The `isolate` option has no effect on the `vmThreads` and `vmForks` pools ✅[^isolate].

**Worker count.** `maxWorkers` sets the maximum concurrency of test workers, as a number or as a percentage string such as `"50%"` of the machine's available parallelism, which Vitest reads from `os.availableParallelism` ✅[^maxworkers].

**The Vite server in the main thread.** The performance guide says Vitest runs only a single Vite server in its main thread and uses the other threads to run test files, so on a machine with many CPUs the main thread can become a bottleneck: on 32 CPUs it serves 31 test threads. Test sharding spreads that load over several Vite servers ✅[^perf]. With several projects, that single server is the one they share; a project that cannot share gets a Vite server of its own (§3.7, §4.6).

### 3.4 Test environments

The `environment` option applies to every test file of the project, and a control comment such as `// @vitest-environment jsdom` sets the environment for one file. A custom environment names a `viteEnvironment` (`ssr`, `client` or a custom Vite environment name), which decides the Vite environment that processes the file ✅[^env]. Package resolution follows that split: `resolve.conditions` applies to browser mode, `jsdom` and `happy-dom`, and `ssr.resolve.conditions` to the `node` environment, the default, which by itself uses only the `import` and `default` conditions ✅[^errors].

### 3.5 Module mocking

1. **Hoisting.** The call to `vi.mock` is hoisted, so it runs before all imports wherever it is written. To hoist it, Vitest statically analyzes the file, so a `vi` not imported directly from `vitest` (for example, from a utility file) cannot be used. If Vite's module runner is disabled, `vi.mock` and `vi.hoisted` are not hoisted ✅[^vi].
2. **The factory** cannot use variables defined outside it, except those of a `vi.hoisted` call declared before the `vi.mock`; `vi.doMock` works the same way without hoisting but mocks only subsequent imports. Vitest calls the factory once and caches its result for later imports until `vi.unmock` or `vi.doUnmock`, and unlike in Jest the factory can be asynchronous. With no factory, Vitest looks for a file of the same name in a `__mocks__` folder; with neither, it imports the original module and auto-mocks all its exports ✅[^vi].
3. **Limits.** Vitest does not mock modules imported with `require()`, nor modules imported inside a setup file, because they are cached by the time a test file runs ✅[^vi]. A module mock replaces external access only: if the original module calls a mocked function internally, it still calls its own function ✅[^mocking].
4. **Between tests.** In Vitest 5, `clearMocks` defaults to `true`: Vitest calls `vi.clearAllMocks()` before every test, clearing every mock's recorded history and leaving the implementations intact ✅[^mig].

### 3.6 Coverage

`v8`, the default, collects coverage at runtime by instructing V8 through `node:inspector` (the Chrome DevTools Protocol in browsers) and runs source files as-is. Since v3.2.0, Vitest remaps V8 coverage through the AST, which produces coverage reports identical to Istanbul's. `istanbul` works on any JavaScript runtime because it transforms the source code to add instrumentation; its execution is slower and uses more memory than V8, though it can be faster in some cases because instrumentation can be limited to specific files, while V8 can be slower when loading lots of different modules. By default the report shows only files imported during the run; uncovered files appear only when `coverage.include` names a pattern that picks your source files ✅[^coverage].

### 3.7 Projects and the shared Vite server

1. The root `vitest.config` is not a project unless the configuration names it, so it only influences global options such as reporters and coverage. A project defined inline inherits the root config, because `extends` is enabled by default since Vitest 5.0. The merge concatenates arrays such as `setupFiles`; `name` and `projects` are never inherited; the root `globalSetup` is not inherited, since it already runs once per run; a project's own `tags` replace the inherited ones. A project referenced as a config file or a directory inherits nothing from the root config ✅[^projects].
2. Inline projects that don't modify the Vite config reuse the Vite server of the config that declares them, so shared files are transformed once; the `sharedViteServer` option, enabled by default, controls this ✅[^mig]. A project still gets its own server when it sets Vite-level options that change the server (`plugins`, `resolve` and so on), when its `extends` doesn't point to the declaring config, or when it sets `alias`, `browser`, `css`, `deps.moduleDirectories`, `deps.optimizer`, `mode` or `root`. `env`, `setupFiles`, `server.deps` and `environment` don't prevent sharing: each project keeps its own module resolution rules, module runner and module instances ✅[^shared].
3. **File-system module cache.** `fsModuleCache` (stable in Vitest 5, previously `experimental.fsModuleCache`) persists transformed modules on disk, so reruns and separate Vitest processes reuse them ✅[^blog]. It defaults to `true`, one cache directory in `node_modules` at the workspace root is shared by every project, and for now it does not affect the browser ✅[^fscache].

### 3.8 Browser mode

Setting `browser.enabled` to `true` in the Vitest config activates browser mode, with a provider and at least one browser instance. Vitest serves it on port 23315, away from the dev server, and the `api` option changes the port. Browser mode serves modules as native ESM, whose module namespace object is sealed, so `vi.spyOn` on an imported module throws; `vi.mock(path, { spy: true })` spies on every export instead ✅[^browser].

## 4. Worked examples

### 4.1 Keep the Vite config and add test options

A `vitest.config.js` would otherwise hide `vite.config`, so it merges it ✅[^config]:

```js
import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(viteConfig, defineConfig({
  test: {
    exclude: ['packages/template/*'],
  },
}))
```

### 4.2 One file in a DOM environment

The rest of the project stays on `node`; this file gets `jsdom`, so `window` is defined ✅[^env]:

```ts
// @vitest-environment jsdom

import { expect, test } from 'vitest'

test('test', () => {
  expect(typeof window).not.toBe('undefined')
})
```

### 4.3 A module mock that needs a variable

The factory may not read outer variables, so the mock function is created in `vi.hoisted`, declared before `vi.mock` ✅[^vi]:

```ts
import { namedExport } from './path/to/module.js'

const mocks = vi.hoisted(() => {
  return {
    namedExport: vi.fn(),
  }
})

vi.mock('./path/to/module.js', () => {
  return {
    namedExport: mocks.namedExport,
  }
})

vi.mocked(namedExport).mockReturnValue(100)

expect(namedExport()).toBe(100)
expect(namedExport).toBe(mocks.namedExport)
```

### 4.4 A nested `vi.mock` in Vitest 5

`describe('calculator', () => { vi.mock('./calculator') })` only logged a warning before Vitest 5.0. Vitest 5.0 throws and reports `1 call in "calculator.test.ts" was defined outside of the module's top level scope`, naming `vi.mock("./calculator") at calculator.test.ts:2:3`; the fix is to move the call to the top level of the file ✅[^mig].

### 4.5 Two inline projects

The `unit` project inherits the root's React plugin and `pool: 'threads'`; the `integration` project sets `extends: false` and inherits nothing ✅[^projects]:

```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    pool: 'threads',
    projects: [
      { test: { name: 'unit', include: ['**/*.unit.test.ts'] } },
      { extends: false, test: { name: 'integration', include: ['**/*.integration.test.ts'] } },
    ],
  },
})
```

### 4.6 Seeing which projects share a Vite server

Running `DEBUG=vitest:projects vitest` logs how every project was resolved, including whether a project creates its own Vite server or shares one. The projects guide's sample output, for a root config with an inline `unit` project, an `e2e` project and a `packages/*` glob ✅[^projects]:

```text
vitest:projects resolving 3 project definitions declared by <root>/vitest.config.ts
vitest:projects projects glob "packages/*" matched 2 paths
vitest:projects inline project "unit" shares the Vite server of <root>/vitest.config.ts
vitest:projects project "e2e" is dropped by the --project filter: unit
vitest:projects resolved projects: "unit", "pkg-a", "pkg-b"
vitest:projects creating a Vite server for project "pkg-a"
```

### 4.7 Sharding and the module cache, in numbers

`--shard` splits test files, not test cases: with 1000 test files, `--shard=1/4` runs 250 of them, however many tests each file holds; each machine runs with `--reporter=blob`, and the results collected from `.vitest/blob/` are merged with `--merge-reports`. In the same guide, rerunning one test file whose module graph has more than 900 modules took 8.75 s on the first run and 5.90 s on the second, with the file-system cache ✅[^perf].

## 5. Reference & invariants

### 5.1 Defaults

| Option | Default (Vitest 5.1.2) |
|---|---|
| `pool` | `'forks'`, out of `'threads' \| 'forks' \| 'vmThreads' \| 'vmForks'`; CLI `--pool=threads` ✅[^pool] |
| `isolate` | `true`; CLI `--no-isolate` or `--isolate=false` ✅[^isolate] |
| `maxWorkers` | with `watch` disabled, all available parallelism minus one core for the main thread; with `watch` enabled, half of it; minimum 1 in both ✅[^maxworkers] |
| `environment` | `node` ✅[^env] |
| `coverage.enabled`, `coverage.provider` | `false`; `'v8'` (out of `'v8' \| 'istanbul' \| 'custom'`); `coverage.reportsDirectory` is `'./coverage'` and `coverage.reporter` is `['text', 'html', 'clover', 'json']` ✅[^cov-config] |
| `clearMocks` | `true` since 5.0 ✅[^mig] |
| `extends` (inline project) | `true` since 5.0 ✅[^projects] |
| `sharedViteServer` | `true`; CLI `--sharedViteServer=false` ✅[^shared] |

### 5.2 Rules

- By default, test files must contain `.test.` or `.spec.` in their file name ✅[^guide].
- Vite options such as `define` and `resolve.alias` should be defined on the top level of the config, not within the `test` property ✅[^config].
- `vi.mock`, `vi.unmock` and `vi.hoisted` belong at the top level of a test file: called inside a function, block or `describe`/`test` callback, they make Vitest 5.0 throw, while `vi.doMock` and `vi.doUnmock` are not hoisted and may still be called anywhere ✅[^mig].
- Use `vi.mock` with `vi` imported from `vitest`, or enable the `globals` option. `toFake` and `toNotFake` cannot be specified together, and `vi.useFakeTimers()` does not mock `process.nextTick` or `queueMicrotask` unless `toFake` names them. Mocking `nextTick` is not supported in the `forks` pool, because Node.js uses `process.nextTick` inside `node:child_process` and hangs ✅[^vi].
- All projects must have unique names, otherwise Vitest throws; `coverage`, `reporters`, `resolveSnapshotPath` and `attachmentsDir` are not allowed in a project config ✅[^projects].
- A positive coverage threshold is the minimum percentage required (`lines: 90` means 90% of lines covered); a negative one is the maximum number of uncovered items (`lines: -10` allows at most 10 uncovered lines). With coverage options in dot notation on the CLI, specify `--coverage.enabled`, not a single `--coverage` ✅[^cov-config].
- To run browser tests in CI you need the `playwright` or `webdriverio` provider, and headless mode needs one of them too ✅[^browser].

### 5.3 Other Vitest 5 changes

- Un-awaited asynchronous assertions such as `resolves`, `rejects` and `toMatchFileSnapshot` now fail the test; before, Vitest awaited them at the end of the test and only printed a warning ✅[^blog].
- From the migration guide: the `json` and `junit` reporters write to files under `.vitest/` by default instead of stdout; `VITEST_POOL_ID` and `VITEST_WORKER_ID` now start at 1 instead of 0; `test.sequential`, `describe.sequential` and the `sequential` option are removed in favour of `concurrent: false`; the `vitest/coverage` and `vitest/reporters` entry points are removed in favour of `vitest/node`, and `vitest/environments` and `vitest/snapshot` in favour of `vitest/runtime`; the `@vitest/browser-webdriverio` provider moved to the vitest-community organization ✅[^mig].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

**"A `vitest.config` adds to my `vite.config`."** False. A `vitest.config.ts` has the higher priority and overrides `vite.config.ts`; the harm, as the page states it, is that all options in the `vite.config` are ignored ✅[^config]. Instead, merge the Vite config into the Vitest one with `mergeConfig` (§4.1), or put the `test` block in the `vite.config` itself (§2).

**"`vi.mock` runs where I write it."** False. `vi.mock`, `vi.unmock` and `vi.hoisted` are hoisted to the top of the file and run before any surrounding code; the harm is that a call written inside a `describe` or a test does not execute where it is written, and since Vitest 5.0 such a call throws ✅[^mig]. Instead, write these calls at the top level, and use `vi.doMock` when a mock must apply only to later imports (§3.5).

**"Mocking a module also replaces the calls inside that module."** False. A module mock covers external access only, and a function of the module that calls a mocked sibling still calls the original ✅[^mocking]. The harm, in one report: a spy on `printItem` did not catch the call made by `printEmptyItem` in the same file, so the original ran and the test threw `Error: The item cannot be empty.`; a Vitest maintainer answered that it is not possible, and the asker fixed it by moving code into other files ✅[^disc-5108].

**"`jsdom` or `happy-dom` is a real browser."** False. Both emulate a browser by providing browser APIs, and `happy-dom` lacks some APIs ✅[^env]. One author calls JSDOM a polyfill library for Node.js, not an environment or runtime; the harm he reports is that it polyfills even APIs Node.js already has (`fetch`, `Event`, `MessageChannel`), so code that works in a browser can throw in tests, such as `TypeError [ERR_INVALID_ARG_TYPE]: The "event" argument must be an instance of Event. Received an instance of Event`; instead, he says UI components rendered in the browser should be tested in a real browser, with tools like Playwright and Vitest ✅[^epicweb]. In Vitest, that is browser mode (§3.8).

**"Istanbul coverage is more accurate than V8 in Vitest."** Outdated. Since v3.2.0, Vitest's V8 coverage is remapped through the AST and produces reports identical to Istanbul's, which is specific to Vitest and does not apply to other test runners. The harm of switching for accuracy: Istanbul transforms the source before running, and its execution is slower and uses more memory than V8, though in some cases it is faster because its instrumentation can be limited to specific files. Instead, keep `v8` unless the runtime does not use V8, such as Firefox or Bun, where V8 coverage does not work ✅[^coverage].

**"Turning off isolation is always safe."** False. The performance guide offers `isolate: false` for projects that don't rely on side effects and properly clean up their state, and its `vitest doctor` runs the suite under alternative configurations and reports whether the tests pass with `isolate: false` ✅[^perf]. One report shows that with `isolate: false`, a `vi.mock` declared in one test file is seen by another test file when both import a shared module, on Vitest 4.1.11 and 5.0.0 with the default `forks` pool and `maxWorkers: 1`; the harm was a unit test reporting green while issuing real database calls, and the Vitest 5 default `clearMocks: true` did not help. A member of the Vitest team replied that module mocking affects module initialisation and does not redefine the exports of a module already loaded. A commenter quoted a docs recipe: a test file is safe to de-isolate only when it does not mutate module-level state, call `vi.stubGlobal` or `vi.stubEnv`, monkey-patch prototypes, register listeners on `process` or other long-lived emitters, or depend on a fresh module instance for `vi.mock` factories ✅[^issue-11152]. Instead, check the suite with `vitest doctor` before turning isolation off, and keep isolation for the files that fail that recipe.

### 6.2 Pool and speed trade-offs

- `forks`, the default, is better for compatibility issues (hanging processes, segfaults) but may be slightly slower than `threads` in larger projects. A DOM environment is expensive: `jsdom` costs roughly 200-500 ms per import and `happy-dom` roughly 90-200 ms, paid for every test file under an isolating pool. The guide prefers `isolate: false` with `threads` when the tests tolerate shared state, and `vmThreads` when every file needs a fresh window and the per-file environment cost dominates the run ✅[^perf].
- In the vm pools, errors thrown by native modules such as `fs` reference a different `Error` constructor than the test code's, objects created by Node.js APIs or the test environment fail `toStrictEqual` against the same literal, and ES modules imported in the sandbox stay cached, which leaks memory with many test files; the Vitest team says it cannot fix these issues on its side ✅[^pool]. On large test suites that recycle workers regularly, the pool reference says to prefer `vmForks` over `vmThreads` ✅[^pool]; that condition (worker recycling) differs from the performance guide's condition for `vmThreads` (per-file environment cost), so both hold in their own case.
- Setting `fileParallelism` to `false` runs files one at a time, for example when tests share a database that can't handle concurrent access ✅[^parallelism].

### 6.3 Common errors

- **`Failed to Terminate Worker`.** Can happen when Node.js's `fetch` is used with `pool: 'threads'`; the default `forks` does not have this issue, and switching back to `forks` or to `vmForks` resolves it ✅[^errors].
- **Time zone ignored.** Setting `process.env.TZ` in a setup file or a test, or `TZ` via `env`, has no effect on `Date` in `threads` and `vmThreads`, because Node.js applies `TZ` only when the main thread sets it ✅[^errors].
- **`require()` bypasses Vitest.** `require()` calls leave the module runner, so Vite plugins, aliases, transforms and module mocks do not apply to required files, and importing and requiring the same file can evaluate it twice, which can break singleton state, object identity or `instanceof` checks ✅[^errors].

### 6.4 Conflicts between sources

- **Threads or processes by default.** The Why page says Vitest "uses Worker threads to run as much as possible in parallel" ✅[^why]. The pool reference (Rank 1) settles it: the default pool is `forks` (§5.1), which runs each file in a child process (§3.3). The Why page's sentence holds only with `pool: 'threads'` or `'vmThreads'`; the core sections follow the pool reference.
- **Browser provider.** ⚖️ open conflict. The browser guide says Vitest always requires a provider to be defined ✅[^browser]; the same page says that with a browser name and no `browser.provider`, Vitest runs the browser using `preview` by default ✅[^browser]. Both are Rank 1, on one page, and no other Rank 1 page settles it. Setting `browser.provider` explicitly satisfies both readings.
- **How many Vite servers a run uses.** The performance guide says Vitest runs only a single Vite server in its main thread (§3.3). The `sharedViteServer` page, the projects guide and the migration guide, all Rank 1 and more specific, say a project that changes the Vite config gets its own server (§3.7), and the projects guide's debug log shows one being created (§4.6). The core sections follow the `sharedViteServer` page; the single-server statement holds when every project shares the declaring config's server.
- **What an inline project inherits.** The Vitest 5 announcement and the migration guide say inline projects inherit all root options; the projects guide, also Rank 1 and more specific, lists the exceptions given in §3.7, which the core sections follow.
- **When a project shares the Vite server.** The announcement gives one condition (the project doesn't change the Vite config); the `sharedViteServer` page adds the `extends` and test-option conditions in §3.7, which the core sections follow.
- **When `vi.mock` is hoisted.** The mocking guide says a `vi.mock` call is always executed before all imports; the `vi` reference adds that it is not hoisted when Vite's module runner is disabled (§3.5), which the core sections follow.
- **`fsModuleCache` and the browser.** The announcement and the performance guide describe the cache without limits; its config page says it does not affect the browser (§3.7).
- **Which export conditions `jsdom` uses.** One author says browser-like environments use the `browser` export condition for all the dependencies imported in tests ✅[^epicweb]. That page is Rank 6; Vitest's common-errors page (Rank 1) says `jsdom` and `happy-dom` use Vite's client `resolve.conditions` (§3.4), so the core sections follow it.

## References

- [Why Vitest](https://vitest.dev/guide/why) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: §1 thesis, the "Worker threads" sentence (§6.4). [^why]
- [Getting Started](https://vitest.dev/guide/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: `vite.config` read by default, test file names. [^guide]
- [Migration Guide](https://vitest.dev/guide/migration) — Vitest project, 2026 (v5.1.2 docs). Rank 1. Backs: Vitest 4 to 5 changes, peer dependency, `clearMocks`, `sharedViteServer`, nested `vi.mock` error. [^mig]
- [Configuring Vitest](https://vitest.dev/config/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: config lookup and precedence, `mergeConfig`, `test` property, top-level Vite options. [^config]
- [Features](https://vitest.dev/guide/features) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: what Vitest takes from Vite, watch and run modes, coverage kinds. [^features]
- [Test Projects](https://vitest.dev/guide/projects) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: projects, `workspace`, inheritance, unique names, disallowed options. [^projects]
- [Test Environment](https://vitest.dev/guide/environment) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: environments, control comments, `viteEnvironment`. [^env]
- [Mocking](https://vitest.dev/guide/mocking) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: mocks cover external access only. [^mocking]
- [Coverage](https://vitest.dev/guide/coverage) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: v8 and istanbul mechanics and trade-offs, identical reports since v3.2.0, `coverage.include`. [^coverage]
- [Browser Mode](https://vitest.dev/guide/browser/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: providers, `browser.enabled`, port, CI and headless, the `vi.spyOn` limit. [^browser]
- [pool](https://vitest.dev/config/pool) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: the four pools, default `forks`, vm pool pitfalls. [^pool]
- [coverage](https://vitest.dev/config/coverage) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: coverage defaults, thresholds, the dot-notation rule. [^cov-config]
- [vi (docs/api/vi.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/api/vi.md) — Vitest project, tag v5.1.2. Rank 1. Backs: `vi.fn`, `vi.spyOn`, `vi.mock` hoisting and factory rules, fake timers. [^vi]
- [maxWorkers (docs/config/maxworkers.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/maxworkers.md) — Vitest project, tag v5.1.2. Rank 1. Backs: worker count and its defaults. [^maxworkers]
- [isolate (docs/config/isolate.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/isolate.md) — Vitest project, tag v5.1.2. Rank 1. Backs: `isolate` default, no effect on vm pools. [^isolate]
- [Parallelism (docs/guide/parallelism.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/parallelism.md) — Vitest project, tag v5.1.2. Rank 1. Backs: pools to processes or threads, `fileParallelism`. [^parallelism]
- [Vitest 5.0 is out!](https://vitest.dev/blog/vitest-5) — Vitest project, 2026-09-03. Rank 1. Backs: release date, requirements, `fsModuleCache`, un-awaited assertions. [^blog]
- [Improving Performance](https://vitest.dev/guide/improving-performance) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: isolation per pool, `isolate: false`, `vitest doctor`, DOM cost, sharding, cache measurement, main-thread bottleneck. [^perf]
- [sharedViteServer](https://vitest.dev/config/sharedviteserver) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: when a project shares or gets its own Vite server. [^shared]
- [fsModuleCache (docs/config/fsmodulecache.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/fsmodulecache.md) — Vitest project, tag v5.1.2. Rank 1. Backs: cache default, location, browser limit. [^fscache]
- [Common Errors](https://vitest.dev/guide/common-errors) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: §6.3, resolve conditions per environment. [^errors]
- [Under `isolate: false`, a test file that declares no `vi.mock` receives another file's mock (issue #11152)](https://github.com/vitest-dev/vitest/issues/11152) — vitest-dev/vitest issue, 2026. Rank 6. Backs: the isolation misconception. [^issue-11152]
- [Spy's implementation is not being mocked, for a function in the same module (discussion #5108)](https://github.com/vitest-dev/vitest/discussions/5108) — vitest-dev/vitest discussion, 2024. Rank 6. Backs: the same-module mocking misconception. [^disc-5108]
- [Why I Won't Use JSDOM](https://epicweb.dev/why-i-won-t-use-jsdom) — Epic Web Dev, 2025. Rank 6. Backs: the "jsdom is a browser" misconception, the `browser` condition claim. [^epicweb]

## Related

- `knowledge/vite/index.md` — the Vite topic.
- `knowledge/vite/vitest/index.md` — this subtopic.
- `knowledge/vite/configuration/index.md` — Vite configuration, which Vitest reads.
- `knowledge/vite/plugins/index.md` — the plugin API that Vitest shares with Vite.
- `knowledge/vite/environments-and-ssr/index.md` — Vite environments and the module runner behind `viteEnvironment`.
- `knowledge/vite/performance-and-troubleshooting/index.md` — Vite performance.
- `knowledge/js-runtime/node-test-runner.md` — Node.js's built-in test runner, for comparison.
- `knowledge/js-runtime/worker-thread-pools.md` — worker threads in Node.js, background for the `threads` pool.
- `knowledge/bun/testing/index.md` and `knowledge/deno/testing/index.md` — other runners, for comparison.
- `knowledge/nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md` — Vitest 5.1.2 used in a NestJS project.
