---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/performance
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; documentation as published 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/performance/performance-deep-dive.md]
tags: [babylonjs, performance, instances, thin-instances, merge-meshes, draw-calls, clones]
ranked-sources: true
---

# Instances, thin instances and merged meshes in Babylon.js

## Summary
**TL;DR:** The Babylon.js docs name four ways to save memory or reduce draw calls: clones, instances, thin instances and the solid particle system ✅[^copies]. Instances are drawn with a single draw call but each is still its own JavaScript object; a thin instance is only a matrix in a buffer of its mesh, so it costs no object but is drawn all or nothing with that mesh ✅[^opt][^thin]. `Mesh.MergeMeshes` instead builds one new mesh from several, and refuses instance meshes ✅[^mesh-src].
**Use this when:** you draw many copies of one mesh and must choose between clones, instances, thin instances and merging, or you need per-copy colours, picking, sorting or level of detail (LOD) on copies.
**Not this doc:** freezing, culling, octrees and `SceneOptimizer` (including `MergeMeshesOptimization`) → `babylonjs/performance/freezing-culling-and-the-optimizer.md`; disposing meshes and freeing memory → `babylonjs/performance/disposal-and-memory.md`; the solid particle system → `babylonjs/physics-and-particles/particle-systems.md`.

## Problem
Copies cost CPU (central processing unit) time, not only GPU (graphics processing unit) time. Regular instances still cost time on the JavaScript side, because each one is its own `InstancedMesh` object: with 10,000 instances the engine loops over all of them, for example for visibility checks ✅[^thin]. Thin instances remove that loop, but then the whole set is visible or hidden together, and adding or removing one costs more than with `InstancedMesh` ✅[^thin]. And no instance kind can take its own material: each instance has the root mesh's material ✅[^inst]. Picking the wrong kind either wastes CPU time or loses the per-copy control the scene needs.

## Mental model
**Analogy:** a print shop making 1,000 identical flyers.
- **Clones** are separate print jobs from the same plate: the plate (geometry) is shared, but each job can use another ink (material).
- **Instances** are one print run where every flyer still gets its own envelope and address label: one pass through the press, but the clerk handles each envelope.
- **Thin instances** are one poster with 1,000 flyers printed on it: no envelopes to handle, but you hang the whole poster or none of it.
- **Merging** glues several different flyers onto one board before printing: one item from then on, and the pieces cannot be moved apart again.

**Artifact:** the three kinds side by side, using the methods the docs and the 9.40.0 source name.
```js
const inst = box.createInstance("box1");            // a new InstancedMesh object
inst.position.x = 2;                                 // own position, rotation, scaling
const idx = sphere.thinInstanceAdd(Matrix.Translation(-2, 2, 0)); // no object: an index into the matrix buffer
const merged = Mesh.MergeMeshes([wall1, wall2]);     // one new mesh; sources disposed by default
```

## How it works
1. **Instances.** `createInstance(name)` returns a new `InstancedMesh` and gives it the source mesh's parent ✅[^mesh-src]. Each instance has the root mesh's material and can vary in `position`, `rotation`, `rotationQuaternion`, `setPivotMatrix` and `scaling` ✅[^inst]. Instances are supported for collisions, picking, rendering and shadows ✅[^inst].
2. **Per-instance values.** `mesh.registerInstancedBuffer(name, stride)` declares a buffer with one value per instance. You set `instancedBuffers.<name>` on the root and on each instance, and the system updates the internal vertex buffer ✅[^inst].
3. **Adding thin instances.** `thinInstanceAdd` takes one matrix or an array of matrices. The mesh itself is then not rendered unless you call `thinInstanceAddSelf()`, and these methods return an index that later calls such as `thinInstanceSetMatrixAt` use ✅[^thin].
4. **Refresh and bounding info.** `thinInstanceAdd`, `thinInstanceAddSelf` and `thinInstanceSetMatrixAt` take a `refresh` parameter, true by default; when calling them many times, pass false on all calls but the last ✅[^thin]. Each call recomputes the mesh's bounding info so that it encloses all thin instances, unless `doNotSyncBoundingInfo` is true; `thinInstanceRefreshBoundingInfo` refreshes it explicitly ✅[^thin].
5. **Per-thin-instance values.** `thinInstanceRegisterAttribute(name, stride)`, then `thinInstanceSetAttributeAt(name, index, values)` ✅[^thin].
6. **Pre-built buffers.** `thinInstanceSetBuffer(kind, buffer, stride, static)` passes a whole buffer at once, which "can be much faster" than many `thinInstanceAdd` and `thinInstanceSetAttributeAt` calls, and needs no `thinInstanceRegisterAttribute`. Buffers are static by default: to update one later, pass false as the 4th argument, and call `thinInstanceBufferUpdated` after each change ✅[^thin].
7. **How many are drawn.** `thinInstanceCount` gets or sets the number of thin instances displayed; it cannot exceed what the buffer holds, and 0 renders the mesh as usual ✅[^thin]. You can allocate a bigger buffer than needed and adjust the count later ✅[^thin].
8. **Visibility, picking and collisions.** Either all thin instances are drawn, when the mesh is deemed visible, or none are ✅[^thin]. Thin instances are supported for collisions, picking, rendering and shadows, but collisions test one bounding info that encloses all of them ✅[^thin]. `thinInstanceEnablePicking` on `Mesh` controls whether picking also picks thin instances ✅[^mesh-src].
9. **Merging.** `Mesh.MergeMeshes(meshes, disposeSource = true, allow32BitsIndices?, meshSubclass?, subdivideWithSubMeshes?, multiMultiMaterials?)`. Entries cannot be empty meshes, and `allow32BitsIndices` must be true when the vertices add up to more than 64k ✅[^mesh-src].
10. **Copies with LOD and transparency.** Instances can be used with LOD, but you have to hide the root objects ✅[^inst]. Since 5.0, instances with a transparent material can be sorted back to front with `Mesh.INSTANCEDMESH_SORT_TRANSPARENT = true`; the master mesh is left out of that sorting ✅[^inst]. The flag is false by default at 9.40.0 ✅[^mesh-src].
11. **Mirrored instances.** An instance whose world matrix has a determinant of the other sign than its source's (for example a negative scale on one axis) is rendered separately, like a regular mesh ✅[^inst]. At 9.40.0, `InstancedMesh._activate` compares the two determinants' signs and, when they differ, sets `_actAsRegularMesh = true` and returns before registering the instance with its source's batch ✅[^instanced-js]. At draw time, `Mesh` reverses the side orientation (clockwise ↔ counter-clockwise) for a world matrix with a negative determinant; it skips this when the instance data is frozen, or when the material neither culls back faces, nor has a side orientation, nor lights both sides ✅[^mesh-js]. In a headless run on 9.40.0, a box with one instance at x = 2 and one with `scaling.x = -1` put only the first in the instance batch; the mirrored one acted as a regular mesh, and the material's `backFaceCulling` was still true ✅[^lab].

## Worked example
Two thin instances of `box` from pre-built buffers, then one moved and one hidden. This walks through the documented calls; it was not run.

```js
const mats = new Float32Array(16 * 2);                       // 2 matrices of 16 floats
Matrix.Translation(0, 0, 0).copyToArray(mats, 0);
Matrix.Translation(3, 0, 0).copyToArray(mats, 16);
box.thinInstanceSetBuffer("matrix", mats, 16, false);         // false: not static, so updatable
box.thinInstanceSetBuffer("color", new Float32Array([1, 0, 0, 1, 0, 0, 1, 1]), 4); // static
```

| Step | Call | Effect |
|---|---|---|
| 1 | the code above | one red box at x = 0 and one blue box at x = 3 |
| 2 | `Matrix.Translation(5, 0, 0).copyToArray(mats, 16)` | nothing changes on screen yet |
| 3 | `thinInstanceBufferUpdated` for the matrix buffer | the blue box moves to x = 5; this works only because the buffer was passed with `false` |
| 4 | `box.thinInstanceCount = 1` | only the first matrix is drawn |
| 5 | `box.thinInstanceCount = 3` | not allowed: the buffer holds 2 matrices |
| 6 | `box.thinInstanceCount = 0` | the thin-instance path is bypassed and `box` renders as a normal mesh |

Each step's effect is the documented one ✅[^thin]: the static flag, `thinInstanceBufferUpdated` and the count limits are all on the "Thin Instances" page.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Thin instances with mixed positive and negative determinants (for example, some with a negative scale) on one mesh | They are not rendered correctly; the docs say to put them on two meshes and set each material's side orientation ✅[^thin] | The page gives no reason |
| Static thin-instance buffer changed after creation | The change does not show, unless `thinInstanceAllowAutomaticStaticBufferRecreation` (default false) is true; that flag recreates the buffer on each change, at a cost, so it suits buffers that change rarely; a buffer that changes often should be created dynamic ✅[^mesh-src] | Buffers are not updatable by default, for performance reasons ✅[^thin] |
| Thin instances on a cloned mesh | Call `clonedMesh.makeGeometryUnique()` first ✅[^thin] | A clone shares geometry with its source ✅[^opt] |
| Instancing a glTF (GL Transmission Format) object | The new instance must be under the same parent, or the parent must be removed from the source object ✅[^inst] | glTF files are right-handed, so Babylon.js adds a parent with a negative z scale ✅[^inst] |
| `mesh.manualUpdateOfWorldMatrixInstancedBuffer = true` | The docs recommend freezing the active meshes, so the stored matrices and the number of active instances do not drift apart ✅[^inst] | You now write the world matrix instanced buffer yourself ✅[^inst] |
| Transparent instances sorted with `INSTANCEDMESH_SORT_TRANSPARENT` | The master mesh is not sorted with them; the docs say to disable it with `setEnabled(false)` to avoid artifacts ✅[^inst] | The master is left out for performance ✅[^inst] |
| `MergeMeshes` without `allow32BitsIndices`, total 65,536 vertices or more | Returns `null` with a warning ✅[^mesh-src] | The warning asks for `allow32BitsIndices = true` to use 32-bit indices ✅[^mesh-src] |
| `MergeMeshes` given an instance mesh, or meshes whose `sideOrientation` differs | Returns `null` with a warning ✅[^mesh-src] | `MergeMeshes` checks `isAnInstance` and `sideOrientation` on each mesh before merging ✅[^mesh-src] |

**A regular instance whose world matrix has a different determinant**, for example one instance with a negative scale. Two Rank 1 pages disagree, and the 9.40.0 source settles it (How it works, step 11):
- "Instances" (Rank 1) says such an instance "will be rendered separately (like a regular mesh)" ✅[^inst]. This matches 9.40.0, where the instance leaves its source's batch and acts as a regular mesh ✅[^instanced-js].
- "Optimizing Your Scene" (Rank 1) says Babylon.js "will be forced to remove back-face culling from their material" ✅[^opt]. This does not describe 9.40.0: the code leaves the material's back-face culling alone and reverses the winding at draw time instead ✅[^mesh-js], and in the headless run `material.backFaceCulling` was still true after rendering a mirrored instance ✅[^lab].

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Clones | Share the geometry and can take another material ✅[^opt] | The saved pages document no draw-call saving for clones |
| Instances | Drawn in a single draw call; the docs say to use them whenever possible ✅[^opt]; per-instance transforms, and each instance is checked for visibility on its own ✅[^thin]; may be better than thin instances when many objects are scattered and few are visible per frame, or when instances are added and removed continuously ✅[^thin] | One `InstancedMesh` object each, looped over by the engine ✅[^thin]; the root's material ✅[^inst] |
| Thin instances | No object per copy, so thousands cost nothing extra on the JavaScript side; fit many static instances that rarely change ✅[^thin] | All or nothing for visibility; costlier to add or remove; one bounding info for collisions ✅[^thin] |
| Merging (`Mesh.MergeMeshes`, or joining in a modelling tool) | One mesh instead of many; in the guided-learning game, joining meshes in Blender was one of the changes that cut draw calls from a little over 1,000 to about 460 ✅[^game] | Not for instance meshes or mixed side orientations; sources disposed by default ✅[^mesh-src] |

## Takeaways
- Use thin instances for many static copies that are mostly visible together, and regular instances for scattered copies or copies added and removed often. [rule-candidate]
- When adding many thin instances in a loop, pass `refresh = false` on all calls but the last, or pass a pre-built buffer. [rule-candidate]
- Pass `false` as the 4th argument of `thinInstanceSetBuffer` for a buffer you will update, and call `thinInstanceBufferUpdated` after each change. [rule-candidate]
- Give per-copy colours through instanced buffers or thin-instance attributes, not through separate materials.
- Keep thin instances with mirrored (negative) scale on their own mesh.

## Verification status
- Verified: 59 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Optimizing Your Scene](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene) — Babylon.js documentation, living. Rank 1. Backs: instances in one draw call, clones, the determinant claim. [^opt]
- [Copies, Clones, and Instancing](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies) — Babylon.js documentation, living. Rank 1. Backs: the four copy techniques. [^copies]
- [Instances](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/instances) — Babylon.js documentation, living. Rank 1. Backs: what instances share, instanced buffers, glTF parents, manual world matrices, sorting, LOD, the determinant claim. [^inst]
- [Thin Instances](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/thinInstances) — Babylon.js documentation, living. Rank 1. Backs: thin-instance API, costs, buffers, count, limits. [^thin]
- [Performance (guided learning: create a game)](https://doc.babylonjs.com/guidedLearning/createAGame/performance) — Babylon.js documentation, living. Rank 1. Backs: joined meshes and draw-call counts. [^game]
- [mesh.pure.ts at 9.40.0](https://raw.githubusercontent.com/BabylonJS/Babylon.js/9.40.0/packages/dev/core/src/Meshes/mesh.pure.ts) — Babylon.js, 2026. Rank 1. Backs: `createInstance`, `MergeMeshes`, thin-instance flags, the sorting flag's default. [^mesh-src]
- [Meshes/instancedMesh.pure.js in @babylonjs/core 9.40.0](https://cdn.jsdelivr.net/npm/@babylonjs/core@9.40.0/Meshes/instancedMesh.pure.js) — Babylon.js, 2026. Rank 1. Backs: a mirrored instance acting as a regular mesh. [^instanced-js]
- [Meshes/mesh.pure.js in @babylonjs/core 9.40.0](https://cdn.jsdelivr.net/npm/@babylonjs/core@9.40.0/Meshes/mesh.pure.js) — Babylon.js, 2026. Rank 1. Backs: the side orientation reversed for a negative determinant. [^mesh-js]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/performance/performance-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/performance/freezing-culling-and-the-optimizer.md` — culling, LOD and `SceneOptimizer`, which also merges meshes.
- `babylonjs/performance/disposal-and-memory.md` — what `dispose()` does to meshes and their instances.
- `babylonjs/performance/performance-deep-dive.md` — the full investigation.
- `babylonjs/physics-and-particles/particle-systems.md` — the solid particle system, the fourth copy technique.
- `performance/optimization/optimization-playbook.md` — choosing an optimization by bottleneck.
