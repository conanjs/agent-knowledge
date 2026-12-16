---
schema: deep-dive/v1
topic: vue/rendering
status: verified
applies-to: ["Vue 3.5.47 (vuejs/core tag v3.5.47; vuejs.org guide and API pages read 2026-12-16)", "Vapor Mode: Vue 3.6.0-rc.19, a release candidate (vuejs/core tag v3.6.0-rc.19), not a stable release on 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
synthesized-into:
  - { path: vue/rendering/template-compiler-and-optimizations.md, on: 2026-12-16 }
  - { path: vue/rendering/virtual-dom-and-patching.md, on: 2026-12-16 }
  - { path: vue/rendering/vapor-mode.md, on: 2026-12-16 }
  - { path: vue/rendering/performance.md, on: 2026-12-16 }
tags: [vue, rendering, template-compiler, virtual-dom, vnode, patch-flags, block-tree, tree-flattening, cache-static, keyed-diff, render-function, jsx, vapor-mode, v-memo, v-once, shallowref, list-virtualization, performance]
ranked-sources: true
---

# Vue rendering: from template to DOM updates, the compiler-informed virtual DOM and Vapor Mode

## Summary
**TL;DR:** Vue compiles a template into a render function that returns a virtual DOM tree, mounts it by building real DOM nodes inside a reactive effect, and on a dependency change re-runs the effect, builds a new tree, compares it with the old one and applies the differences ("patch"); its compiler leaves hints in the generated code (patch flags, blocks, cached static nodes) so the runtime can take shortcuts ✅[^mech]. Vapor Mode, available on 2026-12-16 only in Vue 3.6 pre-releases (the newest is 3.6.0-rc.19, dated 2026-12-11) and not in a stable release, compiles a component to code that creates its DOM from a module-level HTML template and updates DOM nodes from render effects (`_template`, `_renderEffect`, `_setText`) ✅[^vsnap][^clog].
**Use this when:** you read compiled Vue output (`_openBlock`, `_cache`, `/* TEXT */`), debug a list that keeps the wrong state after a reorder, choose between a template, a render function and JSX, decide whether `v-once`, `v-memo`, `shallowRef` or a virtual list fits a slow view, or consider Vapor Mode for a page.
**Depth:** the compile pipeline in `compiler-core` (parse, transform, codegen), patch-flag and shape-flag values, block tracking and tree flattening, static caching in 3.5, the renderer's `patch`, `patchElement` and keyed/unkeyed children diff at tag `v3.5.47`; render functions and JSX; what the Vapor compiler emits at `v3.6.0-rc.19`, its opt-in and its limits; the official performance guide; misconceptions with the harm of each. Reactivity internals, components, server-side rendering (SSR) and hydration, and TypeScript are other subtopics of `vue/`.

## 1. Mental model

**The problem.** A Vue template says what the screen should look like for the current state; something must turn every state change into the smallest set of DOM (Document Object Model, the browser's tree of page nodes) operations.

**The thesis.** The virtual DOM (VDOM) is a pattern, pioneered by React, in which an ideal representation of the UI is kept in memory and synced with the real DOM, and a purely runtime VDOM such as React's cannot assume anything about the incoming tree, so it must fully traverse it and diff the props of every vnode, and it creates new vnodes even for parts that never change ✅[^mech]. Because Vue controls both the compiler and the runtime, its compiler statically analyzes the template and leaves hints in the generated code so the runtime can take shortcuts, a hybrid Vue calls "Compiler-Informed Virtual DOM" ✅[^mech].

**Analogy.** A building inspector who gets the architect's note "only the windows on floors 3 and 7 can change" checks those windows instead of walking every room. Patch flags and blocks are that note; Vapor Mode goes further and wires each window to its own sensor, so there is no inspection walk.

**Scope.** Source claims are read at tag `v3.5.47` (the stable line) and Vapor claims at tag `v3.6.0-rc.19`; the newest release in the changelog at that tag is 3.6.0-rc.19, dated 2026-12-11, so on 2026-12-16 Vapor Mode is available only in 3.6 pre-releases, not in a stable release ✅[^clog].

## 2. Concept architecture

- **Template and render function.** A render function is the part of a component that generates the VNodes used during rendering, and templates are compiled down into render functions ✅[^gloss].
- **VNode (virtual node) and `h()`.** Example: `h('div', { id: 'foo' }, 'hello')`. A vnode is a plain JavaScript object describing one element, whose child vnodes make it the root of a virtual DOM tree, `h()` creates vnodes (the name is short for "hyperscript"), and a vnode is already-created render output, not a component definition ✅[^mech][^rfn].
- **Compiler.** In `compiler-core` 3.5.47, `baseCompile` parses the template into an abstract syntax tree (AST) with `baseParse`, runs `transform` with the node transforms (among them `transformOnce`, `transformIf`, `transformMemo`, `transformFor`) and directive transforms, and returns `generate(ast, …)` from `./codegen` ✅[^comp].
- **Renderer: mount and patch.** Building a real DOM tree from a virtual one is called mount, and walking two trees, finding the differences and applying them is called patch, "also known as diffing or reconciliation" ✅[^mech].
- **Patch flag.** A number the compiler passes as the last argument of a vnode creation call (example: `2 /* CLASS */`); several flags merge into one number that the runtime tests with bitwise operations ✅[^mech].
- **Shape flag.** `createVNode` encodes the vnode's type into a bitmap: a string type is `ELEMENT`, an object is `STATEFUL_COMPONENT`, a function is `FUNCTIONAL_COMPONENT`, with Suspense and Teleport checked in between ✅[^vnode]. Patch flags say what may change; shape flags say what kind of node it is and what its children are (§5.2).
- **Block and tree flattening.** A block is a part of the template with stable inner structure that tracks every descendant with a patch flag, and re-rendering walks that flattened list instead of the full tree (Tree Flattening); `v-if` and `v-for` create new blocks, each tracked in its parent block's array of dynamic descendants ✅[^mech].
- **Cache Static, static vnode, hoisting.** Static vnodes are created at the first render, cached, reused and not diffed when old and new are the same vnode, and enough consecutive static elements are condensed into one "static vnode" holding an HTML string mounted with `innerHTML`, while hoisting is a different thing, static values moved out of the component's scope ✅[^mech][^gloss].
- **Fragment.** A VNode that parents other VNodes without rendering an element, also used by the compiler to wrap `v-for` and `v-if` nodes and pass hints to the patching algorithm ✅[^gloss].
- **Vapor Mode and VDOM Mode.** Vapor Mode is a new, 100% opt-in compilation mode for Single-File Components (SFCs) that supports a subset of Vue APIs, without the features that depend on VNodes or the component public instance proxy; the release notes call the existing renderer "VDOM Mode" ✅[^clog].

## 3. How it works

### 3.1 Compile: transforms record what can change

1. **Element transform (compiler).** `transformElement` runs on exit, after the element's child expressions are processed, and builds a `codegenNode` implementing the `VNodeCall` interface ✅[^tel].
2. **Patch-flag analysis (compiler).** Dynamic prop keys (including `v-bind` or `v-on` with no argument) give `FULL_PROPS`; otherwise a class binding on an element adds `CLASS`, a style binding `STYLE`, dynamic prop names `PROPS`, hydration event bindings `NEED_HYDRATION`, and an element with no other flag but a `ref`, vnode hook or custom directive gets `NEED_PATCH` when it is not a block; a non-constant interpolation or compound-expression child that is the element's only child sets `TEXT` ✅[^tel].
3. **Forced blocks (compiler).** `<svg>`, `<foreignObject>`, `<math>`, dynamic components, Teleport, Suspense, elements with a `:key` binding, and elements with children and a custom directive (so its `beforeUpdate` runs before the children update) are compiled as blocks ✅[^tel].
4. **Static caching (compiler, `cacheStatic`).** Only plain elements and text calls can be cached, and one whose constant type is at least `CAN_CACHE` gets patch flag `CACHED`, while a non-constant element with no flag, `NEED_PATCH` or `TEXT` can still have its constant props hoisted; a single-element root is never hoisted because of possible fallthrough attributes, the single child of a `v-for` or `v-if` branch is not hoisted because it has to be a block, and when every child of a plain element is cacheable the whole children array is cached as one expression ✅[^cache].

### 3.2 Runtime: blocks collect their dynamic descendants

1. **Open (runtime).** `openBlock()` must be called before `createBlock`, because the block's children are evaluated before `createBlock` runs, and `openBlock(true)` disables tracking for a `v-for` fragment block, which always diffs its children ✅[^vnode].
2. **Collect (runtime).** A new vnode is pushed into the current block when it has a positive patch flag or is a component, unless its only flag is `NEED_HYDRATION`; while a `v-once` tree is being cached, block tracking is turned off ✅[^vnode].
3. **Close (runtime).** `setupBlock` stores the collected array as the block vnode's `dynamicChildren`, closes the block, and pushes the block vnode into its parent block, because a block is always patched ✅[^vnode].

### 3.3 Patch: dispatch, then fast paths

1. **Same or replace (renderer).** `patch()` returns at once when old and new are the same vnode object, and when they are not the same type (same `type` and same `key`) it unmounts the old tree and mounts the new one ✅[^rend][^vnode].
2. **Dispatch (renderer).** `patch()` switches on the vnode type (Text, Comment, Static, Fragment; a Static vnode is mounted but patched only in development builds), then by shape flag: `ELEMENT` to `processElement`, `COMPONENT` to `processComponent` ✅[^rend].
3. **Element fast path (renderer).** A positive patch flag means compiler-generated code whose old and new nodes have the same shape, so `patchElement` runs a full props diff only for `FULL_PROPS`, and otherwise patches the class only when it changed (`CLASS`), always patches the style (`STYLE`), patches only the `dynamicProps` keys whose value changed, `value` always (`PROPS`), and sets the text when it differs (`TEXT`) ✅[^rend].
4. **Block children (renderer).** With `dynamicChildren`, `patchElement` patches only the block's dynamic children, paired by index in `patchBlockChildren`, and when the old vnode has no `dynamicChildren` or a different number of them it forces a full diff ✅[^rend].

### 3.4 Children diff: unkeyed and keyed

1. **Choose (renderer).** `KEYED_FRAGMENT` goes to `patchKeyedChildren`, `UNKEYED_FRAGMENT` to `patchUnkeyedChildren`, and two child arrays with no fragment flag ("cannot assume anything") go through `patchKeyedChildren` as a full diff ✅[^rend].
2. **Unkeyed (renderer).** `patchUnkeyedChildren` patches children index by index up to the shorter length, then unmounts the extra old children or mounts the extra new ones ✅[^rend].
3. **Keyed, steps 1–4 (renderer).** Sync from the start while the heads are the same type, sync from the end while the tails are the same type, then mount the new nodes left when the old list is used up, or unmount the old nodes left when the new list is used up ✅[^rend].
4. **Keyed, step 5 (renderer).** For the unknown middle, build a map from key to new index (development builds warn on duplicate keys), walk the remaining old children, patch each match, unmount each old child with no match, and match an old child without a key to an unmatched new child of the same type; a node counts as moved when its new index is lower than the largest new index seen so far, and only then is the longest stable subsequence computed (`getSequence`, annotated with the longest increasing subsequence article); the final loop runs backwards, mounts new children and moves only the children outside that subsequence ✅[^rend].

### 3.5 Vapor Mode: direct DOM operations (3.6.0-rc.19)

The Vapor compiler's test snapshots at tag `v3.6.0-rc.19` show its output. A static template becomes one module-level `_template("<div><p>hello</p><input><span>", 3)` call, which `render()` calls as `t0()` to create its root node and returns, a reactive interpolation becomes a `_renderEffect` calling `_setText` on the text node found with `_txt()`, an interpolation of constants is set once with `_setText` and no effect, and a click handler is attached with `_on(n0, "click", …)` ✅[^vsnap]. Keyed `v-for` compiles to `_createFor(source, renderItem, keyFunction, 8 /* IS_SINGLE_NODE */)` and `v-if` to `_createIf` with a condition getter and a branch function ✅[^vsnap].

## 4. Worked examples

### 4.1 Patch flags in the guide's examples (3.5)
`<div :class="{ active }"></div>` compiles to `createElementVNode("div", { class: _normalizeClass({ active: _ctx.active }) }, null, 2 /* CLASS */)`, and a template with several root nodes, whose order in most cases never changes, compiles to `(_openBlock(), _createElementBlock(_Fragment, null, [ /* children */ ], 64 /* STABLE_FRAGMENT */))`, so the runtime can skip child-order reconciliation for the root fragment ✅[^mech].

### 4.2 Compiler output from the 3.5.47 `cacheStatic` test snapshots
- Static content and flags: in "cache single children array" the children array of `(_openBlock(), _createElementBlock("div", null, …))` is stored in `_cache[0]` and holds `_createElementVNode("span", { class: "inline" }, "hello", -1 /* CACHED */)`; in "hoist static props for elements with dynamic text children" the props become a module-level `const _hoisted_1 = { id: "foo" }` and the element gets `1 /* TEXT */`; a dynamic `id` gives `8 /* PROPS */` with the hoisted names list `["id"]`; a dynamic `ref` gives `512 /* NEED_PATCH */` ✅[^csnap].
- Blocks: in "should cache v-if props/children if static" the branch compiles to `ok ? (_openBlock(), _createElementBlock("div", _hoisted_1, …)) : _createCommentVNode("v-if", true)` with `key: 0` in the hoisted props, and in "should hoist v-for children if static" the list compiles to `(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list, (i) => …), 256 /* UNKEYED_FRAGMENT */))`, each item its own `_openBlock()` block ✅[^csnap].

### 4.3 The keyed diff on the source's own examples
The comments in `renderer.ts` illustrate the steps: old `(a b) c` and new `(a b) d e` share the head `a b` (step 1), old `a (b c)` and new `d e (b c)` share the tail `b c` (step 2), old `(a b)` and new `(a b) c` mount `c` (step 3), and old `(a b) c` and new `(a b)` unmount `c` (step 4) ✅[^rend].

### 4.4 Templates as render functions and JSX
- `v-if`/`v-else` becomes a ternary, `h('div', [ok.value ? h('div', 'yes') : h('span', 'no')])` or in JSX `<div>{ok.value ? <div>yes</div> : <span>no</span>}</div>`, and keyed `v-for` becomes `items.value.map(({ id, text }) => h('li', { key: id }, text))` ✅[^rfn].
- Props named `on` plus an uppercase letter are listeners (`onClick` is `@click`), and a component is rendered by passing its imported definition to `h()` with no registration; a component's children are a slot function or an object of slot functions, with `null` as props for named slots so the object is not taken as props, and `v-model` expands to a `modelValue` prop plus an `onUpdate:modelValue` listener that a render function provides itself ✅[^rfn].

### 4.5 `v-memo` on a list over 1000 items
With `<div v-for="item in list" :key="item.id" v-memo="[item.id === selected]">`, an item re-renders only when it goes from not selected to selected or back, every other item reuses its previous VNode and skips diffing, and `item.id` need not be in the array because Vue infers it from `:key` ✅[^dirs].

### 4.6 Props stability
`<ListItem v-for="item in list" :id="item.id" :active-id="activeId" />` makes every `ListItem` update whenever `activeId` changes, while `:active="item.id === activeId"` leaves the prop unchanged for most items, so they no longer update ✅[^perf].

### 4.7 `shallowRef` for a big list
With `const shallowArray = shallowRef([/* big list of deep objects */])`, `shallowArray.value.push(newObject)` does not trigger an update, while `shallowArray.value = [...shallowArray.value, newObject]` does ✅[^perf].

### 4.8 Vapor: opting in and the compiled output (3.6.0-rc.19)
Opt in per SFC with `<script setup vapor>`, its shorthand `<script vapor>`, or a `vapor` marker on the `<template>` (template-only and `<script setup>` SFCs; the Options API is not supported), start an all-Vapor app with `createVaporApp(App).mount('#app')`, which avoids the Virtual DOM runtime code, or use Vapor components in an existing app with `createApp(App).use(vaporInteropPlugin).mount('#app')` ✅[^clog]. A `<div>` with a dynamic `id` and text compiles to one module-level `_template(...)` instantiated with `t0()` and a single `_renderEffect` that calls `_setProp(n0, "id", _ctx.foo)` and `_setText(x0, _toDisplayString(_ctx.bar))` ✅[^vsnap].

## 5. Reference & invariants

### 5.1 `PatchFlags` (`shared/src/patchFlags.ts`, v3.5.47)

| Flag | Value | Meaning |
|---|---|---|
| `TEXT`, `CLASS`, `STYLE`, `PROPS`, `FULL_PROPS`, `NEED_HYDRATION` | 1, `1 << 1` … `1 << 5` | Dynamic textContent, class, style (static string styles and inline static style objects are hoisted), other dynamic props with a `dynamicProps` key array (any dynamic prop on a component), props with dynamic keys (full diff, exclusive with `CLASS`, `STYLE`, `PROPS`), and props that need hydration but not necessarily patching (event listeners, `.prop` bindings) ✅[^pf] |
| `STABLE_FRAGMENT`, `KEYED_FRAGMENT`, `UNKEYED_FRAGMENT`, `NEED_PATCH`, `DYNAMIC_SLOTS`, `DEV_ROOT_FRAGMENT` | `1 << 6` … `1 << 11` | Fragment whose children order does not change, with keyed or partly keyed children, with unkeyed children; element needing only non-props patching (ref, directives, vnode hooks); component with dynamic slots, always force updated; dev-only root fragment for root-level comments ✅[^pf] |
| `CACHED`, `BAIL` (special) | -1, -2 | Special flags are negative, mutually exclusive and checked with `patchFlag === FLAG`, never bitwise: `CACHED` marks a cached static vnode and tells hydration to skip the subtree, `BAIL` leaves optimized mode for slots from hand-written render functions (always fully diffed) or manual `cloneVNode` ✅[^pf] |

### 5.2 `ShapeFlags` (`shared/src/shapeFlags.ts`, v3.5.47)
`ELEMENT = 1`, `FUNCTIONAL_COMPONENT = 1 << 1`, `STATEFUL_COMPONENT = 1 << 2`, `TEXT_CHILDREN = 1 << 3`, `ARRAY_CHILDREN = 1 << 4`, `SLOTS_CHILDREN = 1 << 5`, `TELEPORT = 1 << 6`, `SUSPENSE = 1 << 7`, `COMPONENT_SHOULD_KEEP_ALIVE = 1 << 8`, `COMPONENT_KEPT_ALIVE = 1 << 9`, and `COMPONENT = STATEFUL_COMPONENT | FUNCTIONAL_COMPONENT` ✅[^sf].

### 5.3 Rules for templates, render functions and JSX
The "Wording" column keeps each source's own verb.

| Rule | Wording |
|---|---|
| All vnodes in a component tree must be unique, so a render function that places the same vnode twice is invalid, and a factory function is a valid way to repeat an element ✅[^rfn] | "must be unique"; "can do so with a factory function" |
| Vue recommends templates in the vast majority of cases; Vue's JSX transform differs from React's, so React's JSX transform cannot be used in Vue applications, and TSX needs `"jsx": "preserve"` in `tsconfig.json` ✅[^rfn] | "recommends"; "can't use"; "make sure to specify" |
| `v-if` has a higher priority than `v-for` on the same element, and using the two together on one element is not recommended ✅[^dirs] | "We don't recommend" |
| Unkeyed `v-for` uses an in-place patch, only suitable when the output does not rely on child component state or temporary DOM state such as form input values; a `key` is recommended whenever possible, unless the iterated content is simple (no components or stateful DOM elements) or the default behavior is relied on on purpose for performance, and keys expect primitive values (strings, numbers), never objects ✅[^list] | "only suitable when"; "It is recommended"; "Do not use objects" |
| `v-memo` takes a fixed-length dependency array and skips updates and VNode creation for the subtree when every value is unchanged (`v-memo="[]"` equals `v-once`); with `v-for` it goes on the same element because it does not work inside `v-for`, and it should be rarely needed, most commonly for `v-for` lists longer than 1000 items ✅[^dirs] | "make sure they are used on the same element"; "should be rarely needed" |

### 5.4 Performance guide (vuejs.org, living)

| Area | Advice |
|---|---|
| Page load | Avoid shipping a pure client-side single-page application (SPA) for page-load-sensitive use cases (use SSR or static site generation, SSG); with a build step templates are pre-compiled, saving 14kb min+gzipped of compiler; unused APIs such as `<Transition>` are tree-shaken when bundled with a modern build tool; and for apps using Vue Router, lazy loading of route components is strongly recommended ✅[^perf] |
| Updates | A child component updates only when at least one of its received props has changed, so props passed to children are kept as stable as possible; since 3.4 a computed triggers effects only when its value changes ✅[^perf] |
| Large lists and data | List virtualization renders only items in or near the viewport (`vue-virtual-scroller`, `vue-virtual-scroll-grid`, `vueuc/VVirtualList`), and when a single render accesses 100,000+ deeply reactive properties, `shallowRef()` and `shallowReactive()` make only the root reactive ✅[^perf] |

### 5.5 Vapor Mode limits (3.6.0-rc.19, release candidate)
- Unsupported or not applicable: the Options API, `app.config.globalProperties`, `@vue:xxx` per-element lifecycle events and `v-memo`; `getCurrentInstance()` returns `null`, and component template refs do not expose `$el`, `$props`, `$attrs`, `$slots` or `$refs` ✅[^clog].
- Vapor components in a `createApp()` app require `vaporInteropPlugin`, a Vapor app that installs it to host VDOM components pulls in the VDOM runtime and offsets the smaller bundle, and render-function or JSX components remain VDOM components that need interop when used in a Vapor application ✅[^clog].
- Since 3.6.0-rc.2, event listeners attach directly to elements by default, document-level delegation is opt-in with the Vapor-only `.delegate` modifier, and `compilerOptions.eventDelegation` was removed ✅[^clog].

## 6. Trade-offs, pitfalls & misconceptions

| Symptom | Likely cause | Entry |
|---|---|---|
| Wrong row keeps an input value or focus after a reorder | index key or no key | §6.3 |
| A `v-memo` item shows stale content | wrong dependency array, or `v-memo` inside `v-for` | §6.6 |
| A view does not change after `push()` | mutation inside a `shallowRef` | §6.8 |
| Every list item updates when one changes | a shared prop passed to all items | §6.9 |
| A hand-written render function diffs whole subtrees | `BAIL` or flagless children arrays | §6.2 |
| A Vapor page behaves unlike the VDOM version | release-candidate edge cases, mixed nesting | §6.13, §6.14 |

### 6.1 "The virtual DOM is always faster than the real DOM"
**Wrong:** virtual DOM operations come in addition to the eventual real DOM operations, so the VDOM can only look faster against a less efficient framework or a straw man, and diffing is not free ✅[^svelte]. **Harm:** defaulting to unnecessary work, even trivial work, leads to "death by a thousand cuts" with no clear bottleneck to aim at when it is time to optimize ✅[^svelte]. **Instead:** treat the VDOM as a means to declarative, state-driven UI with generally good-enough performance, and keep the compiler's shortcuts by writing templates (§5.3).

### 6.2 "Hand-written render functions get the same optimizations as templates"
**Wrong:** slots from hand-written render functions carry `BAIL` and are always fully diffed, and two child arrays with no fragment flag go through the full keyed diff ✅[^pf][^rend]. **Harm:** a `BAIL` vnode turns optimized mode off and drops its `dynamicChildren`, so the block fast path is lost for that subtree ✅[^rend]. **Instead:** use templates unless you need the full power of JavaScript (§5.3).

### 6.3 "An index key, or no key, is fine for any list"
**Wrong:** without a key Vue patches each element in place at its index, which is only suitable when the output does not rely on child component state or temporary DOM state (§5.3). **Harm:** after a reorder or splice with index keys, content follows the new item but internal state (input value, focus, expanded state) stays with the position, so the wrong row is expanded or the wrong input focused (personal blog, Rank 6) ✅[^aksr]. **Instead:** give each item a unique key that is a string or a number (§5.3).

### 6.4 "`v-if` filters a `v-for` on the same element"
**Wrong:** when both are on one element `v-if` has the higher priority, and Vue does not recommend using them together on one element ✅[^dirs]. **Harm and fix:** the API reference refers to the list rendering guide for both; no saved passage states them, so this doc leaves them out.

### 6.5 "A vnode can be reused like a component"
**Wrong:** all vnodes in a component tree must be unique, so placing one vnode object twice is invalid, and a valid way to repeat an element is a factory function that creates each copy ✅[^rfn]. **Harm:** the guide calls such a render function invalid but does not describe the failure, so no saved source states the harm.

### 6.6 "`v-memo` is a safe, general speed-up"
**Wrong:** it is the developer's responsibility to specify correct dependency arrays, and a wrongly specified array skips updates that should be applied ✅[^dirs]. **Harm:** in issue #4262 (Vue 3.2.0-beta.7), `v-memo` on a child inside `v-for` updated only the last item and rendered props as 0, and a repository member (yyx990803) answered that this is "currently by design" and could probably be improved, and the issue, labelled a feature request, was reopened on 2026-09-18 (GitHub issue, Rank 6) ✅[^i4262]. A separate bug, `v-memo` on a `v-for` inside a `v-if` skipping the first update after the `v-if` is shown again, was reported on 3.5.13 and closed by commit 560def4 on 2026-03-25, and the issue page does not name the release that shipped the fix (GitHub issue, Rank 6) ✅[^i12708]. **Instead:** put `v-memo` on the same element as `v-for`, use it rarely (§5.3), and note that Vapor Mode does not support it (§5.5).

### 6.7 "`v-once` content updates when its data changes"
**Wrong:** `v-once` is for content that relies on runtime data but never needs to update, and its whole subtree is skipped for all future updates ✅[^perf]. **Harm:** the subtree keeps what it rendered the first time. **Instead:** use it only for content that never needs to update.

### 6.8 "Mutating inside a `shallowRef` updates the view"
**Wrong:** with `shallowRef` or `shallowReactive`, nested objects must be treated as immutable and updates are triggered only by replacing the root state ✅[^perf]. **Harm:** `push()` into the array, or a change to a nested property, triggers no update (§4.7). **Instead:** assign a new array or object to `.value`.

### 6.9 "Passing the shared value to every list item is free"
**Wrong:** a child updates when any received prop changes, so passing `activeId` to every item makes every item update when it changes ✅[^perf]. **Instead:** compute the per-item value in the parent (§4.6).

### 6.10 "Wrapper components cost nothing"
**Wrong:** component instances are much more expensive than plain DOM nodes, so many renderless or higher-order components incur a performance cost, and in a list of 100 items whose item component holds many child components, removing one abstraction can save hundreds of instances ✅[^perf]. **Scope:** removing only a few instances has no noticeable effect.

### 6.11 "A computed that returns an equal object does not trigger effects"
**Wrong:** the computed stability of 3.4 and later does not work when the computed creates a new object on each compute ✅[^perf]. **Harm:** effects that depend on it run again although nothing changed. **Instead:** compute fully, then return the old value when nothing changed, so the same dependencies are collected each run ✅[^perf].

### 6.12 "A fast framework renders thousands of list items fine"
**Wrong:** no matter how performant a framework is, rendering a list with thousands of items is slow because of the number of DOM nodes the browser must handle ✅[^perf]. **Instead:** virtualize the list (§5.4).

### 6.13 "Vapor Mode is stable and drop-in"
**Wrong on 2026-12-16:** 3.6 entered the release candidate phase with rc.1 once the intended Vapor feature set was complete, and the team recommends Vapor for now for partial use in existing apps, such as a performance-sensitive page, or for small new apps built entirely in Vapor ✅[^clog]. **Harm:** with the interop plugin Vapor and VDOM components can nest, but this covers standard props, events and slots, not every edge case, VDOM-based component libraries may have rough edges, and a minor behaviour difference from VDOM Mode is not treated as a breaking change unless it was documented ✅[^clog]. **Instead:** keep distinct regions per rendering mode, avoid mixed nesting where possible, and do not call `slots.default()` to inspect a slot, because in Vapor it executes the slot's rendering logic ✅[^clog].

### 6.14 Superseded: "Vapor delegates events to `document`"
The rc.1 "About Vapor Mode" notes say Vapor delegates eligible events to `document`, so an ancestor's `stopPropagation()` keeps the delegated handler from running ✅[^clog]. This held only before 3.6.0-rc.2, whose breaking change attaches listeners directly by default because automatic delegation could let an ancestor's `stopPropagation()` prevent a child handler from running ✅[^clog]. Both statements sit in the same changelog (Rank 1); the later release governs §5.5.

## References
- [Rendering Mechanism](https://vuejs.org/guide/extras/rendering-mechanism.html) — Vue.js, living. Rank 1. Backs: Summary, §1, §2, §4.1, §5.3 (VDOM, mount, patch, compiler-informed VDOM, cache static, patch flags, blocks, tree flattening). [^mech]
- [Render Functions & JSX](https://vuejs.org/guide/extras/render-function.html) — Vue.js, living. Rank 1. Backs: §2, §4.4, §5.3, §6.2, §6.5 (`h()`, unique vnodes, JSX, render-function equivalents). [^rfn]
- [Performance](https://vuejs.org/guide/best-practices/performance.html) — Vue.js, living. Rank 1. Backs: §4.6, §4.7, §5.4, §6.7–§6.12. [^perf]
- [Built-in Directives](https://vuejs.org/api/built-in-directives.html) — Vue.js, living. Rank 1. Backs: §4.5, §5.3, §6.4, §6.6 (`v-if`/`v-for` priority, `v-memo`). [^dirs]
- [List Rendering](https://vuejs.org/guide/essentials/list.html) — Vue.js, living. Rank 1. Backs: §5.3, §6.3 (in-place patch, `key`). [^list]
- [Glossary](https://vuejs.org/glossary/) — Vue.js, living. Rank 1. Backs: §2 (render function, hoisting, fragment). [^gloss]
- [CHANGELOG.md at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/CHANGELOG.md) — Vue.js core team, 2026. Rank 1. Backs: Summary, §1 scope, §2, §4.8, §5.5, §6.13, §6.14 (Vapor Mode notes, rc.2 delegation change). [^clog]
- [packages/shared/src/patchFlags.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts) — Vue.js core team, 2026. Rank 1. Backs: §5.1, §6.2. [^pf]
- [packages/shared/src/shapeFlags.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/shapeFlags.ts) — Vue.js core team, 2026. Rank 1. Backs: §5.2. [^sf]
- [packages/runtime-core/src/renderer.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) — Vue.js core team, 2026. Rank 1. Backs: §3.3, §3.4, §4.3, §6.2. [^rend]
- [packages/runtime-core/src/vnode.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) — Vue.js core team, 2026. Rank 1. Backs: §2 shape flag, §3.2, §3.3. [^vnode]
- [packages/compiler-core/src/transforms/cacheStatic.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/cacheStatic.ts) — Vue.js core team, 2026. Rank 1. Backs: §3.1 step 4. [^cache]
- [packages/compiler-core/src/transforms/transformElement.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/transformElement.ts) — Vue.js core team, 2026. Rank 1. Backs: §3.1 steps 1–3. [^tel]
- [packages/compiler-core/src/compile.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/compile.ts) — Vue.js core team, 2026. Rank 1. Backs: §2 compiler phases. [^comp]
- [compiler-core cacheStatic test snapshots at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/__tests__/transforms/__snapshots__/cacheStatic.spec.ts.snap) — Vue.js core team, 2026. Rank 1. Backs: §4.2. [^csnap]
- [compiler-vapor compile test snapshots at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/__tests__/__snapshots__/compile.spec.ts.snap) — Vue.js core team, 2026. Rank 1. Backs: Summary, §3.5, §4.8. [^vsnap]
- [Virtual DOM is pure overhead](https://svelte.dev/blog/virtual-dom-is-pure-overhead) — Rich Harris, Svelte blog, 2018. Rank 4. Backs: §6.1. [^svelte]
- [v-memo with v-for (issue #4262)](https://github.com/vuejs/core/issues/4262) — vuejs/core issue tracker, 2021. Rank 6. Backs: §6.6 (by-design answer). [^i4262]
- [v-memo skips updates when used with v-for and within a v-if (issue #12708)](https://github.com/vuejs/core/issues/12708) — vuejs/core issue tracker, 2025. Rank 6. Backs: §6.6 (stale-update bug, fix commit). [^i12708]
- [Vue v-for Key Stability: Why Keys Matter and What to Use](https://aksr.dev/blog/vue-patterns/v-for-key-stability) — AKSR, 2025. Rank 6. Backs: §6.3 (harm of index keys). [^aksr]

## Related
- `knowledge/javascript/browser/browser-platform-deep-dive.md` — the DOM tree the renderer manipulates.
- `knowledge/javascript/browser/dom-node-classes-and-content.md` — node classes, `innerHTML` and text nodes (static vnodes are mounted with `innerHTML`).
- `knowledge/javascript/best-practices/browser-rendering-and-interaction.md` — long lists, forced layout and the frame budget in plain DOM code.
- `knowledge/javascript/best-practices/browser-loading-and-delivery.md` — code splitting and loading order.
- `knowledge/javascript/best-practices/browser-component-frameworks.md` — the React side of list keys and memoization.
- `knowledge/vue/reactivity/`, `knowledge/vue/components/`, `knowledge/vue/ssr/`, `knowledge/vue/typescript/` — sibling subtopics of this Vue topic (other runs of `research/vue/research-plan.md`).
