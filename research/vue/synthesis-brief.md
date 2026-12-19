# Synthesis brief: one Vue run's deep dive into typed docs

Given to the agent that synthesizes one run of `research/vue/research-plan.md` (§3 target layout, §5 runs). `REPO` is the worktree root `D:/Company/agent-knowledge/.claude/worktrees/kb-vue-17961f`. The caller names `RUN` (`REPO/research/vue/<slug>-2026-12-16`), `SUB` (the subtopic folder, for example `components`, or `.` for the topic folder itself) and the typed docs expected.

## Read first
1. `REPO/AGENTS.md`, `REPO/frameworks/knowledge/schemas/_system.md` (§3 claim marks, §4 rules, §4.1 ranks and the section map), `knowledge-doc.schema.md`, `deep-dive.schema.md` (§Synthesis), `topic-index.schema.md`.
2. One finished model: `REPO/knowledge/nestjs/fundamentals/lifecycle-events.md` (concept) and `REPO/knowledge/nestjs/fundamentals/index.md` (subtopic index).
3. `RUN/doc.md` (the judged deep dive), `RUN/report.md` (the judge's open warnings, what was left out), `RUN/ledger/*.json` (facts with quotes and line numbers in `RUN/cache/`), `RUN/sources.json`.
4. `REPO/research/vue/lab-2026-12-16/README.md` and the `out/*.txt` files the caller names: lab observations you may cite.

## Do
1. **Promote** `RUN/doc.md` to `REPO/knowledge/vue/<SUB>/<slug>-deep-dive.md` byte for byte, except `synthesized-into:` (filled in step 4). Change no claim: the judge's verdict covers the text as it is.
2. **Write each typed doc** (`knowledge-doc/v1`, `ranked-sources: true`, `status: verified` only if every claim is ✅, `last-verified: 2026-12-16`, `last-updated: 2026-12-16`, `derived-from: [vue/<SUB>/<slug>-deep-dive.md]`, `topic: vue/<SUB>`, `applies-to` with exact versions, e.g. `["Vue 3.5.47", "vuejs.org read 2026-12-16"]`; add `"Vue 3.6.0-rc.19 (release candidate)"` only where a doc covers it). Section names and order exactly as the type table (KD-1). Per `deep-dive.schema.md` §Synthesis step 4, re-read each claim's passage in `RUN/cache/` (ledger `loc.lines`) and cite the **original** URL with its rank (`- [Title](url) — publisher, year or living. Rank n. Backs: … [^label]`), ordered by rank; the deep dive is listed only as a local artifact without a footnote. You may use ledger facts the deep dive left out for its 80-claim limit, after reading their passages.
3. **Lab claims**: cite them `✅[^lab]` with one References entry `- \`vue/lab-setup.md\` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; …name the probe and its output file under \`research/vue/lab-2026-12-16/out/\`). [^lab]`. Word a lab claim as what that version did ("In the lab, Vue 3.5.47 printed …"), never as a rule, and never let it replace a docs condition.
4. **Link back**: set the promoted deep dive's `synthesized-into:` to `{ path: vue/<SUB>/<doc>.md, on: 2026-12-16 }` for each typed doc.
5. **Index**: write `REPO/knowledge/vue/<SUB>/index.md` (`topic-index/v1`, `kind: subtopic`, `topic: vue/<SUB>`), one Docs row per v1 doc including the deep dive (Type `deep-dive`), Type and Status copied from front-matter. (For `SUB = .` do not write `knowledge/vue/index.md`: return the rows instead; the caller owns that file.)
6. **Validate**: `cd REPO && pnpm run validate-docs` and fix every FAIL and warning in your files. Do not run `--urls`.

## Writing rules (from the repo's framework and V's instructions)
- Own words; quotes at most 2 sentences (KB-1). Company-neutral (KB-2). One type per doc (KB-5).
- KB-6: every technical term gets a plain-English analogy and one concrete artifact (code with its output where possible); spell out each abbreviation at first use (SFC = single-file component, SSR = server-side rendering, …).
- KB-7 stands alone; KB-8 no copied blocks between docs: link the sibling doc instead.
- Keep each claim's modal verb, condition, scope, number and version exactly as its passage has them.
- Rank roles per section (§4.1): Summary, Problem, Mental model, Takeaways, Scope 1–5; How it works, Steps, Verify, Catalog 1–4; Worked example 1–5; Edge cases, Trade-offs, Troubleshooting, Lookup notes 1–6. A Rank 6 source (an issue) goes only in the pitfalls sections.
- Fix the judge's open WARNs (in `RUN/report.md`) in the typed docs, from the passages.
- Verification status line exactly: `- Verified: <n> claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16` (singular for 1).
- `## Related`: sibling Vue docs by path (`vue/<sub>/<doc>.md`), `javascript/…` and `js-runtime/…` docs that exist (check with Glob), `vite/` by path only (it is written by another session; do not create it).
- Write only inside `REPO/knowledge/vue/<SUB>/` (or the named files when `SUB = .`). Do not commit. Do not touch `knowledge/index.md`, other subtopics, `research/` or `TRACKER.md`.

## Return (at most 30 lines)
- The files written, each with type, status and ✅ count; the validator's result.
- Best-practice candidates for `knowledge/vue/best-practices.md`: 4–8 lines, each "situation → practice → evidence (doc path and footnote source, or the lab output)".
- What you left out and why; any claim you could not re-check against its passage.
