# Research plan: the Vite 8 dev server

- Request (V, 2026-12-16): "Research Vite (the current major, Vite 8; latest 8.4.4 released 2026-12-15) end to end and turn the result into a knowledge-base topic with best practices." This run covers the dev server only.
- Run folder: `research/vite/dev-server-2026-12-16`
- Doc: `research/vite/dev-server-2026-12-16/doc.md`, `schema: deep-dive/v1`, `topic: vite/dev-server` (existing, scaffolded, no docs yet)
- Mode: `full-verified`. Cap: 4 sources per profile.
- Versions (npm registry, 2026-12-16): vite 8.4.4, rolldown 1.5.0 (vite depends on `~1.5.0`), Node.js engines `^20.19.0 || >=22.12.0`. Code claims: prefer the vitejs/vite source at tag `v8.4.4`.
- Later synthesis targets: a concept on how the dev server serves modules; a concept on dependency pre-bundling; a reference for the `import.meta.hot` API; a reference for the `server.*` and `optimizeDeps` options.

## Question

How does the Vite 8 dev server serve an application, from the browser's first request to a hot update, and which practices keep it fast and correct?

## Sub-questions per profile

### taxonomy
What are the dev server's parts and what does Vite itself call them? It must find the official names and one-line definitions for: native ES modules (ESM) served on demand, the transform pipeline (resolve, load, transform per request), source code versus dependencies, dependency pre-bundling (the dependency optimizer, the scanner, discovered versus included dependencies), the deps cache (`node_modules/.vite/deps`) and its browser cache, the module graph (module nodes, importers, imported modules), hot module replacement (HMR) and an HMR boundary, the HMR client (`/@vite/client`), self-accepting versus dependency-accepting modules, full reload, and the `server.*` option groups (`fs`, `proxy`, `warmup`, `watch`, `host`, `cors`). It must also record which tool Vite 8 uses for pre-bundling and transforms (Rolldown, Oxc, or esbuild where still used), as the docs state it for Vite 8.
Seeds: https://vite.dev/guide/why , https://vite.dev/guide/features

### ground-truth
How does each mechanism work, and what are the exact options, defaults and rules? It must find:
- pre-bundling: why it exists (CommonJS/UMD to ESM, many-module dependencies into one), how dependencies are discovered (the initial scan, which entries it crawls, what happens when a new dependency is found at runtime), when the optimizer re-runs (what invalidates the cache: lockfile, config, `NODE_ENV`, patches folder or what the docs list; `--force`), the cache location and the HTTP headers for pre-bundled dependencies (for example `max-age=31536000,immutable`) and for source files (`304 Not Modified`);
- every `optimizeDeps` option with its type and default (`entries`, `include`, `exclude`, `needsInterop`, `force`, `noDiscovery`, `holdUntilCrawlEnd`, `rolldownOptions` or `esbuildOptions`, whichever Vite 8 has), and how linked packages / monorepos are handled;
- HMR: how an edit propagates through the module graph to an accepting boundary, when it falls back to a full reload, and the full `import.meta.hot` API (`accept` forms, `dispose`, `prune`, `invalidate`, `data`, `on`/`off`/`send`, the built-in `vite:*` events) with its rules (for example the static `import.meta.hot.accept(` string requirement and the `if (import.meta.hot)` guard);
- every `server.*` option in scope with its type and default: `host`, `port`, `strictPort`, `cors`, `proxy`, `fs.strict`/`fs.allow`/`fs.deny`, `warmup`, `watch`, `hmr`, `headers`, `allowedHosts` where it bears on `host`.
Code claims (cache headers, how a full reload is decided) should be backed by the vitejs/vite source at `v8.4.4`.
Seeds: https://vite.dev/guide/dep-pre-bundling , https://vite.dev/guide/api-hmr , https://vite.dev/config/server-options , https://vite.dev/config/dep-optimization-options

### practitioner
What do Vite maintainers and experienced users recommend for running the dev server in practice? It must find concrete, sourced practices: warming up frequently used files (`server.warmup`), avoiding barrel files, explicit import extensions and narrow `resolve.extensions`, keeping plugins' transform hooks cheap, auditing with `--debug`/`vite --profile`, when to add a dependency to `optimizeDeps.include` or `exclude`, proxying an API with `server.proxy` instead of opening CORS, setting `server.host` to reach the server from another device or a container, and watching in Docker/WSL 2 (polling). Each practice with the condition it applies under and the cost it avoids.
Seeds: https://vite.dev/guide/performance

### pitfall
What goes wrong with the dev server, and which beliefs about it are false? It must find failures with their cause, harm and fix: a dependency discovered late causing a re-optimization and full page reload, a stale deps cache after editing a linked package, `fs.strict` errors serving files outside the workspace, the dev server exposed on the network (`server.host`, `allowedHosts`, `cors` and the security advisories behind their defaults), HMR falling back to full reload (no accepting boundary, circular imports, a file that exports both components and non-components), file-watching limits (Linux inotify, WSL 2, network drives), proxy and WebSocket issues, and browser extensions or the browser cache serving stale pre-bundled files. It must also record misconceptions, for example "the dev server bundles the app", "dev behaves like the production build", "HMR always preserves state", "pre-bundling runs on every request", each with the source that refutes it.
Seeds: https://vite.dev/guide/troubleshooting

## Out of scope

- The production build (Rolldown chunking, CSS, assets, library mode, targets): sibling run, `knowledge/vite/build/`. Mentioned only where dev and build differ (for example pre-bundling is dev-only).
- Config file loading, modes, `.env`, `define`, `resolve.*`: sibling run, `knowledge/vite/configuration/`. `resolve.extensions` and `resolve.dedupe` are mentioned only as they affect dev-server performance and pre-bundling.
- The plugin API (hooks, ordering, `handleHotUpdate`/`hotUpdate`, `configureServer`): sibling run, `knowledge/vite/plugins/`. The transform pipeline is described only at the level the dev server needs (resolve, load, transform per request).
- The Environment API, module runners and SSR: sibling run, `knowledge/vite/environments-and-ssr/`. The `ssr` side of the module graph is mentioned only in one line.
- Meta-frameworks, Vue, framework-specific HMR plugins (React Refresh internals), Vitest.
- The JavaScript module system itself.

Docs in `knowledge/` that already cover part of it (link, do not repeat):
- `knowledge/javascript/modules/es-modules.md`: ES modules, which the dev server serves natively.
- `knowledge/js-runtime/barrel-files.md`: why barrel files slow the dev server (already cites vite.dev/guide/performance).
- `knowledge/js-runtime/require-esm-and-cjs-interop.md`: CommonJS and ESM interop in Node.js, which pre-bundling works around in the browser.
- `knowledge/bun/bundler/fullstack-dev-server-and-html.md`: Bun's dev server and its Vite-style `import.meta.hot` API, for comparison.
- `knowledge/vite/performance-and-troubleshooting/index.md`: the subtopic for performance and failures; this doc covers only the dev-server side of them.

## Budget

| Item | Count | Estimate |
|---|---|---|
| Workers (4 profiles, cap 4) | 4 x ~135k | ~540k tokens |
| Judge, round 1 (up to 80 claims x ~2,600) | 1 | ~210k tokens |
| Judge, patch rounds (at most 2) | 0-2 | 0-420k tokens |
| Orchestrator (reading passages, writing, patching) | 1 | ~150k tokens |
| Total | | ~0.9M expected, ~1.3M worst case |

Notes for workers: eight other research sessions fetch at the same time; on HTTP 429, back off (wait, then one retry) rather than retry hard.
