---
schema: topic-index/v1
kind: subtopic
topic: babylonjs/backends
last-updated: 2026-12-16
---

# Babylon.js rendering backends: WebGL and WebGPU

How Babylon.js 9 renders through the WebGL `Engine` (WebGL2, falling back to WebGL1) or through `WebGPUEngine`: creating and detecting each engine with a fallback, the options of both, the documented WebGL-to-WebGPU porting rules, shader languages and the GLSL-to-WGSL conversion, and the WebGPU-only features (compute shaders, snapshot rendering, non compatibility mode), from the official documentation and the engine source at tag 9.40.0. Not covered: WebGPU in WebXR beyond the creation rule, the documentation's "Miscellaneous optimizations" page, render-loop basics, and the WebGPU API itself (see `webgpu/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [webgl-and-webgpu-deep-dive.md](webgl-and-webgpu-deep-dive.md) | deep-dive | Both backends end to end: creation, options, porting rules, shaders, snapshot rendering, non compatibility mode, compute shaders, gaps and reported bugs; synthesized into the three docs below | verified |
| [webgl-vs-webgpu.md](webgl-vs-webgpu.md) | reference | Engine classes and detection, `WebGPUEngineOptions` and `EngineOptions`, porting rules, shader languages, rule lists for WGSL, snapshot rendering, non compatibility mode and compute shaders, WebGL1 and WebGPU gaps | verified |
| [using-the-webgpu-engine.md](using-the-webgpu-engine.md) | how-to | Create a `WebGPUEngine` with `IsSupportedAsync` and `initAsync`/`CreateAsync`, fall back to `Engine`, and verify which backend runs | verified |
| [how-the-webgpu-engine-renders.md](how-the-webgpu-engine-renders.md) | concept | GLSL-to-WGSL conversion, compatibility against non compatibility mode bundles, and snapshot rendering's record and replay, with their failure cases | verified |

## References
- [WebGPU Support](https://doc.babylonjs.com/setup/support/webGPU) — Babylon.js documentation, living. Backs: subtopic scope.
- [WebGL2 Support](https://doc.babylonjs.com/setup/support/webGL2) — Babylon.js documentation, living. Backs: subtopic scope (WebGL2 and WebGL1).

## Related
- `webgpu/` — the WebGPU API underneath `WebGPUEngine`.
- `threejs/` — another web 3D library with WebGL and WebGPU renderers.
- `performance/` — performance engineering in general.
