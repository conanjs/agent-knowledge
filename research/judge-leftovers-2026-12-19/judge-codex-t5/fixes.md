# Patch round for the three Codex findings

Date: 2026-12-19. Worktree: `codex-judge-t5`; branch: `codex/judge-t5-2026-12-19`; base: `63b0c4e7`. Implementation handoff only; Claude's independent re-judgment remains pending.

## Fixes

1. `knowledge/nestjs/security-and-observability/authentication-and-authorization.md:71` — replaced the general Origin-preservation sentence with the recorded browser sign-in observation, scoped to the versions, development mode, localhost rewrite and both cookie settings used by probe-05; cites `[^probe-05]` directly. Read the complete probe-04 and probe-05 code and both harness result files: probe-04 reports Host and x-forwarded-host, whereas probe-05 captures `req.headers.origin` and records `http://localhost:3000` for both settings in its passing result. Updated the probe-05 reference at line 92 to name the recorded request headers, and the Verification status at line 79 to 33 verified / 0 unverified markers. Front matter is unchanged and the file retains LF endings.
2. `frameworks/knowledge/tools/run-code-harness/tests/run-code-harness.feature:60` — replaced the metadata-only sandbox scenario with exact complete Docker argument comparisons for browser1 and the existing node24 runtime, each in verify and syntax-only modes. Step definitions at `frameworks/knowledge/tools/run-code-harness/tests/tool.mjs:16` call `dockerRunArgs` and compare against literal expected argument arrays, including sandbox restrictions, limits, read-only probe mount, image and command. `frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs:137` extracts that builder from the existing execution code; line 152 passes its result directly to `spawnSync`. No container starts in these scenarios.
3. `frameworks/knowledge/research-agent.design.md:330` — added one sentence specifying the pinned Node/direct package versions and Playwright-selected browser revision, the unpinned image digest/transitive dependencies/system packages, and the observed versions in probe results. The Dockerfile is unchanged. Updated line 347's scenario description to reflect the argument comparisons.

## Checks and scope

Node.js v24.22.1, 2026-12-19, using the existing executable `D:/win11-software/nvm/installs/v24.22.1/node.exe` and installed Cucumber 13.3.0 under `D:/Company/agent-knowledge/node_modules/`; no installation.

- Direct validator: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` — exit 0, PASS, 35 existing warnings; none names the changed authentication document.
- Direct Cucumber invocation: `node D:/Company/agent-knowledge/node_modules/@cucumber/cucumber/bin/cucumber.js frameworks/knowledge/tools/run-code-harness/tests/run-code-harness.feature --parallel 0` — exit 0, 145 scenarios and 908 steps passed. Cucumber merged the supplied path with the repository configuration, so this ran the whole tool suite.
- Harness-only invocation: `node D:/Company/agent-knowledge/node_modules/@cucumber/cucumber/bin/cucumber.js --parallel 0 --name '^(run checks each tagged block|An app runtime has its own image|Docker run arguments preserve the sandbox|Without Docker every probe|A bad tag stops the run)'` — exit 0, 12 scenarios and 77 steps passed, including all four Docker argument cases.
- `git diff --check` — exit 0.
- Explicit document check: unchanged front matter, no carriage returns, body has 33 verified markers and 0 unverified markers.
- Applied `plugin/skills/review-knowledge-doc/SKILL.md` steps 2–3: read changed files in full, checked the change against the section, citation, scope, duplication, preservation and front-matter checklist. The general Origin claim was narrowed because the evidence is one recorded development-mode browser probe. No new external flags or tool behavior are introduced; existing unrelated claims were not refreshed online. No independent verdict was issued on these fixes.

No Docker run, package install, commit, push, branch switch or tracker-file edit. Browser probes were read with their existing results, not rerun. Remaining handoff: Claude re-judges these fixes; the coordinator commits.
