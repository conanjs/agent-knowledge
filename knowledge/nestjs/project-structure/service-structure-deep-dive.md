---
schema: deep-dive/v1
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3 on Express, Node.js 24.22.1 on Windows 11 x64, TypeScript 6.0.3 compiled to CommonJS, lab of 2026-12-16", "PostgreSQL 17.12 through @nestjs/typeorm 12.0.3 and TypeORM 1.1.4; Redis 8.12.0 through ioredis 6.2.0; ws 8.23.2", "@nestjs/config 12.1.1, zod 4.6.7, Nest CLI 12.0.15, eslint-plugin-boundaries 7.4.5, dependency-cruiser 18.9.1, Vitest 5.1.2, pnpm 12.21.0", "the public files of an area: a second lab of 2026-12-16 with the same versions, four layouts", "docs.nestjs.com read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: nestjs/project-structure/service-with-business-area-modules.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/starting-a-new-project.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-transports-and-integrations.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-messaging-and-outbox.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-configuration.md, on: 2026-12-16 }
tags: [nestjs, project-structure, modular-monolith, decision-record, feature-modules, ports, composition-root, barrel-files, public-surface, nest-cli, monorepo, dto, websocket, outbox, worker, configuration, testing]
ranked-sources: true
---

# Structuring a NestJS service with several business areas: the decisions and their evidence

## Summary
**TL;DR:** The layout `src/<program root files>` + `src/areas/<business area>` + `src/kernel` + `src/platform/<technical part>` + `src/queries` + `src/migrations`, in one package built in the Nest CLI's standard mode, is what was left after each simpler layout failed a test in a lab: folders by layer let the orders service write stock below zero, area modules by convention let another module register the area's entity and do the same, and area modules that import each other did not start. Nest's module system enforces who may inject what; it does not enforce who may import which file, so the boundary needs a lint rule or a dependency checker, and a dependency between areas needs a port bound in the root module ✅[^lab]. Which files of an area are public was then tried four ways on the same service; the three tools refused the same violations in each, and a list that the rule files read replaced the `index.ts` per area of the first lab ✅[^lab-surface].
**Use this when:** you must decide, or explain, where a piece of a NestJS service goes (a controller, a DTO (data transfer object), an entity, a gateway, a client of an external API, a consumer, a setting, a test) or review a layout and want the reason behind each folder.
**Depth:** the path from the generated project to the final layout, with every rejected option and what it cost in the lab; what each tool refuses; four ways to declare the public files of an area, probe by probe; one order followed through every folder and both programs; a "where does it go" table; the invariants; what the lab corrected in common beliefs; what was not tested.

## 1. Mental model

### 1.1 Words first
- **Business area**: a part of the service that owns its rules and its tables (orders, inventory, payments). The unit this whole doc is about.
- **Module**: a Nest module, a class with `@Module()`. A file is called a file here, never a module.
- **Public surface**: what the rest of the program may use of an area. Here: the files `area-public-files.json` lists for the area, about three or four of them. In the main lab it was what `areas/<area>/index.ts` re-exported (§2.5).
- **Port**: an abstract class an area declares for something it needs from outside. **Adapter**: the class that serves a port, or that connects a transport (HTTP, WebSocket, a message) to an area.
- **Composition root**: the one place that knows every concrete class and wires them. Here: a program's root module.
- **Program**: one process started from one entry file. The lab has three: the API, the worker, the migration command.
- **Main lab** and **second lab**: the two labs behind this doc. The main lab (`[^lab]`) built the service with an `index.ts` in every area. The second lab (`[^lab-surface]`) copied that service into four layouts that differ only in how an area declares its public files.
- **DTO** (data transfer object): a class or type that describes the data crossing one edge in one direction, such as the body of one request. **Barrel file**: an `index.ts` that re-exports other files so that importers name the folder (`./areas/orders`) and not a file. **CI** (continuous integration): the checks that run on every push. **e2e**: end-to-end.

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

### 2.5 The public files of an area: the question the first layout left open
Step 4 of §2.2 needs to know which files of an area the rest of the program may import. The main lab answered with a barrel file per area, and its own notes recorded two doubts: the NestJS docs advise against barrel files for module and provider classes ✅[^docs-circular], and a new file inside an area that imported `./index` passed all four tools ✅[^lab]. The second lab put that layout beside three without an `index.ts` ✅[^lab-surface]:

| Option | A file of an area is public when | Kept in |
|---|---|---|
| A. Barrel | `areas/<area>/index.ts` re-exports its names | The `index.ts` of each area |
| B. Explicit list | `area-public-files.json` names it | One JSON file beside the rule files |
| C. Naming pattern | It lies directly in the area folder and its name ends in one of five suffixes | The suffix list, `public-suffixes.json` |
| D. `internal/` folder | It lies directly in the area folder, not under `internal/` | The folder structure |

Four questions were asked of each, in this order of weight:

1. Do the tools refuse the same violations? If one layout cannot be enforced, the rest does not matter.
2. What does the official documentation of NestJS, TypeScript, Node.js and the two tools say about it?
3. When the author of a new file forgets something, does a tool refuse (the layout fails closed) or does a private file become importable in silence (it fails open)?
4. What must be edited for a new private file, a new public file and a new area?

The answers are in §3.7 (how each layout is written as rules), §4.3 (the probes and their output) and §6.4 (the decision). The comparison table and the recommendation live in `nestjs/project-structure/service-with-business-area-modules.md` §5.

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

### 3.7 How each way of declaring public files becomes a rule
All four layouts keep the rules of §2.3 and change one: "code outside an area imports only its public files". The same rule is written three times, once per tool ✅[^lab-surface]:

| Layout | eslint-plugin-boundaries: the part of an area a root or a test may import | ESLint core: the import path that is refused in `src/*.ts` | dependency-cruiser: the target path that is refused |
|---|---|---|---|
| A | `fileInternalPath: '!index.ts'` is disallowed | `^\./areas/(orders\|inventory\|payments)/.+` | not `^src/areas/[^/]+/index\.ts$` |
| B | every file is disallowed, then one policy per area allows the files of its list | `^\./areas/` not followed by `<area>/<a listed file>` (a negative lookahead built from the list) | not `^src/areas/(orders/(…)\|inventory/(…)\|payments/(…))$`, built from the list |
| C | every file is disallowed, then `*.module.ts`, `*.service.ts`, `*.ports.ts`, `*.config.ts`, `*.handler.ts` are allowed | `^\./areas/` not followed by `<area>/<name>.<suffix>` | not `^src/areas/[^/]+/[^/]+\.(module\|service\|ports\|config\|handler)\.ts$` |
| D | `fileInternalPath: 'internal/**'` is disallowed | `^\./areas/[^/]+/internal(/\|$)` | `^src/areas/[^/]+/internal/` |

Three properties of the tools shaped these rules:

- **In the plugin the last matching policy wins**, and inside one policy `disallow` is evaluated before `allow` ✅[^boundaries-deps]. B and C rely on it: a policy that disallows every file of an area, followed by the policies that allow the public ones. An area that is missing from the list therefore has no public file at all.
- **The plugin skips imports inside one element by default** ✅[^boundaries-deps]. The area is one element, so a policy about a file of an area importing its own `index.ts` did nothing until the rule's option `checkInternals` was set to `true` ✅[^lab-surface].
- **ESLint core sees the text of the import path** and dependency-cruiser the resolved path of the file (§2.3), so the core rule needs one pattern for `src/*.ts` and another for `test/` (`^(\.\./)+src/areas/…`), and its rule "an area does not import another area" needs the area names. In B those names are the keys of the list; in A, C and D they are written in the rule file.

In B the three rule files read one JSON file, so one edit changes all three. Without that file each rule file would carry its own copy of the list.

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

### 4.3 The four layouts of an area's public files, probe by probe
Every probe adds one or two files to a layout's source tree (or edits one line), runs `tsc`, ESLint with eslint-plugin-boundaries, ESLint core (`no-restricted-imports`) and dependency-cruiser, and removes the files. Each cell below holds four exit codes in that order: `0, 1, 1, 1` reads "`tsc` accepted the tree and the other three refused it". 0 means accepted; 1 or 2 means refused (`tsc` exits 2 on a compile error, and dependency-cruiser exits with the number of violations). One run per probe and layout ✅[^lab-surface]. Layouts B and C share one source tree and differ in their rule files, so the probes ran once for each of them, and the build, the unit tests and the start ran once for both.

**The probes that came out the same in all four layouts.**

| Probe | A | B | C | D |
|---|---|---|---|---|
| The clean service | 0, 0, 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 |
| Each of 8 import violations: an area imports another area's private file, its public entry, or a type of its entity; `kernel/`, `platform/` and `queries/` import an area; a program root and a file under `test/` import a private file | 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1 |
| Two files of one area import each other | 0, 0, 0, 1 | 0, 0, 0, 1 | 0, 0, 0, 1 | 0, 0, 0, 1 |
| Build, 7 unit tests, `node dist/main.js` against PostgreSQL, `GET /orders` and `GET /order-summaries` (not four exit codes: files built, tests, the two HTTP statuses) | 73 files in `dist/`; passed; 200, 200 | 70 files; passed; 200, 200 | the run of B (one source tree) | 70 files; passed; 200, 200 |

**A file of an area imports the area's own entry.** Layout A, a new file `x2-own-index.ts` in `areas/orders/` with `import { OrdersService } from './index'`:

```
tsc (type-check)          : exit 0
eslint boundaries plugin  : exit 0
eslint no-restricted-imp. : exit 0
dependency-cruiser        : exit 0 ✔ no dependency violations found (101 modules, 248 dependencies cruised)
--- the same with the three rule files that add "no file of an area imports its own index.ts"
tsc (type-check)          : exit 0
eslint boundaries plugin  : exit 1  1:31 error A file of an area imports the file that declares the name, not index.ts boundaries/dependencies
eslint no-restricted-imp. : exit 1  1:1 error './index' import is restricted from being used by a pattern. A file of an area imports the file that declares the name, not index.ts no-restricted-imports
dependency-cruiser        : exit 1  error area-not-its-own-index: src/areas/orders/x2-own-index.ts → src/areas/orders/index.ts
--- the plugin policy without "checkInternals: true" (the first attempt at that rule file)
eslint boundaries plugin  : exit 0
```

With `orders.controller.ts` importing `./index` the unchanged rule files gave 0, 0, 0, 1 (dependency-cruiser's `no-circular`), as in the main lab's re-run. In B, C and D the same line does not compile, and the other tools have nothing to resolve:

```
tsc (type-check)          : exit 2 src/areas/orders/orders.controller.ts(5,31): error TS2307: Cannot find module './index' or its corresponding type declarations.
eslint boundaries plugin  : exit 0
eslint no-restricted-imp. : exit 0
dependency-cruiser        : exit 0 ✔ no dependency violations found (98 modules, 243 dependencies cruised)
```

**A new file.** N1 is a private helper and a program root that imports it. N2 is a new file `orders.events.ts` that is meant to be public, with nothing else edited, and a root that imports it. N3 is N2 after the edit the layout asks for. N4 is the slip: a helper meant to be private that a root can import although no rule file was edited. N5 adds a second export to the public file `orders.config.ts` and imports it from a root.

| Probe | A | B | C | D |
|---|---|---|---|---|
| N1 | 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1 (the helper is under `internal/`) |
| N2 | name imported from the folder: 2, 0, 0, 0 (TS2305); file imported: 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1; named `orders-events.ports.ts`: 0, 0, 0, 0 | 0, 0, 0, 0 |
| N3 | 0, 0, 0, 0 after one line in `index.ts` | 0, 0, 0, 0 after one entry in the list | 0, 0, 0, 0 after the suffix `events` joined the list | no edit exists |
| N4 | none tried beyond N1 and N2 | none in N1 and N2; four more cases below | `pricing.service.ts`: 0, 0, 0, 0 | `pricing.ts` directly in `areas/orders/`: 0, 0, 0, 0 |
| N5 | 2, 0, 0, 0 (TS2305) | 0, 0, 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 |

The refusal of N2 in B names the file and the list:

```
eslint boundaries plugin  : exit 1  1:30 error orders.events.ts is not in the list of public files of the orders area (area-public-files.json) boundaries/dependencies
eslint no-restricted-imp. : exit 1  1:1 error './areas/orders/orders.events' import is restricted from being used by a pattern. Import a public file of the area (area-public-files.json) no-restricted-imports
dependency-cruiser        : exit 1  error area-only-its-public-files: src/n2-outside.ts → src/areas/orders/orders.events.ts
```

**More slips tried on the list (B only, a review re-run of the same day).** The first run tried no slip on B beyond N1 and N2, so four more cases were run:

| Probe | B |
|---|---|
| S1 a root imports a private helper `orders.service.helper.ts`, whose name starts with a public file's name | 0, 1, 1, 1 |
| S2 a root imports `dto/orders.config.ts`, a private file named like a public one, one folder down | 0, 1, 1, 1 |
| S3 the list names `orders.events.ts`, a file that does not exist; nothing else changed | 0, 0, 0, 0 |
| S4 with that entry still in the list, a helper is created as `orders.events.ts` and a root imports it | 0, 0, 0, 0 |

S3 and S4 are the list's own way to fail open: no tool reports an entry whose file is gone, and a file that later takes the name is public without an edit. A, C and D were not given these four probes.

**A new area, `shipping`**, with a module and a service, used by a program root:

| Probe | A | B | C | D |
|---|---|---|---|---|
| No rule file edited | 0, 0, 0, 0 | 0, 1, 1, 1 | 0, 0, 0, 0 | 0, 0, 0, 0 |
| After the area was added to the list | not needed | 0, 0, 0, 0 | not needed | not needed |
| An existing area then imports `shipping` (a violation) | 0, 1, 0, 1 | 0, 1, 1, 1 | 0, 1, 0, 1 | 0, 1, 0, 1 |
| The same after the name `shipping` was added to the ESLint-core rule file | core: 1 | not needed | core: 1 | core: 1 |

The 0 of ESLint core in the third row is the cost of a rule about text that §3.7 describes; it is the same in A, C and D and is not about public files.

**What one import loads.** The compiled service, one `require()` in a fresh process, counted as new entries of `require.cache` after `reflect-metadata` was loaded: files of the service and of the packages they load, together. One run each; no time or memory was measured. The comparison is between the one import layout A allows from outside, the folder, and the file that declares the wanted name:

```
--- option A: the only import the rules allow from outside is the folder (index.js)
require('areas/orders/index'): 1021 files, of them 35 of the service, 25 packages; @nestjs/common=yes @nestjs/core=no @nestjs/websockets=yes @nestjs/typeorm=yes typeorm=yes class-validator=yes ws=no zod=yes
--- options B and C: the file that declares it
require('areas/orders/orders.config'): 337 files, of them 5 of the service, 5 packages; @nestjs/common=yes @nestjs/core=no @nestjs/websockets=no @nestjs/typeorm=no typeorm=no class-validator=no ws=no zod=yes
```

The size of the difference depends on what the area's module pulls in: for `PaymentsConfig` of the payments area the counts were 345 files through the barrel and 337 through the file. No file of the lab's service is such a consumer, because `api.module.ts`, the one file that imports `ordersSection`, imports `OrdersModule` too. For the whole program the difference is the barrel files themselves: `api.module` loaded 1,045 files in A and 1,042 in B, C and D, and `worker.module` 761 and 760.

**The folder import in an ES module project.** The service of both labs compiles to CommonJS, where `from './areas/orders'` works; every probe of layout A above used it. This probe is a separate project of three plain TypeScript files with `"type": "module"` and `"module": "nodenext"`, and no NestJS:

```
main-folder.ts(2,31): error TS2834: Relative import paths need explicit file extensions in ECMAScript imports when '--moduleResolution' is 'node16' or 'nodenext'. Consider adding an extension to the import path.
$ node dist/main-folder.js
Error [ERR_UNSUPPORTED_DIR_IMPORT]: Directory import '<lab>/shop/esm-probe/dist/areas/orders' is not supported resolving ES modules imported from <lab>/shop/esm-probe/dist/main-folder.js
$ node dist/main-index.js
index.js import: orders.service
```

Node.js documents the rule: a directory index must be fully specified in an `import` ✅[^node-esm]. The second half of the output matters as much as the first: imported as `./areas/orders/index.js`, the barrel ran. What an ES module project loses is the short folder form, not the barrel.

## 5. Reference & invariants

### 5.1 Invariants of the layout
Invariants 1 to 5 are what the lab's ESLint and dependency-cruiser rules check, and both exited 0 on the final tree, in the main lab with an `index.ts` per area ✅[^lab] and in the second lab with the list ✅[^lab-surface]; the part of 4 about tests is in the ESLint configuration only, 5 is in dependency-cruiser only, and "writes none" in 3 is a convention. Invariants 6 to 8 hold in the lab's code and no tool there checks them (the branded `Tx` makes the compiler refuse the pool's manager where 7 is followed).

1. An area imports its own files, `kernel/` and `platform/`. Never another area, never a program root.
2. `kernel/` imports nothing. `platform/` imports `kernel/` only.
3. `queries/` imports `platform/` and `kernel/`; it reads tables and writes none.
4. Program roots and tests import only the public files of an area (in the main lab: only its `index.ts`).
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
| The list of each area's public files | `area-public-files.json`, beside the rule files that read it |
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
- **More files for a small feature.** One area has a module, a service, a store, an entity, ports and DTOs. For a service with one area the generated layout is enough.
- **A rule file is part of the architecture.** Delete the lint step and step 2 of §2.2 is back; nothing in Nest will notice ✅[^lab].
- **The adapters module is indirection.** A reader must open the root module to learn who serves `StockReserver`.
- **`platform/` attracts code.** 16 files import it in the lab ✅[^lab]; a business rule that lands there is imported by every area.
- **The list of public files is one more thing to keep.** A new public file or a new area is one entry in `area-public-files.json`; a forgotten entry is refused by three tools ✅[^lab-surface]. An entry that names a file which no longer exists is reported by no tool, and a file created later under that name is public at once (S3 and S4 of §4.3) ✅[^lab-surface]; a check that every entry names a file would catch it, and the lab wrote none. The list lies outside the area folder, each rule file turns it into a pattern of its own (§3.7), and it makes a whole file public, not single names.
- **The main lab's `index.ts` per area was a barrel file, and the Nest docs advise against those.** The Circular dependency page says: "Avoid barrel files for module and provider classes." ✅[^docs-circular] That `index.ts` re-exported exactly such classes. The main lab kept the other half of the advice (no file imports the barrel of its own folder) and ran a no-cycle check; in a review re-run that check caught `orders.controller.ts` importing `./index` as a cycle, while a lone file importing `./index` passed every tool ✅[^lab]. §6.4 records why the layout was replaced.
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
| "The import rules need one file per area to point at, so an area needs an `index.ts`" (this doc's own first version) | A list, a suffix pattern and a folder each gave the three tools the same refusals as the `index.ts` ✅[^lab-surface] |
| "A barrel is harmless as long as no file imports its own" | For a consumer that needs one name and not the area's module, it is not: one settings section required through the orders barrel loaded 1,021 files, against 337 through its file (345 against 337 for payments). For the lab's two programs, which load the modules anyway, the difference was 3 files of 1,045 and 1 of 761 ✅[^lab-surface] |
| "Without a barrel there is nothing to forget" | By suffix, a helper named `pricing.service.ts` was public; by folder, a helper saved outside `internal/` was; with the list, a helper that took the name of a left-over entry was; all four tools exited 0 on all three ✅[^lab-surface] |
| "A policy in eslint-plugin-boundaries applies to every import" | A policy about imports inside one area exited 0 until `checkInternals: true` ✅[^lab-surface][^boundaries-deps] |

### 6.3 What was not tested
- Kafka and RabbitMQ as brokers (documentation and the Go and Rust labs only).
- Shutdown by a signal; every shutdown was a `close()` call, on Windows.
- A second replica of the API or of the worker, and the order of events with two relays.
- The workspace-package layout with real Nest modules in each package.
- The monorepo project with the `tsc` builder, and `nest start` for the second entry file.
- `engines` enforcement by pnpm or Node.js.
- Fastify as the HTTP platform.
- A cycle rule in ESLint (only dependency-cruiser's was run). The rule that forbids a file from importing its own area's `index.ts`, missing in the main lab, was run in the second lab (§4.3).
- Of the second lab: the end-to-end tests and the worker in the three layouts without `index.ts`; a layout without `index.ts` in `kernel/` and `platform/`, whose barrels stayed in all four layouts; a list kept inside each area folder; a check that every list entry names an existing file (the four tools do not notice such an entry, §4.3); the slips S1 to S4 on any layout but the list; the three layouts without `index.ts` in an ES module project; the plugin's deprecated `boundaries/entry-point` and `boundaries/no-private` rules; `nest generate` inside an area folder.
- The `WsAdapter`'s own `maxSendBufferSize` limit, and a gateway with `@nestjs/platform-socket.io` installed.
- A `paths` alias under a test runner.

### 6.4 Why the list replaced the `index.ts` per area
The four questions of §2.5, answered from §4.3 and the official pages:

1. **Enforcement: no difference.** All four layouts gave the same exit codes on the clean service, the eight import violations and the cycle ✅[^lab-surface].
2. **Official advice: against A only.** NestJS says to avoid barrel files for module and provider classes ✅[^docs-circular]; its Modules page imports a feature module by file name ✅[^docs-modules], and the one `index.ts` its CLI writes is the entry of a monorepo library ✅[^docs-libraries][^lab]. The TypeScript handbook says directory modules are "not supported at all in some contexts" ✅[^ts-modules], and the lab's ES module probe was one of them ✅[^lab-surface]. The plugin deprecated its entry-point rule for patterns of any shape ✅[^boundaries-entry].
3. **Forgetting: A and B ask for an edit, C and D do not.** N2 was refused in A and B until the edit was made; N4 found a silent slip in C and in D. For B, four more cases by name and place were refused, and one slip was found that needs a left-over list entry (S3, S4). For A no case beyond N1 and N2 was tried ✅[^lab-surface].
4. **Edits: one per public file or area in A and B, none in D, none in C for a known suffix** ✅[^lab-surface].

A loses on question 2, the one question on which an official source takes a side. It also carries two costs that the lab measured and that can be contained: a file can import its own area's entry until one more rule per rule set forbids it, and a consumer of one name loads what the barrel re-exports, which the lab's own programs do not feel. The ES module probe does not count against A: the barrel ran there once the import named `index.js`. Among the other three, question 3 leaves B, by a margin of one kind of slip against another: C and D open by a file's name or place, B only through a stale entry. So the tree of the typed doc shows B.

The evidence does not make B the only reasonable choice. D costs no upkeep and shows the surface in the folder tree; its price is the one silent slip, which a review has to catch. A is the only layout whose surface is per name and checked by `tsc` (N5), and the form an area takes anyway when it becomes a library or a package. C is the weakest of the four: its list of suffixes decides visibility for every area at once. The conditions for each are in §5 of the typed doc.

Four limits of this decision: each probe ran once, on one service of three areas; the slips are the ones the lab and its review thought of (two cases for A, six for B), so "none found" means none among those; the list layout ran with the unit tests and one start of the API, not with the end-to-end tests, the worker or `nest build`; and the barrels of `kernel/` and `platform/` were not part of it. Those barrels are still in every layout, and some of the `platform/` ones re-export module and provider classes, so the NestJS advice applies to them as well; a layout without them was not run.

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; every `out/*.txt` file, with a table of claims per file in the README; two of them are review re-runs of the same day (`out/review-rerun-own-index.txt`, `out/review-rerun-e2-shared-schema.txt`). [^lab]
- [`research/nestjs/area-public-surface-2026-12-16/`](../../../research/nestjs/area-public-surface-2026-12-16/README.md) — the second lab of 2026-12-16, same versions, one run per probe: an area's public files declared by a barrel, a list, a naming pattern and an `internal/` folder; every `out/*.txt` file, with the result table in the README; `out/review-rerun-b-slips.txt` is a review re-run of the same day (S1 to S4). [^lab-surface]
- [Modules](https://docs.nestjs.com/modules) — NestJS, living (read 2026-12-16). Rank 1. Backs: encapsulation and `exports`; §6.4, a feature module imported by file name. [^docs-modules]
- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living (read 2026-12-16). Rank 1. Backs: abstract classes and symbols as tokens, `useExisting`. [^docs-providers]
- [Circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency) — NestJS, living (read 2026-12-16). Rank 1. Backs: avoid circular dependencies where possible, `forwardRef()`, the advice on barrel files, indeterminate instantiation order. [^docs-circular]
- [Workspaces](https://docs.nestjs.com/cli/monorepo) — NestJS, living (read 2026-12-16). Rank 1. Backs: the two modes, the Rspack builder. [^docs-monorepo]
- [Libraries](https://docs.nestjs.com/cli/libraries) — NestJS, living (read 2026-12-16). Rank 1. Backs: test runners resolve path aliases on their own; §6.4, a library's `index.ts` entry. [^docs-libraries]
- [Pipes](https://docs.nestjs.com/pipes) — NestJS, living (read 2026-12-16). Rank 1. Backs: `APP_PIPE` against `useGlobalPipes()`. [^docs-pipes]
- [Gateways](https://docs.nestjs.com/websockets/gateways) — NestJS, living (read 2026-12-16). Rank 1. Backs: gateways as providers on the HTTP port. [^docs-gateways]
- [TSConfig reference: paths](https://www.typescriptlang.org/tsconfig/paths.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: `paths` does not change emitted import paths. [^ts-paths]
- [Modules: Packages](https://nodejs.org/docs/latest-v24.x/api/packages.html) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: `exports` encapsulation, `#` subpath imports. [^node-packages]
- [Modules: CommonJS modules](https://nodejs.org/docs/latest-v24.x/api/modules.html) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: §Cycles. [^node-modules]
- [Modules: ECMAScript modules, Mandatory file extensions](https://nodejs.org/docs/latest-v24.x/api/esm.html#mandatory-file-extensions) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: §4.3, directory indexes must be fully specified. [^node-esm]
- [Modules reference: Directory modules (index file resolution)](https://www.typescriptlang.org/docs/handbook/modules/reference.html#directory-modules-index-file-resolution) — TypeScript, living (read 2026-12-16). Rank 1. Backs: §6.4, directory modules not supported in some contexts. [^ts-modules]
- [JS Boundaries: dependencies](https://www.jsboundaries.dev/docs/rules/dependencies/) — eslint-plugin-boundaries, living (read 2026-12-16, version 7.4.5). Rank 1. Backs: §3.7, the last matching policy wins, `disallow` before `allow`, internal dependencies skipped unless `checkInternals`. [^boundaries-deps]
- [JS Boundaries: entry-point](https://www.jsboundaries.dev/docs/rules/entry-point/) — eslint-plugin-boundaries, living (read 2026-12-16, version 7.4.5). Rank 1. Backs: §6.4, the rule is deprecated in favour of `boundaries/dependencies`. [^boundaries-entry]

## Related
- `nestjs/project-structure/service-with-business-area-modules.md` — the structure itself: the tree, the tools, ports, the public files of an area (§5), transactions, tests.
- `nestjs/project-structure/starting-a-new-project.md` — from `nest new` to the first commit.
- `nestjs/project-structure/service-transports-and-integrations.md` — HTTP, WebSocket, an external API, the worker.
- `nestjs/project-structure/service-messaging-and-outbox.md` — outbox, relay, idempotent consumer.
- `nestjs/project-structure/service-configuration.md` — one validated section per owner.
- `software-design/architecture-styles/modular-monolith.md` — the six rules this layout applies.
- `software-design/architecture-styles/hexagonal-architecture.md` — ports and adapters as a style.
- `go/packages-modules/service-structure-deep-dive.md` and `rust/project-structure/service-structure-deep-dive.md` — the same decisions in Go and in Rust.
