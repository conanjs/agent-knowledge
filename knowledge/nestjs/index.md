---
schema: topic-index/v1
kind: topic
topic: nestjs
last-updated: 2026-12-16
---

# NestJS

NestJS 12, the Node.js server-side framework, written from the official documentation and the framework's source, with behaviours run in a lab (NestJS 12.6.3, Node.js 24.22.1, TypeScript 6.0.3, PostgreSQL 17.12): how the dependency-injection container, modules, scopes and lifecycle hooks work; the order of the request pipeline and how validation and errors behave; and how to keep a service correct under concurrency, from the event loop to transactions, database guards and replicas. Start with `learning-path.md`, which also maps every section of the official documentation to these docs and shows which sections are not covered yet (among them most of GraphQL, WebSockets beyond gateways, most of observability and the step-by-step tutorials; security is covered in `security-and-observability/`). Not covered: the JavaScript language and the Node.js runtime themselves (see `javascript/` and `js-runtime/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Six reading stages, and a map of the 26 sections (192 entries) of the official documentation to these docs, with what is not covered yet | verified |
| [lab-setup.md](lab-setup.md) | how-to | Run NestJS 12 probes compiled to CommonJS on Node.js 24 (`require(esm)`), with PostgreSQL in Docker; the list of probes behind every doc | verified |
| [versions-and-migration.md](versions-and-migration.md) | reference | Release lines, Node.js floors for running and for the CLI, and every v11 → v12 change with what to do and whether the lab checked it | verified |
| [best-practices.md](best-practices.md) | reference | Twenty-four practices (`NB-1` to `NB-24`) for modules, the pipeline, validation, lifecycle, concurrency and data, each with its evidence | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [fundamentals/](fundamentals/index.md) | Modules and dependency injection, injection scopes and their cost, lifecycle hooks and shutdown |
| [request-pipeline/](request-pipeline/index.md) | The order of middleware, guards, interceptors, pipes and filters; validation and error responses |
| [application/](application/index.md) | Configuration and logging, events, CQRS and queues, HTTP client, uploads, storage, mail and i18n |
| [microservices/](microservices/index.md) | Transporters, `ClientProxy`, the message pipeline and pre-request hooks, hybrid apps, gRPC status codes, NATS v3 and Kafka patterns |
| [concurrency/](concurrency/index.md) | Synchronization deep dive; the concurrency model, request context, transactions and unit of work, concurrency guards, scheduled jobs on replicas |
| [data/](data/index.md) | Data integrations and caching: the six ORM integrations side by side, the TypeORM module, `@nestjs/cache-manager` |
| [project-structure/](project-structure/index.md) | One service with several business areas: area modules and what `exports` protects, ports bound in the root module, boundary checks, a worker as a second entry file, transports, the outbox, configuration per owner, starting from `nest new` |
| [security-and-observability/](security-and-observability/index.md) | Authentication and authorization, security headers, CORS, CSRF, rate limiting, resilience, health checks, tracing |
| [testing-apis-and-tooling/](testing-apis-and-tooling/index.md) | Unit and e2e testing with Jest or Vitest, OpenAPI, GraphQL, WebSockets, MCP and AI modules, CLI, Devtools, deployment, migrating |

## References
- [NestJS documentation](https://docs.nestjs.com/) — NestJS, living. Backs: topic scope.
- [nestjs/nest](https://github.com/nestjs/nest) — NestJS, living. Backs: the framework source the docs cite at tag v12.6.3.

## Related
- `javascript/` — the language NestJS apps are written in.
- `js-runtime/` — the Node.js runtime underneath.
- `concurrency/` — cross-language concurrency.
- `software-design/oop/dependency-injection.md` — the design idea behind the container.
