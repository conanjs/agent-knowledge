# Joined judge input: 4 typed docs of knowledge/nextjs/

This file joins 4 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


## [D1] Next.js 16 App Router file conventions
Doc D1: `knowledge/nextjs/rendering-and-routing/file-conventions-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]

## [D1] Summary
**TL;DR:** The lookup tables for the `app` directory of Next.js 16: the special files and the order in which they nest (`layout.js` outermost, then `template.js`, `error.js`, `loading.js`, `not-found.js`, and `page.js` innermost ✅[^D1-structure]), the folder-name conventions (`[slug]`, `(group)`, `_private`, `@slot`, `(.)intercept`) ✅[^D1-structure], what `generateStaticParams` must return ✅[^D1-gsp], when a parallel route slot needs a `default.js` ✅[^D1-parallel], and the rules of Route Handlers in `route.js` ✅[^D1-handlers].
**Use this when:** you need the exact file or folder name for a routing feature, the nesting order of the special files, the URL a folder path produces, the shape of `params`, the `default.js` rule that fails a build, or the HTTP methods and caching default of a Route Handler.
**Not this doc:** why a route is prerendered or rendered per request → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; what happens on navigation, including soft and hard navigation of slots → `nextjs/rendering-and-routing/navigation-and-prefetching.md`; `proxy.ts` → `nextjs/build-and-deployment/proxy.md`; `use cache` and revalidation → `nextjs/data-and-caching/`.

## [D1] Scope
The file and folder conventions of the App Router in Next.js 16.x, read from the documentation at version 16.5.2 on 2026-12-16. Covered: the special files of a route segment and their nesting, route groups and private folders, dynamic segments with `generateStaticParams` and `dynamicParams`, parallel routes with `default.js`, intercepting routes, Route Handlers, and `template` versus `layout`. Not covered: the metadata files, `proxy.ts`, the Pages Router, and the route segment config options other than the ones named here. Terms used in the tables:
- **Route segment**: a part of the URL path between two slashes, defined by a folder in the `app` directory ✅[^D1-gloss]. Like one folder level in a file path. Example: `app/blog/authors/page.tsx` has the segments `blog` and `authors` and serves `/blog/authors` ✅[^D1-structure].
- **Special file**: a file whose name Next.js recognizes inside a segment folder, like a labelled drawer in a filing cabinet: the label decides what the content is used for. Example: `app/blog/loading.tsx` becomes the loading UI (user interface) of `/blog`.
- **Slot**: a named place in a layout that a parallel route fills, like a second screen next to the main one. Example: the folder `app/@analytics` is passed to `app/layout.js` as the prop `analytics`. Slots are defined with the `@folder` convention ✅[^D1-parallel].
- **Route Handler**: a function that handles HTTP requests for a specific route, defined in a `route.js` file, using the Web Request and Response APIs ✅[^D1-gloss]. Like a service hatch next to the shop door: same address scheme, no shop floor. Example: `app/api/route.js`.
- Abbreviations: ISR = Incremental Static Regeneration; UI = user interface.

## [D1] Catalog
### Special files of a segment

Rows are in nesting order where one applies: each file wraps the files below it in the same segment ✅[^D1-structure].

| File | Extensions | Role | Nesting |
|---|---|---|---|
| `layout` | `.js` `.jsx` `.tsx` | Layout: UI shared between pages ✅[^D1-structure] | Outermost; layouts in the folder hierarchy are nested and wrap child layouts through their `children` prop ✅[^D1-layouts] |
| `template` | `.js` `.jsx` `.tsx` | Re-rendered layout ✅[^D1-structure] | Between `layout.js` and `error.js`; wraps `error.js`, `loading.js`, `not-found.js` and `page.js`, but not the `layout.js` of the same segment ✅[^D1-template] |
| `error` | `.js` `.jsx` `.tsx` | Error UI; a React error boundary ✅[^D1-structure] | Inside `template` ✅[^D1-structure] |
| `loading` | `.js` `.jsx` `.tsx` | Loading UI; a React Suspense boundary ✅[^D1-structure] | Inside `error` ✅[^D1-structure] |
| `not-found` | `.js` `.jsx` `.tsx` | Not found UI; a React error boundary for "not found" UI ✅[^D1-structure] | Inside `loading` ✅[^D1-structure] |
| `page` | `.js` `.jsx` `.tsx` | Page: UI unique to a route ✅[^D1-structure][^D1-gloss] | Innermost, or a nested `layout.js` takes this place ✅[^D1-structure] |
| `global-error` | `.js` `.jsx` `.tsx` | Global error UI ✅[^D1-structure] | — |
| `route` | `.js` `.ts` | API endpoint ✅[^D1-structure] | Does not participate in layouts ✅[^D1-handlers] |
| `default` | `.js` `.jsx` `.tsx` | Parallel route fallback page ✅[^D1-structure] | Rendered in a slot, see "Parallel routes" |

| Rule | Value |
|---|---|
| Root layout | Required; must contain `html` and `body` tags ✅[^D1-layouts] |
| Nested segments | The components of a route segment are nested inside the components of its parent segment ✅[^D1-structure] |
| When a route is public | Not until a `page.js` or `route.js` file is added to the segment; only the content returned by `page.js` or `route.js` is sent to the client ✅[^D1-structure] |

### `layout` versus `template`

| Aspect | `layout.js` | `template.js` |
|---|---|---|
| On navigation | Preserves state, remains interactive, does not re-render ✅[^D1-layouts] | Is given a unique key, so child Client Components reset their state ✅[^D1-template] |
| Remounts when | — | Its own segment, including its dynamic params, changes; not on navigations within deeper segments, not on search param changes ✅[^D1-template] |
| A `<Suspense>` boundary inside it | Shows its fallback only on first load ✅[^D1-template] | Shows its fallback on every navigation ✅[^D1-template] |
| Component type | Server Component by default ✅[^D1-sc] | Server Component by default ✅[^D1-template] |
| Props | `children`, a page or another layout ✅[^D1-layouts] | `children` (required) ✅[^D1-template] |

### Folder conventions

| Folder name | Meaning | Example path | URL |
|---|---|---|---|
| `folder` | A route segment ✅[^D1-structure] | `app/blog/authors/page.tsx` | `/blog/authors` ✅[^D1-structure] |
| `[segment]` | Dynamic segment, one param ✅[^D1-structure] | `app/blog/[slug]/page.tsx` | `/blog/my-first-post` ✅[^D1-structure] |
| `[...segment]` | Catch-all segment ✅[^D1-structure] | `app/shop/[...slug]/page.tsx` | `/shop/clothing`, `/shop/clothing/shirts` ✅[^D1-structure] |
| `[[...segment]]` | Optional catch-all segment ✅[^D1-structure] | `app/docs/[[...slug]]/page.tsx` | `/docs`, `/docs/layouts-and-pages`, `/docs/api-reference/use-router` ✅[^D1-structure] |
| `(group)` | Route group: organizes routes without affecting the URL, and enables per-group layouts ✅[^D1-gloss] | `app/(shop)/cart/page.tsx` | `/cart` ✅[^D1-structure] |
| `_folder` | Private folder: colocates non-routable files ✅[^D1-structure] | `app/blog/_components/Post.tsx` | Not routable ✅[^D1-structure] |
| `@folder` | Named slot of a parallel route ✅[^D1-structure] | `app/@analytics/views/page.js` | `/views` ✅[^D1-parallel] |
| `(.)folder` | Intercept a route at the same level ✅[^D1-structure] | — | Typical use: preview a sibling route in a modal ✅[^D1-structure] |
| `(..)folder` | Intercept a route of the parent level ✅[^D1-structure] | — | Typical use: open a child of the parent as an overlay ✅[^D1-structure] |
| `(..)(..)folder` | Intercept two levels up ✅[^D1-structure] | — | Typical use: a deeply nested overlay ✅[^D1-structure] |
| `(...)folder` | Intercept from the root ✅[^D1-structure] | — | Typical use: show an arbitrary route in the current view ✅[^D1-structure] |

### Dynamic segments and `params`

| Route | Example URL | `params` (after `await`) |
|---|---|---|
| `app/blog/[slug]/page.js` | `/blog/a` | `{ slug: 'a' }` ✅[^D1-dynroutes] |
| `app/shop/[...slug]/page.js` | `/shop/a/b` | `{ slug: ['a', 'b'] }` ✅[^D1-dynroutes] |
| `app/shop/[[...slug]]/page.js` | `/shop` | `{ slug: undefined }` ✅[^D1-dynroutes] |
| `app/shop/[[...slug]]/page.js` | `/shop/a` | `{ slug: ['a'] }` ✅[^D1-dynroutes] |

| Item | Value |
|---|---|
| Who receives `params` | `layout`, `page`, `route` and `generateMetadata` functions ✅[^D1-dynroutes] |
| How to read it | The prop is a promise: use `async`/`await` or React's `use` function ✅[^D1-dynroutes] |
| In Client Components | A Client Component page reads the prop with `use`; any Client Component can call the `useParams` hook ✅[^D1-dynroutes] |
| Value types | `string`, `string[]`, or `undefined` for optional catch-all segments ✅[^D1-dynroutes] |
| Type helpers | `PageProps<'/route'>`, `LayoutProps<'/route'>`, `RouteContext<'/route'>` ✅[^D1-dynroutes] |

### `generateStaticParams` and `dynamicParams`

| Case | Result |
|---|---|
| Purpose | Used with dynamic route segments to statically generate routes at build time instead of on demand at request time ✅[^D1-gsp] |
| When it runs | During `next dev`, when you navigate to the route; during `next build`, before the corresponding layouts or pages are generated; not called again during revalidation (ISR) ✅[^D1-gsp] |
| Returns a partial list (for example the first 10 posts) | Those paths are rendered at build time, the rest the first time they are visited at runtime ✅[^D1-gsp] |
| Returns an empty array (without Cache Components) | No paths are rendered at build time; all paths are statically rendered the first time they are visited ✅[^D1-gsp] |
| Does not return an array | The route is dynamically rendered: an array must always be returned, even if it is empty ✅[^D1-gsp] |
| With Cache Components and dynamic routes | Must return at least one param; an empty array causes a build error ✅[^D1-gsp] |
| `export const dynamicParams = false` | Only paths provided by `generateStaticParams` are served; unspecified routes return 404, or match in the case of catch-all routes ✅[^D1-gsp] |
| `dynamicParams` with Cache Components | Not available: the option only exists without Cache Components ✅[^D1-gsp] |
| In a dynamic Route Handler | Responses for the returned params are statically generated at build time; requests to other params are handled dynamically at request time ✅[^D1-dynroutes] |

### Parallel routes and `default.js`

| Item | Value |
|---|---|
| Slots and the URL | Slots are not route segments and do not affect the URL structure ✅[^D1-parallel] |
| The `children` slot | `children` is an implicit slot that does not need a folder: `app/page.js` is equivalent to `app/@children/page.js` ✅[^D1-parallel] |
| What `default.js` is | A fallback rendered for unmatched slots during the initial load or a full-page reload ✅[^D1-parallel] |
| Named slot that can be unmatched | Requires a `default.js`; the build fails if one is missing ✅[^D1-parallel] |
| Implicit `children` slot without `default.js` | The build does not fail; a `404` is rendered for the route ✅[^D1-parallel] |
| Named slot inside a catch-all segment, or whose parent segment has no child routes | The build does not require `default.js`; if such a slot is unmatched and has none, a `404` is rendered ✅[^D1-parallel] |
| `default.js` that calls `notFound()` | Renders a `404` for the unmatched slot ✅[^D1-parallel] |
| `default.js` that returns `null` | Renders nothing ✅[^D1-parallel] |
| Static and dynamic slots | Slots at one route segment level cannot be separately prerendered and dynamically rendered: if one slot is dynamic, all slots at that level must be dynamic ✅[^D1-parallel] |
| Reading the active segment of a slot | `useSelectedLayoutSegment` and `useSelectedLayoutSegments` accept a `parallelRouteKey` parameter ✅[^D1-parallel] |

### Intercepting routes

| Item | Value |
|---|---|
| What interception does | Renders another route inside the current layout without changing the URL, for example a details view as a modal over a list ✅[^D1-structure] |
| Folder names | The four `(.)` patterns in "Folder conventions" |
| With parallel routes | Together they create modals that support deep linking: the modal content is shareable through a URL, context is preserved on refresh, backwards navigation closes the modal and forwards navigation reopens it ✅[^D1-parallel] |
| Docs' example, `app/@auth/(.)login/page.tsx` with a `<Link href="/login">` | A click opens the modal instead of navigating to the `/login` page; on refresh or initial load, `/login` shows the main login page ✅[^D1-parallel] |
| Slot content when the modal is not active | A `default.js` in the `@auth` slot that returns `null` ✅[^D1-parallel] |

### Route Handlers (`route.js`)

| Item | Value |
|---|---|
| Supported HTTP methods | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` ✅[^D1-handlers] |
| Unsupported method called | `405 Method Not Allowed` ✅[^D1-handlers] |
| `OPTIONS` not defined | Next.js implements `OPTIONS` automatically and sets the `Allow` response header from the other methods defined in the handler ✅[^D1-routeref] |
| First parameter, `request` | Optional; a `NextRequest`, an extension of the Web Request API ✅[^D1-routeref] |
| Second parameter, `context` | Optional; `params` is a promise that resolves to the dynamic route parameters, for example `Promise<{ team: '1' }>` for `app/dashboard/[team]/route.js` at `/dashboard/1` ✅[^D1-routeref] |
| Where it may live | Anywhere inside the `app` directory, but not at the same route segment level as a `page.js` ✅[^D1-handlers] |
| `app/page.js` + `app/route.js` | Conflict ✅[^D1-handlers] |
| `app/page.js` + `app/api/route.js` | Valid ✅[^D1-handlers] |
| HTTP verbs | Each `route.js` or `page.js` file takes over all HTTP verbs for that route ✅[^D1-handlers] |
| Caching default | Not cached ✅[^D1-handlers] |
| Opting in to caching (without Cache Components) | `GET` only, with a route config option such as `export const dynamic = 'force-static'`; other methods are not cached, even next to a cached `GET` in the same file ✅[^D1-handlers] |
| With Cache Components: `GET` | Runs at request time by default; can be prerendered when it does not access uncached or runtime data ✅[^D1-handlers] |
| With Cache Components: what stops prerendering | Network requests, database queries, async file system operations, request object properties (such as `req.url`, `request.headers`, `request.cookies`, `request.body`), runtime APIs such as `cookies()`, `headers()`, `connection()`, or random values and timestamps ✅[^D1-handlers] |
| With Cache Components: `use cache` | Cannot be used directly inside a Route Handler body; extract it to a helper function ✅[^D1-handlers] |
| With Cache Components: segment config | The `dynamic`, `dynamicParams`, `revalidate`, `fetchCache` and `runtime` exports are not supported ✅[^D1-routeref] |
| Navigation | Does not participate in client-side navigations; link with a plain `<a>` instead of `<Link>` ✅[^D1-handlers] |

## [D1] Lookup notes
- **"All slots need `default.js`" is the short form, not the full rule.** The version 16 upgrade guide says all parallel route slots now require explicit `default.js` files and builds fail without them ✅[^D1-upgrade]. The parallel routes reference, the page for this convention at the same version, states the exceptions listed in the catalog ✅[^D1-parallel]. Both are Rank 1; the catalog follows the reference, and the guide's sentence holds for named slots that can be unmatched.
- **Only the optional catch-all matches the bare path.** `app/docs/[[...slug]]` matches `/docs`; the difference from a catch-all segment is that the route without the parameter is also matched ✅[^D1-dynroutes].
- **A route group never appears in a route literal.** The type for `app/(api)/users/[id]/route.ts` is `RouteContext<'/users/[id]'>` ✅[^D1-routeref].
- **`template` is not "a layout that re-renders everything".** It remounts only when its own segment or that segment's dynamic params change ✅[^D1-template].
- **Route Handler caching changed in Next.js 15.** Before Next.js 15, `GET` Route Handlers were cached by default; starting in Next.js 15 they are uncached by default (a vendor engineering blog, Rank 4) ✅[^D1-mistakes]. The same post says a Server Component does not need to call a Route Handler: both run on the server, so the logic can be called directly, without the additional network hop ✅[^D1-mistakes].
- **A placeholder param defeats validation.** With Cache Components, returning a placeholder such as `[{ slug: '__placeholder__' }]` from `generateStaticParams` and handling it with `notFound()` is possible, but it prevents build-time validation from working effectively and may cause runtime errors ✅[^D1-gsp].
- **Build-time validation covers the sample params only.** With Cache Components, code paths that the sample params do not reach are validated during the first request with a runtime param ✅[^D1-dynroutes].
- **Special Route Handlers.** Metadata files such as `sitemap.ts`, `opengraph-image.tsx` and `icon.tsx` remain static by default unless they use Request-time APIs or dynamic config options ✅[^D1-handlers].

## [D1] Takeaways
- Give every named slot that can be unmatched a `default.js` (`notFound()` or `null`), and decide on purpose what the `children` slot shows after a refresh. [rule-candidate]
- Use `template.js` only where state must reset or effects must re-run on navigation; keep everything else in `layout.js`.
- Never put `route.js` and `page.js` in the same segment. [rule-candidate]
- With Cache Components, return at least one real param from `generateStaticParams`; do not rely on `dynamicParams` or on the `dynamic` export. [rule-candidate]
- Keep non-route files in `_private` folders or outside `app`, and use `(groups)` for per-area layouts.

## [D1] Verification status
- Verified: 118 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] Navigation and prefetching in the Next.js App Router
Doc D2: `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]

## [D2] Summary
**TL;DR:** A `<Link>` navigates without a full page load: Next.js keeps the shared layouts and replaces only the current page with the prefetched loading state or the new page ✅[^D2-linking]. Routes linked with `<Link>` are prefetched when the link enters the viewport, in production only ✅[^D2-link], and how much is prefetched depends on whether the route is static or dynamic and on whether Partial Prefetching is enabled ✅[^D2-link]. The browser keeps the prefetched and visited RSC Payload (React Server Component Payload, the serialized render result) in the in-memory Client Cache ✅[^D2-gloss].
**Use this when:** a navigation feels slow or shows nothing until the server answers, you choose a `prefetch` value for a link or a long list of links, state in a layout survives a navigation that you expected to reset it, an effect does not run again after a navigation, or a parallel route slot shows different content after a refresh.
**Not this doc:** why a route is static or dynamic → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; the `default.js` rules and the intercepting-route folder names → `nextjs/rendering-and-routing/file-conventions-reference.md`; server-side caches, `staleTimes` and `cacheLife` values, revalidation → `nextjs/data-and-caching/`; Transitions in React itself → `react/core/suspense-transitions-and-actions.md`.

## [D2] Problem
A server-rendered page has a built-in delay: the client must wait for the server to respond before the new route can be shown ✅[^D2-linking]. Traditionally a navigation to a server-rendered page also triggers a full page load, which clears state, resets the scroll position and blocks interactivity ✅[^D2-linking]. Next.js hides both with prefetching and client-side transitions, but the result is easy to misread: a layout that "does not re-render" looks like a bug, a link list fires more requests than expected, and a dynamic route with no loading state still waits for the server.

## [D2] Mental model
**Analogy:** a museum visit with a guide. The building, the corridors and the coat you are wearing stay the same from room to room (layouts keep their state); only the room changes (the page). While you look at one room, the guide already fetches the leaflet for each door you can see (prefetching), so stepping through is immediate. For a room that is still being prepared, the guide can hand over a "preparing" card first (the loading state). The leaflets you carry are thrown away when you leave the building and come back in (a page refresh clears the Client Cache).

**Artifact:** the layout from the Next.js docs: one link that is prefetched and one plain anchor that is not ✅[^D2-linking]:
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
- **Prefetching:** loading a route in the background before the user navigates to it ✅[^D2-gloss].
- **Client-side navigation (soft navigation):** the page content updates without a full page reload, keeping shared layouts interactive and preserving browser state ✅[^D2-gloss]. A **hard navigation** is a full-page load, such as a browser refresh ✅[^D2-parallel].
- **Client Cache:** an in-memory cache in the browser that stores the RSC Payload for visited and prefetched routes ✅[^D2-gloss]. Like the leaflets in the visitor's hand.
- **App Shell:** a per-route prerender containing the parts of a page that do not depend on URL data ✅[^D2-gloss]. Example: the frame of `/shop/[slug]` without the product-specific parts.
- **Partial Prefetching:** a prefetching strategy for Cache Components routes where a `<Link>` prefetches a per-route App Shell by default instead of the full page; it is enabled with `partialPrefetching: true` in `next.config.ts` ✅[^D2-gloss].

## [D2] How it works
Three actors take part:
- **The `<Link>` component** — its job: tell the router which routes the user may visit next, via its `href` and `prefetch` props.
- **The client router** — its job: fetch, store and apply route data in the browser, via the Client Cache.
- **The Next.js server** — its job: produce the RSC Payload for a route, via prerendering or a render at request time.

1. **The server produces the payload.** On initial and subsequent navigations, the Server Component Payload is generated on the server before being sent to the client ✅[^D2-linking].
2. **A link becomes visible.** Prefetching happens when a `<Link>` enters the user's viewport, initially or through scroll: Next.js prefetches and loads the linked route and its data in the background. If the prefetched data has expired by the time the user hovers over the link, Next.js will attempt to prefetch it again. Prefetching is only enabled in production ✅[^D2-link].
3. **How much is prefetched, by default.** For a static route, the full route is prefetched; for a dynamic route, prefetching is skipped, or the route is partially prefetched if a `loading.tsx` is present, in which case shared layouts and loading skeletons can be requested ahead of time ✅[^D2-linking]. By skipping or partially prefetching dynamic routes, Next.js avoids unnecessary work on the server for routes the users may never visit ✅[^D2-linking].
4. **The `prefetch` prop chooses the amount** ✅[^D2-link]:

   | `prefetch` value | Without Partial Prefetching | With `partialPrefetching: true` |
   |---|---|---|
   | `"auto"`, `"shell"` or `null` (the default) | Static route: the full route, including all its data. Dynamic route: the partial route down to the nearest segment with a `loading.js` boundary | The per-route App Shell (the route's static and cached content) instead of the full page |
   | `true` or `"prefetch"` | The full route, for static and dynamic routes | The App Shell and cached content that depends on the link's URL data |
   | `"navigation"` | Behaves like `true` | Also renders content deferred with `navigation()`, so that it appears as soon as the user navigates |
   | `false` | Never prefetched, neither on entering the viewport nor on hover | The same |

   The `"shell"`, `"prefetch"` and `"navigation"` values were added in v16.5.0; `"shell"` and `"prefetch"` are aliases for the default and `true`, and only `"navigation"` adds new behavior ✅[^D2-link].
5. **What the App Shell prefetch holds.** With Partial Prefetching enabled, the router prefetches each route's App Shell by default; it includes static content and session data derived from `cookies()` and `headers()`. To also prefetch cached content that depends on a link's URL data, such as `searchParams` or dynamic params, set `prefetch={true}` on that link; this per-link prefetch costs a server invocation per prefetchable link ✅[^D2-caching].
6. **Next.js 16 prefetches less per request.** With layout deduplication, a shared layout is downloaded once when several URLs are prefetched; with incremental prefetching, only the parts not already in the cache are prefetched, rather than entire pages. These changes require no code modifications, and the guide says you may see more individual prefetch requests with much lower total transfer sizes ✅[^D2-upgrade]. The release post adds that the prefetch cache cancels requests when the link leaves the viewport, prioritizes link prefetching on hover or when re-entering the viewport, and re-prefetches links when their data is invalidated ✅[^D2-next16].
7. **The click.** Instead of reloading the page, Next.js updates the content by keeping any shared layouts and UI (user interface), and replacing the current page with the prefetched loading state or a new page if available ✅[^D2-linking]. Next.js also scrolls to the top of the page during client-side transitions ✅[^D2-linking].
8. **What the Client Cache serves.** During client-side navigation, Next.js serves cached layouts and loading states instantly without a server request; pages are not cached by default but are reused during browser back/forward navigation. The cache is cleared on page refresh, and it can be invalidated programmatically with `revalidateTag`, `revalidatePath`, `updateTag`, `router.refresh`, `cookies.set` or `cookies.delete` ✅[^D2-gloss]. Its duration can be configured with `staleTimes` globally, or per route with the `stale` property in `cacheLife`, which the glossary recommends ✅[^D2-gloss].
9. **What a layout keeps.** On navigation, layouts preserve state, remain interactive and do not re-render ✅[^D2-layouts]. A template is the opposite choice: it gets a unique key for its own segment level and remounts when that segment, including its dynamic params, changes; navigations within deeper segments do not remount higher-level templates, and search params do not trigger remounts ✅[^D2-template]. On a remount, any Client Component inside the template resets its state, effects re-synchronize, and the DOM (Document Object Model, the browser's tree of page elements) inside is fully recreated ✅[^D2-template].
10. **Parallel route slots depend on the navigation type.** Next.js keeps track of the active subpage for each slot. On a soft navigation it changes the subpage within the slot while maintaining the other slots' active subpages, even if they do not match the current URL. After a hard navigation it cannot determine the active state for the slots that do not match the current URL, and renders a `default.js` file for them ✅[^D2-parallel].

## [D2] Worked example
An app with the layout above, a static `/blog` page, and a dynamic `/dashboard` route that has `app/dashboard/loading.tsx`. Partial Prefetching is off, the build runs in production, and the nav also holds `<Link href="/dashboard">`.

| Step | What the user does | What Next.js does |
|---|---|---|
| 1 | Opens `/` | Both links are in the viewport, so both routes are prefetched ✅[^D2-link] |
| 2 | — | `/blog` is static: the full route is prefetched. `/dashboard` is dynamic with a `loading.tsx`: it is partially prefetched, so the shared layout and the loading skeleton are requested ahead of time ✅[^D2-linking] |
| 3 | Clicks "Dashboard" | The shared layout is kept, and the current page is replaced with the prefetched loading state ✅[^D2-linking] |
| 4 | Waits | The fallback is swapped for the actual content once it is ready ✅[^D2-linking] |
| 5 | Clicks "Blog" | The page is replaced with the prefetched page; the layout does not re-render and keeps its state ✅[^D2-layouts] |
| 6 | Clicks "Contact" | A plain `<a>` was not prefetched ✅[^D2-linking]; it is an ordinary browser navigation, not a `<Link>` transition |

A second run, for slots. `app/layout.js` renders two slots, `@team` and `@analytics`; `@team` has a `/settings` page and `@analytics` does not. A soft navigation to `/settings` changes the subpage in `@team` and keeps the active subpage of `@analytics`. A refresh on `/settings` makes Next.js render `default.js` for `@analytics` ✅[^D2-parallel].

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| `next dev` | No prefetching ✅[^D2-link] | Prefetching is only enabled in production ✅[^D2-link] |
| Dynamic route with no `loading.tsx`, default `prefetch`, no Partial Prefetching | Prefetching is skipped ✅[^D2-linking]; the user waits for a server response before navigation, which can give the impression that the app is not responding ✅[^D2-linking] | There is no loading state to prefetch; the docs' answer is streaming with `loading.tsx` ✅[^D2-linking] |
| `prefetch={false}` | Static routes are only fetched when the user clicks the link, and dynamic routes need to be rendered on the server first before the client can navigate to them ✅[^D2-linking] | The docs present it for large lists of links, such as an infinite scroll table, and offer prefetching only on hover as a way to reduce resource usage without fully disabling prefetch ✅[^D2-linking] |
| `prefetch="navigation"` on content that reads request data such as cookies | Each of these prefetches is a server render for one user and one link ✅[^D2-link] | The deferred content is rendered at prefetch time ✅[^D2-link] |
| "Layouts re-render on navigation" | Wrong ✅[^D2-layouts]. A `<Suspense>` boundary inside a layout only shows its fallback on first load, while a template shows it on every navigation ✅[^D2-template] | Use `template.js` to resynchronize `useEffect` or to reset the state of child Client Components on navigation ✅[^D2-template] |
| Navigation that changes only search params, under a `template.js` | The template does not remount ✅[^D2-template] | Its key is tied to its own segment and that segment's dynamic params ✅[^D2-template] |
| A fallback in a shared layout | It may cover a page load without covering a client navigation within that layout ✅[^D2-shell] | A route may already have instant UI for one entry point but show an insight for another ✅[^D2-shell] |
| Content behind a sticky or fixed header after navigation | Fix it with the CSS property `scroll-padding-top` ✅[^D2-linking] | Next.js scrolls to the top during client-side transitions ✅[^D2-linking] |
| A Route Handler as a link target | Link to it with a plain `<a>` element instead of `<Link>` ✅[^D2-handlers] | Route Handlers do not participate in layouts or client-side navigations like a page ✅[^D2-handlers] |
| "With Cache Components, a page whose params are found at runtime is never prefetched" | Superseded. A comment by gnoff of 7 January 2026 in a GitHub issue (Rank 6) says such values are always resolved on navigation ✅[^D2-issue85240]; the closing note of 21 August 2026 in the same issue says runtime prefetching is available through Partial Prefetching with `<Link prefetch={true}>` in Next.js 16.3+, including runtime params ✅[^D2-issue85240] | The Rank 1 Caching page settles it for 16.5.2: with Partial Prefetching, `prefetch={true}` also prefetches cached content that depends on `searchParams` or dynamic params ✅[^D2-caching] |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default prefetch | Static routes arrive in full; dynamic routes with a loading state navigate immediately ✅[^D2-linking] | Dynamic routes without a loading state are not prefetched ✅[^D2-linking] |
| `prefetch={true}` with Partial Prefetching | URL-dependent cached content is ready before the click ✅[^D2-caching] | A server invocation per prefetchable link ✅[^D2-caching] |
| `prefetch={false}` | Avoids unnecessary usage of resources when rendering large lists of links ✅[^D2-linking] | Routes are fetched, or rendered on the server, only after the click ✅[^D2-linking] |
| `layout.js` | State and interactivity survive navigation ✅[^D2-layouts] | A `<Suspense>` boundary inside it only shows its fallback on first load ✅[^D2-template] |
| `template.js` | State resets and effects re-synchronize on navigation ✅[^D2-template] | The DOM inside it is fully recreated each time ✅[^D2-template] |

## [D2] Takeaways
- Navigate with `<Link>`; use a plain `<a>` only for Route Handlers and external targets. [rule-candidate]
- Give every dynamic route a `loading.js` or focused `<Suspense>` boundaries, so that there is something to prefetch and to show on click. [rule-candidate]
- Leave `prefetch` at its default; switch a link to `prefetch={false}` (or hover-only) only in large link lists, and to `prefetch={true}` only where the per-link server cost is acceptable. [rule-candidate]
- Put UI that must reset or re-run on navigation in `template.js`, not in `layout.js`. [rule-candidate]
- Test prefetching in a production build; `next dev` does not prefetch.

## [D2] Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D3] Rendering modes and streaming in Next.js 16
Doc D3: `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]

## [D3] Summary
**TL;DR:** A route is rendered either ahead of time (prerendering: at build time or during revalidation, with the result cached) or at request time (dynamic rendering) ✅[^D3-linking]. Without Cache Components, using `searchParams` opts the page into dynamic rendering ✅[^D3-layouts]. With Cache Components (`cacheComponents: true`), prerendering produces a static shell and the parts that need the request stream in behind `<Suspense>`, an approach called Partial Prerendering (PPR), the default behavior with Cache Components ✅[^D3-caching]. In Next.js 16 the request APIs (`params`, `searchParams`, `cookies()`, `headers()`, `draftMode()`) can only be accessed asynchronously ✅[^D3-upgrade].
**Use this when:** a route is rendered per request and you expected a static one (or the reverse), the dev overlay shows a blocking-route insight, a page shows one large loading state instead of its header and navigation, you place a `<Suspense>` boundary or a `loading.js`, or code still reads `params` or `cookies()` synchronously.
**Not this doc:** what `use cache`, `cacheLife` and revalidation do → `nextjs/data-and-caching/`; where code runs (server or client) → `nextjs/rendering-and-routing/server-and-client-components.md`; what a `<Link>` prefetches → `nextjs/rendering-and-routing/navigation-and-prefetching.md`; the exact rules of `generateStaticParams` and `loading.js` nesting → `nextjs/rendering-and-routing/file-conventions-reference.md`; how `<Suspense>` works in React itself → `react/core/suspense-transitions-and-actions.md`.

## [D3] Problem
Two slogans circulate about the App Router: "every page is static unless told otherwise" and "every page is dynamic unless told otherwise". Neither describes Next.js 16, because the answer depends on whether Cache Components is enabled, and on which component reads request data. A team that guesses wrong gets a page that is rendered for every request without need, a page whose header disappears behind a loading state, or a blocking-route insight it does not understand.

## [D3] Mental model
**Analogy:** a railway departure board. The frame, the station name and the column headings are painted once and are the same for every traveller (the static shell). The rows are flip panels: each shows a blank placeholder until the live departure data arrives (a `<Suspense>` fallback, then streamed content). Without Cache Components the choice is per board: either the whole board is painted in advance, or the whole board is assembled fresh for each traveller who looks at it. With Cache Components every board has a painted frame, and only the flip panels wait.

**Artifact:** one page of the Next.js docs with the three kinds of content, here reduced to its skeleton ✅[^D3-caching]:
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
- **Prerendering:** rendering a component at build time or in the background during revalidation; the result is HTML and RSC Payload (React Server Component Payload, the serialized render result), which can be cached and served from a CDN (content delivery network) ✅[^D3-gloss]. Like printing a timetable before the station opens.
- **Dynamic rendering:** rendering a component at request time rather than build time ✅[^D3-gloss]. Like answering each traveller at the counter.
- **Static shell:** the prerendered HTML structure of a page that is served immediately to the browser ✅[^D3-gloss]. Example: the `<header>` and the `Loading your preferences...` fallback above.
- **Streaming:** the server sending parts of a page to the client as they become ready, rather than waiting for the entire page to render; it is enabled automatically with `loading.js` or manual `<Suspense>` boundaries ✅[^D3-gloss]. Like the flip panels turning one by one.
- **ISR** (Incremental Static Regeneration): in a route with dynamic param segments, `generateStaticParams` prerenders the URLs it lists at build time; any other URL is served the App Shell (the URL-independent shell, step 7 below) instantly, then upgraded in the background with its now-known params and cached for the next visitor ✅[^D3-caching]. Like a kiosk that prints a leaflet the first time someone asks for it and keeps copies for later visitors.

## [D3] How it works
Three actors take part:
- **Your components** — their job: say what they need, via reads of request data (`cookies()`, `headers()`, `params`, `searchParams`), data fetches, `'use cache'` and `<Suspense>` boundaries.
- **The Next.js prerenderer** — its job: render as much as it can before any request, via `next build` and revalidation.
- **The Next.js server at request time** — its job: render what needs the request and send it, via streaming.

1. **Two times to render.** Layouts and pages are React Server Components by default, and there are two types of server rendering, based on when it happens: prerendering and dynamic rendering ✅[^D3-linking]. Prerendering is the default for components that do not use Request-time APIs, and a component becomes dynamic when it uses them ✅[^D3-gloss].
2. **Which reads need a request.** The glossary lists the Request-time APIs as `cookies()`, `headers()`, `searchParams` and `draftMode()` ✅[^D3-gloss]. The Caching page lists the *runtime APIs* as `cookies`, `headers`, `searchParams` and `params`, and adds that `generateStaticParams` can prerender specific `params` values at build time ✅[^D3-caching]. The two lists differ (`draftMode()` in one, `params` in the other); `nextjs/data-and-caching/caching-layers.md` records that as an open conflict between the two pages.
3. **Without Cache Components (the previous model).** Using `searchParams` opts the page into dynamic rendering, because it requires an incoming request to read the search parameters from ✅[^D3-layouts]. A `cookies()` read opted the whole route into dynamic rendering ✅[^D3-caching]. If a dynamic segment could be prerendered but is not, because it is missing `generateStaticParams`, the route falls back to dynamic rendering at request time ✅[^D3-linking].
4. **With Cache Components: every route gets a static shell.** The model is enabled by setting `cacheComponents: true` in the Next config file ✅[^D3-caching]. Prerendering then generates a static shell consisting of HTML for initial page loads and a serialized RSC Payload for client-side navigation ✅[^D3-caching]. With Partial Prerendering, the static shell includes all statically renderable content plus the `<Suspense>` fallbacks for dynamic content that streams in later ✅[^D3-gloss]; Suspense boundaries define where the static shell ends and streaming begins ✅[^D3-gloss].
5. **What must be handled explicitly.** Next.js requires you to explicitly handle components that cannot complete during prerendering: it surfaces a validation insight in the dev overlay and the dev server console that names the route and points at fixes (cache the access, move it into a `<Suspense>` boundary, or opt the route out), and this validation keeps every route producing a static shell ✅[^D3-caching]. Components that access runtime APIs should be wrapped in `<Suspense>` ✅[^D3-caching]. A component that requires fresh data on every request is wrapped in `<Suspense>` with a fallback: the fallback ships with the prerendered shell while the async work runs at request time ✅[^D3-caching].
6. **What `<Suspense>` does not do.** `<Suspense>` provides a fallback while async work completes, but it does not itself opt a component into dynamic rendering: a component that only performs synchronous work completes during prerendering whether or not it is wrapped ✅[^D3-caching].
7. **Dynamic params and the shell.** When a route's dynamic params are known at build time, the shell contains that concrete content. When they are not known, the reusable, URL-independent version is the App Shell: the same static shell with the param-specific parts left behind their fallbacks; ISR fills in the concrete versions after the first visit ✅[^D3-caching]. A param that is not provided by `generateStaticParams` is runtime data, so a layout that awaits it at the top cannot be prerendered ✅[^D3-caching].
8. **Streaming with `loading.js`.** With a `loading.tsx` file in the route folder, Next.js automatically wraps the `page.tsx` contents in a `<Suspense>` boundary; the fallback is shown while the route is loading and is swapped for the actual content once ready, and `<Suspense>` can also be used to create loading UI for nested components ✅[^D3-linking].
9. **The request APIs are promises.** Next.js 15 introduced the async Request APIs with temporary synchronous compatibility; starting with Next.js 16, synchronous access is fully removed. This covers `cookies`, `headers`, `draftMode`, `params` in `layout.js`, `page.js`, `route.js`, `default.js` and the image metadata files (`opengraph-image`, `twitter-image`, `icon`, `apple-icon`), and `searchParams` in `page.js` ✅[^D3-upgrade]. Because the `params` prop is a promise, its values are read with `async`/`await` or with React's `use` function ✅[^D3-dynroutes]:
   ```tsx
   // a page.tsx
   export default async function Page({ searchParams }: {
     searchParams: Promise<{ [key: string]: string | string[] | undefined }>
   }) {
     const filters = (await searchParams).filters
   }
   ```
   The type and the read are those of the docs' example ✅[^D3-layouts].
10. **Migrating old code.** The `upgrade` codemod does not run every migration codemod: an app that still uses synchronous `params`, `searchParams`, `cookies()`, `headers()` or `draftMode()` access from the Next.js 15 compatibility period also runs `npx @next/codemod@canary next-async-request-api .` ✅[^D3-upgrade]. `npx next typegen` generates globally available type helpers that help with async `params` and `searchParams` ✅[^D3-upgrade].
11. **Switches.** New App Router apps created with the recommended `create-next-app` defaults already have Cache Components and Partial Prefetching enabled; an existing app adds `cacheComponents` and `partialPrefetching` to its Next config. `partialPrefetching` should be set explicitly, because leaving it unset logs a warning; both features will be enabled everywhere in the next major release, and the options will be removed ✅[^D3-caching]. Next.js 16 removed the experimental PPR flag and the route-level `experimental_ppr`; PPR is opted into with `cacheComponents` ✅[^D3-upgrade].

## [D3] Worked example
The docs' blog page from the Mental model, with Cache Components enabled ✅[^D3-caching]. `BlogPosts` starts with `'use cache'` and fetches the posts; `UserPreferences` reads the `theme` cookie with `(await cookies()).get('theme')?.value || 'light'`.

| Moment | What is rendered | Where it comes from |
|---|---|---|
| Prerendering | The header (static), the blog posts (cached with `use cache`) and the fallback `Loading your preferences...` become part of the static shell ✅[^D3-caching] | Nothing here needs a request |
| A request arrives without a `theme` cookie | The static shell is sent; static and cached content still ship in the initial HTML ✅[^D3-caching] | The shell |
| Same request, shortly after | `Your theme: light` streams in and replaces the fallback: the UI preferences stored in cookies stream in at request time ✅[^D3-caching] | `UserPreferences`, rendered at request time |

Reading `cookies()` in `UserPreferences` does not opt the whole route into dynamic rendering, the way the previous rendering model did ✅[^D3-caching].

A second run, for params: `app/shop/[slug]/layout.tsx` awaits `params` at the top and renders `<Sidebar />`, an `<h1>` with the slug, and `{children}`. If `slug` is not provided by `generateStaticParams`, the layout cannot be prerendered. When the layout instead passes the `params` promise into a `<Suspense>` boundary and the await happens inside it, `<Sidebar />`, `{children}` and the Suspense fallback are all part of the static shell, and only the heading streams in at request time ✅[^D3-caching].

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
| "Every page is static unless told otherwise" | Does not hold as stated: without Cache Components a page that uses `searchParams` is dynamically rendered ✅[^D3-layouts]; with Cache Components each route has a static shell and the rest streams ✅[^D3-caching] | The outcome depends on the model and on what each component reads |
| "Every page is dynamic unless told otherwise" | The Next.js 16 post says that with Cache Components caching is entirely opt-in and all dynamic code in any page, layout or API route is executed at request time by default ✅[^D3-next16]. Next.js still produces a static shell for every route ✅[^D3-caching] | "Dynamic by default" is about code that needs data; static content is still prerendered |
| Uncached read with no `<Suspense>` around it (Cache Components) | The dev overlay surfaces the blocking-route insight, with a fix card: wrap the read in, or move it into, `<Suspense>` ✅[^D3-caching] | The component cannot complete during prerendering |
| `<Suspense>` placed inside the async component that fetches the data | It does not work: the boundary needs to be placed higher than the async component doing the data fetching (a vendor engineering blog, Rank 4) ✅[^D3-mistakes] | A boundary catches what suspends below it |
| A layout or page awaits request-time work near the top | It can block the whole page from rendering ✅[^D3-shell] | The fix in the guide: move `params`, `searchParams` or another request-time read into the Server Component for the region that needs it, and place that component behind `<Suspense>` so its siblings can render while the work resolves ✅[^D3-shell] |
| Static UI inside a boundary that also contains slow or request-time work | The fallback temporarily replaces the static UI too ✅[^D3-shell] | A boundary's fallback replaces everything inside it; the guide says to take stable UI out of the loading state and move the boundary down to the smaller region that can suspend ✅[^D3-shell] |
| An empty `<Suspense>` fallback | Use it only when the resolved component also has no visual footprint, such as an authorization gate that returns `null`; otherwise provide a fallback that reserves space ✅[^D3-shell] | The completed UI would otherwise shift the layout |
| `unauthorized()` or `forbidden()` runs after streaming starts | It can render its UI, but the response status remains `200`; if the HTTP `401` or `403` status matters, check access before streaming begins ✅[^D3-shell] | The status line was already sent |
| Dynamic route without `generateStaticParams` (Cache Components) | Param values are unknown during prerendering, making params runtime data; param access must be wrapped in `<Suspense>` boundaries to provide fallback UI ✅[^D3-dynroutes] | Next.js generates a static shell at build time, and content loads on each request ✅[^D3-dynroutes] |
| Dynamic route with `generateStaticParams` (Cache Components) and a sample param that reaches a wrongly placed runtime read | The build will fail: during the build the route is executed with each sample param, and dynamic content or runtime data accessed incorrectly fails it ✅[^D3-dynroutes] | Build-time validation only covers code paths that execute with the sample params; for runtime params not returned by `generateStaticParams`, validation occurs during the first request ✅[^D3-dynroutes] |
| Code must wait for a real user request | The docs point to `connection()` ✅[^D3-caching] | Nothing else in the component reads request data |
| A bot or crawler requests a page whose metadata is dynamic | Next.js detects it by its user agent, skips the static shell and renders the page dynamically at request time ✅[^D3-caching] | Some bots need the metadata in the `<head>` of the document, and with Partial Prerendering the metadata can stream in after the shell ✅[^D3-caching] |
| "A Request-time API makes the *component* dynamic" (glossary) versus "the whole route" | Both are Rank 1 statements: the glossary's wording ✅[^D3-gloss] matches Cache Components; under the previous model a `cookies()` read opted the whole route into dynamic rendering ✅[^D3-caching] | Each holds for its model |
| "Cache Components is opt-in" (16.0 post) versus "recommended for every app" (16.4 post) | The 16.0 post enables it with `cacheComponents: true` alone ✅[^D3-next16]. The 16.4 post says Cache Components will become the default in Next.js 17, recommends it for every app starting with 16.4, has `create-next-app` enable it for new apps, and says Partial Prefetching, which the first release lacked, is now considered part of the model ✅[^D3-next164] | Each statement holds for its release |

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Await request data at the top of a layout or page | Simple code | It can block the whole page from rendering ✅[^D3-shell] |
| Read request data in the component that needs it, behind `<Suspense>` | The deeper the async work sits in the tree, the more of the page can be prerendered ✅[^D3-caching] | More components and boundaries; each fallback has to be designed |
| One `loading.js` for the route | Next.js wraps the page contents in a boundary automatically ✅[^D3-linking] | With Cache Components enabled, routes that await request data near the top of a layout or page may have a small static shell, sometimes made up of one broad loading state ✅[^D3-shell] |
| Focused `<Suspense>` boundaries | The shell can keep the route's layout, navigation and headings visible instead of replacing the page with one broad fallback ✅[^D3-shell] | More boundaries to place; the `loading.tsx` file can remain as an outer fallback, or be removed when the route no longer needs it ✅[^D3-shell] |

## [D3] Takeaways
- Read `params`, `searchParams`, `cookies()` and `headers()` in the component that needs the value, behind `<Suspense>`, not at the top of a layout or page. [rule-candidate]
- Keep headings, navigation and cached content outside the boundary that wraps request-time work. [rule-candidate]
- Always `await` the request APIs; run the `next-async-request-api` codemod on code that came from Next.js 15. [rule-candidate]
- Put a `<Suspense>` boundary above the async component, never inside it.
- Check authorization before streaming starts when the HTTP status code matters. [rule-candidate]
- Set both `cacheComponents` and `partialPrefetching` explicitly in an existing app.

## [D3] Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D4] Server and Client Components in the Next.js App Router
Doc D4: `knowledge/nextjs/rendering-and-routing/server-and-client-components.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]

## [D4] Summary
**TL;DR:** In the App Router, layouts and pages are Server Components by default, and Client Components are added where a route needs interactivity or browser APIs ✅[^D4-sc]. The `'use client'` directive draws a boundary in the module dependency tree (the graph of files linked by `import`), not in the render tree ✅[^D4-useclient], so a Client Component can still show a Server Component that is passed to it as `children` ✅[^D4-sc]. Client Components can also be rendered on the server during initial page generation ✅[^D4-gloss], so "client" never means "browser only".
**Use this when:** you decide which file gets `'use client'`, a prop fails to cross from a Server Component to a Client Component, a hydration error appears, server code or a secret ends up in a module that the browser loads, or a review finds `'use client'` at the top of a layout or page.
**Not this doc:** when a route is prerendered or rendered per request, and streaming → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; which file is a layout, page or template → `nextjs/rendering-and-routing/file-conventions-reference.md`; Server Functions (`'use server'`) → `nextjs/data-and-caching/`; where `'use client'` goes for UI (user interface) libraries → `react/ui-libraries/styling-and-server-components.md`.

## [D4] Problem
The two names suggest two machines: Server Components on the server, Client Components in the browser. Three wrong conclusions follow from that reading, and each one costs something:
- "A Client Component only runs in the browser", so code that reads `window` or `Date.now()` during render looks safe, and then produces a hydration error.
- "A Client Component cannot contain server-rendered UI", so `'use client'` is moved up to a layout or page, and every module below it is shipped to the browser.
- "Anything can be passed as a prop", so a class instance or a plain function is handed across the boundary and the render fails.

## [D4] Mental model
**Analogy:** a restaurant with a kitchen and tables. Most dishes are finished in the kitchen and arrive ready to eat (Server Components: only the result leaves the kitchen). A few dishes are tabletop grills (Client Components): the kitchen still plates them so they look right on arrival, and the waiter also brings the burner and the instructions so the guest can cook at the table. `'use client'` is a mark on a recipe card, not on a plate: the mark says "this recipe and every recipe it refers to travels to the table". A finished kitchen dish can still be set down inside a tabletop set, because it arrives as a result, not as a recipe.

**Artifact:** a Server Component page that passes one number to a Client Component, following the example of the Next.js docs ✅[^D4-sc] (the docs leave the body of the button as `// ...`; it is filled in here for illustration):
```tsx
// app/[id]/page.tsx — a Server Component (no directive)
import LikeButton from '@/app/ui/like-button'
import { getPost } from '@/lib/data'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const post = await getPost(id)
  return <LikeButton likes={post.likes} />   // only `likes` crosses the boundary
}
```
```tsx
// app/ui/like-button.tsx — a Client Component
'use client'
import { useState } from 'react'

export default function LikeButton({ likes }: { likes: number }) {
  const [count, setCount] = useState(likes)
  return <button onClick={() => setCount(count + 1)}>{count} likes</button>
}
```

Terms used below:
- **RSC Payload** (React Server Component Payload): the serialized result of rendering the Server Components, like the kitchen's ticket that lists each finished dish and where the tabletop grills go. Example: for the page above it holds the rendered output of `Page`, a placeholder for `LikeButton` with a reference to its JavaScript file, and the prop `likes`.
- **Hydration:** React attaching event handlers to HTML that is already on screen, like plugging in a display model that was delivered assembled. Example: the `<button>` is visible before hydration, and its `onClick` works after it.
- **SSR** (server-side rendering): turning components into the page's first HTML on a server.

## [D4] How it works
Four actors take part:
- **The bundler** — its job: decide which modules belong to the server and which to the client, via the `'use client'` directive and the `import` statements.
- **The React Server environment** — its job: render the Server Components and serialize the result, via the RSC Payload.
- **The Next.js server** — its job: produce the first HTML, via the RSC Payload plus the Client Components.
- **The browser** — its job: show the HTML and make the Client Components interactive, via hydration.

1. **Two component types.** React defines a Server Component as a component that renders ahead of time, before bundling, in an environment separate from the client app or the SSR server; that environment can run once at build time on a CI (continuous integration) server or for each request on a web server ✅[^D4-rsc]. In Next.js terms, Server Components are the default component type in the App Router: they render on the server, can fetch data directly, do not add to the client JavaScript bundle, and cannot use state or browser APIs ✅[^D4-gloss]. A Client Component is a component that runs in the browser; in Next.js it can also be rendered on the server during initial page generation, it can use state, effects, event handlers and browser APIs, and it is marked with `"use client"` at the top of a file ✅[^D4-gloss]. There is no directive for Server Components ✅[^D4-rsc].
2. **The directive.** `'use client'` must be at the very beginning of a file, above any imports or other code (comments are OK), written with single or double quotes but not backticks; in a module that is imported from another client-rendered module the directive has no effect ✅[^D4-useclient].
3. **The boundary is in the module graph.** A module graph is a graph of file dependencies: each file is a node, and import/export relationships form the edges ✅[^D4-gloss]. React says `'use client'` introduces a server-client boundary in the module dependency tree, creating a subtree of Client modules ✅[^D4-useclient]; Next.js says it declares a boundary between the Server and Client module graphs ✅[^D4-sc]. Once a file is marked, all of its imports and the components it directly renders are included in the client bundle, so the directive is not needed on every component meant for the client ✅[^D4-sc].
4. **What falls on the client side.** A component usage is a Client Component if it is defined in a module with the directive or is a transitive dependency of such a module; otherwise it is a Server Component ✅[^D4-useclient]. All code that is part of the Client module sub-tree, not only components, is sent to and run by the client, and a single module may be evaluated on the server when imported from server code and on the client when imported from client code ✅[^D4-useclient].
5. **Rendering on the server.** Next.js splits the rendering work into chunks by route segment (layouts and pages), including parallel route slots whether or not they are displayed; Server Components are rendered into the RSC Payload, and Client Components and the RSC Payload are used to prerender HTML ✅[^D4-sc]. The RSC Payload is a compact, serialized representation of the rendered Server Components tree that contains the rendered result of Server Components, placeholders for where Client Components should be rendered with references to their JavaScript files, and any props passed from a Server Component to a Client Component ✅[^D4-sc].
6. **First load in the browser.** The HTML immediately shows a fast non-interactive preview of the route, the RSC Payload is used to reconcile the Client and Server Component trees, and JavaScript hydrates the Client Components; hydration is React's process for attaching event handlers to the DOM (Document Object Model, the browser's tree of page elements) to make the static HTML interactive ✅[^D4-sc].
7. **Later navigations.** The RSC Payload is prefetched and cached for instant navigation, and Client Components are rendered entirely on the client, without the server-rendered HTML ✅[^D4-sc]. Prefetching and the cache are explained in `nextjs/rendering-and-routing/navigation-and-prefetching.md`.
8. **Props must be serializable.** Props are serialized into the RSC Payload, which is inlined in the page's HTML on the initial load and fetched on client-side navigations ✅[^D4-sc]. Serializable props are: primitives (a symbol only when registered with `Symbol.for`), iterables containing serializable values (String, Array, Map, Set, TypedArray and ArrayBuffer), Date, plain objects with serializable properties, functions that are Server Functions, Client or Server Component elements (JSX), and Promises ✅[^D4-useclient]. Not supported: functions that are neither exported from client-marked modules nor marked with `'use server'`, classes, objects that are instances of any other class or that have a null prototype, and symbols not registered globally ✅[^D4-useclient]. When a server-evaluated module imports values from a `'use client'` module, the values must be a React component or supported serializable prop values to be passed to a Client Component; any other use throws an exception ✅[^D4-useclient].
9. **Composition.** A Server Component can be passed as a prop to a Client Component, commonly as `children`; such components are not imported into the Client Component's module graph, they are rendered on the server and passed in as rendered output ✅[^D4-sc]. React states the reason: Client Components can render Server Components because JSX can be passed as props, and a parent-child render relationship does not guarantee the same render environment ✅[^D4-useclient].
10. **Context.** React context is not supported in Server Components; to use it, create a Client Component that accepts `children` and renders the provider ✅[^D4-sc]. Providers should be rendered as deep as possible in the tree, wrapping `{children}` instead of the entire `<html>` document, which makes it easier for Next.js to optimize the static parts of the Server Components ✅[^D4-sc].

## [D4] Worked example
A cart inside a modal, the composition example of the Next.js docs ✅[^D4-sc].

```tsx
// app/ui/modal.tsx
'use client'
export default function Modal({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>   // in the docs' description it toggles visibility with client state
}
```
```tsx
// app/page.tsx — Server Component
import Modal from './ui/modal'
import Cart from './ui/cart'   // no directive: fetches the cart on the server

export default function Page() {
  return (
    <Modal>
      <Cart />
    </Modal>
  )
}
```

| Step | Where | What happens |
|---|---|---|
| 1 | Bundler | `modal.tsx` has `'use client'`, so it and everything it imports go into the client bundle. `cart.tsx` is imported by `page.tsx`, never by `modal.tsx`, so it stays a server module ✅[^D4-sc] |
| 2 | Server | `Page` and `Cart` render. `Cart` is rendered on the server ahead of time even though it is passed as a prop to a Client Component ✅[^D4-sc] |
| 3 | Server | The RSC Payload holds the rendered result of those Server Components, plus a placeholder for `Modal` and a reference to its JavaScript file ✅[^D4-sc] |
| 4 | Server | The Client Component and the RSC Payload are used to prerender HTML ✅[^D4-sc] |
| 5 | Browser | The HTML gives a fast non-interactive preview of the route; then JavaScript hydrates `Modal` ✅[^D4-sc] |

Had `modal.tsx` imported `cart.tsx` itself, step 1 would put `Cart` and its data-fetching code into the client bundle, because all imports of a marked file are included ✅[^D4-sc].

## [D4] Edge cases
| Case | What happens | Why |
|---|---|---|
| Belief: "`'use client'` means the component renders only in the browser" | Wrong: in Next.js, Client Components can also be rendered on the server during initial page generation ✅[^D4-gloss] | In the React working group's discussion (a GitHub discussion, Rank 6), the participant gaearon explains that Client Components are the components React always had, they could be rendered to HTML on a server before, so they still are; "Client" means the "React Client", which typically runs in both environments: in the browser it manages the DOM, elsewhere it generates the initial HTML ✅[^D4-rwg]. React's reference calls Client Components the components "rendered on the client" ✅[^D4-useclient], which holds for that sense of "client" |
| A Client Component whose render uses a `typeof window` branch, `Date.now()` or `Math.random()`, date formatting in the user's locale, external changing data without a snapshot, or invalid HTML nesting | React reports that server-rendered attributes did not match the client properties and that this "won't be patched up"; a browser extension that changes the HTML before React loads can cause the same error ✅[^D4-hydration] | The component rendered once for the first HTML and again in the browser, with different results (error text quoted in a GitHub discussion, Rank 6) |
| Belief: "Server Components replace server-side rendering" | Wrong: React describes SSR as an optional later step that turns the bundle of rendered Server Components and Client Components into the page's initial HTML ✅[^D4-rsc] | RSC adds a new layer that runs before the existing React code and does not change the earlier model (working group discussion, Rank 6) ✅[^D4-rwg] |
| Belief: "a Client Component cannot have Server Component children" | Wrong: a Server Component passed as JSX is fully executed before the Client Component that receives it starts rendering ✅[^D4-useclient] | The boundary is on the module dependency tree, not the render tree ✅[^D4-useclient] |
| A whole object passed as a prop, for example `post` instead of `post.likes` | Every field is serialized into the RSC Payload; the docs say to pass Client Components only the fields they use ✅[^D4-sc] | Props travel in the HTML on the initial load and in the fetched payload on navigations ✅[^D4-sc] |
| A module that reads `process.env.API_KEY` is imported by client code | It can be imported and executed on the client, but will not work as expected: only variables prefixed with `NEXT_PUBLIC_` are included in the client bundle, and others are replaced with an empty string ✅[^D4-sc] | JavaScript modules can be shared between Server and Client Component modules ✅[^D4-sc] |
| The same module with `import 'server-only'` at the top | Importing it into a Client Component is a build-time error ✅[^D4-sc] | The `server-only` package exists to prevent that accidental usage; a matching `client-only` package marks modules with client-only logic such as code that accesses `window` ✅[^D4-sc] |
| A third-party component that uses `useState` but whose module has no `"use client"` | It works inside a Client Component; used directly in a Server Component it causes an error ✅[^D4-sc] | Next.js does not know it uses client-only features; the fix is to re-export it from your own file that starts with `'use client'` ✅[^D4-sc]. Library-specific placement is in `react/ui-libraries/styling-and-server-components.md` |
| `"use client"` added to every file below a boundary | Not needed ✅[^D4-mistakes] | Siblings of a component that is already inside the client boundary become Client Components (a vendor engineering blog, Rank 4) ✅[^D4-mistakes] |

## [D4] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `'use client'` on the files of interactive components only | Smaller client JavaScript bundles: the docs recommend this instead of marking large parts of the UI as Client Components ✅[^D4-sc] | More files, and data must be passed down as serializable props |
| `'use client'` on a layout, page or widely imported module | One directive | All of its imports and the components it renders directly are included in the client bundle ✅[^D4-sc] |
| Server UI passed as `children` into a Client Component | The server part stays out of the Client Component's module graph ✅[^D4-sc] | The Client Component cannot import that component itself; a parent Server Component has to do the wiring |

The Next.js docs list when each type fits: Client Components for state and event handlers, lifecycle logic such as `useEffect`, browser-only APIs and custom hooks; Server Components for fetching data close to the source, using API keys and other secrets without exposing them to the client, and reducing the JavaScript sent to the browser ✅[^D4-sc].

## [D4] Takeaways
- Put `'use client'` on the files of interactive components, never on a layout or page for convenience; this is rule `JB-F9` in `javascript/best-practices/browser-component-frameworks.md`. [rule-candidate]
- Pass server-rendered UI into a Client Component as `children` instead of importing it there. [rule-candidate]
- Pass a Client Component only the fields it uses, and only serializable values. [rule-candidate]
- Add `import 'server-only'` to every module that reads a secret or talks to the database. [rule-candidate]
- Treat a Client Component's render as code that also runs on the server: no `window`, time or random values during render.
- Render context providers as deep in the tree as possible, in a Client Component that takes `children`.

## [D4] Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `nextjs/rendering-and-routing/file-conventions-reference.md`
- `nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md` — the deep dive this doc was synthesized from.
- [Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: layouts are Server Components by default. [^D1-sc]
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: route segment, page, route group, Route Handler. [^D1-gloss]
- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: root layout, nested layouts, layouts on navigation. [^D1-layouts]
- [Project structure and organization](https://nextjs.org/docs/app/getting-started/project-structure) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: special files, component hierarchy, folder conventions, intercept patterns, colocation. [^D1-structure]
- [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: methods, caching, Cache Components behaviour, conflict with `page.js`. [^D1-handlers]
- [template.js (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/template.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: template nesting, key, remount rules. [^D1-template]
- [Parallel Routes (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/parallel-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: slots, `default.js` rules and exceptions, modals with intercepting routes. [^D1-parallel]
- [generateStaticParams (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/generate-static-params.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: return values, `dynamicParams`, Cache Components rule. [^D1-gsp]
- [Dynamic Route Segments (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: `params` shapes and types, Client Component access, validation with sample params. [^D1-dynroutes]
- [route.js (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/route.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: handler parameters, automatic `OPTIONS`, unsupported segment config with Cache Components, `RouteContext`. [^D1-routeref]
- [How to upgrade to version 16 (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: Lookup notes, the "all slots" wording. [^D1-upgrade]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024 (updated December 2026). Rank 4. Backs: Lookup notes, Route Handler caching before Next.js 15, calling a Route Handler from a Server Component. [^D1-mistakes]

### D2: `nextjs/rendering-and-routing/navigation-and-prefetching.md`
- `nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md` — the deep dive this doc was synthesized from.
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: prefetching, client-side navigation, Client Cache, App Shell, Partial Prefetching. [^D2-gloss]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: the App Shell prefetch, `prefetch={true}` with Partial Prefetching and its cost. [^D2-caching]
- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: layouts preserve state on navigation. [^D2-layouts]
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: client-side transitions, static versus dynamic prefetching, `loading.tsx`, disabling prefetching, scrolling. [^D2-linking]
- [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Edge cases, linking to a Route Handler. [^D2-handlers]
- [template.js (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/template.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: template remounts, state reset, Suspense fallbacks in layouts and templates. [^D2-template]
- [Parallel Routes (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/parallel-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: soft and hard navigation of slots. [^D2-parallel]
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: when prefetching happens, the `prefetch` values, production only. [^D2-link]
- [How to upgrade to version 16 (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: layout deduplication, incremental prefetching. [^D2-upgrade]
- [Optimizing the static shell (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/optimizing-the-static-shell.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: Edge cases, a layout fallback and client navigations. [^D2-shell]
- [Next.js 16](https://nextjs.org/blog/next-16) — Vercel (Next.js team), 2025. Rank 1. Backs: behaviour of the prefetch cache. [^D2-next16]
- [Next 16.0: "Use cache" is ignored in dynamic routes (issue 85240)](https://github.com/vercel/next.js/issues/85240) — GitHub issue, 2025–2026. Rank 6. Backs: Edge cases, runtime params and prefetching. [^D2-issue85240]

### D3: `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`
- `nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md` — the deep dive this doc was synthesized from.
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: prerendering, dynamic rendering, Request-time APIs, static shell, streaming, Suspense boundary. [^D3-gloss]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Cache Components, the static shell, runtime APIs, the validation insight, the blog and layout examples, bots, the config switches. [^D3-caching]
- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: `searchParams` and dynamic rendering, the promise types. [^D3-layouts]
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: the two types of server rendering, `loading.tsx`, the fallback to dynamic rendering. [^D3-linking]
- [How to upgrade to version 16 (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: async request APIs, the codemods, removal of the PPR flag. [^D3-upgrade]
- [Optimizing the static shell (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/optimizing-the-static-shell.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: boundary placement, fallbacks, status codes after streaming starts. [^D3-shell]
- [Dynamic Route Segments (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: `params` as a promise, params with Cache Components, build-time validation. [^D3-dynroutes]
- [Next.js 16](https://nextjs.org/blog/next-16) — Vercel (Next.js team), 2025. Rank 1. Backs: Edge cases, caching is opt-in with Cache Components. [^D3-next16]
- [Next.js 16.4](https://nextjs.org/blog/next-16-4) — Vercel (Next.js team), 2026. Rank 1. Backs: Edge cases, Cache Components as the recommended model. [^D3-next164]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024 (updated December 2026). Rank 4. Backs: Edge cases, Suspense placement. [^D3-mistakes]

### D4: `nextjs/rendering-and-routing/server-and-client-components.md`
- `nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md` — the deep dive this doc was synthesized from.
- [Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: defaults, the render flow, the RSC Payload, hydration, the module graph, props, composition, context, third-party components, `server-only`. [^D4-sc]
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: definitions of Server Component, Client Component and module graph. [^D4-gloss]
- [Server Components](https://react.dev/reference/rsc/server-components) — React team, living (v19.3). Rank 1. Backs: React's definition of a Server Component, SSR as an optional step, no directive for Server Components. [^D4-rsc]
- ['use client'](https://react.dev/reference/rsc/use-client) — React team, living (v19.3). Rank 1. Backs: directive rules, the module dependency tree, serializable props, Server Components as JSX props. [^D4-useclient]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024 (updated December 2026). Rank 4. Backs: Edge cases, `"use client"` on every file. [^D4-mistakes]
- [Why do Client Components get SSR'd to HTML? (reactwg/server-components discussion 4)](https://github.com/reactwg/server-components/discussions/4) — React working group discussion, 2023. Rank 6. Backs: Edge cases, the two "Client" and SSR misconceptions. [^D4-rwg]
- [Hydration Error (discussion 72537)](https://github.com/vercel/next.js/discussions/72537) — GitHub discussion, 2024. Rank 6. Backs: Edge cases, the hydration error text. [^D4-hydration]
