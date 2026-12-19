# Research plan: Redux Toolkit and RTK Query in the Next.js App Router

- Requested: 2026-12-16 by V (tracker item T-33hcp5, gaps of the `react/` topic).
- Versions on 2026-12-16: `@reduxjs/toolkit` 2.16.0, `react-redux` 9.3.1, Next.js 16.5.2, React 19.3.1.
- Status: awaiting V's approval.

## Question
How do Redux Toolkit and RTK Query fit the Next.js App Router: a store per request (`makeStore`, a `StoreProvider` Client Component that creates the store once), why no global store, initial data from Server Components, where RTK Query fits next to fetching in Server Components, how RTK Query's caching and tag invalidation (`providesTags` / `invalidatesTags`) relate to the Next.js server caches, and what RTK Query's docs say about server rendering and prefetching?

The gap this run fills: `react/data-fetching/index.md` lists "RTK Query with the App Router" as not covered, and `libraries-compared.md` and `client-cache-with-nextjs-app-router.md` both state that the saved RTK Query pages gave no App Router guidance (only the Pages Router workflow with `next-redux-wrapper`).

## Sub-questions per profile
This run uses two profiles only (V asked for a small run): `ground-truth` and `pitfall`. No `taxonomy` worker and no `practitioner` worker; step 2 is skipped, and the terms below are taken from what `knowledge/` already uses, for the workers to confirm against the Rank 1 pages.

- **ground-truth** (official docs and source of Redux, Redux Toolkit, RTK Query, Next.js). Must find, with exact quotes:
  1. The current Redux "Setup with Next.js" guide for the App Router: `makeStore`, the `StoreProvider` Client Component, and how it creates the store once. Confirm whether the guide today holds the store in a `useRef` or in a `useState` lazy initializer (the request says ref; `stores-with-server-components.md` quotes a lazy initializer), and quote the page as it is now.
  2. Why no global store on the server, and the rules the guide states about Server Components and the store (MUST / SHOULD wording kept).
  3. How initial data from a Server Component reaches the store (props on `StoreProvider`, dispatch at creation), and the guide's statements about per-route state, layouts, and any Next.js caching advice it gives (for example route cache or dynamic rendering for per-user pages).
  4. Whether any RTK Query page addresses the App Router or React Server Components: the Server Side Rendering page (`extractRehydrationInfo`, `getRunningQueriesThunk`, `next-redux-wrapper`), prefetching (`usePrefetch`, `api.util.prefetch`), and whether RTK Query hooks can run in Server Components. If the docs say nothing about the App Router, record that as a fact with the page's scope.
  5. RTK Query's caching and tag invalidation: what `providesTags` / `invalidatesTags` act on (the Redux store's cache entries: refetch or remove), stated by the Automated Re-fetching page.
  6. The Next.js side only as far as needed to contrast: what `revalidateTag` / `revalidatePath` / `refresh` act on and where they may be called (Server Functions, Route Handlers), so the doc can say the two tag systems are separate. Facts already in `nextjs/data-and-caching/` are linked, not repeated.
- **pitfall** (GitHub issues and discussions of `reduxjs/redux-toolkit` and `reduxjs/react-redux`, maintainer answers, and Rank 1 pages that refute). Must find, for each misconception, the false belief as people state it, the refutation with its source, and the harm of acting on it:
  1. "One module-level Redux store is fine on the server": data from one request seen by another; hydration mismatch.
  2. "RTK Query replaces fetching in Server Components": RTK Query hooks need a Client Component and the store from context; what maintainers recommend for Server Component data.
  3. "RTK Query's tag invalidation also revalidates the Next.js cache": invalidation refetches or drops entries in the Redux store only; the Next.js caches change only through Next.js's own calls.
  Also: reported App Router problems with RTK Query (store shared across requests, `'use client'` boundaries, stale data after a mutation that Server Components also render, prefetch on the server without `next-redux-wrapper`), each with the maintainer's answer and the version it was reported on.

## Terms (checked against `knowledge/`)
`makeStore`, `StoreProvider`, store per request, Client Component, Server Component, React Server Components (RSC), API slice (`createApi`), endpoint, tag (`tagTypes`, `providesTags`, `invalidatesTags`), subscription, `extractRehydrationInfo`, `next-redux-wrapper`, Server Function, `revalidateTag`, `revalidatePath`, `refresh`, Next.js Client Cache (router cache). These match `react/data-fetching/libraries-compared.md`, `react/state-management/stores-with-server-components.md` and `nextjs/data-and-caching/caching-layers.md`.

## Out of scope
- The client server-state cache model in general, and RTK Query's defaults, refetch triggers, tag matching rules, `'LIST'` IDs and optimistic updates: in `react/data-fetching/client-cache-model.md` and `react/data-fetching/libraries-compared.md`. Link them.
- The one-store-per-request rule for client stores in general, and Zustand: in `react/state-management/stores-with-server-components.md`. The new doc covers only what is specific to Redux Toolkit and RTK Query, and links there for the rule.
- Which layer owns server data with a client cache, prefetch and hydration with TanStack Query, SWR and Apollo: `react/data-fetching/client-cache-with-nextjs-app-router.md`, `react/data-fetching/prefetch-and-hydrate-tanstack-query.md`.
- Next.js's own caches, revalidation and Server Functions: `nextjs/data-and-caching/` (`caching-layers.md`, `revalidation.md`, `server-functions.md`). Link them.
- The Pages Router workflow beyond one contrast sentence, `next-redux-wrapper` setup steps, RTK Query code generation, infinite queries, React Native.

## Doc
- Path: `RUN/doc.md`, a `deep-dive/v1`.
- `topic: react/data-fetching` (the folder exists).
- `MODE: full-verified`. `CAP: 4` sources per profile.
- Related (step 1): `react/data-fetching/client-cache-with-nextjs-app-router.md`, `react/data-fetching/libraries-compared.md`, `react/data-fetching/client-cache-model.md`, `react/state-management/stores-with-server-components.md`, `nextjs/data-and-caching/caching-layers.md`, `nextjs/data-and-caching/revalidation.md`.

## Seeds (workers confirm each)
- ground-truth:
  - https://redux.js.org/usage/nextjs
  - https://redux-toolkit.js.org/rtk-query/usage/server-side-rendering
  - https://redux-toolkit.js.org/rtk-query/usage/automated-refetching
  - https://redux-toolkit.js.org/rtk-query/overview
  - Candidates if the cap allows one swap: https://redux-toolkit.js.org/rtk-query/usage/prefetching (prefetch), https://nextjs.org/docs/app/getting-started/mutating-data (what `revalidateTag` / `revalidatePath` / `refresh` act on). The overview is the weakest seed, since `libraries-compared.md` already cites it.
- pitfall: issues or discussions in https://github.com/reduxjs/redux-toolkit about the App Router (no fixed URL; the worker searches), and one Rank 1 refuting page where a misconception needs it.
- Rate limits: other sessions fetch at the same time; workers back off on a rate limit and do not retry hard.

## Token estimate
- 2 workers × about 135k = about 270k.
- Orchestrator (plan, reading passages, writing, scripts): about 120k.
- Judge: a doc of about 60 claims × about 2,600 tokens = about 156k per round.
- One round: about 550k. Worst case with 2 patch rounds (3 judge rounds): about 860k.
