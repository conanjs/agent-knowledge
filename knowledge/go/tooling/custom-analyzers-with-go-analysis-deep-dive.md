---
schema: deep-dive/v1
topic: go/tooling
status: draft
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "golang.org/x/tools v0.53.0"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: go/tooling/custom-analyzers-with-go-analysis.md, on: 2026-12-04 }
tags: [go, golang, static-analysis, go-analysis, analyzer, facts, analysistest, singlechecker, multichecker, unitchecker, go-vet, vettool, build-cache]
ranked-sources: true
---

# Custom Go analyzers deep dive: facts across packages, testing, and how go vet runs and caches them

## Summary
**TL;DR:** A `go/analysis` analyzer is a value with a `Run` function that sees one package at a time; to know something about another package it must use *facts*, which the driver computes for every dependency first and carries to importers ✅[^analysis]. Whole-program drivers (`singlechecker`, `multichecker`, `analysistest`) do this in one process and redo it on each run; `go vet -vettool` runs the tool once per package as a build action, so its results are cached like compiled code ✅[^analysis] ✅[^unitchecker]. In the lab a `nosleep` analyzer with one fact ran 74 times on its first `go vet` (most of them on standard-library packages, for their facts), 0 times on the second, once after a comment-only change to one package, and twice when that package's fact changed ✅[^lab].
**Use this when:** you write a house-rule checker (a banned call, a required argument), need it to see through calls into other packages, test it, ship it as a command or a `go vet` tool, or wonder why `go vet -vettool` is fast on the second run.
**Depth:** the analyzer and pass model with an object fact; `analysistest` expectations for diagnostics and facts; the three driver families and their command-line protocols; exit statuses; four `go vet -x` runs that show per-package runs, standard-library analysis and cache hits; the pitfalls.

## 1. Mental model

### 1.1 Words first

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Analyzer | A named check: `Run(pass)` plus metadata (`Requires`, `FactTypes`, `Doc`) ✅[^analysis] | One inspector's checklist |
| Pass | One run of one analyzer on one package, with syntax trees, type information and the `Report`/fact functions ✅[^analysis] | The inspector's visit to one building, with its plans |
| Fact | A serializable note attached to an object or package, exported by the pass that analyzes it and imported by passes on packages that import it ✅[^analysis] | A sticker the inspector leaves on a part, which the next building's inspector can read |
| Driver | The program that loads packages, runs analyzers in `Requires` order, moves facts, and prints diagnostics ✅[^analysis] | The inspection office that schedules visits |
| Vet tool | A driver binary passed to `go vet -vettool=prog` ✅[^vet] | An outside inspector the building authority hires |

### 1.2 Artifact

The lab analyzer, shortened ✅[^lab]:

```go
var Analyzer = &analysis.Analyzer{
    Name: "nosleep", Doc: "report time.Sleep in non-test code ...",
    Requires:  []*analysis.Analyzer{inspect.Analyzer},
    FactTypes: []analysis.Fact{new(sleeps)},
    Run:       run,
}
type sleeps struct{}               // object fact: this function calls time.Sleep
func (*sleeps) AFact()         {}
func (*sleeps) String() string { return "sleeps" }
```

## 2. Concept architecture

| Driver family | Packages from | Facts travel | Re-runs | Used by |
|---|---|---|---|---|
| Whole program: `singlechecker`, `multichecker`, `analysistest` | A `go list` query | In memory, one process | Everything, every run | Standalone commands and tests ✅[^analysis] |
| Unit checker: `unitchecker` | The build system, one compilation unit per run, via a `.cfg` file | In summary files next to the build outputs | Only units whose inputs changed | `go vet`, `go test`'s vet step, `go fix`, Bazel's nogo ✅[^analysis] ✅[^unitchecker] |
| Incremental server | gopls | Cached summary files | Changed packages | Editors ✅[^analysis] |

A `singlechecker` or `multichecker` binary also speaks the unit-checker protocol, so the same binary works standalone and as `-vettool` ✅[^analysis] ✅[^unitchecker] ✅[^singlechecker].

## 3. How it works

### 3.1 One pass

1. The driver runs `Requires` analyzers first and hands their results in `pass.ResultOf`; `nosleep` takes the `*inspector.Inspector` of `inspect.Analyzer` ✅[^analysis] ✅[^lab].
2. `Run` visits each `FuncDecl`, skips files ending in `_test.go`, resolves each call with `typeutil.StaticCallee`, and reports `time.Sleep` with `pass.Reportf` ✅[^lab].
3. When a function calls `time.Sleep`, `Run` calls `pass.ExportObjectFact(fn, new(sleeps))`; for a call into another package it calls `pass.ImportObjectFact(callee, new(sleeps))` and reports if a fact is found ✅[^lab].

### 3.2 Facts

1. An analyzer that uses facts declares their types in `FactTypes`; facts must be serializable with `encoding/gob`, deterministic (they may land in a content-addressed build cache), and stateless ✅[^analysis].
2. A pass may export facts only about its own package and its objects, and import facts about any package it depends on ✅[^analysis].
3. Drivers should analyze the whole transitive closure, standard library included, because a package's facts exist only if it was analyzed ✅[^analysis]. Lab: the first `go vet` run started the tool 74 times for a module of 2 packages ✅[^lab]; the action graph of a re-run shows 72 of them on standard-library packages and 2 on the module's ✅[^g4]. (Corrected on 2026-12-04: this read "74 times, 67 of them in `GOROOT` package directories"; 67 was what the lab script's `grep -B2` for a preceding `cd` line could attribute, and the same script gave 67, 71 and 71 in three passes of the re-run.)
4. Analyzers must not share information between packages by any other means ✅[^analysis].

### 3.3 Testing with `analysistest`

1. `analysistest.Run(t, analysistest.TestData(), a, "a", "b")` loads the patterns from `testdata`: a directory with `go.mod` is a module, otherwise a GOPATH-style tree with packages under `src/` ✅[^analysistest].
2. `// want "regexp"` expects a diagnostic on that line; `// want name:"regexp"` expects a fact on the object declared on that line, matched against `fmt.Sprint(fact)`; unexpected diagnostics and facts fail the test ✅[^analysistest].
3. Lab: the test passed with `// want Wait:"sleeps"` on `func Wait()`, and failed with `a/a.go:5:6: unexpected fact: sleeps` once that expectation was removed ✅[^lab].

### 3.4 `go vet -vettool`

1. `go vet -vettool=prog` replaces the built-in analyzers with `prog` ✅[^vet].
2. The build system runs the unit checker once per compilation unit, dependencies first; each run reads the package's sources and one summary per direct import and writes its own summary, so the build system can cache it or skip it when no input changed ✅[^unitchecker].
3. Protocol: `-V=full` and `-flags` describe the tool; `-json` writes diagnostics as JSON to standard output; the only argument is a `.cfg` file ✅[^unitchecker]. In go1.27.4 the first tool line that `go vet -x` printed was `TERM='dumb' /tmp/bin/nosleep -json $WORK/b007/vet.cfg` in run 1 and `… $WORK/b075/vet.cfg` in runs 3 and 4; all 74 tool lines of run 1 matched the pattern `/tmp/bin/nosleep.*vet.cfg`, and `go vet` printed the diagnostics in plain text ✅[^lab]. (Corrected on 2026-12-04: this said "every run … had the form `TERM='dumb' /tmp/bin/nosleep -json $WORK/b007/vet.cfg`"; the raw output keeps only the first tool line of each run and a count of lines matching that pattern, so `TERM='dumb'` and `-json` are shown for those first lines only.)
4. Cache behaviour, `go vet -x` with a fresh `GOCACHE` ✅[^lab]:

| Run | Change before it | Tool runs | Diagnostics printed |
|---|---|---|---|
| 1 | none (empty cache) | 74: 67 in `GOROOT` package directories, 2 in the module (`lib`, `app`), 5 that the script's `grep -B2` for a `cd` line did not attribute; the re-run's action graph: 72 standard-library packages and 2 module packages ✅[^g4] | 3 |
| 2 | none | 0 | the same 3, from the cache |
| 3 | a comment appended to `lib/lib.go` | 1 (`lib`) | the same 3 |
| 4 | `lib.Backoff` body emptied | 2 (`lib`, `app`) | 1 (`main.go:17`) |

The go1.27.4 source builds each vet action's cache key from, among other inputs, `pkg` (the action ID of the package's build action) and one `vetout <import path> <hash>` line per dependency's facts file ✅[^g4]. A re-run of the four runs with `GODEBUG=gocachehash=1`, which prints those inputs, and `-debug-actiongraph` showed ✅[^g4]:

- **Run 3:** `lib`'s key changed with its source and the tool ran for `lib`, but the facts file it wrote hashed the same as before (`vetout "sample/lib" SEEZcl4qRWaYhGUPBp0-` in runs 1, 2 and 3). `app`'s `pkg` input was also unchanged, so `app`'s key stayed `bc2772f2…` and `app` was served from the cache, with no command.
- **Run 4:** `lib`'s facts hash changed (`LCK_Wrersgb8p9Wkv1QZ`), `app` got a new key and was analyzed again, and lost the `call to lib.Backoff` diagnostic. In the same run `app`'s `pkg` input changed too, so two inputs of `app`'s key changed at once.

Run 3 thus shows that, in go1.27.4, an unchanged summary kept a dependent package cached ✅[^g4]. That run 4's fact change alone, with `app`'s build unchanged, would have re-run `app` is ⚠️ unverified (analysis, ours: follows from the key's `vetout` input, but no run isolated it). (Updated on 2026-12-04: this paragraph read "In run 3 `lib`'s summary came out unchanged, so `app` was served from the cache; in run 4 `lib`'s fact disappeared, so `app` was analyzed again and lost the `call to lib.Backoff` diagnostic ⚠️ unverified (analysis, ours: inferred from which units re-ran; the cache keys were not inspected)".)

## 4. Worked examples

From `research/go/custom-analyzers-2026-12-04/out/run.txt` ✅[^lab]; sample module `sample` with `lib.Backoff` (sleeps) and `app/main.go` (calls it, sleeps itself, dereferences a nil pointer).

| Command | Output | Exit |
|---|---|---|
| `nosleep ./...` | `lib/lib.go:7:18: time.Sleep in non-test code`; `app/main.go:11:2: call to lib.Backoff, which calls time.Sleep`; `app/main.go:17:2: time.Sleep in non-test code` | 3 |
| `nosleep -json ./...` | the same, as JSON keyed by `sample/app`, `sample/app [sample/app.test]` and `sample/lib`, then by analyzer | 0 |
| `multi ./...` (`nosleep` + `nilness`) | the 3 above plus `tautological condition: nil == nil` and `nil dereference in load` | 3 |
| `go vet -vettool=/tmp/bin/nosleep ./...` | the 3 diagnostics, paths relative | 1 |

No diagnostic came from `app/main_test.go` or `a_test.go`, because `Run` skips `_test.go` files; the JSON still lists the test variant `sample/app [sample/app.test]`, so the test build of the package was analyzed too ✅[^lab].

## 5. Reference & invariants

| Item | Value |
|---|---|
| `Analyzer` fields used | `Name`, `Doc`, `URL`, `Requires`, `FactTypes`, `Run` ✅[^analysis] |
| `Pass` methods used | `Reportf`, `ExportObjectFact`, `ImportObjectFact`; also `ExportPackageFact`, `ImportPackageFact` ✅[^analysis] |
| `want` forms | `// want "re"`; `// want name:"re"`; package facts as `package:"re"` on line 1 of the first file ✅[^analysistest] |
| Standalone command | `singlechecker.Main(a)`; `multichecker.Main(a, b, …)` ✅[^singlechecker] ✅[^multichecker] |
| Vet tool | `go vet -vettool=$(which nosleep) ./...` ✅[^vet] ✅[^singlechecker] |
| Exit statuses (lab) | standalone with findings 3; `-json` 0; `go vet` with findings 1 ✅[^lab] |

Invariants: a pass never sees another package's syntax, only its types and facts; a unit-checker run is a pure function from files to files ✅[^analysis] ✅[^unitchecker].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or trap | What is true |
|---|---|
| "`analysistest` only checks diagnostics" | It also checks facts: an exported fact without a `want` expectation failed the test ✅[^analysistest] ✅[^lab] |
| "My analyzer only runs on my module under `go vet`" | It also ran on 72 standard-library packages, because facts must exist for every dependency ✅[^analysis] ✅[^g4] (Corrected on 2026-12-04: this said 67, the lab script's `grep` count; the re-run's action graph counts 72) |
| "`-json` reports failure through the exit status" | Standalone `-json` exited 0 with findings; plain output exited 3 ✅[^lab]. Fail CI (continuous integration) on the JSON content, not the status |
| "Test files are skipped by default" | Drivers analyze test variants (`[sample/app.test]`); skipping `_test.go` files was the analyzer's own job here ✅[^lab] |
| "Facts can hold any Go value" | They must be gob-serializable, deterministic and stateless ✅[^analysis] |
| Whole-program versus `go vet` | Standalone drivers redo everything per run and are limited by memory; `go vet` caches per package but needs the build system ✅[^analysis] |

## References
- `research/go/custom-analyzers-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64) with `golang.org/x/tools` v0.53.0: `analyzer/` (analyzer, test data, two commands, `go.mod`, `go.sum`), `sample/`, `run.sh`, raw output `out/run.txt`, `go doc` text `godoc/analysis.txt`. [^lab]
- `research/go/custom-analyzers-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, case G4, in the same `golang:1.27.4` image (`sha256:6c84d962…`, linux/amd64, `--network none`, `GOPROXY=off`, `golang.org/x/tools` v0.53.0 from the `c2-gomodcache` volume): the four `go vet -x -vettool` runs again with `GODEBUG=gocachehash=1` and `-debug-actiongraph`. `run.sh`, `run-g4.sh`, `agsum/` (action-graph summary), `README.md`; summary `out/main.txt` (run 1 lines 12–124, action-graph counts lines 123–124; run 2 lines 125–161; run 3 lines 162–202; run 4 lines 203–243), raw `out/vet/vet1.txt` … `vet4.txt` and `vet1.actiongraph.json` … `vet4.actiongraph.json`; the vet action's cache key in the image's `cmd/go/internal/work/exec.go` lines 1357–1417, saved as `out/exec-go-vet-src.txt`. [^g4]
- [Package analysis](https://pkg.go.dev/golang.org/x/tools/go/analysis@v0.53.0) — Go team, v0.53.0 (also read as `go doc` output in the lab's `godoc/`). Rank 1. Backs: Summary, §1, §2, §3.1, §3.2, §5, §6. [^analysis]
- [Package analysistest](https://pkg.go.dev/golang.org/x/tools/go/analysis/analysistest@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: §3.3, §5, §6. [^analysistest]
- [Package unitchecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/unitchecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: Summary, §2, §3.4, §5. [^unitchecker]
- [Package singlechecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/singlechecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: §2, §5. [^singlechecker]
- [Package multichecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/multichecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: §5. [^multichecker]
- [Command go: Report likely mistakes in packages](https://pkg.go.dev/cmd/go#hdr-Report_likely_mistakes_in_packages) — Go team, go1.27.4 (the same text as `go help vet`, saved in the lab's `godoc/analysis.txt`). Rank 1. Backs: §1, §3.4, §5 (`-vettool`). Corrected on 2026-12-04: this entry cited [Command vet](https://pkg.go.dev/cmd/vet), whose go1.27.4 page does not mention `-vettool`; the flag is documented under `go vet` in the `go` command's docs. [^vet]

## Related
- `go/tooling/custom-analyzers-with-go-analysis.md` — the how-to distilled from this deep dive.
- `go/tooling/static-analysis-and-linters.md` — the framework, the built-in vet analyzers, suggested fixes and `go fix -fixtool`.
- `go/tooling/go-command-and-build-reference.md` — the vet analyzers of Go 1.27.4 and the build cache.
