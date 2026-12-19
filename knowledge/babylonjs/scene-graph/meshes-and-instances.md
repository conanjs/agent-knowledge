---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/scene-graph
status: verified
applies-to: ["Babylon.js 9.40.0 (major 9)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/scene-graph/meshes-and-cameras-deep-dive.md]
tags: [babylonjs, mesh, mesh-builder, vertex-data, submesh, bounding-info, clone, instance, picking, predicate, ray]
ranked-sources: true
---

# Meshes, geometry, instances and picking in Babylon.js

## Summary
**TL;DR:** A Babylon.js mesh is a set of triangular facets made from vertices ✅[^d-mesh], built with `MeshBuilder.Create<MeshType>(name, options, scene)` ✅[^d-creation] and described by vertex data, submeshes and bounding info ✅[^dts]. `clone` returns a new `Mesh`, while `createInstance` returns an `InstancedMesh` whose material is the source mesh's ✅[^dts]. `scene.pick` casts a ray from a camera and tests either the meshes a predicate accepts or, without one, the enabled, visible and pickable meshes; `layerMask` is not part of that filter ✅[^ray].
**Use this when:** you create meshes from builders or vertex data, split a mesh into submeshes for several materials, read a mesh's bounds, choose between a clone and an instance, or a click picks the wrong mesh or none.
**Not this doc:** parenting, world matrices and rotation → `babylonjs/scene-graph/nodes-transforms-and-parenting.md`; cameras, viewports and layer masks → `babylonjs/scene-graph/cameras-and-inputs.md`; thin instances and when instances pay off → `babylonjs/performance/instances-and-thin-instances.md`.

## Problem
Picking and bounds do less than they seem to. The pick filter tests a predicate, or else enabled, visible and pickable; `layerMask`, which decides what a camera shows, is not part of it ✅[^ray]. Once a predicate is passed, `isPickable = false` no longer excludes a mesh ✅[^d-picking]. `getBoundingInfo()` returns the bounds of the mesh alone, not of its children ✅[^dts]. And `clone` "must not get confused with createInstance()" ✅[^dts]: the first returns a `Mesh`, the second an `InstancedMesh` ✅[^dts].

## Mental model
**Analogy:** a paper-craft model. The vertex data is the cut sheet with every corner's coordinates; submeshes are zones of the model painted with different paints (materials); the bounding info is the shipping box around one model, not around the models glued to it. A clone is a second model assembled from the same plan; an instance is another copy that always wears the first model's paint. Picking shines a laser from the eye (the camera) through a point on the screen; the predicate is the list of models the laser is allowed to hit.

**Artifact:**

```js
const box = MeshBuilder.CreateBox("box", { size: 2 }, scene); // width, height, depth = 2
const twin = box.clone("twin");                               // a new Mesh
const copy = box.createInstance("copy");                      // an InstancedMesh, box's material
const info = scene.pick(scene.pointerX, scene.pointerY, (m) => m !== box);
if (info.hit) console.log(info.pickedMesh.name, info.distance);
```

## How it works

### Building geometry
- **Kinds.** The docs sort meshes into set shapes (box, sphere, cone, plane), parametric shapes (ribbons, extrusions, polygons), polyhedra, and custom meshes built from your own vertices ✅[^d-creation]. For every mesh, the underlying data structure is exposed and can be updated ✅[^d-mesh].
- **Builders.** `MeshBuilder.Create<MeshType>(name, options, scene)` is the current way to create a mesh; `options` depends on the mesh type and can be empty, and `scene` is optional and defaults to the current scene. The older `Mesh.Create<MeshType>(name, …)` with positional parameters is deprecated and kept for backward compatibility ✅[^d-creation].
- **`CreateBox` defaults.** `size` 1; `width`, `height` and `depth` default to `size`; `sideOrientation` `Mesh.FRONTSIDE`; `updatable` `false` ✅[^dts].

### Vertex data and submeshes
- `VertexData` holds the data on every vertex that determines a mesh's shape and appearance; `applyToMesh(mesh, updatable?)` associates it with a mesh, `updatable` defaulting to `false` ✅[^dts].
- A `SubMesh` is a subdivision inside a mesh with `materialIndex`, `verticesStart`, `verticesCount`, `indexStart` and `indexCount`; `SubMesh.AddToMesh(materialIndex, verticesStart, verticesCount, indexStart, indexCount, mesh, renderingMesh?, createBoundingBox?)` adds one, and `mesh.subMeshes` lists them ✅[^dts].
- A `MultiMaterial`'s `subMaterials` "need to be ordered according to the submeshes order in the associated mesh" ✅[^dts].

### Bounding info
- `getBoundingInfo()` returns a shallow bounding of the mesh: it does not include children, but includes thin instances ✅[^dts].
- `getHierarchyBoundingVectors(includeDescendants = true, predicate?)` returns the world minimum and maximum vectors of the whole hierarchy under the node ✅[^dts].
- `Mesh.refreshBoundingInfo()` recomputes the bounding box and sphere unless the bounding info is locked ✅[^dts].

### Clones and instances
- `mesh.clone(name, newParent, doNotCloneChildren, clonePhysicsImpostor)` returns a new `Mesh`; `newParent` defaults to `null`, children are cloned unless `doNotCloneChildren` (default `false`), and the physics body is cloned by default ✅[^dts].
- `mesh.createInstance(name)` returns a new `InstancedMesh`, a class that extends `AbstractMesh` directly, not `Mesh` ✅[^dts]. The instance's `material` getter returns the source mesh's material, and the instance exposes `sourceMesh` and a `geometry` getter described as "the mesh internal Geometry object" ✅[^dts]. In a headless run on 9.40.0, an instance's `geometry` and `material` were the source mesh's own objects (`===`), not copies ✅[^lab].
- Costs, thin instances and merging: `babylonjs/performance/instances-and-thin-instances.md`.

### Picking
**3 actors:**
- **Your code** — its job: ask for a hit, via `scene.pick(x, y, predicate?, fastCheck?, camera?, trianglePredicate?)`, which returns a `PickingInfo` ✅[^dts].
- **The camera** — its job: give the ray its point of view, via the camera argument or a scene camera.
- **The pick loop** — its job: filter `scene.meshes` and keep a hit, via `InternalPick` in `ray.core.ts`.

```text
scene.pick(x, y, predicate, fastCheck, camera)
   │ ray from: camera ▸ scene.activeCamera ▸ scene.cameraToUseForPointers
   ▼
for each mesh in scene.meshes
   ├─ predicate given?  predicate(mesh) false ──▶ skip
   └─ no predicate?     !isEnabled() or !isVisible or !isPickable ──▶ skip
   ▼
intersect ─▶ fastCheck? return first hit : keep the closest
   ▼
PickingInfo (hit, distance, pickedPoint, pickedMesh, …), empty when nothing is hit
```

1. **Camera.** `CreatePickingRayToRef`: the ray is built from the `camera` argument, else `scene.activeCamera`, else `scene.cameraToUseForPointers`. Camera-dependent meshes (billboards, infinite distance) compute their world matrix with the `camera` argument, else `scene.cameraToUseForPointers`, else `scene.activeCamera` ✅[^ray].
2. **Filter.** `InternalPick`: with a predicate, only the predicate decides; without one, a mesh is skipped when it is not enabled, not `isVisible` or not `isPickable`. `MultiPick` applies the same rule, and `PickWithRay` runs through the same internal pick ✅[^ray].
3. **Hit.** `InternalPick`: with `fastCheck`, the first mesh hit is returned at once; otherwise the loop keeps the closest hit, and an empty `PickingInfo` comes back when nothing is hit ✅[^ray]. The docs add that `fastCheck` returns the first intersecting mesh in the order of the meshes array ✅[^d-picking].

Related calls:
- `isPickable` defaults to `AbstractMesh.DefaultIsPickable`, which is `true` unless changed ✅[^dts].
- `scene.pickWithRay(ray, predicate?, fastCheck?, trianglePredicate?)` can pick a triangle from its front or back side and returns a nullable `PickingInfo` ✅[^dts]. It converts the world ray into each mesh's local space itself; with `Ray.intersectsMesh` you do that conversion yourself with the inverse of the mesh's world matrix ✅[^d-picking].
- `scene.multiPick(x, y, predicate?, camera?, trianglePredicate?)` returns an array of `PickingInfo`, and a `null` camera means `scene.activeCamera` ✅[^dts]. `scene.multiPickWithRay` returns every hit instead of stopping at the first obstacle ✅[^d-picking].
- Since Babylon.js v4.0 a triangle predicate can filter which triangles are tested against the ray ✅[^d-picking].

## Worked example
The docs' laser example shoots a ray from the center of `box` and grows whatever it hits ✅[^d-picking]:

| Step | Code | Effect |
|---|---|---|
| 1 | `box.isPickable = false` | Keeps the ray, which starts at the box's center, from hitting the box from inside ✅[^d-picking] |
| 2 | `new Ray(origin, direction, 100)` | A ray with an origin, a direction and a length of 100 ✅[^d-picking] |
| 3 | `scene.pickWithRay(ray)` | Returns the hit, if the ray touches a mesh ✅[^d-picking] |
| 4 | `scene.pickWithRay(ray, (m) => m !== box && m !== box2)` | With a predicate, `isPickable = false` becomes irrelevant, so the predicate must also exclude `box` ✅[^d-picking][^ray] |
| 5 | Result | Only `box3` and `box4` grow, "as if box2 were transparent to the ray" ✅[^d-picking] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A mesh hidden from the camera by `layerMask` | It can still be picked ✅[^f-lm]. On the forum (June 2025), with 3 cameras each showing one sphere, a click always hit `sphere1`, even where its mask hid it ✅[^f-lm]. In a headless run on 9.40.0, a mesh with `layerMask` `0x10000000`, which the camera's default mask `0x0FFFFFFF` hides (0 active meshes after a render), was hit by `scene.pickWithRay` ✅[^lab] | The filter has no `layerMask` test ✅[^ray]; Deltakosh: picking "is not related to layerMask", the camera only gives the point of view, and filtering is the predicate's job ✅[^f-lm]. The fix posted there: `scene.pick(x, y, (m) => (m.layerMask & scene.activeCamera.layerMask) !== 0, false, scene.activeCamera)` ✅[^f-lm] |
| Several active cameras and no `camera` argument | The ray is built from `scene.activeCamera`, and from `scene.cameraToUseForPointers` only when there is no active camera ✅[^ray] | `CreatePickingRayToRef` tries the `camera` argument, then `scene.activeCamera`, then `scene.cameraToUseForPointers` ✅[^ray]; pass the camera you mean |
| Predicate passed, mesh has `isPickable = false` | The mesh is still tested if the predicate accepts it ✅[^ray][^d-picking] | The enabled, visible and pickable checks run only without a predicate ✅[^ray] |
| Reading the `pickWithRay` doc comment | It says that with a `null` predicate "a mesh must have isPickable set to true" and mentions neither enabled nor visible ✅[^dts] | The code runs the same filter as `pick`, which also skips disabled and invisible meshes ✅[^ray]; both are Rank 1, and the code is what runs |
| Bounds of a group parent | `getBoundingInfo()` gives the parent's own bounds only ✅[^dts]. In a headless run on 9.40.0, a unit box with a unit child box at x = 10 had its own bounding box maximum at x = 0.5, while `getHierarchyBoundingVectors()` gave a maximum x of 10.5 ✅[^lab] | It is shallow; use `getHierarchyBoundingVectors()` for the hierarchy ✅[^dts] |
| `fastCheck: true` | Returns the first intersecting mesh in meshes-array order, not the closest ✅[^d-picking] | The loop returns at the first hit ✅[^ray] |
| GPU picking (`GPUPicker`, from Babylon.js 8.0) | Does not check enabled state, so a disabled mesh left in the picking list gives invalid results; picks meshes with `visibility = 0` or material alpha 0, but not with `isVisible = false` ✅[^d-picking] | The docs say these checks are skipped "due to performance reasons" ✅[^d-picking] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `scene.pick` | Ray from screen coordinates through a camera ✅[^dts] | Tests every mesh in `scene.meshes` that passes the filter ✅[^ray] |
| `scene.pickWithRay` | Any ray (a laser, a line of sight); converts the ray into each mesh's local space ✅[^d-picking] | You build the ray (origin, direction, length) ✅[^d-picking] |
| `Ray.intersectsMesh` | Tests one chosen mesh ✅[^d-picking] | You transform the ray with the mesh's inverse world matrix yourself ✅[^d-picking] |
| `GPUPicker` (from 8.0) | Picks on the GPU (graphics processing unit); mostly useful for very complex objects, where scanning every triangle hurts performance ✅[^d-picking] | Asynchronous (`pickAsync`); you keep the picking list valid and enabled ✅[^d-picking] |

## Takeaways
- When cameras use layer masks, pass a predicate that ANDs the mesh's and the camera's `layerMask`, and pass the camera. [rule-candidate]
- Once you pass a predicate, exclude in it every mesh you set `isPickable = false` on. [rule-candidate]
- Use `getHierarchyBoundingVectors()`, not `getBoundingInfo()`, for the bounds of a group.
- Create meshes with `MeshBuilder`, not the deprecated `Mesh.Create<MeshType>` form.
- Order a `MultiMaterial`'s `subMaterials` like the mesh's submeshes.

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [babylon.module.d.ts (type declarations of the babylonjs 9.40.0 npm package)](https://cdn.jsdelivr.net/npm/babylonjs@9.40.0/babylon.module.d.ts) — Babylon.js team, 2026. Rank 1. Backs: `CreateBox` defaults, `VertexData`, `SubMesh`, `MultiMaterial`, bounding info, `clone` and `createInstance`, pick signatures, `isPickable`. [^dts]
- [ray.core.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Culling/ray.core.ts) — Babylon.js team, 2026. Rank 1. Backs: the picking camera, filter and hit selection. [^ray]
- [Meshes](https://doc.babylonjs.com/features/featuresDeepDive/mesh) — Babylon.js documentation, living. Rank 1. Backs: what a mesh is. [^d-mesh]
- [Creating Meshes](https://doc.babylonjs.com/features/featuresDeepDive/mesh/creation) — Babylon.js documentation, living. Rank 1. Backs: mesh kinds, `MeshBuilder`, the deprecated form. [^d-creation]
- [Ray Casting (picking and collisions)](https://doc.babylonjs.com/features/featuresDeepDive/mesh/interactions/picking_collisions) — Babylon.js documentation, living. Rank 1. Backs: the laser example, `fastCheck`, `pickWithRay` and `Ray.intersectsMesh`, triangle predicates, `multiPickWithRay`, GPU picking. [^d-picking]
- [Bug with layerMask](https://forum.babylonjs.com/t/bug-with-layermask/58864) — Babylon.js forum (answer by Deltakosh), 2025. Rank 6. Backs: Edge cases, picking ignores `layerMask`. [^f-lm]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/scene-graph/meshes-and-cameras-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/scene-graph/nodes-transforms-and-parenting.md` — the transforms every mesh inherits.
- `babylonjs/scene-graph/cameras-and-inputs.md` — the cameras that rays and layer masks come from.
- `babylonjs/performance/` — thin instances, instance costs, freezing.
- `babylonjs/rendering/` — materials, including what a `MultiMaterial` paints.
- `javascript/browser/ui-events-mouse-pointer-keyboard.md` — the pointer events picking usually starts from.
