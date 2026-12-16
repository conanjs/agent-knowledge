---
schema: knowledge-doc/v1
type: concept
topic: vite/dev-server
status: verified
applies-to: ["vite 8.4 (source and docs at tag v8.4.4; vite.dev pages as rendered for v8.4.2)", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, dev-server, hmr, module-graph, import-meta-hot, full-reload, file-watching]
derived-from: [vite/dev-server/dev-server-deep-dive.md]
ranked-sources: true
---

# Hot module replacement in the Vite dev server

## Summary
**TL;DR:** By default, when you edit a file, Vite's hot module replacement (HMR) walks up the module graph from the changed module to a module that accepts the update; when the walk reaches a module that accepts nothing and has no importers, the page does a full reload ✅[^hmr-ts]. A module that accepts hot updates, through `import.meta.hot.accept()`, is an HMR boundary ✅[^hmr-api]. A change to the config file, one of its dependencies, or an env file of the current mode restarts the server instead ✅[^hmr-ts].
**Use this when:** an edit reloads the whole page where you expected a hot update, state is lost after an edit, an edit is not picked up at all, or you write code that calls `import.meta.hot`.
**Not this doc:** every `import.meta.hot` member, event and rule → `vite/dev-server/import-meta-hot-api.md`; the `server.hmr`, `server.ws` and `server.watch` options → `vite/dev-server/server-and-optimize-deps-options.md`; the opt-in `experimental.bundledDev` mode is not covered here.

## Problem
Frameworks with HMR capabilities can use Vite's HMR API to update the page without reloading it or blowing away application state ✅[^features]. But that is not guaranteed for every edit: if HMR is not handled by Vite or a plugin, a full reload happens as the only way to refresh the state, and if it is handled but the module sits in a circular dependency, a full reload also happens, to recover the execution order ✅[^trouble]. Without the rules of the walk, a full reload looks random, and the fix (an `accept` call, breaking an import loop, a watcher setting) is hard to find.

## Mental model
**Analogy:** a factory line where a worker swaps a faulty part while the line keeps running. The change notice travels up the chain of assemblies, from the part to whatever uses it, until an assembly says "I can take a new version of this" (the boundary). If the notice reaches the end of the line with no taker, the whole line is stopped and restarted (the full reload).

**Artifact:** the three files of the lab run used in the Worked example ✅[^lab]:
```js
// src/main.js — the entry, accepts nothing
import { a } from './a.js'; import { b } from './b.js'; console.log(a, b)
// src/a.js — accepts nothing
export const a = 1
// src/b.js — self-accepting: its own HMR boundary
export const b = 1
if (import.meta.hot) { import.meta.hot.accept() }
```

## How it works
**5 actors:**
- **File watcher** — its job: notice a changed file, via chokidar watching `root`.
- **HMR server** — its job: decide between a hot update, a full reload and a restart, via a walk of the module graph.
- **Module graph** — its job: answer who imports a module and who accepts it, via each node's `importers`, `acceptedHmrDeps` and `isSelfAccepting`.
- **HMR client** — its job: receive the server's verdict in the browser, via a WebSocket.
- **Your module** — its job: declare what it accepts, via `import.meta.hot.accept()`.

```
edit src/a.js
   │
[File watcher] ── change event ──▶ [HMR server]
                                     │ config / env file? ── yes ──▶ restart server
                                     │ no
                                     ▼
                             walk up from a.js in the module graph
                               ├─ node never analyzed ─────────────▶ stop (nothing to update)
                               ├─ self-accepting (JS/CSS) ─────────▶ boundary
                               ├─ importer accepts a.js ───────────▶ boundary
                               └─ no accept, no importers ─────────▶ dead end
                                     │
                       any dead end? ── yes ──▶ {"type":"full-reload","path":"*"}
                                     │ no
                                     ▼
                              {"type":"update","updates":[…boundaries…]}
                                     ║ WebSocket
                                     ▼
                               [HMR client in the browser]
```

1. **File watcher (server).** The watcher watches `root` and, by default, skips `.git/`, `node_modules/`, `test-results/`, `cacheDir` and `build.outDir`; `server.watch` options are passed to chokidar ✅[^server-opts].
2. **HMR server: restart or walk.** A change to the config file, one of its dependencies, or an env file of the current mode restarts the server instead of doing HMR; for any other file, Vite walks up from each changed module ✅[^hmr-ts].
3. **HMR server, reading the module graph: the walk.** Each node holds its `importers`, plus the HMR fields `acceptedHmrDeps` and `isSelfAccepting` ✅[^env-inst]. The walk applies these rules ✅[^hmr-ts]:
   - a module whose imports were never analyzed (it was never loaded in the browser) stops the walk;
   - a self-accepting module becomes a boundary and the walk stops there; only JS and CSS modules can self-accept;
   - an importer that lists the changed module among its accepted dependencies becomes a boundary;
   - a module that accepts nothing and has no importers is a dead end, and a dead end anywhere means a full reload.
4. **HMR server: the verdict.**
   - If `import.meta.hot.invalidate()` was already called on the module for the same update and a boundary accepts through it, Vite falls back to a full reload with the reason `circular import invalidate` ✅[^hmr-ts].
   - An `.html` file used as a client page template cannot be hot updated, so it also reloads the page ✅[^hmr-ts].
   - Otherwise the server sends an `update` message listing the boundaries ✅[^hmr-ts].
5. **HMR server → HMR client (network).** The browser side and the server side of HMR connect over a WebSocket ✅[^server-opts].
6. **Your module (browser).**
   - A self-accepting module's `accept` callback receives the updated module, or `undefined` after a syntax error ✅[^hmr-api].
   - Vite does not swap the originally imported module: a boundary that re-exports a dependency's imports must update those re-exports itself, and importers above the boundary are not notified ✅[^hmr-api].
   - Vite finds `import.meta.hot.accept(` by static analysis, so the call has to appear in exactly that form, inside an `if (import.meta.hot)` guard ✅[^hmr-api]; the full rules are in `vite/dev-server/import-meta-hot-api.md`.

## Worked example
One lab run, vite 8.4.4 on Windows 11 x64 with Node.js 24.22.1, with the three files of the Mental model. A script started the dev server, requested `/`, `/src/main.js`, `/src/a.js` and `/src/b.js` so the modules were analyzed, connected a Node.js `WebSocket` client with the protocol `vite-hmr` in place of the browser, then appended a comment line to each file in turn ✅[^lab].

| Edit | Message the server sent ✅[^lab] | Walk (How it works 3) |
|---|---|---|
| `src/b.js` | `{"type":"update","updates":[{"type":"js-update","path":"/src/b.js","acceptedPath":"/src/b.js","explicitImportRequired":false,"isWithinCircularImport":false,…}]}` | `b.js` is self-accepting, so it is its own boundary and only it is updated |
| `src/a.js` | `{"type":"full-reload","triggeredBy":"…\\src\\a.js","path":"*"}` | `a.js` accepts nothing; its importer `main.js` accepts nothing and has no module importer, so the walk hits a dead end |

The two edits differ by one line of code in the edited file, and the outcome flips from a hot update to a full reload. Adding `import.meta.hot.accept('./a.js', …)` to `main.js` would make `main.js` the boundary for `a.js` under the third walk rule (our reading of the rules; not run).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A module in a circular import | Full reload, to recover the execution order ✅[^trouble] | Break the loop; `vite --debug hmr` logs the circular path ✅[^trouble] |
| `invalidate()` already called for the same update, accepted through by a boundary | Full reload: How it works 4 | — |
| A changed module never loaded in the browser | The walk stops there: How it works 3 | — |
| An `.html` page template | Full reload: How it works 4 | — |
| A boundary that re-exports a dependency's imports | It must update those re-exports itself, and importers above it are not notified (How it works 6); the re-exports must be declared with `let` ✅[^hmr-api] | How it works 6 |
| An edit to a file in `node_modules` | Not watched: such files cannot currently be watched ✅[^server-opts] | — |
| WSL 2 (Windows Subsystem for Linux 2), files edited by Windows applications | File watching does not work; the same applies to Docker with a WSL 2 backend ✅[^server-opts] | Recommended: edit with WSL 2 applications and move the project off the Windows file system; `usePolling: true` also works but leads to high CPU use ✅[^server-opts] |
| Linux, more files than the watcher limit (around 8,192 to 10,000 by default) | Vite crashes with `ENOSPC` ✅[^trouble] | Raise `fs.inotify.max_user_watches`, exclude busy directories with `server.watch.ignored`, or use `server.watch.usePolling` ✅[^trouble] |
| A file system without file system events, such as a VirtualBox shared folder | Vite may be unable to watch it (an example error is `EISDIR`) ✅[^trouble] | `usePolling` fixes it at a high CPU cost ✅[^trouble] |
| ⚖️ open conflict — React Fast Refresh with a component and a hook exported from one `.tsx` file | One article (Rank 6) reports `Could not Fast Refresh ("useAuth" export is incompatible)` and possible full-page reloads, fixed by moving the context and hook into a separate `.ts` file, with the ESLint rule `react-refresh/only-export-components` detecting the pattern ✅[^devto]. A reader (Rank 6) says the error stayed after moving the hooks to `/hooks/auth.ts` and went away only once each hook had its own file named with a `use` prefix, such as `useAuth.ts` ✅[^devto-comments] | Two one-person reports disagree on the fix; no Rank 1 source settles it |
| `experimental.bundledDev` set | v8.4.4's hot-update handler returns before the walk ✅[^hmr-ts] | An opt-in mode these docs do not cover |

## Takeaways
- An edit that full-reloads means the walk found a dead end: add an `accept` at the nearest sensible module, or let the framework plugin do it.
- Break circular imports in code you want to hot update; find them with `vite --debug hmr`. [rule-candidate]
- On WSL 2, keep the project on the Linux file system and edit it with Linux-side tools.
- Treat config and env file edits as server restarts, not hot updates.

## Verification status
- Verified: 32 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Features](https://vite.dev/guide/features) — Vite project, living. Rank 1. Backs: Problem (what HMR is for). [^features]
- [HMR API](https://vite.dev/guide/api-hmr) — Vite project, living. Rank 1. Backs: Summary (boundary), How it works 6, Edge cases (re-exports). [^hmr-api]
- [Server Options (docs/config/server-options.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/config/server-options.md) — Vite project, 2026. Rank 1. Backs: How it works 1 and 5, Edge cases (`node_modules`, WSL 2). [^server-opts]
- [Using Environment Instances (docs/guide/api-environment-instances.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/api-environment-instances.md) — Vite project, 2026. Rank 1. Backs: How it works 3 (module node fields). [^env-inst]
- [Troubleshooting (docs/guide/troubleshooting.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/troubleshooting.md) — Vite project, 2026. Rank 1. Backs: Problem, Edge cases (circular imports, `ENOSPC`, VirtualBox). [^trouble]
- [packages/vite/src/node/server/hmr.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/server/hmr.ts) — Vite project, 2026. Rank 1. Backs: Summary, How it works 2–4, Edge cases. [^hmr-ts]
- [Fixing React Fast Refresh Issues in Vite by Splitting Your Auth Context](https://dev.to/ttibbs/fixing-vite-hmr-issues-in-react-by-splitting-your-auth-context-56mo) — DEV Community author, 2025. Rank 6. Backs: Edge cases (Fast Refresh open conflict, one report). [^devto]
- [Reader comments on Fixing React Fast Refresh Issues in Vite by Splitting Your Auth Context](https://dev.to/ttibbs/fixing-vite-hmr-issues-in-react-by-splitting-your-auth-context-56mo#comments) — readers, 2025. Rank 6. Backs: Edge cases (Fast Refresh open conflict, one report). [^devto-comments]
- `vite/dev-server/dev-server-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/dev-server/import-meta-hot-api.md` — the API your module uses to accept updates.
- `vite/dev-server/how-the-dev-server-serves-modules.md` — how the module graph is built, one request at a time.
- `vite/dev-server/dependency-pre-bundling.md` — the other source of full reloads: late-discovered dependencies.
- `bun/bundler/fullstack-dev-server-and-html.md` — Bun's dev server and its Vite-style `import.meta.hot` API, for comparison.
