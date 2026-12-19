---
schema: topic-index/v1
kind: subtopic
topic: vite/vitest
last-updated: 2026-12-16
---

# Vitest overview

Vitest 5 (5.1.2, which needs Vite >= 6.4.0 and Node.js >= 22.12.0; vitest.dev and the v5.1.2 docs read 2026-12-16), the test runner built on Vite: how it finds and merges its config with `vite.config`, how one Vite server transforms the test files and pool workers run them, isolation, test environments, `vi.mock` hoisting and factories, projects and the shared Vite server, the file-system module cache, coverage providers and browser mode, with each first-set option's type, default and effect. The config reuse, `vi.mock` hoisting and the default environment were also run once with vitest 5.1.2 (`vite/lab-setup.md`). An overview only, not Vitest in depth: not covered are every config option, reporters, snapshots, benchmarking, type testing, the UI, and Vite itself (see the sibling subtopics); the Vitest 4 to 5 changes are in the deep dive.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [vitest-deep-dive.md](vitest-deep-dive.md) | deep-dive | Config lookup, pools and isolation, environments, browser mode, projects, `vi.mock`, coverage, the module cache, the Vitest 4 to 5 changes, misconceptions and source conflicts; synthesized into the two docs below | verified |
| [how-vitest-runs-tests.md](how-vitest-runs-tests.md) | concept | What Vitest reuses from Vite, the main-thread Vite server, pool workers and isolation, environments, `vi.mock` hoisting, with a lab run; the isolation pitfall and source conflicts | verified |
| [vitest-config-essentials.md](vitest-config-essentials.md) | reference | Config file lookup and merge; `pool`, `isolate`, `maxWorkers`, `environment`, `projects`, coverage, `fsModuleCache` and browser mode with type, default and effect; project inheritance and server sharing | verified |

## References
- [Vite guide](https://vite.dev/guide/) — Vite project, living. Backs: subtopic scope.

## Related
- `vite/` — the topic index.
