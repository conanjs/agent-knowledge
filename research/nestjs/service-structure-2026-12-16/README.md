# Lab: structuring a NestJS service with several business areas (2026-12-16)

One small service, `shop/`, with three business areas (`orders`, `inventory`, `payments`), built with NestJS on Express and TypeORM on PostgreSQL, plus the alternatives it is compared with under `alt/`. Every claim in the docs under `knowledge/nestjs/project-structure/` that says "lab" points at a file in `out/`. Each scenario ran once, on one machine; nothing here is a benchmark.

## Environment and versions

| Part | Version |
|---|---|
| Host | Windows 11 x64, Git Bash |
| Node.js | 24.22.1 |
| pnpm | 12.21.0 (the `packageManager` field of `package.json`) |
| TypeScript | 6.0.3, compiled to CommonJS (`"module": "nodenext"`, no `"type"` field) |
| NestJS | `@nestjs/core`, `common`, `platform-express`, `platform-ws`, `websockets`, `testing` 12.6.3 |
| Nest CLI | `@nestjs/cli` 12.0.15, `@nestjs/schematics` 12.0.17 |
| Configuration | `@nestjs/config` 12.1.1, `zod` 4.6.7 |
| Database | `@nestjs/typeorm` 12.0.3, `typeorm` 1.1.4, `pg` 8.23.1; `@nestjs-cls/transactional` 4.0.4 with `nestjs-cls` 7.1.0 for the implicit-transaction comparison |
| Messaging, WebSocket | `ioredis` 6.2.0, `ws` 8.23.2 |
| Validation | `class-validator` 0.15.1, `class-transformer` 0.5.1 |
| Boundary tools | `eslint` 10.17.0, `typescript-eslint` 8.76.0, `eslint-plugin-boundaries` 7.4.5, `dependency-cruiser` 18.9.1 |
| Tests | `vitest` 5.1.2 |
| Config libraries compared | `joi` 18.3.2, `envalid` 9.0.0, `env-var` 8.0.0, `convict` 6.2.5 |
| Docker Engine | 29.9.2 |
| PostgreSQL | 17.12, image `postgres:17` (`sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`) |
| Redis | 8.12.0, image `redis:8` (`sha256:56a1737794e36c3ebe8a4544a8ab421af3ab1a6488fb2238aec228c404933fed`) |

The NestJS, TypeScript and `@types/node` versions are the ones the other NestJS labs of this repository use. On 2026-12-16 the registry also had `@nestjs/core` 12.7.0 and `typescript` 7.0.2; they were not used, so that these results connect to the earlier ones.

## Layout

```
package.json, pnpm-workspace.yaml, pnpm-lock.yaml   the pnpm workspace of the lab
scripts/            lab.sh (entry point), run-*.sh (one per output file), variants/ (files that break one rule each)
out/                the output files
shop/               the service: the final layout
  src/              program roots, areas/, kernel/, platform/, queries/, migrations/
  test/             end-to-end tests, fakes, fixtures, support
  lab/              the lab's drivers (not part of the service)
  eslint.config.mjs, eslint.core.config.mjs, .dependency-cruiser.cjs   the boundary rules
alt/layers/         the same use case in folders by technical layer
alt/references/     three TypeScript projects linked by project references
alt/wspkg/          four pnpm workspace packages with an "exports" map
alt/cycles/         two files that import each other, as CommonJS and as ES modules
alt/paths/          a tsconfig "paths" alias against a package.json subpath import
alt/configlibs/     five configuration libraries on the same wrong input
```

## How to run it again

From this folder, in Git Bash:

```
bash scripts/lab.sh install     # pnpm install --frozen-lockfile --offline
bash scripts/lab.sh up          # starts nsvc-postgres (127.0.0.1:56550) and nsvc-redis (127.0.0.1:56551)
bash scripts/lab.sh structure   # out/structure.txt
bash scripts/lab.sh rules       # out/rules.txt
bash scripts/lab.sh edges       # out/edges.txt
bash scripts/lab.sh messaging   # out/messaging.txt
bash scripts/lab.sh config      # out/config.txt
bash scripts/lab.sh tests       # out/tests.txt
bash scripts/lab.sh down        # removes the two containers and their volumes
```

- **Offline.** Every part above runs without the network once the pnpm store holds the packages of `pnpm-lock.yaml` and the two images are present. On a machine that has never installed them, run `pnpm install --frozen-lockfile` once (it downloads from `registry.npmjs.org` only).
- **The one part that needs the network:** `bash scripts/lab.sh nest-cli` (`out/nest-cli.txt`). `nest generate app` turns the generated project into a monorepo and runs the package manager in it, which installs that project's own dependency set from the registry; what it put on disk is listed in `out/nest-cli-mono-packages.txt`. That file has 585 lines, and 585 is not an exact package count: the script lists the folder names under `node_modules/.pnpm` cut at the first `_`, so two folders of one package version with different peer sets are one line, and 19 lines are cut-off names without a version (`string` stands for `string_decoder`, `@types+babel` for the `@types/babel__*` packages, and pnpm shortens long folder names). The file holds package names and versions only. It was not regenerated in the review, because that needs the network. The generated projects live under `shop/tmp/`, which is ignored by git.
- **Ports.** All on 127.0.0.1 inside 56550 to 56599: 56550 PostgreSQL, 56551 Redis, 56560 to 56564 the programs and fakes of the lab. `netsh interface ipv4 show excludedportrange protocol=tcp` listed no excluded range that overlaps it on the lab machine.
- **Build scripts.** No dependency build script was approved: `pnpm-workspace.yaml` has no allow list.
- **Paths.** `scripts/clean.sh` replaces the machine's path to this folder with `<lab>` in every output file.

## Claims, evidence, verdict

### `out/structure.txt`: layout and boundaries

| # | Claim | Verdict |
|---|---|---|
| S1 | In the final layout an area imports only `kernel` and `platform`; the type check, both ESLint configurations and dependency-cruiser pass on it | Holds: the import summary, four exits 0 |
| S2 | In folders by technical layer one module holds every provider, and the orders service writes the stock repository past the stock rule | Holds: `201`, then `onHand: -5`; "order" files in 5 folders |
| S3 | TypeScript accepts every boundary violation (v1 to v8); the ESLint boundaries plugin, core `no-restricted-imports` and dependency-cruiser each refuse v1 to v7; only dependency-cruiser reports the cycle inside one area (v8; neither ESLint configuration holds a rule about cycles, so their exit 0 means "not checked"); with `tsPreCompilationDeps: false` dependency-cruiser misses the type-only import | Holds |
| S4 (W1 to W10) | A provider that is not exported cannot be injected (`UnknownDependenciesException` at start), but listing the class again builds a second instance, and `new` works; an interface cannot be a token; a port is bound in a module the consuming area imports, with `useExisting`; `useClass` builds a second adapter; a wrong binding without `bindPort()` fails at the first call; two services in one module that each inject the other through a port still form an instance cycle (`CircularDependencyException` at start) | Holds |
| S5 | A CommonJS cycle gives `undefined` and a warning, an ES module cycle a `ReferenceError`; two Nest modules in two files that import each other fail with `UndefinedModuleException` until both sides use `forwardRef()`; dependency-cruiser reports both pairs | Holds |
| S6 | Project references refuse an import of a project that is not referenced (TS6307), accept a deep import of a referenced project, and refuse a reference cycle (TS6202) | Holds |
| S7 | With workspace packages, an undeclared dependency and a deep import both fail at type check and at run time (`MODULE_NOT_FOUND`, `ERR_PACKAGE_PATH_NOT_EXPORTED`) | Holds |
| S8 | Another module can register inventory's entity with `TypeOrmModule.forFeature` and write its table; Nest starts | Holds: `on_hand: -5` |

### `out/rules.txt`: the six rules

| # | Claim | Verdict |
|---|---|---|
| R4.1 | With `whitelist`, `forbidNonWhitelisted` and `transform`, unknown fields, wrong types and several problems give one 400 that lists them; a body over the limit gives 413 | Holds |
| R4.2 | Business refusals map to 422, 404, 409, 402 and 503; an unexpected error gives a 500 with no detail; a refused order leaves no row | Holds |
| R4.3 | A body bound to the entity lets the client set `totalCents` and `paymentToken`; a wrong type gives 500; the entity as JSON shows the payment token | Holds |
| R4.4 | In a probe with one controller and two root modules (`shop/lab/global-pipe.ts`, not the service's root module), the application a test builds from the module that leaves the pipe to `main.ts` has no pipe; the one whose module provides `APP_PIPE` has it | Holds: 201 against 400 |
| R5.1 to R5.3 | With the transaction passed explicitly a declined order leaves nothing; with an unbranded parameter or with `@Transactional()`, one call on the pool keeps the stock change (10 to 3) | Holds |
| R6 | The read model returns 5 rows in 1 statement; the loop over two facades needs 6 | Holds |
| T1 to T3 | The branded `Tx` and `bindPort()` turn two wiring mistakes into compile errors; an area's private function, a `private` member and a `#private` field are refused, bracket access to a `private` member is not | Holds |

### `out/edges.txt`: transports and integrations

| # | Claim | Verdict |
|---|---|---|
| E1 | After 300 broadcasts of 64 KiB sent with `send()` on every client of the `ws` server, the server holds 19,410,200 bytes for the one client that stopped reading; the lab's helper `boundedBroadcast`, given a limit of 1 MiB, closes that client with code 1013 at broadcast 21 and sends it nothing more (1,049,212 bytes were still queued for it 300 ms after the last broadcast). The limit, the check and the code are the helper's; the `WsAdapter`'s own `maxSendBufferSize` (128 MiB by default) was not reached and not tested | Holds, one run |
| E2 | `app.close()` with `new WsAdapter(app)` ends the two clients with code 1006; with `gracefulShutdown: true` they receive 1001 | Holds, one run each |
| E3 | A program that imports an area with a gateway and sets no WebSocket adapter exits at `init()`, because Nest then asks for its default driver, `@nestjs/platform-socket.io`, which the lab does not install (the case with that package installed was not run); under `createApplicationContext` it starts and the gateway's `afterInit` never runs; a failing listener does not fail the use case | Holds |
| E4 | The provider client: approved, declined without a retry, a timeout after about 100 ms, a lost answer retried with the same key gives 1 charge, without a key 2 | Holds |
| E5 | The API program loads 110 packages, the worker 39; the worker loads no `express`, `ws` or `class-validator`. Counted by `shop/lab/child-loaded.ts` as distinct package names among the file paths in `require.cache` after the start (API: `setUpApi()` and `init()`; worker: `createApplicationContext()`); a file loaded only through `import` may be missing from that cache, so the two numbers are one comparison, not exact totals | Holds, one run each |
| E6 | A history per area fails when run in the wrong order; the one history applies in order and is idempotent | Holds |

### `out/messaging.txt`: outbox, relay, consumers

| # | Claim | Verdict |
|---|---|---|
| M1, M2 | In two probes that insert an order row and publish by hand (`shop/lab/messaging.ts`; the service's use case never publishes): a publish inside the transaction survives the rollback; a publish after the commit is lost when the publisher points at a port where no broker listens | Holds |
| M3 | The outbox row is written with the order and not with a declined one; while Redis is paused the row stays unsent and the relay call waits | Holds |
| M4 | A relay killed between the publish and the mark publishes the same event twice | Holds: 2 entries, 1 event id |
| M5 | A naive consumer counts 4 units for one order of 2; the idempotent one counts 2 | Holds |
| M6 | A consumer killed before `XACK` leaves 1 pending entry; after a restart under the same name it is read again and not applied twice | Holds |
| M7 | Pub/Sub delivers nothing to a subscriber that connects later; a stream delivers every entry to each group and each entry to one consumer of a group | Holds |

### `out/config.txt`: configuration

| # | Claim | Verdict |
|---|---|---|
| C1 | One loader reports the four wrong variables of four sections in one error | Holds |
| C2 | The API reads 16 variables, the worker 10 with other prefixes; both exit with code 1 and no Nest log line when a variable is wrong. The output prints the commands as `node dist/main.js` and `node dist/worker.js`; the driver started the same entry files from the lab's own build, `dist-lab/src/` | Holds |
| C3 | A `Secret` prints `[REDACTED]` through `util.inspect`, `JSON.stringify`, a template string and the Nest logger; a class with a TypeScript `private` field and only `toString()` leaks through two of them | Holds |
| C4 | `process.env` read at the point of use turns a missing or mistyped number into `NaN` and the limit stops limiting | Holds |
| C5 | With `ConfigModule.forRoot()` and no `validationSchema`, `ConfigService.get<number>()` of an environment variable returns a string; a mistyped key returns `undefined`; `getOrThrow()` throws at the first call | Holds |
| C6 | Validation inside two `registerAs()` factories (orders with one wrong variable, payments with two) reports the orders problem only (1 of 3 problems) | Holds, one run |
| C7 | `validationSchema` reports all 3; `forRoot()` returns a promise and the error surfaces when the application is created | Holds |
| C8 | A configuration object built at import keeps the first value; `loadSettings(vars)` gives each caller its own | Holds |
| C9 | Problems reported of 3 by five libraries: zod 3, Joi 1 by default and 3 with `abortEarly: false`, envalid 3, env-var 1, convict 3. The env-var figure is for three accessors called in one `try`: each accessor throws on its own | Holds |

### `out/tests.txt`: tests and build

| # | Claim | Verdict |
|---|---|---|
| U1 | Seven unit tests in three spec files beside the code pass with no database | Holds |
| E1, E2 | Two end-to-end files pass in parallel with a schema each and leave none behind; on one shared schema all three tests fail | Holds. `out/tests.txt` does not show why they fail; the review re-run `out/review-rerun-e2-shared-schema.txt` shows three assertion failures caused by the other file's rows |
| B1 to B3 | The build holds 73 files and no spec; without the exclude it holds 3 compiled specs that require `vitest`; with `test/` included the entry file moves to `dist/src/main.js` | Holds |
| B4 | `nest build` produces the same file list as `tsc -p tsconfig.build.json` | Holds |
| B5 | A `paths` alias compiles with `tsc` and fails at run time; a `#` subpath import and a relative import run; `nest build` rewrites the alias | Holds |
| B6 | `pnpm install --frozen-lockfile` fails with `ERR_PNPM_OUTDATED_LOCKFILE` after the manifest changed | Holds |

### `out/nest-cli.txt`: what the Nest CLI generates

| # | Claim | Verdict |
|---|---|---|
| N1, N2 | `nest new` defaults to an ES module project with Vitest; `--type cjs` gives Jest; both put `*.spec.ts` beside the code, the e2e spec in `test/`, and exclude specs in `tsconfig.build.json` | Holds |
| N3 | `nest generate app` moves the project to `apps/`, sets `monorepo: true` and the Rspack builder, adds four build packages and runs the package manager | Holds |
| N4 | `nest generate library` creates `libs/<name>/src/index.ts` and a `paths` alias for the library and for every file under it | Holds |
| N5 | An application imports a file the library's `index.ts` does not export, and the build succeeds | Holds |

## Review re-runs (2026-12-16)

Two more output files come from the review of this lab, run on the same machine and versions, once each:

| File | What it shows |
|---|---|
| `out/review-rerun-own-index.txt` | A file of an area that imports its own area's `index.ts`. With `orders.controller.ts` importing `./index`, `tsc` and both ESLint configurations exit 0 and dependency-cruiser reports the cycle `index.ts → orders.module.ts → orders.controller.ts → index.ts` (exit 1). A new file that imports `./index` and that nothing imports is accepted by all four tools |
| `out/review-rerun-e2-shared-schema.txt` | E2 again with the failure reasons: 2 summaries where 1 was expected, 3 orders where 2 were expected, `on_hand` 3 where 4 was expected |

Both were produced by hand with the commands printed in the files, not by a `scripts/run-*.sh` script.

## Shortcuts in the lab's code

Two things in `shop/` keep the example small and are not advice; the docs say so where they describe them.

- `setUpApi()` in `shop/src/api.setup.ts` calls `app.enableShutdownHooks()`, so the end-to-end test applications call it too. `knowledge/nestjs/best-practices.md` (`NB-14`) says to call it once, in `main.ts`.
- `OrdersService.place()` calls the payment provider inside the order's database transaction. `knowledge/nestjs/concurrency/transactions-and-unit-of-work.md` advises no network calls inside a transaction.

## Not run

- Kafka and RabbitMQ: no image for them was allowed on the lab machine. The docs cover them from their official documentation and point to the Go and Rust labs of this repository.
- Shutdown by a signal (`SIGTERM`, `SIGINT`): every shutdown here is a call of `close()`. The lab ran on Windows, where NestJS documents limited signal support.
- `engines` enforcement: on the lab machine the `node` command is a version manager's launcher that reads `engines` itself, so a run would not have shown what pnpm or Node.js do.
- Load, soak and timing comparisons. The two durations in `out/edges.txt` (a timeout of about 100 ms, slowest broadcast call) are single observations.
- The monorepo project was built with the Rspack builder only; its `tsc` builder was not run.
- A cycle rule in ESLint, the `WsAdapter`'s `maxSendBufferSize` limit, a gateway with `@nestjs/platform-socket.io` installed, and a `paths` alias under a test runner.

## Cleanup

`bash scripts/lab.sh down` removes the containers `nsvc-postgres` and `nsvc-redis` with their anonymous volumes. The lab creates no Docker network and no named volume. `node_modules/`, `dist/`, `dist-lab/` and `shop/tmp/` are ignored by git and can be deleted; the packages stay in the pnpm store.
