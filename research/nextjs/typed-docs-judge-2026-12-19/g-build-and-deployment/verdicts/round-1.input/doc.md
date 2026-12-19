# Joined judge input: 5 typed docs of knowledge/nextjs/

This file joins 5 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


## [D1] Next.js 16 build and deployment options
Doc D1: `knowledge/nextjs/build-and-deployment/build-and-config-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]

## [D1] Summary
**TL;DR:** The lookup tables for building and running Next.js 16: the bundler flags (Turbopack is the default, `--webpack` opts out ✅[^D1-upgrade-16]), the `reactCompiler` option (stable, not enabled by default ✅[^D1-upgrade-16]), the `output` modes and what a static export cannot do ✅[^D1-static-exports], which environment variables are read at build time and which at run time ✅[^D1-env-vars], and the cache and deployment-ID options that matter with several instances ✅[^D1-self-hosting][^D1-deployment-id].
**Use this when:** you need an exact flag, option name, default, limit or the list of features a static export does not support.
**Not this doc:** why these options exist and how they interact → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`; `proxy.ts` and its `matcher` → `nextjs/build-and-deployment/proxy.md`; version floors and the 15 → 16 changes → `nextjs/versions-and-upgrade.md`.

## [D1] Scope
Options of Next.js 16.x with the App Router, read from the documentation source at tag v16.5.2 on 2026-12-16. Covered: bundler selection, the React Compiler option, the `output` modes, features a static export does not support, environment-variable rules, cache handler options, and the deployment and build IDs. Terms used in the tables:
- **Bundler**: the tool that turns source files into the files a browser or server loads, like a print shop that binds loose pages into books; here Turbopack or Webpack.
- **Inlining**: replacing a variable reference with its value in the built file, like printing a phone number on a flyer; after printing, changing the number in the office does not change the flyer. Example: `process.env.NEXT_PUBLIC_ANALYTICS_ID` becomes the literal `'abcdefghijk'` in the bundle ✅[^D1-env-vars].
- **Cache handler**: the module that stores and returns cache entries, like the storeroom clerk of a kitchen; here the file named by `cacheHandler`.
- Abbreviations: ISR = Incremental Static Regeneration; LRU = least recently used; AES = Advanced Encryption Standard; CDN = content delivery network; SWC = the Rust-based compiler Next.js uses by default.

## [D1] Catalog
### Bundler

| Command or option | Effect |
|---|---|
| `next dev`, `next build` | Use Turbopack by default from Next.js 16; the `--turbopack` (or `--turbo`) flag is no longer necessary ✅[^D1-upgrade-16] |
| `next build` in a project with a custom `webpack` configuration | The build fails, to prevent misconfiguration issues ✅[^D1-upgrade-16] |
| `next build --turbopack` | Builds with Turbopack and ignores the `webpack` config ✅[^D1-upgrade-16] |
| `--webpack` (for example `next build --webpack`) | Opts out of Turbopack and builds with Webpack; can be set for the build only, keeping Turbopack in development ✅[^D1-upgrade-16] |
| `turbopack` (top-level key in `next.config`) | Replaces `experimental.turbopack`, which is out of experimental ✅[^D1-upgrade-16] |
| Turbopack filesystem caching | Enabled by default for both `next dev` and `next build`, through `experimental.turbopackFileSystemCacheForDev` and `experimental.turbopackFileSystemCacheForBuild` ✅[^D1-upgrade-16] |

### React Compiler

| Item | Value |
|---|---|
| What it is | A build-time tool that automatically optimizes a React app ✅[^D1-react-dev] |
| Status | `reactCompiler` is promoted from `experimental` to stable in Next.js 16 and is not enabled by default ✅[^D1-upgrade-16]; `v16.0.0` moved it from `experimental.reactCompiler` to the top level ✅[^D1-react-compiler] |
| Install | `babel-plugin-react-compiler` as a dev dependency, for example `npm install -D babel-plugin-react-compiler` ✅[^D1-react-compiler] |
| Enable | `reactCompiler: true` in `next.config` ✅[^D1-react-compiler] |
| Opt-in mode | `reactCompiler: { compilationMode: 'annotation' }`; the compiler then runs in opt-in mode, and a component or hook opts in with the `"use memo"` directive ✅[^D1-react-compiler] |
| Opt out one component or hook | The `"use no memo"` directive ✅[^D1-react-compiler] |
| Existing memoization | `reactCompiler: { environment: { enablePreserveExistingMemoizationGuarantees: false } }` configures whether guarantees from `useMemo`, `useCallback` and `React.memo` are preserved; when omitted, the default of the active compiler implementation applies, so the docs say to set it explicitly for consistent behaviour ✅[^D1-react-compiler] |
| How it runs | Through a Babel plugin; a custom SWC optimization applies it only to relevant files, such as those with JSX or React Hooks ✅[^D1-react-compiler] |

### Output modes

| `output` | `next build` emits | Started with | Feature support |
|---|---|---|---|
| not set | The build that `next start` serves | `next start` (the `start` script) | All ✅[^D1-deploying] |
| `'standalone'` | `.next/standalone`: only the files needed for production, including select files in `node_modules`, plus a minimal `server.js`; not `public` or `.next/static` ✅[^D1-output] | `node .next/standalone/server.js` ✅[^D1-output] | All: the Node.js server and the Docker container both support all features ✅[^D1-deploying] |
| `'export'` | An `out` folder with the HTML/CSS/JS assets ✅[^D1-static-exports] | Any web server that can serve static assets ✅[^D1-static-exports] | Limited ✅[^D1-deploying] |

### Features a static export does not support

All rows ✅[^D1-static-exports]. Using one of them with `next dev` results in an error, similar to setting `dynamic = 'error'` in the root layout ✅[^D1-static-exports].

| Feature | Unsupported when |
|---|---|
| Dynamic Routes | `dynamicParams: true`, or no `generateStaticParams()` |
| Route Handlers | They rely on `Request` |
| Cookies | Always |
| Rewrites, Redirects, Headers (the `next.config.js` options) | Always |
| Proxy | Always |
| Incremental Static Regeneration | Always |
| Image Optimization | With the default `loader`; a custom image loader works ✅[^D1-static-exports] |
| Draft Mode | Always |
| Server Actions | Always |
| Intercepting Routes | Always |

### Environment variables

| Variable or file | Read when | Rule |
|---|---|---|
| A variable without the `NEXT_PUBLIC_` prefix | Run time, on the server | Only available in the Node.js environment, not in the browser ✅[^D1-env-vars]; when read during dynamic rendering it is evaluated at run time ✅[^D1-self-hosting] |
| `NEXT_PUBLIC_<NAME>` | Build time | Every `process.env.NEXT_PUBLIC_<NAME>` reference is replaced with the value from the environment where `next build` runs, and is inlined into any JavaScript sent to the browser ✅[^D1-env-vars] |
| `NEXT_PUBLIC_` read through a dynamic lookup (a variable as the key, or `process.env` assigned to a variable first) | — | Not inlined ✅[^D1-env-vars] |
| `NODE_ENV` | — | If unassigned, Next.js assigns `development` for `next dev` and `production` for all other commands; allowed values are `production`, `development` and `test` ✅[^D1-env-vars] |
| `.env`, `.env.production` with `output: 'standalone'` | Build time, and run time as defaults | Copied into `.next/standalone`; `server.js` reads the copies as defaults, and variables set when the server starts take precedence ✅[^D1-output] |
| `.env.local`, `.env.production.local` with `output: 'standalone'` | Build time only | Not copied; their values still apply to build-time work such as prerendered pages and inlined `NEXT_PUBLIC_` variables ✅[^D1-output] |
| `PORT`, `HOSTNAME` | Start of `server.js` | The port and host name the standalone server listens on ✅[^D1-output] |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Build time (`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=… next build`) | A base64-encoded value with a valid AES key length of 16, 24 or 32 bytes; embedded in the build output and used automatically at run time; by default Next.js generates a unique 32-byte key for each build ✅[^D1-self-hosting] |
| `NEXT_DEPLOYMENT_ID` | Build time (`NEXT_DEPLOYMENT_ID=… next build`) | Sets the deployment ID; a non-empty value takes precedence over `deploymentId` in `next.config.js` ✅[^D1-deployment-id] |

### Cache options

| Option or method | Default | Effect |
|---|---|---|
| `cacheHandler` (singular) | The server cache: on the local filesystem of each instance, plus memory ✅[^D1-self-hosting] | `cacheHandler: require.resolve('./cache-handler.js')` names a file that exports a class implementing `get`, `set`, `revalidateTag` and `resetRequestCache`; it covers server cache paths such as ISR, route handlers, patched `fetch`/`unstable_cache` and image optimization ✅[^D1-self-hosting][^D1-platforms] |
| `cacheMaxMemorySize` | 50mb ✅[^D1-self-hosting] | `0` disables the default in-memory caching ✅[^D1-self-hosting] |
| `cacheHandlers` (plural) | An in-memory LRU cache for both `default` (`'use cache'`) and `remote` (`'use cache: remote'`), isolated to each Next.js process and lost on restart ✅[^D1-cache-handlers] | Configures the backends of the `'use cache'` directives ✅[^D1-platforms] |
| `refreshTags()` on a custom handler | — | Called before each request; should sync tag state from shared storage so that every instance learns about invalidations ✅[^D1-self-hosting] |
| `revalidateTag()` without a shared handler | — | Invalidates only the cache of the instance it ran on ✅[^D1-self-hosting] |
| `revalidatePath()` | — | A convenience layer on cache tags: it calls the handler's `revalidateTag` with a special default tag for the page ✅[^D1-self-hosting] |

What a production cache handler must do ✅[^D1-self-hosting]:

| Requirement | Detail |
|---|---|
| Store entries where every instance can reach them | For example Redis; a store inside the process, such as a `Map`, gives each pod its own copy again |
| Bound the store's size | A time-to-live or size-based eviction |
| Serialize entries | Entries can contain `Buffer` (for example `rscData`) and `Map` (for example `segmentData`) values |
| Index entries by tag | Keep the index in the shared store, so a `revalidateTag` call on one instance invalidates the entry on every instance |
| Handle storage errors | Such as timeouts and dropped connections |

`Cache-Control` headers that Next.js sets by itself ✅[^D1-self-hosting]:

| Response | Header | Note |
|---|---|---|
| Truly immutable assets (a hash in the file name) | `public, max-age=31536000, immutable` | Cannot be overridden |
| Dynamically rendered pages, including Draft Mode | `private, no-cache, no-store, max-age=0, must-revalidate` | Prevents user-specific data from being cached |

### Deployment ID and build ID

| Item | Value |
|---|---|
| `deploymentId` | An identifier for the deployment, used for version skew protection and cache busting during rolling deployments; top-level option since `v14.1.4` ✅[^D1-deployment-id] |
| Static asset URLs (JavaScript, CSS, images) | Get `?dpl=<deploymentId>` appended ✅[^D1-deployment-id] |
| Client-side navigation requests | Carry an `x-deployment-id` header ✅[^D1-deployment-id] |
| Navigation responses | Carry an `x-nextjs-deployment-id` header ✅[^D1-deployment-id] |
| The `<html>` element | Gets a `data-dpl-id` attribute ✅[^D1-deployment-id] |
| The `'use cache'` cache key | Uses the deployment ID in place of the build ID ✅[^D1-deployment-id] |
| Several instances of one deployment behind a load balancer | Should all use the same `deploymentId` ✅[^D1-deployment-id] |
| `generateBuildId` | An async function in `next.config.js` that returns the build ID, for example the latest git hash; needed when rebuilding for each environment stage, so that containers get a consistent ID ✅[^D1-build-id] |
| Build ID when `deploymentId` is set | Constant, unless `generateBuildId` is configured ✅[^D1-build-id] |

## [D1] Lookup notes
- **`cacheHandler` and `cacheHandlers` are two options, not a spelling variant.** For ISR and server response caching, use `cacheHandler`; for `'use cache'` entries, use `cacheHandlers` ✅[^D1-platforms].
- **`?dpl=` is for cache busting, not routing.** Next.js does not read the query parameter on incoming requests ✅[^D1-deployment-id].
- **React Compiler build cost: two official wordings.** The upgrade guide says to expect higher compile times in development and during builds, because the React Compiler relies on Babel ✅[^D1-upgrade-16]. The `reactCompiler` reference says builds may be slightly slower than with the default Rust-based compiler, but the impact is small and localized ✅[^D1-react-compiler]. Both are Rank 1 and agree on the direction.
- **"swc-invoked".** react.dev says Next.js users can enable the swc-invoked React Compiler from v15.3.1 ✅[^D1-react-dev]. In Next.js terms the compiler still runs through the Babel plugin, and the SWC step chooses the files it runs on ✅[^D1-react-compiler].
- **Recognizing a Turbopack build.** The Next.js 16 release post shows `next build` printing `▲ Next.js 16 (Turbopack)` followed by one timed line per step, such as `✓ Compiled successfully in 615ms` and `✓ Finished TypeScript in 1114ms` ✅[^D1-blog-16].
- **Excluding files from tracing does not remove the copied env files.** The `.env` copy of the standalone output is separate from file tracing, so `outputFileTracingExcludes` has no effect on it ✅[^D1-output].
- **Standalone output on Windows.** Creating directory symlinks can require elevated privileges or Developer Mode; if standalone generation falls back to a junction point, Windows stores an absolute target and that output is not relocatable ✅[^D1-output].

## [D1] Takeaways
- Port a custom `webpack` config to the `turbopack` key, or pin `--webpack` in the build script, before the first `next build` on 16. [rule-candidate]
- Never read a `NEXT_PUBLIC_` variable through a dynamic key; it is not inlined.
- Set `cacheMaxMemorySize: 0` together with a custom `cacheHandler` when instances must agree. [rule-candidate]
- Keep only non-secret defaults in `.env` and `.env.production` when building the standalone output: both files ship with it.

## [D1] Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] Next.js build outputs and self-hosting
Doc D2: `knowledge/nextjs/build-and-deployment/build-outputs-and-self-hosting.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]

## [D2] Summary
**TL;DR:** `next build` produces one of three things: the input of a Node.js server (`next start`), a self-contained `.next/standalone` folder with its own `server.js`, or a static `out` folder with no server; the Node.js server and a Docker container support all Next.js features, a static export only a limited set ✅[^D2-deploying][^D2-output][^D2-static-exports]. One server process handles every feature correctly ✅[^D2-platforms]. Several instances do not agree by themselves: each keeps its own cache, each build has its own Server Functions encryption key, and clients can meet two versions during a rollout, so a shared cache handler, one encryption key, a deployment ID and unbuffered streaming have to be set up ✅[^D2-self-hosting].
**Use this when:** you choose an output mode, run Next.js on more than one instance or behind nginx or a load balancer, wonder why a value is "frozen" in an image, or see stale pages, failing Server Functions or full page reloads after a deploy.
**Not this doc:** exact option names, defaults and the unsupported-feature list → `nextjs/build-and-deployment/build-and-config-reference.md`; the container steps → `nextjs/build-and-deployment/self-host-with-docker-standalone.md`; the caching directives themselves → `nextjs/data-and-caching/`.

## [D2] Problem
The same `next build` can end up on one server, on many containers behind a load balancer, or on a static file host. On one server nothing needs explaining. With several instances, the Next.js team names three things that must keep working: cached content has to stay synchronized across instances, on-demand revalidation has to propagate, and streaming has to work reliably; it calls these functional requirements, not optimizations ✅[^D2-across-platforms]. With the defaults, the first two do not hold across instances, and the third depends on every proxy in front of the server.

## [D2] Mental model
**Analogy:** one restaurant versus a chain. A single kitchen has one fridge (the cache), one edition of the recipe book (the build) and one pass to the dining room (the response stream). A chain of three branches has to decide who shares a fridge, has to cook from the same edition everywhere while a new edition is being handed out, and has to stop a middleman from holding plates back until the whole table is ready.

**Artifact:** the four settings that correspond to those decisions, each taken from the self-hosting guide and the `output` reference ✅[^D2-self-hosting][^D2-output]:
```js
// next.config.js
module.exports = {
  output: 'standalone',                                 // what the build emits
  cacheHandler: require.resolve('./cache-handler.js'),  // the shared fridge
  cacheMaxMemorySize: 0,                                // no private in-memory copy
  deploymentId: process.env.DEPLOYMENT_VERSION,         // the edition of the recipe book
}
```

## [D2] How it works
Four actors take part:
- **The build** (`next build`) — its job: turn the project into files, via the `output` option.
- **A server instance** — its job: answer requests, via `next start` or the standalone `server.js`.
- **The reverse proxy or load balancer** — its job: spread requests over instances and pass responses on, via its buffering and routing settings.
- **The browser client** — its job: load assets and navigate, via the URLs and headers the server gave it.

1. **The build emits files for one output mode.** With no `output` option, the app is deployed as a Node.js server: the `build` script builds it and the `start` script starts the server ✅[^D2-deploying]. With `output: 'standalone'`, the build also creates `.next/standalone`, which copies only the files needed for a production deployment, including select files in `node_modules`, so it can be deployed without installing `node_modules`; it contains a minimal `server.js` that is used instead of `next start` ✅[^D2-output]. That server does not get the `public` and `.next/static` folders by default, because a CDN (content delivery network) should ideally serve them; once they are copied to `standalone/public` and `standalone/.next/static`, `server.js` serves them automatically ✅[^D2-output]. With `output: 'export'`, the build creates an `out` folder with the HTML/CSS/JS assets, and there is no Next.js server at request time, so all server-rendered content must be generated during the build ✅[^D2-static-exports].
2. **The build freezes public variables.** A variable with the `NEXT_PUBLIC_` prefix is inlined into the JavaScript bundle at build time, with the value from the environment where `next build` runs ✅[^D2-env-vars]. A variable without the prefix stays on the server, and when it is read during dynamic rendering (for example after `await connection()`) it is evaluated at run time, which lets one Docker image be promoted through several environments with different values ✅[^D2-self-hosting].
3. **An instance starts.** If the project has an `instrumentation.ts` in its root (or in `src`), its `register` export is called once when a new Next.js server instance starts and must complete before the server is ready to handle requests; it can be async ✅[^D2-instrumentation].
4. **Each instance caches for itself.** Page caching and ISR (Incremental Static Regeneration, re-generating a static page after it was built) use the same Next.js server cache, which is stored by default on the local filesystem of each server instance, plus an in-memory part; on Kubernetes each pod has its own copy ✅[^D2-self-hosting]. The cache behind the `'use cache'` directives is separate and, without configuration, lives in the memory of each Next.js process and is lost on restart ✅[^D2-cache-handlers]. Two different options replace the two caches: `cacheHandler` (singular) covers server cache paths such as ISR, route handlers, patched `fetch`/`unstable_cache` and image optimization, and `cacheHandlers` (plural) configures the `'use cache'` backends ✅[^D2-platforms].
5. **Invalidation stays local unless the handler shares it.** By default `revalidateTag()` on one instance invalidates only that instance's cache, and the others keep serving stale content until they discover the invalidation on their own; a custom cache handler can implement `refreshTags()`, which is called before each request and should sync tag state from shared storage ✅[^D2-self-hosting].
6. **Instances must be able to read each other's Server Functions.** Next.js encrypts Server Function closure variables before sending them to the client, with a key generated per build by default; with several instances all must use the same key, otherwise one instance cannot decrypt what another encrypted and requests fail with "Failed to find Server Action" errors ✅[^D2-self-hosting].
7. **A rollout puts two versions online at once.** Next.js generates a build ID during `next build` to identify the version being served, and the same build should be used to boot every container ✅[^D2-build-id]. During a rolling deployment some instances run the new version and some the old one ✅[^D2-deployment-id]; this version skew can cause missing JavaScript or CSS files, Server Function IDs from a previous build that the server no longer recognizes, and navigation failures ✅[^D2-self-hosting]. With a `deploymentId` configured, the server tags asset URLs and navigation responses with it, and when the client detects that its deployment ID differs from the server's, it does a hard navigation (a full page reload) instead of a client-side navigation ✅[^D2-deployment-id].
8. **The response has to stream through everything in front.** The self-hosting guide recommends a reverse proxy such as nginx in front of the Next.js server rather than exposing it directly to the internet ✅[^D2-self-hosting]. Behind nginx or a similar proxy, buffering must be disabled to enable streaming, for example by sending the `X-Accel-Buffering: no` header from `headers()` in `next.config.js`; load balancers must support chunked transfer encoding or HTTP/2 streaming, and reverse proxies between them and Next.js must pass chunked responses through without buffering ✅[^D2-self-hosting].

## [D2] Worked example
A vendor tutorial, tested with Next.js 16.4, runs two instances of one build against one shared Redis cache handler ✅[^D2-upstash]:

| Step | Action | Observed |
|---|---|---|
| 1 | `npm run build`, then `npx next start -p 3001 &` and `npx next start -p 3002 &` | Two instances of the same build |
| 2 | Open `http://localhost:3001` | The first load takes about two seconds |
| 3 | Open `http://localhost:3002` | Returns at once with the same `generatedAt` value, computed by the first instance |
| 4 | `curl -X POST http://localhost:3001/api/revalidate` with the tutorial's bearer token: invalidate the tag on one instance | — |
| 5 | Load `http://localhost:3002` | Computes a new value instead of serving the old one |

Steps 3 and 5 are what steps 4 and 5 of "How it works" do not give by default: a shared entry, and an invalidation that reaches the other instance.

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| Several pods with the default cache | Each pod has its own copy; the guide says you can configure the Next.js cache to provide a cache handler and disable in-memory caching to prevent stale data ✅[^D2-self-hosting] | The cache is not shared between pods by default ✅[^D2-self-hosting] |
| No shared cache at all | Features still work correctly on each instance, but revalidation events do not propagate across instances ✅[^D2-platforms] | Each instance maintains its own cache independently ✅[^D2-platforms] |
| A vendor tutorial says instances "stop agreeing" and recompute values the others already computed ✅[^D2-upstash] | Stronger wording than the official guide; the official bound in the row above governs | The tutorial is a Rank 4 source, the platform guide Rank 1 |
| A custom handler that keeps entries in a `Map` | Each pod has its own copy of the cache again ✅[^D2-self-hosting] | The store is inside the process; entries must live where every instance can reach them, such as Redis or an object store ✅[^D2-self-hosting] |
| A custom handler that stores entries outside the process without serializing them | Errors such as `segmentData.get is not a function` or `failed to pipe response` on client-side navigation or prefetch requests ✅[^D2-self-hosting] | An entry can contain `Buffer` and `Map` values that `JSON.stringify`/`JSON.parse` cannot serialize and restore on their own ✅[^D2-self-hosting] |
| Rebuilding for each environment stage | The build IDs differ unless `generateBuildId` returns a consistent ID, for example the latest git hash ✅[^D2-build-id] | The ID is generated per `next build` ✅[^D2-build-id] |
| `deploymentId` set, no `generateBuildId` | Next.js uses a constant build ID, and version skew is detected from the deployment ID instead ✅[^D2-build-id] | The deployment ID takes over the role of the build ID |
| A client reaches an instance of another deployment during a rollout | It reloads rather than navigates ✅[^D2-deployment-id] | Next.js does not read `?dpl=` on incoming requests; a per-deployment value avoids skew only if the host or CDN also routes requests by deployment ✅[^D2-deployment-id] |
| The reload after a detected mismatch | Component state such as `useState` is lost; URL state and local storage persist ✅[^D2-self-hosting] | The page is loaded again from the server |
| Partial Prerendering without streaming support | The static shell and the dynamic content are delivered together after the full render, which eliminates the time-to-first-byte advantage ✅[^D2-self-hosting] | Streaming support is required for it ✅[^D2-self-hosting] |
| A cloud load balancer in front | Some may buffer responses by default ✅[^D2-self-hosting] | Streaming needs every hop to pass chunks through ✅[^D2-self-hosting] |
| A `NEXT_PUBLIC_` value changed after the build | The app no longer responds to the change: one Docker image deployed to several environments keeps the value evaluated at build time ✅[^D2-env-vars] | The value was inlined into the bundle; for run-time values in the browser, set up your own API that provides them to the client ✅[^D2-env-vars] |
| `.env.local` values with standalone output | They apply to build-time work but are not copied; server code at request time sees them only if they are set when the server starts ✅[^D2-output] | Only `.env` and `.env.production` are copied into `.next/standalone` ✅[^D2-output] |
| Stopping an instance | Send `SIGINT` or `SIGTERM` and wait: the server finishes in-flight requests and pending `after()` callbacks before exiting; the guide recommends a drain period of 10 to 30 seconds, and callbacks still running when it ends are lost ✅[^D2-self-hosting] | Pending callbacks are part of what the server finishes before it exits ✅[^D2-self-hosting] |
| A platform integration not built on the public Adapter API | Feature support and compatibility may vary ✅[^D2-deploying] | It is not verified by the Next.js team ✅[^D2-deploying] |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Node.js server (`next build`, `next start`) | Supports all Next.js features; runs on any provider that supports Node.js ✅[^D2-deploying] | All files from the package's `dependencies` have to be installed to run `next start` ✅[^D2-output] |
| Docker container with `output: 'standalone'` | Supports all features; runs on any provider that supports Docker containers, including orchestrators such as Kubernetes ✅[^D2-deploying]; no `node_modules` install in the image ✅[^D2-output] | `public` and `.next/static` must be copied or served by a CDN ✅[^D2-output]; several containers need the shared settings of this doc ✅[^D2-self-hosting] |
| Static export (`output: 'export'`) | Can be hosted on any web server that serves HTML/CSS/JS static assets ✅[^D2-static-exports] | Features that need a Node.js server, or dynamic logic that cannot be computed during the build, are not supported ✅[^D2-static-exports] |
| Platform adapter | The Deployment Adapter API lets a platform customize how the app is built and deployed; verified adapters are open source, run the full Next.js compatibility test suite and are hosted under the Next.js GitHub organization ✅[^D2-deploying] | Feature support varies by adapter ✅[^D2-deploying] |

## [D2] Takeaways
- Build once and promote the same image; read environment-specific values on the server at run time, and treat every `NEXT_PUBLIC_` value as fixed at build time. [rule-candidate]
- Before running a second instance, set a shared cache handler (`cacheHandler` and, for `'use cache'`, `cacheHandlers`), one `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` and a `deploymentId`. [rule-candidate]
- Keep handler entries in a store every instance reaches, serialize `Buffer` and `Map` values, and sync tags in `refreshTags()`.
- Disable response buffering on every hop in front of the server, or streaming and Partial Prerendering lose their benefit. [rule-candidate]
- Choose a static export only when no feature in the unsupported list is needed.

## [D2] Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D3] Next.js Proxy (`proxy.ts`)
Doc D3: `knowledge/nextjs/build-and-deployment/proxy.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]

## [D3] Summary
**TL;DR:** Proxy is the code in `proxy.ts` that Next.js 16 runs before a request is completed; based on the incoming request it can rewrite, redirect, modify request or response headers, or respond directly ✅[^D3-proxy-guide]. It is the renamed `middleware` file, it runs on the `nodejs` runtime only, and its `matcher` decides which paths it sees ✅[^D3-upgrade-16][^D3-proxy-ref]. Use it for routing decisions and optimistic checks; it should not be the only line of defense for data, because most security checks belong as close as possible to the data source ✅[^D3-auth].
**Use this when:** you add or review a `proxy.ts`, write its `matcher`, decide where an authentication or authorization check goes, or assess an app that still protects routes only in `middleware`.
**Not this doc:** the rename steps and codemod of the 15 → 16 upgrade → `nextjs/versions-and-upgrade.md`; running the server that hosts Proxy → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`.

## [D3] Problem
A file that sees every request looks like the natural place for access control, and many apps put their only authorization check there. That check is skipped whenever the request does not pass through Proxy: a `matcher` that excludes the path also skips Server Function calls on that path, and a matcher change or a refactor that moves a Server Function to another route can silently remove Proxy coverage ✅[^D3-proxy-ref]. It was also skipped for every affected app in CVE-2025-29927 (CVE = Common Vulnerabilities and Exposures, the public catalog of security flaws), where authorization checks could be bypassed when they occurred in middleware ✅[^D3-ghsa].

## [D3] Mental model
**Analogy:** Proxy is the reception desk in an office building's lobby. The receptionist looks at each visitor and sends them to a floor, turns them back, or pins a note to their badge. The desk is a good place to redirect people early, but the vault upstairs still has its own lock, because a visitor who comes in through the loading dock never passes the desk.

**Artifact:** the file from the official convention page; it redirects every request under `/about/` to `/home` ✅[^D3-proxy-ref]:
```ts
// proxy.ts, in the project root (or in src/), next to app/ or pages/
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export function proxy(request: NextRequest) {
  return NextResponse.redirect(new URL('/home', request.url))
}

export const config = {
  matcher: '/about/:path*',
}
```

## [D3] How it works
Three actors take part:
- **The Next.js server** — its job: route each request through a fixed chain of steps, via `next.config.js` and the files in the project.
- **The Proxy function** — its job: inspect the request and choose a routing outcome, via the `proxy` export and the `NextResponse` API.
- **The data layer** (Server Functions, Route Handlers, a Data Access Layer) — its job: decide whether this user may read or change this data, via checks that run next to the data.

1. **The file.** `proxy.ts` (or `.js`) sits in the project root, or inside `src`, at the same level as `pages` or `app`; it must export a single function, either as the default export or named `proxy`, and multiple proxies from the same file are not supported ✅[^D3-proxy-ref]. Only one `proxy.ts` file is supported per project; its logic can be split into modules that the file imports ✅[^D3-proxy-guide].
2. **Its place in the chain.** For each request Next.js runs, in order: `headers` from `next.config.js`, `redirects` from `next.config.js`, Proxy, `beforeFiles` rewrites, filesystem routes (`public/`, `_next/static/`, `pages/`, `app/` and so on), `afterFiles` rewrites, dynamic routes, then `fallback` rewrites ✅[^D3-proxy-ref].
3. **Which requests it sees.** Without a `matcher`, Proxy runs on every request, including static files (`_next/static`), image optimizations (`_next/image`) and assets in `public/` ✅[^D3-proxy-ref]. A `matcher` is one path string or an array of them ✅[^D3-proxy-ref]. Each path pattern MUST start with `/`; it can use named parameters (`/about/:path` matches `/about/a` but not `/about/a/c`), modifiers on them (`*` zero or more, `?` zero or one, `+` one or more) or a regular expression in parentheses (`/about/(.*)` is the same as `/about/:path*`), and it is anchored to the start of the path (`/about` matches `/about/team` but not `/blog/about`) ✅[^D3-proxy-ref]. `matcher` values need to be constants so they can be statically analyzed at build time; dynamic values such as variables are ignored ✅[^D3-proxy-ref].
4. **Server Functions.** They are not separate routes in the chain: they are handled as POST requests to the route where they are used, so a matcher that excludes a path also skips Server Function calls on that path ✅[^D3-proxy-ref].
5. **Where it runs.** The `proxy` runtime is `nodejs` and cannot be configured; the `edge` runtime is not supported in `proxy`, and an app that wants to keep `edge` keeps using `middleware` ✅[^D3-upgrade-16]. The `runtime` config option is not available in Proxy files, and setting it throws an error ✅[^D3-proxy-ref]. Proxy is meant to be invoked separately from the render code, so it should not rely on shared modules or globals; information goes from Proxy to the application through headers, cookies, rewrites, redirects or the URL ✅[^D3-proxy-ref].
6. **What it is for.** Common uses are modifying headers for all pages or a subset, rewriting to different pages for A/B tests or experiments, and programmatic redirects based on request properties; for simple redirects the `redirects` configuration in `next.config.ts` comes first ✅[^D3-proxy-guide].
7. **Why authorization must not rest on it.** The Proxy guide says Proxy can help with optimistic checks such as permission-based redirects, but should not be used as a full session-management or authorization solution ✅[^D3-proxy-guide]. The authentication guide recommends creating a Data Access Layer, a module that centralizes data requests and authorization logic, and lists Proxy as optional, for optimistic checks ✅[^D3-auth]. The production checklist says to verify authentication and authorization inside each Server Action, not to rely on Proxy or on layout or page level checks alone, and to move database access to a server-only Data Access Layer ✅[^D3-checklist].
8. **What happened when it did.** CVE-2025-29927 (GitHub Security Advisory GHSA-f82v-jwr5-mffw, severity Critical, score 9.1 on the Common Vulnerability Scoring System) affected `next` from 11.1.4 to before 12.3.5, 13.0.0 to before 13.5.9, 14.0 to before 14.2.25 and 15.0 to before 15.2.3; it is fixed in 12.3.5, 13.5.9, 14.2.25 and 15.2.3, and for 11.x the advisory gives only a workaround: prevent external requests that carry the `x-middleware-subrequest` header from reaching the application ✅[^D3-ghsa]. The post-mortem explains the mechanism: Next.js used that internal header to detect and prevent recursion, and it bypassed the execution of Middleware; self-hosted apps using `next start` and `output: 'standalone'` were impacted, static exports were ruled out because Middleware is not available without a server runtime, and the publisher's own platform was not vulnerable because its routing logic runs in a separate system ✅[^D3-postmortem].

## [D3] Worked example
The artifact above (`matcher: '/about/:path*'`, redirect to `/home`) under five requests. The outcomes follow from the matcher rules and the execution order of the convention page ✅[^D3-proxy-ref]:

| Request | Does Proxy run? | Outcome | Rule |
|---|---|---|---|
| `GET /about/a/b/c` | Yes | Redirect to `/home`, after `headers` and `redirects` from `next.config.js` were applied | `*` means zero or more segments |
| `GET /blog/about` | No | Continues to `beforeFiles` rewrites and the filesystem routes | Patterns are anchored to the start of the path |
| `GET /_next/static/app.js` | No | Served as a filesystem route | A `matcher` is set and this path is outside it; with no `matcher`, Proxy would run here too |
| `POST` of a Server Function used on the page `/about/a` | Yes | The Proxy function runs before the Server Function | A Server Function is a POST to the route where it is used |
| `POST` of a Server Function used on the page `/dashboard` | No | The Server Function runs with no Proxy check at all | A matcher that excludes a path skips its Server Function calls |

The last row is the reason for step 7: the only check that always runs for that function is the one inside it.

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
| No `matcher`, and Proxy redirects unauthenticated requests | Auth logic or redirects can unintentionally block CSS, JS or images from loading ✅[^D3-proxy-ref] | Proxy then runs on static files, image optimizations and `public/` assets too ✅[^D3-proxy-ref] |
| `matcher` built from a variable | The value is ignored ✅[^D3-proxy-ref] | Matchers are analyzed statically at build time ✅[^D3-proxy-ref] |
| The app needs the `edge` runtime | It keeps the deprecated `middleware` file ✅[^D3-upgrade-16] | `proxy` is `nodejs` only ✅[^D3-upgrade-16] |
| `output: 'export'` (static export) | Proxy is not supported ✅[^D3-self-hosting] | It requires access to the incoming request, and a static export has no server ✅[^D3-self-hosting] |
| Slow data fetching, or `use cache` / `use server` inside Proxy | Not intended for slow data fetching; the directives have no effect; `fetch` options such as `cache`, `next.revalidate` and `next.tags` do not cache responses ✅[^D3-proxy-guide] | Proxy does not apply directive transforms; reuse cached data through an external cache or data store, or move the work to a Server Component or Route Handler ✅[^D3-proxy-guide] |
| A session check in Proxy that queries the database | Performance issues ✅[^D3-auth] | Proxy runs on every route, including prefetched routes, so the guide says to read only the session from the cookie there ✅[^D3-auth] |
| A static route that shares data between users (for example content behind a paywall) | Protect it with Proxy ✅[^D3-auth] | Its data is fetched at build time, not at request time, so a Data Access Layer check does not run per request ✅[^D3-auth] |
| "The functionality remains the same" after the rename | True of the logic, per the Proxy guide ✅[^D3-proxy-guide]; not of the runtime | `proxy` cannot run on `edge` ✅[^D3-upgrade-16] |
| Background work started with `event.waitUntil()` | Best effort: it is not retried, and it stops when Proxy reaches its time limit or the server stops ✅[^D3-proxy-ref] | `waitUntil` only extends the Proxy invocation until the promise settles ✅[^D3-proxy-ref] |
| An app on a `next` version inside the CVE-2025-29927 ranges that cannot be patched | Block external requests carrying `x-middleware-subrequest` before they reach Next.js ✅[^D3-ghsa] | That header made the server skip Middleware ✅[^D3-postmortem] |

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Optimistic check in Proxy (read the session cookie, redirect) | Runs on every route, so it centralizes redirect logic and pre-filters unauthorized users; the way to protect static routes ✅[^D3-auth] | Must not query the database; not sufficient alone ✅[^D3-auth] |
| Check in a Data Access Layer, and inside each Server Function | The placement the guides call for: as close as possible to the data source, and inside each Server Function rather than in Proxy alone ✅[^D3-auth][^D3-proxy-ref] | Does not cover static routes whose shared data was fetched at build time ✅[^D3-auth] |

## [D3] Takeaways
- Verify authentication and authorization inside every Server Function and in a server-only Data Access Layer; treat a Proxy check as an early redirect only. [rule-candidate]
- Always give `proxy.ts` a constant `matcher`, and exclude `_next/static`, `_next/image` and public assets when Proxy redirects. [rule-candidate]
- After any matcher change or route move, re-check which Server Functions lost Proxy coverage.
- Keep `next` at or above the fixed versions of CVE-2025-29927 (12.3.5, 13.5.9, 14.2.25, 15.2.3). [rule-candidate]

## [D3] Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D4] Self-hosting Next.js in a container with the standalone output
Doc D4: `knowledge/nextjs/build-and-deployment/self-host-with-docker-standalone.md` · type: how-to · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, Docker 29.9.2, node:24.13.0-slim (Node.js 24.13.0), Windows 11 host with Node.js 24.22.1, headless Edge (Chromium 159)"]

## [D4] Summary
**TL;DR:** Set `output: "standalone"`, build with the three-stage Dockerfile of the official `with-docker` example, and start the container with `node server.js` as the non-root `node` user ✅[^D4-docker-file][^D4-docker-readme]. The pitfalls its sources document are static files (the standalone folder does not contain `public` and `.next/static` until they are copied ✅[^D4-output]) and environment variables (`.env` is kept out of the image, and `NEXT_PUBLIC_` values must exist while the image is built ✅[^D4-docker-readme]).
**Use this when:** you containerize a Next.js 16 app for a container platform or Kubernetes, or a container built from the standalone output returns 404 for assets or `undefined` for an environment variable.
**Not this doc:** why the output modes differ and what several containers must share → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`; the option tables → `nextjs/build-and-deployment/build-and-config-reference.md`.

## [D4] Goal & prerequisites
**End state:** an image named `nextjs-standalone-image` whose container listens on port 3000, runs `node server.js` from the standalone output as the `node` user, and gets its secrets at run time.

**Terms.** The *standalone output* is like a packed suitcase: the build puts only what the trip needs into one folder, `.next/standalone`, instead of shipping the whole wardrobe (`node_modules`); the folder can be deployed without installing `node_modules` ✅[^D4-output]. A *multi-stage build* is a Dockerfile with several `FROM` stages, where a later stage copies files out of an earlier one; the example has three, `dependencies`, `builder` and `runner` ✅[^D4-docker-readme].

**Prerequisites:**
- Docker, and Node.js 20+ according to the example's README ✅[^D4-docker-readme]. The floor that Next.js 16 itself sets is higher, 20.9.0: see `nextjs/versions-and-upgrade.md`.
- The example's `Dockerfile` and `.dockerignore`, from the `with-docker` example in the Next.js repository ✅[^D4-docker-readme].
- A lockfile in the project (`package-lock.json`, `yarn.lock` or `pnpm-lock.yaml`): the Dockerfile picks the package manager from it and exits with "No lockfile found." without one ✅[^D4-docker-file].

The example's base image is `node:24.13.0-slim`, set through the `NODE_VERSION` build argument; the README says to keep that argument on the latest Node.js LTS (long-term support) version ✅[^D4-docker-readme].

## [D4] Steps
1. Turn on the standalone output in `next.config.js` (or `next.config.ts`) ✅[^D4-docker-readme]:
   ```js
   module.exports = {
     output: "standalone",
   };
   ```
2. Copy the example's `Dockerfile` to the project root ✅[^D4-docker-readme].
3. Copy the example's `.dockerignore` to the project root ✅[^D4-docker-readme]. It excludes `.env`, so a local development file is never copied into the build context or the final image ✅[^D4-docker-readme].
4. Check that the `runner` stage is the one below. It sets `NODE_ENV=production`, `PORT=3000` and `HOSTNAME="0.0.0.0"`, copies `public`, `.next/standalone` and `.next/static` from the `builder` stage, switches to the `node` user, exposes port 3000 and starts `node server.js` ✅[^D4-docker-file]:
   ```dockerfile
   FROM node:${NODE_VERSION} AS runner
   WORKDIR /app
   ENV NODE_ENV=production
   ENV PORT=3000
   ENV HOSTNAME="0.0.0.0"
   # 1. static files that the standalone folder does not contain
   COPY --from=builder --chown=node:node /app/public ./public
   # 2. a .next directory that the node user may write to
   RUN mkdir .next
   RUN chown node:node .next
   # 3. the standalone server, then the hashed assets
   COPY --from=builder --chown=node:node /app/.next/standalone ./
   COPY --from=builder --chown=node:node /app/.next/static ./.next/static
   # 4. drop root, then start
   USER node
   EXPOSE 3000
   CMD ["node", "server.js"]
   ```
   The numbered comments are this doc's; the instructions are the example's. The `.next` directory is created and owned by `node` so that the server can write the prerender cache and optimized images at run time ✅[^D4-docker-readme].
5. Only if a `NEXT_PUBLIC_` value must be in the client bundle: declare it in the `builder` stage, before the build step ✅[^D4-docker-readme]:
   ```dockerfile
   ARG NEXT_PUBLIC_SITE_URL
   ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
   ```
6. Build the image ✅[^D4-docker-readme]:
   ```bash
   docker build -t nextjs-standalone-image .
   ```
   With the value of step 5, add `--build-arg NEXT_PUBLIC_SITE_URL=https://example.com` ✅[^D4-docker-readme].
7. Run the container ✅[^D4-docker-readme]:
   ```bash
   docker run -p 3000:3000 nextjs-standalone-image
   ```
8. Pass secrets and other server-only values at run time, never at build time ✅[^D4-docker-readme]:
   ```bash
   docker run -p 3000:3000 -e MY_SECRET=value nextjs-standalone-image
   ```
   Values read on the server at request time (Route Handlers, dynamically rendered Server Components, Server Actions) are read from the environment when the request happens, so they need nothing at build time; the README prefers this wherever it works, because it keeps one image promotable across environments ✅[^D4-docker-readme]. In the lab run this held for a variable without the `NEXT_PUBLIC_` prefix, while a `NEXT_PUBLIC_` variable read in the same server code showed its build-time value (Verify) ✅[^D4-lab].

**The same output without Docker.** After `next build`, copy the two folders into the standalone folder and start the server ✅[^D4-output]:
```bash
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
node .next/standalone/server.js
```
To listen on another port or host name, define `PORT` or `HOSTNAME` before running `server.js`; for example `PORT=8080 HOSTNAME=0.0.0.0 node server.js` starts the server on `http://0.0.0.0:8080` ✅[^D4-output].

**Optional build cache.** The Dockerfile's comments offer `--mount=type=cache,target=/app/.next/cache` on the build step to speed up rebuilds, with a stated cost: `.next/cache/fetch-cache` is then not included in the final image, so cached `fetch` responses from the build are not available at run time ✅[^D4-docker-file].

## [D4] Verify
Each check gives what the sources say must hold, then what this knowledge base's lab run of 2026-12-16 observed. The lab ran steps 1 to 8 as written, with the step 5 lines for a variable named `NEXT_PUBLIC_LAB`, on next 16.5.2 (Turbopack), Docker 29.9.2 and the `node:24.13.0-slim` base image (Node.js 24.13.0), from a Windows 11 host with Node.js 24.22.1; the image built with exit code 0 ✅[^D4-lab]. The lab results are observations on these versions, not general rules.
- List the build output after `next build`: `ls -a .next/standalone .next/standalone/.next`. Expected: no `public` and no `.next/static` inside ✅[^D4-output]. Observed: `.next/standalone` contained `.next`, `node_modules`, `package.json` and `server.js`; `public` and `.next/static` were not inside ✅[^D4-lab].
- Check the container's user: `docker exec <container> id`. Expected: the `node` user of step 4. Observed: `uid=1000(node) gid=1000(node) groups=1000(node)`, with `/app/.next` owned by `node` and `/app` itself by `root` ✅[^D4-lab].
- Open `http://localhost:3000` in a browser, the README's own check after `docker run` ✅[^D4-docker-readme]. Expected: the app's page, with its CSS, JavaScript and `public` files, because `server.js` serves `public` and `.next/static` automatically once they are in place ✅[^D4-output]. Observed with `curl -i` against the container ✅[^D4-lab]:
  - `/` (a prerendered page): 200, `text/html`, `Cache-Control: s-maxage=31536000`.
  - `/lab.txt` (a file from `public`): 200, `Cache-Control: public, max-age=0`.
  - One `.css` and one `.js` file under `/_next/static/chunks/`: 200, `Cache-Control: public, max-age=31536000, immutable`.
- Counter-check: build a second image from the same Dockerfile without the two `COPY` lines for `public` and `.next/static`. Expected: 404 for the files they carry ✅[^D4-output]. Observed: `/` still returned 200; `/lab.txt` returned 404 with the HTML not-found page; the same two chunk URLs returned 404 with `text/plain`; the container log had no line about it ✅[^D4-lab].
- Start the container with `-e MY_SECRET=value` and read `process.env.MY_SECRET` in a Route Handler or a dynamically rendered Server Component. Expected: `value`, because such code reads the environment when the request happens ✅[^D4-docker-readme]. Observed with a variable named `LAB_SERVER_VALUE`, absent at build time and passed as `-e LAB_SERVER_VALUE=run-time-server-value`: a dynamically rendered page and a Route Handler both returned `run-time-server-value` ✅[^D4-lab].
- Build with one `NEXT_PUBLIC_` value and run with another. Expected: the browser shows the build's value, because it was inlined while `next build` ran ✅[^D4-docker-readme]. Observed with `--build-arg NEXT_PUBLIC_LAB=build-time-value` and `docker run -e NEXT_PUBLIC_LAB=run-time-value`: 1 file under `/app/.next/static` contained `build-time-value` and 0 contained `run-time-value`, and the browser showed `build-time-value` after hydration ✅[^D4-lab]. Server code showed `build-time-value` as well (a dynamically rendered Server Component and a Route Handler), although `echo $NEXT_PUBLIC_LAB` inside the container printed `run-time-value` ✅[^D4-lab].
- Inspect what shipped: any env file that was present in the build context is in `.next/standalone` and therefore in the image ✅[^D4-docker-readme]. Expected with the example's `.dockerignore`: no `.env` there. Observed: no env file in the container's `/app` ✅[^D4-lab].
- Do not check a standalone build with `next start`. Observed on a build with `output: 'standalone'`: `next start` printed `⚠ "next start" does not work with "output: standalone" configuration. Use "node .next/standalone/server.js" instead.`; the server still answered requests ✅[^D4-lab].

Not run in the lab: the `cp` commands of "The same output without Docker", the `PORT` and `HOSTNAME` overrides, the optional build cache mount, and the Alpine base image of the Troubleshooting table.

## [D4] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Everything under `_next/` and files from `public` return 404 when running `node .next/standalone/server.js`; reported on 15.1.1-canary.18 and closed as not planned, as expected behaviour according to the docs ✅[^D4-issue-74275]. In the lab run on 16.5.2 the page itself still returned 200 while a `public` file and the chunks returned 404, with nothing in the container log ✅[^D4-lab] | The standalone output does not copy `public` or `.next/static` by default ✅[^D4-output] | Copy both folders (the `COPY` lines of step 4, or the `cp` command above), or serve them from a CDN (content delivery network) ✅[^D4-output] |
| A value from `.env` is `undefined` inside the container, although the same code works with `next build && next start` locally ✅[^D4-docker-readme] | The example's `.dockerignore` excludes `.env` ✅[^D4-docker-readme] | Pass it at run time (step 8), or put non-secret defaults in `.env.production`, which is intentionally not ignored ✅[^D4-docker-readme] |
| A `NEXT_PUBLIC_` value is missing or the same in every environment | It is inlined into the JavaScript sent to the browser, so it has to be present while `next build` runs ✅[^D4-docker-readme]; after the build the app no longer responds to changes of it ✅[^D4-env-vars]. In the lab run, server code (a dynamically rendered Server Component and a Route Handler) showed the build-time value too, while the container's environment held another one ✅[^D4-lab] | Pass it as a build argument (steps 5 and 6) ✅[^D4-docker-readme]; for a value that must differ per environment at run time, serve it from your own API ✅[^D4-env-vars] |
| A credential can be read from the image | Secrets passed as build arguments are recoverable from the image history; an env file present in the build context is copied into `.next/standalone`, ships inside the image and is readable by anyone who can pull it ✅[^D4-docker-readme] | Never pass secrets as build arguments; keep credentials out of committed env files and pass them at run time ✅[^D4-docker-readme]. To remove copied files after the build: `rm -f .next/standalone/.env .next/standalone/.env.production`, then set every variable the server needs at run time ✅[^D4-output] |
| Issues with some npm packages after switching the base image to Alpine | Alpine uses musl libc, the slim image glibc; the README chose slim for compatibility and names Alpine only for images where size is critical and the dependencies were tested ✅[^D4-docker-readme] | Stay on the `slim` tag, or test all dependencies on Alpine first ✅[^D4-docker-readme] |
| Stale pages, failing Server Functions or full reloads once a second container runs | Per-instance caches, per-build encryption keys and version skew ✅[^D4-self-hosting] | See `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` |

## [D4] Takeaways
- Use the official three-stage Dockerfile as the base and keep its non-root `USER node` and the writable `.next` directory. [rule-candidate]
- Keep `.env` in `.dockerignore`; pass secrets with `-e` or the platform's environment settings at run time, never as build arguments. [rule-candidate]
- Treat `NEXT_PUBLIC_` values as build inputs: one build argument per value, one image per distinct value.
- When assets return 404 from a standalone server, check the two copied folders before anything else.

## [D4] Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D5] Next.js versions, support policy and the 15 to 16 upgrade
Doc D5: `knowledge/nextjs/versions-and-upgrade.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]

## [D5] Summary
**TL;DR:** On 2026-12-16, Next.js 16.x is the Active LTS (long-term support) line and 15.x is in Maintenance LTS, with security releases for 15 published through Jan. 31, 2027 ✅[^D5-support-policy]. Next.js 16 needs Node.js 20.9.0 and TypeScript 5.1.0 at least ✅[^D5-upgrade-16]. The upgrade from 15 has a codemod; four of its changes fail a build or change behaviour without one: Turbopack as the default bundler, the `middleware` → `proxy` rename with its `nodejs`-only runtime, the removal of synchronous request APIs, and the removal of `next lint` ✅[^D5-upgrade-16].
**Use this when:** you decide which Next.js major to run in production, check whether a Node.js or TypeScript version is enough, plan or review a 15 → 16 upgrade, or a 16 build fails on a project that worked on 15.
**Not this doc:** the bundler flags and the `reactCompiler` option in full → `nextjs/build-and-deployment/build-and-config-reference.md`; what `proxy.ts` does → `nextjs/build-and-deployment/proxy.md`.

## [D5] Scope
The Next.js release channels and support phases as the support policy page stated them on 2026-12-16, the minimum versions of Next.js 16, and the 15 → 16 changes that this knowledge base's build-and-deployment research recorded from the official upgrade guide at tag v16.5.2, each with what to do. The upgrade guide lists more changes than this (for example to caching APIs, `sitemap` and image generation parameters); they are outside this catalog. Terms:
- **LTS (long-term support)**: a release line the publisher keeps patching, like a car model that is no longer redesigned but still gets recalls fixed. Example: 15.x gets security releases while 16.x gets the new features.
- **Canary**: the daily pre-release channel, like a test kitchen whose dishes are not yet on the menu. Example: the codemod package is run as `@next/codemod@canary`.
- **Codemod**: a script that rewrites source code mechanically, like find-and-replace that understands the code. Example: renaming `middleware.ts` to `proxy.ts` and its exported function.
- **Version skew**, **bundler** and the config options named below are explained in the docs under Related.

## [D5] Catalog
### Release channels and support phases

| Channel or phase | What it gets | Rule |
|---|---|---|
| Canary | New versions published daily | Not recommended for production traffic ✅[^D5-support-policy] |
| Active LTS | New features, regular bug fixes, performance improvements and security patches | A major stays here until the next major is released ✅[^D5-support-policy] |
| Maintenance LTS | Only critical bug fixes and essential security updates | Starts when a new major is released; lasts for two years following the major's initial release ✅[^D5-support-policy] |
| Outside the policy | Patches only in rare circumstances, depending on the severity of the bug | — ✅[^D5-support-policy] |

The support policy "highly encourage[s]" serving production applications with either the latest Active or Maintenance LTS release, and does not recommend serving production traffic from canary versions ✅[^D5-support-policy].

### Supported versions on 2026-12-16

| Major | Phase | Released | Note |
|---|---|---|---|
| 16.x | Active LTS | Oct. 21, 2025 | ✅[^D5-support-policy] |
| 15.x | Maintenance LTS | Oct. 21, 2024 | Extended beyond its original end date of Oct. 21, 2026: security releases continue through Jan. 31, 2027 ✅[^D5-support-policy] |
| 14.x and older | Unsupported | 14.x: Oct. 26, 2023 | ✅[^D5-support-policy] |

### Minimum versions for Next.js 16

| Requirement | Minimum | Note |
|---|---|---|
| Node.js | `20.9.0` (LTS) | Node.js 18 is no longer supported ✅[^D5-upgrade-16] |
| TypeScript | `5.1.0` | ✅[^D5-upgrade-16] |
| Browsers | Chrome 111+, Edge 111+, Firefox 111+, Safari 16.4+ | ✅[^D5-upgrade-16] |

### Upgrade commands

| Command | What it does |
|---|---|
| `npx @next/codemod@canary upgrade latest` | Updates `next.config.js` to the new `turbopack` configuration, migrates `next lint` to the ESLint CLI (command-line interface), migrates `middleware` to `proxy`, removes the `unstable_` prefix from stabilized APIs and removes the `experimental_ppr` Route Segment Config ✅[^D5-upgrade-16] |
| `npx @next/codemod@canary next-async-request-api .` | Migrates synchronous `params`, `searchParams`, `cookies()`, `headers()` and `draftMode()` access; needed in addition, because the `upgrade` codemod does not run every migration codemod ✅[^D5-upgrade-16] |
| `npx @next/codemod@canary middleware-to-proxy .` | Renames the file and the function from `middleware` to `proxy` ✅[^D5-proxy-ref] |
| `npx @next/codemod@canary next-lint-to-eslint-cli .` | Migrates from `next lint` to the ESLint CLI ✅[^D5-upgrade-16] |

### Changes from 15 to 16

| Area | Change | What to do |
|---|---|---|
| Bundler | Turbopack is stable and used by default with `next dev` and `next build` ✅[^D5-upgrade-16] | Remove `--turbopack` from the scripts ✅[^D5-upgrade-16] |
| Bundler | With a custom `webpack` configuration, `next build` fails ✅[^D5-upgrade-16] | Migrate the config to Turbopack-compatible options, build with `--turbopack` to ignore it, or keep Webpack with `--webpack` ✅[^D5-upgrade-16] |
| Bundler config | `experimental.turbopack` moves to the top-level `turbopack` key ✅[^D5-upgrade-16] | Move the block; the `upgrade` codemod does it ✅[^D5-upgrade-16] |
| React Compiler | `reactCompiler` is promoted from `experimental` to stable; it is not enabled by default ✅[^D5-upgrade-16] | Optional: nothing changes unless the option is set |
| Proxy | The `middleware` filename is deprecated and renamed to `proxy`; the named export `middleware` is deprecated too ✅[^D5-upgrade-16] | Rename the file to `proxy.ts` and the function to `proxy`, by hand or with the codemod ✅[^D5-upgrade-16] |
| Proxy runtime | The `proxy` runtime is `nodejs` and cannot be configured; `edge` is not supported in `proxy` ✅[^D5-upgrade-16] | To keep the `edge` runtime, keep using `middleware` ✅[^D5-upgrade-16] |
| Config flags | Flags that contained `middleware` are renamed, for example `skipMiddlewareUrlNormalize` → `skipProxyUrlNormalize` ✅[^D5-upgrade-16] | Rename them; the version 16 codemod updates these flags too ✅[^D5-upgrade-16] |
| Request APIs | Synchronous access to `cookies`, `headers`, `draftMode`, `params` and `searchParams` is fully removed; version 15 had allowed it as temporary compatibility ✅[^D5-upgrade-16] | `await` them; run the `next-async-request-api` codemod ✅[^D5-upgrade-16] |
| Parallel routes | All parallel route slots require an explicit `default.js`; builds fail without them ✅[^D5-upgrade-16] | Add a `default.js` that calls `notFound()` or returns `null` to keep the previous behaviour ✅[^D5-upgrade-16] |
| Linting | The `next lint` command is removed, and `next build` no longer runs linting ✅[^D5-upgrade-16] | Use Biome or ESLint directly ✅[^D5-upgrade-16] |
| Runtime config | `serverRuntimeConfig` and `publicRuntimeConfig` are removed ✅[^D5-upgrade-16] | Use environment variables instead ✅[^D5-upgrade-16] |
| AMP | All AMP (Accelerated Mobile Pages) APIs and configuration are removed ✅[^D5-upgrade-16] | Remove the `amp` configuration and `next/amp` usage ✅[^D5-upgrade-16] |
| Images | `images.minimumCacheTTL` default: 60 seconds → 4 hours (14400 seconds) ✅[^D5-upgrade-16] | Set a lower value, for example `60`, to get the previous behaviour ✅[^D5-upgrade-16] |
| Images | `images.qualities` default: all qualities → only `[75]` ✅[^D5-upgrade-16] | List every quality level the app uses in `images.qualities` ✅[^D5-upgrade-16] |
| Images | `images.maximumRedirects` default: unlimited → 3 ✅[^D5-upgrade-16] | Set the option if the image sources need another limit |
| Images | Optimizing images from local IP addresses is blocked by default ✅[^D5-upgrade-16] | Set `images.dangerouslyAllowLocalIP` to `true` only for private networks ✅[^D5-upgrade-16] |

## [D5] Lookup notes
- **"Automated" does not mean complete.** The Next.js 16 release post presents `npx @next/codemod@canary upgrade latest` as the automated upgrade CLI, and sends readers to the upgrade guide for cases where the codemod cannot fully migrate the code ✅[^D5-blog-16]. The guide names one such case: the `upgrade` codemod does not run every migration codemod, so code with synchronous request API access also needs `next-async-request-api` ✅[^D5-upgrade-16].
- **Maintenance LTS updates can break.** For Maintenance LTS versions, updates land as semver-minor releases even if they are breaking changes ✅[^D5-support-policy]; "semver" is semantic versioning, the major.minor.patch numbering scheme.
- **Node.js "20+" versus 20.9.0.** The official Docker example's README lists Node.js 20+ as a prerequisite ✅[^D5-docker-readme]; the upgrade guide's minimum, 20.9.0, governs ✅[^D5-upgrade-16].
- **"The functionality remains the same."** The Proxy guide says this of the rename ✅[^D5-proxy-guide]. It holds for the logic, not for the runtime row above.
- **Security floor on the old lines.** An app that stays on 15 for now should be at 15.2.3 or later, the release that fixes the middleware authorization bypass CVE-2025-29927 (CVE = Common Vulnerabilities and Exposures, the public catalog that numbers security flaws) ✅[^D5-ghsa]; details in `nextjs/build-and-deployment/proxy.md`.
- **Where one team's upgrade hurt (Rank 4, one write-up).** A `webpack()` function in `next.config` is the main migration risk: common needs such as SVG loaders and aliases have Turbopack equivalents under the `turbopack` key, but plugins that hook into webpack internals do not ✅[^D5-intersol]. With `next lint` gone, CI (continuous integration) has to call ESLint as a separate step, otherwise linting silently stops happening ✅[^D5-intersol]. A `quality` prop that is not in `images.qualities` is coerced to the nearest allowed value ✅[^D5-intersol].
- **React Compiler and build time.** Enabling `reactCompiler` raises compile times; the two official wordings are compared in `nextjs/build-and-deployment/build-and-config-reference.md`.

## [D5] Takeaways
- Run production on the latest Active or Maintenance LTS release, as the support policy encourages, and not on canary. [rule-candidate]
- Before upgrading to 16, raise Node.js to 20.9.0 or later in local, CI and container images, and TypeScript to 5.1.0 or later. [rule-candidate]
- Run the `upgrade` codemod, then the `next-async-request-api` codemod; the first does not include the second.
- After the upgrade, add an explicit lint step to CI and decide between porting the `webpack` config and pinning `--webpack`. [rule-candidate]
- Re-check image behaviour (cache lifetime, allowed qualities, redirects, local sources): four defaults changed without a compile error.

## [D5] Verification status
- Verified: 58 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `nextjs/build-and-deployment/build-and-config-reference.md`
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- [Deploying](https://nextjs.org/docs/app/getting-started/deploying) — Next.js docs, 2026. Rank 1. Backs: feature support per deployment option. [^D1-deploying]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: run-time env vars, cache options, handler requirements, encryption key, `Cache-Control` headers. [^D1-self-hosting]
- [Static Exports (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/static-exports.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `output: 'export'`, unsupported features. [^D1-static-exports]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: Turbopack default and flags, `turbopack` key, React Compiler status and cost. [^D1-upgrade-16]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, `server.js`, env files, Windows note. [^D1-output]
- [reactCompiler (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/reactCompiler.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: how the compiler runs, setup, annotation mode, memoization option. [^D1-react-compiler]
- [deploymentId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/deploymentId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: deployment ID mechanics and limits. [^D1-deployment-id]
- [generateBuildId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/generateBuildId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: build ID, consistent IDs across containers. [^D1-build-id]
- [cacheHandlers (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheHandlers.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: default `'use cache'` handlers, per-process cache. [^D1-cache-handlers]
- [Environment Variables (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/environment-variables.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `NEXT_PUBLIC_` inlining, dynamic lookups, `NODE_ENV`. [^D1-env-vars]
- [Next.js 16](https://nextjs.org/blog/next-16) — Next.js blog, 2025. Rank 1. Backs: build output example. [^D1-blog-16]
- [Deploying Next.js to different platforms](https://nextjs.org/docs/app/guides/deploying-to-platforms) — Next.js docs, 2026. Rank 1. Backs: `cacheHandler` vs `cacheHandlers`. [^D1-platforms]
- [Introduction – React (React Compiler)](https://react.dev/learn/react-compiler/introduction) — React docs, 2025. Rank 1. Backs: what the React Compiler is, swc-invoked in Next.js. [^D1-react-dev]

### D2: `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- [Deploying](https://nextjs.org/docs/app/getting-started/deploying) — Next.js docs, 2026. Rank 1. Backs: deployment options and their feature support, adapters. [^D2-deploying]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: run-time env vars, the server cache, cache handler requirements, encryption key, version skew, reverse proxy and streaming, graceful shutdown. [^D2-self-hosting]
- [Static Exports (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/static-exports.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `output: 'export'`, the `out` folder, no server at request time. [^D2-static-exports]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, `server.js`, the two folders, env files. [^D2-output]
- [instrumentation.js (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/instrumentation.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and `register`. [^D2-instrumentation]
- [deploymentId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/deploymentId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: rolling deployments, mismatch detection, the limit of `?dpl=`. [^D2-deployment-id]
- [generateBuildId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/generateBuildId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: build ID, consistent IDs across containers, constant build ID with `deploymentId`. [^D2-build-id]
- [cacheHandlers (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheHandlers.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the default `'use cache'` cache is per process and lost on restart. [^D2-cache-handlers]
- [Environment Variables (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/environment-variables.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `NEXT_PUBLIC_` inlining and its consequences. [^D2-env-vars]
- [Deploying Next.js to different platforms](https://nextjs.org/docs/app/guides/deploying-to-platforms) — Next.js docs, 2026. Rank 1. Backs: one process handles every feature, behaviour without a shared cache, `cacheHandler` vs `cacheHandlers`. [^D2-platforms]
- [Next.js Across Platforms: Adapters, OpenNext, and Our Commitments](https://nextjs.org/blog/nextjs-across-platforms) — Next.js blog, 2026. Rank 4. Backs: multi-instance requirements. [^D2-across-platforms]
- [Self-hosted Next.js caching with Upstash Redis](https://upstash.com/docs/redis/tutorials/nextjs_self_hosted_caching) — Upstash, 2026. Rank 4. Backs: two-instance shared cache test. [^D2-upstash]

### D3: `nextjs/build-and-deployment/proxy.md`
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and its exports, execution order, matcher rules, Server Functions as POST requests, the `runtime` option, `waitUntil`, the example file. [^D3-proxy-ref]
- [Proxy (Getting Started)](https://nextjs.org/docs/app/getting-started/proxy) — Next.js docs, 2026. Rank 1. Backs: what Proxy is, use cases, limitations, one file per project, the rename note. [^D3-proxy-guide]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: Proxy is not supported with a static export. [^D3-self-hosting]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the rename, the `nodejs` runtime, `edge` staying on `middleware`. [^D3-upgrade-16]
- [How to implement authentication in Next.js](https://nextjs.org/docs/app/guides/authentication) — Next.js docs, 2026. Rank 1. Backs: Data Access Layer, Proxy as an optional optimistic check, static routes, no database checks in Proxy. [^D3-auth]
- [Authorization Bypass in Next.js Middleware (GHSA-f82v-jwr5-mffw)](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) — Vercel / Next.js, 2025. Rank 1. Backs: CVE-2025-29927 impact, versions, severity, workaround. [^D3-ghsa]
- [How to optimize your Next.js application for production](https://nextjs.org/docs/app/guides/production-checklist) — Next.js docs, 2026. Rank 1. Backs: authorization inside each Server Action. [^D3-checklist]
- [Postmortem on Next.js Middleware bypass](https://nextjs.org/blog/cve-2025-29927) — Vercel, 2025. Rank 4. Backs: CVE mechanism and who was affected. [^D3-postmortem]

### D4: `nextjs/build-and-deployment/self-host-with-docker-standalone.md`
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run A; raw output in `out/A-*.txt` and `out/B-D1-next-start-log.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, built on Windows 11 with Node.js 24.22.1 and as an image from `node:24.13.0-slim` (Node.js 24.13.0) with Docker 29.9.2, checked with curl and headless Edge (Chromium 159). It showed what `.next/standalone` contained, the container's user, the status codes and `Cache-Control` headers with and without the two `COPY` lines, the build-time and run-time values of two environment variables, and the `next start` warning. [^D4-lab]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: what several instances need. [^D4-self-hosting]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, the copy commands, `PORT` and `HOSTNAME`, removing copied env files. [^D4-output]
- [Environment Variables (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/environment-variables.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `NEXT_PUBLIC_` values fixed after the build. [^D4-env-vars]
- [with-docker Dockerfile (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/Dockerfile) — Vercel / Next.js, 2026. Rank 1. Backs: the runner stage, lockfile detection, the optional build cache mount. [^D4-docker-file]
- [with-docker README (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/README.md) — Vercel / Next.js, 2026. Rank 1. Backs: setup steps, build and run commands, env handling, writable `.next`, base image, Node.js prerequisite. [^D4-docker-readme]
- [output standalone breaks serving static from public and everything in _next/* (issue 74275)](https://github.com/vercel/next.js/issues/74275) — GitHub issue, 2024. Rank 6. Backs: missing static files in standalone. [^D4-issue-74275]

### D5: `nextjs/versions-and-upgrade.md`
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the `middleware-to-proxy` codemod. [^D5-proxy-ref]
- [Proxy (Getting Started)](https://nextjs.org/docs/app/getting-started/proxy) — Next.js docs, 2026. Rank 1. Backs: the rename note. [^D5-proxy-guide]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: requirements, Turbopack, React Compiler, proxy rename, removals, image defaults, codemods. [^D5-upgrade-16]
- [Next.js 16](https://nextjs.org/blog/next-16) — Vercel (Next.js team), 2025. Rank 1. Backs: Lookup notes, the upgrade codemod as the automated path. [^D5-blog-16]
- [Support Policy](https://nextjs.org/support-policy) — Next.js, 2026. Rank 1. Backs: canary, Active and Maintenance LTS, supported versions. [^D5-support-policy]
- [Authorization Bypass in Next.js Middleware (GHSA-f82v-jwr5-mffw)](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) — Vercel / Next.js, 2025. Rank 1. Backs: the fixed version on the 15.x line. [^D5-ghsa]
- [with-docker README (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/README.md) — Vercel / Next.js, 2026. Rank 1. Backs: Node.js prerequisite of the example. [^D5-docker-readme]
- [Next.js 16 in Production: What Actually Changed and How to Upgrade](https://www.intersol.si/articles/nextjs-16-in-production) — Intersol, 2026. Rank 4. Backs: upgrade risks seen in practice. [^D5-intersol]
