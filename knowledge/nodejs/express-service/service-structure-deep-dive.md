---
schema: deep-dive/v1
topic: nodejs/express-service
status: verified
applies-to: ["Node.js 24.22.1 on Windows 11 x64 (type stripping, ES modules), pnpm 12.21.0, lab of 2026-12-16", "TypeScript 7.0.2 (`module: nodenext`); TypeScript 6.0.3 for the lint parser", "Express 5.3.0, pg 8.23.1, node-pg-migrate 9.0.1, zod 4.6.7, ws 8.23.2, redis (node-redis) 6.4.0", "ESLint 10.17.0, typescript-eslint 8.76.0, dependency-cruiser 18.9.1, Vitest 5.1.2 (comparison only)", "PostgreSQL 17.12, Redis 8.12.0 (containers); Kafka and RabbitMQ not run"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: nodejs/express-service/service-with-business-areas.md, on: 2026-12-16 }
  - { path: nodejs/express-service/starting-a-new-project.md, on: 2026-12-16 }
  - { path: nodejs/express-service/service-transports-and-integrations.md, on: 2026-12-16 }
  - { path: nodejs/express-service/service-messaging-and-outbox.md, on: 2026-12-16 }
  - { path: nodejs/express-service/service-configuration.md, on: 2026-12-16 }
tags: [nodejs, typescript, express, express-5, project-structure, modular-monolith, business-area, composition-root, eslint, dependency-cruiser, dto, zod, asynclocalstorage, transaction, websocket, outbox, idempotent-consumer, redis, configuration, node-test, vitest, esm, decision-record]
ranked-sources: true
---

# Structuring a Node.js service with several business areas (TypeScript, Express 5): every option the lab tried

## Summary
**TL;DR:** The layout the lab ends with is one package, `src/<business area>/` folders whose top-level files are public and whose `internal/` folder is private, `src/platform/` for technical code, `src/programs/<name>/main.ts` as the composition roots, and two lint-time checks, because neither TypeScript nor Node.js nor Express enforces a boundary inside a package. Each part is what remained after a simpler option failed in a run: layer folders and unchecked area folders both sold stock they did not have; a body bound to the business type saved a forged total; a transaction kept in `AsyncLocalStorage` lost its scope in two small slips; a module-level Express app could not be imported twice; `process.env` read in a handler failed on the first order.
**Use this when:** you must decide, or explain, where a piece of a Node.js service goes (a router, a request or response type, a WebSocket hub, a consumer, a provider client, a job, a second program, an environment variable, a test), or which tool should refuse a wrong import.
**Depth:** the three layouts and five boundary mechanisms with what each refused and when; the six rules of the modular monolith in TypeScript, each with its failing alternative; the edges (HTTP (Hypertext Transfer Protocol), WebSocket, an external API (application programming interface), worker, migrations, messaging on Redis); configuration with three alternatives and three libraries; tests, build and package settings; the library choices and their reasons; invariants, a "where does it go" table, misconceptions the lab corrected, and what was not tested.

## 1. Mental model

### 1.1 Words first
- **Business area**: the code of one part of the business (orders, inventory, payments). This is the unit of the layout. The word "module" is avoided for it: in Node.js and TypeScript a module is one file, and in NestJS it is a class marked `@Module`.
- **Public surface**: the files of an area that other code may import. Here: the files directly in the area's folder.
- **Composition root**: the one place per program that creates every part and connects them; here `src/programs/<name>/main.ts`.
- **Adapter**: a thin piece of code that translates between the outside (HTTP, a message, a provider's API) and one call on a business area.
- **DTO (data transfer object)**: a type that exists only to describe data on a wire: a request body, a response body, an event payload.
- **TS followed by a number** (TS2345, TS6307 …): the number of a TypeScript compiler error.

### 1.2 The picture to keep
Express answers the structure question with "There is no definitive answer to this question" ✅[^express-faq], and inside one package any file can import any exported name of any other file. So the picture has two layers: the **folders** say what the boundaries are, and the **lint step** is the only thing that makes them real.

```text
programs/api/main.ts ─┬─> orders ──────┐        programs/worker/main.ts ─┬─> inventory
 (Express, ws)        ├─> inventory ───┼─> kernel, platform              ├─> platform/outbox
                      ├─> payments ────┘                                  └─> platform/redis
                      └─> queries ───────> platform/db                    (no express, no ws)

orders ──x──> inventory      no area imports another area
anything ──x──> <area>/internal/   except files of that same area
platform, kernel, queries ──x──> any area
```

The arrows are a simplified drawing of the folder-level import graph that dependency-cruiser computed for the lab's service (npm packages and the individual `platform` folders are left out); the three crossed arrows are the rules it and ESLint enforce ✅[^lab].

## 2. Concept architecture

### 2.1 What any layout has to answer
Where does a change to one business rule land; what stops one area from writing another's data; how do two areas cooperate without importing each other; what crosses the wire; who owns a transaction that spans areas; how does a second program reuse the areas without dragging the web framework along; and which of these answers does a tool check.

### 2.2 The path, option by option
| # | Option | What the run showed | Verdict |
|---|---|---|---|
| a | Folders by technical layer | 5 of 7 files mention stock; the order service writes the stock repository; compiles; stock ends at -3 ✅[^lab] | rejected |
| b | Folder per area, `internal/` by convention | a deep import, a test reaching into `internal/` and two import cycles all compile; stock ends at -3 ✅[^lab] | rejected |
| c1 | (b) + ESLint `no-restricted-imports` | 5 errors: the deep import, both cross-area imports, the outside test; no cycle reported ✅[^lab] | kept, for the editor |
| c2 | (b) + dependency-cruiser | 7 errors: the same violations and both cycles ✅[^lab] | kept, for the graph |
| c3 | TypeScript project references | unreferenced project refused (TS6307); a referenced project's private file importable; reference cycle refused (TS6202) ✅[^lab] | not needed |
| c4 | Workspace package per area with `exports` | deep package import refused by tsc (TS2307) and by Node.js (`ERR_PACKAGE_PATH_NOT_EXPORTED`); undeclared dependency refused; a relative path out of the package accepted by both ✅[^lab] | strongest, heavier, still needs lint |

### 2.3 What enforces what
`no-restricted-imports` reads the import text, covers static imports only, and accepts regular expressions ✅[^eslint-nri]. dependency-cruiser resolves every import, so its rules are about files: `forbidden` rules and the `circular` condition ✅[^depcruise]. The lab's configuration also uses group matching (a part of the `from` path captured in brackets and reused in the `to` condition, there as `$2`) to say "the same area", and `reachable` to say "the worker's entry file must not reach `express`", and both behaved as written ✅[^lab]. A rule that never fires proves little, so the lab pointed the same rule at the api's entry file as a control: it reported both `express` and `ws` with the path that reaches them ✅[^lab]. Node.js enforces one thing only, and only across packages: with `exports` defined, other subpaths of the package are no longer available to importers ✅[^node-packages]. A project reference makes an import load the referenced project's declaration files ✅[^ts-refs], which is a build-order mechanism, not a privacy one.

### 2.4 Who owns what
| Thing | Owner | Because |
|---|---|---|
| Business types and rules | the area's public file and `internal/` | one change, one folder |
| SQL (Structured Query Language) of an area's tables | `<area>/internal/*-repo.ts` | nobody else writes those tables |
| Router, request DTO, response DTO | `<area>/http.ts` | they change with the use case |
| Event DTO | the publishing area's `events.ts` | the publisher owns the contract |
| Interfaces an area needs from others | the consuming area's public file | the consumer knows what it needs |
| Error class → HTTP status | the api's `app.ts` | only a composition root knows all areas |
| Environment variables | a `config.ts` beside the code that uses them | declared where used |
| Cross-area read queries | `src/queries/` | they belong to no single area |
| Table definitions | `migrations/`, one history | one database, one order of changes |

## 3. How it works

### 3.1 Rule 1 and 2: public surface, consumer interfaces, wiring
Each area exports a factory (`createOrders(deps)`) and declares, in its own words, what it needs: `StockTaker`, `Authorizer`, `EventRecorder`, `Broadcaster`, one method each. TypeScript compares shapes, so the object returned by `createInventory` satisfies `StockTaker` without either file importing the other; an object without the method is TS2741 at the composition root ✅[^lab]. Types are erased before the program runs: a wiring forced with `as unknown as StockTaker` started, and failed on the first order with `TypeError: deps.stock.take is not a function` ✅[^lab]. There is no container; `main.ts` is one function of constructor calls. `software-design/oop/dependency-injection.md` compares that with a container.

No `index.ts` barrel: importers name the file (`orders/orders.ts`). `js-runtime/barrel-files.md` has the measurements behind that choice.

### 3.2 Rule 3: a small shared kernel
`kernel/kernel.ts` is 19 lines with no imports: branded types `OrderId`, `Sku` (stock keeping unit) and `Cents`, and their constructors ✅[^lab]. A brand makes two plain values different types: an order id where a SKU (stock keeping unit) is required is TS2345, and so is a bare string ✅[^lab]. Anything with behaviour stays in an area.

### 3.3 Rule 4: a DTO per direction
The bound-body alternative, the strict request schema, the response mapper and the status codes are in `service-transports-and-integrations.md`. The decision recorded here is the library: Zod, because it infers the static type from the schema that does the run-time check ✅[^zod-basics], and the same library validates the environment. `z.object` strips unknown keys and `z.strictObject` rejects them ✅[^zod]; requests use the strict form, the event consumer uses the loose form on purpose, so that a publisher can add a field without breaking it.

### 3.4 Rule 5: one transaction, opened by the coordinator and passed along
`pool.inTx(fn)` takes a client from the pool, runs `BEGIN`, calls `fn(tx)`, and commits or rolls back. node-postgres requires that all statements of a transaction use the same client ✅[^pg-tx], and `Tx` is how the code says so: a branded type that only `inTx` produces. `inventory.take(tx, sku, qty)` cannot be called with the pool (TS2345) ✅[^lab]. With a payment declined after the stock was taken, the explicit version left `orders=0`, stock 10, `outbox=0` ✅[^lab].

The alternative keeps the transaction in an `AsyncLocalStorage`, which "creates stores that stay coherent through asynchronous operations" ✅[^node-als], and lets repository functions use `als.getStore() ?? pool`. `getStore()` returns `undefined` outside `run()` ✅[^node-als], and the fallback turns that into a silent autocommit:

| Variant | Result after the declined payment | What went wrong |
|---|---|---|
| Every write inside the callback | `orders=0`, stock 10, `outbox=0` | nothing |
| Slip A: `takeStock` called one line above `runInTx` | stock 7, no order | the call ran on the pool and committed by itself |
| Slip B: the event row queued inside the callback, written by a batching timer created at startup | 1 outbox row, no order | the timer's callback sees no store (`undefined`), so its write used the pool |

All three compiled, and neither slip produced an error or a warning about the transaction: the only message was the expected "payment declined" ✅[^lab]. Removing the fallback would turn slip A into an exception, which is better, but slip B would still need the batcher to carry the transaction (neither change was run). The explicit parameter costs one argument per function, and with it a write that has no transaction to pass does not compile: the lab's `pool-as-tx.ts` variant, which passes the pool where a `Tx` is required, is TS2345 ✅[^lab].

### 3.5 Rule 6: reads across areas
`queries/order-summary.ts` joins `orders` and `products` in one statement. The loop through `orders.recent()` and `inventory.product()` returned the same 5 rows with 6 statements ✅[^lab]. Read models may read any table; they never write. `performance/database-query-performance.md` covers this pattern (one query for the list, then one per row) in general.

### 3.6 Express: the factory, errors, body limits, shutdown
`createApp(deps)` against a module-level app, the Express 5 handling of rejected promises ✅[^express-5], `express.json` errors, the error middleware and the shutdown sequence are in the transports doc with their runs. Two findings changed the lab's own code and are worth keeping here. First, the connection of a request that was in flight when `server.close()` was called stayed open as keep-alive after its response (2 connections were still open 300 ms later) until `closeIdleConnections()` was called; `main.ts` now repeats that call while it waits ✅[^lab]. Second, `closeAllConnections()` left an upgraded WebSocket connection open; only the hub's own close (code 1001) let the server finish ✅[^lab].

### 3.7 WebSocket, the provider client, the worker, migrations
The hub is `platform` code that sends strings and bounds each client's queue by `bufferedAmount` ✅[^ws]; the choice of `ws` follows from what Node.js ships: its global `WebSocket` is described as "A browser-compatible implementation of WebSocket" ✅[^node-globals], the class a client uses, and the lab needed the server side. The provider client is private to payments. The worker is a second composition root whose graph has no `express` and no `ws` ✅[^lab]. One migration history serves the one database. Details and runs: the transports doc.

### 3.8 Messaging
Dual write, the outbox row in the order's transaction, the relay that publishes twice after a crash, the consumer that records processed event ids, and Redis Pub/Sub against Streams are in `service-messaging-and-outbox.md`. The client is node-redis, which redis.io names as "the recommended client library for Node.js/JavaScript" ✅[^redis-node]; ioredis is the common alternative. Kafka and RabbitMQ were not run.

### 3.9 Configuration
Sections per owner, one loader fed a plain object, every problem in one error, exit before listening, a `Secret` type: `service-configuration.md`. The alternatives run were `process.env` in a handler, a global config object, and three libraries.

### 3.10 Tests, build and package settings
- **Unit tests** sit beside the code as `*.test.ts` and run from source with `node --test`; with process-level test isolation, the runner executes each matching test file in a separate child process ✅[^node-test]. `tsconfig.build.json` excludes them: 0 test files in `dist/`, 3 without the exclude ✅[^lab].
- **A private function** is tested by a file beside it inside `internal/`; a test elsewhere that imports `internal/` is refused by both checks ✅[^lab].
- **Integration tests** live in `tests/integration/` because a flow uses several areas; helpers in `tests/support/`.
- **Database isolation**: `freshSchema()` creates a schema with a random name, runs the migrations into it, and opens a pool whose connections have it as `search_path`. Two test files ran in parallel and passed. The alternative, two files on the same tables, failed in parallel (`2 !== 1`) and passed with `--test-concurrency=1` ✅[^lab]. `postgresql/testing-database-code.md` compares more strategies.
- **Test runner**: `node:test` needs no package; Vitest 5.1.2 brought 69 packages (direct and transitive) into the workspace ✅[^lab]. One run of each on one machine: 808 ms of wall time for `vitest run` over a file with two one-assertion tests, 236 ms for `node --test` over one test with three assertions ✅[^lab]. The two test files are not the same, each figure includes starting the process, and nothing was repeated, so this is an observation and not a benchmark. Vitest starts in watch mode by default in a development environment, and offers Jest-compatible mocking functions on its `vi` object and Jest-compatible snapshots ✅[^vitest]; choose it when the team needs those. The lab chose `node:test`.
- **Module format**: `"type": "module"`, `module: nodenext`, relative imports with `.ts`, `rewriteRelativeImportExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`: the options Node.js recommends for type stripping ✅[^node-ts]. Runs of the alternatives (no `"type"`, an extensionless import, a `paths` alias, a `#` import) are in `service-with-business-areas.md`.
- **`engines` and the lockfile**: with `engines.node` `>=26` on Node.js 24.22.1, pnpm 12.21.0 printed a warning and exited 0; with `engineStrict: true` it failed with `ERR_PNPM_UNSUPPORTED_ENGINE`; Node.js ran the file either way. `pnpm install --frozen-lockfile` refused a lockfile that no longer matched (`ERR_PNPM_OUTDATED_LOCKFILE`) ✅[^lab].

## 4. Worked examples

### 4.1 One order through every folder and both programs
`POST /orders {"sku":"pen","qty":3,"unit_cents":150}` (lab of 2026-12-16, one run) ✅[^lab]:

1. `platform/http`: the content type is JSON (JavaScript Object Notation), the body is under the limit, `express.json` parses it.
2. `orders/http.ts`: `CreateOrderRequest` accepts the three fields; the router calls `orders.place` with branded values.
3. `orders/orders.ts`: `pool.inTx` → `stock.take(tx, ...)` (inventory locks the row, 10 → 7) → `payments.authorize(450)` (the provider client, which sends one idempotency key) → insert the order → `events.record(tx, 'orders.placed', ...)` → commit.
4. After the commit: `live.broadcast(...)`; the WebSocket client received `{"type":"order_placed","order_id":1,"sku":"pen","qty":3}`.
5. `orders/http.ts`: `toResponse` → `201 {"id":1,"sku":"pen","qty":3,"total_cents":450}`.
6. Worker, role `relay`: `relay: sent 1` (the outbox row to the Redis stream, then `sent_at`).
7. Worker, role `consumer`: `consumer: 27213136 redelivered=false applied=true` (`units_sold` 0 → 3), then `XACK`.
8. State: `orders=1 | outbox rows=1 unsent=0 | stream entries=1 pending=0 | pen: in_stock=7 units_sold=3`.

In the same run a declined payment answered 402 and an order above the stock 409, and neither left a row. Both programs then stopped with exit code 0 and the WebSocket client saw close code 1001.

### 4.2 The first dependency-cruiser run over the lab's own service
The service as first written kept the `Order` type in `orders.ts`, which imported `toPlacedEvent` from `events.ts`, which imported the type back. TypeScript and ESLint were silent; the first dependency-cruiser run reported `no-circular: shop/src/orders/events.ts → shop/src/orders/orders.ts → shop/src/orders/events.ts` ✅[^lab]. The types moved to `order.ts`. A cycle check earns its place even inside one area.

## 5. Reference & invariants

### 5.1 Invariants of the layout
1. A business area imports `kernel`, `platform` and npm packages, never another area.
2. A file under `<area>/internal/` is imported only by files of that area.
3. `kernel`, `platform` and `queries` import no area.
4. Only `programs/*/main.ts` reads `process.env`, connects, listens, or knows more than one area.
5. `express` is imported only by `*/http.ts`, `platform/http/` and `programs/api/`; the worker's graph contains neither `express` nor `ws`.
6. A request body is parsed by a request DTO; a response is built by a response DTO; an event by an event DTO.
7. A function that writes takes a `Tx`; only a coordinator calls `inTx`.
8. An event is recorded in the transaction of the change it describes.
9. No import cycles, type-only ones included.

Invariants 1, 2, 3, 5 (for the worker) and 9 are checked by the two tools in the lab ✅[^lab]; 7 is checked by the compiler through the `Tx` brand ✅[^lab]; 4, 6 and 8 are conventions that reviews keep.

### 5.2 Where does it go
| New thing | Place |
|---|---|
| An endpoint of an existing area | a route in `<area>/http.ts`, DTOs beside it |
| A business rule | `<area>/internal/`, called from the public file |
| A call to another company's API | `<area>/internal/<name>-client.ts`, behind the area's public function |
| A message consumer | a function on the consuming area's public file; the loop in `programs/worker/main.ts` |
| A scheduled job | a role in the worker |
| A report that reads several areas' tables | `src/queries/` |
| A setting | `config.ts` beside its user; composed in the program's `config.ts` |
| A helper used by two areas | `kernel` if it is a type everyone means the same thing by; otherwise duplicate it |
| A new program | `src/programs/<name>/main.ts` and `config.ts` |

### 5.3 Library choices
| Need | Chosen | Reason | Common alternative |
|---|---|---|---|
| Validation | zod 4.6.7 | schema and type from one definition; also used for configuration | Joi, Ajv, Valibot, class-validator |
| WebSocket server | ws 8.23.2 | a server was needed; the built-in `WebSocket` of Node.js is the browser-compatible class | Socket.IO |
| Redis | redis 6.4.0 | recommended by redis.io | ioredis |
| Migrations | node-pg-migrate 9.0.1 | plain SQL files, order check, callable from code | the migrator of a query builder or of an object-relational mapper |
| Tests | `node:test` | built in, runs `.ts` | Vitest |
| Boundaries | ESLint core rule and dependency-cruiser | no plugin needed; cycles and reachability | eslint-plugin-boundaries (`vertical-slice-architecture.md` has a tested configuration) |

Weekly download counts read on 2026-12-16 are in the lab README.

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 What the chosen layout costs
The boundary is only as strong as the CI (continuous integration) job: a repository where lint is skipped has layout (b). Two rule files must be edited when an area is added. Relative imports get long (`../../platform/db/db.ts`). The lint parser lags the compiler: typescript-eslint 8.76.0 supports TypeScript below 6.1 ✅[^tseslint] and refused 7.0.2, so the repository carries two TypeScript versions ✅[^lab].

### 6.2 Misconceptions the lab corrected
| Belief | What the run showed |
|---|---|
| "A folder named `internal` is private" | Only where a lint rule says so; tsc and Node.js accepted the deep import ✅[^lab] |
| "Project references give module privacy" | A referenced project's private file was importable ✅[^lab] |
| "Workspace packages make boundaries airtight" | A relative path into the neighbour's `internal/` passed tsc and ran ✅[^lab] |
| "ES modules (ECMAScript modules) make import cycles safe" | A cycle that reads a `const` during loading threw a `ReferenceError` ✅[^lab] |
| "`AsyncLocalStorage` makes transactions automatic" | Two one-line slips wrote outside the transaction, silently ✅[^lab] |
| "`server.close()` shuts the server down" | It waited on a keep-alive connection and on a WebSocket ✅[^lab] |
| "A timeout means the provider did nothing" | The lab's fake provider had recorded the charge before the deadline ended the call ✅[^lab] |
| "Express 5 catches all async errors" | Only promises the handler returns; a floating promise ended the process ✅[^lab] |
| "`paths` aliases are resolved by TypeScript, so they work" | Compiled, then `ERR_MODULE_NOT_FOUND` at run time ✅[^lab] |
| "dotenv validates configuration" | It reported 0 of 4 problems ✅[^lab] |

### 6.3 What was not tested
Kafka and RabbitMQ (no broker available). `SIGTERM` delivery to a handler (Windows cannot; the same shutdown function ran through an inter-process message). The service in a container, a TLS (Transport Layer Security) listener, several api instances. Load, soak and repeated timings: every figure is one run on one machine. eslint-plugin-boundaries and import-cycle rules of ESLint plugins were not installed in this lab.

## References
- `research/nodejs/express-service-structure-2026-12-16/` — lab run of 2026-12-16 on Node.js 24.22.1 (Windows 11 x64) with PostgreSQL 17.12 and Redis 8.12.0, one run per claim: `README.md` (environment, versions, claims table), `out/s1-layout.txt` to `out/s7-tests-build.txt`, `out/versions.txt`, `out/note-first-depcruise-run.txt`, `out/review-rerun-aliases.txt`, `out/review-rerun-type-cycle.txt`; the service is under `shop/`, the alternatives under `alt/` and `shop/lab/naive/`. [^lab]
- [Express FAQ](https://expressjs.com/en/starter/faq.html) — Express project, living. Rank 1. Backs: no prescribed application structure. [^express-faq]
- [Upgrade to Express v5](https://expressjs.com/en/guide/migrating-5.html) — Express project, living. Rank 1. Backs: rejected promises reach the error middleware. [^express-5]
- [Modules: Packages](https://nodejs.org/docs/latest-v24.x/api/packages.html) — Node.js project, v24. Rank 1. Backs: `exports` encapsulation. [^node-packages]
- [Modules: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html) — Node.js project, v24. Rank 1. Backs: the recommended compiler options for type stripping. [^node-ts]
- [Asynchronous context tracking](https://nodejs.org/docs/latest-v24.x/api/async_context.html) — Node.js project, v24. Rank 1. Backs: `AsyncLocalStorage`, `getStore()` outside `run()`. [^node-als]
- [Test runner](https://nodejs.org/docs/latest-v24.x/api/test.html) — Node.js project, v24. Rank 1. Backs: a child process per test file under process-level isolation. [^node-test]
- [Global objects](https://nodejs.org/docs/latest-v24.x/api/globals.html) — Node.js project, v24. Rank 1. Backs: the built-in `WebSocket` is a browser-compatible implementation. [^node-globals]
- [Project References](https://www.typescriptlang.org/docs/handbook/project-references.html) — Microsoft, living. Rank 1. Backs: imports from a referenced project load its declaration files. [^ts-refs]
- [no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports) — ESLint project, living. Rank 1. Backs: patterns, `regex`, static imports only. [^eslint-nri]
- [Dependency Versions](https://typescript-eslint.io/users/dependency-versions/) — typescript-eslint project, living. Rank 1. Backs: the supported TypeScript range. [^tseslint]
- [dependency-cruiser rules reference](https://github.com/sverweij/dependency-cruiser/blob/v18.9.1/doc/rules-reference.md) — dependency-cruiser authors, v18.9.1. Rank 1. Backs: `forbidden`, `circular`. [^depcruise]
- [Defining schemas](https://zod.dev/api) — Zod project, Zod 4. Rank 1. Backs: unknown keys in `z.object` and `z.strictObject`. [^zod]
- [Basic usage](https://zod.dev/basics) — Zod project, Zod 4. Rank 1. Backs: static types inferred from schemas. [^zod-basics]
- [ws API documentation](https://github.com/websockets/ws/blob/master/doc/ws.md) — ws authors, living. Rank 1. Backs: `bufferedAmount`. [^ws]
- [node-redis guide (JavaScript)](https://redis.io/docs/latest/develop/clients/nodejs/) — Redis, living. Rank 1. Backs: the recommended client for Node.js. [^redis-node]
- [Transactions](https://node-postgres.com/features/transactions) — node-postgres authors, living. Rank 1. Backs: one client for all statements of a transaction. [^pg-tx]
- [Features](https://vitest.dev/guide/features) — Vitest project, living. Rank 1. Backs: watch mode by default in development, Jest-compatible mocking and snapshots. [^vitest]

## Related
- `software-design/architecture-styles/modular-monolith.md` — the six rules without Node.js.
- `nodejs/express-service/service-with-business-areas.md`, `starting-a-new-project.md`, `service-transports-and-integrations.md`, `service-messaging-and-outbox.md`, `service-configuration.md` — the typed docs distilled from this notebook.
- `go/packages-modules/service-structure-deep-dive.md` and `rust/project-structure/service-structure-deep-dive.md` — the same decisions where the compiler enforces more.
- `nestjs/concurrency/request-context-and-async-local-storage.md` and `nestjs/concurrency/transactions-and-unit-of-work.md` — `AsyncLocalStorage` and transactions in a framework.
- `javascript/node/node-services-deep-dive.md` — the Node.js runtime under a service.
- `javascript/async/` — promises and the event loop behind every `await` above.
- `software-design/architecture-styles/vertical-slice-architecture.md` and `use-case-folders.md` — finer-grained folders inside one area.
- `operations/config-at-startup.md` — the configuration rule without Node.js.
