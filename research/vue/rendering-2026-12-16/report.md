# Run report: Vue rendering deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdicts:** round 1 FAIL, 4.0 (citation 5, rank 5, grounding 2, structure 4; 72 of 72 checkable). Three critical: Vapor said to ship "only in release candidates" (the changelog has it from 3.6.0-alpha.1); twice "clones" the template, which the cited snapshots do not say; plus 6 dropped conditions, all patched. Round 2 PASS, 4.5 (5, 5, 4, 4; 72 of 72). After the PASS only front matter changed.
2. **Warnings left:** §3.3 lists `TEXT` under the non-`FULL_PROPS` branch though `renderer.ts` checks it for every positive flag; §3.5 says every keyed `v-for` gets `8 /* IS_SINGLE_NODE */` (only single-root items); §5.4 drops "Many" from "Many of Vue's APIs are tree-shakable"; §6.6 "skips" for "may skip"; §2 has two mechanism details.
3. **Tokens of the agents it started:** taxonomy 79,782; ground-truth 126,414; practitioner 94,950; pitfall 105,213; judge round 1 208,917; judge round 2 217,708; 832,984 in all.
4. **Tier B ranks:** Rank 1: 16 vuejs.org pages and vuejs/core files at v3.5.47 and v3.6.0-rc.19; Rank 4 svelte.dev/blog; Rank 6 aksr.dev. Proposed (none added): `vuejs.org/` 1, `github.com/vuejs/core/` 1, `svelte.dev/blog/` 4.
5. **Terms:** "static hoisting" → "Cache Static" for vnodes (3.5 term), "hoisting" kept for static values; "Virtual DOM mode" → "VDOM Mode"; "dynamic children" → `dynamicChildren`; the flag a `vnode.ts` comment calls "EVENTS" named `NEED_HYDRATION`; "shape flag" kept (`shapeFlags.ts`).
6. **Conflicts:** none open (Vapor event delegation rc.1 vs rc.2 breaking change in §6.14; in-place patch vs renderer and `v-memo` vs Vapor are scope differences; index keys: the docs govern, a Rank 6 blog backs only the harm). One round-2 judge quote not found verbatim (C25, a comment line between the two parts).
7. **Left out for want of a source:** the harm of `v-if` with `v-for` and of reusing a vnode; the full transform list and AST shape; the static-string threshold; block emission code for `v-if`/`v-for`; Vapor runtime internals; the release that shipped the #12708 fix; a keyed reorder's DOM moves; the JSX `tsconfig` setting. Not covered: patch flags in hydration, `createRenderer`, how `Transition` and `KeepAlive` render.
8. **Lab requests:** flags per binding and the static-string threshold; keyed vs unkeyed moves; `renderSlot` patch flag; `v-memo` symptoms (#4262, #12708); `v-if` + `v-for` runtime error; Vapor `_createFor` flags, `v-memo` warning, `@click.delegate` output.

## Caller's checks (2026-12-16)

- `verdicts/round-2.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Tokens: orchestrator's own 233,780; with its agents, 1,066,764. Wall clock about 66 minutes.
- Lab (`out/compiler.txt`, `compiler-flags.txt`, `diff.txt`, `vif-vfor.txt`, `vapor.txt`, `vapor-more.txt`): `TEXT` 1 for a sole dynamic text child; `:class` 2, `:style` 4, `:id` and `@click` 8 `PROPS`, object `v-bind` 16 `FULL_PROPS`, `:key` alone no flag; 4 consecutive static elements were 4 cached vnodes, 5 or more one `createStaticVNode`; keyed `[a b c d e]` → `[a c b e]` kept every surviving node (1 `insertBefore`, 1 `removeChild` on the list), unkeyed kept nodes in place and rewrote their text; a hand-written slot through `renderSlot` had `patchFlag` -2 (`BAIL`); `v-if` + `v-for` with the item in the condition: `TypeError: Cannot read properties of undefined (reading 'ok')` in the render function; Vapor `_createFor` flags `9 /* FAST_REMOVE, IS_SINGLE_NODE */` for single-root and `65 /* FAST_REMOVE, WRAPPED_ROWS */` for multi-root items; `v-memo` warned "v-memo is not supported in Vapor mode and will be ignored."; `@click` compiled to `_on(n0, "click", …)` and `@click.delegate` to `_delegateEvents("click")`. `v-memo` issues #4262/#12708 not reproduced.
- Promoted to `knowledge/vue/rendering/rendering-deep-dive.md`.
