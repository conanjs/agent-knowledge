---
schema: knowledge-doc/v1
type: reference
topic: nextjs/build-and-deployment
status: verified
applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nextjs, turbopack, webpack, react-compiler, output, standalone, static-export, environment-variables, cache-handler, deployment-id, build-id]
derived-from: [nextjs/build-and-deployment/build-and-deployment-deep-dive.md]
ranked-sources: true
---

# Next.js 16 build and deployment options

## Summary
**TL;DR:** The lookup tables for building and running Next.js 16: the bundler flags (Turbopack is the default, `--webpack` opts out ✅[^upgrade-16]), the `reactCompiler` option (stable, not enabled by default ✅[^upgrade-16]), the `output` modes and what a static export cannot do ✅[^static-exports], which environment variables are read at build time and which at run time ✅[^env-vars], and the cache and deployment-ID options that matter with several instances ✅[^self-hosting][^deployment-id].
**Use this when:** you need an exact flag, option name, default, limit or the list of features a static export does not support.
**Not this doc:** why these options exist and how they interact → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`; `proxy.ts` and its `matcher` → `nextjs/build-and-deployment/proxy.md`; version floors and the 15 → 16 changes → `nextjs/versions-and-upgrade.md`.

## Scope
Options of Next.js 16.x with the App Router, read from the documentation source at tag v16.5.2 on 2026-12-16. Covered: bundler selection, the React Compiler option, the `output` modes, features a static export does not support, environment-variable rules, cache handler options, and the deployment and build IDs. Terms used in the tables:
- **Bundler**: the tool that turns source files into the files a browser or server loads, like a print shop that binds loose pages into books; here Turbopack or Webpack.
- **Inlining**: replacing a variable reference with its value in the built file, like printing a phone number on a flyer; after printing, changing the number in the office does not change the flyer. Example: `process.env.NEXT_PUBLIC_ANALYTICS_ID` becomes the literal `'abcdefghijk'` in the bundle ✅[^env-vars].
- **Cache handler**: the module that stores and returns cache entries, like the storeroom clerk of a kitchen; here the file named by `cacheHandler`.
- Abbreviations: ISR = Incremental Static Regeneration; LRU = least recently used; AES = Advanced Encryption Standard; CDN = content delivery network; SWC = the Rust-based compiler Next.js uses by default.

## Catalog
### Bundler

| Command or option | Effect |
|---|---|
| `next dev`, `next build` | Use Turbopack by default from Next.js 16; the `--turbopack` (or `--turbo`) flag is no longer necessary ✅[^upgrade-16] |
| `next build` in a project with a custom `webpack` configuration | The build fails, to prevent misconfiguration issues ✅[^upgrade-16] |
| `next build --turbopack` | Builds with Turbopack and ignores the `webpack` config ✅[^upgrade-16] |
| `--webpack` (for example `next build --webpack`) | Opts out of Turbopack and builds with Webpack; can be set for the build only, keeping Turbopack in development ✅[^upgrade-16] |
| `turbopack` (top-level key in `next.config`) | Replaces `experimental.turbopack`, which is out of experimental ✅[^upgrade-16] |
| Turbopack filesystem caching | Enabled by default for both `next dev` and `next build`, through `experimental.turbopackFileSystemCacheForDev` and `experimental.turbopackFileSystemCacheForBuild` ✅[^upgrade-16] |

### React Compiler

| Item | Value |
|---|---|
| What it is | A build-time tool that automatically optimizes a React app ✅[^react-dev] |
| Status | `reactCompiler` is promoted from `experimental` to stable in Next.js 16 and is not enabled by default ✅[^upgrade-16]; `v16.0.0` moved it from `experimental.reactCompiler` to the top level ✅[^react-compiler] |
| Install | `babel-plugin-react-compiler` as a dev dependency, for example `npm install -D babel-plugin-react-compiler` ✅[^react-compiler] |
| Enable | `reactCompiler: true` in `next.config` ✅[^react-compiler] |
| Opt-in mode | `reactCompiler: { compilationMode: 'annotation' }`; the compiler then runs in opt-in mode, and a component or hook opts in with the `"use memo"` directive ✅[^react-compiler] |
| Opt out one component or hook | The `"use no memo"` directive ✅[^react-compiler] |
| Existing memoization | `reactCompiler: { environment: { enablePreserveExistingMemoizationGuarantees: false } }` configures whether guarantees from `useMemo`, `useCallback` and `React.memo` are preserved; when omitted, the default of the active compiler implementation applies, so the docs say to set it explicitly for consistent behaviour ✅[^react-compiler] |
| How it runs | Through a Babel plugin; a custom SWC optimization applies it only to relevant files, such as those with JSX or React Hooks ✅[^react-compiler] |

### Output modes

| `output` | `next build` emits | Started with | Feature support |
|---|---|---|---|
| not set | The build that `next start` serves | `next start` (the `start` script) | All ✅[^deploying] |
| `'standalone'` | `.next/standalone`: only the files needed for production, including select files in `node_modules`, plus a minimal `server.js`; not `public` or `.next/static` ✅[^output] | `node .next/standalone/server.js` ✅[^output] | All: the Node.js server and the Docker container both support all features ✅[^deploying] |
| `'export'` | An `out` folder with the HTML/CSS/JS assets ✅[^static-exports] | Any web server that can serve static assets ✅[^static-exports] | Limited ✅[^deploying] |

### Features a static export does not support

All rows ✅[^static-exports]. Using one of them with `next dev` results in an error, similar to setting `dynamic = 'error'` in the root layout ✅[^static-exports].

| Feature | Unsupported when |
|---|---|
| Dynamic Routes | `dynamicParams: true`, or no `generateStaticParams()` |
| Route Handlers | They rely on `Request` |
| Cookies | Always |
| Rewrites, Redirects, Headers (the `next.config.js` options) | Always |
| Proxy | Always |
| Incremental Static Regeneration | Always |
| Image Optimization | With the default `loader`; a custom image loader works ✅[^static-exports] |
| Draft Mode | Always |
| Server Actions | Always |
| Intercepting Routes | Always |

### Environment variables

| Variable or file | Read when | Rule |
|---|---|---|
| A variable without the `NEXT_PUBLIC_` prefix | Run time, on the server | Only available in the Node.js environment, not in the browser ✅[^env-vars]; when read during dynamic rendering it is evaluated at run time ✅[^self-hosting] |
| `NEXT_PUBLIC_<NAME>` | Build time | Every `process.env.NEXT_PUBLIC_<NAME>` reference is replaced with the value from the environment where `next build` runs, and is inlined into any JavaScript sent to the browser ✅[^env-vars] |
| `NEXT_PUBLIC_` read through a dynamic lookup (a variable as the key, or `process.env` assigned to a variable first) | — | Not inlined ✅[^env-vars] |
| `NODE_ENV` | — | If unassigned, Next.js assigns `development` for `next dev` and `production` for all other commands; allowed values are `production`, `development` and `test` ✅[^env-vars] |
| `.env`, `.env.production` with `output: 'standalone'` | Build time, and run time as defaults | Copied into `.next/standalone`; `server.js` reads the copies as defaults, and variables set when the server starts take precedence ✅[^output] |
| `.env.local`, `.env.production.local` with `output: 'standalone'` | Build time only | Not copied; their values still apply to build-time work such as prerendered pages and inlined `NEXT_PUBLIC_` variables ✅[^output] |
| `PORT`, `HOSTNAME` | Start of `server.js` | The port and host name the standalone server listens on ✅[^output] |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Build time (`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=… next build`) | A base64-encoded value with a valid AES key length of 16, 24 or 32 bytes; embedded in the build output and used automatically at run time; by default Next.js generates a unique 32-byte key for each build ✅[^self-hosting] |
| `NEXT_DEPLOYMENT_ID` | Build time (`NEXT_DEPLOYMENT_ID=… next build`) | Sets the deployment ID; a non-empty value takes precedence over `deploymentId` in `next.config.js` ✅[^deployment-id] |

### Cache options

| Option or method | Default | Effect |
|---|---|---|
| `cacheHandler` (singular) | The server cache: on the local filesystem of each instance, plus memory ✅[^self-hosting] | `cacheHandler: require.resolve('./cache-handler.js')` names a file that exports a class implementing `get`, `set`, `revalidateTag` and `resetRequestCache`; it covers server cache paths such as ISR, route handlers, patched `fetch`/`unstable_cache` and image optimization ✅[^self-hosting][^platforms] |
| `cacheMaxMemorySize` | 50mb ✅[^self-hosting] | `0` disables the default in-memory caching ✅[^self-hosting] |
| `cacheHandlers` (plural) | An in-memory LRU cache for both `default` (`'use cache'`) and `remote` (`'use cache: remote'`), isolated to each Next.js process and lost on restart ✅[^cache-handlers] | Configures the backends of the `'use cache'` directives ✅[^platforms] |
| `refreshTags()` on a custom handler | — | Called before each request; should sync tag state from shared storage so that every instance learns about invalidations ✅[^self-hosting] |
| `revalidateTag()` without a shared handler | — | Invalidates only the cache of the instance it ran on ✅[^self-hosting] |
| `revalidatePath()` | — | A convenience layer on cache tags: it calls the handler's `revalidateTag` with a special default tag for the page ✅[^self-hosting] |

What a production cache handler must do ✅[^self-hosting]:

| Requirement | Detail |
|---|---|
| Store entries where every instance can reach them | For example Redis; a store inside the process, such as a `Map`, gives each pod its own copy again |
| Bound the store's size | A time-to-live or size-based eviction |
| Serialize entries | Entries can contain `Buffer` (for example `rscData`) and `Map` (for example `segmentData`) values |
| Index entries by tag | Keep the index in the shared store, so a `revalidateTag` call on one instance invalidates the entry on every instance |
| Handle storage errors | Such as timeouts and dropped connections |

`Cache-Control` headers that Next.js sets by itself ✅[^self-hosting]:

| Response | Header | Note |
|---|---|---|
| Truly immutable assets (a hash in the file name) | `public, max-age=31536000, immutable` | Cannot be overridden |
| Dynamically rendered pages, including Draft Mode | `private, no-cache, no-store, max-age=0, must-revalidate` | Prevents user-specific data from being cached |

### Deployment ID and build ID

| Item | Value |
|---|---|
| `deploymentId` | An identifier for the deployment, used for version skew protection and cache busting during rolling deployments; top-level option since `v14.1.4` ✅[^deployment-id] |
| Static asset URLs (JavaScript, CSS, images) | Get `?dpl=<deploymentId>` appended ✅[^deployment-id] |
| Client-side navigation requests | Carry an `x-deployment-id` header ✅[^deployment-id] |
| Navigation responses | Carry an `x-nextjs-deployment-id` header ✅[^deployment-id] |
| The `<html>` element | Gets a `data-dpl-id` attribute ✅[^deployment-id] |
| The `'use cache'` cache key | Uses the deployment ID in place of the build ID ✅[^deployment-id] |
| Several instances of one deployment behind a load balancer | Should all use the same `deploymentId` ✅[^deployment-id] |
| `generateBuildId` | An async function in `next.config.js` that returns the build ID, for example the latest git hash; needed when rebuilding for each environment stage, so that containers get a consistent ID ✅[^build-id] |
| Build ID when `deploymentId` is set | Constant, unless `generateBuildId` is configured ✅[^build-id] |

## Lookup notes
- **`cacheHandler` and `cacheHandlers` are two options, not a spelling variant.** For ISR and server response caching, use `cacheHandler`; for `'use cache'` entries, use `cacheHandlers` ✅[^platforms].
- **`?dpl=` is for cache busting, not routing.** Next.js does not read the query parameter on incoming requests ✅[^deployment-id].
- **React Compiler build cost: two official wordings.** The upgrade guide says to expect higher compile times in development and during builds, because the React Compiler relies on Babel ✅[^upgrade-16]. The `reactCompiler` reference says builds may be slightly slower than with the default Rust-based compiler, but the impact is small and localized ✅[^react-compiler]. Both are Rank 1 and agree on the direction.
- **"swc-invoked".** react.dev says Next.js users can enable the swc-invoked React Compiler from v15.3.1 ✅[^react-dev]. In Next.js terms the compiler still runs through the Babel plugin, and the SWC step chooses the files it runs on ✅[^react-compiler].
- **Recognizing a Turbopack build.** The Next.js 16 release post shows `next build` printing `▲ Next.js 16 (Turbopack)` followed by one timed line per step, such as `✓ Compiled successfully in 615ms` and `✓ Finished TypeScript in 1114ms` ✅[^blog-16].
- **Excluding files from tracing does not remove the copied env files.** The `.env` copy of the standalone output is separate from file tracing, so `outputFileTracingExcludes` has no effect on it ✅[^output].
- **Standalone output on Windows.** Creating directory symlinks can require elevated privileges or Developer Mode; if standalone generation falls back to a junction point, Windows stores an absolute target and that output is not relocatable ✅[^output].

## Takeaways
- Port a custom `webpack` config to the `turbopack` key, or pin `--webpack` in the build script, before the first `next build` on 16. [rule-candidate]
- Never read a `NEXT_PUBLIC_` variable through a dynamic key; it is not inlined.
- Set `cacheMaxMemorySize: 0` together with a custom `cacheHandler` when instances must agree. [rule-candidate]
- Keep only non-secret defaults in `.env` and `.env.production` when building the standalone output: both files ship with it.

## Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- [Deploying](https://nextjs.org/docs/app/getting-started/deploying) — Next.js docs, 2026. Rank 1. Backs: feature support per deployment option. [^deploying]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: run-time env vars, cache options, handler requirements, encryption key, `Cache-Control` headers. [^self-hosting]
- [Static Exports (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/static-exports.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `output: 'export'`, unsupported features. [^static-exports]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: Turbopack default and flags, `turbopack` key, React Compiler status and cost. [^upgrade-16]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, `server.js`, env files, Windows note. [^output]
- [reactCompiler (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/reactCompiler.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: how the compiler runs, setup, annotation mode, memoization option. [^react-compiler]
- [deploymentId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/deploymentId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: deployment ID mechanics and limits. [^deployment-id]
- [generateBuildId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/generateBuildId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: build ID, consistent IDs across containers. [^build-id]
- [cacheHandlers (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheHandlers.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: default `'use cache'` handlers, per-process cache. [^cache-handlers]
- [Environment Variables (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/environment-variables.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `NEXT_PUBLIC_` inlining, dynamic lookups, `NODE_ENV`. [^env-vars]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: build output example. [^blog-16]
- [Deploying Next.js to different platforms](https://nextjs.org/docs/app/guides/deploying-to-platforms) — Next.js docs, 2026. Rank 1. Backs: `cacheHandler` vs `cacheHandlers`. [^platforms]
- [Introduction – React (React Compiler)](https://react.dev/learn/react-compiler/introduction) — React docs, 2025. Rank 1. Backs: what the React Compiler is, swc-invoked in Next.js. [^react-dev]

## Related
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — the mechanisms these options control.
- `nextjs/build-and-deployment/self-host-with-docker-standalone.md` — the options applied in a container build.
- `nextjs/build-and-deployment/proxy.md` — the `proxy.ts` file rules and matcher syntax.
- `nextjs/versions-and-upgrade.md` — minimum Node.js, TypeScript and browser versions, and what changed from 15.
- `react/` — React itself, including what the React Compiler optimizes.
