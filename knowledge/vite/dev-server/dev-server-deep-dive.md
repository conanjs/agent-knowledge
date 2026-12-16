---
schema: deep-dive/v1
topic: vite/dev-server
status: verified
applies-to: ["vite 8.4 (source and docs at tag v8.4.4; vite.dev pages as rendered for v8.4.2)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: vite/dev-server/how-the-dev-server-serves-modules.md, on: 2026-12-16 }
  - { path: vite/dev-server/dependency-pre-bundling.md, on: 2026-12-16 }
  - { path: vite/dev-server/hot-module-replacement.md, on: 2026-12-16 }
  - { path: vite/dev-server/import-meta-hot-api.md, on: 2026-12-16 }
  - { path: vite/dev-server/server-and-optimize-deps-options.md, on: 2026-12-16 }
tags: [vite, dev-server, hmr, dependency-pre-bundling, optimizeDeps, module-graph, server-options]
ranked-sources: true
---

# The Vite 8 dev server: on-demand ES modules, dependency pre-bundling and HMR

## Summary

**TL;DR:** The Vite dev server does not bundle your app. It pre-bundles your dependencies, and serves your source code on demand over native ES modules, transforming each file as it is requested ✅[^why]. When you edit a file, hot module replacement (HMR) walks up the module graph to a module that accepts the update; when the walk reaches a module that accepts nothing and has no importers, the page does a full reload ✅[^hmr-ts].

**Use this when:** you need to know what happens between `vite` starting and a module updating in the browser; you are choosing `server.*` or `optimizeDeps` values; you are debugging a full reload where you expected HMR, a stale pre-bundled dependency, a file-watching failure, or a dev server reachable from the network.

**Depth:** the dev server end to end for Vite 8.4: its two halves (dependencies and source code), the dependency optimizer and its two caches, the per-request transform pipeline and its HTTP caching, the module graph and how an edit propagates, the `import.meta.hot` API, the `server.*` and `optimizeDeps` options with types and defaults, the practices the Vite docs recommend, and the failures and false beliefs around them. Not covered: the production build, config loading, the plugin API and the Environment API, which have their own subtopics (see Related).

## 1. Mental model

### The problem

Traditional bundlers process the entire application before anything can be shown in the browser, so the larger the app, the longer the wait. ES modules (ESM) let a browser load JavaScript files directly, without a tool bundling them into one file first ✅[^why]. For the module system itself, see `javascript/modules/es-modules.md`.

### The thesis

Vite splits the work into two parts. **Dependencies**, libraries that rarely change, are pre-bundled using fast native tooling. **Source code**, your application code that changes often, is served on demand over native ESM: the browser loads only what the current page needs, and Vite transforms each file as it is requested. In a bundle-based dev server the entire application is bundled before it can be served; in an ESM-based dev server, modules are served on demand as the browser requests them ✅[^why].

**Analogy** *(ours)*: a bundle-based dev server is a print shop that reprints the whole book before you can read page one; Vite is a librarian who hands you each page as you reach it, and keeps the reference books (your dependencies) pre-bound on a shelf.

### Scope

Pre-bundling is dev-only (§6.1). Production still needs bundling, because shipping unbundled ESM costs extra network round trips from nested imports; and a "full bundle mode", in which the dev server bundles code similarly to production, is a direction the team is exploring, not the current behaviour ✅[^why].

## 2. Concept architecture

| Part | What it is |
|---|---|
| Bare import | An import such as `import { someMethod } from 'my-dep'`. Native ES imports do not support it, so it throws in the browser; Vite detects bare imports in all served source files ✅[^features] |
| Dependency pre-bundling, file system cache, browser cache | Pre-bundling is Vite's name for preparing dependencies before serving them, for two purposes: converting CommonJS and UMD dependencies to ESM, and merging ESM dependencies with many internal modules into a single module. Its result is cached in `node_modules/.vite`, and the browser caches resolved dependency requests through HTTP headers ✅[^prebundle] |
| Dependency optimizer | The part that pre-bundles. Unless noted, the `optimizeDeps` options apply only to it, and it is used only in dev ✅[^depopt] |
| Transform pipeline | `environment.transformRequest(url)`: processes one URL through the environment's plugin pipeline (resolve, load, transform) and records the module's imports and other metadata in the module graph ✅[^env-inst] |
| Module graph and module node | A graph of module nodes holding the import relationships between processed modules and the cached result of the processed code. Each node, an `EnvironmentModuleNode`, holds `importers` and `importedModules` as sets of nodes, plus the HMR fields `acceptedHmrDeps` and `isSelfAccepting` ✅[^env-inst] |
| HMR API and HMR boundary | The client API exposed on `import.meta.hot`, intended mainly for framework and tooling authors. A module that accepts hot updates is an HMR boundary ✅[^hmr-api] |
| HMR client and HMR server | The browser side and the server side of HMR, which connect over a WebSocket ✅[^server-opts] |

The tools: Rolldown is the single Rust bundler that replaced esbuild (used in dev) and Rollup (used for builds), and it uses Oxc for parsing, transforming and minifying ✅[^why]. Vite transpiles TypeScript with Oxc Transformer and does no type checking ✅[^features].

## 3. How it works

### 3.1 Server start: reuse or rebuild the dependency cache

1. Unless forced, Vite reuses the cached dependency metadata only when both its lockfile hash and its config hash still match; otherwise it logs `Re-optimizing dependencies because lockfile has changed` or `Re-optimizing dependencies because vite config has changed`. The cache lives in the `deps` subfolder of `cacheDir` ✅[^opt-index].
2. The lockfile hash reads the first file found in a list that includes `node_modules/.pnpm/lock.yaml`, `node_modules/.package-lock.json`, `node_modules/.yarn-state.yml` and `bun.lock`, re-sorted by the package manager named in `npm_config_user_agent` before the lookup, and uses `yarn.lock` only as a fallback; for a format that names a patches directory, it adds each `.patch` file's name and modification time. The config hash covers `NODE_ENV` (or the mode) unless `keepProcessEnv` is set, `root`, `tsconfig`, `resolve`, `assetsInclude`, the plugin names, and `optimizeDeps` `include`, `exclude` and `rolldownOptions` ✅[^opt-index].
3. With no cache, Vite runs automatic dependency discovery: it crawls your source code for bare imports and uses them as entry points for the pre-bundle, which Rolldown performs ✅[^prebundle].
4. On a cold start, by default (`holdUntilCrawlEnd: true`), Vite holds the first optimized result until all static imports are crawled, which avoids full-page reloads when newly discovered dependencies would generate new common chunks ✅[^depopt].

### 3.2 A request for a module

1. If the request's `If-None-Match` equals the stored transform etag of the module with that URL, the cached-transform middleware (`cachedTransformMiddleware`) answers `304` at once, except for CSS requests: because the browser may mix the etags of direct and imported CSS, those get their own etag check by URL inside the transform middleware (`transformMiddleware`). Otherwise `transformMiddleware` resolves, loads and transforms the module through the plugin container with `environment.transformRequest(url)`. A URL with a dependency version query, or inside the optimized deps directory, is sent with `max-age=31536000,immutable`; every other transformed module with `no-cache` ✅[^transform-ts].
2. Once cached, a dependency request never hits the dev server again; the version query appended to the URL invalidates it when a different version is installed ✅[^prebundle].
3. A file's imports are known only after it is transformed, so a slow transform delays everything it imports: an internal request waterfall, even with Vite's built-in pre-transformation ✅[^perf].

### 3.3 A dependency found after start

1. A new dependency import met after the server started, and not in the cache, makes Vite re-run the bundling and reload the page if needed. An import created by a plugin transform is a typical case: the initial scan cannot see it, so it is found only when the browser requests the file ✅[^prebundle].
2. Vite waits 100 ms for more newly found dependencies before the re-bundle. Afterwards, a full page reload is needed only when there is an interop mismatch, the metadata hash changed, or the file hash of a previously optimized dependency changed; the reload first invalidates the whole module graph, because cached transform results hold imports resolved to old locations, then sends `full-reload` with path `*` ✅[^opt-ts].

### 3.4 An edit to a file

1. The watcher watches `root`, and by default skips `.git/`, `node_modules/`, `test-results/`, `cacheDir` and `build.outDir` ✅[^server-opts].
2. A change to the config file, one of its dependencies, or an env file of the current mode restarts the server instead of doing HMR. For any other file, Vite walks up from each changed module ✅[^hmr-ts]:
   - a module whose imports were never analyzed (it was never loaded in the browser) stops the walk;
   - a self-accepting module becomes a boundary and the walk stops there; only JS and CSS modules can self-accept;
   - an importer that lists the changed module among its accepted dependencies becomes a boundary;
   - a module that accepts nothing and has no importers is a dead end, and a dead end anywhere means a full reload.
3. If `import.meta.hot.invalidate()` was already called on the module for the same update and a boundary accepts through it, Vite falls back to a full reload with the reason `circular import invalidate`. An `.html` file used as a client page template cannot be hot updated, so it also reloads the page. Otherwise the server sends an `update` message listing the boundaries ✅[^hmr-ts].
4. Vite does not swap the originally imported module: a boundary that re-exports a dependency's imports must update those re-exports itself, and importers above the boundary are not notified ✅[^hmr-api].

## 4. Worked examples

The examples below are taken from the Vite docs; none was run for this doc.

### 4.1 A bare import, rewritten

`import { someMethod } from 'my-dep'` in a source file is pre-bundled and rewritten to a URL such as `/node_modules/.vite/deps/my-dep.js?v=f3sf2ebd`, which the browser can import ✅[^features].

### 4.2 Why many-module dependencies are merged

`lodash-es` has over 600 internal modules, so `import { debounce } from 'lodash-es'` makes the browser fire 600+ HTTP requests at once and congests the network; pre-bundled, it needs one request ✅[^prebundle].

### 4.3 A self-accepting module

```js
export const count = 1

if (import.meta.hot) {
  import.meta.hot.accept((newModule) => {
    if (newModule) {
      // newModule is undefined when SyntaxError happened
      console.log('updated: count is now ', newModule.count)
    }
  })
}
```

This module is its own HMR boundary: the callback receives the updated module, or `undefined` after a syntax error ✅[^hmr-api].

### 4.4 Finding files to warm up

`vite --debug transform` logs the transform time per file, for example `vite:transform 62.95ms /src/components/BigComponent.vue` and `vite:transform 102.54ms /src/utils/big-utils.js`; the guide then lists those two files under `server.warmup.clientFiles`, so they are ready and cached when requested ✅[^perf].

### 4.5 Proxying an API

```js
export default defineConfig({
  server: {
    proxy: {
      '/api': {
        target: 'http://jsonplaceholder.typicode.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
```

A request to `http://localhost:5173/api/bar` goes to `http://jsonplaceholder.typicode.com/bar` ✅[^server-opts].

## 5. Reference & invariants

### 5.1 `server.*` options

| Option | Type, default and rules |
|---|---|
| `server.host` | `string \| boolean`, default `'localhost'`. `0.0.0.0` or `true` (CLI `--host`) listens on all addresses, LAN and public ones included. On WSL 2, `host: true` alone does not make the server reachable from the LAN ✅[^server-opts] |
| `server.allowedHosts` | `string[] \| true`, default `[]`; `localhost`, `.localhost` domains and all IP addresses are allowed by default, and the check is skipped under HTTPS. `true` lets any website send requests through DNS rebinding and download your source code; the docs recommend always using an explicit list, and you should never add a top-level domain such as `.com` ✅[^server-opts] |
| `server.port`, `server.strictPort` | `number`, default `5173`; if the port is taken, Vite tries the next free one. `strictPort: true` exits instead ✅[^server-opts] |
| `server.cors` | `boolean \| CorsOptions`; the default allows `localhost` (and its subdomains), `127.0.0.1` and `::1` origins, on any port, over http or https. `true` allows any origin, so any website can send requests and download your source code; the docs recommend always using an explicit list of origins ✅[^server-opts] |
| `server.proxy` | `Record<string, string \| ProxyOptions>`; a key is a path prefix, or a `RegExp` when it starts with `^`, and a proxied request is not transformed by Vite. With a non-relative `base`, each key must be prefixed with `base`. Vite does not check the origin of WebSocket requests before proxying, and `rewriteWsOrigin` bypasses the target's origin check ✅[^server-opts] |
| `server.hmr`, `server.ws` | `server.hmr` is `boolean \| { overlay?: boolean }`, and `overlay: false` turns off the error overlay; its WebSocket sub-options are deprecated in favour of `server.ws`, which is `false` (no WebSocket) or `{ protocol, host, port, path, timeout, clientPort, server }`, with `timeout` defaulting to 30000 ms ✅[^server-opts] |
| `server.warmup` | `{ clientFiles?: string[], ssrFiles?: string[] }`, file paths or tinyglobby patterns relative to `root`, transformed and cached in advance; add only frequently used files, so as not to overload the server on startup ✅[^server-opts] |
| `server.watch` | `object \| null`, options passed to chokidar; `null` watches no files. Files in `node_modules` cannot currently be watched ✅[^server-opts] |
| `server.fs.strict`, `server.fs.allow` | `strict` is `boolean \| 'extended'`, default `true` since Vite 2.7, and restricts serving to `fs.allow`; `'extended'` also checks modules loaded by plugins, except IDs starting with `\0`. `allow` defaults to the detected workspace root (a `workspaces` field in `package.json`, `lerna.json` or `pnpm-workspace.yaml`), else the project root; with `strict` set to `true` or `'extended'`, a file outside it that is not imported from an allowed file gets a `403`. Setting `allow` turns detection off; `searchForWorkspaceRoot` restores it ✅[^server-opts] |
| `server.fs.deny` | `string[]`, default `['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**']`. It takes priority over `fs.allow`, setting it replaces the default list entirely, and it does not apply to the public directory ✅[^server-opts] |

### 5.2 `optimizeDeps` options

| Option | Type, default and rules |
|---|---|
| `entries`, `include`, `exclude` | `entries` is `string \| string[]`: explicit tinyglobby patterns replace the default entry inference (an open conflict, §6.5), and only `node_modules` and `build.outDir` are then ignored by default. `include` and `exclude` are `string[]`. `include` forces a linked package outside `node_modules` to be pre-bundled. CommonJS dependencies should not be excluded; a nested CommonJS dependency of an excluded ESM dependency should be included as `'esm-dep > cjs-dep'` ✅[^depopt] |
| `rolldownOptions` | Rolldown options minus `input` and `logLevel`; `output` is accepted minus `format`, `sourcemap`, `dir` and `banner`. Used for dependency scanning and optimization. `esbuildOptions` is deprecated and converted to `rolldownOptions` internally ✅[^depopt] |
| `force`, `noDiscovery` | `force: true` ignores the cached optimized dependencies. `noDiscovery` defaults to `false`; `true` turns off automatic discovery so only `include` is optimized, and CommonJS-only dependencies must then be in `include`. To turn the optimizer off completely, use `noDiscovery: true` with an empty `include` ✅[^depopt] |
| `holdUntilCrawlEnd`, `needsInterop` | Both experimental. `holdUntilCrawlEnd` defaults to `true` (§3.1); when the scanner plus `include` find every dependency, it is better to turn it off, to let the browser process more requests in parallel. `needsInterop: string[]` forces ESM interop for the listed dependencies, which can avoid full-page reloads on cold start; Vite warns when a dependency needs it ✅[^depopt] |

### 5.3 `import.meta.hot`

| Member | What it does |
|---|---|
| `accept()`, `accept(cb)`, `accept(dep, cb)`, `accept(deps[], cb)` | Self-accept, or accept updates of direct dependencies without reloading itself. In the array form, only the updated module is non-null, and the array is empty if the update failed ✅[^hmr-api] |
| `dispose(cb)`, `prune(cb)`, `data` | `dispose` cleans up persistent side effects created by the updated copy; `prune` runs when the module is no longer imported on the page; `data` is one object per module path, kept across instances during HMR and cleared after the module is pruned ✅[^hmr-api] |
| `invalidate(message?)`, `decline()`, `on`, `off`, `send` | `invalidate` makes the HMR server invalidate the caller's importers as if the caller were not self-accepting; `decline` is a no-op kept for backward compatibility; `on`/`off` add and remove event listeners; `send` sends custom events to the dev server, buffered until the connection exists. Built-in events: `vite:beforeUpdate`, `vite:afterUpdate`, `vite:beforeFullReload`, `vite:beforePrune`, `vite:invalidate`, `vite:error`, `vite:ws:disconnect`, `vite:ws:connect` ✅[^hmr-api] |

### 5.4 Rules

HMR code:
- Guard all HMR API usage with `if (import.meta.hot)`, so the code can be tree-shaken in production. Vite requires the call to appear as `import.meta.hot.accept(` (whitespace-sensitive), because it finds the call by static analysis ✅[^hmr-api].
- The dependency argument of `accept()` is read by a lexer, not evaluated: an array element that is not a string literal, or a template literal containing `${`, throws `import.meta.hot.accept() can only accept string literals or an Array of string literals.`; a first argument that is neither a string nor an array literal (a direct callback, or no argument) marks the module as self-accepting ✅[^hmr-ts].
- Re-exports that a boundary updates must use `let`. Do not reassign `import.meta.hot.data`; mutate its properties. You should always call `accept` even when you plan to call `invalidate` right after, or the HMR client stops listening for changes to the module ✅[^hmr-api].

Dependencies:
- For an import Vite cannot discover on the initial scan (for example one created by a plugin transform), both `include` and `exclude` work: if the dependency is large or CommonJS, you should include it; if it is small and already valid ESM, you can exclude it and let the browser load it directly. A linked dependency is treated as source and needs to be exported as ESM; if it is not, you can add it to `optimizeDeps.include`. After changing a linked dependency, restart the dev server with `--force` for the changes to take effect ✅[^prebundle].

Network and environment:
- In a Dev Container or with VS Code port forwarding, `server.host` may need to be `127.0.0.1`, because that port forwarding does not support IPv6 ✅[^trouble].
- On WSL 2, file watching does not work when Windows applications edit the files, and this also applies to Docker with a WSL 2 backend. Recommended: edit with WSL 2 applications, and move the project off the Windows file system; `usePolling: true` also works but leads to high CPU use ✅[^server-opts].

Performance:
- Check that DevTools' "Disable Cache" is not enabled while you use the dev server: it can have a big impact on startup and full-reload times ✅[^perf]. The exception the docs give: to debug a dependency by editing it locally, temporarily disable the cache, restart with `--force`, and reload ✅[^prebundle].
- Warm up only frequently used files; `--open` or `server.open` also warms the entry point or the URL it opens. Prefer explicit import paths such as `import './Component.jsx'`: with the default `resolve.extensions`, an extensionless import of a `.jsx` file costs 6 file system checks; narrowing `resolve.extensions` also helps but must still work for files in `node_modules` ✅[^perf].
- Avoid barrel files where possible and import the individual module, because importing one API through a barrel fetches and transforms every file it re-exports. For plugins: `buildStart`, `config` and `configResolved` should not run long operations, because startup awaits them; transform time per file can be inspected with `vite --debug plugin-transform` or `vite-plugin-inspect` ✅[^perf]. Barrel files in depth: `js-runtime/barrel-files.md`.

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

**"The dev server bundles my app."** False: Vite does not bundle most of the files, so the browser may request many files. The harm, as the troubleshooting guide states it: on Linux, those many requests need many file descriptors and can go over the limit, and the guide names the file descriptor limit and the inotify limits as possible causes of requests stalled forever. Instead, raise the limits, for example `ulimit -Sn 10000` and `sudo sysctl fs.inotify.max_user_watches=524288` ✅[^trouble].

**"HMR always keeps my app's state."** False: if HMR is not handled by Vite or a plugin, a full reload happens, as the only way to refresh the state; if it is handled but within a circular dependency, a full reload also happens, to recover the execution order. Instead, break the import loop, and run `vite --debug hmr` to log the circular path ✅[^trouble]. The harm is what HMR is meant to avoid: frameworks with HMR capabilities can use Vite's HMR API to update the page without reloading it or blowing away application state ✅[^features].

**"Dev behaves like the production build."** False: pre-bundling exists only in dev ✅[^prebundle], and a project developed on a case-insensitive file system (Windows, macOS) but built on a case-sensitive one (Linux) can fail the build with `ENOENT: no such file or directory` or `Module not found`. Instead, make sure every import has the correct letter case ✅[^trouble].

**"Pre-bundling runs on every request, or whenever a dependency changes."** False: the hash that invalidates the optimized dependencies depends on the package lock contents, the patches applied to dependencies and the config options that affect bundling node modules, and a change re-bundles on the next server start. Vite does not invalidate them when you use `npm link`, and the harm is outdated pre-bundled dependencies. Instead, after linking or unlinking, force re-optimization with `vite --force`, or use package-manager overrides, which the hash does detect ✅[^trouble].

### 6.2 Failures and fixes

- **File watching.** On Linux, too many files exceed the file watcher limit (around 8,192 to 10,000 by default) and Vite crashes with `ENOSPC`: raise `fs.inotify.max_user_watches`, exclude busy directories with `server.watch.ignored`, or use `server.watch.usePolling`. Vite may be unable to watch a file system without file system events, such as a VirtualBox shared folder (an example error is `EISDIR`); `usePolling` fixes it at a high CPU cost ✅[^trouble].
- **Requests stop loading, or a white screen.** With a self-signed certificate, Chrome ignores the caching directives Vite relies on, so use a trusted certificate. Browser extensions such as ad-blockers can block the Vite client's requests and leave a white screen with no logged errors; try disabling them ✅[^trouble].
- **Reloads on cold start from late dependencies.** A Vite maintainer guesses they come from dependencies inside dynamic imports, which the scanner does not crawl, recommends adding them to `optimizeDeps.include`, and notes that `holdUntilCrawlEnd: false` may cause more reloads than `true`. A user's log on Rolldown Vite shows the pattern: `✨ new dependencies optimized: …`, then `✨ optimized dependencies changed. reloading` and a full page reload ✅[^disc15834].

### 6.3 Security

- CVE-2025-30208 let remote, unauthenticated attackers read arbitrary files through the dev server's `@fs` URL handling: appending `?import&raw??` bypassed the allow list. Exploiting it needed the dev server to be remotely reachable. OffSec's mitigations: never expose the dev server to the public internet, upgrade to a patched Vite, or run it behind a local-only proxy or firewall ✅[^offsec].
- A January 2025 advisory, as a vendor post summarizes it, let any website send requests to the dev server and read the response, because of the default CORS settings and missing `Origin` checks on WebSocket connections, even for servers run only on the developer's own machine; patched versions were 6.0.9, 5.4.12 and 4.5.6. For when exposure is needed, the same post advises binding the narrowest address, listing exact `allowedHosts`, and leaving `server.fs.strict` on ✅[^safeguard]. On the public internet, OffSec's Rank 4 advice above governs over this Rank 6 post: never expose the server there. Each advisory's condition (remote reachability or none) holds only for that advisory *(ours)*.

### 6.4 Arbitrated conflicts

- **"Pre-bundled once."** The Why page (Rank 1) says dependencies are pre-bundled once ✅[^why]. It holds only while no new dependency appears: the pre-bundling guide (Rank 1) re-runs the bundling when a new dependency is found after start (§3.3) ✅[^prebundle].
- **What invalidates the dependency cache.** The pre-bundling guide (Rank 1) lists the package manager lockfile content (for example `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`), the patches folder's modification time, relevant fields of the Vite config, and the `NODE_ENV` value ✅[^prebundle]. The v8.4.4 source (Rank 1) settles the detail as §3.1 gives it: it hashes files such as `node_modules/.package-lock.json`, uses `yarn.lock` only as a fallback, hashes each patch file's time because the folder's time changes only when entries are added or removed, and leaves out `NODE_ENV` when `keepProcessEnv` is set ✅[^opt-index]. The guide's list holds as a summary of which kinds of change count.

### 6.5 Open conflicts

- ⚖️ open conflict — **default `optimizeDeps.entries`.** The options page (Rank 1) says Vite crawls all your `.html` files, ignoring `node_modules`, `build.outDir`, `__tests__` and `coverage`, or the top-level `input` or `build.rolldownOptions.input` when specified ✅[^depopt]. The type comment in the v8.4.4 source (Rank 1) says Vite crawls your `index.html`, or `build.rolldownOptions.input` when specified ✅[^opt-index].
- ⚖️ open conflict — **recording a dev-server CPU profile.** The performance guide (Rank 1) says run `vite --profile`, visit the site, and press `p` + enter to record a `.cpuprofile` ✅[^perf]. The v8.4.4 troubleshooting guide (Rank 1) says run `vite --profile --open`, press `p` to stop the Node.js inspector, then `q` to stop the server, and finds the profile in `vite-profile.cpuprofile` in the root ✅[^trouble].
- ⚖️ open conflict — **React Fast Refresh with a component and a hook in one file.** The article (Rank 6) reports that exporting a component and a hook from the same `.tsx` file logged `Could not Fast Refresh ("useAuth" export is incompatible)` and could end in a full-page reload, that moving the context and hook into a separate `.ts` file removed the warning and the full reloads, and that the ESLint rule `react-refresh/only-export-components` detects the pattern ✅[^devto]. A reader (Rank 6) says the error stayed after moving the hooks to `/hooks/auth.ts`, and went away once each hook had its own file named with a `use` prefix (for example `useAuth.ts`); the reader blames a file name starting with lower case ✅[^devto-comments].

## References

- [Why Vite](https://vite.dev/guide/why) — Vite project, living. Rank 1. Backs: Summary, Mental model, the tools (Rolldown, Oxc), the "pre-bundled once" conflict. [^why]
- [Features](https://vite.dev/guide/features) — Vite project, living. Rank 1. Backs: bare imports, Oxc Transformer, HMR purpose, worked example 4.1. [^features]
- [Dependency Pre-Bundling](https://vite.dev/guide/dep-pre-bundling) — Vite project, living. Rank 1. Backs: pre-bundling purposes, discovery, caches, linked packages, include versus exclude, worked example 4.2, cache conflicts. [^prebundle]
- [HMR API](https://vite.dev/guide/api-hmr) — Vite project, living. Rank 1. Backs: `import.meta.hot` members, events and rules, HMR boundary, worked example 4.3. [^hmr-api]
- [Dep Optimization Options](https://vite.dev/config/dep-optimization-options) — Vite project, living. Rank 1. Backs: `optimizeDeps` table, `holdUntilCrawlEnd`, entries conflict. [^depopt]
- [Performance](https://vite.dev/guide/performance) — Vite project, living. Rank 1. Backs: request waterfall, warm-up, resolve cost, barrel files, plugin hooks, Disable Cache, worked example 4.4, profiling conflict. [^perf]
- [Server Options (docs/config/server-options.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/config/server-options.md) — Vite project, 2026. Rank 1. Backs: `server.*` table, HMR client and server, watcher, WSL 2, worked example 4.5. [^server-opts]
- [Using Environment Instances (docs/guide/api-environment-instances.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/api-environment-instances.md) — Vite project, 2026. Rank 1. Backs: transform pipeline, module graph, module node. [^env-inst]
- [Troubleshooting (docs/guide/troubleshooting.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/troubleshooting.md) — Vite project, 2026. Rank 1. Backs: misconceptions, failures and fixes, Dev Container host, profiling conflict. [^trouble]
- [packages/vite/src/node/server/hmr.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/server/hmr.ts) — Vite project, 2026. Rank 1. Backs: how an edit propagates, when a full reload happens, the `accept()` argument rule. [^hmr-ts]
- [packages/vite/src/node/server/middlewares/transform.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/server/middlewares/transform.ts) — Vite project, 2026. Rank 1. Backs: `304`, cache headers. [^transform-ts]
- [packages/vite/src/node/optimizer/index.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/optimizer/index.ts) — Vite project, 2026. Rank 1. Backs: cache reuse, lockfile and config hashes, deps folder, cache and entries conflicts. [^opt-index]
- [packages/vite/src/node/optimizer/optimizer.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/optimizer/optimizer.ts) — Vite project, 2026. Rank 1. Backs: late-dependency debounce, when a re-run reloads the page. [^opt-ts]
- [CVE-2025-30208 – Vite Arbitrary File Read via @fs Path Traversal Bypass](https://www.offsec.com/blog/cve-2025-30208/) — OffSec Team, 2025. Rank 4. Backs: Security (CVE-2025-30208, its conditions and mitigations). [^offsec]
- [Defaulting `optimizeDeps.holdUntilCrawlEnd: false` (Discussion #15834)](https://github.com/vitejs/vite/discussions/15834) — Vite maintainer and users, 2025. Rank 6. Backs: late dependencies on cold start. [^disc15834]
- [Fixing React Fast Refresh Issues in Vite by Splitting Your Auth Context](https://dev.to/ttibbs/fixing-vite-hmr-issues-in-react-by-splitting-your-auth-context-56mo) — DEV Community author, 2025. Rank 6. Backs: Fast Refresh with mixed exports, one report. [^devto]
- [Reader comments on Fixing React Fast Refresh Issues in Vite by Splitting Your Auth Context](https://dev.to/ttibbs/fixing-vite-hmr-issues-in-react-by-splitting-your-auth-context-56mo#comments) — readers, 2025. Rank 6. Backs: Fast Refresh open conflict, one report. [^devto-comments]
- [Is it safe to expose the Vite dev server with host and allowedHosts?](https://safeguard.sh/resources/blog/vite-dev-server-host-and-allowedhosts-is-it-safe-to-expose) — Safeguard Security Team, 2026. Rank 6. Backs: Security (January 2025 advisory summary, exposure steps). [^safeguard]

## Related

- `vite/dev-server/how-the-dev-server-serves-modules.md` — the request path, the transform pipeline and the cache headers, with the lab run.
- `vite/dev-server/dependency-pre-bundling.md` — the deps cache, when it is rebuilt and late discovery, with the lab runs.
- `vite/dev-server/hot-module-replacement.md` — the HMR walk, full reloads and file watching, with the lab run.
- `vite/dev-server/import-meta-hot-api.md` — every `import.meta.hot` member, event and rule.
- `vite/dev-server/server-and-optimize-deps-options.md` — the `server.*` and `optimizeDeps` options as lookup tables.
- `javascript/modules/es-modules.md` — ES modules, which the dev server serves natively.
- `js-runtime/barrel-files.md` — why barrel files slow the dev server.
- `js-runtime/require-esm-and-cjs-interop.md` — CommonJS and ESM interop in Node.js, which pre-bundling works around in the browser.
- `bun/bundler/fullstack-dev-server-and-html.md` — Bun's dev server and its Vite-style `import.meta.hot` API, for comparison.
- `vite/performance-and-troubleshooting/index.md` — the subtopic for performance and failures beyond the dev server.
