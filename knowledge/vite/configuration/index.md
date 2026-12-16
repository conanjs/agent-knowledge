---
schema: topic-index/v1
kind: subtopic
topic: vite/configuration
last-updated: 2026-12-16
---

# Vite configuration

How Vite 8 is configured (vite 8.4.4 source read at tag v8.4.4, vite.dev docs as published on 2026-12-16 at v8.4.2): how the config file is found, loaded (`bundle`, `native`, deprecated `runner`) and merged, the function form and `ConfigEnv`, the mode versus `NODE_ENV`, how `.env*` files are read and filtered into `import.meta.env`, `loadEnv`, `define`, HTML `%VAR%` replacement, typing `import.meta.env`, the shared options (`root`, `base`, `cacheDir`, `logLevel`, `input`, `tsconfig`), every `resolve.*` option, and what Vite does with TypeScript (transpile only). Env behaviour is backed by one vite 8.4.4 lab run (Windows 11 x64, Node.js 24.22.1). Not covered: plugin options (`vite/plugins/`), `server.*` and `optimizeDeps.*` (`vite/dev-server/`), `build.*` (`vite/build/`), environments and SSR (`vite/environments-and-ssr/`), and Vitest (`vite/vitest/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [configuration-deep-dive.md](configuration-deep-dive.md) | deep-dive | Config resolution step by step, env files, `import.meta.env`, `define`, shared and `resolve.*` options, TypeScript, misconceptions and docs-versus-source conflicts; synthesized into the three docs below | verified |
| [config-loading-and-modes.md](config-loading-and-modes.md) | concept | How the config file is found, loaded and merged, how the mode and `NODE_ENV` are chosen, how `.env*` files reach client code, with a lab run | verified |
| [env-variables-and-modes.md](env-variables-and-modes.md) | reference | Env file priority, `envDir`, `envPrefix`, `loadEnv`, `import.meta.env` keys, `NODE_ENV` per command, typing, `%VAR%` in HTML, `define` | verified |
| [shared-and-resolve-options.md](shared-and-resolve-options.md) | reference | `root`, `base`, `publicDir`, `cacheDir`, `logLevel`, `input`, `tsconfig`, every `resolve.*` option, what Vite reads from `tsconfig.json` | verified |

## References
- [Vite guide](https://vite.dev/guide/) — Vite project, living. Backs: subtopic scope.

## Related
- `vite/` — the topic index.
