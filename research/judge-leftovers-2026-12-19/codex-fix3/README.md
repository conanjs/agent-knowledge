# Final instruction and harness fixes (2026-12-19)

Worktree: `D:/Company/agent-knowledge/.claude/worktrees/codex-fix-t5b`. Branch: `codex/fix-t5-instructions-2026-12-19`. Starting head: `f0ce88739025ab2a8af02162888a16168b8277bf`.

## Changes

1. `frameworks/knowledge/agents/knowledge-judge/body.md:92`: require every probe-reported value to be checked by `expect=` for `observed`; otherwise the claim is `invalid_probe`. Other judge text is unchanged.
2. `frameworks/knowledge/agents/research-orchestrator/body.md:50`: require every value the doc reports from a probe in the line matched by `expect=`. Values printed outside it are not evidence. This wording has not been tested with an agent; no findings row was added for it.
3. `frameworks/knowledge/agents/research-orchestrator/body.md:58`, `:63`, `:65`, `:67`: list the `tsc7` key, add `reactlibs1` and `reactbrowser1` with contents, limits and uses, cover both `next16` descendants and the `browser1` descendant in build order, and remove the stale other-branch note. Definitions were read from the harness, Dockerfiles and design section 3.6; no runtime implementation changed.
4. `frameworks/knowledge/tools/run-code-harness/tests/run-code-harness.feature:79`: add exact Docker-argument examples for `reactbrowser1` and `reactlibs1`, each in verify and syntax-only modes, including memory, process and temporary-filesystem limits. These scenarios build arguments without starting containers.
5. `frameworks/knowledge/research-agent.design.md:330`: disclose the pinned direct additions and unpinned parent digest, transitive dependencies and inherited Debian resolution for `reactbrowser1`. Its Dockerfile is unchanged.
6. `knowledge/ai-agents/instruction-wording-findings.md:60`, `:93`, `:120`: add IW-24 and its source entry for the 2026-12-19 role-map wording, and update the verified-claim count from 25 to 26 (`last-updated` at line 8 also updated). Two re-runs removed the role-dependent findings while the other claim verdicts and non-role findings stayed; calibration `run-l6q2` PASS. Explicitly records that a Claude Opus 5.5 agent followed `body.md` by hand and knew the expected outcome: NOT a blind run. Sources: `research/judge-leftovers-2026-12-19/judge-claude-t5/README.md` and `research/_calibration/RUNS.md`. This is the sole requested exception to the restriction on `knowledge/` edits.

## Checks

Node.js 24.22.1 at `D:/win11-software/nvm/installs/v24.22.1/node.exe`; no package install. An existing dependency tree was linked temporarily as this worktree's `node_modules`, then the link was removed.

- Direct Node invocation of `node_modules/@cucumber/cucumber/bin/cucumber.js frameworks/knowledge/tools/run-code-harness/tests/run-code-harness.feature`: exit 0, 152 scenarios and 944 steps passed. Cucumber merged the feature argument with configured paths, so the full tool suite ran, including the harness scenarios. Its path-merge deprecation notice is in `harness-tests.log`.
- Direct Node invocation of `frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: exit 0, PASS with 35 warnings after the claim-count correction; output in `validator.log`. The initial pass had 36 warnings, including the corrected count.
- `git diff --check`: exit 0 after the final edits.

## Handoff

No commit, push, branch switch, tracker edit, Docker execution or independent judgment was performed. The requested independent agent review remains with the coordinator. The new probe wording has no behavioral test yet; tool checks do not establish agent compliance. No tracker item was added under V's explicit restriction.
