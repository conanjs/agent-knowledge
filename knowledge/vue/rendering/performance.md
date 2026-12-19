---
schema: knowledge-doc/v1
type: how-to
topic: vue/rendering
status: verified
applies-to: ["Vue 3.5.47", "vuejs.org performance guide and API reference read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, performance, page-load, tree-shaking, code-splitting, props-stability, v-once, v-memo, computed-stability, list-virtualization, shallowref]
derived-from: [vue/rendering/rendering-deep-dive.md]
ranked-sources: true
---

# Apply Vue's official performance guidance

## Summary
**TL;DR:** The official guide splits performance into page load (how fast the first visit shows content and becomes interactive) and update performance (how fast the app reacts to input), and the first step for both is measuring and picking the right architecture ✅[^perf]. For page load it relies on server or static rendering instead of a pure client-side app, a build step, tree-shaking and code splitting; for updates on stable props, `v-once`, `v-memo`, stable computeds, list virtualization, shallow reactivity for very large data and fewer component instances in big lists ✅[^perf].
**Use this when:** a Vue page loads slowly, a list or form lags when the user types or clicks, every row of a list re-renders for one change, or you consider `v-memo`, `v-once` or `shallowRef`.
**Not this doc:** why these techniques work (blocks, patch flags, the diff) → `vue/rendering/template-compiler-and-optimizations.md` and `vue/rendering/virtual-dom-and-patching.md`; the Vue 3.6 release-candidate Vapor Mode → `vue/rendering/vapor-mode.md`.

## Goal & prerequisites
**End state:** the slow path is measured, and each technique below that fits it is applied, with its expected effect checked as in Verify.

**Terms:**
- **Page load performance**: how fast the application shows content and becomes interactive on the first visit, usually measured with web vitals such as Largest Contentful Paint (LCP) and Interaction to Next Paint ✅[^perf]. Analogy: how long until the shop's doors open.
- **Update performance**: how fast the application updates in response to user input, for example a list filtered from a search box ✅[^perf]. Analogy: how fast the cashier serves each customer once open.
- **SPA, SSR, SSG**: a single-page application renders everything in the browser; server-side rendering and static site generation send HTML that already contains the content ✅[^perf].
- **Tree-shaking**: a bundler removing code the app never imports. Example: an app that never uses `<Transition>` ships without it ✅[^perf].
- **List virtualization**: rendering only the items in or near the viewport of a large list ✅[^perf]. Analogy: a train window that shows a few metres of track while the track itself is kilometres long.

**Needs:**
- Vue 3.5 (the guide's computed stability needs 3.4 or later ✅[^perf]).
- For production pages: PageSpeed Insights or WebPageTest; during development: the Chrome DevTools Performance panel with `app.config.performance`, or the Vue DevTools extension's profiler ✅[^perf].

## Steps
**Page load:**
1. **Measure the deployed page** with PageSpeed Insights or WebPageTest before changing anything ✅[^perf].
2. **Pick the architecture.** If the use case is sensitive to page load, do not ship it as a pure client-side SPA: render on the server (SSR) or generate static HTML (SSG); if the main app must be an SPA, ship marketing pages (landing, about, blog) separately as static HTML with minimal JavaScript ✅[^perf].
3. **Use a build step.** Templates are then pre-compiled, which avoids shipping the Vue compiler, saves 14kb min+gzipped and avoids the runtime compilation cost ✅[^perf]. Many of Vue's APIs are tree-shakable when bundled with a modern build tool: an unused built-in `<Transition>` component is not included in the production bundle ✅[^perf].
4. **Check each dependency's size.** Prefer dependencies with ES-module formats that tree-shake well, for example `lodash-es` over `lodash`; for progressive enhancement without a build step, the guide suggests `petite-vue` (only 6kb) ✅[^perf].
5. **Split the code.** Load features that are not needed at first paint on demand with a dynamic `import()`; for components, `defineAsyncComponent` creates a separate chunk per component, and with Vue Router, lazy loading of route components is strongly recommended ✅[^perf]:
   ```js
   import { defineAsyncComponent } from 'vue'
   // a separate chunk for Foo.vue, fetched when Foo is first rendered
   const Foo = defineAsyncComponent(() => import('./Foo.vue'))
   ```

**Updates:**
6. **Keep props stable.** A child component updates only when at least one of its received props has changed ✅[^perf]. Compute per-item values in the parent ✅[^perf]:
   ```html
   <!-- before: every ListItem updates when activeId changes -->
   <ListItem v-for="item in list" :id="item.id" :active-id="activeId" />
   <!-- after: only the items whose active status changed update -->
   <ListItem v-for="item in list" :id="item.id" :active="item.id === activeId" />
   ```
7. **Mark never-changing content with `v-once`.** It is for content that relies on runtime data but never needs to update; the whole subtree is skipped on every later update ✅[^perf].
8. **Use `v-memo` rarely, mainly for large lists.** It is meant for micro optimizations and should be rarely needed; the most common case is a `v-for` list longer than 1000 items, with `v-memo` on the same element as `v-for` ✅[^dirs]:
   ```html
   <div v-for="item in list" :key="item.id" v-memo="[item.id === selected]">
     <p>ID: {{ item.id }} - selected: {{ item.id === selected }}</p>
   </div>
   ```
   When every value in the array is the same as at the last render, updates for the subtree and even its vnode creation are skipped; `item.id` need not be listed because Vue infers it from `:key` ✅[^dirs]. List every value the subtree depends on: a wrong array may skip updates that should be applied ✅[^dirs].
9. **Keep computeds stable.** Since Vue 3.4 a computed triggers effects only when its value changes, which does not help when it creates a new object on each run ✅[^perf]. Return the old value when nothing changed, after doing the full computation, so the same dependencies are collected every run ✅[^perf]:
   ```js
   const computedObj = computed((oldValue) => {
     const newValue = { isEven: count.value % 2 === 0 }
     if (oldValue && oldValue.isEven === newValue.isEven) return oldValue
     return newValue
   })
   ```

**Both:**
10. **Virtualize large lists.** Rendering thousands of items is slow in any framework because of the number of DOM nodes; render only the items near the viewport with a community library: `vue-virtual-scroller`, `vue-virtual-scroll-grid` or `vueuc/VVirtualList` ✅[^perf].
11. **Opt out of deep reactivity for large immutable data.** When a single render accesses 100,000+ properties of deeply nested objects, hold the data in `shallowRef()` or `shallowReactive()`, which make only the root reactive; then treat nested objects as immutable and replace the root to trigger updates ✅[^perf]:
    ```js
    const shallowArray = shallowRef([/* big list of deep objects */])
    shallowArray.value = [...shallowArray.value, newObject] // triggers an update; push() would not
    ```
12. **Remove unneeded component abstractions in large lists.** Component instances are much more expensive than plain DOM nodes; in a list of 100 items whose item component holds many child components, removing one unnecessary abstraction can remove hundreds of instances, while removing only a few instances has no noticeable effect ✅[^perf].

## Verify
1. **Profiling markers.** Set `app.config.performance = true` before `app.mount()` in a development build, record in the Chrome DevTools Performance panel, and expect Vue-specific performance markers in the timeline ✅[^perf].
2. **Computed stability.** Run the guide's example; expect one log line, `true`, and no new lines after the two writes, because the computed value stays `true` ✅[^perf]:
   ```js
   const count = ref(0)
   const isEven = computed(() => count.value % 2 === 0)
   watchEffect(() => console.log(isEven.value)) // true
   count.value = 2
   count.value = 4                              // no new log
   ```
3. **Shallow reactivity.** With `watchEffect(() => console.log(shallowArray.value.length))` on a one-item `shallowRef` array, expect `1` at start, no new log after `shallowArray.value.push(x)`, and a new log after `shallowArray.value = [...shallowArray.value, y]`, since only replacing the root triggers updates ✅[^perf].
4. **Load.** Re-run PageSpeed Insights or WebPageTest on the deployed page and compare Largest Contentful Paint with step 1 ✅[^perf].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Every list item re-renders when one shared value changes | A shared value such as `activeId` is passed to every item, so every item's props change ✅[^perf] | Pass a per-item value computed in the parent (step 6) ✅[^perf] |
| The view does not change after `push()` or a nested change | The data is in a `shallowRef` or `shallowReactive`, where only replacing the root triggers updates ✅[^perf] | Assign a new array or object to `.value` ✅[^perf] |
| A `v-once` subtree shows old data | The subtree is skipped on every later update by design ✅[^dirs] | Use `v-once` only for content that never needs to update ✅[^perf] |
| A `v-memo` item shows stale content | The dependency array misses a value, so a needed update is skipped ✅[^dirs] | List every value the subtree depends on ✅[^dirs] |
| `v-memo` on a child inside `v-for`: only the last item updates | Reported in issue #4262 on 3.2.0-beta.7 (only the last item updated, props rendered as 0); a repository member answered that it is "currently by design" because `v-memo` works only on the same element as `v-for` (GitHub issue, Rank 6) ✅[^i4262]; the API reference says `v-memo` does not work inside `v-for` ✅[^dirs] | Put `v-memo` on the `v-for` element; a commenter in the issue points to the `vue/valid-v-memo` rule of `eslint-plugin-vue` to catch it ✅[^i4262] |
| `v-memo` on a `v-for` inside a `v-if` skips the first change after the `v-if` is shown again | A bug reported on 3.5.13 in issue #12708, closed by commit 560def4 on 2026-03-25; the issue page does not name the release that shipped the fix (GitHub issue, Rank 6) ✅[^i12708] | The reporter's workaround: `v-show` instead of `v-if`, or make sure the memo values change when the `v-if` is shown again ✅[^i12708] |
| Effects re-run although a computed object did not change | The computed returns a new object each run, so its value always differs ✅[^perf] | Return the old value after the full computation (step 9) ✅[^perf] |
| A list of thousands of rows is slow | The browser must handle that many DOM nodes, whatever the framework ✅[^perf] | Virtualize the list (step 10) ✅[^perf] |
| The first visit shows content late | A pure client-side SPA suffers from slow time-to-content ✅[^perf] | SSR or SSG, code splitting, lazy route components (steps 2–5) ✅[^perf] |
| Updates stay slow although the framework uses a virtual DOM | VDOM work comes on top of the real DOM operations, and diffing is not free; defaulting to unnecessary work leads to "death by a thousand cuts" with no clear bottleneck (Svelte blog, Rank 4) ✅[^svelte] | Remove the unnecessary work: stable props, fewer instances, virtualization |

## Takeaways
- Measure first (PageSpeed Insights or WebPageTest in production, the Performance panel in development), then apply only the techniques that match the slow path.
- Lazy-load route components in every app that uses Vue Router. [rule-candidate]
- Pass list items values that change only when that item changes, not a shared selection id. [rule-candidate]
- Reach for `v-memo` rarely, mainly for `v-for` lists over 1000 items (the API reference's most common case), always on the same element as `v-for` and with a complete dependency array. [rule-candidate]
- Virtualize lists of thousands of rows instead of tuning their components.

## Verification status
- Verified: 50 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/rendering/rendering-deep-dive.md` — the judged deep dive this doc was distilled from.
- [Performance](https://vuejs.org/guide/best-practices/performance.html) — Vue.js, living. Rank 1. Backs: page load and update performance, profiling tools, architecture, bundle size, code splitting, props stability, `v-once`, computed stability, virtualization, shallow reactivity, component abstractions. [^perf]
- [Built-in Directives](https://vuejs.org/api/built-in-directives.html) — Vue.js, living. Rank 1. Backs: `v-once` and `v-memo` semantics, the 1000-item example, same-element rule. [^dirs]
- [Virtual DOM is pure overhead](https://svelte.dev/blog/virtual-dom-is-pure-overhead) — Rich Harris, Svelte blog, 2018. Rank 4. Backs: Troubleshooting, the cost of VDOM work. [^svelte]
- [v-memo with v-for (issue #4262)](https://github.com/vuejs/core/issues/4262) — vuejs/core issue tracker, 2021. Rank 6. Backs: Troubleshooting, `v-memo` inside `v-for`. [^i4262]
- [v-memo skips updates when used with v-for and within a v-if (issue #12708)](https://github.com/vuejs/core/issues/12708) — vuejs/core issue tracker, 2025. Rank 6. Backs: Troubleshooting, the stale update and its workaround. [^i12708]

## Related
- `vue/rendering/template-compiler-and-optimizations.md` — what the compiler already skips for you.
- `vue/rendering/virtual-dom-and-patching.md` — keys and the children diff behind list updates.
- `vue/rendering/vapor-mode.md` — the 3.6 release-candidate mode, which ignores `v-memo`.
- `vue/rendering/rendering-deep-dive.md` — the full narrative with all sources.
- `vue/ssr/ssr-and-hydration.md` — server-side rendering for page load.
- `vue/router-and-state/vue-router.md` — lazy-loaded routes.
- `javascript/best-practices/browser-loading-and-delivery.md` — code splitting and loading order in general.
- `javascript/best-practices/browser-rendering-and-interaction.md` — long lists and the frame budget in plain DOM code.
- `vite/` — the build tool that pre-compiles templates and splits chunks (another session's topic).
