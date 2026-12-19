# Joined judge input: 2 typed docs of knowledge/react/ (round 3)

This file joins 2 `knowledge-doc/v1` docs so that one judge can check the added claims left unsampled by rounds 1 and 2 (round 3); each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. `claims.json` lists the claims to ground, each with its doc.


## [D1] The client server-state cache: keys, staleness, refetching and invalidation
Doc D1: `knowledge/react/data-fetching/client-cache-model.md` · type: concept · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"]

## [D1] Summary
**TL;DR:** A client server-state cache stores each server answer under a key, hands the stored copy to every component that asks for that key, and decides when to fetch it again. In TanStack Query 5 a cached answer is stale at once by default, and a stale query is refetched in the background when a new instance mounts, the window is refocused or the network reconnects ✅[^D1-tq-defaults]. `staleTime` sets how long data counts as fresh, `gcTime` sets how long an unused entry stays in memory, and a mutation either invalidates a key or writes the expected result into the cache before the server answers ✅[^D1-tq-defaults][^D1-tq-optimistic].
**Use this when:** you set `staleTime` or `gcTime`, wonder why a request was or was not sent, decide how a mutation should update what is on screen, or review code that copies fetched data into component state.
**Not this doc:** the same settings in SWR, RTK Query and Apollo Client → `react/data-fetching/libraries-compared.md`; the cache next to Next.js Server Components → `react/data-fetching/client-cache-with-nextjs-app-router.md`; state that never leaves the browser → `react/state-management/`.

## [D1] Problem
Data that lives on a server behaves differently from state a component owns. TanStack Query's docs list why: server state is persisted remotely in a location you may not control, needs asynchronous APIs for fetching and updating, can be changed by other people without your knowledge, and can become out of date in your application ✅[^D1-tq-overview]. The same docs name the work this creates: deduplicating several requests for the same data into one, knowing when data is out of date, updating it in the background, and managing memory and garbage collection ✅[^D1-tq-overview]. Code that fetches in an effect and keeps the answer in component state has to solve each of these by hand, once per component.

## [D1] Mental model
**Analogy:** the cache is a notebook of answers copied from a reference desk. The key is the question written at the top of a page. "Stale" is a pencil note saying the answer may be old: you still read it, and you also send someone to the desk to check. Invalidation is crossing the page out so the next reader has to ask the desk. Garbage collection is tearing out pages nobody has opened for a while.

**Artifact:** one query in TanStack Query. The key names the page, the query function asks the desk, and the two times set the pencil note and the tearing out:
```tsx
const { data, isPending, error } = useQuery({
  queryKey: ['todos'],           // the name of the cache entry
  queryFn: fetchTodos,           // async function that returns the data
  staleTime: 2 * 60 * 1000,      // fresh for 2 minutes: no refetch in that time
  gcTime: 5 * 60 * 1000,         // the default: unused entry removed after 5 minutes
})
```

## [D1] How it works
Three actors take part:
- **The component** — its job: say which data it needs, via `useQuery({ queryKey, queryFn })`.
- **The `QueryClient`** — its job: hold the cache and decide when to fetch, via the entry stored under each `queryKey`.
- **The server** — its job: hold the real data, reached via the `queryFn`.

1. **Key and function.** An app creates a `QueryClient` and provides it with `QueryClientProvider`; `useQuery` takes a `queryKey` (an array such as `['repoData']`) and a `queryFn` (an async function that returns the data) ✅[^D1-tq-overview].
2. **One entry per key.** A second `useQuery` with the same key gets the cached data at once, and because both instances share the key, the status of both (including `isFetching` and `isPending`) is updated together, whether or not their query functions are identical ✅[^D1-tq-caching].
3. **Fresh or stale.** Query instances consider cached data stale by default; a query with a `staleTime` counts as fresh until that time has passed ✅[^D1-tq-defaults].
4. **When a stale query refetches.** Stale queries are refetched automatically in the background when a new instance of the query mounts, the window is refocused, or the network is reconnected ✅[^D1-tq-defaults]. Setting `staleTime` is the recommended way to avoid excessive refetches; `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` change the trigger points ✅[^D1-tq-defaults]. A `refetchInterval` refetches periodically and is independent of `staleTime` ✅[^D1-tq-defaults].
5. **Stopping refetches.** `staleTime: Infinity` never triggers a refetch until the query is invalidated manually; `staleTime: 'static'` never triggers one even then, because `queryClient.invalidateQueries()` has no effect on it ✅[^D1-tq-defaults].
6. **Inactive and garbage collected.** A query result with no active `useQuery`, `useInfiniteQuery` or observer instance is labeled "inactive" and stays in the cache in case it is used again; `gcTime` sets when it is garbage collected ✅[^D1-tq-defaults].
7. **Failures.** A failed query is silently retried with exponential backoff before the error is shown in the user interface (UI); the count is in the defaults table of `react/data-fetching/libraries-compared.md` ✅[^D1-tq-defaults].
8. **Unchanged data keeps its reference.** Query results are structurally shared by default: if the data has not actually changed, the data reference stays the same, which helps `useMemo` and `useCallback`. This works only with JSON-compatible values; any other value type always counts as changed ✅[^D1-tq-defaults].
9. **After a mutation: invalidate.** `queryClient.invalidateQueries({ queryKey: ['todos'] })` called in a mutation's `onSettled` refetches after error or success; returning its Promise keeps the mutation in the `pending` state until the refetch is finished ✅[^D1-tq-optimistic].
10. **After a mutation: optimistic update.** React Query offers two ways to update the UI before a mutation has completed: update the cache directly in `onMutate`, or render the mutation's returned `variables` ✅[^D1-tq-optimistic]. The cache recipe for adding a todo ✅[^D1-tq-optimistic]:
    1. `onMutate` cancels outgoing refetches with `cancelQueries({ queryKey: ['todos'] })` so they cannot overwrite the optimistic value, snapshots the old list with `getQueryData`, writes the new list with `setQueryData`, and returns `{ previousTodos }`.
    2. `onError` writes `previousTodos` back.
    3. `onSettled` calls `invalidateQueries({ queryKey: ['todos'] })` after error or success.

Serving a stored copy while checking it in the background is called stale-while-revalidate; the general technique is in `performance/overload-and-coalescing.md`.

## [D1] Worked example
The docs' caching walk-through, with the default `staleTime` of 0 and the default `gcTime` of 5 minutes ✅[^D1-tq-caching]:

| Step | Event | What the cache does |
|---|---|---|
| 1 | The first `useQuery({ queryKey: ['todos'], queryFn: fetchTodos })` mounts | No entry exists for `['todos']`: the query shows a hard loading state and sends a network request |
| 2 | The request completes | The data is cached under `['todos']` and marked stale after `staleTime`, which is immediately |
| 3 | A second instance with the same key mounts elsewhere | It gets the cached data at once and triggers a new network request with its own query function |
| 4 | That request succeeds | The entry under `['todos']` is updated, and both instances receive the new data |
| 5 | Both instances unmount | No active instance is left: a garbage-collection timeout of `gcTime` (5 minutes) is set |
| 6 | Another instance mounts before the timeout ends | It returns the cached data at once while `fetchTodos` runs in the background, then the cache holds the fresh data |
| 7 | The last instance unmounts and none appears within 5 minutes | The data under `['todos']` is deleted and garbage collected |

Step 3 is the stale-while-revalidate step: the screen shows the stored list first and the checked list a moment later.

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| A component re-renders with the default `staleTime` of zero | The `queryFn` is not called on every re-render ✅[^D1-tkdodo-practical] | Refetches start at the trigger points of How it works step 4, not at renders |
| Many components with the same query mount shortly after one another, outside one render cycle | Many requests can appear in the network tab ✅[^D1-tkdodo-state] | With `staleTime` zero every new instance that mounts triggers a background refetch, and React Query cannot deduplicate such mounts ✅[^D1-tkdodo-state] |
| The team turns off `refetchOnMount` / `refetchOnWindowFocus` to cut requests | The maintainer advises turning the flags off only when that makes sense for the use case; customizing `staleTime` is usually all you need ✅[^D1-tkdodo-state] | The flags remove the background refetch that keeps data current |
| A component reads a stale entry | It shows the stored data, which can be out of date until the background refetch finishes | React Query returns cached data even when it may be out of date and tries a background refetch to revalidate it ✅[^D1-tkdodo-state] |
| Query data is copied into local state | The copy opts out of background updates, because it does not change with them ✅[^D1-tkdodo-practical] | The cache updates the entry, not the copy |
| `queryClient.setQueryData` is used as a general state store | Any background refetch may overwrite the written value; the maintainer keeps it for optimistic updates and mutation responses ✅[^D1-tkdodo-practical] | The entry belongs to the server's answer |
| A variable used by the `queryFn` is left out of the key | No refetch when the variable changes: a refetch is triggered when the query key changes, so the maintainer puts every such variable into the key ✅[^D1-tkdodo-practical] | The maintainer compares the key to a `useEffect` dependency array ✅[^D1-tkdodo-practical] |
| `staleTime: 'static'` together with `refetchOnMount: "always"` | No refetch: `'static'` also blocks `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` set to `"always"` ✅[^D1-tq-defaults] | `'static'` is meant for data that cannot change while the app is running ✅[^D1-tq-defaults] |
| Code or an article mentions `cacheTime` | It is `gcTime`: the option was renamed in v5 ✅[^D1-tkdodo-practical] | — |
| A developer switches between the app and the browser's developer tools on v5 | Since v5, `refetchOnWindowFocus` listens only to the `visibilitychange` event and no longer to `focus` ✅[^D1-tkdodo-practical] | Fewer unwanted refetches in development |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Optimistic UI from the mutation's `variables` | Less code, and no rollback to handle ✅[^D1-tq-optimistic] | Fits when the optimistic result shows in only one place ✅[^D1-tq-optimistic] |
| Optimistic update through the cache (`onMutate`) | Every place on screen that reads the entry shows the update ✅[^D1-tq-optimistic] | You snapshot, roll back on error and invalidate afterwards (How it works step 10) |
| Longer `staleTime` | Fewer refetches ✅[^D1-tq-defaults] | Data on screen can be older by up to that time |
| `staleTime: Infinity` | No refetch until manual invalidation ✅[^D1-tq-defaults] | Every change has to be invalidated by your own code |
| Tune `gcTime` | Unused entries leave memory sooner or later | The maintainer has rarely needed to change it; `staleTime` is the setting to tune ✅[^D1-tkdodo-practical] |

## [D1] Takeaways
- Tune `staleTime` per kind of data before touching the `refetchOn…` flags. [rule-candidate]
- Put every variable the query function reads into the query key.
- Read query data from the cache where it is used; do not copy it into `useState`.
- After a mutation, invalidate the affected keys; add an optimistic cache write only where the wait would be felt, and always invalidate in `onSettled`.
- `staleTime` answers "when may I refetch?" and `gcTime` answers "when may I forget?": they are independent.

## [D1] Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] A client cache next to the Next.js App Router: which layer owns what
Doc D2: `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md` · type: concept · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"]

## [D2] Summary
**TL;DR:** In the App Router a Server Component prefetches into a library client that lives for one request and hands the data to the browser's cache; from then on the browser cache owns that data. React Query has no way to revalidate a Server Component, so data rendered in both a Server Component and a Client Component goes out of sync once the client refetches ✅[^D2-tq-ssr]. A mutation therefore touches two layers. For the library's client cache, see How it works, step 8, and the invalidation APIs listed in `react/data-fetching/libraries-compared.md` (Invalidation after a mutation). What Next.js rendered on the server is refreshed the Next.js way, which its docs do with `refresh`, `revalidatePath` or `revalidateTag` in a Server Function ✅[^D2-next-mutating].
**Use this when:** you add TanStack Query, SWR or Apollo Client to an App Router app, decide whether a Server Component or a Client Component should render a piece of data, see old data after a mutation or after navigating back, or review where a `QueryClient` is created on the server.
**Not this doc:** the setup steps for TanStack Query → `react/data-fetching/prefetch-and-hydrate-tanstack-query.md`; the client cache on its own → `react/data-fetching/client-cache-model.md`; Next.js's own Data Cache, Full Route Cache and Router Cache → `nextjs/data-and-caching/`.

## [D2] Problem
A page in the App Router can show the same server data through two paths. A Server Component renders it on the server; a Client Component reads it from a library cache in the browser and keeps refetching it. Nothing ties the two together: Apollo's Next.js integration states that queries made during the server-side rendering (SSR) of Client Components can update in the browser as the cache changes, for example after a mutation, while queries made in React Server Components (RSC) are not updated in the browser, and for that the full page would need to rerender ✅[^D2-apollo-nextjs-readme]. A team that invalidates only the client cache after a mutation sees a list that is current beside a count that is old.

A second problem sits on the server: a library client created once per process would be shared by every request it serves.

## [D2] Mental model
**Analogy:** the client cache is a notebook of answers you copied from a reference desk, and you keep checking the answers. A Server Component is a printed handout made at the desk for your visit. Crossing out a page in your notebook makes you ask the desk again, but it does not reprint the handout. The clerk who prepares your handout also uses a fresh sheet of scrap paper for each visitor, so nobody leaves with someone else's notes.

**Artifact:** the guide's example of one query rendered by both layers. The `<div>` is the handout and `<Posts />` reads the notebook:
```tsx
// app/posts/page.tsx — a Server Component
const posts = await queryClient.query({ queryKey: ['posts'], queryFn: getPosts })
return (
  <HydrationBoundary state={dehydrate(queryClient)}>
    <div>Nr of posts: {posts.length}</div>   {/* rendered on the server only */}
    <Posts />                                {/* Client Component: useQuery(['posts']) */}
  </HydrationBoundary>
)
```

## [D2] How it works
Four actors take part:
- **The Server Component** — its job: start or finish fetches before the application renders, via the library's prefetch call.
- **The library client on the server** — its job: hold the prefetched data for one request, via a new client object.
- **The Client Component** — its job: render the data and keep it current, via the library's hooks, first during SSR and then in the browser.
- **Next.js** — its job: render and stream the route and keep its own server-side and router caches, changed via its own revalidation functions.

1. **Where each component runs.** Server Components run only on the server, but Client Components can run in both places, because they also render during the initial server-rendering pass ✅[^D2-tq-ssr]. With the `app` directory, that SSR run of Client Components executes after the React Server Components have been rendered ✅[^D2-apollo-nextjs-readme]. TanStack Query's guide tells readers to think of Server Components as "just" another framework loader ✅[^D2-tq-ssr].
2. **A client per request on the server.** TanStack Query's `getQueryClient()` always makes a new `QueryClient` on the server; in the browser it makes one only if none exists, so a client is not re-made when React suspends during the initial render ✅[^D2-tq-ssr]. Apollo's `registerApolloClient(makeClient)` gives all Server Components of one request a shared client so they do not make duplicate requests ✅[^D2-apollo-nextjs-readme]. SWR's `preload(key, fetcher)` in a Server Component returns a request-scoped `CacheData` object ✅[^D2-swr-nextjs].
3. **Prefetch on the server, hydrate in the browser.** "Hydrate" means filling the browser cache from data the server already fetched, the way a new notebook is started from a photocopy.
   - *TanStack Query:* a Server Component creates a `QueryClient`, prefetches, and passes `dehydrate(queryClient)` to `HydrationBoundary`, a Client Component where hydration happens; with Server Components a `HydrationBoundary` is needed in every route ✅[^D2-tq-ssr].
   - *SWR:* the recommended approach starts fetches with `preload` and passes them to the client tree through the `cacheData` option of `<SWRConfig>`; SWR renders first with the server-loaded result, writes it to the client cache during hydration and skips the duplicate first client request, and later revalidations use the client-side fetcher ✅[^D2-swr-nextjs].
   - *Apollo Client:* `ApolloNextAppProvider` gives every Client Component the same Apollo Client instance ✅[^D2-apollo-nextjs-readme]. `PreloadQuery` fetches a query in a Server Component and moves the result into the Client Component cache; a Client Component that repeats the query with `useSuspenseQuery` or `useQuery` waits for that request instead of sending its own ✅[^D2-apollo-nextjs-readme].
4. **Fresh on arrival.** With SSR the TanStack Query guide sets a default `staleTime` above 0 (`60 * 1000` in its example) so the client does not refetch immediately after hydration ✅[^D2-tq-ssr].
5. **Streaming.** The App Router streams any part of the application that is ready to the browser along `<Suspense>` boundary lines, and a `loading.tsx` file creates such a boundary behind the scenes ✅[^D2-tq-ssr].
   - Awaited prefetches work with this, even with `useQuery`, because the suspending happens when the Server Component awaits the prefetch ✅[^D2-tq-ssr].
   - Since React Query v5.40.0 pending queries can be dehydrated and sent to the client, so prefetches need not be awaited; this is turned on with a `shouldDehydrateQuery` that also accepts `query.state.status === 'pending'`, and it works because React can serialize Promises over the wire when they are passed down to Client Components ✅[^D2-tq-ssr].
   - With SWR's `preload` and `cacheData`, only the UI boundaries that consume the data, such as the nearest Suspense boundary or Next.js layout, are blocked during streaming SSR ✅[^D2-swr-nextjs].
6. **Parallel prefetches.** Prefetching in `layout.tsx` and in parallel routes lets Next.js fetch them in parallel, which flattens a server-side waterfall ✅[^D2-tq-ssr].
7. **Who owns the data afterwards.** React Query has no idea how to revalidate the Server Component: if the query refetches on the client after `staleTime`, the Client Component rerenders and the server-rendered part ends up out of sync ✅[^D2-tq-ssr]. The guide's rule is to treat Server Components as a place to prefetch data, nothing more; it is fine for Server Components to own some data and Client Components other data, as long as the two do not get out of sync ✅[^D2-tq-ssr].
8. **A mutation has two sides.**
   - *The library's client cache:* invalidate or update it with the library's own API (`react/data-fetching/libraries-compared.md` lists them). TanStack Query's guide calls Server Actions a good fit for mutations with `useMutation`, while it does not recommend them for fetching in a `queryFn` ✅[^D2-tq-ssr].
   - *What Next.js rendered:* in Next.js 16.5 a Server Function can call `refresh` from `next/cache`, which refreshes the client router so the user interface (UI) reflects the latest state; `refresh()` does not revalidate tagged data ✅[^D2-next-mutating]. Calling `revalidatePath` or `revalidateTag` in the Server Function revalidates the Next.js cache and shows the updated data ✅[^D2-next-mutating]. When an action is invoked, Next.js can return both the updated UI and new data in a single server roundtrip ✅[^D2-next-mutating].
   - Neither side reaches the other: a client-side refetch does not rerender Server Component output (step 7), and the Next.js calls are not described as touching a library's browser cache.

## [D2] Worked example
One `posts` page built like the artifact above, with the guide's default `staleTime` of `60 * 1000` ms ✅[^D2-tq-ssr]:

| Time | Event | Result on screen |
|---|---|---|
| 0 s | Request arrives. The Server Component creates a `QueryClient`, awaits the `['posts']` query (10 posts), renders `Nr of posts: 10` and passes the dehydrated state to `HydrationBoundary` | Count 10 and a list of 10, both from the same fetch |
| 0 s | The browser hydrates; `useQuery({ queryKey: ['posts'] })` finds the data in its cache | No request: the data is fresh for 60 s (step 4) |
| 90 s | Someone else added a post. The user switches back to the tab; the query is stale, so the window refocus refetches it ✅[^D2-tq-defaults] | The list shows 11 posts, the count still says `Nr of posts: 10`: out of sync (step 7) ✅[^D2-tq-ssr] |
| later | The user adds a post with `useMutation` and only calls `invalidateQueries({ queryKey: ['posts'] })` | List 12, count still 10 |
| later | The mutation runs as a Server Function that also calls `revalidatePath('/posts')`, as in the Next.js docs' example ✅[^D2-next-mutating] | Next.js revalidates its cache for the path and shows the updated data ✅[^D2-next-mutating] |

The post counts are illustration values; the behaviour in each row is what the cited guide states. The simpler repair is the guide's rule of thumb: do not render the query result in the Server Component at all, and show the count from the Client Component.

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| A `QueryClient` created at module level on the server | In a 2025 discussion a TanStack Query maintainer answered that a client created outside the component on the server is one client shared between requests, not a new one per request ✅[^D2-tq-disc-9314] | The reporter, on Next.js 15, saw server prefetch results cached across instances of the app, with some queries stale and others current ✅[^D2-tq-disc-9314]. The guide scopes a shared client per request with React's `cache()`, "so we don't leak data between requests" ✅[^D2-tq-ssr] |
| A mutation invalidates the client cache, then the user navigates back | The same reporter saw that the client-side invalidation did not affect the server-rendered hydration when navigating back ✅[^D2-tq-disc-9314] | The server prefetch and the Next.js caches are a separate layer |
| Old data after back or forward navigation (Next.js as of August 2023) | A Next.js maintainer wrote that the client-side cache used for back and forward navigation is purged only by `router.refresh()`, `revalidatePath` or `revalidateTag` ✅[^D2-next-disc-54075] | A browser `fetch()` to a Route Handler does not affect the Router Cache, so `router.refresh()` must be called; a Server Action can add the item and call `revalidatePath` or `revalidateTag` in a single round trip ✅[^D2-next-disc-54075] |
| Apollo `PreloadQuery` passes data that a Next.js cache kept too long | It updates data that is already in the Client Component cache, so the README tells you to make sure the data passed from Server Components is not outdated ✅[^D2-apollo-nextjs-readme] | The preloaded result looks like a current network request to the Client Component; the README names the Next.js fetch cache as one such layer ✅[^D2-apollo-nextjs-readme] |
| `staleTime: Infinity` to stop the drift | Server and Client Components stay in sync because React Query never revalidates, which the guide says is "probably not what you want" if you use React Query at all ✅[^D2-tq-ssr] | No refetch means no difference between the two layers |
| `useQuery` instead of `useSuspenseQuery` for a streamed pending query | The promise is still picked up, but Next.js does not suspend, so the component renders pending and its content is not server-rendered ✅[^D2-tq-ssr] | Only a suspending hook makes the server wait for the data |
| The persist adapter together with streamed pending queries | Promises can end up in storage unless the persister is configured to persist only successful queries (`defaultShouldDehydrateQuery`) ✅[^D2-tq-ssr] | Pending queries are dehydrated too |
| A Server Action used as a `queryFn` | Queries can be left stuck in a pending state, or the action never runs ✅[^D2-tq-ssr] | From the client, Server Actions run serially ✅[^D2-tq-ssr]; the Next.js docs say the client dispatches and awaits Server Functions one at a time ✅[^D2-next-mutating] |
| SWR hooks imported in a Server Component | Not available: `useSWR`, `useSWRInfinite` and `useSWRMutation` cannot be imported there, while `SWRConfig`, `preload` and the key-serialization APIs can ✅[^D2-swr-nextjs] | Hooks run in Client Components |
| RTK Query with the App Router | Covered in `react/data-fetching/rtk-query-with-nextjs-app-router.md`: the RTK Query pages this doc rests on give no App Router guidance | That doc follows Redux's own App Router guide; the store-per-request rule is in `react/state-management/stores-with-server-components.md` |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A new `QueryClient` in each Server Component that prefetches (the recommended approach ✅[^D2-tq-ssr]) | Each `dehydrate` serializes only that component's queries | A client object per component |
| One `QueryClient` per request through React's `cache()` | Reachable from any code a Server Component calls, including utility functions ✅[^D2-tq-ssr] | Every `dehydrate(getQueryClient())` serializes the whole client, including queries already serialized; Next.js already deduplicates `fetch()` requests, so it pays off mainly when the `queryFn` uses something else ✅[^D2-tq-ssr] |
| Prefetch in Server Components | Flattens request waterfalls on the initial page load and on later navigations ✅[^D2-tq-ssr] | A prefetch and a `HydrationBoundary` to write per route |
| `@tanstack/react-query-next-experimental` (no prefetch, `useSuspenseQuery` only) | No manual prefetching, and results still stream ✅[^D2-tq-ssr] | Experimental; flattens waterfalls only on the initial page load, and page navigations get the deep waterfall back ✅[^D2-tq-ssr] |
| React Query together with Server Components | The guide says the pairing makes most sense when an existing React Query app moves to Server Components without rewriting all its data fetching, or when React Query covers a use case the framework does not ✅[^D2-tq-ssr] | Two layers to keep in sync (How it works step 7) |
| The framework's own data fetching only, no client cache library | The guide suggests starting this way in a new Server Components app and adding React Query only when needed, which "might be never" ✅[^D2-tq-ssr] | The maintainer lists what you then build yourself or go without: an infinite list whose later pages load on the client, an app that must work offline, data refreshed without user action ✅[^D2-tkdodo-not-need] |
| SWR `preload` with `cacheData` | Fetching starts as early as possible on the server, without awaiting in the layout ✅[^D2-swr-nextjs] | `cacheData` is experimental and needs SWR 2.5.0-beta.1 or later ✅[^D2-swr-nextjs] |

## [D2] Takeaways
- Give each piece of server data one owner: either a Server Component renders it, or a client cache does. Use Server Components only to prefetch what the client cache owns. [rule-candidate]
- Create the library client inside the Server Component or per request, never at module level in code the server imports. [rule-candidate]
- After a mutation, update both layers: the library's cache with its own invalidation API, and Next.js's output with `refresh`, `revalidatePath` or `revalidateTag` in a Server Function. [rule-candidate]
- Set a default `staleTime` above 0 when you hydrate from the server.
- Before adding a client cache to a new App Router app, name the behaviour that needs it (later pages loaded on the client, offline use, refreshing without user action).

## [D2] Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/data-fetching/client-cache-model.md`
- `react/data-fetching/data-fetching-libraries-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- [Overview](https://tanstack.com/query/latest/docs/framework/react/overview) — TanStack Query docs (v5 latest), living. Rank 1. Backs: server state and its challenges, `QueryClient`, `queryKey` / `queryFn` (Problem, How it works 1). [^D1-tq-overview]
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: stale, fresh, inactive, refetch triggers, `refetchInterval`, `staleTime` values, `gcTime`, retries, structural sharing (Summary, How it works 3–8, Edge cases, Trade-offs). [^D1-tq-defaults]
- [Caching Examples](https://tanstack.com/query/latest/docs/framework/react/guides/caching) — TanStack Query docs (v5 latest), living. Rank 1. Backs: shared status per key (How it works 2), the cache lifecycle (Worked example). [^D1-tq-caching]
- [Optimistic Updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) — TanStack Query docs (v5 latest), living. Rank 1. Backs: invalidation in `onSettled`, the two optimistic approaches, the cache recipe (Summary, How it works 9–10, Trade-offs). [^D1-tq-optimistic]
- [Practical React Query](https://tkdodo.eu/blog/practical-react-query) — Dominik Dorfmeister (TanStack Query maintainer), 2020, updated 2023-10-21. Rank 6. Backs: Edge cases, Trade-offs. [^D1-tkdodo-practical]
- [React Query as a State Manager](https://tkdodo.eu/blog/react-query-as-a-state-manager) — Dominik Dorfmeister, 2021. Rank 6. Backs: Edge cases. [^D1-tkdodo-state]

### D2: `react/data-fetching/client-cache-with-nextjs-app-router.md`
- `react/data-fetching/data-fetching-libraries-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: a stale query refetches on window refocus (Worked example). [^D2-tq-defaults]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: Server Components as loaders, client per request, hydration, streaming, data ownership, Server Actions, the experimental package (Summary, How it works, Worked example, Edge cases, Trade-offs). [^D2-tq-ssr]
- [Usage with Next.js](https://swr.vercel.app/docs/with-nextjs) — SWR docs, living (`cacheData` needs 2.5.0-beta.1). Rank 1. Backs: `preload`, `cacheData`, hydration, streaming, Server Component imports (How it works 2, 3, 5; Edge cases; Trade-offs). [^D2-swr-nextjs]
- [Apollo Client support for the Next.js App Router (README)](https://github.com/apollographql/apollo-client-integrations/blob/%40apollo/client-integration-nextjs%400.14.5/packages/nextjs/README.md) — Apollo GraphQL, `@apollo/client-integration-nextjs` 0.14.5. Rank 1. Backs: RSC and SSR separation, `registerApolloClient`, `ApolloNextAppProvider`, `PreloadQuery` and its caveat (Problem, How it works 1–3, Edge cases). [^D2-apollo-nextjs-readme]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs (v16.5.2, last updated 2026-10-14), living. Rank 1. Backs: `refresh`, `revalidatePath`, `revalidateTag`, single roundtrip, one Server Function at a time (Summary, How it works 8, Worked example, Edge cases). [^D2-next-mutating]
- [You Might Not Need React Query](https://tkdodo.eu/blog/you-might-not-need-react-query) — Dominik Dorfmeister, 2023. Rank 6. Backs: Trade-offs. [^D2-tkdodo-not-need]
- [Doubts about queryClient scoping and server/client caching in Next.js App Router [skill issue] · Discussion #9314](https://github.com/TanStack/query/discussions/9314) — TanStack Query GitHub discussion, 2025 (maintainer answers). Rank 6. Backs: Edge cases. [^D2-tq-disc-9314]
- [Deep Dive: Caching and Revalidating, discussion #54075](https://github.com/vercel/next.js/discussions/54075) — Next.js GitHub discussion, 2023 (Next.js 13.4 era). Rank 6. Backs: Edge cases. [^D2-next-disc-54075]
