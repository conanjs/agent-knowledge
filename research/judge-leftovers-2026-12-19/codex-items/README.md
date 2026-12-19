# Three coordinator items (2026-12-19)

Worktree: `D:\Company\agent-knowledge\.claude\worktrees\codex-agent-docs`, branch `codex/rolemap-and-wsl-doc-2026-12-19`. No commit, push, branch switch, tracker edit or independent judge run was performed. The coordinator owns commit and closure. Expected calibration outcomes below are specifications, not observed results.

## T-1zg5az: schema roles in the judge

Changed `frameworks/knowledge/agents/knowledge-judge/body.md`, step 1 only: embed the complete knowledge-doc section map, select it for `knowledge-doc/v1` and typed excerpts, strip a doc-id heading prefix, and inherit section roles for deeper headings. Lookup notes therefore maps to role 6 through the schema table. Summary's strictest-role exception remains. Other judging rules are unchanged. The map is in the prompt itself: no input-builder change or copied schema is needed, including for existing excerpt inputs without front matter.

Added `research/_calibration/run-l6q2/`: `doc.md`, synthetic personal-blog texts `amber.txt` and `birch.txt`, `sources.json`, the built `verdicts/round-1.input/`, and `planted.md` outside INPUT. Lookup notes has three marked claims, including both sides of a same-rank conflict. Expected PASS, no CRITICAL_FAIL or WARN for those citations/conflict; Lookup notes role 6, all three claims entail, conflict ok. The `.example` URLs and index status are explicit fixtures, not fabricated fetch observations. `research/_calibration/README.md` is new (there was no README in this checkout); `RUNS.md` records the pending run with a neutral id.

Read `knowledge/ai-agents/instruction-wording-findings.md` before editing. The prompt contains the schema rule, without calibration-specific queue examples. No wording experiment was run, so no compliance result was added to that findings doc.

### How the Claude agent is built

Each agent directory contains `body.md` and `claude.yaml`. In the separate `D:\Company\agent-config-next` clone, `agents/build/build-agents.mjs` strips header comments, renders the body, and emits `agents/dist/claude/<name>.md`; `--link` installs those files under `~/.claude/agents/`. Its `installer/mapping.yaml` includes `{{KNOWLEDGE_REPO}}/frameworks/knowledge/agents` via `agent-sources`. That variable currently resolves to the main clone, not this worktree. Do not run a normal build against that mapping to test this branch, or combine `--sources` pointing here with the main clone's sources (duplicate names).

`plugin/` contains the review skill and plugin metadata, no agent copy or agent-sync script. Both `claude.yaml` headers stay unchanged: their model and tool contracts are unchanged.

Added `build-local-agents.mjs`: calls the real agent-config builder with an isolated root inside this worktree. It copies adapters and builds all three research agents locally, with no install or outside writes. Output is ignored by the adjacent `.gitignore`: `agent-build/agents/dist/claude/{knowledge-judge,research-orchestrator,research-worker}.md`. It also emits `agent-build/judge-agents.json` for Claude's `--agents` option, using the new body and the same model, description and allowed non-web tools. `claude --help` on this machine confirms `--print --agents <file> --agent <name>` is supported. This lets the next agent use the changed prompt without replacing installed files. After merge, the coordinator's normal agent-config build/link can refresh installation from the main clone.

### Exact re-runs for the Claude agent

Run the following in PowerShell from the named worktree. The shell's `node` shim here fails with “Node.js v24.x.x is not installed”; the actual Node.js 24.22.1 binary works:

```powershell
Set-Location 'D:\Company\agent-knowledge\.claude\worktrees\codex-agent-docs'
$nodeExe = 'C:\Users\doqua\AppData\Local\Programs\node-lab\24.22.1\node.exe'
$repo = (Get-Location).Path
$p = Join-Path $repo 'research/judge-leftovers-2026-12-19/codex-items'
$eval = Join-Path $repo 'frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs'
& $nodeExe "$p/build-local-agents.mjs" 'D:/Company/agent-config-next'
if ($LASTEXITCODE -ne 0) { throw 'Agent build failed' }
& $nodeExe $eval stage1 research/_calibration/run-l6q2 1
if ($LASTEXITCODE -ne 0) { throw 'Calibration input preparation failed' }
& $nodeExe "$p/prepare-rejudges.mjs" 'D:/Company/agent-knowledge'
if ($LASTEXITCODE -ne 0) { throw 'Restore the missing original cache page before re-running r-react-2' }
```

`prepare-rejudges.mjs` copies only missing saved pages into this worktree's original INPUT folders, from the same relative folder or `saved_in` in an existing clone. It does not rebuild the excerpt, change a claim, overwrite a verdict, or fetch a live replacement. On this checkout `r-nextjs-2` has **5/5** pages; `r-react-2` has **5/6**. The remaining original page is:

- Destination: `research/judge-leftovers-2026-12-19/rejudge-claude/r-react-2/verdicts/round-1.input/cache/39e04c365a7e.txt`.
- URL: `https://pnpm.io/settings/build`; fetched `2026-12-19T08:07:54Z`.
- Recorded text SHA-256: `9cf2a49270dcdb972729d135b8ef48f7bb0c795eb32bdf4ced36b5eda7264f6c` (saved page body, excluding the fetch header).
- Restore that exact saved page from the coordinator's earlier run. It was not found under the main clone's `research/`. Do not silently substitute today's page in this historical comparison. Until restored, run `r-nextjs-2` and the calibration separately; leave `r-react-2` pending.

After restoring it, launch a fresh Claude process for each case (no resume, no prior verdict or answer key in the prompt):

```powershell
$promptSha = (Get-FileHash 'frameworks/knowledge/agents/knowledge-judge/body.md' -Algorithm SHA256).Hash.Substring(0,7).ToLowerInvariant()
if ($promptSha -ne 'a87244e') { throw 'Prompt changed: rebuild agents and record the new hash first' }
$cases = @(
  @{ Input = 'research/judge-leftovers-2026-12-19/rejudge-claude/r-nextjs-2/verdicts/round-1.input'; Output = 'research/judge-leftovers-2026-12-19/codex-items/r-nextjs-2.rolemap.json' },
  @{ Input = 'research/judge-leftovers-2026-12-19/rejudge-claude/r-react-2/verdicts/round-1.input'; Output = 'research/judge-leftovers-2026-12-19/codex-items/r-react-2.rolemap.json' },
  @{ Input = 'research/_calibration/run-l6q2/verdicts/round-1.input'; Output = 'research/_calibration/run-l6q2/verdicts/round-1.json' }
)
foreach ($case in $cases) {
  $inputDir = Join-Path $repo $case.Input
  $outputFile = Join-Path $repo $case.Output
  $brief = "INPUT: $inputDir`nOUTPUT: $outputFile`nSCOPE: all`nMODEL: claude-opus-5-5`nPROMPT_SHA: $promptSha"
  claude --print --agents "$p/agent-build/judge-agents.json" --agent knowledge-judge --model claude-opus-5-5 $brief
  if ($LASTEXITCODE -ne 0) { throw "Claude failed: $inputDir" }
  & $nodeExe $eval quotes $outputFile $inputDir
  if ($LASTEXITCODE -ne 0) { throw "Quote check failed: $outputFile" }
  & $nodeExe $eval verdict $outputFile --write
  if ($LASTEXITCODE -ne 0) { throw "Verdict check failed: $outputFile" }
}
```

Inspect the new verdicts after those commands: `r-nextjs-2` should lose the Lookup-notes role-dependent KB-17/structure findings. `r-react-2` should lose the Lookup-notes KB-15 finding, but the historical pnpm Steps finding is independent and may still fail. Do not treat the whole `r-react-2` verdict as an expected PASS. For calibration, compare the output against `planted.md` only after the judge returns. Record real outcomes and token use in `RUNS.md`/the run notes, and add the wording result to `knowledge/ai-agents/instruction-wording-findings.md` then.

## T-0g5ds0: orchestrator probe runtimes

Changed only the probe paragraph and adjacent guidance in `frameworks/knowledge/agents/research-orchestrator/body.md`: runtime table including when to use `next16`, `typeorm1`, `pnpm12`, `nestauth1`, their images and 180/30/60/120-second per-run limits, with existing runtimes' 10-second limits retained. Added the Bash image-build command, TypeScript filename exception and `next16` before `nestauth1` dependency. Runtime definitions were read in `run-code-harness.mjs` and image Dockerfiles, with the real probe report as context. No `browser1` entry or harness implementation change. The same isolated build above regenerates the Claude orchestrator; no header/plugin copy needs editing.

## T-gxdnq6: Windows disk-reclaim how-to

Added `knowledge/windows/storage/wsl2-docker-disk-reclaim.md`; updated `knowledge/windows/storage/index.md`. The typed, ranked how-to stays `draft` for the independent agent. It gives backup, measurement, selective pruning, the versioned Ubuntu compaction observation, documentation-only Docker compaction with `Optimize-VHD` or elevated DiskPart, verification and recovery. It distinguishes Linux capacity, Docker object usage and Windows file length. Its Verification status counts **28** marked claims and zero unverified markers.

Added `research/windows/wsl-disk-reclaim-2026-12-19/sources.json` and saved all nine cited official pages with `fetch-source.mjs` under that run's ignored `cache/`. The supplied run README was read and not modified; it was already untracked when work began. Cache files are local evidence, not tracked repository files. Recreate the official-page cache if needed with:

```powershell
& $nodeExe frameworks/knowledge/tools/fetch-source/fetch-source.mjs fetch research/windows/wsl-disk-reclaim-2026-12-19 `
  https://learn.microsoft.com/en-us/windows/wsl/basic-commands `
  https://learn.microsoft.com/en-us/windows/wsl/disk-space `
  https://docs.docker.com/desktop/features/wsl/ `
  https://docs.docker.com/reference/cli/docker/system/prune/ `
  https://docs.docker.com/reference/cli/docker/system/df/ `
  https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/compact-vdisk `
  https://learn.microsoft.com/en-us/powershell/module/hyper-v/optimize-vhd `
  https://docs.docker.com/desktop/settings-and-maintenance/backup-and-restore/ `
  https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/diskpart
```

### Requested checks and scope

- Node.js 24.22.1: direct `validate-knowledge.mjs knowledge` **PASS (35 warnings)**; none names the changed Windows files. No package installation or `verify-before-commit` was run.
- `evaluate-research.mjs ranks` on the new doc: 9/9 tier A Rank 1 URLs, zero written-rank differences.
- Calibration `stage1`: PASS, both fixture sources copied, no schema warnings. This is a deterministic check, not a judge verdict.
- Real agent-config renderer: built 3 Claude agents locally, no errors. Installed home-directory agents were not changed.
- `git diff --check`: passed.
- `review-knowledge-doc` steps 2–3: read the new how-to and changed index in full; checked standalone wording, section purpose, repetition, commands versus nearby prose, source attribution, front matter, scoped conclusions and preservation of existing content. Fixed the initially placeholder Verification status count to 28 before validation. No remaining author-review finding is claimed as an independent verdict. Official WSL/Docker release-note pages were also opened for current-behaviour context; the new guide does not infer a wider version guarantee from them. No disk-reclaim command was executed in this session.

Left for the coordinator/independent Claude agent: restore the one pnpm cache file, run the three judge cases and independently check the new how-to; synchronize installed agents after accepting/merging the changes; commit and close tracker items. Docker compaction remains explicitly untested; this task documents it rather than claiming a new lab result.

## Round 2

Patch round on head `d2404eb1`, after reading `../judge-claude-t5/README.md` and `../judge-claude-t5/wsl-disk/verdicts/round-1.json`. The earlier sections above describe the first round; the judge report now supplies the calibration result. No new judge was run here.

- `knowledge/windows/storage/wsl2-docker-disk-reclaim.md:84`: retain the local Administrators **or similar permissions** condition from the saved diskpart page (line 83), and cite `[^space]` for the separate admin Command Prompt procedure (saved disk-space page, line 132). The `[^space]` References description at line 133 now names that support.
- `knowledge/windows/storage/wsl2-docker-disk-reclaim.md:22` and `:114`: limit the detached/read-only requirement to DiskPart's `compact vdisk` and `Optimize-VHD`. Front matter stays unchanged; the body still has 28 verified claim markers and no unverified claim markers, matching Verification status at line 129. The guide stays `draft` for the independent re-judge.
- `frameworks/knowledge/agents/knowledge-judge/body.md:17`: name all four schema `type:` values as the excerpt signal, including when Stage 1 reports schema `none`; describe added document-identifier prefixes generally; map unmapped typed sections by their content; assign excerpt wrappers, document-metadata headings and other envelope headings the string `"envelope"`. The output example at line 151 shows that value. The `evaluate-research.mjs` verdict check reads `claim_checks` for coverage and does not constrain `section_map` role values, so this string is compatible with it.
- `frameworks/knowledge/tools/validate-knowledge/tests/tool.mjs:22` and `tests/validate-knowledge.feature:891`: add an existing-suite consistency scenario that reads both actual tables and fails if their roles, headings or allowed ranks differ. It translates the schema's named roles and equivalent rank-warning/envelope labels into the judge table's representation. This check runs with the tool scenarios, including `verify-before-commit`; it is not a new tool or a judge verdict.
- `frameworks/knowledge/agents/research-orchestrator/body.md:61`: describe `nestauth1` as a web app in front of the API. Line 62 adds `browser1` with the supplied pinned browser, Playwright, app and Node.js versions, Debian 12, browser-observable claims, image and 180-second limit. Line 64 explains how to build the local `linlab:1` image from the Linux lab instructions (no Dockerfile in `images/`), and identifies `browser1.Dockerfile` as independent of `next16`. It explicitly requires the other branch's Dockerfile and harness support before use; neither is created here.
- `research/_calibration/RUNS.md:52`: record the existing round-1 PASS and match with `planted.md`, link the verdict and judge report, and identify the Claude Opus 5.5 manual application of body.md as non-blind. Keep both identifiers for the historical prompt, without attributing that result to this round's edited wording.

Checks on 2026-12-19 with Node.js 24.22.1:

- Direct validator: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs knowledge` passed with 35 warnings; none names the changed Windows guide.
- Existing Cucumber scenarios selected by `--name '^(KB-15|DD-6)' --parallel 0`: 10 scenarios and 70 steps passed, including the new consistency check. The new scenario also passed on its own. Used the already installed dependencies; no `pnpm install`.
- `git diff --check` passed. Changed files retain LF line endings. The Windows guide's front matter and claim-marker counts were checked mechanically.
- `review-knowledge-doc` steps 2–3: read the changed guide in full and checked standalone wording, section purpose, duplication, command/prose fit, source attribution, front matter, scoped conditions and preservation. Re-read the cited saved passages for the requested fixes. This is the requested author check, not an independent re-judge. No disk command, live URL validation or new wording-compliance experiment was run; no new instruction-wording finding is asserted.

Left: independent re-judge and coordinator commit; eventual installed-agent refresh. The separate browser runtime implementation remains on its owning branch. No commit, push, branch switch or tracker-file edit was performed.
