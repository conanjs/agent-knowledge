---
schema: knowledge-doc/v1
type: reference
topic: nestjs
status: verified
applies-to: ["NestJS 12.0.0 to 12.6.3 (latest on 2026-12-01), and 11.x for comparison", "Node.js 24.22.1 in the lab", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)", "npm registry and GitHub releases read 2026-12-01"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, versions, migration, nestjs-12, esm, require-esm, standard-schema, node-requirements]
ranked-sources: true
---

# NestJS versions and the v11 to v12 migration

## Summary
**TL;DR:** NestJS 12 was released on 2026-08-27 and reached 12.6.3 on 2026-11-26; 11.x still gets patch releases (11.2.12 on 2026-11-25) ✅[^releases]. Version 12 ships ESM-only packages that CommonJS applications load through Node.js's `require(esm)`, so it needs Node.js 20.19+ or 22.12+ to run and 22.22.3+, 24.15+ or 26+ for the CLI generators ✅[^migration][^docs-versions]. Its other changes are mostly additions (Standard Schema validation and serialization, `errorCode`, `errorFormat`, route conflict diagnostics, native observability) plus behaviour changes worth testing: lifecycle hook order, `@Optional()` inheritance, structured log params (on by default), HTTP adapter error mapping, Express draining in-flight requests on shutdown, NATS v3 and the Terminus API ✅[^migration].
**Use this when:** you plan or review an upgrade to NestJS 12, check whether a Node.js version can run it, or wonder why a v12 project behaves differently from a v11 one.
**Not this doc:** how to run the lab used to check these items → `nestjs/lab-setup.md`.

## Scope
Release lines and requirements of NestJS 8 to 12, and every change the official v11 → v12 migration guide lists, each with what to do and whether this knowledge base checked it in the lab. "ESM" = ECMAScript modules; "CommonJS" = Node.js's older `require()` module system; `require(esm)` = Node.js loading an ES module from `require()`.

## Catalog
### Release lines

| Nest | Node.js to run an app | RxJS | Released | Latest on 2026-12-01 |
|---|---|---|---|---|
| 12.x | 20.19+, or 22.12+ on the 22.x line ✅[^docs-versions] | 7.1+ ✅[^docs-versions] | August 2026 ✅[^docs-versions]; 12.0.0 on 2026-08-27 ✅[^releases] | 12.6.3 (2026-11-26) ✅[^releases] |
| 11.x | 20+ ✅[^docs-versions] | 7.1+ ✅[^docs-versions] | January 2025 ✅[^docs-versions] | 11.2.12 (2026-11-25) ✅[^releases] |
| 10.x | 16+ ✅[^docs-versions] | 7.1+ | June 2023 ✅[^docs-versions] | — |
| 9.x | 12+, except 13 ✅[^docs-versions] | 7.1+ | July 2022 ✅[^docs-versions] | — |
| 8.x | 10.13+, except 13 ✅[^docs-versions] | 7.1+ | July 2021 ✅[^docs-versions] | — |

### Node.js requirements of NestJS 12

| Task | Minimum Node.js | Why |
|---|---|---|
| Run an application | 20.19+ or 22.12+; the 21.x line is not supported ✅[^migration] | `@nestjs/core` declares `>= 20`, but its ESM-only packages need unflagged `require(esm)` in a CommonJS app ✅[^migration] |
| `nest new`, `nest generate`, `nest upgrade` | 22.22.3+, 24.15+ or 26+; 23.x and 25.x excluded ✅[^migration] | Inherited from the Angular devkit under `@nestjs/schematics` ✅[^migration] |
| Jest tests | 24.9+ ✅[^migration] | Older versions fail with `ERR_REQUIRE_ASYNC_MODULE` ✅[^migration] |
| AWS Lambda, Node.js 20/22/24 runtimes | Set `NODE_OPTIONS=--experimental-require-module` ✅[^migration] | Lambda disables `require(esm)` by default ✅[^migration] |

### Changes from v11 to v12

| Area | Change | What to do | Checked in this lab |
|---|---|---|---|
| Upgrade tooling | `nest upgrade` moves every recognized `@nestjs/*` package to its v12-compatible major at once, bumps TypeScript to 6 (and Jest to 30 in projects that stay on Jest), applies mechanical edits; `--dry-run` prints the report only ✅[^migration]. Companion packages follow their own release lines, so a v12-compatible one can keep its own major: `@nestjs/throttler` 6.8.0 accepts `@nestjs/core` `^12.0.0` ✅[^docs-versions][^rerun] | Upgrade the global CLI first, run with `--dry-run`, then for real ✅[^migration] | No |
| Packages | Core packages are ESM-only; a CommonJS app may stay CommonJS ✅[^migration] | Nothing, if Node.js meets the table above | Yes: a CommonJS build loaded 12.6.3 on Node.js 24.22.1 ✅[^lab] |
| New projects | `nest new` asks CommonJS or ESM; ESM projects use Vitest, CommonJS ones Jest; all use oxlint ✅[^migration] | Optional for existing projects | No |
| TypeScript | `@nestjs/schematics` 12 requires TypeScript 6 ✅[^migration] | Update `ts-jest` and `typescript-eslint` if npm reports a peer conflict ✅[^migration] | TypeScript 6.0.3 compiled every probe ✅[^lab] |
| Validation | `schema` option on `@Body()`, `@Query()`, `@Param()`, `@RawBody()` plus `StandardSchemaValidationPipe` ✅[^migration] | Optional; class-validator stays supported ✅[^migration] | Yes, with Zod 4.6.7 ✅[^lab] |
| Validation errors | `ValidationPipe` `errorFormat: 'list' \| 'grouped'` ✅[^migration] | Optional | Yes ✅[^lab] |
| Serialization | `StandardSchemaSerializerInterceptor` with `@SerializeOptions({ schema })` ✅[^migration] | Optional | No |
| Errors | `HttpExceptionOptions.errorCode`, serialized in the body ✅[^migration] | Optional | Yes ✅[^lab] |
| Pipes | Refined `transform` signatures; generic `ArgumentMetadata<T>` ✅[^migration] | Adjust hand-typed custom pipes | No |
| Lifecycle | Hooks called by component hierarchy level ✅[^migration] | Re-check code that relies on hook order | Yes ✅[^lab] |
| DI | `@Optional()` read from the class that declares the constructor; 12.1 restores inheritance when the subclass has no constructor ✅[^migration] | Repeat `@Optional()` in redeclared constructors | No |
| Routing | Opt-in `routeConflictPolicy` and `routeResolutionStrategy: 'specificity'` ✅[^migration] | Optional; defaults keep old behaviour ✅[^migration] | No |
| Logging | `ConsoleLogger` treats plain objects after the message as structured params, on by default; `structuredParams: false` restores the old behaviour ✅[^migration] | Check log parsers | No |
| Observability | `@nestjs/observe` SDK via the `instrument` application option ✅[^migration] | Optional | No |
| Config | `@nestjs/config` `validationSchema` takes any Standard Schema; Joi needs v18+, Joi options move under `validationOptions.libraryOptions` ✅[^migration] | Upgrade Joi or switch to Zod | No |
| Terminus | Legacy `HealthIndicator` / `HealthCheckError` removed; use `HealthIndicatorService`; per-indicator `timeout` deprecated in favour of `.withTimeout()` ✅[^migration] | Rewrite custom indicators | No |
| Microservices | NATS v3 (`@nats-io/transport-node`); `GrpcExceptionFilter` and status-specific gRPC exceptions; Kafka `RegExp` patterns; pre-request hook ✅[^migration]; NATS v3 drops the `StringCodec` and `JSONCodec` helpers, Nest serializes NATS packets as JSON strings, and custom NATS deserializers get the full message (`msg.json()`) ✅[^migration] | Replace `nats`; review custom NATS deserializers | No |
| WebSockets | Request-scoped gateways; disconnect reason ✅[^migration] | Optional | No |
| GraphQL | GraphiQL by default; `subscriptions-transport-ws` removed ✅[^migration] | Move to `graphql-ws` | No |
| CLI | Rspack default for monorepos; webpack flags deprecated; `bun` package manager; `nest deploy`; new build flags ✅[^migration]; the `angular` schematic removed; the `decorator` schematic generates the `Reflector.createDecorator()` form ✅[^migration] | Plan a move off webpack | No |
| Express adapter | Drains in-flight requests on shutdown ✅[^migration] | Re-check shutdown tests | No |
| HTTP adapters | Error mapping reworked across the core, Express and Fastify adapters ✅[^migration] | Re-run error-path tests ✅[^migration] | No |

## Lookup notes
- **One major at a time.** Each guide covers one step; upgrade a project several majors behind one major at a time, with a green build and tests between steps ✅[^docs-versions]. `nest upgrade` refuses projects older than v11 ✅[^docs-versions].
- **Companion packages follow their own lines.** Use a release whose `peerDependencies` accept your `@nestjs/core` major; `npm view <package>@<version> peerDependencies` shows it ✅[^docs-versions]. Example: on 2026-12-01 `@nestjs/throttler` was at 6.8.0 while `@nestjs/config` was at 12.1.1 ✅[^lab].
- **Moving your own code to ESM is optional** and needs `.js` extensions on relative imports and `import.meta.dirname` instead of `__dirname` ✅[^migration].

## Takeaways
- Check the Node.js version against both rows (run and CLI) before upgrading to NestJS 12. [rule-candidate]
- Upgrade every `@nestjs/*` package in one step, then run the test suite on Node.js 24.9+ if it uses Jest.
- After the upgrade, test hook order, logs and shutdown explicitly; they changed without a compile error.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64) where the items marked with this note were checked on 2026-12-01, and npm registry versions were read the same day. [^lab]
- The review read of 2026-12-02 (Windows 11 x64 host): the npm registry entry of `@nestjs/throttler` 6.8.0 (`npm view @nestjs/throttler@6.8.0 peerDependencies`) gave `"@nestjs/core": "^7.0.0 || ^8.0.0 || ^9.0.0 || ^10.0.0 || ^11.0.0 || ^12.0.0"`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: every v11 → v12 change, the Node.js requirements, `nest upgrade`, ESM notes. [^migration]
- [Version compatibility](https://docs.nestjs.com/faq/versions) — NestJS, living. Rank 1. Backs: the release table, one major at a time, companion packages. [^docs-versions]
- [Releases · nestjs/nest](https://github.com/nestjs/nest/releases) — NestJS, living. Rank 1. Backs: release dates of 12.0.0, 12.6.3 and 11.2.12. [^releases]

## Related
- `nestjs/lab-setup.md` — the lab that checked the marked items.
- `nestjs/learning-path.md` — where each changed area is explained.
- `versioning/` — semantic versioning and pinning.
