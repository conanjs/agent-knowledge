# Judge input: Review-round fixes, Next.js (brief items 1-6, 7 (best-practices part), 8, 9, 11, 12, 13), current text (HEAD 4a898a34)

This file holds excerpts of 9 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] The Next.js Metadata API and metadata files
Doc D1: `knowledge/nextjs/metadata-and-assets/metadata-api-and-files.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D1] How it works
…
1. **The files declare.** A segment exports either a `Metadata` object or a `generateMetadata` function that returns one; both are only supported in Server Components, and one segment cannot export both ✅[^D1-gm]. When the page can be prerendered and `generateMetadata` adds no dynamic behaviour, resolving metadata on the server lets Next.js include it in the initial HTML response ✅[^D1-gm]. When metadata does not depend on request information, the reference says it should be a static `metadata` object rather than `generateMetadata` ✅[^D1-gm].

## [D1] Edge cases
**Metadata timing depends on the response.** Prerenderable pages whose `generateMetadata` adds no dynamic behaviour include metadata in the initial HTML ✅[^D1-gm]. Otherwise, streaming can send the initial UI before metadata resolves; HTML-limited bots instead wait for metadata before the response starts, and `htmlLimitedBots: /.*/` disables streaming metadata for every user agent ✅[^D1-gm]. See How it works, steps 6–8.

## [D2] Next.js build outputs and self-hosting
Doc D2: `knowledge/nextjs/build-and-deployment/build-outputs-and-self-hosting.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]

## [D2] Summary
**TL;DR:** `next build` produces one of three things: the input of a Node.js server (`next start`), a self-contained `.next/standalone` folder with its own `server.js`, or a static `out` folder with no server; the Node.js server and a Docker container support all Next.js features, a static export only a limited set ✅[^D2-deploying][^D2-output][^D2-static-exports]. One server process handles every feature correctly ✅[^D2-platforms]. Several instances do not agree by themselves: each keeps its own cache, each build has its own Server Functions encryption key, and clients can meet two versions during a rollout, so configure shared caching for consistent cache state. All instances must use the same Server Functions encryption key; configure a deployment ID for rollout version-skew protection and disable proxy buffering when streaming ✅[^D2-self-hosting].

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| Rebuilding for each environment stage | The build IDs differ unless `generateBuildId` returns a consistent ID, for example the latest git hash ✅[^D2-build-id] | For the `deploymentId` exception, see the next row |
| `deploymentId` set, no `generateBuildId` | Next.js uses a constant build ID, and version skew is detected from the deployment ID instead ✅[^D2-build-id] | The deployment ID takes over the role of the build ID |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Node.js server (`next build`, `next start`) | Supports all Next.js features; runs on any provider that supports Node.js ✅[^D2-deploying]; output tracing selects the files needed in production instead of requiring all dependency files ✅[^D2-output] | To deploy from the traces, copy the files each `.nft.json` lists to the deployment location ✅[^D2-output] |
| Docker container with `output: 'standalone'` | Supports all features; runs on any provider that supports Docker containers, including orchestrators such as Kubernetes ✅[^D2-deploying]; no `node_modules` install in the image ✅[^D2-output] | `public` and `.next/static` must be copied or served by a CDN ✅[^D2-output]; all instances must use the same Server Functions encryption key; for consistent caching across instances, the guide says to use `'use cache: remote'` with a custom cache handler that stores data in external storage ✅[^D2-self-hosting] |

## [D3] Images and fonts in Next.js: `next/image` and `next/font`
Doc D3: `knowledge/nextjs/metadata-and-assets/images-and-fonts.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D3] Summary
**TL;DR:** The `next/image` component extends the HTML `<img>` element for automatic image optimization ✅[^D3-img]: with the default loader and optimization enabled, it points the browser at resized and re-encoded copies served from `/_next/image` (prefixed with `basePath` when configured), for sources that `next.config.js` allows; a custom `images.path` points the browser elsewhere and needs a proxy to route those requests to that server endpoint, and the `sizes` prop decides which widths the browser can pick from ✅[^D3-img]. `next/font` downloads Google fonts at build time and serves every font from your own domain, so the browser sends no requests to Google ✅[^D3-font]; a font is preloaded only on the routes related to the type of file where it is used ✅[^D3-font].

## [D3] Mental model
…
- **Image Optimization API:** the server endpoint that changes an image's quality, size or format, unless the image is `unoptimized`; the server always serves it at `/_next/image`, prefixed with `basePath` when configured; `images.path` changes the browser URL, not that server endpoint ✅[^D3-img]. Like the shop's back room.

## [D4] Migrating cached `fetch` calls and route segment config to `use cache`
Doc D4: `knowledge/nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D4] Steps
Steps 1–3 follow the guide's incremental adoption order: enable the flag, migrate segment configs, then opt out routes that are not ready ✅[^D4-migrating]. Steps 4–11 organize the remaining per-key migrations; the guide covers them in separate sections.
…
2. **Replace each route segment config.** For every export, apply its row ✅[^D4-migrating]:
…
3. **Opt out routes that are not ready.** After replacing the segment configs, opt out routes whose validation insights or errors you are not ready to fix. One option is the whole-app codemod, which adds `export const instant = false` to every `page`, `layout` and `default` that does not already declare `instant` ✅[^D4-migrating]:
…
   In a `src/` project pass `./src/app` ✅[^D4-migrating].

## [D4] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| An error on a segment right after enabling the flag | The segment still exports `dynamic`, `revalidate` or `fetchCache` ✅[^D4-migrating] | Replace the export as in step 2 ✅[^D4-migrating] |

## [D5] Next.js versions, support policy and the 15 to 16 upgrade
Doc D5: `knowledge/nextjs/versions-and-upgrade.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]

## [D5] Summary
**TL;DR:** On 2026-12-16, Next.js 16.x is the Active LTS (long-term support) line and 15.x is in Maintenance LTS, with security releases for 15 published through Jan. 31, 2027 ✅[^D5-support-policy]. Next.js 16 needs Node.js 20.9.0 and TypeScript 5.1.0 at least ✅[^D5-upgrade-16]. The upgrade from 15 has a codemod; four examples of changes to review during the upgrade are: Turbopack as the default bundler, the `middleware` → `proxy` rename with its `nodejs`-only runtime, the removal of synchronous request APIs, and the removal of `next lint` ✅[^D5-upgrade-16].

## [D6] Next.js best practices
Doc D6: `knowledge/nextjs/best-practices.md` · type: reference · status: verified · applies-to: ["Next.js 16.x App Router (docs read at v16.5.2 on 2026-12-16)", "React 19.3", "Next.js 15 to 16 upgrade", "lab observations: next 16.5.2 with react 19.3.1; one probe on Node.js 24.22.1"]

## [D6] Catalog
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
…
| XB-41 | A component must render per request but reads no request-time API (`Math.random()`, `new Date()`, a query through a synchronous database driver) | Prefer `io()` to exclude that work from the static shell; call `await connection()` before it only when rendering should wait for a real user request, in a component inside `<Suspense>`, and do not wrap `connection()` in `use cache` | cache-components | The `connection` page names these cases, says queries from synchronous drivers such as `better-sqlite3` can complete during prerendering and that calling `connection()` before them defers them until a real request, puts the nearest boundary's fallback into the static shell, and says to prefer `io()` for excluding content from the shell and `connection()` only when rendering should wait for a real user request ✅[^D6-conn]; the Cache fix does not apply to `connection()` ✅[^D6-bpd]; `rendering-and-routing/client-cache-and-request-time-data.md` §How it works 7 to 9, §Edge cases |
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| XB-8 | When `prefetch` uses its default value and Partial Prefetching is disabled, a dynamic route that users reach through `<Link>` | Give it a `loading.tsx`, so that a loading state can be prefetched and shown on the click | always | Without one, prefetching of a dynamic route is skipped and the user waits for the server, which the docs say can look as if the app is not responding; their answer is streaming with `loading.tsx` ✅[^D6-linking]; `rendering-and-routing/navigation-and-prefetching.md` §How it works 3, §Edge cases |

## [D7] Next.js Proxy (`proxy.ts`)
Doc D7: `knowledge/nextjs/build-and-deployment/proxy.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]

## [D7] Problem
A file that sees every request looks like the natural place for access control, and many apps put their only authorization check there. That check is skipped whenever the request does not pass through Proxy: a `matcher` that excludes the path also skips Server Function calls on that path, and a matcher change or a refactor that moves a Server Function to another route can silently remove Proxy coverage ✅[^D7-proxy-ref]. CVE-2025-29927 (CVE = Common Vulnerabilities and Exposures, the public catalog of security flaws) also allowed authorization checks in middleware to be bypassed in affected apps ✅[^D7-ghsa].

## [D7] How it works
…
6. **What it is for.** Common uses are modifying headers for all pages or a subset, rewriting to different pages for A/B tests or experiments, and programmatic redirects based on request properties; for simple redirects the guide says to consider the `redirects` configuration in `next.config.ts` first ✅[^D7-proxy-guide].

## [D8] Fetching data in Server Components (Next.js 16)
Doc D8: `knowledge/nextjs/data-and-caching/fetching-data-in-server-components.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D8] Problem
When data is fetched in Server Components, it is fetched and rendered on the server for each request, and with any slow data request the whole route is blocked from rendering until all the data is fetched ✅[^D8-fetching]. Writing `await` after `await` for requests that do not depend on each other makes them sequential ✅[^D8-fetching]. Deciding where to fetch shared data can also lead to unnecessary prop plumbing; How it works, step 3 explains how to share a result.

## [D9] Revalidation in Next.js 16
Doc D9: `knowledge/nextjs/data-and-caching/revalidation.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D9] Mental model
**Analogy:** a library with one popular reference book. Time-based expiry is the rule "order the new edition every year". `revalidateTag` is a sticker on the cover, "new edition ordered": within the stale-serving window, readers keep borrowing the old copy while the new edition is fetched; after that window expires, a reader waits for the new edition. `updateTag` is the librarian taking the book off the shelf at once: the next reader waits at the desk and gets the new edition. `refresh` reprints nothing; it only tells the reader standing at the desk to look at the notice board again.

## [D9] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| `revalidatePath` on a route behind a rewrite or inside a route group | With rewrites, pass the destination path, not the source shown in the address bar; with `type`, include the route group, or that page or layout is not invalidated ✅[^D9-revalidate-path] | The reference explains the rewrite rule this way: `revalidatePath` operates on the route file structure, not the URL visible to users, because cache entries are tagged by the route file that renders them. With `type`, `path` is a route file path; without `type`, it is a literal URL path ✅[^D9-revalidate-path] |

## [D9] Trade-offs
| Option | Gains | Costs |
|---|---|---|
…
| `revalidateTag(tag, 'max')` | Within the stale-serving window (one year with `'max'`, How it works step 3), subsequent reads get the stale value while a fresh fetch happens in the background ✅[^D9-server-actions][^D9-revalidate-tag] | No immediate re-render; the change shows on a later read ✅[^D9-server-actions] |

## References

### D1: `nextjs/metadata-and-assets/metadata-api-and-files.md`
- [generateMetadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata) — Vercel (Next.js docs), living. Rank 1. Backs: exports, evaluation order, merging, `parent`, memoization, streaming metadata, `htmlLimitedBots`, title and `metadataBase` rules, Cache Components. [^D1-gm]

### D2: `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`
- [Deploying](https://nextjs.org/docs/app/getting-started/deploying) — Next.js docs, 2026. Rank 1. Backs: deployment options and their feature support, adapters. [^D2-deploying]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: run-time env vars, the server cache, cache handler requirements, encryption key, version skew, reverse proxy and streaming, graceful shutdown. [^D2-self-hosting]
- [Static Exports (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/static-exports.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `output: 'export'`, the `out` folder, no server at request time. [^D2-static-exports]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, `server.js`, the two folders, env files. [^D2-output]
- [generateBuildId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/generateBuildId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: build ID, consistent IDs across containers, constant build ID with `deploymentId`. [^D2-build-id]
- [Deploying Next.js to different platforms](https://nextjs.org/docs/app/guides/deploying-to-platforms) — Next.js docs, 2026. Rank 1. Backs: one process handles every feature, behaviour without a shared cache, `cacheHandler` vs `cacheHandlers`. [^D2-platforms]

### D3: `nextjs/metadata-and-assets/images-and-fonts.md`
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: props, `srcset` generation, patterns, qualities, formats, cache, custom loaders, SVG, local IP. [^D3-img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: build-time download, instances, options, preloading, CSS variable method. [^D3-font]

### D4: `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the steps, the segment config mapping, the codemod, validation, persistence, the troubleshooting rows. [^D4-migrating]

### D5: `nextjs/versions-and-upgrade.md`
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: requirements, Turbopack, React Compiler, proxy rename, removals, image defaults, codemods. [^D5-upgrade-16]
- [Support Policy](https://nextjs.org/support-policy) — Next.js, 2026. Rank 1. Backs: canary, Active and Maintenance LTS, supported versions. [^D5-support-policy]

### D6: `nextjs/best-practices.md`
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: XB-8, XB-9. [^D6-linking]
- [connection](https://nextjs.org/docs/app/api-reference/functions/connection) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: XB-41, XB-52. [^D6-conn]
- [Next.js encountered uncached data during prerendering or a navigation](https://nextjs.org/docs/messages/blocking-prerender-dynamic) — Vercel (Next.js docs), living. Rank 1. Backs: XB-41, XB-42, XB-43. [^D6-bpd]

### D7: `nextjs/build-and-deployment/proxy.md`
- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and its exports, execution order, matcher rules, Server Functions as POST requests, the `runtime` option, `waitUntil`, the example file. [^D7-proxy-ref]
- [Proxy (Getting Started)](https://nextjs.org/docs/app/getting-started/proxy) — Next.js docs, 2026. Rank 1. Backs: what Proxy is, use cases, limitations, one file per project, the rename note. [^D7-proxy-guide]
- [Authorization Bypass in Next.js Middleware (GHSA-f82v-jwr5-mffw)](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) — Vercel / Next.js, 2025. Rank 1. Backs: CVE-2025-29927 impact, versions, severity, workaround. [^D7-ghsa]

### D8: `nextjs/data-and-caching/fetching-data-in-server-components.md`
- [Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) — Next.js docs, 2026. Rank 1. Backs: `fetch` and database access, memoization, sequential and parallel fetching, `React.cache`, preloading, streaming, the worked example. [^D8-fetching]

### D9: `nextjs/data-and-caching/revalidation.md`
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: the single-roundtrip response, choosing a cache update. [^D9-server-actions]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: stale-while-revalidate behaviour, profiles, assigning tags, client effects, the deprecated form. [^D9-revalidate-tag]
- [revalidatePath (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/revalidatePath.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: effect per call site, `type`, rewrites, route groups, relation to tags. [^D9-revalidate-path]
