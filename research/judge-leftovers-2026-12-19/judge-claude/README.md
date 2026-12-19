# Phase-2 judge, Claude share: T-y3dtyh and the 21 review-round fixes (2026-12-19)

An independent `knowledge-judge` pass over text that no independent judge had checked yet. The agent that ran it (Claude Code, Claude Opus 5.5) wrote none of the judged text and edited no doc under `knowledge/`: this folder only judges and reports; other agents patch.

- **Scope A, tracker item T-y3dtyh.** Six docs whose patch-round-2 claims were first judged only by the agents that patched them, and that changed again since. Every ✅ claim added or changed since round 1 of the 2026-12-19 typed-docs judge, on the current text (HEAD `4a898a34`). "Changed since round 1" is `git diff a17138b5 HEAD` per doc: `a17138b5` is the parent of `d40100f7`, the commit that holds both patch rounds of that judge, and no commit touched these docs in between.
- **Scope B, the 21 review-round fixes.** The 14 Next.js fixes committed in `d8c9ba1f` and the 7 React and Node.js fixes committed in `f0c3b2bd`, on the current text, including the later edits of `55a0f674` and `bb25b9d3` to the same passages. Passages already in scope A are skipped: Next.js items 7 (its `navigation-and-prefetching.md` part) and 10, and React item 1.

## Method

1. **Inputs.** `scripts/excerpt.mjs` is a copy of `research/react/typed-docs-judge-2026-12-19/scripts/excerpt.mjs` with four changes, listed in its header: the output folder is an argument; saved pages are also found in `research/nodejs/app-findings-judge-2026-12-19/` (for `knowledge/nodejs/pnpm-dependency-build-approval.md`); an item may end a claim at given text (`to`) when its ✅ sits on another line, such as a row under "All rows ✅[^cachelife]."; and each claim records the commit or review item that wrote it (`change`). The specs `scripts/spec-*.json` name every passage. Each input holds the changed lines with their heading, the header rows of their table and the References entries they cite, then `evaluate-research.mjs stage1` builds `verdicts/round-1.input/`. All pages are saved pages of the 2026-12-16 runs and the 2026-12-19 Node.js app-findings run; none was fetched. `cache/` folders stay git-ignored, as in every run.
2. **Claims.** `claims.json` lists every changed ✅ claim of the passages, not a sample. Three claims have no mark of their own, so `claims.json` names the citation the judge should use: the `revalidate` row of the `cacheLife` table (cited by the table's "All rows" line), the Takeaway of `react/core/effects.md` (it restates How it works step 5) and the `revalidation.md` analogy (its behaviour is cited in the Trade-offs row shown with it). For `pnpm-dependency-build-approval.md:41` the claim runs past the mark to the end of its sentence, because review item 7 restored that conclusion.
3. **Judge.** Five fresh `knowledge-judge` subagents ran in parallel, one per input folder, each given only `INPUT`, `OUTPUT`, `SCOPE: all`, `MODEL: claude-opus-5-5` and `PROMPT_SHA: 8fdb9db` (`git hash-object frameworks/knowledge/agents/knowledge-judge/body.md`, first 7 characters). Each verdict records them in `judge`.
4. **After the judge.** `evaluate-research.mjs quotes` on every verdict: **0 missing quotes** in all five (20 quotes checked in 8 non-`entails` claims), so no verdict needed a fix. Then `evaluate-research.mjs verdict --write` on each.

## Judge runs

| Input | Scope | Docs | Claims | Verdicts | Verdict | Scores (citations / ranks / grounding / structure) | Judge tokens |
|---|---|---|---|---|---|---|---|
| `a-nextjs-1` | A | 3 | 22 | 19 entails, 1 observed, 2 overstates | PASS 4.5 | 5 / 5 / 4 / 4 | 143,826 |
| `a-nextjs-2` | A | 1 | 17 | 16 entails, 1 overstates | PASS 4.25 | 5 / 4 / 4 / 4 | 124,191 |
| `a-react` | A | 2 | 10 | 8 entails, 2 overstates | PASS 4.5 | 5 / 5 / 4 / 4 | 139,145 |
| `b-nextjs` | B | 9 | 22 | 20 entails, 1 overstates, 1 contradicted | FAIL 4.5 | 5 / 5 / 3 / 5 | 170,705 |
| `b-react` | B | 6 | 12 | 11 entails, 1 overstates | PASS 4.5 | 5 / 5 / 4 / 4 | 148,604 |
| **Total** | | **21** | **83** | **75 passed** (`entails` or `observed`) | | | **726,471** |

Claim ids are the input's: `D1-J3` is claim 3 of doc D1 in that input; `doc_line` in `claims.json` gives the line in the doc at HEAD `4a898a34`.

## Per doc

"Passed" counts `entails` and `observed`. A role-6 `SOFT_WARN` is a non-pass that does not fail a doc.

| Doc (under `knowledge/`) | Scope | Input | Passed / judged | Findings |
|---|---|---|---|---|
| `nextjs/learning-path.md` | A | `a-nextjs-1` D1 | 10 / 11 | D1-J3 WARN |
| `nextjs/rendering-and-routing/internationalize-routes.md` | A | `a-nextjs-1` D2 | 1 / 1 (observed, probe-02) | none |
| `nextjs/rendering-and-routing/navigation-and-prefetching.md` | A | `a-nextjs-1` D3 | 9 / 10 | D3-J7 SOFT_WARN; structure SOFT_WARN |
| `nextjs/data-and-caching/caching-and-revalidation-reference.md` | A | `a-nextjs-2` D1 | 16 / 17 | D1-J10 WARN; KB-17 SOFT_WARN; structure SOFT_WARN |
| `react/data-fetching/client-cache-with-nextjs-app-router.md` | A | `a-react` D1 | 1 / 2 | D1-J1 WARN |
| `react/ui-libraries/primitives-in-server-components.md` | A | `a-react` D2 | 7 / 8 | D2-J5 WARN; structure SOFT_WARN |
| `nextjs/metadata-and-assets/metadata-api-and-files.md` | B (item 1) | `b-nextjs` D1 | 3 / 3 | none |
| `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` | B (items 2, 3, 12) | `b-nextjs` D2 | 4 / 4 | none |
| `nextjs/metadata-and-assets/images-and-fonts.md` | B (item 4) | `b-nextjs` D3 | 1 / 2 | D3-J1 WARN |
| `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` | B (item 5) | `b-nextjs` D4 | 5 / 5 | none |
| `nextjs/versions-and-upgrade.md` | B (item 6) | `b-nextjs` D5 | 1 / 1 | none |
| `nextjs/best-practices.md` | B (items 7, 9) | `b-nextjs` D6 | 2 / 2 | none |
| `nextjs/build-and-deployment/proxy.md` | B (item 8) | `b-nextjs` D7 | 2 / 2 | none |
| `nextjs/data-and-caching/fetching-data-in-server-components.md` | B (item 11) | `b-nextjs` D8 | 1 / 1 | none |
| `nextjs/data-and-caching/revalidation.md` | B (item 13) | `b-nextjs` D9 | 1 / 2 | D9-J1 CRITICAL_FAIL |
| `react/ui-libraries/ui-library-families.md` | B (items 2, 7) | `b-react` D1 | 5 / 5 | structure SOFT_WARN |
| `react/core/effects.md` | B (item 3) | `b-react` D2 | 1 / 1 | none |
| `react/best-practices.md` | B (item 3) | `b-react` D3 | 1 / 1 | none |
| `react/ui-libraries/set-up-mantine-in-the-app-router.md` | B (item 4) | `b-react` D4 | 1 / 1 | none |
| `react/ui-libraries/ui-libraries-compared.md` | B (items 5, 6) | `b-react` D5 | 1 / 1 | none |
| `nodejs/pnpm-dependency-build-approval.md` | B (item 7) | `b-react` D6 | 2 / 3 | D6-J3 WARN |

Scope B items with no ✅ claim to judge, checked by reading the current text: Next.js item 12 (the `Rebuilding for each environment stage` row now points to the `deploymentId` row, which the judge saw as context; the References list of `build-outputs-and-self-hosting.md` has the across-platforms entry in place and no stray blank line), Next.js item 14 (`last-updated` of `build-and-config-reference.md` and `file-conventions-reference.md` is `2026-12-16` at HEAD, as before `d8c9ba1f`) and React item 6 (the shadcn/ui Accessibility cell of `ui-libraries-compared.md:60` reads "Not shown", like the other rows).

## Findings

Patch instructions are the verdicts' own, shortened; the full text is in each `verdicts/round-1.json`. "Predates the fix" marks a finding whose failing words were written before the change this pass was asked to judge; the changed words of that claim passed.

### CRITICAL_FAIL
- **D9-J1 · `nextjs/data-and-caching/revalidation.md:25` (Mental model, analogy).** The sticker "new edition ordered" pictures the `revalidateTag` call as starting the refetch; the `revalidateTag` reference says the call marks the data stale, "The next request for that data kicks off a revalidation", and "A revalidation is triggered by a request, not by the revalidateTag call" (cache `c1c2fcf7b227.txt` lines 291 and 305). Patch: make the next reader's request place the order; within the stale-serving window readers keep getting the old copy until the new one arrives; after the window, a reader waits for the new edition. Predates the fix: the sticker wording is from `dd0d63ff`; the window wording that review item 13 changed is entailed.

### WARN
- **D1-J3 · `nextjs/learning-path.md:21` (Scope).** "an error-message page such as blocking-route shows the whole sidebar expanded" speaks for all error-message pages; only blocking-route is saved. Patch: "while the one saved error-message page, blocking-route, shows the whole sidebar expanded" [^route-msg]. Scope A.
- **D1-J10 · `nextjs/data-and-caching/caching-and-revalidation-reference.md:72` (Catalog, `cacheLife` properties, `revalidate` row).** "if omitted, 15 minutes" drops the condition that the value is the `default` profile's, which can be redefined (cachelife page lines 121 and 158). Patch: "if omitted, the `default` profile's `revalidate` value (15 minutes unless `default` is redefined in next.config)"; check the `stale` and `expire` rows for the same wording. Scope A; the failing words predate `d40100f7`, which only added "if one is available".
- **D1-J1 · `react/data-fetching/client-cache-with-nextjs-app-router.md:17` (Summary).** "a per-component or per-request library client" is stated for every library the doc covers (React Query, SWR, RTK Query, Apollo), but its only citation, TanStack's advanced-SSR guide, describes React Query's `QueryClient`. Patch: scope the clause to React Query, or add the citations How it works step 2 uses for the other libraries. Scope A (wording from `c4373b84`).
- **D2-J5 · `react/ui-libraries/primitives-in-server-components.md:22` (Problem).** "pass a render function or a `forwardRef` child to a primitive and hit errors": the render-function half follows from the serializable-props rule; for `forwardRef` the use-client page only says third-party components that use it must run on the client, lists JSX elements as supported props and names no error for passing a child. Patch: keep the render-function case tied to the page's rule; drop the `forwardRef` half or reword it to the page's rule. Scope A. This is the clause review item 1 asked to restore, so the review's wording, not the fixer's, is what fails.
- **D3-J1 · `nextjs/metadata-and-assets/images-and-fonts.md:17` (Summary).** "the `sizes` prop decides which widths the browser can pick from": the Image page says `sizes` is used by the browser to choose from the generated `srcset` and "affects how srcset is generated"; the widths come from `deviceSizes` and `imageSizes`. Patch: say `sizes` tells the browser which width to pick and affects how `srcset` is generated. Predates the fix: the default-loader, `basePath` and `images.path` wording of review item 4 is entailed.
- **D6-J3 · `nodejs/pnpm-dependency-build-approval.md:41` (Verify).** "listing every such package in `allowBuilds` clears that failure and yields `0`" drops conditions on the pnpm page: an entry counts as reviewed when it is an explicit `true` or `false`, pnpm itself writes a placeholder for each unlisted package, and git-hosted or named-registry packages need the exact key the error shows (cache `39e04c365a7e.txt` lines 481, 493, 495, 515). Patch: "setting every such package to `true` or `false` in `allowBuilds` (replacing the placeholder pnpm wrote, and using the exact key the error shows ...)". Written by review item 7.

### SOFT_WARN
- **D3-J7 · `nextjs/rendering-and-routing/navigation-and-prefetching.md:111` (Trade-offs, Default prefetch row, Gains).** "arrive in full" and "navigate immediately" have no condition; the Linking page's Slow networks section says prefetching may not finish and the loading fallback may not appear immediately. Patch: add that condition to the Gains cell. Scope A.
- **structure · `navigation-and-prefetching.md:81` and `:92` (Worked example).** Both examples are labelled source walkthroughs, not recorded runs. Patch: add a recorded production run, or move them to How it works. Already tracked as T-rvf4k6.
- **KB-17 · `caching-and-revalidation-reference.md:207` (Lookup notes, "Error or insight").** Only the insight side has a footnote; the Rank 1 pages that call it an error are reached through another doc, and the note carries no `⚖️ open conflict` marker. Patch: give each side its own footnote and the marker, or say this doc cites only the insight side.
- **structure · `caching-and-revalidation-reference.md:211` (Lookup notes, `updateTag`).** Conflict, five lab call sites and two error messages in one paragraph. Patch: a table (call site, threw, data refreshed, message); the judge also notes that `[^next16]` (line 430) and `[^revalidate-tag]` (line 404) back the Server Action side and could be added to it.
- **structure · `primitives-in-server-components.md:17`, `:22`, `:93`.** The React Aria Components client-only finding is stated three times (Summary, Problem, How it works step 7). Patch: state it once and point to it.
- **structure · `react/ui-libraries/ui-library-families.md:107` (Trade-offs, Utility CSS, Costs).** The cell lists page features (`group-hover`, arbitrary variants, reuse strategies) without saying what each costs; every fact in it is grounded. Patch: state the cost each shows.

Recorded by the judges, not violations: the `staleTimes` page and the blocking-route page order the last two Configuration options differently; `learning-path.md` names `staleTimes` as its source for that group (`a-nextjs-1`). The `pnpm.io` page has no rank rule (tier B); the judge rated it Rank 1 for claims about pnpm (the project's own docs).

## T-y3dtyh

**Not yet closable.** In the six docs' changed claims, 44 of 49 pass, with no `CRITICAL_FAIL` but four `WARN`s: D1-J3 (`learning-path.md:21`), D1-J10 (`caching-and-revalidation-reference.md:72`), D1-J1 (`client-cache-with-nextjs-app-router.md:17`) and D2-J5 (`primitives-in-server-components.md:22`). `internationalize-routes.md` and `navigation-and-prefetching.md` have no `WARN` or `CRITICAL_FAIL` left. After those four are patched, the patched passages need one more independent judge before the item closes.

## Checks

2026-12-19, pnpm 12.21.0: `pnpm install --frozen-lockfile --prefer-offline` passed; `pnpm run verify-before-commit` passed (validator PASS with 35 warnings, none in the docs judged here; 136 of 136 scenarios, 850 of 850 steps). Nothing under `knowledge/` changed, so the validator result is the base branch's.

## Files

- `scripts/excerpt.mjs`, `scripts/spec-*.json`: build the five inputs (`node scripts/excerpt.mjs <repo> scripts/spec-<name>.json <name>`, run from this folder; the `cache/` folders of the typed-docs judge and the Node.js app-findings run must be present).
- `<input>/doc.md`, `<input>/sources.json`: the excerpt and the pages it cites; `<input>/verdicts/round-1.input/` (`claims.json`, `stage1.json`, `doc.md`, `sources.json`, `harness.json` and `probes/` where a probe is cited): what the judge read; `<input>/verdicts/round-1.json`: the verdict, with `final` written by `verdict --write`.
