---
schema: deep-dive/v1
topic: go/tooling
status: draft
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "go build -cover, GOCOVERDIR, go tool covdata: Go ≥ 1.20"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: go/tooling/integration-test-coverage.md, on: 2026-12-04 }
tags: [go, golang, coverage, integration-tests, go-build-cover, gocoverdir, covdata, coverpkg, runtime-coverage]
ranked-sources: true
---

# Go coverage for integration tests deep dive: what a -cover binary writes, when, and how covdata reads it

## Summary
**TL;DR:** Since Go 1.20 a program built with `go build -cover` counts which statements ran and, when `GOCOVERDIR` names a directory, writes one meta-data file per binary and one counter file per run when the process ends; `go tool covdata` then reports, converts and merges those files ✅[^build-cover]. In the go1.27.4 lab, three runs gave 1 `covmeta` and 3 `covcounters` files; `os.Exit(1)` and `log.Fatal` still wrote counters, but a panic and a `SIGTERM` with the default handling lost them, and an unset `GOCOVERDIR` only printed a warning ✅[^lab]; a `SIGTERM` caught with `signal.NotifyContext`, followed by a return from `main` or `os.Exit`, kept them ✅[^g12]. Two traps the docs do not spell out showed up: `runtime/coverage.WriteCountersDir` refused a default (`set`-mode) build, and a `-coverpkg` list without the main package produced no data at all, without any warning ✅[^lab].
**Use this when:** you measure coverage of end-to-end, CLI (command-line interface) or service tests that run the real binary; you combine unit-test and integration coverage; a coverage directory stays empty.
**Depth:** the build, run and report steps; package selection (`-coverpkg`, default, main package, standard library); the end-of-process rules for return, `os.Exit`, `log.Fatal`, panic and signals; `runtime/coverage` snapshots for servers; every `covdata` mode used on real data; cover modes and a mode clash.

## 1. Mental model

### 1.1 Words first

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Instrumentation | The compiler adds a counter to each block of statements | Turnstiles fitted to each corridor of a building |
| Meta-data file (`covmeta.<hash>`) | Where each counter sits in the source; one per binary build ✅[^build-cover] | The floor plan with turnstile numbers |
| Counter-data file (`covcounters.<hash>.<pid>.<time>`) | The counter values of one run ✅[^build-cover] | One day's turnstile readings |
| `GOCOVERDIR` | Environment variable naming the directory the binary writes into ✅[^build-cover] | The tray where the guard drops each day's readings |
| Cover mode | `set` (ran or not), `count` (how often), `atomic` (count, safe across threads) ✅[^cmd-go] | A tick box, a tally, a tally with a lock |

### 1.2 Artifact

```sh
go build -cover -coverpkg=covlab/... -o app .   # 1. build once
GOCOVERDIR=cov ./app -mode a                    # 2. run as often as the tests need
GOCOVERDIR=cov ./app -mode b
go tool covdata percent -i=cov                  # 3. report
```

## 2. Concept architecture

| Actor | Does |
|---|---|
| `go build -cover` | Selects packages (§3.1), instruments them, links the coverage runtime ✅[^build-cover] |
| Main package `init` | Calls the coverage runtime's init hook: for `go build` it writes the meta-data file at once and registers counter writing as an exit hook ✅[^hooks-src] |
| The run | Updates counters in memory |
| Exit hook | On normal return or `os.Exit`, writes the counter file into `GOCOVERDIR` ✅[^build-cover] ✅[^hooks-src] |
| `runtime/coverage` | Lets a long-running program write meta-data and counters on demand ✅[^rtcov] |
| `go tool covdata` | Reads one or more directories: `percent`, `func`, `pkglist`, `textfmt`, `merge`, `subtract`, `intersect`, `debugdump` ✅[^lab] |
| `go tool cover` | Reads the legacy text profile that `textfmt` writes (`-func`, `-html`) ✅[^build-cover] |

## 3. How it works

### 3.1 Package selection

1. With `-cover` alone, the packages of the main module are instrumented; dependencies and the standard library are not ✅[^build-cover]. Lab: `covlab` and `covlab/greet` both reported ✅[^lab].
2. `-coverpkg` takes import-path patterns, not package names; `-coverpkg=main` gives `warning: no packages being built depend on matches for pattern main` ✅[^build-cover] ✅[^lab].
3. A standard-library path can be added: `-coverpkg=covlab/...,strings` reported `strings coverage: 5.7% of statements` ✅[^lab].
4. Leaving the main package out of `-coverpkg` (`-coverpkg=covlab/greet`) produced no files, and the binary printed no warning when `GOCOVERDIR` was unset, so the coverage runtime never started; `-coverpkg=covlab` (main only) worked ✅[^lab]. In go1.27.4's `SelectCoverPackages`, an unmatched package is skipped (`continue`) before the branch whose comment says the main package should still be processed "for registration hooks" ✅[^load-src]; that branch cannot run, since every package that reaches it has matched. ✅[^load-src] The early skip is what leaves the directory empty. A package with no cover mode gets no cover action, so `cmd/go` passes its compile no `-coveragecfg` file. Without that file the compiler skips its coverage fix-up, which is where it adds the call to `runtime/coverage.initHook` to `main`'s `init`. That hook registers the counter writer as an exit hook and, for `go build -cover`, writes the meta-data file at once, or prints `warning: GOCOVERDIR not set, no coverage data emitted`. With no hook, nothing is written and nothing is printed. ✅[^cover-chain][^hooks-src] (Settled on 2026-12-04 from the go1.27.4 source; this read "that this early skip causes the empty directory is ⚠️ unverified (analysis, ours)".)

### 3.2 When data is written

1. The meta-data file is written once per binary build: repeated runs add only counter files ✅[^build-cover] ✅[^lab].
2. Counters are written when `main.main` returns or the program calls `os.Exit`; an unrecovered panic or a fatal exception loses the counters ✅[^build-cover]. Lab: `os.Exit(1)` and `log.Fatal` (exit 1) wrote counters; `panic` (exit 2) left only `covmeta` ✅[^lab].
3. A `SIGTERM` with the default handling (exit 143) also left only `covmeta` ✅[^lab]. The build-cover page does not mention signals. A program that should keep coverage on `SIGTERM` can catch the signal and then return from `main` or call `os.Exit`: with `signal.NotifyContext(ctx, syscall.SIGTERM)`, both a return from `main` (exit 0) and `os.Exit(3)` (exit 3) wrote a `covcounters` file next to `covmeta`, and the counters included the handler's own statements (go1.27.4 in a Linux container, one run each) ✅[^g12]. The other way out is a `runtime/coverage` snapshot (§3.3). (Updated on 2026-12-04: this step read "a program that should keep coverage on `SIGTERM` must catch the signal and return from `main` or call `os.Exit` ⚠️ unverified (analysis, ours: the handled-signal variant was not run)", before the re-run that ran it.)
4. Without `GOCOVERDIR` the binary runs normally and prints `warning: GOCOVERDIR not set, no coverage data emitted` ✅[^build-cover] ✅[^lab].

### 3.3 Snapshots for long-running programs

`runtime/coverage` has `WriteMetaDir`, `WriteCountersDir`, `WriteMeta`, `WriteCounters` and `ClearCounters`, for programs that do not end through `os.Exit` ✅[^rtcov]. `ClearCounters` is documented to need atomic mode ✅[^rtcov]; in the lab `WriteCountersDir` in a default build also failed with `WriteCountersDir invoked for program built with -covermode=set (please use -covermode=atomic)`, and in an atomic build the snapshot survived the later panic (34.8% and 71.4%) ✅[^lab].

### 3.4 Cover modes

The default is `set`, or `atomic` with `-race` ✅[^cmd-go]. `textfmt` printed `mode: set`, `mode: atomic` and `mode: count` for the three builds; two `count` runs gave `greet.go:8.2,8.16 1 2` ✅[^lab]. Merging a `set` and a `count` directory exited 0, but reading the result failed with `counter mode clash … previous file had set, new file has count` ✅[^lab].

## 4. Worked examples

All from `research/go/integration-test-coverage-2026-12-04/out/run.txt` ✅[^lab], except the two `signal.NotifyContext` rows of §4.3, which come from the re-run's `t200-rerun/out/main.txt` ✅[^g12].

### 4.1 Three runs, one directory

`app -mode a`, `-mode b -name gopher`, `-mode b` into `d1`:

```
covcounters.46a53f99….1964.1796331476964474640
covcounters.46a53f99….1969.1796331476966335696
covcounters.46a53f99….1974.1796331476968399870
covmeta.46a53f99187eb84316f05c0572b13d2c
```

Corrected on 2026-12-04: the counter-file names listed process IDs 1905, 1910, 1915 and timestamps 1796331322264724766, 1796331322267539231, 1796331322270677128, which are not in the committed `out/run.txt`; the names above are the ones it holds (process IDs and timestamps change on every run).

| Command | Output |
|---|---|
| `covdata percent -i=d1` | `covlab 26.1%`, `covlab/greet 85.7%` |
| `covdata func -i=d1` | `main 26.1%`, `Hello 100.0%`, `Bye 0.0%`, total 40.0% |
| `covdata textfmt -i=d1 -o d1.txt`, then `go tool cover -func=d1.txt` | same functions, `total: (statements) 40.0%` |
| `covdata percent -i=d1 -pkg=covlab/greet` | only `covlab/greet 85.7%` |

### 4.2 Combining directories

`d2` holds one `-mode c` run (`covlab 21.7%`, `greet 14.3%`).

| Command | Result |
|---|---|
| `covdata merge -i=d1,d2 -o merged` | 1 `covmeta`, 1 `covcounters` with process ID 0 |
| `covdata percent -i=merged` | `covlab 30.4%`, `covlab/greet 100.0%` |
| `covdata percent -i=d1,d2` (no merge) | the same 30.4% and 100.0% |
| `covdata subtract -i=d1,d2` then `func` | `main 8.7%`, `Hello 100.0%`, `Bye 0.0%`, total 26.7% (blocks only d1 covered) |
| `covdata intersect -i=d1,d2` then `func` | `main 17.4%`, `Hello 0.0%`, `Bye 0.0%`, total 13.3% |

### 4.3 How the process ended

| Mode | Exit status | Files in `GOCOVERDIR` |
|---|---|---|
| return from `main` | 0 | `covmeta` + `covcounters` |
| `os.Exit(1)` | 1 | `covmeta` + `covcounters` |
| `log.Fatal` | 1 | `covmeta` + `covcounters` |
| `panic("boom")` | 2 | `covmeta` only |
| `kill -TERM` during `time.Sleep` | 143 | `covmeta` only |
| `kill -TERM` caught by `signal.NotifyContext`, then return from `main` | 0 | `covmeta` + `covcounters` |
| `kill -TERM` caught by `signal.NotifyContext`, then `os.Exit(3)` | 3 | `covmeta` + `covcounters` |
| `WriteCountersDir` (atomic build), then panic | 2 | snapshot dir: `covmeta` + `covcounters`; `GOCOVERDIR`: `covmeta` only |

## 5. Reference & invariants

| Item | Value |
|---|---|
| Build | `go build -cover [-covermode=set|count|atomic] [-coverpkg=patterns]` ✅[^cmd-go] ✅[^build-cover] |
| Run | `GOCOVERDIR=<dir>`, created beforehand as in every example of the build-cover page and every lab run ✅[^build-cover] ✅[^lab]. The go1.27.4 binary does not create a missing directory: with `GOCOVERDIR=/tmp/missing` it printed `error: coverage meta-data emit failed: output directory "/tmp/missing" inaccessible (err: stat /tmp/missing: no such file or directory); no coverage data written` and the same line for counter data, wrote no file, left the directory absent and still exited 0; a relative missing path behaved the same (Linux container, one run each) ✅[^g12]. (Updated on 2026-12-04: this read "whether the binary creates a missing directory itself is ⚠️ unverified (the page does not say, and the lab did not try it)".) Corrected on 2026-12-04: this row said `GOCOVERDIR=<existing dir>` as if the page required it |
| Report | `go tool covdata <mode> -i=<dir1,dir2,…> [-pkg=patterns] [-o=…]` ✅[^build-cover] |
| Legacy profile | `covdata textfmt -o profile.txt`, then `go tool cover -func` or `-html` ✅[^build-cover] |
| All non-standard dependencies | `go list -f '{{if not .Standard}}{{.ImportPath}}{{end}}' -deps . | paste -sd ","` into `-coverpkg` ✅[^build-cover] |
| `covdata` modes | `textfmt`, `percent`, `pkglist`, `func`, `merge`, `subtract`, `intersect`, `debugdump` ✅[^lab] |

Invariants: one meta file per build hash; one counter file per completed run ✅[^build-cover] ✅[^lab].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or trap | What is true |
|---|---|
| "`os.Exit` skips coverage like it skips defers" | Counters were written on `os.Exit(1)` and `log.Fatal` ✅[^build-cover] ✅[^lab] |
| "A crash still leaves partial data" | A panic or an uncaught `SIGTERM` left only the meta file: the run's counters are lost ✅[^build-cover] ✅[^lab] |
| "A missing `GOCOVERDIR` makes the test fail" | The binary printed two `error: coverage … emit failed` lines on stderr, wrote nothing and kept its own exit status (0) ✅[^g12]: check that the directory holds files, not only the exit status |
| "`-coverpkg=./internal/...` is enough" | Without the main package nothing was written ✅[^lab] |
| "`WriteCountersDir` works in any `-cover` build" | It needed `-covermode=atomic` in go1.27.4 ✅[^lab] |
| "Merging different modes fails at merge time" | `merge` succeeded; the clash appeared when the result was read ✅[^lab] |
| "Merge before reporting" | `percent -i=d1,d2` gave the same numbers as a merged directory; merge only saves space or produces one artifact ✅[^lab] |
| `atomic` cost | `go help build` calls it "significantly more expensive" ✅[^cmd-go]; not measured here |

## References
- `research/go/integration-test-coverage-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64, `--network none`): `main.go`, `greet/greet.go`, `run.sh`, raw output `out/run.txt`, doc and help text `godoc/coverage.txt`. [^lab]
- `research/go/integration-test-coverage-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, cases G1 and G2, in the same `golang:1.27.4` image (`sha256:6c84d962…`, linux/amd64, `--network none`), one run per case: `main.go` (the lab's program plus the modes `notify-return` and `notify-exit`), `run.sh`, `run-g12.sh`, `README.md`, raw output `out/main.txt`: missing `GOCOVERDIR` lines 46–69 (stderr lines 53–54), default `SIGTERM` lines 73–78, `NotifyContext` then return lines 79–100, then `os.Exit(3)` lines 101–122. [^g12]
- [Coverage profiling support for integration tests](https://go.dev/doc/build-cover) — Go team, living. Rank 1. Backs: Summary, §1, §2, §3.1, §3.2, §5, §6. [^build-cover]
- [Package runtime/coverage](https://pkg.go.dev/runtime/coverage) — Go team, go1.27.4 (also read as `go doc` output in the lab's `godoc/`). Rank 1. Backs: §2, §3.3. [^rtcov]
- [Command go: compile packages and dependencies](https://pkg.go.dev/cmd/go#hdr-Compile_packages_and_dependencies) — Go team, go1.27.4 (also read as `go help build` in the lab's `godoc/`). Rank 1. Backs: §1, §3.4, §5, §6 (`-cover`, `-covermode` default and cost). [^cmd-go]
- [cmd/go/internal/load/pkg.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/cmd/go/internal/load/pkg.go) — Go team, 2026. Rank 1. Backs: §3.1 (`SelectCoverPackages`). Excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/go1.27.4-coverpkg-main-package.txt`. [^load-src]
- [internal/coverage/cfile/hooks.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/internal/coverage/cfile/hooks.go) — Go team, 2026. Rank 1. Backs: §2 (`InitHook` writes meta-data at once for `go build`, counters as an exit hook); §3.1. Excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/go1.27.4-coverpkg-main-package.txt`. [^hooks-src]
- [cmd/compile/internal/coverage/cover.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/cmd/compile/internal/coverage/cover.go), with `cmd/go/internal/work/action.go`, `exec.go` and `gc.go`, `cmd/compile/internal/base/flag.go`, `runtime/coverage/coverage.go` and `internal/coverage/cfile/emit.go` at the same tag — Go team, 2026. Rank 1. Backs: §3.1 (no cover mode, no cover action and no `-coveragecfg`; the compiler adds the `initHook` call to a covered `main` only; the `GOCOVERDIR not set` warning). Excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/go1.27.4-coverpkg-main-package.txt`. [^cover-chain]

## Related
- `go/tooling/integration-test-coverage.md` — the how-to distilled from this deep dive.
- `go/tooling/testing-benchmarks-and-fuzzing.md` — unit-test coverage with `go test -cover`.
- `go/tooling/go-command-and-build-reference.md` — build flags and environment variables.
- `go/standard-library/command-line-programs.md` — exit codes, `os.Exit` and signals.
