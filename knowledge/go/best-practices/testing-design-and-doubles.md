---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.24–1.27 (T.Cleanup: Go ≥ 1.14; T.TempDir: Go ≥ 1.15; T.Setenv: Go ≥ 1.17; T.Chdir and T.Context: Go ≥ 1.24; testing/synctest: Go ≥ 1.25)"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [go, golang, best-practices, testing, table-driven-tests, test-doubles, fakes, mocks, assertions, black-box-testing, export-test, synctest]
ranked-sources: true
---

# Go best practices: testing design and test doubles

## Summary
**TL;DR:** Seven design practices (`GB-TD1` to `GB-TD7`) for writing Go tests that stay clear, fast, and resilient to refactoring — complementing the mechanics in `go/best-practices/testing.md` (`GB-T1`–`GB-T7`). Keep table-driven loops branch-free with named subtests, format failure messages as `Func(input) = got, want` without assertion mini-DSLs, prefer real implementations and lightweight fakes over interaction-verifying mocks, default to black-box `package foo_test` (using `export_test.go` narrowly when internal hooks are needed), isolate resources with `t.Cleanup`/`t.TempDir`, and eliminate `time.Sleep` with channels or `testing/synctest`.
**Use this when:** structuring table-driven tests, choosing between a fake and a mock, designing failure messages, deciding between `package foo` and `package foo_test`, or removing flakiness from concurrent tests.
**Not this doc:** `t.Helper`, `cmp.Diff`, golden files, `-shuffle`, `go build -cover`, `iotest`, and `testing.Short` → `go/best-practices/testing.md`; `go test`, benchmarks, `b.Loop`, and fuzzing mechanics → `go/tooling/testing-benchmarks-and-fuzzing.md`; `testing/synctest` bubble and fake-clock mechanics → `go/concurrency/patterns-and-goroutine-leaks.md`; characterization tests for legacy code → `testing/characterization-tests.md`.

## Scope
Covers seven Go test-design practices (`GB-TD1` to `GB-TD7`) verified against the Go FAQ, `testing` and `testing/synctest` docs, Go release notes (1.14–1.25), Go Wiki (`TableDrivenTests`, `TestComments`), the Google Go Style Guide (`/decisions`, `/best-practices`), and the Google Testing Blog, with `export_test.go`, `testing/synctest`, and `t.Setenv`/`t.Chdir` parallel panics also run offline in `golang:1.27.4` (`research/go/go-expansion-2026-12-12/`) on 2026-12-12 ✅[^lab].

How to read the **Applies** column: `always` (use by default), `check version` (requires the Go version in front-matter).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Fake | A working lightweight implementation with simplified real state (for example, an in-memory map store) | A training flight simulator that flies like the plane without burning fuel |
| Mock | A test double pre-programmed with expected method calls that fails if interactions differ | A script supervisor checking every exact word an actor speaks |
| Stub | A double that returns canned values with no real behavior | A cardboard cutout holding a fixed sign |
| Spy | A double that records calls and arguments for later inspection | A security camera logging who walked through a door |
| Black-box test | A test in `package foo_test` that imports `foo` as an external caller | Testing a vending machine from the front panel rather than opening the back |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| `t.Helper()`, `cmp.Diff`, golden files, `-shuffle=on`, `go build -cover`, `iotest`, `testing.Short` | `go/best-practices/testing.md` (`GB-T1`–`GB-T7`) |
| `t.Error` vs `t.Fatal`, `b.Loop`, fuzzing, test cache `-count=1` | `go/tooling/testing-benchmarks-and-fuzzing.md` |
| `testing/synctest` bubble rules and durable blocking | `go/concurrency/patterns-and-goroutine-leaks.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-TD1` | A giant table-driven loop full of `if tc.wantErr` branches or unnamed `#0` cases | Keep table loops branch-free (split divergent behaviors into separate tests), name every subtest (`t.Run(tc.name, ...)`), and avoid `/` in subtest names | always | Google Go Style Decisions advises separate test functions when table logic would need conditions, and a description field for every row ✅[^google-decisions]; table-driven layout per the Go Wiki ✅[^wiki-tdt]; `go test -run` splits on `/` ✅[^testing-pkg] |
| `GB-TD2` | Failure messages reading `expected 5, got 3` or `mismatch` without inputs | Print `Func(input) = got, want` — function name, inputs, actual (`got`) before expected (`want`) | always | Google Go Style Decisions and Go Wiki TestComments prescribe `got` before `want` with function and input so failures diagnose without reading test code ✅[^google-decisions] ✅[^wiki-tc] |
| `GB-TD3` | Reaching for `testify/assert` or a custom `assertEqual` helper by habit | Write plain `if` checks with `t.Errorf`/`t.Fatalf` and `cmp.Diff` (keep assertions out of helper mini-DSLs) | always | The Go FAQ explains Go omits assertions to avoid lazy error handling and premature aborts ✅[^faq]; Google Style Decisions and TestComments advise against assertion libraries ✅[^google-decisions] ✅[^wiki-tc] |
| `GB-TD4` | Mocking every internal interface with call-expectation frameworks | Follow the hierarchy **Real → Fake → Mock**; use real transports (`httptest`, `net.Pipe`) and reusable fakes in companion `footest` packages | always | The Google Testing Blog warns that overusing mocks leaks implementation details into tests, so tests must change when the implementation does, and suggests fakes or the real thing ✅[^gtb-mocks]; it separates stubs, mocks and fakes ✅[^gtb-doubles]. Google Go Style Decisions prefers testing through the real implementation's public API ✅[^google-decisions], and Best Practices prefers real transports ✅[^google-bp] |
| `GB-TD5` | Every test placed in `package foo` by default, or internals exported just for tests | Default to black-box `package foo_test` to exercise the real exported API; use `package foo` for internal invariants, or a narrow `export_test.go` bridge | always | `package foo_test` compiles as an external consumer and breaks helper import cycles; `*_test.go` files (like `export_test.go`) are excluded from normal builds ✅[^testing-pkg] |
| `GB-TD6` | Helper functions returning a temp dir or server that the caller must remember to close, or `t.Setenv` inside `t.Parallel()` | Register teardown inside helpers with `t.Cleanup`, use `t.TempDir`, and never combine `t.Setenv`/`t.Chdir` with `t.Parallel()` | check version | `t.Cleanup` (Go 1.14) runs LIFO after subtests; `t.TempDir` (Go 1.15) auto-cleans; `t.Setenv` (Go 1.17) and `t.Chdir` (Go 1.24) cannot be used in parallel tests or tests with parallel ancestors ✅[^testing-pkg] ✅[^go114] ✅[^go115] ✅[^go117] ✅[^go124], and both panicked when tried in the Go 1.27.4 lab ✅[^lab] |
| `GB-TD7` | `time.Sleep(100 * time.Millisecond)` waiting for goroutines or timeouts in tests | Synchronize with channels/`WaitGroup` for event ordering, and use `testing/synctest` (Go 1.25+) for timeouts, retries, and timers | check version | `testing/synctest` (GA in Go 1.25) runs code in an isolated bubble with a fake clock that advances instantly when all goroutines are durably blocked ✅[^synctest-pkg] ✅[^go125] |

## Lookup notes

### `GB-TD1`: Slice vs. map for table-driven tests
- **Slice (`[]struct{ name string; ... }`):** Runs cases in deterministic source order and keeps diffs readable; requires an explicit `name` field so failures never print `#0`.
- **Map (`map[string]struct{ ... }`):** Duplicate case names in a map literal are a compile error, and map iteration order is unspecified, which the Go Wiki says helps keep each case independent of the others ✅[^wiki-tdt].
- When not using `t.Run`, use `t.Errorf` followed by `continue` instead of `t.Fatalf` so one failing row does not hide failures in the remaining rows ✅[^google-bp] ✅[^google-decisions].

### `GB-TD2` and `GB-TD3`: `got, want` vs. `cmp.Diff(want, got)` — and `testify` in the ecosystem
- For direct comparisons, print `got` before `want`: `t.Errorf("Parse(%q) = %v, want %v", in, got, want)` ✅[^google-decisions] ✅[^wiki-tc].
- For `cmp.Diff` (`GB-T2`), label the diff with its direction, as in Google's key `(-want +got)` ✅[^google-decisions]; `cmp.Diff(want, got)` produces that direction. Google lists the `got`/`want` argument order in `cmp.Diff` as a non-decision — be locally consistent ✅[^google-decisions].
- Note that while the Go FAQ (Rank 1) and Google Go Style Guide (Rank 4) advise against assertion libraries ✅[^faq] ✅[^google-decisions], Uber's Go Style Guide (Rank 4) uses `testify/require` and `testify/assert` in its own examples (see `go/best-practices/style-guides-comparison.md` for the comparison).

### `GB-TD4`: Companion test-double packages (`footest`)
When a package `creditcard` needs a reusable fake across several callers, Google's Best Practices recommends placing it in a companion package named by appending `test`, here `creditcardtest` ✅[^google-bp] — the same naming as the standard library's `net/http/httptest`, `testing/iotest`, and `testing/fstest`. Test the fake itself against the same contract test suite as the real implementation so the fake cannot drift silently.

### `GB-TD5`: The `export_test.go` bridge pattern
When a black-box `package foo_test` test needs one narrow hook into an unexported helper or constant without exporting it to production callers, add `export_test.go` in `package foo`:
```go
package foo

// Exported only during `go test` for package foo_test.
var ParseHeaderForTest = parseHeader
```
Because the file ends in `_test.go`, `go build` never includes it in production binaries, while `go test` makes `foo.ParseHeaderForTest` visible to `package foo_test`. In the Go 1.27.4 lab, `doclab_test` called `doclab.HelperHiddenForTest()` successfully via `export_test.go`, `synctest.Test` completed a 10-second `time.Sleep` in `17.701µs` of real time, and both `t.Setenv` and `t.Chdir` inside `t.Parallel()` panicked with `testing: test using t.Setenv, t.Chdir, or cryptotest.SetGlobalRandom can not use t.Parallel` ✅[^lab].

## Takeaways
- Keep every table-driven test loop branch-free with named subtests; split divergent error or setup paths into separate tests. [rule-candidate]
- Write failure messages as `Func(input) = got, want` using plain `if` + `t.Errorf` + `cmp.Diff` instead of assertion DSLs. [rule-candidate]
- Prefer real implementations and lightweight fakes (in companion `footest` packages) over interaction-verifying mocks. [rule-candidate]
- Default to `package foo_test` for API tests, use `t.Cleanup`/`t.TempDir` inside test helpers, and replace `time.Sleep` with synchronization channels or `testing/synctest`. [rule-candidate]

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- `go/lab-setup.md` — offline Go 1.27.4 lab (`golang:1.27.4`, `linux/amd64`, `--network none`, 2026-12-12). Programs and captured output: `research/go/go-expansion-2026-12-12/out/run.txt`. [^lab]
- [Frequently Asked Questions (FAQ)](https://go.dev/doc/faq) — Go team, living. Rank 1. Backs: `GB-TD3`, Lookup notes (why Go omits assertions). [^faq]
- [Package testing](https://pkg.go.dev/testing) — Go team, Go 1.27. Rank 1. Backs: `GB-TD1`, `GB-TD5`, `GB-TD6` (`t.Run`, `_test.go` compilation, `Cleanup`, `TempDir`, `Setenv`, `Chdir`). [^testing-pkg]
- [Package testing/synctest](https://pkg.go.dev/testing/synctest) — Go team, Go 1.27. Rank 1. Backs: `GB-TD7`. [^synctest-pkg]
- [Go 1.14 Release Notes](https://go.dev/doc/go1.14) — Go team, 2020. Rank 1. Backs: `GB-TD6` (`T.Cleanup`). [^go114]
- [Go 1.15 Release Notes](https://go.dev/doc/go1.15) — Go team, 2020. Rank 1. Backs: `GB-TD6` (`T.TempDir`). [^go115]
- [Go 1.17 Release Notes](https://go.dev/doc/go1.17) — Go team, 2021. Rank 1. Backs: `GB-TD6` (`T.Setenv`). [^go117]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: `GB-TD6` (`T.Chdir`). [^go124]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: `GB-TD7` (`testing/synctest` GA). [^go125]
- [Go Wiki: TableDrivenTests](https://go.dev/wiki/TableDrivenTests) — Go Wiki, living. Rank 3. Backs: `GB-TD1`, Lookup notes (slice vs map tables). [^wiki-tdt]
- [Go Wiki: TestComments](https://go.dev/wiki/TestComments) — Go Wiki, living. Rank 3. Backs: `GB-TD2`, `GB-TD3`, Lookup notes. [^wiki-tc]
- [Go Style Decisions](https://google.github.io/styleguide/go/decisions) — Google, living (2022). Rank 4. Backs: `GB-TD1` (table-driven tests), `GB-TD2`, `GB-TD3`, `GB-TD4` (test through the real implementation), Lookup notes (`got` before `want`, assertion libraries, diff key, keep going). [^google-decisions]
- [Go Style Best Practices](https://google.github.io/styleguide/go/best-practices) — Google, living (2022). Rank 4. Backs: `GB-TD4` (real transports), Lookup notes (`footest` packages, `t.Error` + `continue`). [^google-bp]
- [Testing on the Toilet: Don't Overuse Mocks](https://testing.googleblog.com/2013/05/testing-on-toilet-dont-overuse-mocks.html) — Andrew Trenk, Google Testing Blog, 2013. Rank 4. Backs: `GB-TD4`. [^gtb-mocks]
- [Testing on the Toilet: Know Your Test Doubles](https://testing.googleblog.com/2013/07/testing-on-toilet-know-your-test-doubles.html) — Andrew Trenk, Google Testing Blog, 2013. Rank 4. Backs: `GB-TD4` (stub, mock and fake taxonomy). [^gtb-doubles]

## Related
- `go/best-practices/testing.md` — `t.Helper`, `cmp.Diff`, golden files, `-shuffle`, integration coverage, `iotest`, and `testing.Short` (`GB-T1`–`GB-T7`).
- `go/tooling/testing-benchmarks-and-fuzzing.md` — `go test` mechanics, `b.Loop`, fuzzing, and caching.
- `go/concurrency/patterns-and-goroutine-leaks.md` — `testing/synctest` mechanics.
- `go/best-practices/style-guides-comparison.md` — Google vs. Uber stance on assertion libraries.
