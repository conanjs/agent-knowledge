---
schema: knowledge-doc/v1
type: concept
topic: vue/rendering
status: verified
applies-to: ["Vue 3.6.0-rc.19 (release candidate)", "@vue/compiler-vapor 3.6.0-rc.19 (vuejs/core tag v3.6.0-rc.19; also run in the lab)", "Vue 3.5.47 for the VDOM comparison"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, vapor-mode, vue-3-6, release-candidate, compiler-vapor, renderEffect, createVaporApp, vaporInteropPlugin, event-delegation]
derived-from: [vue/rendering/rendering-deep-dive.md]
ranked-sources: true
---

# Vue Vapor Mode (3.6 release candidate)

## Summary
**TL;DR:** Vapor Mode is a 100% opt-in compilation mode for single-file components (SFCs) that compiles a component to code which creates its DOM from a module-level HTML template and updates individual DOM nodes from render effects, with no virtual DOM ✅[^clog][^vsnap]. It first appeared in Vue 3.6.0-alpha.1 (2025-07-12); on 2026-12-16 the newest release is 3.6.0-rc.19 (2026-12-11), a release candidate, so Vapor Mode is not in a stable Vue release ✅[^clog]. It supports a subset of Vue's APIs (no Options API, no `v-memo`, nothing that depends on vnodes or the component instance proxy), and the team recommends it for now for a performance-sensitive page in an existing app or a small new app built entirely in Vapor ✅[^clog].
**Use this when:** you consider Vapor for a page or app, read `_template`/`_renderEffect` output, mix Vapor and VDOM components, or see a Vapor warning such as `v-memo is not supported in Vapor mode`.
**Not this doc:** the VDOM compiler and its patch flags → `vue/rendering/template-compiler-and-optimizations.md`; the VDOM renderer → `vue/rendering/virtual-dom-and-patching.md`; release lines and upgrades → `vue/versions-and-migration.md`.

## Problem
In the default renderer, which the 3.6 release notes call "VDOM Mode" ✅[^clog], every update re-runs the render function, creates a new vnode tree and compares it with the old one ✅[^mech]. Vapor Mode's stated goal is to reduce the baseline bundle size and improve performance ✅[^clog]. The catch is scope: it is opt-in per component, it drops several APIs, mixing it with VDOM components covers only standard props, events and slots, and it behaves slightly differently in edge cases ✅[^clog]. Choosing it without knowing these limits turns a speed-up into a debugging session.

## Mental model
**Analogy:** the VDOM renderer is an inspector who re-draws the whole blueprint after every change and compares it with the last one (with the compiler's notes telling him where to look). Vapor wires a sensor to each window that can change: the house is stamped once from a mould, and each sensor updates its own window when its value changes. There is no second blueprint and no comparison.

**Artifact:** the Vapor compiler's own test snapshot for a `<div>` with a dynamic `id` and text, at tag `v3.6.0-rc.19` ✅[^vsnap]:

```js
const t0 = _template("<div> ", 1)

export function render(_ctx) {
  const n0 = t0()                 // create the DOM from the template
  const x0 = _txt(n0)             // the text node inside the <div>
  _renderEffect(() => {           // re-runs when foo or bar change
    _setProp(n0, "id", _ctx.foo)
    _setText(x0, _toDisplayString(_ctx.bar))
  })
  return n0
}
```

**Terms:**
- **`_template(html)`**: a module-level call holding the component's static HTML string; `render()` calls the result (`t0()`) to create its DOM ✅[^vsnap]. Analogy: the mould.
- **Render effect** (`_renderEffect`): a reactive effect whose body sets DOM values directly (`_setText`, `_setProp`, `_setClass`) ✅[^vsnap]. Analogy: one sensor wired to its window.
- **VDOM Mode**: the release notes' name for the existing renderer; the two are called "rendering modes" ✅[^clog].
- **Interop** (`vaporInteropPlugin`): the plugin that lets Vapor and VDOM components be used inside each other ✅[^clog]. Analogy: an adapter plug between two socket standards.

## How it works
Three actors take part:
- **The Vapor compiler** (`@vue/compiler-vapor`) — its job: turn an opted-in SFC's template into DOM-creation code and effects.
- **The Vapor runtime** — its job: run the effects and the helpers (`_createIf`, `_createFor`, `_on`).
- **The app instance** — its job: decide whether the VDOM runtime is loaded at all (`createVaporApp` or `createApp`).

**Opting in:**
1. **Per SFC.** `<script setup vapor>`, its shorthand `<script vapor>`, or a `vapor` marker on `<template>` enables Vapor compilation; template-only SFCs and `<script setup>` SFCs are supported, the Options API is not ✅[^clog].
2. **Per app.** An app made only of Vapor components starts with `createVaporApp(App).mount('#app')` and does not pull in the Virtual DOM runtime code; Vapor components inside a VDOM app created with `createApp()` need `createApp(App).use(vaporInteropPlugin)` ✅[^clog]. Since 3.6.0-rc.13, `runtime-core` tree-shakes the interop code when `vaporInteropPlugin` is not used ✅[^clog].

**What the compiler emits (rc.19 test snapshots):**
3. **Static structure.** A static template becomes one module-level `_template("<div><p>hello</p><input><span>", 3)` call; `render()` calls it as `t0()` and returns the node, with no other DOM work ✅[^vsnap].
4. **Dynamic text and props.** A reactive interpolation becomes a `_renderEffect` that calls `_setText` on the text node found with `_txt()`; an interpolation of constants is set once with `_setText` and no effect; a dynamic attribute and text in one element share one effect ✅[^vsnap].
5. **Events.** A click handler is attached directly with `_on(n0, "click", e => _ctx.handleClick(e))` ✅[^vsnap].
6. **Control flow.** `v-if` compiles to `_createIf` with a condition getter and a branch function, and a keyed `v-for` to `_createFor(source, renderItem, keyFunction, flags)`; in the snapshot with a single `<tr>` per row the flags are `8 /* IS_SINGLE_NODE */` ✅[^vsnap].
7. **`v-for` flags in the lab.** With `@vue/compiler-vapor` 3.6.0-rc.19, a single-root `<li>` item compiled to `9 /* FAST_REMOVE, IS_SINGLE_NODE */`, and a `<template v-for>` with two `<li>` per item compiled to `65 /* FAST_REMOVE, WRAPPED_ROWS */`, without `IS_SINGLE_NODE`; the render-item function returned `[n2, n3]` ✅[^lab]. `IS_SINGLE_NODE` therefore marks single-root items only in these outputs.

**Events and delegation:**
8. **Direct by default (since rc.2).** 3.6.0-rc.2 (2026-07-22) made a breaking change: DOM listeners attach directly to elements by default, because automatic delegation to `document` could let an ancestor's `stopPropagation()` keep a child handler from running ✅[^clog].
9. **`.delegate` to opt in.** Document-level delegation is an explicit optimization through the Vapor-only `.delegate` modifier for supported static events, and `compilerOptions.eventDelegation` was removed ✅[^clog]. In the lab, `@click="f"` compiled to `_on(n0, "click", e => _ctx.f(e))`, and `@click.delegate="f"` to a module-level `_delegateEvents("click")` plus `n0.$evtclick = _createInvoker(e => _ctx.f(e))` on the element ✅[^lab].

## Worked example
The lab compiled the VDOM example template of `vue/rendering/template-compiler-and-optimizations.md` without its list (`<div class="static">` holding `<p>Hello</p>`, `<p :class="cls">{{ msg }}</p>` and `<span v-if="ok">yes</span>`) with `@vue/compiler-vapor` 3.6.0-rc.19 and printed this code, imports left out ✅[^lab]:

```js
const t0 = _template("<span>yes", 2)
const t1 = _template("<div class=static><p>Hello</p><p> </p>", 1)

export function render(_ctx) {
  const n4 = t1()
  const n0 = _next(_child(n4))
  const x0 = _txt(n0)
  _renderEffect(() => {
    _setClass(n0, _ctx.cls)
    _setText(x0, _toDisplayString(_ctx.msg))
  })
  _setInsertionState(n4, 2)
  const n1 = _createIf(() => (_ctx.ok), () => {
    const n3 = t0()
    return n3
  }, null, 33 /* TRUE_SINGLE_ROOT, TRUE_NO_SCOPE */)
  return n4
}
```

Step by step:
1. **Create.** `t1()` creates the root `<div class=static>` with both `<p>` elements from one HTML string; the static `<p>Hello</p>` never appears again in the code.
2. **Find.** `_next(_child(n4))` walks to the second `<p>`, and `_txt(n0)` to its text node.
3. **Update.** One `_renderEffect` sets the class and the text directly when `cls` or `msg` changes; there is no new tree and no comparison.
4. **Branch.** `_createIf` creates the `<span>` from `t0()` while `ok` is true.

In the VDOM output of that template, the same `<p>` is a vnode flagged `3 /* TEXT, CLASS */` ✅[^lab]; here the effect sets its class and text directly.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `v-memo` in a Vapor component | Ignored; since 3.6.0-rc.11 the compiler warns ✅[^clog]. In the lab: `v-memo is not supported in Vapor mode and will be ignored.`, and the output had only the plain text effect ✅[^lab] | `v-memo` is listed as unsupported in Vapor Mode ✅[^clog] |
| Options API, `app.config.globalProperties`, `@vue:xxx` per-element lifecycle events | Not supported ✅[^clog] | Vapor supports a subset of APIs by design ✅[^clog] |
| `getCurrentInstance()` | Returns `null` in Vapor components ✅[^clog] | Features that depend on the component public instance proxy are not available ✅[^clog] |
| A template ref on a component | Does not expose `$el`, `$props`, `$attrs`, `$slots` or `$refs` ✅[^clog] | Same reason ✅[^clog] |
| A component written as a render function or JSX | Stays a VDOM component and needs interop inside a Vapor app ✅[^clog] | Vapor is a compilation mode for SFC templates ✅[^clog] |
| A Vapor app installs `vaporInteropPlugin` to host VDOM components | Works, but pulls in the VDOM runtime and offsets the smaller bundle ✅[^clog] | Interop needs the VDOM runtime ✅[^clog] |
| Vapor and VDOM components nested in each other | Standard props, events and slots work; not every edge case does, and a VDOM-based component library may have rough edges ✅[^clog] | The interop layer does not yet cover every case ✅[^clog] |
| Calling `slots.default()` to check whether a slot has content | Runs the slot's rendering logic: it may create blocks and DOM nodes, register effects and claim SSR DOM during hydration ✅[^clog] | In Vapor, a slot call is not a side-effect-free inspection; leave slot rendering to `<slot />` ✅[^clog] |
| A behaviour that differs slightly from VDOM Mode | Not treated as a breaking change unless the behaviour was documented ✅[^clog] | The two rendering modes are fundamentally different ✅[^clog] |
| Release notes before rc.2 | The rc.1 "About Vapor Mode" notes still say eligible events are delegated to `document`, so an ancestor's `stopPropagation()` stops the delegated handler ✅[^clog] | Superseded by the rc.2 breaking change (How it works step 8): the later release governs |
| Custom directives | Use a different interface: a function of the node and a reactive getter for the value, optionally returning a cleanup function ✅[^clog] | Effects set up inside it with `watchEffect()` are released automatically when the component unmounts ✅[^clog] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `createVaporApp()`, all components Vapor | No Virtual DOM runtime code; a drastically smaller baseline bundle ✅[^clog] | Only the Vapor subset of APIs; every VDOM component (render functions, JSX, VDOM libraries) needs interop, which brings the VDOM runtime back ✅[^clog] |
| `createApp()` + `vaporInteropPlugin`, Vapor for some pages | Vapor where it matters, e.g. one performance-sensitive page, the team's recommended partial use ✅[^clog] | Both runtimes ship; interop edge cases; keep distinct regions per mode and avoid mixed nesting ✅[^clog] |
| Stay on VDOM Mode (Vue 3.5 stable) | A stable release line, with `v-memo` and the Options API, which Vapor does not support ✅[^clog] | No Vapor gains |

## Takeaways
- Treat Vapor Mode as a release-candidate feature on 2026-12-16: try it on one performance-sensitive page or a small new app, not as a migration target for a whole app.
- Keep Vapor and VDOM components in separate regions of the app; avoid nesting them inside each other. [rule-candidate]
- Remove `v-memo` from components you switch to Vapor, and do not inspect slots by calling them.
- Use `.delegate` only on purpose: since rc.2, events attach directly to elements by default.

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, `@vue/compiler-vapor` 3.6.0-rc.19 with its own `@vue/compiler-dom` 3.6.0-rc.19; probe `src/vapor.mjs`, output `research/vue/lab-2026-12-16/out/vapor.txt`, the compiler probe's sample template without its `v-for`; the VDOM output of the same `<p>` is in `out/compiler.txt`; probe `src/vapor-more.mjs`, output `research/vue/lab-2026-12-16/out/vapor-more.txt`, single- and multi-root `v-for`, `v-memo`, `@click` and `@click.delegate`). [^lab]
- `vue/rendering/rendering-deep-dive.md` — the judged deep dive this doc was distilled from.
- [Rendering Mechanism](https://vuejs.org/guide/extras/rendering-mechanism.html) — Vue.js, living. Rank 1. Backs: what a VDOM re-render does. [^mech]
- [CHANGELOG.md at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/CHANGELOG.md) — Vue.js core team, 2026. Rank 1. Backs: alpha.1 and rc.19 dates, About Vapor Mode, opting in, apps and interop, feature compatibility, usage considerations, behaviour consistency, the rc.2 delegation change, rc.11 `v-memo` warning, rc.13 interop tree-shaking. [^clog]
- [compiler-vapor compile test snapshots at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/__tests__/__snapshots__/compile.spec.ts.snap) — Vue.js core team, 2026. Rank 1. Backs: `_template`, `_renderEffect`, `_setText`, `_setProp`, `_on`, `_createIf`, `_createFor` output. [^vsnap]

## Related
- `vue/rendering/template-compiler-and-optimizations.md` — the VDOM output of the same template.
- `vue/rendering/virtual-dom-and-patching.md` — the renderer Vapor replaces.
- `vue/rendering/performance.md` — the optimizations available in VDOM Mode.
- `vue/rendering/rendering-deep-dive.md` — the full narrative with all sources.
- `vue/versions-and-migration.md` — Vue release lines.
- `vue/lab-setup.md` — how the lab probes were run.
- `javascript/browser/dom-node-classes-and-content.md` — the DOM nodes the Vapor code sets directly.
