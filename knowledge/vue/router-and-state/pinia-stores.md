---
schema: knowledge-doc/v1
type: concept
topic: vue/router-and-state
status: verified
applies-to: ["pinia 4.1.0 (peers: vue ^3.5.11, @vue/devtools-api ^8.2.1)", "Vue 3.5.47", "pinia.vuejs.org and vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, pinia, state-management, store, definestore, setup-store, option-store, storetorefs, patch, subscribe, plugins, ssr, devalue, hydration]
derived-from: [vue/router-and-state/router-and-state-deep-dive.md]
ranked-sources: true
---

# Pinia stores: state shared across components

## Summary
**TL;DR:** Pinia is a store library for Vue that shares state across components and pages ✅[^pn-intro]. `defineStore(id, …)` takes either an options object (`state`, `getters`, `actions`) or a setup function (`ref()` → state, `computed()` → getter, function → action); the store is created on the first `useXxxStore()` call and is a `reactive` object, so it is read with `storeToRefs()` rather than destructured ✅[^pn-core]. A plain exported `reactive({})` is enough for a client-only single-page application, but it exposes a server-rendered app to security vulnerabilities ✅[^pn-intro].
**Use this when:** several components read or change the same state, you choose between an option store, a setup store and a plain `reactive()` object, a store misbehaves (stale values, missing subscriptions, `$reset` missing), you write a Pinia plugin, or you render a Pinia app on the server.
**Not this doc:** routes and guards → `vue/router-and-state/vue-router.md` and `vue/router-and-state/navigation-guards.md`; how `ref`, `reactive` and `computed` work inside → `vue/reactivity/`.

Abbreviations: SPA = single-page application; SSR = server-side rendering (the server renders the first page's HTML); XSS = cross-site scripting (an attacker's script runs in your page); HMR = hot module replacement (code swapped in a running dev app without a reload); TS = TypeScript.

## Problem
When components far apart in the tree need the same state, lifting it to a common parent leads to prop drilling in deep hierarchies, and syncing copies of it through emitted events is brittle; vuejs.org's simpler answer is to move the shared state out of the components into a global singleton ✅[^vue-state]. That singleton has its own traps:
- On a server, modules are usually initialized once and reused across requests, so one user's data in a singleton can leak into another user's response (cross-request state pollution) ✅[^vue-ssr].
- A store is a `reactive` object, so `const { name } = store` freezes `name` at its first value ✅[^pn-core].
- A setup store that hides state by not returning it breaks SSR, devtools and plugins ✅[^pn-core].

## Mental model
**Analogy:** a store is the shared whiteboard in the corridor. Every room (component) reads the same board, writing on it is allowed, and Pinia keeps a log of who wrote what (the devtools). On a server, each request gets its own corridor and its own whiteboard.

**Artifact:** a setup store and a component that uses it.
```js
// stores/cart.js
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useCartStore = defineStore('cart', () => {   // 'cart' is the store id
  const items = ref([])                                     // ref()      -> state
  const count = computed(() => items.value.length)          // computed() -> getter
  function add(item) { items.value.push(item) }             // function   -> action
  return { items, count, add }                              // return every state property
})
```
```vue
<script setup>
import { storeToRefs } from 'pinia'
import { useCartStore } from '@/stores/cart'
const cart = useCartStore()            // the store is created here, on the first call
const { count } = storeToRefs(cart)    // a ref that stays reactive
const { add } = cart                   // actions can be destructured directly
</script>
```

**Terms:**

| Term | Plain English | Concrete example |
|---|---|---|
| store id | The whiteboard's name tag; unique, required, and what connects the store to the devtools ✅[^pn-core] | `defineStore('cart', …)` |
| option store | A store written like an Options API component: state as data, getters as computed properties, actions as methods ✅[^pn-core] | `defineStore('counter', { state: () => ({ count: 0 }), getters: {…}, actions: {…} })` |
| setup store | A store written like a `setup()` function that returns what it exposes ✅[^pn-core] | the cart store above |
| `storeToRefs()` | A copier that turns each reactive store property into a ref you can pull out ✅[^pn-core] | `const { count } = storeToRefs(cart)` |
| `$patch()` | A batch of edits written as one entry in the devtools log ✅[^pn-state] | `store.$patch({ count: store.count + 1, name: 'DIO' })` |
| `$subscribe()` | A listener on the store's state, built on Vue's `watch()` ✅[^pn-state] | `cart.$subscribe((mutation, state) => localStorage.setItem('cart', JSON.stringify(state)))` |
| plugin | A function run for every store, which may add properties to it ✅[^pn-plugins] | `pinia.use(() => ({ hello: 'world' }))` |

## How it works
Four actors take part:
- **The `pinia` instance** — its job: hold every store's state and share one store instance across all calls, via `createPinia()` and `app.use(pinia)`.
- **The store definition** — its job: describe state, getters and actions, via `defineStore()`.
- **A component or function that calls `useXxxStore()`** — its job: get the store, via injection of the app's `pinia`.
- **Plugins** — their job: extend every store, via `pinia.use()`.

```
createPinia() ──app.use(pinia)──▶ app provides pinia
                                      │
defineStore('cart', setupFn) ──▶ useCartStore (a function, no store yet)
                                      │  first call in <script setup>
                                      ▼
                          store created in pinia (reactive object)
                          plugins added with pinia.use() run on it
                                      │
     reads: store.count / storeToRefs(store)    writes: store.x = …, store.$patch(…)
                                      │
                               $subscribe callbacks
```

1. **Install.** App: create `pinia` with `createPinia()` and install it with `app.use(pinia)` ✅[^pn-outside]. Pinia 4 requires `@vue/devtools-api` to be installed alongside it ✅[^pn-v4]; Pinia 4.1.0 declares the peers `vue ^3.5.11`, `@vue/devtools-api ^8.2.1` (not optional) and `typescript >=5.6.0` (optional) ✅[^pn-pkg].
2. **Define.** `defineStore()` needs a unique id as its first argument and takes a setup function or an options object as its second ✅[^pn-core]. It returns a function; naming it `use…Store` is only a convention, and the guide says you should define each store in a different file, so the bundler can code-split and TS can infer types ✅[^pn-core].
3. **First use.** Component: the store is not created until `useXxxStore()` is called inside `<script setup>` or `setup()` ✅[^pn-core]. Behind the scenes `useStore()` injects the `pinia` instance given to the app; where it cannot be injected, you pass it yourself ✅[^pn-outside]. The store is an object wrapped with `reactive`: getters need no `.value`, but the store cannot be destructured ✅[^pn-core]. `storeToRefs()` creates refs for every reactive property, including refs added by plugins, and skips actions and non-reactive properties; actions can be destructured straight from the store ✅[^pn-core].
4. **State.** In an option store, `state` is a function that returns the initial state, which lets Pinia work on both server and client ✅[^pn-state]. You must declare every state property in `state`, even if its initial value is `undefined`, and a property not defined there cannot be added later (`store.secondCount = 2` does not work) ✅[^pn-state]. State is read and written directly on the store, `v-model="store.count"` included ✅[^pn-state]. `$patch()` takes a partial state object, or a function for changes such as `push` on an array, and groups the changes into one devtools entry; direct changes and `$patch()` are both tracked and can be time-travelled ✅[^pn-state]. Assigning `store.$state = { count: 24 }` does not replace the state: it calls `$patch()` ✅[^pn-state].
5. **Getters.** A getter is the store's computed value and receives the state as its first argument ✅[^pn-getters]. A getter that uses `this` must declare its return type in TS ✅[^pn-getters]. Getters take no parameters; a getter may instead return a function that takes arguments, and such a getter is no longer cached ✅[^pn-getters].
6. **Subscriptions.** `$subscribe()` triggers only once after a patch, unlike a plain `watch()`; its `mutation.type` is `'direct'`, `'patch object'` or `'patch function'`, with `mutation.storeId` and, for a patch object, `mutation.payload` ✅[^pn-state]. It is built on `watch()`, so `{ flush: 'sync' }` runs it right after each change ✅[^pn-state]. A subscription added in a component's `setup()` is removed when the component unmounts, unless `{ detached: true }` is passed ✅[^pn-state].
7. **Plugins.** A plugin is a function that optionally returns properties to add to every store; its optional `context` argument holds `pinia`, `app`, `store` and `options` ✅[^pn-plugins]. Plugins apply only to stores created after the plugin and after `pinia` is passed to the app ✅[^pn-plugins]. Plugin authors:
   - prefer returning properties, which devtools track; a property set directly on the store shows in devtools only if added to `store._customProperties` in development ✅[^pn-plugins];
   - add new state in two places, on the store and on `store.$state` (for devtools and SSR serialization), sharing one `ref()` ✅[^pn-plugins];
   - wrap external or non-reactive objects, such as the router, with `markRaw()` ✅[^pn-plugins];
   - type the plugin with `PiniaPluginContext`, new properties through `PiniaCustomProperties`, new state through `PiniaCustomStateProperties`, and new `defineStore()` options through `DefineStoreOptionsBase` ✅[^pn-plugins]; a setup store passes custom options as the third argument of `defineStore()` ✅[^pn-plugins].
8. **On a server (SSR).** vuejs.org recommends a new instance of the whole app, including the router and global stores, for each request ✅[^vue-ssr].
   - Server: stores work under SSR out of the box when `useStore()` is called at the top of `setup` functions, getters and actions; anywhere else, such as a router guard, pass the app's instance: `useMainStore(pinia)` ✅[^pn-ssr]. Pinia adds itself to the app as `$pinia`, usable in `serverPrefetch()`, and `onServerPrefetch()` needs nothing special ✅[^pn-ssr].
   - Server → HTML (crosses to the browser): after rendering, the root state is on `pinia.state.value`; depending on your SSR setup you should escape it for security, and the guide recommends `devalue`, the serializer Nuxt uses ✅[^pn-ssr]. Analogy: `devalue` packs the whiteboard into a sealed envelope that only `devalue.parse()` opens. Insert the exact string `devalue.stringify()` returns as the script body: it already escapes the characters unsafe in a script tag ✅[^pn-ssr].
   - Browser: restore the state into `pinia.state.value` (for example from `devalue.parse()`) before any `useStore()` call; the guide's client code does it before `app.use(pinia)` ✅[^pn-ssr].

## Worked example
The lab ran one option store on Pinia 4.1.0 and Vue 3.5.47 in Node.js ✅[^lab]:
```js
const useCounter = defineStore('counter', {
  state: () => ({ count: 0 }),
  getters: { double: (s) => s.count * 2 },
  actions: { inc() { this.count++ } },
})
const store = useCounter()
const { count, double, inc } = store   // plain destructure
const refs = storeToRefs(store)
inc(); store.inc()                     // two increments
```
| Read after the two increments | Value | Why |
|---|---|---|
| `count` (plain destructure) | `0` ✅[^lab] | Destructuring breaks reactivity: the variable keeps its first value ✅[^pn-core] |
| `refs.count.value` | `2` ✅[^lab] | `storeToRefs()` gives refs linked to the store ✅[^pn-core] |
| `refs.double.value` | `4` ✅[^lab] | `storeToRefs()` makes a ref for the getter too ✅[^pn-core] |
| `store.count` | `2` ✅[^lab] | The destructured `inc` is bound to the store, so it changed the store ✅[^pn-core] |
| `Object.keys(refs)` | `count,double` (no `inc`) ✅[^lab] | `storeToRefs()` skips actions ✅[^pn-core] |

A second probe on the same versions subscribed twice to a store, then ran `s.$patch({ n: 1 }); s.n = 2` in one tick: the default subscription saw only `"patch object"`, and the one with `{ flush: 'sync' }` saw `"patch object"` and `"direct"` ✅[^lab]. The guide describes this case: a direct mutation right after a `$patch()` in the same tick does not trigger a non-sync subscription on its own ✅[^pn-state].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `useStore()` called before `pinia` exists | Fails ✅[^pn-outside]. In the lab, Pinia 4.1.0 threw `[🍍]: "getActivePinia()" was called but there was no active Pinia. Are you trying to use a store before calling "app.use(pinia)"?` ✅[^lab] | `useStore()` injects the app's `pinia` ✅[^pn-outside] |
| `useStore()` at the top of a router module | Fails or works depending on the order of imports; call it inside `router.beforeEach()` instead ✅[^pn-outside] | The router starts navigating only after it is installed, and by then `pinia` is installed too ✅[^pn-outside] |
| `useStore()` outside `setup` under SSR | Pass the instance: `useStore(pinia)` ✅[^pn-ssr] | Otherwise Pinia could share global state between app instances ✅[^pn-outside] |
| Setup store that does not return a state property, or makes it readonly | Breaks SSR, devtools and other plugins; a store cannot have private state ✅[^pn-core] | Pinia only picks up returned properties as state ✅[^pn-core] |
| Setup store that returns `useRoute()` or an `inject()`ed value | Do not return them: they do not belong to the store ✅[^pn-core] | Components can reach them with `useRoute()` and `inject()` ✅[^pn-core] |
| `$reset()` on a setup store | Not built in; write and return your own `$reset()` ✅[^pn-state] | Only option stores rebuild state by calling `state()` ✅[^pn-state] |
| `$reset()` with plugin-added state | Plugin state is not reset unless the plugin overrides `$reset` ✅[^pn-plugins] | — |
| State changed inside a plugin, `$patch()` included | Triggers no subscription ✅[^pn-plugins] | It happens before the store is active ✅[^pn-plugins] |
| `{ flush: 'sync' }` on a busy store | The callback runs after every change instead of batching, which can cost performance when it does heavy work or the state changes often ✅[^pn-state] | — |
| Getter that returns a function | No longer cached: a plain function called on each use; it can cache part of its work itself ✅[^pn-getters]. In the lab, the getter's own body ran once for three calls of the function it returned ✅[^lab] | Getters are computed properties behind the scenes, so work done before the getter returns its function can be cached that way ✅[^pn-getters] |
| `devalue` output HTML-escaped again | `devalue.parse()` cannot read it back ✅[^pn-ssr] | Extra escaping changes the serialized text ✅[^pn-ssr] |
| State that survives `JSON.stringify()`/`JSON.parse()` | Those can be much faster than `devalue`; you should still protect against XSS ✅[^pn-ssr] | — |
| Composables inside a setup store under SSR | More complex ✅[^pn-core] | — |
| Does Pinia support Vue 2? | vuejs.org's state-management page says Pinia works with both Vue 2 and Vue 3 ✅[^vue-state]; that page is Rank 1 for Vue but Rank 3 for this claim about Pinia. Pinia's own introduction (Rank 1) says Vue 2 support was dropped in 2025, and Pinia 4.1.0's `vue` peer is `^3.5.11` ✅[^pn-intro][^pn-pkg] | Pinia's own pages govern: Pinia 4.1.0 needs Vue 3.5.11 or a later 3.x |

**⚖️ open conflict: is Pinia 4 "ESM only"?** Pinia 4.0.0's release notes name "ESM only" (ESM = ECMAScript modules, `import`/`export`) as one of its breaking changes ✅[^pn-v4]. Pinia 4.1.0's `package.json` declares `"type": "module"` and one code entry, `".": "./dist/pinia.js"`, yet its `unpkg` and `jsdelivr` fields still point at `dist/pinia.iife.js` (an IIFE build, for a plain `<script>` tag) ✅[^pn-pkg]. Both are Rank 1, and no saved page says whether that IIFE build falls outside "ESM only".

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Option store | Easier to work with ✅[^pn-core] | Less flexible than a setup store ✅[^pn-core] |
| Setup store | More flexible: watchers inside the store and any composable ✅[^pn-core] | Must return all state; composables get more complex under SSR; no built-in `$reset()` ✅[^pn-core][^pn-state] |
| Exported `reactive()` object | No library; works for SPAs ✅[^pn-intro] and suffices in simple scenarios ✅[^vue-state] | Exposes a server-rendered app to security vulnerabilities ✅[^pn-intro]; lacks team conventions, devtools integration, HMR and SSR support ✅[^vue-state]; keep its state-changing logic in methods on the store ✅[^vue-state] |
| Pinia | Testing utilities, plugins, TS support, SSR support, devtools timeline and time travel ✅[^pn-intro]; no mutations and no namespaced modules, unlike Vuex 4 and earlier ✅[^pn-intro] | Pinia 4 needs `@vue/devtools-api` installed alongside it ✅[^pn-v4] |
| Vuex | Still works ✅[^vue-state] | In maintenance mode with no new features; Pinia is recommended for new applications ✅[^vue-state] |

## Takeaways
- Read store state in components through `storeToRefs()` or `store.x`, never by plain destructuring. [rule-candidate]
- Declare every state property in `state()` (option store) or return it (setup store), even when its first value is `undefined`. [rule-candidate]
- Call `useXxxStore()` inside functions that run after `app.use(pinia)`; under SSR pass `pinia` everywhere outside `setup`. [rule-candidate]
- On a server, create the `pinia` instance per request, serialize `pinia.state.value` with `devalue`, insert its output unchanged, and restore it before any `useStore()` on the client. [rule-candidate]
- Use `{ flush: 'sync' }` only when every single mutation must be seen.

## Verification status
- Verified: 102 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, pinia 4.1.0 with `@vue/devtools-api` 8.2.1; probe `src/pinia.mjs`, output `research/vue/lab-2026-12-16/out/pinia.txt`: `plain destructure count = 0 | storeToRefs count = 2 | double = 4 | store.count = 2`, `storeToRefs keys: count,double`; probe `src/pinia-more.mjs`, checks 1–3, output `research/vue/lab-2026-12-16/out/pinia-more.txt`: the no-active-Pinia error, `$subscribe` default vs `sync` flush after `$patch` plus a direct mutation, and a getter returning a function). [^lab]
- `vue/router-and-state/router-and-state-deep-dive.md` — the judged deep dive this doc was distilled from (local artifact).
- [Introduction | Pinia](https://pinia.vuejs.org/introduction.html) — Pinia team, living (read 2026-12-16). Rank 1. Backs: what Pinia is, `reactive({})` vs SSR, its features, Vue 2 dropped in 2025, differences from Vuex. [^pn-intro]
- [Defining a Store | Pinia](https://pinia.vuejs.org/core-concepts/) — Pinia team, living. Rank 1. Backs: `defineStore()`, ids, option and setup stores, returning all state, store creation, `reactive` wrap, `storeToRefs()`, store files, syntax choice. [^pn-core]
- [State | Pinia](https://pinia.vuejs.org/core-concepts/state.html) — Pinia team, living. Rank 1. Backs: `state()`, declaring properties, `$reset()`, `$patch()`, `$state`, `$subscribe()`, flush timing, detached subscriptions. [^pn-state]
- [Getters | Pinia](https://pinia.vuejs.org/core-concepts/getters.html) — Pinia team, living. Rank 1. Backs: getters as computed values, `this` and return types, getters returning functions. [^pn-getters]
- [Plugins | Pinia](https://pinia.vuejs.org/core-concepts/plugins.html) — Pinia team, living. Rank 1. Backs: plugin shape and context, when plugins apply, adding properties and state, `$reset()`, `markRaw()`, custom options, typing. [^pn-plugins]
- [Using a store outside of a component | Pinia](https://pinia.vuejs.org/core-concepts/outside-component-usage.html) — Pinia team, living. Rank 1. Backs: `useStore()` injection, calls before `pinia` exists, use in router guards, SSR. [^pn-outside]
- [Server Side Rendering (SSR) | Pinia](https://pinia.vuejs.org/ssr/) — Pinia team, living. Rank 1. Backs: `useStore()` placement, `useStore(pinia)`, `$pinia`, serialization with `devalue`, escaping, client hydration. [^pn-ssr]
- [Release v4.0.0 · vuejs/pinia](https://github.com/vuejs/pinia/releases/tag/v4.0.0) — Pinia team, v4.0.0 release notes. Rank 1. Backs: `@vue/devtools-api` must be installed alongside Pinia 4, "ESM only". [^pn-v4]
- [pinia package.json at tag v4.1.0](https://github.com/vuejs/pinia/blob/v4.1.0/packages/pinia/package.json) — Pinia team, v4.1.0. Rank 1. Backs: peer dependencies and which are optional, `"type": "module"`, `exports`, the `unpkg` and `jsdelivr` fields. [^pn-pkg]
- [State Management | Vue.js](https://vuejs.org/guide/scaling-up/state-management.html) — Vue team, living. Rank 1. Backs: prop drilling and the global singleton, methods on a hand-rolled store, what large apps need, Vuex status; Rank 3 for its claim about Pinia's Vue 2 support (Edge cases). [^vue-state]
- [Server-Side Rendering (SSR) | Vue.js](https://vuejs.org/guide/scaling-up/ssr.html) — Vue team, living. Rank 1. Backs: cross-request state pollution, a new app and stores per request. [^vue-ssr]

## Related
- `vue/router-and-state/navigation-guards.md` — where stores are often read during a navigation.
- `vue/router-and-state/vue-router.md` — the router that plugins wrap with `markRaw()`.
- `vue/router-and-state/router-and-state-deep-dive.md` — the whole router and state story.
- `vue/lab-setup.md` — how the Pinia probes were run.
- `vue/components/composables.md` — reusable stateful logic that is not shared between components.
- `vue/reactivity/` — `reactive()`, refs, `computed()` and `watch()`, which stores are built on (sibling subtopic).
- `vue/ssr/` — rendering and hydrating the app on the server (sibling subtopic).
- `javascript/best-practices/strings-and-collections.md` — the cost of reading `reactive()` proxies in loops, and `toRaw()` (`JE-S6`).
- `security/jwt-storage-and-revocation-deep-dive.md` — where an auth token lives; a store or a route guard only steers the browser.
