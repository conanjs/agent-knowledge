# Changed passages: knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md
Commit: bb25b9d3. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.


## How it works
…
7. **The click.** Instead of reloading the page, Next.js updates the content by keeping any shared layouts and UI (user interface), and replacing the current page with the prefetched loading state or a new page if available ✅[^linking]. When a `<Link>` navigates to a new Page, the scroll position stays the same as long as that Page is visible in the viewport; otherwise Next.js scrolls to the top of the first Page element, unless `scroll={false}` disables that behavior ✅[^link].

## Worked example
**Source walkthrough, not a recorded run.** Each outcome below is derived from the cited pages for an app with the layout above, a static `/blog` page, and a dynamic `/dashboard` route that has `app/dashboard/loading.tsx`. Partial Prefetching is off, the build runs in production, and the nav also holds `<Link href="/dashboard">`.

| Step | What the user does | What Next.js does |
|---|---|---|
| 1 | Opens `/` | Both links are in the viewport, so both routes are prefetched ✅[^link] |
| 2 | — | `/blog` is static: the full route is prefetched. `/dashboard` is dynamic with a `loading.tsx`: it is partially prefetched, so the shared layout and the loading skeleton are requested ahead of time ✅[^linking] |
| 3 | Clicks "Dashboard" | The shared layout is kept, and the current page is replaced with the prefetched loading state ✅[^linking] |
| 4 | Waits | The fallback is swapped for the actual content once it is ready ✅[^linking] |
| 5 | Clicks "Blog" | The page is replaced with the prefetched page; the layout does not re-render and keeps its state ✅[^layouts] |
| 6 | Clicks "Contact" | A plain `<a>` was not prefetched ✅[^linking]; it is an ordinary browser navigation, not a `<Link>` transition |

A second source walkthrough, for slots, from the Parallel Routes reference. `app/layout.js` renders two slots, `@team` and `@analytics`; `@team` has a `/settings` page and `@analytics` does not. A soft navigation to `/settings` changes the subpage in `@team` and keeps the active subpage of `@analytics`. A refresh on `/settings` makes Next.js render `default.js` for `@analytics` ✅[^parallel].


## Edge cases
…
| Case | What happens | Why |
|---|---|---|
…
| Content behind a sticky or fixed header after navigation | You can fix it with the CSS property `scroll-padding-top` ✅[^linking] | For the scroll-position rules and `scroll={false}`, see [How it works, step 7](#how-it-works) |

## Trade-offs
…
| Option | Gains | Costs |
|---|---|---|
| Default prefetch, with Partial Prefetching disabled | Static routes arrive in full; dynamic routes with a loading state navigate immediately ✅[^linking] | When `prefetch` uses its default value and Partial Prefetching is disabled, dynamic routes without a loading state are not prefetched ✅[^linking][^link] |
| `prefetch={true}` with Partial Prefetching | URL-dependent cached content can be ready before the click once its prefetch completes ✅[^caching] | A server invocation per prefetchable link ✅[^caching]; on slow or unstable networks, prefetching may not finish before the user clicks the link ✅[^linking] |

## References
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: the App Shell prefetch, `prefetch={true}` with Partial Prefetching and its cost. [^caching]
- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: layouts preserve state on navigation. [^layouts]
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: client-side transitions, static versus dynamic prefetching, `loading.tsx`, disabling prefetching, slow networks, `scroll-padding-top`. [^linking]
- [Parallel Routes (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/parallel-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: soft and hard navigation of slots. [^parallel]
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: when prefetching happens, the `prefetch` values, production only, scroll-position rules and `scroll={false}`. [^link]
