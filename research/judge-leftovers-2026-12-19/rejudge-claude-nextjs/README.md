# Independent re-judge of Claude's fixes fe92d939 and fcb9d8e5 (2026-12-19)

Branch `claude/rejudge-t5-nextjs-2026-12-19`, head `fcb9d8e5`. Judge: Claude Opus 5.5 (`claude-opus-5-5`) in one Claude Code subagent session. I followed `frameworks/knowledge/agents/knowledge-judge/body.md` at that head by hand. The installed `knowledge-judge` agent type has an older copy and was not used. `PROMPT_SHA` `c69dca7` is the first 7 characters of `git hash-object` of that file. Its step 5 now says that every value a doc reports from a probe must be checked by `expect=`, or the claim is `invalid_probe`. I wrote none of the judged work.

**Scope.** I judged every claim in the lines that `fe92d939` and `fcb9d8e5` added or changed, plus each passage that `../judge-claude-t5b/README.md` rated CRITICAL_FAIL or WARN. The fixes and reruns are recorded in `../fix-t5-nextjs-claude/README.md`.
- **Probe reruns:** where a fix reran a probe, every claim that rests on that probe was judged again, even when its text did not change, because its evidence is now a new run.
- **Docs:** nine `knowledge/nextjs/` docs and `knowledge/nestjs/security-and-observability/authentication-and-authorization.md`.
- **Nothing changed:** I changed nothing under `knowledge/` or `frameworks/`, and did not touch `TRACKER.md` or `TRACKER.done.md`.

## Results

Scores are citations / ranks / grounding / structure (body.md step 9). "Final" is the result of `evaluate-research.mjs verdict --write`. Doc line numbers are at `fcb9d8e5`.

| Group (INPUT is `<group>/verdicts/round-1.input`) | Doc (`knowledge/…`) | Verdict (final) | Scores, overall | Claims |
|---|---|---|---|---|
| `n-client-cache` | `nextjs/rendering-and-routing/client-cache-and-request-time-data.md` (lines 111–118) | **PASS** (PASS, 5 of 5 checkable) | 5/5/5/5, 5.00 | 5 observed |
| `n-images-fonts` | `nextjs/metadata-and-assets/images-and-fonts.md` (76–95) | **PASS** (PASS, 6 of 6) | 5/5/5/5, 5.00 | 5 observed, 1 entails |
| `n-metadata` | `nextjs/metadata-and-assets/metadata-api-and-files.md` (88–93) | **PASS** (PASS, 5 of 5) | 5/5/5/5, 5.00 | 5 observed |
| `n-rendering-modes` | `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` (96–104) | **PASS** (PASS, 6 of 6) | 5/5/5/5, 5.00 | 6 observed |
| `n-revalidation` | `nextjs/data-and-caching/revalidation.md` (91–95) | **PASS** (PASS, 8 of 8) | 5/5/5/5, 5.00 | 6 observed, 2 entails |
| `n-server-functions` | `nextjs/data-and-caching/server-functions.md` (103–110) | **PASS** (PASS, 5 of 5) | 5/5/5/5, 5.00 | 5 observed |
| `n-fetching` | `nextjs/data-and-caching/fetching-data-in-server-components.md` (75–78) | **PASS** (PASS, 4 of 4) | 5/5/5/5, 5.00 | 4 observed |
| `n-proxy` | `nextjs/build-and-deployment/proxy.md` (71, 77) | **PASS** (PASS, 2 of 2) | 5/5/5/5, 5.00 | 2 observed |
| `auth` | `nestjs/security-and-observability/authentication-and-authorization.md` (71) | **PASS** (PASS, 3 of 3) | 5/5/5/5, 5.00 | 3 observed; 1 SOFT_WARN (below) |
| none | `nextjs/rendering-and-routing/server-and-client-components.md` (102) | no verdict: no ✅ claim changed | none | none |

**server-and-client-components.md.** `fcb9d8e5` changed one unmarked parenthetical at line 102: "(`probe-19` runs no browser)". It is accurate. `probe-19` runs on `next16`, and its code loads no Playwright, Chromium or Puppeteer. A judge grounds only text that a ✅ closes (body.md step 4), so this doc has no verdict file.

All nine verdicts pass, with no CRITICAL_FAIL and no WARN. The one new finding is a SOFT_WARN.

## Earlier findings (`../judge-claude-t5b/README.md`): fixed or not

| Earlier severity | Doc, passage | Status now |
|---|---|---|
| CRITICAL_FAIL | `client-cache-and-request-time-data.md`, Build C row (now 118) | **Fixed.** The rerun `probe-17` checks `buildC exit=1 blockingRandom=true mathRandom=true`. It also checks Build A's `◐` route marker and Build B's message (`blockingDynamic`, `cacheFixNotForConnection`). The two random numbers left the row, which now states what `reqsDiffer` checks. |
| CRITICAL_FAIL | `images-and-fonts.md`, first bullet (now 92) | **Fixed.** The checks are now in the result line and `expect=`: `preloadFont` from the `<link>` tags whose `rel` is `preload` and `as` is `font`, and `sizes`/`srcset` read from the `<img>` tag whose `alt` is `Hero` or `Card`. A preload link can no longer match those. `preloadLink` also needs `hero.png`. |
| CRITICAL_FAIL | `metadata-api-and-files.md`, "outputs match the file-convention references" (now 93) | **Fixed.** The result line now has `ogImgType`, `ogImgWidth`, `ogImgHeight`, the `og:image` URL form, and the icon link's `iconHref`, `iconType` and `iconSizes`. The sentence names the tags it compares, and they match the pages' `<head>` outputs (opengraph-image lines 221–225, app-icons line 168). |
| CRITICAL_FAIL | `authentication-and-authorization.md:71`, the `Origin: http://localhost:3000` sentence (`probe-05`) | **Fixed.** Each cookie setting's result entry now has `the API saw Origin http://localhost:3000 and Sec-Fetch-Site same-origin`, and the handler's record is cleared before each sign-in. |
| (named out of scope, same class) | `authentication-and-authorization.md:71`, the `Host` / `x-forwarded-host` sentence (`probe-04`) | **Fixed.** `expect=` now starts `through the rewrite the API saw Host localhost:4000, x-forwarded-host localhost:3000, Sec-Fetch-Site none`. See the new SOFT_WARN about `Sec-Fetch-Site`. |
| WARN | `revalidation.md`, item B (now 94) | **Fixed.** The sentence is the page's line 313 word for word, with "immediately" kept. |
| WARN | `rendering-modes-and-streaming.md`, Build A row (now 103) | **Fixed.** The rule cell now says what the caching page says at line 644: the param "is runtime data and the layout cannot be prerendered". It then gives the build failure as this run's observation. The quoted error is now checked (`shopTopAwaitRuntimeData`). |
| WARN | `fetching-data-in-server-components.md`, item 2 (now 77) | **Fixed.** The untested cause ("cold route-loading time") is gone. |
| SOFT_WARN | `fetching-data-in-server-components.md`, `revalidation.md`, command blocks | **Fixed.** `revalidation.md` names the rerun folder `fix-t5-nextjs-claude/probe-13`. `fetching-data-in-server-components.md` gives the repo command and says that the `probe-12` row was merged by hand from a deleted scratch run. |
| SOFT_WARN | `revalidation.md`, items A and B | **Fixed.** Each item now states the page's rule with a ✅, then says "`probe-13` runs no browser, so this was not observed here". Item A matches the cacheLife page, lines 261–263. |
| SOFT_WARN | `server-functions.md`, table rows | **Fixed.** The calls now read `completeItem('i8')` and `completeItemUnsafe({ … })`. Each request body is shown separately, and each body equals `JSON.stringify([arg])` in the probe. |
| SOFT_WARN | `images-and-fonts.md`, Worked example intro | **Fixed.** The lesson's values now carry `[^academy-img]`, and all of them are on the saved page (lines 69 and 202–260). That includes the `picsum.photos` host the earlier text had left out. The probe's two changes for the sandbox are stated apart from the lesson's values. |
| SOFT_WARN | `metadata-api-and-files.md`, items 1 and 3 | **Fixed.** The `og:image` and icon attributes, and the `/blog` title and `og:title`, are now in `expect=`. |
| SOFT_WARN | `rendering-modes-and-streaming.md`, `GET /blog` row | **Fixed.** `blogFallbackFirst` checks that the theme first appears in a later response chunk than the fallback. The times left the row. |
| SOFT_WARN | `client-cache-and-request-time-data.md`, stale "no `browser1`" note | **No longer applies.** Commit `4eebadb0` replaced that walk-through with `probe-22`, and the sentence is gone from the doc. |

`fcb9d8e5` made three more same-class fixes, and I judged them too:
- **`fetching-data-in-server-components.md` items 1 and 3:** they now state the checked relations `startedBeforeCheckDone` and `startedAfterCheckDone`.
- **`proxy.md` row 77:** it describes the chunk request without the run's file name.
- **`server-and-client-components.md:102`:** covered above.

All three are accurate.

## New findings

| Severity | Doc:line | Finding | Fix |
|---|---|---|---|
| SOFT_WARN | `authentication-and-authorization.md:71` (the `probe-04` sentence, "no `Sec-Fetch-Site`") | Expect coverage. `probe-04` prints `req.headers['sec-fetch-site'] ?? 'none'`. So the checked `Sec-Fetch-Site none` matches both a missing header and a header whose value is `none`, which is a valid `Sec-Fetch-Site` value. Also, the headers are read on a separate `GET /api/auth/headers`, not on the sign-in and `PATCH` requests that the sentence describes. The sentence's main points are checked: `Host`, `x-forwarded-host` and every status. | Print a value no header can have for a missing header (for example `absent`), or record the headers in the sign-in handler the way `probe-05` does. Rerun once. No doc text change is needed if the run agrees. |

No CRITICAL_FAIL and no WARN.

## The reruns: real harness runs, each in its own folder

I checked each of the 8 folders under `../fix-t5-nextjs-claude/` (`probe-04`, `-05`, `-13`, `-14`, `-15`, `-16`, `-17`, `-18`) before trusting its `pass`:
- **Extraction:** `run-code-harness.mjs extract <folder>/doc.md` reproduces `probes/` byte for byte, and each `block_sha` matches the SHA-256 of its file.
- **Result:** each `harness.json` row has `status: pass`, exit 0 and `runs: 1`, and its stdout holds the `expect=` text as a whole line. Each file records Docker 29.9.2 and kernel `6.18.58.1-microsoft-standard-WSL2`.
- **Images:** `kb-probe-next16:16.5.2` is `sha256:e75f3a36b01d…`, the same image ID as in `../worked-nextjs-antigravity/`. `kb-probe-browser1:1.66.1` is `sha256:e281d312ea41…`, the same as in `../browser-probe-claude/`. No harness result was merged by hand.
- **Code:** I read each probe's code. Every flag is computed from the response, build output or file it names, and none can be true whatever happens. A failed build either exits 1 or changes the checked line.
- **`probe-04` on `browser1`:** the References entry says it ran in `kb-probe-browser1:1.66.1` with no browser started. The versions it gives are the ones the run printed: `@nestjs/authentication` 1.0.0, `@nestjs/core` 12.6.3, next 16.5.2 and Node.js 24.22.1. `images/browser1.Dockerfile` and `images/nestauth1.Dockerfile` pin the same NestJS, reflect-metadata and rxjs versions, and both images have next 16.5.2. The entry's line about the earlier `nestauth1` run is true. `../harness-probes/verdicts/round-1.harness.json` printed `host localhost:4000` and `x-forwarded-host localhost:3000` with the same statuses, and its `expect=` covered only the statuses.
- **`probe-13`:** the README's note is true. The old code read `apiHitsAfterWait` after the next request, and the new code reads it right after the 500 ms wait. The value was 3 both times.

## Other notes

- **Substring check:** the harness's `stdout:` check is a substring test (`res.stdout.includes(val)`, `run-code-harness.mjs` line 171). So the last value of an `expect=` has no right edge. For example, `probe-13`'s final `apiHits=4` would also accept 40 to 49. No recorded value is affected, and a realistic wrong count (3 or 5) still fails the run. To close it, end each result line with a fixed token. This is a property of the tool, not a doc finding.
- **Hand-merged `probe-12` row:** `probe-12` was not rerun, and its row is still the hand-merged one in `../worked-nextjs-antigravity/verdicts/round-2.harness.json`. Its code matches the row's `block_sha` (`578c98fd9cb6`), and the doc now says how that row was made.
- **Verification status:** the line's ✅ count matches the doc's body in all ten docs. Only `images-and-fonts.md` changed, from 87 to 88.

## Method

**Inputs.** Each INPUT was built the way `../judge-claude-t5b/` built its inputs, by `scripts/excerpt.mjs`. That file is a copy of `../judge-claude-t5b/scripts/excerpt.mjs`, unchanged apart from a header line. It runs from one spec in `scripts/` (`spec-<group>.json`):

```text
node research/judge-leftovers-2026-12-19/rejudge-claude-nextjs/scripts/excerpt.mjs . research/judge-leftovers-2026-12-19/rejudge-claude-nextjs/scripts/spec-n-client-cache.json research/judge-leftovers-2026-12-19/rejudge-claude-nextjs/n-client-cache
```

- **Probes:** each Next.js spec takes its probe from the rerun folder, `../fix-t5-nextjs-claude/<probe>/verdicts/round-1.harness.json`. The exceptions are `n-fetching` (`probe-12`) and `n-proxy` (`probe-11`), which take theirs from `../worked-nextjs-antigravity/verdicts/round-2.harness.json`.
- **Auth:** the auth spec takes `probe-05` and `probe-04` from their rerun folders, and its saved pages from the same `sourceDirs` as before.
- **Saved pages:** every cited page was saved. All Next.js sources are tier A, Rank 1. The auth input has two tier B sources, rated Rank 1 under step 2, rule 2: `docs.nestjs.com` and `github.com/unjs/httpxy`, each the project's own home. The three judged auth claims cite only probes.

**Verdicts.**
- **Written from INPUT:** each verdict was written from its INPUT folder only, as `scripts/build-verdicts.mjs`. The judgement in that file is written by hand: each claim's verdict, quote and note, the scores, and the violations. The script fills in what is mechanical: the section map, the sources from `stage1.json` and `harness.json` (it checks each `block_sha` again), and each claim's text from `claims.json`.
- **Arithmetic:** `scripts/finish-verdict.mjs`, copied from `../judge-claude-t5b/scripts/`, fills `coverage` and `overall_score`.
- **Quote check:** `evaluate-research.mjs quotes <verdict> <INPUT>` ran on each verdict. It also ran on a copy with every verdict forced to `overstates`, so that every quote was checked, not only the non-entails ones. The result was 69 quotes found and 0 missing, so there were no quoting slips to fix.
- **Final verdict:** then `evaluate-research.mjs verdict <verdict> --write`.

## Checks

- `pnpm install --frozen-lockfile --prefer-offline`: done.
- `pnpm run verify-before-commit`: exit 0. The validator passes over 1237 docs with 35 warnings, none in the docs judged here. Cucumber: 152 scenarios and 944 steps pass.

## Files

- **`<group>/verdicts/round-1.json`:** the verdicts.
- **`<group>/verdicts/round-1.input/`:** the inputs; `cache/` is git-ignored.
- **`<group>/doc.md`, `<group>/sources.json`, `<group>/probes/`:** written by `excerpt.mjs` beside the input.
- **`scripts/`:** `excerpt.mjs`, `finish-verdict.mjs`, `build-verdicts.mjs` and the specs.
