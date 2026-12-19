# Re-judge of the phase-3 patches (commit `fdeb9fbd`), Claude, 2026-12-19

An independent `knowledge-judge` pass over every claim that commit `fdeb9fbd` ("kb: phase-3 patches for the phase-2 judge findings (Codex)") added or changed under `knowledge/`, and an answer, per finding, on whether the patch resolves the findings of `../judge-claude/README.md` and `../judge-antigravity/README.md`. The agent that ran it (Claude Code, Claude Opus 5.5) wrote none of the judged text and edited no doc under `knowledge/`.

## Method

1. **Inputs.** `scripts/excerpt.mjs` is `../judge-claude/scripts/excerpt.mjs` with only its header comment changed. `scripts/spec-r-*.json` name every passage: each claim `fdeb9fbd` wrote, the unchanged words on a line it rewrote (`change` says which), and context lines a pointer claim needs (the `revalidateTag(tag, 'max')` Trade-offs row; How it works step 3, Worked example step 3 and the wrapper Trade-offs row of `primitives-in-server-components.md`; the five lab rows of the `updateTag` table). The saved pages are the same cache files `../phase3-codex/README.md` names (for example `c1c2fcf7b227.txt` for `revalidateTag`, `ecbe425e41ee.txt` for `cacheLife`, `39e04c365a7e.txt` for pnpm); none was fetched. `cache/` folders stay git-ignored.
2. **Claims.** 26 claims in 4 inputs, every changed claim, not a sample. Five have no ✅ of their own; `claims.json` says where their citation sits (the `cacheLife` "All rows" line, the analogy's cited rows, the step-3 pointers, the pnpm statement about what the page does not say).
3. **Judge.** Four fresh `knowledge-judge` subagents in parallel, one per input, each given only `INPUT`, `OUTPUT`, `SCOPE: all`, `MODEL: claude-opus-5-5` and `PROMPT_SHA: 8fdb9db` (first 7 characters of `git hash-object frameworks/knowledge/agents/knowledge-judge/body.md`; the installed agent's body matches that file, apart from the blank line after its front matter). Each verdict records them in `judge`.
4. **After the judge.** `evaluate-research.mjs quotes` on every verdict: **0 missing quotes** in all four. Then `evaluate-research.mjs verdict --write` on each; no verdict needed a fix.

## Judge runs

| Input | Docs | Claims | Verdicts | Judge verdict | Final | Scores (citations / ranks / grounding / structure) | Judge tokens |
|---|---|---|---|---|---|---|---|
| `r-nextjs-1` | 4 | 4 | 4 entails | PASS 5.00 | PASS (4/4 checkable) | 5 / 5 / 5 / 5 | 122,759 |
| `r-nextjs-2` | 1 | 8 | 7 entails, 1 not_checkable (lab) | FAIL 4.25 | FAIL (7/8) | 5 / 3 / 5 / 4 | 121,986 |
| `r-react-1` | 2 | 5 | 5 entails | PASS 4.75 | PASS (5/5) | 5 / 5 / 5 / 4 | 131,343 |
| `r-react-2` | 5 | 9 | 8 entails, 1 unsupported | FAIL 3.75 | FAIL (9/9) | 5 / 3 / 3 / 4 | 130,807 |
| **Total** | **12** | **26** | **24 entails**, 1 unsupported, 1 not_checkable | | | | **506,895** |

Claim ids are the input's (`D5-J1` is claim 1 of doc D5 in that input); `doc_line` in `claims.json` is the line at HEAD `fdeb9fbd`.

## Per doc

| Doc (under `knowledge/`) | Input | Claims passed / judged | Findings |
|---|---|---|---|
| `nextjs/learning-path.md` | `r-nextjs-1` D1 | 1 / 1 | none |
| `nextjs/rendering-and-routing/navigation-and-prefetching.md` | `r-nextjs-1` D2 | 1 / 1 | none |
| `nextjs/data-and-caching/revalidation.md` | `r-nextjs-1` D3 | 1 / 1 | none |
| `nextjs/metadata-and-assets/images-and-fonts.md` | `r-nextjs-1` D4 | 1 / 1 | none |
| `nextjs/data-and-caching/caching-and-revalidation-reference.md` | `r-nextjs-2` D1 | 7 / 7 checkable (+1 lab, not_checkable) | KB-17 CRITICAL_FAIL (`updateTag` conflict), KB-17 WARN (`Error or insight`), structure WARN (lab table); all three rest on a role mapping, see below |
| `react/data-fetching/client-cache-with-nextjs-app-router.md` | `r-react-1` D1 | 1 / 1 | none |
| `react/ui-libraries/primitives-in-server-components.md` | `r-react-1` D2 | 4 / 4 | 2 structure SOFT_WARNs (Summary, Problem) |
| `react/core/react-19-apis-and-rules.md` | `r-react-2` D1 | 1 / 1 | none |
| `react/data-fetching/libraries-compared.md` | `r-react-2` D2 | 2 / 2 | none |
| `react/best-practices.md` | `r-react-2` D3 | 1 / 1 (claim and changed byline both match the page) | KB-15 CRITICAL_FAIL on the unchanged claim, a role mapping, see below |
| `react/ui-libraries/ui-library-families.md` | `r-react-2` D4 | 1 / 1 | none |
| `nodejs/pnpm-dependency-build-approval.md` | `r-react-2` D5 | 3 / 4 | D5-J1 CRITICAL_FAIL; structure SOFT_WARN |

`nextjs/rendering-and-routing/internationalize-routes.md` (T-y3dtyh) was not changed by `fdeb9fbd` and had no finding in the earlier pass; it was not re-judged.

## Earlier findings: resolved or not

| Earlier finding | Doc:line | Resolved? | Evidence in this pass |
|---|---|---|---|
| D9-J1 CRITICAL_FAIL (Claude) | `nextjs/data-and-caching/revalidation.md:25` | **Yes** | `r-nextjs-1` D3-J1 entails: the next request, not the call, triggers the refetch (`revalidateTag` page, Revalidation Behavior) |
| D1-J3 WARN (Claude) | `nextjs/learning-path.md:21` | **Yes** | `r-nextjs-1` D1-J1 entails; blocking-route is the only saved error-message page |
| D1-J10 WARN (Claude) | `nextjs/data-and-caching/caching-and-revalidation-reference.md:71–73` | **Yes** | `r-nextjs-2` D1-J1–J3 entail, including `staleTimes.static` and a redefined `default` (cacheLife lines 155–170, 268) |
| D1-J1 WARN (Claude) | `react/data-fetching/client-cache-with-nextjs-app-router.md:17` | **Yes** | `r-react-1` D1-J1 entails (scoped to React Query and `QueryClient`) |
| D2-J5 WARN (Claude) | `react/ui-libraries/primitives-in-server-components.md:22` | **Yes** | `r-react-1` D2-J3 entails; the `forwardRef` half is gone |
| D3-J1 WARN (Claude) | `nextjs/metadata-and-assets/images-and-fonts.md:17` | **Yes** | `r-nextjs-1` D4-J1 entails (both roles of `sizes`) |
| D6-J3 WARN (Claude) | `nodejs/pnpm-dependency-build-approval.md:41` | **Yes** | `r-react-2` D5-J4 entails; but the companion Steps 2 rewrite introduced D5-J1 (below) |
| D3-J7 SOFT_WARN (Claude) | `nextjs/rendering-and-routing/navigation-and-prefetching.md:111` | **Yes** | `r-nextjs-1` D2-J1 entails, the page's "may" kept |
| KB-17 SOFT_WARN (Claude) | `caching-and-revalidation-reference.md:207` | **Yes, as instructed** (the bullet now says it cites only the insight side) | D1-J4 entails; the judge adds a KB-17 WARN that holds only with Lookup notes in role 5 |
| `updateTag` structure SOFT_WARN (Claude) | `caching-and-revalidation-reference.md:211–223` | **Yes, as instructed** (table; `[^next16]` and `[^revalidate-tag]` added) | D1-J6 entails; the judge raises KB-17 CRITICAL_FAIL and a structure WARN that hold only with Lookup notes in role 5 |
| Structure SOFT_WARN (Claude), React Aria stated three times | `primitives-in-server-components.md:17, 22, 93` | **Yes** (stated once now) | D2-J1, D2-J2, D2-J4 entail; two new SOFT_WARNs on the pointer wording |
| Structure SOFT_WARN (Claude), Utility CSS Costs | `react/ui-libraries/ui-library-families.md:107` | **Yes** | `r-react-2` D4-J1 entails, no structure finding |
| Structure SOFT_WARN (Claude), source walkthroughs | `navigation-and-prefetching.md:81, 92` | **Not in scope** (not patched; tracked as T-rvf4k6) | — |
| D1-P1 WARN (Antigravity) | `react/core/react-19-apis-and-rules.md:89` | **Yes** | `r-react-2` D1-J1 entails (react-19 post line 429) |
| D2-P1 WARN (Antigravity) | `react/data-fetching/libraries-compared.md:147` | **Yes** | `r-react-2` D2-J1 and D2-J2 entail (active subscription or removal, lines 95–133, 955) |
| `[^tkdodo-practical]` SOFT_WARN (Antigravity) | `react/best-practices.md:220` | **Yes** | the judge read "TkDodo's blog", Nov 16 2020, last update 2023-10-21 on the saved page |

## New findings

### CRITICAL_FAIL
- **`r-react-2` D5-J1 · `nodejs/pnpm-dependency-build-approval.md:30` (Steps, step 2).** "otherwise create it at the project root" is not on the only cited page (`39e04c365a7e.txt`): it never says where `pnpm-workspace.yaml` lives or that a newly created one is read. The rest of the step is supported (`allowBuilds` is a map in `pnpm-workspace.yaml`, lines 479–485; copy a quoted key from the error, line 505). Written by `fdeb9fbd`. Patch: keep the supported part with its ✅ ("add an `allowBuilds` map to `pnpm-workspace.yaml` with the package keys from the error; if the error shows a quoted key, copy it as is ✅[^pnpm-build]"); for the file location cite a saved pnpm page that states it (for example `pnpm.io/pnpm-workspace_yaml`, after saving it) or mark that clause ⚠️.
- **`r-nextjs-2` KB-17 · `nextjs/data-and-caching/caching-and-revalidation-reference.md:211` (Lookup notes, `updateTag`).** The judge mapped Lookup notes to role 5, so the open conflict between Rank 1 pages sits outside the pitfalls role. Patch (judge's): move the conflict, lab conditions, table and "Not run" list to a role-6 section and keep in Lookup notes only what all four pages agree on (call `updateTag` from a Server Action; in Route Handlers use `revalidateTag` with a profile ✅[^migrating][^revalidate-tag]). The judge notes the doc passes if Lookup notes is role 6.
- **`r-react-2` KB-15 · `react/best-practices.md:150` (Lookup notes).** A Rank 6 source (`[^tkdodo-practical]`) carries a ✅ in a section the judge mapped to role 5. The claim's text is unchanged since `55a0f674`; `fdeb9fbd` changed only its References byline, which passes. Patch (judge's): move the bullet to a role-6 section, or re-cite it to a Rank 1–4 source such as TanStack Query's Query Keys guide (fetch and save it first).

**Coordinator note on the two Lookup-notes findings.** The schema maps `## Lookup notes` to the pitfalls role (role 6, Ranks 1–6): `frameworks/knowledge/schemas/_system.md:121`, and KB-17 (line 86) names Lookup notes among the pitfalls sections where an open conflict belongs. The earlier passes mapped the same sections to role 6 (`../judge-claude/a-nextjs-2`, `../judge-antigravity/g-best-practices`). The judge reads only its input, which does not carry the schema, so it mapped by content. Under the schema's mapping, both CRITICAL_FAILs and both `r-nextjs-2` WARNs fall away and `r-nextjs-2` passes. Neither the conflict's placement nor the TkDodo claim was written by `fdeb9fbd`. Recommendation: no doc change for these four; give the judge the schema's heading-to-role map for typed docs (prompt or input), then re-run `r-nextjs-2` and `r-react-2`.

### WARN
- **`r-nextjs-2` KB-17 · `caching-and-revalidation-reference.md:207` (Lookup notes, "Error or insight").** With Lookup notes in role 5, one side of a same-rank conflict governs a role-5 line and the other side is not cited here. Patch (judge's): cite the error-message pages and record the pair as a ⚖️ open conflict in role 6, or drop the conflict remark. Depends on the role mapping (note above).
- **`r-nextjs-2` structure · `caching-and-revalidation-reference.md:213–221` (Lookup notes, lab table).** Lab observations marked ✅[^lab] in a section mapped to role 5. Patch: move them with the conflict to role 6. Depends on the role mapping.

### SOFT_WARN
- **`r-react-1` structure · `react/ui-libraries/primitives-in-server-components.md:22` (Problem).** "needs the client wrapper described in How it works, step 3": the judge saw step 3 say only "Build-time error" and left open whether its unshown text describes the wrapper. Checked in the full doc: step 3 (lines 70–79) has no React Aria wrapper; it is in Worked example step 3 (line 108) and the Trade-offs row. Patch: point to "Worked example, step 3", or the judge's wording: "cannot be imported from a Server Component file, because its entry files import `client-only` (How it works, step 3), so it needs a `'use client'` wrapper file (Worked example, step 3) ✅[^rac-index][^rac-button-entry]".
- **`r-react-1` structure · `primitives-in-server-components.md:17` (Summary).** "takes a different approach (How it works, step 3)" tells a Summary reader nothing. Patch (judge's): "React Aria Components 1.23.0 has no `'use client'` but imports `client-only` in its root entry and `dist/exports/Button.mjs`, which per the files' own comment causes a build-time error when imported from a React Server Component in a framework like Next.js ✅[^rac-index][^rac-button-entry] (How it works, step 3)".
- **`r-react-2` structure · `nodejs/pnpm-dependency-build-approval.md:30` (Steps, step 2).** The step mixes the action with commentary on the source ("The saved Build Settings page says …", "It does not specify …"). Patch: state the action and its condition; move the commentary into a short caveat after the step.

Not judge findings, seen while building the inputs: `primitives-in-server-components.md` References still list "Summary, Problem, How it works 3 and 7" for `[^rac-index]` and "Summary" for `[^rac-button-entry]`, sections that no longer cite them. Codex's three out-of-scope observations (`react/best-practices.md:44`, `react/data-fetching/libraries-compared.md:187`, `navigation-and-prefetching.md:81, 92`) were not judged here; `libraries-compared.md:187` still names "Dominik Dorfmeister (TanStack Query maintainer)" for the same TkDodo page whose byline was corrected in `best-practices.md`.

## T-y3dtyh

**The closing condition is met for the four WARNs; one decision is left before closing.** D1-J3 (`learning-path.md:21`), D1-J10 (`caching-and-revalidation-reference.md:71–73`), D1-J1 (`client-cache-with-nextjs-app-router.md:17`) and D2-J5 (`primitives-in-server-components.md:22`) are patched, and this independent judge passes every patched passage (`entails`). Per doc: `learning-path.md`, `navigation-and-prefetching.md` (`r-nextjs-1`, PASS), `client-cache-with-nextjs-app-router.md` and `primitives-in-server-components.md` (`r-react-1`, PASS, two non-failing SOFT_WARNs) pass; `internationalize-routes.md` is unchanged with no finding. `caching-and-revalidation-reference.md` (`r-nextjs-2`) has a FAIL verdict only through the KB-17 CRITICAL_FAIL on the `updateTag` conflict, which holds only if Lookup notes is role 5, against the schema. If V accepts the schema's mapping (role 6), T-y3dtyh can close; if not, the `updateTag` bullet moves to a pitfalls section first.

## Checks

2026-12-19, Node.js 24.22.1, pnpm 12.21.0: `pnpm install --frozen-lockfile --prefer-offline` passed; `pnpm run verify-before-commit` passed (validator PASS with 35 warnings, none in the 12 docs; 140 of 140 scenarios, 883 of 883 steps). Nothing under `knowledge/` changed.

## Files

- `scripts/excerpt.mjs`, `scripts/spec-r-*.json`: build the inputs (`node scripts/excerpt.mjs <repo> scripts/spec-<name>.json <name>`, run from this folder; the typed-docs-judge and Node.js app-findings `cache/` folders must be present).
- `<input>/doc.md`, `<input>/sources.json`, `<input>/verdicts/round-1.input/` (`claims.json`, `stage1.json`, `doc.md`, `sources.json`): what the judge read; `<input>/verdicts/round-1.json`: the verdict, with `final` written by `verdict --write`.
