---
schema: knowledge-doc/v1
type: reference
topic: vue/reactivity
status: verified
applies-to: ["Vue 3.5.47 (watch behaviour from the source at tag v3.5.47; dev build in the lab)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, reactivity, api, ref, computed, reactive, readonly, watch, watcheffect, watch-options, watchhandle, shallowref, triggerref, customref, shallowreactive, shallowreadonly, toraw, markraw, effectscope, onscopedispose, nexttick, onwatchercleanup]
derived-from: [vue/reactivity/reactivity-deep-dive.md]
ranked-sources: true
---

# Vue reactivity API reference

## Summary
**TL;DR:** The signatures, options and defaults of Vue 3.5's reactivity API (application programming interface) as the API reference gives them: `ref`, `computed`, `reactive`, `readonly`, `watchEffect` and its aliases, `watch`, `onWatcherCleanup` ✅[^api-core]; `shallowRef`, `triggerRef`, `customRef`, `shallowReactive`, `shallowReadonly`, `toRaw`, `markRaw`, `effectScope`, `getCurrentScope`, `onScopeDispose` ✅[^api-adv]; and `nextTick` ✅[^api-general]. Where the reference simplifies, the 3.5.47 source decides, as for `deep` on a reactive source ✅[^src-watch].
**Use this when:** you need an exact signature, an option's default, what a watch source fires on, or what a handle offers.
**Not this doc:** why and how these behave → `vue/reactivity/refs-and-reactive-proxies.md`, `vue/reactivity/computed-and-watchers.md`, `vue/reactivity/effect-scheduling-and-nexttick.md`.

## Scope
The tables cover the functions on the API reference's "Reactivity: Core" and "Reactivity: Advanced" pages and `nextTick()` from "Global API: General", read on 2026-12-16 for Vue 3.5, plus the watch behaviour of `@vue/reactivity` at tag `v3.5.47`. Not covered: the "Reactivity: Utilities" page (`isRef`, `unref`, `toRef`, `toValue`, `toRefs`, `isProxy`, `isReactive`, `isReadonly`), the Options API's `watch` option, and Vue 3.6.

Terms used below:
- **Signature**: a function's TypeScript type, its parameters and return value. Example: `nextTick(callback?: () => void): Promise<void>` takes an optional callback and returns a promise.
- **Watch source**: what a watcher observes. Analogy: the inputs a doorbell is wired to. Example: in `watch(() => state.count, cb)` the source is the getter.
- **Effect scope**: a container for effects that can be switched off as a whole. Analogy: a power strip; turning it off stops every device plugged into it. Example: `scope.stop()` stops the watchers created in `scope.run()`.

## Catalog

### Core functions
| Function | Signature (simplified by the docs) | Returns or does |
|---|---|---|
| `ref` | `ref<T>(value: T): Ref<UnwrapRef<T>>` | A mutable, reactive object with one `.value` property; an object value is made deeply reactive with `reactive()` ✅[^api-core] |
| `computed` (read-only) | `computed<T>(getter: (oldValue: T \| undefined) => T, debuggerOptions?: DebuggerOptions): Readonly<Ref<Readonly<T>>>` | A read-only ref for the getter's result ✅[^api-core]; the getter receives the previous value since 3.4 ✅[^guide-computed] |
| `computed` (writable) | `computed<T>(options: { get: (oldValue: T \| undefined) => T, set: (value: T) => void }, debuggerOptions?: DebuggerOptions): Ref<T>` | A writable ref ✅[^api-core] |
| `reactive` | `reactive<T extends object>(target: T): UnwrapNestedRefs<T>` | A deep reactive proxy, not equal to the original, that unwraps ref properties ✅[^api-core] |
| `readonly` | `readonly<T extends object>(target: T): DeepReadonly<UnwrapNestedRefs<T>>` | A deep read-only proxy of an object (reactive or plain) or a ref, with the same ref unwrapping as `reactive()` ✅[^api-core] |
| `watchEffect` | `watchEffect(effect: (onCleanup: OnCleanup) => void, options?: WatchEffectOptions): WatchHandle` | Runs the function at once, tracking its dependencies, and re-runs it when they change ✅[^api-core] |
| `watchPostEffect` | as `watchEffect` | Alias of `watchEffect()` with `flush: 'post'` ✅[^api-core] |
| `watchSyncEffect` | as `watchEffect` | Alias of `watchEffect()` with `flush: 'sync'` ✅[^api-core] |
| `watch` (one source) | `watch<T>(source: WatchSource<T>, callback: WatchCallback<T>, options?: WatchOptions): WatchHandle` | Calls the callback when the source changes; lazy by default ✅[^api-core] |
| `watch` (several sources) | `watch<T>(sources: WatchSource<T>[], callback: WatchCallback<T[]>, options?: WatchOptions): WatchHandle` | The callback receives arrays of new and old values in source order ✅[^api-core] |
| `onWatcherCleanup` (3.5+) | `onWatcherCleanup(cleanupFn: () => void, failSilently?: boolean): void` | Registers a cleanup run when the current watcher is about to re-run; only during the synchronous run of the effect or callback ✅[^api-core][^guide-watchers] |

### Advanced functions
| Function | Signature | Returns or does |
|---|---|---|
| `shallowRef` | `shallowRef<T>(value: T): ShallowRef<T>` | A ref whose inner value is stored as-is; only `.value` access is reactive ✅[^api-adv] |
| `triggerRef` | `triggerRef(ref: ShallowRef): void` | Force-triggers the effects that depend on a shallow ref, typically after deep mutations to its inner value ✅[^api-adv] |
| `customRef` | `customRef<T>(factory: (track: () => void, trigger: () => void) => { get: () => T, set: (value: T) => void }): Ref<T>` | A ref with explicit control of tracking and triggering ✅[^api-adv] |
| `shallowReactive` | `shallowReactive<T extends object>(target: T): T` | Only root-level properties reactive; ref values not unwrapped ✅[^api-adv] |
| `shallowReadonly` | `shallowReadonly<T extends object>(target: T): Readonly<T>` | Only root-level properties read-only; ref values not unwrapped ✅[^api-adv] |
| `toRaw` | `toRaw<T>(proxy: T): T` | The original object of a proxy from `reactive()`, `readonly()`, `shallowReactive()` or `shallowReadonly()` ✅[^api-adv] |
| `markRaw` | `markRaw<T extends object>(value: T): T` | Marks the object so it is never converted to a proxy; returns the same object ✅[^api-adv] |
| `effectScope` | `effectScope(detached?: boolean): EffectScope` | A scope capturing the computeds and watchers created in it ✅[^api-adv] |
| `EffectScope.run` | `run<T>(fn: () => T): T \| undefined` | Runs `fn` in the scope; `undefined` if the scope is inactive ✅[^api-adv] |
| `EffectScope.stop` | `stop(): void` | Disposes every effect captured in the scope ✅[^api-adv] |
| `getCurrentScope` | `getCurrentScope(): EffectScope \| undefined` | The active effect scope, if any ✅[^api-adv] |
| `onScopeDispose` | `onScopeDispose(fn: () => void, failSilently?: boolean): void` | Registers a callback for when the active scope stops; warns without a scope, and since 3.5 `true` as the second argument silences that ✅[^api-adv] |

### Global function
| Function | Signature | Returns or does |
|---|---|---|
| `nextTick` | `nextTick(callback?: () => void): Promise<void>` | Waits for the next DOM (Document Object Model) update flush; pass a callback or await the promise ✅[^api-general] |

### `watch` and `watchEffect` options
| Option | Used by | Type | Default | Effect |
|---|---|---|---|---|
| `immediate` | `watch` | `boolean` | `false` | Runs the callback on creation; the old value is `undefined` on that call ✅[^api-core] |
| `deep` | `watch` | `boolean \| number` | `false` (but see the source rows below) | Forces deep traversal of an object source; since 3.5 a number is the maximum traversal depth ✅[^api-core] |
| `flush` | both | `'pre' \| 'post' \| 'sync'` | `'pre'` | `pre`: just before component rendering; `post`: after rendering; `sync`: immediately on each change ✅[^api-core] |
| `once` (3.4+) | `watch` | `boolean` | `false` | The watcher stops after the first callback run ✅[^api-core] |
| `onTrack`, `onTrigger` | both | `(event: DebuggerEvent) => void` | — | Debug the watcher's dependencies; development mode only ✅[^api-core][^guide-depth] |

### `WatchHandle` (returned by `watch` and `watchEffect`)
| Member | Effect |
|---|---|
| the handle itself, called | Same as `stop` ✅[^api-core]; in 3.5.47 it stops the effect and removes it from the active effect scope ✅[^src-watch] |
| `pause()`, `resume()` | Pause the watcher and resume it later ✅[^api-core]; in 3.5.47 they are the effect's own `pause` and `resume` ✅[^src-watch] |
| `stop()` | Stops the watcher ✅[^api-core] |

### Watch sources: what fires the callback (3.5.47 source)
| Source | Getter Vue builds | The callback fires when |
|---|---|---|
| A ref | `() => source.value` | `hasChanged` sees a new value; always on a trigger for a shallow ref ✅[^src-watch] |
| A reactive object, `deep` unset | Traverses all levels | Always on a trigger, even when the object is the same ✅[^src-watch] |
| A reactive object, `deep: false` or `0`, or a shallow reactive | Traverses root-level properties only | Always on a trigger ✅[^src-watch] |
| A getter | The getter itself | Its return value changed ✅[^api-core]; with `deep`, also on deep mutations ✅[^api-core] |
| An array of the above | Maps each source | `hasChanged` sees a change in any element; always if an element is reactive or a shallow ref; `deep` applies to each source, not to the wrapping array ✅[^src-watch] |
| Any source with `deep: true` or a number | Traverses to that depth (`true` = no limit); stops at non-objects and at `markRaw()` objects ✅[^src-watch] | Always on a trigger ✅[^src-watch] |

### Callback arguments
| Function | Arguments |
|---|---|
| `watch` callback | `(value, oldValue, onCleanup)`; with several sources, arrays of new and old values ✅[^api-core]. The old value is `undefined` on the first change, and `[]` for several sources ✅[^src-watch] |
| `watchEffect` function | `(onCleanup)`; the cleanup is called right before the next re-run ✅[^api-core] |
| `computed` getter | `(oldValue)`, the previous value, `undefined` on the first run ✅[^api-core] |
| `customRef` factory | `(track, trigger)`; in general `track()` is called in `get()` and `trigger()` in `set()` ✅[^api-adv] |

### `computed` debugger options
| Option | Effect |
|---|---|
| `onTrack(e)` | Called when a reactive property or ref is tracked as a dependency; development mode only, and only through the Composition API `computed()` ✅[^guide-depth] |
| `onTrigger(e)` | Called when the mutation of a dependency triggers it; development mode only ✅[^guide-depth]. In 3.5.47 both are attached only in development builds and not during SSR (server-side rendering) ✅[^src-computed] |

## Lookup notes
- **`deep` is not one default.** The options table lists `deep` as `false` ✅[^api-core], and a reactive object watched directly is in deep mode ✅[^api-core]. In 3.5.47, leaving `deep` unset on a reactive source traverses all levels, while an explicit `false` or `0` traverses only root-level properties ✅[^src-watch]. In the lab a nested change fired a `watch(reactiveObj)` with `deep` unset once and one with `deep: false` not at all ✅[^lab].
- **`WatchSource` is simplified.** The API reference's type lists a ref, a getter and a reactive object, and the page says its types are simplified for readability ✅[^api-core]; in `@vue/reactivity` the `WatchSource` type is a ref, a computed ref or a getter, and reactive objects are accepted through a separate parameter type ✅[^src-watch].
- **`onWatcherCleanup()` with no active watcher** warns in development builds unless `failSilently` is `true` ✅[^src-watch]; called after an `await`, Vue 3.5.47 printed `[Vue warn] onWatcherCleanup() was called when there was no active watcher to associate with.` in the lab ✅[^lab].
- **`customRef` getters that build new objects** need care: when such a ref is passed as a prop, a re-render of the parent can hand the child a new object each time ✅[^api-adv].
- **`toRaw()`** is an escape hatch; holding a persistent reference to the original object is not recommended ✅[^api-adv]. **`markRaw()`** opts out only at the root level ✅[^api-adv].
- **`triggerRef()` and child components** are an open question between two Rank 6 sources: see `vue/reactivity/refs-and-reactive-proxies.md`, Edge cases.
- **`flush: 'sync'`** should be used with caution: it can cause performance and data-consistency problems when several properties change at once ✅[^api-core].

## Takeaways
- Look up `deep` behaviour by source kind, not by the options table alone: a reactive source is deep unless `deep` is `false` or `0`.
- Destructure `{ stop, pause, resume }` from a watcher handle when a watcher must be suspended rather than recreated.
- Pass `true` as `failSilently` to `onWatcherCleanup()` or `onScopeDispose()` only in code that may legitimately run outside a watcher or scope.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0). Probe `src/reactivity-more.mjs`, output `research/vue/lab-2026-12-16/out/reactivity-more-vue.txt`: check 2 `nested change: deep unset fired 1 | deep:false fired 0`, check 7 the `onWatcherCleanup()` warning after `await`. [^lab]
- `vue/reactivity/reactivity-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Reactivity API: Core](https://vuejs.org/api/reactivity-core.html) — Vue.js team, living. Rank 1. Backs: core signatures, `watch` and `watchEffect` options, defaults and handle, sources and callback arguments, the simplified-types note. [^api-core]
- [Reactivity API: Advanced](https://vuejs.org/api/reactivity-advanced.html) — Vue.js team, living. Rank 1. Backs: advanced signatures, `customRef` and `toRaw` cautions, `markRaw` root-level opt-out, `onScopeDispose` warning. [^api-adv]
- [Global API: General, nextTick()](https://vuejs.org/api/general.html#nexttick) — Vue.js team, living. Rank 1. Backs: `nextTick()`. [^api-general]
- [Computed Properties](https://vuejs.org/guide/essentials/computed.html) — Vue.js team, living. Rank 1. Backs: the previous value in the getter since 3.4. [^guide-computed]
- [Watchers](https://vuejs.org/guide/essentials/watchers.html) — Vue.js team, living. Rank 1. Backs: `onWatcherCleanup` needs 3.5+ and a synchronous call. [^guide-watchers]
- [Reactivity in Depth](https://vuejs.org/guide/extras/reactivity-in-depth.html) — Vue.js team, living. Rank 1. Backs: computed and watcher debugging options, development mode only. [^guide-depth]
- [packages/reactivity/src/watch.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts) — Vue.js team, 2026. Rank 1. Backs: source getters and forced triggers, `deep` unset vs `false`, depth and the skip flag, multi-source depth, first old values, the handle, `onWatcherCleanup` warning, the `WatchSource` type. [^src-watch]
- [packages/reactivity/src/computed.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts) — Vue.js team, 2026. Rank 1. Backs: debugger options attached in development builds only, not in SSR. [^src-computed]

## Related
- `vue/reactivity/refs-and-reactive-proxies.md` — how `ref`, `reactive` and the shallow and raw variants behave.
- `vue/reactivity/computed-and-watchers.md` — when `computed` re-evaluates and when a watcher fires.
- `vue/reactivity/effect-scheduling-and-nexttick.md` — `flush`, `nextTick()` and effect scopes at work.
- `vue/reactivity/reactivity-deep-dive.md` — the whole reactivity story.
- `vue/lab-setup.md` — how the lab probes were run.
