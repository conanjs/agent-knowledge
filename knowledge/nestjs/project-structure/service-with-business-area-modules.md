---
schema: knowledge-doc/v1
type: concept
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3 on Express, Node.js 24.22.1, TypeScript 6.0.3 compiled to CommonJS, lab of 2026-12-16", "PostgreSQL 17.12 through @nestjs/typeorm 12.0.3, TypeORM 1.1.4 and pg 8.23.1; @nestjs-cls/transactional 4.0.4 for the comparison", "eslint 10.17.0 with typescript-eslint 8.76.0 and eslint-plugin-boundaries 7.4.5, dependency-cruiser 18.9.1, pnpm 12.21.0, Vitest 5.1.2, Nest CLI 12.0.15", "the public files of an area: a second lab of 2026-12-16 with the same versions, five layouts; the fifth, workspace packages, without eslint-plugin-boundaries", "docs.nestjs.com read 2026-12-16"]
derived-from: [nestjs/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nestjs, project-structure, modular-monolith, feature-modules, module-exports, ports, injection-token, useExisting, composition-root, forwardRef, circular-dependency, eslint-boundaries, dependency-cruiser, barrel-files, public-surface, workspace-packages, package-exports, project-references, shared-kernel, read-model, transactions, testing]
ranked-sources: true
---

# One NestJS service with several business areas

## Summary
**TL;DR:** Give each business area one folder and one Nest module under `src/areas/`, name the few files the rest of the program may import in one list that the import rules read, let an area declare what it needs from another as an abstract class (a port), and bind ports only in the program's root module. A Nest module's `exports` array decides which providers another module may inject; it does not restrict which files may be imported: in the lab a provider that was not exported could not be injected, but another module listed the same class and got a second instance, constructed it with `new`, and registered the area's entity to write its table, and TypeScript accepted all eight boundary violations tried ✅[^lab]. Two ESLint configurations and dependency-cruiser each refused the seven import violations; of the four tools as the lab configured them, only dependency-cruiser reported a file cycle inside one area ✅[^lab]. Four ways to say which files of an area are public were then run with the same probes (an `index.ts` per area, a list, a naming pattern, an `internal/` folder): the tools refused the same violations in all four, and of the three layouts without an `index.ts` the list was the one in which a new file never became importable by its name or its place; it did in one case tried, through a list entry left behind for a file that was gone ✅[^lab-surface]. A fifth layout makes each area a package of the workspace with an `exports` map: there `tsc -b` and Node.js themselves refused the same violations when the import named the package, at the price of a `package.json` and a `tsconfig.json` per area and a build in dependency order; a relative path into a neighbour's `dist/` folder still passed both, and so did an area's import of another area it had declared, so two lint rules stay ✅[^lab-surface]. The NestJS docs advise against `index.ts` barrel files for module and provider classes ✅[^docs-circular].
**Use this when:** a NestJS service grows several business areas (orders, inventory, payments) on one database; you meet `UndefinedModuleException` or reach for `forwardRef()`; you decide whether an area gets an `index.ts`; or you decide where controllers, DTOs (data transfer objects: the classes that describe a request or response body), entities, tests and the second program go.
**Not this doc:** how modules, providers and injection work → `nestjs/fundamentals/modules-and-dependency-injection.md`; dynamic modules → `nestjs/fundamentals/dynamic-modules-and-module-reference.md`; transactions in depth → `nestjs/concurrency/transactions-and-unit-of-work.md`; the same rules in any language → `software-design/architecture-styles/modular-monolith.md`; HTTP, WebSocket, external APIs and the worker → `nestjs/project-structure/service-transports-and-integrations.md`; events → `nestjs/project-structure/service-messaging-and-outbox.md`; settings → `nestjs/project-structure/service-configuration.md`.

## Problem
`nest new` gives one module in `src/` ✅[^lab], and the usual first growth is a folder per kind of class: `controllers/`, `services/`, `repositories/`, `entities/`, `dto/`. The lab's version of that layout had files about orders in 5 folders and one module holding every provider, so the orders service injected the stock repository, skipped the inventory service's rule and took 15 pens of 10: the response was 201 and the stock read `-5` ✅[^lab]. Splitting into a Nest module per area looks like the fix, and the docs do say that a feature module "keeps boundaries clear" and that exported providers are a module's public interface ✅[^docs-modules]. But `exports` is a rule of the injection container. It does not stop a TypeScript `import` of any file, and the first two-way need between areas ends in `forwardRef()`.

## Mental model
Think of departments in one building. Each has a few counters open to visitors (its public files, named on the directory board in the lobby: one list); the rooms behind them are private. A department that needs something from another writes a job description for the role (a port) and does not name a colleague; the management office (the root module) decides who fills each role. A building inspector (a lint rule or a dependency checker) walks the corridors, because nothing in the building itself locks the doors.

In this doc a **business area** is a part of the service that owns its rules and its tables; a **module** means a Nest module (a class with `@Module()`), not an ES module (a file).

```
shop/
  package.json, tsconfig.json     # one package; tsconfig.json only type-checks (noEmit) src/ and test/
  tsconfig.build.json             # the build: rootDir src, outDir dist, *.spec.ts excluded
  nest-cli.json                   # Nest CLI in standard mode (sourceRoot src)
  eslint.config.mjs               # the boundary rules (eslint-plugin-boundaries)
  .dependency-cruiser.cjs         # the same rules plus "no import cycles"
  area-public-files.json          # the public files of each area; the rule files read it (§5)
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
      orders/                     # public: the four files marked so; the rest is private
        orders.module.ts          # public. OrdersModule.register({ adapters }); imports no other area
        orders.service.ts         # public. the use case coordinator; opens the transaction
        orders.ports.ts           # public. StockReserver, PaymentGateway: abstract classes orders declares
        orders.config.ts          # public. the ORDERS_ settings
        orders.service.spec.ts    # unit test beside the code, fakes behind every port
        orders.controller.ts      # HTTP adapter
        orders.gateway.ts         # WebSocket adapter
        orders.feed.ts            # in-process notice of committed orders
        orders.store.ts           # the only code that touches the orders table
        order.entity.ts           # TypeORM entity, private to the area
        dto/                      # create-order.request.ts, order.response.ts, order-placed.event.ts
      inventory/
        inventory.module.ts       # public. exports InventoryService and OrderPlacedHandler
        inventory.service.ts      # public. the facade: take(tx, sku, qty), product(sku)
        sales.handler.ts          # public. inbound adapter for the order-placed event
        inventory.store.ts        # the only code that touches the stock table
        stock-rules.ts            # a private rule
        stock-rules.spec.ts       # its unit test
        stock.entity.ts, sales.entity.ts   # entities, private to the area
        dto/order-placed.message.ts        # inventory's own view of that event
      payments/
        payments.module.ts, payments.service.ts, payments.config.ts   # public
        payments.service.spec.ts  # unit test of the retry rule
        provider/                 # provider.client.ts, provider.dto.ts: the external API, private
    kernel/                       # sku.ts, money.ts, domain-error.ts, index.ts: the few types every area shares
    platform/                     # technical parts with no business rule; an index.ts in each folder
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

This tree is the layout §5 recommends: no `index.ts` in an area, and a list of public files. `kernel/` and each folder under `platform/` do have an `index.ts` that re-exports their files, in both labs; the end of §5 says what follows from that. Two labs stand behind this doc, and they differ on that one point. The main lab (`[^lab]`) was run with an `index.ts` in each of the three area folders, which re-exported the files marked public above, and its program roots imported the folder (`./areas/orders`); every result marked `[^lab]` comes from that layout. The second lab (`[^lab-surface]`) ran the tree above, the `index.ts` layout and two more layouts on the same service, with one set of probes (§5).

The folders and files shown under `src/` and `test/` are those of the second lab's `shop/bc-files/`. The entries above them are the ones a project of its own would have, and neither lab holds exactly that set. The main lab's `shop/` has all of them except `area-public-files.json`, and three more that belong to the lab and not to the service: `lab/` (the scripts that produced the results below, which `tsconfig.json` also type-checks), `tsconfig.lab.json` and `eslint.core.config.mjs` (the ESLint-core variant of the boundary rules in §2). In the second lab `area-public-files.json` lies at the top of `shop/bc-files/`, beside the three rule files that read it; those are named `eslint.b.config.mjs`, `eslint.core.b.config.mjs` and `.dependency-cruiser.b.cjs`, because another layout's rule files lie beside them. `package.json` lies one folder up there, shared by three source trees, and `shop/bc-files/` has no `nest-cli.json` and no `vitest.config.e2e.mts`: the second lab ran neither `nest build` nor the end-to-end tests. In the comments above, e2e means end-to-end.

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
Each violation below was placed in the main lab's tree (an `index.ts` per area) as one extra file and given to four tools; the number is the tool's exit code, and 0 means the tool accepted the violation ✅[^lab]. The second lab repeated them on each of the four layouts of §5, with the same exit codes in all eight rows ✅[^lab-surface]; in the three layouts without an `index.ts`, the second row is an import of another area's public file and the sixth an import of an area's private file:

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

- **ESLint core** is enough for a start: `no-restricted-imports` takes `patterns` with a `group` or a `regex` and a custom `message`, and applies to static imports only ✅[^eslint-nri]. The rule compares the text of the import path, so the lab's configuration repeats it per folder, spells the three area names out in a regular expression, and was run on `src/` only ✅[^lab]. A fourth area means editing that expression: in the second lab, an existing area's import of a new `shipping` area was accepted by this rule set (exit 0) until the name was added, while the plugin and dependency-cruiser refused it with no edit ✅[^lab-surface]. That was so in the three layouts whose rule file spells the names out; where the rule file takes them from the list of §5, no second edit was needed.
- **eslint-plugin-boundaries** classifies files into element types by path pattern and checks every dependency against the policies between types, so "an area may import its own files, `kernel` and `platform`" is one policy and not one pattern per area ✅[^boundaries][^lab].
- **dependency-cruiser** has `forbidden` rules with regular expressions on both ends and a `circular` condition ✅[^depcruise-rules]. By default it looks only at dependencies that survive compilation; with `tsPreCompilationDeps: false` the lab's type-only import went unreported, with `true` it was refused ✅[^depcruise-options][^lab].
- **The last row is about these configurations, not about ESLint.** Neither ESLint configuration in the lab holds a rule about cycles, so their 0 means "not checked"; the lab did not try an ESLint cycle rule from another plugin.

Three stronger fences were run as separate small projects ✅[^lab]:

| Fence | Undeclared dependency | Deep import of a declared dependency | Cycle |
|---|---|---|---|
| TypeScript project references (`tsc -b`) | Refused: TS6307 | Accepted: `orders` imported `inventory/src/store.ts` and built | Refused: TS6202 |
| pnpm workspace packages with an `exports` map | Refused: TS2307; `MODULE_NOT_FOUND` at run time | Refused: TS2307; `ERR_PACKAGE_PATH_NOT_EXPORTED` at run time | Not run in this probe; §5 has it for the whole service |
| A Nest monorepo library (`nest generate library`) | Not run | Accepted: the application imported `@app/inventory/stock-secret`, a file `index.ts` does not export, and `nest build` succeeded | Not run |

A package's `exports` field is the only one of these that Node.js itself enforces: once it is defined, other subpaths are no longer available to importers ✅[^node-packages]. The Nest library's weakness comes from the alias `nest generate library` writes: `"@app/inventory/*": ["./libs/inventory/src/*"]` maps every file, not only the entry ✅[^lab]. These three were projects of a few plain files. The second lab then built the whole service as workspace packages, with real Nest modules in each: option E of §5.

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

### 5. Which files of an area are public: five options, and the one to start with
The import rules of §2 need one more fact: which files of an area may code outside it import. The second lab ran five ways to state that on the same service, each with the same probes ✅[^lab-surface]. Options A to D keep the areas as folders of one package and state the fact for the lint tools; option E makes each area a package, so that the fact is stated in `package.json` for the compiler and for Node.js. A **barrel file** is an `index.ts` that re-exports other files so that importers name the folder (`./areas/orders`) and not a file.

| | A. Barrel | B. Explicit list | C. Naming pattern | D. `internal/` folder | E. Workspace packages |
|---|---|---|---|---|---|
| What it is | `areas/<area>/index.ts` re-exports the public names; outside code imports the folder. The main lab's layout | No `index.ts`. `area-public-files.json` lists the public files of each area and the rule files read it; importers name the file (`./areas/orders/orders.module`) | No `index.ts`. A file directly in the area folder is public when its name ends in `.module.ts`, `.service.ts`, `.ports.ts`, `.config.ts` or `.handler.ts` | No `index.ts`. A file directly in the area folder is public; everything under `areas/<area>/internal/` is private | Each area is a package of the pnpm workspace (`packages/orders`, named `@shop/orders`). Its `package.json` lists its public entry files under `exports` and the workspace packages it uses as `workspace:*`; importers name the package (`@shop/orders/orders.module`). `kernel`, `platform`, `queries` and the programs (`app`) are packages too |
| The import violations of §2, a test file that imports a private file, a cycle of two files | `tsc` accepted all; both ESLint rule sets and dependency-cruiser refused the eight import violations; only dependency-cruiser reported the cycle | The same | The same | The same | `tsc -b` and `node` themselves refused the eight import violations (TS2307; `MODULE_NOT_FOUND` or `ERR_PACKAGE_PATH_NOT_EXPORTED`); only dependency-cruiser reported the cycle. Four kinds of import passed both and are left to a rule (the table below) |
| A file of the area imports the area's own entry | The controller importing `./index`: only dependency-cruiser refused, as a cycle. A lone new file importing `./index`: all four tools accepted | Not possible: `./index` is TS2307, there is no such file. The ordinary import (`./orders.service`) passes | As B | As B | `./index` is TS2307. A file may import its own package by name (`@shop/orders/orders.service`): accepted by all four tools, and only for entries of `exports` |
| A new private file | No edit; an import from outside refused by three tools | No edit; refused by three tools | No edit while its name has no public suffix; refused by three tools | No edit when created under `internal/`; refused by three tools | No edit; refused by `tsc` and `node` |
| A new public file | One edit: a line in `index.ts`. Without it: TS2305 for the name, or three tools refuse the file | One edit: an entry in the list. Without it: three tools refuse | No edit with a suffix of the list; a new kind of suffix is one edit, and refused until then | No edit | One edit: an entry in the package's `exports`, no install. Without it: TS2307 and `ERR_PACKAGE_PATH_NOT_EXPORTED` |
| A private helper importable from outside although no rule file was edited for it | None in the two cases tried (a new file, with and without a line in `index.ts`) | None by name or place in the four cases tried. One found in a review re-run: the list still named a file that was gone, no tool reported the entry, and a helper created under that name was accepted by all four tools | `pricing.service.ts`: accepted by all four tools | `pricing.ts` created directly in the area folder: accepted by all four tools | As B: an `exports` entry left behind for a file that was gone was reported by no tool, and a helper created under that name was public. With a pattern in `exports` and no list, a helper in the package's top folder was public, as in D |
| A second name exported from a public file | Not importable: TS2305 | Importable; all four tools accepted | Importable | Importable | Importable: an entry of `exports` is a file |
| A new area | No edit in the plugin's or dependency-cruiser's rules (the area's own `index.ts` is one more file to write) | One edit: the area in the list; until then three tools refuse the root's import | No edit | No edit | A `package.json` and a `tsconfig.json` for it, three edits (the dependency and the reference in the `app` package, the reference in the root `tsconfig.json`) and an install that rewrites the lockfile; until then TS2307, and the frozen-lockfile install fails |
| Files one `require()` loads to get one settings section of orders from outside (the service's compiled files and those of the packages they load) | 1,021 files, 35 of them the service's, 25 packages | 337 files, 5 of the service, 5 packages | The run of B (one source tree) | 337, 5, 5 | Not run |
| Files the API's root module loads | 1,045 | 1,042 | The run of B | 1,042 | Not run |
| The NestJS docs | Advise against it for module and provider classes | Follows the advice | Follows the advice | Follows the advice | No barrel in an area. The docs describe no such layout; they name npm packages as the way a standard-mode project shares code ✅[^docs-libraries] |

How to read the rows ✅[^lab-surface]:

- **The tools enforce the same boundary in A to D.** Every layout passed the four tools on its clean tree, each under its own rule files. The build, the 7 unit tests and one start of the API with two HTTP requests ran once per source tree and passed; there are three trees and not four, because B and C differ only in their rule files and share one. "Three tools" above are the two ESLint rule sets and dependency-cruiser, with `tsc` accepting. The ESLint-core rule set needs the area's name for its rule "an area does not import another area" in every layout (§2); in B the names come from the list.
- **Importing the area's own entry is a problem only where an entry file exists.** In A the three rule sets can each take one more rule, "no file of an area imports its own `index.ts`", and then refuse both cases. In eslint-plugin-boundaries that policy did nothing until `checkInternals: true` was set, because its `boundaries/dependencies` rule skips a dependency that is internal to one element by default ✅[^boundaries-deps].
- **A barrel and a list ask for an edit; a naming pattern and a folder do not.** In A and B a file becomes public by an edit, and a forgotten edit is refused (the layout fails closed). In C and D a file is public by its name or its place, so a helper named like a service, or saved one folder too high, is public and no tool says so (it fails open). B has one opening of its own: no tool reported a list entry whose file did not exist, and a helper later created under that name was public at once. A check that every list entry names a file would close it; the lab wrote none. These are the slips the lab tried, six for B and two for A, not every possible one. The `exports` map of option E is a list too, kept per package in its `package.json`: what this bullet says of B holds for it, the stale entry included (an entry left behind for a deleted file was reported by no tool, and a file created later under that name was public).
- **Only the barrel limits names.** B, C, D and E make a file public with everything it exports. In the lab's service that changes nothing: each barrel re-exported every export of its public files, 15 names in all.
- **The load counts are one run each**, counted as the files one `require()` adds to Node.js's module cache in a new process; no time or memory was measured. Through the barrel, a consumer that wanted one settings section also loaded the area's module, and with it the controller, the gateway, the entity and the store. How much that is depends on the area: 1,021 files against 337 for orders, 345 against 337 for payments. The lab's service has no such consumer: its root modules import the area's module anyway, and for them the difference is the `index.js` files alone (the API's root module loaded 1,045 files with barrels and 1,042 without). The first of the two rows matters for code that needs one name of an area and not its module, such as a script or a unit test outside the area.
- **E was built, tested and started** as seven packages. `tsc -b` built them with one command (151 files), the 7 unit tests passed, and the API started on PostgreSQL and answered the same two requests with 200. The entities that two area packages register with `forFeature()` and the ports bound in the `app` package worked unchanged, and every package was linked to one folder for each of `@nestjs/common`, `@nestjs/core`, `@nestjs/typeorm` and `typeorm`. With a second copy of `typeorm` placed by hand in the inventory package, the start failed with `UnknownDependenciesException` for `DataSource`: an injection token is a class, and two copies are two classes. The NestJS FAQ (frequently asked questions) describes that kind of error for two copies of `@nestjs/core` in a monorepo ✅[^docs-faq]. Times, one observation each on one machine: a clean `tsc -b` took 9.8 s, and 3.9 s after an edit inside one method of the orders package; the one-package build of B took 5.8 s and 5.5 s. `tsc -b` also writes declaration files and type-checks the tests, so the two pairs do not compare the speed of the layouts.

**What option E keeps by itself, and what it leaves to a rule** ✅[^lab-surface]. Its four tools are not those of A to D: `tsc -b` (TypeScript's build mode over project references), `node` with one `require()` of the import path from the importing package's `dist/` folder, ESLint core with one pattern, and dependency-cruiser with three rules; eslint-plugin-boundaries is not used. Two mechanisms refuse an import by package name: pnpm links into a package's `node_modules` only what its `package.json` declares ✅[^pnpm-structure], and once a package defines `exports`, its other subpaths "are encapsulated and no longer available to importers" ✅[^node-packages], a map that TypeScript follows under `"moduleResolution": "nodenext"` ✅[^ts-exports]. The first row below is what those two mechanisms refused; each of the other four passed `tsc -b`, `node` or both:

| Import tried | `tsc -b` and `node` | What refused it in the lab |
|---|---|---|
| By package name: a workspace package the importer does not declare, or a file outside the target's `exports` | Both refused: TS2307; `MODULE_NOT_FOUND` or `ERR_PACKAGE_PATH_NOT_EXPORTED` | The compiler and Node.js themselves, with no lint step |
| A relative path into a neighbour's folder: `'../../inventory/dist/inventory.store'`, from the `app` package and from an area that does not declare inventory | Both accepted. Node.js says `exports` "is not a strong encapsulation", since a file required by its absolute path still loads ✅[^node-packages]; the lab shows the same for a relative path. The same path into `src/` was TS6059 from an area, but `tsc` still wrote the neighbour's compiled files beside its sources and the `require()` then ran; from `app`, which references inventory, `tsc` accepted it and `node` failed | One `no-restricted-imports` pattern, in all four cases |
| The public entry of another area, after the importing area declared that area in its `package.json` and `tsconfig.json` | Both accepted | A dependency-cruiser rule that spells out the area names; without it, a review of `package.json` |
| Two files of one package that import each other | Both accepted | dependency-cruiser. A cycle of two packages was refused by `tsc -b` (TS6202) and by `pnpm -r run build` (`ERR_PNPM_TASK_CYCLE`), while `pnpm install` only warned |
| An outside package the importer does not declare | `zod` was refused (TS2307, `MODULE_NOT_FOUND`) while no `node_modules` folder above the package held it. `typescript`, which only the workspace root declares, was accepted by both, because Node.js looks in the `node_modules` of every parent folder ✅[^node-modules]. `zod` was accepted too once a folder that encloses the workspace was installed, which is a side effect of where the lab's folder lies | Nothing: no rule of the lab covers it, and its own spec files import `vitest` from the workspace root this way |

What the official sources say about an `index.ts` in a feature folder:

- **NestJS, Circular dependency page:** barrel files can cause circular dependencies, and "Avoid barrel files for module and provider classes." It adds that a file should not import the files of its own directory through that directory's barrel ✅[^docs-circular]; `NB-4` in `nestjs/best-practices.md` repeats the advice. An area's public files are a module class and provider classes, so option A is what the sentence names.
- **NestJS, its own examples and generators:** the Modules page imports `./cats/cats.module.js` by file name, and its tree of `src/cats/` has no `index.ts` ✅[^docs-modules]; `nest new` generated none ✅[^lab]; the CRUD generator page lists, for its GraphQL example, the eight files `nest g resource users` creates under `src/users/` (module, resolver, service, two specs, two DTOs, entity), and no `index.ts` is among them ✅[^docs-crud]. The one `index.ts` the CLI writes is the entry of a monorepo library, `libs/<name>/src/index.ts`, and the Libraries page says "a library exports its functionality through the `index.js` file" ✅[^docs-libraries][^lab].
- **TypeScript and Node.js:** the TypeScript handbook says a folder referenced as a module (a "directory module") is "not supported at all in some contexts" and that Node.js considers it a legacy feature ✅[^ts-modules]; Node.js requires ES module imports to name directory indexes in full ✅[^node-esm]. The service of both labs compiles to CommonJS, where the folder import works, so the lab added a separate three-file ES module project without NestJS: there `from './areas/orders'` was TS2834 for `tsc` and `ERR_UNSUPPORTED_DIR_IMPORT` for `node`, while `./areas/orders/index.js` and `./areas/orders/orders.service.js` ran ✅[^lab-surface]. So in an ES module project a barrel still works when the import names it; only the short folder form is gone. `nest new` creates an ES module project by default ✅[^lab].
- **eslint-plugin-boundaries:** its rule `boundaries/entry-point`, whose documented example allows `index.js` for two element types and any file for a third, is deprecated in favour of `boundaries/dependencies`, where the importable files of an element are a `fileInternalPath` pattern of any shape ✅[^boundaries-entry]. Options B, C and D are three such patterns.
- **dependency-cruiser:** its rules are regular expressions on paths and need no entry file; its rules reference says of codebases with many circular dependencies that a few "knots", typically barrel files, sometimes take part in most of them ✅[^depcruise-rules].

**The default is option B, the explicit list**, for a new service whose areas are folders of one package; option E is the step after it, for the conditions in the table below. Among A to D it is a choice between close options, made on one small service with one run per probe; it does not rule the others out. The tools do not decide it, because they refused the same violations in every layout. Items 1 and 2 do; items 3 and 4 place option E and the options that need no list:

1. **A against the rest.** The NestJS docs advise against barrel files for module and provider classes, and those are what an area's `index.ts` re-exports. The lab adds two costs that are real and can be contained. With the main lab's three rule files, a file of an area could import its own `index.ts`: only the no-cycle check objected, and only when the import closed a cycle; one more rule per rule set refused both cases. And a consumer that needs one name of an area loads everything its barrel re-exports, which the lab's own two programs do not feel, because they load the area's module anyway. The ES module probe is not an argument against the barrel itself: it shows that the short folder import is unavailable there and the barrel must be imported as `./areas/orders/index.js`.
2. **B against C and D.** In C and D a helper became importable from outside by its name or its place, with no edit and no tool objecting. In B that did not happen in the cases tried. Its upkeep is one list entry per public file or area, the same number of edits as a line in a barrel, and a forgotten entry is refused by three tools.
3. **B against E.** E is the only one of the five in which the compiler and Node.js themselves refused a violation, and what they refused is narrow: an import by package name of a workspace package the importer does not declare, or of a file outside `exports`, failed in `tsc -b` and at run time with no lint step. Relative paths into a neighbour's folder, the rule between areas, file cycles and undeclared outside packages are not kept by them (the table above), so E still needs one ESLint pattern, a rule or a review between areas, and the no-cycle check: it shrinks the lint step and does not remove it. The lab's service paid for that with 22 configuration files where B has 4 (8 `package.json`, 13 `tsconfig*.json` and `pnpm-workspace.yaml`, 540 lines in all, against one `package.json`, two tsconfig files and the list, 70 lines; the rule files and the test configuration, which both layouts have, are not counted), with a build that must run in dependency order before the tests, dependency-cruiser or `nest build` can see the other packages, and with a lockfile change for every new area. For three areas in one team that is more machinery than the boundary needs, so B stays the default. B and E are the two layouts this doc recommends: B to start with, E once a condition in the table below holds. How much the four rows E leaves open matter was not measured; this is a judgement. A relative path into a neighbour's `dist/` or `src/` is unlikely to be written by accident and stands out in a diff. A file cycle inside a package is not a boundary between areas, and A to D have it too; an outside package taken from the workspace root is not one either. The row to watch is an area that declares another area: adding the dependency is the obvious way to silence TS2307, it is the import between areas that the port of §3 exists to avoid, and it shows as a change of a `package.json` that a review can refuse. The lab's checks for these rows are one ESLint pattern and three dependency-cruiser rules; where a team cuts them down, the rule between areas is the one to keep.
4. **Which options need no hand-kept list.** C, D, and E when its `exports` is a pattern. C trades the list for a suffix that also decides visibility, D for a folder that every private file must be created in; both fail open when a file gets the wrong name or place. E as the lab built it has a list, the `exports` map of each package, which fails closed like B's and is read by the compiler. E with a pattern in `exports` (`"./*"` for the top folder, `"./provider/*": null`) has no list and is D kept by the compiler: a helper saved in the top folder was public at once ✅[^lab-surface]. None of the five is both list-free and closed against a misplaced file.

What B gives up ✅[^lab-surface]:

- The surface is per file and not per name: a second export of a public file was importable at once.
- The compiler knows nothing of the list: `tsc` accepted every violation, so the boundary exists only where ESLint or dependency-cruiser runs.
- The list lies outside the area folder, and each rule file turns it into its own pattern (a set of policies, a regular expression with a lookahead, a path expression). That is more logic in the rule files than the one fixed pattern of D.
- A list entry whose file is gone is not reported, and a file created later under that name is public. The lab wrote no check that every entry names a file.
- This layout ran with the unit tests and one start of the API. Its end-to-end tests, the worker and `nest build` were not run on it.

When another option is the better choice:

| Choose | When |
|---|---|
| D, the `internal/` folder | No list to keep matters more than failing closed, and a code review treats every new file directly in an area folder as a change of its public surface. It is the layout of `nodejs/express-service/service-with-business-areas.md`. A file created directly in the area folder starts public and has to be moved under `internal/`; where `nest generate` puts its files inside an area was not run |
| C, the naming pattern | Every suffix in the list means "public" in every area, today and later. It gives a suffix two jobs, the kind of class and its visibility: a second, private `*.service.ts` is public |
| A, the barrel | The surface must be per name and checked by the compiler, or the area is about to become a library or a package whose entry is `index.ts`. Add the rule "no file of an area imports its own `index.ts`" to each rule set, keep the no-cycle check, and in an ES module project write `/index.js` |
| E, workspace packages | Imports by package name must be refused where no lint step runs (a script, a start in production; an editor was not observed), areas have different owners or are built and tested apart, or an area is about to be published or moved to another service. These conditions are a judgement from what the layout provides: the lab ran one service and no separate owners, releases or publishing. The price is the configuration and the build order of item 3. Keep one ESLint pattern against relative paths into a neighbour's `src/` or `dist/`, a rule or a review for "an area does not declare another area", and the no-cycle check. Declare the framework packages at one exact version everywhere and check that one copy is installed. Give the workspace root only tools as dependencies: every package can import them without declaring them |

**Rules to keep in mind for option B**, whatever tool checks them:
1. From outside an area, import a file the list names, by its file name: never a folder, never a file the list does not name. Inside an area, import the file that declares the name, by a relative path.
2. An area imports its own files, `kernel/` and `platform/`; what it needs from another area it declares as a port, and the program root binds it.
3. A file becomes public by an edit of the list in the same change, reviewed as a change of the area's surface; an entry leaves the list with its file, because the lab's tools did not notice an entry whose file was gone.
4. Everything a public file exports is public; keep what should stay private in another file.
5. Tests follow the same rules: a unit test beside the code may import private files of its own area, a test outside the area only the listed ones.

**Is there a ready-made rule that needs no list?** Not one that fails closed, among the tools read for this doc. A rule that tells public files from private ones needs a marker for them, and each documented rule reads one of four: an entry file (a barrel), a pattern on the file's name or folder, a tag on a whole project, or a list. The three tools the lab ran take a pattern or a list: eslint-plugin-boundaries 7.4.5 (`boundaries/dependencies` selects a file by a pattern on its path inside its element, `fileInternalPath` ✅[^boundaries-deps]), dependency-cruiser 18.9.1 (a regular expression on the resolved path, with a group captured in `from` usable in `to` ✅[^depcruise-rules]) and ESLint core (`no-restricted-imports`, a pattern on the import path, which also needs the area names ✅[^eslint-nri]). Three more are not in the lab's lockfile and were read in their documentation only. `import/no-internal-modules` of eslint-plugin-import (eslint-plugin-import-x has a rule of the same name) refuses a path that reaches into a module's folder unless a glob in `allow` matches it ✅[^import-internal], which is option A until globs open more. Nx's `@nx/enforce-module-boundaries` reads tags on whole projects and constraints between tags, with no marker for a single file ✅[^nx-boundaries]. Sheriff reads a module's `index.ts`; in its barrel-less mode, which its configuration file has to enable, every file of a module is reachable except those in a subfolder named `internal` ✅[^sheriff], which is option D as a ready-made rule. So without a hand-kept list the choices are the entry file (A), the name (C), the folder (D) and the package (E), all run above, and none of them removes the trade: a name or folder convention fails open, and a barrel is what the NestJS docs advise against. Those docs recommend no tool for this; their advice is about barrel files ✅[^docs-circular]. The deep dive (§3.9) has the table of these rules with four more, and what each can express.

**`kernel/` and `platform/` still have barrels.** The second lab removed the `index.ts` of the three areas only. `kernel/index.ts` and the `index.ts` of each folder under `platform/` are in the main lab's tree and in all four layouts of the second lab, and every area imports those folders through them (`../../platform/database`). Some of the `platform/` ones re-export module and provider classes (`DatabaseModule`, `SettingsModule`), so the NestJS advice applies to them exactly as it does to an area's `index.ts`; `kernel/index.ts` re-exports types, functions and an error class, which the advice does not name. Read with the docs, the consistent next step is to import the files of `platform/` by name as well. No layout without those barrels was run, so this doc does not say what that step changes in the rule files or in what a file loads. One thing was checked, by a search of the source trees and not by a rule: no file of `kernel/` or `platform/` imports its own folder's `index.ts`, the case the docs' warning spells out.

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

Tests stay out of `dist/` by two settings in `tsconfig.build.json`: `"include": ["src"]` leaves `test/` out, and `"exclude": ["src/**/*.spec.ts"]` leaves the unit tests out; Vitest finds the two kinds by file name (`vitest.config.mts`: `src/**/*.spec.ts`; `vitest.config.e2e.mts`: `test/**/*.e2e-spec.ts`) ✅[^lab]. The ESLint boundaries configuration also covers `test/` and allows a test only the public files of an area. The main lab's tests import the program roots only, so they did not exercise that policy ✅[^lab]; in the second lab a file under `test/` that imported an area's private file was refused by both ESLint rule sets and dependency-cruiser in each of the four layouts of §5 ✅[^lab-surface]. How to write the tests themselves (`Test.createTestingModule()`, overrides) is in `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md`.

| Check | Result ✅[^lab] |
|---|---|
| 7 unit tests in 3 spec files, no database | Passed |
| 2 e2e files in parallel, each in a PostgreSQL schema of its own | 3 tests passed; 0 schemas left |
| The same 2 files on one shared schema | All 3 failed. A review re-run showed three assertion failures, each caused by rows of the other file: 2 summaries where 1 was expected, 3 orders where 2 were expected, `on_hand` 3 where 4 was expected |
| Build with the exclude | 73 files, 0 specs; entries `main.js`, `worker.js`, `migrate.js` |
| Build without the exclude | 3 compiled specs that `require("vitest")`, a devDependency |
| Build with `test/` in `include` | The output has `src/` and `test/` at its top, and the entry file is no longer `<outDir>/main.js` |
| `import … from '../inventory'` of a function `index.ts` does not export (the main lab's layout, an `index.ts` per area) | TS2305 |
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
| A private helper named `pricing.service.ts` where public files are found by suffix, or saved directly in the area folder where `internal/` marks the private ones | A program root imported it and all four tools exited 0 ✅[^lab-surface] | In those two layouts a name or a place makes a file public, not an edit (§5) |
| A public file exports a second name, with no `index.ts` | Importable from outside; all four tools exited 0. Through a barrel that does not re-export it: TS2305 ✅[^lab-surface] | A rule about paths makes a whole file public |
| A list of public files still names a file that no longer exists | No tool reported the entry; a helper created later under that name was importable from outside, and all four tools exited 0 ✅[^lab-surface] | The rules are built from the list and never look at the folder (§5) |
| A folder import (`from './areas/orders'`) in an ES module project (a separate probe; the lab's service is CommonJS, where it works) | TS2834 from `tsc`, `ERR_UNSUPPORTED_DIR_IMPORT` from `node`; `./areas/orders/index.js` ran ✅[^lab-surface] | ES module imports must name a directory index in full ✅[^node-esm] |
| An `exports` map that points at `.ts` sources | `tsc -b` and Vitest accepted it; `node` stopped with `SyntaxError: Invalid or unexpected token` at `@Module({})` ✅[^lab-surface] | Node.js loads the file it is given; decorators need the compiler |
| A policy about imports inside one area in eslint-plugin-boundaries | Exit 0 on a file that broke it, until `checkInternals: true` was set ✅[^lab-surface] | The rule skips dependencies internal to one element by default ✅[^boundaries-deps] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Folders by layer, one module | Nothing to decide at the start | Every provider injectable everywhere; a rule bypassed without any error ✅[^lab] |
| Area folders and modules, boundaries by convention | Reads well; `exports` documents the intent ✅[^docs-modules] | Deep imports, duplicate providers and `forFeature()` on a foreign entity all compile and start ✅[^lab] |
| Area folders plus a lint rule or dependency-cruiser, public files in a list (the tree above) | Every import violation tried was refused; one package, one build ✅[^lab][^lab-surface] | A rule file to maintain; `new` on an imported class is refused only because the import is |
| The same with an `index.ts` per area as its public surface (the main lab) | A surface per name that the compiler checks: an unlisted name is TS2305 ✅[^lab-surface] | Against the NestJS docs' advice ✅[^docs-circular]; a file can import its own area's `index.ts` unless one more rule forbids it; one name loads what the barrel re-exports ✅[^lab-surface]; §5 has the comparison |
| Workspace packages with `exports` (option E of §5) | Imports by package name are refused by the type checker and by Node.js; the whole service built, passed its unit tests and started that way ✅[^lab][^lab-surface][^node-packages] | A `package.json` and a `tsconfig.json` per area, a build in dependency order, a lockfile edit per new area; a relative path into a neighbour's `dist/` passed `tsc` and `node`, and so did an area that had declared another area and a package that only the workspace root declares ✅[^lab-surface] |
| Nest CLI monorepo mode (`apps/`, `libs/`) | Several applications and shared libraries generated and built by one tool ✅[^docs-monorepo] | The generated alias exposes every library file ✅[^lab]; the default builder becomes Rspack and bundles each application into one file ✅[^docs-monorepo][^lab] |

## Takeaways
- Treat `exports` as a rule about injection only; guard file imports with a lint rule or dependency-cruiser in CI (continuous integration: the checks that run on every push). [rule-candidate]
- Let the consuming area declare a port as an abstract class and bind it with `useExisting` in a module the root passes in; no area imports another. [rule-candidate]
- Replace a `forwardRef()` between two areas with a port, and treat a remaining instance cycle as a design problem. [rule-candidate]
- Pass the transaction as a branded parameter when a use case writes through two areas. [rule-candidate]
- Keep one migration history, a kernel of a few types, and a read model for screens that span areas.
- Put unit tests beside the code as `*.spec.ts` and exclude them in the build's tsconfig; put end-to-end tests and their helpers in `test/`, and give every end-to-end file a schema of its own.
- Name an area's public files in one list that the import rules read, and import the file that declares the name; give an area no `index.ts`. Check that every entry of the list names a file. [rule-candidate]
- Make an area a workspace package with an `exports` map when the boundary must hold without a lint step; keep a rule against relative paths into another package, a rule or a review against one area declaring another, the no-cycle check, and one copy of each framework package.
- If an area keeps an `index.ts`, add a rule that no file of the area imports it, and run a no-cycle check: the docs advise against barrel files for module and provider classes.

## Verification status
- Verified: 102 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; raw outputs `out/structure.txt` (S1 to S8, W1 to W10), `out/rules.txt` (R4.1, R5.1 to R6, T1 to T3), `out/edges.txt` (E6), `out/tests.txt` (U1, E1, E2, B1 to B5), `out/nest-cli.txt` (N1, N3 to N5), and two review re-runs of the same day, `out/review-rerun-own-index.txt` (a file that imports its own area's `index.ts`) and `out/review-rerun-e2-shared-schema.txt` (the failure reasons of E2); sources `shop/`, `alt/layers/`, `alt/references/`, `alt/wspkg/`, `alt/cycles/`, `alt/paths/`. [^lab]
- [`research/nestjs/area-public-surface-2026-12-16/`](../../../research/nestjs/area-public-surface-2026-12-16/README.md) — the second lab of 2026-12-16, same versions, one run per probe: four ways to declare an area's public files (`shop/a-barrel/`, `shop/bc-files/`, `shop/d-internal/`), raw outputs `out/a-barrel.txt`, `out/b-explicit-list.txt`, `out/c-naming-pattern.txt`, `out/d-internal-folder.txt` (probes P1 to P6), `out/start-and-unit-tests.txt` (P7, one run per source tree), `out/loaded-files.txt` (P8), `out/esm-directory-import.txt`, a review re-run of the same day, `out/review-rerun-b-slips.txt` (S1 to S4: more slips tried on the list, and a list entry that names no file), and a fifth layout added the same day, workspace packages with an `exports` map (`shop/e-packages/`): `out/e-packages.txt` (the same probes, relative paths, a pattern in `exports`, a new package, a package cycle), `out/e-packages-build.txt` and `out/e-packages-baseline.txt` (builds, one time each), `out/e-packages-start.txt` (unit tests, start, copies of the framework packages, `nest build`), and two review re-runs of the same day for it, `out/review-rerun-e-root-dependencies.txt` (a package imports what only the workspace root declares) and `out/review-rerun-e-pnpm-build.txt` (`pnpm -r run build` at the lab's location and at a shorter path). [^lab-surface]
- [Modules](https://docs.nestjs.com/modules) — NestJS, living (read 2026-12-16). Rank 1. Backs: encapsulation, exported providers as the public interface, feature modules, the advice on global modules; §5, the example imports `./cats/cats.module.js` and its directory tree has no `index.ts`. [^docs-modules]
- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living (read 2026-12-16). Rank 1. Backs: abstract classes as tokens, `useExisting` resolving to the same instance. [^docs-providers]
- [Circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency) — NestJS, living (read 2026-12-16). Rank 1. Backs: `forwardRef()`, avoid circular dependencies where possible, the barrel-file warning and its wording. [^docs-circular]
- [Workspaces](https://docs.nestjs.com/cli/monorepo) — NestJS, living (read 2026-12-16). Rank 1. Backs: standard and monorepo mode, the Rspack builder producing a single file. [^docs-monorepo]
- [Libraries](https://docs.nestjs.com/cli/libraries) — NestJS, living (read 2026-12-16). Rank 1. Backs: `paths` mapping understood only by the TypeScript compiler; test runners resolve on their own, Jest's `moduleNameMapper`; §5, a library's `index.ts` and "a library exports its functionality through the `index.js` file"; standard-mode projects share code as npm packages. [^docs-libraries]
- [Common errors](https://docs.nestjs.com/faq/common-errors) — NestJS, living (read 2026-12-16). Rank 1. Backs: §5, the "cannot resolve dependency" error when a monorepo loads two copies of `@nestjs/core`. [^docs-faq]
- [CRUD generator](https://docs.nestjs.com/recipes/crud-generator) — NestJS, living (read 2026-12-16). Rank 1. Backs: §5, the files `nest g resource users` creates. [^docs-crud]
- [Modules reference: Directory modules (index file resolution)](https://www.typescriptlang.org/docs/handbook/modules/reference.html#directory-modules-index-file-resolution) — TypeScript, living (read 2026-12-16). Rank 1. Backs: §5, directory modules not supported in some contexts, a legacy feature for Node.js. [^ts-modules]
- [Modules: ECMAScript modules, Mandatory file extensions](https://nodejs.org/docs/latest-v24.x/api/esm.html#mandatory-file-extensions) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: §5 and Edge cases, directory indexes must be fully specified. [^node-esm]
- [Modules reference: package.json "exports"](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-exports) — TypeScript, living (read 2026-12-16). Rank 1. Backs: §5, TypeScript follows `exports` under `node16`, `nodenext` and `bundler`, and unlisted subpaths do not resolve. [^ts-exports]
- [TSConfig reference: paths](https://www.typescriptlang.org/tsconfig/paths.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: `paths` does not change emitted import paths. [^ts-paths]
- [Modules: Packages](https://nodejs.org/docs/latest-v24.x/api/packages.html) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: `exports` encapsulates subpaths, and is "not a strong encapsulation" against an absolute file path; `imports` entries start with `#`. [^node-packages]
- [Modules: CommonJS modules](https://nodejs.org/docs/latest-v24.x/api/modules.html) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: §Cycles, the unfinished copy of the exports object; §5, a package is looked for in the `node_modules` folders of the parent directories. [^node-modules]
- [Symlinked `node_modules` structure](https://pnpm.io/symlinked-node-modules-structure) — pnpm, living (read 2026-12-16). Rank 1. Backs: §5, only the packages a `package.json` declares are reachable from it. [^pnpm-structure]
- [no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports) — ESLint, living (read 2026-12-16). Rank 1. Backs: `patterns` with `group`, `regex` and `message`; static imports only. [^eslint-nri]
- [JS Boundaries: Quick start](https://www.jsboundaries.dev/docs/quick-start/) — eslint-plugin-boundaries, living (read 2026-12-16). Rank 1. Backs: element types by path pattern, dependency policies between them. [^boundaries]
- [JS Boundaries: dependencies](https://www.jsboundaries.dev/docs/rules/dependencies/) — eslint-plugin-boundaries, living (read 2026-12-16, version 7.4.5). Rank 1. Backs: §5 and Edge cases, a dependency internal to one element is skipped unless `checkInternals` is set. [^boundaries-deps]
- [JS Boundaries: entry-point](https://www.jsboundaries.dev/docs/rules/entry-point/) — eslint-plugin-boundaries, living (read 2026-12-16, version 7.4.5). Rank 1. Backs: §5, the rule is deprecated in favour of `boundaries/dependencies`; its entry points are `fileInternalPath` patterns. [^boundaries-entry]
- [dependency-cruiser: rules reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md) — dependency-cruiser, living (read 2026-12-16). Rank 1. Backs: `forbidden` rules, `path` regular expressions, `circular`; §5, barrel files as typical "knots" of circular dependencies. [^depcruise-rules]
- [dependency-cruiser: options reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/options-reference.md) — dependency-cruiser, living (read 2026-12-16). Rank 1. Backs: `tsPreCompilationDeps`. [^depcruise-options]
- [eslint-plugin-import: no-internal-modules](https://github.com/import-js/eslint-plugin-import/blob/main/docs/rules/no-internal-modules.md) — eslint-plugin-import, living (read 2026-12-16). Rank 1. Backs: §5, reaching into a module's folder is refused unless an `allow` glob matches; documentation only, not run. [^import-internal]
- [Enforce Module Boundaries](https://nx.dev/docs/features/enforce-module-boundaries) — Nx, living (read 2026-12-16). Rank 1. Backs: §5, tags on projects and constraints between tags; documentation only, not run. [^nx-boundaries]
- [Sheriff: Module Boundaries](https://sheriff-arch.github.io/sheriff/docs/module_boundaries) — Sheriff, living (read 2026-12-16). Rank 1. Backs: §5, barrel modules, and barrel-less modules with an `internal` folder that need a configuration file; documentation only, not run. [^sheriff]

## Related
- `nestjs/project-structure/service-structure-deep-dive.md` — why this structure, with every option considered and one order followed through both programs.
- `nestjs/project-structure/service-transports-and-integrations.md` — DTOs, global pipes, WebSocket, the external API client, the worker.
- `nestjs/project-structure/service-messaging-and-outbox.md` — the outbox, the relay and the idempotent consumer.
- `nestjs/project-structure/service-configuration.md` — one validated section per owner.
- `nestjs/project-structure/starting-a-new-project.md` — the first commit of such a service; `nestjs/project-structure/clean-architecture-inside-an-area.md` — Clean Architecture rings inside one area of it, with the public files marked by place.
- `nestjs/fundamentals/modules-and-dependency-injection.md` — modules, providers and `forwardRef()` in general.
- `nestjs/best-practices.md` — `NB-3` and `NB-4`, the practices on cycles and barrel files that §4 and §5 apply.
- `nodejs/express-service/service-with-business-areas.md` — the same service on Express, with the `internal/` folder layout of §5.
- `js-runtime/barrel-files.md` — what barrel files cost in general.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — explicit and implicit transactions with TypeORM.
- `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md` — `Test.createTestingModule()`, Jest and Vitest.
- `software-design/architecture-styles/modular-monolith.md` — the six rules without NestJS.
- `go/packages-modules/service-with-internal-modules.md` and `rust/project-structure/structuring-a-service-with-many-modules.md` — the same structure in Go and in Rust.
