---
schema: topic-index/v1
kind: subtopic
topic: vue/rendering
last-updated: 2026-12-16
---

# Vue rendering

How Vue 3.5 turns a template into DOM updates: the compiler's three phases and the hints it leaves in the generated code (patch flags, blocks and tree flattening, cached static vnodes), the virtual DOM renderer's mount and patch with the keyed and unkeyed children diff, render functions and JSX and what they lose, Vapor Mode in the Vue 3.6 release candidate (3.6.0-rc.19, not stable on 2026-12-16), and the official performance guide; compiler output, list diffs and Vapor output were checked in the Vue lab of 2026-12-16. Not covered here: reactivity internals (`vue/reactivity/`), components and their lifecycle (`vue/components/`), server-side rendering and hydration (`vue/ssr/`), Vapor Mode under SSR, `createRenderer`, and how `Transition` and `KeepAlive` render.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [template-compiler-and-optimizations.md](template-compiler-and-optimizations.md) | concept | Parse, transform and generate in compiler-core 3.5.47, patch-flag analysis and values, forced blocks, block tracking and tree flattening, cache static and hoisting; lab flags per binding and the `createStaticVNode` threshold | verified |
| [virtual-dom-and-patching.md](virtual-dom-and-patching.md) | concept | Vnodes and `h()`, mount and patch, `patchElement` fast paths, the unkeyed and keyed children diff traced on a lab list, render functions and JSX and what they lose, `v-if` with `v-for` | verified |
| [vapor-mode.md](vapor-mode.md) | concept | Vapor Mode in the 3.6 release candidate (rc.19): opt-in, `_template` and render effects, `_createIf`/`_createFor` with lab flags, interop, direct events and `.delegate`, unsupported APIs | verified |
| [performance.md](performance.md) | how-to | The official guide step by step: architecture, build step and tree-shaking, code splitting, props stability, `v-once`, `v-memo`, computed stability, virtualization, `shallowRef`, fewer instances; checks and troubleshooting | verified |
| [rendering-deep-dive.md](rendering-deep-dive.md) | deep-dive | The judged narrative behind the four docs above: mental model, compiler and renderer mechanism at v3.5.47, Vapor output at v3.6.0-rc.19, worked examples, reference tables and 14 misconceptions; synthesized into them | verified |

## References
- [Rendering Mechanism](https://vuejs.org/guide/extras/rendering-mechanism.html) — Vue.js team, living. Backs: subtopic scope.

## Related
- `vue/lab-setup.md` — the lab behind the `[^lab]` claims.
- `vue/components/` — components, slots and lifecycle.
- `vue/ssr/` — hydration, which also uses patch flags and blocks.
- `vue/versions-and-migration.md` — Vue release lines, including 3.6.
