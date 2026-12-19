---
schema: topic-index/v1
kind: topic
topic: babylonjs
last-updated: 2026-12-16
---

# Babylon.js

Babylon.js 9 (9.0.0 to 9.40.0), the web 3D engine, from the official documentation and the engine's source at tag 9.40.0. Not covered: WebGPU as an API (see `webgpu/`), Three.js (see `threejs/`), general performance engineering (see `performance/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | The order to read this topic and the official docs in, from the first scene to WebGPU and performance, with a map of the official documentation's sections | verified |
| [best-practices.md](best-practices.md) | reference | Practices BJ-1 to BJ-36 for packages, the frame, the scene graph, materials, loading, backends, GUI, XR, physics and performance, each with its evidence | verified |
| [lab-setup.md](lab-setup.md) | how-to | Run Babylon.js 9.40.0 headless in Node.js with `NullEngine` to check a behaviour the docs leave open, with the probes used for this topic | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [foundations/](foundations/index.md) | The engine classes and their creation, one frame of `runRenderLoop` and `scene.render()`, readiness and dispose, the `Observable` API with the engine and scene observables in frame order; the ES and UMD packages, side effects, pure imports and tree shaking, the release and version rules, Inspector V2, Playground and Sandbox |
| [assets-and-animation/](assets-and-animation/index.md) | Loading models: loader registration, the module-level load functions, glTF loader options, `__root__` and handedness, decoders, copying models with `AssetContainer`; animating them: `Animation`, `AnimationGroup`, weights, override and additive blending, retargeting, skinning and morph-target limits |
| [backends/](backends/index.md) | The WebGL `Engine` (WebGL2, WebGL1 fallback) and `WebGPUEngine`: creating each with a fallback, their options, the WebGL-to-WebGPU porting rules and shader languages; the WebGPU-only features (compute shaders, snapshot rendering, non-compatibility mode) with their rules and pitfalls |
| [scene-graph/](scene-graph/index.md) | The scene as a tree of nodes: world matrices and their cache, rotation, parenting and pivots, meshes, bounds, clones and instances, picking; the camera classes and their defaults, `attachControl` and camera inputs, several active cameras with viewports, layer masks |
| [rendering/](rendering/index.md) | Materials (`StandardMaterial`, PBR, OpenPBR, node materials), image-based lighting, texture colour space, the five light types and the per-material light limit, light units, shadow generators, filters, bias, depth range and cascaded shadow maps; texture formats, sampling modes and render targets not covered |
| [gui-and-xr/](gui-and-xr/index.md) | The 2D GUI (`AdvancedDynamicTexture` fullscreen and on a mesh, layout and adaptive scaling, pointer events, GUI Editor layouts) and the 3D GUI's manager and menus; WebXR: the experience helpers, W3C session rules (secure context, user activation, reference spaces), the features manager, controllers and teleportation, AR hit test and anchors, WebGPU in XR |
| [performance/](performance/index.md) | Freezing and skip switches, performance priority, instances vs thin instances vs merging, culling strategies, octrees, occlusion queries, LOD (level of detail) and `SceneOptimizer`, with the 9.40.0 source behind each default; `dispose()` for meshes, materials and the scene, the memory switches, and measuring with instrumentation counters and `getFps()` |
| [physics-and-particles/](physics-and-particles/index.md) | Physics V2 with Havok: bodies, shapes, materials and aggregates, Havok set-up, the pre-step, collision and trigger events, the enums at 9.40.0, V1 migration; the CPU, GPU and solid particle systems with emitters, GPU limits and SPS tuning |

## References
- [Babylon.js Documentation](https://doc.babylonjs.com/) — Babylon.js team, living. Backs: topic scope.
- [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js) — Babylon.js team, living. Backs: the engine source the docs cite at tag 9.40.0.

## Related
- `webgpu/` — the WebGPU API underneath `WebGPUEngine`.
- `threejs/` — another web 3D library.
- `performance/` — performance engineering in general.
