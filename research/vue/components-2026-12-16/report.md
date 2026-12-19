# Run report: Vue components deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** round 1 PASS, 4.50 (citation integrity 5, rank compliance 5, factual grounding 4, Diátaxis rigor 4). 79 of 79 claims checkable: 78 entail, 1 overstates (WARN). Both judge quotes found by the quotes check. No probes (the harness cannot import `vue`).
2. **Warnings left (not patched after the PASS):** §3.9 says a component conditionally cached by `KeepAlive` must declare a `name`, leaving out the same page's exception (since 3.2.34 a `<script setup>` file takes its name from its filename) — fixed in the typed docs at synthesis; §4.2, §4.3 and §4.8 show input code without rendered output.
3. **Tokens of the agents it started:** taxonomy 96,801; ground-truth 94,173; practitioner 95,969; pitfall 68,092; judge 152,654; 507,689 in all.
4. **Tier B ranks the judge gave:** all 23 cited tier B sources Rank 1 (vuejs.org pages, `vuejs/core` `renderer.ts` at tag `v3.5.47`, `vuejs/rfcs` at a pinned commit). Tier A: issue #7708, Rank 6.
5. **Proposed rules (none added):** Rank 1 `vuejs.org/`; Rank 1 org rule `github.com/vuejs/` (with `/issues/` and `/pull/` staying Rank 6).
6. **Terms:** none dropped or renamed; "fallthrough attributes" and "injection key" confirmed by the attrs and provide/inject pages.
7. **Open conflicts (§6):** side effects on the latest attrs in `onUpdated()` vs `onBeforeUpdate`; `inject()` "should" vs "must" be called synchronously in `setup()`. Settled: RFC vs current page on `name`/`inheritAttrs` and `withDefaults` (current page wins); a missing injection key gives a runtime warning (guide) and `inject()` returns `undefined` (API page), cited together in §3.7.
8. **Left out to stay under 80 claims (sourced, kept in the ledgers):** `KeepAlive` `max` (LRU) eviction and filename-based `name`; `Transition` triggers and CSS-class timing; `TransitionGroup`, `defineSlots`, `useSlots`; function refs and refs in `v-for`; `defineAsyncComponent`'s `onError`; issue #6704 (an empty `<script setup>` gets no inferred name). Not covered: typing (`vue/typescript/`), SSR and lazy hydration (`vue/ssr/`), the full parent/child hook interleaving.
9. **Lab requests:** hook order of parent and child on mount, update and unmount; which update hook sees new attrs; the compiler warning for `watch(destructuredProp)`; Teleport `defer` errors; `inject()` with no provider; issue #6704 and `KeepAlive include`; `onActivated` vs `onMounted` on first mount.

## Caller's checks (2026-12-16)

- `verdicts/round-1.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Tokens: orchestrator's own 193,168 (its whole task, steps 1–10); with its agents, 700,857. Wall clock about 44 minutes.
- Promoted to `knowledge/vue/components/components-deep-dive.md`. The lab requests are run in `research/vue/lab-2026-12-16/` (see its README) and cited from the typed docs.
