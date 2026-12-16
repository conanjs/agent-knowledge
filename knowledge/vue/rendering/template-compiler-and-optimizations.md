---
schema: knowledge-doc/v1
type: concept
topic: vue/rendering
status: verified
applies-to: ["Vue 3.5.47 (vuejs/core tag v3.5.47; @vue/compiler-dom 3.5.47 in the lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, template-compiler, compiler-core, patch-flags, block-tree, tree-flattening, cache-static, hoisting, static-vnode]
derived-from: [vue/rendering/rendering-deep-dive.md]
ranked-sources: true
---

# Vue template compiler and its render-time optimizations

## Summary
**TL;DR:** Vue 3.5 turns a template into a render function in three phases (parse to an abstract syntax tree, transform, generate code), and the generated code carries hints for the runtime: a patch flag on each element that says which of its parts can change, blocks that collect every dynamic descendant into one flat list, and cached vnodes for static content ✅[^comp][^mech]. On re-render the runtime walks only that flat list instead of the full tree, so the static parts of the template are effectively skipped ✅[^mech].
**Use this when:** you read compiled Vue output (`_openBlock`, `_cache[0]`, `1 /* TEXT */`), want to know which binding produces which flag, or wonder why some static markup became one HTML string.
**Not this doc:** how the renderer uses these hints and diffs children → `vue/rendering/virtual-dom-and-patching.md`; what the Vapor compiler emits instead → `vue/rendering/vapor-mode.md`; the full narrative → `vue/rendering/rendering-deep-dive.md`.

## Problem
The DOM (Document Object Model) is the browser's tree of page nodes. A purely runtime virtual DOM (VDOM, an in-memory copy of that tree that is compared with the previous copy on every update), such as React's, cannot assume anything about the tree it receives: it must walk the whole tree and diff the props of every vnode, and it creates new vnodes on every re-render even for parts that never change, which adds memory pressure ✅[^mech].

Vue avoids most of that work, but only for code its compiler produced. Without knowing what the compiler emits, compiled output is opaque (`3 /* TEXT, CLASS */`, `-1 /* CACHED */`, `(_openBlock(true), …)`), and it is unclear why a hand-written render function does not get the same speed (see `vue/rendering/virtual-dom-and-patching.md`).

## Mental model
**Analogy:** a building inspector who receives the architect's note "only the windows on floors 3 and 7 can change" checks those two windows and skips every other room. The patch flag is the note on one window ("only its class can change"); the block is the list of all such windows in one building; cached static nodes are rooms sealed after the first visit.

**Artifact:** the guide's example of one element with a class binding, and the call the compiler generates for it ✅[^mech]:

```html
<div :class="{ active }"></div>
```

```js
createElementVNode("div", {
  class: _normalizeClass({ active: _ctx.active })
}, null, 2 /* CLASS */)
```

The last argument, `2`, is the patch flag. Several flags merge into one number, and the runtime tests them with bitwise operations such as `vnode.patchFlag & PatchFlags.CLASS` ✅[^mech].

**Terms:**
- **Render function**: the part of a component that generates the vnodes used during rendering; templates are compiled down to render functions ✅[^gloss]. Analogy: the recipe card printed from a menu description. Example: `export function render(_ctx, _cache) { … }` in the worked example below.
- **Patch flag**: a number passed as the last argument of a vnode creation call that encodes what kind of update the element needs ✅[^mech]. Analogy: a sticky note "check only the class". Example: `2 /* CLASS */` above.
- **Block**: a part of the template with stable inner structure that tracks every descendant node (not only direct children) carrying a patch flag; `v-if` and `v-for` start new blocks ✅[^mech]. Analogy: a floor plan that lists only the changeable windows. Example: `(_openBlock(), _createElementBlock("div", …))`.
- **Tree flattening**: re-rendering by walking that flattened list of dynamic descendants instead of the full tree ✅[^mech]. Analogy: walking straight to the listed windows instead of every room.
- **Cache Static**: static vnodes are created at the first render, cached and reused, and diffing is skipped when the old and new vnode are the same one ✅[^mech]. Analogy: a sealed room. Example: `_cache[0] || (_cache[0] = _createElementVNode("p", null, "Hello", -1 /* CACHED */))`.
- **Hoisting**: a different thing from caching: static values are moved out of the component's scope, so they are created outside the component ✅[^gloss]. Example: `const _hoisted_1 = { class: "static" }` at module level.
- **Static vnode**: enough consecutive static elements are condensed into one vnode holding their plain HTML string, mounted by setting `innerHTML` ✅[^mech].

## How it works
Three actors take part:
- **The compiler** (`@vue/compiler-core`) — its job: turn template text into code and decide the hints.
- **Block tracking in the runtime** (`runtime-core/src/vnode.ts`) — its job: collect the flagged vnodes while the render function runs.
- **The renderer** (`runtime-core/src/renderer.ts`) — its job: read the hints during patch (see `vue/rendering/virtual-dom-and-patching.md`).

**Compile time (compiler-core 3.5.47):**
1. **Parse.** `baseCompile` parses the template string into an abstract syntax tree (AST, a tree of objects describing the template's elements, attributes and text) with `baseParse`, or accepts an AST it is given ✅[^comp].
2. **Transform.** `transform()` runs the node transforms, among them `transformOnce`, `transformIf`, `transformMemo` and `transformFor`, plus the directive transforms; user transforms are appended after the built-in ones ✅[^comp].
3. **Element transform.** `transformElement` runs on exit, after the element's child expressions are processed, and builds a `codegenNode` implementing the `VNodeCall` interface ✅[^tel].
4. **Patch-flag analysis.** Dynamic prop keys, which include `v-bind` or `v-on` with no argument, give `FULL_PROPS`; otherwise a class binding on an element adds `CLASS`, a style binding adds `STYLE`, any dynamic prop names add `PROPS`, and hydration event bindings add `NEED_HYDRATION` ✅[^tel]. An element with no flag (or only `NEED_HYDRATION`) that has a `ref`, a vnode hook or a custom directive gets `NEED_PATCH` when it is not a block ✅[^tel]. `TEXT` is set when the element has exactly one child and that child is a non-constant interpolation or compound expression ✅[^tel].
5. **Forced blocks.** `<svg>`, `<foreignObject>` and `<math>`, dynamic components, `Teleport` and `Suspense` use a block ✅[^tel]; so do an element with a `:key` binding ✅[^tel], and an element with children and a custom directive, so that the directive's `beforeUpdate` runs before the children update ✅[^tel].
6. **Cache static (`cacheStatic`).** Only plain elements and text calls can be cached; one whose constant type is at least `CAN_CACHE` gets patch flag `CACHED` ✅[^cache]. A non-constant element with no flag, `NEED_PATCH` or `TEXT` can still have its constant props hoisted ✅[^cache]. When every child of a plain element is cacheable, the whole children array is cached as one expression; otherwise each cacheable child gets its own cache entry ✅[^cache].
7. **Generate.** `generate(ast, …)`, imported from `./codegen`, returns the code ✅[^comp].

**Run time (runtime-core 3.5.47):**
8. **Open.** `openBlock()` must be called before `createBlock`, because the block's children are evaluated before `createBlock` itself runs; `openBlock(true)` disables tracking for a `v-for` fragment block, because such a fragment always diffs its children ✅[^vnode].
9. **Collect.** A new vnode is pushed into the current block when it has a positive patch flag or is a component, unless its only flag is `NEED_HYDRATION` ✅[^vnode].
10. **Close.** `setupBlock` stores the collected array as the block vnode's `dynamicChildren`, closes the block, and pushes the block vnode into its parent block, because a block is always patched ✅[^vnode]. The renderer later patches only `dynamicChildren` when it updates a block ✅[^rend].

**The flag values** (`shared/src/patchFlags.ts`, v3.5.47) ✅[^pf]:

| Flag | Value | Set for |
|---|---|---|
| `TEXT` | 1 | dynamic text content |
| `CLASS` | 2 (`1 << 1`) | dynamic class binding |
| `STYLE` | 4 (`1 << 2`) | dynamic style; static string styles and inline static style objects are hoisted |
| `PROPS` | 8 (`1 << 3`) | other dynamic props, listed in a `dynamicProps` key array; on a component, any dynamic prop |
| `FULL_PROPS` | 16 (`1 << 4`) | props with dynamic keys; full diff, exclusive with `CLASS`, `STYLE`, `PROPS` |
| `NEED_HYDRATION` | 32 (`1 << 5`) | needs props hydration but not necessarily patching (event listeners, `.prop` bindings) |
| `STABLE_FRAGMENT` | 64 (`1 << 6`) | fragment whose children order does not change |
| `KEYED_FRAGMENT` | 128 (`1 << 7`) | fragment with keyed or partly keyed children |
| `UNKEYED_FRAGMENT` | 256 (`1 << 8`) | fragment with unkeyed children |
| `NEED_PATCH` | 512 (`1 << 9`) | only non-props patching: `ref`, directives, vnode hooks |
| `DYNAMIC_SLOTS` | 1024 (`1 << 10`) | component with dynamic slots, always force updated |
| `DEV_ROOT_FRAGMENT` | 2048 (`1 << 11`) | development only: root fragment with root-level comments |
| `CACHED` | -1 | cached static vnode; hydration skips its subtree |
| `BAIL` | -2 | leave optimized mode (slots from hand-written render functions, manual `cloneVNode`) |

The two negative flags are special: they are mutually exclusive and compared with `===`, never bitwise ✅[^pf].

## Worked example
The lab compiled one template with `@vue/compiler-dom` 3.5.47 (`hoistStatic: true`, `mode: 'module'`) ✅[^lab]:

```html
<div class="static">
  <p>Hello</p>
  <p :class="cls">{{ msg }}</p>
  <ul><li v-for="i in items" :key="i.id">{{ i.name }}</li></ul>
  <span v-if="ok">yes</span>
</div>
```

In the lab, Vue 3.5.47 printed this render function (imports left out) ✅[^lab]:

```js
const _hoisted_1 = { class: "static" }
const _hoisted_2 = { key: 0 }

export function render(_ctx, _cache) {
  return (_openBlock(), _createElementBlock("div", _hoisted_1, [
    _cache[0] || (_cache[0] = _createElementVNode("p", null, "Hello", -1 /* CACHED */)),
    _createElementVNode("p", {
      class: _normalizeClass(_ctx.cls)
    }, _toDisplayString(_ctx.msg), 3 /* TEXT, CLASS */),
    _createElementVNode("ul", null, [
      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.items, (i) => {
        return (_openBlock(), _createElementBlock("li", {
          key: i.id
        }, _toDisplayString(i.name), 1 /* TEXT */))
      }), 128 /* KEYED_FRAGMENT */))
    ]),
    (_ctx.ok)
      ? (_openBlock(), _createElementBlock("span", _hoisted_2, "yes"))
      : _createCommentVNode("v-if", true)
  ]))
}
```

Reading it line by line:
1. **Root block.** `(_openBlock(), _createElementBlock("div", _hoisted_1, …))`: the root `<div>` is a block, and its static props object `{ class: "static" }` is hoisted to module level.
2. **Static `<p>Hello</p>`.** Created once into `_cache[0]` with `-1 /* CACHED */`; later renders reuse the same vnode, so the renderer skips it.
3. **`<p :class="cls">{{ msg }}</p>`.** `CLASS` (2) plus `TEXT` (1) merged into `3`: on update the renderer compares the class and the text of this element and nothing else. Its positive flag puts it in the root block's `dynamicChildren`.
4. **The `v-for`.** `_openBlock(true)` opens a fragment block with tracking disabled, flagged `128 /* KEYED_FRAGMENT */` because the items have `:key`; each `<li>` is its own block (`_openBlock()`) with `1 /* TEXT */`.
5. **The `v-if`.** A ternary: when `ok` is true, a `<span>` block with the hoisted props `{ key: 0 }`; otherwise a `v-if` comment vnode.

The same lab ran one binding at a time inside `<div>…</div>` and printed these flags ✅[^lab]:

| Template | Flags in the output |
|---|---|
| `<p>{{ a }}</p>` | `1 TEXT` |
| `<p :class="c">x</p>` | `2 CLASS` |
| `<p :style="s">x</p>` | `4 STYLE` |
| `<p :id="i">x</p>` | `8 PROPS` |
| `<button @click="f">x</button>` | `8 PROPS` |
| `<p v-bind="o">x</p>` | `16 FULL_PROPS` |
| `<p :key="k">x</p>` | no flag |
| `<li v-for="i in l" :key="i">{{ i }}</li>` | `1 TEXT ; 128 KEYED_FRAGMENT` |
| `<template v-for="i in l" :key="i"><li>{{ i }}</li><li>x</li></template>` | `1 TEXT ; -1 CACHED ; 64 STABLE_FRAGMENT ; 128 KEYED_FRAGMENT` |

For the static-string threshold, the lab compiled `<div><span>{{ x }}</span>` followed by n copies of `<p class="s">static</p>`: with 3 and 4 copies the output had 3 and 4 `CACHED` vnodes and no `createStaticVNode`; with 5, 10, 20 and 21 copies it used `createStaticVNode` and had no `CACHED` vnode ✅[^lab]. The guide states only "enough consecutive static elements" ✅[^mech], so the number 5 is what this compiler version did, not a documented limit.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| An interpolation with an element sibling, `<p>{{ a }}<b>x</b></p>` | In the lab the output still had `1 TEXT` and `-1 CACHED` ✅[^lab]; the `TEXT` flag sat on a `_createTextVNode(_toDisplayString(_ctx.a), 1 /* TEXT */)` wrapping the interpolation, and the `<p>` itself had no flag ✅[^lab] | The element-level `TEXT` flag is set only when the interpolation is the element's only child ✅[^tel] |
| `:key` on a plain element | No patch flag in the lab ✅[^lab], but the element becomes a block ✅[^tel] | When the key changes, `patch()` sees two different node types: it unmounts the old node and mounts the new one ✅[^rend][^vnode] |
| `v-bind="obj"` or `v-on="obj"` (no argument) | `FULL_PROPS`, a full props diff on every update ✅[^tel][^lab] | The keys are unknown at compile time ✅[^tel] |
| The single element at a template's root | Never hoisted ✅[^cache] | It may receive fallthrough attributes from the parent ✅[^cache] |
| The single child of a `v-for` item or a `v-if` branch | Not hoisted ✅[^cache] | It has to be a block ✅[^cache] |
| A dynamic `ref` with no other binding | `512 /* NEED_PATCH */` in the compiler's own test snapshot ✅[^csnap] | The parent block must track it so the ref is updated ✅[^pf] |
| A root fragment with a comment, development build | `2112 /* STABLE_FRAGMENT, DEV_ROOT_FRAGMENT */` in the test snapshot ✅[^csnap] | `DEV_ROOT_FRAGMENT` exists only in development, since comments are stripped in production ✅[^pf] |
| Content under `v-once` | Block tracking is turned off while the tree is cached ✅[^vnode] | The subtree is rendered once and treated as static afterwards ✅[^dirs] |
| A user clones a compiler-generated vnode | The renderer treats it as `FULL_PROPS` ✅[^rend]; `createVNode` given an existing vnode sets `BAIL` on the clone ✅[^vnode] | `BAIL` makes the diff leave optimized mode ✅[^pf] |

## Takeaways
- Write templates, not render functions, wherever you can: only compiler output carries patch flags, blocks and cached static nodes. [rule-candidate]
- Avoid `v-bind="obj"` on hot elements when the keys are known; named bindings give `CLASS`, `STYLE` or `PROPS` instead of a full props diff.
- Before guessing why an element updates, compile its template with `@vue/compiler-dom` (as the lab did) or the guide's Template Explorer: the flag comment names what the runtime compares.
- Do not depend on the static-string threshold (5 elements in 3.5.47); it is an implementation detail.

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; probe `src/compiler.mjs`, output `research/vue/lab-2026-12-16/out/compiler.txt`, the sample template's render function; probe `src/compiler-flags.mjs`, output `research/vue/lab-2026-12-16/out/compiler-flags.txt`, flags per binding and the `createStaticVNode` threshold; the case `text plus element sibling` was compiled once more on 2026-12-16 with the same `@vue/compiler-dom` 3.5.47 to see which vnode carries `TEXT`, output `research/vue/lab-2026-12-16/out/compiler-text-sibling.txt`). [^lab]
- `vue/rendering/rendering-deep-dive.md` — the judged deep dive this doc was distilled from.
- [Rendering Mechanism](https://vuejs.org/guide/extras/rendering-mechanism.html) — Vue.js, living. Rank 1. Backs: runtime VDOM cost, Compiler-Informed Virtual DOM, Cache Static, static vnode, patch flag example, blocks, tree flattening. [^mech]
- [Glossary](https://vuejs.org/glossary/) — Vue.js, living. Rank 1. Backs: render function, hoisting. [^gloss]
- [Built-in Directives](https://vuejs.org/api/built-in-directives.html) — Vue.js, living. Rank 1. Backs: `v-once` subtree treated as static. [^dirs]
- [packages/compiler-core/src/compile.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/compile.ts) — Vue.js core team, 2026. Rank 1. Backs: parse, transform and generate phases, the node transforms. [^comp]
- [packages/compiler-core/src/transforms/transformElement.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/transformElement.ts) — Vue.js core team, 2026. Rank 1. Backs: `VNodeCall`, patch-flag analysis, the `TEXT` only-child condition, forced blocks. [^tel]
- [packages/compiler-core/src/transforms/cacheStatic.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/cacheStatic.ts) — Vue.js core team, 2026. Rank 1. Backs: what can be cached or hoisted, root and block-child exceptions, array caching. [^cache]
- [compiler-core cacheStatic test snapshots at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/__tests__/transforms/__snapshots__/cacheStatic.spec.ts.snap) — Vue.js core team, 2026. Rank 1. Backs: `NEED_PATCH` for a dynamic `ref`, the development root fragment flag. [^csnap]
- [packages/shared/src/patchFlags.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts) — Vue.js core team, 2026. Rank 1. Backs: the flag table, special flags. [^pf]
- [packages/runtime-core/src/vnode.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) — Vue.js core team, 2026. Rank 1. Backs: `openBlock`, block collection, `setupBlock`, `v-once` tracking, `BAIL` on a cloned vnode. [^vnode]
- [packages/runtime-core/src/renderer.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) — Vue.js core team, 2026. Rank 1. Backs: block children patched alone, a changed key remounts, the `FULL_PROPS` de-opt for cloned vnodes. [^rend]

## Related
- `vue/rendering/virtual-dom-and-patching.md` — how the renderer reads these flags and diffs children.
- `vue/rendering/vapor-mode.md` — the 3.6 release-candidate compiler that emits direct DOM code instead.
- `vue/rendering/performance.md` — `v-once`, `v-memo` and other optimizations built on these mechanisms.
- `vue/rendering/rendering-deep-dive.md` — the full narrative with all sources.
- `vue/ssr/ssr-and-hydration.md` — hydration, where `CACHED` subtrees are skipped.
- `vue/lab-setup.md` — how the lab probes were run.
- `javascript/browser/dom-node-classes-and-content.md` — `innerHTML` and text nodes, which static vnodes and `TEXT` updates use.
