---
schema: deep-dive/v1
topic: vue/router-and-state
status: draft
applies-to: ["vue-router 5.7.1", "pinia 4.1.0", "vue 3.5.47"]
last-updated: 2026-12-16
synthesized-into: []
tags: [vue, vue-router, pinia, routing, navigation-guards, lazy-loading, file-based-routing, typed-routes, state-management, ssr]
ranked-sources: true
---

# Vue Router 5 and Pinia 4: routing, navigation guards and stores

## Summary
**TL;DR:** Vue Router maps the browser URL to components. Each navigation runs through a fixed 12-step resolution flow in which guards may cancel it or redirect it ✅[^rt-guards]. Pinia holds state shared across components in stores that `defineStore()` creates from either an options object or a setup function ✅[^pn-intro][^pn-core]. A plain `reactive()` object exported from a module is enough for small client-only state, but not for server rendering (§6, item 11).
**Use this when:** you set up or review routing (routes, params, nested routes, history mode, guards, lazy routes, file-based or typed routes) or shared state (Pinia stores, `storeToRefs`, plugins, server-side rendering) in a Vue 3.5 app, or upgrade Vue Router 4 → 5 or Pinia 3 → 4.
**Depth:** the router's parts and terms; matching, nesting and the three history modes; the full navigation resolution flow and every guard return value; lazy loading; file-based routing and its generated route types; Pinia option and setup stores, `$patch`, `$subscribe`, `$reset` and plugins; state on the server and its hand-over to the browser; when a plain `reactive()` store is enough; 13 misconceptions and the harm each one causes. The sources are the official docs as read on 2026-12-16 (living pages whose version menus show only "v5.x" or "v4.x"), the router's docs source at tag `v5.7.1`, Pinia's `package.json` at tag `v4.1.0`, and the release notes. Nothing here was run.

Abbreviations: SPA = single-page application (one HTML page whose content the app swaps in the browser); SSR = server-side rendering (the server renders the first page's HTML); XSS = cross-site scripting (an attacker's script runs in your page); SEO = search-engine optimization; ESM = ECMAScript modules (`import`/`export`); IIFE = immediately invoked function expression, here a build that exposes a global variable for a plain `<script>` tag.

## 1. Mental model

**The problem.** In an SPA the page is never reloaded, yet users expect the address bar, the back button and shared links to work. Client-side routing ties the browser URL to the content the user sees. As the user navigates, the URL updates without a reload from the server, and Vue Router is the official client-side routing solution for Vue ✅[^rt-start]. vuejs.org recommends Vue Router for most SPAs. Very simple routing can instead be built from dynamic components and the browser's `hashchange` event or History API ✅[^vue-routing].

The second problem is state that several components read and change. In a component tree with deep hierarchies, lifting that state up to a common parent leads to prop drilling, and syncing copies of it through emitted events is brittle. vuejs.org's simpler solution is to take the shared state out of the components and manage it in a global singleton ✅[^vue-state]. Pinia is a store library for Vue that shares state across components and pages ✅[^pn-intro].

**The thesis.**
- A route is data: a path, a component and options.
- A navigation is a pipeline of guard functions. Each one says "go on", "stop" or "go elsewhere instead".
- A store is a reactive object with a name. It is created once per app (once per request on a server) and reached through a `useXxxStore()` function.

**Analogy.** The router is a building's reception desk. The directory board (the `routes` list) says which room (component) each room number (URL) leads to. The guards are the checks a visitor passes on the way: a badge, an appointment, or "are you sure you want to leave this meeting?". A Pinia store is the shared whiteboard in the corridor: every room reads the same board, and Pinia adds a log of who wrote what (the devtools).

**Scope.** Vue Router 5.7.1 and Pinia 4.1.0 on Vue 3.5.47. Out of scope here: how `ref`, `reactive` and `computed` work inside, the general SSR and hydration mechanism, TypeScript tooling, and the full upgrade notes. Each of those is a separate subtopic of the Vue topic. Dynamic `import()`, the base of lazy routes, is covered in [ES modules](../../javascript/modules/es-modules.md).

## 2. Concept architecture

### Router parts

| Term | What it is | Not to be confused with |
|---|---|---|
| router instance (`router`) and current route (`route`) | `router` is the object `createRouter()` returns, reached with `useRouter()` or `this.$router`; the current route is reached with `useRoute()` or `this.$route` ✅[^rt-start] | each other: `$router` has an extra `r` |
| route record | Each route object in the `routes` configuration. Records may be nested, so one URL can match several of them. All matched records are on `route.matched`, and `route.meta` is a non-recursive merge of their `meta` fields from parent to child ✅[^rt-meta] | the route location a navigation produces |
| route location, normalized | What every guard receives as `to` (the target) and `from` (the location being left) ✅[^rt-guards] | a raw string passed to `router.push()` |
| route component, `RouterView`, `RouterLink` | The `routes` option maps URL paths to components ("views", which are normal components). `RouterView` is where the current route component renders; without one somewhere, nothing renders. `RouterLink` changes the URL without a page reload ✅[^rt-start] | a plain `<a>` tag |
| param | A dynamic path segment that starts with a colon (`/users/:id`). Its value is exposed as `route.params` ✅[^rt-dynamic] | `route.query` and `route.hash` |
| history mode | Chosen with the `history` option: `createWebHistory()`, `createWebHashHistory()` or `createMemoryHistory()` ✅[^rt-history] | the browser's `window.history` |
| navigation guard and global after hook | A guard redirects or cancels a navigation, and is registered globally, per route or in a component. An after hook (`afterEach`) cannot affect the navigation, and it receives any navigation failure as its third argument ✅[^rt-guards] | each other |

How they relate: `createRouter({ history, routes })` builds the router, and `app.use(router)` installs it. Each navigation resolves a target location, matches it against the route records, and runs the guards. `RouterView` then renders the matched components, one `RouterView` per level of nesting.

### Pinia parts

| Term | What it is | Not to be confused with |
|---|---|---|
| store, store id, option store, setup store | `defineStore()` needs a unique name (the id) as its first argument, which Pinia uses to connect the store to the devtools. Its second argument is either a setup function or an options object ✅[^pn-core] | the name `useXxxStore`, which is only a convention |
| state, getters, actions | In an option store, think of state as the store's data, getters as its computed properties and actions as its methods. In a setup store, `ref()`s become state, `computed()`s become getters and `function()`s become actions ✅[^pn-core] | Vue's Options API and Composition API components |
| plugin | A function that optionally returns properties to add to every store. Its optional `context` argument holds `pinia`, `app`, `store` and `options` ✅[^pn-plugins] | a Vue app plugin (`app.use`) |
| Vuex | The previous official state library, now in maintenance mode: it still works but gets no new features, and Pinia is recommended for new applications ✅[^vue-state] | — |

## 3. How it works

### 3.1 Installing the router

`createApp(App).use(router).mount('#app')`: `use()` must come before `mount()`. The plugin then registers `RouterView` and `RouterLink` globally, adds `$router` and `$route`, enables `useRouter()` and `useRoute()`, and starts resolving the initial route ✅[^rt-start].

### 3.2 Matching and nesting

A path like `/users/:id` maps both `/users/johnny` and `/users/jolyne` to the same route. A route may hold several params: `/users/:username/posts/:postId` on `/users/eduardo/posts/123` gives `{ username: 'eduardo', postId: '123' }` ✅[^rt-dynamic].

How nesting works ✅[^rt-nested].
- A component rendered by a route may contain its own `<router-view>`, and the parent route's `children` option (an array shaped like `routes`) fills it.
- A nested path that starts with `/` is treated as a root path.
- An empty child path (`path: ''`) fills the parent's `<router-view>` when only the parent's URL matches.
- Since 4.1, a parent may omit `component`. The top-level `<router-view>` then skips the parent and renders the child's component, which lets you group routes under a common path prefix, route meta or guards.

### 3.3 The full navigation resolution flow

The guide lists these 12 steps, in this order ✅[^rt-guards].
1. The navigation is triggered.
2. `beforeRouteLeave` guards run in the components being deactivated.
3. Global `beforeEach` guards run.
4. `beforeRouteUpdate` guards run in reused components.
5. `beforeEnter` runs in the route configs.
6. Async route components are resolved.
7. `beforeRouteEnter` runs in the components being activated.
8. Global `beforeResolve` guards run.
9. The navigation is confirmed.
10. Global `afterEach` hooks run.
11. DOM updates are triggered.
12. Callbacks passed to `next` in `beforeRouteEnter` are called with the new component instances.

- Global before guards are called in creation order on every navigation. They may resolve asynchronously, and the navigation stays pending until all of them have resolved ✅[^rt-guards]. What a guard returns decides what happens next (table in §5).
- `beforeEnter` fires only when the route is entered from a different route, not when only params, query or hash change (`/users/2` → `/users/3`). On a parent route, it does not fire when moving between that parent's children ✅[^rt-guards].
- `beforeResolve` runs right before the navigation is confirmed, after all in-component guards and async route components have resolved. The guide calls it the ideal spot to fetch data, or to do any work you want to skip when the user cannot enter the page ✅[^rt-guards].

### 3.4 Lazy-loaded routes

The `component` option accepts a function that returns a Promise of a component, for example `{ path: '/users/:id', component: () => import('./views/UserDetails.vue') }`. Vue Router fetches the component the first time the page is entered, then uses the cached version, and with a bundler such as Vite or webpack this gives code splitting automatically ✅[^rt-lazy]. Analogy: a room is furnished only when the first visitor walks in.

### 3.5 History modes

The three modes, from one page of the guide: **HTML5 mode** (`createWebHistory()`) is the recommended mode, with normal-looking URLs such as `https://example.com/user/id`; **hash mode** (`createWebHashHistory()`) puts the route after a `#`, a part of the URL that is never sent to the server, so the server needs no special setting, but it has a bad impact on SEO; **memory mode** (`createMemoryHistory()`) does not touch the URL and does not trigger the initial navigation itself, which suits Node and SSR, and it requires you to push the initial navigation after `app.use(router)` ✅[^rt-history].

### 3.6 File-based routing and typed routes (Vue Router 5)

- **Setup.** With Vite, import the plugin with `import VueRouter from 'vue-router/vite'` and place `Vue()` after `VueRouter()` in the plugins list. The generated routes come from `vue-router/auto-routes` and are passed to `createRouter()` ✅[^rt-fbr].
- **File conventions.** By default the plugin scans `src/pages` for `.vue` files and builds the routes from the file names ✅[^rt-fbr-conv].
  - an `index.vue` (all lowercase) gives an empty path;
  - a folder that holds a `_parent.vue` with a `<RouterView>` gives a nested route;
  - `[id].vue` gives `:id`, `[[id]].vue` an optional `:id?`, `[slugs]+.vue` a repeatable `:slugs+`, and `[...path].vue` the catch-all `/:path(.*)`;
  - every generated route that has a component gets a name, by default derived from its file path.
- **Typed routes.** Starting the dev server generates `typed-router.d.ts`, which goes in `tsconfig.json` together with `"moduleResolution": "Bundler"`; the file says not to modify it and recommends committing it ✅[^rt-fbr].
  - its `RouteNamedMap` maps, for example, the name `'/users/[id]'` to the path `'/users/:id'` with an `id` param;
  - the Volar plugin `vue-router/volar/sfc-typed-router` makes `useRoute()` return the route typed for the current page component.
- **`definePage()`** is a macro that edits a page's route (its meta, an alias) from inside the page component. Its changes are reflected in `typed-router.d.ts`; changes made to the `routes` array at run time are not ✅[^rt-extend].

### 3.7 A Pinia store from definition to use

1. `defineStore('counter', …)` only defines the store. The store is created when `useCounterStore()` is first called in a component's `<script setup>` or `setup()`. It is an object wrapped with `reactive`, so getters need no `.value`, but the store cannot be destructured ✅[^pn-core].
2. Behind the scenes, `useStore()` injects the `pinia` instance given to the app with `app.use(pinia)`. Where it cannot be injected, you pass the instance yourself ✅[^pn-outside].
3. State changes are direct assignments (`store.count++`) or `$patch()` calls, which take a partial state object or a function and group several changes into one devtools entry. `$subscribe()`, built on Vue's `watch()`, fires only once after a patch. A subscription added inside a component's `setup()` is removed when that component unmounts, unless `{ detached: true }` is passed ✅[^pn-state].
4. Plugins are added with `pinia.use()` and apply only to stores created after the plugin and after `pinia` is passed to the app. State a plugin adds or changes (including through `store.$patch()`) is set before the store is active, so it triggers no subscriptions ✅[^pn-plugins].

### 3.8 Router and stores on the server

On a server, the app's modules are usually initialized once, at boot, and reused across requests. A singleton state object mutated with one user's data can therefore leak into another user's request. Vue calls this cross-request state pollution, and recommends a new instance of the whole app, including the router and the global stores, for each request ✅[^vue-ssr].

Pinia's part of this ✅[^pn-ssr].
1. On the server, call `useStore()` at the top of `setup` functions, getters and actions. Anywhere else, pass the `pinia` instance: `useMainStore(pinia)`.
2. After rendering, read the root state from `pinia.state.value` and serialize it into the HTML. The guide recommends `devalue`.
3. On the client, restore that state into `pinia.state.value` before any `useStore()` call.

For the router on a server, memory history is the mode its docs name for Node and SSR (§3.5).

## 4. Worked examples

These are the guides' own examples, restated with their inputs and outputs; none was run for this doc.

**A route table with a param and nested routes** (from the guide):

```js
const routes = [
  { path: '/user/:id', component: User,
    children: [
      { path: '', component: UserHome },           // /user/:id
      { path: 'profile', component: UserProfile }, // /user/:id/profile
      { path: 'posts', component: UserPosts },     // /user/:id/posts
    ] },
]
```

`/user/johnny/profile` renders `UserProfile` inside `User`'s `<router-view>`, and `/user/johnny` renders `UserHome` there ✅[^rt-nested].

**An auth guard driven by route meta.** The child route `/posts/new` carries `meta: { requiresAuth: true }`. A global guard checks `to.meta.requiresAuth`, and for a user who is not logged in it returns `{ path: '/login', query: { redirect: to.fullPath } }`, so the app can return to the page after login ✅[^rt-meta].

**A `src/pages/` tree and the routes it produces** ✅[^rt-fbr-conv].

| File | Route |
|---|---|
| `src/pages/index.vue` | `/` |
| `src/pages/about.vue` | `/about` |
| `src/pages/users/index.vue` | `/users` |
| `src/pages/users/[id].vue` | `/users/:id`, with `id` as a route param |

**One store in both syntaxes** ✅[^pn-core].

```js
// option store
export const useCounterStore = defineStore('counter', {
  state: () => ({ count: 0, name: 'Eduardo' }),
  getters: { doubleCount: (state) => state.count * 2 },
  actions: { increment() { this.count++ } },
})
// setup store
export const useCounterStore = defineStore('counter', () => {
  const count = ref(0)
  const name = ref('Eduardo')
  const doubleCount = computed(() => count.value * 2)
  function increment() { count.value++ }
  return { count, name, doubleCount, increment }
})
```

**Upgrading Vue Router 4 → 5.**
- Without `unplugin-vue-router`: run `pnpm update vue-router@5`; no code changes.
- With `unplugin-vue-router`:
  - remove that package and update `vue-router` to v5;
  - change the imports: `unplugin-vue-router/vite` → `vue-router/vite`, `unplugin-vue-router/data-loaders/*` → `vue-router/experimental`, `unplugin-vue-router/volar/*` → `vue-router/volar/*`;
  - optionally, move the generated types file into `src/` as `route-map.d.ts` (`VueRouter({ dts: 'src/route-map.d.ts' })`), as the guide recommends ✅[^rt-migrate].

## 5. Reference & invariants

### Guard return values

| A guard returns | Effect |
|---|---|
| `false` | Cancels the navigation. If the browser URL had changed (typed by the user or via the back button), it is reset to the `from` route ✅[^rt-guards] |
| a route location (a string, or an object as for `router.push()`, with options like `replace: true`) | Redirects: the current navigation is dropped, and a new one is created with the same `from` ✅[^rt-guards] |
| throws an `Error` | Cancels the navigation and calls any callback registered with `router.onError()` ✅[^rt-guards] |
| nothing, `undefined` or `true` | Validates the navigation, and the next guard is called. All four outcomes work the same with `async` functions and Promises ✅[^rt-guards] |

### Router rules

- **`next` is deprecated, and a declared `next` MUST still be called.** Since Vue Router 5.0.3, calling `next` logs a deprecation warning in development, and `next` will be removed in a future version. Return a value instead: `next()` → `return`, `next(false)` → `return false`, `next('/login')` → `return '/login'`. Remove the parameter itself: while a guard declares `next`, Vue Router expects it to be called, and if it is not, the navigation fails or never completes, even if the guard returns a value ✅[^rt-guards].
- **Do not use async components as route components.** Lazy route loading and Vue's async components are distinct features. An async component may be used inside a route component, but the route component itself should just be a function ✅[^rt-lazy].
- **`definePage()` limits.** It cannot use variables, because its argument is extracted at build time, and it does not support `beforeEnter` guards. Use a global navigation guard with route meta fields instead, or add the guard at run time ✅[^rt-extend].

### Pinia rules

- Declare every state property in `state`, even if its initial value is `undefined`. A property not defined in `state()` cannot be added later (`store.secondCount = 2` does not work). `$reset()` exists on option stores, where it calls `state()` and replaces the current state; a setup store must define its own `$reset()` ✅[^pn-state].
- A setup store must return all its state properties for Pinia to treat them as state, so a store cannot have private state. Not returning a state property, or making it readonly, breaks SSR, devtools and other plugins ✅[^pn-core].
- A non-sync `$subscribe()` is not triggered by a direct mutation made synchronously right after a `$patch()` in the same tick. Use `{ flush: 'sync' }` to be notified of every such mutation, which can have a performance impact when the callback does heavy work or the state changes often ✅[^pn-state].
- Rules for plugin authors ✅[^pn-plugins].
  - wrap external or non-reactive objects (a router, class instances) with `markRaw()` before handing them to Pinia;
  - set new state in two places, on the store and on `store.$state`, so that devtools and SSR serialization see it;
  - `$reset()` does not reset plugin-added state unless the plugin overrides it.

### Versions and packages

- Pinia 4.1.0's `package.json` declares these peers: `@vue/devtools-api ^8.2.1` (not optional), `typescript >=5.6.0` (optional) and `vue ^3.5.11` ✅[^pn-pkg].
- Vue Router 5 merges `unplugin-vue-router` (file-based routing) into the core package. For Vue Router 4 users without `unplugin-vue-router` it has no breaking changes, with one exception: the IIFE build no longer includes `@vue/devtools-api`, which moved to v8 and has no IIFE build. Vue Router 6 will be ESM-only and will remove deprecated APIs ✅[^rt-migrate].
- Vue Router 5's entry points ✅[^rt-migrate].
  - `vue-router`: the main API, unchanged;
  - `vue-router/vite`: the Vite plugin;
  - `vue-router/auto-routes`: the generated routes;
  - `vue-router/unplugin`: webpack, Rollup and esbuild plugins, plus utilities;
  - `vue-router/experimental`: data loaders;
  - `vue-router/experimental/pinia-colada`: the Pinia Colada loader.

## 6. Trade-offs, pitfalls & misconceptions

### Misconceptions

**1. "When only the param changes, the page component's lifecycle hooks run again."** Wrong. Going from `/users/johnny` to `/users/jolyne` reuses the same component instance, so some of its lifecycle hooks are not called. To react to the change, watch `route.params.id`, or use `onBeforeRouteUpdate`, which can also cancel the navigation ✅[^rt-dynamic]. Harm: code placed in those hooks does not run for the new param.

**2. "`createWebHistory()` works on any static host."** Wrong. Without a server setting, a user who opens `https://example.com/user/id` directly gets a 404. The fix is a server-side fallback that serves `index.html` for any URL that is not a static asset (nginx: `try_files $uri $uri/ /index.html;`). That fallback has a cost of its own: the server no longer reports 404 errors, so the app needs a catch-all route that shows a 404 page ✅[^rt-history].

**3. "A login guard can redirect every anonymous user to the login page."** Wrong. The guide's guard checks `to.name !== 'Login'` before it returns `{ name: 'Login' }`, and marks that check as the way to avoid an infinite redirect ✅[^rt-guards]. Harm: without the check, the redirect to the login page is itself redirected, and navigation loops. Instead, exclude the target route, or check only routes whose `meta.requiresAuth` is set (§4).

**4. "With `next`, call `next()` once on each path through the guard."** Wrong when the paths overlap. The guide's bad example calls `next({ name: 'Login' })` and then `next()` for an anonymous user, so `next` runs twice; `next` must be called exactly once per pass, otherwise the hook is never resolved or produces errors ✅[^rt-guards]. Instead, drop `next` and return a value (§5).

**5. "Once a guard returns a value, an unused `next` parameter is harmless."** Wrong. While a guard declares `next`, the router expects it to be called. If it is not, the navigation fails or never completes, even though the guard returns a value ✅[^rt-guards]. Harm: a half-migrated guard blocks navigation. Instead, delete the parameter itself.

**6. "`defineAsyncComponent(() => import(…))` is how a route is lazy-loaded."** Wrong. Route lazy loading and async components are distinct features, and async components must not be used as route components ✅[^rt-lazy]. Instead, give `component` a plain function: `() => import('./views/UserDetails.vue')` (§3.4). Harm: the guide states only the rule, not what breaks.

**7. "A store can be destructured like any object."** Wrong. The store is wrapped with `reactive`, and destructuring it breaks reactivity. After `const { name, doubleCount } = store`, `name` always reads `"Eduardo"` and `doubleCount` always reads `0`, even after `store.increment()`. `storeToRefs(store)` gives reactive refs instead, and actions can be destructured directly from the store ✅[^pn-core]. Harm: the view goes stale without any error.

**8. "Every store has `$reset()`."** Wrong. Only option stores do; a setup store must write its own `$reset()` ✅[^pn-state]. Harm: the guide states only the rule, not what breaks.

**9. "A setup store can keep private state by not returning it."** Wrong. A setup store must return all of its state. Not returning a state property, or making it readonly, breaks SSR, devtools and other plugins ✅[^pn-core].

**10. "`useStore()` works anywhere, including at the top of a module."** Wrong. A call made before `pinia` is created fails, and a call at the top of a router module fails or works depending on the order of imports. Instead, call it inside functions that run after `pinia` is installed, such as inside `router.beforeEach()`: the router starts navigating only after it is installed, and by then Pinia is installed too. With SSR, pass the `pinia` instance, so that state is not shared between app instances ✅[^pn-outside].

**11. "An exported `reactive({})` object is as good as a store everywhere."** Pinia's introduction says this holds for single-page applications, but that such state exposes a server-rendered app to security vulnerabilities ✅[^pn-intro]. The mechanism: on the server the singleton is shared across requests, so one user's data can leak into another user's response ✅[^vue-ssr]. Even without SSR, vuejs.org says a hand-rolled store suffices in simple scenarios. What it lacks for large apps is stronger team conventions, devtools integration (timeline, time-travel debugging), hot module replacement and SSR support. If you keep one, put its state-changing logic in methods on the store, because state any component can mutate freely is hard to maintain ✅[^vue-state].

**12. "The serialized state should be HTML-escaped before it goes into the page."** Half wrong. State written into the HTML must be protected against XSS, and the guide recommends `devalue` for this. But the string `devalue.stringify()` returns must be inserted exactly as is: it already escapes the characters that are unsafe in a script tag, and escaping it again changes the text, so `devalue.parse()` cannot read it back ✅[^pn-ssr]. Harm: the client cannot restore the server's state.

**13. "Getters are always cached, like `computed`."** Wrong. A getter that returns a function (so that it can take arguments) is no longer cached: it is a plain function that runs on every call ✅[^pn-getters]. Harm: an expensive lookup is redone on each call, unless the getter caches part of the work itself, as the getters page shows.

### Edge cases and trade-offs

- **Named parent and child.** If both the parent `/user/:id` and its empty-path child have names, reloading the page always shows the nested child. A reload counts as a navigation to the path, not to the parent's name ✅[^rt-nested].
- **Two catch-all spellings.** The dynamic-matching guide writes the 404 route as `/:pathMatch(.*)*`, and the history-mode caveat writes it as `/:pathMatch(.*)` ✅[^rt-dynamic][^rt-history]. The `(.*)` regular expression lets the param match slashes. The trailing `*` is a repeatable modifier that stores the path as an array of segments when it matches one or more segments, or as an empty string when it matches the root (`/`), which matters when you navigate to the named catch-all route with params. Without the modifier, the param is one string whose slashes are percent-encoded; with a path string, such as `router.push('/not/found')`, the modifier is not needed ✅[^rt-dynamic].
- **Hash mode vs HTML5 mode.** Use hash mode when the app is loaded from a `file://` URL (for example in Electron), where HTML5 mode cannot reliably change the path ✅[^rt-history].
- **Option store vs setup store.** Option stores are easier to work with. Setup stores are more flexible (they can hold watchers and use any composable), but composables get more complex under SSR ✅[^pn-core].

### Conflicts between sources

- **Does Pinia support Vue 2?** vuejs.org's state-management page (Rank 1) says Pinia works with both Vue 2 and Vue 3 ✅[^vue-state]. Pinia's own introduction (Rank 1) says Vue 2 support was dropped in 2025, and Pinia 4.1.0's `package.json` (Rank 1) settles the question for this version: its `vue` peer is `^3.5.11` ✅[^pn-intro][^pn-pkg]. The vuejs.org sentence does not hold for Pinia 4.
- **`next` in Pinia's guard example.** Pinia's "outside of a component" page (Rank 1) still writes a router guard with `(to, from, next)`, in its failing example ✅[^pn-outside]. For the router's own API the router's page governs: calling `next` logs a deprecation warning since 5.0.3 (§5).
- ⚖️ open conflict: **is Pinia 4 "ESM only"?**
  - Pinia 4.0.0's release notes (Rank 1) name "ESM only" as one of its breaking changes ✅[^pn-v4].
  - Pinia 4.1.0's `package.json` (Rank 1) declares `"type": "module"` and exports one code entry, `".": "./dist/pinia.js"` (plus `./package.json`). Yet its `unpkg` and `jsdelivr` fields still point at `dist/pinia.iife.js` ✅[^pn-pkg].
  - No saved page says whether an IIFE build for `<script>` tags falls outside "ESM only".

## References
- [Getting Started | Vue Router](https://router.vuejs.org/guide/) — Vue Router team, living (v5.x docs, read 2026-12-16). Rank 1. Backs: §1, §2, §3.1. [^rt-start]
- [Navigation Guards | Vue Router](https://router.vuejs.org/guide/advanced/navigation-guards.html) — Vue Router team, living. Rank 1. Backs: Summary, §2, §3.3, §5, §6 items 3–5. [^rt-guards]
- [Lazy Loading Routes | Vue Router](https://router.vuejs.org/guide/advanced/lazy-loading.html) — Vue Router team, living. Rank 1. Backs: §3.4, §5, §6 item 6. [^rt-lazy]
- [Nested Routes | Vue Router](https://router.vuejs.org/guide/essentials/nested-routes.html) — Vue Router team, living. Rank 1. Backs: §3.2, §4, §6 edge cases. [^rt-nested]
- [Different History modes | Vue Router](https://router.vuejs.org/guide/essentials/history-mode.html) — Vue Router team, living. Rank 1. Backs: §2, §3.5, §6 item 2, edge cases. [^rt-history]
- [Dynamic Route Matching with Params | Vue Router](https://router.vuejs.org/guide/essentials/dynamic-matching.html) — Vue Router team, living. Rank 1. Backs: §2, §3.2, §6 item 1, catch-all paths. [^rt-dynamic]
- [Route Meta Fields | Vue Router](https://router.vuejs.org/guide/advanced/meta.html) — Vue Router team, living. Rank 1. Backs: §2, §4 auth guard. [^rt-meta]
- [Getting Started (file-based routing) | Vue Router](https://router.vuejs.org/file-based-routing/) — Vue Router team, living. Rank 1. Backs: §3.6 setup and typed routes. [^rt-fbr]
- [File Conventions | Vue Router](https://router.vuejs.org/file-based-routing/file-based-routing.html) — Vue Router team, living. Rank 1. Backs: §3.6 file conventions, §4 pages tree. [^rt-fbr-conv]
- [Extending Routes (docs source at tag v5.7.1)](https://github.com/vuejs/router/blob/v5.7.1/packages/docs/file-based-routing/extending-routes.md) — Vue Router team, v5.7.1. Rank 1. Backs: §3.6 `definePage()`, §5. [^rt-extend]
- [Migrating to Vue Router 5 | Vue Router](https://router.vuejs.org/guide/migration/v4-to-v5.html) — Vue Router team, living. Rank 1. Backs: §4 upgrade, §5 versions and entry points. [^rt-migrate]
- [Routing | Vue.js](https://vuejs.org/guide/scaling-up/routing.html) — Vue team, living. Rank 1. Backs: §1. [^vue-routing]
- [State Management | Vue.js](https://vuejs.org/guide/scaling-up/state-management.html) — Vue team, living. Rank 1. Backs: §1, §2 Vuex, §6 item 11, Vue 2 conflict. [^vue-state]
- [Server-Side Rendering (SSR) | Vue.js](https://vuejs.org/guide/scaling-up/ssr.html) — Vue team, living. Rank 1. Backs: §3.8, §6 item 11. [^vue-ssr]
- [Introduction | Pinia](https://pinia.vuejs.org/introduction.html) — Pinia team, living (v4.x docs, read 2026-12-16). Rank 1. Backs: §1, §6 item 11, Vue 2 conflict. [^pn-intro]
- [Defining a Store | Pinia](https://pinia.vuejs.org/core-concepts/) — Pinia team, living. Rank 1. Backs: Summary, §2, §3.7, §4, §5, §6 items 7 and 9, trade-offs. [^pn-core]
- [State | Pinia](https://pinia.vuejs.org/core-concepts/state.html) — Pinia team, living. Rank 1. Backs: §3.7, §5, §6 item 8. [^pn-state]
- [Getters | Pinia](https://pinia.vuejs.org/core-concepts/getters.html) — Pinia team, living. Rank 1. Backs: §6 item 13. [^pn-getters]
- [Plugins | Pinia](https://pinia.vuejs.org/core-concepts/plugins.html) — Pinia team, living. Rank 1. Backs: §2, §3.7, §5. [^pn-plugins]
- [Using a store outside of a component | Pinia](https://pinia.vuejs.org/core-concepts/outside-component-usage.html) — Pinia team, living. Rank 1. Backs: §3.7, §6 item 10, `next` conflict. [^pn-outside]
- [Server Side Rendering (SSR) | Pinia](https://pinia.vuejs.org/ssr/) — Pinia team, living. Rank 1. Backs: §3.8, §6 item 12. [^pn-ssr]
- [Release v4.0.0 · vuejs/pinia](https://github.com/vuejs/pinia/releases/tag/v4.0.0) — Pinia team, v4.0.0 release notes. Rank 1. Backs: ESM conflict. [^pn-v4]
- [pinia package.json at tag v4.1.0](https://github.com/vuejs/pinia/blob/v4.1.0/packages/pinia/package.json) — Pinia team, v4.1.0. Rank 1. Backs: §5 peers, Vue 2 and ESM conflicts. [^pn-pkg]

## Related
- [ES modules: `import`, `export` and dynamic `import()`](../../javascript/modules/es-modules.md) — the `import()` that lazy routes are built on.
- [Browser loading and delivery best practices](../../javascript/best-practices/browser-loading-and-delivery.md) — code splitting with `import()` (`JB-L6`).
- [Strings and collections best practices](../../javascript/best-practices/strings-and-collections.md) — the cost of reading `reactive()` proxies in loops, and `toRaw()` (`JE-S6`).
- [JWT storage and revocation deep dive](../../security/jwt-storage-and-revocation-deep-dive.md) — where an auth token lives; a route guard only steers navigation in the browser.
