---
schema: topic-index/v1
kind: topic
topic: vue
last-updated: 2026-12-16
---

# Vue

Vue 3.5 (stable line 3.5.47 on 2026-12-16), written from the official documentation, the framework's source at tag v3.5.47 and its release notes, with behaviours run in a lab (Node.js 24.22.1, jsdom): reactivity, components and the Composition API, the template compiler and rendering, TypeScript, server-side rendering and hydration, Vue Router 5 and Pinia 4, and what Vue 3.6 (a release candidate, 3.6.0-rc.19, with Vapor mode) changes. Not covered: the JavaScript language and runtime (see `javascript/` and `js-runtime/`), the build tool (see `vite/`), UI component libraries, and Nuxt beyond one overview.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | The reading order in six stages, and every entry of the official guide's sidebar mapped to the doc here that covers it, or marked not yet covered | verified |
| [best-practices.md](best-practices.md) | reference | 44 practices (VB-1 to VB-44) for reactivity, components, rendering and performance, TypeScript, SSR and Nuxt, Vue Router and Pinia, each with an official source and, where one ran, a lab result | verified |
| [versions-and-migration.md](versions-and-migration.md) | reference | Release lines on 2026-12-16 (vue 3.5.47 and 3.6.0-rc.19, vue-router 5.7.1, pinia 4.1.0, nuxt 4.7.1), Vue's release policy and Vue 2's end of life, every 3.5 change with what to do, the 3.6 release candidate and Vapor Mode, Router 4 → 5, Pinia 3 → 4, Nuxt 3 → 4 | verified |
| [versions-deep-dive.md](versions-deep-dive.md) | deep-dive | Release policy, Vue 2 end of life, 3.5 features with code, the 3.6 release candidate (Vapor Mode, the rc.2 delegation change), Router 5, Pinia 4, Nuxt 4, with two open conflicts on Nuxt; synthesized into versions-and-migration.md | verified |
| [lab-setup.md](lab-setup.md) | how-to | Run Vue 3.5.47 and 3.6.0-rc.19 probes in Node.js 24 with jsdom; the list of probes behind every doc | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [reactivity/](reactivity/index.md) | `ref` and `reactive` proxies, `computed` and watchers, effect scheduling and `nextTick`, the reactivity API reference, and what changes with 3.6's reactivity rewrite |
| [components/](components/index.md) | `<script setup>` and the Composition API, props, emits and `v-model`, attrs, slots, provide/inject, lifecycle, composables, async components, `KeepAlive`, `Teleport`, `Suspense`, `Transition` |
| [rendering/](rendering/index.md) | The template compiler (patch flags, blocks, cached static nodes), the virtual DOM and keyed patching, Vapor Mode in the 3.6 release candidate, and performance |
| [typescript/](typescript/index.md) | Typing props, emits, slots, refs and provide/inject, type-based props resolution, augmenting global types, and type-checking with `vue-tsc` |
| [ssr/](ssr/index.md) | Server-side rendering and hydration, hydration mismatches and how to fix or silence them, lazy hydration, and one overview of Nuxt 4 |
| [router-and-state/](router-and-state/index.md) | Vue Router 5 (routes, history modes, lazy loading, file-based routing), navigation guards and their order, and Pinia 4 stores including SSR |

## References
- [Vue.js guide](https://vuejs.org/guide/introduction.html) — Vue team, living. Backs: topic scope.
- [vuejs/core releases](https://github.com/vuejs/core/releases) — Vue team, living. Backs: the versions named above (3.5.47 of 2026-12-03 is the latest stable; 3.6.0-rc.19 of 2026-12-11 a pre-release).

## Related
- `javascript/` — the language Vue apps are written in, including `Proxy` and the event loop.
- `js-runtime/` — the engine and runtime underneath.
- `vite/` — the build tool of the official Vue project scaffold.
