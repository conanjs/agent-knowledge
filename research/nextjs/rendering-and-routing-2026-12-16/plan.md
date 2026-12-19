# Plan: how the Next.js 16 App Router renders a route

- Requested: 2026-12-16, by V.
- Run folder: `research/nextjs/rendering-and-routing-2026-12-16/`
- Doc: `doc.md` here, for `knowledge/nextjs/rendering-and-routing/` (V commits it after review).
- `topic: nextjs/rendering-and-routing` (folder exists, empty index)
- `MODE: full-verified`
- `CAP: 4` sources per profile
- Versions: Next.js 16.x (Active LTS, latest 16.5.2) with React 19.3. Workers confirm both versions from Rank 1 pages and record the version each page describes.

## Question

How does the Next.js 16 App Router render a route? Specifically:
1. Server Components and Client Components, and what the `'use client'` boundary means: the module graph, props serialization, the RSC (React Server Components) payload, hydration.
2. File conventions: `layout`, `page`, `loading`, `error`, `not-found`, route groups, dynamic segments, parallel and intercepting routes, route handlers (`route.ts`), and how they nest.
3. Static versus dynamic rendering, and exactly what makes a route dynamic in Next.js 16.
4. Streaming with `<Suspense>` and `loading.js`.
5. Cache Components and Partial Prerendering as the Next.js 16 docs describe them (the static shell, holes filled at request time), only as far as rendering depends on them.
6. The async request APIs: `params`, `searchParams`, `cookies()`, `headers()` (and `connection()` if the docs tie it to rendering).
7. Client navigation and prefetching: `<Link>`, the `prefetch` prop, the client router cache, what is kept or re-rendered on navigation.

## Sub-questions per profile

### `taxonomy`
Define each term the way Next.js 16 and React 19.3 docs use it, and note where the two projects use different words for the same thing: Server Component, Client Component, client boundary / `'use client'`, server-to-client module graph, RSC payload, prerendering vs. server-side rendering vs. hydration, static vs. dynamic rendering (and the Next.js 16 replacements, if any, such as "runtime data", "request-time APIs" or "static shell"), Cache Components, Partial Prerendering (still a name in 16, or folded into Cache Components?), route segment, layout, page, template, slot, route group, dynamic segment, intercepting route, Route Handler, streaming, prefetching, client router cache, soft vs. hard navigation. Each term needs a Rank 1 or Rank 3 fact behind it.

### `ground-truth`
From Rank 1 pages (nextjs.org docs or their Markdown source in `vercel/next.js/docs`, react.dev): exact behaviour and values.
- The component hierarchy of a segment's special files (`layout` > `template` > `error` > `loading` > `not-found` > `page`) and how segments nest.
- Dynamic segments (`[slug]`, `[...slug]`, `[[...slug]]`), `generateStaticParams`, and what happens to params not returned by it (`dynamicParams`).
- Parallel routes (`@slot`, `default.js`, behaviour on hard vs. soft navigation) and intercepting routes (`(.)`, `(..)`, `(..)(..)`, `(...)`).
- Route handlers: supported methods, caching default in 16, conflict with `page` in the same segment.
- What makes a route dynamic in 16 with and without `cacheComponents` enabled; the error or build failure when uncached or runtime data is read outside `<Suspense>`; `connection()`.
- Async request APIs: `params` and `searchParams` as Promises, `cookies()` and `headers()` async; whether synchronous access still works in 16.
- What a Client Component may receive as props (serializable values, Server Components as `children`), and what crosses the boundary.
- `<Link>` prefetch behaviour per `prefetch` value and per static/dynamic route, the client router cache and its stale times, layouts kept on navigation.

### `practitioner`
How the Next.js team and experienced engineers apply this in 16.x: the Next.js 16 release post (and 16.x minor posts) on Cache Components, routing and navigation changes; the official guides on composition patterns (pushing `'use client'` down, passing Server Components as `children`, context providers, wrapping third-party components, the `server-only` package), Suspense placement, upgrading from 15 to 16 (async APIs, codemods). Each pattern with its stated reason.

### `pitfall`
Find the source that refutes each misconception, and the harm of acting on it:
- "`'use client'` means the component renders only in the browser".
- "Server Components replace server-side rendering".
- "A Client Component cannot have Server Component children".
- "Layouts re-render on navigation".
- "Every page is static unless told otherwise" and "every page is dynamic unless told otherwise": state what 16 actually does, with and without Cache Components.
Also: passing non-serializable props (functions, class instances) across the boundary; importing server-only code or secrets into a client module; hydration mismatches; reading `searchParams` in a layout; uncached data outside `<Suspense>`; `template` vs. `layout` confusion; prefetching assumptions on dynamic routes.

## Out of scope

- `use cache`, `cacheLife`, `cacheTag`, revalidation, `fetch` caching, Server Functions / Server Actions: sibling run `nextjs/data-and-caching`. Touched only where a route's static/dynamic outcome depends on them.
- `proxy` (formerly middleware), Turbopack, output modes, self-hosting, deployment: sibling run `nextjs/build-and-deployment`.
- React hooks, effects and the React Compiler in general: `react/core` sibling run.
- The Pages Router (beyond one-line contrasts), the Metadata API, image/font optimization, internationalization.

Already in `knowledge/`, link instead of repeating:
- `knowledge/javascript/best-practices/browser-component-frameworks.md` (JB-F9: `'use client'` on interactive leaves; client boundary and RSC defined).
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` (`client-boundary-too-high`, hydration defined; notes that selective hydration is not backed there).
- `knowledge/javascript/modules/es-modules.md` (module graph basics).
- `knowledge/js-runtime/barrel-files.md` (barrel imports and bundle size).
- `knowledge/web-apis/http-error-mapping.md` (status codes, for route handlers).
- `knowledge/security/jwt-storage-and-revocation-deep-dive.md` (cookie attributes, for `cookies()`).
- Sibling indexes: `knowledge/nextjs/data-and-caching/index.md`, `knowledge/nextjs/build-and-deployment/index.md`, `knowledge/react/core/index.md`.

## Seeds (workers confirm each)

| Profile | Seeds |
|---|---|
| `taxonomy` | https://nextjs.org/docs/app/getting-started/server-and-client-components ; https://react.dev/reference/rsc/server-components |
| `ground-truth` | https://nextjs.org/docs/app/getting-started/layouts-and-pages ; https://nextjs.org/docs/app/getting-started/cache-components ; https://nextjs.org/docs/app/getting-started/linking-and-navigating ; https://nextjs.org/docs/app/api-reference/file-conventions |
| `practitioner` | https://nextjs.org/blog/next-16 ; https://nextjs.org/docs/app/guides |
| `pitfall` | https://react.dev/reference/rsc/use-client |

Fallback for any nextjs.org page that saves badly: its Markdown source under `github.com/vercel/next.js/tree/canary/docs` (Rank 1).

Rate limits: eight other sessions fetch at the same time. Workers back off on HTTP 429 or a refusal (wait, then retry once), and move to the fallback source instead of retrying hard.

## Probes

Likely few: the claims are about framework behaviour that needs a Next.js build, not one of the harness runtimes (`node24`, `python3`, `c`, `tsc`). A `tsc` probe may show type-level facts (for example that `params` is typed as a `Promise`) if a self-contained snippet can show them; otherwise none.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers at CAP 4 (about 135k each) | about 540k |
| Orchestrator: reading passages, writing the doc, scripts | about 250k |
| Judge, round 1 (up to 80 claims at about 2,600 each) | about 210k |
| Up to 2 patch rounds, a new judge each | up to about 420k more |
| **Total** | **about 1.0M (one round) to 1.4M (three rounds)** |
