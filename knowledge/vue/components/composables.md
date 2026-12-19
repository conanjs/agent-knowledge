---
schema: knowledge-doc/v1
type: how-to
topic: vue/components
status: verified
applies-to: ["Vue 3.5.47 (toValue() needs 3.3+)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, composables, composition-api, logic-reuse, usemouse, usefetch, tovalue, watcheffect, cleanup, onunmounted]
derived-from: [vue/components/components-deep-dive.md]
ranked-sources: true
---

# Write and use a Vue composable

## Summary
**TL;DR:** A composable is a function, by convention named `use…`, that uses the Composition API to encapsulate and reuse stateful logic ✅[^composables][^glossary]. Keep its state in refs, hook its side effects into the calling component's lifecycle (set up in `onMounted()`, clean up in `onUnmounted()`), return a plain object of refs, and call it synchronously from `<script setup>` or `setup()` ✅[^composables].
**Use this when:** two components share stateful logic (a listener, a fetch, a timer), or one component's `setup()` grows too long to read.
**Not this doc:** state shared between components → `vue/router-and-state/`; hooks and their order → `vue/components/lifecycle-hooks.md`; refs and watchers themselves → `vue/reactivity/`.

## Goal & prerequisites
**End state:** a file `mouse.js` exporting `useMouse()`, used by a component whose template renders `Mouse position is at: 0, 0` before the mouse moves and the live position after ✅[^composables]; a `useFetch(url)` that re-fetches when a ref or getter argument changes ✅[^composables].

**Needs:** Vue 3.3 or later for `toValue()` ✅[^composables]; a component written with `<script setup>` or an explicit `setup()`.

**Terms:**
- **Composable:** a usage pattern, not a separate Vue feature ✅[^glossary]. Analogy: a power tool from a shared toolbox; every worker who takes one gets their own tool, plugged into their own socket. Artifact: each component that calls `useMouse()` gets its own `x` and `y` ✅[^composables].
- **Active component instance:** the component whose `setup()` is running. Vue needs it so that lifecycle hooks can be registered to it and watchers can be linked to it and disposed of on unmount ✅[^composables].

**Composable or component?** The guide recommends composables for reusing pure logic and components for reusing logic plus visual layout; composables avoid the extra component instances that renderless components create ✅[^composables].

## Steps
1. **Create the file and name the function** in camelCase starting with `use` ✅[^composables].
2. **Keep the state inside the function, in refs,** and update it from a handler ✅[^composables]:
   ```js
   // mouse.js
   import { ref, onMounted, onUnmounted } from 'vue'
   export function useMouse() {
     const x = ref(0)
     const y = ref(0)
     function update(event) { x.value = event.pageX; y.value = event.pageY }
     onMounted(() => window.addEventListener('mousemove', update))     // set up after mount
     onUnmounted(() => window.removeEventListener('mousemove', update)) // always clean up
     return { x, y }
   }
   ```
3. **Hook side effects into the owner's lifecycle.** With server-side rendering (SSR), put DOM side effects in post-mount hooks such as `onMounted()`, which run only in the browser; clean side effects up in `onUnmounted()` ✅[^composables].
4. **Return a plain, non-reactive object of refs,** so callers can destructure it and keep reactivity ✅[^composables]. A caller who prefers `mouse.x` wraps the result: `const mouse = reactive(useMouse())` ✅[^composables].
5. **Call it synchronously in `<script setup>` or `setup()`**; in some cases also in lifecycle hooks such as `onMounted()` ✅[^composables]:
   ```vue
   <script setup>
   import { useMouse } from './mouse.js'
   const { x, y } = useMouse()
   </script>
   <template>Mouse position is at: {{ x }}, {{ y }}</template>
   ```
   `<script setup>` is the only place where a composable may be called after an `await`: the compiler restores the active instance after the async operation ✅[^composables].
6. **Extract repeated set-up/clean-up pairs into a smaller composable.** The guide's `useEventListener(target, event, callback)` adds the listener in `onMounted` and removes it in `onUnmounted`, and `useMouse()` is rebuilt on top of it ✅[^composables].
7. **Accept refs and getters as input.** Call `toValue(url)` inside `watchEffect()`, so the dependencies read while normalizing are tracked ✅[^composables]:
   ```js
   // fetch.js
   import { ref, watchEffect, toValue } from 'vue'
   export function useFetch(url) {
     const data = ref(null), error = ref(null)
     const fetchData = () => {
       data.value = null; error.value = null
       fetch(toValue(url)).then((r) => r.json()).then((j) => (data.value = j)).catch((e) => (error.value = e))
     }
     watchEffect(() => { fetchData() })
     return { data, error }
   }
   ```
   `toValue()` returns a ref's value, calls a getter and returns its result, and returns anything else as-is ✅[^composables]. Alternatively, `watch()` the ref or getter explicitly ✅[^composables].

## Verify
| Check | How | Expected |
|---|---|---|
| First render | Mount the component of step 5 | `Mouse position is at: 0, 0` before the mouse moves ✅[^composables] |
| Separate state | Use the component twice | Each instance has its own `x` and `y` ✅[^composables] |
| Re-fetch on change | `const url = ref('/initial-url'); useFetch(url); url.value = '/new-url'` | A second fetch for `/new-url` ✅[^composables] |
| Getter input | ``useFetch(() => `/posts/${props.id}`)``, then change `props.id` | A new fetch ✅[^composables] |
| Static input | `useFetch('/posts/1')` | The effect runs once: no dependency was tracked ✅[^composables] |
| Clean-up | Unmount the component, then move the mouse | No handler runs: `onUnmounted` removed the listener ✅[^composables] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Destructured values never update | The composable returned a `reactive()` object; destructuring it loses the connection ✅[^composables] | Return a plain object of refs (Step 4) |
| Development warning that lifecycle injection APIs can only be used during `setup()` ✅[^src-lifecycle] | The composable ran with no active instance: in a `setTimeout`, an event handler, or after an `await` outside `<script setup>` ✅[^lifecycle-guide][^composables] | Call it synchronously during `setup()` (Step 5) |
| A ref argument changes but nothing re-runs | `toValue(url)` was read outside the `watchEffect` callback, so no dependency was tracked ✅[^composables] | Move the call inside the effect, or `watch()` the input (Step 7) |
| Listeners pile up after navigating away | No clean-up in `onUnmounted()` ✅[^composables] | Add it, or build on a `useEventListener`-style composable (Step 6) |
| DOM code fails on the server | The DOM side effect is outside a post-mount hook ✅[^composables] | Move it into `onMounted()` (Step 3) |
| Two components expected to share state | Each call creates its own state ✅[^composables] | Use the State Management approach instead (`vue/router-and-state/`) |

## Takeaways
- Name composables `use…`, return a plain object of refs, and pair every set-up in `onMounted` with a clean-up in `onUnmounted`. [rule-candidate]
- Accept a plain value, a ref or a getter as input and normalize it with `toValue()` inside a `watchEffect()`.
- Call composables synchronously in `<script setup>` or `setup()`; after an `await` only in `<script setup>`, and in lifecycle hooks only in the cases the guide allows (Step 5). [rule-candidate]
- Prefer a composable to a renderless component when only logic is shared.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/components/components-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Composables](https://vuejs.org/guide/reusability/composables.html) — Vue.js team, living. Rank 1. Backs: definition, `useMouse`, `useEventListener`, `useFetch`, `toValue()`, naming, return values, side effects, usage restrictions, renderless components. [^composables]
- [Glossary](https://vuejs.org/glossary/) — Vue.js team, living. Rank 1. Backs: a composable is a usage pattern. [^glossary]
- [Lifecycle Hooks](https://vuejs.org/guide/essentials/lifecycle.html) — Vue.js team, living. Rank 1. Backs: hooks need the active instance; a delayed registration does not work. [^lifecycle-guide]
- [`packages/runtime-core/src/apiLifecycle.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiLifecycle.ts) — Vue.js team, 2026. Rank 1. Backs: the development warning without an active instance. [^src-lifecycle]

## Related
- `vue/components/lifecycle-hooks.md` — the hooks a composable registers.
- `vue/components/slots-and-provide-inject.md` — renderless components, the slot-based alternative.
- `vue/components/script-setup-and-composition-api.md` — where composables are called.
- `vue/components/components-deep-dive.md` — the whole components story.
- `vue/reactivity/` — `ref`, `watchEffect` and `watch` (sibling subtopic).
- `vue/router-and-state/` — shared state with Pinia (sibling subtopic).
