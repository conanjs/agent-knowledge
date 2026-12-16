# Run report: Vue reactivity deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdicts:** round 1 FAIL, 4.0 (citations 5, ranks 4, grounding 3, structure 4; 80 of 80 checkable). Two claims unbacked: that `markRaw()` sets the skip flag, and that `allowRecurse` was removed in 3.6; fixed with the 6 smaller findings. Round 2 PASS, 4.25 (5, 4, 4, 4; 80 of 80 checkable). All quotes found (9, then 3).
2. **Warnings left after the PASS:** §3.1 leaves out trap conditions (built-in symbols not tracked; a write over a key holding a ref sets its `.value`); §5.1 `deep` row "default `false`" without pointing to §6.13; §6.13's cross-reference; §6.22 does not cite the Rank 1 definition of `triggerRef`; §6.9 "must" without ✅ where the guide says "should"; some §6 entries lack an "Instead" line; §4 restates the docs' examples.
3. **Tokens of the agents it started:** taxonomy 80,904; ground-truth (CAP 6) 147,629; practitioner 95,118; pitfall 96,533; judge round 1 187,528; judge round 2 202,704; 810,416 in all.
4. **Tier B ranks:** Rank 1 vuejs.org, vuejs/core at v3.5.47 and v3.6.0-rc.19, blog.vuejs.org, stackblitz/alien-signals; Rank 6 certificates.dev. Proposed rules (none added): `vuejs.org/` 1, `blog.vuejs.org/` 1, org rule `github.com/vuejs/` 1. The ledger check needs `--cap 6` (one cap for all profiles).
5. **Conflicts:** open (both Rank 6, §6): §6.14 the cause of the 3.5.x memory growth in issue #11901; §6.22 whether `triggerRef` updates child components. Settled by the 3.5.47 source: the `deep` default, the `WatchSource` type, the guide's simplified storage model, when a `pre` watcher runs.
6. **Terms:** dropped "Vapor Mode" (run 3); none renamed.
7. **Left out for want of a source:** how `flush` maps to scheduler jobs (`apiWatch.ts` not saved); `ref.ts`, `reactive.ts`, `effectScope.ts` internals (`detached`); an official statement that 3.6 keeps the public API, 3.6 performance figures, 3.6 RC regressions (#16112), `allowRecurse` in 3.5 vs 3.6. Cut for the 80-claim limit: the monaco-editor loop case, the `useImmer` sentence. Not covered: components, rendering, Vapor, TypeScript, SSR, `storeToRefs`, the Options API, `toRef`/`toValue`/`isRef`.
8. **Lab requests:** computed with an unchanged value and a dependent effect (3.5 and 3.6); `watch(reactiveObj)` deep unset vs `false`; watcher and component update order in one tick; `triggerRef` and a child prop; getter returning an array vs an array of getters; `has`/`hasOwnProperty` tracking and `Object.defineProperty`; `onWatcherCleanup` after `await`; the §4 examples on 3.6.0-rc.19.

## Caller's checks (2026-12-16)

- `verdicts/round-2.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Tokens: orchestrator's own 252,481; with its agents, 1,062,897. Wall clock about 68 minutes.
- Lab (`research/vue/lab-2026-12-16/out/reactivity.txt`, `reactivity-more-vue.txt`, `reactivity-more-vue36.txt`; the same results on 3.5.47 and 3.6.0-rc.19): a computed whose value stayed the same did not re-run a dependent effect; `watch(reactive)` fired on a nested change with `deep` unset and not with `deep: false`; order in one tick `sync watcher > pre watcher > parent update > child update > post watcher`; `triggerRef` on a `shallowRef` passed as a prop did not re-render the child (same array identity); a getter returning a new array fired when an unrelated dependency changed, an array of getters did not; `'x' in proxy` and `proxy.hasOwnProperty('y')` were tracked, `Object.defineProperty` on the proxy triggered nothing; `onWatcherCleanup` after `await` warned "no active watcher"; `effectScope().stop()` stopped its watcher.
- Promoted to `knowledge/vue/reactivity/reactivity-deep-dive.md`.
