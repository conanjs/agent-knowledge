# Judge input: T-rvf4k6 judge: knowledge/react/data-fetching/rtk-query-with-nextjs-app-router.md (commit aa5a49e0)

This file holds an excerpt of 1 doc(s) of the knowledge base, showing all lines added or changed by commit `aa5a49e0` (plus surrounding context lines where needed to interpret a changed block), under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Redux Toolkit and RTK Query in a Next.js App Router app: what runs where
Doc D1: `knowledge/react/data-fetching/rtk-query-with-nextjs-app-router.md` · type: concept · status: verified · applies-to: ["Redux Toolkit 2.x with RTK Query (docs read 2026-12-16; Redux 'Setup with Next.js' guide last updated 2026-11-14)", "Next.js 16.5 App Router (docs at v16.5.2)", "harness probe 2026-12-19: @reduxjs/toolkit 2.16.0 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)"] · last-verified: 2026-12-16 · last-updated: 2026-12-19

## [D1] Worked example
One recorded run of a `/posts` screen whose list comes from RTK Query, next to a Next.js page that renders the same posts and a "new post" form that runs a Server Function, in the harness probe `probe-03` on 2026-12-19: `@reduxjs/toolkit` 2.16.0, next 16.5.2 (Turbopack, `next build` then `next start`), react 19.3.1, Node.js 24.22.1 on Linux, no network ✅[^probe-03].

Input:
- A posts API on loopback holding posts 1, 2 and 3, the RTK Query page's own example values ✅[^D1-rtkq-refetch].
- The page's API slice: `getPosts` with `providesTags` giving `{ type: 'Post', id }` per post plus `'Post'`, and `editPost` with `invalidatesTags: ['Post']` ✅[^D1-rtkq-refetch], in a store built with `configureStore`. The probe renders no React component, so it subscribes with `api.endpoints.getPosts.initiate()` where the page's component calls `useGetPostsQuery()` ✅[^D1-rtkq-refetch].
- `app/posts/page.js`, a Server Component that fetches the same API and renders `Posts: {posts.length}` and one `<li>` per post; `next build` prerendered it as static (`○`).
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
| 2 | `getPosts` stores the data | Tags provided for `getPosts(undefined)`: `{"type":"Post","id":1}`, `{"type":"Post","id":2}`, `{"type":"Post","id":3}` and `{"type":"Post"}` ✅[^probe-03]. The page's scenario lists the three tags with an id ✅[^D1-rtkq-refetch]; the fourth comes from the `'Post'` that its example's `providesTags` also returns ✅[^D1-rtkq-refetch] | RTK Query |
| 3 | `editPost({ id: 1, name: 'post 1 (edited)' })` completes while the subscription is active | One more request to `/posts`; RTK Query's cache then held `post 1 (edited)`, with the same four tags provided again ✅[^probe-03]. In between, per the page, the `'Post'` tag is registered as invalidated and the previously provided `'Post'` tags are removed ✅[^D1-rtkq-refetch] | RTK Query |
| 4 | `GET /posts` from `next start` | Still 3 posts, post 1 named `post 1`: RTK Query's invalidation did not reach the page Next.js had prerendered ✅[^probe-03] | Next.js |
| 5 | The form is posted to `createPost`, as a form without JavaScript does | Status 303 with `location: /posts`; the next `GET /posts` showed 4 posts and `post 1 (edited)`; the `next start` log had no `after redirect` ✅[^probe-03]. That fits the order the Next.js docs give: `redirect` throws a framework-handled control-flow exception, and no code after it runs, so `revalidatePath` goes before it ✅[^D1-next-mutating] | Next.js |
| 6 | Not run, since it needs a browser: the guide's "Mutations" check, perform a mutation, navigate away from the route and back ✅[^D1-rdx-next] | Expected: the data on the original route is updated ✅[^D1-rdx-next] | Both |

On these versions, steps 3 and 4 show the two caches apart: tag invalidation refreshed only RTK Query's cache, and the prerendered page changed only after step 5, the call the Redux guide asks for after a mutation (How it works step 7) ✅[^probe-03].

## References

### D1: `react/data-fetching/rtk-query-with-nextjs-app-router.md`
- [Redux Toolkit Setup with Next.js](https://redux.js.org/usage/nextjs) — Redux docs, 2026. Rank 1. Backs: `makeStore`, `StoreProvider`, Client Components, initial data, per-route state, caching advice, RTK Query on the client only, the Mutations check (Summary, Problem, How it works 1–8, Worked example, Edge cases, Trade-offs). [^D1-rdx-next]
- [Automated Re-fetching (RTK Query)](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: tags, `providesTags`, `invalidatesTags`, the `getPosts` / `editPost` scenario (Summary, Problem, How it works 7, Worked example, Edge cases). [^D1-rtkq-refetch]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Vercel (Next.js docs, v16.5.2), 2026. Rank 1. Backs: Server Functions, `revalidatePath`, `revalidateTag`, `refresh`, `updateTag`, `redirect` order (Summary, How it works 7, Worked example, Edge cases). [^D1-next-mutating]
- [`research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-03.js`](../../../research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-03.js) — the `probe-03` block of `research/judge-leftovers-2026-12-19/worked-react-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-reactlibs1:1.0.0` (`@reduxjs/toolkit` 2.16.0, next 16.5.2 with Turbopack, react 19.3.1, Node.js 24.22.1, no network). It serves posts 1 to 3 on loopback, runs the RTK Query page's `getPosts` / `editPost` slice against them, builds and starts a Next.js page that renders the same posts, posts its form to the Server Function, and prints the requests, tags and posts seen after each step, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/worked-react-claude/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-03]
