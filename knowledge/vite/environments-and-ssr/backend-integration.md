---
schema: knowledge-doc/v1
type: how-to
topic: vite/environments-and-ssr
status: verified
applies-to: ["Vite 8 (vite.dev docs read 2026-12-16, whose navigation shows v8.4.2; module-runner source and runtimes guide at tag v8.4.4)", "@vitejs/plugin-react 6.3.0 README", "Cloudflare Vite plugin docs read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, backend-integration, manifest, build-manifest, modulepreload, react-refresh, import-map]
derived-from: [vite/environments-and-ssr/environments-and-ssr-deep-dive.md]
ranked-sources: true
---

# Integrating Vite with a backend that renders the HTML

## Summary
**TL;DR:** Let the backend (Rails, Laravel or any server that renders its own HTML templates) keep rendering pages while Vite serves the JavaScript and CSS: in dev the template loads `/@vite/client` and the app entry straight from the Vite dev server; in production `build.manifest: true` writes `.vite/manifest.json`, and the backend turns the entry's manifest record into `<link>` and `<script>` tags ✅[^backend].
**Use this when:** a server-side framework in any language owns the HTML and you want Vite's dev server and hashed production assets behind it.
**Not this doc:** a Node.js server that renders the app itself → `vite/environments-and-ssr/server-side-rendering.md`; `build.manifest` among the other build options → `vite/build/build-options.md`.

## Goal & prerequisites
**End state:** the backend's page template includes the right tags in each mode: dev-server scripts in development, and hashed files read from the manifest in production.

- A Vite 8 project whose app entry is a JavaScript file (here `main.js`), not `index.html`.
- A backend whose templates can branch on development versus production and read a JSON (JavaScript Object Notation) file.
- The URL at which the Vite dev server runs (the guide uses `http://localhost:5173`) and the origin the browser uses for the backend.

## Steps
1. **Point Vite at the entry and turn on the manifest** in `vite.config.js` ✅[^backend]:
   ```js
   export default defineConfig({
     input: '/path/to/main.js',            // instead of the default .html entry
     server: { cors: { origin: 'http://my-backend.example.com' } }, // the backend's origin
     build: { manifest: true },            // writes .vite/manifest.json inside outDir
   })
   ```
   `server.cors.origin` is the origin the browser uses to reach the backend ✅[^backend]. The option's type and default are in `vite/dev-server/server-and-optimize-deps-options.md`.
2. **Import the module preload polyfill** at the beginning of the app entry, unless you disabled the polyfill ✅[^backend]:
   ```js
   import 'vite/modulepreload-polyfill'
   ```
3. **Development tags.** In the backend template's dev branch, load `/@vite/client` and the entry as module scripts from the Vite dev server ✅[^backend]:
   ```html
   <script type="module" src="http://localhost:5173/@vite/client"></script>
   <script type="module" src="http://localhost:5173/main.js"></script>
   ```
4. **Make assets load in dev.** For assets such as images, either proxy static asset requests from the backend to the Vite server, or set `server.origin` so generated asset URLs use that origin instead of a relative path ✅[^backend].
5. **With `@vitejs/plugin-react`, add the React refresh preamble** before the two scripts of step 3; the plugin cannot modify HTML the backend serves ✅[^backend]. The preamble is an inline module script that imports `/@react-refresh` from the dev server and sets `window.__vite_plugin_react_preamble_installed__ = true` ✅[^backend].
6. **Build.** `vite build` writes `.vite/manifest.json` next to the other asset files ✅[^backend].
7. **Read the manifest's shape.** It is a `Record<name, chunk>` of `ManifestChunk` objects whose only required field is `file` ✅[^backend]. Keys follow the chunk kind ✅[^backend]:

   | Chunk kind | Key | Example key from the guide's sample |
   |---|---|---|
   | Entry (`isEntry: true`) | Its `src` path relative to the project root | `views/foo.js`, `views/bar.js` |
   | Dynamic entry (`isDynamicEntry: true`) | Its `src` path relative to the project root | `baz.js` |
   | Non-entry chunk | The generated file's base name prefixed with `_` | `_shared-B7PI925R.js` |
   | Worker chunk | The generated file name prefixed with `_worker_` | (none in the sample) |

   In the guide's sample, `views/foo.js` has `file: "assets/foo-BRBmoGS9.js"`, `imports: ["_shared-B7PI925R.js"]` and `css: ["assets/foo-5UjPuW-k.css"]`, and `_shared-B7PI925R.js` has `file: "assets/shared-B7PI925R.js"` and `css: ["assets/shared-ChJ_j-JJ.css"]` ✅[^backend].
8. **Production tags.** For the entry, the backend writes, in the order the guide recommends for performance ✅[^backend]:
   - a stylesheet link for each file in the entry's `css`;
   - a stylesheet link for each `css` file of every chunk reached by following `imports` recursively;
   - the entry's `file` as `<script type="module">`;
   - optionally, a `<link rel="modulepreload">` for the `file` of each recursively imported JavaScript chunk.

   For `views/foo.js` in the sample that gives ✅[^backend]:
   ```html
   <link rel="stylesheet" href="assets/foo-5UjPuW-k.css" />          <!-- the entry's css -->
   <link rel="stylesheet" href="assets/shared-ChJ_j-JJ.css" />       <!-- css of the imported _shared chunk -->
   <script type="module" src="assets/foo-BRBmoGS9.js"></script>      <!-- the entry's file -->
   <link rel="modulepreload" href="assets/shared-B7PI925R.js" />     <!-- optional preload of _shared -->
   ```
   For `views/bar.js`, which has no CSS of its own, the guide lists only the shared stylesheet, the `bar` script and the optional preload of the shared chunk ✅[^backend].
9. **If you use the experimental `build.chunkImportMap`**, inject `importmap.json` as a `<script type="importmap">` before any `<script type="module">` or `<link rel="modulepreload">` ✅[^backend].

## Verify
| Command | Expected |
|---|---|
| `npx vite build` then `ls <outDir>/.vite` | `manifest.json` ✅[^backend] |
| Read the entry's record, for example with `node -p "require('./dist/.vite/manifest.json')['main.js']"` for the default `outDir` and a `main.js` at the project root | An object with `file` set to the hashed entry file and `isEntry: true`, keyed by the entry's path relative to the project root ✅[^backend] |
| Open a backend page in dev and list the network requests | `@vite/client` and `main.js` load from the Vite dev server's URL ✅[^backend] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Images and other assets fail to load in dev | Neither a proxy to the Vite server nor `server.origin` is set, and the guide says one of them is needed for assets such as images to load properly ✅[^backend] | Proxy static asset requests to the Vite server, or set `server.origin` ✅[^backend] |
| With `@vitejs/plugin-react` behind the backend, the page lacks the React refresh preamble | The plugin cannot inject its preamble into HTML the backend serves ✅[^backend] | Add the inline preamble of step 5 before the dev scripts ✅[^backend]. A Node.js SSR (server-side rendering) app that skips `transformIndexHtml` can instead import `@vitejs/plugin-react/preamble` from its client entry ✅[^plugin-react]; the two pages cover different setups |
| `manifest.json` is not at the root of `outDir` | Vite writes it to `.vite/manifest.json` inside `outDir` ✅[^backend] | Read `<outDir>/.vite/manifest.json` |
| The template calls `importedChunks(manifest, name)` and the function does not exist | The guide's template uses that helper for illustration; Vite does not provide it ✅[^backend] | Write it in the backend's language: follow `imports` recursively from the entry, as in step 8 |
| A Vite plugin needs the manifest but `build.manifest` is off | Not a problem in a `buildApp` hook: once an environment is built, its manifest is on `environment.manifest` regardless of `build.manifest` ✅[^env-frameworks] | Read `environment.manifest` in the plugin |

## Takeaways
- Generate tags from `.vite/manifest.json`, never from hard-coded hashed file names. [rule-candidate]
- Follow `imports` recursively when collecting CSS for an entry, so shared chunks' stylesheets are not missed. [rule-candidate]
- Put the React refresh preamble before `@vite/client` and the entry when `@vitejs/plugin-react` runs behind a backend.

## Verification status
- Verified: 27 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Backend Integration](https://vite.dev/guide/backend-integration) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Summary, Steps 1–9, Verify, Troubleshooting (assets, preamble, manifest path, `importedChunks`). [^backend]
- [Environment API for Frameworks](https://vite.dev/guide/api-environment-frameworks) — Vite project, Vite 8 docs, read 2026-12-16. Rank 1. Backs: Troubleshooting (`environment.manifest`). [^env-frameworks]
- [@vitejs/plugin-react README](https://github.com/vitejs/vite-plugin-react/blob/plugin-react@6.3.0/packages/plugin-react/README.md) — Vite project, plugin-react 6.3.0, 2026. Rank 1. Backs: Troubleshooting (the `preamble` import). [^plugin-react]
- `vite/environments-and-ssr/environments-and-ssr-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/build/build-options.md` — `build.manifest` and the other build options.
- `vite/environments-and-ssr/server-side-rendering.md` — when a Node.js server renders the app instead.
- `vite/build/production-build-pipeline.md` — how chunks, CSS files and preload come out of the build.
- `javascript/best-practices/browser-loading-and-delivery.md` — module preload and loading order in the browser.
