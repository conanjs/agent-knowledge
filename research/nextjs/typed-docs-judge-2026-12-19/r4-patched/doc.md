# Patch-round judge input: excerpts of 13 typed docs of knowledge/nextjs/

Round 4 of the check of tracker item T-bda7xm. Round 1 judged a sample of the claims each doc adds beyond its deep dive; the docs were then patched. This file holds only the patched passages, so that one judge can re-check them: for each doc, the lines that were changed or that a round-1 finding named, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). The full text of each doc is in `knowledge/`; sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and the round-1 claim it replaces.

## [D1] Next.js best practices
Doc D1: `knowledge/nextjs/best-practices.md` · type: reference · status: verified · applies-to: ["Next.js 16.x App Router (docs read at v16.5.2 on 2026-12-16)", "React 19.3", "Next.js 15 to 16 upgrade", "lab observations: next 16.5.2 with react 19.3.1; one probe on Node.js 24.22.1"] · round-1 group: `per-doc-round-3`

## [D1] Catalog
…
| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| XB-8 | With default prefetching and Partial Prefetching disabled, a dynamic route that users reach through `<Link>` | Give it a `loading.tsx`, so that a loading state can be prefetched and shown on the click | always | Without one, prefetching of a dynamic route is skipped and the user waits for the server, which the docs say can look as if the app is not responding; their answer is streaming with `loading.tsx` ✅[^D1-linking]; `rendering-and-routing/navigation-and-prefetching.md` §How it works 3, §Edge cases |

## [D2] Next.js build outputs and self-hosting
Doc D2: `knowledge/nextjs/build-and-deployment/build-outputs-and-self-hosting.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"] · round-1 group: `per-doc-round-3`

## [D2] Summary
**TL;DR:** `next build` produces one of three things: the input of a Node.js server (`next start`), a self-contained `.next/standalone` folder with its own `server.js`, or a static `out` folder with no server; the Node.js server and a Docker container support all Next.js features, a static export only a limited set ✅[^D2-deploying][^D2-output][^D2-static-exports]. One server process handles every feature correctly ✅[^D2-platforms]. Several instances do not agree by themselves: each keeps its own cache, each build has its own Server Functions encryption key, and clients can meet two versions during a rollout, so configure shared caching for consistent cache state, coordinate the encryption key and deployment ID across a rollout, and disable proxy buffering when streaming ✅[^D2-self-hosting].

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| Rebuilding for each environment stage | The build IDs differ unless `generateBuildId` returns a consistent ID, for example the latest git hash ✅[^D2-build-id] | The ID is generated per `next build`, unless `deploymentId` provides a constant value ✅[^D2-build-id] |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Node.js server (`next build`, `next start`) | Supports all Next.js features; runs on any provider that supports Node.js ✅[^D2-deploying] | Output tracing selects the files needed in production instead of requiring all dependency files ✅[^D2-output] |
| Docker container with `output: 'standalone'` | Supports all features; runs on any provider that supports Docker containers, including orchestrators such as Kubernetes ✅[^D2-deploying]; no `node_modules` install in the image ✅[^D2-output] | `public` and `.next/static` must be copied or served by a CDN ✅[^D2-output]; several containers can use the shared settings here to coordinate cache state and rollouts ✅[^D2-self-hosting] |

## [D3] Caching layers in Next.js 16
Doc D3: `knowledge/nextjs/data-and-caching/caching-layers.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11"] · round-1 group: `per-doc-round-3`

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
…
| `use cache: private` | Request data can be read directly, and the result can join a prefetch ✅[^D3-caching] | Results live only in the browser ✅[^D3-caching]; the docs suggest it very rarely, for compliance requirements or code that cannot be refactored to pass runtime data as arguments ✅[^D3-use-cache] |

## [D4] Client Cache stale times and request-time data in Next.js 16
Doc D4: `knowledge/nextjs/rendering-and-routing/client-cache-and-request-time-data.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"] · round-1 group: `per-doc-round-3`

## [D4] How it works
…
7. **`connection()`.** Its type is `function connection(): Promise<void>`; it takes no parameters and its promise is not meant to be consumed ✅[^D4-conn]. It is for a component that uses no Request-time APIs such as `cookies` or `headers` but still needs different output per request, such as `Math.random()` or `new Date()` ✅[^D4-conn]. Queries from synchronous database drivers such as `better-sqlite3` can complete during prerendering; calling `connection()` before them defers them until a real request ✅[^D4-conn].

## [D5] Fetching data in Server Components (Next.js 16)
Doc D5: `knowledge/nextjs/data-and-caching/fetching-data-in-server-components.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"] · round-1 group: `per-doc-round-3`

## [D5] Problem
When data is fetched in Server Components, it is fetched and rendered on the server for each request, and with any slow data request the whole route is blocked from rendering until all the data is fetched ✅[^D5-fetching]. Two habits make this worse: writing `await` after `await` for requests that do not depend on each other, which makes them sequential ✅[^D5-fetching], and passing one fetched object down through props because fetching it again "would cost a second request", which automatic memoization makes unnecessary for identical `fetch` requests in the React component tree; non-`fetch` reads need `React.cache` ✅[^D5-fetching].

## [D6] Images and fonts in Next.js: `next/image` and `next/font`
Doc D6: `knowledge/nextjs/metadata-and-assets/images-and-fonts.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"] · round-1 group: `per-doc-round-3`

## [D6] Summary
**TL;DR:** The `next/image` component extends the HTML `<img>` element for automatic image optimization ✅[^D6-img]: with the default loader and optimization enabled, it points the browser at resized and re-encoded copies served from `/_next/image` (prefixed with `basePath` when configured), for sources that `next.config.js` allows, and the `sizes` prop decides which widths the browser can pick from ✅[^D6-img]. `next/font` downloads Google fonts at build time and serves every font from your own domain, so the browser sends no requests to Google ✅[^D6-font]; a font is preloaded only on the routes related to the type of file where it is used ✅[^D6-font].

## [D6] Mental model
…
- **Image Optimization API:** the server endpoint that changes an image's quality, size or format, unless the image is `unoptimized`; the default endpoint is `/_next/image`, prefixed with `basePath` when configured ✅[^D6-img]. Like the shop's back room.

## [D7] Migrating cached `fetch` calls and route segment config to `use cache`
Doc D7: `knowledge/nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"] · round-1 group: `per-doc-round-3`

## [D7] Steps
…
2. **Choose all at once or incremental.** After enabling the flag and migrating segment configs, opt out routes that are not ready. One option is the whole-app codemod, which adds `export const instant = false` to every `page`, `layout` and `default` that does not already declare `instant` ✅[^D7-migrating]:

## [D8] Navigation and prefetching in the Next.js App Router
Doc D8: `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3"] · round-1 group: `per-doc-round-3`

## [D8] How it works
…
3. **How much is prefetched, by default, without Partial Prefetching.** For a static route, the full route is prefetched; for a dynamic route, prefetching is skipped, or the route is partially prefetched if a `loading.tsx` is present, in which case shared layouts and loading skeletons can be requested ahead of time ✅[^D8-linking]. By skipping or partially prefetching dynamic routes, Next.js avoids unnecessary work on the server for routes the users may never visit ✅[^D8-linking].
…
7. **The click.** Instead of reloading the page, Next.js updates the content by keeping any shared layouts and UI (user interface), and replacing the current page with the prefetched loading state or a new page if available ✅[^D8-linking]. `Link` preserves the scroll position when the Page is visible; otherwise it scrolls to the first Page element, unless `scroll={false}` disables that behavior ✅[^D8-link].

## [D8] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| Content behind a sticky or fixed header after navigation | Fix it with the CSS property `scroll-padding-top` ✅[^D8-linking] | `Link` keeps the scroll position when the Page is visible; otherwise it scrolls to the first Page element, unless `scroll={false}` disables that behavior ✅[^D8-link] |

## [D8] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default prefetch | Static routes arrive in full; dynamic routes with a loading state navigate immediately ✅[^D8-linking] | With default prefetching and Partial Prefetching disabled, dynamic routes without a loading state are not prefetched ✅[^D8-linking] |
| `prefetch={true}` with Partial Prefetching | URL-dependent cached content can be ready before the click once its prefetch completes ✅[^D8-caching] | A server invocation per prefetchable link ✅[^D8-caching] |

## [D9] Next.js Proxy (`proxy.ts`)
Doc D9: `knowledge/nextjs/build-and-deployment/proxy.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"] · round-1 group: `per-doc-round-3`

## [D9] Problem
A file that sees every request looks like the natural place for access control, and many apps put their only authorization check there. That check is skipped whenever the request does not pass through Proxy: a `matcher` that excludes the path also skips Server Function calls on that path, and a matcher change or a refactor that moves a Server Function to another route can silently remove Proxy coverage ✅[^D9-proxy-ref]. Authorization checks could also be bypassed in affected apps in CVE-2025-29927 (CVE = Common Vulnerabilities and Exposures, the public catalog of security flaws), where authorization checks could be bypassed when they occurred in middleware ✅[^D9-ghsa].

## [D9] How it works
…
6. **What it is for.** Common uses are modifying headers for all pages or a subset, rewriting to different pages for A/B tests or experiments, and programmatic redirects based on request properties; for simple redirects the guide says to consider the `redirects` configuration in `next.config.ts` ✅[^D9-proxy-guide].

## [D9] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Optimistic check in Proxy (read the session cookie, redirect) | Runs on every route, so it centralizes redirect logic and pre-filters unauthorized users; the way to protect static routes ✅[^D9-auth] | The guide recommends avoiding database checks for performance; not sufficient alone ✅[^D9-auth] |

## [D10] Revalidation in Next.js 16
Doc D10: `knowledge/nextjs/data-and-caching/revalidation.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"] · round-1 group: `per-doc-round-3`

## [D10] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| `revalidatePath` on a route behind a rewrite or inside a route group | With rewrites, pass the destination path, not the source shown in the address bar; with `type`, include the route group, or that page or layout is not invalidated ✅[^D10-revalidate-path] | With the `type` argument, the path identifies route file structure; without it, the path is a literal destination URL ✅[^D10-revalidate-path] |

## [D10] Trade-offs
| Option | Gains | Costs |
|---|---|---|
…
| `revalidateTag(tag, 'max')` | Within the stale-serving window, subsequent reads get the stale value while a fresh fetch happens in the background ✅[^D10-server-actions] | No immediate re-render; the change shows on a later read ✅[^D10-server-actions] |

## [D11] Self-hosting Next.js in a container with the standalone output
Doc D11: `knowledge/nextjs/build-and-deployment/self-host-with-docker-standalone.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, Docker 29.9.2, node:24.13.0-slim (Node.js 24.13.0), Windows 11 host with Node.js 24.22.1, headless Edge (Chromium 159)"] · round-1 group: `per-doc-round-3`

## [D11] Goal & prerequisites
…
**Terms.** The *standalone output* is like a packed suitcase: the build puts only what the trip needs into one folder, `.next/standalone`, instead of shipping the whole wardrobe (`node_modules`); the folder can be deployed without installing `node_modules` ✅[^D11-output]. A *multi-stage build* is a Dockerfile with several `FROM` stages, where a later stage copies files out of an earlier one; the example has three, `dependencies`, `builder` and `runner` ✅[^D11-docker-readme][^D11-docker-file].

## [D11] Verify
…
- Counter-check: build a second image from the same Dockerfile without the two `COPY` lines for `public` and `.next/static`. Expected: the files they carry are unavailable from this output ✅[^D11-output]. Observed: `/` still returned 200; `/lab.txt` returned 404 with the HTML not-found page; the same two chunk URLs returned 404 with `text/plain`; the container log had no line about it ✅[^D11-lab].

## [D12] Next.js versions, support policy and the 15 to 16 upgrade
Doc D12: `knowledge/nextjs/versions-and-upgrade.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"] · round-1 group: `per-doc-round-3`

## [D12] Summary
**TL;DR:** On 2026-12-16, Next.js 16.x is the Active LTS (long-term support) line and 15.x is in Maintenance LTS, with security releases for 15 published through Jan. 31, 2027 ✅[^D12-support-policy]. Next.js 16 needs Node.js 20.9.0 and TypeScript 5.1.0 at least ✅[^D12-upgrade-16]. The upgrade from 15 has a codemod; four changes require review during the upgrade: Turbopack as the default bundler, the `middleware` → `proxy` rename with its `nodejs`-only runtime, the removal of synchronous request APIs, and the removal of `next lint` ✅[^D12-upgrade-16].

## [D13] The Next.js Metadata API and metadata files
Doc D13: `knowledge/nextjs/metadata-and-assets/metadata-api-and-files.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"] · round-1 group: `per-doc-round-3`

## [D13] How it works
…
1. **The files declare.** A segment exports either a `Metadata` object or a `generateMetadata` function that returns one; both are only supported in Server Components, and one segment cannot export both ✅[^D13-gm]. For streaming metadata timing, see the open conflict in Edge cases. When metadata does not depend on request information, the reference says it should be a static `metadata` object rather than `generateMetadata` ✅[^D13-gm].

## [D13] Edge cases
⚖️ open conflict — The same Rank 1 `generateMetadata` reference says metadata must resolve before the page component renders ✅[^D13-gm], but its Streaming metadata section allows initial UI without waiting for `generateMetadata` to complete ✅[^D13-gm]. These saved passages do not reconcile that unconditional explanation; use the streaming section’s stated conditions rather than assuming every page waits.

## References

### D1: `nextjs/best-practices.md`
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs, v16.5.2), living. Rank 1. Backs: XB-8, XB-9. [^D1-linking]

### D2: `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`
- [Deploying](https://nextjs.org/docs/app/getting-started/deploying) — Next.js docs, 2026. Rank 1. Backs: deployment options and their feature support, adapters. [^D2-deploying]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: run-time env vars, the server cache, cache handler requirements, encryption key, version skew, reverse proxy and streaming, graceful shutdown. [^D2-self-hosting]
- [Static Exports (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/static-exports.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `output: 'export'`, the `out` folder, no server at request time. [^D2-static-exports]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, `server.js`, the two folders, env files. [^D2-output]
- [generateBuildId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/generateBuildId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: build ID, consistent IDs across containers, constant build ID with `deploymentId`. [^D2-build-id]
- [Deploying Next.js to different platforms](https://nextjs.org/docs/app/guides/deploying-to-platforms) — Next.js docs, 2026. Rank 1. Backs: one process handles every feature, behaviour without a shared cache, `cacheHandler` vs `cacheHandlers`. [^D2-platforms]

### D3: `nextjs/data-and-caching/caching-layers.md`
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: the two models, cache keys, storage, the static shell, deploy scope, bots, the worked example. [^D3-caching]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: what `use cache` is, cache output, runtime behaviour per environment, request data, `React.cache` isolation, Draft Mode. [^D3-use-cache]

### D4: `nextjs/rendering-and-routing/client-cache-and-request-time-data.md`
- [connection](https://nextjs.org/docs/app/api-reference/functions/connection) — Vercel (Next.js docs), 2026. Rank 1. Backs: `connection()` purpose, signature, scope, use with Cache Components, `io()`. [^D4-conn]

### D5: `nextjs/data-and-caching/fetching-data-in-server-components.md`
- [Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) — Next.js docs, 2026. Rank 1. Backs: `fetch` and database access, memoization, sequential and parallel fetching, `React.cache`, preloading, streaming, the worked example. [^D5-fetching]

### D6: `nextjs/metadata-and-assets/images-and-fonts.md`
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: props, `srcset` generation, patterns, qualities, formats, cache, custom loaders, SVG, local IP. [^D6-img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: build-time download, instances, options, preloading, CSS variable method. [^D6-font]

### D7: `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the steps, the segment config mapping, the codemod, validation, persistence, the troubleshooting rows. [^D7-migrating]

### D8: `nextjs/rendering-and-routing/navigation-and-prefetching.md`
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: the App Shell prefetch, `prefetch={true}` with Partial Prefetching and its cost. [^D8-caching]
- [Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: client-side transitions, static versus dynamic prefetching, `loading.tsx`, disabling prefetching, scrolling. [^D8-linking]
- [Link Component (docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/02-components/link.mdx) — Vercel (Next.js docs source), living (tag v16.5.2). Rank 1. Backs: when prefetching happens, the `prefetch` values, production only. [^D8-link]

### D9: `nextjs/build-and-deployment/proxy.md`
- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and its exports, execution order, matcher rules, Server Functions as POST requests, the `runtime` option, `waitUntil`, the example file. [^D9-proxy-ref]
- [Proxy (Getting Started)](https://nextjs.org/docs/app/getting-started/proxy) — Next.js docs, 2026. Rank 1. Backs: what Proxy is, use cases, limitations, one file per project, the rename note. [^D9-proxy-guide]
- [How to implement authentication in Next.js](https://nextjs.org/docs/app/guides/authentication) — Next.js docs, 2026. Rank 1. Backs: Data Access Layer, Proxy as an optional optimistic check, static routes, no database checks in Proxy. [^D9-auth]
- [Authorization Bypass in Next.js Middleware (GHSA-f82v-jwr5-mffw)](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) — Vercel / Next.js, 2025. Rank 1. Backs: CVE-2025-29927 impact, versions, severity, workaround. [^D9-ghsa]

### D10: `nextjs/data-and-caching/revalidation.md`
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: the single-roundtrip response, choosing a cache update. [^D10-server-actions]
- [revalidatePath (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/revalidatePath.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: effect per call site, `type`, rewrites, route groups, relation to tags. [^D10-revalidate-path]

### D11: `nextjs/build-and-deployment/self-host-with-docker-standalone.md`
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run A; raw output in `out/A-*.txt` and `out/B-D1-next-start-log.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, built on Windows 11 with Node.js 24.22.1 and as an image from `node:24.13.0-slim` (Node.js 24.13.0) with Docker 29.9.2, checked with curl and headless Edge (Chromium 159). It showed what `.next/standalone` contained, the container's user, the status codes and `Cache-Control` headers with and without the two `COPY` lines, the build-time and run-time values of two environment variables, and the `next start` warning. [^D11-lab]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, the copy commands, `PORT` and `HOSTNAME`, removing copied env files. [^D11-output]
- [with-docker Dockerfile (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/Dockerfile) — Vercel / Next.js, 2026. Rank 1. Backs: the runner stage, lockfile detection, the optional build cache mount. [^D11-docker-file]
- [with-docker README (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/README.md) — Vercel / Next.js, 2026. Rank 1. Backs: setup steps, build and run commands, env handling, writable `.next`, base image, Node.js prerequisite. [^D11-docker-readme]

### D12: `nextjs/versions-and-upgrade.md`
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: requirements, Turbopack, React Compiler, proxy rename, removals, image defaults, codemods. [^D12-upgrade-16]
- [Support Policy](https://nextjs.org/support-policy) — Next.js, 2026. Rank 1. Backs: canary, Active and Maintenance LTS, supported versions. [^D12-support-policy]

### D13: `nextjs/metadata-and-assets/metadata-api-and-files.md`
- [generateMetadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata) — Vercel (Next.js docs), living. Rank 1. Backs: exports, evaluation order, merging, `parent`, memoization, streaming metadata, `htmlLimitedBots`, title and `metadataBase` rules, Cache Components. [^D13-gm]
