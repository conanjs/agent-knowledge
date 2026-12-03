---
schema: knowledge-doc/v1
type: how-to
topic: nestjs
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/common, @nestjs/platform-express, @nestjs/platform-fastify)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "macOS 26.1 arm64; Docker Engine 29.8.2", "Windows 11 x64 native, PowerShell 7.6 (re-run 2026-12-02)", "PostgreSQL 17.12 container", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, lab, typescript, commonjs, esm, require-esm, postgresql, docker, practice]
ranked-sources: true
---

# Run NestJS 12 examples in a local lab

## Summary
**TL;DR:** The `nestjs/` docs run their examples as small TypeScript programs ("probes") compiled with `tsc` to CommonJS and run with `node`. NestJS 12 ships its packages as ES modules only, and a CommonJS program loads them through Node.js's `require(esm)`, which needs Node.js 20.19+, 22.12+ or later ✅[^migration]. Most probes start a Nest application on a random port, send requests with `fetch`, print what they saw, and close the application; the dependency-injection probe builds an application context without HTTP, the scheduled-job probes let timers fire instead of sending requests, and database probes use a PostgreSQL container.
**Use this when:** you want to reproduce a result quoted in a `nestjs/` doc, or check a NestJS behaviour yourself before you rely on it.
**Not this doc:** what changed between NestJS 11 and 12 → `nestjs/versions-and-migration.md`; the order to read the docs in → `nestjs/learning-path.md`.

## Goal & prerequisites
**End state:** `node dist/probe-smoke.js` prints `200 {"msg":"hello"}`, and `dist/probe-smoke.js` is CommonJS output.

**Needs:**
- Node.js 24.22.1 (any 24.x from 24.9 also loads the ESM-only packages under Jest; see Troubleshooting) and npm.
- Docker, only for the probes that use PostgreSQL.
- Network access once, for `npm install`.
- Windows: Steps 1 to 4 run unchanged in PowerShell on Windows 11 x64 with the official Node.js 24.22.1 build, and Step 4 prints `200 {"msg":"hello"}` ✅[^native].

Terms used below:
- **ESM** (ECMAScript modules) and **CommonJS** are the two module systems of Node.js. Analogy: two plug shapes; `require(esm)` is the adapter that lets a CommonJS program plug in an ES module.
- **Probe**: one `.ts` file that starts an application, exercises one behaviour and prints the result, like a lab notebook entry that can be re-run.

## Steps
1. **Pin every package.** Install exact versions so a re-run sees the same code. The lab's main ones: `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/platform-fastify`, `@nestjs/testing` 12.6.3; `@nestjs/typeorm` 12.0.3 with `typeorm` 1.1.3 and `pg` 8.23.1; `@nestjs/schedule` 12.0.4; `nestjs-cls` 7.1.0 with `@nestjs-cls/transactional` 4.0.4 and `@nestjs-cls/transactional-adapter-typeorm` 2.0.4; `class-validator` 0.15.1, `class-transformer` 0.5.1, `zod` 4.6.7, `rxjs` 7.8.2, `reflect-metadata` 0.2.2, `async-mutex` 0.5.0; dev: `typescript` 6.0.3, `@types/node` 24.19.4, `@types/pg` 8.23.1 ✅[^lab].
   ```console
   $ npm install --save-exact @nestjs/core@12.6.3 @nestjs/common@12.6.3 @nestjs/platform-express@12.6.3 reflect-metadata@0.2.2 rxjs@7.8.2
   $ npm install --save-exact --save-dev typescript@6.0.3 @types/node@24.19.4
   ```
2. **Compile to CommonJS with decorator metadata.** The lab uses a subset of the `compilerOptions` of the ESM project that `nest new` generates ✅[^migration], with `rootDir` set to `./src`, `"types": ["node"]` and no `"type": "module"` in `package.json`, so `"module": "nodenext"` emits CommonJS ✅[^lab]. `experimentalDecorators` and `emitDecoratorMetadata` must stay on: Nest reads constructor parameter types from the metadata TypeScript emits ✅[^docs-providers].
   ```json
   {
     "compilerOptions": {
       "module": "nodenext", "moduleResolution": "nodenext", "resolvePackageJsonExports": true,
       "esModuleInterop": true, "isolatedModules": true, "target": "ES2023",
       "experimentalDecorators": true, "emitDecoratorMetadata": true,
       "strict": true, "strictPropertyInitialization": false, "skipLibCheck": true,
       "outDir": "./dist", "rootDir": "./src", "types": ["node"]
     }
   }
   ```
3. **Write a probe.** Import `reflect-metadata` first, build a module, start it on port 0 (any free port), call it, close it.
   ```ts
   import 'reflect-metadata';
   import { Controller, Get, Injectable, Module } from '@nestjs/common';
   import { NestFactory } from '@nestjs/core';

   @Injectable() class GreetingService { greet() { return 'hello'; } }
   @Controller('greet') class GreetingController {
     constructor(private readonly svc: GreetingService) {}
     @Get() get() { return { msg: this.svc.greet() }; }
   }
   @Module({ controllers: [GreetingController], providers: [GreetingService] }) class AppModule {}

   async function main() {
     const app = await NestFactory.create(AppModule, { logger: false });
     await app.listen(0);
     const res = await fetch(`${await app.getUrl()}/greet`);
     console.log(res.status, await res.text());
     await app.close();
   }
   main();
   ```
4. **Build and run it.**
   ```console
   $ npx tsc -p tsconfig.json && node dist/probe-smoke.js
   ```
5. **Start a database for the database probes.** One PostgreSQL 17 container on its own port, one database per probe area ✅[^lab].
   ```console
   $ docker run -d --name nestlab-pg -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=lab -p 55491:5432 postgres:17.12
   $ docker exec nestlab-pg psql -U postgres -d lab -c 'CREATE DATABASE lab_concurrency'
   ```
6. **Run probes that need a second process with `fork`.** A replica (a second copy of the same application) is a second Node.js process; probes start two children with `child_process.fork` and compare what each did. Timing probes also put the server in a child process, so the client's own work does not run on the server's event loop ✅[^lab].

## Verify
| Check | Command | Expected output |
|---|---|---|
| Module format | `grep -n -e '^"use strict"' -e 'exports, "__esModule"' dist/probe-smoke.js` | `1:"use strict";` and `11:Object.defineProperty(exports, "__esModule", { value: true });` (after the `__decorate` and `__metadata` helpers): CommonJS output ✅[^rerun] |
| The application answers | `node dist/probe-smoke.js` | `200 {"msg":"hello"}` ✅[^lab] |
| PostgreSQL is up | `docker exec nestlab-pg psql -U postgres -d lab -tAc 'select version()'` | `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on <arch>-…`: `aarch64-unknown-linux-gnu` on the arm64 lab host ✅[^lab], `x86_64-pc-linux-gnu` on x86-64 ✅[^rerun] |

The probes behind each `nestjs/` doc, all run on 2026-12-01 ✅[^lab]; only `probe-smoke` (Step 3) is published, and each doc below describes its own probe's setup and output. The review of 2026-12-02 rebuilt these probes from those descriptions (the `probe-version-column` checks are in `probe-db-guards` and `sync/probe-version-sql`); the rebuilds, their outputs from Linux containers and from a native Windows run, and a script that runs them are in `research/nestjs/review-lab-2026-12-02/` ✅[^native]:

| Probe | What it shows | Used by |
|---|---|---|
| `probe-singleton-races` | Lost updates and leaked per-request fields on a singleton under 100–200 concurrent requests | `nestjs/concurrency/concurrency-model.md` |
| `probe-blocking` | A 300 ms busy loop delays an unrelated request by about 270 ms | `nestjs/concurrency/concurrency-model.md` |
| `probe-two-processes` | An in-process mutex does not coordinate two processes | `nestjs/concurrency/concurrency-model.md` |
| `probe-request-context` | Where an `AsyncLocalStorage` store is visible; server CPU per request for singleton, request-scoped and ALS chains | `nestjs/concurrency/request-context-and-async-local-storage.md`, `nestjs/fundamentals/injection-scopes.md` |
| `probe-tx-patterns`, `probe-uow-request-scoped`, `probe-cls-transactional` | TypeORM transaction patterns, a request-scoped unit of work, `@nestjs-cls/transactional` | `nestjs/concurrency/transactions-and-unit-of-work.md` |
| `probe-db-guards`, `probe-version-column` | Unique constraints, conditional updates, row locks, version columns, advisory locks, `lock_timeout` | `nestjs/concurrency/choosing-a-concurrency-guard.md` |
| `probe-cron-replicas` | `@Cron` on two and three replicas, tick claiming, `waitForCompletion` | `nestjs/concurrency/replicas-and-scheduled-jobs.md` |
| `probe-di`, `probe-lifecycle` | Module encapsulation errors, shared instances, cycles, lifecycle hook order and shutdown | `nestjs/fundamentals/` docs |
| `probe-pipeline-order`, `probe-validation` | Order of middleware, guards, interceptors, pipes and filters; validation and error bodies | `nestjs/request-pipeline/` docs |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `Error: Cannot find module '…/node_modules/typeorm/package.json.js'` when a probe reads `require('typeorm/package.json')` | TypeORM 1.1.3's package `exports` maps every subpath it does not list through `"./*": { "require": "./*.js" }`, so `require('typeorm/package.json')` resolves to a `package.json.js` that does not exist ✅[^rerun] | Read the file by path: `JSON.parse(readFileSync(join('node_modules', 'typeorm', 'package.json'), 'utf8')).version` |
| `ReferenceError: Cannot access 'BService' before initialization` while the file loads, before Nest prints anything | Two classes in one file name each other as constructor parameter types; with `emitDecoratorMetadata` and `target: ES2023`, the first class's metadata reads the second class before its declaration has run ✅[^lab] | Break the cycle, or move the classes to separate files and use `forwardRef()` (`nestjs/fundamentals/modules-and-dependency-injection.md`) |
| `error TS7016: Could not find a declaration file for module 'pg'` | `pg` 8 ships no types ✅[^lab] | `npm install --save-dev --save-exact @types/pg@8.23.1` |
| Jest fails with `ERR_REQUIRE_ASYNC_MODULE` on Nest 12 packages | Jest loads the ESM-only v12 packages only on Node.js 24.9 or later ✅[^migration] | Run tests on Node.js 24.9+, or use Vitest ✅[^migration] |
| Throughput numbers jump between runs | The load generator shares the machine (and, unless the server is forked, the event loop) with the server | Fork the server, interleave the variants, repeat rounds and report the median; or measure server CPU time per request (`process.cpuUsage()` deltas) as `probe-request-context` does ✅[^lab] |

## Rollback
Stop and remove the container: `docker rm -f nestlab-pg`. The lab folder holds nothing else outside `node_modules`.

## Takeaways
- Pin exact package versions in a lab, and print them at the start of every probe output.
- Keep `experimentalDecorators` and `emitDecoratorMetadata` on in every NestJS TypeScript build. [rule-candidate]
- Measure timing with the server in its own process, several interleaved rounds, and a median.

## Verification status
- Verified: 20 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- The NestJS lab of 2026-12-01: Node.js 24.22.1, TypeScript 6.0.3 emitting CommonJS, NestJS 12.6.3, macOS 26.1 arm64, PostgreSQL 17.12 in Docker 29.8.2; probes and outputs described in this doc. The probe sources and raw outputs are not published, except `probe-smoke` (Step 3); each doc that cites a run describes the setup needed to rebuild it. [^lab]
- The review re-run of 2026-12-02 on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H: Steps 1 to 5 as written, in `node:24.22.1-alpine` (sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53) and `postgres:17.12` (sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9). Results: `tsc` exit 0 and `dist/probe-smoke.js`; output `200 {"msg":"hello"}` and nothing else; the emitted file's line 1 is `"use strict";`, lines 2 to 10 hold the `__decorate` and `__metadata` helpers, and line 11 is `Object.defineProperty(exports, "__esModule", { value: true });` (so `head -c 120` shows only the first and the helpers); after `npm install --save-exact typeorm@1.1.3`, `node -e "require('typeorm/package.json')"` → `Cannot find module '/lab/node_modules/typeorm/package.json.js'`, with TypeORM 1.1.3's `exports` holding `"./*": { "import": "./*", "require": "./*.js" }`; `select version()` → `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- `research/nestjs/review-lab-2026-12-02/` — the probes rebuilt by the review of 2026-12-02 from the `nestjs/` docs' descriptions (the original 2026-12-01 sources were not kept), grouped by doc folder, with their outputs from `node:24.22.1-alpine` and `node:24.22.1-bookworm-slim` containers and from a native run on 2026-12-02: Windows 11 x64 native, Node 24.22.1 (official Windows x64 build), PowerShell 7.6, PostgreSQL 17.12 in Docker on a loopback port. Natively, Steps 1 to 4 as written (both `npm install --save-exact` commands in an empty folder, the Step 2 `tsconfig.json`, the Step 3 probe, then `npx tsc -p tsconfig.json && node dist/probe-smoke.js`) printed `200 {"msg":"hello"}` (`overview/out/windows-native/lab-setup-steps-1-4.txt`), and `Select-String -Path dist\probe-smoke.js -Pattern '^"use strict"','exports, "__esModule"'` found lines 1 and 11 as in the Verify table; every non-timing probe gave the container's behaviour except signal handling, which Windows does not have (`nestjs/fundamentals/lifecycle-events.md`). [^native]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: ESM-only packages and `require(esm)` from Node.js 20.19 and 22.12; the ESM project's `compilerOptions`; Jest on Node.js 24.9+. [^migration]
- [Providers](https://docs.nestjs.com/providers) — NestJS, living. Rank 1. Backs: constructor injection resolved from TypeScript type information. [^docs-providers]

## Related
- `nestjs/learning-path.md` — the reading order and the map of every official page.
- `nestjs/versions-and-migration.md` — NestJS 12 requirements and changes.
- `nestjs/concurrency/synchronization-deep-dive.md` — the deep dive most of these probes feed.
