---
schema: knowledge-doc/v1
type: reference
topic: vue/components
status: verified
applies-to: ["Vue 3.5.47", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, props, prop-validation, boolean-casting, emits, defineemits, v-model, definemodel, v-model-modifiers, fallthrough-attributes, inheritattrs, useattrs]
derived-from: [vue/components/components-deep-dive.md]
ranked-sources: true
---

# Props, emits, `v-model` and fallthrough attributes

## Summary
**TL;DR:** Props carry data from parent to child and form a one-way-down binding ✅[^props]; emitted events carry messages from child to direct parent and do not bubble ✅[^events]. `defineModel()` (3.4+) joins the two into `v-model`: the compiler expands it into a `modelValue` prop and an `update:modelValue` event ✅[^v-model]. Attributes and listeners a component does not declare as props or emits "fall through" to its single root element ✅[^attrs].
**Use this when:** you declare or validate a prop, need the exact absent-value and Boolean-casting rules, declare or validate an event, implement `v-model` with arguments or modifiers, or decide where undeclared attributes end up.
**Not this doc:** how `<script setup>` compiles these macros and Reactive Props Destructure → `vue/components/script-setup-and-composition-api.md`; typing props and emits → `vue/typescript/`.

## Scope
Vue 3.5.47 with `<script setup>`, as documented on vuejs.org on 2026-12-16; the Options API appears only where a row names it. Terms used in the tables:
- **Prop:** a custom attribute registered on a component, declared with the `defineProps` macro ✅[^basics]. Analogy: the labelled input sockets on a device; the parent plugs values in. Artifact: `defineProps({ title: String })`.
- **Fallthrough attribute:** an attribute or `v-on` listener passed to a component but not declared in its props or emits, such as `class`, `style` and `id` ✅[^attrs]. Analogy: mail addressed to a building rather than to a flat, which the porter puts in the main entrance. Artifact: `<MyButton class="large" />` where `MyButton` declares no `class` prop.
- **`v-model` on a component:** a prop plus an update event that keep a parent value and a child value in sync ✅[^v-model].

## Catalog

### Prop declaration options
| Option | Values | Effect |
|---|---|---|
| Declaration | Array of names or object; `defineProps()` takes the same argument as the `props` option ✅[^props] | Tells Vue which passed values are props and which are fallthrough attributes ✅[^props] |
| `type` | A native constructor (`String`, `Number`, `Boolean`, `Array`, `Object`, `Date`, `Function`, `Symbol`, `Error`), or a custom class checked with `instanceof` ✅[^props] | Runtime type check |
| `type: null` | Plain `null`, not in an array | Allows any type ✅[^props] |
| `type: [String, null]` + `required: true` | — | A required but nullable string ✅[^props] |
| `required` | `true` / absent | Props are optional unless `required: true` ✅[^props] |
| `default` | A value; for objects and arrays a factory function that receives the raw props ✅[^props] | Used whenever the resolved value is `undefined`, whether the prop is absent or `undefined` is passed explicitly ✅[^props] |
| `default` on a `Function` prop | A function | The function itself is the default value, not a factory ✅[^props] |
| `validator(value, props)` | Returns a Boolean | The full props arrive as the second argument in 3.4+ ✅[^props] |
| Type-based declaration | `defineProps<{ msg: string }>()` | Compiled to `{ msg: { type: String, required: true } }` ✅[^props] |

### Absent props and Boolean casting
| Declaration | Usage | Value the child sees |
|---|---|---|
| Optional, not Boolean | omitted | `undefined` ✅[^props] |
| `Boolean` | omitted | `false` ✅[^props] |
| `Boolean` with `default: undefined` | omitted | Behaves as a non-Boolean prop ✅[^props] |
| `disabled: Boolean` | `<MyComponent disabled />` | Same as `:disabled="true"` ✅[^props] |
| `[Boolean, Number]`, `[Boolean, String]`, `[Number, Boolean]` | `<MyComponent disabled />` | `true` ✅[^props] |
| `[String, Boolean]` | `<MyComponent disabled />` | `""` (an empty string): Boolean casting applies only when `Boolean` comes before `String` ✅[^props] |

### Validation behaviour
| Situation | Behaviour |
|---|---|
| A prop fails validation | Vue produces a console warning, in the development build only ✅[^props] |
| `default` or `validator` reads `data` or `computed` | Not available: props are validated before the instance is created ✅[^props] |

### Emitted events
| Rule | Detail |
|---|---|
| Emitting in `<script setup>` | `$emit` is not accessible there; `const emit = defineEmits([...])` returns an equivalent function ✅[^events] |
| Placement | `defineEmits()` must sit directly in `<script setup>`, not inside a function ✅[^events] |
| Arguments | Every argument after the event name reaches the listener: `$emit('foo', 1, 2, 3)` gives the listener three arguments ✅[^events] |
| Propagation | Component events do not bubble; a parent can only listen to a direct child ✅[^events] |
| Names | Automatic case transformation: emit `someEvent`, listen with `@some-event`, the form the guide recommends in templates ✅[^events] |
| Declaring | Optional but recommended; declared events are excluded from fallthrough attributes ✅[^events] |
| Native names | Declaring `click` in emits makes the listener respond only to the component's emitted `click`, not to the native one ✅[^events] |
| Validation | Object syntax: each event maps to a function that receives the emit arguments and returns a Boolean; `click: null` means no validation ✅[^events] |

### `defineModel()` and `v-model`
| Parent | Child | Generated prop / event |
|---|---|---|
| `v-model="foo"` | `const model = defineModel()` | Prop `modelValue`, event `update:modelValue`; the parent side compiles to `:modelValue="foo"` plus `@update:modelValue="$event => (foo = $event)"` ✅[^v-model] |
| `v-model:title="bookTitle"` | `const title = defineModel('title')` | Prop `title`, event `update:title` ✅[^v-model] |
| `v-model:title` with options | `defineModel('title', { required: true })`: prop options go after the name ✅[^v-model] | — |
| Several `v-model:x` on one component | One `defineModel('x')` per argument | Each syncs to its own prop ✅[^v-model] |

| Property of `defineModel()` | Detail |
|---|---|
| Since | Recommended way to support `v-model` from Vue 3.4 ✅[^v-model] |
| Return value | A ref: `.value` is synced with the parent's `v-model` value, and a child mutation updates the parent's value ✅[^v-model] |
| Prop name | The first argument if it is a literal string, otherwise `modelValue`; an extra object can hold prop options and value transform options ✅[^script-setup] |
| Prop options | Accepts the underlying prop's options, such as `required` and `default` ✅[^v-model] |

### `v-model` modifiers
| Parent | Child reads | Detail |
|---|---|---|
| `v-model.capitalize="myText"` | `const [model, modifiers] = defineModel()` → `modifiers` is `{ capitalize: true }` ✅[^v-model] | The modifiers reach the component as the `modelModifiers` prop ✅[^v-model] |
| `v-model:title.capitalize="myText"` | Prop `titleModifiers` | The modifiers prop is named argument + `"Modifiers"` ✅[^v-model] |
| — | `defineModel({ get(v) {…}, set(v) {…} })` | `get` and `set` receive the value on read and write and return a transformed value; the guide implements `capitalize` with `set` ✅[^v-model] |

### Fallthrough attributes
| Situation | What happens |
|---|---|
| Single root element | Fallthrough attributes are added to the root element ✅[^attrs] |
| Root already has `class` / `style` | Merged, not replaced ✅[^attrs] |
| Parent passes `@click`, root already has its own `click` listener | Both listeners fire ✅[^attrs] |
| Root is another component | Attributes are forwarded to it, minus the props and declared-event listeners the middle component consumed ✅[^attrs] |
| `inheritAttrs: false` | No automatic inheritance; in `<script setup>` set it with `defineOptions` (3.3+) ✅[^attrs] |
| `inheritAttrs: false` + `v-bind="$attrs"` on an inner element | Attributes land on that element instead of the root wrapper ✅[^attrs] |
| Reading in JavaScript | Original casing kept (`$attrs['foo-bar']`); a `@click` listener appears as `$attrs.onClick` ✅[^attrs] |
| Several root nodes | No automatic fallthrough; a runtime warning unless `$attrs` is bound explicitly, which suppresses it ✅[^attrs] |
| `useAttrs()` | A runtime function returning the equivalent of `setupContext.attrs` ✅[^script-setup] |

## Lookup notes
- **One-way data flow.** Parent updates flow down to the child, never back; every parent update refreshes all the child's props, so a child should not mutate a prop, and Vue warns in the console if it does ✅[^props]. For an initial value, copy the prop into a local ref; for a transformed value, use a computed property ✅[^props].
- **Nested mutation of object props.** A child cannot rebind an object or array prop but can change its nested fields, because preventing that would be unreasonably expensive for Vue; the guide's best practice is to avoid it unless parent and child are tightly coupled by design, and usually to emit an event so the parent mutates ✅[^props].
- **`defineModel` default without a parent value.** Parent and child can fall out of sync: in the guide's example the parent's `myRef` is `undefined` while the child's model is `1` ✅[^v-model]. Mutable defaults (arrays, objects) should be wrapped in functions ✅[^v-model].
- **`attrs` is not reactive.** The `attrs` object always reflects the latest fallthrough attributes but is not reactive, so a watcher cannot observe it; if you need reactivity, use a prop ✅[^attrs]. Which hook should run side effects on new attrs:

  ⚖️ open conflict: the Fallthrough Attributes guide (Rank 1) says `onUpdated()` can perform side effects with the latest attrs on each update ✅[^attrs]; the `setup()` API page (Rank 1) says side effects based on changes to attrs or slots should go in an `onBeforeUpdate` hook ✅[^setup-api]. Observation: in the lab, Vue 3.5.47 showed the new value in `attrs` in both hooks after the parent changed `data-x` from `1` to `2`; the rendered DOM still held `1` in `onBeforeUpdate` and held `2` in `onUpdated` ✅[^lab]. So in that version both hooks see the new attrs, and only `onUpdated` sees the new DOM.
- **Destructuring `attrs`.** `attrs` and `slots` are always updated when the component updates, so reference `attrs.x` rather than destructuring them ✅[^setup-api].

## Takeaways
- Declare every prop and every emitted event; declared events stay out of fallthrough attributes. [rule-candidate]
- Never mutate a prop; avoid mutating the nested fields of an object prop too, unless parent and child are tightly coupled by design; emit an event and let the parent change it. [rule-candidate]
- Implement `v-model` with `defineModel()`, and give it no `default` when the parent's value can be `undefined`, or the two fall out of sync.
- Return object and array prop defaults from a factory function.
- Read changed attrs in `onUpdated` when the side effect also needs the new DOM.

## Verification status
- Verified: 65 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; probe `src/components.mjs`, check 1 "attrs in update hooks", output `research/vue/lab-2026-12-16/out/components.txt`: `beforeUpdate attrs=2 dom=1 | updated attrs=2 dom=2`). [^lab]
- `vue/components/components-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Props](https://vuejs.org/guide/components/props.html) — Vue.js team, living. Rank 1. Backs: declaration, validation options, absent values, Boolean casting, one-way data flow, nested mutation. [^props]
- [Component Events](https://vuejs.org/guide/components/events.html) — Vue.js team, living. Rank 1. Backs: the Emitted events table. [^events]
- [Component v-model](https://vuejs.org/guide/components/v-model.html) — Vue.js team, living. Rank 1. Backs: `defineModel`, its expansion, arguments, modifiers, default desynchronization. [^v-model]
- [Fallthrough Attributes](https://vuejs.org/guide/components/attrs.html) — Vue.js team, living. Rank 1. Backs: the Fallthrough attributes table, `attrs` not reactive, `onUpdated()` for side effects. [^attrs]
- [`<script setup>`](https://vuejs.org/api/sfc-script-setup.html) — Vue.js team, living. Rank 1. Backs: `defineModel` prop name and options, `useAttrs()`. [^script-setup]
- [Composition API: setup()](https://vuejs.org/api/composition-api-setup.html) — Vue.js team, living. Rank 1. Backs: `attrs` side effects in `onBeforeUpdate`, no destructuring of `attrs`. [^setup-api]
- [Components Basics](https://vuejs.org/guide/essentials/component-basics.html) — Vue.js team, living. Rank 1. Backs: definition of a prop. [^basics]

## Related
- `vue/components/script-setup-and-composition-api.md` — how the macros compile and Reactive Props Destructure.
- `vue/components/slots-and-provide-inject.md` — passing content and deep values instead of props.
- `vue/components/lifecycle-hooks.md` — `onBeforeUpdate` and `onUpdated` in order.
- `vue/components/components-deep-dive.md` — the whole components story.
- `vue/typescript/` — typing props, emits and `defineModel` (sibling subtopic).
- [`javascript/browser/web-components.md`](../../javascript/browser/web-components.md) — attributes and properties on native custom elements, for comparison.
