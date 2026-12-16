# Lab: how a business area of a NestJS service declares its public files (2026-12-16)

The main lab of this subtopic, `research/nestjs/service-structure-2026-12-16/`, gives every business area (`src/areas/orders`, `inventory`, `payments`) an `index.ts` that re-exports its public classes: a barrel file. The NestJS documentation advises against barrel files for module and provider classes. This lab runs that layout (option A) beside three layouts without an `index.ts` (options B, C, D), with the same probes on each, so that the docs under `knowledge/nestjs/project-structure/` can compare them. Each output file is one run of its script, on one machine; nothing here is a benchmark. `out/a-barrel.txt` and `out/start-and-unit-tests.txt` are the second run of their scripts: the scripts overwrite their output file, the first outputs were not kept, and nothing here cites them. `out/install.txt` and `out/review-rerun-b-slips.txt` were written by a review of the same day. A fifth layout, option E (every area a workspace package with an `exports` map, `shop/e-packages/`), was added later the same day; it has a section of its own below, with its own scripts and output files (`out/e-packages*.txt`), and the sections before it describe options A to D as they were written. A review of option E the same day added `out/review-rerun-e-root-dependencies.txt` and `out/review-rerun-e-pnpm-build.txt`; they were produced by hand with the commands they show, not by a script of this lab.

## The four options

| Option | Source tree | What makes a file of an area public | Rule files |
|---|---|---|---|
| A. Barrel | `shop/a-barrel/` | `areas/<area>/index.ts` re-exports it; code outside the area imports the folder | `eslint.config.mjs`, `eslint.core.config.mjs`, `.dependency-cruiser.cjs` (the main lab's three files; the last two were extended to `test/`) |
| A with one more rule | `shop/a-barrel/` | The same, plus "no file of an area imports its own `index.ts`" | `eslint.own-index.config.mjs`, `eslint.core.own-index.config.mjs`, `.dependency-cruiser.own-index.cjs` |
| B. Explicit list | `shop/bc-files/` | `area-public-files.json` names it; importers name the file (`./areas/orders/orders.module`) | `eslint.b.config.mjs`, `eslint.core.b.config.mjs`, `.dependency-cruiser.b.cjs`; all three read the JSON file |
| C. Naming pattern | `shop/bc-files/` | It lies directly in the area folder and its name ends in a suffix of `public-suffixes.json` (`module`, `service`, `ports`, `config`, `handler`) | `eslint.c.config.mjs`, `eslint.core.c.config.mjs`, `.dependency-cruiser.c.cjs`; all three read the JSON file |
| D. Folder convention | `shop/d-internal/` | It lies directly in the area folder; everything under `areas/<area>/internal/` is private | `eslint.config.mjs`, `eslint.core.config.mjs`, `.dependency-cruiser.cjs` |

Options B and C use one source tree, because they differ only in their rule files. `shop/bc-files/src` is `shop/a-barrel/src` without the three `index.ts` files and with the imports of `api.module.ts` and `worker.module.ts` naming files. `shop/d-internal/src` is `shop/bc-files/src` with the private files of each area moved under `internal/`. "ESLint core" means ESLint's built-in rule `no-restricted-imports`, with no plugin.

Only the barrels of the business areas were removed. `src/kernel/index.ts` and the `index.ts` of each folder under `src/platform/` are in all three source trees, unchanged.

## Environment and versions

The versions of the main lab, from the same `pnpm-lock.yaml` (the file is a byte-for-byte copy).

| Part | Version |
|---|---|
| Host | Windows 11 x64, Git Bash |
| Node.js | 24.22.1 |
| pnpm | 12.21.0 |
| TypeScript | 6.0.3, compiled to CommonJS (`"module": "nodenext"`, no `"type"` field); the probe `shop/esm-probe/` has `"type": "module"` |
| NestJS | `@nestjs/core`, `common`, `platform-express`, `platform-ws`, `websockets`, `testing` 12.6.3 |
| Database | `@nestjs/typeorm` 12.0.3, `typeorm` 1.1.4, `pg` 8.23.1 |
| Boundary tools | `eslint` 10.17.0, `typescript-eslint` 8.76.0, `eslint-plugin-boundaries` 7.4.5, `dependency-cruiser` 18.9.1 |
| Tests | `vitest` 5.1.2 |
| Docker Engine | 29.9.2 |
| PostgreSQL | 17.12, image `postgres:17` |

## Layout

```
package.json, pnpm-workspace.yaml, pnpm-lock.yaml   the pnpm workspace; shop/ is its one package
scripts/            lab.sh (entry point), run-option.sh (P1 to P6), run-start.sh (P7), run-loaded.sh (P8), run-esm.sh, run-review-b.sh (the review's probes S1 to S4)
out/                the output files
shop/package.json   the dependencies of the main lab's service; the source trees below resolve them from shop/node_modules
shop/a-barrel/      option A
shop/bc-files/      options B and C
shop/d-internal/    option D
shop/esm-probe/     three files that import one folder in an ES module project
shop/e-packages/    option E: a pnpm workspace of its own, seven packages (see its section)
```

The main lab's `shop/lab/` drivers and `alt/` projects were not copied. The `test/` folder of each tree holds the main lab's end-to-end tests; the tools check them, and this lab did not run them.

## How to run it again

From this folder, in Git Bash:

```
bash scripts/lab.sh install     # out/install.txt: pnpm install --frozen-lockfile --offline
bash scripts/lab.sh option a    # out/a-barrel.txt          (P1 to P6)
bash scripts/lab.sh option b    # out/b-explicit-list.txt
bash scripts/lab.sh option c    # out/c-naming-pattern.txt  (not at the same time as b: one source tree)
bash scripts/lab.sh option d    # out/d-internal-folder.txt
bash scripts/lab.sh up          # starts psurf-postgres on 127.0.0.1:56600
bash scripts/lab.sh start       # out/start-and-unit-tests.txt  (P7)
bash scripts/lab.sh down        # removes the container and its volume
bash scripts/lab.sh loaded      # out/loaded-files.txt          (P8)
bash scripts/lab.sh esm         # out/esm-directory-import.txt
bash scripts/lab.sh review-b    # out/review-rerun-b-slips.txt  (S1 to S4; not at the same time as b or c)
```

- **Offline.** Nothing was downloaded: the install took the 401 packages of the lockfile from the pnpm store (`out/install.txt`, `Packages: +401`; that file is the output of the review's install, the output of the first install was not kept), and the `postgres:17` image was present.
- **Ports.** All on 127.0.0.1 inside 56600 to 56649: 56600 PostgreSQL, 56610 to 56612 the API program of each source tree. `netsh interface ipv4 show excludedportrange protocol=tcp` listed no excluded range that overlaps it on the lab machine (checked by hand; no output file).
- **Paths.** `scripts/clean.sh` replaces the machine's path to this folder with `<lab>` in every output file, and the `install` part replaces the path of the pnpm store with `<pnpm store>`.
- **How a probe works.** `run-option.sh` adds one or two files to the option's source tree (or edits one line), runs the four tools, and removes the files again. Each tool gets one line in the output: its exit code and its first error. Exit 0 means the tool accepted the tree.

## The probes

| # | Probe | In the output files |
|---|---|---|
| P1 | The clean service under `tsc --noEmit`, ESLint with eslint-plugin-boundaries, ESLint core, dependency-cruiser | `## P1` |
| P2 | The seven import violations of the main lab (V1 to V7) and one more, a file under `test/` that imports an area's private file (V9) | `## P2` |
| P3 | A file of an area imports the area's own public entry: with the controller (X1) and with a lone new file (X2) | `## P3` |
| P4 | A new private file (N1); a new public file before (N2) and after (N3) the edit that makes it public; the slip that makes a private file public with no edit (N4); a second name exported from a public file (N5) | `## P4` |
| P5 | A new area `shipping`: used by a program root with no rule file edited (A1), after the edit an option needs (A2, A4), and imported by an existing area (A3) | `## P5` |
| P6 | Two files of one area that import each other (V8 of the main lab) | `## P6` |
| P7 | The build, the unit tests, and one start of `dist/main.js` against PostgreSQL with two HTTP requests | `out/start-and-unit-tests.txt` |
| P8 | The files one `require()` loads, through the barrel and through the file | `out/loaded-files.txt` |
| S1 to S4 | Review re-run, option B only: two more private files a program root imports (S1, S2), a list entry that names no file (S3), and a helper created under that name (S4) | `out/review-rerun-b-slips.txt` |

## Results

The numbers are exit codes: 0 accepted, 1 or 2 refused (`tsc` exits 2 on a compile error; dependency-cruiser's exit code is the number of violations it found). The four tools are, in order, `tsc`, ESLint with eslint-plugin-boundaries, ESLint core, dependency-cruiser. Options B and C share the source tree `shop/bc-files/`: P1 to P6 ran once per option, each with its own rule files, and P7 and P8 ran once on that tree, so their B and C columns are one run.

| Probe | A. Barrel | B. Explicit list | C. Naming pattern | D. `internal/` folder |
|---|---|---|---|---|
| P1 clean service | 0, 0, 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 |
| P2 V1 to V7 and V9, each | 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1 |
| P6 cycle of two files in one area | 0, 0, 0, 1 | 0, 0, 0, 1 | 0, 0, 0, 1 | 0, 0, 0, 1 |
| P3 X1 the controller imports `./index` | 0, 0, 0, 1 (reported as a cycle) | 2, 0, 0, 0 (TS2307: there is no such file) | 2, 0, 0, 0 | 2, 0, 0, 0 |
| P3 X2 a lone new file imports `./index` (A) or `.` (B to D) | 0, 0, 0, 0 | 2, 0, 0, 0 (TS2307) | 2, 0, 0, 0 | 2, 0, 0, 0 |
| P3 X1 and X2 with the three added rule files (A only) | X1: 0, 1, 1, 2; X2: 0, 1, 1, 1 | not applicable | not applicable | not applicable |
| P4 N1 a program root imports a new private file | 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1 | 0, 1, 1, 1 (the file is under `internal/`) |
| P4 N2 a new public file, nothing else edited | by name through the folder: 2, 0, 0, 0 (TS2305); by file: 0, 1, 1, 1 | 0, 1, 1, 1 | `orders.events.ts`: 0, 1, 1, 1; `orders-events.ports.ts`: 0, 0, 0, 0 | 0, 0, 0, 0 |
| P4 N3 after the edit that makes it public | 0, 0, 0, 0 after one line in `index.ts` | 0, 0, 0, 0 after one entry in `area-public-files.json` | 0, 0, 0, 0 after one suffix in `public-suffixes.json` | no edit needed |
| P4 N4 a private helper made public by a slip, no rule file edited | none tried beyond N1 and N2, which were refused | none in N1 and N2; the review re-run refused S1 and S2 (0, 1, 1, 1) and found one, S4 (0, 0, 0, 0), which needs a list entry that names no file | `pricing.service.ts`: 0, 0, 0, 0 | `pricing.ts` directly in the area folder: 0, 0, 0, 0 |
| P4 N5 a second name exported from a public file | 2, 0, 0, 0 (TS2305) | 0, 0, 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 |
| P5 A1 a new area used by a program root, no rule file edited | 0, 0, 0, 0 | 0, 1, 1, 1 until the area is in `area-public-files.json` (A2: 0, 0, 0, 0) | 0, 0, 0, 0 | 0, 0, 0, 0 |
| P5 A3 an existing area imports the new area | 0, 1, 0, 1; ESLint core 1 after the area's name is added to its rule file (A4) | 0, 1, 1, 1 (the names come from the JSON file) | 0, 1, 0, 1; ESLint core 1 after A4 | 0, 1, 0, 1; ESLint core 1 after A4 |
| P7 build, 7 unit tests, start, `GET /orders` and `GET /order-summaries` | 73 files in `dist/`, 7 passed, started, 200 and 200 | 70 files, 7 passed, started, 200 and 200 (one run on the one tree of B and C) | the same run as B | 70 files, 7 passed, started, 200 and 200 |
| P8 files one `require()` loads to get `ordersSection` from outside the area (the service's compiled files and the files of the packages they load) | 1,021 files, 35 of the service, 25 packages | 337 files, 5 of the service, 5 packages | the same run as B | 337, 5, 5 |
| P8 the same for `PaymentsConfig` of the payments area | 345 files, 13 of the service, 5 packages | 337, 5, 5 | the same run as B | not run |
| P8 files loaded by `api.module` and by `worker.module` | 1,045 and 761 | 1,042 and 760 | the same run as B | 1,042 and 760 |

What the table leaves out:

- **P3, option A, the plugin's policy.** The plugin's `boundaries/dependencies` rule skips a dependency that is internal to one element unless `checkInternals` is `true`. `eslint.own-index.config.mjs` sets that option, and its policy refused X1 and X2. For X2 the script also runs a copy of that rule file with the `checkInternals` line removed, and that copy exited 0 (the last line of X2 in `out/a-barrel.txt`); X1 was not run without the option.
- **P3, options B to D.** `tsc` is the only tool that speaks, because the import does not resolve. ESLint and dependency-cruiser exit 0: an import that resolves to no file gives them nothing to check. X3 in those three files shows the ordinary import inside an area (`./orders.service`), which all four tools accept.
- **P4 N2, option A.** The two rows are two ways to use the unlisted file: importing its name from the folder fails in the compiler (TS2305), and importing the file itself is refused by the three rule files.
- **P5 A3 and ESLint core.** `no-restricted-imports` compares the text of the import path, so its rule "an area does not import another area" spells out the area names. That holds for every option and has nothing to do with the public files; in option B the names come from the keys of `area-public-files.json`, which is why B needs no second edit.
- **P8.** Counted by `scripts/count-loaded.cjs` as the entries added to `require.cache` by one `require()` of the compiled file in a new process, after `reflect-metadata` was loaded: a count of files, the service's and the packages' together, with no time or memory measured. The first two rows compare the one import option A allows from outside (`areas/orders/index.js`) with the file that declares the name; they are the cost of the barrel for a consumer that needs nothing else of the area: `index.js` loads the area's module, which loads its controller, gateway, entity and store, and with them `typeorm`, `class-validator` and the WebSocket package. The size of that cost depends on the area: 684 more files for orders, 8 more for payments. No file of this service is such a consumer: `api.module.ts`, the one file that imports `ordersSection`, imports `OrdersModule` as well. The last row is what the service's two programs load, and there the difference is the `index.js` files alone: 3 of 1,045 for the API and 1 of 761 for the worker. In this service every export of a public file is also re-exported by the barrel (7, 4 and 4 names), so the two ways of declaring the surface publish the same 15 names.
- **dependency-cruiser's graph**, `src` and `test`: 100 modules and 247 dependencies in option A, 97 and 243 in B, C and D.

### `out/review-rerun-b-slips.txt`: option B, four more probes (review re-run)

| Probe | Result (`tsc`, plugin, ESLint core, dependency-cruiser) |
|---|---|
| S1 a program root imports a private helper `orders.service.helper.ts`, whose name starts with the name of a public file | 0, 1, 1, 1 |
| S2 a program root imports `dto/orders.config.ts`, a private file with the name of a public file one folder down | 0, 1, 1, 1 |
| S3 `area-public-files.json` names `orders.events.ts`, which does not exist; the tree is otherwise clean | 0, 0, 0, 0: no tool reports the entry |
| S4 with that entry in the list, a helper is created as `orders.events.ts` and a program root imports it | 0, 0, 0, 0: the helper is public with no edit made at that time |

So in option B a private file became importable in one case of the six tried (N1, N2, S1, S2, S4 and the missing area of A1): when the list still held an entry for a file that was gone. Options A, C and D were not given these four probes.

### `out/esm-directory-import.txt`: the folder import in an ES module project

| Import in `shop/esm-probe/` (`"type": "module"`, `"module": "nodenext"`) | `tsc` | `node` |
|---|---|---|
| `from './areas/orders'` | TS2834, exit 2 | `ERR_UNSUPPORTED_DIR_IMPORT`, exit 1 |
| `from './areas/orders/index.js'` | accepted | runs |
| `from './areas/orders/orders.service.js'` | accepted | runs |

The service of this lab, like the main lab's, compiles to CommonJS, where the folder import works: every probe of option A above ran with it. The probe is three files of plain TypeScript with no NestJS in them; it shows what the same import does in an ES module project, and that the barrel itself still works there when the import names `index.js`. The main lab's `out/nest-cli.txt` shows that `nest new` creates an ES module project by default.

## Option E: every area a workspace package with an `exports` map

Added the same day, after options A to D, to answer one question: what changes when the compiler and Node.js keep the boundary and not a lint rule. `shop/e-packages/` is the service of `shop/bc-files/` cut into seven packages of one pnpm workspace. The import paths were rewritten (`'../../kernel'` became `'@shop/kernel'`, `'./areas/orders/orders.module'` became `'@shop/orders/orders.module'`); no other line of the source files changed.

```
shop/e-packages/
  package.json, pnpm-workspace.yaml, pnpm-lock.yaml   a workspace of its own (packages/*), with its own lockfile
  tsconfig.base.json        the compiler options of every package (module nodenext, decorators, composite, declaration)
  tsconfig.json             "files": [] and one reference per package and per tsconfig.spec.json: tsc -b builds all
  eslint.config.mjs         ESLint core, one no-restricted-imports pattern: no relative path into a neighbour's src/ or dist/
  .dependency-cruiser.cjs   no-circular, "an area does not import another area", "not into a neighbour's src/ folder"
  vitest.config.mts         packages/*/src/**/*.spec.ts
  packages/
    kernel/                 @shop/kernel     exports "." (dist/index.js); no dependency
    platform/               @shop/platform   exports "./config", "./database", "./di", "./http", "./outbox", "./redis", "./ws"
    orders/                 @shop/orders     exports "./orders.module", "./orders.service", "./orders.ports", "./orders.config"
    inventory/              @shop/inventory  exports "./inventory.module", "./inventory.service", "./sales.handler"
    payments/               @shop/payments   exports "./payments.module", "./payments.service", "./payments.config"
    queries/                @shop/queries    exports "./order-summaries"
    app/                    @shop/app        no exports: main.ts, api.module.ts, api.setup.ts, worker.ts, worker.module.ts, migrate.ts, migrations/, test/
```

Each package has `package.json`, `tsconfig.json` (the build: `rootDir` `src`, `outDir` `dist`, one `references` entry per workspace package it depends on) and `src/`; the four packages with tests also have `tsconfig.spec.json` (type-checks `src/` and `test/` with the spec files, no output).

Decisions, and why:

- **`kernel`, `platform` and `queries` are packages too.** A file that stays outside every package cannot be imported by a package through a name, only through a relative path that leaves the package, and that path is the hole probes C1 to C4 show. `platform` is one package with seven entry points and not seven packages: its folders import each other (`database` imports `config`, `outbox` imports `di` and `database`), and one package keeps that inside. The entry of `kernel`, of each `platform` folder and of `queries` is the `index.ts` those folders already had; the three area packages have no `index.ts`, and each of their `exports` entries names one file, as in option B.
- **`migrations/` and `test/` are in the `app` package.** The migrations are one history that `migrate.ts` imports, and the end-to-end tests start the whole program.
- **The `exports` maps point at built files** (`dist/<file>.js` and `dist/<file>.d.ts`). A map that points at the `.ts` sources was tried (B7): `tsc -b` and Vitest accepted it, and `node` stopped at the first decorator.
- **The framework packages are `dependencies` of every package that imports them, at the same exact version.** pnpm then linked every package to one folder per framework package (`out/e-packages-start.txt`). Declaring them as `peerDependencies` was not run.
- **A workspace of its own.** Seven new importers change a lockfile, and the lab's `pnpm-lock.yaml` is a copy of the main lab's. `shop/e-packages/pnpm-lock.yaml` was written by `pnpm install --offline` in that folder, from the local store only (382 packages, every one at a version of the lab's lockfile; for that, `pnpm-workspace.yaml` pins `@types/node` with an `overrides` entry, because `@types/ws` asks for any version and pnpm had chosen a newer one from the store), and `pnpm install --frozen-lockfile --offline` installs from it (`out/e-packages-install.txt`). The packages `@nestjs/config`, `nestjs-cls` and the two `@nestjs-cls` packages of `shop/package.json` are not in it, because no file of the service imports them; `eslint-plugin-boundaries` is not in it either, because option E's one ESLint rule is a core rule.

Node.js and `tsc` look for a package in the importing package's own `node_modules` and then in the `node_modules` of every folder above it. The first such folder is the workspace root's, `shop/e-packages/node_modules`, which holds what the root `package.json` declares (R1 below shows what that opens). And because `shop/e-packages/` lies inside the lab's workspace folder, `shop/node_modules` is searched after it. The scripts of option E refuse to run while `shop/node_modules` exists; W1 below shows what it changes.

### How to run it again

```
bash scripts/lab.sh e-install    # out/e-packages-install.txt: pnpm install --frozen-lockfile --offline in shop/e-packages
bash scripts/lab.sh e            # out/e-packages.txt          (P1 to P6, C1 to C5, U1, N6, D1, D2)
bash scripts/lab.sh e-build      # out/e-packages-build.txt    (B1 to B7)
bash scripts/lab.sh e-up         # starts pkge-postgres on 127.0.0.1:56650
bash scripts/lab.sh e-start      # out/e-packages-start.txt    (P7, the copies of the framework packages, nest build, nest start)
bash scripts/lab.sh e-down       # removes the container and its volume
bash scripts/lab.sh install      # only for the next line: the lab's own workspace
bash scripts/lab.sh e-baseline   # out/e-packages-baseline.txt (T1, T2, W1); delete shop/node_modules afterwards
```

Ports, all on 127.0.0.1 inside 56650 to 56699: 56650 PostgreSQL, 56660 to 56662 the API program. The four tools of option E are, in this order: `tsc -b` from the workspace root; `node`, one `require()` of the import path from the `dist/` folder of the importing package; ESLint with `eslint.config.mjs`; dependency-cruiser. Exit 0 means accepted. A probe that edits `package.json` or the lockfile saves the file first and puts it back.

### Results of option E

`out/e-packages.txt`, one run per probe. Four exit codes: `tsc -b`, `node`, ESLint, dependency-cruiser. 0 means accepted and any other number a refusal. `tsc -b` exited 2 on most refusals, 1 on two (N6, and A2 before its install) and 4 on D2; nothing here rests on which of these it was.

| Probe | Result |
|---|---|
| P1 the clean service | 0, not run, 0, 0 (115 modules, 243 dependencies cruised) |
| P2 V1 to V5 and V7: a package imports an area package it does not declare (a private file, a public entry, a type of an entity; from an area, `kernel`, `platform`, `queries`) | 2, 1, 0, 0: TS2307 and `MODULE_NOT_FOUND` |
| P2 V6 and V9: the `app` package, which declares the area, imports a file that is not in the area's `exports` (from `src/` and from `test/`) | 2, 1, 0, 0: TS2307 and `ERR_PACKAGE_PATH_NOT_EXPORTED` |
| C5 the `app` package names `@shop/inventory/dist/inventory.store` | 2, 1, 0, 0 |
| U1 the `kernel` package imports `zod`, which it does not declare | 2, 1, 0, 0 |
| C1 an area imports `'../../inventory/src/inventory.store'` (a relative path into a package it does not declare) | 2, 0, 1, 2: TS6059 (the file is not under `rootDir`), but `tsc` wrote `inventory.store.js`, `stock.entity.js` and their `.d.ts` files beside inventory's sources, and the `require()` then ran |
| C2 the `app` package imports the same path (it declares and references inventory) | 0, 1, 1, 1: `tsc` accepted it, `node` found no such module |
| C3 the `app` package imports `'../../inventory/dist/inventory.store'` | 0, 0, 1, 0: only the ESLint pattern refused |
| C4 an area imports that `dist/` path of an area it does not declare | 0, 0, 1, 1 (dependency-cruiser by its rule "an area does not import another area") |
| P6 two files of one package import each other | 0, 0, 0, 1 |
| P3 X1 `orders.controller.ts` imports `./index` | 2, 1, 0, 0 (there is no such file) |
| P3 X2 a file of the orders package imports `@shop/orders/orders.service`, its own package by name | 0, 0, 0, 0; with a private file of the package (X2b): 2, 1, 0, 0 |
| P4 N1 a new private file; N2 a new file meant to be public, nothing else edited | 2, 1, 0, 0 each |
| P4 N3 after one entry in the `exports` of `packages/orders/package.json`, no install | 0, 0, 0, 0 |
| P4 N4 the `exports` map names a file that does not exist; then a helper is created under that name | 0, 0, 0, 0 both times: no tool reports the entry, and the helper is public at once |
| P4 N5 a second name exported from a public file | 0, 0, 0, 0: the surface is per entry file |
| P4 N6 `exports` as a pattern and no list (`"./*"` to `dist/*.js`, `"./provider/*": null`), tried on the payments package | the clean service 0, 0, 0, 0; a file under `provider/` 1, 1, 0, 0 (TS2307, `ERR_PACKAGE_PATH_NOT_EXPORTED`); a new helper directly in `src/` 0, 0, 0, 0 (public by its place, as in option D) |
| P5 A1 a new package `@shop/shipping` (`package.json`, `tsconfig.json`, two source files) imported by the `app` package, nothing else edited | 2, 1, 0, 0 |
| P5 A2 after three edits (the dependency in `packages/app/package.json`, the reference in `packages/app/tsconfig.json`, the reference in the root `tsconfig.json`) | `pnpm install --frozen-lockfile --offline`: `ERR_PNPM_OUTDATED_LOCKFILE`; `pnpm install --offline`: exit 0, 18 lines added to `pnpm-lock.yaml`; then 0, 0, 0, 0 |
| P5 A3 an existing area imports the new package without declaring it | 2, 1, 0, 0 |
| D1 the orders package declares `@shop/inventory` in `package.json` and `tsconfig.json`, installs, and imports its public entry | 0, 0, 0, 1: only dependency-cruiser's rule refused; the private file stayed 2, 1, 0, 0 |
| D2 inventory declares `@shop/orders` as well | `pnpm install --offline`: exit 0 with `[WARN] There are cyclic workspace dependencies`; `tsc -b`: TS6202, exit 4; `pnpm -r run build`: `ERR_PNPM_TASK_CYCLE`, exit 1 |

`out/e-packages-build.txt` and `out/e-packages-baseline.txt`. Every time is one wall-clock observation on one machine, not a benchmark.

| Probe | Result |
|---|---|
| Configuration files | 8 `package.json`, 13 `tsconfig*.json` (the base, the root, 7 builds, 4 for tests); 486 lines of `package.json` and `tsconfig*.json` in the seven packages and 54 in the workspace root with `pnpm-workspace.yaml`, 540 in all. `shop/bc-files/`: 49 lines of `package.json`, 10 and 6 of its two tsconfig files, 5 of `area-public-files.json` |
| B1 clean build, `tsc -b` | one command, 11 projects (7 builds, 4 type-checks of tests), 151 files in seven `dist/` folders, 9.8 s |
| B2 again, nothing edited | every project up to date, 0.8 s |
| B3 after an edit inside one method of `orders.service.ts` | `orders` rebuilt, `app` checked and its outputs left as they were, the test projects of `orders` and `app` checked: 3.9 s |
| B4 after a new export in `orders.config.ts` | `orders` and `app` rebuilt, the same two test projects: 5.2 s |
| B5 `pnpm -r run build` | not completed at this lab's location: pnpm stopped before the first script while writing a state file under `node_modules/`. The same order by hand, `tsc -p` in each of the seven packages, one after the other: 21.2 s, 147 files (the test projects are not part of it) |
| R3, R4 (`out/review-rerun-e-pnpm-build.txt`) the same command again, and on a copy of the tracked files at a shorter path | R3: the same stop; the path pnpm names has 266 characters, over the 260 that Windows allows without its long-path setting, and the folder it is written to exists. R4, where that path has 198 characters: exit 0, 16.9 s, 147 files; pnpm started `queries` and `kernel` together, then `platform`, then the three areas together, then `app`. So the stop is a matter of the lab's location and not of the layout |
| B6 `tsc -p packages/app/tsconfig.json` on a clean tree | exit 2, 30 error lines (25 TS2307): the packages it imports are not built |
| B7 the `exports` of the orders package point at `./src/<file>.ts` | `tsc -b --force`: exit 0; `node packages/app/dist/main.js`: `SyntaxError: Invalid or unexpected token` at `@Module({})` of `orders.module.ts`; `vitest run`: 7 passed |
| T1, T2 `shop/bc-files/`, `tsc -p tsconfig.build.json` | clean: 5.8 s, 70 files; after the same edit: 5.5 s (the command has no incremental state) |
| W1 U1 again while `shop/node_modules` is installed | `tsc -b` 0, `node` 0: `zod` was found in the enclosing workspace's `node_modules`. This case exists only because the lab's option E lies inside another workspace |
| R1 (`out/review-rerun-e-root-dependencies.txt`) the `kernel` package imports `typescript`, which only the workspace root's `package.json` declares; `shop/node_modules` absent | 0, 0, 0, 0: found in `shop/e-packages/node_modules`. R2: the three spec files of the area packages import `vitest` the same way; no package under `packages/` declares it |

B1 and T1 do not do the same work: `tsc -b` also writes a `.d.ts` per file and type-checks the spec files and `test/`, and `tsc -p tsconfig.build.json` does neither.

`out/e-packages-start.txt`, one run each:

| Probe | Result |
|---|---|
| P7 `tsc -b`, `vitest run`, `node packages/app/dist/migrate.js`, `node packages/app/dist/main.js`, two requests | 151 files, 0 compiled specs; 7 tests passed in 3 files; 4 migrations applied; started with 15 modules and 3 routes; `GET /orders` 200, `GET /order-summaries` 200 |
| Copies of `@nestjs/common`, `@nestjs/core`, `@nestjs/typeorm`, `typeorm`, `reflect-metadata`, `rxjs` | every workspace package that declares one links to the same folder under `node_modules/.pnpm`: 1 folder each. With `dedupePeerDependents: false` in `pnpm-workspace.yaml` and a new `pnpm install --offline`: still 1 each |
| A second copy of `typeorm` made by hand (the link in `packages/inventory/node_modules` replaced by a copy of the folder) | `UnknownDependenciesException`: Nest can't resolve `DataSource` for `InventoryService`; the program did not start |
| `nest build -p tsconfig.json` in `packages/app`, no package built | exit 1, TS2307 for every `@shop/` import (23 files were written to `packages/app/dist` all the same) |
| The same after `tsc -b` built the six other packages | exit 0, 23 files |
| `nest start -p tsconfig.json` in `packages/app` | started; 200 and 200 |

What these tables leave out:

- **The two layers.** `tsc` and `node` refuse an import by package name that the importing package did not declare (pnpm links only declared packages into a package's `node_modules`; a package that the workspace root declares is found all the same, R1) or that the target's `exports` does not list. Neither knows the rule "an area does not import another area": once `package.json` declares the area, the import is legal for both (D1), and the rule is back to a lint rule or a review of `package.json`.
- **The hole.** A relative path into a neighbour's `dist/` folder is a plain file path for `tsc` and for `node`, and `exports` is not consulted (C3, C4). The ESLint pattern refused the four relative paths tried. dependency-cruiser sees the resolved file, which for a `dist/` path is the same file an import by name resolves to, so it cannot tell the two apart (C3).
- **dependency-cruiser needs the packages built**: it resolves `@shop/...` through `exports` to `dist/`, with `enhancedResolveOptions` (`exportsFields`, `conditionNames`) in its rule file; without them it reported the imports as unresolvable and checked nothing across packages.
- **Vitest resolves the other packages through `exports` as well**, so `tsc -b` runs before `vitest run`.
- **The hand-made copy of `typeorm`** is a stand-in for what an install with two versions or two peer sets produces; no such install was run.

### Not run for option E

The end-to-end tests under `packages/app/test/` (they are type-checked), the worker program, `tsc -b --watch` and `nest start --watch`, a debugger session and source maps, a Docker image or `pnpm deploy`, a TypeORM command-line run with a path to the migrations, `peerDependencies` in the workspace packages, `dependenciesMeta.injected`, an ES module build, P8 (the files one `require()` loads), an `exports` map with one `"."` entry per area (a barrel), probes S1 and S2, `pnpm -r run build` to its end at this lab's location (B5; R4 ran it on a copy at a shorter path), and a lint rule against imports of undeclared packages.

## Differences from the main lab

- The three source trees were type-checked without `lab/`, so dependency-cruiser's counts differ from the main lab's 92 modules and 230 dependencies, which were counted on `src` only: this lab cruises `src` and `test`.
- ESLint core and dependency-cruiser were run on `src` and `test`, and `eslint.core.config.mjs` got a block for `test/`. In the main lab both ran on `src` only.
- V2 ("an area imports another area's `index.ts`") is "an area imports another area's public file" in options B to D.
- V8 of the main lab is P6 here; V9 is new.

## Not run

- The end-to-end tests under `test/`, the worker program, and a second start per option.
- An ESLint rule about cycles; only dependency-cruiser's `no-circular` was run, as in the main lab.
- Layouts without `index.ts` in `kernel/` and `platform/`.
- A list of public files kept inside each area folder instead of one JSON file, and a check that every entry of `area-public-files.json` names an existing file (no such check was written; S3 shows that the four tools do not notice such an entry).
- The deprecated rules `boundaries/entry-point` and `boundaries/no-private` of eslint-plugin-boundaries. The plugin's documentation says to use `boundaries/dependencies` instead, which is what every rule file here does.
- `nest new` and `nest generate`: they install packages. What they create is taken from the main lab's `out/nest-cli.txt` and from the NestJS documentation.
- Options B to D in an ES module project; only the three imports of `shop/esm-probe/` were run there.
- Load time, memory, and any timing.

## Cleanup

`bash scripts/lab.sh down` removes the container `psurf-postgres` with its anonymous volume, and `bash scripts/lab.sh e-down` the container `pkge-postgres` of option E with its volume. The lab creates no Docker network and no named volume. `node_modules/` and `dist/` are ignored by git and can be deleted (option E has a `node_modules/` in `shop/e-packages/` and one in each of its seven packages, and writes its `*.tsbuildinfo` files inside the `dist/` folders); the packages stay in the pnpm store.
