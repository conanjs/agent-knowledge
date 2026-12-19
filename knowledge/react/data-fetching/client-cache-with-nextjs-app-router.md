---
schema: knowledge-doc/v1
type: concept
topic: react/data-fetching
status: verified
applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router", "harness probe 2026-12-19: @tanstack/react-query 5.108.9 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)", "harness probe 2026-12-19 in a browser: the same versions in Chromium headless shell 161.0.8219.4 with Playwright 1.66.1 (image kb-probe-reactbrowser1:1.0.0)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
derived-from: [react/data-fetching/data-fetching-libraries-deep-dive.md]
tags: [react, nextjs, app-router, server-components, hydration, prefetch, streaming, tanstack-query, swr, apollo-client, invalidation, revalidation]
ranked-sources: true
---

# A client cache next to the Next.js App Router: which layer owns what

## Summary
**TL;DR:** With React Query in the App Router, a Server Component prefetches into a per-component or per-request `QueryClient` (How it works, step 2) and hands the data to the browser's cache (step 3); React Query has no way to revalidate a Server Component, so data rendered in both a Server Component and a Client Component goes out of sync once the client refetches ✅[^tq-ssr]. A mutation affecting data rendered on both sides therefore touches two layers. For the library's client cache, see How it works, step 8, and the invalidation APIs listed in `react/data-fetching/libraries-compared.md` (Invalidation after a mutation). What Next.js rendered on the server is handled the Next.js way: its docs show `refresh()` in a Server Action to refresh the client router (it does not revalidate tagged data) and `revalidatePath` or `revalidateTag` in a Server Function to revalidate cached data ✅[^next-mutating].
**Use this when:** you add TanStack Query, SWR or Apollo Client to an App Router app, decide whether a Server Component or a Client Component should render a piece of data, see old data after a mutation or after navigating back, or review where a `QueryClient` is created on the server.
**Not this doc:** the setup steps for TanStack Query → `react/data-fetching/prefetch-and-hydrate-tanstack-query.md`; the client cache on its own → `react/data-fetching/client-cache-model.md`; Next.js's own Data Cache, Full Route Cache and Router Cache → `nextjs/data-and-caching/`.

## Problem
A page in the App Router can show the same server data through two paths. A Server Component renders it on the server; a Client Component reads it from a library cache in the browser and keeps refetching it. Nothing ties the two together: Apollo's Next.js integration states that queries made during the server-side rendering (SSR) of Client Components can update in the browser as the cache changes, for example after a mutation, while queries made in React Server Components (RSC) are not updated in the browser, and for that the full page would need to rerender ✅[^apollo-nextjs-readme]. A team that invalidates only the client cache after a mutation sees a list that is current beside a count that is old.

A second problem sits on the server: a library client created once per process would be shared by every request it serves.

## Mental model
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

## How it works
Four actors take part:
- **The Server Component** — its job: start or finish fetches before the application renders, via the library's prefetch call.
- **The library client on the server** — its job: hold the prefetched data for one request, via a new client object.
- **The Client Component** — its job: render the data and keep it current, via the library's hooks, first during SSR and then in the browser.
- **Next.js** — its job: render and stream the route and keep its own server-side and router caches, changed via its own revalidation functions.

1. **Where each component runs.** Server Components run only on the server, but Client Components can run in both places, because they also render during the initial server-rendering pass ✅[^tq-ssr]. With the `app` directory, that SSR run of Client Components executes after the React Server Components have been rendered ✅[^apollo-nextjs-readme]. TanStack Query's guide tells readers to think of Server Components as "just" another framework loader ✅[^tq-ssr].
2. **A client per request on the server.** TanStack Query's `getQueryClient()` always makes a new `QueryClient` on the server; in the browser it makes one only if none exists, so a client is not re-made when React suspends during the initial render ✅[^tq-ssr]. Apollo's `registerApolloClient(makeClient)` gives all Server Components of one request a shared client so they do not make duplicate requests ✅[^apollo-nextjs-readme]. SWR's `preload(key, fetcher)` in a Server Component returns a request-scoped `CacheData` object ✅[^swr-nextjs].
3. **Prefetch on the server, hydrate in the browser.** "Hydrate" means filling the browser cache from data the server already fetched, the way a new notebook is started from a photocopy.
   - *TanStack Query:* a Server Component creates a `QueryClient`, prefetches, and passes `dehydrate(queryClient)` to `HydrationBoundary`, a Client Component where hydration happens; with Server Components a `HydrationBoundary` is needed in every route ✅[^tq-ssr].
   - *SWR:* the recommended approach starts fetches with `preload` and passes them to the client tree through the `cacheData` option of `<SWRConfig>`; SWR renders first with the server-loaded result, writes it to the client cache during hydration and skips the duplicate first client request, and later revalidations use the client-side fetcher ✅[^swr-nextjs].
   - *Apollo Client:* `ApolloNextAppProvider` gives every Client Component the same Apollo Client instance ✅[^apollo-nextjs-readme]. `PreloadQuery` fetches a query in a Server Component and moves the result into the Client Component cache; a Client Component that repeats the query with `useSuspenseQuery` or `useQuery` waits for that request instead of sending its own ✅[^apollo-nextjs-readme].
4. **Fresh on arrival.** With SSR the TanStack Query guide sets a default `staleTime` above 0 (`60 * 1000` in its example) so the client does not refetch immediately after hydration ✅[^tq-ssr].
5. **Streaming.** The App Router streams any part of the application that is ready to the browser along `<Suspense>` boundary lines, and a `loading.tsx` file creates such a boundary behind the scenes ✅[^tq-ssr].
   - Awaited prefetches work with this, even with `useQuery`, because the suspending happens when the Server Component awaits the prefetch ✅[^tq-ssr].
   - Since React Query v5.40.0 pending queries can be dehydrated and sent to the client, so prefetches need not be awaited; this is turned on with a `shouldDehydrateQuery` that also accepts `query.state.status === 'pending'`, and it works because React can serialize Promises over the wire when they are passed down to Client Components ✅[^tq-ssr].
   - With SWR's `preload` and `cacheData`, only the UI boundaries that consume the data, such as the nearest Suspense boundary or Next.js layout, are blocked during streaming SSR ✅[^swr-nextjs].
6. **Parallel prefetches.** Prefetching in `layout.tsx` and in parallel routes lets Next.js fetch them in parallel, which flattens a server-side waterfall ✅[^tq-ssr].
7. **Who owns the data afterwards.** React Query has no idea how to revalidate the Server Component: if the query refetches on the client after `staleTime`, the Client Component rerenders and the server-rendered part ends up out of sync ✅[^tq-ssr]. The guide's rule is to treat Server Components as a place to prefetch data, nothing more; it is fine for Server Components to own some data and Client Components other data, as long as the two do not get out of sync ✅[^tq-ssr].
8. **A mutation has two sides.**
   - *The library's client cache:* invalidate or update it with the library's own API (`react/data-fetching/libraries-compared.md` lists them). TanStack Query's guide calls Server Actions a good fit for mutations with `useMutation`, while it does not recommend them for fetching in a `queryFn` ✅[^tq-ssr].
   - *What Next.js rendered:* in Next.js 16.5 a Server Function can call `refresh` from `next/cache`, which refreshes the client router so the user interface (UI) reflects the latest state; `refresh()` does not revalidate tagged data ✅[^next-mutating]. Calling `revalidatePath` or `revalidateTag` in the Server Function revalidates the Next.js cache and shows the updated data ✅[^next-mutating]. When an action is invoked, Next.js can return both the updated UI and new data in a single server roundtrip ✅[^next-mutating].
   - A client-side refetch does not rerender Server Component output (step 7), and the Next.js calls are not described as touching a library's browser cache. In a browser run, though, a Server Function with `revalidatePath` called from the page itself also updated the client list, with no request from the browser: the refreshed page carried the new data to its `HydrationBoundary` (Worked example, step 5) ✅[^probe-23].

## Worked example
Run date 2026-12-19; `run-code-harness.mjs` ran `probe-23` in a container with `--network none` (recorded in the harness JSON `runtimes.reactbrowser1.sandbox`, kernel `6.18.58.1-microsoft-standard-WSL2`; `next.config.js` sets `turbopack: { root: '/' }`; see References `[^probe-23]`). One recorded run of a `posts` page built like the artifact above, with the guide's default `staleTime` of `60 * 1000` ms ✅[^tq-ssr], using `next` 16.5.2 (`next build` then `next start`), `react` 19.3.1, `@tanstack/react-query` and `@tanstack/query-core` 5.108.9, Chromium headless shell 161.0.8219.4 driven by Playwright 1.66.1, and Node.js v24.22.1 ✅[^probe-23].

Input:
- `app/posts/page.js`: the artifact as JavaScript (`new QueryClient()`, `await queryClient.query({ queryKey: ['posts'], queryFn: getPosts })`, `<HydrationBoundary state={dehydrate(queryClient)}>`, `Nr of posts: {posts.length}`), plus a form whose Server Function `addPost` adds a post and calls `revalidatePath('/posts')`.
- `app/posts/posts.js`, with `'use client'`: `useQuery({ queryKey: ['posts'], queryFn: getPosts })`, one `<li>` per post, and a button whose `useMutation` adds a post and, in `onSuccess`, only calls `queryClient.invalidateQueries({ queryKey: ['posts'] })`.
- `app/providers.js`, with `'use client'`: the guide's `getQueryClient()` and `QueryClientProvider`, `staleTime: 60 * 1000`.
- A posts API on loopback with 10 posts, which allows cross-origin requests; `getPosts` fetches it on the server and in the browser.

Two stand-ins in step 3. An init script moves `Date.now` in the page 90 s ahead for that step only, so the query is stale without a 60 s wait. And bringing another tab to the front and back fired no `visibilitychange` event in this headless browser, so the probe dispatched one on `document`, bubbling as the browser's own event does. Output, trimmed:

```text
--- first load: server 'Nr of posts: 10', client list 10 <li>; API GETs: 1 at build, 0 from the browser
--- refocus 90 s later (bringToFront of another tab and back: visibilitychange events none; then the probe dispatched a visibilitychange event on document, bubbling as the browser's own does): server 'Nr of posts: 10', client list 11 <li>; browser GETs +1
--- useMutation + invalidateQueries: server 'Nr of posts: 10', client list 12 <li>; browser GETs +1
--- Server Function addPost with revalidatePath: server 'Nr of posts: 13', client list 13 <li>; API GETs +1 from the server, +0 from the browser; API has 13 posts
```

| Step | Event | Observed in the page |
|---|---|---|
| 1 | `next build` prerenders `/posts` (`○ (Static)`); the browser opens it | `Nr of posts: 10` and 10 `<li>`; the API had served 1 request, the prerender's: the count and the list came from the same fetch ✅[^probe-23] |
| 2 | The client cache is hydrated and `useQuery` renders the list | No request from the browser with `staleTime: 60 * 1000` configured (the 60 s boundary itself was not tested; How it works step 4) ✅[^probe-23] |
| 3 | A post is added to the API, `Date.now` moves 90 s ahead, and a `visibilitychange` event arrives; a window refocus refetches a stale query by default ✅[^tq-defaults] | One request from the browser; the list showed 11 posts while the server-rendered `<div>` above it still said `Nr of posts: 10`: out of sync on one screen (How it works step 7) ✅[^probe-23] |
| 4 | The button's `useMutation` adds a post, and its `onSuccess` only calls `invalidateQueries({ queryKey: ['posts'] })` | One more request: the list showed 12, `Nr of posts: 10` ✅[^probe-23] |
| 5 | The form's Server Function adds a post and calls `revalidatePath('/posts')`, as in the Next.js docs' example ✅[^next-mutating] | `Nr of posts: 13`, and the list also showed 13 with no request from the browser: the 13 posts came with the refreshed page, whose `HydrationBoundary` state is where the page carries them ✅[^probe-23] |

On these versions the run matched the guide's statement that the server-rendered count ends up out of sync once the client refetches ✅[^tq-ssr][^probe-23], and, among the steps run, only the Server Function with `revalidatePath` changed what the server rendered; on this page it also brought the client list up to date ✅[^probe-23]. An earlier run of the same app without a browser, `probe-02`, stood in for it with `@tanstack/query-core` in Node.js (`hydrate()` and a `QueryObserver`, the class `useQuery` passes to `useBaseQuery` in 5.108.9) and got the same counts in steps 1 to 4 and the same server count in step 5 ✅[^probe-02]. Not run: a real tab switch (the probe dispatched the `visibilitychange` event) and a real 60 s wait. The simpler repair is the guide's rule of thumb: do not render the query result in the Server Component at all, and show the count from the Client Component.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A `QueryClient` created at module level on the server | In a 2025 discussion a TanStack Query maintainer answered that a client created outside the component on the server is one client shared between requests, not a new one per request ✅[^tq-disc-9314] | The reporter, on Next.js 15, saw server prefetch results cached across instances of the app, with some queries stale and others current ✅[^tq-disc-9314]. The guide scopes a shared client per request with React's `cache()`, "so we don't leak data between requests" ✅[^tq-ssr] |
| A mutation invalidates the client cache, then the user navigates back | The same reporter saw that the client-side invalidation did not affect the server-rendered hydration when navigating back ✅[^tq-disc-9314] | The server prefetch and the Next.js caches are a separate layer |
| Old data after back or forward navigation (Next.js as of August 2023) | A Next.js maintainer wrote that the client-side cache used for back and forward navigation is purged only by `router.refresh()`, `revalidatePath` or `revalidateTag` ✅[^next-disc-54075] | A browser `fetch()` to a Route Handler does not affect the Router Cache, so `router.refresh()` must be called; a Server Action can add the item and call `revalidatePath` or `revalidateTag` in a single round trip ✅[^next-disc-54075] |
| Apollo `PreloadQuery` passes data that a Next.js cache kept too long | It updates data that is already in the Client Component cache, so the README tells you to make sure the data passed from Server Components is not outdated ✅[^apollo-nextjs-readme] | The preloaded result looks like a current network request to the Client Component; the README names the Next.js fetch cache as one such layer ✅[^apollo-nextjs-readme] |
| `staleTime: Infinity` to stop the drift | Server and Client Components stay in sync because React Query never revalidates, which the guide says is "probably not what you want" if you use React Query at all ✅[^tq-ssr] | No refetch means no difference between the two layers |
| `useQuery` instead of `useSuspenseQuery` for a streamed pending query | The promise is still picked up, but Next.js does not suspend, so the component renders pending and its content is not server-rendered ✅[^tq-ssr] | Only a suspending hook makes the server wait for the data |
| The persist adapter together with streamed pending queries | Promises can end up in storage unless the persister is configured to persist only successful queries (`defaultShouldDehydrateQuery`) ✅[^tq-ssr] | Pending queries are dehydrated too |
| A Server Action used as a `queryFn` | Queries can be left stuck in a pending state, or the action never runs ✅[^tq-ssr] | From the client, Server Actions run serially ✅[^tq-ssr]; the Next.js docs say the client dispatches and awaits Server Functions one at a time ✅[^next-mutating] |
| SWR hooks imported in a Server Component | Not available: `useSWR`, `useSWRInfinite` and `useSWRMutation` cannot be imported there, while `SWRConfig`, `preload` and the key-serialization APIs can ✅[^swr-nextjs] | Hooks run in Client Components |
| RTK Query with the App Router | Covered in `react/data-fetching/rtk-query-with-nextjs-app-router.md`: the RTK Query pages this doc rests on give no App Router guidance | That doc follows Redux's own App Router guide; the store-per-request rule is in `react/state-management/stores-with-server-components.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A new `QueryClient` in each Server Component that prefetches (the recommended approach ✅[^tq-ssr]) | Each `dehydrate` serializes only that component's queries | A client object per component |
| One `QueryClient` per request through React's `cache()` | Reachable from any code a Server Component calls, including utility functions ✅[^tq-ssr] | Every `dehydrate(getQueryClient())` serializes the whole client, including queries already serialized; Next.js already deduplicates `fetch()` requests, so it pays off mainly when the `queryFn` uses something else ✅[^tq-ssr] |
| Prefetch in Server Components | Flattens request waterfalls on the initial page load and on later navigations ✅[^tq-ssr] | A prefetch and a `HydrationBoundary` to write per route |
| `@tanstack/react-query-next-experimental` (no prefetch, `useSuspenseQuery` only) | No manual prefetching, and results still stream ✅[^tq-ssr] | Experimental; flattens waterfalls only on the initial page load, and page navigations get the deep waterfall back ✅[^tq-ssr] |
| React Query together with Server Components | The guide says the pairing makes most sense when an existing React Query app moves to Server Components without rewriting all its data fetching, or when React Query covers a use case the framework does not ✅[^tq-ssr] | Two layers to keep in sync (How it works step 7) |
| The framework's own data fetching only, no client cache library | The guide suggests starting this way in a new Server Components app and adding React Query only when needed, which "might be never" ✅[^tq-ssr] | The maintainer lists what you then build yourself or go without: an infinite list whose later pages load on the client, an app that must work offline, data refreshed without user action ✅[^tkdodo-not-need] |
| SWR `preload` with `cacheData` | Fetching starts as early as possible on the server, without awaiting in the layout ✅[^swr-nextjs] | `cacheData` is experimental and needs SWR 2.5.0-beta.1 or later ✅[^swr-nextjs] |

## Takeaways
- Give each piece of server data one owner: either a Server Component renders it, or a client cache does. Use Server Components only to prefetch what the client cache owns. [rule-candidate]
- Create the library client inside the Server Component or per request, never at module level in code the server imports. [rule-candidate]
- After a mutation, update both layers: the library's cache with its own invalidation API, and Next.js's output with `refresh`, `revalidatePath` or `revalidateTag` in a Server Function. [rule-candidate]
- Set a default `staleTime` above 0 when you hydrate from the server.
- Before adding a client cache to a new App Router app, name the behaviour that needs it (later pages loaded on the client, offline use, refreshing without user action).

## Verification status
- Verified: 64 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/data-fetching/data-fetching-libraries-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- [`research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-02.js`](../../../research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-02.js) — the `probe-02` block of `research/judge-leftovers-2026-12-19/worked-react-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it (run date 2026-12-19, external to `round-1.harness.json`): verify, one run in the image `kb-probe-reactlibs1:1.0.0` (next 16.5.2, `next.config.js` sets `turbopack: { root: '/' }`, react 19.3.1, `@tanstack/react-query` and `@tanstack/query-core` 5.108.9, Node.js v24.22.1; run by the harness without network, though that older `round-1.harness.json` has no `sandbox` field). It builds and starts the posts page against a loopback API, then stands in for the browser with `@tanstack/query-core` in client mode, and prints the count Next.js serves in step 1 and steps 3 to 5 and the client cache's posts in steps 2 to 4, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/worked-react-claude/verdicts/round-1.harness.json`. Backs: Worked example (the earlier run, without a browser). [^probe-02]
- [`research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-23.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-23.js) — the `probe-23` block of `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/doc.md` (same app and browser steps as `browser-round-claude`, with `expect=` expanded to check versions, static route mark, `visibilitychange` before dispatch, and API/browser GET counts), as `run-code-harness.mjs` extracted and ran it (run date 2026-12-19, external to `harness.json`): verify, one run in the image `kb-probe-reactbrowser1:1.0.0` (next 16.5.2, `next.config.js` sets `turbopack: { root: '/' }`, react 19.3.1, `@tanstack/react-query` and `@tanstack/query-core` 5.108.9, Playwright 1.66.1 with Chromium headless shell 161.0.8219.4, Node.js v24.22.1; `--network none` recorded in `runtimes.reactbrowser1.sandbox`). It builds and starts the posts page against a loopback API, opens it in Chromium, and prints the count Next.js rendered, the number of list items and the API requests after each step, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/verdicts/round-1.harness.json`. Backs: How it works 8, Worked example. [^probe-23]
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: a stale query refetches on window refocus (Worked example). [^tq-defaults]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: Server Components as loaders, client per request, hydration, streaming, data ownership, Server Actions, the experimental package (Summary, How it works, Worked example, Edge cases, Trade-offs). [^tq-ssr]
- [Usage with Next.js](https://swr.vercel.app/docs/with-nextjs) — SWR docs, living (`cacheData` needs 2.5.0-beta.1). Rank 1. Backs: `preload`, `cacheData`, hydration, streaming, Server Component imports (How it works 2, 3, 5; Edge cases; Trade-offs). [^swr-nextjs]
- [Apollo Client support for the Next.js App Router (README)](https://github.com/apollographql/apollo-client-integrations/blob/%40apollo/client-integration-nextjs%400.14.5/packages/nextjs/README.md) — Apollo GraphQL, `@apollo/client-integration-nextjs` 0.14.5. Rank 1. Backs: RSC and SSR separation, `registerApolloClient`, `ApolloNextAppProvider`, `PreloadQuery` and its caveat (Problem, How it works 1–3, Edge cases). [^apollo-nextjs-readme]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs (v16.5.2, last updated 2026-10-14), living. Rank 1. Backs: `refresh`, `revalidatePath`, `revalidateTag`, single roundtrip, one Server Function at a time (Summary, How it works 8, Worked example, Edge cases). [^next-mutating]
- [You Might Not Need React Query](https://tkdodo.eu/blog/you-might-not-need-react-query) — Dominik Dorfmeister, 2023. Rank 6. Backs: Trade-offs. [^tkdodo-not-need]
- [Doubts about queryClient scoping and server/client caching in Next.js App Router [skill issue] · Discussion #9314](https://github.com/TanStack/query/discussions/9314) — TanStack Query GitHub discussion, 2025 (maintainer answers). Rank 6. Backs: Edge cases. [^tq-disc-9314]
- [Deep Dive: Caching and Revalidating, discussion #54075](https://github.com/vercel/next.js/discussions/54075) — Next.js GitHub discussion, 2023 (Next.js 13.4 era). Rank 6. Backs: Edge cases. [^next-disc-54075]

## Related
- `react/data-fetching/prefetch-and-hydrate-tanstack-query.md` — the setup steps.
- `react/data-fetching/libraries-compared.md` — each library's invalidation API and stated rules.
- `nextjs/data-and-caching/` — Next.js's own Data Cache, Full Route Cache and Router Cache.
- `react/state-management/stores-with-server-components.md` — the same one-per-request rule for client stores.
- `javascript/best-practices/browser-component-frameworks.md` — `'use client'` on leaf components (`JB-F9`).
