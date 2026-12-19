---
schema: knowledge-doc/v1
type: reference
topic: nextjs/rendering-and-routing
status: verified
applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nextjs, app-router, file-conventions, layout, template, loading, error, not-found, route-groups, dynamic-segments, generatestaticparams, dynamicparams, parallel-routes, default-js, intercepting-routes, route-handlers]
derived-from: [nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md]
ranked-sources: true
---

# Next.js 16 App Router file conventions

## Summary
**TL;DR:** The lookup tables for the `app` directory of Next.js 16: the special files and the order in which they nest (`layout.js` outermost, then `template.js`, `error.js`, `loading.js`, `not-found.js`, and `page.js` innermost ✅[^structure]), the folder-name conventions (`[slug]`, `(group)`, `_private`, `@slot`, `(.)intercept`) ✅[^structure], what `generateStaticParams` must return ✅[^gsp], when a parallel route slot needs a `default.js` ✅[^parallel], and the rules of Route Handlers in `route.js` ✅[^handlers].
**Use this when:** you need the exact file or folder name for a routing feature, the nesting order of the special files, the URL a folder path produces, the shape of `params`, the `default.js` rule that fails a build, or the HTTP methods and caching default of a Route Handler.
**Not this doc:** why a route is prerendered or rendered per request → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; what happens on navigation, including soft and hard navigation of slots → `nextjs/rendering-and-routing/navigation-and-prefetching.md`; `proxy.ts` → `nextjs/build-and-deployment/proxy.md`; `use cache` and revalidation → `nextjs/data-and-caching/`.

## Scope
The file and folder conventions of the App Router in Next.js 16.x, read from the documentation at version 16.5.2 on 2026-12-16. Covered: the special files of a route segment and their nesting, route groups and private folders, dynamic segments with `generateStaticParams` and `dynamicParams`, parallel routes with `default.js`, intercepting routes, Route Handlers, and `template` versus `layout`. Not covered: the metadata files, `proxy.ts`, the Pages Router, and the route segment config options other than the ones named here. Terms used in the tables:
- **Route segment**: a part of the URL path between two slashes, defined by a folder in the `app` directory ✅[^gloss]. Like one folder level in a file path. Example: `app/blog/authors/page.tsx` has the segments `blog` and `authors` and serves `/blog/authors` ✅[^structure].
- **Special file**: a file whose name Next.js recognizes inside a segment folder, like a labelled drawer in a filing cabinet: the label decides what the content is used for. Example: `app/blog/loading.tsx` becomes the loading UI (user interface) of `/blog`.
- **Slot**: a named place in a layout that a parallel route fills, like a second screen next to the main one. Example: the folder `app/@analytics` is passed to `app/layout.js` as the prop `analytics`. Slots are defined with the `@folder` convention ✅[^parallel].
- **Route Handler**: a function that handles HTTP requests for a specific route, defined in a `route.js` file, using the Web Request and Response APIs ✅[^gloss]. Like a service hatch next to the shop door: same address scheme, no shop floor. Example: `app/api/route.js`.
- Abbreviations: ISR = Incremental Static Regeneration; UI = user interface.

## Catalog
### Special files of a segment

Rows are in nesting order where one applies: each file wraps the files below it in the same segment ✅[^structure].

| File | Extensions | Role | Nesting |
|---|---|---|---|
| `layout` | `.js` `.jsx` `.tsx` | Layout: UI shared between pages ✅[^structure] | Outermost; layouts in the folder hierarchy are nested and wrap child layouts through their `children` prop ✅[^layouts] |
| `template` | `.js` `.jsx` `.tsx` | Re-rendered layout ✅[^structure] | Between `layout.js` and `error.js`; wraps `error.js`, `loading.js`, `not-found.js` and `page.js`, but not the `layout.js` of the same segment ✅[^template] |
| `error` | `.js` `.jsx` `.tsx` | Error UI; a React error boundary ✅[^structure] | Inside `template` ✅[^structure] |
| `loading` | `.js` `.jsx` `.tsx` | Loading UI; a React Suspense boundary ✅[^structure] | Inside `error` ✅[^structure] |
| `not-found` | `.js` `.jsx` `.tsx` | Not found UI; a React error boundary for "not found" UI ✅[^structure] | Inside `loading` ✅[^structure] |
| `page` | `.js` `.jsx` `.tsx` | Page: UI unique to a route ✅[^structure][^gloss] | Innermost, or a nested `layout.js` takes this place ✅[^structure] |
| `global-error` | `.js` `.jsx` `.tsx` | Global error UI ✅[^structure] | — |
| `route` | `.js` `.ts` | API endpoint ✅[^structure] | Does not participate in layouts ✅[^handlers] |
| `default` | `.js` `.jsx` `.tsx` | Parallel route fallback page ✅[^structure] | Rendered in a slot, see "Parallel routes" |

| Rule | Value |
|---|---|
| Root layout | Required; must contain `html` and `body` tags ✅[^layouts] |
| Nested segments | The components of a route segment are nested inside the components of its parent segment ✅[^structure] |
| When a route is public | Not until a `page.js` or `route.js` file is added to the segment; only the content returned by `page.js` or `route.js` is sent to the client ✅[^structure] |

### `layout` versus `template`

| Aspect | `layout.js` | `template.js` |
|---|---|---|
| On navigation | Preserves state, remains interactive, does not re-render ✅[^layouts] | Is given a unique key, so child Client Components reset their state ✅[^template] |
| Remounts when | — | Its own segment, including its dynamic params, changes; not on navigations within deeper segments, not on search param changes ✅[^template] |
| A `<Suspense>` boundary inside it | Shows its fallback only on first load ✅[^template] | Shows its fallback on every navigation ✅[^template] |
| Component type | Server Component by default ✅[^sc] | Server Component by default ✅[^template] |
| Props | `children`, a page or another layout ✅[^layouts] | `children` (required) ✅[^template] |

### Folder conventions

| Folder name | Meaning | Example path | URL |
|---|---|---|---|
| `folder` | A route segment ✅[^structure] | `app/blog/authors/page.tsx` | `/blog/authors` ✅[^structure] |
| `[segment]` | Dynamic segment, one param ✅[^structure] | `app/blog/[slug]/page.tsx` | `/blog/my-first-post` ✅[^structure] |
| `[...segment]` | Catch-all segment ✅[^structure] | `app/shop/[...slug]/page.tsx` | `/shop/clothing`, `/shop/clothing/shirts` ✅[^structure] |
| `[[...segment]]` | Optional catch-all segment ✅[^structure] | `app/docs/[[...slug]]/page.tsx` | `/docs`, `/docs/layouts-and-pages`, `/docs/api-reference/use-router` ✅[^structure] |
| `(group)` | Route group: organizes routes without affecting the URL, and enables per-group layouts ✅[^gloss] | `app/(shop)/cart/page.tsx` | `/cart` ✅[^structure] |
| `_folder` | Private folder: colocates non-routable files ✅[^structure] | `app/blog/_components/Post.tsx` | Not routable ✅[^structure] |
| `@folder` | Named slot of a parallel route ✅[^structure] | `app/@analytics/views/page.js` | `/views` ✅[^parallel] |
| `(.)folder` | Intercept a route at the same level ✅[^structure] | — | Typical use: preview a sibling route in a modal ✅[^structure] |
| `(..)folder` | Intercept a route of the parent level ✅[^structure] | — | Typical use: open a child of the parent as an overlay ✅[^structure] |
| `(..)(..)folder` | Intercept two levels up ✅[^structure] | — | Typical use: a deeply nested overlay ✅[^structure] |
| `(...)folder` | Intercept from the root ✅[^structure] | — | Typical use: show an arbitrary route in the current view ✅[^structure] |

### Dynamic segments and `params`

| Route | Example URL | `params` (after `await`) |
|---|---|---|
| `app/blog/[slug]/page.js` | `/blog/a` | `{ slug: 'a' }` ✅[^dynroutes] |
| `app/shop/[...slug]/page.js` | `/shop/a/b` | `{ slug: ['a', 'b'] }` ✅[^dynroutes] |
| `app/shop/[[...slug]]/page.js` | `/shop` | `{ slug: undefined }` ✅[^dynroutes] |
| `app/shop/[[...slug]]/page.js` | `/shop/a` | `{ slug: ['a'] }` ✅[^dynroutes] |

| Item | Value |
|---|---|
| Who receives `params` | `layout`, `page`, `route` and `generateMetadata` functions ✅[^dynroutes] |
| How to read it | The prop is a promise: use `async`/`await` or React's `use` function ✅[^dynroutes] |
| In Client Components | A Client Component page reads the prop with `use`; any Client Component can call the `useParams` hook ✅[^dynroutes] |
| Value types | `string`, `string[]`, or `undefined` for optional catch-all segments ✅[^dynroutes] |
| Type helpers | `PageProps<'/route'>`, `LayoutProps<'/route'>`, `RouteContext<'/route'>` ✅[^dynroutes] |

### `generateStaticParams` and `dynamicParams`

| Case | Result |
|---|---|
| Purpose | Used with dynamic route segments to statically generate routes at build time instead of on demand at request time ✅[^gsp] |
| When it runs | During `next dev`, when you navigate to the route; during `next build`, before the corresponding layouts or pages are generated; not called again during revalidation (ISR) ✅[^gsp] |
| Returns a partial list (for example the first 10 posts) | Those paths are rendered at build time, the rest the first time they are visited at runtime ✅[^gsp] |
| Returns an empty array (without Cache Components) | No paths are rendered at build time; all paths are statically rendered the first time they are visited ✅[^gsp] |
| Does not return an array | The route is dynamically rendered: an array must always be returned, even if it is empty ✅[^gsp] |
| With Cache Components and dynamic routes | Must return at least one param; an empty array causes a build error ✅[^gsp] |
| `export const dynamicParams = false` | Only paths provided by `generateStaticParams` are served; unspecified routes return 404, or match in the case of catch-all routes ✅[^gsp] |
| `dynamicParams` with Cache Components | Not available: the option only exists without Cache Components ✅[^gsp] |
| In a dynamic Route Handler | Responses for the returned params are statically generated at build time; requests to other params are handled dynamically at request time ✅[^dynroutes] |

### Parallel routes and `default.js`

| Item | Value |
|---|---|
| Slots and the URL | Slots are not route segments and do not affect the URL structure ✅[^parallel] |
| The `children` slot | `children` is an implicit slot that does not need a folder: `app/page.js` is equivalent to `app/@children/page.js` ✅[^parallel] |
| What `default.js` is | A fallback rendered for unmatched slots during the initial load or a full-page reload ✅[^parallel] |
| Named slot that can be unmatched | Requires a `default.js`; the build fails if one is missing ✅[^parallel] |
| Implicit `children` slot without `default.js` | The build does not fail; a `404` is rendered for the route ✅[^parallel] |
| Named slot inside a catch-all segment, or whose parent segment has no child routes | The build does not require `default.js`; if such a slot is unmatched and has none, a `404` is rendered ✅[^parallel] |
| `default.js` that calls `notFound()` | Renders a `404` for the unmatched slot ✅[^parallel] |
| `default.js` that returns `null` | Renders nothing ✅[^parallel] |
| Static and dynamic slots | Slots at one route segment level cannot be separately prerendered and dynamically rendered: if one slot is dynamic, all slots at that level must be dynamic ✅[^parallel] |
| Reading the active segment of a slot | `useSelectedLayoutSegment` and `useSelectedLayoutSegments` accept a `parallelRouteKey` parameter ✅[^parallel] |

### Intercepting routes

| Item | Value |
|---|---|
| What interception does | Renders another route inside the current layout without changing the URL, for example a details view as a modal over a list ✅[^structure] |
| Folder names | The four `(.)` patterns in "Folder conventions" |
| With parallel routes | Together they create modals that support deep linking: the modal content is shareable through a URL, context is preserved on refresh, backwards navigation closes the modal and forwards navigation reopens it ✅[^parallel] |
| Docs' example, `app/@auth/(.)login/page.tsx` with a `<Link href="/login">` | A click opens the modal instead of navigating to the `/login` page; on refresh or initial load, `/login` shows the main login page ✅[^parallel] |
| Slot content when the modal is not active | A `default.js` in the `@auth` slot that returns `null` ✅[^parallel] |

### Route Handlers (`route.js`)

| Item | Value |
|---|---|
| Supported HTTP methods | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` ✅[^handlers] |
| Unsupported method called | `405 Method Not Allowed` ✅[^handlers] |
| `OPTIONS` not defined | Next.js implements `OPTIONS` automatically and sets the `Allow` response header from the other methods defined in the handler ✅[^routeref] |
| First parameter, `request` | Optional; a `NextRequest`, an extension of the Web Request API ✅[^routeref] |
| Second parameter, `context` | Optional; `params` is a promise that resolves to the dynamic route parameters, for example `Promise<{ team: '1' }>` for `app/dashboard/[team]/route.js` at `/dashboard/1` ✅[^routeref] |
| Where it may live | Anywhere inside the `app` directory, but not at the same route segment level as a `page.js` ✅[^handlers] |
| `app/page.js` + `app/route.js` | Conflict ✅[^handlers] |
| `app/page.js` + `app/api/route.js` | Valid ✅[^handlers] |
| HTTP verbs | Each `route.js` or `page.js` file takes over all HTTP verbs for that route ✅[^handlers] |
| Caching default | Not cached ✅[^handlers] |
| Opting in to caching (without Cache Components) | `GET` only, with a route config option such as `export const dynamic = 'force-static'`; other methods are not cached, even next to a cached `GET` in the same file ✅[^handlers] |
| With Cache Components: `GET` | Runs at request time by default; can be prerendered when it does not access uncached or runtime data ✅[^handlers] |
| With Cache Components: what stops prerendering | Network requests, database queries, async file system operations, request object properties (such as `req.url`, `request.headers`, `request.cookies`, `request.body`), runtime APIs such as `cookies()`, `headers()`, `connection()`, or random values and timestamps ✅[^handlers] |
| With Cache Components: `use cache` | Cannot be used directly inside a Route Handler body; extract it to a helper function ✅[^handlers] |
| With Cache Components: segment config | The `dynamic`, `dynamicParams`, `revalidate`, `fetchCache` and `runtime` exports are not supported ✅[^routeref] |
| Navigation | Does not participate in client-side navigations; link with a plain `<a>` instead of `<Link>` ✅[^handlers] |

## Lookup notes
- **"All slots need `default.js`" is the short form, not the full rule.** The version 16 upgrade guide says all parallel route slots now require explicit `default.js` files and builds fail without them ✅[^upgrade]. The parallel routes reference, the page for this convention at the same version, states the exceptions listed in the catalog ✅[^parallel]. Both are Rank 1; the catalog follows the reference, and the guide's sentence holds for named slots that can be unmatched.
- **Only the optional catch-all matches the bare path.** `app/docs/[[...slug]]` matches `/docs`; the difference from a catch-all segment is that the route without the parameter is also matched ✅[^dynroutes].
- **A route group never appears in a route literal.** The type for `app/(api)/users/[id]/route.ts` is `RouteContext<'/users/[id]'>` ✅[^routeref].
- **`template` is not "a layout that re-renders everything".** It remounts only when its own segment or that segment's dynamic params change ✅[^template].
- **Route Handler caching changed in Next.js 15.** Before Next.js 15, `GET` Route Handlers were cached by default; starting in Next.js 15 they are uncached by default (a vendor engineering blog, Rank 4) ✅[^mistakes]. The same post says a Server Component does not need to call a Route Handler: both run on the server, so the logic can be called directly, without the additional network hop ✅[^mistakes].
- **A placeholder param defeats validation.** With Cache Components, returning a placeholder such as `[{ slug: '__placeholder__' }]` from `generateStaticParams` and handling it with `notFound()` is possible, but it prevents build-time validation from working effectively and may cause runtime errors ✅[^gsp].
- **Build-time validation covers the sample params only.** With Cache Components, code paths that the sample params do not reach are validated during the first request with a runtime param ✅[^dynroutes].
- **Special Route Handlers.** Metadata files such as `sitemap.ts`, `opengraph-image.tsx` and `icon.tsx` remain static by default unless they use Request-time APIs or dynamic config options ✅[^handlers].

## Takeaways
- Give every named slot that can be unmatched a `default.js` (`notFound()` or `null`), and decide on purpose what the `children` slot shows after a refresh. [rule-candidate]
- Use `template.js` only where state must reset or effects must re-run on navigation; keep everything else in `layout.js`.
- Never put `route.js` and `page.js` in the same segment. [rule-candidate]
- With Cache Components, return at least one real param from `generateStaticParams`; do not rely on `dynamicParams` or on the `dynamic` export. [rule-candidate]
- Keep non-route files in `_private` folders or outside `app`, and use `(groups)` for per-area layouts.

## Verification status
- Verified: 118 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md` — the deep dive this doc was synthesized from.
- [Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: layouts are Server Components by default. [^sc]
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: route segment, page, route group, Route Handler. [^gloss]
- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: root layout, nested layouts, layouts on navigation. [^layouts]
- [Project structure and organization](https://nextjs.org/docs/app/getting-started/project-structure) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: special files, component hierarchy, folder conventions, intercept patterns, colocation. [^structure]
- [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: methods, caching, Cache Components behaviour, conflict with `page.js`. [^handlers]
- [template.js (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/template.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: template nesting, key, remount rules. [^template]
- [Parallel Routes (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/parallel-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: slots, `default.js` rules and exceptions, modals with intercepting routes. [^parallel]
- [generateStaticParams (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/generate-static-params.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: return values, `dynamicParams`, Cache Components rule. [^gsp]
- [Dynamic Route Segments (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: `params` shapes and types, Client Component access, validation with sample params. [^dynroutes]
- [route.js (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/route.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: handler parameters, automatic `OPTIONS`, unsupported segment config with Cache Components, `RouteContext`. [^routeref]
- [How to upgrade to version 16 (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: Lookup notes, the "all slots" wording. [^upgrade]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024 (updated December 2026). Rank 4. Backs: Lookup notes, Route Handler caching before Next.js 15, calling a Route Handler from a Server Component. [^mistakes]

## Related
- `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` — what `loading.js`, `<Suspense>` and `generateStaticParams` do to a route's rendering.
- `nextjs/rendering-and-routing/navigation-and-prefetching.md` — layouts, templates and slots during navigation.
- `nextjs/rendering-and-routing/server-and-client-components.md` — which of these files may be Client Components.
- `nextjs/build-and-deployment/proxy.md` — the `proxy.ts` file, which is not a route file.
- `nextjs/build-and-deployment/build-and-config-reference.md` — which conventions a static export does not support.
- `nextjs/data-and-caching/caching-layers.md` — `use cache` and the caching layers for pages and Route Handlers.
- `nextjs/data-and-caching/server-functions.md` — Server Functions (`'use server'`), the other way for the client to call server code.
- `nextjs/data-and-caching/` — `cacheLife` and revalidation.
- `web-apis/http-error-mapping.md` — status codes for Route Handler responses.
