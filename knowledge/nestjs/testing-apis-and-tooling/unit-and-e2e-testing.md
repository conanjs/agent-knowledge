---
schema: knowledge-doc/v1
type: concept
topic: nestjs/testing-apis-and-tooling
status: draft
applies-to: ["NestJS 12.6.3", "@nestjs/testing 12.6.3", "Jest 30.5.2, Vitest 5.1.2, Supertest 7.3.2 (run)", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/testing-apis-and-tooling/testing-apis-and-tooling-deep-dive.md]
tags: [nestjs, testing, unit-testing, e2e, jest, vitest, supertest, esm]
ranked-sources: true
---

# Unit and end-to-end testing in NestJS 12 with Jest or Vitest

## Summary
**TL;DR:** `Test.createTestingModule()` builds a real Nest container for a test; override methods and `useMocker()` replace what the test should not touch, and `createNestApplication()` gives Supertest a full HTTP application ✅[^docs-testing]. NestJS 12's packages are ESM-only: Vitest runs them as they are, while Jest 30.5.2 on Node.js 24.22.1 loaded them only with `--experimental-vm-modules` ✅[^docs-migration][^lab].
**Use this when:** you write unit or e2e (end-to-end) tests for a NestJS 12 service, or a Jest suite stops loading after the upgrade.
**Not this doc:** testing MCP tools → `nestjs/testing-apis-and-tooling/ai-mcp-and-tooling.md`; request-scoped providers in depth → `nestjs/fundamentals/`.

## Problem
A unit test that builds classes with `new` skips dependency injection ✅[^docs-testing], so it cannot catch a provider missing from a module; an e2e test that starts the whole app on a port needs real databases and is slow to set up ⚠️ unverified (general experience: the Testing page says only that manual end-to-end testing gets hard as an application grows; reviewed 2026-12-04). After the v12 upgrade, a Jest suite that loaded fine can fail before running a test, because the framework packages are now ESM ✅[^docs-migration][^lab].

## Mental model
**Analogy:** a stage rehearsal. The testing module is the real stage with the real script (your modules); an override is an understudy standing in for one actor; `useMocker()` is a stand-in agency that sends someone for every role nobody cast; `createNestApplication()` opens the doors so an audience (Supertest) can watch the full show.

**Artifact:**
```ts
const moduleRef = await Test.createTestingModule({ controllers: [CatsController] })
  .useMocker((token) => token === CatsService ? { findAll: async () => ['mocked'] } : undefined)
  .compile();
expect(await moduleRef.get(CatsController).findAll()).toEqual({ data: ['mocked'] });
```

## How it works
1. **Build.** `createTestingModule()` takes `@Module()` metadata; `compile()` resolves every dependency and rejects if one is missing, for example `Nest can't resolve dependencies of the CatsController (?)` ✅[^docs-testing][^lab].
2. **Replace.** `overrideProvider()`, `overrideGuard()`, `overrideInterceptor()`, `overrideFilter()` and `overridePipe()` end in `useClass`, `useValue` or `useFactory`; `overrideModule().useModule()` swaps a module, matched by reference ✅[^docs-testing].
3. **Auto-mock.** `useMocker(factory)` is called for each unprovided dependency; in the lab once, with `CatsService` ✅[^docs-testing][^lab]. `REQUEST` and `INQUIRER` cannot be auto-mocked ✅[^docs-testing].
4. **Read.** `get()` returns static instances; `resolve()` returns scoped (request or transient) ones, a new instance per context identifier ✅[^docs-testing].
5. **Logs.** Only `error` logs print by default; `setLogger(new CapturingLogger())` records every entry, `assertLogged()` returns the first match and `assertNotLogged()` throws a plain `Error`, so both work in any runner ✅[^docs-testing][^lab].
6. **E2E.** `moduleRef.createNestApplication()` builds an Express app (pass an adapter for Fastify or the Node adapter, which offer `app.inject()`); `await app.init()`, then `request(app.getHttpServer())` ✅[^docs-testing][^lab].
7. **Runner.** Nest does not depend on a runner; new ESM projects get Vitest and CommonJS projects Jest ✅[^docs-testing][^docs-migration].

## Worked example
One spec, `src/tests/cats.spec.ts`, six cases (real module, `overrideProvider`, `useMocker`, missing provider, `CapturingLogger`, Supertest with a `404` for an unknown route), run unchanged on 2026-12-04 ✅[^lab]:

| Runner and input | Result |
|---|---|
| Jest 30.5.2, compiled CommonJS spec | Suite fails to load: `Must use import to load ES Module: /lab/node_modules/@nestjs/testing/index.js` ✅[^lab] |
| Jest 30.5.2 with `NODE_OPTIONS=--experimental-vm-modules` | 6 passed, plus `ExperimentalWarning: VM Modules is an experimental feature` ✅[^lab] |
| Vitest 5.1.2 `--globals`, compiled spec | 6 passed ✅[^lab] |
| Vitest 5.1.2 `--globals`, TypeScript spec, no SWC plugin | 6 passed ✅[^lab] |

The `CapturingLogger` entry read back: `{"level":"warn","context":"CatsService","message":"retrying the cat store once"}` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Jest on Node.js below 24.9 | `ERR_REQUIRE_ASYNC_MODULE` ✅[^docs-migration] | Jest can load the ESM-only packages only on Node.js 24.9+; Node.js itself `require()`s them from 20.19 and 22.12 ✅[^docs-migration]. Corrected on 2026-12-04: this cell read "Older Node cannot `require()` these ESM packages", which contradicts the migration guide's Node.js 20.19 / 22.12 floor for `require(esm)` |
| Jest 30.5.2 on Node.js 24.22.1 without the flag | Suite does not load ✅[^lab] | Jest takes its require(esm) path only when `vm.SourceTextModule?.prototype.hasAsyncGraph` is a function (`supportsSyncEvaluate`) ✅[^jest-src]; `vm.SourceTextModule` exists only with `--experimental-vm-modules`, and `hasAsyncGraph()` was added in Node.js 24.9.0 ✅[^node-vm]. Corrected on 2026-12-04: this check was cited to the lab (`[^lab]`), but the lab read it in `node_modules`, which is not committed; it now cites Jest's source at the tag the lab ran |
| Global guard registered with `useClass` under `APP_GUARD` | `overrideProvider(Guard)` cannot reach it ✅[^docs-testing] | Register `useExisting: Guard` and list `Guard` as a provider ✅[^docs-testing] |
| `overrideModule()` on a dynamic module | Must receive the same object the app registered ✅[^docs-testing] | Modules are matched by reference; calling the factory again makes a new one |
| Vitest with `emitDecoratorMetadata: false` | Injection by type still worked in the lab, cause not found ✅[^lab] | Vite's Oxc transform called directly does follow the setting ✅[^lab] |

## Trade-offs
| Choice | Gains | Costs |
|---|---|---|
| Vitest | Runs ESM and TypeScript as is; default for new ESM projects ✅[^docs-migration][^lab] | Runner globals and Supertest imports may need changes when migrating ✅[^docs-migration] |
| Jest | Default for CommonJS projects ✅[^docs-cli] | Needs Node 24.9+ ✅[^docs-migration] and, in the lab, an experimental Node flag ✅[^lab] |

## Takeaways
- On NestJS 12 with Jest, run `NODE_OPTIONS=--experimental-vm-modules jest` on Node 24.9+ (measured with Jest 30.5.2 on Node.js 24.22.1; a later Jest may not need the flag), or move to Vitest. [rule-candidate]
- Register global enhancers with `useExisting` so tests can override them. [rule-candidate]
- Keep `emitDecoratorMetadata: true` in `tsconfig.json`, as the migration guide's config does.

## Verification status
- Verified: 33 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/testing-apis-tooling-2026-12-04/`](../../../research/nestjs/testing-apis-tooling-2026-12-04/README.md) — the lab of 2026-12-04; raw outputs `out/test-jest-dist.txt`, `out/test-jest-dist-vm-modules.txt`, `out/test-vitest-dist.txt`, `out/test-vitest-src.txt`, `out/test-vitest-src-no-metadata.txt`, `out/check-oxc.txt`; spec `src/tests/cats.spec.ts`; Jest's check in `node_modules/jest-runtime/build/index.js` line 4442. [^lab]
- [Testing](https://docs.nestjs.com/fundamentals/testing) — NestJS, living. Rank 1. Backs: the testing module, overrides, `useMocker`, `get`/`resolve`, `CapturingLogger`, e2e, adapters, global enhancers. [^docs-testing]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: Vitest default, Jest's Node 24.9 floor and `ERR_REQUIRE_ASYNC_MODULE`, migration checklist. [^docs-migration]
- [CLI overview](https://docs.nestjs.com/cli/overview) — NestJS, living. Rank 1. Backs: `nest new` picks Vitest for ESM, Jest for CommonJS. [^docs-cli]
- [jest-runtime `nodeCapabilities.ts` at v30.5.2](https://github.com/jestjs/jest/blob/v30.5.2/packages/jest-runtime/src/internals/nodeCapabilities.ts) — Jest project, 2026. Rank 1. Backs: Edge cases, Jest's `supportsSyncEvaluate` check (re-opened 2026-12-04). [^jest-src]
- [VM (executing JavaScript), Node.js v24 docs](https://nodejs.org/docs/latest-v24.x/api/vm.html) — Node.js project, living. Rank 1. Backs: Edge cases, `vm.SourceTextModule` behind `--experimental-vm-modules`, `hasAsyncGraph()` added in v24.9.0 (read at tag v24.22.1, 2026-12-04). [^node-vm]
- `nestjs/testing-apis-and-tooling/testing-apis-and-tooling-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/testing-apis-and-tooling/testing-apis-and-tooling-deep-dive.md`
- `nestjs/testing-apis-and-tooling/api-styles-openapi-graphql-websockets.md`
- `nestjs/versions-and-migration.md` — the v12 upgrade.
