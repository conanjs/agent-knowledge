---
schema: topic-index/v1
kind: topic
topic: vite
last-updated: 2026-12-16
---

# Vite

Vite 8, the frontend build tool: its dev server, its production build on Rolldown, configuration, the plugin API, environments and server-side rendering, performance and troubleshooting, and an overview of Vitest. Not covered: the JavaScript module system itself (see `javascript/modules/`), meta-frameworks built on Vite, and Vue (see `vue/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | A reading order in seven stages and a map of every vite.dev Guide, Config and Breaking Changes page to the doc that covers it | verified |
| [best-practices.md](best-practices.md) | reference | 38 numbered practices (`VB-1` to `VB-38`) for the dev server, configuration, build and deploy, plugins, SSR, upgrades and Vitest, each with its evidence | verified |
| [versions-and-migration.md](versions-and-migration.md) | reference | Release lines and support policy on 2026-12-16, Node.js floors, and the 5 → 6, 6 → 7 and 7 → 8 changes with what to do | verified |
| [lab-setup.md](lab-setup.md) | how-to | Run Vite 8 behaviours as small build and dev-server probes (vite 8.4.4, Node.js 24.22.1); the probes behind the lab-backed claims | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [dev-server/](dev-server/index.md) | Native ES modules on demand, dependency pre-bundling, the module graph, HMR |
| [build/](build/index.md) | Rolldown and Oxc, chunking, CSS, assets, library mode, targets |
| [configuration/](configuration/index.md) | Config file loading, modes, `.env`, `import.meta.env`, `define`, resolve options |
| [plugins/](plugins/index.md) | Hooks, ordering, `apply`, hook filters, virtual modules |
| [environments-and-ssr/](environments-and-ssr/index.md) | Environment API, module runners, SSR, backend integration, JavaScript API |
| [performance-and-troubleshooting/](performance-and-troubleshooting/index.md) | Dev and build performance, common failures |
| [vitest/](vitest/index.md) | Vitest 5 overview: config reuse and merge, pools and isolation, environments, `vi.mock`, coverage, browser mode |

## References
- [Vite documentation](https://vite.dev/) — Vite project, living. Backs: topic scope.
- [vitejs/vite](https://github.com/vitejs/vite) — Vite project, living. Backs: the source the docs cite.

## Related
- `javascript/modules/` — ES modules, which the dev server serves natively.
- `js-runtime/barrel-files.md` — why barrel files slow the dev server.
- `js-runtime/require-esm-and-cjs-interop.md` — CommonJS and ES module interop in Node.js.
- `bun/bundler/` — Bun's bundler and dev server, for comparison.
