# NestJS testing, OpenAPI and WebSockets lab (2026-12-04)

Sources and raw outputs behind the `[^lab]` claims in `knowledge/nestjs/testing-apis-and-tooling/`: `@nestjs/testing` under Jest 30 and Vitest 5 (one spec file, six cases), document generation and serving with `@nestjs/swagger`, and a socket.io gateway from `@nestjs/websockets`. Functional checks only; nothing is timed (the durations Jest and Vitest print are their own output, not measurements).

## Versions

| Item | Version |
|---|---|
| NestJS | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/testing`, `@nestjs/websockets`, `@nestjs/platform-socket.io` 12.6.3 |
| API styles | `@nestjs/swagger` 12.1.3; `socket.io-client` 4.8.4 |
| Test runners | `jest` 30.5.2, `vitest` 5.1.2 (which brought `vite` 8.4.1 and `rolldown` 1.3.4), `supertest` 7.3.2, `@types/supertest` 7.2.1 |
| Build | TypeScript 6.0.3 emitting CommonJS (`tsconfig.json` as in `knowledge/nestjs/lab-setup.md` Step 2, plus `"include": ["src"]`), `@types/node` 24.19.4 |
| Containers | Docker Engine 29.9.2 (Linux engine) on Windows 11 x64; `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c). No database |
| Docs | docs.nestjs.com `fundamentals/testing`, `openapi/introduction`, `openapi/cli-plugin`, `graphql/quick-start`, `websockets/gateways`, `mcp/overview`, `mcp/testing`, `ai/overview`, `cli/overview`, `cli/monorepo`, `devtools/overview`, `deployment`, `faq/serverless`, `migrating/express`, `migrating/spring-boot` and the migration guide, read on 2026-12-04 from the docs repository at commit `6c3251a` (2026-12-02) |

## How to run

Everything runs in containers with `--network none` after the install; nothing is installed on the host. From this folder, in Git Bash:

```bash
export MSYS_NO_PATHCONV=1
docker volume create e2-npm-cache
docker run --rm --name e2-install -v e2-npm-cache:/root/.npm -v "$(pwd -W):/lab" -w /lab node:24.22.1-bookworm-slim \
  sh -c 'npm install --ignore-scripts --no-audit --no-fund; echo exit=$?; npm ls --depth=0'   # out/npm-install.txt
bash run-lab.sh                 # build, smoke, probes, test runs
bash run-lab.sh tests           # only the four test runs
```

`run-lab.sh` builds with `tsc`, runs the smoke probe first and stops unless it prints `200 {"msg":"hello"}`, then runs each probe and test command in its own `node` container named `e2-t75-*` (removed with `--rm`). Each `out/<name>.txt` starts with a `#` line (UTC time, image digest), then `## <command>`, the output and `exit=<code>`. The two extra checks below were run by hand with the commands recorded in their files' `##` lines.

## Results

| File | What it shows |
|---|---|
| `out/probe-smoke.txt` | `200 {"msg":"hello"}` |
| `out/test-jest-dist.txt` | Jest 30.5.2 on Node 24.22.1 running the compiled spec (`dist/tests/cats.spec.js`): the suite fails to load, `Must use import to load ES Module: /lab/node_modules/@nestjs/testing/index.js`, and Jest's own hint says to use Node 24.9+ |
| `out/test-jest-dist-vm-modules.txt` | The same with `NODE_OPTIONS=--experimental-vm-modules`: 6 of 6 tests pass, with Node's `ExperimentalWarning: VM Modules is an experimental feature`. Cause, read in `node_modules/jest-runtime/build/index.js`: Jest's require(esm) path checks `typeof vm.SourceTextModule?.prototype.hasAsyncGraph === 'function'` (`supportsSyncEvaluate`, line 4442), and `vm.SourceTextModule` exists only under `--experimental-vm-modules` |
| `out/test-vitest-dist.txt` | Vitest 5.1.2 with `--globals` on the compiled spec: 6 of 6 pass |
| `out/test-vitest-src.txt` | Vitest 5.1.2 with `--globals` on the TypeScript spec (`src/tests/cats.spec.ts`), no SWC plugin: 6 of 6 pass, so constructor injection by type works (case A) and the missing-provider error names `CatsController (?)` (case D) |
| `out/test-vitest-src-no-metadata.txt` | The same with `tsconfig.json` temporarily set to `"emitDecoratorMetadata": false`: still 6 of 6 pass. Not explained: see the next row |
| `out/check-oxc.txt` | `check-oxc.mjs` calls Vite 8's `transformWithOxc()` on `src/cats.ts`: with `emitDecoratorMetadata: true` the output has `design:paramtypes`, with `false` it does not. So the transform follows `tsconfig.json`, yet the Vitest run above still injected by type; which settings the Vitest run used was not established |
| `out/probe-swagger.txt` | `SwaggerModule.createDocument()` gives `openapi: 3.0.0`; `CreateCatDto` has `name` (required, example) and `age` (optional, `minimum: 0`) but not `breed`, the property without `@ApiProperty()` (no CLI plugin in a `tsc` build); `Cat extends CreateCatDto` inherits both; the `@Param('id')` is a required string path parameter; `addBearerAuth()` gives a `bearer` scheme with `bearerFormat: JWT`. `SwaggerModule.setup('api', …)` serves `/api` (HTML), `/api-json` and `/api-yaml`, all `200` |
| `out/probe-ws.txt` | A `@WebSocketGateway()` with no port answers on the HTTP server's port; a handler's return value is the acknowledgement (`emitWithAck` gets `{"echoed":{"n":1}}`); a `{ event, data }` return is emitted as event `reply`; `WsException('bad cat')` reaches the client as event `exception` with `{"status":"error","message":"bad cat","cause":{"pattern":"fail","data":{}}}`; a plain `Error` as `Internal server error`; a guard returning `false` as `Forbidden resource`; with the right handshake token the guarded handler answers |
| `out/downloads.txt` | Versions and unpacked size of each direct dependency |

## Not run

- GraphQL (`@nestjs/graphql`, `@nestjs/apollo`, `@apollo/server`): documented from the docs pages only, to keep the lab short.
- `@nestjs/mcp`, `@nestjs/ai`: documented from the docs pages only; the AI module needs a model provider account.
- The Nest CLI (`nest new`, `nest build`, monorepo mode, the Swagger CLI plugin), `@nestjs/devtools-integration`, deployment, serverless bundling with webpack, and the "Coming to Nest" pages: documented from the docs pages only.
- Jest on Node older than 24.9 (`ERR_REQUIRE_ASYNC_MODULE` per the migration guide): not run, since only the local Node 24.22.1 image was allowed.
- Vitest with an SWC plugin, Fastify's `app.inject()` in e2e tests, the `ws` WebSocket adapter: not run.

## Downloads

All from registry.npmjs.org into the named volume `e2-npm-cache`, inside `node:24.22.1-bookworm-slim`, with `--ignore-scripts`: `added 455 packages` (`out/npm-install.txt`), 513 entries in `package-lock.json` (optional platform packages included), `node_modules` 156 MB, cache volume 921 MB afterwards (shared with the other 2026-12-04 labs). The largest direct dependencies are `typescript` 6.0.3 (24 MB), `rxjs` 7.8.2 (7.1 MB) and `vitest` 5.1.2 (3.0 MB) (`out/downloads.txt`). No image was pulled.

## Files

- `package.json`, `package-lock.json`, `tsconfig.json`, `run-lab.sh`, `check-oxc.mjs`
- `src/common.ts`, `src/cats.ts` (service, controller, module under test), `src/tests/cats.spec.ts` (the six cases, run unchanged by Jest and Vitest); probes `src/probe-smoke.ts`, `src/probe-swagger.ts`, `src/probe-ws.ts`
- `out/`: `npm-install.txt`, `build.txt`, `downloads.txt`, `check-oxc.txt`, one file per probe and test run
