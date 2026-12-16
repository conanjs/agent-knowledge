---
schema: knowledge-doc/v1
type: reference
topic: vue
status: verified
applies-to: ["Vue 3.5.47 (stable, GitHub label Latest)", "Vue 3.6.0-rc.19 (release candidate)", "vue-router 5.7.1", "pinia 4.1.0", "nuxt 4.7.1", "Vue 2.7 (end of life)", "vuejs.org, router.vuejs.org and nuxt.com read 2026-12-16", "GitHub releases pages read 2026-12-16 with gh release list", "Node.js 24.22.1 and npm 11.19.1 in the lab"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [vue/versions-deep-dive.md]
tags: [vue, versions, release-policy, upgrade, migration, vue-3-5, vue-3-6, vapor-mode, vue-router, pinia, nuxt, vue-2-eol]
ranked-sources: true
---

# Vue versions and migration: release lines, 3.5, the 3.6 release candidate, Router 5, Pinia 4 and Nuxt 4

## Summary
**TL;DR:** On 2026-12-16 the stable Vue release is 3.5.47 (2026-12-03), labelled "Latest" on GitHub, and 3.6.0-rc.19 (2026-12-11) is a pre-release, which Vue's release policy says not to use in production ✅[^gh-core][^releases]. Vue 3.5 has no breaking changes; Vue Router 5 needs no code change for Router 4 users without unplugin-vue-router, except in its IIFE build; Pinia 4 calls its breaking changes "only technically breaking": ESM only, and `@vue/devtools-api` installed alongside it ✅[^blog35][^router-mig][^pinia-rel]. Vue 2 reached end of life on December 31st, 2023 ✅[^v2-lts].
**Use this when:** you choose which versions to pin, plan an upgrade to Vue 3.5, decide whether to try the 3.6 release candidate and Vapor Mode, or upgrade Vue Router 4 → 5, Pinia 3 → 4 or Nuxt 3 → 4.
**Not this doc:** the narrative with every code example → `vue/versions-deep-dive.md`; re-running the lab probes cited here → `vue/lab-setup.md`; what MAJOR.MINOR.PATCH means in general → `versioning/semantic-versioning.md`.

## Scope
The release lines of `vue`, `vue-router`, `pinia` and `nuxt` on 2026-12-16, Vue's versioning policy, Vue 2's end of life, every Vue 3.5 change with what to do, what the 3.6 release candidate changes, and the Router 4 → 5, Pinia 3 → 4 and Nuxt 3 → 4 upgrades. How each feature works is left to the other `vue/` docs.

Abbreviations: RC = release candidate, the last pre-release phase before a stable release; EOL = end of life (no more updates); LTS = long-term support; SFC = single-file component (a `.vue` file); SSR = server-side rendering; VDOM = virtual DOM, an in-memory copy of the UI that Vue compares with the real DOM (Document Object Model, the browser's tree of page elements); ESM = ECMAScript modules (`import`/`export`); CJS = CommonJS (`require()`); IIFE = immediately invoked function expression, the build loaded with a plain `<script>` tag; SLA = service level agreement.

**Analogy:** a railway timetable. The "Latest" train (3.5.x) carries passengers. The "Pre-release" train (the 3.6 RC) is a test run on the same track: ride it to try the new carriages (Vapor Mode), but put no paying passengers on it, because the timetable can still change between runs. Vue Router, Pinia and Nuxt are connecting lines with their own timetables.

**Artifact:** part of the versions the lab pinned on 2026-12-16, with the 3.6 RC installed under an alias at an exact version ✅[^lab]:
```json
{
  "dependencies": {
    "vue": "3.5.47",
    "vue-router": "5.7.1",
    "pinia": "4.1.0",
    "@vue/devtools-api": "8.2.1",
    "vue36": "npm:vue@3.6.0-rc.19"
  }
}
```
`@vue/devtools-api` is listed because Pinia 4 requires it next to `pinia` ✅[^pinia-cl].

## Catalog

### Release lines on 2026-12-16

| Package | Latest stable | Other releases | Status |
|---|---|---|---|
| `vue` | 3.5.47, 2026-12-03, label "Latest" ✅[^gh-core][^cl-main] | 3.6.0-rc.19, 2026-12-11, label "Pre-release" ✅[^gh-core][^cl-minor]; 3.6.0-alpha.1 2025-07-12, beta.1 2025-12-23, rc.1 2026-07-18 ✅[^cl-minor] | 3.5 stable; 3.6 in the RC phase ✅[^cl-minor] |
| `vue-router` | 5.7.1, 2026-12-11, label "Latest" ✅[^gh-router] | 5.0.0, 2026-01-29 ✅[^gh-router] | 5 stable |
| `pinia` | 4.1.0, 2026-10-14 ✅[^gh-pinia][^pinia-cl] | 4.0.0, 2026-07-14 ✅[^gh-pinia][^pinia-cl] | 4 stable |
| `nuxt` | 4.7.1, 2026-11-30, label "Latest" ✅[^gh-nuxt] | 4.0.0, 2025-07-15; 5.0.0-alpha.0, 2026-12-15, label "Pre-release" ✅[^gh-nuxt] | 4 stable; 5 in alpha |
| Vue 2 | 2.7, the final minor of Vue 2.x ✅[^v2-lts] | — | EOL since December 31st, 2023 ✅[^v2-lts] |
| Nuxt 3 | — | — | Unsupported; the end date differs between two official pages (Lookup notes) |

### Vue's release policy

| Item | Rule | Source |
|---|---|---|
| Cadence | No fixed release cycle; patch releases as needed; minor releases always contain new features, typically 3~6 months apart, and always go through a beta pre-release phase | ✅[^releases] |
| Major releases | Announced ahead of time; an early discussion phase, then alpha and beta phases | ✅[^releases] |
| Pre-release phases | Alpha, beta and RC; how many depends on the scope (a small minor may only have a beta) | ✅[^releases] |
| Installing pre-releases | `npx install-vue@alpha`, `@beta` or `@rc`; every commit to `vuejs/core` as a temporary preview with `npx install-vue@edge` | ✅[^releases] |
| Pre-releases in production | "Do not use pre-releases in production"; all are unstable and may ship breaking changes in between, so always pin exact versions | ✅[^releases] |
| TypeScript definitions | May change incompatibly between minor versions (TypeScript itself does, and Vue may raise the minimum TypeScript version); a TypeScript user can use a semver range that locks the current minor and upgrade minors by hand | ✅[^releases] |
| Pre-compiled components | A newer minor's compiler may emit code an older minor's runtime cannot run; only library authors who ship pre-compiled components are affected, and their package may need to declare a minimum Vue minor | ✅[^releases] |
| Deprecations | May happen in minor releases; deprecated features keep working until the next major release | ✅[^releases] |
| Experimental features | Ship in stable versions but are unstable themselves; use them only in a controlled manner, expecting changes between any release types | ✅[^releases] |
| Future majors | Vue 3 is the current major; the team intends to avoid major breaking upgrades like Vue 2 → 3 | ✅[^v2-lts] |
| Vue 2 support | 2.7 got 18 months of LTS from July 1st, 2022 (bug and security fixes, no features); after EOL Vue 2 stays on CDNs and package managers but gets no updates, "including security and browser compatibility fixes"; a team staying on Vue 2 should at least upgrade to 2.7; the paid Extended LTS (HeroDevs' NES, Never-Ending Support) gives security and browser fixes with SLAs | ✅[^v2-lts] |

### Vue 3.4 → 3.5: every change and what to do

3.5 is a minor release with no breaking changes ✅[^blog35], so each row below is opt-in unless "What to do" says otherwise.

| Area | Change in 3.5 | What to do | Source |
|---|---|---|---|
| Reactivity internals | Version counting and doubly-linked list tracking, optimized array tracking; memory use down 56% "with no behavior changes", stale computed values and SSR memory issues from hanging computeds resolved; large, deeply reactive arrays up to 10x faster in some cases | Nothing | ✅[^cl-main][^blog35] |
| Reactive Props Destructure | Stable and on by default: variables destructured from `defineProps` in `<script setup>` are reactive, because the compiler rewrites `count` to `props.count` | Optional: write defaults as JavaScript default values instead of `withDefaults`. Required: pass `() => count` to `watch()`, and to a composable that must keep reactivity; composables should normalize input with `toValue()` | ✅[^blog35] |
| Same, observed | In the lab, `@vue/compiler-sfc` 3.5.47 rejected `watch(foo)` on a destructured prop with `"foo" is a destructured prop and should not be passed directly to watch(). Pass a getter () => foo instead.` | — | ✅[^lab] |
| `useId()`, `app.config.idPrefix` | IDs unique per application and stable across server and client renders | Optional: use for form element IDs and accessibility attributes in SSR apps | ✅[^blog35][^cl-main] |
| Same, observed | In the lab (3.5.47 development build, `renderToString` then hydration in jsdom), server and client both produced `v-0` and `v-1`, and hydration printed no warning | — | ✅[^lab] |
| Lazy hydration | Async components choose when to hydrate through the `hydrate` option of `defineAsyncComponent()`; SSR only. Built-ins: `hydrateOnIdle()` (`requestIdleCallback`, optional max timeout), `hydrateOnVisible()` (`IntersectionObserver` options such as `rootMargin`), `hydrateOnMediaQuery()`, `hydrateOnInteraction()` (replays the triggering event); custom: a `HydrationStrategy` function of `(hydrate, forEachElement)` that may return a teardown | Import each built-in strategy individually, so unused ones are tree-shaken | ✅[^async][^blog35] |
| `data-allow-mismatch` | Suppresses hydration mismatch warnings where a client value will inevitably differ (dates); a value limits it to `text`, `children`, `class`, `style` or `attribute` | Add it to the element whose value differs | ✅[^blog35] |
| `useTemplateRef()` | Matches template refs by runtime string IDs, so dynamic ref bindings work; before 3.5 the guide recommended plain refs named like static `ref` attributes | Optional; needed for dynamic refs | ✅[^blog35] |
| Deferred Teleport | The `defer` prop mounts a `<Teleport>` after the current render cycle, so its target may be rendered later by Vue; opt-in so the default stays backwards compatible | Add `defer` when the target comes after the teleport | ✅[^blog35] |
| Same, observed | In the lab, a deferred teleport reached `#late`, rendered after it in the same template; without `defer` Vue warned `Failed to locate Teleport target with selector "#late"` | — | ✅[^lab] |
| Teleport in Transition | `<Teleport>` may be nested directly inside `<Transition>` | Optional | ✅[^cl-main] |
| `onWatcherCleanup()` | A globally imported API that registers cleanup callbacks in watchers (the announcement aborts a stale `fetch`) | Optional | ✅[^blog35] |
| Watcher and effect APIs | `onEffectCleanup`; `failSilently` for `onScopeDispose`; base `watch`, `getCurrentWatcher`; pause/resume for `ReactiveEffect`, `EffectScope` and `WatchHandle`; a number for `watch`'s `deep` sets the depth | Optional | ✅[^cl-main] |
| Custom elements | `useHost()`, `useShadowRoot()`, `this.$host`; `nonce` for injected `<style>` tags; `shadowRoot: false`; a configurable app instance; custom-element options as the second argument of `defineCustomElement` | Optional | ✅[^cl-main] |
| App and misc | `app.onUnmount()`; `app.config.throwUnhandledErrorInProduction`; Trusted Types compatibility; the `Symbol` global in template expressions | Optional | ✅[^cl-main] |

### Vue 3.5 patches that changed behaviour or types

| Patch | Change | Source |
|---|---|---|
| 3.5.3, 3.5.4 | The self-referencing computed fix was reverted in 3.5.3 and re-applied in 3.5.4 | ✅[^cl-main] |
| 3.5.5 | A reactivity memory leak fixed by cleaning up deps (closes issue #11901) | ✅[^cl-main] |
| 3.5.6 | Old behaviour restored for `withDefaults` combined with destructure; exponential cost of deeply chained computeds fixed | ✅[^cl-main] |
| 3.5.7 | A development-only memory leak and a leak from dep instances of garbage-collected objects fixed | ✅[^cl-main] |
| 3.5.14 | A computed that tracks no reactive data no longer recomputes | ✅[^cl-main] |
| 3.5.31 | Types: the `shallowReactive` marker no longer leaks into value unions | ✅[^cl-main] |
| 3.5.32 | Types: `shallowReactive` switched to private branding; 3.5.31's server-renderer change (cleaning up component effect scopes after SSR render) reverted | ✅[^cl-main] |
| 3.5.39 | Hydration respects `data-allow-mismatch` on conditional branches and force-patches dynamic props | ✅[^cl-main] |
| 3.5.47 | Hydration continues from the node after a static vnode mismatch, among other fixes | ✅[^cl-main] |

### Vue 3.5 → 3.6 RC: what changes

| Item | What changes (3.6.0-rc notes unless stated) | What to do | Source |
|---|---|---|---|
| Status | RC since rc.1, entered because Vapor Mode's intended feature set was complete; a pre-release | Keep production on 3.5.x; pin the exact `3.6.0-rc.N` where you test | ✅[^cl-minor][^releases] |
| Vapor Mode | A new compilation mode for SFCs aiming at a smaller baseline bundle and better performance; "100% opt-in"; supports a subset of Vue's APIs, without features that depend on VNodes or the component public instance proxy | Recommended for partial use in existing apps (one performance-sensitive page) or small new apps built entirely in Vapor Mode | ✅[^cl-minor] |
| Opting a component in | Template-only SFCs and `<script setup>` SFCs, not the Options API: `<script setup vapor>`, `<script vapor>` (shorthand) or `<template vapor>` (whole SFC) | Add the `vapor` marker per SFC | ✅[^cl-minor] |
| An all-Vapor app | Can use `createVaporApp()`, which avoids pulling in the VDOM runtime | `createVaporApp(App).mount('#app')` | ✅[^cl-minor] |
| Vapor components in a VDOM app | `vaporInteropPlugin` must be installed in a `createApp()` app | `createApp(App).use(vaporInteropPlugin)` | ✅[^cl-minor] |
| VDOM components in a Vapor app | Installing `vaporInteropPlugin` in a Vapor app pulls in the VDOM runtime and offsets the smaller bundle; render-function and JSX components stay VDOM components and also need interop in a Vapor app | Install `vaporInteropPlugin` only if the Vapor app must host them | ✅[^cl-minor] |
| Interop limits | Covers standard props, events and slots, not every edge case; a VDOM-based component library may have rough edges | Keep distinct regions per rendering mode; avoid mixed nesting | ✅[^cl-minor] |
| Unsupported in Vapor | Options API; `app.config.globalProperties`; `getCurrentInstance()` (returns `null`); `@vue:xxx` per-element lifecycle events; `v-memo`; `$el`, `$props`, `$attrs`, `$slots`, `$refs` on component template refs | Keep components that need them in VDOM Mode | ✅[^cl-minor] |
| Suspense (3.6.0-beta.1 notes, 2025-12-23) | Not supported in Vapor-only mode; Vapor components can render inside a VDOM `<Suspense>` | Keep `<Suspense>` in a VDOM region | ✅[^cl-minor] |
| Custom directives | A function of the node, a reactive getter of the value, the argument and modifiers, optionally returning a cleanup function | Write directives for Vapor components in this form | ✅[^cl-minor] |
| `slots.default()` | Runs the slot's rendering logic: may create DOM nodes, register reactive effects and claim SSR DOM | Do not call a slot to inspect its output; leave slot rendering to `<slot />` | ✅[^cl-minor] |
| Event listeners (breaking in 3.6.0-rc.2, 2026-07-22) | DOM listeners attach directly to elements by default; `compilerOptions.eventDelegation` removed | Remove that option; add the Vapor-only `.delegate` modifier only for supported static events where delegation to `document` is wanted | ✅[^cl-minor] |
| Reactivity | `@vue/reactivity` refactored on alien-signals; the notes say it significantly improves performance and memory use, with no figures | — | ✅[^cl-minor] |
| Behaviour consistency | Minor Vapor-vs-VDOM differences may remain in edge cases; not a breaking change unless the behaviour was documented | — | ✅[^cl-minor] |

### Ecosystem upgrades

| Upgrade | Breaking changes | What to do | Source |
|---|---|---|---|
| Vue Router 4 → 5 | A "transition release" that merges unplugin-vue-router (file-based routing) into `vue-router`; none for users without unplugin-vue-router, except that the IIFE build no longer includes `@vue/devtools-api` (now v8, with no IIFE build); Vue Router 6 will be ESM-only and remove deprecated APIs | `pnpm update vue-router@5`. From unplugin-vue-router: remove it; import `vue-router/vite` (Webpack, Rollup, esbuild: `vue-router/unplugin`), data loaders from `vue-router/experimental`, Volar plugins from `vue-router/volar/*`; delete the `unplugin-vue-router/client` types reference; moving the generated types to `src/route-map.d.ts` is recommended | ✅[^router-mig] |
| Pinia 3 → 4 | "ESM only" (CJS support dropped; extended CJS support offered to companies separately); `@vue/devtools-api` must be installed manually (to keep pinia small and mitigate supply-chain attacks) and moved to `peerDependencies`; minimum TypeScript version raised | Add `@vue/devtools-api` next to `pinia` | ✅[^pinia-rel][^pinia-cl] |
| Pinia 4.1.0 peers | `@vue/devtools-api` `^8.2.1` (`optional: false`), `vue` `^3.5.11`, `typescript` `>=5.6.0` (optional); `"type": "module"` | Be on Vue 3.5.11+ and, with TypeScript, 5.6.0+ | ✅[^pinia-pkg] |
| Pinia 4.0 → 4.1 | Adds `getStores()` and a warning when disposing a replaced store | Nothing | ✅[^pinia-cl] |
| Nuxt 3 → 4 | Most Nuxt 4 behaviours become the default; some stay configurable for backward compatibility (details in the next table) | `npm install nuxt@^4.0.0` ✅[^nuxt-up]; the 4.0 announcement recommends `npx nuxt upgrade --dedupe`, which also deduplicates the lockfile, then running tests and checking the build | ✅[^nuxt-up][^nuxt-blog] |

### Nuxt 3 → 4, the changes that bite

| Change | Detail | Source |
|---|---|---|
| Codemods | The `nuxt/4/migration-recipe` recipe runs every Nuxt 4 codemod in sequence, each one deselectable (which `codemod` version: Lookup notes) | ✅[^nuxt-up] |
| Folders | Default `srcDir` is `app/`, `serverDir` is `<rootDir>/server`, `~` points to `app/`; moving is not required (Nuxt should auto-detect the old layout), except with a custom `srcDir`, whose `modules/`, `public/`, `shared/` and `server/` resolve from `rootDir`; `srcDir: '.'` with `dir: { app: 'app' }` forces the v3 layout | ✅[^nuxt-up] |
| Same-key data fetching | All `useAsyncData` / `useFetch` calls with one key share `data`, `error` and `status`; calls with an explicit key must not have conflicting `deep`, `transform`, `pick`, `getCachedData` or `default` options | ✅[^nuxt-up] |
| `getCachedData` | Called on every fetch, including those caused by a watcher or `refreshNuxtData`, with a context giving the cause | ✅[^nuxt-up] |
| Default values | `data` and `error` default to `undefined` (`data` was initialized to `null`, `error` to `null`); update `null` checks to `undefined` | ✅[^nuxt-up] |
| `shallowRef` data | `data` is a `shallowRef`: changing a property inside it triggers no reactivity; opt in per call with `{ deep: true }` | ✅[^nuxt-up] |
| `immediate: false` | You must call `refresh` or `execute`, or data will never be fetched | ✅[^nuxt-up] |
| Testing the next major early | Nuxt 3.12+: `future.compatibilityVersion: 4`, with Nuxt 3 behaviours re-enabled option by option; Nuxt 4.2+: `compatibilityVersion: 5` tests many Nuxt 5 breaking changes | ✅[^nuxt3-up][^nuxt-up] |

## Lookup notes
- **"Latest" is per repository, not per package.** In the `vuejs/pinia` repository the "Latest" label sits on `@pinia/nuxt@1.0.3`, released the same minute as `v4.1.0` ✅[^gh-pinia]; read the tag, not the label. Release bodies in `vuejs/core` send stable releases to `CHANGELOG.md` and pre-releases to the `minor` branch's `CHANGELOG.md` ✅[^gh-core].
- **Outdated Vapor wording.** The 3.6.0-beta.1 notes claimed "feature parity" with stable VDOM features; the later rc.1 notes say Vapor supports a subset (table above) ✅[^cl-minor]. The rc.1 text that delegates events to `document` by default, so an ancestor's `stopPropagation()` stops the handler, was outdated by rc.2 and now describes only listeners marked `.delegate` ✅[^cl-minor].
- **Silent Vapor failures.** A practitioner reports that with 3.6.0-rc.14 and older, Reka UI's `as-child` inside a Vapor component passed no attributes or listeners, so a dialog button had no click listener while the build passed and the console stayed empty (fixed in rc.15); and that a component can work under interop yet break under `createVaporApp()`, where every component must be Vapor ✅[^devto-vapor].
- **Pinia "ESM only" and `require()`.** In the lab, on Node.js 24.22.1, a CommonJS file's `require('pinia')` of pinia 4.1.0 returned the module (`defineStore` was a function); the package is `"type": "module"` with `exports["."]` = `./dist/pinia.js` ✅[^lab]. That is an observation on one Node.js version, not a CJS build: the changelog still says CJS support was dropped ✅[^pinia-cl]. Why Node.js can do this: `js-runtime/require-esm-and-cjs-interop.md`.
- **npm planned to add Pinia's peer on its own.** In the lab, `npm install --dry-run pinia@4.1.0 vue@3.5.47` with npm 11.19.1 in an empty folder listed `@vue/devtools-api` 8.2.1 (with `@vue/devtools-kit` and `@vue/devtools-shared`) among the packages to add ✅[^lab]. The changelog still says to install it manually ✅[^pinia-cl]. Pinia's IIFE build already dropped Vue Devtools in 3.0.0 ✅[^pinia-cl].
- **The 3.5 announcement's samples.** Its "After" props sample declares `message?: string` while destructuring `msg` ✅[^blog35]: declare `msg`. Its Teleport sample writes `target="#container"` ✅[^blog35]; the lab's probe passed the target as `to` (`h(Teleport, { to: '#late', defer: true })`) ✅[^lab].
- **3.5 regressions reported in issues.** A user saw memory grow past 3 GB of heap in 5–10 minutes with 10 socket connections on 3.5.4 and not on 3.4.38; a later commenter saw a development-mode leak again on 3.5.6 ✅[^issue-11901]. A computed with no reactive dependencies recomputed on 3.5.12 but not on 3.5.5 ✅[^issue-12337]. Fixes: the patch table above. Whether 3.5.7's fixes cover the 3.5.6 report is not stated.
- **Nuxt 4 data-layer harms.** A practitioner's example: an `=== null` check on `useAsyncData` data stops matching, so a guest banner no longer shows for logged-out users; deep-mutating `useAsyncData` results is called "the most common silent breakage" of the `shallowRef` change; and a same-key option mismatch gives only a development console warning ✅[^devto-nuxt]. The same author lists more options that must match than the guide does; the table above follows the guide.
- ⚖️ open conflict: **which `codemod` version runs the Nuxt 4 recipe.** The upgrade guide pins `npx codemod@0.18.7 nuxt/4/migration-recipe` because of codemod issue 1710 ✅[^nuxt-up] (Rank 1); the Nuxt 4.0 announcement runs `npx codemod@latest nuxt/4/migration-recipe` ✅[^nuxt-blog] (Rank 1). No Rank 1 source says whether that issue is fixed.
- ⚖️ open conflict: **when Nuxt 3 support ended.** The Nuxt 4.0 announcement promised Nuxt 3 maintenance until the end of January 2026 ✅[^nuxt-blog] (Rank 1); the banner of the Nuxt 3.x upgrade guide says Nuxt 3 reached end of life on 31 July 2026 and gets no bug fixes or security patches ✅[^nuxt3-up] (Rank 1). Both dates are past on 2026-12-16.

## Takeaways
- Keep production on Vue 3.5.x; try the 3.6 RC and Vapor Mode only on an exact `3.6.0-rc.N` pin, in a separate region of the app. [rule-candidate]
- In a TypeScript project, lock the Vue minor in the version range and upgrade minors by hand: type definitions may change between minors and, in 3.5, between patches. [rule-candidate]
- Pass a destructured prop to `watch()` or a composable as a getter, `() => count`. [rule-candidate]
- With Pinia 4, declare `@vue/devtools-api` as a direct dependency, in the range Pinia's peer asks (`^8.2.1` for 4.1.0), instead of relying on the package manager to add the peer. [rule-candidate]
- After moving to Nuxt 4, review every `useAsyncData` / `useFetch` call for `null` checks, deep mutations of `data` and same-key option conflicts. [rule-candidate]
- An app still on Vue 2 gets no security fixes: plan the move to Vue 3 or buy Extended LTS.

## Verification status
- Verified: 101 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, npm 11.19.1, vue 3.5.47 dev build, jsdom 31.3.0; pins in `research/vue/lab-2026-12-16/package.json`). Probes: `src/sfc.mjs` check 1 "watch(destructuredProp)", output `research/vue/lab-2026-12-16/out/sfc.txt`; `src/components.mjs` check 3 "Teleport defer", output `out/components.txt`; `src/ssr.mjs` case 5 "useId", output `out/ssr-dev.txt`; `src/pinia-cjs.cjs` "require(pinia)", output `out/pinia-cjs.txt`; `npm install --dry-run pinia@4.1.0 vue@3.5.47` in an empty folder, output `out/pinia-peer-install.txt`. [^lab]
- `vue/versions-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Releases](https://vuejs.org/about/releases.html) — Vue.js, living. Rank 1. Backs: release cycle, Semantic Versioning edge cases, pre-releases, deprecations, experimental features. [^releases]
- [Vue 2 LTS, EOL & Extended Support](https://v2.vuejs.org/lts/) — Vue.js, living. Rank 1. Backs: Vue 2.7 LTS, EOL date, Extended LTS, future majors. [^v2-lts]
- [Announcing Vue 3.5](https://blog.vuejs.org/posts/vue-3-5) — The Vue Point (Evan You), 2024. Rank 1. Backs: no breaking changes in 3.5, the 3.5 features and their samples. [^blog35]
- [CHANGELOG.md on `main`](https://github.com/vuejs/core/blob/main/CHANGELOG.md) — vuejs/core, living (read at 3.5.47). Rank 1. Backs: 3.5.0 feature list, 3.5 patch fixes and reverts, 3.5.47's date. [^cl-main]
- [CHANGELOG.md on `minor`](https://github.com/vuejs/core/blob/minor/CHANGELOG.md) — vuejs/core, living (read at 3.6.0-rc.19). Rank 1. Backs: 3.6 timeline, Vapor Mode, the rc.2 breaking change, alien-signals refactor. [^cl-minor]
- [Releases · vuejs/core](https://github.com/vuejs/core/releases) — vuejs/core, living; read 2026-12-16 as a saved page and with `gh release list`. Rank 1. Backs: "Latest" and "Pre-release" labels and dates, where release notes live. [^gh-core]
- [Releases · vuejs/router](https://github.com/vuejs/router/releases) — vuejs/router, living; read 2026-12-16 with `gh release list` and `gh release view v5.0.0`. Rank 1. Backs: 5.7.1 of 2026-12-11 labelled "Latest", 5.0.0 of 2026-01-29. [^gh-router]
- [Releases · vuejs/pinia](https://github.com/vuejs/pinia/releases) — vuejs/pinia, living; read 2026-12-16 with `gh release list` and `gh release view v4.0.0`. Rank 1. Backs: 4.1.0 of 2026-10-14, 4.0.0 of 2026-07-14, the "Latest" label on `@pinia/nuxt@1.0.3`. [^gh-pinia]
- [Releases · nuxt/nuxt](https://github.com/nuxt/nuxt/releases) — Nuxt, living; read 2026-12-16 with `gh release list` and `gh release view v4.0.0`. Rank 1. Backs: 4.7.1 of 2026-11-30 labelled "Latest", 5.0.0-alpha.0 of 2026-12-15 labelled "Pre-release", 4.0.0 of 2025-07-15. [^gh-nuxt]
- [Async Components](https://vuejs.org/guide/components/async.html) — Vue.js, living. Rank 1. Backs: lazy hydration, its strategies and individual imports. [^async]
- [Migrating to Vue Router 5](https://router.vuejs.org/guide/migration/v4-to-v5.html) — Vue Router, living. Rank 1. Backs: Router 4 → 5. [^router-mig]
- [Release v4.0.0](https://github.com/vuejs/pinia/releases/tag/v4.0.0) — vuejs/pinia, 2026. Rank 1. Backs: Pinia 4's only technically breaking changes. [^pinia-rel]
- [pinia CHANGELOG.md at v4.1.0](https://github.com/vuejs/pinia/blob/v4.1.0/packages/pinia/CHANGELOG.md) — vuejs/pinia, 2026. Rank 1. Backs: 4.0.0 and 4.1.0 dates and changes, the 3.0.0 IIFE note. [^pinia-cl]
- [pinia package.json at v4.1.0](https://github.com/vuejs/pinia/blob/v4.1.0/packages/pinia/package.json) — vuejs/pinia, 2026. Rank 1. Backs: `"type": "module"`, peer ranges. [^pinia-pkg]
- [Upgrade Guide (4.x)](https://nuxt.com/docs/4.x/getting-started/upgrade) — Nuxt, living. Rank 1. Backs: Nuxt 3 → 4 changes, codemod recipe, testing Nuxt 5. [^nuxt-up]
- [Upgrade Guide (3.x)](https://nuxt.com/docs/3.x/getting-started/upgrade) — Nuxt, living. Rank 1. Backs: `compatibilityVersion: 4`, the Nuxt 3 end-of-life banner. [^nuxt3-up]
- [Announcing Nuxt 4.0](https://nuxt.com/blog/v4) — Nuxt, 2025. Rank 1. Backs: `npx nuxt upgrade --dedupe`, the test step, `codemod@latest`, Nuxt 3 maintenance window. [^nuxt-blog]
- [Memory leak in Vue 3.5 (issue #11901)](https://github.com/vuejs/core/issues/11901) — vuejs/core issue tracker, 2024. Rank 6. Backs: Lookup notes, the memory leak report. [^issue-11901]
- [Computed regression (issue #12337)](https://github.com/vuejs/core/issues/12337) — vuejs/core issue tracker, 2024. Rank 6. Backs: Lookup notes, the computed regression. [^issue-12337]
- [I built a tool that tells you what Vue Vapor mode will break in your app](https://dev.to/godofweb/i-built-a-tool-that-tells-you-what-vue-vapor-mode-will-break-in-your-app-1o77) — DEV Community, 2026. Rank 6. Backs: Lookup notes, silent Vapor failures. [^devto-vapor]
- [Nuxt 4 Migration: The Breaking Changes That Actually Bite](https://dev.to/parsajiravand/nuxt-4-migration-the-breaking-changes-that-actually-bite-6k1) — DEV Community, 2026. Rank 6. Backs: Lookup notes, Nuxt 4 data-layer harms. [^devto-nuxt]

## Related
- `vue/versions-deep-dive.md` — the same ground as a narrative, with every code example.
- `vue/lab-setup.md` — how the lab observations above were produced and how to re-run them.
- `vue/components/built-in-components.md` — `Teleport`, `Suspense` and the other built-ins in depth.
- `vue/components/props-emits-and-v-model.md` — props, including destructured props.
- `versioning/semantic-versioning.md` — what MAJOR.MINOR.PATCH and pre-release versions mean in general.
- `js-runtime/require-esm-and-cjs-interop.md` — how Node.js loads an ES module from `require()`.
- `vite/` — the build tool of the official Vue project scaffold.
