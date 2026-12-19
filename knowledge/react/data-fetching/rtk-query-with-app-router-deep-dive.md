---
schema: deep-dive/v1
topic: react/data-fetching
status: verified
applies-to: ["Redux Toolkit 2.x with RTK Query (docs read 2026-12-16; Redux 'Setup with Next.js' guide last updated 2026-11-14)", "Next.js 16.5 App Router (docs at v16.5.2)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
synthesized-into:
  - { path: react/data-fetching/rtk-query-with-nextjs-app-router.md, on: 2026-12-16 }
tags: [react, nextjs, app-router, redux, redux-toolkit, rtk-query, react-server-components, store-per-request, makestore, storeprovider, providestags, invalidatestags, revalidatetag, revalidatepath, next-redux-wrapper]
ranked-sources: true
---

# Redux Toolkit and RTK Query in the Next.js App Router

## Summary
**TL;DR:** In the App Router, Redux's own guide creates the store per request with a `makeStore` function, provides it from a `StoreProvider` Client Component that holds it in a `useState` lazy initializer, and lets only Client Components touch it ✅[^rdx-next]. It recommends RTK Query for data fetching on the client only, and `fetch` in async Server Components for data fetching on the server ✅[^rdx-next]. RTK Query's tag invalidation refetches or removes RTK Query's own cached data ✅[^rtkq-refetch], while the Next.js cache is revalidated by `revalidatePath` or `revalidateTag` in a Server Function ✅[^next-mutating].
**Use this when:** you add Redux Toolkit or RTK Query to a Next.js App Router app, decide whether a piece of server data is fetched in a Server Component or with RTK Query, pass initial data from a Server Component into the store, or debug stale data after a mutation.
**Depth:** the store-per-request setup and why, initial data and per-route state, the guide's caching advice, what RTK Query's server-rendering page covers (the Pages Router), how RTK Query tags differ from Next.js revalidation, three misconceptions with their harm, and the maintainer threads on seeding RTK Query from Server Components. Not covered: RTK Query's defaults and tag-matching table (`libraries-compared.md`), prefetching with `usePrefetch`, and Next.js's cache model (`nextjs/data-and-caching/`).

## 1. Mental model

**The problem.** A Next.js server can handle multiple requests simultaneously, so the Redux store should be created per request and not shared across requests ✅[^rdx-next]. Next.js applications are rendered twice, on the server and again on the client, so the store has to be initialized on the server and re-initialized on the client with the same data to avoid a "hydration error" ✅[^rdx-next].

**The thesis.** Redux in the App Router is a client-side tool: any component that creates, provides, reads or writes the store needs to be a Client Component, because accessing the store requires React context, which only Client Components have ✅[^rdx-next]. For RTK Query, the guide recommends data fetching on the client only, and says data fetching on the server should use `fetch` from async Server Components ✅[^rdx-next].

**Analogy.** A module-level store on the server is one order pad shared by every table in a restaurant: orders from different tables end up on the same sheet. `makeStore` gives each table (each request) its own pad. In the guide's words, a global store variable is shared across requests, so the store "could be contaminated with data from other requests" ✅[^rdx-next].

**Scope.** These recommendations are specific to the App Router; Single Page Applications (SPAs) don't execute on the server and can define the store as a global variable ✅[^rdx-next]. The one-store-per-request rule for client stores in general (Zustand included) is in `react/state-management/stores-with-server-components.md`; this doc covers what is specific to Redux Toolkit and RTK Query.

## 2. Concept architecture

- **`makeStore`**: a function that returns a new store for each request, replacing a global or module-singleton `store` variable ✅[^rdx-next].
- **`StoreProvider`**: a Client Component that creates the store and shares it with the React-Redux `Provider`; it sits above where the store is used, in a layout if all routes under it need the store, or in one route if only that route does ✅[^rdx-next].
- **Server Components (RSCs)**: they render only on the server and can be async functions that fetch data while rendering; they cannot use hooks or context, so they should not read or write the Redux store ✅[^rdx-next].
- **RTK Query tags**: a tag is a label attached to cached data, read after a mutation to decide whether the mutation affects that data; tag types are declared in `tagTypes` on `createApi`, queries attach tags with `providesTags`, and mutations name tags with `invalidatesTags` ✅[^rtkq-refetch].
- **Next.js revalidation**: a Server Function is an asynchronous function that runs on the server and is called from the client over a network request; within it, `revalidatePath` or `revalidateTag` revalidates the Next.js cache after a mutation ✅[^next-mutating].

How they relate: a parent component passes initial data to `StoreProvider` as a prop, and Client Components below the provider use the store through the React-Redux hooks ✅[^rdx-next]. The two tag systems are like two bulletin boards in different rooms: a notice pinned on one is not seen in the other room. RTK Query's board is §3.4, Next.js's is §3.5.

## 3. How it works

### 3.1 Creating the store once per request
1. `lib/store.ts` exports `makeStore = () => configureStore({ reducer: {} })` instead of a store instance ✅[^rdx-next].
2. `app/StoreProvider.tsx` starts with `'use client'`, calls `const [store] = useState<AppStore>(makeStore)` and renders `<Provider store={store}>{children}</Provider>` ✅[^rdx-next]. The guide (last updated 2026-11-14) uses this `useState` lazy initializer for the store; its only `useRef` is in the per-route `ProductName` example of §3.3 ✅[^rdx-next].
3. The lazy initializer runs only on the first render, so the store is created exactly once; the component renders once per request on the server, but may re-render several times on the client when stateful Client Components sit above it or it holds other mutable state ✅[^rdx-next].
4. Client Components further down use the store as usual through the React-Redux hooks, for which the guide exports pre-typed `useAppDispatch`, `useAppSelector` and `useAppStore` ✅[^rdx-next].

### 3.2 Initial data from a Server Component
To initialize the store with data from the parent component, define that data as a prop on `StoreProvider` and set it with a slice action: the guide's lazy initializer calls `makeStore()`, dispatches `initializeCount(count)` on the new store, and returns it ✅[^rdx-next].

### 3.3 Per-route state with a store in the layout
With client-side navigation through `next/navigation`, only the route component re-renders, so a store provided in the layout is preserved across route changes, and per-route data in it must be reset when the route changes ✅[^rdx-next]. The guide's `ProductName` Client Component dispatches `initializeProduct(product)` behind `const initialized = useRef(false)`, so the store is initialized once per route change ✅[^rdx-next].

### 3.4 RTK Query's tag invalidation
1. When a subscription is added for a query endpoint, a request is sent only if no cache data exists; otherwise the cached data is served ✅[^rtkq-refetch].
2. A query's `providesTags` determines which tags are attached to its cached data ✅[^rtkq-refetch].
3. When a mutation invalidates tags that a query cache provided, that cached data is either refetched (if components still use it) or removed from the cache ✅[^rtkq-refetch].

### 3.5 Next.js's side after a mutation
Server Functions cannot be defined in Client Components, but Client Components can invoke them by importing them from a file with the `"use server"` directive ✅[^next-mutating]. Within the Server Function, `revalidatePath` or `revalidateTag` revalidates the Next.js cache and shows the updated data ✅[^next-mutating]. `refresh()` refreshes the client router but does not revalidate tagged data; that takes `updateTag` or `revalidateTag` ✅[^next-mutating]. The Next.js cache model itself is in `nextjs/data-and-caching/caching-layers.md` and `revalidation.md`.

### 3.6 What RTK Query's server-rendering page covers
RTK Query supports server-side rendering with Next.js through rehydration combined with `next-redux-wrapper`: in `getStaticProps` or `getServerSideProps`, dispatch each query's `initiate` action, wait with `await Promise.all(dispatch(api.util.getRunningQueriesThunk()))`, and configure `extractRehydrationInfo` in `createApi` ✅[^rtkq-ssr]. The Redux guide names `next-redux-wrapper` and `getServerSideProps` as the Pages Router's way to set up Redux ✅[^rdx-next]. The SSR page does not mention the App Router or Server Components ✅[^rtkq-ssr]; for the App Router, the Redux guide calls receiving server-fetched data through Server Components "a future capability" that will require changes to both React and RTK Query ✅[^rdx-next].

## 4. Worked examples

### 4.1 A count from the server, set once in the store
Input: a parent component has a number `count` and renders `<StoreProvider count={count}>`. The provider, as the guide writes it:

```tsx
'use client'
export default function StoreProvider({ count, children }: { count: number; children: React.ReactNode }) {
  const [store] = useState<AppStore>(() => {
    const newStore = makeStore()
    newStore.dispatch(initializeCount(count))
    return newStore
  })
  return <Provider store={store}>{children}</Provider>
}
```

Output: the new store starts with `count` set through `initializeCount`, and later re-renders of the provider keep that store, since the lazy initializer runs only on the first render ✅[^rdx-next].

### 4.2 /products/1 to /products/2 with a store in the layout
Input: the layout's store holds a product name; the user navigates from `/products/1` to `/products/2`.
Output without a reset: only the route component re-renders, the store is the same instance, and product 2's page renders product 1's name until the store is initialized for the new route ✅[^rdx-next]. With `ProductName` dispatching `initializeProduct(product)` on its first render (§3.3), the store gets product 2's data ✅[^rdx-next].

### 4.3 One mutation, RTK Query's tags
Input: `getPosts` provides `'Post'` tags, a component is subscribed to it, and the `editPost` mutation runs.
Output: on completion RTK Query registers the `'Post'` tag as invalidated and removes the previously provided `'Post'` tags; because the component is still subscribed, the `/posts` request fires again and registers new tags ✅[^rtkq-refetch].

### 4.4 The same data rendered by a Server Component
Input: a Server Function `createPost` mutates data, calls `revalidatePath('/posts')`, then `redirect('/posts')`.
Output: the Next.js cache for `/posts` is revalidated before the redirect; the order matters, because `redirect` throws a control-flow exception and no code after it runs ✅[^next-mutating]. The RTK Query mutation of §4.3 does not replace this call: the Redux guide says that after a mutation you should also invalidate the cache with `revalidatePath` or `revalidateTag` ✅[^rdx-next].

## 5. Reference & invariants

| Rule (modal verb as the source has it) | Source |
|---|---|
| The Redux store **should** be created per request and **should not** be shared across requests ✅[^rdx-next] | Redux guide |
| No global stores: the store **should not** be defined as a global variable ✅[^rdx-next] | Redux guide |
| Server Components **should not** read or write the Redux store; doing so violates the App Router's architecture ✅[^rdx-next] | Redux guide |
| The store **should only** contain mutable data, used sparingly for data meant to be global and mutable ✅[^rdx-next] | Redux guide |
| Any component that creates, provides, reads or writes the store **needs to be** a Client Component ✅[^rdx-next] | Redux guide |
| Per-route data in a layout store **will need** to be reset on route navigation ✅[^rdx-next] | Redux guide |
| In an app with login, routes that render different data per user **will need** the route cache disabled with `export const dynamic = 'force-dynamic'` ✅[^rdx-next] | Redux guide |
| After a mutation you **should also** invalidate the cache with `revalidatePath` or `revalidateTag` ✅[^rdx-next] | Redux guide |
| RTK Query is **recommended** for data fetching on the client only; data fetching on the server **should** use `fetch` from async Server Components ✅[^rdx-next] | Redux guide |
| For App Router apps, the guide recommends you **should** use Redux only for globally shared, mutable data, and Next.js state (search params, route parameters, form state), React context and hooks for the rest ✅[^rdx-next] | Redux guide |
| Server Functions **must** be asynchronous, because the client calls them through a network request ✅[^next-mutating] | Next.js docs |

**Values and options.**
- Tag forms: a plain string (`'Post'`) or `{ type: string, id?: string | number }`; `providesTags` and `invalidatesTags` take an array of these or a callback that receives the result, the error and the original argument ✅[^rtkq-refetch].
- Matching: a type-only tag invalidates every provided tag of that type, with or without an ID; a type plus ID invalidates only provided tags with that exact type and ID ✅[^rtkq-refetch]. Abstract IDs such as `'LIST'` are in `react/data-fetching/libraries-compared.md`.
- Pages Router server rendering: once the render is sent and the store is removed from memory, you may call `store.dispatch(api.util.resetApiState())` so no rogue timers are left running ✅[^rtkq-ssr]; with Static Site Generation you may set `refetchOnMountOrArgChange` to a value such as `900` seconds to avoid stale data ✅[^rtkq-ssr].


## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "One module-level Redux store is fine on the server"
**False.** In the App Router a global store variable is shared across requests ✅[^rdx-next]. What holds instead: the store is created per request with `makeStore` and is not shared ✅[^rdx-next]. **Harm:** the store could be contaminated with data from other requests ✅[^rdx-next]. **Do instead:** export `makeStore` and create the store in `StoreProvider` (§3.1). **When it holds:** in an SPA, which does not execute on the server, a global store is fine ✅[^rdx-next].

### 6.2 Misconception: "RTK Query replaces data fetching in Server Components"
**False.** The Redux guide recommends RTK Query for data fetching on the client only, and `fetch` from async Server Components on the server ✅[^rdx-next]. A Redux Toolkit maintainer gives the reasons: there is no context in RSC, so the hooks won't work; RSC and SSR have a single render run, so you'd only render "loading" states; and there is no good way to carry the data from RSC through SSR into the browser without a lot of injection code ✅[^gh-4251]. **Harm:** the first two reasons above: hooks that do not work, and a server render of loading states only. **Do instead:** fetch in an async Server Component and pass the result down as props (§3.2); use RTK Query in Client Components. In 2023 a maintainer summed up the state then: in Client Components RTK Query effectively works, but not for SSR, and in RSC it is "probably not a particularly useful/good idea" ✅[^gh-3508].

### 6.3 Misconception: "RTK Query's tag invalidation also revalidates the Next.js cache"
**False.** RTK Query's invalidation decides which of its own cached data is refetched or removed ✅[^rtkq-refetch]; the Next.js cache is revalidated by `revalidatePath` or `revalidateTag` within a Server Function ✅[^next-mutating], and the Redux guide says to *also* make that call after a mutation ✅[^rdx-next]. **Harm:** the Next.js page says that after a mutation you can revalidate the Next.js cache and show the updated data by calling `revalidatePath` or `revalidateTag` within the Server Function, and also gives `refresh()`, which refreshes the client router, and `updateTag` for tagged data ✅[^next-mutating]; the guide's Mutations check exists for this case: perform a mutation, navigate away and back, and ensure the data is updated ✅[^rdx-next]. **Do instead:** run the server-side mutation through a Server Function that revalidates the affected path or tag (§4.4); `refresh()` alone does not revalidate tagged data ✅[^next-mutating].

### 6.4 Initializing the store in `useEffect`
Setting route data in `useEffect` would not work: `useEffect` runs only on the client, so the server render would not match the client render, giving hydration errors or flicker ✅[^rdx-next]. Initialize during the first render, as in §3.3.

### 6.5 Per-user routes and the route cache
The guide says the App Router has "four separate caches" and names the route cache as the most likely to cause issues, for routes that render different data per logged-in user ✅[^rdx-next]. Its fix is the `dynamic = 'force-dynamic'` route segment config (§5). For how route segment configs such as `dynamic` change when Cache Components is on, see `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`; for Next.js 16's own list of caches, `nextjs/data-and-caching/caching-layers.md`.

### 6.6 RTK Query's SSR page is Pages Router guidance
The SSR page's Next.js workflow is the Pages Router one (§3.6). The two Rank 1 pages do not conflict: the SSR page holds for the Pages Router, the guide's "client only" line for the App Router.

### 6.7 Seeding RTK Query's cache from a Server Component
- Asked whether a Client Component could seed the cache with `apiSlice.util.upsertQueryData('getPosts', undefined, initialPosts)` from Server Component props, a maintainer answered that such a manual approach can probably work but requires quite a lot of work, and that React doesn't allow a library to inject anything into the stream ✅[^gh-4251].
- A maintainer's tracking issue opened on 2026-11-01 says there is no supported way to seed the RTK Query cache with server-fetched data, and that `extractRehydrationInfo` copies raw state, so hydrated entries never run `onCacheEntryAdded` ✅[^gh-5489]. It plans a versioned `api.util.dehydrate()` / `api.util.hydrate()` pair for 2.17, reviving `PrefetchEndpoints` and `HydrateEndpoints` for RSC prefetching in a later 2.x, and deprecating `extractRehydrationInfo` in 3.0 ✅[^gh-5489]. These are plans in an open issue, not released features.
- The Rank 1 position today is the guide's: receiving server data through Server Components is a future capability ✅[^rdx-next].

### 6.8 Errors from `createContext` in an RSC environment (2023)
In 2023 the maintainers looked at changing RTK Query and React-Redux so they would not throw errors related to calling `createContext` in an RSC environment, and pointed to React-Redux 8.1.2, which "has fixes to avoid errors in an RSC environment" ✅[^gh-3508]. Their App Router advice then included rendering `<Provider>` in a Client Component, and hydrating Redux state from server data had "no actual answer" yet ✅[^gh-3508].

### 6.9 Stale RTK Query data after a mutation plus `router.push`
⚖️ open conflict. A user on the App Router reported (2024-02-10) that after `await someMutation()` followed by `router.push(...)`, queries that `invalidatesTags` should refetch did not, and navigating back showed old data ✅[^gh-4181]. A contributor could not reproduce it and asked the reporter to make sure the page uses no static generation, pointing at Next.js caching on the page ✅[^gh-4181]. The issue was closed as not planned on 2025-05-06, states no RTK Query or Next.js version, and has no finding ✅[^gh-4181]. Both sides are Rank 6 and no Rank 1 page settles it.

## References
- [Redux Toolkit Setup with Next.js](https://redux.js.org/usage/nextjs) — Redux docs, 2026. Rank 1. Backs: store per request, `makeStore`, `StoreProvider`, Client Components, initial data, per-route state, caching advice, RTK Query on the client only, §6.1–6.7. [^rdx-next]
- [Server Side Rendering (RTK Query)](https://redux-toolkit.js.org/rtk-query/usage/server-side-rendering) — Redux Toolkit docs, living. Rank 1. Backs: §3.6, §5 server-rendering options, §6.6. [^rtkq-ssr]
- [Automated Re-fetching (RTK Query)](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: tags, `providesTags` / `invalidatesTags`, invalidation behaviour, §4.3, §6.3. [^rtkq-refetch]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Vercel (Next.js docs, v16.5.2), 2026. Rank 1. Backs: Server Functions, `revalidatePath` / `revalidateTag` / `refresh`, `redirect` order. [^next-mutating]
- [Next.js App Router / React Server Components (RSCs) and RTK Query, discussion #4251](https://github.com/reduxjs/redux-toolkit/discussions/4251) — reduxjs/redux-toolkit, maintainer answer, 2024. Rank 6. Backs: §6.2, §6.7. [^gh-4251]
- [RTK Query and Next 13 app dir / React Server components: status and discussion, issue #3508](https://github.com/reduxjs/redux-toolkit/issues/3508) — reduxjs/redux-toolkit, maintainers, 2023. Rank 6. Backs: §6.2, §6.8. [^gh-3508]
- [NextJS app router navigation preventing refetch with RTK Query, issue #4181](https://github.com/reduxjs/redux-toolkit/issues/4181) — reduxjs/redux-toolkit, 2024. Rank 6. Backs: §6.9. [^gh-4181]
- [Tracking: RTKQ seeding, hydration and persistence, issue #5489](https://github.com/reduxjs/redux-toolkit/issues/5489) — reduxjs/redux-toolkit, maintainer, 2026. Rank 6. Backs: §6.7. [^gh-5489]

## Related
- `react/state-management/stores-with-server-components.md` — the one-store-per-request rule for any client store, Zustand included.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — which layer owns server data when a client cache sits next to Server Components.
- `react/data-fetching/libraries-compared.md` — RTK Query's defaults, tag matching and `'LIST'` IDs next to TanStack Query, SWR and Apollo Client.
- `react/data-fetching/client-cache-model.md` — how a client server-state cache works.
- `nextjs/data-and-caching/caching-layers.md` — Next.js's caches.
- `nextjs/data-and-caching/revalidation.md` — `revalidatePath`, `revalidateTag`, `updateTag` and `refresh` in depth.
- `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` — what replaces route segment configs such as `dynamic` under Cache Components.
