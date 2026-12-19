# Patch-round judge input: excerpts of 14 typed docs of knowledge/nextjs/

Round 2 of the check of tracker item T-bda7xm. Round 1 judged a sample of the claims each doc adds beyond its deep dive; the docs were then patched. This file holds only the patched passages, so that one judge can re-check them: for each doc, the lines that were changed or that a round-1 finding named, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). The full text of each doc is in `knowledge/`; sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and the round-1 claim it replaces.

## [D1] Next.js 16 caching, revalidation and Server Function reference
Doc D1: `knowledge/nextjs/data-and-caching/caching-and-revalidation-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"] · round-1 group: `nextjs/g-data-and-caching-1`

## [D1] Catalog
…
| What | Before 15 | 15, and 16 without Cache Components | 16 with Cache Components |
|---|---|---|---|
…
| A `fetch` with no `cache` option | — | In 16 without Cache Components: fetched once during `next build` if it is reachable before any Request-time API is used; discovered after one, it runs on every request ✅[^D1-prev-model] | For a component that requires fresh data on every request: no `use cache`, and a `<Suspense>` boundary with a fallback around it ✅[^D1-caching] |
…
| Page segments in the Client Cache | The guide to 15 words the change as "no longer reused" ✅[^D1-upgrade-15] | Not reused on `<Link>` or `useRouter` navigation; still reused on browser back/forward navigation and for shared layouts; `staleTimes` opts pages back in (the guide's example sets `experimental.staleTimes` to `dynamic: 30`, `static: 180`) ✅[^D1-upgrade-15] | In 16: pages are not cached by default but are reused during browser back/forward navigation; the duration is set globally with `staleTimes`, or per route with the `stale` property of `cacheLife` (recommended), which requires `cacheComponents` ✅[^D1-glossary] ✅[^D1-cachelife] |
| Layouts and loading states in the Client Cache | — | Still cached and reused on navigation ✅[^D1-upgrade-15] | In 16: served without a server request during client-side navigation ✅[^D1-glossary] |
| Reading `cookies()`, `headers()` or `searchParams` | — | In 16 without Cache Components: opts the whole route into dynamic rendering ✅[^D1-migrating] | Outside a `<Suspense>` boundary it surfaces the blocking-prerender-runtime insight; inside one, the rest of the page prerenders as a static shell ✅[^D1-migrating] |
| Route segment config `dynamic`, `revalidate`, `fetchCache` | — | In 16 without Cache Components: available on a Page, Layout or Route Handler ✅[^D1-prev-model] | A segment that still exports one of them errors ✅[^D1-migrating] |
| Route `revalidate` default | — | In 16 without Cache Components: `false`; a heuristic caches the `fetch` requests that set `'force-cache'` or are discovered before a Request-time API is used ✅[^D1-prev-model] | Replaced by `cacheLife` inside a `use cache` scope ✅[^D1-migrating] |
…
| Pages in development | — | In 16 without Cache Components: always rendered on demand and never cached ✅[^D1-prev-model] | — |
…
All rows ✅[^D1-cachelife].
…
| Item | Rule |
|---|---|
…
| `revalidate` | After this time, the next request triggers a background refresh: the server serves the cached version immediately, if one is available, and regenerates in the background; if omitted, 15 minutes |
…
| API | Form | May be called in | Effect on cached data |
|---|---|---|---|
…
| `updateTag` | Used as `updateTag('posts')` ✅[^D1-migrating] | Not available in a Route Handler; use `revalidateTag` there ✅[^D1-migrating] ✅[^D1-revalidate-tag]. Which Server Functions may call it: the pages differ (Lookup notes) | Expires the tag, so the next request waits for fresh data instead of serving stale content ✅[^D1-migrating] |
…
| Item | Rule or value |
|---|---|
…
| APIs restricted to Server Actions | `refresh` ✅[^D1-next16]; for `updateTag` the pages differ on whether any Server Function may call it (Lookup notes) |

## [D1] Lookup notes
…
- **A tag over 256 characters is skipped with only a console warning** ✅[^D1-cache-tag]: it is never assigned to cached data, so revalidating it does nothing ✅[^D1-revalidate-tag].
…
- **Where `updateTag` may be called: ⚖️ open conflict between two Rank 1 pages; a lab run on next 16.5.2 observed five call sites (below), which is an observation, not a Rank 1 settlement.** The migration guide: only from a Server Action, and calling it elsewhere throws ✅[^D1-migrating] (Rank 1). The `cacheTag` reference: only available inside Server Functions ✅[^D1-cache-tag] (Rank 1). The two terms are not defined as the same thing (see the naming conflict in `nextjs/data-and-caching/server-functions.md`), and no page read for this doc settles which wording is exact. In the lab run (`cacheComponents: true`, `next build` and `next start`, a `'use cache'` function tagged with `cacheTag`), `updateTag` did not throw and the tagged data was refreshed, both in the page that made the call and on the next requests, when the Server Function was bound to `<form action>`, called directly from a client `onClick` handler, or called inside `startTransition` ✅[^D1-lab]. It threw in a Route Handler, with `updateTag can only be called from within a Server Action. To invalidate cache tags in Route Handlers or other contexts, use revalidateTag instead.`, and during a Server Component render, with ``Route "/render-call": `updateTag("stamp")` can't be called during render. Call it from a Server Action or Route Handler instead.``; in both cases the data was not refreshed ✅[^D1-lab]. The render-time message names Route Handlers, where the call threw. Not run: inside a `'use cache'` function, in Proxy, inside `after()`, and in `next dev`.

## [D2] Fetching data in Server Components (Next.js 16)
Doc D2: `knowledge/nextjs/data-and-caching/fetching-data-in-server-components.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"] · round-1 group: `nextjs/g-data-and-caching-1`

## [D2] How it works
…
8. **Streaming.** Breaking the page into smaller chunks and progressively sending them from the server to the client is called streaming; there are two ways to use it, a `loading.js` file that wraps a page, and a `<Suspense>` boundary that wraps a component ✅[^D2-fetching]. `loading.js` is nested inside `layout.js` and automatically wraps `page.js` and any children below in a `<Suspense>` boundary ✅[^D2-fetching]. `<Suspense>` is more granular: content outside the boundary can be shown immediately while the content inside streams in, as long as nothing outside the boundary is awaited first (the sequential case in Edge cases) ✅[^D2-fetching].

## [D2] Worked example
A trace of the Fetching Data page's own item example for the URL `/item/42`, not a recorded run ✅[^D2-fetching]. `item.tsx` exports the component and a `preload` function next to it; the page calls `preload` before a slower check:

## [D3] Revalidation in Next.js 16
Doc D3: `knowledge/nextjs/data-and-caching/revalidation.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"] · round-1 group: `nextjs/g-data-and-caching-2`

## [D3] How it works
…
4. **`updateTag(tag)`.** An API with read-your-writes semantics, called after a mutation: it expires the data and immediately refreshes it within the same request ✅[^D3-upgrade-16]. The upgrade guide calls it Server Actions-only ✅[^D3-upgrade-16], while the `cacheTag` reference says it is only available inside Server Functions ✅[^D3-cache-tag] (Edge cases). The next read, including the route re-render that ships with the action's response, waits for fresh data ✅[^D3-server-actions].

## [D3] Worked example
…
**C. The same webhook, when the old data must not be served at all.** The Route Handler calls `revalidateTag('products', { expire: 0 })`: `updateTag` is not available in a Route Handler ✅[^D3-revalidate-tag] ✅[^D3-migrating], and with `{ expire: 0 }` stale content is never served, so the next request is a blocking revalidate ✅[^D3-revalidate-tag].

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| `updateTag` in a Route Handler or webhook | It throws ✅[^D3-migrating] | Use `revalidateTag` with a cache profile there ✅[^D3-migrating]; `updateTag` is not available when the invalidation comes from a webhook or another service calling a Route Handler ✅[^D3-revalidate-tag] |
| `updateTag` in a Server Function that is not a Server Action | ⚖️ open conflict between two Rank 1 pages | Server Actions only: the migration guide ✅[^D3-migrating], the upgrade guide ✅[^D3-upgrade-16] and the Server Actions guide ✅[^D3-server-actions] (Rank 1). Only inside Server Functions: the `cacheTag` reference ✅[^D3-cache-tag] (Rank 1). The two wordings differ only where a Server Function is not a Server Action (the naming conflict in `nextjs/data-and-caching/server-functions.md`), and no Rank 1 page settles it. A lab run on next 16.5.2, recorded in `nextjs/data-and-caching/caching-and-revalidation-reference.md` (Lookup notes), saw no throw from a form, an `onClick` handler or `startTransition`: an observation, not a settlement |
…
| An action that calls none of the invalidation APIs or `refresh`, does not set or delete a cookie, and does not call `redirect` | The response carries only its return value, and the current route is not re-rendered ✅[^D3-server-actions] | It did none of the things that add a re-render to the response ✅[^D3-server-actions] |

## [D4] Migrating cached `fetch` calls and route segment config to `use cache`
Doc D4: `knowledge/nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"] · round-1 group: `nextjs/g-data-and-caching-2`

## [D4] Steps
Steps 1-2 and the block of steps 3-12 follow the order the migration guide gives for migrating by hand: enable, choose an approach, then follow validation ✅[^D4-migrating]. The order inside steps 3-11 is this doc's own; the guide covers them as separate per-key sections.
…
6. **Move every read of `cookies()`, `headers()` or `searchParams` into a component wrapped in `<Suspense>`.** The rest of the page then prerenders as a static shell and the dynamic part streams in at request time ✅[^D4-migrating]. Pass the `params` or `searchParams` promise to that component as a prop and `await` it there, not at the top of the page ✅[^D4-migrating]. Exception: in a route that uses `generateStaticParams` without Partial Prefetching, `await` `params` outside `<Suspense>` to preserve ISR (Incremental Static Regeneration) for unlisted paths ✅[^D4-migrating].

## [D5] Next.js learning path and map of the official documentation
Doc D5: `knowledge/nextjs/learning-path.md` · type: reference · status: verified · applies-to: ["Next.js 16.x App Router (nextjs.org/docs sidebar as saved on 2026-12-16, labelled v16.5.2)", "React 19.3", "Next.js 15 to 16 upgrade"] · round-1 group: `nextjs/g-best-practices-and-learning-path`

## [D5] Scope
The map follows the sidebar of nextjs.org/docs as seven saved pages show it on 2026-12-16. The sidebar is labelled "Using App Router" and v16.5.2, and has the parts Getting Started (18 pages, from Installation to Upgrading), Guides, API Reference, Glossary, Architecture (Accessibility, Fast Refresh, Next.js Compiler, Supported Browsers) and Community (Contribution Guide, Rspack) ✅[^D5-guides-nav]. The API Reference has the groups Directives, Components, File-system conventions, Functions, Configuration, CLI, Adapters, Edge Runtime and Turbopack ✅[^D5-fc-nav]. An API Reference page shows the entries of its own group only, while an error-message page such as blocking-route shows the whole sidebar expanded ✅[^D5-route-msg]. The entries of Directives, File-system conventions and Functions are copied from three API Reference pages, those of Components from the Image Component page ✅[^D5-comp-nav], those of Configuration from the `staleTimes` page ✅[^D5-config-nav], and those of CLI and Adapters from the blocking-route message page ✅[^D5-route-msg].

## [D5] Catalog
…
| Group | Entries in the sidebar | Covered here by |
|---|---|---|
…
| Components ✅[^D5-fc-nav] | `Font`, `Form Component`, `Image Component`, `Link Component`, `Script Component` ✅[^D5-comp-nav] | The `<Link>` page: `rendering-and-routing/navigation-and-prefetching.md`. The Image Component and Font Module pages: `metadata-and-assets/images-and-fonts.md`, `metadata-and-assets/metadata-images-and-fonts-reference.md`. No other component page was read |
…
| Configuration ✅[^D5-fc-nav] | `next.config.js`, with its options listed from `adapterPath` to `webVitalsAttribution`; then TypeScript and ESLint ✅[^D5-config-nav] | The option pages `output`, `reactCompiler`, `deploymentId`, `generateBuildId` and `cacheHandlers`: `build-and-deployment/build-and-config-reference.md`; `staleTimes` and `cacheComponents`: `rendering-and-routing/client-cache-and-request-time-data.md`. Topic only: the `images` keys (from the Image Component page) in `metadata-and-assets/metadata-images-and-fonts-reference.md`, and `htmlLimitedBots` (from the `generateMetadata` page) in `metadata-and-assets/metadata-api-and-files.md`. Options the docs here use without having read their reference page: `partialPrefetching`, `cacheHandler`, `cacheMaxMemorySize`, `cacheLife` profiles, `turbopack`, `experimental.serverActions` |
| CLI ✅[^D5-fc-nav] | `create-next-app`, `next CLI` ✅[^D5-route-msg] | No page read. The flags `--webpack` and `--turbopack` and the `next typegen` command come from the upgrade guide: `build-and-deployment/build-and-config-reference.md`, `rendering-and-routing/rendering-modes-and-streaming.md` |
| Adapters, Edge Runtime, Turbopack ✅[^D5-fc-nav] | Adapters has 13 entries under it, from Configuration and Creating an Adapter to Supported Providers; Edge Runtime and Turbopack have none ✅[^D5-route-msg] | Adapters: topic only, one Trade-offs row in `build-and-deployment/build-outputs-and-self-hosting.md`. Edge Runtime: not yet, beyond the fact that `proxy` cannot use it. Turbopack: topic only, its flags and config key in `build-and-deployment/build-and-config-reference.md` |

## [D6] Next.js best practices
Doc D6: `knowledge/nextjs/best-practices.md` · type: reference · status: verified · applies-to: ["Next.js 16.x App Router (docs read at v16.5.2 on 2026-12-16)", "React 19.3", "Next.js 15 to 16 upgrade", "lab observations: next 16.5.2 with react 19.3.1; one probe on Node.js 24.22.1"] · round-1 group: `nextjs/g-best-practices-and-learning-path`

## [D6] Scope
Practices `XB-1` to `XB-52` in ten groups, for the versions in `applies-to`. Every practice is stated by a Rank 1 to 4 source (official documentation, the Next.js repository at tag v16.5.2, a security advisory, or a vendor's engineering write-up) that a doc under `knowledge/nextjs/` cites; paths in the Evidence column are relative to that folder. Two rows also report a single run, `XB-42` and `XB-48` the lab of 2026-12-16, and `XB-44` points to a probe of the research run kept in Lookup notes; each run is labelled as an observation on the versions it ran, adds to its row and backs none on its own. Practices that only a community source (Rank 6) states are in Lookup notes, labelled as reports. Abbreviations: RSC = React Server Components; LTS = long-term support; CDN = content delivery network; ISR = Incremental Static Regeneration; CI = continuous integration; ORM = object-relational mapper.

## [D6] Catalog
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
…
| XB-44 | Locale prefixes in URLs (`/nl/products`) | Put every special file under `app/[lang]` and read the locale from `params` or `next/root-params`, not from built-in i18n routing, which the app directory no longer needs; use one locale list for `proxy.js`, the dictionary keys and `generateStaticParams`; the guide's `hasLocale` tests with `in`, which accepted inherited names such as `toString` in one probe (Lookup notes), so test a locale against own keys only, which is what `Object.hasOwn` checks (`javascript/prototypes/prototypal-inheritance.md` §How it works 3) | always | The Internationalization guide routes through a `[lang]` segment and a Proxy redirect, and its snippets use three different locale lists, so a locale that Proxy accepts can fail `hasLocale` and render the not-found UI ✅[^D6-i18n]; the App Router migration guide says built-in i18n is no longer necessary in the app directory ✅[^D6-arm]; `rendering-and-routing/internationalize-routes.md` §Steps 3 to 8, §Troubleshooting. The matcher that keeps static files out of the redirect is `XB-29` |

## [D6] Lookup notes
…
- **Single runs, not rules.** The lab behind `XB-42` and `XB-48` (`research/nextjs/lab-gaps-2026-12-16/README.md`, runs A and E, Next.js 16.5.2 with React 19.3.1, `next start` for run E) does not close the open conflicts the docs record on the same subjects: whether a runtime read outside `<Suspense>` is an error or an insight (`rendering-and-routing/client-cache-and-request-time-data.md` §Edge cases), and whether static metadata can be streamed (`metadata-and-assets/metadata-api-and-files.md` §Edge cases). The probe behind `XB-44`, run once on Node.js 24.22.1: the guide's `hasLocale` returned `true` for `toString` and `constructor`, and `Object.hasOwn` returned `false` for `toString`, an observation on that runtime ✅[^probe-02].

## [D7] Rendering modes and streaming in Next.js 16
Doc D7: `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"] · round-1 group: `nextjs/g-rendering-and-routing`

## [D7] How it works
…
2. **Which reads need a request.** The glossary lists the Request-time APIs as `cookies()`, `headers()`, `searchParams` and `draftMode()` ✅[^D7-gloss]. The Caching page lists the *runtime APIs* as `cookies`, `headers`, `searchParams` and `params`, and adds that `generateStaticParams` can prerender specific `params` values at build time ✅[^D7-caching]. The two lists differ (`draftMode()` in one, `params` in the other), and both pages introduce theirs with "These include" ✅[^D7-gloss] ✅[^D7-caching]; `nextjs/data-and-caching/caching-layers.md` compares them in its pitfalls section.

## [D8] Navigation and prefetching in the Next.js App Router
Doc D8: `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"] · round-1 group: `nextjs/g-rendering-and-routing`

## [D8] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| `prefetch="navigation"` with Partial Prefetching enabled, on content that reads request data such as cookies | Each of these prefetches is a server render for one user and one link ✅[^D8-link] | The deferred content is rendered at prefetch time; without Partial Prefetching, `"navigation"` behaves like `true` ✅[^D8-link] |

## [D9] Client Cache stale times and request-time data in Next.js 16
Doc D9: `knowledge/nextjs/rendering-and-routing/client-cache-and-request-time-data.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"] · round-1 group: `nextjs/g-client-cache-connection-and-i18n`

## [D9] Worked example
…
A second walk-through from the docs (not run here), for the Client Cache, on a dynamic page without Cache Components, reached through `<Link>` navigations that do not fully prefetch it (no `prefetch={true}`):
…
| Setting | Navigating back to the page with `<Link>` | Browser back button |
|---|---|---|
…
| `experimental.staleTimes: { dynamic: 30 }` | The Client Cache behaviour from before Next.js 15 comes back ✅[^D9-n15]: the page segment is cached for a period of 30 seconds ✅[^D9-st] | Unchanged ✅[^D9-st] |

## [D9] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| A `cookies()`, `headers()` or `searchParams` read outside `<Suspense>`, error or insight? ⚖️ open conflict between two Rank 1 sources; the lab run (last column) is an observation on next 16.5.2, not a Rank 1 settlement | Migrating to Cache Components (Rank 1) calls it the `blocking-prerender-runtime` insight ✅[^D9-mig], and says insights do not show in the HTTP response: the route still returns `200` with rendered HTML in development, and the insight appears only in the dev overlay, the dev-server log or the MCP (Model Context Protocol) `get_errors` tool ✅[^D9-mig]. The message pages (Rank 1) call it an error: the blocking-route page lists `cookies()` and `headers()` among its triggers and, for an error that only appears during `next build` (for example in CI, continuous integration), points to `next build --debug-prerender` ✅[^D9-br]; the runtime-data page says the error is part of the Instant Navigations feature introduced in Next.js 16.3 ✅[^D9-bpr] | In the lab run (next 16.5.2 with Turbopack, react 19.3.1, `cacheComponents: true`), an async component that awaited `cookies()` with no `<Suspense>` in the page or the layout made `next build` exit with code 1, after `Route "/cookies-page": Next.js encountered uncached or runtime data during prerendering.` and `Export encountered an error on /cookies-page/page` ✅[^D9-lab]. Under `next dev` the same page answered HTTP 200 with the rendered value, and the dev server logged `Error: Route "/cookies-page": Next.js encountered runtime data during prerendering.` with a code frame pointing at `await cookies()` ✅[^D9-lab]. With the reader wrapped in `<Suspense>`, the build exited with code 0 and listed the route as `◐ (Partial Prerender)` ✅[^D9-lab]. On these versions, then, the page was served with a logged error in development and the build failed. Not run: `headers()` and `searchParams` reads (the dev message names them, with `cookies()` and `params`, as the same runtime data ✅[^D9-lab]), the dev overlay and the MCP `get_errors` tool |

## [D10] Internationalizing App Router routes with a `[lang]` segment
Doc D10: `knowledge/nextjs/rendering-and-routing/internationalize-routes.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"] · round-1 group: `nextjs/g-client-cache-connection-and-i18n`

## [D10] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
…
| A locale that Proxy accepts renders the not-found UI | The guide's snippets use three locale lists ✅[^D10-i18n]; a locale code that is not a dictionary key fails `hasLocale` (on Node.js 24.22.1 the probe returned `false` for `de`; inherited names such as `toString` still pass, row above) ✅[^probe-02], and the page then calls `notFound()` ✅[^D10-i18n] | Use the same list in `proxy.js`, the dictionary keys and `generateStaticParams` |

## [D11] Next.js metadata, image and font options
Doc D11: `knowledge/nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"] · round-1 group: `nextjs/g-metadata-and-assets`

## [D11] Scope
…
- **Static file versus generated file**: a metadata file can be a plain asset (`icon.png`) or a `.js`, `.ts` or `.tsx` route whose default export produces it (`icon.tsx`) ✅[^D11-meta-files][^D11-og][^D11-icons], like a printed sign versus a sign printed on demand.

## [D11] Catalog
…
| File | Default export returns | Optional config exports | Built when |
|---|---|---|---|
| `icon`, `apple-icon` | `Blob`, `ArrayBuffer`, `TypedArray`, `DataView`, `ReadableStream` or `Response` ✅[^D11-icons] | `size` (`{ width, height }`), `contentType` (an image MIME type) ✅[^D11-icons] | By default at build time and cached, unless it uses request-time APIs or uncached data ✅[^D11-icons] |
| `opengraph-image`, `twitter-image` | A `Response` ✅[^D11-og] | `alt`, `size`, `contentType` ✅[^D11-og] | By default at build time and cached, unless it uses request-time APIs or uncached data ✅[^D11-og] |

## [D12] The Next.js Metadata API and metadata files
Doc D12: `knowledge/nextjs/metadata-and-assets/metadata-api-and-files.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"] · round-1 group: `nextjs/g-metadata-and-assets`

## [D12] How it works
…
9. **Metadata files become assets and tags.** Each file convention can be a static file (for example `opengraph-image.jpg`) or a code variant that generates it (for example `opengraph-image.js`); Next.js serves the file, with hashes in production for caching, and updates the head elements with its URL, type and size ✅[^D12-meta-files]. Special Route Handlers such as `sitemap.ts`, `opengraph-image.tsx` and `icon.tsx`, like the other metadata files, are cached by default ✅[^D12-meta-files], and generated OG images are, by default, generated at build time and cached unless they use request-time APIs, uncached data or a dynamic config option ✅[^D12-og].

## [D13] Images and fonts in Next.js: `next/image` and `next/font`
Doc D13: `knowledge/nextjs/metadata-and-assets/images-and-fonts.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"] · round-1 group: `nextjs/g-metadata-and-assets`

## [D13] Summary
**TL;DR:** The `next/image` component extends the HTML `<img>` element for automatic image optimization ✅[^D13-img]: it points the browser at resized and re-encoded copies served from `/_next/image`, only for sources that `next.config.js` allows, and the `sizes` prop decides which widths the browser can pick from ✅[^D13-img]. `next/font` downloads Google fonts at build time and serves every font from your own domain, so the browser sends no requests to Google ✅[^D13-font]; a font is preloaded only on the routes related to the type of file where it is used ✅[^D13-font].

## [D13] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| A font loaded in one page | Preloaded only on that page's route ✅[^D13-font] | Preloading follows the type of file where the font is used: page, layout or root layout ✅[^D13-font]; a font exported from a font definitions file and imported where needed is preloaded only where it is rendered ✅[^D13-font] |

## [D14] Self-hosting Next.js in a container with the standalone output
Doc D14: `knowledge/nextjs/build-and-deployment/self-host-with-docker-standalone.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, Docker 29.9.2, node:24.13.0-slim (Node.js 24.13.0), Windows 11 host with Node.js 24.22.1, headless Edge (Chromium 159)"] · round-1 group: `nextjs/g-build-and-deployment`

## [D14] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
…
| Issues with some npm packages after switching the base image to Alpine | Alpine uses musl libc, the slim image glibc; the README chose slim for compatibility and lists when to consider Alpine instead: image size is critical, the npm packages need no native binaries that depend on glibc, all dependencies were tested with musl libc, or the deployment is security-focused ✅[^D14-docker-readme] | Stay on the `slim` tag, or test all dependencies on Alpine first ✅[^D14-docker-readme] |

## References

### D1: `nextjs/data-and-caching/caching-and-revalidation-reference.md`
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 4; raw output in `out/4-build-cache-app.txt`, `out/4-update-tag-run.txt` and the server log `out/4-next-start-log.txt`; the lines of next's `revalidate.js` that throw are in `out/source-excerpts.txt`): next 16.5.2 (Turbopack) with `cacheComponents: true`, react and react-dom 19.3.1, `next build` and `next start`, clicks in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. It called `updateTag` from a form action, a direct client call, a call inside `startTransition`, a Route Handler and a Server Component render, and compared the tagged stamp before and after. `next dev` and the other call sites were not run. Backs: Lookup notes (where `updateTag` may be called). [^D1-lab]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: the two models, defaults with Cache Components. [^D1-caching]
- [Caching and Revalidating (Previous Model)](https://nextjs.org/docs/app/guides/caching) — Next.js docs, 2026. Rank 1. Backs: previous-model defaults, segment config, `unstable_cache` tags. [^D1-prev-model]
- [Next.js Glossary](https://nextjs.org/docs/app/glossary) — Next.js docs, 2026. Rank 1. Backs: Client Cache duration and invalidation. [^D1-glossary]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: signature, profiles, call sites, tag rules. [^D1-revalidate-tag]
- [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) — Next.js docs, 2026. Rank 1. Backs: 128 tags per call, 256 characters, idempotent and multiple tags, the `updateTag` call-site wording. [^D1-cache-tag]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: preset profiles, properties and rules, prerender thresholds, nesting, Client Cache effects. [^D1-cachelife]
- [How to upgrade to version 15 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-15.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the 15 changes of defaults. [^D1-upgrade-15]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: defaults with Cache Components, `updateTag`, Route Handler and runtime rules, persistence. [^D1-migrating]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: `refresh()`. [^D1-next16]

### D2: `nextjs/data-and-caching/fetching-data-in-server-components.md`
- [Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) — Next.js docs, 2026. Rank 1. Backs: `fetch` and database access, memoization, sequential and parallel fetching, `React.cache`, preloading, streaming, the worked example. [^D2-fetching]

### D3: `nextjs/data-and-caching/revalidation.md`
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: the single-roundtrip response, choosing a cache update. [^D3-server-actions]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: stale-while-revalidate behaviour, profiles, assigning tags, client effects, the deprecated form. [^D3-revalidate-tag]
- [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) — Next.js docs, 2026. Rank 1. Backs: when to use `updateTag` or `revalidateTag`. [^D3-cache-tag]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the required profile argument, `updateTag` semantics, when to use which. [^D3-upgrade-16]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `updateTag` call site, the webhook example. [^D3-migrating]

### D4: `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the steps, the segment config mapping, the codemod, validation, persistence, the troubleshooting rows. [^D4-migrating]

### D5: `nextjs/learning-path.md`
- [Guides](https://nextjs.org/docs/app/guides) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the sidebar's label and parts, the Getting Started pages, the guide names, Glossary, Architecture and Community. [^D5-guides-nav]
- [File-system conventions](https://nextjs.org/docs/app/api-reference/file-conventions) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the groups of the API Reference and the entries of File-system conventions. [^D5-fc-nav]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Components group. [^D5-comp-nav]
- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the entries of the Configuration group. [^D5-config-nav]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: the whole sidebar shown expanded on an error-message page, and the entries of CLI and Adapters. [^D5-route-msg]

### D6: `nextjs/best-practices.md`
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-02.js` — a probe of the research run of 2026-12-16, run once on Node.js 24.22.1 (`node:24.22.1-alpine`); prints the guide's `hasLocale` for five names and `Object.hasOwn` for `toString`. Backs: XB-44 (the `in` check). [^probe-02]
- [Internationalization](https://nextjs.org/docs/app/guides/internationalization) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: XB-44. [^D6-i18n]
- [How to migrate from Pages to the App Router](https://nextjs.org/docs/app/guides/migrating/app-router-migration) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: XB-44 (built-in i18n not needed). [^D6-arm]

### D7: `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: prerendering, dynamic rendering, Request-time APIs, static shell, streaming, Suspense boundary. [^D7-gloss]
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: Cache Components, the static shell, runtime APIs, the validation insight, the blog and layout examples, bots, the config switches. [^D7-caching]

### D8: `nextjs/rendering-and-routing/navigation-and-prefetching.md`
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: when prefetching happens, the `prefetch` values, production only. [^D8-link]

### D9: `nextjs/rendering-and-routing/client-cache-and-request-time-data.md`
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run A; raw output in `out/A1-build-no-suspense.txt`, `out/A2-dev-curl.txt`, `out/A2-next-dev-log.txt`, `out/A2-next-dev-stderr.txt` and `out/A3-build-with-suspense.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11, a tiny app with `cacheComponents: true`, `next build`, `next dev` and curl. It showed the build exit code and messages for `await cookies()` without `<Suspense>`, the HTTP status and log of the same page under `next dev`, and the passing build with `<Suspense>`. The `[cache]` and `[block]` fixes, `headers()`, `searchParams` and `next start` were not run. Backs: Edge cases (runtime data outside `<Suspense>`). [^D9-lab]
- [staleTimes](https://nextjs.org/docs/app/api-reference/config/next-config-js/staleTimes) — Vercel (Next.js docs), 2026. Rank 1. Backs: `staleTimes` keys, defaults, history, experimental status. [^D9-st]
- [Migrating to Cache Components (docs source at v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel, 2026. Rank 1. Backs: validation, `force-dynamic`, `unstable_noStore`, segment configs, insights, `instant = false`. [^D9-mig]
- [Uncached data was accessed outside of `<Suspense>`](https://nextjs.org/docs/messages/blocking-route) — Vercel (Next.js docs), 2026. Rank 1. Backs: what Cache Components expects, triggers, `cacheLife('seconds')` reuse, `--debug-prerender`. [^D9-br]
- [Next.js encountered runtime data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-runtime) — Vercel (Next.js docs), 2026. Rank 1. Backs: runtime versus uncached data, runtime-data fixes, short-cache thresholds. [^D9-bpr]
- [Next.js 15](https://nextjs.org/blog/next-15) — Vercel (Next.js blog), 2024. Rank 1. Backs: the 15.0 change of Page segments' stale time to 0, the `dynamic: 30` opt-in, back/forward and `loading.js` behaviour. [^D9-n15]

### D10: `nextjs/rendering-and-routing/internationalize-routes.md`
- [Internationalization](https://nextjs.org/docs/app/guides/internationalization) — Vercel (Next.js docs), 2026. Rank 1. Backs: locale detection, Proxy redirect, `[lang]` routing, dictionaries, `next/root-params`, static params. [^D10-i18n]
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-02.js` — verify probe of the same run, run once on Node.js 24.22.1 (`node:24.22.1-alpine`); prints the guide's `hasLocale` for five names and `Object.hasOwn` for `toString`. [^probe-02]

### D11: `nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md`
- [Metadata Files API Reference](https://nextjs.org/docs/app/api-reference/file-conventions/metadata) — Vercel (Next.js docs), living. Rank 1. Backs: static and generated files, `sitemap.xml`. [^D11-meta-files]
- [opengraph-image and twitter-image (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: OG and Twitter file types, limits, exports, catch-all rule. [^D11-og]
- [favicon, icon, and apple-icon (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: icon file types, locations, generated icons. [^D11-icons]

### D12: `nextjs/metadata-and-assets/metadata-api-and-files.md`
- [Metadata Files API Reference](https://nextjs.org/docs/app/api-reference/file-conventions/metadata) — Vercel (Next.js docs), living. Rank 1. Backs: static and generated files, how files are served and cached. [^D12-meta-files]
- [opengraph-image and twitter-image (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: image precedence, size limits, catch-all rule, generated image output. [^D12-og]

### D13: `nextjs/metadata-and-assets/images-and-fonts.md`
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: props, `srcset` generation, patterns, qualities, formats, cache, custom loaders, SVG, local IP. [^D13-img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: build-time download, instances, options, preloading, CSS variable method. [^D13-font]

### D14: `nextjs/build-and-deployment/self-host-with-docker-standalone.md`
- [with-docker README (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/README.md) — Vercel / Next.js, 2026. Rank 1. Backs: setup steps, build and run commands, env handling, writable `.next`, base image, Node.js prerequisite. [^D14-docker-readme]
