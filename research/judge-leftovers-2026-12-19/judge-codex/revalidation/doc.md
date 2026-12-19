# Changed passages: knowledge/nextjs/data-and-caching/revalidation.md
Commit: bb25b9d3. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.


## Worked example
**Source walkthrough, not a recorded run.** A shop with the artifact above: `getProducts()` is cached with `cacheLife('hours')` and tagged `products`. The outcomes are derived from the cited pages, not observed.

**A. A shop employee edits a price in the admin form (own write).**
1. The form submits the Server Action `updateProduct`, which writes to the database and calls `updateTag('products')`.
2. In the same HTTP request, Next.js re-renders the current route; that render reads `getProducts()` and waits for fresh data ✅[^server-actions].
3. The response carries the new RSC Payload, so the employee's page shows the new price in the same roundtrip, with no follow-up fetch ✅[^server-actions]. Prefetched routes in the employee's Client Cache are cleared ✅[^cachelife].

**B. The supplier's system changes the catalog and calls the webhook (content update).**
1. The Route Handler calls `revalidateTag('products', 'max')` and returns `{ ok: true }`. Nothing is regenerated yet ✅[^revalidate-tag].
2. The next visitor of a page that uses the tag is served the stale catalog, and that request starts the revalidation ✅[^revalidate-tag].
3. A visitor after the revalidation completed gets the new catalog. A customer who had a product page open keeps what is on screen: the Route Handler call did not refresh an open page's Client Cache ✅[^revalidate-tag].

**C. The same webhook, when the old data must not be served at all.** The Route Handler calls `revalidateTag('products', { expire: 0 })`: `updateTag` is not available in a Route Handler ✅[^revalidate-tag] ✅[^migrating], and with `{ expire: 0 }` stale content is never served, so the next request is a blocking revalidate ✅[^revalidate-tag].


## Edge cases
…
| Case | What happens | Why |
|---|---|---|
…
| `revalidatePath` on a route behind a rewrite or inside a route group | With rewrites, pass the destination path, not the source shown in the address bar; with `type`, include the route group, or that page or layout is not invalidated ✅[^revalidate-path] | The reference explains the rewrite rule this way: `revalidatePath` operates on the route file structure, not the URL visible to users, because cache entries are tagged by the route file that renders them. With `type`, `path` is a route file path; without `type`, it is a literal URL path ✅[^revalidate-path] |

## Trade-offs
…
| Option | Gains | Costs |
|---|---|---|
…
| `revalidateTag(tag, 'max')` | Within the stale-serving window (one year with `'max'`, How it works step 3), subsequent reads get the stale value while a fresh fetch happens in the background ✅[^server-actions][^revalidate-tag] | No immediate re-render; the change shows on a later read ✅[^server-actions] |

## References
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: the single-roundtrip response, choosing a cache update. [^server-actions]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: stale-while-revalidate behaviour, profiles, assigning tags, client effects, the deprecated form. [^revalidate-tag]
- [revalidatePath (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/revalidatePath.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: effect per call site, `type`, rewrites, route groups, relation to tags. [^revalidate-path]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: profile timings, Client Cache behaviour, the 30-second minimum. [^cachelife]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `updateTag` call site, the webhook example. [^migrating]
