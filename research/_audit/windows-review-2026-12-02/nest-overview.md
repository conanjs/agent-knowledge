# nest-overview review: PR #44 (kb/nestjs), overview docs

Group files: `knowledge/nestjs/best-practices.md`, `knowledge/nestjs/versions-and-migration.md`, `knowledge/nestjs/lab-setup.md`, `knowledge/nestjs/learning-path.md`, `knowledge/nestjs/index.md`, `knowledge/index.md`.
Worktree `D:\Company\ak-wt\pr44-nestjs` (HEAD 1516e70), read only. Validator (read-only run from the worktree root): `PASS (5 warning(s))`, none in these files.

Re-run environment: Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, 2026-12-02.
- `node:24.22.1-alpine` (sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53), Node v24.22.1, npm 11.19.1.
- `postgres:17.12` (sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9; Docker Hub `postgres:17` has the same digest today).
- Packages installed with `--save-exact` at the doc's pins: @nestjs/core, common, platform-express, platform-fastify, testing 12.6.3; typeorm 1.1.3; pg 8.23.1; class-validator 0.15.1; class-transformer 0.5.1; zod 4.6.7; rxjs 7.8.2; reflect-metadata 0.2.2; typescript 6.0.3; @types/node 24.19.4; @types/pg 8.23.1.
- The PR commits no probe sources and no outputs (finding G1), so every probe below is my reconstruction from the docs' descriptions. Lab copy: `D:\Company\labs-windows\review\work-nest-overview\` (`lab\` = sources, `out\` = outputs, `src\` = fetched sources). Containers `kbrevw-nest-overview-*` are removed.

## Findings (most severe first)

**E1** · `lab-setup.md:21` and `:86` · error
- **Claim:** End state: "`node dist/<area>/probe-smoke.js` prints the Node.js, NestJS and TypeScript versions and `200 {"msg":"hello"}`". Verify row 1 expects "`node v24.22.1 core 12.6.3 common 12.6.3 typescript 6.0.3`, then `module format of this file: CommonJS`".
- **What is true:** the probe in Step 3 prints only `200 {"msg":"hello"}`. It has no version or module-format lines. With the Step 2 `tsconfig.json` (`rootDir: ./src`), the output is `dist/probe-smoke.js`, not `dist/<area>/…`.
- **Evidence:** Step 1 install, Step 2 `tsconfig.json` and Step 3 code copied verbatim, then `npx tsc -p tsconfig.json && node dist/probe-smoke.js` → `tsc-exit=0`, `ls dist` → `probe-smoke.js`, output `200 {"msg":"hello"}` (nothing else). The emitted file starts with `"use strict";` and `Object.defineProperty(exports, "__esModule"…`, so the build is CommonJS, but the probe never prints that.
- **Suggested fix (:21):** "**End state:** `node dist/probe-smoke.js` prints `200 {"msg":"hello"}`, and `dist/probe-smoke.js` is CommonJS output."
- **Suggested fix (:86, Verify row 1):** "| Module format | `head -c 120 dist/probe-smoke.js` | `"use strict";` and `Object.defineProperty(exports, "__esModule", …)`: CommonJS output ✅[^lab] |"
- **Confidence:** high.

**E2** · `learning-path.md:6`, `:16`, `:21`, `:59`, `:60`, `:69`; `nestjs/index.md:15` · error
- **Claim:** "The official site's sidebar on 2026-12-01 had 190 entries in 26 sections" (also "190 menu entries" in `applies-to`, the TL;DR and the index). The map lists "Coming to Nest (6)" and "FAQ (12)".
- **What is true:** 190 is the count at docs commit ec4a9e1, which is dated 2026-11-30T08:14:53Z, not 2026-12-01. On 2026-12-01 two more entries landed on master: commit 3ca971d (07:34Z) added FAQ "Batteries included" (`/faq/batteries-included`), and commit d106a7d (07:38Z) added "From Laravel" (`/migrating/laravel`). The live site serves both pages prerendered, and its sitemap lists 192 URLs, with lastmod 2026-12-01 for the two new pages. The map is therefore stale for the live docs. The 190 can only have held for the early hours of 2026-12-01.
- **Evidence:**
  - GitHub API: `commits/ec4a9e1…` → `2026-11-30T08:14:53Z`; `commits?path=src/app/shared/nav/nav-items.ts` → d106a7d and 3ca971d, both 2026-12-01; master HEAD e040060 (2026-12-01T07:56:31Z).
  - `git diff --no-index` between nav-items.ts at ec4a9e1 and at master → `+ { title: 'From Laravel', path: '/migrating/laravel' }` and `+ { title: 'Batteries included', path: '/faq/batteries-included' }`.
  - Counting non-comment `path: '` entries gives 190 at ec4a9e1 and 192 at master.
  - `curl` → `/migrating/laravel 200 330688` bytes and `/faq/batteries-included 200 202922` bytes. `https://docs.nestjs.com/sitemap.xml` holds 192 `<loc>` entries.
- **Suggested fix (:21):** "At docs repository commit e040060 (2026-12-01), the sidebar defined in `nav-items.ts` had 192 entries that open a docs page, in 26 sections ✅[^nav]; the map below follows it."
- **Suggested fix (rows):** "| Coming to Nest (7) | From Express, Fastify, Spring Boot, ASP.NET Core, Django, FastAPI, Laravel | not yet |" and "| FAQ (13) | Batteries included, Nest vs Fastify/Express/Hono, Serverless, … , Version compatibility | … |". Then the sum at :69 becomes 192, with `… + 7 + 13 + …`.
- **Other changes:** `applies-to` and the TL;DR say 192. `nestjs/index.md:15` says "a map of the 26 sections (192 entries)". The [^nav] URL is repinned to e040060. As an alternative, keep the ec4a9e1 pin, write "at commit ec4a9e1 (2026-11-30)" instead of "on 2026-12-01", and add one sentence naming the two entries added on 2026-12-01.
- **Confidence:** high on the facts; medium on calling it an error rather than a gap (a reader who read the site before 07:34Z on 2026-12-01 saw 190).

**E3** · `versions-and-migration.md:47` · error
- **Claim:** "`nest upgrade` moves every `@nestjs/*` package to its v12 major".
- **What is true:** the guide says "every **recognized** `@nestjs/*` package to its **v12-compatible** major". Companion packages keep their own majors. The doc's own Lookup note (:71) shows `@nestjs/throttler` at 6.8.0, and that release accepts Nest 12.
- **Evidence:** `content/migration.md` at ec4a9e1, line 29. `npm view @nestjs/throttler@6.8.0 peerDependencies` → `"@nestjs/core": "^7.0.0 || … || ^12.0.0"`. `npm view @nestjs/throttler dist-tags` → `latest: 6.8.0`.
- **Suggested fix:** "`nest upgrade` moves every recognized `@nestjs/*` package to its v12-compatible major (12.x for the framework packages; companion packages such as `@nestjs/throttler` keep their own majors), bumps TypeScript to 6, applies mechanical edits; `--dry-run` prints the report only ✅[^migration]"
- **Confidence:** high.

**E4** · `lab-setup.md:107` · error (low impact; the symptom and the fix are right)
- **Claim:** cause "TypeORM 1.1.3 lists only some paths in its package `exports`, and `package.json` is not one of them".
- **What is true:** if `package.json` matched no `exports` entry, Node.js would throw `ERR_PACKAGE_PATH_NOT_EXPORTED`. TypeORM 1.1.3 has a catch-all `"./*": { "require": "./*.js", "import": "./*" }`. `require('typeorm/package.json')` matches it and resolves to `package.json.js`, which does not exist. That is why the message names `package.json.js`.
- **Evidence:** `node_modules/typeorm/package.json` `exports` → `"./*.js": "./*.js"`, `"./*": {"require": "./*.js", "import": "./*"}`. `node -e "require('typeorm/package.json')"` → `MODULE_NOT_FOUND Cannot find module '/lab/node_modules/typeorm/package.json.js'`.
- **Suggested fix (Cause cell):** "TypeORM 1.1.3's package `exports` maps every other subpath through `"./*": { "require": "./*.js" }`, so `require('typeorm/package.json')` resolves to a `package.json.js` that does not exist ✅[^lab]"
- **Confidence:** high.

**G1** · `lab-setup.md:90–102`, `:125`; `best-practices.md:70`, `:79` · gap
- **Claim:** "The probes behind each `nestjs/` doc, all run on 2026-12-01 ✅[^lab]". [^lab] reads "probes and outputs described in this doc". best-practices :70 says "re-run the matching probe in `lab-setup.md` after upgrading".
- **What is true:** the only probe source anywhere in the PR is `probe-smoke` (Step 3). The other 14 probes named in the table, and all saved outputs, are not in the repository, so the step at best-practices :70 cannot be followed. The [^lab] entries cite no local path.
- **Evidence:** `git grep -l -e probe-singleton-races -e probe-cron-replicas -e probe-db-guards HEAD` matches only the five `knowledge/nestjs/*.md` docs. `git ls-tree -r --name-only HEAD | Select-String nest` lists only `knowledge/nestjs/**`, with no `research/` folder for NestJS.
- **Suggested fix (best-practices :70):** "Lab results hold for the versions in `applies-to`. The probe sources are not published, so after upgrading NestJS, TypeORM or Node.js, repeat the run that the doc in a practice's Evidence column describes."
- **Suggested fix (lab-setup :90):** "The probes behind each `nestjs/` doc, all run on 2026-12-01 ✅[^lab]; only `probe-smoke` (Step 3) is published, and each doc below describes its own probe's setup and output:"
- **Follow-up for the maintainer, not the fix pass:** publish the probe sources and outputs and cite their path in each [^lab] entry. The fix brief forbids `research/` edits.
- **Confidence:** high.

**G2** · `best-practices.md:21`, `:79` (rows NB-2, NB-3, NB-7, NB-8, NB-9, NB-12, NB-13, NB-15, NB-16, NB-18, NB-19, NB-22) · gap
- **Claim:** "Every practice is backed by a doc under `knowledge/nestjs/`" (:21). [^lab] says "each row names the doc that holds the run" (:79).
- **What is true:** these 12 lab-backed rows name no doc. Each number does exist in another doc (all checked, all equal):
  - NB-2 → `fundamentals/modules-and-dependency-injection.md:64`, `:74`
  - NB-3 → `fundamentals/modules-and-dependency-injection.md`
  - NB-7, NB-8, NB-9 → `request-pipeline/request-lifecycle.md:29–33`, `:62`, `:70`, `:72`
  - NB-12, NB-13 → `request-pipeline/validation-and-errors.md:56`, `:63–64`
  - NB-15 → `fundamentals/lifecycle-events.md:57`, `:73`
  - NB-16 → `fundamentals/injection-scopes.md:42`
  - NB-18 → `concurrency/concurrency-model.md:86`, `concurrency/choosing-a-concurrency-guard.md:30`
  - NB-19 → `concurrency/choosing-a-concurrency-guard.md:29`, `concurrency/concurrency-model.md:90`
  - NB-22 → `concurrency/choosing-a-concurrency-guard.md:36`
- **Evidence:** reading the table rows :28–66 next to the grep results quoted above.
- **Suggested fix:** append the path to each of those Evidence cells, for example NB-2: "The later registration won with no warning ✅[^lab]; `fundamentals/modules-and-dependency-injection.md`". Do the same for the other eleven rows with the paths listed above.
- **Confidence:** high.

**G3** · `best-practices.md:6` (with `:70`) · gap
- **Claim:** `applies-to` lists NestJS 12.6.3, TypeORM 1.1.3 on PostgreSQL 17.12, Node.js 24.22.1 and TypeScript 6.0.3. Lookup notes say "Lab results hold for the versions in `applies-to`".
- **What is true:** several rows rest on libraries whose versions `applies-to` does not give:
  - NB-9: `@nestjs/platform-fastify`
  - NB-10, NB-12: class-validator 0.15.1, class-transformer 0.5.1
  - NB-17, NB-23: nestjs-cls 7.1.0, `@nestjs-cls/transactional` 4.0.4
  - NB-19: async-mutex 0.5.0
  - NB-24: `@nestjs/schedule` 12.0.4
  - NB-18 to NB-22: pg 8.23.1

  `lab-setup.md:33` pins all of them.
- **Evidence:** `best-practices.md:6` against `lab-setup.md:33`. `npm view <pkg> time` confirms each pinned version exists, and none had a later stable release before 2026-12-02, except `typescript` (7.0.2) and `@types/node` (26.6.11, another major).
- **Suggested fix (`applies-to`):** `["NestJS 12.6.3 (with @nestjs/platform-express and @nestjs/platform-fastify)", "TypeORM 1.1.3 with pg 8.23.1 on PostgreSQL 17.12", "class-validator 0.15.1, class-transformer 0.5.1", "@nestjs/schedule 12.0.4", "nestjs-cls 7.1.0 with @nestjs-cls/transactional 4.0.4", "async-mutex 0.5.0", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]`
- **Confidence:** high.

**G4** · `best-practices.md:28` (NB-1) · gap (over-broad)
- **Claim:** "read `UnknownDependenciesException` as a missing export or import" (Applies: `always`).
- **What is true:** the same exception has other documented causes:
  - a parameter that is undefined or `Object` at run time: `import type`, interfaces, circular file imports;
  - self-injection;
  - a provider placed in `imports`;
  - in v12, a subclass constructor that dropped `@Optional()`, which this PR's own `versions-and-migration.md:57` and `modules-and-dependency-injection.md:75` describe.
- **Evidence:** Common errors page (`content/faq/errors.md` at ec4a9e1):
  - "The most common cause is that `<unknown_token>` is not available …"
  - it also covers self-injection;
  - "This commonly occurs when using 'import type' instead of 'import' for injectable classes".

  Providers page (`content/components.md:130`): an interface parameter "fails at startup with a 'Nest can't resolve dependencies' error". Migration guide :207: "Nest throws `UnknownDependenciesException` where v11 resolved such a parameter as `undefined`".
- **Suggested fix (Practice cell):** "Export it from its module and import that module; read `UnknownDependenciesException` first as a missing export or import, then check for an interface or `import type` parameter, a circular file import, or (v12) a subclass constructor that dropped `@Optional()` ✅[^docs-errors]". Add the reference: "- [Common errors](https://docs.nestjs.com/faq/common-errors) — NestJS, living. Rank 1. Backs: causes of the "can't resolve dependencies" error. [^docs-errors]"
- **Confidence:** high.

**G5** · `versions-and-migration.md:21` (and table :45–67) · gap
- **Claim:** Scope: "every change the official v11 → v12 migration guide lists".
- **What is true:** the table leaves out several items that the guide lists:
  - "**HTTP adapter error mapping** has been reworked across the core, Express, and Fastify adapters" (guide :444). This is a behaviour change the guide tells readers to verify with their tests.
  - "The `angular` schematic has been removed" and "the `decorator` schematic now generates decorators in the `Reflector.createDecorator()` form" (:349).
  - NATS v3 "dropped the `StringCodec` and `JSONCodec` helpers", plus JSON-string serialization (:184, :197).
  - `nest upgrade` "bumps Jest to v30" (:85).
- **Evidence:** `content/migration.md` at ec4a9e1, lines cited. Its content is unchanged on master (GitHub compare ec4a9e1...master lists no change to `content/migration.md`).
- **Suggested fix:**
  - New row after "Express adapter": "| HTTP adapters | Error mapping reworked across the core, Express and Fastify adapters ✅[^migration] | Re-run error-path tests | No |"
  - CLI row's Change cell gets: "; the `angular` schematic removed; the `decorator` schematic generates `Reflector.createDecorator()` ✅[^migration]"
  - Microservices row's Change cell gets: "; NATS v3 drops `StringCodec`/`JSONCodec`, and custom NATS deserializers get the full message (`msg.json()`) ✅[^migration]"
- **Confidence:** high.

**G6** · `versions-and-migration.md:16` · gap
- **Claim:** "Its other changes are mostly additions (…, structured log params, native observability) plus a few behaviour changes worth testing: lifecycle hook order, `@Optional()` inheritance, NATS v3 and the Terminus API".
- **What is true:** structured log params are on by default in v12 and change `ConsoleLogger` output. The guide says "This behavior is on by default in v12; set `structuredParams: false` to restore the previous behavior". The doc's own Logging row (:59) and Takeaway (:77) treat it as a behaviour change. Two other guide items are also behaviour changes: Express draining in-flight requests on shutdown, and the reworked HTTP adapter error mapping.
- **Evidence:** guide :395–401, :443–444.
- **Suggested fix:** "Its other changes are mostly additions (Standard Schema validation and serialization, `errorCode`, `errorFormat`, route conflict diagnostics, native observability) plus behaviour changes worth testing: lifecycle hook order, `@Optional()` inheritance, structured log params (on by default), HTTP adapter error mapping, Express draining in-flight requests on shutdown, NATS v3 and the Terminus API ✅[^migration]."
- **Confidence:** high.

**G7** · `learning-path.md:21`, `:71`, `:82` · gap
- **Claim:** "one more page (`/enterprise`, consulting) is outside the menu ✅[^nav]". Also "Several page files have different names from their URLs (… `components.md` is `/providers`, `provider-scopes.md` is `/fundamentals/injection-scopes`) … ✅[^nav]". [^nav] is `nav-items.ts`, and the References entry says it "Backs: … the page-file names and their URLs; the unlisted page".
- **What is true:**
  - `/enterprise` is not a docs page. `app.routes.ts` maps `{ path: 'enterprise', redirectTo: 'consulting' }`, and `consulting` has a `RedirectGuard` with `externalUrl: 'https://enterprise.nestjs.com'`. A later `enterprise` component route is shadowed by the redirect. The URL is not prerendered: it returns the same 19,796-byte client shell as an unknown URL, and it is not in sitemap.xml.
  - The file-to-URL mapping is right, but it comes from `app.routes.ts` (`ComponentsComponent` at `providers`) and `fundamentals.routes.ts` (`ProviderScopesComponent` at `injection-scopes`). `nav-items.ts` holds titles and paths only, so it backs neither claim.
- **Evidence:** raw `src/app/app.routes.ts` lines 39–43 and 98–109, and `src/app/homepage/pages/fundamentals/fundamentals.routes.ts` lines 11 and 68–70, both at ec4a9e1. `curl` → `/enterprise 200 19796` and `/fundamentals/this-page-does-not-exist 200 19796`.
- **Suggested fix (:21):** "One route outside the menu, `/enterprise`, is not a docs page: it redirects to `/consulting`, which sends the browser to the external consulting site enterprise.nestjs.com ✅[^routes]."
- **Suggested fix (:71):** end with "✅[^routes]" instead of "✅[^nav]".
- **Suggested fix (References):** add "- [app.routes.ts and fundamentals.routes.ts (docs.nestjs.com, commit ec4a9e1)](https://github.com/nestjs/docs.nestjs.com/blob/ec4a9e1cd35e2f5fb46cd86f4851eaffd1f66fdb/src/app/app.routes.ts) — NestJS, 2026. Rank 1. Backs: the `/enterprise` redirect; `components.md` served at `/providers`, `provider-scopes.md` at `/fundamentals/injection-scopes`. [^routes]". In the [^nav] entry, delete "the page-file names and their URLs; the unlisted page".
- **Confidence:** high.

**G8** · `learning-path.md:55` · gap
- **Claim:** "Standalone apps (1) | … | used by the lab's database probes (`lab-setup.md`); not explained yet".
- **What is true:** `lab-setup.md` never mentions standalone applications or `createApplicationContext`. Its Summary says each probe starts an application on a random port and calls it with `fetch`. The one documented use is the dependency-injection probe in `fundamentals/modules-and-dependency-injection.md:58` ("`NestFactory.createApplicationContext(Module, { abortOnError: false })`").
- **Evidence:** grep for `createApplicationContext|[Ss]tandalone` over `knowledge/nestjs/` finds only `modules-and-dependency-injection.md:58`, `lifecycle-events.md:41` and this row.
- **Suggested fix:** "| Standalone apps (1) | Standalone apps | used by the dependency-injection probe (`fundamentals/modules-and-dependency-injection.md`, `NestFactory.createApplicationContext()`); not explained yet |"
- **Confidence:** high.

**G9** · `lab-setup.md:6`, `:25`, `:114`, `:125` · gap
- **Claim:** `applies-to` lists "PostgreSQL 17.12 and Redis 7.4.12 containers". Needs says "Docker, only for the probes that use PostgreSQL or Redis". Rollback runs `docker rm -f nestlab-pg nestlab-redis`.
- **What is true:** no step starts a Redis container, no probe in the table uses Redis, and no `nestjs/` doc reports a Redis run (Redis appears only as docs-only options in the concurrency docs). Rollback removes a container the steps never create.
- **Evidence:** the grep for `Redis` over `knowledge/nestjs/` shows docs-only mentions in `choosing-a-concurrency-guard.md:40` and `replicas-and-scheduled-jobs.md:43`, `:68`, `:79`, and nothing in any probe or result.
- **Suggested fix:**
  - `applies-to`: "PostgreSQL 17.12 container".
  - Needs (:25): "Docker, only for the probes that use PostgreSQL."
  - Rollback (:114): "Stop and remove the container: `docker rm -f nestlab-pg`."
  - [^lab] (:125): drop "and Redis 7.4.12".
  - KB-13 reason for the removal: unused, so not verifiable.
- **Confidence:** high.

**N1** · `lab-setup.md:38` · nit
- **Claim:** "The lab uses the `compilerOptions` of the ESM project that `nest new` generates ✅[^migration], with `"types": ["node"]`…".
- **What is true:** the block is a subset of the guide's set and differs from it in several ways:
  - it omits `declaration`, `removeComments`, `allowSyntheticDefaultImports`, `sourceMap` and `incremental`;
  - `rootDir` is `./src` instead of `.`;
  - `types` is `["node"]` instead of `["vitest/globals", "node"]`.
- **Evidence:** guide :479–505.
- **Suggested fix:** "The lab uses a subset of the `compilerOptions` of the ESM project that `nest new` generates ✅[^migration], with `rootDir` set to `./src`, `"types": ["node"]` and no `"type": "module"` in `package.json`, so `"module": "nodenext"` emits CommonJS ✅[^lab]."
- **Confidence:** high.

**N2** · `lab-setup.md:16` · nit
- **Claim:** "Each probe starts a Nest application on a random port, sends requests with `fetch`, …".
- **What is true:** the DI probe uses `createApplicationContext` with no HTTP (`modules-and-dependency-injection.md:58`), and the cron probes fire timers rather than requests.
- **Suggested fix:** "Most probes start a Nest application on a random port, send requests with `fetch`, print what they saw, and close the application; the dependency-injection probe builds an application context without HTTP, and database probes use a PostgreSQL container."
- **Confidence:** high.

**N3** · `lab-setup.md:78`, `:88` · nit
- **Claim:** `docker run … postgres:17` (a floating tag), and the expected version string `… on aarch64-unknown-linux-gnu, …`.
- **What is true:** the doc pins 17.12 elsewhere. `postgres:17` equals 17.12 today (same digest as `postgres:17.12`), but the tag will move. The architecture part of the string depends on the host: on x86-64 the same image prints `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit`.
- **Suggested fix:**
  - :78: use `postgres:17.12`.
  - :88 expected: "`PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on <arch>-…` (`aarch64-unknown-linux-gnu` on the arm64 lab host, `x86_64-pc-linux-gnu` on x86-64) ✅[^lab]"
- **Confidence:** high.

**N4** · `best-practices.md:66` (NB-24) · nit
- **Claim:** "claim each tick or use `@OnOneInstance()`".
- **What is true:** `@OnOneInstance()` comes from the separate `@nestjs/locks` package (0.0.6 on npm, 2026-11-06), not from `@nestjs/schedule`. The lab did not run it; `choosing-a-concurrency-guard.md:40` says "Not run in the lab". The docs' example passes a key: `@OnOneInstance({ key: 'invoices:nightly-export' })` (task-scheduling.md :424–434).
- **Suggested fix:** "Assume they run on every replica; claim each tick, or use `@OnOneInstance({ key })` from `@nestjs/locks` (docs only, not run in the lab); add `waitForCompletion` to long jobs"
- **Confidence:** high.

**N5** · `learning-path.md:31` · nit
- **Claim:** "Outbox".
- **What is true:** the menu entry is titled "Transactional outbox" (`/reliability/outbox`).
- **Suggested fix:** "Async local storage, TypeORM, Task scheduling, Distributed locks, Idempotency keys, Transactional outbox".
- **Confidence:** high.

**N6** · `best-practices.md:73` · nit
- **Claim:** "they cover most production data bugs seen in the lab's scenarios".
- **What is true:** the lab saw no production bugs, and "most" is not measured.
- **Suggested fix:** "Review new NestJS code against `NB-10`, `NB-17`, `NB-18` and `NB-21` first: they are the practices whose lab scenarios lost or duplicated data."
- **Confidence:** medium.

**N7** · `best-practices.md:31` (NB-4) · nit
- **Claim:** "Do not use barrel files for module and provider classes in the same folder".
- **What is true:** the docs say "Avoid barrel files for module and provider classes. In particular, don't use a barrel file to import files within the same directory". The same-folder case is the worst one, not the only one.
- **Suggested fix:** "Avoid barrel files for module and provider classes, above all for imports within the barrel's own folder".
- **Confidence:** high.

**N8** · `best-practices.md:51` (NB-14) · nit
- **Claim:** `app.enableShutdownHooks()` with Applies `always`.
- **What is true:** the Lifecycle Events page names two limits:
  - Shutdown hooks are off by default because the listeners consume resources, and several Nest apps in one process (for example parallel tests) trigger Node's too-many-listeners warning (:98).
  - On Windows, `SIGTERM` never works (:96).
- **Suggested fix (Situation cell):** "A service under a process manager or container platform (call it in `main.ts`, not in every test app)"
- **Confidence:** medium.

**N9** · `learning-path.md:16`, `:21` · nit
- **Claim:** "190 entries in 26 sections" of the sidebar.
- **What is true:** the counts leave out four sidebar items that link to other sites: the top-level "API Reference" and "Official courses", FAQ → "Examples", and Discover → "Jobs board". On the site the sidebar has 28 top-level items. The doc never states this counting rule.
- **Evidence:** in `nav-items.ts` at ec4a9e1, 190 non-comment `path:` entries and 4 non-comment `externalUrl:` entries.
- **Suggested fix:** add to the :21 sentence: "…, counting only entries that open a docs page (the four links to other sites, API Reference, Official courses, FAQ → Examples and Discover → Jobs board, are left out)".
- **Confidence:** high.

**N10** · `learning-path.md:70` · nit
- **Claim:** "so a link checker cannot catch a wrong docs URL".
- **What is true:** a status-code checker cannot. But unknown paths get the 19,796-byte client shell, while real pages are prerendered (190–500 KB), and https://docs.nestjs.com/sitemap.xml lists every prerendered page (192 today).
- **Suggested fix:** "…, so a status-code link checker cannot catch a wrong docs URL; check the path against the menu file or https://docs.nestjs.com/sitemap.xml instead ✅[^nav]."
- **Confidence:** high.

## Cross-items

- **nest-fundamentals**, `knowledge/nestjs/fundamentals/modules-and-dependency-injection.md:89` (nit, over-broad)
  - **Claim:** the Takeaway says "Read `UnknownDependenciesException` as "missing export or import": check the module named in the message first."
  - **What is true:** the same exception has other documented causes:
    - `import type` or an interface parameter that is undefined or `Object` at run time;
    - self-injection;
    - a provider placed in `imports`;
    - in v12, a redeclared subclass constructor without `@Optional()`, which this same doc's line 75 describes.
  - **Evidence:** `content/faq/errors.md` at docs commit ec4a9e1 lists these causes, including "This commonly occurs when using 'import type' instead of 'import' for injectable classes". `content/components.md:130` covers interfaces and `import type`.
  - **Suggested fix:** "Read `UnknownDependenciesException` first as "missing export or import" and check the module named in the message; if that module is right, look for an `import type` or interface parameter, a circular file import, or a v12 subclass constructor without `@Optional()`."
  - **Confidence:** high.

## Checked and correct

### versions-and-migration.md (62 ✅ counted = 62 stated)
- **Release dates (GitHub API, UTC):** v12.0.0 published 2026-08-27T12:23:49Z, v12.6.3 2026-11-26T11:07:23Z, v11.2.12 2026-11-25T08:40:38Z. npm: `@nestjs/core` latest 12.6.3, legacy 11.2.12; 12.0.0 published to npm 2026-08-27T07:03Z. v12.1.0 exists (2026-09-23).
- **Release lines table (8.x–12.x):** Node.js, RxJS and "Released" values match `content/faq/versions.md` at ec4a9e1, which is unchanged on master.
- **Node.js table:**
  - Run floor 20.19+/22.12+ and 21.x unsupported match the guide :39–42.
  - CLI floor matches the guide :40/:52 and `npm view @nestjs/schematics engines` → `^22.22.3 || ^24.15.0 || >=26.0.0`. Its TypeScript peer is `^6.0.0`.
  - Jest 24.9+ and `ERR_REQUIRE_ASYNC_MODULE` match :85. Lambda `NODE_OPTIONS=--experimental-require-module` matches :44–48.
  - `@nestjs/core` engines `>= 20` matches both the v12.6.3 source `packages/core/package.json` and the installed package.
- **Change table:** every row's wording matches the guide (Standard Schema `schema` option, `StandardSchemaValidationPipe`, `errorFormat`, serializer, `errorCode`, `ArgumentMetadata<T>`, hook levels, `@Optional()` plus the 12.1 note, routing defaults, `structuredParams`, observe/`instrument`, Joi v18 and `libraryOptions`, Terminus, NATS/gRPC/Kafka/pre-request hook, WebSockets, GraphQL, CLI, Express drain). The omissions are G5.
- **Lookup notes:** "one major at a time", `nest upgrade` refuses projects older than v11, and the `npm view … peerDependencies` advice all match versions.md :35–45. Throttler 6.8.0 (2026-11-16) and config 12.1.1 (2026-11-06) were the latest on 2026-12-01 (npm time). ESM `.js` extensions and `import.meta.dirname` match guide :511–535.
- **Rows marked "Yes" (lab), re-run in node:24.22.1-alpine (`out\probe-v12.txt`):**
  - CommonJS build loads 12.6.3: `node v24.22.1 core 12.6.3 zod 4.6.7 format CommonJS`. All five `@nestjs/*` 12.6.3 packages have `"type": "module"`. Match.
  - TypeScript 6.0.3 compiled every probe I wrote: match.
  - Zod 4.6.7 with `@Body({ schema })` and `StandardSchemaValidationPipe`: good body → `201 {"body":{"customer":"c1","qty":2}}` (isAdmin stripped); bad body → `400 {"message":["customer: Invalid input: expected string, received number","qty: Too small: expected number to be >0"],…}`. Match.
  - `errorFormat`: `'list'` → `{"message":["customer must be a string"],…}`; `'grouped'` → `{"message":{"customer":["customer must be a string"]},…}`. Match.
  - `errorCode`: `400 {"message":"Password is too weak","error":"Bad Request","statusCode":400,"errorCode":"WEAK_PASSWORD"}`. Match.
  - Lifecycle levels: `Pool start`/`Clock start` at the same ms, `Repo start (depends on Pool)` after both ended. Match with v12.6.3 `on-module-init.hook.ts` (levels ascending, `Promise.all` per level, module class last; modules by distance in `nest-application-context.ts:458–539`). Timings: not compared, shared machine, x86-64.

### lab-setup.md (17 ✅ counted = 17 stated)
- Every pinned version in Step 1 exists on npm (publish times read 2026-12-02).
- Steps 1–4 as written: install, `tsc` exit 0, `200 {"msg":"hello"}`, CommonJS output. Match except for E1.
- `"module": "nodenext"` without `"type": "module"` emits CommonJS: confirmed.
- Decorator metadata: rebuilt with `emitDecoratorMetadata: false`, the app started and answered `500 {"statusCode":500,"message":"Internal server error"}` (the service was not injected). That supports "must stay on" ([^docs-providers]: `content/components.md:128`).
- Troubleshooting:
  - `ReferenceError: Cannot access 'BService' before initialization` is thrown at `__metadata("design:paramtypes", [BService])`, before any Nest output: match.
  - `error TS7016: Could not find a declaration file for module 'pg'` (pg 8.23.1 has no `types`), and installing `@types/pg@8.23.1` fixes it (tsc exit 0): match.
  - typeorm symptom and fix: match (cause: E4).
  - Jest row: matches the guide.
- PostgreSQL steps: `CREATE DATABASE lab_concurrency` works, and `select version()` gives 17.12 (x86-64 string, N3).
- Probe table "300 ms busy loop … about 270 ms" equals `concurrency/concurrency-model.md:76` (median 274.1 ms). Not re-run (timing, shared machine).
- `require(esm)` floors: the guide says it. The Summary's "ES modules only" is confirmed by `"type": "module"` in each package.

### best-practices.md (26 ✅ counted = 26 stated)
Sources opened at docs commit ec4a9e1 and Nest tag v12.6.3:
- NB-3 "order of instantiation is indeterminate" and NB-4 barrel files: circular-dependency.md (N7 for scope).
- NB-6 "because middleware runs before a route handler is selected": request-lifecycle.md.
- NB-11: `validation.pipe.ts:392–398` `toValidate` skips `[String, Boolean, Number, Array, Object, Buffer, Date]`.
- NB-14: lifecycle-events.md :17, :79.

Re-run in node:24.22.1-alpine:
- **NB-2:** a duplicate `TAX` token resolved to `0.2`, with no warning or error logged.
- **NB-7:** order `guard APP_GUARD -> guard useGlobalGuards`. With both global filters, `{"filter":"useGlobalFilters",…}` answered.
- **NB-8:** `tap ran` on `/ok` only; not on `/boom` (403).
- **NB-9:**
  - Fastify middleware error with a `res.code()` filter → `500 {"filter":"global","message":"res.code is not a function"}`, and the filter ran twice.
  - The recommended `HttpAdapterHost.httpAdapter.reply()` filter answered `403 {"via":"httpAdapter.reply","message":"mw says no"}` on both Express and Fastify.
- **NB-10:** with no pipe, `isAdmin` passed through and `customer: 7` reached the handler. With `whitelist+transform`, the handler got a DTO instance and `isAdmin` was gone.
- **NB-12:** `GET /page?page=2` → `400 {"message":["page must be an integer number"],…}`.
- **NB-13:** `errorCode` serialized. A plain `Error` → `500 {"statusCode":500,"message":"Internal server error"}`.
- **NB-15:** same-level hooks started together, and the dependent provider ran after them.
- **NB-16:** 3 requests → `request-scoped instances 3 onModuleInit calls 0`.
- **NB-20 (PostgreSQL 17.12):** `1 of 20 inserts succeeded; failures: QueryFailedError 23505`.
- **NB-22 (PostgreSQL 17.12):** both writers read version 1; writer 2 saved (version 2); the stale writer 1 `save()` succeeded with no error, and the final row is `{"title":"from writer 1 (stale)","version":1}`.

Consistency with the owning docs (all equal):
- NB-5: 3 unscoped classes; 2.27×.
- NB-17: 195 of 200.
- NB-18: 1 of 100 / 200 of 200.
- NB-19: 101 of 200.
- NB-21: 0 of 20 vs 20 of 20; sorted by hash; `SET LOCAL lock_timeout`.
- NB-23: misrouted parallel and nested writes.
- NB-24: 2.00/s, 1.00/s, max 3 concurrent.

### learning-path.md (6 ✅ counted = 6 stated)
- nav-items.ts at ec4a9e1: 26 sections and 190 internal entries; the sum line adds up. Every section's page list and count matches the file, except as noted in E2 and N9.
- `/fundamentals/this-page-does-not-exist` → HTTP 200 (19,796-byte shell): match.
- The `components.md` → `/providers` and `provider-scopes.md` → `/fundamentals/injection-scopes` mappings are correct (the source is G7).
- Each "Covered here by" target exists and covers the named topic. Checked: Reliability row docs mention idempotency, outbox and `@nestjs/locks`; Fastify middleware in request-lifecycle.md; dependency errors in modules-and-dependency-injection.md.

### nestjs/index.md and knowledge/index.md
- Docs table types and statuses equal each doc's front matter. Subtopic links exist.
- Related targets `javascript/`, `js-runtime/`, `concurrency/` and `software-design/oop/dependency-injection.md` exist.
- The root nestjs row ("3 subtopics + 4 docs", 24 practices, NestJS 12.6.3, Node.js 24, PostgreSQL 17) is correct.
- PR #44 adds only that row to the root index. PR #51 changes only the go row, so the two do not conflict on the same lines.
- Count fix in `nestjs/index.md:15`: E2.

### All cited URLs
HTTP 200 for every one:
- docs.nestjs.com pages (prerendered sizes 190–264 KB);
- `github.com/nestjs/nest/releases` and `github.com/nestjs/nest`;
- the two GitHub blob links (200 with a browser user agent; 503 to a bare curl user agent, a GitHub rate response);
- diataxis.fr.

## Not checked

- **Original probes:** not re-run, because their sources are not in the repository (G1). Every re-run above is my own reconstruction from the docs' text.
- **Timing claims:** NB-5 2.27× CPU and lab-setup "about 270 ms". Not compared: shared machine, x86-64. Checked only against the owning docs' numbers.
- **Not re-run, owned by other groups:** NB-17 (195 of 200), NB-18, NB-19, NB-21, NB-23 and NB-24 (concurrency and DB probes of nest-sync and nest-concurrency), and NB-3 cycle errors. Checked for consistency only.
- **Docs-only claims, not run:** Jest on Node.js older than 24.9 (`ERR_REQUIRE_ASYNC_MODULE`); AWS Lambda `require(esm)`; `nest new`, `nest generate` and `nest upgrade` behaviour and Node.js floors (checked against the guide and the schematics `engines` only). Every migration row marked "No" in the doc's lab column was checked against the guide only.
- **macOS lab specifics:** macOS 26.1, Docker Engine 29.8.2, and the `aarch64` version string.
- **knowledge/index.md:** rows other than nestjs were not checked for content. They are main-branch content outside PR #44, and the go row belongs to go-indexes (PR #51). The structure passes the validator.
- **KB-3 run:** `--urls` was not run; URLs were checked one by one with curl instead.
