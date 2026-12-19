---
schema: knowledge-doc/v1
type: concept
topic: threejs/performance
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGLRenderer", "lab: headless Chrome 159 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, performance, draw-calls, mergeGeometries, InstancedMesh, BatchedMesh, frustum-culling, LOD, renderer-info]
derived-from: [threejs/performance/performance-deep-dive.md]
ranked-sources: true
---

# Three.js draw calls: merge, instance, batch, cull

## Summary
**TL;DR:** Each mesh costs at least one draw call, and draw calls are the first thing to cut. Merge static geometry into one mesh, draw many copies of one geometry with `InstancedMesh`, or many geometries sharing one material with `BatchedMesh`; then draw less with frustum culling and `LOD`. Check with `renderer.info.render.calls`: in the r187 lab, 900 boxes took 900 calls as meshes and 1 call as an `InstancedMesh` or a `BatchedMesh`.
**Use this when:** a scene with many objects runs slowly, you choose between merging, instancing and batching, or instances vanish at some camera positions.
**Not this doc:** freeing GPU memory → `threejs/performance/free-gpu-memory.md`; field-by-field defaults and errors → `threejs/performance/performance-reference.md`.

## Problem
A scene of thousands of small objects runs at a fraction of the frame rate of one large object with the same triangle count. The cost is not the triangles: it is the number of separate requests to the GPU.

## Mental model
**Analogy:** the GPU is a post office counter where each visit has a fixed queueing cost. Merging packs every letter into one parcel (one visit, but you can't pull one letter out again). Instancing hands over one letter and a list of a thousand addresses (one visit, every copy the same letter). Batching hands over a sack of different letters sharing one stamp (one visit, one material).

**The rule:** every `Mesh` represents one or more requests to draw something, and drawing 2 things has more overhead than drawing 1 even if the results are the same ✅[^m-opt].

## How it works
1. **Counting.** `WebGLRenderer.info.render.calls` is the number of draw calls per frame ✅[^webgl-docs]. In r187 each draw adds 1 to `calls` and, for triangles, `instanceCount * (count / 3)` to `triangles` ✅[^info-src]; an instanced draw or a `WEBGL_multi_draw` multi-draw counts as one call ✅[^bufrend-src].
2. **Merging.** `BufferGeometryUtils.mergeGeometries` (from `three/addons/utils/BufferGeometryUtils.js`) combines geometries into one ✅[^m-opt]. It returns `null` and logs a `console.error`, instead of throwing, when inputs differ in index use, attribute names or morph attributes ✅[^bgu-src].
3. **Instancing.** `InstancedMesh` draws many objects with the same geometry and material but different transforms, reducing draw calls ✅[^im-src]. `setMatrixAt` only writes the array: you set `instanceMatrix.needsUpdate = true` yourself ✅[^im-src].
4. **Batching.** `BatchedMesh` uses multi-draw for many objects with the same material but different geometries; the first geometry added sets the layout the others must match ✅[^bm-src]. Its `setMatrixAt` sets the matrices texture's `needsUpdate` itself ✅[^bm-src].
5. **Culling.** `Object3D.frustumCulled` (default `true`) skips objects whose bounds lie outside the camera's view ✅[^obj-docs]; `BatchedMesh.perObjectFrustumCulled` culls each object inside the batch ✅[^bm-src].
6. **Level of detail.** `LOD` switches between level objects at the distances you give, updated every frame while `autoUpdate` is `true` ✅[^lod-docs]. A level's `hysteresis` lowers its own switch distance while it is visible, so the `LOD` does not flicker at the boundary ✅[^lod-src].

## Worked example
900 unit boxes (indexed, 12 triangles each), one `MeshBasicMaterial`, rendered once in headless Chrome 159 with `WEBGL_multi_draw` available ✅[^lab].

| Setup | `info.render.calls` | `info.render.triangles` |
|---|---|---|
| 900 `Mesh` objects | 900 | 10,800 |
| one `InstancedMesh`, count 900 | 1 | 10,800 |
| one `BatchedMesh`, 900 instances of a box, a sphere and a cone | 1 | 32,400 |

The batch's triangle total is larger only because a third of its instances are spheres and cones with more triangles. The manual reports the same effect on a real scene: merging about 19,000 boxes into one geometry took its globe from under 20 to 60 frames per second on the author's machine ✅[^m-opt].

## Edge cases
- **Instances vanish when the camera moves.** The `InstancedMesh` bounding sphere is computed when first needed, from the instance matrices at that moment, and you may need to recompute it after `setMatrixAt` ✅[^im-src]. In the lab, an instance moved from the origin to x = 100 after the first render was culled (0 calls) until `computeBoundingSphere()` was called (1 call) ✅[^lab].
- **Several `render()` calls per frame.** The WebGL counts reset at each render call by default ✅[^webgl-docs]. In the lab, rendering 1 mesh then 3 meshes left `calls` at 3; with `autoReset = false` and one `reset()` per frame it read 4 ✅[^lab].
- **`BatchedMesh` throws when full.** `addGeometry` throws "Reserved space request exceeds the maximum buffer size." and `addInstance` throws "Maximum item count reached." ✅[^bm-src].
- **Negative scale in a batch.** Negatively scaled matrices are not supported by `BatchedMesh.setMatrixAt` ✅[^bm-src].

## Trade-offs
| | Merge | `InstancedMesh` | `BatchedMesh` |
|---|---|---|---|
| Geometries | many, fused into one | one | many, same layout |
| Materials | one (or groups with `useGroups`) | one or an array | one |
| Moving one object | hard | `setMatrixAt` + `needsUpdate` | `setMatrixAt` |
| Per-object culling | none | none; one bounding sphere | `perObjectFrustumCulled` |

Merging makes it "no longer easy to move any part that was previously separate" ✅[^m-opt]; the other cells follow How it works 2–5.

## Takeaways
- Measure `renderer.info.render.calls` first; thousands of calls is the usual bottleneck.
- Static scenery: merge. Many copies of one thing: `InstancedMesh`. Many different things with one material: `BatchedMesh`.
- After moving instances, set `needsUpdate` and call `computeBoundingSphere()`, or the whole set may be culled.

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Optimize Lots of Objects (manual)](https://threejs.org/manual/pages/optimize-lots-of-objects.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Mental model, How it works 2, Worked example, Trade-offs. [^m-opt]
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1, Edge cases. [^webgl-docs]
- [src/renderers/webgl/WebGLInfo.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/webgl/WebGLInfo.js) — three.js authors, 2026. Rank 1. Backs: How it works 1. [^info-src]
- [src/renderers/webgl/WebGLBufferRenderer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/webgl/WebGLBufferRenderer.js) — three.js authors, 2026. Rank 1. Backs: How it works 1. [^bufrend-src]
- [examples/jsm/utils/BufferGeometryUtils.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/utils/BufferGeometryUtils.js) — three.js authors, 2026. Rank 1. Backs: How it works 2. [^bgu-src]
- [src/objects/InstancedMesh.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/objects/InstancedMesh.js) — three.js authors, 2026. Rank 1. Backs: How it works 3, Edge cases. [^im-src]
- [src/objects/BatchedMesh.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/BatchedMesh.js) — three.js authors, 2026. Rank 1. Backs: How it works 4–5, Edge cases. [^bm-src]
- [Object3D](https://threejs.org/docs/pages/Object3D.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 5. [^obj-docs]
- [LOD](https://threejs.org/docs/pages/LOD.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 6. [^lod-docs]
- [src/objects/LOD.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/objects/LOD.js) — three.js authors, 2026. Rank 1. Backs: How it works 6. [^lod-src]
- `research/threejs/lab-2026-12-16/browser/r7-performance.html` and `out/r7-performance.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: draw calls for meshes, instancing and batching, `autoReset`, culling of a moved instance. [^lab]
- `threejs/performance/performance-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/performance/performance-reference.md` — `info` fields, defaults and errors.
- `threejs/fundamentals/render-loop-and-resizing.md` — rendering on demand and capping the pixel ratio.
- `threejs/animation-and-interaction/` — raycasting instances.
- `performance/` — measuring and profiling in general.
