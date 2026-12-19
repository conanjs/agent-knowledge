---
schema: knowledge-doc/v1
type: reference
topic: vue/typescript
status: verified
applies-to: ["Vue 3.5.47 (@vue/compiler-sfc and runtime-core source read at tag v3.5.47)", "vue-tsc and Vue Language Tools 3.4.2", "TypeScript 6.0.3 and vue-component-type-helpers 3.4.2 (lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, typescript, defineProps, defineEmits, defineModel, defineSlots, withDefaults, generic-components, injectionkey, template-refs, useTemplateRef, utility-types, module-augmentation, compiler-sfc]
derived-from: [vue/typescript/typescript-deep-dive.md]
ranked-sources: true
---

# Typing Vue components: macros, generics, Composition API types and augmentation

## Summary
**TL;DR:** In `<script setup lang="ts">`, the macros `defineProps`, `defineEmits`, `defineModel` and `defineSlots` accept type arguments; for props, the compiler infers the equivalent runtime options from the type, and because that conversion is based on the syntax tree, a conditional type works for a single prop but not for the whole props object ✅[^ca][^ss]. The Composition API functions infer types from their arguments, `InjectionKey<T>` keeps the type of a provided value in sync between provider and consumer ✅[^ca], and global properties are typed by augmenting `ComponentCustomProperties` from a file that is a TypeScript module ✅[^oa].
**Use this when:** you type props, emits, `v-model`, slots, refs, `computed`, provide/inject, template refs or event handlers; write a generic component; add global properties, components or directives to Vue's types; or look up a `@vue/compiler-sfc` error such as "Unresolvable type reference or unsupported built-in utility type".
**Not this doc:** setting up `tsconfig.json`, `vue-tsc` and the editor → `vue/typescript/type-checking-with-vue-tsc.md`; what props, emits and `v-model` do at runtime → `vue/components/props-emits-and-v-model.md`.

## Scope
Vue 3.5.47 with `<script setup lang="ts">`, the official guide and API pages read on 2026-12-16, the compiler source at tag `v3.5.47`, and the Vue lab of 2026-12-16 (Vue Language Tools 3.4.2, TypeScript 6.0.3). The Options API appears only for augmentation. Abbreviations: SFC = single-file component (a `.vue` file); AST = abstract syntax tree (the parsed shape of code); TSX = TypeScript with JSX (JavaScript XML) tags. Terms used in the tables:
- **Type-based declaration:** declaring props with a generic type argument instead of a runtime argument; the compiler infers the equivalent runtime options ✅[^ca]. Analogy: you fill in a form's field list once, in the type, and a clerk copies the simple fields onto the runtime form. Artifact: `defineProps<{ foo: string; bar?: number }>()` compiles into the same runtime options as `defineProps({ foo: { type: String, required: true }, bar: Number })` ✅[^ca].
- **Compiler macro:** `defineProps` and `defineEmits` are only usable inside `<script setup>`, need no import, and are compiled away ✅[^ss]. Analogy: a mail-merge field the compiler replaces before the code runs. Artifact: `const emit = defineEmits<{ change: [id: number] }>()`.
- **Generic component:** a component whose `<script setup>` declares type parameters with the `generic` attribute ✅[^ss]. Analogy: a box labelled "holds T", where each parent decides what T is. Artifact: `<script setup lang="ts" generic="T">` with `defineProps<{ items: T[]; selected: T }>()` ✅[^ss].
- **Module augmentation:** adding members to an interface Vue declares, from your own file, with `declare module 'vue'` ✅[^oa]. Analogy: an addendum stapled to a contract. Artifact: the block in "Global augmentation" below.

## Catalog

### Props: declaration rules
| Rule | Detail |
|---|---|
| One style per macro | `defineProps` or `defineEmits` uses either runtime declaration or type declaration; both at once is a compile error ✅[^ss] |
| Error for both | "defineProps() cannot accept both type and non-type arguments at the same time. Use one or the other." ✅[^dp] |
| Second call | "duplicate defineProps() call" ✅[^dp] |
| Hoisting | Options passed to `defineProps` and `defineEmits` are hoisted to module scope: a local variable of the setup scope cannot be referenced (compile error), an imported binding can ✅[^ss] |
| Imported props type | Supported since 3.3, with a limited set of complex types ✅[^ss]; the type may come from a relative import, a path alias (`@/types`) or `node_modules`, and the guide says this requires TypeScript to be a peer dependency of Vue ✅[^ca] |
| Conditional types | Allowed as the type of a single prop, not as the entire props object ✅[^ca] |
| Complex type, runtime declaration | `book: Object as PropType<Book>` ✅[^ca] |

### Props: what the compiler generates (`@vue/compiler-sfc` 3.5.47)
| Rule | Detail |
|---|---|
| `required` | Each prop is required unless it is optional in the type ✅[^dp] |
| Unknown inferred type | The prop gets `type: null`; if `Boolean` or `Function` is among its types, the unknown type is dropped and `skipCheck` is set ✅[^dp] |
| Outside production | Each prop is an object with `type` and `required` (plus `skipCheck` and `default` when set) ✅[^dp] |
| Production | Each prop is `{}` or holds only its default; `type` stays for `Boolean` props, for `Function` props unless `withDefaults` is given a static defaults object that sets no default for that prop, and for custom elements ✅[^dp] |

Lab input: `defineProps<{ foo: string; bar?: number; cb: () => void; b: boolean }>()`, compiled with `compileScript` of `@vue/compiler-sfc` 3.5.47:

| `isProd` | Props the lab printed |
|---|---|
| `false` | `{ foo: { type: String, required: true }, bar: { type: Number, required: false }, cb: { type: Function, required: true }, b: { type: Boolean, required: true } }` ✅[^lab] |
| `true` | `{ foo: {}, bar: {}, cb: { type: Function }, b: { type: Boolean } }` ✅[^lab] |

### Props: default values
| Approach | When | Detail |
|---|---|---|
| Destructure defaults: `const { msg = 'hello', labels = ['one', 'two'] } = defineProps<Props>()` | 3.5 and above ✅[^ss] | Mutable defaults need no function wrapper ✅[^ca] |
| `withDefaults(defineProps<Props>(), { msg: 'hello', labels: () => ['one', 'two'] })` | Needed for type-based defaults in 3.4 and below ✅[^ss] | Compiled to runtime default options; type-checks the defaults and removes the optional flag from props that have one; mutable defaults (arrays, objects) should be wrapped in functions so each instance gets its own copy ✅[^ca] |
| `withDefaults` rules | — | First argument must be a `defineProps` call; only with type-based `defineProps`; "The 2nd argument of withDefaults is required." ✅[^dp] |
| `withDefaults` plus destructure | — | Warning: `withDefaults()` is unnecessary when using destructure, and reactive destructure is disabled ✅[^dp] |

### Emits, models and slots
| Macro | Form | Type |
|---|---|---|
| `defineEmits` | `defineEmits<{ (e: 'change', id: number): void }>()` | A type literal with call signatures, used as the type of the returned `emit` function ✅[^ca] |
| `defineEmits` (3.3+) | `defineEmits<{ change: [id: number]; update: [value: string] }>()` | Keys are event names, values are tuple types of the extra parameters ✅[^ss][^ca] |
| `defineModel` (3.4+) | `defineModel<string>()` | `Ref<string \| undefined>` ✅[^ss] |
| `defineModel` | `defineModel<string>({ required: true })` | `Ref<string>` ✅[^ss] |
| `defineModel` | `const [modelValue, modifiers] = defineModel<string, 'trim' \| 'uppercase'>()` | `modifiers` is `Record<'trim' \| 'uppercase', true \| undefined>` ✅[^ss] |
| `defineSlots` (3.3+) | `defineSlots<{ default(props: { msg: string }): any }>()` | Only a type parameter, no runtime arguments; each key is a slot name, the slot function's first argument types its props, the return type is currently ignored; returns the slots object ✅[^ss] |
| `defineSlots` in a recursive component | `<template #default="slotProps"><slot v-bind="slotProps" /></template>` | Without `defineSlots()`, TypeScript reports `'slotProps' implicitly has type 'any'` ✅[^ca] |

### Generic components
| Item | Detail |
|---|---|
| Declaring | The `generic` attribute's value works like the parameter list between `<...>` in TypeScript: several parameters, `extends` constraints, default types, imported types ✅[^ss] |
| Example | `generic="T extends string \| number, U extends Item"` with `import type { Item } from './types'` and `defineProps<{ id: T; list: U[] }>()` ✅[^ss] |
| Explicit type at the call site | `<!-- @vue-generic {import('@/api').Actor} -->` before the child, when the type cannot be inferred ✅[^ss] |
| Render function or JSX (JavaScript XML) component | `defineComponent()`'s function signature ✅[^ov] |
| Ref to a generic component | `ComponentExposed<typeof MyGenericModal>` from `vue-component-type-helpers`, because `InstanceType` does not work; then `modal.value?.open('newValue')` type-checks ✅[^ca] |
| Lab | `Generic.vue` with `generic="T"` and `defineExpose({ count: 1 })`; in the parent, `useTemplateRef<ComponentExposed<typeof Generic>>('g')` and `const count: number \| undefined = g.value?.count` gave no error with `vue-tsc` 3.4.2 ✅[^lab] |

### Composition API types
| Call | Type the guide gives |
|---|---|
| `ref(2020)` | `Ref<number>`, inferred from the initial value ✅[^ca] |
| `ref<string \| number>('2020')`, or `const year: Ref<string \| number> = ref('2020')` | `Ref<string \| number>` ✅[^ca] |
| `ref<number>()` | `Ref<number \| undefined>` ✅[^ca] |
| `reactive({ title: 'Vue 3 Guide' })` | `{ title: string }`; to type it, annotate the variable: `const book: Book = reactive(...)` ✅[^ca] |
| `computed(() => count.value * 2)` | `ComputedRef<number>`; `computed<number>(...)` sets it explicitly ✅[^ca] |
| `provide(key, 'foo')` with `const key = Symbol() as InjectionKey<string>` | Providing a non-string value is an error ✅[^ca] |
| `inject(key)` | `string \| undefined` ✅[^ca] |
| `inject<string>('foo')` / `inject<string>('foo', 'bar')` / `inject('foo') as string` | `string \| undefined` / `string` / `string` (a string key alone gives `unknown`) ✅[^ca] |
| `function handleChange(event)` | `event` is implicitly `any`, an error under `"strict": true` or `"noImplicitAny": true`; annotate `event: Event` and use `(event.target as HTMLInputElement).value` ✅[^ca] |

### Template refs
| Case | Typing |
|---|---|
| Static `ref` in an SFC, Vue 3.5 and `@vue/language-tools` 2.1 | `useTemplateRef()` infers the type from the element or component the `ref` attribute is on ✅[^ca] |
| No inference (non-SFC usage, dynamic components) | `useTemplateRef<HTMLInputElement>('el')` ✅[^ca] |
| Imported component | `InstanceType<typeof Foo>` ✅[^ca] |
| Any component, only shared properties such as `$el` | `ComponentPublicInstance` ✅[^ca] |
| Before 3.5 | `ref<HTMLInputElement \| null>(null)`, read with optional chaining or a type guard: `null` until mount and after `v-if` unmounts the element ✅[^ca] |
| `ComponentInstance<T>` | Works with all valid component definition types; meant to replace `InstanceType<typeof Comp>`, which only works for constructor-based definitions ✅[^comp] |

### Utility types
The Utility Types page lists only commonly used types; the full list is in the source code ✅[^ut].

| Type | Since | What it is |
|---|---|---|
| `PropType<T>` | — | Annotates a prop with a more advanced type in runtime props declarations ✅[^ut] |
| `MaybeRef<T>` | 3.3+ | `T \| Ref<T>`, for composable arguments ✅[^ut] |
| `MaybeRefOrGetter<T>` | 3.3+ | `T \| Ref<T> \| (() => T)`, for composable arguments ✅[^ut] |
| `ExtractPropTypes<T>` | no version given | Internal-facing prop types of a runtime props object: boolean and defaulted props are always defined; the page's example gives `{ foo?: string, bar: boolean, baz: number, qux: number }` ✅[^ut] |
| `ExtractPublicPropTypes<T>` | 3.3+ | Public-facing prop types, what a parent may pass; the same example gives `{ foo?: string, bar?: boolean, baz: number, qux?: number }` ✅[^ut] |
| `InjectionKey<T>` | — | A generic type extending `Symbol` that syncs the injected value's type between provider and consumer ✅[^ca] |
| `ComponentCustomProperties` | — | Augmented to add custom global properties to the instance type ✅[^ut] |
| `ComponentCustomOptions` | — | Augmented to add custom component options ✅[^ut] |
| `ComponentCustomProps` | — | Augmented to allow non-declared props on TSX elements ✅[^ut] |
| `CSSProperties` | — | Augmented to allow values in style bindings, such as custom properties `` [key: `--${string}`]: string `` ✅[^ut] |
| `GlobalComponents` | — | Types globally registered components; at `v3.5.47` it already lists `Teleport`, `Suspense`, `KeepAlive` and `BaseTransition` ✅[^comp] |
| `GlobalDirectives` | — | Types global directives; the key is prefixed with `v`, for example `vHighlight` for `v-highlight` ✅[^comp][^ca] |

### Global augmentation
```ts
// src/augment.d.ts: tsconfig.json must include it
export {} // makes the file a module; without it the block overwrites Vue's types
declare module 'vue' {
  interface ComponentCustomProperties {
    $translate: (key: string) => string // installed with app.config.globalProperties
  }
}
```

| Rule | Detail |
|---|---|
| Placement | A `.ts` file or a project-wide `*.d.ts` file that `tsconfig.json` includes; library and plugin authors list it in the `types` property of `package.json` ✅[^oa] |
| Module | The file needs at least one top-level `import` or `export`, even `export {}`; outside a module the declaration overwrites the original types instead of augmenting them ✅[^oa] |
| Module name in the guide's examples | `declare module 'vue'` ✅[^ut] |
| Lab, file without `export {}` | `vue-tsc` 3.4.2 printed `TS2305: Module '"vue"' has no exported member 'ref'.` and the same for `useTemplateRef` ✅[^lab] |

### Type resolution in `@vue/compiler-sfc` 3.5.47
| What | Handled |
|---|---|
| Type nodes | Type literals, interfaces, type aliases, union and intersection types (merged), mapped types, indexed access types ✅[^rt] |
| Built-in utility types | `Partial`, `Required`, `Readonly`, `Pick`, `Omit`; `ReturnType` only in a limited way, for reference types ✅[^rt] |
| Relative import | A fast path that joins the path and tries extensions ✅[^rt]; in the lab a type imported from `./types` resolved with only the `fs` option, before and after `registerTS` ✅[^lab] |
| Module or aliased import | Full TypeScript resolution, only in Node.js: the nearest `tsconfig.json` is found and loaded, then `ts.resolveModuleName` runs with its compiler options ✅[^rt] |
| Global types | A name not found falls back to global scopes, which come only from the `globalTypeFiles` option ✅[^rt] |
| One prop's runtime type | Inference always fails softly: on error the prop gets an unknown type, meaning no runtime check ✅[^rt]; in the lab `defineProps<{ a: C<string> }>()` with a conditional type `C` gave `{ a: { type: null, required: true } }` ✅[^lab] |

| Error text | When |
|---|---|
| `Unresolvable type reference or unsupported built-in utility type` | A type reference that is not found and is not a supported built-in ✅[^rt] |
| `Unresolvable type: <node type>` | Any type node the resolver does not handle ✅[^rt]; the lab printed `[@vue/compiler-sfc] Unresolvable type: TSConditionalType` for a conditional type as the whole props type ✅[^lab] |
| `Failed to resolve extends base type.` | An interface's `extends` base cannot be resolved (silenced while inferring one prop's runtime type) ✅[^rt]. The message says that if this previously worked in 3.2, `/* @vue-ignore */` before the base tells the compiler to ignore it (`interface Props extends /* @vue-ignore */ Base {}`), and that both in 3.2 and with the ignore, the base's properties are treated as fallthrough attrs at runtime ✅[^rt] |
| `Type import from non-relative sources is not supported in the browser build.` | A module or aliased import in the browser build ✅[^rt] |
| `Failed to resolve import source "<source>". TypeScript is required as a peer dep for vue in order to support resolving types from module imports.` | A module or aliased import when TypeScript is not loaded and no TypeScript loader is registered, or the registered loader returns nothing ✅[^rt] |
| `Failed to load TypeScript, which is required for resolving imported types. Please make sure "TypeScript" is installed as a project dependency.` | The loader registered with `registerTS()` throws a "Cannot find module" error ✅[^rt] |
| `Failed to load TypeScript for resolving imported types.` | The registered loader throws any other error ✅[^rt] |
| `Failed to resolve import source "<source>".` | The import source still cannot be resolved ✅[^rt] |
| `[vue/compiler-sfc] globalTypeFiles requires fs access.` | `globalTypeFiles` is set without file-system access ✅[^rt] |
| `Unsupported type when resolving index type`, `Failed to resolve index type into finite keys` | An index type the resolver cannot turn into a finite set of keys ✅[^rt] |

## Lookup notes
- **Production props: the guide and the source differ.** The `<script setup>` API page says prod mode generates the array format, `['foo', 'bar']` ✅[^ss]; the source at `v3.5.47` builds an object with one entry per prop ✅[^dp]. Observation: in the lab, `@vue/compiler-sfc` 3.5.47 with `isProd: true` printed the object form shown in the Catalog ✅[^lab]. For 3.5.47, read the object form.
- **"Peer dependency" or "project dependency".** The guide and the API page tie imported types to TypeScript installed as a peer dependency ✅[^ca][^ss]; the compiler's own messages say "peer dep" on one path and "project dependency" on another (the error table above) ✅[^rt]. Observation: in the lab, a relative import resolved before any TypeScript loader was registered, which matches the source's fast path for relative imports ✅[^lab][^rt]; that does not lift the guide's condition for imported types in general.
- **A global type that is not imported.** Issue #8612 (Rank 6) reports, on Vue 3.3.4, `vite build` failing with "Unresolvable type reference or unsupported built-in utility type" for a global interface from a `.d.ts` that was not imported, while the editor showed no error; a Vue team member answered that imported types are supported since 3.3 and global types need `script.globalTypeFiles` in the Vite plugin's options ✅[^i8612]. A commenter there claimed only the current file's types work, which the API page contradicts for 3.3 and later ✅[^ss]. Steps to fix are in `vue/typescript/type-checking-with-vue-tsc.md` (Troubleshooting).
- **`reactive<T>()`.** The guide does not recommend the generic argument, because the returned type, which unwraps nested refs, differs from the argument type ✅[^ca].
- **`inject()` can still be `undefined`.** Nothing guarantees that a provider supplies the value at runtime; pass a default, or cast only when you are sure ✅[^ca].
- **Which module to augment.** ⚖️ open conflict (two Rank 1 sources): the guide's examples declare `declare module 'vue'` ✅[^ut], while the doc comments of `GlobalComponents` and `GlobalDirectives` at `v3.5.47` show `declare module '@vue/runtime-core'` ✅[^comp]. Nuxt's 3.13 post (Rank 4) says augmenting `@vue/runtime-core` breaks the types of projects that augment `vue`, the officially recommended and documented way, so every library had to switch ✅[^nuxt]. Observation: in the lab, `vue-tsc` 3.4.2 accepted `$myGlobal` in a template with either `declare module 'vue'` or `declare module '@vue/runtime-core'` alone ✅[^lab].
- **`defineModel` defaults** can desynchronize parent and child; see `vue/components/props-emits-and-v-model.md`.

## Takeaways
- Declare props, emits, models and slots with type arguments, and use one declaration style per macro. [rule-candidate]
- On 3.5 and later, give type-based props their defaults by destructuring; keep `withDefaults` for 3.4 and below, with mutable defaults wrapped in functions. [rule-candidate]
- Never use a conditional type for the whole props object; for a single prop it compiles but drops the runtime check.
- Keep each `InjectionKey<T>` in its own module and handle the `undefined` that `inject()` may return. [rule-candidate]
- Put augmentations in a file that is a module (`export {}`), and augment `vue`. [rule-candidate]
- Type a ref to a generic component with `ComponentExposed` from `vue-component-type-helpers`.

## Verification status
- Verified: 108 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; `@vue/compiler-sfc` 3.5.47, `vue-tsc` 3.4.2, TypeScript 6.0.3, `vue-component-type-helpers` 3.4.2). Probe `src/sfc-types.mjs`, output `research/vue/lab-2026-12-16/out/sfc-types.txt`: type-based props with `isProd` false and true, an imported type with and without `registerTS`, conditional types. Project `ts/` run with `npx vue-tsc --noEmit -p ts/tsconfig.json`, outputs `out/vue-tsc-strictTemplates-false.txt` (the `ComponentExposed` ref and `$myGlobal` with `declare module 'vue'` gave no error), `out/vue-tsc-augment-without-export.txt` (TS2305) and `out/vue-tsc-augment-runtime-core.txt` (`$myGlobal` with `@vue/runtime-core` only). [^lab]
- `vue/typescript/typescript-deep-dive.md` — the deep dive this doc was distilled from (local artifact).
- [TypeScript with Composition API](https://vuejs.org/guide/typescript/composition-api.html) — Vue team, living. Rank 1. Backs: Summary, type-based declaration, imported and conditional props types, `withDefaults`, emits, slots, generic refs, Composition API types, template refs, `InjectionKey`, global directives, `reactive<T>()`, `inject()` and `undefined`. [^ca]
- [SFC `<script setup>`](https://vuejs.org/api/sfc-script-setup.html) — Vue team, living. Rank 1. Backs: macros, declaration rules, hoisting, 3.3 imported types, destructure defaults, `defineModel`, `defineSlots`, generics, `@vue-generic`, production array format. [^ss]
- [Utility Types](https://vuejs.org/api/utility-types.html) — Vue team, living. Rank 1. Backs: the Utility types table, `declare module 'vue'` examples. [^ut]
- [TypeScript with Options API](https://vuejs.org/guide/typescript/options-api.html) — Vue team, living. Rank 1. Backs: Summary, augmentation placement and the module rule. [^oa]
- [TypeScript with Vue: Overview](https://vuejs.org/guide/typescript/overview.html) — Vue team, living. Rank 1. Backs: generic components through `defineComponent()`'s function signature. [^ov]
- [compiler-sfc/src/script/resolveType.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/resolveType.ts) — Vue team, 2026. Rank 1. Backs: the type resolution tables and every error text except the `defineProps`/`withDefaults` ones. [^rt]
- [compiler-sfc/src/script/defineProps.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/defineProps.ts) — Vue team, 2026. Rank 1. Backs: `defineProps` and `withDefaults` errors and warning, generated props in development and production. [^dp]
- [runtime-core/src/component.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/component.ts) — Vue team, 2026. Rank 1. Backs: `ComponentInstance`, `GlobalComponents`, `GlobalDirectives`, their `@vue/runtime-core` doc comments. [^comp]
- [Nuxt 3.13](https://nuxt.com/blog/v3-13) — Nuxt team, 2024. Rank 1. Backs: Lookup notes, augmenting `vue` rather than `@vue/runtime-core`. [^nuxt]
- [vuejs/core issue #8612](https://github.com/vuejs/core/issues/8612) — issue reporter and commenters, 2023. Rank 6. Backs: Lookup notes, a global type that was not imported. [^i8612]

## Related
- `vue/typescript/type-checking-with-vue-tsc.md` — set up `tsconfig.json`, `vue-tsc` and the editor, and read their errors.
- `vue/typescript/typescript-deep-dive.md` — the whole TypeScript story, with the two readers of your types.
- `vue/components/props-emits-and-v-model.md` — runtime rules for props, emits and `defineModel`.
- `vue/components/script-setup-and-composition-api.md` — what `<script setup>` compiles to and Reactive Props Destructure.
- `vue/components/slots-and-provide-inject.md` — slots and provide/inject at runtime.
- [`js-runtime/node-type-stripping.md`](../../js-runtime/node-type-stripping.md) — `verbatimModuleSyntax` and erasable-only TypeScript syntax.
