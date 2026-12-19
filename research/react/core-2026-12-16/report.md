# Run report: React 19 core

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdicts:** round 1 FAIL, 4.0 (citation 5, rank 3, grounding 4, structure 4): one critical failure under KB-17 (the Summary and the §2 table defined an Action as async only, while §6.4 listed that definition as an open conflict; the Rank 1 `useTransition` reference settles it: any function passed to `startTransition`, sync or async). Patched with one wording point in §6.3 and a decision table in §6.5. Round 2 PASS, 5.0, no warnings. 80 of 80 claims checkable in both rounds; in round 2, 79 entail and 1 is the probe's observation. Quote check: 1 found, 0 missing.
- **Doc:** 80 ✅ claims, 21 sources, 1 probe (Node 24.22.1, `node:24.22.1-alpine`, kernel 6.18.58.1-microsoft-standard-WSL2; the second run took 9,988 ms against a 10 s limit).
- **Tokens:** taxonomy 79,321; ground-truth 108,452; practitioner 79,826; pitfall 64,692; judges 202,182 and 192,105; 726,578 for these agents (the orchestrator's own share not included).
- **Tier B ranks:** 15 react.dev pages, 2 react.dev source files at commit 3d9862b, and the `github.com/react/react` CHANGELOG and v19.3.0 release Rank 1; overreacted.io Rank 6.
- **Proposed rules (none added; V decides):** Rank 1 for `react.dev/`, `github.com/react/react/`, `github.com/reactjs/react.dev/`.
- **Terms:** none dropped. "Server Actions" appears only as the older name of "Server Functions".
- **Open conflicts (both between Rank 1 sources, §6.4):** the `useTransition` reference (labelled v19.3) says React batches several Transitions together, the 19.3.0 release notes say they now render independently; the compiler overview says it removes the need for manual `useMemo`, `useCallback` and `memo`, "You Might Not Need an Effect" says "in many cases".
- **Left out for want of a source:** "index keys are fine" (neither supported nor refuted; only "keys are only for lists" is refuted); what the 19.3.1 patch changed (the CHANGELOG at the v19.3.1 tag stops at 19.2.7); code patterns that break the compiler; Strict Mode's deprecated-API checks and partial-tree rule; `useActionState` and `isPending` worked examples.
- **Not covered:** the `use` uncached-promise warning text, `useDeferredValue` details, the 19.2 partial pre-rendering resume APIs (cut for the cap); `<Activity>` and `<ViewTransition>` are only named; Server Components in depth (sibling run).
- **Note:** the pitfall sources date from 2019 to 2024, so misconception entries lean on react.dev for React 19 behaviour.

## Caller's checks (2026-12-16)

- `verdicts/round-2.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
