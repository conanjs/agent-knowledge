---
schema: knowledge-doc/v1
type: reference
topic: webgpu
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026 (26 chapters)", "WGSL W3C Candidate Recommendation Draft, 28 November 2026 (18 chapters)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, wgsl, learning-path, map, specification, coverage]
ranked-sources: true
---

# WebGPU learning path and map of the specifications

## Summary
**TL;DR:** A reading order for WebGPU (the API, application programming interface, of the World Wide Web Consortium, W3C, for driving the graphics processing unit, GPU) and WGSL (the WebGPU Shading Language) in six stages, and a map of the 26 chapters of the WebGPU specification ✅[^spec] and the 18 chapters of the WGSL specification ✅[^wgsl] to the docs in this knowledge base that explain the same ground. Where no doc exists here, the map says so; read the specification chapter.
**Use this when:** you start learning WebGPU, look for the doc that covers a topic, or check what this knowledge base has not covered.
**Not this doc:** the practices to follow → `webgpu/best-practices.md`; which browser runs what → `webgpu/support/browser-and-runtime-support.md`.

## Scope
The chapter lists are those of the two Candidate Recommendation Drafts named in `applies-to`, as saved on 2026-12-16. "Covered" means a doc here explains the topic with its own sources; it does not replace the specification's algorithms. All paths are relative to `knowledge/webgpu/`.

## Catalog
### Reading order

| Stage | Goal | Read here | Self-check |
|---|---|---|---|
| 1. Can it run? | Know where WebGPU is available and how to detect it | `support/browser-and-runtime-support.md`, `support/detect-support-and-fall-back.md` | Name the four things that must succeed before a device is usable |
| 2. The model | Adapter, device, queue; why calls do not throw | `model/adapter-device-and-queue.md`, `model/validation-timelines-and-errors.md` | Say where the error of an invalid `createBuffer()` call shows up |
| 3. Drawing | Resources, bind groups, pipelines, a frame on a canvas | `resources-and-pipelines/buffers-textures-and-samplers.md`, `resources-and-pipelines/bind-groups-and-pipelines.md`, `resources-and-pipelines/command-encoding-and-render-passes.md`, `resources-and-pipelines/configure-a-canvas-and-present.md` | Explain why a bind group made from a `layout: "auto"` pipeline fails with another pipeline |
| 4. The shading language | Types, layout, entry points, compiler errors | `wgsl/types-and-memory-layout.md`, `wgsl/lay-out-a-buffer-for-a-wgsl-struct.md`, `wgsl/entry-points-and-built-ins.md`, `wgsl/what-the-compiler-rejects.md` | Give the byte offsets of `struct { a: f32, b: vec3f, c: f32 }` |
| 5. Compute and speed | Compute shaders, upload and readback, what costs time, debugging | `compute-and-performance/compute-shaders.md`, `compute-and-performance/buffer-upload-and-readback-paths.md`, `compute-and-performance/performance.md`, `compute-and-performance/debug-a-webgpu-page.md` | Describe the only path from a storage buffer back to JavaScript |
| 6. Robustness and depth | Limits, device loss, the practices, the deep dives | `model/limits-and-features.md`, `model/device-loss-and-recovery.md`, `best-practices.md`, then the deep dive of each subtopic; coming from WebGL 2, `support/webgpu-vs-webgl2.md` | Say what to do when `device.lost` resolves with reason `"unknown"` |

### Map of the WebGPU specification

| Chapter | Covered here by |
|---|---|
| 1. Introduction | `model/adapter-device-and-queue.md` |
| 2. Malicious use considerations | `model/validation-timelines-and-errors.md` (why every call is validated) |
| 3. Fundamentals | `model/validation-timelines-and-errors.md` (timelines, invalid objects), `model/limits-and-features.md`, `model/adapter-device-and-queue.md`; coordinate systems: `support/webgpu-vs-webgl2.md` |
| 4. Initialization | `model/adapter-device-and-queue.md`, `model/device-loss-and-recovery.md`, `support/detect-support-and-fall-back.md` |
| 5. Buffers | `resources-and-pipelines/buffers-textures-and-samplers.md`, `compute-and-performance/buffer-upload-and-readback-paths.md` |
| 6. Textures and Texture Views | `resources-and-pipelines/buffers-textures-and-samplers.md`, `resources-and-pipelines/resource-and-pipeline-defaults.md`; the shader side of external textures: `wgsl/statements-operators-and-texture-types.md`; the `GPUExternalTexture` API is left to the specification |
| 7. Samplers | `resources-and-pipelines/buffers-textures-and-samplers.md`, `resources-and-pipelines/resource-and-pipeline-defaults.md` |
| 8. Resource Binding | `resources-and-pipelines/bind-groups-and-pipelines.md` |
| 9. Shader Modules | `wgsl/what-the-compiler-rejects.md` (compilation messages), `compute-and-performance/debug-a-webgpu-page.md` |
| 10. Pipelines | `resources-and-pipelines/bind-groups-and-pipelines.md`, `resources-and-pipelines/resource-and-pipeline-defaults.md`, `compute-and-performance/performance.md` (creation cost) |
| 11. Copies | `resources-and-pipelines/resource-and-pipeline-defaults.md` (copy rules), `compute-and-performance/buffer-upload-and-readback-paths.md` |
| 12. Command Buffers | `resources-and-pipelines/command-encoding-and-render-passes.md` |
| 13. Command Encoding | `resources-and-pipelines/command-encoding-and-render-passes.md` |
| 14. Programmable Passes | `resources-and-pipelines/bind-groups-and-pipelines.md` (setting bind groups), `resources-and-pipelines/resource-and-pipeline-defaults.md` (dynamic offset rules) |
| 15. Debug Markers | `compute-and-performance/debug-a-webgpu-page.md` |
| 16. Compute Passes | `compute-and-performance/compute-shaders.md` |
| 17. Render Passes | `resources-and-pipelines/command-encoding-and-render-passes.md`, `resources-and-pipelines/draw-calls-and-render-state.md` (draw calls, blending, depth-stencil state) |
| 18. Bundles | `compute-and-performance/performance.md` (when bundles pay off), `resources-and-pipelines/draw-calls-and-render-state.md` (what a bundle keeps and clears) |
| 19. Queues | `resources-and-pipelines/command-encoding-and-render-passes.md` (submit), `compute-and-performance/buffer-upload-and-readback-paths.md` (`writeBuffer()`) |
| 20. Queries | `compute-and-performance/performance.md` (timestamp queries), `resources-and-pipelines/draw-calls-and-render-state.md` (occlusion queries) |
| 21. Canvas Rendering | `resources-and-pipelines/configure-a-canvas-and-present.md`; tone mapping and colour spaces are left to the specification |
| 22. Errors & Debugging | `model/validation-timelines-and-errors.md`, `compute-and-performance/debug-a-webgpu-page.md` |
| 23. Detailed Operations | Not covered: the rasterization and fragment-processing algorithms |
| 24. Type Definitions | — |
| 25. Feature Index | `model/limits-and-features.md` (feature names); per-feature behaviour is left to the specification |
| 26. Appendices | `resources-and-pipelines/resource-and-pipeline-defaults.md` touches texture format rules; the format capability tables are left to the specification |

### Map of the WGSL specification

| Chapter | Covered here by |
|---|---|
| 1. Introduction | `wgsl/wgsl-deep-dive.md` |
| 2. WGSL Module | `wgsl/what-the-compiler-rejects.md` (shader-creation, pipeline-creation and dynamic errors, diagnostics) |
| 3. Textual Structure | Not covered: tokens, literals and comments |
| 4. Directives | `wgsl/what-the-compiler-rejects.md` (`enable`, `requires`, `diagnostic`) |
| 5. Declaration and Scope | — |
| 6. Types | `wgsl/types-and-memory-layout.md`, `wgsl/what-the-compiler-rejects.md` (conversions), `wgsl/statements-operators-and-texture-types.md` (texture and sampler types) |
| 7. Variable and Value Declarations | `wgsl/what-the-compiler-rejects.md` (`const`, `override`, `let`, `var`), `wgsl/types-and-memory-layout.md` (address spaces) |
| 8. Expressions | `wgsl/what-the-compiler-rejects.md` (const and override expressions, division by zero), `wgsl/statements-operators-and-texture-types.md` (operators that need parentheses); the operator type tables are left to the specification |
| 9. Statements | `wgsl/statements-operators-and-texture-types.md` |
| 10. Assertions | Not covered |
| 11. Functions | `wgsl/what-the-compiler-rejects.md` (no recursion) |
| 12. Attributes | `wgsl/entry-points-and-built-ins.md`, `wgsl/types-and-memory-layout.md` (`@align`, `@size`) |
| 13. Entry Points | `wgsl/entry-points-and-built-ins.md` |
| 14. Memory | `wgsl/types-and-memory-layout.md`, `wgsl/lay-out-a-buffer-for-a-wgsl-struct.md` |
| 15. Execution | `wgsl/what-the-compiler-rejects.md` (uniformity), `compute-and-performance/compute-shaders.md` (compute shader execution); floating-point accuracy: see `floating-point/` for the formats |
| 16. Keyword and Token Summary | — |
| 17. Built-in Functions | `wgsl/entry-points-and-built-ins.md` (categories and the rules on where a call is legal), `wgsl/statements-operators-and-texture-types.md` (texture and buffer-view function names); the per-function signatures are left to the specification |
| 18. Grammar for Recursive Descent Parsing | — |

## Lookup notes
- Chapter numbers belong to the drafts named in `applies-to`; a later draft may renumber them, so cite a chapter by its title as well.
- "Left to the specification" marks material these docs do not copy: long tables and signature lists that the specification itself is the best lookup for (decided 2026-12-16, TRACKER T-jf9kgr). `research/webgpu/` holds the research reports, which say what was left out and why.
- Rendering engines built on WebGPU are separate topics: `threejs/` and `babylonjs/`.

## Takeaways
- Read stage 2 before writing any WebGPU code: the error model decides how every later example has to be checked.
- Read stage 4's layout docs before sharing a struct with a shader; a wrong offset is not reported as an error.

## Verification status
- Verified: 2 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C, 2026. Rank 1. Backs: the 26 chapter titles. [^spec]
- [WebGPU Shading Language](https://www.w3.org/TR/WGSL/) — W3C, 2026. Rank 1. Backs: the 18 chapter titles. [^wgsl]

## Related
- `webgpu/best-practices.md` — the practices that follow from the covered docs.
- `webgpu/support/browser-and-runtime-support.md` — where the API is available.
- `floating-point/` — the IEEE 754 formats behind `f32` and `f16`.
- `performance/` — how to measure before optimizing.
