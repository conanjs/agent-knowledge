---
schema: topic-index/v1
kind: subtopic
topic: vite/performance-and-troubleshooting
last-updated: 2026-12-16
---

# Vite performance and troubleshooting

Where Vite is slow or fails and what to do: the official performance guide's advice with the condition or hedge it comes with (browser setup, plugin hooks, import paths, barrel files, warm-up, profiling), the build times reported for Rolldown, and every troubleshooting-page failure with a fix except the white-screen and cross-drive-link entries (see `troubleshooting.md`, Scope), sorted by area as symptom, cause and fix. Covers Vite 8 (checked against 8.4.4 on 2026-12-16), with Vite 6 and 7 where the migration notes need them. Not covered here: how the dev server serves modules and pre-bundles dependencies (see `vite/dev-server/`), the build options themselves (see `vite/build/`), and upgrade notes between majors, which live in `vite/versions-and-migration.md`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [performance-and-troubleshooting-deep-dive.md](performance-and-troubleshooting-deep-dive.md) | deep-dive | The performance guide rule by rule, the troubleshooting page, the 5→6, 6→7 and 7→8 migrations, the support policy and the misconceptions met during an upgrade; synthesized into the two docs below and `vite/versions-and-migration.md` | verified |
| [dev-and-build-performance.md](dev-and-build-performance.md) | reference | Measuring tools, each piece of performance advice with its condition or hedge, and reported Rolldown build times | verified |
| [troubleshooting.md](troubleshooting.md) | reference | Symptom, cause and fix for CLI, config, dev-server, HMR, build, optimized-dependency and other failures | verified |

## References
- [Vite guide](https://vite.dev/guide/) — Vite project, living. Backs: subtopic scope.

## Related
- `vite/` — the topic index.
- `vite/versions-and-migration.md` — release lines and upgrades between majors.
