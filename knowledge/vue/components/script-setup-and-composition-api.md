---
schema: knowledge-doc/v1
type: concept
topic: vue/components
status: verified
applies-to: ["Vue 3.5.47", "@vue/compiler-sfc 3.5.47 (lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, script-setup, composition-api, setup, compiler-macros, defineprops, defineemits, defineexpose, defineoptions, reactive-props-destructure, withdefaults, sfc]
derived-from: [vue/components/components-deep-dive.md]
ranked-sources: true
---

# `<script setup>` and the Composition API

## Summary
**TL;DR:** A Vue component is an object, and the compiler turns a `.vue` file into an ECMAScript (ES) module that exports one ✅[^glossary]. The code in `<script setup>` becomes the body of the component's `setup()` function, so it runs every time an instance is created ✅[^script-setup]; `defineProps`, `defineEmits` and the other `define…` calls are compiler macros that are replaced at compile time and never run in the browser ✅[^script-setup][^glossary]. In Vue 3.5 and above, a variable destructured from `defineProps` stays reactive because the compiler rewrites each access to `props.<name>` ✅[^props].
**Use this when:** you read or write a `<script setup>` block and need to know what runs when, why a macro argument cannot use a local variable, why a destructured prop does or does not update, or when to fall back to an explicit `setup()`.
**Not this doc:** prop, emit and `v-model` options → `vue/components/props-emits-and-v-model.md`; hook order and template refs → `vue/components/lifecycle-hooks.md`; writing reusable functions → `vue/components/composables.md`.

## Problem
A `<script setup>` block looks like an ordinary ES module, but three things in it behave differently. Its code runs once per component instance, not once per import ✅[^script-setup]. Its `define…` calls are not functions: an alias such as `const dp = defineProps` is an error ✅[^glossary], and an option object that refers to a variable declared in the block is a compile error ✅[^script-setup]. And a value destructured from props was a constant that never changed up to Vue 3.4 ✅[^props], so the same destructuring line behaves differently in 3.4 and in 3.5, and loses reactivity again in an explicit `setup()` function ✅[^setup-api].

## Mental model
**Analogy:** a `.vue` file is a recipe card, and the SFC compiler (SFC = Single-File Component, the `.vue` format ✅[^glossary]) is the head chef who rewrites it before service. The plain lines become the procedure `setup()`, followed every time a dish (a component instance) is made. The `define…` lines are notes to the chef ("this dish takes a `title`"): the chef turns them into the dish's specification and crosses them out, so the cooks never see them. A **compiler macro** is that kind of note: code the compiler finds and replaces, in effect a clever string replacement ✅[^glossary].

**Artifact:** the props guide's own example of what the compiler does with a destructured prop in Vue 3.5 ✅[^props]:
```js
// what you write in <script setup>
const { foo } = defineProps(['foo'])
watchEffect(() => console.log(foo))   // re-runs when "foo" changes in 3.5+, once before 3.5

// what it is equivalent to in 3.5+
const props = defineProps(['foo'])
watchEffect(() => console.log(props.foo))
```

## How it works
Two actors take part:
- **The SFC compiler** (`@vue/compiler-sfc`) — its job: turn the `.vue` file into a component object at build time, via `compileScript` for the script part.
- **The runtime** (`vue`) — its job: create an instance and call the compiled `setup()` for each use of the component.

1. **The file becomes an object.** The SFC compiler converts a `.vue` file into a component object used as the file's default export; from outside, the file is just an ES module that exports a component object ✅[^glossary]. Each use of a component creates a new, separate instance with its own state ✅[^basics].
2. **The block becomes `setup()`.** The code inside `<script setup>` is compiled as the content of `setup()` and runs each time an instance is created, unlike a normal `<script>`, which runs once when the component is first imported ✅[^script-setup]. Its top-level bindings are exposed to the template ✅[^rfc-script-setup]. `<script setup>` is the recommended syntax when you use both SFCs and the Composition API ✅[^script-setup].
3. **Macros are compiled away.** `defineProps` and `defineEmits` are compiler macros: usable only inside `<script setup>`, not imported, and removed when the block is processed ✅[^script-setup]. They look like functions so that JavaScript and TypeScript tooling can parse them, but they are not functions that run in the browser ✅[^glossary].
4. **Macro options are hoisted.** The options passed to `defineProps` and `defineEmits` are moved out of `setup()` into module scope, so they cannot refer to local variables of the block (a compile error) but can refer to imports ✅[^script-setup]. A macro takes either a runtime declaration or a type declaration; both at once is a compile error ✅[^script-setup]. A type declaration is compiled into the equivalent runtime declaration: `defineProps<{ msg: string }>` becomes `{ msg: { type: String, required: true } }` ✅[^props].
5. **Destructured props (Reactive Props Destructure).** In 3.5 and above, the compiler prepends `props.` whenever code in the same `<script setup>` block reads a variable destructured from `defineProps`; in 3.4 and below that variable is a constant ✅[^props]. A default can use JavaScript's own default syntax, `const { foo = 'hello' } = defineProps<{ foo?: string }>()` ✅[^props]; in 3.4 and below, type-based declarations need the `withDefaults` macro for defaults instead ✅[^script-setup].
6. **The other macros and helpers:**

   | Name | Since | What it does |
   |---|---|---|
   | `defineModel()` | 3.4 | Declares a two-way binding prop the parent uses with `v-model` ✅[^script-setup] (details: `vue/components/props-emits-and-v-model.md`) |
   | `defineExpose()` | — | Exposes chosen bindings: a `<script setup>` component is closed by default, so its public instance, reached through template refs or `$parent`, exposes none of its bindings ✅[^script-setup] |
   | `defineOptions()` | 3.3 | Declares component options such as `name` or `inheritAttrs` inside `<script setup>`, with no separate `<script>` block ✅[^script-setup][^faq] |
   | `defineSlots()` | 3.3 | Gives IDEs (integrated development environments) slot names and slot prop types; it takes only a type parameter and no runtime arguments ✅[^script-setup] |
   | `useSlots()`, `useAttrs()` | — | Not macros: real runtime functions that return the equivalent of `setupContext.slots` and `setupContext.attrs` ✅[^script-setup] |

7. **What "Composition API" covers.** It is an umbrella term for the Reactivity API (`ref()`, `reactive()`), lifecycle hooks (`onMounted()`) and dependency injection (`provide()`, `inject()`) ✅[^faq]. Unlike React Hooks, `setup()` and `<script setup>` code runs only once per instance, and Composition API calls are not sensitive to call order and can be conditional ✅[^faq].
8. **An explicit `setup()` function** (without `<script setup>`) should return an object synchronously; `async setup()` can be used only when the component is a descendant of a `Suspense` ✅[^setup-api]. Top-level `await` in `<script setup>` compiles to `async setup()`, which must be combined with `Suspense`, still an experimental feature ✅[^script-setup].

## Worked example
A child component `Greeting.vue`, used as `<Greeting foo="hi" />`, and later re-rendered by its parent with `foo="hello"`:

| Step | What happens | Why |
|---|---|---|
| Build | The compiler finds `defineProps(['foo'])`, removes the call and records `foo` as a prop of the component object ✅[^script-setup] | Macros are compiled away |
| Build | `console.log(foo)` inside `watchEffect` becomes `console.log(props.foo)` ✅[^props] | Reactive Props Destructure, 3.5+ |
| First render | A new instance is created and the compiled `setup()` runs, logging `hi` ✅[^script-setup][^props] | The block is the body of `setup()` |
| Parent passes `hello` | The effect re-runs and logs `hello` in 3.5+; in 3.4 it would have run only once ✅[^props] | The effect tracked `props.foo` |

The lab ran the build step on a similar block with `compileScript` from `@vue/compiler-sfc` 3.5.47: a block holding `const n = 1` in a file named `NonEmpty.vue` compiled to a component object with `__name: 'NonEmpty'`, a name taken from the filename ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `watch(foo, …)` on a destructured prop | The props guide: it does not work as expected, because it equals `watch(props.foo, …)`, which passes a value instead of a reactive source; the compiler catches it and throws a warning ✅[^props]. In the lab, `compileScript` of `@vue/compiler-sfc` 3.5.47 stopped with the error `"foo" is a destructured prop and should not be passed directly to watch(). Pass a getter () => foo instead.` and printed no warning ✅[^lab] | Use a getter, `watch(() => foo, …)`, also when passing a destructured prop to an external function ✅[^props] |
| Destructuring `props` in an explicit `setup(props)` | The destructured variables lose reactivity; the page recommends `props.xxx`, or `toRefs()` / `toRef()` when you must destructure or pass a prop on ✅[^setup-api] | The compiler rewrite of step 5 applies only to `defineProps` in `<script setup>` ✅[^props] |
| A `defineProps()` option refers to a `const` of the block | Compile error ✅[^script-setup] | The whole argument is moved to an outer scope ✅[^props] |
| `const dp = defineProps` | Error ✅[^glossary] | A macro is not a function value |
| `defineEmits()` called inside a function | Not allowed: it must sit directly in `<script setup>` ✅[^events] | The compiler only looks for it at the top level |
| `<script setup src="./logic.js">` | Not allowed ✅[^script-setup] | The code relies on the context of an SFC ✅[^script-setup] |
| Options API code reads a `<script setup>` variable | Not visible: those variables are not added to the instance; mixing is strongly discouraged, and an unsupported case should use an explicit `setup()` ✅[^script-setup] | The variables live in the `setup()` closure ✅[^rfc-script-setup] |
| `name` or `inheritAttrs` in `<script setup>` | The 2020 RFC (Request for Comments, the design proposal; Rank 1) says they need a separate normal `<script>` block ✅[^rfc-script-setup]; that holds before 3.3, and in 3.3+ `defineOptions` replaces that block ✅[^script-setup] | The current page governs for 3.5 |
| `withDefaults` for type-based props | The RFC (Rank 1) introduces it with no version limit ✅[^rfc-script-setup]; the current page says it is needed in 3.4 and below, while 3.5+ can declare defaults by destructuring ✅[^script-setup] | The current page governs for 3.5 |
| Top-level `await` in `<script setup>` | The component gets `async setup()` and must be under a `Suspense` ✅[^script-setup] | See `vue/components/built-in-components.md` for `Suspense` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `<script setup>` | The recommended syntax for SFCs with the Composition API; top-level bindings reach the template directly ✅[^script-setup][^rfc-script-setup] | Closed by default (needs `defineExpose`); cannot use `src`; invisible to Options API code ✅[^script-setup] |
| Explicit `setup()` | Works where `<script setup>` mixing is unsupported ✅[^script-setup]; can sit inside an Options API component ✅[^faq] | Destructured props lose reactivity unless you use `toRefs()` ✅[^setup-api] |

## Takeaways
- In Vue 3.5 `<script setup>`, destructure props from `defineProps`; pass them to `watch()` or other functions only as a getter, `() => foo`. [rule-candidate]
- Keep macro arguments self-contained: literals, types and imports only, never variables of the block. [rule-candidate]
- Use `defineOptions` (3.3+) for `name` and `inheritAttrs` instead of a second `<script>` block.
- In an explicit `setup()`, read `props.x` or use `toRefs(props)`; never destructure `props` directly.

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; probe `src/sfc.mjs`, output `research/vue/lab-2026-12-16/out/sfc.txt`: `compileScript` on `watch(destructuredProp)` and on `<script setup>` blocks in `EmptySetup.vue` and `NonEmpty.vue`). [^lab]
- `vue/components/components-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [`<script setup>`](https://vuejs.org/api/sfc-script-setup.html) — Vue.js team, living. Rank 1. Backs: per-instance execution, macros, hoisting, runtime vs type declaration, `withDefaults`, `defineModel`, `defineExpose`, `defineOptions`, `defineSlots`, `useSlots`/`useAttrs`, Options API visibility, top-level `await`, `src`. [^script-setup]
- [Props](https://vuejs.org/guide/components/props.html) — Vue.js team, living. Rank 1. Backs: Reactive Props Destructure and its compiled form, destructure defaults, `watch(foo)` warning, type-to-runtime compilation, hoisted argument. [^props]
- [Glossary](https://vuejs.org/glossary/) — Vue.js team, living. Rank 1. Backs: component object and ES module export, SFC, compiler macro and its limits. [^glossary]
- [Components Basics](https://vuejs.org/guide/essentials/component-basics.html) — Vue.js team, living. Rank 1. Backs: one instance per use. [^basics]
- [Composition API FAQ](https://vuejs.org/guide/extras/composition-api-faq.html) — Vue.js team, living. Rank 1. Backs: what the Composition API covers, runs once and order-insensitive, `defineOptions` for `name`/`inheritAttrs`, `setup()` in an Options API component. [^faq]
- [Composition API: setup()](https://vuejs.org/api/composition-api-setup.html) — Vue.js team, living. Rank 1. Backs: synchronous return, `async setup()` under `Suspense`, destructured props lose reactivity, `toRefs()`. [^setup-api]
- [Component Events](https://vuejs.org/guide/components/events.html) — Vue.js team, living. Rank 1. Backs: `defineEmits()` placement. [^events]
- [RFC 0040: `<script setup>`](https://github.com/vuejs/rfcs/blob/2c62d12d0b8dc53018ed6ab6fbc5aea336d8eea6/active-rfcs/0040-script-setup.md) — Vue.js team, 2020. Rank 1. Backs: top-level bindings exposed to the template, closed by default, the pre-3.3 `name`/`inheritAttrs` block, `withDefaults` without a version limit. [^rfc-script-setup]

## Related
- `vue/components/props-emits-and-v-model.md` — every prop, emit and `defineModel` option.
- `vue/components/lifecycle-hooks.md` — hooks registered during `setup()`, template refs and `defineExpose`.
- `vue/components/composables.md` — functions called during `setup()`.
- `vue/components/built-in-components.md` — `Suspense`, which `async setup()` needs.
- `vue/components/components-deep-dive.md` — the whole components story in one narrative.
- `vue/lab-setup.md` — how the `compileScript` probe was run.
- [`javascript/modules/es-modules.md`](../../javascript/modules/es-modules.md) — the module format a compiled `.vue` file exports.
- `vite/` — the build tool that runs the SFC compiler in the official scaffold.
