---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.21–1.27", "Effective Go (living)", "Go Code Review Comments (living)", "Google Go Style Guide (living)", "Uber Go Style Guide (living)"]
derived-from: [go/best-practices/style-guides-deep-dive.md]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [go, golang, best-practices, style-guide, google-style-guide, uber-style-guide, code-review-comments, effective-go, idioms, naming, slices, functional-options]
ranked-sources: true
---

# Go style guides comparison: Effective Go, Code Review Comments, Google, and Uber

## Summary
**TL;DR:** Twelve style decisions (`GB-SG1` to `GB-SG12`) synthesized across Go's four major style guides — Effective Go, Go Code Review Comments, Google's Go Style Guide, and Uber's Go Style Guide. Nine are consensus idioms (scope-scaled names without stutter, `nil` empty slices, receiver selection, no `init()` or mutable globals, keyed struct literals, zero-value mutexes, `time.Time`/`time.Duration`), while three are Google–Uber differences: one open conflict (line length), one case of conditional guidance that differs only in implementation shape (functional options), and one Uber rule Google does not address (defensive slice/map copying).
**Use this when:** deciding a team's house Go style, resolving a review dispute citing Google versus Uber, or checking Go idioms beyond `gofmt` and `GB-S1`–`GB-S6`.
**Not this doc:** initialisms, receiver names, `ErrX`, import groups, `util` packages, and `else` after `return` → `go/best-practices/code-style-and-naming.md`; doc-comment syntax → `go/tooling/doc-comments-and-godoc.md`; exported API compatibility → `go/best-practices/package-and-api-design.md`; full narrative and worked examples → `go/best-practices/style-guides-deep-dive.md`.

## Scope
Covers twelve style-guide decisions (`GB-SG1` to `GB-SG12`) verified directly from the living online editions of Effective Go, the Go FAQ, Go Code Review Comments, the Google Go Style Guide (`/guide`, `/decisions`, `/best-practices`), and the Uber Go Style Guide as of 2026-12-12, with slice and defensive-copy semantics also run in the offline `golang:1.27.4` lab (`research/go/go-expansion-2026-12-12/`) ✅[^lab].

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Stutter | Repeating the package name inside an exported identifier (`bufio.BufReader`) | Labelling a bakery shelf "Bakery Bread" |
| Naked return | A bare `return` that implicitly returns named result variables | Signing off "as above" instead of restating the numbers |
| Naked parameter | A bare boolean or magic constant at a call site (`List(true)`) | Flipping an unlabelled switch on a control panel |
| Defensive copy | Copying a slice or map before storing or returning it so callers cannot mutate internal state | Handing out a photocopy instead of your only ledger |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Initialisms (`userID`, `HTTPClient`), receiver names, `ErrX`/`XError`, 3 import groups, no `util` packages, unindented error flow | `go/best-practices/code-style-and-naming.md` (`GB-S1`–`GB-S6`) |
| Consumer-side interfaces, avoiding `sync.Mutex` embedding on exported structs, `Deprecated:` comments | `go/best-practices/package-and-api-design.md` (`GB-A1`–`GB-A6`) |
| Error message wording (lowercase, no trailing punctuation, one fact per layer) | `go/best-practices/error-handling.md` (`GB-E2`) |

## Catalog

### Consensus decisions across guides

| Id | Situation in the code | Consensus practice | Applies | Sources |
|---|---|---|---|---|
| `GB-SG1` | Long names in 3-line loops, or single-letter package globals; `pkg.PkgName` identifiers | Scale identifier length to scope; omit package/receiver words that repeat context; `-er` for 1-method interfaces; no `Get` on plain getters | always | Effective Go ✅[^effective-go], Code Review Comments ✅[^crc], Google ✅[^google-decisions] |
| `GB-SG2` | Unnecessary import aliases or `import . "pkg"` | Rename imports only on collision (rename the local import) or non-idiomatic generated names; avoid dot imports | always | Code Review Comments ✅[^crc], Google ✅[^google-decisions] |
| `GB-SG3` | Deciding `(t T)` vs `(t *T)` or writing `*io.Reader` | Use `*T` for mutation, sync fields, large structs, consistency, or when in doubt; `T` for small immutable values (`time.Time`) and maps/funcs/chans; never `*Interface` | always | Code Review Comments ✅[^crc], Google ✅[^google-decisions], Uber (`*Interface` only) ✅[^uber] |
| `GB-SG4` | `s := []string{}` or `if s == nil` to check emptiness | Declare empty slices as `var s []T` (`nil`); check emptiness with `len(s) == 0`; do not distinguish `nil` vs empty in APIs (except JSON `[]` wire contracts) | always | Code Review Comments ✅[^crc], Google ✅[^google-decisions], Uber ✅[^uber] |
| `GB-SG5` | Unkeyed struct literals for external types, or explicit zero-value noise | Use field names for struct literals (required for external types); omit zero-valued fields unless meaningful | always | Google ✅[^google-decisions], Uber ✅[^uber] |
| `GB-SG6` | Naked `return` in long functions, or `List(true, false)` at call sites | Keep naked returns to very short functions; use named constants, types, or options instead of bare booleans | always | Code Review Comments ✅[^crc], Google ✅[^google-decisions] (naked returns); Uber ✅[^uber] (naked parameters) |
| `GB-SG7` | Side-effecting `init()` functions or mutable package-level globals | Avoid `init()` and mutable globals; inject dependencies via constructors (if `init()` is unavoidable: deterministic, no I/O, no goroutines) | always | Google ✅[^google-bp], Uber ✅[^uber] |
| `GB-SG8` | `mu := new(sync.Mutex)` or embedding `sync.Mutex` in a struct | Use a zero-value named `mu sync.Mutex` field and never copy it (Google, Uber); never embed mutexes, even in unexported structs (Uber only; for exported structs see `GB-A4` in `go/best-practices/package-and-api-design.md`) | always | Google ✅[^google-decisions] (no copying), Uber ✅[^uber] (zero value, no embedding) |
| `GB-SG9` | `int` seconds/milliseconds for timestamps or durations; `panic`/`os.Exit` in libraries | Use `time.Time` (instants) and `time.Duration` (intervals); return errors instead of panicking; keep `os.Exit`/`log.Fatal` in `main` | always | Effective Go ✅[^effective-go] (panics), Google ✅[^google-decisions] (panics), Uber ✅[^uber] (all three) |

### Where major guides diverge (choose one house convention per repo)

| Id | Topic | Effective Go / FAQ / Wiki | Google Go Style Guide | Uber Go Style Guide | Status |
|---|---|---|---|---|---|
| `GB-SG10` | Line length & wrapping | No fixed limit (trust `gofmt`) ✅[^effective-go] | No fixed limit; refactor rather than artificially splitting lines ✅[^google-guide] | Soft 99-character limit; wrap lines before 99 chars when practical ✅[^uber] | Open conflict (see Lookup notes) |
| `GB-SG11` | Functional options shape | Not prescribed | **Option struct** (`server.Options{...}`) when all or many callers set options or options are shared; **variadic options** when most callers set none, options are many, or users supply custom ones (more code) ✅[^google-bp] | Functional options for growing APIs (especially 3+ arguments), as an opaque **`Option` interface** (`apply(*options)`) rather than closures ✅[^uber] | Conditional guidance, not a conflict (see Lookup notes) |
| `GB-SG12` | Defensive copying of slices/maps at boundaries | Not prescribed as a blanket rule | Not addressed: the "Copying" section covers unintended **struct copies** (mutexes, `bytes.Buffer`) only ✅[^google-decisions] | Always **copy slices and maps on entry and exit** at API boundaries ✅[^uber] | Uber rule; Google silent (see Lookup notes) |

## Lookup notes

### Where Google and Uber differ (`GB-SG10`–`GB-SG12`)
- **Line length (`GB-SG10`) — `⚖️ open conflict`:** Google rejects a fixed line-length cap and prefers refactoring long expressions into named variables ✅[^google-guide], whereas Uber sets a soft 99-character guideline so readers need not scroll horizontally ✅[^uber]. No Rank 1 Go rule settles column width; pick one convention per repository and enforce it consistently.
- **Functional options (`GB-SG11`) — conditional guidance, not an open conflict:** Google gives conditions for each of an option struct and variadic options and calls variadic options worth their extra code only when the advantages outweigh it ✅[^google-bp]; Uber recommends functional options for APIs expected to grow, built as an opaque `Option` interface (`apply(*options)`) so option values can be compared in tests and implement `fmt.Stringer` ✅[^uber]. The conditions overlap rather than contradict, so pick by the call sites; the only real difference is Uber's interface-over-closure shape. When an explicit zero is a valid setting (such as `0` retries vs default `3`), a plain non-pointer struct cannot tell unset from zero (`go/best-practices/package-and-api-design.md`, `GB-A5`).
- **Defensive copying (`GB-SG12`) — Uber rule, Google silent (not a conflict):** Uber mandates copying slices and maps crossing API boundaries to prevent hidden aliasing and races ✅[^uber]; Google's copying section covers only structs that must not be copied by value (mutexes, pointer-receiver types, `bytes.Buffer`) ✅[^google-decisions] and no Google page addresses slice/map copying, and silence is not a disagreement (KB-17). Defensive copying is safest at concurrency or trust boundaries and should be weighed against allocation cost on hot paths.

### Test assertions: settled by the Go FAQ (Rank 1), with a common ecosystem alternative
- The Go FAQ explains that Go intentionally omits assertions in both production and test code so failures report rich context and do not short-circuit remaining checks ✅[^faq], and Google's Style Decisions explicitly advises against assertion libraries (`testify/assert`, custom `assertEqual`) in favor of plain `if` + `t.Errorf` + `cmp.Diff` ✅[^google-decisions].
- By contrast, the Uber Go Style Guide uses `testify/require` and `testify/assert` in its table-driven test examples ✅[^uber]. See `go/best-practices/testing-design-and-doubles.md` for full testing conventions.

### Guide-specific exceptions worth remembering
- **JSON `null` vs `[]` (`GB-SG4`):** Code Review Comments specifically notes that JSON-encoding a `nil` slice yields `null` whereas `[]T{}` yields `[]`; initialize non-nil only at wire boundaries whose schema requires an array ✅[^crc]. In the Go 1.27.4 lab, `var nilSlice []string` marshaled to `null` (`len=0`, `isNil=true`), `[]string{}` marshaled to `[]` (`len=0`, `isNil=false`), `reflect.DeepEqual(nilSlice, emptySlice)` returned `false`, and mutating a caller's input slice mutated an uncopied slice (`[99 2 3]`) while leaving a `slices.Clone` copy untouched (`[1 2 3]`) ✅[^lab].
- **Test-table struct literals (`GB-SG5`):** Uber allows omitting field names in table-driven test structs that have three or fewer fields ✅[^uber].
- **Google's five principles (precedence order):** Clarity > Simplicity > Concision > Maintainability > Consistency — when two rules seem to clash, pick the clearer code ✅[^google-guide].
- **`urlpkg` import alias convention (`GB-SG2`):** When an imported package name collides with a common local variable (such as `url`), Google recommends appending `pkg` (`urlpkg`) rather than shortening the variable name ✅[^google-decisions].

## Takeaways
- Follow the nine consensus idioms (`GB-SG1`–`GB-SG9`) by default: scope-scaled names without stutter, `nil` slices checked via `len(s) == 0`, pointer receivers for mutation/sync/consistency, keyed struct literals, zero-value mutexes, `time.Time`/`time.Duration`, and constructor injection instead of `init()` or mutable globals. [rule-candidate]
- Decide the three Google-versus-Uber differences (`GB-SG10` line length, `GB-SG11` options shape, `GB-SG12` defensive slice/map copying) explicitly once per repository so code reviews do not re-litigate them. [rule-candidate]
- Prefer plain `if` + `t.Errorf` + `cmp.Diff` over assertion mini-DSLs; if a repository adopts `testify`, keep `require` for setup preconditions and `assert` for independent checks.

## Verification status
- Verified: 45 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- `go/best-practices/style-guides-deep-dive.md` — full synthesis, worked examples, and conflict analysis this catalog distils.
- `go/lab-setup.md` — offline Go 1.27.4 lab (`golang:1.27.4`, `linux/amd64`, `--network none`, 2026-12-12). Programs and captured output: `research/go/go-expansion-2026-12-12/out/run.txt`. [^lab]
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living (originally 2009). Rank 1. Backs: `GB-SG1`, `GB-SG6`, `GB-SG9`, `GB-SG10`. [^effective-go]
- [Frequently Asked Questions (FAQ)](https://go.dev/doc/faq) — Go team, living. Rank 1. Backs: Lookup notes (why Go omits assertions and testing assertion frameworks). [^faq]
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments) — Go Wiki, living. Rank 3. Backs: `GB-SG1`–`GB-SG4`, `GB-SG6`, Lookup notes (JSON `null` vs `[]`). [^crc]
- [Go Style Guide](https://google.github.io/styleguide/go/guide) — Google, living (2022). Rank 4. Backs: `GB-SG10` (line length), Lookup notes (five core principles). [^google-guide]
- [Go Style Decisions](https://google.github.io/styleguide/go/decisions) — Google, living (2022). Rank 4. Backs: `GB-SG1`–`GB-SG6`, `GB-SG8`, `GB-SG9`, `GB-SG12`, Lookup notes. [^google-decisions]
- [Go Style Best Practices](https://google.github.io/styleguide/go/best-practices) — Google, living (2022). Rank 4. Backs: `GB-SG7` (global state), `GB-SG11` (option struct vs variadic options). [^google-bp]
- [Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/style.md) — Uber, living. Rank 4. Backs: `GB-SG3`–`GB-SG12`, Lookup notes. [^uber]

## Related
- `go/best-practices/style-guides-deep-dive.md` — full rationale and worked examples behind every row above.
- `go/best-practices/code-style-and-naming.md` — lab-verified practices `GB-S1`–`GB-S6` and linter defaults.
- `go/best-practices/package-and-api-design.md` — exported API compatibility and functional options (`GB-A1`–`GB-A6`).
- `go/best-practices/testing-design-and-doubles.md` — table-driven test anatomy, failure messages, and fakes versus mocks.
