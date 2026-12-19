---
schema: knowledge-doc/v1
type: concept
topic: vue/rendering
status: verified
applies-to: ["Vue 3.5.47 (vuejs/core tag v3.5.47; vue 3.5.47 dev build with jsdom 31.3.0 in the lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, virtual-dom, vnode, h, mount, patch, keyed-diff, unkeyed-diff, v-for-key, render-function, jsx, tsx, shape-flags]
derived-from: [vue/rendering/rendering-deep-dive.md]
ranked-sources: true
---

# Vue virtual DOM, mount and patch

## Summary
**TL;DR:** A Vue component's render function returns a tree of vnodes, plain JavaScript objects that describe elements; the renderer builds real DOM nodes from the first tree ("mount") inside a reactive effect, and when a dependency changes it re-runs the effect, builds a new tree and applies only the differences ("patch") ✅[^mech]. Within a list, children are matched by `key` when they have one and by position when they do not, so a list without keys reuses each DOM element for whatever item now sits at its index ✅[^rend][^list]. Render functions and JSX give the full power of JavaScript but none of the compiler's hints, and slots from hand-written render functions are always fully diffed ✅[^rfn][^pf].
**Use this when:** a list keeps an input value or focus on the wrong row after a reorder, you write a render function or JSX, you debug why a subtree is re-created instead of updated, or you choose between a template, a render function and JSX.
**Not this doc:** what the compiler puts in the generated code (patch flags, blocks, cached nodes) → `vue/rendering/template-compiler-and-optimizations.md`; the compiler mode without vnodes → `vue/rendering/vapor-mode.md`.

## Problem
The DOM (Document Object Model, the browser's tree of page nodes) is changed through calls such as `insertBefore` and `textContent`. A Vue template only describes the target state, so something must work out which calls turn the current page into the next one. By default `v-for` patches each element in place to show whatever item now sits at its index, which is only suitable when the output does not rely on child component state or temporary DOM state such as form input values ✅[^list]; when it does, the matching goes visibly wrong after a reorder (see Edge cases). Render functions add a second kind of mistake: one vnode object placed twice in a tree makes the render function invalid ✅[^rfn].

## Mental model
**Analogy:** two blueprints of the same house, last week's and this week's. A builder lays them side by side, walks both at once, and only knocks down or builds what differs. Keys are room labels: with labels, the builder moves the "study" when it changes place; without labels, he repaints whatever room is third from the left so it looks like the new third room, furniture and all left inside.

**Artifact:** a vnode, written by hand and created with `h()` ✅[^mech][^rfn]:

```js
// what a vnode is: a plain object
const vnode = { type: 'div', props: { id: 'hello' }, children: [ /* more vnodes */ ] }

// how Vue code creates one
import { h } from 'vue'
const v = h('div', { id: 'foo', class: 'bar' }, [ /* children */ ])
```

**Terms:**
- **VNode** (virtual node): a plain JavaScript object describing one element, with all the information needed to create it; a vnode with child vnodes is the root of a virtual DOM tree ✅[^mech]. Analogy: one line of the blueprint.
- **`h()`**: the function that creates vnodes; the name is short for "hyperscript", and `createVNode()` would be the more descriptive name ✅[^rfn].
- **Mount**: walking a virtual DOM tree and constructing the real DOM tree from it ✅[^mech].
- **Patch**: walking two virtual trees, finding the differences and applying them to the real DOM, also known as diffing or reconciliation ✅[^mech].
- **Shape flag**: a bitmap `createVNode` stores on each vnode for its type: a string type is `ELEMENT` (1), an object is `STATEFUL_COMPONENT` (4) unless it is `Suspense` or `Teleport`, which get their own flags, a function is `FUNCTIONAL_COMPONENT` (2) ✅[^vnode][^sf]. Analogy: the label "room" or "staircase" on a blueprint line. Patch flags say what may change; shape flags say what kind of node it is.

## How it works
Three actors take part:
- **The component's render effect** — its job: call the render function and hand the new tree to the renderer.
- **The renderer** (`runtime-core/src/renderer.ts`) — its job: compare old and new vnodes and call DOM operations.
- **The DOM** — its job: hold the real nodes the user sees.

**Mount and re-render:**
1. **Mount.** The renderer invokes the render function, walks the returned tree and creates real DOM nodes; this runs as a reactive effect, so it records every reactive dependency it read ✅[^mech].
2. **Re-render.** When one of those dependencies changes, the effect re-runs, a new tree is created, and the renderer compares it with the old one and applies the needed updates ✅[^mech].

**`patch(old, new)` in 3.5.47:**
3. **Same or replace.** `patch()` returns at once when old and new are the same vnode object; when they are not the same type, meaning the same `type` and the same `key`, it unmounts the old tree and mounts the new one ✅[^rend][^vnode].
4. **Bail-out.** A new vnode with the `BAIL` flag turns optimized mode off and drops its `dynamicChildren` ✅[^rend].
5. **Dispatch.** `patch()` switches on the vnode type first (Text, Comment, Static, Fragment; a Static vnode is mounted, but patched only in development builds), then on the shape flag: `ELEMENT` goes to `processElement`, `COMPONENT` to `processComponent`, `TELEPORT` and `SUSPENSE` to those components' own `process()` ✅[^rend].

**Patching one element (`patchElement`):**
6. **Unstable block metadata.** When the new vnode has `dynamicChildren` but the old one has none or a different number, the renderer forces a full diff ✅[^rend].
7. **Children.** With `dynamicChildren`, only the block's dynamic children are patched, paired by index (`patchBlockChildren`); otherwise, when not optimized, the full children diff runs ✅[^rend].
8. **Props fast path.** A positive patch flag means compiler-generated code whose old and new nodes have the same shape ✅[^rend]. `FULL_PROPS` runs a full props diff; otherwise `CLASS` patches the class only when it changed, `STYLE` always patches the style, and `PROPS` patches only the `dynamicProps` keys whose value changed, plus `value` always ✅[^rend].
9. **Text.** For any positive flag, on either branch of step 8, `TEXT` sets the element's text when the old and new children strings differ ✅[^rend]. With no flag and no optimization, the renderer diffs all props ✅[^rend].

**Patching a children array:**
10. **Choose.** `KEYED_FRAGMENT` (fully or partly keyed) goes to `patchKeyedChildren`, `UNKEYED_FRAGMENT` to `patchUnkeyedChildren`, and two arrays with no fragment flag ("cannot assume anything") go through `patchKeyedChildren` as a full diff ✅[^rend]. A stable fragment (a template root or `<template v-for>`) skips children order and patches only its `dynamicChildren` ✅[^rend].
11. **Unkeyed.** Patch children index by index up to the shorter length, then unmount the extra old children or mount the extra new ones ✅[^rend]. This is the documented default of `v-for`: it patches elements in place without moving them ✅[^dirs].
12. **Keyed, ends.** Sync from the start while the heads are the same type, then from the end while the tails are the same type; mount what is left of the new list when the old list is used up, or unmount what is left of the old list when the new list is used up ✅[^rend].
13. **Keyed, unknown middle.** Build a map from key to new index (development builds warn on duplicate keys), walk the remaining old children, patch each match and unmount each old child with no match; an old child without a key is matched to an unmatched new child of the same type ✅[^rend]. A node counts as moved when its new index is lower than the largest new index seen so far, and only then is the longest stable subsequence computed (`getSequence`, annotated with the "longest increasing subsequence" article); a final loop runs backwards, mounts new children, and moves only those outside that subsequence ✅[^rend].

**Render functions and JSX** (JSX: an XML-like syntax extension of JavaScript, `<div id={dynamicId}>hello, {userName}</div>`):
14. **Template equivalents.** `v-if`/`v-else` becomes a ternary, `h('div', [ok.value ? h('div', 'yes') : h('span', 'no')])`, and a keyed `v-for` becomes `items.value.map(({ id, text }) => h('li', { key: id }, text))` ✅[^rfn]. Props named `on` plus an uppercase letter are listeners (`onClick` is `@click`), a component is rendered by passing its imported definition to `h()`, and `v-model` must be written out as a `modelValue` prop plus an `onUpdate:modelValue` listener ✅[^rfn].
15. **Slots.** A component's children are a slot function or an object of slot functions, with `null` as props before an object of named slots so the object is not taken as props; the child calls slot functions lazily, so the child, not the parent, tracks the slot's dependencies ✅[^rfn].
16. **JSX in Vue.** Vue's JSX transform differs from React's, so React's transform cannot be used in Vue applications; with TSX, `"jsx": "preserve"` lets the Vue transform process the syntax, and since Vue 3.4 `"jsxImportSource": "vue"` selects Vue's JSX types ✅[^rfn].
17. **What they lose.** Hand-written code carries no patch flags or blocks: a slot from a hand-written render function gets `BAIL` and is always fully diffed ✅[^pf], and two child arrays with no fragment flag take the full keyed diff (step 10) ✅[^rend]. In the lab, a slot passed as `{ default: () => [h('i', 'x')] }` and rendered through `renderSlot` had `patchFlag` -2 ✅[^lab].

## Worked example
The lab mounted a `<ul>` of five `<li>` elements in jsdom with Vue 3.5.47, changed the array from `['a', 'b', 'c', 'd', 'e']` to `['a', 'c', 'b', 'e']`, and counted the `insertBefore` and `removeChild` calls on the `<ul>` ✅[^lab]:

```js
h('ul', list.value.map((x) => h('li', keyed ? { key: x } : null, x)))
```

**Keyed** (`{ key: x }`), traced through steps 12–13:
1. Sync from the start: `a` matches `a`. Sync from the end: `e` matches `e`.
2. Unknown middle: old `b c d`, new `c b`. The key map holds `c` and `b`; walking the old children, `b` and `c` are patched in place and `d`, which has no match, is unmounted.
3. `c` comes after `b` in the old list but before it in the new list, so a node has moved; the backwards loop moves only the node outside the stable subsequence.
4. In the lab the final DOM read `a c b e`, all four surviving `<li>` were the same DOM nodes as before, and the `<ul>` saw 1 `insertBefore` and 1 `removeChild` ✅[^lab].

**Unkeyed** (`null` props), traced through step 11:
1. Common length is 4: positions 0–3 are patched in place, so the elements that showed `b`, `c`, `d` now show `c`, `b`, `e`.
2. The extra old child at position 4 is unmounted.
3. In the lab the final DOM also read `a c b e`, but only `a` was still shown by its original node; the `<ul>` saw 0 `insertBefore` and 1 `removeChild` ✅[^lab]. Any state inside those reused elements, such as an input's typed value, now sits next to a different item.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A list of inputs or stateful child components without keys | Each element is patched in place at its index instead of being moved ✅[^list] | In-place patch is only suitable when the output does not rely on child component state or temporary DOM state such as form input values ✅[^list] |
| Index used as the key | After a reorder or splice, content follows the new item while internal state (input value, focus, expanded state) stays with the position, so the wrong row is expanded or the wrong input focused ✅[^aksr] (practitioner blog, Rank 6) | Vue reuses DOM nodes and components by position ✅[^aksr] |
| An object used as the key | The guide says not to use objects as `v-for` keys ✅[^list] | The `key` binding expects primitive values, strings and numbers ✅[^list] |
| Two siblings with the same key | Development builds warn `Duplicate keys found during update` ✅[^rend] | The key-to-index map expects unique keys ✅[^rend] |
| A key changes on the same element | The old element is unmounted and a new one mounted ✅[^rend] | Same type means same `type` and same `key` ✅[^vnode] |
| The same vnode object placed twice by a render function | The render function is invalid; use a factory that creates each copy, e.g. `Array.from({ length: 20 }).map(() => h('p', 'hi'))` ✅[^rfn] | All vnodes in a component tree must be unique ✅[^rfn] |
| A vnode created in `setup()` and used in a `<template>` | Rendered as is, with no new component instance ✅[^rfn] | A vnode is already-created render output, not a component definition ✅[^rfn] |
| `v-if` and `v-for` on one element, the condition using the item | The guide says it throws, because `v-if` has the higher priority and cannot see the `v-for` variable ✅[^list]; in the lab Vue 3.5.47 reported `TypeError Cannot read properties of undefined (reading 'ok')` from the render function to `app.config.errorHandler`, warned `Property "i" was accessed during render but is not defined on instance.`, and rendered only `<!---->` ✅[^lab] | Not recommended on one element ✅[^dirs]; move `v-for` to a wrapping `<template>`, or iterate a computed that returns the filtered list ✅[^list] |
| A `Static` vnode in production | Mounted once and never patched ✅[^rend] | It holds the plain HTML string of static elements only ✅[^mech] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Template | Closer to HTML; easier to statically analyze, so the compiler can add its optimizations ✅[^mech]; Vue recommends templates in the vast majority of cases ✅[^rfn] | Less flexible than JavaScript for highly dynamic logic ✅[^mech] |
| Render function with `h()` | The full programmatic power of JavaScript; no component registration needed ✅[^rfn] | No compiler hints: hand-written slots carry `BAIL`, children arrays take the full diff ✅[^pf][^rend]; `v-model` and slots written by hand ✅[^rfn] |
| JSX or TSX | Template-like syntax with JavaScript expressions; HTML attributes such as `class` and `for` work as props ✅[^rfn] | Same runtime path as `h()`; needs Vue's JSX transform, not React's, and TSX settings in `tsconfig.json` ✅[^rfn] |

## Takeaways
- Give every `v-for` item a stable, unique string or number key whenever items hold state or can be reordered; avoid the index there, and never use an object. [rule-candidate]
- Never put `v-if` and `v-for` on one element: filter with a computed, or move `v-for` to a wrapping `<template>`. [rule-candidate]
- Keep render functions and JSX for reusable components with highly dynamic rendering logic; use templates elsewhere.
- In a render function, create a new vnode for every placement; never reuse one vnode object.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; probe `src/diff.mjs`, output `research/vue/lab-2026-12-16/out/diff.txt`: keyed and unkeyed update of `[a b c d e]` to `[a c b e]` with node identity and `insertBefore`/`removeChild` counts on the `<ul>`, and the `patchFlag` of a hand-written slot through `renderSlot`; probe `src/vif-vfor.mjs`, output `research/vue/lab-2026-12-16/out/vif-vfor.txt`: `<li v-for="i in l" v-if="i.ok">` compiled at runtime). [^lab]
- `vue/rendering/rendering-deep-dive.md` — the judged deep dive this doc was distilled from.
- [Rendering Mechanism](https://vuejs.org/guide/extras/rendering-mechanism.html) — Vue.js, living. Rank 1. Backs: vnode, mount, patch, the render pipeline, templates vs render functions, static vnodes. [^mech]
- [Render Functions & JSX](https://vuejs.org/guide/extras/render-function.html) — Vue.js, living. Rank 1. Backs: `h()`, unique vnodes, vnodes in templates, template equivalents, slots, `v-model`, JSX and TSX. [^rfn]
- [List Rendering](https://vuejs.org/guide/essentials/list.html) — Vue.js, living. Rank 1. Backs: in-place patch and when it is suitable, primitive keys, `v-if` with `v-for` and its fixes. [^list]
- [Built-in Directives](https://vuejs.org/api/built-in-directives.html) — Vue.js, living. Rank 1. Backs: `v-for` patches in place by default, `v-if`/`v-for` priority. [^dirs]
- [packages/runtime-core/src/renderer.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) — Vue.js core team, 2026. Rank 1. Backs: `patch()` dispatch, `patchElement`, children diffs, duplicate-key warning. [^rend]
- [packages/runtime-core/src/vnode.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) — Vue.js core team, 2026. Rank 1. Backs: same type = same `type` and `key`, shape-flag encoding. [^vnode]
- [packages/shared/src/shapeFlags.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/shapeFlags.ts) — Vue.js core team, 2026. Rank 1. Backs: shape-flag values. [^sf]
- [packages/shared/src/patchFlags.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts) — Vue.js core team, 2026. Rank 1. Backs: `BAIL` for hand-written slots. [^pf]
- [Vue v-for Key Stability: Why Keys Matter and What to Use](https://aksr.dev/blog/vue-patterns/v-for-key-stability) — AKSR, 2025. Rank 6. Backs: Edge cases, the harm of index keys. [^aksr]

## Related
- `vue/rendering/template-compiler-and-optimizations.md` — where patch flags and blocks come from.
- `vue/rendering/vapor-mode.md` — the 3.6 release-candidate mode with no vnodes; render functions and JSX stay VDOM components there.
- `vue/rendering/performance.md` — `v-memo`, props stability and list virtualization.
- `vue/rendering/rendering-deep-dive.md` — the full narrative with all sources.
- `vue/components/slots-and-provide-inject.md` — slots in templates.
- `vue/lab-setup.md` — how the lab probes were run.
- `javascript/browser/dom-node-classes-and-content.md` — the DOM nodes and calls the renderer uses.
- `javascript/best-practices/browser-component-frameworks.md` — the React side of list keys.
