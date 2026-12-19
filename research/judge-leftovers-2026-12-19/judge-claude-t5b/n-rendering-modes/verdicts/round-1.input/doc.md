# Judge input: Judge of commit dd669f91 (Antigravity), rendering-modes-and-streaming.md: every claim the commit added or changed in the Worked example and the probe-18 References entry (HEAD e7f66f6f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Rendering modes and streaming in Next.js 16
Doc D1: `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]

## [D1] Worked example
**Recorded run** (`probe-18`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). With `cacheComponents: true` and `partialPrefetching: true`, the probe builds `/blog` (static `<header><h1>Our Blog</h1></header>`, `'use cache'` `BlogPosts`, and `UserPreferences` reading `cookies()` after a 300 ms delay behind `<Suspense fallback={<p>Loading your preferences...</p>}>`) and two variants of `app/shop/[slug]/layout.js` with no `generateStaticParams`: Build A awaits `params` at the top of the layout; Build B passes the `params` promise into `<Suspense fallback={<p>Loading title...</p>}>`:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/worked-nextjs-antigravity 1

# output (probe-18, exit 0, 27.2 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
--- build A (shop top-level await params): exit 1
Error: Route "/shop/[slug]": Next.js encountered uncached or runtime data during prerendering.
Export encountered an error on /shop/[slug]/page: /shop/[slug], exiting the build.
--- build B (blog + shop params in Suspense): exit 0
├ ◐ /blog                  15m      1y
└   /shop/[slug]
stream timings (no cookie): fallbackMs=604 themeMs=836; shop files=[slug],[slug].html,[slug].meta,[slug].segments
result: blogShell=ok blogNoCookie=light blogDarkCookie=dark shopTopAwaitExit=1 shopSuspenseExit=0 shopShell=ok shopStream=boots
```

The table records what next 16.5.2 did in that run ✅[^probe-18].

| Moment / variant | Observed outcome | Where it comes from |
|---|---|---|
| Prerendering `/blog` | `.next/server/app/blog.html` contained `Our Blog`, `Cached Post 1` and `Loading your preferences...`, and no `Your theme:` | Static header, cached component and Suspense fallback in the static shell ✅[^D1-caching] |
| `GET /blog` (no `theme` cookie) | The fallback chunk arrived at `604 ms`, then `Your theme: light` streamed at `836 ms` | `UserPreferences` ran at request time behind `<Suspense>` ✅[^D1-caching] |
| `GET /blog` (`Cookie: theme=dark`) | Streamed `Your theme: dark` | Cookie-specific content streamed per request ✅[^D1-caching] |
| `app/shop/[slug]/layout.js`, Build A | `next build` exited `1` (`runtime data during prerendering`) | Unprovided `params` cannot be awaited at the top of the layout ✅[^D1-caching] |
| `app/shop/[slug]/layout.js`, Build B | `next build` exited `0`; `.next/server/app/shop/[slug].html` held `Sidebar` and `Loading title...` (no `boots`); `GET /shop/boots` streamed `<h1>boots</h1>` | Passing the `params` promise into `<Suspense>` keeps siblings in the shell and streams the heading ✅[^D1-caching] |

Reading `cookies()` in `UserPreferences` does not opt the whole route into dynamic rendering, the way the previous rendering model did ✅[^D1-caching].

## References

### D1: `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Cache Components, the static shell, runtime APIs, the validation insight, the blog and layout examples, bots, the config switches. [^D1-caching]
- [`research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-18.js`](../../../research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-18.js) — `probe-18`, verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network), 2026-12-19; result in `verdicts/round-1.harness.json`. Backs: Worked example. [^probe-18]
