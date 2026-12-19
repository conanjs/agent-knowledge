# Plan: Vue and TypeScript (run 4 of the Vue research plan)

Written 2026-12-16 by the research orchestrator. Status: **waiting for V's approval** (the topic plan `research/vue/research-plan.md` §5 run 4 was approved on 2026-12-16; this plan stays inside it).

## Question

How does Vue 3.5 (stable 3.5.47; 3.6.0-rc.19 only where it changes behaviour) support TypeScript: the type checker `vue-tsc` (3.4.2 on 2026-12-16) and the Vue language tools behind it, the `tsconfig` settings the guide requires, type-based `defineProps` / `defineEmits` / `defineModel` / `defineSlots`, generic components (the `generic` attribute of `<script setup>`), typing `ref`, `reactive`, `computed`, provide/inject (`InjectionKey`), template refs and event handlers, global component and global property augmentation, and the limits on imported and complex types in compiler macros?

Source code claims cite `github.com/vuejs/core` at tag `v3.5.47` (mainly `packages/compiler-sfc/src/script/resolveType.ts`, `defineProps.ts`, `defineEmits.ts`, `defineModel.ts`, `packages/runtime-core/src/apiInject.ts`, `componentPublicInstance.ts`) and `github.com/vuejs/language-tools` at its latest release tag (the worker confirms the tag that ships `vue-tsc` 3.4.2).

## Sub-questions per profile

| Profile | Sub-question: what it must find |
|---|---|
| `taxonomy` | The official names and what each is not: Vue Language Tools, Volar / Volar.js, the `Vue (Official)` VS Code extension, `vue-tsc`, `@vue/language-server`, the TypeScript plugin (`@vue/typescript-plugin`), "Take Over Mode" (and that it is gone); "type-based declaration" vs "runtime declaration"; compiler macros (`defineProps`, `defineEmits`, `defineModel`, `defineSlots`, `withDefaults`); "generic component"; `InjectionKey`; `ComponentCustomProperties`, `GlobalComponents`, `ComponentCustomProps` (global augmentation); the utility types (`PropType`, `MaybeRef`, `MaybeRefOrGetter`, `ExtractPropTypes`, `ExtractPublicPropTypes`, `ComponentInstance`). |
| `ground-truth` | The mechanism and exact rules from vuejs.org and the source at `v3.5.47` / the language-tools tag: which `tsconfig` options the guide requires or recommends (`isolatedModules`, `verbatimModuleSyntax`, `strict`, `jsx`/`jsxImportSource`, `types`, project references) and with which modal verb; how `vue-tsc` type-checks `.vue` files (virtual TypeScript code) and its CLI flags (`--noEmit`, `--build`, declaration emit); how the SFC compiler turns a type argument into runtime props/emits (`resolveType`), which types it can resolve (relative imports, aliases via `tsconfig` paths, `node_modules` types, unions, intersections, mapped and indexed types) and which it cannot (conditional types, complex generics, global types without config), with the error it raises; the typing signatures of `ref`, `reactive`, `computed`, `provide`/`inject`, `useTemplateRef`, `defineModel`, `defineSlots`; the `generic` attribute's syntax and its constraints. |
| `practitioner` | Worked examples with real input and output: the guide's typed component examples; `generic="T extends ..."` components; an `InjectionKey<T>` shared between provider and consumer; typing a template ref to a child component (`InstanceType<typeof Comp>`, `ComponentExposed`, `useTemplateRef`); typing a DOM event handler (`(event: Event)` and the `target` cast); a `vue-tsc --noEmit` / `vue-tsc --build` script in a Vite project (`create-vue` tsconfig layout: `tsconfig.app.json`, `tsconfig.node.json`); global augmentation of `ComponentCustomProperties` in a `.d.ts`; maintainers' release notes for the `vue-tsc` 2.x → 3.x changes. |
| `pitfall` | Misconceptions and failure modes: reactive props destructure and defaults (`withDefaults` vs destructure defaults), `reactive()` generic argument discouraged (unwrapping mismatch), a `ref` that unwraps differently than its declared type, `inject` returning `T \| undefined`, template ref typed `null` before mount, imported/complex types in `defineProps` failing at compile time ("Unresolvable type reference"), augmentation files that silently do nothing (a missing `export {}` turns the file into a global script), `vue-tsc` version mismatch with the editor extension or with TypeScript, Take Over Mode advice that is out of date; each with the guide's warning or the issue and the version that fixed it. |

Terms the `taxonomy` worker returns are checked against Rank 1 or 3 facts before the other three workers start (orchestrator step 2).

## Out of scope

- How props, emits, `v-model`, slots, provide/inject and template refs behave at runtime: run 2 (`components/`). This doc covers only their types and links there.
- How `ref`, `reactive` and `computed` track and trigger: run 1 (`reactivity/`). This doc covers only their type signatures and unwrapping at the type level.
- Render functions and JSX/TSX beyond the `tsconfig` `jsx` options: run 3 (`rendering/`).
- Typed routes (Vue Router 5) and typing Pinia stores: run 6 (`router-and-state/`).
- The Options API's typing (`defineComponent` with `data`/`methods`): one paragraph at most, as the guide covers it on its own page; no worked examples.
- Vite configuration and `@vitejs/plugin-vue` options: `knowledge/vite/` (sibling session; not present in this worktree on 2026-12-16, linked by path only).
- TypeScript itself (generics, `strict`, module resolution) beyond what Vue requires; editor setup for IDEs other than VS Code beyond a pointer.

Docs in `knowledge/` that already cover part of it (linked from `## Related`, not repeated):
- `knowledge/js-runtime/node-type-stripping.md` — `verbatimModuleSyntax` and erasable-only syntax.
- `knowledge/js-runtime/enums-and-literal-unions.md` — `isolatedModules` and `const enum`.
- `knowledge/javascript/best-practices/browser-component-frameworks.md` — framework-neutral component practices.
- Sibling Vue runs (written in parallel, linked by their planned paths): `knowledge/vue/components/props-emits-and-v-model.md`, `knowledge/vue/components/slots-and-provide-inject.md`, `knowledge/vue/reactivity/refs-and-reactive-proxies.md`.

## Settings

- Doc `topic:` `vue/typescript`. Note: `knowledge/vue/` does not exist yet; the topic plan creates it when the first verified deep dive is promoted. The doc stays in `RUN/doc.md` until then.
- `MODE`: `full-verified`. `CAP`: 4 sources per profile.
- Seeds (workers confirm and rank each; vuejs.org and the `vuejs/*` repositories at a tag are tier B, Rank 1):

| Profile | Seeds |
|---|---|
| `taxonomy` | https://vuejs.org/guide/typescript/overview.html, https://github.com/vuejs/language-tools |
| `ground-truth` | https://vuejs.org/guide/typescript/composition-api.html, https://vuejs.org/api/sfc-script-setup.html, https://vuejs.org/api/utility-types.html, https://github.com/vuejs/core/tree/v3.5.47/packages/compiler-sfc/src/script, https://github.com/vuejs/language-tools (at its latest release tag) |
| `practitioner` | https://vuejs.org/guide/typescript/composition-api.html, https://vuejs.org/guide/typescript/overview.html, https://github.com/vuejs/language-tools (releases / CHANGELOG) |
| `pitfall` | https://vuejs.org/guide/typescript/overview.html, https://vuejs.org/api/sfc-script-setup.html, https://github.com/vuejs/language-tools (issues, CHANGELOG) |

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| 4 workers | 4 × ~135k (measured at CAP 4) | ~540k |
| Judge, round 1 | ~80 claims × ~2,600 | ~210k |
| Patch rounds (0–2) | 0–2 × ~210k | 0–420k |
| Orchestrator (reading passages, writing, checks) | measured on earlier runs | ~250k |
| **Total** | | **~1.0M (up to ~1.4M with 2 patch rounds)** |

Probes: no `node24` probe can import `vue` (no network in the harness); behaviour that needs Vue or `vue-tsc` to run is left to the topic's lab (`research/vue/lab-2026-12-16/`, topic plan §6), not to this run.
