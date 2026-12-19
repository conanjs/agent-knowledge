# Run report: Vue TypeScript deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdicts:** round 1 FAIL, 3.75 (citations 5, ranks 3, facts 3, structure 4): the guide and the v3.5.47 source disagreed on production props, and the Summary named `@vue/compiler-sfc` without a source. Round 2 FAIL, 4.25 (5, 5, 3, 4): the rule for which `Function` props keep `type` in production was wrong. Round 3 FAIL, 4.25 (5, 5, 3, 4): three overstatements — the "(3.3+)" note on `ExtractPropTypes` (belongs only to `ExtractPublicPropTypes`); the `/* @vue-ignore */` advice applies only to code that worked in 3.2; which message a missing TypeScript produces depends on whether a TypeScript loader is registered. All rounds 100% checkable. After 2 patch rounds: `status: draft`, the three claims `⚠️ unverified`, a **Known issues:** line.
2. **Tokens of the agents it started:** taxonomy 90,790; ground-truth 101,824; practitioner 101,019; pitfall 105,760; judges 189,768, 190,946, 194,794; 974,901 in all.
3. **Tier B ranks:** 18, all Rank 1 except the Nuxt 3.13 post (Rank 4, claims about Vue). Proposed (none added): `vuejs.org/` 1, `github.com/vuejs/` 1, `volarjs.dev/` 1.
4. **Terms:** "Take Over Mode" → "Takeover Mode"; "Vue - Official" merged into "Vue (Official)" (language-tools 3.0.0 changelog).
5. **Conflicts:** open (`⚖️`, §6): augment `vue` or `@vue/runtime-core` (guide examples vs `component.ts` doc comments). Settled: production props (guide: array; v3.5.47 source: object — the source governs); the extension name; two wording differences attributed to their sources.
6. **Quotes not found:** 3 in round 3 (C16 twice, C54): a zero-width character and a literal `\n` in the judge's quotes; the text is on the pages.
7. **Left out for want of a source:** `ComponentInstance` on a generic SFC; what `strictTemplates` turns on; what `vue-tsc` prints on a type error; a root `tsconfig.json` with `references`; error texts for `defineEmits`/`defineModel`; a `tsconfig` `types` rule; augmenting `GlobalComponents` for SFCs. Not covered: Options API typing beyond `strict`, TSX in depth, Router and Pinia typing, 3.6, declaration emit with `vue-tsc --build`.
8. **Lab requests:** `compileScript` output for type-based props with `isProd` true/false; an imported props type without TypeScript; conditional types; `ComponentInstance` vs `ComponentExposed` for a generic SFC; `strictTemplates`; augmenting `vue`, `@vue/runtime-core`, and a file without `export {}`; the template error from `x.toFixed(2)`.

## Caller's checks (2026-12-16)

- `verdicts/round-3.json` final: FAIL. Doc `status: draft` with 3 `⚠️ unverified` claims and a **Known issues:** line; promoted as a draft deep dive.
- Tokens: orchestrator's own 192,937; with its agents, 1,167,838. Wall clock about 61 minutes.
- Lab (`out/sfc-types.txt`, `out/vue-tsc-*.txt`; `@vue/compiler-sfc` 3.5.47, `vue-tsc` 3.4.2, TypeScript 6.0.3, `vue-component-type-helpers` 3.4.2): type-based props compiled to `{ type, required }` objects in development and to `{ foo: {}, bar: {}, cb: { type: Function }, b: { type: Boolean } }` with `isProd: true`; a type imported from a relative `./types` file resolved with only the `fs` option, before and after `registerTS`; a conditional type on one prop gave `type: null`, on the whole props object `Unresolvable type: TSConditionalType`; `vue-tsc --noEmit` printed `error TS2551: Property 'toFixed' does not exist on type 'string'` for `n.toFixed(2)` in a template and exited 2; with `strictTemplates: true` it also reported an unknown prop and an unknown event (TS2353), with `false` it did not; `useTemplateRef<ComponentExposed<typeof Generic>>` typed `.count` with no error; an augmentation file without `export {}` broke the `vue` module (`TS2305: Module '"vue"' has no exported member 'ref'`); augmenting `@vue/runtime-core` alone also made `$myGlobal` known.
- Promoted to `knowledge/vue/typescript/typescript-deep-dive.md` (draft).
