# Joined judge input: 2 typed docs of knowledge/nextjs/

This file joins 2 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


## [D1] Client Cache stale times and request-time data in Next.js 16
Doc D1: `knowledge/nextjs/rendering-and-routing/client-cache-and-request-time-data.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"]

## [D1] Summary
**TL;DR:** `staleTimes` is an experimental `next.config` option that sets, for every route at once, how long page segments stay usable in the browser's Client Cache: `dynamic` defaults to 0 seconds and `static` to 5 minutes ✅[^D1-st][^D1-cl]. With Cache Components, `cacheLife`'s `stale` sets that time per function or per route ✅[^D1-cl], and the `staleTimes` page names `use cache` with `cacheLife` as the stable alternative ✅[^D1-st]. `connection()` says that rendering should wait for an incoming user request before it continues, and it replaces `unstable_noStore` ✅[^D1-conn]; with Cache Components, a component that awaits data needed on every request needs a parent `<Suspense>` boundary ✅[^D1-br], otherwise navigations to the route block instead of being instant ✅[^D1-bpd].
**Use this when:** you tune how long the browser reuses pages, you expect a dynamic page to be reused for 30 seconds and it is not, you choose between `connection()`, `unstable_noStore()` and `export const dynamic = 'force-dynamic'`, or the dev overlay names uncached data or runtime data outside `<Suspense>`.
**Not this doc:** what each `prefetch` value loads and what the Client Cache serves on navigation → `nextjs/rendering-and-routing/navigation-and-prefetching.md`; the static shell, streaming and what makes a route dynamic → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; the `cacheLife` preset and threshold tables → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; replacing every route segment config step by step → `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`; locale routing → `nextjs/rendering-and-routing/internationalize-routes.md`.

## [D1] Problem
Three habits from older Next.js versions break quietly in Next.js 16. A team expects the browser to keep a dynamic page for 30 seconds, but that default ended with v15.0.0 ✅[^D1-st]. A team forces fresh data with `export const dynamic = 'force-dynamic'` or `unstable_noStore()`, but once Cache Components is on, a segment that still exports `dynamic` errors ✅[^D1-mig]. A team reads `cookies()` or awaits a database call at the top of a page and gets a message that the route blocks navigations, because nothing gave Next.js a fallback to show ✅[^D1-bpd][^D1-bpr].

## [D1] Mental model
**Analogy:** a sandwich counter. The sandwiches made before opening sit in the display and are handed out at once (the static shell). Some items carry a "made to order" ticket and are only prepared when a customer is actually standing there (`connection()`). A card saying "your order is on its way" lets the customer sit down while the kitchen works (a `<Suspense>` fallback); without it, the customer waits at the till until everything is ready (a blocking navigation). Whatever the customer takes away has a "use within" label: until it runs out they eat from the bag instead of queuing again (the stale time of the Client Cache).

**Artifact:** a page assembled from the `connection` page's own example and its rule for Cache Components ✅[^D1-conn]:
```tsx
// app/page.tsx, with cacheComponents: true
import { Suspense } from 'react'
import { connection } from 'next/server'

async function LuckyNumber() {
  await connection()                      // prerendering stops here
  return <p>Your number: {Math.random()}</p>
}

export default function Page() {
  return (
    <main>
      <h1>Today</h1>                       {/* part of the static shell */}
      <Suspense fallback={<p>Drawing…</p>}> {/* this fallback is prerendered into the shell */}
        <LuckyNumber />                    {/* runs at request time */}
      </Suspense>
    </main>
  )
}
```

Terms used below:
- **Client Cache:** the browser-side cache in which `staleTimes` caches page segments ✅[^D1-st]. The take-away bag in the analogy.
- **Stale time:** how long the client can use cached data without checking the server; meanwhile the client-side router shows cached content without any network request ✅[^D1-cl]. Example: `cacheLife({ stale: 300 })` is 5 minutes ✅[^D1-cl].
- **Cache Components (`cacheComponents`):** the `next.config` flag under which data fetching is dynamic by default, and Next.js prerenders a static HTML shell that is served immediately while dynamic content streams in when ready ✅[^D1-cc].
- **Runtime data:** a read of `cookies()`, `headers()`, `params` or `searchParams` ✅[^D1-bpr]. Example: `(await cookies()).get('token')`.
- **Uncached data:** a `fetch()` request, a database call, `await connection()` or other asynchronous IO (input/output) ✅[^D1-bpd]. Example: the `await connection()` in the artifact.
- **Instant navigation validation:** with Cache Components, Next.js validates in development whether navigating into each route renders instantly, and surfaces the code that would block it ✅[^D1-mig].

## [D1] How it works
Three actors take part:
- **Your components** — their job: declare what they need, via reads of runtime data, uncached data, `connection()`, `use cache` with `cacheLife`, and `<Suspense>` boundaries.
- **The Next.js server and prerenderer** — its job: render as much as possible ahead of time, stop where a component needs a request, and tell the browser how long cached results stay fresh.
- **The client router in the browser** — its job: keep received segments in the Client Cache and decide, on each navigation, whether to reuse them or ask the server.

**A. How long the browser reuses a page**
1. **`staleTimes` has two keys, chosen by how the page was prefetched.** Both are time periods in seconds. `dynamic` is used when the page is neither statically generated nor fully prefetched; `static` is used for statically generated pages, when `<Link>` has `prefetch` set to `true`, and when `router.prefetch` is called ✅[^D1-st]. What each `prefetch` value loads is in `navigation-and-prefetching.md`.
2. **What it leaves alone.** Loading boundaries are considered reusable for the `static` period; shared layouts still are not automatically refetched on every navigation, only the page segment that changes; back/forward caching behaviour does not change ✅[^D1-st].
3. **Its status.** The page marks the option experimental, subject to change and not recommended for production ✅[^D1-st]. It was introduced in v14.2.0, and v15.0.0 changed the `dynamic` default from 30 seconds to 0 seconds ✅[^D1-st].
4. **The per-scope setting with Cache Components.** `cacheLife`'s `stale` controls the Client Cache, not the `Cache-Control` header: the server sends the value in the `x-nextjs-stale-time` response header and the client router uses it to decide when to revalidate ✅[^D1-cl]. The router enforces a minimum of 30 seconds so that prefetched links remain usable, and that minimum only applies to time-based expiration ✅[^D1-cl].
5. **How the two settings meet.** `staleTimes` is global for all routes, while `cacheLife` allows per-function or per-route configuration; updating `staleTimes.static` also updates the `stale` value of the `default` cache profile ✅[^D1-cl]. A scope that omits `stale` gets the `default` profile's 5 minutes ✅[^D1-cl].
6. **A short stale time also changes prerendering.** Content with a `stale` under 30 seconds is excluded from prerenders, because a prefetch would expire before the user could click; a `stale` of at least 30 seconds but under 5 minutes is prerendered but kept out of the route's App Shell ✅[^D1-cl]. The full threshold table is in `caching-and-revalidation-reference.md`.

**B. Saying "render this per request"**

7. **`connection()`.** Its type is `function connection(): Promise<void>`; it takes no parameters and its promise is not meant to be consumed ✅[^D1-conn]. It is for a component that uses no Request-time APIs such as `cookies` or `headers` but still needs different output per request, such as `Math.random()` or `new Date()` ✅[^D1-conn]. Queries from synchronous database drivers such as `better-sqlite3` complete during prerendering unless `connection()` is called before them ✅[^D1-conn].
8. **What it excludes.** Any component that calls a function awaiting `connection()` is excluded from prerendering, along with the rest of its output ✅[^D1-conn]. With Cache Components, the nearest `<Suspense>` boundary's fallback is prerendered into the static shell, and the code after `connection()` runs at request time ✅[^D1-conn].
9. **`io()` first, `connection()` when a real visitor matters.** With Cache Components, the page says to prefer `io()` for excluding content from the static shell: it works the same way and can also be called inside a `"use cache"` scope, where it resolves immediately. `connection()` is the tool only when rendering should wait for a real user request ✅[^D1-conn].
10. **The older tools.** `connection()` replaces `unstable_noStore` ✅[^D1-conn]. With Cache Components, `unstable_noStore()` is not needed, because nothing is cached unless you add `use cache`; a component that must run at request time calls `connection()` before the work and is wrapped in `<Suspense>` ✅[^D1-mig]. `dynamic = 'force-dynamic'` used to render the whole route for every request and make its `fetch` requests uncached; with Cache Components you remove it, because uncached data and Request-time APIs already run at request time ✅[^D1-mig].

**C. Per-request reads under Cache Components**

11. **The expectation.** Next.js expects a parent `<Suspense>` boundary around any component that awaits data that should be accessed on every user request, so that it can show a useful fallback; it assumes any asynchronous data is needed on every request unless it is cached with `"use cache"` ✅[^D1-br].
12. **Without a boundary.** Next.js cannot prerender the part of the tree that depends on that data, so navigations to the route block instead of being instant ✅[^D1-bpd][^D1-bpr].
13. **An ancestor boundary is not always enough.** It can let the initial route prerender, but during a later client navigation the data without a closer boundary in the destination route delays the route update ✅[^D1-bpd][^D1-bpr].
14. **Two kinds of read, two sets of fixes.** For uncached data the message offers three fixes: Stream (wrap in or move into `<Suspense>`), Cache (cache the component or data) and Block (`export const instant = false`) ✅[^D1-bpd]. For runtime data it offers Stream and Block ✅[^D1-bpr]. The Cache fix does not apply to `connection()`, whose whole point is per-request rendering for the wrapped subtree ✅[^D1-bpd].
15. **A short cache can count as runtime data.** A `use cache` scope is treated as runtime data when its `expire` is under five minutes, its `stale` under 30 seconds, or its `revalidate` is 0 ✅[^D1-bpr].
16. **Validation is on by default.** It runs by default in Cache Components apps; `export const instant = false` opts one segment out, and `experimental.instantInsights.validationLevel: 'manual-warning'` limits it app-wide to segments that export `instant` ✅[^D1-bpd].

## [D1] Worked example
A walk-through from the docs (not run here) of the artifact page above, with `cacheComponents: true` and `partialPrefetching: true` set together in `next.config.ts`, as the `cacheComponents` page shows ✅[^D1-cc].

| Moment | What happens | Source |
|---|---|---|
| `next build` prerenders `/` | Rendering of `LuckyNumber` stops at `await connection()`; the `<h1>` and the nearest boundary's fallback `Drawing…` are prerendered into the static shell | ✅[^D1-conn] |
| A visitor opens `/` | The static shell is served immediately and the dynamic content streams in when ready | ✅[^D1-cc] |
| Same request | The code after `connection()` runs at request time, so `Your number: …` replaces the fallback with a new value per request | ✅[^D1-conn] |
| Variant: the `<Suspense>` is removed | `await connection()` now runs outside `<Suspense>`: navigations to `/` block instead of being instant, and the message's Cache fix does not apply to `connection()` | ✅[^D1-bpd] |
| Variant: `unstable_noStore()` is called instead of `connection()` | Not needed under Cache Components, because nothing is cached without `use cache`; the guide's replacement is `connection()` plus `<Suspense>` | ✅[^D1-mig] |

A second walk-through from the docs (not run here), for the Client Cache, on a dynamic page without Cache Components, reached through `<Link>` navigations:

| Setting | Navigating back to the page with `<Link>` | Browser back button |
|---|---|---|
| No `staleTimes` (since v15.0.0, `dynamic` is 0 seconds) ✅[^D1-st] | The client reflects the latest data of the Page components that the navigation activates ✅[^D1-n15] | Restored from cache, so the browser can restore the scroll position ✅[^D1-n15] |
| `experimental.staleTimes: { dynamic: 30 }` | The Client Cache behaviour from before Next.js 15 comes back ✅[^D1-n15]: the page segment is cached for a period of 30 seconds ✅[^D1-st] | Unchanged ✅[^D1-st] |

In both rows, `loading.js` stays cached for 5 minutes, or for the `staleTimes.static` value ✅[^D1-n15].

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| "The Client Cache keeps dynamic pages for 30 seconds by default" | Not since v15.0.0: the `dynamic` default is 0 seconds ✅[^D1-st] | Next.js 15 set the stale time of Page segments to 0 so the client always reflects the latest Page data on navigation ✅[^D1-n15] |
| `staleTimes` in production | The page does not recommend it for production ✅[^D1-st] | It is experimental; the stable alternative is Cache Components with `use cache` and `cacheLife` ✅[^D1-st] |
| A `cacheLife('seconds')` entry | The blocking-route page's example says Next.js won't prerender it on the server, but the client router can reuse it for up to 30 seconds unless the user refreshes ✅[^D1-br] | The client router enforces at least 30 seconds of `stale` ✅[^D1-cl]; the preset's `expire` of 1 minute excludes it from prerenders ✅[^D1-cl] |
| "`connection()` makes the whole app dynamic" | Wrong: the calling component is excluded from prerendering along with the rest of its output ✅[^D1-conn]; it opts the wrapped subtree into per-request rendering ✅[^D1-bpd] | The nearest `<Suspense>` fallback still goes into the static shell ✅[^D1-conn] |
| Wrapping a `connection()` call in `use cache` | The Cache fix does not apply; use a `<Suspense>` boundary instead ✅[^D1-bpd] | Caching would defeat the purpose of per-request rendering ✅[^D1-bpd] |
| A short `use cache` scope raises the runtime-data message | Set `expire` to at least five minutes, `stale` to at least 30 seconds and `revalidate` above 0, or keep the short lifetime and put the cached work inside `<Suspense>` ✅[^D1-bpr] | Such a scope is treated as runtime data ✅[^D1-bpr] |
| `export const instant = false` to silence the message | Navigations to the route are not instant and the user waits for the full server render before any HTML arrives ✅[^D1-bpd]. It does not clear synchronous IO build errors from calls such as `new Date()`, `Math.random()` and `crypto.randomUUID()` ✅[^D1-mig] | It only disables instant-navigation validation for the segment; it does not disable prerendering ✅[^D1-bpd] |
| One `<Suspense>` around the whole page body | It can pass validation with an empty shell, which defeats instant navigation ✅[^D1-bpd] | A lower boundary keeps more prerendered content visible during the navigation ✅[^D1-bpd] |
| A cookie-dependent `<html lang>` or other root-element attribute | It cannot be wrapped in `<Suspense>`; move the read to a pre-paint client script and add `suppressHydrationWarning` on `<html>` ✅[^D1-bpd] | The document root cannot suspend ✅[^D1-bpd] |
| The blocking-route page versus the 16.3 message pages | The blocking-route page lists `cookies()`, `headers()` and `connection()` under one message and still says "client router cache" ✅[^D1-br]; the 16.3 pages file `await connection()` under uncached data and the request-bound reads under runtime data, with different fixes ✅[^D1-bpd] | Both pages are Rank 1; this doc follows the 16.3 split, where request-bound reads have fixes of their own ✅[^D1-bpd] |
| A `cookies()`, `headers()` or `searchParams` read outside `<Suspense>`, error or insight? Formerly an open conflict; settled for `await cookies()` on next 16.5.2 by the lab run (last column) | Migrating to Cache Components (Rank 1) calls it the `blocking-prerender-runtime` insight ✅[^D1-mig], and says insights do not show in the HTTP response: the route still returns `200` with rendered HTML in development, and the insight appears only in the dev overlay, the dev-server log or the MCP (Model Context Protocol) `get_errors` tool ✅[^D1-mig]. The message pages (Rank 1) call it an error: the blocking-route page lists `cookies()` and `headers()` among its triggers and, for an error that only appears during `next build` (for example in CI, continuous integration), points to `next build --debug-prerender` ✅[^D1-br]; the runtime-data page says the error is part of the Instant Navigations feature introduced in Next.js 16.3 ✅[^D1-bpr] | In the lab run (next 16.5.2 with Turbopack, react 19.3.1, `cacheComponents: true`), an async component that awaited `cookies()` with no `<Suspense>` in the page or the layout made `next build` exit with code 1, after `Route "/cookies-page": Next.js encountered uncached or runtime data during prerendering.` and `Export encountered an error on /cookies-page/page` ✅[^D1-lab]. Under `next dev` the same page answered HTTP 200 with the rendered value, and the dev server logged `Error: Route "/cookies-page": Next.js encountered runtime data during prerendering.` with a code frame pointing at `await cookies()` ✅[^D1-lab]. With the reader wrapped in `<Suspense>`, the build exited with code 0 and listed the route as `◐ (Partial Prerender)` ✅[^D1-lab]. On these versions, then, the page was served with a logged error in development and the build failed. Not run: `headers()` and `searchParams` reads (the dev message names them, with `cookies()` and `params`, as the same runtime data ✅[^D1-lab]), the dev overlay and the MCP `get_errors` tool |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `experimental.staleTimes` | One setting for all routes ✅[^D1-cl] | Experimental and not recommended for production ✅[^D1-st] |
| `cacheLife({ stale })` inside `use cache` | Per-function or per-route control ✅[^D1-cl] | Needs Cache Components ✅[^D1-st]; never below 30 seconds for time-based expiration ✅[^D1-cl] |
| Stream: `<Suspense>` around the read | The static shell ships instantly while the dynamic region streams in ✅[^D1-bpd] | The user sees a loading state for that region on every request ✅[^D1-bpr] |
| Cache: `use cache` on the component or data | The cached response is reused until `cacheLife` revalidates or expires it, or its `cacheTag` is invalidated ✅[^D1-bpd] | Freshness becomes a property of the cache configuration, not the data source ✅[^D1-bpd]; not available for `connection()` ✅[^D1-bpd] |
| Block: `export const instant = false` | For a route that renders per request and has no useful static shell ✅[^D1-bpd] | The navigation blocks until the render completes ✅[^D1-bpd] |
| `io()` instead of `connection()` (with Cache Components) | Also works inside a `"use cache"` scope, where it resolves immediately ✅[^D1-conn] | The page reserves `connection()` for rendering that should wait for a real user request ✅[^D1-conn] |

## [D1] Takeaways
- With Cache Components, set how long the browser reuses data with `cacheLife`'s `stale`, not with the experimental `staleTimes`. [rule-candidate]
- When enabling Cache Components, delete `unstable_noStore()` calls and `dynamic = 'force-dynamic'` exports; where code must wait for a real request, call `connection()` in a component inside `<Suspense>`. [rule-candidate]
- Give every component that reads runtime data or uncached data its own nearby `<Suspense>` boundary; an ancestor boundary can still let client navigations block. [rule-candidate]
- Use `export const instant = false` only for a route with no useful static shell, never to silence the message. [rule-candidate]
- Expect fresh Page data on every `<Link>` navigation since Next.js 15 unless `staleTimes.dynamic` says otherwise.

## [D1] Verification status
- Verified: 102 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] Internationalizing App Router routes with a `[lang]` segment
Doc D2: `knowledge/nextjs/rendering-and-routing/internationalize-routes.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"]

## [D2] Summary
**TL;DR:** The App Router has no built-in internationalization (i18n) routing: `useRouter` no longer returns `locale`, `locales`, `defaultLocale` or `domainLocales` ✅[^D2-arm]. The Next.js guide builds it from ordinary parts: Proxy redirects a request without a supported locale in its path to a prefixed path, every special file sits under `app/[lang]`, and pages load per-locale dictionaries on the server ✅[^D2-i18n]. The guide's `hasLocale` check uses the `in` operator, which a probe showed also accepts inherited names such as `toString` ✅[^probe-02].
**Use this when:** you add locale prefixes such as `/nl/products` to an App Router app, move a Pages Router app with an `i18n` config to the App Router, or a locale check, a Proxy redirect or a static build of locales misbehaves.
**Not this doc:** Proxy in general, its execution order and authorization → `nextjs/build-and-deployment/proxy.md`; dynamic segments and `generateStaticParams` rules → `nextjs/rendering-and-routing/file-conventions-reference.md`; the full investigation → `nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md`.

## [D2] Goal & prerequisites
**End state:** a request for `/products` is redirected to `/<locale>/products`; every page and layout receives `lang` from the URL; pages render text from a server-side dictionary for that locale; the listed locales are generated as static routes.

**Terms.**
- A *locale* is an identifier for a set of language and formatting preferences, usually the user's preferred language and possibly their region; `en-US` is English as spoken in the United States, `nl` is Dutch with no specific region ✅[^D2-i18n].
- *Proxy* is the code in `proxy.js` that runs on the server before a request is completed and can, among other things, redirect it ✅[^D2-proxy]; the guide uses it to redirect by locale ✅[^D2-i18n]. Like a receptionist who reads the visitor's language badge and sends them to the right floor before they reach any office.
- A *dictionary* is an object that maps a key to a localized string, like a phrase book: `{ "products": { "cart": "Add to Cart" } }` in `dictionaries/en.json` ✅[^D2-i18n].
- *Sub-path routing* puts the locale in the path (`/fr/products`); *domain routing* puts it in the host name (`my-site.fr/products`); the guide says routing can be internationalized either way ✅[^D2-i18n]. The steps below use sub-paths.

**Prerequisites:**
- A Next.js 16 App Router app with no `i18n` key in `next.config.js`: built-in i18n features are no longer necessary in the app directory ✅[^D2-arm]. Troubleshooting lists a build error that one report tied to that key.
- The two detection libraries the guide imports, `@formatjs/intl-localematcher` and `negotiator`, and the `server-only` package that its dictionary module imports ✅[^D2-i18n]. For example: `npm install @formatjs/intl-localematcher negotiator server-only`.
- One list of locales. The guide's snippets use three different lists: `['en-US', 'nl-NL', 'nl']` in Proxy, `en` and `nl` dictionaries, and `en-US` and `de` in `generateStaticParams` ✅[^D2-i18n]. The steps below use `en` and `nl` in every file, so the files agree with each other; that choice is this doc's, not the guide's.

## [D2] Steps
1. **Learn how the locale is chosen.** The browser sends the user's language preferences as the `Accept-Language` header, and the guide recommends choosing the locale from it ✅[^D2-i18n]. Its example, with the guide's own values ✅[^D2-i18n]:
   ```js
   import { match } from '@formatjs/intl-localematcher'
   import Negotiator from 'negotiator'

   const languages = new Negotiator({ headers: { 'accept-language': 'en-US,en;q=0.5' } }).languages()
   match(languages, ['en-US', 'nl-NL', 'nl'], 'en-US') // -> 'en-US'
   ```
2. **Create `proxy.js`** in the project root, or inside `src` if the app uses it, at the same level as `app` ✅[^D2-proxy]. The guide's Proxy checks whether the pathname already holds a supported locale; if not, it prefixes the path with the chosen locale and returns `NextResponse.redirect` ✅[^D2-i18n]. Adapted to this doc's list:
   ```js
   // proxy.js
   import { NextResponse } from 'next/server'

   const locales = ['en', 'nl']

   // The guide leaves this body to you: pick a locale from the request,
   // for example with match() as in step 1.
   function getLocale(request) { /* ... */ }

   export function proxy(request) {
     const { pathname } = request.nextUrl
     const pathnameHasLocale = locales.some(
       (locale) => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`
     )
     if (pathnameHasLocale) return

     request.nextUrl.pathname = `/${getLocale(request)}${pathname}`
     return NextResponse.redirect(request.nextUrl) // /products -> /<locale>/products
   }

   export const config = {
     matcher: ['/((?!_next).*)'], // the guide's matcher: skips internal _next paths
   }
   ```
   The guide's matcher skips `_next` paths only ✅[^D2-i18n]; Troubleshooting has the stricter matcher of the Proxy reference page.
3. **Move every special file under `app/[lang]`.** The router then handles the locale as a dynamic segment and forwards `lang` to every layout and page; the root layout can move too, to `app/[lang]/layout.tsx` ✅[^D2-i18n]. A page reads it from `params`, typed with the global `PageProps` helper ✅[^D2-i18n]:
   ```tsx
   // app/[lang]/page.tsx  (/nl/products -> lang is "nl")
   export default async function Page({ params }: PageProps<'/[lang]'>) {
     const { lang } = await params
     // ...
   }
   ```
4. **Add one dictionary file per locale.** The guide's two files ✅[^D2-i18n]: `dictionaries/en.json` with `{ "products": { "cart": "Add to Cart" } }` and `dictionaries/nl.json` with `{ "products": { "cart": "Toevoegen aan Winkelwagen" } }`.
5. **Add the loader `app/[lang]/dictionaries.ts`.** It imports `'server-only'`, loads each locale's JSON (JavaScript Object Notation) file with a dynamic `import()`, and exports `hasLocale` and `getDictionary` ✅[^D2-i18n]:
   ```ts
   import 'server-only'

   const dictionaries = {
     en: () => import('./dictionaries/en.json').then((m) => m.default),
     nl: () => import('./dictionaries/nl.json').then((m) => m.default),
   }

   export type Locale = keyof typeof dictionaries
   export const hasLocale = (locale: string): locale is Locale => locale in dictionaries // see Troubleshooting
   export const getDictionary = async (locale: Locale) => dictionaries[locale]()
   ```
6. **Use the dictionary in a page.** `lang` is typed as `string`, so `hasLocale` narrows it to the supported locales, and `notFound()` renders the not-found UI (user interface) for an unsupported one ✅[^D2-i18n]:
   ```tsx
   // app/[lang]/page.tsx
   import { notFound } from 'next/navigation'
   import { getDictionary, hasLocale } from './dictionaries'

   export default async function Page({ params }: PageProps<'/[lang]'>) {
     const { lang } = await params
     if (!hasLocale(lang)) notFound()
     const dict = await getDictionary(lang)
     return <button>{dict.products.cart}</button>
   }
   ```
   Layouts and pages are Server Components by default, so the translation files do not add to the client-side JavaScript bundle; only the resulting HTML is sent to the browser ✅[^D2-i18n].
7. **Optional: read the locale anywhere on the server with `next/root-params`.** It exports a getter for each dynamic segment above the root layout, so with every route under `app/[lang]`, `lang` is a root parameter; the guide moves the lookup into `getDictionary`, which then takes no argument and calls `notFound()` itself ✅[^D2-i18n]. A file that imports `next/root-params` needs no `import 'server-only'`, because the import already fails at build time in a Client Component ✅[^D2-i18n].
8. **Generate the locales as static routes.** Add `generateStaticParams` to a page or layout; in the root layout it covers the whole app, and the layout sets `<html lang>` from `params` ✅[^D2-i18n]:
   ```tsx
   // app/[lang]/layout.tsx
   export async function generateStaticParams() {
     return [{ lang: 'en' }, { lang: 'nl' }]
   }

   export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
     return <html lang={(await params).lang}><body>{children}</body></html>
   }
   ```

## [D2] Verify
The first two checks were run by the research run of 2026-12-16, each once, on Node.js 24.22.1 (image `node:24.22.1-alpine`, kernel 6.18.58.1-microsoft-standard-WSL2); they test the guide's code with the guide's values, outside Next.js. The other checks were not run.

- **Run:** the guide's pathname check on five paths, `node research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-01.js` from the knowledge-base repository. Expected and observed: `/products->/en-US/products; /nl-NL/products->keep; /nl->keep; /nlx/products->/en-US/nlx/products; /->/en-US/` ✅[^probe-01]. So `/nl` and `/nl-NL/products` pass through, and `/nlx/products` is not mistaken for a `nl` path.
- **Run:** the guide's `hasLocale` on five names, `node research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-02.js`. Observed: `en=true nl=true de=false toString=true constructor=true | hasOwn toString=false` ✅[^probe-02]. A `true` for `toString` means the `in` pitfall of Troubleshooting applies to your loader too.
- **Not run:** with `next dev` running, `curl -i http://localhost:3000/products`. Expected: a redirect to `/<locale>/products`, where `<locale>` is what `getLocale` returned; the guide's comment gives `/products` becoming `/en-US/products` ✅[^D2-i18n].
- **Not run:** `curl -i http://localhost:3000/nl`. Expected: no redirect, because the pathname equals a supported locale and Proxy returns early ✅[^D2-i18n].
- **Not run:** open `/en` and `/nl`. Expected: the button reads `Add to Cart` and `Toevoegen aan Winkelwagen`, and the page source contains `<html lang="en">` and `<html lang="nl">` ✅[^D2-i18n].
- **Not run:** request a CSS (Cascading Style Sheets) file under `/_next/static/` and a file from `public/` that your matcher excludes. Expected: the file itself, not a redirect, because the matcher sets the paths Proxy runs on ✅[^D2-proxy].

## [D2] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `hasLocale('toString')` and `hasLocale('constructor')` return `true` ✅[^probe-02] | The guide's `hasLocale` uses `locale in dictionaries` ✅[^D2-i18n]; `in` also finds names the object inherits ✅[^probe-02] | Check own keys, for example `Object.hasOwn(dictionaries, locale)`, which returned `false` for `toString` in the same run ✅[^probe-02] |
| A locale that Proxy accepts renders the not-found UI | The guide's snippets use three locale lists ✅[^D2-i18n]; a name that is not a dictionary key fails `hasLocale` (the probe returned `false` for `de`) ✅[^probe-02], and the page then calls `notFound()` ✅[^D2-i18n] | Use the same list in `proxy.js`, the dictionary keys and `generateStaticParams` |
| CSS, JavaScript or images stop loading once Proxy redirects | Proxy runs on every request its matcher does not exclude, including `_next/static`, `_next/image` and `public/` assets, and redirects there can block those files ✅[^D2-proxy]; the guide's matcher skips `_next` paths only ✅[^D2-i18n] | Exclude those paths with a negative matcher, as the Proxy reference page advises; its documented matcher excludes `api`, `_next/static`, `_next/image`, `favicon.ico`, `sitemap.xml` and `robots.txt` ✅[^D2-proxy], and another of its examples also excludes files ending in `.png` ✅[^D2-proxy]. Add your own `public/` files the same way |
| After a matcher change, some paths, and the Server Function calls on them, no longer pass through Proxy | A matcher that excludes a path also skips Server Function calls on that path, so a matcher change can silently remove Proxy coverage ✅[^D2-proxy] | After every matcher change, re-check which routes and Server Functions it still covers |
| `next build` fails with "The provided export path '/' doesn't match the '/[lang]/page' page." | One report (a GitHub issue, Rank 6): an `i18n` key in `next.config.js` together with `generateStaticParams` in an App Router page; a contributor still reproduced it on 16.4.0-canary.8 and closed it as a duplicate of #46622, with no fix version stated ✅[^D2-iss] | Remove the `i18n` key: the reporter's build worked once that section was commented out ✅[^D2-iss], and the App Router does not need built-in i18n ✅[^D2-arm] |
| `useRouter()` has no `locale`, `locales`, `defaultLocale` or `domainLocales` | They were removed from the App Router's `useRouter` ✅[^D2-arm] | Read `lang` from `params` (step 3) or from `next/root-params` (step 7) |
| The `lang` getter from `next/root-params` fails in a Client Component, a Server Action or a Route Handler | Root parameter getters run in Server Components and server-side utilities only ✅[^D2-i18n] | Read the locale in a Server Component and pass it down, or read `params` |

## [D2] Takeaways
- Put every special file under `app/[lang]` and read the locale from `params` or `next/root-params`, never from a `next.config` `i18n` key. [rule-candidate]
- Validate a locale against the dictionary's own keys (`Object.hasOwn`), not with `in`. [rule-candidate]
- Keep one locale list for Proxy, the dictionaries and `generateStaticParams`. [rule-candidate]
- Give a redirecting Proxy a matcher that excludes `_next/static`, `_next/image` and public files. [rule-candidate]
- Load dictionaries in Server Components behind `'server-only'`, so translations never reach the client bundle.

## [D2] Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `nextjs/rendering-and-routing/client-cache-and-request-time-data.md`
- `nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run A; raw output in `out/A1-build-no-suspense.txt`, `out/A2-dev-curl.txt`, `out/A2-next-dev-log.txt`, `out/A2-next-dev-stderr.txt` and `out/A3-build-with-suspense.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11, a tiny app with `cacheComponents: true`, `next build`, `next dev` and curl. It showed the build exit code and messages for `await cookies()` without `<Suspense>`, the HTTP status and log of the same page under `next dev`, and the passing build with `<Suspense>`. The `[cache]` and `[block]` fixes, `headers()`, `searchParams` and `next start` were not run. Backs: Edge cases (runtime data outside `<Suspense>`). [^D1-lab]
- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs), 2026. Rank 1. Backs: `staleTimes` keys, defaults, history, experimental status. [^D1-st]
- [connection](https://nextjs.org/docs/app/api-reference/functions/connection) — Vercel (Next.js docs), 2026. Rank 1. Backs: `connection()` purpose, signature, scope, use with Cache Components, `io()`. [^D1-conn]
- [cacheComponents](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents) — Vercel (Next.js docs), 2026. Rank 1. Backs: dynamic by default, the static HTML shell, the flag with `partialPrefetching`. [^D1-cc]
- [cacheLife (docs source at v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel, 2026. Rank 1. Backs: `stale`, the 30-second client minimum, prerender thresholds, relation to `staleTimes`. [^D1-cl]
- [Migrating to Cache Components (docs source at v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel, 2026. Rank 1. Backs: validation, `force-dynamic`, `unstable_noStore`, segment configs, insights, `instant = false`. [^D1-mig]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs), 2026. Rank 1. Backs: what Cache Components expects, triggers, `cacheLife('seconds')` reuse, `--debug-prerender`. [^D1-br]
- [Next.js encountered uncached data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-dynamic) — Vercel (Next.js docs), 2026. Rank 1. Backs: blocking navigations, uncached-data fixes, `connection()` scope, `instant = false`, gotchas. [^D1-bpd]
- [Next.js encountered runtime data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-runtime) — Vercel (Next.js docs), 2026. Rank 1. Backs: runtime versus uncached data, runtime-data fixes, short-cache thresholds. [^D1-bpr]
- [Next.js 15](https://nextjs.org/blog/next-15) — Vercel (Next.js blog), 2024. Rank 1. Backs: the 15.0 change of Page segments' stale time to 0, the `dynamic: 30` opt-in, back/forward and `loading.js` behaviour. [^D1-n15]

### D2: `nextjs/rendering-and-routing/internationalize-routes.md`
- `nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md` — the deep dive this doc was synthesized from.
- [Internationalization](https://nextjs.org/docs/app/guides/internationalization) — Vercel (Next.js docs), 2026. Rank 1. Backs: locale detection, Proxy redirect, `[lang]` routing, dictionaries, `next/root-params`, static params. [^D2-i18n]
- [How to migrate from Pages to the App Router](https://nextjs.org/docs/app/guides/migrating/app-router-migration) — Vercel (Next.js docs), 2026. Rank 1. Backs: built-in i18n not needed in the app directory, `useRouter` values removed. [^D2-arm]
- [proxy.js](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) — Vercel (Next.js docs), 2026. Rank 1. Backs: file location, matcher pitfalls, the documented matcher, Server Function coverage. [^D2-proxy]
- [generateStaticParams breaks build when i18n is defined in next.config.js (issue #55331)](https://github.com/vercel/next.js/issues/55331) — GitHub issue, 2023. Rank 6. Backs: Troubleshooting, the `i18n` build error, one report. [^D2-iss]
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-01.js` — verify probe of the research run of 2026-12-16, run once on Node.js 24.22.1 (`node:24.22.1-alpine`); prints the guide's pathname check for five paths (result in `verdicts/round-2.harness.json` of the same run). [^probe-01]
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-02.js` — verify probe of the same run, run once on Node.js 24.22.1 (`node:24.22.1-alpine`); prints the guide's `hasLocale` for five names and `Object.hasOwn` for `toString`. [^probe-02]
