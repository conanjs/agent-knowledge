---
schema: knowledge-doc/v1
type: reference
topic: nextjs/data-and-caching
status: verified
applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, caching, defaults, cachelife, cachetag, revalidatetag, updatetag, revalidatepath, refresh, use-cache, server-functions, limits]
derived-from: [nextjs/data-and-caching/data-and-caching-deep-dive.md]
ranked-sources: true
---

# Next.js 16 caching, revalidation and Server Function reference

## Summary
**TL;DR:** The lookup tables for data and caching in Next.js 16: what is cached by default in each version and model, the seven preset `cacheLife` profiles (with no profile, `default` applies: `stale` 5 minutes, `revalidate` 15 minutes, `expire` never ✅[^cachelife]), where each revalidation API may be called and what it does, the rules of `use cache`, and the limits of tags, paths and Server Function requests.
**Use this when:** you need an exact default, profile value, signature, call site, limit or error condition.
**Not this doc:** why the layers exist → `nextjs/data-and-caching/caching-layers.md`; which invalidation call to choose → `nextjs/data-and-caching/revalidation.md`; how a Server Function is called and secured → `nextjs/data-and-caching/server-functions.md`; cache handler options and the encryption key variable → `nextjs/build-and-deployment/build-and-config-reference.md`.

## Scope
Next.js 16.x with the App Router, read from the documentation at v16.5.2 on 2026-12-16, with the defaults of 14 and 15 as far as the upgrade guides state them. Two models are covered and kept apart: **Cache Components**, enabled with `cacheComponents: true` in `next.config.ts`, and the **previous model**, which the docs describe for apps that do not use it ✅[^caching]. Not covered, because no page read for this doc states them: the exact signatures of `updateTag` and `refresh`, and the default values of `staleTimes`.

Terms used in the tables:
- **Profile**: a named set of three durations for a cached result, like a label on food that says "best before", "check again after" and "throw away after". Example: `cacheLife('hours')`.
- **Tag**: a text label attached to a cached result so that it can be invalidated by name, like a coloured sticker on every box of one delivery. Example: `cacheTag('posts')`.
- **Stale-while-revalidate (SWR)**: serve the old copy now and fetch a new one in the background.
- Abbreviations: RSC = React Server Components; PPR = Partial Prerendering; HMR = hot module replacement (swapping changed code into a running development server).

## Catalog
### Defaults by version

| What | Before 15 | 15, and 16 without Cache Components | 16 with Cache Components |
|---|---|---|---|
| `fetch` requests | The upgrade guide to 15 words the change as "no longer cached by default" ✅[^upgrade-15] | Not cached by default; one request opts in with `cache: 'force-cache'` ✅[^upgrade-15] ✅[^prev-model] | Uncached unless they run inside a `use cache` scope ✅[^migrating] |
| All `fetch` requests of a layout or page | — | `export const fetchCache = 'default-cache'` opts them in; a request's own `cache` option is used instead ✅[^upgrade-15] | Exporting `fetchCache` errors ✅[^migrating] |
| A `fetch` with no `cache` option | — | In 16 without Cache Components: fetched once during `next build` if it is reachable before any Request-time API is used; discovered after one, it runs on every request ✅[^prev-model] | For a component that requires fresh data on every request: no `use cache`, and a `<Suspense>` boundary with a fallback around it ✅[^caching] |
| `GET` Route Handlers | Cached by default when using the `GET` method ✅[^mistakes] | Not cached by default; opt in with a route config option such as `export const dynamic = 'force-static'` ✅[^upgrade-15] | Follow the same prerendering model as pages ✅[^caching] |
| Page segments in the Client Cache | The guide to 15 words the change as "no longer reused" ✅[^upgrade-15] | Not reused on `<Link>` or `useRouter` navigation; still reused on browser back/forward navigation and for shared layouts; `staleTimes` opts pages back in (the guide's example sets `experimental.staleTimes` to `dynamic: 30`, `static: 180`) ✅[^upgrade-15] | In 16: pages are not cached by default but are reused during browser back/forward navigation; the duration is set globally with `staleTimes`, or per route with the `stale` property of `cacheLife` (recommended), which requires `cacheComponents` ✅[^glossary] ✅[^cachelife] |
| Layouts and loading states in the Client Cache | — | Still cached and reused on navigation ✅[^upgrade-15] | In 16: served without a server request during client-side navigation ✅[^glossary] |
| Reading `cookies()`, `headers()` or `searchParams` | — | In 16 without Cache Components: opts the whole route into dynamic rendering ✅[^migrating] | Outside a `<Suspense>` boundary the migration guide calls it the blocking-prerender-runtime insight ✅[^migrating]; for the pages that call it an error, see Lookup notes. Inside one, the rest of the page prerenders as a static shell ✅[^migrating] |
| Route segment config `dynamic`, `revalidate`, `fetchCache` | — | In 16 without Cache Components: available on a Page, Layout or Route Handler ✅[^prev-model] | A segment that still exports one of them errors ✅[^migrating] |
| Route `revalidate` default | — | In 16 without Cache Components: `false`; a heuristic caches the `fetch` requests that set `'force-cache'` or are discovered before a Request-time API is used ✅[^prev-model] | Replaced by `cacheLife` inside a `use cache` scope ✅[^migrating] |
| Partial Prerendering | — | 16 removes the experimental PPR flag and the `experimental_ppr` segment config; PPR is opted into with `cacheComponents` ✅[^upgrade-16] | The default behaviour ✅[^caching] |
| `use cache` | — | `v15.0.0`: introduced as an experimental feature ✅[^use-cache] | `v16.0.0`: stabilized, enabled with the Cache Components feature ✅[^use-cache] |
| `cacheLife`, `cacheTag` | — | Stable in 16, without the `unstable_` prefix ✅[^upgrade-16] | Same |
| `revalidateTag` | — | In 16, requires a second argument, a `cacheLife` profile; the single-argument form is deprecated and produces a TypeScript error ✅[^upgrade-16] | Same |
| `cacheComponents` in a new app | — | — | Apps created with the recommended `create-next-app` defaults already have Cache Components and Partial Prefetching enabled ✅[^caching] |
| Pages in development | — | In 16 without Cache Components: always rendered on demand and never cached ✅[^prev-model] | — |

### `cacheLife` preset profiles

All rows ✅[^cachelife].

| Profile | Meant for | `stale` | `revalidate` | `expire` |
|---|---|---|---|---|
| `default` | Standard content; applied when `cacheLife` is not called | 5 minutes | 15 minutes | never |
| `seconds` | Real-time data (stock prices, live scores) | 30 seconds | 1 second | 1 minute |
| `minutes` | Frequently updated content (social feeds, news) | 5 minutes | 1 minute | 1 hour |
| `hours` | Content updated several times a day (product inventory, weather) | 5 minutes | 1 hour | 1 day |
| `days` | Content updated daily (blog posts, articles) | 5 minutes | 1 day | 1 week |
| `weeks` | Content updated weekly (podcasts, newsletters) | 5 minutes | 1 week | 30 days |
| `max` | Stable content that rarely changes (legal pages, archived content) | 5 minutes | 30 days | 1 year |

### `cacheLife` properties and rules

All rows ✅[^cachelife].

| Item | Rule |
|---|---|
| `stale` | How long the client can use cached data without checking the server; if omitted, the `default` profile's `stale` value (5 minutes unless changed through `staleTimes.static` or by redefining `default` in `next.config.ts`) |
| `revalidate` | After this time, the next request triggers a background refresh: the server serves the cached version immediately, if one is available, and regenerates in the background; if omitted, the `default` profile's `revalidate` value (15 minutes unless `default` is redefined in `next.config.ts`) |
| `expire` | After this time with no requests, the next one waits for fresh content; if omitted, the `default` profile's `expire` value (never expires unless `default` is redefined in `next.config.ts`) |
| Where it may be called | Only within a cache directive scope; calling it at the top level of a file throws an error |
| `revalidate` and `expire` together | `expire` must be longer than `revalidate`; Next.js validates this and raises an error |
| Custom profile | Defined under the `cacheLife` key of `next.config.ts`, for example `biweekly: { stale, revalidate, expire }` in seconds, then used as `cacheLife('biweekly')` |
| Inline profile | An object passed to `cacheLife`, for example `cacheLife({ stale: 3600, revalidate: 900, expire: 86400 })`; applies only to that function or component |
| Omitted properties | In a custom or inline profile they inherit from the `default` profile; `cacheLife({})` applies the `default` values |
| Redefining a preset | Any built-in name, including `default` and `max`, can be redefined in `next.config.ts`; redefining `default` also changes the lifetime of a scope that calls no `cacheLife` |
| More than one call in one invocation | Next.js uses the shortest `stale`, `revalidate` and `expire` across the calls, regardless of order |
| `stale` and HTTP | It controls the Client Cache, not the `Cache-Control` header; the server sends it in the `x-nextjs-stale-time` response header |
| Minimum `stale` | 30 seconds is enforced, so prefetched links remain usable; it only applies to time-based expiration |
| `staleTimes.static` | Updating it also updates the `stale` value of the `default` profile |

### Lifetime thresholds for prerendering

All rows ✅[^cachelife].

| Lifetime | Effect |
|---|---|
| `revalidate` of `0`, or `expire` under 5 minutes | Excluded from prerenders: a "dynamic hole" resolved at request time |
| `stale` under 30 seconds | Excluded from prerenders |
| `stale` of at least 30 seconds but under 5 minutes | Included in prerenders, excluded from the route's App Shell |
| The presets | Only `seconds` falls under a threshold: its `expire` of 1 minute excludes it from prerenders |
| Outer `use cache` with an explicit `cacheLife`, inner cached scope with another | The outer cache uses its own lifetime, whether longer or shorter than the inner ones |
| Outer `use cache` without `cacheLife`, inner cached scope shorter than `default` | The inner lifetime reduces the outer one; `stale`, `revalidate` and `expire` are compared separately; a longer inner lifetime cannot extend it |
| Outer `use cache` without `cacheLife`, inner scope short-lived (zero `revalidate` or `expire` under 5 minutes) | Next.js throws an error during prerendering; add an explicit `cacheLife` to the outer scope |

### Revalidation APIs

| API | Form | May be called in | Effect on cached data |
|---|---|---|---|
| `revalidateTag` | `revalidateTag(tag: string, profile: string \| { expire?: number }): void` ✅[^revalidate-tag] | Server Functions and Route Handlers; not Client Components or Proxy ✅[^revalidate-tag] | Marks the tagged data as stale; the next request starts a revalidation and is served stale content while it runs ✅[^revalidate-tag] |
| `updateTag` | Used as `updateTag('posts')` ✅[^migrating] | Not available in a Route Handler; use `revalidateTag` there ✅[^migrating] ✅[^revalidate-tag]. Which Server Functions may call it: the pages differ (Lookup notes) | Expires the tag, so the next request waits for fresh data instead of serving stale content ✅[^migrating] |
| `revalidatePath` | `revalidatePath(path: string, type?: 'page' \| 'layout'): void` ✅[^revalidate-path] | Server Functions and Route Handlers; not Client Components or Proxy ✅[^revalidate-path] | Invalidates a specific page or layout path ✅[^revalidate-path] |
| `refresh` | Used as `refresh()`, imported from `next/cache` ✅[^mutating] | Server Actions only ✅[^next16] | None: it refreshes uncached data only and does not touch the cache ✅[^next16] |

`profile` values of `revalidateTag`, all rows ✅[^revalidate-tag]:

| `profile` | Behaviour |
|---|---|
| `"max"` (recommended) | A one-year window, long enough that requests are always served stale content while the revalidation runs |
| Another default or custom `cacheLife` profile | Accepted; only its `expire` is read |
| An object `{ expire: n }` | `expire` in seconds |
| `{ expire: 0 }` | Stale content is never served: the next request is a blocking revalidate (a cache miss) |
| No second argument (deprecated) | Behaves like `{ expire: 0 }` |

`type` values of `revalidatePath`, all rows ✅[^revalidate-path]:

| Call | `path` means | What is invalidated |
|---|---|---|
| Without `type` | A literal URL path such as `/product/123`, without route groups; with rewrites, the destination path | A single page |
| `'page'` | The route file path inside `app`, such as `/product/[slug]`, including dynamic segments and route groups, without `/page` | The page at `path`; pages beneath it are not invalidated |
| `'layout'` | The same, without `/layout` | The layout at `path`, and all nested layouts and pages beneath it |
| `path` with a dynamic segment and no `type` | — | Nothing: `type` is required, and without it the call has no effect |

What each call does when made from a Server Action:

| Call | Re-rendered page in the action's response | Client Cache |
|---|---|---|
| `updateTag` | Yes ✅[^server-actions] | Clears prefetched routes and the pages kept for back/forward navigation ✅[^cachelife] |
| `revalidatePath` | Yes ✅[^server-actions] | Clears prefetched routes and the pages kept for back/forward navigation ✅[^cachelife] |
| `revalidateTag` with a profile that resolves to `expire: 0` | Yes ✅[^server-actions] | Clears prefetched routes and the pages kept for back/forward navigation ✅[^cachelife] |
| `revalidateTag` with a nonzero `expire`, such as `'max'` | No ✅[^server-actions] | Left unchanged ✅[^cachelife] |
| `refresh` | Yes ✅[^server-actions] | Clears the pages kept for back/forward navigation and keeps other prefetched routes ✅[^cachelife] |
| `cookies().set` or `.delete` | Yes ✅[^server-actions] | Listed by the glossary among the calls that invalidate the Client Cache ✅[^glossary] |
| `redirect` | The response navigates the router and streams the destination's RSC Payload ✅[^server-actions] | — |

### Tags and paths: limits

| Item | Limit or rule |
|---|---|
| Assigning tags | `cacheTag` inside a cached function or component with the `'use cache'` directive, or the `next.tags` option of `fetch` ✅[^revalidate-tag]; `unstable_cache` accepts a `tags` option in the previous model ✅[^prev-model] |
| Tag case | Case-sensitive ✅[^revalidate-tag] |
| Tag length | At most 256 characters; a longer tag is skipped, with a console warning ✅[^cache-tag] |
| Tags per `cacheTag()` call | Up to 128; tags past the 128th in one call are dropped, with a console warning ✅[^cache-tag] |
| Several tags on one entry | `cacheTag('tag-one', 'tag-two')` ✅[^cache-tag] |
| The same tag applied twice | No additional effect ✅[^cache-tag] |
| `path` of `revalidatePath` | Up to 1024 characters, case-sensitive; a trailing slash is optional regardless of the `trailingSlash` config ✅[^revalidate-path] |

### `use cache` rules

All rows ✅[^use-cache] unless another source is marked.

| Item | Rule |
|---|---|
| Requirement | A Cache Components feature: `cacheComponents: true` |
| Placement | At the top of a file (all exports) or at the top of a function or component |
| `async` | Functions and components that use it must be `async`; with a file-level directive every exported function must be `async`, including `generateMetadata` and `generateStaticParams` |
| Cache key inputs | Function ID (a secure hash of the function's location and signature); serializable arguments or props; an implementation hash of the function's module, the modules it imports and the Next.js version; a hash of the values of the environment variables the code reads at runtime; in development only, an HMR refresh hash |
| Variables from outer scopes | Captured and bound as arguments, so they are part of the key |
| Implementation hash | Computed in production builds with Turbopack. In development, with webpack, or when the code reads `process.env` in a way that cannot be analyzed statically (for example `process.env[key]`), the key includes the build ID instead, so a new build invalidates all entries; a configured `deploymentId` overrides the build ID |
| Argument types | Primitives, plain objects, arrays, Dates, Maps, Sets, TypedArrays, ArrayBuffers; React elements as pass-through only |
| Return types | The same as arguments, plus JSX elements |
| Unsupported types | Class instances; functions (except as pass-through); Symbols, WeakMaps, WeakSets; URL instances |
| Pass-through | A non-serializable value such as `children` or a Server Action may be accepted as long as the function does not read or call it |
| Thrown errors | The caller receives a reconstructed error; custom error classes and properties are not preserved. In production the name and message are replaced with a generic error plus a digest |
| `cookies()`, `headers()`, `searchParams` | Not accessible, also through a helper the cached function calls: the `next-request-in-use-cache` error |
| `draftMode()` | `isEnabled` may be read; calling `enable()` or `disable()` inside a caching directive scope throws |
| Storage | On the server, in memory, following the `revalidate` and `expire` of the `cacheLife`; `cacheHandlers` in `next.config.js` changes the storage |
| Variants | `use cache: remote` (a dedicated cache handler provided by the platform) and `use cache: private` |
| Proxy | The directive has no effect there; calling `cacheLife` or `cacheTag` in a function that Proxy runs throws |
| Route segments | Each is cached independently; to prerender a whole route, the directive goes at the top of every segment file it renders (page, layout, parallel route slots) |
| A cached layout | Does not cache the children it renders |
| `GET` export of a Route Handler | The directive cannot be applied to the export itself; the handler calls a cached helper ✅[^migrating] |
| Runtime | Cache Components requires the Node.js runtime and does not support the `runtime` route segment config ✅[^migrating] |
| Prerender timeout | A cached function that waits on uncached or runtime data during the build times out after 54 seconds by default |
| Debug logging | `NEXT_PRIVATE_DEBUG_CACHE=1`; in development, console logs from cached functions carry a `Cache` prefix |
| Platform support | Node.js server: yes. Docker container: yes. Static export: no. Adapters: platform-specific |

### Server Function rules and limits

| Item | Rule or value |
|---|---|
| Directive | `use server` at the top of an asynchronous function, or at the top of a file for all its exports ✅[^mutating] |
| Where it may be defined | Inline in a Server Component, or in a file with the directive; not in a Client Component ✅[^mutating] |
| HTTP method | POST, and only POST can invoke an action ✅[^mutating] |
| Status | Server Actions are stable and enabled by default in Next.js 14 and later; the configuration under `experimental.serverActions` remains experimental ✅[^server-actions] |
| Request body | Capped at 1MB by default; `experimental.serverActions.bodySizeLimit` (for example `'2mb'`) raises it ✅[^server-actions] |
| Origin check | The `Origin` header is compared to `Host` (or `X-Forwarded-Host`); a mismatch aborts the request ✅[^data-security] |
| `experimental.serverActions.allowedOrigins` | An array of strings naming additional trusted hosts, for example `['my-proxy.com', '*.my-proxy.com']` ✅[^data-security] |
| Action IDs | Encrypted and non-deterministic; created during compilation and cached for a maximum of 14 days; regenerated when a new build is initiated or the build cache is invalidated ✅[^data-security] |
| Unused actions | Removed from the client bundle ✅[^data-security] |
| Closed-over variables | Encrypted, with a new private key for each action at every build, so an action can only be invoked for a specific build ✅[^data-security] |
| Dispatch | One at a time per client ✅[^server-actions] |
| Return values | Serialized and sent to the client ✅[^data-security] |
| APIs restricted to Server Actions | `refresh` ✅[^next16]; for `updateTag` the pages differ on whether any Server Function may call it (Lookup notes) |
| Encryption key variable, static export | See `nextjs/build-and-deployment/build-and-config-reference.md` |

## Lookup notes
- **Two models, one set of names.** Check `cacheComponents` in `next.config.ts` before reading a row: the `fetch` options, `unstable_cache` and the route segment config belong to the previous model ✅[^prev-model], while `use cache` requires Cache Components ✅[^use-cache]. Existing `fetch` and `unstable_cache` caching keeps working after the flag is enabled ✅[^migrating].
- **`max` means two things.** As a `cacheLife` profile it is `revalidate` 30 days and `expire` 1 year ✅[^cachelife]. As the second argument of `revalidateTag` only its `expire` is read, which gives the one-year window for serving stale content ✅[^revalidate-tag].
- **A tag over 256 characters is skipped with only a console warning** ✅[^cache-tag]: it is never assigned to cached data, so revalidating it does nothing ✅[^revalidate-tag].
- **The single-argument `revalidateTag(tag)`** currently works if TypeScript errors are suppressed, and may be removed in a future version ✅[^revalidate-tag].
- **`revalidatePath` in a Server Function** currently also causes all previously visited pages to refresh when navigated to again; the reference calls this temporary ✅[^revalidate-path].
- **A Route Handler call** invalidates server-side cached data without immediately refreshing an open page's Client Cache ✅[^revalidate-tag].
- **Error or insight.** This reference cites the migration guide's description only: with Cache Components, a `cookies()`, `headers()` or `searchParams` read outside `<Suspense>` is the `blocking-prerender-runtime` insight ✅[^migrating] (Rank 1). For the error-message pages, their citations and the open conflict with this wording, see `nextjs/rendering-and-routing/client-cache-and-request-time-data.md` (Edge cases), which also records a lab observation on next 16.5.2.
- **`use cache` storage is not the Data Cache.** The `fetch` Data Cache and `unstable_cache` persist values across deployments and serverless instances; `use cache` defaults to in-memory storage and needs `use cache: remote` or a cache handler for storage that survives instance teardown ✅[^migrating].
- **`next-request-in-use-cache` can appear late.** On a dynamically rendered route it surfaces when the route runs, so it can pass `next build` and fail under `next start` ✅[^use-cache].
- **"Next 16.3+".** A Vercel audit checklist names `revalidateTag(tag, 'max')` for webhooks "on Next 16.3+" ✅[^antipatterns] (Rank 1); the upgrade guide makes the profile argument part of 16 itself ✅[^upgrade-16], so "16.3+" is narrower than the version that added it.
- **Where `updateTag` may be called: ⚖️ open conflict between two Rank 1 pages; a lab run on next 16.5.2 observed five call sites (below), which is an observation, not a Rank 1 settlement.** The migration guide: only from a Server Action, and calling it elsewhere throws ✅[^migrating] (Rank 1); the Next.js 16 release post and `revalidateTag` reference also place `updateTag` in Server Actions ✅[^next16][^revalidate-tag] (Rank 1). The `cacheTag` reference: only available inside Server Functions ✅[^cache-tag] (Rank 1). The two terms are not defined as the same thing (see the naming conflict in `nextjs/data-and-caching/server-functions.md`), and no page read for this doc settles which wording is exact.

  Lab conditions: next 16.5.2, `cacheComponents: true`, `next build` and `next start`, a `'use cache'` function tagged with `cacheTag`. All five rows are observations from that run ✅[^lab].

  | Call site | Threw? | Tagged data refreshed? | Message |
  |---|---|---|---|
  | Server Function bound to `<form action>` | No | Yes, in the calling page and on the next requests | — |
  | Server Function called directly from a client `onClick` handler | No | Yes, in the calling page and on the next requests | — |
  | Server Function called inside `startTransition` | No | Yes, in the calling page and on the next requests | — |
  | Route Handler | Yes | No | `updateTag can only be called from within a Server Action. To invalidate cache tags in Route Handlers or other contexts, use revalidateTag instead.` |
  | Server Component render | Yes | No | ``Route "/render-call": `updateTag("stamp")` can't be called during render. Call it from a Server Action or Route Handler instead.`` |

  The render-time message names Route Handlers, where the call threw. Not run: inside a `'use cache'` function, in Proxy, inside `after()`, and in `next dev`.

## Takeaways
- Before quoting a default, name the version and whether `cacheComponents` is on. [rule-candidate]
- Use a preset profile by name and keep `expire` longer than `revalidate` in custom ones.
- Keep tags at or under 256 characters and at most 128 per `cacheTag()` call. [rule-candidate]
- Pass `type` whenever the `path` of `revalidatePath` contains a dynamic segment. [rule-candidate]
- Do not expect a `seconds`-profile entry in the prerendered output.

## Verification status
- Verified: 108 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 4; raw output in `out/4-build-cache-app.txt`, `out/4-update-tag-run.txt` and the server log `out/4-next-start-log.txt`; the lines of next's `revalidate.js` that throw are in `out/source-excerpts.txt`): next 16.5.2 (Turbopack) with `cacheComponents: true`, react and react-dom 19.3.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It called `updateTag` from a form action, a direct client call, a call inside `startTransition`, a Route Handler and a Server Component render, and compared the tagged stamp before and after. `next dev` and the other call sites were not run. Backs: Lookup notes (where `updateTag` may be called). [^lab]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: the two models, defaults with Cache Components. [^caching]
- [Caching and Revalidating (Previous Model)](https://nextjs.org/docs/app/guides/caching) — Next.js docs, 2026. Rank 1. Backs: previous-model defaults, segment config, `unstable_cache` tags. [^prev-model]
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: Client Cache duration and invalidation. [^glossary]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: `use cache` rules, cache key, serialization, constraints, platform support, version history. [^use-cache]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs, 2026. Rank 1. Backs: `use server` placement, POST, `refresh`. [^mutating]
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: what the action response carries, body size limit, status, dispatch. [^server-actions]
- [How to think about data security in Next.js](https://nextjs.org/docs/app/guides/data-security) — Next.js docs, 2026. Rank 1. Backs: origin check, allowed origins, action IDs, closures, return values. [^data-security]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: signature, profiles, call sites, tag rules. [^revalidate-tag]
- [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) — Next.js docs, 2026. Rank 1. Backs: 128 tags per call, 256 characters, idempotent and multiple tags, the `updateTag` call-site wording. [^cache-tag]
- [revalidatePath (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/revalidatePath.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: signature, `path` and `type`, call sites. [^revalidate-path]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: preset profiles, properties and rules, prerender thresholds, nesting, Client Cache effects. [^cachelife]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the 16 API changes, PPR flag removal. [^upgrade-16]
- [How to upgrade to version 15 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-15.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the 15 changes of defaults. [^upgrade-15]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: defaults with Cache Components, `updateTag`, Route Handler and runtime rules, persistence. [^migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: `refresh()` and the Server Actions-only `updateTag` wording. [^next16]
- [Caching audits: Five antipatterns that cost you performance and money](https://vercel.com/kb/fde/caching-antipatterns) — Vercel Knowledge Base, 2026. Rank 1. Backs: the "Next 16.3+" note. [^antipatterns]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024. Rank 4. Backs: `GET` Route Handlers before 15. [^mistakes]

## Related
- `nextjs/data-and-caching/caching-layers.md` — the layers these defaults and rules belong to.
- `nextjs/data-and-caching/revalidation.md` — choosing between the revalidation APIs.
- `nextjs/data-and-caching/server-functions.md` — calling and securing Server Functions.
- `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` — moving from the previous model to Cache Components.
- `nextjs/build-and-deployment/build-and-config-reference.md` — `cacheHandler`, `cacheHandlers`, `deploymentId` and the encryption key variable.
- `nextjs/versions-and-upgrade.md` — the other 15 → 16 changes.
- `nextjs/rendering-and-routing/` — prerendering and the App Shell.
