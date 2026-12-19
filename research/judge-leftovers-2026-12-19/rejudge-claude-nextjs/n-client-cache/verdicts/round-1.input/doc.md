# Judge input: Re-judge of commits fe92d939 and fcb9d8e5 (Claude), client-cache-and-request-time-data.md: the Worked example's probe-17 table and the probe-17 References entry (HEAD fcb9d8e5)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Client Cache stale times and request-time data in Next.js 16
Doc D1: `knowledge/nextjs/rendering-and-routing/client-cache-and-request-time-data.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "harness probe 2026-12-19 in a browser: next 16.5.2 driven by Chromium headless shell 161.0.8219.4 with Playwright 1.66.1 (image kb-probe-browser1:1.66.1)"]

## [D1] Worked example
## Worked example
**Recorded run** (`probe-17`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). With `cacheComponents: true` and `partialPrefetching: true` set together in `next.config.js` (as the `cacheComponents` page shows ✅[^D1-cc]), the probe runs three `next build`s on the JavaScript form of the artifact page above: Build A keeps `await connection()` inside `<Suspense fallback={<p>Drawing…</p>}>` and checks `.next/server/app/index.html` plus two `GET /` requests under `next start`; Build B removes `<Suspense>`; Build C replaces `connection()` with `unstable_noStore()` inside `<Suspense>`:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17 1

# output (probe-17, exit 0, 25.1 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
--- build A (connection + Suspense): exit 0
┌ ◐ /
req1=0.15497079074464626 req2=0.5958964098876375
--- build B (connection without Suspense): exit 1
Error: Route "/": Next.js encountered uncached or runtime data during prerendering.
- [cache] For uncached data (`fetch`, database calls): cache the access with `"use cache"` (does not apply to `connection()`)
- [block] Set `export const instant = false` to allow a blocking route
Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
--- build C (unstable_noStore with cacheComponents): exit 1
Error: Route "/": Next.js encountered the unstable value `Math.random()` while prerendering.
Learn more: https://nextjs.org/docs/messages/blocking-prerender-random
result: buildA exit=0 routePartial=true shellHasFallback=true shellHasNumber=false reqsDiffer=true; buildB exit=1 blockingDynamic=true cacheFixNotForConnection=true; buildC exit=1 blockingRandom=true mathRandom=true
```

The table records what next 16.5.2 did in that run ✅[^probe-17].

| Moment / variant | Observed outcome | Rule explained by the docs |
|---|---|---|
| Build A (`connection()` in `<Suspense>`) | `next build` exited `0`, route `/` was `◐`; `.next/server/app/index.html` held `<h1>Today</h1>` and `Drawing…` and no `Your number:` | Rendering stops at `await connection()`, and the nearest fallback ships in the static shell ✅[^D1-conn] |
| Two `GET /` requests (`next start`) | Returned two different random numbers after `Your number:` | Code after `connection()` runs at request time ✅[^D1-conn] |
| Build B (`<Suspense>` removed) | `next build` exited `1` with `blocking-prerender-dynamic`, stating the `[cache]` fix does not apply to `connection()` | Without a boundary, navigations block and Cache does not apply to `connection()` ✅[^D1-bpd] |
| Build C (`unstable_noStore()` in `<Suspense>`) | `next build` exited `1` with `blocking-prerender-random` pointing at `Math.random()` | `unstable_noStore()` did not defer `Math.random()` under Cache Components; the guide's replacement is `connection()` plus `<Suspense>` ✅[^D1-mig] |

## References

### D1: `nextjs/rendering-and-routing/client-cache-and-request-time-data.md`
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17/probes/probe-17.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17/probes/probe-17.js) — the `probe-17` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries each build's exit code, Build A's route marker, shell and request checks, and whether the Build B and Build C messages name `blocking-prerender-dynamic` (with the `[cache]` fix not applying to `connection()`) and `blocking-prerender-random` (with `Math.random()`); the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17/verdicts/round-1.harness.json`. Backs: Worked example (first part). [^probe-17]
- [connection](https://nextjs.org/docs/app/api-reference/functions/connection) — Vercel (Next.js docs), 2026. Rank 1. Backs: `connection()` purpose, signature, scope, use with Cache Components, `io()`. [^D1-conn]
- [cacheComponents](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents) — Vercel (Next.js docs), 2026. Rank 1. Backs: dynamic by default, the static HTML shell, the flag with `partialPrefetching`. [^D1-cc]
- [Migrating to Cache Components (docs source at v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel, 2026. Rank 1. Backs: validation, `force-dynamic`, `unstable_noStore`, segment configs, insights, `instant = false`. [^D1-mig]
- [Next.js encountered uncached data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-dynamic) — Vercel (Next.js docs), 2026. Rank 1. Backs: blocking navigations, uncached-data fixes, `connection()` scope, `instant = false`, gotchas. [^D1-bpd]
