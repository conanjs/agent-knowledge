---
schema: knowledge-doc/v1
type: concept
topic: vue/components
status: verified
applies-to: ["Vue 3.5.47 (runtime-core source at tag v3.5.47; dev build in the lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, lifecycle-hooks, onmounted, onupdated, onunmounted, onbeforemount, hook-order, template-refs, usetemplateref, defineexpose, keepalive, scheduler]
derived-from: [vue/components/components-deep-dive.md]
ranked-sources: true
---

# Lifecycle hooks and template refs

## Summary
**TL;DR:** Lifecycle hooks such as `onMounted()` attach a callback to the component instance that is active while `setup()` runs, so they must be registered synchronously during setup ✅[^lifecycle-guide][^lifecycle-api]. A parent's `beforeMount` runs before its children are created, and its `mounted` runs after theirs, because the renderer calls `beforeMount` hooks directly but queues `mounted` hooks until after the subtree is patched ✅[^renderer][^lab]; a parent's `updated` hook is called after its children's ✅[^lifecycle-api]. A template ref fills a ref with the element or child instance after the first render, so it is `null` until mount ✅[^glossary][^template-refs].
**Use this when:** code needs the DOM, a child must be ready before the parent acts, cleanup must run on unmount, you read an element or a child component through `ref`, or a hook silently never fires.
**Not this doc:** how `setup()` itself is compiled → `vue/components/script-setup-and-composition-api.md`; `onActivated` with `KeepAlive` → `vue/components/built-in-components.md`; `onServerPrefetch` and SSR → `vue/ssr/`.

## Problem
Code that touches the DOM in `setup()` finds no elements yet: before mount, the component has reactive state but no DOM nodes ✅[^lifecycle-api]. A hook registered after a delay, or after an `await` in an explicit `async setup()`, is attached to no component and does not run ✅[^lifecycle-guide][^src-lifecycle] (`<script setup>` restores the instance after an `await`: see Edge cases). And code that assumes a parent is mounted before its children, or that mutates state in `updated`, gets the wrong order or an update loop ✅[^lifecycle-api].

## Mental model
**Analogy:** a general contractor building a house with sub-contractors. The contractor announces the start (`beforeMount`), each sub-contractor in turn starts their room (children's `setup` and `beforeMount`), the rooms are signed off in the same order once all are built (children's `mounted`), and only then does the contractor sign off the whole house (`mounted`). Demolition mirrors it: the contractor gives notice first (`beforeUnmount`), the rooms come down, and the contractor files the final paper last (`unmounted`).

**Artifact:** the order Vue 3.5.47 printed in the lab for a parent with two children, `ChildA` and `ChildB` ✅[^lab]:
```text
mount:   Parent:setup > Parent:beforeMount > ChildA:setup > ChildA:beforeMount > ChildB:setup > ChildB:beforeMount > ChildA:mounted > ChildB:mounted > Parent:mounted
update (prop of ChildA): Parent:beforeUpdate > ChildA:beforeUpdate > ChildA:updated > Parent:updated
unmount: Parent:beforeUnmount > ChildA:beforeUnmount > ChildB:beforeUnmount > ChildA:unmounted > ChildB:unmounted > Parent:unmounted
```

## How it works
Three actors take part:
- **Your `setup()` code** — its job: register callbacks, via `onMounted()` and the other `on…()` functions.
- **The renderer** (`renderer.ts`) — its job: create, patch and remove a component's DOM, via its render effect `componentUpdateFn` and `unmountComponent`.
- **The scheduler** (`scheduler.ts`) — its job: run queued component updates, then the queued post-render callbacks, via `flushJobs`.

1. **Registration.** Vue associates a hook with the current active component instance, so hooks must be registered synchronously during setup; the call may sit in an external function as long as the call stack is synchronous and starts in `setup()` ✅[^lifecycle-guide]. In the source, each hook is appended to a per-type array on the instance, and runs with dependency tracking paused and the owning instance set as current ✅[^src-lifecycle]. With no active instance, the development build warns that lifecycle injection APIs can only be used during `setup()`, and that with `async setup()` they must be registered before the first `await` ✅[^src-lifecycle].
2. **Mount.** On the first run of `componentUpdateFn`, the renderer calls the component's `beforeMount` hooks directly (`invokeArrayFns(bm)`) ✅[^renderer], then renders and patches the subtree, which mounts the child components inside this same call ✅[^renderer]. The `mounted` hooks are not called there: they are queued as a post-render effect (`queuePostRenderEffect(m, parentSuspense)`) after the subtree patch ✅[^renderer]. So each child queues its `mounted` while the parent is still patching, and the parent queues its own afterwards, which matches the lab order ✅[^renderer][^lab].
3. **What "mounted" means.** A component counts as mounted once all its synchronous child components are mounted (not async components or components inside `<Suspense>` trees) and its own DOM tree is inserted into the parent container ✅[^lifecycle-api].
4. **Update.** An update starts from the component's own state change or from the parent's patch reaching it ✅[^renderer]; in the second case the renderer runs the child's update effect synchronously inside the parent's patch ✅[^renderer]. `beforeUpdate` hooks are called directly before the re-render, and `updated` hooks are queued as a post-render effect ✅[^renderer]. A parent's `updated` hook is called after its children's ✅[^lifecycle-api].
5. **Scheduling.** The main job queue is sorted by job id so that components update from parent to child, since a parent is created first and has the smaller id ✅[^scheduler]. `flushJobs` runs that queue first and then the post-flush callbacks, which include the queued `mounted` and `updated` hooks ✅[^scheduler].
6. **Unmount.** `unmountComponent` calls `beforeUnmount` hooks directly, unmounts the subtree (and with it the children), then queues the `unmounted` hooks as a post-render effect ✅[^renderer]. A component counts as unmounted once all its children are unmounted and its reactive effects (the render effect, and computed properties and watchers created in `setup()`) are stopped ✅[^lifecycle-api].
7. **The hooks:**

   | Hook | Runs | Note |
   |---|---|---|
   | `onBeforeMount` | Before the first render | Reactive state is set up; no DOM nodes yet ✅[^lifecycle-api] |
   | `onMounted` | After mount (step 3) | Not called during server-side rendering (SSR) ✅[^lifecycle-api] |
   | `onBeforeUpdate` | Right before the component updates its DOM tree because of a reactive state change ✅[^lifecycle-api] | — |
   | `onUpdated` | After any DOM update of the component; several state changes can be batched into one render ✅[^lifecycle-api] | For the DOM after one specific change, use `nextTick()` ✅[^lifecycle-api] |
   | `onBeforeUnmount` | Right before unmount | The instance is still fully functional ✅[^lifecycle-api] |
   | `onUnmounted` | After unmount (step 6) | — |
   | `onErrorCaptured` | When an error from a descendant is captured | Return `false` to stop it propagating ✅[^lifecycle-api] |
   | `onRenderTracked`, `onRenderTriggered` | When the render effect tracks, or is re-run by, a reactive dependency | Development mode only ✅[^lifecycle-api] |
   | `onActivated`, `onDeactivated` | When a `KeepAlive`-cached instance is inserted into, or removed from, the DOM ✅[^lifecycle-api] | See `vue/components/built-in-components.md` |
   | `onServerPrefetch` | Before the component renders on the server | SSR only ✅[^lifecycle-api] |

8. **Template refs.** A template ref is a `ref` attribute on a template tag; after render, Vue fills the matching ref with the element or the component instance ✅[^glossary]. In 3.5, `useTemplateRef('my-input')` pairs with `<input ref="my-input" />` ✅[^template-refs]; it matches refs by runtime string IDs, so dynamic `ref` bindings work, while the pre-3.5 way (a `ref()` whose variable name matches a static `ref` attribute) needed the compiler to see the attribute ✅[^blog-3-5][^template-refs]. On a child component, the ref holds the child's instance; a `<script setup>` child is private unless it calls `defineExpose` ✅[^template-refs].

## Worked example
The lab mounted a parent rendering `ChildA` (prop `n` bound to the parent's `tick`) and `ChildB`, then set `tick` from 0 to 1, then unmounted the app; every hook logged its name ✅[^lab]:

| Phase | Logged order | Why |
|---|---|---|
| Mount | `Parent:beforeMount`, then each child's `setup` and `beforeMount`, then `ChildA:mounted`, `ChildB:mounted`, `Parent:mounted` | `beforeMount` is called directly; `mounted` is queued after the subtree, children first ✅[^renderer] |
| Update | `Parent:beforeUpdate > ChildA:beforeUpdate > ChildA:updated > Parent:updated`; `ChildB` logged nothing | The parent's patch updates `ChildA` synchronously; `updated` hooks are queued ✅[^renderer]. `ChildB`'s prop did not change, and the probe logged no hook for it ✅[^lab] |
| Unmount | `Parent:beforeUnmount`, `ChildA:beforeUnmount`, `ChildB:beforeUnmount`, then `ChildA:unmounted`, `ChildB:unmounted`, `Parent:unmounted` | `beforeUnmount` is called directly before the subtree is removed; `unmounted` is queued after it ✅[^renderer] |

A template ref in the same style: `const input = useTemplateRef('my-input')` with `<input ref="my-input" />` and `onMounted(() => { input.value.focus() })` focuses the input once it exists ✅[^template-refs].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `setTimeout(() => onMounted(...), 100)` | Does not work ✅[^lifecycle-guide] | No active instance after setup ✅[^lifecycle-guide] |
| `onMounted()` after an `await` in an explicit `async setup()` | The development build warns ✅[^src-lifecycle] | Hooks must be registered before the first `await` ✅[^src-lifecycle]; only `<script setup>` restores the active instance after an `await` ✅[^composables] |
| State mutated in `onUpdated` | Will likely cause an infinite update loop ✅[^lifecycle-api] | The mutation triggers another update |
| Async child, or a child under `<Suspense>` | Not waited for by the parent's `mounted` ✅[^lifecycle-api] | Excluded from "mounted" (How it works, step 3) |
| Template ref read in the first render or in `setup()` | `null` ✅[^template-refs] | The element does not exist until after the first render ✅[^template-refs] |
| Watching a template ref | Handle `null`: before mount and after a `v-if` removes the element ✅[^template-refs][^ts-guide] | — |
| `ref` inside `v-for` (3.5+ with `useTemplateRef`) | The ref holds an array after mount, not guaranteed in source order ✅[^template-refs] | — |
| `:ref="(el) => …"` (function ref) | Called on each component update; the argument is `null` on unmount ✅[^template-refs] | — |
| `defineExpose()` after an `await` | What it exposes is not accessible ✅[^template-refs] | Must be called before any `await` ✅[^template-refs] |
| Parent reads a child through a component ref | Works, but the guide says to use it only when absolutely needed and to prefer props and emits ✅[^template-refs] | Tight coupling between parent and child ✅[^template-refs] |
| `defineExpose({ a, b })` with `a = 1`, `b = ref(2)` | The parent sees an instance shaped `{ a: number, b: number }`: refs are unwrapped ✅[^template-refs] | — |
| `KeepAlive`-cached child on first mount | In the lab, Vue 3.5.47 ran `mounted` then `activated`; toggling away and back ran `deactivated`, then `activated` ✅[^lab] | `onActivated` is also called on mount ✅[^keep-alive] |
| Functional component | No lifecycle hooks ✅[^glossary] | It has no state and skips the lifecycle ✅[^glossary] |
| A post-create hook such as `onMounted` registered during SSR | A no-op; `serverPrefetch` is the exception ✅[^src-lifecycle] | — |

## Takeaways
- Register every hook synchronously at the top level of `setup()` or of a composable it calls, before any `await`. [rule-candidate]
- Put DOM access in `onMounted`, and remove listeners and timers in `onUnmounted`.
- Never change component state in `onUpdated`; use a watcher or `nextTick()` for a specific change. [rule-candidate]
- Treat every template ref as possibly `null`.
- Prefer props and emits over component refs; expose only what the parent needs with `defineExpose`, before any `await`.

## Verification status
- Verified: 66 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; probe `src/lifecycle.mjs`, output `research/vue/lab-2026-12-16/out/lifecycle.txt`, the parent/child order on mount, update and unmount; probe `src/components.mjs`, check 4, output `research/vue/lab-2026-12-16/out/components.txt`, `KeepAlive` hooks: `mounted activated |toggle off| deactivated |toggle on| activated`). [^lab]
- `vue/components/components-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Composition API: Lifecycle Hooks](https://vuejs.org/api/composition-api-lifecycle.html) — Vue.js team, living. Rank 1. Backs: synchronous registration, each hook's timing, mounted/unmounted definitions, parent `updated` after children, SSR notes. [^lifecycle-api]
- [Lifecycle Hooks](https://vuejs.org/guide/essentials/lifecycle.html) — Vue.js team, living. Rank 1. Backs: association with the active instance, external functions, the `setTimeout` counter-example. [^lifecycle-guide]
- [`packages/runtime-core/src/renderer.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) — Vue.js team, 2026. Rank 1. Backs: `beforeMount`/`beforeUpdate`/`beforeUnmount` called directly, `mounted`/`updated`/`unmounted` queued, child updates inside the parent's patch. [^renderer]
- [`packages/runtime-core/src/apiLifecycle.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiLifecycle.ts) — Vue.js team, 2026. Rank 1. Backs: per-type hook arrays, paused tracking, the no-instance warning, SSR no-ops. [^src-lifecycle]
- [`packages/runtime-core/src/scheduler.ts` at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts) — Vue.js team, 2026. Rank 1. Backs: queue sorted parent to child, main queue before post-flush callbacks. [^scheduler]
- [Template Refs](https://vuejs.org/guide/essentials/template-refs.html) — Vue.js team, living. Rank 1. Backs: `useTemplateRef`, `null` before mount, `v-for` and function refs, component refs, `defineExpose`. [^template-refs]
- [Announcing Vue 3.5](https://blog.vuejs.org/posts/vue-3-5) — Vue.js team, 2024. Rank 1. Backs: `useTemplateRef` matches runtime string IDs. [^blog-3-5]
- [TypeScript with Composition API](https://vuejs.org/guide/typescript/composition-api.html) — Vue.js team, living. Rank 1. Backs: a template ref is `null` until mount and after a `v-if` unmount. [^ts-guide]
- [Glossary](https://vuejs.org/glossary/) — Vue.js team, living. Rank 1. Backs: template ref, functional component. [^glossary]
- [Composables](https://vuejs.org/guide/reusability/composables.html) — Vue.js team, living. Rank 1. Backs: `<script setup>` restores the active instance after `await`. [^composables]
- [KeepAlive](https://vuejs.org/guide/built-ins/keep-alive.html) — Vue.js team, living. Rank 1. Backs: `onActivated` also on mount. [^keep-alive]

## Related
- `vue/components/script-setup-and-composition-api.md` — where hooks are registered.
- `vue/components/composables.md` — hooks inside reusable functions.
- `vue/components/built-in-components.md` — `KeepAlive`, `Suspense` and their hooks.
- `vue/components/components-deep-dive.md` — the whole components story.
- `vue/lab-setup.md` — how the lifecycle probe was run.
- `vue/reactivity/` — watchers and `nextTick()` (sibling subtopic).
- `vue/ssr/` — `onServerPrefetch` and hydration (sibling subtopic).
