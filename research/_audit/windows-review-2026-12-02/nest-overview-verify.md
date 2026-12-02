# Verify: nest-overview fixes (PR #44, branch kb/nestjs), Windows pass, 2026-12-02

Worktree `D:\Company\ak-wt\pr44-nestjs`. Scope: only the lines the fix pass changed in the six owned files (`git diff`
per file: 72 added and 60 removed lines in `best-practices.md`, `versions-and-migration.md`, `lab-setup.md`,
`learning-path.md` and `nestjs/index.md`; `knowledge/index.md` has no diff). No git command that changes state.

Result: 5 problems found, 5 fixed (all in the owned files). Every other changed claim checked out.

## How it was checked
- Own re-run of `lab-setup.md` Steps 1 to 4 (files copied from the doc, Step 1 install commands as written) in
  `node:24.22.1-alpine` (`sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`), plus
  `typeorm@1.1.3`; `postgres:17.12` (`sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`).
  Containers `nov-verify-*`, removed at the end. Printed versions: Node.js v24.22.1, @nestjs/core 12.6.3, TypeScript 6.0.3.
- npm registry API (npm.exe is blocked on this host): `@nestjs/throttler` 6.8.0 `peerDependencies`, `typeorm` 1.1.3 `exports`.
- GitHub API and raw files at docs commit `e04006092409624ca9e8931757a616932af82e01`: commit date, compare with
  `ec4a9e1`, `nav-items.ts` (both commits), `app.routes.ts`, `fundamentals.routes.ts`, `faq.routes.ts`,
  `content/migration.md`, `content/faq/errors.md`, `content/faq/versions.md`, `content/reliability/locks.md`,
  `content/fundamentals/circular-dependency.md`; nest `v12.6.3` `scanner.ts`, `guards-context-creator.ts`,
  `pipes-context-creator.ts`, `interceptors-context-creator.ts`, `router-exception-filters.ts`.

## Problems found and fixed
1. **Verify row gives the wrong output (error).** `lab-setup.md:86`: `head -c 120 dist/probe-smoke.js` prints
   `"use strict";` and the start of the `__decorate` helper; `Object.defineProperty(exports, "__esModule", …)` is on
   line 11, after the `__decorate` and `__metadata` helpers, so the command never shows it. Changed the command to
   `grep -n -e '^"use strict"' -e 'exports, "__esModule"' dist/probe-smoke.js`, which printed exactly
   `1:"use strict";` and `11:Object.defineProperty(exports, "__esModule", { value: true });` in the re-run; the
   expected output now says so. ✅[^rerun] kept.
2. **Re-run record misstated the file head.** `lab-setup.md:126` `[^rerun]`: "the emitted file starts with
   `"use strict";` and `Object.defineProperty(…)`" is not what the file holds. Now: line 1, lines 2 to 10 the helpers,
   line 11 the `__esModule` line. The record also ran `require('typeorm/package.json')`, which Steps 1 to 5 do not
   install; added "after `npm install --save-exact typeorm@1.1.3`". Re-run result: `Cannot find module
   '/lab/node_modules/typeorm/package.json.js'`, as recorded.
3. **Wording broader than its source.** `versions-and-migration.md:47`: "A v12-compatible companion package keeps its
   own major" was backed only by one package (`[^rerun]`). `content/faq/versions.md:21` says companion packages
   "follow their own release lines". Now "Companion packages follow their own release lines, so a v12-compatible one
   can keep its own major: … ✅[^docs-versions][^rerun]" (one ✅, count unchanged; `[^docs-versions]` already backs
   "companion packages").
4. **✅ not earned for part of the claim.** `best-practices.md:61` (NB-19): "the count varies from run to run" sat
   under ✅[^lab], but `[^lab]` is the single run of 2026-12-01; the variation comes from the review re-runs recorded in
   the owning doc (`concurrency-model.md:17`, `:77`, ✅[^review-rerun]). The ✅[^lab] now follows "101 of 200 survived
   in the lab run", and the variation points to those re-runs (no number repeated, so it stays in step with the
   nest-concurrency verify's range change). 101 still equals the owning docs. Count unchanged.
5. **Lookup note contradicted lab-setup.** `best-practices.md:70`: "The probe sources are not published" while
   `lab-setup.md:90` and `[^lab]` say `probe-smoke` (Step 3) is published. Now "The probe sources behind these
   practices are not published"; `probe-smoke` backs no practice.

## Changed claims confirmed (no edit needed)
- **E1 rest** (`lab-setup.md:21`, `:87`): `tsc` exit 0, `dist/probe-smoke.js` (not `dist/<area>/`), output
  `200 {"msg":"hello"}` only. KB-13: the removed version line is right to go; the Step 3 probe prints no versions.
- **E2** (`learning-path.md`, `nestjs/index.md:15`): commit e040060 dated 2026-12-01T07:56:31Z; `nav-items.ts`
  has 192 non-comment `path` entries and 4 `externalUrl` entries (API Reference, Official courses, FAQ → Examples,
  Discover → Jobs board) in 28 top-level items, 26 of them with pages; ec4a9e1 had 190. The compare (4 commits
  ahead) adds exactly "From Laravel" (last in Coming to Nest) and "Batteries included" (first in FAQ). Per-section
  counts match the map, and the sum line adds to 192 over 26 terms. "Transactional outbox" is the menu title.
- **G7** (`learning-path.md:21`, `:71`): `app.routes.ts:105` `{ path: 'enterprise', redirectTo: 'consulting' }`
  comes before the second `enterprise` route; `/consulting` has `RedirectGuard` with
  `externalUrl: 'https://enterprise.nestjs.com'`. `providers` → `ComponentsComponent` (`content/components.md`
  exists); `fundamentals.routes.ts:68` `injection-scopes` → `ProviderScopesComponent`
  (`content/fundamentals/provider-scopes.md`). Neither route file is in the compare.
- **E3, G5, G6** (`versions-and-migration.md`): migration guide lines 29 (recognized packages, v12-compatible major,
  at once), 85 (Jest 30), 184 and 197 (NATS codecs, JSON strings, `msg.json()`), 349 (`decorator` schematic,
  `angular` removed), 401 (structured params on by default), 443 to 446 (Express draining, HTTP adapter error
  mapping, verify with your test suite). Throttler 6.8.0 peer string matches the record exactly. ✅ 67 marks.
- **E4** (`lab-setup.md:107`): typeorm 1.1.3 `exports` holds `"./*": {"import":"./*","require":"./*.js"}`, and the
  error reproduced.
- **N1** (`:38`): the lab `compilerOptions` are a subset of the guide's ESM set (guide lines 481 to 505), with
  `rootDir` `./src` instead of `.` and `types` `["node"]`.
- **N3** (`:78`, `:88`): `select version()` on `postgres:17.12` → `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on
  x86_64-pc-linux-gnu, …`; image digest matches the record.
- **G9**: no `nestjs/` probe or step uses Redis; the remaining Redis mentions are docs-only (lock stores, BullMQ).
- **N2, G8**: `fundamentals/modules-and-dependency-injection.md:58` (six applications with
  `NestFactory.createApplicationContext()`); `replicas-and-scheduled-jobs.md:52` (child processes, runs counted by
  second).
- **G4** (NB-1): `content/faq/errors.md` (served at `/faq/common-errors`, `faq.routes.ts:53`) lists self-injection,
  a circular file import, injecting by a type or interface, and `import type`; migration guide 205 to 207 gives the
  v12 `UnknownDependenciesException` for a redeclared constructor without `@Optional()`.
- **NB-4**: circular-dependency page: "Avoid barrel files for module and provider classes. In particular, don't use a
  barrel file to import files within the same directory".
- **NB-7**: `scanner.ts:757-765` sends request or transient `APP_*` to `applyRequestProvidersMap`; guards `:148`,
  pipes `:139` and interceptors `:147` return `global….concat(scoped…)`; `router-exception-filters.ts:59-61` returns
  only static filters for the static context, `:80` concatenates, `:97` holds the "outside of controllers, e.g. in
  middleware" warning.
- **NB-24**: locks page lines 360, 363, 1307, 1334; `@OnOneInstance({ key: … })` form at 634.
- **G2**: every owning doc appended to NB-2, 3, 7, 8, 9, 12, 13, 15, 16, 18, 19 and 22 holds the number or result.
- **G3**: every added `applies-to` version is pinned at `lab-setup.md:33`.
- **Takeaway** (N6): each named scenario matches its row's evidence (NB-10, 17, 18, 21).
- **KB-13**: every other removed line was wrong, unverifiable, or kept in a longer form.
- **Counts** (body markers, status line excluded): best-practices 31 ✅ / 0 ⚠️, versions-and-migration 67 / 0,
  lab-setup 18 / 0, learning-path 8 / 0; each status line matches, and stays equal after these fixes.
- **KB-2**: no personal names, handles or `C:\Users\<name>` paths in the added lines; no temp path cited.

## Caveats
- docs.nestjs.com answers HTTP 200 for any path, so the fix report's "URLs return 200" proves nothing for those
  pages; this pass checked each docs URL against `nav-items.ts` and the route files instead (all map to the cited page).
- The cited docs pages (`errors.md`, `locks.md`, `migration.md`, `versions.md`, `circular-dependency.md`) are not in
  the ec4a9e1…e040060 compare, so the `applies-to` read of ec4a9e1 still holds for them.
- Every PostToolUse hook on an edit printed "blocking error" with no output; each edit was saved.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` (worktree root):
`knowledge validate: 698 docs, 66 deep dives, 190 indexes (legacy docs skipped) — 2026-12-02` → `FAIL (3)`. All three
FAILs (and three KD-9 count warnings) are KD-9 in `nestjs/fundamentals/injection-scopes.md`, `lifecycle-events.md` and
`modules-and-dependency-injection.md`, which another group is editing at the same time. None of the FAILs or warnings is
in the six nest-overview files.
