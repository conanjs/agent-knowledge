---
schema: topic-index/v1
kind: subtopic
topic: vue/reactivity
last-updated: 2026-12-16
---

# Vue reactivity

How Vue 3.5's reactivity system works and how to use it: `ref()` and `reactive()` proxies with their traps, dependency records and ref-unwrapping rules; shallow, read-only and raw opt-outs; `computed` caching by version numbers; `watch` and `watchEffect` with their sources, `deep`, `once`, `immediate` and cleanups; the scheduler queue, `flush` timings, `nextTick()` and effect scopes; and what the Vue 3.6 release candidate changes underneath (a port of alien-signals). Behaviours the official pages leave open were run in the Vue lab of 2026-12-16 on 3.5.47 and 3.6.0-rc.19. Not covered here: components and their lifecycle (`vue/components/`), rendering and Vapor mode, TypeScript typing (`vue/typescript/`), server-side rendering (`vue/ssr/`), Pinia's `storeToRefs` (`vue/router-and-state/`), and the API reference's "Reactivity: Utilities" page.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [refs-and-reactive-proxies.md](refs-and-reactive-proxies.md) | concept | `ref` vs `reactive`, the 3.5.47 trap conditions, `Dep`/`Link` storage, identity, unwrapping rules, shallow, readonly, `markRaw`, `toRaw`, `triggerRef` and its open conflict, with lab results | verified |
| [computed-and-watchers.md](computed-and-watchers.md) | concept | Lazy, version-checked `computed` and writable computeds; `watch` sources, `deep` unset vs `false`, `once`, `immediate`, `onWatcherCleanup`, `watchEffect`, stopping watchers | verified |
| [effect-scheduling-and-nexttick.md](effect-scheduling-and-nexttick.md) | concept | Batching, the scheduler queue, `flush` pre/post/sync, `nextTick()`, the recursion guard, effect scopes, and the alien-signals core of 3.6.0-rc.19 | verified |
| [reactivity-api-reference.md](reactivity-api-reference.md) | reference | Every Core and Advanced reactivity function with its signature, the `watch` options and defaults, `WatchHandle`, what each watch source fires on | verified |
| [reactivity-deep-dive.md](reactivity-deep-dive.md) | deep-dive | The judged narrative behind the four docs above: mental model, mechanism from the 3.5.47 and 3.6.0-rc.19 source, worked examples, reference tables and 24 misconceptions; synthesized into them | verified |

## References
- [Reactivity Fundamentals](https://vuejs.org/guide/essentials/reactivity-fundamentals.html) — Vue.js team, living. Backs: subtopic scope (the guide's first reactivity page).

## Related
- `vue/lab-setup.md` — the lab behind the `[^lab]` claims.
- `vue/components/` — components, composables and lifecycle hooks that use these APIs.
- `vue/versions-and-migration.md` — the Vue 3.6 release candidate as a whole.
- `javascript/async/` — microtasks, the mechanism behind the flush and `nextTick()`.
