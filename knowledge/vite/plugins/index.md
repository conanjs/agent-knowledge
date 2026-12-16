---
schema: topic-index/v1
kind: subtopic
topic: vite/plugins
last-updated: 2026-12-16
---

# Vite plugin API

How Vite 8 plugins work, read from vite.dev (shown as v8.4.2), the Vite source at tag v8.4.4, rolldown.rs for Rolldown 1.x, and `@vitejs/plugin-react` 6.3.0 and `@vitejs/plugin-vue` 6.1.1 as examples: the plugin object and its options (`enforce`, `apply`, `applyToEnvironment`), the Rolldown hooks Vite calls in dev and build, Vite's own hooks, plugin and hook order, hook filters, virtual modules, plugin-to-browser messages, and which Rollup or Rolldown plugins work in Vite 8. Plugin order, `apply`, a filtered `transform`, a virtual module and the how-to's plugin were also run once with vite 8.4.4 (`vite/lab-setup.md`). Not covered: the Environment API itself (see `vite/environments-and-ssr/`), HMR beyond the plugin hooks (see `vite/dev-server/`), and Rolldown's output and chunking options (see `vite/build/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [plugin-api-deep-dive.md](plugin-api-deep-dive.md) | deep-dive | The whole plugin API: hooks, ordering in docs and source, filters, virtual modules, compatibility, official plugins and pitfalls; synthesized into the four docs below | verified |
| [plugin-hooks-and-order.md](plugin-hooks-and-order.md) | reference | Plugin fields, resolved plugin order, per-hook `order`, filter properties, hook kinds, which Rolldown hooks run in dev, and every Vite specific hook | verified |
| [write-a-vite-plugin.md](write-a-vite-plugin.md) | how-to | A factory with a virtual module, a filtered `transform`, dev-only middleware and browser messages; checking it with vite-plugin-inspect; a troubleshooting table | verified |
| [virtual-modules-and-hook-filters.md](virtual-modules-and-hook-filters.md) | concept | Why `virtual:` ids resolve to `\0` ids, how a filter lets Rolldown skip JavaScript hooks, and their edge cases | verified |
| [rollup-plugin-compatibility.md](rollup-plugin-compatibility.md) | reference | Which Rollup or Rolldown plugins work in Vite 8, removed hooks, changed behaviour, `build.rolldownOptions.plugins` and naming | verified |

## References
- [Vite guide](https://vite.dev/guide/) — Vite project, living. Backs: subtopic scope.

## Related
- `vite/` — the topic index.
