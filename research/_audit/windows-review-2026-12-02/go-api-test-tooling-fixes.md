# Fixes: go-api-test-tooling (PR #51, worktree `D:\Company\ak-wt\pr51-go`), Windows fix pass, 2026-12-02

Re-runs for this pass: `golang:1.27.4` (index `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`,
linux/amd64 manifest `sha256:e65b9442d27a8cbb2fde9128832d75154664528d8ab6b5b6e951800d613cc12a`), Windows 11 x64 host,
Docker linux/amd64, Intel i7-10750H. Probe script and output:
`D:\Company\labs-windows\review\work-go-api-test-tooling\fixlab\run.sh` / `out.txt`; the review's `testlab` and `cilab`
scripts were re-run from copies in the same folder (`fixlab\testlab-out.txt`, `fixlab\cilab-out.txt`). Every re-run
reproduced the review's evidence. Containers `kbrevw-go-api-test-tooling-fix*` ran with `--rm`; none are left.
Sources re-opened: go.dev/doc/go1.27 (duplicate require blocks), Google Go Style Decisions (Interfaces paragraph),
go.dev/blog/module-compatibility (`[0]func()` declared first), pkg.go.dev unitchecker@v0.53.0 (no "serializable"),
golangci-lint configuration file page (`uniq-by-line`, "Default: true"); source read in the module cache: staticcheck
v0.8.2 `sa1019.go`, x/tools v0.53.0 `internal/imports/fix.go` and `go/analysis/doc.go`, Go 1.27.4 `reflect/deepequal.go`.

## Applied
- F1 → `package-and-api-design.md:134, 136` → Evidence keeps the first lab's result, then says the module path decides,
  not the module boundary: dotted `lab.example/apilab` reported SA1019; dot-less `apilab` reported nothing, also from a
  second module; source explains the skips. Check it: run SA1019 on packages that use the deprecated one, in any module.
  New refs `[^rerun]`, `[^sa1019-src]` (dominikh/go-tools v0.8.2, Rank 1).
- F2 → `package-and-api-design.md:109` → "`go doc` lists promoted methods" replaced: it shows the embedded field but no
  promoted methods, and `go doc ./emb Cache.Lock` fails; the `reflect` listing shows them ✅[^rerun].
- F6 → `package-and-api-design.md:72, 140` → Exceptions add the guide's encapsulation case (`error`; command, chaining,
  factory, strategy patterns; the rule is an "adage") ✅[^google-decisions] and the unexported-type-behind-constructor
  case (link to `interfaces.md`). Takeaway qualified the same way.
- F11 → `package-and-api-design.md:90` → `_ [0]func()` "as its first field"; as the last field `struct{X, Y int}` grew
  16 → 24 bytes on amd64 ✅[^rerun]. Line 91 (blog: "takes up no space") kept.
- F3 → `testing.md:79` → "compares fields byte by byte" replaced with the kind rules (pointers by pointee, numbers with
  `==`, `NaN` not equal to itself) ✅[^reflect-pkg] (new ref, pkg.go.dev/reflect#DeepEqual, Rank 1).
- F12 → `testing.md:80` → round trip also turns `Local` into `UTC`; `Round(0)` alone still false, `Round(0).UTC()`
  true ✅[^rerun].
- F16 → `testing.md:88-99` → golden snippet now checks the `WriteFile` and `ReadFile` errors with `t.Fatal`.
- F17 → `testing.md:69` → Check it limited to helpers (not `TestXxx` functions or `t.Run` bodies).
- F4 → `testing.md:119, 125` → `$ mkdir -p covdata` added to the Prefer block; Evidence adds the missing-directory
  error, nothing written, exit 0 ✅[^rerun].
- F9 → `tooling-and-ci.md:80, 157` → Check it adds `-local <module path>` for dot-less module paths (rerun: `fmtlab`
  printed nothing without it, listed the file with it) ✅[^rerun], linking `GB-S4`; takeaway now gates with
  `goimports -local <module path> -l`.
- X1 (cross-item, checked: x/tools v0.53.0 `importToGroup`, and re-run with `errgroup` + module import in one block) →
  `tooling-and-ci.md:51, 78` → "its own group" replaced: the module import left the standard-library group ✅[^lab]
  for the third-party group ✅[^rerun] ✅[^imports-src]; only `-local` gives the module its own group. New ref
  `[^imports-src]` (github.com/golang/tools v0.53.0, Rank 1).
- F5 → `static-analysis-and-linters.md:16` → TL;DR: golangci-lint (through errcheck) and errcheck found the three
  dropped errors; staticcheck alone did not ✅[^lab].
- F10 → `tooling-and-ci.md:92`, `static-analysis-and-linters.md:97, 105` → original "4 issues" kept (first lab's file
  not saved, cannot be compared); added the rebuilt-file result (5 issues incl. `staticcheck: 1` for SA4017; SA4006 only
  with `uniq-by-line: false`) ✅[^rerun] and the reason, one issue per line by default ✅[^golangci-config]. Edge-case
  row now says golangci-lint showed only ineffassign on that line, and why.
- F7 → `tooling-and-ci.md:112` → duplicate-block removal needs `go 1.27`+ in `go.mod` ✅[^go127] (new ref, Rank 1);
  with `go 1.26.0`, empty diff, exit 0 ✅[^rerun]. `applies-to` gains "go line ≥ 1.27" for this.
- F8 → `tooling-and-ci.md:55, 118, 120, 122, 160` → gate adds `test -z "$(git status --porcelain)"`; `git diff`
  ignores untracked files ✅[^rerun]; Evidence adds the uncommitted `kind_string.go` case; Check it adds that case;
  takeaway reworded.
- F13 → `tooling-and-ci.md:126` → cross-`GOOS` runs skip `import "C"` files (cgo off when cross-compiling:
  `CGO_ENABLED=0`, `b_cgo.go` in `IgnoredGoFiles`) ✅[^rerun]; lint them on a native runner.
- F15 (nit, over-broad) → `tooling-and-ci.md:58` → "on Linux a pure-Go program is already static".
- F18 (nit, miscited) → `static-analysis-and-linters.md:44` → "facts must be serializable" now cites
  `[^analysis-pkg]` (doc.go: "Consequently, Facts must be serializable"); `unitchecker` cited only for writing facts
  with the export data to files. Both Backs lines updated.
- F20 (nit, wrong) → `tooling/index.md:18` → "26 fix modernizers" → "the 26 `go fix` fixers (mostly modernizers)".
- F21 (nit) → each doc's new `[^rerun]` entry gives the full index and amd64 digests and says the tag no longer
  resolves to the first lab's digest (pull by digest). The original `[^lab]` lines are unchanged: the first lab's
  full digest is unknown.
- Front matter and counts: `last-verified`/`last-updated` 2026-12-02 (index: `last-updated`); `applies-to` adds the
  linux/amd64 re-run. Verified counts: package-and-api-design 26 → 32, testing 26 → 29, tooling-and-ci 37 → 49,
  static-analysis-and-linters 39 → 43; ⚠️ 0 in all. `[^rerun]` placed after `[^lab]`; new Rank 1 refs keep rank order.

## Not applied
- F14 (nit) → the text ("`-s` omits the symbol table and debug information, `-w` the DWARF symbol table") matches
  cmd/link; recommending `-s -w` is not wrong (same binary as `-s`).
- F15, second half (`-tags netgo,osusergo` keeps a cgo build static) → scope: an extra alternative; the sentence is
  correct without it.
- F19 (nit, KB-8) → the lists are correct and match the re-run; the nit rule applies only to wrong, misleading or
  miscited text.
- F10, re-running the original lab file → not possible: the file is not saved; handled as above.
- New observation, not a finding, so not applied: `goimports -l` exits 0 even when it lists files (fix-pass re-run:
  `goimports -local fmtlab -l .` listed a file, exit 0), so the `GB-L2` Prefer line "`goimports … -l .` in CI" fails
  nothing by itself; a gate needs `test -z "$(goimports -l .)"`. Raise it in a next review.
- Related text outside my files: `go/tooling/go-command-and-build-reference.md:16` also says "the 26 `go fix`
  modernizers" (same issue as F20); its owner should apply it.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `PASS (5 warning(s))`; none of the five
warnings is in these files (KD-6 and DD-4 on unrelated docs).
