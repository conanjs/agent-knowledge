---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-11-30, linux/arm64 in the golang:1.27.4 image", "staticcheck 2026.2.2 (v0.8.2), revive v1.17.1, goimports from golang.org/x/tools v0.53.0"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [go, golang, best-practices, style, naming, initialisms, receiver-names, error-names, imports, goimports, package-names, staticcheck, revive, error-flow]
ranked-sources: true
---

# Go best practices: code style and naming

## Summary
**TL;DR:** Six style practices that `gofmt` does not settle, with the tools that check them in Go 1.27.4. The main surprise is what the checkers do not do by default: staticcheck's default set leaves out the initialism check (`userId` → `userID`) and the consistent-receiver check ✅[^lab] ✅[^staticcheck-config], revive reported ten style findings and still exited 0 ✅[^lab], and `goimports` sorted a module whose path has no dot (`lab/greet`) into the standard-library group until `-local` was set ✅[^lab].
**Use this when:** you name identifiers, receivers, errors and packages, group imports, shape an `if err != nil` flow, or set up the style checks of a Go project.
**Not this doc:** `gofmt` and layout → `go/introduction/toolchain-and-compatibility.md` and `go/fundamentals/lexical-elements-and-semicolons.md`; package naming basics and `internal/` → `go/packages-modules/packages-and-initialization.md`; doc comments → `code-documentation/doc-comments.md`; error-message wording → `go/best-practices/error-handling.md` (`GB-E2`); API shape and compatibility → `go/best-practices/package-and-api-design.md`.

## Scope
The catalog covers six practices, `GB-S1` to `GB-S6`. The tool behaviour ran in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, `go 1.27.4` in `go.mod`) with staticcheck 2026.2.2, revive v1.17.1 and goimports from `golang.org/x/tools` v0.53.0 ✅[^lab]. Style is convention: the sources are Effective Go, the Go blog and the tools' documentation.

How to read the **Applies** column: `always` (use it by default; the better form is as clear as the other).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Initialism | A word made of initials, such as URL, HTTP, ID | An acronym on a name badge, always printed the same way |
| Receiver name | The name of the value a method is called on, `c` in `func (c *Client) Do()` | The pronoun a story uses for its main character |
| Import group | A block of imports separated from the next by a blank line | Shelves in a pantry: staples, imported goods, home-made |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Let `gofmt` decide layout; brace on the same line; trailing commas | `go/introduction/toolchain-and-compatibility.md`, `go/fundamentals/lexical-elements-and-semicolons.md` |
| Package named after its directory, lower case, one word; names that read well after the package name; no `Get` prefix on getters | `go/packages-modules/packages-and-initialization.md` |
| Tagless `switch` instead of long `if`/`else if` chains | `go/fundamentals/control-flow-and-functions.md` |
| Watch for shadowed `err` from an inner `:=` | `go/fundamentals/declarations-types-and-constants.md` |
| Error strings lower case, no final punctuation; one fact per layer | `go/best-practices/error-handling.md` (`GB-E2`) |
| `0o600` for octal literals | `go/fundamentals/lexical-elements-and-semicolons.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-S1` | `userId`, `HttpClient`, `baseUrl`, `ServeHttp`, `MAX_RETRIES` | Initialisms in one case (`userID`, `HTTPClient`, `baseURL`, `ServeHTTP`), MixedCaps for constants; enable staticcheck ST1003 | always | ST1003 reported all six names, but only when enabled; the default staticcheck run did not ✅[^lab] |
| `GB-S2` | Receivers named `this` or `self`, or different names on methods of one type | One short name per type, used by every method (`c` for `*Client`); enable ST1016 | always | Default ST1006 reported `this` and `self`; opt-in ST1016 reported `seen 1x "c", 1x "self", 1x "this"` ✅[^lab] |
| `GB-S3` | `var NotFound = errors.New(…)`, error types named `BadInput` | Error variables `ErrNotFound`, error types `…Error` | always | ST1012 reported `error var NotFound should have name of the form ErrFoo` with the default checks ✅[^lab] |
| `GB-S4` | Standard-library, third-party and own-module imports in one block | Three groups: standard library, third party, own module; `goimports -local <module path>` | always | Without `-local`, `goimports` put `lab/greet` among standard-library imports; with `-local lab` it got its own group ✅[^lab] |
| `GB-S5` | Packages named `util`, `common`, `misc`, `helpers` | Name packages for what they provide (`retry`, `money`, `pgx`) and move helpers next to their users | always | The Go blog lists these as meaningless names that give clients no sense of the contents ✅[^blog-package-names] |
| `GB-S6` | `if err == nil { … long success path … } else { return err }` | Handle the error first and return; keep the success path unindented | always | Effective Go: error cases end in `return`, so the code needs no `else` ✅[^effective-go] |

## Lookup notes

### `GB-S1` Initialisms keep one case
**Prefer:** `userID`, `HTTPClient`, `baseURL`, `func (c *Client) URL() string`, `ServeHTTP`, `const maxRetries = 3`.
**Avoid:** `userId`, `HttpClient`, `baseUrl`, `Url()`, `ServeHttp`, `MAX_RETRIES`.
**Why:** staticcheck's ST1003 checks naming and initialisms, but its default configuration enables `"all"` except SA9003, ST1000, ST1003, ST1016, ST1020, ST1021, ST1022 and ST1023 ✅[^staticcheck-config].
**Evidence:** a file with these names: the default `staticcheck ./...` reported only ST1006, ST1012 and ST1005 findings; `staticcheck -checks inherit,ST1003,ST1016 ./...` added `should not use ALL_CAPS in Go names`, `var userId should be userID`, `type HttpClient should be HTTPClient`, `struct field baseUrl should be baseURL`, `method Url should be URL` and `method ServeHttp should be ServeHTTP` ✅[^lab]. revive v1.17.1 with no configuration reported the same names and the receiver and error findings (10 lines) and exited 0 ✅[^lab], so it does not fail a CI job unless configured to.
**Exceptions:** names generated from external schemas (protocol buffers) follow their generator; ST1003's initialism list is configurable ✅[^staticcheck-config].
**Check it:** `checks = ["inherit", "ST1003", "ST1016"]` in `staticcheck.conf`, or the same checks in golangci-lint.
**Mechanism:** `go/fundamentals/declarations-types-and-constants.md` (MixedCaps).

### `GB-S2` One receiver name per type, never `this` or `self`
**Prefer:** `func (c *Client) Do()`, `func (c *Client) Close()`.
**Avoid:** `func (this *Client) Do()`, `func (self *Client) Close()`, a third method using `cl`.
**Why:** staticcheck's ST1006 asks that a receiver name reflect the type's identity rather than a generic `this` or `self`, and ST1016 asks that methods on one type use the same receiver name ✅[^staticcheck-checks]; one short name reads the same in every method.
**Evidence:** default checks: `receiver name should be a reflection of its identity; don't use generic names such as "this" or "self" (ST1006)` on two methods; with ST1016: `methods on the same type should have the same receiver name (seen 1x "c", 1x "self", 1x "this")` ✅[^lab].
**Exceptions:** none.
**Check it:** ST1006 (default) and ST1016 (opt-in).
**Mechanism:** `go/methods-interfaces/methods-and-embedding.md`.

### `GB-S3` `ErrX` variables and `XError` types
**Evidence:** `var NotFound = errors.New("Not found.")` produced ST1012 (`error var NotFound should have name of the form ErrFoo`) and two ST1005 findings for the message ✅[^lab].
**Why:** the prefix and suffix tell a reader at the call site that `errors.Is(err, ErrNotFound)` compares a sentinel and `errors.AsType[*ParseError]` matches a type.
**Exceptions:** unexported sentinels use `errNotFound`.
**Check it:** ST1012 (in the default set) checks the names of error variables; no staticcheck check covers the names of error types, so review those by hand ✅[^staticcheck-checks].
**Mechanism:** `go/errors/errors-and-wrapping.md`.

### `GB-S4` Three import groups, with `-local` for your module
**Prefer:**
```go
import (
	"fmt"
	"os"

	"golang.org/x/sync/errgroup"

	"example.com/shop/internal/greet"
)
```
**Why:** `goimports -local` puts imports that begin with the given string after third-party packages ✅[^lab]; `gofmt` sorts imports only inside each group separated by blank lines ✅[^lab].
**Evidence:** module `lab`, imports `lab/greet`, `golang.org/x/sync/errgroup`, `strings`, `fmt`, `os` in one block: `gofmt` sorted them into one block with `golang.org/x/sync/errgroup` between `fmt` and `lab/greet`; `goimports` made two groups and kept `lab/greet` among `fmt`, `os` and `strings`; `goimports -local lab` made three groups, and the program still printed `HELLO, LAB` ✅[^lab].
**Exceptions:** none. A module path with a dot in its first element (`lab.example/fmtlab`) does not get a group of its own either: without `-local`, `goimports` puts every import whose first path element contains a dot in the third-party group, next to `golang.org/x/sync/errgroup` ✅[^goimports-src]. It looked like a group of its own only in a file with no other third-party import.
**Check it:** `goimports -local <module> -l .` prints nothing (wiring in `go/best-practices/tooling-and-ci.md`, `GB-L2`).
**Mechanism:** `go/packages-modules/packages-and-initialization.md`.

### `GB-S5` No `util`, `common` or `misc` packages
**Why:** such names give clients no sense of what the package contains, make the package hard to keep focused, and collect dependencies that slow compilation in large programs ✅[^blog-package-names].
**Evidence:** documentation only.
**Exceptions:** an `internal/testutil` package of test helpers is a common, narrow exception; keep it test-only.
**Check it:** search the module for `package util`, `package common`, `package misc`, `package helpers`.
**Mechanism:** `go/packages-modules/packages-and-initialization.md`.

### `GB-S6` Indent the error flow, not the success path
**Prefer:**
```go
f, err := os.Open(name)
if err != nil {
	return fmt.Errorf("open config: %w", err)
}
defer f.Close()
```
**Avoid:** `if err == nil { … } else { return err }`.
**Why:** Effective Go notes that error cases tend to end in `return`, so the resulting code needs no `else`, and the normal path runs down the page ✅[^effective-go].
**Evidence:** documentation only.
**Exceptions:** a short symmetric choice between two values.
**Check it:** revive's `early-return` rule reports this shape, `if c { … } else { … return }` ✅[^revive-rules]; it is not in revive's default rule set ✅[^revive-config], so enable it in the revive configuration (directly or through golangci-lint) if reviews keep raising it. revive's default `indent-error-flow` reports the other shape, an `if` block that ends in `return` followed by `else` ✅[^revive-rules].
**Mechanism:** `go/fundamentals/control-flow-and-functions.md`.

## Takeaways
- Enable staticcheck ST1003 and ST1016 explicitly: the default set does not check initialisms or receiver consistency. [rule-candidate]
- Name receivers with one short name per type, sentinels `ErrX`, error types `XError`. [rule-candidate]
- Group imports into standard library, third party and own module, with `goimports -local`. [rule-candidate]
- Configure revive to fail on findings if you use it; by default it exits 0.
- Avoid `util`/`common`/`misc` packages, and keep the success path unindented.

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-11-30, with staticcheck 2026.2.2, revive v1.17.1 and goimports from `golang.org/x/tools` v0.53.0 installed through the module proxy. Programs, scripts and outputs: `research/go/lab-2026-11/style-api/` (folders mapped in that lab's README.md). [^lab]
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living. Rank 1. Backs: `GB-S6`. [^effective-go]
- [Checks](https://staticcheck.dev/docs/checks/) — Staticcheck project, living. Rank 1. Backs: `GB-S2` (ST1006, ST1016), `GB-S3` (ST1012 is about error variables; no check names error types). [^staticcheck-checks]
- [Configuration](https://staticcheck.dev/docs/configuration/) — Staticcheck project, living. Rank 1. Backs: Summary, `GB-S1` (default checks, initialisms list). [^staticcheck-config]
- [internal/imports/fix.go at v0.53.0](https://github.com/golang/tools/blob/v0.53.0/internal/imports/fix.go) — Go team, golang.org/x/tools v0.53.0. Rank 1. Backs: `GB-S4` (`importToGroup`: a `-local` prefix gives group 3, a dot in the first path element group 1, the third-party group). [^goimports-src]
- [revive rule descriptions at v1.17.1](https://github.com/mgechev/revive/blob/v1.17.1/RULES_DESCRIPTIONS.md) — revive project, v1.17.1. Rank 1. Backs: `GB-S6` (`early-return`, `indent-error-flow`). [^revive-rules]
- [revive config/config.go at v1.17.1](https://github.com/mgechev/revive/blob/v1.17.1/config/config.go) — revive project, v1.17.1. Rank 1. Backs: `GB-S6` (`defaultRules` holds `IndentErrorFlowRule`, not `EarlyReturnRule`). [^revive-config]
- [Package names](https://go.dev/blog/package-names) — Sameer Ajmani, Go blog, 2015. Rank 4. Backs: `GB-S5`. [^blog-package-names]

## Related
- `go/best-practices/package-and-api-design.md` — the shape of exported APIs.
- `go/best-practices/tooling-and-ci.md` — running the checks in CI.
- `go/tooling/static-analysis-and-linters.md` — staticcheck and golangci-lint.
- `code-documentation/doc-comments.md` — doc comment conventions.
