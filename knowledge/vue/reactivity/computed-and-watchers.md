---
schema: knowledge-doc/v1
type: concept
topic: vue/reactivity
status: verified
applies-to: ["Vue 3.5.47 (reactivity source at tag v3.5.47; dev build in the lab)", "Vue 3.6.0-rc.19 (release candidate)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, reactivity, computed, writable-computed, watch, watcheffect, deep, once, immediate, onwatchercleanup, watch-source, globalversion, caching]
derived-from: [vue/reactivity/reactivity-deep-dive.md]
ranked-sources: true
---

# Vue computed values and watchers

## Summary
**TL;DR:** A `computed` is cached on its reactive dependencies and re-evaluates only when one of them changed ✅[^guide-computed]; in Vue 3.5.47 it does so lazily, on the next read, by comparing version numbers, and a recomputation that returns the same value does not wake its readers ✅[^src-computed][^src-effect][^lab]. A watcher is for side effects: `watch` runs a callback when an explicit source changes, `watchEffect` re-runs a function when anything it read synchronously changes ✅[^guide-watchers]; `deep`, `immediate`, `once` and `onWatcherCleanup()` shape when the callback runs ✅[^api-core].
**Use this when:** you choose between `computed`, a method, `watch` and `watchEffect`; a computed never updates or a watcher fires too often, too rarely or after the component is gone; you set `deep`, `once`, `immediate` or a cleanup.
**Not this doc:** refs, proxies and tracking → `vue/reactivity/refs-and-reactive-proxies.md`; `flush` timing, `nextTick()` and effect scopes → `vue/reactivity/effect-scheduling-and-nexttick.md`; the option tables → `vue/reactivity/reactivity-api-reference.md`.

## Problem
Derived values and side effects look alike but fail differently. A computed over `Date.now()` never updates, because `Date.now()` is not a reactive dependency ✅[^guide-computed]. `watch(obj.count, cb)` does not work, because it passes a number ✅[^guide-watchers]. A getter that returns a reactive object fires only when it returns a different object, unless `deep` is set ✅[^guide-watchers], while a deep watch traverses every nested property and can be expensive on large structures ✅[^guide-watchers]. And a watcher created in an async callback is not stopped with its component and must be stopped manually to avoid memory leaks ✅[^guide-watchers].

## Mental model
**Analogy:** a computed is a spreadsheet cell with a formula and a "stale" sticker. When an input cell changes, the sticker goes on, but nothing is recalculated until someone looks at the cell. A watcher is a doorbell wired to chosen inputs that sends someone on an errand (a request, a change to the DOM, the Document Object Model, a log line) each time it rings.

Terms used below:
- **Lazy evaluation**: work done only when the result is asked for. Example: a computed whose getter has not run because nobody read `.value` yet.
- **Version number**: a counter on each dependency, bumped on every change, that lets a reader see "something changed since I last looked" without re-running anything. Example: a `Dep` at version 3 that the computed last saw at version 2 is dirty.
- **Side effect**: work whose result is outside the return value, such as a `fetch()` or a DOM write ✅[^guide-watchers].

**Artifact:** a computed's getter runs, counted in the lab on Vue 3.5.47 ✅[^lab]:
```js
let runs = 0
const n = ref(1)
const double = computed(() => { runs++; return n.value * 2 })
                              // runs 0: nothing has read it yet
double.value; double.value    // runs 1: the second read used the cache
n.value = 2                   // runs 1: marked stale, not recomputed
double.value                  // runs 2
n.value = 3; n.value = 2      // n is back to the value the getter last saw
double.value                  // runs 3: a dependency's version changed
```

## How it works
Three actors take part:
- **The computed** — its job: cache one derived value and refresh it only when read and stale, via `.value` and an internal `refreshComputed()`.
- **The watcher** — its job: run a callback or effect function when its source changes, via a `ReactiveEffect` built by `watch()`.
- **Each dependency** — its job: carry a version number that is bumped on every change, via its `Dep` ✅[^src-dep].

**Computed (3.5.47)**
1. **Lazy start.** A new computed starts flagged `DIRTY` ✅[^src-computed]. When one of its dependencies changes, it only sets `DIRTY`, batches itself and returns `true`, so that its own readers are notified in turn ✅[^src-computed]. When it gets its first subscriber, it switches on tracking and subscribes lazily to all its own deps ✅[^src-dep].
2. **Read.** Reading `.value` tracks the computed as a dependency of the reader, refreshes it, then syncs the reader's link to the computed's version ✅[^src-computed].
3. **Refresh.** A tracking computed that is not `DIRTY` returns at once; if the global version counter has not moved since the last refresh, nothing reactive changed and it returns at once too ✅[^src-effect]. Otherwise it is dirty when a dependency's version differs from the one its link recorded, after refreshing computed dependencies first ✅[^src-effect]. A computed that has no deps and was evaluated once is not re-evaluated ✅[^src-effect].
4. **Re-evaluation.** The getter is called with the previous value; the computed's own version is bumped only on the first evaluation, when `hasChanged` reports a new value, or when the getter throws (the error is then rethrown) ✅[^src-effect]. So a recomputation that returns the same value leaves its readers' links matching, and they do not re-run: in the lab a `watchEffect` reading `computed(() => n.value % 2)` ran only once when `n` went from 1 to 3, on 3.5.47 and on 3.6.0-rc.19 ✅[^lab].
5. **Writable computed.** Given `get` and `set`, `computed()` returns a writable ref ✅[^api-core]; writing to one without a setter warns `Write operation failed: computed value is readonly` in development builds ✅[^src-computed].
6. **Server-side rendering (SSR).** On the server there is no render effect, so a computed has no subscriber, tracks no deps, re-evaluates on each read and relies only on the global-version check for caching ✅[^src-effect].

**`watch()` (3.5.47, `@vue/reactivity` `watch.ts`)**
7. **Source to getter.** A ref source becomes a getter of `.value`, and a reactive object becomes a getter that traverses it: deeply when `deep` is left unset, root level only when `deep` is `false` or `0` ✅[^src-watch]. A shallow ref or a reactive source forces the callback even when the value is the same object ✅[^src-watch]. With a callback and `deep` set, `true` means an infinite depth and a number is the depth; traversal stops at depth 0, at non-objects and at objects flagged to skip, as `markRaw()` objects are ✅[^src-watch].
8. **First run.** With `immediate` the job runs at once; otherwise the getter runs once to record the old value ✅[^src-watch]. `watch()` is lazy by default: the callback runs only when the source changed ✅[^api-core].
9. **Each change.** The callback fires on the immediate first run, when `deep` or the forced trigger is set, or when `hasChanged` sees a change in a source (in any element, for an array of sources) ✅[^src-watch]. Registered cleanups run first, and the old value is `undefined` on the first change (`[]` for an array of sources) ✅[^src-watch]. With `once`, the callback is wrapped so that the watcher stops after its first call ✅[^src-watch].
10. **Handle.** The returned handle stops the effect and removes it from the active effect scope; its `pause` and `resume` are the effect's own ✅[^src-watch].

**`watchEffect()` and cleanups**
11. **Tracking.** `watchEffect()` runs its function immediately, tracking its dependencies, and re-runs it when they change ✅[^api-core]. It tracks only during its synchronous execution, so with an async function only reads before the first `await` count ✅[^guide-watchers].
12. **`onWatcherCleanup()` (3.5+).** It registers a cleanup that is called when the watcher is invalidated and about to re-run ✅[^guide-watchers]. The 3.5.47 source stores cleanups per owning watcher, and with no active watcher it warns in development builds unless `failSilently` is passed ✅[^src-watch].

## Worked example
A `watchEffect` that registers a cleanup on each run, then one change and a stop, as run in the lab on Vue 3.5.47 ✅[^lab]:
```js
const id = ref(1)
const events = []
const stop = watchEffect(() => {
  const v = id.value
  events.push('run ' + v)
  onWatcherCleanup(() => events.push('cleanup ' + v))
})
id.value = 2
await nextTick()
stop()
// lab: events = run 1, cleanup 1, run 2, cleanup 2
```

| Step | `events` gets | Why |
|---|---|---|
| `watchEffect()` created | `run 1` | It runs immediately and tracks `id` ✅[^api-core]; the cleanup is attached to this watcher ✅[^src-watch] |
| `id.value = 2` | nothing yet | Watcher callbacks are batched like component updates ✅[^guide-watchers], and the default `flush` is `'pre'` ✅[^api-core]: the re-run waits for the scheduler's flush (`vue/reactivity/effect-scheduling-and-nexttick.md`) |
| `await nextTick()` | `cleanup 1`, `run 2` | The cleanup runs because the watcher is about to re-run ✅[^guide-watchers]; the new run registers a new cleanup |
| `stop()` | `cleanup 2` | Stopping ran the last registered cleanup ✅[^lab] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A computed over `Date.now()` | Never updates; a method runs on every re-render instead ✅[^guide-computed] | `Date.now()` is not a reactive dependency ✅[^guide-computed]; 3.5.47 does not re-evaluate an evaluated computed with no deps ✅[^src-effect] |
| A computed getter that fetches, writes other state or touches the DOM | The guide says computed getters should only perform pure computation and be free of side effects ✅[^guide-computed] | Side effects in reaction to state changes belong in watchers ✅[^guide-watchers]; a getter runs lazily, only when read (How it works, step 2) |
| Mutating the object a computed returned | The guide says the value should be treated as read-only and never mutated; update the source state instead ✅[^guide-computed] | It is a snapshot, replaced whenever the source changes, so the change is lost at the next recomputation ✅[^guide-computed]. A docs issue adds that a computed adds no reactivity to an object it returns, and a later comment that a computed returning an item of a reactive store returns a reactive object ✅[^docs849] |
| Assigning to a getter-only computed | A runtime warning ✅[^guide-computed] | No setter was given ✅[^src-computed] |
| `watch(obj.count, cb)` on a reactive object | Does not work: it passes a number; use `() => obj.count` ✅[^guide-watchers] | Only a getter, a ref, a reactive object or an array of these is a source ✅[^api-core] |
| `watch(() => a, cb)` where `a` is a ref | Breaks; the getter must read `a.value` ✅[^docs849] | A ref passed directly gets special handling for `.value`; a getter returning the ref object itself does not ✅[^docs849] |
| A getter returning a reactive object | Fires only when the getter returns a different object, unless `deep` is set ✅[^guide-watchers]; in deep mode the new and old values are the same object when a deep mutation triggered the callback ✅[^api-core] | `hasChanged` compares the returned values (How it works, step 9) ✅[^src-watch] |
| `watch(reactiveObj, cb)` with `deep` unset vs `deep: false` | Unset: a deep watcher ✅[^guide-watchers]; `false`: root level only ✅[^src-watch]. In the lab a nested change fired the first once and the second not at all, on 3.5.47 and 3.6.0-rc.19 ✅[^lab] | The API lists `deep` with a default of `false` ✅[^api-core], but the source treats unset and `false` differently (How it works, step 7) ✅[^src-watch] |
| A getter that builds a new array, `() => [o.a, o.b]` | Always triggers the callback, even when `a` and `b` did not change ✅[^docs849]; in the lab a change of an unrelated dependency read by the getter fired it once, while an array of getters did not fire ✅[^lab] | A new array is never `===` the old one; an array of sources compares each value ✅[^docs849][^src-watch] |
| `watchEffect` with a dependency behind an `if` | Not tracked until a run takes that branch ✅[^certdev] | Dependencies are re-collected on each run (`vue/reactivity/refs-and-reactive-proxies.md`) |
| `onWatcherCleanup()` after an `await` | The guide says it must be called during the synchronous execution of the effect or callback ✅[^guide-watchers]; in the lab it printed `[Vue warn] onWatcherCleanup() was called when there was no active watcher to associate with.` ✅[^lab] | After the `await` no watcher is active; the `onCleanup` argument is bound to its watcher and has no such constraint ✅[^guide-watchers] |
| A watcher created inside `setTimeout` or after an `await` in `setup()` | Not bound to the component; it must be stopped manually to avoid memory leaks ✅[^guide-watchers] | Only watchers declared synchronously in `setup()` are stopped on unmount; the guide prefers synchronous creation with conditional logic ✅[^guide-watchers] |
| A computed created in a component and shared app-wide | Destroyed with the component ✅[^docs849] | Any effect created during `setup()` is destroyed with its component instance ✅[^docs849] |
| `deep: true` everywhere: ⚖️ open conflict on one case | The guide says to use deep watching only when necessary ✅[^guide-watchers]. A user reported memory growth starting in Vue 3.5.x (not in 3.4.38) that went away after removing `deep: true` from all watchers; the issue was closed by commit `8ea5d6d` on 2024-09-13 ✅[^issue11901] | A later commenter reported a development-mode-only leak in 3.5.6, and a maintainer pointed to memory-leak fixes in 3.5.7 ✅[^issue11901]. Both sides are Rank 6 in one thread; no Rank 1 source says what caused the growth |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `computed()` | Cached on its reactive dependencies, so other computeds reading an expensive one do not re-run it ✅[^guide-computed] | Getter should be pure; the value is read-only ✅[^guide-computed] |
| A method in the template | Runs on every re-render, for values that must not be cached ✅[^guide-computed] | Repeats the work each render ✅[^guide-computed] |
| `watch()` | Tracks only the explicit source, fires only when it actually changed, gives old and new values ✅[^guide-watchers][^api-core] | Sources must be named, and getters written correctly (Edge cases) |
| `watchEffect()` | Tracks everything read during its synchronous run: terser code ✅[^guide-watchers] | Dependencies are less explicit; nothing after the first `await` is tracked ✅[^guide-watchers] |
| `deep: true` or a number (3.5+) | Fires on nested mutations; a number limits the depth ✅[^guide-watchers] | Traverses all nested properties, which can be expensive on large data structures ✅[^guide-watchers] |

## Takeaways
- Derive values with `computed()`, not with a watcher that writes another ref. [rule-candidate]
- Keep computed getters pure and never mutate what they return. [rule-candidate]
- Watch a reactive property through a getter, `() => obj.count`, and read `.value` inside getters over refs. [rule-candidate]
- Prefer an array of getters to a getter that returns a new array, and set `deep` only when nested changes matter, as a number when a limit is known.
- Call `onWatcherCleanup()` before the first `await`, or use the `onCleanup` argument; create watchers synchronously in `setup()`. [rule-candidate]

## Verification status
- Verified: 89 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0). Probe `src/reactivity.mjs`, output `research/vue/lab-2026-12-16/out/reactivity.txt`: getter runs `0`, `1` after two reads, `1` after a write before a read, `2` after a read, `3` after a dependency changed and came back; `onWatcherCleanup events: run 1, cleanup 1, run 2, cleanup 2`. Probe `src/reactivity-more.mjs`, run with vue 3.5.47 and with vue 3.6.0-rc.19, outputs `out/reactivity-more-vue.txt` and `out/reactivity-more-vue36.txt` (the same lines): check 1 `effect runs after n 1 -> 3 (parity unchanged): 1`, check 2 `nested change: deep unset fired 1 | deep:false fired 0`, check 5 `getter returning a new array fired 1 | array of getters fired 0`, check 7 the `onWatcherCleanup()` warning after `await`. [^lab]
- `vue/reactivity/reactivity-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Computed Properties](https://vuejs.org/guide/essentials/computed.html) — Vue.js team, living. Rank 1. Backs: caching on reactive dependencies, `Date.now()`, methods, getter-only by default, pure getters, read-only return values. [^guide-computed]
- [Watchers](https://vuejs.org/guide/essentials/watchers.html) — Vue.js team, living. Rank 1. Backs: watchers for side effects, source kinds, `watch(obj.count)`, shallow by default and implicit deep watchers, getters returning objects, the cost of deep watching, `watch` vs `watchEffect`, async tracking, `onWatcherCleanup`, batching, stopping watchers. [^guide-watchers]
- [Reactivity API: Core](https://vuejs.org/api/reactivity-core.html) — Vue.js team, living. Rank 1. Backs: writable `computed`, `watchEffect()` runs at once, lazy `watch()`, the source list, `deep` default, new and old value in deep mode, default `flush`. [^api-core]
- [packages/reactivity/src/computed.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts) — Vue.js team, 2026. Rank 1. Backs: starts `DIRTY`, `notify()` batching, reads track and sync the link, the readonly-write warning. [^src-computed]
- [packages/reactivity/src/effect.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts) — Vue.js team, 2026. Rank 1. Backs: `refreshComputed()` early returns and the global-version fast path, the dirty check, no re-evaluation without deps, the version bump rule, errors, SSR. [^src-effect]
- [packages/reactivity/src/dep.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts) — Vue.js team, 2026. Rank 1. Backs: per-dependency versions, a computed's first subscriber. [^src-dep]
- [packages/reactivity/src/watch.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts) — Vue.js team, 2026. Rank 1. Backs: sources to getters, `deep` unset vs `false`, forced triggers, depth and the skip flag, first run, firing rule, cleanups and old values, `once`, the handle, `onWatcherCleanup` storage and warning. [^src-watch]
- [Common problems with reactivity (vuejs/docs #849)](https://github.com/vuejs/docs/issues/849) — vuejs/docs issue, 2021. Rank 6. Backs: Edge cases: computed return values, `watch(() => a)`, a getter returning a new array, computeds destroyed with the component. [^docs849]
- [Memory leak (vuejs/core #11901)](https://github.com/vuejs/core/issues/11901) — vuejs/core issue, 2024. Rank 6. Backs: Edge cases: the `deep: true` memory report and its follow-ups. [^issue11901]
- [Reactivity Best Practices in Vue](https://certificates.dev/blog/reactivity-best-practices-in-vue) — Certificates.dev blog, 2026. Rank 6. Backs: Edge cases: dynamic tracking behind a branch. [^certdev]

## Related
- `vue/reactivity/refs-and-reactive-proxies.md` — the refs and proxies these read, and how dependencies are recorded.
- `vue/reactivity/effect-scheduling-and-nexttick.md` — `flush: 'pre' | 'post' | 'sync'`, `nextTick()` and effect scopes.
- `vue/reactivity/reactivity-api-reference.md` — every option with its default.
- `vue/reactivity/reactivity-deep-dive.md` — the whole reactivity story.
- `vue/components/composables.md` — watchers and cleanup inside reusable functions.
- `vue/lab-setup.md` — how the lab probes were run.
- `javascript/async/event-loop-and-async-await.md` — why code after an `await` runs outside the watcher's synchronous run.
