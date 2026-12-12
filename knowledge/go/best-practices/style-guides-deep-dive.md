---
schema: deep-dive/v1
topic: go/best-practices
status: verified
applies-to: ["Go 1.21–1.27", "Effective Go (living)", "Go Code Review Comments (living)", "Google Go Style Guide (living)", "Uber Go Style Guide (living)"]
last-verified: 2026-12-12
last-updated: 2026-12-12
synthesized-into:
  - { path: go/best-practices/style-guides-comparison.md, on: 2026-12-12 }
tags: [go, golang, style-guide, effective-go, google-style-guide, uber-style-guide, code-review-comments, idioms, naming, slices, options, testing]
ranked-sources: true
---

# Go style guides synthesis: Effective Go, Code Review Comments, Google, and Uber

## Summary
**TL;DR:** Beyond `gofmt`, production Go teams rely on four authoritative style sources: Effective Go, the Go Wiki's Code Review Comments, the Google Go Style Guide, and the Uber Go Style Guide. They agree on core Go idioms — clarity over cleverness, scope-scaled names without stutter, `nil` empty slices checked with `len(s) == 0`, early error returns without `else`, avoiding `init()` and mutable globals, and zero-value mutexes — while differing on line length (an open conflict), functional-option shape (conditional guidance, not opposite defaults), defensive slice/map copying (an Uber rule Google does not address), and test assertion libraries.
**Use this when:** establishing or auditing a team's Go style guide, resolving a code-review disagreement between Google and Uber conventions, or understanding why idiomatic Go rejects patterns common in Java, Python, or TypeScript.
**Depth:** Document hierarchy and core principles across all four guides, naming and receiver rules beyond `code-style-and-naming.md`, control-flow and initialization idioms, API and slice/map semantics, a side-by-side agreement/divergence matrix, and explicit conflict arbitration under KB-17.

## 1. Mental model

Formatting in Go is settled by machine (`gofmt`), which eliminates brace and whitespace debates; **style** covers the choices `gofmt` cannot make: how identifiers read at call sites, how errors and control flow unfold down the page, how data crosses package boundaries, and how tests fail.

**Analogy:** `gofmt` is a typesetter who enforces identical margins and fonts on every page, whereas a style guide is the house editorial manual that decides sentence structure, voice, and when to split a paragraph. Four major "editorial manuals" exist in the Go ecosystem, layered from language-wide defaults down to company-specific house rules:

```text
Layer 1 (Language baseline — Rank 1 & 3)
├── Effective Go (go.dev/doc/effective_go)             — original 2009 language idioms
├── Go FAQ (go.dev/doc/faq)                            — design rationale (e.g., no assertions)
└── Go Code Review Comments (go.dev/wiki/...)          — recurring review checklist

Layer 2 (Large-scale engineering guides — Rank 4)
├── Google Go Style Guide (Guide / Decisions / Best Practices)
│   └── 5 principles: Clarity > Simplicity > Concision > Maintainability > Consistency
└── Uber Go Style Guide (uber-go/guide)
    └── Concrete production checklists & stricter defensive defaults
```

Where Layer 1 speaks directly (for instance, `gofmt`, `MixedCaps`, unindented error flow, or Go's stance against assertion mini-languages), Layer 2 echoes it ✅[^effective-go] ✅[^faq] ✅[^google-guide]. Where Layer 1 is silent (line wrapping, functional option implementation shape, or blanket defensive copying), Layer 2 guides diverge or cover different ground in ways that reflect their own engineering cultures ✅[^google-guide] ✅[^google-bp] ✅[^uber].

## 2. Concept architecture

### 2.1 Google's three-document hierarchy and five principles

Google splits its Go guidance into three explicit tiers so reviewers know what is mandatory versus advisory ✅[^google-guide]:

| Document | Normative? | Canonical? | Role |
|---|---|---|---|
| **Go Style Guide** (`/guide`) | Yes | Yes | Baseline every reviewer and author follows; overrides auxiliary docs ✅[^google-guide] |
| **Go Style Decisions** (`/decisions`) | Yes | No | Specific rulings and rationale for recurring review topics ✅[^google-decisions] |
| **Go Style Best Practices** (`/best-practices`) | No | No | Patterns that work well for common problems, applied with judgment ✅[^google-bp] |

All Google decisions derive from five ranked principles — **Clarity** (purpose and rationale obvious to the reader), **Simplicity** (least mechanism, no clever tricks), **Concision** (high signal-to-noise ratio), **Maintainability** (safe to change and debug later), and **Consistency** (matches surrounding idioms) — with Clarity always outranking Concision when they collide ✅[^google-guide].

### 2.2 Effective Go, Code Review Comments, and Uber's scope

- **Effective Go** establishes Go's foundational idioms (formatting, commentary, names, interfaces, embedding, concurrency, errors) from Go's 2009 release, though it is not actively updated for generics or modules ✅[^effective-go].
- **Go Code Review Comments** collects short, recurring review comments that supplement Effective Go — covering initialisms, empty slices, error strings, receiver types, import renaming, naked returns, and package comments ✅[^crc].
- **Uber Go Style Guide** codifies concrete production guardrails developed for Uber's Go services, emphasizing defensive defaults (copying slices and maps at API boundaries, explicit `Option` interfaces, avoiding naked parameters, keeping `os.Exit` strictly in `main`, and a soft 99-character line limit) ✅[^uber].

## 3. How it works

### 3.1 Naming beyond initialisms

Initialisms, receiver names, error names, import groups, and avoiding `util` packages are already cataloged in `go/best-practices/code-style-and-naming.md`. Across the four guides, five additional naming mechanics govern everyday Go code:

1. **Identifier length scales with scope.** Short names (`i`, `v`, `r`, `err`) fit small loops and short functions because their declaration is visible on screen; broader scopes (long functions, package-level variables, exported types) warrant progressively more descriptive names ✅[^crc] ✅[^google-decisions].
2. **Eliminate repetition (stutter) with package and receiver context.** Because callers always write the package qualifier, exported symbols omit the package name: `bufio.Reader` rather than `bufio.BufReader`, and `yamlconfig.Parse` rather than `yamlconfig.ParseYAMLConfig` ✅[^effective-go] ✅[^google-decisions]. The same rule applies inside a type: omit receiver or parameter type words when the signature already carries them ✅[^google-decisions].
3. **One-method interfaces use the `-er` suffix.** Name single-method interfaces after their method (`Reader`, `Writer`, `Formatter`, `Stringer`), and reuse standard-library method names and signatures (`Read`, `Write`, `Close`, `String` — never `ToString`) whenever a type has the same meaning ✅[^effective-go].
4. **Omit `Get` on plain getters; use concrete verbs for work.** A getter for unexported `owner` is `Owner()` and its setter is `SetOwner()` ✅[^effective-go]. Google refines this: keep `Get` when the underlying protocol literally uses "get" (such as HTTP `GET`), and prefer action verbs such as `Compute` or `Fetch` when the call does significant work or remote I/O ✅[^google-decisions].
5. **Import renaming only on collision (or ugly generated names).** Do not rename imports unless two packages collide or a generated package name violates Go conventions (for example, `foopb` for a protobuf package with underscores) ✅[^crc] ✅[^google-decisions]; Google also allows a rename, sparingly, where it improves readability ✅[^google-decisions]. On a collision, rename the more local or project-specific import ✅[^crc]. If an import collides with a common local variable such as `url`, Google recommends appending `pkg` (`urlpkg`) consistently across the codebase ✅[^google-decisions]. Avoid dot imports (`import .`) outside rare black-box test edge cases ✅[^crc] ✅[^google-decisions].

### 3.2 Receiver type selection: value vs. pointer

Code Review Comments and Google give the same decision rules for choosing `(t T)` versus `(t *T)`; Uber covers only method-set mechanics (deferring to Effective Go) plus the pointer-to-interface rule below (the method-set mechanics live in `go/methods-interfaces/methods-and-embedding.md`):

- **Use a pointer receiver (`*T`)** when the method mutates the receiver, when `T` contains a `sync.Mutex` or other non-copyable synchronization field, when `T` is a large struct or array, or for consistency when any other method on `T` already uses a pointer receiver ✅[^crc] ✅[^google-decisions].
- **Use a value receiver (`T`)** for small, immutable value-semantics types such as `time.Time`, or when the receiver is already a reference-like header (`map`, `func`, `chan`, or a `slice` that the method neither reslices nor reallocates) ✅[^crc] ✅[^google-decisions].
- **Default when unsure:** both Code Review Comments and Google advise choosing a pointer receiver when in doubt ✅[^crc] ✅[^google-decisions].
- **Never take a pointer to an interface** (`*io.Reader`): an interface value already holds a pointer to its underlying data when needed, so pointers to interfaces are almost always a mistake ✅[^uber].

### 3.3 Slices, maps, and struct literals

1. **Prefer `nil` slices over empty slice literals.** Write `var s []string` instead of `s := []string{}` or `make([]string, 0)`, because a `nil` slice allocates nothing, works with `append` and `range`, and has `len(s) == 0` ✅[^crc] ✅[^google-decisions] ✅[^uber]. Always check emptiness with `len(s) == 0`, never `s == nil`, and do not design APIs that assign different meanings to `nil` versus `[]T{}` ✅[^crc] ✅[^google-decisions] ✅[^uber]. The classic exception is JSON marshaling: `encoding/json` encodes a `nil` slice as `null` and a non-nil empty slice as `[]` ✅[^crc].
2. **Use keyed struct literals and omit zero fields.** Always specify field names when constructing structs from external packages (also enforced by `go vet` `composites`) ✅[^google-decisions]. Omit fields whose value is the zero value unless showing the zero value clarifies intent ✅[^google-decisions] ✅[^uber]. Uber allows omitting field names only in compact test-table structs with three or fewer fields ✅[^uber].
3. **Zero-value mutexes are valid; Uber also forbids embedding them.** Declare `var mu sync.Mutex` (never `new(sync.Mutex)`) ✅[^uber]. Uber's rule — store `mu sync.Mutex` as a named, unexported field and never embed it, even in unexported structs — is Uber's alone ✅[^uber]; Google only uses named `mu` fields in its examples and says a `sync.Mutex` must not be copied ✅[^google-decisions]. For exported structs the same point is `GB-A4` in `go/best-practices/package-and-api-design.md`, shown there with a lab run.
4. **Use `time.Time` and `time.Duration` for all time handling.** Represent instants with `time.Time` (a small value-semantics struct passed by value) and spans with `time.Duration` rather than raw integers; never assume every day has 24 hours or every year has 365 days, and serialize with standard layouts such as `time.RFC3339` when `time.Time` itself cannot be used ✅[^uber]. Google's pages give no such rule.

### 3.4 Control flow, initialization, and globals

1. **Naked returns and naked parameters.** Named result parameters are appropriate when they document multiple return values of the same type or when a `defer` modifies the returned error; naked `return` statements are acceptable only in very short functions ("a handful of lines") where the named results remain visible, never merely to save typing ✅[^crc] ✅[^google-decisions]. Effective Go explains the mechanics of named results and bare `return` ✅[^effective-go]; Uber has no rule on them. Uber adds a companion rule — **avoid naked parameters**: replace opaque boolean or magic-number arguments at call sites with named constants, custom types, or option parameters ✅[^uber].
2. **Reduce nesting and eliminate unnecessary `else`.** Handle errors and special cases first with `return` or `continue` so the main path stays at the left margin (`GB-S6`) ✅[^effective-go] ✅[^google-decisions] ✅[^uber]. When setting a variable conditionally, initialize the default value before the `if` and overwrite it inside the `if` instead of writing an `if`/`else` pair ✅[^uber].
3. **Avoid `init()` and mutable package-level globals.** Google's Best Practices ("Global state") says libraries should not force clients onto APIs that rely on global state, and notes that registration done in `init()` runs before flags are parsed ✅[^google-bp]; Uber says to avoid `init()` ✅[^uber]. Initialize package-level values with explicit expressions such as `var defaultPattern = regexp.MustCompile(...)` (Google's "Must functions") or with constructors called from `main` ✅[^google-decisions]. If `init()` is unavoidable, Uber requires it to be deterministic, perform no I/O, avoid environment/working-directory assumptions, and never spawn goroutines ✅[^uber]. Replace mutable package globals (including swappable function variables like `var now = time.Now`) with struct fields injected via constructors ✅[^uber].
4. **Keep `panic` and `os.Exit` out of library code.** Return `error` values rather than panicking in production code ✅[^effective-go] ✅[^google-decisions] ✅[^uber]. Restrict `os.Exit` and `log.Fatal*` to `main()` — ideally at most once — because they terminate immediately without running deferred cleanups ✅[^uber].

## 4. Worked examples

### Example 1: Applying the consensus style rules to one handler helper

Before (violates stutter, nil-slice preference, unnecessary `else`, naked boolean parameter, and `Get` getter naming):

```go
package order

func (o *OrderService) GetOrderItems(includeArchived bool) []Item {
	items := []Item{}
	if o.store == nil {
		return items
	} else {
		for _, it := range o.store.List(includeArchived) {
			items = append(items, it)
		}
	}
	return items
}
```

After (concise package-qualified name `order.Service`, no `Get` prefix, `nil` slice, early return, explicit option constant):

```go
package order

type ListFilter int

const (
	ActiveOnly ListFilter = iota
	IncludeArchived
)

func (s *Service) Items(filter ListFilter) []Item {
	if s.store == nil {
		return nil
	}
	var items []Item
	for _, it := range s.store.List(filter == IncludeArchived) {
		items = append(items, it)
	}
	return items
}
```

Every change follows rules shared across Effective Go, Code Review Comments, Google, and Uber ✅[^effective-go] ✅[^crc] ✅[^google-decisions] ✅[^uber]: callers read `svc.Items(order.IncludeArchived)` instead of `svc.GetOrderItems(true)`, `len(items) == 0` works identically without allocating on the empty path, and the happy path stays unindented.

### Example 2: Functional option shapes — Google Option struct vs. Uber `Option` interface

Google presents an option struct and variadic options as alternatives, each with its own conditions: an option struct when all callers set one or more options, many callers set many options, or the options are shared across functions; variadic options when most callers set none, there are many options, or users supply custom options — at the cost of substantially more code ✅[^google-bp]:

```go
// Google Style Best Practices: option struct when most callers set options
type ServerOptions struct {
	Port    int
	Timeout time.Duration
}

func NewServer(addr string, opts ServerOptions) *Server { /* ... */ }
```

Uber recommends an opaque `Option` interface with an unexported `apply(*options)` method when a constructor needs extensible optional parameters, because concrete option structs can be compared in tests and implement `fmt.Stringer` ✅[^uber]:

```go
// Uber Go Style Guide: opaque Option interface for extensible constructors
type Option interface {
	apply(*serverOptions)
}

type timeoutOption time.Duration

func (t timeoutOption) apply(o *serverOptions) { o.timeout = time.Duration(t) }

func WithTimeout(d time.Duration) Option { return timeoutOption(d) }
```

## 5. Reference & invariants

Summary of rules where the official Go sources and both major company style guides agree:

| Domain | Consensus Rule | Governing Sources |
|---|---|---|
| Empty slices | Declare `var s []T` (`nil`); test emptiness with `len(s) == 0`, not `s == nil`; do not distinguish `nil` vs empty in APIs | Code Review Comments ✅[^crc], Google ✅[^google-decisions], Uber ✅[^uber] |
| Naming & stutter | Length scales with scope; omit package name from exported symbols; `-er` for 1-method interfaces; no `Get` on plain getters | Effective Go ✅[^effective-go], Code Review Comments ✅[^crc], Google ✅[^google-decisions] |
| Import aliases | Rename only on collision (rename the local import) or non-idiomatic generated names; avoid dot imports | Code Review Comments ✅[^crc], Google ✅[^google-decisions] |
| Receiver types | Pointer receiver on mutation, sync fields, large structs, or consistency; value receiver for small immutable values (`time.Time`) and map/func/chan; never `*Interface` | Code Review Comments ✅[^crc], Google ✅[^google-decisions], Uber ✅[^uber] |
| Control flow | Early return on error; omit `else` after `return`; naked returns only in very short functions | Effective Go ✅[^effective-go], Code Review Comments ✅[^crc], Google ✅[^google-decisions], Uber ✅[^uber] |
| Initialization & state | Avoid `init()` and mutable globals; inject dependencies via constructors; zero-value `sync.Mutex` fields, never copied (Google, Uber) and never embedded (Uber only) | Google ✅[^google-bp] ✅[^google-decisions], Uber ✅[^uber] |
| Errors & panics | Lowercase error strings without trailing punctuation; no `panic` in libraries; `os.Exit` / `log.Fatal` only in `main` | Effective Go ✅[^effective-go], Code Review Comments ✅[^crc], Google ✅[^google-decisions], Uber ✅[^uber] |
| Struct literals | Keyed fields for external structs; omit zero-valued fields unless meaningful | Google ✅[^google-decisions], Uber ✅[^uber] |
| Time | Use `time.Time` for instants and `time.Duration` for intervals; avoid raw integer timestamps/durations | Uber ✅[^uber] (Google's pages give no rule) |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Where Google and Uber differ (Rank 4 vs. Rank 4)

Only item 1 is an open conflict in the KB-17 sense: no Rank 1 Go source settles it and the two Rank 4 guides prescribe opposite defaults, so this doc records both sides without picking a winner. Items 2 and 3 are differences of another kind — conditional guidance on one side, and silence on the other — and are labelled as such:

1. **Line length limits — `⚖️ open conflict`:**
   - **Google Go Style Guide (Rank 4):** Sets **no fixed line length limit**; advises refactoring (such as extracting well-named variables) rather than artificially wrapping lines, and advises against splitting before an indentation change or breaking long string literals/URLs ✅[^google-guide].
   - **Uber Go Style Guide (Rank 4):** Prescribes a **soft line length limit of 99 characters**: authors aim to wrap lines before it, code may exceed it, and the stated goal is that readers need not scroll horizontally ✅[^uber].
   - **Why it stays open:** `gofmt` enforces no line-length column and no Rank 1 Go specification or Effective Go rule sets a column limit. Teams pick one convention consistently (for instance, matching their code-review viewport).

2. **Functional options shape — conditional guidance, not an open conflict:**
   - **Google Go Style Best Practices (Rank 4):** Presents an **option struct** (`server.Options{...}`) and **variadic options** as alternatives with their own conditions — a struct when all or many callers set options or options are shared across functions; variadic options when most callers set none, there are many options, or users supply custom options — and warns that variadic options need substantially more code, so use them only when the advantages outweigh it ✅[^google-bp].
   - **Uber Go Style Guide (Rank 4):** Recommends **functional options** for constructors and public APIs with three or more parameters or expected growth, specifically using an **opaque `Option` interface with an unexported `apply(*options)` method** (rather than `func(*options)` closures) so options remain comparable in tests and printable ✅[^uber].
   - **Why this is not an open conflict:** Both guides attach the pattern to conditions (Uber: optional arguments in APIs expected to grow, especially with three or more arguments), and those conditions overlap rather than contradict. The one real difference is implementation shape once variadic options are chosen: Uber prefers the `Option` interface to closures ✅[^uber]. Note `go/best-practices/package-and-api-design.md` (`GB-A5`) separately shows the case where zero is a meaningful setting (0 retries vs default 3), where a plain struct cannot distinguish unset from explicit zero without pointers or options.

3. **Blanket defensive copying of slices and maps at API boundaries — Uber rule; Google silent (not a conflict):**
   - **Uber Go Style Guide (Rank 4):** Prescribes copying incoming slices and maps before storing them internally, and returning copies of internal slices and maps, so callers cannot silently mutate internal state or trigger data races ✅[^uber].
   - **Google Go Style Decisions (Rank 4):** Its "Copying" section is about unintended **struct copies** (mutexes, pointer-receiver types, `bytes.Buffer`) ✅[^google-decisions]; none of Google's three pages discusses copying slices or maps passed into or returned from an API.
   - **Why this is not an open conflict:** Silence is not disagreement (KB-17 needs two sources that disagree), so Uber's rule stands uncontested among these guides. Teams still weigh it: defensive copying prevents aliasing bugs and data races in shared services at the cost of extra allocations on hot paths, and callers must document slice/map ownership either way.

### 6.2 Settled conflict: test assertion libraries (Rank 1 Go FAQ governs)

- **Governing position (Rank 1 + Rank 4):** The official Go FAQ explains that Go omits assertions both in production code and in `testing` because assertions encourage developers to treat errors lazily and abort tests prematurely instead of writing clear, contextual error checks ✅[^faq]. The Google Go Style Guide (Rank 4) reinforces this: avoid assertion libraries and custom `assertEqual` mini-DSLs, and use plain `if` checks with `t.Errorf`/`t.Fatalf` and `cmp.Diff` ✅[^google-decisions]. Go Code Review Comments (Rank 3) is milder: it warns that `assertFoo` helpers are tempting and must still produce useful error messages ✅[^crc].
- **Dissenting practice (Rank 4):** The Uber Go Style Guide uses `testify/require` and `testify/assert` (`require.NoError`, `assert.Equal`) in its own table-driven test examples ✅[^uber].
- **When the dissenting practice holds:** Teams that standardize on `testify` trade the standard library's zero-dependency plain Go syntax for shorter boilerplate; even then, distinguishing `require` (fatal setup preconditions) from `assert` (non-fatal checks) avoids premature test aborts.

### 6.3 Common pitfalls & misconceptions

| Pitfall / Misconception | What actually happens | How to avoid it |
|---|---|---|
| Returning `var s []Item` from a JSON API expecting `[]` | `encoding/json` marshals a `nil` slice as JSON `null`, which can break clients expecting an array ✅[^crc] | Convert at the JSON boundary (`if s == nil { s = []Item{} }`) or use a non-nil slice when the wire contract requires `[]` |
| Checking `if s == nil` to test emptiness | Fails on `[]T{}` or `s[:0]`, which are empty (`len == 0`) but non-nil ✅[^crc] ✅[^google-decisions] ✅[^uber] | Always test `len(s) == 0` |
| Assuming `gofmt` enforces style rules | `gofmt` normalizes syntax layout only; it does not check naming, stutter, `init()`, or defensive copying ✅[^effective-go] | Pair `gofmt` with `go vet`, staticcheck (`ST1003`, `ST1016`), and a written house rule for the open conflicts above |
| Using `init()` to register database connections or spawn workers | The work runs at package initialization, before `main` controls it (for example before flags are parsed), and leaves global state clients and tests cannot isolate ✅[^google-bp]; Uber forbids I/O and goroutines in `init()` ✅[^uber] | Construct dependencies explicitly in `main` / `run` (`go/packages-modules/project-layout-and-wiring.md`) |

## References
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living (originally 2009). Rank 1. Backs: §1, §2.2, §3.1, §3.4, §4, §5, §6.3. [^effective-go]
- [Frequently Asked Questions (FAQ)](https://go.dev/doc/faq) — Go team, living. Rank 1. Backs: §1, §6.2 (why Go omits assertions and testing assertion frameworks). [^faq]
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments) — Go Wiki, living. Rank 3. Backs: §2.2, §3.1, §3.2, §3.3, §3.4, §4, §5, §6.3. [^crc]
- [Go Style Guide](https://google.github.io/styleguide/go/guide) — Google, living (2022). Rank 4. Backs: §1, §2.1 (three-document hierarchy and five core principles), §6.1 (line length). [^google-guide]
- [Go Style Decisions](https://google.github.io/styleguide/go/decisions) — Google, living (2022). Rank 4. Backs: §2.1, §3.1–§3.4, §4, §5, §6.1 (copying), §6.2, §6.3. [^google-decisions]
- [Go Style Best Practices](https://google.github.io/styleguide/go/best-practices) — Google, living (2022). Rank 4. Backs: §1, §2.1, §3.4 (global state), §4, §5, §6.1 (option struct vs variadic options), §6.3. [^google-bp]
- [Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/style.md) — Uber, living. Rank 4. Backs: §1, §2.2, §3.2–§3.4, §4, §5, §6.1, §6.2, §6.3. [^uber]

## Related
- `go/best-practices/style-guides-comparison.md` — synthesized lookup catalog of consensus idioms and Google-vs-Uber divergences.
- `go/best-practices/code-style-and-naming.md` — lab-verified practices `GB-S1`–`GB-S6` (initialisms, receivers, error names, imports, `util`, `else` elimination).
- `go/best-practices/package-and-api-design.md` — exported API compatibility and functional options when zero is a valid setting (`GB-A1`–`GB-A6`).
- `go/best-practices/testing-design-and-doubles.md` — Go testing design conventions in full.
- `go/packages-modules/project-layout-and-wiring.md` — avoiding `init()` and globals through explicit application wiring.
