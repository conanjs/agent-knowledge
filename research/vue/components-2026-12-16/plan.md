# Plan: Vue components with the Composition API and `<script setup>`

Run: `research/vue/components-2026-12-16` · Written 2026-12-16 · Topic plan: `research/vue/research-plan.md` section 5, run 2 · Status: **approved 2026-12-16** (caller: `APPROVED: yes`, `CAP: 5`, within `research/vue/research-plan.md` section 5, run 2)

## Question

How do Vue 3.5 components work with the Composition API and `<script setup>`: what `setup()` is and how `<script setup>` compiles into it; props (including reactive props destructure, new in 3.5), emits, `defineModel` and `v-model`, attribute fallthrough, slots (default, named, scoped), provide/inject, lifecycle hooks and their order, template refs (`useTemplateRef`), composables, async components (`defineAsyncComponent`), and the built-in components `KeepAlive`, `Teleport` (with `defer`), `Suspense` and `Transition`? For each: the mechanism, the rules a user must follow (with the source's MUST / SHOULD / may), a worked example, and what goes wrong.

Version: `vue` 3.5.47 (stable). 3.6.0-rc.19 is a release candidate: mentioned only where a saved page says it changes component behaviour. Source code claims cite `github.com/vuejs/core` at tag `v3.5.47`.

## Sub-questions per profile

`CAP` is 5 (20 sources at most), raised from 4 at approval. Seeds are split so that no page is saved twice, and each profile gets the pages that fit its job. A worker may replace a seed with a better page for its sub-question, never with a page another profile holds.

| Profile | Sub-question: what it must find | Seeds (5) |
|---|---|---|
| `taxonomy` | Vue's own names and what each is not: component, Single-File Component (SFC), `setup()` vs `<script setup>`, compiler macro (`defineProps`, `defineEmits`, `defineModel`, `defineExpose`, `defineOptions`, `defineSlots`, `withDefaults`), prop vs fallthrough attribute (`$attrs`), emitted event vs native event, default / named / scoped slot and slot props, provide / inject and injection key, each lifecycle hook's name (including `onActivated`/`onDeactivated`, `onErrorCaptured`, `onServerPrefetch`), template ref, composable (vs mixin, vs renderless component), async component, and the built-in components `KeepAlive`, `Teleport`, `Suspense`, `Transition` (with their props) | vuejs.org/guide/essentials/component-basics.html; vuejs.org/api/sfc-script-setup.html; vuejs.org/api/built-in-components.html *(added by this plan)*; vuejs.org/api/composition-api-lifecycle.html *(added)*; vuejs.org/guide/essentials/lifecycle.html (lifecycle diagram, hook order, register-synchronously rule) |
| `ground-truth` | The exact mechanism and rules: one-way data flow and prop validation; reactive props destructure (how the compiler rewrites access to `props.x`, default values, passing a destructured prop to a function or `watch`); `defineEmits` declaration and validation; how `defineModel` compiles to a `modelValue` prop plus an `update:modelValue` event, named models and modifiers; `provide`/`inject` (default values, injection keys, reactivity, `app.provide`); each rule's modal verb as the page has it | vuejs.org/guide/components/props.html; vuejs.org/guide/components/events.html; vuejs.org/guide/components/v-model.html; vuejs.org/guide/components/provide-inject.html; github.com/vuejs/core at tag `v3.5.47` (e.g. `packages/runtime-core/src/renderer.ts` and `apiLifecycle.ts`) to settle the parent/child lifecycle-hook order, or another source file where a claim needs it |
| `practitioner` | Worked examples with real inputs and outputs: `Transition` enter/leave classes and modes, scoped slots and renderless components, a composable (`useMouse`, `useFetch`) with its input as ref/getter (`toValue`), template refs with `useTemplateRef` (3.5) and refs inside `v-for`, `defineAsyncComponent` with loading and error components | vuejs.org/guide/components/slots.html; vuejs.org/guide/reusability/composables.html; vuejs.org/guide/essentials/template-refs.html *(added)*; vuejs.org/guide/components/async.html *(added)*; vuejs.org/guide/built-ins/transition.html |
| `pitfall` | Misconceptions and failure modes: fallthrough attributes on a multi-root component and `inheritAttrs: false`; `KeepAlive` `include`/`exclude` matching on the component `name` and `max`; `Teleport` targets that must exist at mount and what `defer` (3.5) changes; `Suspense` being experimental and its resolve and fallback rules; lifecycle hooks registered asynchronously; destructuring props and losing reactivity before 3.5; the guide's warnings and caveats, and vuejs/core issues with the version that fixed them | vuejs.org/guide/components/attrs.html; vuejs.org/guide/built-ins/keep-alive.html; vuejs.org/guide/built-ins/teleport.html; vuejs.org/guide/built-ins/suspense.html; fifth slot: the worker's pick (a vuejs/core issue with the version that fixed it, or a caveat page not held by another profile) |

Left to run 7: blog.vuejs.org/posts/vue-3-5 (what 3.5 added).

## Out of scope, and what already covers part of it

Out of scope (each mentioned at most in one line, linked by path):
- TypeScript typing of components (type-based `defineProps`/`defineEmits`/`defineSlots`, generic components, `InjectionKey`): run 4, `knowledge/vue/typescript/`.
- Reactivity internals (`ref`, `reactive`, `watch`, `nextTick`): run 1, `knowledge/vue/reactivity/`.
- Template compiler, virtual DOM, render functions and JSX, Vapor mode: run 3, `knowledge/vue/rendering/`.
- SSR and hydration, lazy hydration of async components, `onServerPrefetch` beyond its name, `useId`: run 5, `knowledge/vue/ssr/`.
- What changed in each release: run 7, `knowledge/vue/versions-and-migration.md`.
- The Options API beyond naming its counterpart, custom directives, plugins, `TransitionGroup` in depth, Vue Router and Pinia, testing.
- The lifecycle order between a parent and its children, if neither the lifecycle guide nor the source at `v3.5.47` settles it: listed in the report as a lab candidate (`research/vue/lab-2026-12-16/`), not written.

Already in `knowledge/`, linked from `## Related` instead of repeated:
- `knowledge/javascript/browser/web-components.md` — native custom elements, shadow DOM and `<slot>` (the guide says Vue's slots are modelled on the Web Components slot element).
- `knowledge/javascript/modules/es-modules.md` — dynamic `import()`, the loader behind `defineAsyncComponent`.
- `knowledge/javascript/misc/proxy-eval-currying-and-reference-type.md` — `Proxy`, the base of the reactive `props` object.
- `knowledge/javascript/best-practices/browser-component-frameworks.md` — React's `lazy` and `<Suspense>`, the counterparts for a reader who knows React.

No `knowledge/vue/` doc exists yet (sibling runs write their own subtopics today).

## Doc settings

| Setting | Value |
|---|---|
| `topic:` | `vue/components` (folder created when V promotes the doc, per `research/vue/research-plan.md` section 3; no `knowledge/vue/` folder exists yet) |
| Doc | `RUN/doc.md`, promoted as `knowledge/vue/components/components-deep-dive.md` |
| `MODE` | `full-verified` |
| `CAP` | 5 sources per profile (20 at most) |
| Seeds | per profile, in the table above |
| ✅ claims | at most 80 |
| Probes | none expected: the harness's `node24` runtime has no network and cannot import `vue`; behaviour the pages do not settle goes to the topic lab |

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| 4 workers | 4 × ~165k (~135k measured at `CAP` 4, plus ~30k for the fifth source) | ~660k |
| Judge, round 1 | ~80 claims × ~2,600 | ~210k |
| Judge, patch rounds 2–3 (only if FAIL) | 0–2 × ~210k | 0–420k |
| Orchestrator (reading passages, writing, scripts) | measured range from earlier runs | ~250k |
| **Total** | | **~1.1M (one judge round) to ~1.5M (two patch rounds)** |

## Risks

- **Wide scope for 20 sources.** Parts no saved page covers are left out and listed in the report.
- **Docs track the latest release.** A vuejs.org page may describe 3.6 behaviour; the doc says which version a page describes when it differs from 3.5.47.
