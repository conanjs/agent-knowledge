---
schema: deep-dive/v1
topic: react/data-fetching
status: verified
last-verified: 2026-12-16
applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"]
last-updated: 2026-12-16
synthesized-into:
  - { path: react/data-fetching/client-cache-model.md, on: 2026-12-16 }
  - { path: react/data-fetching/libraries-compared.md, on: 2026-12-16 }
  - { path: react/data-fetching/client-cache-with-nextjs-app-router.md, on: 2026-12-16 }
  - { path: react/data-fetching/prefetch-and-hydrate-tanstack-query.md, on: 2026-12-16 }
tags: [react, nextjs, app-router, data-fetching, caching, tanstack-query, react-query, swr, rtk-query, apollo-client, server-components, hydration, invalidation, optimistic-updates]
ranked-sources: true
---

# React data-fetching and caching libraries with the Next.js App Router

## Summary
**TL;DR:** TanStack Query, SWR, RTK Query and Apollo Client each keep a client-side cache of server data and decide when to fetch it again. TanStack Query and SWR key entries by a key you pass, RTK Query by endpoint and arguments with tags for invalidation, and Apollo Client normalizes GraphQL objects by cache ID. With the Next.js App Router, Server Components prefetch into a client that lives for one request and hand the data to the browser cache. A client-side refetch or invalidation does not re-render Server Component output, so a mutation has to refresh both layers.
**Use this when:** choosing between these four libraries for a React or Next.js app; setting `staleTime`, `dedupingInterval`, `keepUnusedDataFor` or a fetch policy; wiring server prefetching and hydration in the App Router; deciding how a mutation updates or invalidates cached data; debugging stale data after a mutation.
**Depth:** TanStack Query 5 in most depth (defaults, refetch triggers, optimistic updates, the Advanced Server Rendering guide); SWR, RTK Query and Apollo Client 4 at the level of cache model, revalidation, invalidation, optimistic updates and Next.js integration; four common misconceptions refuted with their harm. Next.js's own caches are described only as far as these sources describe them.

## 1. Mental model

### The problem

TanStack Query describes its job as making the fetching, caching, synchronizing and updating of server state easy, and its docs argue that most state-management libraries are good at client state but not at server state, because server state is stored remotely, needs asynchronous APIs, can be changed by other people without your knowledge, and can go out of date ✅[^tq-overview]. Apollo Client keeps GraphQL results in a local, normalized, in-memory cache, so it can answer a query for cached data without a network request ✅[^apollo-cache].

### The thesis

Every library here is a client cache plus a policy: a key that names each piece of server data, a rule for when the cached copy counts as out of date, and triggers that fetch it again. The libraries differ in what the key is and how a mutation marks entries out of date (§2, §3).

**Analogy:** the client cache is a notebook of answers you copied from a reference desk. The key is the question written at the top of each page, "stale" is a note that the answer may be old, and invalidation is crossing the page out so the next reader asks the desk again. A Server Component is a printed handout made at the desk: crossing out a page in your notebook does not reprint the handout.

### Where Server Components fit

TanStack Query's guide tells readers to think of Server Components as "just" another framework loader: a place that prefetches data before the application renders; for a new Server Components app it suggests starting with the framework's own data fetching and adding React Query only when you need it, which "might be never" ✅[^tq-ssr].

**Scope:** the four libraries and their App Router integration. Next.js's own caches (Data Cache, Full Route Cache, Router Cache), the Pages Router, React Native, infinite queries and GraphQL servers are out of scope.

## 2. Concept architecture

### TanStack Query

- **Client and hooks.** An app creates a `QueryClient` and provides it with `QueryClientProvider`; `useQuery` takes a `queryKey` (an array such as `['repoData']`) and a `queryFn` (an async function that returns the data) ✅[^tq-overview].
- **Fresh, stale, inactive.** Cached data is stale by default; a query with a `staleTime` counts as fresh until that time has passed. A query result with no active `useQuery`, `useInfiniteQuery` or observer instance is labeled "inactive" and stays in the cache in case it is used again; `gcTime` sets when it is garbage collected ✅[^tq-defaults].

### SWR

- **Key and fetcher.** `useSWR(key, fetcher, options)` returns `data`, `error`, `isLoading`, `isValidating` and `mutate`; the key is a unique string for the request (or a function, array or `null`) and the fetcher is a function that returns a Promise ✅[^swr-api].
- **Two `mutate` APIs.** The global `mutate` can change any key; the bound `mutate` returned by a hook changes only that hook's data ✅[^swr-mutation].

### RTK Query

- **API slice and endpoints.** `createApi` defines "endpoints" that describe how to fetch data and generates an "API slice" holding Redux logic and, optionally, React hooks; endpoints are of three types: `query`, `infiniteQuery` and `mutation` ✅[^rtk-createapi].
- **Tags.** `tagTypes` names the tag types; query endpoints attach tags with `providesTags`, and mutation endpoints use `invalidatesTags` to say which cached data is refetched or removed ✅[^rtk-createapi].

### Apollo Client

- **Normalized cache.** `InMemoryCache` stores data as a flat lookup table of objects that can reference each other; a cache ID identifies one object, and by default it is the object's `__typename` and `id` (or `_id`) joined by a colon, such as `Planet:cGxhbmV0czox` ✅[^apollo-cache].
- **Fetch policies.** `useQuery` takes a `fetchPolicy` that decides whether it reads the cache, the server or both (§5.1).

### The Next.js boundary

- Server Components run only on the server, but Client Components can run in both places, because they also render during the initial server-rendering pass ✅[^tq-ssr].
- Apollo's Next.js integration treats React Server Components (RSC) and server-side rendering (SSR) of Client Components as completely separate: queries made in SSR can update in the browser as the cache changes (for example after a mutation), while queries made in RSC are not updated there ✅[^apollo-nextjs-readme].

## 3. How it works

### 3.1 TanStack Query: when a query refetches

1. A stale query is refetched in the background when a new instance of the query mounts, the window is refocused, or the network reconnects. Setting `staleTime` is the recommended way to avoid excessive refetches; `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` change the trigger points ✅[^tq-defaults].
2. `staleTime: Infinity` stops refetches until the query is invalidated manually; `staleTime: 'static'` stops them even then, because `queryClient.invalidateQueries()` has no effect on it ✅[^tq-defaults].

### 3.2 SWR: revalidation and `mutate`

1. SWR revalidates when the page is re-focused or the user switches tabs, and when the network recovers; both are on by default and turned off with `revalidateOnFocus` and `revalidateOnReconnect`. Polling with `refreshInterval` runs only while the hook's component is on screen, and `refreshWhenHidden` and `refreshWhenOffline` are off by default ✅[^swr-revalidation].
2. The global `mutate` called with only a key does not update the cache or revalidate unless a mounted SWR hook uses that key. Calling `mutate(key)` (or the bound `mutate()`) without data marks the data as expired and triggers a refetch, broadcast to the SWR hooks under the same cache provider ✅[^swr-mutation].

### 3.3 RTK Query: subscriptions and tags

1. When a subscription is added for a query endpoint, a request is sent only if the cache data does not exist yet. When a mutation invalidates tags that a query cache provided, that data is considered invalid: the providing query is refetched if components still use the data, or the data is removed from the cache ✅[^rtk-refetching].
2. A tag with only a type, such as `'Post'`, invalidates every provided tag of that type; a tag with a type and an ID, such as `{ type: 'Post', id: 1 }`, invalidates only that exact type and ID ✅[^rtk-refetching].

### 3.4 Apollo Client: normalization

1. On every query response the cache identifies the distinct objects, generates a cache ID for each, replaces each field holding an object with a reference (`{ "__ref": "Planet:cGxhbmV0czox" }`), and stores the objects in its flat lookup table ✅[^apollo-cache].
2. An object with no cache ID (no `id` or `_id`) is stored inside its parent object, so the cache is not always completely flat. When an incoming object has the same cache ID as a cached one, their fields are merged, and the incoming values overwrite the fields both share ✅[^apollo-cache].

### 3.5 With the Next.js App Router

**TanStack Query.**
1. The providers file needs `'use client'`, because `QueryClientProvider` relies on `useContext`. Its `getQueryClient()` always makes a new `QueryClient` on the server, and in the browser makes one only if none exists, so a client is not re-made when React suspends during the initial render ✅[^tq-ssr].
2. With SSR the guide sets a default `staleTime` above 0 (`60 * 1000` in its example) so the client does not refetch immediately after hydration ✅[^tq-ssr].
3. A Server Component creates a `QueryClient`, prefetches, and passes `dehydrate(queryClient)` to `HydrationBoundary`, a Client Component where hydration happens; with Server Components a `HydrationBoundary` is needed in every route ✅[^tq-ssr].
4. Prefetching in `layout.tsx` and in parallel routes lets Next.js fetch them in parallel, which flattens a server-side waterfall ✅[^tq-ssr].
5. Since React Query v5.40.0 pending queries can be dehydrated and streamed to the client, so prefetches need not be awaited; this is turned on with a `shouldDehydrateQuery` that also accepts `query.state.status === 'pending'` ✅[^tq-ssr].

**SWR.**
1. In the App Router, `SWRConfig`, `preload` and the key-serialization APIs can be imported in Server Components, but the hooks (`useSWR`, `useSWRInfinite`, `useSWRMutation`) cannot ✅[^swr-nextjs].
2. The recommended Server Component approach starts fetches with `preload` and passes them to the client tree through the `cacheData` option of `<SWRConfig>`; `cacheData` requires SWR 2.5.0-beta.1 or later and is experimental ✅[^swr-nextjs].
3. SWR renders first with the server-loaded result, writes it to the client cache during hydration and skips the duplicate first client request; later revalidations use the client-side fetcher ✅[^swr-nextjs].

**Apollo Client.**
1. `registerApolloClient(makeClient)` returns `getClient`, `query` and `PreloadQuery` for Server Components, and gives all Server Components of one request a shared client so they do not make duplicate requests ✅[^apollo-nextjs-readme].
2. Client Components in the `app` directory are SSR-rendered on the first request; `ApolloNextAppProvider` gives every Client Component the same Apollo Client instance ✅[^apollo-nextjs-readme].
3. Since version 0.11, `PreloadQuery` fetches a query in a Server Component and moves the result into the Client Component cache; a Client Component that repeats the query with `useSuspenseQuery` or `useQuery` waits for that request instead of sending its own ✅[^apollo-nextjs-readme].

**RTK Query.** The RTK Query pages this doc rests on give no App Router guidance, so this doc does not cover RTK Query with the App Router.

## 4. Worked examples

### 4.1 TanStack Query: prefetch in a Server Component

The guide's `app/posts/page.tsx` (a Server Component) and `app/posts/posts.tsx` (a Client Component):

```tsx
// app/posts/page.tsx
export default async function PostsPage() {
  const queryClient = new QueryClient()
  await queryClient.query({ queryKey: ['posts'], queryFn: getPosts }).catch(noop)
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Posts />
    </HydrationBoundary>
  )
}

// app/posts/posts.tsx
'use client'
export default function Posts() {
  const { data } = useQuery({ queryKey: ['posts'], queryFn: () => getPosts() })
  // ...
}
```

In its Pages Router version of the same component, the guide explains that it uses `useQuery` rather than `useSuspenseQuery` because the data is already prefetched; if the prefetch is removed, `useQuery` fetches on the client instead ✅[^tq-ssr]. Whether the prefetched data reaches the page's HTML depends on when the page renders: `react/data-fetching/prefetch-and-hydrate-tanstack-query.md` (step 3) records a lab run in which this page, as written, was prerendered at build time with a failed prefetch that `.catch(noop)` hid, and carried the data only once it rendered per request.

### 4.2 TanStack Query: optimistic update through the cache

Adding a todo ✅[^tq-optimistic]:

1. `onMutate` cancels outgoing refetches with `cancelQueries({ queryKey: ['todos'] })` so they cannot overwrite the optimistic value, snapshots the old list with `getQueryData`, writes the new list with `setQueryData`, and returns `{ previousTodos }`.
2. `onError` writes `previousTodos` back.
3. `onSettled` calls `invalidateQueries({ queryKey: ['todos'] })` after error or success.

When the optimistic result shows in only one place, rendering the mutation's `variables` takes less code and needs no rollback; when several places on screen need it, updating the cache covers them all ✅[^tq-optimistic].

### 4.3 RTK Query: invalidating a list without refetching every item

With 100 posts on screen, each subscribed to a `getPost` query, an `addPost` mutation that invalidates the root `'Posts'` tag re-runs every query that provides `'Posts'`: 100 requests. If `addPost` invalidates only `{ type: 'Posts', id: 'LIST' }` (the API declares `tagTypes: ['Posts']`), only `getPosts` re-runs and the network tab shows one new `GET /posts` ✅[^rtk-refetching].

### 4.4 Apollo Client: adding an item to a cached list

An `ADD_TODO` mutation returns `{ "__typename": "Todo", "id": "5", ... }`, which Apollo caches under the key `Todo:5`. The cached `ROOT_QUERY.todos` list watched by `GET_TODOS` is not updated, so the `update` function uses `cache.modify` to append a reference to the new `Todo` ✅[^apollo-mutations].

## 5. Reference & invariants

### 5.1 Defaults

| Library | Option | Default | Source |
|---|---|---|---|
| TanStack Query | `gcTime` | inactive queries garbage collected after 5 minutes (`5 * 60 * 1000` ms) ✅[^tq-defaults] | Important Defaults |
| TanStack Query | `retry` / `retryDelay` | failed queries retried 3 times, with exponential backoff, before the error reaches the UI ✅[^tq-defaults] | Important Defaults |
| SWR | `dedupingInterval` | `2000`: requests with the same key in that many milliseconds are deduplicated ✅[^swr-api] | API |
| SWR | `revalidateIfStale` / `revalidateOnFocus` / `revalidateOnReconnect` / `refreshInterval` | `true` / `true` / `true` / `0` (polling off) ✅[^swr-api] | API |
| SWR | `mutate` options `revalidate` / `populateCache` / `rollbackOnError` / `throwOnError` | all `true` ✅[^swr-mutation] | Mutation |
| RTK Query | `keepUnusedDataFor` | `60` seconds after the last component unsubscribes ✅[^rtk-createapi] | createApi |
| Apollo Client | query `fetchPolicy` | `cache-first`: returns cached data if all of it is present, otherwise queries the server and caches the result ✅[^apollo-queries] | Queries |
| Apollo Client | mutation `fetchPolicy` | `network-only` (the result is written to the cache); mutations support only `network-only` and `no-cache` ✅[^apollo-mutations] | Mutations |

Apollo's other query policies: `cache-and-network` queries both the cache and the server and updates if the server result changes cached fields; `network-only` skips the cache read but stores the result; `no-cache` neither stores the result nor reacts to external cache updates; `cache-only` never queries the server ✅[^apollo-queries].

### 5.2 Rules

- **TanStack Query: no Server Actions in a `queryFn`.** The docs do not recommend it: from the client, Server Actions run serially, which can leave queries stuck pending or the action never running; fetch from an API route or an RPC layer instead, and keep Server Actions for `useMutation` ✅[^tq-ssr].
- **TanStack Query: no `useState` without a Suspense boundary.** Avoid creating the browser `QueryClient` with `useState` when no Suspense boundary sits between it and code that may suspend, because React throws the client away if the initial render suspends ✅[^tq-ssr].
- **TanStack Query: Server Components only prefetch.** As a rule of thumb, avoid rendering the result of `queryClient.query` on the server or passing it to another component, even a Client Component ✅[^tq-ssr].
- **TanStack Query: one `QueryClient` per Server Component, or per request.** A new `QueryClient` for each Server Component that prefetches is the recommended approach; the alternative is one client per request through React's `cache()`, which is scoped per request "so we don't leak data between requests" ✅[^tq-ssr].
- **SWR: `cacheData` goes on `SWRConfig`.** It is supported only by `SWRConfig` and cannot be passed to `useSWR` ✅[^swr-nextjs].
- **RTK Query: one API slice per base URL.** In most cases `createApi` should be used once per app, with "one API slice per base URL" as the rule of thumb ✅[^rtk-overview].
- **RTK Query: prefer tag invalidation.** The docs recommend automated re-fetching over manual cache updates in most situations; `updateQueryData` only updates an existing cache entry (with no matching entry its recipe is not called), while `upsertQueryData` creates or replaces entries ✅[^rtk-manual].
- **Apollo Client: return the modified objects.** As a best practice a mutation response should include every object the mutation changed, so Apollo can normalize and cache them by `__typename` and `keyFields` ✅[^apollo-mutations].
- **Apollo Client with Next.js.** The `HttpLink` URI must be absolute, because relative URLs cannot be used in SSR ✅[^apollo-nextjs-readme]. You should generally try not to have overlapping queries between RSC and the SSR of Client Components: SSR queries can update in the browser as the cache updates, RSC queries are not updated in the browser ✅[^apollo-nextjs-readme]. Data loaded with `PreloadQuery` is client data and should never be referenced in Server Components ✅[^apollo-nextjs-readme].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "Next.js caching makes a client cache library unnecessary", and the reverse

**False belief A:** with Server Components and Next.js caching, a client cache library is never needed. This holds only for some apps. The TanStack Query maintainer wrote in May 2023 that a new app on a mature framework such as Next.js "probably" does not need React Query, but he lists cases where combining it with Server Components still makes sense: an infinite list whose later pages load on the client, an app that must work offline, and data refreshed without user action (interval fetching, automatic refetches) ✅[^tkdodo-not-need]. The official guide adds an existing React Query app moving to Server Components, and a use case the framework does not cover ✅[^tq-ssr]. **Harm:** dropping the client cache in those cases gives up the behaviours just named.

**False belief B:** with a client cache, the Next.js caches do not matter. Apollo's integration warns that data passed from Server Components updates data already in the client cache, so it must not be outdated, for example by the Next.js fetch cache ✅[^apollo-nextjs-readme]. In a 2025 TanStack Query discussion about the Next.js 15 App Router, a user reported server prefetches returning stale data even after a mutation that invalidated the client cache ✅[^tq-disc-9314]. **Harm:** old server data overwrites newer client data, and users see stale pages after their own changes.

### 6.2 Misconception: "`staleTime: 0` means constant refetching" or "means the data is always right"

**False belief A:** the default refetches on every render. React Query does not call the `queryFn` on every re-render, even with the default `staleTime` of zero ✅[^tkdodo-practical]. What holds is that every new component instance that mounts triggers a background refetch, and mounts in quick succession outside one render cycle are not deduplicated, so many requests can appear ✅[^tkdodo-state]. **Harm and what to do instead:** passing data down through props or Context, or turning off `refetchOnMount` / `refetchOnWindowFocus`, bypasses the background refetch, so a component that mounts minutes later shows the old values; the maintainer advises turning the flags off only when that makes sense for the use case and says that tuning `staleTime` is usually all you need ✅[^tkdodo-state].

**False belief B:** stale-by-default means the data shown is always current. React Query follows stale-while-revalidate: it returns cached data even when it may be out of date, and tries a background refetch to revalidate it ✅[^tkdodo-state]. **Harm:** the screen can show stale data until that refetch finishes.

With SSR the default matters in a third way: the v5 guide sets a `staleTime` above 0 so the client does not refetch right after hydration (§3.5).

### 6.3 Misconception: "a `QueryClient` can be a module-level singleton on the server"

The guide always creates a new client on the server (§3.5) and scopes a shared one per request with `cache()` (§5.2). In discussion #9314 a maintainer answered that a client created outside the component on the server is one client shared between requests, not a new one per request ✅[^tq-disc-9314]. **Harm:** the reporter, with a module-scoped server client on Next.js 15, saw server prefetch results cached across instances of the app and some queries stale while others were current ✅[^tq-disc-9314]; the guide names the risk as leaking data between requests (§5.2). **Instead:** the maintainer points to the docs' example, which calls `getQueryClient()` inside the Server Component; or scope one client per request with `cache()` (§5.2).

### 6.4 Misconception: "invalidating the client cache also refreshes server-rendered data"

React Query has no way to revalidate a Server Component: if a page renders query data in a Server Component and a Client Component, and the query refetches on the client after `staleTime`, the server-rendered part goes out of sync ✅[^tq-ssr]. The #9314 reporter saw the same from the other side: the mutation triggered a client-side invalidation, but it did not affect the server-rendered hydration when navigating back ✅[^tq-disc-9314]. **What holds instead (Next.js side, as of August 2023):** a Next.js maintainer's caching deep dive says the client-side cache used for back and forward navigation is purged only by `router.refresh()`, `revalidatePath` or `revalidateTag` ✅[^next-disc-54075]; that a browser `fetch()` to a Route Handler does not affect the Router Cache, so `router.refresh()` must be called, and that a Server Action can add the item and call `revalidatePath` or `revalidateTag` in one round trip ✅[^next-disc-54075]. **Harm:** the user sees two versions of the same data on one page, or old data after navigating back. **Instead:** keep Server Components to prefetching (§5.2), and pair the client invalidation with one of those Next.js purge calls. The Next.js 16 behaviour of these calls is in the sibling Next.js caching docs (see Related), not in this doc's sources.

### 6.5 Other pitfalls and trade-offs

- **`staleTime: Infinity` to avoid drift.** Setting it keeps Server and Client Components in sync because React Query never revalidates, which the guide says is "probably not what you want" if you use React Query at all ✅[^tq-ssr].
- **One client per request versus per Server Component.** The `cache()` client can be reached from any code a Server Component calls, but every `dehydrate(getQueryClient())` serializes the whole client, including queries already sent; Next.js already deduplicates `fetch()` requests, so the shared client pays off mainly when the `queryFn` uses something else ✅[^tq-ssr].
- **`useQuery` with a streamed pending query.** It still picks up the promise, but Next.js does not suspend, so the component renders pending and its content is not server-rendered ✅[^tq-ssr].
- **Copying query data into local state.** It opts out of background updates, because the copy does not change with them ✅[^tkdodo-practical]. Writing with `queryClient.setQueryData` belongs to optimistic updates and mutation responses, since any background refetch may overwrite it ✅[^tkdodo-practical].
- **SWR's "recommended" prefetch is experimental.** The same page that recommends `preload` with `cacheData` marks `cacheData` experimental and requires 2.5.0-beta.1 or later (§3.5): adopting it means depending on an experimental API.
- **RTK Query rollback races.** When many mutations overlap, rolling back with `.undo` can race; invalidating the tags on error is often simplest and safest ✅[^rtk-manual]. `undo({ ifUnchanged: true })` reverts only if the cached data is still the optimistic one, and plain `undo()` stays unconditional ✅[^rtk-manual]. TanStack Query's recipe (§4.2) restores a snapshot and always invalidates afterwards, so it combines both.
- **Several RTK Query API slices.** Tag invalidation does not cross slices, and every `createApi` adds its own middleware, which checks every dispatched action; ten slices are noticeably slower ✅[^rtk-createapi].

### 6.6 Practitioner notes (maintainer's blog, Rank 6)

- `staleTime` is the setting to tune; the maintainer has rarely needed to change `gcTime`, which was called `cacheTime` before v5 ✅[^tkdodo-practical].
- A query-key change triggers a refetch, so the key works like a `useEffect` dependency array; the author puts every variable the `queryFn` uses into the key ✅[^tkdodo-practical].

## References

- [Overview](https://tanstack.com/query/latest/docs/framework/react/overview) — TanStack Query docs (v5 latest), living. Rank 1. Backs: server state, `QueryClient`, `queryKey` / `queryFn` (§1, §2). [^tq-overview]
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: stale, fresh, inactive, refetch triggers, `staleTime` values, `gcTime`, retries, structural sharing (§2, §3.1, §5.1). [^tq-defaults]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: Server Components as loaders, client per request, hydration, streaming, data ownership, Server Actions warning (§1, §2, §3.5, §4.1, §5.2, §6). [^tq-ssr]
- [Optimistic Updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) — TanStack Query docs (v5 latest), living. Rank 1. Backs: §4.2. [^tq-optimistic]
- [API](https://swr.vercel.app/docs/api) — SWR docs, living. Rank 1. Backs: `useSWR` signature, key, fetcher, option defaults (§2, §5.1). [^swr-api]
- [Automatic Revalidation](https://swr.vercel.app/docs/revalidation) — SWR docs, living. Rank 1. Backs: §3.2. [^swr-revalidation]
- [Mutation & Revalidation](https://swr.vercel.app/docs/mutation) — SWR docs, living. Rank 1. Backs: global and bound `mutate`, `mutate` options, `useSWRMutation` (§2, §3.2, §5.1). [^swr-mutation]
- [Usage with Next.js](https://swr.vercel.app/docs/with-nextjs) — SWR docs, living (`cacheData` needs 2.5.0-beta.1). Rank 1. Backs: §3.5, §5.2. [^swr-nextjs]
- [RTK Query Overview](https://redux-toolkit.js.org/rtk-query/overview) — Redux Toolkit docs, living. Rank 1. Backs: one API slice per base URL (§5.2). [^rtk-overview]
- [createApi](https://redux-toolkit.js.org/rtk-query/api/createApi) — Redux Toolkit docs, living. Rank 1. Backs: API slice, endpoints, tags, `keepUnusedDataFor`, several slices (§2, §5.1, §6.5). [^rtk-createapi]
- [Automated Re-fetching](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: subscriptions, tag invalidation and matching rules, `'LIST'` IDs (§3.3, §4.3). [^rtk-refetching]
- [Manual Cache Updates](https://redux-toolkit.js.org/rtk-query/usage/manual-cache-updates) — Redux Toolkit docs, living. Rank 1. Backs: `updateQueryData` / `upsertQueryData`, optimistic rollback (§5.2, §6.5). [^rtk-manual]
- [Caching in Apollo Client](https://www.apollographql.com/docs/react/caching/overview) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: normalized cache, cache IDs, merging (§1, §2, §3.4). [^apollo-cache]
- [Queries](https://www.apollographql.com/docs/react/data/queries) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: fetch policies (§5.1). [^apollo-queries]
- [Mutations in Apollo Client](https://www.apollographql.com/docs/react/data/mutations) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: update functions and `cache.modify`, mutation fetch policy, returning modified objects (§4.4, §5). [^apollo-mutations]
- [Apollo Client support for the Next.js App Router (README)](https://github.com/apollographql/apollo-client-integrations/blob/%40apollo/client-integration-nextjs%400.14.5/packages/nextjs/README.md) — Apollo GraphQL, `@apollo/client-integration-nextjs` 0.14.5. Rank 1. Backs: RSC and SSR separation, `registerApolloClient`, `ApolloNextAppProvider`, `PreloadQuery` (§2, §3.5, §5.2, §6.1). [^apollo-nextjs-readme]
- [Practical React Query](https://tkdodo.eu/blog/practical-react-query) — Dominik Dorfmeister (TanStack Query maintainer), 2020, updated 2023-10-21. Rank 6. Backs: §6.2, §6.5, §6.6. [^tkdodo-practical]
- [React Query as a State Manager](https://tkdodo.eu/blog/react-query-as-a-state-manager) — Dominik Dorfmeister, 2021. Rank 6. Backs: §6.2. [^tkdodo-state]
- [You Might Not Need React Query](https://tkdodo.eu/blog/you-might-not-need-react-query) — Dominik Dorfmeister, 2023. Rank 6. Backs: §6.1. [^tkdodo-not-need]
- [Doubts about queryClient scoping and server/client caching in Next.js App Router [skill issue] · Discussion #9314](https://github.com/TanStack/query/discussions/9314) — TanStack Query GitHub discussion, 2025 (maintainer answers). Rank 6. Backs: §6.1, §6.3, §6.4. [^tq-disc-9314]
- [Deep Dive: Caching and Revalidating, discussion #54075](https://github.com/vercel/next.js/discussions/54075) — Next.js GitHub discussion, 2023 (Next.js 13.4 era). Rank 6. Backs: §6.4. [^next-disc-54075]

## Related

- [Network requests in depth](../../javascript/browser/network-requests-in-depth.md) — `fetch` options and aborting requests, which a `queryFn` or fetcher uses.
- [Promises](../../javascript/async/promises.md) — what a `queryFn`, fetcher or `preload` returns.
- [Browser component frameworks: best practices](../../javascript/best-practices/browser-component-frameworks.md) — fetch waterfalls in effects (`JB-F7`) and `'use client'` on leaf components (`JB-F9`).
- [Overload and coalescing](../../performance/overload-and-coalescing.md) — stale-while-revalidate and request coalescing in general.
- [Web APIs](../../web-apis/index.md) — HTTP API design behind the endpoints.
- [JWT storage and revocation](../../security/jwt-storage-and-revocation-deep-dive.md) — tokens a fetcher sends.
- [Next.js data and caching](../../nextjs/data-and-caching/index.md) — Next.js's own Data Cache, Full Route Cache and Router Cache.
- [React state management](../state-management/index.md) — client state, and Redux outside RTK Query.
