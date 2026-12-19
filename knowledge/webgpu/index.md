---
schema: topic-index/v1
kind: topic
topic: webgpu
last-updated: 2026-12-16
---

# WebGPU

WebGPU, the API (application programming interface) of the World Wide Web Consortium (W3C) that lets a web page or a JavaScript runtime drive the graphics processing unit (GPU), and WGSL, its shading language, as specified in the Candidate Recommendation Drafts of 16 November 2026 (WebGPU) and 28 November 2026 (WGSL): the adapter, device and queue model and why every call is validated; resources, bind groups, pipelines and presenting to a canvas; WGSL types, memory layout and compiler errors; compute shaders, performance and debugging; browser and runtime support on 2026-12-16 and the differences from WebGL 2. Each subtopic holds a deep dive checked claim by claim against saved copies of its sources, and typed docs written from it; some behaviours were also run once in a lab (Dawn through the package `webgpu` 0.6.2 from npm, the Node.js package registry, on Node.js 24.22.1, Direct3D 12). Start with `learning-path.md`, which also maps the chapters of both specifications to these docs and shows what is not covered yet. Not covered: graphics theory, and the libraries built on WebGPU (see `threejs/` and `babylonjs/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Six reading stages, and a map of the 26 chapters of the WebGPU specification and the 18 chapters of the WGSL specification to these docs, with what is not covered yet | verified |
| [best-practices.md](best-practices.md) | reference | Twenty-one practices (`WG-1` to `WG-21`) for start-up, errors and device loss, buffers and data layout, pipelines, canvas and porting, each with its evidence | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [model/](model/index.md) | Adapter, device and queue; limits and features; validation, timelines, error scopes and device loss |
| [resources-and-pipelines/](resources-and-pipelines/index.md) | Buffers, textures, samplers, bind groups, pipelines, command encoding, canvas configuration |
| [wgsl/](wgsl/index.md) | Types, memory layout, entry points, built-ins, compiler errors |
| [compute-and-performance/](compute-and-performance/index.md) | Compute shaders, upload and readback paths, performance, debugging |
| [support/](support/index.md) | Browser and runtime support with versions; WebGPU against WebGL 2 |

## References
- `research/webgpu/research-plan.md` — the research plan behind this topic: its parts, the versions read on 2026-12-16, and the report of each part.
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C, 2026. Backs: topic scope.
- [WebGPU Shading Language](https://www.w3.org/TR/WGSL/) — W3C, 2026. Backs: topic scope.

## Related
- `threejs/` — a rendering library that can use WebGPU.
- `babylonjs/` — a rendering engine that can use WebGPU.
- `javascript/` — typed arrays and `ArrayBuffer`, which carry data to and from buffers.
- `floating-point/` — the IEEE 754 formats behind WGSL's `f32` and `f16`.
- `performance/` — how to measure before optimizing.
