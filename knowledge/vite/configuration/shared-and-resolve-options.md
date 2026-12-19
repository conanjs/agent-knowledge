---
schema: knowledge-doc/v1
type: reference
topic: vite/configuration
status: verified
applies-to: ["vite 8.4.4 (source read at tag v8.4.4)", "vite.dev docs as published on 2026-12-16 (pages labelled v8.4.2)", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, configuration, shared-options, root, base, cache-dir, resolve, alias, dedupe, conditions, tsconfig, typescript]
derived-from: [vite/configuration/configuration-deep-dive.md]
ranked-sources: true
---

# Vite 8 shared options, `resolve.*` and TypeScript handling

## Summary
**TL;DR:** `root` defaults to `process.cwd()`, and v8.4.4 resolves a relative `root` against the current working directory ✅[^shared][^configts]. `resolve.alias` values are used as-is, so aliases to file system paths must be absolute ✅[^shared]. Vite only transpiles TypeScript: it reads a few `tsconfig.json` options, does not type-check, and follows tsconfig `paths` only with `resolve.tsconfigPaths: true` ✅[^feat].
**Use this when:** you set `root`, `cacheDir`, `logLevel` or `input`, write aliases, see a duplicated dependency, choose between `resolve.tsconfigPaths` and `resolve.alias`, or wonder which `tsconfig.json` options change Vite's output.
**Not this doc:** `mode`, `envDir`, `envPrefix` and `define` → `vite/configuration/env-variables-and-modes.md`; `base` and `publicDir` in builds, with their deploy rules → `vite/build/build-options.md`; `configLoader` trade-offs → `vite/configuration/config-loading-and-modes.md`.

## Scope
The Shared Options page and the TypeScript section of the Features page as published on 2026-12-16, checked against `config.ts` at tag v8.4.4. Shared options sit at the top level of the config object; the `resolve.*` options decide how an import specifier (the string after `from`) becomes a file. The `conditions` and `mainFields` defaults below are the client lists. Types use TypeScript notation (`a | b` means "a or b").

## Catalog
### Shared options
| Option | Type | Default | Effect |
|---|---|---|---|
| `root` | `string` | `process.cwd()` ✅[^shared] | The project root, where `index.html` is; may be an absolute path ✅[^shared]. v8.4.4 resolves it with `path.resolve(config.root)`, so a relative value is resolved against the current working directory ✅[^configts] |
| `base` | `string` | `/` ✅[^shared] | An absolute URL (Uniform Resource Locator) pathname (`/foo/`), a full URL (its origin is not used in development), or `''` / `./` for embedded deployment ✅[^shared]. `''` and `'./'` become `'/'` in dev and in SSR (server-side rendering) builds and `'./'` in client builds; a value starting with `.` other than `./` makes Vite warn and use `/`; a non-URL value that does not start with `/` logs a warning ✅[^configts]. Build and deploy details: `vite/build/build-options.md` |
| `publicDir` | `string \| false` | `"public"` ✅[^shared] | Served at `/` in dev and copied as-is to the root of `outDir` in build; `false` disables it ✅[^shared] |
| `cacheDir` | `string` | `"node_modules/.vite"` ✅[^shared] | Absolute or relative to the root; `--force` or deleting the directory regenerates the cache ✅[^shared]. Unset, v8.4.4 uses `node_modules/.vite` in the nearest directory with a `package.json` (which may be an ancestor of the root), else `root/node_modules/.vite` if `node_modules` exists, else `root/.vite` ✅[^configts] |
| `logLevel` | `'info' \| 'warn' \| 'error' \| 'silent'` | `'info'` ✅[^shared] | How much Vite logs |
| `input` | `string \| string[] \| { [entryAlias: string]: string }` | — | Resolved from the root; the default for `build.rolldownOptions.input`, `build.lib.entry`, `build.ssr` (if true) and `optimizeDeps.entries` when those are not set ✅[^shared] |
| `tsconfig` | `string` | unset: the closest matching `tsconfig.json` per file ✅[^shared] | A path to one TypeScript config, relative paths resolved from the root; setting it is discouraged ✅[^shared] |
| `configLoader` (CLI `--configLoader`) | `'bundle' \| 'runner' \| 'native'` | `'bundle'` ✅[^configts] | `runner` is deprecated; `native` loads the config with the environment's native runtime ✅[^configts][^cfg] |

### `resolve.*`
| Option | Default | Effect |
|---|---|---|
| `resolve.alias` | — | An object or an array of `{ find: string \| RegExp, replacement: string }`; the first defined rules apply first, and with a RegExp `find` the replacement may use patterns such as `$1` ✅[^shared]. Relative values are used as-is, not resolved into file system paths ✅[^shared] |
| `resolve.dedupe` | — (`string[]`) | Forces the listed dependencies to resolve to the same copy, from the project root ✅[^shared] |
| `resolve.conditions` | `['module', 'browser', 'development\|production']` ✅[^shared] | `development\|production` becomes `production` when `process.env.NODE_ENV === 'production'` and `development` otherwise ✅[^shared] |
| `resolve.mainFields` | `['browser', 'module', 'jsnext:main', 'jsnext']` ✅[^shared] | Lower precedence than the `exports` field of `package.json` ✅[^shared] |
| `resolve.extensions` | `['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json']` ✅[^shared] | Omitting extensions for custom import types such as `.vue` is not recommended ✅[^shared] |
| `resolve.preserveSymlinks` | `false` ✅[^shared] | `true` makes a file's identity its original path (symlinks not followed) instead of its real path ✅[^shared] |
| `resolve.tsconfigPaths` | `false` ✅[^shared] | `true` resolves imports through tsconfig `paths`, only for files matched by that tsconfig's `files` or `include`, and never inside `.less` files ✅[^shared]; it has a performance cost and is discouraged by the TypeScript team ✅[^feat] |

### What Vite does with TypeScript
| Item | What Vite does |
|---|---|
| Type checking | None: Vite only transpiles `.ts` files and assumes the IDE (integrated development environment) and the build process check types ✅[^feat] |
| Which `tsconfig.json` | By default, the closest parent tsconfig that matches each file (the `tsconfig` option overrides this); a value set in both places is taken from the Vite config ✅[^feat] |
| `target` | Ignored: `oxc.target` (default `esnext`) sets the dev target, and `build.target` wins in builds ✅[^feat] |
| `useDefineForClassFields` | Defaults to `true` for an ES2022-or-newer target, including ESNext, and to `false` otherwise ✅[^feat] |
| `emitDecoratorMetadata` | Only partially supported ✅[^feat] |
| Other options that change the output | `extends`, `importsNotUsedAsValues`, `preserveValueImports`, `verbatimModuleSyntax`, `jsx`, `jsxFactory`, `jsxFragmentFactory`, `jsxImportSource`, `experimentalDecorators`, `skipLibCheck` ✅[^feat] |
| `paths` | Not used unless `resolve.tsconfigPaths: true` ✅[^feat] |

### Rules
| Rule | Strength in the source |
|---|---|
| Set `"isolatedModules": true` under `compilerOptions`, so TypeScript warns about features that do not work with isolated transpilation, such as `const enum` and implicit type-only imports ✅[^feat] | must |
| Use `import type` / `export type` so type-only imports are not bundled by mistake ✅[^feat] | use (imperative) |
| Alias to file system paths with absolute paths only ✅[^shared] | always |
| Check types outside Vite: `tsc --noEmit` alongside production builds; `tsc --noEmit --watch` in a separate process or `vite-plugin-checker` during development ✅[^feat] | can (build), recommended (development) |

## Lookup notes
- **A relative `root`, run once.** With `root: 'app'` in `sub/vite.config.js`, `vite build` run inside `sub/` built `sub/app/`, while `vite build --config sub/vite.config.js` run from the parent folder failed with `[UNRESOLVED_ENTRY] Cannot resolve entry module app/index.html.`: vite 8.4.4 resolved the relative root against the working directory ✅[^lab]. The same lab loaded a `vite.config.ts` with `--configLoader native` on Node.js 24.22.1 and built (exit 0) ✅[^lab].
- **Relative `root`: the code against its own comment.** The Shared Options page says a relative `root` is relative to the current working directory ✅[^shared]. The `root` doc comment in `config.ts` says relative to the location of the config file itself ✅[^configts], but the same file's code resolves it with `path.resolve(config.root)`, which uses the current working directory ✅[^configts]. So the comment is out of step with the code in v8.4.4; an absolute `root` avoids the question.
- **`cacheDir` without a `package.json`.** The docs say the default becomes `.vite` when no `package.json` is detected ✅[^shared]; the v8.4.4 code first prefers `root/node_modules/.vite` when `node_modules` exists (the `cacheDir` row) ✅[^configts]. The docs' wording holds when there is neither a `package.json` nor `node_modules`.
- **Instead of `resolve.tsconfigPaths`.** Remap imports with `resolve.alias` or the `imports` and `exports` fields of `package.json`; the docs prefer these to pointing the `tsconfig` option at a file only for its `paths` ✅[^shared]. `#` subpath imports across tools: `js-runtime/subpath-imports.md`.
- **Which type checker.** The vue-ts starter of `create-vite` at v8.4.4 builds with `vue-tsc -b && vite build` ✅[^tpl]; the guide suggests `tsc --noEmit` ✅[^feat]. Both run outside Vite, so this is a choice of checker, not a conflict.
- **Two copies of React after `npm link`.** When the linked library has its own `react` in its `node_modules`, the bundler follows the symlink and resolves the library's `react` from there, and the first render throws "invalid hook call"; `npm ls react`, `pnpm why react` or `yarn why react` shows two entries at different paths, and `resolve.dedupe: ['react', 'react-dom']` in the app fixes it ✅[^devto]. `npm link` also does not invalidate Vite's optimized dependencies: start once with `vite --force` after linking or unlinking; the docs recommend package-manager overrides instead ✅[^trouble].
- **GitHub Pages `base`.** See Lookup notes of `vite/build/build-options.md`, which back it with the Deploying a Static Site page.

## Takeaways
- Give `root` an absolute path, so it does not depend on where `vite` is started.
- Write aliases with absolute replacement paths. [rule-candidate]
- Turn on `isolatedModules` and use `import type` in every Vite TypeScript project. [rule-candidate]
- Run a type checker (`tsc --noEmit`, `vue-tsc -b`) in the build script; `vite build` alone reports no type error. [rule-candidate]
- Reach for `resolve.dedupe` when one library appears twice, and restart with `--force` after `npm link`.

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Configuring Vite](https://vite.dev/config/) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: `configLoader` row. [^cfg]
- [Shared Options](https://vite.dev/config/shared-options) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: Summary, shared options, `resolve.*`, alias rule, Lookup notes (`root`, `cacheDir`, alternatives to `paths`). [^shared]
- [Features: TypeScript](https://vite.dev/guide/features) — Vite team, living. Rank 1. Backs: Summary, `resolve.tsconfigPaths` cost, TypeScript table, rules, Lookup notes (type checker). [^feat]
- [Troubleshooting](https://vite.dev/guide/troubleshooting) — Vite team, living. Rank 1. Backs: Lookup notes (`npm link` and `--force`). [^trouble]
- [packages/vite/src/node/config.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/config.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: Summary, `root` resolution, `base` warnings, `cacheDir` fallbacks, `configLoader`, Lookup notes (`root`, `cacheDir`). [^configts]
- [create-vite template-vue-ts package.json at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/create-vite/template-vue-ts/package.json) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: Lookup notes (type checker). [^tpl]
- [The two-Reacts bug: when packages aren't singletons](https://dev.to/r9v/the-two-reacts-bug-when-packages-arent-singletons-492h) — r9v (DEV Community), 2026. Rank 6. Backs: Lookup notes (duplicate React with `npm link`). [^devto]
- `vite/configuration/configuration-deep-dive.md` — the judged deep dive this doc was synthesized from.

- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/configuration/env-variables-and-modes.md` — `mode`, `envDir`, `envPrefix`, `define` and `import.meta.env`.
- `vite/configuration/config-loading-and-modes.md` — how the config file is found, loaded and merged.
- `vite/build/build-options.md` — `base` and `publicDir` in builds, GitHub Pages, `build.target`.
- `js-runtime/subpath-imports.md` — `#` subpath imports and TypeScript `paths` across tools, an alternative to `resolve.alias`.
- `js-runtime/node-type-stripping.md` — erasable TypeScript syntax, the same constraint `isolatedModules` enforces.
