---
schema: knowledge-doc/v1
type: reference
topic: vite/plugins
status: verified
applies-to: ["vite 8.x (vite.dev pages shown as v8.4.2; source read at tag v8.4.4)", "rolldown 1.x"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, plugins, rolldown, rollup, compatibility, migration]
derived-from: [vite/plugins/plugin-api-deep-dive.md]
ranked-sources: true
---

# Rollup and Rolldown plugins in Vite 8

## Summary
**TL;DR:** In Vite 8 the plugin interface extends Rolldown's, not Rollup's, and Rolldown's is almost fully compatible with Rollup's ✅[^api-plugin][^plugin-ts][^rd-plugin-api]. Many Rollup or Rolldown plugins work directly as Vite plugins, but a plugin that uses `moduleParsed`, relies on Rolldown-specific options or couples its bundle-phase and output-phase hooks may not ✅[^api-plugin]; `shouldTransformCachedModule`, `resolveImportMeta` and `renderDynamicImport` are no longer supported ✅[^migration].
**Use this when:** you decide whether an existing Rollup or Rolldown plugin can go into a Vite 8 config, or port a plugin from Vite 7.
**Not this doc:** the full hook list and order → `vite/plugins/plugin-hooks-and-order.md`; Rolldown and the production build → `vite/build/index.md`.

## Scope
Vite 8, where Rolldown and Oxc based tools replace esbuild and Rollup ✅[^migration], with Rolldown 1.x. A Rollup plugin is like a power plug made for one country's socket: Rolldown's socket takes almost every such plug, but a few pins (hooks) have no hole any more. Covers which plugins work, the hooks and options that changed, where to register a build-only plugin, and naming. Not covered: Rolldown's output and chunking options.

## Catalog

### The interface
| Item | Vite 8 |
|---|---|
| Plugin type | `interface Plugin<A = any> extends RolldownPlugin<A>` ✅[^plugin-ts] |
| Rolldown versus Rollup | Rolldown's plugin interface is almost fully compatible with Rollup's ✅[^rd-plugin-api] |

### When a Rollup or Rolldown plugin works as a Vite plugin
| Condition | Holds when |
|---|---|
| No `moduleParsed` | The plugin does not use the `moduleParsed` hook ✅[^api-plugin] |
| No Rolldown-specific options | It does not rely on options such as `transform.inject` ✅[^api-plugin] |
| No bundle–output coupling | It has no strong coupling between bundle-phase and output-phase hooks ✅[^api-plugin] |
| Known to work | `@rollup/plugin-alias`, `@rollup/plugin-json` ✅[^api-plugin] |

### Hooks and behaviour that changed
| Item | In Vite 8 / Rolldown |
|---|---|
| `shouldTransformCachedModule` | Not supported by Rolldown, so no longer by Vite ✅[^migration]; the v8.4.4 types declare it a no-op ✅[^plugin-ts] |
| `resolveImportMeta`, `renderDynamicImport` | Not supported by Rolldown, so no longer by Vite ✅[^migration] |
| Rollup's parallel hooks | Work as sequential hooks ✅[^migration] |
| Hook option `sequential` | Deprecated, kept only for Rollup plugin compatibility; hooks always work as `sequential: true` ✅[^rd-objecthook] |
| `writeBundle` | Sequential by default, so no `sequential: true` needed ✅[^rd-plugin-api] |
| `options` | Called once when the watcher is created, not on every rebuild as in Rollup ✅[^rd-plugin-api] |
| A plugin's sourcemap | Rolldown checks it, where Rollup does not, so an invalid map that Rollup accepts can fail the build ✅[^rd-plugin-api] |
| Module type | Set by Rolldown from the resolved id's extension; a `load` or `transform` hook that converts other content to JavaScript may need to return `moduleType: 'js'` ✅[^migration] |
| `build.rollupOptions`, `worker.rollupOptions` | Deprecated and to be removed; renamed `build.rolldownOptions` and `worker.rolldownOptions` ✅[^migration] |

### Where to register it
| Place | Behaves like |
|---|---|
| `plugins` in the Vite config | A Vite plugin: tier from `enforce`, runs in dev and build unless `apply` says otherwise (`vite/plugins/plugin-hooks-and-order.md`) |
| `build.rolldownOptions.plugins` | A Vite plugin with `enforce: 'post'` and `apply: 'build'`; for plugins that only make sense for the build ✅[^api-plugin] |

### Naming a plugin
| Plugin | Prefix | `package.json` keywords |
|---|---|---|
| Uses no Vite specific hooks and can be a Compatible Rolldown Plugin | `rolldown-plugin-` ✅[^api-plugin] | `rolldown-plugin` and `vite-plugin` ✅[^api-plugin] |
| Vite-only | `vite-plugin-`, with its docs saying why it is Vite-only ✅[^api-plugin] | `vite-plugin` ✅[^api-plugin] |

## Lookup notes
- **Older wording.** Vite's Using Plugins page still says plugins are based on Rollup's plugin interface, and so does a header comment in the v8.4.4 `plugin.ts` ✅[^using-plugins][^plugin-ts]; the Plugin API page says the interface extends Rolldown's ✅[^api-plugin]. Read "Rollup" there as the older name.
- **`shouldTransformCachedModule`, tracker against source.** Rolldown's Rollup-compatibility tracker listed the hook as not yet supported, noted that Vite's worker plugins needed it, and was closed in September 2025 with the comment that all features required by Vite were complete ✅[^rd-819] (Rank 6). The Rank 1 sources govern: Vite 8's migration guide lists it as not supported and the v8.4.4 types declare it a no-op ✅[^migration][^plugin-ts], while `@vitejs/plugin-vue` 6.1.1 still implements it ✅[^plugin-vue].
- **Built into Rolldown.** The same tracker lists `@rollup/plugin-alias` (use `resolve.alias`) and `@rollup/plugin-commonjs` as built into Rolldown, and `@rollup/plugin-typescript` as not yet compatible ✅[^rd-819] (Rank 6). Vite's Plugins page also mentions Rolldown's built-in plugins ✅[^plugins-page].
- **Hook filters across tools.** Which Rollup and Vite versions support hook filters, and the `moduleType` filter that Rollup ignores → `vite/plugins/virtual-modules-and-hook-filters.md` (Edge cases).

## Takeaways
- Before adding a Rollup plugin to a Vite 8 config, check it for `moduleParsed`, `shouldTransformCachedModule`, `resolveImportMeta`, `renderDynamicImport` and bundle–output coupling. [rule-candidate]
- Put build-only Rollup plugins under `build.rolldownOptions.plugins`, not `build.rollupOptions`.
- A loader that turns other content into JavaScript returns `moduleType: 'js'`.

## Verification status
- Verified: 32 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Plugin API](https://vite.dev/guide/api-plugin) — Vite team, 2026. Rank 1. Backs: Summary, Catalog (criteria, registration, naming), Lookup notes. [^api-plugin]
- [Using Plugins](https://vite.dev/guide/using-plugins) — Vite team, 2026. Rank 1. Backs: Lookup notes (the Rollup wording). [^using-plugins]
- [Plugins](https://vite.dev/plugins/) — Vite team, 2026. Rank 1. Backs: Lookup notes (Rolldown's built-in plugins). [^plugins-page]
- [Migration from v7](https://vite.dev/guide/migration) — Vite team, 2026. Rank 1. Backs: Summary, Scope, Catalog (unsupported hooks, sequential hooks, module type, renamed options), Lookup notes. [^migration]
- [packages/vite/src/node/plugin.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/plugin.ts) — Vite team, 2026. Rank 1. Backs: Summary, Catalog (Plugin type, no-op hook), Lookup notes. [^plugin-ts]
- [Plugin API](https://rolldown.rs/apis/plugin-api) — Rolldown team, 2026. Rank 1. Backs: Summary, Catalog (compatibility, `writeBundle`, `options`, sourcemaps). [^rd-plugin-api]
- [Type Alias: ObjectHook](https://rolldown.rs/reference/TypeAlias.ObjectHook) — Rolldown team, 2026. Rank 1. Backs: Catalog (`sequential`). [^rd-objecthook]
- [plugin-vue src/index.ts at plugin-vue@6.1.1](https://github.com/vitejs/vite-plugin-vue/blob/plugin-vue@6.1.1/packages/plugin-vue/src/index.ts) — Vite team, 2026. Rank 1. Backs: Lookup notes (`shouldTransformCachedModule` still implemented). [^plugin-vue]
- [[Tracking] Rollup Plugin Compat Status](https://github.com/rolldown/rolldown/issues/819) — Rolldown contributors, 2024. Rank 6. Backs: Lookup notes (tracker). [^rd-819]
- `vite/plugins/plugin-api-deep-dive.md` — the judged deep dive this doc was synthesized from.

## Related
- `vite/plugins/plugin-hooks-and-order.md` — all hooks and their order in Vite 8.
- `vite/plugins/write-a-vite-plugin.md` — writing a plugin of your own.
- `vite/build/index.md` — Rolldown and the production build.
