---
schema: knowledge-doc/v1
type: how-to
topic: nodejs/express-service
status: verified
applies-to: ["Node.js 24.22.1 (type stripping is stable from 24.12.0) on Windows 11 x64, lab of 2026-12-16", "pnpm 12.21.0, TypeScript 7.0.2 (and 6.0.3 for the lint parser), Express 5.3.0, zod 4.6.7, pg 8.23.1, node-pg-migrate 9.0.1", "ESLint 10.17.0, typescript-eslint 8.76.0, dependency-cruiser 18.9.1"]
derived-from: [nodejs/express-service/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nodejs, typescript, express, new-project, checklist, package-json, tsconfig, esm, nodenext, type-stripping, pnpm, lockfile, engines, eslint, dependency-cruiser, node-test, build]
ranked-sources: true
---

# Starting a Node.js service in TypeScript with Express: the first day's nine steps

## Summary
**TL;DR:** Create one ES module (ECMAScript module: a file that uses `import` and `export`) package with exact dependency versions and a committed lockfile; set TypeScript to `module: nodenext` with `.ts` import extensions so the same files run from source on Node.js 24 and compile to `dist/`; create a folder per business area with an `internal/` folder; write the configuration loader and the application factory before the first route; and add the two boundary checks and the test command to CI (continuous integration) on day one, while there is nothing to fix. Every command result and error message below comes from the lab, one run per claim; the commands were run one by one, not as a CI job.
**Use this when:** you create a new Node.js service that will have more than one business area, or you review the first commit of one.
**Not this doc:** why this layout and what the alternatives did → `nodejs/express-service/service-with-business-areas.md`; installing Node.js and pnpm themselves → `nodejs/node-nvm-corepack-pnpm-yarn-architecture.md`; a NestJS project → `nestjs/lab-setup.md`.

## Goal & prerequisites
**Goal:** a repository in which `node src/programs/api/main.ts` starts the service from source, `pnpm run build` produces `dist/` without test files, and one CI job refuses a wrong import between business areas.

**Prerequisites:**
- Node.js 24.12 or later. From that release type stripping is stable: Node.js runs `.ts` files directly, ignores `tsconfig.json`, and needs `.ts` extensions in imports ✅[^node-ts].
- pnpm. The lab used 12.21.0 ✅[^lab].
- A PostgreSQL to develop against. The lab used the `postgres:17` image on `127.0.0.1` ✅[^lab].

## Steps
1. **Create the package as an ES module package, with exact versions.**

   ```json
   {
     "name": "shop",
     "private": true,
     "type": "module",
     "engines": { "node": ">=24.12 <25" },
     "scripts": {
       "typecheck": "tsc -p tsconfig.json",
       "build": "tsc -p tsconfig.build.json",
       "test": "node --test \"src/**/*.test.ts\"",
       "test:integration": "node --test \"tests/integration/*.test.ts\"",
       "start:api": "node dist/programs/api/main.js"
     }
   }
   ```

   `"type": "module"` makes `.js` files of the package ES modules ✅[^node-packages]; without it TypeScript under `nodenext` emits CommonJS, and with `verbatimModuleSyntax` it refuses the `import` statements (compiler error TS1295) ✅[^lab]. Write exact versions in `package.json` (`"express": "5.3.0"`, no `^`) and commit `pnpm-lock.yaml`. In CI run `pnpm install --frozen-lockfile`: it fails when the lockfile is out of sync with `package.json`, and it is the default in CI environments when a lockfile is present ✅[^pnpm-install]. The lab saw `ERR_PNPM_OUTDATED_LOCKFILE` ✅[^lab].

2. **Decide dependency build scripts explicitly.** `allowBuilds` in `pnpm-workspace.yaml` is a map that allows (`true`) or disallows (`false`) script execution per package. A dependency whose build script (for example a `postinstall` script) nobody has ruled on there is unreviewed, and with the default `strictDepBuilds: true` the installation exits with a non-zero code ✅[^pnpm-build]. The lab approved none; `esbuild` (a dependency of Vitest) is listed as `false`, and everything ran ✅[^lab].

3. **Write two TypeScript configurations.**

   ```json
   // tsconfig.json: type-check everything, emit nothing
   {
     "compilerOptions": {
       "target": "es2024", "module": "nodenext", "strict": true,
       "verbatimModuleSyntax": true, "erasableSyntaxOnly": true,
       "rewriteRelativeImportExtensions": true,
       "skipLibCheck": true, "types": ["node"], "noEmit": true
     },
     "include": ["src", "tests"]
   }
   ```

   ```json
   // tsconfig.build.json: emit src/ to dist/, without tests
   {
     "extends": "./tsconfig.json",
     "compilerOptions": { "noEmit": false, "rootDir": "src", "outDir": "dist" },
     "include": ["src"],
     "exclude": ["src/**/*.test.ts"]
   }
   ```

   `module: nodenext`, `rewriteRelativeImportExtensions`, `erasableSyntaxOnly` and `verbatimModuleSyntax` (and `noEmit` for the checking configuration) are the options Node.js recommends, with TypeScript 5.8 or newer, for code it runs by type stripping ✅[^node-ts]. `rewriteRelativeImportExtensions` rewrites `.ts` in relative import paths "to their JavaScript equivalent in output files" ✅[^tsconfig-rewrite]. In the lab, `./app.ts` in the source was `./app.js` in `dist/` ✅[^lab]. Do not add `paths` aliases (see Troubleshooting).

4. **Create the folders before the first feature.** `src/kernel/`, `src/platform/`, one folder per business area (`src/orders/`, each with `internal/`), `src/programs/api/`, `migrations/`, `tests/integration/`, `tests/support/`. The annotated tree is in `service-with-business-areas.md`. Add `node_modules/`, `dist/` and `.env` to `.gitignore`.

5. **Write the configuration loader and the first section.** `src/platform/config/env.ts` holds `section(prefix, shape)` and `loadConfig(vars, sections)`; `src/platform/http/config.ts` declares `HTTP_PORT`. `programs/api/main.ts` calls the loader with `process.env`, prints every problem and exits with code 1 before it listens ✅[^lab]. Details: `service-configuration.md`.

6. **Write `createApp(deps)` and a `main.ts` that only wires.** `app.ts` exports the factory: JSON (JavaScript Object Notation) body parsing with a limit, the routers, a 404 handler, the error middleware last. `main.ts` loads configuration, builds the pool and the areas, creates the HTTP (Hypertext Transfer Protocol) server, listens, and registers the shutdown function for `SIGTERM` and `SIGINT`. Write `app.test.ts` beside it on the same day: it builds the app from stubs and needs no database ✅[^lab].

7. **Add the first business area with its test.** A public file (`orders.ts`) exporting `createOrders(deps)`, private files under `internal/`, a `*.test.ts` beside each file worth testing. `node --test` matches `**/*.test.ts` among its default patterns unless `--no-strip-types` is given, and with process-level test isolation it runs each matching file in a separate child process ✅[^node-test]; the lab's six unit tests ran from source with no build step ✅[^lab].

8. **Add the two boundary checks, in a package of their own.** typescript-eslint supports TypeScript `>=4.8.4 <6.1.0` ✅[^tseslint] and stopped with "typescript-eslint does not support TS 7.0." in a package whose only TypeScript was 7.0.2 ✅[^lab]. So the repository root is a small workspace package with `eslint`, `typescript-eslint`, `dependency-cruiser` and TypeScript 6.0.x, and the service is a workspace member with TypeScript 7 ✅[^lab]. The root holds `eslint.config.mjs` (one `no-restricted-imports` block per area) and `.dependency-cruiser.cjs` (`no-circular`, `internal-is-private`, `areas-do-not-import-each-other`). Copy both from the lab folder and change the list of areas.

9. **Add the migration command and wire CI.** `migrations/0001_*.sql` and a small `programs/migrate/main.ts` that applies them (the lab uses node-pg-migrate with the table `schema_migrations`) ✅[^lab]. The CI job, in this order: `pnpm install --frozen-lockfile`, `pnpm run typecheck`, `eslint`, `depcruise`, `pnpm test`, `pnpm run test:integration` (with a database), `pnpm run build`.

## Verify
| Check | Expected result (from the lab) |
|---|---|
| `tsc -p tsconfig.json` | exit 0, no output ✅[^lab] |
| `eslint shop/src shop/tests` at the root | exit 0 ✅[^lab] (the lab's run also linted its `shop/lab` folder) |
| `depcruise shop/src shop/tests --config .dependency-cruiser.cjs` | `✔ no dependency violations found (52 modules, 121 dependencies cruised)` ✅[^lab] |
| `node --test "src/**/*.test.ts"` | `pass 6`, `fail 0` ✅[^lab] |
| `tsc -p tsconfig.build.json`, then count `*.test.js` under `dist/` | 32 files, 0 test files ✅[^lab] |
| `node dist/programs/api/main.js`, then `GET /healthz` | `200 {"ok":true}`; stops with exit code 0 ✅[^lab] |
| Start the api with `HTTP_PORT` unset | `HTTP_PORT: required, but not set`, exit code 1 ✅[^lab] |
| Add `import '../inventory/internal/stock-repo.ts'` to a file of `orders` and run both checks | both report it and exit non-zero ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `typescript-eslint does not support TS 7.0.` ✅[^lab] | The parser found TypeScript 7 | Install the lint tools in a package that has TypeScript 6.0.x (step 8) |
| `error TS1295: ECMAScript imports and exports cannot be written in a CommonJS file under 'verbatimModuleSyntax'` ✅[^lab] | The nearest `package.json` has no `"type": "module"` | Add it (step 1) |
| `error TS2835: Relative import paths need explicit file extensions` and, at run time, `ERR_MODULE_NOT_FOUND` ✅[^lab] | `import './greet'` without an extension; Node.js requires one ✅[^node-esm] | Write `./greet.ts` |
| `Cannot find package '@app/greet.js'` when `dist/` or the source runs ✅[^lab] | A tsconfig `paths` alias: TypeScript resolves it and emits it unchanged ✅[^ts-modules] | Use relative imports. A `#` entry in the `imports` field of `package.json` also worked from `dist/`; run from source, it reached the `.ts` file only with a second target for a `source` condition and `node --conditions=source` ✅[^lab] (`js-runtime/subpath-imports.md`) |
| `ReferenceError: Cannot access 'BASE_PRICE' before initialization` at startup ✅[^lab] | Two files import each other and one uses the other's value while loading | Run dependency-cruiser's `no-circular`; move the shared value to a third file |
| Test files in `dist/` (`http.test.js` ...) ✅[^lab] | The build configuration does not exclude them | `"exclude": ["src/**/*.test.ts"]` in `tsconfig.build.json` |
| `listen EADDRINUSE` or `connect ECONNREFUSED` while a test file is imported ✅[^lab] | A module creates the app, the pool or the listener at import | Export `createApp(deps)`; connect and listen in `main.ts` only |
| `ERR_PNPM_OUTDATED_LOCKFILE` in CI ✅[^lab] | `package.json` changed without the lockfile | Run `pnpm install` locally and commit `pnpm-lock.yaml` |
| `[WARN] Unsupported engine ... wanted: {"node":">=26"} (current: {"node":"24.22.1"})` ✅[^lab] | `engines.node` does not match the running Node.js; pnpm only warns, and Node.js itself ran the file | Set `engineStrict: true` in `pnpm-workspace.yaml`: the installation then fails when the project declares an `engines.node` range that does not accept the current Node.js version ✅[^pnpm-cli]; in the lab it failed with `ERR_PNPM_UNSUPPORTED_ENGINE` ✅[^lab] |
| `Another migration is already running. Advisory lock mode is set to 'fail'.` ✅[^lab] | Two processes started node-pg-migrate at once | Run migrations as one job before the deploy, or pass `advisoryLockMode: 'wait'` |
| Of two test files that use the same tables, one fails when one `node --test` command runs both, and both pass with `--test-concurrency=1` ✅[^lab] | They share tables and `node --test` runs test files in parallel | Give each test file its own schema (the lab's `tests/support/test-db.ts`), or run with `--test-concurrency=1` |

## Takeaways
- `"type": "module"`, `module: nodenext` and `.ts` import extensions let one source tree run from source and from `dist/`.
- Pin exact versions, commit the lockfile, install with `--frozen-lockfile` in CI.
- The boundary checks cost minutes on day one and a refactoring later; add them before the second business area exists.
- Until typescript-eslint supports TypeScript 7, keep TypeScript 6 beside the lint tools.
- `node --test` is enough to start: no test dependency, tests beside the code, excluded from the build.

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/nodejs/express-service-structure-2026-12-16/` — lab run of 2026-12-16 on Node.js 24.22.1 (Windows 11 x64), one run per claim: `out/versions.txt`, `out/s1-layout.txt` (the checks, TypeScript 7 with typescript-eslint, the cycle error), `out/s3-express.txt` (module-level app), `out/s4-edges.txt` (migrations), `out/s6-config.txt` (missing variables), `out/s7-tests-build.txt` (tests, build, module kinds, aliases, `engines`, the lockfile), `out/review-rerun-aliases.txt` (the `#` import with and without `--conditions=source`); `package.json`, `pnpm-workspace.yaml`, `eslint.config.mjs` and `.dependency-cruiser.cjs` at the lab root are the files to copy. [^lab]
- [Modules: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html) — Node.js project, v24. Rank 1. Backs: type stripping, the recommended compiler options, `tsconfig.json` ignored, `.ts` extensions. [^node-ts]
- [Modules: Packages](https://nodejs.org/docs/latest-v24.x/api/packages.html) — Node.js project, v24. Rank 1. Backs: the `"type"` field. [^node-packages]
- [Modules: ECMAScript modules](https://nodejs.org/docs/latest-v24.x/api/esm.html) — Node.js project, v24. Rank 1. Backs: mandatory file extensions. [^node-esm]
- [Test runner](https://nodejs.org/docs/latest-v24.x/api/test.html) — Node.js project, v24. Rank 1. Backs: default test file patterns for `.ts`, a child process per test file. [^node-test]
- [TSConfig option: rewriteRelativeImportExtensions](https://www.typescriptlang.org/tsconfig/rewriteRelativeImportExtensions.html) — Microsoft, living. Rank 1. Backs: what the option rewrites. [^tsconfig-rewrite]
- [Modules - Reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html) — Microsoft, living. Rank 1. Backs: `paths` does not change emitted import paths. [^ts-modules]
- [pnpm install](https://pnpm.io/cli/install) — pnpm project, living. Rank 1. Backs: `--frozen-lockfile` and its default in CI. [^pnpm-install]
- [Build Settings](https://pnpm.io/settings/build) — pnpm project, living. Rank 1. Backs: `allowBuilds`, `strictDepBuilds` and unreviewed build scripts. [^pnpm-build]
- [CLI & Node.js Settings](https://pnpm.io/settings/cli) — pnpm project, living. Rank 1. Backs: `engineStrict`. [^pnpm-cli]
- [Dependency Versions](https://typescript-eslint.io/users/dependency-versions/) — typescript-eslint project, living. Rank 1. Backs: the supported TypeScript range. [^tseslint]
- `knowledge/nodejs/express-service/service-structure-deep-dive.md` — the decision notebook this doc was distilled from.

## Related
- `nodejs/express-service/service-with-business-areas.md` — the layout and the reason for each folder.
- `nodejs/express-service/service-configuration.md` — the loader of step 5.
- `nodejs/express-service/service-transports-and-integrations.md` — the factory, the error middleware and shutdown of step 6.
- `nodejs/node-nvm-corepack-pnpm-yarn-architecture.md` — how Node.js version managers and package managers fit together.
- `js-runtime/node-type-stripping.md` and `js-runtime/node-test-runner.md` — running `.ts` files and the built-in test runner.
- `js-runtime/require-esm-and-cjs-interop.md` — when a dependency is CommonJS.
- `postgresql/testing-database-code.md` — isolating tests that use a database.
- `go/packages-modules/starting-a-new-project.md` and `rust/project-structure/start-a-new-rust-project.md` — the same day in Go and Rust.
- `nestjs/lab-setup.md` — the same toolchain with a framework on top.
