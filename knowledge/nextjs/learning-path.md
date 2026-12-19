---
schema: knowledge-doc/v1
type: reference
topic: nextjs
status: verified
applies-to: ["Next.js 16.x App Router (nextjs.org/docs sidebar as saved on 2026-12-16, labelled v16.5.2)", "React 19.3", "Next.js 15 to 16 upgrade"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, learning-path, map, documentation, coverage, metadata, images, fonts, i18n]
ranked-sources: true
---

# Next.js learning path and map of the official documentation

## Summary
**TL;DR:** A reading order for the Next.js 16 App Router in eleven stages, and a map from the official App Router documentation (the Getting Started pages, the Guides, and the groups of the API Reference) to the docs under `knowledge/nextjs/` that explain the same ground. The docs here were written from a selection of official pages, so many map rows say "not yet": for those, read the official page. A last table lists what is not covered at all, among it the Pages Router, `next/script`, `generateViewport`, error handling as a topic and testing.
**Use this when:** you start learning the App Router, look for the doc that covers a topic, or need to know whether this knowledge base has checked something before you rely on it.
**Not this doc:** the practices that follow from the docs → `nextjs/best-practices.md`; React itself → `react/learning-path.md`; which Next.js version to run → `nextjs/versions-and-upgrade.md`.

## Scope
The map follows the sidebar of nextjs.org/docs as seven saved pages show it on 2026-12-16. The sidebar is labelled "Using App Router" and v16.5.2, and has the parts Getting Started (18 pages, from Installation to Upgrading), Guides, API Reference, Glossary, Architecture (Accessibility, Fast Refresh, Next.js Compiler, Supported Browsers) and Community (Contribution Guide, Rspack) ✅[^guides-nav]. The API Reference has the groups Directives, Components, File-system conventions, Functions, Configuration, CLI, Adapters, Edge Runtime and Turbopack ✅[^fc-nav]. An API Reference page shows the entries of its own group only ✅[^fc-nav] ✅[^comp-nav] ✅[^config-nav], while the one saved error-message page, blocking-route, shows the whole sidebar expanded ✅[^route-msg]. The entries of Directives, File-system conventions and Functions are copied from three API Reference pages ✅[^dir-nav] ✅[^fc-nav] ✅[^fn-nav], those of Components from the Image Component page ✅[^comp-nav], those of Configuration from the `staleTimes` page ✅[^config-nav], and those of CLI and Adapters from the blocking-route message page ✅[^route-msg].

The docs here sit in four subtopics, `rendering-and-routing/`, `data-and-caching/`, `build-and-deployment/` and `metadata-and-assets/`, plus `versions-and-upgrade.md` and the two catalog docs at the topic's root.

"Covered" means a doc here explains the topic from that official page, which it cites. "Topic only" means a doc here covers the subject from a different official page, and the page in that row was not read. "Named only" means the docs here mention the API without explaining it. All paths are relative to `knowledge/nextjs/` unless they start with another topic's name. Abbreviations: RSC = React Server Components; ISR = Incremental Static Regeneration; PPR = Partial Prerendering; LTS = long-term support; CDN = content delivery network; CLI = command-line interface; MDX = Markdown with embedded JSX; CSP = Content Security Policy.

## Catalog
### Reading order

Prerequisite: stages 1 to 4 of `react/learning-path.md` (render and state, Effects, where state belongs, Suspense with Transitions and Actions). The docs below assume them.

| Stage | Goal | Read here | Then the official pages | Self-check |
|---|---|---|---|---|
| 1. Where code runs | Server and Client Components, the `'use client'` boundary in the module graph, the RSC Payload, hydration | `rendering-and-routing/server-and-client-components.md` | Getting Started: Server and Client Components; react.dev Reference: Server Components, `'use client'` | Why can a Client Component show a Server Component passed as `children`, but not import one? |
| 2. Files and routes | The special files and their nesting, folder conventions, dynamic segments, parallel and intercepting routes, Route Handlers | `rendering-and-routing/file-conventions-reference.md` | Getting Started: Project Structure, Layouts and Pages, Route Handlers; API Reference: File-system conventions | Which parallel route slots need a `default.js`, and what happens at build time without it? |
| 3. When a route renders | Prerendering and dynamic rendering in the two models, the static shell, streaming, the async request APIs | `rendering-and-routing/rendering-modes-and-streaming.md` | Getting Started: Caching (its parts on the static shell); Guides: Optimizing the static shell | With Cache Components, what happens to the rest of a page when one component reads `cookies()` inside `<Suspense>`? |
| 4. Moving between routes | `<Link>`, prefetching, the Client Cache and how long it reuses a page (`staleTimes`, `cacheLife`'s `stale`), what layouts and templates keep; `connection()` and the runtime or uncached reads that block a navigation under Cache Components | `rendering-and-routing/navigation-and-prefetching.md`, then `rendering-and-routing/client-cache-and-request-time-data.md` | Getting Started: Linking and Navigating; API Reference: `<Link>`, `staleTimes`, `connection`, `cacheComponents`; the messages "Uncached data was accessed outside of `<Suspense>`" and the two "encountered … during prerendering or a navigation" pages | What is prefetched for a dynamic route with a `loading.tsx`, and what without one? Why does a dynamic page reached by `<Link>` not come from the Client Cache 20 seconds later, by default since Next.js 15? |
| 5. Reading data | `fetch` and database calls in Server Components, memoization, parallel requests, preloading, `loading.js` versus `<Suspense>` | `data-and-caching/fetching-data-in-server-components.md` | Getting Started: Fetching Data | Two `await` lines for requests that do not depend on each other: what is wrong, and what is the fix? |
| 6. What is kept, and until when | The five caching layers, the defaults per version and model, `cacheLife`, tags, the four revalidation calls | `data-and-caching/caching-layers.md`, `data-and-caching/revalidation.md`, then `data-and-caching/caching-and-revalidation-reference.md` for lookups | Getting Started: Caching, Revalidating; API Reference: `use cache`, `cacheLife`, `cacheTag`, `revalidateTag`, `revalidatePath`; Guides: Caching (Previous Model) | After a user saves a form, why can `revalidateTag(tag, 'max')` still show them the old value, and which call fixes it? |
| 7. Writing data | Server Functions, forms, sequential dispatch, the checks inside every function | `data-and-caching/server-functions.md` | Getting Started: Mutating Data; Guides: Server Actions, Data Security | Why is rendering a form only for administrators not a security boundary? |
| 8. Code in front of the routes | `proxy.ts`, its matcher, and where authorization belongs; redirecting by locale into a `[lang]` segment | `build-and-deployment/proxy.md`, then `rendering-and-routing/internationalize-routes.md` | Getting Started: Proxy; Guides: Authentication, Internationalization; API Reference: `proxy.js` | A `matcher` leaves out `/dashboard`: what happens to the Server Function calls made from that page? Why can the guide's `hasLocale` accept `toString`? |
| 9. Building and running | Output modes, build-time and run-time variables, what several instances share, a container build | `build-and-deployment/build-outputs-and-self-hosting.md`, `build-and-deployment/build-and-config-reference.md`, `build-and-deployment/self-host-with-docker-standalone.md` | Getting Started: Deploying; Guides: Self-Hosting, Static Exports, Environment Variables, Deploying to Platforms | Which settings have to be in place before a second instance serves the app? |
| 10. Metadata, images and fonts | The `metadata` object and `generateMetadata`, shallow merging across segments, streamed metadata and HTML-limited bots, metadata files and `ImageResponse`; how `next/image` builds `srcset` from `sizes` and checks its sources; how `next/font` hosts and preloads fonts | `metadata-and-assets/metadata-api-and-files.md`, `metadata-and-assets/images-and-fonts.md`, then `metadata-and-assets/metadata-images-and-fonts-reference.md` for lookups | Getting Started: Metadata and OG images, Image Optimization, Font Optimization; API Reference: `generateMetadata`, Metadata Files, `ImageResponse`, Image Component, Font Module | A page sets `openGraph: { title: 'Blog' }` under a layout whose `openGraph` also has a description: which `og:` tags does the page get? |
| 11. Versions, migration, review | The support policy, the 15 → 16 changes, moving to Cache Components, the practices as a checklist | `versions-and-upgrade.md`, `data-and-caching/migrate-fetch-cache-to-use-cache.md`, `best-practices.md` | The Support Policy page; Guides: Upgrading (Version 16), Migrating to Cache Components | Which migration does the `upgrade` codemod not run? |

Each subtopic also has a deep dive that tells its whole story in one file (`rendering-and-routing/rendering-and-routing-deep-dive.md` and, for the Client Cache, `connection()` and internationalization, `rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md`; `data-and-caching/data-and-caching-deep-dive.md`; `build-and-deployment/build-and-deployment-deep-dive.md`; `metadata-and-assets/metadata-and-assets-deep-dive.md`); read it after the typed docs of that stage when you want the misconceptions and the conflicts between sources. A React app that adds a client store, a client cache or a UI library on top continues with stage 8 of `react/learning-path.md`.

### Map of Getting Started

The 18 page names are the sidebar's ✅[^guides-nav].

| Page | Covered here by |
|---|---|
| Installation | Not covered (these docs explain; they do not set up a project) |
| Project Structure | `rendering-and-routing/file-conventions-reference.md` |
| Layouts and Pages | `rendering-and-routing/file-conventions-reference.md`, `rendering-and-routing/rendering-modes-and-streaming.md`, `rendering-and-routing/navigation-and-prefetching.md` |
| Linking and Navigating | `rendering-and-routing/navigation-and-prefetching.md`, `rendering-and-routing/rendering-modes-and-streaming.md` |
| Server and Client Components | `rendering-and-routing/server-and-client-components.md` |
| Fetching Data | `data-and-caching/fetching-data-in-server-components.md` |
| Mutating Data | `data-and-caching/server-functions.md`, `data-and-caching/revalidation.md` |
| Caching | `data-and-caching/caching-layers.md`, `rendering-and-routing/rendering-modes-and-streaming.md`, `rendering-and-routing/navigation-and-prefetching.md` |
| Revalidating | Topic only: `data-and-caching/revalidation.md`, written from the API Reference pages and two guides |
| Error Handling | Not yet; `error.js`, `not-found.js` and `global-error.js` appear only as rows of `rendering-and-routing/file-conventions-reference.md` |
| CSS | Not yet here; styling under Server Components is in `react/ui-libraries/styling-and-server-components.md` |
| Image Optimization | `metadata-and-assets/images-and-fonts.md`, `metadata-and-assets/metadata-images-and-fonts-reference.md`; the image defaults that changed in 16 in `versions-and-upgrade.md` |
| Font Optimization | `metadata-and-assets/images-and-fonts.md`, `metadata-and-assets/metadata-images-and-fonts-reference.md` |
| Metadata and OG images | `metadata-and-assets/metadata-api-and-files.md`, `metadata-and-assets/metadata-images-and-fonts-reference.md` |
| Route Handlers | `rendering-and-routing/file-conventions-reference.md` |
| Proxy | `build-and-deployment/proxy.md` |
| Deploying | `build-and-deployment/build-outputs-and-self-hosting.md`, `build-and-deployment/build-and-config-reference.md` |
| Upgrading | Topic only: `versions-and-upgrade.md`, written from the Version 16 guide |

### Map of the Guides

The guide names are the sidebar's ✅[^guides-nav]. The row a guide is in says how far the docs here go.

| Coverage | Guides | Docs here |
|---|---|---|
| Covered | Optimizing the static shell | `rendering-and-routing/rendering-modes-and-streaming.md`, `rendering-and-routing/navigation-and-prefetching.md` |
| Covered | Caching (Previous Model); Migrating to Cache Components | `data-and-caching/caching-layers.md`, `data-and-caching/caching-and-revalidation-reference.md`, `data-and-caching/migrate-fetch-cache-to-use-cache.md`; the guide's parts on `unstable_noStore`, `force-dynamic` and instant-navigation validation in `rendering-and-routing/client-cache-and-request-time-data.md` |
| Covered | Server Actions; Data Security | `data-and-caching/server-functions.md`, `data-and-caching/revalidation.md` |
| Covered | Authentication | `build-and-deployment/proxy.md`, for where the checks go; the guide's parts on sign-up, sessions and authentication libraries are not covered |
| Covered | Self-Hosting; Static Exports; Environment Variables; Deploying to Platforms | `build-and-deployment/build-outputs-and-self-hosting.md`, `build-and-deployment/build-and-config-reference.md`, `build-and-deployment/self-host-with-docker-standalone.md`; self-hosting the image optimizer in `metadata-and-assets/images-and-fonts.md` |
| Covered | Production (the checklist) | One of its items, on Server Actions, in `build-and-deployment/proxy.md` |
| Covered | Upgrading (the Version 16 and Version 15 pages) | `versions-and-upgrade.md`, `data-and-caching/caching-and-revalidation-reference.md` (defaults by version) |
| Covered | CSS-in-JS | `react/ui-libraries/styling-and-server-components.md` |
| Covered | Internationalization | `rendering-and-routing/internationalize-routes.md`, for sub-path routing; domain routing is only named |
| Topic only | Streaming; Server and Client Boundary; Prefetching; Adopting Partial Prefetching; Instant navigation; Optimizing prefetching; Keeping pages static | The four typed docs of `rendering-and-routing/` |
| Topic only | ISR; ISR with Cache Components; How Revalidation Works; Forms | `rendering-and-routing/rendering-modes-and-streaming.md` (ISR in two paragraphs), `data-and-caching/revalidation.md`, `data-and-caching/server-functions.md` |
| Topic only | Client-side data fetching | `react/data-fetching/client-cache-with-nextjs-app-router.md` |
| Topic only | Instrumentation; Building | `build-and-deployment/build-outputs-and-self-hosting.md` (the `register` hook, from the file-convention page), `build-and-deployment/build-and-config-reference.md` (bundler flags, from the upgrade guide) |
| Named only | Draft Mode; Preserving UI state; Redirecting | One row each in `data-and-caching/caching-layers.md` §Edge cases, `data-and-caching/migrate-fetch-cache-to-use-cache.md` §Troubleshooting and `build-and-deployment/proxy.md` §How it works 6 |
| Not yet | AI Coding Agents; AI Models; Analytics; Authentication with Cache Components; Backend for Frontend; Background Jobs; CDN Caching; CI Build Caching; Content Security Policy; Custom Server; Custom Webpack; Debugging; DevTools; Interactive apps; JSON-LD; Lazy Loading; Development Environment; Next.js MCP Server; MDX; Memory Usage; Migrating; Multi-tenant; Multi-zones; Offline support; OpenTelemetry; Package Bundling; PPR Platform Guide; Preventing Flash; PWAs; Public pages; Rendering Philosophy; Request Insights; Sass; Scripts; SPAs; Tailwind CSS v3; Testing; Third Party Libraries; Videos; View transitions | — |

### Map of the API Reference

| Group | Entries in the sidebar | Covered here by |
|---|---|---|
| Directives ✅[^dir-nav] | `use cache`, `use cache: private`, `use cache: remote`, `use client`, `use server` | `use cache`: `data-and-caching/caching-layers.md` and the rules table of `data-and-caching/caching-and-revalidation-reference.md`. Topic only: the two `use cache` variants (same docs, from the Caching page), `use client` (`rendering-and-routing/server-and-client-components.md`, from react.dev and Getting Started), `use server` (`data-and-caching/server-functions.md`, from Mutating Data) |
| Components ✅[^fc-nav] | `Font`, `Form Component`, `Image Component`, `Link Component`, `Script Component` ✅[^comp-nav] | The `<Link>` page: `rendering-and-routing/navigation-and-prefetching.md`. The Image Component and Font Module pages: `metadata-and-assets/images-and-fonts.md`, `metadata-and-assets/metadata-images-and-fonts-reference.md`. No other component page was read |
| File-system conventions ✅[^fc-nav] | Metadata Files, Route Segment Config, `default.js`, Dynamic Segments, `error.js`, `forbidden.js`, `instrumentation-client.js`, `instrumentation.js`, Intercepting Routes, `layout.js`, `loading.js`, `mdx-components.js`, `not-found.js`, `page.js`, Parallel Routes, `proxy.go`, `proxy.js`, `public`, `route.go`, Route Groups, `route.js`, `src`, `template.js`, `unauthorized.js` | Covered: Dynamic Segments, Parallel Routes, `template.js`, `route.js` in `rendering-and-routing/file-conventions-reference.md`; `proxy.js` in `build-and-deployment/proxy.md` and, for a locale redirect, `rendering-and-routing/internationalize-routes.md`; `instrumentation.js` in `build-and-deployment/build-outputs-and-self-hosting.md`; Metadata Files (app icons, `opengraph-image` and `twitter-image`, `sitemap`) in `metadata-and-assets/metadata-api-and-files.md` and `metadata-and-assets/metadata-images-and-fonts-reference.md`, whose `robots` and `manifest` pages were not read. Topic only (from Project Structure and other pages): `default.js`, `error.js`, `layout.js`, `loading.js`, `not-found.js`, `page.js`, Intercepting Routes, Route Groups, and the segment config options `dynamic`, `revalidate`, `fetchCache`, `dynamicParams` and `runtime`. Not yet: `forbidden.js`, `unauthorized.js`, `instrumentation-client.js`, `mdx-components.js`, `proxy.go`, `route.go`, `public`, `src` |
| Functions ✅[^fn-nav] | 45 entries, from `after` to `userAgent` | Covered: `cacheLife`, `cacheTag`, `revalidateTag`, `revalidatePath` in `data-and-caching/` (`cacheLife`'s `stale` and the Client Cache also in `rendering-and-routing/client-cache-and-request-time-data.md`); `generateStaticParams` in `rendering-and-routing/file-conventions-reference.md`; `connection` in `rendering-and-routing/client-cache-and-request-time-data.md`; `generateMetadata` and `ImageResponse` in `metadata-and-assets/metadata-api-and-files.md` and `metadata-and-assets/metadata-images-and-fonts-reference.md`. Topic only: `updateTag`, `refresh`, `cookies`, `headers`, `draftMode`, `fetch`, `redirect`, `unstable_cache`, `unstable_noStore`, `io` (from the `connection` page), `root-params` (from the Internationalization guide, in `rendering-and-routing/internationalize-routes.md`). Named only: `after`, `forbidden`, `unauthorized`, `navigation`, `notFound`, `NextRequest`, `NextResponse`, `generateSitemaps`, `generateViewport`, `useParams`, `useRouter`, `useSelectedLayoutSegment`, `useSelectedLayoutSegments`. Not yet: `catchError`, `generateImageMetadata`, `permanentRedirect`, `prefetch`, `unstable_rethrow`, `useLinkStatus`, `useOffline`, `usePathname`, `useReportWebVitals`, `useSearchParams`, `useServerInsertedHTML`, `userAgent`, and the experimental image-optimizer transform |
| Configuration ✅[^fc-nav] | `next.config.js`, with its options listed from `adapterPath` to `webpack`; then TypeScript and ESLint ✅[^config-nav] | The option pages `output`, `reactCompiler`, `deploymentId`, `generateBuildId` and `cacheHandlers`: `build-and-deployment/build-and-config-reference.md`; `staleTimes` and `cacheComponents`: `rendering-and-routing/client-cache-and-request-time-data.md`. Topic only: the `images` keys (from the Image Component page) in `metadata-and-assets/metadata-images-and-fonts-reference.md`, and `htmlLimitedBots` (from the `generateMetadata` page) in `metadata-and-assets/metadata-api-and-files.md`. Options the docs here use without having read their reference page: `partialPrefetching`, `cacheHandler`, `cacheMaxMemorySize`, `cacheLife` profiles, `turbopack`, `experimental.serverActions` |
| CLI ✅[^fc-nav] | `create-next-app`, `next CLI` ✅[^route-msg] | No page read. The flags `--webpack` and `--turbopack` and the `next typegen` command come from the upgrade guide: `build-and-deployment/build-and-config-reference.md`, `rendering-and-routing/rendering-modes-and-streaming.md` |
| Adapters, Edge Runtime, Turbopack ✅[^fc-nav] | Adapters has 13 entries under it, from Configuration and Creating an Adapter to Supported Providers; Edge Runtime and Turbopack have none ✅[^route-msg] | Adapters: topic only, one Trade-offs row in `build-and-deployment/build-outputs-and-self-hosting.md`. Edge Runtime: not yet, beyond the fact that `proxy` cannot use it. Turbopack: topic only, its flags and config key in `build-and-deployment/build-and-config-reference.md` |
| Glossary ✅[^guides-nav] | One page | Read; its definitions are cited across `rendering-and-routing/` and `data-and-caching/` |
| Architecture ✅[^guides-nav] | Accessibility, Fast Refresh, Next.js Compiler, Supported Browsers | Not yet; the browser floor of Next.js 16 is in `versions-and-upgrade.md`, from the upgrade guide |
| Outside the docs sidebar | The Support Policy page; the release posts for 15.0, 16.0 and 16.4; the post on adapters and platforms; the security advisory and post-mortem for CVE-2025-29927; the `with-docker` example in the repository; three error-message pages (`blocking-route`, `blocking-prerender-dynamic`, `blocking-prerender-runtime`); the HTML-limited bot list in the source at v16.5.2 | `versions-and-upgrade.md`, `rendering-and-routing/rendering-modes-and-streaming.md`, `rendering-and-routing/client-cache-and-request-time-data.md` (the 15.0 post and the message pages), `metadata-and-assets/metadata-api-and-files.md` (the bot list), `build-and-deployment/build-outputs-and-self-hosting.md`, `build-and-deployment/proxy.md`, `build-and-deployment/self-host-with-docker-standalone.md`. The release posts for 16.1 to 16.3 and 16.5 were not read |

### Not covered yet

| Area | What is missing |
|---|---|
| Pages Router | Everything; the docs here are about the App Router, and mention the Pages Router only in upgrade notes |
| Metadata and assets | `next/script` (the Scripts guide); the `robots` and `manifest` file references; `generateViewport` in detail; `generateImageMetadata`; the options of `generateSitemaps`; whether a static `metadata` object can still be streamed into `<body>` (an open conflict in `metadata-and-assets/metadata-api-and-files.md`) |
| Routing | Error handling as a topic (`error.js`, `global-error.js`, `unauthorized.js`, `forbidden.js`); redirects as a topic; the default of `dynamicParams`; `searchParams` in a layout; internationalization beyond the guide's sub-path routing (domain routing, a run of the `curl` checks in `rendering-and-routing/internationalize-routes.md` §Verify) |
| Rendering | Real `next build` output beyond the lab runs of 2026-12-16; whether an uncached `fetch` or database read outside `<Suspense>` fails the build under Cache Components (the lab ran only a `cookies()` read, which failed `next build` with exit code 1 and served `200` under `next dev` on 16.5.2: `research/nextjs/lab-gaps-2026-12-16/README.md`, run A) |
| Caching | The exact signatures of `updateTag` and `refresh`; whether `use cache: private` and `use cache: remote` are stable; a mapping from the cache names of older versions to the current ones; CDN caching |
| Server Functions and Route Handlers | Route Handlers beyond the reference tables (no worked example, no streaming or webhook handler); `useFormStatus`; rate limiting; authentication libraries, sign-up and session management |
| Build and deployment | Platform adapters and the `adapterPath` option; the `cacheHandler` method signatures; a size or time limit for `proxy.ts`; Kubernetes rolling deployments with `deploymentId` as a how-to; a custom server; OpenTelemetry; the matcher's object form and the load order of env files |
| Quality | Testing a Next.js app; debugging and the DevTools; Content Security Policy; accessibility |
| What was run | `build-and-deployment/self-host-with-docker-standalone.md` shows the output of a lab run of 2026-12-16 in its Verify section and lists the steps that were not run. `research/nextjs/lab-gaps-2026-12-16/README.md` ran, once each on 16.5.2: `cookies()` outside `<Suspense>` with Cache Components (run A), primitive UI libraries imported from a Server Component file (run D), and static versus streamed metadata for a browser, Googlebot and `facebookexternalhit` (run E). `rendering-and-routing/internationalize-routes.md` ran two probes of the guide's code outside Next.js. `data-and-caching/migrate-fetch-cache-to-use-cache.md` states the expected results from its sources; its Verify section does not show captured output |

## Lookup notes
- **One official page can feed several docs.** The docs here are organised by mechanism, not by the sidebar: the Caching page of Getting Started is cited by docs in two subtopics, and the Version 16 upgrade guide by docs in all three and by `versions-and-upgrade.md`.
- **"Topic only" is weaker than "covered".** The subject is explained here, but from a different official page, so details that appear only on the unread page are missing.
- **Two caching models in one documentation.** The sidebar has a guide named Caching (Previous Model), described as being for projects not using Cache Components ✅[^guides-nav]; the Caching page of Getting Started describes the Cache Components model, and `data-and-caching/caching-layers.md` keeps the two apart. Check `cacheComponents` in the project before following a row of stage 3 or 6.
- **Go files in the sidebar.** The File-system conventions group lists `proxy.go` and `route.go`, described there as experimental ✅[^fc-nav]; no doc here covers them.
- **Docs pages and docs source.** Many docs here cite a page's source file in the Next.js repository at tag v16.5.2 instead of the rendered page; both carry the same text for that version, and the tag keeps the citation stable when the site moves on.
- **The sidebar is versioned.** It is labelled v16.5.2 ✅[^guides-nav]; `versions-and-upgrade.md` says which line is in which support phase, so check the project's version before following a row to an API it may not have.

## Takeaways
- Read stages 1 to 4 before the data stages: what is cached and revalidated only makes sense once it is clear where and when a route renders.
- Read stage 7 before writing the first Server Function, stage 9 before running a second instance, and stage 10 before an app's pages are shared on social sites or indexed by search engines.
- When a row says "not yet", "topic only" or "named only", read the official page; do not infer behaviour from a neighbouring topic.

## Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/nextjs/rendering-and-routing-2026-12-16/cache/e0d39af8e482.txt` and `research/nextjs/rendering-and-routing-2026-12-16/cache/804c423b8258.txt`, `research/nextjs/data-and-caching-2026-12-16/cache/2f3a334d36e7.txt` and `research/nextjs/data-and-caching-2026-12-16/cache/c1c2fcf7b227.txt` — the saved text of the four nextjs.org pages whose sidebars this map follows, fetched 2026-12-16; `research/nextjs/metadata-and-assets-2026-12-16/cache/d35b575e0f78.txt`, `research/nextjs/client-cache-connection-and-i18n-2026-12-16/cache/2d9f1d7b6bb0.txt` and `research/nextjs/client-cache-connection-and-i18n-2026-12-16/cache/9452f4a7e7da.txt` — the three pages whose sidebars give the entries of Components, Configuration, CLI and Adapters, fetched 2026-12-16.
- `research/nextjs/rendering-and-routing-2026-12-16/report.md`, `research/nextjs/data-and-caching-2026-12-16/report.md`, `research/nextjs/build-and-deployment-2026-12-16/report.md` — the research runs' reports, which list what each run left out or did not cover.
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/` and `research/nextjs/metadata-and-assets-2026-12-16/` — the research runs behind the new docs of stages 4, 8 and 10; `research/nextjs/lab-gaps-2026-12-16/README.md` — the lab of 2026-12-16 named in the "Not covered yet" table.
- [Guides](https://nextjs.org/docs/app/guides) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the sidebar's label and parts, the Getting Started pages, the guide names, Glossary, Architecture and Community. [^guides-nav]
- [File-system conventions](https://nextjs.org/docs/app/api-reference/file-conventions) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the groups of the API Reference and the entries of File-system conventions. [^fc-nav]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Directives group. [^dir-nav]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Functions group. [^fn-nav]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Components group. [^comp-nav]
- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Configuration group. [^config-nav]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the whole sidebar shown expanded on an error-message page, and the entries of CLI and Adapters. [^route-msg]

## Related
- `nextjs/best-practices.md` — the practices that follow from the covered docs.
- `react/learning-path.md` — the prerequisite: React 19 itself, and the libraries around it.
- `nextjs/versions-and-upgrade.md` — which Next.js line to run, and the 15 → 16 changes.
- `react/data-fetching/client-cache-with-nextjs-app-router.md` — a client cache library next to the App Router.
- `nextjs/metadata-and-assets/` — the subtopic of stage 10: metadata, images and fonts.
- `react-hook-form/` — forms on the client.
