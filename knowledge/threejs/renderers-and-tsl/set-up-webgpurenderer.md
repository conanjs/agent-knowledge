---
schema: knowledge-doc/v1
type: how-to
topic: threejs/renderers-and-tsl
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "lab: headless Chrome 159 on Windows 11 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, webgpurenderer, setup, init, import-map, forceWebGL, fallback]
derived-from: [threejs/renderers-and-tsl/renderers-and-tsl-deep-dive.md]
ranked-sources: true
---

# Set up WebGPURenderer

## Summary
**TL;DR:** Import everything from `three/webgpu` (and TSL from `three/tsl`), create `WebGPURenderer`, and either drive it with `setAnimationLoop()`, which initializes it for you, or `await renderer.init()` before the first `render()`. After `init()`, `renderer.backend.isWebGPUBackend` tells you whether WebGPU or the WebGL 2 fallback is running.
**Use this when:** you create a `WebGPURenderer`, see ".render() called before the backend is initialized", need to test the WebGL 2 fallback, or write an import map for it.
**Not this doc:** whether to switch → `threejs/renderers-and-tsl/choosing-a-renderer.md`; the loop and resizing in general → `threejs/fundamentals/render-loop-and-resizing.md`.

## Goal & prerequisites
**End state:** a `WebGPURenderer` that renders its first frame without an error, on WebGPU where the browser offers it and on WebGL 2 otherwise, loaded as one copy of Three.js.
**Needs:** three r187, whose `package.json` maps `three/webgpu` to `./build/three.webgpu.js` and `three/tsl` to `./build/three.tsl.js` ✅[^pkg].

## Steps
1. **Import from the WebGPU build.** Since r171 the migration guide says to import `WebGPURenderer` and node-material modules from `three/webgpu` and TSL functions from `three/tsl` ✅[^wiki-mig]. With an import map, the manual points both `three` and `three/webgpu` at `three.webgpu.js`, and `three/tsl` at `three.tsl.js` ✅[^manual].
   ```html
   <script type="importmap">
   { "imports": {
       "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.webgpu.js",
       "three/webgpu": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.webgpu.js",
       "three/tsl": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.tsl.js",
       "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/" } }
   </script>
   ```
2. **Create the renderer** ✅[^manual].
   ```js
   import * as THREE from 'three/webgpu';
   const renderer = new THREE.WebGPURenderer({ antialias: true });
   renderer.setPixelRatio(window.devicePixelRatio);
   renderer.setSize(window.innerWidth, window.innerHeight);
   document.body.appendChild(renderer.domElement);
   ```
3. **Initialize.** Either start the loop with `renderer.setAnimationLoop(render)`, which awaits `init()` itself ✅[^src-renderer], or, for on-demand rendering or work in an init routine, call `await renderer.init()` first: `render()` before initialization throws ✅[^src-renderer]. `init()` returns the same promise on later calls ✅[^src-renderer].
4. **To test the fallback**, pass `forceWebGL: true`: the renderer then uses a WebGL 2 backend whether or not WebGPU is supported ✅[^src-wgpur].

## Verify
- After `await renderer.init()`, read `renderer.backend.isWebGPUBackend` and `isWebGLBackend`. In headless Chrome 159 on Windows 11 the default renderer reported `WebGPUBackend` (`isWebGPUBackend` true) and `forceWebGL: true` reported `WebGLBackend` (`isWebGLBackend` true) ✅[^lab].
- When WebGPU is unavailable, the console shows "WebGPURenderer: WebGPU is not available, running under WebGL2 backend." ✅[^src-wgpur].
- A frame renders without "called before the backend is initialized" errors.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `THREE.Renderer: .render() called before the backend is initialized. Use "await renderer.init();" before rendering.` | `render()` before `init()` resolved ✅[^lab] | Step 3 |
| `THREE.Renderer: .hasFeature() called before the backend is initialized...` | Same, for `hasFeature()` ✅[^lab]; its doc comment says it returns `false`, but the code throws ✅[^src-renderer] | `await renderer.init()` first |
| `Renderer: ".compute()" called before the backend is initialized. Try using ".computeAsync()" instead.` | `compute()` before init warns and defers to `computeAsync()` ✅[^src-renderer] | Await `init()`, or call `computeAsync()` |
| `renderAsync()` deprecation warning | Deprecated since r181 ✅[^src-renderer] | Use `render()` after `init()` |
| "Multiple instances of Three.js being imported" | One module imports `three`, another `three/webgpu` (forum report, Rank 6) ✅[^forum-imports] | Step 1: every import resolves to `three.webgpu.js` |
| `waitForGPU()` logs an error | Removed; r187 logs that it was removed ✅[^src-renderer] | Delete the call |

## Rollback
Switch the import back to `three` and the class back to `WebGLRenderer`; node materials and TSL then no longer apply, so keep a classic material for each mesh.

## Takeaways
- Call `await renderer.init()` before any `render()` outside `setAnimationLoop()`. [rule-candidate]
- Map `three`, `three/webgpu` and `three/tsl` to the WebGPU build so only one copy loads. [rule-candidate]

## Verification status
- Verified: 17 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGPURenderer (manual)](https://threejs.org/manual/pages/webgpurenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Steps 1–2. [^manual]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Step 1 (r171). [^wiki-mig]
- [src/renderers/common/Renderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Renderer.js) — three.js authors, 2026. Rank 1. Backs: Step 3, Troubleshooting. [^src-renderer]
- [src/renderers/webgpu/WebGPURenderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/WebGPURenderer.js) — three.js authors, 2026. Rank 1. Backs: Step 4, Verify. [^src-wgpur]
- [package.json at r187](https://github.com/mrdoob/three.js/blob/r187/package.json) — three.js authors, 2026. Rank 1. Backs: Goal. [^pkg]
- [`import from 'three/tsl'`, WARNING: Multiple instances of Three.js being imported](https://discourse.threejs.org/t/import-from-three-tsl-warning-multiple-instances-of-three-js-being-imported/70303) — three.js forum, 2024. Rank 6. Backs: Troubleshooting. [^forum-imports]
- `research/threejs/lab-2026-12-16/browser/r5-webgpu.html` and `out/r5-webgpu.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: the backend flags and the two before-init errors. [^lab]
- `threejs/renderers-and-tsl/renderers-and-tsl-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/renderers-and-tsl/choosing-a-renderer.md`
- `threejs/renderers-and-tsl/webgpurenderer-options-and-node-slots.md` — constructor options.
- `javascript/modules/es-modules.md` — import maps and bare specifiers.
