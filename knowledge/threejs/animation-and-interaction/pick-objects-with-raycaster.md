---
schema: knowledge-doc/v1
type: how-to
topic: threejs/animation-and-interaction
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "lab: Node.js 24.22.1 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, raycasting, Raycaster, picking, ndc, setFromCamera, InstancedMesh, bounding-sphere, gpu-picking]
derived-from: [threejs/animation-and-interaction/animation-and-interaction-deep-dive.md]
ranked-sources: true
---

# Pick the object under the pointer with Raycaster

## Summary
**TL;DR:** Convert the pointer to normalized device coordinates (NDC, −1 to +1 across the canvas, Y up), call `raycaster.setFromCamera( ndc, camera )`, then `intersectObjects( objects )`; hit `[0]` is the closest. Keep `camera.matrixWorld` and the objects' bounding spheres current, or the ray misses things that are on screen.
**Use this when:** you add click or hover selection, or a raycast misses visible objects, moved instances or back faces.
**Not this doc:** raycaster defaults and rules in one table → `threejs/animation-and-interaction/animation-and-interaction-reference.md`.

## Goal & prerequisites
**End state:** a pointer event returns the object under the pointer, with its hit point, face and `instanceId` where relevant.
**Needs:** three r187; a canvas, its `getBoundingClientRect()`, and the camera that renders it.

## Steps
1. **Pointer to canvas pixels.** Subtract the canvas's `getBoundingClientRect()` offset and scale by `canvas.width / rect.width` (and the same for height) ✅[^m-picking].
2. **Canvas pixels to NDC.** `x = (pos.x / canvas.width) * 2 - 1` and `y = (pos.y / canvas.height) * -2 + 1`, flipping Y so −1 is the bottom ✅[^m-picking]. For an 800 × 600 canvas at (100, 50) and a pointer at (500, 200), that gives NDC (0, 0.5) ✅[^probe-01].
3. **Build the ray.** `raycaster.setFromCamera( ndc, camera )` expects X and Y between −1 and 1 ✅[^ray-docs]. It reads `camera.matrixWorld` as it is ✅[^ray-src], so after moving the camera outside the render loop call `camera.updateMatrixWorld()` first: in the lab, a camera moved to x = 30 without it still cast from x = 0 and missed (0 hits) ✅[^lab].
4. **Intersect.** `raycaster.intersectObjects( objects )` is recursive by default and returns hits sorted by distance, closest first ✅[^ray-src]. Each hit has `distance`, `point`, `face`, `object`, `uv`, `normal`, and `instanceId` for an `InstancedMesh` ✅[^ray-src].
5. **Raycast on demand.** Picking on pointer down, rather than every frame, "is probably usually what you want" ✅[^m-picking].

## Verify
- A ray from (0, 0, 10) toward −Z at the center of a unit box returned 2 hits at the same distance 9.5, faces 8 and 9, while a ray at (0.2, 0.1) returned 1 ✅[^lab]. The center ray runs along the diagonal shared by the face's two triangles, and such a ray "may be reported by both faces" ✅[^ray-src]. De-duplicate by object when you count hits.
- The pointer at the canvas center gives NDC (0, 0) (Step 2's formula).

## Troubleshooting
- **Moved instances are not hit.** `InstancedMesh.raycast` computes its bounding sphere only when it is `null` and returns no hits when the ray misses it ✅[^inst-src]. In the lab, an instance moved to x = 50 after the first raycast gave 0 hits until `computeBoundingSphere()`, then hits with `instanceId` 0 ✅[^lab]. A forum user on three 0.152.0 saw moved instances picked "sometimes, depending on the camera angle" ✅[^forum-instanced].
- **Edited vertices are not hit.** `Mesh.raycast` also computes `geometry.boundingSphere` only when it is `null` ✅[^mesh-src]; call `geometry.computeBoundingSphere()` after editing positions.
- **An animated skinned pose is missed.** `Mesh.raycast` reads skinned and morphed vertex positions ✅[^mesh-src], but the `SkinnedMesh` bounding sphere is computed once and should be recomputed per frame for an animated mesh ✅[^skinned-docs].
- **Back faces are not hit.** A face must point toward the ray origin unless the material's `side` is `DoubleSide` ✅[^ray-src].
- **Pixel coordinates passed in.** three.js does not validate inputs in most cases ✅[^m-faq]; the ray just points elsewhere. Convert to NDC (Step 2).
- **Slow on big meshes.** 1,000 objects of 1,000 triangles means 1 million triangle tests ✅[^m-picking], and r187 `Mesh.raycast` tests every triangle in the draw range ✅[^mesh-src]. Pass a short object list, raycast on demand, or use GPU picking.

## Rollback
Raycasting changes no scene state; remove the listener to stop picking.

## Takeaways
- NDC, not pixels; Y flipped.
- Update the camera's `matrixWorld` and objects' bounding spheres after moving things.
- GPU picking (draw ids offscreen, read one pixel) is the alternative when shaders deform geometry or textures have holes, at the cost of drawing every object twice ✅[^m-picking].

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Picking (manual)](https://threejs.org/manual/pages/picking.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Steps 1–2, 5, Troubleshooting, Takeaways. [^m-picking]
- [Raycaster](https://threejs.org/docs/pages/Raycaster.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Step 3. [^ray-docs]
- [src/core/Raycaster.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Raycaster.js) — three.js authors, 2026. Rank 1. Backs: Steps 3–4, Verify, Troubleshooting. [^ray-src]
- [src/objects/Mesh.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/Mesh.js) — three.js authors, 2026. Rank 1. Backs: Troubleshooting. [^mesh-src]
- [src/objects/InstancedMesh.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/InstancedMesh.js) — three.js authors, 2026. Rank 1. Backs: Troubleshooting. [^inst-src]
- [SkinnedMesh](https://threejs.org/docs/pages/SkinnedMesh.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Troubleshooting. [^skinned-docs]
- [FAQ (manual)](https://threejs.org/manual/pages/faq.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Troubleshooting. [^m-faq]
- [Raycast fails after modifying the instance matrices](https://discourse.threejs.org/t/raycast-fails-after-modifying-the-instance-matrices/53791) — three.js forum, 2023. Rank 6. Backs: Troubleshooting. [^forum-instanced]
- `research/threejs/animation-and-interaction-2026-12-16/probes/probe-01.js` — verify, Node.js 24 (`node:24.22.1-alpine`), prints `canvas-relative: 400 150, ndc: 0 0.5`. [^probe-01]
- `research/threejs/lab-2026-12-16/src/r4-animation-raycast.mjs` and `out/r4-animation-raycast.txt` — lab run, Node.js 24.22.1, three 0.187.0, 2026-12-16: moved instances, a stale camera matrix, an edge hit reported twice (distances and face indices). [^lab]
- `threejs/animation-and-interaction/animation-and-interaction-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/fundamentals/scene-graph-and-transforms.md` — `matrixWorld` and when it updates.
- `threejs/performance/draw-calls-instancing-and-batching.md` — the same bounding-sphere rule for frustum culling.
- `javascript/browser/element-geometry-and-scrolling.md` — `getBoundingClientRect` and client coordinates.
- `javascript/browser/ui-events-mouse-pointer-keyboard.md` — pointer events.
