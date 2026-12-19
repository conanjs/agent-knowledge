---
schema: knowledge-doc/v1
type: concept
topic: vite/vitest
status: verified
applies-to: ["Vitest 5.1.2", "Vite >= 6.4.0 (peer dependency)", "Node.js >= 22.12.0", "vitest.dev docs read 2026-12-16", "vitest 5.1.2 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vitest, vite, testing, test-runner, pools, isolation, environments, mocking, hoisting]
derived-from: [vite/vitest/vitest-deep-dive.md]
ranked-sources: true
---

# How Vitest 5 runs tests on top of Vite

## Summary
**TL;DR:** Vitest reads your Vite config and runs test files through the same transform pipeline and plugins as your app ✅[^why][^guide]. A Vite server in Vitest's main thread transforms the files, and pool workers run them, by default each file in its own child process (the `forks` pool) ✅[^perf][^parallelism]. A `vi.mock` call is hoisted above the imports wherever it is written ✅[^vi]; in the lab, a `define` from `vite.config.js` reached the tests, a mock written below the imports was in place, and a test saw `isMainThread` true and `process.send` defined, so it ran in a child process ✅[^lab].
**Use this when:** you need to know what Vitest takes from your Vite config, where a test file actually runs, why a mock applies before the imports that precede it, or why tests pass in isolation and fail together.
**Not this doc:** the config file lookup and the options with their types and defaults → `vite/vitest/vitest-config-essentials.md`; the Vitest 4 to 5 changes and the full narrative → `vite/vitest/vitest-deep-dive.md`; Vite's module graph → `vite/dev-server/how-the-dev-server-serves-modules.md`.

## Problem
A test file uses the same TypeScript, JSX (JavaScript XML) and aliased imports as the app, so a test runner has to transform it first. A runner with its own transform setup is a second copy of the app's build config, and the two can drift apart. Vitest avoids that copy by reusing Vite ✅[^why], but the reuse hides three things that surprise people: the code runs in separate workers, not where the command was typed; each file gets its own module state unless isolation is turned off; and a `vi.mock` call does not run where it is written.

## Mental model
**Analogy:** Vite is a kitchen that prepares dishes (modules) for the dining room (the dev server) and for take-away (the build). Vitest is a food inspector who works inside that same kitchen: it tastes dishes made with the same recipes and tools (config, transformers, resolvers, plugins) instead of cooking its own copies. The inspectors who taste are spread over several checkout lanes (pool workers); the pool type decides whether a lane is a separate shop (a child process) or another till in the same shop (a worker thread).

**Artifact:** the lab project of the Worked example, a Vite config with one `define` and an empty `test` block, and a test that mocks a module after importing the code that uses it:
```js
// vite.config.js
import { defineConfig } from 'vitest/config'
export default defineConfig({ define: { __FROM_VITE_CONFIG__: '"yes"' }, test: {} })
```
```js
// src/math.test.js (math.js: roll = () => Math.floor(random() * 6) + 1, random from ./rng.js)
import { expect, test, vi } from 'vitest'
import { roll } from './math.js'
import { random } from './rng.js'
vi.mock('./rng.js', () => ({ random: () => 0.99 }))
test('roll uses the mocked rng (vi.mock is hoisted above the import)', () => {
  expect(random()).toBe(0.99) // the real rng.js returns Math.random()
  expect(roll()).toBe(6)
})
```

## How it works
**Five actors:**
- **Vitest (main process)** — its job: find the config, collect the test files and hand them to workers, via the `vitest` command.
- **Vite server (in Vitest's main thread)** — its job: transform each test file and its imports with the app's config and plugins, via Vite's transform pipeline.
- **Pool workers** — their job: run test files in parallel, via child processes or worker threads.
- **Test environment** — its job: give a test file its globals, via the `environment` option.
- **`vi`** — its job: replace modules, functions and timers for a test, via `vi.mock`, `vi.fn`, `vi.spyOn` and `vi.useFakeTimers`.

```
MAIN PROCESS (Vitest)
  vitest | vitest run
    ├─ 1. config: vitest.config.* or vite.config.*  (mode = test, process.env.VITEST set)
    ├─ 1. collect files whose names contain .test. or .spec.
    ├─ 2. Vite server (main thread): the app's config and plugins
    │        transforms each file; vi.mock calls hoisted above the imports (3)
    │        fsModuleCache keeps transformed modules on disk
═══════════ boundary: forks = another process · threads = another thread (4) ═══════════
POOL WORKERS (default pool: forks; at most maxWorkers at a time)
    ├─ worker: test file 1 in its own environment (node | jsdom | happy-dom | edge-runtime) (5)
    │     its imports run in Vite's module runner, served by the main thread's Vite server (6)
    ├─ worker: test file 2 ...
    ▼
  results back to the main process → reporter
```

1. **Vitest (main process), the config and the files:**
   - Without `--config`, it looks for `vitest.config.*` first and `vite.config.*` second; a `vitest.config` overrides `vite.config` entirely unless it merges it ✅[^config]. The lookup and the merge are tabled in `vite/vitest/vitest-config-essentials.md`.
   - It reads `vite.config.*` by default, so existing Vite plugins and configuration work out of the box ✅[^guide]; Vitest's own options go under the `test` property ✅[^config].
   - It sets `mode` to `test` unless `--mode` overrides it, and sets `process.env.VITEST`, so a `vite.config` can apply settings to tests only ✅[^config].
   - It collects test files whose names contain `.test.` or `.spec.`, by default ✅[^guide].
   - It starts in watch mode in a development environment and in run mode in CI (continuous integration, when `process.env.CI` is present) ✅[^features].
2. **Vite server (main thread), the transform:**
   - Vitest uses the Vite dev server to transform files during testing, so dev, build and test share one transformation pipeline and one plugin API (application programming interface) ✅[^why].
   - Vitest runs a single Vite server in its main thread and uses the other threads to run test files; on a machine with 32 CPUs (central processing units) the main thread handles the load of 31 test threads and can become a bottleneck, and test sharding spreads that load over several Vite servers ✅[^perf].
   - With several projects, inline projects that don't change the Vite config reuse the server of the config that declares them ✅[^mig]; a project that changes it gets a server of its own ✅[^shared]. The exact conditions are in `vite/vitest/vitest-config-essentials.md`.
   - `fsModuleCache`, `true` by default, persists transformed modules on disk, so reruns and separate Vitest processes reuse them ✅[^blog][^fscache]. In the performance guide, rerunning one test file whose module graph has more than 900 modules took 8.75 s the first time and 5.90 s the second, with the cache ✅[^perf].
   - In watch mode, a change to a source or test file makes Vitest search the module graph and rerun only the related tests, the way HMR (hot module replacement) works in Vite ✅[^features].
3. **Vite server, hoisting `vi.mock`:**
   - `vi.mock` is hoisted, so it runs before all imports wherever it is written; Vitest finds it by statically analyzing the file, so a `vi` that is not imported directly from `vitest` (for example, re-exported from a utility file) cannot be used ✅[^vi].
   - If Vite's module runner is disabled, `vi.mock` and `vi.hoisted` are not hoisted ✅[^vi].
4. **Vitest → pool workers (the boundary):**
   - Test files run in parallel workers; `forks`, the default pool, runs each file in a separate child process through `child_process` ✅[^parallelism][^pool], and `threads` uses `worker_threads` ✅[^pool]. From here on the code runs outside Vitest's main thread.
   - `maxWorkers` caps how many workers run at once ✅[^maxworkers].
   - By default every file runs in an isolated environment: a separate Worker in `threads`, a separate forked child process in `forks`, a separate VM (virtual machine) context in `vmThreads` ✅[^perf]. The `isolate` option has no effect on `vmThreads` and `vmForks` ✅[^isolate].
5. **Test environment (in the worker):**
   - `environment` applies to every file of the project, and a control comment such as `// @vitest-environment jsdom` sets it for one file. `node` is the default; `jsdom` and `happy-dom` emulate a browser by providing browser APIs; `edge-runtime` emulates Vercel's edge-runtime. Environments exist only when tests run in Node.js, and `browser` is not one ✅[^env].
   - A custom environment names a `viteEnvironment` (`ssr`, `client` or a custom name), the Vite environment that processes the file ✅[^env].
   - `resolve.conditions` applies to browser mode, `jsdom` and `happy-dom`; `ssr.resolve.conditions` applies to `node`, which by itself uses only the `import` and `default` conditions ✅[^errors].
6. **Worker, loading and mocking modules:**
   - Source files run in Vite's module runner; a `require()` call leaves it ✅[^errors] (Edge cases).
   - The `vi.mock` factory cannot use variables defined outside it, except those of a `vi.hoisted` call declared before the `vi.mock`: for example `const mocks = vi.hoisted(() => ({ namedExport: vi.fn() }))`, then a factory returning `{ namedExport: mocks.namedExport }` ✅[^vi].
   - Vitest calls the factory once and caches the result for later imports until `vi.unmock` or `vi.doUnmock`; the factory may be asynchronous. With no factory, Vitest uses a same-named file in a `__mocks__` folder; with neither, it imports the original module and auto-mocks all its exports ✅[^vi].
   - `vi.fn()` creates a spy that records each call's arguments, returns and instances; `vi.spyOn()` spies on an object's method or getter/setter; `vi.useFakeTimers()` wraps the timer functions and `Date` until `vi.useRealTimers()` ✅[^vi].
   - Before every test, `clearMocks`, `true` since Vitest 5, calls `vi.clearAllMocks()`: each mock's recorded history is cleared and its implementation kept ✅[^mig].

## Worked example
The lab's `vt/` project: the Artifact's `vite.config.js` and `src/math.test.js`, plus `src/rng.js` (`random = () => Math.random()`), `src/define.test.js` (expects `__FROM_VITE_CONFIG__` to be `'yes'`), `src/pool.test.js` (logs `isMainThread` from `node:worker_threads` and `typeof process.send`) and `src/defaults.test.js` (logs fields of `configDefaults` from `vitest/config`). Command: `npx vitest run --reporter=verbose`. Output, as saved ✅[^lab]:
```text
 RUN  v5.1.2 …/research/vite/lab-2026-12-16/vt

stdout | src/pool.test.js > pool
isMainThread true hasIPC function

 ✓ src/pool.test.js > pool 11ms
stdout | src/math.test.js > env
MODE test VITEST true window undefined

 ✓ src/math.test.js > roll uses the mocked rng (vi.mock is hoisted above the import) 5ms
 ✓ src/math.test.js > env 2ms
 ✓ src/define.test.js > define from vite.config reaches tests 5ms
stdout | src/defaults.test.js > defaults
configDefaults.pool undefined environment node isolate true

 ✓ src/defaults.test.js > defaults 6ms

 Test Files  4 passed (4)
      Tests  5 passed (5)
   Start at  17:16:56
   Duration  1.85s (import 74%, transform 14%, worker 9%, tests 3%)
```

1. **Step 1, the config:** the `define` in `vite.config.js` reached the test code: `__FROM_VITE_CONFIG__` was `'yes'` ✅[^lab]. `import.meta.env.MODE` printed `test` and `import.meta.env.VITEST` printed `true` ✅[^lab].
2. **Step 2, the time:** of the 1.85 s, 74% went to `import`, 14% to `transform`, 9% to `worker` and 3% to `tests` ✅[^lab], so in this small project the tests themselves took a small share of the run.
3. **Step 3, hoisting:** `random()` imported from `./rng.js` returned exactly `0.99`, the mock's value (the real module returns `Math.random()`), and `roll()` returned `Math.floor(0.99 * 6) + 1` = `6`; the test passed although `vi.mock` is written below both imports ✅[^lab]. So the mock was in place before `math.js` and the test file loaded `rng.js`, as the docs say ✅[^vi].
4. **Step 4, the worker:** `pool.test.js` printed `isMainThread true hasIPC function` ✅[^lab]: inside a test `isMainThread` was `true` and `process.send` a function, so, in the lab's reading, the tests ran in a child process with an IPC (inter-process communication) channel, not in a worker thread. The name of that default pool, `forks`, comes from the docs ✅[^pool].
5. **Step 5, the environment:** `typeof window` printed `undefined` ✅[^lab]: no DOM (Document Object Model) globals, as expected of the default `node` environment.
6. **Defaults:** `defaults.test.js` printed `configDefaults.pool undefined environment node isolate true` ✅[^lab]: `configDefaults.pool` is `undefined`. `environment: 'node'` and `isolate: true` match the docs ✅[^env][^isolate]; the default pool, `'forks'`, is not in that object and comes from the pool reference ✅[^pool].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `isolate: false`, two test files importing one shared module | In one report (Vitest 4.1.11 and 5.0.0, default `forks` pool, `maxWorkers: 1`), whichever file loads second fails, in two directions: a file gains a mock it never declared, or a file loses its own mock because the cached consumer kept the real binding; the second is how a unit test reported green while issuing real database calls, and `clearMocks: true` did not help ✅[^issue-11152] | A member of the Vitest team replied there that module mocking affects module initialisation and does not redefine the exports of a module already loaded; a commenter quoted a docs recipe: de-isolate a file only if it does not mutate module-level state, call `vi.stubGlobal` or `vi.stubEnv`, monkey-patch prototypes, register listeners on `process` or other long-lived emitters, or depend on a fresh module instance for `vi.mock` factories ✅[^issue-11152]. The performance guide offers `isolate: false` only for projects that don't rely on side effects and clean up their state, and `vitest doctor` reports whether the suite passes with it ✅[^perf] |
| `isolate` set with `vmThreads` or `vmForks` | No effect ✅[^isolate] | These pools run each file in a VM context ✅[^pool] |
| A function of a mocked module calls a mocked sibling | The original sibling runs ✅[^mocking]. In one report a spy on `printItem` did not catch the call from `printEmptyItem` in the same file, and the test threw `Error: The item cannot be empty.`; a Vitest maintainer answered it is not possible, and the asker moved code into other files ✅[^disc-5108] | A module mock replaces external access only ✅[^mocking] |
| A module loaded with `require()`, or imported in a setup file | Not mocked ✅[^vi]. With `require()`, Vite plugins, aliases and transforms do not apply either, and importing and requiring one file can evaluate it twice, which can break singleton state, object identity or `instanceof` checks ✅[^errors] | `require()` leaves the module runner ✅[^errors]; setup-file imports are cached by the time a test file runs ✅[^vi] |
| `vi.mock` inside a `describe` | Vitest 5.0 throws `1 call in "calculator.test.ts" was defined outside of the module's top level scope`, naming `vi.mock("./calculator") at calculator.test.ts:2:3`; before 5.0 it only logged a warning ✅[^mig] | The call is hoisted, so it cannot run where it is written; move it to the top level, or use `vi.doMock`, which is not hoisted and may be called anywhere ✅[^mig] |
| `vi.useFakeTimers()` mocking `nextTick` in the `forks` pool | Not supported: Node.js hangs. By default `process.nextTick` and `queueMicrotask` are not faked unless `toFake` names them, and `toFake` and `toNotFake` cannot be set together ✅[^vi] | Node.js uses `process.nextTick` inside `node:child_process` ✅[^vi] |
| `process.env.TZ` set in a setup file or test, or `TZ` via `env`, under `threads` or `vmThreads` | No effect on `Date` ✅[^errors] | Node.js applies `TZ` only when the main thread sets it ✅[^errors] |
| Native libraries (Prisma, bcrypt, canvas) or `process.chdir()` under `threads` | Native libraries can segfault in multiple threads, for which the docs advise `forks`, and process APIs such as `process.chdir()` cannot be used ✅[^pool] | So the threads share one process, unlike the child processes of `forks` |
| `Failed to Terminate Worker` | Can happen when Node.js's `fetch` is used with `pool: 'threads'`; `forks` does not have the issue, and switching to `forks` or `vmForks` resolves it ✅[^errors] | So the issue is specific to the `threads` pool |
| `vmThreads` or `vmForks` | Errors from native modules such as `fs` use a different `Error` constructor than the test code; objects from Node.js APIs or the environment fail `toStrictEqual` against the same literal; ES modules stay cached and leak memory, so workers restart past `vmMemoryLimit`; the Vitest team says it cannot fix these ✅[^pool] | The VM context is a separate sandbox, and the VM module is unstable with ESM (ECMAScript modules) code ✅[^pool] |
| Treating `jsdom` or `happy-dom` as a browser | Both only emulate one, and `happy-dom` lacks some APIs ✅[^env]. One author reports JSDOM polyfills even APIs Node.js has (`fetch`, `Event`, `MessageChannel`), so browser-correct code can throw `TypeError [ERR_INVALID_ARG_TYPE]: The "event" argument must be an instance of Event. Received an instance of Event`, and advises testing UI components in a real browser ✅[^epicweb] | They provide browser APIs inside Node.js ✅[^env]; Vitest's browser mode runs tests in a browser instead ✅[^browser] |
| `vi.spyOn` on an imported module in browser mode | Throws; `vi.mock(path, { spy: true })` spies on every export instead ✅[^browser] | Browser mode serves native ESM, whose module namespace object is sealed ✅[^browser] |
| ⚖️ open conflict: is a browser provider required? | The browser guide says Vitest always requires a provider to be defined ✅[^browser]; the same page says that with a browser name and no `browser.provider`, Vitest will try to run the browser using `preview` by default ✅[^browser] | Both sentences are Rank 1, on one page, and no other Rank 1 page settles it; setting `browser.provider` explicitly satisfies both readings |
| "Vitest runs tests in Worker threads" | Holds only with `pool: 'threads'` or `'vmThreads'`: the Why page says Vitest uses Worker threads to run as much as possible in parallel ✅[^why], while the default pool is `forks` ✅[^pool] | The pool reference is the more specific Rank 1 page and governs |
| "Vitest runs one Vite server" with several projects | Holds when every project shares the declaring config's server: the performance guide says a single server ✅[^perf], while a project that changes the Vite config gets its own ✅[^shared] | The `sharedViteServer` page is the more specific Rank 1 page and governs |
| "`vi.mock` always runs before all imports" | The mocking guide says so ✅[^mocking], but `vi.mock` is not hoisted when Vite's module runner is disabled ✅[^vi] | The `vi` reference adds the condition and governs |
| "`jsdom` uses the `browser` export condition" | One author says browser-like environments use the `browser` condition for all dependencies imported in tests ✅[^epicweb]; Vitest's common-errors page says `jsdom` and `happy-dom` use Vite's client `resolve.conditions` ✅[^errors] | Rank 6 against Rank 1: the common-errors page governs |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `forks` (default) | Better for compatibility issues (hanging processes, segfaults) ✅[^perf]; process APIs available ✅[^pool] | Slower communication with the main process than `threads` ✅[^pool]; may be slightly slower than `threads` in larger projects ✅[^perf] |
| `threads` | Faster communication with the main process ✅[^pool] | No process APIs, `TZ` changes ignored, native libraries can segfault ✅[^pool] |
| `vmThreads` | Faster; the guide picks it when every file needs a fresh window and the per-file environment cost dominates ✅[^perf] | Unstable with ESM, leaks memory ✅[^pool] |
| `vmForks` | Recycles a worker more cheaply; preferred over `vmThreads` on large suites that recycle workers regularly ✅[^pool] | The same pitfalls as `vmThreads` ✅[^pool] |
| `isolate: false`, with `threads` | The guide prefers it when tests tolerate shared state, since a DOM environment costs roughly 200-500 ms per import for `jsdom` and 90-200 ms for `happy-dom`, paid per file under an isolating pool ✅[^perf] | Shared module state: the mock leak in Edge cases ✅[^issue-11152] |
| `fileParallelism: false` | Files run one at a time, for example when tests share a database that can't handle concurrent access ✅[^parallelism] | So the run loses file-level parallelism |

## Takeaways
- Keep one source of Vite config for tests: put the `test` block in `vite.config`, or merge `vite.config` into `vitest.config` with `mergeConfig`. [rule-candidate]
- Write `vi.mock`, `vi.unmock` and `vi.hoisted` at the top level with `vi` imported from `vitest`, and pass outer values to a factory through `vi.hoisted`. [rule-candidate]
- Stay on the default `forks` pool unless a measurement says otherwise; move to `threads` only for code that needs no process APIs, no `TZ` change and no native library.
- Run `vitest doctor` before setting `isolate: false`, and keep isolation for files that mutate module state or rely on their own `vi.mock`. [rule-candidate]
- Test browser-only behaviour in browser mode, not in `jsdom` or `happy-dom`.

## Verification status
- Verified: 96 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]
- [Why Vitest](https://vitest.dev/guide/why) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Summary, Problem, How it works 2, Edge cases (Worker threads). [^why]
- [Getting Started](https://vitest.dev/guide/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Summary, How it works 1. [^guide]
- [Migration Guide](https://vitest.dev/guide/migration) — Vitest project, 2026 (v5.1.2 docs). Rank 1. Backs: How it works 2, 6, Edge cases (nested `vi.mock`). [^mig]
- [Configuring Vitest](https://vitest.dev/config/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: How it works 1. [^config]
- [Features](https://vitest.dev/guide/features) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: How it works 1, 2. [^features]
- [Test Environment](https://vitest.dev/guide/environment) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: How it works 5, Worked example 5, Edge cases (`jsdom`). [^env]
- [Mocking](https://vitest.dev/guide/mocking) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Edge cases (same-module calls, hoisting). [^mocking]
- [Browser Mode](https://vitest.dev/guide/browser/) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Edge cases (`vi.spyOn`, provider). [^browser]
- [pool](https://vitest.dev/config/pool) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: How it works 4, Worked example 5, Edge cases, Trade-offs. [^pool]
- [vi (docs/api/vi.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/api/vi.md) — Vitest project, tag v5.1.2. Rank 1. Backs: Summary, How it works 3, 6, Worked example 3, Edge cases (mocks, fake timers). [^vi]
- [maxWorkers (docs/config/maxworkers.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/maxworkers.md) — Vitest project, tag v5.1.2. Rank 1. Backs: How it works 4. [^maxworkers]
- [isolate (docs/config/isolate.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/isolate.md) — Vitest project, tag v5.1.2. Rank 1. Backs: How it works 4, Worked example 5, Edge cases. [^isolate]
- [Parallelism (docs/guide/parallelism.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/parallelism.md) — Vitest project, tag v5.1.2. Rank 1. Backs: Summary, How it works 4, Trade-offs. [^parallelism]
- [Vitest 5.0 is out!](https://vitest.dev/blog/vitest-5) — Vitest project, 2026-09-03. Rank 1. Backs: How it works 2. [^blog]
- [Improving Performance](https://vitest.dev/guide/improving-performance) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: Summary, How it works 2, 4, Edge cases, Trade-offs. [^perf]
- [sharedViteServer](https://vitest.dev/config/sharedviteserver) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: How it works 2, Edge cases (one Vite server). [^shared]
- [fsModuleCache (docs/config/fsmodulecache.md at v5.1.2)](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/fsmodulecache.md) — Vitest project, tag v5.1.2. Rank 1. Backs: How it works 2. [^fscache]
- [Common Errors](https://vitest.dev/guide/common-errors) — Vitest project, living (v5.1.2 docs). Rank 1. Backs: How it works 5, 6, Edge cases. [^errors]
- [Under `isolate: false`, a test file that declares no `vi.mock` receives another file's mock (issue #11152)](https://github.com/vitest-dev/vitest/issues/11152) — vitest-dev/vitest issue, 2026. Rank 6. Backs: Edge cases (isolation), Trade-offs. [^issue-11152]
- [Spy's implementation is not being mocked, for a function in the same module (discussion #5108)](https://github.com/vitest-dev/vitest/discussions/5108) — vitest-dev/vitest discussion, 2024. Rank 6. Backs: Edge cases (same-module calls). [^disc-5108]
- [Why I Won't Use JSDOM](https://epicweb.dev/why-i-won-t-use-jsdom) — Epic Web Dev, 2025. Rank 6. Backs: Edge cases (`jsdom`). [^epicweb]
- `vite/vitest/vitest-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/vitest/vitest-config-essentials.md` — the config lookup and the options this doc names, with type, default and effect.
- `vite/vitest/vitest-deep-dive.md` — the full narrative, the Vitest 4 to 5 changes and the source conflicts.
- `vite/configuration/config-loading-and-modes.md` — how Vite loads `vite.config` and what a mode is.
- `vite/dev-server/how-the-dev-server-serves-modules.md` — the module graph that watch mode searches.
- `vite/environments-and-ssr/environments-and-module-runners.md` — Vite environments and module runners, behind `viteEnvironment`.
- `js-runtime/worker-thread-pools.md` — worker threads in Node.js, background for the `threads` pool.
- `vite/vitest/index.md` — the subtopic index.
