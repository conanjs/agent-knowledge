---
schema: knowledge-doc/v1
type: how-to
topic: nestjs/project-structure
status: verified
applies-to: ["Nest CLI 12.0.15 with @nestjs/schematics 12.0.17 (nest new, nest generate app, nest generate library), run 2026-12-16", "NestJS 12.6.3, Node.js 24.22.1, pnpm 12.21.0, TypeScript 6.0.3, Vitest 5.1.2", "eslint 10.17.0 with eslint-plugin-boundaries 7.4.5, dependency-cruiser 18.9.1", "the public files of an area: a second lab of 2026-12-16 with the same versions", "docs.nestjs.com read 2026-12-16"]
derived-from: [nestjs/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nestjs, new-project, nest-new, nest-cli, standard-mode, monorepo-mode, tsconfig-build, lockfile, pnpm, vitest, eslint-boundaries, dependency-cruiser, ci]
ranked-sources: true
---

# Starting a new NestJS service that will hold several business areas

## Summary
**TL;DR:** Run `nest new`, keep what it sets up for building and testing (`src/`, `test/`, specs beside the code, `tsconfig.build.json` that excludes specs), and change five things before the first feature: replace the sample `app.*` files with `areas/`, `kernel/` and `platform/`; read settings through a validated loader instead of `process.env.PORT ?? 3000`; pin exact versions and commit the lockfile; add a boundary check to CI (continuous integration: the checks that run on every push); and give end-to-end tests a database schema per file. Stay in the CLI's standard mode: in the lab `nest generate app` moved the project to `apps/`, switched the builder to Rspack and ran the package manager, and a second program needed only a second entry file ✅[^lab].
**Use this when:** you create the repository of a NestJS service that will have more than one business area or more than one program, or you review what `nest new` generated before building on it.
**Not this doc:** why the tree looks this way → `nestjs/project-structure/service-with-business-area-modules.md`; the lab conventions of this topic → `nestjs/lab-setup.md`; Jest against Vitest on NestJS 12 → `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md`; the CLI's other commands → `nestjs/testing-apis-and-tooling/ai-mcp-and-tooling.md`.

## Goal & prerequisites
**End state:** one package that type-checks, lints its boundaries, runs unit and end-to-end tests and builds two programs (`dist/main.js`, `dist/worker.js`) from one `src/` tree.

- Node.js 24 and pnpm. The CLI's schematics behind `nest new` and `nest generate` need Node.js v22.22.3+, v24.15+ or v26+ ✅[^docs-cli]; the lab used 24.22.1.
- PostgreSQL for the end-to-end tests (the lab: the `postgres:17` image, published on 127.0.0.1 only).
- Network access to the npm registry for the first install.

## Steps
1. **Generate the project.** The CLI asks for the module system; ES modules with Vitest is the default, CommonJS comes with Jest ✅[^docs-cli][^lab].
   ```
   $ nest new std-esm --skip-install --skip-git -p pnpm --no-observe --skip-skills --no-interactive
   Not prompting, so using the defaults: --type esm. Pass the flags to choose otherwise.
   $ nest new std-cjs --type cjs --skip-install --skip-git -p pnpm --no-observe --skip-skills --no-interactive
   ```
   The two variants create the same list of files apart from the test runner's configuration files; inside `package.json` the ES modules variant adds `"type": "module"` and swaps the Jest scripts and packages for Vitest ones ✅[^lab]:
   ```
   nest-cli.json            sourceRoot "src", deleteOutDir true
   package.json             build "nest build", start:prod "node dist/main", lint "oxlint --type-aware src/ test/"
   tsconfig.json            (CommonJS variant) module and moduleResolution "nodenext", rootDir ".", outDir "./dist", decorators on
   tsconfig.build.json      rootDir "./src", include ["src"], exclude ["node_modules","test","dist","**/*spec.ts"]
   src/main.ts              NestFactory.create(AppModule); listen(process.env.PORT ?? 3000)
   src/app.module.ts, app.controller.ts, app.service.ts, app.controller.spec.ts
   test/app.e2e-spec.ts
   vitest.config.ts, vitest.config.e2e.ts            (ES modules variant)
   jest.config.ts, test/jest-e2e.json                (CommonJS variant)
   .oxlintrc.json, .prettierrc, .gitattributes, AGENTS.md, README.md
   ```
2. **Keep the build and test set-up.** Specs beside the code as `*.spec.ts`, end-to-end specs in `test/` as `*.e2e-spec.ts`, and a `tsconfig.build.json` whose `rootDir` is `src` and which excludes specs. In the lab that build held 73 files and no spec; without the exclude it held 3 compiled specs that require the test runner; with `test/` in `include` the entry file was no longer `dist/main.js` ✅[^lab].
3. **Pin versions and record the tools.** The generated `package.json` uses ranges (`"@nestjs/core": "^12.0.1"`) ✅[^lab]. Replace them with exact versions, add `"packageManager": "pnpm@<version>"` and an `engines` range for Node.js, for example `"engines": { "node": ">=24.15 <25" }` (24.15 is the lowest 24.x the CLI's generators accept, see the prerequisites), run `pnpm install`, and commit `pnpm-lock.yaml`. The lab's own manifests declare `>=24.12 <25` and ran on 24.22.1; what enforces `engines` was not run in the lab.
4. **Replace the sample files with the folders of the service.** Delete `app.controller.ts`, `app.service.ts` and their spec; create `src/areas/<area>/`, `src/kernel/`, `src/platform/`; rename `app.module.ts` to `api.module.ts`. Give an area no `index.ts`: other code imports the file that declares a name (`./areas/orders/orders.module`), and step 7 says which files it may import. The full tree, with one comment per entry, is in `nestjs/project-structure/service-with-business-area-modules.md`.
5. **Replace `process.env.PORT ?? 3000`.** Build the settings from `process.env` once, in `main.ts`, through a loader that validates every section and reports every problem; see `nestjs/project-structure/service-configuration.md`.
6. **Import between folders with relative paths.** Do not add a `paths` alias for your own folders: built with `tsc`, the lab's alias compiled and then failed at run time with `Cannot find module '@shop/kernel/index'`, because `paths` does not change the import paths `tsc` emits ✅[^lab][^ts-paths]. `nest build` rewrote the alias and the program ran ✅[^lab], but the docs note that test runners resolve modules on their own and tell Jest users to mirror each alias in `moduleNameMapper` ✅[^docs-libraries]; the Vitest configuration that `nest new` generated sets `resolve: { tsconfigPaths: true }` for the same purpose ✅[^lab]. Every tool that loads the sources needs its own setting; the lab ran no alias under a test runner.
7. **Add the boundary check.** Either an ESLint rule (`no-restricted-imports` per folder, or eslint-plugin-boundaries) or dependency-cruiser with a no-cycle rule; both configurations of the lab are in `shop/eslint.config.mjs` and `shop/.dependency-cruiser.cjs` ✅[^lab]. Set `tsPreCompilationDeps: true` in dependency-cruiser, or type-only imports are not checked ✅[^depcruise-options][^lab]. Those two files expect an `index.ts` in each area, the layout of that lab. For the layout of step 4, list each area's public files in one JSON file that the rule files read: in the second lab (`shop/bc-files/` with `area-public-files.json`, `eslint.b.config.mjs` and `.dependency-cruiser.b.cjs`) the rules refused the same violations, and a new public file or a new area was refused by them until it had its entry in the list ✅[^lab-surface]. No tool there reported a list entry whose file was gone, so add a check that every entry names a file; the lab wrote none. `nestjs/project-structure/service-with-business-area-modules.md` §5 compares the list with an `index.ts` per area, two other layouts inside one package, and each area as a workspace package with an `exports` map, and says when one of those fits better. The package layout is not a starting point for this how-to: in the second lab it needed a `package.json` and a `tsconfig.json` per area, a `tsc -b` build in dependency order and a lockfile change for every new area, in exchange for `tsc` and Node.js refusing an import by package name of a workspace package the importer does not declare, or of a file outside `exports`; relative paths into a neighbour's folder and the rule between areas still needed a lint rule there ✅[^lab-surface].
8. **Add the second program as a second entry file.** Create `src/worker.ts` and `src/worker.module.ts`; the same build then emits `dist/worker.js` beside `dist/main.js` ✅[^lab]. Do not run `nest generate app` for it (see Troubleshooting).
9. **Give each end-to-end file its own schema.** One helper in `test/support/` creates a schema, applies the migrations, starts the real root module and drops the schema afterwards. In the lab two files ran in parallel that way and passed; on one shared schema all three tests failed, each on an assertion that met rows written by the other file (for example 3 orders listed where the file expected its own 2) ✅[^lab].
10. **Make CI run the same commands, with a frozen lockfile.**
    ```
    $ pnpm install --frozen-lockfile
    $ pnpm exec tsc -p tsconfig.json            # type-check src/ and test/
    $ pnpm exec eslint src test                 # boundary rules
    $ pnpm exec depcruise src --config .dependency-cruiser.cjs
    $ pnpm exec vitest run                      # unit tests
    $ pnpm exec vitest run --config vitest.config.e2e.mts
    $ pnpm exec tsc -p tsconfig.build.json      # or: nest build
    ```
    With `--frozen-lockfile` pnpm does not write a lockfile and fails when the lockfile is out of sync with the manifest; in CI that is the default when a lockfile is present ✅[^pnpm-install].

## Verify
Each command with the result of the lab's service ✅[^lab]:

| Command | Expected |
|---|---|
| `tsc -p tsconfig.json` | exit 0 |
| `eslint src test` | exit 0 |
| `depcruise src --config .dependency-cruiser.cjs` | `no dependency violations found (92 modules, 230 dependencies cruised)` |
| `vitest run` | `Test Files  3 passed (3)`, `Tests  7 passed (7)` |
| `vitest run --config vitest.config.e2e.mts` | `Test Files  2 passed (2)`, `Tests  3 passed (3)` |
| `tsc -p tsconfig.build.json` | exit 0; `dist/main.js`, `dist/worker.js`, `dist/migrate.js`; no `*.spec.js` |
| `nest build` | the same file list as the `tsc` build |

These are the results of the main lab, whose areas had an `index.ts` each. The second lab ran the layout of step 4 (no `index.ts`, a list of public files): `tsc -p tsconfig.json` and `eslint src test` under both ESLint rule files exited 0, dependency-cruiser on `src` and `test` reported `no dependency violations found (97 modules, 243 dependencies cruised)`, the same 7 unit tests passed, the build held 70 files (three `index.js` fewer), and `node dist/main.js` started and answered ✅[^lab-surface]. It did not run the end-to-end tests or `nest build`.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| After `nest generate app worker`, `src/` and `test/` are gone, `apps/` exists and the package manager ran | Adding a project converts a standard-mode project to monorepo mode ✅[^docs-monorepo]; Rspack is the documented default compiler of monorepo mode ✅[^docs-monorepo], and in the lab the command set `"builder": "rspack"`, added `@rspack/core` and three other build packages to `package.json` and ran an install ✅[^lab] | Decide for monorepo mode on purpose; for a worker of the same service add `src/worker.ts` instead |
| The generated second application is an HTTP server | `apps/worker/src/main.ts` calls `NestFactory.create()` and `listen()` ✅[^lab] | Replace it with `NestFactory.createApplicationContext()` for a program without HTTP |
| A file that a library's `index.ts` does not export is importable as `@app/<lib>/<file>` | `nest generate library` writes two aliases, one for the library and one for every file under it; the lab's build with such an import succeeded ✅[^lab] | Remove the `/*` alias, or add an import rule |
| `Cannot find module '@…'` at run time after `tsc` | A `paths` alias ✅[^lab][^ts-paths] | Relative imports, a `#` subpath import in `package.json`, or build with `nest build` |
| `ERR_PNPM_OUTDATED_LOCKFILE` in CI | `package.json` changed after the lockfile was written ✅[^lab] | Run `pnpm install` locally and commit the lockfile |
| `TS2834: Relative import paths need explicit file extensions` on `from './areas/orders'`, or `ERR_UNSUPPORTED_DIR_IMPORT` at run time | A folder import in an ES module project, the default of `nest new`; in the second lab's probe, a separate three-file ES module project, `./areas/orders/index.js` and `./areas/orders/orders.service.js` ran ✅[^lab-surface]. The lab's service compiles to CommonJS, where the folder import works | Import the file that declares the name, with its `.js` extension |
| `UndefinedModuleException … "imports" array is undefined` at start | Two module files import each other ✅[^lab] | A port bound in the root; see the structure doc |
| `No driver (WebSockets) has been selected. In order to use the default driver, please, install the "@nestjs/platform-socket.io" package` and exit 1 at start | A module with a gateway in a program that set no WebSocket adapter: Nest then looks for its default driver, the Socket.IO one, and the lab's project does not install that package ✅[^lab] | Call the shared `setUpApi(app)`, which sets the adapter, in tests and in `main.ts`. With `@nestjs/platform-socket.io` installed the program would not stop here; that case was not run |

**When monorepo mode is worth it.** The docs describe standard mode as suited to individual, project-focused applications and monorepo mode as possibly more appropriate for teams and multi-project environments, with libraries available only there ✅[^docs-monorepo][^docs-libraries]. For one service with two programs that share every dependency, the lab needed neither: one `package.json`, one build, two entry files ✅[^lab]. A library of monorepo mode is a folder behind a `paths` alias, not a package; when the boundary between areas has to be kept by the compiler and by Node.js, the layout the second lab ran is pnpm workspace packages (`nestjs/project-structure/service-with-business-area-modules.md` §5, option E), which needs no monorepo mode.

## Takeaways
- Keep the generator's build and test layout; replace its sample files, its `process.env` read and its version ranges. [rule-candidate]
- Add the boundary check and the frozen-lockfile install to CI in the first commit. [rule-candidate]
- Add a second program as an entry file of the same package before reaching for `nest generate app`. [rule-candidate]
- Import your own folders by relative path, or by a `#` subpath import, not by a `paths` alias.

## Verification status
- Verified: 31 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; raw outputs `out/nest-cli.txt` (N1 to N5), `out/tests.txt` (U1, E1, E2, B1 to B6), `out/structure.txt` (S1, S5), `out/edges.txt` (E3), and the review re-run `out/review-rerun-e2-shared-schema.txt` (the failure reasons of E2); the service under `shop/`. [^lab]
- [`research/nestjs/area-public-surface-2026-12-16/`](../../../research/nestjs/area-public-surface-2026-12-16/README.md) — the second lab of 2026-12-16, same versions, one run per probe: the service without an `index.ts` per area and with a list of public files (`shop/bc-files/`); raw outputs `out/b-explicit-list.txt`, `out/start-and-unit-tests.txt`, `out/esm-directory-import.txt`, the review re-run `out/review-rerun-b-slips.txt` (a list entry that names no file), and for the workspace-package layout (`shop/e-packages/`) `out/e-packages.txt` and `out/e-packages-build.txt`. [^lab-surface]
- [CLI overview](https://docs.nestjs.com/cli/overview) — NestJS, living (read 2026-12-16). Rank 1. Backs: the module-system choice and its test runner, the Node.js versions the schematics need. [^docs-cli]
- [Workspaces](https://docs.nestjs.com/cli/monorepo) — NestJS, living (read 2026-12-16). Rank 1. Backs: standard and monorepo mode, adding a project converts the structure, Rspack as the default compiler of monorepo mode. [^docs-monorepo]
- [Libraries](https://docs.nestjs.com/cli/libraries) — NestJS, living (read 2026-12-16). Rank 1. Backs: libraries only in monorepos, test runners resolve modules on their own, Jest's `moduleNameMapper`. [^docs-libraries]
- [TSConfig reference: paths](https://www.typescriptlang.org/tsconfig/paths.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: `paths` does not change emitted import paths. [^ts-paths]
- [pnpm install](https://pnpm.io/cli/install) — pnpm, living (read 2026-12-16). Rank 1. Backs: `--frozen-lockfile` and its default in CI. [^pnpm-install]
- [dependency-cruiser: options reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/options-reference.md) — dependency-cruiser, living (read 2026-12-16). Rank 1. Backs: `tsPreCompilationDeps`. [^depcruise-options]

## Related
- `nestjs/project-structure/service-with-business-area-modules.md` — the tree this project grows into, and what keeps its boundaries.
- `nestjs/project-structure/service-structure-deep-dive.md` — why each choice was made.
- `nestjs/project-structure/service-configuration.md` — the loader that replaces `process.env.PORT`.
- `nestjs/lab-setup.md` — running NestJS 12 probes compiled to CommonJS.
- `nestjs/testing-apis-and-tooling/unit-and-e2e-testing.md` — test runners on NestJS 12.
- `go/packages-modules/starting-a-new-project.md` and `rust/project-structure/start-a-new-rust-project.md` — the same first commit in Go and in Rust.
