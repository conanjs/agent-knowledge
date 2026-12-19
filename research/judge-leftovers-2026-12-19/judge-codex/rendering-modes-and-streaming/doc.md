# Changed passages: knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md
Commit: bb25b9d3. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.


## Worked example
**Source walkthrough, not a recorded run.** The docs' blog page from the Mental model, with Cache Components enabled; each row restates what the Caching page says happens ✅[^caching]. `BlogPosts` starts with `'use cache'` and fetches the posts; `UserPreferences` reads the `theme` cookie with `(await cookies()).get('theme')?.value || 'light'`.

| Moment | What is rendered | Where it comes from |
|---|---|---|
| Prerendering | The header (static), the blog posts (cached with `use cache`) and the fallback `Loading your preferences...` become part of the static shell ✅[^caching] | Nothing here needs a request |
| A request arrives without a `theme` cookie | The static shell is sent; static and cached content still ship in the initial HTML ✅[^caching] | The shell |
| Same request, shortly after | `Your theme: light` streams in and replaces the fallback: the UI preferences stored in cookies stream in at request time ✅[^caching] | `UserPreferences`, rendered at request time |

Reading `cookies()` in `UserPreferences` does not opt the whole route into dynamic rendering, the way the previous rendering model did ✅[^caching].

A second source walkthrough, for params, from the same page: `app/shop/[slug]/layout.tsx` awaits `params` at the top and renders `<Sidebar />`, an `<h1>` with the slug, and `{children}`. If `slug` is not provided by `generateStaticParams`, the layout cannot be prerendered. When the layout instead passes the `params` promise into a `<Suspense>` boundary and the await happens inside it, `<Sidebar />`, `{children}` and the Suspense fallback are all part of the static shell, and only the heading streams in at request time ✅[^caching].


## References
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Cache Components, the static shell, runtime APIs, the validation insight, the blog and layout examples, bots, the config switches. [^caching]
