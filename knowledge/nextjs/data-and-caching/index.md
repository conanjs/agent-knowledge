---
schema: topic-index/v1
kind: subtopic
topic: nextjs/data-and-caching
last-updated: 2026-12-16
---

# Next.js data and caching

How a Next.js 16 App Router app reads and writes data on the server: fetching in Server Components (sequential, parallel, preloading, streaming behind `<Suspense>`), the caching layers from the data source to the browser and what is cached by default in 14, 15 and 16, revalidation by time (`cacheLife`) and on demand (`revalidateTag`, `updateTag`, `revalidatePath`, `refresh`), Server Functions and their security model, and the migration from cached `fetch` calls and route segment config to `use cache`. Not covered: how a route is rendered, streamed and navigated (`nextjs/rendering-and-routing/`), `proxy.ts`, cache handlers and several server instances (`nextjs/build-and-deployment/`), client fetching libraries (`react/data-fetching/`), and Actions and hooks as React features (`react/core/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [caching-layers.md](caching-layers.md) | concept | The five layers (memoization, `use cache`, the previous model's `fetch` Data Cache, the static shell, the Client Cache), who owns each, how long each lasts, and the defaults by version | verified |
| [fetching-data-in-server-components.md](fetching-data-in-server-components.md) | concept | `fetch` and database calls in Server Components, memoization and `React.cache`, sequential versus parallel requests, preloading, `loading.js` versus `<Suspense>` | verified |
| [revalidation.md](revalidation.md) | concept | Time-based expiry with `cacheLife`, `revalidateTag` and its profile, `updateTag`, `revalidatePath`, `refresh`; own write versus content update; effect on the current response and the Client Cache | verified |
| [server-functions.md](server-functions.md) | concept | `'use server'`, how a Server Function is called, forms and progressive enhancement, `useActionState`, sequential dispatch, and the checks that belong inside every function | verified |
| [caching-and-revalidation-reference.md](caching-and-revalidation-reference.md) | reference | Defaults by version, `cacheLife` profiles and rules, revalidation API signatures and call sites, tag and path limits, `use cache` rules, Server Function limits | verified |
| [migrate-fetch-cache-to-use-cache.md](migrate-fetch-cache-to-use-cache.md) | how-to | Enabling Cache Components and replacing `fetch` cache options and route segment config with `use cache`, `cacheLife` and `cacheTag`; verification and troubleshooting | verified |
| [data-and-caching-deep-dive.md](data-and-caching-deep-dive.md) | deep-dive | Data fetching, caching, revalidation and Server Functions in Next.js 16 end to end, with the misconceptions and source conflicts; synthesized into the six docs above | verified |

## References
- [Next.js App Router documentation](https://nextjs.org/docs/app) — Vercel, living. Backs: subtopic scope.

## Related
- `nextjs/rendering-and-routing/` — prerendering, streaming and navigation, which decide when cached data is read.
- `nextjs/build-and-deployment/` — `proxy.ts`, cache handlers, and what several instances must share.
- `nextjs/versions-and-upgrade.md` — the 15 → 16 upgrade around these caching changes.
- `react/data-fetching/` — client cache libraries next to the Next.js caches.
- `react/core/suspense-transitions-and-actions.md` — Suspense, Actions and `useActionState` in React itself.
- `security/jwt-storage-and-revocation-deep-dive.md` — sessions and cookies behind the checks in Server Functions.
- `web-apis/http-error-mapping.md` — error responses of endpoints.
- `performance/optimization/caching.md` — caching and invalidation in general.
