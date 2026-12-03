---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-11-30 and 2026-12-01, linux/arm64 in the golang:1.27.4 image; review re-run of 2026-12-02, linux/amd64; follow-up run of 2026-12-02, Windows 11 x64 native, Go 1.27.4 (linker flags, linters); verify run of 2026-12-03, linux/amd64 (goimports CI gate)", "go mod tidy -diff: Go ≥ 1.23; tool directive and go get -tool: Go ≥ 1.24; go mod tidy merging duplicate require blocks: go line ≥ 1.27", "golang.org/x/tools v0.53.0 (goimports, stringer), staticcheck 2026.2.2, golangci-lint v2.15.0, errcheck v1.30.0"]
last-verified: 2026-12-02
last-updated: 2026-12-03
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
| `GB-L2` | Imports formatted by `gofmt` only, with module imports mixed into the standard-library group | Run `goimports` (pinned) in the editor and as a CI check | always | `gofmt -l` passed a file that `goimports -l` flagged; the diff moved the module import out of the standard-library group ✅[^lab], into the third-party group ✅[^rerun] |
| `GB-L3` | CI runs `go vet` (or only `go test`) and no other linter | Add a linter set that checks dropped errors: golangci-lint v2 with its default set, or errcheck plus staticcheck, all pinned | always | `go vet` found nothing; golangci-lint v2.15.0 reported 3 dropped errors and 1 ineffective assignment ✅[^lab] |
| `GB-L4` | `go install tool@latest` in CI scripts, or a `tools.go` file with blank imports | `go get -tool module/cmd@vX.Y.Z`, then `go tool name`, also inside `//go:generate` | check version | `go get -tool` wrote a `tool` line; `//go:generate stringer` failed with `executable file not found in $PATH`, `//go:generate go tool stringer` worked ✅[^lab] |
| `GB-L5` | `go.mod`/`go.sum` edited by hand or left untidy | `go mod tidy -diff` as a CI gate | check version | After `go get -tool`, `go mod tidy -diff` printed two missing `go.sum` lines and exited 1; after `go mod tidy` it printed nothing and exited 0 ✅[^lab] |
| `GB-L6` | Generated files committed but never checked against their generator | Regenerate in CI with `go generate ./...` and fail on `git diff --exit-code` or on any line from `git status --porcelain` | always | Regeneration from a clean commit left `git diff --exit-code` at 0, the gate's pass state ✅[^lab]; generated output that was never committed is untracked, and `git diff --exit-code` still exited 0 ✅[^rerun] |
| `GB-L7` | Files behind `//go:build windows` (or other targets) that CI never analyzes | Run vet and linters once per target `GOOS`/`GOARCH` that has its own files | always | A Windows-only file was analyzed only with `GOOS=windows`: 4 findings without, 5 with ✅[^lab] |
| `GB-L8` | Release binaries built with a plain `go build` | `go build -trimpath -ldflags='-X main.version=…'` from a clean checkout with VCS stamping on; `-s -w` only when size matters more than symbols | release | Without `-trimpath` the build path appeared in the binary, with it not; `-s -w` saved 796,300 bytes (34%) and `go tool nm` then found no symbols ✅[^lab] |
| `GB-L9` | `CGO_ENABLED=0` set everywhere "to be safe", or a scratch image that fails to start | Build with `CGO_ENABLED=0` when the program imports `net` (or `os/user`) and must run without libc; on Linux a pure-Go program is already static, and with cgo on, `-tags netgo,osusergo` also gives a static binary when `net` and `os/user` are its only cgo users | release | A program without `net` was `not a dynamic executable` even with cgo on; importing `net` linked `libc.so.6`; `CGO_ENABLED=0` made it static ✅[^lab]; with cgo on, `-tags netgo,osusergo` made a program using `net` and `os/user` static ✅[^followup] |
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
**Prefer:** goimports-on-save in the editor, and in CI the pinned goimports (the `tool` directive of `GB-L4`, or `go run golang.org/x/tools/cmd/goimports@v0.53.0` in place of `go tool goimports`) behind a gate that fails when a file needs formatting:
```sh
out=$(go tool goimports -local <module path> -l .) && test -z "$out"
```
A bare `goimports -l .` exits 0 even when it lists files ✅[^rerun]. Unlike `GB-L1`, keep standard error out of `$out`: a parse error already fails the gate through the exit status, and with an empty module cache the `go: downloading` lines of `go tool` or `go run` would fail a clean tree ✅[^followup].
**Why:** goimports updates imports (adds missing ones, removes unused ones) and formats code in the same style as `gofmt` ✅[^goimports-pkg]; `gofmt` does not move imports between groups ✅[^lab].
**Evidence:** `gofmt -l internal` printed nothing, while `goimports -l .` listed `internal/greet/greet.go`; its diff moved `lab.example/fmtlab/internal/greet/words` out of the standard-library group, after a blank line ✅[^lab]. That is the third-party group, which holds every import whose first path element contains a dot; it looked like a group of its own because the file had no other non-standard import ✅[^imports-src]. With `golang.org/x/sync/errgroup` in the same block, `goimports` put `errgroup` and `lab.example/fmtlab/internal/greet/words` in one group, and only `goimports -local lab.example/fmtlab` gave the module a group of its own ✅[^rerun].
**Exceptions:** projects that already run golangci-lint with its `goimports` formatter.
**Check it:** `goimports -l .` prints nothing. For a module path with no dot in its first element, add `-local <module path>`: in module `fmtlab`, `goimports -l .` printed nothing while `fmtlab/internal/greet/words` sat in the standard-library group, and `goimports -local fmtlab -l .` listed the file ✅[^rerun] (`go/best-practices/code-style-and-naming.md`, `GB-S4`). `goimports -l` exits 0 even when it lists files, so gate it as `GB-L1` gates `gofmt`: `out=$(goimports -local <module path> -l . 2>&1) && test -z "$out"` failed on an unsorted import block and on a syntax error, where `test -z "$(goimports -local <module path> -l .)"` alone passed the syntax error ✅[^rerun].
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
**Evidence:** on a file that dropped the errors of `defer f.Close()`, `Encode` and `Flush`: `go vet` reported nothing; golangci-lint reported 4 issues (`errcheck: 3`, `ineffassign: 1`) and exited 1; standalone staticcheck 2026.2.2 reported SA4006 and SA4017 but not the dropped errors; errcheck v1.30.0 reported the three ✅[^lab]. The original file of that lab, re-run on 2026-12-03 with the same image digest and tool binaries, gave the same 4 issues, and 6 with `issues.uniq-by-line: false` (`staticcheck: 2`, SA4006 and SA4017): both staticcheck findings sit on the overwritten `err` line, which ineffassign already reports, so the default one-issue-per-line rule hides them ✅[^t165]. On a rebuilt file with the same findings, where the `TrimSpace` call stood on its own line, golangci-lint reported 5 issues, adding `staticcheck: 1` for SA4017; the SA4006 on the `err` line appeared only with `issues.uniq-by-line: false` ✅[^rerun], because golangci-lint keeps one issue per line by default ✅[^golangci-config]. The same tool versions, built and run on Windows 11 x64 native with Go 1.27.4, gave the same results on that rebuilt file: 5 issues, and 6 with `uniq-by-line: false` ✅[^followup].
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
**Evidence:** right after `go get -tool`, `go mod tidy -diff` printed a `go.sum` diff adding two `github.com/google/go-cmp v0.6.0` lines and exited 1; after `go mod tidy`, it printed nothing and the gate passed ✅[^lab]. A hand-added duplicate `require` block appeared in the diff as a removal ✅[^lab]; this needs `go 1.27` or later in `go.mod`, because only then does `go mod tidy` merge duplicate require blocks ✅[^go127]. With `go 1.26.0` in `go.mod`, the same split blocks gave an empty diff and exit 0 ✅[^rerun].
**Exceptions:** none.
**Check it:** `go mod tidy -diff` in CI before the build.
**Mechanism:** `go/packages-modules/modules-and-dependencies.md`.

### `GB-L6` Regenerate and diff
**Prefer:** `go generate ./... && git diff --exit-code && test -z "$(git status --porcelain)"`: `git diff` ignores untracked files, so a generated file that was never committed passes `git diff --exit-code` alone ✅[^rerun].
**Why:** generated code carries a line matching `^// Code generated .* DO NOT EDIT\.$` ✅[^lab]; if the generator's input changed without a regeneration, the committed file is stale.
**Evidence:** in a fresh commit, `go generate ./...` followed by `git diff --exit-code --stat` exited 0 and printed `generated files up to date` ✅[^lab]. In a fresh repository where `kind.go`, with `//go:generate go tool stringer -type=Kind`, was committed without `kind_string.go`, `go generate ./... && git diff --exit-code --stat` exited 0, while `git status --porcelain` printed `?? kind_string.go` and `test -z "$(git status --porcelain)"` exited 1 ✅[^rerun].
**Exceptions:** generators that embed timestamps or absolute paths: make them deterministic first.
**Check it:** edit a constant behind `//go:generate stringer` without regenerating, and commit a new `//go:generate` directive without its output; the gate must fail both times.
**Mechanism:** `go/tooling/static-analysis-and-linters.md` (generated files).

### `GB-L7` Lint every target you build
**Prefer:** a CI matrix such as `GOOS=linux`, `GOOS=windows`, `GOOS=darwin` for `go vet ./...` and the linters, when the code has files with build constraints. Files that `import "C"` are skipped in a cross-`GOOS` run, because cgo is off by default when cross-compiling: on a Linux host, `GOOS=windows go env CGO_ENABLED` printed `0` and `go list` moved `b_cgo.go` from `CgoFiles` to `IgnoredGoFiles` ✅[^rerun]; lint them on a runner of that operating system.
**Evidence:** the same analyzer over the same module: 4 findings with the default `GOOS`, 5 with `GOOS=windows`, the extra one in `only_windows.go`; `go vet -vettool` behaved the same ✅[^lab].
**Why:** analyzers see only the files of the build configuration they run under ✅[^lab].
**Exceptions:** modules without build constraints.
**Check it:** `go list -f '{{.IgnoredGoFiles}}' ./...` lists the files the current configuration skips.
**Mechanism:** `go/tooling/go-command-and-build-reference.md` (build constraints).

### `GB-L8` Release build flags
**Prefer:** `go build -trimpath -ldflags='-X main.version=v1.4.0' -o app ./cmd/app` from a clean, tagged checkout.
**Why:** `-trimpath` removes file system paths from the executable and records module paths instead ✅[^lab]; the linker's `-s` omits the symbol table and debug information and `-w` omits the DWARF symbol table ✅[^link-doc]; `-s` also implies `-w`, which `-w=0` negates ✅[^link-doc], so `-ldflags=-s` alone strips as much as `-s -w`: on Windows 11 x64 native, Go 1.27.4, both gave 1,939,456 bytes with no symbols and no `.debug_` sections, against 2,909,696 bytes for a plain build, and `-s -w=0` kept the DWARF sections ✅[^followup].
**Evidence:** `strings` found the build directory `/src/app` once in a plain build and zero times with `-trimpath`; `go version -m` showed `CGO_ENABLED=1`, `vcs=git`, `vcs.revision` and `vcs.modified=true` (the tree had uncommitted changes); `-X main.version=v1.4.0` printed `version: v1.4.0`; `-s -w` shrank 2,369,324 bytes to 1,573,024, and `go tool nm` reported `no symbols` ✅[^lab].
**Exceptions:** keep symbols when you debug or profile release binaries; a dirty tree gives `vcs.modified=true` and a `+dirty` version (`go/best-practices/services-and-operations.md`, `GB-O9`).
**Check it:** `go version -m ./app` on the artifact.
**Mechanism:** `go/tooling/go-command-and-build-reference.md`.

### `GB-L9` Static binaries: when `CGO_ENABLED=0` matters
**Evidence:** with cgo on, a program without `net` was `not a dynamic executable`; adding `import _ "net"` linked `libc.so.6` and the dynamic loader; the same program with `CGO_ENABLED=0` was `not a dynamic executable` again ✅[^lab]. With cgo on, a program that calls `net.LookupHost` and `user.Current` linked `libc.so.6` in a plain build and with `-tags netgo` alone, and was `not a dynamic executable` with `-tags netgo,osusergo`; it still resolved `localhost` and found the current user, and `go version -m` recorded `-tags=netgo,osusergo` with `CGO_ENABLED=1` ✅[^followup].
**Why:** with cgo available, `net` can use the C library's resolver, which links libc; the pure-Go resolver needs nothing (`go/standard-library/tcp-udp-and-deadlines.md`). The `netgo` build tag turns off the cgo resolver ✅[^net-pkg], and the `osusergo` build tag forces the pure-Go `os/user` implementation instead of the libc routines ✅[^user-pkg].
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
- Gate formatting with `out=$(gofmt -l . 2>&1) && test -z "$out"`, and imports with `out=$(goimports -local <module path> -l . 2>&1) && test -z "$out"`. [rule-candidate]
- Run a linter that checks dropped errors in addition to `go vet`, pinned to an exact version. [rule-candidate]
- Pin development tools with `go get -tool` and call them through `go tool`, also in `//go:generate`. [rule-candidate]
- Gate `go mod tidy -diff`, and `go generate ./...` followed by a check that `git status --porcelain` is empty. [rule-candidate]
- Lint each target `GOOS` that has its own files; build releases with `-trimpath` from a clean checkout.
- Use `CGO_ENABLED=0` for binaries that import `net` and must run without libc, or `-tags netgo,osusergo` when cgo stays on but only `net` and `os/user` use it.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-11-30 and 2026-12-01, with goimports and stringer from `golang.org/x/tools` v0.53.0, staticcheck 2026.2.2, errcheck v1.30.0 and golangci-lint v2.15.0; `go help build` and `go help generate` read in the same image. Programs, scripts and outputs: `research/go/lab-2026-11/tooling/` (folders mapped in that lab's README.md). [^lab]
- `research/go/lab-2026-11/tooling/06-golangci/` — the first lab's lint sample (`sample/main.go`), its script and output (`run.sh`, `out.txt`), and a re-run on 2026-12-03 on macOS arm64 in `golang@sha256:205c7636d74e0ffbe3d007162df7d74f859f5a8c8322dfb9f907977686c126cf` (Go 1.27.4, `--network none`) with the lab's golangci-lint v2.15.0, staticcheck 2026.2.2 and errcheck v1.30.0 (`rerun-2026-12-03.txt`): `go vet` exit 0; golangci-lint `4 issues: errcheck: 3, ineffassign: 1`, and `6 issues` with `staticcheck: 2` under `uniq-by-line: false`; staticcheck SA4006 and SA4017 both at `main.go:60`; errcheck the three dropped errors. [^t165]
- `go/lab-setup.md` — review re-run on 2026-12-02 in `golang:1.27.4` (Go 1.27.4 linux/amd64; image index `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64 manifest `sha256:e65b9442d27a8cbb2fde9128832d75154664528d8ab6b5b6e951800d613cc12a`; the tag no longer resolves to the digest of the first lab, so pull by digest to reproduce), on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, with goimports and stringer from `golang.org/x/tools` v0.53.0, staticcheck 2026.2.2, errcheck v1.30.0 and golangci-lint v2.15.0: (1) `goimports`: in module `fmtlab`, with `fmtlab/internal/greet/words` between `"fmt"` and `"strings"`, `goimports -l .` printed nothing and `goimports -local fmtlab -l .` listed `internal/greet/greet.go`; in module `lab.example/fmtlab`, one block with `lab.example/fmtlab/internal/greet/words`, `golang.org/x/sync/errgroup`, `strings`, `fmt` and `os` came out as `fmt`, `os`, `strings`, a blank line, then `errgroup` and the module import together, and with `-local lab.example/fmtlab` the module import moved to a third group; (2) the lint file of `GB-L3` rebuilt from this doc: `go vet` silent; errcheck the three dropped errors; staticcheck `SA4006` and `SA4017`; golangci-lint `5 issues: errcheck: 3, ineffassign: 1, staticcheck: 1` (SA4017), exit 1, and with `issues.uniq-by-line: false` 6 issues, adding `SA4006: this value of err is never used (staticcheck)` on the ineffassign line; (3) `go mod tidy -diff` on a `go.mod` whose two direct requirements were split into two `require` blocks: with `go 1.27.4` it printed a diff merging them into one block, exit 1; with `go 1.26.0` it printed nothing, exit 0; (4) in a fresh git repository, `kind.go` with `//go:generate go tool stringer -type=Kind` committed without `kind_string.go`: `go generate ./... && git diff --exit-code --stat` exited 0, `git status --porcelain` printed `?? kind_string.go`, and `test -z "$(git status --porcelain)"` exited 1; (5) a package with `a.go` and `b_cgo.go` (`import "C"`): native `go list` gave `GoFiles=[a.go] CgoFiles=[b_cgo.go] Ignored=[]`, with `GOOS=windows` `GoFiles=[a.go] CgoFiles=[] Ignored=[b_cgo.go]`, and `GOOS=windows go env CGO_ENABLED` printed `0`; (6) a second re-run the same day, same image and machine, in module `lab.example/fmtlab`: with the module import between `"fmt"` and `"strings"`, `goimports -local lab.example/fmtlab -l .` listed `internal/greet/greet.go` and exited 0, `test -z "$(…)"` exited 1 and `out=$(… 2>&1) && test -z "$out"` exited 1; with a second file `bad.go` holding `func Bad( {`, goimports printed `internal/greet/bad.go:3:11: expected ')', found '{'` and exited 2, `test -z "$(…)"` exited 0 and the `out=` form exited 2; on the clean tree the `out=` form exited 0. Sizes and timings were not compared (shared machine, x86-64). Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- Follow-up run on 2026-12-02 — Windows 11 x64 native, Go 1.27.4 (official `go1.27.4.windows-amd64.zip`, SHA-256 `178ab98950ac69ab25069307dc6ade79f3816e414cce95b4da166a115cde1e7e`, `go version go1.27.4 windows/amd64`), Intel i7-10750H, shared machine, no times; plus runs in `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64). Programs and outputs: `research/_audit/windows-review-2026-12-02/go-followup-lab/` (`f14`, `f15`, `f10`, `gl2`). (1) Linker flags, natively, on a small program that prints a version string: plain build 2,909,696 bytes, 8 `.debug_` sections, 3,031 COFF symbols; `-ldflags=-s` and `-ldflags='-s -w'` 1,939,456 bytes, no debug sections, no symbols, `go tool nm` → `no symbols` (the two files differed in 605 bytes, and in 603 when a verify run on 2026-12-03 rebuilt them in another folder; `go version -m` showed the two `-ldflags` settings and `go tool buildid` two different build IDs); `-w` alone 2,077,184 bytes, no debug sections, 3,031 symbols; `-s -w=0` 2,771,968 bytes, 8 debug sections, no symbols; `go doc cmd/link` → "-s Omit the symbol table and debug information. Implies the -w flag, which can be negated with -w=0." (2) In the container with `CGO_ENABLED=1`, a program calling `net.LookupHost("localhost")` and `user.Current()`: `ldd` showed `libc.so.6` for the plain build and for `-tags netgo`, `not a dynamic executable` for `-tags netgo,osusergo` and for `CGO_ENABLED=0`; the `netgo,osusergo` binary printed `[127.0.0.1 ::1] <nil> true <nil>`, and `go version -m` showed `-tags=netgo,osusergo` and `CGO_ENABLED=1`. (3) golangci-lint v2.15.0, staticcheck 2026.2.2 and errcheck v1.30.0 built natively with `go install`, on the rebuilt lint file of (2) in `[^rerun]`: `go vet` exit 0; errcheck the three dropped errors, exit 1; staticcheck `SA4006` and `SA4017`, exit 1; golangci-lint `5 issues: errcheck: 3, ineffassign: 1, staticcheck: 1`, exit 1; with `issues.uniq-by-line: false`, 6 issues with `staticcheck: 2`. (4) Verify run on 2026-12-03, same image digest, Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, with network for the module download (`gl2/gl2.sh`, `out/gl2-linux.txt`), in module `lab.example/fmtlab` with goimports from `golang.org/x/tools` v0.53.0: with an empty module cache, `out=$(go run golang.org/x/tools/cmd/goimports@v0.53.0 -local lab.example/fmtlab -l . 2>&1) && test -z "$out"` exited 1 on a clean tree, `$out` holding the `go: downloading` lines, and so did the same form with `go tool goimports` after `go get -tool`; without `2>&1` both exited 0 on the clean tree; with a warm cache, the form without `2>&1` exited 1 on an unsorted import block (`$out` = `internal/greet/greet.go`) and failed on a file holding `func Bad( {` (exit 1 through `go run`, 2 through `go tool`), while `goimports -l` alone exited 0 on the unsorted block. [^followup]
- [Command link](https://pkg.go.dev/cmd/link) — Go team, Go 1.27. Rank 1. Backs: `GB-L8` (`-s`, `-w`; `-s` implies `-w`, negated with `-w=0`). [^link-doc]
- [Package net](https://pkg.go.dev/net) — Go team, Go 1.27. Rank 1. Backs: `GB-L9` (the `netgo` build tag disables the cgo resolver). [^net-pkg]
- [Package os/user](https://pkg.go.dev/os/user) — Go team, Go 1.27. Rank 1. Backs: `GB-L9` (the `osusergo` build tag enforces the pure-Go implementation). [^user-pkg]
- [Go 1.23 Release Notes](https://go.dev/doc/go1.23) — Go team, 2024. Rank 1. Backs: `GB-L5`. [^go123]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: `GB-L4`. [^go124]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: `GB-L5` (`go mod tidy` merges duplicate require blocks for `go 1.27` modules). [^go127]
- [Command goimports](https://pkg.go.dev/golang.org/x/tools/cmd/goimports) — Go team, v0.53.0. Rank 1. Backs: `GB-L2`. [^goimports-pkg]
- [internal/imports/fix.go at v0.53.0](https://github.com/golang/tools/blob/v0.53.0/internal/imports/fix.go) — Go team, 2026. Rank 1. Backs: `GB-L2` (`importToGroup`: `-local` prefixes, then any import whose first path element contains a dot, form the groups after the standard library). [^imports-src]
- [Package unitchecker](https://pkg.go.dev/golang.org/x/tools/go/analysis/unitchecker@v0.53.0) — Go team, v0.53.0. Rank 1. Backs: `GB-L10`. [^unitchecker-pkg]
- [Configuration File](https://golangci-lint.run/docs/configuration/file/) — golangci-lint project, v2. Rank 1. Backs: `GB-L3`. [^golangci-config]

## Related
- `go/tooling/static-analysis-and-linters.md` — how the analysis tools work.
- `go/tooling/go-command-and-build-reference.md` — the `go` command.
- `go/best-practices/security.md` — root certificates in images.
- `go/best-practices/services-and-operations.md` — build info at run time.
