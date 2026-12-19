---
schema: knowledge-doc/v1
type: concept
topic: vite/configuration
status: verified
applies-to: ["vite 8.4.4 (source read at tag v8.4.4)", "vite.dev docs as published on 2026-12-16 (pages labelled v8.4.2)", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, configuration, config-file, define-config, config-loader, modes, node-env, env-files, load-env]
derived-from: [vite/configuration/configuration-deep-dive.md]
ranked-sources: true
---

# How Vite 8 loads its config, picks the mode and reads `.env` files

## Summary
**TL;DR:** Vite resolves the config first and loads the `.env*` files only afterwards, so their variables are not in `process.env` while `vite.config.*` runs; `loadEnv` is the way to read them there ✅[^cfg]. The mode picks the `.env.[mode]` files and becomes `import.meta.env.MODE`, while `NODE_ENV` decides `import.meta.env.PROD` and `DEV`: two different concepts ✅[^env]. So `vite build --mode staging` reads `.env.staging` and still builds with `PROD=true` ✅[^lab].
**Use this when:** you write the function form of `vite.config.*`, add a `staging` mode, wonder why a `.env` value is `undefined` in the config or in the browser, or a build you meant as a development one ships with `PROD=true`.
**Not this doc:** env file names, `import.meta.env` keys, `loadEnv`, `define` and typing as lookup tables → `vite/configuration/env-variables-and-modes.md`; `root`, `base`, `cacheDir`, `resolve.*` and TypeScript handling → `vite/configuration/shared-and-resolve-options.md`.

## Problem
One project runs as a dev server, a production build and perhaps a staging build, and some values must differ between them. Without the loading order in mind, three things surprise people. A `process.env.X` read inside `vite.config.*` sees only what the process environment already had, not the `X` written in `.env` ✅[^cfg]. `vite build --mode development` sets the mode but leaves `NODE_ENV` at `production`, so `import.meta.env.DEV` stays `false` ✅[^env], unless an env file read for that mode (such as `.env.development`) sets `NODE_ENV=development` and the process started without `NODE_ENV` (How it works 7). And a variable named `VITE_…` is not hidden by its prefix: the prefix is what exposes it, and its value is bundled into the client code at build time ✅[^env].

## Mental model
**Analogy:** a restaurant. The config file is the recipe card, the **mode** is tonight's menu (`staging`), the `.env.[mode]` files are the ingredients laid out for that menu, and `import.meta.env` is the printed menu handed to every guest. Whatever is printed on the menu is public, which is why a `VITE_` variable must not hold a secret ✅[^env]. `NODE_ENV` is a separate switch on the kitchen wall (an environment variable of the Node.js process): it says whether the kitchen cooks in production style, whatever the menu.

**Artifact:** a config in the function form, which receives the command and the mode and reads `.env` values itself ✅[^cfg][^configts]:
```ts
// vite.config.ts
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  // command: 'serve' (vite, vite preview) or 'build' (vite build)
  const env = loadEnv(mode, process.cwd(), '') // '' = every variable, not only VITE_ ones
  return {
    define: { __APP_ENV__: JSON.stringify(env.APP_ENV) },
    server: { port: env.APP_PORT ? Number(env.APP_PORT) : 5173 },
  }
})
```
`defineConfig` is a type helper that accepts a config object or a function receiving `ConfigEnv`, which is `{ command: 'build' | 'serve', mode: string, isSsrBuild?: boolean, isPreview?: boolean }` ✅[^configts]; `command` is `serve` in dev and preview and `build` in build ✅[^api].

## How it works
**Five actors:**
- **You** — your job: start Vite, via a CLI (command-line interface) command such as `vite build --mode staging`, or via an inline config passed to the JavaScript API (application programming interface).
- **`resolveConfig`** — its job: settle `NODE_ENV`, the mode and the final config, via the function of that name in `config.ts` ✅[^configts].
- **The config loader** — its job: turn `vite.config.*` into a JavaScript value, via one of `bundle`, `native` or `runner` ✅[^configts].
- **`loadEnv`** — its job: read and filter the `.env*` files of the mode, via `env.ts` ✅[^envts].
- **Vite's client transform** — its job: put the `import.meta.env` values into client code, via globals during dev and static replacement at build time ✅[^env].

```
ALL LOCAL, inside the Vite (Node.js) process; nothing leaves the machine
  you: vite build --mode staging
     │
     ▼
  resolveConfig ── NODE_ENV unset? ask Vite Task; still unset? set the default
     │             build ConfigEnv { command, mode, isSsrBuild, isPreview }
     ▼
  config loader ── --config path, or the first vite.config.{js,mjs,ts,cjs,mts,cts}
     │             bundle (default) | native | runner (deprecated)
     ▼
  resolveConfig ── call the exported function with ConfigEnv, await it
     │             mergeConfig(file config = defaults, inline/CLI config = overrides)
     │             mode = --mode › config.mode › default ; envDir = root unless set
     ▼
  loadEnv ──────── .env, .env.local, .env.<mode>, .env.<mode>.local
     │             keep VITE_* only; VITE_* already in process.env win
     ▼
  resolveConfig ── NODE_ENV=development from a file → NODE_ENV (only if the process had none)
     ▼
  client transform ── import.meta.env.*: globals in dev, constants replaced in the build
```

1. **resolveConfig (local): `NODE_ENV` and `ConfigEnv` first.**
   - Takes `defaultMode = 'development'` and `defaultNodeEnv = 'development'` unless its caller passes others ✅[^configts]; with `vite build` and no `NODE_ENV` given, the docs' table shows `NODE_ENV` and the mode both `production` ✅[^env].
   - If `NODE_ENV` is not set in the process, asks Vite Task for it (`getEnv('NODE_ENV')`), and if that gives nothing sets it to `defaultNodeEnv` before loading the config, because some dependencies such as `@vue/compiler-*` rely on it ✅[^configts].
   - Vite Task is a task runner: `config.ts` imports its client from `@voidzero-dev/vite-task-client`, and the comment on this step says that when `NODE_ENV` is not set locally Vite asks Vite Task for it, and that the runner also records the env in the build's cache key ✅[^configts]. When Vite does not run under it, the step falls through to `defaultNodeEnv` (our reading).
   - Sets `isSsrBuild` to true only when the command is `build` and `build.ssr` is set ✅[^configts].
2. **Config loader (local): find the file.**
   - A path given with `--config` is resolved relative to the current working directory ✅[^cfg].
   - Otherwise it tries `vite.config.js`, `vite.config.mjs`, `vite.config.ts`, `vite.config.cjs`, `vite.config.mts`, `vite.config.cts`, in that order ✅[^consts], in the inline root (or the current directory), takes the first that exists, and goes on without a file config when none does ✅[^cfg][^configts].
3. **Config loader (local): load it.**
   - Any `configLoader` other than `bundle`, `runner` or `native` throws, and `runner` logs a warning that it will be removed in Vite 9 ✅[^configts].
   - `bundle` (the default) has Rolldown bundle the config into a temporary file, written with an inline source map to `node_modules/.vite-temp`, and loads that ✅[^cfg].
   - `native` imports the file directly (a fresh import, or `import()` with a `?t=` timestamp), and `runner` loads it through `runnerImport` ✅[^configts].
4. **resolveConfig (local): call and merge.**
   - A function export is called with `ConfigEnv` and awaited, so it may be async; a result that is not an object throws `config must export or return an object.` ✅[^configts].
   - The file's config goes to `mergeConfig` as the defaults, with the inline (CLI or API) config as the overrides ✅[^configts].
5. **resolveConfig (local): mode and `envDir`.** The inline or `--mode` value wins, then the config file's `mode`, then the default; `envDir` is resolved against the root, is the root when unset, and stays `false` when set to `false` ✅[^configts]. Only now are the env files read, because which files to load depends on `root`, `envDir` and the final mode ✅[^cfg].
6. **loadEnv (local): read, expand, filter.**
   - Reads `.env`, `.env.local`, `.env.<mode>` and `.env.<mode>.local` inside `envDir`, and nothing when `envDir` is `false` ✅[^envts]; a mode-specific file takes precedence over a generic one, and variables defined only in `.env` or `.env.local` stay available ✅[^env].
   - Parses each file with `parseEnv` from `node:util`; a `NODE_ENV` found in a file is not written to `NODE_ENV` but stored as `process.env.VITE_USER_NODE_ENV` when that is unset ✅[^envts].
   - Expands values with `dotenv-expand` against a copy of `process.env` (the global one is not changed), keeps only keys that start with a prefix (`envPrefix`, default `VITE_`), and copies prefixed variables already in `process.env` in last, so they win over the files ✅[^envts][^shared].
7. **resolveConfig (local): `NODE_ENV` from a file.** Only when the process had no `NODE_ENV` (step 1): a `NODE_ENV=development` from a file sets `NODE_ENV` to `development`, and any other value only logs a warning ✅[^configts]. When the process already had `NODE_ENV`, the file's value is neither applied nor warned about, so step 7 does nothing.
8. **Client transform (local, then shipped): `import.meta.env`.** The constants are defined as globals during dev and statically replaced at build time ✅[^env]. `MODE` is the mode, `PROD` is true when the app runs with `NODE_ENV='production'`, `DEV` is its opposite, and only `VITE_` variables appear, always as strings ✅[^env]. Whatever is replaced here is in the files the browser downloads.

## Worked example
The lab project (vite 8.4.4) has four env files, an `index.html` whose title is `%VITE_TITLE%`, and a `src/main.js` that logs `import.meta.env.VITE_PUB`, `DB_PASSWORD`, `MODE`, `PROD` and `DEV` ✅[^lab]:

| File | Content |
|---|---|
| `.env` | `VITE_PUB=from-env`, `DB_PASSWORD=hunter2`, `VITE_TITLE=Lab` |
| `.env.production` | `VITE_PUB=from-env-production` |
| `.env.production.local` | `VITE_PUB=from-env-production-local` |
| `.env.staging` | `VITE_PUB=from-env-staging` |

Three builds, no `NODE_ENV` in the shell ✅[^lab]:

| Command | `VITE_PUB` | `DB_PASSWORD` | `MODE` | `PROD` | `DEV` |
|---|---|---|---|---|---|
| `npx vite build --mode production` | `from-env-production-local` | `undefined` | `production` | `true` | `false` |
| `npx vite build --mode staging` | `from-env-staging` | `undefined` | `staging` | `true` | `false` |
| `VITE_PUB=from-shell npx vite build` | `from-shell` | — | — | — | — |

Reading it through the steps:
1. **Step 1.** The shell gave no `NODE_ENV`, and both builds ran with `PROD=true`, so `NODE_ENV` was `production`; the docs' table gives `vite build` that value ✅[^env][^lab].
2. **Steps 5–6, production.** Three files define `VITE_PUB`; `.env.production.local` won over `.env.production`, which won over `.env` ✅[^lab].
3. **Steps 5–6, staging.** `--mode staging` picked `.env.staging`, and `MODE` became `staging`, but `PROD` stayed `true` and `DEV` `false`: the mode chose the files, not `NODE_ENV` ✅[^lab].
4. **Step 6, the filter.** `DB_PASSWORD` has no `VITE_` prefix, so it was `undefined` in the app, and the string `hunter2` appeared 0 times in the bundle ✅[^lab].
5. **Step 6, priority.** `VITE_PUB` set in the shell beat every `.env` file ✅[^lab], because it was already in `process.env`, and those are copied in last ✅[^envts].
6. **Step 8, HTML (HyperText Markup Language).** `%VITE_TITLE%` in `index.html` became `Lab` in the built page ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `vite build --mode development` | The mode is `development`, but `NODE_ENV` stays `production`, so `PROD` stays `true` and `DEV` `false` ✅[^env], unless an env file read for that mode (such as `.env.development`) sets `NODE_ENV=development` and the process had no `NODE_ENV` (step 7) | Mode and `NODE_ENV` are separate. For a development build, set `NODE_ENV=development` as well, on the command line or in the `.env` file of a different mode (the guide's example is `.env.testing`) ✅[^env]; v8.4.4 applies the file's value only when the process had no `NODE_ENV` ✅[^configts] |
| `NODE_ENV=production` (or any value but `development`) in a `.env` file | The value is ignored. When the process had no `NODE_ENV`, Vite logs that it is not supported in the `.env` file and says to set `process.env.NODE_ENV` in the Vite config instead ✅[^configts]; when the process had one, nothing is logged | `NODE_ENV=production` from a file could break HMR (hot module replacement) in dev for frameworks like Vue ✅[^configts] |
| The guide says `NODE_ENV` may be set in a `.env.[mode]` file so the mode controls it ✅[^env] | In v8.4.4 that holds only for `development` (step 7) ✅[^configts]. A 2023 issue on Vite 4.4.9 reported a production build despite `NODE_ENV=development` in `.env`; a maintainer answered that a different mode and its `.env` file are needed ✅[^i14372] | The source is the code that runs |
| `process.env.APP_PORT` read in `vite.config.*`, with `APP_PORT` only in `.env` | `undefined`: the config sees only what the process environment already had ✅[^cfg] | The files are loaded after the config; call `loadEnv` instead (the Mental model artifact) ✅[^cfg] |
| `isSsrBuild` or `isPreview` tested for truthiness | Some tools that load the config pass `undefined`, so the docs recommend comparing against `true` and `false` explicitly ✅[^cfg] | Both are optional in `ConfigEnv` ✅[^configts] |
| A mode named `local` | `loadEnv` throws ✅[^envts] | It conflicts with the `.local` suffix of env files ✅[^envts] |
| A `.env` file edited while `vite` runs | Not picked up; restart the server ✅[^env] | The files are loaded when Vite starts ✅[^env] |
| A CommonJS `vite.config.js` requires an ESM-only package | Fails with `ERR_REQUIRE_ESM` on Node.js 22 and older by default; it may work with `--experimental-require-module` or on Node.js newer than 22 ✅[^trouble] | The docs recommend converting the config to ESM (ECMAScript modules): `"type": "module"` in the nearest `package.json`, or the `.mjs` / `.mts` extension ✅[^trouble] |
| No `vite.config.*` file | Vite goes on without a file config ✅[^configts] | Inline and default values still apply |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `configLoader: 'bundle'` (default) | The default; Rolldown bundles the config before it runs ✅[^cfg], so the runtime need not understand the file's syntax itself | Writes a temporary file with an inline source map to `node_modules/.vite-temp` ✅[^cfg] |
| `configLoader: 'native'` (`--configLoader native`) | Runs the original file, so breakpoints map to the original source ✅[^cfg] | Needs a runtime that supports the config's syntax, such as Node.js 22.18+ for TypeScript files ✅[^cfg] |
| `configLoader: 'runner'` | Still accepted in Vite 8, loading through `runnerImport` ✅[^configts] | Deprecated; logs a warning that it will be removed in Vite 9 ✅[^configts] |

## Takeaways
- Never read `.env` values through `process.env` in `vite.config.*`; use `loadEnv(mode, …)` in the function form. [rule-candidate]
- Treat every `VITE_` variable as public; keep secrets out of them. [rule-candidate]
- Pick the env files with `--mode`; pick development or production behaviour with `NODE_ENV`. For a non-production build in a custom mode, set `NODE_ENV=development` (only that value is accepted from a `.env` file).
- Compare `isSsrBuild` and `isPreview` with `=== true`, not by truthiness.
- Restart the dev server after editing a `.env` file.

## Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Configuring Vite](https://vite.dev/config/) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: Summary, Problem, artifact, How it works 2, 3, 5, Edge cases (env in config, flags), Trade-offs. [^cfg]
- [Env Variables and Modes](https://vite.dev/guide/env-and-mode) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: Summary, Problem, Mental model, How it works 1, 6, 8, Worked example 1, Edge cases (mode vs `NODE_ENV`, restart). [^env]
- [Shared Options](https://vite.dev/config/shared-options) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: How it works 6 (`envPrefix` default). [^shared]
- [Troubleshooting](https://vite.dev/guide/troubleshooting) — Vite team, living. Rank 1. Backs: Edge cases (ESM-only packages). [^trouble]
- [JavaScript API (docs/guide/api-javascript.md at v8.4.4)](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/docs/guide/api-javascript.md) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: artifact (`command`). [^api]
- [packages/vite/src/node/config.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/config.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: artifact (`ConfigEnv`), How it works 1–5 and 7, Edge cases (`NODE_ENV` in a file, no config file), Trade-offs (`runner`). [^configts]
- [packages/vite/src/node/env.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/env.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: How it works 6, Worked example 5, Edge cases (`local` mode). [^envts]
- [packages/vite/src/node/constants.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/constants.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: How it works 2 (file order). [^consts]
- [NODE_ENV=development doesn't effect `vite build` (issue #14372)](https://github.com/vitejs/vite/issues/14372) — vitejs/vite issue tracker, 2023. Rank 6. Backs: Edge cases (report on Vite 4.4.9 and maintainer answer). [^i14372]
- `vite/configuration/configuration-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/configuration/env-variables-and-modes.md` — env files, `import.meta.env`, `loadEnv`, `define` and typing as lookup tables.
- `vite/configuration/shared-and-resolve-options.md` — `root`, `base`, `cacheDir`, `resolve.*` and what Vite does with TypeScript.
- `vite/configuration/configuration-deep-dive.md` — the full narrative and the docs-versus-source conflicts.
- `operations/config-at-startup.md` — runtime configuration for services, the contrast to build-time env replacement.
- `bun/fundamentals/configuration-and-environment.md` — Bun's `.env` load order and `define`, for comparison.
