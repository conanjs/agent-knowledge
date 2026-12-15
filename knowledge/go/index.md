---
schema: topic-index/v1
kind: topic
topic: go
last-updated: 2026-12-15
---

# Go, the language and its runtime

The Go programming language from the basics to the runtime, written in our own words from the Go project's own sources: the language specification, Effective Go, the memory model, the modules reference, the release notes up to Go 1.27, the standard-library documentation, the runtime source and the Go blog; some docs also cite the documentation of the tools they run (Delve, wazero, Docker, staticcheck, errcheck, revive, golangci-lint), Linux man pages, two IETF RFCs and OWASP, and the best-practice catalogs also cite two ranked style guides (Google's and Uber's) and an engineering post, and the regulated and safety-critical profile the IEC and RTCA pages of its standards, TinyGo's documentation and a Ferrous Systems post. Fourteen subtopics go from the toolchain and the syntax, through slices, maps, methods, interfaces, errors and generics, to packages and modules (with a day-one checklist for a new module and the structure of one service with many internal modules), concurrency and the memory model (with the `golang.org/x/sync` helpers and a deep dive into how the synchronization primitives work and what they cost), the standard library (printing, logging, time, files, command-line programs, templates, images, encodings, regular expressions, cryptography and TLS, SQL databases, sockets and HTTP), testing, debugging, static analysis and vulnerability scanning, the scheduler, garbage collector and compiler optimizations, reflection, `unsafe`, cgo and WebAssembly, and running Go in containers, plus third-party libraries (gRPC with Protocol Buffers and buf, OpenTelemetry tracing); the last subtopic turns all of it into 141 best practices for production code in fifteen catalogs plus a style-guides synthesis deep dive, including module releases (gorelease, `retract`, module deprecation), comments and lint suppressions, and a profile for regulated, safety-critical and embedded (TinyGo) work. Every behaviour was run in the official `golang:1.27.4` image (`lab-setup.md`), except the best practices and reference/concept docs whose evidence is official or ranked sources alone; the few examples that need a module or a tool (`golang.org/x/sync`, `golang.org/x/time`, `golang.org/x/crypto`, `golang.org/x/text`, `golang.org/x/tools` for goimports, stringer and `go/analysis`, `golang.org/x/exp` for apidiff and gorelease, a pure-Go SQLite driver, the `github.com/lib/pq` PostgreSQL driver, Delve, govulncheck, benchstat, go-cmp, staticcheck, errcheck, revive, golangci-lint, the wazero WebAssembly runtime, grpc-go, protobuf, buf and the OpenTelemetry Go modules) downloaded a pinned version through a module proxy; the transaction examples of the service-structure doc also ran against PostgreSQL 17 in the `postgres:17` image. Start with `learning-path.md`. Not covered: cross-language concurrency and error design (see `concurrency/` and `error-handling/`), cross-language doc-comment conventions (see `code-documentation/`), third-party frameworks other than those in `ecosystem/`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Fourteen stages from the toolchain to the runtime and then the best-practice catalogs, each with docs, an exercise and a self-check; A Tour of Go and Effective Go mapped to docs; Go 1.21–1.27 changes mapped to docs | verified |
| [lab-setup.md](lab-setup.md) | how-to | Run every Go example in a throwaway `golang:1.27.4` container with no network, a cached build and a working race detector; allow the module proxy only for runs that download a pinned module or tool | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [introduction/](introduction/index.md) | The `go` command, program structure, `gofmt`, the Go 1 compatibility promise, the `go` and `toolchain` lines and GODEBUG |
| [fundamentals/](fundamentals/index.md) | Tokens, literals and automatic semicolons, declarations, zero values, basic types and conversions, constants and `iota`, control flow, `range`, functions, closures and `defer` |
| [data-types/](data-types/index.md) | Arrays and slices, maps, strings, bytes and runes, structs and pointers |
| [methods-interfaces/](methods-interfaces/index.md) | Methods, receivers and method sets, embedding, interfaces, type assertions and the nil-interface trap |
| [errors/](errors/index.md) | Errors as values, wrapping with `%w`, `errors.Is`/`As`/`AsType`/`Join`, `panic` and `recover` |
| [generics/](generics/index.md) | Type parameters, constraints and type sets, inference, generic types and generic methods |
| [packages-modules/](packages-modules/index.md) | Packages, visibility, initialization order, modules, minimal version selection, workspaces, official project layout (`cmd/`, `internal/`) and `main` → `run` application wiring, a day-one checklist for a new module, and one service structured as many internal modules (facades, import cycles, cross-module transactions, test placement), with a deep dive on how that structure is chosen, where HTTP and WebSocket handlers, an outbox, message consumers (Redis, Kafka, RabbitMQ), external API clients and jobs go, and how the service reads its environment variables |
| [concurrency/](concurrency/index.md) | Goroutines, channels, `select`, `sync` and atomics, `context`, the memory model and data races, patterns and leaks, `errgroup`, `semaphore` and `singleflight`; a synchronization deep dive (internals, measured costs, a recipe per problem) |
| [standard-library/](standard-library/index.md) | Iterators, `io` and JSON, `fmt`, `log/slog`, random numbers and UUIDs, `time`, files and `os.Root`, command-line programs and signals, templates, images, CSV/XML/binary encodings, `regexp`, cryptography and TLS, CSRF and FIPS 140-3, containers/hashing/compression, `database/sql`, TCP and UDP, `net/http`, `RoundTripper`, `httptrace` and `ReverseProxy` |
| [tooling/](tooling/index.md) | Testing, benchmarks and benchstat, fuzzing, debugging with Delve, govulncheck, `go vet`, `go fix`, build constraints and the `go` command, doc comments and `go doc`, AST code generation, cross-compilation and `-buildmode`, static analysis with `go/analysis`, staticcheck and golangci-lint |
| [runtime/](runtime/index.md) | The scheduler and goroutine stacks, allocation, size classes, escape analysis and the garbage collector, compiler optimizations, profiling, `runtime/metrics` and diagnostics, running Go in containers (`scratch` images, `SIGTERM`, `GOMAXPROCS`, `GOMEMLIMIT`) |
| [low-level/](low-level/index.md) | Reflection, `unsafe`, cgo and WebAssembly |
| [ecosystem/](ecosystem/index.md) | Libraries beyond the standard library: gRPC and Protocol Buffers (codegen with buf, interceptors, streaming, status details, health, graceful stop, `bufconn`) and OpenTelemetry tracing (SDK setup, `traceparent` over `otelhttp` and `otelgrpc`, `slog` trace IDs, sampling and flushing) |
| [best-practices/](best-practices/index.md) | 141 practices for production Go in fifteen catalogs plus a style-guides synthesis deep dive (concurrency, errors, testing, testing design and doubles, performance, services, database/sql, logging and observability, security, tooling and CI, style, style-guides comparison, API design and releases, comments and suppressions, regulated and safety-critical profile), backed by Go 1.27.4 labs or official/ranked sources |

## References
- [The Go Programming Language Specification](https://go.dev/ref/spec) — Go team, living. Backs: topic scope.
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living. Backs: topic scope.
- [Release History](https://go.dev/doc/devel/release) — Go team, living. Backs: the Go versions covered.

## Related
- `concurrency/` — structured concurrency, blocking and data races across Go, Python, Rust and TypeScript.
- `error-handling/` — cross-language error design.
- `code-documentation/` — Go doc comments next to other languages' standards.
- `linux/lab-setup.md` — the Linux lab the other language topics ran in.
