---
schema: knowledge-doc/v1
type: concept
topic: vue/components
status: verified
applies-to: ["Vue 3.5.47", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, slots, named-slots, scoped-slots, renderless-components, provide, inject, injection-key, symbol-keys, dependency-injection]
derived-from: [vue/components/components-deep-dive.md]
ranked-sources: true
---

# Slots and provide/inject

## Summary
**TL;DR:** Slots let a parent pass template content (HTML elements and other components) into a child, where props pass data values ✅[^glossary]; a scoped slot also lets the child hand data back to that content as slot props ✅[^slots]. Provide/inject lets an ancestor make a value available to every descendant, without the provider knowing which component receives it ✅[^glossary]; `inject()` resolves the closest provider, and a provided ref arrives as-is, so the reactive connection survives ✅[^provide-inject].
**Use this when:** a component must render content its parent decides (layouts, lists, buttons), a child must expose data to that content, or a value must reach a deep descendant without passing a prop through every level.
**Not this doc:** props and events → `vue/components/props-emits-and-v-model.md`; reusing logic without a component → `vue/components/composables.md`; typing injection keys (`InjectionKey`) → `vue/typescript/`.

## Problem
Props carry values, not markup, so a `Card` or `Layout` component cannot take "whatever the page puts here" through a prop ✅[^glossary]. And a value that a deep descendant needs (a theme, a user) would otherwise be passed as a prop through every component in between; with provide/inject, all descendants of the providing component can grab the value directly ✅[^glossary]. Both mechanisms have scope rules that surprise: slot content cannot see the child's data ✅[^slots], and a missing provider, with no default given, yields `undefined` plus a warning, not an error ✅[^di-api][^provide-inject].

## Mental model
**Analogy:** a slot is a picture frame. The child component is the frame with a hole of a given shape; the parent paints the picture that goes in it. A scoped slot is a frame that also hands the painter its measurements, so the picture can fit. Provide/inject is a building's notice board on each floor: a component reads the nearest board above it, and a lower board with the same heading hides the one higher up.

**Artifact:**
```vue
<!-- FancyButton.vue: the frame -->
<button class="fancy-btn"><slot /></button>

<!-- parent: the picture -->
<FancyButton>Click me!</FancyButton>
<!-- renders: <button class="fancy-btn">Click me!</button> -->
```
The `<slot>` element is the slot outlet: it marks where the parent's content is rendered ✅[^slots].

## How it works
Three actors take part:
- **The parent template** — its job: write the slot content, via `v-slot` (`#name`), and read slot props.
- **The child component** — its job: decide where content goes and what data it exposes, via `<slot>` outlets with attributes.
- **The ancestor chain** — its job: hold provided values, via `provide(key, value)` and `app.provide()`, searched by `inject(key)`.

**Slots**
1. **Render scope.** Slot content is compiled in the parent's scope: expressions in the parent template see only the parent's state ✅[^slots]. A `<style scoped>` block of the child does not apply to slotted content; style it from the parent or with `:deep()` in the child ✅[^slots].
2. **Names.** A `<slot>` without `name` is the slot named `default` ✅[^slots]. Content for a named slot is passed with `<template v-slot:header>`, shorthand `<template #header>` ✅[^slots]; top-level nodes outside any `<template>` go to the default slot ✅[^slots]. A slot name can be dynamic: `<template #[dynamicSlotName]>` ✅[^slots].
3. **Fallback content.** Content between `<slot>` tags renders only when the parent passes nothing ✅[^slots].
4. **Scoped slots.** The child passes attributes on the outlet, like props on a component, and the parent receives them as the value of `v-slot` ✅[^slots]. The guide models it as the parent passing a function that the child calls with the props, which is close to how scoped slots are compiled ✅[^slots]. In Vue 3 all slots behave like scoped slots; the props are usable only inside the region of the parent template that defines that slot's content, hence "scoped" ✅[^glossary].
5. **Conditional slots.** `$slots.<name>` combined with `v-if` renders a wrapper only when the parent provided that slot ✅[^slots].

**Provide / inject**
6. **Provide.** `provide(key, value)` takes an injection key, a string or a `Symbol`, and a value of any type, including refs; one component may provide several keys ✅[^provide-inject]. Providing a reactive value gives descendants a reactive connection to the provider ✅[^provide-inject]. `app.provide()` makes a value available to every component in the app, which suits plugins ✅[^provide-inject].
7. **Inject.** `inject(key)` walks up the parent chain; when several ancestors provide the key, the closest one shadows the others ✅[^di-api]. A provided ref is injected as-is, not unwrapped ✅[^provide-inject].
8. **Defaults.** `inject(key, defaultValue)` returns the default when no provider is found; with `true` as the third argument a function default is treated as a factory, `inject('key', () => new ExpensiveClass(), true)` ✅[^di-api][^provide-inject]. With no match and no default, `inject()` returns `undefined` ✅[^di-api] and Vue gives a runtime warning ✅[^provide-inject].
9. **When to call.** `provide()` and `inject()` must be called synchronously during `setup()`, like lifecycle hooks, says the API reference ✅[^di-api]; the guide's wording for `inject()` differs (see Edge cases). `hasInjectionContext()` (3.3+) returns `true` when `inject()` can be called without the wrong-place warning, for libraries ✅[^di-api].

## Worked example
One page, three slot uses and one injection, with the outputs the guide and the lab show:

| Step | Code | Result |
|---|---|---|
| Fallback | Child `SubmitButton`: `<button type="submit"><slot>Submit</slot></button>`; parent `<SubmitButton />` | `<button type="submit">Submit</button>` ✅[^slots] |
| Content given | Parent `<SubmitButton>Save</SubmitButton>` | `<button type="submit">Save</button>` ✅[^slots] |
| Scoped slot | Child `<slot text="hello" :count="1" />`; parent `<ChildComponent v-slot="{ text, count }">{{ text }} {{ count }}</ChildComponent>` | The child calls the slot with `{ text: 'hello', count: 1 }`, so the content renders `hello 1` ✅[^slots] |
| Named scoped slot | Child `<slot name="header" message="hello" />`; parent `<template #header="headerProps">` | `headerProps` is `{ message: 'hello' }`: `name` is reserved and not passed ✅[^slots] |
| Provide a ref | Ancestor: `const count = ref(0); provide('key', count)` | Descendants that inject `'key'` get the same ref and stay connected ✅[^provide-inject] |
| No provider | A root component calls `inject('missing-key')` | In the lab, Vue 3.5.47 returned `undefined` and printed `[Vue warn]: injection "missing-key" not found.` ✅[^lab] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Default scoped slot mixed with named slots, `v-slot` on the component tag | Compilation error; use an explicit `<template #default>` ✅[^slots] | Avoids ambiguity about the default slot's prop scope ✅[^slots] |
| Child's `<style scoped>` targets slotted markup | Does not apply ✅[^slots] | Slot content belongs to the parent's render scope ✅[^slots] |
| Injected ref used in the template or script | It is a ref, not its value ✅[^provide-inject] | Not unwrapped on purpose, to keep reactivity ✅[^provide-inject] |
| A descendant needs to change provided state | The guide recommends keeping mutations inside the provider and providing a mutation function alongside the state; `readonly()` around the value stops injectors from mutating it ✅[^provide-inject] | Keeps state and its mutations in one component ✅[^provide-inject] |
| String keys in a large app or a component library | Collisions are possible; use `Symbol` keys, exported from a dedicated file ✅[^provide-inject] | Two providers can pick the same string |
| A component inside `<Teleport>` injects a value | Injections from the logical parent still work ✅[^teleport] | `Teleport` moves only the DOM ✅[^teleport] |
| Calling `inject()` outside `<script setup>` | ⚖️ open conflict: the Provide / Inject guide (Rank 1) says `inject()` "should only be called" synchronously inside `setup()` ✅[^provide-inject]; the Dependency Injection API page (Rank 1) says `inject()` "must be called" synchronously during `setup()` ✅[^di-api]. No saved Rank 1 page settles the modal verb; both agree on synchronous use inside `setup()` | — |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Props | The receiver is explicit: unlike with provide/inject, the parent names the component that gets the value ✅[^glossary] | Every level in between must pass the value on |
| Provide / inject | Any descendant can read the value; the provider need not know who reads it ✅[^glossary] | Harder to see where a value comes from; key collisions with strings ✅[^provide-inject] |
| Renderless component (logic only, all output through scoped slots) ✅[^slots] | Combines logic and the consumer's own markup | Extra component instances; the guide says composables do most of this more efficiently ✅[^slots][^composables] |

## Takeaways
- Use a slot when the parent decides the markup, and a prop when it only passes data.
- Use `Symbol` injection keys, exported from one file, in any shared component or large app. [rule-candidate]
- Provide state together with the functions that change it; wrap the state in `readonly()` when injectors must not mutate it. [rule-candidate]
- Give `inject()` a default (or use `hasInjectionContext()` in a library) wherever a provider can be missing.

## Verification status
- Verified: 54 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; probe `src/components.mjs`, check 2 "inject() with no provider", output `research/vue/lab-2026-12-16/out/components.txt`). [^lab]
- `vue/components/components-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Slots](https://vuejs.org/guide/components/slots.html) — Vue.js team, living. Rank 1. Backs: outlet, render scope, names, fallback, scoped and named scoped slots, conditional and dynamic slots, renderless components. [^slots]
- [Provide / Inject](https://vuejs.org/guide/components/provide-inject.html) — Vue.js team, living. Rank 1. Backs: keys, values, refs as-is, app-level provide, defaults, runtime warning, mutations, `readonly()`, `Symbol` keys, "should only be called". [^provide-inject]
- [Composition API: Dependency Injection](https://vuejs.org/api/composition-api-dependency-injection.html) — Vue.js team, living. Rank 1. Backs: closest provider shadows, `undefined` with no default, factory defaults, "must be called", `hasInjectionContext()`. [^di-api]
- [Glossary](https://vuejs.org/glossary/) — Vue.js team, living. Rank 1. Backs: slots vs props, scoped slots, provide/inject. [^glossary]
- [Teleport](https://vuejs.org/guide/built-ins/teleport.html) — Vue.js team, living. Rank 1. Backs: injections through `Teleport`. [^teleport]
- [Composables](https://vuejs.org/guide/reusability/composables.html) — Vue.js team, living. Rank 1. Backs: composables vs renderless components. [^composables]

## Related
- `vue/components/props-emits-and-v-model.md` — data down and events up.
- `vue/components/composables.md` — logic reuse without slots.
- `vue/components/built-in-components.md` — `Teleport` and the logical hierarchy.
- `vue/components/components-deep-dive.md` — the whole components story.
- `vue/typescript/` — `InjectionKey` and typed slots (sibling subtopic).
- [`javascript/browser/web-components.md`](../../javascript/browser/web-components.md) — the native `<slot>` of shadow DOM, for comparison.
