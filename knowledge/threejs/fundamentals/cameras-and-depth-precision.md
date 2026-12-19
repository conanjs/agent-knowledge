---
schema: knowledge-doc/v1
type: concept
topic: threejs/fundamentals
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGLRenderer", "lab: Node.js 24.22.1 and headless Chrome 159 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, camera, perspective-camera, orthographic-camera, projection, depth-buffer, z-fighting, logarithmic-depth, reversed-depth]
derived-from: [threejs/fundamentals/fundamentals-deep-dive.md]
ranked-sources: true
---

# Three.js cameras and depth precision

## Summary
**TL;DR:** A camera is a scene-graph node with a stored projection matrix: after changing any camera property you must call `updateProjectionMatrix()`, or the old projection stays on screen. Depth precision is spread between `near` and `far`, dense near the camera, so the first fix for z-fighting is a tighter `near`/`far`; `reversedDepthBuffer` and `logarithmicDepthBuffer` come after.
**Use this when:** an image is stretched or clipped after a camera change; surfaces flicker through each other (z-fighting); you choose `near`/`far` or a depth-buffer option; you pick a perspective or orthographic camera.
**Not this doc:** where the camera sits in the graph → `threejs/fundamentals/scene-graph-and-transforms.md`; keeping `aspect` in step with the canvas → `threejs/fundamentals/render-loop-and-resizing.md`.

## Problem
Setting `camera.zoom = 2` does nothing; an orthographic UI camera with `near = 0` works while a perspective one does not; a large scene with `near = 0.00001` and `far = 100000` flickers. Each comes from how the projection matrix is stored and how the depth buffer divides the range between `near` and `far`.

## Mental model
**Analogy:** the depth buffer is a ruler whose marks are dense at the near end and sparse at the far end. Stretching the ruler (tiny `near`, huge `far`) spreads the same number of marks over more distance, until two surfaces fall between the same two marks.

**Artifact:** the manual's first camera ✅[^m-fund].
```js
const camera = new THREE.PerspectiveCamera(75, 2, 0.1, 5); // fov (degrees, vertical), aspect, near, far
camera.position.z = 2;                                      // looks down -Z with +Y up
```

## How it works
1. **Direction and units.** A camera "defaults to looking down the -Z axis with +Y up", and while most angles in three.js are radians, the perspective camera takes degrees ✅[^m-fund]; the r187 source: "A camera looks down its local, negative z-axis by default" ✅[^cam-src].
2. **Matrices.** `Camera` adds `matrixWorldInverse`, `projectionMatrix`, `projectionMatrixInverse` and `coordinateSystem` to `Object3D`; its `updateMatrixWorld` rebuilds `matrixWorldInverse` from the world matrix with scale left out ✅[^cam-src]. `render()` uploads `projectionMatrix` and `matrixWorldInverse` (as `viewMatrix`) to the shaders ✅[^webgl-src].
3. **Two projections.** `PerspectiveCamera` "is designed to mimic the way the human eye sees", with a frustum set by `fov`, `aspect`, `near`, `far` ✅[^persp]; `OrthographicCamera` keeps an object's size constant "regardless of its distance from the camera", for 2D scenes and UI, with a box set by `left`, `right`, `top`, `bottom`, `near`, `far` ✅[^ortho].
4. **Stored, not computed per frame.** `updateProjectionMatrix()` "Must be called after any change of camera properties" ✅[^persp][^ortho]. In the lab, `zoom = 2` left `projectionMatrix[0]` at 2.1445 until `updateProjectionMatrix()` made it 4.2890 ✅[^lab].
5. **Depth precision.** The depth buffer's precision "is spread out between near and far": "The units start with near and slowly expand as they approach far" ✅[^m-cameras].
6. **`logarithmicDepthBuffer`** (constructor option, default false) helps with "huge differences in scale in a single scene"; it uses `gl_FragDepth`, which disables the Early Fragment Test and can cost performance, and "is ignored when a reversed depth buffer is in use" ✅[^webgl-docs].
7. **`reversedDepthBuffer`** (constructor option, default false) "Requires the EXT_clip_control extension" and is described as faster and more accurate than the logarithmic one; `renderer.capabilities.reversedDepthBuffer` is true only when the option is set and the context supports the extension ✅[^webgl-docs]. With it on, `render()` calls `updateProjectionMatrix()` once on a camera that is not yet reversed ✅[^webgl-src].

## Worked example
The manual's cameras demo: with `fov = 45`, `aspect = 2`, `near = 0.00001` and `far = 100` on a row of 20 spheres, the GPU "does not have enough precision to decide which pixels are in front and which pixels are behind": z-fighting ✅[^m-cameras]. Its advice: "Set near as far away from the camera as you can and not have things disappear. Set far as close to the camera as you can and not have things disappear" ✅[^m-cameras].

What `near = 0` does, from the projection matrices in the lab ✅[^lab] (normalized device depth, −1 at `near`, +1 at `far`, of points 1, 10 and 100 units in front, `far = 1000`):

| Camera | `near` | Depth at 1 | at 10 | at 100 |
|---|---|---|---|---|
| Orthographic | 0.1 | −0.998200 | −0.980198 | −0.800180 |
| Orthographic | 0 | −0.998000 | −0.980000 | −0.800000 |
| Perspective | 0.1 | 0.800180 | 0.980198 | 0.998200 |
| Perspective | 0 | 1.000000 | 1.000000 | 1.000000 |

The orthographic depths stay distinct and linear with `near = 0`; the perspective ones all collapse to 1, so no depth test can order them. The perspective rows also show the ruler: 0.1 to 10 units uses 0.98 of the 2-unit range, 10 to 100 units only 0.018.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Changing `zoom`, `filmOffset` or an orthographic `left`/`right`/`top`/`bottom` | No visible change until `updateProjectionMatrix()` ✅[^lab] | The manual's "How to update things" lists only `fov`, `aspect`, `near`, `far` ✅[^m-update], but the docs say "any change of camera properties" ✅[^persp] |
| `PerspectiveCamera` with `near = 0` | All depths become 1 ✅[^lab] | 0 "is not a valid value"; `far` "Must be greater than" `near` ✅[^persp] |
| `OrthographicCamera` with `near = 0` | Valid depths ✅[^lab] | The r187 docs say both "greater than 0" and "0 is a valid value for an orthographic camera's near plane" ✅[^ortho]; the lab's projection matrix supports the second |
| The manual's 2018 claim that the logarithmic buffer works on almost no mobile devices and "can be significantly slower" ✅[^m-cameras] | Dated | The r187 docs name the cost (`gl_FragDepth` disabling the Early Fragment Test) and offer `reversedDepthBuffer` instead ✅[^webgl-docs] |
| Keeping apparent sizes when the window grows | Moving the camera cannot do it; change `fov` | The FAQ: visible height = `2 * tan(fov/2) * distance` ✅[^m-faq] |
| A camera with a parent | `render()` does not update it on its own; the scene walk must reach it | `render()` updates only a parentless camera itself ✅[^webgl-src] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Tight `near`/`far` | Precision where the scene is, no runtime cost | Objects closer than `near` or beyond `far` are clipped |
| `reversedDepthBuffer: true` | Faster and more accurate than logarithmic ✅[^webgl-docs] | Off where the context lacks `EXT_clip_control`; check `capabilities.reversedDepthBuffer` (true in headless Chrome 159 on Windows 11 ✅[^lab-browser]) |
| `logarithmicDepthBuffer: true` | Handles huge scale ranges | Disables the Early Fragment Test ✅[^webgl-docs] |
| `OrthographicCamera` | Constant size, `near = 0` usable | No perspective foreshortening |

## Takeaways
- Call `updateProjectionMatrix()` after every camera property change, not only `fov`/`aspect`/`near`/`far`. [rule-candidate]
- Fix z-fighting by raising `near` and lowering `far` first; reach for `reversedDepthBuffer` next. [rule-candidate]
- Never give a `PerspectiveCamera` `near = 0`.

## Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [PerspectiveCamera](https://threejs.org/docs/pages/PerspectiveCamera.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 3–4, Edge cases. [^persp]
- [OrthographicCamera](https://threejs.org/docs/pages/OrthographicCamera.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 3–4, Edge cases. [^ortho]
- [src/cameras/Camera.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/cameras/Camera.js) — three.js authors, 2026. Rank 1. Backs: How it works 1–2. [^cam-src]
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 6–7, Trade-offs. [^webgl-docs]
- [src/renderers/WebGLRenderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js) — three.js authors, 2026. Rank 1. Backs: How it works 2, 7, Edge cases. [^webgl-src]
- [Cameras](https://threejs.org/manual/pages/cameras.html) — three.js manual, living (read 2026-12-16; its depth-buffer passage is dated September 2018). Rank 1. Backs: How it works 5, Worked example. [^m-cameras]
- [Fundamentals](https://threejs.org/manual/pages/fundamentals.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: Mental model, How it works 1. [^m-fund]
- [How to update things](https://threejs.org/manual/pages/how-to-update-things.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: Edge cases. [^m-update]
- [FAQ](https://threejs.org/manual/pages/faq.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: Edge cases. [^m-faq]
- `research/threejs/lab-2026-12-16/src/r1-scene-graph.mjs` and `out/r1-scene-graph.txt` — lab run, Node.js 24.22.1, three 0.187.0, Windows 11, 2026-12-16: the depth table and the `zoom` result above. [^lab]
- `research/threejs/lab-2026-12-16/browser/r1-r2-webgl.html` and `out/r1-r2-webgl.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: `EXT_clip_control` present and `capabilities.reversedDepthBuffer` true with `reversedDepthBuffer: true`. [^lab-browser]
- `threejs/fundamentals/fundamentals-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/fundamentals/scene-graph-and-transforms.md` — the camera as a node.
- `threejs/fundamentals/render-loop-and-resizing.md` — `aspect` and the canvas size.
- `floating-point/ieee-754-deep-dive.md` — why a fixed number of depth values runs out.
