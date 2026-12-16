---
schema: topic-index/v1
kind: subtopic
topic: babylonjs/scene-graph
last-updated: 2026-12-16
---

# Babylon.js scene graph: nodes, meshes and cameras

How the Babylon.js 9 scene graph works, from the official documentation and the source at tag 9.40.0: the node classes (`Node`, `TransformNode`, `AbstractMesh`, `Mesh`), how a world matrix is computed and cached, `parent` against `setParent`, pivots, `rotation` against `rotationQuaternion`, local and world space; building meshes with `MeshBuilder`, vertex data, submeshes and bounding info; clones against instances as an introduction; picking and its filter; and the camera classes, camera inputs and `attachControl`, several active cameras with viewports, and layer masks. Not covered: engine, render loop and observables (see `babylonjs/foundations/`), materials and lights, assets and animation, physics, GUI and WebXR, rendering backends, and performance in depth, such as thin instances and freezing (see `babylonjs/performance/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [meshes-and-cameras-deep-dive.md](meshes-and-cameras-deep-dive.md) | deep-dive | Nodes, world matrices, rotation, parenting, pivots, geometry, clones and instances, picking, cameras, inputs, viewports and layer masks end to end, with the misconceptions; synthesized into the three docs below | verified |
| [nodes-transforms-and-parenting.md](nodes-transforms-and-parenting.md) | concept | The node classes, `computeWorldMatrix` and its cache, Euler angles against the quaternion, `Space.LOCAL` and `WORLD`, `parent =` against `setParent`/`addChild`, pivots | verified |
| [meshes-and-instances.md](meshes-and-instances.md) | concept | `MeshBuilder`, vertex data, submeshes, bounding info, `clone` against `createInstance`, and how `scene.pick` chooses its camera and filters meshes | verified |
| [cameras-and-inputs.md](cameras-and-inputs.md) | reference | Camera classes, defaults and `ArcRotateCamera` limits, `attachControl` and the inputs manager, `activeCameras`, viewports and layer-mask arithmetic | verified |

## References
- [Meshes](https://doc.babylonjs.com/features/featuresDeepDive/mesh) — Babylon.js documentation, living. Backs: subtopic scope (meshes).
- [Cameras](https://doc.babylonjs.com/features/featuresDeepDive/cameras) — Babylon.js documentation, living. Backs: subtopic scope (cameras).

## Related
- `babylonjs/performance/` — thin instances, instance costs, freezing.
- `babylonjs/foundations/` — engine, scene and render loop.
- `javascript/browser/ui-events-mouse-pointer-keyboard.md` — the pointer events behind camera inputs and picking.
