---
schema: topic-index/v1
kind: topic
topic: threejs
last-updated: 2026-12-16
---

# Three.js

Three.js r187 (npm `three` 0.187.0, released 2026-10-30), the JavaScript 3D library for the web, written from its documentation, manual, wiki and source: the scene graph, cameras and the render loop; geometry, materials, lights and shadows; textures, color management, loaders and glTF; animation and raycasting; `WebGLRenderer` and `WebGPURenderer` with node materials and TSL (Three.js Shading Language); post-processing; performance and memory; the release and migration model (releases every few weeks to months: 21 to 85 days apart between r180 and r187), installation and imports, and an overview of React Three Fiber. Not covered: the WebGPU API itself (see `webgpu/`), other engines such as Babylon.js (see `babylonjs/`), physics and WebXR in depth.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | A seven-stage reading order and a map of all 64 manual pages to the docs here, with the gaps | verified |
| [best-practices.md](best-practices.md) | reference | Twenty-eight numbered practices (TB-1 to TB-28), each with its lab run or official source | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [fundamentals/](fundamentals/index.md) | The scene graph and transforms, cameras and depth precision, the render loop and resizing |
| [geometry-and-materials/](geometry-and-materials/index.md) | `BufferGeometry` and its attributes, the built-in materials, transparency, lights, shadows and environment lighting |
| [textures-color-and-assets/](textures-color-and-assets/index.md) | Textures, color management and tone mapping, loaders, glTF 2.0 and compressed assets |
| [animation-and-interaction/](animation-and-interaction/index.md) | The animation system, raycasting, picking and controls |
| [renderers-and-tsl/](renderers-and-tsl/index.md) | `WebGLRenderer` and `WebGPURenderer`, node materials, TSL and compute |
| [post-processing/](post-processing/index.md) | Render targets, `EffectComposer` and the node-based post-processing pipeline |
| [performance/](performance/index.md) | Draw calls, instancing, batching, level of detail, shader compilation, disposal and GPU memory |
| [releases-and-ecosystem/](releases-and-ecosystem/index.md) | The release and migration model, addons, import maps, TypeScript types, React Three Fiber |

## References
- [three.js manual](https://threejs.org/manual/) — three.js authors, living. Backs: topic scope.
- [three.js r187 release](https://github.com/mrdoob/three.js/releases/tag/r187) — three.js authors, 2026. Backs: the version covered.

## Related
- `webgpu/` — the WebGPU API that `WebGPURenderer` runs on.
- `babylonjs/` — another web 3D engine.
- `floating-point/` — float precision behind depth buffers, matrices and vertex attributes.
- `performance/` — measuring and profiling, in general.
- `javascript/` — the language and the browser platform.
