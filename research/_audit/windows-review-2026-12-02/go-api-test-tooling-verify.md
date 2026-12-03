# Verify: go-api-test-tooling fixes (PR #51, worktree `D:\Company\ak-wt\pr51-go`), 2026-12-02

Scope: only the lines the fixer changed (`git diff` of the five owned files: 67 added, 49 removed lines). No git state
changed.

Re-runs (independent of the fixer's script): `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`
(Go 1.27.4 linux/amd64), Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H; staticcheck 2026.2.2 (0.8.2),
goimports and stringer v0.53.0, errcheck v1.30.0, golangci-lint 2.15.0 (mod sum `h1:w94zf8HAYI7hm3164kwKsvZRuqXvY+YxeFoTbu1OLg8=`).
Scripts and output: `D:\Company\labs-windows\review\work-go-api-test-tooling\verifylab\run.sh` / `out.txt`, `run2.sh` /
`out2.txt`. Containers ran with `--rm`; the two cache volumes `kbrevw-goapi-verify-mod` and `-cache` were removed.

Sources re-opened today: dominikh/go-tools v0.8.2 `sa1019.go` (raw), go.dev/doc/go1.27, pkg.go.dev/reflect#DeepEqual,
golang/tools v0.53.0 `internal/imports/fix.go` (raw and module cache), Google Go Style Decisions (Interfaces),
golangci-lint Configuration File page, pkg.go.dev `go/analysis` and `unitchecker` @v0.53.0.

## Confirmed (no change needed)
- **F2** `package-and-api-design.md:109`: `go doc ./emb Cache` showed `sync.Mutex` and only the own method `Get`;
  `go doc -all` had 0 lines with `Lock`; `go doc ./emb Cache.Lock` → `doc: no method or field Cache.Lock …`, exit 1.
- **F11** `:90`: `unsafe.Sizeof` 16 / 16 / 24 (plain, `[0]func()` first, last).
- **F6** `:72` (except the wording fixed below): the guide says "There is an adage: Functions should take interfaces as
  arguments but return concrete types" and "Sometimes returning an interface is acceptable for encapsulation (e.g.,
  `error` interface)" plus command, chaining, factory and strategy. The unexported-type case points to
  `interfaces.md:134`, which says it; the doc already uses doc pointers without ✅ elsewhere (`GB-A4` Why).
- **F1** `:134, 136`: dotted module → `user/user.go:6:25: lab.example/apilab/depr.Old is deprecated: use New.  (SA1019)`,
  exit 1; dot-less `apilab` → nothing, exit 0; second module `example.com/other` via `go.work` → nothing, exit 0.
- **F3** `testing.md:79`: reflect docs quote pointer rule, "Other values - numbers, bools, strings, and channels … ==",
  and "a floating-point NaN value (not equal to itself …)".
- **F4** `:119, 125`: missing `covdata` → both `error: coverage … emit failed: output directory "covdata" inaccessible …`
  lines, exit 0, no directory created.
- **F16, F17** `:69, 88-99`: snippet is valid Go; fixer's re-run shows `render_test.go:22: open testdata/TestRender.golden`.
- **X1, F9** `tooling-and-ci.md:51, 78, 80`: `importToGroup` v0.53.0 = `-local` → 3, `appengine` → 2, dot in first
  element → 1, else 0. Re-run: one block came out `fmt os strings` / blank / `errgroup` + module import; with `-local`
  the module got a third group. `fmtlab`: `goimports -l .` empty, `-local fmtlab -l .` listed the file.
- **F10** `:92`, `static-analysis-and-linters.md:97, 105`: rebuilt lint file → `go vet` exit 0; errcheck 3; staticcheck
  SA4006 + SA4017; golangci-lint `5 issues: errcheck: 3, ineffassign: 1, staticcheck: 1`, exit 1; with
  `issues.uniq-by-line: false` 6 issues adding `lint.go:23:2: SA4006 … (staticcheck)` on the ineffassign line. Docs page
  and v2.15.0 `.golangci.reference.yml`: under `issues`, "Make issues output unique by line. Default: true". Original
  "4 issues" text kept (KB-13).
- **F7** `:112`: go1.27 notes: "For modules specifying `go 1.27` or later in their `go.mod` file, `go mod tidy` now
  automatically merges duplicate require blocks." Re-run: `go 1.27.4` diff merging the blocks, exit 1; `go 1.26.0` empty,
  exit 0.
- **F8** `:55, 118, 120, 122, 160`: `git diff exit=0`, `?? kind_string.go`, `test -z porcelain exit=1`. The new takeaway
  drops `git diff --exit-code`, but `git status --porcelain` also lists modified tracked files, so nothing is lost.
- **F13** `:126`: native `CGO_ENABLED=1`, `[a.go] [b_cgo.go] []`; `GOOS=windows` `0`, `[a.go] [] [b_cgo.go]`.
- **F15** `:58` "on Linux": correct narrowing; lab ran on Linux.
- **F5, F18** `static-analysis-and-linters.md:16, 44`: TL;DR matches the table; analysis doc: "possibly across address
  spaces. Consequently, Facts must be serializable."; unitchecker `VetxOutput`: "the export data and facts of this unit
  … for the analysis of its importers to read".
- **F20** `tooling/index.md:18`: matches `static-analysis-and-linters.md` ("26 fixers, mostly modernizers").
- **F21**: each `[^rerun]` has full index and amd64 digests; local `golang:1.27.4` resolves to `sha256:6c84d962…`.
- **Front matter**: `last-verified`/`last-updated` 2026-12-02; `applies-to` additions each have evidence; no new keys.
- **KB-2**: no personal names, handles or `C:\Users\<name>`/local paths in added lines (scan of `+` lines).
- **KB-13**: every removed phrase is kept in the new text or was the wrong part (`lists promoted methods`, "check from an
  importing module", "byte by byte", "its own group", the unqualified "already static", "26 fix modernizers").
- **New refs** `[^sa1019-src]`, `[^reflect-pkg]`, `[^go127]`, `[^imports-src]`: each URL says what its Backs line claims;
  Rank 1 order kept.

## Fixed
1. **Wording broader than the source** · `package-and-api-design.md:134`. "staticcheck skips only the declaring package
   and its test packages": `sa1019.go` v0.8.2 also skips a use inside a function that is itself deprecated (`if tfn !=
   nil { if _, ok := deprs.Objects[tfn]` … "functions that are deprecated may use deprecated symbols"); my re-run's
   `user2.Wrap` (deprecated, calls `depr.Old`) was not reported. New: "Of the packages that use a deprecated object,
   staticcheck skips only the declaring package and its test packages; it also skips a use inside a function that is
   itself deprecated. It treats an import path with no dot as standard library, …" `[^sa1019-src]` Backs line adds "uses
   inside deprecated functions". Count unchanged (32).
2. **Reason not in the source** · `package-and-api-design.md:72`. "which the same guide accepts, since it calls the rule
   an adage": the guide gives no such reason. Now "which the same guide accepts; it calls the rule an adage".
3. **Wording broader than the evidence** · `testing.md:80`. "the round trip … turns the `Local` location into `UTC`;
   `Round(0)` still gave false, `Round(0).UTC()` true" holds only when the local zone is UTC (the fixer's run was in a
   UTC container). Re-run with `TZ=Europe/Berlin`: JSON kept `+01:00`, location stayed `time.Local`, `Round(0)` alone
   true, `Round(0).UTC()` false. Clause now says "with the container's local time zone UTC, it also turned …", and adds
   the Berlin result ✅[^rerun]; `[^rerun]` gains item (3) with both outputs. Count 29 → 30.
4. **Gate that fails nothing** · `tooling-and-ci.md:157` (takeaway changed by the fix) and `:80`. "Gate … imports with
   `goimports -local <module path> -l`": `goimports -l` exits 0 when it lists files. Re-run: unsorted block → listed,
   exit 0; `test -z "$(…)"` exit 1; syntax error → exit 2 but `test -z "$(…)"` exit 0; `out=$(… -l . 2>&1) && test -z
   "$out"` exit 1 on the unsorted block and 2 on the syntax error, 0 when clean. Check it now adds the gate sentence
   ✅[^rerun], the takeaway uses `out=$(goimports -local <module path> -l . 2>&1) && test -z "$out"`, and `[^rerun]` gains
   item (6). Count 49 → 50.

Counts after the fixes (✅ markers minus the one on the status line; ⚠️ only on the status line): package-and-api-design
32, testing 30, tooling-and-ci 50, static-analysis-and-linters 43; Unverified 0 in all.

## Notes, not fixed
- `static-analysis-and-linters.md:44`: the F18 rewrite dropped "and the build cache" from "travel between processes and
  the build cache". Its old citation (`unitchecker`) does not say it, so the removal is defensible, but the fixes report
  does not list it.
- `testing.md:69` (F17 Check it) excludes `TestXxx` functions and `t.Run` bodies but not fuzz targets
  (`f.Fuzz(func(t *testing.T, …))`), which also take `*testing.T`; not re-run, left for the next review.
- `tooling-and-ci.md:76` `GB-L2` Prefer (unchanged line) still shows a bare `goimports … -l .` "in CI"; the Check it now
  gives the gate form. `go/tooling/go-command-and-build-reference.md:16` "26 `go fix` modernizers" is outside this group.
- A PostToolUse Edit/Write hook printed "blocking error … No stderr output" after each edit; every edit applied
  (validator and marker recount read the edited files).

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` (worktree root): "knowledge validate: 696
docs, 66 deep dives, 187 indexes (legacy docs skipped) — 2026-12-02 … PASS (5 warning(s))"; the five warnings (KD-6
`ai-agents/graph-engineering-study-guide.md`, four DD-4 in `documentation/` and `software-design/`) are outside the owned
files.
