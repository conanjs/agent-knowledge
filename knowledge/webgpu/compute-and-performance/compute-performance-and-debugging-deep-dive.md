---
schema: deep-dive/v1
topic: webgpu/compute-and-performance
status: verified
applies-to: ["WebGPU, W3C Candidate Recommendation Draft of 16 November 2026", "WGSL, W3C Candidate Recommendation Draft of 28 November 2026", "Chrome 113+ on ChromeOS, macOS and Windows; Chrome 121+ on Android"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: webgpu/compute-and-performance/compute-shaders.md, on: 2026-12-16 }
  - { path: webgpu/compute-and-performance/buffer-upload-and-readback-paths.md, on: 2026-12-16 }
  - { path: webgpu/compute-and-performance/performance.md, on: 2026-12-16 }
  - { path: webgpu/compute-and-performance/debug-a-webgpu-page.md, on: 2026-12-16 }
tags: [webgpu, wgsl, gpu-compute, gpgpu, performance, buffer-mapping, timestamp-query, error-scopes, debugging]
ranked-sources: true
---

# WebGPU compute, performance and debugging

## Summary

**TL;DR:** A WebGPU compute job is a compute pipeline dispatched over a grid of workgroups. Compute shaders have no stage outputs: their results are writes into storage bindings ✅[^webgpu], which the page reads back by copying them into a `MAP_READ | COPY_DST` buffer and mapping it (§4.2). Most WebGPU calls do not throw: errors go to error scopes or the `uncapturederror` event, and `mapAsync()` can still resolve with stale or zeroed data ✅[^chrome-guide], so a compute job needs error scopes, async pipeline creation and limits that fit the device.

**Use this when:** writing or reviewing WebGPU compute code (workgroup sizes, dispatch counts, readback), choosing an upload path, deciding when to create pipelines and bind groups, measuring GPU time with timestamp queries, or tracking down a compute job that returns wrong data without an error.

**Depth:** the compute model (pipelines, workgroups, built-ins, workgroup memory, barriers), buffer mapping and upload paths, pipeline creation cost and async creation, buffer and bind group reuse, render bundles, timestamp queries and their quantization, labels, debug groups, error scopes, `getCompilationInfo()`, Chrome's troubleshooting steps and the WebGPU Inspector extension; the compute limits, the misconceptions sources record, and the conflicts between sources. Out of scope: §1.4.

## 1. Mental model

### 1.1 The problem

A JavaScript loop over hundreds of thousands of values per step blocks rendering, and Web Workers are limited by the number of CPU (central processing unit) cores; WebGPU compute shaders run the same calculation on thousands of GPU (graphics processing unit) threads in parallel ✅[^chrome-guide].

### 1.2 The thesis: three timelines

The spec splits WebGPU work across three timelines: the **content timeline** runs the Web script and every method the spec defines; the **device timeline** holds the GPU device operations the user agent issues, such as creating adapters, devices, resources and state objects, and can live in a separate OS process; the **queue timeline** holds the draw, copy and compute jobs that actually run on the GPU's compute units ✅[^webgpu].

Analogy: the content timeline is a customer at a restaurant counter, the device timeline is the cashier who checks each order, and the queue timeline is the kitchen. The customer's call returns as soon as the order is taken; whether the order was valid, and when the food is ready, is learned later. Example: `device.queue.writeBuffer(buf, 0, data)` returns at once, and the bytes land in `buf` on the queue timeline (§3.3).

The same split explains why reading results back is asynchronous (§3.4): the page can only see a buffer's bytes once the GPU has finished with it.

### 1.3 Where the cost is

Copying data to the GPU and reading it back has a fixed cost that can exceed the time the calculation takes on the CPU; Chrome's guide says to measure both paths with realistic data sizes, keep data on the GPU across iterations, and read back only the values needed ✅[^chrome-guide]. Timing methods in general (warm-up, repeats, distributions) are in the Related docs.

### 1.4 Scope

In scope: general-purpose compute on the GPU from a web page, the performance levers named in the Summary, and debugging. Out of scope, covered by the other docs of `webgpu/` or not at all: the adapter and device model and device loss in general; buffers, textures, bind group layouts and pipeline layouts as types; WGSL language rules beyond compute; browser support tables; the WebGL 2 comparison; rendering technique; native WebGPU libraries (Dawn, wgpu) beyond what browser docs say.

## 2. Concept architecture

### 2.1 Pipeline, pass, command buffer

- A `GPUComputePipeline` controls the compute shader stage and is used in a `GPUComputePassEncoder`; its inputs and outputs are all in the bindings its pipeline layout gives ✅[^webgpu].
- In WGSL, `@compute` declares a function as the compute stage entry point of a compute pipeline, and `@workgroup_size` gives the x, y and z dimensions of its workgroup grid, with y and z taken as 1 when omitted ✅[^wgsl].

### 2.2 Workgroups and invocations

Analogy: a dispatch is an exam hall. Each workgroup is one table of students who share a scratch pad (workgroup memory) and can wait for each other (a barrier); tables cannot talk to each other. Example: `@workgroup_size(64)` seats 64 students per table, and `dispatchWorkgroups(16)` sets up 16 tables.

- A **workgroup** is a set of invocations that concurrently execute a compute entry point and share the variables of the `workgroup` address space. Its **workgroup grid** has exactly one invocation per point, whose coordinate is its **local invocation ID**; a dispatch's **dispatch size** is the number of workgroups per axis; the **compute shader grid** spans `workgroup_size × group_count` per axis with exactly one invocation per point, whose coordinate is its **global invocation ID** ✅[^wgsl].
- `global_invocation_id` equals `workgroup_id * workgroup_size + local_invocation_id`, and `local_invocation_index` is `i + j × workgroup_size_x + k × workgroup_size_x × workgroup_size_y` ✅[^wgsl].
- The `workgroup` address space is shared by the invocations of one compute workgroup and is `read_write` ✅[^wgsl].

### 2.3 Buffer map state

`GPUBuffer.mapState` is `"unmapped"`, `"pending"` (a map was requested and may still succeed or fail validation) or `"mapped"` (`getMappedRange()` may be used) ✅[^webgpu]. MDN's compute example uses the practitioner name "staging buffer" for the buffer that results are copied into and then mapped so JavaScript can read them ✅[^mdn]; the spec's own wording is "driver-allocated staging memory" (§3.3).

### 2.4 Measuring and debugging objects

- Every WebGPU object has a `label`, a developer-provided string used in an implementation-defined way, for example in `GPUError` messages, console warnings, browser developer tools and platform debugging utilities ✅[^webgpu].
- `pushDebugGroup()`, `popDebugGroup()` and `insertDebugMarker()` label groups of commands or one point in them; groups can nest and must be well-balanced, and like object labels they have no required behaviour ✅[^webgpu].
- A **GPU error scope** captures the `GPUError`s generated while it is current, typically for debugging or for fault tolerance; its filter is one of `"validation"`, `"out-of-memory"` and `"internal"` ✅[^webgpu].

## 3. How it works

### 3.1 Creating the pipeline

1. **Immediate creation** (`createComputePipeline()`) returns a handle at once, but creation is not synchronous: a slow creation can stall the device timeline somewhere between the call and the `submit()` that first uses the pipeline, most likely at creation, at the first `setPipeline()`, at the encoder's `finish()` or at `submit()` ✅[^webgpu].
2. **Async creation** (`createComputePipelineAsync()`, `createRenderPipelineAsync()`) returns a Promise that resolves when the pipeline is ready to be used without additional delay; on failure it rejects with a `GPUPipelineError` (whose `reason` is `"validation"` or `"internal"`) and no `GPUError` is dispatched to the device; the spec notes this method is preferred whenever possible, because it does not block queue timeline work on pipeline compilation ✅[^webgpu].
3. **Validation**: the workgroup storage an entry point statically uses, each variable's size rounded up to 16 bytes, must fit `maxComputeWorkgroupStorageSize`; the invocations per workgroup must fit `maxComputeInvocationsPerWorkgroup`, and each `workgroup_size` component the matching `maxComputeWorkgroupSizeX/Y/Z` ✅[^webgpu].

### 3.2 Encoding, submitting, dispatching

1. A command encoder builds a batch of "buffered" commands sent to the GPU later, while `GPUBuffer` methods are "unbuffered" and act when called; `device.queue.submit()` executes all the commands of the array it gets atomically and in order ✅[^chrome-compute].
2. `dispatchWorkgroups(x, y, z)` counts workgroups, not invocations (§4.1). On the device timeline it invalidates the compute pass encoder if any count is above `maxComputeWorkgroupsPerDimension`, or if the bind group, usage scope or immediate-data checks fail; `dispatchWorkgroupsIndirect()` instead reads the three counts from its buffer on the queue timeline, and if one is above `maxComputeWorkgroupsPerDimension` the dispatch returns without running ✅[^webgpu].
3. Invocations run in any order the device chooses, generally in parallel; no invocation or workgroup may be assumed to finish before another starts, and shaders that need to coordinate must use the synchronization built-in functions ✅[^webgpu].
4. `workgroupBarrier()` is a control barrier over memory and atomic operations in the `workgroup` address space, `storageBarrier()` the same over the `storage` address space, and every synchronization function may only be used in the compute stage and in uniform control flow ✅[^wgsl].

### 3.3 Uploads: how bytes reach the GPU

- New data may first cross the process boundary to the part of the user agent that talks to the GPU driver, may then need a copy into driver-allocated staging memory, and may finally be transferred to dedicated GPU memory ✅[^webgpu].
- `queue.writeBuffer()` copies the bytes of `data` during the call; the device timeline then requires the buffer to be unmapped, to have `COPY_DST` usage and a `bufferOffset` that is a multiple of 4 bytes, or it generates a validation error; the write itself happens on the queue timeline ✅[^webgpu].

### 3.4 Readback: how bytes come back

1. `mapAsync()` marks the buffer unavailable to the GPU, so its contents cannot change until `unmap()`; the map completes after the currently enqueued operations that use the buffer, and no later than all currently enqueued operations ✅[^webgpu].
2. `unmap()` rejects a pending map with `AbortError` and detaches every `ArrayBuffer` that `getMappedRange()` returned ✅[^webgpu], so copy or process the values before `unmap()` (for example with `getMappedRange().slice(0)`) ✅[^chrome-guide].

### 3.5 Timestamp queries

1. With `timestampWrites` on a pass descriptor, the beginning index is written before the pass's commands begin executing and the end index after they finish; `resolveQuerySet()` writes the values into a `GPUBuffer` as 64-bit unsigned integers in nanoseconds. Their precision must be reduced: the queue timestamp goes through "coarsen time" with `crossOriginIsolatedCapability` set to false, and cross-origin isolation never applies to the device or queue timelines ✅[^webgpu].
2. Chrome's WebGPU release notes for Chrome 121 (2024) say that timestamp queries are quantized to a resolution of 100 microseconds, and that the "WebGPU Developer Features" flag (`chrome://flags/#enable-webgpu-developer-features`) disables that quantization during development ✅[^chrome-121].

### 3.6 Errors: where they go

1. A generated error is appended to the innermost scope on the device's error scope stack whose filter matches its type; with no matching scope, the user agent may fire an `uncapturederror` event on the device and should then surface the error, for example as a console warning, unless `preventDefault()` was called. `popErrorScope()` resolves with `null` when the device is lost and rejects with `OperationError` when the stack is empty ✅[^webgpu]. Which captured error it returns is an open conflict (§6.4).
2. User agents should not put detailed compiler messages or shader text into the validation errors of shader module creation, because `getCompilationInfo()` gives those details; the location, order and content of its messages are implementation-defined, not necessarily ordered by line number ✅[^webgpu].

### 3.7 The debugging workflow in Chrome

1. If WebGPU runs slower than WebGL, open `chrome://gpu` and look for "WebGPU: Hardware accelerated"; "WebGPU: Software only, hardware acceleration unavailable" means the GPU drivers may need an update ✅[^chrome-trouble].
2. The WebGPU Inspector extension has three tools: **Inspect** (a live view of every GPU object, frame-time plots with CPU submit and GPU time, CPU- or GPU-bound detection, live shader editing), **Capture** (one frame's GPU commands with buffer data and state, including the storage and uniform buffers of dispatch calls, and interactive shader debugging) and **Record** (all commands and data of a set of frames in a self-contained HTML or binary file for playback or bug reports) ✅[^inspector].

## 4. Worked examples

### 4.1 Dispatch arithmetic

An entry point with `@workgroup_size(4, 4)` dispatched with `dispatchWorkgroups(8, 8)` runs 1024 invocations: 4 × 4 × 8 × 8 ✅[^webgpu].

### 4.2 A 1000-element compute job with readback (MDN)

A code walkthrough: MDN shows the code, not the logged values.

MDN's demo writes 1000 `f32` values (`BUFFER_SIZE = NUM_ELEMENTS * 4` bytes) with `@workgroup_size(64)`, skips invocations past the end, stores `f32(global_id.x) * 1000. + f32(local_id.x)` in each element, gives the output buffer `STORAGE | COPY_SRC` and the staging buffer `MAP_READ | COPY_DST` usage, dispatches `Math.ceil(NUM_ELEMENTS / 64)` workgroups, and copies the mapped range with `slice()` before `unmap()` ✅[^mdn]:

```js
passEncoder.dispatchWorkgroups(Math.ceil(NUM_ELEMENTS / 64));
passEncoder.end();
commandEncoder.copyBufferToBuffer(output, 0, stagingBuffer, 0, BUFFER_SIZE);
device.queue.submit([commandEncoder.finish()]);
await stagingBuffer.mapAsync(GPUMapMode.READ, 0, BUFFER_SIZE);
const data = stagingBuffer.getMappedRange(0, BUFFER_SIZE).slice();
stagingBuffer.unmap();
console.log(new Float32Array(data));
```

### 4.3 Matrix multiplication (Chrome)

Inputs: a 2 × 4 and a 4 × 2 matrix, each a `Float32Array` whose first two values are its row and column counts, followed by the values 1 to 8; the result is copied into a `COPY_DST | MAP_READ` buffer, and the console shows `2, 2, 50, 60, 114, 140`, the size 2 × 2 followed by the four result values ✅[^chrome-compute].

### 4.4 A reusable run loop (Chrome's data-parallel guide)

A code walkthrough: the guide shows the code, not a sample result.

Per run, the guide writes only the input, wraps the encoding and `submit()` in a `'validation'` error scope, copies the output into a staging buffer, maps it and copies the values out before `unmap()`; to cover any element count it always dispatches in two dimensions, with `groupsX = Math.min(groups, device.limits.maxComputeWorkgroupsPerDimension)` ✅[^chrome-guide]:

```js
device.queue.writeBuffer(inputBuffer, 0, input);
device.pushErrorScope('validation');
const encoder = device.createCommandEncoder();
const pass = encoder.beginComputePass();
pass.setPipeline(pipeline);
pass.setBindGroup(0, bindGroup);
pass.dispatchWorkgroups(...workgroupCounts(input.length));
pass.end();
encoder.copyBufferToBuffer(outputBuffer, 0, stagingBuffer, 0, input.byteLength);
device.queue.submit([encoder.finish()]);
if (await device.popErrorScope()) throw new Error('GPU run failed validation');
await stagingBuffer.mapAsync(GPUMapMode.READ);
const result = new Float32Array(stagingBuffer.getMappedRange().slice(0));
stagingBuffer.unmap();
```

### 4.5 Timing one compute pass (Chrome 121)

A code walkthrough: the post shows the code, not a sample duration.

The example requests the `"timestamp-query"` feature, creates a 2-entry `"timestamp"` query set, writes index 0 at the beginning and index 1 at the end of the compute pass, resolves both into a `QUERY_RESOLVE | COPY_SRC` buffer, copies that into a `COPY_DST | MAP_READ` buffer, and logs `times[1] - times[0]` nanoseconds from a `BigInt64Array` ✅[^chrome-121].

## 5. Reference & invariants

### 5.1 Compute limits

The spec's limits table gives these values ✅[^webgpu]:

| Limit | Default | Compatibility-mode default | Meaning |
|---|---|---|---|
| `maxComputeWorkgroupStorageSize` | 16384 bytes | (one value listed) | bytes of workgroup storage per compute entry point |
| `maxComputeInvocationsPerWorkgroup` | 256 | 128 | maximum product of the `workgroup_size` dimensions |
| `maxComputeWorkgroupSizeX`, `maxComputeWorkgroupSizeY` | 256 | 128 | maximum `workgroup_size` x and y |
| `maxComputeWorkgroupSizeZ` | 64 | (one value listed) | maximum `workgroup_size` z |
| `maxComputeWorkgroupsPerDimension` | 65535 | (one value listed) | maximum of each `dispatchWorkgroups()` argument |
| `maxStorageBufferBindingSize` | 134217728 bytes (128 MiB) | (one value listed) | maximum size of a `"storage"` or `"read-only-storage"` binding |
| `minStorageBufferOffsetAlignment` | 256 bytes | (one value listed) | alignment of storage binding offsets and dynamic offsets |
| `maxBufferSize` | 268435456 bytes (256 MiB) | (one value listed) | maximum `size` in `createBuffer()` |

- A device validates against exactly the limits fixed when it was created, not the adapter's; since better limits may cost performance, applications should generally only request limits better than the defaults if they may actually need them ✅[^webgpu].
- Which column applies depends on the adapter's feature level: `featureLevel` defaults to `"core"`, which gives the default limits, while `"compatibility"` gives the compatibility-mode default limits and excludes the `"core-features-and-limits"` feature; so with the table's values, a workgroup of up to 256 invocations (64 in z) fits the `"core"` defaults, while on a `"compatibility"` device the x, y and per-workgroup defaults are 128 ✅[^webgpu].
- Chrome's guide suggests 64 for 1D data and 8 × 8 or 16 × 16 for 2D grids as starting points, then tuning by measurement, with 128 or 256 often good for memory-bound kernels and smaller workgroups possibly needed with `var<workgroup>` ✅[^chrome-guide].

### 5.2 Buffer rules

- `MAP_READ` may only be combined with `COPY_DST`, and `MAP_WRITE` only with `COPY_SRC`; `createBuffer()` with any other flag next to them generates a validation error and invalidates the buffer ✅[^webgpu].
- `mapAsync()` on a buffer whose `mapState` is not `"unmapped"` returns a promise rejected with `OperationError` and also generates a validation error. For both `mapAsync()` and `getMappedRange()`, `offset` must be a multiple of 8 and the range size a multiple of 4; `mapAsync()` also needs exactly one of `READ` or `WRITE`, matching the buffer's `MAP_READ` or `MAP_WRITE` usage ✅[^webgpu].
- `writeBuffer()` throws `OperationError` if the size is negative, runs past the end of `data`, or is not a multiple of 4 bytes; `dataOffset` and `size` count elements for a `TypedArray` and bytes otherwise ✅[^webgpu].
- Indirect dispatch parameters are three tightly packed `u32` values (12 bytes) in `dispatchWorkgroups()` argument order; the buffer needs `INDIRECT` usage and `indirectOffset` must be a multiple of 4 ✅[^webgpu].

### 5.3 Timestamp query rules

- `createQuerySet()` with type `"timestamp"` throws `TypeError` unless the `"timestamp-query"` feature is enabled, and a `count` above 4096 is a validation error; `resolveQuerySet()` requires a destination with `QUERY_RESOLVE` usage, a `destinationOffset` that is a multiple of 256, and 8 bytes per query. Timestamp values are implementation-defined, and applications must handle arbitrary results; the device may reset its counter, giving negative deltas, which should be rare and can be discarded ✅[^webgpu].

### 5.4 Debug group and bundle rules

- `popDebugGroup()` on an empty debug group stack invalidates the encoder; ending a compute pass whose debug group stack is not empty invalidates its parent command encoder ✅[^webgpu].
- A bundle is a partial, limited pass encoded once and executed many times in later passes, which can reduce the overhead of encoding and submitting commands that repeat unchanged; the spec defines only `GPURenderBundle`, so there is no compute bundle. A render bundle does not inherit the pass's pipeline, bind groups, immediate data or vertex and index buffers, and after `executeBundles()` that state is cleared, not restored, even when zero bundles run ✅[^webgpu].

### 5.5 Chrome and tool prerequisites

- WebGPU needs Chrome 113 or later on ChromeOS, macOS and Windows, Chrome 121 or later on Android, and a secure context; where it is not supported yet, `chrome://flags/#enable-unsafe-webgpu` enables it (Linux also needs `chrome://flags/#enable-vulkan`), and the same flag disables the WebGPU adapter blocklist ✅[^chrome-trouble].
- WebGPU Inspector: if Capture records nothing, the page may lack focus; when automatic injection fails (for example workers inside iframes), its script can be added before any code that uses WebGPU. For a page that loads the script this way, the README gives two ways to view what it records: through the DevTools panel, which must then be open when the page loads (refreshing if needed) to receive all WebGPU data from the start, or through the Local Capture API, which drives capture from the page with no panel ✅[^inspector].

### 5.6 Practices from Chrome's data-parallel guide

- Create the buffers and the bind group once and reuse them for every run; when the element count changes, destroy the old buffers and create new buffers and a new bind group. Run one computation at a time per staging buffer, because `mapAsync()` fails while the buffer is mapped or being mapped, and rotate between two or more staging buffers for continuous readback; skip readback when the CPU does not need the values ✅[^chrome-guide].
- Wrap each run's `finish()` and `submit()` in a `'validation'` error scope, because invalid encoder commands are reported when the encoder finishes; error scopes pop in reverse order of pushing ✅[^chrome-guide].

## 6. Trade-offs, pitfalls & misconceptions

Symptom to entry, as a lookup into the entries below:

| Symptom | Likely cause | Entry |
|---|---|---|
| Readback returns the old or zeroed values, nothing threw | an invalid pipeline or command, errors not captured | §6.1 |
| Pipeline invalid although the adapter supports its workgroup size | workgroup size above the device's limits | §6.2 |
| `createBuffer()` with `STORAGE \| MAP_READ` gives an invalid buffer | `MAP_READ` combines only with `COPY_DST` | §6.3 |
| Dispatch cost looks huge in a micro-benchmark | synchronization counted in a single-op timing | §6.5 |
| Faster kernels do not speed up the job | per-dispatch overhead dominates | §6.6 |
| Poor performance in a frame loop | pipelines created every frame | §6.7 |
| GPU time far above the frame time, or negative | per-pass timestamps summed, overlapping passes | §6.8 |

### 6.1 Misconception: "nothing threw, so the compute result is valid"

**False.** `createBuffer()`, `createBindGroup()`, encoder commands such as `dispatchWorkgroups()`, and `submit()` report validation and out-of-memory errors to error scopes or the `uncapturederror` event and return objects that are silently invalid, and an invalid submit is dropped ✅[^chrome-guide]. **Harm:** in vgpu 0.4.0 (a WebGPU library for Node), a compute pipeline that failed validation at creation was not reported to JavaScript, so a program that checked return values and awaited completion processed stale data and reported success; the reporter called silently returning stale data the worst available outcome. Dawn's messages, printed only to stdout, named each failed object by its label: after the pipeline `"compute.pipeline"` failed, `SetPipeline` on `"compute.pass"` and the command buffer from `"compute.encoder"` were reported invalid "due to a previous error" ✅[^vgpu]. **Instead:** create pipelines with `createComputePipelineAsync()`, which rejects on failure (§3.1), wrap runs in error scopes (§5.6), and label objects so messages name them.

### 6.2 Misconception: "a workgroup size the adapter supports is valid on the device"

**False.** A device validates against the limits it was created with, not the adapter's (§5.1). **Harm:** in the vgpu report, `@workgroup_size(256)` ran on a device created with a `maxComputeWorkgroupSizeX` of 128 although the adapter supported 1024, and Dawn said the entry point exceeded the maximum allowed (128, 128, 64) and that the higher limit can be set in `requiredLimits` when calling `requestDevice()`; the report gives two workarounds: a workgroup size of 128 or lower, or requesting `maxComputeWorkgroupSizeX` and `maxComputeInvocationsPerWorkgroup` of 256 as required limits ✅[^vgpu]. The spec's defaults are 256, 256 and 64, with 128 as its compatibility-mode default for x and y (§5.1). Chrome's guide (Rank 4) says that workgroup sizes up to 256 invocations in total, and up to 64 in z, work on every device without checks because they are within the default limits ✅[^chrome-guide]; the spec (Rank 1) governs: that holds for the default `"core"` feature level, not for a device with the compatibility-mode defaults (§5.1). **Instead:** use one of those two workarounds.

### 6.3 Misconception: "a storage buffer can be mapped for reading"

**False.** A buffer with `MAP_READ` usage can have no other usage except `COPY_DST`, so a storage buffer cannot be mapped for JavaScript to read; results go through a separate staging buffer ✅[^chrome-guide]. **Harm:** `createBuffer()` with `STORAGE | MAP_READ` generates a validation error and an invalid buffer (§5.2). **Instead:** copy into a `MAP_READ | COPY_DST` buffer (§4.2).

### 6.4 Error scopes: which error comes back ⚖️ open conflict

- The spec: `popErrorScope()` resolves to any one of the errors the scope observed, or `null`, and when one error caused another, the caused one should not be the one selected ✅[^webgpu]. Rank 1.
- The WebGPU Explainer: `popErrorScope()` resolves to the first error the scope captured, each scope stores only one error and silently ignores the others, and its text names only the `'validation'` and `'out-of-memory'` scopes ✅[^explainer]. Rank 1 (the GPU for the Web group's own explainer). The missing `"internal"` filter is an omission there, not a contradiction of the spec's three filters (§2.4).
- MDN (Rank 3) also says the first error captured ✅[^mdn], but a Rank 3 source does not settle a tie between two Rank 1 sources. Code should not depend on which of several errors it gets.

### 6.5 Misconception: "timing one dispatch measures what a dispatch costs"

**False.** Single-operation measurements include GPU–CPU synchronization; sequential dispatches with one sync at the end isolate the real per-dispatch cost ✅[^arxiv]. **Harm:** single-op timings overestimated dispatch cost 10 to 60 times; on Dawn, a single op of about 497 µs held about 24 µs of dispatch and about 450 µs of synchronization ✅[^arxiv]. **Instead:** time many sequential dispatches with one sync, or time GPU passes with timestamp queries (§3.5).

### 6.6 Misconception: "a faster kernel makes the whole job proportionally faster"

**False** when dispatches are many and small. In LLM (large language model) inference, an 84× faster softmax (45 ms to 0.54 ms) did not speed up the whole run in proportion, because per-operation overhead, not kernel time, dominated; command batching, buffer pooling and bind group caching gave negligible benefit there because autoregressive generation forces a sync per token, and reading the argmax back cost about 11 ms per token, about 22% of per-token time ✅[^arxiv]. **Harm:** without kernel fusion the WebGPU backend ran at CPU speed, its compute advantage negated by per-dispatch overhead. **Instead:** cut dispatches: fusing kernels from 876 to 564 dispatches raised throughput 53% on Vulkan ✅[^arxiv].

### 6.7 Misconception: "creating pipelines every frame is acceptable"

**False.** A Firefox WebGPU bug says the official Marching Cubes sample should not call `create*Pipeline` on every frame: caching DXC compilations only avoids horrible performance, and samples of good WebGPU usage should not behave this way ✅[^bugzilla]. **Instead:** create pipelines once, ahead of use, preferably with the async methods (§3.1). This does not conflict with §6.6: the paper measured bind group caching in a sync-bound workload; the bug is about pipeline creation.

### 6.8 Misconception: "frame GPU time is the sum of per-pass timestamp durations"

**False** on tile-based or heavily pipelined GPUs. Apple GPUs sample timestamps only at stage boundaries and run pass N+1's vertex work while pass N's fragment work runs, so consecutive passes' timestamp intervals overlap and summing them double-counts. **Harm:** in PlayCanvas, enabling bloom moved the GPU-time reading from 5 ms to 22 ms while the app stayed at 100 fps; a raw WebGPU repro on an M4 Max with Chrome 149 gave about 15 ms by summing against about 2.3 ms as a span, with overlapping passes in 120 of 120 frames ✅[^playcanvas]. WebGPU has no whole-frame timer like WebGL's `TIME_ELAPSED_EXT`, because `GPUCommandEncoder.writeTimestamp()` was removed from the spec ✅[^playcanvas]. **Instead:** report the span from the earliest begin to the latest end and clamp per-pass durations at zero; the span includes GPU idle gaps between passes, so it can read slightly high on a CPU-bound frame ✅[^playcanvas].

### 6.9 Is timestamp rounding what makes GPU-time readings wrong? ⚖️ open conflict

- Early in the PlayCanvas thread, a contributor said the measured pass times are rounded because browsers try to avoid fingerprinting issues ✅[^playcanvas]. Rank 6.
- Months later the same contributor, after a standalone repro, reported raw, unquantized nanosecond timestamps on Chrome 149 and called the 100 µs quantization real but not what inflated the numbers ✅[^playcanvas]. Rank 6.
- No Rank 1 source addresses the cause. Chrome's release notes (Rank 1) do say that Chrome quantizes to 100 µs unless the developer-features flag is on (§3.5), but the documentation cited is the Chrome 121 post (2024); the unquantized Chrome 149 reading is one machine's observation, and no saved source documents later Chrome versions.

### 6.10 Upload paths: what the practitioners measured

- Toji's buffer-upload guide (2023) recommends starting with `writeBuffer()` to update buffers and `mappedAtCreation` for buffers set only once, and getting fancier only when writing to buffers is seen to be a bottleneck; from WebAssembly, `writeBuffer()` is the preferred path, because a mapped buffer would need an extra copy from the WASM heap ✅[^toji].
- WebGPU Fundamentals replaced 8000 per-object `writeBuffer()` calls with one large uniform buffer at 256-byte-aligned offsets and a single write, which cut JavaScript time by 40% on the author's machine ✅[^wgfund].

### 6.11 Does `writeBuffer()` cost an extra copy? ⚖️ open conflict

- Toji's guide: `writeBuffer()` has no explicit downsides, though a custom buffer manager may do better in some situations ✅[^toji]. Rank 6.
- WebGPU Fundamentals: `writeBuffer()` copies the typed array to the GPU process, which copies it again into the GPU buffer, and mapping a buffer, writing into it, unmapping it and issuing `copyBufferToBuffer` saves one copy ✅[^wgfund]. Rank 3.

### 6.12 How much does `mappedAtCreation` gain? ⚖️ open conflict

- Toji's guide: for buffers set once, `mappedAtCreation` is one of the best ways to set the data ✅[^toji]. Rank 6.
- WebGPU Fundamentals: it is a very minor optimization, slightly faster and without the need for `COPY_DST`, assuming the data is not changed later through `writeBuffer` or a copy ✅[^wgfund]. Rank 3.

### 6.13 Spec edge cases

- **Over-limit dispatch, direct or indirect.** A direct `dispatchWorkgroups()` over `maxComputeWorkgroupsPerDimension` invalidates the pass encoder, while an indirect one is skipped on the queue timeline without an error (§3.2). The same split holds when `global_invocation_index` would overflow `u32`: the direct dispatch invalidates the pass encoder and the indirect one does not execute ✅[^wgsl].
- **The compute algorithm's z loop ⚖️ open conflict.** The WebGPU spec's compute algorithm, as published, bounds the local z loop by `workgroupSize.y` ✅[^webgpu] (Rank 1), while WGSL bounds the workgroup grid's k coordinate by `workgroup_size_z` ✅[^wgsl] (Rank 1). It looks like an editorial slip, since the built-in values in both specs use the z size, but no source says so.
- **MDN files `GPUQuerySet` under queries on rendering passes** (Rank 3). The spec (Rank 1) governs: compute pass descriptors take `timestampWrites` too (§3.5).

## References

- [WebGPU, W3C Candidate Recommendation Draft](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: timelines, compute pipeline and pass algorithms, limits, buffer mapping, writeBuffer, async pipeline creation, bundles, timestamp queries, debug markers, error scopes, compilation info. [^webgpu]
- [WebGPU Shading Language, W3C Candidate Recommendation Draft](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: `@compute`, `@workgroup_size`, workgroups and grids, compute built-ins, workgroup address space, synchronization built-ins. [^wgsl]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, 2026. Rank 1. Backs: §6.4, error scopes as the explainer describes them. [^explainer]
- [WebGPU: Troubleshooting tips and fixes](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips) — Chrome for Developers, 2025. Rank 1. Backs: `chrome://gpu`, Chrome versions and flags. [^chrome-trouble]
- [What's New in WebGPU (Chrome 121)](https://developer.chrome.com/blog/new-in-webgpu-121?hl=en) — Chrome for Developers, 2024. Rank 1. Backs: the timestamp query example, Chrome's 100 µs quantization and its flag. [^chrome-121]
- [webgpu_inspector: Inspection debugger for WebGPU](https://github.com/brendan-duncan/webgpu_inspector) — WebGPU Inspector project, 2026. Rank 1. Backs: the WebGPU Inspector's tools and usage. [^inspector]
- [Characterizing WebGPU Dispatch Overhead for LLM Inference Across Four GPU Vendors, Three Backends, and Three Browsers](https://arxiv.org/html/2604.02344v1) — arXiv preprint, 2026. Rank 2. Backs: §6.5 and §6.6, dispatch overhead, fusion, readback cost. [^arxiv]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, 2026. Rank 3. Backs: the 1000-element compute example, MDN's description of `popErrorScope()`. [^mdn]
- [WebGPU Speed and Optimization](https://webgpufundamentals.org/webgpu/lessons/webgpu-optimization.html) — WebGPU Fundamentals, n.d. Rank 3. Backs: §6.10 to §6.12, batched writes and mapped buffers. [^wgfund]
- [Get started with GPU Compute on the web](https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute?hl=en) — Chrome for Developers, 2025. Rank 4. Backs: buffered and unbuffered commands, submit order, the matrix multiplication example. [^chrome-compute]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: when to use the GPU, workgroup size guidance, buffer and bind group reuse, staging rotation, error handling. [^chrome-guide]
- [WebGPU Buffer Uploads](https://toji.dev/webgpu-best-practices/buffer-uploads) — Toji.dev, 2023. Rank 6. Backs: §6.10 to §6.12, upload paths. [^toji]
- [compute(): pipeline-creation validation failure is never surfaced to JS (vgpu issue 416)](https://github.com/vercel-labs/vgpu/issues/416) — GitHub issue, 2026. Rank 6. Backs: §6.1 and §6.2. [^vgpu]
- [Performance metrics in WebGPU are totally incorrect (PlayCanvas issue 8350)](https://github.com/playcanvas/engine/issues/8350) — GitHub issue, 2026. Rank 6. Backs: §6.8 and §6.9. [^playcanvas]
- [Bug 1969093: Marching Cubes WebGPU sample shouldn't regenerate the pipeline on every frame](https://bugzilla.mozilla.org/show_bug.cgi?id=1969093) — Mozilla Bugzilla, n.d. Rank 6. Backs: §6.7. [^bugzilla]

## Related

- [WebGPU topic index](../index.md): other WebGPU docs (device model, resources, WGSL language, support) are listed there.
- [Accelerator data and cost](../../performance/accelerator-data-and-cost.md): separate input, transfer, compute and output when timing GPU work.
- [Benchmarking methodology](../../performance/measurement/benchmarking-methodology.md): warm-up, repeats, distributions, noise control.
- [Profiling and flame graphs](../../performance/measurement/profiling-and-flame-graphs.md): CPU profiling method.
- [Deno web platform APIs](../../deno/fundamentals/web-platform-apis.md) and [Deno releases, stability and support](../../deno/releases-stability-and-support.md): `navigator.gpu` in Deno and the `--unstable-webgpu` flag.
