---
schema: knowledge-doc/v1
type: how-to
topic: vue/typescript
status: verified
applies-to: ["vue-tsc and Vue Language Tools 3.4.2", "TypeScript 6.0.3 (lab)", "Vue 3.5.47", "create-vue v3.20261210.0", "vuejs.org read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vue, typescript, vue-tsc, tsconfig, vueCompilerOptions, strictTemplates, vscode, vue-official, volar, create-vue, type-check]
derived-from: [vue/typescript/typescript-deep-dive.md]
ranked-sources: true
---

# Type-check a Vue project with vue-tsc

## Summary
**TL;DR:** With Vite, the dev server and the bundler only transpile TypeScript and never type-check, so the guide relies on the IDE (integrated development environment) and on `vue-tsc`, a wrapper around `tsc` that also understands `.vue` files ✅[^ov]. Install `vue-tsc` with `typescript`, configure `tsconfig.json` as the guide lists, run `vue-tsc --build` or `vue-tsc --noEmit` from a script, and use the Vue (Official) extension in VS Code ✅[^lt][^cvpkg][^ov].
**Use this when:** you add type checking to a Vue 3 project, wire it into the build or CI (continuous integration), choose `vueCompilerOptions` such as `strictTemplates`, or read an error that `vue-tsc` or the editor prints.
**Not this doc:** how to type props, emits, refs and augmentations → `vue/typescript/typing-components.md`.

## Goal & prerequisites
**End state:** `npm run type-check` runs `vue-tsc` over the project's `.ts` and `.vue` files and exits with a non-zero code on a type error in a template, and the editor shows the same errors.

**Needs:**
- Node.js and npm, and a Vue 3 project built with Vite, or a new one from `create-vue`.
- Matching tool versions: the `create-vue` TypeScript template at tag `v3.20261210.0` pins `typescript ~6.0.0` and `vue-tsc ^3.4.1` ✅[^cvpkg]; the lab for this doc ran `vue-tsc` 3.4.2 with TypeScript 6.0.3 ✅[^lab].

Terms used below (`tsc` = the TypeScript compiler's command line; SFC = single-file component, a `.vue` file):
- **`vue-tsc`:** a wrapper around `tsc` that works largely like it but also supports SFCs ✅[^ov]. It runs `tsc` through Volar's `runTsc` with `.vue` added as a supported extension and the Vue language plugin registered ✅[^tsc]; that plugin comes from `@vue/language-core`, which parses SFCs and generates virtual code from them ✅[^lt]. Analogy: `tsc` with an interpreter beside it, who rewrites each `.vue` file as TypeScript so `tsc` can read it, then maps every complaint back to the original page. Artifact: `"type-check": "vue-tsc --noEmit"` ✅[^lt].
- **`vueCompilerOptions`:** a block in `tsconfig.json` that configures the Vue language tools ✅[^lt]. Analogy: a section of the same form addressed only to the interpreter. Artifact: `"vueCompilerOptions": { "target": 3.5, "strictTemplates": true }` ✅[^lt].
- **Project References:** `create-vue` projects use them so code for different environments, such as app code and test code, gets different global variables ✅[^ov]. Analogy: separate rooms with their own rules, in one building. Artifact: the app's own `tsconfig.app.json` in Step 2.

## Steps
1. **Create the project, or add the tools.** For a new project run `npm create vue@latest`; the `@latest` must not be omitted, or npm may resolve a cached, outdated version ✅[^cv]. Feature flags such as `--typescript` skip the prompts; list them with `npm create vue@latest -- --help`, and in PowerShell quote the dashes: `npm create vue@latest '--' --help` ✅[^cv]. For an existing project:
   ```console
   npm install vue-tsc typescript --save-dev
   ```
   This is the README's command-line setup ✅[^lt].
2. **Configure `tsconfig.json`.** The options the guide names ✅[^ov]:
   - `compilerOptions.isolatedModules: true`, because Vite transpiles with esbuild one file at a time; `verbatimModuleSyntax` is a superset of it and is what `@vue/tsconfig` uses.
   - `compilerOptions.strict: true` (or at least `noImplicitThis`) with the Options API, otherwise `this` is `any`.
   - `compilerOptions.paths` for every resolver alias set in the build tool, such as `create-vue`'s `@/*`.
   - `compilerOptions.jsx: "preserve"` and `jsxImportSource: "vue"` for TSX (TypeScript with JSX tags).

   The `create-vue` template's `tsconfig.app.json` extends `@vue/tsconfig/tsconfig.dom.json`, includes `env.d.ts`, `src/**/*` and `src/**/*.vue`, maps `@/*` to `./src/*`, turns on `noUncheckedIndexedAccess` (its comment warns of possible false positives), and puts the `.tsbuildinfo` file that `vue-tsc --build` writes under `node_modules/.tmp` ✅[^cvapp]. The lab's one-file setup, which ran as shown in Verify ✅[^lab]:
   ```json
   { "compilerOptions": { "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler", "strict": true, "jsx": "preserve",
       "isolatedModules": true, "verbatimModuleSyntax": true, "skipLibCheck": true, "noEmit": true, "types": [] },
     "vueCompilerOptions": { "strictTemplates": false },
     "include": ["src/**/*.ts", "src/**/*.vue"] }
   ```
3. **Choose `vueCompilerOptions`.** The raw options accept `strictTemplates` (boolean), `target` (`'auto'`, `3`, `3.3`, `3.5`, `3.6`, `99` or a number) and `plugins`; the resolved options include `strictVModel`, `strictCssModules`, `checkUnknownProps`, `checkUnknownEvents`, `checkUnknownDirectives` and `checkUnknownComponents` ✅[^lct]. Since 3.4.0 a `tsconfig` can override the `strictTemplates` it extends, and the `vueCompilerOptions` of an `extends` array apply in order ✅[^cl]. Language Tools 3.2.0 added a `<!-- @strictTemplates -->` magic comment ✅[^cl]. In the lab, `vue-tsc` 3.4.2 reported an unknown prop and an unknown event on a child component only with `"strictTemplates": true` ✅[^lab].
4. **Add the scripts.** The `create-vue` template uses ✅[^cvpkg]:
   ```json
   "build": "run-p type-check \"build-only {@}\" --",
   "build-only": "vite build",
   "type-check": "vue-tsc --build"
   ```
   so `build` runs the type check and `vite build` in parallel. The README's minimal form is `"type-check": "vue-tsc --noEmit"` ✅[^lt]. Since `vue-tsc` 3.4.0 the incremental build info is discarded after a `vue-tsc` upgrade or a `vueCompilerOptions` change ✅[^cl][^tsc]. During development you can also run `vue-tsc` in watch mode beside the Vite dev server, or use a Vite plugin such as `vite-plugin-checker` ✅[^ov].
5. **Set up the editor.** In VS Code install the Vue (Official) extension ✅[^lt] (the guide spells it "Vue - Official", previously Volar ✅[^ov]); if Vetur, the Vue 2 extension, is installed, disable it in Vue 3 projects ✅[^ov]. Keep VS Code's built-in TypeScript extension enabled and do not install the "TypeScript Vue Plugin" extension: since Language Tools 2.0.0 the extension warns about both ✅[^cl2]. WebStorm 2023.2 and later support the Vue Language Server out of the box ✅[^ov].
6. **Run it and read the output.** Run `npm run type-check`, or directly `npx vue-tsc --noEmit -p tsconfig.json`. Each error is one line, `<file>(<line>,<column>): error TS<code>: <message>`, pointing into the `.vue` file, and the command exits with code 2 when there are errors ✅[^lab]. Errors from `vue-tsc` and the IDE map back to the source code, unlike `ts-loader`, which checks the code after the transform ✅[^ov].

## Verify
1. Put a known template error into a component. The guide's example: with `let x: string | number = 1`, the template `{{ x.toFixed(2) }}` is an error because `x` could be a string ✅[^ov]. The lab used `const n = ref<string>('a')` and `<p>{{ n.toFixed(2) }}</p>` in `Parent.vue`:
   ```console
   $ npx vue-tsc --noEmit -p ts/tsconfig.json
   ts/src/Parent.vue(13,11): error TS2551: Property 'toFixed' does not exist on type 'string'. Did you mean 'fixed'?
   ```
   Expected: that one line, and exit code 2 ✅[^lab]. The guide's fix for its example is an inline cast, `{{ (x as number).toFixed(2) }}` ✅[^ov].
2. With `"strictTemplates": true`, add `<Child msg="hi" unknown-prop="x" @unknown-event="() => {}" />` for a child that declares only a `msg` prop and a `done` event. Expected, in addition to the line above: `error TS2353: Object literal may only specify known properties, and 'unknownProp' does not exist in type …` and the same for `'onUnknownEvent'` ✅[^lab].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `vite build` succeeds although the code has type errors | The dev server and the bundler only transpile ✅[^ov] | Run `vue-tsc` in `build` or CI, as the `create-vue` template does ✅[^cvpkg] |
| An unknown prop or event on a child component is not reported | In the lab, `vue-tsc` 3.4.2 with `"strictTemplates": false` reported neither; with `true` it reported both as TS2353 ✅[^lab] | Set `"strictTemplates": true` in `vueCompilerOptions` |
| After adding a global-property augmentation, `TS2305: Module '"vue"' has no exported member 'ref'` | The augmentation file has no top-level `import` or `export`, so it overwrites Vue's types instead of augmenting them ✅[^oa]; the lab produced this error with `vue-tsc` 3.4.2 ✅[^lab]; a 2021 Vite discussion (Rank 6) reports the same error code for `defineComponent` from a non-module shim file ✅[^vite2164] | Add `export {}` to the file ✅[^oa]; the rules are in `vue/typescript/typing-components.md` |
| `@/…` imports work in Vite but not in the type check | The alias is configured only in the build tool ✅[^ov] | Add it to `compilerOptions.paths` ✅[^ov] |
| `this` is `any` inside Options API components | `strict` (or `noImplicitThis`) is off ✅[^ov] | Set `compilerOptions.strict: true` ✅[^ov] |
| `vite build` fails with `[@vue/compiler-sfc] Unresolvable type reference or unsupported built-in utility type` while the editor shows no error | On Vue 3.3.4 (issue #8612, Rank 6) a global interface from a `.d.ts` that `defineProps<…>()` used without importing it; the SFC compiler only sees global types listed in `script.globalTypeFiles` ✅[^i8612] | Import the type explicitly, or list the file in `globalTypeFiles` in the Vite plugin's `script` options ✅[^i8612] |
| `vue-tsc` crashes with `Search string not found` right after a TypeScript upgrade | Issue #5018 (Rank 6): `vue-tsc` 2.1.10 with TypeScript 5.7.2, because `@volar/typescript` patched `tsc` code that changed in 5.7; users pinned TypeScript 5.6.x, and the fix shipped in `vue-tsc` 2.2.0 ✅[^i5018] | Upgrade `vue-tsc` and `typescript` together; the README installs them side by side ✅[^lt] |
| The extension warns that the built-in TypeScript extension is disabled, or that "TypeScript Vue Plugin" is installed | Language Tools 2.0.0 added both warnings and moved TypeScript support into the TypeScript plugin ✅[^cl2] | Re-enable the built-in extension and uninstall "TypeScript Vue Plugin" |
| An older guide says to enable "Takeover Mode" or set `vue.server.hybridMode` | 2.0.0 deprecated Takeover Mode, 2.0.7 disabled Hybrid Mode by default behind `vue.server.hybridMode` ✅[^cl2], and 3.0.0 removed the hybrid mode configuration, forwarding requests to `tsserver` ✅[^cl] | Drop those settings on Language Tools 3.x |

## Takeaways
- Run `vue-tsc` in the build or in CI: Vite never type-checks. [rule-candidate]
- Configure every build-tool alias in `compilerOptions.paths` as well. [rule-candidate]
- Upgrade `vue-tsc` and `typescript` together.
- Turn on `strictTemplates` if unknown props and events on child components should be errors; in the lab only that setting reported them.
- Use the Vue (Official) extension with VS Code's built-in TypeScript extension enabled, and disable Vetur.

## Verification status
- Verified: 54 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `vue/lab-setup.md` — the Vue lab of 2026-12-16 (Node.js 24.22.1 on Windows 11 x64, vue 3.5.47 dev build, jsdom 31.3.0; `vue-tsc` 3.4.2, TypeScript 6.0.3, `vue-component-type-helpers` 3.4.2). Project `research/vue/lab-2026-12-16/ts/` (`tsconfig.json`, `Child.vue`, `Generic.vue`, `Parent.vue`, `augment.ts`) run with `npx vue-tsc --noEmit -p ts/tsconfig.json`; outputs under `research/vue/lab-2026-12-16/out/`: `vue-tsc-strictTemplates-false.txt` (only TS2551 for `n.toFixed(2)`, exit 2), `vue-tsc-strictTemplates-true.txt` (adds TS2353 for `unknownProp` and `onUnknownEvent`), `vue-tsc-augment-without-export.txt` (TS2305 for `ref` and `useTemplateRef`). [^lab]
- `vue/typescript/typescript-deep-dive.md` — the deep dive this doc was distilled from (local artifact).
- [TypeScript with Vue: Overview](https://vuejs.org/guide/typescript/overview.html) — Vue team, living. Rank 1. Backs: Summary, `vue-tsc`, `tsconfig` options, Project References, watch mode, the extension and Vetur, WebStorm, error mapping, the `toFixed` example, aliases, `this`. [^ov]
- [TypeScript with Options API](https://vuejs.org/guide/typescript/options-api.html) — Vue team, living. Rank 1. Backs: Troubleshooting, augmentation files must be modules. [^oa]
- [vuejs/language-tools at v3.4.2 (README)](https://github.com/vuejs/language-tools/tree/v3.4.2) — Vue team, 2026. Rank 1. Backs: install command, `vue-tsc --noEmit`, `@vue/language-core`, `vueCompilerOptions`, the Vue (Official) extension. [^lt]
- [language-core/lib/types.ts at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/packages/language-core/lib/types.ts) — Vue team, 2026. Rank 1. Backs: Step 3, raw and resolved `vueCompilerOptions`. [^lct]
- [tsc/index.ts at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/packages/tsc/index.ts) — Vue team, 2026. Rank 1. Backs: how `vue-tsc` runs `tsc`, build info discarded on a version or options change. [^tsc]
- [language-tools CHANGELOG.md at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/CHANGELOG.md) — Vue team, 2026. Rank 1. Backs: 3.4.0 `strictTemplates` override, `extends` order and build info, 3.2.0 magic comment, 3.0.0 request forwarding and removed hybrid mode configuration. [^cl]
- [language-tools changelogs/CHANGELOG-v2.md at v3.4.2](https://github.com/vuejs/language-tools/blob/v3.4.2/changelogs/CHANGELOG-v2.md) — Vue team, 2024. Rank 1. Backs: 2.0.0 warnings and Takeover Mode, 2.0.7 Hybrid Mode setting. [^cl2]
- [create-vue README](https://github.com/vuejs/create-vue) — Vue team, living. Rank 1. Backs: Step 1. [^cv]
- [create-vue template/config/typescript/package.json at v3.20261210.0](https://github.com/vuejs/create-vue/blob/v3.20261210.0/template/config/typescript/package.json) — Vue team, 2026. Rank 1. Backs: pinned versions, the `type-check` and `build` scripts. [^cvpkg]
- [create-vue template/tsconfig/base/tsconfig.app.json at v3.20261210.0](https://github.com/vuejs/create-vue/blob/v3.20261210.0/template/tsconfig/base/tsconfig.app.json) — Vue team, 2026. Rank 1. Backs: Step 2, the template's `tsconfig.app.json`. [^cvapp]
- [vuejs/core issue #8612](https://github.com/vuejs/core/issues/8612) — issue reporter and commenters, 2023. Rank 6. Backs: Troubleshooting, a global type that was not imported. [^i8612]
- [vuejs/language-tools issue #5018](https://github.com/vuejs/language-tools/issues/5018) — issue reporter and commenters, 2024. Rank 6. Backs: Troubleshooting, the TypeScript 5.7 crash. [^i5018]
- [vitejs/vite discussion #2164](https://github.com/vitejs/vite/discussions/2164) — discussion participants, 2021. Rank 6. Backs: Troubleshooting, TS2305 from a non-module augmentation. [^vite2164]

## Related
- `vue/typescript/typing-components.md` — typing props, emits, models, slots, refs, provide/inject and augmentations; the compiler's type-resolution errors.
- `vue/typescript/typescript-deep-dive.md` — the whole TypeScript story.
- `vue/lab-setup.md` — how the lab behind the `[^lab]` claims was run.
- [`js-runtime/enums-and-literal-unions.md`](../../js-runtime/enums-and-literal-unions.md) — `isolatedModules` and `const enum`.
- [`js-runtime/node-type-stripping.md`](../../js-runtime/node-type-stripping.md) — `verbatimModuleSyntax` and erasable-only syntax.
- `vite/` — the build tool that transpiles without type checking (written separately).
