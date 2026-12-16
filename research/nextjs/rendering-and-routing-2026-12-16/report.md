# Run report: Next.js 16 rendering and routing

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdicts:** round 1 FAIL, 4.0 (citation integrity 5, rank compliance 3, factual grounding 4, structure 4): under KB-17, §5 stated the upgrade guide's "every parallel route slot needs `default.js`" as fact while the same-rank parallel routes reference lists exceptions. Patched with 4 smaller findings, and a soft versus hard navigation run added as §4.6. Round 2 PASS, 4.5 (5, 5, 4, 4): 80 claims, all checkable, 77 entail, 3 overstate. No probes. Quote check: all 3 found in both rounds.
- **Warnings left:** §3.5 "prefetches again" on hover (page: "will attempt to prefetch it again"); §6 Client Components "are also rendered" on the server (glossary: "can also be rendered"); §6 drops the "could be prerendered but isn't" condition on falling back to dynamic rendering; §4 restates the docs' examples instead of observed runs.
- **Tokens:** taxonomy 81,725; ground-truth 125,750; practitioner 83,817; pitfall 84,216; judges 174,313 and 198,038; 747,859 for these agents (the orchestrator's own share not included).
- **Tier B ranks:** 9 nextjs.org and react.dev pages Rank 1; the Vercel blog post Rank 4.
- **Proposed rules (none added; V decides):** Rank 1 for `nextjs.org/docs/` and `react.dev/reference/`.
- **Terms:** "client router cache" became "Client Cache", "Static rendering" became "Prerendering", "Runtime rendering" became "Dynamic rendering" (the 16.5.2 glossary lists each pair as synonyms); "runtime APIs" (Caching page) kept next to "Request-time APIs" (glossary), whose lists differ (`params` in one, `draftMode()` in the other); React's "module dependency tree" is the Next.js "module graph".
- **Conflicts:** none open. The `default.js` question is settled by the parallel routes reference; 13 other recorded conflicts were version- or flag-dependent and are explained in §6.
- **Left out for want of a source:** a build failure (not only the dev-overlay insight) when uncached data is read outside `<Suspense>`; the `dynamicParams` default; the `staleTimes` defaults; `searchParams` in a layout; whether `(..)` matches route segments or folders; the `connection()` reference; that "Client Cache" is the old "Router Cache".
- **Not covered:** the Streaming guide, the Server and Client Boundary guide, the Migrating to Cache Components guide, the 16.1–16.3 and 16.5 release posts, real `next build` output.
- **Tool notes:** stage 1 ran with `--cap 6`; `fetch-source.mjs` rewrites the whole `sources.json`, so parallel workers erased some entries: two saved pages (dynamic-routes.mdx, route.mdx) are in the cache folder without an entry.

## Caller's checks (2026-12-16)

- `verdicts/round-2.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Edits after the PASS, made on promotion to `knowledge/`: the three overstating sentences under "Warnings left" reworded to their source. No judge saw these edits.
- Further edits in the pre-commit review: a pointer from the two request-time API lists to the open conflict recorded in `caching-layers.md`; three reference titles corrected to the saved pages; one abbreviation spelled out.
