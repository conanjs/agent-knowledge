---
schema: knowledge-doc/v1
type: reference
topic: nestjs
status: verified
applies-to: ["NestJS 12.6.3", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1, 190 menu entries plus one unlisted page)"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [nestjs, learning-path, map, documentation, coverage]
ranked-sources: true
---

# NestJS learning path and map of the official documentation

## Summary
**TL;DR:** A reading order for NestJS 12 in six stages, and a map of all 26 sections (190 menu entries) of the official documentation to the docs in this knowledge base that explain or test the same ground ✅[^nav]. Where no doc exists here yet, the map says so; read the official page.
**Use this when:** you start learning NestJS, look for the doc that covers a topic, or check what this knowledge base has not covered yet.
**Not this doc:** version requirements and v12 changes → `nestjs/versions-and-migration.md`; running the examples → `nestjs/lab-setup.md`.

## Scope
The official site's sidebar on 2026-12-01 had 190 entries in 26 sections, defined in the docs repository's `nav-items.ts`; one more page (`/enterprise`, consulting) is outside the menu ✅[^nav]. "Covered" below means a doc here explains the topic with its own sources and lab runs; it does not replace the official page's tutorials and API details.

## Catalog
### Reading order

| Stage | Goal | Read here | Then the official pages | Self-check |
|---|---|---|---|---|
| 1. Shape of an app | Modules, providers, controllers, how the container wires them | `nestjs/fundamentals/modules-and-dependency-injection.md` | First steps, Controllers, Providers, Modules, Custom providers | Explain the `UnknownDependenciesException` message for a missing export |
| 2. A request's path | Middleware, guards, interceptors, pipes, filters, validation | `nestjs/request-pipeline/request-lifecycle.md`, `nestjs/request-pipeline/validation-and-errors.md` | Middleware, Guards, Interceptors, Pipes, Exception filters, Validation, Execution context | Predict which filter handles an error thrown in middleware |
| 3. Lifetimes | Scopes, lifecycle hooks, shutdown | `nestjs/fundamentals/injection-scopes.md`, `nestjs/fundamentals/lifecycle-events.md` | Injection scopes, Lifecycle events, Module reference | Name every class that becomes request-scoped in a given chain |
| 4. Concurrency and data | The event loop, request context, transactions, guards, jobs on replicas | `nestjs/concurrency/synchronization-deep-dive.md`, then the five `nestjs/concurrency/` docs | Async local storage, TypeORM, Task scheduling, Distributed locks, Idempotency keys, Outbox | Show why "check, then insert" in one transaction still duplicates |
| 5. Upgrading and running | v12 requirements, the lab | `nestjs/versions-and-migration.md`, `nestjs/lab-setup.md` | Migration guide, Version compatibility, Deployment | Name the minimum Node.js to run v12 and to run its CLI |
| 6. Breadth | Pick the areas your service uses | the map below | the matching section | — |

### Map of the official documentation

| Section (entries) | Pages | Covered here by |
|---|---|---|
| Introduction (1) | Introduction | — |
| Overview (10) | First steps, Controllers, Providers, Modules, Middleware, Exception filters, Pipes, Guards, Interceptors, Custom decorators | Providers, Modules: `fundamentals/modules-and-dependency-injection.md`; Middleware, Guards, Interceptors, Pipes, Exception filters (order): `request-pipeline/request-lifecycle.md`; Pipes, Exception filters (bodies): `request-pipeline/validation-and-errors.md`; others not yet |
| Fundamentals (12) | Custom providers, Asynchronous providers, Dynamic modules, Injection scopes, Circular dependency, Module reference, Lazy-loading modules, Execution context, Lifecycle events, Discovery service, Platform agnosticism, Testing | Custom providers, Circular dependency: `fundamentals/modules-and-dependency-injection.md`; Injection scopes: `fundamentals/injection-scopes.md`; Lifecycle events: `fundamentals/lifecycle-events.md`; others not yet |
| Application (11) | Configuration, Validation, Serialization, Logging, Events, Task scheduling, Queues, HTTP client, Internationalization, Mail, File storage | Validation: `request-pipeline/validation-and-errors.md`; Task scheduling (several instances): `concurrency/replicas-and-scheduled-jobs.md`; others not yet |
| Data (8) | Overview, TypeORM, Drizzle, MongoDB, Prisma, MikroORM, Sequelize, Caching | TypeORM transactions: `concurrency/transactions-and-unit-of-work.md`; others not yet |
| Security (7) | Authentication, Authorization, Encryption and Hashing, Security headers, CORS, CSRF Protection, Rate limiting | not yet |
| HTTP (10) | Versioning, Cookies, Session, File upload and streaming, Compression, Streaming responses, Server-Sent Events, Model-View-Controller, HTTP adapters, Webhooks | HTTP adapters (middleware on Fastify): `request-pipeline/request-lifecycle.md`; others not yet |
| Observability (10) | Overview, SDK, Manual instrumentation, Distributed tracing, Error monitoring, Dashboard, Production rules, MCP server, OpenTelemetry, Choosing an APM | not yet |
| Reliability (6) | Resilience, Idempotency keys, Transactional outbox, Durable workflows, Distributed locks, Health checks | Idempotency keys, Transactional outbox, Distributed locks (from the docs, not run): `concurrency/choosing-a-concurrency-guard.md`, `concurrency/replicas-and-scheduled-jobs.md`; others not yet |
| Tutorials (16) | Overview and 15 step-by-step builds (JWT API, Google login, MongoDB CRUD, GraphQL, e-commerce, multi-tenant SaaS, project management, real-time chat, booking system, background jobs, file uploads, payments with webhooks, AI chat, MCP server, RabbitMQ microservices) | Not covered by design: this knowledge base explains, the tutorials teach by building |
| GraphQL (18) | Quick start to Federation | not yet |
| WebSockets (6) | Gateways, Exception filters, Pipes, Guards, Interceptors, Adapters | not yet |
| MCP (5) | Overview, Primitives, Transports, Testing, Migration | not yet |
| AI (6) | Overview, Models, Tools, Agents, Embeddings, Testing | not yet |
| Microservices (13) | Overview, Redis, MQTT, NATS, RabbitMQ, Kafka, gRPC, Custom transporters, Exception filters, Pipes, Pre-request hooks, Guards, Interceptors | v12 changes only: `versions-and-migration.md`; others not yet |
| Deployment (1) | Deployment | not yet |
| Standalone apps (1) | Standalone apps | used by the lab's database probes (`lab-setup.md`); not explained yet |
| CLI (5) | Overview, Workspaces, Libraries, Usage, Scripts | `nest upgrade` and Node.js floors: `versions-and-migration.md`; others not yet |
| OpenAPI (8) | Introduction to Other features | not yet |
| Recipes (13) | REPL, CRUD generator, SWC, Passport, Hot reload, Router module, CQRS, Serve static, Next.js, Supabase, Commander, Async local storage, Socket activation | Async local storage: `concurrency/request-context-and-async-local-storage.md`; others not yet |
| Coming to Nest (6) | From Express, Fastify, Spring Boot, ASP.NET Core, Django, FastAPI | not yet |
| FAQ (12) | Nest vs Fastify/Express/Hono, Serverless, Cloudflare Workers, HTTP adapter, Keep-Alive connections, Global path prefix, Raw body, Hybrid application, HTTPS & multiple servers, Request lifecycle, Common errors, Version compatibility | Request lifecycle: `request-pipeline/request-lifecycle.md`; Version compatibility: `versions-and-migration.md`; Common errors (dependency errors): `fundamentals/modules-and-dependency-injection.md`; others not yet |
| Devtools (2) | Overview, CI/CD integration | not yet |
| Migration guide (1) | Migration guide | `versions-and-migration.md` |
| Discover (1) | Who is using Nest? | — |
| Support us (1) | Support us | — |

All paths in the last column are relative to `knowledge/nestjs/`.

## Lookup notes
- The section sizes add up to 190: 1 + 10 + 12 + 11 + 8 + 7 + 10 + 10 + 6 + 16 + 18 + 6 + 5 + 6 + 13 + 1 + 1 + 5 + 8 + 13 + 6 + 12 + 2 + 1 + 1 + 1 ✅[^nav].
- docs.nestjs.com answered HTTP 200 for `/fundamentals/this-page-does-not-exist` ✅[^lab], so a link checker cannot catch a wrong docs URL; the menu file is the reliable list ✅[^nav].
- Several page files have different names from their URLs (for example `components.md` is `/providers`, `provider-scopes.md` is `/fundamentals/injection-scopes`), so cite the URL from the menu, not the file name ✅[^nav].

## Takeaways
- Learn stages 1 to 4 before writing services that write data concurrently.
- When a topic shows "not yet", read the official page; do not infer behaviour from a neighbouring topic.

## Verification status
- Verified: 6 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `nestjs/lab-setup.md` — the lab of 2026-12-01; here, `curl -s -o /dev/null -w '%{http_code}'` against docs.nestjs.com paths. [^lab]
- [nav-items.ts (docs.nestjs.com, commit ec4a9e1)](https://github.com/nestjs/docs.nestjs.com/blob/ec4a9e1cd35e2f5fb46cd86f4851eaffd1f66fdb/src/app/shared/nav/nav-items.ts) — NestJS, 2026. Rank 1. Backs: the 26 sections and 190 entries; the page-file names and their URLs; the unlisted page. [^nav]

## Related
- `nestjs/lab-setup.md` — running the examples.
- `nestjs/versions-and-migration.md` — what changed in v12.
- `nestjs/best-practices.md` — the practices that follow from the covered docs.
