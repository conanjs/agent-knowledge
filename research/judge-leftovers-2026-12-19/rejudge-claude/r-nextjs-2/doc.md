# Judge input: Re-judge of commit fdeb9fbd (phase-3 patches), Next.js part 2: every claim the commit added or changed in the caching and revalidation reference, current text (HEAD fdeb9fbd)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Next.js 16 caching, revalidation and Server Function reference
Doc D1: `knowledge/nextjs/data-and-caching/caching-and-revalidation-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D1] Catalog
…
All rows ✅[^D1-cachelife].

| Item | Rule |
|---|---|
| `stale` | How long the client can use cached data without checking the server; if omitted, the `default` profile's `stale` value (5 minutes unless changed through `staleTimes.static` or by redefining `default` in `next.config.ts`) |
| `revalidate` | After this time, the next request triggers a background refresh: the server serves the cached version immediately, if one is available, and regenerates in the background; if omitted, the `default` profile's `revalidate` value (15 minutes unless `default` is redefined in `next.config.ts`) |
| `expire` | After this time with no requests, the next one waits for fresh content; if omitted, the `default` profile's `expire` value (never expires unless `default` is redefined in `next.config.ts`) |

## [D1] Lookup notes
…
- **Error or insight.** This reference cites the migration guide's description only: with Cache Components, a `cookies()`, `headers()` or `searchParams` read outside `<Suspense>` is the `blocking-prerender-runtime` insight ✅[^D1-migrating] (Rank 1). For the error-message pages, their citations and the open conflict with this wording, see `nextjs/rendering-and-routing/client-cache-and-request-time-data.md` (Edge cases), which also records a lab observation on next 16.5.2.
…
- **Where `updateTag` may be called: ⚖️ open conflict between two Rank 1 pages; a lab run on next 16.5.2 observed five call sites (below), which is an observation, not a Rank 1 settlement.** The migration guide: only from a Server Action, and calling it elsewhere throws ✅[^D1-migrating] (Rank 1); the Next.js 16 release post and `revalidateTag` reference also place `updateTag` in Server Actions ✅[^D1-next16][^D1-revalidate-tag] (Rank 1). The `cacheTag` reference: only available inside Server Functions ✅[^D1-cache-tag] (Rank 1). The two terms are not defined as the same thing (see the naming conflict in `nextjs/data-and-caching/server-functions.md`), and no page read for this doc settles which wording is exact.

  Lab conditions: next 16.5.2, `cacheComponents: true`, `next build` and `next start`, a `'use cache'` function tagged with `cacheTag`. All five rows are observations from that run ✅[^D1-lab].

  | Call site | Threw? | Tagged data refreshed? | Message |
  |---|---|---|---|
  | Server Function bound to `<form action>` | No | Yes, in the calling page and on the next requests | — |
  | Server Function called directly from a client `onClick` handler | No | Yes, in the calling page and on the next requests | — |
  | Server Function called inside `startTransition` | No | Yes, in the calling page and on the next requests | — |
  | Route Handler | Yes | No | `updateTag can only be called from within a Server Action. To invalidate cache tags in Route Handlers or other contexts, use revalidateTag instead.` |
  | Server Component render | Yes | No | ``Route "/render-call": `updateTag("stamp")` can't be called during render. Call it from a Server Action or Route Handler instead.`` |

  The render-time message names Route Handlers, where the call threw. Not run: inside a `'use cache'` function, in Proxy, inside `after()`, and in `next dev`.

## References

### D1: `nextjs/data-and-caching/caching-and-revalidation-reference.md`
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 4; raw output in `out/4-build-cache-app.txt`, `out/4-update-tag-run.txt` and the server log `out/4-next-start-log.txt`; the lines of next's `revalidate.js` that throw are in `out/source-excerpts.txt`): next 16.5.2 (Turbopack) with `cacheComponents: true`, react and react-dom 19.3.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It called `updateTag` from a form action, a direct client call, a call inside `startTransition`, a Route Handler and a Server Component render, and compared the tagged stamp before and after. `next dev` and the other call sites were not run. Backs: Lookup notes (where `updateTag` may be called). [^D1-lab]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: signature, profiles, call sites, tag rules. [^D1-revalidate-tag]
- [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) — Next.js docs, 2026. Rank 1. Backs: 128 tags per call, 256 characters, idempotent and multiple tags, the `updateTag` call-site wording. [^D1-cache-tag]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: preset profiles, properties and rules, prerender thresholds, nesting, Client Cache effects. [^D1-cachelife]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: defaults with Cache Components, `updateTag`, Route Handler and runtime rules, persistence. [^D1-migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: `refresh()` and the Server Actions-only `updateTag` wording. [^D1-next16]
