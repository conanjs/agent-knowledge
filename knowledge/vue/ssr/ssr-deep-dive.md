---
schema: deep-dive/v1
topic: vue/ssr
status: verified
applies-to: ["vue 3.5.47 (source read at tag v3.5.47)", "vuejs.org docs read 2026-12-16", "nuxt 4.x docs read 2026-12-16 (4.7.1 is the stable release)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vue/ssr/ssr-and-hydration.md, on: 2026-12-16 }
  - { path: vue/ssr/hydration-mismatches.md, on: 2026-12-16 }
  - { path: vue/ssr/nuxt-overview.md, on: 2026-12-16 }
tags: [vue, ssr, hydration, hydration-mismatch, lazy-hydration, useId, nuxt, nitro]
ranked-sources: true
---

# Vue server-side rendering and hydration, with what Nuxt adds

## Summary

**TL;DR:** Vue can render the same components to an HTML string on the server and then "hydrate" that markup in the browser into an interactive app ✅[^vue-ssr-guide]. In Vue 3.5.47, hydration overwrites mismatched text and replaces mismatched nodes with the client's version. Attribute, class and style mismatches are only checked, and the code says production does not fix them ✅[^core-hydration]. Nuxt adds universal, client-side and hybrid (per-route) rendering on top, run by its server engine, Nitro ✅[^nuxt-rendering].

**Use this when:** you set up Vue SSR by hand or with Nuxt, you have to read a hydration mismatch warning, you choose a lazy hydration strategy, or you review universal code (code that runs on both server and client) for state leaking between requests.

**Depth:** the server render (renderers, SSR context, lifecycle on the server, custom directives, Teleports), the client hydration walk as written in `runtime-core/src/hydration.ts` at `v3.5.47`, each kind of mismatch and what Vue does about it, `data-allow-mismatch` and `useId`, the four built-in lazy hydration strategies and the custom strategy type, cross-request state pollution, and one overview of Nuxt 4.x (file routing, `useFetch` / `useAsyncData` and the payload, universal, client-only and hybrid rendering, Nitro). Not covered: Vite's SSR build, Vue Router and Pinia on the server, and Nuxt modules and deployment presets.

## 1. Mental model

**The problem.** By default, Vue components produce and manipulate DOM in the browser, so a client-side single-page application (SPA) shows its content only after its JavaScript has run. Server-side rendering (SSR) renders the same components into HTML strings on the server, sends them to the browser, and then hydrates the static markup into a fully interactive app on the client ✅[^vue-ssr-guide].

**The thesis.** One codebase runs twice, so the guide calls a server-rendered app "isomorphic" or "universal": most of its code runs on both the server and the client. Over an SPA, the guide lists three gains: faster time-to-content (the markup is shown before all JavaScript has run, and the first visit's data is fetched on the server), one mental model for the whole app, and better SEO (search engine optimization), because crawlers see the fully rendered page. It also lists three costs: browser-specific code can only run inside certain lifecycle hooks, the app needs an environment that can run a Node.js server, and rendering in Node.js uses more CPU than serving static files ✅[^vue-ssr-guide].

**Analogy.** The server builds the stage set and ships it. Hydration is the cast walking onto that set, finding each prop they expect, and wiring it up, instead of building a second set. A hydration mismatch is a prop that is not where the script says. The cast then has to replace or repaint it, or put up with it.

**Next to SSR: SSG.** Static site generation (SSG), also called pre-rendering, renders a page once at build time when its data is the same for every user, and serves the result as static HTML. It only fits data known at build time, and each data change needs a new deployment ✅[^vue-ssr-guide].

**Scope.** These are core Vue 3.5 APIs, from vuejs.org and the `vuejs/core` source at tag `v3.5.47`. Nuxt 4.x appears only as an overview of what it layers on top.

## 2. Concept architecture

| Part | What it is | Source |
|---|---|---|
| `createSSRApp()` | Creates the app instead of `createApp()` when the HTML was pre-rendered: mounting it on the client hydrates rather than creating new DOM nodes | ✅[^vue-ssr-guide] |
| Universal code | The app-creation file and its dependencies, shared between server and client | ✅[^vue-ssr-guide] |
| `getSSRProps` | The directive hook that says which props a custom directive renders on the server | ✅[^vue-ssr-guide] |
| `vue/server-renderer` | Exports `renderToString`, `renderToNodeStream`, `pipeToNodeWritable`, `renderToWebStream`, `pipeToWebWritable` and `renderToSimpleStream`, each taking an `App` or a `VNode` | ✅[^vue-ssr-api] |
| SSR context | An optional object passed to a render call that records extra data during the render, such as Teleport content. Components read it with `useSSRContext()` | ✅[^vue-ssr-api] |
| `data-allow-mismatch` | A special attribute that suppresses hydration mismatch warnings | ✅[^vue-ssr-api] |
| Hydration strategy | Since 3.5, an async component can control when it is hydrated through a strategy (`defineAsyncComponent({ hydrate })`) | ✅[^vue-async] |
| `useId()` | Generates IDs that are unique per application, for form elements and accessibility attributes | ✅[^vue-helpers] |
| `onServerPrefetch()` | Registers an async function that is resolved before the component instance is rendered on the server | ✅[^vue-lifecycle] |
| Nuxt rendering modes | Universal rendering (the default) and client-side rendering, plus hybrid rendering, set per route with route rules, and rendering on CDN edge servers | ✅[^nuxt-rendering] |
| Nuxt payload | A JavaScript object at `useNuxtApp().payload` that carries server-fetched data to the client | ✅[^nuxt-data] |
| Nitro | Nuxt's server engine | ✅[^nuxt-intro] |

The flow, without mechanism: a request reaches the server, the server creates a fresh app, a renderer turns it into HTML (plus whatever the SSR context collected), the server wraps that HTML in a page, and the browser runs the client entry. That entry creates the same app with `createSSRApp()` and mounts it onto the existing markup.

## 3. How it works

### 3.1 The server render

1. **Compile.** Components compiled for SSR turn templates into string concatenations instead of virtual DOM render functions.
2. **No reactivity.** On the server, each request URL maps to one desired state, with no user interaction and no DOM updates, so reactivity is disabled by default during SSR.
3. **Lifecycle.** `mounted` / `onMounted` and `updated` / `onUpdated` are not called during SSR. The only hooks called are `beforeCreate` and `created` (in the Composition API, `setup()` or the root scope of `<script setup>`).
4. **Output.** `renderToString()` takes a Vue app instance and returns a Promise that resolves to the rendered HTML. The streaming renderers use the Node.js Stream API or the Web Streams API instead.
5. **Directives.** Most custom directives manipulate the DOM directly, so they are ignored during SSR. A directive declares what it renders on the server with the `getSSRProps` hook, which receives only the directive binding.
6. **Teleports.** Teleported content is not part of the rendered string. It is exposed on the `teleports` property of the SSR context, and you inject it into the page yourself.

Steps 1–6 ✅[^vue-ssr-guide]. One more hook runs only on the server: `onServerPrefetch()` is called only during server-side rendering, and when its callback returns a Promise, the server renderer waits for that Promise to resolve before rendering the component ✅[^vue-lifecycle].

### 3.2 The client hydration walk (source at `v3.5.47`)

On the client, the app created with `createSSRApp()` is the same app that ran on the server. Hydration matches each component to the DOM nodes it should control and attaches DOM event listeners ✅[^vue-ssr-guide]. The walk in `hydration.ts` handles each kind of difference as follows:

1. **Empty container.** If the mount container has no child nodes, Vue warns `Attempting to hydrate existing markup but container is empty. Performing full mount instead.` and mounts the app from scratch.
2. **Text node.** If a text node's data differs from the client vnode, Vue warns `Hydration text mismatch in`, showing the server and client values, then sets the node's data to the client value.
3. **Element text content.** If an element's `textContent` differs from the client text, Vue warns `Hydration text content mismatch on` unless text mismatches are allowed. In both cases it overwrites `textContent` with the client value.
4. **Extra children.** If the server element has more child nodes than the client vdom, Vue warns `Hydration children mismatch on` unless children mismatches are allowed, then removes the extra nodes.
5. **Wrong node.** On a node mismatch, Vue warns `Hydration node mismatch` unless the mismatch is allowed, removes the server-rendered node, and mounts the client vnode in its place.
6. **Attributes, class and style.** These are checked only in development or when the production mismatch-details feature flag is on, and not on nodes whose directives have `created` hooks. When a check fails, the warning says the mismatch "is check-only", that the DOM "will not be rectified in production due to performance overhead", and that "You should fix the source of the mismatch."
7. **One error.** Every reported mismatch also calls a function that runs `console.error('Hydration completed but contains mismatches.')` the first time only. The code comment says this error "should show up in production".

The detailed warnings in steps 1–6 are emitted under the condition `__DEV__ || __FEATURE_PROD_HYDRATION_MISMATCH_DETAILS__`, so production builds print them only with that feature flag on. Steps 1–7 and this condition ✅[^core-hydration].

### 3.3 Lazy hydration of async components

When an async component has resolved but its lazy hydration strategy has not fired yet, its subtree is left unhydrated, and Vue gives it a placeholder vnode that matches the DOM it adopted ✅[^core-hydration]. The strategies themselves:

1. **The contract.** A `HydrationStrategy` receives `hydrate` (call it to perform the hydration) and `forEachElement` (iterates the root elements of the component's non-hydrated DOM, allowing for fragments). It may return a teardown function, which Vue calls if the component is unmounted before it is hydrated.
2. **Idle.** `hydrateOnIdle(timeout = 10000)` calls `requestIdleCallback(hydrate, { timeout })`, and its teardown cancels the callback. Where `requestIdleCallback` is missing (the code comment names Safari), it falls back to `setTimeout(cb, 1)`.
3. **Visible.** `hydrateOnVisible(opts)` creates an `IntersectionObserver` with `opts` and hydrates on the first intersecting entry. It hydrates at once if an element is already inside the viewport, and for an element with `display: contents` it also observes the children.
4. **Media query.** `hydrateOnMediaQuery(query)` hydrates at once if `matchMedia(query)` matches, and otherwise on the first `change` event.
5. **Interaction.** `hydrateOnInteraction(events)` adds one-time listeners for the given event names. The first event removes them, hydrates, then dispatches a new event of the same type on the original target.

Steps 1–5 ✅[^core-strategies].

### 3.4 What Nuxt layers on top

1. **Universal rendering.** For a request, Nuxt runs the Vue code on the server and returns a fully rendered HTML page, or a cached one if the page was generated in advance. The same code then runs again in the browser and binds its listeners to the HTML, which Nuxt calls hydration. For route rules, the Nuxt server registers the matching middleware and wraps routes in cache handlers from the Nitro caching layer ✅[^nuxt-rendering].
2. **Data without a second fetch.** When `useFetch` or `useAsyncData` makes an API call on the server, the data is forwarded to the client in the payload, and the client uses it to avoid fetching the same data again during hydration. During the server render, Nuxt waits for the request to resolve before it serializes the page, whether or not the call is awaited (using `<Suspense>` and `onServerPrefetch` under the hood). The payload is serialized with devalue, which keeps types such as `Date`, `Map`, `Set` and `ref`. Responses from Nuxt server routes (the `server/` directory) are serialized with `JSON.stringify` instead ✅[^nuxt-data].
3. **Nitro.** In development, Nitro generates the server API from the files in `server/api/`. In production, it builds the app and the server into one `.output` directory that can be deployed to Node.js, serverless, workers, edge or static hosting ✅[^nuxt-intro].

## 4. Worked examples

### 4.1 The smallest server render

From the guide (Node.js in ES-module mode, `npm install vue`):

```js
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

const app = createSSRApp({
  data: () => ({ count: 1 }),
  template: `<button @click="count++">{{ count }}</button>`
})

renderToString(app).then((html) => {
  console.log(html)
})
```

`node example.js` prints `<button>1</button>`. The click handler is not in the output, and served as is, the button stays static, because Vue is not loaded in the browser ✅[^vue-ssr-guide].

### 4.2 Sharing the app between server and client

The guide moves app creation into `app.js`, a factory around `createSSRApp`. `client.js` calls `createApp().mount('#app')`, and the server calls the same factory inside its request handler. The browser also needs three things: the server serves the client files (`express.static`), the HTML shell loads `<script type="module" src="/client.js">`, and an import map resolves `import ... from 'vue'`. For per-request state, the factory creates the store too and provides it at the app level ✅[^vue-ssr-guide]:

```js
// called on each request
export function createApp() {
  const app = createSSRApp(/* ... */)
  const store = createStore(/* ... */)   // new store per request
  app.provide('store', store)
  return { app, store }                  // store also exposed for hydration
}
```

### 4.3 Streaming

The API reference's examples ✅[^vue-ssr-api]:

```js
// Node.js http handler
renderToNodeStream(app).pipe(res)
pipeToNodeWritable(app, {}, res)

// environment with a global ReadableStream
return new Response(renderToWebStream(app))

// with TransformStream (imported from 'stream/web' in Node.js)
const { readable, writable } = new TransformStream()
pipeToWebWritable(app, {}, writable)
return new Response(readable)
```

### 4.4 Teleport output and a directive's server props

```js
const ctx = {}
const html = await renderToString(app, ctx)
console.log(ctx.teleports) // { '#teleported': 'teleported content' }
```

That is the guide's Teleport example. The guide's directive sets `el.id = binding.value` in `mounted` on the client, and returns `{ id: binding.value }` from `getSSRProps(binding)` on the server ✅[^vue-ssr-guide].

### 4.5 Stable IDs and an allowed mismatch

```vue
<script setup>
import { useId } from 'vue'
const id = useId()
</script>
<template>
  <form>
    <label :for="id">Name:</label>
    <input :id="id" type="text" />
  </form>
</template>
```

This is the API reference's `useId()` example ✅[^vue-helpers]. For a value that is bound to differ, such as a date formatted in the user's locale: `<div data-allow-mismatch="text">{{ data.toLocaleString() }}</div>` ✅[^vue-ssr-api].

### 4.6 Lazy hydration

```js
import { defineAsyncComponent, hydrateOnVisible, hydrateOnInteraction } from 'vue'

const Below = defineAsyncComponent({
  loader: () => import('./Comp.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '100px' })
})
const Widget = defineAsyncComponent({
  loader: () => import('./Comp.vue'),
  hydrate: hydrateOnInteraction(['wheel', 'mouseover'])
})
```

These are the guide's options for `hydrateOnVisible` and its list form of `hydrateOnInteraction` ✅[^vue-async].

### 4.7 Nuxt: pages, a keyed fetch, mixed route rules

- Files `app/pages/about.vue`, `index.vue` and `posts/[id].vue` generate the routes `/about`, `/` and `/posts/:id`. On `/posts/1`, `useRoute().params.id` is `1` ✅[^nuxt-routing].
- `app/pages/users/[id].vue` reads `id` from `useRoute().params` and calls ``useAsyncData(`user:${id}`, () => myGetFunction('users', { id }))``, so each user gets its own key ✅[^nuxt-data].
- A `routeRules` block from the docs ✅[^nuxt-rendering]:

```ts
export default defineNuxtConfig({
  routeRules: {
    '/': { prerender: true },          // built at build time
    '/products/**': { swr: 3600 },     // on demand, cached 1 hour, revalidated in background
    '/blog': { isr: 3600 },            // like swr, cached on the CDN for 1 hour
    '/blog/**': { isr: true },         // generated once until the next deploy, on the CDN
    '/admin/**': { ssr: false },       // rendered only in the browser
  },
})
```

## 5. Reference & invariants

### 5.1 Renderers (`vue/server-renderer`)

| API | Signature | Note |
|---|---|---|
| `renderToString` | `(input: App \| VNode, context?: SSRContext) => Promise<string>` | |
| `renderToNodeStream` | `(input, context?) => Readable` | Not supported in the ESM build of `vue/server-renderer`: use `pipeToNodeWritable` instead |
| `pipeToNodeWritable` | `(input, context = {}, writable: Writable) => void` | |
| `renderToWebStream` | `(input, context?) => ReadableStream` | Where no global `ReadableStream` constructor exists, `pipeToWebWritable()` should be used |
| `pipeToWebWritable` | `(input, context = {}, writable: WritableStream) => void` | |
| `renderToSimpleStream` | `(input, context, options: SimpleReadable) => SimpleReadable` | Calls `push(chunk)` for each chunk, `push(null)` when done, and `destroy(err)` on an error |

All rows ✅[^vue-ssr-api].

### 5.2 `data-allow-mismatch`

- The documented values are `text`, `children` (the docs say only for direct children), `class`, `style` and `attribute`. With no value, every mismatch type is allowed ✅[^vue-ssr-api].
- In the source, the value is split on commas, so one attribute can list several types, and `children` also allows `text` mismatches ✅[^core-hydration].
- It affects reporting only: §6.2.

### 5.3 `useId()`

`useId(): string`. IDs are unique per application. Several calls in one component, and several instances of one component, each get a different ID. IDs are guaranteed to be stable across the server and client renders, so they do not cause hydration mismatches. With more than one Vue app on the same page, each app can be given its own prefix through `app.config.idPrefix` to avoid ID conflicts. `useId()` **should not** be called inside a `computed()`, because that may cause instance conflicts: declare the ID outside and reference it inside ✅[^vue-helpers].

### 5.4 Lazy hydration

Lazy hydration only applies when you use SSR, and needs Vue 3.5 or later. The built-in strategies must be imported one by one, so that unused ones can be tree-shaken ✅[^vue-async].

### 5.5 Rules for universal code

| Rule (modal verb as in the source) |
|---|
| To mount an app in hydration mode, use `createSSRApp()`, not `createApp()` |
| **Avoid** side effects that need cleanup in `setup()` / `created`, such as `setInterval`: move them into `onMounted` |
| Universal code **cannot assume** platform-specific APIs. Access browser-only APIs lazily, in client-only hooks such as `onMounted` |
| **Recommended:** create a new instance of the whole app, including the router and global stores, on each request, and provide shared state at the app level |
| **Avoid** targeting `body` with a Teleport under SSR, and **prefer** a dedicated container that holds only teleported content |

All rows ✅[^vue-ssr-guide]. In addition, call `useSSRContext()` only during SSR: the API reference's example guards the call with `import.meta.env.SSR` ✅[^vue-ssr-api].

### 5.6 Nuxt route rules

| Property | Meaning |
|---|---|
| `ssr: boolean` | `false` renders the matching routes only in the browser |
| `swr: number \| boolean` | Caches the response on the server or reverse proxy for a TTL (time to live). After the TTL expires, the cached response is still sent while the page is regenerated in the background |
| `isr: number \| boolean` | Like `swr`, but can also add the response to the CDN cache on platforms that support it (currently Netlify and Vercel). With `true`, the content persists in the CDN until the next deploy |
| `prerender: boolean` | Prerenders routes at build time as static assets |
| `redirect`, `proxy`, `cors`, `headers`, `noScripts`, `appMiddleware` | Server redirects, proxying, CORS headers, custom headers, no Nuxt scripts, and app middleware per path |

In addition:

- Routes using `isr` or `swr` also generate `_payload.json` files, which client-side navigation loads instead of fetching the data again.
- Hybrid rendering is not available with `nuxt generate`. An app prerendered with `nuxt generate` or `nuxt build --prerender` has no server endpoints, because no server is included in the output.
- `ssr: false` in `nuxt.config.ts` makes the whole app client-rendered, and you **should** then add `app/spa-loading-template.html` as the loading screen.

All rows and bullets ✅[^nuxt-rendering].

### 5.7 Nuxt `useFetch` / `useAsyncData`

- **Keys.** `useFetch` builds its key from the URL, the fetch options and where the call sits in the source code. `useAsyncData` uses its first argument as the key when it is a string, and otherwise generates a key from the call's location.
- **Shared keys.** Calls that share a key share their `data`, `error` and `status` refs. Across them, `handler`, `deep`, `transform`, `pick`, `getCachedData` and `default` **must** be consistent (a mismatch triggers a development warning), while `server`, `lazy`, `immediate`, `dedupe` and `watch` may differ.
- **`server: false`.** The call runs only on the client. On the first load, the data is not fetched before hydration completes. On later client-side navigation, it is awaited.
- **`lazy`.** By default, the composables block navigation through Vue's Suspense until they resolve. `lazy` skips that on client-side navigation, and you then handle the loading state with `status`.
- **`immediate: false`.** Stops `useFetch` from fetching as soon as it is called.
- **`pick` / `transform`.** Keep unwanted fields out of the payload sent from server to client, but do not stop them from being fetched.
- **Where to call.** `useFetch` is meant to be called in setup, or at the top level of a function in a lifecycle hook. Anywhere else, use `$fetch`.

All bullets ✅[^nuxt-data].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "SSR is always worth it"

This is false. The guide's first question is whether you need SSR at all. For an internal dashboard, where a few hundred extra milliseconds on initial load do not matter much, it calls SSR overkill. For the SEO of a handful of marketing pages, it says you probably want SSG instead. The harm of choosing SSR anyway is the cost from §1: a Node.js server where static hosting would do, and more CPU load, which under high traffic calls for caching ✅[^vue-ssr-guide]. **Instead:** choose SSR where time-to-content matters, and SSG where the data is known at build time.

### 6.2 Misconception: "`data-allow-mismatch` fixes the mismatch"

It does not. The API reference describes the attribute as suppressing hydration mismatch **warnings** ✅[^vue-ssr-api]. The source shows the same thing. The allow check gates only the warning and the `console.error`: element text is still overwritten with the client value, and a mismatched node is still removed and remounted ✅[^core-hydration]. The guide's phrase "suppress inevitable hydration mismatches" therefore means that the reports are suppressed, not the repair. **Harm:** on an avoidable mismatch, the attribute removes the report that points at the cause, while Vue still discards and remounts nodes, which the guide says costs rendering performance ✅[^vue-ssr-guide]. **Instead:** fix avoidable causes (§6.5), and keep the attribute for values that must differ, such as dates ✅[^vue-35-blog].

### 6.3 Misconception: "Vue repairs every mismatch"

The guide says Vue attempts to recover by adjusting the pre-rendered DOM to match the client state, at some rendering cost, and that in most cases the app keeps working. It still says to eliminate mismatches during development ✅[^vue-ssr-guide]. Both pages are Rank 1, and the source settles where the guide's statement holds. It holds for text, extra children and wrong nodes (§3.2). Attribute, class and style mismatches are check-only: the DOM "will not be rectified in production", and without the details flag a production build does not even check them ✅[^core-hydration]. **Harm:** a server-rendered attribute value that differs from the client's (for example a class) can stay in the page in production without any warning. **Instead:** treat every warning seen in development as a bug to fix before release.

### 6.4 "Error" or "warning"?

The guide calls a structural difference "a hydration mismatch error", and the API reference speaks of "hydration mismatch warnings" ✅[^vue-ssr-guide] [^vue-ssr-api]. Both are Rank 1, and the source settles it: both happen. Each mismatch type has its own `warn` (in development or with the flag), and one `console.error` is meant to show up in production ✅[^core-hydration].

### 6.5 Common mismatch causes and their fixes

- **Invalid HTML nesting.** The browser's parser corrects it, so the DOM no longer matches. `<p><div>hi</div></p>` is parsed as `<p></p><div>hi</div><p></p>`.
- **Random values.** They differ between the server run and the client run. Render that part only on the client (`v-if` plus `onMounted`, or a framework's `<ClientOnly>`), or use a seeded generator and send the seed in the serialized state.
- **Time zones.** The server's time zone may differ from the user's, and the user's may be unknown on the server, so convert to local time only on the client.

All three ✅[^vue-ssr-guide]. For generated IDs, use `useId()` (§5.3).

### 6.6 Cross-request state pollution

State declared at a module's root scope is a singleton. On the server, modules are usually initialized only once, at boot, and reused across requests, so a singleton mutated with one user's data can leak to another user's request. Re-initializing every module on each request is possible, but costly enough to hurt server performance significantly ✅[^vue-ssr-guide]. **Instead:** use the per-request factory of §4.2. The same root cause in a Node.js service is covered in [NestJS concurrency model](../../nestjs/concurrency/concurrency-model.md).

### 6.7 Server-side leaks and browser-only globals

- **Timers.** Unmount hooks never run during SSR, so a timer that `setup()` starts and `onUnmounted` clears stays around forever on the server.
- **Browser globals.** Universal code that uses `window` or `document` throws errors when it runs in Node.js. Mocking globals to make a non-universal library work is called hacky, and it may interfere with other libraries' environment detection.

Both ✅[^vue-ssr-guide]. In Nuxt, a library that relies on browser APIs and has side effects should be imported only from a component that runs on the client, because bundlers do not tree-shake imports of modules with side effects ✅[^nuxt-rendering].

### 6.8 Lazy hydration bugs reported on 3.5 (Rank 6 reports)

- **Detached node.** An issue reported on 3.5.33 says that with `hydrateOnVisible`, if the server-rendered node is detached before the `IntersectionObserver` callback runs, hydration throws a `TypeError` on a `null` parent. The reporter says this surfaces as an `unhandledrejection` that app-level try/catch cannot catch, and counts about 43k occurrences across about 12.8k users, mostly on Android WebView. The issue was closed on Jul 16, 2026 by PR #15092 ("skip lazy hydration for detached roots"), and the page names no release that ships the fix ✅[^issue-15091].
- **`v-html` rebuilt on hydration.** An issue filed against 3.5.47 (a regression since 3.5.39) says hydration re-assigns `innerHTML` for a dynamic `v-html`, replacing every server-rendered child even when the content is identical. The stated harm: on a prerendered site, every `v-html` block is re-parsed on cold load, and references to its nodes (listeners, measured layout, focus, selection) are lost. The cost is about 10 ms for 33 blocks at 4x CPU throttling, and the workaround is to render those blocks with `h()`. It was closed on Dec 8, 2026 by PR #16584, and the page names no release that ships the fix ✅[^issue-16583].

### 6.9 Misconception: "calling `$fetch` in setup is fine under SSR"

It is not. In setup, `$fetch` may fetch twice: once on the server to render the HTML, and again on the client during hydration. Nuxt says this can cause hydration issues, increase the time to interactivity and cause unpredictable behaviour ✅[^nuxt-data]. **Instead:** use `useFetch` or `useAsyncData`, which pass the server result to the client in the payload (§3.4).

### 6.10 Misconception: "`useFetch` never requests the same URL twice"

`useFetch` fetches only once in universal rendering, through the payload (§3.4). Its key includes the call's location, though, so two `useFetch` calls with the same URL in different components each make their own request. To share the data, give both calls the same explicit key ✅[^nuxt-data]. **Harm:** duplicate requests for the same data.

### 6.11 Auto-generated keys inside a wrapper composable

The auto-generated `useAsyncData` key reflects only where the call is written, so Nuxt recommends always passing your own key, notably in a custom composable that wraps `useAsyncData` ✅[^nuxt-data]. A community article (Nuxt 4.5.x, Rank 6) shows the harm: a wrapper called with two product IDs and no key gives both cards the first product, with no error. It adds that the server also fetched only once, so the wrong data is what ships in the payload. The same article says `useFetch`'s default key is made from the method, the URL and the reactive options, and leaves out the call location ✅[^devto-keys]. The Nuxt docs (Rank 1) include the location, so they govern (§5.7). **Instead:** build the key from the wrapper's arguments.

### 6.12 Misconception: "`await` on a lazy fetch waits for the data"

It does not on the client. Awaiting a lazy call (`useLazyFetch`, or `useFetch(..., { lazy: true })`) still blocks the server render. On client-side navigation, though, the `await` resolves at once: right after it, `data` still holds its default value, and you have to handle loading through `status`. Similarly, with `server: false`, `data` stays `undefined` inside `<script setup>` even when the call is awaited, because nothing is fetched until hydration completes. **Instead:** drop `lazy` if navigation should wait for the data ✅[^nuxt-data].

### 6.13 Misconception: "`useAsyncData` is a place for side effects"

It is not. Nuxt says `useAsyncData` is for fetching and caching data, not for side effects such as calling Pinia actions, which can run repeatedly with nullish values. **Instead:** use `callOnce` for side effects ✅[^nuxt-data].

### 6.14 Misconception: "route rules protect routes"

They do not. Route rules are not a security measure: `redirect` and `proxy` rules apply before server middleware, and the hosting platform may handle them without the request ever reaching your server, so do not use them for endpoints that require authorization ✅[^nuxt-rendering]. **Harm:** an endpoint you meant to guard with a route rule is reached without that guard. **Instead:** keep endpoints that require authorization out of `redirect` and `proxy` rules, as the docs say.

### 6.15 Dates from server routes become strings

The payload's devalue serialization does not apply to data from server routes fetched with `$fetch` or `useFetch`. A server route that returns `new Date()` gives `useFetch` data typed as `string` ✅[^nuxt-data].

### 6.16 ⚖️ open conflict: what `swr: true` means

The same Nuxt page says two things. Its `routeRules` example comments `'/products': { swr: true }` as "cached until API response changes" ✅[^nuxt-rendering]. Its property list says that with `true`, "a stale-while-revalidate header is added without a MaxAge" ✅[^nuxt-rendering]. Both are Rank 1, and no saved page settles which is right.

### 6.17 ⚖️ open conflict: how far `data-allow-mismatch="children"` reaches

The API reference says `children` "only allows mismatch for direct children" ✅[^vue-ssr-api]. In the `v3.5.47` source, the check for text and children mismatches walks up the parent elements to the nearest one that carries the attribute ✅[^core-hydration]. Both are Rank 1, and they describe the scope differently.

### 6.18 Who builds syntax on top of lazy hydration

The 3.5 announcement (2024) says the core API is intentionally lower level and that "the Nuxt team is already building higher-level syntax sugar" on it ✅[^vue-35-blog]. The current guide says such syntax "can potentially be built … in core or in higher level solutions" ✅[^vue-async]. Both describe the core API as low level. No saved page shows Nuxt's syntax, so this doc does not describe it.

### 6.19 "Nuxt instance unavailable" (Rank 6, Nuxt 3.7, 2023)

A 2023 post written for Nuxt 3.7 says the error comes from losing the Nuxt context after an `await` inside `try`/`catch` in middleware, and fixes it with `nuxtApp.runWithContext(() => navigateTo('/login'))` ✅[^mokkapps]. No saved page says whether Nuxt 4.x still behaves this way.

## References

- [Server-Side Rendering (SSR) guide](https://vuejs.org/guide/scaling-up/ssr.html) — Vue team, living. Rank 1. Backs: §1, §2, §3.1, §3.2, §4.1, §4.2, §4.4, §5.5, §6. [^vue-ssr-guide]
- [Server-Side Rendering API](https://vuejs.org/api/ssr.html) — Vue team, living. Rank 1. Backs: §2, §4.3, §4.5, §5.1, §5.2, §5.5, §6.2, §6.4, §6.17. [^vue-ssr-api]
- [Async Components: Lazy Hydration](https://vuejs.org/guide/components/async.html) — Vue team, living. Rank 1. Backs: §2, §4.6, §5.4, §6.18. [^vue-async]
- [Composition API: Helpers (`useId`)](https://vuejs.org/api/composition-api-helpers.html) — Vue team, living. Rank 1. Backs: §2, §4.5, §5.3. [^vue-helpers]
- [Composition API: Lifecycle Hooks (`onServerPrefetch`)](https://vuejs.org/api/composition-api-lifecycle.html) — Vue team, living. Rank 1. Backs: §2, §3.1. [^vue-lifecycle]
- [Announcing Vue 3.5](https://blog.vuejs.org/posts/vue-3-5) — Evan You, 2024. Rank 1. Backs: §6.2, §6.18. [^vue-35-blog]
- [`runtime-core/src/hydration.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts) — Vue core team, 2026. Rank 1. Backs: Summary, §3.2, §3.3, §5.2, §6.2–§6.4, §6.17. [^core-hydration]
- [`runtime-core/src/hydrationStrategies.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydrationStrategies.ts) — Vue core team, 2026. Rank 1. Backs: §3.3. [^core-strategies]
- [Nuxt: Introduction](https://nuxt.com/docs/4.x/getting-started/introduction) — Nuxt team, living. Rank 1. Backs: §2, §3.4. [^nuxt-intro]
- [Nuxt: Rendering Modes](https://nuxt.com/docs/4.x/guide/concepts/rendering) — Nuxt team, living. Rank 1. Backs: Summary, §2, §3.4, §4.7, §5.6, §6.7, §6.14, §6.16. [^nuxt-rendering]
- [Nuxt: Data Fetching](https://nuxt.com/docs/4.x/getting-started/data-fetching) — Nuxt team, living. Rank 1. Backs: §2, §3.4, §4.7, §5.7, §6.9–§6.13, §6.15. [^nuxt-data]
- [Nuxt: Routing](https://nuxt.com/docs/4.x/getting-started/routing) — Nuxt team, living. Rank 1. Backs: §4.7. [^nuxt-routing]
- [vuejs/core issue #15091: `hydrateOnVisible` on a detached node](https://github.com/vuejs/core/issues/15091) — a Vue user, 2026. Rank 6. Backs: §6.8. [^issue-15091]
- [vuejs/core issue #16583: hydration re-assigns `v-html`](https://github.com/vuejs/core/issues/16583) — a Vue user, 2026. Rank 6. Backs: §6.8. [^issue-16583]
- [useAsyncData Keys in Nuxt: Caching, Dedupe & the Sharing Bug](https://dev.to/parsajiravand/useasyncdata-keys-in-nuxt-caching-dedupe-the-sharing-bug-el1) — Parsa Jiravand, 2026. Rank 6. Backs: §6.11. [^devto-keys]
- [Nuxt Tip: How to Fix "Nuxt Instance Unavailable" Error](https://mokkapps.de/vue-tips/how-to-fix-nuxt-instance-unavailable-error-in-nuxt) — Michael Hoffmann, 2023. Rank 6. Backs: §6.19. [^mokkapps]

## Related

- [Web and mobile client problem classes](../../performance/code-review/problem-classes-web-and-mobile-clients.md) — hydration as React does it, and its performance problem classes.
- [Browser component framework practices](../../javascript/best-practices/browser-component-frameworks.md) — component-framework practices, with React hydration notes.
- [NestJS concurrency model](../../nestjs/concurrency/concurrency-model.md) and [request context with AsyncLocalStorage](../../nestjs/concurrency/request-context-and-async-local-storage.md) — why a singleton in one Node.js process is shared across requests.
- [ES modules](../../javascript/modules/es-modules.md) — a module is evaluated once, which is why module-level state is shared.
- [Event loop and async/await](../../javascript/async/event-loop-and-async-await.md) — how requests interleave in one process.
- Sibling Vue docs, linked once promoted: `knowledge/vue/components/` (async components, `Suspense`), `knowledge/vue/rendering/` (virtual DOM and patching), `knowledge/vue/router-and-state/` (router and Pinia on the server), `knowledge/vue/versions-and-migration.md`, and `knowledge/vite/` (Vite's SSR build).
