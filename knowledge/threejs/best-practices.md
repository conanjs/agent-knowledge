---
schema: knowledge-doc/v1
type: reference
topic: threejs
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "lab: Node.js 24.22.1 and headless Chrome 159 (WebGL 2 and WebGPU) on Windows 11 with three 0.187.0, 2026-12-16", "threejs.org docs and manual read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, best-practices, catalog, render-loop, color-management, gltf, performance, post-processing, webgpu, tsl, raycasting, animation]
ranked-sources: true
---

# Three.js best practices

## Summary
**TL;DR:** Twenty-eight practices for three.js r187 apps, each with the situation, what to do, when it applies and its evidence: a run in this knowledge base's lab or an official three.js source, through the doc that explains it. Most come down to four rules: nothing updates until you ask (matrices, projections, buffers, bounds, textures), label every color once and convert it once, count draw calls and dispose what you load, and pick the renderer your shader code already needs.
**Use this when:** you write or review three.js code, or need one line to justify a review comment.
**Not this doc:** the explanations → the doc in each Evidence cell; the reading order → `threejs/learning-path.md`.

## Scope
Practices `TB-1` to `TB-28`, grouped by area. **Applies:** `always`; `WebGL` (only with `WebGLRenderer`); `WebGPU` (only with `WebGPURenderer`); `dynamic` (when objects, buffers or the camera change after the first frame). Paths in the Evidence column are relative to `knowledge/threejs/`.

## Catalog
### Render loop, cameras and the scene graph

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| TB-1 | Timing the frame loop | Drive the loop with `renderer.setAnimationLoop()` and time it with a `Timer` connected to the document; replace `Clock` | always | `Clock` logged "This module has been deprecated. Please use THREE.Timer instead." in r187 ✅[^lab]; `fundamentals/render-loop-and-resizing.md` |
| TB-2 | A scene that only changes on input | Render on demand: request a frame from the controls' `change` event through a `renderRequested` flag, never by calling `render` directly when damping is on | always | Calling `render` from `change` while `render` calls `controls.update()` loops forever ✅[^m-demand]; `animation-and-interaction/animation-and-interaction-reference.md` |
| TB-3 | Sizing the canvas | Call `setSize( width, height, false )` with the CSS size and a capped pixel ratio; the drawing buffer is that size times the ratio | always | Pixel ratio 2 and `setSize( 400, 200, false )` gave a 800 × 400 drawing buffer ✅[^lab]; `fundamentals/render-loop-and-resizing.md` |
| TB-4 | Changing `fov`, `aspect`, `zoom`, `near` or `far` | Call `camera.updateProjectionMatrix()` after the change | always | `zoom = 2` left the projection unchanged until the call ✅[^lab]; `fundamentals/cameras-and-depth-precision.md` |
| TB-5 | Choosing `near` and `far` | Keep `near` as large and `far` as small as the scene allows; never `near = 0` on a `PerspectiveCamera` | always | With `near = 0` every depth came out 1.000000 ✅[^lab]; `fundamentals/cameras-and-depth-precision.md` |
| TB-6 | Reading a world position between renders | Use `getWorldPosition()` or `updateWorldMatrix( true, false )`; `child.updateMatrixWorld()` ignores a moved parent | dynamic | After the parent moved to x = 10, `child.updateMatrixWorld()` still gave 1, `updateWorldMatrix( true, false )` gave 11 ✅[^lab]; `fundamentals/scene-graph-and-transforms.md` |
| TB-7 | Re-parenting an object | Use `attach()` to keep it where it is; `add()` keeps its local values instead | always | `attach` kept world (1, 1, 0), `add` moved it to (7, 2, 0) ✅[^lab]; `fundamentals/scene-graph-and-transforms.md` |

### Geometry, materials and lights

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| TB-8 | Geometry that grows at run time | Preallocate the largest buffer, grow with `setDrawRange()`, set `needsUpdate`; never assign a bigger array | WebGL, dynamic | A bigger array plus `needsUpdate` threw "Resizing buffer attributes is not supported." ✅[^lab]; `geometry-and-materials/buffergeometry-and-attributes.md` |
| TB-9 | Patching a built-in shader with `onBeforeCompile` | Give each variant a `customProgramCacheKey()` | WebGL | Without a key two patched materials shared 1 program and rendered alike; with keys, 2 programs ✅[^lab]; `geometry-and-materials/materials-and-transparency.md` |
| TB-10 | Toggling `transparent`, `side`, fog or a texture at run time | Set program-level features up front; a change needs `needsUpdate` and a recompile that may cause hitches | WebGL | Such changes need a new program and may cause frame-rate hitches ✅[^m-update]; `geometry-and-materials/materials-and-transparency.md` |
| TB-11 | Soft shadows | Use `PCFShadowMap`; fit each shadow camera to the area that needs shadows | WebGL | `PCFSoftShadowMap` fell back to `PCFShadowMap` with a "has been removed" warning in r187 ✅[^lab]; `geometry-and-materials/lights-and-shadows.md` |

### Textures, color and assets

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| TB-12 | Loading textures yourself | Set `colorSpace = SRGBColorSpace` on color textures only; leave normal, roughness and metalness maps at `NoColorSpace` | always | `Texture.colorSpace` defaults to `NoColorSpace` ✅[^texsrc]; `textures-color-and-assets/color-management.md` |
| TB-13 | Textures from a glTF | Keep the labels `GLTFLoader` sets, and don't point a color slot and a data slot at the same image file | always | `GLTFLoader` labelled base color and emissive sRGB, normal and roughness `NoColorSpace`, all `flipY` false; images sharing one URI came back as one sRGB texture ✅[^lab]; `textures-color-and-assets/load-a-gltf-model.md` |
| TB-14 | Hex or CSS colors | Pass them as they are; never add `convertSRGBToLinear()` | always | `setHex( 0x808080 )` already stored the linear 0.2158605 ✅[^lab]; `textures-color-and-assets/color-management.md` |
| TB-15 | Compressed glTF | Attach the decoders the file's `extensionsRequired` names; reuse one `DRACOLoader`; call `KTX2Loader.detectSupport( renderer )` first | always | A required Meshopt extension without a decoder throws "setMeshoptDecoder must be called before loading compressed files" ✅[^lab]; `textures-color-and-assets/load-a-gltf-model.md` |
| TB-16 | Changing `wrapS` or `wrapT` after first use | Set `texture.needsUpdate = true` | WebGL, dynamic | The texture kept sampling as clamped until `needsUpdate` ✅[^lab]; `textures-color-and-assets/textures-and-loaders-reference.md` |

### Animation and interaction

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| TB-17 | Crossfading two clips | Give the target action a weight of 1 before `crossFadeTo` | always | Into weight 0 the object faded to its rest position; into weight 1 it reached the target clip ✅[^lab]; `animation-and-interaction/animation-system.md` |
| TB-18 | Several copies of an animated character | Clone with `SkeletonUtils.clone`, one `AnimationMixer` per clone | always | Each cloned model needs its own mixer ✅[^m-game]; `animation-and-interaction/animation-system.md` |
| TB-19 | Picking with the pointer | Convert to NDC, raycast on pointer down, and call `camera.updateMatrixWorld()` first if the camera moved outside the render loop | always | A moved camera with a stale `matrixWorld` cast from its old position and missed ✅[^lab]; `animation-and-interaction/pick-objects-with-raycaster.md` |
| TB-20 | Moving instances with `setMatrixAt` | Set `instanceMatrix.needsUpdate` and call `computeBoundingSphere()` | dynamic | A moved instance was culled from rendering and missed by raycasts until `computeBoundingSphere()` ✅[^lab]; `performance/draw-calls-instancing-and-batching.md` |

### Renderers and TSL

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| TB-21 | Choosing a renderer | Stay on `WebGLRenderer` while you depend on `ShaderMaterial`, `onBeforeCompile` or `EffectComposer`; move to `WebGPURenderer` with node materials | WebGPU | On `WebGPURenderer` a `ShaderMaterial` rendered black and logged "is not compatible", and `onBeforeCompile` never ran ✅[^lab]; `renderers-and-tsl/choosing-a-renderer.md` |
| TB-22 | Starting `WebGPURenderer` | Import from `three/webgpu`; use `setAnimationLoop()` or `await renderer.init()` before the first `render()` | WebGPU | `render()` before `init()` threw ".render() called before the backend is initialized" ✅[^lab]; `renderers-and-tsl/set-up-webgpurenderer.md` |
| TB-23 | Writing TSL | Use method operators (`a.add( b )`), never JavaScript `+` on nodes | WebGPU | `float( 1 ) + float( 2 )` produced the string "[object Object][object Object]" ✅[^lab]; `renderers-and-tsl/node-materials-and-tsl.md` |

### Post-processing

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| TB-24 | Adding effects | Convert to the output color space exactly once: `OutputPass` last in an `EffectComposer` (FXAA after it); the default transform in a `RenderPipeline` | always | A missing conversion darkens and a double conversion lightens the whole scene ✅[^m-color]; `post-processing/post-processing-pipelines.md` |
| TB-25 | Resizing a composer | Pass `composer.setSize()` the same logical size as `renderer.setSize()`, and call `composer.setPixelRatio()` when the ratio changes | WebGL | At pixel ratio 2, `setSize( canvas.width, canvas.height )` gave 1600 × 800 buffers for an 800 × 400 canvas ✅[^lab]; `post-processing/set-up-effectcomposer.md` |
| TB-26 | Anti-aliasing a WebGL chain | Pass the composer a render target with `samples`, or add an AA pass; `antialias: true` does not reach the composer's buffers | WebGL | With `antialias: true` the composer's buffers had `samples` 0 ✅[^lab]; `post-processing/set-up-effectcomposer.md` |

### Performance and releases

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| TB-27 | Many similar objects; unloading scenes | Count `renderer.info.render.calls` and cut it with merging, `InstancedMesh` or `BatchedMesh`; on unload `dispose()` geometries, materials and textures separately | always | 900 boxes took 900 calls as meshes and 1 as an instanced or batched mesh; only `dispose()` lowered `info.memory`, and a material's `dispose()` left its texture ✅[^lab]; `performance/draw-calls-instancing-and-batching.md`, `performance/free-gpu-memory.md` |
| TB-28 | Upgrading three.js | Pin an exact version and upgrade through the Migration Guide in steps of about 10 releases | always | Deprecation warnings last 10 releases, so the guide recommends upgrading in increments of 10 ✅[^mig]; `releases-and-ecosystem/releases-and-upgrades.md` |

## Lookup notes
- **Lab scope.** Every lab row is one run on three 0.187.0, in Node.js 24.22.1 or headless Chrome 159 on Windows 11, on 2026-12-16; the runs show what r187 did, not what every GPU or browser does.
- **Not here.** WebXR, physics and offscreen-canvas workers are not covered by this knowledge base (`threejs/learning-path.md` lists the gaps).

## Takeaways
- Nothing updates by itself: projections, world matrices, buffers, bounds and wrap modes all need their call or flag.
- One color label in, one conversion out.
- Count draw calls, and dispose what you load.

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/threejs/lab-2026-12-16/` (`src/`, `browser/` and `out/`) — lab runs, Node.js 24.22.1 and headless Chrome 159.0.8154.59 on Windows 11 with three 0.187.0, 2026-12-16; each row names the run's result, and the doc in its Evidence cell names the file. [^lab]
- [Rendering on demand (manual)](https://threejs.org/manual/pages/rendering-on-demand.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: TB-2. [^m-demand]
- [How to update things (manual)](https://threejs.org/manual/pages/how-to-update-things.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: TB-10. [^m-update]
- [src/textures/Texture.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/textures/Texture.js) — three.js authors, 2026. Rank 1. Backs: TB-12. [^texsrc]
- [Making a game (manual)](https://threejs.org/manual/pages/game.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: TB-18. [^m-game]
- [Color management (manual)](https://threejs.org/manual/pages/color-management.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: TB-24. [^m-color]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: TB-28. [^mig]

## Related
- `threejs/index.md` — the topic index.
- `threejs/learning-path.md` — reading order and the map of the manual.
- `javascript/best-practices/` — JavaScript practices in general.
- `performance/` — measuring before optimizing.
