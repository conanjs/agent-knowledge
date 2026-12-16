---
schema: topic-index/v1
kind: topic
topic: nextjs
last-updated: 2026-12-16
---

# Next.js

Next.js 16 with the App Router, written from the official documentation as read on 2026-12-16 at version 16.5.2; the support policy lists 16.x as the Active LTS (long-term support) line and 15.x as Maintenance LTS on that date. Covered: where and when a route renders (Server and Client Components, prerendering and dynamic rendering with and without Cache Components, streaming), navigation and prefetching, the file conventions, fetching data in Server Components, the caching layers and revalidation, Server Functions and their security model, `proxy.ts`, build outputs, self-hosting on one or several instances, and the upgrade from 15. Start with `learning-path.md`, which gives a reading order, maps the Getting Started pages, the Guides and the API Reference groups of nextjs.org to these docs, and shows what is not covered yet (among it the Pages Router beyond upgrade notes, the Metadata API, image and font optimization, internationalization, error handling as a topic, authentication libraries and testing). Not covered here: React itself, client stores, client caches and UI libraries (see `react/`), forms on the client (see `react-hook-form/`), and the JavaScript language and its runtimes (see `javascript/` and `js-runtime/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Ten reading stages, a map of the Getting Started pages, the Guides and the API Reference groups of nextjs.org to these docs, and what is not covered yet | verified |
| [best-practices.md](best-practices.md) | reference | Forty practices (`XB-1` to `XB-40`) for components, streaming, navigation, data fetching, caching, Server Functions, Proxy, self-hosting and upgrading, each with its official source, its source's modal verb and whether it needs Cache Components | verified |
| [versions-and-upgrade.md](versions-and-upgrade.md) | reference | Support policy (Active and Maintenance LTS, dates), minimum versions of Next.js 16, upgrade codemods and the 15 → 16 changes with what to do | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [rendering-and-routing/](rendering-and-routing/index.md) | Server and Client Components and the `'use client'` boundary; prerendering, the static shell and streaming with and without Cache Components; `<Link>`, prefetching and the Client Cache; special files, dynamic segments, parallel and intercepting routes, Route Handlers |
| [data-and-caching/](data-and-caching/index.md) | Fetching in Server Components; the five caching layers and the defaults in 14, 15 and 16; revalidation by time (`cacheLife`) and on demand (`revalidateTag`, `updateTag`, `revalidatePath`, `refresh`); Server Functions and the checks inside them; the migration to `use cache` |
| [build-and-deployment/](build-and-deployment/index.md) | `proxy.ts` and why authorization must not rest on it; Turbopack and the React Compiler option; the Node.js server, standalone output and static export; build-time and run-time variables; what several instances share; a container build as a how-to |
| [metadata-and-assets/](metadata-and-assets/index.md) | The Metadata API (`metadata`, `generateMetadata`, merging, streaming metadata and bots) and the metadata files (icons, OG images with `ImageResponse`, sitemaps); `next/image` (`sizes`, allowed sources, qualities, caching, self-hosting) and `next/font` (build-time download, variable and local fonts, preloading) |

## References
- [Next.js App Router documentation](https://nextjs.org/docs/app) — Vercel, living (v16.5.2 on 2026-12-16). Backs: topic scope.
- [Guides](https://nextjs.org/docs/app/guides) — Vercel (Next.js docs), living. Backs: the documentation structure that `learning-path.md` maps.
- [Support Policy](https://nextjs.org/support-policy) — Vercel (Next.js), 2026. Backs: 16.x as the Active LTS line.
- [Next.js repository, docs at tag v16.5.2](https://github.com/vercel/next.js/tree/v16.5.2/docs/01-app) — Vercel, 2026. Backs: the docs source that many of these docs cite by file.
- [Next.js 16](https://nextjs.org/blog/next-16) — Vercel (Next.js team), 2025. Backs: the release the topic is written for.
- `research/nextjs/` — the three research runs of 2026-12-16 behind the subtopics: saved source pages, ledgers, verdicts and probes.

## Related
- `react/` — React 19 itself, and the stores, client caches and UI libraries used with the App Router.
- `javascript/` — the language, and review rule `JB-F9` on `'use client'` placement in `javascript/best-practices/browser-component-frameworks.md`.
- `js-runtime/` — Node.js and the event loop under the Next.js server.
- `web-apis/` — HTTP behaviour behind Route Handlers and streaming, for example `web-apis/http-error-mapping.md`.
- `security/` — sessions, cookies and tokens behind the checks in Server Functions and Proxy.
- `kubernetes/` — rolling updates, secrets and resource limits for self-hosted instances.
- `operations/` — configuration at startup and logging for the running server.
- `react-hook-form/` — form state and validation on the client.
