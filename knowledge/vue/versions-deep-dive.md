---
schema: deep-dive/v1
topic: vue
status: verified
applies-to: ["vue 3.5.47 (stable, GitHub label Latest)", "vue 3.6.0-rc.19 (release candidate, GitHub label Pre-release; not stable)", "vue-router 5 (migration guide read 2026-12-16)", "pinia 4.1.0", "nuxt 4 (upgrade guide read 2026-12-16)", "Vue 2.7 (end of life since 2023-12-31)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vue/versions-and-migration.md, on: 2026-12-16 }
tags: [vue, versions, release-policy, upgrade, vue-3-5, vue-3-6, vapor-mode, vue-router, pinia, nuxt]
ranked-sources: true
---

# Vue versions and upgrade notes: release lines, 3.5, the 3.6 release candidate, Router 5, Pinia 4 and Nuxt 4

## Summary
**TL;DR:** On 2026-12-16 the stable Vue line is 3.5: on GitHub, v3.5.47 carries the "Latest" label and v3.6.0-rc.19 the "Pre-release" label ✅[^gh-rel]. 3.5 is a minor release with no breaking changes, and 3.6's headline, Vapor Mode, is a "100% opt-in" compilation mode that supports a subset of Vue's APIs ✅[^blog35][^cl-minor]. Vue 2 reached end of life (EOL) on December 31st, 2023; Vue Router 5 has no breaking changes for Router 4 users who do not use unplugin-vue-router, except the IIFE build; and Pinia 4's breaking changes are "ESM only" and installing `@vue/devtools-api` alongside it ✅[^v2-lts][^router-mig][^pinia-rel].
**Use this when:** you choose which Vue line to target, plan an upgrade to 3.5, weigh the 3.6 release candidate (RC) or Vapor Mode, or upgrade Vue Router 4 → 5, Pinia 3 → 4 or Nuxt 3 → 4.
**Depth:** Vue's release policy (cadence, the Semantic Versioning edge cases, pre-releases, deprecations, experimental features); Vue 2's long-term support (LTS), EOL and the paid Extended LTS; every 3.5 feature that the 3.5 blog post and the 3.5.0 changelog list, and regressions fixed in 3.5 patches; the 3.6 RC: opting in to Vapor Mode, interop with the virtual DOM, unsupported features, a breaking change between RCs, and the reactivity refactor (no figures published in the changelog); the Vue Router 5 migration; Pinia 4's breaking changes and peer ranges; Nuxt 3 → 4 in one section. Not covered: how reactivity, components, rendering, SSR, Router and Pinia work (the other `knowledge/vue/` subtopics), and the Vue 2 → 3 migration.

## 1. Mental model

### The problem
A Vue app sits on several release lines at once: Vue itself, Vue Router, Pinia and often Nuxt. Each upgrade asks two questions: is the target version stable, and what does it change? A wrong answer to the first ships code whose API can still change; a wrong answer to the second ships a default that moved without an error.

### The thesis
- Vue releases follow Semantic Versioning "with a few edge cases"; the one that reaches applications is that TypeScript definitions may change incompatibly between minor versions ✅[^releases]. (What MAJOR.MINOR.PATCH means in general: `knowledge/versioning/semantic-versioning.md`.)
- Vue 3 is "the current, latest major version", and the Vue team intends "to avoid major breaking upgrades like the one between Vue 2 and Vue 3" ✅[^v2-lts].
- The upgrades described here follow that intent: no breaking changes in 3.5, an opt-in Vapor Mode in 3.6, a "transition release" for Vue Router 5 and "only technically breaking changes" in Pinia 4 (sources in the Summary and §5).

### Analogy
Think of a railway timetable. The "Latest" train (3.5.x) carries passengers. The "Pre-release" train (3.6 RC) is a test run on the same track: you may ride it to try the new carriages (Vapor Mode), but you do not put paying passengers on it, and the timetable can still change between runs. Vue Router, Pinia and Nuxt are connecting lines with their own timetables, each published in its own migration guide.

### Scope
This doc says which lines exist and what changed between them. It does not explain the mechanisms behind each feature; the other subtopics of `knowledge/vue/` do (reactivity, components, rendering, SSR, router and state).

## 2. Concept architecture

### Release kinds and channels of Vue core
- **Patch, minor, major:** Vue has no fixed release cycle; patch releases are released as needed, minor releases always contain new features with typically 3~6 months between them, and major releases are announced ahead of time ✅[^releases].
- **Pre-releases and their neighbours:** the pre-release phases are alpha, beta and release candidate (RC); besides them, every commit to the `vuejs/core` repository is published as a temporary continuous-release preview (the `edge` tag); and an experimental feature is not a pre-release: it ships and is documented in a stable version of Vue but is marked experimental, and is itself considered unstable ✅[^releases].

### Support terms (Vue 2)
- **LTS (long-term support), EOL (End of Life) and Extended LTS:** Vue 2.7, the final minor of Vue 2.x, received 18 months of LTS from its release on July 1st, 2022, with bug and security fixes but no new features; Vue 2 reached EOL on December 31st, 2023; Extended LTS is a partner service that keeps a Vue 2 version receiving security and browser compatibility fixes, with SLAs (service level agreements), which the same page names HeroDevs' NES (Never-Ending Support) for Vue 2 ✅[^v2-lts].

### Two rendering modes (3.6 RC)
- **VDOM Mode:** today's renderer, based on a virtual DOM (an in-memory representation of the UI synced with the real DOM).
- **Vapor Mode:** a new compilation mode for Vue Single-File Components (SFCs) whose goal is to reduce baseline bundle size and improve performance ✅[^cl-minor].
- **Interop:** `vaporInteropPlugin` lets Vapor and VDOM components live in one app (§3.6).

### The ecosystem packages
- **Vue Router 5** merges unplugin-vue-router (file-based routing) into the core package ✅[^router-mig]; the built-in plugin generates routes and types from page components, so no routes array has to be maintained by hand ✅[^router-fbr].
- **Pinia 4**, the store library, declares `vue` and `@vue/devtools-api` as peer dependencies (§4.9).
- **Nuxt** has a `future` namespace for opting in early to features that will become default in a future, possibly major, version ✅[^nuxt-features].

## 3. How it works

### 3.1 How a Vue release reaches you
1. A minor release always goes through a beta pre-release phase; a major release goes through an early discussion phase and alpha / beta phases. How many pre-releases there are depends on the scope: a minor with limited updates may only have a beta, while a major usually has all three phases ✅[^releases].
2. Pre-releases install from npm with `npx install-vue@alpha`, `@beta` or `@rc`, and per-commit previews with `npx install-vue@edge` ✅[^releases].
3. A deprecated feature keeps working and is removed in the next major release after it was deprecated ✅[^releases].
4. Code generated by a newer minor's compiler may not be compatible with an older minor's runtime. In an application the compiler and runtime versions are always the same, so this only concerns library authors who ship pre-compiled components ✅[^releases].

### 3.2 The 3.5 reactivity refactor
The 3.5.0 changelog lists a refactor of the reactivity system "to use version counting and doubly-linked list tracking" and optimized array tracking; the announcement gives the effect: memory usage down 56% "with no behavior changes", stale computed values and SSR memory issues from hanging computeds resolved, and tracking on large, deeply reactive arrays up to 10x faster in some cases ✅[^cl-main][^blog35].

### 3.3 Reactive Props Destructure (3.5)
Variables destructured from a `defineProps` call in `<script setup>` are reactive, because the compiler rewrites each access to a destructured variable such as `count` into `props.count`, so it is tracked on access; the feature is stable and on by default in 3.5 ✅[^blog35]. What this means when the variable is passed on: §6.3.

### 3.4 Lazy hydration (3.5)
Lazy hydration applies only with server-side rendering (SSR): in Vue 3.5+ an async component controls when it hydrates by passing a hydration strategy in the `hydrate` option of `defineAsyncComponent()`; a custom strategy is a function of `(hydrate, forEachElement)` that calls `hydrate()` when ready and may return a teardown function ✅[^async][^blog35].

### 3.5 Deferred Teleport (3.5)
`<Teleport>` needs its target element to exist when the teleport mounts; the `defer` prop, new in 3.5, moves the mount to after the current render cycle (example and source: §4.4).

### 3.6 Vapor Mode in the 3.6 RC
1. **Per component:** Vapor Mode compiles template-only SFCs and `<script setup>` SFCs; the Options API is not supported. The `vapor` marker goes on `<script setup>`, on `<script>` as shorthand, or on `<template>` for the whole SFC ✅[^cl-minor].
2. **Per app:** an app made only of Vapor components uses `createVaporApp()`, which avoids pulling in the Virtual DOM runtime. A VDOM app created with `createApp()` needs `vaporInteropPlugin` to use Vapor components; a Vapor app may install it to use VDOM components, which pulls in the VDOM runtime and offsets the smaller bundle. Components written with render functions or JSX stay VDOM components ✅[^cl-minor].
3. **Events:** since 3.6.0-rc.2, DOM listeners attach directly to elements by default; delegation to `document` is an opt-in per listener with the Vapor-only `.delegate` modifier, and `compilerOptions.eventDelegation` is removed ✅[^cl-minor].
4. **Reactivity:** 3.6 also refactors `@vue/reactivity` on top of alien-signals; the notes say it "significantly improves" performance and memory usage, with no figures ✅[^cl-minor].

### 3.7 Nuxt's compatibility flag
`future.compatibilityVersion` switches a Nuxt config's defaults to the next major's behaviour while you still run the current major. From Nuxt 3.12+, `compatibilityVersion: 4` opted a Nuxt 3 app in to Nuxt 4 behaviour, with single Nuxt 3 behaviours re-enabled option by option; from Nuxt 4.2+, `compatibilityVersion: 5` tests many breaking changes of Nuxt 5, which "is currently in development" ✅[^nuxt3-up][^nuxt-up].

## 4. Worked examples

### 4.1 Props with defaults, before and after 3.5
From the 3.5 announcement: before, with `withDefaults`; after, with JavaScript default values on the destructure; and watching the destructured prop ✅[^blog35].
```ts
// Before
const props = withDefaults(
  defineProps<{ count?: number; msg?: string }>(),
  { count: 0, msg: 'hello' }
)
// After
const { count = 0, msg = 'hello' } = defineProps<{
  count?: number
  message?: string
}>()
```
```js
watch(count /* ... */)        // results in compile-time error
watch(() => count /* ... */)  // wrap in a getter, works as expected
useDynamicCount(() => count)  // composables should normalize the input with toValue()
```
The announcement's "After" type declares `message?: string` while the code destructures `msg`; a copy should declare `msg?: string`.

### 4.2 `useId()` for SSR-safe IDs (3.5)
`useId()` generates IDs unique per application that are stable across server and client renders, for form elements and accessibility attributes ✅[^blog35].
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

### 4.3 `useTemplateRef()` (3.5)
Before 3.5 the guide recommended plain refs whose variable names matched static `ref` attributes; `useTemplateRef()` matches refs by runtime string IDs, so it also supports dynamic ref bindings ✅[^blog35].
```vue
<script setup>
import { useTemplateRef } from 'vue'
const inputRef = useTemplateRef('input')
</script>
<template>
  <input ref="input">
</template>
```

### 4.4 A teleport whose target comes later (3.5)
A known constraint of `<Teleport>` is that its target element must exist when the teleport is mounted; in 3.5 the `defer` prop mounts it after the current render cycle, so this works ✅[^blog35].
```html
<Teleport defer target="#container">...</Teleport>
<div id="container"></div>
```

### 4.5 Cancelling a stale request with `onWatcherCleanup()` (3.5)
`onWatcherCleanup()` is a globally imported API for registering cleanup callbacks in watchers ✅[^blog35].
```js
import { watch, onWatcherCleanup } from 'vue'
watch(id, (newId) => {
  const controller = new AbortController()
  fetch(`/api/${newId}`, { signal: controller.signal }).then(() => { /* callback logic */ })
  onWatcherCleanup(() => controller.abort()) // abort stale request
})
```

### 4.6 Hydrating only when visible (3.5)
```js
import { defineAsyncComponent, hydrateOnVisible } from 'vue'
const AsyncComp = defineAsyncComponent({
  loader: () => import('./Comp.vue'),
  hydrate: hydrateOnVisible()
})
```
The other built-in strategies take the same place: `hydrateOnIdle()` (via `requestIdleCallback`, optionally with a max timeout), `hydrateOnVisible({ rootMargin: '100px' })` (options for the `IntersectionObserver`), `hydrateOnMediaQuery('(max-width:500px)')`, and `hydrateOnInteraction('click')` or `hydrateOnInteraction(['wheel', 'mouseover'])`, which replays the triggering event once hydration is complete ✅[^blog35][^async].

### 4.7 Opting in to Vapor Mode (3.6 RC)
One component, a whole Vapor app, a VDOM app hosting Vapor components, and a delegated listener (opt-in since rc.2) ✅[^cl-minor].
```vue
<script setup vapor>
// ...
</script>
```
```js
import { createVaporApp } from 'vue'
import App from './App.vue'
createVaporApp(App).mount('#app')
```
```js
import { createApp, vaporInteropPlugin } from 'vue'
import App from './App.vue'
createApp(App).use(vaporInteropPlugin).mount('#app')
```
```vue
<button @click.delegate="onClick" />
```

### 4.8 Vue Router 4 → 5
Without file-based routing there are no breaking changes, and `pnpm update vue-router@5` is the whole upgrade; from unplugin-vue-router, migration is mostly import path changes ✅[^router-mig].

| Step | Before | After |
|---|---|---|
| Dependencies | `pnpm remove unplugin-vue-router` | `pnpm update vue-router@5` |
| Vite plugin | `unplugin-vue-router/vite` | `vue-router/vite` (Webpack, Rollup, esbuild: `vue-router/unplugin`) |
| Data loaders | `unplugin-vue-router/data-loaders/*` | `vue-router/experimental` (Pinia Colada: `vue-router/experimental/pinia-colada`) |
| Utilities and types | `unplugin-vue-router` | `vue-router/unplugin` |
| Volar plugins | `unplugin-vue-router/volar/*` | `vue-router/volar/*` |
| Client types | `unplugin-vue-router/client` in `tsconfig` / `env.d.ts` | removed |

The guide recommends moving the generated types file into `src/` as `route-map.d.ts` (`VueRouter({ dts: 'src/route-map.d.ts' })` in `vite.config.ts`); if types are not recognized, restart the TypeScript server and check that this file is included in `tsconfig` ✅[^router-mig].

### 4.9 Pinia 3 → 4: the peer dependencies to satisfy
Pinia 4.1.0's `package.json` declares ✅[^pinia-pkg].
```json
"type": "module",
"peerDependencies": {
  "@vue/devtools-api": "^8.2.1",
  "typescript": ">=5.6.0",
  "vue": "^3.5.11"
},
"peerDependenciesMeta": {
  "@vue/devtools-api": { "optional": false },
  "typescript": { "optional": true }
}
```
Read as an upgrade checklist: add `@vue/devtools-api` 8 next to `pinia`, be on Vue 3.5.11 or later, and in a TypeScript project be on TypeScript 5.6.0 or later.

### 4.10 Nuxt 3 → 4, the short version
1. **Upgrade the package.** The upgrade guide installs `nuxt@^4.0.0` (`npm install nuxt@^4.0.0`) and offers the `nuxt/4/migration-recipe` codemod recipe, which runs all Nuxt 4 codemods in sequence with the option to deselect any ✅[^nuxt-up]. The Nuxt 4.0 announcement of Jul 15, 2025 recommends `npx nuxt upgrade --dedupe`, which also deduplicates the lockfile; its third step is to "run your tests, check that everything builds correctly, and fix any issues that come up" ✅[^nuxt-blog]. Which `codemod` version to run: §6.9.
2. **Folders.** Nuxt 4's default `srcDir` is `app/`, `serverDir` defaults to `<rootDir>/server`, and the `~` alias points to `app/`; moving is optional, since Nuxt should auto-detect the old structure, and `srcDir: '.'` with `dir: { app: 'app' }` forces the v3 layout ✅[^nuxt-up].
3. **Data fetching** (§5.5) is where code that reads fetched data changes.

## 5. Reference & invariants

### 5.1 Release lines on 2026-12-16
| Line | Version | Status | Source |
|---|---|---|---|
| Vue 3.5 / 3.6 | 3.5.47 (2026-12-03) / 3.6.0-rc.19 (2026-12-11) | Stable / release candidate | ✅[^cl-main][^cl-minor] |
| Pinia | 4.1.0, 2026-10-14 (4.0.0: 2026-07-14) | Stable | ✅[^pinia-cl] |
| Vue 2 | 2.7, the final minor | EOL (§2) | — |

The 3.6 timeline from the `minor` changelog: alpha.1 on 2025-07-12 lists Vapor Mode and the alien-signals port of the reactivity core; beta.1 is dated 2025-12-23; rc.1, on 2026-07-18, entered the RC phase because the intended feature set for Vapor Mode was complete ✅[^cl-minor].

### 5.2 What 3.5.0 added
From the changelog's aggregated features list for 3.5 ✅[^cl-main].

| Area | Additions |
|---|---|
| Reactivity | version counting and doubly-linked list tracking; optimized array tracking; reactive props destructure on by default; `onEffectCleanup`; `failSilently` argument for `onScopeDispose`; base `watch`, `getCurrentWatcher`, `onWatcherCleanup`; pause/resume for `ReactiveEffect`, `EffectScope` and `WatchHandle`; a number for the `deep` option of `watch` to set the watch depth |
| SSR | `useId()` and `app.config.idPrefix`; lazy hydration strategies for async components; suppressing hydration mismatches with `data-allow-mismatch` |
| Custom elements | `useHost()`, `useShadowRoot()`, `this.$host`; `nonce` for injected style tags; `shadowRoot: false`; a configurable app instance; custom-element options as the second argument of `defineCustomElement` |
| Teleport | deferred Teleport; Teleport nested directly inside Transition |
| Misc | `useTemplateRef()`; `app.onUnmount()`; `app.config.throwUnhandledErrorInProduction`; Trusted Types compatibility; the `Symbol` global in template expressions |

`data-allow-mismatch` suppresses hydration mismatch warnings where a client value will inevitably differ from the server's (dates, for example); a value limits it to `text`, `children`, `class`, `style` or `attribute` ✅[^blog35].

### 5.3 What Vapor Mode does not support (3.6 RC notes)
Options API; `app.config.globalProperties`; `getCurrentInstance()`, which returns `null` in Vapor components; `@vue:xxx` per-element lifecycle events; `v-memo`; and `$el`, `$props`, `$attrs`, `$slots` and `$refs` on component template refs. Suspense is not supported in Vapor-only mode, but Vapor components can render inside a VDOM Suspense (3.6.0-beta.1 notes) ✅[^cl-minor]. Custom directives use a different interface: a function of the node and a reactive getter of the value, which may return a cleanup function ✅[^cl-minor].

### 5.4 Rules
Each rule keeps its source's wording of obligation.

| Rule | Wording | Source |
|---|---|---|
| Do not use pre-releases in production; all pre-releases are unstable and may ship breaking changes in between, so always pin to exact versions | "Do not", "always" | ✅[^releases] |
| With TypeScript, a semver range can lock the current minor, upgrading by hand when a new minor is released; a package of pre-compiled Vue components may need to declare a minimum required minor version of Vue | "can", "may need" | ✅[^releases] |
| Experimental features should only be used in a controlled manner, expecting changes between any release types | "should" | ✅[^releases] |
| Watching a destructured prop, or passing it to a composable while retaining reactivity, requires wrapping it in a getter; composables should normalize the input with `toValue()` | "requires", "should" | ✅[^blog35] |
| Built-in hydration strategies need to be individually imported, so unused ones can be tree-shaken | "need to be" | ✅[^async] |
| To use Vapor components in a `createApp()` app, `vaporInteropPlugin` must be installed | "must" | ✅[^cl-minor] |
| In Vapor, do not call a slot to inspect its output before deciding what else to render: `slots.default()` runs the slot's rendering logic (it may create DOM nodes, register effects and claim SSR DOM); leave slot rendering to the template | "Do not" | ✅[^cl-minor] |

### 5.5 Ecosystem upgrade changes
| Package | Change | Source |
|---|---|---|
| Vue Router 5 | The IIFE build no longer includes `@vue/devtools-api`, which was upgraded to v8 and has no IIFE build of its own; Vue Router 6 will be ESM-only and remove deprecated APIs | ✅[^router-mig] |
| Pinia 4.0.0 | You must now install `@vue/devtools-api` manually (to keep pinia small and to mitigate supply-chain attacks); Pinia is ESM only, with extended CJS (CommonJS) support offered to companies separately; CJS support dropped and the minimal TypeScript version raised; `@vue/devtools-api` moved to `peerDependencies` | ✅[^pinia-cl] |
| Pinia 4.1.0 | Adds `getStores()` and a warning when disposing a replaced store | ✅[^pinia-cl] |
| Nuxt 4 | All `useAsyncData` / `useFetch` calls with the same key share `data`, `error` and `status` refs, so calls with an explicit key must not have conflicting `deep`, `transform`, `pick`, `getCachedData` or `default` options; `getCachedData` is called on every fetch, including those caused by a watcher or `refreshNuxtData` | ✅[^nuxt-up] |
| Nuxt 4 | `data` and `error` from `useAsyncData` default to `undefined` (previously `null`), and `data` is a `shallowRef`: changing a property inside it triggers no reactivity | ✅[^nuxt-up] |
| Nuxt 4 | With `immediate: false`, you must call `refresh` or `execute`, or data will never be fetched | ✅[^nuxt-up] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "3.6 is in release candidate, so Vapor Mode is ready for production"
- **Wrong:** the release policy says not to use pre-releases in production and to pin them to exact versions, and the RC notes, while calling Vapor Mode feature-complete, recommend it only for partial use in existing apps, such as one performance-sensitive page, or for small new apps built entirely in Vapor Mode ✅[^releases][^cl-minor].
- **Harm:** pre-releases may ship breaking changes in between, and one did: 3.6.0-rc.2 made event delegation opt-in and removed `compilerOptions.eventDelegation`. The rc.1 text that describes delegation to `document` as the default (so that an ancestor's `stopPropagation()` stops the delegated handler) is outdated by it, and now holds only for listeners marked `.delegate` ✅[^cl-minor]. A practitioner reports a silent failure: with 3.6.0-rc.14 and older, Reka UI's `as-child` inside a Vapor component passed no attributes or listeners, so a dialog button had no click listener while the build passed and the console stayed empty; fixed in rc.15 ✅[^devto-vapor].
- **Instead:** keep production on 3.5.x, and pin the exact `3.6.0-rc.N` where you test Vapor Mode.

### 6.2 Misconception: "Vapor Mode supports everything the virtual DOM does"
- **Wrong:** this was the 3.6.0-beta.1 wording ("feature parity with all stable features in Virtual DOM mode"); the later rc.1 notes say Vapor Mode supports a subset, without features that depend on VNodes or the component public instance proxy (list in §5.3), and that interop covers standard props, events and slots but not every edge case, so a VDOM-based component library may have rough edges; they recommend distinct regions per rendering mode and avoiding mixed nesting ✅[^cl-minor].
- **Harm:** a component can work under interop and break under `createVaporApp()`, where every component must be Vapor ✅[^devto-vapor].
- **Instead:** keep Vapor and VDOM components in separate regions of the app, as the notes recommend.

### 6.3 Misconception: "A destructured prop stays reactive wherever I pass it"
- **Wrong:** only accesses to the variable are compiled to `props.x` (§3.3). Passing `count` itself to `watch()` results in a compile-time error, and passing it to a composable while retaining reactivity requires a getter ✅[^blog35].
- **Harm:** the compile-time error stops the build; a composable given the plain variable does not retain reactivity.
- **Instead:** pass `() => count`, and normalize inputs with `toValue()` in composables (§5.4).

### 6.4 Misconception: "Vue 2 still gets security fixes, just no features"
- **Wrong:** that was the LTS period. After EOL on December 31st, 2023, Vue 2 stays available on CDNs and package managers but receives no updates, "including security and browser compatibility fixes"; the page says you won't receive security fixes from EOL software and may need a supported version to fulfil regulations or company policies, and that a team staying on Vue 2 should at least upgrade to Vue 2.7 ✅[^v2-lts].
- **Harm:** no security fixes, and a stack that may fail regulations, company policies or customer SLAs.
- **Instead:** upgrade to Vue 3, or buy the Extended LTS (HeroDevs NES) (§2).

### 6.5 Misconception: "Vue Router 5 and Pinia 4 are rewrites" — or the reverse, "Pinia 4 is a drop-in bump"
- **Wrong both ways:** Router 5 needs no code changes for Router 4 users without unplugin-vue-router, except for the IIFE build (§5.5). Pinia 4's breaking changes are technical but real: `@vue/devtools-api` must be installed alongside `pinia`, and the package is ESM only ✅[^pinia-rel].
- **Harm:** a project that loads Pinia through CommonJS loses that build in 4.0.0 (CJS support dropped), and Pinia's IIFE build already dropped Vue Devtools in 3.0.0, which must be included manually ✅[^pinia-cl].
- **Instead:** follow §4.8 and §4.9.

### 6.6 Misconception: "Semantic Versioning means a minor or patch update cannot break my TypeScript build"
- **Wrong:** Vue may ship incompatible TypeScript definition changes between minors, because TypeScript itself ships incompatible changes between minors and Vue may raise the minimum TypeScript version ✅[^releases]. Patches change types too: 3.5.31 stopped the `shallowReactive` marker leaking into value unions, and 3.5.32 switched it to private branding ✅[^cl-main].
- **Harm:** the policy names incompatible type definitions as the risk; no saved source shows a broken build.
- **Instead:** lock the current minor in the semver range and upgrade minors by hand (§5.4).

### 6.7 Misconception: "Nuxt 4's risk is the move to `app/`"
- **Wrong:** the guide rates the new directory structure "Significant" impact, but it does not apply when Nuxt detects the old structure; the one exception is a project with a custom `srcDir`, whose `modules/`, `public/`, `shared/` and `server/` folders are resolved from `rootDir` ✅[^nuxt-up]. A practitioner holds that the `app/` default rarely breaks apps and that the data-layer and default-value changes (§5.5) are the real risk.
- **Harm:** in that practitioner's example an `=== null` check on `useAsyncData` data stops matching, so a guest banner no longer shows for logged-out users; deep-mutating `useAsyncData` results is "the most common silent breakage" of the `shallowRef` change; and a shared-key option mismatch gives only a development console warning, so wrong data can still ship ✅[^devto-nuxt].
- **Instead:** check for `null` and for deep mutations around every `useAsyncData` / `useFetch` call, and give same-key calls identical options. The same author lists more options that must match (`serialize`, `middleware`, the handler) than the guide does; this doc relies on the guide's list (§5.5).

### 6.8 Pitfall: 3.5 patch releases fixed and reverted regressions
- **Memory leak:** a user reported memory growing without stop from Vue 3.5.x (including 3.5.4), more than 3 GB of heap in 5–10 minutes with 10 socket connections, with no problem in 3.4.38; a commenter later saw a dev-mode leak again in 3.5.6 ✅[^issue-11901]. 3.5.5 fixed a reactivity memory leak, closing that issue, and 3.5.7 fixed a dev-only leak and a leak from dep instances of garbage-collected objects ✅[^cl-main]. Whether 3.5.7's fixes cover the 3.5.6 report is not stated.
- **Computed:** a computed with no reactive dependencies recomputed on 3.5.12 but not on 3.5.5 ✅[^issue-12337]; 3.5.14 fixed it ("should not recompute if computed does not track reactive data") ✅[^cl-main].
- **Reverts:** the self-referencing computed fix was reverted in 3.5.3 and re-applied in 3.5.4, and a server-renderer change of 3.5.31 (cleaning up component effect scopes after SSR render) was reverted in 3.5.32 ✅[^cl-main].

### 6.9 ⚖️ open conflict: which `codemod` version runs the Nuxt 4 recipe?
- The upgrade guide runs `npx codemod@0.18.7 nuxt/4/migration-recipe`, "using pinned version due to" codemod issue 1710 ✅[^nuxt-up] (Rank 1).
- The Nuxt 4.0 announcement runs `npx codemod@latest nuxt/4/migration-recipe` ✅[^nuxt-blog] (Rank 1).
- Same rank; the guide gives a reason for its pin, but no Rank 1 source says whether issue 1710 is fixed.

### 6.10 ⚖️ open conflict: when did Nuxt 3 support end?
- The Nuxt 4.0 announcement says Nuxt 3 continues to receive maintenance updates until the end of January 2026 ✅[^nuxt-blog] (Rank 1).
- The banner of the Nuxt 3.x upgrade guide says Nuxt 3 reached end of life on 31 July 2026 and no longer receives bug fixes or security patches ✅[^nuxt3-up] (Rank 1).
- Same rank; no saved page explains the difference.

## References
- [Releases](https://vuejs.org/about/releases.html) — Vue.js, living. Rank 1. Backs: release cycle, Semantic Versioning edge cases, pre-releases, deprecations, experimental features. [^releases]
- [Vue 2 LTS, EOL & Extended Support](https://v2.vuejs.org/lts/) — Vue.js, living. Rank 1. Backs: Vue 2.7 LTS, EOL date, Extended LTS. [^v2-lts]
- [Announcing Vue 3.5](https://blog.vuejs.org/posts/vue-3-5) — The Vue Point (Evan You), 2024. Rank 1. Backs: the 3.5 features and their examples. [^blog35]
- [CHANGELOG.md on `main`](https://github.com/vuejs/core/blob/main/CHANGELOG.md) — vuejs/core, living (read at 3.5.47). Rank 1. Backs: 3.5.0 feature list, 3.5 patch fixes and reverts. [^cl-main]
- [CHANGELOG.md on `minor`](https://github.com/vuejs/core/blob/minor/CHANGELOG.md) — vuejs/core, living (read at 3.6.0-rc.19). Rank 1. Backs: 3.6 timeline, Vapor Mode, alien-signals refactor. [^cl-minor]
- [Releases · vuejs/core](https://github.com/vuejs/core/releases) — vuejs/core, living. Rank 1. Backs: Latest and Pre-release labels. [^gh-rel]
- [Async Components](https://vuejs.org/guide/components/async.html) — Vue.js, living. Rank 1. Backs: lazy hydration and its strategies. [^async]
- [Migrating to Vue Router 5](https://router.vuejs.org/guide/migration/v4-to-v5.html) — Vue Router, living. Rank 1. Backs: Router 4 → 5. [^router-mig]
- [File-based routing](https://router.vuejs.org/file-based-routing/) — Vue Router, living. Rank 1. Backs: the built-in file-based routing plugin. [^router-fbr]
- [Release v4.0.0](https://github.com/vuejs/pinia/releases/tag/v4.0.0) — vuejs/pinia, 2026. Rank 1. Backs: Pinia 4 breaking changes. [^pinia-rel]
- [pinia CHANGELOG.md at v4.1.0](https://github.com/vuejs/pinia/blob/v4.1.0/packages/pinia/CHANGELOG.md) — vuejs/pinia, 2026. Rank 1. Backs: 4.0.0 and 4.1.0 dates and changes, the 3.0.0 IIFE note. [^pinia-cl]
- [pinia package.json at v4.1.0](https://github.com/vuejs/pinia/blob/v4.1.0/packages/pinia/package.json) — vuejs/pinia, 2026. Rank 1. Backs: ESM-only package, peer ranges. [^pinia-pkg]
- [Upgrade Guide (4.x)](https://nuxt.com/docs/4.x/getting-started/upgrade) — Nuxt, living. Rank 1. Backs: Nuxt 3 → 4 changes, codemods, testing Nuxt 5. [^nuxt-up]
- [Upgrade Guide (3.x)](https://nuxt.com/docs/3.x/getting-started/upgrade) — Nuxt, living. Rank 1. Backs: `compatibilityVersion: 4`, the Nuxt 3 EOL banner. [^nuxt3-up]
- [Announcing Nuxt 4.0](https://nuxt.com/blog/v4) — Nuxt, 2025. Rank 1. Backs: upgrade command, codemod recipe, Nuxt 3 maintenance window. [^nuxt-blog]
- [Features (`future` namespace)](https://nuxt.com/docs/4.x/guide/going-further/features) — Nuxt, living. Rank 1. Backs: the `future` namespace. [^nuxt-features]
- [Memory leak in Vue 3.5 (issue #11901)](https://github.com/vuejs/core/issues/11901) — vuejs/core issue tracker, 2024. Rank 6. Backs: §6.8 memory leak report. [^issue-11901]
- [Computed regression (issue #12337)](https://github.com/vuejs/core/issues/12337) — vuejs/core issue tracker, 2024. Rank 6. Backs: §6.8 computed regression. [^issue-12337]
- [I built a tool that tells you what Vue Vapor mode will break in your app](https://dev.to/godofweb/i-built-a-tool-that-tells-you-what-vue-vapor-mode-will-break-in-your-app-1o77) — DEV Community, 2026. Rank 6. Backs: §6.1 and §6.2 Vapor failures. [^devto-vapor]
- [Nuxt 4 Migration: The Breaking Changes That Actually Bite](https://dev.to/parsajiravand/nuxt-4-migration-the-breaking-changes-that-actually-bite-6k1) — DEV Community, 2026. Rank 6. Backs: §6.7 Nuxt 4 harms. [^devto-nuxt]

## Related
- `knowledge/versioning/semantic-versioning.md` — what MAJOR.MINOR.PATCH and pre-release versions mean in general.
- `knowledge/javascript/best-practices/strings-and-collections.md` — reading Vue `reactive()` proxies in hot loops, and `toRaw()`.
- `knowledge/performance/code-review/problem-classes-javascript-engine.md` — the `proxy-in-hot-loop` class, which names Vue templates.
- The other `knowledge/vue/` subtopics (reactivity, components, rendering, TypeScript, SSR, router and state), written by the sibling runs of 2026-12-16, explain the mechanisms this doc only lists.
