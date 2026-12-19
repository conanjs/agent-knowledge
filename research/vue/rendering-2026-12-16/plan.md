# Plan: Vue rendering (template compiler, virtual DOM, renderer, Vapor mode, performance)

Status: **awaiting V's approval** · Written 2026-12-16 · Run 3 of `research/vue/research-plan.md` §5 (approved 2026-12-16).

## Question

How does Vue turn a template into DOM updates? Cover the template compiler (parse, transform, codegen), the compiler-informed virtual DOM (patch flags, blocks and tree flattening, cached static content), the renderer's patch and keyed children diff, render functions and JSX, Vapor mode in Vue 3.6 RC (what it compiles to, how to opt in, its limits; a release candidate on 2026-12-16, not stable), and the official performance guide (page load, updates, `v-once`, `v-memo`, `shallowRef` for large data, virtual lists).

Versions: Vue **3.5.47** (stable, `latest`, 2026-12-03); Vapor at **3.6.0-rc.19** (2026-12-11). Source claims cite `github.com/vuejs/core` at tag `v3.5.47`; Vapor claims cite tag `v3.6.0-rc.19` and say "release candidate". A behaviour that differs between 3.5 and 3.6 says which.

## Sub-questions per profile

| Profile | Sub-question (what it must find) |
|---|---|
| `taxonomy` | Vue's own names for the rendering pieces and what each is not: template, render function, virtual node (vnode), virtual DOM, compiler (parse → AST, transform, codegen), patch / "diffing" / reconciliation (which word Vue uses), mount vs. patch, patch flag, shape flag, block and block tree, tree flattening, dynamic children, static hoisting vs. static caching (the 3.5 term), `h()`, JSX, Vapor mode (and "VDOM mode"), `v-once`, `v-memo`, keyed vs. unkeyed (in-place patch) lists. Each term backed by vuejs.org or the source at the tag. |
| `ground-truth` | The mechanism and exact behaviour, with each rule's modal verb: the compile pipeline in `compiler-core` at `v3.5.47` (parse, the transform list, codegen output shape); the `PatchFlags` and `ShapeFlags` enums with their values (`shared/src/patchFlags.ts`, `shapeFlags.ts`); how blocks collect `dynamicChildren` and when a fragment or `v-if`/`v-for` opens a new block; how static content is cached in 3.5; `renderer.ts` `patch`, `patchElement` (flag fast paths), `patchKeyedChildren` (sync from start/end, mount/unmount, the longest-increasing-subsequence move step) and `patchUnkeyedChildren`; `h()` signatures and render-function rules from `render-function.html` (vnodes must be unique, how to render slots, directives via `withDirectives`); `v-once` and `v-memo` semantics from `built-in-directives.html`; Vapor at `v3.6.0-rc.19`: what `compiler-vapor` emits (direct DOM operations, templates, effects), how to opt in (`<script setup vapor>`, `createVaporApp`, the interop plugin), and what it does not support, from the source, the `minor` CHANGELOG (prefer the copy at tag `v3.6.0-rc.19`) and the 3.6 release notes. |
| `practitioner` | Worked examples with real input and output: a template and its compiled render function (from the guide, the Vue blog, release notes, or `template-explorer.vuejs.org` output shown on a page), showing patch flags, `_cache` / static caching and block calls; a keyed list update and what moves; a render function and JSX equivalent of a template (v-if, v-for, v-model, slots); `v-memo` on a large `v-for` list; `shallowRef` replacing a large array; a virtual list library the guide names; a Vapor component's compiled output and the opt-in steps; the guide's page-load advice (bundle size, code splitting, choosing SSR/SSG). Sources: vuejs.org guide pages, blog.vuejs.org (3.5, 3.6 posts), maintainers' talks or posts, release notes. |
| `pitfall` | Misconceptions and failure modes, each with the source that refutes it and the harm: "the virtual DOM is always faster than direct DOM"; index or missing `key` on lists with state; `v-if` and `v-for` on one element (precedence); hand-written render functions and JSX lose compile-time optimizations (no patch flags, full diff); reusing one vnode twice in a tree; `v-memo` with a missing dependency (stale UI) or on a `v-for` that is not on the same element; `v-once` content that never updates; mutating inside a `shallowRef` not triggering an update; props stability in lists (passing a value that changes for every item); too many component abstractions in large lists; Vapor mode assumptions (that it is stable, that every feature and library works in it, mixing Vapor and VDOM components); issues in vuejs/core with the version that fixed them. |

## Out of scope, and what the knowledge base already covers

Out of scope here (other runs of the Vue plan, or other topics):
- Reactivity internals (`ref`, `reactive`, effects, scheduler, `nextTick`, the 3.6 alien-signals refactor) → run 1, `knowledge/vue/reactivity/` (in progress, not yet in `knowledge/`). Here `shallowRef` appears only as a performance technique, linked to that run.
- Components, slots, lifecycle, `KeepAlive`, async components → run 2, `knowledge/vue/components/`.
- SSR, hydration and `renderToString` → run 5, `knowledge/vue/ssr/`. Page-load advice from the performance guide mentions SSR/SSG only as an option.
- TypeScript typing of render functions and JSX → run 4, `knowledge/vue/typescript/`.
- Vite and `@vitejs/plugin-vue` build internals → `knowledge/vite/` (written by a sibling session; not present in this worktree on 2026-12-16, linked by path once it lands).
- Vue 2's renderer, UI libraries, benchmark numbers we would have to run ourselves (the lab in plan §6 may later run one compiler-output probe).

Already in `knowledge/`, linked from `## Related` rather than repeated:
- `knowledge/javascript/browser/browser-platform-deep-dive.md` and `knowledge/javascript/browser/dom-node-classes-and-content.md` — the DOM tree and node classes the renderer manipulates.
- `knowledge/javascript/best-practices/browser-rendering-and-interaction.md` — long lists, forced layout and frame budget in plain DOM code (framework-independent side of virtual lists).
- `knowledge/javascript/best-practices/browser-loading-and-delivery.md` — code splitting and loading order (the page-load side of the performance guide).
- `knowledge/javascript/best-practices/browser-component-frameworks.md` — the React side of list keys and memoization (`JB-F1`, `JB-F5`); this doc gives Vue's own rules and does not compare.
- `knowledge/javascript/` (Proxy, event loop) and `knowledge/js-runtime/` — the language and engine underneath.

## Settings

- `topic:` `vue/rendering` (a new folder of the new `knowledge/vue/` topic created by this plan's parent, `research/vue/research-plan.md` §3; the doc is promoted there as `rendering-deep-dive.md`).
- `MODE`: `full-verified`.
- `CAP`: 4 sources per profile.
- Seeds (all are the project's own home, tier B, Rank 1 by `_system.md` §4.1; workers confirm each URL and rank it):

| Profile | Seeds |
|---|---|
| `taxonomy` | https://vuejs.org/guide/extras/rendering-mechanism.html, https://vuejs.org/guide/extras/render-function.html, https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts |
| `ground-truth` | https://github.com/vuejs/core/tree/v3.5.47/packages/compiler-core, https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts, https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts, https://vuejs.org/api/built-in-directives.html, https://github.com/vuejs/core/tree/v3.6.0-rc.19/packages/compiler-vapor |
| `practitioner` | https://vuejs.org/guide/extras/render-function.html, https://vuejs.org/guide/best-practices/performance.html, https://vuejs.org/guide/extras/rendering-mechanism.html, https://github.com/vuejs/core/blob/minor/CHANGELOG.md |
| `pitfall` | https://vuejs.org/guide/best-practices/performance.html, https://vuejs.org/api/built-in-directives.html, https://vuejs.org/guide/extras/render-function.html, https://github.com/vuejs/core/blob/minor/CHANGELOG.md |

- Probes: none planned in the harness (`node24` probes run with no network and cannot import `vue`). Compiler-output claims rest on saved pages and the source at the tag; the topic lab (plan §6) may run one later.
- Doc size: at most 80 ✅ claims.

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| Workers | 4 × ~135k (measured at CAP 4) | ~540k |
| Judge, round 1 | ~80 claims × ~2,600 | ~210k |
| Judge, patch rounds (if FAIL) | up to 2 × ~210k | 0–420k |
| Orchestrator (reading passages, writing, scripts) | measured range of earlier runs | ~250k |
| **Total** | | **~1.0M (one judge round) to ~1.4M (two patch rounds)** |
