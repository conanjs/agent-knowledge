---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/performance
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; documentation as published 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/performance/performance-deep-dive.md]
tags: [babylonjs, performance, dispose, memory, caches, indexeddb, context-loss]
ranked-sources: true
---

# Disposal and memory in Babylon.js

## Summary
**TL;DR:** `dispose()` in Babylon.js is a chain of calls with parameters that decide how far it reaches: `mesh.dispose()` takes `doNotRecurse` and `disposeMaterialAndTextures = false`, and `scene.dispose()` leaves the engine alive ✅[^am-src][^scene-src]. Memory also sits in copies the engine keeps on purpose: CPU (central processing unit) copies of vertex buffers, texture source buffers and context-loss tracking, each of which a documented switch can drop at the cost of a feature ✅[^mem].
**Use this when:** you tear down meshes, materials or a whole scene, dispose many meshes at once, or need to cut a Babylon.js app's memory footprint.
**Not this doc:** freeze, skip and culling switches → `babylonjs/performance/freezing-culling-and-the-optimizer.md`; instances and thin instances → `babylonjs/performance/instances-and-thin-instances.md`; JavaScript leaks and garbage collection in general → `javascript/best-practices/memory-and-garbage-collection.md`.

## Problem
Calling `dispose()` looks like "free everything", but each level frees its own part. `AbstractMesh.dispose` calls `material.dispose` only when its second argument is true ✅[^am-src]. `scene.dispose()` removes the scene from `engine.scenes` but does not dispose the engine ✅[^scene-src]. And some memory is not tied to any one object: all vertex buffers keep a CPU copy, all textures keep a buffer of their source, and handling a lost WebGL context "consumes a lot of memory" ✅[^mem]. Without knowing these defaults, an app either keeps memory it believes freed, or drops a copy that picking, physics or serialization still need.

## Mental model
**Analogy:** checking out of a hotel. Checking out of one room (`mesh.dispose()`) hands back the key and clears the room, but the rented equipment in it (the material) goes back only if you ask for that at the desk (the second argument). Checking out of the whole hotel (`scene.dispose()`) clears every room, but the hotel chain (the engine) keeps its own records. Separately, the hotel keeps photocopies of your documents (CPU copies of vertex and texture data) in case it needs them again; you can ask it to shred them, but then it cannot redo the paperwork.

**Artifact:** the calls and what their parameters decide at 9.40.0.
```js
mesh.dispose();               // doNotRecurse undefined, disposeMaterialAndTextures = false
mesh.dispose(false, true);    // also calls material.dispose(false, true)
scene.dispose();              // disposes the scene's lists, then leaves the engine alive
scene.clearCachedVertexData(); // drops the CPU copy of vertex buffers
```

## How it works
1. **`AbstractMesh.dispose(doNotRecurse?, disposeMaterialAndTextures = false)`.** Its doc comment says it recurses into children by default and disposes referenced materials and textures only when the second argument is true ✅[^am-src].
2. **What `AbstractMesh.dispose` does, in order** ✅[^am-src]:
   1. calls `scene.freeActiveMeshes()` and `scene.freeRenderingGroups()`;
   2. disposes the action manager when no other mesh uses it and its `disposeWhenUnowned` is set;
   3. releases the submeshes; their effects are released at the next frame, unless the scene itself is being disposed;
   4. deletes any occlusion query, wipes the engine caches and removes the mesh from the scene;
   5. with `disposeMaterialAndTextures` true, calls `material.dispose(false, true)`, or `dispose(false, true, true)` for a `MultiMaterial`;
   6. unless `doNotRecurse` is set, disposes the particle systems whose emitter is this mesh.
3. **`Mesh.dispose`** releases the geometry for this mesh, clears its before-draw, before-bind, before-render, after-render and between-pass observables, and disposes instance-specific and thin-instance-specific data ✅[^mesh-src].
4. **`Material.dispose(_forceDisposeEffect?, forceDisposeTextures?, notBoundToMesh?)`.** The first parameter is kept only for backward compatibility, because effects are reference counted. The method stops the material's animations and removes it from the scene. Unless `notBoundToMesh` is true, it also releases its resources from the meshes that use it, through `meshMap` when it exists ✅[^mat-src].
5. **`scene.dispose()`** returns early when the scene is already disposed. Otherwise it disposes the default material, the multi-materials and the materials; then the meshes and transform nodes with `dispose(true)` (no recursion); then cameras, particle systems, post-processes and textures. It removes the scene from `engine.scenes` and calls `engine.wipeCaches(true)` ✅[^scene-src].
6. **Disposing many meshes.** `scene.blockfreeActiveMeshesAndRenderingGroups = true` blocks every call to `freeActiveMeshes` and `freeRenderingGroups`, and it is the user's job to set it back to false ✅[^scene-src]. The docs suggest setting it just before disposing many meshes in a row and resetting it just after ✅[^opt]. The scene constructor options `useGeometryUniqueIdsMap`, `useMaterialMeshMap` and `useClonedMeshMap` speed up adding and removing geometry and disposing materials and meshes, each at the cost of extra memory ✅[^opt].
7. **Kept copies.** `scene.clearCachedVertexData()` frees the CPU copy of the vertex buffers; `scene.cleanCachedTextureBuffer()` frees each texture's copy of its source; context-loss handling is turned off with `new Engine(canvas, true, { doNotHandleContextLost: true })`, or with `engine.doNotHandleContextLost = true` after creating the engine but before creating any resources ✅[^mem]. Separately, the engine caches texture contents by default, so loading the same texture twice is instant and the resource is shared ✅[^cached].

What the two forms left alive in a headless run on 9.40.0 (`NullEngine`):
- **Default `parent.dispose()`**, on a box with a child box and a material, with a texture, that a third mesh also used: the parent and its child were both disposed; the material and its texture stayed in the scene, and the other mesh still had the material ✅[^lab].
- **`parent.dispose(true, true)`**, on a box with a child box and a material, with a texture, used by that box only: the child was not disposed and its `parent` became `null`; the material and its texture were removed from the scene ✅[^lab].

## Worked example
Tearing down a level: every mesh is disposed with its material, inside the blocking flag. Follow one mesh, `crate`, a `Mesh` with the material `crateMat` and one particle system emitting from it. This traces the 9.40.0 code; it was not run.

```js
scene.blockfreeActiveMeshesAndRenderingGroups = true;
for (const m of levelMeshes) m.dispose(false, true);   // recurse, and dispose materials
scene.blockfreeActiveMeshesAndRenderingGroups = false;
```

| # | Actor | What happens for `crate` |
|---|---|---|
| 1 | `Mesh.dispose` | Releases `crate`'s geometry, clears its observables and disposes its instance and thin-instance data ✅[^mesh-src] |
| 2 | `AbstractMesh.dispose` | Calls `scene.freeActiveMeshes()` and `scene.freeRenderingGroups()` ✅[^am-src]; the flag blocks both ✅[^scene-src], so the 2 calls per mesh do no work while the loop runs |
| 3 | `AbstractMesh.dispose` | Releases the submeshes; the scene is not being disposed, so their effects are released at the next frame ✅[^am-src] |
| 4 | `AbstractMesh.dispose` | Deletes the occlusion query, wipes the engine caches, removes `crate` from the scene ✅[^am-src] |
| 5 | `AbstractMesh.dispose` | Second argument is true, so it calls `crateMat.dispose(false, true)` ✅[^am-src]: `forceDisposeTextures` is true, which the doc comment describes as forcefully disposing textures ✅[^mat-src] |
| 6 | `Material.dispose` | Stops `crateMat`'s animations, removes it from the scene and releases its resources from the meshes that use it ✅[^mat-src] |
| 7 | `AbstractMesh.dispose` | `doNotRecurse` is false, so the particle system whose emitter is `crate` is disposed too ✅[^am-src] |
| 8 | after the loop | The flag goes back to false; the scene does not reset it itself ✅[^scene-src] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `scene.dispose()`, then the engine | The engine stays alive: the scene only removes itself from `engine.scenes` and calls `engine.wipeCaches(true)` ✅[^scene-src] | Disposing the engine is a separate call |
| Heap still grows after `scene.dispose()` | In a 2022 forum thread, Deltakosh replied that some resources, such as compiled shaders, are cached by the engine, and called `engine.dispose()` the "ultimate way" to wipe all resources ✅[^forum-heap] | Engine-level caches outlive the scene |
| WebGPU app that disposes and recreates meshes or textures (reported on 9.29.0) | A forum bug report found that each disposed mesh or texture left one bind-group cache entry behind; Evgeni_Popov replied that the cache does not evict entries of disposed buffers or textures, and that a changing label should reuse its mesh, material and `DynamicTexture` and update the texture contents. Pull request #18977, merged into master on 2026-10-11, clears the static cache when the last WebGPU engine is disposed; the thread names no release that ships it ✅[^forum-bg] | The cache assumes resource identities stay mostly stable ✅[^forum-bg] |
| IndexedDB offline cache and memory | "Reducing Memory Footprint" says all assets are saved in IndexedDB by default ✅[^mem]; "Optimizing Using Cached Resources" says that since v4.0 you also have to turn the feature on with `engine.enableOfflineSupport = true` and `Database.IDBStorageEnabled = true` ✅[^cached]. At 9.40.0, `enableOfflineSupport` is declared `false` ✅[^ae-src], so setting it to false saves memory only in an app that turned it on | The two Rank 1 pages disagree; the 9.40.0 source settles it |
| Picking, collisions, geometry editing or physics after `clearCachedVertexData()` | They need the CPU copy that call frees ✅[^mem] | The copy exists to support them |
| Serializing or rebuilding a texture after `cleanCachedTextureBuffer()` | Both need the source copy that call frees ✅[^mem] | The copy exists to support them |
| `engine.doNotHandleContextLost = true` set after resources exist | Not the documented use: set it after creating the engine but before creating any resources ✅[^mem] | To rebuild after a lost context, Babylon.js may need extra memory to track resource creation ✅[^opt] |
| `material.dispose(…, …, true)` (`notBoundToMesh`) | Skips releasing the material's resources from meshes ✅[^mat-src] | The flag says the material is known not to be bound to any mesh ✅[^mat-src] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `scene.clearCachedVertexData()` | Frees the CPU copy of all vertex buffers ✅[^mem] | No collisions, picking, geometry editing or physics ✅[^mem] |
| `scene.cleanCachedTextureBuffer()` | Frees each texture's copy of its source, a string for a URL or a buffer for a blob ✅[^mem] | No serialization or rebuild of those textures ✅[^mem] |
| `doNotHandleContextLost: true` | Frees the memory context-loss handling uses, which the docs say "consumes a lot of memory" ✅[^mem] | No automatic recreation of resources if the WebGL context is lost ✅[^mem] |
| `useGeometryUniqueIdsMap`, `useMaterialMeshMap`, `useClonedMeshMap` | Faster geometry add and remove, faster material and mesh disposal ✅[^opt] | Extra memory for each option turned on ✅[^opt] |

## Takeaways
- Pass `true` as the second argument of `mesh.dispose()` when the material and textures belong to that mesh alone; the default does not call `material.dispose`. [rule-candidate]
- Wrap a batch disposal of many meshes in `blockfreeActiveMeshesAndRenderingGroups = true` … `false`, and always reset it. [rule-candidate]
- Call `engine.dispose()` when the engine itself must go; `scene.dispose()` leaves it alive.
- Call `clearCachedVertexData()` or `cleanCachedTextureBuffer()` only in apps that need no picking, collisions, physics, serialization or rebuilds.
- On WebGPU, update a changing texture or buffer in place instead of disposing and recreating it.

## Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Optimizing Your Scene](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene) — Babylon.js documentation, living. Rank 1. Backs: batch disposal flag, scene map options, context-loss tracking. [^opt]
- [Reducing Memory Footprint](https://doc.babylonjs.com/features/featuresDeepDive/scene/reducingMemoryUsage) — Babylon.js documentation, living. Rank 1. Backs: memory switches, IndexedDB claim. [^mem]
- [Optimizing Using Cached Resources](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimizeCached) — Babylon.js documentation, living. Rank 1. Backs: texture cache, IndexedDB opt-in. [^cached]
- [abstractMesh.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Meshes/abstractMesh.pure.ts) — Babylon.js, 2026. Rank 1. Backs: `AbstractMesh.dispose`. [^am-src]
- [mesh.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Meshes/mesh.pure.ts) — Babylon.js, 2026. Rank 1. Backs: `Mesh.dispose`. [^mesh-src]
- [scene.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/scene.pure.ts) — Babylon.js, 2026. Rank 1. Backs: `scene.dispose`, the blocking flag. [^scene-src]
- [material.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Materials/material.pure.ts) — Babylon.js, 2026. Rank 1. Backs: `Material.dispose`. [^mat-src]
- [abstractEngine.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Engines/abstractEngine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: `enableOfflineSupport` default. [^ae-src]
- [WebGPU: the bind group cache keeps entries for disposed meshes and textures forever](https://forum.babylonjs.com/t/webgpu-the-bind-group-cache-keeps-entries-for-disposed-meshes-and-textures-forever-also-after-engine-dispose/64212) — Babylon.js forum, 2026. Rank 6. Backs: Edge cases, WebGPU cache retention. [^forum-bg]
- [Browser memory heap size keeps increasing after using scene.dispose()](https://forum.babylonjs.com/t/browser-memory-heap-size-keeps-increasing-after-using-scene-dispose/26645) — Babylon.js forum, 2022. Rank 6. Backs: Edge cases, engine-level caches. [^forum-heap]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/performance/performance-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/performance/freezing-culling-and-the-optimizer.md` — per-frame switches and the optimizer.
- `babylonjs/performance/instances-and-thin-instances.md` — copies, whose data `Mesh.dispose` also releases.
- `babylonjs/performance/performance-deep-dive.md` — the full investigation.
- `javascript/best-practices/memory-and-garbage-collection.md` — JavaScript-side leaks and garbage collection.
- `performance/code-review/problem-classes-web-and-mobile-clients.md` — client performance problem classes.
- `performance/runtime-and-client-performance.md` — browser runtime measurement.
