---
schema: knowledge-doc/v1
type: concept
topic: nextjs/build-and-deployment
status: verified
applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, self-hosting, standalone, static-export, environment-variables, cache-handler, version-skew, deployment-id, streaming, instrumentation]
derived-from: [nextjs/build-and-deployment/build-and-deployment-deep-dive.md]
ranked-sources: true
---

# Next.js build outputs and self-hosting

## Summary
**TL;DR:** `next build` produces one of three things: the input of a Node.js server (`next start`), a self-contained `.next/standalone` folder with its own `server.js`, or a static `out` folder with no server; the Node.js server and a Docker container support all Next.js features, a static export only a limited set ✅[^deploying][^output][^static-exports]. One server process handles every feature correctly ✅[^platforms]. Several instances do not agree by themselves: each keeps its own cache, each build has its own Server Functions encryption key, and clients can meet two versions during a rollout, so configure shared caching for consistent cache state. All instances must use the same Server Functions encryption key; configure a deployment ID for rollout version-skew protection and disable proxy buffering when streaming ✅[^self-hosting].
**Use this when:** you choose an output mode, run Next.js on more than one instance or behind nginx or a load balancer, wonder why a value is "frozen" in an image, or see stale pages, failing Server Functions or full page reloads after a deploy.
**Not this doc:** exact option names, defaults and the unsupported-feature list → `nextjs/build-and-deployment/build-and-config-reference.md`; the container steps → `nextjs/build-and-deployment/self-host-with-docker-standalone.md`; the caching directives themselves → `nextjs/data-and-caching/`.

## Problem
The same `next build` can end up on one server, on many containers behind a load balancer, or on a static file host. On one server nothing needs explaining. With several instances, the Next.js team names three things that must keep working: cached content has to stay synchronized across instances, on-demand revalidation has to propagate, and streaming has to work reliably; it calls these functional requirements, not optimizations ✅[^across-platforms]. With the defaults, the first two do not hold across instances, and the third depends on every proxy in front of the server.

## Mental model
**Analogy:** one restaurant versus a chain. A single kitchen has one fridge (the cache), one edition of the recipe book (the build) and one pass to the dining room (the response stream). A chain of three branches has to decide who shares a fridge, has to cook from the same edition everywhere while a new edition is being handed out, and has to stop a middleman from holding plates back until the whole table is ready.

**Artifact:** the four settings that correspond to those decisions, each taken from the self-hosting guide and the `output` reference ✅[^self-hosting][^output]:
```js
// next.config.js
module.exports = {
  output: 'standalone',                                 // what the build emits
  cacheHandler: require.resolve('./cache-handler.js'),  // the shared fridge
  cacheMaxMemorySize: 0,                                // no private in-memory copy
  deploymentId: process.env.DEPLOYMENT_VERSION,         // the edition of the recipe book
}
```

## How it works
Four actors take part:
- **The build** (`next build`) — its job: turn the project into files, via the `output` option.
- **A server instance** — its job: answer requests, via `next start` or the standalone `server.js`.
- **The reverse proxy or load balancer** — its job: spread requests over instances and pass responses on, via its buffering and routing settings.
- **The browser client** — its job: load assets and navigate, via the URLs and headers the server gave it.

1. **The build emits files for one output mode.** With no `output` option, the app is deployed as a Node.js server: the `build` script builds it and the `start` script starts the server ✅[^deploying]. With `output: 'standalone'`, the build also creates `.next/standalone`, which copies only the files needed for a production deployment, including select files in `node_modules`, so it can be deployed without installing `node_modules`; it contains a minimal `server.js` that is used instead of `next start` ✅[^output]. That server does not get the `public` and `.next/static` folders by default, because a CDN (content delivery network) should ideally serve them; once they are copied to `standalone/public` and `standalone/.next/static`, `server.js` serves them automatically ✅[^output]. With `output: 'export'`, the build creates an `out` folder with the HTML/CSS/JS assets, and there is no Next.js server at request time, so all server-rendered content must be generated during the build ✅[^static-exports].
2. **The build freezes public variables.** A variable with the `NEXT_PUBLIC_` prefix is inlined into the JavaScript bundle at build time, with the value from the environment where `next build` runs ✅[^env-vars]. A variable without the prefix stays on the server, and when it is read during dynamic rendering (for example after `await connection()`) it is evaluated at run time, which lets one Docker image be promoted through several environments with different values ✅[^self-hosting].
3. **An instance starts.** If the project has an `instrumentation.ts` in its root (or in `src`), its `register` export is called once when a new Next.js server instance starts and must complete before the server is ready to handle requests; it can be async ✅[^instrumentation].
4. **Each instance caches for itself.** Page caching and ISR (Incremental Static Regeneration, re-generating a static page after it was built) use the same Next.js server cache, which is stored by default on the local filesystem of each server instance, plus an in-memory part; on Kubernetes each pod has its own copy ✅[^self-hosting]. The cache behind the `'use cache'` directives is separate and, without configuration, lives in the memory of each Next.js process and is lost on restart ✅[^cache-handlers]. Two different options replace the two caches: `cacheHandler` (singular) covers server cache paths such as ISR, route handlers, patched `fetch`/`unstable_cache` and image optimization, and `cacheHandlers` (plural) configures the `'use cache'` backends ✅[^platforms].
5. **Invalidation stays local unless the handler shares it.** By default `revalidateTag()` on one instance invalidates only that instance's cache, and the others keep serving stale content until they discover the invalidation on their own; a custom cache handler can implement `refreshTags()`, which is called before each request and should sync tag state from shared storage ✅[^self-hosting].
6. **Instances must be able to read each other's Server Functions.** Next.js encrypts Server Function closure variables before sending them to the client, with a key generated per build by default; with several instances all must use the same key, otherwise one instance cannot decrypt what another encrypted and requests fail with "Failed to find Server Action" errors ✅[^self-hosting].
7. **A rollout puts two versions online at once.** Next.js generates a build ID during `next build` to identify the version being served, and the same build should be used to boot every container ✅[^build-id]. During a rolling deployment some instances run the new version and some the old one ✅[^deployment-id]; this version skew can cause missing JavaScript or CSS files, Server Function IDs from a previous build that the server no longer recognizes, and navigation failures ✅[^self-hosting]. With a `deploymentId` configured, the server tags asset URLs and navigation responses with it, and when the client detects that its deployment ID differs from the server's, it does a hard navigation (a full page reload) instead of a client-side navigation ✅[^deployment-id].
8. **The response has to stream through everything in front.** The self-hosting guide recommends a reverse proxy such as nginx in front of the Next.js server rather than exposing it directly to the internet ✅[^self-hosting]. Behind nginx or a similar proxy, buffering must be disabled to enable streaming, for example by sending the `X-Accel-Buffering: no` header from `headers()` in `next.config.js`; load balancers must support chunked transfer encoding or HTTP/2 streaming, and reverse proxies between them and Next.js must pass chunked responses through without buffering ✅[^self-hosting].

## Worked example
A vendor tutorial, tested with Next.js 16.4, runs two instances of one build against one shared Redis cache handler ✅[^upstash]:

| Step | Action | Observed |
|---|---|---|
| 1 | `npm run build`, then `npx next start -p 3001 &` and `npx next start -p 3002 &` | Two instances of the same build |
| 2 | Open `http://localhost:3001` | The first load takes about two seconds |
| 3 | Open `http://localhost:3002` | Returns at once with the same `generatedAt` value, computed by the first instance |
| 4 | `curl -X POST http://localhost:3001/api/revalidate` with the tutorial's bearer token: invalidate the tag on one instance | — |
| 5 | Load `http://localhost:3002` | Computes a new value instead of serving the old one |

Steps 3 and 5 are what steps 4 and 5 of "How it works" do not give by default: a shared entry, and an invalidation that reaches the other instance.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Several pods with the default cache | Each pod has its own copy; the guide says you can configure the Next.js cache to provide a cache handler and disable in-memory caching to prevent stale data ✅[^self-hosting] | The cache is not shared between pods by default ✅[^self-hosting] |
| No shared cache at all | Features still work correctly on each instance, but revalidation events do not propagate across instances ✅[^platforms] | Each instance maintains its own cache independently ✅[^platforms] |
| A vendor tutorial says instances "stop agreeing" and recompute values the others already computed ✅[^upstash] | Stronger wording than the official guide; the official bound in the row above governs | The tutorial is a Rank 4 source, the platform guide Rank 1 |
| A custom handler that keeps entries in a `Map` | Each pod has its own copy of the cache again ✅[^self-hosting] | The store is inside the process; entries must live where every instance can reach them, such as Redis or an object store ✅[^self-hosting] |
| A custom handler that stores entries outside the process without serializing them | Errors such as `segmentData.get is not a function` or `failed to pipe response` on client-side navigation or prefetch requests ✅[^self-hosting] | An entry can contain `Buffer` and `Map` values that `JSON.stringify`/`JSON.parse` cannot serialize and restore on their own ✅[^self-hosting] |
| Rebuilding for each environment stage | The build IDs differ unless `generateBuildId` returns a consistent ID, for example the latest git hash ✅[^build-id] | For the `deploymentId` exception, see the next row |
| `deploymentId` set, no `generateBuildId` | Next.js uses a constant build ID, and version skew is detected from the deployment ID instead ✅[^build-id] | The deployment ID takes over the role of the build ID |
| A client reaches an instance of another deployment during a rollout | It reloads rather than navigates ✅[^deployment-id] | Next.js does not read `?dpl=` on incoming requests; a per-deployment value avoids skew only if the host or CDN also routes requests by deployment ✅[^deployment-id] |
| The reload after a detected mismatch | Component state such as `useState` is lost; URL state and local storage persist ✅[^self-hosting] | The page is loaded again from the server |
| Partial Prerendering without streaming support | The static shell and the dynamic content are delivered together after the full render, which eliminates the time-to-first-byte advantage ✅[^self-hosting] | Streaming support is required for it ✅[^self-hosting] |
| A cloud load balancer in front | Some may buffer responses by default ✅[^self-hosting] | Streaming needs every hop to pass chunks through ✅[^self-hosting] |
| A `NEXT_PUBLIC_` value changed after the build | The app no longer responds to the change: one Docker image deployed to several environments keeps the value evaluated at build time ✅[^env-vars] | The value was inlined into the bundle; for run-time values in the browser, set up your own API that provides them to the client ✅[^env-vars] |
| `.env.local` values with standalone output | They apply to build-time work but are not copied; server code at request time sees them only if they are set when the server starts ✅[^output] | Only `.env` and `.env.production` are copied into `.next/standalone` ✅[^output] |
| Stopping an instance | Send `SIGINT` or `SIGTERM` and wait: the server finishes in-flight requests and pending `after()` callbacks before exiting; the guide recommends a drain period of 10 to 30 seconds, and callbacks still running when it ends are lost ✅[^self-hosting] | Pending callbacks are part of what the server finishes before it exits ✅[^self-hosting] |
| A platform integration not built on the public Adapter API | Feature support and compatibility may vary ✅[^deploying] | It is not verified by the Next.js team ✅[^deploying] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Node.js server (`next build`, `next start`) | Supports all Next.js features; runs on any provider that supports Node.js ✅[^deploying]; output tracing selects the files needed in production instead of requiring all dependency files ✅[^output] | To deploy from the traces, copy the files each `.nft.json` lists to the deployment location ✅[^output] |
| Docker container with `output: 'standalone'` | Supports all features; runs on any provider that supports Docker containers, including orchestrators such as Kubernetes ✅[^deploying]; no `node_modules` install in the image ✅[^output] | `public` and `.next/static` must be copied or served by a CDN ✅[^output]; all instances must use the same Server Functions encryption key; for consistent caching across instances, the guide says to use `'use cache: remote'` with a custom cache handler that stores data in external storage ✅[^self-hosting] |
| Static export (`output: 'export'`) | Can be hosted on any web server that serves HTML/CSS/JS static assets ✅[^static-exports] | Features that need a Node.js server, or dynamic logic that cannot be computed during the build, are not supported ✅[^static-exports] |
| Platform adapter | The Deployment Adapter API lets a platform customize how the app is built and deployed; verified adapters are open source, run the full Next.js compatibility test suite and are hosted under the Next.js GitHub organization ✅[^deploying] | Feature support varies by adapter ✅[^deploying] |

## Takeaways
- Build once and promote the same image; read environment-specific values on the server at run time, and treat every `NEXT_PUBLIC_` value as fixed at build time. [rule-candidate]
- Before running a second instance, set a shared cache handler (`cacheHandler` and, for `'use cache'`, `cacheHandlers`), one `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` and a `deploymentId`. [rule-candidate]
- Keep handler entries in a store every instance reaches, serialize `Buffer` and `Map` values, and sync tags in `refreshTags()`.
- Disable response buffering on every hop in front of the server, or streaming and Partial Prerendering lose their benefit. [rule-candidate]
- Choose a static export only when no feature in the unsupported list is needed.

## Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- [Deploying](https://nextjs.org/docs/app/getting-started/deploying) — Next.js docs, 2026. Rank 1. Backs: deployment options and their feature support, adapters. [^deploying]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: run-time env vars, the server cache, cache handler requirements, encryption key, version skew, reverse proxy and streaming, graceful shutdown. [^self-hosting]
- [Static Exports (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/static-exports.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `output: 'export'`, the `out` folder, no server at request time. [^static-exports]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, `server.js`, the two folders, env files. [^output]
- [instrumentation.js (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/instrumentation.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and `register`. [^instrumentation]
- [deploymentId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/deploymentId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: rolling deployments, mismatch detection, the limit of `?dpl=`. [^deployment-id]
- [generateBuildId (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/generateBuildId.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: build ID, consistent IDs across containers, constant build ID with `deploymentId`. [^build-id]
- [cacheHandlers (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheHandlers.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the default `'use cache'` cache is per process and lost on restart. [^cache-handlers]
- [Environment Variables (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/environment-variables.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `NEXT_PUBLIC_` inlining and its consequences. [^env-vars]
- [Deploying Next.js to different platforms](https://nextjs.org/docs/app/guides/deploying-to-platforms) — Next.js docs, 2026. Rank 1. Backs: one process handles every feature, behaviour without a shared cache, `cacheHandler` vs `cacheHandlers`. [^platforms]
- [Next.js Across Platforms: Adapters, OpenNext, and Our Commitments](https://nextjs.org/blog/nextjs-across-platforms) — Next.js blog, 2026. Rank 4. Backs: multi-instance requirements. [^across-platforms]
- [Self-hosted Next.js caching with Upstash Redis](https://upstash.com/docs/redis/tutorials/nextjs_self_hosted_caching) — Upstash, 2026. Rank 4. Backs: two-instance shared cache test. [^upstash]

## Related
- `nextjs/build-and-deployment/build-and-config-reference.md` — the exact options, defaults and limits behind every step here.
- `nextjs/build-and-deployment/self-host-with-docker-standalone.md` — building and running the standalone output in a container.
- `nextjs/build-and-deployment/proxy.md` — the request-time code that a static export cannot run.
- `nextjs/data-and-caching/` — `'use cache'`, revalidation and Server Functions themselves.
- `kubernetes/workloads/deployments-and-rollouts.md` — rolling updates, the setting in which version skew appears.
- `operations/config-at-startup.md` — environment variables as config, validated at startup.
