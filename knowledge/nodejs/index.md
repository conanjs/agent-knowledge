---
schema: topic-index/v1
kind: topic
topic: nodejs
last-updated: 2026-12-19
---

# Node.js: building and structuring services

Node.js as a platform for services: how a service with several business areas is laid out, checked and run. The runtime itself (event loop, modules, type stripping, the test runner) is under `js-runtime/` and `javascript/node/`; the NestJS framework is under `nestjs/`. This topic also keeps a how-to on pnpm's approval of dependency build scripts and one legacy note on Node.js version managers and package managers on Windows.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [pnpm-dependency-build-approval.md](pnpm-dependency-build-approval.md) | how-to | pnpm 11 and later runs a dependency's build script only when `allowBuilds` approves it; fixing `ERR_PNPM_IGNORED_BUILDS` (`strictDepBuilds`), the placeholders pnpm writes, the settings removed in v11 | verified |
| [node-nvm-corepack-pnpm-yarn-architecture.md](node-nvm-corepack-pnpm-yarn-architecture.md) | legacy | How typing `pnpm`, `yarn` or `npm` reaches a real executable on Windows: nvm's proxy and link layer, corepack's per-project versions, shims | — |

## Subtopics
| Subtopic | Summary |
|---|---|
| [express-service/](express-service/index.md) | One Node.js service in TypeScript with plain Express 5 and several business areas: folder layout and boundary checks (ESLint, dependency-cruiser, project references, workspace packages), day-one steps, HTTP, WebSocket, an external API client, a worker, the transactional outbox with Redis Streams, configuration; a deep dive and five typed docs from one lab |

## References
- [About this documentation](https://nodejs.org/docs/latest-v24.x/api/documentation.html) — Node.js project, v24. Backs: topic scope.
- [Express](https://expressjs.com/) — Express project, living. Backs: the framework of the `express-service/` subtopic.

## Related
- `js-runtime/` — Node.js runtime behaviour: type stripping, the test runner, module interop, promises.
- `javascript/node/` and `javascript/best-practices/` — Node.js services and performance practices.
- `nestjs/` — the NestJS framework.
- `software-design/architecture-styles/` — architecture styles without a language.
