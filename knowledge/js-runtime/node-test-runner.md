---
schema: knowledge-doc/v1
type: reference
topic: js-runtime
status: verified
applies-to: ["Node.js 22.23.4, 24.22.1, 25.7.0 and 26.14.0 (node:test); measured 2026-12-03 on Windows 11 x64 native (Smart App Control off), and Node.js 24.22.1 and 26.14.0 in node:<version>-alpine (linux/amd64)"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [node, node-test, testing, mocking, mock-timers, mock-module, snapshots, coverage, lcov, reporters, watch-mode, forbid-only, windows, glob]
---

# Node.js test runner (node:test): features, flags and measured behaviour on Node 22, 24, 25 and 26

## Summary
**TL;DR:** `node:test` and `node --test` are stable on all four lines. Code coverage and coverage thresholds are still Stability 1 (Experimental) on all four, watch mode is Stability 1 on 22, 24 and 25 and Stable on 26.14.0, and `mock.module` is Stability 1.0 (Early development) behind `--experimental-test-module-mocks` on all four ✅[^t22][^t24][^t25][^t26][^c24]. Node 24.22.1 (October 2026) has features that Node 25.7.0 (February 2026) lacks: `--test-randomize`, test tags, `context.workerId` and `mock.module`'s `exports` option; `--test-forbid-only` exists on none of those three ✅[^t24][^t25][^rel][^lab]. Node 26.14.0 (2026-11-30, LTS) has all four of those features, and adds `--test-forbid-only` and `run({ forbidOnly })`, which fail the run when a test file declares an `only` test (the whole file fails) or calls `t.runOnly(true)`; it also runs the test files under a folder argument (`node --test sub`), where 22, 24 and 25 fail with `Cannot find module` ✅[^t26][^rel26][^lab]. Version traps measured: Node 22 cancels a subtest the parent did not `await` while 24, 25 and 26 wait for it, Node 22 prints TAP by default when stdout is a pipe, and Node 22 counts test files in the coverage report ✅[^lab][^t24]. Windows traps measured: a single-quoted glob under `cmd.exe` runs 0 tests and exits 0, Git Bash expands an unquoted `**` like `*`, an absolute `D:\` path fails as a custom reporter and is silently ignored by `mock.module`, lcov paths use `\`, and a CRLF checkout breaks `fileSnapshot` files but not `.snapshot` files ✅[^lab][^alpine].
**Use this when:** writing or reviewing tests that run with plain `node --test` (no Jest or Vitest), choosing a Node.js floor for a test feature, wiring coverage gates or reporters into CI, or making a test suite pass on Windows and Linux alike.
**Not this doc:** Jest and Vitest (not covered here); type stripping of `.ts` test files → [node-type-stripping.md](node-type-stripping.md); `AbortSignal` in tests → [abort-signal.md](abort-signal.md).

## Scope
The test runner is a referee built into Node.js: `node --test` finds the test files, runs each one in its own child process (a separate room, so one file cannot touch another file's globals), collects what each test reports, and sets the exit code ✅[^t24][^lab]. A concrete run: `node --test --experimental-test-coverage --test-coverage-lines=80` in a project folder runs every file that matches the default patterns and exits with code 1 if fewer than 80% of the lines ran ✅[^c24][^lab].

Covered: the `node:test` API (`test`/`describe`/`it`, hooks, `only`/`skip`/`todo`/`expectFailure`, concurrency), mocking (`mock.fn`, `mock.method`, `mock.property`, `mock.timers`, `mock.module`), snapshots, coverage and thresholds, reporters, test-file discovery and globs, watch mode and the `run()` API, on Node.js 22.23.4, 24.22.1, 25.7.0 and 26.14.0, plus `--test-forbid-only` and `run({ forbidOnly })` on 26.14.0. Sources: the versioned `test.md` and `cli.md` pages of each release, the Node 24 and Node 26 changelogs, and the `lib/internal/test_runner/` source at each release tag. Every "measured" cell comes from the lab in `research/js-runtime/node-test-lab-2026-12-03/` (driver `run-lab.mjs`, one output file per case and environment), run once for correctness on 2026-12-03; nothing here is a timing. Not covered: the TypeScript side of `.ts` tests, test-runner tracing channels and OpenTelemetry (in the 24.22.1 and 26.14.0 pages, not in the 22.23.4 or 25.7.0 pages ✅[^t22][^t24][^t25][^t26]), and the Node 26 additions listed under Lookup notes that the lab did not run.

## Catalog

### Feature status by version

"Absent" means the docs page of that release has no such section and the lab confirmed it (exit code 9 is Node's "bad option").

| Feature | 22.23.4 | 24.22.1 | 25.7.0 | 26.14.0 | Evidence |
|---|---|---|---|---|---|
| `node:test`, `node --test` | Stability 2 (stable since 20.0.0) | Same | Same | Same | ✅[^t22][^t24][^t25][^t26] |
| `expectFailure` option, `it.expectFailure()` | Absent: the option is ignored (a throwing test fails), `it.expectFailure is not a function` | Added 24.14.0; a throwing test passes, a passing one fails with `test was expected to fail but passed` | Added 25.5.0; same results | Present (the page lists 25.5.0 and 24.14.0); same results | ✅[^t24][^t25][^t26][^lab] |
| Not-awaited subtest (`t.test()` without `await`, parent returns at once) | Cancelled: `failureType=cancelledByParent`, `test did not finish before its parent and was cancelled`; its body still ran to the end | Parent waits; subtest passes | Parent waits; subtest passes | Parent waits; subtest passes | ✅[^lab][^rel] |
| `mock.timers` (class `MockTimers`) | Stability 1; prints `ExperimentalWarning: The MockTimers API is an experimental feature` | Stable (since 23.1.0), no warning | Stable, no warning | Stable, no warning | ✅[^t22][^t24][^t26][^lab] |
| `mock.property()` | Added 22.20.0 | Added 24.3.0 | Present | Present (the page lists 24.3.0 and 22.20.0) | ✅[^t25][^t26][^lab] |
| `mock.module()` | Stability 1.0, needs `--experimental-test-module-mocks`; options `namedExports`, `defaultExport`, `cache` | Same flag; adds `options.exports`; `namedExports`/`defaultExport` print `DeprecationWarning` | Same flag; `exports` absent (ignored, the mock then has no named exports) | Same as 24.22.1: the flag is still needed (without it `t.mock.module` is `undefined`), `exports` works, `namedExports`/`defaultExport` print `DeprecationWarning` | ✅[^t22][^t24][^t25][^t26][^lab] |
| Snapshots (`t.assert.snapshot`, `--test-update-snapshots`) | Stable since 22.13.0 | Stable (since 23.4.0) | Stable | Stable (no Stability marker) | ✅[^c22][^c24][^t26] |
| `t.assert.fileSnapshot()` | Added 22.14.0 | Present (23.7.0) | Present | Present | ✅[^t24][^lab] |
| Coverage (`--experimental-test-coverage`) | Stability 1 | Stability 1 | Stability 1 | Stability 1 | ✅[^t22][^t24][^t25][^t26] |
| Thresholds `--test-coverage-lines`, `-branches`, `-functions` | Stability 1, added 22.8.0 | Stability 1 | Stability 1 | Stability 1 | ✅[^c22][^c24][^c25][^c26] |
| Test files left out of the coverage report by default | No: `test\math.test.mjs` is in the report | Yes | Yes (CLI) | Yes (CLI and `run()`) | ✅[^t24][^t25][^lab] |
| Watch mode (`node --test --watch`) | Stability 1 in the test runner page (the `--watch` flag itself is stable since 22.0.0) | Same | Same | Stability 2 (Stable) in the test runner page since 26.14.0 | ✅[^t24][^c24][^t26][^rel26] |
| Isolation flag | Only `--experimental-test-isolation=mode` (Stability 1.0); `--test-isolation` is a bad option | `--test-isolation=mode` (renamed in 23.6.0); the old name still accepted | Same as 24 | Same as 24 | ✅[^c22][^c24][^c26][^lab] |
| Global setup (`--test-global-setup=module`) | Absent | Stability 1.0, added 24.0.0; `globalSetup` and `globalTeardown` ran in one process, the test body in another (process IDs P1, P2, P1) | Stability 1.0; same order | Stability 1.0; same order | ✅[^t24][^t25][^t26][^lab] |
| Rerun failed tests (`--test-rerun-failures=<file>`) | Absent | Added 24.7.0; the second run reported both tests but ran only the failed test's body | Same | Same | ✅[^c24][^c25][^c26][^lab] |
| Randomized order (`--test-randomize`, `--test-random-seed=<n>`) | Absent | Stability 1.0, added 24.16.0; prints `Randomized test order seed: 42`; the same seed gave the same order twice | Absent | Stability 1.0, added 26.1.0; seed 42 gave the same order as on 24.22.1, twice | ✅[^t24][^c25][^t26][^lab] |
| Test tags (`tags` option, `--experimental-test-tag-filter`) | Absent (the option is ignored) | Stability 1.0, added 24.19.0; filters AND together, case-insensitive; prints `ExperimentalWarning: Test tags is an experimental feature` | Absent | Stability 1.0, added 26.2.0; the filter is a boolean expression since 26.8.0; the lab's tag-name filters gave the same results and warning as on 24.22.1 | ✅[^t24][^t26][^rel26][^lab] |
| `--test-forbid-only` | Bad option | Bad option | Bad option | Added 26.14.0; see [Forbidding `only`](#forbidding-only-26140) | ✅[^c26][^lab] |
| `context.workerId` | `undefined` | `1` and `2` for two files run in parallel; `1` with isolation `none` (added 24.15.0) | `undefined` | Same values as 24.22.1 (the page lists 25.8.0) | ✅[^t24][^t26][^lab] |
| Default reporter when stdout is not a terminal | `tap` | `spec` (changed in 23.0.0) | `spec` | `spec` | ✅[^t22][^t24][^lab] |
| `run()` options `cwd`, `env`, `rerunFailuresFilePath` | Absent | 23.0.0, 24.14.0, 24.7.0 | 23.0.0, 25.6.0, 24.7.0 | 23.0.0, 25.6.0 and 24.14.0, 24.7.0; also `testTagFilters` (26.2.0) and `forbidOnly` (26.14.0) | ✅[^t24][^t25][^t26] |
| Folder argument (`node --test sub`) | Run as a module: `Cannot find module`, exit 1 | Same | Same | Searches the folder with the default patterns (restored in 26.8.0) | ✅[^lab][^rel26][^src26] |

### Command-line flags present on all four lines

All accepted (exit 0) by 22.23.4, 24.22.1, 25.7.0 and 26.14.0 in the lab. `--experimental-test-snapshots`, a flag from before snapshots became stable, is also still accepted silently by all four ✅[^lab].

| Flag | Effect | Default | Evidence |
|---|---|---|---|
| `--test` | Starts the runner; cannot be combined with `--watch-path`, `--check`, `--eval`, `--interactive` or the inspector | Off | ✅[^c24] |
| `--test-concurrency=<n>` | Most test files run at once; ignored (one at a time) with isolation `none` | `os.availableParallelism() - 1` | ✅[^c24] |
| `--test-only` | Runs only tests marked `only`; "not necessary when test isolation is disabled" | Off | ✅[^c24] |
| `--test-name-pattern=<re>`, `--test-skip-pattern=<re>` | JavaScript regular expressions on test names; with both, a test must pass both | None | ✅[^c24] |
| `--test-shard=<i>/<n>` | Divides the test files into `n` equal parts and runs part `i`; the file list it divides is sorted | None | ✅[^c24][^src] |
| `--test-timeout=<ms>` | Fails a test that runs longer | `Infinity` | ✅[^c24] |
| `--test-force-exit` | Exits once all known tests finished, even if handles keep the event loop alive | Off | ✅[^c24] |
| `--test-reporter=<name or module>`, `--test-reporter-destination=<stdout, stderr or file>` | Paired by order; with more than one reporter every reporter needs its own destination | One reporter to `stdout` | ✅[^t24][^lab] |
| `--test-update-snapshots` | Rewrites the snapshot files instead of comparing | Off | ✅[^c24] |
| `--test-coverage-include=<glob>`, `--test-coverage-exclude=<glob>` | Stability 1, added 22.5.0, repeatable; giving an exclude replaces the default exclusion of test files | No include; test files excluded (24, 25, 26) | ✅[^c24][^lab] |
| `--experimental-test-module-mocks` | Enables `mock.module`; with the permission model it also needs `--allow-worker` | Off | ✅[^c24] |

### Runner behaviour (same on all four lines unless a version is named)

| Case | What happened | Evidence |
|---|---|---|
| Nested hooks | `outer before`, then per test `outer beforeEach` → `inner beforeEach` → body → `inner afterEach` → `outer afterEach`; `inner after` ran right after the inner suite's last test, before `o2`; `outer after` last | ✅[^lab] |
| A failing test and its hooks | `i2` threw; its `afterEach` hooks and the suite's `after` hooks still ran; the suite is reported as failed with `1 subtest failed` | ✅[^lab][^t24] |
| Callback and returned promise in one test | Fails: `failureType=callbackAndPromisePresent`, `passed a callback but also returned a Promise` | ✅[^lab][^t24] |
| `t.skip()` or `t.todo()`, then the body throws | Emitted as a `test:fail` event but counted as skipped or todo; exit code 0. `{ skip: true, todo: true }` counts as skipped | ✅[^lab][^t24] |
| `test.only` with `--test`, without `--test-only` | All 6 tests ran, with the diagnostic `'only' and 'runOnly' require the --test-only command-line option.` | ✅[^lab] |
| `test.only` with `--test --test-only`, or with isolation `none` | 4 tests ran: `test.only` and its subtest, `it.only` inside a suite without `only`, and the child of `describe.only`; the 2 unmarked tests did not | ✅[^lab][^c24] |
| `test.only` in a file run directly (`node file.mjs`) | 22.23.4: all 6 ran, with the diagnostic; 24.22.1, 25.7.0 and 26.14.0: only those 4 ran | ✅[^lab] |
| Subtest concurrency (A waits on a promise that only B resolves, A has `timeout: 1000`) | `concurrency` unset or `false`: A timed out, then B ran. `true` or `2`: both passed. `describe` unset: A timed out; `describe` with `concurrency: true`: both passed | ✅[^lab][^t24] |
| A test waits forever and only its own timeout is pending | 22.23.4: the event loop emptied, that test and the next one in the file were cancelled with `Promise resolution is still pending but the event loop has already resolved`. 24.22.1, 25.7.0, 26.14.0: `test timed out after 1000ms`, the next test passed | ✅[^lab] |
| File concurrency (file A waits up to 3 s for a marker that file B writes) | Default and `--test-concurrency=2`: both passed. `--test-concurrency=1` and isolation `none`: A failed, then B ran | ✅[^lab][^c24] |
| Isolation `process` (default) | Each file in its own child process (two process IDs), `NODE_TEST_CONTEXT=child-v8`; a global counter was `1` in both files | ✅[^lab][^t24] |
| Isolation `none` | Both files in the runner process (one process ID), `NODE_TEST_CONTEXT` unset; the second file saw the global counter at `2` | ✅[^lab][^t24] |
| Order of test files | The discovered list is sorted before it runs | ✅[^src][^src26] |

### Forbidding `only` (26.14.0)

`--test-forbid-only` (or `run({ forbidOnly: true })`) is a CI guard: a test marked `only` that was committed by mistake makes the run fail instead of silently skipping the rest of the suite. The docs say it holds with either isolation mode, wins over `--test-only`, is not suppressed by name filters, `todo` or `expectFailure`, and does not check callbacks that never run ✅[^t26][^c26]. The lab ran all of those cases except `expectFailure` on 26.14.0, natively and in the container, with the same results ✅[^lab][^alpine].

| Case (26.14.0, `node --test --test-forbid-only` unless shown) | Measured result | Evidence |
|---|---|---|
| A file with no `only` | Passes, exit 0 | ✅[^lab] |
| `test.only`, `describe.only`, or `test.only` with `{ todo: true }` | The declaration throws while the file loads: `ERR_TEST_FAILURE: The only option is not allowed when forbidOnly is enabled`. The runner reports one failed test named after the file (`failureType=testCodeFailure`, `test failed`), the file's other tests do not run, exit 1 | ✅[^lab] |
| `t.runOnly(true)` inside a test | That test fails with `runOnly() is not allowed when forbidOnly is enabled`, exit 1 | ✅[^lab] |
| A subtest with `only: true` inside a test marked `skip: true` | Not detected: 1 passed, 1 skipped, exit 0 | ✅[^lab][^c26] |
| Plus `--test-only`, plus `--test-name-pattern=plain` (a filter that leaves the `only` test out) | Still fails, exit 1 | ✅[^lab][^c26] |
| Plus isolation `none` (`--test-isolation=none` or `--experimental-test-isolation=none`) | Fails, exit 1; the failure carries the message itself (`error="The only option is not allowed when forbidOnly is enabled"`) | ✅[^lab] |
| `node --test-forbid-only file.mjs` (no `--test`) | Exit 7; the same `ERR_TEST_FAILURE` printed to stderr as an uncaught error | ✅[^lab] |
| `run({ files, forbidOnly: true })` | The same file-level failure; the calling script still exited 0 with `process.exitCode` unset, as for any failing file with `run()`. `run()` passes the setting to each child process as `--test-forbid-only` when it differs from the parent's flag | ✅[^lab][^src26] |
| `run({ files, forbidOnly: true, isolation: 'none' })` | Fails; the script exited 1 with `process.exitCode` 1 | ✅[^lab] |
| The same commands on 22.23.4, 24.22.1, 25.7.0 | `--test-forbid-only` is a bad option (exit 9). `run({ forbidOnly: true })` is ignored without an error: both tests in `test-only.test.mjs` ran (with isolation `none`, 24.22.1 and 25.7.0 ran only `test.only`) | ✅[^lab][^alpine] |

### Mocking

| Call | Measured result | Evidence |
|---|---|---|
| `t.mock.fn(addOne, addTwo, { times: 2 })` | Four calls returned `[2,4,5,6]`: two with `addTwo`, then back to `addOne` | ✅[^lab][^t24] |
| `fn.mock.mockImplementationOnce(() => 'once')` | Next two calls returned `["once",7]` | ✅[^lab] |
| `fn.mock.calls[0]` of a mock that threw | `arguments: [1,2]`, `error` the thrown error, `stack` an `Error` | ✅[^lab][^t24] |
| `t.mock.method(obj, 'add')` | A spy: still returned the real result `8`, `this` was `obj`; gone (no `.mock`) in the next test | ✅[^lab][^t24] |
| Top-level `mock.method(...)` | Still active in the next test; undone only by `mock.reset()` | ✅[^lab][^t24] |
| `t.mock.property(obj, 'plain', 100)`, then read and write | Read `100`; `accesses` were `get:100`, `set:200` | ✅[^lab][^t24] |
| `t.mock.timers.enable({ apis: ['setTimeout'] })` | `tick(9999)` fired the timer; `Date.now()` stayed real time | ✅[^lab] |
| `enable({ apis: ['setTimeout', 'Date'] })` | `Date.now()` was `0`, after `tick(9999)` it was `9999`, and so was `new Date().getTime()` | ✅[^lab][^t24] |
| `enable()` with no options | `Date.now()` was `0` (Date is mocked too); `setImmediate` fired after `tick(1)` | ✅[^lab][^t24] |
| `enable({ apis: ['setTimeout', 'Date'], now: 100 })`, timer at 1000 ms, `setTime(1200)` | The due timer did not fire; `tick(0)` fired it; `Date.now()` was `1200` | ✅[^lab][^t24] |
| `runAll()` with timers at 1000, 2000, 3000 ms | 3 calls, `Date.now()` was `3000` | ✅[^lab][^t24] |
| Which `setTimeout` gets mocked | Mocked: the global, `timers.setTimeout` from `import timers from 'node:timers'`, `require('node:timers').setTimeout`, `setTimeout` from `node:timers/promises`. Not mocked: `ns.setTimeout` from `import * as ns from 'node:timers'`, and `import { setTimeout } from 'node:timers'` | ✅[^lab][^t24] |
| `tick(-1)` | Throws `ERR_INVALID_ARG_VALUE` | ✅[^lab][^t24] |
| `t.mock.module(...)` without the flag | `t.mock.module` is `undefined`: `TypeError: t.mock.module is not a function` | ✅[^lab] |
| `mock.module('./dep.mjs', ...)`, then `await import('./dep.mjs')` | Mocked values; a static `import` taken before the mock still saw the real module; after `restore()` the real module came back | ✅[^lab][^t24] |
| CommonJS (`require('./dep.cjs')`), builtin (`node:os` by `import` and `require`), JSON (`import ... with { type: 'json' }`) | All three mocked; the `node:os` mock had no `cpus` (only the given exports) | ✅[^lab][^t24] |
| Specifier forms | Relative path (resolved from the test file) and `file://` URL: mocked. Absolute `D:\...\dep.mjs` on Windows: no error, but the real module was returned. Absolute `/tmp/.../dep.mjs` in the Linux container: mocked | ✅[^lab][^alpine] |
| `--experimental-test-module-mocks` | Prints `ExperimentalWarning: Module mocking is an experimental feature and might change at any time` | ✅[^lab] |

### Snapshots

| Case | Measured result | Evidence |
|---|---|---|
| No snapshot file yet | Fails: `ERR_INVALID_STATE: ... Cannot read snapshot file '...\snap.test.mjs.snapshot.' Missing snapshots can be generated by rerunning the command with the --test-update-snapshots flag.` | ✅[^lab] |
| `--test-update-snapshots` | Writes `snap.test.mjs.snapshot` beside the test file; keys like `` snapshots > object and number 1 ``; values through `JSON.stringify(value, null, 2)`; backticks and `${` escaped | ✅[^lab][^t24] |
| Line endings of written files | LF only (0 CR characters) on Windows, for `.snapshot` and `fileSnapshot` files | ✅[^lab] |
| A value changed | `ERR_ASSERTION: Expected values to be strictly equal:` | ✅[^lab] |
| `.snapshot` file converted to CRLF | Still passes (22, 24, 25, 26, Linux); `--test-update-snapshots` rewrites it with LF | ✅[^lab][^alpine] |
| `fileSnapshot` file converted to CRLF | Fails with `ERR_ASSERTION` | ✅[^lab][^alpine] |
| `t.assert.fileSnapshot(value, './snap-file.json')` with the runner started from the parent folder | The file is written in the current working folder, not beside the test file; the `.snapshot` file still goes beside the test file | ✅[^lab] |

### Coverage

The fixture `src/math.mjs` has 18 lines: `add`, `sign` (one branch never taken), `unused` (never called) and `ignored` (3 lines under `/* node:coverage ignore next 3 */`).

| Case | Measured result | Evidence |
|---|---|---|
| `--experimental-test-coverage` (24.22.1, 26.14.0) | `math.mjs` line 77.78%, branch 75.00%, functions 75.00%, uncovered lines `7-8 12-13` | ✅[^lab] |
| How 77.78% is counted | lcov `LF:18`, `LH:14`: the 3 ignored lines count as covered lines, so 14 ÷ 18 = 77.78% | ✅[^lab] |
| A never-called function written on one line | Its line counts as covered; only the function percentage drops (`lib.mjs` lines 77.78%, functions 33.33%) | ✅[^lab] |
| `--test-coverage-lines=100` | Exit code 1; the spec reporter prints `Error: 77.78% line coverage does not meet threshold of 100%.` | ✅[^lab][^c24] |
| Lines, branches and functions all at 60 | Exit code 0 | ✅[^lab] |
| A threshold flag without `--experimental-test-coverage` | Ignored: no report, exit code 0 | ✅[^lab] |
| Node 22.23.4, same command | Report also lists `test\math.test.mjs`; 82.61% lines; the threshold message reads 82.61% | ✅[^lab] |
| lcov reporter (`--test-reporter=lcov --test-reporter-destination=lcov.info`) | Writes the file; paths relative to the working folder with the platform separator: `SF:src\math.mjs` on Windows, `SF:src/math.mjs` on Linux | ✅[^lab][^alpine] |
| `--test-coverage-exclude=src/**` or `src\**` | `src` gone; the test file now listed (the default exclusion is replaced). Both spellings worked on Windows and Linux | ✅[^lab][^alpine] |
| `--test-coverage-include=src/**`, `src\**`, `**/src/*.mjs` | Only `src\math.mjs` listed | ✅[^lab] |
| `run({ coverage: true, lineCoverage: 100 })` below the threshold | Final `test:summary` has `success: false`, `process.exitCode` is 1, a diagnostic carries the `does not meet threshold` text | ✅[^lab][^t24] |
| Which files `run({ coverage: true })` reports | 24.22.1 and 26.14.0: `lib.mjs` and the script that called `run()`, no test file (their `run()` sets the default exclusion). 22.23.4 and 25.7.0: `lib.mjs` and `passes.test.mjs` (their `run()` sets none) | ✅[^lab][^src][^src26] |

### Reporters

| Case | Measured result | Evidence |
|---|---|---|
| No `--test-reporter`, stdout a pipe | 22.23.4: `TAP version 13` ...; 24.22.1, 25.7.0, 26.14.0: spec lines (`✔ passes (…ms)`) | ✅[^lab] |
| `spec`, `tap`, `dot`, `junit` | All four ran; `dot` printed `.X..`; skip and todo become `<skipped type="skipped">` and `<skipped type="todo">` in `junit`. 24.22.1, 25.7.0 and 26.14.0 add `file="...\reporters\rep.test.mjs"` to each `<testcase>`, with `\` on Windows and `/` on Linux; 22.23.4 writes no `file` attribute | ✅[^lab][^alpine] |
| `dot` to stdout plus `junit` to `junit.xml` | Both written | ✅[^lab] |
| Two reporters, one destination | Exit 1: `ERR_INVALID_ARG_VALUE: The argument '--test-reporter' must match the number of specified '--test-reporter-destination'` | ✅[^lab] |
| Custom reporter `./lines-reporter.mjs` (relative) | Works | ✅[^lab] |
| Custom reporter as an absolute Windows path | Exit 7: `ERR_UNSUPPORTED_ESM_URL_SCHEME ... On Windows, absolute paths must be valid file:// URLs. Received protocol 'd:'` | ✅[^lab] |
| Custom reporter as a `file:///D:/...` URL, or an absolute path on Linux | Works | ✅[^lab][^alpine] |

### Test file discovery, globs and shells

The fixture folder has one test per file; "ran" lists what `node --test` executed from that folder.

| Case | Measured result | Evidence |
|---|---|---|
| Default patterns | `**/{test,test/**/*,test-*,*[._-]test}.{js,mjs,cjs}`, plus `ts`, `mts`, `cts` while type stripping is on | ✅[^src][^t24][^t26] |
| `node --test` with no arguments | Ran 12: `a.test.mjs`, `b-test.mjs`, `c_test.mjs`, `test-d.mjs`, `test.mjs`, `test/e.mjs`, `test/sub/f.mjs`, `sub/m.test.mjs`, `sub/test/p.mjs`, `j.test.cjs`, `h.test.ts`, `i.test.mts`. Not run: `g.spec.mjs`, `tests/q.mjs`, `__tests__/r.mjs`, `plain.mjs`, `.hidden/l.test.mjs`, `node_modules/pkg/k.test.mjs` | ✅[^lab] |
| `node_modules` | Skipped by every search, even the explicit glob `node_modules/**/*.test.mjs` (0 tests, exit 0) | ✅[^lab][^src] |
| Without type stripping | 22.23.4: `--no-experimental-strip-types` (`--no-strip-types` is a bad option); 24.22.1, 25.7.0, 26.14.0: both names; either way the `.ts` and `.mts` files were not run | ✅[^lab][^t22][^t24] |
| A glob that matches nothing | 0 tests, exit 0 | ✅[^lab] |
| A plain file name that does not exist | `Could not find 'missing.test.mjs'`, exit 1 | ✅[^lab][^src] |
| A folder name (`sub` or `sub/`) | 22.23.4, 24.22.1, 25.7.0: executed as a module: `Cannot find module '...\sub'`, exit 1. 26.14.0 (Windows and Linux): the argument becomes `sub/` plus the default pattern, so `sub/m.test.mjs` and `sub/test/p.mjs` ran and the two `.spec.mjs` files under `sub` did not, exit 0 | ✅[^lab][^alpine][^src26] |
| Backslash pattern `sub\**\*.spec.mjs`, `.\sub\m.test.mjs` | Matched on Windows and in the Linux container: Node's glob reads `\` as a separator on every platform (`windowsPathsNoEscape: true`) and matches case-insensitively on Windows and macOS | ✅[^lab][^alpine][^src] |
| Absolute path `D:\...\a.test.mjs` or `D:/.../a.test.mjs` | Both ran | ✅[^lab] |
| `cmd.exe`: `**/*.spec.mjs` unquoted or in `"..."` | 3 files (cmd does not expand globs) | ✅[^lab] |
| `cmd.exe`: `'**/*.spec.mjs'` | 0 tests, exit 0: cmd passes the single quotes to Node, so the pattern matches nothing | ✅[^lab] |
| PowerShell 7: unquoted or `'...'` | 3 files | ✅[^lab] |
| Git Bash and Alpine `sh`: unquoted `**/*.spec.mjs` | 1 file (`sub/n.spec.mjs`): the shell expands `**` like `*` before Node sees it | ✅[^lab][^alpine] |
| Git Bash and Alpine `sh`: quoted; Git Bash with `shopt -s globstar` | 3 files | ✅[^lab][^alpine] |
| The same three spellings as `package.json` scripts, run with `npm run` | Windows: unquoted and `\"...\"` 3 files, `'...'` 0 tests with exit 0 (as `cmd.exe`); Linux container: unquoted 1 file, both quoted forms 3 | ✅[^lab][^alpine] |

### Watch mode and `run()`

| Case | Measured result | Evidence |
|---|---|---|
| `node --test --watch`, then edit `math.mjs` | Only `math.test.mjs` (which imports it) ran again; `other.test.mjs` did not | ✅[^lab] |
| Then edit `other.test.mjs` | Only `other.test.mjs` ran again | ✅[^lab] |
| Events | 24.22.1, 25.7.0, 26.14.0: `test:watch:restarted` before each rerun and `test:watch:drained` after; 22.23.4: only `test:watch:drained` | ✅[^lab][^t24] |
| `--watch` with `--test-randomize` (24.22.1, 26.14.0) | Exit 1: `The property 'options.randomize' is not supported with watch mode` | ✅[^lab][^c24] |
| `run({ files })` with one failing file | One `test:summary` per file plus a final one with `file` undefined; `process.exitCode` left unset, so the script exited 0 | ✅[^lab][^t24] |
| `run({ files, isolation: 'none' })` | Only the final `test:summary` | ✅[^lab][^t24] |
| `run({ files, testNamePatterns: ['second'] })` | Only `passes: second` ran | ✅[^lab] |
| `run({ globPatterns: ['*.test.mjs'] })` | Both files found and run | ✅[^lab] |
| `run({ files, globPatterns })` | Throws `ERR_INVALID_ARG_VALUE: The property 'options.globPatterns' is not supported when specifying 'options.files'` | ✅[^lab][^t24] |

## Lookup notes
- **Why 24.22.1 has more than 25.7.0.** 25.7.0 shipped on 2026-02-24; 24.16.0 (randomize, 2026-05-21), 24.19.0 (tags, 2026-08-03) and 24.22.1 (2026-10-21) came later, so features that reached the 24 LTS line after February are missing from 25.7.0 ✅[^rel][^rel25]. Check a feature against the exact release, not the major number. On the 26 line they arrived as randomize in 26.1.0 and tags in 26.2.0, and the 26.14.0 page lists `context.workerId` as added in 25.8.0; 26.14.0 (2026-11-30) had all four 24.22.1-only features in the lab ✅[^t26][^rel26][^lab].
- **The docs still describe the old subtest behaviour.** All four `test.md` pages (22.23.4 to 26.14.0) say a parent does not wait for its subtests and cancels the ones still running ✅[^t22][^t24][^t25][^t26]. The Node 24.0.0 release notes say the runner now waits for subtests automatically ✅[^rel], and 24.22.1, 25.7.0 and 26.14.0 waited in the lab while 22.23.4 cancelled ✅[^lab]. Keep `await t.test(...)` anyway: code that awaits works the same on all four.
- **Node 26 additions the lab did not run.** The 26.14.0 pages also document `--test-coverage-include-all` (added 26.7.0, Stability 1; `coverageIncludeAll` in `run()`), which reports never-loaded source files at zero coverage; the mock shorthands `mockReturnValue`, `mockResolvedValue`, `mockRejectedValue` and `mockThrownValue` (26.14.0); and the mock call assertions `t.assert.called`, `callCount`, `lastCalledWith` and `nthCalledWith` (26.12.0) ✅[^t26][^c26].
- **Do not parse built-in reporter output.** The docs say the reporters' output may change between versions; a custom reporter or the `TestsStream` events from `run()` are the stable interface ✅[^t24]. This lab's own reporter, `reporters/lines.mjs` (56 lines), is an example.
- **Why `.snapshot` files survive CRLF and `fileSnapshot` files do not.** The runner evaluates a `.snapshot` file as JavaScript (`vm.runInContext`) and compares `fileSnapshot` files byte for byte with `strictEqual` ✅[^src]; JavaScript turns `<CR><LF>` inside a template literal into `<LF>` ✅[^ecma]. With `core.autocrlf=true` on Windows, mark `fileSnapshot` files `eol=lf` in `.gitattributes`.
- **npm scripts on Windows run through `cmd.exe`** (npm's `script-shell` default) ✅[^npm], so a script `"node --test '**/*.spec.mjs'"` in `package.json` ran 0 tests and exited 0 under `npm run` on all four Windows lines (npm 10.9.9, 11.19.1, 11.10.1, 11.21.3), while the unquoted and `\"...\"` forms ran all 3 files ✅[^lab]. In the Linux containers (npm 11.19.1 and 11.21.3, `sh`) the quoted forms ran 3 files and the unquoted one 1 ✅[^alpine]. Use escaped double quotes (`\"test/**/*.test.js\"`) or no glob at all.
- **Exit codes seen:** 0 (all passed, or nothing matched), 1 (a test failed, a threshold was missed, or a named file is missing), 7 (a reporter module failed to load; on 26.14.0 also `node --test-forbid-only file.mjs` on a file with `only`), 9 (unknown flag) ✅[^lab].
- **Reproduce:** `node run-lab.mjs <path to node.exe> win-<version>` from the lab folder; for the container: `docker run --rm --network none -v "<lab folder>:/lab" -w /lab node:24.22.1-alpine node run-lab.mjs /usr/local/bin/node alpine-24.22.1 --work /tmp/work` (for 26.14.0, `node:26.14.0-alpine` and the label `alpine-26.14.0`). The lab README lists the cases.

## Takeaways
- Pin the minimum Node.js version for each test feature you use (`expectFailure` 24.14 / 25.5, randomize and tags 24.16 / 24.19 and not 25.7, global setup 24.0, `--test-forbid-only` 26.14, a folder argument to `node --test` 26.8); a newer major number does not mean the feature is there. [rule-candidate]
- On Node 26.14 or later, run CI with `--test-forbid-only` (or `run({ forbidOnly: true })`) so a committed `only` fails the run; on 22, 24 and 25 the flag stops the run with exit 9 and `run()` ignores the option. [rule-candidate]
- Always `await t.test(...)`; Node 22 cancels subtests that are not awaited. [rule-candidate]
- Quote test globs with double quotes in anything `cmd.exe` or a POSIX shell runs, `package.json` scripts included, and fail CI when a run reports 0 tests. [rule-candidate]
- Pass custom reporters and `mock.module` specifiers as relative paths or `file://` URLs, never as absolute Windows paths. [rule-candidate]
- Keep `fileSnapshot` files LF-only (`.gitattributes` `eol=lf`); `.snapshot` files tolerate CRLF.
- Treat coverage gates as experimental (Stability 1): pin the Node.js version in CI and remember that Node 22 counts test files.

## Verification status
- Verified: 148 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [Node.js v22.23.4 docs: Test runner](https://nodejs.org/docs/v22.23.4/api/test.html) — Node.js project, 2026 (read 2026-12-03 as the page's Markdown source `test.md` of the same URL path). Backs: stability markers, MockTimers Stability 1, default reporter `tap` on non-TTY, subtest cancellation wording. [^t22]
- [Node.js v24.22.1 docs: Test runner](https://nodejs.org/docs/v24.22.1/api/test.html) — Node.js project, 2026 (read in full 2026-12-03). Backs: every 24.22.1 "added" version and stability marker, hooks, mocking, snapshots, coverage, reporters, `run()` options, events, tags, randomize, global setup, `context.workerId`. [^t24]
- [Node.js v25.7.0 docs: Test runner](https://nodejs.org/docs/v25.7.0/api/test.html) — Node.js project, 2026 (read 2026-12-03). Backs: 25.7.0 sections present and absent, `expectFailure` added 25.5.0, `mock.module` options, `run()` `env` added 25.6.0. [^t25]
- [Node.js v26.14.0 docs: Test runner](https://nodejs.org/docs/v26.14.0/api/test.html) — Node.js project, 2026 (read 2026-12-03 as the current page, `https://nodejs.org/api/test.html`, which served v26.14.0, and again the same day as the versioned Markdown source `test.md`). Backs: the `forbidOnly` option of `run()` (26.14.0) and the `only` tests section; every 26.14.0 stability marker (watch mode Stable since 26.14.0, coverage Stability 1, tags and randomize Stability 1.0); added versions on the 26 line (randomize 26.1.0, tags and `testTagFilters` 26.2.0, `context.workerId` 25.8.0, mock shorthands 26.14.0, mock call assertions 26.12.0, `coverageIncludeAll`); `mock.module` options and its flag; the default patterns; the subtest wording; tracing channels and OpenTelemetry sections. [^t26]
- [Node.js v22.23.4 docs: Command-line API](https://nodejs.org/docs/v22.23.4/api/cli.html) — Node.js project, 2026. Backs: `--experimental-test-isolation`, snapshots stable in 22.13.0, threshold flags added 22.8.0. [^c22]
- [Node.js v24.22.1 docs: Command-line API](https://nodejs.org/docs/v24.22.1/api/cli.html) — Node.js project, 2026. Backs: every `--test-*` flag's text, `--test-isolation` rename in 23.6.0, `--watch` stable in 22.0.0, `--allow-worker` with module mocks. [^c24]
- [Node.js v25.7.0 docs: Command-line API](https://nodejs.org/docs/v25.7.0/api/cli.html) — Node.js project, 2026. Backs: flags present on 25.7.0 (no randomize, no tag filter). [^c25]
- [Node.js v26.14.0 docs: Command-line API](https://nodejs.org/docs/v26.14.0/api/cli.html) — Node.js project, 2026 (read 2026-12-03 as the Markdown source `cli.md`). Backs: `--test-forbid-only` added 26.14.0 and its rules (either isolation mode, takes precedence over `--test-only`, not suppressed by name filters, `todo` or `expectFailure`, a skipped callback is not checked); flags present on 26.14.0 (`--test-isolation`, `--test-rerun-failures`, coverage thresholds Stability 1); `--test-coverage-include-all` added 26.7.0. [^c26]
- [Node.js 24 changelog](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V24.md) — Node.js project, living (read 2026-12-03). Backs: 24.0.0 "automatically waits for subtests to finish" (PR #56664), release dates of 24.14.0, 24.16.0, 24.19.0, 24.22.1. [^rel]
- [Node.js 25 changelog](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V25.md) — Node.js project, living (read 2026-12-03). Backs: 25.7.0 released 2026-02-24. [^rel25]
- [Node.js 26 changelog](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V26.md) — Node.js project, living (read 2026-12-03). Backs: 26.14.0 released 2026-11-30 as LTS 'Lithium', with "add option to forbid exclusive tests" (PR #66578) and "mark test runner watch mode as stable" (PR #66708); 26.8.0 (2026-08-26) with "restore directory search for --test" (PR #64637) and "extend tag filter with boolean expression DSL" (PR #63054); randomization (PR #61747) in 26.1.0 and tags (PR #63221) in 26.2.0. [^rel26]
- [Node.js source, `lib/internal/test_runner/` at v24.22.1](https://github.com/nodejs/node/tree/v24.22.1/lib/internal/test_runner) — Node.js project, 2026; with the same files at v22.23.4 and v25.7.0, and `lib/internal/fs/glob.js` at v24.22.1. Backs: `kDefaultPattern` and the `node_modules` exclusion (`utils.js`, `runner.js`), sorted file list and `Could not find`, `run()` default coverage exclusion only in 24.22.1's `runner.js`, snapshot loading with `vm.runInContext` and `fileSnapshot` compare with `strictEqual` (`snapshot.js`), glob options `windowsPathsNoEscape: true` and `nocase` on Windows and macOS. [^src]
- [Node.js source, `lib/internal/test_runner/runner.js` at v26.14.0](https://github.com/nodejs/node/blob/v26.14.0/lib/internal/test_runner/runner.js) — Node.js project, 2026 (read 2026-12-03). Backs: `createTestFileList` turns a directory argument into `<dir>/` plus the default pattern and still sorts the file list; `run()` passes `--test-forbid-only` (or `--no-test-forbid-only`) to child processes when its `forbidOnly` differs from the flag; `run()` sets the default coverage exclusion. [^src26]
- [ECMAScript 2027 draft, 12.9.6 Template Literal Lexical Components](https://tc39.es/ecma262/multipage/ecmascript-language-lexical-grammar.html#sec-template-literal-lexical-components) — Ecma TC39, living. Backs: `<CR><LF>` normalized to `<LF>` in template literals. [^ecma]
- [npm config: script-shell](https://docs.npmjs.com/cli/v11/using-npm/config#script-shell) — npm, living. Backs: npm scripts default to `cmd.exe` on Windows. [^npm]
- `research/js-runtime/node-test-lab-2026-12-03/` — the lab, run 2026-12-03 on Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel i7-10750H, with the official Node.js Windows x64 builds 22.23.4, 24.22.1, 25.7.0 and 26.14.0 and the npm each bundles (10.9.9, 11.19.1, 11.10.1, 11.21.3), `cmd.exe`, PowerShell 7.6.9 and Git for Windows 2.56.0 Bash: `run-lab.mjs`, fixtures, `reporters/lines.mjs`, outputs in `out/win-<version>/<case>.txt` (the `forbidonly` case was added for 26.14.0 and run on all four). Backs: every "measured" cell. [^lab]
- `research/js-runtime/node-test-lab-2026-12-03/out/alpine-24.22.1/` — the same driver in `node:24.22.1-alpine` (sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53), linux/amd64, Docker Desktop 29.9.2, `--network none`, work folder `/tmp/work`, shell `/bin/sh` (BusyBox); and `out/alpine-26.14.0/`, the same in `node:26.14.0-alpine` (sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f, Alpine 3.24.4, npm 11.21.3). Backs: the Linux side of every Windows-versus-Linux row. [^alpine]

## Related
- [js-runtime index](index.md)
- [node-type-stripping.md](node-type-stripping.md) — running `.ts` test files directly
- [promise-rejections.md](promise-rejections.md) — unhandled rejections, which the runner reports as failures of a finished test
- [abort-signal.md](abort-signal.md) — `t.signal` and cancelling work inside a test
- [windows-home-links-and-modes.md](windows-home-links-and-modes.md) — other Windows path behaviour in Node 24
