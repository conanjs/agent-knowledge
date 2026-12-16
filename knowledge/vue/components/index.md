---
schema: topic-index/v1
kind: subtopic
topic: vue/components
last-updated: 2026-12-16
---

# Vue components

How a Vue 3.5 component is written and wired with the Composition API and `<script setup>`: what the compiler does with the block and its macros, props, emits, `v-model` and fallthrough attributes, slots and provide/inject, lifecycle hooks and their parent/child order, template refs, composables, async components, and the built-ins `KeepAlive`, `Teleport`, `Suspense`, `Transition` and `TransitionGroup`; behaviours the official pages leave open were run in the Vue lab of 2026-12-16. Not covered here: TypeScript typing (`vue/typescript/`), reactivity internals (`vue/reactivity/`), the template compiler and render functions (`vue/rendering/`), server-side rendering and hydration (`vue/ssr/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [script-setup-and-composition-api.md](script-setup-and-composition-api.md) | concept | What `<script setup>` compiles to, compiler macros and their limits, Reactive Props Destructure (3.5), `watch(destructuredProp)` as a compile error in the lab, explicit `setup()` | verified |
| [props-emits-and-v-model.md](props-emits-and-v-model.md) | reference | Prop options, absent values and Boolean casting, emit rules, `defineModel` with arguments and modifiers, fallthrough attributes, the attrs-hook conflict with a lab observation | verified |
| [slots-and-provide-inject.md](slots-and-provide-inject.md) | concept | Default, named and scoped slots, render scope, provide/inject resolution, defaults, `Symbol` keys, a missing provider in the lab | verified |
| [lifecycle-hooks.md](lifecycle-hooks.md) | concept | Hook registration, parent/child order from the v3.5.47 renderer and the lab, every hook, template refs and `useTemplateRef`, `defineExpose` | verified |
| [composables.md](composables.md) | how-to | Write `useMouse` and `useFetch`: naming, refs in and out, `toValue()`, clean-up, where to call them | verified |
| [built-in-components.md](built-in-components.md) | reference | `KeepAlive` (name inference and the empty `<script setup>` exception), `Teleport` (`defer`), `Suspense`, `Transition`, `TransitionGroup`, `defineAsyncComponent` options | verified |
| [components-deep-dive.md](components-deep-dive.md) | deep-dive | The judged narrative behind the six docs above: mental model, mechanism, worked examples, reference tables and misconceptions; synthesized into them | verified |

## References
- [Components Basics](https://vuejs.org/guide/essentials/component-basics.html) — Vue.js team, living. Backs: subtopic scope (the first page of the guide's components material).

## Related
- `vue/lab-setup.md` — the lab behind the `[^lab]` claims.
- `vue/reactivity/` — refs, watchers and `nextTick()`.
- `vue/typescript/` — typing components.
- `vue/ssr/` — hydration and async components on the server.
