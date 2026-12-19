---
schema: knowledge-doc/v1
type: reference
topic: nestjs
status: verified
applies-to: ["NestJS 12.6.3", "docs.nestjs.com menu and routes at docs repo commit e040060 (2026-12-01), unchanged at 6c3251a (checked 2026-12-04), 192 menu entries that open a docs page"]
last-verified: 2026-12-04
last-updated: 2026-12-19
tags: [nestjs, learning-path, map, documentation, coverage]
ranked-sources: true
---

# NestJS learning path and map of the official documentation

## Summary
**TL;DR:** A reading order for NestJS 12 in six stages, and a map of all 26 sections (192 menu entries) of the official documentation to the docs in this knowledge base that explain or test the same ground ✅[^nav]. Where no doc exists here yet, the map says so; read the official page.
**Use this when:** you start learning NestJS, look for the doc that covers a topic, or check what this knowledge base has not covered yet.
**Not this doc:** version requirements and v12 changes → `nestjs/versions-and-migration.md`; running the examples → `nestjs/lab-setup.md`.

## Scope
At docs repository commit e040060 (2026-12-01), the sidebar defined in `nav-items.ts` had 192 entries that open a docs page, in 26 sections; the four links to other sites (API Reference, Official courses, FAQ → Examples, Discover → Jobs board) are not counted ✅[^nav]. On 2026-12-04, `nav-items.ts` and `app.routes.ts` at commit 6c3251a (2026-12-02, then the docs repository's latest) were byte-identical to e040060's, and the 26 sections and 192 entries were recounted from the file ✅[^nav]. The map below follows that commit; its two entries newer than commit ec4a9e1, which other `nestjs/` docs cite, are FAQ → Batteries included and Coming to Nest → From Laravel ✅[^nav-diff]. One route outside the menu, `/enterprise`, is not a docs page: it redirects to `/consulting`, which sends the browser to the external consulting site ✅[^routes]. "Covered" below means a doc here explains the topic with its own sources and lab runs; it does not replace the official page's tutorials and API details.

## Catalog
### Reading order

| Stage | Goal | Read here | Then the official pages | Self-check |
|---|---|---|---|---|
| 1. Shape of an app | Modules, providers, controllers, how the container wires them | `nestjs/fundamentals/modules-and-dependency-injection.md` | First steps, Controllers, Providers, Modules, Custom providers | Explain the `UnknownDependenciesException` message for a missing export |
| 2. A request's path | Middleware, guards, interceptors, pipes, filters, validation | `nestjs/request-pipeline/request-lifecycle.md`, `nestjs/request-pipeline/validation-and-errors.md` | Middleware, Guards, Interceptors, Pipes, Exception filters, Validation, Execution context | Predict which filter handles an error thrown in middleware |
| 3. Lifetimes | Scopes, lifecycle hooks, shutdown | `nestjs/fundamentals/injection-scopes.md`, `nestjs/fundamentals/lifecycle-events.md` | Injection scopes, Lifecycle events, Module reference | Name every class that becomes request-scoped in a given chain |
| 4. Concurrency and data | The event loop, request context, transactions, guards, jobs on replicas | `nestjs/concurrency/synchronization-deep-dive.md`, then the five `nestjs/concurrency/` docs | Async local storage, TypeORM, Task scheduling, Distributed locks, Idempotency keys, Transactional outbox | Show why "check, then insert" in one transaction still duplicates |
| 5. Upgrading and running | v12 requirements, the lab | `nestjs/versions-and-migration.md`, `nestjs/lab-setup.md` | Migration guide, Version compatibility, Deployment | Name the minimum Node.js to run v12 and to run its CLI |
| 6. Breadth | Pick the areas your service uses | the map below; for a service with several business areas, `nestjs/project-structure/service-with-business-area-modules.md` | the matching section | — |

### Map of the official documentation

| Section (entries) | Pages | Covered here by |
|---|---|---|
| Introduction (1) | Introduction | — |
| Overview (10) | First steps, Controllers, Providers, Modules, Middleware, Exception filters, Pipes, Guards, Interceptors, Custom decorators | Providers, Modules: `fundamentals/modules-and-dependency-injection.md`; Middleware, Guards, Interceptors, Pipes, Exception filters (order): `request-pipeline/request-lifecycle.md`; Pipes, Exception filters (bodies): `request-pipeline/validation-and-errors.md`; Controllers (routing, v12 route conflicts): `request-pipeline/routing-and-route-conflicts.md`; Interceptors (in depth): `request-pipeline/interceptors-and-serialization.md`; Custom decorators: `request-pipeline/execution-context-and-custom-decorators.md`; First steps not yet |
| Fundamentals (12) | Custom providers, Asynchronous providers, Dynamic modules, Injection scopes, Circular dependency, Module reference, Lazy-loading modules, Execution context, Lifecycle events, Discovery service, Platform agnosticism, Testing | Custom providers, Circular dependency: `fundamentals/modules-and-dependency-injection.md`; Injection scopes: `fundamentals/injection-scopes.md`; Lifecycle events: `fundamentals/lifecycle-events.md`; Asynchronous providers, Dynamic modules, Module reference, Lazy-loading modules, Discovery service: `fundamentals/dynamic-modules-and-module-reference.md`; Execution context: `request-pipeline/execution-context-and-custom-decorators.md`; all of these together: `fundamentals/fundamentals-and-pipeline-deep-dive.md`; Testing (run with Jest and Vitest on 2026-12-04): `testing-apis-and-tooling/unit-and-e2e-testing.md`; Platform agnosticism not yet |
| Application (11) | Configuration, Validation, Serialization, Logging, Events, Task scheduling, Queues, HTTP client, Internationalization, Mail, File storage | Validation: `request-pipeline/validation-and-errors.md`; Task scheduling (several instances): `concurrency/replicas-and-scheduled-jobs.md`; Serialization: `request-pipeline/interceptors-and-serialization.md`; Configuration, Logging: `application/configuration-and-logging.md`; Events, Queues (docs only): `application/events-cqrs-and-queues.md`; HTTP client, Internationalization, Mail and File storage (docs only): `application/http-client-files-mail-and-i18n.md`; all of these together: `application/application-techniques-deep-dive.md` |
| Data (8) | Overview, TypeORM, Drizzle, MongoDB, Prisma, MikroORM, Sequelize, Caching | All eight (TypeORM, Drizzle and Caching run on 2026-12-04; MongoDB, Prisma, MikroORM, Sequelize from the docs): `data/data-and-caching-deep-dive.md`, `data/orm-integrations-side-by-side.md`, `data/typeorm-module.md`, `data/caching-with-cache-manager.md`; TypeORM transactions across services: `concurrency/transactions-and-unit-of-work.md` |
| Security (7) | Authentication, Authorization, Encryption and Hashing, Security headers, CORS, CSRF Protection, Rate limiting | All seven (Authorization and the encryption half of Encryption and Hashing from the docs, the rest run on 2026-12-04): `security-and-observability/authentication-and-authorization.md`, `security-and-observability/web-security-defaults.md`, deep dive `security-and-observability/security-reliability-observability-deep-dive.md` |
| HTTP (10) | Versioning, Cookies, Session, File upload and streaming, Compression, Streaming responses, Server-Sent Events, Model-View-Controller, HTTP adapters, Webhooks | HTTP adapters (middleware on Fastify): `request-pipeline/request-lifecycle.md`; File upload: `application/http-client-files-mail-and-i18n.md`; [Server-Sent Events](../web-apis/server-sent-events/sse-server-frameworks.md); others not yet |
| Observability (10) | Overview, SDK, Manual instrumentation, Distributed tracing, Error monitoring, Dashboard, Production rules, MCP server, OpenTelemetry, Choosing an APM | Overview, OpenTelemetry (run on 2026-12-04): `security-and-observability/resilience-health-and-tracing.md`; others not yet |
| Reliability (6) | Resilience, Idempotency keys, Transactional outbox, Durable workflows, Distributed locks, Health checks | Idempotency keys, Transactional outbox, Distributed locks (from the docs, then run as two instances in the lab on 2026-12-03): `concurrency/choosing-a-concurrency-guard.md`, `concurrency/replicas-and-scheduled-jobs.md`; Resilience, Health checks (run on 2026-12-04), Durable workflows (from the docs): `security-and-observability/resilience-health-and-tracing.md` |
| Tutorials (16) | Overview and 15 step-by-step builds (JWT API, Google login, MongoDB CRUD, GraphQL, e-commerce, multi-tenant SaaS, project management, real-time chat, booking system, background jobs, file uploads, payments with webhooks, AI chat, MCP server, RabbitMQ microservices) | Not covered by design: this knowledge base explains, the tutorials teach by building |
| GraphQL (18) | Quick start to Federation | Quick start (from the docs): `testing-apis-and-tooling/api-styles-openapi-graphql-websockets.md`; others not yet |
| WebSockets (6) | Gateways, Exception filters, Pipes, Guards, Interceptors, Adapters | Gateways (run on 2026-12-04, with a guard and exceptions): `testing-apis-and-tooling/api-styles-openapi-graphql-websockets.md`; others not yet |
| MCP (5) | Overview, Primitives, Transports, Testing, Migration | Overview, Testing (from the docs): `testing-apis-and-tooling/ai-mcp-and-tooling.md`; others not yet |
| AI (6) | Overview, Models, Tools, Agents, Embeddings, Testing | Overview (from the docs): `testing-apis-and-tooling/ai-mcp-and-tooling.md`; others not yet |
| Microservices (13) | Overview, Redis, MQTT, NATS, RabbitMQ, Kafka, gRPC, Custom transporters, Exception filters, Pipes, Pre-request hooks, Guards, Interceptors | Overview, NATS, gRPC, Exception filters, Pipes, Pre-request hooks, Guards, Interceptors: `microservices/transports-clients-and-pipeline.md`, `microservices/grpc-and-brokers.md`, both together in `microservices/microservices-deep-dive.md`; Kafka (`RegExp` patterns, docs only): `microservices/grpc-and-brokers.md`; v12 changes: `versions-and-migration.md`; Redis, MQTT, RabbitMQ, Custom transporters not yet |
| Deployment (1) | Deployment | `testing-apis-and-tooling/ai-mcp-and-tooling.md` (from the docs) |
| Standalone apps (1) | Standalone apps | used by the dependency-injection probe (`fundamentals/modules-and-dependency-injection.md`, `NestFactory.createApplicationContext()`); a worker program built on it (run on 2026-12-16): `project-structure/service-transports-and-integrations.md` |
| CLI (5) | Overview, Workspaces, Libraries, Usage, Scripts | `nest upgrade` and Node.js floors: `versions-and-migration.md`; Overview, Workspaces (from the docs): `testing-apis-and-tooling/ai-mcp-and-tooling.md`; Overview, Workspaces, Libraries (`nest new`, `nest generate app` and `nest generate library` run on 2026-12-16): `project-structure/starting-a-new-project.md`; others not yet |
| OpenAPI (8) | Introduction to Other features | Introduction (run on 2026-12-04), CLI plugin (from the docs): `testing-apis-and-tooling/api-styles-openapi-graphql-websockets.md`; others not yet |
| Recipes (13) | REPL, CRUD generator, SWC, Passport, Hot reload, Router module, CQRS, Serve static, Next.js, Supabase, Commander, Async local storage, Socket activation | Async local storage: `concurrency/request-context-and-async-local-storage.md`; CQRS: `application/events-cqrs-and-queues.md`; others not yet |
| Coming to Nest (7) | From Express, Fastify, Spring Boot, ASP.NET Core, Django, FastAPI, Laravel | Express, Spring Boot (from the docs): `testing-apis-and-tooling/ai-mcp-and-tooling.md`; others not yet |
| FAQ (13) | Batteries included, Nest vs Fastify/Express/Hono, Serverless, Cloudflare Workers, HTTP adapter, Keep-Alive connections, Global path prefix, Raw body, Hybrid application, HTTPS & multiple servers, Request lifecycle, Common errors, Version compatibility | Request lifecycle: `request-pipeline/request-lifecycle.md`; Hybrid application: `microservices/transports-clients-and-pipeline.md`; Version compatibility: `versions-and-migration.md`; Common errors (dependency errors): `fundamentals/modules-and-dependency-injection.md`; Serverless (from the docs): `testing-apis-and-tooling/ai-mcp-and-tooling.md`; others not yet |
| Devtools (2) | Overview, CI/CD integration | Overview (from the docs): `testing-apis-and-tooling/ai-mcp-and-tooling.md`; others not yet |
| Migration guide (1) | Migration guide | `versions-and-migration.md` |
| Discover (1) | Who is using Nest? | — |
| Support us (1) | Support us | — |

All paths in the last column are relative to `knowledge/nestjs/`.

## Lookup notes
- The section sizes add up to 192: 1 + 10 + 12 + 11 + 8 + 7 + 10 + 10 + 6 + 16 + 18 + 6 + 5 + 6 + 13 + 1 + 1 + 5 + 8 + 13 + 7 + 13 + 2 + 1 + 1 + 1 ✅[^nav].
- docs.nestjs.com answered HTTP 200 for `/fundamentals/this-page-does-not-exist` ✅[^lab], so a link checker that reads only status codes cannot catch a wrong docs URL; the menu file is the reliable list ✅[^nav].
- Several page files have different names from their URLs (for example `components.md` is served at `/providers`, `provider-scopes.md` at `/fundamentals/injection-scopes`) ✅[^routes][^routes-fund], so cite the URL from the menu, not the file name.

## Takeaways
- Learn stages 1 to 4 before writing services that write data concurrently.
- When a topic shows "not yet", read the official page; do not infer behaviour from a neighbouring topic.

## Verification status
- Verified: 9 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `nestjs/lab-setup.md` — the lab of 2026-12-01; here, `curl -s -o /dev/null -w '%{http_code}'` against docs.nestjs.com paths. `lab-setup.md` does not record this run; the review of 2026-12-04 repeated it (04:01 UTC): `/fundamentals/this-page-does-not-exist` → `200`, and the re-run kept as evidence is `research/nestjs/docs-site-status-2026-12-04/out-status.txt`. [^lab]
- [nav-items.ts (docs.nestjs.com, commit e040060)](https://github.com/nestjs/docs.nestjs.com/blob/e04006092409624ca9e8931757a616932af82e01/src/app/shared/nav/nav-items.ts) — NestJS, 2026. Rank 1. Backs: the 26 sections and 192 entries that open a docs page; the four external links. [^nav]
- [Comparing ec4a9e1...e040060 (docs.nestjs.com)](https://github.com/nestjs/docs.nestjs.com/compare/ec4a9e1cd35e2f5fb46cd86f4851eaffd1f66fdb...e04006092409624ca9e8931757a616932af82e01) — NestJS, 2026. Rank 1. Backs: the two menu entries added to `nav-items.ts` between the two commits. [^nav-diff]
- [app.routes.ts (docs.nestjs.com, commit e040060)](https://github.com/nestjs/docs.nestjs.com/blob/e04006092409624ca9e8931757a616932af82e01/src/app/app.routes.ts) — NestJS, 2026. Rank 1. Backs: the `/enterprise` redirect to `/consulting` and its external URL; `components.md` (`ComponentsComponent`) served at `/providers`. [^routes]
- [fundamentals.routes.ts (docs.nestjs.com, commit e040060)](https://github.com/nestjs/docs.nestjs.com/blob/e04006092409624ca9e8931757a616932af82e01/src/app/homepage/pages/fundamentals/fundamentals.routes.ts) — NestJS, 2026. Rank 1. Backs: `provider-scopes.md` (`ProviderScopesComponent`) served at `/fundamentals/injection-scopes`. [^routes-fund]

## Related
- `nestjs/lab-setup.md` — running the examples.
- `nestjs/versions-and-migration.md` — what changed in v12.
- `nestjs/best-practices.md` — the practices that follow from the covered docs.
