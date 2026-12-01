---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-12-01, linux/arm64 in the golang:1.27.4 image", "staticcheck 2026.2.2 (v0.8.2)"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [go, golang, best-practices, api-design, compatibility, interfaces, embedding, functional-options, zero-value, deprecation, packages]
ranked-sources: true
---

# Go best practices: package and API design

## Summary
**TL;DR:** Six practices for exported Go APIs, focused on changes that break other people's code without breaking yours. In Go 1.27.4, adding one method to an exported interface stopped a client's type from compiling, and adding a `[]string` field to a struct turned the client's `a == b` into a compile error ✅[^lab]. Embedding `sync.Mutex` in an exported struct quietly published `Lock`, `TryLock` and `Unlock` as part of the type's API ✅[^lab].
**Use this when:** you design or change the exported surface of a Go package: interfaces, structs, constructors and options, embedded types, deprecations.
**Not this doc:** methods, method sets and embedding rules → `go/methods-interfaces/methods-and-embedding.md`; interfaces and the typed-nil trap → `go/methods-interfaces/interfaces.md`; package layout, `internal/` and `init` → `go/packages-modules/packages-and-initialization.md`; `/v2` module paths → `go/packages-modules/modules-and-dependencies.md`; generics or interfaces → `go/generics/type-parameters-and-constraints.md`; naming → `go/best-practices/code-style-and-naming.md`.

## Scope
The catalog covers six practices, `GB-A1` to `GB-A6`. The breaking changes ran as "version 1" and "version 2" of a package `lib` used by a package `client` in one module, in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, `go 1.27.4` in `go.mod`) ✅[^lab]. Across module boundaries the same changes break the same way, at the importer's build.

How to read the **Applies** column: `library` (packages other code imports, inside or outside your module), `always` (use it by default).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Exported API | Every exported name, method, field and their behaviour that other packages can use | The menu a restaurant promises, not its kitchen |
| Breaking change | A change after which existing correct client code no longer compiles or behaves differently | Moving the restaurant's entrance overnight |
| Consumer-side interface | An interface declared by the package that uses a behaviour, listing only what it calls | A job advert listing only the skills the job needs |
| Functional option | A function value passed to a constructor that sets one setting | Ticking boxes on an order form instead of filling every field |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Design types so their zero value is usable (the lab confirmed a nil map field panics on write: `assignment to entry in nil map` ✅[^lab]) | `go/fundamentals/declarations-types-and-constants.md` |
| Enumerations with `iota` start at 1 when zero means "unset" | `go/fundamentals/declarations-types-and-constants.md` |
| Pointer receivers on all methods if any needs one | `go/methods-interfaces/methods-and-embedding.md` |
| Return `nil`, not a typed nil pointer, as an interface; unexported type behind an exported interface | `go/methods-interfaces/interfaces.md` |
| Put supporting packages under `internal/`; avoid `init` with side effects | `go/packages-modules/packages-and-initialization.md` |
| Use keyed struct literals for other packages' types | `go/introduction/toolchain-and-compatibility.md` |
| Change the module path to `/vN` for a breaking major version | `go/packages-modules/modules-and-dependencies.md` |
| Take an interface parameter when a generic function only calls methods | `go/generics/type-parameters-and-constraints.md` |
| `context.Context` as the first parameter, never stored in a struct | `go/concurrency/context-and-cancellation.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-A1` | A large interface exported by the package that implements it, "for mocking" | Return concrete types; let consumers declare small interfaces with only the methods they call | library | The Google Go Style Guide: the consumer defines the interface ✅[^google-decisions]; the Go blog: concrete return types can gain methods without breaking users ✅[^blog-compat] |
| `GB-A2` | A new method added to an exported interface that callers implement | Add a new interface (or an optional method checked with a type assertion) instead | library | Adding `Delete` to `lib.Store` broke the client: `memStore does not implement lib.Store (missing method Delete)` ✅[^lab] |
| `GB-A3` | A slice, map or function field added to an exported struct that callers compare | Keep value structs comparable; for structs that must stay free to change, add a zero-size non-comparable field from the start | library | Adding `Tags []string` to `lib.Point` broke `a == b`: `struct containing []string cannot be compared` ✅[^lab] |
| `GB-A4` | `sync.Mutex`, a client or a base type embedded in an exported struct | Use a named, unexported field unless the embedded type's whole method set is meant to be your API | library | `*Cache` with an embedded `sync.Mutex` exported `Lock`, `TryLock`, `Unlock`; with a `mu` field, only `Get` ✅[^lab] |
| `GB-A5` | A constructor with a `Config` struct where zero is a meaningful setting (0 retries, 0 timeout) | Functional options, or explicit fields (pointers, `Set…` flags), when zero must be expressible | library | Asking for 0 retries: options gave 0, the config struct gave the default 3; both constructors made 1 allocation ✅[^lab] |
| `GB-A6` | An exported function, type or field that should no longer be used | Keep it, and add a doc paragraph starting `Deprecated:` that names the replacement | library | A `Deprecated:` paragraph is the convention tools read ✅[^doc-comment]; staticcheck SA1019 reports uses ✅[^staticcheck] |

## Lookup notes

### `GB-A1` Accept interfaces, return concrete types
**Prefer:**
```go
// package billing (the consumer)
type invoiceStore interface {
	Invoice(ctx context.Context, id string) (Invoice, error)
}
func NewService(s invoiceStore) *Service { … }

// package pgstore (the producer)
func New(db *sql.DB) *Store { … } // concrete type with many methods
```
**Why:** the Google Go Style Guide says the consumer of an interface should define it, with only the methods it uses, and that functions should take interfaces and return concrete types ✅[^google-decisions]; the Go blog adds that concrete return types let a module add methods later without breaking users ✅[^blog-compat].
**Evidence:** documentation; `GB-A2` shows the break that a producer-side interface invites.
**Exceptions:** the interface is the product: a protocol many packages implement (`io.Reader`, `http.Handler`), which the producer exports ✅[^google-decisions].
**Check it:** an exported interface with one implementation in the same package is a candidate for removal.
**Mechanism:** `go/methods-interfaces/interfaces.md`.

### `GB-A2` Never add methods to an exported interface others implement
**Prefer:**
```go
type Store interface{ Get(key string) (string, bool) }
type Deleter interface{ Delete(key string) }   // new, separate
if d, ok := s.(Deleter); ok { d.Delete(k) }     // use it when available
```
**Why:** the Go blog's compatibility advice is to define a new interface with the new method and check for it dynamically, because adding a method to `io.Reader` would break all its implementers ✅[^blog-compat].
**Evidence:** `client` implemented `lib.Store` with a `memStore` map and asserted it with `var _ lib.Store = memStore{}`; version 2 of `lib` added `Delete(key string)`, and `go build ./client` failed: `cannot use memStore{} … as lib.Store value …: memStore does not implement lib.Store (missing method Delete)` ✅[^lab].
**Exceptions:** an interface only your own package implements (then unexport it); a new major version.
**Check it:** keep a test double in a `_test` package that implements the interface; it stops compiling when a method is added.
**Mechanism:** `go/methods-interfaces/interfaces.md`.

### `GB-A3` Do not make a comparable struct non-comparable
**Prefer:** keep fields of value types (`Point{X, Y int}`) comparable; for a struct you want free to grow, add `_ [0]func()` (or a named `doNotCompare` type) from version 1.
**Why:** a struct whose fields are all comparable is comparable; adding a field of a non-comparable type makes it non-comparable and breaks code that compares values; the zero-length `[0]func()` field takes no space and prevents comparison from the start ✅[^blog-compat].
**Evidence:** `client.Same(a, b lib.Point) bool { return a == b }` compiled against version 1; with `Tags []string` added it failed: `invalid operation: a == b (struct containing []string cannot be compared)` ✅[^lab].
**Exceptions:** structs that already hold a slice, map or function; a non-comparable struct also cannot be a map key ✅[^blog-compat].
**Check it:** a test that compares two values of each exported value struct (it stops compiling when someone breaks comparability).
**Mechanism:** `go/data-types/structs-and-pointers.md`.

### `GB-A4` Embed only what you mean to export
**Prefer:**
```go
type Cache struct {
	mu sync.Mutex
	m  map[string]string
}
```
**Avoid:** `type Cache struct { sync.Mutex; m map[string]string }` in an exported type.
**Why:** embedding promotes the embedded type's methods into the outer type's method set (`go/methods-interfaces/methods-and-embedding.md`), so callers can lock your cache from outside and you can never remove the methods.
**Evidence:** `reflect` listed `*emb.Cache` exported methods `[Lock TryLock Unlock]` and `*emb.SafeCache` `[Get]` ✅[^lab]. staticcheck reported the embedding version's unused field `m` (U1000) but said nothing about the promoted lock ✅[^lab].
**Exceptions:** a wrapper that is meant to be the embedded type plus a little (`bufio.ReadWriter` embeds `*Reader` and `*Writer` on purpose).
**Check it:** `go doc <pkg>.<Type>` lists promoted methods; review every embedded field in an exported struct.
**Mechanism:** `go/methods-interfaces/methods-and-embedding.md`.

### `GB-A5` Options when zero is a real setting
**Prefer:**
```go
func NewServer(addr string, opts ...Option) *Server
func WithRetries(n int) Option { return func(s *Server) { s.retries = n } }
srv := NewServer(":8080", WithRetries(0)) // 0 means 0
```
**Why:** in a plain `Config` struct, an unset field and an explicit zero look the same, so a constructor that fills defaults for zero cannot tell them apart.
**Evidence:** `NewWithOptions("x", WithRetries(0)).Retries()` returned 0; `NewWithConfig("x", Config{Retries: 0}).Retries()` returned 3. `testing.AllocsPerRun` measured 1 allocation per call for both constructors ✅[^lab], so cost does not decide between them.
**Exceptions:** configurations loaded from files (a struct maps directly to YAML or JSON); settings where zero is never valid. A struct with pointer fields (`Retries *int`) or `new(0)` (Go 1.26) also expresses an explicit zero.
**Check it:** for each defaulted field, ask whether a caller could want the zero value.
**Mechanism:** `go/data-types/structs-and-pointers.md` (`new(expr)`).

### `GB-A6` Deprecate, do not delete
**Prefer:**
```go
// Old returns the legacy score.
//
// Deprecated: use New, which handles negative inputs.
func Old() int
```
**Why:** paragraphs starting with `Deprecated: ` are deprecation notices; some tools warn when deprecated identifiers are used and pkg.go.dev hides their documentation by default ✅[^doc-comment]; staticcheck SA1019 reports uses of deprecated functions, variables, constants and fields ✅[^staticcheck].
**Evidence:** in the lab, a call to a deprecated function from another package of the same module produced no SA1019 finding ✅[^lab]; check the warning from an importing module, not from the package's own module.
**Exceptions:** a new major version (`/v2`) may delete what `v1` deprecated.
**Check it:** staticcheck SA1019 in importing modules; `go doc` shows the notice.
**Mechanism:** `code-documentation/doc-comments.md`.

## Takeaways
- Return concrete types; let consumers define small interfaces. [rule-candidate]
- Never add a method to an exported interface that others implement; add a new interface. [rule-candidate]
- Never add a slice, map or function field to an exported comparable struct. [rule-candidate]
- Do not embed types in exported structs unless their whole method set belongs to your API. [rule-candidate]
- Use options or explicit fields when zero is a valid setting; mark old APIs `Deprecated:` instead of deleting them.

## Verification status
- Verified: 26 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-12-01: packages `lib`, `client`, `emb` and `opts` in one module, `lib` edited to "version 2" and rebuilt, staticcheck 2026.2.2. [^lab]
- [Go Doc Comments](https://go.dev/doc/comment) — Go team, living. Rank 1. Backs: `GB-A6`. [^doc-comment]
- [Staticcheck checks](https://staticcheck.dev/docs/checks/) — Staticcheck project, living. Rank 1. Backs: `GB-A6` (SA1019). [^staticcheck]
- [Keeping Your Modules Compatible](https://go.dev/blog/module-compatibility) — Jean Barkhuysen and Jonathan Amsterdam, Go blog, 2020. Rank 4. Backs: `GB-A1`, `GB-A2`, `GB-A3`. [^blog-compat]
- [Go Style Decisions](https://google.github.io/styleguide/go/decisions) — Google, living. Rank 4. Backs: `GB-A1` (interfaces belong to the consumer; accept interfaces, return concrete types). [^google-decisions]

## Related
- `go/best-practices/code-style-and-naming.md` — naming.
- `go/methods-interfaces/interfaces.md` — interface mechanics.
- `go/packages-modules/modules-and-dependencies.md` — versions and `/v2`.
- `software-design/index.md` — design principles across languages.
