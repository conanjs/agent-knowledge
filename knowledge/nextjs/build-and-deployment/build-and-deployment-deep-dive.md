---
schema: deep-dive/v1
topic: nextjs/build-and-deployment
status: verified
applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: nextjs/build-and-deployment/proxy.md, on: 2026-12-16 }
  - { path: nextjs/build-and-deployment/build-outputs-and-self-hosting.md, on: 2026-12-16 }
  - { path: nextjs/build-and-deployment/self-host-with-docker-standalone.md, on: 2026-12-16 }
  - { path: nextjs/build-and-deployment/build-and-config-reference.md, on: 2026-12-16 }
  - { path: nextjs/versions-and-upgrade.md, on: 2026-12-16 }
tags: [nextjs, proxy, middleware, turbopack, react-compiler, standalone, static-export, self-hosting, docker, cache-handler, version-skew, deployment-id, lts, upgrade]
ranked-sources: true
---

# Building, running and upgrading Next.js 16

## Summary
**TL;DR:** A Next.js 16 app is built with `next build` and runs as a Node.js server, a Docker container, a static export, or through a platform adapter; the Node.js server and Docker container support every feature ✅[^deploying]. Turbopack is now the default bundler for `next dev` and `next build`, the `middleware` file is renamed `proxy` and runs only on the `nodejs` runtime, and `reactCompiler` is stable but not enabled by default ✅[^upgrade-16]. Running more than one instance needs explicit work, described in §3.4 to §3.6: a shared cache, one Server Functions encryption key, a deployment ID against version skew, and unbuffered streaming.
**Use this when:** you build or containerize a Next.js 16 app, run it on several instances or behind nginx or a load balancer, decide where authorization checks go, choose between `standalone` and `export`, or upgrade from Next.js 15.
**Depth:** the parts and their names, the request path through Proxy, what `next build` emits per output mode, build-time vs run-time environment variables, the caches and what changes with several instances, version skew, streaming through proxies, the release and support policy, the 15 → 16 upgrade with its requirements and removals, the official Docker example, and the misconceptions (Proxy as authorization, CVE-2025-29927, "Vercel only", static export, `NEXT_PUBLIC_` at run time, per-instance caches).
**Abbreviations:** CDN = content delivery network; ISR = Incremental Static Regeneration; PPR = Partial Prerendering; LTS = long-term support; CVE = Common Vulnerabilities and Exposures; CVSS = Common Vulnerability Scoring System; LRU = least recently used; AES = Advanced Encryption Standard; AMP = Accelerated Mobile Pages.

## 1. Mental model

**The problem.** One `next build` output can end up on a single server, on many containers behind a load balancer, on a static file host, or on a vendor platform. Each target changes which features work and what the instances must share.

**The thesis.** A single `next start` process handles every Next.js feature correctly, and extra infrastructure (CDN caching, edge compute, a shared cache) primarily improves performance and multi-instance consistency ✅[^platforms]. Once an app runs several server instances, cached content must stay synchronized, on-demand revalidation must propagate, and streaming must work reliably; the Next.js team calls these functional requirements, not optimizations ✅[^across-platforms].

**Analogy.** Think of one restaurant kitchen versus a chain. In one kitchen everything works: one fridge (the cache), one recipe book (the build), one pass to the dining room (streaming). Open three branches and you must decide who shares the fridge, make every branch cook from the same edition of the recipe book, and stop the waiters from holding plates back until the whole table is ready. Next.js 16's self-hosting settings are those decisions.

**Concrete artifact.** The official Docker example builds with `output: "standalone"` and starts the app with `node server.js` (§4.3).

**Scope.** Next.js 16.x with the App Router, from the docs at tag v16.5.2. Rendering, routing, data fetching and the caching directives themselves (`use cache`, revalidation) belong to the sibling topics (see Related); this doc touches caching only where several instances or a cache handler are involved.

## 2. Concept architecture

| Part | What it names |
|---|---|
| **Proxy** (`proxy.ts`) | Code that runs before a request is completed and, based on the incoming request, can rewrite, redirect, modify the request or response headers, or respond directly ✅[^proxy-guide]. Its `matcher` config limits the paths it runs on (§5). |
| **Turbopack** | The bundler that `next dev` and `next build` use by default from Next.js 16 (Summary); Webpack stays available behind `--webpack` (§5). |
| **React Compiler** | A build-time tool that automatically optimizes a React app ✅[^react-dev]; Next.js turns it on with the `reactCompiler` option (§4.5, §5). |
| **Node.js server** | `next build` then `next start`; it supports all features (§6.2). |
| **`output: 'standalone'`** | Makes `next build` create `.next/standalone`, a folder with only the files needed for a production deployment (including select files in `node_modules`) that can be deployed without installing `node_modules` ✅[^output]. |
| **`output: 'export'`** (static export) | Makes `next build` create an `out` folder with the app's HTML/CSS/JS assets ✅[^static-exports]. |
| **Adapters** | The Deployment Adapter API lets platforms customize how Next.js apps are built and deployed; verified adapters are open source, run the full Next.js compatibility test suite, and are hosted under the Next.js GitHub organization ✅[^deploying]. |
| **`cacheHandler` / `cacheHandlers`** | `cacheHandler` (singular) covers server cache paths such as ISR, route handlers, patched `fetch`/`unstable_cache` and image optimization; `cacheHandlers` (plural) configures `'use cache'` directive backends ✅[^platforms]. |
| **Instrumentation** | `instrumentation.ts` and its `register` startup hook (§3.7). |
| **Build ID / deployment ID** | The build ID identifies which version of the app is served (§5); `deploymentId` sets an identifier used for version skew protection and cache busting during rolling deployments ✅[^deployment-id]. |
| **Canary / Active LTS / Maintenance LTS** | Canary versions are published daily and are not recommended for production traffic; a major stays in Active LTS until the next major is released, then moves to Maintenance LTS, which ships only critical bug fixes and essential security updates ✅[^support-policy]. |

How they relate: the build (Turbopack, the React Compiler, the `output` mode, an adapter) decides **what** is emitted; the run-time pieces (Proxy, instrumentation, the cache handlers, the deployment ID) decide **how each instance behaves** and whether several instances agree.

## 3. How it works

### 3.1 A request through Proxy

1. Next.js runs, in order: `headers` from `next.config.js`, `redirects` from `next.config.js`, Proxy, `beforeFiles` rewrites, filesystem routes (`public/`, `_next/static/`, `app/` and so on), `afterFiles` rewrites, dynamic routes, then `fallback` rewrites ✅[^proxy-ref].
2. Without a `matcher`, Proxy runs on every request, including static files (`_next/static`), image optimizations (`_next/image`) and assets in `public/` ✅[^proxy-ref].
3. Server Functions are not separate routes in this chain: they are handled as POST requests to the route where they are used, so a matcher that excludes a path also skips Server Function calls on that path ✅[^proxy-ref].
4. Proxy runs on the `nodejs` runtime, which cannot be configured; the `edge` runtime is not supported in `proxy`, and apps that want `edge` keep using `middleware` ✅[^upgrade-16].

### 3.2 What `next build` emits

- With `standalone`, a minimal `server.js` is output to use instead of `next start`. It does not copy the `public` or `.next/static` folders by default (these should ideally be handled by a CDN), but serves them automatically once they are copied to `standalone/public` and `standalone/.next/static` ✅[^output].
- When `next build` loads `.env` or `.env.production`, the standalone output includes a copy that `server.js` reads as defaults, with variables set at server start taking precedence; `.env.local` and `.env.production.local` are not copied, though their values still apply to build-time work such as prerendered pages and inlined `NEXT_PUBLIC_` variables ✅[^output].
- With `export`, there is no Next.js server at request time, so all server-rendered content must be generated during the build ✅[^static-exports].

### 3.3 Environment variables: build time vs run time

- Variables without the `NEXT_PUBLIC_` prefix are only available in the Node.js environment; with the prefix, Next.js inlines the value at build time, replacing every `process.env.NEXT_PUBLIC_…` reference with the value from the environment where `next build` runs ✅[^env-vars].
- On the server, a variable read during dynamic rendering (for example after `await connection()`) is evaluated at run time, which allows one Docker image to be promoted through several environments with different values ✅[^self-hosting].

### 3.4 The caches, on one instance and on many

- Page caching and ISR use the same Next.js server cache, stored by default on the local filesystem of each server instance; generated cache assets are kept in memory (50mb by default) and on disk, and on Kubernetes each pod has its own copy ✅[^self-hosting].
- A custom handler is set with `cacheHandler: require.resolve('./cache-handler.js')` and `cacheMaxMemorySize: 0` (which disables the default in-memory caching); the handler file exports a class that implements `get`, `set`, `revalidateTag` and `resetRequestCache` ✅[^self-hosting].
- Without a `cacheHandlers` configuration, `'use cache'` (`default`) and `'use cache: remote'` (`remote`) both use an in-memory LRU cache, and that default cache is isolated to each Next.js process and lost on restart ✅[^cache-handlers].
- By default `revalidateTag()` on one instance invalidates only that instance's cache; a custom cache handler can implement `refreshTags()`, which is called before each request and should sync tag state from shared storage ✅[^self-hosting].
- Server Function closure variables are encrypted with a key generated per build by default; with several instances all must use the same key, set with `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (base64, an AES key length of 16, 24 or 32 bytes), otherwise one instance cannot decrypt another's Server Function and requests fail with "Failed to find Server Action" errors ✅[^self-hosting].

### 3.5 Version skew and the deployment ID

With a `deploymentId` configured, Next.js appends `?dpl=<deploymentId>` to static asset URLs, adds an `x-deployment-id` header to client-side navigation requests and an `x-nextjs-deployment-id` header to navigation responses, injects `data-dpl-id` on `<html>`, and uses the deployment ID in place of the build ID in the `'use cache'` key; when the client detects that its deployment ID differs from the server's, it triggers a hard navigation (full page reload) instead of a client-side navigation ✅[^deployment-id].

When `deploymentId` is set, Next.js uses a constant build ID unless `generateBuildId` is configured, and version skew is detected from the deployment ID instead ✅[^build-id].

### 3.6 Streaming through proxies and load balancers

- Behind nginx or a similar proxy, buffering must be disabled to enable streaming, for example by sending `X-Accel-Buffering: no` from `headers()` in `next.config.js` ✅[^self-hosting].
- Load balancers must support chunked transfer encoding or HTTP/2 streaming; some cloud load balancers (for example one that invokes serverless functions) may buffer responses by default ✅[^self-hosting].

### 3.7 The startup hook

`instrumentation.ts` sits in the app root (or `src`), and its `register` export is called once when a new Next.js server instance starts and must complete before the server is ready to handle requests; it can be async ✅[^instrumentation].

## 4. Worked examples

### 4.1 Upgrading from 15 to 16

```bash
npx @next/codemod@canary upgrade latest
```

The `upgrade` codemod updates `next.config.js` to the new `turbopack` configuration, migrates `next lint` to the ESLint CLI, migrates `middleware` to `proxy`, removes the `unstable_` prefix from stabilized APIs and removes the `experimental_ppr` segment config, but it does not run every migration: an app still using synchronous `params`, `searchParams`, `cookies()`, `headers()` or `draftMode()` must also run `npx @next/codemod@canary next-async-request-api .` ✅[^upgrade-16].

The Proxy rename alone has its own codemod, which renames the file and the function from `middleware` to `proxy` ✅[^proxy-ref]. The command and its change:

```bash
npx @next/codemod@canary middleware-to-proxy .
```

```diff
// middleware.ts -> proxy.ts
- export function middleware() {
+ export function proxy() {
```

### 4.2 A Turbopack build's output

The Next.js 16 release post shows `next build` naming Turbopack and timing each build step ✅[^blog-16]. The output:

```text
▲ Next.js 16 (Turbopack)

✓ Compiled successfully in 615ms
✓ Finished TypeScript in 1114ms
✓ Collecting page data in 208ms
✓ Generating static pages in 239ms
✓ Finalizing page optimization in 5ms
```

### 4.3 The official Docker image (`with-docker`, v16.5.2)

The runner stage of the example's Dockerfile, abridged (comments removed):

```dockerfile
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
COPY --from=builder --chown=node:node /app/public ./public
RUN mkdir .next
RUN chown node:node .next
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```

It sets `NODE_ENV=production`, `PORT=3000` and `HOSTNAME="0.0.0.0"`, copies `public`, `.next/standalone` and `.next/static` from the builder stage, switches to the non-root `node` user, exposes port 3000 and starts `node server.js` ✅[^docker-file]. The README explains that `.next` is owned by `node` so the server can write the prerender cache and optimized images at run time, and builds and runs the image with `docker build -t nextjs-standalone-image .` and `docker run -p 3000:3000 nextjs-standalone-image` ✅[^docker-readme].

Without Docker, the same standalone output runs after copying the two folders by hand ✅[^output]. The commands:

```bash
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
node .next/standalone/server.js
```

### 4.4 Two instances sharing one cache

A vendor tutorial (tested with Next.js 16.4) builds once and starts two instances on ports 3001 and 3002 with `next start -p`; with a shared Redis cache handler, port 3002 returns at once with the value port 3001 computed, and invalidating a tag on port 3001 makes port 3002 compute a new value instead of serving the old one ✅[^upstash].

### 4.5 Turning on the React Compiler

Install `babel-plugin-react-compiler` as a dev dependency (`npm install -D babel-plugin-react-compiler`), then add the `reactCompiler` option to `next.config` ✅[^react-compiler]. The config:

```ts
const nextConfig = { reactCompiler: true }
export default nextConfig
```

## 5. Reference & invariants

**Minimum versions for Next.js 16** ✅[^upgrade-16]

| Requirement | Value |
|---|---|
| Node.js | `20.9.0` (LTS); Node.js 18 is no longer supported |
| TypeScript | `5.1.0` |
| Browsers | Chrome 111+, Edge 111+, Firefox 111+, Safari 16.4+ |

**Bundler**: with a custom `webpack` configuration, `next build` (Turbopack by default) fails; the ways out are `next build --turbopack` (builds with Turbopack and ignores the `webpack` config), migrating the config to Turbopack-compatible options, or the `--webpack` flag to keep building with Webpack. The `experimental.turbopack` configuration moves out of `experimental` to the top-level `turbopack` key ✅[^upgrade-16].

**React Compiler**
- `reactCompiler` is promoted from `experimental` to stable and is not enabled by default ✅[^upgrade-16].
- `reactCompiler: { compilationMode: 'annotation' }` runs the compiler in opt-in mode; the `"use no memo"` directive opts a component or hook out ✅[^react-compiler].

**Proxy**
- The file is `proxy.ts` (or `.js`) in the project root, or inside `src`, at the same level as `pages` or `app`, and it must export a single function, either as the default export or named `proxy`; multiple proxies from the same file are not supported ✅[^proxy-ref].
- A matcher `source` MUST start with `/`; it can use named parameters (`/about/:path`), modifiers (`*` zero or more, `?` zero or one, `+` one or more) or a regular expression in parentheses, and it is anchored to the start of the path. `matcher` values need to be constants so they can be statically analyzed at build time; dynamic values such as variables are ignored ✅[^proxy-ref].
- The `runtime` config option is not available in Proxy files, and setting it throws an error ✅[^proxy-ref].

**Static export (`output: 'export'`)**: not supported are dynamic routes with `dynamicParams: true` or without `generateStaticParams()`, Route Handlers that rely on `Request`, cookies, rewrites, redirects, headers, Proxy, ISR, Image Optimization with the default loader, Draft Mode, Server Actions and intercepting routes ✅[^static-exports].

**Removed or changed in 16** ✅[^upgrade-16]
- Synchronous access to `cookies`, `headers`, `draftMode`, `params` and `searchParams` is fully removed.
- All AMP APIs and configuration are removed; the `next lint` command is removed and `next build` no longer runs linting; `serverRuntimeConfig` and `publicRuntimeConfig` are removed in favour of environment variables.
- Config flags that contained `middleware` are renamed, for example `skipMiddlewareUrlNormalize` → `skipProxyUrlNormalize`.
- All parallel route slots require an explicit `default.js`; builds fail without them.
- `images.minimumCacheTTL` default: 60 seconds → 4 hours (14400 s); `images.qualities` default: all qualities → `[75]`; `images.maximumRedirects` default: unlimited → 3; optimizing images from local IPs is blocked by default (set `images.dangerouslyAllowLocalIP` to `true` only for private networks).

**Several instances**
- The same build should be used to boot every container; when rebuilding for each environment stage, `generateBuildId` in `next.config.js` must return a consistent build ID (for example the latest git hash) ✅[^build-id].
- All instances of one deployment behind a load balancer should use the same `deploymentId`; it can also be set with `NEXT_DEPLOYMENT_ID` at build time, and a non-empty `NEXT_DEPLOYMENT_ID` takes precedence over `next.config.js` ✅[^deployment-id].

**Support policy** ✅[^support-policy]
- Serve production from the latest Active or Maintenance LTS release.
- Each major stays in Maintenance LTS for two years following its initial release, and Maintenance LTS updates land as semver-minor releases even when they are breaking changes.
- 16.x is Active LTS (released Oct. 21, 2025); 15.x is Maintenance LTS (released Oct. 21, 2024), with security releases for Next.js 15 extended through Jan. 31, 2027.

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "Proxy (middleware) is where authorization belongs"

- **Wrong.** The Next.js authentication guide recommends a Data Access Layer to centralize authorization, makes Proxy optional, for optimistic checks, and says Proxy should not be your only line of defense because most security checks belong as close as possible to the data source; its one exception is static routes whose shared data is fetched at build time, which it says to protect with Proxy ✅[^auth]. The Proxy guide adds that Proxy should not be used as a full session-management or authorization solution ✅[^proxy-guide].
- **Harm, as it happened.** CVE-2025-29927 (GHSA-f82v-jwr5-mffw, Critical, CVSS 3.1 score 9.1): authorization checks could be bypassed when they occurred in middleware, in `next` from 11.1.4 to before 12.3.5, 13.0.0 to before 13.5.9, 14.0 to before 14.2.25 and 15.0 to before 15.2.3; fixed in 12.3.5, 13.5.9, 14.2.25 and 15.2.3, with only a workaround (block external requests carrying the `x-middleware-subrequest` header) for 11.x ✅[^ghsa].
- **Mechanism.** Next.js used an internal `x-middleware-subrequest` header to detect recursion and skip Middleware; self-hosted apps run with `next start` or `output: 'standalone'` were impacted, while static exports were not and Vercel was not vulnerable because its routing runs in a separate system ✅[^postmortem].
- **Do instead.** Verify authentication and authorization inside each Server Action rather than relying on Proxy or layout or page checks alone, and move database access to a server-only Data Access Layer ✅[^checklist]. A matcher change alone can also remove Proxy's coverage of a Server Function (§3.1, step 3).

### 6.2 Misconception: "Next.js only runs properly on Vercel"

- **Wrong.** Next.js deploys to any provider that supports Node.js, or Docker containers (including Kubernetes), and both deployments support all Next.js features ✅[^deploying].
- **Where the belief has a grain of truth.** Platform integrations not built on the public Adapter API are not verified by the Next.js team, so feature support and compatibility may vary ✅[^deploying].
- **Harm.** None of the sources cited here states a harm of the belief itself; the costs they describe sit on the self-hosting side, in the multi-instance failures of §6.5 and §6.6 when instances are left unconfigured.

### 6.3 Misconception: "A static export supports every feature"

- **Wrong.** Features that need a Node.js server, or dynamic logic that cannot be computed during the build, are not supported (the list is in §5); using one of them with `next dev` results in an error, similar to setting `dynamic = 'error'` in the root layout ✅[^static-exports].
- **Harm.** Proxy in particular needs access to the incoming request, so it is not supported with a static export ✅[^self-hosting]; any logic that lives there (redirects, header changes, optimistic auth checks) is gone.
- **Do instead.** Use the Node.js server or a Docker container when a feature needs a server (§6.2).

### 6.4 Misconception: "`NEXT_PUBLIC_` variables can be changed at run time"

- **Wrong, and the harm.** After being built, the app no longer responds to changes to `NEXT_PUBLIC_` variables: a single Docker image deployed to several environments keeps every `NEXT_PUBLIC_` value frozen at the value evaluated at build time ✅[^env-vars].
- **Do instead.** For run-time values in the browser, set up your own API that provides them to the client ✅[^env-vars]. When a public value must be in the client bundle, pass it as a build argument in the Docker builder stage, and never pass secrets as build arguments: they are recoverable from the image history ✅[^docker-readme].

### 6.5 Misconception: "The default cache is fine with several instances"

- **Wrong.** On Kubernetes each pod has its own copy of the cache, and to prevent stale data the guide says you can configure the Next.js cache to provide a cache handler and disable in-memory caching ✅[^self-hosting].
- **Harm.** After `revalidateTag()` on one instance, the other instances keep serving stale content until they discover the invalidation on their own ✅[^self-hosting]. The official platform guide bounds this: without a shared cache, features still work correctly on each instance, but revalidation events do not propagate across instances ✅[^platforms]. A Rank 4 vendor tutorial words it more strongly, saying instances "stop agreeing" and recompute values the others already computed ✅[^upstash]; the Rank 1 wording governs.
- **Do instead, and what goes wrong half-way.** A handler that keeps entries inside the process, such as a `Map`, gives each pod its own copy again, so entries must live where every instance can reach them (Redis, an object store); a handler that does not serialize `Buffer` and `Map` values causes errors such as `segmentData.get is not a function` or `failed to pipe response` on client-side navigation or prefetch requests ✅[^self-hosting].

### 6.6 Version skew during rolling deploys

- **What breaks, and the price of the fix.** Across instances or during rolling deployments, version skew can cause missing JavaScript or CSS files, Server Function IDs from a previous build that the server no longer recognizes, and navigation failures; the reload that the deployment ID triggers instead can lose component state such as `useState`, while URL state and local storage persist ✅[^self-hosting].
- **The limit of the fix.** Next.js does not read `?dpl=` on incoming requests, so a per-deployment value avoids skew only if the host or CDN also routes requests by deployment; without that, clients that reach an instance of another deployment during a rollout reload rather than navigate ✅[^deployment-id].

### 6.7 Standalone pitfalls

- **Missing static files.** A reporter on 15.1.1-canary.18 ran `node .next/standalone/server.js` and got 404 for everything under `_next/` and for `public` files; the issue was closed as not planned, as expected behaviour according to the docs ✅[^issue-74275]. The rule behind it is in §3.2: copy `public` and `.next/static` yourself.
- **`.env` missing, or shipped.** The example's `.dockerignore` excludes `.env`, so a value read from `.env` is `undefined` inside the container even though the same code works with `next build && next start` locally; conversely, any env file present in the build context is copied into `.next/standalone`, ships inside the image and is readable by anyone who can pull it ✅[^docker-readme].

### 6.8 Streaming that silently buffers

With Partial Prerendering but no streaming support, the static shell and the dynamic content are delivered together after the full render, which eliminates its time-to-first-byte advantage ✅[^self-hosting].

### 6.9 Conflicts between sources, and upgrade notes

- **React Compiler cost.** The upgrade guide says to expect higher compile times in development and builds because the React Compiler relies on Babel ✅[^upgrade-16]; the `reactCompiler` reference says Next.js applies the compiler only to relevant files through a custom SWC optimization, so builds may be slightly slower than with the default Rust-based compiler but the impact is small and localized ✅[^react-compiler]. Both are Rank 1 and agree on the direction; they differ only in emphasis.
- **"swc-invoked" vs Babel.** react.dev says Next.js users can enable the swc-invoked React Compiler from v15.3.1 ✅[^react-dev]. The `reactCompiler` reference cited just above settles what that means: the compiler runs through a Babel plugin, and the SWC step only chooses which files it runs on.
- **"The functionality remains the same."** The Proxy guide says this of the Middleware → Proxy rename ✅[^proxy-guide]. It holds for the logic, not the runtime: `proxy` is `nodejs` only, and `edge` users keep `middleware` (§3.1).
- **Node.js "20+".** The `with-docker` README lists Node.js 20+ as a prerequisite ✅[^docker-readme]; the governing minimum for Next.js 16 is 20.9.0 (§5).
- **Practitioner notes (Rank 4, one team's upgrade).** A `webpack()` function in `next.config` is the main migration risk, since common needs have Turbopack equivalents but plugins that hook into webpack internals do not; and with `next lint` removed, CI must call ESLint as a separate step, or linting silently stops ✅[^intersol].

## References

- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: Proxy file, exports, matcher, execution order, runtime, codemod. [^proxy-ref]
- [Proxy (Getting Started)](https://nextjs.org/docs/app/getting-started/proxy) — Next.js docs, 2026. Rank 1. Backs: what Proxy is, its limitations, the rename note. [^proxy-guide]
- [Deploying](https://nextjs.org/docs/app/getting-started/deploying) — Next.js docs, 2026. Rank 1. Backs: deployment options and feature support, adapters. [^deploying]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: run-time env vars, caches, cache handler, encryption key, version skew, streaming. [^self-hosting]
- [Static Exports (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/static-exports.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `output: 'export'`, unsupported features. [^static-exports]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: requirements, Turbopack, React Compiler, proxy rename, removals, codemods. [^upgrade-16]
- [Support Policy](https://nextjs.org/support-policy) — Next.js, 2026. Rank 1. Backs: canary, Active and Maintenance LTS, supported versions. [^support-policy]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, `server.js`, env files. [^output]
- [reactCompiler (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/reactCompiler.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: how the compiler runs, setup, annotation mode. [^react-compiler]
- [instrumentation.js (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/instrumentation.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and `register`. [^instrumentation]
- [deploymentId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/deploymentId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: deployment ID mechanics and limits. [^deployment-id]
- [generateBuildId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/generateBuildId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: build ID, consistent IDs across containers. [^build-id]
- [cacheHandlers (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheHandlers.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: default `'use cache'` handlers, per-process cache. [^cache-handlers]
- [Environment Variables (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/environment-variables.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `NEXT_PUBLIC_` inlining and its consequences. [^env-vars]
- [How to implement authentication in Next.js](https://nextjs.org/docs/app/guides/authentication) — Next.js docs, 2026. Rank 1. Backs: Data Access Layer, Proxy's role. [^auth]
- [Authorization Bypass in Next.js Middleware (GHSA-f82v-jwr5-mffw)](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) — Vercel / Next.js, 2025. Rank 1. Backs: CVE-2025-29927 impact, versions, severity, workaround. [^ghsa]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: build output example. [^blog-16]
- [How to optimize your Next.js application for production](https://nextjs.org/docs/app/guides/production-checklist) — Next.js docs, 2026. Rank 1. Backs: authorization inside each Server Action. [^checklist]
- [with-docker Dockerfile (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/Dockerfile) — Vercel / Next.js, 2026. Rank 1. Backs: the runner stage. [^docker-file]
- [with-docker README (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/README.md) — Vercel / Next.js, 2026. Rank 1. Backs: build and run commands, env handling, writable `.next`, Node.js prerequisite. [^docker-readme]
- [Deploying Next.js to different platforms](https://nextjs.org/docs/app/guides/deploying-to-platforms) — Next.js docs, 2026. Rank 1. Backs: minimum requirements, shared cache, `cacheHandler` vs `cacheHandlers`. [^platforms]
- [Next.js Across Platforms: Adapters, OpenNext, and Our Commitments](https://nextjs.org/blog/nextjs-across-platforms) — Next.js blog, 2026. Rank 1. Backs: multi-instance requirements. [^across-platforms]
- [Introduction – React (React Compiler)](https://react.dev/learn/react-compiler/introduction) — React docs, 2025. Rank 1. Backs: what the React Compiler is, swc-invoked in Next.js. [^react-dev]
- [Postmortem on Next.js Middleware bypass](https://nextjs.org/blog/cve-2025-29927) — Vercel, 2025. Rank 4. Backs: CVE mechanism and who was affected. [^postmortem]
- [Next.js 16 in Production: What Actually Changed and How to Upgrade](https://www.intersol.si/articles/nextjs-16-in-production) — Intersol, 2026. Rank 4. Backs: upgrade risks seen in practice. [^intersol]
- [Self-hosted Next.js caching with Upstash Redis](https://upstash.com/docs/redis/tutorials/nextjs_self_hosted_caching) — Upstash, 2026. Rank 4. Backs: two-instance shared cache test. [^upstash]
- [output standalone breaks serving static from public and everything in _next/* (issue 74275)](https://github.com/vercel/next.js/issues/74275) — GitHub issue, 2024. Rank 6. Backs: missing static files in standalone. [^issue-74275]

## Related

- [Config at startup](../../operations/config-at-startup.md) — environment variables as config, validated at startup.
- [JWT storage and revocation](../../security/jwt-storage-and-revocation-deep-dive.md) — where session and authorization data lives.
- [Deployments and rollouts](../../kubernetes/workloads/deployments-and-rollouts.md) — rolling updates, the context of version skew.
- [Volumes, secrets and projected volumes](../../kubernetes/volumes-secrets-and-projected.md) — delivering run-time config and secrets to pods.
- [Container CPU and memory limits](../../kubernetes/container-cpu-memory-limits-deep-dive.md) — limits for the Node.js server container.
- [JavaScript runtimes](../../js-runtime/index.md) — Node.js runtime behaviour.
- [Next.js rendering and routing](../rendering-and-routing/index.md) and [Next.js data and caching](../data-and-caching/index.md) — sibling topics.
- [React](../../react/index.md) — React itself.
