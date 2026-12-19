---
schema: knowledge-doc/v1
type: concept
topic: webgpu/compute-and-performance
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "WGSL W3C Candidate Recommendation Draft, 28 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, wgsl, compute-shader, compute-pipeline, workgroup, dispatchworkgroups, storage-buffer, gpgpu, limits]
derived-from: [webgpu/compute-and-performance/compute-performance-and-debugging-deep-dive.md]
ranked-sources: true
---

# WebGPU compute shaders

## Summary
**TL;DR:** A compute shader is a function the graphics processing unit (GPU) runs many times in parallel, once per point of a grid. The grid is the workgroup size written in the shader multiplied by the workgroup counts passed to `dispatchWorkgroups()`. A compute shader returns nothing: its results are the values it writes into storage buffers, and JavaScript sees them only after copying them into a second, mappable buffer.
**Use this when:** writing or reviewing a compute job (workgroup size, dispatch counts, bindings); a pipeline is invalid because of a workgroup size; a dispatch runs too few or too many invocations; choosing limits to request for compute.
**Not this doc:** the rules of each upload and readback call → `webgpu/compute-and-performance/buffer-upload-and-readback-paths.md`; pipeline creation cost and timing a pass → `webgpu/compute-and-performance/performance.md`; finding out why a job returned wrong data → `webgpu/compute-and-performance/debug-a-webgpu-page.md`; the full limits table → `webgpu/model/limits-and-features.md`.

## Problem
A JavaScript loop over hundreds of thousands of values per step blocks rendering, and Web Workers (background threads of a page) are limited by the number of central processing unit (CPU) cores; a WebGPU compute shader runs the same calculation on thousands of GPU threads in parallel ✅[^chrome-guide]. The model behind it differs from a function call in three ways that cause most first mistakes:

- The numbers given to a dispatch are counts of groups, not counts of function runs.
- The shader has no return value, so "where is my result" has no obvious answer.
- Each size is capped by a limit of the device, and breaking a cap does not throw.

## Mental model
**Analogy:** a fruit harvest. The field is a grid of trees. Pickers work in crews of a fixed size, set once when the job is planned (the **workgroup size**). The farmer does not send pickers one by one: the farmer says how many crews to send along each side of the field (the **dispatch**). Each picker (an **invocation**, one run of the shader function) knows two things: their seat in the crew and their tree in the whole field. A crew shares one crate (**workgroup memory**) that other crews cannot reach. Nobody hands fruit back to the farmer: pickers put it in bins standing in the field (**storage buffers**), and the farmer collects from the bins afterwards.

**Artifact:** the two halves of one compute job. WGSL is the WebGPU Shading Language.
```wgsl
@group(0) @binding(0) var<storage, read_write> data: array<f32>;

@compute @workgroup_size(64)                       // 64 invocations per workgroup
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&data)) { return; }      // the last workgroup is usually partial
  data[id.x] = data[id.x] * 2.0;                   // the result is a write, not a return value
}
```
```js
const pass = encoder.beginComputePass();
pass.setPipeline(pipeline);
pass.setBindGroup(0, bindGroup);
pass.dispatchWorkgroups(Math.ceil(1000 / 64));     // 16 workgroups, so 16 × 64 = 1024 invocations
pass.end();
```

## How it works
Three actors take part:
- **The page's JavaScript** — its job: write the shader, create the pipeline and the buffers, and record a compute pass, via `device.createComputePipeline()` and `GPUComputePassEncoder`.
- **The device** — its job: check the shader's sizes and each dispatch against its limits, and mark the pipeline or the pass invalid when a check fails.
- **The GPU** — its job: run one invocation of the entry point for every point of the grid.

### 1. The entry point
1. In WGSL, the `@compute` attribute declares a function to be an entry point for the compute shader stage of a compute pipeline ✅[^wgsl]. An entry point is the function the GPU starts from, like `main` in a program.
2. `@workgroup_size` gives the x, y and z dimensions of the workgroup grid; y and z are taken as 1 when omitted, and the attribute must only be applied to a compute entry point ✅[^wgsl]. A compute entry point without it is an error in the specification's own example ✅[^wgsl].
3. Each parameter must be a const-expression or an override-expression, all of the same type, `i32` or `u32`. A constant that evaluates to a non-positive value is a shader-creation error; a value that exceeds an upper bound set by the WebGPU API, or a product that exceeds it, is a pipeline-creation error ✅[^wgsl].

### 2. The pipeline and its bindings
1. A `GPUComputePipeline` is a kind of pipeline that controls the compute shader stage and is used in a `GPUComputePassEncoder`; its inputs and outputs are all contained in the bindings, according to its pipeline layout ✅[^spec]. A pipeline is the compiled, fixed recipe for one kind of GPU job; a binding is a numbered slot through which the shader reaches a resource, such as `@group(0) @binding(0)` in the artifact.
2. Compute shaders have no shader stage inputs or outputs: their results are side effects from writing data into storage bindings, either a buffer binding of type `"storage"` or a storage texture binding ✅[^spec].
3. A WGSL variable in the `storage` address space is a storage buffer variable; it may be declared with `read` or `read_write` access, and the default is `read` ✅[^wgsl]. On the JavaScript side, a buffer needs the `STORAGE` usage to be bound as a `"storage"` or `"read-only-storage"` buffer ✅[^spec].
4. At pipeline creation the device checks three things against its limits: the workgroup storage the entry point statically uses, each variable's size rounded up to 16 bytes, must fit `maxComputeWorkgroupStorageSize`; the invocations per workgroup must fit `maxComputeInvocationsPerWorkgroup`; and each `workgroup_size` component must fit the matching `maxComputeWorkgroupSizeX`, `Y` or `Z` ✅[^spec].

### 3. Workgroups, grids and built-in values
1. A **workgroup** is a set of invocations that concurrently execute a compute entry point and share access to the variables in the `workgroup` address space ✅[^wgsl].
2. The **workgroup grid** is the set of integer points (i, j, k) below the three `workgroup_size` values, with exactly one invocation per point; that point is the invocation's **local invocation ID** ✅[^wgsl].
3. A dispatch gives a **dispatch size**, the triple of workgroup counts. The **compute shader grid** spans `workgroup_size × group_count` on each axis, and the dispatch runs exactly one invocation per point; that point is the invocation's **global invocation ID** ✅[^wgsl].
4. A built-in value is an input the GPU fills in for each invocation, requested with `@builtin(...)`. `global_invocation_id` equals `workgroup_id * workgroup_size + local_invocation_id` ✅[^wgsl]. `local_invocation_id` is the position in the workgroup grid and `local_invocation_index` is that position as one linear number ✅[^wgsl]. `num_workgroups` is the dispatch size, and `workgroup_id` is the same for every invocation of one workgroup, from (0,0,0) up to the group counts minus one ✅[^wgsl].

Example: with `@workgroup_size(64)` and `dispatchWorkgroups(16)`, the invocation with `workgroup_id.x` 1 and `local_invocation_id.x` 1 has `global_invocation_id.x` = 1 × 64 + 1 = 65.

### 4. The pass and the dispatch
1. A compute pass is begun with `beginComputePass()`, whose descriptor is optional ✅[^spec]. The pass encoder offers `setPipeline()`, `dispatchWorkgroups(workgroupCountX, workgroupCountY = 1, workgroupCountZ = 1)`, `dispatchWorkgroupsIndirect(indirectBuffer, indirectOffset)` and `end()` ✅[^spec].
2. The x, y and z values of a dispatch are the number of workgroups for each dimension, not the number of shader invocations: an entry point with `@workgroup_size(4, 4)` dispatched with `dispatchWorkgroups(8, 8)` is invoked 1024 times, 4 × 4 × 8 × 8 ✅[^spec].
3. `dispatchWorkgroups()` invalidates the pass encoder if any of the three counts is above `maxComputeWorkgroupsPerDimension`, or if the usage scope, bind group or immediate data checks fail ✅[^spec].
4. An **indirect dispatch** reads its counts from a buffer instead of from the call's arguments. The buffer holds three tightly packed 32-bit unsigned integers (12 bytes in total), in the order of the `dispatchWorkgroups()` arguments ✅[^spec]. The buffer's usage must contain `INDIRECT`, the 12 bytes must fit inside it, and `indirectOffset` must be a multiple of 4 ✅[^spec].

### 5. Running, sharing and waiting
1. Shader invocations have no guaranteed order and will generally run in parallel; developers should not assume that any invocation or workgroup completes before another one starts, and shaders that need synchronization across invocations must use the synchronization built-in functions ✅[^spec].
2. The `workgroup` address space is shared by the invocations of the same compute shader workgroup and is `read_write` ✅[^wgsl]. Its variables must only be statically accessed in a compute shader stage ✅[^wgsl], and when the store type is constructible they start at the zero value of that type ✅[^wgsl].
3. A barrier is a point where the invocations of one workgroup wait for each other, like a crew agreeing that everyone has finished writing on the shared crate label before anyone reads it. `workgroupBarrier()` is a control barrier that affects memory and atomic operations in the `workgroup` address space, and `storageBarrier()` does the same for the `storage` address space ✅[^wgsl]. Every synchronization function must only be used in the compute shader stage and must only be invoked in uniform control flow ✅[^wgsl].
4. `workgroupUniformLoad(p)` returns the value a `workgroup` pointer points to, to all invocations in the workgroup, as a uniform value, and also executes a workgroup barrier ✅[^wgsl].
5. The device may become lost if shader execution does not end in a reasonable amount of time, as determined by the user agent (the browser) ✅[^spec].

### 6. Default compute limits
A limit is a cap the device enforces. A device supports the exact set of limits determined at its creation, and calls are validated against those limits, not the adapter's ✅[^spec]. The default values that bound a compute job are:

- `workgroup_size`: at most 256 in x, 256 in y and 64 in z, with at most 256 invocations per workgroup; the compatibility-mode default for x, y and the per-workgroup count is 128 ✅[^spec].
- Workgroup storage per entry point: 16384 bytes ✅[^spec].
- Each `dispatchWorkgroups()` argument: at most 65535 ✅[^spec].
- A storage buffer binding: at most 134217728 bytes (128 MiB), inside a buffer of at most 268435456 bytes (256 MiB), with binding offsets aligned to 256 bytes ✅[^spec].

Which column applies depends on the feature level asked for in `requestAdapter()`: `featureLevel` defaults to `"core"`, which gives the default limits, while `"compatibility"` gives the compatibility-mode default limits ✅[^spec]. The whole limits table, with the class of each limit and how to request a better value, is in `webgpu/model/limits-and-features.md`.

### 7. Getting the results back
The values stay in the storage buffer on the GPU. In the basic compute demo of MDN (Mozilla Developer Network) Web Docs, the output buffer is created with `STORAGE | COPY_SRC`, a second buffer (a "staging buffer", a mappable holding area) with `MAP_READ | COPY_DST`, the data is copied across, and the staging buffer is mapped so that JavaScript can read it ✅[^mdn]. The rules of every call on that path are in `webgpu/compute-and-performance/buffer-upload-and-readback-paths.md`.

## Worked example
The matrix multiplication from Chrome's "Get started with GPU Compute on the web", with its real inputs and output.

| Step | What the article does | Value |
|---|---|---|
| 1 | Two input matrices, each a `Float32Array` whose first two values are its row and column counts ✅[^chrome-compute] | `[2, 4, 1, 2, 3, 4, 5, 6, 7, 8]` and `[4, 2, 1, 2, 3, 4, 5, 6, 7, 8]` |
| 2 | Three buffers with `STORAGE` usage; the result buffer also gets `COPY_SRC` because it will be copied to another buffer for reading ✅[^chrome-compute] | result size `4 * (2 + 2 * 2)` = 24 bytes, from the article's formula |
| 3 | The shader uses `@workgroup_size(8, 8)` and returns early for invocations outside the result matrix ✅[^chrome-compute] | 64 invocations per workgroup |
| 4 | Dispatch `Math.ceil(firstMatrix[0] / 8)` by `Math.ceil(secondMatrix[1] / 8)` workgroups ✅[^chrome-compute] | `dispatchWorkgroups(1, 1)`: 64 invocations run, and the 4 with x < 2 and y < 2 write a cell |
| 5 | Copy the result into a buffer created with `COPY_DST \| MAP_READ`, submit, then `mapAsync(GPUMapMode.READ)` and `getMappedRange()` ✅[^chrome-compute] | 24 bytes copied |
| 6 | Log the mapped values ✅[^chrome-compute] | `2, 2, 50, 60, 114, 140` |

Reading the output: `2, 2` is the size of the result, and the four values are the rows of the product. The first is 1×1 + 2×3 + 3×5 + 4×7 = 50, and the last is 5×2 + 6×4 + 7×6 + 8×8 = 140.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A dispatch count above `maxComputeWorkgroupsPerDimension`, direct | The pass encoder is invalidated ✅[^spec]. In one lab run (the package `webgpu` 0.6.2 from npm, the Node.js package registry; Dawn on Direct3D 12, Node.js 24.22.1), `dispatchWorkgroups(65536)` gave a `GPUValidationError` in the error scope ✅[^lab] | The count is checked when the command is recorded |
| The same, through `dispatchWorkgroupsIndirect()` | The dispatch returns without running: the step that finds a count above the limit says only "return" ✅[^spec] | The counts are read from the buffer when the GPU reaches the command, after recording and submission |
| A dispatch so large that `global_invocation_index` would exceed the `u32` range | `dispatchWorkgroups` invalidates the pass encoder; `dispatchWorkgroupsIndirect` does not execute ✅[^wgsl] | The same direct and indirect split |
| More than 65,535 workgroups needed along one axis | A larger one-dimensional dispatch is a validation error; Chrome's guide always dispatches in two dimensions and computes the index from both ✅[^chrome-guide] | 65,535 workgroups of 64 cover about 4.19 million elements ✅[^chrome-guide] |
| An element count that is not a multiple of the workgroup size | The last workgroup is usually partial, so the shader skips invocations past the end ✅[^chrome-guide] | A dispatch always runs whole workgroups |
| `@workgroup_size(256)` on a device whose limit is 128 | In a report against vgpu 0.4.0 (a WebGPU library for Node.js), the pipeline failed validation; Dawn's message named the maximum allowed (128, 128, 64) and said the adapter's higher limit can be specified in `requiredLimits` when calling `requestDevice()` ✅[^vgpu] | The device was created with a `maxComputeWorkgroupSizeX` of 128 although the adapter supported 1024 ✅[^vgpu]; validation uses the device's limits ✅[^spec] |
| "Sizes up to 256 work everywhere" | Chrome's guide (Rank 4) says workgroup sizes up to 256 invocations in total, and up to 64 in z, work on every device without checks because they are within the default limits ✅[^chrome-guide]. The specification (Rank 1) governs: its compatibility-mode default for x, y and the per-workgroup count is 128 ✅[^spec] | The guide's sentence holds for the default `"core"` feature level only |
| A compute job whose pipeline is invalid, with nothing thrown | In the vgpu report, the program read back the unmodified buffer (`1.5` where `42` was expected) and nothing threw ✅[^vgpu] | Most WebGPU calls do not throw; an invalid submit is dropped, and `mapAsync()` can still resolve with stale or zeroed data ✅[^chrome-guide] |
| A missing entry point name | In the same lab run, `createComputePipelineAsync()` rejected with a `GPUPipelineError` whose `reason` was `validation`, while `createComputePipeline()` returned a `GPUComputePipeline` object and put a `GPUValidationError` in the error scope ✅[^lab] | See `webgpu/compute-and-performance/performance.md` for the two creation calls |
| The z loop of the specification's compute algorithm ⚖️ open conflict | The WebGPU specification's algorithm, as published, bounds the local z loop by `workgroupSize.y` ✅[^spec] (Rank 1); WGSL bounds the grid's k coordinate by `workgroup_size_z` ✅[^wgsl] (Rank 1) | No source says which is meant. The built-in values in both documents use the z size, so it reads like an editorial slip |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Compute shader on the GPU | Suits a lot of arithmetic per value over large datasets; results that stay on the GPU between steps benefit the most ✅[^chrome-guide] | Copying data to the GPU and reading it back has a fixed cost that can exceed the time the calculation takes on the CPU ✅[^chrome-guide] |
| A Web Worker, optionally with WebAssembly SIMD (single instruction, multiple data) | Suits light per-element work, small datasets, or calculations that need the result after every step ✅[^chrome-guide] | Limited by the number of CPU cores ✅[^chrome-guide] |
| Workgroup size 64 for one-dimensional data | A starting point: a multiple of the 32- or 64-thread execution width of most GPUs, and within the default limits ✅[^chrome-guide] | Not tuned; the guide says to tune with measurements ✅[^chrome-guide] |
| 8 × 8 or 16 × 16 for two-dimensional grids | Matches images and matrices ✅[^chrome-guide] | The dispatch needs a count per axis |
| 128 or 256 | Memory-bound kernels often run well there ✅[^chrome-guide] | Kernels that use `var<workgroup>` shared memory may need smaller workgroups ✅[^chrome-guide]; above 128 needs the `"core"` defaults or a requested limit |

## Takeaways
- Compute the dispatch counts as `Math.ceil(elements / workgroupSize)` per axis and guard the shader against the invocations past the end. [rule-candidate]
- Keep one constant for the workgroup size and use it in both the shader and the dispatch arithmetic.
- Treat a compute result as valid only after checking for errors: an invalid pipeline or pass does not throw. [rule-candidate]
- Stay at or below a workgroup size of 128 per axis and per workgroup, or request the higher limit explicitly, when the code may run on a compatibility-mode device.
- Do not rely on the order in which invocations or workgroups run; coordinate inside one workgroup with barriers.
- Dispatch in two dimensions when the element count can pass 65,535 workgroups.

## Verification status
- Verified: 69 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probes P9 (missing entry point, async against sync creation) and P10 (dispatch above the limit). Observations of one implementation on one machine. [^lab]
- `webgpu/compute-and-performance/compute-performance-and-debugging-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: compute pipeline, pass and dispatch rules, execution order, limits, feature levels, the algorithm's z loop. [^spec]
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: `@compute`, `@workgroup_size`, workgroups and grids, built-in values, address spaces, synchronization functions. [^wgsl]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: How it works §7, the output and staging buffers of the basic compute demo. [^mdn]
- [Get started with GPU Compute on the web](https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute?hl=en) — Chrome for Developers, 2025. Rank 4. Backs: Worked example. [^chrome-compute]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: Problem, Edge cases, Trade-offs (workgroup size guidance, two-dimensional dispatch, where to run a computation). [^chrome-guide]
- [compute(): pipeline-creation validation failure is never surfaced to JS (vgpu issue 416)](https://github.com/vercel-labs/vgpu/issues/416) — GitHub issue, 2026. Rank 6. Backs: Edge cases, the workgroup size above a device's limit and the stale readback. [^vgpu]

## Related
- `webgpu/compute-and-performance/buffer-upload-and-readback-paths.md` — every call on the way into and out of a buffer.
- `webgpu/compute-and-performance/performance.md` — pipeline creation cost, reuse, timing a compute pass.
- `webgpu/compute-and-performance/debug-a-webgpu-page.md` — finding the error behind a wrong result.
- `webgpu/model/` — the device, its limits and features, and where validation errors go.
- `webgpu/resources-and-pipelines/` — buffers, bind groups, pipeline layouts and command encoding as types.
- `webgpu/wgsl/` — the language around the compute entry point: types, memory layout, built-ins.
- `webgpu/support/` — where compute shaders are available.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `floating-point/` — why GPU and CPU results can differ in the last bits.
- `performance/` — measuring before choosing the GPU path.
- `threejs/`, `babylonjs/` — libraries with their own compute support.
