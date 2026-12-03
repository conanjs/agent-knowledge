---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-12-01, linux/arm64 in the golang:1.27.4 image; review re-run of 2026-12-02, linux/amd64", "go build -cover for programs: Go ≥ 1.20; -shuffle: Go ≥ 1.17; iotest.ErrReader and TestReader: Go ≥ 1.16", "github.com/google/go-cmp v0.7.0"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [go, golang, best-practices, testing, t-helper, go-cmp, deepequal, golden-files, testdata, shuffle, coverage, gocoverdir, iotest, testing-short]
ranked-sources: true
---

# Go best practices: testing

## Summary
**TL;DR:** Seven practices for Go tests, each run in Go 1.27.4. Two of them catch bugs that ordinary tests hide: `-shuffle` made a test that passed in file order fail on 2 of 6 seeds, because it depended on another test running first ✅[^lab], and `iotest.OneByteReader` exposed a header parser that assumed one `Read` fills the buffer, which a `strings.Reader` never showed ✅[^lab]. The others make failures readable (`t.Helper`, `cmp.Diff`) and extend coverage to whole programs (`go build -cover`).
**Use this when:** you write test helpers, compare structs in tests, keep expected output in files, look for tests that depend on each other, measure coverage of integration or end-to-end runs, test code that reads streams, or separate slow tests from fast ones.
**Not this doc:** how `go test` works, `t.Error` versus `t.Fatal`, subtests, `t.Parallel`, cleanup order, `t.Context`, examples, benchmarks, fuzzing, caching and benchstat → `go/tooling/testing-benchmarks-and-fuzzing.md`; `testing/synctest` → `go/concurrency/patterns-and-goroutine-leaks.md`; `httptest` → `go/standard-library/net-http.md`; `fstest` → `go/standard-library/files-and-filesystems.md`; tests for code without tests → `testing/characterization-tests.md`.

## Scope
The catalog covers seven practices, `GB-T1` to `GB-T7`. Each ran in one lab module in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, `go 1.27.4` in `go.mod`), with `github.com/google/go-cmp` v0.7.0 ✅[^lab].

How to read the **Applies** column: `always` (use it by default), `check version` (needs the Go version given in the front matter or later).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Test helper | A function a test calls to check something and report a failure | A checklist the inspector carries |
| Golden file | A file holding the expected output, compared with what the code produces | The answer key kept beside the exam |
| Test order dependence | A test that passes only when another test ran before it | A recipe step that works only if someone already preheated the oven |
| Integration coverage | Which statements a built program ran during a real run, not only during unit tests | Marking the roads a delivery van actually drove, not just the roads in the driving test |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| `t.Error` for independent checks, `t.Fatal` only when the rest cannot run | `go/tooling/testing-benchmarks-and-fuzzing.md` |
| `b.Loop`, benchmark comparisons with `-count` and benchstat | `go/tooling/testing-benchmarks-and-fuzzing.md` |
| Commit fuzz inputs under `testdata/fuzz/` | `go/tooling/testing-benchmarks-and-fuzzing.md` |
| `go test -count=1` to bypass the test cache | `go/tooling/testing-benchmarks-and-fuzzing.md` |
| `t.Context()` instead of `context.Background()` in tests | `go/concurrency/context-and-cancellation.md` |
| `testing/synctest` instead of real sleeps for timeouts and retries | `go/concurrency/patterns-and-goroutine-leaks.md` |
| Read-only file code takes an `fs.FS`, tested with `fstest.MapFS` and `fstest.TestFS` | `go/standard-library/files-and-filesystems.md` |
| `go test -race ./...` in CI (continuous integration) | `go/concurrency/memory-model-and-data-races.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-T1` | A check function called from several tests reports `got …, want …` | Call `t.Helper()` first in every helper | always | Without it the failure pointed at the helper's line 7; with it, at the test's line 25 ✅[^lab] |
| `GB-T2` | `reflect.DeepEqual(got, want)` on structs, slices or times, with a bare "not equal" message | `cmp.Diff(want, got)` from `github.com/google/go-cmp`, with options such as `cmpopts.EquateEmpty` | always | `DeepEqual` was false for a time after a JSON round trip, `cmp.Equal` true; `cmp.Diff` printed the one changed element ✅[^lab] |
| `GB-T3` | Long expected output written as a string literal in the test | A golden file under `testdata/`, rewritten by an `-update` flag and reviewed in the diff | always | `go list ./...` skipped a `testdata` folder holding invalid Go; `-update` wrote the file, a format change then failed with the exact difference ✅[^lab] |
| `GB-T4` | Tests sharing package-level state (registries, caches, global flags) | Run `go test -shuffle=on` in CI; reproduce a failure with the printed seed | check version | In file order all 4 tests passed; with `-shuffle` seeds 1 to 6, seeds 2 and 4 failed ✅[^lab] |
| `GB-T5` | Coverage measured only from unit tests while end-to-end tests run the real binary | Build the binary with `go build -cover`, run it with `GOCOVERDIR`, read the result with `go tool covdata` | check version | Two runs raised coverage from 87.5% to 100.0% of statements; without `GOCOVERDIR` the binary printed a warning and wrote nothing ✅[^lab] |
| `GB-T6` | Code that reads from an `io.Reader`, tested only with `strings.NewReader` or `bytes.NewReader` | Also test with `iotest.OneByteReader`, `HalfReader` and `ErrReader`; check own readers with `iotest.TestReader` | always | A parser that assumed one full `Read` passed with `strings.Reader` and failed with `short header` under `OneByteReader` and `HalfReader` ✅[^lab] |
| `GB-T7` | Tests that need a database, network or seconds of time, mixed with unit tests | `if testing.Short() { t.Skip("…") }` in slow tests; run `go test -short` on every save | always | With `-short` the slow test was skipped and the package took 0.001 s; without it, 0.306 s ✅[^lab] |

## Lookup notes

### `GB-T1` `t.Helper()` in every helper
**Prefer:**
```go
func checkTotal(t *testing.T, got, want int) {
	t.Helper()
	if got != want { t.Errorf("total = %d, want %d", got, want) }
}
```
**Why:** `Helper` marks the calling function as a test helper, and that function is skipped when file and line information is printed ✅[^testing-pkg].
**Evidence:** the same failing check called from two tests: without `t.Helper()` the report was `helper_test.go:7: got 2, want 3`, the line inside the helper; with it, `helper_test.go:25: got 2, want 3`, the failing call in the test ✅[^lab].
**Exceptions:** none.
**Check it:** every helper (any function other than a `TestXxx` function or a `t.Run` body) that takes `*testing.T` and calls `Error`/`Fatal` starts with `t.Helper()`.
**Mechanism:** `go/tooling/testing-benchmarks-and-fuzzing.md`.

### `GB-T2` Compare with `cmp.Diff`, not `reflect.DeepEqual`
**Prefer:**
```go
if diff := cmp.Diff(want, got, cmpopts.EquateEmpty()); diff != "" {
	t.Errorf("Load() mismatch (-want +got):\n%s", diff)
}
```
**Why:** `cmp` uses a type's `Equal` method when it has one (so `time.Time` values compare by instant), and it panics on unexported fields unless an option says how to treat them ✅[^cmp-pkg]; `reflect.DeepEqual` compares values recursively by fixed rules for each kind (pointers by the values they point to, numbers with `==`, so a floating-point `NaN` is not equal to itself) ✅[^reflect-pkg] and reports only true or false.
**Evidence:** go-cmp v0.7.0: a nil slice against an empty one — `DeepEqual` false, `cmp.Equal` false, with `cmpopts.EquateEmpty()` true; an `Order` with `time.Now()` against the same order after a JSON round trip — `DeepEqual` false (the round trip drops the monotonic reading; with the container's local time zone UTC, it also turned the `Local` location into `UTC`, so removing only the monotonic reading with `Round(0)` still gave false, and `Round(0).UTC()` gave true ✅[^rerun]; with `TZ=Europe/Berlin` the location stayed `time.Local`, `Round(0)` alone gave true and `Round(0).UTC()` false ✅[^rerun]), `cmp.Equal` true, `time.Equal` true; a one-element difference — `DeepEqual` printed only `false`, `cmp.Diff` printed the struct with `- "pen"` and `+ "pencil"`; a struct with an unexported field — `cmp.Equal` panicked, and with `cmp.AllowUnexported` compared it ✅[^lab].
**Exceptions:** packages that may not import third-party modules: write a small field-by-field comparison with a clear message instead.
**Check it:** search tests for `reflect.DeepEqual`.
**Mechanism:** `go/standard-library/time-and-clocks.md` (`==` versus `Equal` for times).

### `GB-T3` Golden files in `testdata/` with an `-update` flag
**Prefer:**
```go
var update = flag.Bool("update", false, "rewrite testdata/*.golden")

path := filepath.Join("testdata", t.Name()+".golden")
if *update {
	if err := os.WriteFile(path, []byte(got), 0o644); err != nil {
		t.Fatal(err)
	}
}
want, err := os.ReadFile(path)
if err != nil {
	t.Fatal(err)
}
```
**Why:** the `go` command ignores directories named `testdata` when matching package patterns, so `./...` does not match `./testdata/foo` ✅[^lab]; test data there is never compiled.
**Evidence:** a `golden/testdata/notapkg/x.go` holding invalid Go: `go list ./...` listed seven packages without it and `go vet ./...` passed. The first run failed with `open testdata/TestRender.golden: no such file or directory`; `go test ./golden -update` wrote the file; the next run passed; changing a format width from `%3d` to `%4d` failed with `-"BOOK-1     2\nPEN-22    10\n"` and `+"BOOK-1      2\nPEN-22     10\n"` ✅[^lab].
**Exceptions:** short outputs: a literal in the test is clearer.
**Check it:** golden files change only together with the code that produces them, in the same review.
**Mechanism:** `go/tooling/testing-benchmarks-and-fuzzing.md` (how `go test` builds packages).

### `GB-T4` Shuffle test order in CI
**Prefer:** `go test -shuffle=on ./...` in CI; locally, `go test -shuffle=<seed> ./pkg` with the seed from the failing log.
**Why:** `-shuffle` randomizes the order of tests and benchmarks; `on` seeds from the clock, an integer is used as the seed, and the seed is reported either way ✅[^lab].
**Evidence:** `TestCountAfterRegister` expected one registration made by `TestRegister`, which ran before it in file order: all four tests passed with `-v`; with `-shuffle=1` to `6`, seeds 2 and 4 printed `-test.shuffle 2` (and 4) and failed with `Count() = 0, want 1` ✅[^lab].
**Exceptions:** none; a test that must run after another is two steps of one test.
**Check it:** a CI job with `-shuffle=on` that prints the seed.
**Mechanism:** `go/packages-modules/packages-and-initialization.md` (package-level state).

### `GB-T5` Coverage of whole-program runs
**Prefer:**
```console
$ go build -cover -o app ./cmd/app
$ mkdir -p covdata
$ GOCOVERDIR=covdata ./app …            # run the end-to-end suite
$ go tool covdata percent -i=covdata
$ go tool covdata func -i=covdata
```
**Why:** since Go 1.20, `go build -cover` builds an instrumented program that writes coverage data to `GOCOVERDIR`, for integration tests that run the binary ✅[^build-cover].
**Evidence:** a program with three branches run as `app 5 -3` wrote 2 files and reported `coverage: 87.5% of statements` (`classify` 75.0%); a second run with `app 0` into the same directory raised it to 100.0%; running without `GOCOVERDIR` printed `warning: GOCOVERDIR not set, no coverage data emitted` ✅[^lab]. Create the `GOCOVERDIR` directory first: the binary does not create it, and with no `covdata` directory a run printed `error: coverage meta-data emit failed: output directory "covdata" inaccessible (err: stat covdata: no such file or directory); no coverage data written`, wrote nothing and still exited 0 ✅[^rerun].
**Exceptions:** release builds: keep `-cover` for test builds only.
**Check it:** `go tool covdata percent` in the end-to-end job.
**Mechanism:** `go/tooling/go-command-and-build-reference.md` (`-cover`, `GOCOVERDIR`).

### `GB-T6` Test readers with `testing/iotest`
**Prefer:** run each reader test also through `iotest.OneByteReader(r)` and `iotest.HalfReader(r)`, check error paths with `iotest.ErrReader(err)`, and check your own `io.Reader` types with `iotest.TestReader(r, want)`.
**Why:** `OneByteReader` returns one byte per non-empty `Read` and `HalfReader` half the requested bytes ✅[^iotest-pkg], which `io.Reader` allows: `Read` reads up to `len(p)` bytes ✅[^io-pkg]. `TestReader` does reads of different sizes until EOF ✅[^iotest-pkg].
**Evidence:** a header parser doing one `r.Read(h[:8])`: with `strings.Reader` both the buggy and the `io.ReadFull` versions returned `nil`; with `OneByteReader` and `HalfReader` the buggy one returned `short header` and the fixed one `nil`; `ErrReader(errors.New("disk on fire"))` gave `disk on fire` with `errors.Is` true; `TestReader` on a `strings.Reader` passed ✅[^lab].
**Exceptions:** none for code that reads streams.
**Check it:** search for a single `Read(` call whose result length is not looped on; prefer `io.ReadFull`.
**Mechanism:** `go/standard-library/io-and-encoding-json.md` (the `io.Reader` contract).

### `GB-T7` Keep slow tests behind `testing.Short()`
**Why:** `testing.Short` reports whether the `-test.short` flag is set ✅[^testing-pkg], so one test file serves both a quick edit loop and the full CI run.
**Evidence:** `go test -short -v ./short` printed `--- SKIP: TestSlowIntegration` and `ok … 0.001s`; without `-short` the same test passed in 0.30 s and the package took 0.306 s ✅[^lab].
**Exceptions:** tests that need a service which may be absent: skip on its absence too (`t.Skip` when the connection string is empty), so `go test ./...` works on any machine.
**Check it:** `go test -short ./...` runs in seconds.
**Mechanism:** `go/tooling/testing-benchmarks-and-fuzzing.md`.

## Takeaways
- Start every test helper with `t.Helper()`. [rule-candidate]
- Compare structured values with `cmp.Diff`, and print `(-want +got)`. [rule-candidate]
- Run `go test -shuffle=on` in CI to find tests that depend on order. [rule-candidate]
- Test stream readers with `iotest.OneByteReader` and `HalfReader`. [rule-candidate]
- Keep long expected outputs as golden files in `testdata/`, with an `-update` flag.
- Measure end-to-end coverage with `go build -cover` and `GOCOVERDIR`; skip slow tests under `-short`.

## Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-12-01 in one module with seven packages, `github.com/google/go-cmp` v0.7.0 downloaded through the module proxy; `go help testflag` and `go help packages` were read in the same image. Programs, scripts and outputs: `research/go/lab-2026-11/errors-testing/` (folders mapped in that lab's README.md). [^lab]
- `go/lab-setup.md` — review re-run on 2026-12-02 in `golang:1.27.4` (Go 1.27.4 linux/amd64; image index `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64 manifest `sha256:e65b9442d27a8cbb2fde9128832d75154664528d8ab6b5b6e951800d613cc12a`; the tag no longer resolves to the digest of the first lab, so pull by digest to reproduce), on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, with `github.com/google/go-cmp` v0.7.0: (1) the lab rebuilt from this doc's descriptions, container time zone UTC: after the JSON round trip of an `Order` holding `time.Now()`, `DeepEqual=false cmp.Equal=true time.Equal=true`, the location went from `Local` to `UTC`, `DeepEqual` after `Round(0)` was still false and after `Round(0).UTC()` true; the golden test with both errors checked failed first with `render_test.go:22: open testdata/TestRender.golden: no such file or directory`, and its `-update` run and the `%3d` to `%4d` diff matched `GB-T3`; (2) a `go build -cover` binary run as `GOCOVERDIR=covdata ./app 5` in a folder with no `covdata` printed `5 positive` and `error: coverage meta-data emit failed: output directory "covdata" inaccessible (err: stat covdata: no such file or directory); no coverage data written` (and the same for counter data), exit 0, and created no directory; after `mkdir -p covdata` the same run wrote 2 files; (3) a second re-run the same day, same image and machine: a program that round-trips `struct{ At time.Time }` holding `time.Now()` through JSON, with `time/tzdata` imported, printed with `TZ` unset (`/etc/localtime` is `Etc/UTC`) `json={"At":"…Z"} loc before=Local after=UTC`, `DeepEqual false`, `Round(0) false`, `Round(0).UTC() true`, and with `TZ=Europe/Berlin` `json={"At":"…+01:00"} loc before=Europe/Berlin after=Europe/Berlin`, `DeepEqual false`, `Round(0) true`, `Round(0).UTC() false`. Timings were not compared (shared machine, x86-64). Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- [Package testing](https://pkg.go.dev/testing) — Go team, Go 1.27. Rank 1. Backs: `GB-T1` (`Helper`), `GB-T7` (`Short`). [^testing-pkg]
- [Package testing/iotest](https://pkg.go.dev/testing/iotest) — Go team, Go 1.27. Rank 1. Backs: `GB-T6`. [^iotest-pkg]
- [Package io](https://pkg.go.dev/io) — Go team, Go 1.27. Rank 1. Backs: `GB-T6` (`Read` reads up to `len(p)` bytes). [^io-pkg]
- [Package reflect, DeepEqual](https://pkg.go.dev/reflect#DeepEqual) — Go team, Go 1.27. Rank 1. Backs: `GB-T2` (the rules `DeepEqual` follows; a `NaN` is not equal to itself). [^reflect-pkg]
- [Coverage profiling support for integration tests](https://go.dev/doc/build-cover) — Go team, living. Rank 1. Backs: `GB-T5`. [^build-cover]
- [Package cmp](https://pkg.go.dev/github.com/google/go-cmp/cmp) — go-cmp project, v0.7.0. Rank 1. Backs: `GB-T2` (`Equal` methods, unexported fields). [^cmp-pkg]

## Related
- `go/tooling/testing-benchmarks-and-fuzzing.md` — the `go test` mechanics.
- `go/best-practices/tooling-and-ci.md` — what CI runs.
- `testing/characterization-tests.md` — tests around code that has none.
