---
schema: knowledge-doc/v1
type: how-to
topic: vite
status: verified
applies-to: ["vite 8.4.4", "vitest 5.1.2", "Node.js 24.22.1 (official Windows x64 build)", "Windows 11 Pro x64, Git Bash and PowerShell 7", "vite 8.4.4 lab run on Windows 11 x64 with Node.js 24.22.1 (2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [vite, vitest, lab, probes, dev-server, build, hmr]
ranked-sources: true
---

# Run Vite 8 behaviours in a local lab

## Summary
**TL;DR:** The `vite/` docs back behaviour claims with small projects of a few files, each built or served once with vite 8.4.4 on Node.js 24.22.1 ✅[^lab]. A build claim is checked by running `npx vite build` and reading `dist/`; a dev-server claim by a Node.js script that starts the server with `createServer` from the JavaScript API ✅[^api-js], sends requests with `fetch` or `node:http`, and, for hot module replacement (HMR), listens on the server's WebSocket the way the browser does.
**Use this when:** you want to re-run a result that a `vite/` doc marks with the lab footnote, or check a Vite behaviour yourself before relying on it.
**Not this doc:** what changed between Vite majors → `vite/versions-and-migration.md`; the order to read the docs in → `vite/learning-path.md`.

## Goal & prerequisites
**End state:** `npx vite --version` prints `vite/8.4.4 win32-x64 node-v24.22.1` on the lab machine (`out-version.txt`) ✅[^lab], or your platform's name, and one probe from the table in Verify prints the output the doc quotes.

**Needs:**
- Node.js `^20.19.0 || >=22.12.0`, the range vite 8.4.4 declares ✅[^pkg]; the lab used 24.22.1 ✅[^lab]. Vitest 5 requires Node.js >= 22.12.0 ✅[^vitest5].
- npm, and network access once for `npm install`.

Terms used below:
- **Probe:** one small script or project that exercises one behaviour and prints the result. Analogy: a lab notebook entry that can be re-run.
- **HMR client:** the code Vite injects in the page that receives update messages over a WebSocket. The lab replaces the browser with a Node.js `WebSocket` client opened with the protocol name `vite-hmr`, which the dev server accepted in every run ✅[^lab].

## Steps
1. **Create one folder for the lab and pin the versions** (the lab's `package.json`):
   ```json
   {
     "private": true,
     "type": "module",
     "devDependencies": { "vite": "8.4.4", "vitest": "5.1.2" },
     "dependencies": { "lodash-es": "4.17.21" }
   }
   ```
   Then `npm install`. Each probe is a subfolder with its own `index.html` and `vite.config.js`; they share the parent's `node_modules`, so the dependency cache lands in the parent's `node_modules/.vite` ✅[^lab].
2. **Build probes:** run `npx vite build` in the subfolder and read `dist/` (file names, `dist/.vite/manifest.json` with `build.manifest: true`, grep the JavaScript for the expression you care about) ✅[^lab].
3. **Dev-server probes:** a script that starts the server in-process and requests modules over HTTP:
   ```js
   import { createServer } from 'vite'
   const server = await createServer({ logLevel: 'silent', server: { port: 5199 } })
   await server.listen()
   const r = await fetch('http://localhost:5199/src/main.js')
   console.log(r.status, r.headers.get('cache-control'), (await r.text()).split('\n')[0])
   await server.close()
   ```
   `createServer` takes an inline config and returns a `ViteDevServer`, and `listen(port?)` starts it ✅[^api-js]. Use `node:http` instead of `fetch` when the probe must set the `Host` header ✅[^lab].
4. **HMR probes:** request the page and its modules first so they enter the module graph, open `new WebSocket('ws://localhost:<port>/', 'vite-hmr')`, edit a file with `appendFileSync`, wait about 1.5 seconds, and print the messages other than `connected` and `ping` ✅[^lab].
5. **Vitest probes:** a `vite.config.js` that imports `defineConfig` from `vitest/config`, test files under `src/`, and `npx vitest run --reporter=verbose` ✅[^lab].
6. **Clean up** after the runs: delete `node_modules/`, every `dist/` and the `.vite` caches; keep only the sources and the captured output files.

## Verify
| Probe (folder in the lab) | Command | Expected (vite 8.4.4) |
|---|---|---|
| `lib/` | `npx vite build` | `dist/my-lib.js` and `dist/my-lib.umd.cjs` ✅[^lab] |
| `hmr/` | `node hmr-probe.mjs` | `update` with a `js-update` for the self-accepting `b.js`, then `full-reload` with path `*` for `a.js` ✅[^lab] |
| `app/` | `node dev-probe.mjs` | The bare import rewritten to `…/node_modules/.vite/deps/lodash-es.js?v=<hash>`, served with `Cache-Control: max-age=31536000,immutable` ✅[^lab] |
| `vt/` | `npx vitest run` | 4 files and 5 tests passed, printing `MODE test VITEST true window undefined` ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A shell command times out on the first dev-server start | The first start pre-bundles dependencies before serving (our reading: two lab commands exceeded a 2-minute shell limit and were moved to the background) | Give the probe a longer timeout, or run it in the background |
| The dependency cache is not where the probe looks | The probes have no `node_modules` of their own; the cache sat in the parent folder's `node_modules/.vite` ✅[^lab] | Look in the lab root, or give the probe its own `node_modules` |
| A dev-mode SSR (server-side rendering) script with `createServer` in middleware mode printed nothing within 90 seconds | Not investigated ✅[^lab] | The `vite/environments-and-ssr/` docs rest on the official pages for dev-mode SSR; only the SSR build was run |
| A `Host` header you set is ignored | `fetch` does not let a script set `Host` (our reading) | Use `node:http` with `headers: { Host: … }` ✅[^lab] |

## Takeaways
- Pin exact versions; a probe result holds for the version it ran on.
- Run each claim once, with the smallest project that shows it, and quote its output with the version.
- Drive the dev server from a script (`createServer`, `fetch`, a `vite-hmr` WebSocket) when no browser is needed.

## Verification status
- Verified: 20 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/vite/lab-2026-12-16/README.md` — the Vite lab of 2026-12-16 (vite 8.4.4, vitest 5.1.2, Node.js 24.22.1, Windows 11 x64): every probe folder, the command run, the output file and what it showed; one run per claim. [^lab]
- [JavaScript API](https://vite.dev/guide/api-javascript) — Vite project, living (read 2026-12-16). Rank 1. Backs: Summary, Step 3 (`createServer`, `listen`). [^api-js]
- [vite package.json at v8.4.4](https://github.com/vitejs/vite/blob/v8.4.4/packages/vite/package.json) — Vite project, 2026. Rank 1. Backs: Goal & prerequisites (Node.js engines). [^pkg]
- [Vitest 5.0 is out!](https://vitest.dev/blog/vitest-5) — Vitest project, 2026-09-03. Rank 1. Backs: Goal & prerequisites (Vitest 5 Node.js floor). [^vitest5]

## Related
- `vite/learning-path.md` — the reading order for the `vite/` docs.
- `vite/versions-and-migration.md` — release lines and upgrade notes.
- `nestjs/lab-setup.md` — the same probe style for NestJS.
