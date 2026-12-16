---
schema: deep-dive/v1
topic: babylonjs/scene-graph
status: verified
applies-to: ["Babylon.js 9.40.0 (major 9)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: babylonjs/scene-graph/nodes-transforms-and-parenting.md, on: 2026-12-16 }
  - { path: babylonjs/scene-graph/meshes-and-instances.md, on: 2026-12-16 }
  - { path: babylonjs/scene-graph/cameras-and-inputs.md, on: 2026-12-16 }
tags: [babylonjs, scene-graph, transform-node, world-matrix, parenting, pivot, quaternion, mesh-builder, submesh, bounding-info, instances, picking, cameras, camera-inputs, viewport, layer-mask]
ranked-sources: true
---

# Babylon.js 9 scene graph: nodes, transforms, meshes, picking and cameras

## Summary

**TL;DR:** In Babylon.js 9 every object in a scene is a `Node`. A `TransformNode` adds position, rotation and scaling. `AbstractMesh` and `Mesh` add geometry, and the cameras are nodes too. Each node's world matrix is its local matrix (scaling, then rotation, then translation, with an optional pivot) multiplied by its parent's world matrix. The matrix is cached and recomputed lazily, so code that reads it before the next render must force the update. `scene.pick` filters meshes either by a predicate or by enabled + visible + `isPickable`, and it never checks `layerMask`. Cameras get input only after `attachControl`; several cameras can render at once through `scene.activeCameras`, each with its own `viewport` and `layerMask`.

**Use this when:** you place or reparent objects (`parent` vs `setParent`, pivots, local vs world space); you mix `rotation` and `rotationQuaternion`; you read a world matrix, an absolute position or a bounding box in the same frame you changed it; you build meshes with `MeshBuilder` or `VertexData`; picking hits the wrong mesh; or you set up camera inputs, split-screen viewports or layer masks.

**Depth:** the class hierarchy of nodes, meshes and cameras; `computeWorldMatrix` step by step from the 9.40.0 source; rotation conventions; parenting, unparenting and pivots; `MeshBuilder`, `VertexData`, submeshes and bounding info; clones vs instances (an introduction only); the picking filter and its arguments; camera inputs and `attachControl`; multiple cameras, viewports and layer masks; reference defaults; and the misconceptions that break real scenes. Not covered: engine, render loop and observables, materials and lights, assets and animation, physics, GUI and WebXR, rendering backends, and performance tuning in depth (thin instances, freezing).

## 1. Mental model

**The problem.** A 3D scene is built from meshes, "lots of triangular facets joined together, each made from three vertices" ✅[^d-mesh]. A program must place thousands of them relative to each other: a wheel on a car, a camera behind a player, a light on a lamp. Writing each object's world coordinates by hand breaks as soon as anything moves.

**The thesis.** Babylon.js organizes the scene as a tree. `Node` is the basic class for all scene objects (meshes, lights and cameras) ✅[^dts]. Making mesh P the parent of mesh C changes C's frame of reference to P's local axes, and repositioning, rotating or scaling P applies the same transformations to C ✅[^d-parent]. Each node keeps only its *local* transform; the engine derives the *world* transform by walking up the tree.

**Analogy.** Think of a solar-system mobile hanging from the ceiling. Each arm (a node) holds its pieces at fixed offsets. Turn the arm that holds the Earth and the Moon swings with it, without anyone recomputing the Moon's position in the room. In Babylon.js, the arm is a `TransformNode`, the offsets are `position`, `rotation` and `scaling`, and "the Moon's position in the room" is the world matrix.

**Concrete artifact.** `box.parent = pivot` makes `pivot` the arm and `box` a piece hanging from it. From then on, `pivot.rotation.y += 0.01` swings the box around the pivot.

**Scope.** These are the 9.40.0 classes and their behavior (major 9, released 2026-03-26; 9.40.0 on 2026-12-14). Forum answers quoted under `## 6.` date from 2019 to 2025 and name the version they describe.

## 2. Concept architecture

### 2.1 The node classes

The class hierarchy and the one-line roles below come from the class declarations and doc comments of the 9.40.0 type definitions ✅[^dts]:

```text
Node
├── TransformNode
│   └── AbstractMesh
│       ├── Mesh
│       └── InstancedMesh
└── Camera
    ├── TargetCamera
    │   ├── FreeCamera
    │   │   ├── TouchCamera
    │   │   │   └── UniversalCamera
    │   │   │       ├── GamepadCamera
    │   │   │       └── AnaglyphUniversalCamera
    │   │   ├── DeviceOrientationCamera
    │   │   ├── VirtualJoysticksCamera
    │   │   └── WebXRCamera
    │   ├── ArcRotateCamera
    │   │   └── AnaglyphArcRotateCamera
    │   ├── FollowCamera
    │   ├── ArcFollowCamera
    │   └── FlyCamera
    └── GeospatialCamera
```

| Class | Role in one line |
|---|---|
| `TransformNode` | An object that is not rendered but can be used as a center of transformation. Compared with an empty mesh used as a parent, it can decrease memory use and increase rendering speed, and it is less complicated than a pivot matrix |
| `AbstractMesh` | Stores all common mesh properties |
| `Mesh` | Represents renderable models |
| `InstancedMesh` | An instance based on a source mesh |
| `TargetCamera` | Takes a mesh or a position as a target and keeps looking at it while it moves; the base of the follow, arc rotate and free cameras |

### 2.2 Geometry parts

The type definitions describe these parts ✅[^dts]:

| Part | What it is |
|---|---|
| `MeshBuilder` | Static functions that build meshes procedurally (`CreateBox`, `CreateSphere`, …) |
| `VertexData` | The various kinds of data on every vertex of a mesh, which determine its shape and appearance |
| `SubMesh` | A subdivision inside a mesh, with its own material index and vertex and index ranges |
| `BoundingInfo` | The bounding data of a mesh: a bounding box and a bounding sphere |
| `PickingInfo` | The result of a pick: `hit`, `distance`, `pickedPoint`, `pickedMesh`, among other fields |
| `Space` | The frame a transform call works in: `LOCAL = 0` (the object's own axes), `WORLD = 1`, `BONE = 2` |

The docs sort meshes into four kinds: set shapes (box, sphere, cone, plane), parametric shapes (ribbons, extrusions, polygons), polyhedra, and custom meshes built from your own vertices ✅[^d-creation].

### 2.3 Camera-side parts

- `camera.inputs` is a `CameraInputsManager`, the input manager inside a camera that handles every kind of input attached to it. `scene.activeCamera` is the current active camera, and `scene.activeCameras` the nullable list of all active cameras ✅[^dts].
- `camera.viewport` is the part of the screen the camera renders to, in normalized 0-to-1 units. `camera.layerMask` restricts what the camera sees: it renders a mesh only when `mesh.layerMask & camera.layerMask` is not 0 ✅[^cam].

## 3. How it works

### 3.1 Computing the world matrix

`computeWorldMatrix(force = false, camera = null)` runs these steps (`transformNode.pure.ts` at 9.40.0):

1. **Frozen shortcut.** A frozen world matrix is returned as it is unless the node is marked dirty.
2. **Cache check.** When the node is not dirty and `force` is false, the cached matrix is returned if it was already computed during the current render (same render id) or if the node is synchronized; for a camera-dependent node, the cached camera must also match, unless no camera is passed and the node is notifying a world-matrix update (`cache.isNotifyingWorldMatrixUpdate`). A node is *not* synchronized when its billboard mode is on or changed, its pivot was updated, it uses infinite distance, or its position, scaling, rotation or `rotationQuaternion` is dirty ✅[^tn].
3. **Scaling.** Each axis of `scaling` is multiplied by `scalingDeterminant`.
4. **Rotation.** If `rotationQuaternion` is set, that quaternion is the rotation. Otherwise the Euler angles are converted with `Quaternion.RotationYawPitchRoll(rotation.y, rotation.x, rotation.z)`.
5. **Local matrix.** Without a pivot, the local matrix is composed from scaling, rotation and translation (`Matrix.ComposeToRef`). With a pivot, it is pivot × scaling × rotation, then the inverse pivot when post-multiplication is on, then the position added as a translation.
6. **Parent.** With a parent and `force` true, the parent's world matrix is first recomputed with `force`. For a node that is not a billboard, world = local × parent world; a node attached to a bone (`_transformToBoneReferal` set) instead uses local × the bone's final matrix × the referral node's world matrix. With no parent, world = local ✅[^tn].

Step 2 checks the render id before the dirty flags of `position`, `rotation` and `scaling`: a node already computed during the current render returns its cached matrix unless the node itself is marked dirty, `force` is true, or (for a camera-dependent node) the camera differs. `getAbsolutePosition()` calls `computeWorldMatrix()` without `force` and returns the cached world position ✅[^tn]. `## 6.1` shows what this does to real code.

### 3.2 Rotation: Euler angles vs quaternion

- **`rotation` and `rotationQuaternion`.** `rotation` is a `Vector3` of angles in radians around the local X, Y and Z axes, default (0, 0, 0), and assigning a new `Vector3` to it sets `rotationQuaternion` to `null`. When `rotationQuaternion` is set, only the quaternion is used and `rotation` is ignored; assigning a non-null quaternion resets `rotation` to (0, 0, 0). With `reIntegrateRotationIntoRotationQuaternion` (default `false`) set to true, you can keep updating `rotation` while a quaternion is set, and Babylon.js mixes both ✅[^tn].
- **Euler order.** `rotation` holds angles about X, Y and Z, applied in local space in the order Y, X, Z (yaw, pitch, roll). The same angles applied in the order Z, X, Y about the *world* axes give exactly the same orientation, and the local YXZ sequence equals `Quaternion.RotationYawPitchRoll(yaw, pitch, roll)` ✅[^d-rot].
- **`rotate(axis, amount, space)`** rotates by `amount` radians, in `Space.LOCAL` by default, and normalizes the axis. When no quaternion is set yet, it first sets `rotationQuaternion = rotation.toQuaternion()` and zeroes `rotation`, which is then no longer used. In `LOCAL` the new rotation is multiplied after the current quaternion; in `WORLD` the axis is first moved into the parent's space through the inverse parent world matrix, and the new rotation is multiplied before the current quaternion ✅[^tn].
- **`translate(axis, distance, space)`**, with `LOCAL` as the default, moves the node along its local axes; in `WORLD` it adds the displacement to the absolute position. `setAbsolutePosition` with a parent converts the world point into `position` through the inverse of the parent's world matrix ✅[^tn].

### 3.3 Parenting and unparenting

There are three ways to parent C to P: `meshC.parent = meshP`, `meshC.setParent(meshP)` and `meshP.addChild(meshC)` ✅[^d-parent]. They differ:

- **`parent` property:** sets the parent *without* keeping the node's current position in the scene ✅[^dts].
- **`setParent(node, preserveScalingSign = false, updatePivot = false)`** and **`addChild(mesh, preserveScalingSign = false)`**: the node remains exactly where it is, and its position and rotation are updated to match; to keep the current local values instead, assign the `parent` property. `setParent` composes the node's current local transform (without pivot) with the old parent's world matrix, multiplies the result by the inverse of the new parent's world matrix (both computed with `force`), and decomposes it back into scaling, rotation and position. If the node has a pivot, the pivot is applied after the parent is updated, so the node does *not* stay in place; `updatePivot = true` resets the pivot to identity to avoid this. `addChild` is equivalent to calling `setParent` on the child ✅[^tn].

Unparenting follows the same split. `meshC.parent = null` removes the parent *and* every transformation C received through it, so C visibly changes position, rotation and scale. `setParent(null)` and `removeChild` keep those transformations, so C does not visibly change ✅[^d-parent].

### 3.4 Pivots

- `setPivotMatrix(matrix, postMultiplyPivotMatrix = true)`: with `true`, the inverse of the pivot matrix is also applied at the end, which cancels the pivot's own transformation. `setPivotPoint(point, space = Space.LOCAL)`: a `WORLD` point is first moved into local space with the inverse world matrix, and the pivot is then set as a translation by −point, with post-multiplication on ✅[^tn].
- A parent is an alternative to a pivot: to rotate or scale a mesh about a chosen center, you rotate or scale the parent ✅[^d-parent].

### 3.5 Geometry: builders, vertex data, submeshes, bounds

- **`MeshBuilder.Create<MeshType>(name, options, scene)`** is the current way to create a mesh. `options` depends on the mesh type and can be empty, and `scene` is optional and defaults to the current scene. The older `Mesh.Create<MeshType>(name, …)` with positional parameters is deprecated and kept for backward compatibility ✅[^d-creation].
- **Vertex data and submeshes.** `VertexData.applyToMesh(mesh, updatable?)` associates the vertex data with the mesh, with `updatable` defaulting to `false`. A `SubMesh` holds `materialIndex`, `verticesStart`, `verticesCount`, `indexStart` and `indexCount`, and `SubMesh.AddToMesh(materialIndex, verticesStart, verticesCount, indexStart, indexCount, mesh, renderingMesh?, createBoundingBox?)` adds one to a mesh ✅[^dts].
- **Bounds.** `getBoundingInfo()` returns a *shallow* bounding of the mesh, which does not include children (but does include thin instances); for the bounds of all children, use `getHierarchyBoundingVectors`, which returns the world min and max vectors of the hierarchy under the node, with `includeDescendants` defaulting to `true`. `Mesh.refreshBoundingInfo()` recomputes the bounding box and sphere unless the bounding info is locked ✅[^dts].

### 3.6 Clones vs instances (introduction)

- **`mesh.clone(name, newParent, doNotCloneChildren, clonePhysicsImpostor)`** returns a new `Mesh`, and the source says it "must not get confused with createInstance()". `newParent` defaults to `null`, children are cloned unless `doNotCloneChildren` (default `false`), and the physics body is cloned by default ✅[^dts].
- **`mesh.createInstance(name)`** returns a new `InstancedMesh` built from the mesh. An instance's `material` getter returns the source mesh's material, and the instance exposes its `sourceMesh` and a `geometry` getter ("the mesh internal Geometry object") ✅[^dts].

Performance depth (thin instances, when instances pay off) belongs to a separate doc.

### 3.7 Picking

`scene.pick(x, y, predicate?, fastCheck?, camera?, trianglePredicate?)` launches a ray to try to pick a mesh at a screen position and returns a `PickingInfo` ✅[^dts]. Inside (`ray.core.ts` at 9.40.0):

1. **Camera.** The picking ray is built from the `camera` argument, else `scene.activeCamera`, else `scene.cameraToUseForPointers` (`CreatePickingRayToRef`). Camera-dependent meshes (billboards, infinite distance) compute their world matrix with the `camera` argument, else `scene.cameraToUseForPointers`, else `scene.activeCamera` ✅[^ray].
2. **Filter.** With a predicate, only the predicate decides which meshes are tested. Without one, a mesh is skipped when it is not enabled, not `isVisible` or not `isPickable`. Multi-picking uses the same rule, and `PickWithRay` runs through the same internal pick as `Pick`. `layerMask` is not part of this filter ✅[^ray].
3. **Hit selection.** With `fastCheck`, the first mesh hit is returned at once. Otherwise the loop keeps the closest hit, and an empty `PickingInfo` is returned when nothing is hit ✅[^ray].

`pickWithRay` converts the world ray into each mesh's local space itself. With `Ray.intersectsMesh` you must do that conversion yourself, using the inverse of the mesh's world matrix ✅[^d-picking].

### 3.8 Camera inputs and `attachControl`

- A camera handles input only after its `attachControl` method is called, and `detachControl` revokes it. `noPreventDefault` defaults to `false`, so `preventDefault()` is called on every canvas mouse click and touch event ✅[^d-inputs].
- `Camera.attachControl(noPreventDefault?)` is the 9.40.0 signature. The overload `attachControl(ignored, noPreventDefault?)` exists only for backward compatibility, and its first parameter is ignored. The input manager has `add(input)`, `remove(input)` (for example `camera.inputs.attached.mouse`), `removeByType(typeName)` and `clear()`, which removes all attached inputs ✅[^dts].
- `ArcRotateCamera.attachControl(ignored, noPreventDefault, useCtrlForPanning = true, panningMouseButton = 2)` attaches its inputs with `inputs.attachElement(noPreventDefault)`, and the `ArcRotateCamera` constructor adds keyboard, mouse-wheel and pointer inputs by default ✅[^arc].
- `camera.inputs` is the legacy plugin-style manager. It still applies to `FreeCamera`, `UniversalCamera`, `FollowCamera` and `FlyCamera`, while `ArcRotateCamera` and `GeospatialCamera` already use the newer declarative `inputMap` system. On those two, legacy flags such as `useCtrlForPanning` and `inertia` still work through a bridge, "but new customizations should prefer the new system" ✅[^d-inputs].
- One input can be turned off with `camera.inputs.attached.mouse.detachControl()` and turned back on with `camera.inputs.attachInput(...)`. A custom input implements `getClassName`, `getSimpleName` (whose result becomes the short name under `camera.inputs.attached`), `attachControl` and `detachControl`; `detachControl` must release all pointers, closures and event listeners, and the optional `checkInputs` is called on every rendered frame, so no `requestAnimationFrame` is needed ✅[^d-inputs].

### 3.9 Several cameras, viewports and layer masks

- `scene.activeCameras` holds every active camera (`## 2.3`). Each camera draws into its `viewport`, which defaults to `Viewport(0, 0, 1.0, 1.0)`, the full screen. A camera's `layerMask` field is declared as `0x0fffffff`, and its constructor sets it from `scene.defaultCameraLayerMask` ✅[^cam].
- The scene options `defaultCameraLayerMask` and `defaultRenderableLayerMask` set the mask given to new cameras and new renderable objects, and both default to `0x0fffffff` ✅[^dts].
- A `layerMask` can be any number from 0 to 0xFFFFFFFF. To compute visibility, two masks are ANDed, and the object is visible when the result is not 0 ✅[^d-layermask].

## 4. Worked examples

### 4.1 Euler angles as a sequence of `rotate` calls

On a newly created mesh (zero rotation), these three calls produce the same orientation as setting `rotation` directly ✅[^d-rot]:

```js
mesh.rotate(Axis.Y, yaw, Space.LOCAL);
mesh.rotate(Axis.X, pitch, Space.LOCAL);
mesh.rotate(Axis.Z, roll, Space.LOCAL);
// same orientation as:
mesh.rotation = new Vector3(pitch, yaw, roll);
```

Note the argument order: the `Vector3` is (x = pitch, y = yaw, z = roll), while the rotations run Y, then X, then Z.

### 4.2 A parent that spins while its child drifts

The docs' satellite example runs this after every render ✅[^d-parent]:

```js
box.rotate(Axis.Y, Math.PI / 150, Space.LOCAL);   // parent spins about its own axes
box.rotate(Axis.X, Math.PI / 200, Space.LOCAL);
box.translate(new Vector3(-1, -1, -1).normalize(), 0.001, Space.WORLD); // parent drifts in world space
small.translate(Axis.Y, 0.001, Space.LOCAL);      // child moves along its local Y
```

`small` is the child, so its local Y axis turns with `box`: its own code only moves it "up" in its local frame, while that frame keeps turning.

### 4.3 A `TransformNode` as a center of transformation

```js
const CoT = new TransformNode("root"); // CoT = center of transformation
box.parent = CoT;
// each frame:
box.position.x += 0.01;
```

The docs show that `box.position.x += 0.01` then moves the box along the *rotating* X axis of the center of transformation, and that anything parented to the center moves with it ✅[^d-tnode].

### 4.4 Picking with a predicate

The docs' laser example sets `box.isPickable = false`, because the ray starts at the box's center and would otherwise hit the box from inside. It then passes a predicate:

```js
function predicate(mesh) {
  if (mesh == box2 || mesh == box) return false;
  return true;
}
const hit = scene.pickWithRay(ray, predicate);
```

With a predicate, `isPickable = false` no longer matters, which is why the predicate also excludes `box`. The result: only `box3` and `box4` grow, "as if box2 were transparent to the ray" ✅[^d-picking].

### 4.5 Layer-mask arithmetic

With `camera.layerMask = 35` and `mesh.layerMask = 2`, 35 & 2 = 2 ≠ 0, so the mesh is visible from the camera. By default all masks are `0x0FFFFFFF`, so everything passes. The top 4 bits are unset, so to hide a mesh from a default camera you give the mesh `0x10000000`, `0x20000000`, `0x40000000` or `0x80000000`: for example, 0x10000000 & 0x0FFFFFFF = 0 ✅[^d-layermask].

### 4.6 Replacing a camera's keyboard input

The docs replace the default keyboard movement of a `FreeCamera` with left and right arrow keys that turn the camera in place ✅[^d-inputs]:

```js
camera.inputs.removeByType("FreeCameraKeyboardMoveInput");
const FreeCameraKeyboardRotateInput = function () {
  this._keys = [];
  this.keysLeft = [37];   // left arrow
  this.keysRight = [39];  // right arrow
  this.sensibility = 0.01;
};
// in checkInputs, for each held key:
//   left  -> camera.cameraRotation.y += this.sensibility
//   right -> camera.cameraRotation.y -= this.sensibility
```

## 5. Reference & invariants

### 5.1 Defaults and signatures (9.40.0)

| Item | Value |
|---|---|
| `MeshBuilder.CreateBox(name, options?, scene?)` | `size` 1; `width`, `height` and `depth` default to `size`; `sideOrientation` `Mesh.FRONTSIDE`; `updatable` `false` ✅[^dts] |
| `isPickable`; mesh `layerMask` | `AbstractMesh.DefaultIsPickable`, which is `true` unless changed; `0x0FFFFFFF` ✅[^dts] |
| `Camera` | `fov` 0.8 radians; `maxZ` 10000; `PERSPECTIVE_CAMERA` is the default projection mode, `ORTHOGRAPHIC_CAMERA` the other ✅[^dts] |
| `new ArcRotateCamera(name, alpha, beta, radius, target, scene, setActiveOnSceneIfNoneActive = true)` | `alpha` = rotation along the longitudinal axis, `beta` = along the latitudinal axis, `radius` = distance from the target ✅[^arc] |
| `ArcRotateCamera` limits | `lowerAlphaLimit`, `upperAlphaLimit`, `lowerRadiusLimit` and `upperRadiusLimit` default to `null` (no limit); `lowerBetaLimit` 0.01 and `upperBetaLimit` `Math.PI - 0.01` ✅[^arc] |
| `ArcRotateCamera` clamping | `_checkLimits` clamps `alpha`, `beta` and `radius` to the limits that are not `null`; clamping the radius also zeroes the radius inertia ✅[^arc] |
| `scene.multiPick`, `scene.pickWithRay` | `multiPick(x, y, predicate?, camera?, trianglePredicate?)` returns an array of `PickingInfo`, and a `null` camera means `scene.activeCamera`. `pickWithRay(ray, predicate?, fastCheck?, trianglePredicate?)` can pick a triangle from its front or back side and returns a nullable `PickingInfo` ✅[^dts] |

### 5.2 Rules a user must follow

| Rule | Source wording |
|---|---|
| Do not use non-uniform scaling (different values per axis) on a parent node: it "is not supported", because decomposing such a matrix would need shear support ✅[^d-parent] | not supported |
| To allow user input, "a camera must be attached to the canvas" with `attachControl` ✅[^d-camintro] | must |
| A `MultiMaterial`'s `subMaterials` "need to be ordered according to the submeshes order in the associated mesh" ✅[^dts] | need to |
| With a `null` predicate, a mesh "must be enabled, visible and with isPickable set to true" to be picked by `scene.pick` ✅[^dts] | must |
| `FreeCamera`: "Please consider using the new UniversalCamera instead", which adds gamepad support. `GamepadCamera` is kept only for backward compatibility: "Please use the UniversalCamera instead as both are identical" ✅[^dts] | please consider / please use |
| `FollowCamera`: since version 2.5, set the followed mesh with `camera.lockedTarget = targetMesh`; `camera.target = targetMesh` is the form for version 2.4 and earlier ✅[^d-camintro] | (version note) |

## 6. Trade-offs, pitfalls & misconceptions

| Symptom | Cause | Fix | Entry |
|---|---|---|---|
| A matrix read right after a change is stale | The world matrix is cached and updated at render time | `computeWorldMatrix(true)` | 6.1 |
| A click hits a mesh the camera does not show | Picking ignores `layerMask` | A predicate that ANDs the masks | 6.2 |
| `rotation` changes do nothing | `rotationQuaternion` is set | Set the quaternion, or assign a new `rotation` vector | 6.4 |
| A child jumps when parented | `parent =` keeps local values | `setParent` / `addChild` | 6.5 |
| A group's bounds are too small | `getBoundingInfo` is shallow | `getHierarchyBoundingVectors` | 6.6 |
| A skeleton-animated mesh does not animate in a second camera | The active camera's mask hides it, so its skeleton is not updated | `skeleton.prepare()` before each frame | 6.10 |

### 6.1 Misconception: "changing a transform updates the world matrix at once"

- **False belief:** after changing a transform, for example `mesh.position.x = …` or `setAbsolutePosition(…)`, `getWorldMatrix()` already reflects the change.
- **What holds instead:** the world matrix is updated lazily: without `force`, `computeWorldMatrix` can return the matrix cached earlier in the current render (`## 3.1`). RaananW explained on the forum in April 2025 that the matrix is brought up to date during rendering, so code that needs it on the first frame must force-compute it by passing `true`, and that older code worked only because of a bug that forced the computation. Deltakosh confirmed this is intended: Babylon.js waits for the render phase to update "as late as possible" ✅[^f-wm].
- **Harm:** a user upgrading from 5.2.0 found the matrix no longer updated right after `setAbsolutePosition`, and had to add `computeWorldMatrix(true)` "in a bunch of places" to keep the code working ✅[^f-wm].
- **Do instead:** call `node.computeWorldMatrix(true)` before reading a matrix you changed in the same frame.

### 6.2 Misconception: "picking respects `layerMask` and the camera"

- **False belief:** a mesh hidden from a camera by `layerMask` cannot be picked, and passing a camera to `scene.pick` limits picking to what that camera sees.
- **What holds instead:** the pick filter is the predicate, or else enabled + visible + `isPickable`, with no `layerMask` test (`## 3.7`). Deltakosh answered on the forum in June 2025 that picking "is not related to layerMask" and can hit hidden objects, that the camera only sets the point of view, and that filtering is the predicate's job ✅[^f-lm].
- **Harm and fix:** with 3 cameras each showing one sphere, a click always hit `sphere1`, even where its mask hid it. The fix posted in that thread passes a predicate that ANDs the masks, plus the camera ✅[^f-lm]:

```js
const pickInfo = scene.pick(scene.pointerX, scene.pointerY,
  (m) => (m.layerMask & scene.activeCamera.layerMask) !== 0,
  false, scene.activeCamera);
```

With several active cameras, pass the camera you want to `scene.pick` explicitly: with no camera, `scene.pick` builds its ray from `scene.activeCamera` first, and from `scene.cameraToUseForPointers` only when there is no active camera ✅[^ray].

### 6.3 Misconception: "a `null` `rotationQuaternion` means the rotation was lost"

- **False belief:** after loading a glTF file into a right-handed scene, the loader-created `__root__` node has `rotationQuaternion === null`, so its imported rotation is gone.
- **What holds instead:** a `null` quaternion only means the node uses its Euler `rotation` (`## 3.2`). A Documentation pull request merged on 2026-10-22 explains why the loader-created root can use Euler rotation in right-handed scenes, unlike authored nodes, and shows how to initialize a missing quaternion while keeping the root's current rotation ✅[^pr-docs].
- **Harm:** the null quaternion "can be mistaken for lost imported rotation", and an application that initializes the quaternion without care replaces the root's existing rotation, which the pull request's example avoids ✅[^pr-docs].
- **Do instead:** derive the quaternion from the current Euler angles, as `rotate()` does with `rotation.toQuaternion()` (`## 3.2`).

### 6.4 Setting `rotation` while `rotationQuaternion` is set

Once `rotationQuaternion` is non-null, `rotation` is ignored, and every `rotate()` call switches the node to a quaternion (`## 3.2`). So a later `mesh.rotation.y += 0.1` does nothing visible. Assigning a whole new `Vector3` to `rotation` sets the quaternion back to `null`, and `reIntegrateRotationIntoRotationQuaternion` makes Babylon.js mix both (`## 3.2`).

### 6.5 `parent =` vs `setParent`: jumps, order and pivots

- Assigning `parent` keeps the child's *local* values, so the child jumps to the same offset in the parent's frame; `setParent` keeps its *world* placement, except with a pivot and `updatePivot = false` (`## 3.3`).
- The docs warn that the three parenting methods "will not always match perfectly": with `setParent` or `addChild`, the order in which you position and rotate the parent changes the result, and with the `parent` property it does not ✅[^d-parent]. This is consistent with the source, where `setParent` computes the child's new local transform from the parent's world matrix at the moment it runs (`## 3.3`).
- With negative scaling on a parent, the child's local transform assumes all axes are positive by default, for legacy reasons. `addChild` and `removeChild` take a second boolean that preserves the sign when `true` ✅[^d-parent].

### 6.6 `getBoundingInfo` leaves out the children

`getBoundingInfo()` is shallow (`## 3.5`), so a group parent reports only its own bounds. Use `getHierarchyBoundingVectors()` for the whole hierarchy.

### 6.7 `pickWithRay`'s doc comment is narrower than its code

The 9.40.0 doc comment of `pickWithRay` says that with a `null` predicate "a mesh must have isPickable set to true", and mentions neither enabled nor visible ✅[^dts]. The code runs the same filter as `pick`, which also skips disabled and invisible meshes ✅[^ray]. Both are Rank 1 sources; the code is what runs, so `## 3.7` follows the code.

### 6.8 `attachControl(canvas, true)` in the docs

The camera introduction still writes `camera.attachControl(canvas, true)` and says the second parameter defaults to `false` ✅[^d-camintro]. In 9.40.0 the first parameter of that form is ignored and kept only for backward compatibility; the declared signature is `attachControl(noPreventDefault?)` (`## 3.8`).

A related bug, fixed in a pull request merged on 2022-08-31: inputs added *after* `attachControl` had been called did not get the `noPreventDefault` value ✅[^pr-input].

### 6.9 How the docs word the camera family

- The camera introduction says `UniversalCamera` "extends and replaces the Free Camera, the Touch Camera and the Gamepad Camera, which are all still available" ✅[^d-camintro]. In the class tree, `UniversalCamera` extends `TouchCamera` (which extends `FreeCamera`), and `GamepadCamera` is a *subclass* of `UniversalCamera` whose own comment says it is kept for backward compatibility and identical to `UniversalCamera` (`## 2.1`, `## 5.2`).
- The cameras overview calls `followCamera` "a free camera version" next to the arc rotate version `arcFollowCamera` ✅[^d-cams]. Both classes extend `TargetCamera`, not `FreeCamera` (`## 2.1`).

### 6.10 Layer masks and skeleton animation

If the active camera's `layerMask` hides meshes animated with skeletons, other cameras that show those meshes do not show the animation, because the skeletons are not updated. The docs' fix calls `skeleton.prepare()` on each mesh's skeleton from `scene.onBeforeRenderObservable` ✅[^d-layermask].

### 6.11 Multiview is not split-screen

The docs page "Multiview" covers the WebGL Multiview extension, which renders several views (such as each eye in VR) in one render pass, about 1.5 to 2 times faster. It renders to a texture array, which can break custom post-processing; the highlight layer, for one, has no effect ✅[^d-multiview]. It is not the `activeCameras` + `viewport` set-up of `## 3.9`.

### 6.12 Several cameras in one scene see the same meshes, and viewports do not limit events

- Deltakosh (forum, April 2019): two cameras in one scene can see the same objects, and to filter meshes per camera you set `layerMask` on both cameras and meshes ✅[^f-pickcam].
- For a small corner compass over a main view, he recommended two scenes rather than a second camera (forum, February 2020). Both scenes listen to canvas events. He suggested shrinking the camera `viewport` to reduce where a camera gets events; after a user showed both scenes still fired, he called it "a bad idea" and said to switch the active scene with `attachControl`/`detachControl` ✅[^f-multicam].

### 6.13 GPU picking (from v8.0) checks less

The docs' `GPUPicker` (from Babylon.js 8.0) does not check a mesh's enabled state, so a disabled mesh left in the picking list gives invalid results. It still picks meshes with `visibility = 0` or material alpha 0, but not meshes with `isVisible = false` ✅[^d-picking].

## References

- [babylon.module.d.ts (type declarations of the babylonjs 9.40.0 npm package)](https://cdn.jsdelivr.net/npm/babylonjs@9.40.0/babylon.module.d.ts) — Babylon.js team, 2026. Rank 1. Backs: the class hierarchy, the `parent` contract, `rotationQuaternion` handling, picking signatures, `MeshBuilder`, `VertexData`, `SubMesh` and bounding info, clones and instances, camera inputs and `attachControl`, scene options, and camera defaults (§2, §3, §5, §6.7). [^dts]
- [transformNode.pure.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Meshes/transformNode.pure.ts) — Babylon.js team, 2026. Rank 1. Backs: `computeWorldMatrix`, rotation, `rotate`/`translate`, `setParent`/`addChild`, and pivots (§3.1–3.4). [^tn]
- [ray.core.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Culling/ray.core.ts) — Babylon.js team, 2026. Rank 1. Backs: the picking camera, filter and hit selection (§3.7, §6.2, §6.7). [^ray]
- [camera.pure.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Cameras/camera.pure.ts) — Babylon.js team, 2026. Rank 1. Backs: `viewport`, `layerMask` and its default (§2.3, §3.9). [^cam]
- [arcRotateCamera.pure.js in @babylonjs/core 9.40.0](https://cdn.jsdelivr.net/npm/@babylonjs/core@9.40.0/Cameras/arcRotateCamera.pure.js) — Babylon.js team, 2026. Rank 1. Backs: the `ArcRotateCamera` constructor, limits, default inputs and `attachControl` (§3.8, §5.1). [^arc]
- [Meshes](https://doc.babylonjs.com/features/featuresDeepDive/mesh) — Babylon.js documentation, living. Rank 1. Backs: what a mesh is (§1). [^d-mesh]
- [Cameras](https://doc.babylonjs.com/features/featuresDeepDive/cameras) — Babylon.js documentation, living. Rank 1. Backs: the follow camera wording (§6.9). [^d-cams]
- [Camera Introduction](https://doc.babylonjs.com/features/featuresDeepDive/cameras/camera_introduction) — Babylon.js documentation, living. Rank 1. Backs: attaching a camera, `lockedTarget`, Universal Camera wording (§5.2, §6.8, §6.9). [^d-camintro]
- [Creating Meshes](https://doc.babylonjs.com/features/featuresDeepDive/mesh/creation) — Babylon.js documentation, living. Rank 1. Backs: the mesh kinds and `MeshBuilder` (§2.2, §3.5). [^d-creation]
- [Parents and Children](https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/parent_pivot/parent) — Babylon.js documentation, living. Rank 1. Backs: parenting, unparenting, non-uniform and negative scaling, the satellite example (§1, §3.3, §3.4, §4.2, §5.2, §6.5). [^d-parent]
- [Rotation Conventions](https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/center_origin/rotation_conventions) — Babylon.js documentation, living. Rank 1. Backs: the YXZ Euler order and its equivalents (§3.2, §4.1). [^d-rot]
- [Transform Node](https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/parent_pivot/transform_node) — Babylon.js documentation, living. Rank 1. Backs: a `TransformNode` as a center of transformation (§4.3). [^d-tnode]
- [Customizing Camera Inputs](https://doc.babylonjs.com/features/featuresDeepDive/cameras/customizingCameraInputs) — Babylon.js documentation, living. Rank 1. Backs: `attachControl`, the input manager, custom inputs (§3.8, §4.6). [^d-inputs]
- [Ray Casting (picking and collisions)](https://doc.babylonjs.com/features/featuresDeepDive/mesh/interactions/picking_collisions) — Babylon.js documentation, living. Rank 1. Backs: ray picking, predicates, `Ray.intersectsMesh`, GPU picking (§3.7, §4.4, §6.13). [^d-picking]
- [Layer Masks](https://doc.babylonjs.com/features/featuresDeepDive/scene/layermask) — Babylon.js documentation, living. Rank 1. Backs: the AND test, defaults, skeleton animation (§3.9, §4.5, §6.10). [^d-layermask]
- [Multiview](https://doc.babylonjs.com/features/featuresDeepDive/cameras/multiViewsPart1) — Babylon.js documentation, living. Rank 1. Backs: what multiview is and its limits (§6.11). [^d-multiview]
- [What was the bug fixed in PR 12504?](https://forum.babylonjs.com/t/what-was-the-bug-fixed-in-pr-12504/57990) — Babylon.js forum (answers by RaananW and Deltakosh), 2025. Rank 6. Backs: lazy world-matrix updates (§6.1). [^f-wm]
- [Bug with layerMask](https://forum.babylonjs.com/t/bug-with-layermask/58864) — Babylon.js forum (answer by Deltakosh), 2025. Rank 6. Backs: picking ignores `layerMask` (§6.2). [^f-lm]
- [Scene.onPointerObservable and multiple active cameras and layerMasks](https://forum.babylonjs.com/t/scene-onpointerobservable-and-multiple-active-cameras-and-layermasks-how-to-get-whats-picked-from-a-specific-camera-layer/2556) — Babylon.js forum (answers by Deltakosh), 2019. Rank 6. Backs: several cameras and `layerMask` (§6.12). [^f-pickcam]
- [Multi-Camera controls](https://forum.babylonjs.com/t/multi-camera-controls/8462) — Babylon.js forum (answers by Deltakosh), 2020. Rank 6. Backs: two scenes vs two cameras (§6.12). [^f-multicam]
- [BabylonJS/Documentation pull request 1652](https://github.com/BabylonJS/Documentation/pull/1652) — Babylon.js team, 2026. Rank 6. Backs: the glTF `__root__` quaternion note (§6.3). [^pr-docs]
- [BabylonJS/Babylon.js pull request 12927](https://github.com/BabylonJS/Babylon.js/pull/12927) — Babylon.js team, 2022. Rank 6. Backs: the `noPreventDefault` bug fix (§6.8). [^pr-input]

## Related

- `knowledge/threejs/`: the Three.js scene graph (another session; may not exist yet).
- `knowledge/javascript/browser/ui-events-mouse-pointer-keyboard.md`: the browser pointer events that camera inputs and picking build on.
