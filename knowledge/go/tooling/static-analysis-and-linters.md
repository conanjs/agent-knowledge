---
schema: knowledge-doc/v1
type: concept
topic: go/tooling
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-11-30 and 2026-12-01, linux/arm64 in the golang:1.27.4 image; review re-run of 2026-12-02, linux/amd64; follow-up run of 2026-12-02, Windows 11 x64 native, Go 1.27.4", "golang.org/x/tools v0.53.0 (go/analysis), staticcheck 2026.2.2 (v0.8.2), golangci-lint v2.15.0, errcheck v1.30.0", "go fix with modernizers: Go ≥ 1.26"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [go, golang, static-analysis, go-vet, go-analysis, analyzer, unitchecker, singlechecker, analysistest, suggested-fixes, go-fix, staticcheck, golangci-lint, errcheck, linters, generated-code]
ranked-sources: true
---

# Static analysis in Go: vet, analyzers, staticcheck and golangci-lint

## Summary
**TL;DR:** Go's static-analysis tools share one framework, `golang.org/x/tools/go/analysis`: an *analyzer* inspects one package at a time with full type information and reports diagnostics, optionally with suggested fixes. `go vet` runs 35 analyzers in Go 1.27.4, `go test` runs a high-confidence subset of 11, and `go fix` runs 26 fixers, mostly modernizers, built on the same framework ✅[^lab]. staticcheck and golangci-lint add many more checks; in the lab, golangci-lint's default set (through errcheck) and errcheck itself found three dropped errors that `go vet` did not report, and staticcheck alone did not ✅[^lab]. A project can write its own analyzer in about 100 lines and run it through `go vet -vettool` and `go fix -fixtool` ✅[^lab].
**Use this when:** you choose linters for a Go project, wonder why `go vet` passed but a linter did not, suppress a finding, analyze code for several operating systems, or want to turn a recurring review comment into an automatic check.
**Not this doc:** the `go` command's flags in general → `go/tooling/go-command-and-build-reference.md`; what to run in CI and how → `go/best-practices/tooling-and-ci.md`; `gofmt` → `go/introduction/toolchain-and-compatibility.md`; vulnerability scanning → `go/tooling/vulnerability-scanning-with-govulncheck.md`.

## Problem
The compiler accepts much code that is wrong: a dropped error from `Flush`, a `%d` given a string, a mutex copied by value, `os.IsNotExist` on a wrapped error. `go vet` catches some of these, and `go test` silently runs only a part of `go vet`, so a team that runs only `go test` believes vet is on. Linters disagree with each other, report different names for the same problem, and need suppressions that should be explained. Without a clear picture of what each tool runs, a CI (continuous integration) pipeline either misses real bugs or drowns in noise.

## Mental model
**Analogy:** the compiler is a grammar checker: it rejects sentences that do not parse. Analyzers are proof-readers, each trained on one kind of mistake ("this paragraph promises a result and never delivers it"). `go vet` is the house team of proof-readers that ships with Go; staticcheck is a larger specialist team; golangci-lint is an agency that hires many teams and merges their notes. A suggested fix is a proof-reader's correction written in the margin, which `go fix` can apply.

**Artifact:** the shape of an analyzer, from the lab's `isnotexist` checker (built on `golang.org/x/tools` v0.53.0) ✅[^lab]:
```go
var Analyzer = &analysis.Analyzer{
	Name:     "isnotexist",
	Doc:      "report os.IsNotExist calls, which miss wrapped errors; suggest errors.Is(err, fs.ErrNotExist)",
	Requires: []*analysis.Analyzer{inspect.Analyzer}, // reuse the shared AST inspector
	Run:      run,                                    // gets a *analysis.Pass per package
}
// cmd/isnotexist/main.go:  func main() { singlechecker.Main(isnotexist.Analyzer) }
```

## How it works

### The analysis framework
1. An `Analyzer` describes one analysis: its name, documentation, flags, the analyzers it depends on, and its logic ✅[^analysis-pkg].
2. A `Pass` gives the `Run` function one Go package with its syntax trees and type information, and collects its diagnostics ✅[^analysis-pkg]. `Requires` lists analyzers that must run first on the same package; their results are available to this one ✅[^analysis-pkg].
3. A `Fact` is an intermediate result attached to a declaration or a package (such as "never returns") that carries information from a dependency to the packages that import it ✅[^analysis-pkg].
4. A `SuggestedFix` is a set of non-overlapping text edits attached to a diagnostic ✅[^analysis-pkg].
5. Drivers run analyzers. `singlechecker` builds a command for one analyzer ✅[^singlechecker-pkg]; `unitchecker` analyzes one compilation unit for a build system and is what `go vet -vettool=./my.exe` calls ✅[^unitchecker-pkg]. A driver may analyze each package in a separate process, so facts must be serializable ✅[^analysis-pkg]; `unitchecker` writes them, with the export data, to a file that the units importing the package read ✅[^unitchecker-pkg].
6. `analysistest.Run` checks an analyzer against packages under `testdata`, matching `// want "…"` comments in the source ✅[^analysistest-pkg].

### What `go vet`, `go test` and `go fix` run in Go 1.27.4
| Command | Analyzers | Source |
|---|---|---|
| `go vet` | 35, all run by default; their names and one-line purposes are in `go/tooling/go-command-and-build-reference.md` (table "`go vet` analyzers") | `go tool vet help` ✅[^lab]; the same 35 names on Windows 11 x64 native ✅[^followup] |
| `go test` (before the tests) | 11: atomic, bools, buildtag, directive, errorsas, ifaceassert, nilfunc, printf, stdversion, stringintconv, tests; `-vet=off` disables, `-vet=all` runs all | `go help test` ✅[^lab] |
| `go fix` | 26 analyzers, mostly modernizers such as any, minmax, rangeint, stringsbuilder, stringscut, testingcontext and waitgroupgo, plus the source-level inliner `inline` | `go tool fix help` ✅[^lab] |

Go 1.26 rebuilt `go fix` on the same analysis framework as `go vet`, so the same analyzers can report in `go vet` and apply fixes in `go fix` ✅[^go126]; Go 1.27 made `go test` run `stdversion` by default and added four modernizers ✅[^go127].

### staticcheck
- Checks are grouped by prefix: SA (`staticcheck`: misuses of the standard library, concurrency, testing, dead code, correctness, performance, dubious constructs), S (`simple`: simplifications), ST (`stylecheck`: style) and QF (`quickfix`: refactorings) ✅[^staticcheck-checks].
- Its default configuration enables `"all"` except SA9003, ST1000, ST1003, ST1016, ST1020, ST1021, ST1022 and ST1023 ✅[^staticcheck-config].
- `//lint:ignore Check1[,Check2] reason` ignores the listed checks on the next line, and the reason is required ✅[^staticcheck-config].

### golangci-lint
- golangci-lint runs many linters in one process. v2 configuration files start with `version: "2"`, and `linters.default` selects a base set (`standard` by default, or `all`, `none`, `fast`) ✅[^golangci-config].
- In v2.15.0 the standard set was errcheck, govet, ineffassign, staticcheck and unused ✅[^lab].
- `//nolint:<linter>` suppresses a finding on one line; `//nolint:all` suppresses every linter ✅[^golangci-nolint].

### Generated code and build tags
1. Generated files carry a line matching `^// Code generated .* DO NOT EDIT\.$` ✅[^lab].
2. The lab's analyzer still reported a finding in such a file, but neither `go fix -diff` nor `go vet -fix -diff` proposed an edit to it ✅[^lab]: the `x/tools` fix driver skips any fix with an edit in a generated file ✅[^driverutil-src].
3. Analysis sees only the files of the current build configuration: a file for `GOOS=windows` was analyzed only when `GOOS=windows` was set ✅[^lab].

## Worked example
The `isnotexist` analyzer (100 lines) reports `os.IsNotExist(x)` and suggests `errors.Is(x, fs.ErrNotExist)`, adding the imports ✅[^lab]. It decides by type information, through `typeutil.StaticCallee`, not by the spelling `os.`. A sample module has calls in `main.go`, `main_test.go`, a generated `gen.go` and a Windows-only `only_windows.go` ✅[^lab].

| Step | Command | Result |
|---|---|---|
| 1 | `go test ./...` in the analyzer module | `ok` (analysistest with `// want` comments) |
| 2 | `go run .` in the sample | `os.IsNotExist(err): true`, `os.IsNotExist(wrapped): false` |
| 3 | `go vet ./...` | nothing, exit 0 |
| 4 | `isnotexist ./...` (singlechecker) | 4 findings (`gen.go`, two in `main.go`, `main_test.go`), exit 3 |
| 5 | `isnotexist -test=false ./...` | 3 findings: test files skipped |
| 6 | `GOOS=windows isnotexist ./...` | 5 findings: `only_windows.go` added |
| 7 | `go vet -vettool=bin/isnotexist ./...` | the same 4 findings, exit 1 |
| 8 | `go vet -vettool=… -json ./...` | JSON with `suggested_fixes`: an import edit and the call rewrite |
| 9 | `go fix -fixtool=bin/isnotexist -diff ./...` | diffs for `main.go` and `main_test.go` only, exit 1; `gen.go` untouched |

✅[^lab]. Exit statuses: singlechecker exited 3 and `go vet` exited 1 when there were findings; `go fix -diff` exits non-zero when the diff is not empty ✅[^lab].

**Linters on one file with three dropped errors** (`defer f.Close()` on a written file, `json.NewEncoder(w).Encode(r)`, `w.Flush()`) and one overwritten `err` ✅[^lab]:

| Tool | Findings |
|---|---|
| `go vet ./...` | none |
| errcheck v1.30.0 | the three dropped errors; with `-blank`, also an explicit `_ = os.Remove(tmp)` |
| staticcheck 2026.2.2 | SA4006 (`this value of err is never used`) and SA4017; not the dropped errors |
| golangci-lint v2.15.0, default set | the three dropped errors (errcheck) and the overwritten `err` (ineffassign), 4 issues, exit 1 |

The lab's original lint file, re-run on 2026-12-03 with the same image digest and tool binaries, gave the same 4 issues, and 6 with `issues.uniq-by-line: false` (`staticcheck: 2`, SA4006 and SA4017): both staticcheck findings sit on the overwritten `err` line, which ineffassign already reports, so the default one-issue-per-line rule hides them ✅[^t165]. On a rebuilt file with the same findings, where the `TrimSpace` call stood on its own line, golangci-lint also reported SA4017 through its staticcheck linter (5 issues: `errcheck: 3`, `ineffassign: 1`, `staticcheck: 1`); the SA4006 on the `err` line appeared only with `issues.uniq-by-line: false` ✅[^rerun], because golangci-lint keeps one issue per line by default ✅[^golangci-config]. The same tool versions built natively on Windows 11 x64 with Go 1.27.4 gave the same findings on that file, 5 issues and 6 with `uniq-by-line: false` ✅[^followup].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A team runs only `go test` | Only 11 of 35 vet analyzers run ✅[^lab] | `go test` uses a high-confidence subset |
| A finding in a generated file | Reported, but `go fix` does not edit the file ✅[^lab] | Fixes touching generated files are skipped ✅[^driverutil-src] |
| Code behind `//go:build windows` | Not analyzed on Linux ✅[^lab] | Analysis follows the build configuration |
| Same problem, different tools | staticcheck said SA4006, and golangci-lint showed only ineffassign on that line ✅[^lab] | Different linters overlap; golangci-lint also runs staticcheck, but by default (`issues.uniq-by-line: true`) it keeps one issue per line ✅[^golangci-config] |
| `//lint:ignore` without a reason | Not a valid directive ✅[^staticcheck-config] | The reason is required |
| A custom analyzer matches by name only | False positives on a local package called `os` | Use type information (`typeutil.StaticCallee`) |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `go vet` only | Ships with Go; few false positives | Misses dropped errors and many bug patterns |
| staticcheck | Deep bug checks with documented IDs; one binary | No dropped-error check of its own; separate install |
| golangci-lint | Many linters, one config, formatters | Large dependency; versions must be pinned; findings overlap |
| A custom analyzer | Encodes a team rule exactly, with fixes | Code to maintain; must use type information to avoid false positives |

## Takeaways
- Run the full `go vet ./...` and at least one linter that checks dropped errors; `go test` covers only part of vet. [rule-candidate]
- Explain every suppression: `//lint:ignore` needs a reason, and `//nolint` should name the linter. [rule-candidate]
- Analyze each target `GOOS`/`GOARCH` that has its own files. [rule-candidate]
- Turn a review comment that keeps coming back into a `go/analysis` analyzer with a suggested fix, tested with `analysistest`.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-11-30 and 2026-12-01: the `isnotexist` analyzer on `golang.org/x/tools` v0.53.0, errcheck v1.30.0, staticcheck 2026.2.2 and golangci-lint v2.15.0 installed through the module proxy; `go tool vet help`, `go help test`, `go tool fix help` and `go help generate` read in the same image. Programs, scripts and outputs: `research/go/lab-2026-11/tooling/` (folders mapped in that lab's README.md). [^lab]
- `research/go/lab-2026-11/tooling/06-golangci/` — the first lab's lint sample (`sample/main.go`), its script and output (`run.sh`, `out.txt`), and a re-run on 2026-12-03 on macOS arm64 in `golang@sha256:205c7636d74e0ffbe3d007162df7d74f859f5a8c8322dfb9f907977686c126cf` (Go 1.27.4, `--network none`) with the lab's golangci-lint v2.15.0, staticcheck 2026.2.2 and errcheck v1.30.0 (`rerun-2026-12-03.txt`): `go vet` exit 0; golangci-lint `4 issues: errcheck: 3, ineffassign: 1`, and `6 issues` with `staticcheck: 2` under `uniq-by-line: false`; staticcheck SA4006 and SA4017 both at `main.go:60`; errcheck the three dropped errors. [^t165]
- `go/lab-setup.md` — review re-run on 2026-12-02 in `golang:1.27.4` (Go 1.27.4 linux/amd64; image index `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64 manifest `sha256:e65b9442d27a8cbb2fde9128832d75154664528d8ab6b5b6e951800d613cc12a`; the tag no longer resolves to the digest of the first lab, so pull by digest to reproduce), on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, with staticcheck 2026.2.2, errcheck v1.30.0 and golangci-lint v2.15.0: the lint file rebuilt from this doc (`defer f.Close()`, `json.NewEncoder(w).Encode(r)` and `w.Flush()` dropped, `err = os.Chmod(...)` overwritten, `strings.TrimSpace(path)` discarded on its own line): `go vet` silent; errcheck the three dropped errors; staticcheck only `SA4006` and `SA4017`; golangci-lint with the default set `5 issues: errcheck: 3, ineffassign: 1, staticcheck: 1` (SA4017), exit 1; with `issues.uniq-by-line: false`, 6 issues, adding `SA4006: this value of err is never used (staticcheck)` on the line of the ineffassign issue. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- Follow-up run on 2026-12-02 — Windows 11 x64 native, Go 1.27.4 (official `go1.27.4.windows-amd64.zip`, SHA-256 `178ab98950ac69ab25069307dc6ade79f3816e414cce95b4da166a115cde1e7e`, `go version go1.27.4 windows/amd64`), Intel i7-10750H, shared machine; golangci-lint v2.15.0, staticcheck 2026.2.2 and errcheck v1.30.0 built with `go install`. Programs and outputs: `research/_audit/windows-review-2026-12-02/go-followup-lab/` (`out/f19-native.txt`, `f10`). `go tool vet help` listed the same 35 analyzers as `go/tooling/go-command-and-build-reference.md`, in the same order; `go help test` named the same 11; `go tool fix help` listed 26 fixers. On the rebuilt lint file of `[^rerun]`: `go vet` exit 0; errcheck the three dropped errors; staticcheck `SA4006` and `SA4017`; golangci-lint `5 issues: errcheck: 3, ineffassign: 1, staticcheck: 1`, exit 1, and with `issues.uniq-by-line: false` 6 issues, adding `SA4006` on the ineffassign line. [^followup]
- [Package analysis](https://pkg.go.dev/golang.org/x/tools/go/analysis@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: How it works (Analyzer, Pass, Requires, Fact, SuggestedFix, serializable facts). [^analysis-pkg]
- [Package unitchecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/unitchecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: How it works (driver for `go vet -vettool`, facts written with the export data to files the importing units read). [^unitchecker-pkg]
- [Package singlechecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/singlechecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: How it works. [^singlechecker-pkg]
- [Package analysistest](https://pkg.go.dev/golang.org/x/tools/go/analysis/analysistest@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: How it works (`// want` comments). [^analysistest-pkg]
- [internal/analysis/driverutil/fix.go at v0.53.0](https://github.com/golang/tools/blob/v0.53.0/internal/analysis/driverutil/fix.go) — Go team, 2026. Rank 1. Backs: How it works, Edge cases (fixes that edit generated files are skipped). [^driverutil-src]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: How it works (`go fix` on the analysis framework). [^go126]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: How it works (`stdversion` in `go test`, new modernizers). [^go127]
- [Checks](https://staticcheck.dev/docs/checks/) — Staticcheck project, living. Rank 1. Backs: How it works (check groups). [^staticcheck-checks]
- [Configuration](https://staticcheck.dev/docs/configuration/) — Staticcheck project, living. Rank 1. Backs: How it works (default checks, `//lint:ignore`); Edge cases. [^staticcheck-config]
- [Configuration File](https://golangci-lint.run/docs/configuration/file/) — golangci-lint project, v2. Rank 1. Backs: How it works (`version: "2"`, `linters.default`); Worked example and Edge cases (`issues.uniq-by-line`, default `true`). [^golangci-config]
- [False Positives](https://golangci-lint.run/docs/linters/false-positives/) — golangci-lint project, v2. Rank 1. Backs: How it works (`//nolint`). [^golangci-nolint]

## Related
- `go/best-practices/tooling-and-ci.md` — what to run in CI.
- `go/best-practices/error-handling.md` — the dropped-error findings in context.
- `go/tooling/go-command-and-build-reference.md` — `go vet` and `go fix` flags.
- `go/introduction/toolchain-and-compatibility.md` — `gofmt`.
