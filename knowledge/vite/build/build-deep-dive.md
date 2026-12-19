---
schema: deep-dive/v1
topic: vite/build
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; source constants at tag v8.4.4)", "Rolldown output.codeSplitting (added in v1.0.0-beta.60)", "@vitejs/plugin-legacy 8.0.1 README"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vite/build/production-build-pipeline.md, on: 2026-12-16 }
  - { path: vite/build/build-options.md, on: 2026-12-16 }
  - { path: vite/build/css-and-static-assets.md, on: 2026-12-16 }
  - { path: vite/build/build-a-library.md, on: 2026-12-16 }
  - { path: vite/versions-and-migration.md, on: 2026-12-16 }
tags: [vite, vite-8, build, rolldown, oxc, lightningcss, chunks, code-splitting, assets, library-mode, plugin-legacy, deploy]
ranked-sources: true
---

# The Vite 8 production build (`vite build`), from `index.html` to `dist/`

## Summary

**TL;DR:** `vite build` takes `<root>/index.html` as its entry and produces an application bundle that a static hosting service can serve ✅[^vite-build]. In Vite 8, Rolldown and Oxc-based tools do the work that esbuild and Rollup did in Vite 7 ✅[^vite-migration]. What changed for existing configs (chunk grouping, the esbuild options, some Rollup plugin hooks) is in §6.1 and §6.2, and the ten common misconceptions, such as "`build.target` adds polyfills", are refuted in §6.1.

**Use this when:** you configure or debug a Vite 8 production build: browser targets, minifiers, chunk splitting, CSS and asset output, the public base path, library mode, `vite preview`, or a migration of the build from Vite 7.

**Depth:** the build's actors and what each replaced; how chunks, preload links, CSS files and assets are produced; worked examples (asset URLs, `new URL()`, async chunk preload, a library build, a vendor chunk, a sub-path deploy, measured build times); the `build.*` options in scope with type and default, and the rules a user must follow; Vite 7 to 8 migration traps, misconceptions and the conflicts between Vite's own pages. Not covered: the dev server, configuration loading and env files, the plugin API, SSR (server-side rendering) and the Environment API, performance tuning (see Related).

## 1. Mental model

**The problem.** Before Vite 8, esbuild handled fast compilation during development and Rollup handled production bundling, chunking and optimization, which meant two plugin systems and glue code to keep the two pipelines in sync ✅[^vite8-announce].

**The thesis.** Vite 8 ships with Rolldown as its single, unified, Rust-based bundler, and Vite (the build tool), Rolldown (the bundler) and Oxc (the compiler) form one toolchain ✅[^vite8-announce].

**Analogy.** Think of a print shop. Vite is the manager who takes the order (`index.html` and the config). Rolldown is the press that cuts the job into signatures (chunks). Oxc is the typesetter who rewrites the text for the readers' devices (the browser target) and trims the margins (minification); Lightning CSS does the same for the stylesheets. Files in `public/` are pre-printed leaflets dropped into the box as they are.

**Concrete artifact.** The library build of §4.4: one config, two output files (`dist/my-lib.js` and `dist/my-lib.umd.cjs`) printed with their sizes.

**Scope.** The client production build and library mode. The dev server, `.env` files, the plugin API and SSR builds have their own subtopics (Related).

## 2. Concept architecture

### 2.1 The actors

| Actor | Role in `vite build` |
|---|---|
| Rolldown | The bundler: Vite 8 uses Rolldown and Oxc-based tools instead of esbuild and Rollup ✅[^vite-migration] |
| Oxc Transformer | Lowers JavaScript syntax to `build.target`: Oxc is now used for JavaScript transformation instead of esbuild ✅[^vite-migration][^vite-build-options] |
| Oxc Minifier | The JavaScript minifier, now used instead of esbuild ✅[^vite-migration] |
| Lightning CSS, PostCSS | Lightning CSS minifies CSS in production builds by default while PostCSS is still used for other CSS processing; `css.transformer: 'lightningcss'` (experimental) hands all CSS processing to Lightning CSS ✅[^vite-features] |
| esbuild | No longer used directly by Vite; now an optional dependency ✅[^vite-migration]. Terser is also opt-in (§5.2) |

### 2.2 The output

- **Chunks.** Rolldown's automatic code splitting makes entry chunks: initial chunks from the configured inputs and dynamic chunks from dynamic imports; a module statically imported by at least two different entries goes into a separate common chunk ✅[^rolldown-auto].
- **Hashed assets and public files.** Imported or referenced assets are part of the build's asset graph and get hashed file names, while the files of `public/` are copied as-is to the root of the `dist` directory ✅[^vite-assets]. "Hashed" is what the rest of this knowledge base calls a fingerprinted file name.
- **CSS files** per async chunk (§3.4), the built **HTML** with its preload links (§3.3), and an optional **manifest** (`build.manifest`, §5.1).

## 3. How it works

### 3.1 The pipeline

1. **Entry.** `<root>/index.html` by default (TL;DR); the output folder is `build.outDir` (§5.1).
2. **Transform.** The target transform is performed with Oxc Transformer, and the build outputs a warning when the code contains features that Oxc cannot safely transpile ✅[^vite-build-options].
3. **Bundle and split** (§3.2), with preload code (§3.3), CSS files (§3.4) and rewritten asset URLs (§3.5).
4. **Minify.** The default is Oxc Minifier, which the docs put at 30 ~ 90x faster than Terser with only 0.5 ~ 2% worse compression ✅[^vite-build-options].
5. **Copy `public/`** into the output folder (`build.copyPublicDir`, §5.1).

### 3.2 Chunking

Rolldown's automatic code splitting is not controllable: it runs by fixed rules, combining modules connected statically (`import … from`, `require(…)`) into an entry chunk, and making a dynamic chunk for a dynamic import, since dynamically imported code is loaded on demand and is not put together with its importer ✅[^rolldown-auto].

To configure how chunks are split, Vite's guide points to `build.rolldownOptions.output.codeSplitting` ✅[^vite-build]. That Rolldown option is `true` by default (automatic code splitting); `false` inlines all dynamic imports into a single bundle; an object is an advanced manual code splitting configuration ✅[^rolldown-codesplitting].

### 3.3 Preload

- In the built HTML, Vite generates `<link rel="modulepreload">` directives for entry chunks and their direct imports, and it rewrites code-split dynamic `import()` calls with a preload step, tracing all direct imports regardless of import depth ✅[^vite-features] (example in §4.3).
- Vite computes the list of chunks to preload for each dynamic import; by default it loads them by an absolute path that includes the base, and with a relative base (`''` or `./`) it uses `import.meta.url` at runtime ✅[^vite-build-options].
- By default a module preload polyfill is injected into the proxy module of each `index.html` entry ✅[^vite-build-options].

### 3.4 CSS

- A valid PostCSS config in the project is applied automatically to all imported CSS, and CSS minification runs after PostCSS using `build.cssTarget` ✅[^vite-features].
- A file ending in `.module.css` is a CSS modules file whose import returns the module object, and `.module` can precede a preprocessor extension, as in `style.module.scss` ✅[^vite-features].
- CSS code splitting: Vite extracts the CSS used by the modules of an async chunk into a separate file, loads it by a `<link>` tag when the chunk loads, and evaluates the chunk only after the CSS has loaded, to avoid FOUC (a flash of unstyled content) ✅[^vite-features].

### 3.5 Assets and the base path

With `base` set, JS-imported asset URLs, CSS `url()` references and asset references in `.html` files are all adjusted to it during the build; a URL concatenated at runtime is the exception and uses `import.meta.env.BASE_URL` ✅[^vite-build].

## 4. Worked examples

### 4.1 An imported image

```js
import imgUrl from './img.png'
document.getElementById('hero-img').src = imgUrl
```

`imgUrl` is `/src/img.png` during development and becomes `/assets/img.2d8efhg.png` in the production build ✅[^vite-assets]. (Below `build.assetsInlineLimit`, §5.1, it would be a base64 data URL instead.)

### 4.2 `new URL()` with a template literal

For ``new URL(`./dir/${name}.png`, import.meta.url).href``, which does not include files in subdirectories, Vite emits a static import per matching file (`import __img0png from './dir/img0.png'`, …) and a lookup object keyed `'./dir/img0.png'`, … that the `new URL()` call reads ✅[^vite-assets].

### 4.3 Async chunk A that needs common chunk C

Unoptimized, the browser must request and parse A before it learns it also needs C, an extra round trip (`Entry ---> A ---> C`); with Vite's preload step, C is fetched in parallel when A is requested (`Entry ---> (A + C)`) ✅[^vite-features].

### 4.4 A library build

```js
// vite.config.js (single entry), from Vite's guide
build: {
  lib: { entry: resolve(import.meta.dirname, 'lib/main.js'), name: 'MyLib', fileName: 'my-lib' },
  rolldownOptions: { external: ['vue'], output: { globals: { vue: 'Vue' } } },
}
```

`vite build` prints `dist/my-lib.js 0.08 kB / gzip: 0.07 kB` and `dist/my-lib.umd.cjs 0.30 kB / gzip: 0.16 kB` ✅[^vite-build]. The recommended `package.json` has `"type": "module"`, `"files": ["dist"]` and `"exports": { ".": { "import": "./dist/my-lib.js", "require": "./dist/my-lib.umd.cjs" } }` ✅[^vite-build].

### 4.5 A vendor chunk

Rolldown's basic vendor chunk example sets `output.codeSplitting` to `{ minSize: 20000, groups: [{ name: 'vendor', test: /node_modules/ }] }` ✅[^rolldown-codesplitting]. In Vite the same object goes under `build.rolldownOptions.output` (§3.2).

### 4.6 A project site on GitHub Pages

For `https://<USERNAME>.github.io/<REPO>/`, set `base` to `'/<REPO>/'`; for the user root or a custom domain it stays `'/'`, the default, and the guide's workflow runs `npm ci`, `npm run build` and uploads `./dist` ✅[^vite-deploy].

### 4.7 Measured build times

- Mercedes-Benz.io, testing several teams' codebases while Rolldown was still in development, measured average build-time cuts of 23% with Rolldown alone (up to 33%), 25% with Sass-Embedded added (up to 33%) and 34% with Lightning CSS also added (up to 38%) ✅[^mbio].
- The Vite 8 announcement lists reports from the `rolldown-vite` preview and beta: Linear's production build from 46s to 6s, Ramp 57% less build time, Beehiiv 64% less ✅[^vite8-announce].

## 5. Reference & invariants

### 5.1 Options

| Option | Type · default | What it does |
|---|---|---|
| `build.target` | `string \| string[]` · `'baseline-widely-available'` | An ES version (`es2015`), a browser with version (`chrome58`) or an array; `'esnext'` assumes native dynamic imports and transpiles minimally; at tag v8.4.4 the default is `chrome111`, `edge111`, `firefox114`, `safari16.4`, `ios16.4` ✅[^vite-build-options][^vite-constants] |
| `build.minify` | `boolean \| 'oxc' \| 'terser' \| 'esbuild'` · `'oxc'` for client build, `false` for SSR build | `false` disables minification; `'esbuild'` is deprecated; in lib mode the `'es'` format keeps its whitespace, since removing it would remove pure annotations and break tree-shaking ✅[^vite-build-options] |
| `build.cssMinify` | `boolean \| 'lightningcss' \| 'esbuild'` · `'lightningcss'`, but `false` if `build.minify` is disabled for client build | Overrides CSS minification separately from `build.minify`; configured with `css.lightningcss` ✅[^vite-build-options] |
| `build.cssCodeSplit` | `boolean` · `true`, `false` by default with `build.lib` | `false` extracts all the project's CSS into a single file ✅[^vite-build-options] |
| `build.assetsInlineLimit` | `number \| (filePath, content) => boolean \| undefined` · `4096` (4 KiB) | Smaller imported or referenced assets are inlined as base64 URLs; `0` disables inlining; a callback returns a boolean to opt in or out, or nothing for the default logic ✅[^vite-build-options] |
| `build.modulePreload` | `boolean \| { polyfill?, resolveDependencies? }` · `{ polyfill: true }` | `{ polyfill: false }` disables the polyfill, which does not apply to library mode; with a non-HTML custom entry via `build.rolldownOptions.input` it is necessary to `import 'vite/modulepreload-polyfill'` in that entry ✅[^vite-build-options] |
| `build.outDir`, `build.assetsDir`, `build.emptyOutDir`, `build.copyPublicDir` | `dist` (relative to the root) · `assets` (relative to `outDir`, not used in library mode) · `true` if `outDir` is inside the root · `true` | Vite empties `outDir` on build when it is inside the root and warns when it is outside; setting `emptyOutDir` explicitly suppresses the warning; `copyPublicDir` copies `publicDir` into `outDir` ✅[^vite-build-options] |
| `build.sourcemap`, `build.manifest` | `boolean \| 'inline' \| 'hidden'` · `false`; `boolean \| string` · `false` | `true` writes a separate source map file, `'inline'` appends it as a data URI, `'hidden'` is `true` without the sourcemap comments; the manifest maps non-hashed asset file names to hashed ones, at `.vite/manifest.json` for `true` ✅[^vite-build-options] |
| `build.chunkSizeWarningLimit` | `number` (kB) · `500` | Compared against the uncompressed chunk size, as JavaScript size relates to execution time ✅[^vite-build-options] |
| `build.rolldownOptions` (`build.rollupOptions`) | `RolldownOptions` | Merged with Vite's internal Rolldown options; unless set, `preserveEntrySignatures` is `false` for client builds, `'strict'` for library builds and `'allow-extension'` for SSR builds; `build.rollupOptions` is a deprecated alias ✅[^vite-build-options] |
| `build.lib` | `{ entry, name, formats, fileName, cssFileName }` · formats `['es', 'umd']`, or `['es', 'cjs']` with multiple entries | `formats` takes `'es'`, `'cjs'`, `'umd'`, `'iife'`; `name` is required when `formats` includes `'umd'` or `'iife'`; `fileName` defaults to the `package.json` `"name"`; `cssFileName` defaults to `fileName` when that is a string ✅[^vite-build-options] |
| `base`, `publicDir` | `string` · `/`; `string \| false` · `"public"` | `base` takes an absolute URL pathname (`/foo/`), a full URL, or `''` / `./` for embedded deployment; `publicDir` is copied to the root of `outDir` as-is without transform, and `false` disables it ✅[^vite-shared-options] |

### 5.2 Rules a user must follow

- **Optional minifiers.** esbuild or Terser must be installed when `build.minify` is `'esbuild'` or `'terser'`, and esbuild must be installed when `build.cssMinify` is `'esbuild'` ✅[^vite-build-options].
- **Preprocessors.** Vite needs no plugin for `.scss`, `.sass`, `.less`, `.styl` and `.stylus`, but the preprocessor itself must be installed (`sass-embedded`, recommended for performance, or `sass`; `less`; `stylus`) ✅[^vite-features].
- **Assets.** You should always reference a public asset by its root-absolute path (`public/icon.png` as `/icon.png`); in general prefer importing assets unless you need the guarantees of the public directory; and a `new URL(url, import.meta.url)` string must be static, otherwise Vite leaves the code as is ✅[^vite-assets].
- **Base path.** `import.meta.env.BASE_URL` is replaced statically, so it must appear exactly as-is (`import.meta.env['BASE_URL']` won't work), and a relative base (`./` or `''`) requires `import.meta` support ✅[^vite-build].
- **Dynamic import with variables.** To be bundled, the import must start with `./`, `../` or `#`, end with a file extension, and give a file name pattern in its own directory (`./prefix-${foo}.js`, not `./${foo}.js`); all `import.meta.glob` arguments must be literals ✅[^vite-features].
- **Redeploys.** Set `Cache-Control: no-cache` on the HTML file, otherwise the old assets will still be referenced ✅[^vite-build].
- **Libraries.** Externalize every dependency you do not want bundled into the library (for example `vue` or `react`); without `"type": "module"` in `package.json`, `.js` becomes `.mjs` and `.cjs` becomes `.js` ✅[^vite-build].
- **plugin-legacy.** Terser must be installed, because the plugin minifies with it, and `modernTargets` should not be set unless `renderLegacyChunks` is `false` ✅[^plugin-legacy].
- **Preview.** Run `vite build` before `vite preview` so the build directory is up to date ✅[^vite-cli].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

**"Files in `public/` are processed and hashed like the rest."** Wrong: the public directory is for files that must keep the exact same file name, without hashing, and they are copied to the root of `dist` as-is ✅[^vite-assets]. Harm: the name never changes between builds, so the caching rule for fingerprinted files (`JB-N1`, Related) cannot apply to it, and a path written `public/icon.png` does not match where the file lands. Instead: import what your code references, and follow the path rule in §5.2.

**"`build.target` adds the polyfills the target browsers need."** Wrong: by default Vite only handles syntax transforms and does not cover polyfills; the guide points to an on-demand polyfill service, or to `@vitejs/plugin-legacy`, which generates legacy chunks and the matching ES language feature polyfills ✅[^vite-build]. Harm: a runtime API that a target browser lacks stays missing in the output. Instead: add polyfills yourself or through the plugin.

**"`vite preview` can serve the site in production."** Wrong: "Do not use this as a production server as it's not designed for it" ✅[^vite-cli]. Harm, as the docs put it: it was not designed for production. Instead: deploy the `dist` folder to any platform, and use `vite preview`, which serves `dist` at `http://localhost:4173`, to check the build locally ✅[^vite-deploy].

**"Any `import()` with a variable path is bundled and split."** Wrong: variables only represent file names one level deep, so with `file` set to `'foo/bar'` the import would fail, and the bundling rules (§5.2) exist because `import(foo)` would otherwise bundle everything in the file system ✅[^vite-features]. Instead: for more advanced cases use the glob import, whose matches are lazy-loaded and split into separate chunks by default ✅[^vite-features].

**"The inline limit applies the same way to every build."** Wrong: with `build.lib` set, `build.assetsInlineLimit` is ignored and assets are always inlined, regardless of file size or being a Git LFS (Large File Storage) placeholder, while in other builds Git LFS placeholders are excluded from inlining ✅[^vite-build-options]. Harm: under a Content Security Policy, inlined assets are `data:` URIs, so allowing `data:` for directives such as `img-src` and `font-src`, or disabling inlining with `build.assetsInlineLimit: 0`, is necessary ✅[^vite-features].

**"`?inline` means a base64 data URL for any file."** Wrong for CSS: on a CSS import, `?inline` returns the processed CSS string as the default export and the styles are not injected into the page ✅[^vite-features]. Harm: code that expects the styles applied, or a URL, gets a string. Instead: use `?inline` on CSS only when you inject the string yourself.

**"`base` only changes the HTML."** Wrong: it also adjusts JS-imported asset URLs and CSS `url()` references (§3.5), but not URLs your code concatenates at runtime. Harm: such URLs miss the base unless built from `import.meta.env.BASE_URL` written exactly as-is (§5.2). In IIFE (immediately invoked function expression) or UMD (Universal Module Definition) browser builds, an HTML `<base href>` can also change where relative asset URLs resolve ✅[^vite-build].

**"Rollup plugins work the same under Rolldown."** Wrong for plugins that touch the bundle object: assigning to `bundle[foo]` is not supported (use `this.emitFile()`), the reference is not shared across hooks, and `structuredClone(bundle)` errors with `DataCloneError` (clone `{ ...bundle }` instead) ✅[^vite-migration]. Harm: such plugins throw or lose their changes.

**"Rollup hooks run the same under Rolldown."** Wrong: all parallel hooks in Rollup work as sequential hooks, and the `shouldTransformCachedModule`, `resolveImportMeta` and `renderDynamicImport` hooks are not supported by Rolldown and no longer by Vite ✅[^vite-migration]. Harm: a plugin that relies on them stops working.

**"Every Rollup output option carries over."** Wrong: `build.rollupOptions.output.format: 'system'` and `'amd'` are not supported by Rolldown and no longer by Vite ✅[^vite-migration]. Harm: a build that emits those formats has no Vite 8 equivalent.

### 6.2 Vite 7 to 8 migration traps

- **Chunk grouping.** The object form of `output.manualChunks` is not supported anymore and the function form is deprecated, in favour of Rolldown's `codeSplitting` ✅[^vite-migration]. Manual code splitting can change the application's behaviour if side effects run before the corresponding modules are used; `output.strictExecutionOrder` preserves source execution order at a bundle-size cost ✅[^rolldown-codesplitting].
- **Renamed and no-op options.** `build.rollupOptions` and `worker.rollupOptions` are renamed to `rolldownOptions` and will be removed in the future, and `build.commonjsOptions` is now a no-op ✅[^vite-migration].
- **esbuild options.** The `esbuild` option is converted to `oxc` automatically, but `esbuild.banner` and `esbuild.footer` need a custom plugin with a transform hook, `esbuild.supported` is not supported by Oxc, and the Oxc transformer does not lower native decorators (the guide's workaround is Babel or SWC) ✅[^vite-migration].
- **CommonJS interop.** A default import from a CommonJS module is now `module.exports` when the importer is `.mjs` or `.mts`, its closest `package.json` has `"type": "module"`, or the module's `module.exports.__esModule` is not `true`, otherwise `module.exports.default`; this may break code, and the deprecated `legacy.inconsistentCjsInterop: true` temporarily restores the previous behaviour ✅[^vite-migration].
- **Output and targets.** `import.meta.url` is no longer polyfilled in UMD and IIFE output and is replaced with `undefined` by default; passing the same browser with several versions to `build.target` now errors; transforming to ES5 and below with plugin-legacy is not supported ✅[^vite-migration].

### 6.3 Failures

- **Import error after a redeploy.** When a new deployment deletes the old assets, a user still on the old code can hit an import error for a deleted chunk; Vite emits `vite:preloadError` when it fails to load a dynamic import, and `event.preventDefault()` stops the error being thrown (the guide's example reloads the page) ✅[^vite-build]. Pair it with the `Cache-Control` rule in §5.2.

### 6.4 Conflicts between sources

- **"Rollup preset" in library mode.** The build guide's Library Mode section still says `vite build` "uses a Rollup preset" for libraries ✅[^vite-build]. It is stale: the migration guide says Vite 8 uses Rolldown instead of Rollup, and the build options page sets Rolldown's `preserveEntrySignatures` for library builds (§2.1, §5.1). The features page's "Rollup often generates common chunks" (§4.3's source) is stale in the same way.
- **The default browser list.** The build guide lists the default range as Chrome >=111, Edge >=111, Firefox >=114 and Safari >=16.4 ✅[^vite-build], with no iOS entry; the v8.4.4 source settles it: the default also includes `ios16.4` (§5.1).
- **Which browsers get plugin-legacy's legacy chunks.** The build guide says the legacy chunks load only in browsers without native ESM (ECMAScript module) support ✅[^vite-build]. The plugin's README adds browsers with native ESM but without widely-available features (dynamic import, async generator, `import.meta.resolve`), which a runtime check sends to the legacy bundle, at the cost that the modern bundle is downloaded in all ESM browsers and throws in those without the features ✅[^plugin-legacy]. The README, the plugin's own documentation, describes both paths.
- ⚖️ open conflict — **the Baseline date behind the default target.** The build options page (Rank 1) says the default targets Baseline Widely Available as of 2026-01-01 for this major ✅[^vite-build-options]. The comment on the constant in the v8.4.4 source (Rank 1) says "Baseline Widely Available on 2025-05-01" ✅[^vite-constants]. The browser list is the same in both.

## References

- [Building for Production](https://vite.dev/guide/build) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: entry and static bundle, browser compatibility and polyfills, base and relative base, chunking option, `vite:preloadError` and redeploys, library mode. [^vite-build]
- [Build Options](https://vite.dev/config/build-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: the `build.*` options, types and defaults; Oxc Transformer and Minifier; preload computation. [^vite-build-options]
- [Migration from v7](https://vite.dev/guide/migration) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: what Rolldown and Oxc replaced, deprecations and removals, Rolldown plugin differences. [^vite-migration]
- [Features](https://vite.dev/guide/features) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: PostCSS, CSS modules, preprocessors, Lightning CSS, `?inline` on CSS, dynamic import and glob import rules, build optimizations, CSP `data:`. [^vite-features]
- [Static Asset Handling](https://vite.dev/guide/assets) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: asset URLs and hashing, `public/`, `new URL()`. [^vite-assets]
- [Shared Options](https://vite.dev/config/shared-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: `base`, `publicDir`. [^vite-shared-options]
- [`packages/vite/src/node/constants.ts` at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/constants.ts) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: the default target list and its Baseline comment. [^vite-constants]
- [Command Line Interface](https://vite.dev/guide/cli) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: `vite preview`. [^vite-cli]
- [Deploying a Static Site](https://vite.dev/guide/static-deploy) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: preview address, deploying `dist`, GitHub Pages base and workflow. [^vite-deploy]
- [Vite 8.0 is out!](https://vite.dev/blog/announcing-vite8) — Vite project, 2026-03-12. Rank 1. Backs: the two-bundler history, Rolldown as the single bundler, the Vite/Rolldown/Oxc toolchain, reported build times. [^vite8-announce]
- [@vitejs/plugin-legacy README](https://github.com/vitejs/vite/blob/plugin-legacy@8.0.1/packages/plugin-legacy/README.md) — Vite project, plugin-legacy 8.0.1, 2026. Rank 1. Backs: Terser requirement, `modernTargets`, the runtime check and its drawbacks. [^plugin-legacy]
- [codeSplitting (OutputOptions)](https://rolldown.rs/reference/OutputOptions.codeSplitting) — Rolldown project, living, read 2026-12-16. Rank 1. Backs: `output.codeSplitting` values, the vendor example, the side-effect order warning. [^rolldown-codesplitting]
- [Automatic Code Splitting](https://rolldown.rs/in-depth/automatic-code-splitting) — Rolldown project, living, read 2026-12-16. Rank 1. Backs: entry, initial, dynamic and common chunks. [^rolldown-auto]
- [How can modern tooling save Mercedes-Benz.io engineering time?](https://www.mercedes-benz.io/blog/2025-05-16-how-can-modern-tooling-save-mercedes-benz-io-engineering-time) — Mercedes-Benz.io engineering blog, 2025-05-16. Rank 4. Backs: measured build-time cuts with Rolldown, Sass-Embedded and Lightning CSS. [^mbio]

## Related

- [The production build pipeline](production-build-pipeline.md): which tool does which job, chunks, CSS and preloading, with the lab builds.
- [Build options](build-options.md): the `build.*` options, `base` and `publicDir` as lookup tables, and the rules that go with them.
- [CSS and static assets](css-and-static-assets.md): CSS processing, asset inlining, hashed names and `public/`.
- [Build a library](build-a-library.md): library mode step by step.
- [Versions and migration](../versions-and-migration.md): the Vite 7 to 8 changes.
- [Vite topic index](../index.md) and the sibling subtopics: [dev server](../dev-server/index.md), [configuration](../configuration/index.md), [plugins](../plugins/index.md), [environments and SSR](../environments-and-ssr/index.md), [performance and troubleshooting](../performance-and-troubleshooting/index.md).
- [ES modules](../../javascript/modules/es-modules.md): `import()` and `import.meta.url` as language features.
- [Browser loading and delivery](../../javascript/best-practices/browser-loading-and-delivery.md): `JB-L6`, loading route-only code on demand; bundlers, chunks and tree shaking.
- [Browser network requests](../../javascript/best-practices/browser-network-requests.md): `JB-N1`, caching fingerprinted (hashed) assets as `immutable`.
- [Barrel files](../../js-runtime/barrel-files.md): barrels and tree shaking.
- [`bun build`](../../bun/bundler/bun-build.md): Bun's bundler, for comparison.
