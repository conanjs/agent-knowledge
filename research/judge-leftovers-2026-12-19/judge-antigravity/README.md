# Phase-2 judge report: React leftovers (commit `55a0f674`)

Independent judge check of every passage added, changed, or moved under `knowledge/react/` by commit `55a0f674` ("kb: fix the React judge leftovers (33 items, Codex)"). The 8 items that `research/judge-leftovers-2026-12-19/react-codex/README.md` left unchanged were not re-judged, per scope ("the changed passages only").

## Method

- **Judge prompt:** `frameworks/knowledge/agents/knowledge-judge/body.md` verbatim (`prompt_sha`: `8fdb9db`, `git hash-object`).
- **Judge model & isolation:** one fresh `knowledge-judge` subagent per group (`judge.model`: `gemini (Antigravity)`, `SCOPE: all`), reading only inside its `verdicts/round-1.input/` folder and using the existing git-ignored `cache/` pages under `research/react/typed-docs-judge-2026-12-19/` (no web fetches, no edits to `knowledge/`).
- **Excerpt inputs:** built in the same shape as `research/react/typed-docs-judge-2026-12-19/scripts/excerpt.mjs` and processed with `evaluate-research.mjs stage1 <group> 1`, keeping changed/moved lines, surrounding table headers, headings, and cited References entries. All cited HTTP URLs were saved (100% tier A, 0 missing pages).
- **Post-checks:** `evaluate-research.mjs quotes` (**0 missing quotes** across all 5 verdicts) and `evaluate-research.mjs verdict --write` on every verdict.

## Group verdicts

| Group | Docs | Claims judged | `entails` | `overstates` | `not_checkable` | Scores (C/R/G/D) | Judge verdict | Final verdict | Quotes check |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `g-best-practices` | 1 | 6 | 2 | 0 | 4 | 5/5/5/5 (5.0) | `PASS` | `INCONCLUSIVE` (2/6 checkable, 33% < 70%) | 0 found, 0 missing |
| `g-core-1` | 4 | 7 | 7 | 0 | 0 | 5/5/5/5 (5.0) | `PASS` | `PASS` (7/7 checkable, 100%) | 0 found, 0 missing |
| `g-core-2` | 3 | 8 | 7 | 1 | 0 | 5/5/4/5 (4.75) | `PASS` | `PASS` (8/8 checkable, 100%) | 1 found, 0 missing |
| `g-data-fetching` | 3 | 5 | 4 | 1 | 0 | 5/5/4/5 (4.75) | `PASS` | `PASS` (5/5 checkable, 100%) | 1 found, 0 missing |
| `g-ui-libraries` | 2 | 8 | 6 | 0 | 2 | 5/5/5/5 (5.0) | `PASS` | `PASS` (6/8 checkable, 75%) | 0 found, 0 missing |

**Totals:** 13 docs, **34 claims judged** — **26 `entails`**, **2 `overstates`**, **6 `not_checkable`** (moved local lab observations citing `[^lab-gaps]` or `[^lab]`), **0 `unsupported`**, **0 `contradicted`**, **0 `no_cache`**. Violations: **0 `CRITICAL_FAIL`**, **2 `WARN`**, **1 `SOFT_WARN`**.

## Per doc

| Doc | Group | Claims judged | Passed (`entails`) | `not_checkable` | Findings |
|---|---|---:|---:|---:|---|
| `knowledge/react/best-practices.md` | `g-best-practices` | 6 | 2 | 4 | 1 `SOFT_WARN` (`citation`, References) |
| `knowledge/react/core/custom-hooks.md` | `g-core-1` | 2 | 2 | 0 | none |
| `knowledge/react/core/effects.md` | `g-core-1` | 2 | 2 | 0 | none |
| `knowledge/react/core/refs-and-dom-access.md` | `g-core-1` | 2 | 2 | 0 | none |
| `knowledge/react/core/render-commit-and-state.md` | `g-core-1` | 1 | 1 | 0 | none |
| `knowledge/react/core/react-19-apis-and-rules.md` | `g-core-2` | 2 | 1 | 0 | `D1-P1` `WARN` (`overstates`) |
| `knowledge/react/core/react-compiler.md` | `g-core-2` | 4 | 4 | 0 | none |
| `knowledge/react/core/suspense-transitions-and-actions.md` | `g-core-2` | 2 | 2 | 0 | none |
| `knowledge/react/data-fetching/client-cache-model.md` | `g-data-fetching` | 2 | 2 | 0 | none |
| `knowledge/react/data-fetching/libraries-compared.md` | `g-data-fetching` | 1 | 0 | 0 | `D2-P1` `WARN` (`overstates`) |
| `knowledge/react/data-fetching/prefetch-and-hydrate-tanstack-query.md` | `g-data-fetching` | 2 | 2 | 0 | none |
| `knowledge/react/ui-libraries/primitives-in-server-components.md` | `g-ui-libraries` | 1 | 1 | 0 | none |
| `knowledge/react/ui-libraries/styling-and-server-components.md` | `g-ui-libraries` | 7 | 5 | 2 | none |

Note on `g-best-practices`: `D1-P1`–`D1-P4` are the four `[^lab-gaps]` observations moved from Catalog (`RB-42`, `RB-46`, `RB-51`, `RB-52`) into Lookup notes; they are local artifacts (`not_checkable`), which drops the group's checkable share to 2/6 (33%) and turns the judge's `PASS` into `INCONCLUSIVE`. Both source-backed Lookup notes (`D1-P5`, `D1-P6`) passed (`entails`), and the judge confirmed the Catalog structure fix.

Note on `g-ui-libraries`: `D2-P2` and `D2-P3` are the moved `[^lab]` worked-example claims (`not_checkable`, local artifact). All 6 source-backed claims (`D1-P1`, `D2-P1`, `D2-P4`–`D2-P7`) passed (`entails`), and the judge confirmed both moved sections (`### Source walkthrough: Material UI integration` under `## How it works`, and the recorded lab run under `## Worked example`) fit their Diátaxis roles.

Note on `g-data-fetching`: `D1-P1` covers the extra changed line `knowledge/react/data-fetching/client-cache-model.md:47` (How it works, step 5, not listed separately in `react-codex/README.md`), which passed (`entails`).

## Findings (`CRITICAL_FAIL`, `WARN`, `SOFT_WARN`)

No `CRITICAL_FAIL` findings.

1. **`WARN` — `g-core-2` · `D1-P1` · `knowledge/react/core/react-19-apis-and-rules.md:89`** (rule: `grounding`, verdict: `overstates`, mapped role 5)
   - Claim: ``**`use` is the exception to "never in a condition".** It may be called conditionally ✅[^D1-blog-19]``
   - Problem: calling `use` "the exception to 'never in a condition'" implies `use` is the sole exception, and drops the immediately preceding qualifier that `use` can only be called in render. (In `g-core-2`, the judge mapped `## [D1] Lookup notes` to role 5, giving `WARN` rather than role-6 `SOFT_WARN`; the finding is recorded here as written in the verdict.)
   - Verdict patch instruction: Rewrite the lead-in and claim for `D1-P1` so it does not assert `use` is the sole exception to "never in a condition" and retains the render-only qualifier supported by `[^blog-19]` (`https://react.dev/blog/2024/12/05/react-19`): e.g., ``**`use` can be called conditionally in render, unlike Hooks.** It can only be called in render, similar to Hooks, and unlike Hooks it may be called conditionally ✅[^blog-19], and it is listed under APIs, not Hooks ✅[^ref-index].``

2. **`WARN` — `g-data-fetching` · `D2-P1` · `knowledge/react/data-fetching/libraries-compared.md:147`** (rule: `grounding`, verdict: `overstates`, mapped role 5)
   - Claim: ``- **RTK Query: a list and its items.** A mutation that invalidates `{ type: 'Post', id: 1 }` does not invalidate a query that provides only `'Post'`; a mutation invalidating `'Post'` without an ID still refetches that query. If mutations invalidate single items by ID, a list query that should refetch when any item changes has to provide a tag for each item, or a tag with an ID such as `'LIST'` that mutations also invalidate ✅[^D2-rtk-refetching]``
   - Problem: states "a mutation invalidating `'Post'` without an ID still refetches that query" without the active-subscription condition stated earlier on the same saved page (which says invalidation refetches only if components are still using that data, or removes the data from the cache otherwise). (In `g-data-fetching`, the judge mapped `## [D2] Lookup notes` to role 5, giving `WARN` rather than role-6 `SOFT_WARN`; the finding is recorded here as written in the verdict.)
   - Verdict patch instruction: Qualify the second clause of the RTK Query bullet to state that a mutation invalidating `'Post'` without an ID still invalidates that query, refetching it if there is an active subscription (or removing it from the cache otherwise), citing `[^rtk-refetching]` (lines 133 and 955).

3. **`SOFT_WARN` — `g-best-practices` · (References violation, no claim id) · `knowledge/react/best-practices.md:220`** (rule: `citation`)
   - Evidence: the `[^tkdodo-practical]` References entry names `"Dominik Dorfmeister (TkDodo)"`, but `cache/82307b318792.txt` only identifies `"TkDodo's blog"` and does not contain `"Dominik"` or `"Dorfmeister"` (nor identify the author as a maintainer).
   - Verdict patch instruction: In the `[^tkdodo-practical]` entry, change `"Dominik Dorfmeister (TkDodo)"` to `"TkDodo's blog"` to match `cache/82307b318792.txt`, or cite a saved source that names Dominik Dorfmeister.

## Files

Each group directory under `research/judge-leftovers-2026-12-19/judge-antigravity/` holds `doc.md`, `sources.json`, `verdicts/round-1.input/` (`claims.json`, `doc.md`, `sources.json`, `stage1.json`; `cache/` is git-ignored), and `verdicts/round-1.json`.
