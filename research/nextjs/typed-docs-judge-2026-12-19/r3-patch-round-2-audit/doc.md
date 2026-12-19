# Patch-round judge input: excerpts of 4 typed docs of knowledge/nextjs/

Round 3 of the check of tracker item T-bda7xm. Round 1 judged a sample of the claims each doc adds beyond its deep dive; the docs were then patched. This file holds only the patched passages, so that one judge can re-check them: for each doc, the lines that were changed or that a round-1 finding named, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). The full text of each doc is in `knowledge/`; sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and the round-1 claim it replaces.

## [D1] Next.js learning path and map of the official documentation
Doc D1: `knowledge/nextjs/learning-path.md` · type: reference · status: verified · applies-to: ["Next.js 16.x App Router (nextjs.org/docs sidebar as saved on 2026-12-16, labelled v16.5.2)", "React 19.3", "Next.js 15 to 16 upgrade"] · round-1 group: `g-map`

## [D1] Scope
The map follows the sidebar of nextjs.org/docs as seven saved pages show it on 2026-12-16. The sidebar is labelled "Using App Router" and v16.5.2, and has the parts Getting Started (18 pages, from Installation to Upgrading), Guides, API Reference, Glossary, Architecture (Accessibility, Fast Refresh, Next.js Compiler, Supported Browsers) and Community (Contribution Guide, Rspack) ✅[^D1-guides-nav]. The API Reference has the groups Directives, Components, File-system conventions, Functions, Configuration, CLI, Adapters, Edge Runtime and Turbopack ✅[^D1-fc-nav]. An API Reference page shows the entries of its own group only ✅[^D1-fc-nav] ✅[^D1-comp-nav] ✅[^D1-config-nav], while an error-message page such as blocking-route shows the whole sidebar expanded ✅[^D1-route-msg]. The entries of Directives, File-system conventions and Functions are copied from three API Reference pages ✅[^D1-dir-nav] ✅[^D1-fc-nav] ✅[^D1-fn-nav], those of Components from the Image Component page ✅[^D1-comp-nav], those of Configuration from the `staleTimes` page ✅[^D1-config-nav], and those of CLI and Adapters from the blocking-route message page ✅[^D1-route-msg].

## [D1] Catalog
…
| Group | Entries in the sidebar | Covered here by |
|---|---|---|
…
| Configuration ✅[^D1-fc-nav] | `next.config.js`, with its options listed from `adapterPath` to `webpack`; then TypeScript and ESLint ✅[^D1-config-nav] | The option pages `output`, `reactCompiler`, `deploymentId`, `generateBuildId` and `cacheHandlers`: `build-and-deployment/build-and-config-reference.md`; `staleTimes` and `cacheComponents`: `rendering-and-routing/client-cache-and-request-time-data.md`. Topic only: the `images` keys (from the Image Component page) in `metadata-and-assets/metadata-images-and-fonts-reference.md`, and `htmlLimitedBots` (from the `generateMetadata` page) in `metadata-and-assets/metadata-api-and-files.md`. Options the docs here use without having read their reference page: `partialPrefetching`, `cacheHandler`, `cacheMaxMemorySize`, `cacheLife` profiles, `turbopack`, `experimental.serverActions` |

## [D2] Next.js 16 caching, revalidation and Server Function reference
Doc D2: `knowledge/nextjs/data-and-caching/caching-and-revalidation-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"] · round-1 group: `g-data`

## [D2] Catalog
…
| What | Before 15 | 15, and 16 without Cache Components | 16 with Cache Components |
|---|---|---|---|
…
| Reading `cookies()`, `headers()` or `searchParams` | — | In 16 without Cache Components: opts the whole route into dynamic rendering ✅[^D2-migrating] | Outside a `<Suspense>` boundary the migration guide calls it the blocking-prerender-runtime insight ✅[^D2-migrating]; for the pages that call it an error, see Lookup notes. Inside one, the rest of the page prerenders as a static shell ✅[^D2-migrating] |

## [D3] Navigation and prefetching in the Next.js App Router
Doc D3: `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"] · round-1 group: `g-routing`

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| `prefetch="navigation"` with Partial Prefetching enabled, on content that reads request data such as cookies | Each of these prefetches is a server render for one user and one link ✅[^D3-link] | Content deferred with `navigation()` is rendered at prefetch time; without Partial Prefetching, `"navigation"` behaves like `true` ✅[^D3-link] |

## [D4] Internationalizing App Router routes with a `[lang]` segment
Doc D4: `knowledge/nextjs/rendering-and-routing/internationalize-routes.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"] · round-1 group: `g-client`

## [D4] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
…
| A locale that Proxy accepts renders the not-found UI | The guide's snippets use three locale lists ✅[^D4-i18n]; on Node.js 24.22.1 the probe's copy of the guide's `hasLocale` returned `false` for `de`, a code that is not a dictionary key, and `true` for inherited names such as `toString` (row above) ✅[^probe-02], and the page then calls `notFound()` ✅[^D4-i18n] | Use the same list in `proxy.js`, the dictionary keys and `generateStaticParams` |

## References

### D1: `nextjs/learning-path.md`
- [Guides](https://nextjs.org/docs/app/guides) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the sidebar's label and parts, the Getting Started pages, the guide names, Glossary, Architecture and Community. [^D1-guides-nav]
- [File-system conventions](https://nextjs.org/docs/app/api-reference/file-conventions) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the groups of the API Reference and the entries of File-system conventions. [^D1-fc-nav]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Directives group. [^D1-dir-nav]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Functions group. [^D1-fn-nav]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Components group. [^D1-comp-nav]
- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Configuration group. [^D1-config-nav]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the whole sidebar shown expanded on an error-message page, and the entries of CLI and Adapters. [^D1-route-msg]

### D2: `nextjs/data-and-caching/caching-and-revalidation-reference.md`
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: defaults with Cache Components, `updateTag`, Route Handler and runtime rules, persistence. [^D2-migrating]

### D3: `nextjs/rendering-and-routing/navigation-and-prefetching.md`
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: when prefetching happens, the `prefetch` values, production only. [^D3-link]

### D4: `nextjs/rendering-and-routing/internationalize-routes.md`
- [Internationalization](https://nextjs.org/docs/app/guides/internationalization) — Vercel (Next.js docs), 2026. Rank 1. Backs: locale detection, Proxy redirect, `[lang]` routing, dictionaries, `next/root-params`, static params. [^D4-i18n]
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-02.js` — verify probe of the same run, run once on Node.js 24.22.1 (`node:24.22.1-alpine`); prints the guide's `hasLocale` for five names and `Object.hasOwn` for `toString`. [^probe-02]
