---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/scene-graph
status: verified
applies-to: ["Babylon.js 9.40.0 (major 9)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/scene-graph/meshes-and-cameras-deep-dive.md]
tags: [babylonjs, scene-graph, node, transform-node, world-matrix, parenting, set-parent, pivot, rotation-quaternion, euler-angles, space]
ranked-sources: true
---

# Nodes, transforms and parenting in Babylon.js

## Summary
**TL;DR:** Every scene object in Babylon.js is a `Node`; a `TransformNode` adds `position`, `rotation` and `scaling`, and meshes derive from it ✅[^dts]. A node's world matrix is its local matrix (scaling, rotation, translation, with an optional pivot) multiplied by its parent's world matrix, and `computeWorldMatrix` can return a cached matrix unless the node is marked dirty or you pass `force = true` ✅[^tn]. Assigning `parent` keeps the child's local values; `setParent` and `addChild` keep its place in the world instead ✅[^dts][^tn].
**Use this when:** you build a hierarchy (a wheel on a car, a light on a lamp), choose between `parent =`, `setParent` and `addChild`, use a pivot, mix `rotation` and `rotationQuaternion`, work in `Space.LOCAL` or `Space.WORLD`, or read a world matrix or absolute position right after changing a transform.
**Not this doc:** geometry, bounding boxes, clones, instances and picking → `babylonjs/scene-graph/meshes-and-instances.md`; camera classes and inputs → `babylonjs/scene-graph/cameras-and-inputs.md`; freezing world matrices for speed → `babylonjs/performance/`.

## Problem
A scene places many objects relative to each other, and writing each object's world coordinates by hand breaks as soon as anything moves. Babylon.js solves this with a tree of nodes, but the tree has three traps. The three ways to parent a node "will not always match perfectly" ✅[^d-parent]. The world matrix is cached, so `getAbsolutePosition()`, which calls `computeWorldMatrix()` without `force`, returns the cached world position ✅[^tn]. And a node has two rotation properties: once `rotationQuaternion` is set, the source's doc comment says `rotation` is ignored ✅[^tn].

## Mental model
**Analogy:** a hanging mobile. Each arm (a node) holds its pieces at fixed offsets; turn the arm that holds the Earth and the Moon swings with it, without anyone recomputing the Moon's position in the room. The arm is a `TransformNode`, the offsets are `position`, `rotation` and `scaling`, and the Moon's position in the room is its world matrix. Making mesh P the parent of mesh C makes P's local axes C's frame of reference, and moving, rotating or scaling P does the same to C ✅[^d-parent].

**Artifact:** the class line and the arm in code.

```js
// Node → TransformNode → AbstractMesh → Mesh (and InstancedMesh); cameras: Node → Camera
const arm = new TransformNode("arm");              // not rendered, a center of transformation
const moon = MeshBuilder.CreateSphere("moon", {}, scene);
moon.parent = arm;                                 // moon's offsets are now in arm's frame
moon.position.x = 3;                               // 3 units along arm's local X
scene.onBeforeRenderObservable.add(() => { arm.rotation.y += 0.01; }); // moon orbits
```

The docs show the same with a `TransformNode` as parent: a child's `box.position.x += 0.01` runs along the rotating X axis of the parent, and anything parented to it moves with it ✅[^d-tnode].

## How it works

### The node classes
The 9.40.0 type declarations give each class one job ✅[^dts]:
- `Node` is the basic class of every scene object, meshes, lights and cameras included.
- `TransformNode` extends `Node`. It is never rendered and serves as a center of transformation; the comment says this can decrease memory use and increase rendering speed compared with an empty mesh as parent, and is less complicated than a pivot matrix.
- `AbstractMesh` extends `TransformNode` and stores the properties common to all meshes; `Mesh` extends `AbstractMesh` and represents renderable models; `InstancedMesh` extends `AbstractMesh` directly, as an instance of a source mesh.
- `Space` names the frame a transform call works in: `LOCAL = 0` (object space), `WORLD = 1`, `BONE = 2`.

### Computing the world matrix
**4 actors:**
- **Your code** — its job: change `position`, `rotation`, `rotationQuaternion` or `scaling`, via the node's properties.
- **`computeWorldMatrix(force, camera)`** — its job: return the node's world matrix, via a cache check, then composition.
- **The parent** — its job: supply its own world matrix, via `parent.getWorldMatrix()`.
- **The scene** — its job: number each render, via the render id that the cache check compares.

```text
your code: node.position.x = 2
        │
        ▼
computeWorldMatrix(force = false)
  ├─ frozen and not dirty? ──────────────▶ return frozen matrix
  ├─ not dirty, no force, and computed
  │  this render id or synchronized? ────▶ return cached matrix
  └─ else: local = S × R × T (pivot optional)
           world = local × parent world   (or local, without a parent)
```

1. **Frozen shortcut.** `computeWorldMatrix`: a frozen world matrix is returned as it is unless the node is marked dirty ✅[^tn].
2. **Cache check.** `computeWorldMatrix`: when the node is not dirty and `force` is false, it returns the cached matrix if the node was already computed during the current render id or is synchronized (for a camera-dependent node, the cached camera must also match) ✅[^tn]. A node is not synchronized when its position, scaling, rotation or `rotationQuaternion` is dirty, its pivot changed, it uses infinite distance, or it is a billboard ✅[^tn]. The render-id test and the synchronized test are alternatives, so a node already computed during this render passes the cache check whatever the state of its properties, unless the node itself is marked dirty or `force` is true ✅[^tn].
3. **Scaling.** `computeWorldMatrix`: each axis of `scaling` is multiplied by `scalingDeterminant` ✅[^tn].
4. **Rotation.** `computeWorldMatrix`: a set `rotationQuaternion` is the rotation; otherwise the Euler angles go through `Quaternion.RotationYawPitchRollToRef(rotation.y, rotation.x, rotation.z, …)` ✅[^tn].
5. **Local matrix.** `computeWorldMatrix`: without a pivot, `Matrix.ComposeToRef(scaling, rotation, translation, …)`; with one, pivot × scaling × rotation, then the inverse pivot when post-multiplication is on, then the position added as a translation ✅[^tn].
6. **Parent.** `computeWorldMatrix` → parent: with `force` true, the parent's world matrix is first recomputed with `force`. For a node that is not a billboard, world = local × parent world (a node attached to a bone uses the bone's final matrix and its referral node instead); without a parent, world = local ✅[^tn].

### Rotation: Euler angles and the quaternion
- `rotation` is a `Vector3` of radians around the local X, Y and Z axes, default (0, 0, 0); assigning a new `Vector3` to it sets `rotationQuaternion` to `null` ✅[^tn].
- Setting a non-null `rotationQuaternion` resets `rotation` to (0, 0, 0), and the doc comment says only the quaternion is then used ✅[^tn]. With `reIntegrateRotationIntoRotationQuaternion` (default `false`) set to `true`, "you can keep updating rotation" and Babylon.js mixes both ✅[^tn].
- Babylon.js applies the three angles in local space in the order Y, X, Z (yaw, pitch, roll); the same angles applied Z, X, Y about the world axes give exactly the same orientation, and the quaternion form is `Quaternion.RotationYawPitchRoll(yaw, pitch, roll)` ✅[^d-rot].

### Local and world space
- `rotate(axis, amount, space)` rotates by `amount` radians, in `Space.LOCAL` by default, and normalizes the axis. If no quaternion is set yet, it first sets `rotationQuaternion` from `rotation.toQuaternion()` and zeroes `rotation` ✅[^tn].
- In `LOCAL` the new rotation multiplies after the current quaternion; in `WORLD` the axis is first moved into the parent's space through the inverse parent world matrix, and the new rotation multiplies before the current quaternion ✅[^tn].
- `translate(axis, distance, space)`, `LOCAL` by default, moves along the node's local axes; in `WORLD` it adds the displacement to the absolute position ✅[^tn].
- The docs' satellite example mixes both spaces: each frame the parent box rotates in `Space.LOCAL` and drifts with `translate(…, Space.WORLD)`, while the child translates along its own local Y, which turns with the parent ✅[^d-parent].
- `setAbsolutePosition(point)` with a parent converts the world point into `position` through the inverse of the parent's world matrix; without a parent it copies the point into `position` ✅[^tn].

### Parenting and unparenting
The docs list three ways to parent C to P: `meshC.parent = meshP`, `meshC.setParent(meshP)` and `meshP.addChild(meshC)` ✅[^d-parent].
- **`parent` property:** sets the parent "without keeping the current position in the scene" ✅[^dts].
- **`setParent(node, preserveScalingSign = false, updatePivot = false)`:** the node remains where it is and its position and rotation are updated ✅[^tn]. It composes the current local transform (without pivot) with the old parent's world matrix, multiplies by the inverse of the new parent's world matrix (both computed with `force`), and decomposes the result back into scaling, rotation and position ✅[^tn].
- **`addChild(mesh, preserveScalingSign = false)`:** equivalent to calling `setParent` on the child ✅[^tn].
- **Observed:** in a headless run on 9.40.0, with a parent at x = 10 and a child at x = 1 (no parent yet), `child.parent = parent` left the child at local x 1 and world x 11, while `child.setParent(parent)` gave local x −9 and world x 1 ✅[^lab].
- **Unparenting:** `meshC.parent = null` also removes every transformation C received through P, so C visibly changes position, rotation and scale; `setParent(null)` and `removeChild` keep them, so C never visibly changes ✅[^d-parent].

### Pivots
- `setPivotMatrix(matrix, postMultiplyPivotMatrix = true)`: with `true`, the inverse of the pivot matrix is also applied at the end, which cancels the pivot's own transformation ✅[^tn].
- `setPivotPoint(point, space = Space.LOCAL)`: a `WORLD` point is first moved into local space with the inverse world matrix; the pivot is then a translation by −point, with post-multiplication on ✅[^tn].
- A parent is the alternative to a pivot: to rotate or scale a mesh about a chosen center, rotate or scale its parent ✅[^d-parent].

## Worked example
Two fresh boxes `a` and `b` (zero rotation) reach one orientation by the two rotation routes, with yaw = 0.5, pitch = 0.2 and roll = 0.1 radians:

```js
a.rotation = new Vector3(0.2, 0.5, 0.1);      // (x = pitch, y = yaw, z = roll)
b.rotate(Axis.Y, 0.5, Space.LOCAL);           // yaw first
b.rotate(Axis.X, 0.2, Space.LOCAL);           // then pitch
b.rotate(Axis.Z, 0.1, Space.LOCAL);           // then roll
```

| Step | Box `a` | Box `b` |
|---|---|---|
| Assigning `rotation` | `rotationQuaternion` becomes `null` ✅[^tn] | — |
| First `rotate` | — | `rotationQuaternion` is set from `rotation.toQuaternion()` and `rotation` becomes (0, 0, 0) ✅[^tn] |
| Each `rotate` in `LOCAL` | — | the axis rotation multiplies after the current quaternion ✅[^tn] |
| `computeWorldMatrix` | rotation = `RotationYawPitchRoll(0.5, 0.2, 0.1)` from the Euler angles ✅[^tn] | rotation = the stored quaternion ✅[^tn] |
| Result | same orientation as `b`: the local Y, X, Z sequence on a mesh with zero rotation equals setting `rotation = (pitch, yaw, roll)` ✅[^d-rot] | same orientation as `a` ✅[^d-rot] |

Note the argument order: the `Vector3` reads (pitch, yaw, roll), while the calls run Y, then X, then Z.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Reading `getWorldMatrix()` or `getAbsolutePosition()` right after changing a transform | Without `force`, `computeWorldMatrix` can return the matrix cached earlier in the current render ✅[^tn]. RaananW answered on the forum (April 2025) that the matrix is brought up to date during rendering, and code that needs it on the first frame must call `computeWorldMatrix(true)` ✅[^f-wm]. In a headless run on 9.40.0, after `position.x += 5` on a mesh rendered once, `getWorldMatrix()` and `absolutePosition` still gave an x translation of 0; after `computeWorldMatrix(true)` it was 5 ✅[^lab] | Deltakosh confirmed the engine waits for the render phase "to update as late as possible" ✅[^f-wm] |
| Old code that relied on an immediate update | The reporter said that before the fix, on 5.2.0 compared with "something like 6.0", the matrix was recomputed right after `setAbsolutePosition`; doing an upgrade, they had to add `computeWorldMatrix(true)` "in a bunch of places" ✅[^f-wm] | The answer: it used to work because of a bug that force-computed the matrix even when not forced ✅[^f-wm] |
| Changing `rotation` while `rotationQuaternion` is set | The doc comment says `rotation` is then ignored, and a `rotate()` call on a node without a quaternion gives it one ✅[^tn]. In a headless run on 9.40.0, once an identity `rotationQuaternion` was set on a `TransformNode`, `rotation.y = π` had no effect on the world matrix, which kept the identity rotation, while `rotation.y` still read 3.142 ✅[^lab] | `computeWorldMatrix` uses the quaternion whenever it is set; assigning a whole new `Vector3` to `rotation` nulls it, and `reIntegrateRotationIntoRotationQuaternion` mixes both ✅[^tn] |
| `setParent` or `addChild` after moving the parent, vs before | The order in which you position and rotate the parent changes the result; with the `parent` property it does not ✅[^d-parent] | `setParent` computes the child's new local transform from the parent's world matrix at the moment it runs ✅[^tn] |
| `setParent` on a node with a pivot | The node does not stay in place ✅[^tn] | The pivot is applied after the parent is updated; `updatePivot = true` resets the pivot to identity ✅[^tn] |
| Parent with negative scaling | The child's local transform assumes all axes are positive, for legacy reasons; some axes may change sign ✅[^d-parent] | Pass `true` as the second argument of `addChild` and `removeChild` to preserve the sign ✅[^d-parent] |
| Parent with non-uniform scaling (different per axis) | "Not supported" on parent nodes ✅[^d-parent] | Decomposing such a matrix would need shear mapping, left out for performance ✅[^d-parent] |
| Frozen world matrix | `computeWorldMatrix` returns it as it is unless the node is marked dirty ✅[^tn] | Freezing is a performance tool → `babylonjs/performance/` |
| glTF `__root__` node with `rotationQuaternion === null` in a right-handed scene | It "can be mistaken for lost imported rotation"; a Documentation pull request merged on 2026-10-22 explains why the loader-created root can use Euler rotation and shows quaternion initialization that preserves it ✅[^pr-docs] | A `null` quaternion means the node uses its Euler `rotation` ✅[^tn] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `parent =` | The documented choice when you do not want to preserve the current rotation and position ✅[^tn]; the order in which the parent is positioned and rotated does not change the result ✅[^d-parent] | Does not keep the node's current position in the scene ✅[^dts] |
| `setParent` / `addChild` | The node stays where it is in the world ✅[^tn] | Result depends on when the parent was positioned and rotated ✅[^d-parent]; a pivot breaks the guarantee unless `updatePivot` ✅[^tn] |
| `TransformNode` as a center of transformation | Can decrease memory use and increase rendering speed compared with an empty mesh as parent; less complicated than a pivot matrix ✅[^d-tnode] | One more node in the tree |
| Pivot (`setPivotPoint`, `setPivotMatrix`) | Sets the center of rotation and scaling on the mesh itself, the alternative to a parent ✅[^d-parent] | `setParent` then does not keep the node in place unless `updatePivot` is true ✅[^tn] |

## Takeaways
- Call `node.computeWorldMatrix(true)` before reading a matrix or absolute position you changed in the same frame. [rule-candidate]
- Use `setParent` or `addChild` to reparent without a visible jump, and `parent =` when the child's local offsets must be kept. [rule-candidate]
- Pick one rotation representation per node: once a node has a `rotationQuaternion`, change the quaternion, not `rotation.x/y/z`. [rule-candidate]
- Keep parent scaling uniform; non-uniform scaling on a parent is not supported.
- Use an empty `TransformNode`, not an empty mesh, as a center of transformation.

## Verification status
- Verified: 72 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [babylon.module.d.ts (type declarations of the babylonjs 9.40.0 npm package)](https://cdn.jsdelivr.net/npm/babylonjs@9.40.0/babylon.module.d.ts) — Babylon.js team, 2026. Rank 1. Backs: the node classes, `Space`, the `parent` contract. [^dts]
- [transformNode.pure.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Meshes/transformNode.pure.ts) — Babylon.js team, 2026. Rank 1. Backs: `computeWorldMatrix`, `rotation` and `rotationQuaternion`, `rotate`/`translate`, `setAbsolutePosition`, `setParent`/`addChild`, pivots. [^tn]
- [Parents and Children](https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/parent_pivot/parent) — Babylon.js documentation, living. Rank 1. Backs: parenting and unparenting, order of parent transforms, non-uniform and negative scaling, parent as pivot alternative. [^d-parent]
- [Rotation Conventions](https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/center_origin/rotation_conventions) — Babylon.js documentation, living. Rank 1. Backs: the YXZ order and its equivalents, the worked example. [^d-rot]
- [Transform Node](https://doc.babylonjs.com/features/featuresDeepDive/mesh/transforms/parent_pivot/transform_node) — Babylon.js documentation, living. Rank 1. Backs: `TransformNode` as a center of transformation. [^d-tnode]
- [What was the bug fixed in PR 12504?](https://forum.babylonjs.com/t/what-was-the-bug-fixed-in-pr-12504/57990) — Babylon.js forum (answers by RaananW and Deltakosh), 2025. Rank 6. Backs: Edge cases, lazy world-matrix updates. [^f-wm]
- [BabylonJS/Documentation pull request 1652](https://github.com/BabylonJS/Documentation/pull/1652) — Babylon.js team, 2026. Rank 6. Backs: Edge cases, the glTF `__root__` quaternion note. [^pr-docs]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/scene-graph/meshes-and-cameras-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/scene-graph/meshes-and-instances.md` — geometry, bounds, clones, instances and picking on top of these nodes.
- `babylonjs/scene-graph/cameras-and-inputs.md` — cameras, which are nodes too.
- `babylonjs/performance/` — freezing world matrices, thin instances.
- `babylonjs/assets-and-animation/` — loading glTF files and their `__root__` node.
