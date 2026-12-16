---
schema: deep-dive/v1
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3 on Express, Node.js 24.22.1 on Windows 11 x64, TypeScript 6.0.3 compiled to CommonJS, lab of 2026-12-16", "PostgreSQL 17.12 through @nestjs/typeorm 12.0.3 and TypeORM 1.1.4; Redis 8.12.0 through ioredis 6.2.0; ws 8.23.2", "@nestjs/config 12.1.1, zod 4.6.7, Nest CLI 12.0.15, eslint-plugin-boundaries 7.4.5, dependency-cruiser 18.9.1, Vitest 5.1.2, pnpm 12.21.0", "docs.nestjs.com read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: nestjs/project-structure/service-with-business-area-modules.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/starting-a-new-project.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-transports-and-integrations.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-messaging-and-outbox.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-configuration.md, on: 2026-12-16 }
tags: [nestjs, project-structure, modular-monolith, decision-record, feature-modules, ports, composition-root, nest-cli, monorepo, dto, websocket, outbox, worker, configuration, testing]
ranked-sources: true
---

# Structuring a NestJS service with several business areas: the decisions and their evidence

## Summary
**TL;DR:** The layout `src/<program root files>` + `src/areas/<business area>` + `src/kernel` + `src/platform/<technical part>` + `src/queries` + `src/migrations`, in one package built in the Nest CLI's standard mode, is what was left after each simpler layout failed a test in a lab: folders by layer let the orders service write stock below zero, area modules by convention let another module register the area's entity and do the same, and area modules that import each other did not start. Nest's module system enforces who may inject what; it does not enforce who may import which file, so the boundary needs a lint rule or a dependency checker, and a dependency between areas needs a port bound in the root module ✅[^lab].
**Use this when:** you must decide, or explain, where a piece of a NestJS service goes (a controller, a DTO (data transfer object), an entity, a gateway, a client of an external API, a consumer, a setting, a test) or review a layout and want the reason behind each folder.
**Depth:** the path from the generated project to the final layout, with every rejected option and what it cost in the lab; what each tool refuses; one order followed through every folder and both programs; a "where does it go" table; the invariants; what the lab corrected in common beliefs; what was not tested.

## 1. Mental model

### 1.1 Words first
- **Business area**: a part of the service that owns its rules and its tables (orders, inventory, payments). The unit this whole doc is about.
- **Module**: a Nest module, a class with `@Module()`. A file is called a file here, never a module.
- **Public surface**: what the rest of the program may use of an area. Here: what `areas/<area>/index.ts` exports.
- **Port**: an abstract class an area declares for something it needs from outside. **Adapter**: the class that serves a port, or that connects a transport (HTTP, WebSocket, a message) to an area.
- **Composition root**: the one place that knows every concrete class and wires them. Here: a program's root module.
- **Program**: one process started from one entry file. The lab has three: the API, the worker, the migration command.
- **DTO** (data transfer object): a class or type that describes the data crossing one edge in one direction, such as the body of one request. **Barrel file**: an `index.ts` that re-exports other files so that importers name the folder. **CI** (continuous integration): the checks that run on every push. **e2e**: end-to-end.

### 1.2 The picture to keep
Imports point down and never sideways. The arrows below are the ones dependency-cruiser found in the lab's final tree ✅[^lab]:

```
main.ts ───► api.module.ts ────┬─► areas/orders ────┐
                               ├─► areas/payments ──┼─► platform ─► kernel
worker.ts ─► worker.module.ts ─┴─► areas/inventory ─┘
             api.module.ts ───► queries          (worker.module.ts imports areas/inventory only)
migrate.ts ─► migrations
```

No arrow joins two areas. Orders reaches inventory and payments only at run time, through two ports that `api.module.ts` binds. The picture leaves out the arrows from the program roots to `platform`, which also exist.

## 2. Concept architecture

### 2.1 What any layout has to answer
1. Which code may call which, and what refuses a wrong call: the compiler, the framework at start, a tool in CI, or nobody?
2. How does one area use another without the two files importing each other?
3. Where does a write that spans two areas get its one transaction?
4. Where does each transport's shape live, so that a table change does not change the API?
5. What does a second program load, and what does it not need?
6. Who owns each setting?

### 2.2 The path, option by option
| Step | Layout | What the lab showed | Verdict |
|---|---|---|---|
| 0 | What `nest new` generates: one module, `app.controller.ts`, `app.service.ts` | A working build and test set-up, and nowhere to put a second area ✅[^lab] | Keep the set-up, replace the sample files |
| 1 | Folders by layer (`controllers/`, `services/`, `repositories/`, `entities/`, `dto/`), one module | Order files in 5 folders; the orders service injected the stock repository and wrote `onHand: -5` behind a 201 ✅[^lab] | Rejected |
| 2 | A folder and a Nest module per area, `exports` as the boundary | Injection of a non-exported provider failed at start, but a second module listed the class again (2 instances), and another registered the entity with `forFeature()` and wrote `on_hand: -5` ✅[^lab] | Not enough alone |
| 3 | Step 2 plus areas that import each other's modules | Two module files importing each other: `UndefinedModuleException`; started only with `forwardRef()` on both modules and both constructors ✅[^lab] | Rejected |
| 4 | Step 2 plus ports bound in the root, plus an import rule in CI | No file cycle; every import violation tried was refused by the rule ✅[^lab] | Chosen |
| 5 | Each area a workspace package with an `exports` map | Undeclared and deep imports refused by the type checker and by Node.js ✅[^lab] | Stronger; kept for when areas need separate builds or owners |
| 6 | Nest CLI monorepo mode, areas as `libs/` | A file outside the library's `index.ts` was importable through the generated alias and the build passed ✅[^lab] | Does not add a boundary by itself |

### 2.3 What enforces what
| Rule | TypeScript | Nest at start | ESLint rule | dependency-cruiser | Node.js at run time |
|---|---|---|---|---|---|
| Only exported providers are injected | no | yes ✅[^lab][^docs-modules] | no | no | no |
| No import of another area's files | no ✅[^lab] | no ✅[^lab] | yes ✅[^lab] | yes ✅[^lab] | only across packages with `exports` ✅[^lab][^node-packages] |
| No file cycle | no ✅[^lab] | only between module files, as `UndefinedModuleException` ✅[^lab] | not with the two rule sets tried ✅[^lab] | yes ✅[^lab] | no: CommonJS hands out an unfinished object ✅[^lab][^node-modules] |
| A port is bound to a class that fits | yes, through `bindPort()` ✅[^lab] | no: a wrong class failed at the first call ✅[^lab] | no | no | no |
| A cross-area write uses the transaction | yes, through the branded `Tx` ✅[^lab] | no | no | no | no |

### 2.4 Who owns what
| Thing | Owner | Others get |
|---|---|---|
| A table, its entity, its store | One area | The area's facade service, or a read model in `queries/` for reads |
| A business rule | One area | A method of the facade |
| A request or response shape | The area whose controller uses it | Nothing: other areas never see DTOs |
| An event's shape | The sending area | The receiver parses it into its own type |
| The provider's JSON | The area that calls the provider | A `DomainError` or a result of the area's own type |
| A setting | The area or platform part whose prefix it carries | The typed section, by injection |
| The wiring | The program's root module | Nothing |

## 3. How it works

### 3.1 Why `exports` is not the boundary
`exports` decides which providers an importing module may inject ✅[^docs-modules]. Everything else about a class stays reachable through a plain `import`: its constructor, its type, its decorators' side effects. That is why three different moves got past it in the lab: listing the class as a provider elsewhere, calling `new`, and `TypeOrmModule.forFeature([StockEntity])` in a foreign module ✅[^lab]. The consequence for structure: guard the import graph, and let `exports` document it.

### 3.2 Why a port, and why an abstract class
With a direct import, `OrdersModule` lists `InventoryModule` in `imports`, and the day inventory needs something from orders the two files import each other. The Nest docs say to avoid circular dependencies where possible and offer `forwardRef()` for the cases that remain ✅[^docs-circular]. A port turns the arrow around: orders declares `StockReserver`, inventory knows nothing of it, the root binds one to the other with `useExisting`, which resolves both tokens to the same singleton ✅[^docs-providers][^lab]. The token must exist at run time, so it is an abstract class or a `Symbol`, not an interface; the abstract class needs no `@Inject()` and doubles as the type ✅[^docs-providers][^lab].

The binding cannot sit in the root's own `providers`, because a module does not see the providers of the module that imports it; the lab's attempt failed with `UnknownDependenciesException` ✅[^lab]. So the root declares a small adapters module (imports the two serving areas, provides and exports the two ports) and passes it to `OrdersModule.register({ adapters })`, a dynamic module that adds it to its `imports`.

### 3.3 Why one package and standard mode
The service has three programs and one set of dependencies. In standard mode they are three files under `src/`, one `tsconfig.build.json` and one `dist/` ✅[^lab]. The CLI's monorepo mode exists for several projects in one workspace, uses Rspack by default and bundles each application into one file ✅[^docs-monorepo]; generating a second application converted the lab's project, added four build packages and ran an install ✅[^lab]. Nothing the service needed required that.

### 3.4 Why relative imports
A `paths` alias reads better than `'../../platform/database'` and brings a second resolver into every tool: `tsc` left the alias in the output and `node` could not find it, `nest build` rewrote it ✅[^lab][^ts-paths], and a test runner resolves modules on its own, so it needs a setting too: `moduleNameMapper` for Jest in the docs, `resolve: { tsconfigPaths: true }` in the Vitest configuration `nest new` generated ✅[^docs-libraries][^lab]. A `#` subpath import is resolved by Node.js itself and ran ✅[^lab][^node-packages], but its target is the compiled file under `dist/`, so a tool that runs the TypeScript sources directly would follow it to build output; that case was not run. The lab's service uses relative imports and has no resolver setting at all.

### 3.5 Where each edge goes
- **HTTP**: controller and request and response classes in the area; the global `ValidationPipe` and the `DomainError` filter as `APP_PIPE` and `APP_FILTER` in `platform/http`, so an application a test builds from the modules has them without running `main.ts` (shown with a small probe) ✅[^lab][^docs-pipes].
- **WebSocket**: the gateway in the area, the bounded broadcast in `platform/ws`; gateways are providers and share the HTTP port ✅[^docs-gateways].
- **External API**: a private `provider/` folder inside the area that calls it, behind the area's facade.
- **Events out**: an outbox row in the use case's transaction; the relay in the worker. **Events in**: a handler in the receiving area, called by a consumer the worker's root wires.
- **Settings**: a section beside its owner, loaded in the root.

Each is covered with its failing alternative in the three typed docs listed under Related.

### 3.6 Where the database pieces go
One `DatabaseModule` in `platform/database` opens the pool; each area registers its own entities with `forFeature()` and keeps them private. The transaction type `Tx` and `inTransaction()` live there too, because every area that writes needs them. Migrations are one history in `src/migrations/`, because the tables reference each other across areas ✅[^lab]. The lab uses TypeORM 1.1.4 through `@nestjs/typeorm` on `pg`, the same libraries as `nestjs/concurrency/transactions-and-unit-of-work.md` (TypeORM 1.1.3 there) and `nestjs/data/typeorm-module.md`, so the transaction results here add to the ones there and do not replace them.

## 4. Worked examples

### 4.1 One order through every folder and both programs
Values are from the lab's runs ✅[^lab]. No single run printed all eleven steps: the table joins several runs of the same use case (C2 for step 1; R4.1 and R4.2 for the HTTP answers and the state; E4 for the provider call of step 6 and E2 for the WebSocket message of step 8; M3 to M6 for steps 10 and 11).

| # | Where | What happens |
|---|---|---|
| 1 | `main.ts` | `ApiModule.forRoot(process.env)` validates 16 variables in four sections; `setUpApi(app)` sets the body limit, the `WsAdapter` and, in the lab, shutdown hooks (see §6.1); the API listens |
| 2 | `areas/orders/orders.controller.ts` | `POST /orders {"sku":"pen","qty":2}` passes the pipe as a `CreateOrderRequest`; the controller builds `{ sku, qty }` |
| 3 | `areas/orders/orders.service.ts` | Checks `OrdersConfig.maxQty`, opens the transaction |
| 4 | `areas/inventory/inventory.service.ts`, through `StockReserver` | `take(tx, 'pen', 2)`: stock 10 → 8, returns the unit price 150 |
| 5 | `areas/orders/orders.store.ts` | Inserts the order, total 300 |
| 6 | `areas/payments`, through `PaymentGateway` | `authorize(300, 'order-1')`; the client sends the key in the `idempotency-key` header and gets `ch_1` |
| 7 | `platform/outbox/outbox.ts` | Inserts the `orders.order-placed.v1` row with the same `tx`; commit |
| 8 | `areas/orders/orders.feed.ts` → `orders.gateway.ts` | After the commit each WebSocket client receives one `order.placed` message |
| 9 | Controller | `201 {"id":1,"sku":"pen","qty":2,"total_cents":300}` |
| 10 | `worker.ts`, `platform/outbox/outbox.relay.ts` | The relay publishes the row to the Redis stream `shop.events` and marks it sent |
| 11 | `worker.module.ts` → `areas/inventory/sales.handler.ts` | The consumer of group `inventory` hands the entry over; the handler records the event id and adds 2 to `units_sold` in one transaction; `XACK` |

State after step 9: `orders=1 pen_in_stock=8 outbox=1`. An order of 7 pens (1,050, over the fake provider's limit) fails at step 6 with `payment_declined`, HTTP 402, and leaves the same state.

### 4.2 The same order when a boundary is missing
| Missing piece | What the lab saw ✅[^lab] |
|---|---|
| No request class, body bound to the entity | `totalCents: 1` and `paymentToken: "forged"` stored and returned |
| No brand on the transaction parameter, pool manager passed | Declined order rolled back, stock 10 → 3 |
| Publish from the use case instead of the outbox | 1 stream entry for 0 orders |
| Consumer without the processed-events record, relay crashed once | 4 units counted for an order of 2 |
| `process.env.ORDERS_MAX_QTY` read in the service, variable unset | An order of 5,000 passed the limit check |

## 5. Reference & invariants

### 5.1 Invariants of the layout
Invariants 1 to 5 are what the lab's ESLint and dependency-cruiser rules check, and both exited 0 on the final tree ✅[^lab]; the part of 4 about tests is in the ESLint configuration only, 5 is in dependency-cruiser only, and "writes none" in 3 is a convention. Invariants 6 to 8 hold in the lab's code and no tool there checks them (the branded `Tx` makes the compiler refuse the pool's manager where 7 is followed).

1. An area imports its own files, `kernel/` and `platform/`. Never another area, never a program root.
2. `kernel/` imports nothing. `platform/` imports `kernel/` only.
3. `queries/` imports `platform/` and `kernel/`; it reads tables and writes none.
4. Program roots and tests import an area only through its `index.ts`.
5. No file cycle anywhere under `src/`.
6. Only `main.ts`, `worker.ts` and `migrate.ts` read `process.env`.
7. A method that writes on behalf of another area's use case takes a `Tx`.
8. An entity appears in no controller signature and no gateway message.

### 5.2 Where does it go
| Piece | Place |
|---|---|
| Controller, gateway, message handler | `areas/<area>/`, registered in the area's module |
| Request, response, event and message shapes | `areas/<area>/dto/` |
| Entity and the store that uses it | `areas/<area>/`, not exported |
| The use case that spans areas | The area that starts it; it declares ports for the rest |
| A port | `areas/<consumer>/<consumer>.ports.ts` |
| The binding of a port | The program's root module file |
| Client of an external API | `areas/<area>/provider/`, not exported |
| A screen over several areas | `queries/<name>/` |
| A type every area uses | `kernel/` |
| A technical part with no business rule | `platform/<part>/` |
| A setting | `<owner>.config.ts` beside its owner |
| A migration | `src/migrations/`, appended to the one list |
| Unit test | `<file>.spec.ts` beside the file |
| End-to-end test, fakes, fixtures | `test/`, `test/fakes/`, `test/fixtures/` |
| A second program | `src/<name>.ts` and `src/<name>.module.ts` |

### 5.3 The lab's variables, by owner
| Prefix | Owner | Programs |
|---|---|---|
| `HTTP_` | `platform/http` | API |
| `DB_` | `platform/database` | API, worker, migrate |
| `ORDERS_` | `areas/orders` | API |
| `PAYMENTS_` | `areas/payments` | API |
| `REDIS_` | `platform/redis` | worker |
| `WORKER_` | `worker.module.ts` | worker |

The API read 16 variables and the worker 10 ✅[^lab].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 What the chosen layout costs
- **More files for a small feature.** One area has a module, a service, a store, an entity, ports, DTOs and an index. For a service with one area the generated layout is enough.
- **A rule file is part of the architecture.** Delete the lint step and step 2 of §2.2 is back; nothing in Nest will notice ✅[^lab].
- **The adapters module is indirection.** A reader must open the root module to learn who serves `StockReserver`.
- **`platform/` attracts code.** 16 files import it in the lab ✅[^lab]; a business rule that lands there is imported by every area.
- **The area's `index.ts` is a barrel file, and the Nest docs advise against those.** The Circular dependency page says: "Avoid barrel files for module and provider classes." ✅[^docs-circular] The area's `index.ts` exports exactly such classes, because the import rules need one file per area to point at. The layout keeps the other half of the advice (no file imports the barrel of its own folder) and runs a no-cycle check; in a review re-run that check caught `orders.controller.ts` importing `./index` as a cycle, while a lone file importing `./index` passed every tool ✅[^lab]. `nestjs/project-structure/service-with-business-area-modules.md` §5 has the details.
- **The payment call sits inside the order's transaction** in the lab's use case, which keeps a transaction open during a network call. `nestjs/project-structure/service-transports-and-integrations.md` lists the alternative.
- **The lab's `setUpApi()` calls `enableShutdownHooks()`, so the test applications call it too.** `NB-14` in `nestjs/best-practices.md` says to call it once in `main.ts`; follow that, not the lab's shortcut.

### 6.2 Misconceptions the lab corrected
| Belief | What happened |
|---|---|
| "A provider that is not exported is private" | It cannot be injected; its class was still imported, listed again and constructed ✅[^lab] |
| "`forwardRef()` fixes a cycle" | It made the two modules start; the files still import each other, and the docs say the instantiation order is then indeterminate ✅[^lab][^docs-circular] |
| "A port removes circular dependencies" | The file cycle, yes; two services that each inject the other through a port still raised `CircularDependencyException` at start ✅[^lab] |
| "`useClass` and `useExisting` are interchangeable for a port" | `useClass` built a second service with a second store ✅[^lab] |
| "A global pipe in `main.ts` protects the application" | In a probe, the application a test built from the module, without running `main.ts`, had no pipe ✅[^lab] |
| "A Nest library hides what its `index.ts` does not export" | `@app/inventory/stock-secret` was imported and built ✅[^lab] |
| "TypeScript `private` hides a field" | `obj['store']` compiled, and a `private` field printed through `JSON.stringify` ✅[^lab] |
| "The outbox gives exactly-once delivery" | A relay killed between publish and mark published twice ✅[^lab] |
| "Validation in each `registerAs()` factory reports every problem" | With two sections, it reported one section's problem: 1 of 3 ✅[^lab] |

### 6.3 What was not tested
- Kafka and RabbitMQ as brokers (documentation and the Go and Rust labs only).
- Shutdown by a signal; every shutdown was a `close()` call, on Windows.
- A second replica of the API or of the worker, and the order of events with two relays.
- The workspace-package layout with real Nest modules in each package.
- The monorepo project with the `tsc` builder, and `nest start` for the second entry file.
- `engines` enforcement by pnpm or Node.js.
- Fastify as the HTTP platform.
- A cycle rule in ESLint (only dependency-cruiser's was run), and a lint rule that forbids a file from importing its own area's `index.ts`.
- The `WsAdapter`'s own `maxSendBufferSize` limit, and a gateway with `@nestjs/platform-socket.io` installed.
- A `paths` alias under a test runner.

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; every `out/*.txt` file, with a table of claims per file in the README; two of them are review re-runs of the same day (`out/review-rerun-own-index.txt`, `out/review-rerun-e2-shared-schema.txt`). [^lab]
- [Modules](https://docs.nestjs.com/modules) — NestJS, living (read 2026-12-16). Rank 1. Backs: encapsulation and `exports`. [^docs-modules]
- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living (read 2026-12-16). Rank 1. Backs: abstract classes and symbols as tokens, `useExisting`. [^docs-providers]
- [Circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency) — NestJS, living (read 2026-12-16). Rank 1. Backs: avoid circular dependencies where possible, `forwardRef()`, the advice on barrel files, indeterminate instantiation order. [^docs-circular]
- [Workspaces](https://docs.nestjs.com/cli/monorepo) — NestJS, living (read 2026-12-16). Rank 1. Backs: the two modes, the Rspack builder. [^docs-monorepo]
- [Libraries](https://docs.nestjs.com/cli/libraries) — NestJS, living (read 2026-12-16). Rank 1. Backs: test runners resolve path aliases on their own. [^docs-libraries]
- [Pipes](https://docs.nestjs.com/pipes) — NestJS, living (read 2026-12-16). Rank 1. Backs: `APP_PIPE` against `useGlobalPipes()`. [^docs-pipes]
- [Gateways](https://docs.nestjs.com/websockets/gateways) — NestJS, living (read 2026-12-16). Rank 1. Backs: gateways as providers on the HTTP port. [^docs-gateways]
- [TSConfig reference: paths](https://www.typescriptlang.org/tsconfig/paths.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: `paths` does not change emitted import paths. [^ts-paths]
- [Modules: Packages](https://nodejs.org/api/packages.html) — Node.js, living (read 2026-12-16). Rank 1. Backs: `exports` encapsulation, `#` subpath imports. [^node-packages]
- [Modules: CommonJS modules](https://nodejs.org/api/modules.html) — Node.js, living (read 2026-12-16). Rank 1. Backs: §Cycles. [^node-modules]

## Related
- `nestjs/project-structure/service-with-business-area-modules.md` — the structure itself: the tree, the tools, ports, transactions, tests.
- `nestjs/project-structure/starting-a-new-project.md` — from `nest new` to the first commit.
- `nestjs/project-structure/service-transports-and-integrations.md` — HTTP, WebSocket, an external API, the worker.
- `nestjs/project-structure/service-messaging-and-outbox.md` — outbox, relay, idempotent consumer.
- `nestjs/project-structure/service-configuration.md` — one validated section per owner.
- `software-design/architecture-styles/modular-monolith.md` — the six rules this layout applies.
- `software-design/architecture-styles/hexagonal-architecture.md` — ports and adapters as a style.
- `go/packages-modules/service-structure-deep-dive.md` and `rust/project-structure/service-structure-deep-dive.md` — the same decisions in Go and in Rust.
