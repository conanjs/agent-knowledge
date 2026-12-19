---
schema: knowledge-doc/v1
type: reference
topic: vite/dev-server
status: verified
applies-to: ["vite 8.4 (source and docs at tag v8.4.4; vite.dev pages as rendered for v8.4.2)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, hmr, import-meta-hot, api-reference]
derived-from: [vite/dev-server/dev-server-deep-dive.md]
ranked-sources: true
---

# The `import.meta.hot` API in Vite

## Summary
**TL;DR:** `import.meta.hot` is Vite's client-side hot module replacement (HMR) API: `accept` makes a module an HMR boundary for itself or for its direct dependencies, `dispose`, `prune` and `data` manage state across updates, `invalidate` passes an update on to the importers, and `on`, `off` and `send` carry events ✅[^hmr-api]. Vite finds `accept` calls by static analysis, so every use sits inside `if (import.meta.hot)` and dependency paths are plain string literals ✅[^hmr-api][^hmr-ts].
**Use this when:** you write or review code that calls `import.meta.hot`, a framework plugin's HMR behaviour needs explaining, or `accept()` throws about string literals.
**Not this doc:** how an edit travels to a boundary and when it falls back to a full reload → `vite/dev-server/hot-module-replacement.md`; Bun's similar API → `bun/bundler/fullstack-dev-server-and-html.md`.

## Scope
The client HMR API exposed on `import.meta.hot`, intended mainly for framework and tooling authors ✅[^hmr-api], as documented for Vite 8.4 and implemented in `packages/vite/src/node/server/hmr.ts` at tag v8.4.4. A module that accepts hot updates is an HMR boundary ✅[^hmr-api]. Plugin-side HMR hooks are out of scope.

## Catalog
### Members
| Member | What it does |
|---|---|
| `accept()`, `accept(cb)` | Self-accept: the module becomes its own boundary ✅[^hmr-api]. The callback receives the updated module, or `undefined` when a syntax error happened ✅[^hmr-api] |
| `accept(dep, cb)`, `accept(deps[], cb)` | Accept updates of direct dependencies without reloading itself; in the array form, only the updated module is non-null, and the array is empty if the update failed ✅[^hmr-api] |
| `dispose(cb)` | Cleans up persistent side effects created by the updated copy ✅[^hmr-api] |
| `prune(cb)` | Runs when the module is no longer imported on the page ✅[^hmr-api] |
| `data` | One object per module path, kept across instances during HMR and cleared after the module is pruned ✅[^hmr-api] |
| `invalidate(message?)` | Makes the HMR server invalidate the caller's importers as if the caller were not self-accepting ✅[^hmr-api] |
| `decline()` | A no-op, kept for backward compatibility ✅[^hmr-api] |
| `on(event, cb)`, `off(event, cb)` | Add and remove event listeners ✅[^hmr-api] |
| `send(event, data?)` | Sends a custom event to the dev server, buffered until the connection exists ✅[^hmr-api] |

### Built-in events
| Event names (listened to with `import.meta.hot.on`) |
|---|
| `vite:beforeUpdate`, `vite:afterUpdate`, `vite:beforeFullReload`, `vite:beforePrune`, `vite:invalidate`, `vite:error`, `vite:ws:disconnect`, `vite:ws:connect` ✅[^hmr-api] |

### Rules
| Rule | Detail |
|---|---|
| Guard every use | Wrap all HMR API usage in `if (import.meta.hot)`, so the code can be tree-shaken in production ✅[^hmr-api] |
| Write the call literally | Vite requires the call to appear as `import.meta.hot.accept(` (whitespace-sensitive), because it finds the call by static analysis ✅[^hmr-api] |
| Dependency paths are string literals | The dependency argument of `accept()` is read by a lexer, not evaluated: an array element that is not a string literal, or a template literal containing `${`, throws `import.meta.hot.accept() can only accept string literals or an Array of string literals.` ✅[^hmr-ts] |
| What counts as self-accepting | A first argument that is neither a string nor an array literal (a direct callback, or no argument) marks the module as self-accepting ✅[^hmr-ts]; only JS and CSS modules can self-accept ✅[^hmr-ts] |
| Re-exports | Re-exports that a boundary updates must use `let` ✅[^hmr-api] |
| `data` | Do not reassign `import.meta.hot.data`; mutate its properties ✅[^hmr-api] |
| `accept` before `invalidate` | Always call `accept`, even when you plan to call `invalidate` right after, or the HMR client stops listening for changes to the module ✅[^hmr-api] |

## Lookup notes
- `invalidate()` interacts with the server's walk: if it was already called on the module for the same update and a boundary accepts through it, Vite falls back to a full reload with the reason `circular import invalidate` ✅[^hmr-ts].
- The lexer decides by the first argument's shape (Rules table), so a path passed in a variable is not read as a dependency; by that rule it would mark the module self-accepting instead, and an array holding such a variable throws (our reading of the rule; not run).
- The self-accepting example on the HMR API page exports `count` and logs `newModule.count` inside `if (newModule)`, because the callback gets `undefined` after a syntax error ✅[^hmr-api].

## Takeaways
- Put every `import.meta.hot` use inside `if (import.meta.hot)`. [rule-candidate]
- Pass `accept()` dependency paths as plain string literals, never built strings. [rule-candidate]
- Mutate `import.meta.hot.data`; never reassign it.
- Call `accept()` even in a module that will `invalidate()`.

## Verification status
- Verified: 25 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [HMR API](https://vite.dev/guide/api-hmr) — Vite project, living. Rank 1. Backs: Summary, Scope, Catalog (members, events, rules), Lookup notes. [^hmr-api]
- [packages/vite/src/node/server/hmr.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/server/hmr.ts) — Vite project, 2026. Rank 1. Backs: Summary, Catalog (the `accept()` argument rules, self-accepting), Lookup notes. [^hmr-ts]
- `vite/dev-server/dev-server-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/dev-server/hot-module-replacement.md` — the walk these calls feed.
- `bun/bundler/fullstack-dev-server-and-html.md` — Bun's Vite-style `import.meta.hot`, for comparison.
