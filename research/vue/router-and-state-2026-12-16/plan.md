# Plan: Vue Router 5 and Pinia 4 (run 6 of the Vue topic)

Status: **approved 2026-12-16** (caller's `APPROVED: yes`, within research-plan §5 run 6; `ground-truth` CAP raised to 6 by the caller) · Written 2026-12-16 · Parent plan: `research/vue/research-plan.md` §5, run 6 (wave 2).

## Question

How do Vue Router 5 (`vue-router` 5.7.1) and Pinia 4 (`pinia` 4.1.0) work, on Vue 3.5.47, at the depth an app needs: routes, dynamic matching, nested routes, history modes, the full navigation resolution flow and its guards, lazy-loaded routes, file-based routing (merged into core in 5.0.0) and typed routes; Pinia stores (option and setup stores), state, getters and actions, `storeToRefs`, plugins, state on the server (SSR) and its hand-over to the client; and when plain reactive state (vuejs.org's state-management guide) is enough without a store.

## Sub-questions per profile

| Profile | Sub-question | Must find |
|---|---|---|
| `taxonomy` | What are the official names of the parts of Vue Router 5 and Pinia 4, and what is each one not? | Router: router instance, route record, route location (normalized / resolved), `RouterView`, `RouterLink`, history (`createWebHistory`, `createWebHashHistory`, `createMemoryHistory`), params, named routes, nested routes, navigation guard, navigation failure, route meta, route map / typed routes, file-based routing. Pinia: store, store id, option store, setup store, state, getters, actions, `storeToRefs`, plugin, `$patch` / `$reset` / `$subscribe`, `$onAction`. Vue: "store" as the state-management guide defines it, and its plain `reactive()` store. Each term with the page that defines it, and the near-synonyms it must not be confused with (route vs route record vs route location; getter vs computed; `$reset` in option vs setup stores). |
| `ground-truth` | What exactly do the router and Pinia do, with each rule's modal verb? | The full navigation resolution flow step by step (global `beforeEach`, `beforeRouteUpdate`, `beforeEnter`, async route components, `beforeRouteEnter`, `beforeResolve`, `afterEach`, DOM update, `next` callbacks) and what a guard may return (`false`, a route location, `undefined`/`true`, throw); lazy loading (`() => import()`, what must not be async, chunk grouping); history modes and the server setting each needs; file-based routing in v5 (how a file maps to a route, the build plugin, `definePage`, the generated typed route map); Pinia SSR (state per request, `pinia.state.value` serialization and hydration, calling `useStore()` with the `pinia` instance outside `setup`). Versions: 5.7.1 / 4.1.0; say when a page does not name its version. |
| `practitioner` | What do working setups and upgrades look like, with real code and results? | Examples from the official guides and release notes: a router with a dynamic and a nested route, an auth guard, a lazy-loaded route, a file-based `src/pages/` tree and the routes it yields; an option store and the same store as a setup store, `$patch` with an object and a function, a plugin that adds a property; the 4 → 5 router migration steps (what moved from `unplugin-vue-router` into `vue-router`, import paths) and the Pinia 4.0.0 changes (ESM only, `@vue/devtools-api` 8 peer, peers `vue ^3.5.11`, `typescript >=5.6.0`). |
| `pitfall` | What do users get wrong with routing and stores, and what breaks? | The guide's warnings and caveats: the same component reused when only params change (hooks do not rerun; watch params or use `beforeRouteUpdate`); HTML5 history without a server fallback (404 on reload); a guard that never resolves or redirects in a loop; `next` called more than once; using an async component in place of a lazy route; destructuring a store (lost reactivity, fix `storeToRefs`); `$reset` missing on setup stores; `useStore()` outside `setup` / before `app.use(pinia)` and cross-request state on the server; serializing state into the page without escaping (XSS); choosing a store when a composable with `reactive()` would do, and the reverse (SSR, devtools). Each with what breaks and the fix, from a Rank 1–4 source. |

## Out of scope, and docs that already cover part of it

Out of scope (covered by sibling runs of the Vue topic, linked from `## Related` once they land, never repeated here):
- How `ref`, `reactive` and `computed` work inside (run 1, `knowledge/vue/reactivity/`). This doc uses them, and only says what Pinia does with them.
- SSR mechanics: `createSSRApp`, hydration, the general cross-request state pollution rule (run 5, `knowledge/vue/ssr/`). This doc covers only what the router and Pinia add for SSR.
- TypeScript setup and `vue-tsc` (run 4, `knowledge/vue/typescript/`). This doc covers only typed routes and typed stores.
- Version history and the full Router 4 → 5 and Pinia 3 → 4 upgrade notes (run 7, `knowledge/vue/versions-and-migration.md`). This doc keeps one short paragraph on what changed, with the release notes as source.
- Nuxt's own routing and `useState` (run 5's Nuxt overview); Vuex beyond the one line saying Pinia replaces it; testing stores and routes (`@pinia/testing`), beyond a pointer.

Already in `knowledge/` (linked, not repeated):
- `knowledge/javascript/modules/es-modules.md` — dynamic `import()`, the base of lazy-loaded routes.
- `knowledge/javascript/best-practices/browser-loading-and-delivery.md` — code splitting with `import()` (`JB-L6`).
- `knowledge/javascript/best-practices/strings-and-collections.md` — the cost of reading `reactive()` proxies in loops, `toRaw()` (`JE-S6`).
- `knowledge/security/jwt-storage-and-revocation-deep-dive.md` — where an auth token lives; a client-side route guard is navigation, not access control.
- `knowledge/vue/` does not exist yet: the topic folder is created by the topic plan (research-plan §3); `vite` is linked by path (`knowledge/vite/`, sibling session) only if it exists when the doc is written.

## Settings

- `topic: vue/router-and-state` (new folder, per research-plan §3; the doc goes to `knowledge/vue/router-and-state/router-and-state-deep-dive.md` after V's review).
- `applies-to`: `vue-router` 5.7.1, `pinia` 4.1.0, `vue` 3.5.47.
- `MODE: full-verified` · `CAP: 6` for `ground-truth`, `CAP: 4` for the other profiles (18 source slots in all).
- Seeds per profile (V's seeds, plus three from research-plan §5 run 6 or the same sites, marked *added*; workers confirm and rank each URL; Rank 1 by `_system.md` §4.1 rule 2 for the project's own sites):

| Profile | Seeds |
|---|---|
| `taxonomy` | https://router.vuejs.org/guide/ · https://pinia.vuejs.org/introduction.html · https://pinia.vuejs.org/core-concepts/ · https://vuejs.org/guide/scaling-up/state-management.html |
| `ground-truth` | https://router.vuejs.org/guide/advanced/navigation-guards.html · https://router.vuejs.org/guide/advanced/lazy-loading.html · https://router.vuejs.org/file-based-routing/ · https://pinia.vuejs.org/ssr/ · https://router.vuejs.org/guide/essentials/nested-routes.html · https://pinia.vuejs.org/core-concepts/plugins.html |
| `practitioner` | https://router.vuejs.org/guide/migration/v4-to-v5.html · https://github.com/vuejs/router/releases/tag/v5.0.0 · https://github.com/vuejs/pinia/releases/tag/v4.0.0 · https://pinia.vuejs.org/core-concepts/state.html |
| `pitfall` | *added:* https://router.vuejs.org/guide/essentials/dynamic-matching.html · *added:* https://router.vuejs.org/guide/essentials/history-mode.html · *added:* https://vuejs.org/guide/scaling-up/routing.html · any of the above (a page another worker saved is still one source) |

- Coverage: `ground-truth` at CAP 6 adds nested routes and Pinia plugins. Typed routes (unless the file-based-routing page covers them), getters and actions still have no seed of their own; what stays thin is listed under "what the doc does not cover" in the report.

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| 4 workers | 3 × ~135k (cap 4) + ~200k (cap 6) | ~610k |
| Judge, one round | ~80 claims × ~2.6k | ~210k |
| Judge, up to 2 patch rounds | 0–2 × ~210k | 0–420k |
| Orchestrator | reading passages, writing, checks | ~250k |
| **Total** | | **~1.07M (up to ~1.5M with 2 patch rounds)** |
