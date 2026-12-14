# Go lab: API evolution, comments and suppressions, reproducible builds (2026-12-14)

Evidence for three additions to the Go knowledge base:
1. `knowledge/go/best-practices/package-and-api-design.md`, practices `GB-A7` to `GB-A10`: gorelease, `retract`, module deprecation, two major versions in one build.
2. `knowledge/go/best-practices/comments-and-suppressions.md`, practices `GB-CM1` to `GB-CM6`: notes (`TODO(uid):`, `BUG(uid):`), `//nolint` with nolintlint, staticcheck's `//lint:ignore` and `//lint:file-ignore`, generated-file exclusion in golangci-lint.
3. `knowledge/go/best-practices/regulated-and-safety-critical-profile.md`, practices `GB-R1` to `GB-R4`: the reproducible-build check (Part C) and the search record below.

Every module in Part A lives in a file-based module proxy that the scripts build inside the container. Nothing was published anywhere.

## Versions and machine

| Item | Value |
|---|---|
| Date | 2026-12-14 (UTC times are in each `out/run-*.txt`) |
| Go | 1.27.4, official image `golang:1.27.4`, `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64, `GOTOOLCHAIN=local` |
| Docker | Docker Desktop, engine and client 29.9.2, on Windows 11 x64 |
| staticcheck | 2026.2.2 (module `honnef.co/go/tools` v0.8.2) |
| golangci-lint | v2.15.0, built with go1.27.4 |
| gorelease, apidiff | `golang.org/x/exp/cmd/gorelease` and `.../cmd/apidiff` at `v0.0.0-20261201173642-769317750722` (apidiff was built but not used in the runs below) |
| Network | Only `scripts/install-tools.sh` had network: `GOPROXY=https://proxy.golang.org` (no `direct` fallback), checksums checked against the default `GOSUMDB=sum.golang.org`. Every run below used `--network none` |

## Downloads

`scripts/install-tools.sh` built the four tools with `go install tool@version` into the Docker volume `g3-gobin`, with the module cache in the volume `g3-gomodcache`. It downloaded 222 module versions (zips) from `proxy.golang.org`; `out/install-tools.txt` lists every `path@version`. No Docker image was pulled: `golang:1.27.4` was already on the machine.

## How to run

From this folder (on Windows PowerShell, write the mount as `-v "${PWD}:/lab:ro"`):

```sh
docker volume create g3-gomodcache; docker volume create g3-gocache; docker volume create g3-gobin
# once, with network: build the tools from proxy.golang.org
docker run --rm -v g3-gomodcache:/go/pkg/mod -v g3-gocache:/root/.cache/go-build -v g3-gobin:/gobin \
  -v "$PWD/scripts:/scripts:ro" golang:1.27.4 sh /scripts/install-tools.sh > out/install-tools.txt 2>&1
# each part, offline
for p in modules comments repro; do
  docker run --rm --network none -v g3-gocache:/root/.cache/go-build -v g3-gobin:/gobin:ro \
    -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/scripts/run.sh $p > out/run-$p.txt 2>&1
done
```

The scripts write only under `/tmp/work` inside the container; the mount is read-only. Clean up with `docker volume rm g3-gomodcache g3-gocache g3-gobin`.

## Layout

| Path | What it is |
|---|---|
| `scripts/install-tools.sh` | The network step: builds staticcheck, golangci-lint, gorelease and apidiff |
| `scripts/run.sh` | Entry point: `modules`, `comments`, `repro` or `all` |
| `scripts/lib.sh` | `run` (prints a command, its output and `[exit N]`), `section`, `show`, `commit` |
| `scripts/run-modules.sh` | Part A: writes every module version, builds the file proxy, runs the retract, deprecation, major-version and gorelease checks |
| `scripts/mkproxy/` | A standard-library program that adds one module version to a file proxy (`list`, `.info`, `.mod`, `.zip`) |
| `scripts/run-comments.sh` | Part B: runs `go doc`, the notes lister, staticcheck and golangci-lint on `supp/` |
| `scripts/notes/` | A standard-library program that prints the notes `go/doc` collects from one package |
| `supp/` | Module `example.com/supp`: `notes.go`, `nolint.go`, `lintignore.go`, `fileignore.go`, `nolintsc.go`, `gen.go`, `gen_lax.go`, and six golangci-lint configurations |
| `scripts/run-repro.sh` | Part C: builds one module from two folders, with and without `-trimpath` |
| `out/run-modules.txt`, `out/run-comments.txt`, `out/run-repro.txt` | Captured output of each part |
| `out/install-tools.txt` | Output of the network step |

## Results

Parts A and B were run again at review, at 16:44 UTC the same day, after `go list -m -u all` (Part A) and a `grep` of `go doc -all` (Part B) were added to the scripts; apart from those lines, the times and the order of two `go: downloading` lines, the output was the same.

### Part A: retract (module `example.com/greet`)

Versions v1.0.0, v1.0.1 (broken), v1.0.2 (`retract v1.0.1 // …`), v1.1.0 (tagged by mistake), v1.1.1 (`retract` of v1.0.1 and `[v1.1.0, v1.1.1]`).

| Command | Result |
|---|---|
| `go list -m -versions` | `v1.0.0 v1.0.2` |
| `go list -m -retracted -versions` | `v1.0.0 v1.0.1 v1.0.2 v1.1.0 v1.1.1` |
| `go list -m …@latest` / with `-retracted` | `v1.0.2` / `v1.1.1 (retracted)` |
| `go get …@v1.0.1` | `go: warning: example.com/greet@v1.0.1: retracted by module author: <rationale>`, then a hint to run `go get example.com/greet@latest`; exit 0 |
| `go run .`, `go build`, `go mod tidy` on v1.0.1 | All exit 0 with no warning (the program printed `""`) |
| `go list -m -u` and `go list -m -u all` on v1.0.1 | `example.com/greet v1.0.1 (retracted) [v1.0.2]`; `-json` has `"Retracted": ["<rationale>"]` |
| `go get …@v1.1.0`, then `go list -m -u` | warning, then `example.com/greet v1.1.0 (retracted)` with no update in brackets |
| `go get …@upgrade` and `go get -u ./...` on v1.1.0 | warning each time; the module stayed at v1.1.0 |
| `go get …@latest` on v1.1.0 | `go: downgraded example.com/greet v1.1.0 => v1.0.2` |

### Part A: module deprecation (module `example.com/oldlog`)

v1.0.0 plain; v1.1.0 with `// Deprecated: use example.com/newlog instead; v1.1.0 is the last release.` above `module`. Package `legacy` has a `Deprecated:` package doc comment in both versions.

| Command | Result |
|---|---|
| `go get …@v1.0.0` | `go: module example.com/oldlog is deprecated: <message>` (read from v1.1.0), exit 0 |
| `go build ./...`, `go vet ./...` | exit 0, nothing printed |
| `go list -m -u` / `go list -m -u all` | `example.com/oldlog v1.0.0 [v1.1.0] (deprecated)`; `-json` has `"Deprecated": "<message>"` |
| `go get …@latest` | the same warning, `upgraded … v1.0.0 => v1.1.0` |
| `staticcheck ./...` | only `example.com/oldlog/legacy is deprecated: use package example.com/oldlog instead.  (SA1019)`, exit 1; nothing about the module deprecation |

### Part A: two majors (`example.com/shape` and `example.com/shape/v2`)

| Step | Result |
|---|---|
| One program imports both | builds; `go list -m all` lists `example.com/shape v1.0.0` and `example.com/shape/v2 v2.0.0`; prints `v1: 7`, `v2: 7 <nil>` |
| A `shapev2.Point` passed to `shape.Norm1` (v1.0.0) | `cannot use shapev2.Point{…} (value of struct type "example.com/shape/v2".Point) as "example.com/shape".Point value in argument to shape.Norm1` |
| v1.1.0 re-implements v1 on v2 with `type Point = shapev2.Point` | the same call compiles and prints `mix: 3`; a type switch with both `case shape.Point` and `case shapev2.Point` fails: `duplicate case "example.com/shape/v2".Point in type switch` |
| `gorelease -base=v1.0.0` on v1.1.0 | `## incompatible changes`: `Norm1: changed from func(Point) int to func(Point) int`, `Point: changed from Point to example.com/shape/v2.Point`; `Cannot suggest a release version.`; exit 1 |

### Part A: gorelease (module `example.com/calc` v1.0.0, `example.com/calc0` v0.3.0)

| Next state of the module | Command | Result |
|---|---|---|
| Body changed, API the same | `gorelease -base=v1.0.0` | `Suggested version: v1.0.1`, exit 0 |
| `Mul` added | `gorelease -base=v1.0.0` | `## compatible changes` `Mul: added`, `Suggested version: v1.1.0`, exit 0 |
| `Mul` added | `-version=v1.0.1` | `v1.0.1 is not a valid semantic version for this release.` … `the minor version is not incremented`, exit 1 |
| `Mul` added | no flags | `Inferred base version: v1.0.0`, `Suggested version: v1.1.0`, exit 0 |
| `Sub` removed | `gorelease -base=v1.0.0` | `## incompatible changes` `Sub: removed`, `Cannot suggest a release version.`, exit 1 |
| `Sub` removed | `-version=v1.1.0` | `v1.1.0 is not a valid semantic version for this release.`, exit 1 |
| `Sub` removed, module `example.com/calc0` | `gorelease -base=v0.3.0` | `Suggested version: v0.4.0`, exit 0 |
| `Sub` removed, module path `example.com/calc/v2` | `-base=example.com/calc@v1.0.0 -version=v2.0.0` | `v2.0.0 is a valid semantic version for this release.`, exit 0; with `-base=none` the same |
| greet with `Goodbye` added (proxy has v1.0.0 to v1.1.1, v1.1.x retracted; the scenario's git repository has no tags) | no flags | `Inferred base version: v1.0.2`, `Suggested version: v1.1.0` (a version that already exists, retracted), exit 0; `-version=v1.1.0` was accepted as valid |

### Part B: notes (`supp/notes.go`, each candidate in its own comment group)

| Comment | `go/doc` note (`scripts/notes`) | `go doc` | godox (golangci-lint v2.15.0, default keywords) |
|---|---|---|---|
| `// TODO(alice): …` | TODO, uid `alice` | not shown | reported |
| `// BUG(bob): …` | BUG, uid `bob` | `BUG: Trim ignores …` at the end, with and without `-all` | reported |
| `// FIXME(carol) …` (no colon) | FIXME, uid `carol` | not shown | reported |
| `// TODO: …` (no uid) | not a note | not shown | reported |
| `// todo(dave): …` (lower case) | not a note | not shown | reported |
| `// X(erin): …` (one letter) | not a note | not shown | not reported |
| `// TODO(frank): …` inside a function body | TODO, uid `frank` | not shown | reported |

godox: `6 issues`, exit 1. In the full `go doc -all` output, a `grep` for `TODO`, `FIXME`, `todo`, `X(` and `BUG` matched only the `BUG:` line.

### Part B: staticcheck directives (`supp/lintignore.go`, `supp/fileignore.go`, `supp/nolintsc.go`)

| Directive | staticcheck 2026.2.2 | golangci-lint v2.15.0 (standard set, which runs staticcheck) |
|---|---|---|
| `//lint:ignore SA4017 <reason>` above a discarded `strings.TrimSpace(s)` | suppressed | `SA4017` reported anyway |
| `//lint:ignore SA4017` with no reason | `malformed linter directive; missing the required reason field? (compile)`, and the `SA4017` on the next line still reported | `SA4017` reported; nothing about the directive |
| `//lint:ignore SA4017 <reason>` above a line with no finding | `this linter directive didn't match anything; should it be removed? (staticcheck)` | nothing |
| `//lint:file-ignore SA4017 <reason>` | the file's `SA4017` suppressed | `SA4017` reported anyway |
| `//lint:file-ignore SA1019 <reason>` with nothing to match | nothing (not flagged) | nothing |
| `//nolint:staticcheck // <reason>` after a discarded `strings.TrimSpace(s)` (`supp/nolintsc.go`) | `SA4017` reported | suppressed |

staticcheck exited 1 (5 lines of output).

### Part B: `//nolint` (`supp/nolint.go`, errcheck findings from `os.Remove`)

`issues.uniq-by-line: false` in every configuration, so two issues on one line are both shown.

| Line | standard set, no nolintlint | + nolintlint, default settings | + nolintlint `require-explanation`, `require-specific`, `allow-unused: false` |
|---|---|---|---|
| `//nolint` | suppressed | — | `should mention specific linter`, `should provide explanation` |
| `//nolint:errcheck` | suppressed | — | `should provide explanation` |
| `//nolint:errcheck // <reason>` | suppressed | — | — |
| `// nolint:errcheck // …` (space after `//`) | suppressed | `should be written without leading space` | the same |
| `//nolint:all // <reason>` | suppressed | — | `should mention specific linter` |
| `//nolint:errchek // …` (misspelled) | errcheck reported; log line `Found unknown linters in //nolint directives: errchek` | the same | the same |
| `//nolint:errcheck // …` on a line with no finding | — | `is unused for linter "errcheck"` | the same |
| Totals (whole module) | `6 issues` (errcheck 2, staticcheck 4), exit 1 | `8 issues` (nolintlint 2) | `12 issues` (nolintlint 6) |

### Part B: generated files

| File header | default (`exclusions.generated` not set) | `generated: lax` | `generated: disable` |
|---|---|---|---|
| `// Code generated by labgen. DO NOT EDIT.` | excluded | excluded | errcheck reported |
| `// Code generated by hand; do not edit.` | errcheck reported | excluded | errcheck reported |

### Part C: reproducible builds

One `package main` copied into `/tmp/work/repro/a` and `/tmp/work/repro/b`:

| Build | SHA-256 from `a` | SHA-256 from `b` | Folder path in the binary |
|---|---|---|---|
| `go build`, no flags | `4fa2ecbc…` | `4f2efd77…` (differs) | `a-plain`: 1 match for `/tmp/work/repro/a` |
| `CGO_ENABLED=0 go build -trimpath` | `e417fbf9…` | `e417fbf9…` (identical) | `a-trim`: 0 matches; `go version -m` shows `-trimpath=true`, `CGO_ENABLED=0` |

## Search for a qualified Go toolchain (2026-12-14)

No lab can show that something does not exist, so this is a record of what was searched, not a proof.

The first three queries ran earlier the same day too, the first in the extended search mode; the table records the later run, in the standard mode.

| Query (web search tool) | What came back |
|---|---|
| `Go programming language compiler qualified ISO 26262 OR "IEC 61508" OR DO-178C toolchain certification golang` | Vendor pages on qualified C/C++ toolchains and on validating a toolchain (IAR, Qt), a C++ list of qualified compilers, the LLVM Qualification Group page, AdaCore's certification page, and Ferrocene news; no result names Go |
| `golang safety-critical certified "ISO 26262" Go language garbage collector` | The Go GC guide and its source, a 2022 conference talk on using Go in safety-related work, golang-nuts threads (one from 2012), an arXiv paper on memory safety; no Go qualification or certificate |
| `TinyGo safety certification OR "functional safety" OR qualified compiler embedded Go` | A mirror of the TinyGo wiki page "TinyGo and Security", TinyGo package pages, and functional-safety pages of C toolchain vendors (IAR, Microchip) and QNX; no TinyGo qualification |
| Counter-check: `Ferrocene qualified Rust compiler ISO 26262 ASIL D IEC 61508 SIL 4 TÜV certificate` | The Ferrocene qualification post, press releases and news on Ferrocene's TÜV SÜD certificates: a qualified compiler shows up at once when one exists |

The Ferrocene results do not agree on its IEC 61508 level: the 2023 post says SIL 4, while 2025 news in the results describes SIL 3 (not opened). The profile cites only the post's ASIL D and the fact of the qualification.

Pages opened for the profile: `tinygo.org`, the TinyGo FAQ, language-support and build-option pages, the TinyGo v0.45.0 release page, `go.dev/doc/gc-guide`, `go.dev/blog/rebuild`, the IEC 61508-3 page of the IEC webstore, the RTCA DO-178 page, and the Ferrocene qualification post. Not searched: certificate databases of certification bodies (TÜV SÜD, TÜV Rheinland, exida), vendor price lists, and anything behind a login.
