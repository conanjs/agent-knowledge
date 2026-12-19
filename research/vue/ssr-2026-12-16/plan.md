# Plan: Vue server-side rendering and hydration, with a Nuxt overview

Run: `research/vue/ssr-2026-12-16` · Written 2026-12-16 · Run 5 of `research/vue/research-plan.md` (section 5, wave 2) · Status: **awaiting V's approval**

## Question

How do server-side rendering (SSR) and hydration work in Vue 3.5 (stable 3.5.47; 3.6.0-rc.19 only where it changes behaviour): `createSSRApp`, `renderToString` and the streaming renderers, the client hydration walk, hydration mismatches and how to fix them (`data-allow-mismatch`, `useId`), lazy hydration strategies for async components (added in 3.5), cross-request state pollution, the SSR-only lifecycle (`onServerPrefetch`), custom directives in SSR; and, in one overview section, what Nuxt 4.7.1 adds on top (file routing, `useFetch` / `useAsyncData`, rendering modes: universal, client-only, hybrid route rules; the Nitro server)?

Source code claims cite `github.com/vuejs/core` at tag `v3.5.47` (mainly `packages/runtime-core/src/hydration.ts`, `hydrationStrategies.ts`, `packages/server-renderer/src/`).

## Sub-questions, one per profile

| Profile | Sub-question | Must find |
|---|---|---|
| `taxonomy` | What are Vue's own names for the parts of SSR, and what is each not? | Official terms and their boundaries: SSR vs. static site generation (SSG, pre-rendering) vs. client-side rendering (CSR); "universal" / "isomorphic" code; hydration vs. re-render; hydration mismatch; SSR context; `createSSRApp` vs. `createApp`; renderer entry points (`renderToString`, `renderToNodeStream`, `pipeToNodeWritable`, `renderToWebStream`, `pipeToWebWritable`, `renderToSimpleStream`); lazy hydration strategy names (`hydrateOnIdle`, `hydrateOnVisible`, `hydrateOnMediaQuery`, `hydrateOnInteraction`); Nuxt's terms (universal rendering, client-side rendering, hybrid rendering, route rules, Nitro, payload). Each term with a Rank 1 page. |
| `ground-truth` | What exactly happens, step by step, and what rules must a user follow? | From vuejs.org (`/guide/scaling-up/ssr.html`, `/api/ssr.html`, `/guide/components/async.html#lazy-hydration`, `/api/composition-api-helpers.html#useid`) and the source at `v3.5.47`: what `renderToString` returns and when its promise settles; which lifecycle hooks run on the server (only `setup`/`beforeCreate`/`created` and `onServerPrefetch`) and why; what the hydration walk compares and what it does on a mismatch (warning text, dev vs. production, how it recovers); `data-allow-mismatch` values (`text`, `children`, `class`, `style`, `attribute`) and scope; what `useId` guarantees and its condition (same component tree on both sides, `app.config.idPrefix`); the lazy hydration strategy signatures and options, and writing a custom strategy; `getSSRProps` for custom directives; the SSR context and Teleport output; the `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__` flag. Every rule with the source's modal verb. Nuxt: what `useFetch` and `useAsyncData` do on server and client (key, payload transfer, no double fetch), `routeRules` options, what Nitro is. |
| `practitioner` | What does a working setup look like, with real input and output? | The official guide's minimal Node.js SSR example (server code, the HTML string it prints, the client entry that hydrates), the app-factory pattern per request, a streaming example, a `data-allow-mismatch` and `useId` example, `defineAsyncComponent` with `hydrate: hydrateOnVisible()`; from the Vue 3.5 announcement (blog.vuejs.org/posts/vue-3-5) and the maintainers: why lazy hydration and `useId` were added. Nuxt: a page under `app/pages/` and the route it makes, a `useFetch` call and what reaches the client, a `routeRules` block mixing pre-rendered, SWR (stale-while-revalidate) and client-only routes. |
| `pitfall` | What goes wrong, why, and what to do instead? | Cross-request state pollution (module-level state shared by all requests, a singleton store or router) and its fix; hydration mismatch causes listed in the guide (invalid HTML nesting the browser rewrites, random values, time zones, browser-only APIs during render) and their fixes; accessing `window` / `document` in `setup`; side effects in `setup` that never clean up on the server (timers); custom directives without `getSSRProps`; misconceptions such as "SSR makes every page faster", "`v-if` on `typeof window` fixes a mismatch", "`data-allow-mismatch` fixes the mismatch" (it only silences the warning); Nuxt: calling `$fetch` directly in setup (fetches twice), `useFetch` key collisions, using composables outside a Nuxt context. Each with the harm the source states, and issues with the version that fixed them where they exist. |

## Out of scope, and what the knowledge base already covers

Out of scope:
- A full Nuxt topic: modules, layers, Nitro deployment presets, Nuxt UI, `nuxt.config` beyond `routeRules` (research-plan section 1).
- Vue Router and Pinia SSR specifics (router on the server, Pinia state serialization): run 6, `vue/router-and-state/`.
- Vite's SSR build and dev-server middleware (`ssrLoadModule`, `ssr.noExternal`): owned by `knowledge/vite/` (sibling session); this doc links by path only.
- Async components in general (`defineAsyncComponent` loader, loading/error components) and `Suspense`: run 2, `vue/components/`; this doc covers only their `hydrate` option and SSR behaviour.
- The 3.5 change list as a whole: run 7, `versions-and-migration.md`.
- Vue 2 SSR (`vue-server-renderer`), other meta-frameworks (Quasar, Vike), VitePress beyond a pointer as an SSG example.
- React hydration: already in the knowledge base (below).

Already in `knowledge/`, linked from `## Related` rather than repeated:
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` — defines hydration (React `hydrateRoot`) and its performance problem classes.
- `knowledge/javascript/best-practices/browser-component-frameworks.md` — component-framework practices, with React hydration notes.
- `knowledge/nestjs/concurrency/concurrency-model.md` and `knowledge/nestjs/concurrency/request-context-and-async-local-storage.md` — why a shared singleton in one Node.js process leaks state between requests (the same root cause as cross-request state pollution).
- `knowledge/javascript/modules/es-modules.md` — a module is evaluated once per process, which is why module-level state is shared.
- `knowledge/javascript/async/event-loop-and-async-await.md` — the event loop behind interleaved requests.
- Sibling Vue docs (not in `knowledge/` yet; linked by their planned paths once promoted): `knowledge/vue/components/` (async components, `Suspense`, lifecycle), `knowledge/vue/rendering/` (virtual DOM and patching, which hydration reuses), `knowledge/vue/router-and-state/`, `knowledge/vue/versions-and-migration.md`, `knowledge/vite/`.

## Settings

| Setting | Value |
|---|---|
| `topic:` | `vue/ssr` (the folder `knowledge/vue/ssr/` does not exist yet: it is created by the approved Vue topic plan, `research/vue/research-plan.md` section 3) |
| `MODE` | `full-verified` |
| `CAP` | 4 sources per profile |
| Doc | `RUN/doc.md`, `schema: deep-dive/v1`, at most 80 ✅ claims; Nuxt kept to one sub-section of each core section plus its pitfalls, about 15 claims |
| Probes | `node24` probes cannot import `vue` (no network in the harness), so behaviour claims rest on the docs and the source at `v3.5.47`; a hydration-mismatch warning run is a candidate for the topic lab (`research/vue/lab-2026-12-16/`, research-plan section 6), not this run |

### Seeds per profile

Every profile may use any seed (V's instruction); each worker confirms the URL and ranks it.

| Profile | Seeds it starts from |
|---|---|
| `taxonomy` | https://vuejs.org/guide/scaling-up/ssr.html, https://vuejs.org/api/ssr.html, https://nuxt.com/docs/4.x/guide/concepts/rendering, https://nuxt.com/docs/4.x/getting-started/introduction |
| `ground-truth` | https://vuejs.org/api/ssr.html, https://vuejs.org/guide/components/async.html, https://vuejs.org/api/composition-api-helpers.html, https://nuxt.com/docs/4.x/getting-started/data-fetching; candidate: github.com/vuejs/core at `v3.5.47` (`packages/runtime-core/src/hydration.ts`, `hydrationStrategies.ts`) |
| `practitioner` | https://vuejs.org/guide/scaling-up/ssr.html, https://nuxt.com/docs/4.x/getting-started/data-fetching, https://nuxt.com/docs/4.x/guide/concepts/rendering; candidate: https://blog.vuejs.org/posts/vue-3-5 |
| `pitfall` | https://vuejs.org/guide/scaling-up/ssr.html, https://vuejs.org/api/ssr.html, https://vuejs.org/guide/components/async.html, https://nuxt.com/docs/4.x/getting-started/data-fetching |

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| 4 workers | 4 × ~135k (measured, cap 4) | ~540k |
| Judge, one round | ~80 claims × ~2,600 | ~210k |
| Judge, worst case (2 patch rounds) | 3 × ~210k | ~630k |
| Orchestrator (reading passages, writing, checks) | from earlier runs | ~250k |
| **Total** | expected (1 judge round) / worst case (3 rounds) | **~1.0M / ~1.4M** |
