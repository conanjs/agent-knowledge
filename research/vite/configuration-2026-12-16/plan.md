# Plan: Vite 8 configuration (config file, modes, env files, shared and resolve options)

- Request (V, 2026-12-16): research Vite 8 (latest 8.4.4, released 2026-12-15) end to end into a knowledge-base topic with best practices; this run covers CONFIGURATION.
- Run folder: `research/vite/configuration-2026-12-16`
- `topic:` `vite/configuration` (exists, scaffolded, no docs yet)
- `MODE`: full-verified
- `CAP`: 4 sources per profile
- Versions to target: vite 8.4.4 (npm registry, 2026-12-16), Node.js engines `^20.19.0 || >=22.12.0`. Where a claim depends on code, prefer the vitejs/vite source at tag `v8.4.4` (for example `packages/vite/src/node/config.ts`, `env.ts`, `constants.ts`, `packages/vite/types/importMeta.d.ts`, `packages/vite/client.d.ts`).
- Synthesis target (later, by V): a concept on config loading and modes, a reference for env variables and modes, a reference for shared and resolve options.

## Question

How does Vite 8 find, load and resolve its configuration, how do modes and `.env` files feed `import.meta.env` and `define`, what do the shared options (`root`, `base`, `publicDir`, `cacheDir`, `logLevel`) and the `resolve.*` options do with their exact defaults, how does Vite handle TypeScript, and which rules and pitfalls must a user know?

## Sub-questions per profile

### taxonomy
Find the official names and boundaries of every concept this run covers, as Vite 8 uses them, so the later workers search for the right things:
- the config file names and extensions Vite looks for, `--config`, `defineConfig`, `UserConfig` vs resolved config, the `ConfigEnv` fields (`command`, `mode`, `isSsrBuild`, `isPreview`), conditional and async config, `mergeConfig` if documented;
- the `--configLoader` values (`bundle`, `runner`, `native`) and their exact names;
- "mode" vs `NODE_ENV` vs `command` (`serve`/`build`), the env file names (`.env`, `.env.local`, `.env.[mode]`, `.env.[mode].local`), `envPrefix`, `envDir`, `loadEnv`, the `import.meta.env` built-ins (`MODE`, `BASE_URL`, `PROD`, `DEV`, `SSR`), HTML env replacement, `define`;
- the shared and `resolve.*` option names in scope (`resolve.alias`, `conditions`, `mainFields`, `extensions`, `dedupe`, `preserveSymlinks`, and the tsconfig paths option if Vite 8 has one), and the option groups owned by sibling runs (`server.*`, `preview.*`, `build.*`, `optimizeDeps.*`, `ssr.*`, `environments`, `plugins`, `css.*`, `json.*`, `worker.*`), named only.
Seeds: https://vite.dev/config/ , https://vite.dev/guide/cli

### ground-truth
Find the exact behaviour, defaults and rules (Rank 1: vite.dev docs and the vitejs/vite source at v8.4.4):
- config file resolution order, ESM/CJS handling, what each `--configLoader` does and its limits (default `bundle`; `runner` and `native` caveats), the function and async forms of config, what `isSsrBuild` and `isPreview` are set to and when;
- the default mode per command, how `--mode` and `NODE_ENV` interact (including `NODE_ENV` set in a `.env` file), env file load order and priority, the rule that existing process env vars win over files, variable expansion, `envPrefix` default and the ban on an empty prefix, `envDir` default and `false` if supported, `loadEnv(mode, envDir, prefixes)` signature and that `.env` is not loaded into the config file by default;
- `import.meta.env` built-ins and their types, `vite/client` types, augmenting `ImportMetaEnv` and `ImportMeta`, the strict typing option if any, `%VITE_X%` replacement in HTML and what happens to missing keys;
- `define`: value format (JSON-serializable or expression string), how replacement is done in dev vs build (Oxc / Rolldown in Vite 8), and its typing advice;
- each in-scope `resolve.*` option with its default value (for example the default `conditions`, `mainFields` and `extensions` lists), alias forms (object, array of `{ find, replacement, customResolver }`), absolute-path rule for aliases, tsconfig `paths` support;
- `root`, `base` (accepted forms, relative base), `publicDir` (`false`), `cacheDir` default, `logLevel` values;
- TypeScript: transpile only, no type check, `isolatedModules` / `verbatimModuleSyntax` advice, and the exact list of `tsconfig` `compilerOptions` Vite reads and what each changes.
Seeds: https://vite.dev/config/shared-options , https://vite.dev/guide/env-and-mode

### practitioner
Find how teams apply these options in real projects, with concrete config and outputs: typing `import.meta.env` (`vite-env.d.ts`), running `tsc --noEmit` or `vue-tsc` beside Vite, a `staging` mode with `.env.staging`, reading env inside `vite.config.ts` with `loadEnv`, aliases with `fileURLToPath(new URL(..., import.meta.url))` kept in sync with tsconfig `paths`, monorepo `envDir` and `resolve.dedupe`, `base` for sub-path deploys. Prefer the Vite docs' own examples and the starter templates (`create-vite`), then maintainer or framework docs (Rank 3), then well-known practitioner write-ups.
Seed: https://vite.dev/guide/features

### pitfall
Find what goes wrong and the false beliefs, each with the harm and the fix as the source states it: secrets exposed through `VITE_` variables or an over-broad `envPrefix`; `process.env` in client code; expecting `.env` values inside `vite.config.*`; `NODE_ENV` vs mode confusion (`NODE_ENV=production` in `.env`, a `development` build); `import.meta.env` accessed dynamically or destructured and not replaced; `define` values not JSON-stringified, or `define` used where an env var belongs; relative alias paths; assuming tsconfig `paths` or type errors are handled by Vite; `isolatedModules` errors on type re-exports; `.env.*.local` committed; config loader limits (for example `native` and TypeScript, the bundled config's temporary file and `__dirname`); `base` without a trailing slash; symlinked packages and `preserveSymlinks`, duplicate React and `dedupe`.
Seed: https://vite.dev/guide/troubleshooting

## Out of scope (sibling runs and existing docs)

- Sibling Vite runs, named only in the doc: dev server and `server.*`, `optimizeDeps.*`, HMR (`vite/dev-server/`); `build.*`, Rolldown options, CSS, assets, library mode, targets (`vite/build/`); plugins, the `config` / `configResolved` hooks, `apply` (`vite/plugins/`); `ssr.*`, `environments`, the JavaScript API (`resolveConfig`, `createServer`) (`vite/environments-and-ssr/`); performance and failures outside config (`vite/performance-and-troubleshooting/`); Vitest's own config (`vite/vitest/`).
- Shared options outside this run's list (`css.*`, `json.*`, `oxc` / `esbuild` transform options beyond TypeScript handling, `assetsInclude`, `worker.*`, `html.cspNonce`, `appType`, `future`, `experimental`): listed in the option map only.
- Existing docs to link, not repeat:
  - `knowledge/js-runtime/subpath-imports.md`: `#` imports and TypeScript `paths` across tools (the doc links it from the alias section).
  - `knowledge/bun/fundamentals/configuration-and-environment.md`: Bun's `.env` load order and `[define]`, for comparison only.
  - `knowledge/js-runtime/node-type-stripping.md`: erasable TypeScript syntax, related to `isolatedModules`.
  - `knowledge/javascript/modules/es-modules.md`: what `import.meta` is.
  - `knowledge/operations/config-at-startup.md`: runtime config for services (contrast with build-time env replacement).

## Seeds per profile

| Profile | Seeds |
|---|---|
| taxonomy | https://vite.dev/config/ , https://vite.dev/guide/cli |
| ground-truth | https://vite.dev/config/shared-options , https://vite.dev/guide/env-and-mode |
| practitioner | https://vite.dev/guide/features |
| pitfall | https://vite.dev/guide/troubleshooting |

Instruction to every worker: eight other research sessions fetch at the same time; on HTTP 429 back off (wait, then one retry) rather than retry hard, and record a source as unavailable instead of hammering it.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers at CAP 4 (about 135k each) | ~540k |
| Judge, round 1 (up to 80 claims at about 2,600 each) | ~210k |
| Orchestrator (reading passages, writing, scripts) | ~150k |
| Expected total (1 judge round) | ~900k |
| Worst case (2 patch rounds, 3 judge rounds) | ~1.35M |
