# Judge run 2026-12-19: claims the React and Next.js typed docs add beyond their deep dives

Tracker item T-bda7xm. The deep dives of `knowledge/react/` and `knowledge/nextjs/` passed the `knowledge-judge` in their research runs of 2026-12-16; the typed docs synthesized from them (`knowledge-doc/v1`) add claims no judge had seen. This folder and `research/nextjs/typed-docs-judge-2026-12-19/` hold the judge rounds over those typed docs, built from the pages those runs saved. No new research: every page is a saved page of a run of 2026-12-16.

## Method

1. **Evidence.** For each typed doc, `scripts/build.mjs` makes a run-shaped folder `<slug>/`: `doc.md` (the typed doc as judged), `sources.json` (the entry of each cited URL, copied from the run that saved it, the doc's own deep-dive run first), `cache/` (the saved pages; git-ignored, as in every run), the probes it cites and their last harness result. Then `evaluate-research.mjs stage1 <slug> <n>` builds `verdicts/round-<n>.input/` exactly as for a deep dive.
   - Five pages were saved by `fetch-source.mjs` but lost their `sources.json` entry when a parallel worker rewrote the file (the bug fixed by the lock in commit c17a796): `dynamic-routes.mdx` and `route.mdx` (rendering-and-routing run), `vercel/next.js` discussion 48328 (build-and-deployment run), a Vercel Academy page (metadata-and-assets run) and the `revalidateTag` page (rtk-query run). Their entries are rebuilt from the page headers (URL, fetch time, SHA-256), with a `note` saying so.
   - The doc cites `github.com/react/react/…`; the run saved `github.com/facebook/react/…`, which redirects there. Such entries carry a `note` naming the saved URL.
2. **Which claims are "added".** `scripts/analyze.mjs` lists every ✅ claim of each typed doc (the same `claimsOf` code as `stage1 --sample`) and every ✅ claim of the 12 deep dives (the `knowledge/` copies and the runs' `doc.md`). A typed-doc claim counts as **added** when fewer than 60% of its content words (3 letters or more, common words left out) appear in any deep-dive line that cites the same page. A claim that cites only a local probe counts as added when fewer than 60% of its words appear in any deep-dive claim. Claims that cite only the lab READMEs (76 claims) are left out: the judge marks local artifacts other than probes `not_checkable`. This is a word-overlap heuristic: it misses a reworded claim that keeps most words but changes a modal verb, and counts a reworded restatement as added.
3. **Sample.** Judging all 1,276 added claims (of 2,938 ✅ claims in 47 typed docs) would cost about 2.7 million judge tokens at the 2,100 tokens per claim the deep-dive judges spent, several research runs. So each doc's `claims.json` holds a sample of its added claims: `max(6, ceil(20% of the pool))`, at most the pool, picked by `stage1 --sample`'s own algorithm (strata by `## ` heading, mulberry32) with seed 20261219. `claims.json` records the pool size, the rule and the strata.
4. **Judge.** A fresh `knowledge-judge` (prompt `af565c2`, `claude-opus-5-5`, `SCOPE: all`), given only `INPUT`, `OUTPUT`, `SCOPE`, `MODEL` and `PROMPT_SHA`; then `evaluate-research.mjs quotes` and `verdict --write`. One judge per doc was the plan, and the pilot on `react/core/effects.md` (folder `effects/`) ran that way; at about 100,000 tokens per judge, 47 judges and their patch rounds would have cost about 4.8 million tokens. The session that gave this task chose one judge per research run instead (2026-12-19), with two conditions: every claim check names its doc, so each doc still gets its own count, and a run whose joined input is too large is split into two judges rather than losing claims. `scripts/join.mjs` joins the docs of one run into a group folder `g-<name>/`: each doc's headings start with its id (`## [D1] …`), its footnote labels too (`[^D1-…]`), and `claims.json` names the doc and the line of every claim. The data-and-caching run was split in two. `scripts/groups.txt` lists the 15 groups.
   - Round 2 judged only what round 1 led to changing: `scripts/excerpt.mjs` builds one input per topic (`r2-patched/`) from the specs `scripts/spec-react.json` and `scripts/spec-nextjs.json`. It holds the changed lines of each patched doc with their heading, the header rows of their table and the References entries they cite, and its `claims.json` names the round-1 claim each claim replaces, or none for a claim a fix added. Excerpts cut the judge's cost but also its view: its structure and conflict checks see only the lines shown.
   - `scripts/tally.mjs` gives the per-doc counts from the group verdicts, and `scripts/post.mjs` runs `quotes` and `verdict --write` on them.
5. **Patch.** Each claim the judge failed or warned on is fixed in `knowledge/` from the saved pages only: narrowed to what the page says, given the missing citation, or cut. No claim needed `⚠️ unverified`. At most 2 patch rounds per doc: patch round 1 was judged by round 2; patch round 2 was not judged, because a third round would have taken the total past the 3 million tokens the task allowed.
6. **Committed files.** The `cache/` folders stay git-ignored, as in every run; this worktree's copy came from the worktree of the runs. A per-doc folder keeps `sources.json`, its probes, `verdicts/round-1.harness.json` and `verdicts/round-1.input/claims.json` (the doc's sample, which `join.mjs` reads); `build.mjs` rebuilds the rest. A group folder keeps `verdicts/round-<n>.input/` (the joined doc as judged) and `verdicts/round-<n>.json`.

## Results

### What was judged
- **Docs:** all 47 typed docs of `knowledge/react/` (25) and `knowledge/nextjs/` (22) have a verdict.
- **Claims:** of 2,938 ✅ claims, 1,276 count as added; 328 of them were sampled (6 to 15 per doc) and judged in round 1. 300 of 328 passed (`entails` or `observed`).
- **Round 2:** 64 claims in 26 patched docs, plus the KB-17 audit of `react/best-practices.md`'s Lookup notes; 57 of 64 passed.
- **Tokens:** 3,000,000 allowed; 2,972,934 spent by the 18 judges (below).

| Round | Judge | Docs | Claims | Verdict | Tokens |
|---|---|---|---|---|---|
| 1 | pilot `effects/` | 1 | 8 | PASS 4.75 | 103,354 |
| 1 | react `g-core` | 5 | 32 | FAIL 4.25 | 189,779 |
| 1 | react `g-refs-hooks-and-hydration` | 4 | 24 | PASS 4.75 | 144,642 |
| 1 | react `g-data-fetching` | 4 | 27 | FAIL 4.25 | 189,534 |
| 1 | react `g-rtk-query-with-app-router` | 1 | 6 | PASS 4.75 | 91,773 |
| 1 | react `g-state-management` | 3 | 18 | PASS 4.5 | 156,300 |
| 1 | react `g-primitives-in-server-components` | 1 | 6 | FAIL 4.25 | 138,206 |
| 1 | react `g-ui-libraries` | 4 | 26 | FAIL 4.25 | 176,348 |
| 1 | react `g-best-practices-and-learning-path` | 2 | 14 | PASS 4.5 | 149,760 |
| 1 | nextjs `g-build-and-deployment` | 5 | 31 | PASS 4.5 | 193,611 |
| 1 | nextjs `g-data-and-caching-1` | 3 | 24 | FAIL 3.75 | 178,720 |
| 1 | nextjs `g-data-and-caching-2` | 3 | 23 | FAIL 4.0 | 191,071 |
| 1 | nextjs `g-metadata-and-assets` | 3 | 27 | FAIL 4.25 | 177,404 |
| 1 | nextjs `g-client-cache-connection-and-i18n` | 2 | 12 | PASS 4.25 | 145,386 |
| 1 | nextjs `g-rendering-and-routing` | 4 | 35 | PASS 4.25 | 187,669 |
| 1 | nextjs `g-best-practices-and-learning-path` | 2 | 15 | FAIL 4.25 | 184,572 |
| 2 | react `r2-patched` | 13 | 23 | FAIL 4.25 | 163,230 |
| 2 | nextjs `r2-patched` | 14 | 41 | FAIL 3.5 | 211,575 |

A group's verdict covers all its docs; the per-doc verdict below is FAIL when a `CRITICAL_FAIL` names that doc. Claim ids are the group's (`D2-S7`: claim S7 of the group's doc D2; `D5-P1`: round-2 claim P1 of doc D5 of `r2-patched`). "structure" and "KB-17" findings name a section, not a sampled claim.

### Per doc

| Doc | Round-1 group | Round 1: passed / judged | Round 1 findings | Round 1 | Round 2: passed / judged | Round 2 findings | Round 2 |
|---|---|---|---|---|---|---|---|
| `nextjs/best-practices.md` | g-best-practices-and-learning-path | 9/9 | structure SOFT_WARN; structure SOFT_WARN | PASS | 1/1 | none | PASS |
| `nextjs/build-and-deployment/build-and-config-reference.md` | g-build-and-deployment | 6/6 | none | PASS | — | — | — |
| `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` | g-build-and-deployment | 6/6 | none | PASS | — | — | — |
| `nextjs/build-and-deployment/proxy.md` | g-build-and-deployment | 6/6 | structure SOFT_WARN | PASS | — | — | — |
| `nextjs/build-and-deployment/self-host-with-docker-standalone.md` | g-build-and-deployment | 5/6 | D4-S6 SOFT_WARN | PASS | 1/1 | none | PASS |
| `nextjs/data-and-caching/caching-and-revalidation-reference.md` | g-data-and-caching-1 | 7/11 | D1-S2 WARN; D1-S3 CRITICAL_FAIL; D1-S4 WARN; D1-S11 SOFT_WARN; KB-17 CRITICAL_FAIL | FAIL | 11/11 | KB-17 CRITICAL_FAIL | FAIL |
| `nextjs/data-and-caching/caching-layers.md` | g-data-and-caching-1 | 6/6 | none | PASS | — | — | — |
| `nextjs/data-and-caching/fetching-data-in-server-components.md` | g-data-and-caching-1 | 6/7 | D3-S4 WARN; structure SOFT_WARN | PASS | 2/2 | none | PASS |
| `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` | g-data-and-caching-2 | 5/7 | D1-S2 WARN; D1-S3 WARN | PASS | 2/2 | none | PASS |
| `nextjs/data-and-caching/revalidation.md` | g-data-and-caching-2 | 8/9 | D2-S7 SOFT_WARN; KB-17 CRITICAL_FAIL; structure SOFT_WARN | FAIL | 5/5 | none | PASS |
| `nextjs/data-and-caching/server-functions.md` | g-data-and-caching-2 | 7/7 | none | PASS | — | — | — |
| `nextjs/learning-path.md` | g-best-practices-and-learning-path | 6/6 | KB-17 CRITICAL_FAIL | FAIL | 5/8 | D5-P1 CRITICAL_FAIL; D5-P2 CRITICAL_FAIL; D5-P6 CRITICAL_FAIL | FAIL |
| `nextjs/metadata-and-assets/images-and-fonts.md` | g-metadata-and-assets | 6/7 | D1-S6 SOFT_WARN; structure SOFT_WARN | PASS | 3/3 | none | PASS |
| `nextjs/metadata-and-assets/metadata-api-and-files.md` | g-metadata-and-assets | 6/7 | D2-S4 WARN | PASS | 1/1 | none | PASS |
| `nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md` | g-metadata-and-assets | 12/13 | D3-S1 CRITICAL_FAIL | FAIL | 3/3 | none | PASS |
| `nextjs/rendering-and-routing/client-cache-and-request-time-data.md` | g-client-cache-connection-and-i18n | 5/6 | D1-S4 WARN; KB-17 SOFT_WARN; structure SOFT_WARN | PASS | 1/1 | structure SOFT_WARN | PASS |
| `nextjs/rendering-and-routing/file-conventions-reference.md` | g-rendering-and-routing | 15/15 | none | PASS | — | — | — |
| `nextjs/rendering-and-routing/internationalize-routes.md` | g-client-cache-connection-and-i18n | 5/6 | D2-S6 SOFT_WARN | PASS | 0/1 | D10-P1 SOFT_WARN | PASS |
| `nextjs/rendering-and-routing/navigation-and-prefetching.md` | g-rendering-and-routing | 7/8 | D2-S7 SOFT_WARN; structure SOFT_WARN | PASS | 0/1 | D8-P1 SOFT_WARN | PASS |
| `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` | g-rendering-and-routing | 6/6 | KB-17 WARN | PASS | 1/1 | none | PASS |
| `nextjs/rendering-and-routing/server-and-client-components.md` | g-rendering-and-routing | 6/6 | none | PASS | — | — | — |
| `nextjs/versions-and-upgrade.md` | g-build-and-deployment | 7/7 | none | PASS | — | — | — |
| `react/best-practices.md` | g-best-practices-and-learning-path | 8/8 | KB-17 SOFT_WARN; structure SOFT_WARN | PASS | 0/0 (two Lookup notes shown for the KB-17 audit) | none | PASS |
| `react/core/custom-hooks.md` | g-refs-hooks-and-hydration | 6/6 | none | PASS | — | — | — |
| `react/core/effects.md` | effects | 7/8 | S5 SOFT_WARN | PASS | 1/1 | none | PASS |
| `react/core/hydration-and-streaming-ssr.md` | g-refs-hooks-and-hydration | 6/6 | structure SOFT_WARN | PASS | — | — | — |
| `react/core/react-19-apis-and-rules.md` | g-core | 5/6 | D4-S1 CRITICAL_FAIL | FAIL | 1/1 | none | PASS |
| `react/core/react-compiler.md` | g-core | 5/6 | D3-S1 WARN; structure SOFT_WARN | PASS | 1/1 | none | PASS |
| `react/core/refs-and-dom-access.md` | g-refs-hooks-and-hydration | 6/6 | none | PASS | — | — | — |
| `react/core/render-commit-and-state.md` | g-core | 6/6 | none | PASS | — | — | — |
| `react/core/server-rendering-apis-reference.md` | g-refs-hooks-and-hydration | 6/6 | none | PASS | — | — | — |
| `react/core/suspense-transitions-and-actions.md` | g-core | 6/6 | none | PASS | — | — | — |
| `react/core/upgrade-react-18-to-19.md` | g-core | 7/8 | D5-S2 WARN | PASS | 2/2 | none | PASS |
| `react/data-fetching/client-cache-model.md` | g-data-fetching | 6/6 | none | PASS | — | — | — |
| `react/data-fetching/client-cache-with-nextjs-app-router.md` | g-data-fetching | 5/6 | D2-S1 CRITICAL_FAIL; structure SOFT_WARN | FAIL | 0/1 | D5-P1 CRITICAL_FAIL | FAIL |
| `react/data-fetching/libraries-compared.md` | g-data-fetching | 8/9 | D3-S9 SOFT_WARN | PASS | 1/1 | none | PASS |
| `react/data-fetching/prefetch-and-hydrate-tanstack-query.md` | g-data-fetching | 5/6 | D4-S1 CRITICAL_FAIL | FAIL | 2/2 | none | PASS |
| `react/data-fetching/rtk-query-with-nextjs-app-router.md` | g-rtk-query-with-app-router | 6/6 | structure SOFT_WARN | PASS | — | — | — |
| `react/learning-path.md` | g-best-practices-and-learning-path | 6/6 | none | PASS | — | — | — |
| `react/state-management/stores-compared.md` | g-state-management | 5/6 | D1-S3 WARN; structure SOFT_WARN | PASS | 1/1 | none | PASS |
| `react/state-management/stores-with-server-components.md` | g-state-management | 6/6 | none | PASS | — | — | — |
| `react/state-management/where-state-belongs.md` | g-state-management | 5/6 | D3-S1 WARN | PASS | 1/1 | none | PASS |
| `react/ui-libraries/primitives-in-server-components.md` | g-primitives-in-server-components | 4/6 | D1-S1 CRITICAL_FAIL; D1-S2 CRITICAL_FAIL; structure SOFT_WARN | FAIL | 3/4 | D8-P2 WARN | PASS |
| `react/ui-libraries/set-up-mantine-in-the-app-router.md` | g-ui-libraries | 6/6 | none | PASS | — | — | — |
| `react/ui-libraries/styling-and-server-components.md` | g-ui-libraries | 5/6 | D2-S1 CRITICAL_FAIL; structure SOFT_WARN | FAIL | 7/7 | structure SOFT_WARN | PASS |
| `react/ui-libraries/ui-libraries-compared.md` | g-ui-libraries | 7/8 | D3-S7 WARN | PASS | 1/1 | none | PASS |
| `react/ui-libraries/ui-library-families.md` | g-ui-libraries | 6/6 | none | PASS | — | — | — |

Round 1: 38 docs PASS, 9 FAIL. Round 2: of the 27 docs it checked, 24 PASS (`react/best-practices.md` on its KB-17 audit alone) and 3 FAIL; patch round 2 fixed all three, as below.

### Fixed after round 2, not judged again
- `nextjs/learning-path.md`: Scope now cites the API Reference pages for "an API Reference page shows the entries of its own group only" and for the three copied groups (`[^fc-nav]`, `[^comp-nav]`, `[^config-nav]`, `[^dir-nav]`, `[^fn-nav]`); the Configuration row ends at `webpack`, as the cited `staleTimes` page orders it (the blocking-route page puts `webVitalsAttribution` last).
- `nextjs/data-and-caching/caching-and-revalidation-reference.md`: the cell "Reading `cookies()` … with Cache Components" attributes "insight" to the migration guide and points to a new Lookup note, which sends the reader to the open conflict recorded in `rendering-and-routing/client-cache-and-request-time-data.md`.
- `react/data-fetching/client-cache-with-nextjs-app-router.md`: the Summary's unmarked sentence about the library's own cache API is now a pointer to How it works, step 8 and `libraries-compared.md`. The judge noted that this finding comes from `claims.json` giving the claim three sentences; under its own rule (a claim starts at its sentence) only the cited last sentence counts, and it entails.
- `react/ui-libraries/primitives-in-server-components.md`: "imported by no client-marked module" now says "not a transitive dependency of a client-marked module", the page's condition.
- `nextjs/rendering-and-routing/navigation-and-prefetching.md` and `internationalize-routes.md`: the two role-6 SOFT_WARNs (content deferred with `navigation()`; the probe observation worded as a rule) are reworded as the judge proposed.

### Left as reported
- **Structure SOFT_WARNs** on worked examples that trace a page's example instead of recording a run: `react/core/react-compiler.md`, `react/data-fetching/client-cache-with-nextjs-app-router.md`, `react/data-fetching/rtk-query-with-nextjs-app-router.md`, `react/ui-libraries/primitives-in-server-components.md`, `react/ui-libraries/styling-and-server-components.md`, `nextjs/build-and-deployment/proxy.md`, `nextjs/data-and-caching/fetching-data-in-server-components.md`, `nextjs/data-and-caching/revalidation.md`, `nextjs/metadata-and-assets/images-and-fonts.md`, `nextjs/rendering-and-routing/client-cache-and-request-time-data.md` and the worked examples of the rendering-and-routing group. Two of them now say they are not a run; recording runs is lab work, outside a check of the saved pages.
- Also structure: the oversized last Edge-cases row of `react/core/hydration-and-streaming-ssr.md`; the lab cells of rows RB-42, RB-46, RB-51 and RB-52 in `react/best-practices.md`; prose Lookup notes instead of a decision table in `nextjs/best-practices.md`.
- **Not judged:** the 948 added claims outside the sample, and the 1,662 not counted as added (76 of them cite only a lab README; the rest the heuristic found in a deep dive).
- **Who may call `updateTag`**: the docs now keep both Rank 1 wordings in their pitfalls sections as an open conflict; settling it is tracker item T-0az0t0.

## Update 2026-12-19 (Antigravity): React unsampled claims (round 3+), T-y3dtyh, and app findings

Judge: fresh isolated `knowledge-judge` subagent per group (prompt `8fdb9db`, `judge.model`: `gemini (Antigravity)`, `SCOPE: all`), reading only inside each round's `INPUT` folder and using the existing `cache/` pages (no re-fetching for React). Every non-`entails` quote was checked with `evaluate-research.mjs quotes` (**0 missing quotes** across all 23 judge runs), and every verdict got `evaluate-research.mjs verdict --write`.

### Method
- **Task A (unsampled React added claims, round 3):** Started from `scripts/analyze.mjs`'s added-claim pools (same 0.6 word-overlap rule as round 1) across all 25 React typed docs (including the pilot `effects.md`). Excluded claims already matched in round 1 (`<slug>/verdicts/round-1.input/claims.json`) or round 2 (`r2-patched/verdicts/round-2.input/claims.json`, including substring same-line matches where `excerpt.mjs` split differently), plus the patch-round-2 sentence in `primitives-in-server-components.md:22` (judged in Task B). That left **363 claims** across 25 docs. Built per-doc round-3 inputs with `scripts/build.mjs --pool-from` (0 missing pages) and joined them into 17 smaller batches (`g-*-r3*/`, 5 to 36 claims per judge). All 17 round-3 verdicts were written before any doc was edited.
- **Task B (`r3-t-y3dtyh`, React share of T-y3dtyh):** Built an excerpt input with `scripts/excerpt.mjs` covering the two patch-round-2 edits from commit `d40100f7`: `client-cache-with-nextjs-app-router.md:17` (`D1-P1`) and `primitives-in-server-components.md:22` (`D2-P1`).
- **Task C (`research/nodejs/app-findings-judge-2026-12-19/`):** Fetched the 6 cited external pages with `fetch-source.mjs` (all HTTP 200) and judged the TypeORM 1.1.4 `UPDATE/DELETE … RETURNING` row in `nestjs/data/typeorm-module.md`, all 22 claims of `nodejs/pnpm-dependency-build-approval.md`, and the trusted-origins row in `nestjs/security-and-observability/authentication-and-authorization.md`. Details and results live in `research/nodejs/app-findings-judge-2026-12-19/README.md`.
- **Patches (rounds 4 and 5):** Fixed all 4 `CRITICAL_FAIL` and 27 `WARN` findings from round 3, both Summary `WARN`s and the optional Problem `SOFT_WARN` from Task B, and the 4 `SOFT_WARN`s in `ui-library-families.md` (14 React docs edited). Re-judged changed passages with `scripts/excerpt.mjs` in `r4-patched` (40 claims) and, for the 4 docs with findings in round 4, patch round 2 in `r5-patched` (5 claims). Updated `Verification status` counts (3 React docs grew by 1 `✅`) and `last-updated: 2026-12-19` on docs that carried an earlier date.

### Judge runs (rounds 3–5, Task B)

| Round | Group | Docs | Claims | Verdict | Scores (C/R/G/D) |
|---|---|---|---|---|---|
| 3 | `g-effects-r3` | 1 | 16 | PASS | 4.75 (5/5/4/5) |
| 3 | `g-core-r3-1` | 2 | 29 | PASS | 4.75 (5/5/4/5) |
| 3 | `g-core-r3-2` | 2 | 28 | FAIL | 4.5 (5/5/3/5) |
| 3 | `g-core-r3-3` | 1 | 27 | PASS | 4.75 (5/5/4/5) |
| 3 | `g-refs-hooks-and-hydration-r3-1` | 2 | 17 | PASS | 4.75 (5/5/4/5) |
| 3 | `g-refs-hooks-and-hydration-r3-2` | 2 | 24 | PASS | 4.75 (5/5/4/5) |
| 3 | `g-data-fetching-r3-1` | 2 | 21 | PASS | 4.75 (5/5/4/5) |
| 3 | `g-data-fetching-r3-2` | 1 | 36 | FAIL | 4.5 (5/5/3/5) |
| 3 | `g-data-fetching-r3-3` | 1 | 14 | PASS | 4.75 (5/5/4/5) |
| 3 | `g-rtk-query-with-app-router-r3` | 1 | 5 | PASS | 5.0 (5/5/5/5) |
| 3 | `g-state-management-r3` | 3 | 26 | FAIL | 4.5 (5/5/3/5) |
| 3 | `g-primitives-in-server-components-r3` | 1 | 15 | PASS | 4.75 (5/5/4/5) |
| 3 | `g-ui-libraries-r3-1` | 2 | 21 | FAIL | 4.25 (5/5/3/4) |
| 3 | `g-ui-libraries-r3-2` | 1 | 32 | FAIL | 4.5 (5/5/3/5) |
| 3 | `g-ui-libraries-r3-3` | 1 | 16 | FAIL | 4.5 (5/5/3/5) |
| 3 | `g-best-practices-r3` | 1 | 28 | FAIL | 4.25 (5/5/3/4) |
| 3 | `g-learning-path-r3` | 1 | 8 | PASS | 5.0 (5/5/5/5) |
| 3 | `r3-t-y3dtyh` (Task B) | 2 | 2 | PASS | 4.75 (4/5/5/5) |
| 4 | `r4-patched` | 14 | 40 | FAIL | 4.5 (5/5/3/5) |
| 5 | `r5-patched` | 4 | 5 | PASS | 4.75 (5/5/4/5) |

### Per doc (rounds 3–5)

| Doc | Round-3 group | R3 passed/judged | R3 findings | R4 passed/judged | R4 findings | R5 passed/judged | R5 findings |
|---|---|---|---|---|---|---|---|
| `react/best-practices.md` | `g-best-practices-r3` | 22/28 | D1-S2 WARN; D1-S9 WARN; D1-S13 WARN; D1-S26 CRITICAL_FAIL; D1-S27 SOFT_WARN; D1-S28 SOFT_WARN; structure SOFT_WARN | 4/4 | none | — | — |
| `react/core/custom-hooks.md` | `g-refs-hooks-and-hydration-r3-1` | 11/14 | D1-S3 WARN; D1-S8 SOFT_WARN; D1-S13 SOFT_WARN | 1/1 | none | — | — |
| `react/core/effects.md` | `g-effects-r3` | 13/16 | D1-S3 WARN; D1-S6 SOFT_WARN; D1-S14 SOFT_WARN | 1/1 | none | — | — |
| `react/core/hydration-and-streaming-ssr.md` | `g-refs-hooks-and-hydration-r3-1` | 3/3 | none | — | — | — | — |
| `react/core/react-19-apis-and-rules.md` | `g-core-r3-2` | 11/12 | D2-S10 SOFT_WARN | — | — | — | — |
| `react/core/react-compiler.md` | `g-core-r3-2` | 12/16 | D1-S7 SOFT_WARN; D1-S12 SOFT_WARN; D1-S14 SOFT_WARN; D1-S16 SOFT_WARN | — | — | — | — |
| `react/core/refs-and-dom-access.md` | `g-refs-hooks-and-hydration-r3-2` | 10/12 | D1-S8 SOFT_WARN; D1-S12 SOFT_WARN | — | — | — | — |
| `react/core/render-commit-and-state.md` | `g-core-r3-1` | 9/10 | D1-S6 SOFT_WARN | — | — | — | — |
| `react/core/server-rendering-apis-reference.md` | `g-refs-hooks-and-hydration-r3-2` | 11/12 | D2-S3 WARN | 1/1 | none | — | — |
| `react/core/suspense-transitions-and-actions.md` | `g-core-r3-1` | 17/19 | D2-S7 SOFT_WARN; D2-S14 SOFT_WARN | — | — | — | — |
| `react/core/upgrade-react-18-to-19.md` | `g-core-r3-3` | 26/27 | D1-S3 WARN | 1/1 | none | — | — |
| `react/data-fetching/client-cache-model.md` | `g-data-fetching-r3-1` | 9/11 | D1-S1 WARN; D1-S11 SOFT_WARN | 0/1 | D3-P1 WARN | 1/1 | none |
| `react/data-fetching/client-cache-with-nextjs-app-router.md` | `g-data-fetching-r3-1` | 10/10 | none | 1/2 | D4-P2 WARN | 1/1 | none |
| `react/data-fetching/libraries-compared.md` | `g-data-fetching-r3-2` | 31/36 | D1-S4 WARN; D1-S6 WARN; D1-S19 WARN; D1-S28 WARN; D1-S34 SOFT_WARN | 4/4 | none | — | — |
| `react/data-fetching/prefetch-and-hydrate-tanstack-query.md` | `g-data-fetching-r3-3` | 12/14 | D1-S13 SOFT_WARN; D1-S14 SOFT_WARN | — | — | — | — |
| `react/data-fetching/rtk-query-with-nextjs-app-router.md` | `g-rtk-query-with-app-router-r3` | 5/5 | none | — | — | — | — |
| `react/learning-path.md` | `g-learning-path-r3` | 8/8 | none | — | — | — | — |
| `react/state-management/stores-compared.md` | `g-state-management-r3` | 15/18 | D1-S2 WARN; D1-S5 CRITICAL_FAIL; D1-S12 WARN | 4/4 | none | — | — |
| `react/state-management/stores-with-server-components.md` | `g-state-management-r3` | 6/6 | none | — | — | — | — |
| `react/state-management/where-state-belongs.md` | `g-state-management-r3` | 2/2 | none | — | — | — | — |
| `react/ui-libraries/primitives-in-server-components.md` | `g-primitives-in-server-components-r3` | 12/15 | D1-S9 WARN; D1-S13 WARN; D1-S15 SOFT_WARN | 2/3 | D10-P1 CRITICAL_FAIL | 0/1 | D3-P1 WARN |
| `react/ui-libraries/set-up-mantine-in-the-app-router.md` | `g-ui-libraries-r3-1` | 5/7 | D1-S1 WARN; D1-S5 SOFT_WARN | 1/1 | none | — | — |
| `react/ui-libraries/styling-and-server-components.md` | `g-ui-libraries-r3-1` | 9/14 | D2-S1 WARN; D2-S2 CRITICAL_FAIL; D2-S4 WARN; D2-S12 SOFT_WARN; D2-S14 SOFT_WARN; structure SOFT_WARN | 3/3 | none | — | — |
| `react/ui-libraries/ui-libraries-compared.md` | `g-ui-libraries-r3-2` | 25/32 | D1-S2 WARN; D1-S12 CRITICAL_FAIL; D1-S13 WARN; D1-S18 WARN; D1-S22 WARN; D1-S27 WARN; D1-S29 WARN | 7/7 | none | — | — |
| `react/ui-libraries/ui-library-families.md` | `g-ui-libraries-r3-3` | 10/16 | D1-S3 WARN; D1-S10 WARN; D1-S11 SOFT_WARN; D1-S13 SOFT_WARN; D1-S15 SOFT_WARN; D1-S16 SOFT_WARN | 5/7 | D14-P4 SOFT_WARN; D14-P6 SOFT_WARN | 2/2 | none |

Totals: round 3 **304/363** passed across 25 docs (4 `CRITICAL_FAIL`, 27 `WARN`, 28 `SOFT_WARN`); Task B `r3-t-y3dtyh` **2/2** passed (2 `WARN` on unmarked Summary sentences, 1 `SOFT_WARN` on unmarked Problem clause); round 4 **35/40** passed across 14 docs (1 `CRITICAL_FAIL`, 2 `WARN`, 2 `SOFT_WARN`); round 5 **4/5** passed across 4 docs (0 `CRITICAL_FAIL`, 1 `WARN`).

### Task B (`r3-t-y3dtyh`) and Task C summary
- **Task B:** Both patch-round-2 claims (`client-cache-with-nextjs-app-router.md:17` `D1-P1` and `primitives-in-server-components.md:22` `D2-P1`) passed (`entails`) in `r3-t-y3dtyh` (PASS 4.75). The judge flagged two unmarked sentences in `client-cache-with-nextjs-app-router.md` Summary (fixed and passed in round 5 `D2-P1`) and one unmarked closing clause in `primitives-in-server-components.md` Problem (edited in patch rounds 1 and 2; see Left as reported below).
- **Task C (`research/nodejs/app-findings-judge-2026-12-19/`):** Round 1 FAIL 4.5 (17 entails, 8 overstates, 1 unsupported, 5 `not_checkable`; 0 `CRITICAL_FAIL`, 5 `WARN` all in `pnpm-dependency-build-approval.md`, 4 role-6 `SOFT_WARN` in the two NestJS docs). Patch round 1 fixed all 5 `WARN`s (`r2-patched` PASS 4.75, 1 remaining `WARN` `D2-P1`); patch round 2 fixed `D2-P1` (`r3-patched` PASS 5.0, 1/1 `entails`).

### Left as reported (2026-12-19)
- **`react/ui-libraries/primitives-in-server-components.md` (1 `WARN` after patch round 2):** `r5-patched` `D3-P1` (`## Problem`, line 22) omits `"from a Server Component"` before the unexported non-Server-Function prop restriction and compresses `"Third-party components that use … forwardRef … must run on the client"`. Stopped at the 2-patch-round cap; left for a tiny wording tweak.
- **Role-6 `SOFT_WARN`s not edited:** the 24 unedited role-6 grounding `SOFT_WARN`s from React round 3 (notably `react/core/react-compiler.md` with 4, which put `g-core-r3-2`'s `factual_grounding` at 3 despite 0 `CRITICAL_FAIL` and 0 `WARN`), plus 2 `structure` `SOFT_WARN`s (`best-practices.md` inline lab observations in Catalog; `styling-and-server-components.md` Worked example procedure), and the 4 role-6 `SOFT_WARN`s in Task C's two NestJS docs (`EntityManager.query()` not in the two saved TypeORM files, `proxyRequest` caller not saved for `proxy-request.ts`, `session.cookie` narrowed to `cookie.secure`).
- **Not checked in this run:** the 1,662 React/Next.js claims outside `analyze.mjs`'s added-claim pool (76 cite only lab READMEs; the rest matched a deep dive by the 0.6 word-overlap heuristic), and the Next.js typed docs (handled by Codex in a separate worktree).

