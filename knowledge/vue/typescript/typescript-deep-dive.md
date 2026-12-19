---
schema: deep-dive/v1
topic: vue/typescript
status: verified
applies-to: ["vue 3.5.47 (source read at tag v3.5.47)", "vue-tsc and Vue Language Tools 3.4.2 (tag v3.4.2)", "create-vue v3.20261210.0"]
last-updated: 2026-12-19
last-verified: 2026-12-19
synthesized-into:
  - { path: vue/typescript/typing-components.md, on: 2026-12-19 }
  - { path: vue/typescript/type-checking-with-vue-tsc.md, on: 2026-12-19 }
tags: [vue, typescript, vue-tsc, volar, language-tools, defineProps, defineEmits, defineModel, defineSlots, generic-components, injectionkey, template-refs, module-augmentation, tsconfig]
ranked-sources: true
---

# Vue and TypeScript: vue-tsc, typed compiler macros, generic components and type augmentation

## Summary

**TL;DR:** In a Vite project the dev server and the bundler only transpile TypeScript and do not type-check, so the guide relies on the IDE and on `vue-tsc`, a wrapper around `tsc` that also understands `.vue` files ✅[^ov]. Separately, the SFC compiler reads the type argument of `defineProps<...>()` and similar macros to generate runtime props by syntax-tree (AST) analysis, not by real type analysis, which is why some types (such as a conditional type for the whole props object) are not supported there ✅[^ss].
**Use this when:** setting up `tsconfig.json` and a type-check script for a Vue 3.5 project; typing props, emits, `v-model`, slots, refs, `computed`, provide/inject, template refs or event handlers; writing a generic component; adding global properties, components or directives to Vue's types; or reading a compiler error such as "Unresolvable type reference or unsupported built-in utility type".
**Depth:** the two consumers of types in a Vue project (the SFC compiler and the language tools), the resolver in `compiler-sfc` at `v3.5.47` (what it can resolve, what it raises), how `vue-tsc` 3.4.2 wraps `tsc`, the `tsconfig` options the guide names, every typed macro and Composition API function the request covers with the guide's examples, the `create-vue` layout, augmentation rules, and the misconceptions recorded in the guide, the changelogs and issues. Runtime behaviour of props, emits, slots and refs is out of scope (see Related).

## 1. Mental model

**The problem.** A Vue single-file component (SFC, a `.vue` file) mixes a template, a script and styles, which `tsc` cannot read on its own. With a Vite-based setup the dev server and the bundler only transpile and do not type-check, so that the dev server stays fast. The guide recommends relying on the IDE for instant feedback during development, and `vue-tsc` for command-line type checking and type declaration generation ✅[^ov].

**The thesis: two different readers of your types.**
1. The **SFC compiler** turns `defineProps<Props>()` into a runtime props declaration by static analysis. Because that conversion is AST-based, types that need actual type analysis, such as conditional types, are not supported for the entire props object ✅[^ss].
2. The **language tools** (`vue-tsc` and the editor extension) parse SFCs and generate virtual code from them (`@vue/language-core`) ✅[^lt]; `vue-tsc` runs `tsc` over that code (section 3.2).

**Analogy.** The SFC compiler is a clerk who copies field names and simple field types off a form without understanding the law behind them; `vue-tsc` is the auditor who checks the whole form against the law. A form can pass the auditor and still confuse the clerk.

**Concrete artifact.** `defineProps<{ foo: string; bar?: number }>()` compiles into the same runtime options as the runtime declaration `defineProps({ foo: { type: String, required: true }, bar: Number })` ✅[^ca].

**Scope.** Vue 3.5.47 with `<script setup lang="ts">`, `vue-tsc` 3.4.2 and the `create-vue` scaffold at tag `v3.20261210.0`. The Options API is mentioned only where a `tsconfig` option exists for it.

## 2. Concept architecture

### 2.1 The tooling family

- **Vue Language Tools** (`github.com/vuejs/language-tools`) describes itself as a Vue language toolset based on Volar.js ✅[^lt].
- **Volar.js** is the framework-agnostic part extracted from the original Volar extension; it targets any file format with embedded languages (Astro, Svelte or Angular, not just Vue), and the original Volar extension and `vue-tsc` moved to `vuejs/language-tools`, which depends on Volar.js ✅[^volar].
- **The VS Code extension** (the guide spells it "Vue - Official") was previously called Volar and provides TypeScript support inside SFCs ✅[^ov]; language-tools 3.0.0 (2025-07-01) changed its display name to "Vue (Official)" ✅[^cl].

| Package (README of `v3.4.2`) | Role ✅[^lt] |
|---|---|
| Vue (Official) | VS Code extension: Vue, VitePress and petite-vue language support |
| `vue-tsc` | Type-check and dts build command line tool |
| `@vue/language-server` | The language server itself |
| `@vue/language-service` | Language service plugin collection |
| `@vue/typescript-plugin` | TypeScript language service plugin |
| `@vue/language-core` | SFC parsing and virtual code generation |
| `vue-component-meta` | Extracts component props, events and slots type information |
| `vue-component-type-helpers` | Helper types (listed under "Helper Tools") |

### 2.2 Compiler macros and the two declaration styles

- `defineProps` and `defineEmits` are compiler macros only usable inside `<script setup>`; they need no import and are compiled away ✅[^ss].
- Passing an argument to `defineProps()` is called **runtime declaration**, because the argument becomes the runtime `props` option; passing a generic type argument is called **type-based declaration** ✅[^ca].
- `withDefaults`, `defineModel` (3.4+) and `defineSlots` (3.3+) are further macros ✅[^ss].

### 2.3 Types Vue exports for you

| Type | What it is |
|---|---|
| `PropType<T>` | Annotates a prop with a more advanced type in runtime props declarations |
| `MaybeRef<T>` (3.3+) | Alias for `T \| Ref<T>`, for composable arguments |
| `MaybeRefOrGetter<T>` (3.3+) | Alias for `T \| Ref<T> \| (() => T)`, for composable arguments |
| `ExtractPropTypes<T>` / `ExtractPublicPropTypes<T>` (the latter 3.3+) | Prop types from a runtime props object: internal facing (boolean and defaulted props always defined) versus public facing (what a parent may pass) |
| `InjectionKey<T>` | A generic type extending `Symbol` that syncs the injected value's type between provider and consumer |
| `ComponentInstance<T>` | Instance type of a component; its doc comment says it works with all valid component definition types and is meant to replace `InstanceType<typeof Comp>`, which only works for constructor-based definitions |
| `ComponentCustomProperties`, `ComponentCustomProps`, `GlobalComponents`, `GlobalDirectives` | Interfaces you augment: custom global instance properties, extra TSX props, globally registered components, global directives |

Sources of the rows: `PropType` to `ExtractPublicPropTypes`, `ComponentCustomProperties` and `ComponentCustomProps` are from the Utility Types page ✅[^ut]; `InjectionKey` is from the Composition API guide ✅[^ca]; `ComponentInstance`, `GlobalComponents` and `GlobalDirectives` are from `component.ts` at `v3.5.47`, where `GlobalComponents` already lists `Teleport`, `Suspense`, `KeepAlive` and `BaseTransition` ✅[^comp].

## 3. How it works

### 3.1 From a type argument to runtime props (`@vue/compiler-sfc` at `v3.5.47`)

1. **Resolve the type to members.** The resolver handles type literals, interfaces, type aliases, union and intersection types (merged), mapped types and indexed access types. Of the built-in utility types it supports `Partial`, `Required`, `Readonly`, `Pick` and `Omit`, and `ReturnType` only in a limited way, for reference types ✅[^rt].
2. **Follow imports.** A relative import takes a fast path that joins the path and tries extensions; a module or aliased import uses full TypeScript resolution, which is only supported in Node: the browser build raises "Type import from non-relative sources is not supported in the browser build.". For that resolution the compiler finds the nearest `tsconfig.json`, loads it, and calls TypeScript's `resolveModuleName` with its compiler options ✅[^rt].
3. **Fall back to globals only on request.** A type name that is not found falls back to global scopes, which come only from the `globalTypeFiles` option; without file-system access that option throws "[vue/compiler-sfc] globalTypeFiles requires fs access." ✅[^rt]
4. **Infer a runtime type per prop.** Runtime type inference for one prop always fails softly: on error it returns an unknown type, meaning no runtime check ✅[^rt]. A prop whose inferred types contain that unknown type gets `type: null`, unless `Boolean` or `Function` is among them, in which case the unknown is dropped and `skipCheck` is set. Each prop is `required` unless it is optional in the type ✅[^dp].
5. **Emit the declaration.** At `v3.5.47` the compiler builds an object keyed by prop name. Outside production each entry has `type` and `required` (plus `skipCheck` and `default` when set); in production an entry is `{}` (or holds only its default), and keeps a `type` only for `Boolean` props, for `Function` props unless `withDefaults` is given a static defaults object that sets no default for that prop (so also when there is no `withDefaults` at all), and for custom elements, because, in the source's words, "production: checks are useless" ✅[^dp]. The guide describes the production output differently; see section 6.

### 3.2 How `vue-tsc` checks a project (`vue-tsc` 3.4.2)

1. `vue-tsc` runs TypeScript's `tsc` through Volar's `runTsc` with `.vue` added as a supported extension. It reads `vueCompilerOptions` from the `tsconfig` file `tsc` was given (or defaults from the current directory when there is none) and registers the Vue language plugin from `@vue/language-core`. Incremental build info is discarded when the `vue-tsc` version or the resolved `vueCompilerOptions` change ✅[^tsc]; the changelog lists this fix under 3.4.0 ✅[^cl].
2. Errors from `vue-tsc` and the IDE map back to the source code, unlike `ts-loader`, which checks code after the transform. With `lang="ts"`, template expressions are type-checked more strictly too ✅[^ov].

### 3.3 How the editor extension talks to TypeScript (3.x)

In language-tools 3.0.0 the VS Code extension communicates with `tsserver` by forwarding requests, and the hybrid mode configuration was removed ✅[^cl]. The history of Takeover Mode and Hybrid Mode is in section 6.

## 4. Worked examples

### 4.1 Props, emits and models

```vue
<script setup lang="ts">
const props = defineProps<{ foo: string; bar?: number }>()
const emit = defineEmits<{
  change: [id: number]      // 3.3+ named-tuple form
  update: [value: string]
}>()
</script>
```

- The type argument of `defineEmits` is either a type literal with call signatures (`(e: 'change', id: number): void`) or, since 3.3, a type literal whose keys are event names and whose values are tuple types of the extra parameters ✅[^ca].
- `defineModel<string>()` is `Ref<string | undefined>`; `defineModel<string>({ required: true })` is `Ref<string>`; `defineModel<string, 'trim' | 'uppercase'>()` types the modifiers as `Record<'trim' | 'uppercase', true | undefined>` ✅[^ss].
- `defineSlots<{ default(props: { msg: string }): any }>()` declares a `default` slot whose props are `{ msg: string }` ✅[^ca].

### 4.2 A generic component

```vue
<script setup lang="ts" generic="T extends string | number, U extends Item">
import type { Item } from './types'
defineProps<{ id: T; list: U[] }>()
</script>
```

The `generic` value works exactly like the parameter list between `<...>` in TypeScript: several parameters, `extends` constraints, default types and imported types. When a type cannot be inferred at the call site, the template comment `<!-- @vue-generic {import('@/api').Actor} -->` before the child passes it explicitly ✅[^ss].

### 4.3 Provide and inject with a typed key

```ts
import { provide, inject } from 'vue'
import type { InjectionKey } from 'vue'
const key = Symbol() as InjectionKey<string>
provide(key, 'foo')        // providing a non-string value is an error
const foo = inject(key)    // string | undefined
```

The guide recommends placing the key in a separate file so several components can import it. With a string key, `inject<string>('foo')` is `string | undefined`, and `inject<string>('foo', 'bar')` is `string` ✅[^ca].

### 4.4 Template refs and event handlers

- With Vue 3.5 and `@vue/language-tools` 2.1, in SFCs the type of a ref created by `useTemplateRef()` can be inferred automatically for static refs from the element or component its `ref` attribute is on; where it cannot (for example non-SFC usage or dynamic components), pass the type as the generic argument, for example `useTemplateRef<HTMLInputElement>('el')` ✅[^ca].
- For an imported component, the guide takes `InstanceType<typeof Foo>`; for a generic component such as `MyGenericModal`, `InstanceType` does not work and `ComponentExposed<typeof MyGenericModal>` from `vue-component-type-helpers` is used, after which `modal.value?.open('newValue')` type-checks ✅[^ca]. In the lab, `Generic.vue` (`generic="T"`, `defineExpose({ count: 1 })`) and a parent with `const g = useTemplateRef<ComponentExposed<typeof Generic>>('g')` and `const count: number | undefined = g.value?.count` gave no error with `vue-tsc` 3.4.2 ✅[^lab].
- An untyped handler parameter `function handleChange(event)` is implicitly `any`, an error under `"strict": true` or `"noImplicitAny": true`; the guide recommends `function handleChange(event: Event)` with `(event.target as HTMLInputElement).value` ✅[^ca].

### 4.5 A type error in a template

With `let x: string | number = 1`, the template `{{ x.toFixed(2) }}` is an error because `x` could be a string; the inline cast `{{ (x as number).toFixed(2) }}` works around it ✅[^ov].

A lab run of the same kind of error: `Parent.vue` declares `const n = ref<string>('a')` and its template has `<p>{{ n.toFixed(2) }}</p>` on line 13. With `vue-tsc` 3.4.2 and TypeScript 6.0.3, `npx vue-tsc --noEmit -p ts/tsconfig.json` printed one line and exited with code 2 ✅[^lab]:

```text
ts/src/Parent.vue(13,11): error TS2551: Property 'toFixed' does not exist on type 'string'. Did you mean 'fixed'?
```

The same project with `"strictTemplates": true` in `vueCompilerOptions` also reported `<Child msg="hi" unknown-prop="x" @unknown-event="() => {}" />`, for a child that declares only a `msg` prop and a `done` event: two `error TS2353: Object literal may only specify known properties` lines, for `'unknownProp'` and for `'onUnknownEvent'`. With `"strictTemplates": false` neither was reported ✅[^lab].

### 4.6 The `create-vue` scaffold

- `npm create vue@latest` creates a project; the README says `@latest` MUST NOT be omitted, otherwise npm may resolve a cached, outdated version; feature flags such as `--typescript` skip the prompts ✅[^cv].
- At tag `v3.20261210.0` the TypeScript template's `type-check` script is `vue-tsc --build`, and `build` runs `type-check` and `vite build` in parallel with `run-p`; its devDependencies are `@types/node ^26.6.11`, `npm-run-all2 ^9.1.0`, `typescript ~6.0.0` and `vue-tsc ^3.4.1` ✅[^cvpkg].
- `tsconfig.app.json` extends `@vue/tsconfig/tsconfig.dom.json`, includes `env.d.ts`, `src/**/*` and `src/**/*.vue`, maps `@/*` to `./src/*`, turns on `noUncheckedIndexedAccess` ("may have false positives"), and puts the `.tsbuildinfo` that `vue-tsc --build` writes under `node_modules/.tmp` ✅[^cvapp].
- The language-tools README's minimal setup installs `vue-tsc` and `typescript` as dev dependencies and runs `vue-tsc --noEmit` ✅[^lt].

### 4.7 Adding a global property

```ts
// src/global-properties.d.ts (any file tsconfig.json includes)
export {}
declare module 'vue' {
  interface ComponentCustomProperties {
    $translate: (key: string) => string
  }
}
```

This is the guide's working form; the same block without `export {}` "does not work, overwrites the original types" ✅[^oa]. In the lab, removing `export {}` from such a file made `vue-tsc` 3.4.2 print `error TS2305: Module '"vue"' has no exported member 'ref'.` and the same for `useTemplateRef`, at the `import` line of `Parent.vue` ✅[^lab].

### 4.8 What the SFC compiler emits for type-based props

A lab script compiled `<script setup lang="ts">` with `defineProps<{ foo: string; bar?: number; cb: () => void; b: boolean }>()` through `compileScript` of `@vue/compiler-sfc` 3.5.47 and printed the `props` option ✅[^lab]:

| `isProd` | Printed `props` option |
|---|---|
| `false` | `{ foo: { type: String, required: true }, bar: { type: Number, required: false }, cb: { type: Function, required: true }, b: { type: Boolean, required: true } }` |
| `true` | `{ foo: {}, bar: {}, cb: { type: Function }, b: { type: Boolean } }` |

The same script gave `{ a: { type: null, required: true } }` for `defineProps<{ a: C<string> }>()` with a conditional type `C`, and the error `[@vue/compiler-sfc] Unresolvable type: TSConditionalType` when the whole props type was `C<string>` ✅[^lab]. Both outputs match the rules in section 3.1 (steps 4 and 5) and the pitfall on complex types in section 6.

## 5. Reference & invariants

### 5.1 `tsconfig.json` options the guide names ✅[^ov]

| Option | Guide's wording |
|---|---|
| `isolatedModules: true` | Is set because Vite transpiles TypeScript with esbuild, one file at a time |
| `verbatimModuleSyntax` | A superset of `isolatedModules` and "a good choice, too"; it is what `@vue/tsconfig` uses |
| `strict: true` (or at least `noImplicitThis`) | You need it with the Options API for `this` to be type-checked; otherwise `this` is `any` |
| `paths` | A resolver alias in the build tool (such as `create-vue`'s `@/*`) you need to also configure here |
| `jsx: "preserve"`, `jsxImportSource: "vue"` | Set both to use TSX |
| Project References | `create-vue` uses them so code for different environments (app and test code) gets different globals |

### 5.2 `vueCompilerOptions` (in `tsconfig.json`, read by `vue-tsc` and the editor)

- The raw options accept `strictTemplates` (boolean), `target` (`'auto'`, `3`, `3.3`, `3.5`, `3.6`, `99` or a number) and `plugins` ✅[^lct].
- The resolved options include `strictVModel`, `strictCssModules`, `checkUnknownProps`, `checkUnknownEvents`, `checkUnknownDirectives` and `checkUnknownComponents` ✅[^lct].

### 5.3 Rules for the macros

- `defineProps` or `defineEmits` can only use either runtime declaration or type declaration: using both at the same time is a compile error ✅[^ss]; for `defineProps` the error reads "defineProps() cannot accept both type and non-type arguments at the same time. Use one or the other.". A second `defineProps` call raises "duplicate defineProps() call" ✅[^dp].
- Options passed to `defineProps` and `defineEmits` are hoisted to module scope, so they cannot reference local variables of the setup scope (a compile error), but may reference imported bindings ✅[^ss].
- Since 3.3 the type parameter may reference imported types and a limited set of complex types; a conditional type may be the type of a single prop but not of the entire props object. The props type may come from a relative import, a path alias or `node_modules`; the guide says this feature requires TypeScript to be a peer dependency of Vue ✅[^ca].
- `withDefaults`: its first argument must be a `defineProps` call, it only works with type-based `defineProps`, and its second argument is required ✅[^dp]. It type-checks the defaults and removes the optional flag from props that have a default; with it, defaults of mutable reference types (arrays, objects) should be wrapped in functions so each instance gets its own copy, which destructure defaults do not need ✅[^ca]. In 3.4 and below it is needed for defaults with type-based props; in 3.5+ destructure defaults work instead ✅[^ss].
- `defineSlots()` accepts only a type parameter, no runtime arguments; the first argument of each slot function types that slot's props; the return type is currently ignored ✅[^ss].
- When the props type is resolved, an interface whose `extends` base cannot be resolved raises "Failed to resolve extends base type" (during runtime type inference of a single prop the failure is silenced). The message says that if the code previously worked in 3.2, adding `/* @vue-ignore */` before the base (`interface Props extends /* @vue-ignore */ Base {}`) makes the compiler ignore that extend, and notes that both in 3.2 and with the ignore the base's properties are treated as fallthrough attrs at runtime ✅[^rt].

### 5.4 Typing the Composition API ✅[^ca]

| Call | Type the guide gives |
|---|---|
| `ref(2020)` | `Ref<number>` (inferred from the initial value) |
| `ref<string \| number>('2020')` | `Ref<string \| number>` (the generic overrides the inference) |
| `ref<number>()` (no initial value) | `Ref<number \| undefined>` |
| `reactive({ title: 'Vue 3 Guide' })` | `{ title: string }`; to type it explicitly, annotate the variable with an interface |
| `computed(() => count.value * 2)` | `ComputedRef<number>`; `computed<number>(...)` sets the type explicitly |
| `inject(key)` with `key: InjectionKey<string>` | `string \| undefined`; with a string key and a default, `inject<string>('foo', 'bar')` is `string` |
| Template ref before 3.5: `ref<HTMLInputElement \| null>(null)` | Access it with optional chaining or a type guard for strict type safety: it is `null` until mount and again after `v-if` unmounts the element |

### 5.5 Augmentation rules

- An augmentation may go in a `.ts` file or a project-wide `*.d.ts` file that `tsconfig.json` includes; for library and plugin authors this file should be specified in the `types` property of `package.json`. The file must be a TypeScript module: at least one top-level `import` or `export`, even just `export {}`; outside a module the declaration overwrites Vue's types instead of augmenting them ✅[^oa].
- A global directive is typed by adding a `v`-prefixed key (for example `vHighlight`) to `GlobalDirectives` ✅[^ca].

## 6. Trade-offs, pitfalls & misconceptions

**Misconception: "The Vite build catches type errors."** Wrong: with Vite the dev server and the bundler only transpile and do no type-checking; the guide relies on the IDE and on `vue-tsc` for that ✅[^ov]. The `create-vue` template runs `vue-tsc --build` as `type-check` inside `build` ✅[^cvpkg]. Harm: type errors are not caught by the build itself. Do instead: keep a `vue-tsc --build` (or `--noEmit`) step in the build or in CI.

**Misconception: "Only types declared in the current file can be used in `defineProps`."** A commenter on core issue #8612 (Rank 6) wrote "You can only use the current file's type or interface at present." Wrong since 3.3: imported and a limited set of complex types are supported ✅[^ss], and a Vue member answered in the same thread that external imported types are supported in 3.3 and that global types need `script.globalTypeFiles` in the Vite plugin's options. Harm: on Vue 3.3.4 a global interface from a `.d.ts` that was not imported failed the `vite build` with "[@vue/compiler-sfc] Unresolvable type reference or unsupported built-in utility type", while the editor showed no error for the same type. Do instead: import the type explicitly (the reporter's workaround) or list the file in `globalTypeFiles` ✅[^i8612].

**Pitfall: complex types and silent loss of runtime checks.** Any type node the resolver does not handle raises "Unresolvable type: <node type>", so a conditional type for the whole props object fails the compile. For a single prop the same type compiles, but the prop gets no runtime check, because per-prop inference fails softly ✅[^rt].

**Pitfall: TypeScript missing for imported types.** A module or aliased import in a props type needs TypeScript, and which error a missing TypeScript produces depends on whether a TypeScript loader was registered with the compiler's `registerTS()` (marked `@private` in the source). With no loader registered, the import fails with "Failed to resolve import source … TypeScript is required as a peer dep for vue in order to support resolving types from module imports." With a loader registered, a "Cannot find module" error while loading TypeScript becomes "Failed to load TypeScript, which is required for resolving imported types. Please make sure "TypeScript" is installed as a project dependency.", and any other load failure "Failed to load TypeScript for resolving imported types." ✅[^rt]. A relative import takes the fast path instead (section 3.1, step 2): in the lab, with `@vue/compiler-sfc` 3.5.47 given only an `fs` option, a props type imported from `./types` compiled to the same props before and after `registerTS` ✅[^lab]. The `<script setup>` API page words it as imported types being resolved provided TypeScript is installed as a peer dependency ✅[^ss]. A resolver alias set in the build tool must also be configured for TypeScript in `compilerOptions.paths` ✅[^ov].

**Misconception: "`reactive<T>()` is the way to type a reactive object."** The guide does not recommend the generic argument of `reactive()`, because the returned type, which unwraps nested refs, differs from the generic argument type; that mismatch is the harm. Do instead: annotate the variable, `const book: Book = reactive(...)` ✅[^ca].

**Misconception: "An `InjectionKey<T>` makes `inject()` return `T`."** It returns `T | undefined`. Harm: the value can be `undefined` at runtime, because nothing guarantees that a provider supplies it. Do instead: pass a default, or cast only when you are sure the value is always provided ✅[^ca].

**Pitfall: destructured props before 3.5, and `withDefaults` with destructure.** Before 3.5 a `watchEffect` reading a prop destructured from `defineProps` ran only once; in 3.5+ the compiler rewrites it to `props.foo` and it re-runs ✅[^ss]. Combining `withDefaults` with destructuring makes the compiler warn that `withDefaults()` is unnecessary and that reactive destructure will be disabled ✅[^dp].

**Pitfall: a `defineModel` default the parent never sets.** If the parent passes no value, parent and child can desynchronize: in the guide's example the parent's `myRef` is `undefined` while the child's model is `1` ✅[^ss].

**Disagreement: what production props look like.** The `<script setup>` API page (Rank 1, living) says that in prod mode the compiler generates the array format declaration, so `foo` and `bar` compile into `['foo', 'bar']` ✅[^ss]. The source at tag `v3.5.47` (Rank 1) builds an object with one entry per prop instead (section 3.1, step 5). This doc follows the source, because it is read at the version the doc applies to. Observation: in the lab, `@vue/compiler-sfc` 3.5.47 with `isProd: true` printed the object form, `{ foo: {}, bar: {}, cb: { type: Function }, b: { type: Boolean } }` (section 4.8) ✅[^lab].

**Misconception: "An augmentation file only needs `declare module`."** Without a top-level `import` or `export` the file is not a module and overwrites the original types ✅[^oa]. Harm, from a 2021 Vite discussion (Rank 6): adding `declare module '@vue/runtime-core'` to a non-module `vue-shims.d.ts` broke the build with TS2305, "has no exported member 'defineComponent'"; moving it to its own file with `export {}` fixed it ✅[^vite2164].

**Misconception: "Augment `@vue/runtime-core`."** Nuxt's 3.13 release post (Rank 1) says the ecosystem long augmented `@vue/runtime-core`, which breaks the types of projects that augment `vue`, the "officially recommended and documented way" for `ComponentCustomProperties`, `GlobalComponents` and similar interfaces; every library had to switch. Do instead, per the post: augment `vue`; its workaround for libraries not yet updated is a root `declarations.d.ts` whose `@vue/runtime-core` interfaces extend the ones imported from `vue` ✅[^nuxt].
⚖️ open conflict (two Rank 1 sources): the guide's augmentation examples declare the interfaces in `declare module 'vue'` ✅[^ut], while the doc comments of `GlobalComponents` and `GlobalDirectives` at `v3.5.47` show `declare module '@vue/runtime-core'` ✅[^comp]. Observation: in the lab, `vue-tsc` 3.4.2 accepted `{{ $myGlobal }}` in a template with a `ComponentCustomProperties` augmentation in `declare module 'vue'` alone, and again with it in `declare module '@vue/runtime-core'` alone ✅[^lab]. One project checks with either form; that does not settle the guidance, nor Nuxt's point about projects that mix both.

**Misconception: "Use Takeover Mode" (advice from the 1.x era).** Language-tools 2.0.0 (2024-03-02) deprecated Takeover Mode, moved TypeScript support from the Vue language server to the TypeScript plugin, and warns when the built-in TypeScript extension is disabled or the "TypeScript Vue Plugin" extension is installed. 2.0.7 then disabled Hybrid Mode by default behind `vue.server.hybridMode` ✅[^cl2], and 3.0.0 removed the hybrid mode configuration altogether, forwarding requests to `tsserver` instead ✅[^cl]. Harm, as the changelog states it: the extension warns about both of those setups. Do instead: keep VS Code's built-in TypeScript extension enabled and do not install the "TypeScript Vue Plugin" extension.

**Pitfall: a TypeScript release that `vue-tsc` does not yet support.** With `vue-tsc` 2.1.10, updating to TypeScript 5.7.2 crashed it with "Search string not found"; a commenter traced it to `@volar/typescript` patching `tsc` code that changed in 5.7. Users pinned TypeScript 5.6.x, and the fix shipped in `vue-tsc` 2.2.0 ✅[^i5018]. Do instead: upgrade `typescript` and `vue-tsc` together; the README installs them side by side as dev dependencies (section 4.6).

**Pitfall: Vetur, and the extension's name.** The guide says the Vue - Official extension replaces Vetur, the Vue 2 extension, and that Vetur should be disabled in Vue 3 projects if it is installed; it spells the extension "Vue - Official" ✅[^ov]; the extension's own changelog set the display name to "Vue (Official)" in 3.0.0 ✅[^cl], which is the name to search for.

## References

- [TypeScript with Vue: Overview](https://vuejs.org/guide/typescript/overview.html) — Vue team, living. Rank 1. Backs: Summary, §1, §3.2, §4.5, §5.1, §6 (Vite, aliases, Vetur, name). [^ov]
- [TypeScript with Composition API](https://vuejs.org/guide/typescript/composition-api.html) — Vue team, living. Rank 1. Backs: §1, §2, §4.1, §4.3, §4.4, §5.3, §5.4, §6. [^ca]
- [SFC `<script setup>`](https://vuejs.org/api/sfc-script-setup.html) — Vue team, living. Rank 1. Backs: Summary, §1, §2.2, §3.1, §4.1, §4.2, §5.3, §6. [^ss]
- [Utility Types](https://vuejs.org/api/utility-types.html) — Vue team, living. Rank 1. Backs: §2.3, §6 (open conflict). [^ut]
- [TypeScript with Options API](https://vuejs.org/guide/typescript/options-api.html) — Vue team, living. Rank 1. Backs: §4.7, §5.5, §6. [^oa]
- [vuejs/language-tools at v3.4.2 (README)](https://github.com/vuejs/language-tools/tree/v3.4.2) — Vue team, 2026. Rank 1. Backs: §1, §2.1, §4.6, §6. [^lt]
- [language-tools CHANGELOG.md at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/CHANGELOG.md) — Vue team, 2026. Rank 1. Backs: §2.1, §3.2, §3.3, §6. [^cl]
- [language-tools changelogs/CHANGELOG-v2.md at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/changelogs/CHANGELOG-v2.md) — Vue team, 2024. Rank 1. Backs: §6 (Takeover and Hybrid Mode). [^cl2]
- [language-core/lib/types.ts at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/packages/language-core/lib/types.ts) — Vue team, 2026. Rank 1. Backs: §5.2. [^lct]
- [tsc/index.ts at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/packages/tsc/index.ts) — Vue team, 2026. Rank 1. Backs: §3.2. [^tsc]
- [compiler-sfc/src/script/resolveType.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/resolveType.ts) — Vue team, 2026. Rank 1. Backs: §3.1, §5.3, §6. [^rt]
- [compiler-sfc/src/script/defineProps.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/defineProps.ts) — Vue team, 2026. Rank 1. Backs: §3.1, §5.3, §6. [^dp]
- [runtime-core/src/component.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/component.ts) — Vue team, 2026. Rank 1. Backs: §2.3, §6. [^comp]
- [Volar: a New Beginning](https://volarjs.dev/blog/volar-a-new-beginning/) — Volar.js team, 2023. Rank 1. Backs: §2.1. [^volar]
- [create-vue README](https://github.com/vuejs/create-vue) — Vue team, living. Rank 1. Backs: §4.6. [^cv]
- [create-vue template/config/typescript/package.json at v3.20261210.0](https://github.com/vuejs/create-vue/blob/v3.20261210.0/template/config/typescript/package.json) — Vue team, 2026. Rank 1. Backs: §4.6, §6. [^cvpkg]
- [create-vue template/tsconfig/base/tsconfig.app.json at v3.20261210.0](https://github.com/vuejs/create-vue/blob/v3.20261210.0/template/tsconfig/base/tsconfig.app.json) — Vue team, 2026. Rank 1. Backs: §4.6. [^cvapp]
- [Nuxt 3.13](https://nuxt.com/blog/v3-13) — Nuxt team, 2024. Rank 1. Backs: §6 (augmenting `vue`). [^nuxt]
- [vuejs/core issue #8612](https://github.com/vuejs/core/issues/8612) — issue reporter and commenters, 2023. Rank 6. Backs: §6 (types outside the current file). [^i8612]
- [vuejs/language-tools issue #5018](https://github.com/vuejs/language-tools/issues/5018) — issue reporter and commenters, 2024. Rank 6. Backs: §6 (TypeScript 5.7 crash). [^i5018]
- [vitejs/vite discussion #2164](https://github.com/vitejs/vite/discussions/2164) — discussion participants, 2021. Rank 6. Backs: §6 (non-module augmentation). [^vite2164]
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64; `@vue/compiler-sfc` 3.5.47, `vue-tsc` 3.4.2, TypeScript 6.0.3, `vue-component-type-helpers` 3.4.2). Local artifact. Script `research/vue/lab-2026-12-16/src/sfc-types.mjs`, output `out/sfc-types.txt`: type-based props with `isProd` false and true, a type imported from `./types` before and after `registerTS`, conditional types. Project `research/vue/lab-2026-12-16/ts/` run with `npx vue-tsc --noEmit -p ts/tsconfig.json`: `out/vue-tsc-strictTemplates-false.txt` (TS2551 only; the `ComponentExposed` ref and `$myGlobal` with `declare module 'vue'` gave no error), `out/vue-tsc-strictTemplates-true.txt` (adds TS2353 for `unknownProp` and `onUnknownEvent`), `out/vue-tsc-augment-without-export.txt` (TS2305 for `ref` and `useTemplateRef`), `out/vue-tsc-augment-runtime-core.txt` (`$myGlobal` with `@vue/runtime-core` only: TS2551 only). Backs: §4.4, §4.5, §4.7, §4.8, §6. [^lab]

## Related

- `knowledge/js-runtime/node-type-stripping.md` — `verbatimModuleSyntax` and erasable-only syntax.
- `knowledge/js-runtime/enums-and-literal-unions.md` — `isolatedModules` and `const enum`.
- `knowledge/javascript/best-practices/browser-component-frameworks.md` — framework-neutral component practices.
- Planned sibling docs of this topic (written by other runs): `knowledge/vue/components/props-emits-and-v-model.md`, `knowledge/vue/components/slots-and-provide-inject.md`, `knowledge/vue/reactivity/refs-and-reactive-proxies.md`.
