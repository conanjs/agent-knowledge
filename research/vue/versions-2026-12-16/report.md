# Run report: Vue versions and upgrade notes deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** round 1 PASS, 4.5 (citations 5, ranks 5, factual grounding 4, Diátaxis rigor 4). 79 of 79 claims checkable: 77 entail, 2 overstate (minor). One judge quote (C21) differs from the cache only by backticks around `createVaporApp()`.
2. **Warnings left (not patched after the PASS):** §3.6 item 2 says an all-Vapor app "uses" `createVaporApp()` (source: "can use"); §3.6 item 3 and §6.1 drop the limit that `.delegate` works only for "supported static events"; §5.3 sources its Suspense limit to the beta.1 notes under an "RC notes" heading; §4 shows code without output.
3. **Tokens of the agents it started:** taxonomy 91,983; ground-truth 120,958; practitioner 125,451; pitfall 163,638; judge 194,470; 696,500 in all.
4. **Tier B ranks the judge gave:** all 16 Rank 1 (vuejs.org, v2.vuejs.org, blog.vuejs.org, router.vuejs.org, nuxt.com/docs, nuxt.com/blog, the vuejs/core and vuejs/pinia repositories: changelogs, releases, `package.json`).
5. **Proposed rules (none added):** those hosts and path prefixes at Rank 1.
6. **Terms:** none dropped; "Vapor Mode" spelled as the sources spell it; "Extended LTS" and HeroDevs' "NES" treated as one offering.
7. **Open conflicts (§6):** the `codemod` version for the Nuxt 4 recipe (`0.18.7` in the upgrade guide, `@latest` in the 4.0 blog post); when Nuxt 3 support ended (blog: maintenance until end of January 2026; 3.x banner: end of life 31 July 2026). Settled by the later or higher-ranked source: Vapor "feature parity" (beta.1) vs the subset in rc.1; event delegation in rc.1 vs the rc.2 breaking change; Nuxt guide over a dev.to post.
8. **Left out:** the 3.5 release date (blog September 1, 2024 vs changelog 2024-09-03); a stale Nuxt line ("Q2 2025"); alien-signals memory and speed figures (only PR #12349, Rank 6); `vue-router` 5.7.1 and `nuxt` 4.7.1 (no saved page confirms them; the caller confirmed both from the GitHub releases pages on 2026-12-16, `research/vue/research-plan.md` §2); Router 5.0.0's date (2026-01-29 on its release page, per the caller). Not covered: a Pinia 3 → 4 command or code, Vapor bundle-size figures, whether Vue 3 has an LTS line, how 3.6 handles hydration mismatches.
9. **Lab requests:** `watch(count)` on a destructured prop; `Teleport defer`; `useId()` on both sides; Vapor `.delegate` with an ancestor's `stopPropagation()` and `getCurrentInstance()`; `require('pinia')` from CommonJS on Node.js 24; Pinia 4.1.0 installed without `@vue/devtools-api`.

## Caller's checks (2026-12-16)

- `verdicts/round-1.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Tokens: orchestrator's own 237,465; with its agents, 933,965. Wall clock about 47 minutes.
- Lab: `out/sfc.txt` (compile error for `watch(destructuredProp)`), `out/components.txt` (`defer`), `out/ssr-dev.txt` (`useId`), `out/pinia-cjs.txt` (`require('pinia')` worked on Node.js 24.22.1 through `require(esm)`; the package is `"type": "module"` with `exports["."] = "./dist/pinia.js"`), `out/pinia-peer-install.txt` (npm 11.19.1 installed `@vue/devtools-api` 8.2.1 itself as a peer). Vapor delegation not run.
- Promoted to `knowledge/vue/versions-deep-dive.md`.
