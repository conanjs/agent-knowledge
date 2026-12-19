# Run report: Vue Router 5 and Pinia 4 deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdicts:** round 1 FAIL, 4.25 (citations 5, ranks 5, grounding 3, structure 4; 71 claims, 100% checkable; one critical: a Summary claim cited the wrong Pinia page). Patched that and the judge's 4 wording fixes; labelled §4 as the guides' own examples. Round 2 PASS, 4.5 (5, 5, 4, 4); 80 of 80 checkable, 77 entail, 3 overstate. All quotes found both rounds (6 of 6, 3 of 3).
2. **Warnings left after the PASS:** §3.6 says every generated route with a component gets a name, but a `_parent.vue` route has none by default; §6 items 2 and 12 say "needs" and "must" where the pages say "should"; the Depth line's version-menu labels; the Vue 2 conflict rates vuejs.org Rank 1 on a Pinia claim (judge: Rank 3).
3. **Tokens of the agents it started:** taxonomy 75,255; ground-truth 99,944; practitioner 92,135; pitfall 78,589; judge round 1 172,158; judge round 2 183,371; 701,452 in all.
4. **Proposed rules (none added):** Rank 1 `router.vuejs.org/`, `pinia.vuejs.org/`, `vuejs.org/guide/`; org rule `github.com/vuejs/` (issues and pulls Rank 6).
5. **Terms:** none dropped; renamed "route (current route)" → "current route (`route`)", "afterEach" → "global after hook (not a guard)".
6. **Open conflict:** "Is Pinia 4 ESM only?" (4.0.0 notes say so; 4.1.0 `package.json` still points `unpkg`/`jsdelivr` at an IIFE build). Settled: Vue 2 support (ruled out by the `vue ^3.5.11` peer); `next` in Pinia's guard example (the router's page governs); catch-all spellings, state escaping, "no breaking changes" (conditions, not disagreements).
7. **Left out for want of a source:** the router on a server (`router.push(url)` then `await router.isReady()`); `$onAction` and the actions page; the navigation-failures page. Cut for the 80-claim limit: `RouteMeta` typing, Pinia plugin typing, `inject()` in guards, `beforeRouteEnter` without `this`, `__VUE_OPTIONS_API__`, functional route components' `displayName`, subfolder `base`, `VUE_ROUTER_B0032`, the 4.1.0 notes. Not covered: named views, scroll behaviour, `RouterLink` active classes, data loaders (experimental), testing stores.
8. **Run notes:** the ground-truth worker ran at CAP 6 (caller's approval, `research-plan.md` §5); the pitfall worker kept 4 Rank 1 pages that were not seeds; two saved copies of the file-conventions page; the ledger check needs `--cap 6`.
9. **Lab requests:** destructured store vs `storeToRefs`; guard and hook order of one navigation; `next` declared but a value returned; `/users/2` → `/users/3` reuse; `false`/redirect/throw results and `router.onError()`; `$patch` then a direct mutation vs `$subscribe` flush; getters returning functions; `useStore()` before `app.use(pinia)`; async route components; array params on catch-alls; escaped `devalue` output.

## Caller's checks (2026-12-16)

- `verdicts/round-2.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Tokens: orchestrator's own 226,841; with its agents, 928,293. Wall clock about 51 minutes.
- Lab: `out/pinia.txt` and `out/router.txt` (see `research/vue/lab-2026-12-16/README.md`).
- Promoted to `knowledge/vue/router-and-state/router-and-state-deep-dive.md`.
