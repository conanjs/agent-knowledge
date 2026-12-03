# nest-overview fixes: PR #44 (kb/nestjs), overview docs, 2026-12-02

Worktree `D:\Company\ak-wt\pr44-nestjs`. Files edited: `knowledge/nestjs/best-practices.md`, `versions-and-migration.md`, `lab-setup.md`, `learning-path.md`, `index.md`. `knowledge/index.md` needed no change. No commit, no git state change.

## Applied
Line numbers are in the edited files.

**Errors**
- **E1** → `lab-setup.md:21`, `:86–87`.
  - End state: `node dist/probe-smoke.js` prints `200 {"msg":"hello"}` and the output is CommonJS.
  - Verify row 1 is now "Module format": `head -c 120 dist/probe-smoke.js` → `"use strict";` … ✅[^rerun].
  - Row 2's command is now `node dist/probe-smoke.js` (it used to read "same run").
  - KB-13: the version and module-format lines were removed because the Step 3 probe does not print them.
- **E2** → `learning-path.md:6`, `:16`, `:21`, `:59–60`, `:69`, References; `nestjs/index.md:15`.
  - The doc is repinned to docs commit e040060 (2026-12-01T07:56:31Z, checked with the GitHub API): 192 entries; "Coming to Nest (7)" adds Laravel; "FAQ (13)" adds Batteries included; the sum is updated.
  - New [^nav-diff] (GitHub compare ec4a9e1...e040060) names the two new entries for readers of the docs pinned at ec4a9e1.
  - The [^nav] URL now points to e040060.
- **E3** → `versions-and-migration.md:47`.
  - Now reads "every recognized `@nestjs/*` package to its v12-compatible major at once".
  - Adds: "`@nestjs/throttler` 6.8.0 accepts `@nestjs/core` `^12.0.0` ✅[^rerun]". New local entry [^rerun]: an npm registry read on 2026-12-02, with the peerDependencies string.
- **E4** → `lab-setup.md:107` (Cause cell). Now says that `"./*": { "require": "./*.js" }` makes `require('typeorm/package.json')` resolve to `package.json.js` ✅[^rerun]. Checked against the npm registry `exports` of typeorm 1.1.3.

**Gaps**
- **G1** (and cross-items 1, 3, 5, lab-setup part):
  - `lab-setup.md:90`: "only `probe-smoke` (Step 3) is published, and each doc below describes its own probe's setup and output".
  - `lab-setup.md:125`, [^lab]: "The probe sources and raw outputs are not published, except `probe-smoke` (Step 3); each doc that cites a run describes the setup needed to rebuild it."
  - `best-practices.md:70`: the Lookup note now says to repeat the run that the doc in the Evidence column describes.
- **G2** → `best-practices.md:29`, `:30`, `:39`, `:40`, `:41`, `:44`, `:45`, `:52`, `:53`, `:60`, `:61`, `:64`: the owning doc path is appended to NB-2, 3, 7, 8, 9, 12, 13, 15, 16, 18, 19 and 22. Each target was grepped and holds the number.
- **G3** → `best-practices.md:6`: `applies-to` now lists the platform adapters, pg 8.23.1, class-validator 0.15.1 and class-transformer 0.5.1, @nestjs/schedule 12.0.4, nestjs-cls 7.1.0 with transactional 4.0.4, and async-mutex 0.5.0. All are pinned with ✅[^lab] at `lab-setup.md:33`.
- **G4** → `best-practices.md:28` (NB-1). After a missing export or import, check for an interface or `import type` parameter, a circular file import, or self-injection ✅[^docs-errors], and on v12 a subclass constructor that dropped `@Optional()` ✅[^migration]. Two new Rank 1 references.
- **G5** → `versions-and-migration.md`:
  - `:47`: Jest 30 bump.
  - `:63`: NATS `StringCodec`/`JSONCodec` dropped, JSON-string packets, `msg.json()`.
  - `:66`: the `angular` schematic removed; the `decorator` schematic uses the `Reflector.createDecorator()` form.
  - `:68`: new "HTTP adapters" row.
  - All are ✅[^migration] (guide lines 29, 85, 184, 197, 349, 444, 446).
- **G6** → `versions-and-migration.md:16`: structured log params (on by default), HTTP adapter error mapping and Express draining moved into the list of behaviour changes.
- **G7** → `learning-path.md:21`, `:71`, References.
  - `/enterprise` is now described as a redirect to `/consulting` and then to the external consulting site ✅[^routes].
  - The file-to-URL line cites ✅[^routes][^routes-fund]. These are new references to `app.routes.ts` and `fundamentals.routes.ts` at e040060. The compare shows neither file changed since ec4a9e1.
  - KB-13: the [^nav] "Backs" text that named the page-file names and the unlisted page was removed, because that file does not back those claims.
- **G8** → `learning-path.md:55`: the Standalone apps row now points to the dependency-injection probe (`createApplicationContext()`).
- **G9** → `lab-setup.md:6`, `:25`, `:114`, `:125`: Redis is removed from `applies-to`, Needs, Rollback and [^lab]. KB-13: no step or probe uses it, so it cannot be verified.

**Nits applied (text wrong or misleading)**
- **N1** → `lab-setup.md:38`: "a subset of the `compilerOptions` …, with `rootDir` set to `./src`".
- **N2** → `lab-setup.md:16`: "Most probes …". The dependency-injection probe uses an application context with no HTTP, and the scheduled-job probes let timers fire.
- **N3** → `lab-setup.md:78`, `:88`.
  - The image is now `postgres:17.12`.
  - The expected string is now `on <arch>-…`: aarch64 on the arm64 lab ✅[^lab], `x86_64-pc-linux-gnu` on x86-64 ✅[^rerun].
- **N4**, merged with cross-item 2 → `best-practices.md:66` (see Cross-items).
- **N5** → `learning-path.md:31`: "Transactional outbox".
- **N6** → `best-practices.md:73`: names what each lab scenario showed: unvalidated input accepted, requests reading each other's data, lost updates, duplicates. "Most production data bugs" is removed (not measured).
- **N7** → `best-practices.md:31`: "Avoid barrel files for module and provider classes, above all for imports within the barrel's own folder".
- **N9** → `learning-path.md:21`: states the counting rule (the four external links are not counted). Checked: 4 non-comment `externalUrl` entries and 28 top-level items.
- **N10** → `learning-path.md:70`: "a link checker that reads only status codes".

**Cross-items (each checked before applying)**
- **1 and 5** (nest-sync, nest-fundamentals; lab-setup probes not committed).
  - Confirmed: a grep outside node_modules finds the probe names only in `knowledge/nestjs/*.md`, `git ls-tree` shows no `research/` path for nestjs, and `research/` has no nestjs folder.
  - Applied the text fallback (see G1).
- **2** (nest-sync, NB-24) → `best-practices.md:66`.
  - Confirmed in `content/reliability/locks.md`: lines 360, 363, 1307 and 1334.
  - Practice cell: `@OnOneInstance({ key })` from `@nestjs/locks` with a lock store all replicas share.
  - Evidence cell: not run in the lab; the in-memory default excludes callers in one process only; production startup fails without a store unless `allowInMemoryStorage: true` ✅[^docs-locks] (new reference).
- **3** (nest-concurrency, NB-19) → `best-practices.md:61`.
  - Confirmed in the nest-concurrency report: 6 re-runs gave 101–123.
  - New text: "about half the increments lost (101 of 200 survived in the lab run; the count varies from run to run)". 101 stays equal to the owning docs.
- **4** (nest-fundamentals, NB-7) → `best-practices.md:39`.
  - Confirmed in the v12.6.3 source:
    - `scanner.ts:757–765` sends scoped `APP_*` providers to `applyRequestProvidersMap`;
    - `guards-context-creator.ts:148` has `globalGuards.concat(scopedGuards)`, and pipes and interceptors concat the same way;
    - `router-exception-filters.ts:58–61` returns only the static filters for the static context, `:80` has `globalFilters.concat(scopedFilters)`, and `:97` holds the warning.
  - Also confirmed by that group's lab output.
  - New text: "Singleton `APP_*` providers ran before `useGlobal*()` … ✅[^lab]; a request-scoped or transient `APP_*` provider goes into a per-request list appended after the `useGlobal*()` ones ✅[^src-scanner][^src-guards], and a scoped `APP_FILTER` never sees errors thrown outside controllers ✅[^src-filters]; `request-pipeline/request-lifecycle.md`". Three Rank 1 references added.

**Counts and dates**
- ✅ counts:
  - best-practices: 26 → 31
  - versions-and-migration: 62 → 67
  - lab-setup: 17 → 18
  - learning-path: 6 → 8
- ⚠️ count: 0 in every doc.
- `last-verified` and `last-updated` are now 2026-12-02 in the four docs, and `last-updated` in `nestjs/index.md`.
- Re-runs are recorded as local [^rerun] entries in lab-setup (images and digests, Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H) and in versions-and-migration (the registry read). No temp path is cited.

## Not applied
- **Cross-items 1, 3, 5 (the commit part):** committing the probe sources and outputs under `research/nestjs/…`. The fix brief forbids `research/` edits. This is a follow-up for the maintainer.
- **N8** (NB-14 `enableShutdownHooks`): the text is not wrong. The Situation cell already limits it to a service under a process manager, and the test-app and Windows notes are scope additions.
- **knowledge/index.md:** no finding touches it; its nestjs row holds no changed number.

## URL check
These URLs return HTTP 200:
- docs.nestjs.com `/faq/common-errors`, `/reliability/locks` and `/migration-guide`;
- the GitHub compare URL;
- `app.routes.ts` and `fundamentals.routes.ts` at e040060.

These github.com blob pages answered 503 or 429, which is GitHub rate limiting: `nav-items.ts` at e040060, and `scanner.ts`, `guards-context-creator.ts` and `router-exception-filters.ts` at v12.6.3. The same files at the same refs on raw.githubusercontent.com answered 200.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `PASS (5 warning(s))`. None of the warnings is in these files; they are the same 5 as before the fixes.
