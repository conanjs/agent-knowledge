# Independent browser-round judgment of 4eebadb0

Date: 2026-12-19. Worktree: `D:/Company/agent-knowledge/.claude/worktrees/codex-judge-browser`. Branch: `codex/judge-browser-round-2026-12-19`. Reviewed HEAD: `4eebadb09809fa601199e6bfc23ce7ee3962dfb4`.

Judge model label: `gpt-6.1-sol (Codex)`, as requested. Judge instructions: `frameworks/knowledge/agents/knowledge-judge/body.md`, Git blob `fa08caefed94e125b0fec0473979d8e6c2175633`, `prompt_sha: fa08cae`.

## Result and scope

Accept the changed document claims. No CRITICAL_FAIL or WARN findings, no document grounding violations, and no invalid probes found. Two SOFT_WARN findings concern runtime maintenance and scenario coverage, listed below.

This is a change-scoped judgment, not a fresh judgment of every unchanged claim in five documents. The judge instructions explicitly require `verdict`, `overall_score`, and `rubric_scores` to be null for a heading-list scope, with the other out-of-scope step fields empty. The JSON verdicts follow that requirement; `evaluate-research verdict --write` therefore retains a null formal verdict. “Accept” below is the review recommendation for the requested changes. To supply the requested scores without misrepresenting those formal verdicts, the table separately gives advisory scores for the reviewed changes.

| Document | Recommendation | Entails | Observed | Not checkable | Total | Advisory scores |
|---|---|---:|---:|---:|---:|---|
| [navigation-and-prefetching](navigation-and-prefetching/verdicts/round-1.verdict.json) | Accept changes | 1 | 13 | 2 | 16 | 5 / 5 / 5 / 5 |
| [client-cache-and-request-time-data](client-cache-and-request-time-data/verdicts/round-1.verdict.json) | Accept changes | 1 | 5 | 1 | 7 | 5 / 5 / 5 / 5 |
| [client-cache-with-nextjs-app-router](client-cache-with-nextjs-app-router/verdicts/round-1.verdict.json) | Accept changes | 0 | 14 | 1 | 15 | 5 / 5 / 5 / 5 |
| [rtk-query-with-nextjs-app-router](rtk-query-with-nextjs-app-router/verdicts/round-1.verdict.json) | Accept changes | 1 | 6 | 1 | 8 | 5 / 5 / 5 / 5 |
| [styling-and-server-components](styling-and-server-components/verdicts/round-1.verdict.json) | Accept changes | 0 | 4 | 1 | 5 | 5 / 5 / 5 / 5 |
| Total | | 3 | 42 | 6 | 51 | |

Score order: citation integrity, source-rank compliance, factual grounding, section-role discipline. Each score is out of 5; their mean is 5.00 for each reviewed scope. Formal scores remain null. All other claim-verdict counts are zero. “Observed” means the recorded probe measures the stated result; “entails” means saved official text supports it; “not checkable” is the prompt's category for local non-probe bookkeeping, principally Verification status counts. Those counts were nevertheless checked mechanically and match: 79, 107, 64, 79, and 81 respectively.

The 51 entries group complete changed prose lines and table rows, retaining every clause and citation as context. Changed output blocks are checked with their run descriptions rather than counted a second time. All 31 changed output lines match recorded stdout literally: navigation 19 + client cache 2 + TanStack 4 + RTK Query 6 = 31. The styling change adds a table observation rather than a new output block.

## Method and inputs

Read `git show 4eebadb0`, the judge body, the browser run record, and the earlier `judge-codex-t5/build-input.mjs` to reproduce the input construction. No earlier semantic verdict was used as evidence. `build-input.mjs` creates one folder per document, with the requested `verdicts/round-1.input/` containing:

- `doc.md`, the full document, with fixed `claims.json` selecting the requested changed prose, rows, applicability entry, Verification status and probe References entries;
- `sources.json`, the cited saved pages in `cache/`, and generated `stage1.json`;
- every probe cited by the document, and `harness.json` combining the relevant recorded browser and earlier probe results while preserving image identifiers;
- the original browser round-1 and round-2 harness records, browser tagged-block document, run README and consistency results under `local/`.

The full document provides context only; the fixed claims list is exhaustive for the requested changed prose and rows, not a random sample. Each requested source passage was searched and read in the materialized input, including later matches and exceptions. No web fetching was used for document judgment. Stage 1 maps all external References URLs: 12 navigation, 9 client cache, 8 TanStack, 8 RTK Query, 13 styling; all are tier A. Extra inline loopback test addresses are not external source citations. `source-map.json` retains the Stage 1 provenance classification; the partial verdict's `sources` field remains empty as the prompt requires. Probe evidence has local rank.

Read every included cited probe in full before accepting a status: browser probes 21–25, earlier React probes 02, 03 and 05, and Next.js probe 17. Examined process execution, waits, exception handling, request counting, DOM measurements, version logging, final measured result and harness expectation. The `.js` code is not treated as an executed browser test on this judge's machine. Docker was not run.

`write-verdicts.mjs` materializes the manually read decisions and runs both required evaluator commands for every verdict. It does not infer semantic truth from a passing status. `check.mjs` independently verifies file and tagged-block hashes, result consistency, quoted output, mark counts and runtime flags, then runs the direct validator and whitespace check.

## Document review details

- **Navigation, `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md:62`, `:81`, `:105`, `:112`, `:125`, `:156`, `:157`: accepted.** Probe-21 measures request headers and response text, installs the MutationObserver before the Dashboard click, and reads the counter and window marker. It also measures slot contents before navigation, after navigation and after reload. A response-text failure becomes empty text; this cannot manufacture the required positive loading-state match. All quoted output matches. The layouts, linking, Link and parallel-route saved pages support the separately attributed documentation statements.
- **Dynamic route discrepancy, navigation `:125`: accepted with its stated limit.** Probe-22 records two on-load requests, and its complete request-kind output identifies both as prefetches, including the route-tree request. A later request precedes the displayed page. It does not record the response contents. The row correctly preserves the official “prefetching is skipped” guidance and separately records the version-specific request observation, explicitly saying response contents were not recorded. A route-tree request alone does not establish that dynamic page data was prefetched. No unsupported resolution of the discrepancy is claimed, and the official source still governs the core explanation.
- **Client cache, `knowledge/nextjs/rendering-and-routing/client-cache-and-request-time-data.md:119`, `:128`, `:129`, `:131`, `:172`: accepted.** Probe-22 really builds both configurations, uses separate browser contexts and records server-render counters and request deltas for both Link visits and browser back. The official staleTimes and Next.js 15 pages support the defaults, back/forward and loading-boundary statements; the doc clearly separates untested loading.js, scroll restoration and elapsed-30-second behavior from the observations.
- **TanStack, `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md:64`, `:75`, `:88`, `:90`, `:92`, `:132`: accepted.** Both stand-ins are stated plainly: Date.now is advanced by 90 seconds and then reset; tab bringToFront produces no visibilitychange, so the probe dispatches a bubbling event on document. The doc expressly excludes a real tab switch and real 60-second wait. The output label “refocus 90 s later” is quoted output immediately explained by that disclosure, not represented as unaided browser observation.
- **TanStack hydration observation, same doc `:64` and `:90`: accepted.** Probe-23's page creates a QueryClient, loads posts, and returns dehydrated state through HydrationBoundary. After the Server Function and revalidatePath, actual DOM measurements show server count 13 and client list length 13, with one server API GET and zero browser API GETs. This supports the specific page observation and narrowing of the earlier separation claim. It does not assert that revalidatePath directly invalidates arbitrary library caches. The wait helpers catch some timeouts, but the final measured counts still determine the required stdout; those catches cannot fabricate a passing result. Earlier probe-02 is accurately retained as the run without a browser.
- **RTK Query, `knowledge/react/data-fetching/rtk-query-with-nextjs-app-router.md:92`, `:96`, `:109`, `:110`, `:112`, `:154`: accepted.** Probe-24 uses real hooks and react-redux, a persistent root-layout Provider, API request counters and both away/back sequences. Tag invalidation changes the hook list; the Server Function changes server output. The original-route check is correctly quoted as the guide's recommendation, while the observations show which list changes. The absence of a return-navigation refetch is scoped to this hook called without options. Earlier probe-03 has a valid, different Node subscription setup and is not passed off as a browser run.
- **Styling, `knowledge/react/ui-libraries/styling-and-server-components.md:132`, `:134`, `:182`: accepted.** Probe-25 builds the two wrapped-link Server Component pages, clicks each anchor, reads the resulting URL and text, retains the window marker, and records all requests after setup. Both clicks show zero requests and no full load. Earlier probe-05 actually builds each direct failure and the wrapped success, rather than printing predetermined build results. The historical Edge run remains local evidence, and the new Chromium observation independently supports the added click claim.

## Combined harness record

Acceptable evidence for the observations, as a disclosed combination of runs, not as a second execution of all five probes.

| Probe | SHA-256 prefix of current file | Compared with round 1 |
|---|---|---|
| probe-21 | `b7cbeb738d06` | Code hash, status, stdout and duration changed; the new result passes |
| probe-22 | `263946633fa3` | Only `line`: 181 → 180 |
| probe-23 | `97e3222fd533` | Only `line`: 276 → 275 |
| probe-24 | `8a29ae52a3ab` | Only `line`: 448 → 447 |
| probe-25 | `439716e9445d` | Only `line`: 614 → 613 |

Every current file matches both the tagged block and its round-2 block_sha. Both runtime image identifiers, limits and sandbox strings are identical between records. The four retained results preserve their code hashes, expectations, statuses, exit codes, stdout, stderr, durations and run counts; only extracted document-line positions changed. Each passing stdout contains its full expectation. Versions printed by the probes match the documents. Probe-21's old failed observation is still preserved in the round-1 record; it was not silently rewritten. The README expressly explains the fix and the single rerun. These checks establish internal consistency and code/result association, not an independent attestation of the removed scratch run or a new container execution.

## Findings

1. **SOFT_WARN — `frameworks/knowledge/tools/run-code-harness/images/reactbrowser1.Dockerfile:11` and `:12`: rebuilds are not fully reproducible.** The direct added package versions are exact, including react-redux 9.3.1, but the parent is a mutable image tag and the install has no supplied lockfile. A later rebuild can resolve a different dependency graph under the same runtime tag. The parent browser image also uses an undigested Node tag and live Debian packages. Recorded image identifiers and printed versions make this run usable, and design section 3.6 already discloses the inherited limitation. Suggested maintenance: pin the parent image digest and retain a dependency lock or resolved package inventory when reproducible rebuilds become required. This is not a mismatch in the recorded run.
2. **SOFT_WARN — `frameworks/knowledge/tools/run-code-harness/tests/run-code-harness.feature:62`: the exact Docker-argument scenario does not include reactbrowser1.** The new row at line 60 checks its image and timeout in the general app-runtime scenario. The exact-argument outline's examples at lines 75–78 cover browser1 and node24 only, so a future reactbrowser1-specific flag regression would not be caught by that outline. Suggested addition: reactbrowser1 examples for verify and syntax-only, with its 2 GB memory, 1024-process and 1 GB temporary-filesystem limits. Current runtime flags and limits were compared directly and are equal to browser1; no current isolation defect was found.

No additional document findings. No CRITICAL_FAIL or WARN findings.

## Runtime review

- `reactbrowser1.Dockerfile:11–17` inherits browser1's `/opt/kb` working directory, module link, browser path and app stack. The added direct packages are exact: TanStack React Query 5.108.9, Redux Toolkit 2.16.0, react-redux 9.3.1, Material UI and its Next.js adapter 9.6.0, Emotion React/cache 11.14.0 and styled 11.14.1, Mantine core/hooks 9.9.1. They match the doc References and probe versions; react-redux is explicitly identified as new rather than falsely claimed to have been in reactlibs1. Some auxiliary package versions are supplied by the image definition rather than individually printed by every probe.
- `run-code-harness.mjs:49–51` registers the matching image and Node commands. Limits are 180 seconds, one CPU, 2 GB memory, 1024 processes and 1 GB `/tmp`. Direct comparison confirms identical limits and sandbox flags to browser1. No host network, host interprocess communication namespace or extra capability is added. The outer container remains the isolation boundary for Chromium.
- The scenario row at `tests/run-code-harness.feature:60`, DD-6 at `schemas/deep-dive.schema.md:76`, the supported-runtime validator expectation at `tools/validate-knowledge/tests/validate-knowledge.feature:885`, and design section 3.6 at `research-agent.design.md:328`, `:330`, `:346` and `:347` consistently include reactbrowser1. Image names, versions, Debian-vs-Alpine explanation and raised limits agree. The two maintenance limitations above do not make those tables contradictory.
- The known research-orchestrator prompt-list integration is explicitly left to the coordinator by the source run README. This review neither edits that prompt nor represents that integration as complete.

## Verification and handoff

- Used existing `D:/win11-software/nvm/installs/v24.22.1/node.exe` after the default Node shim failed. No installation or version-manager change.
- All five requested `evaluate-research.mjs quotes <verdict> <INPUT>` commands exit 0 with zero missing quotes. The evaluator skips entails and observed entries, so the supplementary check also directly verifies that each observation quotation occurs in its selected probe stdout. No semantic verdict was changed to make quotation checks pass.
- All five requested `evaluate-research.mjs verdict <verdict> --write` commands exit 0. Formal verdicts remain null because these are partial scopes. Per-document evaluator output is saved under each `verdicts/checks.json`.
- Direct `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: exit 0, PASS with 35 warnings. Full output: [validator.log](validator.log). No warning is in one of the five changed docs. No dependency install or Docker execution.
- `git diff --check`: exit 0; [diff-check.log](diff-check.log) is empty. Executable consistency results are in [checks.json](checks.json).
- Only this research report folder was created. No tracked knowledge/framework file or tracker file was changed; no commit, push or branch switch. Recommendations are findings for the coordinator, not unfinished implementation accepted by this judge. No tracker entry was added under V's explicit restriction.
- Tokens used: exact session usage is unavailable in this interface. No estimated count is presented as measured usage.
