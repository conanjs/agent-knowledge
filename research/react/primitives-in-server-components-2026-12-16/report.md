# Run report: headless UI primitives in React Server Components

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdicts (citations / ranks / grounding / structure; 80 claims, 100% checkable each round):** round 1 FAIL 5/5/3/4, 70 matched, 10 overstated. Round 2 FAIL 5/5/3/4, 77 matched, 2 overstated, 1 critical (§3.3 cited only the Slot file). Round 3 FAIL 5/5/3/4, 77 matched, 2 overstated, 1 critical (the Summary filed the Radix Dialog file, `@radix-ui/react-dialog` 1.3.4, under `radix-ui` 1.8.4 without citing the package.json that links them). Final: FAIL after 2 patch rounds, `status: draft`.
- **Marked ⚠️ unverified:** that Summary claim; the Radix `Slot` error message in §3.4, which applies only when there is no `Slottable`; the reading of the Headless UI report in §6.2. The judge objected to a missing citation or a dropped condition.
- **Tokens:** ground-truth 69,302; pitfall 107,195; judges 165,497, 149,103, 165,383; 656,480 for these agents (the orchestrator's own share not measured).
- **Tier B ranks:** 18 unpkg package files, Rank 1, each only for claims about its own package and pinned version; headlessui.com and headlessui.com/react/menu, Rank 1 for Headless UI. **Possible rules (not added; V decides):** Rank 1 for `headlessui.com/`; npm-scope rules `unpkg.com/@radix-ui/`, `unpkg.com/@base-ui/`, `unpkg.com/@headlessui/` (unpkg.com as a whole hosts every publisher, so no host rule).
- **Conflicts:** none open. Radix's 2023 "wrap it yourself" answer and Headless UI's 1.7.4 "client-side-only" comment lost to the Rank 1 package files.
- **Quotes not found by the check:** 3 in round 1, 2 in round 3 (C2, C28); the orchestrator found them to be the judge's joined or shortened excerpts (C28 has escaped backticks in the cache), not made-up text.
- **Cited pages in no ledger:** react.dev `'use client'` and React Aria Styling, saved by the ground-truth worker and left out of its ledger for the cap; listed in `sources.json`; the orchestrator read both passages before citing.
- **Not covered:** a Next.js build importing the Radix, Base UI or Headless UI root entry from a Server Component (§6.1 reasons from React's rule plus the files read); Tooltip and Menu files; generated-id and hydration rules for Radix, Base UI, Headless UI; the content of React Aria's Next.js setup tab; Headless UI `as={Component}` from a Server Component; the Base UI release that shipped the PR #3856 fix; Radix's server-side rendering guide.
- **Probe:** none (needs React or Next.js in a container with no network).

## Caller's checks (2026-12-16)

- `verdicts/round-3.json`: FAIL. Doc stays `status: draft` with three ⚠️ claims, as the pipeline requires; no further judge round was run.
- **Post-FAIL edits (2026-12-16, after the lab run `research/nextjs/lab-gaps-2026-12-16/`, run D):** §6.1 of `knowledge/react/ui-libraries/primitives-in-server-components-deep-dive.md` gains a one-line pointer after "Limit of this evidence" to the lab observation (next 16.5.2: the Radix, Base UI and Headless UI pages built and answered HTTP 200; the React Aria Components page failed `next build`), recorded in `primitives-in-server-components.md`, Edge cases. The three ⚠️ claims and `status: draft` are unchanged. No judge saw this edit.

## Round 4 (2026-12-16, T-qdsmdr)

- **Fixes before the round:** the three ⚠️ claims were reworded from the saved pages: the Summary now cites the `radix-ui` 1.8.4 package.json that pins `@radix-ui/react-dialog` 1.3.4 and `@radix-ui/react-slot` 1.5.3; §3.4 gives the Slot error's two messages, without and with a `Slottable`; §6.1 and §6.2 credit the Headless UI report's reading to its reporter. The §6.1 lab pointer stays as plain prose.
- **Stage 1:** `validator: PASS`, `ledger: FAIL (2 files)`: the workers' ledgers rate 14 sources tier B that the T-tzqmmt rules (added after the run) now give tier A. Left as written.
- **Judge round 4** (prompt af565c2): PASS, scores 5/5/4/4, 82 of 82 claims checked: 79 entails, 3 overstates (1 WARN, 2 SOFT_WARN), no CRITICAL_FAIL; 155,776 tokens. `quotes`: 3 found, 2 missing (C26 and C74: the judge's own summary and a joined code excerpt; both back findings that were applied, not claims kept as written). `verdict --write`: final PASS.
- **Post-PASS edits:** the three patch instructions applied word for word in sense (§3.3 scope of the `'use client'` sentence, §6.2 the `Copyright` example kept as React's example, §6.3 "neither a function nor a valid React element"); the fourth (a run for §4) is optional and was not done. The deep dive is now `status: verified`.
