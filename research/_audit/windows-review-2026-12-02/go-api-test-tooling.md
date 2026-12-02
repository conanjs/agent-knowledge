# Review: go-api-test-tooling (PR #51, branch kb/go-best-practices), Windows pass, 2026-12-02

Files reviewed in full (worktree `D:\Company\ak-wt\pr51-go`):
`knowledge/go/best-practices/package-and-api-design.md`, `knowledge/go/best-practices/testing.md`,
`knowledge/go/best-practices/tooling-and-ci.md`, `knowledge/go/tooling/static-analysis-and-linters.md`,
`knowledge/go/tooling/index.md`.

Environment: `golang:1.27.4` (Go 1.27.4 linux/amd64), image index digest
`sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (linux/amd64 manifest
`sha256:e65b9442d27a8cbb2fde9128832d75154664528d8ab6b5b6e951800d613cc12a`), one container
`kbrevw-go-api-test-tooling-lab`. Tools installed in it through the module proxy at the versions the docs name:
staticcheck 2026.2.2 (0.8.2), golangci-lint 2.15.0 (mod sum `h1:w94zf8HAYI7hm3164kwKsvZRuqXvY+YxeFoTbu1OLg8=`),
errcheck v1.30.0, goimports and stringer from `golang.org/x/tools` v0.53.0, `github.com/google/go-cmp` v0.7.0.
The PR has no saved lab scripts or outputs for these docs, so every lab was rebuilt from the doc's own description:
`D:\Company\labs-windows\review\work-go-api-test-tooling\{apilab,testlab,cilab,salab}\run.sh`, outputs in `out.txt`
next to each script. Extra probes were run with `docker exec` in the same container; their outputs are quoted below.
The knowledge validator (`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`) passes with no
warning on these five files. Every cited URL returned HTTP 200 on 2026-12-02.

## Findings (most severe first)

### F1 · `package-and-api-design.md:134` (also `:136`) · error · confidence high
**Claim:** "in the lab, a call to a deprecated function from another package of the same module produced no SA1019
finding ✅[^lab]; check the warning from an importing module, not from the package's own module."
**What is true:** staticcheck SA1019 skips only the declaring package itself and its own test packages. A use from
another package of the same module is reported. What silences SA1019 is an import path with no dot: staticcheck treats
such a path as the standard library and, finding no entry for it in its standard-library deprecation table, reports
nothing, even from another module. The lab almost certainly used a dot-less module path (the lab setup uses
`go mod init lab`).
**Evidence:**
- Source, staticcheck v0.8.2 `staticcheck/sa1019/sa1019.go` (module cache in the lab image): `if obj.Pkg() == pass.Pkg {
  // A package is allowed to use its own deprecated objects`; the only other skips are `foo_test` / `foo.test`.
  `isStdlibPath := func(path string) bool { ... return !strings.Contains(path, ".") }` and `if !ok && isStdlibPath(pkgPath)
  { ... Don't flag it at all`.
- Re-run, module `lab.example/apilab`, package `user` calling `depr.Old()`:
  `user/user.go:5:27: lab.example/apilab/depr.Old is deprecated: use New, which handles negative inputs.  (SA1019)`, exit 1.
- Same code with module path `apilab`: `staticcheck -checks SA1019 ./...` printed nothing, exit 0; a second module
  `example.com/other` importing `apilab/depr` also printed nothing, exit 0.
**Suggested fix (line 134):** "**Evidence:** a call to the deprecated function from another package of the same module
(`lab.example/apilab`) was reported as `depr.Old is deprecated: use New, which handles negative inputs. (SA1019)`; with a
module path that has no dot in its first element (`apilab`), staticcheck treats the package as standard library and
reported nothing, even from an importing module."
**Suggested fix (line 136):** "**Check it:** staticcheck SA1019 on the packages that import the deprecated one (it skips
only the declaring package, its tests, and import paths without a dot); `go doc` shows the notice."

### F2 · `package-and-api-design.md:109` · error · confidence high
**Claim:** "`go doc <pkg>.<Type>` lists promoted methods".
**What is true:** `go doc` shows the embedded field in the struct declaration, but it does not list the methods the
field promotes, and it cannot look them up.
**Evidence:** re-run on `type Cache struct { sync.Mutex; m map[string]string }`: `go doc ./emb Cache` printed only
`type Cache struct { sync.Mutex // Has unexported fields. }`; `go doc -all ./emb` listed no `Lock`, `TryLock` or
`Unlock`; `go doc ./emb Cache.Lock` failed with `doc: no method or field Cache.Lock in package lab.example/apilab/emb`,
exit 1. `reflect` on `*emb.Cache` gave `[Lock TryLock Unlock]` (matches the doc's evidence).
**Suggested fix:** "**Check it:** `go doc <pkg>.<Type>` shows each embedded field in the struct declaration but does not
list the methods it promotes, so review every embedded field in an exported struct (a `reflect` listing of the method
set, as in the lab, shows them)."

### F3 · `testing.md:79` · error · confidence high
**Claim:** "`reflect.DeepEqual` compares fields byte by byte and reports only true or false."
**What is true:** `DeepEqual` compares recursively by type-specific rules, not memory bytes: pointers are equal when
they point to deeply equal values, numbers use `==` (so `+0.0` equals `-0.0`, and `NaN` never equals itself), and
`Equal` methods are ignored.
**Evidence:** pkg.go.dev/reflect#DeepEqual: "Pointer values are deeply equal if they are equal using Go's == operator or
if they point to deeply equal values"; "Other values - numbers, bools, strings, and channels - are deeply equal if they
are equal using Go's == operator." Re-run: `DeepEqual(+0,-0)=true DeepEqual(NaN,NaN)=false` and `DeepEqual pointers to
equal ints at different addresses=true`.
**Suggested fix:** "`reflect.DeepEqual` compares values recursively by fixed rules (pointers by what they point to,
numbers with `==`, so a `NaN` is never equal to itself), ignores `Equal` methods, and reports only true or false."

### F4 · `testing.md:110-115` · error · confidence high
**Claim:** the Prefer block runs `$ GOCOVERDIR=covdata ./app …` right after `go build -cover`, with no step that
creates `covdata`.
**What is true:** the binary does not create the directory. When it is missing, the binary prints an error, writes no
data and still exits 0, so the end-to-end job passes and the next `go tool covdata` step has nothing to read. The
official guide creates the directory first (`mkdir somedata`).
**Evidence:** re-run in an empty folder: `GOCOVERDIR=covdata /tmp/app 5` printed `error: coverage meta-data emit failed:
output directory "covdata" inaccessible (err: stat covdata: no such file or directory); no coverage data written` (and
the same for counter data), then `5 positive`, exit 0.
**Suggested fix:** insert `$ mkdir -p covdata` before the `GOCOVERDIR=covdata ./app …` line, and add after the block:
"Create the `GOCOVERDIR` directory first: when it does not exist, the binary prints `coverage meta-data emit failed:
output directory "covdata" inaccessible`, writes nothing and still exits 0."

### F5 · `static-analysis-and-linters.md:16` · error · confidence medium
**Claim:** "staticcheck and golangci-lint add many more checks; in the lab they found three dropped errors that `go vet`
did not report ✅[^lab]."
**What is true:** staticcheck found none of the three dropped errors. golangci-lint found them through its errcheck
linter, and errcheck alone found them too. The doc's own linters table (line 94) and Trade-offs row (line 111) say
staticcheck has no dropped-error check, so the TL;DR contradicts the body.
**Evidence:** re-run on a file with `defer f.Close()`, `json.NewEncoder(w).Encode(r)` and `w.Flush()` dropped:
staticcheck 2026.2.2 printed only `SA4006` and `SA4017`; errcheck v1.30.0 and golangci-lint (`errcheck: 3`) printed the
three.
**Suggested fix:** "staticcheck and golangci-lint add many more checks; in the lab, golangci-lint's default set (through
errcheck) and errcheck itself found three dropped errors that `go vet` did not report, and staticcheck alone did not
✅[^lab]."

### F6 · `package-and-api-design.md:49, 70, 72, 140` · gap · confidence high
**Claim:** "Return concrete types; let consumers declare small interfaces". The only exception given (line 72) is "the
interface is the product". The takeaway on line 140 is a `[rule-candidate]` with no exception.
**What is true:** the cited guide qualifies the rule itself. It says "Sometimes returning an interface is acceptable
for encapsulation", for example `error`, and for the command, chaining, factory and strategy patterns. The doc's own
"Already covered elsewhere" row (line 39) and `go/methods-interfaces/interfaces.md` (lines 55 and 134) recommend the
opposite in one case: keep a type unexported and return the interface from its constructor (Effective Go,
"Generality").
**Evidence:** google.github.io/styleguide/go/decisions, section Interfaces: the line "Functions should take interfaces
as arguments but return concrete types" is introduced as an adage, and the section qualifies it with "Sometimes
returning an interface is acceptable for encapsulation". `interfaces.md:134`: "When a type exists only to implement an
interface, keep it unexported and return the interface from its constructor. [rule-candidate]"
**Suggested fix (line 72):** "**Exceptions:** the interface is the product: a protocol many packages implement
(`io.Reader`, `http.Handler`), which the producer exports ✅[^google-decisions]; an interface returned for encapsulation,
such as `error` or a factory, which the same guide accepts ✅[^google-decisions]; and a type that exists only to
implement an interface, kept unexported behind a constructor that returns the interface
(`go/methods-interfaces/interfaces.md`)."
**Suggested fix (line 140):** "- Return concrete types unless the interface is the product or the type exists only to
implement it; let consumers define small interfaces. [rule-candidate]"

### F7 · `tooling-and-ci.md:112` · gap · confidence high
**Claim:** "A hand-added duplicate `require` block appeared in the diff as a removal ✅[^lab]."
**What is true:** this holds only when `go.mod` says `go 1.27` or later. Go 1.27 made `go mod tidy` merge duplicate
require blocks for those modules only. With an older `go` line, `go mod tidy -diff` leaves the duplicate block alone and
exits 0, so the gate does not catch it.
**Evidence:** go.dev/doc/go1.27: "For modules specifying `go 1.27` or later in their `go.mod` file, `go mod tidy` now
automatically merges duplicate require blocks." Re-run with a second `require golang.org/x/tools v0.53.0` block:
with `go 1.27.4`, the diff moved the line into the first block (`-require golang.org/x/tools v0.53.0`), exit 1; with
`go 1.26.0`, `go mod tidy -diff` printed nothing, exit 0.
**Suggested fix:** "A hand-added duplicate `require` block appeared in the diff as a removal ✅[^lab]; this needs
`go 1.27` or later in `go.mod`, because only then does `go mod tidy` merge duplicate require blocks ✅[^go127] (with
`go 1.26.0` the same file gave an empty diff and exit 0)." This adds a `[^go127]` entry to References:
`[Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: GB-L5 (duplicate require blocks).`

### F8 · `tooling-and-ci.md:55, 118-122, 160` · gap · confidence high
**Claim:** "`go generate ./... && git diff --exit-code`" as the regenerate-and-diff gate. The evidence covers only the
pass state.
**What is true:** `git diff` ignores untracked files. If a `//go:generate` directive is committed without its output,
the regenerated file is new and untracked, and the gate passes. The doc's "Check it" (modify a constant) catches only
stale tracked files.
**Evidence:** re-run in a fresh git repository where `kind.go` (with `//go:generate go tool stringer -type=Kind`) was
committed without `kind_string.go`: `go generate ./... && git diff --exit-code --stat` gave `git diff --exit-code
exit=0`; `git status --porcelain` printed `?? kind_string.go`, and `test -z "$(git status --porcelain)"` exited 1.
For a stale tracked file (a constant added, no regeneration), `git diff --exit-code` exited 1, as the doc expects.
**Suggested fix (line 118):** "**Prefer:** `go generate ./... && git diff --exit-code && test -z "$(git status
--porcelain)"`: `git diff` ignores untracked files, so a generated file that was never committed passes `git diff
--exit-code` alone." Make line 160 read "Gate `go mod tidy -diff`, and `go generate ./...` followed by a check that
`git status --porcelain` is empty."

### F9 · `tooling-and-ci.md:51, 76-80, 157` · gap · confidence high
**Claim:** "Run `goimports` (pinned) in the editor and as a CI check", with "**Check it:** `goimports -l .` prints
nothing."
**What is true:** `goimports` separates own-module imports from the standard library only when the module path's first
element contains a dot. For a dot-less module path, `goimports -l .` prints nothing while the module import still sits
in the standard-library group, so the gate passes. `-local <module path>` is needed. `code-style-and-naming.md`
(`GB-S4`, lines 48 and 93) states this. GB-L2 does not, though its evidence used the dotted path `lab.example/fmtlab`.
**Evidence:** re-run with `module fmtlab` and `fmtlab/internal/greet/words` between `"fmt"` and `"strings"`:
`goimports -l .` printed nothing, exit 0; `goimports -local fmtlab -l .` printed `internal/greet/greet.go`. With
`module lab.example/fmtlab`, `goimports -l .` listed the file and the diff moved the import into its own group (this
matches the doc).
**Suggested fix (line 80):** "**Check it:** `goimports -l .` prints nothing; for a module path with no dot in its first
element, add `-local <module path>`, because without it `goimports` left `fmtlab/internal/greet/words` in the
standard-library group and printed nothing (`go/best-practices/code-style-and-naming.md`, `GB-S4`)."

### F10 · `tooling-and-ci.md:92`; `static-analysis-and-linters.md:95, 103` · gap · confidence medium
**Claim:** on the same file where "standalone staticcheck 2026.2.2 reported SA4006 and SA4017", "golangci-lint reported
4 issues (`errcheck: 3`, `ineffassign: 1`)". Edge cases: "staticcheck said SA4006, golangci-lint said ineffassign |
Different linters overlap".
**What is true:** staticcheck is in golangci-lint's standard set and runs inside it. golangci-lint keeps one issue per
line by default (`issues.uniq-by-line: true`), so the SA4006 on the `err` line was hidden behind ineffassign's issue on
the same line. An SA4017 on its own line is still reported, as `staticcheck: 1`. The doc's "4 issues" with no
staticcheck issue cannot be reproduced on a file where staticcheck reports SA4017, unless that SA4017 shared a line
with another finding. The original file is not saved, so this could not be settled.
**Evidence:** golangci-lint.run/docs/configuration/file/: `uniq-by-line` default `true`. Re-run (file with the three
dropped errors, `err = os.Chmod(...)` overwritten, `strings.TrimSpace(path)` discarded): golangci-lint v2.15.0 default
config printed `5 issues: * errcheck: 3 * ineffassign: 1 * staticcheck: 1` (the SA4017); with `uniq-by-line: false`
it printed `6 issues ... * staticcheck: 2`, adding `lint.go:23:2: SA4006: this value of err is never used
(staticcheck)` on the ineffassign line. `golangci-lint linters` listed errcheck, govet, ineffassign, staticcheck and
unused as enabled (matches the doc).
**Suggested fix (static-analysis line 103):** "| Same problem, different tools | staticcheck said SA4006, and
golangci-lint showed only ineffassign on that line ✅[^lab] | golangci-lint also runs staticcheck, but by default
(`issues.uniq-by-line: true`) it keeps one issue per line ✅[^golangci-config] |". Re-run the original lab file for
lines 92 and 95, then either give the staticcheck count golangci-lint printed or say why SA4017 was absent.

### F11 · `package-and-api-design.md:90-91` · gap · confidence medium
**Claim:** "add `_ [0]func()` (or a named `doNotCompare` type) from version 1"; "the zero-length `[0]func()` field takes
no space ✅[^blog-compat]".
**What is true:** it takes no space when it is not the last field. As the last field, the gc compiler pads the struct
so that a pointer to the zero-size field does not point past the object. The blog's own example puts the field first.
**Evidence:** re-run (amd64): `unsafe.Sizeof` gave `Plain 16 First 16 Last 24` for `struct{X, Y int}`,
`struct{_ [0]func(); X, Y int}` and `struct{X, Y int; _ [0]func()}`. go.dev/blog/module-compatibility: "the zero-length
array takes up no space", with the field declared first in its example.
**Suggested fix (line 90):** "…for a struct you want free to grow, add `_ [0]func()` (or a named `doNotCompare` type) as
its first field from version 1; as the last field it adds padding (16 to 24 bytes for `struct{X, Y int}` on amd64)."

### F12 · `testing.md:80` · gap · confidence medium
**Claim:** "`DeepEqual` false (the round trip drops the monotonic reading)".
**What is true:** the monotonic reading is only one of the differences. The JSON round trip also turns the `Local`
location of `time.Now()` into `UTC` (a different `*Location`). Stripping the monotonic reading alone leaves `DeepEqual`
false, so a reader who "fixes" the test with `Round(0)` still fails.
**Evidence:** re-run (container time zone UTC): `json round trip: DeepEqual=false cmp.Equal=true time.Equal=true`,
`loc before=Local after=UTC`, `after Round(0) (no monotonic): DeepEqual(o3,o2)=false`, `after Round(0).UTC():
DeepEqual(o4,o2)=true`.
**Suggested fix:** "…`DeepEqual` false (the round trip drops the monotonic reading and turns the `Local` location into
`UTC`; removing only the monotonic reading with `Round(0)` still gave false)…"

### F13 · `tooling-and-ci.md:126-128` · gap · confidence medium
**Claim:** "a CI matrix such as `GOOS=linux`, `GOOS=windows`, `GOOS=darwin` for `go vet ./...` and the linters".
**What is true:** when one runner sets a foreign `GOOS`, cgo is off by default (cross-compiling), so every file that
imports `"C"` is excluded from analysis for that target. Code that needs cgo is linted only on a native runner, or with
`CGO_ENABLED=1` and a C toolchain for the target.
**Evidence:** re-run with `a.go` and `b_cgo.go` (`import "C"`): native `GoFiles=[a.go] CgoFiles=[b_cgo.go]
Ignored=[]`; with `GOOS=windows`, `GoFiles=[a.go] CgoFiles=[] Ignored=[b_cgo.go]`, and `GOOS=windows go env CGO_ENABLED`
printed `0`.
**Suggested fix:** append to line 126: "Files that `import "C"` are skipped in a cross-`GOOS` run, because cgo is off by
default when cross-compiling; lint them on a runner of that operating system."

### F14 · `tooling-and-ci.md:135` (also `:16`, `:57`) · nit · confidence high
**Claim:** "the linker's `-s` omits the symbol table and debug information and `-w` omits the DWARF symbol table
✅[^link-doc]". The doc recommends `-s -w`.
**What is true:** in Go 1.27.4, `-s` implies `-w`, so `-s` alone gives the same binary.
**Evidence:** pkg.go.dev/cmd/link (go1.27.4) and `go doc cmd/link`: "-s Omit the symbol table and debug information.
Implies the -w flag, which can be negated with -w=0." Re-run (amd64): plain 2,342,326 bytes, `-s` 1,511,584,
`-s -w` 1,511,584; zero `.debug_` sections in both.
**Suggested fix (line 135):** "…the linker's `-s` omits the symbol table and debug information and implies `-w`, which
omits the DWARF symbol table, so `-ldflags=-s` alone gives the same binary ✅[^link-doc]."

### F15 · `tooling-and-ci.md:58, 143` · nit · confidence medium
**Claim:** "a pure-Go program is already static".
**What is true:** that holds on Linux, which the lab used. On macOS, Go programs always link `libSystem.dylib`. The
doc also omits the build tags that keep a binary static with cgo on.
**Evidence:** go.dev/doc/go1.11: "On macOS and iOS, the runtime now uses libSystem.dylib instead of calling the kernel
directly." Re-run: with cgo on, `go build -tags netgo,osusergo` of the `net` program gave `not a dynamic executable`,
while the plain build linked `libc.so.6`; `os/user` alone also linked `libc.so.6` (matches the doc).
**Suggested fix (line 58):** "…must run without libc; on Linux a pure-Go program is already static, and
`-tags netgo,osusergo` also gives a static binary with cgo on".

### F16 · `testing.md:88-93` · nit · confidence high
**Claim:** the Prefer snippet `if *update { os.WriteFile(path, []byte(got), 0o644) }` / `want, _ := os.ReadFile(path)`.
**What is true:** the snippet drops both errors, which conflicts with GB-L3 and error-handling GB-E1 (errcheck flags
the bare `os.WriteFile`). It also conflicts with the doc's own evidence: the message `open testdata/TestRender.golden:
no such file or directory` can only appear when the `ReadFile` error is checked. With the snippet as written, a missing
golden file gives an empty `want` and a confusing diff instead.
**Evidence:** re-run of a version that checks both errors: the first run failed with `render_test.go:22: open
testdata/TestRender.golden: no such file or directory`; the `-update` and `%3d`→`%4d` outputs matched the doc exactly
(`-"BOOK-1     2\nPEN-22    10\n"` / `+"BOOK-1      2\nPEN-22     10\n"`).
**Suggested fix:** replace lines 91-92 with
`if *update { if err := os.WriteFile(path, []byte(got), 0o644); err != nil { t.Fatal(err) } }` and
`want, err := os.ReadFile(path); if err != nil { t.Fatal(err) }`.

### F17 · `testing.md:69` · nit · confidence medium
**Claim:** "**Check it:** every function that takes `*testing.T` and calls `Error`/`Fatal` starts with `t.Helper()`."
**What is true:** read literally, this includes every `TestXxx` function, which must not be marked as a helper.
**Suggested fix:** "**Check it:** every helper (any function other than a `TestXxx` function or a `t.Run` body) that
takes `*testing.T` and calls `Error`/`Fatal` starts with `t.Helper()`."

### F18 · `static-analysis-and-linters.md:44` · nit · confidence high
**Claim:** "Because analysis runs one package at a time, facts must be serializable so they can travel between
processes and the build cache ✅[^unitchecker-pkg]."
**What is true:** the "must be serializable" statement is in the `analysis` package doc, not in `unitchecker`'s.
`unitchecker` documents only the mechanism: facts are written with the export data to a file that the importing units
read.
**Evidence:** pkg.go.dev/golang.org/x/tools/go/analysis@v0.53.0: the driver "is responsible for propagating facts from
one package to another, possibly across address spaces. Consequently, Facts must be serializable." The unitchecker
overview does not say this; its `Config` doc describes `VetxOutput` and `PackageVetx` files holding "export data and
facts".
**Suggested fix:** "A driver may analyze each package in a separate process, so facts must be serializable
✅[^analysis-pkg]; `unitchecker` writes them, with the export data, to a file that the units importing the package read
✅[^unitchecker-pkg]."

### F19 · `static-analysis-and-linters.md:50-52` · nit (KB-8) · confidence medium
**Claim:** the table repeats the 35 vet analyzer names, the 11 `go test` analyzers and the `go fix` fixer names.
**What is true:** `go/tooling/go-command-and-build-reference.md` already holds the same lists: the vet table (lines
102-122), the `go test` subset (line 150) and the fixer table (lines 124-139). The lists match each other and the re-run.
**Suggested fix:** keep the counts and link the lists: "| `go vet` | 35 analyzers (list and one-line purpose:
`go/tooling/go-command-and-build-reference.md`) | `go tool vet help` ✅[^lab] |", and the same for `go test` (11) and
`go fix` (26).

### F20 · `tooling/index.md:18` · nit · confidence high
**Claim:** "the 35 vet analyzers and 26 fix modernizers of Go 1.27.4" (line kept from main; the new row on line 19 says
"26 `go fix` fixers").
**What is true:** not all 26 are modernizers. `buildtag`, `hostport` and `plusbuild` are checks and clean-ups, and
`inline` is the source-level inliner. `static-analysis-and-linters.md:52` calls them "26 analyzers, mostly modernizers".
**Evidence:** re-run `go tool fix help`: `any atomictypes buildtag embedlit errorsastype forvar hostport inline mapsloop
minmax newexpr omitzero plusbuild rangeint reflecttypefor slicesbackward slicescontains slicessort stditerators
stringsbuilder stringscut stringscutprefix stringsseq testingcontext unsafefuncs waitgroupgo` (26).
**Suggested fix:** "…the 35 vet analyzers and the 26 `go fix` fixers (mostly modernizers) of Go 1.27.4".

### F21 · References `[^lab]` in all four docs (`package-and-api-design.md:150`, `testing.md:149`, `tooling-and-ci.md:168`, `static-analysis-and-linters.md:125`) · nit · confidence low (on the cause)
**Claim:** "`golang:1.27.4`, digest `sha256:205c7636d74e…`".
**What is true:** on 2026-12-02 the tag resolves to other digests, so a reader cannot pull the cited image by tag. The
tag was most likely republished. The cited value matches none of the index digest, the arm64 manifest or the arm64
config digest.
**Evidence:** `docker buildx imagetools inspect golang:1.27.4`: index `sha256:6c84d962396d…`, linux/arm64/v8 manifest
`sha256:5bd30d78fe77…`, arm64 config `sha256:9bbd1b0ecc87…`; linux/amd64 manifest created `2026-11-24T06:14:40Z`.
**Suggested fix:** give the full digest of the image the lab ran on, labelled as index or platform digest, for example
"`golang:1.27.4` (index `sha256:<full digest>` as pulled on <date>; the tag is republished, so pull by digest to
reproduce)". The same line in `go/lab-setup.md` is outside every review group.

## Cross-items

- **go-perf-errors-style**, `knowledge/go/best-practices/error-handling.md:66` · gap · confidence high.
  **Claim:** "errcheck reports every call whose returned error is neither assigned nor explicitly discarded with `_`
  ✅[^errcheck]". **What is true:** errcheck v1.30.0 skips a built-in list of standard-library calls by default, for
  example `fmt.Print*`, `(*bytes.Buffer).Write*`, `(*strings.Builder).Write*` and `fmt.Fprint*` to `os.Stdout` or
  `os.Stderr`, unless `-excludeonly` is passed. **Evidence:** errcheck README at v1.30.0, line 7: "For all callables that
  are not in the excluded list, all returned errors must be checked"; line 95: "By default, the exclude list is combined
  with an internal list for functions in the Go standard library that have an error return type but are EXTREMELY
  unlikely to return an error." `errcheck/excludes.go` `DefaultExcludedSymbols` lists `"fmt.Println"` and
  `"(*bytes.Buffer).Write"`. Re-run in `golang:1.27.4` on a function calling `fmt.Println`, `bytes.Buffer.WriteString`,
  `strings.Builder.WriteString`, `fmt.Fprintln(os.Stderr, …)` and `os.Remove`: errcheck reported only
  `ec.go:17:11: os.Remove("/tmp/none")`. **Suggested fix:** "**Why:** errcheck reports calls whose returned error is
  neither assigned nor explicitly discarded with `_`, except a built-in list of standard-library calls that almost
  never fail, such as `fmt.Println` and `bytes.Buffer` writes (`-excludeonly` turns that list off) ✅[^errcheck];
  staticcheck SA4006 …" (rest of the sentence unchanged).

## Checked and correct

### `package-and-api-design.md` (26 ✅ claims; the count matches the markers)
- Lab `apilab/run.sh`, `golang:1.27.4` digest above. Matches:
  - GB-A2 error text: `cannot use memStore{} (value of map type memStore) as lib.Store value in variable declaration:
    memStore does not implement lib.Store (missing method Delete)`.
  - GB-A3: `invalid operation: a == b (struct containing []string cannot be compared)`.
  - GB-A4: `*emb.Cache [Lock TryLock Unlock]`, `*emb.SafeCache [Get]`; staticcheck `field m is unused (U1000)` and
    nothing about the lock.
  - GB-A5: `WithRetries(0)` → 0, `Config{Retries: 0}` → 3, `AllocsPerRun` 1 and 1. Also 1 with the constructor not
    inlined; 3 only when the options were kept in a heap slice.
  - Nil map: `panic: assignment to entry in nil map`. `new(0)` compiles and runs in Go 1.27.4.
- Sources:
  - Blog "Keeping Your Modules Compatible", Jean Barkhuysen and Jonathan Amsterdam, 7 July 2020: the title, authors and
    year match; it backs the `io.Reader`/`Seek` example, "prefer to return concrete types", non-comparable fields,
    `doNotCompare` and the map-key cost.
  - Google Go Style Decisions: "The consumer of the interface should define it", "includes only the methods they
    actually use", and the producer may export "a common protocol".
  - go.dev/doc/comment: the `Deprecated:` wording matches.
  - staticcheck checks page: the SA1019 title matches.
  - go1.26 notes: `new(expr)`.
- "Already covered elsewhere" targets all exist and cover the named practice. `declarations-types-and-constants.md:115`
  has the iota-start-at-1 rule; `toolchain-and-compatibility.md:156` has keyed literals.

### `testing.md` (26 ✅)
- Lab `testlab/run.sh`. Matches:
  - GB-T1: line moved from the helper (`helper_test.go:7`) to the caller (`:19` in the rebuild).
  - GB-T2: nil vs empty `false/false/true`; JSON round trip `DeepEqual=false cmp.Equal=true time.Equal=true`;
    `cmp.Equal` panicked on unexported fields; `AllowUnexported` compared them. `cmp.Diff` showed `- … "pen"` /
    `+ … "pencil"` at field level.
  - GB-T3: `go list ./...` gave 7 packages without `testdata/notapkg`; `go vet ./...` passed; the first-run error, the
    `-update` run and the diff strings were identical to the doc.
  - GB-T4: `go help testflag` wording matches. testing.go (Go 1.27.4, lines 2583-2588) seeds `math/rand` and prints
    `-test.shuffle N`. With `TestRegister` first in file order, seeds 1-6 fail on exactly `[2 4]` (computed with the
    same `rand.New(rand.NewSource(n)).Shuffle`), consistent with the doc.
  - GB-T5: 2 files written, `go tool covdata percent`/`func` work, coverage rose to 100.0% after the second run, and
    `warning: GOCOVERDIR not set, no coverage data emitted` matches (the percentages come from a different program, so
    they are not comparable).
  - GB-T6: `short header` under `OneByteReader` and `HalfReader`, `nil` under `strings.Reader`, `disk on fire` with
    `errors.Is` true, `TestReader` passed.
  - GB-T7: SKIP under `-short`. Timing 0.005 s vs 0.305 s: not compared (shared machine, x86-64).
- Sources: `testing` Helper and Short wording; iotest wording, with ErrReader and TestReader added in go1.16; io.Reader
  "up to len(p) bytes"; build-cover "Beginning in Go 1.20"; go-cmp v0.7.0 Equal-method and unexported-field rules; go1.17
  `-shuffle`; `go help packages` testdata rule.

### `tooling-and-ci.md` (37 ✅)
- Lab `cilab/run.sh`. Matches:
  - GB-L1: usual gate exit 0 on a parse error, also under `bash -e` and `pipefail`; the fixed form exits 2; both fail on
    an unformatted file.
  - GB-L2 (dotted path): moved to its own group.
  - GB-L3: `go vet` silent; errcheck the three, plus `_ = os.Remove(tmp)` with `-blank`; staticcheck SA4006 and
    SA4017; golangci standard set = errcheck, govet, ineffassign, staticcheck, unused.
  - GB-L4: `exec: "stringer": executable file not found in $PATH`; `go get -tool` wrote `tool
    golang.org/x/tools/cmd/stringer` and x/tools v0.53.0; `//go:generate go tool stringer` worked.
  - GB-L5: exactly two `github.com/google/go-cmp v0.6.0` lines, exit 1, then exit 0 after tidy.
  - GB-L7: `IgnoredGoFiles` `[only_windows.go]`.
  - GB-L8: build path found once without `-trimpath` and 0 times with it; `go version -m` showed `-trimpath=true`,
    `CGO_ENABLED=1`, `vcs=git`, `vcs.revision`, `vcs.modified=true` and a `+dirty` module version; `version: v1.4.0`;
    `go tool nm` printed `no symbols`. Sizes not compared (arm64 vs amd64). Direction matches: 2,342,326 → 1,511,584
    bytes (35%) here, against the doc's 34%. The doc's arithmetic (796,300, 34%) is correct.
  - GB-L9: plain `not a dynamic executable`, `net` and `os/user` link `libc.so.6`, `CGO_ENABLED=0` static.
- Sources: go1.23 `tidy -diff`, go1.24 tool directive and `-tool`, cmd/link `-X`, goimports overview,
  golangci-lint `version: "2"` and `linters.default` values, unitchecker overview.

### `static-analysis-and-linters.md` (39 ✅)
- Lab `salab/run.sh` (an 85-line `isnotexist` analyzer on x/tools v0.53.0). Every worked-example step matches:
  - analysistest `ok`; `true`/`false` from `go run`; `go vet` silent, exit 0.
  - singlechecker: 4 findings, exit 3; `-test=false` 3; `GOOS=windows` 5.
  - `go vet -vettool`: 4, exit 1, and 5 with `GOOS=windows`; `-json` carried `suggested_fixes` (import edit plus
    rewrite).
  - `go fix -fixtool -diff`: diffs for `main.go` and `main_test.go` only, exit 1; `go vet -fix -diff` also left
    `gen.go` alone.
- Lists: `go tool vet help` gives the same 35 names; `go help test` the same 11; `go tool fix help` 26 names including
  `inline`.
- Generated files: the `go help generate` pattern `^// Code generated .* DO NOT EDIT\.$` matches. x/tools v0.53.0
  `internal/analysis/driverutil/fix.go` lines 167-175: "Skip a fix if any of its edits touch a generated file".
- Suppressions: `//lint:ignore` without a reason gave `malformed linter directive; missing the required reason field?`
  and did not suppress.
- Sources:
  - go1.26 "builds atop the exact same Go analysis framework as `go vet`".
  - go1.27 `stdversion` in `go test` and the four new modernizers.
  - staticcheck default `checks` list, the line-based ignore wording and the category names.
  - golangci `//nolint:all`.
  - analysis, singlechecker and analysistest package docs at v0.53.0.

### `tooling/index.md`
- Front matter and the Docs row for the new doc match its type and status (concept, verified). Both References URLs
  return 200; the Related folders exist.

## Not checked

- The original lab files are not in the PR, so the labs were rebuilt from the docs' descriptions. Values tied to the
  authors' exact sources could not be compared one to one: helper line 25, `classify` 75.0%, the parse-error text
  `expected ')', found '{'`, the 100-line analyzer, and the file behind golangci-lint's "4 issues" (F10).
- Timing values (`0.001s`/`0.306s`, `0.30 s`): not compared (shared machine, x86-64). Binary sizes: arm64 in the docs
  vs amd64 here, so direction only.
- The doc's image digest `sha256:205c7636d74e…` is no longer what the tag resolves to (F21), so the run is on the
  current tag. The arm64 platform was not run.
- "Across module boundaries the same changes break the same way" (package-and-api-design line 21): the cross-module
  build break was not re-run; only the same-module break was.
- Only the Interfaces section of the Google style decisions page was read (WebFetch read the first 100,000 of 123,677
  characters). go-cmp Diff output is documented as unstable, so its exact layout was not compared.
- Containers and volumes created for this review (`kbrevw-go-api-test-tooling-lab`, `kbrevw-goapi-gocache`,
  `kbrevw-goapi-gomod`) were removed at the end.
