---
schema: knowledge-doc/v1
type: reference
topic: vue/components
status: verified
applies-to: ["Vue 3.5.47", "@vue/compiler-sfc 3.5.47 (lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, keepalive, teleport, suspense, transition, transitiongroup, async-components, defineasynccomponent, component-name, defer]
derived-from: [vue/components/components-deep-dive.md]
ranked-sources: true
---

# Built-in components and async components

## Summary
**TL;DR:** Vue ships five built-in components that need no registration in templates and are only bundled when used ✅[^builtins-api]: `KeepAlive` caches toggled components, matched by their `name` option ✅[^keep-alive]; `Teleport` renders its content elsewhere in the DOM without changing the component tree ✅[^teleport]; `Suspense` waits for async dependencies and is still experimental ✅[^suspense]; `Transition` and `TransitionGroup` animate one element or a list ✅[^builtins-api]. `defineAsyncComponent()` makes a component that loads only when it is rendered ✅[^async].
**Use this when:** you need an exact prop, default, event or limit of one of these components, or a `KeepAlive include`, a `Teleport` target or a `Suspense` boundary does not behave as expected.
**Not this doc:** lifecycle order outside `KeepAlive` → `vue/components/lifecycle-hooks.md`; lazy hydration of async components → `vue/ssr/`; lazy route components → `vue/router-and-state/`.

## Scope
Vue 3.5.47 as documented on vuejs.org on 2026-12-16 (`Teleport`'s `defer` needs 3.5+). Terms:
- **Built-in component:** usable in any template without registration, and tree-shakeable, meaning included in the build only when used ✅[^builtins-api]. Analogy: the tools fixed to a workshop wall, always within reach, but only the ones you take down go into the van.
- **Async component:** a wrapper around another component that lets it be lazy loaded, usually to split the built `.js` files into smaller chunks ✅[^glossary]. Artifact: `defineAsyncComponent(() => import('./components/MyComponent.vue'))` ✅[^async].
- **Teleport's problem:** an element with `position: fixed` is placed relative to the viewport only when no ancestor has `transform`, `perspective` or `filter` set ✅[^teleport], so a modal inside such an ancestor breaks unless its DOM is moved out.

## Catalog

### `KeepAlive`
| Item | Value | Effect |
|---|---|---|
| Purpose | — | Caches dynamically toggled components wrapped inside it ✅[^builtins-api]; without it, a component switched away from is unmounted and loses its state ✅[^keep-alive] |
| `include`, `exclude` | A comma-delimited string, a RegExp, or an array of either; the RegExp and array forms need `v-bind` ✅[^keep-alive] | Matched against the component's `name` option, so a conditionally cached component must declare a `name` ✅[^keep-alive] |
| Name inference | `<script setup>` SFC, since 3.2.34 | The `name` option is inferred from the filename ✅[^keep-alive]; for the empty-block exception see Lookup notes |
| `max` | `number \| string` ✅[^builtins-api] | Least recently used (LRU) cache: when the count is about to exceed `max`, the least recently accessed instance is destroyed ✅[^keep-alive] |
| Children | — | Only one active component instance as the direct child at a time ✅[^builtins-api] |
| Hooks | `onActivated`, `onDeactivated` | Run instead of `mounted`/`unmounted` when a component is toggled inside it, for the direct child and all descendants ✅[^builtins-api]; `onActivated` is also called on initial mount and `onDeactivated` on unmount ✅[^keep-alive] |

### `Teleport`
| Prop | Values | Effect |
|---|---|---|
| `to` | Required: a CSS selector string or an element ✅[^builtins-api] | The target container; it must already be in the DOM when the `Teleport` mounts ✅[^teleport] |
| `disabled` | Boolean, can change at runtime ✅[^builtins-api] | When `true`, the content stays in its original place ✅[^builtins-api] |
| `defer` | Boolean, 3.5+ ✅[^builtins-api] | Resolves the target only after the other parts of the application have mounted, so the target can be an element Vue renders later in the tree ✅[^teleport] |
| Component tree | — | Only the rendered DOM moves: a component inside stays the logical child of the component containing the `Teleport`, so props, events and injections work as before ✅[^teleport] |
| Several on one target | — | Content is appended in mount order ✅[^teleport] |

### `Suspense`
| Item | Value | Effect |
|---|---|---|
| Status | Experimental | Not guaranteed to reach stable status; its API may change ✅[^suspense] |
| Props | `timeout`, `suspensible` ✅[^builtins-api] | `timeout` (ms): after a revert, switch to the fallback if the new content takes longer; `0` shows the fallback at once ✅[^suspense]. `suspensible` on a nested `Suspense` (3.3+) hands its async dependencies and events to the parent `Suspense` ✅[^suspense] |
| Slots | `#default`, `#fallback` | Each allows only one immediate child node ✅[^suspense] |
| Waits for | Components with an async `setup()` (including `<script setup>` with top-level `await`) and async components ✅[^suspense] | — |
| First render | — | Renders the default slot in memory; shows the fallback while pending; shows the default content once every encountered dependency resolves ✅[^suspense] |
| After resolving | — | Goes back to pending only when the root node of `#default` is replaced; deeper new async dependencies do not trigger it ✅[^suspense] |
| Events | `pending`, `resolve`, `fallback` | On entering pending, when new default content has resolved, and when the fallback is shown ✅[^suspense] |
| Errors | — | No error handling of its own: use `errorCaptured` / `onErrorCaptured()` in the parent of the `Suspense` ✅[^suspense] |
| Nesting with others | `RouterView` > `Transition` > `KeepAlive` > `Suspense` | The order the guide gives for all of them to work together ✅[^suspense] |

### `Transition`
| Prop | Default | Effect |
|---|---|---|
| `name` | — | Prefixes the classes, e.g. `fade-enter-active` instead of `v-enter-active` ✅[^transition] |
| `css` | `true` | Whether to apply CSS transition classes ✅[^builtins-api] |
| `type` | Auto: the type with the longer duration | `'transition'` or `'animation'`: which end event to wait for ✅[^builtins-api] |
| `duration` | Waits for the first `transitionend`/`animationend` on the root element | A number or `{ enter, leave }` in ms ✅[^builtins-api] |
| `mode` | Leave and enter run at the same time | `'out-in'` animates the old element out before inserting the new one; `'in-out'` also exists ✅[^builtins-api][^transition] |
| `appear` | `false` | Apply the transition on the initial render ✅[^builtins-api] |
| `enter-from-class`, `leave-active-class` … | — | Override the conventional class names, e.g. for Animate.css ✅[^builtins-api][^transition] |

| Class | Added | Removed |
|---|---|---|
| `v-enter-from` | Before the element is inserted | One frame after insertion ✅[^transition] |
| `v-enter-active` | Before the element is inserted | When the transition or animation finishes ✅[^transition] |
| `v-enter-to` | One frame after insertion | When the transition or animation finishes ✅[^transition] |
| `v-leave-from` | Immediately when leaving starts | After one frame ✅[^transition] |
| `v-leave-active` | Immediately when leaving starts | When the transition or animation finishes ✅[^transition] |
| `v-leave-to` | One frame after leaving starts | When the transition or animation finishes ✅[^transition] |

| Rule | Detail |
|---|---|
| Triggers | `v-if`, `v-show`, switching `<component :is>`, or a changing `key` ✅[^transition] |
| Content | One element or component; a component must have a single root element ✅[^transition] |
| CSS animations | `*-enter-from` is removed on `animationend`, not right after insertion ✅[^transition] |
| JavaScript hooks | `before-enter`, `enter`, `after-enter`, `enter-cancelled`, `before-leave`, `leave`, `after-leave`, `leave-cancelled` (the last only with `v-show`) ✅[^transition] |
| JavaScript-only | With `:css="false"`, the `done` callbacks of `@enter` and `@leave` are required, or the transition ends at once ✅[^transition] |

### `TransitionGroup`
| Item | Effect |
|---|---|
| Props | The same as `Transition` except `mode`, plus `tag` and `moveClass` ✅[^builtins-api] |
| Wrapper | None by default; `tag` sets one ✅[^builtins-api] |
| Children | Every child must be uniquely keyed for the animations to work ✅[^builtins-api] |
| Moves | A child whose position changed gets a move class and is animated with CSS transforms (the FLIP technique) ✅[^builtins-api] |

### `defineAsyncComponent()`
| Option | Default | Effect |
|---|---|---|
| `loader` | — | A function returning a Promise that resolves with the component definition, or rejects on failure ✅[^async]; the wrapper calls it only when rendered and passes props and slots through ✅[^async] |
| `loadingComponent` | — | Shown while loading, after `delay` ✅[^async] |
| `delay` | 200 ms | Avoids a flicker on fast networks ✅[^async] |
| `errorComponent` | — | Shown when the loader's Promise rejects, or when `timeout` is exceeded ✅[^async] |
| `timeout` | `Infinity` | Time after which the error component is shown ✅[^async] |
| `suspensible` | Suspensible by default (see Lookup notes) | Listed by the API reference ✅[^general-api]; `false` lets the component control its own loading state under a `Suspense` ✅[^suspense] |
| `onError(error, retry, fail, attempts)` | — | Listed by the API reference ✅[^general-api] |

## Lookup notes
- **The empty `<script setup>` exception.** The guide states the filename rule of 3.2.34 for every `<script setup>` SFC ✅[^keep-alive]. Issue #6704 (Rank 6), whose title says that components without a script block, or with an empty one, get no `name`, so `KeepAlive` with `include` does not work for them, records a Vue team member saying the compiler fails to use the filename for an empty `<script setup>` block ✅[^issue-6704]; as saved on 2026-12-16 the issue was open, auto-closed and reopened on Sep 18, 2026 ✅[^issue-6704]. Observation: in the lab, `compileScript` of `@vue/compiler-sfc` 3.5.47 emitted no `__name` for an empty `<script setup>` in `EmptySetup.vue`, and `__name: 'NonEmpty'` for a non-empty one in `NonEmpty.vue` ✅[^lab]. The guide's rule governs; for an empty block, declare the name with `defineOptions` (3.3+) ✅[^script-setup].
- **`include` and route names.** Matching uses the component's `name`, not the route's ✅[^keep-alive]. In issue #7708 (Rank 6), reported on 3.2.41, a component file named `index.vue` did not match its route name, and a Vue team member answered that `KeepAlive` caches by the name taken from the file, unrelated to the route ✅[^issue-7708].
- **`activated` on first mount.** In the lab, Vue 3.5.47 ran `mounted` then `activated` on the first mount of a cached component; toggling it away and back ran `deactivated`, then `activated` ✅[^lab].
- **A `Teleport` target that Vue renders later.** Without `defer`, the target must be mounted before the `Teleport` ✅[^teleport]. In the lab, Vue 3.5.47 rendered a `Teleport` to `#late` placed before `<div id="late">` in the same template: without `defer` it printed `[Vue warn]: Failed to locate Teleport target with selector "#late".` and `Invalid Teleport target on mount: null (object)`, and with `defer` the content arrived in `#late` ✅[^lab]. `defer` helps only when the target renders in the same mount/update tick: a target mounted a second later still makes the `Teleport` report an error ✅[^teleport].
- **Lazy route components and `Suspense`.** Vue Router's lazily loaded route components are not async components and do not trigger `Suspense`; async components below them still can ✅[^suspense].
- **Async component options under `Suspense`.** Async components are suspensible by default: under a `Suspense`, their own loading, error, delay and timeout options are ignored ✅[^suspense].
- **`Suspense` in the API reference.** The built-in components page lists `Suspense`'s props and events without the experimental warning ✅[^builtins-api]; the `Suspense` guide's warning governs ✅[^suspense].
- **Async options without defaults.** The API reference's `AsyncComponentOptions` type lists `delay` and `timeout` as optional with no defaults ✅[^general-api]; the 200 ms and `Infinity` defaults come from the guide ✅[^async].
- **A counter that does not animate.** Without a changing `key`, only the text node is updated and no transition occurs; with `:key`, Vue creates a new element each time ✅[^transition].
- **Worked fade.** `<Transition><p v-if="show">hello</p></Transition>` with `.v-enter-active, .v-leave-active { transition: opacity 0.5s ease; }` and `.v-enter-from, .v-leave-to { opacity: 0; }` is the guide's basic fade ✅[^transition]. Setting `show` to `false` adds `v-leave-from` and `v-leave-active` at once, swaps `v-leave-from` for `v-leave-to` one frame later, and removes the `<p>` when the 0.5 s opacity transition ends ✅[^transition].

## Takeaways
- Give every component that `KeepAlive include`/`exclude` must match an explicit name with `defineOptions({ name })` when its `<script setup>` is empty or the file name is generic (`index.vue`). [rule-candidate]
- Teleport to an element outside the Vue app; use `defer` only for a target rendered in the same tick.
- Treat `Suspense` as experimental, and catch its async errors with `onErrorCaptured()` in its parent.
- Key every `TransitionGroup` child, and key an element whose content change should animate.

## Verification status
- Verified: 90 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; probe `src/components.mjs`, checks 3 "Teleport defer" and 4 "KeepAlive hooks", output `research/vue/lab-2026-12-16/out/components.txt`; probe `src/sfc.mjs`, checks 2 and 3 "inferred `__name`", output `research/vue/lab-2026-12-16/out/sfc.txt`). [^lab]
- `vue/components/components-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Built-in Components](https://vuejs.org/api/built-in-components.html) — Vue.js team, living. Rank 1. Backs: registration and tree-shaking, every prop table, `KeepAlive` children and hooks, `TransitionGroup`. [^builtins-api]
- [KeepAlive](https://vuejs.org/guide/built-ins/keep-alive.html) — Vue.js team, living. Rank 1. Backs: `include`/`exclude` forms, matching by `name`, the 3.2.34 filename rule, `max` as LRU, `onActivated` on mount. [^keep-alive]
- [Teleport](https://vuejs.org/guide/built-ins/teleport.html) — Vue.js team, living. Rank 1. Backs: `position: fixed` problem, target timing, logical hierarchy, several teleports, `defer` and its tick limit. [^teleport]
- [Suspense](https://vuejs.org/guide/built-ins/suspense.html) — Vue.js team, living. Rank 1. Backs: experimental status, dependencies, states, events, errors, nesting order, nested `suspensible`, route components, suspensible async components. [^suspense]
- [Transition](https://vuejs.org/guide/built-ins/transition.html) — Vue.js team, living. Rank 1. Backs: triggers, single child, classes and timing, named transitions, animations, hooks, `:css="false"`, modes, the fade example, `key`. [^transition]
- [Async Components](https://vuejs.org/guide/components/async.html) — Vue.js team, living. Rank 1. Backs: loader, wrapper behaviour, options and defaults. [^async]
- [Global API: General](https://vuejs.org/api/general.html) — Vue.js team, living. Rank 1. Backs: `AsyncComponentOptions` with `suspensible` and `onError`. [^general-api]
- [`<script setup>`](https://vuejs.org/api/sfc-script-setup.html) — Vue.js team, living. Rank 1. Backs: `defineOptions` (3.3+). [^script-setup]
- [Glossary](https://vuejs.org/glossary/) — Vue.js team, living. Rank 1. Backs: async component definition. [^glossary]
- [Issue #6704: components without a script block (or an empty one) don't get `name` set](https://github.com/vuejs/core/issues/6704) — vuejs/core issue tracker, 2022. Rank 6. Backs: Lookup notes, the empty `<script setup>` exception. [^issue-6704]
- [Issue #7708: `keep-alive include` still needs a manual `name` on 3.2.41](https://github.com/vuejs/core/issues/7708) — vuejs/core issue tracker, 2023. Rank 6. Backs: Lookup notes, file name vs route name. [^issue-7708]

## Related
- `vue/components/lifecycle-hooks.md` — `onActivated` among the other hooks.
- `vue/components/script-setup-and-composition-api.md` — `defineOptions` and async `setup()`.
- `vue/components/slots-and-provide-inject.md` — injections through `Teleport`.
- `vue/components/components-deep-dive.md` — the whole components story.
- `vue/ssr/` — lazy hydration of async components and teleports in SSR (sibling subtopic).
- `vue/router-and-state/` — lazily loaded route components (sibling subtopic).
- [`javascript/modules/es-modules.md`](../../javascript/modules/es-modules.md) — dynamic `import()`, the loader behind `defineAsyncComponent`.
- [`javascript/best-practices/browser-component-frameworks.md`](../../javascript/best-practices/browser-component-frameworks.md) — React's `lazy` and `<Suspense>`, for comparison.
