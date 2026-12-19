# Joined judge input: 4 typed docs of knowledge/react/

This file joins 4 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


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
**TL;DR:** In the App Router a Server Component prefetches into a library client that lives for one request and hands the data to the browser's cache; from then on the browser cache owns that data. React Query has no way to revalidate a Server Component, so data rendered in both a Server Component and a Client Component goes out of sync once the client refetches ✅[^D2-tq-ssr]. A mutation therefore has two jobs: invalidate the library's client cache, and refresh what Next.js rendered on the server, which the Next.js docs do with `refresh`, `revalidatePath` or `revalidateTag` in a Server Function ✅[^D2-next-mutating].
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



## [D3] TanStack Query, SWR, RTK Query and Apollo Client compared
Doc D3: `knowledge/react/data-fetching/libraries-compared.md` · type: reference · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"]

## [D3] Summary
**TL;DR:** All four libraries keep a client-side cache of server data, and they differ in what names an entry and how a mutation marks entries out of date. TanStack Query and SWR key entries by a key you pass ✅[^D3-tq-overview][^D3-swr-api], RTK Query by endpoint plus serialized arguments, with tags for invalidation ✅[^D3-rtk-cache-behavior][^D3-rtk-createapi], and Apollo Client normalizes GraphQL objects by cache ID ✅[^D3-apollo-cache]. Their defaults differ just as much: TanStack Query treats cached data as stale at once ✅[^D3-tq-defaults], SWR deduplicates same-key requests for 2000 ms ✅[^D3-swr-api], RTK Query sends a request only if no cache data exists ✅[^D3-rtk-refetching], and Apollo Client answers from the cache when it holds all the requested data ✅[^D3-apollo-queries].
**Use this when:** you choose one of the four for a React or Next.js app, look up a default (`gcTime`, `dedupingInterval`, `keepUnusedDataFor`, `fetchPolicy`), need the name of an invalidation or optimistic-update API, or check a rule one of the projects states.
**Not this doc:** how such a cache works step by step → `react/data-fetching/client-cache-model.md`; what happens next to Server Components → `react/data-fetching/client-cache-with-nextjs-app-router.md`; the TanStack Query setup steps → `react/data-fetching/prefetch-and-hydrate-tanstack-query.md`.

## [D3] Scope
The catalog covers TanStack Query 5, SWR 2.x, RTK Query (the data-fetching part of Redux Toolkit) and Apollo Client 4, as their own docs described them on 2026-12-16, plus `@apollo/client-integration-nextjs` 0.14.5. It lists the cache model and key, default values, what triggers a refetch, the invalidation and mutation APIs (API = application programming interface), the Next.js App Router entry points and the rules each project states. A "key" names one cache entry, the way a label names one drawer of a filing cabinet: `['todos']` in TanStack Query, `'/api/user'` in SWR. Out of scope: infinite queries, the Pages Router except where a row says so, React Native, GraphQL servers, and Next.js's own caches.

## [D3] Catalog
### Cache model and key

| Library | Setup | What names an entry | Cache model |
|---|---|---|---|
| TanStack Query | A `QueryClient` provided with `QueryClientProvider` ✅[^D3-tq-overview] | The `queryKey`, an array such as `['repoData']`, passed to `useQuery` with a `queryFn` ✅[^D3-tq-overview] | One entry per key; instances with the same key share its data and status ✅[^D3-tq-caching] |
| SWR | `useSWR(key, fetcher, options)` returns `data`, `error`, `isLoading`, `isValidating` and `mutate` ✅[^D3-swr-api] | The `key`: a unique string for the request, or a function, array or `null` ✅[^D3-swr-api] | One entry per key; the fetcher is a function that returns a Promise ✅[^D3-swr-api] |
| RTK Query | `createApi` defines "endpoints" and generates an "API slice" holding Redux logic and, optionally, React hooks; endpoint types are `query`, `infiniteQuery` and `mutation` ✅[^D3-rtk-createapi] | The endpoint plus its serialized parameters, stored as a `queryCacheKey` ✅[^D3-rtk-cache-behavior] | One entry per endpoint and parameter combination; a later request with the same `queryCacheKey` is de-duped against the first and shares its data ✅[^D3-rtk-cache-behavior] |
| Apollo Client | A local, normalized, in-memory cache of GraphQL results (`InMemoryCache`) ✅[^D3-apollo-cache] | A cache ID per object: by default `__typename` and `id` (or `_id`) joined by a colon, such as `Planet:cGxhbmV0czox` ✅[^D3-apollo-cache] | A flat lookup table of objects that can reference each other; a query for already-cached data is answered without a network request ✅[^D3-apollo-cache] |

How Apollo Client normalizes a response:

| Step | What the cache does |
|---|---|
| 1 | Identifies the distinct objects in the query response ✅[^D3-apollo-cache] |
| 2 | Generates a cache ID for each ✅[^D3-apollo-cache] |
| 3 | Replaces each field that holds an object with a reference, `{ "__ref": "Planet:cGxhbmV0czox" }` ✅[^D3-apollo-cache] |
| 4 | Stores the resulting objects in the flat lookup table ✅[^D3-apollo-cache] |
| Merge | An incoming object with the same cache ID as a cached one is merged into it; incoming values overwrite the fields both share ✅[^D3-apollo-cache] |

### Defaults

| Library | Option | Default |
|---|---|---|
| TanStack Query | `staleTime` | cached data is considered stale by default; the caching guide gives the default as 0 ✅[^D3-tq-defaults][^D3-tq-caching] |
| TanStack Query | `gcTime` | inactive queries garbage collected after 5 minutes (`5 * 60 * 1000` ms) ✅[^D3-tq-defaults] |
| TanStack Query | `retry` / `retryDelay` | failed queries retried 3 times, with exponential backoff, before the error reaches the UI (user interface) ✅[^D3-tq-defaults] |
| TanStack Query | structural sharing | on: an unchanged result keeps its data reference; JSON-compatible values only ✅[^D3-tq-defaults] |
| SWR | `dedupingInterval` | `2000`: requests with the same key in that many milliseconds are deduplicated ✅[^D3-swr-api] |
| SWR | `revalidateIfStale` / `revalidateOnFocus` / `revalidateOnReconnect` / `refreshInterval` | `true` / `true` / `true` / `0` (polling off) ✅[^D3-swr-api] |
| SWR | `focusThrottleInterval` / `shouldRetryOnError` / `errorRetryInterval` | `5000` ms / `true` / `5000` ms ✅[^D3-swr-api] |
| SWR | `mutate` options `revalidate` / `populateCache` / `rollbackOnError` / `throwOnError` | all `true` ✅[^D3-swr-mutation] |
| SWR | `useSWRMutation` option `populateCache` | `false`; its other options default like `mutate`'s ✅[^D3-swr-mutation] |
| RTK Query | `keepUnusedDataFor` | `60` seconds after the last component unsubscribes ✅[^D3-rtk-createapi] |
| RTK Query | `refetchOnMountOrArgChange` / `refetchOnFocus` / `refetchOnReconnect` | `false` / `false` / `false` ✅[^D3-rtk-createapi] |
| Apollo Client | query `fetchPolicy` | `cache-first`: returns cached data if all of it is present, otherwise queries the server ✅[^D3-apollo-queries] |
| Apollo Client | mutation `fetchPolicy` | `network-only` (the result is written to the cache); mutations support only `network-only` and `no-cache` ✅[^D3-apollo-mutations] |
| Apollo Client | mutation `awaitRefetchQueries` | `false`: queries are refetched asynchronously ✅[^D3-apollo-mutations] |

Apollo Client's query fetch policies:

| `fetchPolicy` | Behaviour |
|---|---|
| `cache-first` (default) | Returns cached data when all of it is in the cache and does not query the server ✅[^D3-apollo-queries] |
| `cache-and-network` | Runs the full query against both the cache and the server; the query updates if the server result changes cached fields ✅[^D3-apollo-queries] |
| `network-only` | Queries the server without first checking the cache, and stores the result in the cache ✅[^D3-apollo-queries] |
| `no-cache` | Like `network-only`, but the result is not stored and external cache updates are ignored ✅[^D3-apollo-queries] |
| `cache-only` | Runs the query only against the cache and never queries the server ✅[^D3-apollo-queries] |

### What triggers a refetch

| Library | Trigger | Condition |
|---|---|---|
| TanStack Query | A new instance mounts, the window is refocused, the network reconnects ✅[^D3-tq-defaults] | Only for a stale query; `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` change the trigger points ✅[^D3-tq-defaults] |
| TanStack Query | `refetchInterval` | Periodic, independent of `staleTime` ✅[^D3-tq-defaults] |
| SWR | The page is re-focused or the user switches tabs; the network recovers ✅[^D3-swr-revalidation] | Both on by default; turned off with `revalidateOnFocus` and `revalidateOnReconnect` ✅[^D3-swr-revalidation] |
| SWR | `refreshInterval` | Polling runs only while the hook's component is on screen; `refreshWhenHidden` and `refreshWhenOffline` are off by default ✅[^D3-swr-revalidation] |
| SWR | A hook mounts | `revalidateOnMount` is `undefined` by default; when defined, `true` starts a request and `false` stops it ✅[^D3-swr-revalidation]. `revalidateIfStale` controls whether SWR revalidates when it mounts and there is stale data ✅[^D3-swr-revalidation] |
| RTK Query | A subscription is added for a query endpoint | A request is sent only if the cache data does not exist yet ✅[^D3-rtk-refetching] |
| RTK Query | `refetchOnMountOrArgChange` | `true` always refetches when a new subscriber is added; a number (seconds) refetches only if that much time has passed since the last fulfilled result ✅[^D3-rtk-createapi] |
| RTK Query | `refetchOnFocus` / `refetchOnReconnect` | Off by default, and both require `setupListeners` to have been called ✅[^D3-rtk-createapi] |
| RTK Query | A mutation invalidates a tag the query provides | The query is refetched if components still use the data; otherwise the data is removed from the cache ✅[^D3-rtk-refetching] |
| Apollo Client | `fetchPolicy` per query | Used for the query's first execution; `nextFetchPolicy`, when provided, decides how the query responds to future cache updates ✅[^D3-apollo-queries] |

### Invalidation after a mutation

| Library | API | Behaviour |
|---|---|---|
| TanStack Query | `queryClient.invalidateQueries({ queryKey })` | Called in a mutation's `onSettled`, it refetches after error or success ✅[^D3-tq-optimistic]; it has no effect on a query with `staleTime: 'static'` ✅[^D3-tq-defaults] |
| SWR | `mutate(key)` or the bound `mutate()` without data | Marks the data as expired and triggers a refetch, broadcast to the SWR hooks under the same cache provider ✅[^D3-swr-mutation] |
| SWR | Global versus bound `mutate` | The global one can change any key; the one a hook returns changes only that hook's data ✅[^D3-swr-mutation] |
| SWR | Global `mutate` with a filter function | The function receives each existing cache key and returns which keys to revalidate ✅[^D3-swr-mutation] |
| RTK Query | `tagTypes`, `providesTags`, `invalidatesTags` | `tagTypes` names the tag types; query endpoints attach tags with `providesTags`, and mutation endpoints use `invalidatesTags` to say which cached data is refetched or removed ✅[^D3-rtk-createapi] |
| RTK Query | Tag matching | A tag with only a type, such as `'Post'`, invalidates every provided tag of that type; a tag with a type and an ID, such as `{ type: 'Post', id: 1 }`, invalidates only that exact type and ID ✅[^D3-rtk-refetching]. IDs are compared as strings, so `1` and `'1'` match ✅[^D3-rtk-refetching] |
| Apollo Client | A mutation response that contains the changed objects | Apollo caches each by its key, for example `Todo:5`, and overwrites the fields the response includes ✅[^D3-apollo-mutations] |
| Apollo Client | `update` function with `cache.modify` | Needed when a list must change: a newly cached object is not automatically added to list fields that should now include it ✅[^D3-apollo-mutations] |
| Apollo Client | `refetchQueries` | Refetches the named queries after the mutation; each must be an active query, and an inactive or unknown one logs a console warning ✅[^D3-apollo-mutations] |

### Mutation and optimistic-update API

| Library | Mutation API | Optimistic update | Rollback |
|---|---|---|---|
| TanStack Query | `useMutation` with `onMutate`, `onError`, `onSettled` ✅[^D3-tq-optimistic] | Write the cache in `onMutate`, or render the mutation's `variables` ✅[^D3-tq-optimistic] | `onError` restores the snapshot that `onMutate` returned ✅[^D3-tq-optimistic]; the recipe is in `react/data-fetching/client-cache-model.md` |
| SWR | `mutate(key, data, options)`; `useSWRMutation`, whose remote mutations are only triggered manually ✅[^D3-swr-mutation] | `optimisticData`: data that updates the client cache immediately ✅[^D3-swr-mutation] | `rollbackOnError`, `true` by default ✅[^D3-swr-mutation] |
| RTK Query | `mutation` endpoints ✅[^D3-rtk-createapi] | Dispatch `api.util.updateQueryData` inside `onQueryStarted` ✅[^D3-rtk-manual] | The `.undo` property of the dispatch result, or `api.util.invalidateTags` to refetch ✅[^D3-rtk-manual] |
| Apollo Client | `useMutation`, which does not run on render: you call the mutate function ✅[^D3-apollo-mutations] | `optimisticResponse`: Apollo caches this temporary response until the mutation completes ✅[^D3-apollo-mutations] | — |

### Next.js App Router entry points

The mechanism behind these rows is in `react/data-fetching/client-cache-with-nextjs-app-router.md`.

| Library | On the server | Handing over to the browser cache |
|---|---|---|
| TanStack Query | A `QueryClient` created in the Server Component prefetches ✅[^D3-tq-ssr] | `dehydrate(queryClient)` passed to `HydrationBoundary` ✅[^D3-tq-ssr] |
| SWR | `preload` starts the fetch in a Server Component; the hooks cannot be imported there ✅[^D3-swr-nextjs] | The `cacheData` option of `<SWRConfig>`, experimental, SWR 2.5.0-beta.1 or later ✅[^D3-swr-nextjs] |
| RTK Query | The server-rendering page describes Next.js only with `next-redux-wrapper` in `getStaticProps` or `getServerSideProps`, which are Pages Router functions ✅[^D3-rtk-ssr] | Rehydration through the `extractRehydrationInfo` option of `createApi` ✅[^D3-rtk-ssr] |
| Apollo Client | `registerApolloClient(makeClient)` returns `getClient`, `query` and `PreloadQuery` ✅[^D3-apollo-nextjs-readme] | `ApolloNextAppProvider` for Client Components; since version 0.11, `PreloadQuery` moves a Server Component's result into the Client Component cache ✅[^D3-apollo-nextjs-readme] |

### Rules each project states

| Library | Rule | Reason the project gives |
|---|---|---|
| TanStack Query | Do not use Next.js Server Actions to fetch data in a `queryFn`; fetch from an API route or an RPC (remote procedure call) layer, and keep Server Actions for `useMutation` ✅[^D3-tq-ssr] | Called from the client, Server Actions run serially, which can leave queries stuck pending or the action never running ✅[^D3-tq-ssr] |
| TanStack Query | Avoid `useState` for the browser `QueryClient` when no Suspense boundary sits between it and code that may suspend ✅[^D3-tq-ssr] | React throws the client away if the initial render suspends ✅[^D3-tq-ssr] |
| TanStack Query | Avoid rendering the result of `queryClient.query` on the server or passing it to another component, even a Client Component (a rule of thumb) ✅[^D3-tq-ssr] | Server Components are a place to prefetch, nothing more ✅[^D3-tq-ssr] |
| TanStack Query | A new `QueryClient` for each Server Component that prefetches is the recommended approach; the alternative is one per request through React's `cache()` ✅[^D3-tq-ssr] | `cache()` is scoped per request, "so we don't leak data between requests" ✅[^D3-tq-ssr] |
| SWR | `cacheData` is supported only by `SWRConfig`; it cannot be passed to `useSWR` ✅[^D3-swr-nextjs] | — |
| RTK Query | In most cases use `createApi` once per app, with "one API slice per base URL" as the rule of thumb ✅[^D3-rtk-overview] | Tag invalidation does not cross slices, and every `createApi` adds its own middleware (Lookup notes) |
| RTK Query | Prefer automated re-fetching over manual cache updates in most situations ✅[^D3-rtk-manual] | — |
| Apollo Client | As a best practice a mutation response should include every object the mutation modified ✅[^D3-apollo-mutations] | Apollo can then normalize and cache them by `__typename` and `keyFields` ✅[^D3-apollo-mutations] |
| Apollo Client with Next.js | The `HttpLink` URI must be absolute ✅[^D3-apollo-nextjs-readme] | Relative URLs cannot be used in server-side rendering ✅[^D3-apollo-nextjs-readme] |
| Apollo Client with Next.js | You should generally try not to have overlapping queries between Server Components and the server-side rendering of Client Components ✅[^D3-apollo-nextjs-readme] | Queries made during server-side rendering can update in the browser as the cache updates, while queries made in Server Components are not updated in the browser ✅[^D3-apollo-nextjs-readme] |
| Apollo Client with Next.js | Data loaded with `PreloadQuery` is client data and should never be referenced in Server Components ✅[^D3-apollo-nextjs-readme] | — |

## [D3] Lookup notes
- **TanStack Query `staleTime` versus `gcTime`.** The first decides refetching, the second memory. `staleTime: Infinity` still allows manual invalidation; `'static'` does not ✅[^D3-tq-defaults].
- **SWR global `mutate` needs a mounted hook.** Called with only a key, it does not update the cache or revalidate unless a mounted SWR hook uses that key ✅[^D3-swr-mutation].
- **SWR `revalidateIfStale` on mount.** Set to `true`, it refetches only if there is cache data ✅[^D3-swr-revalidation]. `useSWRImmutable` is the same as turning off `revalidateIfStale`, `revalidateOnFocus` and `revalidateOnReconnect` ✅[^D3-swr-revalidation].
- **SWR's Server Component prefetch is experimental.** The page that recommends `preload` with `cacheData` also marks `cacheData` experimental ✅[^D3-swr-nextjs].
- **RTK Query `keepUnusedDataFor` is a memory setting.** It controls how long unused data stays in the store and does not decide when data refetches ✅[^D3-rtk-cache-behavior]. Subscriptions are reference-counted, and the timer starts when the count reaches zero ✅[^D3-rtk-cache-behavior].
- **RTK Query `updateQueryData` versus `upsertQueryData`.** The first only updates an existing cache entry, and with no matching entry its recipe is not called; the second creates or replaces entries ✅[^D3-rtk-manual].
- **RTK Query rollback races.** When many mutations overlap, rolling back with `.undo` can race; invalidating the tags on error is often simplest and safest ✅[^D3-rtk-manual]. `undo({ ifUnchanged: true })` reverts only if the cached data is still the optimistic one, and plain `undo()` stays unconditional ✅[^D3-rtk-manual].
- **RTK Query: several API slices.** Automatic tag invalidation works only within a single API slice, and every `createApi` call generates its own middleware, which checks every dispatched action; ten slices are noticeably slower ✅[^D3-rtk-createapi].
- **RTK Query: a list and its items.** A mutation that invalidates `{ type: 'Post', id: 1 }` does not invalidate a query that provides only `'Post'`; a list query that should refetch when any item changes has to provide a tag for each item, or a tag with an ID such as `'LIST'` that mutations also invalidate ✅[^D3-rtk-refetching]. `'LIST'` is an arbitrary string, and a custom ID must not be able to collide with an ID a query result returns ✅[^D3-rtk-refetching].
- **RTK Query: why `'LIST'` saves requests.** With 100 posts on screen, each subscribed to a `getPost` query, an `addPost` mutation that invalidates the root `'Posts'` tag re-runs every query that provides `'Posts'`: 100 requests. If it invalidates only `{ type: 'Posts', id: 'LIST' }`, only `getPosts` re-runs and the network tab shows one new `GET /posts` ✅[^D3-rtk-refetching].
- **RTK Query with the App Router.** The saved RTK Query pages give no App Router guidance; the Next.js row above is the Pages Router workflow. Redux's own App Router guidance, RTK Query included, is in `react/data-fetching/rtk-query-with-nextjs-app-router.md`; the store-per-request rule is in `react/state-management/stores-with-server-components.md`.
- **Apollo Client: an object without a cache ID.** With no `id` or `_id`, it is stored inside its parent object, so the cache is not always completely flat ✅[^D3-apollo-cache].
- **Apollo Client: `update` runs twice with an optimistic response.** Once with the optimistic result and again with the actual result ✅[^D3-apollo-mutations].
- **Apollo Client: adding to a list.** An `ADD_TODO` mutation's returned `Todo` is cached, but the cached `ROOT_QUERY.todos` list watched by `GET_TODOS` is not updated, so the `update` function uses `cache.modify` to append a reference to the new `Todo` ✅[^D3-apollo-mutations].
- **Apollo Client with Next.js: `fetch` options and tests.** `fetchOptions` on the `HttpLink` pass Next.js-related `fetch` options, and `context.fetchOptions` overrides them for one query ✅[^D3-apollo-nextjs-readme]. The package uses singleton instances on the browser side, which tests must reset between tests with `resetApolloClientSingletons` ✅[^D3-apollo-nextjs-readme].
- **Practitioner note on `gcTime`.** The TanStack Query maintainer has rarely needed to change it; `staleTime` is the setting he tunes ✅[^D3-tkdodo-practical].

## [D3] Takeaways
- Compare the libraries on two questions first: what names a cache entry (a key you pass, an endpoint with its arguments, or an object's cache ID), and how a mutation marks entries out of date (by key, by tag, or by writing the changed objects).
- Write down the refetch defaults of the library you chose: TanStack Query and SWR refetch on focus and reconnect out of the box, RTK Query does not until you opt in and call `setupListeners`. [rule-candidate]
- In RTK Query, invalidate a `'LIST'` ID for list changes and item IDs for item changes, not the root tag. [rule-candidate]
- In RTK Query keep one API slice per base URL. [rule-candidate]
- With Apollo Client, return every modified object from a mutation and use `update` only for lists. [rule-candidate]

## [D3] Verification status
- Verified: 124 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D4] Prefetch in a Server Component and hydrate with TanStack Query in the App Router
Doc D4: `knowledge/react/data-fetching/prefetch-and-hydrate-tanstack-query.md` · type: how-to · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, @tanstack/react-query 5.108.7, Node.js 24.22.1 on Windows 11, headless Edge (Chromium 159)"]

## [D4] Summary
**TL;DR:** Put a `QueryClientProvider` in a `'use client'` providers file, prefetch in the Server Component of the route with its own `QueryClient`, and pass `dehydrate(queryClient)` to a `HydrationBoundary` around the Client Component that calls `useQuery` with the same key ✅[^D4-tq-ssr]. Since React Query v5.40.0 the prefetch need not be awaited: pending queries can be dehydrated and streamed, and the Client Component reads them with `useSuspenseQuery` ✅[^D4-tq-ssr].
**Use this when:** an App Router page should arrive with its query data already in the browser cache, you move a Pages Router page that used `getStaticProps` or `getServerSideProps` with React Query to the `app` directory, or a hydrated page refetches right after load.
**Not this doc:** why the two layers drift apart and how a mutation refreshes both → `react/data-fetching/client-cache-with-nextjs-app-router.md`; what `staleTime` and query keys do → `react/data-fetching/client-cache-model.md`; the same job in SWR or Apollo Client → `react/data-fetching/libraries-compared.md`.

## [D4] Goal & prerequisites
**End state:** the `/posts` route fetches its `['posts']` query on the server, and the `Posts` Client Component has the data on its first render without a client request. In the lab run this held once the page rendered per request (step 3) ✅[^D4-lab].

Terms used below. *Prefetch*: run a query before the component that needs it renders, like setting the table before the guests sit down. *Dehydrate*: turn the server client's cache into plain data that can be passed as a prop. *Hydrate*: load that data into the browser's cache; in this recipe the `HydrationBoundary` component does it.

You need:
- A Next.js app that uses the App Router, and `@tanstack/react-query` v5; v5.40.0 or later for step 6 ✅[^D4-tq-ssr].
- A function that fetches the data (`getPosts` in the guide; its body is not shown there).
- For async Server Components, TypeScript 5.1.3 or later and `@types/react` 18.2.8 or later: with lower versions the guide recommends updating both ✅[^D4-tq-ssr].

The steps follow the guide's Advanced Server Rendering page; the code is the guide's, condensed and lightly rearranged (comments shortened, the dehydrated state held in a variable). The guide's snippets call a `noop` helper in `.catch(noop)` without showing where it comes from. In 5.108.7 it is exported by `@tanstack/react-query`: the lab run imported `noop` from there, `environmentManager` and `queryClient.query` exist as well, and the code of steps 1 to 4 type-checked and built ✅[^D4-lab].

## [D4] Steps
1. **Create the providers file.** It needs `'use client'` because `QueryClientProvider` relies on `useContext` ✅[^D4-tq-ssr]. `getQueryClient()` always makes a new client on the server and reuses one client in the browser, and the default `staleTime` is above 0 so the client does not refetch immediately ✅[^D4-tq-ssr]:
   ```tsx
   // app/providers.tsx
   'use client'
   import { environmentManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'

   function makeQueryClient() {
     return new QueryClient({
       defaultOptions: { queries: { staleTime: 60 * 1000 } },
     })
   }

   let browserQueryClient: QueryClient | undefined = undefined

   function getQueryClient() {
     if (environmentManager.isServer()) return makeQueryClient()        // server: always a new client
     if (!browserQueryClient) browserQueryClient = makeQueryClient()    // browser: one client, kept
     return browserQueryClient
   }

   export default function Providers({ children }: { children: React.ReactNode }) {
     const queryClient = getQueryClient()   // not useState: see Troubleshooting
     return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
   }
   ```
2. **Wrap the root layout.** In `app/layout.tsx`, import `Providers` and render `<Providers>{children}</Providers>` inside `<body>` ✅[^D4-tq-ssr].
3. **Prefetch in the route's Server Component.** Create a `QueryClient` inside the component, await the query, and pass the dehydrated state to `HydrationBoundary`, which is a Client Component, so hydration happens there ✅[^D4-tq-ssr]:
   ```tsx
   // app/posts/page.tsx — Server Component
   import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
   import Posts from './posts'

   export default async function PostsPage() {
     const queryClient = new QueryClient()          // inside the component: one per request
     await queryClient
       .query({ queryKey: ['posts'], queryFn: getPosts })
       .catch(noop)
     const state = dehydrate(queryClient)           // plain data, passed as a prop
     return (
       <HydrationBoundary state={state}>
         <Posts />
       </HydrationBoundary>
     )
   }
   ```
   The prefetch runs when the page renders, so the page has to render per request for the prefetch to run per request; otherwise it runs at build time. In the lab run (next 16.5.2, `@tanstack/react-query` 5.108.7) the page exactly as above was prerendered at build time (`○ /posts` in the route table of `next build`): the prefetch ran during `next build`, failed because the lab's data source was the app's own Route Handler, which is not running during the build, and `.catch(noop)` hid the failure, so the build output showed no error, the HTML carried a pending query and the browser fetched the data once after load ✅[^D4-lab]. With one line added before the prefetch the route was listed as dynamic (`ƒ`) and the HTML contained the data ✅[^D4-lab]:
   ```tsx
   import { connection } from 'next/server'
   // first statement of PostsPage()
   await connection()
   ```
   Swallowing the prefetch error hides this case: check the route table of `next build` and the page's HTML. Not run: a data source that is reachable during the build.
4. **Read the query in a Client Component with the same key.** The `useQuery` can sit in `Posts` or in any deeper child; the data is available immediately either way ✅[^D4-tq-ssr]:
   ```tsx
   // app/posts/posts.tsx
   'use client'
   import { useQuery } from '@tanstack/react-query'

   export default function Posts() {
     const { data } = useQuery({ queryKey: ['posts'], queryFn: () => getPosts() })
     // ...
   }
   ```
5. **Repeat step 3 for every route that prefetches.** With Server Components a `HydrationBoundary` is needed in each route, and it is fine to use it in several places and to create and dehydrate several `QueryClient`s ✅[^D4-tq-ssr]. To avoid a server-side waterfall between a page and a nested Server Component, prefetch in `layout.tsx` or in a parallel route, which Next.js fetches in parallel ✅[^D4-tq-ssr].
6. **Optional: stream without awaiting (v5.40.0 or later).** Move `getQueryClient()` out of `app/providers.tsx` into its own file, because the Server Component and the client provider both use it, and tell the client to dehydrate pending queries too ✅[^D4-tq-ssr]:
   ```ts
   // app/get-query-client.ts — inside makeQueryClient()'s defaultOptions
   dehydrate: {
     shouldDehydrateQuery: (query) =>
       defaultShouldDehydrateQuery(query) || query.state.status === 'pending',
     shouldRedactErrors: () => false,   // Next.js detects dynamic pages through its server errors
   },
   ```
   In the page, call `getQueryClient()`, start the query with `void queryClient.query({ … }).catch(noop)` without `await` (the function no longer needs to be `async`), and keep the `HydrationBoundary` ✅[^D4-tq-ssr]. In `Posts`, call `useSuspenseQuery({ queryKey: ['posts'], queryFn: getPosts })` to use the Promise that was created on the server ✅[^D4-tq-ssr].

## [D4] Verify
The guide gives no command and no printed output. It does state three behaviours you can observe in the browser's developer tools. The last column is what this knowledge base's lab run of 2026-12-16 observed under `next start` on next 16.5.2 (Turbopack), react 19.3.1 and `@tanstack/react-query` 5.108.7, with curl and headless Edge (Chromium 159); the lab page prints the query's status and data, and its data source counts its calls ✅[^D4-lab]. The lab results are observations on these versions, not general rules. Not run in the lab: step 6, and the checks of rows 2 to 4.

| Check | Expected result | Observed in the lab run |
|---|---|---|
| Load `/posts` and watch the Network panel | No request for the posts right after load: the default `staleTime` above 0 exists to avoid refetching immediately on the client ✅[^D4-tq-ssr] | Page rendered per request (step 3 with `await connection()`), `staleTime` 60 s: the HTML from curl contained `status=success data=counter-value-2`; one page load in the browser called the data source 1 time (the server prefetch) and the browser sent 0 requests for the data ✅[^D4-lab]. Page as the guide writes it, prerendered at build time: the HTML contained `status=pending data=NO-DATA` and the browser sent 1 request for the data ✅[^D4-lab] |
| Add a second `useQuery` in `Posts` with a key the server did not prefetch (the guide uses `['posts-comments']`) | That query does not start fetching until it is on the client; mixing both patterns is fine ✅[^D4-tq-ssr] | Not run |
| Remove the prefetch from `app/posts/page.tsx` | `useQuery` fetches the data on the client instead ✅[^D4-tq-ssr] | Not run |
| Step 6 only: swap `useSuspenseQuery` for `useQuery` | The component renders in the pending status and its content is not server-rendered ✅[^D4-tq-ssr] | Not run |
| Lab's own check: give the `useQuery` `staleTime: 0` on a page rendered per request, and load it | A refetch right after load (first Troubleshooting row) | One page load called the data source 2 times: the server prefetch, then 1 `fetch` from the browser; this lab route prefetched with `prefetchQuery` instead of `query` ✅[^D4-lab] |

## [D4] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| The query refetches right after the page loads; in the lab run with `staleTime: 0` one page load called the data source 2 times (the server prefetch and 1 browser request), against 1 call and 0 browser requests with the 60 s default ✅[^D4-lab] | `staleTime` is 0, so the hydrated data is stale at once | Set a default `staleTime` above 0 in `makeQueryClient()` (step 1) ✅[^D4-tq-ssr] |
| The HTML shows the query as pending and the browser fetches the data after load, although the page prefetches | The page was prerendered at build time, so the prefetch ran during `next build`; there it failed and `.catch(noop)` swallowed the error. Observed in the lab run, whose data source was not reachable during the build ✅[^D4-lab] | Make the page render per request, so that the prefetch runs per request: the lab used `await connection()` (step 3) ✅[^D4-lab]. A swallowed prefetch error does not show up in the build output, so check the route table of `next build` (`○` is prerendered, `ƒ` is rendered on demand) |
| The browser `QueryClient` is lost during the first render | It was created with `useState` and no Suspense boundary sits between it and code that may suspend, so React throws the client away ✅[^D4-tq-ssr] | Keep the module-level `browserQueryClient` variable of step 1 ✅[^D4-tq-ssr] |
| A type error on an async Server Component | TypeScript lower than 5.1.3 or `@types/react` lower than 18.2.8 ✅[^D4-tq-ssr] | Update both, or as a temporary workaround add `{/* @ts-expect-error Server Component */}` where the component is used ✅[^D4-tq-ssr] |
| Queries stuck in a pending state, or a Server Action that never runs | A Next.js Server Action is used to fetch data in a `queryFn`; called from the client, Server Actions run serially ✅[^D4-tq-ssr] | Fetch from an API route or an RPC (remote procedure call) layer such as tRPC; keep Server Actions for `useMutation` ✅[^D4-tq-ssr] |
| `Only plain objects, and a few built-ins, can be passed to Server Actions...` | A Server Action reference was passed to `queryFn` instead of being called ✅[^D4-tq-ssr] | Same fix as the row above |
| A value rendered by the Server Component disagrees with the list in the Client Component | The page renders the result of `queryClient.query` on the server, and React Query cannot revalidate a Server Component ✅[^D4-tq-ssr] | Render the data only in Client Components; treat the Server Component as a place to prefetch ✅[^D4-tq-ssr] |
| Nested Server Components fetch one after another | The page awaits its query before rendering the nested component: a server-side waterfall ✅[^D4-tq-ssr] | Prefetch in `layout.tsx` or a parallel route (step 5) ✅[^D4-tq-ssr] |
| With step 6 and the persist adapter, promises are saved to storage | Pending queries are dehydrated ✅[^D4-tq-ssr] | Give the persister `dehydrateOptions: { shouldDehydrateQuery: defaultShouldDehydrateQuery }` so only successful queries persist ✅[^D4-tq-ssr] |
| Non-JSON values such as Temporal objects arrive in a different format | The data crosses the server-to-client boundary | Set `dehydrate.serializeData` and `hydrate.deserializeData` in `makeQueryClient()` ✅[^D4-tq-ssr] |
| Server prefetch results that look cached across requests, with some queries stale and others current (one report, Next.js 15) ✅[^D4-tq-disc-9314] | The server `QueryClient` was created at module level: a maintainer answered in a 2025 discussion that such a client is shared between requests ✅[^D4-tq-disc-9314] | Create it inside the Server Component (step 3), as the docs' example does ✅[^D4-tq-disc-9314] |

## [D4] Takeaways
- Create the server `QueryClient` inside the Server Component; keep one browser client in a module-level variable of the providers file. [rule-candidate]
- Use the same `queryKey` on the server and in the Client Component: the key is what connects the prefetched data to `useQuery`.
- Set a default `staleTime` above 0 whenever you hydrate. [rule-candidate]
- Await the prefetch for content that must be in the first HTML; start it without `await` and read it with `useSuspenseQuery` for content that may stream in.

## [D4] Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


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

### D3: `react/data-fetching/libraries-compared.md`
- `react/data-fetching/data-fetching-libraries-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- [Overview](https://tanstack.com/query/latest/docs/framework/react/overview) — TanStack Query docs (v5 latest), living. Rank 1. Backs: `QueryClient`, `queryKey` / `queryFn` (Catalog, cache model). [^D3-tq-overview]
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: stale by default, refetch triggers, `staleTime` values, `gcTime`, retries, structural sharing (Catalog, defaults and triggers; Lookup notes). [^D3-tq-defaults]
- [Caching Examples](https://tanstack.com/query/latest/docs/framework/react/guides/caching) — TanStack Query docs (v5 latest), living. Rank 1. Backs: default `staleTime` of 0, shared data and status per key (Catalog). [^D3-tq-caching]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: App Router entry points, the four TanStack Query rules (Catalog). [^D3-tq-ssr]
- [Optimistic Updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) — TanStack Query docs (v5 latest), living. Rank 1. Backs: `invalidateQueries` in `onSettled`, `onMutate` / `onError`, `variables` (Catalog, invalidation and mutation). [^D3-tq-optimistic]
- [API](https://swr.vercel.app/docs/api) — SWR docs, living. Rank 1. Backs: `useSWR` signature, key, fetcher, option defaults (Summary, Catalog). [^D3-swr-api]
- [Automatic Revalidation](https://swr.vercel.app/docs/revalidation) — SWR docs, living. Rank 1. Backs: focus, reconnect, interval and mount revalidation, `useSWRImmutable` (Catalog, triggers; Lookup notes). [^D3-swr-revalidation]
- [Mutation & Revalidation](https://swr.vercel.app/docs/mutation) — SWR docs, living. Rank 1. Backs: global and bound `mutate`, `mutate` options, filter function, `useSWRMutation` and its `populateCache` default (Catalog; Lookup notes). [^D3-swr-mutation]
- [Usage with Next.js](https://swr.vercel.app/docs/with-nextjs) — SWR docs, living (`cacheData` needs 2.5.0-beta.1). Rank 1. Backs: `preload`, `cacheData`, hooks not importable in Server Components (Catalog; Lookup notes). [^D3-swr-nextjs]
- [RTK Query Overview](https://redux-toolkit.js.org/rtk-query/overview) — Redux Toolkit docs, living. Rank 1. Backs: one API slice per base URL (Catalog, rules). [^D3-rtk-overview]
- [createApi](https://redux-toolkit.js.org/rtk-query/api/createApi) — Redux Toolkit docs, living. Rank 1. Backs: API slice, endpoints, tags, `keepUnusedDataFor`, `refetchOnMountOrArgChange`, `refetchOnFocus`, `refetchOnReconnect`, several slices (Summary, Catalog, Lookup notes). [^D3-rtk-createapi]
- [Cache Behavior](https://redux-toolkit.js.org/rtk-query/usage/cache-behavior) — Redux Toolkit docs, living. Rank 1. Backs: `queryCacheKey`, de-duplication, reference-counted subscriptions, `keepUnusedDataFor` as a memory setting (Summary, Catalog, Lookup notes). [^D3-rtk-cache-behavior]
- [Automated Re-fetching](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: subscriptions, tag invalidation and matching rules, `'LIST'` IDs, the 100-posts example (Summary, Catalog, Lookup notes). [^D3-rtk-refetching]
- [Manual Cache Updates](https://redux-toolkit.js.org/rtk-query/usage/manual-cache-updates) — Redux Toolkit docs, living. Rank 1. Backs: `updateQueryData` / `upsertQueryData`, optimistic update and rollback, preferring automated re-fetching (Catalog, Lookup notes). [^D3-rtk-manual]
- [Server Side Rendering](https://redux-toolkit.js.org/rtk-query/usage/server-side-rendering) — Redux Toolkit docs, living. Rank 1. Backs: Next.js through `next-redux-wrapper`, `extractRehydrationInfo` (Catalog, Next.js entry points). [^D3-rtk-ssr]
- [Caching in Apollo Client](https://www.apollographql.com/docs/react/caching/overview) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: normalized cache, cache IDs, normalization steps, merging (Summary, Catalog, Lookup notes). [^D3-apollo-cache]
- [Queries](https://www.apollographql.com/docs/react/data/queries) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: fetch policies, `nextFetchPolicy` (Summary, Catalog). [^D3-apollo-queries]
- [Mutations in Apollo Client](https://www.apollographql.com/docs/react/data/mutations) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: update functions and `cache.modify`, `refetchQueries`, `awaitRefetchQueries`, mutation fetch policy, `optimisticResponse`, returning modified objects (Catalog, Lookup notes). [^D3-apollo-mutations]
- [Apollo Client support for the Next.js App Router (README)](https://github.com/apollographql/apollo-client-integrations/blob/%40apollo/client-integration-nextjs%400.14.5/packages/nextjs/README.md) — Apollo GraphQL, `@apollo/client-integration-nextjs` 0.14.5. Rank 1. Backs: `registerApolloClient`, `ApolloNextAppProvider`, `PreloadQuery`, absolute URI, no overlap, `fetchOptions`, test singletons (Catalog, Lookup notes). [^D3-apollo-nextjs-readme]
- [Practical React Query](https://tkdodo.eu/blog/practical-react-query) — Dominik Dorfmeister (TanStack Query maintainer), 2020, updated 2023-10-21. Rank 6. Backs: Lookup notes, `gcTime`. [^D3-tkdodo-practical]

### D4: `react/data-fetching/prefetch-and-hydrate-tanstack-query.md`
- `react/data-fetching/data-fetching-libraries-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run B; raw output in `out/B-curl-html.txt`, `out/B-browser-calls.txt` and `out/A-next-build.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, `@tanstack/react-query` 5.108.7, Node.js 24.22.1 on Windows 11, `next start`, curl and headless Edge (Chromium 159). It showed that the page of step 3 as written was prerendered at build time with a failed, swallowed prefetch, and gave the HTML content and the data-source call counts with `await connection()`, with the 60 s default `staleTime` and with `staleTime: 0`. Step 6 and the Verify rows 2 to 4 were not run. [^D4-lab]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: every step, the Verify checks and the Troubleshooting rows except the last. [^D4-tq-ssr]
- [Doubts about queryClient scoping and server/client caching in Next.js App Router [skill issue] · Discussion #9314](https://github.com/TanStack/query/discussions/9314) — TanStack Query GitHub discussion, 2025 (maintainer answers). Rank 6. Backs: Troubleshooting, a module-level server client. [^D4-tq-disc-9314]
