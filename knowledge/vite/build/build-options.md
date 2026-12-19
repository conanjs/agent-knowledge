---
schema: knowledge-doc/v1
type: reference
topic: vite/build
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; source constants at tag v8.4.4)", "Rolldown output.codeSplitting (added in v1.0.0-beta.60)", "@vitejs/plugin-legacy 8.0.1 README"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, build, build-options, target, minify, code-splitting, base, public-dir, plugin-legacy, preview, deploy]
derived-from: [vite/build/build-deep-dive.md]
ranked-sources: true
---

# Vite 8 build options and the rules that go with them

## Summary
**TL;DR:** The `build.*` options of a Vite 8 client build, plus `base` and `publicDir`, with type, default and effect ✅[^vite-build-options][^vite-shared-options], and the rules a project must follow for them to work: install the optional minifiers you name, write `import.meta.env.BASE_URL` exactly as-is, give variable dynamic imports a bundlable shape, serve the HTML with `Cache-Control: no-cache`, and run `vite build` before `vite preview` ✅[^vite-build-options][^vite-build][^vite-features][^vite-cli].
**Use this when:** you set or review a `build` block in `vite.config.*`, pick a browser target or minifier, deploy under a sub-path, or wonder why `vite preview` or `@vitejs/plugin-legacy` behaves as it does.
**Not this doc:** how the pipeline uses these options → `vite/build/production-build-pipeline.md`; CSS (Cascading Style Sheets) processing, preprocessors and asset URLs (Uniform Resource Locators) → `vite/build/css-and-static-assets.md`; a step-by-step library build → `vite/build/build-a-library.md`.

## Scope
The options of `vite build` for the client build and library mode that the Vite 8 docs list on the Build Options and Shared Options pages (read 2026-12-16, navigation v8.4.2), the default target list at source tag v8.4.4, and Rolldown's `output.codeSplitting`. Not covered: `build.cssTarget` in detail, `css.lightningcss` defaults, SSR (server-side rendering) builds, and the dev server. Types use TypeScript notation (`a | b` means "a or b"); kB is kilobytes, KiB kibibytes (1 KiB = 1,024 bytes).

## Catalog
### Options
| Option | Type | Default | Effect |
|---|---|---|---|
| `build.target` | `string \| string[]` | `'baseline-widely-available'`; at tag v8.4.4 that is `chrome111`, `edge111`, `firefox114`, `safari16.4`, `ios16.4` ✅[^vite-build-options][^vite-constants] | An ES (ECMAScript) version (`es2015`), a browser with version (`chrome58`) or an array of them; `'esnext'` assumes native dynamic imports and transpiles minimally ✅[^vite-build-options] |
| `build.minify` | `boolean \| 'oxc' \| 'terser' \| 'esbuild'` | `'oxc'` for the client build, `false` for an SSR build ✅[^vite-build-options] | `false` disables minification; `'esbuild'` is deprecated; in library mode the `'es'` format keeps its whitespace, because removing it would remove pure annotations and break tree-shaking ✅[^vite-build-options] |
| `build.cssMinify` | `boolean \| 'lightningcss' \| 'esbuild'` | `'lightningcss'`, but `false` when `build.minify` is disabled for the client build ✅[^vite-build-options] | Sets CSS (Cascading Style Sheets) minification separately from `build.minify`; configured with `css.lightningcss` ✅[^vite-build-options] |
| `build.cssCodeSplit` | `boolean` | `true`; `false` by default with `build.lib` ✅[^vite-build-options] | `false` extracts all the project's CSS into a single file ✅[^vite-build-options] |
| `build.assetsInlineLimit` | `number \| (filePath, content) => boolean \| undefined` | `4096` (4 KiB) ✅[^vite-build-options] | Imported or referenced assets smaller than this are inlined as base64 URLs, except Git LFS (Large File Storage) placeholders, which are excluded from inlining by default; `0` disables inlining; a callback returns a boolean to opt in or out, or nothing for the default logic ✅[^vite-build-options]. Ignored with `build.lib`, which always inlines assets ✅[^vite-build-options]; what that means for assets: `vite/build/css-and-static-assets.md` |
| `build.modulePreload` | `boolean \| { polyfill?, resolveDependencies? }` | `{ polyfill: true }` ✅[^vite-build-options] | `{ polyfill: false }` turns the polyfill off, and the polyfill does not apply to library mode; with a non-HTML (HyperText Markup Language) custom entry set through `build.rolldownOptions.input`, the entry must `import 'vite/modulepreload-polyfill'` itself ✅[^vite-build-options] |
| `build.outDir` | `string` | `dist`, relative to the project root ✅[^vite-build-options] | Where the build is written ✅[^vite-build-options] |
| `build.assetsDir` | `string` | `assets`, relative to `outDir` ✅[^vite-build-options] | Where generated assets go; not used in library mode ✅[^vite-build-options] |
| `build.emptyOutDir` | `boolean` | `true` if `outDir` is inside the root ✅[^vite-build-options] | Vite empties `outDir` on build when it is inside the root and warns when it is outside; setting the option explicitly suppresses the warning ✅[^vite-build-options] |
| `build.copyPublicDir` | `boolean` | `true` ✅[^vite-build-options] | Copies `publicDir` into `outDir` ✅[^vite-build-options] |
| `build.sourcemap` | `boolean \| 'inline' \| 'hidden'` | `false` ✅[^vite-build-options] | `true` writes a separate source map file, `'inline'` appends it to the output as a data URI (Uniform Resource Identifier), `'hidden'` is `true` without the source map comments ✅[^vite-build-options] |
| `build.manifest` | `boolean \| string` | `false` ✅[^vite-build-options] | Writes a manifest that maps non-hashed asset file names to their hashed versions, at `.vite/manifest.json` for `true` ✅[^vite-build-options] |
| `build.chunkSizeWarningLimit` | `number` (kB) | `500` ✅[^vite-build-options] | Compared with the uncompressed chunk size, since JavaScript size relates to execution time ✅[^vite-build-options] |
| `build.rolldownOptions` | `RolldownOptions` | — | Merged with Vite's internal Rolldown options; unless set, `preserveEntrySignatures` is `false` for client builds, `'strict'` for library builds and `'allow-extension'` for SSR builds; `build.rollupOptions` is a deprecated alias ✅[^vite-build-options] |
| `build.rolldownOptions.output.codeSplitting` | `true`, `false` or an object | `true`: automatic code splitting ✅[^rolldown-codesplitting] | The option Vite's guide points to for configuring chunks ✅[^vite-build]; `false` inlines all dynamic imports into a single bundle; an object is an advanced manual code splitting configuration, for example Rolldown's vendor chunk `{ minSize: 20000, groups: [{ name: 'vendor', test: /node_modules/ }] }` ✅[^rolldown-codesplitting] |
| `build.lib` | `{ entry, name, formats, fileName, cssFileName }` | not set; `formats` `['es', 'umd']`, or `['es', 'cjs']` with several entries ✅[^vite-build-options] | `formats` takes `'es'`, `'cjs'`, `'umd'`, `'iife'`; `name` is required when `formats` includes `'umd'` or `'iife'`; `fileName` defaults to the `package.json` `"name"`; `cssFileName` defaults to `fileName` when that is a string ✅[^vite-build-options] |
| `base` | `string` | `/` ✅[^vite-shared-options] | An absolute URL (Uniform Resource Locator) pathname (`/foo/`), a full URL, or `''` / `./` for embedded deployment ✅[^vite-shared-options] |
| `publicDir` | `string \| false` | `"public"` ✅[^vite-shared-options] | Copied to the root of `outDir` as-is, without transform; `false` disables the feature ✅[^vite-shared-options] |

### Rules a project must follow
| Rule | Applies when | What to do |
|---|---|---|
| Install the optional minifier | `build.minify` is `'esbuild'` or `'terser'`, or `build.cssMinify` is `'esbuild'` | Install esbuild or Terser; esbuild for `cssMinify: 'esbuild'` ✅[^vite-build-options] |
| Install the CSS preprocessor | Sass, Less or Stylus files are imported | No Vite plugin is needed, but the preprocessor itself must be installed ✅[^vite-features]; the package names are in `vite/build/css-and-static-assets.md` |
| Write `import.meta.env.BASE_URL` exactly as-is | Code builds URLs at runtime under a `base` | It is replaced statically, so `import.meta.env['BASE_URL']` won't work ✅[^vite-build] |
| A relative base needs `import.meta` | `base` is `./` or `''` | A relative base requires `import.meta` support ✅[^vite-build] |
| Give a variable dynamic import a bundlable shape | `import(\`./prefix-${foo}.js\`)` and similar | The path must start with `./`, `../` or `#`, end with a file extension, and give a file name pattern in its own directory (`./prefix-${foo}.js`, not `./${foo}.js`) ✅[^vite-features] |
| Pass literals to `import.meta.glob` | Any glob import | All its arguments must be literals ✅[^vite-features] |
| Serve the HTML with `Cache-Control: no-cache` | Every deploy | Otherwise the old assets will still be referenced ✅[^vite-build] |
| Terser for plugin-legacy | `@vitejs/plugin-legacy` is used | Install Terser, which the plugin minifies with ✅[^plugin-legacy] |
| No `modernTargets` while legacy chunks render | `@vitejs/plugin-legacy` with `renderLegacyChunks` not `false` | Do not set `modernTargets` ✅[^plugin-legacy] |
| Build before preview | Running `vite preview` | Run `vite build` first, so the build directory is up to date ✅[^vite-cli] |

## Lookup notes
- **`import.meta.env['BASE_URL']`.** The docs say it won't work ✅[^vite-build]; what vite 8.4.4 emitted for it in the lab is in Edge cases of `vite/build/production-build-pipeline.md`. Write the exact form anyway: only that one is documented.
- **Default browser list.** The build guide lists the default range as Chrome >=111, Edge >=111, Firefox >=114 and Safari >=16.4, with no iOS entry ✅[^vite-build]; the v8.4.4 source also includes `ios16.4` ✅[^vite-constants], so read the `build.target` row, not the guide's list. The Baseline date behind the default is an open conflict between two Rank 1 sources: see Edge cases in `vite/build/production-build-pipeline.md`.
- **`build.target` does not add polyfills**; see Edge cases in `vite/build/production-build-pipeline.md`.
- **Which browsers get plugin-legacy's legacy chunks.** The build guide says only browsers without native ESM (ECMAScript module) support load them ✅[^vite-build]. The plugin's README adds browsers with native ESM but without widely-available features (dynamic import, async generator, `import.meta.resolve`), which a runtime check sends to the legacy bundle, at the cost that the modern bundle is downloaded in all ESM browsers and throws in those without the features ✅[^plugin-legacy]. The README is the plugin's own documentation and describes both paths.
- **`vite preview` is not a production server:** "Do not use this as a production server as it's not designed for it" ✅[^vite-cli]. It serves `dist` at `http://localhost:4173` for a local check; deploy the `dist` folder to any platform instead ✅[^vite-deploy].
- **GitHub Pages.** For a project site at `https://<USERNAME>.github.io/<REPO>/`, set `base` to `'/<REPO>/'`; for the user root or a custom domain it stays `'/'`; the guide's workflow runs `npm ci` and `npm run build` and uploads `./dist` ✅[^vite-deploy].
- **Variable dynamic imports reach one level.** Variables only represent file names one level deep, so with `file` set to `'foo/bar'` the import fails; the shape rules exist because `import(foo)` would otherwise bundle everything in the file system ✅[^vite-features]. For deeper cases use the glob import, whose matches are lazy-loaded and split into separate chunks by default ✅[^vite-features].

## Takeaways
- Keep `build.minify` and `build.cssMinify` at their defaults unless you have measured a need; a named alternative must be installed. [rule-candidate]
- Set `Cache-Control: no-cache` on `index.html` in every deploy. [rule-candidate]
- Read the default browser list from the `build.target` row (it includes `ios16.4`), not from the build guide.
- Never serve production from `vite preview`; deploy `dist/` to a static host. [rule-candidate]
- Write new chunk configuration under `build.rolldownOptions.output.codeSplitting`, not `build.rollupOptions`.

## Verification status
- Verified: 59 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Building for Production](https://vite.dev/guide/build) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, `codeSplitting` row, rules (base, `Cache-Control`), Lookup notes (browser list, plugin-legacy). [^vite-build]
- [Build Options](https://vite.dev/config/build-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, the `build.*` rows, the minifier rule. [^vite-build-options]
- [Features](https://vite.dev/guide/features) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, rules (preprocessors, dynamic import, glob), Lookup notes (variable imports). [^vite-features]
- [Shared Options](https://vite.dev/config/shared-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, `base` and `publicDir` rows. [^vite-shared-options]
- [`packages/vite/src/node/constants.ts` at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/constants.ts) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: `build.target` default list, Lookup notes (browser list). [^vite-constants]
- [Command Line Interface](https://vite.dev/guide/cli) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, the preview rule, Lookup notes (preview). [^vite-cli]
- [Deploying a Static Site](https://vite.dev/guide/static-deploy) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Lookup notes (preview address, GitHub Pages). [^vite-deploy]
- [@vitejs/plugin-legacy README](https://github.com/vitejs/vite/blob/plugin-legacy@8.0.1/packages/plugin-legacy/README.md) — Vite project, plugin-legacy 8.0.1, 2026. Rank 1. Backs: plugin-legacy rules, Lookup notes (legacy chunks). [^plugin-legacy]
- [codeSplitting (OutputOptions)](https://rolldown.rs/reference/OutputOptions.codeSplitting) — Rolldown project, living, read 2026-12-16. Rank 1. Backs: `codeSplitting` row. [^rolldown-codesplitting]
- `vite/build/build-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/build/production-build-pipeline.md` — what the build does with these options.
- `vite/build/css-and-static-assets.md` — CSS and asset options in context.
- `vite/build/build-a-library.md` — `build.lib` step by step.
- `vite/build/build-deep-dive.md` — the Vite 7 to 8 renames and removals of these options.
