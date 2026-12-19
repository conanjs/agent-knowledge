---
schema: knowledge-doc/v1
type: how-to
topic: react/data-fetching
status: verified
applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, @tanstack/react-query 5.108.7, Node.js 24.22.1 on Windows 11, headless Edge (Chromium 159)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
derived-from: [react/data-fetching/data-fetching-libraries-deep-dive.md]
tags: [react, nextjs, app-router, tanstack-query, react-query, prefetch, hydration, dehydrate, hydration-boundary, server-components, streaming]
ranked-sources: true
---

# Prefetch in a Server Component and hydrate with TanStack Query in the App Router

## Summary
**TL;DR:** Put a `QueryClientProvider` in a `'use client'` providers file, prefetch in the Server Component of the route with its own `QueryClient`, and pass `dehydrate(queryClient)` to a `HydrationBoundary` around the Client Component that calls `useQuery` with the same key ✅[^tq-ssr]. Since React Query v5.40.0 the prefetch need not be awaited: pending queries can be dehydrated and streamed, and the Client Component reads them with `useSuspenseQuery` ✅[^tq-ssr].
**Use this when:** an App Router page should arrive with its query data already in the browser cache, you move a Pages Router page that used `getStaticProps` or `getServerSideProps` with React Query to the `app` directory, or a hydrated page refetches right after load.
**Not this doc:** why the two layers drift apart and how a mutation refreshes both → `react/data-fetching/client-cache-with-nextjs-app-router.md`; what `staleTime` and query keys do → `react/data-fetching/client-cache-model.md`; the same job in SWR or Apollo Client → `react/data-fetching/libraries-compared.md`.

## Goal & prerequisites
**End state:** the `/posts` route fetches its `['posts']` query on the server, and the `Posts` Client Component has the data on its first render without a client request. In the lab run this held once the page rendered per request (step 3) ✅[^lab].

Terms used below. *Prefetch*: run a query before the component that needs it renders, like setting the table before the guests sit down. *Dehydrate*: turn the server client's cache into plain data that can be passed as a prop. *Hydrate*: load that data into the browser's cache; in this recipe the `HydrationBoundary` component does it.

You need:
- A Next.js app that uses the App Router, and `@tanstack/react-query` v5; v5.40.0 or later for step 6 ✅[^tq-ssr].
- A function that fetches the data (`getPosts` in the guide; its body is not shown there).
- For async Server Components: if you get a type error with TypeScript lower than 5.1.3 and `@types/react` lower than 18.2.8, the guide recommends updating both to the latest versions, or, as a temporary workaround, adding `{/* @ts-expect-error Server Component */}` where the component is used inside another ✅[^tq-ssr].

The steps follow the guide's Advanced Server Rendering page; the code is the guide's, condensed and lightly rearranged (comments shortened, the dehydrated state held in a variable). The guide's snippets call a `noop` helper in `.catch(noop)` without showing where it comes from. In 5.108.7 it is exported by `@tanstack/react-query`: the lab run imported `noop` from there, `environmentManager` and `queryClient.query` exist as well, and the code of steps 1 to 4 type-checked and built ✅[^lab].

## Steps
1. **Create the providers file.** It needs `'use client'` because `QueryClientProvider` relies on `useContext` ✅[^tq-ssr]. `getQueryClient()` always makes a new client on the server and reuses one client in the browser, and the default `staleTime` is above 0 so the client does not refetch immediately ✅[^tq-ssr]:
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
2. **Wrap the root layout.** In `app/layout.tsx`, import `Providers` and render `<Providers>{children}</Providers>` inside `<body>` ✅[^tq-ssr].
3. **Prefetch in the route's Server Component.** Create a `QueryClient` inside the component, await the query, and pass the dehydrated state to `HydrationBoundary`, which is a Client Component, so hydration happens there ✅[^tq-ssr]:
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
   The prefetch runs when the page renders, so the page has to render per request for the prefetch to run per request; otherwise it runs at build time. In the lab run (next 16.5.2, `@tanstack/react-query` 5.108.7) the page exactly as above was prerendered at build time (`○ /posts` in the route table of `next build`): the prefetch ran during `next build`, failed because the lab's data source was the app's own Route Handler, which is not running during the build, and `.catch(noop)` hid the failure, so the build output showed no error, the HTML carried a pending query and the browser fetched the data once after load ✅[^lab]. With one line added before the prefetch the route was listed as dynamic (`ƒ`) and the HTML contained the data ✅[^lab]:
   ```tsx
   import { connection } from 'next/server'
   // first statement of PostsPage()
   await connection()
   ```
   Swallowing the prefetch error hides this case: check the route table of `next build` and the page's HTML. Not run: a data source that is reachable during the build.
4. **Read the query in a Client Component with the same key.** The `useQuery` can sit in `Posts` or in any deeper child; the data is available immediately either way ✅[^tq-ssr]:
   ```tsx
   // app/posts/posts.tsx
   'use client'
   import { useQuery } from '@tanstack/react-query'

   export default function Posts() {
     const { data } = useQuery({ queryKey: ['posts'], queryFn: () => getPosts() })
     // ...
   }
   ```
5. **Repeat step 3 for every route that prefetches.** With Server Components a `HydrationBoundary` is needed in each route, and it is fine to use it in several places and to create and dehydrate several `QueryClient`s ✅[^tq-ssr]. To avoid a server-side waterfall between a page and a nested Server Component, prefetch in `layout.tsx` or in a parallel route, which Next.js fetches in parallel ✅[^tq-ssr].
6. **Optional: stream without awaiting (v5.40.0 or later).** Move `getQueryClient()` out of `app/providers.tsx` into its own file, because the Server Component and the client provider both use it, and tell the client to dehydrate pending queries too ✅[^tq-ssr]:
   ```ts
   // app/get-query-client.ts — inside makeQueryClient()'s defaultOptions
   dehydrate: {
     shouldDehydrateQuery: (query) =>
       defaultShouldDehydrateQuery(query) || query.state.status === 'pending',
     shouldRedactErrors: () => false,   // Next.js detects dynamic pages through its server errors
   },
   ```
   In the page, call `getQueryClient()`, start the query with `void queryClient.query({ … }).catch(noop)` without `await` (the function no longer needs to be `async`), and keep the `HydrationBoundary` ✅[^tq-ssr]. In `Posts`, call `useSuspenseQuery({ queryKey: ['posts'], queryFn: getPosts })` to use the Promise that was created on the server ✅[^tq-ssr].

## Verify
The guide gives no command and no printed output. It does state three behaviours you can observe in the browser's developer tools. The last column is what this knowledge base's lab run of 2026-12-16 observed under `next start` on next 16.5.2 (Turbopack), react 19.3.1 and `@tanstack/react-query` 5.108.7, with curl and headless Edge (Chromium 159); the lab page prints the query's status and data, and its data source counts its calls ✅[^lab]. The lab results are observations on these versions, not general rules. Not run in the lab: step 6, and the checks of rows 2 to 4.

| Check | Expected result | Observed in the lab run |
|---|---|---|
| Load `/posts` and watch the Network panel | No request for the posts right after load: the default `staleTime` above 0 exists to avoid refetching immediately on the client ✅[^tq-ssr] | Page rendered per request (step 3 with `await connection()`), `staleTime` 60 s: the HTML from curl contained `status=success data=counter-value-2`; one page load in the browser called the data source 1 time (the server prefetch) and the browser sent 0 requests for the data ✅[^lab]. Page as the guide writes it, prerendered at build time: the HTML contained `status=pending data=NO-DATA` and the browser sent 1 request for the data ✅[^lab] |
| Add a second `useQuery` in `Posts` with a key the server did not prefetch (the guide uses `['posts-comments']`) | That query does not start fetching until it is on the client; mixing both patterns is fine ✅[^tq-ssr] | Not run |
| Remove the prefetch from `app/posts/page.tsx` | `useQuery` fetches the data on the client instead ✅[^tq-ssr] | Not run |
| Step 6 only: swap `useSuspenseQuery` for `useQuery` | The component renders in the pending status and its content is not server-rendered ✅[^tq-ssr] | Not run |
| Lab's own check: give the `useQuery` `staleTime: 0` on a page rendered per request, and load it | A refetch right after load (first Troubleshooting row) | One page load called the data source 2 times: the server prefetch, then 1 `fetch` from the browser; this lab route prefetched with `prefetchQuery` instead of `query` ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| The query refetches right after the page loads; in the lab run with `staleTime: 0` one page load called the data source 2 times (the server prefetch and 1 browser request), against 1 call and 0 browser requests with the 60 s default ✅[^lab] | `staleTime` is 0, so the hydrated data is stale at once | Set a default `staleTime` above 0 in `makeQueryClient()` (step 1) ✅[^tq-ssr] |
| The HTML shows the query as pending and the browser fetches the data after load, although the page prefetches | The page was prerendered at build time, so the prefetch ran during `next build`; there it failed and `.catch(noop)` swallowed the error. Observed in the lab run, whose data source was not reachable during the build ✅[^lab] | Make the page render per request, so that the prefetch runs per request: the lab used `await connection()` (step 3) ✅[^lab]. A swallowed prefetch error does not show up in the build output, so check the route table of `next build` (`○` is prerendered, `ƒ` is rendered on demand) |
| The browser `QueryClient` is lost during the first render | It was created with `useState` and no Suspense boundary sits between it and code that may suspend, so React throws the client away ✅[^tq-ssr] | Keep the module-level `browserQueryClient` variable of step 1 ✅[^tq-ssr] |
| A type error on an async Server Component | With TypeScript lower than 5.1.3 and `@types/react` lower than 18.2.8 ✅[^tq-ssr] | Update both, or as a temporary workaround add `{/* @ts-expect-error Server Component */}` where the component is used ✅[^tq-ssr] |
| Queries stuck in a pending state, or a Server Action that never runs | A Next.js Server Action is used to fetch data in a `queryFn`; called from the client, Server Actions run serially ✅[^tq-ssr] | Fetch from an API route or an RPC (remote procedure call) layer such as tRPC; keep Server Actions for `useMutation` ✅[^tq-ssr] |
| `Only plain objects, and a few built-ins, can be passed to Server Actions...` | A Server Action reference was passed to `queryFn` instead of being called ✅[^tq-ssr] | Same fix as the row above |
| A value rendered by the Server Component disagrees with the list in the Client Component | The page renders the result of `queryClient.query` on the server, and React Query cannot revalidate a Server Component ✅[^tq-ssr] | Render the data only in Client Components; treat the Server Component as a place to prefetch ✅[^tq-ssr] |
| Nested Server Components fetch one after another | The page awaits its query before rendering the nested component: a server-side waterfall ✅[^tq-ssr] | Prefetch in `layout.tsx` or a parallel route (step 5) ✅[^tq-ssr] |
| With step 6 and the persist adapter, promises are saved to storage | Pending queries are dehydrated ✅[^tq-ssr] | In `PersistQueryClientProvider`, set `persistOptions={{ persister, dehydrateOptions: { shouldDehydrateQuery: defaultShouldDehydrateQuery } }}` so only successful queries persist ✅[^tq-ssr] |
| Non-JSON values such as Temporal objects arrive in a different format | The data crosses the server-to-client boundary | If you serialize non-JSON query results on the server, set `dehydrate.serializeData` and `hydrate.deserializeData` under `defaultOptions` in `makeQueryClient()`, using a transformer that supports those types. For streaming, also serialize the server `queryFn` result, as in `getPosts().then(serialize)` ✅[^tq-ssr] |
| Server prefetch results that look cached across requests, with some queries stale and others current (one report, Next.js 15) ✅[^tq-disc-9314] | The server `QueryClient` was created at module level: a maintainer answered in a 2025 discussion that such a client is shared between requests ✅[^tq-disc-9314] | Create it inside the Server Component (step 3), as the docs' example does ✅[^tq-disc-9314] |

## Takeaways
- Create the server `QueryClient` inside the Server Component; keep one browser client in a module-level variable of the providers file. [rule-candidate]
- Use the same `queryKey` on the server and in the Client Component: the key is what connects the prefetched data to `useQuery`.
- Set a default `staleTime` above 0 whenever you hydrate. [rule-candidate]
- Await the prefetch for content that must be in the first HTML; start it without `await` and read it with `useSuspenseQuery` for content that may stream in.

## Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/data-fetching/data-fetching-libraries-deep-dive.md` — the deep dive this doc was distilled from; not the source of any fact.
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run B; raw output in `out/B-curl-html.txt`, `out/B-browser-calls.txt` and `out/A-next-build.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, `@tanstack/react-query` 5.108.7, Node.js 24.22.1 on Windows 11, `next start`, curl and headless Edge (Chromium 159). It showed that the page of step 3 as written was prerendered at build time with a failed, swallowed prefetch, and gave the HTML content and the data-source call counts with `await connection()`, with the 60 s default `staleTime` and with `staleTime: 0`. Step 6 and the Verify rows 2 to 4 were not run. [^lab]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: every step, the Verify checks and the Troubleshooting rows except the last. [^tq-ssr]
- [Doubts about queryClient scoping and server/client caching in Next.js App Router [skill issue] · Discussion #9314](https://github.com/TanStack/query/discussions/9314) — TanStack Query GitHub discussion, 2025 (maintainer answers). Rank 6. Backs: Troubleshooting, a module-level server client. [^tq-disc-9314]

## Related
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — which layer owns the data after hydration, and mutations.
- `react/data-fetching/client-cache-model.md` — `staleTime`, keys and refetch triggers.
- `nextjs/data-and-caching/` — Next.js's own caches, which sit under the server prefetch.
- `javascript/best-practices/browser-component-frameworks.md` — `'use client'` on leaf components (`JB-F9`).
