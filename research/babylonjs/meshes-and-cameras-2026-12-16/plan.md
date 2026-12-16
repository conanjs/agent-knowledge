# Plan: Babylon.js scene graph, meshes and cameras (deep dive)

## Question

How does the Babylon.js 9 scene graph work, and how should it be used: the node classes (`Node`, `TransformNode`, `AbstractMesh`, `Mesh`), hierarchy and parenting (`parent` vs `setParent`), how the world matrix is computed, pivots, `rotation` vs `rotationQuaternion`, local vs world space; building geometry (`MeshBuilder`, vertex data, submeshes, bounding info); clones vs instances (introduction only); picking (`scene.pick`, predicates); and cameras (`ArcRotateCamera`, `UniversalCamera`, `FreeCamera`, `FollowCamera` and others), the camera inputs manager, `attachControl`, several active cameras with viewports, and layer masks?

Versions: Babylon.js major 9 (9.0.0 of 2026-03-26), latest 9.40.0 (2026-12-14). Source files cited at tag `9.40.0` of github.com/BabylonJS/Babylon.js; docs from doc.babylonjs.com (fallback: github.com/BabylonJS/Documentation at commit c64b40b8a26eddf61fdc54bc1aa132557689be04).

## Sub-questions per profile

- **taxonomy**: the vocabulary and class hierarchy as Babylon.js names it: `Node` → `TransformNode` → `AbstractMesh` → `Mesh` (and `InstancedMesh`), `Camera` → `TargetCamera` → `FreeCamera`/`UniversalCamera`/`ArcRotateCamera`/`FollowCamera` and the other built-in cameras, `MeshBuilder` vs `VertexData`, `SubMesh`, `BoundingInfo`, `PickingInfo`, `CameraInputsManager`, `layerMask`, `viewport`, `activeCameras`. Must find each term's definition on an official page (docs or source), so later workers search with Babylon.js's own names.
- **ground-truth**: the exact mechanism and contracts from the source at 9.40.0 and the official docs: how `computeWorldMatrix` composes scaling, rotation (Euler order, and that a set `rotationQuaternion` overrides `rotation`), pivot and position with the parent's world matrix; what `parent` does vs `setParent` (keeps world transform); `setPivotPoint`/`setPivotMatrix`; `Space.LOCAL` vs `Space.WORLD` in `rotate`/`translate`; `MeshBuilder` options and defaults, `VertexData.applyToMesh`, submesh ranges, `refreshBoundingInfo`; `clone` vs `createInstance` semantics; `scene.pick` signature, predicate, `isPickable`, `pickWithRay`, `multiPick`; camera classes' key properties (`alpha`, `beta`, `radius`, `target`, limits), `attachControl` signature in v9, `inputs` add/remove, `activeCameras`, `viewport`, `layerMask` default and the AND test. Must give exact values, defaults and modal verbs.
- **practitioner**: how experienced users apply it: custom camera inputs, multi-view and split-screen setups with `activeCameras`/viewports, picking patterns (predicates, `isPickable = false`, picking on pointer events, `scene.onPointerObservable`), parenting patterns (empty `TransformNode` as a pivot), choosing a camera for a use case; worked examples with real code and output from official docs, the Babylon.js forum (staff answers) or playgrounds referenced by the docs.
- **pitfall**: what goes wrong and the common false beliefs: setting `rotation` after `rotationQuaternion` is set (ignored), `parent` changing the world position unexpectedly, a stale world matrix or bounding box read before render (need `computeWorldMatrix(true)` / `refreshBoundingInfo`), picking that misses because of `isPickable`/`isEnabled`/`isVisible` or a predicate, layer mask pitfalls (default mask, GUI/multiple cameras), `attachControl` arguments that changed across majors, negative scaling and handedness, instances sharing material/geometry. Each with the harm and what to do instead, from official docs, source, or forum staff answers.

## Out of scope

Engine/scene/render loop/observables/packages, materials/lights/shadows, assets/animation, physics/particles, GUI/WebXR, rendering backends, performance tuning in depth (thin instances, freezing): other runs of this topic, in parallel. Clones vs instances get an introduction only.

Existing docs in `knowledge/`: nothing on Babylon.js or 3D scene graphs. Related by path only:
- `knowledge/threejs/` (Three.js, another session; may not exist yet).
- `knowledge/javascript/browser/ui-events-mouse-pointer-keyboard.md` (pointer events, which camera `attachControl` and picking build on).

## Settings

- topic: `babylonjs/scene-graph` (folder created at synthesis)
- MODE: `full-verified`
- CAP: 4 sources per profile
- Seeds:
  - taxonomy: https://doc.babylonjs.com/features/featuresDeepDive/mesh , https://doc.babylonjs.com/features/featuresDeepDive/cameras
  - ground-truth: https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/parent_pivot/parent , https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/center_origin/rotation_conventions , https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Meshes/transformNode.ts
  - practitioner: https://doc.babylonjs.com/features/featuresDeepDive/cameras/customizingCameraInputs , https://doc.babylonjs.com/features/featuresDeepDive/cameras/multiViewsPart1 , https://doc.babylonjs.com/features/featuresDeepDive/mesh/interactions/picking_collisions
  - pitfall: https://doc.babylonjs.com/features/featuresDeepDive/scene/layermask
- Probes: none. The harness runs the stock `node:24.22.1-alpine` image with no package install, so `@babylonjs/core` is not available; claims stay source-backed. Points the sources leave open are listed in the report for a later NullEngine lab.
- Approval: `APPROVED: yes` from the coordinator on 2026-12-16, under `research/babylonjs/research-plan.md`.

## Token estimate

- 4 workers × about 135k = about 540k
- judge: up to 80 claims × about 2,600 = about 210k per round; 1 to 3 rounds = 210k to 630k
- orchestrator (reading passages, writing, patching): about 150k–250k
- total: about 0.9M (one judge round) to 1.4M (three rounds)
