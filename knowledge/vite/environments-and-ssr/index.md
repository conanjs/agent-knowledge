---
schema: topic-index/v1
kind: subtopic
topic: vite/environments-and-ssr
last-updated: 2026-12-16
---

# Vite environments, SSR and the JavaScript API

How Vite 8 runs code outside the browser, read from vite.dev (shown as v8.4.2), the module-runner source and runtimes guide at tag v8.4.4, the `@vitejs/plugin-react` 6.3.0 README and the Cloudflare Vite plugin docs: environments and the Environment API's release-candidate status, dev environment kinds, module runners and their transports, per-environment plugins and the app build with `createBuilder`; server-side rendering (SSR) with middleware mode, `runner.import` versus `ssrLoadModule`, the two-build production path, the SSR manifest and the `ssr.*` options; backend integration through `.vite/manifest.json`; and the JavaScript API (`createServer`, `build`, `preview`, `resolveConfig`, `mergeConfig`, `loadConfigFromFile`, `loadEnv`, `transformWithOxc`, the module runner API). One SSR build with `ssr.noExternal: true` was also run with vite 8.4.4 (`vite/lab-setup.md`). Not covered: meta-frameworks built on these APIs, the plain dev server (`vite/dev-server/`), build options in general (`vite/build/`), config loading and `.env` files (`vite/configuration/`), the plugin API in general (`vite/plugins/`) and Vitest (`vite/vitest/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [environments-and-ssr-deep-dive.md](environments-and-ssr-deep-dive.md) | deep-dive | Environments, dev environment kinds, module runners and transports, the dev SSR flow, the two-build SSR path, backend integration, the JavaScript API, and the conflicts between Vite's own pages; synthesized into the four docs below | verified |
| [environments-and-module-runners.md](environments-and-module-runners.md) | concept | What an environment is, `client` and `ssr`, runnable versus fetchable environments, module runners and transports, per-environment plugins, the app build, and the API's status | verified |
| [server-side-rendering.md](server-side-rendering.md) | how-to | Middleware mode, `runner.import` in dev, moving off `ssrLoadModule`, client and server builds, the SSR manifest, `import.meta.env.SSR` and the `ssr.*` externals | verified |
| [backend-integration.md](backend-integration.md) | how-to | `build.manifest`, dev script tags and the React preamble, the manifest's keys, and production tags in the recommended order | verified |
| [javascript-api.md](javascript-api.md) | reference | `createServer`, `build`, `createBuilder`, `preview`, config and transform helpers, dev server members, and the module runner API with defaults | verified |

## References
- [Vite guide](https://vite.dev/guide/) — Vite project, living. Backs: subtopic scope.

## Related
- `vite/` — the topic index.
