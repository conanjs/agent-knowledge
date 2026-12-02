# Review: go-perf-errors-style (PR #51, branch kb/go-best-practices, worktree `D:\Company\ak-wt\pr51-go` @ 0e73a7a)

Files: `knowledge/go/best-practices/performance-and-memory.md`, `knowledge/go/best-practices/error-handling.md`,
`knowledge/go/best-practices/code-style-and-naming.md`. All paths below are relative to `knowledge/go/best-practices/`.

Lab: `golang:1.27.4`, RepoDigest `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`
(linux/amd64, `go version go1.27.4 linux/amd64`). Tools installed through the module proxy into a volume:
errcheck v1.30.0 (`h1:ZIxNDAfAd4larXHTceoZP/dYPAB90dHg1OYhA2sVh5k=`), staticcheck `2026.2.2 (0.8.2)`, revive `1.17.1`,
goimports from `golang.org/x/tools` v0.53.0 (`h1:T3bIVp3zjHG9/aEiFk6BXxFh5/Vcbk7JA5hRq1cG8IU=`). The lab scripts
behind the docs are not saved in the repository, so every lab below is a re-creation from the doc's prose, in
`D:\Company\labs-windows\review\work-go-perf-errors-style\` (`perf/`, `json/`, `json1/`, `errs/`, `style/`).
Containers ran with `--network none` except the tool install and `go mod tidy` runs.

## Findings (most severe first)

**S1** · `code-style-and-naming.md:93` (GB-S4 Exceptions) · error · confidence high
- **Claim:** "a module path with a dot in its first element: in the lab `goimports` gave `lab.example/fmtlab/internal/greet/words` its own group without `-local`".
- **What is true:** goimports has no idea which module is "own" unless `-local` is set. It puts every import whose first path element contains a dot in the third-party group. The dotted own-module import only looks like "its own group" when the file has no other third-party import; with one, both share a group. So a dotted module path is not an exception to the practice: it still needs `-local`.
- **Evidence:**
  - Source, `golang.org/x/tools@v0.53.0/internal/imports/fix.go:41-62` (`importToGroup`): `-local` prefix → group 3; `appengine` → 2; `firstComponent := strings.Split(importPath, "/")[0]; if strings.Contains(firstComponent, ".") { return 1, true }`.
  - Re-run, module `lab.example/fmtlab`, one import block `lab.example/fmtlab/internal/greet/words`, `golang.org/x/sync/errgroup`, `strings`, `fmt`, `os`; `goimports main.go` printed `"fmt" "os" "strings"` (blank line) `"golang.org/x/sync/errgroup"` and `"lab.example/fmtlab/internal/greet/words"` in ONE group.
- **Suggested fix (:93):** "**Exceptions:** none. A module path with a dot in its first element (`lab.example/fmtlab`) is not grouped on its own either: without `-local`, `goimports` puts it in the third-party group, next to `golang.org/x/sync/errgroup`."

**E1** · `error-handling.md:49` (GB-E3 catalog row) · error · confidence high
- **Claim:** "`defer zw.Close()` on a gzip, zip, `bufio` or file writer you produced output with".
- **What is true:** `bufio.Writer` has no `Close` method; its final-write error comes from `Flush`. Code written from this row for a `bufio.Writer` does not compile.
- **Evidence:** `grep -n "^func (b \*Writer)" /usr/local/go/src/bufio/bufio.go` in golang:1.27.4 lists `Size, Reset, Flush, Available, AvailableBuffer, Buffered, Write, WriteByte, WriteRune, WriteString, ReadFrom` and no `Close`. `compress/gzip` (`gzip.go:236`) and `archive/zip` (`writer.go:82`) do have `Close`.
- **Suggested fix (:49, Situation cell):** "`defer zw.Close()` on a gzip, zip or file writer you produced output with, or a dropped `Flush` error on a `bufio.Writer`".

**E2** · `error-handling.md:48` and `:79` (GB-E2) · error · confidence high
- **Claim:** "Repetitive chain 182 bytes with the path three times"; ":79 … `failed to start server: … no such file or directory` (182 bytes, the path three times)".
- **What is true:** the quoted chain is 175 bytes. The second chain (101 bytes) is right.
- **Evidence:** re-run of the three wrapping layers printed the identical string `failed to start server: failed to load settings from /etc/app/settings.json: failed to read file /etc/app/settings.json: open /etc/app/settings.json: no such file or directory (175 bytes, ErrNotExist=true)`. PowerShell `'<the doc's quoted string>'.Length` → `175`; the one-fact chain → `101`.
- **Suggested fix:** ":48 Repetitive chain 175 bytes with the path three times; one fact per layer 101 bytes; both still matched `fs.ErrNotExist` ✅[^lab]"; ":79 … no such file or directory` (175 bytes, the path three times)".

**P1** · `performance-and-memory.md:51`, `:107`, `:110` (GB-P4) · gap · confidence high
- **Claim:** ":107 **Prefer:** … `io.WriteString(w, s)` over `w.Write([]byte(s))`"; ":110 … `io.WriteString` 0; … `w.Write([]byte(s))` through an `io.Writer` 1".
- **What is true:** `io.WriteString` avoids the copy only when `w` implements `io.StringWriter`. For any other writer it calls `w.Write([]byte(s))` itself and allocates exactly as much.
- **Evidence:**
  - https://pkg.go.dev/io@go1.27.4, `WriteString`: "If w implements StringWriter, StringWriter.WriteString is invoked directly. Otherwise, Writer.Write is called exactly once."
  - Re-run (`perf/p4b_test.go`, writer hidden behind a `//go:noinline` function, 100-byte string): `io.WriteString` into a writer with only `Write`: 1 alloc; `pw.Write([]byte(s))`: 1; `io.WriteString` into a writer with `WriteString`: 0; into `*bytes.Buffer`: 0.
- **Suggested fix (:107):** "**Prefer:** `bytes.Contains(b, sep)` over `strings.Contains(string(b), sep)`; `io.WriteString(w, s)` over `w.Write([]byte(s))` when `w` may implement `io.StringWriter` (`*bytes.Buffer`, `*bufio.Writer`, `*os.File`, `*strings.Builder`): for any other writer `io.WriteString` calls `w.Write([]byte(s))` and allocates the same." In :110 replace "`io.WriteString` 0" with "`io.WriteString` 0 into a writer with a `WriteString` method, 1 into one without".

**P2** · `performance-and-memory.md:51`, `:108`, `:110` (GB-P4) · gap · confidence high
- **Claim:** "keep … `switch string(b)` … as they are"; ":110 comparisons and `switch` 0 at 100 bytes".
- **What is true:** the compiler aliases the byte slice for `switch string(b)` only when every case expression is a constant. With one non-constant case, the conversion is a normal copy and allocates above 32 bytes.
- **Evidence:**
  - Source, `cmd/compile/internal/walk/switch.go:61-68` and `:675-689` (go1.27.4 image): "Given "switch string(byteslice)", with all cases being side-effect free, use a zero-cost alias"; `allCaseExprsAreSideEffectFree` returns false unless every case is `ir.OLITERAL` ("Restricting to constants is simple").
  - Re-run, 100-byte `b`: `switch string(b) { case "x": … case s100: … }` (s100 a variable) 1 alloc, 112 B; the same switch with only constant cases 0.
- **Suggested fix (:108):** "**Keep as they are:** `m[string(b)]`, `string(b) == "x"`, `string(b1) == string(b2)`, `switch string(b)` when every case is a constant, `for i, c := range []byte(s)`." Add to :110: "a `switch string(b)` with one non-constant case allocated 1 at 100 bytes".

**E3** · `error-handling.md:47` (GB-E1 catalog row) · gap · confidence high
- **Claim:** "errcheck and staticcheck named each line, `go vet` did not".
- **What is true:** staticcheck does not report dropped errors. It named only the overwritten `err` (SA4006) and the pointless call (SA4017); errcheck named the three dropped errors. The lookup note :67 and `tooling-and-ci.md:92` already say so; the row contradicts them.
- **Evidence:** re-run on `errs/e1` (same shapes as the doc): `staticcheck ./e1` → `this value of err is never used (SA4006)`, `ToUpper doesn't have side effects and its return value is ignored (SA4017)`, ST1005 lines; nothing for `defer f.Close()`, `Encode`, `Flush`. `errcheck ./e1` → `defer f.Close()`, `json.NewEncoder(w).Encode(r)`, `w.Flush()`, exit 1. `go vet ./e1` → no output, exit 0.
- **Suggested fix (:47, Evidence cell):** "Writing to `/dev/full` returned `nil` with the errors dropped and `no space left on device` when checked; errcheck named the three dropped errors, staticcheck only the overwritten `err` (SA4006), `go vet` nothing ✅[^lab]".

**E4** · `error-handling.md:172` (Takeaways) · gap · confidence medium
- **Claim:** "Never wrap `io.EOF`, `fs.SkipDir`, `fs.SkipAll` or `http.ErrAbortHandler`. [rule-candidate]"
- **What is true:** the rule the doc proves (GB-E4, Applies `library`) is about what a `Read` method and a `WalkDir` callback return, and about the panic value. The io contract binds `Read`. A rule-candidate saying "never wrap io.EOF" drops that scope, and would forbid ordinary wrapping such as `fmt.Errorf("read header: %w", err)` in a function that is not a `Read` method.
- **Evidence:** https://pkg.go.dev/io@go1.27.4, `EOF`: "(Read must return EOF itself, not an error wrapping EOF, because callers will test for EOF using ==.)" The doc's own row :50 limits the situation to "An `io.Reader` or `fs.WalkDirFunc`".
- **Suggested fix (:172):** "- Return `io.EOF` from `Read` methods and `fs.SkipDir` or `fs.SkipAll` from `WalkDir` callbacks unwrapped, and panic with `http.ErrAbortHandler` itself. [rule-candidate]"

**E5** · `error-handling.md:66` (GB-E1 Why) · gap · confidence high
- **Claim:** "errcheck reports every call whose returned error is neither assigned nor explicitly discarded with `_` ✅[^errcheck]".
- **What is true:** the README limits this to callables not on the excluded list, and errcheck has a built-in exclude list (all of `fmt.Print*`, `fmt.Fprint*` to a `*bytes.Buffer`, `*strings.Builder` or `os.Stderr`, the `Write*` methods of `bytes.Buffer` and `strings.Builder`, and others).
- **Evidence:** errcheck v1.30.0 `README.md` (module cache copy; URL returns 200): "For all callables that are not in the excluded list, all returned errors must be either assigned to a variable or explicitly discarded by being assigned to `_`." and "By default, the exclude list is combined with an internal list…". `errcheck/excludes.go` lines 15-52 list `(*bytes.Buffer).Write`, `fmt.Print`, `fmt.Fprintf(*strings.Builder)`, `(*strings.Builder).WriteString` and more.
- **Suggested fix (:66):** "**Why:** errcheck reports every call whose returned error is neither assigned nor explicitly discarded with `_`, except the functions on its built-in exclude list (such as `fmt.Println` and the `Write` methods of `bytes.Buffer` and `strings.Builder`) ✅[^errcheck]; staticcheck SA4006 reports a value assigned to a variable that is overwritten before it is read ✅[^staticcheck]."

**P3** · `performance-and-memory.md:16` and `:245` · gap · confidence medium
- **Claim:** ":16 Three popular rewrites gained nothing: … removing `defer` from ordinary functions …"; ":245 several popular rewrites (… removing `defer` …) gained nothing".
- **What is true:** for `defer`, the lab measured only allocations (0 with one `defer`). An open-coded `defer` still adds code to the function and a `deferreturn` exit path, so "gained nothing" is broader than the evidence. The other two rewrites are backed by identical code (GB-P16) and 0 allocations.
- **Evidence:** `go tool compile -S` in golang:1.27.4 (amd64) on a one-call function: `withDefer STEXT size=108` with `CALL runtime.deferreturn(SB)`, `withoutDefer STEXT size=45`. Run time was not compared (shared machine).
- **Suggested fix (:16):** "Three popular rewrites made no allocation difference: indexing instead of `range` by value when only fields are read (the same machine code), removing `defer` from ordinary functions (0 allocations either way; run time was not measured), and avoiding `[]byte`-to-`string` conversions that the compiler already optimizes ✅[^lab]." (:245) "several popular rewrites (indexing instead of `range`, removing `defer`, avoiding free conversions) saved no allocations."

**P4** · `performance-and-memory.md:16`, `:56`, `:57`, `:58`, `:180` · nit · confidence high
- **Claim:** "36.9 MB" (:16, :56) for the lookup note's "36,944 KiB"; "102 MB retained, 5 to 24 KB" (:57) for "102,409 KiB" and "5 KiB"/"24 KiB"; "92.6 to 101.7 MB … 10.3 MB" (:58, :180).
- **What is true:** the units are mixed. 36,944 KiB = 37.8 MB = 36.1 MiB; 102,409 KiB = 104.9 MB = 100.0 MiB. The GB-P11 figures are MiB: 1,000 objects of 100 KiB occupy 13 pages each (106,496 B), 106.5 MB = 101.6 MiB. GB-P1, P2 and P3 use decimal MB (41,680,220 B = 41.7 MB).
- **Evidence:** re-run `perf/p8_test.go`: GB-P11 "before" 106.5 MB (decimal), manual filter 95.9 MB, with zeroing 10.7 MB; GB-P9 full map 36,898 KiB; GB-P10 `b[:10]` 103,205 KiB (input 1,048,580 B, so 1 page larger than the doc's).
- **Suggested fix:** ":16 a map emptied by `delete` or `clear` kept all 36.1 MiB of its tables"; ":56 36,944 KiB (36.1 MiB) after deleting all or `clear`; 53 KiB after copying 1,000 survivors"; ":57 100 MiB retained, 5 to 24 KiB after cloning"; ":58 92.6 to 101.7 MiB retained by re-slicing, 10.3 MiB with zeroing"; ":180 the same numbers with MiB".

**P5** · `performance-and-memory.md:160-162` (GB-P9 Prefer) · nit · confidence high
- **Claim:** `next := make(map[K]V, len(keep))` followed by `if keep(k) { … }`.
- **What is true:** `keep` cannot be both a function (`keep(k)`) and something with a length (`len(keep)`); the block does not compile with any single declaration of `keep`.
- **Suggested fix:**
  ```go
  next := make(map[K]V) // or make(map[K]V, n) when the survivor count n is known
  for k, v := range m { if keep(k) { next[k] = v } }
  m = next
  ```

**P6** · `performance-and-memory.md:59` and `:192` (GB-P12) · nit · confidence high
- **Claim:** ":59 Move the body into a function so each `defer` is open-coded"; ":192 the compiler open-codes at most 8 defers per function … and a `defer` inside a loop cannot be open-coded".
- **What is true:** the 8-defer limit and the loop rule are right, and a loop `defer` disables open coding for every `defer` of that function. Moving the body into a function is necessary but not sufficient: open coding is also skipped when returns × defers exceeds 15, with `-N`, under race instrumentation, and with heap-allocated results.
- **Evidence:** go1.27.4 `cmd/compile/internal/walk/walk.go:279` `const maxOpenDefers = 8`; `walk/stmt.go:117` "this defer occurs in a loop, so open-coded defers cannot be used in this function"; `ssagen/ssa.go:396-431`: `base.Flag.N == 0 && …`, `if s.hasOpenDefers && s.instrumentEnterExit { … race detector … }`, `s.curfn.NumReturns*s.curfn.NumDefers > 15`.
- **Suggested fix (:192, append):** "a `defer` in a loop also stops open coding for every other `defer` in that function, and open coding is skipped as well when returns × defers exceeds 15, with `-gcflags=-N` or under `-race` (`cmd/compile/internal/ssagen/ssa.go`)."

**P7** · `performance-and-memory.md:59` and `:193` (GB-P12 Evidence) · nit · confidence medium
- **Claim:** "`defer` in a loop: 2 allocations for 1 iteration, 11 for 10".
- **What is true:** not reproduced. Three loop shapes gave exactly one allocation per deferred call. The direction (grows with iterations, 0 in a function body) holds. The original loop is not saved.
- **Evidence:** re-run `perf/p2_test.go`, `p4b_test.go` (`testing.AllocsPerRun`): `defer c.Close()` on a struct value 1 / 10; `defer func(){…}()` 1 / 10; `defer c.Close()` on an `io.Closer` 1 / 10; one `defer` in a function body 0. `-gcflags=-d=defer` printed `open-coded defer` and `heap-allocated defer` as the doc says.
- **Suggested fix (:193):** "a function with one `defer`: 0 allocations; a `defer` in a loop: about one allocation per deferred call (2 for 1 iteration and 11 for 10 in the original run, 1 and 10 in a re-run) ✅[^lab]."

**P8** · `performance-and-memory.md:60` and `:202` (GB-P13) · nit · confidence medium
- **Claim:** "56 allocations per call against 0".
- **What is true:** a re-run with the doc's pattern and inputs gave 50 per compile-and-match, not 56. The conclusion (0 against tens) holds.
- **Evidence:** `perf/p2_test.go` `TestP13`: package-level regexp 0 allocs; `regexp.MustCompile(`^order-\d+$`)` then `MatchString` on `"order-12345"` and `"bad id"` 50 per call; `regexp.MatchString(pattern, s)` 100 for the two strings (50 each).
- **Suggested fix (:202):** "0 allocations per call with a package-level regexp, 50 to 56 when compiling per call ✅[^lab]" (and "50 to 56" in :60).

**P9** · `performance-and-memory.md:83` (GB-P2) · nit · confidence medium
- **Claim:** "At 1,000 inserts the hint cut allocations from 22 to 6, but the live map was larger (36,768 B against 31,656 B)".
- **What is true:** allocations 22 → 6 reproduce. The size gap does not: averaged over 100 maps, the hinted map was 1 % larger, not 16 %. A single-map measurement is noisy (a first re-run gave 36,992 B against 35,512 B).
- **Evidence:** `perf/p2b_test.go`: 100 maps of 1,000 `int` entries held live, `HeapAlloc` after `runtime.GC()` / 100: without hint 36,662 B, with hint 37,043 B.
- **Suggested fix (:83):** "At 1,000 inserts the hint cut allocations from 22 to 6, and the live map was about the same size (37,043 B with the hint against 36,662 B without, averaged over 100 maps) ✅[^lab]."

**E6** · `error-handling.md:134` (GB-E6 Evidence) · nit · confidence high
- **Claim:** "`Compile` on the user pattern `ord-(` returned `missing closing ): ``ord-(```".
- **What is true:** the error text has a prefix: `error parsing regexp: missing closing ): `ord-(``.
- **Evidence:** re-run `errs/e6`: `Compile err: error parsing regexp: missing closing ): `ord-(``; `MustCompile` panicked with `regexp: Compile(`ord-(`): error parsing regexp: missing closing ): `ord-(`` and the built binary exited with status 2 (as the doc says).
- **Suggested fix (:134):** "`Compile` on the user pattern `ord-(` returned `error parsing regexp: missing closing ): ``ord-(```;"

**E7** · `error-handling.md:163` (GB-E8 Why) · nit · confidence medium
- **Claim:** "`As` matches the exact type in the chain".
- **What is true:** `As` matches an error whose concrete value is assignable to the target type, or one whose `As(any) bool` method says so. For an interface target that is any implementing type, not an exact type. The doc's conclusion (value and pointer forms do not match each other) is right.
- **Evidence:** https://pkg.go.dev/errors@go1.27.4: "An error matches target if the error's concrete value is assignable to the value pointed to by target". Re-run `errs/e8`: `*RangeError` vs target `RangeError` false; `RangeError` vs target `*RangeError` false.
- **Suggested fix (:163):** "`As` matches an error whose concrete value is assignable to the target's type, which for a struct or pointer target means the identical type, so a value-receiver type stored as a pointer (or the reverse) is missed."

**E8** · `error-handling.md:120` (GB-E5 Prefer code) · nit · confidence medium
- **Claim:** `metrics.Timeouts.Inc(); return err // maybe retry, see GB-O8`.
- **What is true:** `GB-O8` is an ID in another doc (`go/best-practices/services-and-operations.md:178`); this doc never says where it lives, so a reader of this doc alone cannot follow it (KB-7).
- **Suggested fix (:120):** `metrics.Timeouts.Inc(); return err // maybe retry: GB-O8 in go/best-practices/services-and-operations.md`

**S2** · `code-style-and-naming.md:117` (GB-S6 Check it) · nit · confidence high
- **Claim:** "golangci-lint and revive offer checks for `else` after `return` (revive's `indent-error-flow`); enable one if reviews keep raising it."
- **What is true:** revive's `indent-error-flow` is on by default but reports the other shape, an `if` block that ends in `return` followed by `else`, and its fix keeps the success path indented. The doc's Avoid shape, `if err == nil { … } else { return err }`, is reported by revive's `early-return`, which is off by default.
- **Evidence:** revive v1.17.1, no config, `style/flow/flow.go`: `Load` (`if err == nil { …; return b, nil } else { return nil, err }`) → `if block ends with a return statement, so drop this else and outdent its block` (rule `indent-error-flow`); `Load2` (`if err == nil { … } else { return err }; return nil`) → nothing. With `[rule.early-return]` in a config file: `if c { ... } else { ... return } can be simplified to if !c { ... return } ...` on `Load2`.
- **Suggested fix (:117):** "**Check it:** revive's `early-return` rule (enable it in `revive.toml`; it is not in the default set) reports `if c { … } else { … return }`; its default `indent-error-flow` reports only an `if` block that ends in `return` followed by `else`."

**S3** · `code-style-and-naming.md:47` and `:76` (GB-S3) · nit · confidence medium
- **Claim:** Practice "Error variables `ErrNotFound`, error types `…Error`"; ":76 **Check it:** ST1012 is in the default set."
- **What is true:** ST1012 checks error variables only; nothing in the doc checks or sources the `…Error` type-name half.
- **Evidence:** https://staticcheck.dev/docs/checks/ ST1012 "Poorly chosen name for error variable": "Error variables that are part of an API should be called `errFoo` or `ErrFoo`." Re-run: ST1012 reported only `error var NotFound should have name of the form ErrFoo`.
- **Suggested fix (:76):** "**Check it:** ST1012 (in the default set) checks error variable names; no default check covers error type names, so review those by hand."

## Cross-items

**X1** · owner **go-api-test-tooling** · `tooling-and-ci.md:51` and `:78` (GB-L2) · error · confidence high
- **Claim:** ":51 the diff moved the module import into its own group"; ":78 its diff moved `lab.example/fmtlab/internal/greet/words` out of the standard-library group into its own group after a blank line".
- **What is true:** goimports moved it into the third-party group (any import whose first path element has a dot), which looked like "its own group" only because the file had no other third-party import. With one, they share a group; only `-local` gives the own module its own group.
- **Evidence:** `golang.org/x/tools@v0.53.0/internal/imports/fix.go:41-62` (`importToGroup`); re-run: `goimports` on a block with `lab.example/fmtlab/internal/greet/words` and `golang.org/x/sync/errgroup` put both in one group after the standard library.
- **Suggested fix (:78):** "…its diff moved `lab.example/fmtlab/internal/greet/words` out of the standard-library group into the third-party group (the only non-standard import in that file); `goimports -local lab.example/fmtlab` gives the module a group of its own ✅[^lab]." (:51) "…the diff moved the module import into the third-party group".

**X2** · owner **go-security-stdlib** · `../standard-library/regexp.md:34` · nit · confidence high
- **Claim:** "`(` with `Compile` / `MustCompile` | error `missing closing ): (`".
- **What is true:** the error text is `error parsing regexp: missing closing ): `(``.
- **Evidence:** re-run in golang:1.27.4, `regexp.Compile("(")` printed `error parsing regexp: missing closing ): `(``.
- **Suggested fix:** "| `(` with `Compile` / `MustCompile` | error `error parsing regexp: missing closing ): ``(``` / panic with the same text ✅[^lab] |".

## Checked and correct

### performance-and-memory.md (about 60 claims checked)
Labs re-run in golang:1.27.4 (digest above), `--cpus 8 -e GOMAXPROCS=8`, `go test -count=1 -v` in `perf/`:

| Practice | Doc | Re-run (amd64) | Result |
|---|---|---|---|
| GB-P1 | 9 allocs/25,179 B; 1/8,192 B; 35/41.7 MB; 1/8.0 MB; 4/57.7 MB; 1/19.5 MB; 12 with `variablemakehash=n` | 9/25,152; 1/8,192; 35/41,680,220; 1/8,003,584; 4/57,704,473; 1/19,546,182; 12 | match |
| GB-P2 | 532/4.73 MB vs 258/2.36 MB; live 2.36 MB both; 22 → 6 | 532/4,729,528; 258/2,364,592; live 2,363,112 / 2,364,704; 22 → 6 | match (1,000-entry sizes: P9) |
| GB-P3 | `+=` 999/4.8 MB; Sprintf 3,000/4.9 MB; Builder 15/34 KB; Fprintf `%d,` 1,016; Itoa 1,015; Grow 1/9.5 KB; Join 1/9.5 KB; AppendInt 0; Sprint(42) 1; Itoa(42) 0 | 999/4,826,728; 2,997/4,874,253; 15/34,298; 1,016; 1,015; 1/9,472; 1/9,472; 0; 1; 0 | match |
| GB-P4 | map lookup, `==`, `range []byte(s)` 0; 10-byte arg 0, 100-byte 1; `strings.Contains(string(b))` 1; `range string(b)` 1; global 1; `-m` says "does not escape" for allocating conversions | same | match, except P1 and P2 conditions |
| GB-P5 | int 7/255 0, 256/1e6 1; float 0 → 0, 1.5 → 1; bool, "", const 0; non-const string 1; 24-byte struct 1; pointer, 1-byte, zero-size 0; Sprintf 3 / 1; `count(a,b)` 0; generic sum 0; `-m` "escapes to heap" | same, with values read from package variables | match. Note: values from locals initialized with constants did not allocate (compiler static values), so a benchmark must use opaque values |
| GB-P6 | 0 / 1 / 0 / 1 | 0 / 1 / 0 / 1 | match |
| GB-P7 | 419 GCs, 7,500 MiB; pool 0 GC, 0.5 MiB; `[]byte` pool 1 GC, 160,065 mallocs; `*[]byte` 0 GC, 51 | 879 GCs, 4,998 MiB (different render shape); 0 GC, 0.3 MiB; 1 GC, 160,039; 0 GC, 37 | direction matches; GC counts not compared (shared machine, x86-64) |
| GB-P8 | 30,000 → 25 (24 + 586 B buffered), 2 with 64 KiB; 100,001 → 26 | pieces of my own sizes: 30,000 → 26 (25 + 2,600 B); 2; 100,001 → 26. Doc arithmetic: 24 × 4,096 = 98,304, 98,890 − 98,304 = 586 | match |
| GB-P9 | 36,944 KiB; same after delete; `clear` 36,962; refill 0 allocs; 1,000 kept 36,962; copied 42-53 KiB | 36,898; 36,904; 36,958; 0; 36,957; 11 KiB (baseline noise) | match (units: P4) |
| GB-P10 | 102,409 / 102,404 / 24 / 102,402 / 5 / 5 KiB | 103,205 / 103,204 / 6 / 102,402 / 11 / 4 KiB | match |
| GB-P11 | before 101.7, manual filter 92.6, +clear 10.3, DeleteFunc 10.3, `s[:100]` 101.7, Delete 10.3, `s[900:]` 101.7, Clone 10.3 | same pattern in decimal MB (106.5 / 95.9 / 10.7 …) | match (units: P4) |
| GB-P12 | `-d=defer` messages; 0 in function body | same | match; counts: P7 |
| GB-P13 | 0 vs 56 | 0 vs 50 | P8 |
| GB-P14 | whole 71-73 MB / 94-95 MB; streamed 8.5 MB; v2 8.2-8.4 MB | own 20.2 MB file: whole 110 / 115 MB; streamed 8.4-8.7 MB; v2 8.4-8.5 MB (VmHWM) | direction matches; sizes not compared (different file) |
| GB-P15 | v2-backed Unmarshal 13 allocs vs 27 with `nojsonv2` | own 361-byte order: 12 vs 22 (Marshal 3 vs 2) | direction matches for Unmarshal; times not compared (shared machine, x86-64) |
| GB-P16 | same loop for value, index, pointer; call by value copies | amd64: no copy in the three loops (41, 35, 35 bytes); `score(r)`/`score(rs[i])` 317 bytes with 16 MOVUPS copies, `scorePtr` 133 bytes with none | direction matches (doc names arm64 sizes) |

Sources confirmed: spec (map `make` hint "initial space to hold n map elements", `delete`, `clear`); `runtime/string.go:20` `tmpStringBufSize = 32`; `runtime/iface.go` `staticuint64s` (256 values) and `zeroVal`; `fmt/print.go:155-167` 64 KiB cap "approximately the same memory cost"; `walk.go:279` `maxOpenDefers = 8`; slices `Grow`, `Clip` ("returning s[:len(s):len(s)]"), `Delete`/`DeleteFunc`/`Compact`/`Replace` zeroing; Go 1.22 notes ("now zero the elements between the new length and the old length"); Go 1.26 notes (`-gcflags=all=-d=variablemakehash=n`); Go 1.27 notes (`encoding/json` backed by v2, `GOEXPERIMENT=nojsonv2`, "expected to be removed in a future release"); `sync.Pool` purpose and free-list exception; SA6002 "Storing non-pointer values in sync.Pool allocates memory"; bufio; regexp concurrency; json `Token`/`More`. All 14 URLs return 200.

### error-handling.md (32 claims checked)
Labs re-run in `errs/` (golang:1.27.4, `--network none`):
- GB-E1: unchecked save to `/dev/full` → `<nil>`; checked → `… write /dev/full: no space left on device` (mine surfaced at `encode report:` because the report was larger than 4 KiB). `go vet` silent; errcheck lists the three lines and exits 1; `-blank` adds `_ = os.Remove(tmp)`; staticcheck SA4006 and SA4017. Match, except E3.
- GB-E2: chains and `errors.Is(…, fs.ErrNotExist)` true for both; ST1005 twice for `errors.New("Config file missing.")`, once for `fmt.Errorf("Failed to load config: %w", err)`. Match, except the byte count (E2).
- GB-E3: quota 10: deferred `<nil>`, named `close gzip: sink: quota exceeded`, joined `sink: quota exceeded`, sink 10 bytes, read back `unexpected EOF`; errcheck flags `defer zw.Close()`, staticcheck does not. Match (1 MiB quota wrote 40 bytes for my data, doc 50).
- GB-E4: wrapped EOF → `ReadAll` data plus `lineReader: EOF` (`errors.Is` true), `Copy` error, `Scanner.Err()` `lineReader: EOF`; plain EOF → nil; wrapped `SkipDir` → `skip b-skip: skip this directory` after `. a.txt b-skip`; unwrapped visits the rest. `==` comparisons confirmed in `io/io.go:670,725` and `copyBuffer` (`er != EOF`), `bufio/scan.go:99,258`, `io/fs/walk.go:74,86,96,124`. Match.
- GB-E5: deadline, cancel, `Client.Timeout` (`… (Client.Timeout exceeded while awaiting headers)`), refused: `==` false everywhere, `errors.Is` true for the first three, `Timeout()` true for deadline and client timeout. Match.
- GB-E6: panic and exit status 2; staticcheck `SA1000` on the bad package-level pattern; `go test ./bad` fails with the panic in `lab/bad.init()`. Match (error text: E6).
- GB-E7: value-only 1 line; with `debug.Stack()` the frame `main.third(...)` at `main.go:12` (18 lines for my call depth). Match.
- GB-E8: no `Unwrap` false, with true; both receiver mismatches false; typed nil `err != nil` true and SA4023 `this comparison is always true`; vet `errorsas` fails `go vet` and `go test`; `errors.AsType[QuotaError]` → `QuotaError does not satisfy error (method Error has pointer receiver)`. Match.
- Sources: io (`EOF`, `ReadAll`), net/http `ErrAbortHandler`, context `Canceled`/`DeadlineExceeded`, regexp `MustCompile`, runtime/debug `Stack`, errors (tree via `Unwrap`, `AsType`), Go 1.26 notes (`AsType` new), staticcheck SA4006/SA4017/SA1000/SA4023/ST1005 wording. All URLs return 200.

### code-style-and-naming.md (24 claims checked)
Labs re-run in `style/`:
- GB-S1/S2/S3: default `staticcheck ./...` → ST1006 ×2, ST1012, ST1005 ×2 (plus U1000 for my unused identifiers); `-checks inherit,ST1003,ST1016` adds all six ST1003 messages and `methods on the same type should have the same receiver name (seen 1x "c", 1x "self", 1x "this")`. revive v1.17.1 with no config exited 0 (21 lines for my file, which also triggered `exported` comments; the doc's 10 not compared).
- Default checks: staticcheck v0.8.2 source marks exactly `sa9003 st1000 st1003 st1016 st1020 st1021 st1022 st1023` `NonDefault: true`; https://staticcheck.dev/docs/configuration/ gives `checks = ["all", "-SA9003", "-ST1000", "-ST1003", "-ST1016", "-ST1020", "-ST1021", "-ST1022", "-ST1023"]`, the `initialisms` list and `"inherit"`. Match.
- GB-S4: `gofmt` one block with `golang.org/x/sync/errgroup` between `fmt` and `lab/greet`; `goimports` two groups with `lab/greet` among the standard library; `-local lab` three groups; program printed `HELLO, LAB`. Match, except S1.
- GB-S5: Go blog "Package names", Sameer Ajmani, 4 February 2015: util/common/misc "provide clients with no sense of what the package contains", harder to keep focused, dependencies slow compilation. Match.
- GB-S6: Effective Go, "Since error cases tend to end in `return` statements, the resulting code needs no `else` statements." Match.

Validator: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → PASS, no warning for these three files. No company names, hosts or personal names (KB-2).

## Not checked
- The original lab programs and outputs are not in the repository. Exact program shapes (the defer loop, the regexp call, the 450-byte order type, the 30,000 write sizes, the 16 KiB render, the 18.8 MB JSON file) were rebuilt from the prose, so differences in counts that depend on shape are reported as nits, not errors.
- Timings (GB-P7 GC counts and MiB, GB-P14 RSS sizes, GB-P15 µs figures): not compared, shared machine, x86-64. Only their direction was checked.
- GB-P7 sub-experiments: the 1-in-100 4 MiB requests (6 to 8 buffers, 24 to 32 MiB, 1,281 MiB) and the no-`Reset` leak demo: not re-run, the parameters are not given.
- GB-P16 byte sizes (48, 208, 144) are arm64 code; only amd64 was available.
- The image digest in the docs (`205c7636d74e…`, arm64 run) was not compared with the local amd64 image (`6c84d962…`).
- golangci-lint behaviour mentioned in GB-E1 and GB-S1 Check-it lines: not run (version not named in these docs).
