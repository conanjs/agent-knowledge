# Plan: Vue versions and upgrade notes (run 7)

Written 2026-12-16 by the research orchestrator. Parent plan: `research/vue/research-plan.md` §5, run 7 (approved 2026-12-16).

## Question

Which Vue release lines are supported on 2026-12-16, and what changed for a user upgrading: Vue's release cadence and versioning policy, Vue 2's end of life, every user-visible change in Vue 3.5 (stable line, 3.5.47), what Vue 3.6 (3.6.0-rc.19, release candidate, not stable) changes, including Vapor mode and the reactivity rework, and the upgrades Vue Router 4 → 5 (5.7.1), Pinia 3 → 4 (4.1.0) and Nuxt 3 → 4 (4.7.1, one short section)?

Versions are the ones the parent plan §2 read from the GitHub releases pages and the npm registry on 2026-12-16. A worker that finds a different current version on a saved page records it as a conflict; it is not silently replaced.

## Sub-questions per profile

| Profile | Sub-question: what it must find |
|---|---|
| `taxonomy` | The official names and what each is not: "major / minor / patch release", "pre-release" (alpha, beta, RC (release candidate)), "LTS (long-term support)", "EOL (end of life)", "NES (Never-Ending Support, the paid Vue 2 extension)", "Vapor mode" (vs. the virtual DOM), "reactive props destructure", "lazy hydration" / "hydration strategy", "deferred Teleport", "file-based routing" in Vue Router 5, "compatibility version" / `future` flags in Nuxt. Each term from vuejs.org, router.vuejs.org, pinia.vuejs.org, nuxt.com or the `vuejs/*` repositories. |
| `ground-truth` | The exact rules and facts with their modal verbs: Vue's versioning policy and release cadence (vuejs.org/about/releases), the Vue 2 EOL date and what stops (v2.vuejs.org/lts); for 3.5, each change and its API from the 3.5 blog post and the CHANGELOG on `main` (reactivity refactor memory and performance numbers, `useTemplateRef`, `useId`, lazy hydration strategies, `onWatcherCleanup`, `defer` on Teleport, reactive props destructure); for 3.6, the CHANGELOG on `minor` and the releases page (Vapor mode opt-in and limits, the reactivity rework, any breaking change); Router 4 → 5 migration guide; Pinia 4.0.0 release notes (ESM only, devtools peer, peer ranges); Nuxt 4 upgrade guide (directory layout, data fetching defaults, `compatibilityVersion`). |
| `practitioner` | Worked upgrade examples with real input and output: before/after code from the 3.5 blog post (props destructure, `useTemplateRef`, `useId`, `hydrateOnVisible`), a 3.6 Vapor opt-in (`<script setup vapor>` or the app-level API) from release notes or the maintainers, the Router 5 migration steps (replacing `unplugin-vue-router`), the Pinia 4 upgrade steps, the Nuxt 4 codemod or manual steps; maintainers' release posts and talks. |
| `pitfall` | Misconceptions and failure modes of upgrading: "3.6 RC is stable / Vapor is production-ready", "props destructure keeps reactivity when passed to a function", "Vue 2 still gets security fixes from the core team", "Router 5 / Pinia 4 is a rewrite with breaking API", Pinia 4 ESM-only breaking CommonJS consumers, Nuxt 4 directory move (`app/`) surprises, regressions in 3.5 patch releases (issues with the version that fixed them), memory-leak or behaviour changes reported against the 3.5 reactivity refactor. |

## Scope

In scope: support status and policy of each line; user-visible changes in 3.5 and 3.6 RC; the three ecosystem upgrades at "what breaks and what to do" depth; Nuxt 3 → 4 as one short section.

Out of scope:
- Vue 2 → Vue 3 migration (the migration build, the full breaking-change list): only Vue 2's EOL and what support remains.
- Vue 3.0–3.4 changes, except where 3.5 changes their behaviour.
- How reactivity, components, rendering, SSR, Router and Pinia work in depth: runs 1–6 own those (`research/vue/<slug>-2026-12-16`, promoted to `knowledge/vue/<subtopic>/`). This doc states what changed and links to those subtopics by path; it does not explain the mechanisms.
- Nuxt beyond the 3 → 4 upgrade (modules, Nitro presets); Nuxt 5 alpha only as a one-line mention if a source states it.
- Vite and its plugin (`knowledge/vite/`, written by a sibling session; linked by path only).

Already in `knowledge/` (linked from `## Related`, not repeated):
- `knowledge/versioning/semantic-versioning.md` — what MAJOR.MINOR.PATCH and pre-releases mean (Vue's policy is described against it).
- `knowledge/javascript/best-practices/strings-and-collections.md` — Vue `reactive()` proxies read in hot loops and `toRaw()` (only touches the reactivity topic).
- `knowledge/performance/code-review/problem-classes-javascript-engine.md` — `proxy-in-hot-loop`, which names Vue templates.
- No `knowledge/vue/` folder exists yet: this run and runs 1–6 create it.

## Settings

| Setting | Value |
|---|---|
| `topic:` | `vue` (the folder `knowledge/vue/` is new: created when V promotes the topic's first doc; the parent plan names this doc `knowledge/vue/versions-deep-dive.md`) |
| `MODE` | `full-verified` |
| `CAP` | 4 sources per profile |
| `applies-to` (expected) | `vue` 3.5.47 and 3.6.0-rc.19; `vue-router` 5.7.1; `pinia` 4.1.0; `nuxt` 4.7.1 |

## Seeds per profile

All seeds go to every profile (V's instruction); the main use of each:

| Seed | Main profiles |
|---|---|
| https://vuejs.org/about/releases.html | taxonomy, ground-truth |
| https://v2.vuejs.org/lts/ | taxonomy, ground-truth, pitfall |
| https://blog.vuejs.org/posts/vue-3-5 | ground-truth, practitioner |
| https://github.com/vuejs/core/blob/main/CHANGELOG.md | ground-truth, pitfall |
| https://github.com/vuejs/core/blob/minor/CHANGELOG.md | ground-truth, taxonomy (Vapor) |
| https://github.com/vuejs/core/releases | practitioner, pitfall |
| https://router.vuejs.org/guide/migration/v4-to-v5.html | ground-truth, practitioner |
| https://github.com/vuejs/pinia/releases/tag/v4.0.0 | ground-truth, pitfall |
| https://nuxt.com/docs/4.x/getting-started/upgrade | practitioner, pitfall |

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| 4 workers | 4 × ~135k (cap 4) | ~540k |
| Judge, round 1 | ≤ 80 claims × ~2,600 | ~210k |
| Judge, up to 2 patch rounds | 2 × ~210k | up to ~420k |
| Orchestrator (reading passages, writing, scripts) | measured range of earlier runs | ~250k |
| **Total** | 1 judge round / 3 judge rounds | **~1.0M / ~1.4M** |

## Risks

- `main` and `minor` CHANGELOG.md files are long: workers cite the 3.5.0 and 3.6.0-rc sections by line; the 47 patch releases of 3.5 are not each summarized, only regressions a pitfall source names.
- Vapor mode is a release candidate: every 3.6 claim says "3.6.0-rc.19, release candidate" and the doc's Summary says so.
- GitHub rate limits while runs 5–6 fetch at the same time (wave 2).
