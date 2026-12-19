# Judge input: Re-judge of commit 37d3e97f (Antigravity), rtk-query-with-nextjs-app-router.md: every claim the commit added or changed in the Worked example, plus the claims that cite the rerun probe-03 (HEAD 37d3e97f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Redux Toolkit and RTK Query in a Next.js App Router app: what runs where
Doc D1: `knowledge/react/data-fetching/rtk-query-with-nextjs-app-router.md` · type: concept · status: verified · applies-to: ["Redux Toolkit 2.x with RTK Query (docs read 2026-12-16; Redux 'Setup with Next.js' guide last updated 2026-11-14)", "Next.js 16.5 App Router (docs at v16.5.2)", "harness probe 2026-12-19: @reduxjs/toolkit 2.16.0 with next 16.5.2 and react 19.3.1 (image kb-probe-reactlibs1:1.0.0)", "harness probe 2026-12-19 in a browser: @reduxjs/toolkit 2.16.0 with react-redux 9.3.1, next 16.5.2 and react 19.3.1 in Chromium headless shell 161.0.8219.4 with Playwright 1.66.1 (image kb-probe-reactbrowser1:1.0.0)"]

## [D1] Worked example
Run date 2026-12-19; `run-code-harness.mjs` ran `probe-03` in a container with `--network none` (recorded in the harness JSON `runtimes.reactlibs1.sandbox`, kernel `6.18.58.1-microsoft-standard-WSL2`; `next.config.js` sets `turbopack: { root: '/' }`; see References `[^probe-03]`). One recorded run of RTK Query run headlessly in Node.js against a loopback posts API, next to a Next.js Server Component `/posts` page that renders the same posts and a "new post" form that runs a Server Function, using `@reduxjs/toolkit` 2.16.0, `next` 16.5.2 (`next build` then `next start`), `react` 19.3.1, and Node.js v24.22.1 ✅[^probe-03].

Input:
- A posts API on loopback (`127.0.0.1:4100`, in `probe-03.js`) holding posts with IDs 1, 2 and 3 (the RTK Query page's example gives IDs 1, 2 and 3 ✅[^D1-rtkq-refetch]; the probe names them `post 1`, `post 2` and `post 3`).
- The page's API slice: `getPosts` with `providesTags` giving `{ type: 'Post', id }` per post plus `'Post'`, and `editPost` with `invalidatesTags: ['Post']` ✅[^D1-rtkq-refetch], in a store built with `configureStore`. In `probe-03.js`, no React component renders, so the script subscribes with `rtk.endpoints.getPosts.initiate()` (its slice is named `rtk`, reducer path `api`); in the RTK Query page's scenario, a component subscribes with `useGetPostsQuery()` ✅[^D1-rtkq-refetch].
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
| 2 | `getPosts` stores the data | Tags provided for `getPosts(undefined)`: `{"type":"Post","id":1}`, `{"type":"Post","id":2}`, `{"type":"Post","id":3}` and `{"type":"Post"}` ✅[^probe-03]. The page's scenario lists the three tags with an id ✅[^D1-rtkq-refetch]; the fourth comes from the `'Post'` that its example's `providesTags` also returns ✅[^D1-rtkq-refetch] | RTK Query |
| 3 | `editPost({ id: 1, name: 'post 1 (edited)' })` completes while the subscription is active | One more request to `/posts`; RTK Query's cache then held `post 1 (edited)`, with the same four tags provided again ✅[^probe-03]. In between, per the page, the `'Post'` tag is registered as invalidated and the previously provided `'Post'` tags are removed ✅[^D1-rtkq-refetch] | RTK Query |
| 4 | `GET /posts` from `next start` | Still 3 posts, post 1 named `post 1`: RTK Query's invalidation did not reach the page Next.js had prerendered ✅[^probe-03] | Next.js |
| 5 | The form is posted to `createPost`, as a form without JavaScript does | Status 303 with `location: /posts`; the next `GET /posts` showed 4 posts and `post 1 (edited)`; the `next start` log had no `after redirect` ✅[^probe-03]. That fits the order the Next.js docs give: `redirect` throws a framework-handled control-flow exception, and no code after it runs, so `revalidatePath` goes before it ✅[^D1-next-mutating] | Next.js |
| 6 | The guide's "Mutations" check, in a browser: perform a mutation, navigate away from the route and back ✅[^D1-rdx-next] | Expected by the guide: the data on the original route is updated ✅[^D1-rdx-next]. Observed: below | Both |

On these versions, steps 3 and 4 show the two caches apart (with RTK Query running in a separate Node.js process, not inside the Next.js app): tag invalidation refreshed only RTK Query's cache, and the prerendered page changed only after step 5 (which had no control run omitting `revalidatePath`) ✅[^probe-03]. Step 5 calls `revalidatePath`, one of the calls the Redux guide says you should make after a mutation, alongside `revalidateTag` (How it works step 7) ✅[^D1-rdx-next].

## References

### D1: `react/data-fetching/rtk-query-with-nextjs-app-router.md`
- [Redux Toolkit Setup with Next.js](https://redux.js.org/usage/nextjs) — Redux docs, 2026. Rank 1. Backs: `makeStore`, `StoreProvider`, Client Components, initial data, per-route state, caching advice, RTK Query on the client only, the Mutations check (Summary, Problem, How it works 1–8, Worked example, Edge cases, Trade-offs). [^D1-rdx-next]
- [Automated Re-fetching (RTK Query)](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: tags, `providesTags`, `invalidatesTags`, the `getPosts` / `editPost` scenario (Summary, Problem, How it works 7, Worked example, Edge cases). [^D1-rtkq-refetch]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Vercel (Next.js docs, v16.5.2), 2026. Rank 1. Backs: Server Functions, `revalidatePath`, `revalidateTag`, `refresh`, `updateTag`, `redirect` order (Summary, How it works 7, Worked example, Edge cases). [^D1-next-mutating]
- [`research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-03.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-03.js) — the `probe-03` block of `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/doc.md` (updated from `worked-react-claude` so `expect=` checks versions, static route mark, `getPosts` GET count and IDs, provided tags before and after `editPost`, and `location /posts`), as `run-code-harness.mjs` extracted and ran it (run date 2026-12-19, external to `harness.json`): verify, one run in the image `kb-probe-reactlibs1:1.0.0` (`@reduxjs/toolkit` 2.16.0, next 16.5.2, `next.config.js` sets `turbopack: { root: '/' }`, react 19.3.1, Node.js v24.22.1; `--network none` recorded in `runtimes.reactlibs1.sandbox`). It serves posts 1 to 3 on loopback, builds and starts a Next.js page that renders them, then runs the RTK Query page's `getPosts` / `editPost` slice in Node.js against the same API (printing returned post IDs after `getPosts`, provided tags before and after `editPost`, and `post 1`'s name after `editPost`), re-fetches `/posts`, posts its form to the Server Function, re-fetches `/posts`, checks the `next start` log for `after redirect`, and prints a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-03]
