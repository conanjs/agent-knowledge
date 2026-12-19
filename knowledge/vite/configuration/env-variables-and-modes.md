---
schema: knowledge-doc/v1
type: reference
topic: vite/configuration
status: verified
applies-to: ["vite 8.4.4 (source read at tag v8.4.4)", "vite.dev docs as published on 2026-12-16 (pages labelled v8.4.2)", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vite-8, env-files, dotenv, modes, node-env, import-meta-env, env-prefix, env-dir, load-env, define, typescript]
derived-from: [vite/configuration/configuration-deep-dive.md]
ranked-sources: true
---

# Vite 8 env variables, modes and `define`: lookup tables

## Summary
**TL;DR:** Vite reads `.env`, `.env.local`, `.env.[mode]` and `.env.[mode].local` from `envDir`, a mode-specific file winning over a generic one ✅[^envts][^env]. Only variables whose name starts with `envPrefix` (default `VITE_`) reach `import.meta.env`, as strings, and their values are bundled into the client code at build time, so none may hold a secret ✅[^shared][^env]. `PROD` and `DEV` follow `NODE_ENV`, not the mode, and from a `.env` file Vite accepts only `NODE_ENV=development` ✅[^env][^configts].
**Use this when:** you name env files, add a mode, type `import.meta.env`, call `loadEnv`, write a `define` entry or `%VAR%` in `index.html`, or look up what `PROD`, `DEV` and `MODE` will be for a command.
**Not this doc:** the order in which Vite loads the config and the env files, and a worked lab run → `vite/configuration/config-loading-and-modes.md`.

## Scope
Vite 8.4.4 source (`env.ts`, `config.ts`) and the vite.dev pages Env Variables and Modes, Shared Options and Features as published on 2026-12-16. An **env variable** here is a `NAME=value` line in a `.env*` file or a variable of the process environment; the **mode** is a name (`development`, `production`, `staging`…) that picks the `.env.[mode]` files; `NODE_ENV` is the process environment variable that decides `PROD` and `DEV`. The `.env*` file names below assume `envDir` is not `false`.

## Catalog
### Env files and priority
| File or source | Read when | Wins over |
|---|---|---|
| `.env` | every mode ✅[^envts] | nothing; a variable defined only here stays available ✅[^env] |
| `.env.local` | every mode ✅[^envts] | `.env`: the docs do not rank the two, but in the lab `.env.local` (`VITE_T=local`) beat `.env` (`VITE_T=base`) ✅[^lab]; a variable defined only here stays available ✅[^env] |
| `.env.[mode]` | the mode matches ✅[^envts] | the generic files ✅[^env] |
| `.env.[mode].local` | the mode matches ✅[^envts] | in the lab, `.env.production.local` won over `.env.production` and `.env` ✅[^lab] |
| A prefixed variable already in `process.env` (set in the shell, for example) | always ✅[^envts] | every file ✅[^envts]; in the lab `VITE_PUB=from-shell` beat all three files ✅[^lab] |

### Options
| Option | Type | Default | Effect |
|---|---|---|---|
| `mode` | `string` | `'development'` for serve, `'production'` for build ✅[^shared] | Picks the `.env.[mode]` files and becomes `import.meta.env.MODE` ✅[^env]; the config's value overrides the default and `--mode` overrides the config ✅[^shared] |
| `envDir` | `string \| false` | `root` ✅[^shared] | Where the env files are read; absolute or relative to the root; `false` disables `.env` file loading ✅[^shared] |
| `envPrefix` | `string \| string[]` | `VITE_` ✅[^shared] | Variables starting with it are exposed through `import.meta.env`; it should not be `''`, which would expose every env variable, and Vite throws an error when it detects `''` ✅[^shared] |
| `define` | `Record<string, any>` | — | Global constant replacements made with Oxc's define feature: each value must be a string holding a JSON-serializable (JavaScript Object Notation) value or a single identifier, and non-string values go through `JSON.stringify` ✅[^shared] |

### `import.meta.env` keys
| Key | Type | Value |
|---|---|---|
| `MODE` | `string` | The mode ✅[^env] |
| `BASE_URL` | `string` | From `base` ✅[^env] |
| `PROD` | `boolean` | `true` when the app runs with `NODE_ENV='production'` ✅[^env] |
| `DEV` | `boolean` | Always the opposite of `PROD` ✅[^env] |
| `SSR` | `boolean` | Whether the app runs in the server ✅[^env] |
| `VITE_*` | `string` | The variable's value, always as a string ✅[^env]; with `VITE_SOME_KEY=123`, it logs `"123"` ✅[^env] |
| A name without the prefix | — | `undefined`: `DB_PASSWORD=foobar` logs `undefined` ✅[^env]; in the lab, `hunter2` appeared 0 times in the bundle ✅[^lab] |

### `NODE_ENV` and mode per command
| Command | `NODE_ENV` | Mode |
|---|---|---|
| `vite build` | `"production"` | `"production"` ✅[^env] |
| `vite build --mode development` | `"production"`, unless an env file read for that mode (such as `.env.development`) sets `NODE_ENV=development` and the process had no `NODE_ENV` (How it works 7 of `vite/configuration/config-loading-and-modes.md`) | `"development"` ✅[^env] |
| `NODE_ENV=development vite build` | `"development"` | `"production"` ✅[^env] |
| `NODE_ENV=development vite build --mode development` | `"development"` | `"development"` ✅[^env] |
| `vite build --mode staging` (lab) | `PROD=true`, so `"production"` | `"staging"` ✅[^lab] |

### `NODE_ENV` written in a `.env*` file
Only `NODE_ENV=development` is applied, and only when the process started without `NODE_ENV`; any other value is ignored, with a warning only in that same case. The rule, its source and the warning text: How it works 7 and Edge cases of `vite/configuration/config-loading-and-modes.md`.

### `loadEnv(mode, envDir, prefixes)`
| Behaviour | Detail |
|---|---|
| Third argument `''` | Loads every variable, regardless of the `VITE_` prefix ✅[^cfg] |
| Files | Reads each file that exists as a regular file or a FIFO (named pipe), parsed with `parseEnv` from `node:util` ✅[^envts] |
| Expansion | `dotenv-expand` against a copy of `process.env`, so the global `process.env` is not changed ✅[^envts] |
| `NODE_ENV` in a file | Not written to `NODE_ENV`; stored as `process.env.VITE_USER_NODE_ENV` when that is unset ✅[^envts] |
| Mode `'local'` | Throws: it conflicts with the `.local` suffix of env files ✅[^envts] |

### Expansion examples (with `KEY=123` in the same `.env`)
| Line | Value |
|---|---|
| `NEW_KEY1=test$foo` | `test` ✅[^env] |
| `NEW_KEY2=test\$foo` | `test$foo`: escape a literal `$` with `\` ✅[^env] |
| `NEW_KEY3=test$KEY` | `test123` ✅[^env] |

### TypeScript typing
| What | Where | Effect |
|---|---|---|
| `vite/client` in `compilerOptions.types`, or `/// <reference types="vite/client" />` | `tsconfig.json`, or a `.d.ts` file | The client types, including `import.meta.env` ✅[^feat] |
| `interface ImportMetaEnv { readonly VITE_APP_TITLE: string }` and `interface ImportMeta { readonly env: ImportMetaEnv }` | `src/vite-env.d.ts` | IntelliSense for your `VITE_` variables ✅[^env] |
| `strictImportMetaEnv: unknown` inside `interface ViteTypeOptions` | `src/vite-env.d.ts` | `ImportMetaEnv` disallows unknown keys ✅[^env] |
| Declarations of `define` constants | `vite-env.d.ts` | Types for the replaced globals ✅[^shared] |

### HTML (HyperText Markup Language) replacement
| In `index.html` | Result |
|---|---|
| `<title>%VITE_TITLE%</title>` with `VITE_TITLE=Lab` | `<title>Lab` in the built page ✅[^lab] |
| `%NON_EXISTENT%` | Left unreplaced, unlike `import.meta.env.NON_EXISTENT` in JavaScript, which becomes `undefined` ✅[^env] |

### `define` forms
| Entry | Use |
|---|---|
| `'import.meta.env.ENV_VARIABLE': JSON.stringify(process.env.ENV_VARIABLE)` | Exposes one unprefixed variable instead of setting `envPrefix: ''` ✅[^shared] |
| `__APP_ENV__: JSON.stringify(env.APP_ENV)`, with `env` from `loadEnv` | The docs' pattern for a value from `.env` ✅[^cfg] |

### Rules
| Rule | Strength in the source |
|---|---|
| Do not put sensitive information such as API (application programming interface) keys in `VITE_*` variables; for production deployments, consider a backend server or serverless/edge functions for secrets ✅[^env] | should not |
| Add `*.local` to `.gitignore`, since `.env.*.local` files can contain sensitive variables ✅[^env] | should |
| Restart the server after changing a `.env` file ✅[^env] | should |
| Keep `import` statements out of `vite-env.d.ts`, or the `ImportMetaEnv` augmentation does not work ✅[^env] | make sure |

## Lookup notes
- **Edge cases run once in the lab (vite 8.4.4).** `%NON_EXISTENT%` stayed in the built HTML as written; `NODE_ENV=production` in `.env` printed `NODE_ENV=production is not supported in the .env file. Only NODE_ENV=development is supported to create a development build of your project.`, and with `NODE_ENV=production` already set in the shell no such line appeared; `NODE_ENV=development` in `.env.staging` with `--mode staging` gave a build with `import.meta.env.DEV` true; `--mode local` failed with `"local" cannot be used as a mode name because it conflicts with the .local postfix for .env files.`; and `envPrefix: ''` failed with `envPrefix option contains value '', which could lead unexpected exposure of sensitive information.` ✅[^lab]
- **dotenv or `parseEnv`?** The guide says Vite uses dotenv to load the files ✅[^env]; the v8.4.4 source parses them with `node:util` `parseEnv` and uses `dotenv-expand` only to expand them ✅[^envts]. The source is the code that runs; the guide's file names and priorities still hold.
- **The guide's `NODE_ENV` in `.env.[mode]`.** The guide says `NODE_ENV` may be set there so the mode controls it ✅[^env]; in v8.4.4 that works only for `development` and only when the process had no `NODE_ENV` (section above) ✅[^configts]. Edge cases of `vite/configuration/config-loading-and-modes.md` hold the details and a 2023 report.
- **Reverse-order expansion** (`VITE_FOO=foo${VITE_BAR}` before `VITE_BAR=bar`) works, but the docs recommend not relying on it, to avoid interop issues, and say Vite may start emitting warnings for it ✅[^env].
- **"`VITE_` keeps a variable off the client" is a misreading.** A 2026 issue reported that the docs' older wording read that way, when the opposite is true ✅[^i21592]. The prefix is what exposes a variable ✅[^env].
- **Destructuring `import.meta.env`.** A 2023 report found that a `define` of `import.meta.env.FRAME_SOURCE`, read through `const { FRAME_SOURCE = … } = import.meta.env`, worked in dev but kept extra quotes in the production build, and fixed it by reading the full path `import.meta.env.FRAME_SOURCE ?? "foo"` ✅[^gist]. Not re-checked on Vite 8; reading full property paths avoids the question.

## Takeaways
- Name only public values with `VITE_`; expose a single unprefixed value with `define`, never with `envPrefix: ''`. [rule-candidate]
- Add `*.local` to `.gitignore` in every Vite project. [rule-candidate]
- Read `PROD` and `DEV` from the `NODE_ENV` table, not from the mode.
- Declare every `VITE_` variable and `define` constant in an import-free `src/vite-env.d.ts`.
- Read `import.meta.env.X` by its full path rather than destructuring it.

## Verification status
- Verified: 66 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Configuring Vite](https://vite.dev/config/) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: `loadEnv` third argument, `define` forms. [^cfg]
- [Shared Options](https://vite.dev/config/shared-options) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: Summary, Options, typing of `define`, `define` forms. [^shared]
- [Env Variables and Modes](https://vite.dev/guide/env-and-mode) — Vite team, living (page labelled v8.4.2). Rank 1. Backs: Summary, env files, `import.meta.env` keys, `NODE_ENV` per command, expansion, typing, HTML, rules, Lookup notes. [^env]
- [Features: TypeScript](https://vite.dev/guide/features) — Vite team, living. Rank 1. Backs: typing (`vite/client`). [^feat]
- [packages/vite/src/node/config.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/config.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: Summary, Lookup notes. [^configts]
- [packages/vite/src/node/env.ts at v8.4.4](https://raw.githubusercontent.com/vitejs/vite/v8.4.4/packages/vite/src/node/env.ts) — Vite team, 2026 (tag v8.4.4). Rank 1. Backs: Summary, env files and priority, `loadEnv`, Lookup notes. [^envts]
- [Improve clarity around VITE_* exposure to client (issue #21592)](https://github.com/vitejs/vite/issues/21592) — vitejs/vite issue tracker, 2026. Rank 6. Backs: Lookup notes (the `VITE_` misreading). [^i21592]
- [vite-define-issues.md](https://gist.github.com/NickTomlin/0c824179c26e81735986759562596f68) — Nick Tomlin (gist), 2023. Rank 6. Backs: Lookup notes (destructuring `import.meta.env`). [^gist]
- `vite/configuration/configuration-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/configuration/config-loading-and-modes.md` — when and in which order these files and values are read, with the lab run.
- `vite/configuration/shared-and-resolve-options.md` — the other shared options (`root`, `base`, `cacheDir`) and `resolve.*`.
- `vite/build/build-options.md` — `import.meta.env.BASE_URL` and `base` in builds.
- `bun/fundamentals/configuration-and-environment.md` — Bun's `.env` load order and `define`, for comparison.
- `javascript/modules/es-modules.md` — what `import.meta` is.
