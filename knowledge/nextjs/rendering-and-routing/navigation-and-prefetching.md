---
schema: knowledge-doc/v1
type: concept
topic: nextjs/rendering-and-routing
status: verified
applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3", "harness probes 2026-12-19 in a browser: next 16.5.2 and react 19.3.1 driven by Chromium headless shell 161.0.8219.4 with Playwright 1.66.1 (image kb-probe-browser1:1.66.1)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, link, prefetching, partial-prefetching, app-shell, client-cache, soft-navigation, hard-navigation, layouts, template]
derived-from: [nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md]
ranked-sources: true
---

# Navigation and prefetching in the Next.js App Router

## Summary
**TL;DR:** A `<Link>` navigates without a full page load: Next.js keeps the shared layouts and replaces only the current page with the prefetched loading state or the new page ✅[^linking]. Routes linked with `<Link>` are prefetched when the link enters the viewport, in production only ✅[^link], and how much is prefetched depends on whether the route is static or dynamic and on whether Partial Prefetching is enabled ✅[^link]. The browser keeps the prefetched and visited RSC Payload (React Server Component Payload, the serialized render result) in the in-memory Client Cache ✅[^gloss].
**Use this when:** a navigation feels slow or shows nothing until the server answers, you choose a `prefetch` value for a link or a long list of links, state in a layout survives a navigation that you expected to reset it, an effect does not run again after a navigation, or a parallel route slot shows different content after a refresh.
**Not this doc:** why a route is static or dynamic → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; the `default.js` rules and the intercepting-route folder names → `nextjs/rendering-and-routing/file-conventions-reference.md`; server-side caches, `staleTimes` and `cacheLife` values, revalidation → `nextjs/data-and-caching/`; Transitions in React itself → `react/core/suspense-transitions-and-actions.md`.

## Problem
A server-rendered page has a built-in delay: the client must wait for the server to respond before the new route can be shown ✅[^linking]. Traditionally a navigation to a server-rendered page also triggers a full page load, which clears state, resets the scroll position and blocks interactivity ✅[^linking]. Next.js hides both with prefetching and client-side transitions, but the result is easy to misread: a layout that "does not re-render" looks like a bug, a link list fires more requests than expected, and a dynamic route with no loading state still waits for the server.

## Mental model
**Analogy:** a museum visit with a guide. The building, the corridors and the coat you are wearing stay the same from room to room (layouts keep their state); only the room changes (the page). While you look at one room, the guide already fetches the leaflet for each door you can see (prefetching), so stepping through is immediate. For a room that is still being prepared, the guide can hand over a "preparing" card first (the loading state). The leaflets you carry are thrown away when you leave the building and come back in (a page refresh clears the Client Cache).

**Artifact:** the layout from the Next.js docs: one link that is prefetched and one plain anchor that is not ✅[^linking]:
```tsx
// app/layout.tsx
import Link from 'next/link'

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>
        <nav>
          <Link href="/blog">Blog</Link>      {/* prefetched when hovered or when it enters the viewport */}
          <a href="/contact">Contact</a>      {/* no prefetching */}
        </nav>
        {children}
      </body>
    </html>
  )
}
```

Terms used below:
- **Prefetching:** loading a route in the background before the user navigates to it ✅[^gloss].
- **Client-side navigation (soft navigation):** the page content updates without a full page reload, keeping shared layouts interactive and preserving browser state ✅[^gloss]. A **hard navigation** is a full-page load, such as a browser refresh ✅[^parallel].
- **Client Cache:** an in-memory cache in the browser that stores the RSC Payload for visited and prefetched routes ✅[^gloss]. Like the leaflets in the visitor's hand.
- **App Shell:** a per-route prerender containing the parts of a page that do not depend on URL data ✅[^gloss]. Example: the frame of `/shop/[slug]` without the product-specific parts.
- **Partial Prefetching:** a prefetching strategy for Cache Components routes where a `<Link>` prefetches a per-route App Shell by default instead of the full page; it is enabled with `partialPrefetching: true` in `next.config.ts` ✅[^gloss].

## How it works
Three actors take part:
- **The `<Link>` component** — its job: tell the router which routes the user may visit next, via its `href` and `prefetch` props.
- **The client router** — its job: fetch, store and apply route data in the browser, via the Client Cache.
- **The Next.js server** — its job: produce the RSC Payload for a route, via prerendering or a render at request time.

1. **The server produces the payload.** On initial and subsequent navigations, the Server Component Payload is generated on the server before being sent to the client ✅[^linking].
2. **A link becomes visible.** Prefetching happens when a `<Link>` enters the user's viewport, initially or through scroll: Next.js prefetches and loads the linked route and its data in the background. If the prefetched data has expired by the time the user hovers over the link, Next.js will attempt to prefetch it again. Prefetching is only enabled in production ✅[^link].
3. **How much is prefetched, by default, without Partial Prefetching.** For a static route, the full route is prefetched; for a dynamic route, prefetching is skipped, or the route is partially prefetched if a `loading.tsx` is present, in which case shared layouts and loading skeletons can be requested ahead of time ✅[^linking]. (What a browser run sent for a dynamic route without `loading.tsx` is in Edge cases.) By skipping or partially prefetching dynamic routes, Next.js avoids unnecessary work on the server for routes the users may never visit ✅[^linking].
4. **The `prefetch` prop chooses the amount** ✅[^link]:

   | `prefetch` value | Without Partial Prefetching | With `partialPrefetching: true` |
   |---|---|---|
   | `"auto"`, `"shell"` or `null` (the default) | Static route: the full route, including all its data. Dynamic route: the partial route down to the nearest segment with a `loading.js` boundary | The per-route App Shell (the route's static and cached content) instead of the full page |
   | `true` or `"prefetch"` | The full route, for static and dynamic routes | The App Shell and cached content that depends on the link's URL data |
   | `"navigation"` | Behaves like `true` | Also renders content deferred with `navigation()`, so that it appears as soon as the user navigates |
   | `false` | Never prefetched, neither on entering the viewport nor on hover | The same |

   The `"shell"`, `"prefetch"` and `"navigation"` values were added in v16.5.0; `"shell"` and `"prefetch"` are aliases for the default and `true`, and only `"navigation"` adds new behavior ✅[^link].
5. **What the App Shell prefetch holds.** With Partial Prefetching enabled, the router prefetches each route's App Shell by default; it includes static content and session data derived from `cookies()` and `headers()`. To also prefetch cached content that depends on a link's URL data, such as `searchParams` or dynamic params, set `prefetch={true}` on that link; this per-link prefetch costs a server invocation per prefetchable link ✅[^caching].
6. **Next.js 16 prefetches less per request.** With layout deduplication, a shared layout is downloaded once when several URLs are prefetched; with incremental prefetching, only the parts not already in the cache are prefetched, rather than entire pages. These changes require no code modifications, and the guide says you may see more individual prefetch requests with much lower total transfer sizes ✅[^upgrade]. The release post adds that the prefetch cache cancels requests when the link leaves the viewport, prioritizes link prefetching on hover or when re-entering the viewport, and re-prefetches links when their data is invalidated ✅[^next16].
7. **The click.** Instead of reloading the page, Next.js updates the content by keeping any shared layouts and UI (user interface), and replacing the current page with the prefetched loading state or a new page if available ✅[^linking]. When a `<Link>` navigates to a new Page, the scroll position stays the same as long as that Page is visible in the viewport; otherwise Next.js scrolls to the top of the first Page element, unless `scroll={false}` disables that behavior ✅[^link].
8. **What the Client Cache serves.** During client-side navigation, Next.js serves cached layouts and loading states instantly without a server request; pages are not cached by default but are reused during browser back/forward navigation. The cache is cleared on page refresh, and it can be invalidated programmatically with `revalidateTag`, `revalidatePath`, `updateTag`, `router.refresh`, `cookies.set` or `cookies.delete` ✅[^gloss]. Its duration can be configured with `staleTimes` globally, or per route with the `stale` property in `cacheLife`, which the glossary recommends ✅[^gloss].
9. **What a layout keeps.** On navigation, layouts preserve state, remain interactive and do not re-render ✅[^layouts]. A template is the opposite choice: it gets a unique key for its own segment level and remounts when that segment, including its dynamic params, changes; navigations within deeper segments do not remount higher-level templates, and search params do not trigger remounts ✅[^template]. On a remount, any Client Component inside the template resets its state, effects re-synchronize, and the DOM (Document Object Model, the browser's tree of page elements) inside is fully recreated ✅[^template].
10. **Parallel route slots depend on the navigation type.** Next.js keeps track of the active subpage for each slot. On a soft navigation it changes the subpage within the slot while maintaining the other slots' active subpages, even if they do not match the current URL. After a hard navigation it cannot determine the active state for the slots that do not match the current URL, and renders a `default.js` file for them ✅[^parallel].

## Worked example
One recorded run, in the harness probe `probe-21` on 2026-12-19: next 16.5.2 (Turbopack, `next build` then `next start`, so prefetching runs), react 19.3.1, driven by Chromium headless shell 161.0.8219.4 through Playwright 1.66.1, Node.js 24.22.1 on Linux, no network ✅[^probe-21]. The app has the layout above, a static `/blog` page, a dynamic `/dashboard` route (`await connection()`, then 1.5 s) with `app/dashboard/loading.js`, and a `/contact` page; the nav also holds `<Link href="/dashboard">` and a Client Component counter. Partial Prefetching and Cache Components are off. Before the navigation clicks, the probe clicks the counter twice and sets a marker on `window`; a full page load would reset both.

Output, trimmed (`prefetch` marks a request with `Next-Router-Prefetch: 1`, `segment=` its `Next-Router-Segment-Prefetch` header):
```text
┌ ○ /
├ ○ /blog
├ ○ /contact
├ ƒ /dashboard
--- step 1, open / (HTTP 200); requests:
    document /
    fetch /blog RSC prefetch segment=/_tree
    fetch /dashboard RSC prefetch segment=/_tree
    fetch /dashboard RSC prefetch
    fetch /blog RSC prefetch segment=/blog/__PAGE__
--- step 2, prefetched: /blog yes, /dashboard yes, /contact no; /dashboard prefetch responses hold "dashboard loading": yes, "dashboard data": no
--- steps 3-4, click Dashboard: #page showed home -> dashboard loading -> dashboard data; layout count 2; window marker kept; URL /dashboard; requests:
    fetch /dashboard RSC
--- step 5, click Blog: #page blog page; layout count 2; window marker kept; requests:
--- step 6, click Contact: #page contact page; layout count 0; window marker gone; requests:
    document /contact
```

| Step | What the user does | What Next.js does, per the docs | Observed |
|---|---|---|---|
| 1 | Opens `/` | Both links are in the viewport, so both routes are prefetched ✅[^link] | Prefetch requests for `/blog` and `/dashboard`, none for `/contact` ✅[^probe-21] |
| 2 | — | `/blog` is static: the full route is prefetched. `/dashboard` is dynamic with a `loading.tsx`: it is partially prefetched, so the shared layout and the loading skeleton are requested ahead of time ✅[^linking] | `/blog`: the route tree and the page segment (`/blog/__PAGE__`). `/dashboard`: the route tree and one more prefetch, whose responses held the loading text and not the page's data ✅[^probe-21] |
| 3 | Clicks "Dashboard" | The shared layout is kept, and the current page is replaced with the prefetched loading state ✅[^linking] | The page showed `dashboard loading`, and the click sent one request for `/dashboard`; the layout's counter still read 2 and the marker was still set ✅[^probe-21] |
| 4 | Waits | The fallback is swapped for the actual content once it is ready ✅[^linking] | `dashboard data` replaced the loading text ✅[^probe-21] |
| 5 | Clicks "Blog" | The page is replaced with the prefetched page; the layout does not re-render and keeps its state ✅[^layouts] | `blog page`, with no request for `/blog`; counter 2, marker still set ✅[^probe-21] |
| 6 | Clicks "Contact" | A plain `<a>` was not prefetched ✅[^linking]; it is an ordinary browser navigation, not a `<Link>` transition | A document request for `/contact`; counter 0 and the marker gone: a full page load ✅[^probe-21] |

The same run, for slots, after the Parallel Routes reference: `app/slots/layout.js` renders `children` and two slots, `@team` and `@analytics`; `@team` has a `settings` page and `@analytics` does not; `@analytics` and `children` each have a `default.js` (the reference's example puts the slots in the root layout, at `/settings`). Per the reference, a soft navigation to `/settings` changes the subpage in `@team` and keeps the active subpage of `@analytics`, and a refresh on `/settings` makes Next.js render `default.js` for `@analytics` ✅[^parallel]. In the run ✅[^probe-21]:
```text
--- slots: open /slots: children 'slots home', team 'team home', analytics 'analytics home'
    <Link> to /slots/settings: children 'slots home', team 'team settings', analytics 'analytics home', marker kept
    refresh (HTTP 200): children 'children default', team 'team settings', analytics 'analytics default'
```

Not run: Partial Prefetching, `prefetch` values other than the default, hover, scrolling, slow networks and `next dev`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `next dev` | No prefetching ✅[^link] | Prefetching is only enabled in production ✅[^link] |
| Dynamic route with no `loading.tsx`, default `prefetch`, no Partial Prefetching | Prefetching is skipped ✅[^linking]; the user waits for a server response before navigation, which can give the impression that the app is not responding ✅[^linking]. In a browser run (next 16.5.2, Chromium 161.0.8219.4, a production build, a page that calls `await connection()`), the router still sent two prefetch requests for such a route once its link was on screen, one of them for the route tree (`Next-Router-Segment-Prefetch: /_tree`); the click then sent one more request for the page before it showed. What those prefetch responses held was not recorded ✅[^probe-22] | There is no loading state to prefetch; the docs' answer is streaming with `loading.tsx` ✅[^linking] |
| `prefetch={false}` | Static routes are only fetched when the user clicks the link, and dynamic routes need to be rendered on the server first before the client can navigate to them ✅[^linking] | The docs present it for large lists of links, such as an infinite scroll table, and offer prefetching only on hover as a way to reduce resource usage without fully disabling prefetch ✅[^linking] |
| `prefetch="navigation"` with Partial Prefetching enabled, on content that reads request data such as cookies | Each of these prefetches is a server render for one user and one link ✅[^link] | Content deferred with `navigation()` is rendered at prefetch time; without Partial Prefetching, `"navigation"` behaves like `true` ✅[^link] |
| "Layouts re-render on navigation" | Wrong ✅[^layouts]. A `<Suspense>` boundary inside a layout only shows its fallback on first load, while a template shows it on every navigation ✅[^template] | Use `template.js` to resynchronize `useEffect` or to reset the state of child Client Components on navigation ✅[^template] |
| Navigation that changes only search params, under a `template.js` | The template does not remount ✅[^template] | Its key is tied to its own segment and that segment's dynamic params ✅[^template] |
| A fallback in a shared layout | It may cover a page load without covering a client navigation within that layout ✅[^shell] | A route may already have instant UI for one entry point but show an insight for another ✅[^shell] |
| Content behind a sticky or fixed header after navigation | You can fix it with the CSS property `scroll-padding-top` ✅[^linking] | For the scroll-position rules and `scroll={false}`, see [How it works, step 7](#how-it-works) |
| A Route Handler as a link target | Link to it with a plain `<a>` element instead of `<Link>` ✅[^handlers] | Route Handlers do not participate in layouts or client-side navigations like a page ✅[^handlers] |
| "With Cache Components, a page whose params are found at runtime is never prefetched" | Superseded. A comment by gnoff of 7 January 2026 in a GitHub issue (Rank 6) says such values are always resolved on navigation ✅[^issue85240]; the closing note of 21 August 2026 in the same issue says runtime prefetching is available through Partial Prefetching with `<Link prefetch={true}>` in Next.js 16.3+, including runtime params ✅[^issue85240] | The Rank 1 Caching page settles it for 16.5.2: with Partial Prefetching, `prefetch={true}` also prefetches cached content that depends on `searchParams` or dynamic params ✅[^caching] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default prefetch, with Partial Prefetching disabled | Once the prefetch has finished, static routes arrive in full and dynamic routes with a loading state navigate immediately; on slow or unstable networks, prefetching may not finish before the click and the `loading.js` fallback may not appear immediately ✅[^linking] | When `prefetch` uses its default value and Partial Prefetching is disabled, dynamic routes without a loading state are not prefetched ✅[^linking][^link] |
| `prefetch={true}` with Partial Prefetching | URL-dependent cached content can be ready before the click once its prefetch completes ✅[^caching] | A server invocation per prefetchable link ✅[^caching]; on slow or unstable networks, prefetching may not finish before the user clicks the link ✅[^linking] |
| `prefetch={false}` | Avoids unnecessary usage of resources when rendering large lists of links ✅[^linking] | Routes are fetched, or rendered on the server, only after the click ✅[^linking] |
| `layout.js` | State and interactivity survive navigation ✅[^layouts] | A `<Suspense>` boundary inside it only shows its fallback on first load ✅[^template] |
| `template.js` | State resets and effects re-synchronize on navigation ✅[^template] | The DOM inside it is fully recreated each time ✅[^template] |

## Takeaways
- Navigate with `<Link>`; use a plain `<a>` only for Route Handlers and external targets. [rule-candidate]
- Give every dynamic route a `loading.js` or focused `<Suspense>` boundaries, so that there is something to prefetch and to show on click. [rule-candidate]
- Leave `prefetch` at its default; switch a link to `prefetch={false}` (or hover-only) only in large link lists, and to `prefetch={true}` only where the per-link server cost is acceptable. [rule-candidate]
- Put UI that must reset or re-run on navigation in `template.js`, not in `layout.js`. [rule-candidate]
- Test prefetching in a production build; `next dev` does not prefetch.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md` — the deep dive this doc was synthesized from.
- [`research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-21.js`](../../../research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-21.js) — the `probe-21` block of `research/judge-leftovers-2026-12-19/browser-round-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-browser1:1.66.1` (next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Playwright 1.66.1 with Chromium headless shell 161.0.8219.4, Node.js 24.22.1, no network). It builds and starts the app, drives it with Chromium, and prints each request with the router's prefetch headers, what the page showed after each click, the layout's counter, the `window` marker and the slots' contents, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/browser-round-claude/verdicts/round-2.harness.json`. Backs: Worked example. [^probe-21]
- [`research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-22.js`](../../../research/judge-leftovers-2026-12-19/browser-round-claude/probes/probe-22.js) — the `probe-22` block of the same file, run the same way and in the same image: a dynamic page with no `loading.js`, linked with a default `<Link>`, in two production builds; it prints the requests the browser sent for the page at each step. Backs: Edge cases (a dynamic route without `loading.tsx`). [^probe-22]
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: prefetching, client-side navigation, Client Cache, App Shell, Partial Prefetching. [^gloss]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: the App Shell prefetch, `prefetch={true}` with Partial Prefetching and its cost. [^caching]
- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: layouts preserve state on navigation. [^layouts]
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: client-side transitions, static versus dynamic prefetching, `loading.tsx`, disabling prefetching, slow networks, `scroll-padding-top`. [^linking]
- [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Edge cases, linking to a Route Handler. [^handlers]
- [template.js (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/template.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: template remounts, state reset, Suspense fallbacks in layouts and templates. [^template]
- [Parallel Routes (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/parallel-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: soft and hard navigation of slots. [^parallel]
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: when prefetching happens, the `prefetch` values, production only, scroll-position rules and `scroll={false}`. [^link]
- [How to upgrade to version 16 (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: layout deduplication, incremental prefetching. [^upgrade]
- [Optimizing the static shell (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/optimizing-the-static-shell.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: Edge cases, a layout fallback and client navigations. [^shell]
- [Next.js 16](https://nextjs.org/blog/next-16) — Vercel (Next.js team), 2025. Rank 1. Backs: behaviour of the prefetch cache. [^next16]
- [Next 16.0: "Use cache" is ignored in dynamic routes (issue 85240)](https://github.com/vercel/next.js/issues/85240) — GitHub issue, 2025–2026. Rank 6. Backs: Edge cases, runtime params and prefetching. [^issue85240]

## Related
- `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` — what makes a route static or dynamic, and streaming.
- `nextjs/rendering-and-routing/file-conventions-reference.md` — `loading.js`, `template.js`, `default.js` and slot rules.
- `nextjs/rendering-and-routing/server-and-client-components.md` — what the RSC Payload contains.
- `nextjs/data-and-caching/caching-layers.md` — the server-side caching layers next to the Client Cache.
- `nextjs/data-and-caching/` — revalidation and the functions that invalidate the Client Cache.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — a client data cache next to the App Router's own cache.
- `react/core/suspense-transitions-and-actions.md` — Transitions and Suspense in React itself.
