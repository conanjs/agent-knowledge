---
schema: knowledge-doc/v1
type: concept
topic: vue/router-and-state
status: verified
applies-to: ["vue-router 5.7.1 (file-based routing in the core package since 5.0.0)", "Vue 3.5.47", "router.vuejs.org and vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, vue-router, routing, routes, params, nested-routes, history-mode, lazy-loading, file-based-routing, typed-routes, definepage, spa]
derived-from: [vue/router-and-state/router-and-state-deep-dive.md]
ranked-sources: true
---

# Vue Router: routes, matching, history modes and file-based routing

## Summary
**TL;DR:** Vue Router is Vue's official client-side router: it ties the browser URL to the component that `RouterView` renders, and changes the URL without reloading the page ✅[^rt-start]. A route is data: a path that may hold `:params`, a component (lazily imported with `() => import()`), and optional `children`; the `history` option picks HTML5, hash or memory mode ✅[^rt-start][^rt-dynamic][^rt-nested][^rt-lazy][^rt-history]. Since Vue Router 5, the file-based routing plugin, which generates routes and their TypeScript types from page files, is part of the core package ✅[^rt-migrate][^rt-fbr].
**Use this when:** you set up or review routes, params, nested routes, the history mode and its server setting, lazy route loading, or file-based and typed routes in a Vue 3.5 app, or move from Vue Router 4 or `unplugin-vue-router` to Vue Router 5.
**Not this doc:** guards and the order they run in → `vue/router-and-state/navigation-guards.md`; shared state → `vue/router-and-state/pinia-stores.md`; the full narrative with its conflicts → `vue/router-and-state/router-and-state-deep-dive.md`.

Abbreviations: SPA = single-page application (one HTML page whose content the app swaps in the browser); SSR = server-side rendering (the server renders the first page's HTML); SEO = search-engine optimization; SFC = single-file component (a `.vue` file); 404 = the HTTP status "Not Found".

## Problem
An SPA never reloads the page, yet users expect the address bar, the back button and shared links to work. Client-side routing ties the URL to the content, and Vue Router is the official solution for it ✅[^rt-start]. Four things go wrong without knowing how it works:
- A link shared from an app in HTML5 mode opens a server 404 when the server has no fallback to `index.html` ✅[^rt-history].
- Going from `/users/johnny` to `/users/jolyne` reuses the same component instance, so code placed in some lifecycle hooks does not run for the new user ✅[^rt-dynamic].
- Wrapping a route component in Vue's async-component helper uses a feature the router docs say not to use for route components ✅[^rt-lazy].
- With file-based routing, routes changed at run time do not appear in the generated types ✅[^rt-fbr].

## Mental model
**Analogy:** the router is a building's reception desk. The directory board (the `routes` list) says which room (component) each room number (URL) leads to; `RouterView` is the doorway where the room appears; a room is furnished only when its first visitor walks in (lazy loading). The guards are the checks on the way in, covered in `vue/router-and-state/navigation-guards.md`.

**Artifact:** a router with one eager and one lazy route, and what one URL produces.
```js
// router.js
import { createRouter, createWebHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'

export const router = createRouter({
  history: createWebHistory(),                                       // HTML5 mode
  routes: [
    { path: '/', component: HomeView },                               // eager
    { path: '/users/:id', component: () => import('./views/User.vue') }, // lazy, own chunk
  ],
})

// main.js: install before mounting
createApp(App).use(router).mount('#app')

// App.vue template: <RouterLink to="/users/42">User 42</RouterLink> <RouterView />
// At /users/42, User.vue renders inside <RouterView> and route.params is { id: '42' }
```

**Terms:**

| Term | Plain English | Concrete example |
|---|---|---|
| router instance (`router`) | The desk itself: the object `createRouter()` returns ✅[^rt-start] | `useRouter()` in `<script setup>`, `this.$router` in the Options API ✅[^rt-start] |
| current route (`route`) | The visitor's current ticket: where the app is now ✅[^rt-start] | `useRoute()`, `this.$route`; `$router` and `$route` differ by one `r` ✅[^rt-start] |
| route record | One line on the directory board; records may be nested, so one URL can match several ✅[^rt-meta] | `{ path: '/posts', children: [{ path: 'new', … }] }`: `/posts/new` matches both records ✅[^rt-meta] |
| param | A blank in the room number that any value fills; it starts with a colon ✅[^rt-dynamic] | `/users/:username/posts/:postId` on `/users/eduardo/posts/123` gives `{ username: 'eduardo', postId: '123' }` ✅[^rt-dynamic] |
| `RouterView` | The doorway where the matched component appears; without one somewhere, nothing renders ✅[^rt-start] | `<RouterView />` in `App.vue` |
| `RouterLink` | A door sign that changes the URL without a page reload, used instead of a plain `<a>` ✅[^rt-start] | `<RouterLink to="/about">About</RouterLink>` |
| history mode | How the room number is written in the browser's address bar ✅[^rt-history] | `createWebHistory()`, `createWebHashHistory()`, `createMemoryHistory()` ✅[^rt-history] |

## How it works
Four actors take part:
- **The history** — its job: read and write the URL, via `createWebHistory()`, `createWebHashHistory()` or `createMemoryHistory()`.
- **The router instance** — its job: match a URL against the route records and run each navigation, via `createRouter({ history, routes })`.
- **`RouterView`** — its job: render the matched components, via one `RouterView` per level of nesting.
- **The build plugin** (optional) — its job: turn files under `src/pages` into routes and types, via `vue-router/vite`.

```
URL /user/eduardo/profile
   │  (history: createWebHistory)
   ▼
router.resolve ── matches records ──▶ [ { path: '/user/:id', component: User },
   │                                    { path: 'profile', component: UserProfile } ]
   ▼
guards run (navigation-guards.md) ──▶ confirmed
   ▼
top-level <RouterView>  renders User
   └── User's own <router-view> renders UserProfile
```

1. **Installing.** Router: `app.use(router)` registers `RouterView` and `RouterLink` globally, adds `$router` and `$route`, enables `useRouter()` and `useRoute()`, and triggers the resolution of the initial route; like most Vue plugins, `use()` needs to come before `mount()` ✅[^rt-start].
2. **Matching.** Router: a param matches the characters between two `/` and its value is exposed as `route.params`; the route object also carries `route.query` and `route.hash` ✅[^rt-dynamic]. To match anything including slashes, a param takes a custom regular expression in parentheses, as in `/:pathMatch(.*)*` for a 404 route ✅[^rt-dynamic].
3. **Nesting.** `RouterView`: a component rendered by a route may hold its own `<router-view>`, which the parent route's `children` array fills; `children` is just another routes array, so nesting can go as deep as needed ✅[^rt-nested]. A nested path that starts with `/` is treated as a root path, and a child with `path: ''` renders in the parent's `<router-view>` when only the parent's URL matches ✅[^rt-nested]. Since 4.1 a parent may omit `component`: the top-level `<router-view>` then skips it and renders the child, which groups routes under a path prefix, route meta or guards ✅[^rt-nested]. All matched records are on `route.matched`, and `route.meta` is a non-recursive merge of their `meta` fields from parent to child ✅[^rt-meta].
4. **Navigating.** Router: each navigation runs a fixed sequence of guards that may cancel or redirect it ✅[^rt-guards]; the steps and return values are in `vue/router-and-state/navigation-guards.md`.
5. **Lazy loading.** Router: `component` (and `components`) accepts a function that returns a Promise of a component; the router fetches it the first time the page is entered, then uses the cached version ✅[^rt-lazy]. The guide calls it a good idea to use dynamic imports for all routes, and with a bundler such as Vite or webpack this gives code splitting automatically ✅[^rt-lazy]. `import()` itself is covered in `javascript/modules/es-modules.md`.
6. **History.** History: HTML5 mode (`createWebHistory()`) is the recommended mode and gives normal-looking URLs such as `https://example.com/user/id` ✅[^rt-history]. Hash mode (`createWebHashHistory()`) puts the route after a `#`, which is never sent to the server, so the server needs no setting, but it has a bad impact on SEO ✅[^rt-history]. Memory mode (`createMemoryHistory()`) does not touch the URL and does not trigger the initial navigation, which suits Node.js and SSR; you push the initial navigation after `app.use(router)` ✅[^rt-history].
   - Server (network boundary): in HTML5 mode the server needs a catch-all fallback that serves `index.html` for any URL that matches no static asset, for example nginx's `try_files $uri $uri/ /index.html;` inside `location /` ✅[^rt-history].
7. **File-based routing (Vue Router 5).** Build plugin, at build and dev time:
   - **Setup.** Import the plugin from `vue-router/vite` and place `Vue()` after `VueRouter()` in the Vite plugins; pass the routes from `vue-router/auto-routes` to `createRouter()` ✅[^rt-fbr].
   - **Files to routes.** By default the plugin scans `src/pages` for `.vue` files and builds the routes from the file names ✅[^rt-fbr-conv]. An `index.vue` (all lowercase) gives an empty path; a folder with a `_parent.vue` that holds a `<RouterView>` gives a nested route; `[id].vue` gives `:id`, `[[id]].vue` the optional `:id?`, `[slugs]+.vue` the repeatable `:slugs+`, `[[slugs]]+.vue` `:slugs*`, and `[...path].vue` the catch-all `/:path(.*)` ✅[^rt-fbr-conv].
   - **Names.** Every generated route that has a component gets a name, by default derived from its file path, except the route a `_parent.vue` creates, which is anonymous by default, so only its children appear as navigable typed routes ✅[^rt-fbr-conv]. A custom `getRouteName()` overrides the default ✅[^rt-fbr-conv].
   - **Types.** Starting the dev server generates `typed-router.d.ts`, to be added to `tsconfig.json` with `"moduleResolution": "Bundler"`; the file says not to modify it and recommends committing it ✅[^rt-fbr]. Its `RouteNamedMap` maps each name to its path and params, and the Volar plugin (a plugin for Vue's TypeScript language tools) `vue-router/volar/sfc-typed-router` makes `useRoute()` return the route typed for the current page component ✅[^rt-fbr].
   - **Overrides.** The `definePage()` macro changes a page's route (meta, an alias) from inside the page, and its changes are reflected in `typed-router.d.ts` ✅[^rt-extend]; build-time hooks `extendRoute` and `beforeWriteFiles` can also change routes, and both may return a Promise ✅[^rt-extend].
8. **On a server.** Router, per request: server modules are usually initialized once and reused across requests, so vuejs.org recommends a new instance of the whole app, including the router, for each request ✅[^vue-ssr].

**Vue Router 4 → 5.** Vue Router 5 merges `unplugin-vue-router` into the core package and, for Vue Router 4 users without `unplugin-vue-router`, has no breaking changes except in its IIFE build (a build for a plain `<script>` tag) ✅[^rt-migrate][^rt-v5]. The upgrade steps, including the import changes for `unplugin-vue-router` users, are in `vue/versions-and-migration.md`.

## Worked example
A Vite app switches to file-based routing with four page files. The plugin turns them into these routes, and the generated `typed-router.d.ts` names them:

| File under `src/pages/` | Path | Generated name | Renders |
|---|---|---|---|
| `index.vue` | `/` ✅[^rt-fbr-conv] | `'/'` ✅[^rt-fbr] | `index.vue` |
| `about.vue` | `/about` ✅[^rt-fbr-conv] | `'/about'` ✅[^rt-fbr] | `about.vue` |
| `users/index.vue` | `/users` ✅[^rt-fbr-conv] | `'/users/'` ✅[^rt-fbr-conv] | `users/index.vue` |
| `users/[id].vue` | `/users/:id`, `id` a route param ✅[^rt-fbr-conv] | `'/users/[id]'`, typed with an `id` param ✅[^rt-fbr] | `users/[id].vue` |

1. `src/main.ts` imports `routes` from `vue-router/auto-routes` and passes them to `createRouter({ history: createWebHistory(), routes })` ✅[^rt-fbr].
2. The user opens `/users/42`: `users/[id].vue` renders in `RouterView`, and `route.params.id` holds the matched segment ✅[^rt-fbr-conv][^rt-dynamic].
3. The team adds `users/_parent.vue` with a `<RouterView>`: the plugin now generates a `/users` record whose component is `_parent.vue`, which renders `users/index.vue` in its `<RouterView>`; that parent route is anonymous, so only the children stay navigable typed routes ✅[^rt-fbr-conv].
4. The team adds `users.create.vue` at the top of `src/pages/`: the dot becomes a slash, so `/users/create` exists without being nested in the users layout ✅[^rt-fbr-conv].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Only the param changes (`/users/johnny` → `/users/jolyne`) | The same component instance is reused, so some lifecycle hooks are not called again; watch `route.params.id`, or use `onBeforeRouteUpdate`, which can also cancel the navigation ✅[^rt-dynamic]. In the lab, Vue Router 5.7.1 going from `/users/2` to `/users/3` ran `beforeEach`, `beforeRouteUpdate`, `beforeResolve` and `afterEach`, with no `beforeEnter` and no new `mounted` ✅[^lab] | Reusing the instance is cheaper than destroying and re-creating it ✅[^rt-dynamic] |
| HTML5 mode, deep link opened directly, no server setting | The server answers 404 ✅[^rt-history] | The server has no file at that path; add the `index.html` fallback ✅[^rt-history] |
| HTML5 mode with the fallback | The server no longer reports 404 errors; the guide says you should add a catch-all route in the app that shows a 404 page, or, on a Node.js server, match the URL with the router on the server and answer 404 when no route matches ✅[^rt-history] | Every unknown path now serves `index.html` ✅[^rt-history] |
| Two catch-all spellings: `/:pathMatch(.*)*` (dynamic-matching page) and `/:pathMatch(.*)` (history-mode caveat) | Both match any path ✅[^rt-dynamic][^rt-history]. The trailing `*` makes the param an array of segments, or an empty string at `/`; without it the param is one string whose slashes are percent-encoded when you navigate to the named route with params. With a path string such as `router.push('/not/found')` the modifier is not needed ✅[^rt-dynamic] | `*` is a repeatable param modifier, not part of the regular expression ✅[^rt-dynamic] |
| Parent `/user/:id` and its empty-path child both named | Reloading the page always shows the nested child ✅[^rt-nested] | A reload is a navigation to the path, not to the parent's name ✅[^rt-nested] |
| App loaded from a `file://` URL (Electron) | Use hash mode ✅[^rt-history] | HTML5 mode cannot reliably change the path of a `file://` URL ✅[^rt-history] |
| App loaded in an `about:` URL (iframe `srcdoc`) | Use memory mode ✅[^rt-history] | Browsers do not let the other modes change that URL ✅[^rt-history] |
| Memory mode in a browser app | Works, but is not recommended: there is no history, so back and forward do not work ✅[^rt-history] | Memory mode keeps its own internal URL ✅[^rt-start] |
| App deployed to a subfolder | Set the router's `base` and adjust the server rules to the subfolder ✅[^rt-history] | The server examples assume the root folder ✅[^rt-history] |
| `defineAsyncComponent(() => import(…))` as a route component | Do not: the route component itself should just be a function; an async component may be used inside it ✅[^rt-lazy] | Route lazy loading and async components are distinct features ✅[^rt-lazy] |
| Functional component as a route component | Give the function a `displayName` ✅[^rt-lazy] | Otherwise the router cannot tell it from a lazy-loading function ✅[^rt-lazy] |
| Both `users.vue` and `users/_parent.vue` | An error, `VUE_ROUTER_B0032` ✅[^rt-fbr-conv] | Both define the same parent component ✅[^rt-fbr-conv] |
| A parent `users.vue` next to its folder | The route has a name, so you can navigate to it, and its `<RouterView>` then renders nothing ✅[^rt-fbr-conv] | Only `_parent.vue` routes are anonymous by default ✅[^rt-fbr-conv] |
| A variable inside `definePage()`, or a `beforeEnter` in it | Not supported; use a global guard with route meta, or add the guard at run time ✅[^rt-extend] | The argument is extracted at build time and removed from `<script setup>` ✅[^rt-extend] |
| `routes` changed at run time before `createRouter()` | Works as an escape hatch, but the change is not in `typed-router.d.ts` ✅[^rt-extend][^rt-fbr] | Types come from build-time routes ✅[^rt-fbr] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Vue Router | Recommended for most SPAs ✅[^vue-routing] | A full-featured library to learn and ship |
| Hand-rolled routing (dynamic components plus `hashchange` or the History API) | No full-featured router library ✅[^vue-routing] | The guide offers it only for very simple routing ✅[^vue-routing] |
| HTML5 mode | Normal URLs; the recommended mode ✅[^rt-history] | Needs the server fallback, and then the 404 route ✅[^rt-history] |
| Hash mode | No server setting ✅[^rt-history] | Bad for SEO ✅[^rt-history] |
| Lazy route components | Code splitting with Vite or webpack ✅[^rt-lazy] | Each page's code is fetched the first time it is entered ✅[^rt-lazy] |
| File-based routing | No `routes` array to maintain; generated types ✅[^rt-fbr] | `definePage()` limits; run-time route changes are not typed ✅[^rt-extend] |

## Takeaways
- Use `createWebHistory()` with a server fallback to `index.html`, and add an in-app catch-all route that shows a 404 page. [rule-candidate]
- Load route components lazily as `() => import('./views/X.vue')`, which the guide suggests for all routes; never wrap a route component in `defineAsyncComponent()`. [rule-candidate]
- React to a param change with `watch(() => route.params.id, …)` or `onBeforeRouteUpdate`, not with mount hooks. [rule-candidate]
- With file-based routing, put a folder's layout in its `_parent.vue` (never also in a `users.vue` next to the folder), and commit the generated types file.
- On a server, create a new router (and app) per request.

## Verification status
- Verified: 100 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0, vue-router 5.7.1 with memory history; probe `src/router.mjs`, check 2 "`/users/2` -> `/users/3`", output `research/vue/lab-2026-12-16/out/router.txt`: `global.beforeEach > User.beforeRouteUpdate > global.beforeResolve > global.afterEach`). [^lab]
- `vue/router-and-state/router-and-state-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Getting Started | Vue Router](https://router.vuejs.org/guide/) — Vue Router team, living (read 2026-12-16). Rank 1. Backs: official client-side router, `router` and `route`, `RouterView`, `RouterLink`, installing, memory history's internal URL. [^rt-start]
- [Dynamic Route Matching with Params | Vue Router](https://router.vuejs.org/guide/essentials/dynamic-matching.html) — Vue Router team, living. Rank 1. Backs: params, `route.params`, instance reuse, catch-all regular expression and repeatable modifier. [^rt-dynamic]
- [Nested Routes | Vue Router](https://router.vuejs.org/guide/essentials/nested-routes.html) — Vue Router team, living. Rank 1. Backs: `children`, root paths, empty child path, named parent and child, parents without a component (4.1+). [^rt-nested]
- [Route Meta Fields | Vue Router](https://router.vuejs.org/guide/advanced/meta.html) — Vue Router team, living. Rank 1. Backs: route records, `route.matched`, `route.meta` merge. [^rt-meta]
- [Navigation Guards | Vue Router](https://router.vuejs.org/guide/advanced/navigation-guards.html) — Vue Router team, living. Rank 1. Backs: guards cancel or redirect a navigation. [^rt-guards]
- [Lazy Loading Routes | Vue Router](https://router.vuejs.org/guide/advanced/lazy-loading.html) — Vue Router team, living. Rank 1. Backs: lazy components, caching, code splitting, async and functional route components. [^rt-lazy]
- [Different History modes | Vue Router](https://router.vuejs.org/guide/essentials/history-mode.html) — Vue Router team, living. Rank 1. Backs: the three modes, server fallback and nginx rule, 404 caveat, `file://` and `about:` URLs, subfolders. [^rt-history]
- [Getting Started (file-based routing) | Vue Router](https://router.vuejs.org/file-based-routing/) — Vue Router team, living. Rank 1. Backs: plugin setup, `vue-router/auto-routes`, `typed-router.d.ts`, `RouteNamedMap`, Volar plugin, run-time changes not typed. [^rt-fbr]
- [File Conventions | Vue Router](https://router.vuejs.org/file-based-routing/file-based-routing.html) — Vue Router team, living. Rank 1. Backs: `src/pages` scan, index routes, `_parent.vue`, names, bracket params, catch-all, dot nesting, `VUE_ROUTER_B0032`. [^rt-fbr-conv]
- [Extending Routes (docs source at tag v5.7.1)](https://github.com/vuejs/router/blob/v5.7.1/packages/docs/file-based-routing/extending-routes.md) — Vue Router team, v5.7.1. Rank 1. Backs: `extendRoute`, `beforeWriteFiles`, `definePage()` and its limits, run-time route changes. [^rt-extend]
- [Migrating to Vue Router 5 | Vue Router](https://router.vuejs.org/guide/migration/v4-to-v5.html) — Vue Router team, living. Rank 1. Backs: the merge into core, the upgrade commands and imports, `route-map.d.ts`, Vue Router 6 plans. [^rt-migrate]
- [Release v5.0.0 · vuejs/router](https://github.com/vuejs/router/releases/tag/v5.0.0) — Vue Router team, v5.0.0 release notes. Rank 1. Backs: `unplugin-vue-router` merged into core with no breaking changes except the IIFE build. [^rt-v5]
- [Routing | Vue.js](https://vuejs.org/guide/scaling-up/routing.html) — Vue team, living. Rank 1. Backs: Vue Router recommended for most SPAs; routing from scratch. [^vue-routing]
- [Server-Side Rendering (SSR) | Vue.js](https://vuejs.org/guide/scaling-up/ssr.html) — Vue team, living. Rank 1. Backs: a new app and router per request. [^vue-ssr]

## Related
- `vue/router-and-state/navigation-guards.md` — every guard, the resolution order and return values.
- `vue/router-and-state/pinia-stores.md` — shared state, and stores used inside guards.
- `vue/router-and-state/router-and-state-deep-dive.md` — the whole router and state story.
- `vue/lab-setup.md` — how the router probe was run.
- `vue/ssr/` — rendering the app on the server (sibling subtopic).
- `vue/typescript/` — the TypeScript setup that typed routes plug into (sibling subtopic).
- `javascript/modules/es-modules.md` — dynamic `import()`, the base of lazy routes.
- `javascript/best-practices/browser-loading-and-delivery.md` — loading route code on demand (`JB-L6`).
- `vite/` — the build tool whose plugin generates the routes.
