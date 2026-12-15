---
schema: topic-index/v1
kind: subtopic
topic: go/packages-modules
last-updated: 2026-12-15
---

# Go packages and modules

How Go code is split into packages and grouped into modules: the package clause and one package per directory, exported names, import forms, `internal/` directories, the order in which packages, variables and `init` functions are initialized, then `go.mod` and its directives, minimal version selection, `go.sum` and the checksum database, proxies and private modules, major version suffixes, pseudo-versions, vendoring and workspaces; then the first steps of a new module and the structure of one service that holds many internal modules: how that structure is chosen, where its transports, brokers and external APIs go, and how it reads its configuration. Covers Effective Go's "Names", "Initialization" and "The blank identifier" sections and the Go Modules Reference. Not covered: what semantic versions promise (see `versioning/`), the `go` and `toolchain` lines as Go-version switches (see `go/introduction/`), every `go` subcommand and flag (see `go/tooling/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [packages-and-initialization.md](packages-and-initialization.md) | concept | Package clause and directories, naming, exported identifiers, import forms, `internal/`, import cycles, and the start-up order of imported packages, variables and `init` functions, measured in Go 1.27.4 | verified |
| [modules-and-dependencies.md](modules-and-dependencies.md) | concept | `go.mod` directives (including `tool` and `ignore`), minimal version selection run offline against a file proxy, `go.sum` and a checksum mismatch, proxies and `GOPRIVATE`, `/v2` paths, pseudo-versions, vendoring and `go.work` | verified |
| [project-layout-and-wiring.md](project-layout-and-wiring.md) | concept | Official Go module layouts (`go.dev/doc/modules/layout`), flat roots vs `cmd/` and `internal/`, omitting `pkg/` and horizontal MVC layers, single- vs multi-module repos, domain cohesion, and `main` → `run` → constructor application wiring | verified |
| [starting-a-new-project.md](starting-a-new-project.md) | how-to | Day one of a Go module: module path, the `go` line `go mod init` writes per toolchain (Go 1.26.0 wrote the previous release; Go 1.27.4 its own), lowering and raising it, `tool` lines, `go.sum`, `.gitignore` and `go.work`, layout by project kind, one `make check` for the CI gates — Go 1.27.4 lab | verified |
| [service-with-internal-modules.md](service-with-internal-modules.md) | concept | One service, many modules under `internal/`: facades, consumer interfaces and the composition root, the import-cycle error and its fix, the shared kernel, DTOs vs domain types, a read model, `*sql.Tx` passed explicitly vs carried in `context`, embedded migrations, and where each kind of test goes — Go 1.27.4 and PostgreSQL 17 lab | verified |
| [service-structure-deep-dive.md](service-structure-deep-dive.md) | deep-dive | How the layout of one service with several business areas is chosen: one flat package, layer folders, `pkg/`, areas that import each other, domain structs on the wire, a transaction in `context`, direct publishing and global config each run and rejected; one order followed through every folder and both binaries; HTTP, WebSocket, outbox, consumers on Redis, Kafka and RabbitMQ, an external API, jobs and configuration placed by one rule — Go 1.27.4 lab | verified |
| [service-transports-and-integrations.md](service-transports-and-integrations.md) | concept | Inbound and outbound adapters: an HTTP handler with a request DTO, strict decoding (`encoding/json` and `encoding/json/v2` compared), validation and a response DTO; a WebSocket hub with a bounded buffer per client and its own shutdown step; an external API client nested under its business area with a deadline and an idempotency key; scheduled jobs; what `cmd/api` and `cmd/worker` each wire — Go 1.27.4 lab | verified |
| [service-messaging-and-outbox.md](service-messaging-and-outbox.md) | concept | Events between processes: the dual-write failure in both orders, the transactional outbox and its relay, event DTOs owned by the publisher, the idempotent consumer, acknowledge-after-commit, and the same consumer crash on Redis Streams, Apache Kafka 4.4.0 and RabbitMQ 4.4.2; Redis Pub/Sub losing 5 of 10 messages — Go 1.27.4 lab | verified |
| [service-configuration.md](service-configuration.md) | concept | Environment variables in a service: one `Config` struct per owner, a root struct per binary, one lookup function passed into `run`, every problem reported before a port opens, a secret type that leaked on 0 of 13 printing paths, parallel tests with a map; against a global variable, `os.Getenv` at the point of use, a shared config package and config libraries — Go 1.27.4 lab | verified |

## References
- [The Go Programming Language Specification](https://go.dev/ref/spec) — Go team, living. Backs: package and initialization rules.
- [Go Modules Reference](https://go.dev/ref/mod) — Go team, living. Backs: subtopic scope for modules.

## Related
- `go/learning-path.md` — where this subtopic sits in the learning order.
- `go/tooling/` — the `go` command, build constraints and testing.
- `versioning/` — semantic versioning and pinning.
- `software-design/architecture-styles/` and `software-design/ddd/` — architecture styles and bounded contexts without Go.
