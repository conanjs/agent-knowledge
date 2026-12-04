---
schema: knowledge-doc/v1
type: how-to
topic: go/tooling
status: verified
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "go build -cover, GOCOVERDIR, go tool covdata: Go ≥ 1.20"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [go, golang, coverage, integration-tests, e2e, go-build-cover, gocoverdir, covdata, coverpkg]
derived-from: [go/tooling/integration-test-coverage-deep-dive.md]
ranked-sources: true
---

# Measure coverage of integration tests with go build -cover and GOCOVERDIR

## Summary
**TL;DR:** Build the binary once with `go build -cover -coverpkg=<module>/...`, run every integration test against it with `GOCOVERDIR` pointing at one directory, then read the result with `go tool covdata percent` or convert it with `covdata textfmt` for `go tool cover` ✅[^build-cover] ✅[^lab]. Keep the main package in `-coverpkg`, end the program by returning or `os.Exit` (a panic or `SIGTERM` loses the run's counters), and build with `-covermode=atomic` if the program writes snapshots itself ✅[^lab].
**Use this when:** your tests start the real binary (a CLI, command-line interface, run by shell or Go tests; a service under end-to-end tests) and you want statement coverage of what they exercised.
**Not this doc:** why each rule holds, and every lab output → `go/tooling/integration-test-coverage-deep-dive.md`; unit-test coverage with `go test -cover` → `go/tooling/testing-benchmarks-and-fuzzing.md`.

## Goal & prerequisites
**End state:** one directory with one `covmeta` file and one `covcounters` file per test run, a per-package percentage, and a `profile.txt` that `go tool cover -func` and `-html` read.

**Needs:**
- Go 1.20 or later (the lab ran 1.27.4) ✅[^build-cover].
- The module path of the program (here `covlab`, with a second package `covlab/greet`).
- Test scripts that can set an environment variable on the process they start.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| `GOCOVERDIR` | Directory the instrumented binary writes into | The tray for each day's meter readings |
| `covmeta` / `covcounters` file | Where the counters are in the code / their values for one run | The floor plan / one day's readings |

## Steps
1. Build once, instrumenting the main module's packages and keeping the main package in the list:
   ```sh
   go build -cover -coverpkg=covlab/... -o app .
   ```
   Add more import paths with commas, for example `-coverpkg=covlab/...,strings` ✅[^lab]. To cover every non-standard dependency, generate the list with `go list -f '{{if not .Standard}}{{.ImportPath}}{{end}}' -deps . | paste -sd ","` ✅[^build-cover].
2. Create the directory before the first run (the lab always did). The binary does not create it: with a missing directory a go1.27.4 binary (Linux container) printed two `error: coverage … emit failed: output directory … inaccessible` lines, wrote nothing and still exited 0 ✅[^g12].
   ```sh
   mkdir -p cov
   ```
3. Run each test against the binary with `GOCOVERDIR` set:
   ```sh
   GOCOVERDIR=$PWD/cov ./app -mode a
   GOCOVERDIR=$PWD/cov ./app -mode b -name gopher
   ```
   In Go test code: `cmd.Env = append(os.Environ(), "GOCOVERDIR="+dir)`.
4. Report per package and per function:
   ```sh
   go tool covdata percent -i=cov
   go tool covdata func -i=cov
   ```
5. Convert for the classic tools:
   ```sh
   go tool covdata textfmt -i=cov -o profile.txt
   go tool cover -func=profile.txt
   go tool cover -html=profile.txt -o coverage.html
   ```
   ✅[^build-cover]
6. To combine runs from several directories (for example two CI, continuous integration, jobs), either read them together or merge them into one:
   ```sh
   go tool covdata percent -i=cov1,cov2
   mkdir merged && go tool covdata merge -i=cov1,cov2 -o merged
   ```
   Both gave the same percentages in the lab ✅[^lab].
7. For a server that is stopped by a signal, either handle the signal and return from `main` (or call `os.Exit`), which follows from the documented rule that counters are written when `main` returns or the program calls `os.Exit` ✅[^build-cover], or build with `-covermode=atomic` and write snapshots from the program. A re-run of the lab on 2026-12-04 caught `SIGTERM` with `signal.NotifyContext(ctx, syscall.SIGTERM)`: returning from `main` (exit 0) and `os.Exit(3)` both wrote a `covcounters` file, where the default handling (exit 143) wrote none ✅[^g12]. (Updated on 2026-12-04: this step said "the handled-signal variant itself was not run in the lab", before that re-run.) The snapshot calls:
   ```go
   _ = coverage.WriteMetaDir(dir)     // runtime/coverage
   _ = coverage.WriteCountersDir(dir) // fails in -covermode=set builds
   ```
   ✅[^rtcov] ✅[^lab]

## Verify
| Check | Expected (lab) |
|---|---|
| `ls cov` after three runs | 1 `covmeta.<hash>` and 3 `covcounters.<hash>.<pid>.<time>` ✅[^lab] |
| `go tool covdata percent -i=cov` | one line per package, for example `covlab coverage: 26.1% of statements` and `covlab/greet coverage: 85.7% of statements` ✅[^lab] |
| `head -1 profile.txt` | `mode: set` (or `count`, `atomic` when built with that `-covermode`) ✅[^lab] |
| `go tool cover -func=profile.txt` | ends with `total: (statements) 40.0%` for the lab's three runs ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `warning: GOCOVERDIR not set, no coverage data emitted` on stderr | `GOCOVERDIR` missing from the child's environment ✅[^build-cover] ✅[^lab] | Pass it to every process the tests start |
| `error: coverage meta-data emit failed: output directory "…" inaccessible (err: stat …: no such file or directory); no coverage data written` (and the same for counter data), exit status unchanged | `GOCOVERDIR` names a directory that does not exist; the binary does not create it ✅[^g12] | `mkdir -p` the directory before the run (Step 2) |
| Directory stays empty, no warning even without `GOCOVERDIR` | `-coverpkg` did not include the main package; in the lab such a binary wrote nothing ✅[^lab] | Add the main package's import path (or `<module>/...`) |
| Only `covmeta`, no `covcounters`, for a run | The run ended in a panic or a fatal signal such as `SIGTERM` ✅[^build-cover] ✅[^lab] | Recover and exit with `os.Exit`, handle the signal (with `signal.NotifyContext`, then return or `os.Exit`, the counters were written ✅[^g12]), or snapshot with `runtime/coverage` |
| `WriteCountersDir invoked for program built with -covermode=set (please use -covermode=atomic)` | Snapshots need atomic counters ✅[^lab] | Build with `-covermode=atomic` |
| `warning: no packages being built depend on matches for pattern main` | `-coverpkg` takes import paths, not package names ✅[^build-cover] ✅[^lab] | Use the import path, for example `covlab` |
| `counter mode clash … previous file had set, new file has count` when reading merged data | Directories built with different `-covermode` were merged ✅[^lab] | Build every binary with the same mode |

## Rollback
Build without `-cover`; nothing else changes. Delete the coverage directories.

## Takeaways
- Build the integration-test binary with `-cover -coverpkg=<module>/...` so the main package is always included. [rule-candidate]
- Make test-run binaries exit through `main` returning or `os.Exit`, never a panic or an unhandled signal, or their coverage is lost.
- Use one `-covermode` for every binary whose data you merge.

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/go/integration-test-coverage-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, `--network none`): `main.go`, `greet/greet.go`, `run.sh`, raw output `out/run.txt`. [^lab]
- `research/go/integration-test-coverage-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, cases G1 and G2, in the same `golang:1.27.4` image (`sha256:6c84d962…`, `--network none`), one run per case: raw output `out/main.txt`, missing `GOCOVERDIR` lines 46–69 (stderr lines 53–54), default `SIGTERM` lines 73–78, `signal.NotifyContext` then return lines 79–100, then `os.Exit(3)` lines 101–122. [^g12]
- [Coverage profiling support for integration tests](https://go.dev/doc/build-cover) — Go team, living. Rank 1. Backs: Summary, prerequisites, Steps 1 and 5, Troubleshooting. [^build-cover]
- [Package runtime/coverage](https://pkg.go.dev/runtime/coverage) — Go team, go1.27.4. Rank 1. Backs: Step 7. [^rtcov]
- `go/tooling/integration-test-coverage-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `go/tooling/integration-test-coverage-deep-dive.md` — package selection, exit rules, snapshots and every lab output.
- `go/tooling/testing-benchmarks-and-fuzzing.md` — `go test -cover`.
- `go/tooling/go-command-and-build-reference.md` — build flags and `GOCOVERDIR` in the environment-variable table.
