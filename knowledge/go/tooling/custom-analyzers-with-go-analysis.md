---
schema: knowledge-doc/v1
type: how-to
topic: go/tooling
status: verified
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "golang.org/x/tools v0.53.0"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [go, golang, static-analysis, go-analysis, analyzer, facts, analysistest, singlechecker, multichecker, go-vet, vettool, house-rules]
derived-from: [go/tooling/custom-analyzers-with-go-analysis-deep-dive.md]
ranked-sources: true
---

# Write a custom Go analyzer with go/analysis and run it through go vet

## Summary
**TL;DR:** Put the check in a package that exports an `*analysis.Analyzer`, test it with `analysistest` and `// want` comments (diagnostics and facts), wrap it in `singlechecker.Main` for a command, and run that same binary with `go vet -vettool=$(which mychecker) ./...` to get per-package caching ✅[^analysis] ✅[^singlechecker] ✅[^lab]. Use an object fact when the rule must follow calls into other packages ✅[^analysis] ✅[^lab].
**Use this when:** a review comment keeps coming back (a banned call such as `time.Sleep` outside tests, a required `context.Context` argument) and you want a mechanical check in CI (continuous integration) and in `go vet`.
**Not this doc:** why facts, drivers and the vet cache work the way they do, with all lab runs → `go/tooling/custom-analyzers-with-go-analysis-deep-dive.md`; the built-in vet analyzers, suggested fixes and `go fix -fixtool` → `go/tooling/static-analysis-and-linters.md`.

## Goal & prerequisites
**End state:** a module `example.com/nosleep` with the analyzer, a passing `go test`, a `nosleep` command, and `go vet -vettool` reporting `time.Sleep in non-test code` in a target module.

**Needs:**
- Go 1.27.4, the version the lab ran (earlier versions were not tried), and network access to the module proxy for `golang.org/x/tools` v0.53.0 ✅[^lab].
- A target module to check (the lab's `sample`).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Analyzer | A named check with a `Run(pass)` function ✅[^analysis] | An inspector's checklist |
| Fact | A note one package's pass leaves on an object for passes on importing packages ✅[^analysis] | A sticker on a part that the next inspector reads |
| Vet tool | A checker binary that `go vet -vettool` runs once per package ✅[^unitchecker] | A hired inspector the building authority schedules |

## Steps
1. Create the module in a folder `analyzer/` next to the target module (the lab's layout: `analyzer/` and `sample/` side by side) and pin the framework:
   ```sh
   go mod init example.com/nosleep
   go get golang.org/x/tools@v0.53.0
   ```
   After the code of steps 2 to 5 exists, run `go mod tidy`; in the lab it added `golang.org/x/mod` v0.43.0 and `golang.org/x/sync` v0.25.0 as indirect requirements ✅[^lab].
2. Write the analyzer in `nosleep/nosleep.go`: declare `Requires: []*analysis.Analyzer{inspect.Analyzer}`, `FactTypes: []analysis.Fact{new(sleeps)}` and `Run`. In `Run`, take the inspector from `pass.ResultOf[inspect.Analyzer]`, visit `*ast.FuncDecl` nodes, skip files whose name ends in `_test.go`, resolve each call with `typeutil.StaticCallee(pass.TypesInfo, call)`, and:
   - for `time.Sleep`: `pass.Reportf(call.Pos(), "time.Sleep in non-test code")` and `pass.ExportObjectFact(fn, new(sleeps))`;
   - for a callee in another package: `if pass.ImportObjectFact(callee, new(sleeps)) { pass.Reportf(…) }`.

   The fact type needs `AFact()` and, for readable test expectations, `String()` ✅[^analysis] ✅[^lab]. Full file: `research/go/custom-analyzers-2026-12-04/analyzer/nosleep/nosleep.go`.
3. Add test data under `nosleep/testdata/src/<pkg>/` (GOPATH layout, since there is no `go.mod` there) with expectations ✅[^analysistest]:
   ```go
   func Wait() { // want Wait:"sleeps"
       time.Sleep(time.Millisecond) // want "time.Sleep in non-test code"
   }
   ```
   and in package `b`: `a.Wait() // want "call to a.Wait, which calls time.Sleep"`.
4. Write the test:
   ```go
   func TestNoSleep(t *testing.T) {
       analysistest.Run(t, analysistest.TestData(), nosleep.Analyzer, "a", "b")
   }
   ```
5. Add the command `cmd/nosleep/main.go`:
   ```go
   func main() { singlechecker.Main(nosleep.Analyzer) }
   ```
   To ship several analyzers in one binary, use `multichecker.Main(nosleep.Analyzer, nilness.Analyzer)` ✅[^multichecker] ✅[^lab].
6. Install and run standalone from the target module:
   ```sh
   GOBIN=$PWD/bin go install ./cmd/nosleep
   cd ../sample && ../analyzer/bin/nosleep ./...
   ```
7. Run it through `go vet`, which caches per package, still from `sample/`:
   ```sh
   go vet -vettool="$PWD/../analyzer/bin/nosleep" ./...
   ```
   ✅[^vet] ✅[^singlechecker] With the binary on `PATH` (a plain `go install`), `-vettool=$(which nosleep)` works the same way; the lab used an absolute path, `/tmp/bin/nosleep`. (Corrected on 2026-12-04: the command was `go vet -vettool=$(which nosleep) ./...`, which finds nothing after step 6 installs into `$PWD/bin`, a folder not on `PATH`.)

## Verify
| Check | Expected (lab) |
|---|---|
| `go test ./nosleep` | `--- PASS: TestNoSleep` ✅[^lab] |
| `nosleep ./...` in `sample` | `lib/lib.go:7:18: time.Sleep in non-test code`, `app/main.go:11:2: call to lib.Backoff, which calls time.Sleep`, `app/main.go:17:2: time.Sleep in non-test code`; nothing from `_test.go`; exit 3 ✅[^lab] |
| `go vet -vettool=… ./...` | the same 3 diagnostics, exit 1 ✅[^lab] |
| `go vet -x -vettool=… ./...` twice | first run: lines matching `nosleep … vet.cfg`, the first one `TERM='dumb' /tmp/bin/nosleep -json $WORK/b007/vet.cfg` (74 such lines in the lab); second run: none, same diagnostics ✅[^lab] (Corrected on 2026-12-04: the expected line was given as `… nosleep -json $WORK/bNNN/vet.cfg` for all 74; the raw output shows `-json` only on the first line it kept) |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `unexpected fact: sleeps` from `analysistest` | `analysistest` checks exported facts as well as diagnostics ✅[^analysistest] ✅[^lab] | Add `// want Wait:"sleeps"` on the line that declares the object |
| CI passes although `nosleep -json` printed findings | With `-json` the standalone command exited 0 ✅[^lab] | Fail on the JSON content, or run without `-json` (exit 3) or through `go vet` (exit 1) |
| The cross-package diagnostic is missing | The fact was not exported for the callee, or the type has no `FactTypes` entry ✅[^analysis] | Declare the fact type; export it from the pass of the package that declares the function |
| First `go vet -vettool` run is slow | The tool runs on every dependency, standard library included, to compute facts: 74 runs for a 2-package module ✅[^analysis] ✅[^lab] | Expected; later runs are cached (0 runs when nothing changed) |
| Diagnostics reported in `_test.go` files although you expected the driver to leave tests out | Drivers also analyze the test variant of each package (`[sample/app.test]` in the JSON) ✅[^lab] | Skip by file name in `Run`, as in step 2 |

## Rollback
Remove the `-vettool` flag from CI; `go vet` returns to its built-in analyzers ✅[^vet].

## Takeaways
- Encode a recurring review rule as a `go/analysis` analyzer with `analysistest` cases before enforcing it in CI. [rule-candidate]
- Run custom analyzers through `go vet -vettool` in CI to get per-package caching; keep the standalone command for local use.
- Use facts, not global variables, to carry knowledge between packages.

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/go/custom-analyzers-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`) with `golang.org/x/tools` v0.53.0: `analyzer/`, `sample/`, `run.sh`, raw output `out/run.txt`. [^lab]
- [Package analysis](https://pkg.go.dev/golang.org/x/tools/go/analysis@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: Summary, prerequisites, Step 2, Troubleshooting. [^analysis]
- [Package analysistest](https://pkg.go.dev/golang.org/x/tools/go/analysis/analysistest@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: Step 3, Troubleshooting. [^analysistest]
- [Package unitchecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/unitchecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: prerequisites (one run per package). [^unitchecker]
- [Package singlechecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/singlechecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: Summary, Steps 5 and 7. [^singlechecker]
- [Package multichecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/multichecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: Step 5. [^multichecker]
- [Command go: Report likely mistakes in packages](https://pkg.go.dev/cmd/go#hdr-Report_likely_mistakes_in_packages) — Go team, go1.27.4 (the same text as `go help vet`, saved in the lab's `godoc/analysis.txt`). Rank 1. Backs: Step 7, Rollback. Corrected on 2026-12-04: this entry cited [Command vet](https://pkg.go.dev/cmd/vet), whose go1.27.4 page does not mention `-vettool`. [^vet]
- `go/tooling/custom-analyzers-with-go-analysis-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `go/tooling/custom-analyzers-with-go-analysis-deep-dive.md` — facts, driver families and the four cached `go vet` runs.
- `go/tooling/static-analysis-and-linters.md` — the framework overview, suggested fixes, staticcheck and golangci-lint.
