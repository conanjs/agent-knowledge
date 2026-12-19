---
schema: knowledge-doc/v1
type: concept
topic: nextjs/rendering-and-routing
status: verified
applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, prerendering, dynamic-rendering, cache-components, partial-prerendering, static-shell, streaming, suspense, loading-js, async-request-apis, params, searchparams, cookies, headers]
derived-from: [nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md]
ranked-sources: true
---

# Rendering modes and streaming in Next.js 16

## Summary
**TL;DR:** A route is rendered either ahead of time (prerendering: at build time or during revalidation, with the result cached) or at request time (dynamic rendering) ✅[^linking]. Without Cache Components, using `searchParams` opts the page into dynamic rendering ✅[^layouts]. With Cache Components (`cacheComponents: true`), prerendering produces a static shell and the parts that need the request stream in behind `<Suspense>`, an approach called Partial Prerendering (PPR), the default behavior with Cache Components ✅[^caching]. In Next.js 16 the request APIs (`params`, `searchParams`, `cookies()`, `headers()`, `draftMode()`) can only be accessed asynchronously ✅[^upgrade].
**Use this when:** a route is rendered per request and you expected a static one (or the reverse), the dev overlay shows a blocking-route insight, a page shows one large loading state instead of its header and navigation, you place a `<Suspense>` boundary or a `loading.js`, or code still reads `params` or `cookies()` synchronously.
**Not this doc:** what `use cache`, `cacheLife` and revalidation do → `nextjs/data-and-caching/`; where code runs (server or client) → `nextjs/rendering-and-routing/server-and-client-components.md`; what a `<Link>` prefetches → `nextjs/rendering-and-routing/navigation-and-prefetching.md`; the exact rules of `generateStaticParams` and `loading.js` nesting → `nextjs/rendering-and-routing/file-conventions-reference.md`; how `<Suspense>` works in React itself → `react/core/suspense-transitions-and-actions.md`.

## Problem
Two slogans circulate about the App Router: "every page is static unless told otherwise" and "every page is dynamic unless told otherwise". Neither describes Next.js 16, because the answer depends on whether Cache Components is enabled, and on which component reads request data. A team that guesses wrong gets a page that is rendered for every request without need, a page whose header disappears behind a loading state, or a blocking-route insight it does not understand.

## Mental model
**Analogy:** a railway departure board. The frame, the station name and the column headings are painted once and are the same for every traveller (the static shell). The rows are flip panels: each shows a blank placeholder until the live departure data arrives (a `<Suspense>` fallback, then streamed content). Without Cache Components the choice is per board: either the whole board is painted in advance, or the whole board is assembled fresh for each traveller who looks at it. With Cache Components every board has a painted frame, and only the flip panels wait.

**Artifact:** one page of the Next.js docs with the three kinds of content, here reduced to its skeleton ✅[^caching]:
```tsx
// app/blog/page.tsx, with cacheComponents: true
export default function BlogPage() {
  return (
    <>
      <header><h1>Our Blog</h1></header>            {/* static: prerendered automatically */}
      <BlogPosts />                                  {/* cached with 'use cache': in the static shell */}
      <Suspense fallback={<p>Loading your preferences...</p>}>
        <UserPreferences />                          {/* reads cookies(): streams at request time */}
      </Suspense>
    </>
  )
}
```

Terms used below:
- **Prerendering:** rendering a component at build time or in the background during revalidation; the result is HTML and RSC Payload (React Server Component Payload, the serialized render result), which can be cached and served from a CDN (content delivery network) ✅[^gloss]. Like printing a timetable before the station opens.
- **Dynamic rendering:** rendering a component at request time rather than build time ✅[^gloss]. Like answering each traveller at the counter.
- **Static shell:** the prerendered HTML structure of a page that is served immediately to the browser ✅[^gloss]. Example: the `<header>` and the `Loading your preferences...` fallback above.
- **Streaming:** the server sending parts of a page to the client as they become ready, rather than waiting for the entire page to render; it is enabled automatically with `loading.js` or manual `<Suspense>` boundaries ✅[^gloss]. Like the flip panels turning one by one.
- **ISR** (Incremental Static Regeneration): in a route with dynamic param segments, `generateStaticParams` prerenders the URLs it lists at build time; any other URL is served the App Shell (the URL-independent shell, step 7 below) instantly, then upgraded in the background with its now-known params and cached for the next visitor ✅[^caching]. Like a kiosk that prints a leaflet the first time someone asks for it and keeps copies for later visitors.

## How it works
Three actors take part:
- **Your components** — their job: say what they need, via reads of request data (`cookies()`, `headers()`, `params`, `searchParams`), data fetches, `'use cache'` and `<Suspense>` boundaries.
- **The Next.js prerenderer** — its job: render as much as it can before any request, via `next build` and revalidation.
- **The Next.js server at request time** — its job: render what needs the request and send it, via streaming.

1. **Two times to render.** Layouts and pages are React Server Components by default, and there are two types of server rendering, based on when it happens: prerendering and dynamic rendering ✅[^linking]. Prerendering is the default for components that do not use Request-time APIs, and a component becomes dynamic when it uses them ✅[^gloss].
2. **Which reads need a request.** The glossary lists the Request-time APIs as `cookies()`, `headers()`, `searchParams` and `draftMode()` ✅[^gloss]. The Caching page lists the *runtime APIs* as `cookies`, `headers`, `searchParams` and `params`, and adds that `generateStaticParams` can prerender specific `params` values at build time ✅[^caching]. The two lists differ (`draftMode()` in one, `params` in the other), and both pages introduce theirs with "These include" ✅[^gloss] ✅[^caching]; `nextjs/data-and-caching/caching-layers.md` §Edge cases settles the difference from the v16.5.2 source.
3. **Without Cache Components (the previous model).** Using `searchParams` opts the page into dynamic rendering, because it requires an incoming request to read the search parameters from ✅[^layouts]. A `cookies()` read opted the whole route into dynamic rendering ✅[^caching]. If a dynamic segment could be prerendered but is not, because it is missing `generateStaticParams`, the route falls back to dynamic rendering at request time ✅[^linking].
4. **With Cache Components: every route gets a static shell.** The model is enabled by setting `cacheComponents: true` in the Next config file ✅[^caching]. Prerendering then generates a static shell consisting of HTML for initial page loads and a serialized RSC Payload for client-side navigation ✅[^caching]. With Partial Prerendering, the static shell includes all statically renderable content plus the `<Suspense>` fallbacks for dynamic content that streams in later ✅[^gloss]; Suspense boundaries define where the static shell ends and streaming begins ✅[^gloss].
5. **What must be handled explicitly.** Next.js requires you to explicitly handle components that cannot complete during prerendering: it surfaces a validation insight in the dev overlay and the dev server console that names the route and points at fixes (cache the access, move it into a `<Suspense>` boundary, or opt the route out), and this validation keeps every route producing a static shell ✅[^caching]. Components that access runtime APIs should be wrapped in `<Suspense>` ✅[^caching]. A component that requires fresh data on every request is wrapped in `<Suspense>` with a fallback: the fallback ships with the prerendered shell while the async work runs at request time ✅[^caching].
6. **What `<Suspense>` does not do.** `<Suspense>` provides a fallback while async work completes, but it does not itself opt a component into dynamic rendering: a component that only performs synchronous work completes during prerendering whether or not it is wrapped ✅[^caching].
7. **Dynamic params and the shell.** When a route's dynamic params are known at build time, the shell contains that concrete content. When they are not known, the reusable, URL-independent version is the App Shell: the same static shell with the param-specific parts left behind their fallbacks; ISR fills in the concrete versions after the first visit ✅[^caching]. A param that is not provided by `generateStaticParams` is runtime data, so a layout that awaits it at the top cannot be prerendered ✅[^caching].
8. **Streaming with `loading.js`.** With a `loading.tsx` file in the route folder, Next.js automatically wraps the `page.tsx` contents in a `<Suspense>` boundary; the fallback is shown while the route is loading and is swapped for the actual content once ready, and `<Suspense>` can also be used to create loading UI for nested components ✅[^linking].
9. **The request APIs are promises.** Next.js 15 introduced the async Request APIs with temporary synchronous compatibility; starting with Next.js 16, synchronous access is fully removed. This covers `cookies`, `headers`, `draftMode`, `params` in `layout.js`, `page.js`, `route.js`, `default.js` and the image metadata files (`opengraph-image`, `twitter-image`, `icon`, `apple-icon`), and `searchParams` in `page.js` ✅[^upgrade]. Because the `params` prop is a promise, its values are read with `async`/`await` or with React's `use` function ✅[^dynroutes]:
   ```tsx
   // a page.tsx
   export default async function Page({ searchParams }: {
     searchParams: Promise<{ [key: string]: string | string[] | undefined }>
   }) {
     const filters = (await searchParams).filters
   }
   ```
   The type and the read are those of the docs' example ✅[^layouts].
10. **Migrating old code.** The `upgrade` codemod does not run every migration codemod: an app that still uses synchronous `params`, `searchParams`, `cookies()`, `headers()` or `draftMode()` access from the Next.js 15 compatibility period also runs `npx @next/codemod@canary next-async-request-api .` ✅[^upgrade]. `npx next typegen` generates globally available type helpers that help with async `params` and `searchParams` ✅[^upgrade].
11. **Switches.** New App Router apps created with the recommended `create-next-app` defaults already have Cache Components and Partial Prefetching enabled; an existing app adds `cacheComponents` and `partialPrefetching` to its Next config. `partialPrefetching` should be set explicitly, because leaving it unset logs a warning; both features will be enabled everywhere in the next major release, and the options will be removed ✅[^caching]. Next.js 16 removed the experimental PPR flag and the route-level `experimental_ppr`; PPR is opted into with `cacheComponents` ✅[^upgrade].

## Worked example
**Recorded run** (`probe-18`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). With `cacheComponents: true` and `partialPrefetching: true`, the probe builds `/blog` (static `<header><h1>Our Blog</h1></header>`, `'use cache'` `BlogPosts`, and `UserPreferences`, which awaits `cookies()` and then waits 300 ms, behind `<Suspense fallback={<p>Loading your preferences...</p>}>`) and two variants of `app/shop/[slug]/layout.js` with no `generateStaticParams`: Build A awaits `params` at the top of the layout; Build B passes the `params` promise into `<Suspense fallback={<p>Loading title...</p>}>`. The probe reads each `/blog` response chunk by chunk and notes in which chunk the fallback and the theme first appear:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18 1

# output (probe-18, exit 0, 16.6 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
--- build A (shop top-level await params): exit 1
Error: Route "/shop/[slug]": Next.js encountered uncached or runtime data during prerendering.
Export encountered an error on /shop/[slug]/page: /shop/[slug], exiting the build.
--- build B (blog + shop params in Suspense): exit 0
├ ◐ /blog                  15m      1y
└   /shop/[slug]
stream (no cookie): fallback in chunk 1 at 498 ms, theme in chunk 4 at 720 ms; shop files=[slug],[slug].html,[slug].meta,[slug].segments
result: blogShell=ok blogNoCookie=light blogFallbackFirst=true blogDarkCookie=dark shopTopAwaitExit=1 shopTopAwaitRuntimeData=true shopSuspenseExit=0 shopShell=ok shopStream=boots
```

The table records what next 16.5.2 did in that run ✅[^probe-18].

| Moment / variant | Observed outcome | Where it comes from |
|---|---|---|
| Prerendering `/blog` | `.next/server/app/blog.html` contained `Our Blog`, `Cached Post 1` and `Loading your preferences...`, and no `Your theme:` | Static header, cached component and Suspense fallback in the static shell ✅[^caching] |
| `GET /blog` (no `theme` cookie) | The fallback arrived in an earlier chunk of the response than `Your theme: light` | `UserPreferences` ran at request time behind `<Suspense>` ✅[^caching] |
| `GET /blog` (`Cookie: theme=dark`) | Streamed `Your theme: dark` | Cookie-specific content streamed per request ✅[^caching] |
| `app/shop/[slug]/layout.js`, Build A | `next build` exited `1` with `Route "/shop/[slug]": Next.js encountered uncached or runtime data during prerendering` | A param not provided by `generateStaticParams` is runtime data, so a layout that awaits it at the top cannot be prerendered ✅[^caching]; under Cache Components, this build then failed |
| `app/shop/[slug]/layout.js`, Build B | `next build` exited `0`; `.next/server/app/shop/[slug].html` held `Sidebar` and `Loading title...` (no `boots`); `GET /shop/boots` streamed `<h1>boots</h1>` | Passing the `params` promise into `<Suspense>` keeps siblings in the shell and streams the heading ✅[^caching] |

Reading `cookies()` in `UserPreferences` does not opt the whole route into dynamic rendering, the way the previous rendering model did ✅[^caching].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "Every page is static unless told otherwise" | Does not hold as stated: without Cache Components a page that uses `searchParams` is dynamically rendered ✅[^layouts]; with Cache Components each route has a static shell and the rest streams ✅[^caching] | The outcome depends on the model and on what each component reads |
| "Every page is dynamic unless told otherwise" | The Next.js 16 post says that with Cache Components caching is entirely opt-in and all dynamic code in any page, layout or API route is executed at request time by default ✅[^next16]. Next.js still produces a static shell for every route ✅[^caching] | "Dynamic by default" is about code that needs data; static content is still prerendered |
| Uncached read with no `<Suspense>` around it (Cache Components) | The dev overlay surfaces the blocking-route insight, with a fix card: wrap the read in, or move it into, `<Suspense>` ✅[^caching] | The component cannot complete during prerendering |
| `<Suspense>` placed inside the async component that fetches the data | It does not work: the boundary needs to be placed higher than the async component doing the data fetching (a vendor engineering blog, Rank 4) ✅[^mistakes] | A boundary catches what suspends below it |
| A layout or page awaits request-time work near the top | It can block the whole page from rendering ✅[^shell] | The fix in the guide: move `params`, `searchParams` or another request-time read into the Server Component for the region that needs it, and place that component behind `<Suspense>` so its siblings can render while the work resolves ✅[^shell] |
| Static UI inside a boundary that also contains slow or request-time work | The fallback temporarily replaces the static UI too ✅[^shell] | A boundary's fallback replaces everything inside it; the guide says to take stable UI out of the loading state and move the boundary down to the smaller region that can suspend ✅[^shell] |
| An empty `<Suspense>` fallback | Use it only when the resolved component also has no visual footprint, such as an authorization gate that returns `null`; otherwise provide a fallback that reserves space ✅[^shell] | The completed UI would otherwise shift the layout |
| `unauthorized()` or `forbidden()` runs after streaming starts | It can render its UI, but the response status remains `200`; if the HTTP `401` or `403` status matters, check access before streaming begins ✅[^shell] | The status line was already sent |
| Dynamic route without `generateStaticParams` (Cache Components) | Param values are unknown during prerendering, making params runtime data; param access must be wrapped in `<Suspense>` boundaries to provide fallback UI ✅[^dynroutes] | Next.js generates a static shell at build time, and content loads on each request ✅[^dynroutes] |
| Dynamic route with `generateStaticParams` (Cache Components) and a sample param that reaches a wrongly placed runtime read | The build will fail: during the build the route is executed with each sample param, and dynamic content or runtime data accessed incorrectly fails it ✅[^dynroutes] | Build-time validation only covers code paths that execute with the sample params; for runtime params not returned by `generateStaticParams`, validation occurs during the first request ✅[^dynroutes] |
| Code must wait for a real user request | The docs point to `connection()` ✅[^caching] | Nothing else in the component reads request data |
| A bot or crawler requests a page whose metadata is dynamic | Next.js detects it by its user agent, skips the static shell and renders the page dynamically at request time ✅[^caching] | Some bots need the metadata in the `<head>` of the document, and with Partial Prerendering the metadata can stream in after the shell ✅[^caching] |
| "A Request-time API makes the *component* dynamic" (glossary) versus "the whole route" | Both are Rank 1 statements: the glossary's wording ✅[^gloss] matches Cache Components; under the previous model a `cookies()` read opted the whole route into dynamic rendering ✅[^caching] | Each holds for its model |
| "Cache Components is opt-in" (16.0 post) versus "recommended for every app" (16.4 post) | The 16.0 post enables it with `cacheComponents: true` alone ✅[^next16]. The 16.4 post says Cache Components will become the default in Next.js 17, recommends it for every app starting with 16.4, has `create-next-app` enable it for new apps, and says Partial Prefetching, which the first release lacked, is now considered part of the model ✅[^next164] | Each statement holds for its release |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Await request data at the top of a layout or page | Simple code | It can block the whole page from rendering ✅[^shell] |
| Read request data in the component that needs it, behind `<Suspense>` | The deeper the async work sits in the tree, the more of the page can be prerendered ✅[^caching] | More components and boundaries; each fallback has to be designed |
| One `loading.js` for the route | Next.js wraps the page contents in a boundary automatically ✅[^linking] | With Cache Components enabled, routes that await request data near the top of a layout or page may have a small static shell, sometimes made up of one broad loading state ✅[^shell] |
| Focused `<Suspense>` boundaries | The shell can keep the route's layout, navigation and headings visible instead of replacing the page with one broad fallback ✅[^shell] | More boundaries to place; the `loading.tsx` file can remain as an outer fallback, or be removed when the route no longer needs it ✅[^shell] |

## Takeaways
- Read `params`, `searchParams`, `cookies()` and `headers()` in the component that needs the value, behind `<Suspense>`, not at the top of a layout or page. [rule-candidate]
- Keep headings, navigation and cached content outside the boundary that wraps request-time work. [rule-candidate]
- Always `await` the request APIs; run the `next-async-request-api` codemod on code that came from Next.js 15. [rule-candidate]
- Put a `<Suspense>` boundary above the async component, never inside it.
- Check authorization before streaming starts when the HTTP status code matters. [rule-candidate]
- Set both `cacheComponents` and `partialPrefetching` explicitly in an existing app.

## Verification status
- Verified: 73 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md` — the deep dive this doc was synthesized from.
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: prerendering, dynamic rendering, Request-time APIs, static shell, streaming, Suspense boundary. [^gloss]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Cache Components, the static shell, runtime APIs, the validation insight, the blog and layout examples, bots, the config switches. [^caching]
- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: `searchParams` and dynamic rendering, the promise types. [^layouts]
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: the two types of server rendering, `loading.tsx`, the fallback to dynamic rendering. [^linking]
- [How to upgrade to version 16 (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: async request APIs, the codemods, removal of the PPR flag. [^upgrade]
- [Optimizing the static shell (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/optimizing-the-static-shell.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: boundary placement, fallbacks, status codes after streaming starts. [^shell]
- [Dynamic Route Segments (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: `params` as a promise, params with Cache Components, build-time validation. [^dynroutes]
- [Next.js 16](https://nextjs.org/blog/next-16) — Vercel (Next.js team), 2025. Rank 1. Backs: Edge cases, caching is opt-in with Cache Components. [^next16]
- [Next.js 16.4](https://nextjs.org/blog/next-16-4) — Vercel (Next.js team), 2026. Rank 1. Backs: Edge cases, Cache Components as the recommended model. [^next164]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024 (updated December 2026). Rank 4. Backs: Edge cases, Suspense placement. [^mistakes]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18/probes/probe-18.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18/probes/probe-18.js) — the `probe-18` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries the `/blog` shell check, both themes, whether the fallback came in an earlier response chunk than the theme, both builds' exit codes, whether Build A's message is the runtime-data message for `/shop/[slug]`, the shop shell check and the streamed heading; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-18]

## Related
- `nextjs/rendering-and-routing/server-and-client-components.md` — where code runs, the other axis of a route.
- `nextjs/rendering-and-routing/navigation-and-prefetching.md` — how the static shell and loading states are prefetched.
- `nextjs/rendering-and-routing/file-conventions-reference.md` — `loading.js`, `generateStaticParams` and `dynamicParams` rules.
- `nextjs/data-and-caching/caching-layers.md` — the caching layers and `use cache`, which decide what joins the static shell.
- `nextjs/data-and-caching/` — cache lifetimes, revalidation and Server Functions.
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — serving streamed responses behind proxies.
- `react/core/suspense-transitions-and-actions.md` — how a Suspense boundary behaves in React itself.
