---
schema: knowledge-doc/v1
type: concept
topic: nextjs/data-and-caching
status: verified
applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, server-components, fetch, data-fetching, promise-all, react-cache, preload, suspense, streaming, loading-js]
derived-from: [nextjs/data-and-caching/data-and-caching-deep-dive.md]
ranked-sources: true
---

# Fetching data in Server Components (Next.js 16)

## Summary
**TL;DR:** A Server Component fetches its own data with any asynchronous I/O, such as `fetch` or a database client ✅[^fetching]. `fetch` requests are not cached by default and block the page from rendering until they complete, so each one is either cached with `use cache` or streamed behind `<Suspense>` ✅[^fetching]. Awaits written one after another run in sequence; start independent requests first and await them together with `Promise.all` ✅[^fetching].
**Use this when:** you write or review a Server Component that reads data, a page waits for its slowest query before showing anything, the same query runs in several components, or you decide between `loading.js` and a `<Suspense>` boundary.
**Not this doc:** what keeps a result between requests → `nextjs/data-and-caching/caching-layers.md`; writes → `nextjs/data-and-caching/server-functions.md`; fetching in Client Components with a library → `react/data-fetching/client-cache-with-nextjs-app-router.md`; how streaming and Suspense render → `nextjs/rendering-and-routing/` and `react/core/suspense-transitions-and-actions.md`.

## Problem
When data is fetched in Server Components, it is fetched and rendered on the server for each request, and with any slow data request the whole route is blocked from rendering until all the data is fetched ✅[^fetching]. Writing `await` after `await` for requests that do not depend on each other makes them sequential ✅[^fetching]. Deciding where to fetch shared data can also lead to unnecessary prop plumbing; How it works, step 3 explains how to share a result.

## Mental model
**Analogy:** errands in town. Sequential fetching is waiting at the pharmacy counter until the prescription is ready and only then walking to the bakery. Parallel fetching is handing in the prescription, buying bread while it is prepared, and collecting both. Preloading is phoning the order in before leaving home. Streaming is a waiter who brings the starter while the main course is still cooking, instead of holding everything until the last plate is ready.

**Artifact:** two independent requests, started before either is awaited, as the Fetching Data page shows ✅[^fetching]:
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

## How it works
Three actors take part:
- **The Server Component** — its job: ask for the data it renders, via `await` on `fetch` or a database call.
- **The framework** (Next.js with React) — its job: remove duplicate requests within one render and send finished parts of the page early, via memoization and `<Suspense>` boundaries.
- **The data source** (an HTTP API or a database) — its job: answer each request; how fast it answers decides what blocks.

1. **Any async I/O works.** To use `fetch`, turn the component into an asynchronous function and await the call. A database client or ORM can be called directly, because Server Components are rendered on the server and credentials and query logic are not included in the client bundle; the page adds that requests should still be properly authenticated and authorized ✅[^fetching].
2. **An uncached request blocks.** `fetch` requests are not cached by default and will block the page from rendering until the request is complete; the page gives two ways out: the `use cache` directive to cache results, or a `<Suspense>` boundary around the fetching component to stream fresh data at request time ✅[^fetching].
3. **Duplicates are removed inside one render.** Identical `fetch` requests in a React component tree are memoized by default, so a component can fetch the data it needs instead of receiving it through drilled props ✅[^fetching]. For data access that does not use `fetch`, wrap the function in `React.cache`; several components can then call it within the same request while sharing one result, and each request gets its own memoization scope ✅[^fetching].
4. **Sequential by dependency.** Sequential fetching happens when one request depends on data from another, for example playlists that need an artist ID; the first request must resolve quickly, as it blocks everything else, and the page suggests caching its result if the data changes infrequently ✅[^fetching].
5. **Sequential by accident.** Layouts and pages are rendered in parallel by default, so each segment starts fetching as soon as possible; but within any component, multiple `async`/`await` requests are still sequential if placed one after the other ✅[^fetching].
6. **Parallel on purpose.** Start multiple requests by calling `fetch`, then await them with `Promise.all`; requests begin as soon as `fetch` is called ✅[^fetching].
7. **Preloading.** When a component renders after other blocking work, its request starts late even if its inputs are already available. To preload, call the data-fetching function without `await` before the blocking work, then call the same function in the component that consumes the result ✅[^fetching]. The function must deduplicate matching calls: `fetch` is memoized automatically, an ORM or database function is wrapped in `React.cache`, and with Cache Components the function gets `'use cache'`, or `'use cache: private'` if it reads request APIs such as `cookies()` or `headers()` ✅[^fetching].
8. **Streaming.** Breaking the page into smaller chunks and progressively sending them from the server to the client is called streaming; there are two ways to use it, a `loading.js` file that wraps a page, and a `<Suspense>` boundary that wraps a component ✅[^fetching]. `loading.js` is nested inside `layout.js` and automatically wraps `page.js` and any children below in a `<Suspense>` boundary ✅[^fetching]. `<Suspense>` is more granular: content outside the boundary can be shown immediately while the content inside streams in, as long as nothing outside the boundary is awaited first (the sequential case in Edge cases) ✅[^fetching].
9. **With Cache Components, the boundary decides what is prerendered.** The fallback ships with the prerendered shell while the async work runs at request time ✅[^caching]. The deeper the async work sits in the tree, the more of the page can be prerendered; the Caching page calls this the structural pattern Cache Components rewards, for all runtime APIs and async operations like data fetches ✅[^caching].
10. **Handing a promise to a Client Component.** A Server Component can start a fetch without awaiting it and pass the promise as a prop; the Client Component reads it with React's `use` API inside a `<Suspense>` boundary, whose fallback is shown while the promise resolves ✅[^fetching].

## Worked example
**Recorded run** (`probe-12`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The JavaScript counterpart of the Fetching Data page's item example ✅[^fetching] talks to an in-process mock HTTP server where both `/check/<mode>` and `/items/<mode>/42` wait 400 ms before responding. `/item/42` calls `preload('preload', '42')` before awaiting `checkIsAvailable`, then renders `<Item mode="preload" id="42" />` (which calls the same `fetch` URL); `/item-no-preload/42` omits `preload` and calls `getItem` only after `checkIsAvailable`:

```text
# command that runs the recorded probes from the repo (all nine of research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/doc.md, round <n>):
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/worked-nextjs-antigravity <n>
# the probe-12 output below is not from that command: after probe-12's timing was changed to measure from the start of
# /check/<mode>, it ran once with probe-13 from a scratch run folder that was then deleted, and their two rows were
# merged by hand with the seven unchanged round-1 rows into verdicts/round-2.harness.json

# output (probe-12, exit 0, 10.0 s):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build exit: 0
preload: status=200 hits=1 itemMinusCheckStartMs=-1 checkDurMs=403 totalReqMs=795 bodyHasWidget=true
waterfall: status=200 hits=1 itemMinusCheckStartMs=402 checkDurMs=400 totalReqMs=822 bodyHasWidget=true
result: preload hits=1 startedBeforeCheckDone=true; waterfall hits=1 startedAfterCheckDone=true
```

Observed in next 16.5.2 with react 19.3.1 in that run ✅[^probe-12].
1. On `/item/42`, `preload('preload', '42')` started `GET /items/preload/42` **before** the 400 ms `/check/preload` call had finished (`startedBeforeCheckDone=true`), so the two calls overlapped ✅[^fetching].
2. The mock server recorded `hits=1` for `/items/preload/42`, so `<Item>` reused the request that `preload()` started instead of issuing a second `fetch` ✅[^fetching].
3. On `/item-no-preload/42`, `GET /items/waterfall/42` reached the mock server only **after** the 400 ms `/check/waterfall` call had finished (`startedAfterCheckDone=true`): a request waterfall ✅[^fetching].

The page keeps `preload` next to the component that consumes the data, which makes the dependency easier to find if the component is moved or removed ✅[^fetching].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| One request in `Promise.all` fails | The entire operation fails ✅[^fetching] | The page names the `Promise.allSettled` method as the way to handle this ✅[^fetching] |
| A layout reads uncached or runtime data (`cookies()`, `headers()`, an uncached fetch) and the segment has a `loading.js` | The layout does not fall back to the same segment's `loading.js`: it blocks navigation until it finishes rendering ✅[^fetching] | `loading.js` sits inside `layout.js`; wrap the access in its own `<Suspense>` boundary or move the fetching into `page.js`. Cache Components reports this with a build-time error ✅[^fetching] |
| A sequential page with a `<Suspense>` around the dependent part only | The page still waits for the first request before displaying anything ✅[^fetching] | The first `await` is outside every boundary; wrap the whole page, for example with `loading.js` ✅[^fetching] |
| A component in `<Suspense>` that only does synchronous work | It completes during prerendering anyway ✅[^caching] | `<Suspense>` provides a fallback but does not itself opt a component into dynamic rendering ✅[^caching] |
| An uncached read or a runtime API access without `<Suspense>`, with Cache Components | The dev overlay shows the blocking-route insight, with the fix "wrap in or move into Suspense" ✅[^caching] | Next.js requires components that cannot complete during prerendering to be handled explicitly ✅[^caching] |
| The same deduplication expected in a Route Handler | `fetch` is not memoized there ✅[^glossary] | Route Handlers are not part of the React component tree ✅[^glossary] |
| One Cache Function preloads with `React.cache`, another consumes | The result is not shared ✅[^migrating] | Each Cache Function has an isolated React cache scope; when the helper reads request data, the guide replaces the wrapper with `'use cache: private'` ✅[^migrating] |
| Bots and crawlers | Next.js waits for data fetching to finish and sends the fully rendered page instead of streaming it ✅[^fetching] | They are served differently from browsers ✅[^fetching] |
| Reading data from the client through a Server Function | Calls are dispatched one at a time ✅[^mutating] | Server Functions are designed for server-side mutations; see `nextjs/data-and-caching/server-functions.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `loading.js` | Streams the entire page: on navigation the user immediately sees the layout and a loading state ✅[^fetching] | Does not cover the layout of its own segment ✅[^fetching] |
| `<Suspense>` close to the data access | Granular; the option the page recommends for runtime or uncached data ✅[^fetching] | One boundary and one fallback to design per streamed part |
| Fetch in each component that needs the data | No prop drilling; identical `fetch` requests are memoized ✅[^fetching] | Non-`fetch` access needs `React.cache` to share one result ✅[^fetching] |
| Cache the result with `use cache` instead of streaming | The result can become part of the static shell ✅[^caching] | Not for components that require fresh data on every request: the Caching page says not to use `use cache` there ✅[^caching] |

## Takeaways
- Give every uncached read a decision: `use cache`, or a `<Suspense>` boundary with a designed fallback. [rule-candidate]
- Start independent requests before the first `await` and await them with `Promise.all`; use `Promise.allSettled` when one failure must not fail the rest. [rule-candidate]
- Wrap database and ORM read functions in `React.cache` so components can call them freely within one request. [rule-candidate]
- Put `<Suspense>` as close to the data access as possible; do not let a layout read uncached or request data outside a boundary. [rule-candidate]
- Keep a `preload` function next to the component that consumes its data.

## Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/data-and-caching/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: Suspense fallbacks in the prerendered shell, the blocking-route insight, pushing async work down the tree. [^caching]
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: memoization does not apply in Route Handlers. [^glossary]
- [Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) — Next.js docs, 2026. Rank 1. Backs: `fetch` and database access, memoization, sequential and parallel fetching, `React.cache`, preloading, streaming, the worked example. [^fetching]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs, 2026. Rank 1. Backs: Server Functions are dispatched one at a time. [^mutating]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the isolated `React.cache` scope of a Cache Function. [^migrating]
- [`research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-12.js`](../../../research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-12.js) — `probe-12`, verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network), 2026-12-19; result in `verdicts/round-2.harness.json`. Backs: Worked example. [^probe-12]

## Related
- `nextjs/data-and-caching/caching-layers.md` — memoization and the other layers that can hold a result.
- `nextjs/data-and-caching/server-functions.md` — writes, and why reads do not belong in Server Functions.
- `nextjs/data-and-caching/caching-and-revalidation-reference.md` — `use cache` rules and limits.
- `nextjs/rendering-and-routing/` — prerendering, streaming and `loading.js` as rendering mechanisms.
- `react/core/suspense-transitions-and-actions.md` — `<Suspense>` and `use` in React itself.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — fetching in Client Components with a cache library.
- `performance/overload-and-coalescing.md` — request coalescing in general.
