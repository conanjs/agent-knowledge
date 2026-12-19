---
schema: knowledge-doc/v1
type: reference
topic: vite/dev-server
status: verified
applies-to: ["vite 8.4 (source and docs at tag v8.4.4; vite.dev pages as rendered for v8.4.2)", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, dev-server, server-options, optimizeDeps, security, cors, allowedHosts, file-watching]
derived-from: [vite/dev-server/dev-server-deep-dive.md]
ranked-sources: true
---

# Vite `server` and `optimizeDeps` options

## Summary
**TL;DR:** The dev server's network, proxy, file-access, watcher, warm-up and HMR (hot module replacement) settings live under `server.*`; the dependency optimizer's settings under `optimizeDeps` ✅[^server-opts][^depopt]. The security-relevant defaults are narrow: `server.host` is `'localhost'`, `allowedHosts` admits `localhost`, `.localhost` domains and IP addresses, `cors` admits only `localhost`, `127.0.0.1` and `::1` origins, and `fs.deny` blocks `.env` files, certificates and keys, `.npmrc`, `.yarnrc.yml` and `.git` ✅[^server-opts]. Setting `allowedHosts` or `cors` to `true` lets any website send requests to the dev server and download your source code ✅[^server-opts].
**Use this when:** you set a `server.*` or `optimizeDeps` value, review a config that exposes the dev server, or need a default, a type or the CLI flag for a dev-server task.
**Not this doc:** why pre-bundling exists and when its cache is rebuilt → `vite/dev-server/dependency-pre-bundling.md`; how the watcher feeds HMR → `vite/dev-server/hot-module-replacement.md`; shared options such as `resolve` and `base` → `vite/configuration/shared-and-resolve-options.md`.

## Scope
The `server.*` options read at tag v8.4.4 that the deep dive covers (`host`, `allowedHosts`, `port`, `strictPort`, `cors`, `proxy`, `hmr`, `ws`, `warmup`, `watch`, `fs.strict`, `fs.allow`, `fs.deny`), every `optimizeDeps` option on the Dep Optimization Options page, and the CLI (command-line interface) flags the docs use with the dev server. `server.headers`, `https`, `open`, `middlewareMode`, `origin` and `forwardConsole` are not covered. Unless noted, the `optimizeDeps` options apply only to the dependency optimizer, which is used only in dev ✅[^depopt]. Terms: CORS (Cross-Origin Resource Sharing) is the browser rule that decides which other websites may read responses from a server; DNS (Domain Name System) rebinding is an attack in which a domain the attacker controls is made to resolve to your machine's address; LAN is local area network; WSL 2 is Windows Subsystem for Linux 2.

## Catalog
### `server.*`
| Option | Type | Default | Effect and rules |
|---|---|---|---|
| `server.host` | `string \| boolean` ✅[^server-opts] | `'localhost'` ✅[^server-opts] | "Set this to `0.0.0.0` or `true` to listen on all addresses, including LAN and public addresses." ✅[^server-opts] CLI: `--host 0.0.0.0` or `--host` ✅[^server-opts]. On WSL 2, `host: true` alone is not sufficient to reach the server from the LAN ✅[^server-opts] |
| `server.allowedHosts` | `string[] \| true` ✅[^server-opts] | `[]`; "`localhost` and domains under `.localhost` and all IP addresses are allowed by default." ✅[^server-opts] | The check is skipped when using HTTPS ✅[^server-opts]. `true` "allows any website to send requests to your dev server through DNS rebinding attacks, allowing them to download your source code and content" ✅[^server-opts]; the docs recommend always using an explicit list, and you should never add a top-level domain such as `.com` ✅[^server-opts] |
| `server.port` | `number` ✅[^server-opts] | `5173` ✅[^server-opts] | If the port is taken, Vite tries the next free one ✅[^server-opts] |
| `server.strictPort` | `boolean` ✅[^server-opts] | — | `true` exits instead of trying the next port ✅[^server-opts] |
| `server.cors` | `boolean \| CorsOptions` ✅[^server-opts] | `{ origin: /^https?:\/\/(?:(?:[^:]+\.)?localhost\|127\.0\.0\.1\|\[::1\])(?::\d+)?$/ }` "(allows localhost, `127.0.0.1` and `::1`)" ✅[^server-opts] | An options object fine-tunes it; `true` allows any origin ✅[^server-opts]. "Setting `server.cors` to `true` allows any website to send requests to your dev server and download your source code and content. We recommend always using an explicit list of allowed origins." ✅[^server-opts] |
| `server.proxy` | `Record<string, string \| ProxyOptions>` ✅[^server-opts] | — | A key is a path prefix, or a `RegExp` when it starts with `^`; a proxied request is not transformed by Vite; with a non-relative `base`, prefix each key with `base` ✅[^server-opts]. Vite does not check the origin of WebSocket requests before proxying, and `rewriteWsOrigin` bypasses the target's origin check ✅[^server-opts] |
| `server.hmr` | `boolean \| { overlay?: boolean }` ✅[^server-opts] | — | `overlay: false` turns off the error overlay; its WebSocket sub-options are deprecated in favour of `server.ws` ✅[^server-opts] |
| `server.ws` | `false \| { protocol, host, port, path, timeout, clientPort, server }` ✅[^server-opts] | `timeout`: 30000 ms ✅[^server-opts] | `false` means no WebSocket ✅[^server-opts] |
| `server.warmup` | `{ clientFiles?: string[], ssrFiles?: string[] }` ✅[^server-opts] | — | File paths or tinyglobby patterns relative to `root`, transformed and cached in advance; add only frequently used files, so as not to overload the server on startup ✅[^server-opts] |
| `server.watch` | `object \| null` ✅[^server-opts] | Watches `root`, skipping `.git/`, `node_modules/`, `test-results/`, `cacheDir` and `build.outDir` ✅[^server-opts] | Options passed to chokidar; `null` watches no files; files in `node_modules` cannot currently be watched ✅[^server-opts] |
| `server.fs.strict` | `boolean \| 'extended'` ✅[^server-opts] | `true` since Vite 2.7 ✅[^server-opts] | Restricts serving to `fs.allow`; `'extended'` also checks modules loaded by plugins, except IDs starting with `\0` ✅[^server-opts] |
| `server.fs.allow` | `string[]` ✅[^server-opts] | The detected workspace root (a `workspaces` field in `package.json`, `lerna.json` or `pnpm-workspace.yaml`), else the project root ✅[^server-opts] | With `strict` `true` or `'extended'`, a file outside it that is not imported from an allowed file gets a `403`. Setting `allow` turns detection off; `searchForWorkspaceRoot` restores it ✅[^server-opts] |
| `server.fs.deny` | `string[]` ✅[^server-opts] | `['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**']` ✅[^server-opts] | "This will have higher priority than `server.fs.allow`." "Setting this option replaces the default list entirely." It does not apply to the public directory ✅[^server-opts] |

### `optimizeDeps`
| Option | Type | Default | Effect and rules |
|---|---|---|---|
| `entries` | `string \| string[]` ✅[^depopt] | Disputed (Lookup notes) | Explicit tinyglobby patterns replace the default entry inference; only `node_modules` and `build.outDir` are then ignored by default ✅[^depopt] |
| `include` | `string[]` ✅[^depopt] | — | Forces a linked package outside `node_modules` to be pre-bundled; a nested CommonJS dependency of an excluded ESM (ES module) dependency is included as `'esm-dep > cjs-dep'` ✅[^depopt]. Experimental: a trailing glob such as `'my-lib/components/**/*.vue'` pre-bundles all deep imports of a library at once, so a new deep import does not trigger another pre-bundle ✅[^depopt] |
| `exclude` | `string[]` ✅[^depopt] | — | CommonJS dependencies should not be excluded ✅[^depopt] |
| `rolldownOptions` | Rolldown options minus `input` and `logLevel`; `output` minus `format`, `sourcemap`, `dir` and `banner` ✅[^depopt] | — | Used for dependency scanning and optimization; `esbuildOptions` is deprecated and converted to `rolldownOptions` internally ✅[^depopt] |
| `force` | `boolean` ✅[^depopt] | — | `true` ignores the cached optimized dependencies ✅[^depopt] |
| `noDiscovery` | `boolean` ✅[^depopt] | `false` ✅[^depopt] | `true` turns off automatic discovery, so only `include` is optimized, and CommonJS-only dependencies must be in `include`; `noDiscovery: true` with an empty `include` turns the optimizer off completely ✅[^depopt] |
| `holdUntilCrawlEnd` (experimental) | `boolean` ✅[^depopt] | `true` ✅[^depopt] | Holds the first optimized result on cold start until all static imports are crawled; when the scanner plus `include` find every dependency, it is better turned off, to let the browser process more requests in parallel ✅[^depopt] |
| `disabled` (deprecated) | `boolean \| 'build' \| 'dev'` ✅[^depopt] | `'build'` ✅[^depopt] | Deprecated since pre-bundling during build was removed in Vite 5.1; `true` or `'dev'` disables the optimizer, `false` or `'build'` leaves it on in dev. To turn the optimizer off, use `noDiscovery: true` with an empty `include` instead ✅[^depopt] |
| `needsInterop` (experimental) | `string[]` ✅[^depopt] | — | Forces ESM interop for the listed dependencies, which can avoid full-page reloads on cold start; Vite warns when a dependency needs it ✅[^depopt] |

### CLI flags used with the dev server
| Flag | Effect |
|---|---|
| `--host` | Same as `server.host: true` ✅[^server-opts] |
| `--force` | Ignores and rebuilds the optimized dependencies; the docs use it after changing a linked package and after `npm link` ✅[^prebundle][^trouble] |
| `--debug transform` | Logs the transform time per file ✅[^perf] |
| `--debug plugin-transform` | Inspects how long it takes to transform a file, in the plugins section of the performance guide ✅[^perf] |
| `--debug hmr` | Logs the circular import path behind an HMR full reload ✅[^trouble] |
| `--open` | Also warms the entry point or the URL it opens ✅[^perf] |
| `--profile` | Records a CPU (central processing unit) profile; the steps are disputed (Lookup notes) |

## Lookup notes
- **The defaults, run once (vite 8.4.4, no `server` options).** `GET /.env` and `GET /@fs/<root>/.env` answered `403 Restricted`; `GET /@fs/C:/Windows/win.ini`, a file outside the project, did not return the file but the app's `index.html` with status `200`; a request with `Host: evil.example` answered `403 Blocked request. This host ("evil.example") is not allowed.`, and one with `Host: localhost:5194` answered `200` ✅[^lab]. So a refused out-of-root path can look like a normal page load rather than an error (our reading).
- ⚖️ open conflict — **default `optimizeDeps.entries`.** The options page (Rank 1) says Vite crawls all your `.html` files, ignoring `node_modules`, `build.outDir`, `__tests__` and `coverage`, or uses the top-level `input` or `build.rolldownOptions.input` when specified ✅[^depopt]. The type comment in the v8.4.4 source (Rank 1) says Vite crawls your `index.html`, or `build.rolldownOptions.input` when specified ✅[^opt-index].
- ⚖️ open conflict — **recording a dev-server CPU profile.** The performance guide (Rank 1) says run `vite --profile`, visit the site, and press `p` + enter to record a `.cpuprofile` ✅[^perf]. The v8.4.4 troubleshooting guide (Rank 1) says run `vite --profile --open`, press `p` to stop the Node.js inspector, then `q` to stop the server, and find the profile in `vite-profile.cpuprofile` in the root ✅[^trouble].
- **Proxy example.** With `'/api': { target: 'http://jsonplaceholder.typicode.com', changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, '') }`, a request to `http://localhost:5173/api/bar` goes to `http://jsonplaceholder.typicode.com/bar` ✅[^server-opts].
- **Dev Containers and VS Code port forwarding.** `server.host` may need to be `127.0.0.1`, because that port forwarding does not support IPv6 ✅[^trouble].
- **CVE-2025-30208** (a CVE, Common Vulnerabilities and Exposures, entry) let remote, unauthenticated attackers read arbitrary files through the dev server's `@fs` URL handling: appending `?import&raw??` bypassed the allow list. Exploiting it needed the dev server to be remotely reachable. OffSec's mitigations: never expose the dev server to the public internet, upgrade to a patched Vite, or run it behind a local-only proxy or firewall ✅[^offsec].
- **A January 2025 advisory**, as a vendor post (Rank 6) summarizes it, let any website send requests to the dev server and read the response, because of the default CORS settings and missing `Origin` checks on WebSocket connections, even for servers run only on the developer's own machine; patched versions were 6.0.9, 5.4.12 and 4.5.6. When exposure is needed, the same post advises binding the narrowest address, listing exact `allowedHosts`, and leaving `server.fs.strict` on ✅[^safeguard]. On the public internet, OffSec's Rank 4 advice above governs over this Rank 6 post: never expose the server there ✅[^offsec]. Each advisory's condition (remote reachability, or none) holds only for that advisory.
- **A `—` in a Default column** means the saved page states no default for that option (for example `server.strictPort` and `optimizeDeps.force`); check the options page before relying on one.

## Takeaways
- Keep `server.host`, `allowedHosts` and `cors` at their defaults unless a named need requires otherwise, and then list exact hosts and origins, never `true`. [rule-candidate]
- Never expose the dev server to the public internet. [rule-candidate]
- When you set `server.fs.deny`, copy the default list into it: your list replaces it. [rule-candidate]
- Turn `holdUntilCrawlEnd` off only when `include` plus the scan already find every dependency.

## Verification status
- Verified: 83 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Dependency Pre-Bundling](https://vite.dev/guide/dep-pre-bundling) — Vite project, living. Rank 1. Backs: Catalog (`--force`). [^prebundle]
- [Dep Optimization Options](https://vite.dev/config/dep-optimization-options) — Vite project, living. Rank 1. Backs: Summary, Scope, Catalog (`optimizeDeps`), Lookup notes (entries conflict). [^depopt]
- [Performance](https://vite.dev/guide/performance) — Vite project, living. Rank 1. Backs: Catalog (CLI flags), Lookup notes (profiling conflict). [^perf]
- [Server Options (docs/config/server-options.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/config/server-options.md) — Vite project, 2026. Rank 1. Backs: Summary, Catalog (`server.*`, `--host`), Lookup notes (proxy example). [^server-opts]
- [Troubleshooting (docs/guide/troubleshooting.md at v8.4.4)](https://github.com/vitejs/vite/blob/v8.4.4/docs/guide/troubleshooting.md) — Vite project, 2026. Rank 1. Backs: Catalog (CLI flags), Lookup notes (Dev Containers, profiling conflict). [^trouble]
- [packages/vite/src/node/optimizer/index.ts at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/src/node/optimizer/index.ts) — Vite project, 2026. Rank 1. Backs: Lookup notes (entries conflict). [^opt-index]
- [CVE-2025-30208 – Vite Arbitrary File Read via @fs Path Traversal Bypass](https://www.offsec.com/blog/cve-2025-30208/) — OffSec Team, 2025. Rank 4. Backs: Lookup notes (CVE-2025-30208, public-internet advice). [^offsec]
- [Is it safe to expose the Vite dev server with host and allowedHosts?](https://safeguard.sh/resources/blog/vite-dev-server-host-and-allowedhosts-is-it-safe-to-expose) — Safeguard Security Team, 2026. Rank 6. Backs: Lookup notes (January 2025 advisory summary, exposure steps). [^safeguard]
- `vite/dev-server/dev-server-deep-dive.md` — the judged deep dive this doc was synthesized from.
- `vite/lab-setup.md` — the Vite lab of 2026-12-16 (vite 8.4.4, Node.js 24.22.1, Windows 11 x64), one run per claim; sources and outputs in `research/vite/lab-2026-12-16/`. [^lab]

## Related
- `vite/dev-server/dependency-pre-bundling.md` — what the `optimizeDeps` options steer.
- `vite/dev-server/hot-module-replacement.md` — the watcher and HMR behaviour behind `server.watch` and `server.hmr`.
- `vite/dev-server/how-the-dev-server-serves-modules.md` — the request path `server.proxy` and `server.warmup` act on.
- `vite/performance-and-troubleshooting/index.md` — performance and failures beyond the dev server.
