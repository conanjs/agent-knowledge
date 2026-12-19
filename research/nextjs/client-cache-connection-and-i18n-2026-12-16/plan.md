# Research plan: Client Cache settings, `connection()`, uncached reads outside `<Suspense>`, and i18n in Next.js 16

- Requested: 2026-12-16 by V (tracker item T-33hcp5, gaps of the `nextjs` topic).
- Versions: Next.js 16.x, the Active LTS line; latest 16.5.2 (npm, 2026-12-15). Docs read at 16.5.2 (nextjs.org, or `github.com/vercel/next.js` docs sources at tag `v16.5.2`).
- Doc: `RUN/doc.md`, `schema: deep-dive/v1`, `topic: nextjs/rendering-and-routing`.
- MODE: `full-verified`. CAP: 4 sources per profile. Profiles: `ground-truth` and `pitfall` only (V asked to keep the run small).

## Question
In the Next.js 16 App Router:
1. **Client Cache settings.** What does the `staleTimes` option of `next.config` set, what are its `dynamic` and `static` defaults, and how does it interact with prefetching (`<Link prefetch>`, Partial Prefetching) and with Cache Components (`cacheLife`'s `stale`)?
2. **`connection()`.** What does it do, what does it affect (the component, the route, the app), and when to use it instead of the older `unstable_noStore()` or `export const dynamic = 'force-dynamic'`?
3. **Uncached reads outside `<Suspense>` with Cache Components.** When a component reads uncached data or a request-time API (`cookies()`, `headers()`, `connection()`, `searchParams`) with no `<Suspense>` above it: does `next build` fail, or is it only a development warning (the blocking-route insight)? What do the error pages say, and what fixes do they offer?
4. **Internationalization guide.** A `[lang]` dynamic segment, locale detection and redirect in `proxy.ts`, dictionaries loaded on the server, `generateStaticParams` for the locales.

## Sub-questions per profile

### `taxonomy` — not run
V limited this run to two profiles. Step 2 is skipped; the workers get the terms the knowledge base already uses, checked against `knowledge/nextjs/`:
`Client Cache` (the Next.js 16 glossary name; not "Router Cache"), `staleTimes`, `prefetching`, `Partial Prefetching`, `Cache Components` (`cacheComponents`), `cacheLife` `stale`, `connection()`, `unstable_noStore`, `dynamic = 'force-dynamic'`, `prerendering`, `dynamic rendering`, `static shell`, `Request-time APIs`, `blocking-route`, `<Suspense>`, `Proxy` (`proxy.ts`, the former middleware), `dynamic segment`, `generateStaticParams`, `Internationalization`.
If a worker finds a Rank 1 page that names one of these differently in 16.5.2, the doc follows the page and the report lists the rename.

### `ground-truth`
Find the official Next.js 16 pages (Rank 1) that state:
- `staleTimes`: its keys (`dynamic`, `static`), their default values and units, the minimum values, what each applies to (which prefetch mode, which navigation), whether it is still experimental in 16.5.2, and how it relates to `cacheLife`'s `stale` and to Cache Components.
- `connection()`: its signature, what it waits for, what it excludes from prerendering, the scope of its effect, and what the page says it replaces (`unstable_noStore`); how the docs describe `dynamic = 'force-dynamic'` with Cache Components.
- `cacheComponents`: what enabling it changes for uncached and request-time reads, and whether such a read outside `<Suspense>` errors at build time, in development, or both (the exact error text and conditions).
- The Internationalization guide: the routing layout (`app/[lang]/…`), locale detection from `Accept-Language` and the redirect in `proxy.ts` (with the libraries the guide names), server-side dictionaries (`server-only`, dynamic `import()`), `generateStaticParams` for locales, and the root-layout `lang` attribute.
Seeds (confirm each; four seeds at CAP 4 fill the profile, so drop one only for a better Rank 1 page):
- https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes
- https://nextjs.org/docs/app/api-reference/functions/connection
- https://nextjs.org/docs/app/guides/internationalization
- https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents
The same texts exist as docs sources in `github.com/vercel/next.js` at tag `v16.5.2`; either copy is Rank 1.

### `practitioner` — not run
V limited this run to two profiles. Worked examples come from the code in the Rank 1 pages.

### `pitfall`
Find the error and message pages and the issues that show what goes wrong, and record each misconception with the source that refutes it and the harm the source states:
- "The Client Cache keeps dynamic pages for 30 seconds by default" (believed to be an older default that a later major version changed; the worker confirms the version from a source, the plan does not assume it).
- "Next.js App Router has built-in i18n routing like the Pages Router" (the `i18n` key of `next.config.js` and the App Router).
- "`connection()` opts the whole app into dynamic rendering" (its scope: the component or the route).
- What the Cache Components error pages say about uncached or request-time data outside `<Suspense>` (build failure or dev-only), and their fixes; other pitfalls with `staleTimes` (values below a minimum) and with locale redirects in `proxy.ts` (matcher excluding assets).
Seeds (confirm each):
- The Cache Components error pages under https://nextjs.org/docs/messages/ , for example https://nextjs.org/docs/messages/blocking-route .

## Out of scope, and docs already covering part of it
Out of scope: the Pages Router `i18n` config beyond the fact that the App Router does not use it; third-party i18n libraries beyond what the guide names; `use cache` and revalidation mechanics; `proxy.ts` in general; CDN caching; the 15 → 16 upgrade steps.
The doc links to these instead of repeating them:
- `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md` — `<Link>`, prefetch values, the Client Cache in outline.
- `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md` — prerendering versus dynamic rendering, the static shell, the blocking-route insight in development.
- `knowledge/nextjs/rendering-and-routing/file-conventions-reference.md` — dynamic segments, `generateStaticParams` and `dynamicParams`.
- `knowledge/nextjs/data-and-caching/caching-layers.md` and `caching-and-revalidation-reference.md` — the five caching layers, `cacheLife` `stale` and the 30-second minimum, Client Cache invalidation.
- `knowledge/nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` — removing `force-dynamic` and `unstable_noStore()` when moving to Cache Components.
- `knowledge/nextjs/build-and-deployment/proxy.md` — `proxy.ts`, its matcher and execution order.
- `knowledge/nextjs/learning-path.md` — lists these four points as open gaps (lines 112–114); the report says which ones this run closes.

## Token estimate
- 2 workers (`ground-truth`, `pitfall`) at about 135k each: about 270k.
- Judge: at most 80 claims at about 2,600 tokens each: about 210k per round; the expected doc is 50–70 claims, about 130k–180k.
- Up to 2 patch rounds, each a new judge (often on fewer changes, but it re-checks all claims): up to about 420k more.
- Orchestrator (reading passages, writing, scripts): about 150k.
- Expected total about 600k (one judge round); worst case about 1.05M (three judge rounds).
