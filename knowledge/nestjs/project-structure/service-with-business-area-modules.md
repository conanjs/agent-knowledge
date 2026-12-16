---
schema: knowledge-doc/v1
type: concept
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3 on Express, Node.js 24.22.1, TypeScript 6.0.3 compiled to CommonJS, lab of 2026-12-16", "PostgreSQL 17.12 through @nestjs/typeorm 12.0.3, TypeORM 1.1.4 and pg 8.23.1; @nestjs-cls/transactional 4.0.4 for the comparison", "eslint 10.17.0 with typescript-eslint 8.76.0 and eslint-plugin-boundaries 7.4.5, dependency-cruiser 18.9.1, pnpm 12.21.0, Vitest 5.1.2, Nest CLI 12.0.15", "docs.nestjs.com read 2026-12-16"]
derived-from: [nestjs/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nestjs, project-structure, modular-monolith, feature-modules, module-exports, ports, injection-token, useExisting, composition-root, forwardRef, circular-dependency, eslint-boundaries, dependency-cruiser, shared-kernel, read-model, transactions, testing]
ranked-sources: true
---

# One NestJS service with several business areas

## Summary
**TL;DR:** Give each business area one folder and one Nest module under `src/areas/`, let its `index.ts` be the only file the rest of the program imports, let an area declare what it needs from another as an abstract class (a port), and bind ports only in the program's root module. A Nest module's `exports` array decides which providers another module may inject; it does not restrict which files may be imported: in the lab a provider that was not exported could not be injected, but another module listed the same class and got a second instance, constructed it with `new`, and registered the area's entity to write its table, and TypeScript accepted all eight boundary violations tried ✅[^lab]. Two ESLint configurations and dependency-cruiser each refused the seven import violations; of the four tools as the lab configured them, only dependency-cruiser reported a file cycle inside one area ✅[^lab].
**Use this when:** a NestJS service grows several business areas (orders, inventory, payments) on one database; you meet `UndefinedModuleException` or reach for `forwardRef()`; or you decide where controllers, DTOs (data transfer objects: the classes that describe a request or response body), entities, tests and the second program go.
**Not this doc:** how modules, providers and injection work → `nestjs/fundamentals/modules-and-dependency-injection.md`; dynamic modules → `nestjs/fundamentals/dynamic-modules-and-module-reference.md`; transactions in depth → `nestjs/concurrency/transactions-and-unit-of-work.md`; the same rules in any language → `software-design/architecture-styles/modular-monolith.md`; HTTP, WebSocket, external APIs and the worker → `nestjs/project-structure/service-transports-and-integrations.md`; events → `nestjs/project-structure/service-messaging-and-outbox.md`; settings → `nestjs/project-structure/service-configuration.md`.

## Problem
`nest new` gives one module in `src/` ✅[^lab], and the usual first growth is a folder per kind of class: `controllers/`, `services/`, `repositories/`, `entities/`, `dto/`. The lab's version of that layout had files about orders in 5 folders and one module holding every provider, so the orders service injected the stock repository, skipped the inventory service's rule and took 15 pens of 10: the response was 201 and the stock read `-5` ✅[^lab]. Splitting into a Nest module per area looks like the fix, and the docs do say that a feature module "keeps boundaries clear" and that exported providers are a module's public interface ✅[^docs-modules]. But `exports` is a rule of the injection container. It does not stop a TypeScript `import` of any file, and the first two-way need between areas ends in `forwardRef()`.

## Mental model
Think of departments in one building. Each has a front desk (its `index.ts`); the rooms behind it are private. A department that needs something from another writes a job description for the role (a port) and does not name a colleague; the management office (the root module) decides who fills each role. A building inspector (a lint rule or a dependency checker) walks the corridors, because nothing in the building itself locks the doors.

In this doc a **business area** is a part of the service that owns its rules and its tables; a **module** means a Nest module (a class with `@Module()`), not an ES module (a file).

```
shop/
  package.json, tsconfig.json     # one package; tsconfig.json only type-checks (noEmit) src/ and test/
  tsconfig.build.json             # the build: rootDir src, outDir dist, *.spec.ts excluded
  nest-cli.json                   # Nest CLI in standard mode (sourceRoot src)
  eslint.config.mjs               # the boundary rules (eslint-plugin-boundaries)
  .dependency-cruiser.cjs         # the same rules plus "no import cycles"
  vitest.config.mts               # unit tests: src/**/*.spec.ts
  vitest.config.e2e.mts           # end-to-end tests: test/**/*.e2e-spec.ts
  src/
    main.ts                       # program 1, the API: reads process.env, creates the app, listens
    api.module.ts                 # composition root of the API: sections, modules, port bindings
    api.setup.ts                  # setUpApi(app): body limit, WebSocket adapter, shutdown hooks
    worker.ts                     # program 2, the worker: an application context, no HTTP
    worker.module.ts              # composition root of the worker: relay, consumer
    migrate.ts                    # program 3, an admin command: applies the migrations
    areas/
      orders/
        index.ts                  # public surface: module, service, ports, config section
        orders.module.ts          # OrdersModule.register({ adapters }); imports no other area
        orders.service.ts         # the use case coordinator; opens the transaction
        orders.service.spec.ts    # unit test beside the code, fakes behind every port
        orders.ports.ts           # StockReserver, PaymentGateway: abstract classes orders declares
        orders.controller.ts      # HTTP adapter
        orders.gateway.ts         # WebSocket adapter
        orders.feed.ts            # in-process notice of committed orders
        orders.store.ts           # the only code that touches the orders table
        order.entity.ts           # TypeORM entity, private to the area
        orders.config.ts          # the ORDERS_ settings
        dto/                      # create-order.request.ts, order.response.ts, order-placed.event.ts
      inventory/
        index.ts                  # public surface: module, service, event handler
        inventory.module.ts       # exports InventoryService and OrderPlacedHandler
        inventory.service.ts      # the facade: take(tx, sku, qty), product(sku)
        inventory.store.ts        # the only code that touches the stock table
        stock-rules.ts            # a private rule
        stock-rules.spec.ts       # its unit test
        stock.entity.ts, sales.entity.ts   # entities, private to the area
        sales.handler.ts          # inbound adapter for the order-placed event
        dto/order-placed.message.ts        # inventory's own view of that event
      payments/
        index.ts                  # public surface: module, service, config section
        payments.module.ts, payments.service.ts, payments.config.ts
        payments.service.spec.ts  # unit test of the retry rule
        provider/                 # provider.client.ts, provider.dto.ts: the external API, private
    kernel/                       # sku.ts, money.ts, domain-error.ts: the few types every area shares
    platform/                     # technical parts with no business rule
      config/                     # sections, the loader, Secret
      database/                   # DatabaseModule, Tx and inTransaction(), the DB_ settings
      di/                         # bindPort()
      http/                       # APP_PIPE, APP_FILTER, the HTTP_ settings
      outbox/                     # the outbox table, the relay, the EventPublisher port
      redis/                      # stream publisher and consumer, the REDIS_ settings
      ws/                         # boundedBroadcast()
    queries/order-summaries/      # a read model: one SQL statement over two areas' tables, its controller
    migrations/                   # one ordered history for the one database; index.ts lists it
  test/
    orders.e2e-spec.ts            # the whole API program against PostgreSQL
    order-summaries.e2e-spec.ts   # the read model through HTTP
    support/test-app.ts           # starts the program for one file, in a schema of its own
    fakes/fake-provider.ts        # a stand-in HTTP server for the payment provider
    fixtures/products.ts          # rows every e2e test starts from
```

The lab's copy of this tree has three more entries that belong to the lab and not to the service: `lab/` (the scripts that produced the results below, which `tsconfig.json` also type-checks), `tsconfig.lab.json` and `eslint.core.config.mjs` (the ESLint-core variant of the boundary rules in §2). In the comments above, e2e means end-to-end.

## How it works
The sections follow the six rules of `software-design/architecture-styles/modular-monolith.md`: a small public surface per area (§1, §2, §5); interfaces declared by the area that needs them and wired in one place (§3, §4); a small shared kernel (§6); one data shape per direction at every boundary (`nestjs/project-structure/service-transports-and-integrations.md`); a transaction opened by the coordinating function and passed explicitly (§7); one read query per cross-area screen (§8).

### 1. What `exports` protects, and what it does not
A module encapsulates its providers: only providers of the current module, or exported by an imported module, can be injected ✅[^docs-modules]. The lab confirmed the positive half and found three ways around it ✅[^lab]:

| Attempt from another area | Result |
|---|---|
| Inject a provider the area does not export | `UnknownDependenciesException: Nest can't resolve dependencies of the Orders (?)… argument Store at index [0]…` at start |
| Import the class file and list it in the other module's own `providers` | Starts; 2 instances; the other module's copy went to `-5` while the area's stayed at 10 |
| `new Store()` on the imported class | Works; no container involved |
| `TypeOrmModule.forFeature([StockEntity])` in the other module, then `@InjectRepository(StockEntity)` | Starts; the facade refused 15 of 10 (`only 10 of pen in stock`), the injected repository wrote `on_hand: -5` |

So the unit that needs guarding is the file import, and Nest does not guard it.

### 2. The tools that do guard imports
Each violation below was placed in the final tree as one extra file and given to four tools; the number is the tool's exit code, and 0 means the tool accepted the violation ✅[^lab]:

| Violation | `tsc` | ESLint with eslint-plugin-boundaries | ESLint core `no-restricted-imports` | dependency-cruiser |
|---|---|---|---|---|
| An area imports another area's private file | 0 | 1 | 1 | 1 |
| An area imports another area's `index.ts` | 0 | 1 | 1 | 1 |
| A type-only import of another area's entity | 0 | 1 | 1 | 1 |
| `kernel/` imports an area | 0 | 1 | 1 | 1 |
| `platform/` imports an area | 0 | 1 | 1 | 1 |
| A program root imports past an area's `index.ts` | 0 | 1 | 1 | 1 |
| `queries/` imports an area | 0 | 1 | 1 | 1 |
| Two files of one area import each other | 0 | 0 | 0 | 1 |

- **ESLint core** is enough for a start: `no-restricted-imports` takes `patterns` with a `group` or a `regex` and a custom `message`, and applies to static imports only ✅[^eslint-nri]. The rule compares the text of the import path, so the lab's configuration repeats it per folder, spells the three area names out in a regular expression (a fourth area means editing it), and was run on `src/` only ✅[^lab].
- **eslint-plugin-boundaries** classifies files into element types by path pattern and checks every dependency against the policies between types, so "an area may import its own files, `kernel` and `platform`" is one policy and not one pattern per area ✅[^boundaries][^lab].
- **dependency-cruiser** has `forbidden` rules with regular expressions on both ends and a `circular` condition ✅[^depcruise-rules]. By default it looks only at dependencies that survive compilation; with `tsPreCompilationDeps: false` the lab's type-only import went unreported, with `true` it was refused ✅[^depcruise-options][^lab].
- **The last row is about these configurations, not about ESLint.** Neither ESLint configuration in the lab holds a rule about cycles, so their 0 means "not checked"; the lab did not try an ESLint cycle rule from another plugin.

Three stronger fences were run as separate small projects ✅[^lab]:

| Fence | Undeclared dependency | Deep import of a declared dependency | Cycle |
|---|---|---|---|
| TypeScript project references (`tsc -b`) | Refused: TS6307 | Accepted: `orders` imported `inventory/src/store.ts` and built | Refused: TS6202 |
| pnpm workspace packages with an `exports` map | Refused: TS2307; `MODULE_NOT_FOUND` at run time | Refused: TS2307; `ERR_PACKAGE_PATH_NOT_EXPORTED` at run time | Not run |
| A Nest monorepo library (`nest generate library`) | Not run | Accepted: the application imported `@app/inventory/stock-secret`, a file `index.ts` does not export, and `nest build` succeeded | Not run |

A package's `exports` field is the only one of these that Node.js itself enforces: once it is defined, other subpaths are no longer available to importers ✅[^node-packages]. The Nest library's weakness comes from the alias `nest generate library` writes: `"@app/inventory/*": ["./libs/inventory/src/*"]` maps every file, not only the entry ✅[^lab].

### 3. A port: an abstract class the consumer declares
Orders needs stock taken and a payment authorized. It declares both as abstract classes in `orders.ports.ts` and injects them by type. An abstract class works where an interface cannot, because it exists at run time and can be both the TypeScript contract and the injection token ✅[^docs-providers]; with an interface the compiler emitted `Object` as the parameter type and Nest could not resolve it ✅[^lab].

```ts
// areas/orders/orders.ports.ts
export abstract class StockReserver {
  abstract take(tx: Tx, sku: Sku, qty: number): Promise<{ unitPriceCents: number }>;
}

// api.module.ts: the only file that names both areas
@Module({
  imports: [InventoryModule, PaymentsModule],
  providers: [bindPort(StockReserver, InventoryService), bindPort(PaymentGateway, PaymentsService)],
  exports: [StockReserver, PaymentGateway],
})
class OrdersAdaptersModule {}
// ...
OrdersModule.register({ adapters: OrdersAdaptersModule })
```

Where the binding goes matters ✅[^lab]:

| Binding | Result |
|---|---|
| In the root module's `providers` | `UnknownDependenciesException … argument StockPort … in the OrdersArea module`: a module does not see its importer's providers |
| In an adapters module that the root passes to the area, with `useExisting` | Starts; the port is the same instance as the exported `InventoryService`; 1 store built |
| The same with `useClass` | Fails until the store is listed again, then builds a second service and a second store |
| A `Symbol` token with `@Inject()` and a `@Global()` wiring module | Starts; resolves to the exported service |
| A plain provider object naming a class without the port's method | Starts; `TypeError: … take is not a function` at the first call |

`useExisting` makes two tokens resolve to one singleton instance ✅[^docs-providers]. `bindPort(port, adapter)` is a three-line function typed `(Abstract<T>, Type<T>)`, so a class that lacks the port's method is a compile error (TS2345) and not a failure at the first call ✅[^lab]. The `@Global()` variant works but hides the dependency, and the docs advise against making everything global ✅[^docs-modules].

### 4. Cycles, and why the port removes them
Two files that import each other behave differently per module system: under CommonJS the second file received an unfinished exports object (`B.peer = undefined`, with a Node.js warning), under ES modules the same code threw `ReferenceError: Cannot access 'A' before initialization` ✅[^lab][^node-modules]. Two Nest modules in two files that import each other, compiled to CommonJS, failed at start ✅[^lab]:

```
UndefinedModuleException: Nest cannot create the InventoryCycleModule instance.
The module at index [0] of the InventoryCycleModule "imports" array is undefined.
```

`forwardRef()` on both `imports` arrays and both constructor parameters made it start. The docs offer `forwardRef()` for this and say to avoid circular dependencies where possible ✅[^docs-circular]. With ports there is no file cycle to patch: `orders/` imports nothing of `inventory/`, `inventory/` imports nothing of `orders/`, and only the root imports both ✅[^lab]. A port does not remove a cycle between instances: in a lab probe, two services that each took the other as a constructor parameter through a port (both in one module) still gave `CircularDependencyException` at start ✅[^lab]. That one is a design problem (one of the two calls should become an event or move to a third coordinator), and a different token does not fix it.

### 5. The area's `index.ts`, and the docs' advice against barrel files
A barrel file is an `index.ts` that re-exports other files so that importers name the folder. The Circular dependency page says barrel files can cause circular dependencies and states: "Avoid barrel files for module and provider classes." It adds, in particular, that a file should not import the files of its own directory through that directory's barrel ✅[^docs-circular]; `NB-4` in `nestjs/best-practices.md` repeats the advice.

This design goes against the first part on purpose and keeps the second. Each area's `index.ts` does re-export a module class and provider classes: the module, the facade service, the ports the area declares, its config section and, for inventory, the handler of the order-placed event (entities, stores, DTOs and the provider client are not in it), because "one file per area that outsiders may import" is what the import rules of §2 are written against. What it keeps: no file inside an area imports its own `index.ts`, and areas never import each other, so only program roots read an area's `index.ts` in the lab. The final tree passed dependency-cruiser's no-cycle rule ✅[^lab].

The first of those two habits is only partly checked ✅[^lab]. When `orders.controller.ts` imported `OrdersService` from `./index`, `tsc` and both ESLint configurations exited 0, and dependency-cruiser reported the cycle `index.ts → orders.module.ts → orders.controller.ts → index.ts` (exit 1). A new file that imported `./index` and that no other file imported was accepted by all four tools. So the no-cycle rule catches the case the docs warn about once it forms a cycle, and nothing in the lab's rule files forbids the import as such.

### 6. A small shared kernel, and `platform/`
`kernel/` holds three types (`Sku`, `Cents`, `DomainError`) and imports nothing; 6 files outside it import it. `platform/` holds technical parts and may import only `kernel/`; 16 files outside it import it ✅[^lab]. A type that only two areas need does not go to the kernel: each side declares its own view, as inventory does for the order-placed event.

### 7. One transaction across two areas: pass it
The coordinator opens the transaction and passes it as an argument: `inTransaction(dataSource, (tx) => …)` gives a `Tx`, a TypeORM `EntityManager` with a compile-time brand, and `InventoryService.take(tx, …)` requires it. A declined payment then left orders, stock and outbox unchanged ✅[^lab]. Two alternatives let one slip through ✅[^lab]:

| Style | The slip | Result of a declined order of 7 pens |
|---|---|---|
| Parameter typed `EntityManager` (no brand) | The pool's manager passed by mistake; it compiles | Order rolled back, stock 10 → 3 |
| `@Transactional()` of `@nestjs-cls/transactional` (the transaction kept in `AsyncLocalStorage`, Node.js's storage that follows one chain of asynchronous calls) | One store used the injected repository instead of the transactional one | Order rolled back, stock 10 → 3 |
| Branded `Tx` | The same mistake | Compile error TS2345 |

The slip of the second row is the one `nestjs/concurrency/transactions-and-unit-of-work.md` lists as an edge case (a repository that uses the injected `Repository` inside a transaction); that doc compares the implicit style with a field-based unit of work and has its other trade-offs. It also advises no network calls inside a transaction; the lab's use case calls the payment provider inside this one to keep the example small, and `nestjs/project-structure/service-transports-and-integrations.md` lists the alternative.

### 8. A screen over two areas: a read model
`queries/order-summaries/` holds one SQL statement that joins `orders` and `stock`. It returned the same 5 rows in 1 statement that a loop over the two facades returned in 6 ✅[^lab]. It reads tables of two areas on purpose, writes nothing and imports no area; the boundary rules allow it `platform/` and `kernel/` only.

### 9. One migration history
The tables share one database and reference each other (orders has a foreign key to stock), so `src/migrations/index.ts` lists one ordered history. A history per area, with orders' run first, failed with `relation "stock" does not exist`; the one history applied its four migrations in order and reported nothing to apply on the second run ✅[^lab].

### 10. Where tests go, and how they stay out of the build
| Kind | Where | Why there |
|---|---|---|
| Unit test (`*.spec.ts`) | Beside the file it tests, inside the area: `areas/orders/orders.service.spec.ts` | It tests private files of the area, and a file inside the area may import them; the three specs need no database, and the orders one puts fakes behind every port |
| End-to-end test (`*.e2e-spec.ts`; e2e = end-to-end) | `test/`, outside `src/` | It starts the whole API program (the real root module and the same `setUpApi()` as `main.ts`) and talks to it over HTTP, so it belongs to no area |
| Test helpers | `test/support/` (starts the program for one file), `test/fakes/` (a stand-in for the payment provider), `test/fixtures/` (the rows every file starts from) | Only tests use them; outside `src/` they cannot reach `dist/` |

Tests stay out of `dist/` by two settings in `tsconfig.build.json`: `"include": ["src"]` leaves `test/` out, and `"exclude": ["src/**/*.spec.ts"]` leaves the unit tests out; Vitest finds the two kinds by file name (`vitest.config.mts`: `src/**/*.spec.ts`; `vitest.config.e2e.mts`: `test/**/*.e2e-spec.ts`) ✅[^lab]. The ESLint boundaries configuration also covers `test/` and allows a test an area only through its `index.ts`; the lab's tests import the program roots only, so that policy was not exercised ✅[^lab]. How to write the tests themselves (`Test.createTestingModule()`, overrides) is in `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md`.

| Check | Result ✅[^lab] |
|---|---|
| 7 unit tests in 3 spec files, no database | Passed |
| 2 e2e files in parallel, each in a PostgreSQL schema of its own | 3 tests passed; 0 schemas left |
| The same 2 files on one shared schema | All 3 failed. A review re-run showed three assertion failures, each caused by rows of the other file: 2 summaries where 1 was expected, 3 orders where 2 were expected, `on_hand` 3 where 4 was expected |
| Build with the exclude | 73 files, 0 specs; entries `main.js`, `worker.js`, `migrate.js` |
| Build without the exclude | 3 compiled specs that `require("vitest")`, a devDependency |
| Build with `test/` in `include` | The output has `src/` and `test/` at its top, and the entry file is no longer `<outDir>/main.js` |
| `import … from '../inventory'` of a function `index.ts` does not export | TS2305 |
| A TypeScript `private` member | `obj.member` is refused (TS2341); `obj['member']` is accepted by the compiler; a `#private` field has no name outside the class (TS2339) |

## Worked example
One order of 2 pens through the final tree, then one that the payment provider declines. The lab ran this twice, and the two runs are shown apart ✅[^lab]. Through HTTP (run R4.1):

```
POST /orders {"sku":"pen","qty":2}  -> 201 {"id":1,"sku":"pen","qty":2,"total_cents":300}
  orders.controller.ts   request DTO validated, mapped to { sku, qty }
  orders.service.ts      inTransaction: StockReserver.take(tx) -> insert -> PaymentGateway.authorize -> outbox.add(tx)
  (bound in api.module.ts to InventoryService and PaymentsService)
```

The indented lines describe the code path; they are not program output. With `OrdersService.place()` called directly, which prints the state between the calls (run R5.1):

```
start                                   orders=0 pen_in_stock=10 outbox=0
after an accepted order of 2            orders=1 pen_in_stock=8 outbox=1
place(pen, 7) -> DomainError: the payment was declined      (7 x 150 = 1,050, over the fake provider's limit of 1,000)
after the declined order                orders=1 pen_in_stock=8 outbox=1
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A path alias (`@shop/*` in `paths`) for cross-folder imports | `tsc` compiled it and `node` failed with `Cannot find module '@shop/kernel/index'`; `nest build` rewrote it to a relative path; a `#kernel` subpath import ran with both ✅[^lab] | `paths` does not change the import paths `tsc` emits ✅[^ts-paths]; `imports` entries starting with `#` are resolved by Node.js itself ✅[^node-packages] |
| The same alias in tests | Test runners resolve modules on their own; for Jest the docs say to mirror each alias in `moduleNameMapper` ✅[^docs-libraries]. The Vitest configuration that `nest new` generated sets `resolve: { tsconfigPaths: true }` ✅[^lab] | The lab's service uses relative imports and needs no alias, so no alias was run under a test runner |
| Dependency-cruiser without `tsPreCompilationDeps` | A type-only import across areas is not reported ✅[^lab] | It then sees only what survives compilation ✅[^depcruise-options] |
| `forFeature()` of another area's entity | Compiles and starts ✅[^lab] | The entity class is importable; only the import rule refuses it |
| A gateway or controller in an area the worker imports | See `nestjs/project-structure/service-transports-and-integrations.md` | Adapters are registered with the area's module |
| Two services that inject each other, each through a port | `CircularDependencyException` at start ✅[^lab] | Ports fix the file graph, not the graph of instances |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Folders by layer, one module | Nothing to decide at the start | Every provider injectable everywhere; a rule bypassed without any error ✅[^lab] |
| Area folders and modules, boundaries by convention | Reads well; `exports` documents the intent ✅[^docs-modules] | Deep imports, duplicate providers and `forFeature()` on a foreign entity all compile and start ✅[^lab] |
| Area folders plus a lint rule or dependency-cruiser (the lab's choice) | Every import violation tried was refused; one package, one build ✅[^lab] | A rule file to maintain; `new` on an imported class is refused only because the import is |
| Workspace packages with `exports` | Enforced by the type checker and by Node.js ✅[^lab][^node-packages] | A build step and a `package.json` per area; not run with Nest modules here |
| Nest CLI monorepo mode (`apps/`, `libs/`) | Several applications and shared libraries generated and built by one tool ✅[^docs-monorepo] | The generated alias exposes every library file ✅[^lab]; the default builder becomes Rspack and bundles each application into one file ✅[^docs-monorepo][^lab] |

## Takeaways
- Treat `exports` as a rule about injection only; guard file imports with a lint rule or dependency-cruiser in CI (continuous integration: the checks that run on every push). [rule-candidate]
- Let the consuming area declare a port as an abstract class and bind it with `useExisting` in a module the root passes in; no area imports another. [rule-candidate]
- Replace a `forwardRef()` between two areas with a port, and treat a remaining instance cycle as a design problem. [rule-candidate]
- Pass the transaction as a branded parameter when a use case writes through two areas. [rule-candidate]
- Keep one migration history, a kernel of a few types, and a read model for screens that span areas.
- Put unit tests beside the code as `*.spec.ts` and exclude them in the build's tsconfig; put end-to-end tests and their helpers in `test/`, and give every end-to-end file a schema of its own.
- If an area has an `index.ts`, never import it from inside the area, and run a no-cycle check: the docs advise against barrel files for module and provider classes.

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; raw outputs `out/structure.txt` (S1 to S8, W1 to W10), `out/rules.txt` (R4.1, R5.1 to R6, T1 to T3), `out/edges.txt` (E6), `out/tests.txt` (U1, E1, E2, B1 to B5), `out/nest-cli.txt` (N1, N3 to N5), and two review re-runs of the same day, `out/review-rerun-own-index.txt` (a file that imports its own area's `index.ts`) and `out/review-rerun-e2-shared-schema.txt` (the failure reasons of E2); sources `shop/`, `alt/layers/`, `alt/references/`, `alt/wspkg/`, `alt/cycles/`, `alt/paths/`. [^lab]
- [Modules](https://docs.nestjs.com/modules) — NestJS, living (read 2026-12-16). Rank 1. Backs: encapsulation, exported providers as the public interface, feature modules, the advice on global modules. [^docs-modules]
- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living (read 2026-12-16). Rank 1. Backs: abstract classes as tokens, `useExisting` resolving to the same instance. [^docs-providers]
- [Circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency) — NestJS, living (read 2026-12-16). Rank 1. Backs: `forwardRef()`, avoid circular dependencies where possible, the barrel-file warning and its wording. [^docs-circular]
- [Workspaces](https://docs.nestjs.com/cli/monorepo) — NestJS, living (read 2026-12-16). Rank 1. Backs: standard and monorepo mode, the Rspack builder producing a single file. [^docs-monorepo]
- [Libraries](https://docs.nestjs.com/cli/libraries) — NestJS, living (read 2026-12-16). Rank 1. Backs: `paths` mapping understood only by the TypeScript compiler; test runners resolve on their own, Jest's `moduleNameMapper`. [^docs-libraries]
- [TSConfig reference: paths](https://www.typescriptlang.org/tsconfig/paths.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: `paths` does not change emitted import paths. [^ts-paths]
- [Modules: Packages](https://nodejs.org/api/packages.html) — Node.js, living (read 2026-12-16). Rank 1. Backs: `exports` encapsulates subpaths, `imports` entries start with `#`. [^node-packages]
- [Modules: CommonJS modules](https://nodejs.org/api/modules.html) — Node.js, living (read 2026-12-16). Rank 1. Backs: §Cycles, the unfinished copy of the exports object. [^node-modules]
- [no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports) — ESLint, living (read 2026-12-16). Rank 1. Backs: `patterns` with `group`, `regex` and `message`; static imports only. [^eslint-nri]
- [JS Boundaries: Quick start](https://www.jsboundaries.dev/docs/quick-start/) — eslint-plugin-boundaries, living (read 2026-12-16). Rank 1. Backs: element types by path pattern, dependency policies between them. [^boundaries]
- [dependency-cruiser: rules reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md) — dependency-cruiser, living (read 2026-12-16). Rank 1. Backs: `forbidden` rules, `path` regular expressions, `circular`. [^depcruise-rules]
- [dependency-cruiser: options reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/options-reference.md) — dependency-cruiser, living (read 2026-12-16). Rank 1. Backs: `tsPreCompilationDeps`. [^depcruise-options]

## Related
- `nestjs/project-structure/service-structure-deep-dive.md` — why this structure, with every option considered and one order followed through both programs.
- `nestjs/project-structure/service-transports-and-integrations.md` — DTOs, global pipes, WebSocket, the external API client, the worker.
- `nestjs/project-structure/service-messaging-and-outbox.md` — the outbox, the relay and the idempotent consumer.
- `nestjs/project-structure/service-configuration.md` — one validated section per owner.
- `nestjs/project-structure/starting-a-new-project.md` — the first commit of such a service.
- `nestjs/fundamentals/modules-and-dependency-injection.md` — modules, providers and `forwardRef()` in general.
- `nestjs/best-practices.md` — `NB-3` and `NB-4`, the practices on cycles and barrel files that §4 and §5 apply.
- `js-runtime/barrel-files.md` — what barrel files cost in general.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — explicit and implicit transactions with TypeORM.
- `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md` — `Test.createTestingModule()`, Jest and Vitest.
- `software-design/architecture-styles/modular-monolith.md` — the six rules without NestJS.
- `go/packages-modules/service-with-internal-modules.md` and `rust/project-structure/structuring-a-service-with-many-modules.md` — the same structure in Go and in Rust.
