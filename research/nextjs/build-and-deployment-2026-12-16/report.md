# Run report: Next.js 16 build, run and upgrade

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdict:** round 1 PASS, 4.5 (citation integrity 5, rank compliance 5, factual grounding 4, structure 4). 69 of 69 checked claims checkable: 68 entail, 1 overstates. The judge checked all 51 claims of the Summary and sections 1–5 and 18 of the 28 in section 6. No patch round.
- **Tokens:** taxonomy 74,468; ground-truth 120,461; practitioner 106,876; pitfall 95,189; judge 173,141; 570,135 for these agents (the orchestrator's own share not included).
- **Warning left:** section 6.5 says the guide "says to provide a cache handler and disable in-memory caching"; the page says you "can configure" it. Sections 4.1 and 4.5 show commands and config without run output.
- **Tier B ranks:** the judge rates `nextjs.org/blog/nextjs-across-platforms` Rank 4 (the doc says 1; cited only in section 1, so no breach). Accepted as written: other nextjs.org pages 1, the CVE-2025-29927 post-mortem 4, react.dev 1, intersol.si and upstash.com 4.
- **Proposed rules (none added; V decides):** `nextjs.org/docs/` Rank 1, `react.dev/learn/` Rank 1.
- **Terms:** all 26 kept. "Build Adapters API" (upgrade guide) and "Deployment Adapter API" (deploying page) name the same feature; the doc uses the second.
- **Conflicts:** none open. Settled by a Rank 1 source, the losing side in section 6: the Proxy runtime (Node.js only), the React Compiler's build pipeline and cost, Node.js "20+" versus 20.9.0, what the default cache does on several instances.
- **Quote check:** 1 found, 0 missing.
- **Left out for want of a source:** "16.5.2 is the latest release"; a size or duration limit for `proxy.ts`; real codemod output; `cacheHandler` method signatures and the `adapterPath` reference; a write-up of Kubernetes rolling deploys with `deploymentId`.
- **Not covered:** rendering, routing and the caching directives (sibling runs); the Pages Router beyond upgrade notes.
- **Probes:** none (probe containers have no network). The saved Upstash page holds text addressed to AI agents; worker and judge ignored it.

## Caller's checks (2026-12-16)

- `verdicts/round-1.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Edits after the PASS, made in `knowledge/`: the §6.5 sentence reworded to "can configure"; in the pre-commit review, a cloud vendor named as an example replaced by neutral descriptions, one abbreviations line added to the Summary. No judge saw these edits.
