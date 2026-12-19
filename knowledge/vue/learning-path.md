---
schema: knowledge-doc/v1
type: reference
topic: vue
status: verified
applies-to: ["Vue 3.5.47", "vuejs.org guide sidebar at vuejs/docs commit f66b582 (2026-11-16), the latest commit on 2026-12-16: 51 entries in 9 sections"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, learning-path, map, documentation, coverage]
ranked-sources: true
---

# Vue learning path and map of the official guide

## Summary
**TL;DR:** A reading order for Vue 3.5 in six stages, and a map of the 51 entries of the official guide's sidebar, in its 9 sections, to the docs in this knowledge base that explain or test the same ground ✅[^nav]. Where no doc exists here yet, the map says so; read the official page.
**Use this when:** you start learning Vue, look for the doc that covers a guide page, or check what this knowledge base has not covered yet.
**Not this doc:** versions and upgrade notes → `vue/versions-and-migration.md`; running the examples → `vue/lab-setup.md`; the numbered practices → `vue/best-practices.md`.

## Scope
The guide's sidebar is defined in the `/guide/` block of `.vitepress/config.ts` in the vuejs/docs repository ✅[^nav]. At commit f66b582 (2026-11-16, still the repository's latest commit when read on 2026-12-16) it holds 51 entries that open a guide page, in 9 sections: Getting Started, Essentials, Components In-Depth, Reusability, Built-in Components, Scaling Up, Best Practices, TypeScript, Extra Topics ✅[^nav]. Two more entries, "Building a Library for Vue" and "Vue for React Devs", are commented out in that file and are not counted ✅[^nav]. The API reference (`/api/`), the Vue Router, Pinia and Nuxt sites are outside this map; their docs here are listed in stage 5. "Covered" means a doc here explains the topic with its own sources, and lab runs where the docs left a behaviour open; it does not replace the official page's examples.

## Catalog
### Reading order

| Stage | Goal | Read here | Then the official pages | Self-check |
|---|---|---|---|---|
| 1. Reactivity | How `ref`, `reactive`, `computed` and watchers track and re-run | `vue/reactivity/refs-and-reactive-proxies.md`, `vue/reactivity/computed-and-watchers.md`, `vue/reactivity/effect-scheduling-and-nexttick.md` | Reactivity Fundamentals, Computed Properties, Watchers, Reactivity in Depth | Say why `let { count } = reactive({ count: 0 })` no longer updates |
| 2. Components | `<script setup>`, props, events, `v-model`, slots, provide/inject, lifecycle | `vue/components/script-setup-and-composition-api.md`, `vue/components/props-emits-and-v-model.md`, `vue/components/slots-and-provide-inject.md`, `vue/components/lifecycle-hooks.md` | Components Basics, the Components In-Depth section, Lifecycle Hooks | Give the order of `mounted` hooks for a parent with two children |
| 3. Reuse and built-ins | Composables, `KeepAlive`, `Teleport`, `Suspense`, `Transition`, async components | `vue/components/composables.md`, `vue/components/built-in-components.md` | Composables, the Built-in Components section, Async Components | Write a composable that cleans up its listener |
| 4. Rendering and performance | How templates compile and patch; what to optimize | `vue/rendering/template-compiler-and-optimizations.md`, `vue/rendering/virtual-dom-and-patching.md`, `vue/rendering/performance.md`; Vapor Mode (3.6 release candidate) in `vue/rendering/vapor-mode.md` | Rendering Mechanism, Render Functions & JSX, Performance, List Rendering | Explain what patch flag `3 /* TEXT, CLASS */` saves the renderer |
| 5. App scale | TypeScript, routing, state, server-side rendering (SSR) | `vue/typescript/typing-components.md`, `vue/typescript/type-checking-with-vue-tsc.md`, `vue/router-and-state/vue-router.md`, `vue/router-and-state/navigation-guards.md`, `vue/router-and-state/pinia-stores.md`, `vue/ssr/ssr-and-hydration.md`, `vue/ssr/hydration-mismatches.md`, `vue/ssr/nuxt-overview.md` | the TypeScript section, Routing, State Management, Server-Side Rendering (SSR); router.vuejs.org, pinia.vuejs.org, nuxt.com | Name the steps of one navigation in order, and fix a hydration mismatch on a date |
| 6. Versions and practices | What changed in 3.5, what 3.6 will change; the practices with their evidence | `vue/versions-and-migration.md`, `vue/best-practices.md`, `vue/lab-setup.md` | the release notes and the migration pages | Say which 3.5 feature replaces `withDefaults` for destructured props |

Each subtopic also has a deep dive (`*-deep-dive.md`) with the full investigation the typed docs were written from.

### Map of the official guide

| Section (entries) | Pages | Covered here by |
|---|---|---|
| Getting Started (2) | Introduction, Quick Start | — |
| Essentials (13) | Creating an Application, Template Syntax, Reactivity Fundamentals, Computed Properties, Class and Style Bindings, Conditional Rendering, List Rendering, Event Handling, Form Input Bindings, Watchers, Template Refs, Components Basics, Lifecycle Hooks | Reactivity Fundamentals: `reactivity/refs-and-reactive-proxies.md`; Computed Properties, Watchers: `reactivity/computed-and-watchers.md`; List Rendering (keys, `v-if` with `v-for`): `rendering/virtual-dom-and-patching.md`; Template Refs, Lifecycle Hooks: `components/lifecycle-hooks.md`; Components Basics: `components/script-setup-and-composition-api.md`, `components/props-emits-and-v-model.md`; Creating an Application, Template Syntax, Class and Style Bindings, Conditional Rendering, Event Handling, Form Input Bindings not yet |
| Components In-Depth (8) | Registration, Props, Events, Component v-model, Fallthrough Attributes, Slots, Provide / inject, Async Components | Props, Events, Component v-model, Fallthrough Attributes: `components/props-emits-and-v-model.md`; Slots, Provide / inject: `components/slots-and-provide-inject.md`; Async Components: `components/built-in-components.md`, lazy hydration in `ssr/ssr-and-hydration.md`; Registration not yet |
| Reusability (3) | Composables, Custom Directives, Plugins | Composables: `components/composables.md`; Custom Directives (under SSR only): `ssr/ssr-and-hydration.md`; Plugins not yet (Pinia plugins: `router-and-state/pinia-stores.md`) |
| Built-in Components (5) | Transition, TransitionGroup, KeepAlive, Teleport, Suspense | All five: `components/built-in-components.md` |
| Scaling Up (6) | Single-File Components, Tooling, Routing, State Management, Testing, Server-Side Rendering (SSR) | Single-File Components: `components/script-setup-and-composition-api.md`; Tooling (type checking only): `typescript/type-checking-with-vue-tsc.md`, the build tool in `vite/`; Routing: `router-and-state/vue-router.md`, `router-and-state/navigation-guards.md`; State Management: `router-and-state/pinia-stores.md`; Server-Side Rendering: `ssr/ssr-and-hydration.md`, `ssr/hydration-mismatches.md`, `ssr/nuxt-overview.md`; Testing not yet |
| Best Practices (4) | Production Deployment, Performance, Accessibility, Security | Performance: `rendering/performance.md`; Production Deployment, Accessibility, Security not yet |
| TypeScript (3) | Overview, TS with Composition API, TS with Options API | Overview: `typescript/type-checking-with-vue-tsc.md`; TS with Composition API: `typescript/typing-components.md`; TS with Options API not covered by design (these docs use the Composition API) |
| Extra Topics (7) | Ways of Using Vue, Composition API FAQ, Reactivity in Depth, Rendering Mechanism, Render Functions & JSX, Vue and Web Components, Animation Techniques | Reactivity in Depth: `reactivity/` (all four docs); Rendering Mechanism: `rendering/template-compiler-and-optimizations.md`, `rendering/virtual-dom-and-patching.md`; Render Functions & JSX: `rendering/virtual-dom-and-patching.md`; Ways of Using Vue, Composition API FAQ, Vue and Web Components, Animation Techniques not yet |

Covered: 32 of the 51 entries, wholly or in part; not yet: 18; not by design: 1 (TS with Options API).

## Lookup notes
- The guide shows each page in an Options API and a Composition API variant; these docs follow the Composition API with `<script setup>`.
- Section counts follow the sidebar file, not the page headings: Lifecycle Hooks sits in Essentials and Async Components in Components In-Depth there ✅[^nav].
- Paths in the map are relative to `knowledge/vue/`.

## Takeaways
- Learn reactivity before components: every component behaviour in stage 2 rests on it.
- Use the map to find the gap before writing a new `vue/` doc.

## Verification status
- Verified: 5 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [vuejs/docs `.vitepress/config.ts` at commit f66b582](https://github.com/vuejs/docs/blob/f66b5825d64a722ea6abc6eaae9974aa09c0c109/.vitepress/config.ts) — Vue team, 2026. Rank 1. Backs: the guide's sections, entries and their order; the two commented-out entries. [^nav]

## Related
- `vue/index.md` — the topic index.
- `vue/best-practices.md` — the practices, each with its evidence.
- `vue/versions-and-migration.md` — the versions these docs describe.
- `nestjs/learning-path.md` — the same kind of map for a server framework.
