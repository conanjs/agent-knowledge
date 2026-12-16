# Report: configuration-2026-12-16

Saved by the topic session from the orchestrator's step-10 reply, 2026-12-16.

- **Verdict:** round 1 FAIL 4.25 (citation 5, rank 5, grounding 3, structure 4; 80/80 checkable: 74 backed, 4 overstated, 2 unsupported — `--config` and `--configLoader` cited to `config.ts`, fixed by adding the Configuring Vite page; smaller fixes on Vite Task `NODE_ENV`, "By default" tsconfig lookup, the `npm link` duplicate-React condition, the Node.js 22 `ERR_REQUIRE_ESM` limit). Round 2 PASS 4.25 (citation 5, rank 4, grounding 4, structure 4; 80/80 checkable: 79 backed, 1 overstated).
- **Remaining WARNs (not patched after PASS):** §6.1 the `NODE_ENV` warning fires only when the process had no `NODE_ENV`; the judge says `path.resolve(config.root)` (config.ts lines 1660–1662) settles a relative `root` against the current working directory, so §6.3 need not stay open; §4 restates docs' examples, §6 has no decision table.
- **Tokens:** taxonomy 81,246; ground-truth 101,490; practitioner 61,317; pitfall 82,499; judge r1 167,537; judge r2 166,629; total of agents started 660,718.
- **Tier B sources:** all 11 rated Rank 1 (6 vite.dev pages; config.ts, env.ts, constants.ts, api-javascript.md, template-vue-ts/package.json at v8.4.4). Proposed rules (none added): `vite.dev /` → 1; `raw.githubusercontent.com /vitejs/vite/` → 1.
- **Terms:** none dropped; `resolve.tsconfigPaths` and the top-level `tsconfig` option kept.
- **Conflicts:** open: what a relative `root` resolves against. Settled by v8.4.4 source: `.env` parsing uses `node:util` `parseEnv` (guide says dotenv); only `NODE_ENV=development` accepted from `.env`; `cacheDir` fallback order; `--configLoader runner` deprecated.
- **Quotes not found:** round 1, one (C41, a `config.ts` comment quoted with its `*` marks: formatting). Round 2 none.
- **Left out for want of a source:** `base` without trailing slash; `process.env` in client code; harm of non-JSON-stringified `define`; `__dirname` and the temp file with bundle/native loaders; `preserveSymlinks` in practice; monorepo `envDir`/`dedupe` examples; alias with `fileURLToPath`; effect of each tsconfig option; Oxc `define` in dev vs build.
- **Cut for the 80-claim cap (sourced):** `customResolver` deprecation, server `conditions`/`mainFields` lists, `envPrefix` whitespace warning, `mergeConfig` skipping null/undefined, Bun `.env` interference, Node.js polyfills, cross-drive links on Windows.
- **Notes:** some §6.1 "Harm:" sentences are the writer's inference without citation; parallel `fetch-source` runs can overwrite each other's `sources.json` entries (all 22 ledger sources checked present).
