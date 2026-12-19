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

