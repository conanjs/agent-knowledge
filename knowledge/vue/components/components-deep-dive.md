---
schema: deep-dive/v1
topic: vue/components
status: verified
applies-to: ["vue 3.5 (vuejs.org docs read 2026-12-16; source at tag v3.5.47)", "vue 3.3+ for defineOptions, 3.4+ for defineModel, 3.5+ for Reactive Props Destructure, useTemplateRef and Teleport defer"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vue/components/script-setup-and-composition-api.md, on: 2026-12-16 }
  - { path: vue/components/props-emits-and-v-model.md, on: 2026-12-16 }
  - { path: vue/components/slots-and-provide-inject.md, on: 2026-12-16 }
  - { path: vue/components/lifecycle-hooks.md, on: 2026-12-16 }
  - { path: vue/components/composables.md, on: 2026-12-16 }
  - { path: vue/components/built-in-components.md, on: 2026-12-16 }
tags: [vue, components, composition-api, script-setup, props, emits, v-model, definemodel, fallthrough-attributes, slots, scoped-slots, provide-inject, lifecycle-hooks, template-refs, usetemplateref, composables, async-components, keepalive, teleport, suspense, transition]
ranked-sources: true
---

# Vue components with the Composition API and `<script setup>`

## Summary

**TL;DR:** A Vue component is an object, and a `.vue` Single-File Component (SFC) is compiled into one; the code in `<script setup>` becomes the body of the component's `setup()` function and runs once for every new instance. A component talks to its parent through props (data down), emitted events (messages up), `v-model` (a prop plus an update event, declared with `defineModel`), slots (content down, with slot props back up) and provide/inject (values for any descendant). Lifecycle hooks and composables need the active component instance, so they are called synchronously during setup. The built-ins `KeepAlive`, `Teleport`, `Suspense` and `Transition` cache, move, wait for and animate components; `Suspense` is still experimental.

**Use this when:** you write or review Vue 3.5 components with `<script setup>`; you need the exact rule for props, events, `v-model`, slots, provide/inject or lifecycle order; or you are choosing between a composable, a renderless component and provide/inject.

**Depth:** what `<script setup>` compiles to; props (one-way flow, defaults, Reactive Props Destructure), events, `defineModel` and its expansion, fallthrough attributes, slots and scoped slots, provide/inject, the Composition API lifecycle hooks and the parent/child order the docs and the v3.5.47 source state, template refs and `defineExpose`, composables, `defineAsyncComponent`, and `KeepAlive`, `Teleport` (with `defer`), `Suspense` and `Transition`, with the misconceptions the official guide warns about. Not covered: TypeScript typing (`vue/typescript/`), reactivity internals (`vue/reactivity/`), the compiler and render functions (`vue/rendering/`), server-side rendering (SSR) and hydration (`vue/ssr/`).

## 1. Mental model

**The problem.** A user interface (UI) needs to be split into pieces that can be maintained and reused on their own. Vue's unit for that is the component.

**The thesis.** A Vue component is an object; a `.vue` file is compiled into such an object and, from outside, is just an ES module that exports it ✅[^glossary]. Each use of a component creates a new, separate instance with its own state ✅[^basics]. `<script setup>` is compile-time syntactic sugar for the Composition API in SFCs, and the recommended syntax when you use both ✅[^script-setup]. Its code is compiled as the content of the component's `setup()` function, so it runs every time an instance is created, unlike a normal `<script>`, which runs once when the component is first imported ✅[^script-setup].

**Analogy.** A component definition is a cookie cutter and each instance is a cookie: the shape is shared, each cookie has its own state. `<script setup>` is the recipe; the compiler turns it into the step "run this for every new cookie", which is `setup()`.

**Scope.** Vue 3.5 with `<script setup>`. The Options API appears only where a rule names it.

## 2. Concept architecture

How data moves between a parent and its child:

| Part | Direction | What it is |
|---|---|---|
| Props | parent → child | Custom attributes registered on a component, declared in `<script setup>` with the `defineProps` macro ✅[^basics] |
| Emitted events | child → parent | A component's own event system; the parent listens with `v-on` or `@`, as it would for a native DOM event ✅[^basics] |
| Fallthrough attributes | parent → child's root | An attribute or `v-on` listener passed to a component but not declared in its props or emits, such as `class`, `style` and `id` ✅[^attrs] |
| Slots | parent content → child | Slots pass rich content (HTML elements and other components), whereas props pass data values ✅[^glossary] |
| Provide / inject | ancestor → any descendant | All descendants of a providing component may inject the value; unlike with props, the provider does not know which component receives it ✅[^glossary] |

Around these sits one reuse pattern, plus `v-model` (§3.4) and template refs (§4.6):

- **Composable:** a usage pattern, not a separate Vue feature: a function, usually named `use…`, used to encapsulate and reuse stateful logic ✅[^glossary].

## 3. How it works

### 3.1 What `<script setup>` compiles to

1. `defineProps` and `defineEmits` are compiler macros: only usable inside `<script setup>`, not imported, and compiled away ✅[^script-setup].
2. The options passed to them are hoisted out of `setup()` into module scope, so they cannot reference local variables declared in setup scope (a compile error), but they can reference imports ✅[^script-setup].

### 3.2 Props

- **Reactive Props Destructure.** In 3.4 and below, a variable destructured from `defineProps` is a constant that never changes; in 3.5 and above the compiler prepends `props.` to every access of it in the same `<script setup>` block ✅[^props].
- **One-way data flow.** Parent updates flow down to the child, not the other way; every parent update refreshes all the child's props, so a child should not mutate a prop, and Vue warns in the console if it does ✅[^props].

### 3.3 Component events

- `$emit` is not accessible inside `<script setup>`; `defineEmits()` returns an equivalent function ✅[^events].
- Component events do not bubble: a parent can only listen to events emitted by a direct child ✅[^events].

### 3.4 `v-model` and `defineModel`

- The value returned by `defineModel()` is a ref: its `.value` is synced with the parent's `v-model` value, and when the child mutates it, the parent's bound value is updated too ✅[^v-model].
- The compiler expands `defineModel` into a prop named `modelValue`, which the local ref is synced with, and an event named `update:modelValue`, emitted when the local ref is mutated ✅[^v-model].
- On the parent side, `v-model="foo"` compiles to `:modelValue="foo"` plus `@update:modelValue="$event => (foo = $event)"` ✅[^v-model].

### 3.5 Fallthrough attributes

- On a component that renders a single root element, fallthrough attributes are added to that root element automatically ✅[^attrs].
- Components with several root nodes get no automatic fallthrough, and Vue issues a runtime warning if `$attrs` is not bound explicitly ✅[^attrs].

### 3.6 Slots

- A scoped slot is a slot that receives props; in Vue 3 all slots behave like scoped slots, and those props can be used only within the region of the parent template that defines the slot's content, hence "scoped" ✅[^glossary].

### 3.7 Provide / inject

- If several ancestors provide the same key, `inject` resolves to the closest one; a provided ref is injected as-is, not unwrapped, so the injector keeps its reactive connection to the provider ✅[^provide-inject].
- If no ancestor provides the key and no default is given, `inject()` returns `undefined` ✅[^di-api]; the guide adds that there will be a runtime warning ✅[^provide-inject].

### 3.8 Lifecycle hooks and their order

- Vue associates a hook such as `onMounted` with the current active component instance, so hooks must be registered synchronously during setup; the call need not sit lexically inside `setup()`, as long as the call stack is synchronous and starts there ✅[^lifecycle-guide].
- In the source at v3.5.47, the first run of `componentUpdateFn` calls the component's `beforeMount` hooks directly (`invokeArrayFns(bm)`), before it renders the subtree (`renderComponentRoot(instance)`) ✅[^renderer]; further down that branch, the `mounted` hooks are not called directly but queued as a post-render effect (`queuePostRenderEffect(m, parentSuspense)`) ✅[^renderer].
- `onMounted` callbacks run after the component is mounted, and a component counts as mounted once all its synchronous child components are mounted (not async components or components inside `<Suspense>` trees) and its own DOM tree is inserted into the parent container ✅[^lifecycle-api].
- A parent component's `updated` hook is called after those of its child components ✅[^lifecycle-api].
- A component counts as unmounted once all its child components are unmounted and its reactive effects (the render effect, and the computed properties and watchers created during `setup()`) are stopped ✅[^lifecycle-api].

### 3.9 Built-in components

- **`KeepAlive`** matches `include` / `exclude` against the component's `name` option, so a component that must be conditionally cached must declare a `name` option ✅[^keep-alive].
- **`Teleport`** alters only the rendered DOM: a component inside it stays a logical child of the component that contains the `Teleport`, so props and events work as before ✅[^teleport]. In 3.5 and above, `defer` delays resolving the target until the other parts of the application have mounted, so the target can be an element Vue renders later in the tree ✅[^teleport].
- **`Suspense`** renders its default slot in memory on the first render, shows the fallback while async dependencies are pending, and shows the default content once all encountered dependencies resolve ✅[^suspense]. Async components are suspensible by default: under a `Suspense`, their own loading, error, delay and timeout options are ignored ✅[^suspense].

## 4. Worked examples

### 4.1 Slot fallback content

`<SubmitButton>` holds `<slot>Submit</slot>` inside its `<button type="submit">`. `<SubmitButton />` renders `<button type="submit">Submit</button>`; `<SubmitButton>Save</SubmitButton>` renders `<button type="submit">Save</button>` ✅[^slots].

### 4.2 Scoped slot

Child: `<slot text="hello" :count="1" />`. Parent: `<ChildComponent v-slot="receivedProps">{{ receivedProps.text }} {{ receivedProps.count }}</ChildComponent>` ✅[^slots].

### 4.3 Named `v-model`

Parent: `<MyComponent v-model:title="bookTitle" />`. Child: `const title = defineModel('title')`, bound with `<input type="text" v-model="title" />`; prop options go after the name, as in `defineModel('title', { required: true })` ✅[^v-model].

### 4.4 The `useMouse` composable

`useMouse()` holds two refs, `x` and `y`, adds a `mousemove` listener on `window` in `onMounted`, removes it in `onUnmounted` and returns `{ x, y }`; a component calls `const { x, y } = useMouse()` and its template `Mouse position is at: {{ x }}, {{ y }}` renders `Mouse position is at: 0, 0` before the mouse moves ✅[^composables].

### 4.5 A composable that takes a ref or a getter

`useFetch(url)` calls `fetch(toValue(url))` inside `watchEffect()`: with a plain string the effect runs once, and with a ref or getter it re-runs whenever a tracked dependency changes ✅[^composables].

### 4.6 Template ref with `useTemplateRef` (3.5)

`const input = useTemplateRef('my-input')` pairs with `<input ref="my-input" />`, and `onMounted(() => { input.value.focus() })` focuses the input ✅[^template-refs].

### 4.7 Async component with loading and error states

```js
const AsyncComp = defineAsyncComponent({
  loader: () => import('./Foo.vue'),
  loadingComponent: LoadingComponent,
  delay: 200,          // default 200ms
  errorComponent: ErrorComponent,
  timeout: 3000        // default Infinity
})
```

The loading component is shown after the default 200 ms delay, so that on fast networks an instant loading state does not flicker ✅[^async].

### 4.8 A fade transition

`<button @click="show = !show">Toggle</button>` and `<Transition><p v-if="show">hello</p></Transition>`, with `.v-enter-active, .v-leave-active { transition: opacity 0.5s ease; }` and `.v-enter-from, .v-leave-to { opacity: 0; }`, is the guide's most basic fade ✅[^transition].

## 5. Reference & invariants

### 5.1 `<script setup>` macros

| Macro | Rule |
|---|---|
| `defineProps` / `defineEmits` | Use either a runtime declaration or a type declaration, never both: both at once is a compile error ✅[^script-setup] |
| `defineExpose` | Must be called before any `await`; what is exposed after the `await` is not accessible ✅[^template-refs] |

### 5.2 Props and provide / inject

- Object or array prop defaults must be returned from a factory function, which receives the raw props ✅[^props].
- When using reactive provide/inject values, keep mutations of the state inside the provider whenever possible ✅[^provide-inject].

### 5.3 Lifecycle hooks and composables

- All Composition API lifecycle hooks must be called synchronously during the component's `setup()` phase ✅[^lifecycle-api].
- Do not mutate component state in the `updated` hook: it will likely lead to an infinite update loop ✅[^lifecycle-api].
- Composables should only be called in `<script setup>` or `setup()`, synchronously; in some cases also in lifecycle hooks such as `onMounted()` ✅[^composables].
- Composables should always return a plain, non-reactive object of refs, so it can be destructured while keeping reactivity ✅[^composables].

### 5.4 Built-in component props and limits

| Component | Props | Limit |
|---|---|---|
| `Transition` | `name`, `css` (default `true`), `type`, `duration`, `mode` and `appear` (default `false`) ✅[^builtins-api] | Only a single element or component as slot content; a component child must have one root element ✅[^transition] |
| `KeepAlive` | `include`, `exclude` (a string, a RegExp or an array of them), `max` ✅[^builtins-api] | — |
| `Teleport` | `to` (required: a selector or an element), `disabled`, `defer` (3.5+) ✅[^builtins-api] | The target must already be in the DOM when the `Teleport` mounts (§6.5) |
| `Suspense` | `timeout`, `suspensible`; events `resolve`, `pending`, `fallback` ✅[^builtins-api] | — |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 "Destructured props stay reactive"

**The belief:** a variable destructured from the props object stays reactive. **What holds:** the `setup()` API page says destructured variables lose reactivity, and recommends `props.xxx` access, or `toRefs()` / `toRef()` when you must destructure or pass a prop on ✅[^setup-api]. Only in 3.5+ `<script setup>` does the compiler keep a variable destructured from `defineProps` reactive (§3.2). **Harm:** in 3.4 and below, such a variable is a constant that never changes (§3.2). **Instead:** in 3.5+ `<script setup>`, destructure from `defineProps`; in an explicit `setup()`, use `props.xxx` or `toRefs()`.

### 6.2 "`watch(foo)` watches a destructured prop"

**What holds:** `watch(foo, …)` is equivalent to `watch(props.foo, …)`, which passes a value instead of a reactive source, so it does not work as expected, and the compiler warns ✅[^props]. **Instead:** wrap it in a getter, `watch(() => foo, …)`.

### 6.3 "`attrs` is reactive"

**The belief:** a watcher on `useAttrs()` sees new fallthrough attributes. **What holds:** the `attrs` object always reflects the latest fallthrough attributes but is not reactive (for performance), so watchers cannot observe its changes; if you need reactivity, use a prop ✅[^attrs]. **Harm:** a watcher on `attrs` does not run when they change. Which hook to use for side effects is an open conflict:

⚖️ open conflict: the Fallthrough Attributes guide (Rank 1) says `onUpdated()` can run side effects with the latest attrs on each update ✅[^attrs]; the `setup()` API page (Rank 1) says side effects based on changes to attrs or slots should go in an `onBeforeUpdate` hook ✅[^setup-api]. No saved Rank 1 page settles it.

### 6.4 "A `defineModel` default also sets the parent's value"

**What holds:** if the parent provides no value, a default on `defineModel` can desynchronize the two: in the guide's example the parent's ref is `undefined` while the child's model is `1` ✅[^v-model]. **Harm:** parent and child hold different values for one binding.

### 6.5 "Any element Vue renders can be a `Teleport` target"

**What holds:** the target must already be in the DOM when the `Teleport` mounts, ideally an element outside the whole Vue application; a target rendered by Vue must be mounted before the `Teleport` ✅[^teleport]. `defer` (3.5+) helps only when the target is rendered in the same mount/update tick: if it mounts a second later, the `Teleport` still reports an error ✅[^teleport]. **Harm:** the `Teleport` reports an error. **Instead:** target an element outside the app, or use `defer` with a target rendered in the same tick.

### 6.6 "`KeepAlive include` matches the route name"

**What holds:** matching uses the component's `name` option (§3.9). In issue #7708, reported on 3.2.41, a component file named `index.vue` did not match its route's name, and a Vue team member answered that `KeepAlive` caches by the name taken from the file, unrelated to the route ✅[^issue-7708]. **Harm:** `include` / `exclude` does not match the component. **Instead:** declare the `name` explicitly (in `<script setup>`, with `defineOptions`, 3.3+).

### 6.7 "Vue Router's lazy routes trigger `Suspense`"

**What holds:** route components lazy-loaded with dynamic imports are distinct from async components and currently do not trigger `<Suspense>`; async components below them still can ✅[^suspense]. **Harm:** a `Suspense` does not wait for the route component itself.

### 6.8 "`Suspense` is a stable API that handles errors"

**What holds:** `Suspense` is an experimental feature, not guaranteed to reach stable status, and its API may change ✅[^suspense]. It does not handle errors itself; async errors are caught with `errorCaptured` / `onErrorCaptured()` in the parent of the `Suspense` ✅[^suspense]. The built-in components API page lists `Suspense`'s props and events without this warning ✅[^builtins-api]; the `Suspense` guide's warning governs.

### 6.9 "`onActivated` runs only when a cached component comes back"

**What holds:** `onActivated` is also called on mount, and `onDeactivated` on unmount; both also run for descendant components in the cached tree, not only its root ✅[^keep-alive].

### 6.10 Renderless components versus composables

Composables do not create the extra component instances that renderless components do, which across a whole application can become a noticeable performance overhead; the guide recommends composables for pure logic and components for logic plus visual layout ✅[^composables].

### 6.11 Mutating object props

A child cannot rebind an object or array prop, but it can mutate its nested properties, because preventing that would be unreasonably expensive for Vue; the guide's best practice is to avoid it unless parent and child are tightly coupled by design, and usually to emit an event so the parent mutates ✅[^props].

### 6.12 Conflicts between sources

- ⚖️ open conflict: the Provide / Inject guide (Rank 1) says that, when not using `<script setup>`, `inject()` "should only be called" synchronously inside `setup()` ✅[^provide-inject]; the Dependency Injection API page (Rank 1) says `inject()` "must be called" synchronously during `setup()` ✅[^di-api]. No saved Rank 1 page settles the modal verb.
- **`name` and `inheritAttrs` in `<script setup>`.** The 2020 `<script setup>` RFC (Rank 1) says `name`, `inheritAttrs` and plugin options need a separate normal `<script>` block ✅[^rfc-script-setup]. That holds before 3.3: the current `<script setup>` page says `defineOptions` replaces that block in 3.3+ ✅[^script-setup].
- **`withDefaults`.** The RFC (Rank 1) introduces `withDefaults` for type-only `defineProps`, with no version limit ✅[^rfc-script-setup]; the current `<script setup>` page says it is needed in 3.4 and below, while 3.5+ can declare defaults with Reactive Props Destructure ✅[^script-setup]. The current page governs for 3.5.

## References

- [Components Basics](https://vuejs.org/guide/essentials/component-basics.html) — Vue.js team, living. Rank 1. Backs: §1, §2. [^basics]
- [`<script setup>`](https://vuejs.org/api/sfc-script-setup.html) — Vue.js team, living. Rank 1. Backs: §1, §3.1, §5.1, §6.12. [^script-setup]
- [Built-in Components](https://vuejs.org/api/built-in-components.html) — Vue.js team, living. Rank 1. Backs: §5.4, §6.8. [^builtins-api]
- [Composition API: Lifecycle Hooks](https://vuejs.org/api/composition-api-lifecycle.html) — Vue.js team, living. Rank 1. Backs: §3.8, §5.3. [^lifecycle-api]
- [Lifecycle Hooks](https://vuejs.org/guide/essentials/lifecycle.html) — Vue.js team, living. Rank 1. Backs: §3.8. [^lifecycle-guide]
- [Glossary](https://vuejs.org/glossary/) — Vue.js team, living. Rank 1. Backs: §1, §2, §3.6. [^glossary]
- [RFC 0040: `<script setup>`](https://github.com/vuejs/rfcs/blob/2c62d12d0b8dc53018ed6ab6fbc5aea336d8eea6/active-rfcs/0040-script-setup.md) — Vue.js team, 2020. Rank 1. Backs: §6.12. [^rfc-script-setup]
- [Props](https://vuejs.org/guide/components/props.html) — Vue.js team, living. Rank 1. Backs: §3.2, §5.2, §6.2, §6.11. [^props]
- [Component Events](https://vuejs.org/guide/components/events.html) — Vue.js team, living. Rank 1. Backs: §3.3. [^events]
- [Component v-model](https://vuejs.org/guide/components/v-model.html) — Vue.js team, living. Rank 1. Backs: §3.4, §4.3, §6.4. [^v-model]
- [Provide / Inject](https://vuejs.org/guide/components/provide-inject.html) — Vue.js team, living. Rank 1. Backs: §3.7, §5.2, §6.12. [^provide-inject]
- [Composition API: Dependency Injection](https://vuejs.org/api/composition-api-dependency-injection.html) — Vue.js team, living. Rank 1. Backs: §3.7, §6.12. [^di-api]
- [`packages/runtime-core/src/renderer.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) — Vue.js team, 2026. Rank 1. Backs: §3.8. [^renderer]
- [Slots](https://vuejs.org/guide/components/slots.html) — Vue.js team, living. Rank 1. Backs: §4.1, §4.2. [^slots]
- [Composables](https://vuejs.org/guide/reusability/composables.html) — Vue.js team, living. Rank 1. Backs: §4.4, §4.5, §5.3, §6.10. [^composables]
- [Template Refs](https://vuejs.org/guide/essentials/template-refs.html) — Vue.js team, living. Rank 1. Backs: §4.6, §5.1. [^template-refs]
- [Async Components](https://vuejs.org/guide/components/async.html) — Vue.js team, living. Rank 1. Backs: §4.7. [^async]
- [Transition](https://vuejs.org/guide/built-ins/transition.html) — Vue.js team, living. Rank 1. Backs: §4.8, §5.4. [^transition]
- [Fallthrough Attributes](https://vuejs.org/guide/components/attrs.html) — Vue.js team, living. Rank 1. Backs: §2, §3.5, §6.3. [^attrs]
- [KeepAlive](https://vuejs.org/guide/built-ins/keep-alive.html) — Vue.js team, living. Rank 1. Backs: §3.9, §6.9. [^keep-alive]
- [Teleport](https://vuejs.org/guide/built-ins/teleport.html) — Vue.js team, living. Rank 1. Backs: §3.9, §6.5. [^teleport]
- [Suspense](https://vuejs.org/guide/built-ins/suspense.html) — Vue.js team, living. Rank 1. Backs: §3.9, §6.7, §6.8. [^suspense]
- [Composition API: setup()](https://vuejs.org/api/composition-api-setup.html) — Vue.js team, living. Rank 1. Backs: §6.1, §6.3. [^setup-api]
- [Issue #7708: `keep-alive include` still needs a manual `name` on 3.2.41](https://github.com/vuejs/core/issues/7708) — vuejs/core issue tracker, 2023. Rank 6. Backs: §6.6. [^issue-7708]

## Related

- `vue/reactivity/` — refs, reactive proxies, watchers and `nextTick` (sibling run of 2026-12-16).
- `vue/typescript/` — typing props, emits, `defineModel`, slots, template refs and `InjectionKey` (sibling run).
- `vue/rendering/` — the template compiler, render functions and Vapor mode (sibling run).
- `vue/ssr/` — hydration, lazy hydration of async components, `onServerPrefetch` (sibling run).
- [`javascript/browser/web-components.md`](../../javascript/browser/web-components.md) — native custom elements, shadow DOM and `<slot>`.
- [`javascript/modules/es-modules.md`](../../javascript/modules/es-modules.md) — dynamic `import()`, the loader behind `defineAsyncComponent`.
- [`javascript/misc/proxy-eval-currying-and-reference-type.md`](../../javascript/misc/proxy-eval-currying-and-reference-type.md) — `Proxy`, the base of Vue's reactive objects.
- [`javascript/best-practices/browser-component-frameworks.md`](../../javascript/best-practices/browser-component-frameworks.md) — React's `lazy` and `<Suspense>`, for comparison.
