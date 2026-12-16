# Lab: structuring a Node.js service (TypeScript, Express 5) with several business areas

Run on 2026-12-16. One small service (`shop/`: orders, inventory, payments; two programs, an HTTP API and a worker) plus the alternatives it is compared with (`alt/`). Every scenario script writes one file under `out/`; each claim below was run once, with the smallest scenario that shows it.

The docs written from this lab are under `knowledge/nodejs/express-service/`.

## Environment

| Item | Value |
|---|---|
| OS | Windows 11 x64 |
| Node.js | 24.22.1 (runs `.ts` files directly: type stripping) |
| pnpm | 12.21.0 |
| PostgreSQL | 17.12, Docker image `postgres:17`, container `xsvc-postgres`, `127.0.0.1:56500` |
| Redis | 8.12.0, Docker image `redis:8`, container `xsvc-redis`, `127.0.0.1:56501` |
| Kafka, RabbitMQ | not available: covered from their documentation in the docs, not run |

Ports: everything listens on `127.0.0.1` inside 56500–56549. `netsh interface ipv4 show excludedportrange protocol=tcp` listed no excluded range inside 56500–56549 on the day, so the planned range was used (the command's output is not kept in `out/`; the review ran it again on 2026-12-16 with the same result).

| Port | Used by |
|---|---|
| 56500 | PostgreSQL |
| 56501 | Redis |
| 56510 | the api program |
| 56511 | the fake payment provider |
| 56512, 56513 | in-process servers of the drivers (S2, S3) |
| 56514, 56515 | the module-level app and the lazy-environment app (S3.1, S6.5) |
| 56520 | the app in `shop/src/programs/api/app.test.ts` |
| 56549 | nothing: the "database is down" address of S3.1 |

## Versions (exact, from `pnpm-lock.yaml`; `out/versions.txt`)

| Package | Version | Role |
|---|---|---|
| express | 5.3.0 | HTTP |
| typescript | 7.0.2 | the compiler of `shop/` and `alt/` |
| typescript | 6.0.3 | only for the lint tooling at the lab root (see below) |
| pg | 8.23.1 | PostgreSQL driver |
| node-pg-migrate | 9.0.1 | migrations |
| zod | 4.6.7 | request bodies and configuration |
| ws | 8.23.2 | WebSocket server |
| redis | 6.4.0 | Redis client (node-redis) |
| eslint | 10.17.0 | boundary rule `no-restricted-imports` |
| typescript-eslint | 8.76.0 | the parser ESLint needs for `.ts` files |
| dependency-cruiser | 18.9.1 | import-graph rules and cycles |
| vitest | 5.1.2 | only in `alt/vitest`, for the test-runner comparison |
| envalid, convict, dotenv | 9.0.0, 6.2.5, 18.0.10 | only in `alt/config-libs` |
| @types/node, @types/express, @types/pg, @types/ws | 24.19.5, 5.0.6, 8.23.1, 8.18.2 | types |

Choices and the common alternative of each:

- **Validation: Zod.** One schema gives the run-time check and the static type, and the same library validates request bodies and the environment. Alternatives: Joi, Ajv (JSON Schema), Valibot, class-validator. Weekly downloads 2026-12-08 to 2026-12-14 from `api.npmjs.org/downloads/point/last-week/<name>`: ajv 578,283,520; zod 491,795,540; valibot 40,175,121; joi 36,397,275; class-validator 20,074,333.
- **WebSocket: ws.** Node.js has a built-in WebSocket client and no server; the lab uses the built-in client as the test client.
- **Redis: node-redis (`redis`).** It is the client redis.io recommends for Node.js. Alternative: ioredis.
- **Test runner: `node:test`.** Built in, runs `.ts` files on Node.js 24, nothing to install. Alternative: Vitest (S7.8 shows one run of each, over two different test files; it is not a benchmark).
- **Two TypeScript versions.** typescript-eslint 8.76.0 declares `typescript >=4.8.4 <6.1.0` and refuses TypeScript 7.0 at load (S1.10). The service compiles with 7.0.2; the lab root installs 6.0.3 for the parser only.

Dependency build scripts: **none approved.** `pnpm-workspace.yaml` lists `esbuild: false` under `allowBuilds` (reviewed, not allowed); Vitest ran without it.

## Layout

```text
.
├── README.md
├── package.json, pnpm-workspace.yaml, pnpm-lock.yaml   lab root: one workspace, one lockfile; lint tooling
├── eslint.config.mjs            boundary rules on the import text (no-restricted-imports)
├── .dependency-cruiser.cjs      boundary rules on the resolved import graph, cycles, "the worker reaches no Express"
├── scripts/                     one script per scenario; lib.mjs runs commands and writes out/<name>.txt
├── out/                         what the scripts printed
├── shop/                        the service
│   ├── migrations/              the one migration history of the one database
│   ├── src/
│   │   ├── kernel/              shared kernel: three branded types
│   │   ├── platform/            technical code with no business rule: config, db, http, ws, outbox, redis
│   │   ├── orders/              business area: orders.ts (public), order.ts, events.ts, http.ts, config.ts, internal/
│   │   ├── inventory/           business area: inventory.ts (public), internal/
│   │   ├── payments/            business area: payments.ts (public), config.ts, internal/provider-client.ts
│   │   ├── queries/             read models that join tables of several areas
│   │   └── programs/            api/ (app.ts, config.ts, main.ts), worker/, migrate/: the composition roots
│   ├── tests/                   integration/ (flows across areas), support/ (test database, fake provider)
│   └── lab/                     drivers of the scenarios; naive/ = the alternatives; variants/ = files that must not compile
└── alt/                         the alternatives outside the service
    ├── layers/                  (a) folders by technical layer
    ├── convention/              (b) area folders, nothing checks the boundaries
    ├── references/              TypeScript project references
    ├── packages/, packages-cycle/   workspace packages with an exports map; two packages in a cycle
    ├── lint-ts7/                ESLint + typescript-eslint with TypeScript 7 only
    ├── module-kinds/, aliases/  ESM or CommonJS output; tsconfig paths against package.json imports
    ├── type-cycle/              two files in a cycle with one type-only direction (added by the review)
    ├── engines/, engines-strict/, lockfile-drift/   small workspaces of their own
    ├── config-libs/             envalid, convict, dotenv, the service's loader
    └── vitest/                  two tests of a simplified copy of stock-rules.ts under Vitest
```

## How to rerun (offline once the packages are in the pnpm store)

```sh
node scripts/docker.mjs up                      # the two containers; images must already be present
pnpm install --frozen-lockfile --offline        # at the lab root
(cd alt/packages-cycle && pnpm install --offline)
(cd alt/lockfile-drift && pnpm install --offline)
cd shop && DATABASE_URL=postgres://postgres:lab@127.0.0.1:56500/shop node src/programs/migrate/main.ts && cd ..
node scripts/run-all.mjs                        # or one scenario: node scripts/s3-express.mjs
node scripts/docker.mjs down
```

Two notes for Windows:

- A process cannot deliver `SIGTERM` to another process's handler on Windows. The two programs also treat the IPC message `"shutdown"` like `SIGTERM`, and the scripts start them with `child_process.fork` and send that message.
- The scripts start every child with the Node.js binary that runs the script (`process.execPath`). A `node` command that is a version manager's shim may read `engines` from `alt/engines/package.json` and refuse to start; Node.js itself does not read that field (S7.6).

## Claims, evidence, verdict

| # | Claim | Evidence | Verdict |
|---|---|---|---|
| S1.1 | Layer folders: 5 of 7 files mention stock; the order service writes the stock repository directly, the program compiles, stock ends at -3 | `out/s1-layout.txt` | shown |
| S1.2 | Area folders by convention: a deep import, a test reaching into `internal/` and two import cycles all compile; stock ends at -3 | `out/s1-layout.txt` | shown |
| S1.2 | An import cycle whose names are used only inside functions runs; one whose names are used while modules load throws `ReferenceError: Cannot access 'BASE_PRICE' before initialization` | `out/s1-layout.txt` | shown |
| S1.3 | ESLint `no-restricted-imports` reports the deep import, the cross-area imports and the outside test (5 errors, exit 1); it reports no cycle | `out/s1-layout.txt` | shown |
| S1.4 | dependency-cruiser reports the same boundary violations and both cycles (7 errors, exit 7) | `out/s1-layout.txt` | shown |
| S1.5 | Project references: an unreferenced project is refused (TS6307, TS6059); once referenced, a deep import of its private file builds; a reference cycle is TS6202 | `out/s1-layout.txt` | shown |
| S1.6 | Workspace packages with `exports`: a deep subpath is TS2307 and `ERR_PACKAGE_PATH_NOT_EXPORTED`; an undeclared package is TS2307 and `ERR_MODULE_NOT_FOUND`; a relative path that leaves the package passes both; pnpm only warns about cyclic workspace dependencies | `out/s1-layout.txt` | shown |
| S1.7–S1.9 | The service passes tsc, ESLint and dependency-cruiser; no business area imports another; the worker reaches pg, redis, zod and neither express nor ws; the same reachability rule pointed at the api (control) reports both | `out/s1-layout.txt` | shown |
| S1.10 | typescript-eslint 8.76.0 refuses TypeScript 7.0 when it loads | `out/s1-layout.txt` | shown |
| S2.0 | A pool where a transaction is required, a wiring object without the method, an order id where a SKU is required: TS2345, TS2741, TS2345 | `out/s2-rules.txt` | shown |
| S2.1 | A wrong wiring forced with a cast starts; the first call fails with `TypeError: deps.stock.take is not a function` | `out/s2-rules.txt` | shown |
| S2.2–S2.4 | Body bound to the business type: forged id, total and token are saved and the token is returned. With DTOs: 201, 422 (unknown keys; every wrong field at once), 400, 413, 415, 409, 402, 404. `z.object` drops an unknown key silently, `z.strictObject` refuses it | `out/s2-rules.txt` | shown |
| S2.5–S2.6 | Explicit transaction: a declined payment leaves orders=0, stock 10, outbox 0. AsyncLocalStorage: correct use the same; a call placed above the callback leaves stock 7; a write done by a timer started outside leaves 1 outbox row | `out/s2-rules.txt` | shown |
| S2.7 | The same 5 rows: 1 statement with a JOIN, 6 statements through two public surfaces | `out/s2-rules.txt` | shown |
| S3.1–S3.2 | A module-level app fails at import when the database is down; when two test files import it, both tests pass and the runner reports the second file as failed with `EADDRINUSE`; the factory's test needs neither a database nor a fixed port | `out/s3-express.txt` | shown |
| S3.3 | A rejected promise in an async handler reaches the error middleware; the default handler returns the stack trace unless `NODE_ENV=production`; a floating promise ends the process with exit code 1 after the response | `out/s3-express.txt` | shown |
| S3.4 | `express.json`: 413 `entity.too.large` with `limit` and `length`; 400 `entity.parse.failed`; a non-JSON content type leaves `req.body` undefined | `out/s3-express.txt` | shown |
| S3.5 | `server.close()` refuses new connections, lets the in-flight request finish, and does not complete while a keep-alive connection or a WebSocket is open; `closeIdleConnections()` closes the keep-alive connection, `closeAllConnections()` leaves the WebSocket open, and the close callback runs once the hub has closed the WebSocket with 1001 | `out/s3-express.txt` | shown, one run |
| S3.6 | A client that stops reading: 24.8 MiB queued after 400 broadcasts with no bound; cut off at broadcast 21 with a 1 MiB bound; the reading client gets all 400 either way | `out/s3-express.txt` | shown, one run |
| S4.1–S4.3 | Provider client against the lab's fake provider (`shop/tests/support/fake-provider.ts`, which records a charge when the request arrives): 402 becomes `PaymentDeclined` without a retry; a 100 ms deadline ends the call after 109 ms (one run) although the fake provider recorded the charge; a lost answer retried with one key is 1 charge, without a key 2 charges | `out/s4-edges.txt` | shown |
| S4.4–S4.7 | One history applies once; per-area histories fail on order (`relation "products" does not exist`) or on the order check; two migrators at once: one fails in mode `fail`, both pass in mode `wait` | `out/s4-edges.txt` | shown |
| S4.8 | Both programs together: 201, WebSocket notice, 402, 409, 422, event relayed and applied, both stop with exit code 0, WebSocket close code 1001 | `out/s4-edges.txt` | shown |
| S5.1–S5.2 | Dual write, with the failure between the two writes simulated by an error thrown in `shop/lab/tool.ts` (no process is killed): the event is lost, or one is published for an order that does not exist; with the outbox the row follows the order's transaction | `out/s5-messaging.txt` | shown |
| S5.3–S5.4 | A relay that exits (code 137, lab switch `LAB_CRASH`) after the publish and before marking the row: the next relay sends the event again; a consumer that just applies both counts 6, the idempotent one 3; a consumer that exits before `XACK` gets the entries again and applies nothing twice | `out/s5-messaging.txt` | shown |
| S5.5 | Redis Pub/Sub: 5 of 10 received when the subscriber was away for 5 (`PUBLISH` replied 0); a Stream with a consumer group: 10 of 10 | `out/s5-messaging.txt` | shown |
| S6.1–S6.3 | Six problems in four sections reported in one error, exit 1 (647 ms after the start, one run, Node.js start-up included), nothing listening; the worker starts with two variables; secrets print as `[REDACTED]` in the configuration log | `out/s6-config.txt` | shown |
| S6.4 | A plain string is shown on 10 of 10 printing paths, a class with only `toString` on 5, `Secret` on 0 | `out/s6-config.txt` | shown |
| S6.5–S6.6 | `process.env` at the point of use: starts, health check 200, first order 500. A global config object: `NaN` because the import runs before line 1; a test fails after another test changed the object | `out/s6-config.txt` | shown |
| S6.7 | Of four problems: the service's loader, envalid and convict report 4, each with the schema the lab wrote for it (convict: a custom URL format and `default: null`); dotenv 0 (it does not validate) | `out/s6-config.txt` | shown |
| S7.1–S7.3 | Tests beside the code run from source; the build has 0 test files (3 without the exclude); the built api starts; a schema per test file passes in parallel, shared tables fail in parallel and pass with `--test-concurrency=1` | `out/s7-tests-build.txt` | shown |
| S7.4–S7.5 | `"type": "module"` decides ESM or CommonJS output (the CommonJS case compiles only with `verbatimModuleSyntax` off; with it on: TS1287, TS1295); an extensionless import is TS2835 and `ERR_MODULE_NOT_FOUND`; a `paths` alias compiles and fails at run time; a `#` import works from `dist/`, and from source with `node --conditions=source` (without the flag it resolves to `dist/`) | `out/s7-tests-build.txt`, `out/review-rerun-aliases.txt` | shown |
| S7.6–S7.7 | `engines` mismatch: pnpm warns, fails with `engineStrict: true`, Node.js runs the file; `--frozen-lockfile` refuses a lockfile that no longer matches | `out/s7-tests-build.txt` | shown |
| S7.8 | Vitest brings 69 packages (direct and transitive); one `vitest run` over 2 tests of a simplified copy of `stock-rules.ts` took 808 ms of wall time, one `node --test` over the service's 1 test with 3 assertions took 236 ms. The two test files differ and both figures include process start, so the header "the same two assertions" in the output file is wrong and the figures are not a comparison of speed | `out/s7-tests-build.txt` | shown, one run on one machine |

`out/note-first-depcruise-run.txt` keeps the first dependency-cruiser run over the service as first written: it found a cycle between `orders.ts` and `events.ts` inside the orders area, which was then removed by moving two types to `order.ts`. The first version of the two files was not kept.

`out/review-rerun-aliases.txt` was added by the review on 2026-12-16: the `#app/*` import of `alt/aliases` run from source without `--conditions=source` (it resolves to `dist/`, and fails with `ERR_MODULE_NOT_FOUND` when `dist/` is absent) and with it. The review also ran `scripts/s1-layout.mjs` again; its output differed from `out/s1-layout.txt` only in one pnpm timing line (`Done in 52ms` against `Done in 55ms`), so the first output was kept. `out/review-rerun-type-cycle.txt`, also from the review: dependency-cruiser over `alt/type-cycle` (a cycle in which one direction is `import type`) reports `no-circular` with `tsPreCompilationDeps: true` and nothing with it off, and Node.js runs the two files. The label of S7.8 in `scripts/s7-tests-build.mjs` was corrected by the review and the script was not run again, so a new run prints a header that differs from the one in `out/s7-tests-build.txt`.

## Not run

- Kafka and RabbitMQ: no broker on the machine. The docs take their delivery rules from the official documentation and point to the Go and Rust messaging docs of this repository.
- `SIGTERM` delivery: Windows cannot deliver it to a handler; the shutdown path was run through the IPC message, which calls the same function.
- Load, soak and repeated timing runs. Every timing figure is one run on one machine.
- The service in a container, a TLS listener, several api instances behind a proxy.
- A second run of any scenario for stability, other than the reruns needed while writing the scripts.

## Cleanup

```sh
node scripts/docker.mjs down     # docker rm -f -v xsvc-postgres xsvc-redis
```

`node_modules/`, `dist/`, `dist-*/`, `*.tsbuildinfo` and `work/` are in `.gitignore`. The packages stay in the machine's pnpm store.
