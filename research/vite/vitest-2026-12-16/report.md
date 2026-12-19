# Run report: Vitest overview (2026-12-16)

The orchestrator's final reply, saved by the caller; then the caller's corrections after the PASS.

## Result
The doc passed the judge in round 2 and is `status: verified` (`last-verified: 2026-12-16`): `doc.md`, 79 ✅ claims, no probes.

## Verdicts by round
All 79 claims were checkable in both rounds.
- **Round 1: FAIL**, score 4.0 (citation 5, rank 3, grounding 4, structure 4). 75 claims supported, 4 overstated. Cause: an unsettled conflict between the performance guide ("a single Vite server") and the `sharedViteServer`, projects and migration pages (a project can get its own server). Patched: §3.3 qualified, a §6.4 entry settling it in favour of `sharedViteServer`, dropped conditions restored (when Istanbul is faster, `maxWorkers: 1` in the issue, "can happen", the Summary's shared-server condition), and a real `DEBUG=vitest:projects` log added as §4.6.
- **Round 2: PASS**, score 4.5 (5/5/4/4). 76 supported, 2 overstated, 1 contradicted:
  - Contradicted (R9, §6.1 isolation entry): the real-database-calls harm belongs to the direction where a file loses its own mock, not the one where a mock leaks in.
  - Overstated (C32, §3.7): `node_modules` at the workspace root is only the default location of the module cache; `fsModuleCachePath` moves it.
  - Overstated (R19, §6.4): the browser guide says Vitest "will try to run" the browser with `preview`.
  - Structure: §4 shows configs and output from the docs, none from a run of ours.

## Caller's corrections after the PASS (2026-12-16)
The run's rules allow no orchestrator edits after a PASS, so the caller applied the three claim fixes the round-2 verdict states, each checked against the saved page:
- R9: §6.1 now names both directions from the issue (`cache/17e9f830fa0f.txt`, lines 233–239 and 295) and ties the real-database-calls harm to "a file loses its own mock".
- C32: §3.7 says "by default in `node_modules` at the workspace root; `fsModuleCachePath` changes the location".
- R19: §6.4 says Vitest "will try to run" the browser using `preview`.
The structure point is answered by the topic's lab: `research/vite/lab-2026-12-16/vt/` (Vitest 5.1.2) and `out-vitest.txt`, used by the typed docs in `knowledge/vite/vitest/`.

## Tokens
| Agent | Tokens |
|---|---|
| taxonomy worker | 79,514 |
| ground-truth worker | 102,250 |
| practitioner worker | 86,461 |
| pitfall worker | 73,534 |
| judge, round 1 | 178,847 |
| judge, round 2 | 199,242 |
| **Total for the agents the orchestrator started** | **719,848** |

## Unranked sources
22: the judge gave Rank 1 to the 21 Vitest pages (vitest.dev and github.com/vitest-dev/vitest at tag v5.1.2) and Rank 6 to the epicweb.dev article. Candidate rules (none added): `vitest.dev/` → Rank 1; `github.com/vitest-dev/vitest/` → Rank 1 (issues and discussions stay Rank 6).

## Search terms
- Dropped after the taxonomy step: `bench`, `toMatchTextContent`, `vitest/node`, `vitest/runtime`, the top-level `api` option (out of scope or too narrow).
- Kept out of the term list but in the doc: `sharedViteServer`, `toFake` / `toNotFake`.
- Added from Vitest's parallelism and environment pages: `vmThreads`, `vmForks`, `edge-runtime`.

## Open conflict
The browser guide says a provider must always be set, and the same page says `preview` is tried by default (⚖️ in §6.4). Every other conflict is settled in §6.4.

## Quotes check
2 judge quotes for the §3.7 cache claim did not match exactly; both are on the saved page, split by a Markdown link.

## Not covered
The `fileParallelism`, `watch` and `forceRerunTriggers` pages; the `mockReset` and `restoreMocks` defaults; the browser provider option pages and the CLI flag list; a definition of the module runner; changes between 5.0 and 5.1.2 (no changelog saved); a Rank 1 source showing v8 and Istanbul giving different numbers in Vitest 5 (the coverage guide says the reports are identical since v3.2.0).
