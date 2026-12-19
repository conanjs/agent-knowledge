---
schema: deep-dive/v1
topic: nextjs/rendering-and-routing
status: verified
last-verified: 2026-12-16
applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]
last-updated: 2026-12-19
synthesized-into:
  - { path: nextjs/rendering-and-routing/server-and-client-components.md, on: 2026-12-19 }
  - { path: nextjs/rendering-and-routing/rendering-modes-and-streaming.md, on: 2026-12-19 }
  - { path: nextjs/rendering-and-routing/navigation-and-prefetching.md, on: 2026-12-19 }
  - { path: nextjs/rendering-and-routing/file-conventions-reference.md, on: 2026-12-19 }
tags: [nextjs, react, app-router, server-components, client-components, rsc-payload, prerendering, cache-components, partial-prerendering, streaming, prefetching, routing]
ranked-sources: true
---

# How the Next.js 16 App Router renders a route

## Summary

**TL;DR:** In the App Router, layouts and pages are Server Components by default, Client Components are added where a route needs interactivity or browser APIs, and the Server Components render into the RSC Payload (React Server Component Payload) that Next.js uses with the Client Components to prerender HTML ✅[^sc]. With Cache Components enabled, prerendering yields a static shell and the rest streams in at request time, an approach the docs call Partial Prerendering (PPR), the default behavior with Cache Components ✅[^caching].

**Use this when:** deciding where `'use client'` goes, what may cross the server-client boundary, which file conventions (`layout`, `template`, `loading`, `error`, `not-found`, `page`, `route`, `@slot`, `(.)`) to use, why a route renders at build time or at request time in Next.js 16, or what `<Link>` prefetches and keeps on navigation.

**Depth:** the Server/Client split and the RSC Payload; the special-file hierarchy and routing conventions (dynamic, parallel and intercepting routes, Route Handlers); prerendering versus request-time rendering with and without Cache Components; streaming with `<Suspense>` and `loading.js`; the async request APIs of Next.js 16; client navigation, prefetching and the Client Cache; misconceptions with what they break. `use cache`, revalidation and Server Functions are only touched where a route's static or dynamic outcome depends on them.

## 1. Mental model

**The problem.** One page mixes UI that is the same for every visitor (a header, a product description), UI that depends on the request (a cart read from a cookie), and UI that needs the browser (a search box with state). Each part should render where and when it fits.

**The thesis.** The App Router cuts a route along two independent lines:

1. **Where code runs: server or client.** `'use client'` draws the line in the import graph (§3.2). Server Components render on the server, can fetch data directly, and do not add to the client JavaScript bundle ✅[^gloss].
2. **When it renders: ahead of time or at request time.** Prerendering is the default for components that do not use Request-time APIs ✅[^gloss]. With Cache Components, the parts that cannot finish ahead of time are cached or put behind `<Suspense>` and stream in later (§3.3).

**Analogy.** A newspaper printed overnight with a few blank boxes (the static shell), which the newsstand fills in for each buyer (streamed request-time content). Some articles come with a model kit that arrives pre-assembled for display and that the reader can then play with (Client Components: rendered to HTML on the server, then made interactive in the browser).

**Concrete artifact.** `app/blog/[slug]/page.tsx` is a Server Component that awaits `params`; it renders a `<LikeButton>` from a file that starts with `'use client'`. The server turns the page into the RSC Payload and HTML; the browser shows the HTML, then hydrates `<LikeButton>` so its click handler works.

**Scope.** The App Router of Next.js 16.x as its docs describe version 16.5.2, with React 19.3. The Pages Router, the Metadata API, `proxy`, deployment, `use cache` semantics and revalidation are out of scope (see Related).

## 2. Concept architecture

### Components and the boundary

- **Server Component.** React defines it as a component type that renders ahead of time, before bundling, in an environment separate from the client app or the SSR (server-side rendering) server; that environment can run once at build time or for each request on a web server ✅[^rsc].
- **Client Component.** In Next.js, a component that runs in the browser and can also be rendered on the server during initial page generation; it can use state, effects, event handlers and browser APIs, and is marked with `"use client"` at the top of a file ✅[^gloss].
- **`'use client'` and the module graph.** React says the directive introduces a server-client boundary in the *module dependency tree*, creating a subtree of Client modules ✅[^useclient]. Next.js calls the same structure the Server and Client *module graphs* (§3.2): the graph of files linked by `import`.
- **RSC Payload and hydration.** The RSC Payload is a compact, serialized representation of the rendered Server Components tree, holding the rendered result of Server Components, placeholders for where Client Components should be rendered with references to their JavaScript files, and the props passed from Server to Client Components; hydration is React's process of attaching event handlers to the DOM (Document Object Model, the browser's tree of page elements) to make the static HTML interactive ✅[^sc].

### Routes and their files

- **Segment, page, layout, route group, Route Handler.** A route segment is the part of the URL path between two slashes, defined by a folder in `app`; a page is UI unique to a route, from `page.js`; a layout is UI shared between pages that preserves state and does not re-render on navigation, from `layout.js`; a route group is a folder in parentheses such as `(marketing)` that organizes routes without changing the URL; a Route Handler is a function in `route.js` that handles HTTP requests with the Web Request and Response APIs ✅[^gloss].
- **Template.** It wraps a layout or page like a layout does, but gets a unique key, so its child Client Components reset their state on navigation ✅[^template].
- **Slots.** Parallel routes are created with named slots defined by the `@folder` convention; slots are not route segments and do not change the URL, and `children` is an implicit slot, so `app/page.js` equals `app/@children/page.js` ✅[^parallel].
- **Dynamic segments and intercepting routes.** See §4.1 and §4.4.

### Rendering vocabulary

- **Prerendering and dynamic rendering.** Prerendering happens at build time or during revalidation and its result is cached; dynamic rendering happens at request time in response to a client request ✅[^linking].
- **Request-time APIs.** The glossary names `cookies()`, `headers()`, `searchParams` and `draftMode()` as the functions that read request data and opt a component into dynamic rendering ✅[^gloss]. The Caching page calls them *runtime APIs* and lists `cookies`, `headers`, `searchParams` and `params`, noting that `generateStaticParams` can prerender specific `params` values at build time ✅[^caching].
- **Static shell and App Shell.** The static shell is the prerendered HTML served immediately; with Partial Prerendering it holds all statically renderable content plus the `<Suspense>` fallbacks for dynamic content that streams in later. The App Shell is a per-route prerender of the parts that do not depend on URL data, which a `<Link>` prefetches by default instead of the full page when Partial Prefetching (`partialPrefetching: true`) is enabled, and which serves as the fallback for ISR (Incremental Static Regeneration) with Cache Components ✅[^gloss].
- **Cache Components.** The rendering and caching model switched on by `cacheComponents` (§5).
- **Client Cache.** An in-memory browser cache of the RSC Payload for visited and prefetched routes; layouts and loading states are served from it without a server request, while pages are not cached by default but are reused on browser back/forward ✅[^gloss].

## 3. How it works

### 3.1 The special files of one segment

The special files of a segment render in this order, outermost first: `layout.js`, `template.js`, `error.js` (a React error boundary), `loading.js` (a React Suspense boundary), `not-found.js` (an error boundary for "not found" UI), then `page.js` or a nested `layout.js`; the hierarchy repeats per segment, a child segment's components nesting inside its parent segment's components ✅[^structure]. `template.js` wraps `error.js`, `loading.js`, `not-found.js` and `page.js`, but not the `layout.js` of its own segment ✅[^template].

```
app/layout.js            <Layout>
app/template.js            <Template key=…>
app/error.js                 <ErrorBoundary fallback=<Error/>>
app/loading.js                 <Suspense fallback=<Loading/>>
app/not-found.js                 <ErrorBoundary fallback=<NotFound/>>
app/blog/...                       <ChildLayout> ... <Page/>
```

### 3.2 First load: server, then browser

1. On the server, Next.js splits the rendering work into chunks by route segment (layouts and pages), including parallel route slots whether or not they are displayed; Server Components render into the RSC Payload, and Client Components and the RSC Payload are used to prerender HTML. In the browser, the HTML shows a fast non-interactive preview, the RSC Payload reconciles the Client and Server Component trees, and JavaScript hydrates the Client Components ✅[^sc].
2. Props for Client Components are serialized into the RSC Payload, which is inlined in the page's HTML on the initial load and fetched on client-side navigations ✅[^sc].

Which side a module is on: once a file has `"use client"`, all of its imports and the components it directly renders go into the client bundle; Server Components passed to it as `children` or other props are not in its module graph, and are rendered on the server and passed in as rendered output ✅[^sc]. All code in the Client module sub-tree, not only components, is sent to and run by the client, and one module can be evaluated on the server when server code imports it and on the client when client code imports it ✅[^useclient].

### 3.3 Prerendered or rendered at request time

**Without Cache Components** (the previous model). Using `searchParams` opts the page into dynamic rendering, because it needs an incoming request ✅[^layouts]. A dynamic segment that could be prerendered but has no `generateStaticParams` falls back to dynamic rendering at request time ✅[^linking].

**With Cache Components.**
- Next.js requires explicit handling of components that cannot complete during prerendering: it shows a validation insight in the dev overlay and dev server console naming the route and the fixes (cache the access, move it into `<Suspense>`, or opt the route out), so that every route produces a static shell. `<Suspense>` does not itself make a component dynamic: a component that does only synchronous work completes during prerendering whether or not it is wrapped ✅[^caching].
- Reading `cookies()` inside a `<Suspense>` boundary does not opt the whole route into dynamic rendering, as the previous model did. The static shell consists of HTML for initial loads and a serialized RSC Payload for client navigation, and this approach is Partial Prerendering ✅[^caching].
- When a route's dynamic params are known at build time the shell holds that concrete content; when they are not, the URL-independent App Shell is used and ISR fills in the concrete versions after the first visit. A param not provided by `generateStaticParams` is runtime data, so a layout that awaits it cannot be prerendered; the docs suggest passing the `params` promise down and awaiting it lower in the tree. When code must wait for a real user request, the docs point to `connection()` ✅[^caching].

### 3.4 Streaming

With a `loading.tsx` file, Next.js wraps the `page.tsx` contents in a `<Suspense>` boundary; the prefetched fallback shows while the route loads and is swapped for the content once ready ✅[^linking].

### 3.5 Navigation and prefetching

- `<Link>` makes client-side transitions: Next.js keeps shared layouts and UI and replaces only the current page with the prefetched loading state or the new page ✅[^linking].
- A template remounts when its own segment, including its dynamic params, changes; navigations within deeper segments do not remount it, and search params never do. On a remount, Client Component state resets, effects re-synchronize and the DOM inside is recreated ✅[^template].
- Prefetching starts when a `<Link>` enters the viewport; if the prefetched data has expired by the time the user hovers, Next.js will attempt to prefetch it again; prefetching is only enabled in production ✅[^link].
- Next.js 16 deduplicates layouts (a shared layout is downloaded once when several URLs are prefetched) and prefetches incrementally (only parts not already cached), with no code changes; the guide says you may see more individual prefetch requests with much lower total transfer sizes ✅[^upgrade].
- Parallel route slots differ by navigation type: on a soft navigation Next.js changes the subpage in one slot and keeps the other slots' active subpages; on a hard navigation (full page load) it renders `default.js` for the slots that do not match the URL ✅[^parallel].

## 4. Worked examples

### 4.1 Dynamic segments: path to URL

Square brackets parameterize a segment: `[segment]` for one param, `[...segment]` for catch-all, `[[...segment]]` for optional catch-all, read through the `params` prop. The docs' examples:

| File | URLs it matches |
|---|---|
| `app/blog/[slug]/page.tsx` | `/blog/my-first-post` |
| `app/shop/[...slug]/page.tsx` | `/shop/clothing`, `/shop/clothing/shirts` |
| `app/docs/[[...slug]]/page.tsx` | `/docs`, `/docs/layouts-and-pages`, `/docs/api-reference/use-router` |

The syntax and the rows come from the Project Structure page ✅[^structure]. Only the optional catch-all row lists the bare `/docs`.

### 4.2 Reading `params` in Next.js 16

The docs' page example types `params` as `Promise<{ slug: string }>` and awaits it before use ✅[^layouts]:

```tsx
// app/blog/[slug]/page.tsx
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = await getPost(slug)
  return <h1>{post.title}</h1>
}
```

### 4.3 Some paths at build time, the rest refused

Returning only the first 10 posts from `generateStaticParams` renders those paths at build time and the others the first time they are visited; adding `export const dynamicParams = false` makes every other post a 404 ✅[^gsp].

```tsx
// app/blog/[slug]/page.tsx: without Cache Components
export const dynamicParams = false // /blog/<post 11> -> 404
export async function generateStaticParams() {
  const posts = await fetch('https://.../posts').then((res) => res.json())
  return posts.slice(0, 10).map((post) => ({ slug: post.slug }))
}
```

### 4.4 Intercepting conventions

Intercept patterns render another route inside the current layout without changing the URL, for example to show a details view as a modal over a list.

| Folder | Intercepts | Typical use |
|---|---|---|
| `(.)folder` | the same level | preview a sibling route in a modal |
| `(..)folder` | the parent level | open a child of the parent as an overlay |
| `(..)(..)folder` | two levels up | a deeply nested overlay |
| `(...)folder` | from the root | show any route in the current view |

The sentence and the table follow the Project Structure page ✅[^structure].

### 4.5 Composition: a server Cart inside a client Modal

A Server Component can be passed as a prop, usually `children`, to a Client Component, for example a `<Cart>` that fetches data on the server inside a `<Modal>` that toggles its visibility with client state; the `<Cart>` is still rendered on the server ahead of time, and the RSC Payload carries its result plus placeholders for the Client Components ✅[^sc].

```tsx
// app/page.tsx (Server Component)
import Modal from './ui/modal' // starts with 'use client'
import Cart from './ui/cart'   // a Server Component
export default function Page() {
  return <Modal><Cart /></Modal>
}
```

### 4.6 Two slots, a soft and a hard navigation

With slots `@team` and `@analytics` under `app/`, navigating to `/settings` makes the `@team` slot render the `/settings` page while `@analytics` keeps its currently active page; on a refresh of `/settings`, Next.js renders `default.js` for `@analytics` ✅[^parallel].

### 4.7 `page.js` and `route.js` in one folder

| Page | Route | Result |
|---|---|---|
| `app/page.js` | `app/route.js` | Conflict |
| `app/page.js` | `app/api/route.js` | Valid |

There cannot be a `route.js` at the same route as a `page.js` ✅[^handlers].

## 5. Reference & invariants

### The boundary

- `'use client'` must be at the very beginning of a file, above any imports or other code (comments are OK), in single or double quotes but not backticks; in a module imported from another client-rendered module it has no effect ✅[^useclient].
- Props passed from a Server Component to a Client Component must be serializable: primitives (symbols only when registered with `Symbol.for`), iterables of serializable values (String, Array, Map, Set, TypedArray, ArrayBuffer), Date, plain objects with serializable properties, Server Functions, Client or Server Component elements (JSX) and Promises. Not supported: functions that are neither exported from client-marked modules nor marked `'use server'`, classes, instances of other classes, null-prototype objects, and symbols not registered globally; a server module that imports from a `'use client'` module anything other than a React component or a serializable prop value throws ✅[^useclient].

### Files and routes

- The root layout is required and must contain `<html>` and `<body>` tags ✅[^layouts].
- A named slot that can be unmatched requires a `default.js`, and the build fails if one is missing; a missing `default.js` for the implicit `children` slot does not fail the build but renders a `404`; the build does not require `default.js` for a named slot inside a catch-all segment or whose parent segment has no child routes. A `default.js` that calls `notFound()` renders a `404` for an unmatched slot, and one that returns `null` renders nothing ✅[^parallel].
- Route Handlers support GET, POST, PUT, PATCH, DELETE, HEAD and OPTIONS, and any other method gets `405 Method Not Allowed`; they are not cached by default, only GET can opt in (for example with `export const dynamic = 'force-static'`), and the `dynamic` export is not supported when Cache Components is enabled ✅[^handlers].
- With Cache Components, GET handlers run at request time by default and are prerendered when they read no uncached or runtime data; prerendering stops on network requests, database queries, async file system operations, request object properties, `cookies()`, `headers()`, `connection()`, random values or timestamps ✅[^handlers].

### Request APIs in Next.js 16

- Next.js 15 made the Request APIs async with temporary synchronous compatibility; Next.js 16 removes synchronous access completely. The async-only APIs are `cookies`, `headers`, `draftMode`, `params` in `layout.js`, `page.js`, `route.js`, `default.js` and the image metadata files, and `searchParams` in `page.js` ✅[^upgrade].
- The `upgrade` codemod does not run every migration codemod: an app that still reads these synchronously must also run `npx @next/codemod@canary next-async-request-api .` ✅[^upgrade].
- Components that access runtime APIs should be wrapped in `<Suspense>` ✅[^caching].

### Static generation

- `generateStaticParams` must always return an array, even an empty one, or the route is dynamically rendered; with Cache Components and dynamic routes it must return at least one param, and an empty array is a build error ✅[^gsp].
- `dynamicParams` controls whether paths not generated at build time can render, and is only available without Cache Components ✅[^gsp].

### Cache Components switches

- New App Router apps created with the `create-next-app` defaults have Cache Components and Partial Prefetching enabled; existing apps add `cacheComponents` and `partialPrefetching` to the Next config. Set `partialPrefetching` explicitly: leaving it unset logs a warning, and both options will be on everywhere in the next major release and then removed ✅[^caching].
- Next.js 16 removed the experimental PPR flag and the route-level `experimental_ppr`; PPR is opted into through `cacheComponents` ✅[^upgrade].

### `<Link prefetch>` values

| Value | Prefetches |
|---|---|
| `"auto"`, `"shell"`, `null` (default) | static route: the full route with its data; dynamic route: the partial route down to the nearest segment with a `loading.js` |
| same, with `partialPrefetching: true` | the per-route App Shell instead of the full page |
| `true`, `"prefetch"` | the full route for static and dynamic routes; with Partial Prefetching, the App Shell plus cached content that depends on the link's URL data |
| `"navigation"` | with Partial Prefetching, also content deferred with `navigation()`; without it, the same as `true` |
| `false` | nothing, neither on entering the viewport nor on hover |

The rows follow the `<Link>` reference, which also records that `"shell"`, `"prefetch"` and `"navigation"` were added in v16.5.0 ✅[^link].

## 6. Trade-offs, pitfalls & misconceptions

### Misconceptions

**"`'use client'` means the component renders only in the browser."** Wrong. In Next.js, Client Components can also be rendered on the server during initial page generation ✅[^gloss]. In the React working group's discussion, gaearon explains why: Client Components are the components React always had, they could be SSR'd to HTML before, so they still are; "Client" means the "React Client", which typically runs in both environments (in the browser it manages the DOM, elsewhere it generates initial HTML) ✅[^rwg]. React's own reference defines Client Components as components "rendered on the client" ✅[^useclient]; that holds for React's sense of "client", not for "browser only". **Harm:** code written for the browser also runs for the first HTML. React's hydration error names a `typeof window` branch, `Date.now()` or `Math.random()`, locale date formatting, external data without a snapshot, and invalid HTML nesting in an SSR-ed Client Component as causes of server-rendered attributes that do not match the client properties, says the mismatch "won't be patched up", and adds that a browser extension changing the HTML before React loads can cause it too ✅[^hydration].

**"Server Components replace server-side rendering."** Wrong. React describes SSR as a separate, optional step that turns the bundle of rendered Server Components and Client Components into the page's initial HTML ✅[^rsc]. RSC adds a new layer that runs before the existing React code; it does not change the earlier model, which included SSR ✅[^rwg]. **Harm:** Client Component code still runs on the server for the first HTML, so browser-only branches cause the hydration mismatches described in the previous entry.

**"A Client Component cannot have Server Component children."** Wrong. `'use client'` sets the boundary on the module dependency tree, not the render tree, so a Client Component can render a Server Component passed to it as JSX, such as `children`; the Server Component runs fully before the Client Component renders ✅[^useclient]. **Harm:** acting on the belief moves server code under the boundary, where all code in the Client module sub-tree is sent to and run by the client (§3.2). **Instead:** put `'use client'` on the files of interactive components rather than marking large parts of the UI as Client Components, to reduce the client JavaScript bundle ✅[^sc], and pass server UI in as `children` (§4.5).

**"Layouts re-render on navigation."** Wrong: on navigation, layouts preserve state, remain interactive and do not re-render ✅[^layouts]. **Harm and instead:** UI expected to run again on each navigation does not: a `<Suspense>` boundary inside a layout shows its fallback only on first load. Use `template.js` when effects must re-synchronize or child state must reset on navigation; templates show the fallback on every navigation ✅[^template].

**"Every page is static unless told otherwise" / "every page is dynamic unless told otherwise."** Neither holds as stated in 16.
- Without Cache Components, a page is dynamically rendered when it uses a Request-time API such as `searchParams` ✅[^layouts], or when a dynamic segment that could be prerendered is not, because it is missing `generateStaticParams` ✅[^linking]; otherwise prerendering is the default (§1).
- With Cache Components, the Next.js 16 post says caching is entirely opt-in and all dynamic code in any page, layout or API route runs at request time by default; its config example enables the model with `cacheComponents: true` alone ✅[^next16]. Yet Next.js still produces a static shell for every route and requires the parts that cannot complete during prerendering to be cached, put behind `<Suspense>`, or the route opted out; an uncached read with no `<Suspense>` around it raises the blocking-route insight in the dev overlay ✅[^caching].
- **Harm and instead:** awaiting request-time work near the top of a layout or page can block the whole page from rendering; move `params`, `searchParams` or other request reads into the Server Component for the region that needs them, behind `<Suspense>`, so its siblings render first ✅[^shell].

### Pitfalls

- **Whole objects as props.** Props are serialized into the RSC Payload, so pass Client Components only the fields they use, like `post.likes` instead of the whole `post` ✅[^sc]. Non-serializable values are listed in §5.
- **Secrets in shared modules.** A server function that reads `API_KEY` can be imported and executed on the client, where only `NEXT_PUBLIC_` variables are included and others become an empty string, so it will not work as expected; importing `server-only` in that module turns the mistake into a build-time error ✅[^sc].
- **Suspense in the wrong place.** The boundary must sit above the async component that fetches data; inside that component it does not work ✅[^mistakes].
- **Prefetch assumptions on dynamic routes.** Without Partial Prefetching, the default prefetch of a dynamic route stops at the nearest `loading.js` (§5). With `prefetch={false}`, static routes load only on click and dynamic routes must render on the server before the client can navigate ✅[^linking].

### Conflicts and superseded claims

- **Is a component or the whole route made dynamic?** The glossary says a Request-time API opts a *component* into dynamic rendering (Rank 1, §2). That matches Cache Components; under the previous model a `cookies()` read opted the whole route into dynamic rendering, as the Caching page states (Rank 1, §3.3).
- **Which APIs count as request-time?** The glossary's list and the Caching page's list in §2 differ (`draftMode()` in one, `params` in the other); `nextjs/data-and-caching/caching-layers.md` §Edge cases settles the difference from the v16.5.2 source.
- **Runtime params and prefetching.** gnoff wrote on 7 January 2026 that, with Cache Components, param values found at runtime are always resolved on navigation, so the page is not prefetched until the link is clicked (Rank 6) ✅[^issue85240]. The closing note of 21 August 2026 says runtime prefetching is now available through Partial Prefetching with `<Link prefetch={true}>` in Next.js 16.3+, including runtime params (Rank 6) ✅[^issue85240]. The Rank 1 Caching page settles it for 16.5.2: with Partial Prefetching, `prefetch={true}` also prefetches cached content that depends on searchParams or dynamic params ✅[^caching]. With Partial Prefetching, the January comment no longer holds for links with `prefetch={true}`; the default App Shell prefetch still leaves runtime-param content out.
- **Opt-in or default, and which flags.** The 16.0 post calls Cache Components opt-in and enables it with `cacheComponents: true` alone (Rank 1, above). The 16.4 post says Cache Components will become the default in Next.js 17, recommends it for every app from 16.4, has `create-next-app` enable it for new apps, and counts Partial Prefetching, which the first release lacked, as part of the model (Rank 1) ✅[^next164]. Each statement holds for its release.
- **The upgrade path.** The 16.0 post presents the upgrade codemod as the automated way to upgrade (Rank 1) ✅[^next16]. It holds except for synchronous request API access, which the upgrade guide says needs a second codemod (§5).
- **Must every slot have `default.js`?** The version 16 upgrade guide says all parallel route slots now require explicit `default.js` files and builds fail without them (Rank 1) ✅[^upgrade]. The parallel routes reference at the same tag is the page for this convention and states the exceptions: unlike named slots, a missing `default.js` for `children` does not fail the build and a `404` is rendered instead (Rank 1) ✅[^parallel]. §5 follows the reference; the guide's "all slots" holds for named slots that can be unmatched.

## References

- [Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Summary, §2, §3.2, §4.5, §6. [^sc]
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: §1, §2, §6. [^gloss]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Summary, §2, §3.3, §5, §6. [^caching]
- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: §3.3, §4.2, §5, §6. [^layouts]
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: §2, §3.3, §3.4, §3.5, §6. [^linking]
- [Project structure and organization](https://nextjs.org/docs/app/getting-started/project-structure) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: §3.1, §4.1, §4.4. [^structure]
- [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: §4.7, §5. [^handlers]
- [template.js (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/template.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: §2, §3.1, §3.5, §6. [^template]
- [Parallel Routes (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/parallel-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: §2, §3.5, §4.6, §5, §6. [^parallel]
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: §3.5, §5. [^link]
- [generateStaticParams (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/generate-static-params.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: §4.3, §5. [^gsp]
- [How to upgrade to version 16 (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: §3.5, §5, §6. [^upgrade]
- [Optimizing the static shell (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/optimizing-the-static-shell.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: §6. [^shell]
- [Next.js 16](https://nextjs.org/blog/next-16) — Vercel (Next.js team), 2025. Rank 1. Backs: §6. [^next16]
- [Next.js 16.4](https://nextjs.org/blog/next-16-4) — Vercel (Next.js team), 2026. Rank 1. Backs: §6. [^next164]
- [Server Components](https://react.dev/reference/rsc/server-components) — React team, living (v19.3). Rank 1. Backs: §2, §6. [^rsc]
- ['use client'](https://react.dev/reference/rsc/use-client) — React team, living (v19.3). Rank 1. Backs: §2, §3.2, §5, §6. [^useclient]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024 (updated December 2026). Rank 4. Backs: §6 pitfalls. [^mistakes]
- [Why do Client Components get SSR'd to HTML? (reactwg/server-components discussion 4)](https://github.com/reactwg/server-components/discussions/4) — React working group discussion, 2023. Rank 6. Backs: §6 misconceptions. [^rwg]
- [Next 16.0: "Use cache" is ignored in dynamic routes (issue 85240)](https://github.com/vercel/next.js/issues/85240) — GitHub issue, 2025–2026. Rank 6. Backs: §6 conflicts. [^issue85240]
- [Hydration Error (discussion 72537)](https://github.com/vercel/next.js/discussions/72537) — GitHub discussion, 2024. Rank 6. Backs: §6 misconceptions. [^hydration]

## Related

- [Browser component frameworks](../../javascript/best-practices/browser-component-frameworks.md) — `'use client'` on interactive leaves; client boundary and RSC defined.
- [Problem classes for web and mobile clients](../../performance/code-review/problem-classes-web-and-mobile-clients.md) — `client-boundary-too-high` and hydration.
- [ES modules](../../javascript/modules/es-modules.md) — module graph basics.
- [Barrel files](../../js-runtime/barrel-files.md) — barrel imports and bundle size across the boundary.
- [HTTP error mapping](../../web-apis/http-error-mapping.md) — status codes for Route Handlers.
- [JWT storage and revocation](../../security/jwt-storage-and-revocation-deep-dive.md) — cookie attributes behind `cookies()`.
- [Next.js build and deployment](../build-and-deployment/build-and-deployment-deep-dive.md) — output modes, self-hosting, PPR without streaming.
- [Next.js data and caching](../data-and-caching/index.md) — `use cache`, `cacheLife`, revalidation, Server Functions.
- [React core](../../react/core/index.md) — hooks, effects, the React Compiler.
