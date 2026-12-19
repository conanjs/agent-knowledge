---
schema: knowledge-doc/v1
type: concept
topic: react/data-fetching
status: verified
applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"]
last-verified: 2026-12-16
last-updated: 2026-12-19
derived-from: [react/data-fetching/data-fetching-libraries-deep-dive.md]
tags: [react, tanstack-query, react-query, server-state, cache, query-key, stale-time, gc-time, stale-while-revalidate, invalidation, optimistic-updates]
ranked-sources: true
---

# The client server-state cache: keys, staleness, refetching and invalidation

## Summary
**TL;DR:** A client server-state cache stores each server answer under a key, hands the stored copy to every component that asks for that key, and decides when to fetch it again. In TanStack Query 5 a cached answer is stale at once by default, and a stale query is refetched in the background when a new instance mounts, the window is refocused or the network reconnects ✅[^tq-defaults]. `staleTime` sets how long data counts as fresh, `gcTime` sets how long an unused entry stays in memory, and you can update the UI optimistically before a mutation has completed (by rendering the mutation's returned `variables` or writing the expected result into the cache in `onMutate`) and invalidate a key in `onSettled` after error or success ✅[^tq-defaults][^tq-optimistic].
**Use this when:** you set `staleTime` or `gcTime`, wonder why a request was or was not sent, decide how a mutation should update what is on screen, or review code that copies fetched data into component state.
**Not this doc:** the same settings in SWR, RTK Query and Apollo Client → `react/data-fetching/libraries-compared.md`; the cache next to Next.js Server Components → `react/data-fetching/client-cache-with-nextjs-app-router.md`; state that never leaves the browser → `react/state-management/`.

## Problem
Data that lives on a server behaves differently from state a component owns. TanStack Query's docs list why: server state is persisted remotely in a location you may not control, needs asynchronous APIs for fetching and updating, can be changed by other people without your knowledge, and can become out of date in your application ✅[^tq-overview]. The same docs name the work this creates: deduplicating several requests for the same data into one, knowing when data is out of date, updating it in the background, and managing memory and garbage collection ✅[^tq-overview]. Code that fetches in an effect and keeps the answer in component state has to solve each of these by hand, once per component.

## Mental model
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

## How it works
Three actors take part:
- **The component** — its job: say which data it needs, via `useQuery({ queryKey, queryFn })`.
- **The `QueryClient`** — its job: hold the cache and decide when to fetch, via the entry stored under each `queryKey`.
- **The server** — its job: hold the real data, reached via the `queryFn`.

1. **Key and function.** An app creates a `QueryClient` and provides it with `QueryClientProvider`; `useQuery` takes a `queryKey` (an array such as `['repoData']`) and a `queryFn` (an async function that returns the data) ✅[^tq-overview].
2. **One entry per key.** A second `useQuery` with the same key gets the cached data at once, and because both instances share the key, the status of both (including `isFetching` and `isPending`) is updated together, whether or not their query functions are identical ✅[^tq-caching].
3. **Fresh or stale.** Query instances consider cached data stale by default; a query with a `staleTime` counts as fresh until that time has passed ✅[^tq-defaults].
4. **When a stale query refetches.** Stale queries are refetched automatically in the background when a new instance of the query mounts, the window is refocused, or the network is reconnected ✅[^tq-defaults]. Setting `staleTime` is the recommended way to avoid excessive refetches; `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` change the trigger points ✅[^tq-defaults]. A `refetchInterval` refetches periodically and is independent of `staleTime` ✅[^tq-defaults].
5. **Stopping staleness-based refetches.** `staleTime: Infinity` prevents staleness-based refetches until manual invalidation; `staleTime: 'static'` also makes `queryClient.invalidateQueries()` ineffective and blocks `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` set to `"always"`. Periodic `refetchInterval` is independent of `staleTime` ✅[^tq-defaults].
6. **Inactive and garbage collected.** A query result with no active `useQuery`, `useInfiniteQuery` or observer instance is labeled "inactive" and stays in the cache in case it is used again; `gcTime` sets when it is garbage collected ✅[^tq-defaults].
7. **Failures.** A failed query is silently retried with exponential backoff before the error is shown in the user interface (UI); the count is in the defaults table of `react/data-fetching/libraries-compared.md` ✅[^tq-defaults].
8. **Unchanged data keeps its reference.** Query results are structurally shared by default: if the data has not actually changed, the data reference stays the same, which helps `useMemo` and `useCallback`. This works only with JSON-compatible values; any other value type always counts as changed ✅[^tq-defaults].
9. **After a mutation: invalidate.** `queryClient.invalidateQueries({ queryKey: ['todos'] })` called in a mutation's `onSettled` refetches after error or success; returning its Promise keeps the mutation in the `pending` state until the refetch is finished ✅[^tq-optimistic].
10. **After a mutation: optimistic update.** React Query offers two ways to update the UI before a mutation has completed: update the cache directly in `onMutate`, or render the mutation's returned `variables` ✅[^tq-optimistic]. The cache recipe for adding a todo ✅[^tq-optimistic]:
    1. `onMutate` cancels outgoing refetches with `cancelQueries({ queryKey: ['todos'] })` so they cannot overwrite the optimistic value, snapshots the old list with `getQueryData`, writes the new list with `setQueryData`, and returns `{ previousTodos }`.
    2. `onError` writes `previousTodos` back.
    3. `onSettled` calls `invalidateQueries({ queryKey: ['todos'] })` after error or success.

Serving a stored copy while checking it in the background is called stale-while-revalidate; the general technique is in `performance/overload-and-coalescing.md`.

## Worked example
The docs' caching walk-through, with the default `staleTime` of 0 and the default `gcTime` of 5 minutes ✅[^tq-caching]:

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

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A component re-renders with the default `staleTime` of zero | The `queryFn` is not called on every re-render ✅[^tkdodo-practical] | Refetches start at the trigger points of How it works step 4, not at renders |
| Many components with the same query mount shortly after one another, outside one render cycle | Many requests can appear in the network tab ✅[^tkdodo-state] | With `staleTime` zero every new instance that mounts triggers a background refetch, and React Query cannot deduplicate such mounts ✅[^tkdodo-state] |
| The team turns off `refetchOnMount` / `refetchOnWindowFocus` to cut requests | The maintainer advises turning the flags off only when that makes sense for the use case; customizing `staleTime` is usually all you need ✅[^tkdodo-state] | The flags remove the background refetch that keeps data current |
| A component reads a stale entry | It shows the stored data, which can be out of date until the background refetch finishes | React Query returns cached data even when it may be out of date and tries a background refetch to revalidate it ✅[^tkdodo-state] |
| Query data is copied into local state | The copy opts out of background updates, because it does not change with them ✅[^tkdodo-practical] | The cache updates the entry, not the copy |
| `queryClient.setQueryData` is used as a general state store | Any background refetch may overwrite the written value; the maintainer keeps it for optimistic updates and mutation responses ✅[^tkdodo-practical] | The entry belongs to the server's answer |
| A variable used by the `queryFn` is left out of the key | No refetch when the variable changes: a refetch is triggered when the query key changes, so the maintainer puts every such variable into the key ✅[^tkdodo-practical] | The maintainer compares the key to a `useEffect` dependency array ✅[^tkdodo-practical] |
| `staleTime: 'static'` together with `refetchOnMount: "always"` | No refetch: `'static'` also blocks `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` set to `"always"` ✅[^tq-defaults] | `'static'` is meant for data that cannot change while the app is running ✅[^tq-defaults] |
| Code or an article mentions `cacheTime` | It is `gcTime`: the option was renamed in v5 ✅[^tkdodo-practical] | — |
| A developer switches between the app and the browser's developer tools on v5 | Since v5, `refetchOnWindowFocus` listens only to the `visibilitychange` event and no longer to `focus` ✅[^tkdodo-practical] | Fewer unwanted refetches in development |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Optimistic UI from the mutation's `variables` | Less code, and no rollback to handle ✅[^tq-optimistic] | Fits when the optimistic result shows in only one place ✅[^tq-optimistic] |
| Optimistic update through the cache (`onMutate`) | Every place on screen that reads the entry shows the update ✅[^tq-optimistic] | You snapshot, roll back on error and invalidate afterwards (How it works step 10) |
| Longer `staleTime` | Fewer refetches ✅[^tq-defaults] | Data on screen can be older by up to that time |
| `staleTime: Infinity` | No staleness-based refetch until manual invalidation; `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` set to `"always"`, and `refetchInterval`, can still trigger refetches ✅[^tq-defaults] | Use manual invalidation when a change should make this fresh data stale |
| Tune `gcTime` | Unused entries leave memory sooner or later | The maintainer has rarely needed to change it; `staleTime` is the setting to tune ✅[^tkdodo-practical] |

## Takeaways
- Tune `staleTime` per kind of data before touching the `refetchOn…` flags. [rule-candidate]
- Put every variable the query function reads into the query key.
- Read query data from the cache where it is used; do not copy it into `useState`.
- After a mutation, invalidate the affected keys; add an optimistic cache write only where the wait would be felt, and always invalidate in `onSettled`.
- `staleTime` answers "when may I refetch?" and `gcTime` answers "when may I forget?": they are independent.

## Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/data-fetching/data-fetching-libraries-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- [Overview](https://tanstack.com/query/latest/docs/framework/react/overview) — TanStack Query docs (v5 latest), living. Rank 1. Backs: server state and its challenges, `QueryClient`, `queryKey` / `queryFn` (Problem, How it works 1). [^tq-overview]
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: stale, fresh, inactive, refetch triggers, `refetchInterval`, `staleTime` values, `gcTime`, retries, structural sharing (Summary, How it works 3–8, Edge cases, Trade-offs). [^tq-defaults]
- [Caching Examples](https://tanstack.com/query/latest/docs/framework/react/guides/caching) — TanStack Query docs (v5 latest), living. Rank 1. Backs: shared status per key (How it works 2), the cache lifecycle (Worked example). [^tq-caching]
- [Optimistic Updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) — TanStack Query docs (v5 latest), living. Rank 1. Backs: invalidation in `onSettled`, the two optimistic approaches, the cache recipe (Summary, How it works 9–10, Trade-offs). [^tq-optimistic]
- [Practical React Query](https://tkdodo.eu/blog/practical-react-query) — Dominik Dorfmeister (TanStack Query maintainer), 2020, updated 2023-10-21. Rank 6. Backs: Edge cases, Trade-offs. [^tkdodo-practical]
- [React Query as a State Manager](https://tkdodo.eu/blog/react-query-as-a-state-manager) — Dominik Dorfmeister, 2021. Rank 6. Backs: Edge cases. [^tkdodo-state]

## Related
- `react/data-fetching/libraries-compared.md` — the same model in SWR, RTK Query and Apollo Client, with exact defaults.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — the cache next to Server Components.
- `performance/overload-and-coalescing.md` — stale-while-revalidate and request coalescing in general.
- `javascript/browser/network-requests-in-depth.md` — `fetch` options and aborting requests, which a `queryFn` uses.
- `javascript/async/promises.md` — what a `queryFn` returns.
- `javascript/best-practices/browser-component-frameworks.md` — fetch waterfalls in effects (`JB-F7`).
- `react/state-management/` — client state.
