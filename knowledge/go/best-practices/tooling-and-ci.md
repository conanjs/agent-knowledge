---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-11-30 and 2026-12-01, linux/arm64 in the golang:1.27.4 image", "go mod tidy -diff: Go ≥ 1.23; tool directive and go get -tool: Go ≥ 1.24", "golang.org/x/tools v0.53.0 (goimports, stringer), staticcheck 2026.2.2, golangci-lint v2.15.0, errcheck v1.30.0"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [go, golang, best-practices, ci, continuous-integration, gofmt, goimports, go-vet, staticcheck, golangci-lint, tool-directive, go-mod-tidy, go-generate, trimpath, ldflags, cgo, static-binary, analyzers]
ranked-sources: true
---

# Go best practices: tooling and CI

## Summary
**TL;DR:** Ten practices for the checks and builds a Go project runs in CI (continuous integration), each run in Go 1.27.4. The most common gate is broken: `test -z "$(gofmt -l .)"` passed on a file that does not parse, because `gofmt` writes the parse error to standard error ✅[^lab]. `go vet` reported none of three dropped errors that golangci-lint's default linters found ✅[^lab], and `-ldflags='-s -w'` cut a binary from 2,369,324 to 1,573,024 bytes at the price of every symbol ✅[^lab].
**Use this when:** you set up or review a CI pipeline, a Makefile or a Dockerfile for Go: formatting and lint gates, tool versions, `go.mod` hygiene, generated code, release build flags, static binaries.
**Not this doc:** how analyzers, staticcheck and golangci-lint work → `go/tooling/static-analysis-and-linters.md`; every `go` command flag → `go/tooling/go-command-and-build-reference.md`; modules, `go.sum` and `go.work` → `go/packages-modules/modules-and-dependencies.md`; vulnerability scanning → `go/tooling/vulnerability-scanning-with-govulncheck.md`; tests → `go/best-practices/testing.md`.

## Scope
The catalog covers ten practices, `GB-L1` to `GB-L10`. Every behaviour marked with the lab note ran in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, `go 1.27.4` in `go.mod`); tools were installed at pinned versions through the module proxy ✅[^lab].

How to read the **Applies** column: `always` (use it by default), `release` (only for binaries you ship), `check version` (needs the Go version in the front matter or later).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| CI gate | A check that fails the pipeline and blocks the merge | A ticket barrier that stays shut until the ticket is valid |
| Tool directive | A `tool` line in `go.mod` that pins a development tool like a dependency | Writing the exact brand and model of a drill into the job sheet |
| Stamping | Writing version information into the binary at build time | Printing the batch number on a medicine box |
| Static binary | An executable that needs no shared libraries at run time | A tent that comes with its own poles |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Keep code `gofmt`-clean and run `go vet` in CI | `go/introduction/toolchain-and-compatibility.md` (`GB-L1` fixes the usual gate) |
| Run the full `go vet ./...`, not only the subset `go test` runs | `go/tooling/go-command-and-build-reference.md` |
| `go fix ./...` on each Go upgrade | `go/tooling/go-command-and-build-reference.md` |
| Stamp versions with `-ldflags "-X main.version=…"` | `go/tooling/go-command-and-build-reference.md` (`GB-L8` adds `-trimpath` and `-s -w`) |
| `go test -race ./...` in CI | `go/concurrency/memory-model-and-data-races.md` |
| `govulncheck ./...` in CI, pinned | `go/tooling/vulnerability-scanning-with-govulncheck.md` |
| Commit `go.mod` and `go.sum` together; `go mod verify` on shared caches; no committed `go.work` for local work | `go/packages-modules/modules-and-dependencies.md` |
| Set the `go` line deliberately | `go/introduction/toolchain-and-compatibility.md` |
| `go test -shuffle=on` | `go/best-practices/testing.md` (`GB-T4`) |
| CA certificates in minimal images | `go/best-practices/security.md` (`GB-X6`) |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-L1` | `test -z "$(gofmt -l .)"` as the formatting gate | `out=$(gofmt -l . 2>&1) && test -z "$out"`, which also fails on parse errors | always | The usual form exited 0 on a file with a syntax error; the fixed form exited 2 ✅[^lab] |
| `GB-L2` | Imports formatted by `gofmt` only, with module imports mixed into the standard-library group | Run `goimports` (pinned) in the editor and as a CI check | always | `gofmt -l` passed a file that `goimports -l` flagged; the diff moved the module import into its own group ✅[^lab] |
| `GB-L3` | CI runs `go vet` (or only `go test`) and no other linter | Add a linter set that checks dropped errors: golangci-lint v2 with its default set, or errcheck plus staticcheck, all pinned | always | `go vet` found nothing; golangci-lint v2.15.0 reported 3 dropped errors and 1 ineffective assignment ✅[^lab] |
| `GB-L4` | `go install tool@latest` in CI scripts, or a `tools.go` file with blank imports | `go get -tool module/cmd@vX.Y.Z`, then `go tool name`, also inside `//go:generate` | check version | `go get -tool` wrote a `tool` line; `//go:generate stringer` failed with `executable file not found in $PATH`, `//go:generate go tool stringer` worked ✅[^lab] |
| `GB-L5` | `go.mod`/`go.sum` edited by hand or left untidy | `go mod tidy -diff` as a CI gate | check version | After `go get -tool`, `go mod tidy -diff` printed two missing `go.sum` lines and exited 1; after `go mod tidy` it printed nothing and exited 0 ✅[^lab] |
| `GB-L6` | Generated files committed but never checked against their generator | Regenerate in CI with `go generate ./...` and fail on `git diff --exit-code` | always | Regeneration from a clean commit left `git diff --exit-code` at 0, the gate's pass state ✅[^lab] |
| `GB-L7` | Files behind `//go:build windows` (or other targets) that CI never analyzes | Run vet and linters once per target `GOOS`/`GOARCH` that has its own files | always | A Windows-only file was analyzed only with `GOOS=windows`: 4 findings without, 5 with ✅[^lab] |
| `GB-L8` | Release binaries built with a plain `go build` | `go build -trimpath -ldflags='-X main.version=…'` from a clean checkout with VCS stamping on; `-s -w` only when size matters more than symbols | release | Without `-trimpath` the build path appeared in the binary, with it not; `-s -w` saved 796,300 bytes (34%) and `go tool nm` then found no symbols ✅[^lab] |
| `GB-L9` | `CGO_ENABLED=0` set everywhere "to be safe", or a scratch image that fails to start | Build with `CGO_ENABLED=0` when the program imports `net` (or `os/user`) and must run without libc; a pure-Go program is already static | release | A program without `net` was `not a dynamic executable` even with cgo on; importing `net` linked `libc.so.6`; `CGO_ENABLED=0` made it static ✅[^lab] |
| `GB-L10` | The same review comment written on pull request after pull request | Write it as a `go/analysis` analyzer with a suggested fix, test it with `analysistest`, run it with `go vet -vettool` | always | A 100-line analyzer reported 4 calls through `go vet -vettool` and `go fix -fixtool` proposed the rewrite ✅[^lab] |

## Lookup notes

### `GB-L1` A formatting gate that also fails on parse errors
**Prefer:**
```sh
out=$(gofmt -l . 2>&1) && test -z "$out"
```
**Avoid:** `test -z "$(gofmt -l .)"`.
**Why:** command substitution captures standard output only; `gofmt` prints a parse error on standard error and exits 2 ✅[^lab].
**Evidence:** on a directory whose file had `expected ')', found '{'`: `gofmt -l` exited 2; `test -z "$(gofmt -l …)"` exited 0 (the gate passed); the fixed form exited 2. On an unformatted but valid file both forms failed, and `gofmt -d` showed the rewrite of `func  Add(a int,b int)int{` ✅[^lab].
**Exceptions:** none; `go build` and `go vet` also fail on parse errors, but only if they run before the gate's result is read.
**Check it:** put a file with a syntax error on a branch and confirm the gate fails.
**Mechanism:** `go/introduction/toolchain-and-compatibility.md`.

### `GB-L2` `goimports` for import grouping
**Prefer:** `go run golang.org/x/tools/cmd/goimports@v0.53.0 -l .` in CI (or the `tool` directive of `GB-L4`) and goimports-on-save in the editor.
**Why:** goimports updates imports (adds missing ones, removes unused ones) and formats code in the same style as `gofmt` ✅[^goimports-pkg]; `gofmt` does not move imports between groups ✅[^lab].
**Evidence:** `gofmt -l internal` printed nothing, while `goimports -l .` listed `internal/greet/greet.go`; its diff moved `lab.example/fmtlab/internal/greet/words` out of the standard-library group into its own group after a blank line ✅[^lab].
**Exceptions:** projects that already run golangci-lint with its `goimports` formatter.
**Check it:** `goimports -l .` prints nothing.
**Mechanism:** `go/introduction/toolchain-and-compatibility.md` (`gofmt`).

### `GB-L3` A linter set that sees dropped errors
**Prefer:**
```yaml
# .golangci.yml, with golangci-lint pinned (v2.15.0 in the lab)
version: "2"
linters:
  default: standard   # errcheck, govet, ineffassign, staticcheck, unused
```
**Why:** golangci-lint v2 files start with `version: "2"` and `linters.default` chooses the base set, `standard` unless set ✅[^golangci-config]; in v2.15.0 that set was errcheck, govet, ineffassign, staticcheck and unused ✅[^lab].
**Evidence:** on a file that dropped the errors of `defer f.Close()`, `Encode` and `Flush`: `go vet` reported nothing; golangci-lint reported 4 issues (`errcheck: 3`, `ineffassign: 1`) and exited 1; standalone staticcheck 2026.2.2 reported SA4006 and SA4017 but not the dropped errors; errcheck v1.30.0 reported the three ✅[^lab].
**Exceptions:** none; small repositories may prefer errcheck and staticcheck as two pinned binaries over golangci-lint.
**Check it:** a CI job whose log prints the linter version.
**Mechanism:** `go/tooling/static-analysis-and-linters.md`.

### `GB-L4` Pin tools in `go.mod` and run them with `go tool`
**Prefer:**
```console
$ go get -tool golang.org/x/tools/cmd/stringer@v0.53.0
$ go tool stringer -type=Color .
```
and `//go:generate go tool stringer -type=Color` in the source.
**Why:** since Go 1.24, `go.mod` can track executable dependencies with `tool` directives, replacing the `tools.go` workaround, `go tool` runs them, and `go get -tool` adds the directive ✅[^go124].
**Evidence:** `go get -tool` added `golang.org/x/tools v0.53.0` and the line `tool golang.org/x/tools/cmd/stringer`; `go tool stringer` wrote `color_string.go` with `// Code generated by "stringer -type=Color ."; DO NOT EDIT.`; with `//go:generate stringer`, `go generate` failed (`exec: "stringer": executable file not found in $PATH`), and with `//go:generate go tool stringer` it worked without anything installed ✅[^lab].
**Exceptions:** tools whose dependencies conflict with the module's own (put them in a separate tools module).
**Check it:** search CI scripts for `@latest` and for `go install` of tools.
**Mechanism:** `go/packages-modules/modules-and-dependencies.md` (the `tool` directive).

### `GB-L5` `go mod tidy -diff` as a gate
**Why:** `go mod tidy -diff` (Go 1.23) does not modify files; it prints the needed changes as a unified diff and exits non-zero when updates are needed ✅[^go123].
**Evidence:** right after `go get -tool`, `go mod tidy -diff` printed a `go.sum` diff adding two `github.com/google/go-cmp v0.6.0` lines and exited 1; after `go mod tidy`, it printed nothing and the gate passed ✅[^lab]. A hand-added duplicate `require` block appeared in the diff as a removal ✅[^lab].
**Exceptions:** none.
**Check it:** `go mod tidy -diff` in CI before the build.
**Mechanism:** `go/packages-modules/modules-and-dependencies.md`.

### `GB-L6` Regenerate and diff
**Prefer:** `go generate ./... && git diff --exit-code`.
**Why:** generated code carries a line matching `^// Code generated .* DO NOT EDIT\.$` ✅[^lab]; if the generator's input changed without a regeneration, the committed file is stale.
**Evidence:** in a fresh commit, `go generate ./...` followed by `git diff --exit-code --stat` exited 0 and printed `generated files up to date` ✅[^lab].
**Exceptions:** generators that embed timestamps or absolute paths: make them deterministic first.
**Check it:** edit a constant behind `//go:generate stringer` without regenerating; the gate must fail.
**Mechanism:** `go/tooling/static-analysis-and-linters.md` (generated files).

### `GB-L7` Lint every target you build
**Prefer:** a CI matrix such as `GOOS=linux`, `GOOS=windows`, `GOOS=darwin` for `go vet ./...` and the linters, when the code has files with build constraints.
**Evidence:** the same analyzer over the same module: 4 findings with the default `GOOS`, 5 with `GOOS=windows`, the extra one in `only_windows.go`; `go vet -vettool` behaved the same ✅[^lab].
**Why:** analyzers see only the files of the build configuration they run under ✅[^lab].
**Exceptions:** modules without build constraints.
**Check it:** `go list -f '{{.IgnoredGoFiles}}' ./...` lists the files the current configuration skips.
**Mechanism:** `go/tooling/go-command-and-build-reference.md` (build constraints).

### `GB-L8` Release build flags
**Prefer:** `go build -trimpath -ldflags='-X main.version=v1.4.0' -o app ./cmd/app` from a clean, tagged checkout.
**Why:** `-trimpath` removes file system paths from the executable and records module paths instead ✅[^lab]; the linker's `-s` omits the symbol table and debug information and `-w` omits the DWARF symbol table ✅[^link-doc].
**Evidence:** `strings` found the build directory `/src/app` once in a plain build and zero times with `-trimpath`; `go version -m` showed `CGO_ENABLED=1`, `vcs=git`, `vcs.revision` and `vcs.modified=true` (the tree had uncommitted changes); `-X main.version=v1.4.0` printed `version: v1.4.0`; `-s -w` shrank 2,369,324 bytes to 1,573,024, and `go tool nm` reported `no symbols` ✅[^lab].
**Exceptions:** keep symbols when you debug or profile release binaries; a dirty tree gives `vcs.modified=true` and a `+dirty` version (`go/best-practices/services-and-operations.md`, `GB-O9`).
**Check it:** `go version -m ./app` on the artifact.
**Mechanism:** `go/tooling/go-command-and-build-reference.md`.

### `GB-L9` Static binaries: when `CGO_ENABLED=0` matters
**Evidence:** with cgo on, a program without `net` was `not a dynamic executable`; adding `import _ "net"` linked `libc.so.6` and the dynamic loader; the same program with `CGO_ENABLED=0` was `not a dynamic executable` again ✅[^lab].
**Why:** with cgo available, `net` can use the C library's resolver, which links libc; the pure-Go resolver needs nothing (`go/standard-library/tcp-udp-and-deadlines.md`).
**Exceptions:** programs that need cgo (SQLite through C, system resolvers with special configuration): ship them on an image with libc.
**Check it:** `ldd ./app` prints `not a dynamic executable` for a scratch image.
**Mechanism:** `go/low-level/unsafe-and-cgo.md`, `go/standard-library/tcp-udp-and-deadlines.md`.

### `GB-L10` Turn recurring review comments into analyzers
**Prefer:** an analyzer per rule, a `singlechecker` command, an `analysistest` test, and `go vet -vettool=<path to the built binary>` in CI.
**Why:** `go vet -vettool` runs any `unitchecker`-based analyzer package by package with the build's type information ✅[^unitchecker-pkg].
**Evidence:** the `isnotexist` analyzer: `go vet -vettool=bin/isnotexist ./...` reported 4 calls and exited 1; `go fix -fixtool=bin/isnotexist -diff ./...` printed the rewrite to `errors.Is(err, fs.ErrNotExist)` with the new imports, and left the generated file alone ✅[^lab].
**Exceptions:** rules that need cross-repository context, or that a linter already implements.
**Check it:** the analyzer's own `analysistest` passes in CI.
**Mechanism:** `go/tooling/static-analysis-and-linters.md`.

## Takeaways
- Gate formatting with `out=$(gofmt -l . 2>&1) && test -z "$out"`, and imports with `goimports -l`. [rule-candidate]
- Run a linter that checks dropped errors in addition to `go vet`, pinned to an exact version. [rule-candidate]
- Pin development tools with `go get -tool` and call them through `go tool`, also in `//go:generate`. [rule-candidate]
- Gate `go mod tidy -diff` and `go generate ./... && git diff --exit-code`. [rule-candidate]
- Lint each target `GOOS` that has its own files; build releases with `-trimpath` from a clean checkout.
- Use `CGO_ENABLED=0` for binaries that import `net` and must run without libc.

## Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-11-30 and 2026-12-01, with goimports and stringer from `golang.org/x/tools` v0.53.0, staticcheck 2026.2.2, errcheck v1.30.0 and golangci-lint v2.15.0; `go help build` and `go help generate` read in the same image. [^lab]
- [Command link](https://pkg.go.dev/cmd/link) — Go team, Go 1.27. Rank 1. Backs: `GB-L8` (`-s`, `-w`). [^link-doc]
- [Go 1.23 Release Notes](https://go.dev/doc/go1.23) — Go team, 2024. Rank 1. Backs: `GB-L5`. [^go123]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: `GB-L4`. [^go124]
- [Command goimports](https://pkg.go.dev/golang.org/x/tools/cmd/goimports) — Go team, v0.53.0. Rank 1. Backs: `GB-L2`. [^goimports-pkg]
- [Package unitchecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/unitchecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: `GB-L10`. [^unitchecker-pkg]
- [Configuration File](https://golangci-lint.run/docs/configuration/file/) — golangci-lint project, v2. Rank 1. Backs: `GB-L3`. [^golangci-config]

## Related
- `go/tooling/static-analysis-and-linters.md` — how the analysis tools work.
- `go/tooling/go-command-and-build-reference.md` — the `go` command.
- `go/best-practices/security.md` — root certificates in images.
- `go/best-practices/services-and-operations.md` — build info at run time.
