# Fixes: go-perf-errors-style (PR #51, worktree `D:\Company\ak-wt\pr51-go`), 2026-12-02

Files edited (only these): `knowledge/go/best-practices/performance-and-memory.md`, `error-handling.md`,
`code-style-and-naming.md`. No commit, no git command that changes state.

How each finding was checked before it was applied:
- Sources: errcheck v1.30.0 `README.md` and `errcheck/excludes.go`; x/tools v0.53.0 `internal/imports/fix.go`
  (`importToGroup`); revive v1.17.1 `RULES_DESCRIPTIONS.md` and `config/config.go` (`defaultRules`); the staticcheck
  Checks page (ST1012 is the only naming check for errors, and it covers variables).
- Re-run in `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`,
  linux/amd64, `--network none`, containers `kbrevw-go-perf-errors-style-fix*`, removed):
  - `go doc` for `io.WriteString`, `io.EOF` and `errors.As`, plus the `WriteString` methods of `bytes.Buffer`,
    `bufio.Writer`, `os.File` and `strings.Builder`.
  - Source reads: `grep` of the `bufio.Writer` methods (no `Close`); `walk/switch.go:61-70` and `:675-691`;
    `walk.go:279`; `ssagen/ssa.go:396-431`.
  - The `GB-E2` chains: 175 and 101 bytes, also counted with `wc -c`. `regexp.Compile("ord-(")` text.
  - Allocation tests: `switch string(b)` 0 with constant cases, 1 with one variable case. `io.WriteString` 1 into a
    Write-only writer, 0 into a StringWriter. `MustCompile` per call 50. Loop `defer` 1 and 10. Map hint, averaged over
    100 maps: 36,593 B without, 36,989 B with.
  - `go tool compile -S`: `withDefer` 108 bytes with `runtime.deferreturn`, `withoutDefer` 45 bytes.

## Applied
- **S1** (error) → `code-style-and-naming.md:93`. The Exceptions line now reads "none". A dotted module path goes
  into the third-party group without `-local`, next to `golang.org/x/sync/errgroup`. Cited to a new
  `[^goimports-src]` reference (x/tools `fix.go` at v0.53.0, Rank 1).
- **E1** (error) → `error-handling.md:49`, `:98`.
  - Row: "a gzip, zip or file writer …, or a dropped `Flush` error on a `bufio.Writer`"; practice "Return the `Close`
    (or `Flush`) error".
  - Why: "a `bufio.Writer` has no `Close`, and its buffered bytes reach the underlying writer only through `Flush`",
    cited to a new `[^bufio-pkg]`.
- **E2** (error) → `error-handling.md:48`, `:79`. 182 → 175 bytes, cited to `[^rerun]`.
- **E3** (gap) → `error-handling.md:47`. The Evidence cell now reads: errcheck named the three dropped errors,
  staticcheck only the overwritten `err` (SA4006), `go vet` nothing. The doc's own `GB-E1` lab note backs this.
- **E5 + cross-item 1 from go-api-test-tooling** (gap) → `error-handling.md:66`.
  - Applied the cross-item wording: "except a built-in list of standard-library calls that almost never fail, such as
    `fmt.Println` and `bytes.Buffer` writes (`-excludeonly` turns that list off)". The rest of the sentence is unchanged.
  - Cited `[^errcheck]` and a new `[^errcheck-excludes]` (`excludes.go` at v1.30.0, Rank 1).
- **E4** (gap) → `error-handling.md:172`. The takeaway is scoped: `io.EOF` from `Read` methods, `fs.SkipDir` and
  `fs.SkipAll` from `WalkDir` callbacks, panic with `http.ErrAbortHandler` itself.
- **E6** (nit, wrong text) → `error-handling.md:134`. The error is now
  `` error parsing regexp: missing closing ): `ord-(` ``. This also repairs the broken inline-code backticks. Cited to
  `[^rerun]`.
- **E7** (nit, wrong) → `error-handling.md:163`. `As` matches an error whose concrete value is assignable to the
  target's type, which for a struct or pointer target means the identical type. Cited to `[^errors-pkg]`.
- **E8** (nit, KB-7) → `error-handling.md:120`. The comment now reads
  `// maybe retry: GB-O8 in go/best-practices/services-and-operations.md`.
- **P1** (gap) → `performance-and-memory.md:51`, `:107`, `:110`.
  - `io.WriteString` is preferred only when `w` may implement `io.StringWriter`. The doc names `*bytes.Buffer`,
    `*bufio.Writer`, `*os.File` and `*strings.Builder`. For any other writer it calls `w.Write([]byte(s))` itself and
    allocates the same.
  - Evidence: "`io.WriteString` 0 into a writer with a `WriteString` method", plus the re-run's 1 for a Write-only writer.
  - Cited to a new `[^io-pkg]` and `[^rerun]`.
- **P2** (gap) → `performance-and-memory.md:51`, `:108`, `:109`, `:110`.
  - Text: "`switch string(b)` when every case is a constant" (row: "with constant cases").
  - Why: the compiler aliases the bytes only when every case is a constant, cited to a new `[^switch-src]`
    (`walk/switch.go` at go1.27.4, Rank 1).
  - Evidence: a non-constant case allocated 1, cited to `[^rerun]`.
- **P3** (gap) → `performance-and-memory.md:16`, `:245`.
  - Summary: "made no allocation difference", with "(the same machine code)" for `range`, and "(0 allocations either way;
    run time was not compared)" for `defer`.
  - Takeaway: "saved no allocations".
- **P4** (nit, wrong units) → `performance-and-memory.md`:
  - `:16` 36.9 MB → 36.1 MiB.
  - `:56` → "36.1 MiB (36,944 KiB) …; 53 KiB".
  - `:57` → "100 MiB retained, 5 to 24 KiB".
  - `:58` and `:180` MB → MiB. 1,000 objects of 100 KiB occupy 13 pages each, so 101.7 can only be MiB.
  - The GB-P1, P2 and P3 decimal-MB figures are unchanged.
- **P5** (nit, does not compile) → `performance-and-memory.md:160`.
  `next := make(map[K]V) // or make(map[K]V, n) when the survivor count n is known`.
- **P7** (nit) → `performance-and-memory.md:59`, `:193`. The original 2/11 is kept with `[^lab]`. Added: a re-run of
  two loop shapes gave one allocation per deferred call, 1 and 10 (`[^rerun]`), and the original loop is not saved.
- **P8** (nit) → `performance-and-memory.md:60`, `:202`. The original 56 is kept with `[^lab]`. Added: 50 per
  compile-and-match in a re-run (`[^rerun]`).
- **P9** (nit, misleading magnitude) → `performance-and-memory.md:83`. The original single measurement is kept with
  `[^lab]`. Added: averaged over 100 maps in a re-run, the two maps were about the same size (36,989 B against
  36,593 B, `[^rerun]`).
- **S2** (nit, wrong rule) → `code-style-and-naming.md:117`.
  - Check it: revive's `early-return` reports `if c { … } else { … return }` and is not in the default set, so enable
    it. The default `indent-error-flow` reports the other shape.
  - Cited to new `[^revive-rules]` and `[^revive-config]` (both v1.17.1, Rank 1). The golangci-lint mention is kept.
- **S3** (nit, misleading) → `code-style-and-naming.md:76`. ST1012 (in the default set) checks error variable names;
  no staticcheck check covers error type names, so review those by hand. Cited to `[^staticcheck-checks]`.
- **Bookkeeping:**
  - References: a `[^rerun]` local-artifact entry in `error-handling.md:183` and `performance-and-memory.md:252`. Each
    names the Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, the image and digest, 2026-12-02 and the
    results, with no local path and no times.
  - Front matter: `last-verified` and `last-updated` set to 2026-12-02 in all three files. `applies-to` gained "review
    re-run of 2026-12-02 on linux/amd64" in error-handling and performance only; no new keys.
  - Verification status, matching the validator's body count: code-style 24 → 28, error-handling 32 → 38,
    performance 62 → 72; 0 ⚠️ each.

## Not applied
- **P6** (nit) → scope. The existing text is correct: at most 8 open-coded defers, and none in a loop. The extra
  conditions are additions, not corrections, although ssa.go confirms them: returns × defers > 15, `-N`, race
  instrumentation, and a loop defer that turns off open coding for the whole function.
- **KB-2:** nothing to remove. The only personal name is the cited author of the Go blog post "Package names" in
  `code-style-and-naming.md` References. It is source attribution, and the review report also counted it as no KB-2
  issue. `alice`/`bob` in GB-P7 are placeholder values, and `example.com` / `lab.example` are reserved example domains.
- The P4 suggestion for `:56` ("36,944 KiB (36.1 MiB)") was applied with the units the other way round, "36.1 MiB
  (36,944 KiB)"; the content is the same.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `FAIL (3)`. No FAIL and no warning names
any of the three files. All three FAILs, two `KB-12` and one `KD-9`, plus one `KD-9` warn, are in
`go/best-practices/services-and-operations.md`, another group's file being edited at the same time.
