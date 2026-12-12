---
schema: topic-index/v1
kind: subtopic
topic: go/tooling
last-updated: 2026-12-12
---

# Go tooling: testing, debugging, vulnerability scanning and the go command

Testing Go code with `go test` and the `testing` package — table-driven tests and subtests, `t.Parallel`, cleanup and `t.Context`, examples, benchmarks with `b.Loop` compared with benchstat, fuzzing, coverage (also of integration tests that run the real binary), the test cache and the vet checks `go test` runs, `testing/synctest` — debugging with Delve (scripted sessions, attaching, core dumps), finding known vulnerabilities with govulncheck, and a lookup sheet for the `go` command: subcommands, build flags, environment variables, build constraints and file suffixes, `//go:` directives, every `go vet` analyzer and `go fix` modernizer in Go 1.27, and writing custom analyzers with `go/analysis`. Not covered: modules and `go.mod` (see `go/packages-modules/`), profiling and PGO, profile-guided optimization (see `go/runtime/`), testing concurrent code in depth (see `go/concurrency/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [testing-benchmarks-and-fuzzing.md](testing-benchmarks-and-fuzzing.md) | concept | `go test` end to end in Go 1.27.4: `t.Error` vs `t.Fatal`, subtests and `t.Parallel`, cleanup order and `t.Context`, examples, `b.Loop` vs `b.N` (dead-code elimination measured), a fuzz run that finds a UTF-8 (Unicode byte encoding) bug, coverage, caching and vet, and comparing benchmark runs with benchstat | verified |
| [debugging-with-delve.md](debugging-with-delve.md) | how-to | Install Delve v1.27.2, script `dlv debug` and `dlv test` sessions, attach through ptrace in Docker, and read `GOTRACEBACK=crash` core dumps with `dlv core` | verified |
| [vulnerability-scanning-with-govulncheck.md](vulnerability-scanning-with-govulncheck.md) | how-to | Find known vulnerabilities with govulncheck v1.10.0: database entries, symbol, package and module levels, JSON and binary modes, exit codes, and fixing by upgrading | verified |
| [go-command-and-build-reference.md](go-command-and-build-reference.md) | reference | Subcommands, shared build flags, environment variables, build constraints and file suffixes, `//go:embed`/`generate`/`debug`/`fix inline` and compiler directives, the 35 vet analyzers and the 26 `go fix` fixers (mostly modernizers) of Go 1.27.4 | verified |
| [static-analysis-and-linters.md](static-analysis-and-linters.md) | concept | The `go/analysis` framework (Analyzer, Pass, Facts, suggested fixes, drivers), the 35 `go vet` analyzers against the 11 `go test` runs and the 26 `go fix` fixers in Go 1.27.4, staticcheck and golangci-lint v2 defaults and suppressions, generated files and build tags, and a custom analyzer run through `go vet -vettool` and `go fix -fixtool` | verified |
| [integration-test-coverage.md](integration-test-coverage.md) | how-to | Coverage of tests that run the real binary: `go build -cover -coverpkg`, `GOCOVERDIR`, `go tool covdata percent`/`func`/`textfmt`/`merge`, `go tool cover`, signal and snapshot handling, and a troubleshooting table from the Go 1.27.4 lab | verified |
| [integration-test-coverage-deep-dive.md](integration-test-coverage-deep-dive.md) | deep-dive | What a `-cover` binary writes and when: package selection (the main package left out of `-coverpkg` writes nothing), `os.Exit` and `log.Fatal` versus panic and `SIGTERM`, `runtime/coverage` snapshots needing atomic mode, every `covdata` mode on real data, a cover-mode clash | draft |
| [custom-analyzers-with-go-analysis.md](custom-analyzers-with-go-analysis.md) | how-to | Write a house-rule analyzer (`time.Sleep` outside tests) with `golang.org/x/tools` v0.53.0: `Analyzer` with `Requires` and an object fact, `analysistest` `// want` for diagnostics and facts, `singlechecker`/`multichecker` commands, `go vet -vettool`, exit statuses and troubleshooting | verified |
| [custom-analyzers-with-go-analysis-deep-dive.md](custom-analyzers-with-go-analysis-deep-dive.md) | deep-dive | Facts across packages, whole-program versus unit-checker drivers and their protocol, and four `go vet -x -vettool` runs: 74 tool runs on a cold cache (72 on standard-library packages, per the action graph of a 2026-12-04 re-run; corrected from 67, a `grep` count), 0 when nothing changed, 1 after a comment edit (the dependent package stayed cached because the edited package's facts hashed the same), 2 when a fact changed | draft |
| [doc-comments-and-godoc.md](doc-comments-and-godoc.md) | reference | Go 1.19+ doc-comment syntax (`go/doc/comment`, `gofmt` normalization, `# ` headings, lists, code blocks, `[pkg.Name]` doc links, `Deprecated:`), `doc.go`, testable `Example` functions (`Output:` / `Unordered output:`, whole-file examples), and `go doc` CLI flags | verified |
| [code-generation-and-ast.md](code-generation-and-ast.md) | how-to | Build and wire a deterministic Go code generator using `golang.org/x/tools/go/packages`, `go/ast`, `go/types`, `go/format`, the `// Code generated ... DO NOT EDIT.` header, `//go:generate`, and a CI drift gate | verified |
| [code-generation-and-ast-deep-dive.md](code-generation-and-ast-deep-dive.md) | deep-dive | Go's AST and code-generation stack (`go/token`, `go/parser`, `go/ast`, `go/types`, `go/packages`, `go/format`, `x/tools/imports`), Go 1.25 `parser.ParseDir` deprecation, `//go:generate` rules, worked generator, and bootstrap/determinism pitfalls; synthesized into `code-generation-and-ast.md` | verified |
| [cross-compilation-and-build-modes.md](cross-compilation-and-build-modes.md) | reference | Lookup tables for `GOOS`/`GOARCH` and `CGO_ENABLED` cross-compile defaults, microarchitecture env vars (`GOAMD64`, `GOARM64`, `GOARM`, `GO386`, `GOPPC64`, `GORISCV64`), all eight `-buildmode` outputs and `plugin` caveats, and `//go:embed` compile-time rules | verified |

## References
- [Command go](https://pkg.go.dev/cmd/go) — Go team, living. Backs: subtopic scope.
- [Package testing](https://pkg.go.dev/testing) — Go team, living. Backs: subtopic scope.

## Related
- `go/learning-path.md` — where this subtopic sits in the learning order.
- `go/packages-modules/` — packages, modules and `go.mod`.
- `performance/measurement/` — benchmarking methodology across languages.
- `testing/` — characterization tests and Gherkin scenarios.
