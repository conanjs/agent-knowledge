---
schema: knowledge-doc/v1
type: concept
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.1 (edition 2024), Windows 11 x64 native lab of 2026-12-12 (x86_64-pc-windows-msvc)", "Lab versions, each the latest release on crates.io on 2026-12-12: cargo-nextest 0.9.152, insta 1.49.0, cargo-insta 1.49.0, mockall 0.15.0", "Lab of 2026-12-13, same machine and toolchain: cargo-llvm-cov 0.9.4 (latest on crates.io) with the stable llvm-tools component, and for doctest coverage the nightly-2026-12-02 toolchain (rustc 1.102.0-nightly, 852931e6d 2026-12-01) with its llvm-tools component; testcontainers 0.27.3 through testcontainers-modules 0.15.0 (latest; it requires the 0.27 line, while testcontainers itself was at 0.29.2) with the redis:5.0 image, on Docker Desktop 4.96.3 (engine 29.9.2, Linux containers)"]
last-verified: 2026-12-13
last-updated: 2026-12-13
tags: [rust, testing, cargo-nextest, process-per-test, retries, flaky-tests, partitioning, fail-fast, doctests, insta, snapshot-testing, redactions, cargo-insta, mockall, automock, mocking, cargo-llvm-cov, coverage, testcontainers]
ranked-sources: true
---

# Rust test tooling: nextest, insta, mockall, coverage and testcontainers

## Summary
**TL;DR:** Five tools sit on top of `cargo test` in production Rust projects. **cargo-nextest** runs each test in its own process: in the lab, 8 tests showed 8 process IDs under nextest and 1 under `cargo test`, a test that relied on process-global state passed only under nextest, `--retries 2` turned a once-failing test into `FLAKY 2/3` with exit code 0, and nextest listed no doctests ✅[^lab] ✅[^nextest-how] ✅[^nextest-coverage]. Process-per-test costs start-up time on Windows: the same 11 tests took 1.16–1.18 s of wall time against 0.60–0.63 s for `cargo test` ✅[^lab] ✅[^nextest-why]. **insta** stores expected output in `.snap` files: a first run failed and wrote `.snap.new` files, `cargo insta accept` turned them into `.snap`, a changed output failed with a diff, and with `CI=true` it failed without writing anything ✅[^lab] ✅[^insta]. **mockall** generates `Mock<Trait>` types whose expectations panic with messages such as `MockUserRepo::find(8): No matching expectation found` ✅[^lab] ✅[^mockall]. **cargo-llvm-cov** measured 69.40% region, 70.00% function and 67.37% line coverage on the lab library, the same under `cargo test` and nextest, and skipped the doctest unless `--doctests`, which failed on stable; on a nightly toolchain `--doctests` ran the doctest and raised the numbers to 71.64%, 75.00% and 70.53% ✅[^lab] ✅[^llvm-cov]. **testcontainers** 0.27.3 started a Redis container in 43.05 s when the image had to be pulled and in 0.44–0.53 s once it was local (single runs), and removed it when the handle was dropped ✅[^lab].
**Versions:** cargo-nextest 0.9.152, insta and cargo-insta 1.49.0 and mockall 0.15.0 ran with Rust 1.100.1 natively on Windows 11 x64 on 2026-12-12; cargo-llvm-cov 0.9.4 (stable 1.100.1, and nightly-2026-12-02 for doctests) and testcontainers 0.27.3 (through testcontainers-modules 0.15.0, on Docker Desktop) on the same machine on 2026-12-13.
**Use this when:** you choose a test runner for CI, add snapshot tests, mock a trait in unit tests, measure coverage, or start a database in a container for an integration test.
**Not this doc:** test kinds, `#[should_panic]`, `--test-threads` and proptest → [testing.md](testing.md); `#[track_caller]`, doctest pitfalls, paused Tokio time and raw `-C instrument-coverage` → `rust/best-practices/tests-and-documentation.md`; fuzzing and sanitizers → `rust/best-practices/fuzzing-and-sanitizers.md`; pinning legacy behaviour before a change → `testing/characterization-tests.md`.

## Problem
`cargo test` alone leaves four gaps in a growing codebase. Tests share one process, so a test that sets a global, an environment variable or a singleton changes what the next test sees, and one crash ends the whole binary. A flaky test fails the build with no record that it was flaky. Long expected outputs (rendered text, JSON, `Debug` dumps) are copied by hand into `assert_eq!` and rot. Code that calls a database or a clock needs a stand-in, and writing one per trait by hand is slow. Coverage and real-database tests need extra tooling and setup.

## Mental model
**Analogy:** `cargo test` is one exam hall where every student sits together: one student shouting (a crash) or rearranging the desks (global state) disturbs everyone. nextest gives each student a separate room and can let a student retake the exam once (retry), at the cost of walking more students through more doors (process start-up). insta is a photo archive: the first run takes the picture, a human approves it, later runs compare against it. mockall is a stunt double with a script: it says exactly the lines it was given and complains loudly when the scene goes differently.

**Artifact:** the lab's commands and the one line each printed ✅[^lab]:
```text
cargo test -p testing-lab --test runner            → distinct PIDs: 1 of 8 tests
cargo nextest run -p testing-lab --test runner     → distinct PIDs: 8 of 8 tests
cargo nextest run ... --retries 2 flaky            → FLAKY 2/3 [   0.019s] (1/1) testing-lab::runner flaky_once
cargo test -p testing-lab --test snapshots         → stored new snapshot ...snapshots__receipt_text.snap.new
```

## How it works

### 1. cargo-nextest: a process per test
1. **Two phases.** nextest first builds every test binary and asks each one for its list of tests, then runs each test in a separate process, many in parallel, collecting results per test and retrying failures if asked ✅[^nextest-how]. `cargo test` instead runs each test binary one after another, and the binary runs its own tests on threads ✅[^cargo-test].
2. **Why processes.** Separate processes isolate global state and singletons, keep one segfault from taking down other tests, and let nextest time out and kill a single test with operating-system primitives ✅[^nextest-why]. The costs: shared in-memory state (a cache, an in-process server) has to move to disk or out of process, and process creation is slow on Windows ✅[^nextest-why].
3. **Retries.** `--retries N`, `NEXTEST_RETRIES` or `retries = N` in `.config/nextest.toml` rerun a failing test up to N more times; a test that passes on a retry is marked flaky and, by default, counts as passed (`--flaky-result fail` changes that); per-test overrides use a filter expression ✅[^nextest-retries].
4. **Fail-fast.** By default nextest starts no new tests after the first failure and lets running ones finish; `--no-fail-fast` equals `--max-fail=all` ✅[^nextest-running]. `cargo test` stops after the first test executable that fails, and its `--no-fail-fast` runs the remaining executables ✅[^cargo-test]; in the lab the failing `--lib` executable still ran all 6 of its tests, 3 of which failed ✅[^lab].
5. **Partitioning for CI.** `--partition slice:m/n` deals tests round-robin into n buckets (added in 0.9.127), `hash:m/n` places each test by a hash of its binary and name so buckets stay stable when tests are added, and `count:m/n` is deprecated ✅[^nextest-partition].
6. **No doctests.** nextest does not run doctests; run `cargo test --doc` next to it ✅[^nextest-coverage].
7. **Installing.** `cargo install --locked cargo-nextest`; without `--locked` the build fails, and building needs Rust 1.91 or later ✅[^nextest-install]. The lab build took 6 min 6 s ✅[^lab].

### 2. insta: snapshot tests
1. **Macros.** `assert_snapshot!` (strings) and `assert_debug_snapshot!` (`Debug` output) need no feature; `assert_json_snapshot!` and `assert_yaml_snapshot!` should be enabled with the `json` and `yaml` features (both are still on by default in a limited, legacy form that warns when not opted in), and the serde-based ones need `Serialize` ✅[^insta]. Snapshots are `.snap` files in a `snapshots` folder next to the test ✅[^insta]; the lab's were named `snapshots__<test name>.snap` ✅[^lab].
2. **What a failing run writes.** `INSTA_UPDATE` decides: `auto` (default) behaves as `no` in CI and as `new` elsewhere; `new` writes `.snap.new` files for review; `always` overwrites `.snap` files; `unseen` is `always` for new snapshots and `new` for existing ones; `no` writes nothing; `force` rewrites even passing snapshots ✅[^insta]. insta treats a run as CI when `CI` is set to anything except `false`, `0` or empty, or, with `CI` unset, when `TF_BUILD` is set ✅[^insta-ci-src].
3. **Reviewing.** `cargo insta review` walks through pending snapshots one by one; `accept` and `reject` apply to all of them; `cargo insta test` runs the tests forcing snapshot assertions to pass so every new snapshot is collected, with `--review`, `--accept`, `--unreferenced` and `--test-runner nextest` options ✅[^insta-cli]. `cargo insta accept` takes `--manifest-path`, not `-p` ✅[^lab].
4. **Redactions.** With the `redactions` feature, selectors such as `".id"`, `"[]"` or `".**"` replace changing values (ids, timestamps) in serde-based snapshots; dynamic, sorted and rounded redactions exist too ✅[^insta-redactions]. Inline snapshots (`assert_snapshot!(value, @"...")`) keep the expected text in the source file and write `.pending-snap` files on failure ✅[^insta].

### 3. mockall: generated mocks
1. **`#[automock]`** on a trait generates `MockTrait` with one `expect_<method>()` per method ✅[^mockall]. Each expectation takes a matcher (`with(eq(7))`, or `withf(|id, name| …)` for a closure), a result (`returning`, `return_const`, `return_once`) and a count (`times(n)`, `never()`); without `times`, any number of calls is allowed ✅[^mockall].
2. **Matching and order.** Expectations for one method are tried first-in, first-out and the first match wins; a call that matches none panics ✅[^mockall]. A `Sequence` with `in_sequence(&mut seq)` enforces order across methods and even across mock objects ✅[^mockall]. `checkpoint()` verifies call counts early ✅[^mockall]; without it, the lab's unmet `times(1)` panicked when the mock was dropped at the end of the test ✅[^lab].
3. **Limits.** Generic methods with `'static` type parameters get generic `expect_*` methods (usually called with a turbofish); non-`'static` ones need `#[concretize]`, which has many restrictions ✅[^mockall]. Async traits are partly supported (native `async fn` in traits since Rust 1.75, and the `async_trait` crate, with `#[automock]` placed before `#[async_trait]`); methods returning `impl Future` expect a `Pin<Box<dyn Future>>` from `returning` ✅[^mockall]. External traits, several traits on one struct, and derives such as `Clone` need the `mock!` macro ✅[^mockall]. Mock objects are always `Send`; non-`Send` arguments or returns use `_st` variants ✅[^mockall].

### 4. Coverage with cargo-llvm-cov
1. **What it wraps.** cargo-llvm-cov wraps rustc's `-C instrument-coverage` and runs `cargo test`, `cargo run` or `cargo nextest` under it; it needs the `llvm-tools-preview` rustup component ✅[^llvm-cov]. The lab runs printed `info: cargo-llvm-cov currently setting cfg(coverage)`; `--no-cfg-coverage` turns that off ✅[^lab] ✅[^llvm-cov]. The manual workflow without the wrapper is `RB-T8` in `rust/best-practices/tests-and-documentation.md`.
2. **When the component is missing.** cargo-llvm-cov 0.9.4 printed ``I will run `rustup component add llvm-tools-preview --toolchain stable-x86_64-pc-windows-msvc` … Proceed? [Y/n]``; in the lab script stdin was at end of file, the empty answer counted as yes, and it downloaded the component and went on ✅[^lab]. On the installed `1.100.0` toolchain, which had no `llvm-tools`, answering `n` made it abort, and `CARGO_LLVM_COV_SETUP=no` gave ``error: failed to find llvm-tools-preview, please install llvm-tools-preview with `rustup component add …` ``, both with exit code 1 and nothing installed ✅[^lab]. `CARGO_LLVM_COV_SETUP` controls this ✅[^llvm-cov]: `yes` installs without asking, and so does an unset variable when `CI` or `TF_BUILD` is set ✅[^llvm-cov-src].
3. **Reports.** The default report is a table per file with regions, functions, lines and branches ✅[^lab]. `--lcov --output-path lcov.info` writes an lcov file, `--html` writes `target/llvm-cov/html` and `--open` opens it; `--no-report` runs can be merged later with `cargo llvm-cov report` ✅[^llvm-cov]. In the lab the HTML report was `index.html`, `style.css`, `control.js` and one page per source file under `coverage/`, at a path ending in the file's own path (`…/testing-lab/src/lib.rs.html`; the output redacts the folders before it) ✅[^lab].
4. **nextest.** `cargo llvm-cov nextest` calls `cargo nextest run` ✅[^llvm-cov]; on the lab library it ran 17 tests and reported the same numbers as the `cargo test` run ✅[^lab].
5. **Doctests.** They are off by default because their coverage needs nightly-only features ✅[^llvm-cov]: the default run executed the three test binaries and no `Doc-tests` step ✅[^lab]. On stable, `--doctests` warned `--doctests flag requires nightly toolchain` and rustdoc then failed with ``the option `Z` is only accepted on the nightly compiler``, exit code 1 ✅[^lab]. With nextest, the docs run `cargo llvm-cov --no-report nextest`, then `--no-report --doc`, then `report --doctests --lcov --output-path lcov.info` ✅[^nextest-coverage]; on stable the `--doc` step failed the same way and `report --doctests` warned and still wrote a report ✅[^lab]. On `nightly-2026-12-02`, after `rustup component add llvm-tools-preview --toolchain nightly-2026-12-02`, `cargo +nightly-2026-12-02 llvm-cov -p testing-lab --doctests` printed `warning: --doctests option is unstable`, ran `Doc-tests testing_lab` (`1 passed`) and exited 0; the doctest covered `add`, so missed functions went from 6 to 5 ✅[^lab]. Without `--doctests` the same nightly reported exactly the stable numbers ✅[^lab]. The nextest sequence was not repeated on nightly.

### 5. testcontainers
1. **Crates.** testcontainers-rs starts Docker containers from tests, with `AsyncRunner` and `SyncRunner` APIs; the core crate provides only `GenericImage` and `GenericBuildableImage`, and ready-made images such as databases come from the community crate `testcontainers-modules` ✅[^testcontainers]. testcontainers-modules 0.15.0 pulled in testcontainers 0.27.3, not the newest 0.29.2, so the lab imported the core types through its re-export `testcontainers_modules::testcontainers`; the features `redis` and `blocking` gave the Redis module and `SyncRunner` ✅[^lab].
2. **Lifecycle.** A container is removed when its handle is dropped; `TESTCONTAINERS_COMMAND=keep` keeps it ✅[^testcontainers]. In the lab, `docker ps -a` found no container after each test, the drop took 0.31–0.41 s, and with `keep` the container was still `Up` after the test until removed by hand ✅[^lab].
3. **Docker host.** It resolves a Docker host or socket, so a test needs a running Docker engine and the images ✅[^testcontainers]. On Docker Desktop for Windows it connected with no `DOCKER_HOST` set; with `DOCKER_HOST` pointing at a closed port or a missing named pipe, `start()` returned an error and the lab test, which unwraps it, panicked: with testcontainers 0.27.3 it failed, it was not skipped ✅[^lab].

## Worked example
One lab session on Windows 11 x64 (Rust 1.100.1, cargo-nextest 0.9.152, insta and cargo-insta 1.49.0, mockall 0.15.0), package `testing-lab` in `research/rust/rust-testing-deploy-tls-2026-12-12/`, all steps from `scripts/testing.sh` ✅[^lab].

**Runner comparison** (`tests/runner.rs`: 8 tests that sleep 300 ms and log their process ID, plus 3 quick tests; 3 runs each after building):

| Step | `cargo test` | `cargo nextest run` |
|---|---|---|
| Distinct process IDs for the 8 sleeping tests | 1 | 8 |
| Runner-reported time | `finished in 0.30s` (×3) | `Summary [   0.436s]`, `0.445s`, `0.430s` |
| Wall time including Cargo (`time`) | 0.629 s, 0.610 s, 0.603 s | 1.176 s, 1.182 s, 1.162 s |
| Two tests that each assert they touched a static counter first (`LAB_GLOBAL=1`) | one fails: `global_two saw COUNTER=1: another test in this process ran first`, exit 101 | both pass, exit 0 |
| Test that fails only on its first run | `FAILED`, exit 101 | `--retries 2`: `TRY 1 FAIL`, `TRY 2 PASS`, `1 passed (1 flaky)`, `FLAKY 2/3`, exit 0 |
| One planted failure, `-j 1` | — | default: `4/12 tests run`, `8/12 tests were not run due to test failure`, exit 100; `--no-fail-fast`: `12 tests run: 11 passed, 1 failed`, exit 100 |
| Failures in two test executables (`--lib`, `--test runner`) | default: stopped after `--lib`; `--no-fail-fast`: ran both, `error: 2 targets failed`, exit 101 | — |
| `--partition` over the 11 runner tests | — | `slice:1/2` 6, `slice:2/2` 5, `hash:1/2` 7, `hash:2/2` 4, `count:1/2` 6 tests |
| Doctest in `src/lib.rs` | `cargo test --doc`: `1 passed` | `cargo nextest list`: 17 tests, none a doctest |

**insta cycle** (`tests/snapshots.rs`: a text receipt, a `Debug` dump, and JSON with `.id` and `.created_at` redacted):

| Step | Output | Files in `tests/snapshots/` |
|---|---|---|
| 1. First `cargo test` | 3 tests `FAILED`, `stored new snapshot …snap.new` ×3 | 3 × `.snap.new` |
| 2. `cargo insta accept -p testing-lab`, then `--manifest-path testing-lab/Cargo.toml` | `-p`: `error: unexpected argument '-p' found`; `--manifest-path`: exit 0, JSON shows `"id": "[id]"`, `"created_at": "[timestamp]"` | 3 × `.snap` |
| 3. Second `cargo test` | `3 passed` although the id and time differ on every run | unchanged |
| 4. Footer added to the receipt (`LAB_RECEIPT_V2=1`) | `receipt_text` fails with a `-old snapshot` / `+new results` diff adding `Thank you!` | `.snap.new` for the receipt; `cargo insta reject` removed it |
| 5. Same change with `CI=true` | same failure and diff | no `.snap.new` written |
| 6. Same change with `cargo insta test` | `3 passed`, then `info: 1 snapshot to review`, exit 1 | `.snap.new` for the receipt |

**mockall failures** (`cargo test --lib -- --ignored`):

| Test | Panic message |
|---|---|
| `find` expected with `eq(7)`, called with 8 | `MockUserRepo::find(8): No matching expectation found` |
| `save` expected `times(1)`, never called | `MockUserRepo::save: Expectation(<anything>) called 0 time(s) which is fewer than expected 1` |
| `audit.record` first in the sequence, `find` called first | `MockUserRepo::find(1): Method sequence violation` |

**Coverage and containers** (a second session on 2026-12-13, same machine: `scripts/coverage.sh` with cargo-llvm-cov 0.9.4, and `scripts/containers.sh` with testcontainers 0.27.3, testcontainers-modules 0.15.0 and Docker Desktop 4.96.3) ✅[^lab]:

| Step | Result |
|---|---|
| `cargo llvm-cov -p testing-lab` (lib, `runner` and `snapshots` tests) | `src/lib.rs`: 134 regions, 41 missed (69.40%); 20 functions, 6 missed (70.00%); 95 lines, 31 missed (67.37%); branches `-` |
| `cargo llvm-cov nextest -p testing-lab` | `17 tests run: 17 passed, 4 skipped`, the same coverage numbers |
| `--lcov --output-path target/llvm-cov/lcov.info` | 4,222 bytes, one `SF` record: `FNF:20`, `FNH:14`, `LF:95`, `LH:64` |
| `--doctests` on stable | rustdoc errors on `-Z`, `--persist-doctests` and `--merge-doctests`, exit code 1 |
| `cargo +nightly-2026-12-02 llvm-cov -p testing-lab`, without and with `--doctests` | without: 69.40% / 70.00% / 67.37%, as on stable; with: `Doc-tests testing_lab` `1 passed`, 38 regions missed (71.64%), 5 functions missed (75.00%), 28 lines missed (70.53%), exit code 0 |
| Redis test, run 1 (`redis:5.0` not present) | `start()` 43.05 s, test 45.49 s, `docker ps -a`: 0 containers afterwards |
| Runs 2 and 3 (image present) | `start()` 0.53 s and 0.44 s, test 2.95 s and 2.92 s, 0 containers afterwards |
| `TESTCONTAINERS_COMMAND=keep` | drop 0.00 s; container `Up 3 seconds` after the test |
| `DOCKER_HOST=tcp://127.0.0.1:1` | test run 2.04 s, panic: `Client(CreateContainer(HyperLegacyError { … ConnectionRefused …`, test `FAILED` |
| `DOCKER_HOST=npipe:////./pipe/no_such_pipe` | test run 0.01 s, panic: `… Os { code: 2, kind: NotFound, message: "The system cannot find the file specified." }` |

The timings are single runs on one laptop; the 43 s is mostly the image download and depends on the network.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| CI runs only `cargo nextest run` | Doctests never run ✅[^lab] | nextest does not support doctests ✅[^nextest-coverage]; add `cargo test --doc` |
| Retries hide a real regression | A test that passes on retry is green by default ✅[^lab] | Flaky tests count as passed unless `--flaky-result fail` ✅[^nextest-retries] |
| `--partition count:m/n` | Still ran in 0.9.152 with no warning in the output ✅[^lab] | Deprecated in the docs in favour of `slice` (even) and `hash` (stable) ✅[^nextest-partition] |
| Many tiny tests on Windows | nextest slower than `cargo test` (about 1.2 s vs 0.6 s wall time for 11 tests) ✅[^lab] | Process creation is slow on Windows ✅[^nextest-why] |
| insta snapshot test in CI with a stale snapshot | Fails and writes no `.snap.new` ✅[^lab] | `auto` acts as `no` when `CI` is set ✅[^insta] ✅[^insta-ci-src] |
| `CI=false` set by a CI system | insta treats the run as local and writes `.snap.new` ✅[^insta] | `false`, `0` and empty mean "not CI" ✅[^insta-ci-src] |
| `cargo insta test` with pending snapshots | Tests show as passed, the command exits 1 ✅[^lab] | It forces snapshot assertions to pass to collect them ✅[^insta-cli] |
| Mock expectation never met and no `checkpoint()` | Panic when the mock is dropped at the end of the test ✅[^lab] | `checkpoint()` checks counts earlier ✅[^mockall] |
| Mocking a trait from another crate | Needs `mock!` instead of `#[automock]` ✅[^mockall] | `#[automock]` is an attribute on the trait definition ✅[^mockall] |
| Coverage of doctests | Left out by default; `--doctests` on stable failed in rustdoc with exit code 1; on nightly-2026-12-02 it ran the doctest and line coverage rose from 67.37% to 70.53% ✅[^lab] | Needs nightly-only features ✅[^llvm-cov]; with nextest, a separate `--doc` run is merged into the report ✅[^nextest-coverage] |
| `cargo llvm-cov` without `llvm-tools-preview`, stdin at end of file | Took the empty answer as yes and installed the component ✅[^lab] | The prompt defaults to yes, and in CI it does not ask ✅[^llvm-cov-src]; set `CARGO_LLVM_COV_SETUP=no` to fail instead ✅[^lab] |
| testcontainers 0.27.3 test with Docker unreachable | Panics in `start()` and fails; it is not skipped ✅[^lab] | The runner returns a client error that the test unwraps ✅[^lab] |
| First run on a machine without the image | 43.05 s for `start()` against 0.44–0.53 s later, one run each ✅[^lab] | The image is pulled on first use ✅[^lab] |
| `TESTCONTAINERS_COMMAND=keep` | The container keeps running after the test ✅[^lab] | `keep` skips the removal on drop ✅[^testcontainers]; remove it by hand |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `cargo nextest run` | Isolation per test, retries with flaky reporting, partitions, per-test timeouts ✅[^nextest-why] ✅[^nextest-retries] | Separate install; no doctests; process start-up (slower in the lab's Windows run) ✅[^lab] |
| `cargo test` | Built in; runs doctests; fast start on Windows ✅[^lab] | Shared process; stops after the first failing executable ✅[^cargo-test] |
| insta snapshots | Large outputs reviewed as diffs; redactions for unstable fields ✅[^insta-redactions] | A separate CLI, `cargo-insta`, to review ✅[^insta-cli]; accepting without reading the diff defeats the test |
| mockall | Expectations, counts and order generated from the trait ✅[^mockall] | Generic and non-`'static` methods need workarounds ✅[^mockall]; tests couple to call order |
| Hand-written fake | No macro limits | Written and maintained per trait |
| testcontainers | Real database or broker per test, removed on drop ✅[^testcontainers] ✅[^lab] | Needs a Docker engine and the images in CI ✅[^testcontainers]; a first pull cost 43 s in the lab ✅[^lab] |

## Takeaways
- In CI, run `cargo nextest run` and `cargo test --doc` together ✅[^nextest-coverage]. [rule-candidate]
- Keep retries low and turn on `--flaky-result fail` (or review flaky reports) so retries do not hide regressions ✅[^nextest-retries].
- Use `slice` or `hash` partitions, not `count` ✅[^nextest-partition].
- Redact ids and timestamps in snapshots instead of fixing them in production code ✅[^insta-redactions]. [rule-candidate]
- Let CI fail on snapshot changes and review them locally with `cargo insta review` ✅[^insta] ✅[^insta-cli].
- Call `checkpoint()` or set exact `times(n)` on mocks whose call count matters ✅[^mockall].
- Install `llvm-tools-preview` explicitly in CI images, or set `CARGO_LLVM_COV_SETUP`, so coverage runs never download it unannounced ✅[^llvm-cov] ✅[^llvm-cov-src].
- Pull testcontainers images before the test step, so a slow download does not count against test timeouts ✅[^lab].

## Verification status
- Verified: 125 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-13

## References
- Lab: `testing-lab/` (library, `tests/runner.rs`, `tests/snapshots.rs`, accepted snapshots), `scripts/testing.sh` and the outputs `out/test_*.txt`, `out/insta_*.txt`, `out/tools_install.txt`, `out/toolchain.txt` and `out/versions.txt`, run on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.1; `scripts/coverage.sh` (`out/coverage_1..4_*.txt`), `scripts/coverage_nightly.sh` (`out/coverage_5_nightly_doctests.txt`, with cargo-llvm-cov reinstalled per `out/tools_install_3.txt`), `containers-lab/tests/redis.rs` with `scripts/containers.sh` (`out/containers_testcontainers.txt`) and `out/tools_install_2.txt`, `out/versions_2.txt` and `out/docker_images_2.txt`, run on 2026-12-13 on the same machine with Docker Desktop 4.96.3. Programs, lock file and outputs: [`research/rust/rust-testing-deploy-tls-2026-12-12/`](../../../research/rust/rust-testing-deploy-tls-2026-12-12/README.md). [^lab]
- [cargo test](https://doc.rust-lang.org/cargo/commands/cargo-test.html) — The Cargo Book, living. Rank 1. Backs: How it works §1, Trade-offs (executables run serially, `--no-fail-fast`). [^cargo-test]
- [How nextest works](https://nexte.st/docs/design/how-it-works/) — nextest project, living. Rank 1. Backs: Summary, How it works §1. [^nextest-how]
- [Why process-per-test?](https://nexte.st/docs/design/why-process-per-test/) — nextest project, living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs. [^nextest-why]
- [Retries and flaky tests](https://nexte.st/docs/features/retries/) — nextest project, living. Rank 1. Backs: How it works §1, Edge cases, Trade-offs, Takeaways. [^nextest-retries]
- [Running tests](https://nexte.st/docs/running/) — nextest project, living. Rank 1. Backs: How it works §1 (fail-fast, `--max-fail`). [^nextest-running]
- [Partitioning and sharding runs](https://nexte.st/docs/ci-features/partitioning/) — nextest project, living. Rank 1. Backs: How it works §1, Edge cases, Takeaways. [^nextest-partition]
- [Test coverage](https://nexte.st/docs/integrations/test-coverage/) — nextest project, living. Rank 1. Backs: How it works §1 and §4, Edge cases, Takeaways (no doctests; coverage with nextest). [^nextest-coverage]
- [Installing from source](https://nexte.st/docs/installation/from-source/) — nextest project, living. Rank 1. Backs: How it works §1 (`--locked`, Rust 1.91). [^nextest-install]
- [insta](https://docs.rs/insta/1.49.0/insta/) — docs.rs (1.49.0, latest on 2026-12-12), living. Rank 1. Backs: Summary, How it works §2, Edge cases, Takeaways (macros, features, `INSTA_UPDATE`, inline snapshots). [^insta]
- [insta `utils.rs` source](https://docs.rs/insta/1.49.0/src/insta/utils.rs.html) — docs.rs (insta 1.49.0), living. Rank 1. Backs: How it works §2, Edge cases (`is_ci`). [^insta-ci-src]
- [Cargo Insta](https://insta.rs/docs/cli/) — insta project, living. Rank 1. Backs: How it works §2, Edge cases, Takeaways (`review`, `accept`, `reject`, `cargo insta test`). [^insta-cli]
- [Redactions](https://insta.rs/docs/redactions/) — insta project, living. Rank 1. Backs: How it works §2, Trade-offs, Takeaways. [^insta-redactions]
- [mockall](https://docs.rs/mockall/0.15.0/mockall/) — docs.rs (0.15.0, latest on 2026-12-12), living. Rank 1. Backs: Summary, How it works §3, Edge cases, Trade-offs, Takeaways. [^mockall]
- [cargo-llvm-cov](https://github.com/taiki-e/cargo-llvm-cov) — Taiki Endo, project README, living (0.9.4 on crates.io on 2026-12-12). Rank 1. Backs: Summary, How it works §4, Edge cases, Takeaways. [^llvm-cov]
- [cargo-llvm-cov `src/context.rs` at v0.9.4](https://github.com/taiki-e/cargo-llvm-cov/blob/v0.9.4/src/context.rs) — Taiki Endo, 0.9.4 source. Rank 1. Backs: How it works §4, Edge cases, Takeaways (`CARGO_LLVM_COV_SETUP`, the `[Y/n]` default, no prompt in CI). [^llvm-cov-src]
- [testcontainers](https://docs.rs/testcontainers/0.28.0/testcontainers/) — docs.rs (0.28.0, latest on 2026-12-12; the lab ran 0.27.3, for which docs.rs has no successful build), living. Rank 1. Backs: How it works §5, Edge cases, Trade-offs. [^testcontainers]

## Related
- [testing.md](testing.md) — test kinds, filters, threads and proptest.
- `rust/best-practices/tests-and-documentation.md` — `RB-T8` manual coverage, doctest and `#[track_caller]` practices.
- `rust/best-practices/lints-formatting-and-ci.md` — lint and CI settings that run next to the tests.
- [release-builds-and-deployment.md](release-builds-and-deployment.md) — CI caching and release builds.
- `testing/characterization-tests.md` — snapshot-style tests for legacy code, across languages.
