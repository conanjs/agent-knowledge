# Judge input: Re-judge of commit fdeb9fbd (phase-3 patches), Next.js part 1: every claim the commit added or changed in four docs, current text (HEAD fdeb9fbd)

This file holds excerpts of 4 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Next.js learning path and map of the official documentation
Doc D1: `knowledge/nextjs/learning-path.md` · type: reference · status: verified · applies-to: ["Next.js 16.x App Router (nextjs.org/docs sidebar as saved on 2026-12-16, labelled v16.5.2)", "React 19.3", "Next.js 15 to 16 upgrade"]

## [D1] Scope
The map follows the sidebar of nextjs.org/docs as seven saved pages show it on 2026-12-16. The sidebar is labelled "Using App Router" and v16.5.2, and has the parts Getting Started (18 pages, from Installation to Upgrading), Guides, API Reference, Glossary, Architecture (Accessibility, Fast Refresh, Next.js Compiler, Supported Browsers) and Community (Contribution Guide, Rspack) ✅[^D1-guides-nav]. The API Reference has the groups Directives, Components, File-system conventions, Functions, Configuration, CLI, Adapters, Edge Runtime and Turbopack ✅[^D1-fc-nav]. An API Reference page shows the entries of its own group only ✅[^D1-fc-nav] ✅[^D1-comp-nav] ✅[^D1-config-nav], while the one saved error-message page, blocking-route, shows the whole sidebar expanded ✅[^D1-route-msg]. The entries of Directives, File-system conventions and Functions are copied from three API Reference pages ✅[^D1-dir-nav] ✅[^D1-fc-nav] ✅[^D1-fn-nav], those of Components from the Image Component page ✅[^D1-comp-nav], those of Configuration from the `staleTimes` page ✅[^D1-config-nav], and those of CLI and Adapters from the blocking-route message page ✅[^D1-route-msg].

## [D2] Navigation and prefetching in the Next.js App Router
Doc D2: `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default prefetch, with Partial Prefetching disabled | Once the prefetch has finished, static routes arrive in full and dynamic routes with a loading state navigate immediately; on slow or unstable networks, prefetching may not finish before the click and the `loading.js` fallback may not appear immediately ✅[^D2-linking] | When `prefetch` uses its default value and Partial Prefetching is disabled, dynamic routes without a loading state are not prefetched ✅[^D2-linking][^D2-link] |

## [D3] Revalidation in Next.js 16
Doc D3: `knowledge/nextjs/data-and-caching/revalidation.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D3] Problem
"Revalidate" sounds like "refresh now", and for `revalidateTag` that is wrong: calling it marks the tagged data as stale, and the next request for that data starts a revalidation and is served stale content while it runs ✅[^D3-revalidate-tag]. A form that saves a profile and then calls `revalidateTag('profile', 'max')` can therefore show the old profile to the very user who just changed it. The opposite mistake costs speed: expiring everything immediately when readers could have been served the cached copy for a moment longer.

## [D3] Mental model
**Analogy:** a library with one popular reference book. Time-based expiry is the rule "order the new edition every year". `revalidateTag` puts a sticker on the cover, "outdated": the next reader's request places the order for a new edition. Within the stale-serving window, readers keep borrowing the old copy until the new edition arrives; after that window expires, a reader waits for the new edition. `updateTag` is the librarian taking the book off the shelf at once: the next reader waits at the desk and gets the new edition. `refresh` reprints nothing; it only tells the reader standing at the desk to look at the notice board again.

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
…
| `revalidateTag(tag, 'max')` | Within the stale-serving window (one year with `'max'`, How it works step 3), subsequent reads get the stale value while a fresh fetch happens in the background ✅[^D3-server-actions][^D3-revalidate-tag] | No immediate re-render; the change shows on a later read ✅[^D3-server-actions] |

## [D4] Images and fonts in Next.js: `next/image` and `next/font`
Doc D4: `knowledge/nextjs/metadata-and-assets/images-and-fonts.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D4] Summary
**TL;DR:** The `next/image` component extends the HTML `<img>` element for automatic image optimization ✅[^D4-img]: with the default loader and optimization enabled, it points the browser at resized and re-encoded copies served from `/_next/image` (prefixed with `basePath` when configured), for sources that `next.config.js` allows; a custom `images.path` points the browser elsewhere and needs a proxy to route those requests to that server endpoint, and the `sizes` prop tells the browser which width to pick from the generated `srcset` and affects how `srcset` is generated ✅[^D4-img]. `next/font` downloads Google fonts at build time and serves every font from your own domain, so the browser sends no requests to Google ✅[^D4-font]; a font is preloaded only on the routes related to the type of file where it is used ✅[^D4-font].

## References

### D1: `nextjs/learning-path.md`
- [Guides](https://nextjs.org/docs/app/guides) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the sidebar's label and parts, the Getting Started pages, the guide names, Glossary, Architecture and Community. [^D1-guides-nav]
- [File-system conventions](https://nextjs.org/docs/app/api-reference/file-conventions) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the groups of the API Reference and the entries of File-system conventions. [^D1-fc-nav]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Directives group. [^D1-dir-nav]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Functions group. [^D1-fn-nav]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Components group. [^D1-comp-nav]
- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Configuration group. [^D1-config-nav]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the whole sidebar shown expanded on an error-message page, and the entries of CLI and Adapters. [^D1-route-msg]

### D2: `nextjs/rendering-and-routing/navigation-and-prefetching.md`
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: client-side transitions, static versus dynamic prefetching, `loading.tsx`, disabling prefetching, slow networks, `scroll-padding-top`. [^D2-linking]
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: when prefetching happens, the `prefetch` values, production only, scroll-position rules and `scroll={false}`. [^D2-link]

### D3: `nextjs/data-and-caching/revalidation.md`
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: the single-roundtrip response, choosing a cache update. [^D3-server-actions]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: stale-while-revalidate behaviour, profiles, assigning tags, client effects, the deprecated form. [^D3-revalidate-tag]

### D4: `nextjs/metadata-and-assets/images-and-fonts.md`
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: props, `srcset` generation, patterns, qualities, formats, cache, custom loaders, SVG, local IP. [^D4-img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: build-time download, instances, options, preloading, CSS variable method. [^D4-font]
