---
schema: knowledge-doc/v1
type: reference
topic: vue/router-and-state
status: verified
applies-to: ["vue-router 5.7.1 (next deprecated since 5.0.3)", "Vue 3.5.47 (inject() in global guards needs Vue 3.3+)", "router.vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, vue-router, navigation-guards, beforeeach, beforeresolve, aftereach, beforeenter, beforerouteenter, beforerouteupdate, beforerouteleave, next, onerror, navigation-failure]
derived-from: [vue/router-and-state/router-and-state-deep-dive.md]
ranked-sources: true
---

# Vue Router navigation guards: resolution order, hooks and return values

## Summary
**TL;DR:** Every navigation runs a fixed 12-step resolution flow: leave guards, global `beforeEach`, update guards, per-route `beforeEnter`, async route components, enter guards, global `beforeResolve`, confirmation, `afterEach` hooks, then the DOM update ✅[^rt-guards]. A guard returns `false` to cancel, a route location to redirect, nothing or `true` to go on, or throws to cancel and reach `router.onError()` ✅[^rt-guards]. The third argument `next` is deprecated since Vue Router 5.0.3, and a guard that still declares it must call it ✅[^rt-guards].
**Use this when:** you write or review a guard (login checks, unsaved-changes prompts, data loading before a page shows), need to know which guard runs on a given navigation, or migrate guards away from `next`.
**Not this doc:** routes, params and history modes → `vue/router-and-state/vue-router.md`; reading a Pinia store in a guard → `vue/router-and-state/pinia-stores.md`.

## Scope
Vue Router 5.7.1 on Vue 3.5.47: every guard and hook the guide lists, the order of the full resolution flow, guard arguments and return values, and the move from `next` to return values ✅[^rt-guards]. The lab column shows what Vue Router 5.7.1 did in one run with memory history in jsdom (a DOM written in JavaScript) ✅[^lab]. Not covered: navigation failures in depth, scroll behaviour, the experimental data loaders.

Terms:
- **Navigation guard:** a function the router calls during a navigation that may redirect or cancel it, registered globally, per route or in a component ✅[^rt-guards]. Analogy: a checkpoint on the way to a room; the guard can wave you on, turn you back, or send you to another room. Artifact: `router.beforeEach((to, from) => { if (to.meta.requiresAuth && !isLoggedIn()) return '/login' })`.
- **Global after hook:** `afterEach`, which runs once the navigation is settled and cannot change it, so the guide does not count it as a guard ✅[^rt-guards]. Analogy: the visitor log written after the door has closed. Artifact: `router.afterEach((to, from, failure) => { if (!failure) sendToAnalytics(to.fullPath) })` ✅[^rt-guards].
- **Normalized route location:** the resolved object every guard receives as `to` (the target) and `from` (the location being left) ✅[^rt-guards]. Analogy: a filled-in visitor form rather than the scribbled note the visitor brought. Artifact: the guide's guards read `to.name`, `to.meta`, `to.query`, `to.hash` and `to.fullPath` ✅[^rt-guards].

## Catalog

### The full navigation resolution flow

| Step | What runs ✅[^rt-guards] | Lab, Vue Router 5.7.1: `/` → `/users/2`, then `/users/2` → `/users/3` ✅[^lab] |
|---|---|---|
| 1 | Navigation triggered | `router.push()` |
| 2 | `beforeRouteLeave` in deactivated components | — (`Home` had none) |
| 3 | Global `beforeEach` guards | 1st: ran · 2nd: ran |
| 4 | `beforeRouteUpdate` in reused components | 1st: — · 2nd: `User.beforeRouteUpdate` ran |
| 5 | `beforeEnter` in route configs | 1st: ran · 2nd: did not run |
| 6 | Async route components resolved | — (no lazy route in the probe) |
| 7 | `beforeRouteEnter` in activated components | 1st: `User.beforeRouteEnter` ran · 2nd: did not run |
| 8 | Global `beforeResolve` guards | 1st: ran · 2nd: ran |
| 9 | Navigation confirmed | — |
| 10 | Global `afterEach` hooks | 1st: ran · 2nd: ran |
| 11 | DOM updates triggered | 1st: `User.mounted` ran after `afterEach` · 2nd: no new mount |
| 12 | Callbacks passed to `next` in `beforeRouteEnter` called with the new instance | — |

### Every guard and hook

| Guard or hook | Registered with | Runs | Can cancel or redirect | Notes |
|---|---|---|---|---|
| `beforeEach` | `router.beforeEach(fn)` | On every navigation, in creation order; may resolve asynchronously, and the navigation stays pending until all have resolved ✅[^rt-guards] | Yes ✅[^rt-guards] | Since Vue 3.3, `inject()` works inside it, as in `beforeResolve` and `afterEach`, so `app.provide()` values and Pinia stores are reachable ✅[^rt-guards] |
| `beforeResolve` | `router.beforeResolve(fn)` | On every navigation, right before confirmation, after in-component guards and async route components resolved ✅[^rt-guards] | Yes ✅[^rt-guards] | The guide calls it the ideal spot to fetch data, or to do any work you want to skip when the user cannot enter the page ✅[^rt-guards] |
| `afterEach` | `router.afterEach(fn)` | After the navigation ✅[^rt-guards] | No: it gets no `next` and cannot affect the navigation ✅[^rt-guards] | Receives a navigation failure as its third argument; used for analytics, the page title and page announcements ✅[^rt-guards] |
| `beforeEnter` | `beforeEnter` on a route record; a function or an array of functions ✅[^rt-guards] | Only when the route is entered from a different route; not when only params, query or hash change (`/users/2` → `/users/3`) ✅[^rt-guards] | Yes ✅[^rt-guards] | On a parent, not called when moving between that parent's children ✅[^rt-guards] |
| `beforeRouteEnter` | Options API option on a route component ✅[^rt-guards] | Before the route that renders the component is confirmed ✅[^rt-guards] | Yes ✅[^rt-guards] | No `this`: the component does not exist yet; the only guard that accepts a callback in `next(vm => …)`, deprecated along with `next` ✅[^rt-guards] |
| `beforeRouteUpdate` / `onBeforeRouteUpdate` | Options API option / Composition API function ✅[^rt-guards] | When the route changes but the component is reused, such as `/users/1` → `/users/2` ✅[^rt-guards] | Yes ✅[^rt-dynamic] | Has `this` in the Options API, because the component is mounted ✅[^rt-guards] |
| `beforeRouteLeave` / `onBeforeRouteLeave` | Options API option / Composition API function ✅[^rt-guards] | When the route that renders the component is about to be left ✅[^rt-guards] | Yes: `return false` cancels ✅[^rt-guards] | Usually used to stop the user leaving with unsaved edits ✅[^rt-guards] |

### Guard return values

| A guard | Effect ✅[^rt-guards] | Lab, Vue Router 5.7.1 ✅[^lab] |
|---|---|---|
| returns `false` | Cancels the navigation; if the browser URL had changed (typed by the user or the back button), it is reset to `from` | `beforeEnter: () => false` on `/blocked`: `isNavigationFailure(result)` was `true`, the route stayed `/users/3`, and `afterEach` still ran |
| returns a route location (string, or an object as for `router.push()`, options like `replace: true` allowed) | Redirects: the current navigation is dropped and a new one is created with the same `from` | `beforeEnter: () => '/'` on `/redirect`: the route ended at `/`; `beforeRouteLeave` and `beforeEach` ran once for each of the two navigations |
| throws an `Error` | Cancels the navigation and calls every callback registered with `router.onError()` | `router.push('/throws')` rejected with the thrown error, and the `onError` callback ran |
| returns nothing, `undefined` or `true` | Validates the navigation; the next guard is called | — |
| is `async` or returns a Promise | All four outcomes above work the same | — |

### From `next` to return values

| With `next` (deprecated since 5.0.3 ✅[^rt-guards]) | Return instead ✅[^rt-guards] |
|---|---|
| `next()` | `return`, or no return at all |
| `next(false)` | `return false` |
| `next('/login')` or `next({ name: 'Login' })` | `return '/login'` or `return { name: 'Login' }` |
| `next(vm => …)` in `beforeRouteEnter` | Deprecated with `next`; the guide points to the experimental Data Loaders for loading data before render |
| A callback-based API inside the guard | Make the guard `async` and `await` a Promise |

## Lookup notes
- **`next` still declared.** Calling `next` logs a deprecation warning in development since Vue Router 5.0.3, and `next` will be removed in a future version ✅[^rt-guards]. Remove the parameter itself: as long as a guard declares `next`, Vue Router expects it to be called, and if it is not, the navigation fails or never completes, even when the guard returns a value ✅[^rt-guards]. In the lab, a `beforeEnter` declared as `(to, from, next) => true` made `router.push()` reject with `Invalid navigation guard`, the route stayed `/`, and the development build warned `[VUE_ROUTER_R0023] The "next" callback was never called inside of "beforeEnter":` ✅[^lab].
- **`next` called twice.** While `next` is still used, it must be called exactly once per pass through a guard; it may appear more than once only on paths that do not overlap, otherwise the hook never resolves or produces errors ✅[^rt-guards]. The guide's bad example calls `next({ name: 'Login' })` and then `next()` for an anonymous user ✅[^rt-guards].
- **Login redirect loop.** The guide's login guard checks `to.name !== 'Login'` before it returns `{ name: 'Login' }`, and marks that check as the way to avoid an infinite redirect ✅[^rt-guards]. A meta-driven variant checks `to.meta.requiresAuth` and redirects to `{ path: '/login', query: { redirect: to.fullPath } }`, so the app can return after login ✅[^rt-meta].
- **Per-route behaviour without `beforeEnter`.** Route meta fields plus a global guard give similar behaviour ✅[^rt-guards], and that is the documented substitute when file-based routing's `definePage()` cannot hold a `beforeEnter` ✅[^rt-extend].
- **Options API guards switched off.** The router does not call `beforeRouteEnter`, `beforeRouteUpdate` or `beforeRouteLeave` when the `__VUE_OPTIONS_API__` flag is `false`; use the Composition API guards ✅[^rt-guards].
- **Experimental router redirects.** In the experimental router, a relative redirect returned from a guard resolves against `to`, including during back and forward navigation, unlike a relative string passed to `router.push()`, which uses the current route ✅[^rt-guards].
- **`KeepAlive` and guards.** The Vue Router 5.0.0 release notes list a fix that runs navigation guards when a `KeepAlive` component is reactivated for a different route ✅[^rt-v5].
- **Pinia's guard example still uses `next`.** Pinia's "outside of a component" page writes a router guard with `(to, from, next)` in its failing example ✅[^pn-outside]. That page is Rank 1 for Pinia but Rank 3 for a claim about the router's API; the router's own page governs: return a value instead ✅[^rt-guards].

## Takeaways
- Write guards as `(to, from) => value` and delete any `next` parameter, even an unused one. [rule-candidate]
- In a login guard, never redirect when the target is already the login route. [rule-candidate]
- Load data a page needs in `beforeResolve` or `onBeforeRouteUpdate`, not in `afterEach`, which cannot stop the navigation.
- Register `router.onError()` so that errors thrown in guards are reported.
- Do not expect `beforeEnter` or `beforeRouteEnter` to run on a param-only change; use `beforeRouteUpdate`.

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0, vue-router 5.7.1 with memory history; probe `src/router.mjs`, checks 1–6, output `research/vue/lab-2026-12-16/out/router.txt`: guard order on `/` → `/users/2` and `/users/2` → `/users/3`, `false`, redirect and throw results, and a guard that declares `next` but returns `true`). [^lab]
- `vue/router-and-state/router-and-state-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Navigation Guards | Vue Router](https://router.vuejs.org/guide/advanced/navigation-guards.html) — Vue Router team, living (read 2026-12-16). Rank 1. Backs: the resolution flow, every guard and hook, return values, `next` deprecation and migration, `inject()` in guards, `__VUE_OPTIONS_API__`, experimental redirects. [^rt-guards]
- [Dynamic Route Matching with Params | Vue Router](https://router.vuejs.org/guide/essentials/dynamic-matching.html) — Vue Router team, living. Rank 1. Backs: `beforeRouteUpdate` can cancel the navigation. [^rt-dynamic]
- [Route Meta Fields | Vue Router](https://router.vuejs.org/guide/advanced/meta.html) — Vue Router team, living. Rank 1. Backs: the meta-driven login guard. [^rt-meta]
- [Extending Routes (docs source at tag v5.7.1)](https://github.com/vuejs/router/blob/v5.7.1/packages/docs/file-based-routing/extending-routes.md) — Vue Router team, v5.7.1. Rank 1. Backs: no `beforeEnter` in `definePage()`; use a global guard with meta. [^rt-extend]
- [Release v5.0.0 · vuejs/router](https://github.com/vuejs/router/releases/tag/v5.0.0) — Vue Router team, v5.0.0 release notes. Rank 1. Backs: guards on `KeepAlive` reactivation. [^rt-v5]
- [Using a store outside of a component | Pinia](https://pinia.vuejs.org/core-concepts/outside-component-usage.html) — Pinia team, living. Rank 3. Backs: Lookup notes, the guard example that still uses `next` (Rank 1 for Pinia's own API; Rank 3 for this claim about the router's API). [^pn-outside]

## Related
- `vue/router-and-state/vue-router.md` — routes, matching, history modes and file-based routing.
- `vue/router-and-state/pinia-stores.md` — calling `useStore()` inside a guard, with and without SSR.
- `vue/router-and-state/router-and-state-deep-dive.md` — the whole router and state story.
- `vue/lab-setup.md` — how the router probe was run.
- `vue/components/lifecycle-hooks.md` — the component hooks that a reused route component skips.
