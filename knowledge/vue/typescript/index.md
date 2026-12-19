---
schema: topic-index/v1
kind: subtopic
topic: vue/typescript
last-updated: 2026-12-16
---

# Vue and TypeScript

How a Vue 3.5 project is type-checked and typed: `vue-tsc` and the Vue (Official) editor extension, the `tsconfig.json` and `vueCompilerOptions` settings, type-based `defineProps`, `defineEmits`, `defineModel` and `defineSlots`, generic components, typing the Composition API and template refs, utility types, global augmentation, and what `@vue/compiler-sfc` can and cannot resolve from a props type; behaviours the official pages leave open were run in the Vue lab of 2026-12-16. Not covered here: what props, emits, slots and refs do at runtime (`vue/components/`), Options API typing beyond `strict`, TSX in depth, Router and Pinia typing (`vue/router-and-state/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [typing-components.md](typing-components.md) | reference | Macro type arguments and their rules, dev and production props output in the lab, defaults, generic components and `ComponentExposed`, Composition API and template-ref types, utility types, augmentation, compiler type-resolution limits and error texts | verified |
| [type-checking-with-vue-tsc.md](type-checking-with-vue-tsc.md) | how-to | Install `vue-tsc`, configure `tsconfig.json` and `vueCompilerOptions`, add the scripts, set up the editor, read the output; `strictTemplates` and TS2305 in the lab; Troubleshooting | verified |
| [typescript-deep-dive.md](typescript-deep-dive.md) | deep-dive | The judged narrative behind the two docs above: the two readers of your types, the resolver at v3.5.47, `vue-tsc` 3.4.2, worked examples and misconceptions; synthesized into them. Draft: the judge's last round left three claims marked ⚠️ (an `ExtractPropTypes` version note, the `/* @vue-ignore */` condition, which message a missing TypeScript gives), which the typed docs state as their sources allow | draft |

## References
- [TypeScript with Vue: Overview](https://vuejs.org/guide/typescript/overview.html) — Vue team, living. Backs: subtopic scope (the first page of the guide's TypeScript section).

## Related
- `vue/components/` — runtime rules for the props, emits, slots and refs typed here.
- `vue/lab-setup.md` — the lab behind the `[^lab]` claims.
- [`js-runtime/node-type-stripping.md`](../../js-runtime/node-type-stripping.md) — `verbatimModuleSyntax` and erasable-only syntax.
