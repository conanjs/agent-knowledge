---
schema: knowledge-doc/v1
type: reference
topic: react/data-fetching
status: verified
applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"]
last-verified: 2026-12-16
last-updated: 2026-12-19
derived-from: [react/data-fetching/data-fetching-libraries-deep-dive.md]
tags: [react, tanstack-query, swr, rtk-query, apollo-client, defaults, stale-time, deduping-interval, keep-unused-data-for, fetch-policy, invalidation, optimistic-updates, nextjs]
ranked-sources: true
---

# TanStack Query, SWR, RTK Query and Apollo Client compared

## Summary
**TL;DR:** All four libraries keep a client-side cache of server data, and they differ in what names an entry and how a mutation marks entries out of date. TanStack Query and SWR key entries by a key you pass ✅[^tq-overview][^swr-api], RTK Query by endpoint plus serialized arguments, with tags for invalidation ✅[^rtk-cache-behavior][^rtk-createapi], and Apollo Client normalizes GraphQL objects by cache ID ✅[^apollo-cache]. Their defaults differ just as much: TanStack Query treats cached data as stale at once ✅[^tq-defaults], SWR deduplicates same-key requests for 2000 ms ✅[^swr-api], RTK Query sends a request only if no cache data exists ✅[^rtk-refetching], and Apollo Client answers from the cache when it holds all the requested data ✅[^apollo-queries].
**Use this when:** you choose one of the four for a React or Next.js app, look up a default (`gcTime`, `dedupingInterval`, `keepUnusedDataFor`, `fetchPolicy`), need the name of an invalidation or optimistic-update API, or check a rule one of the projects states.
**Not this doc:** how such a cache works step by step → `react/data-fetching/client-cache-model.md`; what happens next to Server Components → `react/data-fetching/client-cache-with-nextjs-app-router.md`; the TanStack Query setup steps → `react/data-fetching/prefetch-and-hydrate-tanstack-query.md`.

## Scope
The catalog covers TanStack Query 5, SWR 2.x, RTK Query (the data-fetching part of Redux Toolkit) and Apollo Client 4, as their own docs described them on 2026-12-16, plus `@apollo/client-integration-nextjs` 0.14.5. It lists the cache model and key, default values, what triggers a refetch, the invalidation and mutation APIs (API = application programming interface), the Next.js App Router entry points and the rules each project states. A "key" names one cache entry, the way a label names one drawer of a filing cabinet: `['todos']` in TanStack Query, `'/api/user'` in SWR. Out of scope: infinite queries, the Pages Router except where a row says so, React Native, GraphQL servers, and Next.js's own caches.

## Catalog
### Cache model and key

| Library | Setup | What names an entry | Cache model |
|---|---|---|---|
| TanStack Query | A `QueryClient` provided with `QueryClientProvider` ✅[^tq-overview] | The `queryKey`, an array such as `['repoData']`, passed to `useQuery` with a `queryFn` ✅[^tq-overview] | One entry per key; instances with the same key share its data and status ✅[^tq-caching] |
| SWR | `useSWR(key, fetcher, options)` returns `data`, `error`, `isLoading`, `isValidating` and `mutate` ✅[^swr-api] | The `key`: a unique string for the request, or a function, array or `null` ✅[^swr-api] | One entry per key; the fetcher is a function that returns a Promise ✅[^swr-api] |
| RTK Query | `createApi` defines "endpoints" and generates an "API slice" holding Redux logic and, optionally, React hooks; endpoint types are `query`, `infiniteQuery` and `mutation` ✅[^rtk-createapi] | The endpoint plus its serialized parameters, stored as a `queryCacheKey` ✅[^rtk-cache-behavior] | One entry per endpoint and parameter combination; a later request with the same `queryCacheKey` is de-duped against the first and shares its data ✅[^rtk-cache-behavior] |
| Apollo Client | A local, normalized, in-memory cache of GraphQL results (`InMemoryCache`) ✅[^apollo-cache] | A cache ID per object: by default `__typename` and `id` (or `_id`) joined by a colon, such as `Planet:cGxhbmV0czox` ✅[^apollo-cache] | A flat lookup table of objects that can reference each other, which enables Apollo Client to respond to queries for already-cached data without a network request (see `fetchPolicy` below) ✅[^apollo-cache] |

How Apollo Client normalizes a response:

| Step | What the cache does |
|---|---|
| 1 | Identifies the distinct objects in the query response ✅[^apollo-cache] |
| 2 | Generates a cache ID for each ✅[^apollo-cache] |
| 3 | Replaces each field that holds an object with a reference, `{ "__ref": "Planet:cGxhbmV0czox" }` ✅[^apollo-cache] |
| 4 | Stores the resulting objects in the flat lookup table ✅[^apollo-cache] |
| Merge | An incoming object with the same cache ID as a cached one is merged into it; incoming values overwrite the fields both share ✅[^apollo-cache] |

### Defaults

| Library | Option | Default |
|---|---|---|
| TanStack Query | `staleTime` | cached data is considered stale by default; the caching guide gives the default as 0 ✅[^tq-defaults][^tq-caching] |
| TanStack Query | `gcTime` | inactive queries garbage collected after 5 minutes (`5 * 60 * 1000` ms) ✅[^tq-defaults] |
| TanStack Query | `retry` / `retryDelay` | failed queries retried 3 times, with exponential backoff, before the error reaches the UI (user interface) ✅[^tq-defaults] |
| TanStack Query | structural sharing | on: an unchanged result keeps its data reference; JSON-compatible values only ✅[^tq-defaults] |
| SWR | `dedupingInterval` | `2000`: requests with the same key in that many milliseconds are deduplicated ✅[^swr-api] |
| SWR | `revalidateIfStale` / `revalidateOnFocus` / `revalidateOnReconnect` / `refreshInterval` | `true` / `true` / `true` / `0` (polling off) ✅[^swr-api] |
| SWR | `focusThrottleInterval` / `shouldRetryOnError` / `errorRetryInterval` | `5000` ms / `true` / `5000` ms (`10` s under a slow network, 2G, `<= 70Kbps`) ✅[^swr-api] |
| SWR | `mutate` options `revalidate` / `populateCache` / `rollbackOnError` / `throwOnError` | all `true` ✅[^swr-mutation] |
| SWR | `useSWRMutation` option `populateCache` | `false`; its other options default like `mutate`'s ✅[^swr-mutation] |
| RTK Query | `keepUnusedDataFor` | `60` seconds after the last component unsubscribes ✅[^rtk-createapi] |
| RTK Query | `refetchOnMountOrArgChange` / `refetchOnFocus` / `refetchOnReconnect` | `false` / `false` / `false` ✅[^rtk-createapi] |
| Apollo Client | query `fetchPolicy` | `cache-first`: returns cached data if all of it is present, otherwise queries the server ✅[^apollo-queries] |
| Apollo Client | mutation `fetchPolicy` | `network-only` (the result is written to the cache); mutations support only `network-only` and `no-cache` ✅[^apollo-mutations] |
| Apollo Client | mutation `awaitRefetchQueries` | `false`: queries are refetched asynchronously ✅[^apollo-mutations] |

Apollo Client's query fetch policies:

| `fetchPolicy` | Behaviour |
|---|---|
| `cache-first` (default) | Returns cached data when all of it is in the cache and does not query the server ✅[^apollo-queries] |
| `cache-and-network` | Runs the full query against both the cache and the server; the query updates if the server result changes cached fields ✅[^apollo-queries] |
| `network-only` | Queries the server without first checking the cache, and stores the result in the cache ✅[^apollo-queries] |
| `no-cache` | Like `network-only`, but the result is not stored and external cache updates are ignored ✅[^apollo-queries] |
| `cache-only` | Runs the query only against the cache and never queries the server ✅[^apollo-queries] |

### What triggers a refetch

| Library | Trigger | Condition |
|---|---|---|
| TanStack Query | A new instance mounts, the window is refocused, the network reconnects ✅[^tq-defaults] | Only for a stale query; `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` change the trigger points ✅[^tq-defaults] |
| TanStack Query | `refetchInterval` | Periodic, independent of `staleTime` ✅[^tq-defaults] |
| SWR | The page is re-focused or the user switches tabs; the network recovers ✅[^swr-revalidation] | Both on by default; turned off with `revalidateOnFocus` and `revalidateOnReconnect` ✅[^swr-revalidation] |
| SWR | `refreshInterval` | Polling runs only while the hook's component is on screen; `refreshWhenHidden` and `refreshWhenOffline` are off by default ✅[^swr-revalidation] |
| SWR | A hook mounts | `revalidateOnMount` is `undefined` by default; when defined, `true` starts a request and `false` stops it ✅[^swr-revalidation]. `revalidateIfStale` controls whether SWR revalidates when it mounts and there is stale data ✅[^swr-revalidation] |
| RTK Query | A subscription is added for a query endpoint | A request is sent only if the cache data does not exist yet ✅[^rtk-refetching] |
| RTK Query | `refetchOnMountOrArgChange` | `true` always refetches when a new subscriber is added; a number (seconds) refetches only if that much time has passed since the last fulfilled result ✅[^rtk-createapi] |
| RTK Query | `refetchOnFocus` / `refetchOnReconnect` | Off by default, and both require `setupListeners` to have been called ✅[^rtk-createapi] |
| RTK Query | A mutation invalidates a tag the query provides | The query is refetched if components still use the data; otherwise the data is removed from the cache ✅[^rtk-refetching] |
| Apollo Client | `fetchPolicy` per query | Used for the query's first execution; `nextFetchPolicy`, when provided, decides how the query responds to future cache updates ✅[^apollo-queries] |

### Invalidation after a mutation

| Library | API | Behaviour |
|---|---|---|
| TanStack Query | `queryClient.invalidateQueries({ queryKey })` | Called in a mutation's `onSettled`, it refetches after error or success ✅[^tq-optimistic]; it has no effect on a query with `staleTime: 'static'` ✅[^tq-defaults] |
| SWR | `mutate(key)` or the bound `mutate()` without data | Marks the data as expired and triggers a refetch, broadcast to the SWR hooks under the same cache provider ✅[^swr-mutation] |
| SWR | Global versus bound `mutate` | The global one can change any key; the one a hook returns changes only that hook's data ✅[^swr-mutation] |
| SWR | Global `mutate` with a filter function | The function receives each existing cache key and returns which keys to revalidate ✅[^swr-mutation] |
| RTK Query | `tagTypes`, `providesTags`, `invalidatesTags` | `tagTypes` names the tag types; query endpoints attach tags with `providesTags`, and mutation endpoints use `invalidatesTags` to say which cached data is refetched or removed ✅[^rtk-createapi] |
| RTK Query | Tag matching | A tag with only a type, such as `'Post'`, invalidates every provided tag of that type; a tag with a type and an ID, such as `{ type: 'Post', id: 1 }`, invalidates only that exact type and ID ✅[^rtk-refetching]. IDs are compared as strings, so `1` and `'1'` match ✅[^rtk-refetching] |
| Apollo Client | A mutation response that contains the changed objects | Apollo caches each by its key, for example `Todo:5`, and overwrites the fields the response includes ✅[^apollo-mutations] |
| Apollo Client | `update` function with `cache.modify` | One way to update a cached list directly without refetching: a newly cached object is not automatically added to list fields that should now include it, so you can define an `update` function (alternatively, `refetchQueries`, or `cache.writeQuery` / `cache.writeFragment` inside `update`) ✅[^apollo-mutations] |
| Apollo Client | `refetchQueries` | Refetches the named queries after the mutation; each must be an active query, and an inactive or unknown one logs a console warning ✅[^apollo-mutations] |

### Mutation and optimistic-update API

| Library | Mutation API | Optimistic update | Rollback |
|---|---|---|---|
| TanStack Query | `useMutation` with `onMutate`, `onError`, `onSettled` ✅[^tq-optimistic] | Write the cache in `onMutate`, or render the mutation's `variables` ✅[^tq-optimistic] | `onError` restores the snapshot that `onMutate` returned ✅[^tq-optimistic]; the recipe is in `react/data-fetching/client-cache-model.md` |
| SWR | `mutate(key, data, options)`; `useSWRMutation`, whose remote mutations are only triggered manually ✅[^swr-mutation] | `optimisticData`: data that updates the client cache immediately ✅[^swr-mutation] | `rollbackOnError`, `true` by default ✅[^swr-mutation] |
| RTK Query | `mutation` endpoints ✅[^rtk-createapi] | Dispatch `api.util.updateQueryData` inside `onQueryStarted` ✅[^rtk-manual] | The `.undo` property of the dispatch result, or `api.util.invalidateTags` to refetch ✅[^rtk-manual] |
| Apollo Client | `useMutation`, which does not run on render: you call the mutate function ✅[^apollo-mutations] | `optimisticResponse`: Apollo caches this temporary response until the mutation completes ✅[^apollo-mutations] | — |

### Next.js App Router entry points

The mechanism behind these rows is in `react/data-fetching/client-cache-with-nextjs-app-router.md`.

| Library | On the server | Handing over to the browser cache |
|---|---|---|
| TanStack Query | A `QueryClient` created in the Server Component prefetches ✅[^tq-ssr] | `dehydrate(queryClient)` passed to `HydrationBoundary` ✅[^tq-ssr] |
| SWR | `preload` starts the fetch in a Server Component; the hooks cannot be imported there ✅[^swr-nextjs] | The `cacheData` option of `<SWRConfig>`, experimental, SWR 2.5.0-beta.1 or later ✅[^swr-nextjs] |
| RTK Query | The server-rendering page describes Next.js only with `next-redux-wrapper` in `getStaticProps` or `getServerSideProps`, which are Pages Router functions ✅[^rtk-ssr] | Rehydration through the `extractRehydrationInfo` option of `createApi` ✅[^rtk-ssr] |
| Apollo Client | `registerApolloClient(makeClient)` returns `getClient`, `query` and `PreloadQuery` ✅[^apollo-nextjs-readme] | `ApolloNextAppProvider` for Client Components; since version 0.11, `PreloadQuery` moves a Server Component's result into the Client Component cache ✅[^apollo-nextjs-readme] |

### Rules each project states

| Library | Rule | Reason the project gives |
|---|---|---|
| TanStack Query | Do not use Next.js Server Actions to fetch data in a `queryFn`; fetch from an API route or an RPC (remote procedure call) layer, and keep Server Actions for `useMutation` ✅[^tq-ssr] | Called from the client, Server Actions run serially, which can leave queries stuck pending or the action never running ✅[^tq-ssr] |
| TanStack Query | Avoid `useState` for the browser `QueryClient` when no Suspense boundary sits between it and code that may suspend ✅[^tq-ssr] | React throws the client away if the initial render suspends ✅[^tq-ssr] |
| TanStack Query | Avoid rendering the result of `queryClient.query` on the server or passing it to another component, even a Client Component (a rule of thumb) ✅[^tq-ssr] | From the React Query perspective, treat Server Components as a place to prefetch data, nothing more (Server Components may still own other data) ✅[^tq-ssr] |
| TanStack Query | A new `QueryClient` for each Server Component that prefetches is the recommended approach; the alternative is one per request through React's `cache()` ✅[^tq-ssr] | `cache()` is scoped per request, "so we don't leak data between requests" ✅[^tq-ssr] |
| SWR | `cacheData` is supported only by `SWRConfig`; it cannot be passed to `useSWR` ✅[^swr-nextjs] | — |
| RTK Query | In most cases use `createApi` once per app, with "one API slice per base URL" as the rule of thumb ✅[^rtk-overview] | Tag invalidation does not cross slices, and every `createApi` adds its own middleware (Lookup notes) |
| RTK Query | Prefer automated re-fetching over manual cache updates in most situations ✅[^rtk-manual] | — |
| Apollo Client | As a best practice a mutation response should include every object the mutation modified ✅[^apollo-mutations] | Apollo can then normalize and cache them by `__typename` and `keyFields` ✅[^apollo-mutations] |
| Apollo Client with Next.js | The `HttpLink` URI must be absolute ✅[^apollo-nextjs-readme] | Relative URLs cannot be used in server-side rendering ✅[^apollo-nextjs-readme] |
| Apollo Client with Next.js | You should generally try not to have overlapping queries between Server Components and the server-side rendering of Client Components ✅[^apollo-nextjs-readme] | Queries made during server-side rendering can update in the browser as the cache updates, while queries made in Server Components are not updated in the browser ✅[^apollo-nextjs-readme] |
| Apollo Client with Next.js | Data loaded with `PreloadQuery` is client data and should never be referenced in Server Components ✅[^apollo-nextjs-readme] | — |

## Lookup notes
- **TanStack Query `staleTime` versus `gcTime`.** The first decides refetching, the second memory. `staleTime: Infinity` still allows manual invalidation; `'static'` does not ✅[^tq-defaults].
- **SWR global `mutate` needs a mounted hook.** Called with only a key, it does not update the cache or revalidate unless a mounted SWR hook uses that key ✅[^swr-mutation].
- **SWR `revalidateIfStale` on mount.** Set to `true`, it refetches only if there is cache data ✅[^swr-revalidation]. `useSWRImmutable` is the same as turning off `revalidateIfStale`, `revalidateOnFocus` and `revalidateOnReconnect` ✅[^swr-revalidation].
- **SWR's Server Component prefetch is experimental.** The page that recommends `preload` with `cacheData` also marks `cacheData` experimental ✅[^swr-nextjs].
- **RTK Query `keepUnusedDataFor` is a memory setting.** It controls how long unused data stays in the store and does not decide when data refetches ✅[^rtk-cache-behavior]. Subscriptions are reference-counted, and the timer starts when the count reaches zero ✅[^rtk-cache-behavior].
- **RTK Query `updateQueryData` versus `upsertQueryData`.** The first only updates an existing cache entry, and with no matching entry its recipe is not called; the second creates or replaces entries ✅[^rtk-manual].
- **RTK Query rollback races.** When many mutations overlap, rolling back with `.undo` can race; invalidating the tags on error is often simplest and safest ✅[^rtk-manual]. `undo({ ifUnchanged: true })` reverts only if the cached data is still the optimistic one, and plain `undo()` stays unconditional ✅[^rtk-manual].
- **RTK Query: several API slices.** Automatic tag invalidation works only within a single API slice, and every `createApi` call generates its own middleware, which checks every dispatched action; ten slices are noticeably slower ✅[^rtk-createapi].
- **RTK Query: a list and its items.** A mutation that invalidates `{ type: 'Post', id: 1 }` does not invalidate a query that provides only `'Post'`; a mutation invalidating `'Post'` without an ID still invalidates that query, refetching it if there is an active subscription or removing its data from the cache otherwise ✅[^rtk-refetching]. If mutations invalidate single items by ID, a list query that should refetch when any item changes has to provide a tag for each item, or a tag with an ID such as `'LIST'` that mutations also invalidate ✅[^rtk-refetching]. `'LIST'` is an arbitrary string, and a custom ID must not be able to collide with an ID a query result returns ✅[^rtk-refetching].
- **RTK Query: why `'LIST'` saves requests.** With 100 posts on screen, each subscribed to a `getPost` query, an `addPost` mutation that invalidates the root `'Posts'` tag re-runs every query that provides `'Posts'`: 100 requests. If it invalidates only `{ type: 'Posts', id: 'LIST' }`, only `getPosts` re-runs and the network tab shows one new `GET /posts` ✅[^rtk-refetching].
- **RTK Query with the App Router.** The saved RTK Query pages give no App Router guidance; the Next.js row above is the Pages Router workflow. Redux's own App Router guidance, RTK Query included, is in `react/data-fetching/rtk-query-with-nextjs-app-router.md`; the store-per-request rule is in `react/state-management/stores-with-server-components.md`.
- **Apollo Client: an object without a cache ID.** With no `id` or `_id`, it is stored inside its parent object, so the cache is not always completely flat ✅[^apollo-cache].
- **Apollo Client: `update` runs twice with an optimistic response.** Once with the optimistic result and again with the actual result ✅[^apollo-mutations].
- **Apollo Client: adding to a list.** An `ADD_TODO` mutation's returned `Todo` is cached, but the cached `ROOT_QUERY.todos` list watched by `GET_TODOS` is not updated, so the `update` function uses `cache.modify` to append a reference to the new `Todo` ✅[^apollo-mutations].
- **Apollo Client with Next.js: `fetch` options and tests.** `fetchOptions` on the `HttpLink` pass Next.js-related `fetch` options, and `context.fetchOptions` overrides them for one query ✅[^apollo-nextjs-readme]. The package uses some singleton instances on the browser side; tests must reset them between tests, and the `resetApolloClientSingletons` helper does that (`afterEach(resetApolloClientSingletons)`) ✅[^apollo-nextjs-readme].
- **Practitioner note on `gcTime`.** The TanStack Query maintainer has rarely needed to change it; `staleTime` is the setting he tunes ✅[^tkdodo-practical].

## Takeaways
- Compare the libraries on two questions first: what names a cache entry (a key you pass, an endpoint with its arguments, or an object's cache ID), and how a mutation marks entries out of date (by key, by tag, or by writing the changed objects).
- Write down the refetch defaults of the library you chose: TanStack Query and SWR refetch on focus and reconnect out of the box, RTK Query does not until you opt in and call `setupListeners`. [rule-candidate]
- In RTK Query, invalidate a `'LIST'` ID for list changes and item IDs for item changes, not the root tag. [rule-candidate]
- In RTK Query keep one API slice per base URL. [rule-candidate]
- With Apollo Client, return every modified object from a mutation and use `update` only for lists. [rule-candidate]

## Verification status
- Verified: 125 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/data-fetching/data-fetching-libraries-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- [Overview](https://tanstack.com/query/latest/docs/framework/react/overview) — TanStack Query docs (v5 latest), living. Rank 1. Backs: `QueryClient`, `queryKey` / `queryFn` (Catalog, cache model). [^tq-overview]
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: stale by default, refetch triggers, `staleTime` values, `gcTime`, retries, structural sharing (Catalog, defaults and triggers; Lookup notes). [^tq-defaults]
- [Caching Examples](https://tanstack.com/query/latest/docs/framework/react/guides/caching) — TanStack Query docs (v5 latest), living. Rank 1. Backs: default `staleTime` of 0, shared data and status per key (Catalog). [^tq-caching]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: App Router entry points, the four TanStack Query rules (Catalog). [^tq-ssr]
- [Optimistic Updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) — TanStack Query docs (v5 latest), living. Rank 1. Backs: `invalidateQueries` in `onSettled`, `onMutate` / `onError`, `variables` (Catalog, invalidation and mutation). [^tq-optimistic]
- [API](https://swr.vercel.app/docs/api) — SWR docs, living. Rank 1. Backs: `useSWR` signature, key, fetcher, option defaults (Summary, Catalog). [^swr-api]
- [Automatic Revalidation](https://swr.vercel.app/docs/revalidation) — SWR docs, living. Rank 1. Backs: focus, reconnect, interval and mount revalidation, `useSWRImmutable` (Catalog, triggers; Lookup notes). [^swr-revalidation]
- [Mutation & Revalidation](https://swr.vercel.app/docs/mutation) — SWR docs, living. Rank 1. Backs: global and bound `mutate`, `mutate` options, filter function, `useSWRMutation` and its `populateCache` default (Catalog; Lookup notes). [^swr-mutation]
- [Usage with Next.js](https://swr.vercel.app/docs/with-nextjs) — SWR docs, living (`cacheData` needs 2.5.0-beta.1). Rank 1. Backs: `preload`, `cacheData`, hooks not importable in Server Components (Catalog; Lookup notes). [^swr-nextjs]
- [RTK Query Overview](https://redux-toolkit.js.org/rtk-query/overview) — Redux Toolkit docs, living. Rank 1. Backs: one API slice per base URL (Catalog, rules). [^rtk-overview]
- [createApi](https://redux-toolkit.js.org/rtk-query/api/createApi) — Redux Toolkit docs, living. Rank 1. Backs: API slice, endpoints, tags, `keepUnusedDataFor`, `refetchOnMountOrArgChange`, `refetchOnFocus`, `refetchOnReconnect`, several slices (Summary, Catalog, Lookup notes). [^rtk-createapi]
- [Cache Behavior](https://redux-toolkit.js.org/rtk-query/usage/cache-behavior) — Redux Toolkit docs, living. Rank 1. Backs: `queryCacheKey`, de-duplication, reference-counted subscriptions, `keepUnusedDataFor` as a memory setting (Summary, Catalog, Lookup notes). [^rtk-cache-behavior]
- [Automated Re-fetching](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: subscriptions, tag invalidation and matching rules, `'LIST'` IDs, the 100-posts example (Summary, Catalog, Lookup notes). [^rtk-refetching]
- [Manual Cache Updates](https://redux-toolkit.js.org/rtk-query/usage/manual-cache-updates) — Redux Toolkit docs, living. Rank 1. Backs: `updateQueryData` / `upsertQueryData`, optimistic update and rollback, preferring automated re-fetching (Catalog, Lookup notes). [^rtk-manual]
- [Server Side Rendering](https://redux-toolkit.js.org/rtk-query/usage/server-side-rendering) — Redux Toolkit docs, living. Rank 1. Backs: Next.js through `next-redux-wrapper`, `extractRehydrationInfo` (Catalog, Next.js entry points). [^rtk-ssr]
- [Caching in Apollo Client](https://www.apollographql.com/docs/react/caching/overview) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: normalized cache, cache IDs, normalization steps, merging (Summary, Catalog, Lookup notes). [^apollo-cache]
- [Queries](https://www.apollographql.com/docs/react/data/queries) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: fetch policies, `nextFetchPolicy` (Summary, Catalog). [^apollo-queries]
- [Mutations in Apollo Client](https://www.apollographql.com/docs/react/data/mutations) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: update functions and `cache.modify`, `refetchQueries`, `awaitRefetchQueries`, mutation fetch policy, `optimisticResponse`, returning modified objects (Catalog, Lookup notes). [^apollo-mutations]
- [Apollo Client support for the Next.js App Router (README)](https://github.com/apollographql/apollo-client-integrations/blob/%40apollo/client-integration-nextjs%400.14.5/packages/nextjs/README.md) — Apollo GraphQL, `@apollo/client-integration-nextjs` 0.14.5. Rank 1. Backs: `registerApolloClient`, `ApolloNextAppProvider`, `PreloadQuery`, absolute URI, no overlap, `fetchOptions`, test singletons (Catalog, Lookup notes). [^apollo-nextjs-readme]
- [Practical React Query](https://tkdodo.eu/blog/practical-react-query) — Dominik Dorfmeister (TanStack Query maintainer), 2020, updated 2023-10-21. Rank 6. Backs: Lookup notes, `gcTime`. [^tkdodo-practical]

## Related
- `react/data-fetching/client-cache-model.md` — the mechanism behind the TanStack Query rows.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — which layer owns what with Server Components.
- `react/state-management/stores-compared.md` — client stores, and Redux outside RTK Query.
- `javascript/best-practices/browser-network-requests.md` — rules for the requests a fetcher sends.
- `web-apis/index.md` — HTTP API design behind the endpoints.
- `security/jwt-storage-and-revocation-deep-dive.md` — tokens a fetcher sends.
