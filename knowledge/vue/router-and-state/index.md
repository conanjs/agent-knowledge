---
schema: topic-index/v1
kind: subtopic
topic: vue/router-and-state
last-updated: 2026-12-16
---

# Vue routing and state

How a Vue 3.5 app maps URLs to components with Vue Router 5 (routes, params, nested routes, history modes, lazy routes, file-based and typed routes), what runs during a navigation (every guard, its order and its return values), and how Pinia 4 shares state across components (option and setup stores, `storeToRefs`, `$patch`, `$subscribe`, plugins, state on the server), with lab runs of the guard order and the store pitfalls of 2026-12-16. Not covered here: reactivity internals (`vue/reactivity/`), SSR and hydration in general (`vue/ssr/`), TypeScript setup (`vue/typescript/`), the full upgrade notes (`vue/versions-and-migration.md`), named views, scroll behaviour, `RouterLink` active classes, data loaders and store testing.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [vue-router.md](vue-router.md) | concept | Routes, params, nested routes, the three history modes and the server fallback, lazy routes, file-based routing and typed routes (core since Router 5.0.0), `definePage()` limits | verified |
| [navigation-guards.md](navigation-guards.md) | reference | The 12-step resolution flow with the lab's observed order, every guard and hook, return values, `next` deprecation and the "declared but not called" failure | verified |
| [pinia-stores.md](pinia-stores.md) | concept | Option and setup stores, `storeToRefs`, state, getters, `$patch`/`$subscribe` flush, plugins, SSR serialization with `devalue`, plain `reactive()` vs Pinia | verified |
| [router-and-state-deep-dive.md](router-and-state-deep-dive.md) | deep-dive | The judged narrative behind the three docs above: mental model, the navigation flow, file-based routing, Pinia stores and SSR, 13 misconceptions and the open "ESM only" conflict; synthesized into them | verified |

## References
- [Getting Started | Vue Router](https://router.vuejs.org/guide/) — Vue Router team, living. Backs: subtopic scope (the router guide's first page).
- [Introduction | Pinia](https://pinia.vuejs.org/introduction.html) — Pinia team, living. Backs: subtopic scope (Pinia's first page).

## Related
- `vue/lab-setup.md` — the lab behind the `[^lab]` claims.
- `vue/components/` — lifecycle hooks and composables that routes and stores interact with.
- `vue/reactivity/` — refs, `reactive()` and watchers that stores are built on.
- `vue/ssr/` — rendering on the server, where the router and stores are created per request.
