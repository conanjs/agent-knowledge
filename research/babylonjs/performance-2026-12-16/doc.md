---
schema: deep-dive/v1
topic: babylonjs/performance
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; documentation as published 2026-12-16)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into: []
tags: [babylonjs, performance, scene-optimizer, freezing, instances, thin-instances, culling, octree, occlusion-queries, lod, dispose, memory, instrumentation]
ranked-sources: true
---

# Babylon.js scene performance: freezing, instancing, culling, disposal and measurement

## Summary
**TL;DR:** By default, Babylon.js redoes a lot of work on every frame: it re-checks which meshes are visible, recomputes world matrices and keeps materials up to date. Most optimizations do one of four things:
- tell it that something will not change (freezing);
- draw many copies in one call (instances, thin instances, merged meshes);
- skip what is not visible (culling strategies, octrees, occlusion queries, level of detail);
- lower quality until a target frame rate is reached (`SceneOptimizer`).

Memory goes down through `dispose()` and through dropping caches the app does not need. Each switch has a documented price, usually picking, bounding info or automatic updates.

**Use this when:** a Babylon.js 9.x scene is CPU-bound, GPU-bound or uses too much memory, and you need to know what each optimization switch does, what it breaks, and how to measure the result.

**Depth:**
- covered: the "Optimizing Your Scene" page end to end; `SceneOptimizer`, its options, presets and loop, read in the 9.40.0 source; freezing and the dirty-mechanism switches; `performancePriority`; instances vs thin instances vs `Mesh.MergeMeshes`; the four frustum culling strategies, selection and submesh octrees, occlusion queries and level of detail (LOD); `dispose()` for meshes, materials and the scene; memory-footprint switches; `EngineInstrumentation`, `SceneInstrumentation`, the Performance Profiler and `engine.getFps()`;
- not covered: what `engine.dispose()` and `texture.dispose()` free, and the Inspector's Statistics counters one by one.

## 1. Mental model

**The problem.** Culling is the CPU-side step that decides whether a mesh is passed to the GPU at all, based on whether it intersects the camera frustum. Every mesh goes through that frustum evaluation, which is expensive, so the docs say to use `TransformNode` rather than empty meshes for containers ✅[^opt]. Draw calls are the other cost: the guideline for `drawCallsCounter` is to keep it as small as possible ✅[^opt].

**The thesis.** Babylon.js defaults favour ease of use. In its default performance mode the scene "will keep prioritizing ease of use and backward compatibility" ✅[^opt]. Every optimization below trades some of that ease back for speed or memory, and each section names what stops working.

**Analogy.** A stage manager who re-checks every prop and every light before each scene, even the ones bolted to the floor. The optimizations map onto that stage:
- freezing is a "fixed, do not check" label;
- instancing is one carpenter building a hundred identical chairs in one pass;
- culling is not lighting the part of the stage the audience cannot see;
- `SceneOptimizer` is cutting effects one by one until the show runs on time.

**First find the bottleneck.** The docs pair optimizations with the side they relieve: freezing the active meshes is for a scene that is CPU-bound, and `HardwareScalingOptimization` "could really help if you are GPU-bound" ✅[^opt][^so-doc]. How to measure before changing anything: `## 3.7` here, and the general method in `performance/measurement/benchmarking-methodology.md`.

**Scope.** Babylon.js 9.x, with the source read at tag 9.40.0. Out of scope (other docs of this topic): engine, scene and render-loop basics; materials, lights and shadows (except freezing); assets, animation, physics, GUI and WebXR; WebGPU-only techniques such as snapshot rendering.

## 2. Concept architecture

The docs name four ways to save memory or reduce draw calls: clones, instances, thin instances and the solid particle system ✅[^copies]. With merged meshes, that gives the families below. This section lists the parts and how they relate; how they work is in `## 3`.

| Family | Parts | Relation |
|---|---|---|
| Freezing and dirty switches | `material.freeze()`, `mesh.freezeWorldMatrix()`, `scene.freezeActiveMeshes()`, `mesh.alwaysSelectAsActiveMesh`, `mesh.doNotSyncBoundingInfo`, `scene.skipPointerMovePicking`, `scene.blockMaterialDirtyMechanism`, `scene.autoClear` / `autoClearDepthAndStencil` | Each removes one per-frame or per-change task. `scene.performancePriority` (`ScenePerformancePriority.BackwardCompatible`, `Intermediate`, `Aggressive`) sets several of them at once |
| Copies | clone, `InstancedMesh`, thin instance (a matrix in a buffer of the source mesh), the mesh `Mesh.MergeMeshes` returns | Fewer objects and draw calls, less per-copy control |
| Culling | `mesh.cullingStrategy` (four `AbstractMesh.CULLINGSTRATEGY_*` values), selection octree (`Octree`), submesh octree, occlusion queries (`mesh.occlusionType`), LOD levels (`addLODLevel`) | The strategy and the octree decide which meshes are candidates; occlusion queries and LOD act on single meshes |
| Quality degradation | `SceneOptimizer` runs a `SceneOptimizerOptions`, which holds a list of `SceneOptimization` objects, each with a `priority` | The presets `LowDegradationAllowed`, `ModerateDegradationAllowed` and `HighDegradationAllowed` are ready-made options |
| Memory | `dispose()` on meshes, materials and the scene; CPU-side caches (vertex data, texture source buffers); context-loss tracking; the IndexedDB offline cache | Disposal frees objects; the cache switches free copies the app does not need |
| Measuring | `EngineInstrumentation`, `SceneInstrumentation` (each counter a `PerfCounter`), the Inspector's Statistics tab with the Performance Profiler, `engine.getFps()` | Counters per frame; the profiler charts them over time |

Each instance has the same material as its root mesh. Instances can vary in `position`, `rotation`, `rotationQuaternion`, `setPivotMatrix` and `scaling` ✅[^inst].

## 3. How it works

### 3.1 Active meshes and freezing

**`scene.freezeActiveMeshes()`.** When the scene has no frame graph, it waits for the scene to be ready (`executeWhenReady`). With no active camera, it calls `onError("No active camera found")`. Otherwise it evaluates the active meshes once and freezes each active mesh when `freezeMeshes` is true; the scene then keeps that list between frames. With a frame graph, it runs the graph once and freezes the active meshes of each object-renderer task instead. `unfreezeActiveMeshes()` restarts the evaluation on every frame ✅[^scene-src].

**`material.freeze()`.** It calls `markDirty()` and sets `checkReadyOnlyOnce` to true. `unfreeze()` calls `markDirty()` and sets it back to false, and `isFrozen` simply returns `checkReadyOnlyOnce` ✅[^mat-src].

**The dirty mechanism.** `scene.blockMaterialDirtyMechanism = true` blocks every call to `markAllMaterialsAsDirty`. Setting it back to false triggers a complete update with `MATERIAL_AllDirtyFlag` ✅[^scene-src].

### 3.2 Performance priority

Setting `scene.performancePriority` changes four scene flags at once. `BackwardCompatible` sets `skipFrustumClipping` false, `maintainStateBetweenFrames` false, `skipPointerMovePicking` false and `autoClear` true. `Intermediate` sets them to false, false, true and false. `Aggressive` sets them to true, true, true and false ✅[^scene-src].

Meshes created afterwards read the priority in their constructor. `Aggressive` sets `doNotSyncBoundingInfo = true` and falls through to `Intermediate`, which sets `alwaysSelectAsActiveMesh = true` and `isPickable = false` ✅[^am-src].

`Material` has a protected `_checkScenePerformancePriority()` that sets `checkReadyOnlyOnce = true`, the frozen state of `## 3.1`, when the priority is not `BackwardCompatible`, and resets it once the priority changes; `material.pure.ts` does not call it itself ✅[^mat-src].

### 3.3 Instances and thin instances

**Regular instances.** Each one is its own `InstancedMesh` object, so with 10,000 instances the engine must loop over all of them, for example for visibility checks. Thin instances create no objects. In exchange, either all of them are drawn (when the mesh is deemed visible) or none are, and adding or removing one costs more than with `InstancedMesh` ✅[^thin].

**Thin instances.** `sphere.thinInstanceAdd(matrix)` takes one matrix or an array of them. The source mesh is then not rendered unless you call `thinInstanceAddSelf()`, and the methods return an index for later updates. Each call recomputes the mesh's bounding info to enclose all thin instances, unless `doNotSyncBoundingInfo` is true. `thinInstanceRefreshBoundingInfo` refreshes it explicitly. For custom values per thin instance, use `thinInstanceRegisterAttribute(name, stride)`, then `thinInstanceSetAttributeAt(name, index, values)` ✅[^thin].

**Per-instance values.** One way to give regular instances their own values is `mesh.registerInstancedBuffer(name, stride)`. You set `instancedBuffers.<name>` on the root and on each instance, and the system updates the vertex buffer ✅[^inst].

### 3.4 Culling

**Frustum strategies.** Each strategy is a fixed sequence of tests. Standard asks "is the bounding sphere outside the frustum?", then "are the bounding box vertices outside?". Bounding Sphere Only asks the first question only. The two Optimistic Inclusion variants first ask whether the bounding sphere's center is in the frustum; if not, they fall back to Standard or to Bounding Sphere Only ✅[^opt].

**Selection octree.** `scene.createOrUpdateSelectionOctree()` creates the octree once; each later call refits it to the scene's world extents over `scene.meshes`. Meshes imported later are added to it through `onMeshImportedObservable`. When the octree exists, the active-mesh candidates come from its `select` over the frustum planes, and otherwise from the scene's default list. A submesh octree is used for rendering selection only when `mesh.useOctreeForRenderingSelection` is true ✅[^octc-src].

**Occlusion queries, as documented.** The engine draws a light bounding box for the mesh inside a query. Results are asynchronous, so the mesh is drawn based on the previous frame's result ✅[^occ].

**Occlusion queries in the 9.40.0 code.** While a query is pending, the check returns "not occluded" for an `OCCLUSION_TYPE_OPTIMISTIC` mesh, and the last `isOccluded` value for any other type. The wait is interrupted only when `occlusionRetryCount` is not -1 and the frame counter exceeds it. Then `OPTIMISTIC` sets `isOccluded` to false, and `STRICT` keeps the last value. When the result arrives, `isOccluded` becomes the negation of `isOcclusionQueryVisible`, which is `getQueryResult(query) > 0` ✅[^query-src].

**Level of detail (LOD).** By default a mesh picks a different mesh by its distance from the viewer. It can instead use screen coverage: the 0-to-1 ratio of the mesh's screen area to the whole screen. `addLODLevel(distance, mesh)` uses that level beyond the distance, and a `null` level stops rendering the mesh beyond it ✅[^lod].

### 3.5 The SceneOptimizer loop

**The loop.** `start()` waits for the scene to be ready, then for `trackerDuration` milliseconds. Each check then rounds `engine.getFps()`. If that value is at least the target (in improvement mode: at most the target), it reports success and stops. Otherwise it applies every optimization whose `priority` equals the current level. If none matched, it fires `onFailureObservable` and stops. If all of them report done, it moves to the next level. It checks again after `trackerDuration` ✅[^so-src].

**Priorities.** With `autoGeneratePriorities` true, the constructor's default, the constructor overwrites each optimization's priority with its position in the list: 0, 1, 2 and so on. `OptimizeAsync` builds its optimizer with `autoGeneratePriorities` false and starts it ✅[^so-src].

**`MergeMeshesOptimization`.** It skips a mesh that is not a `Mesh`; that is disposed, invisible or disabled; that has instances, a skeleton or LOD levels; or that has no vertices ✅[^so-src].

### 3.6 Disposal

**`AbstractMesh.dispose()`** frees the scene's active-mesh and rendering-group lists. It disposes the action manager when no other mesh uses it and `disposeWhenUnowned` is set. It releases the submeshes; the effect release waits for the next frame, unless the scene itself is being disposed. It deletes any occlusion query, wipes the engine caches and removes the mesh from the scene. With `disposeMaterialAndTextures` true, it calls `material.dispose(false, true)`, or `dispose(false, true, true)` for a `MultiMaterial`. Unless `doNotRecurse` is set, it disposes the particle systems whose emitter is this mesh ✅[^am-src].

**`Mesh.dispose()`** releases the geometry for this mesh. It clears its before-draw, before-bind, before-render, after-render and between-pass observables, and disposes instance-specific and thin-instance-specific data ✅[^mesh-src].

**`Material.dispose()`** stops the material's animations and removes it from the scene. Unless `notBoundToMesh` is true, it also releases its resources from the meshes that use it, through `meshMap` when it exists ✅[^mat-src].

**`scene.dispose()`** returns early when the scene is already disposed. Otherwise it disposes, in this order: the default material, the multi-materials and the materials; the meshes and transform nodes, with `dispose(true)` (no recursion); cameras, particle systems, post-processes and textures. Finally it removes the scene from `engine.scenes` ✅[^scene-src].

### 3.7 Measuring

**`engine.getFps()`.** At 9.40.0 it returns the stored `_fps` field, which starts at 60 ✅[^ae-src]. In `Engine`, `beginFrame()` sets that field from the `PerformanceMonitor`'s `averageFPS` ✅[^engine-src]. `averageFPS` is 1000 divided by the rolling average frame time, and the monitor's sliding window is 30 frames by default ✅[^pm-src].

**Instrumentation counters.** `SceneInstrumentation` counters all reset to 0 at the start of each frame, so the docs say it is easier to read them in `onAfterRender`. The docs note, in the `EngineInstrumentation` section, that each counter is a `PerfCounter` with properties such as `average`, `total`, `min`, `max` and `count` ✅[^opt].

## 4. Worked examples

### 4.1 Draw calls in the guided-learning game

The Babylon.js guided-learning game first made about 8,000 draw calls. The biggest gain was removing shadow casting from all meshes. The author notes that the count was not noticeable on a local PC but severely hurt mobile and web. Later changes cut the draw calls from a little over 1,000 to about 460; the page recommends spector.js for checking draw calls. They used a colour-palette texture with UV mapping instead of one material per colour (which had split the character into several meshes), joined meshes in Blender, and limited the glow layer to the lantern meshes with `addIncludedOnlyMesh` ✅[^game].

### 4.2 Four levels of detail for a torus knot

```js
knot00.addLODLevel(15, knot01);   // 32 radial segments beyond 15 units
knot00.addLODLevel(30, knot02);   // 24 beyond 30
knot00.addLODLevel(45, knot03);   // 16 beyond 45
knot00.addLODLevel(55, null);     // not rendered beyond 55
```

The base knot has 128 radial segments and the three levels 32, 24 and 16. With `knot00.useLODScreenCoverage = true`, the cutoffs are screen coverages instead, for example 0.7, 0.1 and 0.01 from the most to the least detailed level ✅[^lod].

### 4.3 Three thin instances from pre-built buffers

```js
const bufferMatrices = new Float32Array(16 * 3);   // 3 matrices of 16 floats
matrix1.copyToArray(bufferMatrices, 0);
matrix2.copyToArray(bufferMatrices, 16);
matrix3.copyToArray(bufferMatrices, 32);
const bufferColors = new Float32Array(3 * 4);       // 3 RGBA colours
bufferColors.set([1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1]);
sphere.thinInstanceSetBuffer("matrix", bufferMatrices, 16, false); // updateable
sphere.thinInstanceSetBuffer("color", bufferColors, 4);            // static
```

For many thin instances, passing the buffers directly "can be much faster" than calling `thinInstanceAdd` and `thinInstanceSetAttributeAt`. You can also allocate a bigger buffer than needed and adjust `thinInstanceCount` later ✅[^thin].

### 4.4 A strict occlusion query

```js
sphere.occlusionRetryCount = 10;
sphere.occlusionType = AbstractMesh.OCCLUSION_TYPE_STRICT;
```

When the query has not returned after 10 frames, it is interrupted and the sphere keeps its last state: visible stays visible, hidden stays hidden ✅[^occ].

## 5. Reference & invariants

### 5.1 SceneOptimizer

- **Constructors.** `new SceneOptimizer(scene, options?, autoGeneratePriorities = true, improvementMode = false)`; `new SceneOptimizerOptions(targetFrameRate = 60, trackerDuration = 2000)`; `addCustomOptimization(onApply, onGetDescription, priority = 0)` ✅[^so-src].
- **Presets.** Each takes an optional `targetFrameRate`. All three start with priority 0: `MergeMeshesOptimization`, `ShadowsOptimization`, `LensFlaresOptimization`; priority 1: `PostProcessesOptimization`, `ParticlesOptimization`; priority 2: `TextureOptimization` with a maximum size of 1024 (`LowDegradationAllowed`), 512 (`ModerateDegradationAllowed`) or 256 (`HighDegradationAllowed`). Moderate and High add priority 3: `RenderTargetsOptimization`, and priority 4: `HardwareScalingOptimization` with a maximum scale of 2 (Moderate) or 4 (High) ✅[^so-src].

- **Defaults.** `TextureOptimization(priority = 0, maximumSize = 1024, step = 0.5)` scales down render target textures above `maximumSize`. `HardwareScalingOptimization(priority = 0, maximumScale = 2, step = 0.25)` ✅[^so-src].
- **Helper, members and rules.** `SceneOptimizer.OptimizeAsync(scene)` is equivalent to calling it with `SceneOptimizerOptions.ModerateDegradationAllowed()` and success and failure callbacks. `new SceneOptimizerOptions(50, 500)` targets 50 frames per second (FPS) and checks every 500 ms. The members are `onSuccessObservable`, `onNewOptimizationAppliedObservable` and `onFailureObservable`, plus `start()`, `stop()`, `reset()` (back to priority level 0) and `dispose()`. A `CustomOptimization`'s `onApply` must return true when all its optimizations were applied, and `onGetDescription` must return a string. In improvement mode, the optimizer runs all optimizations while the FPS stays above the target, and the optimizations adapt their behaviour: `ShadowsOptimization`, for example, turns shadows on instead of off ✅[^so-doc].

### 5.2 Freezing and dirty switches

- **Material and world matrix.** After `material.freeze()`, the shader remains unchanged even if a material property changes, until `material.unfreeze()`. After `mesh.freezeWorldMatrix()`, later changes to position, rotation or scaling are ignored, until `mesh.unfreezeWorldMatrix()` ✅[^opt].
- **Scene switches.** At 9.40.0, the signature is `scene.freezeActiveMeshes(skipEvaluateActiveMeshes = false, onSuccess?, onError?, freezeMeshes = true, keepFrustumCulling = false)`. `scene.autoClear` and `scene.autoClearDepthAndStencil` both default to true. When `blockfreeActiveMeshesAndRenderingGroups` is set to true, it is the user's responsibility to set it back to false ✅[^scene-src].
- **Mesh switches.** `mesh.alwaysSelectAsActiveMesh` (default false) makes the mesh render in any case, bypassing frustum clipping. `mesh.doNotSyncBoundingInfo` (default false) stops keeping the bounding info in sync ✅[^am-src].
- **Rules from the docs.** Do not forget to restore `blockMaterialDirtyMechanism` to false when the batch of changes is done. You can turn off `autoClear` and `autoClearDepthAndStencil` when the viewport is always 100% filled with opaque geometry, for example when you are always inside a skybox. When disposing many meshes in a row, you can save computation by setting `blockfreeActiveMeshesAndRenderingGroups` to true just before and back to false just after. The scene constructor options `useGeometryUniqueIdsMap`, `useMaterialMeshMap` and `useClonedMeshMap` speed up adding and removing geometry and disposing materials and meshes. Each one needs extra memory ✅[^opt].

### 5.3 Instances, thin instances and merging

- **Thin-instance rules.** `thinInstanceAdd`, `thinInstanceAddSelf` and `thinInstanceSetMatrixAt` take a `refresh` parameter, true by default. When calling them many times, pass false on all calls but the last. `thinInstanceCount` cannot exceed what the buffer holds, and 0 renders the mesh as usual. After changing a buffer passed to `thinInstanceSetBuffer`, you must call `thinInstanceBufferUpdated`. Buffers are static by default, so a buffer you plan to update must be passed with false as the 4th (static) argument. Before creating thin instances from a cloned mesh, call `clonedMesh.makeGeometryUnique()` ✅[^thin].
- **`Mesh` members at 9.40.0.** `thinInstanceEnablePicking` controls whether picking also picks thin instances. `Mesh.MergeMeshes(meshes, disposeSource = true, allow32BitsIndices?, meshSubclass?, subdivideWithSubMeshes?, multiMultiMaterials?)`: `allow32BitsIndices` must be true when the sum of the vertices exceeds 64k, and entries cannot be empty meshes. Without it, the merge returns `null` with a warning once the total reaches 65,536 vertices. `MergeMeshes` also returns `null` with a warning for instance meshes, or for meshes whose `sideOrientation` values differ ✅[^mesh-src].
- **Instances.** Since 5.0, instances with a transparent material can be sorted back to front with `Mesh.INSTANCEDMESH_SORT_TRANSPARENT = true`. The master mesh is left out of that sorting. Instances can be used with LOD, but you have to hide the root objects ✅[^inst].

### 5.4 Culling

- **Constants and defaults on `AbstractMesh`.** The culling strategies are `CULLINGSTRATEGY_STANDARD`, `CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY`, `CULLINGSTRATEGY_OPTIMISTIC_INCLUSION` and `CULLINGSTRATEGY_OPTIMISTIC_INCLUSION_THEN_BSPHERE_ONLY`. `cullingStrategy` starts as `CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY`, and a change applies at the next render mesh selection. The occlusion types are `OCCLUSION_TYPE_NONE = 0`, `OCCLUSION_TYPE_OPTIMISTIC = 1` and `OCCLUSION_TYPE_STRICT = 2`. The algorithm types are `OCCLUSION_ALGORITHM_TYPE_ACCURATE = 0` and `OCCLUSION_ALGORITHM_TYPE_CONSERVATIVE = 1` ✅[^am-src].
- **Per-mesh occlusion defaults.** `occlusionRetryCount = -1`, `occlusionType = OCCLUSION_TYPE_NONE`, `occlusionQueryAlgorithmType = OCCLUSION_ALGORITHM_TYPE_CONSERVATIVE` ✅[^query-src].
- **Selection octree.** `scene.createOrUpdateSelectionOctree(capacity, maxDepth)`: `capacity` is the maximum number of meshes per leaf (default 64), and `maxDepth` (default 2) takes precedence over it. The octree cannot follow a mesh's movement. To keep a moving mesh while keeping the octree, you can register it with `octree.dynamicContent.push(mesh)`, and the octree then always selects it; you can also call `createOrUpdateSelectionOctree()` again each time you want to update the octree ✅[^oct].
- **Occlusion rules.** Meshes using occlusion queries must be rendered after their potential occluders, for example with a higher `renderingGroupId`. Call `scene.setRenderingAutoClearDepthStencil()` so the depth buffer is not cleared between groups. With ES6 packages, import `@babylonjs/core/Engines/Extensions/engine.query` and `@babylonjs/core/Rendering/boundingBoxRenderer` ✅[^occ].
- **Screen-coverage LOD.** Values must be between 0 and 1, and a bigger value means a more detailed level ✅[^lod].

### 5.5 Disposal and memory

- **`AbstractMesh.dispose(doNotRecurse?, disposeMaterialAndTextures = false)`** recurses into children by default and does not dispose materials or textures by default ✅[^am-src].
- **`Material.dispose(_forceDisposeEffect?, forceDisposeTextures?, notBoundToMesh?)`.** The first parameter is kept only for backward compatibility, because effects are reference counted ✅[^mat-src].
- **Memory switches.** `scene.clearCachedVertexData()` frees the CPU copy of the vertex buffers. Collisions, picking, geometry editing and physics need that copy. `scene.cleanCachedTextureBuffer()` frees each texture's copy of its source, which serialization and rebuilds need. Context-loss handling "consumes a lot of memory". Turn it off with `new Engine(canvas, true, { doNotHandleContextLost: true })`, or with `engine.doNotHandleContextLost = true` after creating the engine but before creating any resources ✅[^mem].

### 5.6 Instrumentation

**Counters.** Each time counter below must be turned on with its `capture…` flag; `drawCallsCounter` needs none. `EngineInstrumentation` has `gpuFrameTimeCounter`, in nanoseconds, after `captureGPUFrameTime = true`, and `shaderCompilationTimeCounter`, in milliseconds, after `captureShaderCompilationTime = true`. `SceneInstrumentation` has `activeMeshesEvaluationTimeCounter`, `renderTargetsRenderTimeCounter`, `drawCallsCounter`, `frameTimeCounter`, `renderTimeCounter`, `interFrameTimeCounter`, `particlesRenderTimeCounter`, `spritesRenderTimeCounter`, `physicsTimeCounter` and `cameraRenderTimeCounter`. For example, `frameTimeCounter` needs `captureFrameTime = true` ✅[^opt].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Freezing

- **Freezing and skipping have side effects.** Frozen active meshes can stop a `RenderTargetTexture` used by mesh materials from updating; push it into `camera.customRenderTargets`. With `doNotSyncBoundingInfo`, "this could be a problem if you want to use picking or collisions". With `skipPointerMovePicking`, no mesh gets a pointer-move event, and `scene.meshUnderPointer` is not updated even with `constantlyUpdateMeshUnderPointer` ✅[^opt].
- **Misconception: "a frozen material is never touched again, so sharing it between meshes is always safe."** It is wrong at 9.40.0: the scene can still rebind a frozen material at least once per camera render. When several meshes with different morph target influences share it, only the mesh that triggers the rebind updates those values. The others "may reuse stale influences and render with the wrong values". Instead, keep the material unfrozen, clone it per mesh and freeze each clone, or `unfreeze()` it before changing influences and `freeze()` it again after ✅[^mat-src].

  The docs' shorter statement, that the shader stays unchanged while frozen (`## 5.2`), is about the shader, not about these per-mesh values.
- **`Intermediate` and `Aggressive` change behaviour, not only speed.** In `Intermediate`, a material change needs `material.markDirty(true)`. New meshes are not pickable, so picking and action managers stop working. The page also says to turn `alwaysSelectAsActiveMesh` off if the scene is GPU-bound. In `Aggressive`, a mesh that becomes invisible or transparent "will not be visible until" `maintainStateBetweenFrames` is set back to false. Both modes are not backward compatible, and may gain more performance-first features later ✅[^opt].

### 6.2 Culling

- **Misconception: "Standard is the default culling strategy."** The 9.40.0 doc comment on `CULLINGSTRATEGY_STANDARD` still calls it the "Default culling strategy" ✅[^am-src].
  - What holds instead: the field starts as `CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY` (`## 5.4`), and the docs agree that the default is the Bounding Sphere Only test.
  - The harm: that test lets some invisible meshes through, and false positives sent to the GPU "have a real rendering cost". The docs say these modes should not be used with high-poly meshes, and suit numerous low-poly meshes in a CPU-bound scene ✅[^opt].
  - What to do instead: since Bounding Sphere Only is the default, following that advice for high-poly meshes means setting another strategy on them explicitly, such as `CULLINGSTRATEGY_STANDARD`.
- **Octrees are not free.** They can be counterproductive when the scene has too few meshes, and the page calls them static: they ignore mesh movement ✅[^oct]. At 9.40.0, meshes imported later are still added to the octree (`## 3.4`); only moving meshes need `dynamicContent`.
- **Occlusion queries and their first frames.** The page warns that an object "may take several frames to appear while waiting for the query result". Setting `isOccluded = true` on an object that starts behind an opaque object keeps it hidden until the first result. Do not compare the raw `getQueryResult(query)` value with a fixed positive number, because its size depends on the backend; use `isOcclusionQueryVisible` ✅[^occ].
  - At 9.40.0 the warning holds for non-optimistic meshes only: an `OCCLUSION_TYPE_OPTIMISTIC` mesh is reported not occluded while its query is pending (`## 3.4`).
  - The page's advice to leave `occlusionRetryCount` unset means a pending query is never interrupted, since the default is -1 (`## 5.4`).

### 6.3 Instances, thin instances and merging

- **Misconception: "use instances for everything; they cost nothing."** The optimize page says to use instances whenever possible ✅[^opt].
  - What holds instead: each `InstancedMesh` still costs JavaScript time (`## 3.3`). Thin instances remove that cost, but they are drawn all or nothing.
  - When regular instances may be better, depending on the scene: when objects are scattered and only a few are visible in a frame, or when instances must be added and removed continuously. Thin instances fit many static instances that rarely change, such as the seats in a stadium ✅[^thin].
- **Instances cannot have their own material.** When sharing the material is a problem, the docs point to clones, which share the geometry and can take another material ✅[^opt]. Per-instance colours go through instanced buffers instead (`## 3.3`).
- **⚖️ open conflict: an instance whose world matrix has a different determinant**, for example a negative scale.
  - "Optimizing Your Scene" (Rank 1) says Babylon.js "will be forced to remove back-face culling from their material" ✅[^opt].
  - "Instances" (Rank 1) says such an instance "will be rendered separately (like a regular mesh)" ✅[^inst].

  No saved Rank 1 source settles which one describes 9.40.0.
- **Thin-instance limits.** Thin instances with mixed positive and negative determinants render incorrectly. Put them on two meshes and set each material's side orientation. Collisions use one bounding info that encloses all thin instances, not a check per instance ✅[^thin].
- **Static thin-instance buffers do not show updates.** A static buffer stays as created unless `thinInstanceAllowAutomaticStaticBufferRecreation` (default false) is true. That flag recreates the buffer on each change, at a performance cost, so it suits buffers that change infrequently. A buffer that changes often should be created dynamic ✅[^mesh-src].

### 6.4 Disposal and memory

- **Misconception: "`mesh.dispose()` also frees the mesh's material and textures."** `disposeMaterialAndTextures` is false by default, so the material and its textures are left alone unless you pass true as the second argument ✅[^am-src]. The material stays in the scene until it is disposed itself (`## 3.6`). Likewise `scene.dispose()` does not dispose the engine: it removes the scene from `engine.scenes` and calls `engine.wipeCaches(true)`, but leaves the engine alive ✅[^scene-src].
- **Engine-level caches outlive the scene.** In a 2022 forum thread about heap growth after `scene.dispose()`, Deltakosh replied that some resources, such as compiled shaders, are cached by the engine. He called `engine.dispose()` the "ultimate way" to wipe all resources ✅[^forum-heap].
- **WebGPU bind-group cache, reported on 9.29.0.** A forum bug report found that each disposed mesh or texture left one bind-group cache entry behind. Evgeni_Popov replied that the cache does not evict entries of disposed buffers or textures. For a changing label, he said to reuse its mesh, material and `DynamicTexture` and update the texture contents, rather than recreate all three. Pull request #18977, merged into master on 2026-10-11, clears the static cache when the last WebGPU engine is disposed. The thread names no release that ships it ✅[^forum-bg].
- **Two Rank 1 pages disagree on the IndexedDB default; the source settles it.**
  - "Reducing Memory Footprint" says all assets are saved in IndexedDB by default ✅[^mem].
  - "Optimizing Using Cached Resources" says that since v4.0 you also have to turn the feature on, with `engine.enableOfflineSupport = true` and `Database.IDBStorageEnabled = true`. The same page says the engine caches texture contents by default, so loading the same texture twice is instant and the resource is shared ✅[^cached].
  - At 9.40.0, `enableOfflineSupport` is declared `false` ✅[^ae-src]. So setting it to false saves memory only in an app that turned the feature on.

### 6.5 Measuring

- **Misconception: "`engine.getFps()` is the current frame rate."** It is a rolling average over up to 30 frames, sampled from one frame start to the next, and it reads 60 before any frame is measured (`## 3.7`).
  - The harm, from the code: `SceneOptimizer` decides on this same value (`## 3.5`), so its success or failure reflects the average, not the last frame.
  - What to do instead: when a single slow frame matters, read the per-frame counters of `SceneInstrumentation` (`## 5.6`).
- **Misconception: "`gpuFrameTimeCounter` is in milliseconds and always available."** It is in nanoseconds, and it needs the `EXT_DISJOINT_TIMER_QUERY` extension. Browsers disabled that extension after Spectre and Meltdown, and only some, such as Chrome and Edge, added it back ✅[^opt].
- **The Performance Profiler** (Inspector, Statistics tab) charts data over time. The data is normalized to the displayed range, so the lowest value sits at the bottom and the highest at the top. On mobile, the real-time popout does not work as intended: record headless, export to CSV and view it on a PC. Headless mode also has a lower performance impact than real-time graph mode ✅[^prof].
- **Draw calls hide on a fast PC.** In the guided-learning game, about 8,000 draw calls went unnoticed on a local PC but hurt mobile and web (`## 4.1`).

### 6.6 SceneOptimizer

- **Misconception: "`new SceneOptimizer(scene, preset)` applies the preset level by level, as the docs list it."**
  - What holds instead: with the constructor's default `autoGeneratePriorities = true`, each optimization gets its own level in list order, and each check applies only the optimizations of the current level ✅[^so-src].
  - The harm: the preset's grouping, such as merge, shadows and lens flares together at level 0, becomes one optimization per pass, and each pass waits `trackerDuration` before the next check.
  - What to do instead: `OptimizeAsync` keeps the preset's levels because it passes false; with the constructor, pass false as the third argument.
- **`HardwareScalingOptimization`'s `step`.** The 9.40.0 doc comment says "0.5 by default", but the parameter's code default is 0.25 ✅[^so-src]. The code value governs (`## 5.1`).

## References
- [Optimizing Your Scene](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene) — Babylon.js documentation, living. Rank 1. Backs: freezing, dirty switches, culling strategies, performance priority, instrumentation. [^opt]
- [The Scene Optimizer](https://doc.babylonjs.com/features/featuresDeepDive/scene/sceneOptimizer) — Babylon.js documentation, living. Rank 1. Backs: SceneOptimizer usage, OptimizeAsync, custom optimizations, improvement mode. [^so-doc]
- [Copies, Clones, and Instancing](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies) — Babylon.js documentation, living. Rank 1. Backs: the four copy techniques. [^copies]
- [Instances](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/instances) — Babylon.js documentation, living. Rank 1. Backs: what instances share, instanced buffers, sorting, LOD, determinant. [^inst]
- [Thin Instances](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/thinInstances) — Babylon.js documentation, living. Rank 1. Backs: thin-instance API, costs, buffers, limits. [^thin]
- [Reducing Memory Footprint](https://doc.babylonjs.com/features/featuresDeepDive/scene/reducingMemoryUsage) — Babylon.js documentation, living. Rank 1. Backs: memory switches. [^mem]
- [Optimizing With Octrees](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimizeOctrees) — Babylon.js documentation, living. Rank 1. Backs: selection octree, dynamic content. [^oct]
- [Occlusion Queries](https://doc.babylonjs.com/features/featuresDeepDive/occlusionQueries) — Babylon.js documentation, living. Rank 1. Backs: occlusion queries. [^occ]
- [Levels of Detail (LOD)](https://doc.babylonjs.com/features/featuresDeepDive/mesh/LOD) — Babylon.js documentation, living. Rank 1. Backs: LOD by distance and screen coverage. [^lod]
- [Performance (guided learning: create a game)](https://doc.babylonjs.com/guidedLearning/createAGame/performance) — Babylon.js documentation, living. Rank 1. Backs: draw-call worked example. [^game]
- [The Performance Profiler](https://doc.babylonjs.com/legacy/inspector/performanceProfiler/) — Babylon.js documentation, living. Rank 1. Backs: profiler behaviour. [^prof]
- [Optimizing Using Cached Resources](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimizeCached) — Babylon.js documentation, living. Rank 1. Backs: texture cache, IndexedDB opt-in. [^cached]
- [sceneOptimizer.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Misc/sceneOptimizer.ts) — Babylon.js, 2026. Rank 1. Backs: optimizer loop, presets, defaults. [^so-src]
- [abstractMesh.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Meshes/abstractMesh.pure.ts) — Babylon.js, 2026. Rank 1. Backs: culling and occlusion constants, mesh defaults, AbstractMesh.dispose. [^am-src]
- [mesh.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Meshes/mesh.pure.ts) — Babylon.js, 2026. Rank 1. Backs: Mesh.dispose, MergeMeshes, thin-instance flags. [^mesh-src]
- [scene.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/scene.pure.ts) — Babylon.js, 2026. Rank 1. Backs: freezeActiveMeshes, performancePriority, dirty switches, scene.dispose. [^scene-src]
- [material.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Materials/material.pure.ts) — Babylon.js, 2026. Rank 1. Backs: material freeze and dispose. [^mat-src]
- [octreeSceneComponent.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Culling/Octrees/octreeSceneComponent.pure.ts) — Babylon.js, 2026. Rank 1. Backs: octree creation and candidate selection. [^octc-src]
- [abstractEngine.query.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Engines/AbstractEngine/abstractEngine.query.pure.ts) — Babylon.js, 2026. Rank 1. Backs: occlusion query defaults and pending logic. [^query-src]
- [engine.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Engines/engine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: how getFps is sampled. [^engine-src]
- [abstractEngine.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Engines/abstractEngine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: initial FPS value, enableOfflineSupport default. [^ae-src]
- [performanceMonitor.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Misc/performanceMonitor.ts) — Babylon.js, 2026. Rank 1. Backs: averageFPS and the 30-frame window. [^pm-src]
- [WebGPU: the bind group cache keeps entries for disposed meshes and textures forever](https://forum.babylonjs.com/t/webgpu-the-bind-group-cache-keeps-entries-for-disposed-meshes-and-textures-forever-also-after-engine-dispose/64212) — Babylon.js forum, 2026. Rank 6. Backs: §6.4 WebGPU cache retention. [^forum-bg]
- [Browser memory heap size keeps increasing after using scene.dispose()](https://forum.babylonjs.com/t/browser-memory-heap-size-keeps-increasing-after-using-scene-dispose/26645) — Babylon.js forum, 2022. Rank 6. Backs: §6.4 engine-level caches. [^forum-heap]

## Related
- `knowledge/performance/measurement/benchmarking-methodology.md` — how to measure before and after a change.
- `knowledge/performance/measurement/profiling-and-flame-graphs.md` — finding where CPU time goes.
- `knowledge/performance/optimization/optimization-playbook.md` — choosing an optimization by bottleneck.
- `knowledge/performance/runtime-and-client-performance.md` — browser runtime measurement.
- `knowledge/javascript/best-practices/memory-and-garbage-collection.md` — JavaScript-side leaks and garbage collection.
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` — client performance problem classes.
- `knowledge/threejs/` — the same questions for Three.js.
