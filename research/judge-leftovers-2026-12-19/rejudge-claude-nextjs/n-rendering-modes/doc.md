# Judge input: Re-judge of commit fe92d939 (Claude), rendering-modes-and-streaming.md: the Worked example and the probe-18 References entry (HEAD fcb9d8e5)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Rendering modes and streaming in Next.js 16
Doc D1: `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]

## [D1] Worked example
## Worked example
**Recorded run** (`probe-18`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). With `cacheComponents: true` and `partialPrefetching: true`, the probe builds `/blog` (static `<header><h1>Our Blog</h1></header>`, `'use cache'` `BlogPosts`, and `UserPreferences`, which awaits `cookies()` and then waits 300 ms, behind `<Suspense fallback={<p>Loading your preferences...</p>}>`) and two variants of `app/shop/[slug]/layout.js` with no `generateStaticParams`: Build A awaits `params` at the top of the layout; Build B passes the `params` promise into `<Suspense fallback={<p>Loading title...</p>}>`. The probe reads each `/blog` response chunk by chunk and notes in which chunk the fallback and the theme first appear:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18 1

# output (probe-18, exit 0, 16.6 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
--- build A (shop top-level await params): exit 1
Error: Route "/shop/[slug]": Next.js encountered uncached or runtime data during prerendering.
Export encountered an error on /shop/[slug]/page: /shop/[slug], exiting the build.
--- build B (blog + shop params in Suspense): exit 0
├ ◐ /blog                  15m      1y
└   /shop/[slug]
stream (no cookie): fallback in chunk 1 at 498 ms, theme in chunk 4 at 720 ms; shop files=[slug],[slug].html,[slug].meta,[slug].segments
result: blogShell=ok blogNoCookie=light blogFallbackFirst=true blogDarkCookie=dark shopTopAwaitExit=1 shopTopAwaitRuntimeData=true shopSuspenseExit=0 shopShell=ok shopStream=boots
```

The table records what next 16.5.2 did in that run ✅[^probe-18].

| Moment / variant | Observed outcome | Where it comes from |
|---|---|---|
| Prerendering `/blog` | `.next/server/app/blog.html` contained `Our Blog`, `Cached Post 1` and `Loading your preferences...`, and no `Your theme:` | Static header, cached component and Suspense fallback in the static shell ✅[^D1-caching] |
| `GET /blog` (no `theme` cookie) | The fallback arrived in an earlier chunk of the response than `Your theme: light` | `UserPreferences` ran at request time behind `<Suspense>` ✅[^D1-caching] |
| `GET /blog` (`Cookie: theme=dark`) | Streamed `Your theme: dark` | Cookie-specific content streamed per request ✅[^D1-caching] |
| `app/shop/[slug]/layout.js`, Build A | `next build` exited `1` with `Route "/shop/[slug]": Next.js encountered uncached or runtime data during prerendering` | A param not provided by `generateStaticParams` is runtime data, so a layout that awaits it at the top cannot be prerendered ✅[^D1-caching]; under Cache Components, this build then failed |
| `app/shop/[slug]/layout.js`, Build B | `next build` exited `0`; `.next/server/app/shop/[slug].html` held `Sidebar` and `Loading title...` (no `boots`); `GET /shop/boots` streamed `<h1>boots</h1>` | Passing the `params` promise into `<Suspense>` keeps siblings in the shell and streams the heading ✅[^D1-caching] |

## References

### D1: `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Cache Components, the static shell, runtime APIs, the validation insight, the blog and layout examples, bots, the config switches. [^D1-caching]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18/probes/probe-18.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18/probes/probe-18.js) — the `probe-18` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries the `/blog` shell check, both themes, whether the fallback came in an earlier response chunk than the theme, both builds' exit codes, whether Build A's message is the runtime-data message for `/shop/[slug]`, the shop shell check and the streamed heading; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-18]
