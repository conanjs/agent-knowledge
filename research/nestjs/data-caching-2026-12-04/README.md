# NestJS data integrations and caching lab (2026-12-04)

Sources and raw outputs behind the `[^lab]` claims in `knowledge/nestjs/data/`: the TypeORM module, the Drizzle module, Prisma (attempted, not run) and `@nestjs/cache-manager`, each a small TypeScript probe that prints what it saw. Functional checks only; nothing is timed.

## Versions

| Item | Version |
|---|---|
| NestJS | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` 12.6.3 |
| TypeORM | `@nestjs/typeorm` 12.0.3, `typeorm` 1.1.4, `pg` 8.23.1 |
| Drizzle | `@nestjs/drizzle` 0.0.2, `drizzle-orm` 1.0.0-rc.6 (the `rc` tag the docs install) |
| Prisma (not run) | `prisma`, `@prisma/client`, `@prisma/adapter-pg` 7.10.1 |
| Cache | `@nestjs/cache-manager` 12.0.5, `cache-manager` 7.2.9, `keyv` 6.1.0, `@keyv/postgres` 6.1.0 |
| Build | TypeScript 6.0.3 emitting CommonJS (the `tsconfig.json` of `knowledge/nestjs/lab-setup.md` Step 2, plus `"include": ["src"]`), `@types/node` 24.19.4, `@types/pg` 8.23.1 |
| Containers | Docker Engine 29.9.2 (Linux engine) on Windows 11 x64; `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c, Node.js v24.22.1); `postgres:18` (sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328), `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu` |
| Docs | docs.nestjs.com `data/*` pages read on 2026-12-04 from the docs repository at commit `6c3251a` (2026-12-02); `content/data/` last changed in `68da2b2` (2026-11-26) |

## How to run

Everything runs in containers; nothing is installed on the host. From this folder, in Git Bash:

```bash
export MSYS_NO_PATHCONV=1
docker volume create e2-npm-cache
docker run --rm --name e2-install -v e2-npm-cache:/root/.npm -v "$(pwd -W):/lab" -w /lab node:24.22.1-bookworm-slim \
  sh -c 'npm install --ignore-scripts --no-audit --no-fund; npm ls --depth=0'      # out/npm-install.txt
bash run-lab.sh            # smoke, then prisma generate (no network), build, probes
```

`run-lab.sh` creates the network `e2-net` and the container `e2-pg` (databases `lab`, `lab_analytics`, `lab_empty`), runs the smoke probe first and stops if it does not print `200 {"msg":"hello"}`, then the rest, and removes the container and network on exit. Each `out/<probe>.txt` starts with a `#` line (UTC time, image digests), then `## node dist/<probe>.js`, the probe's output and `exit=<code>`.

## Results

| File | Case | Result |
|---|---|---|
| `out/probe-smoke.txt` | Smoke | `200 {"msg":"hello"}`, then PostgreSQL 18.7 |
| `out/probe-typeorm.txt` | 1. `autoLoadEntities: true`, `forFeature([User])`, `Photo` only reachable through `User.photos` | Startup fails: `TypeORMError: Entity metadata for User#photos was not found` |
| | 2. Default data source plus `forRootAsync({ name: 'analytics', useFactory })` | Default: no `name` option, database `lab`, entities `User`, `Photo`; `analytics`: database `lab_analytics`, entity `Event`; `@InjectRepository(Event, 'analytics')` uses the `analytics` data source |
| | 2. `dataSource.transaction()` that saves, then throws | Inside: 2 rows through the transaction's manager, 1 through the injected repository; afterwards 1 (rolled back) |
| | 2. `QueryRunner` with `rollbackTransaction()` | 1 row afterwards |
| | 2. `app.close()` | `isInitialized` false for both data sources |
| | 3. `synchronize: false`, no migrations, empty database | Starts; first `save()` fails: `relation "t_events" does not exist` |
| | 4. Wrong port, `retryAttempts: 2`, `retryDelay: 300` | `Unable to connect to the database. Retrying (1)...`, `(2)...`, then `ECONNREFUSED` thrown from `createApplicationContext()` |
| | 5. `forRootAsync()` with `name: 'inner'` only inside the factory result, next to an unnamed `forRoot()` | The injected `DataSource` is `inner` on `lab_analytics` (it replaced the default on `lab`); `getDataSourceToken('inner')` throws `UnknownElementException` |
| `out/probe-drizzle.txt` | 1. `DrizzleModule.forRoot({ drizzle, connection })` twice (default, `analytics`) | Insert and select return typed rows; `current_database()` is `lab` and `lab_analytics`; `getDrizzleToken('analytics')` resolves to the injected instance |
| | 2. `db.transaction()` that throws | Inside: 2 rows through `tx`, 1 through the injected `db`; afterwards 1 |
| | 2. `tx.rollback()` | `transaction()` rejects with `TransactionRollbackError: Rollback`; nothing written |
| | 2. Commit | `transaction()` resolves with the callback's value (`committed`) |
| | 3. Two applications from one module | Each gets its own pool; `app2.close()` ends only its pool; `app.close()` ends the default and `analytics` pools |
| `out/probe-cache.txt` | 1. Global `CacheInterceptor`, `ttl: 300` | `GET /items` twice: same body; `?page=2`: new entry; after 400 ms: new body; `POST /items`: never cached; `POST` with `@CacheKey('keyed')`: cached; `@CacheTTL(2000)`: still cached after 400 ms; route with `@Res()`: never cached |
| | 2. `CACHE_MANAGER`, default store | `get('missing')` is `undefined`; `get()` returns the same object that was `set()`, so a later mutation shows; `Date` and class instances survive; TTL 200 ms entry gone after 300 ms; a second application does not see the first's keys |
| | 3. `CACHE_MANAGER` with `@keyv/postgres` | A copy comes back: `Date` as an ISO string, `Money` as a plain object; a second application reads the first's key |
| `out/prisma-generate.txt` | `npx prisma generate` with `--network none` | Fails: Prisma 7.10.1 requests `https://binaries.prisma.sh/.../debian-openssl-1.1.x/schema-engine.gz.sha256`. That download is outside this lab's approved sources (npm only), so the Prisma probe (`not-run/probe-prisma.ts`, with `prisma/schema.prisma` and `prisma7.config.ts`) was not run |

## Not run

- Prisma: see above. The integration is documented from the docs page only.
- MikroORM, Mongoose (`@nestjs/mongoose`) and Sequelize (`@nestjs/sequelize`): documented from the docs pages only; this lab pulls no MongoDB or MySQL image and installs none of their packages.
- Redis-backed cache stores (`@keyv/redis`): the lab used `@keyv/postgres` as the shared Keyv store instead.

## Downloads

All from registry.npmjs.org into the named volume `e2-npm-cache`, inside `node:24.22.1-bookworm-slim`, with `--ignore-scripts` (so no install script fetched anything else): 288 packages in `package-lock.json`, `node_modules` 443 MB, cache volume 632 MB after the install. Unpacked size of each direct dependency (`npm view <name>@<version> dist.unpackedSize`; `dist.size` printed nothing) is in `out/downloads.txt`; the largest are `@prisma/client` 7.10.1 (74.5 MB), `prisma` 7.10.1 (42.0 MB), `typescript` 6.0.3 (24.3 MB) and `typeorm` 1.1.4 (21.8 MB). No image was pulled: `node:24.22.1-bookworm-slim` and `postgres:18` were already local (`--pull never`).

## Files

- `package.json`, `package-lock.json`, `tsconfig.json`, `run-lab.sh`
- `src/common.ts` (helpers), `src/probe-smoke.ts`, `src/probe-typeorm.ts`, `src/probe-drizzle.ts`, `src/probe-cache.ts`
- `not-run/probe-prisma.ts`, `prisma/schema.prisma`, `prisma7.config.ts`: the Prisma probe, kept for a later run
- `out/`: `npm-install.txt`, `build.txt`, `prisma-generate.txt`, one file per probe, `downloads.txt`; `out/probe-prisma.txt` is the first run's attempt to start the Prisma probe without a generated client (`Cannot find module './generated/prisma/client.js'`)
