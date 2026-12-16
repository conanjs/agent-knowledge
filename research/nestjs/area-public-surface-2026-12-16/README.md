# Lab: how a business area of a NestJS service declares its public files (2026-12-16)

The main lab of this subtopic, `research/nestjs/service-structure-2026-12-16/`, gives every business area (`src/areas/orders`, `inventory`, `payments`) an `index.ts` that re-exports its public classes: a barrel file. The NestJS documentation advises against barrel files for module and provider classes. This lab runs that layout (option A) beside three layouts without an `index.ts` (options B, C, D), with the same probes on each, so that the docs under `knowledge/nestjs/project-structure/` can compare them. Each output file is one run of its script, on one machine; nothing here is a benchmark. `out/a-barrel.txt` and `out/start-and-unit-tests.txt` are the second run of their scripts: the scripts overwrite their output file, the first outputs were not kept, and nothing here cites them. `out/install.txt` and `out/review-rerun-b-slips.txt` were written by a review of the same day.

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

`bash scripts/lab.sh down` removes the container `psurf-postgres` with its anonymous volume. The lab creates no Docker network and no named volume. `node_modules/` and `dist/` are ignored by git and can be deleted; the packages stay in the pnpm store.
