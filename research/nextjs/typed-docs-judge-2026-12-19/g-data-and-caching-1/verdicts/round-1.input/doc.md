# Joined judge input: 3 typed docs of knowledge/nextjs/

This file joins 3 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


## [D1] Next.js 16 caching, revalidation and Server Function reference
Doc D1: `knowledge/nextjs/data-and-caching/caching-and-revalidation-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D1] Summary
**TL;DR:** The lookup tables for data and caching in Next.js 16: what is cached by default in each version and model, the seven preset `cacheLife` profiles (with no profile, `default` applies: `stale` 5 minutes, `revalidate` 15 minutes, `expire` never ✅[^D1-cachelife]), where each revalidation API may be called and what it does, the rules of `use cache`, and the limits of tags, paths and Server Function requests.
**Use this when:** you need an exact default, profile value, signature, call site, limit or error condition.
**Not this doc:** why the layers exist → `nextjs/data-and-caching/caching-layers.md`; which invalidation call to choose → `nextjs/data-and-caching/revalidation.md`; how a Server Function is called and secured → `nextjs/data-and-caching/server-functions.md`; cache handler options and the encryption key variable → `nextjs/build-and-deployment/build-and-config-reference.md`.

## [D1] Scope
Next.js 16.x with the App Router, read from the documentation at v16.5.2 on 2026-12-16, with the defaults of 14 and 15 as far as the upgrade guides state them. Two models are covered and kept apart: **Cache Components**, enabled with `cacheComponents: true` in `next.config.ts`, and the **previous model**, which the docs describe for apps that do not use it ✅[^D1-caching]. Not covered, because no page read for this doc states them: the exact signatures of `updateTag` and `refresh`, and the default values of `staleTimes`.

Terms used in the tables:
- **Profile**: a named set of three durations for a cached result, like a label on food that says "best before", "check again after" and "throw away after". Example: `cacheLife('hours')`.
- **Tag**: a text label attached to a cached result so that it can be invalidated by name, like a coloured sticker on every box of one delivery. Example: `cacheTag('posts')`.
- **Stale-while-revalidate (SWR)**: serve the old copy now and fetch a new one in the background.
- Abbreviations: RSC = React Server Components; PPR = Partial Prerendering; HMR = hot module replacement (swapping changed code into a running development server).

## [D1] Catalog
### Defaults by version

| What | Before 15 | 15, and 16 without Cache Components | 16 with Cache Components |
|---|---|---|---|
| `fetch` requests | The upgrade guide to 15 words the change as "no longer cached by default" ✅[^D1-upgrade-15] | Not cached by default; one request opts in with `cache: 'force-cache'` ✅[^D1-upgrade-15] ✅[^D1-prev-model] | Uncached unless they run inside a `use cache` scope ✅[^D1-migrating] |
| All `fetch` requests of a layout or page | — | `export const fetchCache = 'default-cache'` opts them in; a request's own `cache` option is used instead ✅[^D1-upgrade-15] | Exporting `fetchCache` errors ✅[^D1-migrating] |
| A `fetch` with no `cache` option | — | Fetched once during `next build` if it is reachable before any Request-time API is used; discovered after one, it runs on every request ✅[^D1-prev-model] | For a component that requires fresh data on every request: no `use cache`, and a `<Suspense>` boundary with a fallback around it ✅[^D1-caching] |
| `GET` Route Handlers | Cached by default when using the `GET` method ✅[^D1-mistakes] | Not cached by default; opt in with a route config option such as `export const dynamic = 'force-static'` ✅[^D1-upgrade-15] | Follow the same prerendering model as pages ✅[^D1-caching] |
| Page segments in the Client Cache | The guide to 15 words the change as "no longer reused" ✅[^D1-upgrade-15] | Not reused on `<Link>` or `useRouter` navigation; still reused on browser back/forward navigation and for shared layouts; `staleTimes` opts pages back in (the guide's example sets `experimental.staleTimes` to `dynamic: 30`, `static: 180`) ✅[^D1-upgrade-15] | In 16, either model: pages are not cached by default but are reused during browser back/forward navigation; the duration is set per route with the `stale` property of `cacheLife` (recommended), or globally with `staleTimes` ✅[^D1-glossary] |
| Layouts and loading states in the Client Cache | — | Still cached and reused on navigation ✅[^D1-upgrade-15] | In 16, either model: served without a server request during client-side navigation ✅[^D1-glossary] |
| Reading `cookies()`, `headers()` or `searchParams` | — | Opts the whole route into dynamic rendering ✅[^D1-migrating] | Outside a `<Suspense>` boundary it surfaces the blocking-prerender-runtime insight; inside one, the rest of the page prerenders as a static shell ✅[^D1-migrating] |
| Route segment config `dynamic`, `revalidate`, `fetchCache` | — | Available on a Page, Layout or Route Handler ✅[^D1-prev-model] | A segment that still exports one of them errors ✅[^D1-migrating] |
| Route `revalidate` default | — | `false`: a heuristic caches the `fetch` requests that set `'force-cache'` or are discovered before a Request-time API is used ✅[^D1-prev-model] | Replaced by `cacheLife` inside a `use cache` scope ✅[^D1-migrating] |
| Partial Prerendering | — | 16 removes the experimental PPR flag and the `experimental_ppr` segment config; PPR is opted into with `cacheComponents` ✅[^D1-upgrade-16] | The default behaviour ✅[^D1-caching] |
| `use cache` | — | `v15.0.0`: introduced as an experimental feature ✅[^D1-use-cache] | `v16.0.0`: stabilized, enabled with the Cache Components feature ✅[^D1-use-cache] |
| `cacheLife`, `cacheTag` | — | Stable in 16, without the `unstable_` prefix ✅[^D1-upgrade-16] | Same |
| `revalidateTag` | — | In 16, requires a second argument, a `cacheLife` profile; the single-argument form is deprecated and produces a TypeScript error ✅[^D1-upgrade-16] | Same |
| `cacheComponents` in a new app | — | — | Apps created with the recommended `create-next-app` defaults already have Cache Components and Partial Prefetching enabled ✅[^D1-caching] |
| Pages in development | — | Always rendered on demand and never cached ✅[^D1-prev-model] | — |

### `cacheLife` preset profiles

All rows ✅[^D1-cachelife].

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

All rows ✅[^D1-cachelife].

| Item | Rule |
|---|---|
| `stale` | How long the client can use cached data without checking the server; if omitted, the `default` profile's value (5 minutes) |
| `revalidate` | After this time, the next request triggers a background refresh: the server serves the cached version immediately and regenerates in the background; if omitted, 15 minutes |
| `expire` | After this time with no requests, the next one waits for fresh content; if omitted, never expires |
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

All rows ✅[^D1-cachelife].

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
| `revalidateTag` | `revalidateTag(tag: string, profile: string \| { expire?: number }): void` ✅[^D1-revalidate-tag] | Server Functions and Route Handlers; not Client Components or Proxy ✅[^D1-revalidate-tag] | Marks the tagged data as stale; the next request starts a revalidation and is served stale content while it runs ✅[^D1-revalidate-tag] |
| `updateTag` | Used as `updateTag('posts')` ✅[^D1-migrating] | Only a Server Action; calling it elsewhere throws ✅[^D1-migrating] | Expires the tag, so the next request waits for fresh data instead of serving stale content ✅[^D1-migrating] |
| `revalidatePath` | `revalidatePath(path: string, type?: 'page' \| 'layout'): void` ✅[^D1-revalidate-path] | Server Functions and Route Handlers; not Client Components or Proxy ✅[^D1-revalidate-path] | Invalidates a specific page or layout path ✅[^D1-revalidate-path] |
| `refresh` | Used as `refresh()`, imported from `next/cache` ✅[^D1-mutating] | Server Actions only ✅[^D1-next16] | None: it refreshes uncached data only and does not touch the cache ✅[^D1-next16] |

`profile` values of `revalidateTag`, all rows ✅[^D1-revalidate-tag]:

| `profile` | Behaviour |
|---|---|
| `"max"` (recommended) | A one-year window, long enough that requests are always served stale content while the revalidation runs |
| Another default or custom `cacheLife` profile | Accepted; only its `expire` is read |
| An object `{ expire: n }` | `expire` in seconds |
| `{ expire: 0 }` | Stale content is never served: the next request is a blocking revalidate (a cache miss) |
| No second argument (deprecated) | Behaves like `{ expire: 0 }` |

`type` values of `revalidatePath`, all rows ✅[^D1-revalidate-path]:

| Call | `path` means | What is invalidated |
|---|---|---|
| Without `type` | A literal URL path such as `/product/123`, without route groups; with rewrites, the destination path | A single page |
| `'page'` | The route file path inside `app`, such as `/product/[slug]`, including dynamic segments and route groups, without `/page` | The page at `path`; pages beneath it are not invalidated |
| `'layout'` | The same, without `/layout` | The layout at `path`, and all nested layouts and pages beneath it |
| `path` with a dynamic segment and no `type` | — | Nothing: `type` is required, and without it the call has no effect |

What each call does when made from a Server Action:

| Call | Re-rendered page in the action's response | Client Cache |
|---|---|---|
| `updateTag` | Yes ✅[^D1-server-actions] | Clears prefetched routes and the pages kept for back/forward navigation ✅[^D1-cachelife] |
| `revalidatePath` | Yes ✅[^D1-server-actions] | Clears prefetched routes and the pages kept for back/forward navigation ✅[^D1-cachelife] |
| `revalidateTag` with a profile that resolves to `expire: 0` | Yes ✅[^D1-server-actions] | Clears prefetched routes and the pages kept for back/forward navigation ✅[^D1-cachelife] |
| `revalidateTag` with a nonzero `expire`, such as `'max'` | No ✅[^D1-server-actions] | Left unchanged ✅[^D1-cachelife] |
| `refresh` | Yes ✅[^D1-server-actions] | Clears the pages kept for back/forward navigation and keeps other prefetched routes ✅[^D1-cachelife] |
| `cookies().set` or `.delete` | Yes ✅[^D1-server-actions] | Listed by the glossary among the calls that invalidate the Client Cache ✅[^D1-glossary] |
| `redirect` | The response navigates the router and streams the destination's RSC Payload ✅[^D1-server-actions] | — |

### Tags and paths: limits

| Item | Limit or rule |
|---|---|
| Assigning tags | `cacheTag` inside a cached function or component with the `'use cache'` directive, or the `next.tags` option of `fetch` ✅[^D1-revalidate-tag]; `unstable_cache` accepts a `tags` option in the previous model ✅[^D1-prev-model] |
| Tag case | Case-sensitive ✅[^D1-revalidate-tag] |
| Tag length | At most 256 characters; a longer tag is skipped, with a console warning ✅[^D1-cache-tag] |
| Tags per `cacheTag()` call | Up to 128; tags past the 128th in one call are dropped, with a console warning ✅[^D1-cache-tag] |
| Several tags on one entry | `cacheTag('tag-one', 'tag-two')` ✅[^D1-cache-tag] |
| The same tag applied twice | No additional effect ✅[^D1-cache-tag] |
| `path` of `revalidatePath` | Up to 1024 characters, case-sensitive; a trailing slash is optional regardless of the `trailingSlash` config ✅[^D1-revalidate-path] |

### `use cache` rules

All rows ✅[^D1-use-cache] unless another source is marked.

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
| `GET` export of a Route Handler | The directive cannot be applied to the export itself; the handler calls a cached helper ✅[^D1-migrating] |
| Runtime | Cache Components requires the Node.js runtime and does not support the `runtime` route segment config ✅[^D1-migrating] |
| Prerender timeout | A cached function that waits on uncached or runtime data during the build times out after 54 seconds by default |
| Debug logging | `NEXT_PRIVATE_DEBUG_CACHE=1`; in development, console logs from cached functions carry a `Cache` prefix |
| Platform support | Node.js server: yes. Docker container: yes. Static export: no. Adapters: platform-specific |

### Server Function rules and limits

| Item | Rule or value |
|---|---|
| Directive | `use server` at the top of an asynchronous function, or at the top of a file for all its exports ✅[^D1-mutating] |
| Where it may be defined | Inline in a Server Component, or in a file with the directive; not in a Client Component ✅[^D1-mutating] |
| HTTP method | POST, and only POST can invoke an action ✅[^D1-mutating] |
| Status | Server Actions are stable and enabled by default in Next.js 14 and later; the configuration under `experimental.serverActions` remains experimental ✅[^D1-server-actions] |
| Request body | Capped at 1MB by default; `experimental.serverActions.bodySizeLimit` (for example `'2mb'`) raises it ✅[^D1-server-actions] |
| Origin check | The `Origin` header is compared to `Host` (or `X-Forwarded-Host`); a mismatch aborts the request ✅[^D1-data-security] |
| `experimental.serverActions.allowedOrigins` | An array of strings naming additional trusted hosts, for example `['my-proxy.com', '*.my-proxy.com']` ✅[^D1-data-security] |
| Action IDs | Encrypted and non-deterministic; created during compilation and cached for a maximum of 14 days; regenerated when a new build is initiated or the build cache is invalidated ✅[^D1-data-security] |
| Unused actions | Removed from the client bundle ✅[^D1-data-security] |
| Closed-over variables | Encrypted, with a new private key for each action at every build, so an action can only be invoked for a specific build ✅[^D1-data-security] |
| Dispatch | One at a time per client ✅[^D1-server-actions] |
| Return values | Serialized and sent to the client ✅[^D1-data-security] |
| APIs available only inside a Server Action | `updateTag` ✅[^D1-migrating]; `refresh` ✅[^D1-next16] |
| Encryption key variable, static export | See `nextjs/build-and-deployment/build-and-config-reference.md` |

## [D1] Lookup notes
- **Two models, one set of names.** Check `cacheComponents` in `next.config.ts` before reading a row: the `fetch` options, `unstable_cache` and the route segment config belong to the previous model ✅[^D1-prev-model], while `use cache` requires Cache Components ✅[^D1-use-cache]. Existing `fetch` and `unstable_cache` caching keeps working after the flag is enabled ✅[^D1-migrating].
- **`max` means two things.** As a `cacheLife` profile it is `revalidate` 30 days and `expire` 1 year ✅[^D1-cachelife]. As the second argument of `revalidateTag` only its `expire` is read, which gives the one-year window for serving stale content ✅[^D1-revalidate-tag].
- **A tag over 256 characters fails silently for the data.** It is never assigned to cached data, so revalidating it does nothing ✅[^D1-revalidate-tag].
- **The single-argument `revalidateTag(tag)`** currently works if TypeScript errors are suppressed, and may be removed in a future version ✅[^D1-revalidate-tag].
- **`revalidatePath` in a Server Function** currently also causes all previously visited pages to refresh when navigated to again; the reference calls this temporary ✅[^D1-revalidate-path].
- **A Route Handler call** invalidates server-side cached data without immediately refreshing an open page's Client Cache ✅[^D1-revalidate-tag].
- **`use cache` storage is not the Data Cache.** The `fetch` Data Cache and `unstable_cache` persist values across deployments and serverless instances; `use cache` defaults to in-memory storage and needs `use cache: remote` or a cache handler for storage that survives instance teardown ✅[^D1-migrating].
- **`next-request-in-use-cache` can appear late.** On a dynamically rendered route it surfaces when the route runs, so it can pass `next build` and fail under `next start` ✅[^D1-use-cache].
- **"Next 16.3+".** A Vercel audit checklist names `revalidateTag(tag, 'max')` for webhooks "on Next 16.3+" ✅[^D1-antipatterns] (Rank 1); the upgrade guide makes the profile argument part of 16 itself ✅[^D1-upgrade-16], so "16.3+" is narrower than the version that added it.
- **Where `updateTag` may be called: settled for five call sites on next 16.5.2 by the lab run (below); ⚖️ open conflict for the call sites the lab did not run.** The migration guide: only from a Server Action, and calling it elsewhere throws ✅[^D1-migrating] (Rank 1). The `cacheTag` reference: only available inside Server Functions ✅[^D1-cache-tag] (Rank 1). The two terms are not defined as the same thing (see the naming conflict in `nextjs/data-and-caching/server-functions.md`), and no page read for this doc settles which wording is exact. In the lab run (`cacheComponents: true`, `next build` and `next start`, a `'use cache'` function tagged with `cacheTag`), `updateTag` did not throw and the tagged data was refreshed, both in the page that made the call and on the next requests, when the Server Function was bound to `<form action>`, called directly from a client `onClick` handler, or called inside `startTransition` ✅[^D1-lab]. It threw in a Route Handler, with `updateTag can only be called from within a Server Action. To invalidate cache tags in Route Handlers or other contexts, use revalidateTag instead.`, and during a Server Component render, with ``Route "/render-call": `updateTag("stamp")` can't be called during render. Call it from a Server Action or Route Handler instead.``; in both cases the data was not refreshed ✅[^D1-lab]. The render-time message names Route Handlers, where the call threw. Not run: inside a `'use cache'` function, in Proxy, inside `after()`, and in `next dev`.

## [D1] Takeaways
- Before quoting a default, name the version and whether `cacheComponents` is on. [rule-candidate]
- Use a preset profile by name and keep `expire` longer than `revalidate` in custom ones.
- Keep tags at or under 256 characters and at most 128 per `cacheTag()` call. [rule-candidate]
- Pass `type` whenever the `path` of `revalidatePath` contains a dynamic segment. [rule-candidate]
- Do not expect a `seconds`-profile entry in the prerendered output.

## [D1] Verification status
- Verified: 104 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] Caching layers in Next.js 16
Doc D2: `knowledge/nextjs/data-and-caching/caching-layers.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11"]

## [D2] Summary
**TL;DR:** Between a data source and the browser, Next.js 16 can keep a result in five places: memoization within one render, a `use cache` entry (with Cache Components), the previous model's `fetch` Data Cache, the prerendered static shell, and the Client Cache in the browser. With Cache Components, caching is entirely opt-in and all dynamic code runs at request time by default ✅[^D2-next16]; without it, `fetch` requests are still not cached by default and a request opts in with `cache: 'force-cache'` ✅[^D2-prev-model].
**Use this when:** a page shows old data and you need to know which layer kept it, you choose between `use cache`, React `cache` and no cache, you read docs or code written for Next.js 14 or 15, or you decide whether a cached result survives a serverless instance or a deploy.
**Not this doc:** making a cached result fresh again → `nextjs/data-and-caching/revalidation.md`; exact defaults, profile values and limits → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; cache handlers and several server instances → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`; how a route is rendered and streamed → `nextjs/rendering-and-routing/`.

## [D2] Problem
"Is this cached?" has no single answer in Next.js, because several layers can each hold a copy, each with its own owner, scope and lifetime. The defaults also changed twice: Next.js 15 stopped caching `fetch` requests by default ✅[^D2-upgrade-15], and Next.js 16 documents two models side by side, Cache Components (enabled with `cacheComponents: true`) on the main Caching page and the "Previous Model" in a separate guide ✅[^D2-caching]. Advice written for one version or one model is wrong for the other.

## [D2] Mental model
**Analogy:** a restaurant. A cook who needs the same sauce three times during one order makes it once (memoization: it ends with the order). The kitchen fridge holds dishes prepared ahead, each with a use-by label (`use cache` entries: each kitchen has its own fridge unless the chain pays for a shared cold store). The cold starter already standing on every table before a guest sits down is the static shell. The waiter's notepad, which remembers what a table was already served, is the Client Cache: it belongs to one guest's visit and is thrown away when they leave.

**Artifact:** one function, cached at the data level, from the official Caching page ✅[^D2-caching]:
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

## [D2] How it works
The layers, in the order a value passes them on its way from the data source to the screen:

| # | Layer (Next.js 16 name) | Owner and place | Scope |
|---|---|---|---|
| 1 | Memoization | Next.js for `fetch`, React `cache` for anything else; server memory | One render pass (request) |
| 2 | `use cache` entry | Next.js with Cache Components; a cache handler, in memory by default | Across requests, until it revalidates |
| 3 | `fetch` Data Cache and `unstable_cache` | Next.js, previous model | Across requests, deployments and serverless instances |
| 4 | Static shell | Next.js prerender; disk or the platform's storage, servable from a CDN | One deployment |
| 5 | Client Cache | Next.js router; browser memory | Until its stale time passes or the page is refreshed |

1. **Memoization.** Calling the same function several times during a render pass (request) executes it once: `fetch` GET requests with the same URL and options are memoized automatically across Server Components, layouts, pages and `generateMetadata`/`generateStaticParams`, but not in Route Handlers, which are not part of the React component tree; for non-`fetch` work the glossary points to React's `cache` function ✅[^D2-glossary]. `React.cache` is scoped to the current request only, with no sharing between requests ✅[^D2-fetching]. This layer never makes a second request faster; it only removes duplicates inside one.
2. **`use cache` (Cache Components).** `use cache` is a Cache Components feature, turned on with `cacheComponents` in `next.config.ts`; it marks a route, a React component or a function as cacheable, and the function or component must be `async` ✅[^D2-use-cache]. The first call with a given set of inputs runs the body and stores the output; every later call with the same inputs reuses it, within a render pass and across requests, for as long as the entry lasts ✅[^D2-use-cache]. Arguments and values captured from parent scopes become part of the cache key automatically, so different inputs produce separate entries ✅[^D2-caching]. By default the result stays in a per-instance, in-memory store that is ephemeral on serverless; `use cache: remote` moves it to a durable cache handler shared across instances ✅[^D2-caching]. `use cache: private` gives a lifetime to a function that reads `cookies`, `headers` or `searchParams` directly, and its results live only in the browser ✅[^D2-caching].
3. **The previous model's `fetch` Data Cache.** Without Cache Components, a `fetch` request is cached when it sets `cache: 'force-cache'`, and `unstable_cache` caches the result of database queries and other async functions that do not use `fetch` ✅[^D2-prev-model]. This cache persists responses across deployments and across serverless instances; `use cache` defaults to in-memory storage, so its entries are discarded when the serverless instance is destroyed ✅[^D2-migrating]. Existing `fetch` and `unstable_cache` caching keeps working after Cache Components is enabled ✅[^D2-migrating].
4. **The static shell.** At build time Next.js renders the route's component tree: a `use cache` result is included in the static shell as long as its lifetime is not too short, and a `<Suspense>` fallback is included while its content streams at request time ✅[^D2-caching]. The shell is HTML for initial page loads plus a serialized RSC Payload for client-side navigation; the approach is called Partial Prerendering and is the default behaviour with Cache Components ✅[^D2-caching]. Every produced static shell can be served directly from a CDN, without going through to the upstream server ✅[^D2-caching].
5. **The Client Cache.** An in-memory cache in the browser that stores the RSC Payload of visited and prefetched routes; layouts and loading states are served from it without a server request, pages are not cached by default but are reused during browser back/forward navigation, and it is cleared on page refresh ✅[^D2-glossary]. Its duration is set with `staleTimes` globally, or per route with the `stale` property of `cacheLife`, which the glossary recommends ✅[^D2-glossary].
6. **One output, three copies.** A cached function's output is serialized into an RSC payload; Next.js renders it into HTML, keeps it in a server or remote store, or sends it to the browser, and `cacheLife` sets how long each copy stays fresh ✅[^D2-caching]. So layers 2, 4 and 5 are often the same value at three addresses.
7. **What is cached by default, by version.** The upgrade guide to 15 describes the change from 14 in these words: `fetch` requests are "no longer cached by default", `GET` functions in Route Handlers are no longer cached by default, and page segments are no longer reused from the Client Cache on `<Link>` or `useRouter` navigation ✅[^D2-upgrade-15]. In 16 without Cache Components, `fetch` requests are not cached by default ✅[^D2-prev-model]. In 16 with Cache Components, fetches are uncached unless they run inside a `use cache` scope ✅[^D2-migrating]. The full matrix is in `nextjs/data-and-caching/caching-and-revalidation-reference.md`.

## [D2] Worked example
The `/blog` page of the official Caching page, with `cacheComponents: true` ✅[^D2-caching]. It has three parts:

| Part | Code | Layer it ends in |
|---|---|---|
| `<header>` with a title and links | Plain JSX | Static shell |
| `<BlogPosts />` | `'use cache'`, `cacheLife('hours')`, `cacheTag('posts')`, then `fetch('https://api.vercel.app/blog')` | `use cache` entry, static shell, Client Cache |
| `<UserPreferences />` inside `<Suspense fallback={<p>Loading your preferences...</p>}>` | Reads `cookies()` | None: rendered per request |

The `hours` profile means `stale` 5 minutes, `revalidate` 1 hour, `expire` 1 day ✅[^D2-cachelife]. One possible day, with a build at 09:00:

1. **09:00, `next build`.** The header and the blog posts become part of the static shell, along with the fallback for the preferences ✅[^D2-caching].
2. **09:30, a direct visit.** The visitor gets the shell's HTML; the preferences stream in at request time. Reading `cookies()` here does not opt the whole route into dynamic rendering, the way the previous rendering model did ✅[^D2-caching].
3. **09:31, a client navigation to the page.** The payload is included in the RSC sent for a client navigation or prefetch, and the browser keeps it fresh for its `stale` window ✅[^D2-caching], here 5 minutes; during that time the client-side router displays cached content immediately without any network request ✅[^D2-cachelife].
4. **10:05, another visit (past `revalidate`).** The server serves the cached version immediately, regenerates the content in the background and updates the cache ✅[^D2-cachelife].
5. **The next day at 11:00, after a day with no traffic (past `expire`).** The server regenerates the content synchronously on this request ✅[^D2-cachelife].

**The defaults of How it works §7, counted.** A lab run of 2026-12-16 on next 16.5.2 (Turbopack) and react 19.3.1 sent 3 requests to a page under one `next start` process and counted the hits on the upstream server that the page fetches from ✅[^D2-lab]. These are observations on these versions, not general rules:

| Config | Page | Upstream hits for 3 requests |
|---|---|---|
| No `cacheComponents` | `await connection()`, then `fetch(upstream)` with no options | 3 ✅[^D2-lab] |
| `cacheComponents: true` | `<Suspense>` around a component that awaits `connection()` and then calls an `async` function whose first statement is `'use cache'` and that does the `fetch` | 1 ✅[^D2-lab] |
| `cacheComponents: true` (control) | The same page, with the `fetch` not inside a `'use cache'` function | 3 ✅[^D2-lab] |

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| `use cache` on serverless, default handler | Entries typically do not persist across requests, so a cached function may run again on each request; build-time caching works normally ✅[^D2-use-cache] | Each request can be a different instance, and the default store is in memory ✅[^D2-use-cache] |
| A hosting provider replaced the default handler | Some providers do not store `use cache` output at runtime: values computed during prerendering are reused, values computed at request time are not ✅[^D2-use-cache] | The handler is the provider's choice; the docs say to check its documentation ✅[^D2-use-cache] |
| A new deploy | Prerendered output and the in-memory store start again: both are scoped to a single deployment ✅[^D2-caching] | Entries in a durable cache handler can carry over while the cached function's code is unchanged, in production builds with Turbopack; with webpack they are scoped to a single deployment ✅[^D2-caching] |
| A cached function with a very short lifetime | It is left out of prerenders and resolved at request time: `revalidate` of `0`, `expire` under 5 minutes, or `stale` under 30 seconds ✅[^D2-cachelife] | For `stale`, the stated reason is that a prefetch would expire before the user could click ✅[^D2-cachelife] |
| `cookies()`, `headers()` or `searchParams` read inside `use cache`, even through a helper | The `next-request-in-use-cache` error; on a dynamically rendered route it surfaces when the route runs, so the code can pass `next build` and fail under `next start` ✅[^D2-use-cache] | The restriction follows the call stack; the docs say to read these values outside the cached scope and pass them as arguments ✅[^D2-use-cache] |
| A value stored with `React.cache` outside a `use cache` function | It is not visible inside: `React.cache` operates in an isolated scope inside `use cache` boundaries ✅[^D2-use-cache] | To pass data into a `use cache` scope, use function arguments ✅[^D2-use-cache] |
| Draft Mode is enabled | All cached functions and components re-execute on every request and results are not saved to the cache ✅[^D2-use-cache] | This keeps draft content always fresh without changes to the caching code ✅[^D2-use-cache] |
| A cached component gated behind request data (it receives a session id as a prop) | It is not added to the prerendered static shell; it is cached at runtime instead ✅[^D2-caching] | It is gated behind request data ✅[^D2-caching] |
| Bots and crawlers that cannot handle streamed metadata | Next.js detects them by user agent, skips the static shell and renders the page dynamically at request time ✅[^D2-caching] | They need the metadata inside `<head>`; data sources used at build time must then be available at request time too ✅[^D2-caching] |
| The same deduplication in a Route Handler | `fetch` is not memoized there ✅[^D2-glossary] | Route Handlers are not part of the React component tree ✅[^D2-glossary] |
| A proxy that sends a request to the cached route only when it carries no cookies | In one audit this sent effectively 100% of real users to dynamic rendering of a page that was already cached, because real visitors always carry cookies (consent, locale, analytics) ✅[^D2-antipatterns] (Rank 1) | Its rule: only inputs that change the rendered document belong in the cache key or in a bypass condition, and preview, auth and cart data are never cached ✅[^D2-antipatterns] |
| `cacheComponents: true` with no `partialPrefetching` option | In the lab run on next 16.5.2, `next build` and `next start` both printed a warning, not an error, and the build passed: "`cacheComponents` is enabled without a corresponding `partialPrefetching` option. Set `partialPrefetching` to either `true` or `false`." ✅[^D2-lab] | The warning's own text: "New projects should enable both Cache Components and Partial Prefetching."; the lab did not set the option ✅[^D2-lab] |
| ⚖️ open conflict: which APIs count as reading the request | The glossary's "Request-time APIs" are `cookies()`, `headers()`, `searchParams` and `draftMode()` ✅[^D2-glossary] (Rank 1). The Caching page's "runtime APIs" are `cookies`, `headers`, `searchParams` and `params` ✅[^D2-caching] (Rank 1) | Two official pages list them differently and no other Rank 1 page settles it; this doc takes no side |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `use cache` with the default in-memory handler | Included in the static shell, as long as its lifetime is not too short ✅[^D2-caching] | Per instance, ephemeral on serverless, empty after a deploy ✅[^D2-caching] |
| `use cache: remote` | Durable, shared across instances ✅[^D2-caching] | A network roundtrip that pays off only at a high hit rate ✅[^D2-caching]; typically platform fees ✅[^D2-use-cache] |
| `use cache: private` | Request data can be read directly, and the result can join a prefetch ✅[^D2-caching] | Results live only in the browser ✅[^D2-caching]; the docs reserve it for compliance requirements or code that cannot be refactored to pass runtime data as arguments ✅[^D2-use-cache] |
| No cache, inside `<Suspense>` | Fresh data on every request, and the fallback still ships in the prerendered shell ✅[^D2-caching] | The async work runs at request time ✅[^D2-caching] |

## [D2] Takeaways
- Before debugging stale data, name the layer: memoization, `use cache`, the `fetch` Data Cache, the static shell or the Client Cache.
- Check `cacheComponents` in `next.config.ts` first; it decides which of the two caching models every other doc and snippet must match. [rule-candidate]
- Pair every `use cache` with an explicit `cacheLife`, as the docs recommend.
- Do not rely on the default `use cache` store on serverless; choose `use cache: remote` or a cache handler when the entry must survive an instance. [rule-candidate]
- Read request data outside the cached scope and pass the values in as arguments. [rule-candidate]

## [D2] Verification status
- Verified: 72 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D3] Fetching data in Server Components (Next.js 16)
Doc D3: `knowledge/nextjs/data-and-caching/fetching-data-in-server-components.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D3] Summary
**TL;DR:** A Server Component fetches its own data with any asynchronous I/O, such as `fetch` or a database client ✅[^D3-fetching]. `fetch` requests are not cached by default and block the page from rendering until they complete, so each one is either cached with `use cache` or streamed behind `<Suspense>` ✅[^D3-fetching]. Awaits written one after another run in sequence; start independent requests first and await them together with `Promise.all` ✅[^D3-fetching].
**Use this when:** you write or review a Server Component that reads data, a page waits for its slowest query before showing anything, the same query runs in several components, or you decide between `loading.js` and a `<Suspense>` boundary.
**Not this doc:** what keeps a result between requests → `nextjs/data-and-caching/caching-layers.md`; writes → `nextjs/data-and-caching/server-functions.md`; fetching in Client Components with a library → `react/data-fetching/client-cache-with-nextjs-app-router.md`; how streaming and Suspense render → `nextjs/rendering-and-routing/` and `react/core/suspense-transitions-and-actions.md`.

## [D3] Problem
When data is fetched in Server Components, it is fetched and rendered on the server for each request, and with any slow data request the whole route is blocked from rendering until all the data is fetched ✅[^D3-fetching]. Two habits make this worse: writing `await` after `await` for requests that do not depend on each other, which makes them sequential ✅[^D3-fetching], and passing one fetched object down through props because fetching it again "would cost a second request", which memoization makes unnecessary ✅[^D3-fetching].

## [D3] Mental model
**Analogy:** errands in town. Sequential fetching is waiting at the pharmacy counter until the prescription is ready and only then walking to the bakery. Parallel fetching is handing in the prescription, buying bread while it is prepared, and collecting both. Preloading is phoning the order in before leaving home. Streaming is a waiter who brings the starter while the main course is still cooking, instead of holding everything until the last plate is ready.

**Artifact:** two independent requests, started before either is awaited, as the Fetching Data page shows ✅[^D3-fetching]:
```tsx
// app/artist/[username]/page.tsx
export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const artistData = getArtist(username)   // request starts here
  const albumsData = getAlbums(username)   // and this one, without waiting
  const [artist, albums] = await Promise.all([artistData, albumsData])
  return <h1>{artist.name}</h1>
}
```
An **ORM** (object-relational mapper) is a library that turns database rows into objects; the page's examples query through one.

## [D3] How it works
Three actors take part:
- **The Server Component** — its job: ask for the data it renders, via `await` on `fetch` or a database call.
- **The framework** (Next.js with React) — its job: remove duplicate requests within one render and send finished parts of the page early, via memoization and `<Suspense>` boundaries.
- **The data source** (an HTTP API or a database) — its job: answer each request; how fast it answers decides what blocks.

1. **Any async I/O works.** To use `fetch`, turn the component into an asynchronous function and await the call. A database client or ORM can be called directly, because Server Components are rendered on the server and credentials and query logic are not included in the client bundle; the page adds that requests should still be properly authenticated and authorized ✅[^D3-fetching].
2. **An uncached request blocks.** `fetch` requests are not cached by default and will block the page from rendering until the request is complete; the page gives two ways out: the `use cache` directive to cache results, or a `<Suspense>` boundary around the fetching component to stream fresh data at request time ✅[^D3-fetching].
3. **Duplicates are removed inside one render.** Identical `fetch` requests in a React component tree are memoized by default, so a component can fetch the data it needs instead of receiving it through drilled props ✅[^D3-fetching]. For data access that does not use `fetch`, wrap the function in `React.cache`; several components can then call it within the same request while sharing one result, and each request gets its own memoization scope ✅[^D3-fetching].
4. **Sequential by dependency.** Sequential fetching happens when one request depends on data from another, for example playlists that need an artist ID; the first request must resolve quickly, as it blocks everything else, and the page suggests caching its result if the data changes infrequently ✅[^D3-fetching].
5. **Sequential by accident.** Layouts and pages are rendered in parallel by default, so each segment starts fetching as soon as possible; but within any component, multiple `async`/`await` requests are still sequential if placed one after the other ✅[^D3-fetching].
6. **Parallel on purpose.** Start multiple requests by calling `fetch`, then await them with `Promise.all`; requests begin as soon as `fetch` is called ✅[^D3-fetching].
7. **Preloading.** When a component renders after other blocking work, its request starts late even if its inputs are already available. To preload, call the data-fetching function without `await` before the blocking work, then call the same function in the component that consumes the result ✅[^D3-fetching]. The function must deduplicate matching calls: `fetch` is memoized automatically, an ORM or database function is wrapped in `React.cache`, and with Cache Components the function gets `'use cache'`, or `'use cache: private'` if it reads request APIs such as `cookies()` or `headers()` ✅[^D3-fetching].
8. **Streaming.** Breaking the page into smaller chunks and progressively sending them from the server to the client is called streaming; there are two ways to use it, a `loading.js` file that wraps a page, and a `<Suspense>` boundary that wraps a component ✅[^D3-fetching]. `loading.js` is nested inside `layout.js` and automatically wraps `page.js` and any children below in a `<Suspense>` boundary ✅[^D3-fetching]. `<Suspense>` is more granular: content outside the boundary is shown immediately and the content inside streams in ✅[^D3-fetching].
9. **With Cache Components, the boundary decides what is prerendered.** The fallback ships with the prerendered shell while the async work runs at request time ✅[^D3-caching]. The deeper the async work sits in the tree, the more of the page can be prerendered; the Caching page calls this the structural pattern Cache Components rewards, for all runtime APIs and async operations like data fetches ✅[^D3-caching].
10. **Handing a promise to a Client Component.** A Server Component can start a fetch without awaiting it and pass the promise as a prop; the Client Component reads it with React's `use` API inside a `<Suspense>` boundary, whose fallback is shown while the promise resolves ✅[^D3-fetching].

## [D3] Worked example
The item page of the Fetching Data page, for the URL `/item/42` ✅[^D3-fetching]. `item.tsx` exports the component and a `preload` function next to it; the page calls `preload` before a slower check:
```tsx
// app/item/[id]/item.tsx
async function getItem(id: string) {
  const res = await fetch(`https://api.example.com/items/${id}`)
  return res.json()
}
export const preload = (id: string) => { void getItem(id) }
export default async function Item({ id }: { id: string }) {
  const item = await getItem(id)
  return <div>{item.name}</div>
}

// app/item/[id]/page.tsx
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params            // "42"
  preload(id)                            // (1)
  const isAvailable = await checkIsAvailable(id)   // (2)
  return isAvailable ? <Item id={id} /> : null     // (3)
}
```
1. `preload('42')` calls `getItem('42')` without `await`: the request to `https://api.example.com/items/42` starts and the page does not wait for it.
2. `checkIsAvailable('42')` runs; the item request continues while it does ✅[^D3-fetching].
3. If the page renders `<Item id="42" />`, its `getItem('42')` is an identical `fetch` call, so it reuses the request that `preload()` started ✅[^D3-fetching]. Without step 1, that request would start only now, after the availability check: a request waterfall, which preloading avoids ✅[^D3-fetching].

The page keeps `preload` next to the component that consumes the data, which makes the dependency easier to find if the component is moved or removed ✅[^D3-fetching].

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
| One request in `Promise.all` fails | The entire operation fails ✅[^D3-fetching] | The page names the `Promise.allSettled` method as the way to handle this ✅[^D3-fetching] |
| A layout reads uncached or runtime data (`cookies()`, `headers()`, an uncached fetch) and the segment has a `loading.js` | The layout does not fall back to the same segment's `loading.js`: it blocks navigation until it finishes rendering ✅[^D3-fetching] | `loading.js` sits inside `layout.js`; wrap the access in its own `<Suspense>` boundary or move the fetching into `page.js`. Cache Components reports this with a build-time error ✅[^D3-fetching] |
| A sequential page with a `<Suspense>` around the dependent part only | The page still waits for the first request before displaying anything ✅[^D3-fetching] | The first `await` is outside every boundary; wrap the whole page, for example with `loading.js` ✅[^D3-fetching] |
| A component in `<Suspense>` that only does synchronous work | It completes during prerendering anyway ✅[^D3-caching] | `<Suspense>` provides a fallback but does not itself opt a component into dynamic rendering ✅[^D3-caching] |
| An uncached read or a runtime API access without `<Suspense>`, with Cache Components | The dev overlay shows the blocking-route insight, with the fix "wrap in or move into Suspense" ✅[^D3-caching] | Next.js requires components that cannot complete during prerendering to be handled explicitly ✅[^D3-caching] |
| The same deduplication expected in a Route Handler | `fetch` is not memoized there ✅[^D3-glossary] | Route Handlers are not part of the React component tree ✅[^D3-glossary] |
| One Cache Function preloads with `React.cache`, another consumes | The result is not shared ✅[^D3-migrating] | Each Cache Function has an isolated React cache scope; when the helper reads request data, the guide replaces the wrapper with `'use cache: private'` ✅[^D3-migrating] |
| Bots and crawlers | Next.js waits for data fetching to finish and sends the fully rendered page instead of streaming it ✅[^D3-fetching] | They are served differently from browsers ✅[^D3-fetching] |
| Reading data from the client through a Server Function | Calls are dispatched one at a time ✅[^D3-mutating] | Server Functions are designed for server-side mutations; see `nextjs/data-and-caching/server-functions.md` |

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `loading.js` | Streams the entire page: on navigation the user immediately sees the layout and a loading state ✅[^D3-fetching] | Does not cover the layout of its own segment ✅[^D3-fetching] |
| `<Suspense>` close to the data access | Granular; the option the page recommends for runtime or uncached data ✅[^D3-fetching] | One boundary and one fallback to design per streamed part |
| Fetch in each component that needs the data | No prop drilling; identical `fetch` requests are memoized ✅[^D3-fetching] | Non-`fetch` access needs `React.cache` to share one result ✅[^D3-fetching] |
| Cache the result with `use cache` instead of streaming | The result can become part of the static shell ✅[^D3-caching] | Not for components that require fresh data on every request: the Caching page says not to use `use cache` there ✅[^D3-caching] |

## [D3] Takeaways
- Give every uncached read a decision: `use cache`, or a `<Suspense>` boundary with a designed fallback. [rule-candidate]
- Start independent requests before the first `await` and await them with `Promise.all`; use `Promise.allSettled` when one failure must not fail the rest. [rule-candidate]
- Wrap database and ORM read functions in `React.cache` so components can call them freely within one request. [rule-candidate]
- Put `<Suspense>` as close to the data access as possible; do not let a layout read uncached or request data outside a boundary. [rule-candidate]
- Keep a `preload` function next to the component that consumes its data.

## [D3] Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `nextjs/data-and-caching/caching-and-revalidation-reference.md`
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 4; raw output in `out/4-build-cache-app.txt`, `out/4-update-tag-run.txt` and the server log `out/4-next-start-log.txt`; the lines of next's `revalidate.js` that throw are in `out/source-excerpts.txt`): next 16.5.2 (Turbopack) with `cacheComponents: true`, react and react-dom 19.3.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It called `updateTag` from a form action, a direct client call, a call inside `startTransition`, a Route Handler and a Server Component render, and compared the tagged stamp before and after. `next dev` and the other call sites were not run. Backs: Lookup notes (where `updateTag` may be called). [^D1-lab]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: the two models, defaults with Cache Components. [^D1-caching]
- [Caching and Revalidating (Previous Model)](https://nextjs.org/docs/app/guides/caching) — Next.js docs, 2026. Rank 1. Backs: previous-model defaults, segment config, `unstable_cache` tags. [^D1-prev-model]
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: Client Cache duration and invalidation. [^D1-glossary]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: `use cache` rules, cache key, serialization, constraints, platform support, version history. [^D1-use-cache]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs, 2026. Rank 1. Backs: `use server` placement, POST, `refresh`. [^D1-mutating]
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: what the action response carries, body size limit, status, dispatch. [^D1-server-actions]
- [How to think about data security in Next.js](https://nextjs.org/docs/app/guides/data-security) — Next.js docs, 2026. Rank 1. Backs: origin check, allowed origins, action IDs, closures, return values. [^D1-data-security]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: signature, profiles, call sites, tag rules. [^D1-revalidate-tag]
- [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) — Next.js docs, 2026. Rank 1. Backs: 128 tags per call, 256 characters, idempotent and multiple tags, the `updateTag` call-site wording. [^D1-cache-tag]
- [revalidatePath (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/revalidatePath.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: signature, `path` and `type`, call sites. [^D1-revalidate-path]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: preset profiles, properties and rules, prerender thresholds, nesting, Client Cache effects. [^D1-cachelife]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the 16 API changes, PPR flag removal. [^D1-upgrade-16]
- [How to upgrade to version 15 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-15.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the 15 changes of defaults. [^D1-upgrade-15]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: defaults with Cache Components, `updateTag`, Route Handler and runtime rules, persistence. [^D1-migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: `refresh()`. [^D1-next16]
- [Caching audits: Five antipatterns that cost you performance and money](https://vercel.com/kb/fde/caching-antipatterns) — Vercel Knowledge Base, 2026. Rank 1. Backs: the "Next 16.3+" note. [^D1-antipatterns]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024. Rank 4. Backs: `GET` Route Handlers before 15. [^D1-mistakes]

### D2: `nextjs/data-and-caching/caching-layers.md`
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run D; raw output in `out/D1-fetch-default.txt`, `out/D2-use-cache.txt` and `out/D2-build.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11, `next start`, a counting upstream server. It showed 3 upstream hits for 3 requests to a dynamic page with a plain `fetch` and no `cacheComponents`; with `cacheComponents: true`, 1 hit with the `fetch` inside a `'use cache'` function and 3 without it; and the `partialPrefetching` warning. [^D2-lab]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: the two models, cache keys, storage, the static shell, deploy scope, bots, the worked example. [^D2-caching]
- [Caching and Revalidating (Previous Model)](https://nextjs.org/docs/app/guides/caching) — Next.js docs, 2026. Rank 1. Backs: the previous model's `fetch` default, `force-cache`, `unstable_cache`. [^D2-prev-model]
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: Memoization, Client Cache, Request-time APIs. [^D2-glossary]
- [Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) — Next.js docs, 2026. Rank 1. Backs: the request scope of `React.cache`. [^D2-fetching]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: what `use cache` is, cache output, runtime behaviour per environment, request data, `React.cache` isolation, Draft Mode. [^D2-use-cache]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the `hours` profile, what `stale`, `revalidate` and `expire` do, prerender thresholds. [^D2-cachelife]
- [How to upgrade to version 15 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-15.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the 15 changes of caching defaults. [^D2-upgrade-15]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `fetch` under Cache Components, persistence of the Data Cache against `use cache`. [^D2-migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: opt-in caching with Cache Components. [^D2-next16]
- [Caching audits: Five antipatterns that cost you performance and money](https://vercel.com/kb/fde/caching-antipatterns) — Vercel Knowledge Base, 2026. Rank 1. Backs: what belongs in a cache key. [^D2-antipatterns]

### D3: `nextjs/data-and-caching/fetching-data-in-server-components.md`
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: Suspense fallbacks in the prerendered shell, the blocking-route insight, pushing async work down the tree. [^D3-caching]
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: memoization does not apply in Route Handlers. [^D3-glossary]
- [Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) — Next.js docs, 2026. Rank 1. Backs: `fetch` and database access, memoization, sequential and parallel fetching, `React.cache`, preloading, streaming, the worked example. [^D3-fetching]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs, 2026. Rank 1. Backs: Server Functions are dispatched one at a time. [^D3-mutating]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the isolated `React.cache` scope of a Cache Function. [^D3-migrating]
