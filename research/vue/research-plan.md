# Research plan: Vue in the knowledge base

Status: **approved 2026-12-16** · Written 2026-12-16 · V asked on 2026-12-16 for Vue to be researched end to end (framework, reactivity, components, compiler and rendering, SSR, TypeScript, Router, Pinia, a Nuxt overview, upgrade notes) and turned into a topic with best practices. That request is the approval for each run's `plan.md` that stays inside this plan (section 5).

## 1. Goal

Explain how Vue works and how to use it well, at the current stable major on 2026-12-16, from the official docs, the framework's source at a release tag and its release notes, with behaviours that the docs do not settle run once in a small lab.

The result is a new topic `knowledge/vue/`: one research run per subtopic group (a verified deep dive each), each deep dive synthesized into small typed `knowledge-doc/v1` docs, then a topic index, `learning-path.md` and `best-practices.md` (numbered practices `VB-n`, each with its evidence), on the model of `knowledge/nestjs/`.

| In scope | Out of scope |
|---|---|
| Vue 3.5 (stable) in depth; Vue 3.6 (release candidate) where it changes behaviour, above all Vapor mode | Vue 2 beyond its end-of-life date and the upgrade path to Vue 3 |
| Reactivity, components and the Composition API, `<script setup>`, the template compiler, rendering, lifecycle, slots, provide/inject, TypeScript, SSR and hydration, performance | UI component libraries (Vuetify, PrimeVue, Element Plus), CSS frameworks |
| Vue Router and Pinia at the depth an app needs; one overview of what Nuxt adds | A full Nuxt topic (modules, Nitro deployment presets, Nuxt UI) |
| Upgrade notes: 3.4 → 3.5, 3.5 → 3.6 RC, Router 4 → 5, Pinia 3 → 4 | Testing libraries beyond a pointer (Vitest, Vue Test Utils): no run here |

Already in the knowledge base, linked rather than repeated:
- `knowledge/javascript/` — the language, including `Proxy` and `Reflect` (the base of `reactive()`), the event loop and microtasks (the base of `nextTick`), modules.
- `knowledge/js-runtime/` — V8 and runtime behaviour.
- `knowledge/vite/` — written by a sibling session on 2026-12-16; linked by path, never written here.

## 2. Versions (from the official release pages, 2026-12-16)

Read from each project's GitHub releases page (`gh release list`) and the npm registry's `dist-tags` on 2026-12-16; nothing assumed.

| Package | Stable (`latest`) | Published | Pre-release | Source |
|---|---|---|---|---|
| `vue` (vuejs/core) | **3.5.47** | 2026-12-03 | 3.6.0-rc.19 (2026-12-11); 3.6 alpha 1 was 2025-07-12, beta 1 2025-12-23, RC 1 2026-07-18 | github.com/vuejs/core/releases; registry.npmjs.org/vue |
| Vapor mode (`@vue/compiler-vapor`, `@vue/runtime-vapor`) | not released stable: ships only in the 3.6 pre-releases (`rc` tag 3.6.0-rc.19) | — | 3.6.0-rc.19 | registry.npmjs.org |
| `vue-router` | **5.7.1** | 2026-12-11 | v4 line: 4.6.5 (`v4-latest`) | github.com/vuejs/router/releases. 5.0.0 (2026-01-29) merged `unplugin-vue-router` (file-based routing) into core, "no breaking changes" per its release notes |
| `pinia` | **4.1.0** | 2026-10-14 | — | github.com/vuejs/pinia/releases. 4.0.0 (2026-07-14): ESM only, `@vue/devtools-api` 8 as a peer. Peers of 4.1.0: `vue ^3.5.11`, `typescript >=5.6.0` |
| `nuxt` | **4.7.1** | 2026-11-30 | 5.0.0-alpha.0 (2026-12-15) | github.com/nuxt/nuxt/releases |
| `@vitejs/plugin-vue` | 6.1.1 | 2026-12-02 | — | registry.npmjs.org |
| `vue-tsc` | 3.4.2 | 2026-12-16 | — | registry.npmjs.org |
| `@vue/test-utils` | 2.6.0 | 2026-11-15 | — | registry.npmjs.org |
| `vite` (for context only) | 8.4.4 | 2026-12-15 | — | registry.npmjs.org; covered by `knowledge/vite/` |

Source code claims cite `vuejs/core` at tag `v3.5.47`; Vapor-mode claims cite tag `v3.6.0-rc.19` and say "release candidate". A behaviour that differs between 3.5 and 3.6 says which.

## 3. Target layout

```
knowledge/vue/
├── index.md                        topic index
├── learning-path.md                reference: reading order + map of the official guide's sections to these docs
├── best-practices.md               reference: VB-1 … VB-n, each with its evidence
├── versions-and-migration.md       reference: release lines, 3.5 / 3.6 RC changes, Router 4→5, Pinia 3→4 (run 7)
├── versions-deep-dive.md           deep dive of run 7
├── lab-setup.md                    how-to: the lab that backs the behaviour claims
├── reactivity/                     run 1
│   ├── reactivity-deep-dive.md
│   ├── refs-and-reactive-proxies.md        concept
│   ├── computed-and-watchers.md            concept
│   ├── effect-scheduling-and-nexttick.md   concept
│   └── reactivity-api-reference.md         reference
├── components/                     run 2
│   ├── components-deep-dive.md
│   ├── script-setup-and-composition-api.md concept
│   ├── props-emits-and-v-model.md          reference
│   ├── slots-and-provide-inject.md         concept
│   ├── lifecycle-hooks.md                  concept
│   ├── composables.md                      how-to
│   └── built-in-components.md              reference (KeepAlive, Teleport, Suspense, Transition)
├── rendering/                      run 3
│   ├── rendering-deep-dive.md
│   ├── template-compiler-and-optimizations.md  concept
│   ├── virtual-dom-and-patching.md         concept
│   ├── vapor-mode.md                       concept (3.6 RC)
│   └── performance.md                      how-to
├── typescript/                     run 4
│   ├── typescript-deep-dive.md
│   ├── typing-components.md                reference
│   └── type-checking-with-vue-tsc.md       how-to
├── ssr/                            run 5
│   ├── ssr-deep-dive.md
│   ├── ssr-and-hydration.md                concept
│   ├── hydration-mismatches.md             how-to
│   └── nuxt-overview.md                    concept
└── router-and-state/               run 6
    ├── router-and-state-deep-dive.md
    ├── vue-router.md                       concept
    ├── navigation-guards.md                reference
    └── pinia-stores.md                     concept
```

The typed-doc list is the expected outcome; synthesis follows what each verified deep dive actually holds (`deep-dive.schema.md` §Synthesis), so a doc may be merged, split or skipped with the reason in its run's `report.md`.

## 4. How each run works

Each run uses the repo's pipeline: the `research-orchestrator` agent (`frameworks/knowledge/agents/research-orchestrator/body.md`) with `REQUEST`, `RUN = <REPO>/research/vue/<slug>-2026-12-16`, `REPO` = this worktree's root, `MODE: full-verified`, `CAP` 4. It writes `RUN/plan.md` and stops; the caller checks it against section 5 and resumes it with `APPROVED: yes`. It then runs four `research-worker` profiles (`taxonomy`, `ground-truth`, `practitioner`, `pitfall`) and the `knowledge-judge`, with at most 2 patch rounds. The caller saves its reply as `RUN/report.md` and promotes the doc into `knowledge/vue/<subtopic>/`.

Profiles per run follow one template, so the deep dives line up:

| Profile | Must find |
|---|---|
| `taxonomy` | The official names (Vue's own terms: "ref", "reactive proxy", "effect", "render function", "block", "patch flag", "hydration"), and what each is not |
| `ground-truth` | The mechanism and exact behaviour from vuejs.org and the source at `v3.5.47` (or `v3.6.0-rc.19` for Vapor), with each rule's modal verb |
| `practitioner` | Worked examples with real input and output from the official guide, the Vue blog, the maintainers' talks and release notes |
| `pitfall` | Misconceptions and failure modes: the guide's warnings, the "Caveats" sections, issues with the version that fixed them |

## 5. Runs

Seeds are candidates from general knowledge: workers confirm each URL and rank it. `vuejs.org`, `router.vuejs.org`, `pinia.vuejs.org`, `nuxt.com/docs` and the `vuejs/*` and `nuxt/nuxt` repositories at a tag are the project's own home (tier B, Rank 1 by `_system.md` §4.1 rating rule 2).

| # | Run slug | Subtopic | Question | Seeds (all profiles may use) | Wave |
|---|---|---|---|---|---|
| 1 | `reactivity-2026-12-16` | `reactivity/` | How does Vue's reactivity work: `ref`, `reactive` (Proxy), `shallowRef`/`shallowReactive`, `readonly`, `computed` (lazy, cached, version counting since 3.5), `watch`/`watchEffect` (sources, `deep` as a number, `once`, `onWatcherCleanup`, flush `pre`/`post`/`sync`), `effectScope`, the scheduler and `nextTick`, and what 3.6 changes (the alien-signals based refactor) | vuejs.org/guide/essentials/reactivity-fundamentals.html, /guide/extras/reactivity-in-depth.html, /guide/essentials/computed.html, /guide/essentials/watchers.html, /api/reactivity-core.html, /api/reactivity-advanced.html, /api/general.html#nexttick; github.com/vuejs/core/tree/v3.5.47/packages/reactivity; blog.vuejs.org/posts/vue-3-5 | 1 |
| 2 | `components-2026-12-16` | `components/` | How do components work with the Composition API and `<script setup>`: `setup()` and its compile, props (reactive props destructure since 3.5), emits, `defineModel` and `v-model`, attribute fallthrough, slots (scoped slots), provide/inject, lifecycle hooks and their order, template refs (`useTemplateRef`), composables, async components, and the built-ins `KeepAlive`, `Teleport` (`defer`), `Suspense`, `Transition` | vuejs.org/guide/essentials/component-basics.html, /guide/components/props.html, /guide/components/events.html, /guide/components/v-model.html, /guide/components/slots.html, /guide/components/provide-inject.html, /guide/essentials/lifecycle.html, /guide/reusability/composables.html, /api/sfc-script-setup.html, /guide/built-ins/keep-alive.html, /guide/built-ins/teleport.html, /guide/built-ins/suspense.html | 1 |
| 3 | `rendering-2026-12-16` | `rendering/` | How does Vue turn a template into DOM updates: the compiler (parse, transform, codegen), compiler-informed virtual DOM (patch flags, blocks and tree flattening, cached static content), the renderer's patch and keyed diff, render functions and JSX, Vapor mode in 3.6 RC (what it compiles to, how to opt in, limits), and the performance guide (page load, update, `v-once`, `v-memo`, `shallowRef` for large data, virtual lists) | vuejs.org/guide/extras/rendering-mechanism.html, /guide/extras/render-function.html, /guide/best-practices/performance.html, /api/built-in-directives.html; template-explorer.vuejs.org; github.com/vuejs/core/tree/v3.5.47/packages/compiler-core, /runtime-core/src/renderer.ts; github.com/vuejs/core/tree/v3.6.0-rc.19/packages/compiler-vapor and its CHANGELOG on the `minor` branch | 1 |
| 4 | `typescript-2026-12-16` | `typescript/` | How does Vue support TypeScript: `vue-tsc` and the Vue language tools, `tsconfig` settings the guide requires, type-based `defineProps`/`defineEmits`/`defineModel`/`defineSlots`, generic components, typing `ref`, `reactive`, `computed`, provide/inject (`InjectionKey`), template refs and event handlers, and the limits on imported types in macros | vuejs.org/guide/typescript/overview.html, /guide/typescript/composition-api.html, /api/utility-types.html, /api/sfc-script-setup.html; github.com/vuejs/language-tools | 1 |
| 5 | `ssr-2026-12-16` | `ssr/` | How do server-side rendering and hydration work: `createSSRApp`, `renderToString` and streaming, the client hydration walk, hydration mismatches and how to fix them (`data-allow-mismatch`, `useId`), lazy hydration strategies for async components (3.5), cross-request state pollution, SSR-only lifecycle (`onServerPrefetch`), and one overview of what Nuxt adds (file routing, data fetching with `useFetch`/`useAsyncData`, rendering modes, Nitro server) at Nuxt 4.7 | vuejs.org/guide/scaling-up/ssr.html, /api/ssr.html, /guide/components/async.html#lazy-hydration, /api/composition-api-helpers.html#useid; nuxt.com/docs/4.x/getting-started/introduction, /docs/4.x/guide/concepts/rendering, /docs/4.x/getting-started/data-fetching | 2 |
| 6 | `router-and-state-2026-12-16` | `router-and-state/` | How do Vue Router 5 and Pinia 4 work at the depth an app needs: routes, dynamic matching, nested routes, history modes, the navigation resolution flow and guards, lazy-loaded routes, file-based routing merged in v5, typed routes; Pinia stores (option and setup stores), `storeToRefs`, plugins, SSR state, and when a store is not needed | router.vuejs.org/guide/, /guide/advanced/navigation-guards.html, /guide/advanced/lazy-loading.html, /guide/migration/v4-to-v5.html, router.vuejs.org/file-based-routing/ ; pinia.vuejs.org/core-concepts/, /core-concepts/state.html, /ssr/, /introduction.html; vuejs.org/guide/scaling-up/state-management.html, /guide/scaling-up/routing.html | 2 |
| 7 | `versions-2026-12-16` | (top level) | Which Vue lines are supported and what changed: Vue 3 release cadence and versioning policy, Vue 2's end of life, every user-visible change in 3.5 (props destructure, `useTemplateRef`, `useId`, lazy hydration, `onWatcherCleanup`, deferred Teleport, memory and performance of the reactivity refactor), what 3.6 RC changes, Router 4 → 5, Pinia 3 → 4, Nuxt 3 → 4 in one paragraph | blog.vuejs.org/posts/vue-3-5; github.com/vuejs/core/blob/main/CHANGELOG.md, /blob/minor/CHANGELOG.md; vuejs.org/about/releases.html; v2.vuejs.org/lts/; router.vuejs.org/guide/migration/v4-to-v5.html; github.com/vuejs/pinia/releases/tag/v4.0.0; nuxt.com/docs/4.x/getting-started/upgrade | 2 |

Runs are independent. Wave 1 (runs 1–4) starts together; wave 2 (runs 5–7) starts once wave 1's taxonomy workers are done and their `sources.json` shows no 429 answers, so that this topic's own fetches stay spread out while eight other sessions are fetching too. (2026-12-16: wave 1's four taxonomy workers saved 32 pages, all HTTP 200, so wave 2 started then.)

Caps as approved per run: CAP 4 everywhere, except the `ground-truth` worker of runs 1 and 6 (CAP 6: more API pages and source files than slots) and every profile of run 2 (CAP 5: the transition and lifecycle guide pages and the source had no slot at 4).

## 6. Lab (task step 6)

The harness's `node24` probes run with no network, so they cannot import `vue`. Behaviour claims that the docs and the source do not settle are run once in `research/vue/lab-2026-12-16/` (Node.js 24 with `vue@3.5.47`, `@vue/server-renderer`, `@vue/compiler-sfc`, `vue-router@5.7.1`, `pinia@4.1.0`, and `vue@3.6.0-rc.19` where Vapor is the subject), recorded in `knowledge/vue/lab-setup.md`, then `node_modules` and build output are removed. Candidates: watcher flush order within one tick, `computed` laziness and its 3.5 version check, compiler output (patch flags, cached static nodes) for a sample template, a hydration-mismatch warning, `storeToRefs` versus destructuring a store.

## 7. Cost estimate

From the software-roles and nestjs runs (measured): a full-verified run 0.64M–1.06M tokens with its agents.

| Part | Arithmetic | Tokens |
|---|---|---|
| One run (workers ~540k, judge ~210k, orchestrator ~250k) | measured range 0.64M–1.06M | ~1.0M |
| 7 runs | 7 × 1.0M | ~7.0M |
| Synthesis (typed docs) per run | ~150k × 7 | ~1.05M |
| Index, learning path, best practices, lab, review | assumed | ~0.4M |
| **Total** | | **~8.5M** |

## 8. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Vapor mode is a release candidate on 2026-12-16 | Its API and limits may change before 3.6.0 | `applies-to` names `3.6.0-rc.19`; `vapor-mode.md` says "release candidate" in its Summary; a 3.6.0 release marks it `stale` |
| Docs track the latest release while the source is read at a tag | A docs page may describe 3.6 behaviour | Source claims cite the tag; the judge checks each claim against the saved page |
| Eight sessions fetch at the same time | 429 answers from GitHub and docs sites | The fetch tool backs off; runs go in two waves |
| Nuxt is large | The overview grows into a full topic | One concept doc, linked to nuxt.com |

## 9. Done means

- Each subtopic has a deep dive with judge verdict PASS (`status: verified`), or `draft` with a **Known issues:** line.
- Each deep dive is synthesized into typed docs; `index.md`, `learning-path.md`, `best-practices.md`, `lab-setup.md` exist.
- `pnpm run verify-before-commit` passes; the `review-knowledge-doc` skill ran before the commit.
- Work left undone is a `TRACKER.md` item added through `tracker.mjs`.
