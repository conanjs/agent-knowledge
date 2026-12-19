---
schema: knowledge-doc/v1
type: how-to
topic: nextjs/data-and-caching
status: verified
applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, migration, cache-components, use-cache, cachelife, cachetag, fetch, route-segment-config, revalidatetag]
derived-from: [nextjs/data-and-caching/data-and-caching-deep-dive.md]
ranked-sources: true
---

# Migrating cached `fetch` calls and route segment config to `use cache`

## Summary
**TL;DR:** Enabling Cache Components replaces the route segment configs `dynamic`, `revalidate` and `fetchCache` with `use cache` and `cacheLife` ✅[^migrating]. A cached `fetch` moves into a function with the `use cache` directive, where `revalidate` and `tags` become `cacheLife` and `cacheTag` ✅[^migrating]. The work is driven by validation: in development Next.js reports the code that would block a route from rendering instantly, and the migration is done when those reports are gone ✅[^migrating].
**Use this when:** an app on the previous caching model (`cache: 'force-cache'`, `next: { revalidate, tags }`, segment config exports) turns on `cacheComponents`.
**Not this doc:** what the two models are → `nextjs/data-and-caching/caching-layers.md`; exact profile values and `use cache` rules → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; the rest of the 15 → 16 upgrade → `nextjs/versions-and-upgrade.md`.

## Goal & prerequisites
**End state:** `cacheComponents: true` is set, no route segment exports `dynamic`, `revalidate` or `fetchCache`, every result that should be reused sits in a `use cache` scope with an explicit `cacheLife`, every read of request data sits inside `<Suspense>`, and no route opts out of validation.

**Prerequisites:**
- Next.js 16. Cache Components requires it; an app on 15 or earlier upgrades first ✅[^migrating].
- The Node.js runtime for every route: Cache Components does not support the `runtime` route segment config ✅[^migrating].
- A decision on storage. The `fetch` Data Cache persists cached responses across deployments and across serverless instances; `use cache` defaults to in-memory storage, so its entries are discarded when the serverless instance is destroyed ✅[^migrating].

A **route segment config** is a named export of a page, layout or route file that changes how that segment is cached or rendered, like a sticker on one drawer of a filing cabinet; example: `export const revalidate = 3600`. A **codemod** is a script that rewrites source files mechanically.

## Steps
Steps 1–3 follow the guide's incremental adoption order: enable the flag, migrate segment configs, then opt out routes that are not ready ✅[^migrating]. Steps 4–11 organize the remaining per-key migrations; the guide covers them in separate sections.

1. **Enable the flag.** In `next.config.ts`:
   ```ts
   import type { NextConfig } from 'next'

   const nextConfig: NextConfig = {
     cacheComponents: true,
   }

   export default nextConfig
   ```
   After this, route segments that still export `dynamic`, `revalidate` or `fetchCache` error ✅[^migrating]. The Caching page adds that `partialPrefetching` should be set explicitly, because leaving it unset logs a warning ✅[^caching].
2. **Replace each route segment config.** For every export, apply its row ✅[^migrating]:

   | Export | Do |
   |---|---|
   | `dynamic = 'force-dynamic'` | Remove it. Uncached data and Request-time APIs already run at request time |
   | `dynamic = 'force-static'` | Remove it; cache the data that should be reused with `use cache` and a suitable `cacheLife` (the guide's example uses `'max'`). Request-time APIs now read actual request values |
   | `dynamic = 'error'` | Remove it. `fetch` no longer inherits a cached default, so wrap the requests that relied on it in `use cache` with a `cacheLife` |
   | `revalidate = <n>` with n greater than zero | Place `use cache` around the data or UI and set `cacheLife`; for a value that matches no built-in profile, pick the closest one or define a custom profile |
   | `revalidate = 0` | Remove it. Keep the data outside a `use cache` scope |
   | `fetchCache` set to `default-cache`, `only-cache` or `force-cache` | Remove it and wrap the data that should remain cached in `use cache` |
   | `fetchCache` set to `default-no-store`, `only-no-store` or `force-no-store` | Remove it and leave the data outside a cache scope; if `force-no-store` overrode an explicit `cache` option, remove that option too |
   | `runtime` (any value) | Remove the export |
   | `experimental_ppr` | Remove it; `cacheComponents` enables Partial Prerendering |
   | `dynamicParams` | Remove it |

3. **Opt out routes that are not ready.** After replacing the segment configs, opt out routes whose validation insights or errors you are not ready to fix. One option is the whole-app codemod, which adds `export const instant = false` to every `page`, `layout` and `default` that does not already declare `instant` ✅[^migrating]:
   ```bash
   npx @next/codemod@canary cache-components-instant-false ./app
   ```
   In a `src/` project pass `./src/app` ✅[^migrating].
4. **Move each cached `fetch` into a `use cache` function.** Fetches inside that scope are cached automatically ✅[^migrating]. Adapted from the guide's example:
   ```tsx
   // Before: previous model
   const res = await fetch('https://api.example.com/products', {
     cache: 'force-cache',
     next: { revalidate: 3600, tags: ['products'] },
   })

   // After: Cache Components
   import { cacheLife, cacheTag } from 'next/cache'

   async function getProducts() {
     'use cache'
     cacheLife('hours')       // was next.revalidate: 3600
     cacheTag('products')     // was next.tags
     const res = await fetch('https://api.example.com/products')
     return res.json()
   }
   ```
5. **Leave `unstable_cache` for later, or convert it.** It continues to work with Cache Components. To convert it, turn the wrapped function into a function with the `'use cache'` directive: the key-parts array is no longer needed, and the `options` object maps to `cacheLife` and `cacheTag` ✅[^migrating].
6. **Move every read of `cookies()`, `headers()` or `searchParams` into a component wrapped in `<Suspense>`.** The rest of the page then prerenders as a static shell and the dynamic part streams in at request time ✅[^migrating]. Pass the `params` or `searchParams` promise to that component as a prop and `await` it there, not at the top of the page ✅[^migrating]. Exception: in a route that uses `generateStaticParams` without Partial Prefetching, `await` `params` outside `<Suspense>` to preserve ISR (Incremental Static Regeneration) for unlisted paths ✅[^migrating].
7. **Update the invalidation calls.** Tag data with `cacheTag` inside the `use cache` function instead of the `fetch` `next.tags` option. In Route Handlers and webhooks, change `revalidateTag('posts')` to `revalidateTag('posts', 'max')`. In a Server Action, after a mutation whose result the user must see immediately, call `updateTag` ✅[^migrating]. Two official pages word where `updateTag` may be called differently: see `nextjs/data-and-caching/caching-and-revalidation-reference.md` §Lookup notes.
8. **Remove `unstable_noStore()` calls.** With Cache Components nothing is cached unless `use cache` is added ✅[^migrating].
9. **Make every `generateStaticParams` return at least one param.** Returning an empty array now errors ✅[^migrating].
10. **Give cached Route Handler and metadata code a `use cache` helper.** A `GET` handler calls a separate function marked with `use cache`, because the directive cannot be applied to the `GET` export itself; `generateMetadata` that reads external but not runtime data gets `use cache` ✅[^migrating].
11. **Choose durable storage where the old cache was relied on.** Use `use cache: remote` or a cache handler for storage that survives instance teardown ✅[^migrating].
12. **If you chose incremental: convert one route at a time.** Remove `instant = false` from a route, resolve its insights by caching data with `use cache` or wrapping runtime data in `<Suspense>`, and repeat until no routes opt out ✅[^migrating].

## Verify
1. **Build.** Run `next build`. Expected: none of the errors the guide names for leftovers, a segment that still exports `dynamic`, `revalidate` or `fetchCache`, or `empty-generate-static-params` ✅[^migrating]. In the route table that `next build` prints, a prerendered sitemap is marked `○` (Static) ✅[^migrating].
2. **Validation insights.** Run `next dev` and open each migrated route. Expected: no validation error or insight for the route in the dev overlay or the dev-server log. Do not check the HTTP response: an offending route still returns `200` with rendered HTML in development, and the insight appears only in the overlay, the dev-server log, or the MCP (Model Context Protocol) `get_errors` tool ✅[^migrating].
3. **Cache behaviour.** Start the app with verbose cache logging ✅[^use-cache]:
   ```bash
   NEXT_PRIVATE_DEBUG_CACHE=1 npm run start
   ```
   Expected: verbose cache log output in the server's terminal. In development, console logs from cached functions appear with a `Cache` prefix ✅[^use-cache].
4. **No opt-outs left.** Search the `app` folder for `instant = false`. Expected: no match, since the guide's end condition is that no routes opt out ✅[^migrating].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| An error on a segment right after enabling the flag | The segment still exports `dynamic`, `revalidate` or `fetchCache` ✅[^migrating] | Replace the export as in step 2 ✅[^migrating] |
| The codemod reports `0 ok` | A wrong path: it reports `0 ok` instead of failing ✅[^migrating] | Pass `./src/app` in a `src/` project and check the file count ✅[^migrating] |
| Prerender still fails on `new Date()`, `Math.random()` or `crypto.randomUUID()` in a route with `instant = false` | `instant = false` marks a segment as allowed to block; it does not clear synchronous IO build errors ✅[^migrating] | For a fresh value in a Server Component, wrap the component in `<Suspense>` and await `io()` before the read; cache the value instead if it can be shared ✅[^migrating] |
| The build hangs, then: `A "use cache" function took too long during prerendering` | The cached function awaits a Promise that resolves to uncached or runtime data created outside the `use cache` boundary (passed as a prop, through a closure, or from a shared `Map`); the timeout is 54 seconds by default ✅[^use-cache] | Resolve the data before calling the function and pass only the values needed ✅[^use-cache] |
| The `next-request-in-use-cache` error, possibly only under `next start` | A cached function, or a helper it calls, reads `cookies()`, `headers()` or `searchParams` ✅[^use-cache] | Read these values outside the cached scope and pass them as arguments ✅[^use-cache] |
| An error during prerendering about a nested cache | A short-lived cache (zero `revalidate` or `expire` under 5 minutes) is nested inside a `use cache` without an explicit `cacheLife` ✅[^cachelife] | Add an explicit `cacheLife()` to the outer `use cache` ✅[^cachelife] |
| Cached data is recomputed on most requests after the migration, on serverless | `use cache` entries are in memory and are discarded with the instance ✅[^migrating] | Step 11 ✅[^migrating] |
| Two cached functions no longer share a `React.cache` result | Each Cache Function has an isolated React cache scope ✅[^migrating] | When the helper reads request data, replace the React wrapper with `'use cache: private'` ✅[^migrating] |
| A sitemap that sets `lastModified` with `new Date()` is generated on every request, with no build error | Without the directive, Cache Components generates it per request ✅[^migrating] | Make the `sitemap` function `async` and add `use cache` and `cacheLife` to it ✅[^migrating] |
| A dropdown stays open, or a form keeps its values, after navigating away and back | With Cache Components, component state persists across navigations instead of being reset by unmounting ✅[^migrating] | Add explicit reset logic, for example in a cleanup function or the submit handler ✅[^migrating] |
| TypeScript error on `revalidateTag('posts')` | The single-argument form is deprecated in 16 ✅[^upgrade-16] | Pass a profile, as in step 7 ✅[^upgrade-16] |

## Takeaways
- Enable `cacheComponents` first and let the validation errors and insights list the work. [rule-candidate]
- On a large app, opt routes out with `instant = false` and convert them one at a time; finish with zero opt-outs.
- Translate, do not drop: every removed `revalidate` or `force-cache` becomes a `use cache` scope with an explicit `cacheLife`, or a deliberate decision to stay uncached. [rule-candidate]
- Decide where `use cache` entries are stored before going to production on serverless. [rule-candidate]
- Read validation results in the dev overlay or the dev-server log, never from the HTTP status.

## Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: setting `partialPrefetching` explicitly. [^caching]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: debug logging, the build timeout, request data in a cached scope. [^use-cache]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the nested short-lived cache error. [^cachelife]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the deprecated single-argument `revalidateTag`. [^upgrade-16]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the steps, the segment config mapping, the codemod, validation, persistence, the troubleshooting rows. [^migrating]

## Related
- `nextjs/data-and-caching/caching-layers.md` — the two caching models side by side.
- `nextjs/data-and-caching/caching-and-revalidation-reference.md` — profile values, `use cache` rules, defaults by version.
- `nextjs/data-and-caching/revalidation.md` — choosing `updateTag` or `revalidateTag` after the migration.
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — cache handlers for durable `use cache` storage.
- `nextjs/versions-and-upgrade.md` — upgrading to Next.js 16 before this migration.
- `nextjs/rendering-and-routing/` — the static shell, `<Suspense>` and instant navigation.
