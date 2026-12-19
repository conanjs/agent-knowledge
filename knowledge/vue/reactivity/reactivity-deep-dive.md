---
schema: deep-dive/v1
topic: vue/reactivity
status: verified
applies-to: ["Vue 3.5.47", "Vue 3.6.0-rc.19 (release candidate)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
synthesized-into:
  - { path: vue/reactivity/refs-and-reactive-proxies.md, on: 2026-12-16 }
  - { path: vue/reactivity/computed-and-watchers.md, on: 2026-12-16 }
  - { path: vue/reactivity/effect-scheduling-and-nexttick.md, on: 2026-12-16 }
  - { path: vue/reactivity/reactivity-api-reference.md, on: 2026-12-16 }
tags: [vue, reactivity, ref, reactive, proxy, computed, watch, watcheffect, effectscope, scheduler, nexttick, alien-signals, signals]
ranked-sources: true
---

# Vue reactivity: refs, reactive proxies, computed, watchers and the scheduler

## Summary
**TL;DR:** Vue records which reactive values a running effect reads and re-runs the effect when one of them changes; component renders, `computed` and `watchEffect` are all built on such effects ✅[^guide-depth]. Reads are intercepted by a `Proxy` for `reactive()` objects and by a getter/setter for refs (§3.1). In 3.5.47 every tracked property has a `Dep` with a version counter, and a `computed` re-evaluates lazily, only when a dependency's version changed (§3.3). Component updates and watcher callbacks are queued and flushed in one microtask, and `nextTick()` returns the promise of that flush (§3.5). Vue 3.6 (a release candidate on 2026-12-16) replaces this core with a port of the alien-signals library (§3.7).
**Use this when:** you choose between `ref`, `reactive`, `shallowRef` and `computed`; you set up a `watch` or `watchEffect` (source, `deep`, `once`, `flush`, cleanup); you need to know when the DOM is updated after a state change; you debug a value that does not update, a watcher that fires too often or a leak; or you check what changes in 3.6.
**Depth:** the public reactivity API of Vue 3.5.47 with its options, defaults and rules; the mechanism read from `vuejs/core` at tag `v3.5.47` (proxy handlers, `Dep` and `Link`, batching, computed version checks, `watch`, the scheduler queue); the 3.6.0-rc.19 core from its source and changelog; worked examples; and the common misconceptions, each with its fix. JavaScript's `Proxy`, `Reflect` and microtasks are linked, not repeated (see Related). Components, rendering and Vapor mode, TypeScript and SSR belong to other docs of this topic.

## 1. Mental model

**Problem.** Plain JavaScript variables are not reactive: after `A2 = A0 + A1`, assigning `A0 = 2` leaves `A2` at its old value. The guide's terms for the fix: the update function is a side *effect*, `A0` and `A1` are its *dependencies*, and the effect is a *subscriber* to them ✅[^guide-depth]. A UI needs the opposite: every value derived from state, the DOM included, must follow the state.

**Thesis.** Vue's reactivity is dependency tracking: when a component renders for the first time, Vue tracks every ref used during the render, and when a ref is later mutated it triggers a re-render of the components that track it ✅[^guide-fund]. The tracking and triggering happen at run time, which works without a build step but is bound by JavaScript's syntax, hence value containers such as refs ✅[^guide-depth].

**Analogy.** A spreadsheet. A formula cell is the effect, the cells it reads are its dependencies, and the sheet recomputes the formula when one of them changes. Vue builds the "who read what" table by watching reads as they happen, not by parsing the formula. Concrete artifact: in §4.8 an effect that read `state.count` runs again after `state.count++`.

**Scope.** Vue 3.5.47, the current stable release, read at its source tag; Vue 3.6.0-rc.19 only where its reactivity core differs. Source claims name their tag.

## 2. Concept architecture

| Part | What it is, and what it is not |
|---|---|
| **ref** | `ref()` returns a mutable, reactive object with a single `.value` property: reads of `.value` are tracked, writes trigger the effects that depend on it, and an object assigned to it is made deeply reactive with `reactive()` ✅[^api-core]. A ref is not a proxy (§3.1) |
| **reactive proxy** | `reactive()` works only for object types (objects, arrays, `Map`, `Set`), returns a proxy that is not equal to the original, and only the proxy is reactive ✅[^guide-fund] |
| **shallow and readonly variants** | `shallowRef()` keeps its inner value as-is and only `.value` access is reactive; `shallowReactive()` makes only root-level properties reactive and does not unwrap refs ✅[^api-adv]. `readonly()` is not a freeze: writing to the readonly copy fails with a warning, while mutating the original still triggers watchers that read the copy ✅[^api-core] |
| **computed ref** | `computed()` takes a getter and returns a readonly ref, or takes `get` and `set` and returns a writable ref; the getter receives the previous value ✅[^api-core]. It is not a watcher: a watcher exists for side effects (§6.9) |
| **effect scope** | `effectScope()` captures the reactive effects (computeds and watchers) created in it so they can be disposed together, and each component's `setup()` runs in an effect scope ✅[^api-adv] |
| **scheduler, `nextTick`** | DOM updates after a state change are buffered until the "next tick" so each component updates once; `nextTick()` waits for that flush ✅[^api-general] |

How the parts relate: refs and proxies are the source side; effects (component renders, watchers) are the subscriber side; a `computed` is both, a subscriber of its inputs and a source for its readers. In 3.5.47 each connection is a `Link` between a `Dep` and a subscriber (§3.1). The scheduler decides *when* a triggered component update or watcher callback runs; a scope decides *how long* effects live.

## 3. How it works

### 3.1 Tracking: reads go through traps
Vue 3 uses Proxies for reactive objects and getter/setters for refs; the guide's simplified model calls `track(target, key)` in a proxy's `get` trap and `trigger(target, key)` in its `set` trap, does the same in a ref's `value` getter and setter, and says the snippets omit details and ignore edge cases ✅[^guide-depth]. The 3.5.47 handlers add these details:

1. **Traps.** `get` tracks the key unless the proxy is readonly; a shallow proxy returns the raw value; a ref is unwrapped except under an integer key of an array; and a nested object is turned into a reactive (or readonly) proxy only when it is read. `set` triggers `ADD` for a new key and `SET` only when the value changed; `has` tracks the key; `ownKeys` tracks `length` for an array and an iteration key for an object; and, for a non-readonly proxy, `get` hands out its own `hasOwnProperty`, which tracks the key it is called with ✅[^src-handlers].
2. **Where subscriptions live.** A `WeakMap` maps each target to a `Map` of key to `Dep`; a `Link` joins one `Dep` and one subscriber (an effect or a computed) and sits in two doubly-linked lists, the subscriber's deps and the dep's subscribers ✅[^src-dep].
3. **Dynamic dependencies.** Before each effect run its links' versions are reset to -1, a link is synced when its dep is read during the run, and links still at -1 afterwards are cleaned up ✅[^src-dep]. A dependency read only on a branch the latest run did not take is therefore dropped.

### 3.2 Triggering and batching (3.5.47)
1. A write calls `Dep.trigger()`, which increments the dep's version and the module-wide `globalVersion`, then notifies subscribers inside a batch; a subscriber that is a computed returns `true`, and the dep then notifies the computed's own dep ✅[^src-dep].
2. `endBatch()` does nothing until the outermost batch ends; it then triggers every batched effect that is still active, keeps going if one throws, and rethrows the first error at the end. A triggered effect is queued if it is paused, calls its `scheduler` if it has one, and otherwise re-runs only if it is dirty ✅[^src-effect]. Component updates and watch callbacks run as jobs of the scheduler in §3.5.

### 3.3 `computed`: lazy, cached, version-checked (3.5.47)
1. **Lazy.** A new computed starts `DIRTY`; when notified it only sets `DIRTY` and batches itself; reading `.value` tracks it, refreshes it, and syncs the reader's link version ✅[^src-computed].
2. **Refresh.** If `globalVersion` has not changed since the last refresh, nothing reactive changed and it returns at once; otherwise it is dirty when a dep's version differs from the one its link recorded, after refreshing computed deps first. On re-evaluation the getter is called with the previous value, and the computed's own dep version is bumped only on the first evaluation, when `hasChanged` reports a new value, or when the getter throws (the error is rethrown). In SSR there is no render effect, so a computed has no subscriber, tracks no deps, and relies on the `globalVersion` fast path alone ✅[^src-effect].
3. **Consequence.** A recomputation that returns the same value leaves the readers' links matching, so they are not dirty and do not re-run.

The Vue 3.5 release post describes 3.5's reactivity refactor as better performance and 56% less memory use with no behaviour changes, also resolving stale computed values and memory issues from hanging computeds during SSR ✅[^blog35].

### 3.4 `watch` and `watchEffect` (3.5.47, `@vue/reactivity` `watch.ts`)
1. **Source and depth.** A ref source becomes a getter of `.value` and a reactive source a getter that traverses it; a shallow ref or a reactive source forces the callback even when the value is the same object. With a callback, `deep: true` means an infinite depth and a number is the depth; traversal stops at depth 0, at non-objects, and at objects carrying the `ReactiveFlags.SKIP` flag ✅[^src-watch].
2. **Firing and handle.** The callback fires on the immediate first run, when `deep` or the forced trigger is set, or when `hasChanged` sees a change in a source; registered cleanups run first, and the old value is `undefined` on the first change (`[]` for an array of sources). With `immediate` the job runs at once, otherwise the getter runs once to record the old value; the handle stops the effect and removes it from the active scope, and its `pause`/`resume` are the effect's own ✅[^src-watch].

### 3.5 The scheduler and `nextTick` (3.5.47, `runtime-core/src/scheduler.ts`)
1. **One flush, in order.** Queuing a job schedules `flushJobs` once, as a microtask on a resolved promise; the queue is sorted by increasing job id, so components update parent before child, and a `pre` watcher has its component's update id and is inserted just before that update job ✅[^src-scheduler]. Microtasks: `knowledge/javascript/async/event-loop-and-async-await.md`.
2. **Post jobs and `nextTick`.** After the main queue, post-flush callbacks run and the loop repeats while either queue has new jobs; `nextTick()` returns the current flush promise, or a resolved one, with the callback chained on it ✅[^src-scheduler]. Awaiting it therefore resumes after the queued updates have run.
3. **Recursion.** By default a job cannot trigger itself, component update functions and watch callbacks being the allowed exceptions; in development builds a job counted more than 100 times in one flush raises "Maximum recursive updates exceeded", the message for an effect that mutates its own dependencies ✅[^src-scheduler].

### 3.6 Effect scopes
A scope's `run(fn)` returns `undefined` when the scope is inactive and `stop()` disposes the effects captured in it; `onScopeDispose()` registers a callback for when the current scope stops and can replace `onUnmounted` in reusable composition functions ✅[^api-adv].

### 3.7 What 3.6 changes (3.6.0-rc.19, release candidate)
1. **The port.** The 3.6.0-rc.1 release note says 3.6 includes a major refactor of `@vue/reactivity` based on alien-signals that significantly improves performance and memory usage, and the change is listed under 3.6.0-alpha.1 as "refactor reactivity core by porting alien-signals (#12349)" ✅[^changelog36]. The note gives no figure for it.
2. **alien-signals.** Its README describes a push-pull signal algorithm related to Vue 3's propagation algorithm, Preact's doubly-linked list, Svelte's inner effect scheduling and Reactively's graph colouring ✅[^alien].
3. **One node type.** `system.ts` says it is ported from alien-signals, and defines a `ReactiveNode` (deps and subscribers lists plus flags) that a `Link` connects, on either end, to a computed, an effect or a scope ✅[^src36-system].
4. **Propagation.** `propagate()` appends effects (`Watching` nodes) to an array buffer and walks on into a computed's (`Mutable` node's) own subscribers; `globalVersion` is bumped at the start of each tracking run ✅[^src36-system]. Reading a computed re-evaluates it when it is `Dirty`, or when it is `Pending` and `checkDirty()`, walking its deps, finds a change ✅[^src36-computed].
5. **Compatibility.** The computed's `effect` property is marked deprecated because "computed no longer uses effect", and its `effect` and `dep` getters return the computed itself "for backwards compat" ✅[^src36-computed]. The `ReactiveEffect` class remains, now a `ReactiveNode`, and its options interface lists only `scheduler` and `onStop`, besides the debug hooks ✅[^src36-effect].

## 4. Worked examples

### 4.1 Refs and computed refs
```js
const count = ref(1)
const plusOne = computed(() => count.value + 1)
console.log(plusOne.value) // 2
plusOne.value++            // error: readonly
```
The API reference shows `ref(0)` logging `0`, then `1` after `count.value = 1`; the readonly `plusOne` above logging `2`; and a writable `computed({ get: () => count.value + 1, set: (val) => { count.value = val - 1 } })` leaving `count.value` at `0` after `plusOne.value = 1` ✅[^api-core].

### 4.2 A ref inside a reactive object stays in sync both ways
With `count = ref(1)` and `obj = reactive({ count })`, `count.value++` makes both `count.value` and `obj.count` log `2`, and `obj.count++` makes both log `3` ✅[^api-core].

### 4.3 `watchEffect`, pause and resume
`watchEffect(() => console.log(count.value))` logs `0` at once, then `1` after `count.value++`; its handle can be destructured as `{ stop, pause, resume }` to pause the watcher and resume it later ✅[^api-core].

### 4.4 Previous value of a computed (3.4+)
```js
const count = ref(2)
const alwaysSmall = computed((previous) => {
  if (count.value <= 3) return count.value
  return previous
})
```
In the guide's example `alwaysSmall` returns `count` while it is at most 3, and otherwise keeps returning the last value that met the condition ✅[^guide-computed].

### 4.5 Cancelling a stale request with `onWatcherCleanup` (3.5+)
```js
watch(id, (newId) => {
  const controller = new AbortController()
  fetch(`/api/${newId}`, { signal: controller.signal }).then(() => { /* … */ })
  onWatcherCleanup(() => controller.abort())
})
```
The cleanup is called when the watcher is invalidated and about to re-run, so the request for the stale `id` is aborted ✅[^guide-watchers].

### 4.6 Reading the DOM after a change
```js
count.value++
console.log(el.textContent) // 0: DOM not yet updated
await nextTick()
console.log(el.textContent) // 1
```
The reference's example (with `el` the button rendering `count`) logs `0` before `await nextTick()` and `1` after it ✅[^api-general].

### 4.7 External or immutable state in a `shallowRef`
With `state = shallowRef({ count: 1 })`, `state.value.count = 2` does not trigger a change, while `state.value = { count: 2 }` does ✅[^api-adv].

### 4.8 The simplified model, run
A plain-JavaScript version of the guide's model (§3.1), with a trigger batched in one microtask, to show tracking, re-running, and one flush for three writes. It does not import Vue.

```js verify id=probe-01 runtime=node24 expect="stdout:after flush: runs=2"
const targetMap = new WeakMap();
let activeEffect = null;
function track(t, k) {
  if (!activeEffect) return;
  let m = targetMap.get(t); if (!m) targetMap.set(t, (m = new Map()));
  let s = m.get(k); if (!s) m.set(k, (s = new Set()));
  s.add(activeEffect);
}
const queue = new Set(); let pending = false;
function trigger(t, k) {
  const s = targetMap.get(t)?.get(k); if (!s) return;
  for (const e of s) queue.add(e);
  if (!pending) {
    pending = true;
    queueMicrotask(() => { pending = false; const jobs = [...queue]; queue.clear(); jobs.forEach((j) => j()); });
  }
}
function reactive(o) {
  return new Proxy(o, {
    get(t, k, r) { track(t, k); return Reflect.get(t, k, r); },
    set(t, k, v, r) { const ok = Reflect.set(t, k, v, r); trigger(t, k); return ok; },
  });
}
function watchEffect(fn) { const e = () => { activeEffect = e; try { fn(); } finally { activeEffect = null; } }; e(); }

const state = reactive({ count: 0 });
let runs = 0;
watchEffect(() => { runs++; console.log(`render count=${state.count}`); });
state.count++; state.count++; state.count++;
console.log(`sync: runs=${runs}`);
setTimeout(() => console.log(`after flush: runs=${runs}`));
```
Run once in the harness's `node:24.22.1-alpine` image (Docker 29.9.2, kernel `6.18.58.1-microsoft-standard-WSL2`) on 2026-12-16, it printed `render count=0`, `sync: runs=1`, `render count=3`, `after flush: runs=2`: the effect ran at creation and once more for the three writes ✅[^probe-01]. This observes the model, not Vue.

## 5. Reference & invariants

### 5.1 Values and signatures
`watch()` options and handle (3.5) ✅[^api-core]:

| Option / member | Values and default |
|---|---|
| Source | a getter, a ref, a reactive object, or an array of these |
| `immediate` | boolean, default `false`; the callback runs on creation, with an `undefined` old value on that call |
| `deep` | `boolean \| number`, default `false`; in 3.5+ a number is the maximum traversal depth |
| `flush` | `'pre' \| 'post' \| 'sync'`, default `'pre'` |
| `once` | boolean, default `false` (3.4+); the watcher stops after the first callback run |
| `WatchHandle` | callable (same as `stop`), plus `pause`, `resume`, `stop` |
| `onWatcherCleanup(cleanupFn, failSilently?)` | registers a cleanup run when the current watcher is about to re-run |
| `watchPostEffect()` / `watchSyncEffect()` | `watchEffect()` with `flush: 'post'` / `flush: 'sync'` |

Other signatures: `nextTick(callback?)` returns `Promise<void>` ✅[^api-general]. `effectScope(detached?: boolean)`; `markRaw(value)` returns the same object, which will never be converted to a proxy; `onScopeDispose()` without an active scope warns, and since 3.5 passing `true` as the second argument suppresses the warning ✅[^api-adv]. The recursion limit is in §3.5.

### 5.2 Rules
- **API reference, core** ✅[^api-core]: "It is recommended to work exclusively with the reactive proxy and avoid relying on the original object." `flush: 'sync'` is for rare cases such as invalidating a cache, and "should be used with caution", because it can cause performance and data-consistency problems when several properties change at once.
- **API reference, advanced** ✅[^api-adv]: shallow structures "should only be used for root level state in a component", never nested in a deep reactive object; "It is not recommended to hold a persistent reference" to the object `toRaw()` returns; in a `customRef`, "In general, track() should be called inside get(), and trigger() should be called inside set()", though you control when.
- **Guide, computed** ✅[^guide-computed]: a getter "should only perform pure computation and be free of side effects" (no mutating other state, no async requests, no DOM mutation), and its returned value "should be treated as read-only and never be mutated"; update the source state instead.
- **Guide, watchers** ✅[^guide-watchers]: `onWatcherCleanup` "must be called during the synchronous execution" of the effect or callback, not after an `await`; a watcher created in an async callback "must be stopped manually to avoid memory leaks"; deep watching: "Use it only when necessary and beware of the performance implications."

## 6. Trade-offs, pitfalls & misconceptions

**6.1 "A reactive object is the object I passed in."** False: the proxy is not `===` the original, only the proxy is reactive, so mutating the original triggers no update, and a raw object assigned into a reactive object reads back as a proxy ✅[^guide-fund]. Harm: identity checks and writes through the original silently fail. Instead: use the proxy everywhere, and `markRaw()` an object that must keep its identity (§5.1).

**6.2 "I can replace my reactive state by assigning a new one."** False: after `state = reactive({ count: 1 })` the first reference is no longer tracked, and the guide recommends `ref()` as the primary API for declaring reactive state because of such limits ✅[^guide-fund]. Harm: the UI keeps rendering the old object. Instead: use a ref and reassign its `.value`.

**6.3 "Destructuring a reactive object keeps the values live."** False for a primitive-type property: destructured into a local variable, or passed into a function, it loses the reactivity connection, so `count++` on the local does not affect `state.count` ✅[^guide-fund]. Instead: `toRefs` turns each property into a ref that stays connected, the fix a Rank 6 blog gives ✅[^certdev], or pass the whole reactive object.

**6.4 "A local variable in `setup()` is reactive."** False: reassigning a local variable, even to a new ref, does nothing for reactivity, and `const text = props.text` is not reactive either, which the issue author traces to `setup()` not running inside an effect ✅[^docs849]. Harm: the template never sees the new value. Instead: derive the value with `computed`, as the issue suggests.

**6.5 "`toRefs()` covers every property I will use."** False: it only creates refs for properties that exist when it is called, and a missing one read through auto-unwrapping fails silently; `toRef` copes with missing properties, and the author later noted that `props` now includes all declared props ✅[^docs849]. Harm: a field added later is never reactive.

**6.6 "Refs are unwrapped wherever they sit."** False: a ref that is an element of a reactive array or a `Map` is not unwrapped, nor a ref in a shallow reactive object, and in templates only top-level refs are, so `{{ object.id + 1 }}` renders `[object Object]1` until `id` is destructured to the top level; the one exception is a ref that is the final value of a text interpolation, so `{{ object.id }}` renders `1` ✅[^guide-fund]. Harm: wrong output with no error.

**6.7 "The DOM is updated as soon as I write state."** False: DOM updates are buffered until the next tick (§2). Harm: code reading the DOM right after the write sees the old DOM. Instead: `await nextTick()` (§4.6).

**6.8 "A computed over `Date.now()` stays current."** False: a computed is cached on its reactive dependencies, and `Date.now()` is not one, so it never updates; when caching is not wanted, use a method, which runs on every re-render ✅[^guide-computed].

**6.9 "A computed is the place for a fetch or a DOM change."** False: computed getters must be free of side effects (§5.2). The reverse mistake also costs: a watcher that writes another ref to keep derived state in sync does extra work, where a lazily evaluated, cached computed would do ✅[^certdev].

**6.10 "I can mutate what a computed returns."** False per the guide, which says to treat it as read-only (§5.2). In a docs issue the author adds that a computed adds no reactivity to an object it returns, and a later commenter argues that a computed returning an item of a reactive store returns a reactive object ✅[^docs849]: true for that object, yet the Rank 1 rule still holds, because the guide calls the value a snapshot that is replaced whenever its source changes. Harm: the change is lost at the next recomputation.

**6.11 "`watch(obj.count, cb)` watches that property."** False: it passes a number, so it does not work; a getter, `() => obj.count`, does ✅[^guide-watchers]. The reverse slip breaks too: `watch(() => a, cb)` on a ref must read `a.value` in the getter ✅[^docs849].

**6.12 "A getter source watches deeply."** False: `() => state.someObject` fires only when the getter returns a different object, unless `deep` is set ✅[^guide-watchers]. Even with `deep: true` only the returned value is traversed, and a getter building a new array, `() => [obj.a, obj.b]`, always triggers the callback because the new array is never `===` the old, while an array of getters compares each value ✅[^docs849].

**6.13 "`deep: false` is the same as leaving `deep` out."** Not for a reactive source. The API gives `deep` a default of `false` and says a directly watched reactive object is deep (§5.1); the 3.5.47 source settles it: `deep` left unset traverses all levels, while an explicit `false` or `0` traverses only root-level properties ✅[^src-watch].

**6.14 "Deep watchers are free."** False: a deep watch traverses every nested property, and the guide says to use it only when necessary (§5.2). ⚖️ open conflict on one case. A user reported memory growth starting in Vue 3.5.x (absent in 3.4.38) that disappeared after removing `deep: true` from all watchers ✅[^issue11901]. The issue was closed by commit `8ea5d6d` on 2024-09-13; a commenter later reported a dev-mode-only leak in 3.5.6, and a maintainer pointed to memory-leak fixes in 3.5.7 ✅[^issue11901]. Both sides are Rank 6, in one thread; no Rank 1 source says what caused the growth.

**6.15 "`watchEffect` tracks everything in its callback."** False: it tracks only during its synchronous run, so with an async callback only reads before the first `await` count ✅[^guide-watchers]. It also tracks dynamically: a dependency behind a branch not taken on the first run is not tracked until that branch runs ✅[^certdev]. Instead: read every dependency before the first `await`, or use `watch` with explicit sources.

**6.16 "`onWatcherCleanup` works anywhere in the callback."** False: it must be called synchronously (§5.2), while the `onCleanup` argument passed to the callback is bound to the watcher and has no such constraint ✅[^guide-watchers]. Harm: a cleanup registered after `await` is not registered for the watcher.

**6.17 "A default watcher sees the updated DOM."** False: by default the callback runs after parent component updates (if any) and before the owner component's DOM update, so the owner's DOM is still in its pre-update state; `flush: 'post'` gives the updated DOM ✅[^guide-watchers]. The API page says only "just prior to component rendering" ✅[^api-core]; the guide's longer wording matches the scheduler, where a `pre` job sits just before its component's update in a parent-first queue (§3.5).

**6.18 "`flush: 'sync'` is just faster."** False: sync watchers have no batching and fire on every mutation; avoid them on data mutated many times synchronously, such as arrays ✅[^guide-watchers].

**6.19 "Watchers are always stopped with the component."** Only those created synchronously in `setup()`; one created in an async callback such as `setTimeout` is not bound to the component and leaks unless stopped manually ✅[^guide-watchers]. Instead: create watchers synchronously and make their logic conditional (§5.2).

**6.20 "A computed created in a component can be shared app-wide."** False: any effect created during `setup()` is destroyed with the component, which breaks a computed meant to outlive it ✅[^docs849]. Instead: create such an effect outside the component's `setup()`.

**6.21 "`markRaw` protects the whole object tree."** False: the opt-out is root-level only, so a nested, unmarked object set into a reactive object comes back proxied, an identity hazard: `foo.nested === bar.nested` is `false` ✅[^api-adv].

**6.22 "A `shallowRef` tracks nested changes."** False: only `.value` assignment triggers (§4.7). ⚖️ open conflict on `triggerRef()`. One blog says to use it to force a re-render after mutating a `shallowRef`'s internals, with no limit stated ✅[^certdev]. A docs issue says that, used as a "kick" to work around a problem, it only works within the current component, and its examples show a child component not reacting ✅[^docs849]. Both are Rank 6; no Rank 1 source settles it.

**6.23 "`hasOwnProperty` and `defineProperty` are invisible to Vue."** Partly outdated. A 2021 comment says `hasOwnProperty` and `Object.getOwnPropertyDescriptor` register no dependency and `Object.defineProperty` triggers nothing ✅[^docs849]. In 3.5.47 `get` hands out a tracking `hasOwnProperty` (§3.1), and the handlers define only `get`, `set`, `deleteProperty`, `has` and `ownKeys` traps, none for `defineProperty` or `getOwnPropertyDescriptor` ✅[^src-handlers].

**6.24 Simplifications in the docs.** The guide stores subscriptions in a `WeakMap<target, Map<key, Set<effect>>>` ✅[^guide-depth]; 3.5.47 keeps the `WeakMap` and `Map`, but each key holds a `Dep` whose subscribers are a linked list of versioned `Link`s (§3.1), so the guide's model is right for "who depends on what", not for memory or ordering. Likewise the API's simplified `WatchSource` type lists reactive objects (§5.1), while `@vue/reactivity`'s own type is only a ref, a computed ref or a getter, with reactive objects accepted through a separate parameter type ✅[^src-watch].

## References
- [Reactivity Fundamentals](https://vuejs.org/guide/essentials/reactivity-fundamentals.html) — Vue.js guide, living. Rank 1. Backs: §1 thesis, §2, §6.1–6.3, 6.6. [^guide-fund]
- [Reactivity in Depth](https://vuejs.org/guide/extras/reactivity-in-depth.html) — Vue.js guide, living. Rank 1. Backs: Summary, §1, §3.1 simplified model, §6.24. [^guide-depth]
- [Computed Properties](https://vuejs.org/guide/essentials/computed.html) — Vue.js guide, living. Rank 1. Backs: §4.4, §5.2, §6.8, 6.10. [^guide-computed]
- [Watchers](https://vuejs.org/guide/essentials/watchers.html) — Vue.js guide, living. Rank 1. Backs: §4.5, §5.2, §6.11–6.19. [^guide-watchers]
- [Reactivity API: Core](https://vuejs.org/api/reactivity-core.html) — Vue.js API reference, living. Rank 1. Backs: §2, §4.1–4.3, §5, §6.17. [^api-core]
- [Reactivity API: Advanced](https://vuejs.org/api/reactivity-advanced.html) — Vue.js API reference, living. Rank 1. Backs: §2, §3.6, §4.7, §5, §6.21. [^api-adv]
- [Global API: General, nextTick()](https://vuejs.org/api/general.html#nexttick) — Vue.js API reference, living. Rank 1. Backs: §2, §4.6, §5.1, §6.7. [^api-general]
- [packages/reactivity/src/dep.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts) — vuejs/core, 2026. Rank 1. Backs: §3.1, §3.2. [^src-dep]
- [packages/reactivity/src/effect.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts) — vuejs/core, 2026. Rank 1. Backs: §3.2–3.4. [^src-effect]
- [packages/reactivity/src/computed.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts) — vuejs/core, 2026. Rank 1. Backs: §3.3. [^src-computed]
- [packages/reactivity/src/baseHandlers.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts) — vuejs/core, 2026. Rank 1. Backs: §3.1, §6.23. [^src-handlers]
- [packages/reactivity/src/watch.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts) — vuejs/core, 2026. Rank 1. Backs: §3.4, §6.13, 6.24. [^src-watch]
- [packages/runtime-core/src/scheduler.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts) — vuejs/core, 2026. Rank 1. Backs: §3.5, §5.1. [^src-scheduler]
- [packages/reactivity/src/system.ts at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/reactivity/src/system.ts) — vuejs/core, 2026 (release candidate). Rank 1. Backs: §3.7. [^src36-system]
- [packages/reactivity/src/computed.ts at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/reactivity/src/computed.ts) — vuejs/core, 2026 (release candidate). Rank 1. Backs: §3.7. [^src36-computed]
- [packages/reactivity/src/effect.ts at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/reactivity/src/effect.ts) — vuejs/core, 2026 (release candidate). Rank 1. Backs: §3.7. [^src36-effect]
- [CHANGELOG.md at v3.6.0-rc.19](https://github.com/vuejs/core/blob/v3.6.0-rc.19/CHANGELOG.md) — vuejs/core, 2026. Rank 1. Backs: §3.7. [^changelog36]
- [Announcing Vue 3.5](https://blog.vuejs.org/posts/vue-3-5) — Evan You, The Vue Point, 2024. Rank 1. Backs: §3.3. [^blog35]
- [alien-signals README](https://github.com/stackblitz/alien-signals) — alien-signals project, living. Rank 1. Backs: §3.7, the algorithm alien-signals describes. [^alien]
- `probes/probe-01.js` — verify, Node.js 24 (`node:24.22.1-alpine`, kernel `6.18.58.1-microsoft-standard-WSL2`), prints `after flush: runs=2`. [^probe-01]
- [Common problems with reactivity (vuejs/docs #849)](https://github.com/vuejs/docs/issues/849) — vuejs/docs issue, 2021. Rank 6. Backs: §6.4, 6.5, 6.10–6.12, 6.20, 6.22, 6.23. [^docs849]
- [Memory leak (vuejs/core #11901)](https://github.com/vuejs/core/issues/11901) — vuejs/core issue, 2024. Rank 6. Backs: §6.14. [^issue11901]
- [Reactivity Best Practices in Vue](https://certificates.dev/blog/reactivity-best-practices-in-vue) — Certificates.dev blog, 2026. Rank 6. Backs: §6.3, 6.9, 6.15, 6.22. [^certdev]

## Related
- `knowledge/javascript/misc/proxy-eval-currying-and-reference-type.md` — `Proxy` and `Reflect`, traps, and why a proxy cannot see internal slots or private fields.
- `knowledge/javascript/async/event-loop-and-async-await.md` — the microtask queue behind the scheduler's flush and `nextTick`.
- `knowledge/javascript/object-properties/property-descriptors-and-accessors.md` — getters and setters, the mechanism of a ref's `.value`.
- `knowledge/javascript/best-practices/strings-and-collections.md` (`JE-S6`) and `knowledge/performance/code-review/problem-classes-javascript-engine.md` (`proxy-in-hot-loop`) — the measured cost of reading through a `reactive()` proxy in a loop, and `toRaw()` as the remedy.
