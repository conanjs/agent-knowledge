---
schema: knowledge-doc/v1
type: concept
topic: vue/ssr
status: verified
applies-to: ["Vue 3.5.47 (runtime-core source at tag v3.5.47; development and production builds in the lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, ssr, hydration, createSSRApp, renderToString, streaming, ssr-context, onServerPrefetch, getSSRProps, cross-request-state-pollution, lazy-hydration, hydrateOnVisible]
derived-from: [vue/ssr/ssr-deep-dive.md]
ranked-sources: true
---

# Vue server-side rendering and hydration

## Summary
**TL;DR:** Server-side rendering (SSR) renders the same Vue components to an HTML string on the server, and the browser then "hydrates" that markup: an app created with `createSSRApp()` matches each component to the DOM nodes it should control and attaches event listeners, instead of creating new nodes ✅[^ssr-guide]. On the server, reactivity is off by default, of the regular lifecycle hooks only `beforeCreate` and `created` (`setup()`) run, and the server-only `onServerPrefetch()` makes the renderer wait for a component's data ✅[^ssr-guide][^lifecycle]. Because server modules live as long as the process, the guide recommends creating a new app, with its router and stores, for every request ✅[^ssr-guide]; since Vue 3.5, an async component can also postpone its own hydration with a strategy ✅[^async].
**Use this when:** you set up Vue SSR by hand, write code that runs on both server and client, choose between `renderToString()` and a streaming renderer, write a custom directive that must render on the server, or pick a lazy hydration strategy.
**Not this doc:** reading and fixing mismatch warnings → `vue/ssr/hydration-mismatches.md`; what Nuxt adds on top → `vue/ssr/nuxt-overview.md`; the full narrative → `vue/ssr/ssr-deep-dive.md`.

## Problem
By default, Vue components produce and manipulate DOM (Document Object Model, the browser's tree of page elements) in the browser ✅[^ssr-guide], so a client-side single-page application (SPA) shows its content only after its JavaScript has run. Server-rendered markup does not wait until all JavaScript has been downloaded and run, the first visit's data is fetched on the server, and search engine crawlers see the fully rendered page, which helps SEO (search engine optimization) ✅[^ssr-guide].

The price is that one codebase now runs in two places with different rules. Browser globals such as `window` throw in Node.js, a timer started in `setup()` is never cleared on the server, and state kept at a module's root scope is shared by every request the server handles ✅[^ssr-guide]. SSR also needs an environment that can run a Node.js server and uses more CPU than serving static files ✅[^ssr-guide]. The guide's first question is whether you need it at all: for an internal dashboard it calls SSR overkill, and for the SEO of a handful of marketing pages it says you probably want static site generation (SSG) instead ✅[^ssr-guide].

## Mental model
**Analogy:** the server builds a stage set and ships it to the theatre. Hydration is the cast walking onto that set, finding each prop where the script says it is, and wiring it up, instead of building a second set. A prop that is not where the script says is a hydration mismatch (`vue/ssr/hydration-mismatches.md`).

**Terms:**
- **Universal code**: the app-creation file and everything it imports, shared by server and client ✅[^ssr-guide]. Analogy: one recipe cooked in two kitchens. Example: `app.js` in the worked example below.
- **SSR context**: an optional object passed to a render call that records extra data during the render, such as the content of Teleports ✅[^ssr-api]. Analogy: a delivery note filled in while the parcel is packed. Example: `ctx.teleports` after `renderToString(app, ctx)`.
- **Hydration strategy**: a function passed as `hydrate` to `defineAsyncComponent()` that decides when that component is hydrated ✅[^async]. Analogy: a "do not wake before" sign. Example: `hydrate: hydrateOnVisible()`.

**Artifact:** the guide's smallest server render (Node.js in ES-module mode, `npm install vue`) ✅[^ssr-guide]:

```js
// example.js, runs in Node.js
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

const app = createSSRApp({
  data: () => ({ count: 1 }),
  template: `<button @click="count++">{{ count }}</button>`
})

renderToString(app).then((html) => console.log(html))
```

`node example.js` prints `<button>1</button>`. The click handler is not in the HTML, and served as is, the button stays static, because Vue is not loaded in the browser ✅[^ssr-guide].

## How it works
Three actors take part:
- **The server renderer** (`vue/server-renderer`) — its job: turn an app into HTML, via `renderToString()` or a streaming renderer.
- **The app factory** (universal code) — its job: create a fresh app, once per request on the server and once in the browser.
- **The client runtime** — its job: adopt the server's DOM and make it interactive, via `createSSRApp(...).mount()`.

**On the server:**
1. **Compile.** Components compiled for SSR turn templates into string concatenations instead of virtual DOM render functions ✅[^ssr-guide].
2. **Render without reactivity.** Each request URL maps to one desired state, with no user interaction and no DOM updates, so reactivity is disabled by default during SSR ✅[^ssr-guide]. `mounted` / `onMounted` and `updated` / `onUpdated` are not called; the only hooks called are `beforeCreate` and `created`, which in the Composition API means `setup()` or the root scope of `<script setup>` ✅[^ssr-guide]. That list leaves out the server-only `onServerPrefetch()` of step 3.
3. **Wait for server data.** `onServerPrefetch(callback)` is called only during server-side rendering; when the callback returns a Promise, the server renderer waits until it resolves before rendering the component ✅[^lifecycle].
4. **Produce output.** `renderToString(input, context?)` takes an `App` or a `VNode` and returns `Promise<string>` ✅[^ssr-api]. The streaming renderers take the same input ✅[^ssr-api]:

   | Renderer | Writes to | Note |
   |---|---|---|
   | `renderToNodeStream(input, context?)` | returns a Node.js `Readable` | Not supported in the ESM (ES module) build of `vue/server-renderer`; use `pipeToNodeWritable` |
   | `pipeToNodeWritable(input, context = {}, writable)` | an existing Node.js `Writable` | — |
   | `renderToWebStream(input, context?)` | returns a Web `ReadableStream` | Where no global `ReadableStream` constructor exists, `pipeToWebWritable()` should be used |
   | `pipeToWebWritable(input, context = {}, writable)` | an existing Web `WritableStream` | Typically paired with `TransformStream`, which Node.js code imports from `stream/web` |
   | `renderToSimpleStream(input, context, options)` | your `push(chunk)` / `destroy(err)` | `push(null)` marks the end |

5. **Collect extras in the SSR context.** Teleported content is not part of the rendered string: it is exposed on the context's `teleports` property, and you inject it into the page yourself ✅[^ssr-guide]. Component code reads the context with `useSSRContext()`; the API reference's example calls it only inside `if (import.meta.env.SSR)`, with the comment "make sure to only call it during SSR" ✅[^ssr-api].
6. **Render directives.** Most custom directives manipulate the DOM directly, so they are ignored during SSR. A directive declares what it renders on the server with the `getSSRProps(binding)` hook, which receives only the directive binding ✅[^ssr-guide].

**In the browser:**

7. **Hydrate.** The client entry uses `createSSRApp()` instead of `createApp()`; mounting it assumes the HTML was pre-rendered and hydrates instead of mounting new DOM nodes ✅[^ssr-guide]. Hydration creates the same application that ran on the server, matches each component to the DOM nodes it should control, and attaches DOM event listeners ✅[^ssr-guide]. If the mount container has no child nodes, Vue 3.5.47 mounts the app from scratch, and in a development build (or with the production mismatch-details feature flag) it warns `Attempting to hydrate existing markup but container is empty. Performing full mount instead.` ✅[^core-hydration]
8. **Handle differences.** Where the server's DOM and the client's virtual DOM differ, Vue 3.5.47 overwrites text, removes surplus nodes and replaces a node of the wrong type with the client's ✅[^core-hydration]. Attributes, class and style are handled differently; which values are patched and which stay as the server sent them is in `vue/ssr/hydration-mismatches.md`.

**Per-request state:**

9. On the server, application modules are typically initialized once, when the server boots, and reused across requests, so state declared at a module's root scope is a singleton shared by all of them. If that state is mutated with one user's data, it can leak to another user's request: the guide calls this cross-request state pollution ✅[^ssr-guide]. Re-initializing every module per request is technically possible, but initializing modules can be costly enough to significantly affect server performance ✅[^ssr-guide]. The recommended solution is a new instance of the entire application, including the router and global stores, on each request, with shared state provided through app-level `provide` instead of being imported ✅[^ssr-guide].

**Lazy hydration (Vue 3.5+):**

10. Lazy hydration only applies when you use SSR. In Vue 3.5+, an async component can control when it is hydrated by providing a strategy; the built-in strategies must be imported one by one so that unused ones can be tree-shaken ✅[^async]. The guide calls the design intentionally low-level, with compiler syntax sugar possibly built on top later in core or in frameworks ✅[^async]; the 3.5 announcement said the Nuxt team was already building higher-level syntax sugar on it ✅[^blog-35].
11. When an async component has resolved but its strategy has not fired yet, Vue leaves the subtree unhydrated and gives the component a placeholder vnode that matches the DOM it adopted ✅[^core-hydration].
12. A strategy (`HydrationStrategy`) receives `hydrate` (call it to hydrate) and `forEachElement` (iterates the root elements of the component's non-hydrated DOM, allowing for fragments). It may return a teardown function, which Vue calls if the component is unmounted before it is hydrated ✅[^core-strategies].
13. The four built-in strategies in the v3.5.47 source ✅[^core-strategies]:

    | Strategy | Hydrates when |
    |---|---|
    | `hydrateOnIdle(timeout = 10000)` | `requestIdleCallback(hydrate, { timeout })` fires; where `requestIdleCallback` is missing (the code comment names Safari), `setTimeout(cb, 1)` stands in |
    | `hydrateOnVisible(opts)` | an `IntersectionObserver` created with `opts` reports the first intersecting entry; at once if an element is already in the viewport; for an element with `display: contents`, its children are observed too |
    | `hydrateOnMediaQuery(query)` | at once if `matchMedia(query)` matches, otherwise on the first `change` event |
    | `hydrateOnInteraction(events)` | the first of the given events on a root element; the listeners are removed, the component hydrates, and a new event of the same type is dispatched on the original target |

    The guide describes that last step as the triggering event being replayed once hydration is complete ✅[^async].

## Worked example
The guide's tutorial, end to end, with Express ✅[^ssr-guide]:

1. `app.js`, the universal code:
   ```js
   import { createSSRApp } from 'vue'
   export function createApp() {
     return createSSRApp({
       data: () => ({ count: 1 }),
       template: `<button @click="count++">{{ count }}</button>`
     })
   }
   ```
2. A request for `/` reaches `server.get('/', ...)`. The handler calls `createApp()`, `renderToString(app)` resolves to `<button>1</button>`, and the handler sends a full page whose body is `<div id="app"><button>1</button></div>`.
3. So that the browser can load the client, the server adds `server.use(express.static('.'))`, the HTML shell gets `<script type="module" src="/client.js"></script>`, and an import map lets `import ... from 'vue'` resolve in the browser.
4. `client.js` runs `createApp().mount('#app')`. The app hydrates the existing `<button>`, and clicks now increment the count.

The same adoption, observed: in the lab, Vue 3.5.47 rendered a component with two `useId()` calls to `<div><label for="v-0">v-0</label><input id="v-0"><span>v-1</span></div>`, then hydrated it in jsdom with `createSSRApp(...).mount('#app')`. The `<div>` in the page after mounting was the same DOM object as before, and no warning or error was printed, in both the development and the production build ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A timer started in `setup()` and cleared in `onUnmounted` | Stays around forever on the server ✅[^ssr-guide] | Unmount hooks never run during SSR; the guide says to move such side effects into `onMounted` ✅[^ssr-guide] |
| Universal code reads `window` or `document` | Throws when it runs in Node.js ✅[^ssr-guide] | Universal code cannot assume access to platform-specific APIs; the guide calls accessing browser-only APIs lazily inside client-only hooks such as `onMounted` "the common approach" ✅[^ssr-guide] |
| A library not written for universal use | Mocking the globals it needs may make it work, but the guide calls that hacky ✅[^ssr-guide] | The mocks may interfere with other libraries' environment detection ✅[^ssr-guide] |
| A Teleport that targets `body` | The guide says to avoid it and prefer a dedicated container such as `<div id="teleported"></div>` ✅[^ssr-guide] | `<body>` usually holds other server-rendered content, so the Teleport cannot find the correct starting location for hydration ✅[^ssr-guide] |
| A Teleport whose content need not be in the first HTML | The guide calls rendering the Teleport conditionally on mount the easier solution ✅[^ssr-guide] | Teleported content is not part of the rendered string anyway ✅[^ssr-guide] |
| `renderToNodeStream()` from the ESM build | Not supported; use `pipeToNodeWritable()` ✅[^ssr-api] | The ESM build is decoupled from Node.js environments ✅[^ssr-api] |
| Async component unmounted before its strategy fires | Vue calls the strategy's teardown, for example `hydrateOnVisible`'s `ob.disconnect()` ✅[^core-strategies] | The teardown exists for this case ✅[^core-strategies] |
| `hydrateOnVisible` and the node is detached before the observer callback runs (issue reported on 3.5.33) | Issue #15091 reports a `TypeError` on a `null` parent that surfaces as an `unhandledrejection` app-level try/catch cannot catch, about 43k occurrences across about 12.8k users, mostly in Android WebView ✅[^issue-15091] | The issue was closed on Jul 16, 2026 by PR #15092 ("skip lazy hydration for detached roots"); the page names no release that ships it ✅[^issue-15091] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| SSR | Faster time-to-content, first-visit data fetched on the server, crawlers see the rendered page, one mental model for the whole app ✅[^ssr-guide] | Browser-specific code only in certain hooks, a Node.js server to run, more CPU than static files; under high traffic, plan caching ✅[^ssr-guide] |
| SSG (pre-rendering at build time) | The same time-to-content, cheaper and easier to deploy, because the output is static HTML and assets ✅[^ssr-guide] | Only for data known at build time; every data change needs a new deployment ✅[^ssr-guide] |
| Client-side SPA | Deploys on any static file server ✅[^ssr-guide] | Content waits until the JavaScript has been downloaded and run ✅[^ssr-guide] |
| Re-initialize all modules per request | Browser-like isolation ✅[^ssr-guide] | Can significantly affect server performance ✅[^ssr-guide] |
| New app instance per request (recommended) | No cross-request state pollution ✅[^ssr-guide] | Shared state must be provided at app level instead of imported ✅[^ssr-guide] |
| Hand-rolled SSR | — | You coordinate two builds (client and server), render the right asset links and resource hints, and make routing, data fetching and stores universal yourself ✅[^ssr-guide] |
| A Vue framework with built-in SSR (for example Nuxt, `vue/ssr/nuxt-overview.md`) | The guide highly recommends one if you need SSR, since frameworks often have built-in SSR support ✅[^ssr-guide] | — |

## Takeaways
- Create the app, its router and its stores inside a factory that runs per request; never keep per-user state at the root scope of a module the server runs. [rule-candidate]
- Keep browser-only code and side effects that need clean-up out of `setup()`; start them in `onMounted`. [rule-candidate]
- Teleport into a dedicated container, not `body`, on a server-rendered page.
- Put data the server render needs in `onServerPrefetch()` (or a framework's data composable), so the renderer waits for it.
- Import only the lazy hydration strategies you use, so the others are tree-shaken.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 development and production builds, jsdom 31.3.0; probe `src/ssr.mjs`, case 5 "useId", run once as is and once with `NODE_ENV=production`, outputs `research/vue/lab-2026-12-16/out/ssr-dev.txt` and `out/ssr-prod.txt`: identical server and client HTML, `same root node kept: true`, `warnings (0)`, `errors (0)`). [^lab]
- `vue/ssr/ssr-deep-dive.md` — the judged deep dive this doc was distilled from.
- [Server-Side Rendering (SSR) guide](https://vuejs.org/guide/scaling-up/ssr.html) — Vue team, living. Rank 1. Backs: why and when SSR, SSG, the tutorial, compile, reactivity and hooks on the server, Teleports, `getSSRProps`, hydration, cross-request state pollution, universal-code rules. [^ssr-guide]
- [Server-Side Rendering API](https://vuejs.org/api/ssr.html) — Vue team, living. Rank 1. Backs: renderer signatures and notes, SSR context, `useSSRContext()`. [^ssr-api]
- [Async Components: Lazy Hydration](https://vuejs.org/guide/components/async.html) — Vue team, living. Rank 1. Backs: strategies need SSR and Vue 3.5+, individual imports, low-level design, event replay. [^async]
- [Composition API: Lifecycle Hooks](https://vuejs.org/api/composition-api-lifecycle.html) — Vue team, living. Rank 1. Backs: `onServerPrefetch()`. [^lifecycle]
- [Announcing Vue 3.5](https://blog.vuejs.org/posts/vue-3-5) — Evan You, 2024. Rank 1. Backs: Nuxt building syntax sugar on lazy hydration. [^blog-35]
- [`runtime-core/src/hydration.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts) — Vue core team, 2026. Rank 1. Backs: empty-container full mount, how differences are handled, the placeholder vnode for deferred hydration. [^core-hydration]
- [`runtime-core/src/hydrationStrategies.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydrationStrategies.ts) — Vue core team, 2026. Rank 1. Backs: the strategy contract, teardown, the four built-in strategies. [^core-strategies]
- [vuejs/core issue #15091: `hydrateOnVisible` on a detached node](https://github.com/vuejs/core/issues/15091) — a Vue user, 2026. Rank 6. Backs: Edge cases, one report and its closing PR. [^issue-15091]

## Related
- `vue/ssr/hydration-mismatches.md` — what each mismatch warning means and how to fix it.
- `vue/ssr/nuxt-overview.md` — the framework the Vue guide points to for production SSR.
- `vue/ssr/ssr-deep-dive.md` — the full narrative with all sources.
- `vue/components/built-in-components.md` — `defineAsyncComponent` options, `Teleport` and `Suspense`.
- `vue/components/lifecycle-hooks.md` — which hooks run where.
- `vue/lab-setup.md` — how the lab probes were run.
- `javascript/modules/es-modules.md` — a module is evaluated once, which is why module-level state is shared.
- `nestjs/concurrency/concurrency-model.md` — the same shared-singleton problem in a Node.js service.
- `performance/code-review/problem-classes-web-and-mobile-clients.md` — hydration cost as a performance problem class.
- `vite/` — Vite's SSR build (another session's topic).
