---
schema: knowledge-doc/v1
type: concept
topic: nextjs/data-and-caching
status: verified
applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, revalidation, revalidatetag, updatetag, revalidatepath, refresh, cachelife, cachetag, stale-while-revalidate, client-cache]
derived-from: [nextjs/data-and-caching/data-and-caching-deep-dive.md]
ranked-sources: true
---

# Revalidation in Next.js 16

## Summary
**TL;DR:** Cached data becomes fresh again in two ways: on a schedule, through the `revalidate` and `expire` times of its `cacheLife` profile, or on demand, through tags ✅[^use-cache]. On demand, the choice is about who must see the change: `updateTag` in a Server Action gives read-your-writes, so the user sees their own change right away, while `revalidateTag(tag, profile)` serves stale content while fresh data loads in the background ✅[^upgrade-16]. When `updateTag`, `revalidatePath` or `refresh` runs, the action's own response carries the re-rendered page; `revalidateTag` with a stale-while-revalidate profile skips that re-render ✅[^server-actions].
**Use this when:** a user does not see their own edit after saving, a webhook must refresh content, you pick between `updateTag`, `revalidateTag`, `revalidatePath` and `refresh`, or you upgrade code that calls `revalidateTag` with one argument.
**Not this doc:** signatures, call sites, profile values and limits as tables → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; the layers being revalidated → `nextjs/data-and-caching/caching-layers.md`; tag invalidation across several server instances → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`.

## Problem
"Revalidate" sounds like "refresh now", and for `revalidateTag` that is wrong: calling it marks the tagged data as stale, and the next request for that data starts a revalidation and is served stale content while it runs ✅[^revalidate-tag]. A form that saves a profile and then calls `revalidateTag('profile', 'max')` can therefore show the old profile to the very user who just changed it. The opposite mistake costs speed: expiring everything immediately when readers could have been served the cached copy for a moment longer.

## Mental model
**Analogy:** a library with one popular reference book. Time-based expiry is the rule "order the new edition every year". `revalidateTag` puts a sticker on the cover, "outdated": the next reader's request places the order for a new edition. Within the stale-serving window, readers keep borrowing the old copy until the new edition arrives; after that window expires, a reader waits for the new edition. `updateTag` is the librarian taking the book off the shelf at once: the next reader waits at the desk and gets the new edition. `refresh` reprints nothing; it only tells the reader standing at the desk to look at the notice board again.

**Artifact:** a tagged cached function and the two ways to invalidate it, following the `use cache` reference and the migration guide ✅[^use-cache] ✅[^migrating]:
```ts
// lib/data.ts
import { cacheLife, cacheTag } from 'next/cache'
export async function getProducts() {
  'use cache'
  cacheLife('hours')      // time-based: the schedule
  cacheTag('products')    // on-demand: the label
  return (await fetch('https://api.example.com/products')).json()
}

// app/actions.ts — the user's own write
'use server'
import { updateTag } from 'next/cache'
export async function updateProduct() {
  await db.products.update(/* ... */)
  updateTag('products')                 // the next read waits for fresh data
}

// app/api/webhook/route.ts — a change made elsewhere
import { revalidateTag } from 'next/cache'
export async function POST() {
  revalidateTag('products', 'max')      // stale-while-revalidate
  return Response.json({ ok: true })
}
```
**Stale-while-revalidate (SWR)** means: answer with the old copy now, fetch a new one in the background. The **Client Cache** is the browser's in-memory store of visited and prefetched routes.

## How it works
Four actors take part:
- **The cache entry** — its job: hold a result with a lifetime and labels, via `cacheLife` and `cacheTag`.
- **The caller that knows about a change** (a Server Action, or a Route Handler called by a webhook) — its job: say which data is outdated, via `updateTag`, `revalidateTag`, `revalidatePath` or `refresh`.
- **The Next.js server** — its job: regenerate entries, and decide whether a request gets the old copy or waits.
- **The client router** — its job: keep or drop its Client Cache, and commit a re-rendered page when the response carries one.

1. **Time-based.** A profile has three timings: `stale`, how long the client can use cached data without checking the server; `revalidate`, after which the next request triggers a background refresh; and `expire`, after which, with no requests in between, the next one waits for fresh content ✅[^cachelife]. If `cacheLife` is not called, the `default` profile is used ✅[^cachelife]. The docs recommend an explicit `cacheLife` in every `use cache` scope, so the behaviour is clear at the call site ✅[^use-cache].
2. **Labelling.** Tags must first be assigned to cached data: with `cacheTag` inside a function or component that has the `'use cache'` directive, or with the `next.tags` option of `fetch` ✅[^revalidate-tag]. The two approaches, time and tags, are not mutually exclusive and are often paired: a blog post that changes only when its author edits it can use a long profile like `max` with a tag, and be invalidated when the post is saved ✅[^use-cache].
3. **`revalidateTag(tag, profile)`.** It marks the tagged data as stale. The second argument sets how long stale content may be served; past that, a request blocks until the revalidation completes. With the recommended `"max"` profile, a one-year window, requests are always served stale content while the revalidation runs ✅[^revalidate-tag]. A revalidation is triggered by a request, not by the call, so pages using the tag revalidate as they are visited rather than all at once ✅[^revalidate-tag].
4. **`updateTag(tag)`.** An API with read-your-writes semantics, called after a mutation: it expires the data and immediately refreshes it within the same request ✅[^upgrade-16]. The upgrade guide calls it Server Actions-only ✅[^upgrade-16], while the `cacheTag` reference says it is only available inside Server Functions ✅[^cache-tag] (Edge cases). The next read, including the route re-render that ships with the action's response, waits for fresh data ✅[^server-actions].
5. **`revalidatePath(path)`.** It invalidates by URL path; the guide suggests it when one route is affected and tagging is overkill ✅[^server-actions]. Called in a Server Function, it updates the UI immediately if the affected path is being viewed; called in a Route Handler, it marks the path, and the revalidation is done on the next visit to it ✅[^revalidate-path].
6. **`refresh()`.** It refreshes the client router from within a Server Action and does not revalidate tagged data ✅[^mutating]. The release post describes it as refreshing uncached data only, without touching the cache, for data such as notification counts shown elsewhere on the page ✅[^next16].
7. **What the current response carries.** When a Server Action triggers an immediate revalidation, Next.js runs the action and then re-renders the current route on the server within one HTTP request, and the response holds both the action's return value and a newly rendered RSC (React Server Components) Payload ✅[^server-actions]. A re-render is included when the action calls `updateTag` or `revalidatePath`, calls `revalidateTag` with a profile that resolves to `expire: 0`, calls `refresh`, sets or deletes a cookie, or calls `redirect` ✅[^server-actions]. `revalidateTag` with a stale-while-revalidate profile is the exception: it marks the tag for background refresh, and the page reflects the change on a later read ✅[^server-actions].
8. **What happens to the Client Cache.** Called from a Server Action, `revalidatePath`, `updateTag`, and `revalidateTag` with a profile that resolves to `expire: 0` clear prefetched routes and the pages kept for back/forward navigation; `refresh` clears the pages kept for back/forward navigation and keeps other prefetched routes; `revalidateTag` with a nonzero `expire`, such as `'max'`, leaves the Client Cache unchanged ✅[^cachelife]. A call from a Route Handler invalidates server-side cached data without immediately refreshing an open page's Client Cache ✅[^revalidate-tag].
9. **Choosing.** The upgrade guide gives `revalidateTag` to content where a slight delay in updates is acceptable, such as blog posts, product catalogs or documentation ✅[^upgrade-16]. The `cacheTag` reference gives `updateTag` to read-your-own-writes scenarios, such as forms and other user-triggered mutations, and `revalidateTag` to cases where serving stale data during a background revalidation is acceptable, or where the call comes from a Route Handler or another context ✅[^cache-tag].

## Worked example
**Recorded run** (`probe-13`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). With `cacheComponents: true` and `partialPrefetching: true`, `getProducts()` uses `'use cache'`, `cacheLife('hours')` and `cacheTag('products')` to fetch from an in-process mock HTTP server returning `catalog-v<n>` (starting at `v1`). The probe builds `/products`, invokes the Server Action `updateProduct` (which bumps the backend to `v2` and calls `updateTag('products')`) via direct `POST` with `Next-Action` and `Accept: text/x-component`, bumps to `v3` and calls `POST /api/webhook/swr` (`revalidateTag('products', 'max')`), then bumps to `v4` and calls `POST /api/webhook/expire` (`revalidateTag('products', { expire: 0 })`):

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13 1

# output (probe-13, exit 0, 14.6 s):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build exit: 0, buildApiHits: 1
before: g1=v1 g2=v1 apiHits=1
updateTag: status=200 revalidatedHdr=1 bodyV=v2 nextGet=v2 apiHits=2
swr: webhook={"ok":true} hitsDelta=0 firstGet=v2 apiHitsAfterWait=3 laterGet=v3
expire0: webhook={"ok":true} hitsDelta=0 firstGet=v4 apiHits=4
result: build exit=0 buildApiHits=1; initial=v1 cached=v1 apiHits=1; updateTag status=200 revalidatedHdr=1 actionBody=v2 nextGet=v2 apiHits=2; swr webhookOkTrue=true webhookHitsDelta=0 firstGet=v2 apiHitsAfterWait=3 laterGet=v3; expire0 webhookOkTrue=true webhookHitsDelta=0 firstGet=v4 apiHits=4
```

In the `result:` line, `webhookOkTrue=true` means that the webhook's response body was exactly `{"ok":true}`.

Observed in next 16.5.2 in that run ✅[^probe-13].
- **Baseline:** `next build` called `/products` once (`buildApiHits: 1`), and two `GET /products` requests returned `catalog-v1` with `apiHits=1` (cached).
- **A. `updateTag('products')` (own write):** `POST /products` returned HTTP `200` with `x-action-revalidated: 1`, its own response body already contained `catalog-v2` (single roundtrip ✅[^server-actions]), and `apiHits` rose to `2`. Called from a Server Action, `updateTag` also clears prefetched routes and the pages kept for back/forward navigation from the Client Cache ✅[^cachelife]; `probe-13` runs no browser, so this was not observed here.
- **B. `revalidateTag('products', 'max')` (webhook SWR):** `POST /api/webhook/swr` returned `{"ok":true}` with `hitsDelta=0` (nothing regenerated on the webhook call ✅[^revalidate-tag]). The first `GET /products` returned stale `catalog-v2` and triggered background revalidation (`apiHitsAfterWait=3` after 500 ms); the next `GET /products` returned `catalog-v3`. Route Handler calls invalidate server-side cached data without immediately refreshing an open page's Client Cache ✅[^revalidate-tag]; `probe-13` runs no browser, so this was not observed here.
- **C. `revalidateTag('products', { expire: 0 })` (webhook, no stale):** `updateTag` is not available in a Route Handler ✅[^revalidate-tag] ✅[^migrating]. `POST /api/webhook/expire` returned `{"ok":true}` with `hitsDelta=0`, and the immediately following `GET /products` returned fresh `catalog-v4` (`apiHits=4`) without serving stale `v3` ✅[^revalidate-tag].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `revalidateTag('posts')` with one argument | Deprecated: it behaves like `{ expire: 0 }`, currently works only if TypeScript errors are suppressed, and may be removed in a future version ✅[^revalidate-tag] | Next.js 16 requires a `cacheLife` profile as the second argument ✅[^upgrade-16] |
| `updateTag` in a Route Handler or webhook | It throws ✅[^migrating] | Use `revalidateTag` with a cache profile there ✅[^migrating]; `updateTag` is not available when the invalidation comes from a webhook or another service calling a Route Handler ✅[^revalidate-tag] |
| `updateTag` in a Server Function that is not a Server Action | ⚖️ open conflict between two Rank 1 pages | Server Actions only: the migration guide ✅[^migrating], the upgrade guide ✅[^upgrade-16] and the Server Actions guide ✅[^server-actions] (Rank 1). Only inside Server Functions: the `cacheTag` reference ✅[^cache-tag] (Rank 1). The two wordings differ only where a Server Function is not a Server Action (the naming conflict in `nextjs/data-and-caching/server-functions.md`), and no Rank 1 page settles it. A lab run on next 16.5.2, recorded in `nextjs/data-and-caching/caching-and-revalidation-reference.md` (Lookup notes), saw no throw from a form, an `onClick` handler or `startTransition`: an observation, not a settlement |
| `revalidatePath('/blog')` when `/dashboard` reads the same tagged data | `/blog` shows fresh data, `/dashboard` still shows stale data ✅[^revalidate-path] | Only the specified path is invalidated; other pages keep serving cached data until their tags are revalidated too, which is why the reference pairs `revalidatePath` with `updateTag` in one utility ✅[^revalidate-path] |
| `revalidatePath('/product/[slug]')` without the `type` argument | The call has no effect ✅[^revalidate-path] | `type` is required when `path` contains a dynamic segment ✅[^revalidate-path] |
| `revalidatePath` on a route behind a rewrite or inside a route group | With rewrites, pass the destination path, not the source shown in the address bar; with `type`, include the route group, or that page or layout is not invalidated ✅[^revalidate-path] | The reference explains the rewrite rule this way: `revalidatePath` operates on the route file structure, not the URL visible to users, because cache entries are tagged by the route file that renders them. With `type`, `path` is a route file path; without `type`, it is a literal URL path ✅[^revalidate-path] |
| `revalidatePath` in a Server Function, today | It also causes all previously visited pages to refresh when navigated to again ✅[^revalidate-path] | The reference calls this behaviour temporary, to be changed to apply only to the specific path ✅[^revalidate-path] |
| `revalidatePath('/', 'layout')` | Purges the Client Cache and invalidates all cached data for revalidation on the next page visit ✅[^revalidate-path] | The root layout has every page beneath it ✅[^revalidate-path] |
| `redirect()` before the revalidation call | The revalidation never runs ✅[^mutating] | `redirect` throws a control-flow exception that the framework handles, so code after it does not execute; call `revalidatePath` or `revalidateTag` beforehand ✅[^mutating] |
| A revalidation call or a cookie write during rendering | Next.js prevents it ✅[^data-security] | Mutations, including invalidating caches, should never be a side effect in Server or Client Components ✅[^data-security] |
| An action that calls none of the invalidation APIs or `refresh`, does not set or delete a cookie, and does not call `redirect` | The response carries only its return value, and the current route is not re-rendered ✅[^server-actions] | It did none of the things that add a re-render to the response ✅[^server-actions] |
| A `stale` time shorter than 30 seconds | The client router enforces a minimum of 30 seconds, which only applies to time-based expiration ✅[^cachelife] | It keeps prefetched links usable; a revalidation call from a Server Action can still clear Client Cache entries before the `stale` time is reached ✅[^cachelife] |
| Bare content-type tags such as `product-data` | In one audit, cache writes exceeded reads (roughly 65 million writes against 48 million reads over two weeks), from a recursive fan-out in the CMS (content management system) revalidation webhook and tags that purged everything of a kind ✅[^antipatterns] (Rank 1) | The audit recommends semantic, entity-specific tags such as `product:${slug}` ✅[^antipatterns] |
| A purge endpoint without authentication | In one audit, a CMS webhook with no authentication could trigger 150 seconds of cache invalidation per call, and anyone could call it ✅[^antipatterns] (Rank 1) | Such endpoints should fail closed: reject the request if anything about the auth check is missing or broken ✅[^antipatterns] |
| Version note: "Next 16.3+" | A Vercel audit checklist (Rank 1) names `revalidateTag(tag, 'max')` for webhooks "on Next 16.3+" ✅[^antipatterns] | The upgrade guide makes the profile argument part of Next.js 16 itself ✅[^upgrade-16], so "16.3+" is narrower than the version that added it |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `updateTag(tag)` | The user immediately sees their change; the page re-renders in the same roundtrip ✅[^server-actions] | Server Actions only; the next read waits for fresh data ✅[^server-actions] |
| `revalidateTag(tag, 'max')` | Within the stale-serving window (one year with `'max'`, How it works step 3), subsequent reads get the stale value while a fresh fetch happens in the background ✅[^server-actions][^revalidate-tag] | No immediate re-render; the change shows on a later read ✅[^server-actions] |
| `revalidateTag(tag, { expire: 0 })` | Data is gone immediately where `updateTag` cannot be used ✅[^revalidate-tag] | The next request is a blocking revalidate, a cache miss ✅[^revalidate-tag] |
| `revalidatePath(path)` | No tagging needed when one route is affected ✅[^server-actions] | Other pages that use the same data stay stale ✅[^revalidate-path] |
| `refresh()` | Refetches the current route's RSC Payload without invalidating cached data ✅[^server-actions] | Tagged data is not revalidated ✅[^mutating] |
| Time only (`cacheLife`, no tags) | Refreshes on its own, without manual invalidation ✅[^use-cache] | A change shows only after the profile's timings allow it |

## Takeaways
- After a user's own write in a Server Action, call `updateTag`; keep `revalidateTag(tag, 'max')` for content where a slight delay is acceptable. [rule-candidate]
- Never call `revalidateTag` with one argument; pass a profile. [rule-candidate]
- In Route Handlers and webhooks use `revalidateTag`, with `{ expire: 0 }` only when stale data must not be served.
- Call the invalidation API before `redirect()`. [rule-candidate]
- Tag by entity (`product:${slug}`), and authenticate every endpoint that can purge the cache; make it fail closed. [rule-candidate]
- When `revalidatePath` fixes one page, check which other pages read the same data and invalidate their tag too.

## Verification status
- Verified: 80 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: time-based and on-demand revalidation, pairing them, the artifact. [^use-cache]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs, 2026. Rank 1. Backs: `refresh`, `redirect` after a mutation. [^mutating]
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: the single-roundtrip response, choosing a cache update. [^server-actions]
- [How to think about data security in Next.js](https://nextjs.org/docs/app/guides/data-security) — Next.js docs, 2026. Rank 1. Backs: no cache revalidation during rendering. [^data-security]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: stale-while-revalidate behaviour, profiles, assigning tags, client effects, the deprecated form. [^revalidate-tag]
- [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) — Next.js docs, 2026. Rank 1. Backs: when to use `updateTag` or `revalidateTag`. [^cache-tag]
- [revalidatePath (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/revalidatePath.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: effect per call site, `type`, rewrites, route groups, relation to tags. [^revalidate-path]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: profile timings, Client Cache behaviour, the 30-second minimum. [^cachelife]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the required profile argument, `updateTag` semantics, when to use which. [^upgrade-16]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `updateTag` call site, the webhook example. [^migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: what `refresh()` refreshes. [^next16]
- [Caching audits: Five antipatterns that cost you performance and money](https://vercel.com/kb/fde/caching-antipatterns) — Vercel Knowledge Base, 2026. Rank 1. Backs: tag and purge-endpoint pitfalls, the "Next 16.3+" note. [^antipatterns]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13/probes/probe-13.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13/probes/probe-13.js) — the `probe-13` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries the build's exit code and calls to the mock API, the cached label and the API's call count after each stage, the Server Action's status, `x-action-revalidated` header and response label, and whether each webhook answered exactly `{"ok":true}`; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13/verdicts/round-1.harness.json`. An earlier run of the same stages, merged by hand into `research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/verdicts/round-2.harness.json`, printed the same values but checked only the labels and webhook deltas. Backs: Worked example. [^probe-13]

## Related
- `nextjs/data-and-caching/caching-and-revalidation-reference.md` — signatures, call sites, profile values and limits.
- `nextjs/data-and-caching/caching-layers.md` — the layers a revalidation touches.
- `nextjs/data-and-caching/server-functions.md` — the Server Actions these calls run in, and their security checks.
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — tag invalidation when several instances each hold a cache.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — invalidating a client cache library together with the Next.js caches.
- `performance/optimization/caching.md` — invalidation and stale-while-revalidate in general.
