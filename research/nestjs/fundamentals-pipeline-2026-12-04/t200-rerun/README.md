# T-200 re-run, lab L7 cases E2 and E3: `ClassSerializerInterceptor` on nested values, a request-scoped provider through `DiscoveryService` (NestJS 12, 2026-12-04)

## What and why

T-200 lab L7 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L7 NestJS 12"), cases E2 and E3. Two claims in `knowledge/nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` §6 were marked ⚠️ unverified because the original lab (`../src/interceptors-serialization.ts`, `../src/discovery.ts`) did not try them:

- **E2**, the "plain wrapper object" bullet: the original lab served one nested level (`{ user: new UserEntity() }`, `../out/interceptors-serialization.txt` line 66), and the doc said "deeper or mixed shapes were not" tested.
- **E3**, the "Discovery and scoped providers" bullet: the original lab printed `isDependencyTreeStatic() = false` for a request-scoped provider (`../out/discovery.txt` line 8) but never compared `wrapper.instance` with the instance a request gets; the doc's reason "a per-request instance is not the one a request will use" was our analysis.

The typed docs `knowledge/nestjs/request-pipeline/interceptors-and-serialization.md` (E2) and `knowledge/nestjs/fundamentals/dynamic-modules-and-module-reference.md` (E3) repeat them.

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash (MSYS), Docker Desktop, Docker Engine 29.9.2 linux/amd64 (`out/prep.txt`) |
| Image | `node:24.22.1-bookworm-slim`, `node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c` (the original lab's digest), 330,369,663 bytes; every container `--network none` |
| Node.js, npm | v24.22.1, 11.19.1 (`out/install-offline.txt` lines 2–3) |
| Packages | the original lab's `package.json` and `package-lock.json`, copied unchanged (equal sha256, `out/prep.txt` lines 3–13): `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` 12.6.3, `class-transformer` 0.5.1, TypeScript 6.0.3; all 158 lock entries installed at the locked version (`out/verify-install.txt` line 2) |
| Install | `npm ci --offline` with the Docker volume `e1-npm-cache` (108,008 KiB before) as `/root/.npm`, `--network none`: `added 158 packages`, exit 0 (`out/install-offline.txt` lines 6–7), the same count the original reported |
| Downloads | None: the offline install succeeded, so the approved registry fallback (`install-online`) was not run |

## Run-time estimate (written before the main run)

About 5 minutes of run time: one `npm ci` (offline first), one `tsc` build, the original smoke probe, one run each of the E2 and E3 probes. Durations are not findings here.

## How to run

From this folder, in Git Bash:

```bash
bash run.sh prep             # copies ../package.json, ../package-lock.json, ../tsconfig.json, ../src/util.ts, ../src/smoke.ts; out/prep.txt
bash run.sh install-offline  # out/install-offline.txt
bash run.sh verify-install   # out/verify-install.txt
bash run.sh build            # out/build.txt
bash run.sh smoke            # out/smoke.txt
bash run.sh probe e2-serializer-nested run        # out/e2-serializer-nested-run.txt
bash run.sh probe e3-discovery-request-scope run  # out/e3-discovery-request-scope-run.txt
bash run.sh excerpts         # out/excerpts.txt
```

`run.sh` bind-mounts this folder at `/rerun` and runs one `docker run --rm --name t200-l7-fun-<stage> --network none … node:24.22.1-bookworm-slim sh -c '<command>'` per stage (with `MSYS_NO_PATHCONV=1`). Each output starts with the image digest, the UTC time and the exact command, and ends with `exit=<code>`. The copied files and `node_modules/`, `dist/` are not committed (`.gitignore`); the hashes in `out/prep.txt` tie the copies to the originals.

## E2: `ClassSerializerInterceptor` on nested and mixed shapes (`src/e2-serializer-nested.ts`, `out/e2-serializer-nested-run.txt`)

The original probe's `UserEntity` (`@Exclude() password`, `@Expose() get label()`) and row `{ id: 1, email: 'a@example.test', password: 'secret-hash' }`; `row2` is the same with `id: 2`. One controller with `@UseInterceptors(ClassSerializerInterceptor)`, one route per shape; after each response the probe counts `"password"` in the body.

| Route | Returned value | `password` in body | Line |
|---|---|---|---|
| `/s/instance` (control) | `new UserEntity(row)` | 0 | 5–6 |
| `/s/plain` (control) | `{ ...row }` | 1 | 7–8 |
| `/s/wrapped` (control, as the original) | `{ user: new UserEntity(row) }` | 0 | 9–10 |
| `/s/array-of-instances` | `[new UserEntity(row), new UserEntity(row2)]` | 0 | 13–14 |
| `/s/items` | `{ items: [instance, instance] }` | 0 | 15–16 |
| `/s/nested-2` | `{ a: { b: instance } }` | 0 | 17–18 |
| `/s/nested-3` | `{ a: { b: { c: instance } } }` | 0 | 19–20 |
| `/s/mixed-array` | `[instance, { ...row2 }]` | 1 (the plain element) | 23–24 |
| `/s/mixed-items` | `{ items: [instance, { ...row2 }], total: 2 }` | 1 (the plain element) | 25–26 |
| `/s/array-in-array` | `{ pages: [[instance], [{ ...row2 }]] }` | 1 (the plain element) | 27–28 |
| `/s/typed-mixed-array`, `@SerializeOptions({ type: UserEntity })` | `[instance, { ...row2 }]` | 0; both elements came out as `UserEntity` (`label` `user-1`, `user-2`) | 31–32 |
| `/s/typed-mixed-items`, `@SerializeOptions({ type: UserEntity })` | `{ items: [instance, { ...row2 }], total: 2 }` | 1: the nested plain element leaked, and the wrapper itself was converted to `UserEntity`, gaining `"label":"user-undefined"` | 33–34 |

**Reading.** In this version every `UserEntity` instance lost `password` and gained `label`, at any depth tried (inside a plain object 1, 2 and 3 levels down, in an array, in an array inside an array). Every plain object with the same fields kept `password`, also when it sat next to an instance in the same array. `@SerializeOptions({ type })` fixed a top-level mixed array (each element converted), but on a plain wrapper it converted the wrapper, not the elements inside it.

**Why (installed source, `out/excerpts.txt`; line numbers are the source files' own, as the excerpt prints them).** `serialize()` maps a top-level array element by element and passes any other object whole to `transformToPlain()` (`class-serializer.interceptor.js` lines 56–65; output lines 6–15). Without `type`, that is `classToPlain(value)`; with `type`, a value that is not an instance of it is first turned into one with `plainToInstance(options.type, value)` (lines 66–78; output lines 16–28): for a wrapper object, the wrapper. Inside `classToPlain`, class-transformer takes a nested object's own constructor as its type when none is declared and the constructor is not `Object` (`TransformOperationExecutor.js` lines 119–130; output lines 31–42), so a nested `UserEntity` gets its own decorators applied, and a plain object gets none.

**Not shown.** `@Type()` on nested properties, `excludeExtraneousValues`, groups, `Map`/`Set` values, class instances of other classes nested in a `type`d response, and the WebSocket or microservice transports. One run, Express adapter only.

## E3: a request-scoped provider seen through `DiscoveryService` (`src/e3-discovery-request-scope.ts`, `out/e3-discovery-request-scope-run.txt`)

`PerRequest` is `@Injectable({ scope: Scope.REQUEST })`; its constructor sets `this.n` from a counter, and `whoAmI()` returns `PerRequest n=<n>`. A controller injects it and returns `n`. An `Explorer` reads the `PerRequest` wrapper from `DiscoveryService.getProviders()` in `onApplicationBootstrap` and keeps `wrapper.instance`; the app then serves two `GET /r` requests.

| Step | Observed | Line |
|---|---|---|
| Wrapper at bootstrap | `scope=2` (`Scope.REQUEST`), `isDependencyTreeStatic=false` | 5 |
| `wrapper.instance` at bootstrap | an object whose constructor is `PerRequest` (`instanceof PerRequest=true`), but `n=undefined`, no own keys, constructor runs so far: 0 | 6–7 |
| `wrapper.instance.whoAmI()` | did not throw: returned `PerRequest n=undefined` | 8 |
| The controller that injects it | `isDependencyTreeStatic=false` too | 9 |
| Two requests | `{"n":1,…}`, `{"n":2,…}`; constructor runs: 2 | 12–13, 16 |
| Identity | request 1 instance `===` `wrapper.instance`: `false`; request 2: `false`; request 1 `===` request 2: `false`; `wrapper.instance` after the requests is still the bootstrap object, `n=undefined` | 17–21 |

**Reading.** `wrapper.instance` of a request-scoped provider is never the instance a request uses, and it is not a constructed instance at all: an object with the class's prototype whose constructor never ran, so its methods run against unset fields without any error. It does not change while requests are served.

**Why (installed source, `out/excerpts.txt`).** At startup Nest first creates "prototypes" for every provider (`instance-loader.js` lines 21–38; output lines 44–61); `createPrototype()` is `Object.create(this.metatype.prototype)` (`instance-wrapper.js` lines 285–291; output lines 97–103) and `loadPrototype()` stores it as the static-context instance (`injector.js` lines 68–80; output lines 63–75). Loading a top-level request-scoped provider is then skipped in the static context (`injector.js` lines 961–970; output lines 85–94), and a comment says request-scoped and transient providers "are not created at bootstrap" (`injector.js` lines 925–930; output lines 77–82).

**Not shown.** `Scope.TRANSIENT` and durable providers; `wrapper.getInstanceByContextId()` with the request's context id; `ModuleRef.resolve()` for the same provider. One run.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper, one stage per call; refuses to overwrite an existing output |
| `verify-install.js` | Compares every `package-lock.json` entry with the installed `package.json` version |
| `src/e2-serializer-nested.ts`, `src/e3-discovery-request-scope.ts` | The E2 and E3 probes |
| `.gitignore` | Keeps out `node_modules/`, `dist/` and the five files `prep` copies |
| `out/prep.txt` | Host, sha256 of the copied files against the originals, Docker versions, image ID and digest, `e1-npm-cache` volume size |
| `out/install-offline.txt` | `npm ci --offline`: `added 158 packages`, exit 0 |
| `out/verify-install.txt` | 158 of 158 lock entries match; `npm ls --depth=0` |
| `out/build.txt` | `tsc` exit 0 |
| `out/smoke.txt` | The original smoke probe: `node v24.22.1 nest 12.6.3 200 {"msg":"hello"}` |
| `out/e2-serializer-nested-run.txt`, `out/e3-discovery-request-scope-run.txt` | The E2 and E3 runs |
| `out/excerpts.txt` | `@nestjs/common` 12.6.3 `class-serializer.interceptor.js` 53–78; `class-transformer` 0.5.1 `TransformOperationExecutor.js` 118–130; `@nestjs/core` 12.6.3 `instance-loader.js` 21–38, `injector.js` 68–80, 925–930, 960–971, `instance-wrapper.js` 285–291 |

## Cleanup

Every container ran with `--rm` and a name starting `t200-l7-fun-`; `docker ps -a --filter name=t200-l7-` was empty afterwards. The image and the `e1-npm-cache` volume were kept.
