---
schema: topic-index/v1
kind: subtopic
topic: vite/dev-server
last-updated: 2026-12-16
---

# Vite dev server

How Vite 8's dev server serves an app, read from vite.dev (shown as v8.4.2) and the Vite source and docs at tag v8.4.4: native ES modules transformed on request and their HTTP caching, the module graph, dependency pre-bundling and its cache, hot module replacement (HMR) and the `import.meta.hot` API, and the `server.*` and `optimizeDeps` options with their security-relevant defaults. A pre-bundled dependency request, a virtual module request and two HMR edits were also run once with vite 8.4.4 (`vite/lab-setup.md`). Not covered: the opt-in `experimental.bundledDev` mode, the production build (see `vite/build/`), config loading (see `vite/configuration/`), the plugin API (see `vite/plugins/`) and the Environment API (see `vite/environments-and-ssr/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [dev-server-deep-dive.md](dev-server-deep-dive.md) | deep-dive | The dev server end to end: the two halves, the optimizer and its caches, the request pipeline, the module graph, HMR, options, practices, pitfalls and source conflicts; synthesized into the five docs below | verified |
| [how-the-dev-server-serves-modules.md](how-the-dev-server-serves-modules.md) | concept | One module request: the `304` check, resolve-load-transform, rewritten imports, `immutable` versus `no-cache`, the module graph and the request waterfall | verified |
| [dependency-pre-bundling.md](dependency-pre-bundling.md) | concept | Why dependencies are pre-bundled, the initial scan, the deps cache and what invalidates it, late discovery and its reload, linked packages | verified |
| [hot-module-replacement.md](hot-module-replacement.md) | concept | How an edit walks the module graph to a boundary or a full reload, circular imports, file-watching failures | verified |
| [import-meta-hot-api.md](import-meta-hot-api.md) | reference | Every `import.meta.hot` member, the built-in `vite:*` events, and the guard and string-literal rules | verified |
| [server-and-optimize-deps-options.md](server-and-optimize-deps-options.md) | reference | `server.*` and `optimizeDeps` options with type, default and effect, dev-server CLI flags, open conflicts and security advisories | verified |

## References
- [Vite guide](https://vite.dev/guide/) — Vite project, living. Backs: subtopic scope.

## Related
- `vite/` — the topic index.
