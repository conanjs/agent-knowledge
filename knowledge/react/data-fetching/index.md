---
schema: topic-index/v1
kind: subtopic
topic: react/data-fetching
last-updated: 2026-12-16
---

# React data-fetching libraries

Client-side fetching and caching of server data in React: what a client server-state cache does (keys, staleness, refetch triggers, invalidation, optimistic updates), how TanStack Query 5, SWR 2, RTK Query and Apollo Client 4 differ, and how such a cache works next to Server Components in the Next.js App Router, including prefetching and hydration, and where Redux Toolkit and RTK Query sit in an App Router app. Not covered: Next.js's own Data Cache, Full Route Cache and Router Cache (see `nextjs/data-and-caching/`), client state and Redux outside RTK Query (see `react/state-management/`), infinite queries, the Pages Router, React Native, and GraphQL servers.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [client-cache-model.md](client-cache-model.md) | concept | What a client server-state cache does, told through TanStack Query: keys, fresh and stale, when a query refetches, `staleTime` versus `gcTime`, invalidation, optimistic updates | verified |
| [libraries-compared.md](libraries-compared.md) | reference | TanStack Query, SWR, RTK Query and Apollo Client side by side: cache model and key, exact defaults, refetch triggers, invalidation and mutation APIs, App Router entry points, the rules each project states | verified |
| [client-cache-with-nextjs-app-router.md](client-cache-with-nextjs-app-router.md) | concept | Which layer owns what with Server Components: a client per request, prefetch and hydration, streaming, and why a mutation has to refresh both the client cache and what Next.js rendered | verified |
| [prefetch-and-hydrate-tanstack-query.md](prefetch-and-hydrate-tanstack-query.md) | how-to | Steps to prefetch in a Server Component and hydrate with TanStack Query in the App Router, with the optional streaming variant, checks and troubleshooting | verified |
| [data-fetching-libraries-deep-dive.md](data-fetching-libraries-deep-dive.md) | deep-dive | The four libraries and their App Router integration end to end, with four misconceptions refuted; synthesized into the four docs above | verified |
| [rtk-query-with-nextjs-app-router.md](rtk-query-with-nextjs-app-router.md) | concept | Redux Toolkit and RTK Query in the App Router: a store per request with `makeStore` and `StoreProvider`, initial data and per-route state, RTK Query on the client only, and RTK Query tags versus Next.js revalidation | verified |
| [rtk-query-with-app-router-deep-dive.md](rtk-query-with-app-router-deep-dive.md) | deep-dive | Redux's App Router guide, RTK Query's Pages Router SSR page, tags versus Next.js revalidation, three misconceptions and the maintainer threads on seeding RTK Query from Server Components; synthesized into rtk-query-with-nextjs-app-router.md | verified |

## References
- [TanStack Query documentation](https://tanstack.com/query/latest) — TanStack, living. Backs: subtopic scope.
- [API](https://swr.vercel.app/docs/api) — SWR docs, living. Backs: subtopic scope.
- [RTK Query Overview](https://redux-toolkit.js.org/rtk-query/overview) — Redux Toolkit docs, living. Backs: subtopic scope.
- [Caching in Apollo Client](https://www.apollographql.com/docs/react/caching/overview) — Apollo GraphQL docs, living. Backs: subtopic scope.

## Related
- `react/state-management/` — client state, client stores and Redux outside RTK Query.
- `nextjs/data-and-caching/` — Next.js's own server and router caches.
- `javascript/best-practices/browser-component-frameworks.md` — fetch waterfalls in effects (`JB-F7`) and `'use client'` on leaf components (`JB-F9`).
- `javascript/best-practices/browser-network-requests.md` — rules for the requests a fetcher sends.
- `javascript/browser/network-requests-in-depth.md` — `fetch` options and aborting requests.
- `javascript/async/promises.md` — what a query function or fetcher returns.
- `performance/overload-and-coalescing.md` — stale-while-revalidate and request coalescing in general.
- `security/` — storing and revoking the tokens a fetcher sends.
