---
schema: knowledge-doc/v1
type: concept
topic: nextjs/rendering-and-routing
status: verified
applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "harness probe 2026-12-19 in a browser: next 16.5.2 driven by Chromium headless shell 161.0.8219.4 with Playwright 1.66.1 (image kb-probe-browser1:1.66.1)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, client-cache, staletimes, cachelife, connection, unstable-nostore, force-dynamic, cache-components, suspense, runtime-data, uncached-data, instant-navigation]
derived-from: [nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md]
ranked-sources: true
---

# Client Cache stale times and request-time data in Next.js 16

## Summary
**TL;DR:** `staleTimes` is an experimental `next.config` option that sets, for every route at once, how long page segments stay usable in the browser's Client Cache: `dynamic` defaults to 0 seconds and `static` to 5 minutes ✅[^st][^cl]. With Cache Components, `cacheLife`'s `stale` sets that time per function or per route ✅[^cl], and the `staleTimes` page names `use cache` with `cacheLife` as the stable alternative ✅[^st]. `connection()` says that rendering should wait for an incoming user request before it continues, and it replaces `unstable_noStore` ✅[^conn]; with Cache Components, a component that awaits data needed on every request needs a parent `<Suspense>` boundary ✅[^br], otherwise navigations to the route block instead of being instant ✅[^bpd].
**Use this when:** you tune how long the browser reuses pages, you expect a dynamic page to be reused for 30 seconds and it is not, you choose between `connection()`, `unstable_noStore()` and `export const dynamic = 'force-dynamic'`, or the dev overlay names uncached data or runtime data outside `<Suspense>`.
**Not this doc:** what each `prefetch` value loads and what the Client Cache serves on navigation → `nextjs/rendering-and-routing/navigation-and-prefetching.md`; the static shell, streaming and what makes a route dynamic → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; the `cacheLife` preset and threshold tables → `nextjs/data-and-caching/caching-and-revalidation-reference.md`; replacing every route segment config step by step → `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`; locale routing → `nextjs/rendering-and-routing/internationalize-routes.md`.

## Problem
Three habits from older Next.js versions break quietly in Next.js 16. A team expects the browser to keep a dynamic page for 30 seconds, but that default ended with v15.0.0 ✅[^st]. A team forces fresh data with `export const dynamic = 'force-dynamic'` or `unstable_noStore()`, but once Cache Components is on, a segment that still exports `dynamic` errors ✅[^mig]. A team reads `cookies()` or awaits a database call at the top of a page and gets a message that the route blocks navigations, because nothing gave Next.js a fallback to show ✅[^bpd][^bpr].

## Mental model
**Analogy:** a sandwich counter. The sandwiches made before opening sit in the display and are handed out at once (the static shell). Some items carry a "made to order" ticket and are only prepared when a customer is actually standing there (`connection()`). A card saying "your order is on its way" lets the customer sit down while the kitchen works (a `<Suspense>` fallback); without it, the customer waits at the till until everything is ready (a blocking navigation). Whatever the customer takes away has a "use within" label: until it runs out they eat from the bag instead of queuing again (the stale time of the Client Cache).

**Artifact:** a page assembled from the `connection` page's own example and its rule for Cache Components ✅[^conn]:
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
- **Client Cache:** the browser-side cache in which `staleTimes` caches page segments ✅[^st]. The take-away bag in the analogy.
- **Stale time:** how long the client can use cached data without checking the server; meanwhile the client-side router shows cached content without any network request ✅[^cl]. Example: `cacheLife({ stale: 300 })` is 5 minutes ✅[^cl].
- **Cache Components (`cacheComponents`):** the `next.config` flag under which data fetching is dynamic by default, and Next.js prerenders a static HTML shell that is served immediately while dynamic content streams in when ready ✅[^cc].
- **Runtime data:** a read of `cookies()`, `headers()`, `params` or `searchParams` ✅[^bpr]. Example: `(await cookies()).get('token')`.
- **Uncached data:** a `fetch()` request, a database call, `await connection()` or other asynchronous IO (input/output) ✅[^bpd]. Example: the `await connection()` in the artifact.
- **Instant navigation validation:** with Cache Components, Next.js validates in development whether navigating into each route renders instantly, and surfaces the code that would block it ✅[^mig].

## How it works
Three actors take part:
- **Your components** — their job: declare what they need, via reads of runtime data, uncached data, `connection()`, `use cache` with `cacheLife`, and `<Suspense>` boundaries.
- **The Next.js server and prerenderer** — its job: render as much as possible ahead of time, stop where a component needs a request, and tell the browser how long cached results stay fresh.
- **The client router in the browser** — its job: keep received segments in the Client Cache and decide, on each navigation, whether to reuse them or ask the server.

**A. How long the browser reuses a page**
1. **`staleTimes` has two keys, chosen by how the page was prefetched.** Both are time periods in seconds. `dynamic` is used when the page is neither statically generated nor fully prefetched; `static` is used for statically generated pages, when `<Link>` has `prefetch` set to `true`, and when `router.prefetch` is called ✅[^st]. What each `prefetch` value loads is in `navigation-and-prefetching.md`.
2. **What it leaves alone.** Loading boundaries are considered reusable for the `static` period; shared layouts still are not automatically refetched on every navigation, only the page segment that changes; back/forward caching behaviour does not change ✅[^st].
3. **Its status.** The page marks the option experimental, subject to change and not recommended for production ✅[^st]. It was introduced in v14.2.0, and v15.0.0 changed the `dynamic` default from 30 seconds to 0 seconds ✅[^st].
4. **The per-scope setting with Cache Components.** `cacheLife`'s `stale` controls the Client Cache, not the `Cache-Control` header: the server sends the value in the `x-nextjs-stale-time` response header and the client router uses it to decide when to revalidate ✅[^cl]. The router enforces a minimum of 30 seconds so that prefetched links remain usable, and that minimum only applies to time-based expiration ✅[^cl].
5. **How the two settings meet.** `staleTimes` is global for all routes, while `cacheLife` allows per-function or per-route configuration; updating `staleTimes.static` also updates the `stale` value of the `default` cache profile ✅[^cl]. A scope that omits `stale` gets the `default` profile's 5 minutes ✅[^cl].
6. **A short stale time also changes prerendering.** Content with a `stale` under 30 seconds is excluded from prerenders, because a prefetch would expire before the user could click; a `stale` of at least 30 seconds but under 5 minutes is prerendered but kept out of the route's App Shell ✅[^cl]. The full threshold table is in `caching-and-revalidation-reference.md`.

**B. Saying "render this per request"**

7. **`connection()`.** Its type is `function connection(): Promise<void>`; it takes no parameters and its promise is not meant to be consumed ✅[^conn]. It is for a component that uses no Request-time APIs such as `cookies` or `headers` but still needs different output per request, such as `Math.random()` or `new Date()` ✅[^conn]. Queries from synchronous database drivers such as `better-sqlite3` can complete during prerendering; calling `connection()` before them defers them until a real request ✅[^conn].
8. **What it excludes.** Any component that calls a function awaiting `connection()` is excluded from prerendering, along with the rest of its output ✅[^conn]. With Cache Components, the nearest `<Suspense>` boundary's fallback is prerendered into the static shell, and the code after `connection()` runs at request time ✅[^conn].
9. **`io()` first, `connection()` when a real visitor matters.** With Cache Components, the page says to prefer `io()` for excluding content from the static shell: it works the same way and can also be called inside a `"use cache"` scope, where it resolves immediately. `connection()` is the tool only when rendering should wait for a real user request ✅[^conn].
10. **The older tools.** `connection()` replaces `unstable_noStore` ✅[^conn]. With Cache Components, `unstable_noStore()` is not needed, because nothing is cached unless you add `use cache`; a component that must run at request time calls `connection()` before the work and is wrapped in `<Suspense>` ✅[^mig]. `dynamic = 'force-dynamic'` used to render the whole route for every request and make its `fetch` requests uncached; with Cache Components you remove it, because uncached data and Request-time APIs already run at request time ✅[^mig].

**C. Per-request reads under Cache Components**

11. **The expectation.** Next.js expects a parent `<Suspense>` boundary around any component that awaits data that should be accessed on every user request, so that it can show a useful fallback; it assumes any asynchronous data is needed on every request unless it is cached with `"use cache"` ✅[^br].
12. **Without a boundary.** Next.js cannot prerender the part of the tree that depends on that data, so navigations to the route block instead of being instant ✅[^bpd][^bpr].
13. **An ancestor boundary is not always enough.** It can let the initial route prerender, but during a later client navigation the data without a closer boundary in the destination route delays the route update ✅[^bpd][^bpr].
14. **Two kinds of read, two sets of fixes.** For uncached data the message offers three fixes: Stream (wrap in or move into `<Suspense>`), Cache (cache the component or data) and Block (`export const instant = false`) ✅[^bpd]. For runtime data it offers Stream and Block ✅[^bpr]. The Cache fix does not apply to `connection()`, whose whole point is per-request rendering for the wrapped subtree ✅[^bpd].
15. **A short cache can count as runtime data.** A `use cache` scope is treated as runtime data when its `expire` is under five minutes, its `stale` under 30 seconds, or its `revalidate` is 0 ✅[^bpr].
16. **Validation is on by default.** It runs by default in Cache Components apps; `export const instant = false` opts one segment out, and `experimental.instantInsights.validationLevel: 'manual-warning'` limits it app-wide to segments that export `instant` ✅[^bpd].

## Worked example
**Recorded run** (`probe-17`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). With `cacheComponents: true` and `partialPrefetching: true` set together in `next.config.js` (as the `cacheComponents` page shows ✅[^cc]), the probe runs three `next build`s on the JavaScript form of the artifact page above: Build A keeps `await connection()` inside `<Suspense fallback={<p>Drawing…</p>}>` and checks `.next/server/app/index.html` plus two `GET /` requests under `next start`; Build B removes `<Suspense>`; Build C replaces `connection()` with `unstable_noStore()` inside `<Suspense>`:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17 1

# output (probe-17, exit 0, 25.1 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
--- build A (connection + Suspense): exit 0
┌ ◐ /
req1=0.15497079074464626 req2=0.5958964098876375
--- build B (connection without Suspense): exit 1
Error: Route "/": Next.js encountered uncached or runtime data during prerendering.
- [cache] For uncached data (`fetch`, database calls): cache the access with `"use cache"` (does not apply to `connection()`)
- [block] Set `export const instant = false` to allow a blocking route
Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
--- build C (unstable_noStore with cacheComponents): exit 1
Error: Route "/": Next.js encountered the unstable value `Math.random()` while prerendering.
Learn more: https://nextjs.org/docs/messages/blocking-prerender-random
result: buildA exit=0 routePartial=true shellHasFallback=true shellHasNumber=false reqsDiffer=true; buildB exit=1 blockingDynamic=true cacheFixNotForConnection=true; buildC exit=1 blockingRandom=true mathRandom=true
```

The table records what next 16.5.2 did in that run ✅[^probe-17].

| Moment / variant | Observed outcome | Rule explained by the docs |
|---|---|---|
| Build A (`connection()` in `<Suspense>`) | `next build` exited `0`, route `/` was `◐`; `.next/server/app/index.html` held `<h1>Today</h1>` and `Drawing…` and no `Your number:` | Rendering stops at `await connection()`, and the nearest fallback ships in the static shell ✅[^conn] |
| Two `GET /` requests (`next start`) | Returned two different random numbers after `Your number:` | Code after `connection()` runs at request time ✅[^conn] |
| Build B (`<Suspense>` removed) | `next build` exited `1` with `blocking-prerender-dynamic`, stating the `[cache]` fix does not apply to `connection()` | Without a boundary, navigations block and Cache does not apply to `connection()` ✅[^bpd] |
| Build C (`unstable_noStore()` in `<Suspense>`) | `next build` exited `1` with `blocking-prerender-random` pointing at `Math.random()` | `unstable_noStore()` did not defer `Math.random()` under Cache Components; the guide's replacement is `connection()` plus `<Suspense>` ✅[^mig] |

A second recorded run, for the Client Cache (`probe-22`, image `kb-probe-browser1:1.66.1`: next 16.5.2 with Turbopack, react 19.3.1, driven by Chromium headless shell 161.0.8219.4 through Playwright 1.66.1, Node.js 24.22.1, no network) ✅[^probe-22]. A dynamic page without Cache Components (`/dyn`: `await connection()`, then a render count kept in the server module, so each server render shows a new number), with no `loading.js`, is reached from `/` through default `<Link>` navigations that do not fully prefetch it (no `prefetch={true}`), in two production builds. In each, a fresh browser goes to `/dyn` and back to `/` with `<Link>`, to `/dyn` with `<Link>` again, then to `/` with `<Link>` and back to `/dyn` with the back button. Output, trimmed:

```text
--- no staleTimes: on load 2 prefetch requests for /dyn; <Link> to /dyn: dyn render 1 (1 request for /dyn); <Link> to / and <Link> to /dyn again: dyn render 2 (1 request for /dyn); <Link> to /, then the back button: dyn render 2 (0 requests for /dyn)
--- staleTimes.dynamic 30: on load 2 prefetch requests for /dyn; <Link> to /dyn: dyn render 1 (1 request for /dyn); <Link> to / and <Link> to /dyn again: dyn render 1 (0 requests for /dyn); <Link> to /, then the back button: dyn render 1 (0 requests for /dyn)
```

| Setting | Navigating back to the page with `<Link>` | Browser back button |
|---|---|---|
| No `staleTimes` (since v15.0.0, `dynamic` is 0 seconds) ✅[^st] | The client reflects the latest data of the Page components that the navigation activates ✅[^n15]. Run: `dyn render 2`, after one request for `/dyn` ✅[^probe-22] | Restored from cache, so the browser can restore the scroll position ✅[^n15]. Run: `dyn render 2` again, with no request ✅[^probe-22] |
| `experimental.staleTimes: { dynamic: 30 }` | The Client Cache behaviour from before Next.js 15 comes back ✅[^n15]: the page segment is cached for a period of 30 seconds ✅[^st]. Run, within those 30 seconds: `dyn render 1` again, with no request ✅[^probe-22] | Unchanged ✅[^st]. Run: `dyn render 1`, with no request ✅[^probe-22] |

In both rows, `loading.js` stays cached for 5 minutes, or for the `staleTimes.static` value ✅[^n15]. Not run: a page with `loading.js`, a return after the 30 seconds, and the scroll position.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "The Client Cache keeps dynamic pages for 30 seconds by default" | Not since v15.0.0: the `dynamic` default is 0 seconds ✅[^st] | Next.js 15 set the stale time of Page segments to 0 so the client always reflects the latest Page data on navigation ✅[^n15] |
| `staleTimes` in production | The page does not recommend it for production ✅[^st] | It is experimental; the stable alternative is Cache Components with `use cache` and `cacheLife` ✅[^st] |
| A `cacheLife('seconds')` entry | The blocking-route page's example says Next.js won't prerender it on the server, but the client router can reuse it for up to 30 seconds unless the user refreshes ✅[^br] | The client router enforces at least 30 seconds of `stale` ✅[^cl]; the preset's `expire` of 1 minute excludes it from prerenders ✅[^cl] |
| "`connection()` makes the whole app dynamic" | Wrong: the calling component is excluded from prerendering along with the rest of its output ✅[^conn]; it opts the wrapped subtree into per-request rendering ✅[^bpd] | The nearest `<Suspense>` fallback still goes into the static shell ✅[^conn] |
| Wrapping a `connection()` call in `use cache` | The Cache fix does not apply; use a `<Suspense>` boundary instead ✅[^bpd] | Caching would defeat the purpose of per-request rendering ✅[^bpd] |
| A short `use cache` scope raises the runtime-data message | Set `expire` to at least five minutes, `stale` to at least 30 seconds and `revalidate` above 0, or keep the short lifetime and put the cached work inside `<Suspense>` ✅[^bpr] | Such a scope is treated as runtime data ✅[^bpr] |
| `export const instant = false` to silence the message | Navigations to the route are not instant and the user waits for the full server render before any HTML arrives ✅[^bpd]. It does not clear synchronous IO build errors from calls such as `new Date()`, `Math.random()` and `crypto.randomUUID()` ✅[^mig] | It only disables instant-navigation validation for the segment; it does not disable prerendering ✅[^bpd] |
| One `<Suspense>` around the whole page body | It can pass validation with an empty shell, which defeats instant navigation ✅[^bpd] | A lower boundary keeps more prerendered content visible during the navigation ✅[^bpd] |
| A cookie-dependent `<html lang>` or other root-element attribute | It cannot be wrapped in `<Suspense>`; move the read to a pre-paint client script and add `suppressHydrationWarning` on `<html>` ✅[^bpd] | The document root cannot suspend ✅[^bpd] |
| The blocking-route page versus the 16.3 message pages | The blocking-route page lists `cookies()`, `headers()` and `connection()` under one message and still says "client router cache" ✅[^br]; the 16.3 pages file `await connection()` under uncached data and the request-bound reads under runtime data, with different fixes ✅[^bpd] | Both pages are Rank 1; this doc follows the 16.3 split, where request-bound reads have fixes of their own ✅[^bpd] |
| A `cookies()`, `headers()` or `searchParams` read outside `<Suspense>`, error or insight? ⚖️ open conflict between two Rank 1 sources; the lab run (last column) is an observation on next 16.5.2, not a Rank 1 settlement | Migrating to Cache Components (Rank 1) calls it the `blocking-prerender-runtime` insight ✅[^mig], and says insights do not show in the HTTP response: the route still returns `200` with rendered HTML in development, and the insight appears only in the dev overlay, the dev-server log or the MCP (Model Context Protocol) `get_errors` tool ✅[^mig]. The message pages (Rank 1) call it an error: the blocking-route page lists `cookies()` and `headers()` among its triggers and, for an error that only appears during `next build` (for example in CI, continuous integration), points to `next build --debug-prerender` ✅[^br]; the runtime-data page says the error is part of the Instant Navigations feature introduced in Next.js 16.3 ✅[^bpr] | In the lab run (next 16.5.2 with Turbopack, react 19.3.1, `cacheComponents: true`), an async component that awaited `cookies()` with no `<Suspense>` in the page or the layout made `next build` exit with code 1, after `Route "/cookies-page": Next.js encountered uncached or runtime data during prerendering.` and `Export encountered an error on /cookies-page/page` ✅[^lab]. Under `next dev` the same page answered HTTP 200 with the rendered value, and the dev server logged `Error: Route "/cookies-page": Next.js encountered runtime data during prerendering.` with a code frame pointing at `await cookies()` ✅[^lab]. With the reader wrapped in `<Suspense>`, the build exited with code 0 and listed the route as `◐ (Partial Prerender)` ✅[^lab]. On these versions, then, the page was served with a logged error in development and the build failed. Not run: `headers()` and `searchParams` reads (the dev message names them, with `cookies()` and `params`, as the same runtime data ✅[^lab]), the dev overlay and the MCP `get_errors` tool |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `experimental.staleTimes` | One setting for all routes ✅[^cl] | Experimental and not recommended for production ✅[^st] |
| `cacheLife({ stale })` inside `use cache` | Per-function or per-route control ✅[^cl] | Needs Cache Components ✅[^st]; never below 30 seconds for time-based expiration ✅[^cl] |
| Stream: `<Suspense>` around the read | The static shell ships instantly while the dynamic region streams in ✅[^bpd] | The user sees a loading state for that region on every request ✅[^bpr] |
| Cache: `use cache` on the component or data | The cached response is reused until `cacheLife` revalidates or expires it, or its `cacheTag` is invalidated ✅[^bpd] | Freshness becomes a property of the cache configuration, not the data source ✅[^bpd]; not available for `connection()` ✅[^bpd] |
| Block: `export const instant = false` | For a route that renders per request and has no useful static shell ✅[^bpd] | The navigation blocks until the render completes ✅[^bpd] |
| `io()` instead of `connection()` (with Cache Components) | Also works inside a `"use cache"` scope, where it resolves immediately ✅[^conn] | The page reserves `connection()` for rendering that should wait for a real user request ✅[^conn] |

## Takeaways
- With Cache Components, set how long the browser reuses data with `cacheLife`'s `stale`, not with the experimental `staleTimes`. [rule-candidate]
- When enabling Cache Components, delete `unstable_noStore()` calls and `dynamic = 'force-dynamic'` exports; where code must wait for a real request, call `connection()` in a component inside `<Suspense>`. [rule-candidate]
- Give every component that reads runtime data or uncached data its own nearby `<Suspense>` boundary; an ancestor boundary can still let client navigations block. [rule-candidate]
- Use `export const instant = false` only for a route with no useful static shell, never to silence the message. [rule-candidate]
- Expect fresh Page data on every `<Link>` navigation since Next.js 15 unless `staleTimes.dynamic` says otherwise.

## Verification status
- Verified: 107 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run A; raw output in `out/A1-build-no-suspense.txt`, `out/A2-dev-curl.txt`, `out/A2-next-dev-log.txt`, `out/A2-next-dev-stderr.txt` and `out/A3-build-with-suspense.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11, a tiny app with `cacheComponents: true`, `next build`, `next dev` and curl. It showed the build exit code and messages for `await cookies()` without `<Suspense>`, the HTTP status and log of the same page under `next dev`, and the passing build with `<Suspense>`. The `[cache]` and `[block]` fixes, `headers()`, `searchParams` and `next start` were not run. Backs: Edge cases (runtime data outside `<Suspense>`). [^lab]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17/probes/probe-17.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17/probes/probe-17.js) — the `probe-17` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries each build's exit code, Build A's route marker, shell and request checks, and whether the Build B and Build C messages name `blocking-prerender-dynamic` (with the `[cache]` fix not applying to `connection()`) and `blocking-prerender-random` (with `Math.random()`); the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17/verdicts/round-1.harness.json`. Backs: Worked example (first part). [^probe-17]
- [`research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-22.js`](../../../research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-22.js) — the `probe-22` block of `research/judge-leftovers-2026-12-19/browser-round-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-browser1:1.66.1` (next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Playwright 1.66.1 with Chromium headless shell 161.0.8219.4, Node.js 24.22.1, no network). It runs `next build` and `next start` without and with `experimental.staleTimes: { dynamic: 30 }`, drives each with Chromium, and prints what `/dyn` showed and the requests sent for it at each step, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/browser-round-claude/verdicts/round-2.harness.json`. Backs: Worked example (Client Cache part). [^probe-22]
- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs), 2026. Rank 1. Backs: `staleTimes` keys, defaults, history, experimental status. [^st]
- [connection](https://nextjs.org/docs/app/api-reference/functions/connection) — Vercel (Next.js docs), 2026. Rank 1. Backs: `connection()` purpose, signature, scope, use with Cache Components, `io()`. [^conn]
- [cacheComponents](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents) — Vercel (Next.js docs), 2026. Rank 1. Backs: dynamic by default, the static HTML shell, the flag with `partialPrefetching`. [^cc]
- [cacheLife (docs source at v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel, 2026. Rank 1. Backs: `stale`, the 30-second client minimum, prerender thresholds, relation to `staleTimes`. [^cl]
- [Migrating to Cache Components (docs source at v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel, 2026. Rank 1. Backs: validation, `force-dynamic`, `unstable_noStore`, segment configs, insights, `instant = false`. [^mig]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs), 2026. Rank 1. Backs: what Cache Components expects, triggers, `cacheLife('seconds')` reuse, `--debug-prerender`. [^br]
- [Next.js encountered uncached data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-dynamic) — Vercel (Next.js docs), 2026. Rank 1. Backs: blocking navigations, uncached-data fixes, `connection()` scope, `instant = false`, gotchas. [^bpd]
- [Next.js encountered runtime data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-runtime) — Vercel (Next.js docs), 2026. Rank 1. Backs: runtime versus uncached data, runtime-data fixes, short-cache thresholds. [^bpr]
- [Next.js 15](https://nextjs.org/blog/next-15) — Vercel (Next.js blog), 2024. Rank 1. Backs: the 15.0 change of Page segments' stale time to 0, the `dynamic: 30` opt-in, back/forward and `loading.js` behaviour. [^n15]

## Related
- `nextjs/rendering-and-routing/navigation-and-prefetching.md` — `<Link>`, what each `prefetch` value loads, what the Client Cache serves.
- `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` — prerendering versus dynamic rendering, the static shell, streaming.
- `nextjs/data-and-caching/caching-and-revalidation-reference.md` — `cacheLife` presets, properties and prerender thresholds.
- `nextjs/data-and-caching/caching-layers.md` — the server-side caching layers next to the Client Cache.
- `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` — replacing `dynamic`, `revalidate`, `fetchCache` and `unstable_noStore()` step by step.
- `nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md` — the full investigation, including internationalization.
