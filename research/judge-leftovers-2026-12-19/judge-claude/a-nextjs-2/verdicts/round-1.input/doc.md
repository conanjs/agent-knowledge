# Judge input: T-y3dtyh scope A, Next.js part 2: claims added or changed since round 1 of the 2026-12-19 typed-docs judge, current text (HEAD 4a898a34)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Next.js 16 caching, revalidation and Server Function reference
Doc D1: `knowledge/nextjs/data-and-caching/caching-and-revalidation-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D1] Catalog
…
| What | Before 15 | 15, and 16 without Cache Components | 16 with Cache Components |
|---|---|---|---|
…
| A `fetch` with no `cache` option | — | In 16 without Cache Components: fetched once during `next build` if it is reachable before any Request-time API is used; discovered after one, it runs on every request ✅[^D1-prev-model] | For a component that requires fresh data on every request: no `use cache`, and a `<Suspense>` boundary with a fallback around it ✅[^D1-caching] |
…
| Page segments in the Client Cache | The guide to 15 words the change as "no longer reused" ✅[^D1-upgrade-15] | Not reused on `<Link>` or `useRouter` navigation; still reused on browser back/forward navigation and for shared layouts; `staleTimes` opts pages back in (the guide's example sets `experimental.staleTimes` to `dynamic: 30`, `static: 180`) ✅[^D1-upgrade-15] | In 16: pages are not cached by default but are reused during browser back/forward navigation; the duration is set globally with `staleTimes`, or per route with the `stale` property of `cacheLife` (recommended), which requires `cacheComponents` ✅[^D1-glossary] ✅[^D1-cachelife] |
| Layouts and loading states in the Client Cache | — | Still cached and reused on navigation ✅[^D1-upgrade-15] | In 16: served without a server request during client-side navigation ✅[^D1-glossary] |
| Reading `cookies()`, `headers()` or `searchParams` | — | In 16 without Cache Components: opts the whole route into dynamic rendering ✅[^D1-migrating] | Outside a `<Suspense>` boundary the migration guide calls it the blocking-prerender-runtime insight ✅[^D1-migrating]; for the pages that call it an error, see Lookup notes. Inside one, the rest of the page prerenders as a static shell ✅[^D1-migrating] |
| Route segment config `dynamic`, `revalidate`, `fetchCache` | — | In 16 without Cache Components: available on a Page, Layout or Route Handler ✅[^D1-prev-model] | A segment that still exports one of them errors ✅[^D1-migrating] |
| Route `revalidate` default | — | In 16 without Cache Components: `false`; a heuristic caches the `fetch` requests that set `'force-cache'` or are discovered before a Request-time API is used ✅[^D1-prev-model] | Replaced by `cacheLife` inside a `use cache` scope ✅[^D1-migrating] |
…
| Pages in development | — | In 16 without Cache Components: always rendered on demand and never cached ✅[^D1-prev-model] | — |
…
All rows ✅[^D1-cachelife].
…
| Item | Rule |
|---|---|
…
| `revalidate` | After this time, the next request triggers a background refresh: the server serves the cached version immediately, if one is available, and regenerates in the background; if omitted, 15 minutes |
…
| API | Form | May be called in | Effect on cached data |
|---|---|---|---|
…
| `updateTag` | Used as `updateTag('posts')` ✅[^D1-migrating] | Not available in a Route Handler; use `revalidateTag` there ✅[^D1-migrating] ✅[^D1-revalidate-tag]. Which Server Functions may call it: the pages differ (Lookup notes) | Expires the tag, so the next request waits for fresh data instead of serving stale content ✅[^D1-migrating] |
…
All rows ✅[^D1-use-cache] unless another source is marked.
…
| Item | Rule or value |
|---|---|
…
| APIs restricted to Server Actions | `refresh` ✅[^D1-next16]; for `updateTag` the pages differ on whether any Server Function may call it (Lookup notes) |

## [D1] Lookup notes
…
- **A tag over 256 characters is skipped with only a console warning** ✅[^D1-cache-tag]: it is never assigned to cached data, so revalidating it does nothing ✅[^D1-revalidate-tag].
…
- **Error or insight.** With Cache Components, a `cookies()`, `headers()` or `searchParams` read outside `<Suspense>` is the `blocking-prerender-runtime` insight in the migration guide ✅[^D1-migrating] (Rank 1), while other Rank 1 pages call it an error: `nextjs/rendering-and-routing/client-cache-and-request-time-data.md` (Edge cases) cites them and records the two sides as an open conflict, with a lab observation on next 16.5.2.
…
- **Where `updateTag` may be called: ⚖️ open conflict between two Rank 1 pages; a lab run on next 16.5.2 observed five call sites (below), which is an observation, not a Rank 1 settlement.** The migration guide: only from a Server Action, and calling it elsewhere throws ✅[^D1-migrating] (Rank 1). The `cacheTag` reference: only available inside Server Functions ✅[^D1-cache-tag] (Rank 1). The two terms are not defined as the same thing (see the naming conflict in `nextjs/data-and-caching/server-functions.md`), and no page read for this doc settles which wording is exact. In the lab run (`cacheComponents: true`, `next build` and `next start`, a `'use cache'` function tagged with `cacheTag`), `updateTag` did not throw and the tagged data was refreshed, both in the page that made the call and on the next requests, when the Server Function was bound to `<form action>`, called directly from a client `onClick` handler, or called inside `startTransition` ✅[^D1-lab]. It threw in a Route Handler, with `updateTag can only be called from within a Server Action. To invalidate cache tags in Route Handlers or other contexts, use revalidateTag instead.`, and during a Server Component render, with ``Route "/render-call": `updateTag("stamp")` can't be called during render. Call it from a Server Action or Route Handler instead.``; in both cases the data was not refreshed ✅[^D1-lab]. The render-time message names Route Handlers, where the call threw. Not run: inside a `'use cache'` function, in Proxy, inside `after()`, and in `next dev`.

## References

### D1: `nextjs/data-and-caching/caching-and-revalidation-reference.md`
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 4; raw output in `out/4-build-cache-app.txt`, `out/4-update-tag-run.txt` and the server log `out/4-next-start-log.txt`; the lines of next's `revalidate.js` that throw are in `out/source-excerpts.txt`): next 16.5.2 (Turbopack) with `cacheComponents: true`, react and react-dom 19.3.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It called `updateTag` from a form action, a direct client call, a call inside `startTransition`, a Route Handler and a Server Component render, and compared the tagged stamp before and after. `next dev` and the other call sites were not run. Backs: Lookup notes (where `updateTag` may be called). [^D1-lab]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: the two models, defaults with Cache Components. [^D1-caching]
- [Caching and Revalidating (Previous Model)](https://nextjs.org/docs/app/guides/caching) — Next.js docs, 2026. Rank 1. Backs: previous-model defaults, segment config, `unstable_cache` tags. [^D1-prev-model]
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: Client Cache duration and invalidation. [^D1-glossary]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: `use cache` rules, cache key, serialization, constraints, platform support, version history. [^D1-use-cache]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: signature, profiles, call sites, tag rules. [^D1-revalidate-tag]
- [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) — Next.js docs, 2026. Rank 1. Backs: 128 tags per call, 256 characters, idempotent and multiple tags, the `updateTag` call-site wording. [^D1-cache-tag]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: preset profiles, properties and rules, prerender thresholds, nesting, Client Cache effects. [^D1-cachelife]
- [How to upgrade to version 15 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-15.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the 15 changes of defaults. [^D1-upgrade-15]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: defaults with Cache Components, `updateTag`, Route Handler and runtime rules, persistence. [^D1-migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: `refresh()`. [^D1-next16]
