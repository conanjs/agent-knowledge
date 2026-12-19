---
schema: knowledge-doc/v1
type: reference
topic: webgpu
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "WGSL W3C Candidate Recommendation Draft, 28 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn) on Node.js 24.22.1, Windows 11 x64, Direct3D 12, Intel UHD Graphics, 2026-12-16", "lab observation: Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1 on Windows 11 x64, Intel UHD Graphics, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, wgsl, best-practices, catalog, validation, device-loss, memory-layout, compute, performance]
ranked-sources: true
---

# WebGPU best practices

## Summary
**TL;DR:** Twenty-one practices for code that uses WebGPU (the API, application programming interface, of the World Wide Web Consortium, W3C, for driving the graphics processing unit, GPU) and WGSL (the WebGPU Shading Language), each with the situation it applies to, what to do, and its evidence: a passage of the specifications or a lab run of this knowledge base, through the doc that explains it. Most of them follow from three facts: almost no WebGPU call throws when it fails, a device can be lost at any time, and the bytes of a buffer must match the layout the shader computes, not the one the host language would pick.
**Use this when:** you write or review WebGPU code, or need one line to justify a review comment.
**Not this doc:** the explanations behind each practice → the doc in its Evidence column; how to measure before optimizing → `performance/`.

## Scope
Practices `WG-1` to `WG-21`, grouped by area. **Applies:** `always` (no reason to do otherwise), `canvas` (code that draws to a canvas), `compute` (code that runs compute shaders), `buffers` (code that shares structured data with a shader), `porting` (code moved from WebGL 2). Paths in the Evidence column are relative to `knowledge/webgpu/`. A lab result is an observation of one implementation (Dawn) on one machine, with the versions in `applies-to`; the specification passage next to it is the rule.

## Catalog
### Start-up and support

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| WG-1 | Starting WebGPU | Treat a missing `navigator.gpu`, a `null` adapter and a rejected `requestDevice()` as one outcome, the fallback path; never assume an adapter exists | always | The spec's own example notes that `requestAdapter()` may resolve with `null` when no suitable adapter is found ✅[^spec]; `support/detect-support-and-fall-back.md` |
| WG-2 | Creating a device, at start-up or after a loss | Call `requestAdapter()` right before each `requestDevice()`; never keep an adapter for later | always | An adapter can create one device only: a successful `requestDevice()` changes its state to "consumed", and an adapter may also expire at any time ✅[^spec]; a second `requestDevice()` on the same adapter was rejected with `OperationError` ✅[^lab], in Chrome 159, Edge 159 and Firefox 162 too, and an adapter requested before a GPU-process crash gave no working device in any of the three ✅[^lab-browsers]; `model/adapter-device-and-queue.md` |
| WG-3 | Choosing limits and features | Request a feature or a limit better than the default only when the code needs it, and read the values from `device.limits` | always | Applications should generally only request features they may actually require, and limits better than the defaults only if they may actually require them; better limits may have a performance impact ✅[^spec]; `model/limits-and-features.md` |
| WG-4 | Saying where the code runs | State support as browser, version, operating system and graphics hardware, not as a browser name | always | Chromium ships WebGPU from 113 on Mac, Windows x86/x64 and ChromeOS but on Linux only for named hardware (Intel Gen12+ from 144, NVIDIA under Wayland from 147); Firefox from 141 on Windows; Safari from 26 ✅[^impl-status]; `support/browser-and-runtime-support.md` |

### Errors and device loss

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| WG-5 | Work that can fail (creating resources, encoding and submitting a run) | Wrap it in `pushErrorScope()` / `popErrorScope()` and check the result; do not rely on `try`/`catch` | always | `createBuffer()` with an invalid usage did not throw and returned a `GPUBuffer`; the error arrived as a `GPUValidationError` from `popErrorScope()` ✅[^lab]; the spec says to prefer error scopes for known error cases ✅[^spec]; `model/validation-timelines-and-errors.md` |
| WG-6 | Errors nobody scoped | Register one `uncapturederror` listener per device for telemetry; never use it as control flow | always | The spec intends the event for telemetry and reporting unexpected errors, and it is not necessarily dispatched for every uncaptured error ✅[^spec]; the unscoped error raised one event ✅[^lab]; `model/validation-timelines-and-errors.md` |
| WG-7 | Any long-lived page | Attach a handler to `device.lost` right after creating the device; unless the reason is `"destroyed"`, start again from `requestAdapter()` and re-create every resource | always | The spec's example re-initializes unless `info.reason` is `'destroyed'` and notes that resources of the previous device need to be re-created ✅[^spec]; after `device.destroy()` the promise resolved with reason `"destroyed"`, and a later `createBuffer()` neither threw nor raised an event ✅[^lab]; ending the GPU process resolved it with reason `"unknown"` in Chrome 159, Edge 159 and Firefox 162, and a new adapter and device then worked ✅[^lab-browsers]; `model/device-loss-and-recovery.md` |
| WG-8 | Every object you create | Give it a `label` | always | Dawn's error messages name the object involved, and showed `[Buffer (unlabeled)]` where no label was set (probes P5 and P7 in `out-lab.txt`) ✅[^lab]; `compute-and-performance/debug-a-webgpu-page.md` |
| WG-9 | A shader that does not work | Read `getCompilationInfo()` on the module, and check pipeline creation too | always | A WGSL type error did not throw; `getCompilationInfo()` gave one error with line 3, column 7 ✅[^lab]; an integer division by zero is a shader-creation error when the divisor is a const-expression but a pipeline-creation error when it is an override-expression ✅[^wgsl]; `wgsl/what-the-compiler-rejects.md` |

### Buffers and data layout

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| WG-10 | Choosing buffer usage | Treat mappable buffers as staging buffers only: `MAP_READ` with `COPY_DST`, `MAP_WRITE` with `COPY_SRC` | always | `MAP_READ` may only be combined with `COPY_DST`, and `MAP_WRITE` only with `COPY_SRC` ✅[^spec]; `MAP_READ | MAP_WRITE` gave a validation error ✅[^lab]; `resources-and-pipelines/buffers-textures-and-samplers.md` |
| WG-11 | Reading results back | Copy the result into a `MAP_READ | COPY_DST` buffer, `mapAsync()` it, copy the values out, then `unmap()` | compute | Follows from the usage rule of WG-10 ✅[^spec]; after `unmap()` the `ArrayBuffer` from `getMappedRange()` had `byteLength` 0 ✅[^lab]; `compute-and-performance/buffer-upload-and-readback-paths.md` |
| WG-12 | A mapped buffer | Call `unmap()` before submitting work that uses it | always | A mapped buffer cannot be used by the GPU and must be unmapped before work using it can be submitted ✅[^spec]; a submit that used a mapped buffer gave "used in submit while mapped" ✅[^lab]; `resources-and-pipelines/buffers-textures-and-samplers.md` |
| WG-13 | `queue.writeBuffer()` | Keep the written size a multiple of 4 bytes; pad the data if needed | always | The spec requires the contents size, in bytes, to be a multiple of 4 ✅[^spec]; a 6-byte write threw `OperationError` at the call, outside any error scope ✅[^lab]; `compute-and-performance/buffer-upload-and-readback-paths.md` |
| WG-14 | A WGSL struct in a buffer | Compute each offset with the WGSL rules (`roundUp(k, n) = ⌈n ÷ k⌉ × k`); never add up member sizes or reuse the host language's layout | buffers | The spec defines `roundUp` and the array stride as `roundUp(AlignOf(E), SizeOf(E))` ✅[^wgsl]; in `struct { a: f32, b: vec3f, c: f32 }` the shader read `b` from byte 16 and `c` from byte 28, and a 20-byte buffer was refused because the minimum binding size is 32 ✅[^lab]; `wgsl/lay-out-a-buffer-for-a-wgsl-struct.md`, `wgsl/types-and-memory-layout.md` |
| WG-15 | Mixing numeric types in WGSL | Convert explicitly (`f32(x)`) | always | WGSL provides implicit conversions and promotions only from abstract types ✅[^wgsl]; initializing an `i32` from an `f32` value was a compile error (probe P3 in `out-lab.txt`) ✅[^lab]; `wgsl/what-the-compiler-rejects.md` |

### Pipelines, bind groups and canvas

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| WG-16 | Creating pipelines | Create each pipeline once, ahead of its first use, with `createRenderPipelineAsync()` or `createComputePipelineAsync()` | always | The spec prefers the async methods whenever possible because they prevent blocking queue-timeline work on pipeline compilation, and warns that the sync methods can stall the device timeline ✅[^spec]; in one run `createComputePipeline()` held JavaScript for 66.0 ms while `createComputePipelineAsync()` returned after 1.2 ms and resolved after 179.8 ms ✅[^lab]; `compute-and-performance/performance.md` |
| WG-17 | A failed pipeline | With the async methods, catch the rejection (`GPUPipelineError`); with the sync methods, use an error scope | always | A missing entry point rejected the async call with `GPUPipelineError`, reason `validation`; the sync call returned a pipeline object and raised a validation error ✅[^lab]; `compute-and-performance/debug-a-webgpu-page.md` |
| WG-18 | Bind groups used by more than one pipeline | Create explicit bind group layouts and a pipeline layout; keep `layout: "auto"` for simple, one-off pipelines | always | The spec recommends explicit layouts in most cases: bind groups created from default layouts cannot be used with other pipelines, and the default layout may change when shaders change ✅[^spec]; `resources-and-pipelines/bind-groups-and-pipelines.md` |
| WG-19 | Drawing a frame | Call `context.getCurrentTexture()` in the same task that renders to it, every frame; never keep the texture | canvas | The spec says an application should call `getCurrentTexture()` in the same task that renders to the canvas texture, because otherwise the texture could be destroyed first ✅[^spec]; rendering to a texture kept past presentation was a validation error in Chrome 159, Edge 159 and Firefox 162 ✅[^lab-browsers]; `resources-and-pipelines/configure-a-canvas-and-present.md` |
| WG-20 | Dispatching compute work | Compute the workgroup count as `Math.ceil(n / workgroupSize)`, guard the shader against indices past the end, and keep each count within `device.limits.maxComputeWorkgroupsPerDimension` | compute | `dispatchWorkgroups(65536)` with the default limit of 65535 gave a validation error ✅[^lab]; `compute-and-performance/compute-shaders.md` |

### Porting from WebGL 2

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| WG-21 | Reusing projection matrices | Re-derive them for a clip-space depth of 0 to 1 | porting | In WebGPU's normalized device coordinates, 0.0 ≤ z ≤ 1.0 ✅[^spec]; `support/webgpu-vs-webgl2.md` |

## Lookup notes
- Error-message wording in the Evidence column is Dawn's; other implementations word their messages differently, so code must never parse a message.
- The timing in WG-16 is one run on one machine; it shows which call holds the script, not how long a pipeline takes elsewhere. For a measured comparison follow `performance/`.
- Practices that rest only on community sources (for example, which upload path is fastest) are not listed here: the docs under `compute-and-performance/` record them with the sources that disagree.
- The frameworks built on WebGPU apply several of these practices for the application; see `threejs/` and `babylonjs/`.

## Takeaways
- Review new WebGPU code against `WG-5`, `WG-7` and `WG-14` first: an unchecked error, an unhandled device loss and a mislaid struct member all fail without throwing.
- When a practice and a browser's behaviour disagree, re-read the specification draft named in `applies-to`: both specifications are still drafts.

## Verification status
- Verified: 36 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/README.md` — the lab run of 2026-12-16 (12 probes; npm package `webgpu` 0.6.2, Dawn, on Node.js 24.22.1, Windows 11 x64, Direct3D 12, Intel UHD Graphics); script `lab.mjs` and output `out-lab.txt` in the same folder. [^lab]
- `research/webgpu/lab-browsers-2026-12-16/README.md` — browser lab run of 2026-12-16 (`page/lab.js`, `server.mjs`, output in `out-*.json`): Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1, each once with a new profile, on Windows 11 x64 with Intel UHD Graphics (Direct3D 12). Backs: WG-2, WG-7 and WG-19. [^lab-browsers]
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C, 2026. Rank 1. Backs: adapter states, the `null` adapter, limits and features advice, error scopes and `uncapturederror`, the device-loss example, buffer usage and mapping rules, `writeBuffer()` size rule, pipeline creation notes, default layouts, `getCurrentTexture()`, clip-space depth. [^spec]
- [WebGPU Shading Language](https://www.w3.org/TR/WGSL/) — W3C, 2026. Rank 1. Backs: `roundUp` and array stride, implicit conversions, the stage at which a division by zero is reported. [^wgsl]
- [Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) — GPU for the Web Community Group, living. Rank 1. Backs: the versions and platforms in WG-4. [^impl-status]

## Related
- `webgpu/learning-path.md` — the reading order for the docs these practices point to.
- `webgpu/model/model-and-validation-deep-dive.md` — the reasoning behind WG-1 to WG-9.
- `webgpu/wgsl/wgsl-deep-dive.md` — the layout and compiler rules behind WG-14 and WG-15.
- `performance/` — measuring before and after an optimization.
- `floating-point/` — the number formats behind WGSL's `f32` and `f16`.
