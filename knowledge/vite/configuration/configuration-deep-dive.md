---
schema: deep-dive/v1
topic: vite/configuration
status: verified
applies-to: ["vite 8.4.4 (source read at tag v8.4.4)", "vite.dev docs as published on 2026-12-16 (pages labelled v8.4.2)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vite/configuration/config-loading-and-modes.md, on: 2026-12-16 }
  - { path: vite/configuration/env-variables-and-modes.md, on: 2026-12-16 }
  - { path: vite/configuration/shared-and-resolve-options.md, on: 2026-12-16 }
tags: [vite, configuration, config-file, modes, env-files, import-meta-env, define, resolve, typescript]
ranked-sources: true
---

# Vite 8 configuration: the config file, modes, env files, shared and resolve options

## Summary

**TL;DR:** Vite resolves the config first and loads the `.env*` files only afterwards, so their variables are not in `process.env` while `vite.config.*` runs ✅[^cfg]. Only variables whose name starts with `VITE_` (the default `envPrefix`) reach client code, always as strings, and the mode and `NODE_ENV` are two different concepts ✅[^env]. Vite transpiles TypeScript but leaves type checking to other tools (§6.1).

**Use this when:** writing or reviewing a `vite.config.*` file; adding a `staging` mode or `.env` files; typing `import.meta.env`; choosing between `define`, an env variable and `loadEnv`; setting `base`, aliases or `resolve.*` options; or debugging a value that is `undefined`, a "production" build that should be a development one, or a duplicated dependency.

**Depth:** config file lookup and the three config loaders, the function and async forms, how the mode and `NODE_ENV` are chosen, how env files are found, parsed, expanded and filtered, `import.meta.env` and HTML replacement, `define`, the shared options `root`, `base`, `mode`, `input`, `publicDir`, `cacheDir`, `logLevel`, `envDir`, `envPrefix`, `tsconfig`, every `resolve.*` option with its default, TypeScript handling, and the misconceptions around them. Sibling docs own the dev server (`server.*`, `optimizeDeps.*`), the build (`build.*`, Rolldown options), plugins, the Environment API and SSR (server-side rendering), and Vitest.

## 1. Mental model

**The problem.** One project runs in several ways (the dev server, a production build, a staging build), and some values must differ between them. Vite needs one place to read options, and a way to pass per-target values into the app without leaking secrets.

**The thesis.** Configuration is resolved in a fixed order, and each stage sees only what the earlier stages produced. Vite deliberately defers loading `.env*` files until after the user config has been resolved, because which files to load depends on `root`, `envDir` and the final mode ✅[^cfg]. The values that reach the app are not read at run time: `import.meta.env` constants are defined as globals during dev and statically replaced at build time ✅[^env].

**Analogy.** The config file is the recipe card, the mode is tonight's menu ("staging"), the `.env.[mode]` files are the ingredients laid out for that menu, and `import.meta.env` is the printed menu handed to every guest. Whatever is printed on the menu is public, which is why a `VITE_` variable should not hold a secret.

**Concrete artifact.** `vite build --mode staging` reads `.env.staging`, and the app's `import.meta.env.VITE_APP_TITLE` then holds that file's value (§4.1).

**Scope.** The config file, modes, env files, `define`, and the shared and `resolve.*` options. The config object also carries `plugins`, `css`, `json`, `server`, `preview`, `optimizeDeps`, `ssr`, `worker` and `environments`, which sibling docs cover.

## 2. Concept architecture

| Concept | What it is | Relates to |
|---|---|---|
| Config file and `defineConfig` | A `vite.config.*` file exports the options. `defineConfig` is a type helper that accepts a `UserConfig` object or a function that receives a `ConfigEnv` object, and `ConfigEnv` is `{ command: 'build' \| 'serve', mode: string, isSsrBuild?: boolean, isPreview?: boolean }` ✅[^configts] | Produces a `UserConfig` |
| `UserConfig`, `InlineConfig`, `ResolvedConfig`, `command` | `InlineConfig` extends `UserConfig` with `configFile` (`false` disables auto-resolving a file); `ResolvedConfig` has the same properties as `UserConfig`, most of them resolved and non-undefined; and `command` is `serve` in dev and preview, `build` in build ✅[^api] | What the file gives, what the CLI or JavaScript API passes, what Vite and plugins read |
| Mode | A name (`development`, `production`, `staging`…) that picks the `.env.[mode]` files and becomes `import.meta.env.MODE` | Independent of `NODE_ENV` (§4.1) |
| `NODE_ENV` | `process.env.NODE_ENV`, which decides `import.meta.env.PROD` and `DEV` (§5.3) | Independent of the mode |
| Env files, `envDir`, `envPrefix` | `.env`, `.env.local`, `.env.[mode]`, `.env.[mode].local`, read from `envDir` and filtered by `envPrefix` (§3.3) | Feed `import.meta.env` |
| `loadEnv` | The exported helper that reads the same files on demand (§4.4) | The way `.env` values reach the config |
| `define` | Global constant replacements (§5.1) | A second way to put values into client code |
| `resolve.*` | How import specifiers become files: aliases, conditions, main fields, extensions, dedupe, symlinks, tsconfig paths (§5.2) | Applied to every import |

## 3. How it works

The steps follow `resolveConfig` and the helpers it calls in `config.ts` and `env.ts` at tag v8.4.4.

### 3.1 Before the config file

1. **`NODE_ENV` and `ConfigEnv`.** `resolveConfig` takes `defaultMode = 'development'` and `defaultNodeEnv = 'development'` unless its caller passes others; if `NODE_ENV` is not set in the process, Vite first asks Vite Task for it (`getEnv('NODE_ENV')`) and, if that gives nothing, sets it to `defaultNodeEnv` before loading the config, because some dependencies such as `@vue/compiler-*` rely on it; and `isSsrBuild` is true only when the command is `build` and `build.ssr` is set ✅[^configts].

### 3.2 Finding and loading the config file

2. **Lookup.** An explicit path given with the `--config` CLI option is resolved relative to the current working directory; otherwise Vite tries the names in `DEFAULT_CONFIG_FILES`, in order, in the inline root (or the current directory), takes the first file that exists, and goes on without a file config when none exists ✅[^cfg][^configts]. The order is `vite.config.js`, `vite.config.mjs`, `vite.config.ts`, `vite.config.cjs`, `vite.config.mts`, `vite.config.cts` ✅[^consts].
3. **Loader check.** Any `configLoader` other than `bundle`, `runner` or `native` throws, and `runner` logs a warning that it will be removed in Vite 9 ✅[^configts].
4. **Loading.**
   - `bundle` (the default): Vite uses Rolldown to bundle the config into a temporary file, written with an inline source map to `node_modules/.vite-temp`, and loads it ✅[^cfg].
   - `native` imports the config file directly (a fresh import, or `import()` with a `?t=` timestamp), and the deprecated `runner` loads it through `runnerImport` ✅[^configts].
5. **Calling and merging.** A function export is called with `ConfigEnv` and awaited, a result that is not an object throws `config must export or return an object.`, and the file's config is then passed to `mergeConfig` as the defaults, with the inline (CLI or API) config as the overrides ✅[^configts].

### 3.3 Mode and env files

6. **Mode and `envDir`.** The inline or `--mode` value wins, then the config file's `mode`, then the default; `envDir` is resolved against the root, is the root itself when unset, and stays `false` when set to `false` ✅[^configts].
7. **The files.** With `envDir` not `false`, the files are `.env`, `.env.local`, `.env.<mode>` and `.env.<mode>.local` inside `envDir`; with `false`, no file is read ✅[^envts]. A mode-specific file takes precedence over a generic one, and variables defined only in `.env` or `.env.local` stay available ✅[^env].
8. **Parsing.** Each file that exists as a regular file or a FIFO (named pipe) is parsed with `parseEnv` from `node:util`, and a `NODE_ENV` found in a file is not written to `NODE_ENV` but stored as `process.env.VITE_USER_NODE_ENV` when that is unset ✅[^envts].
9. **Expansion, filter, priority.** Values are expanded with `dotenv-expand` against a copy of `process.env` (so the global `process.env` is not changed), only keys starting with one of the prefixes are kept, and prefixed variables already in `process.env` are copied in last, so they win over the files ✅[^envts].
10. **`NODE_ENV` from a file, applied.** If `NODE_ENV` was not set in the process, a `NODE_ENV=development` from a file sets `NODE_ENV` to `development`; any other value only logs a warning ✅[^configts].

### 3.4 Base and cache

11. **`base` and `cacheDir`.** A `base` of `''` or `'./'` becomes `'/'` in dev and in SSR builds and `'./'` in client builds. An unset `cacheDir` becomes `node_modules/.vite` in the nearest directory with a `package.json` (which may be an ancestor of the root), else `root/node_modules/.vite` if `node_modules` exists, else `root/.vite` ✅[^configts].

## 4. Worked examples

### 4.1 A staging build, and what each command gives `NODE_ENV` and the mode

```bash
# .env.staging
VITE_APP_TITLE=My App (staging)
```

The guide builds for a staging mode with `vite build --mode staging` and this `.env.staging` file, with `--mode staging` the app's `import.meta.env.MODE` is `"staging"`, and its table of commands gives these `NODE_ENV` and mode values ✅[^env]:

| Command | `NODE_ENV` | Mode |
|---|---|---|
| `vite build` | `"production"` | `"production"` |
| `vite build --mode development` | `"production"` | `"development"` |
| `NODE_ENV=development vite build` | `"development"` | `"production"` |
| `NODE_ENV=development vite build --mode development` | `"development"` | `"development"` |

### 4.2 What reaches the client

With a `.env` holding `VITE_SOME_KEY=123` and `DB_PASSWORD=foobar`, `import.meta.env.VITE_SOME_KEY` logs the string `"123"` and `import.meta.env.DB_PASSWORD` logs `undefined` ✅[^env].

### 4.3 Variable expansion

With `KEY=123` in a `.env`, `NEW_KEY1=test$foo` gives `test`, `NEW_KEY2=test\$foo` gives `test$foo` and `NEW_KEY3=test$KEY` gives `test123`; a literal `$` must be escaped with `\` ✅[^env].

### 4.4 Reading `.env` values inside the config

```js
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // third argument '' loads every variable, not only VITE_ ones
  const env = loadEnv(mode, process.cwd(), '')
  return {
    define: { __APP_ENV__: JSON.stringify(env.APP_ENV) },
    server: { port: env.APP_PORT ? Number(env.APP_PORT) : 5173 },
  }
})
```

This is the docs' pattern for values that must shape the config itself: `loadEnv(mode, process.cwd(), '')` loads all variables regardless of the `VITE_` prefix and feeds a `define` constant and `server.port`, with a `5173` fallback ✅[^cfg].

### 4.5 Typing `import.meta.env`

```ts
// src/vite-env.d.ts — no import statements in this file
interface ViteTypeOptions {
  // strictImportMetaEnv: unknown   // add this line to disallow unknown keys
}
interface ImportMetaEnv {
  readonly VITE_APP_TITLE: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
```

Augmenting `ImportMetaEnv` in `src/vite-env.d.ts` gives IntelliSense for custom `VITE_` variables, and adding `strictImportMetaEnv` to `ViteTypeOptions` makes `ImportMetaEnv` disallow unknown keys ✅[^env]. The client types themselves come from adding `vite/client` to `compilerOptions.types` in `tsconfig.json`, or from a `/// <reference types="vite/client" />` line in a `.d.ts` file ✅[^feat].

### 4.6 Type checking in the build script

The vue-ts starter of `create-vite` at tag v8.4.4 has the build script `vue-tsc -b && vite build` ✅[^tpl]. The guide's own suggestion, `tsc --noEmit`, is in §6.1.

### 4.7 `base` for GitHub Pages

A project site deployed at `<USERNAME>.github.io/<REPO>/` sets `base` to `'/<REPO>/'`, while a user site or a custom domain uses `'/'` or leaves `base` out ✅[^deploy].

## 5. Reference & invariants

### 5.1 Shared options

Unless noted, these apply to dev, build and preview alike.

| Option | Type, default and behaviour |
|---|---|
| `root` | `string`, default `process.cwd()`: the project root, where `index.html` is; may be an absolute path ✅[^shared]. What a relative value is resolved against: §6.3 |
| `base` | `string`, default `/`; valid values are an absolute URL pathname (`/foo/`), a full URL (its origin is not used in development), or `''` / `./` for embedded deployment ✅[^shared]. A value starting with `.` other than `./` makes Vite warn and use `/`, and a non-URL value that does not start with `/` logs a warning ✅[^configts] |
| `mode` | default `'development'` for serve and `'production'` for build; the config's value overrides the default, and `--mode` overrides the config ✅[^shared] |
| `input` | `string \| string[] \| { [entryAlias: string]: string }`, resolved from the root; the default for `build.rolldownOptions.input`, `build.lib.entry`, `build.ssr` (if true) and `optimizeDeps.entries` when those are not set ✅[^shared] |
| `publicDir` | `string \| false`, default `"public"`; served at `/` in dev and copied as-is to the root of `outDir` in build; `false` disables it ✅[^shared] |
| `cacheDir` | `string`, default `"node_modules/.vite"`, absolute or relative to the root; `--force` or deleting the directory regenerates the cache ✅[^shared]. Fallbacks: §3.4 |
| `logLevel` | `'info' \| 'warn' \| 'error' \| 'silent'`, default `'info'` ✅[^shared] |
| `envDir` | `string \| false`, default `root`; absolute or relative to the root; `false` disables `.env` file loading ✅[^shared] |
| `envPrefix` | `string \| string[]`, default `VITE_`; variables starting with it are exposed through `import.meta.env`; it should not be set to `''`, which would expose all env variables, and Vite throws an error when it detects `''` ✅[^shared] |
| `define` | `Record<string, any>`, made with Oxc's define feature: each value must be a string holding a JSON-serializable value or a single identifier, and non-string values go through `JSON.stringify`; TypeScript users should declare the constants in `vite-env.d.ts` ✅[^shared] |
| `tsconfig` | `string`, a path to one TypeScript config, relative paths resolved from the root; unset, Vite finds the closest matching `tsconfig.json` per file, and setting it is discouraged ✅[^shared] |
| `configLoader` (CLI `--configLoader`) | `'bundle' \| 'runner' \| 'native'`, default `'bundle'`; `runner` is deprecated, and on the CLI `--configLoader native` loads the config with the environment's native runtime ✅[^configts][^cfg] |

### 5.2 `resolve.*`

| Option | Default and behaviour |
|---|---|
| `resolve.alias` | An object or an array of `{ find: string \| RegExp, replacement: string }`; the first defined rules apply first, and with a RegExp `find` the replacement may use patterns such as `$1` ✅[^shared] |
| `resolve.dedupe` | `string[]`; forces the listed dependencies to resolve to the same copy, from the project root ✅[^shared] |
| `resolve.conditions` | `['module', 'browser', 'development\|production']`; `development\|production` becomes `production` when `process.env.NODE_ENV === 'production'` and `development` otherwise ✅[^shared] |
| `resolve.mainFields` | `['browser', 'module', 'jsnext:main', 'jsnext']`, with lower precedence than the `exports` field ✅[^shared] |
| `resolve.extensions` | `['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json']`; omitting extensions for custom import types such as `.vue` is not recommended ✅[^shared] |
| `resolve.preserveSymlinks` | `false`; `true` makes file identity the original path (symlinks not followed) instead of the real path ✅[^shared] |
| `resolve.tsconfigPaths` | `false`; `true` resolves imports through tsconfig `paths`, only for files matched by that tsconfig's `files` or `include`, and never inside `.less` files ✅[^shared] |

The `conditions` and `mainFields` defaults above are the client lists.

### 5.3 `import.meta.env` built-ins

`MODE` (string) is the mode, `BASE_URL` (string) comes from `base`, `PROD` (boolean) is true when the app runs with `NODE_ENV='production'`, `DEV` (boolean) is always the opposite of `PROD`, and `SSR` (boolean) says whether the app runs in the server ✅[^env].

### 5.4 TypeScript compiler options

By default, Vite reads some `tsconfig.json` options from the closest parent tsconfig that matches each file (the `tsconfig` option overrides this, §5.1), and a value set in both places is taken from the Vite config; it ignores `target` (`oxc.target`, default `esnext`, sets the dev target and `build.target` wins in builds); `useDefineForClassFields` defaults to `true` for an ES2022-or-newer target, including ESNext, and to `false` otherwise; `emitDecoratorMetadata` is only partially supported; and the other options that affect the build result are `extends`, `importsNotUsedAsValues`, `preserveValueImports`, `verbatimModuleSyntax`, `jsx`, `jsxFactory`, `jsxFragmentFactory`, `jsxImportSource`, `experimentalDecorators` and `skipLibCheck` ✅[^feat].

### 5.5 Rules (with the source's own strength)

- You **must** set `"isolatedModules": true` under `compilerOptions`, so that TypeScript warns about features that do not work with isolated transpilation, such as `const enum` and implicit type-only imports; and use `import type` / `export type` to avoid type-only imports being incorrectly bundled ✅[^feat].
- When aliasing to file system paths, **always** use absolute paths: relative alias values are used as-is and are not resolved into file system paths ✅[^shared].
- `VITE_*` variables **should not** contain sensitive information such as API keys, because their values are bundled into the source code at build time ✅[^env].
- You **should** add `*.local` to `.gitignore`, since `.env.*.local` files can contain sensitive variables; and restart the server after changing a `.env` file, since the files are loaded when Vite starts ✅[^env].
- Make sure `vite-env.d.ts` has no `import` statements, or the `ImportMetaEnv` augmentation does not work ✅[^env].
- Compare `isSsrBuild` and `isPreview` explicitly against `true` and `false` (recommended), because some tools that load the config pass `undefined` ✅[^cfg].
- `"local"` cannot be a mode name: `loadEnv` throws, because it conflicts with the `.local` suffix of env files ✅[^envts].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

**"The `VITE_` prefix keeps a variable off the client."** A 2026 issue reported that the docs' older wording read as if `VITE_` prevented variables from appearing on the client, when "the exact opposite is true" ✅[^i21592]. Wrong, then: the prefix is what exposes a variable. Variables prefixed with `VITE_` are exposed in client-side source code after bundling, and their values are bundled into the source code at build time, so an API key in one ends up in the client code (the harm); for production deployments, consider a backend server or serverless/edge functions to secure secrets instead ✅[^env].

**"Setting `envPrefix: ''` is a handy way to expose everything."** Wrong: an empty prefix would expose all env variables and leak sensitive information, so Vite throws an error when it detects `''`; to expose one unprefixed variable, use `define`, for example `'import.meta.env.ENV_VARIABLE': JSON.stringify(process.env.ENV_VARIABLE)` ✅[^shared].

**"`.env` values are in `process.env` inside `vite.config.*`."** Wrong: variables from `.env`, `.env.local`, `.env.[mode]` and `.env.[mode].local` are not injected into `process.env` while the config runs, so a `process.env` lookup there sees only what the process environment already had; when `.env*` values must influence the config, load them with `loadEnv` instead ✅[^cfg]. `loadEnv` returns only prefixed variables unless its third argument is `''` (§4.4).

**"`vite build --mode development` gives a development build."** Wrong: it sets the mode to `development`, but `NODE_ENV` stays `production`, so `import.meta.env.PROD` stays `true` and `DEV` stays `false` ✅[^env]. Harm: code guarded by `import.meta.env.DEV` stays out of a build the user believes is a development one. Instead, set `NODE_ENV=development` as well, on the command line (§4.1, last row) or, as the guide shows, in the `.env` file of a different mode (its example is `.env.testing` holding `NODE_ENV=development`) ✅[^env]; v8.4.4 applies that value when the process has no `NODE_ENV` (§3.3 step 10).

**"`NODE_ENV=production` in a `.env` file makes a production build."** Wrong in v8.4.4: from a file only `NODE_ENV=development` is applied. Any other value only logs that it is not supported, because `NODE_ENV=production` could break HMR (hot module replacement) in dev for frameworks like Vue, and the warning says to set `process.env.NODE_ENV` in the Vite config instead ✅[^configts]. Harm: the value in the file is ignored, so the build keeps whatever `NODE_ENV` the command gave it. Setting `NODE_ENV` in the command also works (§4.1).

**"Vite checks my TypeScript types."** Wrong: Vite only transpiles `.ts` files and does not type-check them, and it assumes the IDE and the build process do; for production builds the guide suggests running `tsc --noEmit` in addition to the build, and during development `tsc --noEmit --watch` in a separate process or `vite-plugin-checker` ✅[^feat]. Harm: without such a step, nothing in `vite` or `vite build` reports a type error.

**"Vite follows `paths` in `tsconfig.json` on its own."** Wrong: `resolve.tsconfigPaths: true` can be specified to tell Vite to use `paths`, and the feature has a performance cost and is discouraged by the TypeScript team ✅[^feat]. Its default is `false` (§5.2), so without it Vite does not use `paths`. Harm: an import that relies on `paths` alone does not resolve. Instead, turn the option on, or remap imports with `resolve.alias` or the `imports` and `exports` fields of `package.json`, which the docs prefer to pointing the `tsconfig` option at a file only for its `paths` ✅[^shared].

**"A relative alias like `'./src'` is resolved as a file path."** Wrong: relative alias values are used as-is and are not resolved into file system paths, so always use absolute paths when aliasing to file system paths ✅[^shared]. See §5.5 and `knowledge/js-runtime/subpath-imports.md` for `#` imports, an alternative.

**"Destructuring `import.meta.env` is the same as reading a property."** A 2023 report, on the Vite of that time, found that a `define` of `import.meta.env.FRAME_SOURCE` read through `const { FRAME_SOURCE = … } = import.meta.env` worked in dev but kept extra quotes in the production build, and fixed it by reading the full path, `import.meta.env.FRAME_SOURCE ?? "foo"` ✅[^gist]. It is not re-checked on Vite 8; reading full property paths avoids the question.

**"A linked local package shares the app's React."** Not with `npm link` when the library has its own `react` in its `node_modules` (a devDependency for its tests, say): the bundler follows the symlink and resolves the library's `react` import from the library's own `node_modules`, and the first render throws "invalid hook call" (the harm); check with `npm ls react`, `pnpm why react` or `yarn why react`, where two entries at different paths show the bug, and fix the app with `resolve.dedupe: ['react', 'react-dom']` ✅[^devto]. Also, `npm link` does not invalidate Vite's optimized dependencies: after linking or unlinking, start once with `vite --force`; the docs recommend package-manager overrides instead ✅[^trouble].

### 6.2 Other pitfalls and edge cases

- **CommonJS config and ESM-only packages.** Requiring an ESM-only package from a CommonJS `vite.config.js` fails with `ERR_REQUIRE_ESM` on Node.js 22 and older by default (it may work with `--experimental-require-module` or on Node.js newer than 22), and the docs recommend converting the config to ESM (ECMAScript modules), with `"type": "module"` in the nearest `package.json` or the `.mjs` / `.mts` extension ✅[^trouble].
- **Env edge cases.** A `%NON_EXISTENT%` key in HTML is left unreplaced, unlike `import.meta.env.NON_EXISTENT` in JavaScript, which becomes `undefined`; and reverse-order expansion (`VITE_FOO=foo${VITE_BAR}` before `VITE_BAR=bar`) works, but the docs recommend not relying on it, to avoid interop issues, and say Vite may start emitting warnings for it ✅[^env].
- **The `native` loader.** It runs the original file, so breakpoints map to the original source, but it requires a runtime that supports the config's syntax, such as Node.js 22.18+ for TypeScript files ✅[^cfg].
- **Which type checker.** The features guide suggests `tsc --noEmit`, while the vue-ts starter runs `vue-tsc -b` (§4.6); both run outside Vite, so this is a choice of checker, not a conflict.

### 6.3 Where the docs and the source disagree

- **How `.env` files are parsed.** The guide says Vite uses dotenv to load the files (Rank 1) ✅[^env]. The v8.4.4 source, also Rank 1, parses them with `node:util` `parseEnv` and uses `dotenv-expand` only to expand them (§3.3 steps 8–9). The source is the code that runs, so it settles the tie for v8.4.4; the guide's file names and priorities still hold.
- **`NODE_ENV` in a `.env.[mode]` file.** The guide says it may be set there so that the mode controls it (Rank 1) ✅[^env]. The source (Rank 1, the running code) applies only `NODE_ENV=development` and warns on other values (§3.3 step 10), so the guide's sentence holds only for `development`. A 2023 issue (Rank 6, on Vite 4.4.9) reported a production build despite `NODE_ENV=development` in `.env`, and a maintainer answered that a different mode and its `.env` file are needed ✅[^i14372].
- **`cacheDir` fallback.** The docs say the default becomes `.vite` when no `package.json` is detected (Rank 1) ✅[^shared]. The source code prefers `root/node_modules/.vite` when `node_modules` exists (§3.4), and it settles the tie. The docs' wording holds when there is neither a `package.json` nor a `node_modules` directory.
- **`--configLoader` values.** The docs name `bundle` and `native`; the source also accepts the deprecated `runner` (§3.2 step 3). Both hold: `runner` still works in Vite 8 and goes away in Vite 9.
- ⚖️ open conflict — **what a relative `root` is resolved against.** The Shared Options page says a relative `root` is relative to the current working directory (Rank 1) ✅[^shared]. The `root` doc comment in `config.ts` says relative to the location of the config file itself (Rank 1) ✅[^configts]. Neither saved page settles it, and an absolute `root` avoids the question.

## References

- [Configuring Vite](https://vite.dev/config/) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: §1 thesis, §3.2 lookup and bundle loader, §4.4, §5.1 `configLoader`, §5.5 flags rule, §6.1 env in config, §6.2 native loader. [^cfg]
- [Shared Options](https://vite.dev/config/shared-options) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: §5.1, §5.2, §5.5 alias rule, §6.1 `envPrefix` and alias, §6.3. [^shared]
- [Env Variables and Modes](https://vite.dev/guide/env-and-mode) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: Summary, §1, §3.3, §4.1–4.3, §4.5, §5.3, §5.5, §6.1–6.3. [^env]
- [Features: TypeScript](https://vite.dev/guide/features) — Vite team, living. Rank 1. Backs: §4.5 client types, §5.4, §5.5 `isolatedModules`, §6.1 type checking and `paths`. [^feat]
- [Deploying a Static Site](https://vite.dev/guide/static-deploy) — Vite team, living. Rank 1. Backs: §4.7. [^deploy]
- [Troubleshooting](https://vite.dev/guide/troubleshooting) — Vite team, living. Rank 1. Backs: §6.1 `npm link` and `--force`, §6.2 ESM-only packages. [^trouble]
- [JavaScript API (docs/guide/api-javascript.md at v8.4.4)](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/docs/guide/api-javascript.md) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: §2 config types and `command`. [^api]
- [packages/vite/src/node/config.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/config.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: §2, §3, §5.1 `base` warnings and `configLoader`, §6.1 `NODE_ENV` warning, §6.2, §6.3. [^configts]
- [packages/vite/src/node/env.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/env.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: §3.3 file list, parsing, expansion, filter and priority, §5.5 `local` mode. [^envts]
- [packages/vite/src/node/constants.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/constants.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: §3.2 config file order. [^consts]
- [create-vite template-vue-ts package.json at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/create-vite/template-vue-ts/package.json) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: §4.6. [^tpl]
- [NODE_ENV=development doesn't effect `vite build` (issue #14372)](https://github.com/vitejs/vite/issues/14372) — vitejs/vite issue tracker, 2023. Rank 6. Backs: §6.3 report on Vite 4.4.9 and maintainer answer. [^i14372]
- [Improve clarity around VITE_* exposure to client (issue #21592)](https://github.com/vitejs/vite/issues/21592) — vitejs/vite issue tracker, 2026. Rank 6. Backs: §6.1 the `VITE_` misreading. [^i21592]
- [vite-define-issues.md](https://gist.github.com/NickTomlin/0c824179c26e81735986759562596f68) — Nick Tomlin (gist), 2023. Rank 6. Backs: §6.1 destructuring `import.meta.env` with `define`. [^gist]
- [The two-Reacts bug: when packages aren't singletons](https://dev.to/r9v/the-two-reacts-bug-when-packages-arent-singletons-492h) — r9v (DEV Community), 2026. Rank 6. Backs: §6.1 duplicate React with `npm link` and `resolve.dedupe`. [^devto]

## Related

- `vite/configuration/config-loading-and-modes.md` — how the config file is loaded, the mode and `NODE_ENV`, the env files, with the lab run.
- `vite/configuration/env-variables-and-modes.md` — env files, `import.meta.env`, `loadEnv`, `define` and typing as lookup tables.
- `vite/configuration/shared-and-resolve-options.md` — `root`, `base`, `cacheDir`, `resolve.*` and TypeScript handling as lookup tables.
- `js-runtime/subpath-imports.md` — `#` subpath imports and TypeScript `paths` across tools, an alternative to `resolve.alias`.
- `javascript/modules/es-modules.md` — what `import.meta` is.
- `js-runtime/node-type-stripping.md` — erasable TypeScript syntax, the same constraint `isolatedModules` enforces.
- `bun/fundamentals/configuration-and-environment.md` — Bun's `.env` load order and `define`, for comparison.
- `operations/config-at-startup.md` — runtime configuration for services, the contrast to build-time env replacement.
- `vite/configuration/index.md` — the subtopic index.
