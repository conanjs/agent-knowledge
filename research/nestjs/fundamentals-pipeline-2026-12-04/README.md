# NestJS fundamentals and pipeline lab (2026-12-04)

Sources and raw outputs behind the `[^lab]` claims in `knowledge/nestjs/fundamentals/dynamic-modules-and-module-reference.md`, `knowledge/nestjs/request-pipeline/execution-context-and-custom-decorators.md`, `knowledge/nestjs/request-pipeline/interceptors-and-serialization.md`, `knowledge/nestjs/request-pipeline/routing-and-route-conflicts.md` and the deep dive `knowledge/nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` (tracker item T-69). Functional checks only: nothing here measures time.

## Versions

| Item | Version |
|---|---|
| Runtime | `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c), Node.js v24.22.1, npm 11.19.1, Docker Engine 29.9.2 (linux/amd64) on a Windows 11 x64 host |
| NestJS | `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/platform-fastify` 12.6.3 (Express 5.3.0, Fastify 5.12.8 as their dependencies) |
| Libraries | `class-validator` 0.15.1, `class-transformer` 0.5.1, `zod` 4.6.7, `rxjs` 7.8.2, `reflect-metadata` 0.2.2 |
| Build | TypeScript 6.0.3 emitting CommonJS (`tsconfig.json` = `knowledge/nestjs/lab-setup.md` Step 2), `@types/node` 24.19.4 |
| Docs read | docs.nestjs.com content at docs repo commit `6c3251a` (2026-12-02); nest release notes v12.0.0 |

## Downloads

All from registry.npmjs.org, inside the container, into the named volume `e1-npm-cache`; nothing installed on the host. `npm install` reported `added 158 packages in 2m` (`out/install-and-smoke.txt`). Sizes on disk after install (`out/downloads.txt`): `node_modules` 82,656 KiB in total; the direct and notable packages:

| Package | Version | Size (KiB) |
|---|---|---|
| @nestjs/common | 12.6.3 | 1,052 |
| @nestjs/core | 12.6.3 | 1,364 |
| @nestjs/platform-express | 12.6.3 | 156 |
| @nestjs/platform-fastify | 12.6.3 | 304 |
| class-transformer | 0.5.1 | 1,104 |
| class-validator | 0.15.1 | 7,252 |
| reflect-metadata | 0.2.2 | 260 |
| rxjs | 7.8.2 | 7,192 |
| zod | 4.6.7 | 7,344 |
| typescript (dev) | 6.0.3 | 24,096 |
| @types/node (dev) | 24.19.4 | 2,712 |
| express (dependency) | 5.3.0 | 92 |
| fastify (dependency) | 5.12.8 | 3,600 |

The `e1-npm-cache` volume held 85,480 KiB after this install.

## Commands

From this folder, in Git Bash (`MSYS_NO_PATHCONV=1` keeps Docker paths as written):

```bash
export MSYS_NO_PATHCONV=1; W=$(pwd -W)
# install + build + 1-minute smoke (out/install-and-smoke.txt)
docker run --rm --name e1-t69-install -v "$W:/lab" -v e1-npm-cache:/root/.npm -w /lab node:24.22.1-bookworm-slim \
  sh -c 'npm install --no-audit --no-fund 2>&1 | tail -3; npx tsc -p tsconfig.json && node dist/smoke.js' > out/install-and-smoke.txt 2>&1
# every probe, one container each (e1-t69-<probe>, removed by --rm), output by redirection to out/<probe>.txt
bash run-lab.sh
```

Each `out/<probe>.txt` starts with the image digest and UTC time, then a `# probe` line with `node -v` and the package versions, then one `## case:` block per case, and ends with `exit=<code>`.

## Probes and results

| Probe (`src/`) | Output | What it shows |
|---|---|---|
| `dynamic-modules.ts` | `out/dynamic-modules.txt` | `ConfigurableModuleBuilder`: `register()` twice gives two `IdGenerator` instances (`usr_1`, `ord_1`); `setExtras` `isGlobal: true` lets a module that does not import it inject it, and the options object holds only `prefix`; without it, `UnknownDependenciesException`; `registerAsync` awaits the factory before building consumers; a rejecting factory makes `createApplicationContext` reject with the factory's error |
| `module-ref-lazy.ts` | `out/module-ref-lazy.txt` | `ModuleRef.get()` of a non-exported provider of another module: `UnknownElementException`; with `{ strict: false }` found; `get()` of a transient: `InvalidClassScopeException`; `resolve()` twice: two instances, with one `ContextIdFactory.create()` id: one; `create()` twice: two instances; `LazyModuleLoader.load()` twice: the same `ModuleRef`, the service is constructed but `onModuleInit` and `onApplicationBootstrap` never run, and the lazy module's controller route answers `404` |
| `discovery.ts` | `out/discovery.txt` | `DiscoveryService.createDecorator()` metadata read with `getMetadataByDecorator()` on providers (a request-scoped one has `isDependencyTreeStatic() = false`) and controllers; `getProviders({ include })` limits to one module (and lists its `ModuleRef`, `ApplicationConfig` and module class) |
| `context-decorators.ts` | `out/context-decorators.txt` | `getType()` = `http`; `getAllAndOverride` returns the handler's `["admin"]`, `getAllAndMerge` returns `["admin","user"]`; `@SetMetadata` with a string key; `createParamDecorator` with and without `data`; `applyDecorators(SetMetadata, UseGuards)` gives `403`/`200`; a global `ValidationPipe` skips a custom param decorator (`201`, not a DTO instance) unless `validateCustomDecorators: true` (`400`) |
| `interceptors-serialization.ts` | `out/interceptors-serialization.txt` | Global → controller → method before the handler, the reverse after; on a throw, `map` is skipped but `tap({ error })` and `finalize` run; `@Res()` bypasses `map`, `passthrough: true` does not; an interceptor that returns `of()` without `handle()` skips the handler (0 runs); `timeout(100)` → `408`; `ClassSerializerInterceptor`: an instance drops `@Exclude()` fields, a plain object leaks `password`, `@SerializeOptions({ type })` fixes the plain object, a plain wrapper around an instance was also serialized; `StandardSchemaSerializerInterceptor`: strips undeclared fields, applies the schema per array element, a mismatch → `500` with the issues logged, a handler without a schema is untouched |
| `routes.ts` | `out/routes.txt` | Express default: `GET /users/me` → `findOne(id=me)`; `'specificity'` → `findMe()`; `shadow: 'warn'` logs the pair, `'error'` throws `RouteConflictException` at startup; duplicate routes answer the first silently by default and throw with `duplicate: 'error'` on Express and Fastify; Fastify answers `findMe()` by default and reports no `/users/me` shadow; `/names/:id` + `/names/:username`: Nest warns on both adapters, then Fastify itself refuses to start (`Method 'GET' already declared`), Express answers `byId(ann)`; an unnamed `@Get('*')` on Express logs a `LegacyRouteConverter` warning and is converted to `{*path}` |

## Not covered

- Fastify `'specificity'` (the docs say it has no effect there) was not run.
- Discovery of methods (`MetadataScanner`) and module-ref `registerRequestByContextId()` were not run.
- The Node adapter (`NodeAdapter`) was not installed.

## Cleanup

Every container was started with `--rm` and a name starting `e1-t69-`; `docker ps -a --filter name=e1-` was empty after the run. `node_modules/` and `dist/` are not committed (`.gitignore`).
