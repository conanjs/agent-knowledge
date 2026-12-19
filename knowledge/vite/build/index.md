---
schema: topic-index/v1
kind: subtopic
topic: vite/build
last-updated: 2026-12-16
---

# Vite production build

What `vite build` does in Vite 8 (docs read 2026-12-16 at v8.4.2, default target constants at tag v8.4.4): Rolldown as the bundler with Oxc transforms and minification, Lightning CSS and PostCSS, automatic and manual code splitting, module preload, CSS code splitting, static assets and the public directory, the `base` path, the `build.*` options with their defaults, library mode, `vite preview` and `@vitejs/plugin-legacy`. Covered from the official docs and source; chunking, preload, assets, `?inline` CSS, `base` and library output were also built once with vite 8.4.4 (`vite/lab-setup.md`). Not covered: the dev server (`vite/dev-server/`), the plugin API (`vite/plugins/`), SSR builds (`vite/environments-and-ssr/`), and the Vite 7 to 8 migration traps, which the deep dive holds for the topic-level migration doc.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [build-deep-dive.md](build-deep-dive.md) | deep-dive | The actors, chunks, preload, CSS, assets, options, library mode, migration traps and source conflicts; synthesized into the four docs below | verified |
| [production-build-pipeline.md](production-build-pipeline.md) | concept | Which tool does what from `index.html` to `dist/`, chunk kinds, preload, CSS code splitting, `base` rewriting, and the redeploy failure | verified |
| [build-options.md](build-options.md) | reference | `build.*`, `base` and `publicDir` with type, default and effect, and the rules a project must follow | verified |
| [css-and-static-assets.md](css-and-static-assets.md) | reference | PostCSS, CSS modules, preprocessors, Lightning CSS, `?inline`; hashed, inlined and `public/` assets, `new URL()` | verified |
| [build-a-library.md](build-a-library.md) | how-to | Library mode with `build.lib`, externals and globals, `package.json`, the CSS file, checking `dist/` | verified |

## References
- [Vite guide](https://vite.dev/guide/) — Vite project, living. Backs: subtopic scope.

## Related
- `vite/` — the topic index.
