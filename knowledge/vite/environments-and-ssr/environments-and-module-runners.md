---
schema: knowledge-doc/v1
type: concept
topic: vite/environments-and-ssr
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; module-runner source and runtimes guide at tag v8.4.4)", "@vitejs/plugin-react 6.3.0 README", "Cloudflare Vite plugin docs read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, environment-api, module-runner, dev-environment, transport, hot-channel, createBuilder, hmr]
derived-from: [vite/environments-and-ssr/environments-and-ssr-deep-dive.md]
ranked-sources: true
---

# Vite environments and module runners

## Summary
**TL;DR:** A Vite 8 dev server holds a set of independent dev environments on top of one shared HTTP server, middlewares, resolved config and plugin pipeline ✅[^env-api]. Each environment's code runs through a module runner instantiated in the target runtime, which talks to the environment through a transport ✅[^env-runtimes]. The Environment API is generally in the release candidate phase, and some specific APIs are still experimental ✅[^env-api].
**Use this when:** you add a server, worker or edge target to a Vite project, choose between a runnable and a fetchable dev environment, run server code in a worker thread or another runtime, or write a plugin that must tell environments apart.
**Not this doc:** the SSR dev server and production build step by step → `vite/environments-and-ssr/server-side-rendering.md`; function signatures and `ModuleRunnerOptions` → `vite/environments-and-ssr/javascript-api.md`; plugin hooks in general → `vite/plugins/plugin-hooks-and-order.md`.

## Problem
Until Vite 5 there were two implicit environments, `client` and optionally `ssr`, and Vite 5 could not properly represent apps that run in more environments, for example a browser, a Node server and an edge server ✅[^env-api]. Before the Environment API, the Vite dev server always ran server code in Node.js, even for apps deployed to Cloudflare Workers ✅[^cf-blog], so server code in dev did not run where it runs in production. Vite 6 formalized environments: users and framework authors can create as many as their app needs to map how it works in production, each configured to match its production environment as closely as possible and connected to a dev runtime that executes its code ✅[^env-api].

## Mental model
**Analogy:** one kitchen (the Vite server: one config, one plugin pipeline, one HTTP server) cooks for several dining rooms (environments). Each room has its own waiter (a module runner) who fetches dishes from the kitchen and serves them that room's way: the browser room, the Node.js room next door, a workerd room across the street. The waiter's route to the kitchen (the transport) can be a hallway (in-process calls), a service hatch (worker-thread messages) or a delivery van (HTTP).

**Artifact:** a config with the two default environments and one custom one, and where each one's code runs:
```js
// vite.config.js
import { defineConfig } from 'vite'
import { createWorkerEnvironment } from './worker-environment.js' // your factory

export default defineConfig({
  optimizeDeps: { include: ['lodash-es'] }, // a top-level option that reaches only `client`
  environments: {
    client: {},                              // runner: /@vite/client in the browser
    ssr: {},                                 // runner: in the Vite server's own Node.js process
    worker: { dev: { createEnvironment: createWorkerEnvironment } }, // runner: a worker thread
  },
})
```

## How it works
**Five actors:**
- **Vite server** — its job: hold the one HTTP server, middlewares, resolved config and plugin pipeline that all environments share, via `createServer` or `vite dev`.
- **Dev environment** — its job: resolve and transform the modules of one target, via a `DevEnvironment` instance in `server.environments`.
- **Module runner** — its job: fetch, evaluate and cache modules inside the target runtime, via the `vite/module-runner` entry point.
- **Transport** — its job: carry module requests and HMR (hot module replacement) messages between runner and environment, via a `ModuleRunnerTransport` paired with the server's `HotChannel`.
- **Plugin** — its job: transform code for each environment, via hooks that read `this.environment`.

```
[Vite server process]                                     [target runtime]
config + plugin pipeline + HTTP server (shared)
  │
  ├─ environments.client ── HMR over WebSocket ═══════▶ browser: /@vite/client
  ├─ environments.ssr ───── in-process calls ─────────▶ ModuleRunner in the same process
  └─ environments.worker ── HotChannel ═══ postMessage ═▶ worker thread: new ModuleRunner(transport)
                                  ═══ = leaves the Vite server's thread or process
```

1. **Vite server: read the environments.** The `environments` config option declares them; an environment inherits the top-level options unless documented otherwise, a few top-level options such as `optimizeDeps` apply only to `client`, and the top-level `ssr` property is going to be deprecated once the Environment API is stable ✅[^env-api]. A single-page or multi-page app sees no new API: Vite applies the options to a `client` environment internally ✅[^env-api].
2. **Vite server: decide which environments exist.** `client` and a server environment named `ssr` are always present in dev; in a build, `client` always is and `ssr` only when configured, with `environments.ssr` or, for backward compatibility, `build.ssr`; an app does not have to name its SSR environment `ssr` ✅[^env-api].
3. **Dev environment: pick a communication level.** There are three: `RunnableDevEnvironment`, `FetchableDevEnvironment`, and a raw `DevEnvironment` that implements neither, for which you set up communication yourself ✅[^env-frameworks].
   - A runnable environment passes arbitrary JavaScript values (importing a module returns its real, live exports), the implicit `ssr` environment and other non-`client` environments use it by default in dev, and it requires the runner to run in the same runtime as the Vite server ✅[^env-frameworks].
   - A fetchable environment communicates only through serialized `Request` and `Response` objects over the Fetch API, which suits a runtime that cannot run Vite directly, such as Cloudflare Workers ✅[^env-frameworks].
4. **Module runner (target runtime): load a module.** The runner is instantiated in the target runtime from the lightweight `vite/module-runner` entry point; the `client` environment's runner is the virtual module `/@vite/client`; an evaluator executes the code, and Vite's `ESModulesEvaluator` uses `new AsyncFunction` ✅[^env-runtimes]. In a runnable environment, `runner.import(url)` fetches, transforms and evaluates a module from the Vite module graph and returns the instantiated module with full HMR support; the runner is created lazily on first access, and creating it enables source map support through `process.setSourceMapsEnabled`, or by overriding `Error.prepareStackTrace` where that is missing ✅[^env-frameworks].
5. **Transport: cross the boundary.** Unlike `server.ssrLoadModule`, a runner is decoupled from the server, so library and framework authors can write their own communication layer ✅[^env-runtimes].
   - The runner side: a `ModuleRunnerTransport` talks to the environment via an RPC or direct function calls, and is coupled with a `HotChannel` instance on the server ✅[^env-runtimes].
   - Which methods: a transport without `invoke` must implement `send` and `connect`, and Vite constructs `invoke` from them; HMR needs `send` and `connect` ✅[^env-runtimes].
   - The ready-made Node.js runner: `createServerModuleRunner(environment, options)`, marked `@experimental` in the v8.4.4 source, creates a runner with HMR support over the environment's `hot` channel ✅[^src-server-runner]. Its defaults are in `vite/environments-and-ssr/javascript-api.md`.
6. **Plugins: run per environment.** Global hooks (config resolution and server hooks) run once; per-environment hooks run once per environment and expose it as `this.environment`; all Rolldown hooks are per-environment ✅[^env-plugins].
7. **Vite server: on a file change.** The HMR algorithm runs for each environment in series, in the order of `server.environments`, so the `hotUpdate` hook is called several times ✅[^env-plugins].
8. **Build: one `ViteBuilder` for the app.** In the app build Vite creates a `ViteBuilder`, the build-time equivalent of `ViteDevServer` ✅[^env-frameworks].
   - `vite build` and `vite build --ssr` still build only `client` or only `ssr`; once the `builder` option is set (even `{}`, which `vite build --app` does), `vite build` builds the whole app, in the order of the `environments` record by default, and this will become the default in a future major ✅[^env-frameworks]. From code, `createBuilder()` and `builder.buildApp()` build every configured environment; the standalone `build` function still does the legacy client-only and `ssr`-only builds but cannot build arbitrary environments ✅[^env-frameworks]. So a custom environment is missing from a plain `vite build` until one of these is used.
   - Plugin `buildApp` hooks with order `'pre'` or `null` run first, then the configured `builder.buildApp`, then `'post'` hooks; `environment.isBuilt` lets a plugin avoid building twice; a built environment's manifest is on `environment.manifest` whatever `build.manifest` says ✅[^env-frameworks].
   - By default each environment gets its own `ResolvedConfig` during build; `builder.sharedConfigBuild: true` shares the config and plugin pipeline, and a plugin opts in with `sharedDuringBuild: true` ✅[^env-plugins].

## Worked example
**A module runner in a worker thread** (the runtimes guide's example at v8.4.4, shortened).

The worker side builds a transport from `parentPort` and a runner with Node.js `import.meta` support ✅[^env-runtimes-src]:
```js
// worker.js — runs inside the worker thread
import { parentPort } from 'node:worker_threads'
import { ESModulesEvaluator, ModuleRunner, createNodeImportMeta } from 'vite/module-runner'

const transport = {
  connect({ onMessage, onDisconnection }) {   // register the two handlers
    parentPort.on('message', onMessage)
    parentPort.on('close', onDisconnection)
  },
  send: (data) => parentPort.postMessage(data), // no `invoke`: Vite builds it
}
const runner = new ModuleRunner({ transport, createImportMeta: createNodeImportMeta }, new ESModulesEvaluator())
```
The server side registers the environment under `environments.worker.dev.createEnvironment` ✅[^env-runtimes-src], with a `HotChannel` built on `worker.postMessage` that sets `skipFsCheck: true`, which a transport not exposed over the network may do ✅[^env-runtimes].

The run, end to end:
1. **Vite server:** `createServer({ environments: { worker: { dev: { createEnvironment } } } })` creates the `worker` environment next to `client` and `ssr`.
2. **Worker thread:** `runner.import('/src/job.js')` has no `invoke` on its transport, so Vite's constructed `invoke` goes out through `send`, that is `parentPort.postMessage` ✅[^env-runtimes].
3. **Vite server, `worker` environment:** the request arrives on the `HotChannel`; the environment's plugin pipeline transforms `/src/job.js`, and each per-environment hook sees the `worker` environment as `this.environment` ✅[^env-plugins].
4. **Worker thread:** the answer comes back through `onMessage`, and `ESModulesEvaluator` evaluates the code with `new AsyncFunction` ✅[^env-runtimes].
5. **Edit `/src/job.js`:** HMR runs for each environment in series, in the order of `server.environments` ✅[^env-plugins], and reaches the worker because its transport has `send` and `connect` ✅[^env-runtimes].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Code keeps a module's exports object across a full reload | The runner re-executes the affected modules and replaces the exports object instead of updating it ✅[^env-runtimes] | Call `import` again, or read the module from `evaluatedModules`, when you need the latest exports ✅[^env-runtimes] |
| A runner whose transport has only `invoke`, posting each payload over HTTP (`fetch` to the Vite server) | It must set `hmr: false`; the server answers with `customEnvironment.hot.handleInvoke(payload)` ✅[^env-runtimes] | HMR requires `transport.connect` ✅[^env-runtimes] |
| A `HotChannel` transport | `server.fs` restrictions apply by default; a transport not exposed over the network (worker threads, in-process calls) can set `skipFsCheck: true` ✅[^env-runtimes] | So the checks matter only for transports that the network can reach |
| A `HotChannel` with `on` and `off` methods | It must implement the `vite:client:connect` and `vite:client:disconnect` events, and pass the same `HotChannelClient` reference for the same connection ✅[^env-runtimes] | The runtimes guide states the requirement without a reason |
| `dispatchFetch` on a fetchable environment with a non-global `Request`, or a handler returning a non-global `Response` | Vite throws a `TypeError` ✅[^env-frameworks] | Vite validates both sides of `dispatchFetch` ✅[^env-frameworks] |
| A plugin that checks the `ssr` flag in a project with `ssr` and a Worker environment | The boolean cannot say which server environment the hook runs in ✅[^env-plugins] | It was enough only with two environments; read `this.environment` and the environment-scoped APIs, such as `environment.moduleGraph.getModuleByUrl(url)` ✅[^env-plugins] |
| The Cloudflare Vite plugin with a Worker named `my-worker` | It adds an environment `my_worker` (dashes become underscores), configured under `environments.my_worker` ✅[^cf-envs] | With TanStack Start or React Router v8, `cloudflare({ viteEnvironment: { name: "ssr" } })` puts the Worker in the `ssr` environment so its config merges with the framework's SSR config ✅[^cf-envs] |
| `hotUpdate` returning `[]` for SSR-only changes (one Astro pull request, Rank 6) | The pull request's first commit returned the SSR-only modules instead of `[]`, so that Vite's `updateModules` would invalidate the runner's stale evaluated-module cache ✅[^astro-pr]. Its second and latest commit (`64b9cce`) replaced that fix: returning them triggered a heavy full reload of the runner that cleared the whole cache and broke end-to-end tests, so the plugin invalidates each changed module in `evaluatedModules` itself, returns `[]`, and sends a full reload through `environment.hot` for non-runnable environments such as workerd ✅[^astro-pr] | The first fix is superseded by the second within the same pull request; the release changelog entry still describes the first ✅[^astro-pr]. One project's experience, not a Vite rule |
| Deciding whether to adopt the Environment API now ⚖️ open conflict (both Rank 1, same page) | The release-candidate banner: Vite will keep the APIs stable between major releases ✅[^env-api]. The Backward Compatibility section: "We don't recommend switching to Environment API yet" ✅[^env-api] | The page also says some APIs are still experimental and may get breaking changes in a future major ✅[^env-api]; the changes listed under Considering on the Breaking Changes page are often experimental APIs that Vite does not recommend switching to yet ✅[^changes] |
| Choosing the dev environment kind | The frameworks guide recommends `FetchableDevEnvironment` over `RunnableDevEnvironment`, which is possible only in a limited set of runtimes ✅[^env-frameworks]. The same guide is still looking for feedback on the `FetchableDevEnvironment` proposal ✅[^env-frameworks] | Not a contradiction: the recommended kind is itself a proposal, so expect it to change |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `RunnableDevEnvironment` (the default for `ssr` in dev) | Real, live exports, so a framework can run its server entry directly ✅[^env-frameworks] | The runner must share the Vite server's runtime ✅[^env-frameworks] |
| `FetchableDevEnvironment` | Works for runtimes that cannot run Vite, such as Cloudflare Workers ✅[^env-frameworks] | Only serialized `Request`/`Response`; the class is an implementation detail that might change at any moment, and the guide's example builds it with `createFetchableDevEnvironment` and checks it with `isFetchableDevEnvironment` ✅[^env-frameworks]. So building on those two functions rather than on the class looks safer; this is an inference from the warning, not a documented rule |
| Raw `DevEnvironment` | No interface to follow, so any runtime and protocol | You set up the communication manually ✅[^env-frameworks] |
| `createServerModuleRunner` | A Node.js runner with HMR in one call ✅[^src-server-runner] | Marked `@experimental` at v8.4.4 ✅[^src-server-runner] |

## Takeaways
- In a plugin, tell environments apart with `this.environment`, never with the `ssr` flag. [rule-candidate]
- When a project adds a custom environment, set `builder` (or build with `vite build --app`), or the environment is missing from the build. [rule-candidate]
- After a full reload, call `runner.import` again instead of keeping an old exports object.
- Expect parts of the Environment API to change: it is a release candidate with experimental pieces, and its own page does not yet recommend switching.

## Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Environment API](https://vite.dev/guide/api-environment) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, Problem, How it works 1–2, Edge cases (adopting now). [^env-api]
- [Environment API for Frameworks](https://vite.dev/guide/api-environment-frameworks) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: How it works 3, 4, 8 (custom environment build), Edge cases (`dispatchFetch`, environment kind), Trade-offs. [^env-frameworks]
- [Environment API for Plugins](https://vite.dev/guide/api-environment-plugins) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: How it works 6–8, Worked example 3 and 5, Edge cases (`ssr` flag). [^env-plugins]
- [Environment API for Runtimes](https://vite.dev/guide/api-environment-runtimes) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, How it works 4–5, Worked example, Edge cases (full reload, HTTP runner, `HotChannel`). [^env-runtimes]
- [`docs/guide/api-environment-runtimes.md` at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/api-environment-runtimes.md) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: Worked example (the worker-thread runner). [^env-runtimes-src]
- [`packages/vite/src/node/ssr/runtime/serverModuleRunner.ts` at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/ssr/runtime/serverModuleRunner.ts) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: How it works 5, Trade-offs (`createServerModuleRunner`). [^src-server-runner]
- [Breaking Changes](https://vite.dev/changes/) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Edge cases (experimental changes under Considering). [^changes]
- [Vite environments (Cloudflare Vite plugin)](https://developers.cloudflare.com/workers/vite-plugin/reference/vite-environments/) — Cloudflare, living, read 2026-12-16. Rank 1. Backs: Edge cases (Worker environment name). [^cf-envs]
- ["Just use Vite"… with the Workers runtime](https://blog.cloudflare.com/introducing-the-cloudflare-vite-plugin) — Cloudflare blog, 2025-04-08. Rank 4. Backs: Problem (server code always ran in Node.js). [^cf-blog]
- [Fix dev server serving stale content for files outside project root (#16757)](https://github.com/withastro/astro/pull/16757) — Astro project pull request, read 2026-12-16. Rank 6. Backs: Edge cases (`hotUpdate` and the runner cache). [^astro-pr]
- `vite/environments-and-ssr/environments-and-ssr-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/environments-and-ssr/server-side-rendering.md` — the SSR dev server and production build on these environments.
- `vite/environments-and-ssr/javascript-api.md` — `createServerModuleRunner`, `ModuleRunnerOptions`, `createBuilder` and the other functions.
- `vite/plugins/plugin-hooks-and-order.md` — the hooks that read `this.environment`.
- `vite/dev-server/hot-module-replacement.md` — HMR in the browser environment.
