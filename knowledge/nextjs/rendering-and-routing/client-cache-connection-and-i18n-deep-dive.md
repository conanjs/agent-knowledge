---
schema: deep-dive/v1
topic: nextjs/rendering-and-routing
status: verified
applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: nextjs/rendering-and-routing/client-cache-and-request-time-data.md, on: 2026-12-16 }
  - { path: nextjs/rendering-and-routing/internationalize-routes.md, on: 2026-12-16 }
tags: [nextjs, app-router, client-cache, staletimes, cachelife, connection, cache-components, suspense, instant-navigation, blocking-route, i18n, internationalization, proxy]
ranked-sources: true
---

# Client Cache settings, `connection()`, uncached reads outside `<Suspense>`, and internationalization in Next.js 16

## Summary

**TL;DR:** `staleTimes` is an experimental `next.config` option that caches page segments in the browser's Client Cache, with a `dynamic` default of 0 seconds and a `static` default of 5 minutes; its page names Cache Components with `use cache` and `cacheLife` as the stable alternative ✅[^st]. `connection()` makes rendering wait for a real user request and replaces `unstable_noStore` ✅[^conn]. With Cache Components, a component that awaits per-request data needs a parent `<Suspense>` boundary ✅[^br]; without one, navigations to the route block instead of being instant ✅[^bpd][^bpr]. The App Router guide builds internationalization (i18n) itself: a redirect by locale in Proxy (`proxy.js` in the guide's snippets), every special file under `app/[lang]`, and dictionaries loaded on the server ✅[^i18n].

**Use this when:** you tune how long the browser reuses pages, choose between `connection()`, `unstable_noStore()` and `dynamic = 'force-dynamic'`, read a Cache Components message about uncached or runtime data outside `<Suspense>`, or add locale routing to an App Router app.

**Depth:** `staleTimes` keys, defaults and history, and how they relate to `cacheLife`'s `stale`; `connection()`'s signature, scope and the configs it replaces; what Cache Components expects around per-request reads, the three message pages and their fixes; the Internationalization guide end to end (detection, redirect, `[lang]` routing, dictionaries, `next/root-params`, static params); and the misconceptions around all four.

## 1. Mental model

**The problem.** Four questions sit where Next.js decides what to render ahead of time and what to render per request: how long the browser may reuse a page it already holds, how a component says "render me only for a real visitor", what happens when such a per-request read has no fallback, and how to serve one route tree in several languages.

**The thesis.** With Cache Components, data fetching is dynamic by default: Next.js prerenders a static HTML shell, serves it immediately, and streams the dynamic content into it when ready ✅[^cc]. `connection()` marks where prerendering stops, a `<Suspense>` fallback is what gets prerendered in place of the per-request part, the Client Cache decides how long the browser reuses what it received, and locale routing is ordinary routing with a `[lang]` segment.

**Analogy.** A restaurant that plates the cold starters before opening (the static shell) and cooks the main course only when a guest orders (request time). `connection()` is the note "cook to order" on a dish. A `<Suspense>` fallback is the bread basket put on the table while the dish cooks; without it the guest waits at the door until the whole meal is ready (a blocking navigation). The Client Cache is the plate in front of the guest: the stale time is how long they eat from it before asking the kitchen again. Internationalization is a menu printed in several languages, with the host at the door (Proxy) sending each guest to the right one.

**Scope.** The App Router in Next.js 16.x, docs read at 16.5.2. Out of scope: `use cache` and revalidation mechanics, Proxy in general, CDN caching, and the upgrade from 15 (see Related).

## 2. Concept architecture

- **Client Cache:** the cache in which `staleTimes` caches page segments; `staleTimes` sets its times globally for all routes, `cacheLife`'s `stale` per function or per route ✅[^st][^cl].
- **Cache Components (`cacheComponents`):** a top-level flag since 16.0.0 that controls the former `ppr`, `useCache` and `dynamicIO` flags as one configuration, and it makes Partial Prerendering (PPR) the default behavior of the App Router ✅[^cc].
- **`connection()`:** a function from `next/server` that indicates rendering should wait for an incoming user request ✅[^conn].
- **Runtime data and uncached data:** the 16.3 message pages call reads of `cookies()`, `headers()`, `params` or `searchParams` runtime data, and `fetch()`, database calls and `await connection()` uncached data, each with its own fixes ✅[^bpr].
- **Instant navigation validation:** with Cache Components, Next.js validates in development whether navigating into each route renders instantly, and surfaces the code that would block it ✅[^mig].
- **Internationalization pieces:** a locale (an identifier for a set of language and formatting preferences, for example `en-US`), the `Accept-Language` request header, Proxy, the `app/[lang]` dynamic segment and per-locale dictionaries ✅[^i18n].

## 3. How it works

### 3.1 The Client Cache and its stale times

1. `staleTimes` has two properties, `static` and `dynamic`, each a time period in seconds based on the type of link prefetching. `dynamic` applies when the page is neither statically generated nor fully prefetched; `static` applies to statically generated pages, to `<Link>` with `prefetch` set to `true`, and to `router.prefetch` ✅[^st].
2. Loading boundaries are reusable for the `static` period; shared layouts are still not refetched on every navigation, and back/forward caching is unchanged ✅[^st].
3. With Cache Components, `cacheLife`'s `stale` is how long the client can use cached data without checking the server; the server sends it in the `x-nextjs-stale-time` response header, and the client router enforces a minimum of 30 seconds, for time-based expiration only, so prefetched links stay usable ✅[^cl].
4. An omitted `stale` takes the `default` profile's 5 minutes, and updating `staleTimes.static` also updates the `default` profile's `stale` ✅[^cl].
5. A short lifetime also changes what is prerendered: `revalidate` of 0 or `expire` under 5 minutes is excluded from prerenders; `stale` under 30 seconds is excluded from prerenders; `stale` of 30 seconds to under 5 minutes is prerendered but kept out of the route's App Shell ✅[^cl].

### 3.2 `connection()`

1. Rendering stops prerendering at `await connection()`, and any component that calls a function awaiting it is excluded from prerendering along with the rest of its output ✅[^conn].
2. With Cache Components, the nearest `<Suspense>` boundary's fallback is prerendered into the static shell, and the code after `connection()` runs at request time ✅[^conn].
3. Caching does not fix a `connection()` call: its point is to opt the wrapped subtree into per-request rendering, so the fix is a `<Suspense>` boundary ✅[^bpd].

### 3.3 Per-request reads under Cache Components

1. Next.js expects a parent `<Suspense>` boundary around any component that awaits data accessed on every user request, so that it can show a fallback, and it treats any asynchronous data as per-request unless it is cached with `"use cache"` ✅[^br].
2. Usual triggers without that boundary: awaiting `params` in a Page or Layout or `searchParams` in a Page; calling `cookies()`, `headers()` or `connection()`; fetching data not cached with `"use cache"` ✅[^br].
3. Next.js then cannot prerender the part of the tree that depends on it, so navigations to the route block instead of being instant. An ancestor boundary can let the initial route prerender, yet on a later client navigation the content without a closer boundary delays the route update ✅[^bpd][^bpr].
4. A `use cache` scope counts as runtime data when its `expire` is under five minutes, its `stale` under 30 seconds, or its `revalidate` is 0 ✅[^bpr].

### 3.4 Internationalization, request by request

1. The browser sends the user's language preferences as the `Accept-Language` header, and the guide recommends choosing the locale from them ✅[^i18n].
2. Proxy checks whether the pathname already holds a supported locale; if it does not, Proxy prefixes the path with the chosen locale and returns `NextResponse.redirect` ✅[^i18n].
3. Every special file sits under `app/[lang]`, so the router forwards `lang` to every layout and page; the page narrows it with `hasLocale`, calls `notFound()` for an unsupported locale, and loads the dictionary with `getDictionary`, which, as layouts and pages are Server Components by default, adds nothing to the client-side JavaScript bundle ✅[^i18n].

## 4. Worked examples

### 4.1 `staleTimes` from the docs

The staleTimes page enables the option under `experimental` with `dynamic: 30` and `static: 180` ✅[^st]:

```js
// next.config.js
const nextConfig = {
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
}
module.exports = nextConfig
```

The Next.js 15 post gives `dynamic: 30` alone as the way to opt back into the Client Cache behavior from before version 15 ✅[^n15].

### 4.2 `connection()` before a random value

```tsx
import { connection } from 'next/server'

async function getRandomValue() {
  await connection() // prerendering stops here
  return Math.random()
}
```

The page's second example: a `better-sqlite3` query completes during prerendering unless `await connection()` comes before it, which makes it wait for an incoming request ✅[^conn].

### 4.3 Awaited `params` outside `<Suspense>`, and its fixes

`const { id } = await params` directly in `app/product/[id]/page.js` is a common trigger; the page's fix moves that `await` and the database read into a `ProductDetails` child wrapped in `<Suspense fallback={<p>Loading product...</p>}>`, and when the whole page depends on `params`, a `loading.js` file is the simpler alternative. In `app/blog/[slug]/page.js`, a `generateStaticParams` returning `[{ slug: 'hello-world' }]` provides sample values for build-time validation, which makes `await params` without `<Suspense>` valid ✅[^br].

### 4.4 A locale redirect

With `accept-language: 'en-US,en;q=0.5'`, locales `['en-US', 'nl-NL', 'nl']` and default `'en-US'`, the guide's `match(languages, locales, defaultLocale)` returns `'en-US'`, and its Proxy turns an incoming `/products` into a redirect to `/en-US/products` ✅[^i18n].

The guide's pathname check, run on its own:

```js verify id=probe-01 runtime=node24 expect="stdout:/products->/en-US/products; /nl-NL/products->keep; /nl->keep; /nlx/products->/en-US/nlx/products; /->/en-US/"
const locales = ['en-US', 'nl-NL', 'nl']
const hasLocale = (pathname) =>
  locales.some((locale) => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`)
const out = ['/products', '/nl-NL/products', '/nl', '/nlx/products', '/'].map((p) =>
  `${p}->${hasLocale(p) ? 'keep' : `/en-US${p}`}`)
console.log(out.join('; '))
```

On Node.js 24.22.1 (`node:24.22.1-alpine`, kernel 6.18.58.1-microsoft-standard-WSL2), the check kept `/nl-NL/products` and `/nl`, and sent `/products`, `/nlx/products` and `/` to `/en-US/products`, `/en-US/nlx/products` and `/en-US/` ✅[^probe-01].

### 4.5 Locales built statically

In `app/[lang]/layout.tsx`, `generateStaticParams` returns `[{ lang: 'en-US' }, { lang: 'de' }]`, and the root layout renders `<html lang={(await params).lang}>` ✅[^i18n].

## 5. Reference & invariants

### 5.1 `staleTimes` (`experimental.staleTimes`)

| Key | Applies to | Default |
|---|---|---|
| `dynamic` | pages neither statically generated nor fully prefetched | 0 seconds (not cached) |
| `static` | statically generated pages, `<Link prefetch={true}>`, `router.prefetch` | 5 minutes |

- The table's keys and defaults are the page's, and the page marks the feature experimental, subject to change and not recommended for production ✅[^st].
- History: experimental since v14.2.0; v15.0.0 changed the `dynamic` default from 30 seconds to 0 ✅[^st].

### 5.2 `cacheLife`'s `stale`

- Unit seconds (`cacheLife({ stale: 300 })` is 5 minutes); preset `default` has `stale` 5 minutes, `revalidate` 15 minutes, `expire` never, and preset `seconds` has `stale` 30 seconds, `revalidate` 1 second, `expire` 1 minute ✅[^cl].
- Of the presets, only `seconds` falls under a prerender threshold: its `expire` of 1 minute excludes it from prerenders ✅[^cl].

### 5.3 `connection()`

- Type `function connection(): Promise<void>`: no parameters, and the promise is not meant to be consumed. Introduced in v15.0.0-RC, stable in v15.0.0 ✅[^conn].
- It replaces `unstable_noStore`, and is only necessary when dynamic rendering is required and common Request-time APIs are not used ✅[^conn].
- With Cache Components, place the calling component inside a `<Suspense>` boundary, directly or through an ancestor such as `loading.js`; prefer `io()` to exclude content from the static shell (it also resolves immediately inside a `"use cache"` scope), and reach for `connection()` only when rendering should wait for a real user request ✅[^conn].

### 5.4 Cache Components

- Set `cacheComponents: true` in `next.config.ts` together with `partialPrefetching`, explicitly, since leaving it unset logs a warning; `false` is only for migrating an app that adopted Cache Components before Partial Prefetching, and both options go away in the next major release ✅[^cc].
- It requires the Node.js runtime and does not support the `runtime` route segment config: remove any `runtime` export ✅[^cc].
- `dynamic`, `revalidate` and `fetchCache` segment configs are replaced by `use cache` and `cacheLife`, and segments that still export them error once the flag is on; `dynamic = 'force-dynamic'`: remove it, because uncached data and Request-time APIs already run at request time; `unstable_noStore`: not needed, because nothing is cached without `use cache`; to force request time, call `connection()` before the work and wrap it in `<Suspense>` ✅[^mig].

### 5.5 Rules for per-request data

- Data used while fully or partially prerendering: you must cache it with `"use cache"`; data needed on every request: you must provide a fallback UI with `<Suspense>`, anywhere from just above the component to the Root Layout ✅[^br].
- Fix cards: uncached data offers Stream (wrap in or move into `<Suspense>`), Cache (cache the component or data) and Block (`export const instant = false`) ✅[^bpd]; runtime data offers Stream and Block ✅[^bpr].
- For a short cache that caused the runtime-data message: set `expire` to at least five minutes, `stale` to at least 30 seconds and `revalidate` above 0, or keep it short and put the cached work inside `<Suspense>` ✅[^bpr].
- Validation runs by default in Cache Components apps; `export const instant = false` opts out one segment, and `experimental.instantInsights.validationLevel: 'manual-warning'` limits it app-wide to segments that export `instant` ✅[^bpd].

### 5.6 Internationalization guide

- Detection libraries: `@formatjs/intl-localematcher` (`match`) and `negotiator`; routing by sub-path (`/fr/products`) or domain (`my-site.fr/products`); a Proxy matcher `'/((?!_next).*)'` that skips internal `_next` paths; `app/[lang]/dictionaries.ts` imports `'server-only'` and loads each locale's JSON with a dynamic `import()` ✅[^i18n].
- `next/root-params` exports a getter for each dynamic segment above the root layout, and a file importing it needs no `'server-only'`; the getters run in Server Components and server-side utilities, not in Client Components, Server Actions or Route Handlers ✅[^i18n].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "The Client Cache keeps dynamic pages for 30 seconds by default"

**False.** 30 seconds was the `dynamic` default until v15.0.0 changed it to 0 seconds ✅[^st]; Next.js 15 set the stale time of Page segments to 0 so the client always reflects the latest data of the Page components a navigation activates, while back/forward navigation still restores from cache ✅[^n15]. **Harm:** code that expects a copy of a dynamic page up to 30 seconds old gets the latest Page data on each navigation instead, and getting the old behavior back takes `staleTimes.dynamic: 30` ✅[^n15]. **Instead:** use Cache Components with `use cache` and `cacheLife`, the stable alternative the staleTimes page names ✅[^st].

Two mechanisms are easy to mix up here: the client router enforces at least 30 seconds of `stale` for `cacheLife` ✅[^cl], and the blocking-route page's example says a `cacheLife('seconds')` entry is not prerendered on the server but the client router can reuse it for up to 30 seconds unless the user refreshes ✅[^br].

### 6.2 Misconception: "The App Router has built-in i18n routing like the Pages Router"

**False.** The App Router's `useRouter` no longer returns `locale`, `locales`, `defaultLocale` or `domainLocales`, because built-in i18n features are no longer necessary in the app directory ✅[^arm]. **Harm:** in one report, keeping the `i18n` key in `next.config.js` while an App Router page uses `generateStaticParams` failed `next build` with "The provided export path '/' doesn't match the '/[lang]/page' page.", and the build worked once the `i18n` section was commented out. A contributor still reproduced it on 16.4.0-canary.8 and closed it as a duplicate of #46622, with no fix version stated ✅[^iss]. **Instead:** follow the guide's `[lang]` and Proxy pattern (§3.4).

### 6.3 Misconception: "`connection()` opts the whole app into dynamic rendering"

**False.** The component that calls it is excluded from prerendering along with the rest of its output ✅[^conn], and it opts the wrapped subtree into per-request rendering ✅[^bpd]. **Harm:** treating the route as dynamic anyway and skipping the boundary costs the instant navigation: with Cache Components, without a boundary, navigations to the route block ✅[^conn]. **Instead:** wrap the calling component in `<Suspense>` (§5.3).

### 6.4 ⚖️ open conflict: is a runtime-data read outside `<Suspense>` an error or an insight, and when does it show?

- Migrating to Cache Components (Rank 1): accessing `cookies()`, `headers()` or `searchParams` outside `<Suspense>` surfaces the `blocking-prerender-runtime` **insight** ✅[^mig]; insights do not change the HTTP response, so the route still returns `200` with rendered HTML in dev, and the insight appears only in the dev overlay, the dev-server log or the MCP `get_errors` tool ✅[^mig].
- The message pages (Rank 1) call it an **error**: blocking-route lists `cookies()` and `headers()` among its triggers and says that if the error only appears during `next build`, for example in CI, `next build --debug-prerender` gives prerender stack traces ✅[^br]; the runtime-data page says "This error is part of the Instant Navigations feature introduced in Next.js 16.3" ✅[^bpr].

No saved page shows the `next build` output for this case or says whether the build exits with a failure, so this doc takes no side.

Lab observation since (next 16.5.2, `await cookies()` without `<Suspense>`: `next build` exited with code 1, `next dev` answered HTTP 200 and logged the error): see [client-cache-and-request-time-data.md](client-cache-and-request-time-data.md), Edge cases, and `research/nextjs/lab-gaps-2026-12-16/README.md`, run A.

### 6.5 Two pages, two groupings

The blocking-route page puts `cookies()`, `headers()` and `connection()` under one message ✅[^br], while the 16.3 pages file `await connection()` under uncached data and the request-bound reads under runtime data, with different fixes ✅[^bpd]. The blocking-route page still says "client router cache" ✅[^br].

### 6.6 `instant = false` is an escape hatch, not a fix

Don't use it to dismiss the error: navigations to the route are not instant and the user waits for the full server render before any HTML arrives; it does not disable prerendering either, only instant-navigation validation for the segment ✅[^bpd]. It also does not clear synchronous IO build errors such as `new Date()`, `Math.random()` and `crypto.randomUUID()` ✅[^mig].

### 6.7 Other pitfalls with `<Suspense>` placement

- A boundary around the whole page body can pass validation with an empty shell, which defeats instant navigation ✅[^bpd].
- `<html lang>` and other root-element attributes cannot be wrapped in `<Suspense>`; a cookie-dependent value there belongs in a pre-paint client script, with `suppressHydrationWarning` on `<html>` ✅[^bpd].

### 6.8 Pitfalls of a locale redirect in Proxy

- Without a matcher, Proxy runs on every request, including `_next/static`, `_next/image` and `public/` assets, and redirects can block CSS, JS or images from loading; the proxy page's documented matcher excludes `api`, `_next/static`, `_next/image`, `favicon.ico`, `sitemap.xml` and `robots.txt` ✅[^proxy]. The i18n guide's matcher skips `_next` paths only ✅[^i18n].
- A matcher that excludes a path also skips Server Function calls on it, so a matcher change can silently remove Proxy coverage ✅[^proxy].
- The guide's snippets use three locale lists: `['en-US', 'nl-NL', 'nl']` in Proxy, `en` and `nl` dictionaries, and `en-US` and `de` in `generateStaticParams` ✅[^i18n]. Its `hasLocale` uses the `in` operator:

```js verify id=probe-02 runtime=node24 expect="stdout:en=true nl=true de=false toString=true constructor=true | hasOwn toString=false"
const dictionaries = {
  en: () => Promise.resolve({ products: { cart: 'Add to Cart' } }),
  nl: () => Promise.resolve({ products: { cart: 'Toevoegen aan Winkelwagen' } }),
}
const hasLocale = (locale) => locale in dictionaries
const r = ['en', 'nl', 'de', 'toString', 'constructor'].map((l) => `${l}=${hasLocale(l)}`)
console.log(`${r.join(' ')} | hasOwn toString=${Object.hasOwn(dictionaries, 'toString')}`)
```

On Node.js 24.22.1 (`node:24.22.1-alpine`, kernel 6.18.58.1-microsoft-standard-WSL2), that check returned `false` for `de` and `true` for `toString` and `constructor`, names the object inherits, while `Object.hasOwn` returned `false` for `toString` ✅[^probe-02].

## References

- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs), 2026. Rank 1. Backs: `staleTimes` keys, defaults, history, experimental status. [^st]
- [connection](https://nextjs.org/docs/app/api-reference/functions/connection) — Vercel (Next.js docs), 2026. Rank 1. Backs: `connection()` purpose, signature, scope, use with Cache Components. [^conn]
- [Internationalization](https://nextjs.org/docs/app/guides/internationalization) — Vercel (Next.js docs), 2026. Rank 1. Backs: locale detection, Proxy redirect, `[lang]` routing, dictionaries, `next/root-params`, static params. [^i18n]
- [cacheComponents](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents) — Vercel (Next.js docs), 2026. Rank 1. Backs: the flag, `partialPrefetching`, the runtime requirement, PPR by default. [^cc]
- [cacheLife (docs source at v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel, 2026. Rank 1. Backs: `stale`, presets, the 30-second client minimum, prerender thresholds, relation to `staleTimes`. [^cl]
- [Migrating to Cache Components (docs source at v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel, 2026. Rank 1. Backs: validation, `force-dynamic`, `unstable_noStore`, segment configs, insights, `instant = false`. [^mig]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs), 2026. Rank 1. Backs: what Cache Components expects, triggers, fixes, `generateStaticParams` samples. [^br]
- [Next.js encountered uncached data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-dynamic) — Vercel (Next.js docs), 2026. Rank 1. Backs: blocking navigations, uncached-data fixes, `connection()` scope, `instant = false`, gotchas. [^bpd]
- [Next.js encountered runtime data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-runtime) — Vercel (Next.js docs), 2026. Rank 1. Backs: runtime versus uncached data, runtime-data fixes, short-cache thresholds. [^bpr]
- [Next.js 15](https://nextjs.org/blog/next-15) — Vercel (Next.js blog), 2024. Rank 1. Backs: the 15.0 change of Page segments' stale time to 0, the `dynamic: 30` opt-in, the older cache name. [^n15]
- [How to migrate from Pages to the App Router](https://nextjs.org/docs/app/guides/migrating/app-router-migration) — Vercel (Next.js docs), 2026. Rank 1. Backs: built-in i18n not needed in the app directory. [^arm]
- [proxy.js](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) — Vercel (Next.js docs), 2026. Rank 1. Backs: matcher pitfalls, Server Function coverage. [^proxy]
- [generateStaticParams breaks build when i18n is defined in next.config.js (issue #55331)](https://github.com/vercel/next.js/issues/55331) — GitHub issue, 2023. Rank 6. Backs: §6.2 harm, one report. [^iss]
- `probes/probe-01.js` — verify, Node.js 24.22.1 (`node:24.22.1-alpine`), prints the guide's pathname check for five paths. [^probe-01]
- `probes/probe-02.js` — verify, Node.js 24.22.1 (`node:24.22.1-alpine`), prints the guide's `hasLocale` for five names and `Object.hasOwn` for `toString`. [^probe-02]

## Related

- `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md` — `<Link>`, prefetch values, the Client Cache in outline.
- `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md` — prerendering versus dynamic rendering, the static shell.
- `knowledge/nextjs/rendering-and-routing/file-conventions-reference.md` — dynamic segments, `generateStaticParams`, `dynamicParams`.
- `knowledge/nextjs/data-and-caching/caching-layers.md` and `knowledge/nextjs/data-and-caching/caching-and-revalidation-reference.md` — the caching layers, `cacheLife`, Client Cache invalidation.
- `knowledge/nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` — removing `force-dynamic` and `unstable_noStore()`.
- `knowledge/nextjs/build-and-deployment/proxy.md` — `proxy.ts`, its matcher and execution order.
- `knowledge/nextjs/learning-path.md` — stages 4 and 8, which now point to the docs synthesized from this deep dive.
