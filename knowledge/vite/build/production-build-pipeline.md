---
schema: knowledge-doc/v1
type: concept
topic: vite/build
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; source constants at tag v8.4.4)", "Rolldown output.codeSplitting (added in v1.0.0-beta.60)", "@vitejs/plugin-legacy 8.0.1 README", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, build, rolldown, oxc, lightningcss, postcss, code-splitting, chunks, modulepreload, base, deploy]
derived-from: [vite/build/build-deep-dive.md]
ranked-sources: true
---

# The Vite 8 production build pipeline

## Summary
**TL;DR:** By default `vite build` takes `<root>/index.html` as its entry and produces an application bundle that a static hosting service can serve ✅[^vite-build]. In Vite 8, Rolldown bundles the code and Oxc-based tools transform and minify the JavaScript, in place of esbuild and Rollup ✅[^vite-migration]. Rolldown cuts the code into chunks by fixed rules ✅[^rolldown-auto]; Vite then adds preload links, one CSS (Cascading Style Sheets) file per async chunk, and URLs (Uniform Resource Locators) rewritten to the public base path ✅[^vite-features][^vite-build].
**Use this when:** you need to know which tool does which job in a Vite 8 production build, why the built page loads chunks and `<link>` tags you never wrote, or why users see import errors after a redeploy.
**Not this doc:** every option's type and default → `vite/build/build-options.md`; CSS processing and asset URLs → `vite/build/css-and-static-assets.md`; library builds → `vite/build/build-a-library.md`; Vite 7 to 8 migration traps → `vite/build/build-deep-dive.md` §6.2.

## Problem
Before Vite 8, esbuild handled fast compilation during development and Rollup handled production bundling, chunking and optimization, which meant two plugin systems and glue code to keep the two pipelines in sync ✅[^vite8-announce]. Vite 8 ships with Rolldown as its single, unified bundler, and Vite, Rolldown and Oxc (the compiler) form one toolchain ✅[^vite8-announce], so knowledge of "what esbuild does in the build" is out of date. The output also surprises people who do not know the mechanism: the page fetches chunks no source file names, the CSS arrives as several files, URLs change when `base` changes, and after a redeploy some users hit import errors for files that no longer exist.

## Mental model
**Analogy:** a print shop. Vite is the manager who takes the order (`index.html` and the config) and packs the box. Rolldown is the press that cuts the job into booklets (chunks). Oxc is the typesetter who rewrites the text for the readers' devices (the browser target) and trims the margins (minification); Lightning CSS trims the stylesheets. Files in `public/` are pre-printed leaflets dropped into the box unchanged.

**Artifact:** the source of the lab app `app2/` that the Worked example builds, with `base: '/repo/'` in `vite.config.js` ✅[^lab]:
```js
// src/main.js (the script index.html loads)
import inlineCss from './x.css?inline'
console.log(inlineCss, import.meta.env.BASE_URL, import.meta.env['BASE_URL'])
document.onclick = async () => { (await import('./a.js')).a(); (await import('./b.js')).b() }

// src/a.js
import { s } from './shared.js'; export const a = () => console.log('A', s)

// src/b.js
import { s } from './shared.js'; export const b = () => console.log('B', s)

// src/shared.js
export const s = 'shared-' + Math.random()
```

## How it works
**Six actors:**
- **Vite** — its job: run the build from the entry HTML (HyperText Markup Language) file to the output folder, via `vite build` and the config file.
- **Oxc Transformer** — its job: lower JavaScript syntax to `build.target`, via the target transform ✅[^vite-migration][^vite-build-options].
- **Rolldown** — its job: bundle the modules and split them into chunks, via its automatic code splitting ✅[^vite-migration][^rolldown-auto].
- **PostCSS** — its job: process imported CSS, via the project's PostCSS config ✅[^vite-features].
- **Lightning CSS** — its job: minify CSS in production builds, via `build.cssMinify`, whose default is `'lightningcss'` ✅[^vite-features][^vite-build-options].
- **Oxc Minifier** — its job: minify the JavaScript, via `build.minify`, whose default is `'oxc'` for the client build ✅[^vite-migration][^vite-build-options].

esbuild is no longer used directly by Vite and is now an optional dependency ✅[^vite-migration]; it, or Terser, must be installed when `build.minify` is `'esbuild'` or `'terser'` ✅[^vite-build-options].

```
BUILD TIME (local, no network)
  <root>/index.html ──▶ Vite reads the entry and the config
        │
        ▼
  Oxc Transformer ── lowers JavaScript syntax to build.target (warns on what it cannot transpile)
        │
        ▼
  Rolldown ── automatic code splitting
        │       initial chunk  ◀ configured inputs
        │       dynamic chunks ◀ each import()
        │       common chunks  ◀ modules statically imported by 2+ entries
        ├── Vite + PostCSS: CSS of each async chunk ──▶ its own .css file ──▶ Lightning CSS minifies
        ├── Vite: <link rel="modulepreload"> in the HTML; a preload step inside each import()
        ├── Vite: asset URLs, CSS url() and HTML asset references rewritten to `base`
        ▼
  Oxc Minifier ── minifies JavaScript
        ▼
  Vite ── copies public/ as-is ──▶ dist/
═══════════════════ deploy: dist/ goes to a static host ═══════════════════
RUN TIME (browser, over the network)
  index.html ──▶ entry chunk + modulepreload links ──▶ import() fetches a dynamic chunk,
                 its common chunks in parallel, and its CSS file
```

1. **Vite (local):**
   - Takes `<root>/index.html` as the entry by default ✅[^vite-build].
   - Writes to `build.outDir`, `dist` by default ✅[^vite-build-options].
2. **Oxc Transformer (local):** performs the target transform, and the build outputs a warning when the code contains features that Oxc cannot safely transpile ✅[^vite-build-options].
3. **Rolldown (local):**
   - Automatic code splitting is not controllable: it runs by fixed rules ✅[^rolldown-auto].
   - Modules connected statically (`import … from`, `require(…)`) are combined into an entry chunk: initial chunks come from the configured inputs, dynamic chunks from dynamic imports, whose code is loaded on demand and is not put together with its importer ✅[^rolldown-auto].
   - A module statically imported by at least two different entries goes into a separate common chunk ✅[^rolldown-auto].
   - To configure the split, Vite's guide points to `build.rolldownOptions.output.codeSplitting` ✅[^vite-build]; its values are in `vite/build/build-options.md`.
4. **Vite and PostCSS (local), the CSS:**
   - A valid PostCSS config is applied automatically to all imported CSS, and CSS minification runs after PostCSS, using `build.cssTarget` ✅[^vite-features].
   - Vite extracts the CSS used by the modules of an async chunk into a separate file, loads it by a `<link>` tag when the chunk loads, and evaluates the chunk only after the CSS has loaded, to avoid FOUC (a flash of unstyled content) ✅[^vite-features].
5. **Vite (local), preloading:**
   - In the built HTML it generates `<link rel="modulepreload">` directives for entry chunks and their direct imports ✅[^vite-features].
   - It rewrites code-split dynamic `import()` calls with a preload step that traces all direct imports, regardless of import depth ✅[^vite-features].
   - It computes the list of chunks to preload for each dynamic import; by default it loads them by an absolute path that includes the base, and with a relative base (`''` or `./`) it uses `import.meta.url` at runtime ✅[^vite-build-options].
   - By default it injects a module preload polyfill into the proxy module of each `index.html` entry ✅[^vite-build-options].
6. **Vite (local), the base path:** with `base` set, JavaScript-imported asset URLs, CSS `url()` references and asset references in `.html` files are all adjusted during the build; a URL concatenated at runtime is the exception, and for it you can use `import.meta.env.BASE_URL` ✅[^vite-build].
7. **Oxc Minifier (local):** the default minifier, which the docs put at 30 ~ 90x faster than Terser with only 0.5 ~ 2% worse compression ✅[^vite-build-options].
8. **Vite (local):** copies `publicDir` into `outDir` (`build.copyPublicDir`, default `true`) ✅[^vite-build-options], as-is and without transform ✅[^vite-shared-options]. Imported assets instead get hashed file names, or are inlined as base64 data URLs when smaller than `build.assetsInlineLimit` and not a Git LFS (Large File Storage) placeholder ✅[^vite-assets][^vite-build-options]; see `vite/build/css-and-static-assets.md`.
9. **Browser (network, after deploy):** so, at run time, the browser loads the entry chunk and the preloaded files; a dynamic `import()` then fetches its chunk together with what the preload list names.

## Worked example
Two lab builds with `npx vite build`, vite 8.4.4 on Windows 11 x64 with Node.js 24.22.1, otherwise default options ✅[^lab]: `app2/`, the Artifact, for chunks, preloading and the base; and `app/` (`build.manifest: true`), whose `src/main.js` dynamically imports `src/page.js`, which imports `./page.css`, for the CSS of an async chunk.

1. **Rolldown (`app2/`):** the output was the entry `assets/index-YzQWa_OZ.js`, the dynamic chunks `assets/a-D-Fk3oui.js` and `assets/b-DwDPIa9x.js`, and a common chunk `assets/shared-DN5zWZXn.js` ✅[^lab]. That is How it works 3: `a.js` and `b.js` are reached only by `import()`, so each becomes a dynamic chunk, and a dynamic chunk is also an entry chunk ✅[^rolldown-auto]; `shared.js`, statically imported by both, therefore goes into a common chunk.
2. **Vite, preload (`app2/`):** the entry holds the preload map `__vite__mapDeps`, listing `["assets/a-D-Fk3oui.js","assets/shared-DN5zWZXn.js","assets/b-DwDPIa9x.js"]` ✅[^lab]. The common chunk is on that list, so it can be requested together with A: without the preload step the browser must request and parse A before it learns that A also needs the common chunk, an extra round trip (`Entry ---> A ---> C`); with it, `Entry ---> (A + C)` ✅[^vite-features].
3. **Vite, base (`app2/`):** the built `index.html` loads the entry from `/repo/assets/index-YzQWa_OZ.js`, and `import.meta.env.BASE_URL` in `main.js` became `` `/repo/` `` ✅[^lab]. What the bracket form `import.meta.env['BASE_URL']` became is in Edge cases.
4. **Vite, CSS (`app/`):** the page chunk `assets/page-BKidM7qL.js` got its own CSS file, `assets/page-BCd0ilYV.css`, next to the entry's `assets/index-Cr6sE6_x.css`; `dist/.vite/manifest.json` lists `index.html` with `dynamicImports: ["src/page.js"]` and `src/page.js` with `css: ["assets/page-BCd0ilYV.css"]`; and the entry's preload map for the page is `["assets/page-BKidM7qL.js","assets/page-BCd0ilYV.css"]` ✅[^lab]. So the async chunk's CSS is a separate file fetched with the chunk, the extraction of How it works 4.
5. **Result:** in `app2/`, a click fetches A and the common chunk in one round of parallel requests instead of two sequential ones; in `app/`, it fetches the page chunk and its CSS file together (our reading of steps 2 and 4).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A redeploy deletes the previous build's assets | A user still running the old code can hit an import error for a deleted chunk; Vite emits `vite:preloadError` when it fails to load a dynamic import, and `event.preventDefault()` stops the error being thrown (the guide's example reloads the page) ✅[^vite-build] | The new deployment removed files the old code still imports; set `Cache-Control: no-cache` on the HTML file too, otherwise the old assets will still be referenced ✅[^vite-build] |
| Manual code splitting (an object in `output.codeSplitting`) | It can change the application's behaviour if side effects run before the corresponding modules are used; `output.strictExecutionOrder` preserves source execution order at a bundle-size cost ✅[^rolldown-codesplitting] | So a module can end up in a chunk that loads, and runs its side effects, earlier than under the automatic rules |
| `output.codeSplitting: false` | All dynamic imports are inlined into a single bundle ✅[^rolldown-codesplitting] | So no dynamic or common chunks exist to preload |
| A target browser lacks a runtime API (not syntax) | It stays missing: by default Vite only handles syntax transforms and does not cover polyfills ✅[^vite-build] | The guide points to an on-demand polyfill service, or to `@vitejs/plugin-legacy`, which generates legacy chunks and the matching polyfills ✅[^vite-build] |
| A URL concatenated at runtime, with `base` set | Not adjusted by the build ✅[^vite-build] | `import.meta.env.BASE_URL` is replaced statically, so it must appear exactly as-is (`import.meta.env['BASE_URL']` won't work) ✅[^vite-build] |
| `import.meta.env['BASE_URL']` with vite 8.4.4 | In the lab (`app2/`, `base: '/repo/'`) it compiled to ``{BASE_URL:`/repo/`,DEV:!1,MODE:`production`,PROD:!0,SSR:!1}.BASE_URL``: the build inlined the whole `import.meta.env` object, so the expression still evaluates to `/repo/` ✅[^lab] | So the bracket form happened to work in this version, but the docs promise only the exact form ✅[^vite-build]; do not rely on it |
| IIFE (immediately invoked function expression) or UMD (Universal Module Definition) browser build on a page with `<base href>` | The HTML `<base href>` can change where relative asset URLs resolve ✅[^vite-build] | So such a build depends on the HTML of the page that loads it |
| Relative base (`''` or `./`) | Preload paths use `import.meta.url` at runtime ✅[^vite-build-options] | A relative base requires `import.meta` support ✅[^vite-build] |
| ⚖️ open conflict: the Baseline date behind the default `build.target` | The build options page (Rank 1) says the default targets Baseline Widely Available as of 2026-01-01 for this major ✅[^vite-build-options]; the comment on the constant in the v8.4.4 source (Rank 1) says Baseline Widely Available on 2025-05-01 ✅[^vite-constants] | Two Rank 1 sources disagree and none settles it; the browser list (`chrome111`, `edge111`, `firefox114`, `safari16.4`, `ios16.4`) is the same in both ✅[^vite-build-options][^vite-constants] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `build.minify: 'oxc'` (default) | 30 ~ 90x faster than Terser ✅[^vite-build-options] | 0.5 ~ 2% worse compression ✅[^vite-build-options] |
| `build.minify: 'terser'` | The tighter compression of that comparison | Terser must be installed ✅[^vite-build-options]; slower by the same factor |
| `build.cssCodeSplit: true` (default) | Each async chunk loads only its own CSS, with no FOUC ✅[^vite-features] | More CSS files |
| `build.cssCodeSplit: false` | All the project's CSS in a single file ✅[^vite-build-options] | So that file also holds the CSS of chunks the page has not loaded |

## Takeaways
- Serve `index.html` with `Cache-Control: no-cache` and handle `vite:preloadError` (for example by reloading the page), so a redeploy does not break open tabs. [rule-candidate]
- Leave chunking to Rolldown's automatic rules unless you need a specific group; with manual groups, check side-effect order or set `output.strictExecutionOrder`.
- Build runtime URLs from `import.meta.env.BASE_URL`, written exactly as-is. [rule-candidate]
- `build.target` lowers syntax only; add the polyfills a target browser needs yourself or through `@vitejs/plugin-legacy`.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Building for Production](https://vite.dev/guide/build) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, How it works 1, 3, 6, Edge cases (redeploy, polyfills, base, relative base). [^vite-build]
- [Build Options](https://vite.dev/config/build-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: actors, How it works 1, 2, 5, 7, 8, Edge cases (relative base, Baseline date), Trade-offs. [^vite-build-options]
- [Migration from v7](https://vite.dev/guide/migration) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, actors, esbuild optional. [^vite-migration]
- [Features](https://vite.dev/guide/features) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, PostCSS and Lightning CSS actors, How it works 4, 5, Worked example 2, Trade-offs. [^vite-features]
- [Static Asset Handling](https://vite.dev/guide/assets) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: How it works 8. [^vite-assets]
- [Shared Options](https://vite.dev/config/shared-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: How it works 8. [^vite-shared-options]
- [`packages/vite/src/node/constants.ts` at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/constants.ts) — Vite project, tag v8.4.4, 2026. Rank 1. Backs: Edge cases (Baseline date, browser list). [^vite-constants]
- [Vite 8.0 is out!](https://vite.dev/blog/announcing-vite8) — Vite project, 2026-03-12. Rank 1. Backs: Problem. [^vite8-announce]
- [codeSplitting (OutputOptions)](https://rolldown.rs/reference/OutputOptions.codeSplitting) — Rolldown project, living, read 2026-12-16. Rank 1. Backs: Edge cases (manual splitting, `false`). [^rolldown-codesplitting]
- [Automatic Code Splitting](https://rolldown.rs/in-depth/automatic-code-splitting) — Rolldown project, living, read 2026-12-16. Rank 1. Backs: Summary, Rolldown actor, How it works 3, Worked example 1. [^rolldown-auto]
- `vite/build/build-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/build/build-options.md` — the options this pipeline reads, with types and defaults.
- `vite/build/css-and-static-assets.md` — CSS processing and asset URLs in detail.
- `vite/build/build-a-library.md` — the same pipeline in library mode.
- `vite/build/build-deep-dive.md` — the full narrative, the measured build times and the Vite 7 to 8 migration traps.
- `javascript/best-practices/browser-network-requests.md` — `JB-N1`, caching fingerprinted assets as `immutable`.
