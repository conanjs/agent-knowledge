# Plan: Vue reactivity (run 1 of `research/vue/research-plan.md`)

Status: **approved 2026-12-16** (caller passed `APPROVED: yes` under `research/vue/research-plan.md` §5 run 1) · Written 2026-12-16 · Mode `full-verified` · CAP 4 (`ground-truth`: 6)

## Question

How does Vue's reactivity system work in Vue 3.5.47 (the current stable major), and what does the 3.6 release candidate (3.6.0-rc.19) change? Covers `ref`, `reactive` (a `Proxy`), `shallowRef` / `shallowReactive`, `readonly`, `computed` (lazy, cached, version counting since 3.5), `watch` / `watchEffect` (sources, `deep` as a number, `once`, `onWatcherCleanup`, flush `pre` / `post` / `sync`), `effectScope`, the scheduler and `nextTick`, and the alien-signals based refactor in 3.6. Source claims cite `github.com/vuejs/core` at tag `v3.5.47`; 3.6 claims cite tag `v3.6.0-rc.19` and say "release candidate".

## Sub-questions per profile

| Profile | Sub-question (the worker's `QUESTION`) | Must find |
|---|---|---|
| `taxonomy` | What are Vue's own names for the parts of its reactivity system, what does each name mean, and what is each one not? | The official terms and their definitions from vuejs.org and the source: ref, reactive proxy (and "raw" object), shallow ref / shallow reactive, readonly proxy, computed ref, effect / reactive effect, dependency (`Dep`) and subscriber, tracking and triggering, watcher and watch source, watcher flush timing, cleanup, effect scope, scheduler job / queue, `nextTick`, "deep" reactivity, ref unwrapping; the 3.6 terms (signals, alien-signals, link) as the 3.6 source names them. For each, what it is not (for example: a ref is not a proxy; a computed is not a watcher; `readonly` is not a deep freeze). |
| `ground-truth` | What is the exact behaviour and mechanism of Vue 3.5.47's reactivity APIs, from the API reference and the source at tag `v3.5.47`, and what does the source at `v3.6.0-rc.19` change? | Each API's signature, options and defaults, with the page's modal verbs: `ref`, `reactive`, `shallowRef`, `shallowReactive`, `readonly`, `shallowReadonly`, `toRaw`, `markRaw`, `triggerRef`, `customRef`, `computed` (getter / setter, `previous` value), `watch` (source kinds, `immediate`, `deep: true \| number`, `once`, `flush`), `watchEffect`, `watchPostEffect`, `watchSyncEffect`, `onWatcherCleanup`, the returned handle (`pause` / `resume` / `stop`), `effectScope`, `getCurrentScope`, `onScopeDispose`, `nextTick`. The mechanism from the source: proxy `get` / `set` traps and collection handlers, the `Dep` and its `version`, the global version and computed's dirty check (3.5), the batch of triggered effects, the job queue in `runtime-core/src/scheduler.ts` and the order of `pre` / `post` jobs, `nextTick`'s promise. The 3.6 RC change to `packages/reactivity` (what alien-signals replaces, what stays API-compatible). |
| `practitioner` | How do Vue's maintainers and official guide show reactivity used in practice, with real code and its output? | Worked examples with real input and output: the guide's reactivity fundamentals, computed and watchers pages, "Reactivity in Depth" (its simplified `track` / `trigger` model, debugging hooks `onTrack` / `onTrigger`, integration with external state), the Vue 3.5 release post (the reactivity refactor's memory and performance numbers, `onWatcherCleanup`, `deep` as a number, pause / resume), and a maintainer's write-up or release note on 3.6 reactivity if one exists. |
| `pitfall` | What do developers commonly get wrong about Vue reactivity, what breaks when they do, and what should they do instead? | Misconceptions and failure modes with the harm each causes: destructuring a reactive object or replacing it whole loses reactivity; comparing a proxy to its raw object (identity); ref unwrapping that does not happen (in arrays, `Map`, nested template expressions); side effects or async work in a computed getter, mutating a computed's value; watching a reactive property directly instead of a getter; deep watching large objects (cost); a watcher created asynchronously in `setup` is not stopped with the component (leak); reading the DOM in a `pre` watcher; `sync` flush cost; forgetting `nextTick` after a state change; `markRaw` and `shallowRef` misuse; issues against `vuejs/core` with the version that fixed them. Each item states the false belief, what holds instead, and the source. |

## Out of scope

- Components, props, `<script setup>`, lifecycle hooks, composables (run 2, `components-2026-12-16`): this doc mentions them only where a watcher's lifetime depends on the component.
- The template compiler, the renderer and Vapor mode's compiled output (run 3, `rendering-2026-12-16`): this doc covers only how the render effect is scheduled.
- Typing `ref` / `reactive` / `computed` in TypeScript (run 4), SSR and per-request state (run 5), Pinia stores and `storeToRefs` (run 6), the version history and the 3.5 change list as a whole (run 7).
- Vue 2's `Object.defineProperty` reactivity, the removed Reactivity Transform, the Options API's `data` / `watch` options beyond a one-line pointer.
- JavaScript itself, linked instead of repeated:
  - `knowledge/javascript/misc/proxy-eval-currying-and-reference-type.md`: `Proxy`, `Reflect`, traps, why a proxy cannot see internal slots (`Map`) or private fields.
  - `knowledge/javascript/async/event-loop-and-async-await.md`: the microtask queue that `nextTick` and the scheduler's flush rely on.
  - `knowledge/javascript/object-properties/property-descriptors-and-accessors.md`: getters and setters (how a ref's `.value` is tracked).
  - `knowledge/javascript/best-practices/strings-and-collections.md` (`JE-S6`, read the raw object instead of a proxy in hot loops) and `knowledge/performance/code-review/problem-classes-javascript-engine.md` (`proxy-in-hot-loop`): the measured cost of reading through a `reactive()` proxy and the `toRaw()` remedy. The doc links them and does not repeat their numbers.

No other doc in `knowledge/` covers Vue; `knowledge/vite/` does not exist yet in this worktree (a sibling session writes it), so it is not linked.

## Doc settings

- `topic: vue/reactivity`. This folder does not exist yet: `knowledge/vue/` is new, and the folder is created when V promotes the doc (per the caller and `research/vue/research-plan.md` §3).
- `MODE: full-verified`, `CAP: 4` sources per profile, except `ground-truth` at 6 (raised at approval).
- `applies-to`: Vue 3.5.47; Vue 3.6.0-rc.19 (release candidate) for the 3.6 section.
- Probes: the harness's `node24` runtime has no network, so it cannot import `vue`. Probes are limited to plain JavaScript that shows a mechanism the doc states (for example a minimal `track` / `trigger` with `Proxy`, or microtask order behind `nextTick`), each worded as an observation. Behaviour of `vue` itself is backed by the saved pages and source, not by probes; the topic's separate lab (`research-plan.md` §6) is out of this run.

## Seeds per profile

All profiles may use any seed; this is who gets each first. A source is one page, whichever worker saves it.

| Profile | Seeds |
|---|---|
| `taxonomy` | https://vuejs.org/guide/essentials/reactivity-fundamentals.html, https://vuejs.org/guide/extras/reactivity-in-depth.html, https://vuejs.org/api/reactivity-core.html |
| `ground-truth` | https://vuejs.org/api/reactivity-core.html, https://vuejs.org/api/reactivity-advanced.html, https://vuejs.org/api/general.html#nexttick, https://github.com/vuejs/core/tree/v3.5.47/packages/reactivity (save the source files themselves, such as `src/dep.ts`, `src/computed.ts`, `src/watch.ts`, and `packages/runtime-core/src/scheduler.ts`, not the directory listing). Candidate from the request, to be confirmed: https://github.com/vuejs/core/tree/v3.6.0-rc.19/packages/reactivity |
| `practitioner` | https://vuejs.org/guide/essentials/computed.html, https://vuejs.org/guide/essentials/watchers.html, https://vuejs.org/guide/extras/reactivity-in-depth.html, https://blog.vuejs.org/posts/vue-3-5 |
| `pitfall` | https://vuejs.org/guide/essentials/reactivity-fundamentals.html (its "Limitations of `reactive()`" and ref-unwrapping caveats), https://vuejs.org/guide/essentials/computed.html (its "Best Practices"), https://vuejs.org/guide/essentials/watchers.html |

Risk: with CAP 4, `ground-truth` has more targets (three API pages, several source files, the 3.6 source) than sources. It saves the API pages and the source files that hold the version counting and the scheduler first; 3.6 coverage may then be thin. Resolved at approval: `ground-truth` runs at CAP 6 (about +70k tokens).

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| Workers | 3 × ~135k (measured, CAP 4) + ~200k (`ground-truth`, CAP 6) | ~610k |
| Judge | ~80 claims × ~2,600 per claim, 1 round; up to 3 rounds with 2 patches | ~210k (up to ~630k) |
| Orchestrator (this agent: reading passages, writing, checks) | measured on earlier runs | ~250k |
| **Total** | | **~1.07M (up to ~1.5M with 2 patch rounds)** |
