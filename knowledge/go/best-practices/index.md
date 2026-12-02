---
schema: topic-index/v1
kind: subtopic
topic: go/best-practices
last-updated: 2026-12-02
---

# Go best practices

93 practices for writing production Go, in nine catalogs with practice ids (`GB-C` concurrency, `GB-E` errors, `GB-T` testing, `GB-P` performance, `GB-O` services, `GB-X` security, `GB-L` tooling and CI, `GB-S` style, `GB-A` API design). Each practice names the situation in the code, what to prefer, when it matters and its evidence: a run in the Go 1.27.4 lab of this knowledge base, or a statement of an official source. Each catalog also lists the practices that existing `go/` docs already state, with a link, instead of repeating them. Most lab evidence is exact (allocation counts, compiler and tool output, connection counts); the timings come from one busy Apple M2 laptop: the catalogs quote the times measured there, but their conclusions are the order of the designs (of events, in the services timelines) and the ratios between them on that machine; absolute times change with the machine and its load, and an x86-64 re-run reversed two of the concurrency orders (`GB-C6`, `GB-C7`). Not covered: how the language and runtime work (the other `go/` subtopics explain that, and these catalogs link to them).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [concurrency-and-synchronization.md](concurrency-and-synchronization.md) | reference | Sixteen practices for shared state and coordination: primitive by problem, atomics and local or padded counters, `atomic.Pointer` for read-mostly data, when `RWMutex` and `sync.Map` pay off, no locks across I/O, one lock order, `close` and `Cond` loops, batching tiny tasks, buffer sizes, `rate.Limiter`, contention profiles (`GB-C`) | verified |
| [performance-and-memory.md](performance-and-memory.md) | reference | Sixteen practices measured as exact allocation counts and retained heap: capacity and size hints, string building and `strconv`, free and costly `[]byte`/`string` conversions, boxing, inlined constructors, `sync.Pool` done right, `bufio`, maps and slices that keep memory, `defer` in loops, compiled regexps, streamed JSON, Go 1.27 `encoding/json`; three rewrites that gain nothing (`GB-P`) | verified |
| [services-and-operations.md](services-and-operations.md) | reference | Twelve practices for long-running HTTP services: one client and Transport, draining bodies, `DefaultTransport.Clone()`, `MaxIdleConnsPerHost` for fan-out, debug handlers off the public mux, readiness before `Shutdown`, shutdown order, safe retries with jitter, build info at start-up, `GOMEMLIMIT` in containers, `Unwrap` on `ResponseWriter` wrappers, context deadlines for handlers (`GB-O`) | verified |
| [security.md](security.md) | reference | Twelve practices for secrets, trust and untrusted input: random-nonce GCM, Argon2id parameters, constant-time comparisons, private CAs instead of `InsecureSkipVerify`, TLS defaults, root certificates in minimal images, `MaxBytesReader`, `CrossOriginProtection`, archive paths, `ParseInt` widths, header limits, `fips140=only` in tests (`GB-X`) | verified |
| [error-handling.md](error-handling.md) | reference | Eight practices for producing and checking errors: check every error with errcheck and staticcheck, one fact per wrapping layer, the `Close` error of writers, unwrapped control sentinels (`io.EOF`, `fs.SkipDir`), classifying cancellation and timeouts, `Must…` only for constants, `debug.Stack` on recover, `Unwrap` and pointer receivers on error types (`GB-E`) | verified |
| [testing.md](testing.md) | reference | Seven practices for tests: `t.Helper`, `cmp.Diff` instead of `reflect.DeepEqual`, golden files under `testdata/` with `-update`, `-shuffle=on` against order dependence, whole-program coverage with `go build -cover` and `GOCOVERDIR`, `testing/iotest` readers, slow tests behind `testing.Short` (`GB-T`) | verified |
| [tooling-and-ci.md](tooling-and-ci.md) | reference | Ten practices for CI gates and builds: a `gofmt` gate that fails on parse errors, `goimports`, a linter set that sees dropped errors, tools pinned with `go get -tool`, `go mod tidy -diff`, regenerate-and-diff, linting each `GOOS`, release flags (`-trimpath`, `-X`, `-s -w`), when `CGO_ENABLED=0` matters, review comments as analyzers (`GB-L`) | verified |
| [code-style-and-naming.md](code-style-and-naming.md) | reference | Six style practices `gofmt` does not settle: initialisms, receiver names, `ErrX`/`XError`, three import groups with `goimports -local`, no `util` packages, unindented success paths; which staticcheck and revive checks are off or do not fail by default (`GB-S`) | verified |
| [package-and-api-design.md](package-and-api-design.md) | reference | Six practices for exported APIs: consumer-side interfaces and concrete returns, no methods added to exported interfaces, comparable structs kept comparable, no accidental embedding, options when zero is a real setting, `Deprecated:` paragraphs (`GB-A`) | verified |

## References
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living. Backs: subtopic scope.

## Related
- `go/learning-path.md` — where the language itself is taught, before these practices (stage 14 reads these catalogs).
- `javascript/best-practices/` — the same kind of catalogs for JavaScript and TypeScript.
