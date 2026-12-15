---
schema: knowledge-doc/v1
type: how-to
topic: go/packages-modules
status: verified
applies-to: ["Go 1.27 (go1.27.4, linux/amd64, golang:1.27.4 image), lab of 2026-12-15", "go mod init compared with the go1.26.0, go1.26.12 and go1.27.0 toolchains", "tool directive, go get -tool and go install tool: Go ≥ 1.24", "golang.org/x/tools v0.53.0 (stringer)", "GitHub's Go.gitignore template as of 2026-12-15"]
last-verified: 2026-12-15
last-updated: 2026-12-15
tags: [go, golang, new-project, go-mod-init, module-path, go-directive, tool-directive, go-sum, gitignore, go-work, project-layout, makefile, ci]
ranked-sources: true
---

# Starting a new Go project

## Summary
**TL;DR:** Day one of a Go repository takes eight steps: pick a module path that says where the code lives, run `go mod init`, decide the `go` line instead of accepting it, commit `go.mod` with `go.sum`, pin development tools with `tool` lines, ignore what builds and tests leave behind, start from the official layout for your kind of project, and put the CI gates behind one command. In Go 1.27.4, `go mod init` wrote `go 1.27.4`; of the toolchains tried, only Go 1.26.0 wrote the previous release ✅[^lab]. GitHub's Go `.gitignore` template did not ignore the binary that `go build ./cmd/api` wrote, because a Linux executable has no `.exe` extension ✅[^lab].
**Use this when:** you create a new Go module (a library, a command-line tool, a service or several binaries), or review the first commit of one.
**Not this doc:** what the `go` line switches on → `go/introduction/toolchain-and-compatibility.md`; `go.mod` directives, minimal version selection and `go.sum` → `go/packages-modules/modules-and-dependencies.md`; the official layouts and `main` → `run` wiring → `go/packages-modules/project-layout-and-wiring.md`; one service split into internal modules → `go/packages-modules/service-with-internal-modules.md`; each CI gate and its pitfalls → `go/best-practices/tooling-and-ci.md`.

## Goal & prerequisites
**End state:** a repository whose `go.mod` names a module path you can keep and a `go` line you chose and lists your development tools; whose `go.sum` is committed; whose `git status` stays clean after a build and a test run; and whose CI (continuous integration) calls one command that fails on unformatted code, vet findings, an untidy `go.mod` or a failing test.

**Needs:** Go 1.24 or later for `tool` lines ✅[^go124]. The outputs below come from Go 1.27.4 in the `golang:1.27.4` image (`go/lab-setup.md`), run offline, with modules and toolchains downloaded from `proxy.golang.org` in a separate step; `git` and `make` were already in the image ✅[^lab].

| Term | Plain meaning | Example |
|---|---|---|
| Module path | The name on the `module` line; every package's import path starts with it, like a street address that every flat in the building shares | `github.com/acme/orders` → package `github.com/acme/orders/internal/billing` |
| `go` line | The minimum Go version the module needs, which is also the language version the compiler applies: the "suitable from age N" label on a box | `go 1.27.4` |
| `tool` line | A line in `go.mod` that pins a development program the way `require` pins a library: the exact drill model written on the job sheet | `tool golang.org/x/tools/cmd/stringer` |

## Steps
1. **Choose the module path.** It becomes the import-path prefix of every package in the module. Use the repository's location (`github.com/acme/orders`), which is required if you publish the module, or a prefix you control, such as your company's name, and avoid common terms such as `app` ✅[^managing]. A module path should describe both what the module does and where to find it ✅[^ref-mod]. The paths `example` and `test` are reserved for users: the standard library never uses them, so they suit tutorials and modules created inside tests ✅[^ref-mod]. Without an argument, `go mod init` infers a path only from import comments in `.go` files and from the current directory inside GOPATH ✅[^ref-mod]; elsewhere it stops ✅[^lab]:
   ```console
   $ go mod init
   go: cannot determine module path for source directory /tmp/work/nopath (outside GOPATH, module path must be specified)
   ```
2. **Create the module and read the `go` line it wrote.**
   ```console
   $ go mod init example.com/app
   go: creating new go.mod: module example.com/app
   $ cat go.mod
   module example.com/app

   go 1.27.4
   ```
   ✅[^lab]. The line depends on the toolchain: Go 1.26.0 wrote `go 1.25.0`, while Go 1.26.12, 1.27.0 and 1.27.4 each wrote their own version ✅[^lab]. Which releases do what, and why: `go/introduction/toolchain-and-compatibility.md` §6.
3. **Set the `go` line on purpose.** Lower it when users on the previous supported release must build the module; raise it when you need newer language features or library functions. `go get go@<version>` moves it either way ✅[^go126] ✅[^lab]:
   ```console
   $ go get go@1.26.0
   go: downgraded go 1.27.4 => 1.26.0
   ```
   What each line cost in the lab, with the same Go 1.27.4 toolchain ✅[^lab]:

   | `go` line | A generic method (Go 1.27 language) | `errors.AsType` (Go 1.26 library) |
   |---|---|---|
   | `go 1.27.4` | builds | builds, and `go test` passes |
   | `go 1.26.0` | `go build` fails: `generic method requires go1.27 or later (-lang was set to go1.26; check go.mod)` | no `go build` error (the build's only error was the generic method's) |
   | `go 1.25.0` | (file removed) | `go build` passes; `go vet` and `go test` fail: `errors.AsType requires go1.26 or later (file is go1.25)` |

   The last row is the `stdversion` check, which `go test` runs by default since Go 1.27 ✅[^go127]. Neither `go get go@…` nor `go mod edit -go=…` added a `toolchain` line ✅[^lab]; since Go 1.25 the `go` command no longer adds one when it updates the `go` line ✅[^go125].
4. **Commit `go.mod` and `go.sum` together.** `go.sum` holds the expected checksums of the module versions you use, and normally belongs in version control next to `go.mod` ✅[^wiki-mod]. `go mod tidy -diff` changes nothing and exits non-zero when either file is out of date ✅[^ref-mod], so it works as a CI gate (`GB-L5` in `go/best-practices/tooling-and-ci.md`); what each `go.sum` line means and what a mismatch does: `go/packages-modules/modules-and-dependencies.md`.
5. **Pin development tools in `go.mod`.**
   ```console
   $ go get -tool golang.org/x/tools/cmd/stringer@v0.53.0
   $ go tool | grep -v '^[a-z0-9]*$'
   stringer (golang.org/x/tools/cmd/stringer)
   $ GOBIN=/tmp/work/gobin go install tool && ls /tmp/work/gobin
   stringer
   $ go get -tool golang.org/x/tools/cmd/stringer@none && go mod tidy
   ```
   `go get -tool` added `tool golang.org/x/tools/cmd/stringer` and three `// indirect` requirements (`golang.org/x/mod`, `golang.org/x/sync`, `golang.org/x/tools`); the `grep -v` hid the eight tools of the Go distribution; `@none` removed the `tool` line but left the requirements until `go mod tidy` ✅[^lab]. The `tool` pattern stands for every tool of the current module, so `go get tool` upgrades them all and `go install tool` installs them all into `GOBIN` ✅[^go124] ✅[^managing]. `go tool` takes the last element of the tool's path, or the full path when two tools share it or it matches a tool of the Go distribution ✅[^managing]. Calling tools from `//go:generate`: `GB-L4`.
6. **Ignore what builds and tests leave behind.** In a fresh repository, after `go build ./cmd/api`, `go test -c`, `go test -coverprofile=cover.out ./...`, `go work init .` and writing a `.env` file, `git status --porcelain --untracked-files=all` listed `.env`, `api`, `cover.out`, `go.work` and `greet.test` ✅[^lab]. GitHub's Go template ignores `*.test`, `*.out`, `go.work`, `go.work.sum` and `.env`, and binaries only by extension (`*.exe`, `*.exe~`, `*.dll`, `*.so`, `*.dylib`) ✅[^gitignore]; with it in place, `git status` still listed `api` ✅[^lab]. `go build` of one main package writes the executable into the current directory, named after the last element of the import path that is not a major-version suffix such as `/v2`, and adds `.exe` only for Windows; with `-o` naming a directory (`bin/`) it writes every executable there ✅[^cmd-go]. So build into `bin/` and ignore that folder:
   ```console
   $ go build -o bin/ ./cmd/... && ls bin
   api
   worker
   $ printf '/bin/\n' >> .gitignore        # appended to GitHub's Go.gitignore
   ```
   After that, besides `.gitignore` itself, only `api`, the output of the earlier `go build ./cmd/api`, was still untracked ✅[^lab]. Keep `go.work` out of the repository: the modules reference advises against committing it, because it can override a developer's own `go.work` higher up and can make CI test dependency versions that users of the module never get; it adds that committing it makes sense in some cases, for example in a repository whose modules are developed only with each other ✅[^ref-mod]. The workspace mechanics: `go/packages-modules/modules-and-dependencies.md`.
7. **Start from the official layout for your kind of project.** Each row names sections of the layout guide ✅[^layout].

   | Project kind | Sections of `go.dev/doc/modules/layout` | First files |
   |---|---|---|
   | Library | Basic package; Multiple packages | `go.mod`, `<name>.go` and `<name>_test.go` at the root; helpers in `internal/` |
   | Command-line tool | Basic command; Package or command with supporting packages | `main.go` at the root; supporting packages in `internal/` |
   | Service | Server project | `cmd/<name>/main.go`; the server's packages in `internal/` |
   | Several binaries | Multiple commands; Packages and commands in the same repository | `cmd/<a>/main.go`, `cmd/<b>/main.go`; shared code in `internal/` |

   Why none of them has `pkg/`, and how `main` wires the program: `go/packages-modules/project-layout-and-wiring.md`. A service that holds several business modules: `go/packages-modules/service-with-internal-modules.md`.
8. **Put the CI gates behind one command.** Give developers and CI the same entry point; the lab used this Makefile, and any task runner works (this doc's suggestion, not a Go convention):
   ```make
   .PHONY: check fmt vet tidy test
   check: fmt vet tidy test

   fmt:
   	@out=$$(gofmt -l . 2>&1); test -z "$$out" || { echo "gofmt: needs formatting or does not parse:"; echo "$$out"; exit 1; }

   vet:
   	go vet ./...

   tidy:
   	go mod tidy -diff

   test:
   	go test -race -shuffle=on ./...
   ```
   `make check` passed on the new two-binary service, failed in `fmt` (exit 2) when a file held `func  Bad( ) {}`, and failed in `tidy` when `go.mod` gained an unused `require`, printing the diff that removes it ✅[^lab]. Why each gate has this form: `GB-L1` (a `gofmt` gate that also fails on parse errors), `GB-L5`, `GB-T4` (`-shuffle=on`) and `go/concurrency/memory-model-and-data-races.md` (`-race`). Gates to add next: a pinned linter (`GB-L3`, `GB-L2`) and `govulncheck` (`go/tooling/vulnerability-scanning-with-govulncheck.md`).

## Verify
| Check | Command | Expected |
|---|---|---|
| Module path and `go` line | `head -3 go.mod` | `module <your path>`, a blank line, then the `go` line you chose in step 3 ✅[^lab] |
| `go.mod` and `go.sum` up to date | `go mod tidy -diff; echo $?` | no diff, then `0` ✅[^ref-mod] |
| Tools pinned | `go tool \| grep -v '^[a-z0-9]*$'` | one `name (path)` line per tool ✅[^lab] |
| Nothing new to commit after a build and a test | `go build -o bin/ ./cmd/... && go test -coverprofile=cover.out ./... && git status --porcelain --untracked-files=all` | only `?? .gitignore` until `.gitignore` is committed; the lab reached this state after also ignoring `/api`, the binary the earlier `go build ./cmd/api` left in the root ✅[^lab] |
| Gates | `make check; echo $?` | `0` ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `go: cannot determine module path for source directory … (outside GOPATH, module path must be specified)` ✅[^lab] | `go mod init` ran without a path outside GOPATH ✅[^ref-mod] | `go mod init github.com/acme/orders` |
| Two new modules, one with `go 1.25.0` and one with `go 1.26.12` ✅[^lab] | Go 1.26.0 wrote the previous release; later 1.26 releases write their own version | Set the line yourself (step 3); history in `go/introduction/toolchain-and-compatibility.md` |
| `generic method requires go1.27 or later (-lang was set to go1.26; check go.mod)` ✅[^lab] | The `go` line is older than the language feature | `go get go@1.27.4`, or do without the feature |
| `go build` passes but `go vet` or `go test` report `… requires go1.26 or later (file is go1.25)` ✅[^lab] | `stdversion`: a standard-library name newer than the `go` line ✅[^go127] | Raise the `go` line, or avoid the name |
| `git status` shows `api` or `worker` after a build ✅[^lab] | `go build ./cmd/api` wrote an extensionless binary into the current directory ✅[^cmd-go] | `go build -o bin/ ./cmd/...` with `/bin/` ignored |
| CI passes, but users of the module get other dependency versions | A committed `go.work` made CI build against workspace modules ✅[^ref-mod] | Remove `go.work` from the repository and keep it ignored |
| `go mod tidy -diff` fails on a `require` nobody uses ✅[^lab] | `go.mod` was edited by hand | `go mod tidy`, then commit `go.mod` and `go.sum` |
| `go generate` fails with `executable file not found in $PATH`, as in the `GB-L4` lab | `//go:generate stringer …` calls a program that is not on `PATH` | `//go:generate go tool stringer …` (`GB-L4`) |

## Takeaways
- Choose the module path once, from where the code will live, before writing the first import of your own packages. [rule-candidate]
- Read the `go` line right after `go mod init` and set it with `go get go@<version>`; what `go mod init` writes depends on the exact toolchain release. [rule-candidate]
- Pin development tools with `go get -tool <path>@<version>` and install them with `go install tool`. [rule-candidate]
- Build binaries into an ignored `bin/` with `go build -o bin/ ./cmd/...`, keep `go.work` out of the repository and commit `go.sum`. [rule-candidate]
- Give developers and CI one `check` command that runs every gate.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-15

## References
- `research/go/go-project-init-2026-12-15/` — lab run of 2026-12-15 in `golang:1.27.4` (Go 1.27.4, linux/amd64, `--network none`; `GOPROXY=off` with a module cache filled beforehand from `proxy.golang.org`, including the go1.26.0, go1.26.12 and go1.27.0 toolchains and `golang.org/x/tools` v0.53.0): `go mod init` per toolchain, lowering and raising the `go` line, the `tool` directive, what a new repository leaves untracked with and without GitHub's Go template, and `make check` (`out/run-init.txt`, sections A1 to A7). [^lab]
- [Go Modules Reference](https://go.dev/ref/mod) — Go team, living. Rank 1. Backs: §Module paths (what a path describes, the reserved `example` and `test`), §go mod init (path inference), §go mod tidy (`-diff` exits non-zero), §Workspaces (why not to commit `go.work`, and when committing it makes sense). [^ref-mod]
- [Managing dependencies](https://go.dev/doc/modules/managing-dependencies) — Go team, living. Rank 1. Backs: §Naming a module (import-path prefix, repository location required for publishing, a prefix you control, avoid common terms); §Tool dependencies (`go get -tool`, `go tool <name>` or full path, `go get tool`, `go install tool`). [^managing]
- [Organizing a Go module](https://go.dev/doc/modules/layout) — Go team, living. Rank 1. Backs: step 7 (section names and what each layout holds). [^layout]
- [Command go](https://pkg.go.dev/cmd/go) — Go team, Go 1.27. Rank 1. Backs: `go build` output name, the `.exe` suffix only for Windows, `-o` with a directory. [^cmd-go]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: `tool` directives, `go get -tool`, the `tool` pattern with `go get tool` and `go install tool`. [^go124]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: no `toolchain` line added when the `go` line is updated. [^go125]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: `go get go@version` to control the `go` line after `go mod init`. [^go126]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: `go test` runs the `stdversion` vet check. [^go127]
- [Go.gitignore](https://github.com/github/gitignore/blob/main/Go.gitignore) — GitHub, living (read 2026-12-15; last changed in commit `c2043973`, 2026-10-10). Rank 1. Backs: what GitHub's Go template ignores. [^gitignore]
- [Go Wiki: Modules](https://go.dev/wiki/Modules) — Go Wiki, living. Rank 3. Backs: commit `go.sum` along with `go.mod`. [^wiki-mod]

## Related
- `go/introduction/toolchain-and-compatibility.md` — the `go` and `toolchain` lines, and what `go mod init` writes per release.
- `go/packages-modules/project-layout-and-wiring.md` — the official layouts and `main` → `run` wiring.
- `go/packages-modules/service-with-internal-modules.md` — the next step for a service: modules, transactions and test placement.
- `go/packages-modules/service-structure-deep-dive.md` — the reasoning behind that structure, and where transports, brokers and configuration go.
- `go/packages-modules/service-configuration.md` — environment variables: one struct per owner, validated at start.
- `go/best-practices/tooling-and-ci.md` — the CI gates (`GB-L1` to `GB-L10`).
- `go/packages-modules/modules-and-dependencies.md` — `go.sum`, `go.work` and the `tool` directive in the module system.
