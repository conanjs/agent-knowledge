---
schema: topic-index/v1
kind: subtopic
topic: nextjs/rendering-and-routing
last-updated: 2026-12-16
---

# Next.js rendering and routing

How the Next.js 16 App Router renders a route: where code runs (Server and Client Components, the `'use client'` boundary, the React Server Component Payload, hydration), when it renders (prerendering versus dynamic rendering with and without Cache Components, the static shell, streaming with `<Suspense>` and `loading.js`, the async request APIs), how navigation works (`<Link>`, prefetching, the Client Cache, what layouts keep), the file and folder conventions (special files, route groups, dynamic segments with `generateStaticParams`, parallel and intercepting routes, Route Handlers), how long the browser reuses pages (`staleTimes` and `cacheLife`'s `stale`), `connection()` and per-request reads outside `<Suspense>`, and locale routing with a `[lang]` segment. Not covered: what `use cache`, revalidation and Server Functions do (`nextjs/data-and-caching/`), `proxy.ts` in general, build output and self-hosting (`nextjs/build-and-deployment/`), the 15 → 16 upgrade steps (`nextjs/versions-and-upgrade.md`), the Metadata API, the Pages Router and its built-in `i18n` config, translation libraries, and React's own Suspense and Transitions (`react/core/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [server-and-client-components.md](server-and-client-components.md) | concept | What Server and Client Components are, the `'use client'` boundary in the module graph, serializable props, the RSC Payload, hydration, composition through `children`, and the misconceptions about client and SSR | verified |
| [rendering-modes-and-streaming.md](rendering-modes-and-streaming.md) | concept | Prerendering versus dynamic rendering with and without Cache Components, what makes a route dynamic, the static shell, streaming with `<Suspense>` and `loading.js`, the async request APIs | verified |
| [navigation-and-prefetching.md](navigation-and-prefetching.md) | concept | `<Link>` transitions, what each `prefetch` value loads with and without Partial Prefetching, the Client Cache, soft versus hard navigation, layouts versus templates on navigation | verified |
| [file-conventions-reference.md](file-conventions-reference.md) | reference | Special files and their nesting, folder conventions, `params` shapes, `generateStaticParams` and `dynamicParams`, parallel routes and `default.js`, intercepting routes, Route Handlers, `template` versus `layout` | verified |
| [rendering-and-routing-deep-dive.md](rendering-and-routing-deep-dive.md) | deep-dive | How the App Router renders a route end to end, with the misconceptions and source conflicts; synthesized into the four docs above | verified |
| [client-cache-and-request-time-data.md](client-cache-and-request-time-data.md) | concept | `staleTimes` keys and defaults versus `cacheLife`'s `stale`, `connection()` versus `unstable_noStore` and `force-dynamic`, runtime versus uncached data outside `<Suspense>` with Cache Components | verified |
| [internationalize-routes.md](internationalize-routes.md) | how-to | Locale routing from the Internationalization guide: `[lang]` segment, redirect in `proxy.js`, server-side dictionaries, `generateStaticParams` for locales, the `hasLocale` `in` pitfall | verified |
| [client-cache-connection-and-i18n-deep-dive.md](client-cache-connection-and-i18n-deep-dive.md) | deep-dive | Client Cache stale times, `connection()`, per-request reads outside `<Suspense>` and internationalization, end to end; synthesized into the two docs above | verified |

## References
- [Next.js App Router documentation](https://nextjs.org/docs/app) — Vercel, living. Backs: subtopic scope.

## Related
- `nextjs/data-and-caching/` — the caching layers, `use cache`, revalidation and Server Functions.
- `nextjs/build-and-deployment/` — `proxy.ts`, build outputs, self-hosting and streaming behind proxies.
- `nextjs/versions-and-upgrade.md` — support policy and the 15 → 16 changes.
- `react/core/suspense-transitions-and-actions.md` — Suspense and Transitions in React itself.
- `react/ui-libraries/styling-and-server-components.md` — `'use client'` placement for UI libraries.
- `javascript/best-practices/browser-component-frameworks.md` — rule `JB-F9`, `'use client'` on interactive leaves.
