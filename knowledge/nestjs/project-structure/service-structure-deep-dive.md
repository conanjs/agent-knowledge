---
schema: deep-dive/v1
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3 on Express, Node.js 24.22.1 on Windows 11 x64, TypeScript 6.0.3 compiled to CommonJS, lab of 2026-12-16", "PostgreSQL 17.12 through @nestjs/typeorm 12.0.3 and TypeORM 1.1.4; Redis 8.12.0 through ioredis 6.2.0; ws 8.23.2", "@nestjs/config 12.1.1, zod 4.6.7, Nest CLI 12.0.15, eslint-plugin-boundaries 7.4.5, dependency-cruiser 18.9.1, Vitest 5.1.2, pnpm 12.21.0", "the public files of an area: a second lab of 2026-12-16 with the same versions, five layouts; the fifth, workspace packages, without eslint-plugin-boundaries", "docs.nestjs.com read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: nestjs/project-structure/service-with-business-area-modules.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/starting-a-new-project.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-transports-and-integrations.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-messaging-and-outbox.md, on: 2026-12-16 }
  - { path: nestjs/project-structure/service-configuration.md, on: 2026-12-16 }
tags: [nestjs, project-structure, modular-monolith, decision-record, feature-modules, ports, composition-root, barrel-files, public-surface, workspace-packages, package-exports, project-references, nest-cli, monorepo, dto, websocket, outbox, worker, configuration, testing]
ranked-sources: true
---

# Structuring a NestJS service with several business areas: the decisions and their evidence

## Summary
**TL;DR:** The layout `src/<program root files>` + `src/areas/<business area>` + `src/kernel` + `src/platform/<technical part>` + `src/queries` + `src/migrations`, in one package built in the Nest CLI's standard mode, is what was left after each simpler layout failed a test in a lab: folders by layer let the orders service write stock below zero, area modules by convention let another module register the area's entity and do the same, and area modules that import each other did not start. Nest's module system enforces who may inject what; it does not enforce who may import which file, so the boundary needs a lint rule or a dependency checker, and a dependency between areas needs a port bound in the root module ✅[^lab]. Which files of an area are public was then tried four ways on the same service; the three tools refused the same violations in each, and a list that the rule files read replaced the `index.ts` per area of the first lab ✅[^lab-surface]. A fifth layout, each area a workspace package with an `exports` map, was then built and started with the real service: the compiler and Node.js themselves refused the import violations that name a package, a relative path into a neighbour's `dist/` folder still passed both, as did an area that had declared another area, and the layout cost a `package.json` and a `tsconfig.json` per area and a build in dependency order ✅[^lab-surface].
**Use this when:** you must decide, or explain, where a piece of a NestJS service goes (a controller, a DTO (data transfer object), an entity, a gateway, a client of an external API, a consumer, a setting, a test) or review a layout and want the reason behind each folder.
**Depth:** the path from the generated project to the final layout, with every rejected option and what it cost in the lab; what each tool refuses; four ways to declare the public files of an area, probe by probe, and a fifth that makes each area a package; which lint tools can tell public files from private ones without a hand-kept list; one order followed through every folder and both programs; a "where does it go" table; the invariants; what the lab corrected in common beliefs; what was not tested.

## 1. Mental model

### 1.1 Words first
- **Business area**: a part of the service that owns its rules and its tables (orders, inventory, payments). The unit this whole doc is about.
- **Module**: a Nest module, a class with `@Module()`. A file is called a file here, never a module.
- **Public surface**: what the rest of the program may use of an area. Here: the files `area-public-files.json` lists for the area, about three or four of them. In the main lab it was what `areas/<area>/index.ts` re-exported (§2.5).
- **Port**: an abstract class an area declares for something it needs from outside. **Adapter**: the class that serves a port, or that connects a transport (HTTP, WebSocket, a message) to an area.
- **Composition root**: the one place that knows every concrete class and wires them. Here: a program's root module.
- **Program**: one process started from one entry file. The lab has three: the API, the worker, the migration command.
- **Main lab** and **second lab**: the two labs behind this doc. The main lab (`[^lab]`) built the service with an `index.ts` in every area. The second lab (`[^lab-surface]`) copied that service into four layouts that differ only in how an area declares its public files, and later the same day into a fifth, in which each area is a package.
- **Workspace package**: a folder with its own `package.json` that the package manager links into the `node_modules` of the other folders that declare it, as if it had been installed. Think of a department that moved into its own building: visitors now come through its front door. Here: `packages/orders`, named `@shop/orders`. **`exports` map**: the field of `package.json` that lists the paths other packages may import, the list of doors of that building; here `"./orders.module"` pointing at `./dist/orders.module.js`. **Project reference**: an entry in a `tsconfig.json` that names another `tsconfig.json` to be built first and read through its declaration files (`.d.ts`, the compiler's summary of what a file exports).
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
| 5 | Each area a workspace package with an `exports` map | A probe of plain files: undeclared and deep imports refused by the type checker and by Node.js ✅[^lab]. The whole service: the same, with 7 unit tests and a start on PostgreSQL; a relative path into a neighbour's `dist/` passed both ✅[^lab-surface] | Stronger for imports by package name; kept for when areas need separate builds or owners, or the boundary must hold without a lint step (§6.5) |
| 6 | Nest CLI monorepo mode, areas as `libs/` | A file outside the library's `index.ts` was importable through the generated alias and the build passed ✅[^lab] | Does not add a boundary by itself |

### 2.3 What enforces what
| Rule | TypeScript | Nest at start | ESLint rule | dependency-cruiser | Node.js at run time |
|---|---|---|---|---|---|
| Only exported providers are injected | no | yes ✅[^lab][^docs-modules] | no | no | no |
| No import of another area's files | no ✅[^lab] | no ✅[^lab] | yes ✅[^lab] | yes ✅[^lab] | only across packages with `exports`, and only for imports by package name ✅[^lab][^lab-surface][^node-packages] |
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
| E. Workspace packages | The `exports` map of the area's `package.json` names it | The `package.json` of each area package |

Four questions were asked of each, in this order of weight:

1. Do the tools refuse the same violations? If one layout cannot be enforced, the rest does not matter.
2. What does the official documentation of NestJS, TypeScript, Node.js and the two tools say about it?
3. When the author of a new file forgets something, does a tool refuse (the layout fails closed) or does a private file become importable in silence (it fails open)?
4. What must be edited for a new private file, a new public file and a new area?

The answers for A to D are in §3.7 (how each layout is written as rules), §4.3 (the probes and their output) and §6.4 (the decision). Option E changes who answers question 1: the compiler and Node.js, with the lint tools left for what those two do not see. It is in §3.8 (how it is put together), §4.4 (its probes) and §6.5 (where it sits). §3.9 and §6.6 take up a question that B raises: whether a ready-made lint rule gives the same protection without a list kept by hand. The comparison table and the recommendation live in `nestjs/project-structure/service-with-business-area-modules.md` §5.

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

### 3.8 How option E is put together
`shop/e-packages/` is the service of option B cut into seven packages of one pnpm workspace ✅[^lab-surface]:

```
package.json, pnpm-workspace.yaml, pnpm-lock.yaml   the workspace: packages/*
tsconfig.base.json, tsconfig.json                   shared compiler options; one reference per package
eslint.config.mjs, .dependency-cruiser.cjs          what the compiler does not see (below)
packages/
  kernel/     @shop/kernel     exports "."                       depends on nothing
  platform/   @shop/platform   exports "./config" … "./ws" (7)   depends on kernel
  orders/     @shop/orders     exports its 4 public files        depends on kernel, platform
  inventory/  @shop/inventory  exports its 3 public files        depends on kernel, platform
  payments/   @shop/payments   exports its 3 public files        depends on kernel, platform
  queries/    @shop/queries    exports "./order-summaries"       depends on no workspace package
  app/        @shop/app        no exports: main.ts, api.module.ts, worker.ts, worker.module.ts, migrate.ts, migrations/, test/
```

Four mechanisms carry the boundary, and each has an official description:

- **pnpm links only what is declared.** A dependency written `"@shop/kernel": "workspace:*"` is resolved to the local package and to nothing else ✅[^pnpm-workspaces], and a package's `node_modules` holds links to the packages its `package.json` declares, so that only those are reachable from it ✅[^pnpm-structure]. An area that does not declare another area has no path to it by name. That holds for what the package's own `node_modules` contains. Node.js, and the compiler with it, go on to the `node_modules` folders of the parent directories ✅[^node-modules], so a package also reaches whatever the workspace root declares: in a review re-run the `kernel` package imported `typescript`, a devDependency of the root only, and `tsc -b` and `node` accepted it; the lab's three spec files import `vitest` the same way (§4.4).
- **Node.js reads `exports`.** When the field is defined, "all subpaths of the package are encapsulated and no longer available to importers" ✅[^node-packages]. The same page says it "is not a strong encapsulation", since a file required by its absolute path still loads ✅[^node-packages]; §4.4 shows the same for a relative path.
- **TypeScript reads `exports` too**, when `moduleResolution` is `node16`, `nodenext` or `bundler`; a subpath that the map does not list does not resolve ✅[^ts-exports]. The lab compiles with `nodenext`.
- **Project references order the build.** `tsc -b` finds the referenced projects, builds those that are out of date in the right order, and an import from a referenced project loads its declaration file ✅[^ts-refs]. Each package's `tsconfig.json` references the workspace packages its `package.json` declares; the two lists have to be kept the same by hand.

The choices the lab made, with what was tried against them ✅[^lab-surface]:

| Choice | Why, and what the other way did |
|---|---|
| `exports` points at built files: `"./orders.module"` has a `types` entry `./dist/orders.module.d.ts` and a `default` entry `./dist/orders.module.js` | With `./src/orders.module.ts` in its place, `tsc -b` passed (it read the referenced project's declarations) and Vitest passed, but `node` stopped with `SyntaxError: Invalid or unexpected token` at `@Module({})`: Node.js runs the file it is given, and a decorator needs the compiler |
| `kernel`, `platform` and `queries` are packages too | A folder left outside every package can be reached from a package only by a relative path that leaves it, and that is the path §4.4 shows open. `platform` is one package with seven entries, because its folders import each other |
| The area packages have no `index.ts`; each `exports` entry is one file | The NestJS advice against barrels for module and provider classes (§6.1) applies to a package entry as it does to a folder entry. `kernel`, each `platform` folder and `queries` keep the `index.ts` they had |
| The framework packages are `dependencies` of every package that imports them, at one exact version | pnpm then linked every package to one folder per framework package (§4.4). `peerDependencies` in the workspace packages was not run |
| `migrations/` and the end-to-end tests are in the `app` package | One history that `migrate.ts` imports; tests that start the whole program |
| A lockfile of its own, written by `pnpm install --offline` | Seven new importers change a lockfile. Every package in it is at a version of the main lab's lockfile; `@types/node` needed an `overrides` entry for that, because `@types/ws` asks for any version |

What the Nest CLI's own answer to shared code is, and how it differs. In monorepo mode `nest generate library` creates `libs/<name>/src/index.ts` and two `paths` entries in the root `tsconfig.json`, `@app/<name>` and `@app/<name>/*` ✅[^docs-libraries]. A library there is not a package: it has no `package.json`, no `exports` and no `node_modules` of its own, the alias is resolved by the compiler and the bundler only, and the second entry maps every file of the library, which is why the main lab's deep import built ✅[^lab]. The same page says that standard-mode projects get similar functionality through npm packages ✅[^docs-libraries]; option E is that route, with the packages kept in one repository.

### 3.9 What a lint rule needs in order to know a public file
Option B's list is kept by hand. Whether a ready-made rule can do without one comes down to what each tool reads as the mark of a public file. The table is from each tool's own documentation; the three tools in the lab's lockfile were also run, in §4.3 and §4.4.

| Tool and rule | What it can express | The marker it reads | In the lockfile, run here |
|---|---|---|---|
| eslint-plugin-boundaries 7.4.5, `boundaries/dependencies` | Policies between element types; inside the target element a file is selected by a pattern on its path there (`fileInternalPath`), and values captured from the folder path (`{{ from.element.captured.area }}`) tie a policy to one area ✅[^boundaries-deps] | A pattern (C: suffixes; D: `internal/**`), an entry file (A), or a list turned into policies (B) | Yes; run for A to D |
| The same plugin, `boundaries/entry-point` | Files that are not entry points cannot be imported from other elements; the entry points are the same kind of pattern. Deprecated in favour of `boundaries/dependencies` ✅[^boundaries-entry] | A pattern | Yes; not run (deprecated) |
| The same plugin, `boundaries/no-private` | An element nested under another element is private to its parent. It is about elements, not about files of one element, and is deprecated ✅[^boundaries-private] | A nested folder that is declared as an element | Yes; not run (deprecated) |
| dependency-cruiser 18.9.1, a `forbidden` rule | Regular expressions on the resolved paths of both ends; a group matched in `from` can be used as `$1` in `to` ✅[^depcruise-rules] | A pattern, or a list joined into one expression (B) | Yes; run for A to E |
| ESLint core, `no-restricted-imports` | `patterns` with `group` (gitignore-style) or `regex` on the import path, static imports only ✅[^eslint-nri] | A pattern on the text of the path, repeated per folder, with the area names spelled out | Yes; run for A to E |
| eslint-plugin-import, `import/no-internal-modules` (eslint-plugin-import-x has the same rule) | "Use this rule to prevent importing the submodules of other modules": in its example `./app/index` and `./reducer/user` are refused and `../app` is accepted; `allow` and `forbid` take glob patterns ✅[^import-internal] | The folder's entry by default (A); globs to open more (C) | No; documentation only |
| eslint-plugin-import, `import/no-restricted-paths` (also in import-x) | Zones: files under `target` may not import from `from`, with `except` ✅[^import-paths] | Folders and globs; one zone per area for "not another area" | No; documentation only |
| Nx, `@nx/enforce-module-boundaries` | Tags on projects and constraints such as "a project tagged X depends only on projects tagged Y"; a project is imported by its name, not by a relative path ✅[^nx-boundaries][^nx-rule] | A project and its tags: no marker for single files | No; documentation only |
| eslint-plugin-project-structure, `project-structure/independent-modules` | Modules given by patterns, each with the patterns it may import from; micromatch throughout ✅[^project-structure] | A pattern | No; documentation only |
| Sheriff | A barrel module has an `index.ts` in its root folder and is found without configuration. A barrel-less module has a subfolder `internal` whose files other modules cannot access; that mode is off by default (`enableBarrelLess`), the folder name is the option `encapsulationPattern`, and such modules are defined in `sheriff.config.ts` ✅[^sheriff][^sheriff-config] | An entry file (A), or the `internal/` folder (D) | No; documentation only |
| The NestJS docs | The Modules, Circular dependency, Workspaces and Libraries pages recommend no boundary tool; they say a module's exported providers are its public interface, warn against barrel files, and give a library its `index.ts` ✅[^docs-modules][^docs-circular][^docs-monorepo][^docs-libraries] | None | Read only |

Three of the four kinds of marker in that table need no list: the entry file, the pattern on a name or a folder, and the project. The fourth is the list. So "the protection of B without the list" exists only as one of the other options: A (`import/no-internal-modules`, Sheriff's barrel modules), C (a suffix pattern in any pattern-based rule), D (Sheriff's barrel-less modules, `internal/**` in any pattern-based rule) or E (packages, which is also the unit Nx works on). Nothing in the installed tools offered a list-free rule that had not been run already as C or D, so no new run was made for this question. §6.6 draws the conclusion.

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

### 4.4 Option E, probe by probe
The tools are not those of §4.3. Each result below has four exit codes in this order: `tsc -b` from the workspace root; `node`, one `require()` of the import path from the `dist/` folder of the importing package; ESLint core with one `no-restricted-imports` pattern (no relative path into a neighbour's `src/` or `dist/`); dependency-cruiser with three rules (no cycle, an area does not import another area, no path into a neighbour's `src/`). So "2, 1, 0, 0" reads: `tsc -b` refused, `node` refused, ESLint accepted, dependency-cruiser accepted. 0 means the tool accepted the tree, and any other number is a refusal: in the output on disk `tsc -b` exited 2 on most refusals, 1 on two (the pattern probe and the new area before its install) and 4 on the package cycle, and nothing below rests on which of these it was. One run per probe ✅[^lab-surface].

**Imports by package name.** The eight violations of §4.3, written with package names (two of them as excerpts of the output):

```
### V1 an area imports another area's private file
+ packages/orders/src/v1-deep-import.ts
    import { InventoryStore } from '@shop/inventory/inventory.store';
tsc -b                    : exit 2 packages/orders/src/v1-deep-import.ts(1,32): error TS2307: Cannot find module '@shop/inventory/inventory.store' or its corresponding type declarations.
node require()            : exit 1 Error: Cannot find module '@shop/inventory/inventory.store' code: 'MODULE_NOT_FOUND',
eslint no-restricted-imp. : exit 0
dependency-cruiser        : exit 0 ✔ no dependency violations found (117 modules, 244 dependencies cruised)

### V6 the app package (which declares @shop/inventory) imports an area's private file
tsc -b                    : exit 2 packages/app/src/v6-root-deep.ts(1,32): error TS2307: Cannot find module '@shop/inventory/inventory.store' or its corresponding type declarations.
node require()            : exit 1 Error [ERR_PACKAGE_PATH_NOT_EXPORTED]: Package subpath './inventory.store' is not defined by "exports" code: 'ERR_PACKAGE_PATH_NOT_EXPORTED'
```

| Probe | `tsc -b`, `node`, ESLint, dependency-cruiser |
|---|---|
| The clean service | 0, not run, 0, 0 |
| An area, `kernel`, `platform` or `queries` imports an area package it does not declare: a private file, a public entry, a type of an entity (6 probes) | 2, 1, 0, 0 each: TS2307, `MODULE_NOT_FOUND` |
| The `app` package, which declares the area, imports a file outside its `exports`, from `src/` and from `test/` (2 probes) | 2, 1, 0, 0 each: TS2307, `ERR_PACKAGE_PATH_NOT_EXPORTED` |
| The `app` package names `@shop/inventory/dist/inventory.store` | 2, 1, 0, 0 |
| `kernel` imports `zod`, an outside package it does not declare | 2, 1, 0, 0 |
| Two files of one package import each other | 0, 0, 0, 1 |

The two lint tools exit 0 on the first five rows because their rules are about other things, and the compiler has already refused.

**Paths that go around the package name.**

| Probe | Result |
|---|---|
| An area imports `'../../inventory/src/inventory.store'` (it does not declare inventory) | 2, 0, 1, 2. TS6059: the file is not under the importing package's `rootDir`. `tsc` still wrote `inventory.store.js`, `stock.entity.js` and their `.d.ts` files beside inventory's sources, so the `require()` that followed ran |
| The `app` package imports the same path (it declares and references inventory) | 0, 1, 1, 1. `tsc` accepted the import of a source file of a referenced project; `node` found no `.js` under `src/` |
| The `app` package imports `'../../inventory/dist/inventory.store'` | 0, 0, 1, 0 |
| An area that does not declare inventory imports that `dist/` path | 0, 0, 1, 1 (dependency-cruiser by "an area does not import another area") |

The last two rows are the hole. A compiled file in a neighbour's `dist/` folder is an ordinary `.js` file with a `.d.ts` beside it, and a relative path to it is resolved as a file path: neither `package.json` is consulted. `rootDir` refused the `src/` path only in a package that does not reference the neighbour, and "rootDir does not affect which files become part of the compilation" ✅[^ts-rootdir], which fits what the first row shows: the neighbour's files were compiled and written all the same. The ESLint pattern refused all four; dependency-cruiser sees the resolved file, which for a `dist/` path is the same file an import by name resolves to, so it could not refuse the third row.

**An area declares another area.** After `"@shop/inventory": "workspace:*"` in `packages/orders/package.json`, a reference in its `tsconfig.json` and an install:

```
tsc -b                    : exit 0
node require()            : exit 0
eslint no-restricted-imp. : exit 0
dependency-cruiser        : exit 1  error area-not-to-other-area: packages/orders/src/d1-declared.ts → packages/inventory/dist/inventory.service.js
```

The private file of inventory stayed refused (2, 1, 0, 0). When inventory declared orders as well (an excerpt):

```
$ pnpm install --offline
[WARN] There are cyclic workspace dependencies: <lab>/shop/e-packages/packages/inventory, <lab>/shop/e-packages/packages/orders
[exit 0]
$ tsc -b
error TS6202: Project references may not form a circular graph. Cycle detected: <lab>/shop/e-packages/tsconfig.json
[exit 4]
$ pnpm -r run build
Error: ERR_PNPM_TASK_CYCLE
[exit 1]
```

pnpm documents the warning and a setting, `disallowWorkspaceCycles`, that makes the install fail; it is off by default ✅[^pnpm-workspaces]. The setting was not run.

**The area's own entry, and new files.**

| Probe | Result |
|---|---|
| `orders.controller.ts` imports `./index` | 2, 1, 0, 0: there is no such file |
| A file of the orders package imports `@shop/orders/orders.service`, its own package by name | 0, 0, 0, 0. Node.js lets a package import itself by name, through its own `exports` only ✅[^node-packages]; with a private file of the package: 2, 1, 0, 0 |
| A new private file `pricing.ts`, imported by the `app` package | 2, 1, 0, 0 |
| A new file `orders.events.ts` meant to be public, nothing else edited | 2, 1, 0, 0 |
| The same after one entry in the `exports` of `packages/orders/package.json`, with no install | 0, 0, 0, 0 |
| The `exports` map names `./orders.events` and the file is gone | 0, 0, 0, 0: no tool reports the entry |
| A helper is then created as `orders.events.ts` and imported by the `app` package | 0, 0, 0, 0: public with no edit made at that time, the slip S4 of option B |
| A second name exported from `orders.config.ts` | 0, 0, 0, 0: the surface is per entry file |
| `exports` of the payments package as a pattern: `"./provider/*"` is `null`, and `"./*"` points at `./dist/*.js` and `./dist/*.d.ts` | The clean service 0, 0, 0, 0; a file under `provider/` 1, 1, 0, 0; a new helper directly in `src/` 0, 0, 0, 0: public by its place, the slip of option D |

**A new area, `@shop/shipping`.** Its four files (`package.json`, `tsconfig.json`, a module, a service) and an import in the `app` package gave 2, 1, 0, 0. Three edits follow: the dependency in `packages/app/package.json`, the reference in `packages/app/tsconfig.json`, the reference in the root `tsconfig.json`. Then:

```
$ pnpm install --frozen-lockfile --offline
Error: ERR_PNPM_OUTDATED_LOCKFILE
[exit 1]
$ pnpm install --offline
[exit 0]
pnpm-lock.yaml: 18 lines added, 0 removed
tsc -b                    : exit 0
node require()            : exit 0
```

An existing area that then imported `@shop/shipping` without declaring it was refused (2, 1, 0, 0), with no rule file edited: no file of this layout spells out the names of the areas except dependency-cruiser's rule "an area does not import another area", which was not extended to the new name in this probe.

**Building.** Every time is one wall-clock observation on one machine, not a benchmark ✅[^lab-surface].

| What | Option E | Option B, one package |
|---|---|---|
| Configuration | 8 `package.json` and 13 `tsconfig*.json` (a base, a root, 7 builds, 4 for tests): 540 lines with `pnpm-workspace.yaml` | 1 `package.json`, 2 tsconfig files and the list: 70 lines |
| Clean build | `tsc -b`: one command, 11 projects, 151 files (a `.js` and a `.d.ts` per source file, and 11 build-information files), 9.8 s. It also type-checks the spec files and `test/` | `tsc -p tsconfig.build.json`: 70 files, 5.8 s; tests are not checked by it |
| The same command again, nothing edited | 0.8 s; every project up to date | not run |
| After an edit inside one method of `orders.service.ts` | 3.9 s: `orders` rebuilt, `app` checked and its outputs left as they were, two test projects checked | 5.5 s: the command keeps no state |
| After a new export in a public file of orders | 5.2 s: `orders` and `app` rebuilt | not run |
| Without build mode | `tsc -p` in each of the seven packages by hand, one after the other in dependency order: 21.2 s, 147 files. `pnpm -r run build` runs each package's `build` script over a dependency-aware task graph ✅[^pnpm-run]. At the lab's location it did not complete: it stopped before the first script while writing a state file whose path had 266 characters there, over the 260 that Windows allows without its long-path setting. In a review re-run on a copy of the tree at a shorter path it completed (exit 0, 16.9 s, 147 files) and started the packages of one level together: `kernel` and `queries`, then `platform`, then the three areas, then `app` | not applicable |
| One package alone on a clean tree | `tsc -p packages/app/tsconfig.json`: exit 2, 25 TS2307 among 30 error lines | not applicable |
| `nest build -p tsconfig.json` in the `app` package | Exit 1 with TS2307 for the `@shop/` imports while nothing was built; exit 0 once `tsc -b` had built the six other packages. `nest start` then started the API, and both requests answered 200 | `nest build` was not run on option B |

**Tests and the start.** `vitest run` from the workspace root found the three spec files in their packages and passed its 7 tests; it resolves `@shop/...` through `exports`, so the packages are built first. `node packages/app/dist/migrate.js` applied the four migrations, and `node packages/app/dist/main.js` started with 15 modules initialized and 3 routes; `GET /orders` and `GET /order-summaries` answered 200, as in the other four layouts. The entities that two area packages register with `TypeOrmModule.forFeature()` were collected by the `DatabaseModule` of the `platform` package, and the two ports were bound in `packages/app/src/api.module.ts`, with no line of those files changed beyond the import paths.

**One copy of the framework.** Asked from every workspace package, each of `@nestjs/common`, `@nestjs/core`, `@nestjs/typeorm`, `typeorm`, `reflect-metadata` and `rxjs` resolved to one folder under `node_modules/.pnpm`, and still to one after an install with `dedupePeerDependents: false`. The lab did not get pnpm to install a second copy offline, so it made one by hand: the link `packages/inventory/node_modules/typeorm` was replaced by a copy of the folder.

```
typeorm: 2 folder(s)
    node_modules/.pnpm/typeorm@1.1.4_ioredis@6.2.0_<hash>  <- app, orders, platform, queries
    packages/inventory/node_modules/typeorm (a folder of its own, not a link)  <- inventory
[Nest] ERROR [ExceptionHandler] UnknownDependenciesException [Error]: Nest can't resolve dependencies of the InventoryService (?, InventoryStore). Please make sure that the argument DataSource at index [0] is available in the InventoryModule module.
```

`InventoryService` asks for the `DataSource` class of its copy, and `@nestjs/typeorm` provides the `DataSource` class of the other. The NestJS FAQ (frequently asked questions) describes the same error for a monorepo that loads two copies of `@nestjs/core`, and for pnpm workspaces it advises declaring `@nestjs/core` as a peer dependency of the other package ✅[^docs-faq]. That arrangement was not run.

**`node_modules` folders above a package.** pnpm puts into a package's own `node_modules` only what the package declares, but Node.js looks for a package in the `node_modules` folders of the parent directories as well ✅[^node-modules], and the compiler resolved the same way. Three observations follow. `kernel` importing `zod`, which no folder above it held, was refused (above). `kernel` importing `typescript`, which only the workspace root declares, gave 0, 0, 0, 0 in a review re-run: the root's own dependencies are importable from every package, and the three spec files of the area packages import `vitest` that way. And because `shop/e-packages/` lies inside the folder of the lab's other workspace, installing that one made the `zod` probe pass `tsc -b` and `node` as well; that third case is a side effect of where the lab's folder lies, which a project of its own does not have, and the option E scripts refuse to run while that folder is installed. So the refusal of undeclared outside packages reaches only as far as the folders above a package do not hold them: keep the workspace root's dependencies to tools. A lint rule against imports of undeclared packages would cover the rest; none was run.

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

### 5.4 Option E: what keeps each invariant
The invariants of §5.1, with the areas as workspace packages ✅[^lab-surface]:

| Invariant | Kept by |
|---|---|
| 1, 2, 3: who may import whom | The `dependencies` of each `package.json` (pnpm links nothing else), for imports by package name. That an area's `package.json` names no other area is a dependency-cruiser rule or a review |
| 4: only the public files of an area | The `exports` map, for the compiler and for Node.js |
| No relative path from one package into another | One `no-restricted-imports` pattern; neither the compiler nor Node.js |
| 5: no file cycle | dependency-cruiser inside a package; `tsc -b` between packages (TS6202) |
| No import of an outside package that the package does not declare | pnpm's links, for a package that no `node_modules` folder above holds; nothing in the lab for what the workspace root declares |

Files per area package: `package.json`, `tsconfig.json`, `tsconfig.spec.json` when it has tests, and `src/`. Commands, from the workspace root: `pnpm install --frozen-lockfile`, `tsc -b`, `eslint packages`, `depcruise packages --config .dependency-cruiser.cjs`, `vitest run`, `node packages/app/dist/main.js`.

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
| "With an `exports` map, the boundary no longer needs a lint rule" | An import by package name was refused by `tsc` and by Node.js; `'../../inventory/dist/inventory.store'` was accepted by both, and an area that declared another area imported it freely ✅[^lab-surface] |
| "A Nest monorepo library is a package" | It is a folder behind a `paths` alias: no `package.json`, no `exports` ✅[^docs-libraries]; the main lab imported a file its `index.ts` does not export ✅[^lab] |
| "Packages need no list" | The `exports` map is a list; an entry left behind for a deleted file made a later file public, exactly as in option B ✅[^lab-surface] |
| "A policy in eslint-plugin-boundaries applies to every import" | A policy about imports inside one area exited 0 until `checkInternals: true` ✅[^lab-surface][^boundaries-deps] |

### 6.3 What was not tested
- Kafka and RabbitMQ as brokers (documentation and the Go and Rust labs only).
- Shutdown by a signal; every shutdown was a `close()` call, on Windows.
- A second replica of the API or of the worker, and the order of events with two relays.
- Of the workspace-package layout (option E, run with the real service in the second lab): the end-to-end tests and the worker; `tsc -b --watch` and `nest start --watch`; a debugger session and source maps across packages; a Docker image (pnpm documents `pnpm deploy`, which deploys one package of a workspace with all its dependencies, those from the workspace included ✅[^pnpm-deploy]); the TypeORM command line with a path to the migrations; `peerDependencies` and `dependenciesMeta.injected` in the workspace packages; `disallowWorkspaceCycles`; an ES module build; a lint rule against imports of undeclared packages; the count of loaded files of §4.3.
- Of the lint tools of §3.9: every tool that is not in the lab's lockfile (eslint-plugin-import and import-x, Nx, eslint-plugin-project-structure, Sheriff) was read in its documentation only.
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

### 6.5 Where option E sits
Asked the four questions of §2.5, option E answers the first one differently from all the others: the refusal comes from the compiler and from Node.js, so it is there wherever the code is compiled or started, with no lint step to forget. That is the reason to choose it; it covers imports by package name only, and an editor was not observed. The limits of that statement are the ones §4.4 found, and they are why two lint rules stay: a relative path into a neighbour's `dist/` folder passed both, nothing but a rule or a review stops an area from declaring another area, a cycle of files inside one package is seen by dependency-cruiser only, and a package that the workspace root declares is importable from every package. On the third question E as built is a list and fails closed like B, with B's one slip (a stale entry); with a pattern in `exports` it is D and fails open like D. On the fourth it asks for the most edits of the five: an `exports` entry for a public file, and for a new area two new configuration files, three edits and a new lockfile.

What it costs beyond the edits ✅[^lab-surface]:

- **Configuration.** 22 files for the lab's seven packages (8 `package.json`, 13 `tsconfig*.json` and `pnpm-workspace.yaml`; 540 lines), against 4 files and 70 lines for option B (`package.json`, two tsconfig files and the list). The rule files and the test configuration, which both layouts have, are not counted. The dependency list of a package and the `references` of its `tsconfig.json` say the same thing twice and are kept in step by hand.
- **A build before everything.** The `exports` maps point at `dist/`, so Vitest, dependency-cruiser, `nest build` and a single `tsc -p` all need the other packages built. `tsc -b` does it in one command; in the one observation made, a clean build took longer than the one-package build (9.8 s against 5.8 s, doing more work) and a rebuild after an edit in one package took less (3.9 s against 5.5 s). Each number is one run on one machine, and the two commands do different work, so this is no evidence that either layout builds or rebuilds faster.
- **One copy of every framework package**, which is a property of the install and not of the source: it held in the lab with exact versions declared in each package, and a second copy of `typeorm` stopped the start.
- **Folders above a package.** What the workspace root declares, and anything installed in a folder that encloses the workspace, is importable from every package without a declaration (§4.4).
- **Not run:** watch mode, a debugger, a Docker image, the worker and the end-to-end tests (§6.3). The lab has no evidence about them in either direction.

So the default stays B for a service whose areas are folders of one package and one team, and E is the step to take when one of these holds: the boundary has to hold where no lint step runs; areas have different owners, or are built, tested or released apart; an area is about to be published or to move to another service. These conditions are a judgement from what the layout provides: the lab ran one service with one owner and tested none of them. The typed doc's §5 carries the same conditions.

### 6.6 A ready-made rule for option B, without the list
The table of §3.9 gives the answer: there is none that keeps what B has. Every rule read there finds a public file by an entry file, by a pattern on a name or a folder, by the project it belongs to, or by a list. A rule that needs no list is therefore option A, C, D or E under another name:

- `import/no-internal-modules` of eslint-plugin-import and the barrel modules of Sheriff are option A, and Nx's rule works on whole projects;
- Sheriff's barrel-less modules are option D (an `internal` folder), with the modules named in a configuration file;
- a suffix or folder pattern in eslint-plugin-boundaries, dependency-cruiser, ESLint core or eslint-plugin-project-structure is option C or D, and the lab ran both with the first three of those tools.

What B has that those do not is that it fails closed against a file with the wrong name or in the wrong place (§6.4, question 3), and that property comes from the list itself: something has to say, per file, "this one is public". The only other place the lab found to write that down per file is the `exports` map of option E, which is a list as well. A team that will not keep a list chooses D and reviews every new file in an area's top folder, or C and accepts that a suffix means "public" everywhere.

The rules a team follows under option B, whatever checks them, are in §5 of the typed doc. One thing would make the list cheaper to trust and was not built: a check that every entry names an existing file (§6.3).

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; every `out/*.txt` file, with a table of claims per file in the README; two of them are review re-runs of the same day (`out/review-rerun-own-index.txt`, `out/review-rerun-e2-shared-schema.txt`). [^lab]
- [`research/nestjs/area-public-surface-2026-12-16/`](../../../research/nestjs/area-public-surface-2026-12-16/README.md) — the second lab of 2026-12-16, same versions, one run per probe: an area's public files declared by a barrel, a list, a naming pattern and an `internal/` folder; every `out/*.txt` file, with the result table in the README; `out/review-rerun-b-slips.txt` is a review re-run of the same day (S1 to S4); option E, workspace packages with an `exports` map (`shop/e-packages/`), was added the same day with `out/e-packages.txt`, `out/e-packages-build.txt`, `out/e-packages-baseline.txt`, `out/e-packages-start.txt` and `out/e-packages-install.txt`, and two review re-runs for it, `out/review-rerun-e-root-dependencies.txt` and `out/review-rerun-e-pnpm-build.txt`. [^lab-surface]
- [Modules](https://docs.nestjs.com/modules) — NestJS, living (read 2026-12-16). Rank 1. Backs: encapsulation and `exports`; §6.4, a feature module imported by file name. [^docs-modules]
- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living (read 2026-12-16). Rank 1. Backs: abstract classes and symbols as tokens, `useExisting`. [^docs-providers]
- [Circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency) — NestJS, living (read 2026-12-16). Rank 1. Backs: avoid circular dependencies where possible, `forwardRef()`, the advice on barrel files, indeterminate instantiation order. [^docs-circular]
- [Workspaces](https://docs.nestjs.com/cli/monorepo) — NestJS, living (read 2026-12-16). Rank 1. Backs: the two modes, the Rspack builder. [^docs-monorepo]
- [Libraries](https://docs.nestjs.com/cli/libraries) — NestJS, living (read 2026-12-16). Rank 1. Backs: test runners resolve path aliases on their own; §6.4, a library's `index.ts` entry; §3.8, the two `paths` entries of a library, npm packages as the standard-mode equivalent. [^docs-libraries]
- [Common errors](https://docs.nestjs.com/faq/common-errors) — NestJS, living (read 2026-12-16). Rank 1. Backs: §4.4, two copies of `@nestjs/core` in a monorepo and the advice for pnpm workspaces. [^docs-faq]
- [Pipes](https://docs.nestjs.com/pipes) — NestJS, living (read 2026-12-16). Rank 1. Backs: `APP_PIPE` against `useGlobalPipes()`. [^docs-pipes]
- [Gateways](https://docs.nestjs.com/websockets/gateways) — NestJS, living (read 2026-12-16). Rank 1. Backs: gateways as providers on the HTTP port. [^docs-gateways]
- [TSConfig reference: paths](https://www.typescriptlang.org/tsconfig/paths.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: `paths` does not change emitted import paths. [^ts-paths]
- [Modules: Packages](https://nodejs.org/docs/latest-v24.x/api/packages.html) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: `exports` encapsulation and its limit ("not a strong encapsulation"), a package importing itself by name, `#` subpath imports. [^node-packages]
- [Modules: CommonJS modules](https://nodejs.org/docs/latest-v24.x/api/modules.html) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: §Cycles; §3.8 and §4.4, loading from the `node_modules` folders of parent directories. [^node-modules]
- [Modules: ECMAScript modules, Mandatory file extensions](https://nodejs.org/docs/latest-v24.x/api/esm.html#mandatory-file-extensions) — Node.js, v24 docs, living (read 2026-12-16). Rank 1. Backs: §4.3, directory indexes must be fully specified. [^node-esm]
- [Modules reference: Directory modules (index file resolution)](https://www.typescriptlang.org/docs/handbook/modules/reference.html#directory-modules-index-file-resolution) — TypeScript, living (read 2026-12-16). Rank 1. Backs: §6.4, directory modules not supported in some contexts. [^ts-modules]
- [Modules reference: package.json "exports"](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-exports) — TypeScript, living (read 2026-12-16). Rank 1. Backs: §3.8, `exports` is followed under `node16`, `nodenext` and `bundler`; unlisted subpaths do not resolve. [^ts-exports]
- [Project References](https://www.typescriptlang.org/docs/handbook/project-references.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: §3.8, build mode, the build order, declaration files of a referenced project. [^ts-refs]
- [TSConfig reference: rootDir](https://www.typescriptlang.org/tsconfig/rootDir.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: §4.4, `rootDir` does not decide which files are compiled. [^ts-rootdir]
- [Workspace](https://pnpm.io/workspaces) — pnpm, living (read 2026-12-16). Rank 1. Backs: §3.8, the `workspace:` protocol; §4.4, the cyclic-dependencies warning and `disallowWorkspaceCycles`. [^pnpm-workspaces]
- [Symlinked `node_modules` structure](https://pnpm.io/symlinked-node-modules-structure) — pnpm, living (read 2026-12-16). Rank 1. Backs: §3.8, only declared packages are reachable. [^pnpm-structure]
- [pnpm deploy](https://pnpm.io/cli/deploy) — pnpm, living (read 2026-12-16). Rank 1. Backs: §6.3, what the command does. [^pnpm-deploy]
- [pnpm run](https://pnpm.io/cli/run) — pnpm, living (read 2026-12-16). Rank 1. Backs: §4.4, recursive runs use a dependency-aware task graph. [^pnpm-run]
- [no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports) — ESLint, living (read 2026-12-16). Rank 1. Backs: §3.9, `patterns` with `group` or `regex`, static imports only. [^eslint-nri]
- [dependency-cruiser: rules reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md) — dependency-cruiser, living (read 2026-12-16). Rank 1. Backs: §3.9, regular expressions on paths and group matching. [^depcruise-rules]
- [JS Boundaries: dependencies](https://www.jsboundaries.dev/docs/rules/dependencies/) — eslint-plugin-boundaries, living (read 2026-12-16, version 7.4.5). Rank 1. Backs: §3.7, the last matching policy wins, `disallow` before `allow`, internal dependencies skipped unless `checkInternals`. [^boundaries-deps]
- [JS Boundaries: entry-point](https://www.jsboundaries.dev/docs/rules/entry-point/) — eslint-plugin-boundaries, living (read 2026-12-16, version 7.4.5). Rank 1. Backs: §6.4, the rule is deprecated in favour of `boundaries/dependencies`; §3.9, what it does. [^boundaries-entry]
- [JS Boundaries: no-private](https://www.jsboundaries.dev/docs/rules/no-private/) — eslint-plugin-boundaries, living (read 2026-12-16, version 7.4.5). Rank 1. Backs: §3.9, private means an element nested under another; deprecated. [^boundaries-private]
- [eslint-plugin-import: no-internal-modules](https://github.com/import-js/eslint-plugin-import/blob/main/docs/rules/no-internal-modules.md) — eslint-plugin-import, living (read 2026-12-16). Rank 1. Backs: §3.9, the rule, its example and its `allow` and `forbid` globs. [^import-internal]
- [eslint-plugin-import: no-restricted-paths](https://github.com/import-js/eslint-plugin-import/blob/main/docs/rules/no-restricted-paths.md) — eslint-plugin-import, living (read 2026-12-16). Rank 1. Backs: §3.9, zones with `target`, `from` and `except`. [^import-paths]
- [Enforce Module Boundaries](https://nx.dev/docs/features/enforce-module-boundaries) — Nx, living (read 2026-12-16). Rank 1. Backs: §3.9, tags on projects and constraints between them. [^nx-boundaries]
- [enforce-module-boundaries.ts](https://github.com/nrwl/nx/blob/master/packages/eslint-plugin/src/rules/enforce-module-boundaries.ts) — Nx, source of the rule, living (read 2026-12-16). Rank 1. Backs: §3.9, the message that a project cannot be imported by a relative or absolute path. [^nx-rule]
- [project-structure/independent-modules](https://github.com/Igorkowalski94/eslint-plugin-project-structure/wiki/project%E2%80%91structure-%E2%80%8Bindependent%E2%80%91modules) — eslint-plugin-project-structure, the project's wiki, living (read 2026-12-16). Rank 1. Backs: §3.9, modules with `pattern` and `allowImportsFrom`, micromatch patterns. [^project-structure]
- [Sheriff: Module Boundaries](https://sheriff-arch.github.io/sheriff/docs/module_boundaries) — Sheriff, living (read 2026-12-16). Rank 1. Backs: §3.9, barrel modules and barrel-less modules. [^sheriff]
- [Sheriff: Configuration Reference](https://sheriff-arch.github.io/sheriff/docs/configuration) — Sheriff, living (read 2026-12-16). Rank 1. Backs: §3.9, `enableBarrelLess` and `encapsulationPattern` with their defaults. [^sheriff-config]

## Related
- `nestjs/project-structure/service-with-business-area-modules.md` — the structure itself: the tree, the tools, ports, the public files of an area (§5), transactions, tests.
- `nestjs/project-structure/starting-a-new-project.md` — from `nest new` to the first commit.
- `nestjs/project-structure/service-transports-and-integrations.md` — HTTP, WebSocket, an external API, the worker.
- `nestjs/project-structure/service-messaging-and-outbox.md` — outbox, relay, idempotent consumer.
- `nestjs/project-structure/service-configuration.md` — one validated section per owner.
- `software-design/architecture-styles/modular-monolith.md` — the six rules this layout applies.
- `software-design/architecture-styles/hexagonal-architecture.md` — ports and adapters as a style.
- `go/packages-modules/service-structure-deep-dive.md` and `rust/project-structure/service-structure-deep-dive.md` — the same decisions in Go and in Rust.
