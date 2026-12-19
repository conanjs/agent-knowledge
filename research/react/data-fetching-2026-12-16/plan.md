# Plan: React data-fetching and caching libraries with the Next.js 16 App Router

Run: `research/react/data-fetching-2026-12-16`, requested 2026-12-16. Status: awaiting V's approval.

## Question

How do TanStack Query 5 (`@tanstack/react-query` 5.108), SWR 2.5, RTK Query (in `@reduxjs/toolkit` 2.16) and Apollo Client 4.3 cache, deduplicate, revalidate and invalidate data, handle mutations and optimistic updates, and how does each work with the Next.js 16 App Router (prefetching in Server Components and hydration, streaming, per-request clients on the server, and which layer owns what between the client cache and Next.js's server cache and router cache, including how a mutation must invalidate both)? Versions are npm `latest` on 2026-12-16; workers record the version each page describes.

## Sub-questions per profile

- **taxonomy**: the parts and the official names each library gives them, so later workers search with the right words. TanStack Query: query key, query function, `QueryClient` / `QueryCache`, fresh/stale/inactive, `staleTime`, `gcTime` (the v5 name of `cacheTime`), invalidation, `dehydrate` / `HydrationBoundary`. SWR: key, fetcher, deduplication, revalidation, `mutate` (bound and global), `SWRConfig` `fallback`. RTK Query: `createApi`, endpoints, cache entries and subscriptions, tags (`providesTags` / `invalidatesTags`), `keepUnusedDataFor`. Apollo Client: `InMemoryCache`, normalization, cache IDs (`__typename` + `id`, `keyFields`), type policies, fetch policies, `refetchQueries`, `cache.modify` / `evict`. Next.js side only as the library docs name it (Server Component, Client Component, router cache, data cache, `revalidatePath` / `revalidateTag`, `router.refresh`). Must find: one official definition per term.
- **ground-truth**: the exact mechanics and defaults from each library's own docs: TanStack Query's important defaults (`staleTime: 0`, `gcTime` 5 minutes, refetch triggers, retries), deduplication, invalidation and optimistic updates, and its Advanced SSR guide (a `QueryClient` per request on the server, prefetch + `dehydrate` + `HydrationBoundary`, streaming pending queries, why `staleTime` above 0 matters with SSR); SWR's revalidation triggers, `dedupingInterval` and `mutate` / optimistic options, and its Next.js App Router page; RTK Query's cache lifetime, tag invalidation and optimistic updates (`onQueryStarted`, `updateQueryData`), and what it says about SSR; Apollo Client 4's normalized cache, fetch policies, mutation cache updates and optimistic responses, and the official Next.js integration (`@apollo/client-integration-nextjs`: `registerApolloClient`, the provider, streaming). Must find: each default value and each MUST/SHOULD with its exact wording and version.
- **practitioner**: how maintainers and experienced users apply these in production: query-key factories and structure, choosing `staleTime`, invalidating after mutations, combining a client cache with Server Components (when to prefetch on the server, when not to use a client library at all), and how a Server Action / Route Handler mutation is paired with client-cache invalidation and Next.js revalidation. Must find: concrete practices with the reasons the authors give.
- **pitfall**: misconceptions and failure modes, each with what breaks. Target these, and add others the sources record:
  1. "Next.js caching makes a client cache library unnecessary", and the reverse, "with TanStack Query the Next.js cache does not matter";
  2. "the `staleTime: 0` default means data is refetched constantly" / "means data is always right";
  3. "a `QueryClient` can be a module-level singleton on the server";
  4. "invalidating the client cache also refreshes server-rendered data".
  Must find: for each, a source that refutes it, what holds instead, and the harm of acting on it.

## Scope

Out of scope:
- Next.js's own caching internals (data cache, full route cache, router cache mechanics, `use cache`, `cacheLife`): a sibling run covers them under `knowledge/nextjs/data-and-caching/`. This doc describes them only as far as the library docs do, and links there.
- The Pages Router (`getServerSideProps`, `getStaticProps`), React Native, Relay and urql, the non-React adapters of TanStack Query.
- Infinite and paginated queries beyond a mention; GraphQL server setup; Redux store design outside RTK Query (`knowledge/react/state-management/`).
- The `fetch` API, promises and HTTP caching headers.

Already in `knowledge/`, to link from `## Related` instead of repeating:
- `knowledge/javascript/browser/network-requests-in-depth.md` (fetch options, abort)
- `knowledge/javascript/async/promises.md` (promises)
- `knowledge/javascript/best-practices/browser-component-frameworks.md` (`JB-F7` fetch waterfalls in effects, `JB-F9` `'use client'` on leaves)
- `knowledge/performance/overload-and-coalescing.md` (stale-while-revalidate and request coalescing in general)
- `knowledge/web-apis/index.md` (HTTP API design)
- `knowledge/security/jwt-storage-and-revocation-deep-dive.md` (tokens a fetcher sends; link only)
- Sibling subtopics, empty today: `knowledge/nextjs/data-and-caching/index.md`, `knowledge/react/state-management/index.md`

## Run settings

- `topic: react/data-fetching` (folder exists, empty index). Doc written to `RUN/doc.md`; proposed final name `knowledge/react/data-fetching/react-data-fetching-libraries-deep-dive.md`.
- `MODE: full-verified`. `CAP: 4` per profile.
- Seeds per profile (workers confirm each and the version it describes; when a docs site renders client-side and saves little text, they use the Markdown source in the project's GitHub repository, e.g. `github.com/TanStack/query/tree/main/docs`, `github.com/vercel/swr-site`, `github.com/reduxjs/redux-toolkit/tree/master/docs/rtk-query`, `github.com/apollographql/apollo-client/tree/main/docs`):
  - taxonomy: https://tanstack.com/query/latest/docs/framework/react/overview
  - ground-truth, in priority order: https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr , https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults , https://swr.vercel.app/docs/with-nextjs , https://redux-toolkit.js.org/rtk-query/overview , https://www.apollographql.com/docs/react/caching/overview , https://swr.vercel.app/docs/revalidation
  - practitioner: https://tkdodo.eu/blog/practical-react-query , https://github.com/apollographql/apollo-client-integrations
  - pitfall: https://tkdodo.eu/blog/react-query-as-a-state-manager
- Rate limits: eight other sessions fetch at the same time; each worker is told to back off on a rate limit (wait, then one retry, then move to another source) instead of retrying hard.
- Probes: none planned. The code harness runs with no network, so it cannot install `@tanstack/query-core` or the other libraries; every claim rests on saved pages.

## Risks

- **CAP 4 versus six ground-truth seeds.** With CAP 4 the ground-truth worker keeps only the first four seeds (TanStack SSR, TanStack defaults, SWR with Next.js, RTK Query overview), so Apollo's cache mechanics and SWR's revalidation triggers would rest on taxonomy and practitioner pages. Option: ground-truth `CAP: 6` (about +70k tokens).
- **Breadth versus 80 claims.** Four libraries times eight aspects, plus the Next.js boundary, must fit in at most 80 judged claims. The doc will be a comparison: TanStack Query in most depth (it has the fullest SSR guidance), the other three at the level of their cache model, invalidation, optimistic updates and Next.js integration. Depth left out goes in the report as "not covered".

## Token estimate

- Workers: 4 x about 135k = about 540k.
- Judge: about 2,600 tokens x up to 80 claims = about 210k per round; 1 round expected, at most 3 (2 patch rounds) = 210k to 630k.
- Orchestrator (reading passages, writing, checks, patches): about 200k to 300k.
- Total: about 0.95M expected, about 1.5M at worst. With ground-truth `CAP: 6`: add about 70k.
