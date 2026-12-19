# Joined judge input: 3 typed docs of knowledge/nextjs/

This file joins 3 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


## [D1] Migrating cached `fetch` calls and route segment config to `use cache`
Doc D1: `knowledge/nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D1] Summary
**TL;DR:** Enabling Cache Components replaces the route segment configs `dynamic`, `revalidate` and `fetchCache` with `use cache` and `cacheLife` ✅[^D1-migrating]. A cached `fetch` moves into a function with the `use cache` directive, where `revalidate` and `tags` become `cacheLife` and `cacheTag` ✅[^D1-migrating]. The work is driven by validation: in development Next.js reports the code that would block a route from rendering instantly, and the migration is done when those reports are gone ✅[^D1-migrating].
**Use this when:** an app on the previous caching model (`cache: 'force-cache'`, `next: { revalidate, tags }`, segment config exports) turns on `cacheComponents`.
**Not this doc:** what the two models are → `nextjs/data-and-caching/caching-layers.md`; exact profile values and `use cache` rules → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; the rest of the 15 → 16 upgrade → `nextjs/versions-and-upgrade.md`.

## [D1] Goal & prerequisites
**End state:** `cacheComponents: true` is set, no route segment exports `dynamic`, `revalidate` or `fetchCache`, every result that should be reused sits in a `use cache` scope with an explicit `cacheLife`, every read of request data sits inside `<Suspense>`, and no route opts out of validation.

**Prerequisites:**
- Next.js 16. Cache Components requires it; an app on 15 or earlier upgrades first ✅[^D1-migrating].
- The Node.js runtime for every route: Cache Components does not support the `runtime` route segment config ✅[^D1-migrating].
- A decision on storage. The `fetch` Data Cache persists cached responses across deployments and across serverless instances; `use cache` defaults to in-memory storage, so its entries are discarded when the serverless instance is destroyed ✅[^D1-migrating].

A **route segment config** is a named export of a page, layout or route file that changes how that segment is cached or rendered, like a sticker on one drawer of a filing cabinet; example: `export const revalidate = 3600`. A **codemod** is a script that rewrites source files mechanically.

## [D1] Steps
The order is the one the migration guide gives for migrating by hand ✅[^D1-migrating].

1. **Enable the flag.** In `next.config.ts`:
   ```ts
   import type { NextConfig } from 'next'

   const nextConfig: NextConfig = {
     cacheComponents: true,
   }

   export default nextConfig
   ```
   After this, route segments that still export `dynamic`, `revalidate` or `fetchCache` error ✅[^D1-migrating]. The Caching page adds that `partialPrefetching` should be set explicitly, because leaving it unset logs a warning ✅[^D1-caching].
2. **Choose all at once or incremental.** To convert one route at a time, first opt every route out of validation with the codemod, which adds `export const instant = false` to every `page`, `layout` and `default` that does not already declare `instant` ✅[^D1-migrating]:
   ```bash
   npx @next/codemod@canary cache-components-instant-false ./app
   ```
   In a `src/` project pass `./src/app` ✅[^D1-migrating].
3. **Replace each route segment config.** For every export, apply its row ✅[^D1-migrating]:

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

4. **Move each cached `fetch` into a `use cache` function.** Fetches inside that scope are cached automatically ✅[^D1-migrating]. Adapted from the guide's example:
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
5. **Leave `unstable_cache` for later, or convert it.** It continues to work with Cache Components. To convert it, turn the wrapped function into a function with the `'use cache'` directive: the key-parts array is no longer needed, and the `options` object maps to `cacheLife` and `cacheTag` ✅[^D1-migrating].
6. **Move every read of `cookies()`, `headers()` or `searchParams` into a component wrapped in `<Suspense>`.** The rest of the page then prerenders as a static shell and the dynamic part streams in at request time ✅[^D1-migrating]. Pass the `params` or `searchParams` promise to that component as a prop and `await` it there, not at the top of the page ✅[^D1-migrating].
7. **Update the invalidation calls.** Tag data with `cacheTag` inside the `use cache` function instead of the `fetch` `next.tags` option. In Route Handlers and webhooks, change `revalidateTag('posts')` to `revalidateTag('posts', 'max')`. In a Server Action, after a mutation whose result the user must see immediately, call `updateTag` ✅[^D1-migrating]. Two official pages word where `updateTag` may be called differently: see `nextjs/data-and-caching/caching-and-revalidation-reference.md` §Lookup notes.
8. **Remove `unstable_noStore()` calls.** With Cache Components nothing is cached unless `use cache` is added ✅[^D1-migrating].
9. **Make every `generateStaticParams` return at least one param.** Returning an empty array now errors ✅[^D1-migrating].
10. **Give cached Route Handler and metadata code a `use cache` helper.** A `GET` handler calls a separate function marked with `use cache`, because the directive cannot be applied to the `GET` export itself; `generateMetadata` that reads external but not runtime data gets `use cache` ✅[^D1-migrating].
11. **Choose durable storage where the old cache was relied on.** Use `use cache: remote` or a cache handler for storage that survives instance teardown ✅[^D1-migrating].
12. **If you chose incremental: convert one route at a time.** Remove `instant = false` from a route, resolve its insights by caching data with `use cache` or wrapping runtime data in `<Suspense>`, and repeat until no routes opt out ✅[^D1-migrating].

## [D1] Verify
1. **Build.** Run `next build`. Expected: none of the errors the guide names for leftovers, a segment that still exports `dynamic`, `revalidate` or `fetchCache`, or `empty-generate-static-params` ✅[^D1-migrating]. In the route table that `next build` prints, a prerendered sitemap is marked `○` (Static) ✅[^D1-migrating].
2. **Validation insights.** Run `next dev` and open each migrated route. Expected: no validation error or insight for the route in the dev overlay or the dev-server log. Do not check the HTTP response: an offending route still returns `200` with rendered HTML in development, and the insight appears only in the overlay, the dev-server log, or the MCP (Model Context Protocol) `get_errors` tool ✅[^D1-migrating].
3. **Cache behaviour.** Start the app with verbose cache logging ✅[^D1-use-cache]:
   ```bash
   NEXT_PRIVATE_DEBUG_CACHE=1 npm run start
   ```
   Expected: verbose cache log output in the server's terminal. In development, console logs from cached functions appear with a `Cache` prefix ✅[^D1-use-cache].
4. **No opt-outs left.** Search the `app` folder for `instant = false`. Expected: no match, since the guide's end condition is that no routes opt out ✅[^D1-migrating].

## [D1] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| An error on a segment right after enabling the flag | The segment still exports `dynamic`, `revalidate` or `fetchCache` ✅[^D1-migrating] | Replace the export as in step 3 ✅[^D1-migrating] |
| The codemod reports `0 ok` | A wrong path: it reports `0 ok` instead of failing ✅[^D1-migrating] | Pass `./src/app` in a `src/` project and check the file count ✅[^D1-migrating] |
| Prerender still fails on `new Date()`, `Math.random()` or `crypto.randomUUID()` in a route with `instant = false` | `instant = false` marks a segment as allowed to block; it does not clear synchronous IO build errors ✅[^D1-migrating] | For a fresh value in a Server Component, wrap the component in `<Suspense>` and await `io()` before the read; cache the value instead if it can be shared ✅[^D1-migrating] |
| The build hangs, then: `A "use cache" function took too long during prerendering` | The cached function awaits a Promise that resolves to uncached or runtime data created outside the `use cache` boundary (passed as a prop, through a closure, or from a shared `Map`); the timeout is 54 seconds by default ✅[^D1-use-cache] | Resolve the data before calling the function and pass only the values needed ✅[^D1-use-cache] |
| The `next-request-in-use-cache` error, possibly only under `next start` | A cached function, or a helper it calls, reads `cookies()`, `headers()` or `searchParams` ✅[^D1-use-cache] | Read these values outside the cached scope and pass them as arguments ✅[^D1-use-cache] |
| An error during prerendering about a nested cache | A short-lived cache (zero `revalidate` or `expire` under 5 minutes) is nested inside a `use cache` without an explicit `cacheLife` ✅[^D1-cachelife] | Add an explicit `cacheLife()` to the outer `use cache` ✅[^D1-cachelife] |
| Cached data is recomputed on most requests after the migration, on serverless | `use cache` entries are in memory and are discarded with the instance ✅[^D1-migrating] | Step 11 ✅[^D1-migrating] |
| Two cached functions no longer share a `React.cache` result | Each Cache Function has an isolated React cache scope ✅[^D1-migrating] | When the helper reads request data, replace the React wrapper with `'use cache: private'` ✅[^D1-migrating] |
| A sitemap that sets `lastModified` with `new Date()` is generated on every request, with no build error | Without the directive, Cache Components generates it per request ✅[^D1-migrating] | Make the `sitemap` function `async` and add `use cache` and `cacheLife` to it ✅[^D1-migrating] |
| A dropdown stays open, or a form keeps its values, after navigating away and back | With Cache Components, component state persists across navigations instead of being reset by unmounting ✅[^D1-migrating] | Add explicit reset logic, for example in a cleanup function or the submit handler ✅[^D1-migrating] |
| TypeScript error on `revalidateTag('posts')` | The single-argument form is deprecated in 16 ✅[^D1-upgrade-16] | Pass a profile, as in step 7 ✅[^D1-upgrade-16] |

## [D1] Takeaways
- Enable `cacheComponents` first and let the validation errors and insights list the work. [rule-candidate]
- On a large app, opt routes out with `instant = false` and convert them one at a time; finish with zero opt-outs.
- Translate, do not drop: every removed `revalidate` or `force-cache` becomes a `use cache` scope with an explicit `cacheLife`, or a deliberate decision to stay uncached. [rule-candidate]
- Decide where `use cache` entries are stored before going to production on serverless. [rule-candidate]
- Read validation results in the dev overlay or the dev-server log, never from the HTTP status.

## [D1] Verification status
- Verified: 50 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] Revalidation in Next.js 16
Doc D2: `knowledge/nextjs/data-and-caching/revalidation.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D2] Summary
**TL;DR:** Cached data becomes fresh again in two ways: on a schedule, through the `revalidate` and `expire` times of its `cacheLife` profile, or on demand, through tags ✅[^D2-use-cache]. On demand, the choice is about who must see the change: `updateTag` in a Server Action gives read-your-writes, so the user sees their own change right away, while `revalidateTag(tag, profile)` serves stale content while fresh data loads in the background ✅[^D2-upgrade-16]. When `updateTag`, `revalidatePath` or `refresh` runs, the action's own response carries the re-rendered page; `revalidateTag` with a stale-while-revalidate profile skips that re-render ✅[^D2-server-actions].
**Use this when:** a user does not see their own edit after saving, a webhook must refresh content, you pick between `updateTag`, `revalidateTag`, `revalidatePath` and `refresh`, or you upgrade code that calls `revalidateTag` with one argument.
**Not this doc:** signatures, call sites, profile values and limits as tables → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; the layers being revalidated → `nextjs/data-and-caching/caching-layers.md`; tag invalidation across several server instances → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`.

## [D2] Problem
"Revalidate" sounds like "refresh now", and for `revalidateTag` that is wrong: calling it marks the tagged data as stale, and the next request for that data starts a revalidation and is served stale content while it runs ✅[^D2-revalidate-tag]. A form that saves a profile and then calls `revalidateTag('profile', 'max')` can therefore show the old profile to the very user who just changed it. The opposite mistake costs speed: expiring everything immediately when readers could have been served the cached copy for a moment longer.

## [D2] Mental model
**Analogy:** a library with one popular reference book. Time-based expiry is the rule "order the new edition every year". `revalidateTag` is a sticker on the cover, "new edition ordered": readers keep borrowing the old copy until the new one is on the shelf, and nobody waits. `updateTag` is the librarian taking the book off the shelf at once: the next reader waits at the desk and gets the new edition. `refresh` reprints nothing; it only tells the reader standing at the desk to look at the notice board again.

**Artifact:** a tagged cached function and the two ways to invalidate it, following the `use cache` reference and the migration guide ✅[^D2-use-cache] ✅[^D2-migrating]:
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

## [D2] How it works
Four actors take part:
- **The cache entry** — its job: hold a result with a lifetime and labels, via `cacheLife` and `cacheTag`.
- **The caller that knows about a change** (a Server Action, or a Route Handler called by a webhook) — its job: say which data is outdated, via `updateTag`, `revalidateTag`, `revalidatePath` or `refresh`.
- **The Next.js server** — its job: regenerate entries, and decide whether a request gets the old copy or waits.
- **The client router** — its job: keep or drop its Client Cache, and commit a re-rendered page when the response carries one.

1. **Time-based.** A profile has three timings: `stale`, how long the client can use cached data without checking the server; `revalidate`, after which the next request triggers a background refresh; and `expire`, after which, with no requests in between, the next one waits for fresh content ✅[^D2-cachelife]. If `cacheLife` is not called, the `default` profile is used ✅[^D2-cachelife]. The docs recommend an explicit `cacheLife` in every `use cache` scope, so the behaviour is clear at the call site ✅[^D2-use-cache].
2. **Labelling.** Tags must first be assigned to cached data: with `cacheTag` inside a function or component that has the `'use cache'` directive, or with the `next.tags` option of `fetch` ✅[^D2-revalidate-tag]. The two approaches, time and tags, are not mutually exclusive and are often paired: a blog post that changes only when its author edits it can use a long profile like `max` with a tag, and be invalidated when the post is saved ✅[^D2-use-cache].
3. **`revalidateTag(tag, profile)`.** It marks the tagged data as stale. The second argument sets how long stale content may be served; past that, a request blocks until the revalidation completes. With the recommended `"max"` profile, a one-year window, requests are always served stale content while the revalidation runs ✅[^D2-revalidate-tag]. A revalidation is triggered by a request, not by the call, so pages using the tag revalidate as they are visited rather than all at once ✅[^D2-revalidate-tag].
4. **`updateTag(tag)`.** A Server Actions-only API with read-your-writes semantics: it expires the data and immediately refreshes it within the same request ✅[^D2-upgrade-16]. The next read, including the route re-render that ships with the action's response, waits for fresh data ✅[^D2-server-actions].
5. **`revalidatePath(path)`.** It invalidates by URL path; the guide suggests it when one route is affected and tagging is overkill ✅[^D2-server-actions]. Called in a Server Function, it updates the UI immediately if the affected path is being viewed; called in a Route Handler, it marks the path, and the revalidation is done on the next visit to it ✅[^D2-revalidate-path].
6. **`refresh()`.** It refreshes the client router from within a Server Action and does not revalidate tagged data ✅[^D2-mutating]. The release post describes it as refreshing uncached data only, without touching the cache, for data such as notification counts shown elsewhere on the page ✅[^D2-next16].
7. **What the current response carries.** When a Server Action triggers an immediate revalidation, Next.js runs the action and then re-renders the current route on the server within one HTTP request, and the response holds both the action's return value and a newly rendered RSC (React Server Components) Payload ✅[^D2-server-actions]. A re-render is included when the action calls `updateTag` or `revalidatePath`, calls `revalidateTag` with a profile that resolves to `expire: 0`, calls `refresh`, sets or deletes a cookie, or calls `redirect` ✅[^D2-server-actions]. `revalidateTag` with a stale-while-revalidate profile is the exception: it marks the tag for background refresh, and the page reflects the change on a later read ✅[^D2-server-actions].
8. **What happens to the Client Cache.** Called from a Server Action, `revalidatePath`, `updateTag`, and `revalidateTag` with a profile that resolves to `expire: 0` clear prefetched routes and the pages kept for back/forward navigation; `refresh` clears the pages kept for back/forward navigation and keeps other prefetched routes; `revalidateTag` with a nonzero `expire`, such as `'max'`, leaves the Client Cache unchanged ✅[^D2-cachelife]. A call from a Route Handler invalidates server-side cached data without immediately refreshing an open page's Client Cache ✅[^D2-revalidate-tag].
9. **Choosing.** The upgrade guide gives `revalidateTag` to content where a slight delay in updates is acceptable, such as blog posts, product catalogs or documentation ✅[^D2-upgrade-16]. The `cacheTag` reference gives `updateTag` to read-your-own-writes scenarios, such as forms and other user-triggered mutations, and `revalidateTag` to cases where serving stale data during a background revalidation is acceptable, or where the call comes from a Route Handler or another context ✅[^D2-cache-tag].

## [D2] Worked example
A shop with the artifact above: `getProducts()` is cached with `cacheLife('hours')` and tagged `products`. The outcomes follow the cited pages.

**A. A shop employee edits a price in the admin form (own write).**
1. The form submits the Server Action `updateProduct`, which writes to the database and calls `updateTag('products')`.
2. In the same HTTP request, Next.js re-renders the current route; that render reads `getProducts()` and waits for fresh data ✅[^D2-server-actions].
3. The response carries the new RSC Payload, so the employee's page shows the new price in the same roundtrip, with no follow-up fetch ✅[^D2-server-actions]. Prefetched routes in the employee's Client Cache are cleared ✅[^D2-cachelife].

**B. The supplier's system changes the catalog and calls the webhook (content update).**
1. The Route Handler calls `revalidateTag('products', 'max')` and returns `{ ok: true }`. Nothing is regenerated yet ✅[^D2-revalidate-tag].
2. The next visitor of a page that uses the tag is served the stale catalog, and that request starts the revalidation ✅[^D2-revalidate-tag].
3. A visitor after the revalidation completed gets the new catalog. A customer who had a product page open keeps what is on screen: the Route Handler call did not refresh an open page's Client Cache ✅[^D2-revalidate-tag].

**C. The same webhook, when the old data must not be served at all.** The Route Handler calls `revalidateTag('products', { expire: 0 })`: `updateTag` is not available outside a Server Action, and with `{ expire: 0 }` stale content is never served, so the next request is a blocking revalidate ✅[^D2-revalidate-tag].

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| `revalidateTag('posts')` with one argument | Deprecated: it behaves like `{ expire: 0 }`, currently works only if TypeScript errors are suppressed, and may be removed in a future version ✅[^D2-revalidate-tag] | Next.js 16 requires a `cacheLife` profile as the second argument ✅[^D2-upgrade-16] |
| `updateTag` in a Route Handler or webhook | It throws ✅[^D2-migrating] | It can only be called from a Server Action; the guide says to use `revalidateTag` with a cache profile there ✅[^D2-migrating]. The `cacheTag` reference words the limit as "Server Functions" instead; `nextjs/data-and-caching/caching-and-revalidation-reference.md` (Lookup notes) records the difference, and a lab run on next 16.5.2 in which the call threw in a Route Handler and worked from a Server Function called from a form, an `onClick` handler or `startTransition` |
| `revalidatePath('/blog')` when `/dashboard` reads the same tagged data | `/blog` shows fresh data, `/dashboard` still shows stale data ✅[^D2-revalidate-path] | Only the specified path is invalidated; other pages keep serving cached data until their tags are revalidated too, which is why the reference pairs `revalidatePath` with `updateTag` in one utility ✅[^D2-revalidate-path] |
| `revalidatePath('/product/[slug]')` without the `type` argument | The call has no effect ✅[^D2-revalidate-path] | `type` is required when `path` contains a dynamic segment ✅[^D2-revalidate-path] |
| `revalidatePath` on a route behind a rewrite or inside a route group | With rewrites, pass the destination path, not the source shown in the address bar; with `type`, include the route group, or that page or layout is not invalidated ✅[^D2-revalidate-path] | The function operates on the route file structure, not on the URL visible to users ✅[^D2-revalidate-path] |
| `revalidatePath` in a Server Function, today | It also causes all previously visited pages to refresh when navigated to again ✅[^D2-revalidate-path] | The reference calls this behaviour temporary, to be changed to apply only to the specific path ✅[^D2-revalidate-path] |
| `revalidatePath('/', 'layout')` | Purges the Client Cache and invalidates all cached data for revalidation on the next page visit ✅[^D2-revalidate-path] | The root layout has every page beneath it ✅[^D2-revalidate-path] |
| `redirect()` before the revalidation call | The revalidation never runs ✅[^D2-mutating] | `redirect` throws a control-flow exception that the framework handles, so code after it does not execute; call `revalidatePath` or `revalidateTag` beforehand ✅[^D2-mutating] |
| A revalidation call or a cookie write during rendering | Next.js prevents it ✅[^D2-data-security] | Mutations, including invalidating caches, should never be a side effect in Server or Client Components ✅[^D2-data-security] |
| An action that calls none of the invalidation APIs | The response carries only its return value, and the current route is not re-rendered ✅[^D2-server-actions] | No immediate revalidation was triggered ✅[^D2-server-actions] |
| A `stale` time shorter than 30 seconds | The client router enforces a minimum of 30 seconds, which only applies to time-based expiration ✅[^D2-cachelife] | It keeps prefetched links usable; a revalidation call from a Server Action can still clear Client Cache entries before the `stale` time is reached ✅[^D2-cachelife] |
| Bare content-type tags such as `product-data` | In one audit, cache writes exceeded reads (roughly 65 million writes against 48 million reads over two weeks), from a recursive fan-out in the CMS (content management system) revalidation webhook and tags that purged everything of a kind ✅[^D2-antipatterns] (Rank 1) | The audit recommends semantic, entity-specific tags such as `product:${slug}` ✅[^D2-antipatterns] |
| A purge endpoint without authentication | In one audit, a CMS webhook with no authentication could trigger 150 seconds of cache invalidation per call, and anyone could call it ✅[^D2-antipatterns] (Rank 1) | Such endpoints should fail closed: reject the request if anything about the auth check is missing or broken ✅[^D2-antipatterns] |
| Version note: "Next 16.3+" | A Vercel audit checklist (Rank 1) names `revalidateTag(tag, 'max')` for webhooks "on Next 16.3+" ✅[^D2-antipatterns] | The upgrade guide makes the profile argument part of Next.js 16 itself ✅[^D2-upgrade-16], so "16.3+" is narrower than the version that added it |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `updateTag(tag)` | The user immediately sees their change; the page re-renders in the same roundtrip ✅[^D2-server-actions] | Server Actions only; the next read waits for fresh data ✅[^D2-server-actions] |
| `revalidateTag(tag, 'max')` | Nobody waits: subsequent reads get the stale value while a fresh fetch happens in the background ✅[^D2-server-actions] | No immediate re-render; the change shows on a later read ✅[^D2-server-actions] |
| `revalidateTag(tag, { expire: 0 })` | Data is gone immediately where `updateTag` cannot be used ✅[^D2-revalidate-tag] | The next request is a blocking revalidate, a cache miss ✅[^D2-revalidate-tag] |
| `revalidatePath(path)` | No tagging needed when one route is affected ✅[^D2-server-actions] | Other pages that use the same data stay stale ✅[^D2-revalidate-path] |
| `refresh()` | Refetches the current route's RSC Payload without invalidating cached data ✅[^D2-server-actions] | Tagged data is not revalidated ✅[^D2-mutating] |
| Time only (`cacheLife`, no tags) | Refreshes on its own, without manual invalidation ✅[^D2-use-cache] | A change shows only after the profile's timings allow it |

## [D2] Takeaways
- After a user's own write in a Server Action, call `updateTag`; keep `revalidateTag(tag, 'max')` for content where a slight delay is acceptable. [rule-candidate]
- Never call `revalidateTag` with one argument; pass a profile. [rule-candidate]
- In Route Handlers and webhooks use `revalidateTag`, with `{ expire: 0 }` only when stale data must not be served.
- Call the invalidation API before `redirect()`. [rule-candidate]
- Tag by entity (`product:${slug}`), and authenticate every endpoint that can purge the cache; make it fail closed. [rule-candidate]
- When `revalidatePath` fixes one page, check which other pages read the same data and invalidate their tag too.

## [D2] Verification status
- Verified: 72 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D3] Server Functions in Next.js 16
Doc D3: `knowledge/nextjs/data-and-caching/server-functions.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D3] Summary
**TL;DR:** A Server Function is an asynchronous function that runs on the server and is called from the client through a network request; it is marked with the `use server` directive ✅[^D3-mutating]. It reads like a local function call, but it is reachable by direct POST requests, not just through the application's UI, so authentication and authorization are verified inside every Server Function ✅[^D3-mutating]. Server Functions are designed for server-side mutations, and the client dispatches and awaits them one at a time ✅[^D3-mutating].
**Use this when:** you write or review a function marked `'use server'`, wire a form to the server, show a pending or error state for a submission, decide what a mutation must check before it writes, or debug "Failed to find Server Action" after a deploy.
**Not this doc:** which invalidation call to make after the write → `nextjs/data-and-caching/revalidation.md`; limits and configuration as tables → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; Actions, `useActionState` and `useOptimistic` as React features → `react/core/suspense-transitions-and-actions.md`; why `proxy.ts` is not the place for authorization → `nextjs/build-and-deployment/proxy.md`.

## [D3] Problem
The code hides the network. `await deletePost(id)` in a click handler looks like a call between two functions of one program, so the function gets the trust of a private helper: no session check, because "the button is only rendered for admins". But render-time gating, only rendering a form on an authenticated page, is not a security boundary, because requests can be sent without going through the UI ✅[^D3-server-actions]. A second surprise is speed: a developer who uses Server Functions to read data finds the calls queued one behind another (see Edge cases).

## [D3] Mental model
**Analogy:** a letterbox in the front door of an office. Staff hand out printed forms to visitors they have checked, and those forms come back through the slot. But the slot opens onto the street: anyone can push in a sheet of paper that looks like the form, with any name and any amount written on it. So the clerk who empties the box checks every sheet, who sent it and whether that person may ask for this, whoever seems to have sent it.

**Artifact:** a Server Function that checks the sender and the right to act on this one row, from the data-security guide ✅[^D3-data-security]:
```ts
// app/actions.ts
'use server'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export async function deletePost(postId: string) {
  const session = await auth()
  if (!session?.user) throw new Error('Unauthorized')            // authentication

  const post = await db.post.findUnique({ where: { id: postId } })
  if (post.authorId !== session.user.id) throw new Error('Forbidden')  // authorization

  await db.post.delete({ where: { id: postId } })
}
```
Abbreviations: **IDOR** is Insecure Direct Object Reference, acting on someone else's record by sending its ID; **CSRF** is Cross-Site Request Forgery, another site making the user's browser send a request; **DAL** is Data Access Layer; **DTO** is Data Transfer Object, a small object holding only the fields a caller may see.

## [D3] How it works
Four actors take part:
- **The compiler** (at `next build`) — its job: keep the function's body on the server and give the client something to call, via an action ID.
- **The client dispatcher** (in the browser) — its job: send the call and apply the answer, via a POST request.
- **The Next.js server** — its job: reject requests that fail its built-in checks, run the function, and re-render the route when asked.
- **Your function** — its job: decide whether this caller may do this to this data.

1. **Marking.** Place `use server` at the top of an asynchronous function to mark that function, or at the top of a separate file to mark all exports of that file ✅[^D3-mutating]. A Server Function can be inlined in a Server Component; it is not possible to define one in a Client Component, which instead imports it from a file that has `"use server"` at the top, or receives it as a prop ✅[^D3-mutating].
2. **What the client gets.** At build time the directive tells the compiler to swap the function's implementation in client bundles for a reference, an action ID plus a dispatcher, that POSTs back to the server. The implementation stays on the server, but the route is reachable to anyone who can send the same POST ✅[^D3-server-actions].
3. **The request.** A Server Action runs as a POST request against the page that invokes it ✅[^D3-server-actions]. Behind the scenes actions use the POST method, and only this HTTP method can invoke them ✅[^D3-mutating].
4. **Calling from a form.** React extends the HTML `<form>` element so that a Server Function can be invoked with the `action` prop; invoked in a form, the function automatically receives the `FormData` object ✅[^D3-mutating]. A function passed to a `<form>` through `action`, or to a `<button>` through `formAction`, is used with `startTransition` automatically ✅[^D3-mutating].
5. **Progressive enhancement.** Server Components support progressive enhancement by default: forms that call Server Actions are submitted even if JavaScript has not loaded yet or is disabled ✅[^D3-mutating]. In Client Components, forms invoking Server Actions queue submissions if JavaScript is not loaded yet and are prioritized for hydration; after hydration, the browser does not refresh on form submission ✅[^D3-mutating].
6. **Calling from an event handler or an effect.** A Client Component can invoke a Server Function from an event handler such as `onClick`, or from `useEffect` ✅[^D3-mutating]; the Server Actions guide describes these calls as wrapped in `startTransition` ✅[^D3-server-actions].
7. **`useActionState`.** The hook returns the current state, a dispatch function and a pending flag: `const [state, dispatchAction, isPending] = useActionState(reducerAction, initialState, permalink?)` ✅[^D3-use-action-state]. Called with a Server Function, the function receives the previous state as its first argument and the submitted `FormData` as its second, and its return value becomes the next state ✅[^D3-react-sf]. When the function passed to it is a Server Function, users can submit the form before hydration finishes, and with a `permalink` the browser navigates to that URL when the form is submitted before the JavaScript bundle loads ✅[^D3-react-sf]. With Server Functions, `initialState` needs to be serializable ✅[^D3-use-action-state].
8. **One at a time.** Next.js dispatches Server Actions one at a time per client: if a user triggers three in quick succession, the second waits for the first to finish, then the third waits for the second, which keeps the re-rendered server tree consistent with the action result that produced it ✅[^D3-server-actions]. This is a property of the client dispatcher: the server does not queue Server Actions, and each one runs in its own request as it arrives ✅[^D3-server-actions].
9. **The answer.** When an action is invoked, Next.js can return both the updated UI and new data in a single server roundtrip ✅[^D3-mutating]. Which invalidation calls put a re-rendered page into that response is covered in `nextjs/data-and-caching/revalidation.md`. After a mutation the function calls `revalidatePath` or `revalidateTag` to revalidate the Next.js cache and show the updated data, or `refresh` to refresh the client router ✅[^D3-mutating].
10. **What the framework checks.** Next.js compares the request's `Origin` header to the `Host` header (or `X-Forwarded-Host`) and aborts the request if they do not match, so Server Actions can only be invoked on the same host as the page that hosts them ✅[^D3-data-security]. It creates encrypted, non-deterministic IDs for the client to reference and call the action, and removes unused Server Actions from the client bundle ✅[^D3-data-security]. Variables that an action defined inside a component closes over are sent to the client and back, and Next.js automatically encrypts them, with a new private key generated for each action every time the application is built ✅[^D3-data-security]. Action requests are capped at 1MB by default ✅[^D3-server-actions].
11. **What you check.** Framework protections are not a substitute for application-level checks ✅[^D3-server-actions]. Inside every action: authenticate and authorize, because a page-level authentication check does not extend to the Server Actions defined within it, and checking permission on the specific resource prevents IDOR ✅[^D3-data-security]; validate input from the client, such as form data, URL parameters, headers and `searchParams` ✅[^D3-data-security]; and return only what the UI needs, not raw database records, because return values are serialized and sent to the client ✅[^D3-data-security].
12. **Where the checks live.** For new projects the guide recommends a Data Access Layer, an internal library that only runs on the server, performs authorization checks and returns safe, minimal DTOs, and it says only the DAL should access `process.env`; the same pattern applies to mutations, so that `"use server"` actions stay thin and delegate to it ✅[^D3-data-security].

## [D3] Worked example
The `completeItem` action of the Server Actions guide ✅[^D3-server-actions]. A to-do app lets a user mark their own items complete. Two versions of the function receive the same forged request.

The unsafe version takes the whole item from the client: `completeItemUnsafe(item: Item)` runs `db.item.update({ where: { id: item.id }, data: { completed: true } })` with no session and no ownership check. The safe version:
```ts
// app/items/actions.ts
'use server'

export async function completeItem(itemId: string) {
  const session = await auth()
  if (!session?.user) return

  const item = await db.item.findFirst({
    where: { id: itemId, ownerId: session.user.id },
  })
  if (!item) return

  await db.item.update({ where: { id: item.id }, data: { completed: true } })
}
```
A signed-in user with id `u1` owns item `i1`. Item `i7` belongs to user `u2`. `u1` sends the action's POST by hand, with `i7` as the argument.

| Step | `completeItemUnsafe({ id: 'i7', ... })` | `completeItem('i7')` |
|---|---|---|
| 1. Built-in checks (POST, `Origin` against `Host`) | Pass: the request comes from the user's own browser on the app's host | Pass, for the same reason |
| 2. Who is calling? | Not asked | `auth()` returns the session of `u1` |
| 3. May `u1` act on `i7`? | Not asked | `findFirst({ id: 'i7', ownerId: 'u1' })` finds nothing; the function returns |
| 4. Result | `i7` is marked complete: anyone who can POST here can mark any item complete ✅[^D3-server-actions] | Nothing is written |

Validating the argument with a schema would not have helped the unsafe version: schema validation only checks the shape of the input, and a well-formed `Item` object can still refer to a row the caller does not own. The guide's rule is to send a reference, typically an ID, plus the user's change, and to re-read the rest from a trusted source using the session ✅[^D3-server-actions].

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
| ⚖️ open conflict: what makes a Server Function a Server Action | The Next.js glossary: a Server Function that is passed to a Client Component as a prop or bound to a form action ✅[^D3-glossary] (Rank 1). React's docs: a Server Function that is passed to an action prop or called from inside an action ✅[^D3-react-sf] (Rank 1) | Two official definitions that do not cover the same cases; no other Rank 1 page settles it, and this doc takes no side |
| Server Functions used to fetch data | Calls wait for each other; `Promise.all` on the client does not parallelize them ✅[^D3-server-actions] | They are designed for mutations. For parallel reads, fetch in Server Components, or do the parallel work inside a single Server Function or Route Handler ✅[^D3-mutating] |
| The same, as reported by a developer | While one Server Action runs, other requests "seem to get blocked" (the author is unsure whether Next.js or TanStack Query causes it), and pending uploads cannot be aborted; a collaborator answers that Server Actions are primarily for mutations and quotes React's docs: frameworks typically process one action at a time and have no way to cache the return value ✅[^D3-discussion] (Rank 6) | One report, consistent with the Rank 1 pages above |
| Older advice: call Server Actions from Client Components to fetch data | A 2024 Vercel blog post suggests calling Server Actions directly from Client Components, instead of writing a `fetch` and a Route Handler, to fetch or mutate data ✅[^D3-mistakes] (Rank 4) | The Rank 1 Mutating Data page governs: the advice holds for mutations only ✅[^D3-mutating] |
| An exported action that nothing imports | It can still be called externally: a created and exported Server Action is reachable via a direct POST request ✅[^D3-data-security] | Dead code elimination removes unused actions from the client bundle, but the guide says to still treat Server Actions as reachable and verify authentication and authorization inside each one ✅[^D3-data-security] |
| The action ID treated as a secret | In-use IDs ship to the client and appear in the `Next-Action` request header; "Obscurity is not a control" ✅[^D3-arcjet] (Rank 4) | An ID that is in use can be called again with different data ✅[^D3-arcjet] |
| Version note: action IDs in 2023 | A security post from October 2023, written before Next.js 14 was released, says the identifier is currently a hash of the source code location ✅[^D3-security-2023] (Rank 4) | The Rank 1 data-security guide of the 16 docs describes encrypted, non-deterministic IDs and governs ✅[^D3-data-security] |
| A secret in a variable that an inline action closes over | It is encrypted, but it is sent to the client and back ✅[^D3-data-security] | The guide does not recommend relying on encryption alone to keep sensitive values from the client ✅[^D3-data-security] |
| Arguments bound with `.bind()` | The 2023 post says these are not encrypted, as an opt-out for performance ✅[^D3-security-2023] (Rank 4) | Stated for Next.js 14; no page of the 16 docs read for this doc repeats or withdraws it |
| Several self-hosted instances | Each instance may end up with a different encryption key ✅[^D3-data-security]; requests that land on a different replica fail if the keys do not match ✅[^D3-arcjet] (Rank 4) | Set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, so keys are persistent across builds and all instances use the same one ✅[^D3-data-security]; see `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` |
| A reverse proxy in front, so `Origin` and `Host` differ | Requests are aborted ✅[^D3-data-security] | The guide recommends `experimental.serverActions.allowedOrigins` to name additional trusted hosts ✅[^D3-data-security] |
| A deploy while users have the page open | A client still running the previous build may invoke an action ID that no longer exists: "Failed to find Server Action" ✅[^D3-server-actions] | New deployments typically generate new IDs; the guide prefers rolling deployments, a stable encryption key, and showing the error as a retry path ✅[^D3-server-actions] |
| `redirect()` inside the function | Code after it does not run ✅[^D3-mutating] | `redirect` throws a control-flow exception that the framework handles ✅[^D3-mutating] |
| A cookie set or deleted in a Server Action | Next.js re-renders the current page and its layouts on the server ✅[^D3-mutating] | The UI must reflect the new cookie value ✅[^D3-mutating] |
| A mutation triggered while rendering (for example on a `?logout` query parameter) | Next.js prevents setting cookies or triggering cache revalidation within render ✅[^D3-data-security] | Mutations should never be a side effect in Server or Client Components; use a Server Action ✅[^D3-data-security] |
| A check in middleware or Proxy only | Not enough on its own: middleware has been bypassable ✅[^D3-arcjet] (Rank 4) | Put validation and authorization inside the action; `nextjs/build-and-deployment/proxy.md` explains the Proxy side |

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Server Function from a `<form action>` in a Server Component | Works before JavaScript loads; `FormData` arrives automatically ✅[^D3-mutating] | One at a time per client ✅[^D3-server-actions] |
| Server Function from an event handler | Callable from handlers such as `onClick`, and from `useEffect` ✅[^D3-mutating] | One at a time per client here too ✅[^D3-server-actions] |
| Route Handler | The guide's choice for non-mutation requests that need parallelism ✅[^D3-server-actions], and for webhooks and other callers outside a Server Action ✅[^D3-revalidate-tag] | No single-roundtrip re-render: a Route Handler call does not immediately refresh an open page's Client Cache ✅[^D3-revalidate-tag] |
| Fetch in a Server Component | The Mutating Data page's answer when parallel data fetching is needed ✅[^D3-mutating] | Not a way to write |

## [D3] Takeaways
- Treat every Server Function as a public POST endpoint: authenticate and authorize inside it, on the specific resource. [rule-candidate]
- Accept an ID plus the user's change, never whole records or ownership fields from the client; re-read the rest using the session. [rule-candidate]
- Validate every input, and return only the fields the UI renders. [rule-candidate]
- Keep database access and authorization in a server-only Data Access Layer; keep `'use server'` files thin. [rule-candidate]
- Do not fetch data through Server Functions; read in Server Components or a Route Handler. [rule-candidate]
- Keep secrets out of closures of inline actions, and set one `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` for all instances.

## [D3] Verification status
- Verified: 74 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: setting `partialPrefetching` explicitly. [^D1-caching]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: debug logging, the build timeout, request data in a cached scope. [^D1-use-cache]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the nested short-lived cache error. [^D1-cachelife]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the deprecated single-argument `revalidateTag`. [^D1-upgrade-16]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the steps, the segment config mapping, the codemod, validation, persistence, the troubleshooting rows. [^D1-migrating]

### D2: `nextjs/data-and-caching/revalidation.md`
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: time-based and on-demand revalidation, pairing them, the artifact. [^D2-use-cache]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs, 2026. Rank 1. Backs: `refresh`, `redirect` after a mutation. [^D2-mutating]
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: the single-roundtrip response, choosing a cache update. [^D2-server-actions]
- [How to think about data security in Next.js](https://nextjs.org/docs/app/guides/data-security) — Next.js docs, 2026. Rank 1. Backs: no cache revalidation during rendering. [^D2-data-security]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: stale-while-revalidate behaviour, profiles, assigning tags, client effects, the deprecated form. [^D2-revalidate-tag]
- [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) — Next.js docs, 2026. Rank 1. Backs: when to use `updateTag` or `revalidateTag`. [^D2-cache-tag]
- [revalidatePath (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/revalidatePath.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: effect per call site, `type`, rewrites, route groups, relation to tags. [^D2-revalidate-path]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: profile timings, Client Cache behaviour, the 30-second minimum. [^D2-cachelife]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the required profile argument, `updateTag` semantics, when to use which. [^D2-upgrade-16]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `updateTag` call site, the webhook example. [^D2-migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: what `refresh()` refreshes. [^D2-next16]
- [Caching audits: Five antipatterns that cost you performance and money](https://vercel.com/kb/fde/caching-antipatterns) — Vercel Knowledge Base, 2026. Rank 1. Backs: tag and purge-endpoint pitfalls, the "Next 16.3+" note. [^D2-antipatterns]

### D3: `nextjs/data-and-caching/server-functions.md`
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: the Next.js definition of a Server Action. [^D3-glossary]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs, 2026. Rank 1. Backs: defining and invoking Server Functions, forms, progressive enhancement, POST, revalidating, redirect, cookies. [^D3-mutating]
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: action references, sequential dispatch, the security boundary, input shape, the worked example, deploys. [^D3-server-actions]
- [How to think about data security in Next.js](https://nextjs.org/docs/app/guides/data-security) — Next.js docs, 2026. Rank 1. Backs: checks inside actions, the Data Access Layer, built-in protections, closures, encryption key, allowed origins, the artifact. [^D3-data-security]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: Route Handlers as the call site outside a Server Action. [^D3-revalidate-tag]
- [Server Functions](https://react.dev/reference/rsc/server-functions) — React docs (v19.3), 2026. Rank 1. Backs: React's definition of a Server Action, `useActionState` with a Server Function, `permalink`. [^D3-react-sf]
- [useActionState](https://react.dev/reference/react/useActionState) — React docs (v19.3), 2026. Rank 1. Backs: the hook's signature, serializable `initialState`. [^D3-use-action-state]
- [How to Think About Security in Next.js](https://nextjs.org/blog/security-nextjs-server-components-actions) — Next.js blog, 2023. Rank 4. Backs: the 2023 action identifier, `.bind()` arguments. [^D3-security-2023]
- [Are Next.js server actions a security risk?](https://blog.arcjet.com/next-js-server-action-security/) — Arcjet blog, 2024 (updated 2026). Rank 4. Backs: action IDs are not a control, keys across replicas, middleware alone. [^D3-arcjet]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024. Rank 4. Backs: the older advice on fetching with Server Actions. [^D3-mistakes]
- [Next.js innovation vs stability: Server Actions still lack parallelism and abort capabilities (Discussion #84893)](https://github.com/vercel/next.js/discussions/84893) — GitHub discussion, 2025. Rank 6. Backs: one report of queued Server Actions. [^D3-discussion]
