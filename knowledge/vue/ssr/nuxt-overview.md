---
schema: knowledge-doc/v1
type: concept
topic: vue/ssr
status: verified
applies-to: ["Nuxt 4.7.1 (nuxt.com/docs/4.x read 2026-12-16)", "Vue 3.5.47", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nuxt, ssr, file-routing, useFetch, useAsyncData, payload, route-rules, hybrid-rendering, nitro, edge-side-rendering]
derived-from: [vue/ssr/ssr-deep-dive.md]
ranked-sources: true
---

# What Nuxt adds to Vue server-side rendering

## Summary
**TL;DR:** Nuxt 4 is a framework on top of Vue with server-side rendering (SSR) built in: a router generated from the files in `app/pages/`, data composables (`useFetch`, `useAsyncData`) whose server result reaches the browser in a payload so it is not fetched twice, rendering modes chosen for the whole app or per route with route rules, and a server engine, Nitro ✅[^nuxt-intro][^nuxt-routing][^nuxt-data][^nuxt-rendering]. The Vue guide lists that work for production SSR (two builds, universal routing, data fetching and stores) and highly recommends a Vue framework with built-in SSR support if you need SSR ✅[^ssr-guide].
**Use this when:** you decide between hand-rolled Vue SSR and Nuxt, read a Nuxt 4 app for the first time, choose a rendering mode or route rule, or chase a double fetch or two components showing the same data.
**Not this doc:** Vue's own SSR and hydration → `vue/ssr/ssr-and-hydration.md`; mismatch warnings → `vue/ssr/hydration-mismatches.md`; the full Nuxt API → [nuxt.com/docs](https://nuxt.com/docs/4.x/getting-started/introduction). This is an overview, not a Nuxt topic.

## Problem
Moving from the Vue guide's bare SSR example to a production app means coordinating two builds of the same app (one for the client, one for the server), rendering the HTML with the right asset links and resource hints, possibly mixing SSR and static generation, and making routing, data fetching and stores work on both sides ✅[^ssr-guide]. Data is the easiest place to get wrong: calling `$fetch` in a component's setup may fetch the data twice, once on the server to render the HTML and again in the browser during hydration, which Nuxt says can cause hydration issues, increase the time to interactivity and cause unpredictable behaviour ✅[^nuxt-data].

## Mental model
**Analogy:** Vue is the engine; Nuxt is the car built around it. The chassis is the file router, the fuel line is the payload (it carries data fetched on the server to the browser, so the browser does not fetch it again), the gearbox is the route rules (each route can be driven differently), and the garage is Nitro, which builds and serves the whole thing.

**Terms:**
- **Payload**: a JavaScript object at `useNuxtApp().payload` that the client uses to avoid fetching the same data again during hydration ✅[^nuxt-data]. Example: the result of `useFetch('/api/data')` made on the server.
- **Route rules**: per-route settings in `nuxt.config.ts` that change the rendering mode or assign a cache strategy ✅[^nuxt-rendering]. Example: `'/admin/**': { ssr: false }`.
- **Nitro**: the Nuxt server engine ✅[^nuxt-intro]. Example: it turns `server/api/` files into the server API.

**Artifact:** the routes Nuxt generates from a `pages/` folder ✅[^nuxt-routing]:
```text
app/pages/about.vue       ->  /about
app/pages/index.vue       ->  /
app/pages/posts/[id].vue  ->  /posts/:id
```

## How it works
Four actors take part:
- **The Nuxt app** (pages, components, composables) — its job: render on the server, then hydrate and run in the browser.
- **The data composables** (`useFetch`, `useAsyncData`) — their job: fetch once and hand the result over through the payload.
- **Route rules** — their job: decide per route how the server responds.
- **Nitro** — its job: run the server in development and build the deployable output.

1. **File routing.** Every Vue file in `app/pages/` creates a route; Nuxt routing is based on vue-router, and dynamic imports per page give code-splitting ✅[^nuxt-routing]. `useRoute()` exposes the parameters: on `/posts/1`, `route.params.id` is `1` ✅[^nuxt-routing]. After hydration, `<NuxtLink>` navigates in JavaScript without full-page reloads, and when a link enters the viewport, Nuxt prefetches the linked page's components and payload ✅[^nuxt-routing].
2. **Universal rendering (the default).** For a request, Nuxt runs the Vue code on the server and returns a fully rendered HTML page, or a cached one if the page was generated in advance; the same code then runs in the browser and binds its listeners to the HTML, which Nuxt calls hydration ✅[^nuxt-rendering]. Middlewares and pages run on the server and on the client during hydration; plugins can run on either or both; components can be forced to run on the client only ✅[^nuxt-rendering].
3. **Fetch once, hand over in the payload.** `useFetch` is a wrapper around `$fetch` that fetches data only once in universal rendering, and `useAsyncData` offers more fine-grained control ✅[^nuxt-data]. When either makes an API call on the server, the data is forwarded to the client in the payload ✅[^nuxt-data]. During the server render, Nuxt waits for the request to resolve before serializing the page whether or not the call is awaited (`<Suspense>`, and `onServerPrefetch` under the hood) ✅[^nuxt-data]. The payload is serialized with devalue, which also carries types such as regular expressions, `Date`, `Map`, `Set`, `ref` and `reactive` ✅[^nuxt-data].
4. **Keys.** `useFetch` builds its key from the URL, the fetch options and the location of the call in the source code; `useAsyncData` uses its first argument as the key when it is a string, and otherwise generates one from the call's location ✅[^nuxt-data]. Calls that share a key share their `data`, `error` and `status` refs; across them, the handler, `deep`, `transform`, `pick`, `getCachedData` and `default` must be consistent, while `server`, `lazy`, `immediate`, `dedupe` and `watch` can safely differ ✅[^nuxt-data].
5. **Navigation waits by default.** The composables wait for their async function before navigating to a new page, using Vue's `Suspense`; the `lazy` option skips that on client-side navigation, and you then handle the loading state through `status` ✅[^nuxt-data]. With `server: false`, the call runs only on the client: on the first load the data is not fetched before hydration completes, while on later client-side navigation it is awaited ✅[^nuxt-data].
6. **Rendering modes.** `ssr: false` in `nuxt.config.ts` makes the whole app client-rendered, and you should then add `app/spa-loading-template.html` as the loading screen ✅[^nuxt-rendering]. Route rules give hybrid rendering: the Nuxt server registers the matching middleware and wraps routes in cache handlers from the Nitro caching layer ✅[^nuxt-rendering]. The rule properties are `redirect`, `proxy`, `ssr`, `cors`, `headers`, `swr`, `isr`, `prerender`, `noScripts` and `appMiddleware` ✅[^nuxt-rendering]. `swr` (stale-while-revalidate) caches the response on the server or reverse proxy for a TTL (time to live), and after it expires sends the cached response while the page is regenerated in the background; `isr` (incremental static regeneration) behaves the same but can also add the response to the CDN (content delivery network) cache on platforms that support it (currently Netlify or Vercel) ✅[^nuxt-rendering]. Routes using `isr` or `swr` also generate `_payload.json` files, which client-side navigation loads instead of fetching the data again ✅[^nuxt-rendering].
7. **Nitro.** In development, Nitro uses Rollup and Node.js workers for the server code and context isolation, and generates the server API from `server/api/` and server middleware from `server/middleware/` ✅[^nuxt-intro]. In production, it builds the app and the server into one `.output` directory that can be deployed to Node.js, serverless, workers, edge-side rendering or static hosting ✅[^nuxt-intro]. Edge-side rendering (ESR) renders on a CDN's edge servers; Nuxt calls it more a deployment target than a rendering mode, and it is possible thanks to Nitro ✅[^nuxt-rendering].

## Worked example
One page through Nuxt, from the docs' `app/pages/users/[id].vue` ✅[^nuxt-data]:

```vue
<script setup lang="ts">
const { id } = useRoute().params
const { data, error } = await useAsyncData(`user:${id}`, () => {
  return myGetFunction('users', { id })
})
</script>
```

1. The browser requests `/users/42`. File routing maps it to `users/[id].vue`, the same convention that maps `/posts/1` to `posts/[id].vue` ✅[^nuxt-routing], so `id` is `42` and the key is `user:42`.
2. On the server, Nuxt runs the handler and waits for it before serializing the page ✅[^nuxt-data]. The HTML arrives with the user already rendered, and the result travels to the browser in the payload ✅[^nuxt-data].
3. In the browser, the same page code runs again during hydration; the payload gives it the data, so the user is not fetched a second time ✅[^nuxt-data].
4. A `<NuxtLink>` to `/users/43` navigates in JavaScript ✅[^nuxt-routing]. The key is now `user:43`, the handler runs in the browser, and navigation waits for it because the call is not `lazy` ✅[^nuxt-data].

The same app can mix modes per route; the docs' route rules ✅[^nuxt-rendering]:
```ts
export default defineNuxtConfig({
  routeRules: {
    '/': { prerender: true },        // pre-rendered at build time
    '/products/**': { swr: 3600 },   // generated on demand, cached for 1 hour, revalidated in the background
    '/blog/**': { isr: true },       // generated once until the next deployment, cached on the CDN
    '/admin/**': { ssr: false },     // rendered only in the browser
  },
})
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `$fetch` in a component's setup | May fetch twice, on the server and again during hydration ✅[^nuxt-data] | `$fetch` has no payload mechanism; it suits requests made only from the browser ✅[^nuxt-data] |
| Two `useFetch` calls with the same URL in different components | Each performs its own request ✅[^nuxt-data] | The key includes the call's location; give both the same explicit key to share the data ✅[^nuxt-data] |
| A composable that wraps `useAsyncData` without a key | The auto-generated key reflects only where `useAsyncData` is written, so Nuxt recommends always passing your own key, notably in such a wrapper ✅[^nuxt-data]. A community article (Nuxt 4.5.x) shows two product IDs through one wrapper giving both cards the first product, with no error ✅[^devto-keys] | Every call of the wrapper has the same call site. The same article says `useFetch`'s default key leaves out the location; the Nuxt docs include it and govern ✅[^nuxt-data][^devto-keys] |
| Shared key, different `deep` (or handler, `transform`, `pick`, `getCachedData`, `default`) | A development warning ✅[^nuxt-data] | Those options must be consistent across calls with the same key ✅[^nuxt-data] |
| `await useFetch(url, { lazy: true })` | Still blocks the server render; on client-side navigation the `await` resolves at once and `data` holds its default value ✅[^nuxt-data] | `await` and `lazy` are independent; drop `lazy` if navigation should wait ✅[^nuxt-data] |
| `server: false`, awaited in `<script setup>` | `data` stays `undefined` there ✅[^nuxt-data] | Nothing is fetched until hydration completes ✅[^nuxt-data] |
| `useAsyncData` used to call a Pinia action | Can run repeatedly with nullish values ✅[^nuxt-data] | It is for fetching and caching data; use `callOnce` for side effects ✅[^nuxt-data] |
| `pick` or `transform` to cut a large response | The unwanted fields are still fetched, but kept out of the payload ✅[^nuxt-data] | They shape what is serialized, not the request ✅[^nuxt-data] |
| A server route returns `new Date()` | `useFetch` gets data typed as `string` ✅[^nuxt-data] | Responses from `server/` are serialized with `JSON.stringify`, not devalue ✅[^nuxt-data] |
| `useFetch` called outside setup | Not its intended use; call it in setup or at the top level of a function in a lifecycle hook, otherwise use `$fetch` ✅[^nuxt-data] | — |
| A route rule used to guard an endpoint | Route rules are not a security measure; `redirect` and `proxy` rules apply before server middleware and may be handled by the hosting platform without reaching your server ✅[^nuxt-rendering] | Do not use them for endpoints that require authorization ✅[^nuxt-rendering] |
| `nuxt generate` or `nuxt build --prerender` | No server endpoints, because no server is in the output; hybrid rendering is not available with `nuxt generate` ✅[^nuxt-rendering] | Use `nuxt build` when you need server functionality ✅[^nuxt-rendering] |
| A library that relies on browser APIs and has side effects | Import it only from a component that runs on the client ✅[^nuxt-rendering] | Bundlers do not tree-shake imports of modules with side effects ✅[^nuxt-rendering] |

**⚖️ open conflict: what `swr: true` means.** The rendering page's `routeRules` example comments `'/products': { swr: true }` as "cached until API response changes" ✅[^nuxt-rendering]. The same page's property list says that with `true`, "a stale-while-revalidate header is added without a MaxAge" ✅[^nuxt-rendering]. Both are Rank 1, and no saved page settles which is right.

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Universal rendering (default) | Immediate access to content; crawlers index the HTML without overhead ✅[^nuxt-rendering] | A server must run to render pages on the fly; server and browser offer different APIs ✅[^nuxt-rendering] |
| Client-side rendering (`ssr: false`) | No server-compatibility concerns, hosting on any static server, keeps working offline ✅[^nuxt-rendering] | Users wait for the JavaScript to download, parse and run; search indexing takes longer ✅[^nuxt-rendering] |
| Hybrid rendering with route rules | A rendering mode or cache strategy per route ✅[^nuxt-rendering] | Not available with `nuxt generate` ✅[^nuxt-rendering] |
| Pre-rendering (`nuxt generate`) | Every page as a static HTML file for static hosting ✅[^nuxt-rendering] | No server endpoints ✅[^nuxt-rendering] |

## Takeaways
- Fetch a page's initial data with `useFetch` or `useAsyncData`, not with bare `$fetch` in setup; keep `$fetch` for event handlers. [rule-candidate]
- In every composable that wraps `useAsyncData`, pass an explicit key built from the composable's arguments. [rule-candidate]
- Never rely on route rules for authorization. [rule-candidate]
- Use `callOnce` for side effects, and handle `status` whenever a call is `lazy` or `server: false`.

## Verification status
- Verified: 73 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/ssr/ssr-deep-dive.md` — the judged deep dive this doc was distilled from.
- [Server-Side Rendering (SSR) guide](https://vuejs.org/guide/scaling-up/ssr.html) — Vue team, living. Rank 1. Backs: what production SSR involves, the recommendation to use a framework. [^ssr-guide]
- [Nuxt: Introduction](https://nuxt.com/docs/4.x/getting-started/introduction) — Nuxt team, living. Rank 1. Backs: built-in SSR, Nitro in development and production. [^nuxt-intro]
- [Nuxt: Routing](https://nuxt.com/docs/4.x/getting-started/routing) — Nuxt team, living. Rank 1. Backs: file routing, route parameters, `<NuxtLink>` navigation and prefetching. [^nuxt-routing]
- [Nuxt: Data Fetching](https://nuxt.com/docs/4.x/getting-started/data-fetching) — Nuxt team, living. Rank 1. Backs: `$fetch` fetching twice, payload, waiting during the server render, devalue, keys, shared state, `lazy`, `server: false`, `callOnce`, `pick`/`transform`, server-route serialization, the `[id].vue` example. [^nuxt-data]
- [Nuxt: Rendering Modes](https://nuxt.com/docs/4.x/guide/concepts/rendering) — Nuxt team, living. Rank 1. Backs: universal, client-side and hybrid rendering, route rule properties, `_payload.json`, edge-side rendering, security note, `nuxt generate`, side-effect imports, the `swr: true` wording. [^nuxt-rendering]
- [useAsyncData Keys in Nuxt: Caching, Dedupe & the Sharing Bug](https://dev.to/parsajiravand/useasyncdata-keys-in-nuxt-caching-dedupe-the-sharing-bug-el1) — Parsa Jiravand, 2026. Rank 6. Backs: Edge cases, the wrapper-key example and its `useFetch` key claim. [^devto-keys]

## Related
- `vue/ssr/ssr-and-hydration.md` — the Vue mechanism Nuxt builds on.
- `vue/ssr/hydration-mismatches.md` — mismatches, which a double fetch can cause.
- `vue/ssr/ssr-deep-dive.md` — the full narrative with all sources.
- `vue/components/built-in-components.md` — Vue's `Suspense`, which Nuxt uses to hold navigation.
- `javascript/best-practices/browser-network-requests.md` — request practices in the browser.
- `vite/` — the build tool Nuxt uses by default (another session's topic).
