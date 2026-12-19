---
schema: knowledge-doc/v1
type: reference
topic: vite/build
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; source constants at tag v8.4.4)", "Rolldown output.codeSplitting (added in v1.0.0-beta.60)", "@vitejs/plugin-legacy 8.0.1 README", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, build, css, postcss, css-modules, sass, lightningcss, assets, public-dir, inlining, base64, csp, fingerprinting]
derived-from: [vite/build/build-deep-dive.md]
ranked-sources: true
---

# CSS and static assets in a Vite 8 build

## Summary
**TL;DR:** In a Vite 8 build, PostCSS processes imported CSS (Cascading Style Sheets) and Lightning CSS minifies it ✅[^vite-features]. An imported asset gets a hashed file name, or is inlined as a base64 data URL (Uniform Resource Locator) when it is smaller than `build.assetsInlineLimit` (4 KiB, 4,096 bytes, by default) and is not a Git LFS (Large File Storage) placeholder; a file in `public/` is copied as-is under its own name ✅[^vite-assets][^vite-build-options]. In library mode every asset is inlined ✅[^vite-build-options].
**Use this when:** you choose between importing an asset and putting it in `public/`, an image comes out as a `data:` URL or is blocked by a Content Security Policy, you add Sass or CSS modules, or `?inline` on a CSS import does not do what you expected.
**Not this doc:** where CSS files and preloads sit in the whole build → `vite/build/production-build-pipeline.md`; the full option table → `vite/build/build-options.md`.

## Scope
CSS handling and static assets in `vite build` for Vite 8, from the Features, Static Asset Handling, Build Options and Shared Options pages read 2026-12-16 (navigation v8.4.2). A **hashed** file name carries a hash, as in `img.2d8efhg.png`; the rest of this knowledge base calls it a **fingerprinted** name. Not covered: `css.lightningcss` defaults, the default list of asset file types, and the dev server's handling.

## Catalog
### CSS
| Feature | How to use it | What the build does |
|---|---|---|
| PostCSS | A valid PostCSS config in the project | Applied automatically to all imported CSS; CSS minification runs after PostCSS and uses `build.cssTarget` ✅[^vite-features] |
| CSS modules | Name the file `*.module.css`; `.module` can precede a preprocessor extension, as in `style.module.scss` | Importing the file returns the module object ✅[^vite-features] |
| Preprocessors | `.scss`, `.sass`, `.less`, `.styl`, `.stylus`; install `sass-embedded` (recommended for performance) or `sass`, `less`, or `stylus` | No Vite plugin is needed, but the preprocessor itself must be installed ✅[^vite-features] |
| Minification | `build.cssMinify`: `'lightningcss'` (default), `'esbuild'` or a boolean; configured with `css.lightningcss` ✅[^vite-build-options] | Lightning CSS minifies CSS in production builds by default while PostCSS is still used for other CSS processing ✅[^vite-features]; `'esbuild'` needs esbuild installed ✅[^vite-build-options] |
| Lightning CSS for everything | `css.transformer: 'lightningcss'` (experimental) | Hands all CSS processing to Lightning CSS ✅[^vite-features] |
| `?inline` on a CSS import | `import css from './bar.css?inline'` | Returns the processed CSS string as the default export, and the styles are not injected into the page ✅[^vite-features] |
| CSS code splitting | `build.cssCodeSplit`: `true` by default, `false` by default with `build.lib` ✅[^vite-build-options] | `true`: one CSS file per async chunk, loaded with the chunk ✅[^vite-features]; `false`: all the project's CSS in a single file ✅[^vite-build-options] |

### Static assets
| How the asset is reached | Where it lands | URL in the built code |
|---|---|---|
| Imported or referenced (`import imgUrl from './img.png'`, CSS `url()`), at or above `build.assetsInlineLimit` | Part of the build's asset graph, written with a hashed file name ✅[^vite-assets] | `/src/img.png` in development becomes `/assets/img.2d8efhg.png` in the production build ✅[^vite-assets] |
| Imported or referenced, smaller than `build.assetsInlineLimit` (default `4096` bytes) | Not written as a separate file: inlined ✅[^vite-build-options] | A base64 data URL ✅[^vite-build-options] |
| Imported, a Git LFS placeholder, outside library mode | Excluded from inlining by default, whatever its size ✅[^vite-build-options] | A hashed file URL, as in the first row |
| Imported, with `build.lib` set | `build.assetsInlineLimit` is ignored: always inlined, regardless of file size or being a Git LFS placeholder ✅[^vite-build-options] | A base64 data URL |
| A file in `public/` (`publicDir`, default `"public"`; `false` disables it) | Copied to the root of `outDir` as-is, without transform ✅[^vite-shared-options], keeping the exact same file name without hashing ✅[^vite-assets] | The root-absolute path you write: `public/icon.png` is referenced as `/icon.png` ✅[^vite-assets] |
| `new URL(url, import.meta.url)` | The `url` string must be static for Vite to handle it; otherwise the code is left as is ✅[^vite-assets] | Rewritten only when static |
| ``new URL(`./dir/${name}.png`, import.meta.url).href`` | One static import per matching file (`import __img0png from './dir/img0.png'`, …), files in subdirectories not included ✅[^vite-assets] | Read from a lookup object keyed `'./dir/img0.png'`, … ✅[^vite-assets] |

The option's full type, its callback form and `0` to disable inlining: the `build.assetsInlineLimit` row of `vite/build/build-options.md`.

## Lookup notes
- **Content Security Policy (CSP).** Inlined assets are `data:` URIs, so allowing `data:` for directives such as `img-src` and `font-src`, or disabling inlining with `build.assetsInlineLimit: 0`, is necessary ✅[^vite-features]. Do not allow `data:` for `script-src`: it would allow injection of arbitrary scripts ✅[^vite-features]. In library mode the limit is ignored (table above), so there only the `data:` allowance is left.
- **Import or `public/`?** In general prefer importing assets unless you need the guarantees of the public directory ✅[^vite-assets]. A `public/` file keeps its name between builds, so a caching rule for fingerprinted files (`JB-N1`) cannot apply to it.
- **`?inline` differs by file type.** On a CSS import it gives a string of CSS, not a URL and not injected styles ✅[^vite-features]; use it on CSS only when you inject that string yourself.
- **Lab runs (two builds, vite 8.4.4: `app/` and `app2/`).** In `app/`, a 1-line SVG below the limit was inlined in the entry chunk as a backtick-quoted, URL-encoded string, `` `data:image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'… ``, not base64; an 8 KiB file imported with `?url` was written as `assets/big-mFbRyzGY.bin`; `public/robots.txt` landed as `dist/robots.txt` with no hash; and a `.module.css` class became `_card_13w65_1` ✅[^lab]. In `app2/`, a CSS file imported with `?inline` became the string `.x{color:green}` in the JavaScript, and no CSS file was emitted ✅[^lab]. So read "base64" in the table as the docs' wording: for SVG the data URL is URL-encoded.
- **`base` and asset URLs.** With `base` set, JavaScript-imported asset URLs and CSS `url()` references are adjusted during the build ✅[^vite-build]; a URL your code concatenates at runtime is not, see `vite/build/production-build-pipeline.md`.

## Takeaways
- Import the assets your code references; keep `public/` for files that must keep their exact name. [rule-candidate]
- Reference a `public/` file by its root-absolute path (`/icon.png`), never as `public/icon.png`. [rule-candidate]
- Under a strict CSP, either allow `data:` for `img-src` and `font-src` or set `build.assetsInlineLimit: 0` (application builds only); never allow `data:` for `script-src`. [rule-candidate]
- Keep `new URL(…, import.meta.url)` arguments static, or a template literal with a file name pattern.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Building for Production](https://vite.dev/guide/build) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Lookup notes (`base`). [^vite-build]
- [Build Options](https://vite.dev/config/build-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, minification and code-splitting rows, inlining rows. [^vite-build-options]
- [Features](https://vite.dev/guide/features) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, CSS rows, Lookup notes (CSP, `data:` in `script-src`, `?inline`). [^vite-features]
- [Static Asset Handling](https://vite.dev/guide/assets) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, hashed and `public/` rows, `new URL()` rows, Lookup notes (import or `public/`). [^vite-assets]
- [Shared Options](https://vite.dev/config/shared-options) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: `public/` row. [^vite-shared-options]
- `vite/build/build-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/build/production-build-pipeline.md` — CSS code splitting and preloading in the whole build.
- `vite/build/build-options.md` — every `build.*` option with type and default.
- `javascript/best-practices/browser-network-requests.md` — `JB-N1`, caching fingerprinted (hashed) assets as `immutable`.
