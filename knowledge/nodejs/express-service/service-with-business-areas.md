---
schema: knowledge-doc/v1
type: concept
topic: nodejs/express-service
status: verified
applies-to: ["Node.js 24.22.1 on Windows 11 x64 (type stripping, ES modules), lab of 2026-12-16", "TypeScript 7.0.2 (`module: nodenext`); TypeScript 6.0.3 for the lint parser", "Express 5.3.0, pg 8.23.1, zod 4.6.7", "ESLint 10.17.0 with typescript-eslint 8.76.0, dependency-cruiser 18.9.1, pnpm 12.21.0"]
derived-from: [nodejs/express-service/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nodejs, typescript, express, project-structure, modular-monolith, business-area, public-surface, composition-root, eslint, no-restricted-imports, dependency-cruiser, project-references, workspace-packages, import-cycle, dto, transaction, read-model]
ranked-sources: true
---

# One Express service, several business areas: the folder layout and the checks that keep it

## Summary
**TL;DR:** Put each business area (orders, inventory, payments) in its own folder under `src/`. The files directly in the folder are its public surface, `internal/` holds the rest, and no area imports another: an area declares an interface for what it needs and the program's entry file passes the implementation in. TypeScript and Node.js enforce none of this inside one package, so two lint-time checks do: ESLint's `no-restricted-imports` and dependency-cruiser. In the lab the unchecked version of the same tree compiled with a deep import and two import cycles, and ended with a stock level of -3; dependency-cruiser reported the deep import, the imports between areas and both cycles, and ESLint reported the imports and no cycle.
**Use this when:** a Node.js service has more than one business area and you must decide the folders, what may import what, and which tool refuses a wrong import; or a review asks whether workspace packages or TypeScript project references are needed for boundaries.
**Not this doc:** the six rules without Node.js → `software-design/architecture-styles/modular-monolith.md`; the day-one steps → `nodejs/express-service/starting-a-new-project.md`; HTTP (Hypertext Transfer Protocol), WebSocket and the client of the external API (application programming interface) → `nodejs/express-service/service-transports-and-integrations.md`; events → `nodejs/express-service/service-messaging-and-outbox.md`; environment variables → `nodejs/express-service/service-configuration.md`.

## Problem
Express does not prescribe a structure: its FAQ (frequently asked questions) page answers "How should I structure my application?" with "There is no definitive answer to this question" ✅[^express-faq]. TypeScript and Node.js give a file two visibility levels only, exported or not, and any file of a package can import any exported name of any other file by its path. A folder named `internal` is therefore a wish. The questions this doc settles are: which layout keeps a change to one business area inside one folder, what stops a file of `orders` from reaching into `inventory`, and what each available mechanism really refuses, and when (in the editor, at lint, at build, or only when the program runs).

A word first. In Node.js and TypeScript a **module** is one file with `import` or `export`; in NestJS a module is a class marked `@Module` that groups providers. Neither is the unit this doc is about, so the unit is called a **business area**: the code for one part of the business, such as orders.

## Mental model
**Analogy:** a food hall. Each stall (business area) has a counter (its public files) and a kitchen behind it (`internal/`). Customers and other stalls order at the counter; nobody walks into another stall's kitchen. The hall manager (the composition root: the entry file of a program) decides which supplier delivers to which stall. Nothing physical locks the kitchens, so an inspector walks through before opening time: that inspector is the lint step.

**Artifact:** the tree of the lab's service, one comment per entry.

```text
shop/
├── package.json              # one package: "type": "module", engines, scripts; exact versions
├── tsconfig.json             # type-check everything (src, tests); noEmit
├── tsconfig.build.json       # emit src/ to dist/, test files excluded
├── migrations/               # the one migration history of the one database (0001_products.sql ...)
├── src/
│   ├── kernel/kernel.ts      # shared kernel: three branded types (OrderId, Sku, Cents), no imports
│   ├── platform/             # technical code without a business rule; imports no business area
│   │   ├── config/           # env.ts (sections and the loader), secret.ts
│   │   ├── db/               # db.ts (Pool, Tx), migrate.ts, config.ts
│   │   ├── http/             # http.ts (JSON body, DTO parsing, the error middleware), config.ts
│   │   ├── ws/               # hub.ts (open WebSocket connections), config.ts
│   │   ├── outbox/outbox.ts  # record an event in a transaction; relay unsent rows
│   │   └── redis/            # bus.ts (stream publisher, consumer group reader), config.ts
│   ├── orders/               # a business area
│   │   ├── orders.ts         # public: createOrders(deps), the interfaces orders needs from others
│   │   ├── order.ts          # public: the business types Order and PlaceInput
│   │   ├── events.ts         # public: the event DTO this area publishes
│   │   ├── http.ts           # inbound HTTP adapter: router, request DTO, response DTO
│   │   ├── http.test.ts      # unit test beside the file it tests
│   │   ├── config.ts         # the ORDERS_ variables
│   │   └── internal/         # private: orders-repo.ts (SQL)
│   ├── inventory/            # inventory.ts (public), internal/ (stock-repo.ts, stock-rules.ts,
│   │                         #   stock-rules.test.ts: the test of a private function, beside it)
│   ├── payments/             # payments.ts (public), config.ts, internal/provider-client.ts
│   ├── queries/              # order-summary.ts: read models that join tables of several areas
│   └── programs/             # one folder per program; each main.ts is a composition root
│       ├── api/              # app.ts (createApp), app.test.ts, config.ts, main.ts
│       ├── worker/           # config.ts, main.ts: relay, consumer, scheduled job; no Express
│       └── migrate/main.ts   # admin command: apply migrations/
├── tests/
│   ├── integration/          # flows across areas against PostgreSQL (flow.test.ts, sales.test.ts)
│   └── support/              # test-db.ts (a schema per test file), fake-provider.ts
└── dist/                     # build output, not committed
```

The lab's copy of this tree has one more folder, `lab/` (the programs that drive the lab's scenarios), which its `tsconfig.json` also includes; a real service does not have it. In the comments of the tree, JSON is JavaScript Object Notation, SQL is Structured Query Language, and a DTO (data transfer object) is a type that only describes data on the wire, such as a request body.

## How it works
1. **Three layouts were run with the same business.** (a) Folders by technical layer (`handlers/`, `services/`, `repositories/`, `models/`): 5 of the 7 files mention stock, and the order service writes the stock repository directly; the program type-checks, an order of 5 is accepted with 2 in stock, and the stock ends at -3 ✅[^lab]. (b) One folder per business area with an `internal/` folder nobody checks: a file of `orders` imports `inventory/internal/stock-repo.ts`, type-checking passes, and the stock again ends at -3 ✅[^lab]. (c) The same folders with the two checks below: the deep import and the imports between areas are reported by both tools, ESLint with 5 errors and dependency-cruiser with 7, its two extra ones being the import cycles ✅[^lab].

2. **What each mechanism refuses, and when.** The same wrong imports were given to five mechanisms.

   | Mechanism | Deep import into another area's `internal/` | Area imports another area | Import cycle | When it speaks |
   |---|---|---|---|---|
   | TypeScript alone (one package) | accepted | accepted | accepted | never |
   | ESLint `no-restricted-imports` with `regex` patterns | reported | reported | not reported | lint (an editor that runs ESLint applies the same rule; not tried in the lab) |
   | dependency-cruiser `forbidden` rules | reported | reported | reported | lint |
   | TypeScript project references | accepted once the project is referenced | refused until it is listed under `references` (TS6307) | a reference cycle is refused (TS6202) | build (`tsc -b`) |
   | Workspace packages with an `exports` map | refused for a package specifier (TS2307, and `ERR_PACKAGE_PATH_NOT_EXPORTED` at run time); accepted for a relative path that leaves the package | refused unless declared in `dependencies` (TS2307, `ERR_MODULE_NOT_FOUND`) | pnpm prints a warning and installs | type-check, and again at run time |

   Every "accepted", "reported" and "refused" in the table is one run in the lab ✅[^lab]. A code such as TS6307 is the number of a TypeScript compiler error. `no-restricted-imports` matches the text of the import, "applies to static imports only, not dynamic ones", and takes regular expressions through its `regex` property ✅[^eslint-nri]. dependency-cruiser works on the resolved graph: a `forbidden` rule describes "dependencies that are not allowed", `circular` matches dependencies "that end up where you started", and a rule of severity `error` makes the default `err` reporter return a non-zero exit code ✅[^depcruise]; the lab's run with 7 errors ended with exit code 7 ✅[^lab]. A package with an `exports` field has "all subpaths of the package ... encapsulated" ✅[^node-packages]; importing from a referenced project loads its declaration output, which is why a reference cannot hide one file of a project from another ✅[^ts-refs][^lab].

3. **The chosen setup is one package and two checks.** ESLint carries the rule that matters most (no `../<other>/internal/` and no `../<other-area>/`) because an editor that runs ESLint can show it while typing (the lab ran ESLint from the command line only); dependency-cruiser repeats the rules on the resolved graph and adds two that the core rule `no-restricted-imports` cannot express: no cycle, and "the worker's entry file reaches neither `express` nor `ws`, directly or through anything it imports" ✅[^lab]. Workspace packages give the strongest refusal, and they cost a `package.json`, a `tsconfig.json` and an install step per area; the relative-path escape shows they still need the lint rule ✅[^lab]. Express leaves the folder structure to the application (the FAQ quoted in Problem), so the boundary has to come from these tools.

4. **The public surface is a set of files, not a barrel.** Other code imports `orders/orders.ts` or `orders/order.ts` by name; there is no `index.ts` that re-exports the folder (the reasons are in `js-runtime/barrel-files.md`). A new file placed directly in the area's folder is public; a new file in `internal/` is private. `nestjs/project-structure/service-with-business-area-modules.md` §5 compares this layout, run on a NestJS service, with an `index.ts` per area, an explicit list of public files and a naming pattern, including what each does when a helper is saved directly in the area folder by mistake. Test files follow the same rule, and step 9 says where each kind goes.

5. **Areas meet only in a composition root.** `orders.ts` declares `StockTaker`, `Authorizer`, `EventRecorder` and `Broadcaster`, each with one method, and imports no other area. `programs/api/main.ts` builds inventory, payments and the WebSocket hub and passes them to `createOrders`. TypeScript's types are structural, so the inventory object fits `StockTaker` without naming it; passing an object without `take` is error TS2741 ✅[^lab]. The check exists only at compile time: a wrong object forced through a cast starts normally, and the first order fails with `TypeError: deps.stock.take is not a function` ✅[^lab]. The dependency graph of the lab's service shows the result: of the service's own folders, `orders` imports only `kernel` and `platform`; no business area imports another; `programs/api` is the only folder that imports more than one area (orders, inventory and payments), and `programs/worker` imports one (inventory) ✅[^lab].

6. **Import cycles: Node.js runs some and crashes on others.** Two ECMAScript modules (ES modules: files that use `import` and `export`) that import each other load without error when each uses the other's names only inside functions that run later. When one reads the other's `const` while the modules are still loading, Node.js 24.22.1 throws `ReferenceError: Cannot access 'BASE_PRICE' before initialization` ✅[^lab]. TypeScript 7.0.2 accepts both. dependency-cruiser's `no-circular` rule reports both; it also found a cycle between two files of the orders area in the first version of the lab's own service, which was removed by moving two types to a file of their own ✅[^lab].

7. **The remaining rules, each with its failure.** A shared kernel of three branded types: passing an order id where a SKU (stock keeping unit) is expected is TS2345, although both are plain values at run time ✅[^lab]. A transaction is an explicit value of type `Tx` that only `pool.inTx` creates: the coordinating function (`place` in `orders.ts`) opens it and passes it to every write, so passing the pool where a transaction is required is TS2345; the alternative that keeps it in an `AsyncLocalStorage` let a write escape the transaction in both of the two slips tried (details in the deep dive) ✅[^lab]. A read across areas is a read model (a query written for one screen): one SQL `JOIN` in `queries/`, 1 statement for 5 rows, against 6 statements when the same rows are assembled through two public surfaces ✅[^lab]. Request and response DTOs (data transfer objects) are in `service-transports-and-integrations.md`.

8. **Build and package settings.** The package is an ES module package (`"type": "module"`), and source files import each other with the `.ts` extension: Node.js requires a file extension for relative `import` specifiers ✅[^node-esm], runs `.ts` files itself by stripping types (stable since 24.12.0), and ignores `tsconfig.json` ✅[^node-ts]. `rewriteRelativeImportExtensions` turns `./app.ts` into `./app.js` in `dist/` ✅[^lab]. Under `module: nodenext` the same two source files are emitted with `import` when the nearest `package.json` has `"type": "module"` and with `require` when it does not ✅[^ts-modules][^lab]; in the lab the second case compiled only with `verbatimModuleSyntax` off, and with it on the compiler refused both files (TS1287, TS1295) ✅[^lab]. A `paths` alias compiled and then failed at run time with `ERR_MODULE_NOT_FOUND`, because `paths` "does not change the import path in the code emitted by TypeScript" ✅[^ts-modules][^lab]; a `#` entry in the `imports` field of `package.json` (a subpath import: an alias that Node.js itself resolves) worked from `dist/` ✅[^lab]. Run from source, the same import reached the `.ts` file only because the lab's entry has a second target, `"source": "./src/*.ts"`, and Node.js was started with `--conditions=source`; without the flag it resolved to `dist/`, and failed with `ERR_MODULE_NOT_FOUND` once `dist/` was removed ✅[^lab] (see `js-runtime/subpath-imports.md`).

9. **Where the tests go, and how they stay out of the build.** Each kind of test file has one place:

   | Kind | Place | Why there |
   |---|---|---|
   | Unit test of one file | beside that file, as `<name>.test.ts` (`orders/http.test.ts`, `programs/api/app.test.ts`) | The test changes with the file, and its relative import of a neighbour needs no exception in the boundary rules |
   | Unit test of a private function | beside it, inside `internal/` (`inventory/internal/stock-rules.test.ts`) | The function stays private: the test is a file of the same area, so both checks accept its import |
   | Integration test: a flow through several areas against PostgreSQL | `tests/integration/` (`flow.test.ts`, `sales.test.ts`), outside every area folder | It needs several areas at once, so it belongs to none of them; it imports their public files only |
   | Test helpers: the test database, the fake payment provider | `tests/support/` (`test-db.ts`, `fake-provider.ts`) | Shared by the integration tests; nothing under `src/` imports them |

   In the lab `inventory/internal/stock-rules.test.ts` passed both checks, while a test in another folder that imports `internal/` was reported by both ✅[^lab]. The 6 unit tests in 3 files ran from source with `node --test "src/**/*.test.ts"`, with no build and no database; the 3 integration tests in 2 files ran in parallel, each file in a PostgreSQL schema of its own that `test-db.ts` creates ✅[^lab]. Tests are kept out of the build by the build configuration, not by a folder: `tsconfig.build.json` includes only `src` and excludes `src/**/*.test.ts`, so `tests/` is never compiled and the test files beside the code are skipped. The build had 32 files and 0 test files; the same build with an empty `exclude` had 35 files, 3 of them tests ✅[^lab]. `tsconfig.json`, which type-checks and emits nothing, includes `src` and `tests`, so a test that no longer compiles is still reported.

## Worked example
One wrong line in the unchecked tree, `alt/convention/src/orders/rush-order.ts` (lab of 2026-12-16):

```ts
import { getStock, setStock } from '../inventory/internal/stock-repo.ts';
```

```text
$ tsc -p alt/convention
[exit 0]
$ node alt/convention/src/main.ts
place(pen, 5): refused (out of stock); pen in stock = 2
placeRush(pen, 5): accepted; pen in stock = -3

$ eslint alt/convention
alt/convention/src/orders/rush-order.ts
  2:1  error  '../inventory/internal/stock-repo.ts' import is restricted from being used by a pattern.
              internal/ is private to its business area: import a public file of the area
✖ 5 problems (5 errors, 0 warnings)

$ depcruise alt/convention/src alt/convention/tests
  error no-circular: alt/convention/src/pricing/pricing.ts → alt/convention/src/promotions/promotions.ts → alt/convention/src/pricing/pricing.ts
  error internal-is-private: alt/convention/src/orders/rush-order.ts → alt/convention/src/inventory/internal/stock-repo.ts
x 7 dependency violations (7 errors, 0 warnings). 11 modules, 13 dependencies cruised.

$ depcruise shop/src shop/tests          # the service
✔ no dependency violations found (52 modules, 121 dependencies cruised)
```

The compiler accepted the line, the program sold stock it did not have, and each lint tool named the file ✅[^lab]. The output is shortened: ESLint's other four findings and dependency-cruiser's other five are in the lab file.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The lint tooling and TypeScript 7 | ESLint with typescript-eslint 8.76.0 stops with "typescript-eslint does not support TS 7.0." when the only TypeScript installed is 7.0.2 ✅[^lab] | Its supported range is `>=4.8.4 <6.1.0` ✅[^tseslint]; the lab installs TypeScript 6.0.3 beside the lint tools and compiles with 7.0.2 |
| A relative import that leaves a workspace package | `tsc` and Node.js both accept `../../inventory/src/internal/stock-repo.ts`; the stock went to -3 ✅[^lab] | The `exports` map is consulted for package specifiers only ✅[^node-packages] |
| A project that is referenced | Any file of it can be imported, private or not ✅[^lab] | An import from a referenced project loads that project's declaration files ✅[^ts-refs]; a reference has no notion of a private file |
| A dynamic `import()` of a private file | ESLint's rule does not see it ✅[^eslint-nri] | The rule covers static `import` and re-export statements |
| An import cycle between two workspace packages | pnpm 12.21.0 prints "There are cyclic workspace dependencies" and installs; the program then fails like any eager cycle ✅[^lab] | The package manager links folders; it does not order module evaluation |
| A cycle in which one direction is `import type` | In a two-file example that Node.js ran without error, dependency-cruiser reported the cycle with its option `tsPreCompilationDeps` on (the lab's setting) and reported nothing with the option off ✅[^lab] | Node.js strips type-only imports ✅[^node-ts], so such a cycle cannot fail while loading; it is still coupling |
| An extensionless relative import | TS2835 under `nodenext`, and `ERR_MODULE_NOT_FOUND` when run ✅[^lab] | Relative `import` specifiers need the extension ✅[^node-esm] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| One package, area folders, ESLint and dependency-cruiser (chosen) | One `package.json`, one build, one lockfile; boundaries enforced by the lint step in CI (continuous integration) and visible in an editor that runs ESLint | The boundary exists only where lint runs; two rule files to keep in step with the folders |
| Workspace package per area with `exports` | The compiler and Node.js both refuse a deep package import and an undeclared dependency | A `package.json` and `tsconfig.json` per area, an install step after every new dependency edge, and a relative path still escapes |
| TypeScript project references | Incremental builds; an undeclared dependency between projects is a build error | No private files inside a project; every project needs `composite` and its own output folder |
| Layer folders | Familiar from tutorials | Every feature touches every folder; nothing separates the areas |

## Takeaways
- A business area is a folder; its public surface is the files directly in it; `internal/` is private only because a lint rule says so.
- Run both checks in CI: ESLint for the import text, dependency-cruiser for the resolved graph, cycles and "the worker reaches no Express".
- Areas never import each other. The consumer declares a one-method interface and the composition root passes the implementation.
- A cast at the composition root removes the only check the wiring has; the failure then waits for the first request.
- Use relative imports with `.ts` extensions and `"type": "module"`; avoid `paths` aliases.
- Put a unit test beside the file it tests (inside `internal/` for a private function), flows across areas in `tests/integration/`, helpers in `tests/support/`; keep all of them out of `dist/` with the `include` and `exclude` of the build configuration.

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/nodejs/express-service-structure-2026-12-16/` — lab run of 2026-12-16 on Node.js 24.22.1 (Windows 11 x64), one run per claim: `out/s1-layout.txt` (the three layouts, the five mechanisms, cycles, the service's graph, TypeScript 7 with typescript-eslint), `out/s2-rules.txt` (compile errors of the variants, the wiring cast, the transaction and read-model runs), `out/s7-tests-build.txt` (unit and integration test runs, build output, module kinds, aliases), `out/review-rerun-aliases.txt` (the `#` import with and without `--conditions=source`), `out/review-rerun-type-cycle.txt` (a cycle with one type-only direction), `out/note-first-depcruise-run.txt` (the cycle found in the service). [^lab]
- [Express FAQ](https://expressjs.com/en/starter/faq.html) — Express project, living. Rank 1. Backs: no prescribed application structure. [^express-faq]
- [Modules: Packages](https://nodejs.org/docs/latest-v24.x/api/packages.html) — Node.js project, v24. Rank 1. Backs: `exports` encapsulates subpaths. [^node-packages]
- [Modules: ECMAScript modules](https://nodejs.org/docs/latest-v24.x/api/esm.html) — Node.js project, v24. Rank 1. Backs: mandatory file extensions. [^node-esm]
- [Modules: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html) — Node.js project, v24. Rank 1. Backs: type stripping is stable, `tsconfig.json` is ignored. [^node-ts]
- [Project References](https://www.typescriptlang.org/docs/handbook/project-references.html) — Microsoft, living. Rank 1. Backs: a referenced project is consumed through its declaration files. [^ts-refs]
- [Modules - Reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html) — Microsoft, living. Rank 1. Backs: `paths` does not change emitted code; module format follows `"type"`. [^ts-modules]
- [no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports) — ESLint project, living. Rank 1. Backs: `regex` patterns, static imports only. [^eslint-nri]
- [Dependency Versions](https://typescript-eslint.io/users/dependency-versions/) — typescript-eslint project, living. Rank 1. Backs: the supported TypeScript range. [^tseslint]
- [dependency-cruiser rules reference](https://github.com/sverweij/dependency-cruiser/blob/v18.9.1/doc/rules-reference.md) — dependency-cruiser authors, v18.9.1. Rank 1. Backs: `forbidden`, `circular`, severity and exit code. [^depcruise]
- `knowledge/nodejs/express-service/service-structure-deep-dive.md` — the decision notebook this doc was distilled from.

## Related
- `software-design/architecture-styles/modular-monolith.md` — the six rules without Node.js.
- `nodejs/express-service/service-structure-deep-dive.md` — every option the lab tried, and one order followed through the folders.
- `nodejs/express-service/starting-a-new-project.md` — the same layout as day-one steps.
- `go/packages-modules/service-with-internal-modules.md` and `rust/project-structure/structuring-a-service-with-many-modules.md` — the same rules where the compiler enforces `internal` and privacy.
- `software-design/architecture-styles/vertical-slice-architecture.md` — a tested `eslint-plugin-boundaries` configuration for the same kind of rule.
- `js-runtime/barrel-files.md` — why the public surface is not an `index.ts`.
- `js-runtime/eslint-custom-rules.md` — writing a rule of your own when patterns are not enough.
- `js-runtime/subpath-imports.md` and `js-runtime/node-type-stripping.md` — `#` imports and running `.ts` files.
- `javascript/modules/es-modules.md` — how ES modules load and why a cycle can read an uninitialised binding.
- `software-design/oop/dependency-injection.md` — composition-root shapes.
