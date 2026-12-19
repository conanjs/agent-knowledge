---
schema: topic-index/v1
kind: subtopic
topic: vue/ssr
last-updated: 2026-12-16
---

# Vue server-side rendering

How Vue 3.5 renders components to HTML on the server and hydrates them in the browser: `createSSRApp`, `renderToString` and the streaming renderers, the SSR context and Teleports, `onServerPrefetch`, `getSSRProps`, cross-request state pollution, lazy hydration strategies, what Vue 3.5.47 does with each kind of hydration mismatch (with lab results from development and production builds), `useId` and `data-allow-mismatch`, and one overview of what Nuxt 4 adds. Not covered: Vite's SSR build (`vite/`), Vue Router and Pinia on the server, Nuxt modules and deployment presets, Vapor mode under SSR.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [ssr-and-hydration.md](ssr-and-hydration.md) | concept | Server render (no reactivity, `setup` only, `onServerPrefetch`), renderers and SSR context, Teleports, `getSSRProps`, the hydration step, per-request app instances, the four lazy hydration strategies from the v3.5.47 source | verified |
| [hydration-mismatches.md](hydration-mismatches.md) | how-to | Read each mismatch warning, what Vue 3.5.47 repairs and what it leaves (bound attributes patched, `class` kept, lab-checked in both builds), common causes, `useId`, client-only rendering, `data-allow-mismatch`, Troubleshooting | verified |
| [nuxt-overview.md](nuxt-overview.md) | concept | What Nuxt 4 adds: file routing, `useFetch`/`useAsyncData` and the payload, keys, rendering modes and route rules, Nitro; pitfalls such as double fetches and wrapper keys | verified |
| [ssr-deep-dive.md](ssr-deep-dive.md) | deep-dive | The judged narrative behind the three docs above: mental model, the hydration walk in `hydration.ts`, worked examples, reference tables and 19 pitfalls with two open conflicts; synthesized into them | verified |

## References
- [Server-Side Rendering (SSR) guide](https://vuejs.org/guide/scaling-up/ssr.html) — Vue team, living. Backs: subtopic scope.

## Related
- `vue/components/` — async components, `Teleport` and `Suspense`.
- `vue/lab-setup.md` — the lab behind the `[^lab]` claims.
- `vite/` — Vite's SSR build.
