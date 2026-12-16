---
schema: knowledge-doc/v1
type: reference
topic: babylonjs
status: verified
applies-to: ["Babylon.js 9 (docs read 2026-12-16; source at tag 9.40.0)", "@babylonjs/havok 1.3.14", "W3C WebXR Device API (Candidate Recommendation Draft)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [babylonjs, best-practices, catalog, performance, webgpu, physics, gui, webxr, materials, loading]
ranked-sources: true
---

# Babylon.js best practices

## Summary
**TL;DR:** Practices for writing Babylon.js 9 apps, each with the situation it applies to, what to do, when it matters, and the evidence: an official source, through the doc in this topic that explains it ✅[^opt]. Most of them come down to four rules: keep the package set and the backend choice consistent, know which state Babylon.js caches until the next frame or the next call, register what an ES-module build needs, and measure before switching on an optimization that trades features for speed.
**Use this when:** you write or review Babylon.js code, or need one line to justify a review comment.
**Not this doc:** the explanations → the doc in each Evidence cell; general performance engineering → `performance/`.

## Scope
Practices `BJ-1` to `BJ-36`, grouped by area. **Applies:** `always` (no reason to do otherwise), `ES build` (apps on the `@babylonjs/*` packages with selective imports), `WebGPU` (apps that create a `WebGPUEngine`), `XR` (apps that enter WebXR), `many objects` (scenes with thousands of meshes or copies), `physics`, `upgrade` (moving code to 9.x). Paths in the Evidence column are relative to `knowledge/babylonjs/`.

## Catalog
### Packages, engine and frame

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| BJ-1 | Choosing packages | Use one package family per app, the ES `@babylonjs/*` packages or the legacy UMD `babylonjs` package, never both, and keep every Babylon.js package on the same version | always | The docs warn against mixing the two families ✅[^npm] and say to keep all Babylon dependencies on the same version ✅[^versions]; `foundations/packages-versions-and-tree-shaking.md` |
| BJ-2 | A size-sensitive ES build | Import from the pure entry points, call the `RegisterXxx()` function of each feature you use at startup, and turn on `SetMissingSideEffectWarningsEnabled(true)` in development | ES build | With pure imports, features are registered explicitly with `RegisterXxx()` ✅[^treeshake]; `foundations/packages-versions-and-tree-shaking.md` |
| BJ-3 | A method that returns nothing or a feature that does nothing after a selective import | Look for a missing side-effect import or registration before suspecting a bug | ES build | Until registered, such methods can be stubs that return `undefined` and log nothing by default ✅[^troubleshooting]; `foundations/packages-versions-and-tree-shaking.md` |
| BJ-4 | Production delivery | Serve the packages from your own bundle or CDN; keep the Babylon CDN for learning and small experiments | always | The Babylon CDN serves learners and small experiments, and a released app serves the packages from its own CDN ✅[^versions]; `foundations/packages-versions-and-tree-shaking.md` |
| BJ-5 | Starting the render loop | Register one render function per engine and render the current scene through it; remove a replaced function with `stopRenderLoop(fn)` | always | The engine calls every registered function each frame ✅[^abstract-engine]; `foundations/engine-scene-and-render-loop.md` |
| BJ-6 | Rendering on demand or after loading | Wait for `whenReadyAsync()` or `executeWhenReady()` before the first frame | always | Readiness rules in the scene source ✅[^scene-src]; `foundations/engine-scene-and-render-loop.md` |
| BJ-7 | Removing observers | Keep the `Observer` that `add()` returns and remove it by that handle | always | `remove` takes the observer; `removeCallback` needs the same function reference ✅[^observable-src]; `foundations/observables-and-events.md` |
| BJ-8 | Engine options | Pass `antialias` explicitly to `new Engine(…)` | always | Left unset, the value passes through and the `ThinEngine` comment gives the default as undefined ✅[^thin-engine], while the `Engine` constructor comment says "default: false" ✅[^engine-src]; `foundations/engine-scene-and-render-loop.md` |

### Scene graph and cameras

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| BJ-9 | Reading a matrix or absolute position you changed in the same frame | Call `computeWorldMatrix(true)` first | always | The world matrix is cached and recomputed in the frame ✅[^tn]; `scene-graph/nodes-transforms-and-parenting.md` |
| BJ-10 | Reparenting a node | Use `setParent` (or `addChild`) to keep its world position; use `parent =` only when the local offsets must be kept | always | The parenting page ✅[^d-parent]; `scene-graph/nodes-transforms-and-parenting.md` |
| BJ-11 | A node with a `rotationQuaternion` | Change the quaternion, not `rotation.x/y/z` | always | Once `rotationQuaternion` is set, `rotation` is ignored ✅[^tn]; in the lab, `rotation.y = π` left the world matrix unchanged once a quaternion was set ✅[^lab]; `scene-graph/nodes-transforms-and-parenting.md` |
| BJ-12 | Bounds of a group of meshes | Use `getHierarchyBoundingVectors()`, not `getBoundingInfo()` | always | The 9.40.0 declarations of `getHierarchyBoundingVectors` ✅[^dts]; `scene-graph/meshes-and-instances.md` |
| BJ-13 | Picking with layer masks or several cameras | Pass a predicate that tests the mesh's `layerMask` against the camera's, and pass the camera | always | The pick filter has no layer-mask test ✅[^ray]; in the lab, `pickWithRay` hit a mesh hidden by `layerMask` ✅[^lab]; `scene-graph/meshes-and-instances.md` |
| BJ-14 | Camera controls | Call `camera.attachControl()`; the canvas argument is ignored in 9.40.0 | upgrade | The camera declarations at 9.40.0 ✅[^dts]; `scene-graph/cameras-and-inputs.md` |

### Materials, lights and shadows

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| BJ-15 | Reflective PBR materials | Give the scene an environment texture, preferably a prefiltered `.env` or `.dds` cube | always | The PBR introduction ✅[^pbr]; `rendering/materials-standard-pbr-node.md` |
| BJ-16 | Texture colour space | Export colour textures in sRGB and data textures (normal, roughness, metallic, occlusion) linear, and match each texture's `gammaSpace` | always | The colour-space guide ✅[^cs]; `rendering/materials-standard-pbr-node.md` |
| BJ-17 | More than four lights | Restrict each light with `includedOnlyMeshes` or `excludedMeshes` before raising `maxSimultaneousLights` | always | The light introduction ✅[^lights]; `rendering/lights-and-shadows.md` |
| BJ-18 | Creating a shadow generator | Set the filter explicitly | always | The 9.40.0 source defines the filter constants and the docs disagree with it on the default ✅[^sg-src]; the lab read `FILTER_NONE` (0) from a new generator ✅[^lab]; `rendering/lights-and-shadows.md` |
| BJ-19 | Shadow acne or gaps | Tune `bias` and `normalBias`, keep the depth range tight, and re-tune the bias when `shadowMinZ`/`shadowMaxZ` change | always | The shadows page ✅[^shadows]; `rendering/lights-and-shadows.md` |

### Loading and animation

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| BJ-20 | Loading glTF and other formats | Register the loaders once at startup and use the module-level load functions, not the deprecated `SceneLoader` class | upgrade | `SceneLoader` is deprecated in the 9.40.0 source ✅[^2]; `assets-and-animation/loading-assets-and-gltf.md` |
| BJ-21 | A loaded glTF model | Treat `meshes[0]` as the `__root__` node that converts handedness; do not add a second axis flip | always | The glTF loader page ✅[^3]; `assets-and-animation/loading-assets-and-gltf.md` |
| BJ-22 | Many copies of a loaded model | Load once into an `AssetContainer` and call `instantiateModelsToScene` | many objects | The asset container page ✅[^6]; `assets-and-animation/loading-assets-and-gltf.md` |
| BJ-23 | Additive animation | Keep one non-additive baseline per asset and give the baseline and the additive groups a weight other than -1 | always | The advanced animation page ✅[^11]; `assets-and-animation/animation-skeletons-and-morphs.md` |

### Backends

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| BJ-24 | Creating a WebGPU engine | Await `WebGPUEngine.IsSupportedAsync`; when it is true create the engine and await `initAsync()`, otherwise fall back to `new Engine(canvas, true)` | WebGPU | The WebGPU breaking-changes page ✅[^breaking]; `backends/using-the-webgpu-engine.md` |
| BJ-25 | Custom shaders on WebGPU | Write them in WGSL and set `shaderLanguage` on each material; check compute support with `getCaps().supportComputeShaders` | WebGPU | Converting GLSL to WGSL takes time and downloads a WASM library ✅[^wgsl]; `WebGPUEngine` reports `supportComputeShaders: true` ✅[^webgpu-src] and the WebGL engine `false` ✅[^thin-engine]; `backends/webgl-vs-webgpu.md` |
| BJ-26 | Snapshot rendering or non-compatibility mode | Treat both as opt-in optimizations with rules, and benchmark them | WebGPU | Snapshot rendering speeds up the JavaScript side only ✅[^sr], and non-compatibility mode needs benchmarking ✅[^ncm]; `backends/how-the-webgpu-engine-renders.md` |

### GUI, XR, physics and particles

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| BJ-27 | GUI in a headset | Put the GUI on a mesh or use the 3D GUI; keep fullscreen mode for 2D screens | XR | The 2D fullscreen GUI cannot be used for fullscreen or native VR ✅[^gui-overview]; `gui-and-xr/gui.md` |
| BJ-28 | GUI controls over the scene | Set `isPointerBlocker = true` on every control that must stop clicks reaching the scene | always | The GUI page ✅[^gui]; `gui-and-xr/gui.md` |
| BJ-29 | Entering WebXR | Start only from a user gesture in a secure context; put features the app can live without in `optionalFeatures` | XR | An immersive request without transient activation is rejected, and an optional feature never blocks session creation ✅[^w3c]; `gui-and-xr/webxr.md` |
| BJ-30 | Starting Havok | `await HavokPhysics()` and pass the instance to `HavokPlugin` | physics | The Havok README ✅[^havok-readme]; `physics-and-particles/havok-physics.md` |
| BJ-31 | Collision events | Enable a body's collision callbacks before subscribing; make triggers with `isTrigger` and listen on the plugin's trigger observable | physics | The collision events page ✅[^collisions]; `physics-and-particles/havok-physics.md` |
| BJ-32 | GPU particles | Check `GPUParticleSystem.IsSupported` before relying on GPU particles, and end a GPU system with `dispose()`, since `stop()` keeps rendering it | always | `IsSupported` tells whether GPU particles can be used, and only `dispose()` stops a GPU system completely ✅[^gpu]; `physics-and-particles/particle-systems.md` |

### Performance and memory

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| BJ-33 | Choosing an optimization | Measure first, then pick by bottleneck: freezing and culling for CPU-bound scenes, hardware scaling for GPU-bound ones | many objects | The optimization page ✅[^opt]; `performance/freezing-culling-and-the-optimizer.md` |
| BJ-34 | Many copies of one mesh | Use thin instances for many static copies that rarely change; use instances when each copy needs its own object | many objects | Thin instances have no object per copy and fit many static copies that rarely change ✅[^thin]; `performance/instances-and-thin-instances.md` |
| BJ-35 | High-poly meshes and culling | Set `cullingStrategy` explicitly; the 9.40.0 default is Bounding Sphere Only | many objects | The mesh source ✅[^am-src]; the lab read 1 (`CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY`) ✅[^lab]; `performance/freezing-culling-and-the-optimizer.md` |
| BJ-36 | Disposing a mesh that owns its material | Pass `true` as the second argument of `mesh.dispose()`; the default keeps the material | always | The `dispose` doc comment gives `disposeMaterialAndTextures = false` ✅[^am-src]; the lab saw the material kept by default and removed with `dispose(true, true)` ✅[^lab]; `performance/disposal-and-memory.md` |

## Lookup notes
- An Evidence cell names one source; the doc it points to gives the full claim, its conditions and the other sources.
- Where the docs and the 9.40.0 source disagree (the shadow filter default, the `antialias` default), the practice is to set the value explicitly rather than rely on either.

## Takeaways
- Review a Babylon.js change against BJ-1 to BJ-8 first: they decide whether the app builds, renders and cleans up at all. [rule-candidate]
- Turn on a performance switch only with a measurement before and after (BJ-33). [rule-candidate]

## Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [NPM Support](https://doc.babylonjs.com/setup/frameworkPackages/npmSupport) — Babylon.js, living. Rank 1. Backs: BJ-1. [^npm]
- [Tree-Shaking with Pure Imports](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking) — Babylon.js, living. Rank 1. Backs: BJ-2. [^treeshake]
- [Troubleshooting Pure Imports](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking/troubleshooting) — Babylon.js, living. Rank 1. Backs: BJ-3. [^troubleshooting]
- [Framework Versions](https://doc.babylonjs.com/setup/frameworkPackages/frameworkVers) — Babylon.js, living. Rank 1. Backs: BJ-1, BJ-4. [^versions]
- [Engines/abstractEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/abstractEngine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-5. [^abstract-engine]
- [scene.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/scene.pure.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-6. [^scene-src]
- [Misc/observable.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Misc/observable.pure.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-7. [^observable-src]
- [Engines/thinEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/thinEngine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-8, BJ-25. [^thin-engine]
- [Engines/engine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/engine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-8. [^engine-src]
- [transformNode.pure.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Meshes/transformNode.pure.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-9, BJ-11. [^tn]
- [Parents and Children](https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/parent_pivot/parent) — Babylon.js, living. Rank 1. Backs: BJ-10. [^d-parent]
- [abstractMesh.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Meshes/abstractMesh.pure.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-35, BJ-36. [^am-src]
- [ray.core.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Culling/ray.core.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-13. [^ray]
- [babylon.module.d.ts (babylonjs 9.40.0 npm package)](https://cdn.jsdelivr.net/npm/babylonjs@9.40.0/babylon.module.d.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-12, BJ-14. [^dts]
- [Introduction to Physically Based Rendering](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/introToPBR) — Babylon.js, living. Rank 1. Backs: BJ-15. [^pbr]
- [How to Take Control of Color Space](https://doc.babylonjs.com/preparingArtForBabylon/controllingColorSpace) — Babylon.js, living. Rank 1. Backs: BJ-16. [^cs]
- [Introduction To Lights](https://doc.babylonjs.com/features/featuresDeepDive/lights/lights_introduction) — Babylon.js, living. Rank 1. Backs: BJ-17. [^lights]
- [shadowGenerator.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Lights/Shadows/shadowGenerator.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-18. [^sg-src]
- [Shadows](https://doc.babylonjs.com/features/featuresDeepDive/lights/shadows) — Babylon.js, living. Rank 1. Backs: BJ-19. [^shadows]
- [sceneLoader.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Loading/sceneLoader.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-20. [^2]
- [glTF File Loader Plugin](https://doc.babylonjs.com/features/featuresDeepDive/importers/glTF) — Babylon.js, living. Rank 1. Backs: BJ-21. [^3]
- [Asset Containers](https://doc.babylonjs.com/features/featuresDeepDive/importers/assetContainers) — Babylon.js, living. Rank 1. Backs: BJ-22. [^6]
- [Advanced Animation Methods](https://doc.babylonjs.com/features/featuresDeepDive/animation/advanced_animations) — Babylon.js, living. Rank 1. Backs: BJ-23. [^11]
- [WebGPU Breaking Changes](https://doc.babylonjs.com/setup/support/webGPU/webGPUBreakingChanges) — Babylon.js, living. Rank 1. Backs: BJ-24. [^breaking]
- [Writing shaders for WebGPU in WGSL](https://doc.babylonjs.com/setup/support/webGPU/webGPUWGSL) — Babylon.js, living. Rank 1. Backs: BJ-25. [^wgsl]
- [Engines/webgpuEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/webgpuEngine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: BJ-25. [^webgpu-src]
- [WebGPU Snapshot Rendering](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUSnapshotRendering) — Babylon.js, living. Rank 1. Backs: BJ-26. [^sr]
- [WebGPU Non Compatibility Mode](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUNonCompatibilityMode) — Babylon.js, living. Rank 1. Backs: BJ-26. [^ncm]
- [Graphical User Interface (GUI options overview)](https://doc.babylonjs.com/features/featuresDeepDive/gui) — Babylon.js, living. Rank 1. Backs: BJ-27. [^gui-overview]
- [The Babylon GUI](https://doc.babylonjs.com/features/featuresDeepDive/gui/gui) — Babylon.js, living. Rank 1. Backs: BJ-28. [^gui]
- [WebXR Device API](https://www.w3.org/TR/webxr/) — W3C, 2026. Rank 1. Backs: BJ-29. [^w3c]
- [Havok for the Web (README of @babylonjs/havok 1.3.14)](https://unpkg.com/@babylonjs/havok@1.3.14/README.md) — Babylon.js, 2026. Rank 1. Backs: BJ-30. [^havok-readme]
- [Collision Events (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/physics/v2/collisionEvents.md) — Babylon.js, 2026. Rank 1. Backs: BJ-31. [^collisions]
- [GPU Particles](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/gpu_particles) — Babylon.js, living. Rank 1. Backs: BJ-32. [^gpu]
- [Optimizing Your Scene](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene) — Babylon.js, living. Rank 1. Backs: Summary, BJ-33. [^opt]
- [Thin Instances](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/thinInstances) — Babylon.js, living. Rank 1. Backs: BJ-34. [^thin]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. Backs: BJ-11, BJ-13, BJ-18, BJ-35, BJ-36. [^lab]

## Related
- `babylonjs/learning-path.md` — the reading order these practices assume.
- `babylonjs/index.md` — every subtopic and its deep dive.
- `performance/` — performance engineering in general (measuring, profiling).
- `webgpu/` — the WebGPU API underneath `WebGPUEngine`.
