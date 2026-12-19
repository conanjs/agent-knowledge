# Judge input: T-y3dtyh scope A, Next.js part 1: claims added or changed since round 1 of the 2026-12-19 typed-docs judge, current text (HEAD 4a898a34)

This file holds excerpts of 3 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Next.js learning path and map of the official documentation
Doc D1: `knowledge/nextjs/learning-path.md` · type: reference · status: verified · applies-to: ["Next.js 16.x App Router (nextjs.org/docs sidebar as saved on 2026-12-16, labelled v16.5.2)", "React 19.3", "Next.js 15 to 16 upgrade"]

## [D1] Scope
The map follows the sidebar of nextjs.org/docs as seven saved pages show it on 2026-12-16. The sidebar is labelled "Using App Router" and v16.5.2, and has the parts Getting Started (18 pages, from Installation to Upgrading), Guides, API Reference, Glossary, Architecture (Accessibility, Fast Refresh, Next.js Compiler, Supported Browsers) and Community (Contribution Guide, Rspack) ✅[^D1-guides-nav]. The API Reference has the groups Directives, Components, File-system conventions, Functions, Configuration, CLI, Adapters, Edge Runtime and Turbopack ✅[^D1-fc-nav]. An API Reference page shows the entries of its own group only ✅[^D1-fc-nav] ✅[^D1-comp-nav] ✅[^D1-config-nav], while an error-message page such as blocking-route shows the whole sidebar expanded ✅[^D1-route-msg]. The entries of Directives, File-system conventions and Functions are copied from three API Reference pages ✅[^D1-dir-nav] ✅[^D1-fc-nav] ✅[^D1-fn-nav], those of Components from the Image Component page ✅[^D1-comp-nav], those of Configuration from the `staleTimes` page ✅[^D1-config-nav], and those of CLI and Adapters from the blocking-route message page ✅[^D1-route-msg].

## [D1] Catalog
…
| Group | Entries in the sidebar | Covered here by |
|---|---|---|
…
| Components ✅[^D1-fc-nav] | `Font`, `Form Component`, `Image Component`, `Link Component`, `Script Component` ✅[^D1-comp-nav] | The `<Link>` page: `rendering-and-routing/navigation-and-prefetching.md`. The Image Component and Font Module pages: `metadata-and-assets/images-and-fonts.md`, `metadata-and-assets/metadata-images-and-fonts-reference.md`. No other component page was read |
…
| Configuration ✅[^D1-fc-nav] | `next.config.js`, with its options listed from `adapterPath` to `webpack`; then TypeScript and ESLint ✅[^D1-config-nav] | The option pages `output`, `reactCompiler`, `deploymentId`, `generateBuildId` and `cacheHandlers`: `build-and-deployment/build-and-config-reference.md`; `staleTimes` and `cacheComponents`: `rendering-and-routing/client-cache-and-request-time-data.md`. Topic only: the `images` keys (from the Image Component page) in `metadata-and-assets/metadata-images-and-fonts-reference.md`, and `htmlLimitedBots` (from the `generateMetadata` page) in `metadata-and-assets/metadata-api-and-files.md`. Options the docs here use without having read their reference page: `partialPrefetching`, `cacheHandler`, `cacheMaxMemorySize`, `cacheLife` profiles, `turbopack`, `experimental.serverActions` |
| CLI ✅[^D1-fc-nav] | `create-next-app`, `next CLI` ✅[^D1-route-msg] | No page read. The flags `--webpack` and `--turbopack` and the `next typegen` command come from the upgrade guide: `build-and-deployment/build-and-config-reference.md`, `rendering-and-routing/rendering-modes-and-streaming.md` |
| Adapters, Edge Runtime, Turbopack ✅[^D1-fc-nav] | Adapters has 13 entries under it, from Configuration and Creating an Adapter to Supported Providers; Edge Runtime and Turbopack have none ✅[^D1-route-msg] | Adapters: topic only, one Trade-offs row in `build-and-deployment/build-outputs-and-self-hosting.md`. Edge Runtime: not yet, beyond the fact that `proxy` cannot use it. Turbopack: topic only, its flags and config key in `build-and-deployment/build-and-config-reference.md` |

## [D2] Internationalizing App Router routes with a `[lang]` segment
Doc D2: `knowledge/nextjs/rendering-and-routing/internationalize-routes.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"]

## [D2] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `hasLocale('toString')` and `hasLocale('constructor')` return `true` ✅[^probe-02] | The guide's `hasLocale` uses `locale in dictionaries` ✅[^D2-i18n]; `in` also finds names the object inherits ✅[^probe-02] | Check own keys, for example `Object.hasOwn(dictionaries, locale)`, which returned `false` for `toString` in the same run ✅[^probe-02] |
| A locale that Proxy accepts renders the not-found UI | The guide's snippets use three locale lists ✅[^D2-i18n]; on Node.js 24.22.1 the probe's copy of the guide's `hasLocale` returned `false` for `de`, a code that is not a dictionary key, and `true` for inherited names such as `toString` (row above) ✅[^probe-02], and the page then calls `notFound()` ✅[^D2-i18n] | Use the same list in `proxy.js`, the dictionary keys and `generateStaticParams` |

## [D3] Navigation and prefetching in the Next.js App Router
Doc D3: `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"]

## [D3] How it works
…
3. **How much is prefetched, by default, without Partial Prefetching.** For a static route, the full route is prefetched; for a dynamic route, prefetching is skipped, or the route is partially prefetched if a `loading.tsx` is present, in which case shared layouts and loading skeletons can be requested ahead of time ✅[^D3-linking]. By skipping or partially prefetching dynamic routes, Next.js avoids unnecessary work on the server for routes the users may never visit ✅[^D3-linking].
…
7. **The click.** Instead of reloading the page, Next.js updates the content by keeping any shared layouts and UI (user interface), and replacing the current page with the prefetched loading state or a new page if available ✅[^D3-linking]. When a `<Link>` navigates to a new Page, the scroll position stays the same as long as that Page is visible in the viewport; otherwise Next.js scrolls to the top of the first Page element, unless `scroll={false}` disables that behavior ✅[^D3-link].

## [D3] Worked example
**Source walkthrough, not a recorded run.** Each outcome below is derived from the cited pages for an app with the layout above, a static `/blog` page, and a dynamic `/dashboard` route that has `app/dashboard/loading.tsx`. Partial Prefetching is off, the build runs in production, and the nav also holds `<Link href="/dashboard">`.
…
A second source walkthrough, for slots, from the Parallel Routes reference. `app/layout.js` renders two slots, `@team` and `@analytics`; `@team` has a `/settings` page and `@analytics` does not. A soft navigation to `/settings` changes the subpage in `@team` and keeps the active subpage of `@analytics`. A refresh on `/settings` makes Next.js render `default.js` for `@analytics` ✅[^D3-parallel].

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| `prefetch="navigation"` with Partial Prefetching enabled, on content that reads request data such as cookies | Each of these prefetches is a server render for one user and one link ✅[^D3-link] | Content deferred with `navigation()` is rendered at prefetch time; without Partial Prefetching, `"navigation"` behaves like `true` ✅[^D3-link] |
…
| Content behind a sticky or fixed header after navigation | You can fix it with the CSS property `scroll-padding-top` ✅[^D3-linking] | For the scroll-position rules and `scroll={false}`, see [How it works, step 7](#how-it-works) |

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default prefetch, with Partial Prefetching disabled | Static routes arrive in full; dynamic routes with a loading state navigate immediately ✅[^D3-linking] | When `prefetch` uses its default value and Partial Prefetching is disabled, dynamic routes without a loading state are not prefetched ✅[^D3-linking][^D3-link] |
| `prefetch={true}` with Partial Prefetching | URL-dependent cached content can be ready before the click once its prefetch completes ✅[^D3-caching] | A server invocation per prefetchable link ✅[^D3-caching]; on slow or unstable networks, prefetching may not finish before the user clicks the link ✅[^D3-linking] |

## References

### D1: `nextjs/learning-path.md`
- [Guides](https://nextjs.org/docs/app/guides) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the sidebar's label and parts, the Getting Started pages, the guide names, Glossary, Architecture and Community. [^D1-guides-nav]
- [File-system conventions](https://nextjs.org/docs/app/api-reference/file-conventions) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the groups of the API Reference and the entries of File-system conventions. [^D1-fc-nav]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Directives group. [^D1-dir-nav]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Functions group. [^D1-fn-nav]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Components group. [^D1-comp-nav]
- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Configuration group. [^D1-config-nav]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the whole sidebar shown expanded on an error-message page, and the entries of CLI and Adapters. [^D1-route-msg]

### D2: `nextjs/rendering-and-routing/internationalize-routes.md`
- [Internationalization](https://nextjs.org/docs/app/guides/internationalization) — Vercel (Next.js docs), 2026. Rank 1. Backs: locale detection, Proxy redirect, `[lang]` routing, dictionaries, `next/root-params`, static params. [^D2-i18n]
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-02.js` — verify probe of the same run, run once on Node.js 24.22.1 (`node:24.22.1-alpine`); prints the guide's `hasLocale` for five names and `Object.hasOwn` for `toString`. [^probe-02]

### D3: `nextjs/rendering-and-routing/navigation-and-prefetching.md`
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: the App Shell prefetch, `prefetch={true}` with Partial Prefetching and its cost. [^D3-caching]
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: client-side transitions, static versus dynamic prefetching, `loading.tsx`, disabling prefetching, slow networks, `scroll-padding-top`. [^D3-linking]
- [Parallel Routes (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/parallel-routes.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: soft and hard navigation of slots. [^D3-parallel]
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: when prefetching happens, the `prefetch` values, production only, scroll-position rules and `scroll={false}`. [^D3-link]
