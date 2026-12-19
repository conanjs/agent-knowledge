---
schema: knowledge-doc/v1
type: concept
topic: threejs/fundamentals
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "lab: Node.js 24.22.1 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, scene-graph, object3d, transforms, matrices, matrixWorld, attach, layers]
derived-from: [threejs/fundamentals/fundamentals-deep-dive.md]
ranked-sources: true
---

# Three.js scene graph and transforms

## Summary
**TL;DR:** Every `Object3D` stores its position, rotation and scale relative to its parent; world matrices are computed from those only when an update method runs, which `render()` does once per frame. Between renders `matrixWorld` is stale, `child.updateMatrixWorld()` does not look up at a moved parent, and `add` keeps local values while `attach` keeps the world position.
**Use this when:** an object lands in the wrong place after re-parenting; you read `matrixWorld` or a world position outside the render; you turn off `matrixAutoUpdate`; you group objects or filter them with layers.
**Not this doc:** cameras and depth precision → `threejs/fundamentals/cameras-and-depth-precision.md`; the loop and canvas size → `threejs/fundamentals/render-loop-and-resizing.md`.

## Problem
Code moves a parent, then reads a child's world position, and gets the old value; an object dropped into a scaled group doubles in size and jumps away; a matrix written by hand is overwritten on the next frame. All three come from not knowing when Three.js turns local values into world matrices, and which direction each update method walks the tree.

## Mental model
**Analogy:** a fairground ride. A car spins on a small turntable bolted to a bigger one. The rider only knows "I sit 2 m from my turntable's centre"; where the rider is in the fairground follows from every turntable above, and someone has to recompute it after a turntable moves.

**Artifact:** a scene graph is "a hierarchy of nodes in a graph where each node represents a local space" ✅[^m-scenegraph]; an `Object3D` with no geometry "just represents a local space" and groups children that move together ✅[^m-scenegraph].
```js
const solarSystem = new THREE.Object3D();   // empty node: a local space
scene.add(solarSystem);
solarSystem.add(sunMesh);                   // sun scaled 5x inside its own node
const earthOrbit = new THREE.Object3D();
earthOrbit.position.x = 10;
solarSystem.add(earthOrbit);
earthOrbit.add(earthMesh);                  // not scaled by the sun's 5x
```

## How it works
1. **Parts of a node.** An `Object3D` has one `parent`, a `children` array, a local transform (`position`, `rotation` in radians, `quaternion`, `scale`), an optional `pivot` that rotation and scale apply around, `matrix` (local) and `matrixWorld` (world), and the flags `matrixAutoUpdate`, `matrixWorldAutoUpdate` and `matrixWorldNeedsUpdate` ✅[^obj-docs].
2. **`updateMatrix()`** composes `matrix` from `position`, `quaternion` and `scale`, shifts the translation for a `pivot` when one is set, and sets `matrixWorldNeedsUpdate = true` ✅[^obj-src].
3. **`updateMatrixWorld(force)`** first calls `updateMatrix()` when `matrixAutoUpdate` is true; if the flag or `force` is set and `matrixWorldAutoUpdate` is true, it sets `matrixWorld` to `matrix` (no parent) or `parent.matrixWorld × matrix`, then walks every child with `force = true`. It reads the parent's `matrixWorld` as it stands and never updates the parent ✅[^obj-src].
4. **`updateWorldMatrix(updateParents, updateChildren)`** updates the ancestors first when `updateParents` is true and walks the children only when `updateChildren` is true; `getWorldPosition()` and `lookAt()` call `updateWorldMatrix(true, false)` before reading ✅[^obj-src].
5. **`render()`** calls `scene.updateMatrixWorld()` when `scene.matrixWorldAutoUpdate` is true, and updates a camera that has no parent itself ✅[^webgl-src]. Between two renders none of this runs unless your code calls it.
6. **Re-parenting.** `add(object)` removes the object from its old parent ("an object can have at most one parent") and changes no transform, so the local values now count in the new parent's space; `attach(object)` keeps the world transform by applying the inverse of the new parent's world matrix times the old parent's, and "does not support scene graphs having non-uniformly-scaled nodes(s)" ✅[^obj-src].
7. **Layers.** An object belongs to 1 or more of 32 layers (0 to 31), stored as a bit mask, layer 0 by default ✅[^layers]; while collecting objects to draw, the renderer skips an object whose `visible` is false and keeps it only if `object.layers.test(camera.layers)`, which is true when they share at least one layer ✅[^webgl-src][^layers].

## Worked example
Run in Node.js 24.22.1 with three 0.187.0 ✅[^lab]. a parent at the origin holds a child at local x = 1; `scene.updateMatrixWorld()` runs (what `render()` does), then the parent moves to x = 10.

| Step | Child's world x |
|---|---|
| Read `child.matrixWorld` right after the move | 1 (stale) |
| `child.updateMatrixWorld()` | 1 (still stale: it does not update the parent) |
| `child.updateWorldMatrix(true, false)` | 11 |
| Move the parent to x = 20, then `child.getWorldPosition(v)` | 21 |

In the same run, a node at (1, 1, 0) moved under a parent at (5, 0, 0) scaled 2: with `add` its local stays (1, 1, 0) and its world position becomes (7, 2, 0); with `attach` its local becomes (−2, 0.5, 0) with scale 0.5, and its world position stays (1, 1, 0) ✅[^lab]. The manual's solar system shows the same `add` effect: an earth added to a sun scaled 5 comes out 5 times larger and 5 times farther away ✅[^m-scenegraph].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Reading `matrixWorld` after moving an object, before the next render | Gives the previous frame's value ✅[^lab] | Only an update method recomputes it (How it works 3–5) ✅[^obj-src] |
| The manual says `object.updateMatrixWorld()` refreshes a child after "either the parent or the child object's transformation changes" ✅[^m-matrix] | Wrong for a parent's change: the child keeps the old world position ✅[^lab] | `updateMatrixWorld` multiplies by the parent's matrix as it stands ✅[^obj-src]; use `updateWorldMatrix(true, false)` |
| `matrixAutoUpdate = false` | Changes to `position`, `rotation`, `scale` do not reach the screen until you call `updateMatrix()` | "the app is responsible for recomputing the local matrix by calling updateMatrix()" ✅[^obj-docs] |
| Writing `matrix` directly | Must keep `matrixAutoUpdate` false and not call `updateMatrix()`, which would overwrite the edit | The manual says it "must be set to `false`" ✅[^m-matrix] |
| `attach()` in a graph with non-uniform scale, `lookAt()` under a non-uniformly-scaled parent | Not supported | Stated in the docs ✅[^obj-docs] |
| `renderOrder` on a `Group` | Sorts and renders all its descendants together | `Object3D` docs ✅[^obj-docs] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Leave `matrixAutoUpdate` true (default) | Correct matrices with no code | Every object's local matrix is recomputed on each update walk |
| `matrixAutoUpdate = false` for static objects | No recompute for those nodes | You must call `updateMatrix()` after every change ✅[^obj-docs] |
| `add` | Keeps the local offset, for building a hierarchy | The object jumps and inherits scale under a transformed parent |
| `attach` | Keeps the object where it is on screen | Not for non-uniformly-scaled graphs ✅[^obj-src] |

## Takeaways
- Read world values with `getWorldPosition()` or after `updateWorldMatrix(true, false)`, never from `matrixWorld` between renders. [rule-candidate]
- Use empty `Object3D` nodes to separate a mesh's own scale from the space its children live in.
- Use `attach` to re-parent something that must stay where it is; `add` to place it by local offset.

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Object3D](https://threejs.org/docs/pages/Object3D.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1, Edge cases. [^obj-docs]
- [src/core/Object3D.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Object3D.js) — three.js authors, 2026. Rank 1. Backs: How it works 2–4, 6. [^obj-src]
- [src/renderers/WebGLRenderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js) — three.js authors, 2026. Rank 1. Backs: How it works 5, 7. [^webgl-src]
- [Layers](https://threejs.org/docs/pages/Layers.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 7. [^layers]
- [Scene Graph](https://threejs.org/manual/pages/scenegraph.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: Mental model, Worked example. [^m-scenegraph]
- [Matrix transformations](https://threejs.org/manual/pages/matrix-transformations.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: Edge cases. [^m-matrix]
- `research/threejs/lab-2026-12-16/src/r1-scene-graph.mjs` and `out/r1-scene-graph.txt` — lab run, Node.js 24.22.1, three 0.187.0, Windows 11, 2026-12-16: the stale and updated world positions and the `add`/`attach` results above. [^lab]
- `threejs/fundamentals/fundamentals-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/fundamentals/cameras-and-depth-precision.md` — cameras are nodes in this graph.
- `threejs/fundamentals/render-loop-and-resizing.md` — the render call that updates the matrices.
- `floating-point/binary-formats.md` — the float32 precision of matrices.
