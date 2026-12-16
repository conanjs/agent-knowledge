---
schema: knowledge-doc/v1
type: concept
topic: webgpu/compute-and-performance
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Chrome 121 (timestamp queries in compute and render passes, 100 microsecond quantization, DXC shader compilation on Windows)", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, performance, pipeline-creation, createcomputepipelineasync, bind-group-reuse, render-bundle, timestamp-query, batching, dispatch-overhead]
derived-from: [webgpu/compute-and-performance/compute-performance-and-debugging-deep-dive.md]
ranked-sources: true
---

# WebGPU performance: creation cost, reuse, batching and timing

## Summary
**TL;DR:** In WebGPU the expensive steps are the ones done per object or per call rather than per frame of real work: compiling a pipeline, creating buffers and bind groups, crossing between JavaScript and the graphics processing unit (GPU), and each separate dispatch. Create pipelines ahead of use with the async methods, create buffers and bind groups once, record repeated draw commands into render bundles, and measure GPU time with timestamp queries, whose values are coarse and need care to read.
**Use this when:** a page stutters the first time something is drawn or computed; deciding when to create pipelines, buffers and bind groups; a GPU-time number looks too large, negative or rounded; judging whether a faster shader will make the whole job faster.
**Not this doc:** how to benchmark in general (warm-up, repeats, distributions) → [Benchmarking methodology](../../performance/measurement/benchmarking-methodology.md); separating transfer time from compute time → [Accelerator data and cost](../../performance/accelerator-data-and-cost.md); the rules of each upload and readback call → `webgpu/compute-and-performance/buffer-upload-and-readback-paths.md`.

## Problem
WebGPU code that is correct can still be slow in ways a JavaScript profiler does not show. A call such as `createComputePipeline()` returns at once, yet the real work may stall the device later. A timing taken around one dispatch mostly measures waiting, not the dispatch. And a per-pass GPU time, added up over a frame, can come out several times larger than the frame itself. Without knowing where the work really happens, effort goes into the shader while the cost sits in creation, in per-call overhead or in the measurement.

## Mental model
**Analogy:** a print shop. Making a printing plate (a **pipeline**, the compiled recipe for one kind of GPU job) is slow, so plates are made before the shop opens, not while a customer waits. Paper and ink are set out on the bench once (**buffers** and **bind groups**, the data and the list that points a shader at it) and reused for every job. Orders are handed to the press room as one stack (a **command buffer**), and a job sheet that never changes is laminated and reused (a **render bundle**). The only clock is on the press-room door: it stamps when a job goes in and when it comes out (**timestamp queries** on a pass), and it shows coarse ticks, not exact nanoseconds.

**Artifact:**
```js
// Once, ahead of use: the Promise resolves when the pipeline is ready.
const pipeline = await device.createComputePipelineAsync({
  layout: 'auto',
  compute: { module, entryPoint: 'main' },
});
const bindGroup = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });

// Every run: reuse both, and time the pass (needs the "timestamp-query" feature).
const querySet = device.createQuerySet({ type: 'timestamp', count: 2 });
const pass = encoder.beginComputePass({
  timestampWrites: { querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 },
});
pass.setPipeline(pipeline);
pass.setBindGroup(0, bindGroup);
pass.dispatchWorkgroups(16);
pass.end();
```

## How it works
Three places where work happens, which the specification calls timelines:
- **The content timeline** — runs the Web script; it includes calling every method the specification describes ✅[^spec].
- **The device timeline** — holds the GPU device operations the user agent (the browser) issues, including the creation of adapters, devices, resources and state objects; it can live in a separate operating-system process ✅[^spec].
- **The queue timeline** — holds the draw, copy and compute jobs that actually run on the compute units of the GPU ✅[^spec].

A JavaScript timer only sees the first of the three.

### 1. Pipeline creation
1. `createComputePipeline()` and `createRenderPipeline()` return a pipeline object which can be used immediately in a pass encoder; when creation fails, the object is invalid and the call generates either a validation error or an internal error ✅[^spec].
2. The handle is returned immediately, but actual pipeline creation is not synchronous. If it takes a long time, this can incur a stall in the device timeline at some point between the creation call and the execution of the `submit()` in which the pipeline is first used; the point is unspecified, but most likely at creation, at the first `setPipeline()`, at the encoder's `finish()` or at `submit()` ✅[^spec].
3. `createComputePipelineAsync()` returns a Promise that resolves when the created pipeline is ready to be used without additional delay. If creation fails, the Promise rejects with a `GPUPipelineError` and no `GPUError` is dispatched to the device. A note says that use of this method is preferred whenever possible, as it prevents blocking the queue timeline work on pipeline compilation ✅[^spec]. `createRenderPipelineAsync()` resolves and rejects the same way ✅[^spec].
4. A `GPUPipelineError`'s reason is `"validation"` or `"internal"` ✅[^spec].
5. What compiles the shader differs by platform. Chrome 121 began using DXC (DirectX Compiler) instead of FXC (FX Compiler) to compile shaders on Windows Direct3D 12 machines equipped with SM6+ graphics hardware (SM6 is Shader Model 6, a Direct3D shader feature level), and its release notes report a 20% average increase in compute shader compilation speed in initial testing ✅[^chrome-121].

### 2. Creating once and reusing
1. Chrome's data-parallel guide creates the buffers and the bind group once, when the GPU path starts, and reuses them for every run; per run, only the input is written ✅[^chrome-guide].
2. When the element count changes, the guide destroys the old buffers and creates new buffers and a new bind group ✅[^chrome-guide].
3. Limits have a price too: even where supported, setting "better" limits may have a performance impact, so applications should generally only request limits better than the defaults if they may actually require them ✅[^spec].

### 3. Batching commands
1. GPU operations are not issued directly: they are encoded into `GPUCommandBuffer`s through the builder-like `GPUCommandEncoder` and later sent to the GPU with `queue.submit()` ✅[^explainer].
2. A command encoder builds a batch of "buffered" commands that will be sent to the GPU at some point, while the methods on `GPUBuffer` are "unbuffered" and execute at the time they are called; `submit()` executes all the commands stored in the array it receives, atomically and in order ✅[^chrome-compute].
3. A `GPUCommandBuffer` can only be submitted once, at which point it becomes invalidated; to reuse rendering commands across multiple submissions, the specification points to `GPURenderBundle` ✅[^spec].

### 4. Render bundles
1. A bundle is a partial, limited pass that is encoded once and can then be executed multiple times as part of future pass encoders, which can reduce the overhead of encoding and submitting commands that are issued repeatedly without changing ✅[^spec]. The specification's Bundles section defines one kind, `GPURenderBundle`, so nothing equivalent exists for compute passes ✅[^spec].
2. A render bundle encoder must be created with at least one attachment format: a non-null entry in `colorFormats`, or a `depthStencilFormat` ✅[^spec].
3. `executeBundles()` requires each bundle's layout to equal the pass's layout, and a bundle that is read-only for depth or stencil when the pass is ✅[^spec].
4. When a render bundle is executed, it does not inherit the render pass's pipeline, bind groups, immediate data, or vertex and index buffers. After it has executed, that state of the pass is cleared, not restored, and this occurs even if zero bundles are executed ✅[^spec].
5. `setViewport()`, `setScissorRect()`, `setBlendConstant()`, `setStencilReference()`, the occlusion query calls and `executeBundles()` are declared on `GPURenderPassEncoder` itself, while `GPURenderBundleEncoder` includes only the commands, debug, binding and render-commands mixins and adds `finish()` ✅[^spec].

### 5. Timestamp queries
A timestamp query writes the GPU's clock into a slot of a query set at a chosen moment; two of them around a pass give the pass's duration.

1. The `"timestamp-query"` feature adds the `"timestamp"` query type and the `timestampWrites` member of both the compute and the render pass descriptor ✅[^spec]. Occlusion queries, the other query type, are only available on render passes ✅[^spec].
2. `createQuerySet()` with type `"timestamp"` throws a `TypeError` when the feature is not enabled; a `count` above 4096 generates a validation error ✅[^spec].
3. `timestampWrites` needs a query set of type `"timestamp"`, at least one of `beginningOfPassWriteIndex` and `endOfPassWriteIndex`, no two equal, each below the query set's count ✅[^spec].
4. The beginning index is written before the pass's commands begin executing, and the end index after they finish ✅[^spec].
5. `resolveQuerySet()` copies the values into a buffer: the destination needs `QUERY_RESOLVE` usage, `destinationOffset` must be a multiple of 256, and each query takes 8 bytes ✅[^spec]. From there the values are read like any other GPU data, through a mappable buffer.
6. Values are nanoseconds as 64-bit unsigned integers, but they are implementation-defined, and applications must handle arbitrary timestamp results ✅[^spec]. The physical device may occasionally reset its counter, which can give negative deltas; such instances should be rare and those data points can safely be discarded ✅[^spec].
7. Precision must be reduced, to mitigate security and privacy concerns: the queue timestamp goes through "coarsen time" with `crossOriginIsolatedCapability` set to false, and a note adds that cross-origin isolation never applies to the device or queue timelines ✅[^spec].
8. In Chrome, according to the WebGPU release notes for Chrome 121, timestamp queries are quantized with a resolution of 100 microseconds, and enabling the "WebGPU Developer Features" flag at `chrome://flags/#enable-webgpu-developer-features` disables that quantization during development ✅[^chrome-121].
9. The same release notes give the steps: request a device with the `"timestamp-query"` feature, create a query set of type `"timestamp"`, set `timestampWrites`, resolve into a buffer with `resolveQuerySet()`, copy the result to the CPU (central processing unit) side, and decode it as a `BigInt64Array` ✅[^chrome-121].

### 6. Keeping the page responsive
Chrome's guide runs device creation, uploads and readback in a dedicated module Worker (a background thread of the page), so that input, scrolling and rendering stay responsive; WebGPU is available in workers ✅[^chrome-guide]. The cost of the upload and readback paths themselves is in `webgpu/compute-and-performance/buffer-upload-and-readback-paths.md`.

## Worked example
One lab run that timed the two ways of creating a compute pipeline: Node.js 24.22.1 with the package `webgpu` 0.6.2 from npm, the Node.js package registry (Dawn bindings for Node.js), Direct3D 12 backend, Intel UHD Graphics, Windows 11, on 2026-12-16. Each call got its own shader text, a `@workgroup_size(64)` entry point with a 64-step loop that differs in one constant, so neither call could reuse the other's compiled shader.

| Step | Call | Measured with `performance.now()` |
|---|---|---|
| 1 | `device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } })` | Returned to JavaScript after 66.0 ms ✅[^lab] |
| 2 | `device.createComputePipelineAsync({ ... })`, second shader | Returned its Promise after 1.2 ms ✅[^lab] |
| 3 | `await` that Promise | Resolved 179.8 ms after the call ✅[^lab] |

What the run shows: in this implementation, on this machine, the sync call held JavaScript for 66.0 ms and the async call for 1.2 ms. What it does not show: which is faster overall. It is one run, the two numbers measure different things (time blocked against time until ready), and the lab's notes say the timings depend on the machine and on the driver's shader cache.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Pipelines created on every frame | A Firefox bug report says the official "Marching Cubes" WebGPU sample should not be calling `create*Pipeline` on every frame: caching DXC compilations avoids horrible performance, but samples of good WebGPU usage should not behave this way ✅[^bugzilla] | Each creation may compile a shader; create once, ahead of use |
| An async creation that fails | The Promise rejects and no `GPUError` is dispatched to the device ✅[^spec]. In the lab run, a missing entry point rejected with `GPUPipelineError`, `reason` `validation`, while the sync call returned a pipeline object and put a `GPUValidationError` in the error scope ✅[^lab] | An error scope around an async creation sees nothing; the rejection is the signal |
| The device is lost during async creation | The Promise resolves with the pipeline instead of rejecting ✅[^spec] | The specification resolves when the pipeline is valid or the device is lost |
| Timing a single dispatch | A 2026 preprint found that single-operation measurements include GPU–CPU synchronization, and that sequential dispatches with one sync at the end isolate the true per-dispatch cost ✅[^arxiv]. Single-operation timings overestimated by 10 to 60 times: on Dawn, a single operation of about 497 µs held about 24 µs of dispatch and about 450 µs of synchronization ✅[^arxiv] | Waiting for the GPU is counted as if it were the dispatch |
| Adding up JavaScript-side timings | They do not directly sum to wall-clock time ✅[^arxiv] | The submit call is asynchronous ✅[^arxiv] |
| A much faster kernel, a barely faster job | In the same preprint, an 84× faster softmax (45 ms to 0.54 ms) did not improve end-to-end performance in proportion: per-operation overhead, not kernel execution time, dominated ✅[^arxiv] | The work was many small dispatches |
| Caching and batching in a sync-bound loop | There, command batching, buffer pooling and bind group caching all gave negligible benefit, because generating one token at a time forces a sync per token ✅[^arxiv] | This is one workload; it does not contradict the reuse advice above, which is about not re-creating objects, or the per-frame pipeline bug |
| Per-dispatch cost across implementations | The preprint measured about 24 to 36 µs per dispatch on desktop Vulkan and about 1040 µs on Firefox regardless of platform, which the authors call consistent with rate-limiting, without having examined Firefox's source ✅[^arxiv] | Overhead per dispatch is a property of the implementation |
| Frame GPU time as the sum of per-pass durations | In a PlayCanvas engine issue, enabling bloom (a dozen small passes) moved the reading from 5 ms to 22 ms while the app stayed at 100 frames per second; a raw WebGPU repro on an M4 Max with Chrome 149 gave about 15 ms by summing and about 2.3 ms as a span, with overlapping passes in 120 of 120 frames ✅[^playcanvas] | Apple GPUs, and tile-based or heavily pipelined GPUs in general, sample timestamps only at stage boundaries and run pass N+1's vertex work during pass N's fragment work, so intervals overlap ✅[^playcanvas] |
| A pass duration below zero | The specification allows for it and says such points can be discarded ✅[^spec]. The PlayCanvas thread describes a begin timestamp that comes back greater than the end as a known Metal or driver artifact ✅[^playcanvas] | Timestamp values are implementation-defined |
| Wanting one timer around the whole frame | The PlayCanvas thread says WebGPU cannot do what WebGL's single `TIME_ELAPSED_EXT` query did, because `GPUCommandEncoder.writeTimestamp()` was removed from the specification, leaving per-pass `timestampWrites` ✅[^playcanvas] | The preprint likewise notes that timestamp queries give only pass-level granularity ✅[^arxiv] |
| Is rounding what makes GPU-time readings wrong? ⚖️ open conflict | Early in the PlayCanvas thread, a contributor said the measured values are not right because they are rounded by browsers to avoid fingerprinting ✅[^playcanvas] (Rank 6). Later the same contributor reported raw, unquantized nanosecond timestamps on Chrome 149 and called the 100 µs quantization real but not what was inflating the numbers ✅[^playcanvas] (Rank 6) | No Rank 1 source read for this doc addresses the cause. Chrome's release notes document the 100 µs quantization for Chrome 121 only; the Chrome 149 reading is one machine's observation |
| MDN (Mozilla Developer Network) Web Docs lists `GPUQuerySet` under "Running queries on rendering passes" | MDN (Rank 3) files it there ✅[^mdn]. The specification (Rank 1) governs: compute pass descriptors take `timestampWrites` too ✅[^spec] | Only occlusion queries are limited to render passes |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `createComputePipeline()` / `createRenderPipeline()` | A handle at once, usable immediately in a pass encoder ✅[^spec] | A possible stall in the device timeline at an unspecified later point ✅[^spec]; failure arrives as an error on the device, not as an exception |
| `createComputePipelineAsync()` / `createRenderPipelineAsync()` | Ready without additional delay once resolved; failure is a rejected Promise ✅[^spec] | The code must wait for the Promise before first use |
| Render bundle for repeated draw commands | Encoded once, executed many times ✅[^spec]. WebGPU Fundamentals (Rank 6) says it can be useful especially if the scene is relatively static ✅[^wgfund] | The pass's pipeline, bind group and buffer state is cleared after `executeBundles()` ✅[^spec] |
| One large buffer written once per frame instead of one write per object | On its author's machine, WebGPU Fundamentals reports 40% less JavaScript time for 8000 objects ✅[^wgfund] | Per-object offsets must respect the offset alignment, 256 bytes by default ✅[^wgfund] |
| Fusing several small kernels into one dispatch | In the preprint, going from 876 to 564 dispatches improved throughput by 53% on Vulkan ✅[^arxiv] | The same fusion gave no benefit on CUDA, NVIDIA's own GPU computing platform ✅[^arxiv]; the shader grows |
| Frame GPU time as the span from the earliest begin to the latest end, with per-pass durations clamped at zero | In the PlayCanvas repro it gave about 2.3 ms against the 15 ms sum, and stays bounded by the real frame time ✅[^playcanvas] | The span includes GPU idle gaps between passes, so on a CPU-bound frame it can read slightly high ✅[^playcanvas] |

## Takeaways
- Create every pipeline once, ahead of first use, with `createComputePipelineAsync()` or `createRenderPipelineAsync()`; never inside the frame loop. [rule-candidate]
- Create buffers and bind groups once and reuse them; re-create them only when a size changes. [rule-candidate]
- Count dispatches and submits before tuning a shader: when the work is many small dispatches, fewer dispatches helps more than a faster kernel.
- Time GPU work with timestamp queries on passes, discard negative deltas, and report a frame as a span, not a sum of passes.
- Treat Chrome's timestamps as quantized to 100 microseconds unless the developer-features flag is on.
- Request limits above the defaults only when the program needs them.

## Verification status
- Verified: 69 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probes P8 (time held by sync and async pipeline creation, one run) and P9 (a failing pipeline, async against sync). Observations of one implementation on one machine. [^lab]
- `webgpu/compute-and-performance/compute-performance-and-debugging-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: timelines, pipeline creation, limits, command buffers, bundles, timestamp queries. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, 2026. Rank 1. Backs: How it works §3, commands are encoded and then submitted. [^explainer]
- [What's New in WebGPU (Chrome 121)](https://developer.chrome.com/blog/new-in-webgpu-121?hl=en) — Chrome for Developers, 2024. Rank 1. Backs: Chrome's 100 microsecond quantization and its flag, the timestamp query steps, DXC shader compilation. [^chrome-121]
- [Characterizing WebGPU Dispatch Overhead for LLM Inference Across Four GPU Vendors, Three Backends, and Three Browsers](https://arxiv.org/html/2604.02344v1) — arXiv preprint, 2026. Rank 2. Backs: Edge cases and Trade-offs, dispatch overhead, single-operation timing, kernel fusion. [^arxiv]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: Edge cases, where MDN lists `GPUQuerySet`. [^mdn]
- [Get started with GPU Compute on the web](https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute?hl=en) — Chrome for Developers, 2025. Rank 4. Backs: How it works §3, buffered and unbuffered commands, submit order. [^chrome-compute]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: How it works §2 and §6, reuse of buffers and bind groups, Workers. [^chrome-guide]
- [WebGPU Speed and Optimization](https://webgpufundamentals.org/webgpu/lessons/webgpu-optimization.html) — webgpufundamentals.org, living. Rank 6. Backs: Trade-offs, render bundles for static scenes, one large buffer write. [^wgfund]
- [Performance metrics in WebGPU are totally incorrect (PlayCanvas issue 8350)](https://github.com/playcanvas/engine/issues/8350) — GitHub issue, 2026. Rank 6. Backs: Edge cases and Trade-offs, overlapping pass timestamps, span against sum, the rounding conflict. [^playcanvas]
- [Bug 1969093: Marching Cubes WebGPU sample shouldn't regenerate the pipeline on every frame](https://bugzilla.mozilla.org/show_bug.cgi?id=1969093) — Mozilla Bugzilla, n.d. Rank 6. Backs: Edge cases, pipelines created every frame. [^bugzilla]

## Related
- [Benchmarking methodology](../../performance/measurement/benchmarking-methodology.md) — warm-up, repeats, distributions and noise control for any timing in this doc.
- [Accelerator data and cost](../../performance/accelerator-data-and-cost.md) — separating input, transfer, compute and output when timing GPU work.
- `webgpu/compute-and-performance/compute-shaders.md` — workgroup sizes and dispatch counts.
- `webgpu/compute-and-performance/buffer-upload-and-readback-paths.md` — what each upload and readback path costs, per source.
- `webgpu/compute-and-performance/debug-a-webgpu-page.md` — checking that a fast result is also a valid one.
- `webgpu/model/` — the device, its limits and its timelines.
- `webgpu/resources-and-pipelines/` — pipelines, bind groups, command encoders and render passes as types.
- `webgpu/wgsl/` — the shader code whose compilation pipeline creation pays for.
- `webgpu/support/` — which browsers and versions the Chrome notes sit among.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `performance/` — the wider method: measure first, then optimize.
- `threejs/`, `babylonjs/` — engines that manage pipelines, bind groups and bundles for the application.
