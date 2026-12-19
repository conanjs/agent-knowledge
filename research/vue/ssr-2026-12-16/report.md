# Run report: Vue SSR and hydration deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** round 1 PASS, 4.5 (citation integrity 5, rank compliance 5, factual grounding 4, Diátaxis rigor 4). 76 of 76 claims checkable: 73 entail, 3 overstate. All 9 judge quotes found. No probes.
2. **Warnings left (not patched after the PASS):** Summary and §6.3 say attribute, class and style mismatches are "only checked" and not fixed in production; the judge pointed at `hydrateElement` re-applying dynamic props (the `#9033` path). §5.5 row 3 turns the guide's "the common approach is to lazily access them" into a rule. §4.2, 4.3, 4.5, 4.6 show code with no output.
3. **Tokens of the agents it started:** taxonomy 60,294; ground-truth 95,381; practitioner 85,672; pitfall 101,263; judge 181,171; 523,781 in all.
4. **Tier B ranks the judge gave:** Rank 1: vuejs.org SSR guide, SSR API, async components, helpers, lifecycle; blog.vuejs.org/posts/vue-3-5; `vuejs/core` `hydration.ts` and `hydrationStrategies.ts` at v3.5.47; nuxt.com/docs/4.x introduction, rendering, data fetching, routing. Rank 6: mokkapps.de.
5. **Proposed rules (none added):** Rank 1 `vuejs.org/`, `blog.vuejs.org/`, `nuxt.com/docs/`, repo rule `github.com/vuejs/core/`.
6. **Terms:** all 37 kept.
7. **Open conflicts (§6, `⚖️`):** what `swr: true` means (Nuxt example comment vs property list); how far `data-allow-mismatch="children"` reaches (API page "direct children" vs the source walking up parents). Settled by the source: mismatch "error" vs "warning" (both happen); whether Vue repairs every mismatch; whether `data-allow-mismatch` fixes or only silences. `useFetch` key rule: Nuxt docs (1) over dev.to (6).
8. **Left out for want of a source:** the public flag name `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__`; when `renderToString` settles beyond "a Promise"; a "same tree" condition for `useId`; the `cache` route rule; which releases ship PR #15092 and #16584; Nuxt's lazy-hydration syntax; the payload's shape. Not covered: Vite's SSR build, Router and Pinia on the server, Nuxt modules and deployment presets, Vapor in SSR.
9. **Lab requests:** production hydration and bound `:class`/`:attr` vs static attrs; `data-allow-mismatch="children"` on a grandparent; a comma list; how often the summary error is logged; `useId()` on both sides; issue #16583 (identical `v-html` replaced); Nuxt `swr: true`.

## Caller's checks (2026-12-16)

- `verdicts/round-1.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Tokens: orchestrator's own 200,567; with its agents, 724,348. Wall clock about 46 minutes.
- Lab (`research/vue/lab-2026-12-16/out/ssr-dev.txt`, `ssr-prod.txt`, `ssr-template-dev.txt`, `ssr-template-prod.txt`): with compiled templates, a mismatched bound `:data-v` and an `<input :value>` were set to the client's value in development and production builds, while a mismatched bound `:class` kept the server's value in both; with render functions (`h()`), neither class nor attribute was changed. So the judge's warning holds for bound attributes in compiled templates, not for `class`. `data-allow-mismatch="children"` on a grandparent silenced a grandchild's text mismatch; `"text,class"` silenced both; the summary error was logged once per loaded runtime; `useId()` gave `v-0`, `v-1` on both sides with no warning; identical `v-html` content still replaced the server's inner node. Nuxt `swr: true` not run (it needs a Nuxt build; left open).
- Promoted to `knowledge/vue/ssr/ssr-deep-dive.md`.
