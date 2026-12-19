# Judge input: T-rvf4k6 judge: knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md (commit aa5a49e0)

This file holds an excerpt of 1 doc(s) of the knowledge base, showing all lines added or changed by commit `aa5a49e0` (plus surrounding context lines where needed to interpret a changed block), under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] A client cache next to the Next.js App Router: which layer owns what
Doc D1: `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md` · type: concept · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router", "harness probe 2026-12-19: @tanstack/react-query 5.108.9 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)"] · last-verified: 2026-12-16 · last-updated: 2026-12-19

## [D1] Mental model
…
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

## [D1] Worked example
One recorded run of a `posts` page built like the artifact above, with the guide's default `staleTime` of `60 * 1000` ms ✅[^D1-tq-ssr], in the harness probe `probe-02` on 2026-12-19: next 16.5.2 (Turbopack, `next build` then `next start`), react 19.3.1, `@tanstack/react-query` and `@tanstack/query-core` 5.108.9, Node.js 24.22.1 on Linux, no network ✅[^probe-02].

Input:
- `app/posts/page.js`: the artifact as JavaScript (`new QueryClient()`, `await queryClient.query({ queryKey: ['posts'], queryFn: getPosts })`, `<HydrationBoundary state={dehydrate(queryClient)}>`, `Nr of posts: {posts.length}`), plus a form whose Server Function `addPost` adds a post and calls `revalidatePath('/posts')`.
- `app/posts/posts.js`, with `'use client'`: `useQuery({ queryKey: ['posts'], queryFn: getPosts })`, one `<li>` per post.
- `app/providers.js`, with `'use client'`: the guide's `getQueryClient()` and `QueryClientProvider`, `staleTime: 60 * 1000`.
- A posts API on loopback with 10 posts; `getPosts` fetches it.

No browser runs in the harness. After the server steps, the probe's own Node.js process stands in for the browser: `@tanstack/query-core` in client mode (`environmentManager.setIsServer(() => false)`), `client.mount()`, then `hydrate()` with the dehydrated state read from the RSC payload inlined in the page's HTML, and a subscribed `QueryObserver`, the class `useQuery` passes to `useBaseQuery` in 5.108.9, as the source line the probe prints shows ✅[^probe-02]. The clock (`Date.now`) is moved 90 s ahead, and `focusManager.setFocused(true)` stands for the window refocus.

| Step | Event | Observed |
|---|---|---|
| 1 | `next build` prerenders `/posts` (`○ (Static)`); `GET /posts` | `Nr of posts: 10` and 10 `<li>`, and the API had served 1 request, the prerender's: the count and the list came from the same fetch ✅[^probe-02] |
| 2 | The client cache is hydrated (`["posts"]`, 10 posts, status `success`) and the observer subscribes | 10 posts, `isStale false`, no API request: fresh for 60 s (How it works step 4) ✅[^probe-02] |
| 3 | A post is added to the API, the clock moves 90 s ahead, and `focusManager` reports a refocus; a window refocus refetches a stale query by default ✅[^D1-tq-defaults] | The client cache refetched (1 request) and held 11 posts, while `GET /posts` still showed `Nr of posts: 10`: out of sync (How it works step 7) ✅[^probe-02] |
| 4 | A mutation adds a post, and its `onSuccess` only calls `invalidateQueries({ queryKey: ['posts'] })` | Client cache 12 posts, `GET /posts` still `Nr of posts: 10` ✅[^probe-02] |
| 5 | The form posts to the Server Function, as a form without JavaScript does; the function calls `revalidatePath('/posts')`, as in the Next.js docs' example ✅[^D1-next-mutating] | `POST` 200; the next `GET /posts` showed `Nr of posts: 13` and 13 `<li>` ✅[^probe-02] |

On these versions the run matched the guide's statement that the server-rendered count ends up out of sync once the client refetches ✅[^D1-tq-ssr][^probe-02], and only the Server Function with `revalidatePath` changed what the server rendered ✅[^probe-02]. Not run: a browser, so no DOM, no React re-render of the list, no real `visibilitychange` event and no `useMutation`; steps 2 to 4 ran the cache logic of `@tanstack/query-core` in Node.js. The simpler repair is the guide's rule of thumb: do not render the query result in the Server Component at all, and show the count from the Client Component.

## References

### D1: `react/data-fetching/client-cache-with-nextjs-app-router.md`
- [`research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-02.js`](../../../research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-02.js) — the `probe-02` block of `research/judge-leftovers-2026-12-19/worked-react-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-reactlibs1:1.0.0` (next 16.5.2 with Turbopack, react 19.3.1, `@tanstack/react-query` and `@tanstack/query-core` 5.108.9, Node.js 24.22.1, no network). It builds and starts the posts page against a loopback API, then stands in for the browser with `@tanstack/query-core` in client mode, and prints the count Next.js serves and the client cache's posts after each step, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/worked-react-claude/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-02]
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: a stale query refetches on window refocus (Worked example). [^D1-tq-defaults]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: Server Components as loaders, client per request, hydration, streaming, data ownership, Server Actions, the experimental package (Summary, How it works, Worked example, Edge cases, Trade-offs). [^D1-tq-ssr]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs (v16.5.2, last updated 2026-10-14), living. Rank 1. Backs: `refresh`, `revalidatePath`, `revalidateTag`, single roundtrip, one Server Function at a time (Summary, How it works 8, Worked example, Edge cases). [^D1-next-mutating]
