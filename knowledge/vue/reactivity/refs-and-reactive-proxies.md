---
schema: knowledge-doc/v1
type: concept
topic: vue/reactivity
status: verified
applies-to: ["Vue 3.5.47 (reactivity source at tag v3.5.47; dev build in the lab)", "Vue 3.6.0-rc.19 (release candidate)", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, reactivity, ref, reactive, proxy, traps, track, trigger, dep, shallowref, shallowreactive, readonly, markraw, toraw, triggerref, ref-unwrapping, identity]
derived-from: [vue/reactivity/reactivity-deep-dive.md]
ranked-sources: true
---

# Vue refs and reactive proxies

## Summary
**TL;DR:** `ref()` wraps a value in an object whose `.value` reads are tracked and whose writes trigger the effects that read it ✅[^api-core]; `reactive()` returns a JavaScript `Proxy` of an object, which is not equal to the original, and only the proxy is reactive ✅[^guide-fund]. In Vue 3.5.47 the proxy's `get` trap tracks the key and unwraps refs, and its `set` trap triggers only for a new key or a changed value ✅[^src-handlers]; the shallow variants, `readonly()`, `markRaw()` and `toRaw()` take parts of the state out of this ✅[^api-adv][^api-core].
**Use this when:** you choose between `ref`, `reactive`, `shallowRef` and `markRaw`; a value does not update after a write, a destructuring or an `===` comparison; you need to know whether a ref is unwrapped where it sits.
**Not this doc:** derived values and watchers → `vue/reactivity/computed-and-watchers.md`; when updates run and `nextTick()` → `vue/reactivity/effect-scheduling-and-nexttick.md`; every signature → `vue/reactivity/reactivity-api-reference.md`.

## Problem
Plain JavaScript variables do not follow each other: after `A2 = A0 + A1`, assigning `A0 = 2` leaves `A2` at its old value, 3 ✅[^guide-depth]. Vue fixes this by intercepting reads and writes, but only through the object it handed out. Mutating the original object behind a `reactive()` proxy triggers no update, and a primitive property destructured into a local variable loses its reactivity connection ✅[^guide-fund]. A ref stored as an element of a reactive array or a `Map` is not unwrapped ✅[^guide-fund]. Each of these fails silently, with no error, so the template simply keeps showing the old value.

## Mental model
**Analogy:** a receptionist in front of a filing cabinet. Every request for a drawer goes through her: she notes who asked for which drawer (tracking) and, when someone changes a drawer, she alerts everyone on that drawer's list (triggering). A `reactive()` object is the receptionist standing in front of your cabinet; a ref is a one-drawer box with the receptionist built into its lid, `.value`. Walk round the back to the cabinet itself, the raw object, and nobody is alerted.

Terms used below:
- **Effect** (or subscriber): a function whose reads are recorded so it can be re-run when one of them changes; a component render and `watchEffect()` are effects ✅[^guide-depth]. Example: `watchEffect(() => console.log(count.value))`.
- **Proxy and trap**: a JavaScript `Proxy` wraps a target object, and a trap is the handler method (`get`, `set`, `has`, …) that runs for each operation on it. Example: `new Proxy(raw, { get(target, key) { /* track */ return target[key] } })`.
- **Dep**: in Vue 3.5.47, the record kept for one tracked property that lists the effects reading it (How it works, step 6). Example: the dep of `state.count` lists the render that printed it.

**Artifact:** proxy identity and destructuring, with the values Vue 3.5.47 printed in the lab ✅[^lab]:
```js
import { reactive, toRaw, toRefs } from 'vue'

const raw = {}
const proxy = reactive(raw)
proxy === raw              // lab: false (the receptionist is not the cabinet)
reactive(raw) === proxy    // lab: true  (one proxy per object)
toRaw(proxy) === raw       // lab: true  (the way round the back)

const state = reactive({ count: 0 })
let { count } = state                      // a plain number from now on
const { count: countRef } = toRefs(state)  // a ref linked to state.count
state.count = 5
// lab: count is 0, countRef.value is 5
```

## How it works
Three actors take part:
- **The reactive object or ref** — its job: intercept reads and writes, via proxy traps for objects and a getter and setter on `.value` for refs ✅[^guide-depth].
- **The running effect** — its job: be the "who" that each read is recorded against.
- **The dep store** — its job: remember which effect read which property, via a `WeakMap` of targets and one `Dep` per key ✅[^src-dep].

1. **Two interception mechanisms.** Vue 3 uses proxies for reactive objects and getter/setters for refs; the guide's simplified model calls `track(target, key)` in the `get` trap and `trigger(target, key)` in the `set` trap, and says its snippets omit details and ignore edge cases ✅[^guide-depth]. A ref performs the tracking in the getter of `.value` and the triggering in its setter ✅[^guide-fund]; an object assigned to a ref is made deeply reactive with `reactive()`, and nested refs in it are deeply unwrapped ✅[^api-core].
2. **The `get` trap (3.5.47).** For a non-readonly proxy, reading `hasOwnProperty` returns Vue's own version, which tracks the key it is called with, and an array returns Vue's instrumented methods ✅[^src-handlers]. A read of a built-in symbol (a symbol-valued property of `Symbol`, such as `Symbol.iterator`) or of the keys `__proto__`, `__v_isRef` and `__isVue` returns the value without tracking ✅[^src-handlers]. Any other key is tracked unless the proxy is readonly; a shallow proxy then returns the raw value; a ref is unwrapped except under an integer key of an array, and a readonly proxy makes the unwrapped object readonly; a nested object is turned into a reactive (or readonly) proxy only when it is read ✅[^src-handlers].
3. **The `set` trap (3.5.47).** On a deep (non-shallow) proxy, writing a non-ref value to a key that holds a ref writes into that ref's `.value` instead of replacing the ref, except under an integer key of an array; when that ref is readonly, development builds warn and nothing is written ✅[^src-handlers]. Otherwise the value is set, and a trigger fires only when the write lands on this proxy's own target, not on an object further up its prototype chain: `ADD` for a new key, and `SET` only when `hasChanged` reports a different value ✅[^src-handlers].
4. **The other traps.** `deleteProperty` triggers `DELETE` only when the key existed and the deletion succeeded; `has` (the `in` operator) tracks the key unless it is a built-in symbol; `ownKeys` (iteration, `Object.keys()`) tracks `length` for an array and an iteration key for an object ✅[^src-handlers]. A readonly proxy's `set` and `deleteProperty` warn in development builds and return `true` without writing ✅[^src-handlers]. These five traps (`get`, `set`, `deleteProperty`, `has`, `ownKeys`) are the only ones the 3.5.47 base handlers define ✅[^src-handlers].
5. **Collections.** A `Map` or `Set` proxy uses only a `get` trap, which routes method calls to instrumented versions ✅[^src-collections]: `get()` tracks the key and, when it differs, its raw form; `size` tracks the iteration key; `set()` triggers `ADD` for a new key or `SET` for a changed value; `delete()` triggers `DELETE` only if the key existed ✅[^src-collections].
6. **Where subscriptions live.** A `WeakMap` (`targetMap`) maps each target object to a `Map` of key to `Dep` ✅[^src-dep]. A `Link` joins one `Dep` and one subscriber (an effect or a computed) and sits in two doubly-linked lists, the subscriber's deps and the dep's subscribers ✅[^src-dep]. `Dep.track()` records nothing when no subscriber is running, when tracking is paused, or when the subscriber is the dep's own computed ✅[^src-dep]. A trigger on an object that was never tracked only bumps the global version counter and returns ✅[^src-dep]. Setting an array's `length` triggers the `length` dep, the array-iteration dep and the deps of indices at or above the new length; `ADD`, `DELETE` and a `Map` `SET` also trigger the iteration-key deps ✅[^src-dep].
7. **Dependencies are re-collected on every run.** Before each effect run its links' versions are reset to -1, a link is synced when its dep is read during the run, and links still at -1 afterwards are removed ✅[^src-dep]. A property read only on a branch the latest run did not take is therefore no longer a dependency.

## Worked example
One effect reads three keys of an empty reactive object in three ways; the lab then wrote each key and counted the effect's runs. Vue 3.5.47 and 3.6.0-rc.19 printed the same counts ✅[^lab]:
```js
const o = reactive({})
let runs = 0
watchEffect(() => { 'x' in o; o.hasOwnProperty('y'); 'z' in o; runs++ }, { flush: 'sync' })
o.x = 1                                     // runs is now 2
o.y = 1                                     // runs is now 3
Object.defineProperty(o, 'z', { value: 1, enumerable: true, configurable: true })
                                            // runs is still 3
```

| Step | `runs` | Why |
|---|---|---|
| `watchEffect()` created | 1 | It runs at once while tracking what it reads ✅[^api-core]; `'x' in o` goes through the `has` trap, which tracks `x`, and `o.hasOwnProperty('y')` calls Vue's tracking `hasOwnProperty` ✅[^src-handlers] |
| `o.x = 1` | 2 | `x` is a new key, so the `set` trap triggers `ADD` for it ✅[^src-handlers]; `flush: 'sync'` re-runs the effect during the write ✅[^api-core] |
| `o.y = 1` | 3 | The same, for the key `y` that `hasOwnProperty` tracked |
| `Object.defineProperty(o, 'z', …)` | 3 | The handlers define no `defineProperty` trap ✅[^src-handlers], so the property lands on the raw object and no trigger fires ✅[^lab] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Mutating the original object behind a `reactive()` proxy | No update: only the proxy is reactive ✅[^guide-fund] | The original has no traps; the API (application programming interface) reference recommends working only with the proxy and not relying on the original ✅[^api-core] |
| Assigning a raw object into a reactive object, then comparing | `proxy.nested === raw` is `false` ✅[^guide-fund] | Nested objects are wrapped in a proxy when read (How it works, step 2) |
| Reassigning a variable that holds a `reactive()` object | The reactivity connection to the first reference is lost ✅[^guide-fund] | Tracking works over property access on one reference; for this and the other limits the guide recommends `ref()` as the primary API for reactive state ✅[^guide-fund] |
| Destructuring a primitive property, or passing it into a function | The local value is disconnected ✅[^guide-fund]; in the lab `let { count } = state` stayed `0` after `state.count = 5`, while the `toRefs()` ref read `5` ✅[^lab] | The variable no longer goes through the proxy's traps; the disconnect affects only the binding, so an object it points to stays reactive ✅[^guide-depth]. A Rank 6 blog gives `toRefs` as the fix ✅[^certdev] |
| A ref as an element of a reactive array or a `Map` | Not unwrapped: `books[0].value` and `map.get('count').value` are needed ✅[^api-core]; in the lab a ref in a reactive array was not unwrapped and a ref in a reactive object was ✅[^lab] | The `get` trap skips unwrapping under an integer key of an array ✅[^src-handlers] |
| A ref as a property of `shallowReactive()` | Not unwrapped ✅[^api-adv] | Property values are stored and exposed as-is; unwrapping only happens inside a deep reactive object ✅[^guide-fund] |
| A nested ref in a template expression | `{{ object.id + 1 }}` renders `[object Object]1`, while `{{ object.id }}` alone renders `1` ✅[^guide-fund] | Templates unwrap only top-level refs; a ref that is the final value of a text interpolation is unwrapped as a convenience ✅[^guide-fund] |
| Writing a plain value to a key that holds a ref | The ref is updated: with `obj = reactive({ count })`, `obj.count++` makes both `obj.count` and `count.value` log `3` ✅[^api-core] | The `set` trap writes into the existing ref's `.value` (How it works, step 3) ✅[^src-handlers] |
| Mutating inside a `shallowRef` | `state.value.count = 2` does not trigger a change; `state.value = { count: 2 }` does ✅[^api-adv] | Only `.value` access is reactive ✅[^api-adv]. `triggerRef()` force-triggers the effects that depend on a shallow ref, typically after deep mutations to its inner value ✅[^api-adv] |
| `triggerRef()` and child components: ⚖️ open conflict | One blog says to use `triggerRef` to force a re-render after mutating a `shallowRef`'s internals, with no limit stated ✅[^certdev]. A docs issue says that, used as a "kick", it only works within the current component, and its examples show a child component not reacting ✅[^docs849] | Both are Rank 6, and the Rank 1 definition above speaks of effects, not components, so it settles neither. Observation only: in the lab (3.5.47 and 3.6.0-rc.19) a parent passed a `shallowRef` array as the child's `items` prop; after `push(2)` and `triggerRef()`, the child had rendered once, at mount, and the DOM (Document Object Model, the page's element tree) still read `<i>1</i>`; the prop was the same array object ✅[^lab] |
| `markRaw()` on an object | The object is never converted to a proxy, also when nested in a reactive object (`isReactive(bar.foo)` is `false`) ✅[^api-adv] | The opt-out is root-level only: an unmarked object nested in it and set into reactive state comes back proxied, so `foo.nested === bar.nested` is `false`, an identity hazard ✅[^api-adv] |
| Keeping the object `toRaw()` returned | Reads skip proxy access and tracking, writes trigger nothing ✅[^api-adv] | It is an escape hatch; holding a persistent reference to the original object is not recommended ✅[^api-adv] |
| A `readonly()` copy of reactive state | Mutating the original still triggers watchers that read the copy; mutating the copy fails with a warning ✅[^api-core] | The readonly `set` trap warns and writes nothing ✅[^src-handlers]: the original is not frozen |
| `hasOwnProperty()` and `Object.defineProperty()` on a proxy | A 2021 docs issue says `hasOwnProperty` and `Object.getOwnPropertyDescriptor` register no dependency and `Object.defineProperty` triggers nothing ✅[^docs849]. In 3.5.47 `hasOwnProperty` is tracked, while `defineProperty` still triggers nothing (Worked example) ✅[^src-handlers][^lab] | The 3.5.47 handlers replace `hasOwnProperty` and define no `defineProperty` or `getOwnPropertyDescriptor` trap ✅[^src-handlers] |
| `includes()`, `indexOf()`, `lastIndexOf()` on a reactive array | A docs issue reports these are special-cased so that both the raw object and its proxy are found ✅[^docs849] | They compare with `===`, and a proxy is not `===` its original ✅[^docs849] |
| Reassigning a local variable in `setup()`, even to a new ref | Nothing changes for reactivity ✅[^docs849] | The issue traces the mistake to believing the variable itself is reactive rather than its value ✅[^docs849] |
| `toRefs()` on an object without a property yet | No ref is created for the missing property, and reading it through auto-unwrapping fails silently; `toRef` copes with missing properties ✅[^docs849] | `toRefs` only works for properties that exist when it is called ✅[^docs849] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `ref()` | Holds any value type and can be replaced through `.value`; the guide recommends it as the primary API for reactive state ✅[^guide-fund] | `.value` in script code; in templates only top-level refs are unwrapped ✅[^guide-fund] |
| `reactive()` | Plain property access, no `.value` ✅[^guide-fund] | Object types only (objects, arrays, `Map`, `Set`), cannot be replaced, not destructure-friendly ✅[^guide-fund] |
| `shallowRef()` | Avoids the observation cost of large objects, and suits state managed by an external library ✅[^guide-fund] | Nested mutations are invisible until `.value` is replaced or `triggerRef()` runs ✅[^api-adv] |
| `shallowReactive()`, `markRaw()` | Skipping proxy conversion can improve performance when rendering large lists with immutable data ✅[^api-adv] | Shallow structures should only be used for a component's root-level state, or the tree's reactivity becomes inconsistent ✅[^api-adv]; nested raw objects bring identity hazards ✅[^api-adv] |

## Takeaways
- Declare component state with `ref()`; use `reactive()` only for an object you never replace and never destructure. [rule-candidate]
- Outside a deliberate `toRaw()` escape hatch (such as a hot read-only loop), never mutate, keep or compare against the raw object behind a proxy; compare proxies with proxies. [rule-candidate]
- Expect no unwrapping for refs in reactive arrays, `Map`s and `shallowReactive()` objects, or nested in template expressions: read `.value` there.
- Put large or externally managed data in a `shallowRef` and replace `.value` instead of mutating inside it. [rule-candidate]
- To keep a destructured property live, convert it with `toRefs()` or `toRef()` first.

## Verification status
- Verified: 85 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0). Probe `src/reactivity.mjs`, output `research/vue/lab-2026-12-16/out/reactivity.txt`: `reactive(raw) === raw: false | reactive(raw) === reactive(raw): true | toRaw(proxy) === raw: true`, `destructured = 0 | toRefs = 5`, `ref in reactive array unwrapped: false | ref in reactive object unwrapped: true`. Probe `src/reactivity-more.mjs`, run with vue 3.5.47 and with vue 3.6.0-rc.19, outputs `out/reactivity-more-vue.txt` and `out/reactivity-more-vue36.txt` (the same lines): check 4 `triggerRef: child renders = 1 | DOM = <i>1</i>`, check 6 `runs: start 1, after set x = 2 , after set y = 3 , after defineProperty z = 3`. [^lab]
- `vue/reactivity/reactivity-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Reactivity Fundamentals](https://vuejs.org/guide/essentials/reactivity-fundamentals.html) — Vue.js team, living. Rank 1. Backs: tracking in the ref getter and setter, proxy identity, only the proxy reactive, the limits of `reactive()`, `ref()` as the primary API, unwrapping rules in objects, arrays, `Map`, shallow objects and templates, shallow refs for large or external state. [^guide-fund]
- [Reactivity in Depth](https://vuejs.org/guide/extras/reactivity-in-depth.html) — Vue.js team, living. Rank 1. Backs: plain variables are not reactive, effects and subscribers, proxies vs getter/setters, the simplified track/trigger model, the destructuring disconnect. [^guide-depth]
- [Reactivity API: Core](https://vuejs.org/api/reactivity-core.html) — Vue.js team, living. Rank 1. Backs: `ref()` tracking and deep conversion, `reactive()` unwrapping and its examples, the proxy recommendation, `readonly()`, `watchEffect()` runs at once, `flush: 'sync'`. [^api-core]
- [Reactivity API: Advanced](https://vuejs.org/api/reactivity-advanced.html) — Vue.js team, living. Rank 1. Backs: `shallowRef()` and its example, `triggerRef()`, `shallowReactive()`, the root-level-state caution, `toRaw()`, `markRaw()` and identity hazards. [^api-adv]
- [packages/reactivity/src/baseHandlers.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts) — Vue.js team, 2026. Rank 1. Backs: the trap conditions (built-in symbols and non-trackable keys, readonly, shallow, ref unwrapping, lazy proxies), the tracking `hasOwnProperty`, a write into a ref-holding key, `ADD`/`SET`/`DELETE`, `has`, `ownKeys`, the readonly handlers, the five traps. [^src-handlers]
- [packages/reactivity/src/collectionHandlers.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/collectionHandlers.ts) — Vue.js team, 2026. Rank 1. Backs: the single `get` trap, tracking in `get()` and `size`, triggers of `set()` and `delete()`. [^src-collections]
- [packages/reactivity/src/dep.ts at v3.5.47](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts) — Vue.js team, 2026. Rank 1. Backs: `targetMap`, `Dep` and `Link`, when `track()` records nothing, never-tracked targets, array `length` and iteration-key triggers, link versions reset per run. [^src-dep]
- [Common problems with reactivity (vuejs/docs #849)](https://github.com/vuejs/docs/issues/849) — vuejs/docs issue, 2021. Rank 6. Backs: Edge cases: `triggerRef` only within the current component, `hasOwnProperty`/`defineProperty` in 2021, `includes`/`indexOf`, local variables in `setup()`, `toRefs` and missing properties. [^docs849]
- [Reactivity Best Practices in Vue](https://certificates.dev/blog/reactivity-best-practices-in-vue) — Certificates.dev blog, 2026. Rank 6. Backs: Edge cases: `toRefs` as the destructuring fix, `triggerRef` after mutating a `shallowRef`. [^certdev]

## Related
- `vue/reactivity/computed-and-watchers.md` — what reads these refs and proxies: computed values and watchers.
- `vue/reactivity/effect-scheduling-and-nexttick.md` — when a trigger turns into a re-render.
- `vue/reactivity/reactivity-api-reference.md` — every signature and option.
- `vue/reactivity/reactivity-deep-dive.md` — the whole reactivity story, end to end.
- `vue/lab-setup.md` — how the lab probes were run.
- `vue/components/composables.md` — refs passed into and out of reusable functions.
- `javascript/misc/proxy-eval-currying-and-reference-type.md` — `Proxy`, `Reflect` and traps in plain JavaScript.
- `javascript/object-properties/property-descriptors-and-accessors.md` — getters and setters, the mechanism behind `.value`.
- `javascript/best-practices/strings-and-collections.md` — `JE-S6`: the measured cost of reading a `reactive()` proxy in a hot loop, and `toRaw()` as the remedy.
