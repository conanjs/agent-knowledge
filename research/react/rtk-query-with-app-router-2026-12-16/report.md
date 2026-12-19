# Run report: Redux Toolkit and RTK Query in the Next.js App Router

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdict:** round 1 PASS, 4.5 (citations 5, ranks 5, grounding 4, structure 4). 79 of 79 claims checkable; 76 entail, 3 say slightly more than their passage. Validator and both ledger checks PASS; no probe.
- **Warnings left at PASS:** §1 C8 states "RTK Query stays on the client" as fact where the guide recommends it; §6.3 C66 "the way to get fresh data" is stronger than the page's "you can"; §6.8 C76 "their only App Router advice" leaves out other links in the thread; §4 retells the docs' own scenarios without a run.
- **Tokens:** ground-truth 64,790; pitfall 71,342; judge 131,822; 267,954 for these agents (the orchestrator's own share not measured). Estimate was about 550k.
- **Sources:** 8, all tier A. Rank 1: the Redux Next.js guide, RTK Query's server-side rendering and automated re-fetching pages, Next.js "Mutating Data" (replaced the RTK Query overview seed). Rank 6: redux-toolkit discussion #4251, issues #3508, #4181, #5489. No rule proposed.
- **Store creation:** the Redux guide (updated 2026-11-14) creates the store with a `useState` lazy initializer; `useRef` appears only in its per-route example.
- **Conflicts:** open, §6.9: issue #4181 (stale data after a mutation plus `router.push`; not reproduced, closed as not planned). Settled: RTK Query's SSR page is Pages Router guidance, the Redux guide's "client only" line is App Router guidance.
- **Left out for want of a cited source:** `revalidateTag` in Route Handlers (page saved, entry lost to the `sources.json` race); whether the guide's `dynamic = 'force-dynamic'` advice holds under Cache Components; exact package versions (`applies-to` says Redux Toolkit 2.x); versions behind the GitHub reports.
- **Not covered:** prefetching (`usePrefetch`, `api.util.prefetch`); react-redux issues; a Rank 1 statement on RTK Query hooks in Server Components.

## Caller's checks (2026-12-16)

- `verdicts/round-1.json`: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Post-PASS edits (in the promoted copy `knowledge/react/data-fetching/rtk-query-with-app-router-deep-dive.md` only, each after re-reading the cached passage): §1 C8 now says the guide recommends RTK Query on the client only (cache/d66cc5715c71.txt l.518); §6.3 C66 now says Next.js says you can revalidate with `revalidatePath`/`revalidateTag` in the Server Function, and names `refresh()` and `updateTag` (cache/71e1d57d6ade.txt l.440-471); §6.8 C76 drops "only", since the thread also links React-Redux 8.1.2, the Next.js provider guidelines, the `with-redux` example and the official setup docs (cache/a2bb72405a11.txt l.279-283, 356). No judge saw these edits.
