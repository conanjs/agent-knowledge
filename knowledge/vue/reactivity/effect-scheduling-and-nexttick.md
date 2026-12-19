---
schema: knowledge-doc/v1
type: concept
topic: vue/reactivity
status: verified
applies-to: ["Vue 3.5.47 (reactivity and runtime-core source at tag v3.5.47; dev build in the lab)", "Vue 3.6.0-rc.19 (release candidate)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, reactivity, scheduler, nexttick, flush, pre, post, sync, batching, effectscope, onscopedispose, recursion-limit, alien-signals, vue-3-6]
derived-from: [vue/reactivity/reactivity-deep-dive.md]
ranked-sources: true
---

# Vue effect scheduling, `nextTick()` and effect scopes

## Summary
**TL;DR:** Vue does not apply DOM (Document Object Model, the page's element tree) updates synchronously: it buffers them until the "next tick" so that each component updates once however many changes were made, and `nextTick()` waits for that flush ✅[^api-general]. In Vue 3.5.47 component updates and watcher callbacks are jobs in one queue, flushed once in a microtask, parent before child, with `flush: 'post'` callbacks after the queue and `flush: 'sync'` ones during the write itself ✅[^src-scheduler][^api-core][^lab]. An `effectScope()` collects computeds and watchers so they can be stopped together ✅[^api-adv]; Vue 3.6 (3.6.0-rc.19, a release candidate) replaces the reactivity core with a port of alien-signals ✅[^changelog36].
**Use this when:** you read the DOM after a state change; you pick a watcher's `flush`; a watcher sees the old DOM or fires too often; you get "Maximum recursive updates exceeded"; you need effects created outside a component to stop; you check what 3.6 changes underneath.
**Not this doc:** what is tracked and how → `vue/reactivity/refs-and-reactive-proxies.md`; what `computed` and watchers compare → `vue/reactivity/computed-and-watchers.md`; signatures → `vue/reactivity/reactivity-api-reference.md`.

## Problem
Code that writes state and reads the DOM on the next line sees the old DOM, because DOM updates are not applied synchronously ✅[^guide-fund]. By default a watcher's callback runs before its owner component's DOM update, so the owner's DOM is still in its pre-update state there ✅[^guide-watchers]. Switching to `flush: 'sync'` removes batching: such a watcher fires on every mutation, which the guide warns against for data mutated many times synchronously, such as arrays ✅[^guide-watchers]. And a watcher created in an async callback is not bound to its component and leaks unless stopped manually ✅[^guide-watchers].

## Mental model
**Analogy:** a kitchen ticket rail. During a burst of orders, tickets (jobs) pile up on the rail and a duplicate ticket is not hung twice; the cook starts only once the waiter has finished talking (a microtask after the current code), and cooks the main course for each table before its side dishes (parent before child). Desserts (`post` jobs) come after every main course. A `sync` watcher is a customer shouting straight into the kitchen at once, and `nextTick()` is asking "tell me when this round of tickets is done".

Terms used below:
- **Microtask**: a callback the JavaScript engine runs right after the current synchronous code finishes, before timers or rendering; a resolved promise's `.then()` is one. Example: `Promise.resolve().then(flushJobs)`.
- **Job**: one unit of queued work, such as a component's update function or a watcher callback. Example: the job that re-renders `<Child>`.
- **Flush**: one pass of the scheduler that runs every queued job. Example: the microtask in which three writes to `count` produce one re-render.

**Artifact:** three watchers on one ref with different `flush` values, outside any component; the order Vue 3.5.47 recorded in the lab ✅[^lab]:
```js
const s = ref(0)
const order = []
watch(s, () => order.push('pre'))                       // default flush: 'pre'
watch(s, () => order.push('post'), { flush: 'post' })
watch(s, () => order.push('sync'), { flush: 'sync' })
s.value = 1; order.push('after-write')
s.value = 2; order.push('after-second-write')
await nextTick(); order.push('after-nextTick')
// lab: sync > after-write > sync > after-second-write > pre > post > after-nextTick
```
The `pre` and `post` callbacks ran once each for the two writes; in a second probe two writes in one tick gave one `pre` callback ✅[^lab].

## How it works
Five actors take part:
- **A write** — its job: start the notification, via `Dep.trigger()` ✅[^src-dep].
- **The batch** — its job: hold notified effects until the outermost batch ends, via `startBatch()` and `endBatch()` ✅[^src-effect].
- **The scheduler queue** — its job: order and run component updates and watcher callbacks once per flush, via `queueJob()` and `flushJobs()` ✅[^src-scheduler].
- **The caller of `nextTick()`** — its job: wait for the flush, via the promise it returns ✅[^src-scheduler].
- **An effect scope** — its job: decide how long effects live, via `run()` and `stop()` ✅[^api-adv].

1. **Write and notify.** `Dep.trigger()` increments the dependency's version and the global version, then notifies its subscribers inside a batch ✅[^src-dep]; subscribers are notified in reverse order and run in their original order when the batch ends ✅[^src-dep].
2. **Batch.** A running effect ignores a notification unless it allows recursion; otherwise it is batched once ✅[^src-effect]. `endBatch()` does nothing until the outermost batch ends; it then triggers every batched effect that is still active, keeps going if one throws, and rethrows the first error at the end ✅[^src-effect]. A triggered effect is queued if it is paused, calls its `scheduler` if it has one, and otherwise re-runs only if it is dirty ✅[^src-effect]; a trigger that arrives while it is paused is remembered and run once on `resume()` ✅[^src-effect].
3. **Three flush timings.** By default watchers run just prior to component rendering; `flush: 'post'` defers them until after rendering; `flush: 'sync'` fires the watcher immediately when a dependency changes ✅[^api-core]. Watcher callbacks other than `sync` ones are batched like component updates, to avoid duplicate calls ✅[^guide-watchers].
4. **One flush per tick.** Queuing a job schedules `flushJobs` once, as a microtask on a resolved promise ✅[^src-scheduler]. The queue is kept sorted by increasing job id, so components update parent before child; a `pre` watcher has its component's update id and is inserted just before that update job ✅[^src-scheduler]. A job without an id sorts as -1 when it is a `PRE` job and as `Infinity` otherwise ✅[^src-scheduler].
5. **Post jobs and repeats.** After the main queue, the post-flush callbacks run, de-duplicated and sorted by id; the flush promise is cleared, and the loop repeats while either queue has new jobs ✅[^src-scheduler].
6. **`nextTick()`.** It returns the current flush promise, or a resolved one when no flush is pending, with the callback chained on it ✅[^src-scheduler]. Awaiting it therefore resumes after the queued updates and post callbacks of that flush have run.
7. **Recursion guard.** By default a job cannot trigger itself, because some built-in calls such as `Array.prototype.push` also read; component update functions and watch callbacks are the allowed exceptions ✅[^src-scheduler]. In development builds a job counted more than 100 times in one flush raises "Maximum recursive updates exceeded", which the message explains as a reactive effect mutating its own dependencies ✅[^src-scheduler].
8. **Effect scopes.** `effectScope()` captures the computeds and watchers created inside `scope.run(fn)`, and `scope.stop()` disposes them together; `run()` returns `undefined` when the scope is inactive ✅[^api-adv]. Each component's `setup()` runs in an effect scope, so `onScopeDispose()` can replace `onUnmounted` in reusable composition functions ✅[^api-adv]. Stopping a watcher's handle also removes it from the active scope ✅[^src-watch]. In the lab a `watch` created in a scope ran once before `scope.stop()` and not after it ✅[^lab].

### What Vue 3.6 changes (3.6.0-rc.19)
9. **The port.** The 3.6.0-rc.1 release note says 3.6 includes a major refactor of `@vue/reactivity` based on alien-signals that significantly improves the reactivity system's performance and memory usage; the note gives no figure ✅[^changelog36]. The change is listed under 3.6.0-alpha.1 as "refactor reactivity core by porting alien-signals (#12349)", next to "queuing effects in an array"; 3.6.0-alpha.2 lists "remove link check to align with 3.5" ✅[^changelog36].
10. **alien-signals.** Its README describes a push-pull signal algorithm related to Vue 3's propagation algorithm and Preact's doubly-linked list, with no arrays, sets, maps or function recursion in its algorithmic core ✅[^alien].
11. **One node type.** `system.ts` says it is ported from alien-signals and defines a `ReactiveNode` with deps and subscriber lists and flags, joined by `Link`s whose ends can be a computed, an effect or a scope ✅[^src36-system]. `propagate()` appends effects to an array buffer and walks on into a computed's own subscribers; the global version is bumped at the start of each tracking run ✅[^src36-system], where 3.5.47 bumps it on each write ✅[^src-dep]; and a computed that loses its last subscriber releases its deps ✅[^src36-system].
12. **Computed and effect.** A 3.6 computed re-evaluates on read when it is `Dirty`, or when it is `Pending` and `checkDirty()` finds a changed dependency ✅[^src36-computed]. Its `effect` property is deprecated because "computed no longer uses effect", and its `effect` and `dep` getters return the computed itself for backwards compatibility ✅[^src36-computed]. The `ReactiveEffect` class remains, now a `ReactiveNode`, and its options interface lists only `scheduler` and `onStop` besides the debug hooks ✅[^src36-effect].
13. **Observed behaviour.** The lab's eight reactivity checks (computed with an unchanged value, `deep` unset vs `false`, flush and component order, `triggerRef`, array getters, `in`/`hasOwnProperty`, `onWatcherCleanup` after `await`, `effectScope`) printed the same lines on 3.6.0-rc.19 as on 3.5.47 ✅[^lab].

## Worked example
A parent renders a child whose prop is `s`; three watchers with different `flush` values watch `s`; each `onBeforeUpdate` hook logs. One write, then `nextTick()` ✅[^lab]:
```js
const Child = { props: ['v'], setup(p) {
  onBeforeUpdate(() => order.push('child update')); return () => h('i', p.v) } }
createApp({ setup() {
  onBeforeUpdate(() => order.push('parent update'))
  return () => h('div', [h(Child, { v: s.value })]) } }).mount('#app')
watch(s, () => order.push('pre watcher'))
watch(s, () => order.push('post watcher'), { flush: 'post' })
watch(s, () => order.push('sync watcher'), { flush: 'sync' })
s.value = 1
await nextTick()
// lab, 3.5.47 and 3.6.0-rc.19: sync watcher > pre watcher > parent update > child update > post watcher
```

| Step | Logged | Why |
|---|---|---|
| `s.value = 1` | `sync watcher` | A `sync` watcher fires immediately on the change ✅[^api-core]; the parent's update and the other two watchers are queued, and one flush is scheduled as a microtask ✅[^src-scheduler] |
| Flush, main queue | `pre watcher` | The probe created the watchers outside any component; a job without an id sorts first when it is a `PRE` job ✅[^src-scheduler], which fits the observed order ✅[^lab] |
| Flush, main queue | `parent update`, `child update` | Jobs run by increasing id, so the parent updates before its child ✅[^src-scheduler] |
| Flush, post callbacks | `post watcher` | Post-flush callbacks run after the main queue ✅[^src-scheduler]; `flush: 'post'` defers a watcher until after rendering ✅[^api-core] |
| `await nextTick()` resumes | — | It awaited the promise of this flush ✅[^src-scheduler] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Reading the DOM right after a write | The old DOM: the API reference's example logs `0` before `await nextTick()` and `1` after it ✅[^api-general] | Updates are buffered until the next tick ✅[^api-general] |
| A default (`pre`) watcher reading its owner's DOM | The DOM is in its pre-update state; `flush: 'post'` gives the updated DOM ✅[^guide-watchers] | The callback runs after parent component updates (if any) and before the owner's DOM update ✅[^guide-watchers]; the API page says only "just prior to component rendering" ✅[^api-core], and the scheduler places a `pre` job right before its component's update ✅[^src-scheduler] |
| Many writes in one tick | One callback per `pre` or `post` watcher ✅[^guide-watchers]; in the lab two writes gave one `pre` call ✅[^lab] | Batched like component updates ✅[^guide-watchers] |
| `flush: 'sync'` on an array pushed in a loop | Fires on every mutation ✅[^guide-watchers] | Sync watchers have no batching; the API says the setting should be used with caution, as it can cause performance and data-consistency problems when several properties change at once ✅[^api-core] |
| An effect that writes what it reads | In development builds "Maximum recursive updates exceeded" once one job is counted more than 100 times in a flush ✅[^src-scheduler] | Watch callbacks and component updates may re-trigger themselves; the state must eventually stabilize ✅[^src-scheduler] |
| A watcher created in `setTimeout` or after an `await` | Not bound to the component; it must be stopped manually to avoid a leak ✅[^guide-watchers] | Only watchers created synchronously in `setup()` are stopped on unmount ✅[^guide-watchers]; an `effectScope()` gives such effects an owner to stop them with ✅[^api-adv] |
| `onScopeDispose()` with no active scope | A warning; since 3.5 passing `true` as the second argument suppresses it ✅[^api-adv] | There is no scope to register the callback on ✅[^api-adv] |
| Code that reads `computed.effect` | In 3.6.0-rc.19 the property is deprecated and returns the computed itself ✅[^src36-computed] | A 3.6 computed no longer uses an effect ✅[^src36-computed] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `flush: 'pre'` (default) | Batched; runs before the owner's DOM update, after parent updates ✅[^guide-watchers] | The owner's DOM is not yet updated ✅[^guide-watchers] |
| `flush: 'post'` (`watchPostEffect()`) | Sees the owner's updated DOM ✅[^guide-watchers] | Runs after rendering; a state change made there queues new jobs, and the flush loops again while either queue has new jobs ✅[^src-scheduler] |
| `flush: 'sync'` (`watchSyncEffect()`) | Fires at once, for rare cases such as invalidating a cache ✅[^api-core] | No batching; fine for simple boolean values, to be avoided on data mutated many times synchronously ✅[^guide-watchers] |

## Takeaways
- After a state change, `await nextTick()` before reading or measuring the DOM. [rule-candidate]
- Use `flush: 'post'` for a watcher that reads its own component's DOM; keep `flush: 'sync'` for rare cache-invalidation cases. [rule-candidate]
- Create watchers synchronously in `setup()`; for effects created elsewhere, run them in an `effectScope()` and stop the scope. [rule-candidate]
- Do not depend on the internal shape of `computed` or `ReactiveEffect`: 3.6 replaces it.

## Verification status
- Verified: 80 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0). Probe `src/reactivity.mjs`, output `research/vue/lab-2026-12-16/out/reactivity.txt`: `flush order: sync > after-write > sync > after-second-write > pre > post > after-nextTick`, `pre watcher calls after two writes in one tick = 1`. Probe `src/reactivity-more.mjs`, run with vue 3.5.47 and with vue 3.6.0-rc.19, outputs `out/reactivity-more-vue.txt` and `out/reactivity-more-vue36.txt` (the same eight result lines): check 3 `order: sync watcher > pre watcher > parent update > child update > post watcher`, check 8 `effectScope: watcher runs before/after stop = 1`. [^lab]
- `vue/reactivity/reactivity-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Global API: General, nextTick()](https://vuejs.org/api/general.html#nexttick) — Vue.js team, living. Rank 1. Backs: buffered DOM updates, `nextTick()` and its signature, the `0`/`1` example. [^api-general]
- [Reactivity Fundamentals](https://vuejs.org/guide/essentials/reactivity-fundamentals.html) — Vue.js team, living. Rank 1. Backs: DOM updates are not synchronous. [^guide-fund]
- [Watchers](https://vuejs.org/guide/essentials/watchers.html) — Vue.js team, living. Rank 1. Backs: batching, default callback timing, `flush: 'post'`, sync watchers, watchers created asynchronously. [^guide-watchers]
- [Reactivity API: Core](https://vuejs.org/api/reactivity-core.html) — Vue.js team, living. Rank 1. Backs: the three `flush` timings and the caution on `sync`. [^api-core]
- [Reactivity API: Advanced](https://vuejs.org/api/reactivity-advanced.html) — Vue.js team, living. Rank 1. Backs: `effectScope()`, `run()` and `stop()`, `setup()` in a scope, `onScopeDispose()` and its warning. [^api-adv]
- [packages/reactivity/src/dep.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts) — Vue.js team, 2026. Rank 1. Backs: `trigger()` bumps versions and notifies in a batch, notification order. [^src-dep]
- [packages/reactivity/src/effect.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts) — Vue.js team, 2026. Rank 1. Backs: batching once, `endBatch()`, what a triggered effect does, `pause()`/`resume()`. [^src-effect]
- [packages/reactivity/src/watch.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts) — Vue.js team, 2026. Rank 1. Backs: the handle removes the effect from its scope. [^src-watch]
- [packages/runtime-core/src/scheduler.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts) — Vue.js team, 2026. Rank 1. Backs: one microtask flush, sorting by id, `pre` jobs, jobs without ids, post-flush callbacks and repeats, `nextTick()`, the recursion rule and limit and its message. [^src-scheduler]
- [packages/reactivity/src/system.ts at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/reactivity/src/system.ts) — Vue.js team, 2026 (release candidate). Rank 1. Backs: ported from alien-signals, `ReactiveNode` and `Link`, `propagate()`, the global version per tracking run, released deps. [^src36-system]
- [packages/reactivity/src/computed.ts at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/reactivity/src/computed.ts) — Vue.js team, 2026 (release candidate). Rank 1. Backs: `Dirty`/`Pending` and `checkDirty()`, the deprecated `effect`, the compatibility getters. [^src36-computed]
- [packages/reactivity/src/effect.ts at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/reactivity/src/effect.ts) — Vue.js team, 2026 (release candidate). Rank 1. Backs: `ReactiveEffect` as a `ReactiveNode`, the options interface. [^src36-effect]
- [CHANGELOG.md at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/CHANGELOG.md) — Vue.js team, 2026. Rank 1. Backs: the rc.1 note on the alien-signals refactor, the alpha.1 and alpha.2 entries. [^changelog36]
- [alien-signals README](https://github.com/stackblitz/alien-signals) — alien-signals project, living. Rank 1. Backs: the push-pull algorithm and its constraints, as the project describes them. [^alien]

## Related
- `vue/reactivity/refs-and-reactive-proxies.md` — the writes that start this chain.
- `vue/reactivity/computed-and-watchers.md` — what a watcher compares before its callback is queued.
- `vue/reactivity/reactivity-api-reference.md` — `nextTick()`, `effectScope()` and the `flush` option.
- `vue/reactivity/reactivity-deep-dive.md` — the whole reactivity story.
- `vue/components/lifecycle-hooks.md` — the order of `beforeUpdate` and `updated` hooks in the same queue.
- `vue/versions-and-migration.md` — the Vue 3.6 release candidate as a whole.
- `vue/lab-setup.md` — how the lab probes were run.
- `javascript/async/event-loop-and-async-await.md` — the microtask queue behind the flush and `nextTick()`.
