---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-12-01, linux/arm64 in the golang:1.27.4 image; review re-run of 2026-12-02, linux/amd64", "staticcheck 2026.2.2 (v0.8.2)", "apidiff from golang.org/x/exp v0.0.0-20261201173642-769317750722", "cross-module lab research/go/api-compat-lab: linux/amd64 in golang:1.27.4 on 2026-12-02, and Windows 11 x64 native (Smart App Control off), Go 1.27.4 windows/amd64, on 2026-12-03", "gorelease from golang.org/x/exp v0.0.0-20261201173642-769317750722; release lab research/go/go-api-evolution-comments-2026-12-14: linux/amd64 in golang:1.27.4, offline file-based module proxy, 2026-12-14", "retract directive: Go ≥ 1.16; module deprecation in go list -m -u: Go ≥ 1.17"]
last-verified: 2026-12-14
last-updated: 2026-12-14
tags: [go, golang, best-practices, api-design, compatibility, interfaces, embedding, functional-options, zero-value, deprecation, packages, gorelease, retract, module-deprecation, major-version, semver]
ranked-sources: true
---

# Go best practices: package and API design

## Summary
**TL;DR:** Ten practices for exported Go APIs and their releases, focused on changes that break other people's code without breaking yours. In Go 1.27.4, adding one method to an exported interface stopped a client's type from compiling, and adding a `[]string` field to a struct turned the client's `a == b` into a compile error ✅[^lab]. Embedding `sync.Mutex` in an exported struct quietly published `Lock`, `TryLock` and `Unlock` as part of the type's API ✅[^lab]. At release time, gorelease exited 1 on a function removed from a v1 module and suggested `v1.1.0` for an added one; a retracted version kept building while `go get` warned about it ✅[^evo].
**Use this when:** you design or change the exported surface of a Go package (interfaces, structs, constructors and options, embedded types, deprecations), or release a module version: choosing the version number, retracting a bad release, deprecating a module, starting a `/v2`.
**Not this doc:** methods, method sets and embedding rules → `go/methods-interfaces/methods-and-embedding.md`; interfaces and the typed-nil trap → `go/methods-interfaces/interfaces.md`; package layout, `internal/` and `init` → `go/packages-modules/packages-and-initialization.md`; the `/vN` path rule, MVS and reading a module's retractions → `go/packages-modules/modules-and-dependencies.md`; generics or interfaces → `go/generics/type-parameters-and-constraints.md`; naming → `go/best-practices/code-style-and-naming.md`.

## Scope
The catalog covers ten practices, `GB-A1` to `GB-A10`. The breaking changes ran as "version 1" and "version 2" of a package `lib` used by a package `client` in one module, in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, `go 1.27.4` in `go.mod`) ✅[^lab]. Across module boundaries the same changes break the same way, at the importer's build: a second module that used the library through a `replace` directive failed to build with the same compiler messages, on linux/amd64 and on Windows 11 x64 native ✅[^compat]. The same lab ran `apidiff` on each change ✅[^compat]. The release practices `GB-A7` to `GB-A10` ran on 2026-12-14 with every module version in a file-based module proxy built inside the container, offline (`--network none`), linux/amd64 ✅[^evo].

How to read the **Applies** column: `library` (packages other code imports, inside or outside your module), `always` (use it by default), `release` (when you tag a version of a module that others require).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Exported API | Every exported name, method, field and their behaviour that other packages can use | The menu a restaurant promises, not its kitchen |
| Breaking change | A change after which existing correct client code no longer compiles or behaves differently | Moving the restaurant's entrance overnight |
| Consumer-side interface | An interface declared by the package that uses a behaviour, listing only what it calls | A job advert listing only the skills the job needs |
| Functional option | A function value passed to a constructor that sets one setting | Ticking boxes on an order form instead of filling every field |
| Retraction | A `retract` line, in a later release, saying an earlier version should not be used; that version stays downloadable | A product recall notice: the product is still in homes, but shops stop selling it |
| Module deprecation | A `// Deprecated:` comment above the `module` line of the latest release, saying the whole module is replaced | A "discontinued, see model X" sign on a shelf |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Design types so their zero value is usable (the lab confirmed a nil map field panics on write: `assignment to entry in nil map` ✅[^lab]) | `go/fundamentals/declarations-types-and-constants.md` |
| Enumerations with `iota` start at 1 when zero means "unset" | `go/fundamentals/declarations-types-and-constants.md` |
| Pointer receivers on all methods if any needs one | `go/methods-interfaces/methods-and-embedding.md` |
| Return `nil`, not a typed nil pointer, as an interface; unexported type behind an exported interface | `go/methods-interfaces/interfaces.md` |
| Put supporting packages under `internal/`; avoid `init` with side effects | `go/packages-modules/packages-and-initialization.md` |
| Use keyed struct literals for other packages' types | `go/introduction/toolchain-and-compatibility.md` |
| Change the module path to `/vN` for a breaking major version; build both majors together (`GB-A10` adds what happens to their types) | `go/packages-modules/modules-and-dependencies.md` |
| Read a dependency's retractions with `go list -m -retracted -versions` and `go list -m -u` (`GB-A8` covers publishing one) | `go/packages-modules/modules-and-dependencies.md` |
| Take an interface parameter when a generic function only calls methods | `go/generics/type-parameters-and-constraints.md` |
| `context.Context` as the first parameter, never stored in a struct | `go/concurrency/context-and-cancellation.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-A1` | A large interface exported by the package that implements it, "for mocking" | Return concrete types; let consumers declare small interfaces with only the methods they call | library | The Google Go Style Guide: the consumer defines the interface ✅[^google-decisions]; the Go blog: concrete return types can gain methods without breaking users ✅[^blog-compat] |
| `GB-A2` | A new method added to an exported interface that callers implement | Add a new interface (or an optional method checked with a type assertion) instead | library | Adding `Delete` to `lib.Store` broke the client: `memStore does not implement lib.Store (missing method Delete)` ✅[^lab]; across modules, apidiff reported the added method as incompatible ✅[^compat] |
| `GB-A3` | A slice, map or function field added to an exported struct that callers compare | Keep value structs comparable; for structs that must stay free to change, add a zero-size non-comparable field from the start | library | Adding `Tags []string` to `lib.Point` broke `a == b`: `struct containing []string cannot be compared` ✅[^lab]; across modules, apidiff reported `Point: old is comparable, new is not` ✅[^compat] |
| `GB-A4` | `sync.Mutex`, a client or a base type embedded in an exported struct | Use a named, unexported field unless the embedded type's whole method set is meant to be your API | library | `*Cache` with an embedded `sync.Mutex` exported `Lock`, `TryLock`, `Unlock`; with a `mu` field, only `Get` ✅[^lab] |
| `GB-A5` | A constructor with a `Config` struct where zero is a meaningful setting (0 retries, 0 timeout) | Functional options, or explicit fields (pointers, `Set…` flags), when zero must be expressible | library | Asking for 0 retries: options gave 0, the config struct gave the default 3; both constructors made 1 allocation ✅[^lab] |
| `GB-A6` | An exported function, type or field that should no longer be used | Keep it, and add a doc paragraph starting `Deprecated:` that names the replacement | library | A `Deprecated:` paragraph is the convention tools read ✅[^doc-comment]; staticcheck SA1019 reports uses ✅[^staticcheck]: from another package of the same module and from a second module, but not from the declaring package ✅[^compat] |
| `GB-A7` | A release number chosen by guesswork, or a CI step that runs apidiff and ignores that it exits 0 even when it reports incompatible changes | Run `gorelease -base=<last release>` before tagging; gate the release on `gorelease -base=<last release> -version=<proposed>` | release | A function removed from a v1 module: `Cannot suggest a release version.`, exit 1; a function added: `Suggested version: v1.1.0`, and `-version=v1.0.1` exited 1 ✅[^evo] |
| `GB-A8` | A broken version already published (tagged, cached by a proxy) | Keep it available; publish a higher version whose `go.mod` has `retract vX.Y.Z // reason`; to withdraw the newest version, let the new release retract itself too | release | After `retract v1.0.1 // …`, `go list -m -versions` hid v1.0.1, `go get …@v1.0.1` printed `retracted by module author: <reason>`, and a build on v1.0.1 still succeeded ✅[^evo] |
| `GB-A9` | A whole module replaced by another module | Tag one more release with `// Deprecated: use <new module> instead.` above the `module` line | release | `go get` of the old v1.0.0 printed `module example.com/oldlog is deprecated: …`, read from v1.1.0; `go vet` and staticcheck said nothing about it ✅[^evo] |
| `GB-A10` | A breaking change that cannot be avoided | Release it under a new module path `/vN`; expect callers to hold both majors, whose types do not mix | library | A v2 `Point` passed to a v1 function did not compile; a v1 rebuilt on v2 with `type Point = shapev2.Point` compiled, broke a type switch over both, and gorelease called it incompatible ✅[^evo] |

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
**Exceptions:** the interface is the product: a protocol many packages implement (`io.Reader`, `http.Handler`), which the producer exports ✅[^google-decisions]; an interface returned for encapsulation, such as `error`, or by command, chaining, factory and strategy patterns, which the same guide accepts; it calls the rule an adage ✅[^google-decisions]; a type that exists only to implement an interface, kept unexported behind a constructor that returns the interface (`go/methods-interfaces/interfaces.md`).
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
**Evidence:** `client` implemented `lib.Store` with a `memStore` map and asserted it with `var _ lib.Store = memStore{}`; version 2 of `lib` added `Delete(key string)`, and `go build ./client` failed: `cannot use memStore{} … as lib.Store value …: memStore does not implement lib.Store (missing method Delete)` ✅[^lab]. Across modules: version 2 of module `example.com/api` added `Put(key, value string) error` to `Store`; `apidiff` printed `Incompatible changes:` `- Store.Put: added`, and a client module that implemented `Store` failed to build with `mem does not implement ... Store (missing method Put)`, the same on linux/amd64 and Windows 11 x64 native ✅[^compat]. apidiff's rules call adding a method to an interface without an unexported method incompatible, because client code can implement such an interface ✅[^apidiff-readme].
**Exceptions:** an interface only your own package implements (then unexport it); a new major version.
**Check it:** keep a test double in a `_test` package that implements the interface; it stops compiling when a method is added. Between releases, `apidiff -incompatible` on the old and new package lists the change; it exits 0 even when it prints incompatible changes ✅[^compat][^apidiff-main], so a CI step must fail on non-empty output.
**Mechanism:** `go/methods-interfaces/interfaces.md`.

### `GB-A3` Do not make a comparable struct non-comparable
**Prefer:** keep fields of value types (`Point{X, Y int}`) comparable; for a struct you want free to grow, add `_ [0]func()` (or a named `doNotCompare` type) as its first field from version 1; as the last field it adds padding: `struct{X, Y int}` grew from 16 to 24 bytes on amd64 ✅[^rerun].
**Why:** a struct whose fields are all comparable is comparable; adding a field of a non-comparable type makes it non-comparable and breaks code that compares values; the zero-length `[0]func()` field takes no space and prevents comparison from the start ✅[^blog-compat].
**Evidence:** `client.Same(a, b lib.Point) bool { return a == b }` compiled against version 1; with `Tags []string` added it failed: `invalid operation: a == b (struct containing []string cannot be compared)` ✅[^lab]. Across modules, with `Point{X, Y int}` gaining `Tags []string`: `apidiff` printed `Incompatible changes:` `- Point: old is comparable, new is not` and `Compatible changes:` `- Point.Tags: added`, and the client module's `a == b` failed with the same message, on linux/amd64 and Windows 11 x64 native ✅[^compat]. Adding a comparable field (`Timeout time.Duration` to `Config`) was reported as compatible, yet the client's unkeyed literal `Config{"localhost:1"}` failed with `too few values in struct literal` ✅[^compat]: apidiff deliberately ignores unkeyed struct literals ✅[^apidiff-readme].
**Exceptions:** structs that already hold a slice, map or function; a non-comparable struct also cannot be a map key ✅[^blog-compat].
**Check it:** a test that compares two values of each exported value struct (it stops compiling when someone breaks comparability); `apidiff -incompatible` between releases, failing CI on any output ✅[^compat].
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
**Check it:** review every embedded field in an exported struct. `go doc <pkg>.<Type>` shows the embedded field in the struct declaration but does not list the methods it promotes, and `go doc ./emb Cache.Lock` failed with `no method or field Cache.Lock` ✅[^rerun]; a `reflect` listing of the method set, as in the lab, shows them.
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
**Evidence:** in the first lab, a call to a deprecated function from another package of the same module produced no SA1019 finding ✅[^lab]. The module path decides this, not the module boundary. With module path `lab.example/apilab`, the same call from a package `user` was reported: `lab.example/apilab/depr.Old is deprecated: use New, which handles negative inputs.  (SA1019)`, exit 1; with the dot-less module path `apilab`, staticcheck reported nothing, from the same module and from a second module `example.com/other` that imported `apilab/depr` ✅[^rerun]. Of the packages that use a deprecated object, staticcheck skips only the declaring package and its test packages; it also skips a use inside a function that is itself deprecated. It treats an import path with no dot as standard library, which it flags only when its own standard-library table lists the object ✅[^sa1019-src]. With dotted module paths (`example.com/lib`, `example.com/importer`), a later lab put the caller in four places: inside package `lib` no report; from package `lib/internalcaller` of the same module, from a second module through a `replace` directive, and from that module with both in one `go.work`, each reported `example.com/lib.Old is deprecated: use New, which takes the name to greet.  (SA1019)` with exit 1; `go vet ./...` reported nothing (exit 0). The output was the same in the linux/amd64 container and on Windows 11 x64 native, apart from `\` in file paths ✅[^compat]. apidiff listed only `New: added` for the same change and said nothing about the deprecation ✅[^compat]. The checks page names functions, variables, constants and fields ✅[^staticcheck], and SA1019 also reported the import of a package whose package doc comment starts a `Deprecated:` paragraph: `example.com/oldlog/legacy is deprecated: use package example.com/oldlog instead.  (SA1019)` ✅[^evo].
**Exceptions:** a new major version (`/v2`) may delete what `v1` deprecated.
**Check it:** staticcheck SA1019 on the packages that use the deprecated one, in the same module or another; it reports nothing for a module path without a dot ✅[^rerun]. In the editor, gopls's `deprecated` analyzer, on by default, looks for deprecated symbols and package imports ✅[^gopls] (not run in the lab). `go doc` shows the notice. A whole module is deprecated in `go.mod` instead (`GB-A9`).
**Mechanism:** `code-documentation/doc-comments.md`.

### `GB-A7` Let gorelease propose the version
**Prefer:**
```console
$ gorelease -base=v1.0.0                   # what changed, and the lowest valid next version
$ gorelease -base=v1.0.0 -version=v1.1.0   # release gate: exit 1 when v1.1.0 does not fit the changes
```
**Why:** gorelease, an experimental tool in `golang.org/x/exp`, compares the public API and dependencies of the checked-out module with a base version; given a proposed version it says whether the changes fit semantic versioning, and without one it suggests the lowest version that does. With no visible API change it accepts a minor or patch increment, with only compatible changes a minor one; from v1 on, incompatible changes make it exit non-zero and need a new module path, while at v0 they do not change the exit status ✅[^gorelease]. apidiff exits 0 even when it reports incompatible changes (`GB-A2`); gorelease's exit status is the verdict.
**Evidence:** module `example.com/calc` v1.0.0 (`Add`, `Sub`) in the file proxy, the next state in a git repository ✅[^evo]:

| Change | Command | Output (summary) | Exit |
|---|---|---|---|
| Body only | `gorelease -base=v1.0.0` | `Suggested version: v1.0.1` | 0 |
| `Mul` added | `gorelease -base=v1.0.0` | `Mul: added` under `## compatible changes`; `Suggested version: v1.1.0` | 0 |
| `Mul` added | `… -version=v1.0.1` | `v1.0.1 is not a valid semantic version for this release.` | 1 |
| `Mul` added | `gorelease` | `Inferred base version: v1.0.0`; `Suggested version: v1.1.0` | 0 |
| `Sub` removed | `gorelease -base=v1.0.0` | `Sub: removed` under `## incompatible changes`; `Cannot suggest a release version.` | 1 |
| `Sub` removed | `… -version=v1.1.0` | `v1.1.0 is not a valid semantic version for this release.` | 1 |
| `Sub` removed in `example.com/calc0` v0.3.0 | `gorelease -base=v0.3.0` | `Suggested version: v0.4.0` | 0 |
| `Sub` removed in module `example.com/calc/v2` | `-base=example.com/calc@v1.0.0 -version=v2.0.0` | `v2.0.0 is a valid semantic version for this release.` | 0 |

**Exceptions:** gorelease did not check whether its suggestion was already taken: with `example.com/greet` v1.1.0 and v1.1.1 published and retracted, it inferred base v1.0.2, suggested `v1.1.0`, the retracted existing version, and accepted `-version=v1.1.0` ✅[^evo] (the versions were only in the proxy; the scenario's repository had no tags). Look at `go list -m -retracted -versions <module>` before tagging. Pin it like any tool (`go/best-practices/tooling-and-ci.md`, `GB-L4`).
**Check it:** `gorelease -base=<last tag> -version=<proposed>` in the release job; a non-zero exit stops the tag.
**Mechanism:** `go/packages-modules/modules-and-dependencies.md` (versions, `/vN`).

### `GB-A8` Retract a bad version, never delete it
**Prefer:**
```text
// go.mod of v1.1.1, the release that carries the retractions
retract (
	v1.0.1 // Hello returns an empty string; use v1.0.2 or later.
	[v1.1.0, v1.1.1] // v1.1.0 was tagged from a test branch; v1.1.1 only carries this retraction.
)
```
**Why:** retracted versions should stay available in repositories and proxies so builds that depend on them keep working; users do not upgrade to them automatically and are told when they check for updates or update the module. To retract, the author adds the directive and publishes a newer version, higher than every other, because the `go` command applies the retractions of the version `go list -m -retracted <module>@latest` shows; a version may retract itself, and `@latest` then resolves to a lower version. Each `retract` should carry a comment with the rationale, which the `go` command may show ✅[^modref].
**Evidence:** greet v1.0.0 to v1.1.1, with the block above in v1.1.1 ✅[^evo]:

| Command | Result |
|---|---|
| `go list -m -versions example.com/greet` | `v1.0.0 v1.0.2`; with `-retracted`, all five |
| `go list -m example.com/greet@latest` | `v1.0.2`; with `-retracted`, `v1.1.1 (retracted)` |
| `go get example.com/greet@v1.0.1` | `go: warning: example.com/greet@v1.0.1: retracted by module author: Hello returns an empty string; use v1.0.2 or later.` and a hint to run `go get example.com/greet@latest`; exit 0 |
| `go build`, `go run .`, `go mod tidy` on v1.0.1 | exit 0, no warning |
| `go list -m -u example.com/greet` on v1.0.1 | `example.com/greet v1.0.1 (retracted) [v1.0.2]` |
| `go list -m -u` on v1.1.0, above `@latest` | `example.com/greet v1.1.0 (retracted)`, no update offered |
| `go get …@upgrade`, `go get -u ./...` on v1.1.0 | the warning; the module stayed at v1.1.0 |
| `go get example.com/greet@latest` on v1.1.0 | `go: downgraded example.com/greet v1.1.0 => v1.0.2` |

**Exceptions:** a retraction moves nobody: builds keep the retracted version, and `-u` keeps one above `@latest`, so the warning's `go get <module>@latest` is the user's step.
**Check it:** `go list -m -u all` marks a retracted dependency: `example.com/greet v1.0.1 (retracted) [v1.0.2]` ✅[^evo]; reading a public module's retractions is in `go/packages-modules/modules-and-dependencies.md`.
**Mechanism:** `go/packages-modules/modules-and-dependencies.md` (`retract`, MVS).

### `GB-A9` Deprecate a whole module in its `go.mod`
**Prefer:** in one more release,
```text
// Deprecated: use example.com/newlog instead; v1.1.0 is the last release.
module example.com/oldlog
```
and `Deprecated:` doc paragraphs (`GB-A6`) for single packages or identifiers.
**Why:** a comment block with a paragraph starting `Deprecated:` just before the `module` directive (or after it on the same line) deprecates the module; the `go` command reads it from the `go.mod` of the `@latest` version, without considering retractions; it covers all minor versions, a `/v2` or later is a separate module, and a single version cannot be deprecated (retract it instead); `go get` warns for deprecated modules needed by the named packages, and `go list -m -u` checks the whole build list ✅[^modref].
**Evidence:** `example.com/oldlog` with v1.1.0 deprecated: `go get example.com/oldlog@v1.0.0` printed `go: module example.com/oldlog is deprecated: use example.com/newlog instead; v1.1.0 is the last release.`, though the `go.mod` of v1.0.0 has no such comment; `go build ./...` and `go vet ./...` printed nothing; `go list -m -u all` printed `example.com/oldlog v1.0.0 [v1.1.0] (deprecated)` and `-json` a `Deprecated` field; staticcheck reported only the deprecated package `legacy` (`GB-A6`), nothing about the module ✅[^evo].
**Exceptions:** the author may change or remove the message in a higher release ✅[^modref].
**Check it:** `go list -m -u all | grep '(deprecated)'` in a scheduled job.
**Mechanism:** `go/packages-modules/modules-and-dependencies.md` (the `module` directive).

### `GB-A10` A breaking change is a new module: plan for both majors in one build
**Prefer:** `module example.com/shape/v2`, with the imports inside the module changed to `example.com/shape/v2/...`, and v1 kept for its users.
**Why:** from v2 a breaking change needs a new module path ending in `/vN`, and the two majors are then separate modules that one build can hold; the rule and its sources are in `go/packages-modules/modules-and-dependencies.md` (major version suffixes). The Go docs ask for a major version only when it is absolutely necessary: users must change their import paths, and you maintain two versions ✅[^major-doc].
**Evidence:** a program importing `example.com/shape` v1.0.0 and `example.com/shape/v2` v2.0.0 built and printed both results ✅[^evo]. Then:
- A `shapev2.Point` passed to the v1 `shape.Norm1` failed, although both types are `struct{ X, Y int }`: `cannot use shapev2.Point{…} (value of struct type "example.com/shape/v2".Point) as "example.com/shape".Point value in argument to shape.Norm1` ✅[^evo].
- A v1.1.0 rebuilt on v2 with `type Point = shapev2.Point` let that call compile (`mix: 3`), and broke a client type switch with both `case shape.Point` and `case shapev2.Point`: `duplicate case "example.com/shape/v2".Point in type switch` ✅[^evo]. apidiff's README lists type switches among the breaks it does not detect ✅[^apidiff-readme]; here gorelease flagged the alias through the changed type, `Point: changed from Point to example.com/shape/v2.Point`, and exited 1 ✅[^evo].

**Exceptions:** v0 modules promise no compatibility and need no new path ✅[^modref].
**Check it:** from the `/v2` module, `gorelease -base=example.com/shape@<last v1> -version=v2.0.0` (the lab ran this form for `example.com/calc/v2`) ✅[^evo]; `go list -m all` shows which majors a build holds.
**Mechanism:** `go/packages-modules/modules-and-dependencies.md` (major version suffixes, both majors in one build).

## Takeaways
- Return concrete types unless the interface is the product, encapsulates (`error`, a factory), or the type exists only to implement it; let consumers define small interfaces. [rule-candidate]
- Never add a method to an exported interface that others implement; add a new interface. [rule-candidate]
- Never add a slice, map or function field to an exported comparable struct. [rule-candidate]
- Do not embed types in exported structs unless their whole method set belongs to your API. [rule-candidate]
- Use options or explicit fields when zero is a valid setting; mark old APIs `Deprecated:` instead of deleting them.
- Gate each release on `gorelease -base=<last release> -version=<proposed>`, and check that the proposed version is not already taken by a retracted one. [rule-candidate]
- Withdraw a bad version with a `retract` line and its reason in a newer release; keep the bad version available. [rule-candidate]
- Deprecate a replaced module with `// Deprecated:` above its `module` line; ship breaking changes as `/vN`, knowing that v1 and v2 types do not mix. [rule-candidate]

## Verification status
- Verified: 72 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-14

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-12-01: packages `lib`, `client`, `emb` and `opts` in one module, `lib` edited to "version 2" and rebuilt, staticcheck 2026.2.2. Programs, scripts and outputs: `research/go/lab-2026-11/style-api/` (folders mapped in that lab's README.md). [^lab]
- `go/lab-setup.md` — review re-run on 2026-12-02 in `golang:1.27.4` (Go 1.27.4 linux/amd64; image index `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64 manifest `sha256:e65b9442d27a8cbb2fde9128832d75154664528d8ab6b5b6e951800d613cc12a`; the tag no longer resolves to the digest of the first lab, so pull by digest to reproduce), on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, with staticcheck 2026.2.2 (v0.8.2): (1) `staticcheck -checks SA1019 ./...` on a package `user` calling the deprecated `depr.Old`: with module path `lab.example/apilab` it printed `lab.example/apilab/depr.Old is deprecated: use New, which handles negative inputs.  (SA1019)`, exit 1; with module path `apilab` it printed nothing, exit 0, and so did a second module `example.com/other` that imported `apilab/depr` through a `go.work` file; (2) for `type Cache struct { sync.Mutex; m map[string]string }`, `go doc ./emb Cache` printed the struct with `sync.Mutex` and no methods, `go doc -all ./emb` had no line naming `Lock`, and `go doc ./emb Cache.Lock` failed with `doc: no method or field Cache.Lock in package lab.example/apilab/emb`, exit 1; (3) `unsafe.Sizeof` gave 16 bytes for `struct{X, Y int}`, 16 with `_ [0]func()` as the first field, and 24 with it as the last field. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- `research/go/api-compat-lab/` — cross-module lab, runs of 2026-12-02 and 2026-12-03: library module `example.com/lib` (deprecated `Old`, caller `Both` in the same package, package `lib/internalcaller`) and module `example.com/importer` (through `replace`, then through a `go.work`); module `example.com/api` in an old and a new version, one package per change (`ifacemethod`, `addparam`, `variadic`, `removefunc`, `structfield`, `nocompare`, `addmethod`, `deprecated`), compared with `apidiff -w` export data and built by module `example.com/client`. staticcheck 2026.2.2 (v0.8.2) and apidiff (`golang.org/x/exp` v0.0.0-20261201173642-769317750722). Runs: (1) linux/amd64 in `golang:1.27.4` (`sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`) on a Windows 11 x64 host, Docker Desktop 29.9.2, Intel i7-10750H, `--network none`, 2026-12-02 08:18 UTC (`out/run-amd64.txt`) and again with the `nocompare` case at 18:29 UTC (`out/run-amd64-2026-12-03.txt`); (2) Windows 11 x64 native (Smart App Control off), official Go 1.27.4 `windows/amd64` with both tools built by `go install`, 2026-12-03 local time (`out/run-windows-native.txt`, `run-native.ps1`). Both runs printed the same reports and exit codes, apart from `\` in native file paths. [^compat]
- `research/go/go-api-evolution-comments-2026-12-14/` — release lab of 2026-12-14 in `golang:1.27.4` (`golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, Go 1.27.4 linux/amd64), Docker Desktop 29.9.2 on Windows 11 x64, `--network none`; staticcheck 2026.2.2 and gorelease from `golang.org/x/exp` v0.0.0-20261201173642-769317750722, built beforehand from `proxy.golang.org`. Every module version sat in a file-based proxy (`GOPROXY=file://…`, `GONOSUMDB=example.com`) written by `scripts/mkproxy`: `example.com/greet` v1.0.0 to v1.1.1 with two `retract` blocks, `example.com/oldlog` v1.0.0 and a deprecated v1.1.0, `example.com/shape` v1.0.0 and v1.1.0 (aliases to v2) with `example.com/shape/v2` v2.0.0, `example.com/calc` v1.0.0 and `example.com/calc0` v0.3.0 for gorelease, whose next states were git repositories without tags. Script `scripts/run-modules.sh`, output `out/run-modules.txt`, tables in the README. [^evo]
- [Go Doc Comments](https://go.dev/doc/comment) — Go team, living. Rank 1. Backs: `GB-A6`. [^doc-comment]
- [Go Modules Reference](https://go.dev/ref/mod) — Go team, living. Rank 1. Backs: `GB-A8` (the `retract` directive, rationale comments, self-retraction, where retractions are read from), `GB-A9` (module deprecation, where it is read from, scope), `GB-A10` (v0 needs no new path). [^modref]
- [Developing a major version update](https://go.dev/doc/modules/major-version) — Go team, living. Rank 1. Backs: `GB-A10` (only when absolutely necessary; users change import paths; two versions to maintain). [^major-doc]
- [gorelease command](https://pkg.go.dev/golang.org/x/exp/cmd/gorelease) — Go team, `golang.org/x/exp` v0.0.0-20261211212107-2c960c75c82f (2026-12-11). Rank 1. Backs: `GB-A7` (experimental; `-base`, `-version`; acceptance rules by change kind; exit status at v0 and from v1). [^gorelease]
- [Gopls: Analyzers](https://go.dev/gopls/analyzers) — Go team (gopls), living. Rank 1. Backs: `GB-A6` (the `deprecated` analyzer: deprecated symbols and package imports, on by default). [^gopls]
- [Checks](https://staticcheck.dev/docs/checks/) — Staticcheck project, living. Rank 1. Backs: `GB-A6` (SA1019). [^staticcheck]
- [staticcheck/sa1019/sa1019.go at v0.8.2](https://github.com/dominikh/go-tools/blob/v0.8.2/staticcheck/sa1019/sa1019.go) — Staticcheck project, 2026. Rank 1. Backs: `GB-A6` (SA1019 skips the declaring package, its tests, uses inside deprecated functions, and dot-less import paths missing from its standard-library table). [^sa1019-src]
- [apidiff/README.md at 769317750722](https://github.com/golang/exp/blob/769317750722/apidiff/README.md) — Go project, 2026. Rank 1. Backs: `GB-A2` (adding a method to an interface without an unexported method is incompatible), `GB-A3` (unkeyed struct literals are deliberately ignored; a comparable struct must stay comparable), `GB-A10` (type switches are among the breaks it ignores). [^apidiff-readme]
- [cmd/apidiff/main.go at 769317750722](https://github.com/golang/exp/blob/769317750722/cmd/apidiff/main.go) — Go project, 2026. Rank 1. Backs: `GB-A2` (the report is written and `main` returns; exit 1 only through `die`, 2 on usage errors). [^apidiff-main]
- [Keeping Your Modules Compatible](https://go.dev/blog/module-compatibility) — Jean Barkhuysen and Jonathan Amsterdam, Go blog, 2020. Rank 4. Backs: `GB-A1`, `GB-A2`, `GB-A3`. [^blog-compat]
- [Go Style Decisions](https://google.github.io/styleguide/go/decisions) — Google, living. Rank 4. Backs: `GB-A1` (interfaces belong to the consumer; accept interfaces, return concrete types). [^google-decisions]

## Related
- `go/best-practices/code-style-and-naming.md` — naming.
- `go/methods-interfaces/interfaces.md` — interface mechanics.
- `go/packages-modules/modules-and-dependencies.md` — versions and `/v2`.
- `software-design/index.md` — design principles across languages.
