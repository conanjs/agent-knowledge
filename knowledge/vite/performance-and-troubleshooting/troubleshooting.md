---
schema: knowledge-doc/v1
type: reference
topic: vite/performance-and-troubleshooting
status: verified
applies-to: ["vite 8.x (checked against 8.4.4)", "vite 7.x and 6.x (migration sections)", "rolldown-vite 7.x (gradual migration)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, troubleshooting, errors, hmr, dependency-pre-bundling, commonjs, file-watcher, wsl2, dynamic-import]
derived-from: [vite/performance-and-troubleshooting/performance-and-troubleshooting-deep-dive.md]
ranked-sources: true
---

# Vite error messages and failures: symptom, cause, fix

## Summary
**TL;DR:** Vite's troubleshooting page names, for each common failure, the message you see, its cause and a fix ✅[^trouble]. Most of them come from operating-system limits (file descriptors, file watchers), the dependency optimizer's cache, module-format and letter-case mismatches, or the browser and network; this doc sorts them by area into tables. Two specifics: in Vite 8 the default import from a CommonJS module follows new conditions ✅[^mig8], and `vite --force` is a documented fix in two cases only: after linking or unlinking a local package ✅[^trouble], and, with the browser cache disabled, after editing a dependency locally to debug it ✅[^prebundle].
**Use this when:** `vite`, `vite build` or the built site fails with a message below, HMR (hot module replacement) does a full reload or nothing at all, or pre-bundled dependencies look stale.
**Not this doc:** slow but working setups → `vite/performance-and-troubleshooting/dev-and-build-performance.md`; upgrade breakages between majors → `vite/versions-and-migration.md`; how HMR decides on a full reload → `vite/dev-server/hot-module-replacement.md`; when the optimizer cache is rebuilt → `vite/dev-server/dependency-pre-bundling.md`.

## Scope
Every entry of Vite's Troubleshooting page that gives a fix, read 2026-12-16 (docs navigation v8.4.2, package 8.4.4), plus the WSL2 note of the Server Options page, the local-edit procedure of the Dependency Pre-Bundling page, and a link to the CommonJS default-import rule of the 7→8 migration guide. Abbreviations: ESM = ECMAScript module (`import`/`export`), CJS = CommonJS (`require`/`module.exports`), WSL2 = Windows Subsystem for Linux 2, CORS = cross-origin resource sharing, SSL = Secure Sockets Layer (a certificate for HTTPS), CVE = Common Vulnerabilities and Exposures (a public security-flaw ID). Not covered: the page's cross-drive-link and white-screen entries, and the Rollup troubleshooting guide it points to.

## Catalog
### CLI (command-line interface)
| Symptom | Cause | Fix |
|---|---|---|
| `Error: Cannot find module 'C:\foo\bar&baz\vite\bin\vite.js'` | The project path contains `&`, which does not work with npm on Windows ✅[^trouble] | Switch to another package manager (pnpm, yarn) or remove `&` from the path ✅[^trouble] |

### Config
| Symptom | Cause | Fix |
|---|---|---|
| `Error [ERR_REQUIRE_ESM]` or `This package is ESM only but it was tried to load by require` while loading the config | An ESM-only package is imported by `require` ✅[^trouble] | The page recommends converting the config to ESM: add `"type": "module"` to the nearest `package.json`, or rename it to `vite.config.mjs` / `vite.config.mts` ✅[^trouble] |

### Dev server
| Symptom | Cause | Fix |
|---|---|---|
| Requests stall forever (Linux) | File descriptor and inotify limits: Vite does not bundle most files, so the browser requests many ✅[^trouble] | Raise the limits, for example `ulimit -Sn 10000`, `sysctl fs.inotify.max_queued_events=16384`, `fs.inotify.max_user_instances=8192`, `fs.inotify.max_user_watches=524288`, then restart the browser ✅[^trouble] |
| `Error: ENOSPC: System limit for number of file watchers reached` (Linux) | Too many files for the file watcher limit, around 8,192-10,000 by default ✅[^trouble] | Raise `fs.inotify.max_user_watches` (for example 524288), exclude folders with `server.watch.ignored`, or use `server.watch.usePolling`, which uses more CPU (central processing unit) ✅[^trouble] |
| Network requests stop loading | With a self-signed SSL certificate, Chrome ignores the caching directives Vite relies on ✅[^trouble] | Use a trusted certificate ✅[^trouble] |
| `Server responded with status code 431` | Node.js limits request header size to mitigate CVE-2018-12121 ✅[^trouble] | Reduce the header size (for example delete a long cookie) or use `--max-http-header-size` ✅[^trouble] |
| Requests stall in a Dev Container or with VS Code (Visual Studio Code) port forwarding | VS Code port forwarding does not support IPv6 ✅[^trouble] | Set `server.host` to `127.0.0.1` ✅[^trouble] |
| `Error: EISDIR: illegal operation on a directory, watch ...` | The file system does not support file system events, for example a VirtualBox shared folder ✅[^trouble] | Enable `server.watch.usePolling`, which leads to high CPU use ✅[^trouble] |

### HMR
| Symptom | Cause | Fix |
|---|---|---|
| A change is detected but HMR does not work | The file is imported with a different letter case (`'./Foo.js'` for `src/foo.js`) ✅[^trouble] | Fix the import's case ✅[^trouble] |
| No change is detected on WSL2 | WSL2 does not report edits made by Windows applications ✅[^server] | Edit with WSL2 applications and move the project off the Windows filesystem (recommended), or set `server.watch.usePolling: true`, at high CPU use ✅[^server] |
| A full reload happens instead of HMR | The update is not handled by Vite or a plugin, or it is handled inside a circular dependency, where a full reload recovers the execution order ✅[^trouble] | Break the loop; `vite --debug hmr` logs the circular dependency path ✅[^trouble] |

### Build
| Symptom | Cause | Fix |
|---|---|---|
| CORS error when opening the built HTML | It was opened with the `file://` protocol ✅[^trouble] | Open it over http, most easily with `npx vite preview` ✅[^trouble] |
| `ENOENT: no such file or directory` or `Module not found` | Developed on a case-insensitive file system (Windows, macOS), built on a case-sensitive one (Linux) ✅[^trouble] | Make the imports' letter case correct ✅[^trouble] |
| `TypeError: Failed to fetch dynamically imported module` after a deploy | Version skew: cached HTML references chunks the new deployment deleted ✅[^trouble] | Keep the previous deployment's chunks for a while, use a service worker, prefetch dynamic chunks, or reload the page on a failed dynamic import ✅[^trouble]; the `vite:preloadError` event for that → `vite/build/production-build-pipeline.md` |
| `TypeError: Failed to fetch dynamically imported module`, no deploy involved | Poor network conditions, or browser extensions (such as ad-blockers) blocking requests ✅[^trouble] | Against extensions, the page says it might be possible to work around them by choosing a different chunk name with `build.rolldownOptions.output.chunkFileNames`; it is a workaround, not a fix ✅[^trouble] |

### Optimized dependencies
| Symptom | Cause | Fix |
|---|---|---|
| Outdated pre-bundled dependencies after linking or unlinking a local package | The optimizer's hash is built from the package lock, the patches applied to dependencies and the config options that affect bundling of `node_modules`, so `npm link` does not change it, while an npm override does ✅[^trouble] | Force re-optimization with `vite --force` on the next start; the page recommends overrides instead ✅[^trouble] |
| Local edits to a dependency, made to debug it, do not show up | Pre-bundled dependencies are cached on disk in `node_modules/.vite` and, through HTTP headers, in the browser ✅[^prebundle]; both caches in detail → `vite/dev-server/dependency-pre-bundling.md` (Edge cases) | Temporarily disable the browser cache, restart the dev server with `--force`, and reload the page ✅[^prebundle] |

### Others
| Symptom | Cause | Fix |
|---|---|---|
| `Module "fs" has been externalized for browser compatibility` | Vite does not polyfill Node.js modules ✅[^trouble] | Avoid Node.js modules in browser code (or add polyfills by hand), and report it to the library when a browser library imports one ✅[^trouble] |
| `With statements cannot be used with the "esm" output format due to strict mode` or `Cannot create property 'foo' on boolean 'false'` | Code that only runs in sloppy (non-strict) mode, while ESM is always strict ✅[^trouble] | Inside dependencies, patch them with `patch-package`, `yarn patch` or `pnpm patch` ✅[^trouble] |
| `Element type is invalid ... but got: object` or `foo is not a function` | The default import returned `module.exports` of a CJS module where `module.exports.default` was expected ✅[^trouble]. When Vite 8 does that → `vite/versions-and-migration.md` (7 → 8, the CJS default-import row) | The temporary escape hatch is in the same row |

## Lookup notes
- **The CJS row's two sources.** The troubleshooting entry states no conditions; the 7→8 guide, also Rank 1, gives them ✅[^trouble][^mig8], as listed in `vite/versions-and-migration.md`. Read the troubleshooting entry as the symptom and the guide as the rule. Node.js's own CJS and ESM interop → `js-runtime/require-esm-and-cjs-interop.md`.
- **Type checking does not catch the CJS change.** In a migration of eight SvelteKit sites, the Vite 8 default-import change broke two projects at runtime with `Cannot read properties of undefined` on older packages with ambiguous CJS exports; only a full build-and-smoke-test cycle found it, because the types stay correct, and the author warns not to ship `legacy.inconsistentCjsInterop: true` ✅[^sveltekit] (Rank 6).
- **`vite --force` does not end every `504 Outdated Optimize Dep`.** Issue #22303 (Vite 8.0.9) reports that a lazily imported module reaching a dependency subpath the optimizer had not seen re-runs the optimizer mid-navigation, so the browser gets `504 Outdated Optimize Dep` and the dynamic import fails; the workaround of listing every subpath in `optimizeDeps.include` is error-prone, and a race after `vite --force` (#14284) is listed as another trigger ✅[^issue22303] (Rank 6). So add the missed subpaths to `optimizeDeps.include`, and keep `vite --force` for the two documented cases in the Optimized dependencies table: a linked or unlinked package, and local edits to a dependency.
- ⚖️ open conflict — **can Node.js `require` ESM in Vite 8's supported versions?** The troubleshooting page says that in Node.js <=22 ESM files cannot be loaded by `require` by default ✅[^trouble] (Rank 1). The Vite 8 announcement says the required ranges, 20.19+ and 22.12+, ensure Node.js supports `require(esm)` without a flag ✅[^ann8] (Rank 1). No saved Node.js page settles it; either way, converting the config to ESM (the Config row) avoids the error.

## Takeaways
- Match a Vite error by its exact message first; most have a one-line documented fix.
- Keep import letter case identical to the file name, even on Windows and macOS. [rule-candidate]
- After upgrading to Vite 8, build and smoke-test: the CommonJS default-import change shows only at runtime. [rule-candidate]
- Prefer package-manager overrides to `npm link`; after a link or unlink, start once with `vite --force`.
- Write the Vite config as ESM (`"type": "module"` or a `.mjs`/`.mts` name).

## Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Troubleshooting | Vite](https://vite.dev/guide/troubleshooting) — Vite project, living. Rank 1. Backs: Summary, every table except the WSL2 row, Lookup notes (CJS, `require(esm)`). [^trouble]
- [Migration from v7 | Vite](https://vite.dev/guide/migration) — Vite project, living. Rank 1. Backs: Summary, Lookup notes (CJS). [^mig8]
- [Server Options | Vite](https://vite.dev/config/server-options) — Vite project, living. Rank 1. Backs: the WSL2 row. [^server]
- [Dependency Pre-Bundling | Vite](https://vite.dev/guide/dep-pre-bundling) — Vite project, living. Rank 1. Backs: Summary, the local-edit row. [^prebundle]
- [Vite 8.0 is out!](https://vite.dev/blog/announcing-vite8) — Vite team, 2026. Rank 1. Backs: Lookup notes (`require(esm)`). [^ann8]
- [504 Outdated Optimize Dep on lazy-route navigation (vitejs/vite issue #22303)](https://github.com/vitejs/vite/issues/22303) — issue reporter, 2026. Rank 6. Backs: Lookup notes (504). [^issue22303]
- [Migrating 8 SvelteKit Sites to Vite 8 in a day: What We Learned](https://dev.to/rickcogley/migrating-8-sveltekit-sites-to-vite-8-in-a-day-what-we-learned-4le8) — Rick Cogley, 2026. Rank 6. Backs: Lookup notes (type checking). [^sveltekit]
- `vite/performance-and-troubleshooting/performance-and-troubleshooting-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/performance-and-troubleshooting/dev-and-build-performance.md` — slow but working setups, and the CPU profile steps.
- `vite/dev-server/hot-module-replacement.md` — how an edit becomes a hot update or a full reload.
- `vite/dev-server/dependency-pre-bundling.md` — the optimizer cache and when it is rebuilt.
- `vite/dev-server/server-and-optimize-deps-options.md` — `server.watch`, `server.host` and `optimizeDeps.include`.
- `vite/versions-and-migration.md` — breaking changes between majors.
- `js-runtime/require-esm-and-cjs-interop.md` — CommonJS and ES module interop in Node.js.
