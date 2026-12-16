---
schema: topic-index/v1
kind: subtopic
topic: nodejs/express-service
last-updated: 2026-12-16
---

# A Node.js service with several business areas (TypeScript, Express 5)

How one Node.js service written in TypeScript with plain Express 5 is structured when it has several business areas: the folder layout and the lint-time checks that keep the areas apart, the day-one steps, the edges (HTTP, WebSocket, an external API, a worker program, migrations), events through a transactional outbox, and configuration from environment variables. Every doc is backed by one lab run of 2026-12-16 on Node.js 24.22.1 (`research/nodejs/express-service-structure-2026-12-16/`). Not covered: the rules without Node.js (`software-design/architecture-styles/modular-monolith.md`), NestJS (`nestjs/`), and the Node.js runtime itself (`javascript/node/`, `js-runtime/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [service-with-business-areas.md](service-with-business-areas.md) | concept | One package, a folder per business area with public files and a private `internal/`, composition roots under `programs/`; what TypeScript alone, ESLint `no-restricted-imports`, dependency-cruiser, project references and workspace packages with `exports` each refuse and when; import cycles at run time; module, alias and build settings; the annotated folder tree | verified |
| [service-structure-deep-dive.md](service-structure-deep-dive.md) | deep-dive | Every option the lab tried and what it cost: three layouts, five boundary mechanisms, the six modular-monolith rules in TypeScript (branded `Tx` against `AsyncLocalStorage`, DTOs, read models), Express 5 specifics, tests and build, library choices, invariants, a "where does it go" table, misconceptions, what was not tested | verified |
| [starting-a-new-project.md](starting-a-new-project.md) | how-to | Nine day-one steps: an ES module package with exact versions and a lockfile, two tsconfig files for `nodenext` and type stripping, the folders, the configuration loader, `createApp`, the first area with its test, the two boundary checks beside TypeScript 6, migrations and the CI order; a verify table and the error messages met in the lab | verified |
| [service-transports-and-integrations.md](service-transports-and-integrations.md) | concept | The application factory against a module-level app, routers and DTOs in the area's folder, `express.json` limits and error types, the Express 5 error middleware and async handlers, status codes, a WebSocket hub that drops a slow client, shutdown with keep-alive and WebSocket connections, a provider client with one deadline and one idempotency key, the worker without Express, one migration history | verified |
| [service-messaging-and-outbox.md](service-messaging-and-outbox.md) | concept | Dual write failing in both orders, the transactional outbox and its relay in the worker, a relay that stops between publish and mark, the idempotent consumer, acknowledging after the commit, Redis Pub/Sub against Streams with a consumer group; Kafka and RabbitMQ from their documentation | verified |
| [service-configuration.md](service-configuration.md) | concept | A typed section per owner with a prefix, one loader per program fed a plain object, every problem in one error before listening, a `Secret` type tested on ten printing paths; `process.env` at the point of use, a global config object, envalid, convict and dotenv compared | verified |

## References
- [Express FAQ](https://expressjs.com/en/starter/faq.html) — Express project, living. Backs: Express prescribes no application structure, which is why this subtopic exists.
- [Modules: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html) — Node.js project, v24. Backs: the way the lab runs TypeScript.

## Related
- `software-design/architecture-styles/modular-monolith.md` — the six rules these docs apply.
- `go/packages-modules/` and `rust/project-structure/` — the same service structure in Go and Rust.
- `nestjs/` — the same concerns with a framework that provides modules and injection.
- `js-runtime/` and `javascript/node/` — the runtime under the service.
