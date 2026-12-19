---
schema: knowledge-doc/v1
type: how-to
topic: vite/build
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; source constants at tag v8.4.4)", "Rolldown output.codeSplitting (added in v1.0.0-beta.60)", "@vitejs/plugin-legacy 8.0.1 README", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, build, library-mode, build-lib, externals, umd, package-json, exports]
derived-from: [vite/build/build-deep-dive.md]
ranked-sources: true
---

# Building a library with Vite 8 library mode

## Summary
**TL;DR:** Set `build.lib` (entry, `name`, `fileName`), list every dependency you do not want bundled in `build.rolldownOptions.external` with a UMD (Universal Module Definition) global for each, and publish with a `package.json` that has `"type": "module"`, `"files": ["dist"]` and an `exports` map pointing `import` at the ES (ECMAScript) file and `require` at the UMD file ✅[^vite-build]. A single entry builds `dist/my-lib.js` and `dist/my-lib.umd.cjs` ✅[^vite-build].
**Use this when:** you package a browser-oriented or framework library (for example a set of Vue components) from a Vite project.
**Not this doc:** every `build.lib` field and default → `vite/build/build-options.md`; why assets end up inlined → `vite/build/css-and-static-assets.md`; application builds → `vite/build/production-build-pipeline.md`.

## Goal & prerequisites
**End state:** `vite build` turns `lib/main.js` into two files, an ES module and a UMD bundle, with `vue` left out of both, and a `package.json` that lets consumers `import` or `require` the library.

- A Vite 8 project with the library's entry file at `lib/main.js`, exporting what users of the package import.
- The names of the dependencies the library expects its consumers to provide (here `vue`, exposed to UMD consumers as the global `Vue`).

## Steps
1. **Set `build.lib` and the externals** in `vite.config.js` (the guide's single-entry example) ✅[^vite-build]:
   ```js
   import { resolve } from 'node:path'
   import { defineConfig } from 'vite'

   export default defineConfig({
     build: {
       lib: {
         entry: resolve(import.meta.dirname, 'lib/main.js'),
         name: 'MyLib',          // the global name in the UMD build
         fileName: 'my-lib',     // Vite adds the extensions
       },
       rolldownOptions: {
         external: ['vue'],                   // not bundled into the library
         output: { globals: { vue: 'Vue' } }, // the global UMD consumers provide
       },
     },
   })
   ```
   - `name` is required when `formats` includes `'umd'` or `'iife'`; `formats` defaults to `['es', 'umd']` for one entry and `['es', 'cjs']` for several ✅[^vite-build-options].
   - `fileName` defaults to the `"name"` in `package.json` ✅[^vite-build-options].
   - Write Rolldown options under `build.rolldownOptions`; `build.rollupOptions` is a deprecated alias ✅[^vite-build-options].
2. **Externalize every dependency you do not want bundled** into the library, for example `vue` or `react` ✅[^vite-build], by adding it to `external` and, for the UMD build, to `output.globals`.
3. **Write the `package.json` fields the guide recommends** ✅[^vite-build]:
   ```json
   {
     "name": "my-lib",
     "type": "module",
     "files": ["dist"],
     "exports": {
       ".": { "import": "./dist/my-lib.js", "require": "./dist/my-lib.umd.cjs" }
     }
   }
   ```
   Keep `"type": "module"`: without it, `.js` becomes `.mjs` and `.cjs` becomes `.js` ✅[^vite-build], so the paths in `exports` would no longer match the files.
4. **If the library imports CSS (Cascading Style Sheets), decide its file name.** With `build.lib`, `build.cssCodeSplit` defaults to `false`, which extracts all the CSS into a single file ✅[^vite-build-options]; `build.lib.cssFileName` names it and defaults to `fileName` when that is a string ✅[^vite-build-options], so here the CSS file is named after `my-lib`.
5. **Build:**
   ```
   $ npx vite build
   ```

## Verify
| Command | Expected |
|---|---|
| `npx vite build` | The two outputs and their sizes, as in the guide's run: `dist/my-lib.js 0.08 kB / gzip: 0.07 kB` and `dist/my-lib.umd.cjs 0.30 kB / gzip: 0.16 kB` ✅[^vite-build] (sizes grow with your code) |
| `ls dist` | `my-lib.js  my-lib.umd.cjs`, plus the CSS file of step 4 if the library imports CSS; no `assets/` folder, since `build.assetsDir` is not used in library mode ✅[^vite-build-options] |
| `ls dist` (lab, vite 8.4.4) | With `"type": "module"`: `my-lib.js` and `my-lib.umd.cjs`; without it, and with the entry importing a CSS file: `my-lib.mjs`, `my-lib.umd.js` and `my-lib.css`, and no other file ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `vue` (or `react`) code is inside `dist/my-lib.js` | The dependency is not externalized ✅[^vite-build] | Add it to `build.rolldownOptions.external`, and to `output.globals` for the UMD build |
| A UMD or IIFE (immediately invoked function expression) build has no `build.lib.name` | `formats` includes `'umd'` or `'iife'`, which require `build.lib.name` ✅[^vite-build-options] | Set `build.lib.name` |
| `dist/` holds `.mjs` files, and `exports` paths point to missing files | `package.json` has no `"type": "module"` ✅[^vite-build] | Add `"type": "module"`, or point `exports` at the `.mjs` and `.js` names |
| Images and fonts appear as `data:` URLs (Uniform Resource Locators) in the library, and a consumer's CSP (Content Security Policy) blocks them | Library mode inlines every asset and ignores `build.assetsInlineLimit`: the `build.lib` row of the Static assets table in `vite/build/css-and-static-assets.md` | Allow `data:` for directives such as `img-src` and `font-src` in the consuming page's CSP ✅[^vite-features]; `build.assetsInlineLimit: 0` does not help (same row) |
| The ES build is not stripped of whitespace | Intended in library mode: the `build.minify` row of `vite/build/build-options.md` | Nothing to fix |
| The guide says library mode "uses a Rollup preset", so you configure `build.rollupOptions` | The build guide's Library Mode section still says so ✅[^vite-build], but Vite 8 uses Rolldown instead of Rollup ✅[^vite-migration] and sets Rolldown's `preserveEntrySignatures` to `'strict'` for library builds ✅[^vite-build-options] | Use `build.rolldownOptions`; the old name is a deprecated alias |

## Rollback
Remove `build.lib` and the `external` and `globals` entries from `vite.config.js`; `vite build` then builds the application from `<root>/index.html` again ✅[^vite-build].

## Takeaways
- Externalize every runtime dependency your consumers provide, and give each a UMD global. [rule-candidate]
- Keep `"type": "module"` in the library's `package.json` so the file extensions match the `exports` map. [rule-candidate]
- Expect every asset of a library to be inlined; keep large images out of library code.
- Check `dist/` after each build: two files for one entry, plus one CSS file if the library imports CSS.

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Building for Production](https://vite.dev/guide/build) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, Steps 1–3, Verify (build output), Troubleshooting (externals, `"type": "module"`, "Rollup preset"), Rollback. [^vite-build]
- [Build Options](https://vite.dev/config/build-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: `build.lib` fields and defaults, `rolldownOptions`, CSS file, `assetsDir`, Troubleshooting (`name`, `preserveEntrySignatures`). [^vite-build-options]
- [Migration from v7](https://vite.dev/guide/migration) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Troubleshooting (Rolldown instead of Rollup). [^vite-migration]
- [Features](https://vite.dev/guide/features) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Troubleshooting (CSP `data:`). [^vite-features]
- `vite/build/build-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/build/build-options.md` — `build.lib` and the other options with types and defaults.
- `vite/build/css-and-static-assets.md` — asset inlining and CSS files.
- `vite/build/build-deep-dive.md` — the library build in the full narrative, and the Vite 7 to 8 changes that affect UMD and IIFE output.
