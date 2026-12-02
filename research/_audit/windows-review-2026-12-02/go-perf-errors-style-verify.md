# Verify: go-perf-errors-style (PR #51, worktree `D:\Company\ak-wt\pr51-go`), 2026-12-02

Scope: only the lines the fix pass changed in `knowledge/go/best-practices/performance-and-memory.md`,
`error-handling.md` and `code-style-and-naming.md` (`git diff`: 53 added lines against 44 removed). No git command
that changes state was run.

Result: 19 of the 21 applied fixes held as written. In 2 places the new text was wrong or broader than the evidence.
I fixed both in `performance-and-memory.md`. The validator passes and the counts match.

## How it was checked
- Image `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`,
  `go version go1.27.4 linux/amd64`). The re-runs used `--network none`, and the containers were named
  `kbverify-gpes-*` and removed afterwards.
- One container had network access, to download errcheck v1.30.0 (`h1:ZIxNDAfAd4la…`, the same sum as the review),
  x/tools v0.53.0, revive v1.17.1 and staticcheck v0.8.2 into a temporary volume. The volume was removed afterwards.
- The re-run programs and their files are in the scratchpad. The doc cites none of them.
- Every new URL returned HTTP 200. The two revive URLs redirect from `mgechev/revive` to `revive-lint/revive`.

## Fixes confirmed
| Fix | Line(s) | Checked against | Verdict |
|---|---|---|---|
| S1 dotted path is not its own group | code-style :93, ref :135 | `fix.go:41-65` at v0.53.0 (`importToGroup`: `-local` → 3, `appengine` → 2, dot in first element → 1). Re-run: `goimports` put `lab.example/fmtlab/internal/greet/words` with `golang.org/x/sync/errgroup` in one group; with `-local lab.example/fmtlab` it got its own group | holds |
| S2 `early-return`, not in default set | code-style :117, refs :136-137 | `RULES_DESCRIPTIONS.md` v1.17.1 (`early-return`: `if cond {…} else {…; return}`; `indent-error-flow`: `if … { return } else {…}`). `config/config.go:20-44` `defaultRules` has `IndentErrorFlowRule`; `EarlyReturnRule` only in `allRules` (:80) | holds |
| S3 ST1012 is about error variables only | code-style :76, ref :133 | staticcheck v0.8.2 `stylecheck/`: 18 ST checks; ST1012 "Poorly chosen name for error variable"; none names error types (ST1003 covers initialisms and mixed caps) | holds |
| E1 `bufio.Writer` has no `Close` | errors :49, :98, ref :185 | `bufio.go` lists `Size … ReadFrom`, no `Close`. `go doc bufio.Writer`: "should call the Writer.Flush method to guarantee all data has been forwarded" | holds |
| E2 175 bytes | errors :48, :79 | Re-run printed the quoted chain, 175 bytes, `ErrNotExist=true`; one-fact chain 101 bytes; `wc -c` 175 / 101 | holds |
| E3 staticcheck only SA4006 | errors :47 | The doc's own lab note :67 (SA4006, SA4017; errcheck lists the three calls) | holds |
| E4 scoped takeaway | errors :172 | `go doc io.EOF` ("Read must return EOF itself"); `net/http/server.go:1960` `err != ErrAbortHandler` | holds |
| E5 errcheck exclude list, `-excludeonly` | errors :66, refs :190-191 | README v1.30.0 :7, :95-97 ("combined with an internal list … To disable the built-in exclude list, pass the `-excludeonly` flag"); `excludes.go` lists `(*bytes.Buffer).Write*` and `fmt.Println` | holds (see the first observation below) |
| E6 regexp text | errors :134 | Re-run: `error parsing regexp: missing closing ): `ord-(`` | holds |
| E7 `As` matching rule | errors :163, ref :183 | `go doc errors.As`: "concrete value is assignable to the value pointed to by target" | holds |
| E8 GB-O8 pointer | errors :120 | `services-and-operations.md:178` is `GB-O8` | holds |
| P1 `io.WriteString` | perf :51, :107, :110, ref :262 | `go doc io.WriteString`; `WriteString` methods exist on `*bytes.Buffer`, `*bufio.Writer`, `*os.File`, `*strings.Builder`. Re-run: write-only 1, `Write([]byte(s))` 1, StringWriter 0, `*bytes.Buffer` 0 | holds |
| P2 `switch string(b)` | perf :51, :108-110, ref :258 | `walk/switch.go:61-70` and `:675-691` (cases must be `ir.OLITERAL`). Re-run: constant cases 0, one variable case 1 | holds |
| P3 "no allocation difference" | perf :16, :245 | GB-P16 (same loop code), GB-P12 (0 in a function body) | holds |
| P4 MiB units | perf :16, :56-58, :180 | Lookup notes give 36,944 KiB = 36.1 MiB and 102,409 KiB = 100.0 MiB. Re-run: 1,000 × 100 KiB objects = 106,494,216 B = 101.6 MiB = 106.5 MB, so 101.7 is MiB. A map of 1,000,000 entries took 36,836 KiB = 36.0 MiB | holds |
| P5 map example compiles | perf :160 | read | holds |
| P8 50 allocations | perf :60, :202 | Re-run: 50 for each input, package-level 0 | holds |
| P9 averaged map sizes | perf :83 | Re-run, 3 repetitions: 36,967-36,973 B without the hint, 36,992-36,993 B with it. "About the same" holds; the exact figures vary by run (hash seed) | holds |
| P7 defer re-run | perf :59, :193, ref :252 | see Problem 1 | **wrong, fixed** |
| Bookkeeping | all three | Counts match the body: code-style 28, errors 38, perf 72 ✅, 0 ⚠️ each. last-* dates 2026-12-02. Rank 1 references. No new front-matter keys | holds, except Problem 2 |

## Problems found and fixed
1. **P7 re-run text was over-broad and gave a wrong conclusion** (`performance-and-memory.md:59`, `:193`, `:252` (4)).
   - **Claim:** "gave one allocation per deferred call … the extra allocation there is not explained".
   - **Re-run** (`testing.AllocsPerRun`, 1 and 10 iterations):
     - `defer func() { cnt++ }()` on a local: 2 and 11, the original numbers. `-m` printed `moved to heap: cnt` and `func literal escapes to heap`.
     - A closure that captures a pointer parameter: 1 and 10.
     - `defer c.Close()` on an `io.Closer`: 1 and 10.
     - A closure that captures nothing: 0 and 0, although `-d=defer` printed `heap-allocated defer`.
   - **Conclusion:** the closure and the variables it captures cause the allocations, not the deferred call itself.
   - **Fix:**
     - :193 keeps "The original loop is not saved" and adds the shapes listed above.
     - The :59 parenthetical now gives the three results.
     - `[^rerun]` item (4) lists all four shapes.
   - **Counts:** the ✅ count is unchanged.
2. **The `applies-to` note "(allocation counts only)" was inaccurate** (`performance-and-memory.md:6`). Re-run item (5) gives heap sizes, and item (4) now includes compiler output. Changed to "(allocations, heap sizes and compiler output; no times)".

Also added, with no ✅ change: in `[^rerun]` item (5), the second re-run's map sizes beside the fixer's.

## Observations (not changed)
- `error-handling.md:66`: the doc says "calls that almost never fail". The README says "documented to never return an error". The doc's wording claims less than the source and fits `fmt.Println`, which can fail.
- `performance-and-memory.md:56`: "(36,944 KiB)" is the delete-all figure. After `clear` the figure was 36,962 KiB, which is also 36.1 MiB. Correct as written.
- Both revive references use `github.com/mgechev/revive/...`, which redirects to `revive-lint/revive`. Both return HTTP 200.

## KB-13 and KB-2
- **KB-13:** every removed line has its correct content in the added line. The S1 lab observation remains as "looked like a group of its own only in a file with no other third-party import". The golangci-lint mention and "ST1012 in the default set" remain. The original 2/11, 56 and 36,768/31,656 B figures remain, with `[^lab]`. My edit keeps the fixer's "defer c.Close() 1 and 10" and "original loop is not saved".
- **KB-2:** the added lines contain no personal names, no user handles and no `C:\Users\...` paths. The machine string follows the fix brief.

## Validator
From the worktree root, `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` gave `PASS (5 warning(s))`. All 5 warnings are in other docs (KD-6 and DD-4); none is in these three files.
