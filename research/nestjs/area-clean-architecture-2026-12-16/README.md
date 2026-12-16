# Lab: Clean Architecture rings inside one business area of a NestJS service (2026-12-16)

The earlier lab `research/nestjs/area-public-surface-2026-12-16/` compared ways to mark the public files of a business area (`src/areas/orders`, `inventory`, `payments`) of one NestJS service. This lab takes its layout D (`shop/d-internal/`: no `index.ts` in an area, private files under `internal/`) and applies the rules of Robert C. Martin's "The Clean Architecture" inside one area, `orders`: a domain ring, a use-case ring and an outer ring, with import rules that three tools check. The other two areas stay flat, exactly as they were. Each output file is one run of its script on one machine; nothing here is a benchmark.

Terms used below: a **ring** is one of the concentric layers of Clean Architecture; the **dependency rule** says an import may only point from an outer ring to an inner one; a **port** is an interface that an inner ring declares and an outer ring implements; a **use case** is one class of the application ring that carries out one request; an **adapter** is a class of the outer ring that converts between the use cases and something outside (HTTP, the database).

## What was changed, starting from `shop/d-internal`

| Part | Change |
|---|---|
| `src/areas/orders/` | Rewritten: `domain/` (a plain `Order` class and two rule functions), `application/` (two use cases, their ports, an output model), `adapters/` (HTTP, WebSocket, persistence, outbox), and three files directly in the folder (`orders.module.ts`, `orders.ports.ts`, `orders.config.ts`). `orders.service.ts`, `internal/orders.store.ts` and `internal/` are gone |
| `src/areas/inventory/`, `src/areas/payments/` | Unchanged, byte for byte (`out/p7-mixed-service.txt`) |
| `src/kernel/transaction.ts` (new), `src/kernel/index.ts` | `TransactionHandle`: an opaque type for "an open transaction", so that a use case can hold one without naming TypeORM |
| `src/platform/database/tx.ts`, `index.ts` | `Tx` is now `EntityManager & TransactionHandle` (it had a brand of its own), and `asTx()` turns a handle back into a `Tx` |
| `src/api.module.ts`, `src/worker.module.ts`, `test/` | Unchanged. `bindPort(StockReserver, InventoryService)` still compiles |
| `.dependency-cruiser.cjs`, `eslint.config.mjs`, `eslint.core.config.mjs` | The rule "`internal/` is private" became "every subfolder of an area is private"; three (dependency-cruiser), three (plugin) and five (ESLint core) ring rules were added |

`src/kernel/index.ts` and the `index.ts` files under `src/platform/` are kept as in the earlier labs. No area has an `index.ts`, and there is no list file of public files.

## The design under test

- **Public surface, by place.** A file directly in `src/areas/<area>/` is public; every subfolder is private, whatever its name. One pattern serves the flat areas (`internal/`) and the area with rings (`domain/`, `application/`, `adapters/`).
- **Rings, by place.** `domain/` imports its own files and `kernel/`. `application/` and the area's `*.ports.ts` files import `domain/`, each other and `kernel/`. Neither imports a package, a Node.js module or `platform/`. Everything else in the area (`adapters/`, the module, the config) is the outer ring and may import all of them, Nest and TypeORM.
- **Ports.** The ports to other areas (`StockReserver`, `PaymentGateway`) are abstract classes in `orders.ports.ts`: the program root must import them to bind them, so they lie in the public place, and they are part of the application ring by their file name. The ports the area serves itself (`UnitOfWork`, `OrderRepository`, `OrderEventPublisher`, `OrderNotifier`) are TypeScript interfaces in `application/ports.ts`.
- **Use cases.** `PlaceOrder` and `ListRecentOrders` are plain classes with no decorator. `orders.module.ts` registers each with `useFactory` and `inject`. They return a plain `OrderView`; the controller turns it into the response.
- **An area without rules keeps no rings.** The ring rules match by folder name, so `inventory` and `payments` are not touched by them.

## Environment and versions

The versions of the earlier lab, from the same `pnpm-lock.yaml` (a byte-for-byte copy; `package.json`, `pnpm-workspace.yaml` and `shop/package.json` are copies too). No dependency was added.

| Part | Version |
|---|---|
| Host | Windows 11 x64, Git Bash (GNU grep 3.0) |
| Node.js | 24.22.1 |
| pnpm | 12.21.0 |
| TypeScript | 6.0.3, compiled to CommonJS (`"module": "nodenext"`, no `"type"` field) |
| NestJS | `@nestjs/core`, `common`, `platform-express`, `platform-ws`, `websockets`, `testing` 12.6.3 |
| Database | `@nestjs/typeorm` 12.0.3, `typeorm` 1.1.4, `pg` 8.23.1 |
| Boundary tools | `eslint` 10.17.0, `typescript-eslint` 8.76.0, `eslint-plugin-boundaries` 7.4.5, `dependency-cruiser` 18.9.1 |
| Tests | `vitest` 5.1.2 |
| Docker Engine | 29.9.2 |
| PostgreSQL | 17.12, image `postgres:17` |

## Layout

```
package.json, pnpm-workspace.yaml, pnpm-lock.yaml   the pnpm workspace; shop/ is its one package
scripts/   lab.sh (entry point), lib.sh, clean.sh, run-start.sh (P1, P4), run-rings.sh (P2), run-boundary.sh (P3),
           run-inner.sh (P5), run-cost.sh (P6), run-mixed.sh (P7), run-wiring.sh (P8),
           fake-provider.cjs (a stand-in payment provider), plain-provider-probe.cjs (W3 of P8)
out/       the output files; review-rerun-*.txt are an independent reviewer's re-run (see "Review re-run")
shop/      the service: package.json, tsconfig.json, tsconfig.build.json, vitest.config.mts, the three rule files, src/, test/
```

## How to run it again

From this folder, in Git Bash:

```
bash scripts/lab.sh install    # out/install.txt: pnpm install --frozen-lockfile --offline
bash scripts/lab.sh up         # starts the container clean-postgres on 127.0.0.1:56700
bash scripts/lab.sh start      # out/p1-build-tests-start.txt     (P1 and P4)
bash scripts/lab.sh down       # removes the container and its volume
bash scripts/lab.sh rings      # out/p2-ring-rules.txt            (P2)
bash scripts/lab.sh boundary   # out/p3-area-boundary.txt         (P3; not at the same time as rings: one source tree)
bash scripts/lab.sh inner      # out/p5-inner-rings-imports.txt   (P5)
bash scripts/lab.sh cost       # out/p6-cost.txt                  (P6; reads the earlier lab's d-internal tree)
bash scripts/lab.sh mixed      # out/p7-mixed-service.txt         (P7)
bash scripts/lab.sh wiring     # out/p8-wiring.txt                (P8)
```

- **Offline.** Nothing was downloaded. The first install of this lab took the 401 packages of the lockfile from the pnpm store (`Packages: +401`, `downloaded 0`); its output was not kept. `out/install.txt` is the second install, run through the script, and reports "Already up to date". The `postgres:17` image was present.
- **Ports.** All on 127.0.0.1: 56700 PostgreSQL, 56710 the API program, 56719 the stand-in payment provider.
- **Paths.** `scripts/clean.sh` replaces the machine's path to the repository with `<repo>` in every output file.
- **How a probe works.** A probe adds one to three files to `shop/` (or edits one line of `orders.module.ts`), runs the tools and removes the files again. Each tool gets one line: its exit code and its first error. Exit 0 means the tool accepted the tree. The last section of each file shows the tree clean again.
- **Before the scripted runs.** The three rule files were written against about fifteen trial imports typed by hand, and two patterns of the plugin's rule file were corrected then (see "Surprises"). Those trial outputs were not kept; every result below is from the scripted run.

## Results

The four tools are, in order: `tsc` (type-check, `tsconfig.json`), ESLint with eslint-plugin-boundaries (`eslint.config.mjs`), ESLint core `no-restricted-imports` (`eslint.core.config.mjs`), dependency-cruiser (`.dependency-cruiser.cjs`). The numbers are exit codes: 0 accepted, 1 or 2 refused.

### P1 and P4: build, unit tests, one start (`out/p1-build-tests-start.txt`)

| Step | Result |
|---|---|
| `tsc -p tsconfig.build.json` | exit 0; 78 files in `dist/` (the earlier lab's d-internal tree: 70) |
| The compiled use case `place-order.js` | Two `require()` calls: `../domain/order` and `./order-view`. 0 files with `__decorate` or `__metadata` under `dist/areas/orders/domain` and `application`; 8 under `adapters` |
| `vitest run` | 4 files, 10 tests passed (3 new in `domain/order.spec.ts`, 3 in `application/place-order.spec.ts`, which replace the 3 of `orders.service.spec.ts`) |
| P4: the two spec files of the inner rings | Their imports are `vitest`, `kernel` and files of `domain/` and `application/`; 0 lines with `createTestingModule`, `@nestjs`, `typeorm` or `reflect-metadata`; 6 tests passed when run alone |
| `node dist/migrate.js` | applied the four migrations |
| `node dist/main.js` on PostgreSQL 17.12 | "Nest application successfully started", 15 log lines "dependencies initialized", 3 routes mapped |
| `GET /orders`, `GET /order-summaries` (the two requests of the earlier lab) | 200 `[]` and 200 `[]` |
| `POST /orders {"sku":"pen","qty":2}` | 201 `{"id":1,"sku":"pen","qty":2,"total_cents":300}`; orders 0 to 1, pen on hand 10 to 8, outbox 0 to 1 |
| `POST /orders {"sku":"pen","qty":7}` (1,050 is over the provider's limit of 1,000) | 402 `payment_declined`; orders 1, pen 8, outbox 1: nothing written |
| `POST /orders {"sku":"pen","qty":101}` (the limit is 100) | 422 `qty_over_limit`; nothing written |
| The stored row and the outbox row | `1|pen|2|300|ch_1` and `orders.order-placed.v1|{"qty": 2, "sku": "pen", "orderId": 1, "totalCents": 300}` |

The three `POST` requests go beyond the earlier lab's two requests; they need a seeded `stock` table and `scripts/fake-provider.cjs`.

### P2: the ring rules (`out/p2-ring-rules.txt`)

| Probe | `tsc`, plugin, ESLint core, dependency-cruiser |
|---|---|
| R1 domain imports application | 0, 1, 1, 1 |
| R2 domain imports adapters | 0, 1, 1, 1 |
| R3 domain imports `@nestjs/common` | 0, 1, 1, 1 |
| R4 domain imports `typeorm` | 0, 1, 1, 1 |
| R5 application imports adapters | 0, 1, 1, 1 |
| R6 application imports `@nestjs/common` | 0, 1, 1, 1 |
| R7 application imports `typeorm` | 0, 1, 1, 1 |
| R8 application imports `pg` | 2, 1, 1, 1 (`tsc`: TS7016, the lockfile has no type declarations for `pg`; not a ring check) |
| R9 domain imports `node:crypto` | 0, 1, 1, 1 |
| R10 application imports `platform/database` (type-only) | 0, 1, 1, 1 |
| R11 application imports the area's `orders.config.ts` | 0, 1, 1, 1 |
| R12 application imports adapters, type-only | 0, 1, 1, 1 |
| R13 a `*.ports.ts` file in the area folder imports `typeorm` | 0, 1, 1, 1 |
| R14 a unit test of the application ring imports `@nestjs/testing` | 0, 1, 1, 1 |
| A1 application imports domain; A2 application imports `orders.ports.ts`; A3 domain imports kernel; A4 an adapter imports application, domain, platform, `@nestjs/common` and `typeorm`; A5 a private file of the flat area `inventory` imports `typeorm` and `@nestjs/common` | 0, 0, 0, 0 each |

### P3: the area boundary with the place-based marker (`out/p3-area-boundary.txt`)

| Probe | `tsc`, plugin, ESLint core, dependency-cruiser |
|---|---|
| B1 `inventory` imports `orders/domain/order` | 0, 1, 1, 1 |
| B2 `inventory` imports the public `orders/orders.ports` | 0, 1, 1, 1 |
| B3 a program root imports the use case `orders/application/place-order` | 0, 1, 1, 1 |
| B4 a program root imports `orders/adapters/persistence/order.row` | 0, 1, 1, 1 |
| B5 a program root imports `inventory/internal/inventory.store` (flat area) | 0, 1, 1, 1 |
| B6 a file under `test/` imports `orders/domain/order` | 0, 1, 1, 1 |
| B7 a new subfolder `orders/rules/` that no rule file names, imported by a program root | 0, 1, 1, 1 |
| C1 a program root imports the three public files of orders | 0, 0, 0, 0 |
| F1 a helper `pricing.ts` saved directly in `areas/orders/`, imported by a program root | 0, 0, 0, 0: public at once, no tool objects |
| F2 that helper imports `typeorm` | 0, 0, 0, 0: the area folder is outside the inner rings |
| F3 a use case imports that helper | 0, 1, 1, 1 |
| F4 a file `pricing.ports.ts` saved in the area folder, imported by a program root and by a use case | 0, 0, 0, 0: public and part of the application ring by its name |

### P5: what the inner rings import (`out/p5-inner-rings-imports.txt`)

Eight files were searched (`domain/`, `application/`, `orders.ports.ts`). `grep` found no import of `@nestjs`, `typeorm` or `pg` (exit 1), and no decorator, `reflect-metadata`, `node:` module, `process.env`, `new Date`, `Date.now`, `Math.random` or `randomUUID` (exit 1). The six files that are not unit tests import six sources: `../../../kernel`, `../../kernel`, `../domain/order`, `../orders.ports`, `./order-view`, `./ports`. The two spec files add `vitest`. For comparison, the outer ring of the area imports `@nestjs/common` (7 import statements), `typeorm` (3), `@nestjs/typeorm`, `@nestjs/websockets`, `class-validator`, `ws` and `zod` (1 each).

### P6: the cost (`out/p6-cost.txt`)

| | Flat (`d-internal` of the earlier lab) | Rings |
|---|---|---|
| Files of the orders area | 13 | 21 |
| Lines | 343 | 553 |
| Without the unit tests: files, lines | 12, 285 | 19, 481 |
| `orders.module.ts` | 26 lines, 9 imports, no `useFactory` | 59 lines, 14 imports, 2 `useFactory` |
| Per place | 5 files in the area folder, 8 under `internal/` | `domain/` 2 files, 82 lines; `application/` 5, 148; `adapters/` 11, 230; the area folder 3, 93 |
| `.dependency-cruiser.cjs`, `eslint.config.mjs`, `eslint.core.config.mjs` (lines) | 37, 47, 33 | 63, 65, 32 |
| Outside the area | | 1 new file (`kernel/transaction.ts`, 9 lines) and 3 changed (`kernel/index.ts`, `platform/database/tx.ts`, `platform/database/index.ts`); `api.module.ts`, `worker.module.ts`, `inventory.service.ts`, `payments.service.ts` and `test/` unchanged |

Lines include comments and blank lines. The lab's files keep long lines (up to about 300 characters in the rule files and `orders.module.ts`), so a line count understates a formatter's output.

### P7: the mixed service (`out/p7-mixed-service.txt`)

`inventory` has 3 public files and one private subfolder (`internal/`), `orders` 3 public files and three private subfolders (`adapters/`, `application/`, `domain/`), `payments` 3 public files and `internal/`. 36 files under `src/areas/`, no `index.ts`. `inventory` and `payments` differ in 0 files from the earlier lab's tree. On the clean tree all four tools exit 0 (dependency-cruiser: 106 modules, 268 dependencies).

### P8: what is and is not checked in the wiring (`out/p8-wiring.txt`)

| Probe | Result |
|---|---|
| W1 the factory passes the feed where the repository belongs | `tsc` exit 2, TS2345: the factory's typed parameters are checked against the use case's constructor |
| W2 two entries of the `inject` array change places (`StockReserver`, `PaymentGateway`) | `tsc` exit 0. Nest types the factory as `useFactory: (...args: any[]) => T \| Promise<T>`, so the order of `inject` is not compared with the factory's parameters. The author did not start the program with this change; the review re-run did (S1) |
| W3 a class without a decorator, listed as `providers: [Repository, UseCase]` (plain JavaScript, Nest 12.6.3) | Starts; the instance's constructor argument is `undefined`. Behind `useFactory` with `inject` it is the `Repository` instance |
| W4 a program root binds `StockReserver` to `PaymentsService` | `tsc` exit 2, TS2345 (`bindPort` compares the shapes) |
| W5 a use case passes a plain object where a `TransactionHandle` is expected | `tsc` exit 2, TS2353 |

## Surprises and compromises

- **The transaction handle.** In the flat area, the port `StockReserver.take(tx: Tx, …)` named `Tx`, a TypeORM `EntityManager` from `platform/database`. An application ring that imports no package cannot name it. The lab moved the brand to the kernel as `TransactionHandle` (an interface with one unexported symbol key and no other member) and made `Tx = EntityManager & TransactionHandle`. The use case receives a handle from its `UnitOfWork` port and passes it on; adapters call `asTx(handle)`. `inventory.service.ts` still declares `take(tx: Tx, …)` and still binds to the port, because TypeScript compares method parameters in both directions. The cast inside `asTx()` is not checked: it is sound only because `inTransaction()` is the one place that makes handles in the program's code. `application/place-order.spec.ts` makes a fake handle with `as unknown as TransactionHandle`, and the review re-run (H2) showed that no tool refuses that cast in a use case.
- **The kernel grew by one type** that is not a business value. The alternative, an adapter class in the program root that converts an orders-owned handle into a `Tx`, was not run.
- **`orders.config.ts` is not readable from a use case** (R11): the module's factory passes `{ maxQty: config.maxQty }`, typed by the domain's `OrderLimits`.
- **The adapters ring and the frameworks ring are one ring here.** `adapters/` holds classes with `@Controller()`, `@Injectable()`, `@WebSocketGateway()` and `@Entity()`. No rule separates "interface adapters" from "frameworks and drivers", and no rule forbids an adapter to import the area's module; the author did not probe it. The review re-run did (M1, M2): a new adapter file that imports the module passes all four tools, and only when the module also imports that adapter does dependency-cruiser report a cycle.
- **`inject` order is unchecked** (W2), and **a plain class listed without a factory starts with `undefined` arguments** (W3).
- **eslint-plugin-boundaries needed two options** for the ring policies: `checkInternals: true` (the rings are inside one element) and `checkAllOrigins: true` (packages and Node.js modules). Two glob patterns were wrong at first: `!(domain|application)/**` also matched a file directly in the area folder, so the import of `../orders.ports` was refused on the clean tree (fixed: `!(domain|application)/**/*`); and `source: '!(vitest)'` did not match `@nestjs/testing`, a name with a slash (fixed: `['!(vitest)', '*/**']`).
- **ESLint core's patterns compare text.** Its domain rule refuses every import path that starts with `../` and does not lead to `kernel`, so a nested folder under `domain/` could not import its parent folder. The lab's `domain/` is flat; the author ran no nested case. The review re-run did (N1): ESLint core refused `../order` from `domain/pricing/`, the plugin and dependency-cruiser accepted it.
- **`tsc` refused one probe, R8**, for a reason outside the rings (no type declarations for `pg`).

## What was not run

- The end-to-end tests under `test/` (they are type-checked and linted, not executed).
- The worker program (`dist/worker.js`), Redis, the outbox relay, the WebSocket gateway with a client.
- `nest build`, `nest start`, `nest new`, `nest generate`; an ES module build; Jest; SWC.
- Option E of the earlier lab (each area a workspace package) with rings inside a package.
- By the author: a start of the program with the `inject` order of W2, a cycle between an adapter and the module, a nested folder under `domain/`. The review re-run below ran each once.
- A second area with rings, a fourth area (ESLint core's rule between areas still spells the three names out, as in the earlier lab).
- Any timing or memory measurement, and any second run of a probe (the review re-run repeated the install, the clean-tree run and the unit tests once, and no probe of P2, P3 or P8).

## Review re-run (independent reviewer, 2026-12-16)

A reviewer who did not write the lab ran it once more on the same machine and versions, with scripts of their own that are not kept here; the outputs are `out/review-rerun-*.txt`. Nothing under `scripts/` or `shop/` was changed.

| File | What ran | Result |
|---|---|---|
| `review-rerun-install.txt` | `bash scripts/lab.sh install` with no `node_modules` present | exit 0, `Packages: +401`, offline |
| `review-rerun-clean-tree.txt` | `scripts/run-mixed.sh` | The four tools exit 0; 106 modules, 268 dependencies; the same lines as `p7-mixed-service.txt` |
| `review-rerun-unit-tests.txt` | `vitest run` | 4 files, 10 tests passed |
| `review-rerun-probes.txt` N1 | A file in a new folder `domain/pricing/` imports `../order` | `tsc` 0, plugin 0, ESLint core 1, dependency-cruiser 0: ESLint core's text pattern refuses an import that stays inside `domain/` |
| N2, N3 | The same file imports `kernel/`; imports `application/order-view` | 0, 0, 0, 0; and 0, 1, 1, 1 |
| N4 | A file in `domain/` imports `./pricing/n4b` | 0, 0, 0, 0 (the second try; in the first the reviewer's script had not written the imported file, so `tsc` reported TS2307 and dependency-cruiser an unresolved path) |
| M1 | A new file `adapters/http/m1.ts` imports `../../orders.module` | 0, 0, 0, 0: no rule forbids an adapter to import the module |
| M2 | The same import added to `adapters/ws/orders.feed.ts`, which the module imports | 0, 0, 0, and dependency-cruiser exit 2 with two `no-circular` errors: only the cycle rule reports it |
| G | `notInner` in `eslint.config.mjs` put back to `'!(domain\|application)/**'` | The plugin exits 1 on the clean tree: `application/place-order.ts` 3:52, the import of `../orders.ports`. This reproduces the first pattern mistake of "Surprises", whose first output was not kept |
| H1 | A use case passes a variable `{ name: … }` (not an object literal) as the handle | `tsc` exit 2, TS2345 |
| H2 | The same value behind `as unknown as TransactionHandle` | 0, 0, 0, 0: a handle can be forged with a double cast, and no tool objects |
| `review-rerun-wiring-start.txt` S1 | The `inject` order of W2, built with `tsc` and started on PostgreSQL 17.12 | `tsc` exit 0; `GET /orders` 200; `POST /orders {"sku":"pen","qty":2}` 500, log `TypeError: this.stock.take is not a function`; orders 0, pen 10, outbox 0 before and after |
| S2 | `PlaceOrder` listed as a plain provider in `orders.module.ts` in place of its factory, built and started | `tsc` exit 0; "Nest application successfully started"; `POST /orders` 500, log `TypeError: Cannot read properties of undefined (reading 'maxQty')`; nothing written |

In S1 the count of the log line "Nest application successfully started" is 0: the reviewer's script read the log right after the first answered request. The program answered both requests, so it had started; the run was not repeated.

## Docker objects

`bash scripts/lab.sh up` creates the container `clean-postgres` from the local image `postgres:17` with an anonymous volume; `bash scripts/lab.sh down` removes both. After the run, `docker ps -a` showed no container whose name starts with `clean-`. No image was pulled, built or removed. The review re-run created the same container once more with `bash scripts/lab.sh up` and removed it and its volume with `docker rm -f -v clean-postgres`.
