# NestJS microservices and gRPC lab (2026-12-04)

Sources and raw outputs behind the `[^lab]` claims in `knowledge/nestjs/microservices/transports-clients-and-pipeline.md`, `knowledge/nestjs/microservices/grpc-and-brokers.md` and the deep dive `knowledge/nestjs/microservices/microservices-deep-dive.md` (tracker item T-72). Functional checks only: nothing here measures time.

## Versions

| Item | Version |
|---|---|
| Runtime | `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c), Node.js v24.22.1, npm 11.19.1, Docker Engine 29.9.2 (linux/amd64) on a Windows 11 x64 host |
| Broker | `nats:2.15.3` (sha256:4b83414183aa5fb87cd164962c47eaffd214e84668dc4fa4f1d4c44a3e765ee8), server log `Version:  2.15.3` |
| NestJS | `@nestjs/common`, `@nestjs/core`, `@nestjs/microservices`, `@nestjs/platform-express` 12.6.3 |
| Drivers | `@grpc/grpc-js` 1.14.7, `@grpc/proto-loader` 0.8.1 (protobufjs 7.6.6), `@nats-io/transport-node` 3.5.0 (`@nats-io/nats-core` 3.5.0) |
| Libraries | `rxjs` 7.8.2, `reflect-metadata` 0.2.2 |
| Build | TypeScript 6.0.3 emitting CommonJS (`tsconfig.json` = `knowledge/nestjs/lab-setup.md` Step 2), `@types/node` 24.19.4 |
| Docs read | docs.nestjs.com content at docs repo commit `6c3251a` (2026-12-02): `microservices/basics`, `microservices/grpc`, `microservices/nats`, `microservices/kafka`, `microservices/exception-filters`, `microservices/pipes`, `microservices/guards`, `microservices/pre-request-hooks`, `faq/hybrid-application`; nest release notes v12.0.0 |

## Downloads

npm packages from registry.npmjs.org, inside the container, into the named volume `e1-npm-cache`; nothing installed on the host. npm 11 did not run the `postinstall` script of protobufjs 7.6.6 (`npm warn install-scripts`, `out/install-and-smoke.txt`); gRPC worked without it. Sizes on disk (`out/downloads.txt`): `node_modules` 53,104 KiB in total; the direct and notable packages:

| Package | Version | Size (KiB) |
|---|---|---|
| @nestjs/common | 12.6.3 | 1,052 |
| @nestjs/core | 12.6.3 | 1,364 |
| @nestjs/microservices | 12.6.3 | 976 |
| @nestjs/platform-express | 12.6.3 | 156 |
| @grpc/grpc-js | 1.14.7 | 3,372 |
| @grpc/proto-loader | 0.8.1 | 136 |
| protobufjs (dependency) | 7.6.6 | 3,116 |
| @nats-io/transport-node | 3.5.0 | 128 |
| @nats-io/nats-core (dependency) | 3.5.0 | 1,424 |
| @nats-io/nkeys (dependency) | 2.1.0 | 240 |
| @nats-io/nuid (dependency) | 3.1.0 | 68 |
| reflect-metadata | 0.2.2 | 260 |
| rxjs | 7.8.2 | 7,192 |
| typescript (dev) | 6.0.3 | 24,096 |
| @types/node (dev) | 24.19.4 | 2,712 |

The `e1-npm-cache` volume held 107,992 KiB after this install. The official image `nats:2.15.3` was pulled from Docker Hub: 26,549,368 bytes uncompressed (`docker image inspect`), 7,414,277 bytes as the Hub API's `full_size` for the tag.

## Commands

From this folder, in Git Bash:

```bash
export MSYS_NO_PATHCONV=1; W=$(pwd -W)
docker pull nats:2.15.3
# install + build + 1-minute smoke (out/install-and-smoke.txt)
docker run --rm --name e1-t72-install -v "$W:/lab" -v e1-npm-cache:/root/.npm -w /lab node:24.22.1-bookworm-slim \
  sh -c 'npm install --no-audit --no-fund 2>&1 | tail -3; npx tsc -p tsconfig.json && node dist/smoke.js' > out/install-and-smoke.txt 2>&1
# network e1-t72-net, broker e1-t72-nats, one probe container each (e1-t72-probe-<probe>); all removed at the end
bash run-lab.sh
```

Each `out/<probe>.txt` starts with the two image digests and the UTC time, then a `# probe` line with `node -v` and the package versions, one `## case:` block per case, and `exit=<code>`. `proto/hero.proto` is the service definition the gRPC probe loads.

## Probes and results

| Probe (`src/`) | Output | What it shows |
|---|---|---|
| `tcp-pipeline.ts` | `out/tcp-pipeline.txt` | TCP transport: `send()` without a subscriber runs no handler, `emit()` without one does; a handler returning an `Observable` sends every value; an unknown pattern → `There is no matching message handler defined in the remote service.`; `RpcException('…')` → `{"status":"error","message":"…"}`; `RpcException({…})` → the object as is; a `ForbiddenException` → `Internal server error`; a handler that never answers needs `timeout()`; `setOnDispatchHook` metadata read with `TcpContext.getMetadata()`; order: pre-request hooks (registration order) → guard (`getType()` = `rpc`) → interceptor → pipe → handler → interceptor; a `false` guard → `Forbidden resource`; a hook that returns its own `Observable` without `next()` answers with that value and no guard or handler runs; a hook registered after `listen()` is ignored with a warning |
| `hybrid.ts` | `out/hybrid.txt` | An HTTP app with a connected TCP microservice: a global interceptor set with `useGlobalInterceptors()` wraps HTTP responses only, unless `connectMicroservice(…, { inheritAppConfig: true })` |
| `grpc.ts` | `out/grpc.txt` | Without `GrpcExceptionFilter`, `GrpcNotFoundException` and `GrpcException(…, RESOURCE_EXHAUSTED)` reach the client as `UNKNOWN` / `Internal server error`; with it, `NOT_FOUND` and `RESOURCE_EXHAUSTED` with their messages; `RpcException({ code: PERMISSION_DENIED })` gives `PERMISSION_DENIED` both ways; a plain `RpcException('…')` gives `UNKNOWN` with its message; a plain `Error` gives `UNKNOWN` / `Internal server error`; with the default loader (`keepCase: false`) a `trace_id` field sent as `trace_id` is dropped and `traceId` arrives; with `keepCase: true` on both sides `trace_id` arrives; call metadata `x-trace` read in the handler |
| `nats.ts` | `out/nats.txt` | NATS v3 driver: request-response with metadata as a header; `time.us.*` handler answers `time.us.east` with the subject; two servers without a queue group: 4 emits → 8 deliveries (each server got all 4); in queue group `orders`: 6 emits → 6 deliveries (A got 3, B got 3), 6 requests answered by both; no server listening: `EmptyResponseException: Empty response. There are no subscribers listening to that message ("math.sum")` within the 3 s window |

## Not run

- Kafka (including v12 `RegExp` patterns), Redis, RabbitMQ and MQTT transports: brokers not run; covered from the docs only.
- gRPC streaming, reflection and health checks; custom transporters.

## Cleanup

`run-lab.sh` removes the `e1-t72-nats` container and the `e1-t72-net` network; probe containers use `--rm`. `docker ps -a --filter name=e1-` and `docker network ls --filter name=e1-` were empty after the run. `node_modules/` and `dist/` are not committed (`.gitignore`).
