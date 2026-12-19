---
schema: knowledge-doc/v1
type: how-to
topic: threejs/releases-and-ecosystem
status: verified
applies-to: ["three r187 (npm three 0.187.0)", "lab: Node.js 24.22.1 with three 0.187.0, and curl against cdn.jsdelivr.net, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, install, npm, vite, import-map, cdn, addons, exports-map, esm, commonjs]
derived-from: [threejs/releases-and-ecosystem/releases-and-ecosystem-deep-dive.md]
ranked-sources: true
---

# Install and import three.js (npm or import map)

## Summary
**TL;DR:** With a build tool, `npm install three` and import `three` and `three/addons/...`. Without one, write an import map that points `three` and `three/addons/` at the same version on the same CDN. Either way, exactly one copy of the core must load: a second one prints "Multiple instances of Three.js being imported.", and `require("three")` is deprecated in r187.
**Use this when:** you start a three.js project, add an addon such as `OrbitControls`, or see the multiple-instances warning.
**Not this doc:** which version range to write → `threejs/releases-and-ecosystem/releases-and-upgrades.md`; the WebGPU entry points in use → `threejs/renderers-and-tsl/set-up-webgpurenderer.md`.

## Goal & prerequisites
**End state:** `import * as THREE from 'three'` and an addon import both resolve to one copy of three r187, in development and in the production build.
**Needs:** Node.js and npm for the build-tool route; a browser with import maps for the CDN route.

## Steps
1. **Route A, npm and Vite.** The manual's first route ✅[^install].
   ```sh
   npm install --save three
   npm install --save-dev vite
   npx vite          # development server
   npx vite build    # production build into dist/
   ```
   Don't upload or commit `node_modules/` ✅[^install].
2. **Route B, an import map.** A browser does not know what the bare name `three` means, so the page needs an import map ✅[^install]. Pin both entries to one version, as `llms.txt` does ✅[^llms].
   ```html
   <script type="importmap">
   { "imports": {
       "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
       "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/" } }
   </script>
   ```
   Import all dependencies from the same version of three.js and from the same CDN, and keep the map updated with every dependency of a dependency ✅[^install].
3. **Import addons.** Addons need no separate install but must be imported separately: `import { OrbitControls } from 'three/addons/controls/OrbitControls.js'` ✅[^install]. The r187 `exports` map sends `./addons/*` to `./examples/jsm/*` ✅[^pkg], so both paths name the same file; in the lab they gave the same `OrbitControls` class ✅[^lab].
4. **Import the WebGPU builds only when you use them.** Since r171, `WebGPURenderer` and node materials come from `three/webgpu` and TSL from `three/tsl` ✅[^wiki-mig].
5. **Use ES modules, not `require`.** In r187, `require("three")` re-exports the ES module and emits a `THREE_CJS_DEPRECATED` warning saying it "will be removed" ✅[^lab].

## Verify
- Load the page or run the app and check the console: no "Multiple instances of Three.js being imported." warning. The r187 core prints it when `window.__THREE__` is already set by another copy ✅[^core].
- In the lab, with `window` defined in Node.js 24.22.1, loading `three` plus both addon paths gave no warning; `require("three")` gave the same classes and no warning; importing `three/src/Three.js`, the source tree, gave different classes and the warning "THREE.WARNING: Multiple instances of Three.js being imported." ✅[^lab].
- `THREE.REVISION` reads `'187'` ✅[^lab].

## Troubleshooting
- **The multiple-instances warning.** Two copies of the core reached the page: a second CDN or version in the import map, or an import from `three/src/...` next to `three` ✅[^lab]. Mixing files from different sources may cause duplicate code or break the app ✅[^install].
- **`<version>` left in the map.** Replace the manual's `<version>` placeholder with a real version ✅[^install]. jsDelivr answered HTTP 200 for both `three@0.187.0` and `three@v0.187.0` on 2026-12-16 ✅[^lab]; the npm version itself has no `v` ✅[^pkg].
- **The CDN is down.** With the import-map route the site stops working too ✅[^install]; bundle with route A for production.
- **An addon has no TypeScript types.** Complete declarations for every `examples/jsm` module are not a goal of `@types/three`'s source project ✅[^ttt].

## Rollback
Switch routes by replacing the import map with the npm install (or the reverse); application imports stay the same because both routes use the specifiers `three` and `three/addons/`.

## Takeaways
- One version, one CDN, one copy of the core.
- `three/addons/...` and `three/examples/jsm/...` are the same files.
- Write `import`, not `require("three")`.

## Verification status
- Verified: 20 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Installation (manual)](https://threejs.org/manual/pages/installation.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Steps 1–3, Troubleshooting. [^install]
- [three.js llms.txt](https://threejs.org/docs/llms.txt) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Step 2. [^llms]
- [package.json at r187](https://github.com/mrdoob/three.js/blob/r187/package.json) — three.js authors, 2026. Rank 1. Backs: Step 3, Troubleshooting. [^pkg]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (last edited 2026-12-15). Rank 1. Backs: Step 4. [^wiki-mig]
- [src/Three.Core.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/Three.Core.js) — three.js authors, 2026. Rank 1. Backs: Verify. [^core]
- [three-types/three-ts-types](https://github.com/three-types/three-ts-types) — three-types, living (read 2026-12-16). Rank 1. Backs: Troubleshooting. [^ttt]
- `research/threejs/lab-2026-12-16/src/r8-packaging.mjs` and `out/r8-packaging.txt` — lab run, Node.js 24.22.1 with three 0.187.0, plus two `curl` requests to cdn.jsdelivr.net, 2026-12-16: addon paths, the CommonJS deprecation, the multiple-instances warning, CDN status codes. [^lab]
- `threejs/releases-and-ecosystem/releases-and-ecosystem-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/releases-and-ecosystem/releases-reference.md` — the full `exports` map.
- `javascript/modules/es-modules.md` — ES modules, bare specifiers and import maps in general.
- `threejs/renderers-and-tsl/set-up-webgpurenderer.md` — the import map for `three/webgpu`.
