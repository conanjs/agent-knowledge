---
schema: knowledge-doc/v1
type: concept
topic: react/data-fetching
status: verified
applies-to: ["Redux Toolkit 2.x with RTK Query (docs read 2026-12-16; Redux 'Setup with Next.js' guide last updated 2026-11-14)", "Next.js 16.5 App Router (docs at v16.5.2)", "harness probe 2026-12-19: @reduxjs/toolkit 2.16.0 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)", "harness probe 2026-12-19 in a browser: @reduxjs/toolkit 2.16.0 with react-redux 9.3.1, next 16.5.2 and react 19.3.1 in Chromium headless shell 161.0.8219.4 with Playwright 1.66.1 (image kb-probe-reactbrowser1:1.0.0)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
derived-from: [react/data-fetching/rtk-query-with-app-router-deep-dive.md]
tags: [react, nextjs, app-router, redux, redux-toolkit, rtk-query, react-server-components, makestore, storeprovider, providestags, invalidatestags, revalidatepath, revalidatetag]
ranked-sources: true
---

# Redux Toolkit and RTK Query in a Next.js App Router app: what runs where

## Summary
**TL;DR:** Redux's own App Router guide keeps Redux Toolkit (RTK) on the client: a `makeStore` function returns a new store for each request, a `'use client'` `StoreProvider` creates it in a `useState` lazy initializer, and only Client Components read or write it ✅[^rdx-next]. The guide recommends RTK Query, Redux Toolkit's data-fetching layer, for data fetching on the client only, and says data fetching on the server should use `fetch` from async React Server Components (RSC) ✅[^rdx-next]. RTK Query's tags decide which of RTK Query's own cached data is refetched or removed ✅[^rtkq-refetch]; the Next.js cache is revalidated separately, by `revalidatePath` or `revalidateTag` within a Server Function ✅[^next-mutating].
**Use this when:** you add Redux Toolkit or RTK Query to an App Router app, decide whether a piece of server data is fetched in a Server Component or with an RTK Query hook, pass server data into the Redux store, keep per-route data correct in a store that lives in a layout, or see old data after a mutation.
**Not this doc:** why any client store, Zustand included, is created once per request → `react/state-management/stores-with-server-components.md`; RTK Query's defaults, tag matching and `'LIST'` IDs → `react/data-fetching/libraries-compared.md`; TanStack Query, SWR and Apollo Client next to Server Components → `react/data-fetching/client-cache-with-nextjs-app-router.md`; Next.js's own caches → `nextjs/data-and-caching/`.

## Problem
A single-page application (SPA) keeps one Redux store in a module and fetches everything with RTK Query hooks. Moved into the App Router unchanged, it breaks in three places.

- **The store module.** In the App Router, global variables such as the Redux store are shared across requests, so the store could be contaminated with data from other requests; SPAs do not execute on the server and can keep a global store ✅[^rdx-next].
- **Server data.** RSCs render only on the server and can be async functions that make requests for data while rendering, but they cannot use hooks or context, and should not read or write the Redux store ✅[^rdx-next]. RTK Query's own server-side rendering (SSR) page does not help here: its Next.js workflow uses `next-redux-wrapper` in `getStaticProps` or `getServerSideProps`, and the page does not mention the App Router or Server Components ✅[^rtkq-ssr].
- **After a mutation.** RTK Query's invalidation acts on RTK Query's cached data ✅[^rtkq-refetch], while the Redux guide says that after a mutation you should also invalidate the Next.js cache with `revalidatePath` or `revalidateTag` ✅[^rdx-next]. A team that relies on RTK Query tags alone skips that second call.

## Mental model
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

## How it works
Five actors take part:
- **`lib/store.ts`** — its job: build a store on demand, via `makeStore`.
- **`StoreProvider`** — its job: create one store and hand it to the components below, via React-Redux's `Provider`.
- **Server Components** — their job: fetch server data and pass it down as props.
- **Client Components** — their job: read and write the store, and run RTK Query hooks.
- **Next.js** — its job: run Server Functions and keep its own cache, changed by its revalidation functions.

1. **A store factory.** `lib/store.ts` exports `makeStore = () => configureStore({ reducer: {} })` instead of a store instance ✅[^rdx-next]. With no store variable exported, the `AppStore`, `RootState` and `AppDispatch` types are inferred from the return type of `makeStore`, and `lib/hooks.ts` exports pre-typed `useAppDispatch`, `useAppSelector` and `useAppStore` built with `.withTypes` ✅[^rdx-next]. Why a factory at all is the general rule in `react/state-management/stores-with-server-components.md`.
2. **The provider.** `app/StoreProvider.tsx` starts with `'use client'` and calls `const [store] = useState<AppStore>(makeStore)` ✅[^rdx-next]. A *lazy initializer* is a function handed to `useState` instead of a value; React calls it only on the first render, like a cloakroom that issues your ticket once and then only checks it. So the store is created exactly once: the provider renders once per request on the server, and may re-render several times on the client when stateful Client Components sit above it or it holds other mutable state ✅[^rdx-next]. Any component that creates, provides, reads or writes the store needs to be a Client Component, because accessing the store requires React context ✅[^rdx-next].
3. **Where the provider sits.** Anywhere above where the store is used: in a layout when all routes under that layout need the store, or in one route when only that route does ✅[^rdx-next].
4. **Initial data from the server.** The data is a prop on `StoreProvider`, set with a slice action inside the lazy initializer: it calls `makeStore()`, dispatches `initializeCount(count)` on the new store and returns it ✅[^rdx-next]. Where the data comes from on the server is the guide's RTK Query rule: data fetching on the server should use `fetch` from async RSCs ✅[^rdx-next]. So an async Server Component fetches, and the prop carries the result into the client store.
5. **Per-route data in a layout store.** With client-side navigation through `next/navigation`, only the route component re-renders, so a store provided in the layout is preserved across route changes and route-specific data in it has to be reset ✅[^rdx-next]. The guide's `ProductName` Client Component reads the store with `useAppStore()` and dispatches `initializeProduct(product)` behind `const initialized = useRef(false)`, so the store is initialized once per route change ✅[^rdx-next]. Data that is genuinely global, such as the current user, a theme preference or a shopping cart, does not need the reset ✅[^rdx-next].
6. **RTK Query stays in Client Components.** The guide recommends RTK Query for data fetching on the client only ✅[^rdx-next]. RSCs cannot use hooks or context ✅[^rdx-next], so RTK Query's hooks run below `StoreProvider`. Receiving server-fetched data in RTK Query through Server Components is, in the guide's note, a future capability that will require changes to both React and RTK Query ✅[^rdx-next].
7. **Two invalidation systems, side by side.**
   - *RTK Query:* a tag is a label attached to cached data, read after a mutation to decide whether the mutation affects that data ✅[^rtkq-refetch]. A query's `providesTags` determines which tags are attached to its cached data, and a mutation's `invalidatesTags` makes the matching cached data either refetched or removed from the cache ✅[^rtkq-refetch]; it refetches when there is an active subscription ✅[^rtkq-refetch].
   - *Next.js:* a Server Function is an asynchronous function that runs on the server and is called from the client through a network request ✅[^next-mutating]. It cannot be defined in a Client Component, but a Client Component can import it from a file with `"use server"` at the top ✅[^next-mutating]. Within it, `revalidatePath` or `revalidateTag` revalidates the Next.js cache and shows the updated data; `refresh()` refreshes the client router but does not revalidate tagged data, which takes `updateTag` or `revalidateTag` ✅[^next-mutating].
   - *The link between them is the app's own code:* the Redux guide's Caching section says that after a mutation you should also call `revalidatePath` or `revalidateTag` as appropriate ✅[^rdx-next].
8. **The Pages Router page.** RTK Query's SSR page supports Next.js through rehydration with `next-redux-wrapper`: in `getStaticProps` or `getServerSideProps`, dispatch each query's `initiate` action, wait with `await Promise.all(dispatch(api.util.getRunningQueriesThunk()))`, and configure `extractRehydrationInfo` in `createApi` ✅[^rtkq-ssr]. The Redux guide names `next-redux-wrapper` with `getServerSideProps` as the Pages Router's way of setting up Redux ✅[^rdx-next], so this workflow belongs to the Pages Router, and step 6 holds for the App Router.

## Worked example
Run date 2026-12-19; `run-code-harness.mjs` ran `probe-03` in a container with `--network none` (recorded in the harness JSON `runtimes.reactlibs1.sandbox`, kernel `6.18.58.1-microsoft-standard-WSL2`; `next.config.js` sets `turbopack: { root: '/' }`; see References `[^probe-03]`). One recorded run of RTK Query run headlessly in Node.js against a loopback posts API, next to a Next.js Server Component `/posts` page that renders the same posts and a "new post" form that runs a Server Function, using `@reduxjs/toolkit` 2.16.0, `next` 16.5.2 (`next build` then `next start`), `react` 19.3.1, and Node.js v24.22.1 ✅[^probe-03].

Input:
- A posts API on loopback (`127.0.0.1:4100`, in `probe-03.js`) holding posts with IDs 1, 2 and 3 (the RTK Query page's example gives IDs 1, 2 and 3 ✅[^rtkq-refetch]; the probe names them `post 1`, `post 2` and `post 3`).
- The page's API slice: `getPosts` with `providesTags` giving `{ type: 'Post', id }` per post plus `'Post'`, and `editPost` with `invalidatesTags: ['Post']` ✅[^rtkq-refetch], in a store built with `configureStore`. In `probe-03.js`, no React component renders, so the script subscribes with `rtk.endpoints.getPosts.initiate()` (its slice is named `rtk`, reducer path `api`); in the RTK Query page's scenario, a component subscribes with `useGetPostsQuery()` ✅[^rtkq-refetch].
- `app/posts/page.js`, a Server Component that fetches the same API and renders `Posts: {posts.length}` and one `<li>` per post; `next build` prerendered it as static (`○`) ✅[^probe-03].
- `app/actions.js`, the Server Function behind the page's form:
  ```js
  'use server'
  import { revalidatePath } from 'next/cache'
  import { redirect } from 'next/navigation'
  export async function createPost() {
    await fetch('http://127.0.0.1:4100/post', { method: 'POST', body: JSON.stringify({ name: 'new post' }) })
    revalidatePath('/posts')
    redirect('/posts')
    console.log('after redirect')
  }
  ```

| # | Event | Observed | Cache involved |
|---|---|---|---|
| 1 | Subscribe to `getPosts`; no cached data exists yet | 1 request to `/posts`, which returned posts 1, 2 and 3 ✅[^probe-03] | RTK Query |
| 2 | `getPosts` stores the data | Tags provided for `getPosts(undefined)`: `{"type":"Post","id":1}`, `{"type":"Post","id":2}`, `{"type":"Post","id":3}` and `{"type":"Post"}` ✅[^probe-03]. The page's scenario lists the three tags with an id ✅[^rtkq-refetch]; the fourth comes from the `'Post'` that its example's `providesTags` also returns ✅[^rtkq-refetch] | RTK Query |
| 3 | `editPost({ id: 1, name: 'post 1 (edited)' })` completes while the subscription is active | One more request to `/posts`; RTK Query's cache then held `post 1 (edited)`, with the same four tags provided again ✅[^probe-03]. In between, per the page, the `'Post'` tag is registered as invalidated and the previously provided `'Post'` tags are removed ✅[^rtkq-refetch] | RTK Query |
| 4 | `GET /posts` from `next start` | Still 3 posts, post 1 named `post 1`: RTK Query's invalidation did not reach the page Next.js had prerendered ✅[^probe-03] | Next.js |
| 5 | The form is posted to `createPost`, as a form without JavaScript does | Status 303 with `location: /posts`; the next `GET /posts` showed 4 posts and `post 1 (edited)`; the `next start` log had no `after redirect` ✅[^probe-03]. That fits the order the Next.js docs give: `redirect` throws a framework-handled control-flow exception, and no code after it runs, so `revalidatePath` goes before it ✅[^next-mutating] | Next.js |
| 6 | The guide's "Mutations" check, in a browser: perform a mutation, navigate away from the route and back ✅[^rdx-next] | Expected by the guide: the data on the original route is updated ✅[^rdx-next]. Observed: below | Both |

On these versions, steps 3 and 4 show the two caches apart (with RTK Query running in a separate Node.js process, not inside the Next.js app): tag invalidation refreshed only RTK Query's cache, and the prerendered page changed only after step 5 (which had no control run omitting `revalidatePath`) ✅[^probe-03]. Step 5 calls `revalidatePath`, one of the calls the Redux guide says you should make after a mutation, alongside `revalidateTag` (How it works step 7) ✅[^rdx-next].

Step 6 ran in a second probe, `probe-24` on 2026-12-19, with the React hooks themselves: `@reduxjs/toolkit` 2.16.0 with react-redux 9.3.1, next 16.5.2 (`next build`, `next start`), react 19.3.1, in Chromium headless shell 161.0.8219.4 driven by Playwright 1.66.1, Node.js 24.22.1, no network ✅[^probe-24]. The root layout renders the guide's `'use client'` `StoreProvider` (`useState(makeStore)` and react-redux's `Provider`) and `<Link>`s to `/posts` and `/about`. `/posts` shows the Server Component's list, a Client Component's list from `useGetPostsQuery()` with the same slice, a button that calls `editPost` through `useEditPostMutation()`, and the form with `createPost` above. After each mutation the browser goes to `/about` and back to `/posts` with `<Link>`. Output, trimmed:

```text
--- first load: Server Component: 3 posts, post 1 'post 1'; RTK Query: 3 posts, post 1 'post 1' (browser GETs 1)
--- editPost: Server Component: 3 posts, post 1 'post 1'; RTK Query: 3 posts, post 1 'post 1 (edited)' (browser GETs +1)
--- away and back: Server Component: 3 posts, post 1 'post 1'; RTK Query: 3 posts, post 1 'post 1 (edited)' (browser GETs +0)
--- Server Function createPost: Server Component: 4 posts, post 1 'post 1 (edited)'; RTK Query: 3 posts, post 1 'post 1 (edited)', URL /posts (browser GETs +0)
--- away and back: Server Component: 4 posts, post 1 'post 1 (edited)'; RTK Query: 3 posts, post 1 'post 1 (edited)' (browser GETs +0)
--- next start log has "after redirect": false
```

| Mutation | Server Component's list, after it and after away and back | RTK Query's list, after it and after away and back |
|---|---|---|
| `editPost`, RTK Query tags only | Still post 1 `post 1`, both times ✅[^probe-24] | `post 1 (edited)` after one request, and the same after away and back, with no request ✅[^probe-24] |
| `createPost`, `revalidatePath('/posts')` then `redirect('/posts')` | 4 posts, post 1 `post 1 (edited)`, both times ✅[^probe-24] | Still 3 posts, both times, with no request ✅[^probe-24] |

So in a browser the guide's check passed for each list only after the call that refreshes it: RTK Query's tags for the hook's list, `revalidatePath` for the Server Component's list. With the hook called without options, opening the route again sent no request: the list came from RTK Query's cache ✅[^probe-24].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Misconception: "one module-level Redux store is fine on the server" | In the App Router it is shared across requests, and the store could be contaminated with data from other requests ✅[^rdx-next] | It holds only in an SPA, which does not execute on the server ✅[^rdx-next]. The general mechanism is in `react/state-management/stores-with-server-components.md` |
| Misconception: "RTK Query replaces data fetching in Server Components" | The guide recommends RTK Query on the client only ✅[^rdx-next] | A Redux Toolkit maintainer's reasons: there is no context in RSC, so the hooks won't work; RSC and SSR have a single render run, so you would only render "loading" states; and there is no good way to carry the data from RSC through SSR into the browser without a lot of injection code ✅[^gh-4251] |
| Misconception: "RTK Query's tag invalidation also revalidates the Next.js cache" | RTK Query's invalidation decides which of its own cached data is refetched or removed ✅[^rtkq-refetch] | The two caches have separate calls (How it works step 7); `refresh()` on its own does not revalidate tagged data either ✅[^next-mutating] |
| A logged-in app whose routes render different data per user | The guide says such routes need the route cache disabled with `export const dynamic = 'force-dynamic'` ✅[^rdx-next] | The guide counts "four separate caches" in the App Router and names the route cache as the most likely to cause issues ✅[^rdx-next]. How route segment configs such as `dynamic` change under Cache Components: `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` |
| Seeding RTK Query's cache from Server Component props, for example with `apiSlice.util.upsertQueryData('getPosts', undefined, initialPosts)` in a Client Component | A maintainer answered that such a manual approach can probably work but requires quite a lot of work ✅[^gh-4251] | React doesn't allow a library to inject anything into the stream, so everything would need to be passed in props manually ✅[^gh-4251] |
| Waiting for a supported way to seed RTK Query | A maintainer's tracking issue opened on 2026-11-01 says there is no supported way to seed the RTK Query cache with data fetched on the server, and that `extractRehydrationInfo` copies raw state, so hydrated entries never run `onCacheEntryAdded` ✅[^gh-5489] | It plans a versioned `api.util.dehydrate()` / `api.util.hydrate()` pair for 2.17, and reviving `PrefetchEndpoints` and `HydrateEndpoints` for RSC prefetching in a later 2.x ✅[^gh-5489]. These are plans in an open issue, not released features |
| Errors about `createContext` in an RSC environment (2023) | The maintainers pointed to React-Redux 8.1.2, which "has fixes to avoid errors in an RSC environment" ✅[^gh-3508] | Their advice then included rendering `<Provider>` in a Client Component ✅[^gh-3508] |
| Pages Router SSR with RTK Query: timers and old static pages | Once the render is sent and the store is removed from memory, you may call `store.dispatch(api.util.resetApiState())` so no rogue timers are left running ✅[^rtkq-ssr]. With Static Site Generation (SSG) you may set `refetchOnMountOrArgChange` to a value such as `900` seconds to avoid stale data ✅[^rtkq-ssr] | Both are tips of the Pages Router workflow (How it works step 8), not App Router guidance |
| RTK Query data not refetched after `await someMutation()` followed by `router.push(...)` | ⚖️ open conflict. A user on the App Router reported on 2024-02-10 that queries the mutation's `invalidatesTags` should refetch did not, and navigating back showed old data ✅[^gh-4181] | A contributor could not reproduce it and asked the reporter to make sure the page uses no static generation, pointing at Next.js caching on the page ✅[^gh-4181]. The issue was closed as not planned on 2025-05-06 with no version stated and no finding ✅[^gh-4181]; both sides are Rank 6 and no Rank 1 page settles it |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `StoreProvider` in a layout | One store for every route that uses that layout ✅[^rdx-next] | Route-specific data has to be reset on every route change (How it works step 5) ✅[^rdx-next] |
| `StoreProvider` in one route | Fits when only that route uses the store ✅[^rdx-next] | The guide names none |
| Server data from an async Server Component, passed as a prop | The guide's recommendation for data fetching on the server ✅[^rdx-next] | The data reaches the store only through an action you dispatch in the lazy initializer or on a route's first render (How it works steps 4 and 5) |
| RTK Query in Client Components | The guide's recommendation for data fetching on the client ✅[^rdx-next] | No supported way yet to fill its cache from server-fetched data, per the 2026-11-01 tracking issue ✅[^gh-5489] |

How much of the state belongs in Redux at all is a separate trade-off, in the "Less store" row of `react/state-management/stores-with-server-components.md`.

## Takeaways
- Fetch server data in async Server Components and pass it to `StoreProvider` or a route's Client Component as props; use RTK Query hooks only in Client Components. [rule-candidate]
- After a mutation that changes data Next.js rendered, invalidate the RTK Query tags and also call `revalidatePath` or `revalidateTag` in a Server Function, before any `redirect`. [rule-candidate]
- In a store provided in a layout, initialize per-route data on the route component's first render behind a `useRef` flag. [rule-candidate]
- Do not follow RTK Query's `next-redux-wrapper` workflow in an App Router app: it is the Pages Router workflow.
- Treat RTK Query's `dehydrate()` / `hydrate()` as planned until a release ships it.

## Verification status
- Verified: 81 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/data-fetching/rtk-query-with-app-router-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- [Redux Toolkit Setup with Next.js](https://redux.js.org/usage/nextjs) — Redux docs, 2026. Rank 1. Backs: `makeStore`, `StoreProvider`, Client Components, initial data, per-route state, caching advice, RTK Query on the client only, the Mutations check (Summary, Problem, How it works 1–8, Worked example, Edge cases, Trade-offs). [^rdx-next]
- [Server Side Rendering (RTK Query)](https://redux-toolkit.js.org/rtk-query/usage/server-side-rendering) — Redux Toolkit docs, living. Rank 1. Backs: the Pages Router workflow and its tips (Problem, How it works 8, Edge cases). [^rtkq-ssr]
- [Automated Re-fetching (RTK Query)](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: tags, `providesTags`, `invalidatesTags`, the `getPosts` / `editPost` scenario (Summary, Problem, How it works 7, Worked example, Edge cases). [^rtkq-refetch]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Vercel (Next.js docs, v16.5.2), 2026. Rank 1. Backs: Server Functions, `revalidatePath`, `revalidateTag`, `refresh`, `updateTag`, `redirect` order (Summary, How it works 7, Worked example, Edge cases). [^next-mutating]
- [`research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-03.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-03.js) — the `probe-03` block of `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/doc.md` (updated from `worked-react-claude` so `expect=` checks versions, static route mark, `getPosts` GET count and IDs, provided tags before and after `editPost`, and `location /posts`), as `run-code-harness.mjs` extracted and ran it (run date 2026-12-19, external to `harness.json`): verify, one run in the image `kb-probe-reactlibs1:1.0.0` (`@reduxjs/toolkit` 2.16.0, next 16.5.2, `next.config.js` sets `turbopack: { root: '/' }`, react 19.3.1, Node.js v24.22.1; `--network none` recorded in `runtimes.reactlibs1.sandbox`). It serves posts 1 to 3 on loopback, builds and starts a Next.js page that renders them, then runs the RTK Query page's `getPosts` / `editPost` slice in Node.js against the same API (printing returned post IDs after `getPosts`, provided tags before and after `editPost`, and `post 1`'s name after `editPost`), re-fetches `/posts`, posts its form to the Server Function, re-fetches `/posts`, checks the `next start` log for `after redirect`, and prints a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-03]
- [`research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-24.js`](../../../research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-24.js) — the `probe-24` block of `research/judge-leftovers-2026-12-19/browser-round-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-reactbrowser1:1.0.0` (`@reduxjs/toolkit` 2.16.0, react-redux 9.3.1, next 16.5.2 with Turbopack, react 19.3.1, Playwright 1.66.1 with Chromium headless shell 161.0.8219.4, Node.js 24.22.1, no network). It serves posts 1 to 3 on loopback, builds and starts the app, and in Chromium runs each mutation, then navigates away and back, printing both lists and the browser's API requests after each step, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/browser-round-claude/verdicts/round-2.harness.json`. Backs: Worked example, step 6. [^probe-24]
- [Next.js App Router / React Server Components (RSCs) and RTK Query, discussion #4251](https://github.com/reduxjs/redux-toolkit/discussions/4251) — reduxjs/redux-toolkit, maintainer answer, 2024. Rank 6. Backs: Edge cases. [^gh-4251]
- [RTK Query and Next 13 app dir / React Server components: status and discussion, issue #3508](https://github.com/reduxjs/redux-toolkit/issues/3508) — reduxjs/redux-toolkit, maintainers, 2023. Rank 6. Backs: Edge cases. [^gh-3508]
- [NextJS app router navigation preventing refetch with RTK Query, issue #4181](https://github.com/reduxjs/redux-toolkit/issues/4181) — reduxjs/redux-toolkit, 2024. Rank 6. Backs: Edge cases. [^gh-4181]
- [Tracking: RTKQ seeding, hydration and persistence, issue #5489](https://github.com/reduxjs/redux-toolkit/issues/5489) — reduxjs/redux-toolkit, maintainer, 2026. Rank 6. Backs: Edge cases, Trade-offs. [^gh-5489]

## Related
- `react/state-management/stores-with-server-components.md` — the one-store-per-request rule for any client store, and how much state belongs in a store.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — the same two-cache question for TanStack Query, SWR and Apollo Client.
- `react/data-fetching/libraries-compared.md` — RTK Query's defaults, tag matching and `'LIST'` IDs.
- `react/data-fetching/client-cache-model.md` — how a client server-state cache works.
- `nextjs/data-and-caching/revalidation.md` — `revalidatePath`, `revalidateTag`, `updateTag` and `refresh` in depth.
- `nextjs/data-and-caching/caching-layers.md` — Next.js's own caches.
