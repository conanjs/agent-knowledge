---
schema: topic-index/v1
kind: subtopic
topic: nestjs/project-structure
last-updated: 2026-12-16
---

# NestJS project structure

How the source tree of one NestJS 12 service with several business areas is organised, and what keeps its boundaries: a folder and a Nest module per area whose few public files are named in a list that the import rules read (no `index.ts` per area), ports as abstract classes bound in the root module, a small kernel, technical parts under `platform/`, one package with several program entry files, and where each transport, event and setting goes. Written from two labs of 2026-12-16 (NestJS 12.6.3, Node.js 24.22.1, TypeScript 6.0.3, PostgreSQL 17.12, Redis 8.12.0) and the official documentation: the main lab built the service with an `index.ts` per area, and a second lab compared that with three layouts without one; the deep dive holds the decisions, the typed docs the result. A third lab of the same day applied the Clean Architecture rings inside one area; `clean-architecture-inside-an-area.md` has it.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [service-structure-deep-dive.md](service-structure-deep-dive.md) | deep-dive | The decision notebook: six layouts from the generated project to workspace packages with what each showed in the lab, which tool enforces which rule, four ways to declare an area's public files run probe by probe and why a list replaced the `index.ts` per area, a fifth way that makes each area a workspace package with an `exports` map (built, tested and started, with the imports that still pass the compiler), which ready-made lint rules can tell public files apart without a hand-kept list, one order followed through every folder and both programs, a "where does it go" table, sixteen corrected beliefs; synthesized into the five docs below | verified |
| [service-with-business-area-modules.md](service-with-business-area-modules.md) | concept | The structure itself: the final folder tree with a comment per entry, what a module's `exports` protects (injection) and what it does not (imports, `new`, `forFeature()`), eight boundary violations against `tsc`, two ESLint rule sets and dependency-cruiser, project references, workspace packages and Nest libraries as fences, an area's public files as a barrel `index.ts`, a list, a naming pattern, an `internal/` folder or a workspace package per area, with the recommended default, what the package layout keeps without a lint rule and what it does not, the rules to keep in mind for the list, and which ready-made lint rules need no list, ports with `useExisting`, cycles and `forwardRef()`, a branded transaction parameter, a read model, one migration history, test and build placement | verified |
| [clean-architecture-inside-an-area.md](clean-architecture-inside-an-area.md) | concept | Clean Architecture rings inside one area of that service, from a third lab: `domain/`, `application/` and `adapters/` with the whole project tree, the allowed imports between rings and which of `tsc`, two ESLint rule sets and dependency-cruiser refused each forbidden one, use cases as plain classes registered with `useFactory`, a domain class apart from the TypeORM entity with a mapper, an opaque transaction handle, public files marked by place (no `index.ts`, no list) with its fail-open case, the cost in files against the flat area, and two flat areas beside it under the same rule files | verified |
| [starting-a-new-project.md](starting-a-new-project.md) | how-to | From `nest new` to the first commit: what the CLI generates in both module systems, what to keep and the five things to change (areas without an `index.ts`), the commands for CI (continuous integration) with expected output, standard mode against monorepo mode (`nest generate app` converts the project and switches to Rspack), troubleshooting | verified |
| [service-transports-and-integrations.md](service-transports-and-integrations.md) | concept | Where each edge goes: request and response classes per direction and `ValidationPipe` options with the answers they give, `APP_PIPE` against `useGlobalPipes()` in a test application, a WebSocket gateway with a bounded broadcast and close codes on shutdown, an external API client behind a port with a timeout and an idempotency key, a worker built with `createApplicationContext()` and what it does not load | verified |
| [service-messaging-and-outbox.md](service-messaging-and-outbox.md) | concept | Events out and in: the dual write shown failing both ways, an outbox row in the use case's transaction, a relay in the worker (a crash publishes twice), an idempotent consumer that acknowledges after its effect, Redis Pub/Sub against Streams run, Kafka and RabbitMQ from their documentation | verified |
| [service-configuration.md](service-configuration.md) | concept | Environment variables with several owners: one typed, validated section per owner, a root list per program, every problem in one error before Nest starts, a `Secret` type that does not print, `ConfigService.get()` and `registerAs()` compared, five validation libraries counted on three wrong values | verified |

## References
- [NestJS documentation](https://docs.nestjs.com/) — NestJS, living. Backs: subtopic scope (Modules, Custom providers, Circular dependency, Standalone applications, CLI workspaces and libraries).

## Related
- `nestjs/learning-path.md` — where this subtopic sits in the learning order.
- `nestjs/fundamentals/` — modules, providers and lifecycle hooks, which this subtopic builds on.
- `nestjs/concurrency/` — transactions, the packaged outbox and jobs on replicas.
- `software-design/architecture-styles/modular-monolith.md` — the rules without NestJS.
- `go/packages-modules/` and `rust/project-structure/` — the same service structure in Go and in Rust.
