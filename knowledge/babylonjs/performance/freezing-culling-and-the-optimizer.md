---
schema: knowledge-doc/v1
type: reference
topic: babylonjs/performance
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; documentation as published 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/performance/performance-deep-dive.md]
tags: [babylonjs, performance, freezing, performance-priority, culling, octree, occlusion-queries, lod, scene-optimizer, instrumentation, fps]
ranked-sources: true
---

# Babylon.js freezing, culling, SceneOptimizer and instrumentation reference

## Summary
**TL;DR:** Freeze and skip switches each stop a task Babylon.js otherwise repeats, at a documented price: frozen active meshes can stop a `RenderTargetTexture` updating, and `doNotSyncBoundingInfo` can break picking or collisions ✅[^opt]. Culling is decided per mesh by `cullingStrategy`, which starts as Bounding Sphere Only at 9.40.0 ✅[^am-src]; a selection octree narrows the candidates, and occlusion queries and level of detail (LOD) act on single meshes ✅[^octc-src][^occ][^lod]. `SceneOptimizer` lowers quality level by level until a rounded `engine.getFps()` reaches the target, and `getFps()` is a rolling average, not the last frame's rate ✅[^so-src][^engine-src].
**Use this when:** you look up what a freeze, skip or culling switch does and what it breaks, a default at 9.40.0, a `SceneOptimizer` preset or option, or which instrumentation counter to read.
**Not this doc:** instances, thin instances and merging → `babylonjs/performance/instances-and-thin-instances.md`; `dispose()`, caches and memory switches → `babylonjs/performance/disposal-and-memory.md`; WebGPU snapshot rendering → `babylonjs/backends/how-the-webgpu-engine-renders.md`.

## Scope
- Babylon.js 9.x: the documentation as published on 2026-12-16 and the source at tag 9.40.0. A default marked "9.40.0" was read in the source.
- "CPU-bound" and "GPU-bound" mean the frame time is limited by the CPU (central processing unit) or by the GPU (graphics processing unit).
- In its default performance mode, the scene "will keep prioritizing ease of use and backward compatibility" ✅[^opt]; every switch below trades some of that for speed.
- Covered: freeze and skip switches, `scene.performancePriority`, frustum culling strategies, selection and submesh octrees, occlusion queries, LOD, `SceneOptimizer` with its options, presets and optimizations, `EngineInstrumentation`, `SceneInstrumentation`, `engine.getFps()`.
- Behaviour observed in one headless run (`NullEngine`) on 9.40.0 rather than read in the sources is marked as such: a mesh added after `freezeActiveMeshes()`, `getFps()` before the first frame, and the default culling strategy.

## Catalog

### Freeze and skip switches
| Switch | Default | What it stops doing | Price or rule |
|---|---|---|---|
| `material.freeze()` / `unfreeze()` | — | The shader stays unchanged even when a material property changes, until `unfreeze()` ✅[^opt] | `freeze()` calls `markDirty()` and sets `checkReadyOnlyOnce = true`; `unfreeze()` calls `markDirty()` and sets it to false; `isFrozen` returns `checkReadyOnlyOnce` ✅[^mat-src] |
| `mesh.freezeWorldMatrix()` / `unfreezeWorldMatrix()` | — | Evaluating the world matrix every frame; later changes to position, rotation or scaling are ignored ✅[^opt] | `unfreezeWorldMatrix()` makes them apply again ✅[^opt] |
| `scene.freezeActiveMeshes(skipEvaluateActiveMeshes = false, onSuccess?, onError?, freezeMeshes = true, keepFrustumCulling = false)`, the 9.40.0 signature ✅[^scene-src] | — | Re-evaluating the active-mesh list, for a CPU-bound scene ✅[^opt] | A `RenderTargetTexture` used by mesh materials can stop updating; push it into `camera.customRenderTargets` ✅[^opt] |
| `scene.unfreezeActiveMeshes()` | — | — | Restarts the active-mesh evaluation on every frame ✅[^scene-src] |
| `mesh.alwaysSelectAsActiveMesh` | `false` ✅[^am-src] | Frustum clipping for this mesh: it is rendered in any case ✅[^am-src] | Forces a mesh into the active meshes before the list is frozen ✅[^opt] |
| `mesh.doNotSyncBoundingInfo` | `false` ✅[^am-src] | Keeping the bounding info in sync ✅[^am-src] | "this could be a problem if you want to use picking or collisions" ✅[^opt] |
| `scene.skipPointerMovePicking` | `false` in `BackwardCompatible` ✅[^scene-src] | The picking phase on pointer move ✅[^scene-src] | No mesh gets a pointer-move event, and `scene.meshUnderPointer` is not updated even with `constantlyUpdateMeshUnderPointer` ✅[^opt] |
| `scene.blockMaterialDirtyMechanism` | — | Every call to `markAllMaterialsAsDirty`; setting it back to false runs a complete update with `MATERIAL_AllDirtyFlag` ✅[^scene-src] | Restore it to false when the batch of changes is done ✅[^opt] |
| `scene.autoClear`, `scene.autoClearDepthAndStencil` | `true`, `true` ✅[^scene-src] | Clearing the colour buffer; clearing depth and stencil | Only when the viewport is always 100% filled with opaque geometry, for example inside a skybox ✅[^opt] |

### `scene.performancePriority`
`BackwardCompatible` is the default, and the modes exist since Babylon.js 5.22 ✅[^opt]. Scene flags as the 9.40.0 setter writes them ✅[^scene-src]; new meshes as the 9.40.0 mesh constructor reads the priority ✅[^am-src]; materials as documented ✅[^opt].

| Mode | `skipFrustumClipping` | `maintainStateBetweenFrames` | `skipPointerMovePicking` | `autoClear` | New meshes | Materials |
|---|---|---|---|---|---|---|
| `BackwardCompatible` | false | false | false | true | unchanged | unchanged |
| `Intermediate` | false | false | true | false | `alwaysSelectAsActiveMesh = true`, `isPickable = false` | frozen when ready; a change needs `material.markDirty(true)` |
| `Aggressive` | true | true | true | false | as `Intermediate`, plus `doNotSyncBoundingInfo = true` | as `Intermediate` |

### Frustum culling strategies (`mesh.cullingStrategy`, constants on `AbstractMesh`)
The value can change at any time and is used at the next render mesh selection; at 9.40.0 it starts as `CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY` ✅[^am-src]. In a headless run on 9.40.0, a new box's `cullingStrategy` read `1`, the value of `CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY` ✅[^lab].

| Constant | Test order ✅[^opt] | Accuracy ✅[^opt] | Gain ✅[^opt] |
|---|---|---|---|
| `CULLINGSTRATEGY_STANDARD` | Is the bounding sphere outside the frustum? If not, are the bounding box vertices outside? | The most accurate | — |
| `CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY` (default) | Is the bounding sphere outside the frustum? | Lower: some invisible objects are still selected | Good; not for high-poly meshes, suited to numerous low-poly meshes in a CPU-bound scene |
| `CULLINGSTRATEGY_OPTIMISTIC_INCLUSION` | Is the bounding sphere's center in the frustum? If not, the Standard test | As Standard | Small |
| `CULLINGSTRATEGY_OPTIMISTIC_INCLUSION_THEN_BSPHERE_ONLY` | Is the bounding sphere's center in the frustum? If not, the Bounding Sphere Only test | As Bounding Sphere Only | Small |

### Octrees
| API | Default | Effect |
|---|---|---|
| `scene.createOrUpdateSelectionOctree(capacity, maxDepth)` | `64`, `2` ✅[^oct][^octc-src] | `capacity` is the maximum number of meshes per leaf; `maxDepth` takes precedence over it ✅[^oct]. The first call creates the octree; each later call refits it to the scene's world extents over `scene.meshes` ✅[^octc-src] |
| Active-mesh candidates | — | From the octree's `select` over the frustum planes when the octree exists, otherwise from the scene's default list ✅[^octc-src] |
| Meshes imported after creation | — | Added to the octree through `onMeshImportedObservable` ✅[^octc-src] |
| `octree.dynamicContent.push(mesh)` | — | The octree then always selects that mesh, which keeps a moving mesh while keeping the octree ✅[^oct] |
| `mesh.useOctreeForRenderingSelection` | — | The mesh's submesh octree is used for rendering selection only when this is true ✅[^octc-src] |

### Occlusion queries
| Member at 9.40.0 | Default ✅[^query-src] | Values |
|---|---|---|
| `mesh.occlusionType` | `OCCLUSION_TYPE_NONE` | `OCCLUSION_TYPE_NONE = 0`, `OCCLUSION_TYPE_OPTIMISTIC = 1`, `OCCLUSION_TYPE_STRICT = 2` ✅[^am-src] |
| `mesh.occlusionRetryCount` | `-1` | Frames to wait before a pending query is interrupted |
| `mesh.occlusionQueryAlgorithmType` | `OCCLUSION_ALGORITHM_TYPE_CONSERVATIVE` | `OCCLUSION_ALGORITHM_TYPE_ACCURATE = 0`, `OCCLUSION_ALGORITHM_TYPE_CONSERVATIVE = 1` ✅[^am-src] |

| Query state at 9.40.0 ✅[^query-src] | `OCCLUSION_TYPE_OPTIMISTIC` | `OCCLUSION_TYPE_STRICT` |
|---|---|---|
| Pending, retry limit not exceeded | reported not occluded | last `isOccluded` value |
| Pending, `occlusionRetryCount` not -1 and exceeded | `isOccluded = false` | last `isOccluded` value kept |
| Result available | `isOccluded = !isOcclusionQueryVisible(query)`, which is `getQueryResult(query) > 0` | same |

| Requirement ✅[^occ] | Detail |
|---|---|
| Draw order | Meshes using occlusion queries must be rendered after their potential occluders, for example with a higher `renderingGroupId` |
| Depth buffer | Call `scene.setRenderingAutoClearDepthStencil()` with the appropriate parameters, as you probably won't want to clear the depth buffer between rendering groups |
| ES6 (ECMAScript 2015) packages | Import `@babylonjs/core/Engines/Extensions/engine.query` and `@babylonjs/core/Rendering/boundingBoxRenderer` |
| Timing | The engine draws a light, transparent bounding box for the mesh inside a query; results are asynchronous, so the mesh is drawn based on the previous frame's result |

### Level of detail (LOD)
| API ✅[^lod] | Meaning | Example from the docs |
|---|---|---|
| `mesh.addLODLevel(distance, levelMesh)` | By default, beyond `distance` from the camera this level is used | A 128-segment torus knot with levels of 32, 24 and 16 segments at 15, 30 and 45 |
| `mesh.addLODLevel(distance, null)` | The mesh is not rendered beyond `distance` | `null` at 55 |
| `mesh.useLODScreenCoverage = true` | Cutoffs become screen coverage: the 0-to-1 ratio of the mesh's screen area to the whole screen; values must be between 0 and 1, and a bigger value means a more detailed level | 0.7, 0.1 and 0.01, from the most to the least detailed level |

### `SceneOptimizer`: constructors and members
| API | Defaults or rule |
|---|---|
| `new SceneOptimizer(scene, options?, autoGeneratePriorities = true, improvementMode = false)` | With `autoGeneratePriorities` true, the constructor overwrites each optimization's priority with its position in the list: 0, 1, 2 … ✅[^so-src] |
| `new SceneOptimizerOptions(targetFrameRate = 60, trackerDuration = 2000)` | `trackerDuration` is in milliseconds ✅[^so-src]; `new SceneOptimizerOptions(50, 500)` targets 50 frames per second (FPS) and checks every 500 ms ✅[^so-doc] |
| `options.addCustomOptimization(onApply, onGetDescription, priority = 0)` | ✅[^so-src] `onApply` must return true when all its optimizations were applied; `onGetDescription` must return a string ✅[^so-doc] |
| `SceneOptimizer.OptimizeAsync(scene, options?, onSuccess?, onFailure?)` | Uses `ModerateDegradationAllowed()` when no options are given, builds the optimizer with `autoGeneratePriorities` false, and starts it ✅[^so-src] |
| `onSuccessObservable`, `onNewOptimizationAppliedObservable`, `onFailureObservable`; `start()`, `stop()`, `reset()`, `dispose()` | `reset()` returns to priority level 0 ✅[^so-doc] |
| Improvement mode (4th constructor argument) | Runs all optimizations while the FPS stays above the target; optimizations reverse their effect, for example `ShadowsOptimization` turns shadows on ✅[^so-doc] |

### `SceneOptimizer`: one check
`start()` waits for the scene to be ready, then `trackerDuration` milliseconds, then checks; after each check that does not stop, it waits `trackerDuration` again ✅[^so-src].

| Condition at the check ✅[^so-src] | Result |
|---|---|
| `Math.round(engine.getFps())` ≥ target (improvement mode: ≤ target) | `onSuccessObservable`, stop |
| No optimization has `priority` equal to the current level | `onFailureObservable`, stop |
| Every optimization of the current level returned true from `apply` | Move to the next level |
| Otherwise | Stay on the current level |

### `SceneOptimizer`: presets
Each preset takes an optional `targetFrameRate` ✅[^so-src].

| Priority ✅[^so-src] | `LowDegradationAllowed` | `ModerateDegradationAllowed` | `HighDegradationAllowed` |
|---|---|---|---|
| 0 | `MergeMeshesOptimization`, `ShadowsOptimization`, `LensFlaresOptimization` | same | same |
| 1 | `PostProcessesOptimization`, `ParticlesOptimization` | same | same |
| 2 | `TextureOptimization`, maximum size 1024 | maximum size 512 | maximum size 256 |
| 3 | — | `RenderTargetsOptimization` | `RenderTargetsOptimization` |
| 4 | — | `HardwareScalingOptimization`, maximum scale 2 | maximum scale 4 |

### `SceneOptimizer`: optimizations
| Class | Code defaults at 9.40.0 | Effect |
|---|---|---|
| `MergeMeshesOptimization(priority)` | — | Merges meshes with the same material ✅[^so-doc]; skips a mesh that is not a `Mesh`, that is disposed, invisible or disabled, that has instances, a skeleton or LOD levels, or that has no vertices ✅[^so-src] |
| `TextureOptimization(priority, maximumSize, step)` | `0`, `1024`, `0.5` ✅[^so-src] | Scales down render target textures above `maximumSize` ✅[^so-src] |
| `HardwareScalingOptimization(priority, maximumScale, step)` | `0`, `2`, `0.25` ✅[^so-src] | Changes the hardware scaling; "could really help if you are GPU-bound" ✅[^so-doc] |
| `ShadowsOptimization`, `PostProcessesOptimization`, `LensFlaresOptimization`, `ParticlesOptimization`, `RenderTargetsOptimization` | — | Turn their feature off; in improvement mode, shadows are turned on instead ✅[^so-doc] |
| `CustomOptimization` | — | Calls `onApply` and `onGetDescription` ✅[^so-doc] |

### Instrumentation counters
Each counter is a `PerfCounter` with properties such as `average`, `total`, `min`, `max` and `count`. `SceneInstrumentation` counters reset to 0 at the start of each frame, so the docs say they are easier to read in `onAfterRender` ✅[^opt].

| Counter ✅[^opt] | Class | Unit | Turned on with |
|---|---|---|---|
| `gpuFrameTimeCounter` | `EngineInstrumentation` | nanoseconds | `captureGPUFrameTime = true` |
| `shaderCompilationTimeCounter` | `EngineInstrumentation` | milliseconds | `captureShaderCompilationTime = true` |
| `activeMeshesEvaluationTimeCounter` | `SceneInstrumentation` | milliseconds | `captureActiveMeshesEvaluationTime = true` |
| `renderTargetsRenderTimeCounter` | `SceneInstrumentation` | milliseconds | `captureRenderTargetsRenderTime = true` |
| `drawCallsCounter` | `SceneInstrumentation` | draw calls per frame; keep it as small as possible | nothing |
| `frameTimeCounter` | `SceneInstrumentation` | milliseconds | `captureFrameTime = true` |
| `renderTimeCounter` | `SceneInstrumentation` | milliseconds | `captureRenderTime = true` |
| `interFrameTimeCounter` | `SceneInstrumentation` | milliseconds | `captureInterFrameTime = true` |
| `particlesRenderTimeCounter` | `SceneInstrumentation` | milliseconds | `captureParticlesRenderTime = true` |
| `spritesRenderTimeCounter` | `SceneInstrumentation` | milliseconds | `captureSpritesRenderTime = true` |
| `physicsTimeCounter` | `SceneInstrumentation` | milliseconds | `capturePhysicsTime = true` |
| `cameraRenderTimeCounter` | `SceneInstrumentation` | milliseconds | `captureCameraRenderTime = true` |

### `engine.getFps()` at 9.40.0
| Step | Source |
|---|---|
| `getFps()` returns the stored `_fps` field | ✅[^ae-src] |
| `Engine.beginFrame()` sets `_fps` from the `PerformanceMonitor`'s `averageFPS` | ✅[^engine-src] |
| `averageFPS` is 1000 divided by the rolling average frame time; the sliding window is 30 frames by default | ✅[^pm-src] |
| Before the first frame, a headless run on 9.40.0 (`NullEngine`) read `getFps()` as `60` | ✅[^lab] |

## Lookup notes
- **Find the bottleneck first.** The docs pair freezing the active meshes with a CPU-bound scene, and `HardwareScalingOptimization` with a GPU-bound one ✅[^opt][^so-doc]. In `Intermediate` mode, the docs say to turn `alwaysSelectAsActiveMesh` off if the scene is GPU-bound ✅[^opt].
- **A mesh added after `freezeActiveMeshes()` is not drawn until you unfreeze.** In a headless run on 9.40.0, box `b` created after the freeze was not in the active meshes after a render (only `a` was); setting `b.alwaysSelectAsActiveMesh = true` and rendering again did not add it; after `scene.unfreezeActiveMeshes()` and a render, both `a` and `b` were active ✅[^lab]. `alwaysSelectAsActiveMesh` helps only when set before the list is frozen ✅[^opt].
- **Use `TransformNode` for containers.** Every mesh goes through the frustum evaluation, which is expensive, so the docs say not to use empty meshes as containers ✅[^opt].
- **The "default" in the `CULLINGSTRATEGY_STANDARD` comment is stale.** The 9.40.0 doc comment on `CULLINGSTRATEGY_STANDARD` still calls it the "Default culling strategy" ✅[^am-src], but the field starts as Bounding Sphere Only, and the docs agree ✅[^opt]. That test lets some invisible meshes through, and false positives sent to the GPU "have a real rendering cost" ✅[^opt]. So following the docs' advice for high-poly meshes means setting another strategy on them explicitly, such as `CULLINGSTRATEGY_STANDARD`.
- **`HardwareScalingOptimization`'s `step` comment is wrong.** The 9.40.0 doc comment says "0.5 by default", but the parameter's code default is 0.25 ✅[^so-src]; the code value is the one that runs.
- **`new SceneOptimizer(scene, preset)` does not keep the preset's levels.** With `autoGeneratePriorities = true`, the default, each optimization gets its own level in list order, and each check applies only the current level ✅[^so-src]. So merge, shadows and lens flares, grouped at level 0 in the presets, become three passes, each followed by a `trackerDuration` wait. `OptimizeAsync` keeps the levels because it passes false; with the constructor, pass false as the third argument.
- **`getFps()` is an average.** It is the rolling average over up to 30 frames, sampled from one frame start to the next ✅[^engine-src][^pm-src], and `SceneOptimizer` decides on this same value ✅[^so-src]. When a single slow frame matters, read the per-frame `SceneInstrumentation` counters.
- **`gpuFrameTimeCounter`** is in nanoseconds and needs the `EXT_DISJOINT_TIMER_QUERY` extension; browsers disabled it after Spectre and Meltdown, and only some, such as Chrome and Edge, added it back ✅[^opt].
- **`Intermediate` and `Aggressive` change behaviour, not only speed.** In `Intermediate`, new meshes are not pickable, so picking and action managers stop working. In `Aggressive`, a mesh that becomes invisible or transparent "will not be visible until" `maintainStateBetweenFrames` is false again. Both modes are not backward compatible and may gain more performance-first features later ✅[^opt]. `Material` has a protected `_checkScenePerformancePriority()` that sets `checkReadyOnlyOnce = true` when the priority is not `BackwardCompatible` and resets it when the priority changes; `material.pure.ts` does not call it itself ✅[^mat-src].
- **A frozen material is not untouchable.** At 9.40.0 the scene can still rebind a frozen material at least once per camera render. When several meshes with different morph target influences share it, the others "may reuse stale influences and render with the wrong values". Keep it unfrozen, clone it per mesh and freeze each clone, or `unfreeze()` before changing influences and `freeze()` after ✅[^mat-src].
- **Occlusion queries delay appearance.** The page warns that an object "may take several frames to appear while waiting for the query result"; setting `isOccluded = true` on an object that starts behind an opaque object keeps it hidden until the first result ✅[^occ]. At 9.40.0 that wait applies to non-optimistic meshes only: an `OCCLUSION_TYPE_OPTIMISTIC` mesh is reported not occluded while its query is pending ✅[^query-src]. Leaving `occlusionRetryCount` unset, as the page suggests for an object that can wait, means a pending query is never interrupted, since the default is -1 ✅[^occ][^query-src]. Do not compare the raw `getQueryResult(query)` with a fixed positive number, because its size depends on the backend; use `isOcclusionQueryVisible` ✅[^occ].
- **Octrees are not free.** They can be counterproductive when the scene has too few meshes, and they cannot follow a mesh's movement ✅[^oct]. Meshes imported later are still added (Catalog, Octrees); only moving meshes need `dynamicContent`.
- **The Performance Profiler** (Inspector, Statistics tab) normalizes data to the displayed range, so the lowest value sits at the bottom and the highest at the top. On mobile, the real-time popout does not work as intended: record headless, export to CSV (comma-separated values) and view it on a PC. Headless mode also has a lower performance impact ✅[^prof].
- **Draw calls hide on a fast PC.** The guided-learning game first made about 8,000 draw calls, mostly from shadow casting on all meshes; it was not noticeable on a local PC but severely hurt mobile and web. The page checks draw calls with spector.js ✅[^game].

## Takeaways
- Measure first, then pick a switch by bottleneck: freezing and culling for CPU-bound scenes, hardware scaling for GPU-bound ones. [rule-candidate]
- Restore `blockMaterialDirtyMechanism` to false after every batch of material changes. [rule-candidate]
- Set `cullingStrategy` to `CULLINGSTRATEGY_STANDARD` explicitly on high-poly meshes; the default is Bounding Sphere Only. [rule-candidate]
- Use `SceneOptimizer.OptimizeAsync`, or pass `autoGeneratePriorities = false`, to keep a preset's levels.
- Read `SceneInstrumentation` counters in `onAfterRender`, and do not treat `getFps()` as the last frame's rate.
- Check picking, action managers and pointer events after switching `performancePriority` away from `BackwardCompatible`. [rule-candidate]

## Verification status
- Verified: 97 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Optimizing Your Scene](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene) — Babylon.js documentation, living. Rank 1. Backs: freezing, skip switches, culling strategies, performance priority, instrumentation. [^opt]
- [The Scene Optimizer](https://doc.babylonjs.com/features/featuresDeepDive/scene/sceneOptimizer) — Babylon.js documentation, living. Rank 1. Backs: SceneOptimizer members, custom optimizations, improvement mode, optimization effects. [^so-doc]
- [Optimizing With Octrees](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimizeOctrees) — Babylon.js documentation, living. Rank 1. Backs: selection octree, defaults, dynamic content. [^oct]
- [Occlusion Queries](https://doc.babylonjs.com/features/featuresDeepDive/occlusionQueries) — Babylon.js documentation, living. Rank 1. Backs: occlusion requirements, timing, raw results. [^occ]
- [Levels of Detail (LOD)](https://doc.babylonjs.com/features/featuresDeepDive/mesh/LOD) — Babylon.js documentation, living. Rank 1. Backs: LOD by distance and screen coverage. [^lod]
- [Performance (guided learning: create a game)](https://doc.babylonjs.com/guidedLearning/createAGame/performance) — Babylon.js documentation, living. Rank 1. Backs: draw calls on PC against mobile. [^game]
- [The Performance Profiler](https://doc.babylonjs.com/legacy/inspector/performanceProfiler/) — Babylon.js documentation, living. Rank 1. Backs: profiler behaviour. [^prof]
- [sceneOptimizer.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Misc/sceneOptimizer.ts) — Babylon.js, 2026. Rank 1. Backs: optimizer loop, presets, defaults, merge rules. [^so-src]
- [abstractMesh.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Meshes/abstractMesh.pure.ts) — Babylon.js, 2026. Rank 1. Backs: culling and occlusion constants, mesh defaults, mesh constructor priority. [^am-src]
- [scene.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/scene.pure.ts) — Babylon.js, 2026. Rank 1. Backs: freezeActiveMeshes, performancePriority setter, dirty and clear switches. [^scene-src]
- [material.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Materials/material.pure.ts) — Babylon.js, 2026. Rank 1. Backs: material freeze, frozen-material rebinds, priority check. [^mat-src]
- [octreeSceneComponent.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Culling/Octrees/octreeSceneComponent.pure.ts) — Babylon.js, 2026. Rank 1. Backs: octree creation, candidate selection, imported meshes. [^octc-src]
- [abstractEngine.query.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Engines/AbstractEngine/abstractEngine.query.pure.ts) — Babylon.js, 2026. Rank 1. Backs: occlusion defaults and pending logic. [^query-src]
- [engine.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Engines/engine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: where getFps is sampled. [^engine-src]
- [abstractEngine.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Engines/abstractEngine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: getFps returns the stored field. [^ae-src]
- [performanceMonitor.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Misc/performanceMonitor.ts) — Babylon.js, 2026. Rank 1. Backs: averageFPS and the 30-frame window. [^pm-src]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/performance/performance-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/performance/instances-and-thin-instances.md` — fewer draw calls through copies and merging.
- `babylonjs/performance/disposal-and-memory.md` — disposal, caches and memory switches.
- `babylonjs/performance/performance-deep-dive.md` — the full investigation.
- `babylonjs/backends/how-the-webgpu-engine-renders.md` — WebGPU snapshot rendering, not covered here.
- `performance/measurement/benchmarking-methodology.md` — how to measure before and after a change.
- `performance/measurement/profiling-and-flame-graphs.md` — finding where CPU time goes.
- `performance/optimization/optimization-playbook.md` — choosing an optimization by bottleneck.
- `performance/runtime-and-client-performance.md` — browser runtime measurement.
