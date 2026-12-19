---
schema: knowledge-doc/v1
type: concept
topic: nextjs/data-and-caching
status: verified
applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, caching, memoization, use-cache, cache-components, data-cache, static-shell, partial-prerendering, client-cache]
derived-from: [nextjs/data-and-caching/data-and-caching-deep-dive.md]
ranked-sources: true
---

# Caching layers in Next.js 16

## Summary
**TL;DR:** Between a data source and the browser, Next.js 16 can keep a result in five places: memoization within one render, a `use cache` entry (with Cache Components), the previous model's `fetch` Data Cache, the prerendered static shell, and the Client Cache in the browser. With Cache Components, caching is entirely opt-in and all dynamic code runs at request time by default ✅[^next16]; without it, `fetch` requests are still not cached by default and a request opts in with `cache: 'force-cache'` ✅[^prev-model].
**Use this when:** a page shows old data and you need to know which layer kept it, you choose between `use cache`, React `cache` and no cache, you read docs or code written for Next.js 14 or 15, or you decide whether a cached result survives a serverless instance or a deploy.
**Not this doc:** making a cached result fresh again → `nextjs/data-and-caching/revalidation.md`; exact defaults, profile values and limits → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; cache handlers and several server instances → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`; how a route is rendered and streamed → `nextjs/rendering-and-routing/`.

## Problem
"Is this cached?" has no single answer in Next.js, because several layers can each hold a copy, each with its own owner, scope and lifetime. The defaults also changed twice: Next.js 15 stopped caching `fetch` requests by default ✅[^upgrade-15], and Next.js 16 documents two models side by side, Cache Components (enabled with `cacheComponents: true`) on the main Caching page and the "Previous Model" in a separate guide ✅[^caching]. Advice written for one version or one model is wrong for the other.

## Mental model
**Analogy:** a restaurant. A cook who needs the same sauce three times during one order makes it once (memoization: it ends with the order). The kitchen fridge holds dishes prepared ahead, each with a use-by label (`use cache` entries: each kitchen has its own fridge unless the chain pays for a shared cold store). The cold starter already standing on every table before a guest sits down is the static shell. The waiter's notepad, which remembers what a table was already served, is the Client Cache: it belongs to one guest's visit and is thrown away when they leave.

**Artifact:** one function, cached at the data level, from the official Caching page ✅[^caching]:
```ts
// app/lib/data.ts — requires cacheComponents: true in next.config.ts
import { cacheLife } from 'next/cache'

export async function getUsers() {
  'use cache'          // layer 2: keep the return value between requests
  cacheLife('hours')   // how long each copy stays fresh
  return db.query('SELECT * FROM users')
}
```
Terms used below: **RSC Payload** (React Server Components Payload) is the serialized result of rendering Server Components; **PPR** is Partial Prerendering; **CDN** is a content delivery network; **ISR** is Incremental Static Regeneration.

## How it works
The layers, in the order a value passes them on its way from the data source to the screen:

| # | Layer (Next.js 16 name) | Owner and place | Scope |
|---|---|---|---|
| 1 | Memoization | Next.js for `fetch`, React `cache` for anything else; server memory | One render pass (request) |
| 2 | `use cache` entry | Next.js with Cache Components; a cache handler, in memory by default | Across requests, until it revalidates |
| 3 | `fetch` Data Cache and `unstable_cache` | Next.js, previous model | Across requests, deployments and serverless instances |
| 4 | Static shell | Next.js prerender; disk or the platform's storage, servable from a CDN | One deployment |
| 5 | Client Cache | Next.js router; browser memory | Until its stale time passes or the page is refreshed |

1. **Memoization.** Calling the same function several times during a render pass (request) executes it once: `fetch` GET requests with the same URL and options are memoized automatically across Server Components, layouts, pages and `generateMetadata`/`generateStaticParams`, but not in Route Handlers, which are not part of the React component tree; for non-`fetch` work the glossary points to React's `cache` function ✅[^glossary]. `React.cache` is scoped to the current request only, with no sharing between requests ✅[^fetching]. This layer never makes a second request faster; it only removes duplicates inside one.
2. **`use cache` (Cache Components).** `use cache` is a Cache Components feature, turned on with `cacheComponents` in `next.config.ts`; it marks a route, a React component or a function as cacheable, and the function or component must be `async` ✅[^use-cache]. The first call with a given set of inputs runs the body and stores the output; every later call with the same inputs reuses it, within a render pass and across requests, for as long as the entry lasts ✅[^use-cache]. Arguments and values captured from parent scopes become part of the cache key automatically, so different inputs produce separate entries ✅[^caching]. By default the result stays in a per-instance, in-memory store that is ephemeral on serverless; `use cache: remote` moves it to a durable cache handler shared across instances ✅[^caching]. `use cache: private` gives a lifetime to a function that reads `cookies`, `headers` or `searchParams` directly, and its results live only in the browser ✅[^caching].
3. **The previous model's `fetch` Data Cache.** Without Cache Components, a `fetch` request is cached when it sets `cache: 'force-cache'`, and `unstable_cache` caches the result of database queries and other async functions that do not use `fetch` ✅[^prev-model]. This cache persists responses across deployments and across serverless instances; `use cache` defaults to in-memory storage, so its entries are discarded when the serverless instance is destroyed ✅[^migrating]. Existing `fetch` and `unstable_cache` caching keeps working after Cache Components is enabled ✅[^migrating].
4. **The static shell.** At build time Next.js renders the route's component tree: a `use cache` result is included in the static shell as long as its lifetime is not too short, and a `<Suspense>` fallback is included while its content streams at request time ✅[^caching]. The shell is HTML for initial page loads plus a serialized RSC Payload for client-side navigation; the approach is called Partial Prerendering and is the default behaviour with Cache Components ✅[^caching]. Every produced static shell can be served directly from a CDN, without going through to the upstream server ✅[^caching].
5. **The Client Cache.** An in-memory cache in the browser that stores the RSC Payload of visited and prefetched routes; layouts and loading states are served from it without a server request, pages are not cached by default but are reused during browser back/forward navigation, and it is cleared on page refresh ✅[^glossary]. Its duration is set with `staleTimes` globally, or per route with the `stale` property of `cacheLife`, which the glossary recommends ✅[^glossary].
6. **One output, three copies.** A cached function's output is serialized into an RSC payload; Next.js renders it into HTML, keeps it in a server or remote store, or sends it to the browser, and `cacheLife` sets how long each copy stays fresh ✅[^caching]. So layers 2, 4 and 5 are often the same value at three addresses.
7. **What is cached by default, by version.** The upgrade guide to 15 describes the change from 14 in these words: `fetch` requests are "no longer cached by default", `GET` functions in Route Handlers are no longer cached by default, and page segments are no longer reused from the Client Cache on `<Link>` or `useRouter` navigation ✅[^upgrade-15]. In 16 without Cache Components, `fetch` requests are not cached by default ✅[^prev-model]. In 16 with Cache Components, fetches are uncached unless they run inside a `use cache` scope ✅[^migrating]. The full matrix is in `nextjs/data-and-caching/caching-and-revalidation-reference.md`.

## Worked example
The `/blog` page of the official Caching page, with `cacheComponents: true` ✅[^caching]. It has three parts:

| Part | Code | Layer it ends in |
|---|---|---|
| `<header>` with a title and links | Plain JSX | Static shell |
| `<BlogPosts />` | `'use cache'`, `cacheLife('hours')`, `cacheTag('posts')`, then `fetch('https://api.vercel.app/blog')` | `use cache` entry, static shell, Client Cache |
| `<UserPreferences />` inside `<Suspense fallback={<p>Loading your preferences...</p>}>` | Reads `cookies()` | None: rendered per request |

The `hours` profile means `stale` 5 minutes, `revalidate` 1 hour, `expire` 1 day ✅[^cachelife]. One possible day, with a build at 09:00:

1. **09:00, `next build`.** The header and the blog posts become part of the static shell, along with the fallback for the preferences ✅[^caching].
2. **09:30, a direct visit.** The visitor gets the shell's HTML; the preferences stream in at request time. Reading `cookies()` here does not opt the whole route into dynamic rendering, the way the previous rendering model did ✅[^caching].
3. **09:31, a client navigation to the page.** The payload is included in the RSC sent for a client navigation or prefetch, and the browser keeps it fresh for its `stale` window ✅[^caching], here 5 minutes; during that time the client-side router displays cached content immediately without any network request ✅[^cachelife].
4. **10:05, another visit (past `revalidate`).** The server serves the cached version immediately, regenerates the content in the background and updates the cache ✅[^cachelife].
5. **The next day at 11:00, after a day with no traffic (past `expire`).** The server regenerates the content synchronously on this request ✅[^cachelife].

**The defaults of How it works §7, counted.** A lab run of 2026-12-16 on next 16.5.2 (Turbopack) and react 19.3.1 sent 3 requests to a page under one `next start` process and counted the hits on the upstream server that the page fetches from ✅[^lab]. These are observations on these versions, not general rules:

| Config | Page | Upstream hits for 3 requests |
|---|---|---|
| No `cacheComponents` | `await connection()`, then `fetch(upstream)` with no options | 3 ✅[^lab] |
| `cacheComponents: true` | `<Suspense>` around a component that awaits `connection()` and then calls an `async` function whose first statement is `'use cache'` and that does the `fetch` | 1 ✅[^lab] |
| `cacheComponents: true` (control) | The same page, with the `fetch` not inside a `'use cache'` function | 3 ✅[^lab] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `use cache` on serverless, default handler | Entries typically do not persist across requests, so a cached function may run again on each request; build-time caching works normally ✅[^use-cache] | Each request can be a different instance, and the default store is in memory ✅[^use-cache] |
| A hosting provider replaced the default handler | Some providers do not store `use cache` output at runtime: values computed during prerendering are reused, values computed at request time are not ✅[^use-cache] | The handler is the provider's choice; the docs say to check its documentation ✅[^use-cache] |
| A new deploy | Prerendered output and the in-memory store start again: both are scoped to a single deployment ✅[^caching] | Entries in a durable cache handler can carry over while the cached function's code is unchanged, in production builds with Turbopack; with webpack they are scoped to a single deployment ✅[^caching] |
| A cached function with a very short lifetime | It is left out of prerenders and resolved at request time: `revalidate` of `0`, `expire` under 5 minutes, or `stale` under 30 seconds ✅[^cachelife] | For `stale`, the stated reason is that a prefetch would expire before the user could click ✅[^cachelife] |
| `cookies()`, `headers()` or `searchParams` read inside `use cache`, even through a helper | The `next-request-in-use-cache` error; on a dynamically rendered route it surfaces when the route runs, so the code can pass `next build` and fail under `next start` ✅[^use-cache] | The restriction follows the call stack; the docs say to read these values outside the cached scope and pass them as arguments ✅[^use-cache] |
| A value stored with `React.cache` outside a `use cache` function | It is not visible inside: `React.cache` operates in an isolated scope inside `use cache` boundaries ✅[^use-cache] | To pass data into a `use cache` scope, use function arguments ✅[^use-cache] |
| Draft Mode is enabled | All cached functions and components re-execute on every request and results are not saved to the cache ✅[^use-cache] | This keeps draft content always fresh without changes to the caching code ✅[^use-cache] |
| A cached component gated behind request data (it receives a session id as a prop) | It is not added to the prerendered static shell; it is cached at runtime instead ✅[^caching] | It is gated behind request data ✅[^caching] |
| Bots and crawlers that cannot handle streamed metadata | Next.js detects them by user agent, skips the static shell and renders the page dynamically at request time ✅[^caching] | They need the metadata inside `<head>`; data sources used at build time must then be available at request time too ✅[^caching] |
| The same deduplication in a Route Handler | `fetch` is not memoized there ✅[^glossary] | Route Handlers are not part of the React component tree ✅[^glossary] |
| A proxy that sends a request to the cached route only when it carries no cookies | In one audit this sent effectively 100% of real users to dynamic rendering of a page that was already cached, because real visitors always carry cookies (consent, locale, analytics) ✅[^antipatterns] (Rank 1) | Its rule: only inputs that change the rendered document belong in the cache key or in a bypass condition, and preview, auth and cart data are never cached ✅[^antipatterns] |
| `cacheComponents: true` with no `partialPrefetching` option | In the lab run on next 16.5.2, `next build` and `next start` both printed a warning, not an error, and the build passed: "`cacheComponents` is enabled without a corresponding `partialPrefetching` option. Set `partialPrefetching` to either `true` or `false`." ✅[^lab] | The warning's own text: "New projects should enable both Cache Components and Partial Prefetching."; the lab did not set the option ✅[^lab] |
| Which APIs count as reading the request (formerly an open conflict; settled for v16.5.2 by the source) | The glossary's "Request-time APIs" are `cookies()`, `headers()`, `searchParams` and `draftMode()` ✅[^glossary] (Rank 1). The Caching page's "runtime APIs" are `cookies`, `headers`, `searchParams` and `params` ✅[^caching] (Rank 1). In the v16.5.2 source, during a Cache Components prerender `cookies()` and `headers()` return a promise that never resolves ✅[^src-cookies][^src-headers], `searchParams` always does the same ✅[^src-search-params], `params` resolves when every param is static and never resolves only when a param is a fallback param (not known at build time) ✅[^src-params], and `draftMode()` returns a disabled draft mode, with only `enable()` and `disable()` tracked as dynamic ✅[^src-draft-mode] | Neither list matches the code: reading `draftMode()` does not stop a prerender, `params` stops it only for values not known at build time (the Caching page's own note on `generateStaticParams`), and `connection()`, on neither list, also returns a promise that never resolves there ✅[^src-connection]. The source read is in `research/nextjs/source-read-v16.5.2-2026-12-19/README.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `use cache` with the default in-memory handler | Included in the static shell, as long as its lifetime is not too short ✅[^caching] | Per instance, ephemeral on serverless, empty after a deploy ✅[^caching] |
| `use cache: remote` | Durable, shared across instances ✅[^caching] | A network roundtrip that pays off only at a high hit rate ✅[^caching]; typically platform fees ✅[^use-cache] |
| `use cache: private` | Request data can be read directly, and the result can join a prefetch ✅[^caching] | Results live only in the browser ✅[^caching]; the docs say it might be needed very rarely, for compliance requirements or when code cannot be refactored to pass runtime data as arguments to a `use cache` scope ✅[^use-cache] |
| No cache, inside `<Suspense>` | Fresh data on every request, and the fallback still ships in the prerendered shell ✅[^caching] | The async work runs at request time ✅[^caching] |

## Takeaways
- Before debugging stale data, name the layer: memoization, `use cache`, the `fetch` Data Cache, the static shell or the Client Cache.
- Check `cacheComponents` in `next.config.ts` first; it decides which of the two caching models every other doc and snippet must match. [rule-candidate]
- Pair every `use cache` with an explicit `cacheLife`, as the docs recommend.
- Do not rely on the default `use cache` store on serverless; choose `use cache: remote` or a cache handler when the entry must survive an instance. [rule-candidate]
- Read request data outside the cached scope and pass the values in as arguments. [rule-candidate]

## Verification status
- Verified: 77 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run D; raw output in `out/D1-fetch-default.txt`, `out/D2-use-cache.txt` and `out/D2-build.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11, `next start`, a counting upstream server. It showed 3 upstream hits for 3 requests to a dynamic page with a plain `fetch` and no `cacheComponents`; with `cacheComponents: true`, 1 hit with the `fetch` inside a `'use cache'` function and 3 without it; and the `partialPrefetching` warning. [^lab]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: the two models, cache keys, storage, the static shell, deploy scope, bots, the worked example. [^caching]
- [Caching and Revalidating (Previous Model)](https://nextjs.org/docs/app/guides/caching) — Next.js docs, 2026. Rank 1. Backs: the previous model's `fetch` default, `force-cache`, `unstable_cache`. [^prev-model]
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: Memoization, Client Cache, Request-time APIs. [^glossary]
- [Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) — Next.js docs, 2026. Rank 1. Backs: the request scope of `React.cache`. [^fetching]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: what `use cache` is, cache output, runtime behaviour per environment, request data, `React.cache` isolation, Draft Mode. [^use-cache]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the `hours` profile, what `stale`, `revalidate` and `expire` do, prerender thresholds. [^cachelife]
- [How to upgrade to version 15 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-15.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the 15 changes of caching defaults. [^upgrade-15]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `fetch` under Cache Components, persistence of the Data Cache against `use cache`. [^migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: opt-in caching with Cache Components. [^next16]
- [Caching audits: Five antipatterns that cost you performance and money](https://vercel.com/kb/fde/caching-antipatterns) — Vercel Knowledge Base, 2026. Rank 1. Backs: what belongs in a cache key. [^antipatterns]
- [cookies.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/request/cookies.ts) — Vercel / Next.js, 2026. Rank 1. Backs: `cookies()` in a Cache Components prerender. [^src-cookies]
- [headers.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/request/headers.ts) — Vercel / Next.js, 2026. Rank 1. Backs: `headers()` in a Cache Components prerender. [^src-headers]
- [search-params.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/request/search-params.ts) — Vercel / Next.js, 2026. Rank 1. Backs: `searchParams` in a Cache Components prerender. [^src-search-params]
- [params.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/request/params.ts) — Vercel / Next.js, 2026. Rank 1. Backs: static against fallback `params` in a Cache Components prerender. [^src-params]
- [draft-mode.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/request/draft-mode.ts) — Vercel / Next.js, 2026. Rank 1. Backs: reading `draftMode()` in a prerender; `enable()` and `disable()` tracked as dynamic. [^src-draft-mode]
- [connection.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/request/connection.ts) — Vercel / Next.js, 2026. Rank 1. Backs: `connection()` in a Cache Components prerender. [^src-connection]
- `research/nextjs/source-read-v16.5.2-2026-12-19/README.md` — the source read of 2026-12-19 behind the v16.5.2 rows: every file, line range and what it shows. Local artifact.

## Related
- `nextjs/data-and-caching/revalidation.md` — how each layer is made fresh after a write or after time passes.
- `nextjs/data-and-caching/caching-and-revalidation-reference.md` — defaults by version, `cacheLife` profile values, `use cache` rules and limits.
- `nextjs/data-and-caching/fetching-data-in-server-components.md` — memoization, `React.cache` and preloading in use.
- `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` — moving from layer 3 to layer 2.
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — caches on several instances and cache handlers.
- `nextjs/rendering-and-routing/` — prerendering, streaming and navigation.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — a client cache library next to these layers.
- `performance/optimization/caching.md` — caching and invalidation in general.
