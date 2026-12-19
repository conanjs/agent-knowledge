# Joined judge input: 1 typed docs of knowledge/react/

This file joins 1 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


## [D1] Redux Toolkit and RTK Query in a Next.js App Router app: what runs where
Doc D1: `knowledge/react/data-fetching/rtk-query-with-nextjs-app-router.md` · type: concept · status: verified · applies-to: ["Redux Toolkit 2.x with RTK Query (docs read 2026-12-16; Redux 'Setup with Next.js' guide last updated 2026-11-14)", "Next.js 16.5 App Router (docs at v16.5.2)"]

## [D1] Summary
**TL;DR:** Redux's own App Router guide keeps Redux Toolkit (RTK) on the client: a `makeStore` function returns a new store for each request, a `'use client'` `StoreProvider` creates it in a `useState` lazy initializer, and only Client Components read or write it ✅[^D1-rdx-next]. The guide recommends RTK Query, Redux Toolkit's data-fetching layer, for data fetching on the client only, and says data fetching on the server should use `fetch` from async React Server Components (RSC) ✅[^D1-rdx-next]. RTK Query's tags decide which of RTK Query's own cached data is refetched or removed ✅[^D1-rtkq-refetch]; the Next.js cache is revalidated separately, by `revalidatePath` or `revalidateTag` within a Server Function ✅[^D1-next-mutating].
**Use this when:** you add Redux Toolkit or RTK Query to an App Router app, decide whether a piece of server data is fetched in a Server Component or with an RTK Query hook, pass server data into the Redux store, keep per-route data correct in a store that lives in a layout, or see old data after a mutation.
**Not this doc:** why any client store, Zustand included, is created once per request → `react/state-management/stores-with-server-components.md`; RTK Query's defaults, tag matching and `'LIST'` IDs → `react/data-fetching/libraries-compared.md`; TanStack Query, SWR and Apollo Client next to Server Components → `react/data-fetching/client-cache-with-nextjs-app-router.md`; Next.js's own caches → `nextjs/data-and-caching/`.

## [D1] Problem
A single-page application (SPA) keeps one Redux store in a module and fetches everything with RTK Query hooks. Moved into the App Router unchanged, it breaks in three places.

- **The store module.** In the App Router, global variables such as the Redux store are shared across requests, so the store could be contaminated with data from other requests; SPAs do not execute on the server and can keep a global store ✅[^D1-rdx-next].
- **Server data.** RSCs render only on the server and can be async functions that make requests for data while rendering, but they cannot use hooks or context, and should not read or write the Redux store ✅[^D1-rdx-next]. RTK Query's own server-side rendering (SSR) page does not help here: its Next.js workflow uses `next-redux-wrapper` in `getStaticProps` or `getServerSideProps`, and the page does not mention the App Router or Server Components ✅[^D1-rtkq-ssr].
- **After a mutation.** RTK Query's invalidation acts on RTK Query's cached data ✅[^D1-rtkq-refetch], while the Redux guide says that after a mutation you should also invalidate the Next.js cache with `revalidatePath` or `revalidateTag` ✅[^D1-rdx-next]. A team that relies on RTK Query tags alone skips that second call.

## [D1] Mental model
**Analogy:** a museum. Each visitor is handed an audio guide at the entrance (the Redux store, one per request, created by `StoreProvider`); nobody shares the one device bolted to the wall (a module-level store). The audio guide downloads new tracks when a track is marked out of date (RTK Query refetching after a tag is invalidated). The printed wall labels are made by the museum staff (what Server Components rendered and Next.js cached). Updating a track on the audio guide does not reprint a wall label; reprinting is the staff's job (`revalidatePath` or `revalidateTag` in a Server Function).

**Artifact:** where each piece lives in one app (file names follow the guide's `/app` and `/lib` layout; `Posts` and `actions.ts` are illustration names):
```text
SERVER ONLY                                   CLIENT COMPONENTS ('use client': server render + browser)
-----------                                   ---------------------------------------------------------
app/products/[id]/page.tsx  (async RSC)       app/StoreProvider.tsx
  product = await fetch(...)  -- props -->      [store] = useState(() => makeStore() + initial dispatch)
                                                <Provider store={store}>
                                                  ProductName  -> useAppSelector / useAppDispatch
                                                  Posts        -> RTK Query hook: providesTags ['Post']
                                                                  a mutation:   invalidatesTags ['Post']
app/actions.ts  ('use server')
  createPost() -> revalidatePath('/posts')    -> the Next.js cache, not RTK Query's cache
```

## [D1] How it works
Five actors take part:
- **`lib/store.ts`** — its job: build a store on demand, via `makeStore`.
- **`StoreProvider`** — its job: create one store and hand it to the components below, via React-Redux's `Provider`.
- **Server Components** — their job: fetch server data and pass it down as props.
- **Client Components** — their job: read and write the store, and run RTK Query hooks.
- **Next.js** — its job: run Server Functions and keep its own cache, changed by its revalidation functions.

1. **A store factory.** `lib/store.ts` exports `makeStore = () => configureStore({ reducer: {} })` instead of a store instance ✅[^D1-rdx-next]. With no store variable exported, the `AppStore`, `RootState` and `AppDispatch` types are inferred from the return type of `makeStore`, and `lib/hooks.ts` exports pre-typed `useAppDispatch`, `useAppSelector` and `useAppStore` built with `.withTypes` ✅[^D1-rdx-next]. Why a factory at all is the general rule in `react/state-management/stores-with-server-components.md`.
2. **The provider.** `app/StoreProvider.tsx` starts with `'use client'` and calls `const [store] = useState<AppStore>(makeStore)` ✅[^D1-rdx-next]. A *lazy initializer* is a function handed to `useState` instead of a value; React calls it only on the first render, like a cloakroom that issues your ticket once and then only checks it. So the store is created exactly once: the provider renders once per request on the server, and may re-render several times on the client when stateful Client Components sit above it or it holds other mutable state ✅[^D1-rdx-next]. Any component that creates, provides, reads or writes the store needs to be a Client Component, because accessing the store requires React context ✅[^D1-rdx-next].
3. **Where the provider sits.** Anywhere above where the store is used: in a layout when all routes under that layout need the store, or in one route when only that route does ✅[^D1-rdx-next].
4. **Initial data from the server.** The data is a prop on `StoreProvider`, set with a slice action inside the lazy initializer: it calls `makeStore()`, dispatches `initializeCount(count)` on the new store and returns it ✅[^D1-rdx-next]. Where the data comes from on the server is the guide's RTK Query rule: data fetching on the server should use `fetch` from async RSCs ✅[^D1-rdx-next]. So an async Server Component fetches, and the prop carries the result into the client store.
5. **Per-route data in a layout store.** With client-side navigation through `next/navigation`, only the route component re-renders, so a store provided in the layout is preserved across route changes and route-specific data in it has to be reset ✅[^D1-rdx-next]. The guide's `ProductName` Client Component reads the store with `useAppStore()` and dispatches `initializeProduct(product)` behind `const initialized = useRef(false)`, so the store is initialized once per route change ✅[^D1-rdx-next]. Data that is genuinely global, such as the current user, a theme preference or a shopping cart, does not need the reset ✅[^D1-rdx-next].
6. **RTK Query stays in Client Components.** The guide recommends RTK Query for data fetching on the client only ✅[^D1-rdx-next]. RSCs cannot use hooks or context ✅[^D1-rdx-next], so RTK Query's hooks run below `StoreProvider`. Receiving server-fetched data in RTK Query through Server Components is, in the guide's note, a future capability that will require changes to both React and RTK Query ✅[^D1-rdx-next].
7. **Two invalidation systems, side by side.**
   - *RTK Query:* a tag is a label attached to cached data, read after a mutation to decide whether the mutation affects that data ✅[^D1-rtkq-refetch]. A query's `providesTags` determines which tags are attached to its cached data, and a mutation's `invalidatesTags` makes the matching cached data either refetched or removed from the cache ✅[^D1-rtkq-refetch]; it refetches when there is an active subscription ✅[^D1-rtkq-refetch].
   - *Next.js:* a Server Function is an asynchronous function that runs on the server and is called from the client through a network request ✅[^D1-next-mutating]. It cannot be defined in a Client Component, but a Client Component can import it from a file with `"use server"` at the top ✅[^D1-next-mutating]. Within it, `revalidatePath` or `revalidateTag` revalidates the Next.js cache and shows the updated data; `refresh()` refreshes the client router but does not revalidate tagged data, which takes `updateTag` or `revalidateTag` ✅[^D1-next-mutating].
   - *The link between them is the app's own code:* the Redux guide's Caching section says that after a mutation you should also call `revalidatePath` or `revalidateTag` as appropriate ✅[^D1-rdx-next].
8. **The Pages Router page.** RTK Query's SSR page supports Next.js through rehydration with `next-redux-wrapper`: in `getStaticProps` or `getServerSideProps`, dispatch each query's `initiate` action, wait with `await Promise.all(dispatch(api.util.getRunningQueriesThunk()))`, and configure `extractRehydrationInfo` in `createApi` ✅[^D1-rtkq-ssr]. The Redux guide names `next-redux-wrapper` with `getServerSideProps` as the Pages Router's way of setting up Redux ✅[^D1-rdx-next], so this workflow belongs to the Pages Router, and step 6 holds for the App Router.

## [D1] Worked example
A `/posts` screen whose list is fetched with RTK Query, plus a "new post" form that runs a Server Function. The post IDs are the RTK Query page's own example values ✅[^D1-rtkq-refetch].

| # | Event | Result | Cache involved |
|---|---|---|---|
| 1 | A Client Component renders and calls `useGetPostsQuery()`, subscribing to the `getPosts` endpoint's cached data ✅[^D1-rtkq-refetch] | No cached data exists yet, so a request is sent ✅[^D1-rtkq-refetch]: `/posts` returns posts 1, 2 and 3 ✅[^D1-rtkq-refetch] | RTK Query |
| 2 | `getPosts` stores the data | Provided tags registered: `{ type: 'Post', id: 1 }`, `{ type: 'Post', id: 2 }`, `{ type: 'Post', id: 3 }` ✅[^D1-rtkq-refetch] | RTK Query |
| 3 | The `editPost` mutation, declared with `invalidatesTags: ['Post']`, completes ✅[^D1-rtkq-refetch] | The `'Post'` tag is registered as invalidated and the previously provided `'Post'` tags are removed ✅[^D1-rtkq-refetch] | RTK Query |
| 4 | The component is still subscribed | `/posts` is fetched again and new tags are registered ✅[^D1-rtkq-refetch] | RTK Query |
| 5 | The form calls the Server Function `createPost`, which mutates data, calls `revalidatePath('/posts')` and then `redirect('/posts')` ✅[^D1-next-mutating] | The Next.js cache for `/posts` is revalidated before the redirect. The order matters: `redirect` throws a framework-handled control-flow exception, and no code after it runs ✅[^D1-next-mutating] | Next.js |
| 6 | The guide's "Mutations" check: perform a mutation, navigate away from the route and back ✅[^D1-rdx-next] | Expected: the data on the original route is updated ✅[^D1-rdx-next] | Both |

Steps 3 and 4 touch only RTK Query's cache; step 5 is the call the Redux guide asks for after a mutation (How it works step 7).

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| Misconception: "one module-level Redux store is fine on the server" | In the App Router it is shared across requests, and the store could be contaminated with data from other requests ✅[^D1-rdx-next] | It holds only in an SPA, which does not execute on the server ✅[^D1-rdx-next]. The general mechanism is in `react/state-management/stores-with-server-components.md` |
| Misconception: "RTK Query replaces data fetching in Server Components" | The guide recommends RTK Query on the client only ✅[^D1-rdx-next] | A Redux Toolkit maintainer's reasons: there is no context in RSC, so the hooks won't work; RSC and SSR have a single render run, so you would only render "loading" states; and there is no good way to carry the data from RSC through SSR into the browser without a lot of injection code ✅[^D1-gh-4251] |
| Misconception: "RTK Query's tag invalidation also revalidates the Next.js cache" | RTK Query's invalidation decides which of its own cached data is refetched or removed ✅[^D1-rtkq-refetch] | The two caches have separate calls (How it works step 7); `refresh()` on its own does not revalidate tagged data either ✅[^D1-next-mutating] |
| A logged-in app whose routes render different data per user | The guide says such routes need the route cache disabled with `export const dynamic = 'force-dynamic'` ✅[^D1-rdx-next] | The guide counts "four separate caches" in the App Router and names the route cache as the most likely to cause issues ✅[^D1-rdx-next]. How route segment configs such as `dynamic` change under Cache Components: `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` |
| Seeding RTK Query's cache from Server Component props, for example with `apiSlice.util.upsertQueryData('getPosts', undefined, initialPosts)` in a Client Component | A maintainer answered that such a manual approach can probably work but requires quite a lot of work ✅[^D1-gh-4251] | React doesn't allow a library to inject anything into the stream, so everything would need to be passed in props manually ✅[^D1-gh-4251] |
| Waiting for a supported way to seed RTK Query | A maintainer's tracking issue opened on 2026-11-01 says there is no supported way to seed the RTK Query cache with data fetched on the server, and that `extractRehydrationInfo` copies raw state, so hydrated entries never run `onCacheEntryAdded` ✅[^D1-gh-5489] | It plans a versioned `api.util.dehydrate()` / `api.util.hydrate()` pair for 2.17, and reviving `PrefetchEndpoints` and `HydrateEndpoints` for RSC prefetching in a later 2.x ✅[^D1-gh-5489]. These are plans in an open issue, not released features |
| Errors about `createContext` in an RSC environment (2023) | The maintainers pointed to React-Redux 8.1.2, which "has fixes to avoid errors in an RSC environment" ✅[^D1-gh-3508] | Their advice then included rendering `<Provider>` in a Client Component ✅[^D1-gh-3508] |
| Pages Router SSR with RTK Query: timers and old static pages | Once the render is sent and the store is removed from memory, you may call `store.dispatch(api.util.resetApiState())` so no rogue timers are left running ✅[^D1-rtkq-ssr]. With Static Site Generation (SSG) you may set `refetchOnMountOrArgChange` to a value such as `900` seconds to avoid stale data ✅[^D1-rtkq-ssr] | Both are tips of the Pages Router workflow (How it works step 8), not App Router guidance |
| RTK Query data not refetched after `await someMutation()` followed by `router.push(...)` | ⚖️ open conflict. A user on the App Router reported on 2024-02-10 that queries the mutation's `invalidatesTags` should refetch did not, and navigating back showed old data ✅[^D1-gh-4181] | A contributor could not reproduce it and asked the reporter to make sure the page uses no static generation, pointing at Next.js caching on the page ✅[^D1-gh-4181]. The issue was closed as not planned on 2025-05-06 with no version stated and no finding ✅[^D1-gh-4181]; both sides are Rank 6 and no Rank 1 page settles it |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `StoreProvider` in a layout | One store for every route that uses that layout ✅[^D1-rdx-next] | Route-specific data has to be reset on every route change (How it works step 5) ✅[^D1-rdx-next] |
| `StoreProvider` in one route | Fits when only that route uses the store ✅[^D1-rdx-next] | The guide names none |
| Server data from an async Server Component, passed as a prop | The guide's recommendation for data fetching on the server ✅[^D1-rdx-next] | The data reaches the store only through an action you dispatch in the lazy initializer or on a route's first render (How it works steps 4 and 5) |
| RTK Query in Client Components | The guide's recommendation for data fetching on the client ✅[^D1-rdx-next] | No supported way yet to fill its cache from server-fetched data, per the 2026-11-01 tracking issue ✅[^D1-gh-5489] |

How much of the state belongs in Redux at all is a separate trade-off, in the "Less store" row of `react/state-management/stores-with-server-components.md`.

## [D1] Takeaways
- Fetch server data in async Server Components and pass it to `StoreProvider` or a route's Client Component as props; use RTK Query hooks only in Client Components. [rule-candidate]
- After a mutation that changes data Next.js rendered, invalidate the RTK Query tags and also call `revalidatePath` or `revalidateTag` in a Server Function, before any `redirect`. [rule-candidate]
- In a store provided in a layout, initialize per-route data on the route component's first render behind a `useRef` flag. [rule-candidate]
- Do not follow RTK Query's `next-redux-wrapper` workflow in an App Router app: it is the Pages Router workflow.
- Treat RTK Query's `dehydrate()` / `hydrate()` as planned until a release ships it.

## [D1] Verification status
- Verified: 69 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/data-fetching/rtk-query-with-nextjs-app-router.md`
- `react/data-fetching/rtk-query-with-app-router-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- [Redux Toolkit Setup with Next.js](https://redux.js.org/usage/nextjs) — Redux docs, 2026. Rank 1. Backs: `makeStore`, `StoreProvider`, Client Components, initial data, per-route state, caching advice, RTK Query on the client only, the Mutations check (Summary, Problem, How it works 1–8, Worked example, Edge cases, Trade-offs). [^D1-rdx-next]
- [Server Side Rendering (RTK Query)](https://redux-toolkit.js.org/rtk-query/usage/server-side-rendering) — Redux Toolkit docs, living. Rank 1. Backs: the Pages Router workflow and its tips (Problem, How it works 8, Edge cases). [^D1-rtkq-ssr]
- [Automated Re-fetching (RTK Query)](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: tags, `providesTags`, `invalidatesTags`, the `getPosts` / `editPost` scenario (Summary, Problem, How it works 7, Worked example, Edge cases). [^D1-rtkq-refetch]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Vercel (Next.js docs, v16.5.2), 2026. Rank 1. Backs: Server Functions, `revalidatePath`, `revalidateTag`, `refresh`, `updateTag`, `redirect` order (Summary, How it works 7, Worked example, Edge cases). [^D1-next-mutating]
- [Next.js App Router / React Server Components (RSCs) and RTK Query, discussion #4251](https://github.com/reduxjs/redux-toolkit/discussions/4251) — reduxjs/redux-toolkit, maintainer answer, 2024. Rank 6. Backs: Edge cases. [^D1-gh-4251]
- [RTK Query and Next 13 app dir / React Server components: status and discussion, issue #3508](https://github.com/reduxjs/redux-toolkit/issues/3508) — reduxjs/redux-toolkit, maintainers, 2023. Rank 6. Backs: Edge cases. [^D1-gh-3508]
- [NextJS app router navigation preventing refetch with RTK Query, issue #4181](https://github.com/reduxjs/redux-toolkit/issues/4181) — reduxjs/redux-toolkit, 2024. Rank 6. Backs: Edge cases. [^D1-gh-4181]
- [Tracking: RTKQ seeding, hydration and persistence, issue #5489](https://github.com/reduxjs/redux-toolkit/issues/5489) — reduxjs/redux-toolkit, maintainer, 2026. Rank 6. Backs: Edge cases, Trade-offs. [^D1-gh-5489]
