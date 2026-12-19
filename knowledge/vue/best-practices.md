---
schema: knowledge-doc/v1
type: reference
topic: vue
status: verified
applies-to: ["Vue 3.5.47 (stable on 2026-12-16)", "Vue 3.6.0-rc.19 with @vue/compiler-vapor 3.6.0-rc.19 (release candidate; Vapor rows only)", "vue-router 5.7.1", "pinia 4.1.0 with @vue/devtools-api 8.2.1", "vue-tsc 3.4.2 with TypeScript 6.0.3", "Nuxt 4.7.1 (Nuxt rows only)", "Node.js 24.22.1 on Windows 11 x64 for the lab runs"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, best-practices, catalog, reactivity, components, rendering, performance, typescript, ssr, hydration, vue-router, pinia, nuxt]
ranked-sources: true
---

# Vue best practices

## Summary
**TL;DR:** Forty-four practices for writing Vue 3.5 applications, each with the situation it applies to, what to do, when it matters, and the evidence: an official page or source file, a lab run of this knowledge base where one settled the behaviour ✅[^lab], and the doc that explains it. Most of them come down to four rules: keep state in refs and read it through getters, let the template compiler do the rendering work, keep per-request state out of module scope on a server, and type-check with `vue-tsc` because the build does not.
**Use this when:** you write or review Vue, Vue Router, Pinia or Nuxt code, or need one line to justify a review comment.
**Not this doc:** the explanation behind each practice → the doc in its Evidence column; which versions exist and how to upgrade → `vue/versions-and-migration.md`; the reading order → `vue/learning-path.md`.

## Scope
Practices `VB-1` to `VB-44`, grouped by area. **Applies:** `always` (no reason to do otherwise), `SSR` (server-side rendering (SSR): the app's HTML is rendered on a server, then hydrated in the browser), `TypeScript` (a project type-checked with TypeScript), `large data` (lists or objects big enough that rendering or tracking cost shows), `upgrade` (matters when moving to the versions in `applies-to`), `Nuxt` (a Nuxt 4 app). Every practice is backed by a doc under `knowledge/vue/`; paths below are relative to that folder.

## Catalog
### Reactivity

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-1 | Declaring component state | Use `ref()`; use `reactive()` only for an object you never replace and never destructure; turn a reactive object into refs with `toRefs()` before destructuring it | always | The guide recommends `ref()` as the primary API for reactive state ✅[^guide-fund]; destructuring a reactive object kept `0` where `toRefs()` gave `5` ✅[^lab]; `reactivity/refs-and-reactive-proxies.md` |
| VB-2 | A value computed from other state | Use `computed()`, not a watcher that writes another ref; keep the getter free of side effects | always | Computed getters should only compute and are cached until a dependency changes ✅[^guide-computed]; a getter ran once for two reads and not at all before its first read ✅[^lab]; `reactivity/computed-and-watchers.md` |
| VB-3 | Watching a property of a reactive object, or several sources | Pass a getter, `() => obj.count`; for several sources pass an array of getters, not one getter that returns a new array | always | A reactive object's property cannot be watched directly ✅[^guide-watchers]; a getter returning a new array fired on an unrelated change where an array of getters did not ✅[^lab]; `reactivity/computed-and-watchers.md` |
| VB-4 | Watching nested data | State `deep` explicitly: `true`, or a number of levels (3.5+); a getter source is shallow unless you do | always | Getter sources fire only on replacement unless `deep` is set ✅[^guide-watchers]; a nested change fired a watcher on the reactive object and not on a `deep: false` one ✅[^lab]; `reactivity/computed-and-watchers.md` |
| VB-5 | Clean-up in an async watcher | Call `onWatcherCleanup()` before the first `await`, or use the callback's `onCleanup` argument | always | `onWatcherCleanup()` must be called synchronously during the watcher's run ✅[^api-core]; called after an `await` it printed a warning ✅[^lab]; `reactivity/computed-and-watchers.md` |
| VB-6 | Reading or measuring the DOM after a state change | `await nextTick()`, or give the watcher `flush: 'post'` | always | DOM updates are buffered until the next tick ✅[^api-general]; the observed order was `sync` watcher, `pre` watcher, parent update, child update, `post` watcher ✅[^lab]; `reactivity/effect-scheduling-and-nexttick.md` |
| VB-7 | Watchers or computeds created outside a component's `setup()` | Create them inside an `effectScope()` and call its `stop()` when done | always | Effects created outside a component are not stopped with it ✅[^guide-watchers][^api-adv]; after `scope.stop()` the watcher ran no more ✅[^lab]; `reactivity/effect-scheduling-and-nexttick.md` |
| VB-8 | Large or externally managed data (API results, immutable structures) | Put it in a `shallowRef` and replace `.value`; do not mutate inside it | large data | Deep reactivity costs proxy traps on every access; `shallowRef` opts out ✅[^perf][^api-adv]; `reactivity/refs-and-reactive-proxies.md`, `rendering/performance.md` |

### Components

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-9 | A destructured prop passed to `watch()` or a composable | Pass a getter, `() => foo` | always | The compiler rejects `watch(foo)` for a destructured prop and points to a getter ✅[^props][^lab]; `components/script-setup-and-composition-api.md` |
| VB-10 | A child wants to change a prop, including a field of an object prop | Never mutate it; emit an event and let the parent change it | always | Props follow one-way data flow; nested mutation of object props is possible but should be avoided ✅[^props]; `components/props-emits-and-v-model.md` |
| VB-11 | Registering lifecycle hooks or calling composables | Do it synchronously at the top level of `setup()` or of a composable it calls, before any `await` | always | Hooks must be registered synchronously during setup ✅[^lifecycle-guide]; composables are called only synchronously in `<script setup>` or `setup()` ✅[^composables]; `components/lifecycle-hooks.md`, `components/composables.md` |
| VB-12 | Writing a composable | Name it `use…`; return a plain object of refs; normalize ref or getter inputs with `toValue()` inside a `watchEffect()` | always | The guide's composable conventions ✅[^composables]; `components/composables.md` |
| VB-13 | `provide`/`inject` in a shared component or a large app | Use `Symbol` keys exported from one file (`InjectionKey<T>` in TypeScript); provide state with the functions that change it, wrapped in `readonly()` when injectors must not mutate it; handle the `undefined` an `inject()` without a provider returns | always | The guide's key and mutation advice ✅[^provide-inject][^ts-ca]; `inject()` with no provider returned `undefined` and warned ✅[^lab]; `components/slots-and-provide-inject.md`, `typescript/typing-components.md` |
| VB-14 | Code in `onUpdated` | Never change component state there; use a watcher or `nextTick()` for a specific change | always | Changing state in `onUpdated` can cause an infinite update loop ✅[^lifecycle-api]; attributes were already new in `onBeforeUpdate`, the DOM only in `onUpdated` ✅[^lab]; `components/lifecycle-hooks.md` |
| VB-15 | `<Teleport>` to an element | Target an element outside the Vue app, or add `defer` (3.5+) when the target is rendered later by the same app | always | The target must exist when the teleport mounts, unless `defer` is set ✅[^teleport]; `defer` worked for a target later in the same template ✅[^lab]; `components/built-in-components.md` |
| VB-16 | `<KeepAlive include/exclude>` matching a component whose `<script setup>` is empty or whose file is `index.vue` | Give it an explicit name with `defineOptions({ name })` | always | `include`/`exclude` match the component's `name` option ✅[^keep-alive][^script-setup]; an empty `<script setup>` compiled with no `__name` ✅[^lab]; `components/built-in-components.md` |

### Rendering and performance

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-17 | `v-for` items that hold state or can be reordered | Give each a stable, unique string or number `key`; not the index, never an object | always | Keys let Vue reorder elements instead of patching in place ✅[^list]; a keyed reorder kept every node with 1 insert and 1 remove, an unkeyed one kept only the first ✅[^lab]; `rendering/virtual-dom-and-patching.md` |
| VB-18 | Filtering or conditionally hiding list items | Filter with a `computed`, or move `v-for` to a wrapping `<template>`; never `v-if` and `v-for` on one element | always | `v-if` has higher priority and cannot see the loop variable ✅[^list]; the combination threw `TypeError` (reading `'ok'`) ✅[^lab]; `rendering/virtual-dom-and-patching.md` |
| VB-19 | Passing selection state to every list item | Pass each item a value that changes only when that item changes, such as `:active="item.id === activeId"` | large data | Props stability: a shared id makes every child re-render ✅[^perf]; `rendering/performance.md` |
| VB-20 | A `v-for` list over 1000 items, or thousands of rows | Add `v-memo` on the same element as `v-for` with a complete dependency array; for thousands of rows, virtualize the list | large data | `v-memo` is for micro optimizations, mostly lists over 1000 items ✅[^dirs]; the guide recommends list virtualization ✅[^perf]; `rendering/performance.md` |
| VB-21 | Route components in a Vue Router app | Lazy-load each as `() => import('./views/X.vue')`; never wrap it in `defineAsyncComponent()` | always | Route components should be lazy-loaded functions, not async components ✅[^rt-lazy][^perf]; `router-and-state/vue-router.md`, `rendering/performance.md` |
| VB-22 | Choosing between a template and a render function | Write templates wherever you can; keep render functions for highly dynamic, reusable logic | always | Only compiler output carries patch flags, blocks and cached static nodes ✅[^mech][^rfn]; a slot from a hand-written render function had patch flag `-2` (bail out of optimized diffing) ✅[^pf][^lab]; `rendering/template-compiler-and-optimizations.md`, `rendering/virtual-dom-and-patching.md` |
| VB-23 | Trying Vapor Mode | Only on an exact `3.6.0-rc.N` pin, for a performance-sensitive page or a small new app, in its own region; `createApp(App).use(vaporInteropPlugin)` when mixed with VDOM components; no `v-memo` | upgrade | Vapor is opt-in in 3.6 pre-releases; interop needs `vaporInteropPlugin`; `v-memo` is unsupported ✅[^clog36]; the compiler warned `v-memo is not supported in Vapor mode` ✅[^lab]; `rendering/vapor-mode.md` |

### TypeScript

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-24 | Type-checking a Vite project | Run `vue-tsc` (`--build` or `--noEmit`) in the build or in CI (continuous integration); Vite only transpiles | TypeScript | Vite strips types without checking them ✅[^ts-ov]; the README's `type-check` script ✅[^lt]; `typescript/type-checking-with-vue-tsc.md` |
| VB-25 | Defaults for type-based props | On 3.5+, give them by destructuring `defineProps`; on 3.4 and below use `withDefaults`, with array and object defaults wrapped in functions | TypeScript | Reactive props destructure is stable in 3.5 ✅[^script-setup][^ts-ca]; `typescript/typing-components.md` |
| VB-26 | A props type built with a conditional type | Do not make the whole props type conditional; for one prop, expect runtime `type: null` | TypeScript | The compiler resolves only types it can analyse ✅[^ts-ca]; the whole object gave `Unresolvable type: TSConditionalType`, one prop `type: null` ✅[^lab]; `typescript/typing-components.md` |
| VB-27 | Adding global properties or custom options to `vue` types | Augment `vue` in a file that is a module (`export {}` or another import/export) | TypeScript | The guide augments `vue` from a module file ✅[^ts-oa]; without `export {}` `vue-tsc` reported TS2305 ✅[^lab]; `typescript/typing-components.md` |
| VB-28 | Catching unknown props and events in templates | Set `"vueCompilerOptions": { "strictTemplates": true }` | TypeScript | The option is part of `vueCompilerOptions` ✅[^lct]; only with it did `vue-tsc` 3.4.2 report an unknown prop and event (TS2353) ✅[^lab]; `typescript/type-checking-with-vue-tsc.md` |
| VB-29 | Import aliases such as `@/` | Configure every build-tool alias in `compilerOptions.paths` as well | TypeScript | An alias set only in the build tool fails the type check ✅[^ts-ov]; `typescript/type-checking-with-vue-tsc.md` |
| VB-30 | Upgrading TypeScript | Upgrade `vue-tsc` together with `typescript` | TypeScript, upgrade | The README installs them side by side ✅[^lt]; `typescript/type-checking-with-vue-tsc.md` |

### Server-side rendering and Nuxt

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-31 | Per-user state on a server | Create the app, router and stores in a factory that runs per request; never keep per-user state at a module's root scope | SSR | A module-level singleton is shared across requests ✅[^ssr-guide]; `ssr/ssr-and-hydration.md` |
| VB-32 | Browser-only code, timers and other side effects in `setup()` | Start them in `onMounted` | SSR | `onMounted` and `onUpdated` do not run on the server ✅[^ssr-guide]; `ssr/ssr-and-hydration.md` |
| VB-33 | IDs that reach the HTML | Generate them with `useId()`, never a counter or `Math.random()`; give each of several apps on a page an `app.config.idPrefix` | SSR | `useId()` IDs are stable across server and client ✅[^helpers]; two calls gave `v-0` and `v-1` on both sides ✅[^lab]; `ssr/hydration-mismatches.md` |
| VB-34 | A hydration mismatch warning in development | Fix it before release | SSR | Mismatches are reported in development ✅[^ssr-guide]; in a production build a bound `:class` kept the server value with no message ✅[^core-hydration][^lab]; `ssr/hydration-mismatches.md` |
| VB-35 | A value that must differ between server and client (a time, a locale) | Render it on the client only, or add `data-allow-mismatch` (3.5+), which silences the report and does not repair the value | SSR | The attribute and its values ✅[^ssr-api]; the mismatch check skips the element ✅[^core-hydration]; `ssr/hydration-mismatches.md` |
| VB-36 | A Nuxt page's initial data | Fetch it with `useFetch` or `useAsyncData`, not bare `$fetch` in setup; in a composable that wraps `useAsyncData`, pass a key built from its arguments | Nuxt | Bare `$fetch` runs on server and client; the payload passes `useFetch` data to the browser; the docs recommend your own key in wrappers ✅[^nuxt-data]; `ssr/nuxt-overview.md` |
| VB-37 | Protecting a Nuxt endpoint | Never rely on route rules for authorization | Nuxt | Route rules are not a security measure ✅[^nuxt-rendering]; `ssr/nuxt-overview.md` |

### Router and state

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| VB-38 | Writing a navigation guard | Write it as `(to, from) => value` and delete any `next` parameter, even an unused one | always | Returning a value is the recommended form ✅[^rt-guards]; a guard that declared `next` and returned `true` was rejected as an invalid navigation guard ✅[^lab]; `router-and-state/navigation-guards.md` |
| VB-39 | A login guard | Never redirect when the target is already the login route | always | The guide's example checks the target to avoid an infinite redirect ✅[^rt-guards]; `router-and-state/navigation-guards.md` |
| VB-40 | `createWebHistory()` | Add a server fallback to `index.html` and an in-app catch-all route that shows a 404 page | always | Without the fallback a direct visit returns the server's 404 ✅[^rt-history]; `router-and-state/vue-router.md` |
| VB-41 | Only the params change (`/users/2` → `/users/3`) | React with `watch(() => route.params.id, …)` or `onBeforeRouteUpdate`, not mount hooks | always | The component instance is reused ✅[^rt-dynamic]; `/users/2` → `/users/3` ran `beforeRouteUpdate` and no second `mounted` ✅[^lab]; `router-and-state/vue-router.md` |
| VB-42 | Reading store state in a component | Use `storeToRefs(store)` or `store.x`; never plain destructuring | always | Destructuring breaks reactivity ✅[^pn-core]; a destructured `count` stayed `0` while `store.count` was `2`, and `storeToRefs()` gave `2` ✅[^lab]; `router-and-state/pinia-stores.md` |
| VB-43 | Calling `useXxxStore()` outside a component | Call it inside functions that run after `app.use(pinia)`; under SSR pass `pinia` to every call outside `setup` | always, SSR | Calls before the plugin is installed fail ✅[^pn-outside]; a call before `app.use()` threw the `getActivePinia()` error ✅[^lab]; `router-and-state/pinia-stores.md` |
| VB-44 | Pinia state under SSR | Create the `pinia` instance per request; serialize `pinia.state.value` with `devalue`, insert its output unchanged; on the client restore it before any `useStore()` | SSR | The Pinia SSR guide ✅[^pn-ssr]; `router-and-state/pinia-stores.md` |

### Versions and upgrades
Upgrade checks rather than coding practices, so they carry no `VB-` number; `versions-and-migration.md` explains each:
- Keep production on Vue 3.5.x (3.6.0-rc.19 is a pre-release, not for production) ✅[^releases][^gh-core].
- In a TypeScript project, lock the Vue minor in the version range: type definitions may change between minors ✅[^releases].
- With Pinia 4, declare `@vue/devtools-api` `^8.2.1` next to `pinia` ✅[^pinia-cl][^pinia-pkg]; npm 11.19.1 planned to add it on its own in the lab ✅[^lab].
- After moving to Nuxt 4, review every `useAsyncData`/`useFetch` call for `null` checks (now `undefined`), deep mutations of `data` (now a `shallowRef`) and same-key option conflicts ✅[^nuxt-up].

## Lookup notes
- Lab results hold for the versions in `applies-to`. Probes, outputs and pins are in `research/vue/lab-2026-12-16/`; `lab-setup.md` lists which probe backs which doc. After upgrading Vue, Vue Router, Pinia or `vue-tsc`, re-run the probe that a row's Evidence doc names.
- Behaviours the sources disagree on (how far `data-allow-mismatch` reaches, whether `triggerRef()` re-renders a child that received the ref, augmenting `vue` against `@vue/runtime-core`) are kept as open conflicts in the doc named in the row, not decided here.

## Takeaways
- Review new Vue code against `VB-1`, `VB-3`, `VB-9`, `VB-17` and `VB-42` first: in their lab runs, state stopped updating after destructuring (`VB-1`, `VB-42`), a watcher fired on every change (`VB-3`), a destructured prop failed to compile (`VB-9`), and a keyed reorder moved the existing nodes instead of recreating them (`VB-17`).
- For SSR code add `VB-31` and `VB-34`: per-request state leaks between users, and a production hydration mismatch leaves a wrong class with no message.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16: Node.js 24.22.1 on Windows 11 x64, run natively; `vue` 3.5.47 (development build), `vue@3.6.0-rc.19` with `@vue/compiler-vapor` 3.6.0-rc.19, `vue-router` 5.7.1, `pinia` 4.1.0, `@vue/devtools-api` 8.2.1, `jsdom` 31.3.0, `vue-tsc` 3.4.2, TypeScript 6.0.3. Probe sources in `research/vue/lab-2026-12-16/src/`, outputs in `out/`; each row names the doc that holds the run. [^lab]
- [Reactivity Fundamentals](https://vuejs.org/guide/essentials/reactivity-fundamentals.html) — Vue.js, living. Rank 1. Backs: `ref()` as the primary API. [^guide-fund]
- [Computed Properties](https://vuejs.org/guide/essentials/computed.html) — Vue.js, living. Rank 1. Backs: caching, side-effect-free getters. [^guide-computed]
- [Watchers](https://vuejs.org/guide/essentials/watchers.html) — Vue.js, living. Rank 1. Backs: getter sources, `deep`, `flush`, watchers created outside setup. [^guide-watchers]
- [Reactivity API: Core](https://vuejs.org/api/reactivity-core.html) — Vue.js, living. Rank 1. Backs: `onWatcherCleanup()` must run synchronously. [^api-core]
- [Reactivity API: Advanced](https://vuejs.org/api/reactivity-advanced.html) — Vue.js, living. Rank 1. Backs: `shallowRef`, `effectScope`. [^api-adv]
- [Global API: General (`nextTick`)](https://vuejs.org/api/general.html#nexttick) — Vue.js, living. Rank 1. Backs: buffered DOM updates. [^api-general]
- [Props](https://vuejs.org/guide/components/props.html) — Vue.js, living. Rank 1. Backs: one-way data flow, object props, destructured props in `watch()`. [^props]
- [SFC `<script setup>`](https://vuejs.org/api/sfc-script-setup.html) — Vue.js, living. Rank 1. Backs: reactive props destructure, `defineOptions`. [^script-setup]
- [Lifecycle Hooks (guide)](https://vuejs.org/guide/essentials/lifecycle.html) — Vue.js, living. Rank 1. Backs: synchronous registration. [^lifecycle-guide]
- [Composition API: Lifecycle Hooks](https://vuejs.org/api/composition-api-lifecycle.html) — Vue.js, living. Rank 1. Backs: no state changes in `onUpdated`. [^lifecycle-api]
- [Composables](https://vuejs.org/guide/reusability/composables.html) — Vue.js, living. Rank 1. Backs: naming, return values, `toValue()`, synchronous calls. [^composables]
- [Provide / Inject](https://vuejs.org/guide/components/provide-inject.html) — Vue.js, living. Rank 1. Backs: `Symbol` keys, mutations next to the provider, `readonly()`. [^provide-inject]
- [KeepAlive](https://vuejs.org/guide/built-ins/keep-alive.html) — Vue.js, living. Rank 1. Backs: `include`/`exclude` match the `name` option. [^keep-alive]
- [Teleport](https://vuejs.org/guide/built-ins/teleport.html) — Vue.js, living. Rank 1. Backs: target must exist; `defer`. [^teleport]
- [List Rendering](https://vuejs.org/guide/essentials/list.html) — Vue.js, living. Rank 1. Backs: keys, `v-if` with `v-for`. [^list]
- [Built-in Directives](https://vuejs.org/api/built-in-directives.html) — Vue.js, living. Rank 1. Backs: `v-memo` and the 1000-item case. [^dirs]
- [Performance](https://vuejs.org/guide/best-practices/performance.html) — Vue.js, living. Rank 1. Backs: props stability, virtualization, reducing reactivity overhead, lazy-loaded routes. [^perf]
- [Rendering Mechanism](https://vuejs.org/guide/extras/rendering-mechanism.html) — Vue.js, living. Rank 1. Backs: compiler-informed virtual DOM. [^mech]
- [Render Functions & JSX](https://vuejs.org/guide/extras/render-function.html) — Vue.js, living. Rank 1. Backs: templates recommended for most cases. [^rfn]
- [`shared/src/patchFlags.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts) — vuejs/core, 2026. Rank 1. Backs: `BAIL` = -2. [^pf]
- [CHANGELOG.md at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/CHANGELOG.md) — vuejs/core, 2026. Rank 1. Backs: Vapor Mode opt-in, `vaporInteropPlugin`, `v-memo` unsupported. [^clog36]
- [TypeScript with Vue: Overview](https://vuejs.org/guide/typescript/overview.html) — Vue.js, living. Rank 1. Backs: Vite only transpiles; aliases in `paths`. [^ts-ov]
- [TypeScript with Composition API](https://vuejs.org/guide/typescript/composition-api.html) — Vue.js, living. Rank 1. Backs: props defaults, `InjectionKey`, type resolution limits. [^ts-ca]
- [TypeScript with Options API](https://vuejs.org/guide/typescript/options-api.html) — Vue.js, living. Rank 1. Backs: augmenting `vue` from a module file. [^ts-oa]
- [vuejs/language-tools at v3.4.2 (README)](https://github.com/vuejs/language-tools/tree/v3.4.2) — vuejs, 2026. Rank 1. Backs: `vue-tsc` scripts, installing it with `typescript`. [^lt]
- [`language-core/lib/types.ts` at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/packages/language-core/lib/types.ts) — vuejs, 2026. Rank 1. Backs: `strictTemplates` option. [^lct]
- [Server-Side Rendering (SSR) guide](https://vuejs.org/guide/scaling-up/ssr.html) — Vue.js, living. Rank 1. Backs: cross-request state pollution, hooks not run on the server, mismatches. [^ssr-guide]
- [Server-Side Rendering API](https://vuejs.org/api/ssr.html) — Vue.js, living. Rank 1. Backs: `data-allow-mismatch`. [^ssr-api]
- [Composition API: Helpers (`useId`)](https://vuejs.org/api/composition-api-helpers.html) — Vue.js, living. Rank 1. Backs: stable IDs, `idPrefix`. [^helpers]
- [`runtime-core/src/hydration.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts) — vuejs/core, 2026. Rank 1. Backs: mismatch reporting and repair. [^core-hydration]
- [Nuxt: Data Fetching](https://nuxt.com/docs/4.x/getting-started/data-fetching) — Nuxt, living. Rank 1. Backs: `useFetch`/`useAsyncData`, payload, keys in wrappers. [^nuxt-data]
- [Nuxt: Rendering Modes](https://nuxt.com/docs/4.x/guide/concepts/rendering) — Nuxt, living. Rank 1. Backs: route rules are not a security measure. [^nuxt-rendering]
- [Nuxt: Upgrade Guide (4.x)](https://nuxt.com/docs/4.x/getting-started/upgrade) — Nuxt, living. Rank 1. Backs: `undefined` defaults, `shallowRef` data, same-key options. [^nuxt-up]
- [Navigation Guards](https://router.vuejs.org/guide/advanced/navigation-guards.html) — Vue Router, living. Rank 1. Backs: returned values, `next` discouraged, login example. [^rt-guards]
- [Different History modes](https://router.vuejs.org/guide/essentials/history-mode.html) — Vue Router, living. Rank 1. Backs: server fallback, catch-all route. [^rt-history]
- [Lazy Loading Routes](https://router.vuejs.org/guide/advanced/lazy-loading.html) — Vue Router, living. Rank 1. Backs: function route components, not async components. [^rt-lazy]
- [Dynamic Route Matching with Params](https://router.vuejs.org/guide/essentials/dynamic-matching.html) — Vue Router, living. Rank 1. Backs: reused instance on a param change. [^rt-dynamic]
- [Defining a Store](https://pinia.vuejs.org/core-concepts/) — Pinia, living. Rank 1. Backs: `storeToRefs()`. [^pn-core]
- [Using a store outside of a component](https://pinia.vuejs.org/core-concepts/outside-component-usage.html) — Pinia, living. Rank 1. Backs: calls after `app.use(pinia)`, passing `pinia` under SSR. [^pn-outside]
- [Server Side Rendering (SSR)](https://pinia.vuejs.org/ssr/) — Pinia, living. Rank 1. Backs: per-request instance, `devalue`, restoring state. [^pn-ssr]
- [Releases](https://vuejs.org/about/releases.html) — Vue.js, living. Rank 1. Backs: pre-releases not for production; type definitions may change between minors. [^releases]
- [Releases · vuejs/core](https://github.com/vuejs/core/releases) — vuejs/core, living; read 2026-12-16. Rank 1. Backs: 3.5.47 latest, 3.6.0-rc.19 pre-release. [^gh-core]
- [pinia CHANGELOG.md at v4.1.0](https://github.com/vuejs/pinia/blob/v4.1.0/packages/pinia/CHANGELOG.md) — vuejs/pinia, 2026. Rank 1. Backs: install `@vue/devtools-api` manually. [^pinia-cl]
- [pinia package.json at v4.1.0](https://github.com/vuejs/pinia/blob/v4.1.0/packages/pinia/package.json) — vuejs/pinia, 2026. Rank 1. Backs: peer `@vue/devtools-api` `^8.2.1`. [^pinia-pkg]

## Related
- `vue/learning-path.md` — where each practice's topic sits in the official guide.
- `vue/versions-and-migration.md` — release lines and upgrade steps behind the version checks.
- `vue/lab-setup.md` — how to re-run the probes behind the lab evidence.
- `javascript/`, `js-runtime/`, `vite/` — language, runtime and build-tool knowledge outside this topic.
