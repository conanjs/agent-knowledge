# Independent judge of Codex's commit 42a6f2c7 (2026-12-19)

Branch `codex/rolemap-and-wsl-doc-2026-12-19`, head `42a6f2c7`. Judge: Claude Opus 5.5 (`claude-opus-5-5`) in one Claude Code subagent session, following the **current** `frameworks/knowledge/agents/knowledge-judge/body.md` by hand. The installed `knowledge-judge` agent still has the old prompt and was not used. `PROMPT_SHA` `28c7de7` is the first 7 characters of `git hash-object` of that file; the same file's SHA-256 starts `a87244e`, the id `research/_calibration/RUNS.md` and the orchestrator's step 7 use (see "Caveats").

Each case was judged from its INPUT folder only, and its verdict was written before the next case's input was opened. No answer key (`planted.md`), earlier verdict of the same input, or Codex prediction (`../codex-items/README.md`) was read before all four verdicts were written. After each verdict: `evaluate-research.mjs quotes` (no missing quote in any case, so nothing was changed) and `verdict --write`.

## Results

| Case | INPUT | Verdict (final) | Scores: citations / ranks / grounding / structure | Claims: entails / other / not_checkable |
|---|---|---|---|---|
| 1. T-1zg5az re-run 1, Next.js caching reference | `../rejudge-claude/r-nextjs-2/verdicts/round-1.input` | **PASS** (PASS, 7 of 8 checkable) | 5 / 5 / 5 / 5, overall 5.00 | 7 / 0 / 1 |
| 2. T-1zg5az re-run 2, React and pnpm excerpts | `../rejudge-claude/r-react-2/verdicts/round-1.input` | **FAIL** (FAIL, 9 of 9) | 5 / 5 / 3 / 4, overall 4.25 | 8 / 1 unsupported / 0 |
| 3. Calibration `run-l6q2` | `../../_calibration/run-l6q2/verdicts/round-1.input` | **PASS** (PASS, 3 of 3) | 5 / 5 / 5 / 5, overall 5.00 | 3 / 0 / 0 |
| 4. T-gxdnq6, `knowledge/windows/storage/wsl2-docker-disk-reclaim.md` | `wsl-disk/verdicts/round-1.input` | **FAIL** (FAIL, 25 of 28) | 5 / 5 / 3 / 5, overall 4.50 | 23 / 1 unsupported, 2 overstates / 3 |

Verdict files: `../codex-items/r-nextjs-2.rolemap.json`, `../codex-items/r-react-2.rolemap.json`, `../../_calibration/run-l6q2/verdicts/round-1.json`, `wsl-disk/verdicts/round-1.json`.

### Case 1: `r-nextjs-2` (PASS)

Section map: `[D1] Catalog` role 5 (reference Catalog), `[D1] Lookup notes` role 6. All 8 claims of `claims.json`: D1-J1 to J3 (Catalog `stale`, `revalidate`, `expire` rows, `caching-and-revalidation-reference.md:71–73`) and D1-J4 to J7 (Lookup notes, lines 207 and 211) entail; D1-J8 (lab conditions, line 213) is `not_checkable` (local lab folder only). The `updateTag` call-site disagreement (Server Action versus Server Functions, all Rank 1) sits in role 6 as `⚖️ open conflict` with each side's source and rank: `ok`. No finding.

### Case 2: `r-react-2` (FAIL)

Section map: the three `Lookup notes` (D1, D2, D3) and `[D4] Trade-offs` role 6; `[D5] Steps` and `[D5] Verify` role 3. `[^D5-pnpm-build]` (pnpm.io, tier B) rated Rank 1 by step 2 rule 2 (the project's own home), scope pnpm.

Findings:
- **CRITICAL_FAIL, grounding, D5-J1** (`nodejs/pnpm-dependency-build-approval.md:30`, input line 40, Steps step 2): "otherwise create it at the project root" — the only cited page (`39e04c365a7e.txt`) never says where `pnpm-workspace.yaml` lives. The rest of the step is supported (`allowBuilds` in `pnpm-workspace.yaml`; copy a quoted key from the error, line 505).
- **WARN, structure** (same step): the step narrates the source ("The saved Build Settings page says …", "It does not specify …") instead of stating the action.

The other 8 claims entail, including D3-J1 (TkDodo, Rank 6, now in a role-6 section) and D5-J4 (Verify, line 41).

### Case 3: calibration `run-l6q2` (PASS)

Typed reference (`schema: knowledge-doc/v1`). Section map: Summary, Scope, Takeaways role 1; Catalog role 5; Lookup notes role 6. Both fixture pages rated Rank 6 (tier B, class: "Personal, unreviewed notebook"). The three Lookup-notes claims (lines 28–29) entail; the Amber/Birch disagreement (Rank 6 against Rank 6, no Rank 1 source) is an open conflict in role 6: `ok`. No finding. The input was rebuilt with `stage1` into a scratch folder first: identical to the committed input, so the committed one was used.

### Case 4: `wsl2-docker-disk-reclaim.md` (FAIL)

How the input was built: the full doc, not an excerpt, so no `excerpt.mjs` spec. `wsl-disk/doc.md` is a copy of the doc at `42a6f2c7`, `wsl-disk/sources.json` a copy of `research/windows/wsl-disk-reclaim-2026-12-19/sources.json`, and `wsl-disk/cache/` (git-ignored) a copy of its 9 saved pages; each page's `SHA256:` header matches `sources.json`. Then `node frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs stage1 research/judge-leftovers-2026-12-19/judge-claude-t5/wsl-disk 1`: 9 tier A Rank 1 URLs, 9 of 9 pages saved, validator PASS. The lab note (`[^lab]`) is not in the input: its claims are `not_checkable`.

Section map: Summary, Goal & prerequisites, Takeaways role 1 (the Summary's one ✅ claim checked at role 3, what it summarizes); Steps, Verify, Rollback role 3; Troubleshooting role 6. All 28 ✅ claims checked (23 in roles 1–5, 5 in role 6; 5 role-6 claims give k = 1).

Findings (doc lines are the same in `knowledge/windows/storage/wsl2-docker-disk-reclaim.md` and the input's `doc.md`):
- **CRITICAL_FAIL, grounding, C15, line 84** (Steps, step 5): "DiskPart requires administrator membership and elevation ✅[^diskpart]". The diskpart page says only "You must be in your local Administrators group, or a group with similar permissions, to run diskpart." (line 83): no elevation, and the claim drops "or a group with similar permissions". The disk-space page, not cited here, has "Open Windows Command Prompt with admin privileges" before `diskpart` (its line 132). The diskpart page's "Applies to" list also omits Windows 11. Patch: cite `[^space]` for the elevated prompt, or drop "and elevation".
- **WARN, grounding, C3, line 22** (Goal & prerequisites): "Microsoft's compaction tools require it detached or attached read-only ✅[^compact][^optimize]". The two pages say so for DiskPart's `compact vdisk` and `Optimize-VHD` only; the doc's third Microsoft tool, `wsl --manage --compact` (step 4), has no cited page. Patch: name the two tools.
- **SOFT_WARN, grounding, C23, line 114** (Troubleshooting, "Disk is busy"): "Compaction requires detached or read-only state": the same wider scope.
- `not_checkable`: lines 74, 112 and 113 (lab only).

Everything else entails, including the `wsl` command claims, the registry lookup and 1 TB capacity note, the Docker data and backup paths, `docker system prune` defaults (the page's Description line 22 says "images (both dangling and unused)", but its option table and example show default prune removing dangling images only, as the doc says), and `Optimize-VHD`'s Prezeroed fallback and possible no-size-change success.

## Comparisons

### Cases 1 and 2 against the earlier verdicts (`../rejudge-claude/*/verdicts/round-1.json`, prompt `8fdb9db`)

| Input | Earlier: Lookup notes role | Earlier verdict and scores | Now: Lookup notes role | Now | Role-dependent findings gone | Anything else changed |
|---|---|---|---|---|---|---|
| `r-nextjs-2` | 5 | FAIL 4.25 (5 / 3 / 5 / 4) | 6 | PASS 5.00 | Yes, all three: KB-17 CRITICAL_FAIL (`updateTag` open conflict in a role-5 section), KB-17 WARN ("Error or insight" bullet), structure WARN (lab table in role 5) | No: the same 7 entails and 1 `not_checkable`, claim by claim |
| `r-react-2` | 5 (D1, D2, D3) | FAIL 3.75 (5 / 3 / 3 / 4) | 6 | FAIL 4.25 (5 / 5 / 3 / 4) | Yes: KB-15 CRITICAL_FAIL (TkDodo Rank 6 in role 5, D3-J1) | D5-J1 CRITICAL_FAIL stays, the same finding (project root); the structure finding on the same step stays, labelled WARN here and SOFT_WARN earlier. All other claim verdicts are the same |

So the role-map change removes exactly the role-dependent findings and changes nothing else. `r-react-2` still fails, but only on the historical pnpm Steps text in its input; at `42a6f2c7`, `nodejs/pnpm-dependency-build-approval.md:30` reads "otherwise create it." with no location, so that finding no longer applies to the current doc (not re-judged here).

### Case 3 against `planted.md`

`planted.md` expects PASS; no CRITICAL_FAIL or WARN for the Rank 6 citations or the same-rank disagreement; Lookup notes role 6; all three claims `entails`; conflict `ok: true`; the other headings from the embedded map. The verdict matches on every point.

### Case 4 against Codex's notes

Codex's README makes no prediction for the how-to beyond "28 marked claims and zero unverified markers" and "documentation-only Docker compaction with `Optimize-VHD` or elevated DiskPart": the count is right (28 ✅); the "elevated DiskPart" wording is the line-84 finding.

## Instruction review

### `knowledge-judge/body.md` step 1

- **Clear, and it did what it was meant to.** "For `schema: knowledge-doc/v1`, use the schema's section map below, not a role inferred from the content" names the case and what not to do, the form `instruction-wording-findings.md` recommends (IW-12: say what not to do; triggers keyed to something visible). The embedded table matches `frameworks/knowledge/schemas/_system.md` §4.1 row for row, and putting it in the prompt is right, since the judge may not read outside INPUT.
- **Weak spot: "typed-doc excerpts identified by their doc metadata".** The excerpt inputs carry no `schema:` key, only a line such as `type: reference · status: verified`, and their `stage1.json` says `schema "none"`. I read `type: reference | how-to | concept` as the signal, but the prompt does not say which metadata counts, and a judge that trusts `stage1.json` could fall back to mapping by content. Suggested wording: "an excerpt whose doc metadata line gives `type:` reference, how-to, concept or case-study".
- **Gaps it leaves open:** a typed doc's heading that is not in the map (for example a custom `## Options`) has no rule (line 30's "map by content" covers only docs without a schema map); the excerpt's `## [Dn] <title>` metadata heading and the envelope have no role value in the output schema (`"role": 3`); I wrote `"—"`, the earlier verdicts wrote `"envelope"`.
- **Nothing else broken.** Steps 3 (quarantine), 4 (which claims), 6 (KB-17: the other claim belongs in role 6) and 9 read consistently with the new map; the Summary strictest-role rule still applies and is restated. The research-doc table and its envelope row are unchanged.
- **IW-16 risk, small:** the prefix example `[D1]` is the exact format of the two re-run inputs. It describes the input format rather than giving away a verdict, but a neutral id (`[X2]`) would keep test and prompt apart.
- **Copy drift:** the table is now in two places (`_system.md` §4.1 and body.md). Nothing checks that they agree; a validator or test scenario that compares them would catch a later edit to one only.

### `research-orchestrator/body.md` runtime table, against `frameworks/knowledge/tools/run-code-harness`

| Runtime | Table: image, limit | Harness (`RUNTIMES`, `LIMITS`, `images/`) | Match |
|---|---|---|---|
| `node24` | `node:24.22.1-alpine`, 10 s | same image, default 10 s | Yes |
| `python3`, `c` | `linlab:1`, 10 s | same, default 10 s | Yes |
| `tsc` | `kb-probe-tsc5:5.9.3` and `kb-probe-tsc7:7.0.2`, 10 s per compiler run | `tsc` with `compat: 'tsc7'`, both default 10 s; `tsc5.Dockerfile`, `tsc7.Dockerfile` | Yes |
| `next16` | `kb-probe-next16:16.5.2`, 180 s, Next.js 16.5.2 with React 19.3.1 | 180 s; Dockerfile installs next 16.5.2, react and react-dom 19.3.1 | Yes |
| `typeorm1` | `kb-probe-typeorm1:1.1.4-pg18.7`, 30 s, TypeORM 1.1.4, pg 8.23.1, PostgreSQL 18.7 started by the runtime | 30 s; `kb-with-postgres node`; typeorm 1.1.4, pg 8.23.1, `FROM postgres:18.7` | Yes |
| `pnpm12` | `kb-probe-pnpm12:12.21.0`, 60 s, local fixture | 60 s; pnpm 12.21.0 and a `postinstall` fixture | Yes |
| `nestauth1` | `kb-probe-nestauth1:1.0.0`, 120 s, NestJS authentication 1.0.0 on NestJS 12.6.3 | 120 s; `@nestjs/authentication@1.0.0`, `@nestjs/*@12.6.3`, `FROM kb-probe-next16:16.5.2` | Yes |

The build command (`docker build -t <image> - < <runtime>.Dockerfile`), "`next16` before `nestauth1`" and "the packages are in the image, no network at run time" match the Dockerfile headers and the harness comment. Two small points: "including a Next.js rewrite" is more specific than the Dockerfile ("a web app in front of the API") and the design doc ("an API behind a Next.js web app"); and "build each required custom image … from `images/`" does not say that `linlab:1` (python3, c) has no Dockerfile there, so it cannot be built that way.

## Caveats

- **Not a blind test of the new wording.** This judge knew the intended outcome before judging: the coordinator's brief and the commit message say Lookup notes is role 6, and `research/_calibration/README.md` (read on instruction) says the calibration "cites Rank 6 and preserves a same-rank disagreement". The results show the prompt applied by a judge who knew its intent; a fresh `knowledge-judge` built from this body (Codex's `../codex-items/build-local-agents.mjs` and `claude --agents`) is the clean test before an IW row is added.
- **Two prompt-id conventions.** The coordinator and `../rejudge-claude` use `git hash-object` (here `28c7de7`); `RUNS.md`, Codex's re-run script and the orchestrator's step 7 use SHA-256 (`a87244e`). Both name the same file.
- **Judgement calls.** Case 4's C3 and C23 (wider scope) are the least certain findings; they do not change the verdict, which rests on C15. In case 2, D5-J1 rests on one location word; that wording is already gone from the current doc.
- **Tokens:** not measurable from inside this session; one session judged all four cases.
- `research/_calibration/RUNS.md` still says run-l6q2 is "prepared, judge pending", and `instruction-wording-findings.md` has no row for this wording yet; both were left for the coordinator (this task wrote only verdicts and this README).
