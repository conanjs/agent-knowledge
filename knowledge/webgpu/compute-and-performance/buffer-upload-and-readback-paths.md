---
schema: knowledge-doc/v1
type: reference
topic: webgpu/compute-and-performance
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, gpubuffer, writebuffer, mappedatcreation, mapasync, staging-buffer, readback, upload, copybuffertobuffer]
derived-from: [webgpu/compute-and-performance/compute-performance-and-debugging-deep-dive.md]
ranked-sources: true
---

# WebGPU buffer upload and readback paths

## Summary
**TL;DR:** Bytes reach a WebGPU buffer by one of three paths (`queue.writeBuffer()`, `mappedAtCreation: true`, or a mapped staging buffer plus a copy) and come back to JavaScript by one path only: copy into a `MAP_READ | COPY_DST` buffer, then `mapAsync()`. Each call has its own multiples (4 and 8 bytes), its own required usage flags and its own way of failing, and only some failures throw.
**Use this when:** choosing how to upload data or read results back; a call rejects, throws or leaves an invalid buffer and the message mentions usage, "mapped", or a multiple of 4 or 8; weighing what each source says an upload path costs.
**Not this doc:** what a buffer, a usage flag and mapping are, explained step by step → `webgpu/resources-and-pipelines/buffers-textures-and-samplers.md`; how a compute shader produces the data → `webgpu/compute-and-performance/compute-shaders.md`; how to time a path → `webgpu/compute-and-performance/performance.md`.

## Scope
The calls that move bytes between JavaScript and a `GPUBuffer`, as the WebGPU Candidate Recommendation Draft of 16 November 2026, published by the World Wide Web Consortium (W3C), defines them: `GPUQueue.writeBuffer()`, `createBuffer()` with `mappedAtCreation`, `GPUBuffer.mapAsync()`, `getMappedRange()`, `unmap()`, and the copy that links a working buffer to a mappable one. Textures and `writeTexture()` are not covered.

Terms used in the tables:
- **GPU** and **CPU**: the graphics processing unit and the central processing unit.
- **Upload**: moving bytes from JavaScript to a buffer the GPU uses. **Readback**: the opposite direction, a practitioner word the specification does not define. GPU-to-CPU transfer is done with buffer mapping for reading ✅[^explainer].
- **Mapping**: making a buffer's block of memory accessible to JavaScript through an `ArrayBuffer`, which the specification calls its mapping ✅[^spec]. Think of borrowing a file from an archive: while it is on your desk the archive cannot use it.
- **Staging buffer**: a mappable buffer used only as a stop on the way, like a loading dock between the street and the warehouse. MDN (Mozilla Developer Network) Web Docs uses the name for the buffer that results are copied into and then mapped ✅[^mdn]; the specification itself speaks only of "driver-allocated staging memory" ✅[^spec]. Example: a buffer created with `MAP_READ | COPY_DST`.

## Catalog

### Paths
| Path | Direction | Usage the buffers need | What the call does |
|---|---|---|---|
| `device.queue.writeBuffer(buffer, bufferOffset, data, dataOffset, size)` | Upload | `COPY_DST` on `buffer` ✅[^spec] | Takes a copy of the bytes held by `data` during the call ✅[^spec]; the write into the buffer happens on the queue timeline, the GPU's own schedule ✅[^spec] |
| `createBuffer({ mappedAtCreation: true })`, fill, `unmap()` | Upload, once, at creation | Neither `MAP_READ` nor `MAP_WRITE` is required ✅[^spec] | Creates the buffer already mapped, so `getMappedRange()` can be called immediately; the specification says it can be used to set the buffer's initial data ✅[^spec] |
| Staging buffer mapped for writing, then `copyBufferToBuffer()` | Upload, repeated | `MAP_WRITE \| COPY_SRC` on the staging buffer, the usage of the explainer's `stagingBuffer` example, which notes that in practice such buffers are reused from frame to frame by re-mapping them ✅[^explainer] | Changes to the mapped `ArrayBuffer` are stored in the buffer after `unmap()` ✅[^spec] |
| `copyBufferToBuffer()` into a staging buffer, then `mapAsync(GPUMapMode.READ)` | Readback | `COPY_SRC` on the working buffer and `MAP_READ \| COPY_DST` on the staging buffer, as in MDN's compute demo ✅[^mdn] | Once mapped, `getMappedRange()` returns an `ArrayBuffer` containing the buffer's current values ✅[^spec] |

### Rules of each call
| Call | Rule | If the rule is broken |
|---|---|---|
| `createBuffer()` | A usage that contains `MAP_READ` must contain no other flag except `COPY_DST`; one that contains `MAP_WRITE` no other flag except `COPY_SRC` ✅[^spec] | A validation error is generated and the buffer is invalid; nothing is thrown ✅[^spec] |
| `createBuffer()` with `mappedAtCreation: true` | `size` must be a multiple of 4 ✅[^spec] | Throws a `RangeError` ✅[^spec] |
| `writeBuffer()` | The size written must not be negative, must not run past the end of `data`, and in bytes must be a multiple of 4 ✅[^spec] | Throws an `OperationError` ✅[^spec] |
| `writeBuffer()` | `dataOffset` and `size` are given in elements if `data` is a `TypedArray` and in bytes otherwise ✅[^spec] | — |
| `writeBuffer()` | The buffer's internal state must be `"available"`, its usage must include `COPY_DST`, `bufferOffset` in bytes must be a multiple of 4, and the write must fit in the buffer ✅[^spec] | A validation error is generated ✅[^spec] |
| `mapAsync(mode, offset, size)` | `mapState` must be `"unmapped"` ✅[^spec] | Returns a promise rejected with `OperationError`, and a validation error is generated ✅[^spec] |
| `mapAsync(mode, offset, size)` | `offset` is a multiple of 8, the range size a multiple of 4, the range fits in the buffer, `mode` contains exactly one of `READ` or `WRITE`, and the usage contains the matching `MAP_READ` or `MAP_WRITE` ✅[^spec] | The promise is rejected with `OperationError` and a validation error is generated ✅[^spec] |
| `mapAsync()` on a lost device | — | The promise is rejected with `AbortError`, the same error type as cancelling the map with `unmap()` ✅[^spec] |
| `getMappedRange(offset, size)` | The buffer is mapped, `offset` is a multiple of 8, the range size a multiple of 4, the range lies inside the mapped range and does not overlap a range already returned ✅[^spec] | Throws an `OperationError` ✅[^spec] |
| `unmap()` | — | A pending map is rejected with `AbortError`, and every `ArrayBuffer` that `getMappedRange()` returned is detached ✅[^spec] |
| The returned `ArrayBuffer` | It can only be detached by `unmap()` (directly, or through `GPUBuffer.destroy()` or `GPUDevice.destroy()`) and cannot be transferred ✅[^spec] | Any other operation that attempts it throws a `TypeError` ✅[^spec] |

### States and timing
| Item | Value |
|---|---|
| `GPUBuffer.mapState` | `"unmapped"`, `"pending"` (a mapping was requested and may succeed or fail validation) or `"mapped"` (`getMappedRange()` may be used) ✅[^spec] |
| Pending maps per buffer | Never more than one, because `mapAsync()` refuses immediately if a request is already in flight ✅[^spec] |
| Buffer internal state | `"available"` (usable in queue operations), `"unavailable"` (not usable in queue operations because it is mapped) or `"destroyed"` ✅[^spec] |
| Why mapping is asynchronous | So that the user agent (the browser) can ensure the GPU finished using the buffer before the application can access its content ✅[^spec] |
| When a map completes | After the completion of the currently enqueued operations that use the buffer, and no later than the completion of all currently enqueued operations ✅[^spec] |
| A mapped buffer and the GPU | It cannot be used by the GPU and must be unmapped before work using it can be submitted ✅[^spec] |
| `READ` mode | Changes to the returned `ArrayBuffer` are discarded after `unmap()` ✅[^spec] |
| `WRITE` mode | It can never return values produced by the GPU: the `ArrayBuffer` only ever holds zeros or data the page wrote during a previous mapping ✅[^spec] |
| After `submit()` | The commands have been sent but not necessarily executed; `mapAsync(GPUMapMode.READ)` returns a promise that resolves when the buffer is mapped ✅[^chrome-compute] |

### Costs and advice the sources state
| Source | Statement |
|---|---|
| WebGPU specification (Rank 1) | New data may first need to cross the process boundary to the part of the user agent that talks to the GPU driver, may then need a copy into driver-allocated staging memory, and may finally need to be transferred to dedicated GPU memory ✅[^spec] |
| WebGPU Explainer (Rank 1) | In browsers it is in general not possible to map a buffer directly inside the content process (the page's own process), so an extra "staging" allocation is needed in memory shared between the GPU process and the content process ✅[^explainer] |
| WebGPU Explainer (Rank 1) | While a buffer is owned by the CPU, submitting operations that use it produces a validation error, but recording command buffers that use it is valid and encouraged ✅[^explainer] |
| MDN (Rank 3) | `writeBuffer()` is a convenience method, and the browser works out the most efficient way to handle writing the data ✅[^mdn] |
| Chrome's data-parallel guide (Rank 4) | Copying data to the GPU and reading it back has a fixed cost that can exceed the time the calculation takes on the CPU; measure both paths with realistic data sizes, keep data on the GPU across iterations, and read back only the values needed ✅[^chrome-guide] |
| Chrome's data-parallel guide (Rank 4) | A storage buffer cannot be mapped for JavaScript to read, because a buffer with `MAP_READ` usage can have no other usage except `COPY_DST`; create a separate staging buffer to copy the results into ✅[^chrome-guide] |
| Chrome's data-parallel guide (Rank 4) | `unmap()` detaches the mapped range, so copy or process the values before calling it; the guide's code uses `getMappedRange().slice(0)` ✅[^chrome-guide] |
| Chrome's data-parallel guide (Rank 4) | Run one computation at a time per staging buffer, because `mapAsync()` fails while the buffer is already mapped or being mapped; for continuous readback, rotate between two or more staging buffers ✅[^chrome-guide] |
| Chrome's data-parallel guide (Rank 4) | Skip readback when the values are not needed on the CPU, and otherwise read back only what is needed, such as a summary computed on the GPU ✅[^chrome-guide] |

## Lookup notes
- **Which failures throw.** Only the checks marked "Throws" in the rules table raise a JavaScript exception. In one lab run (the package `webgpu` 0.6.2 from npm, the Node.js package registry; Dawn on Direct3D 12, Node.js 24.22.1), `writeBuffer` with 6 bytes threw `OperationError` synchronously and left nothing in the error scope ✅[^lab]. Where validation errors go instead is in `webgpu/model/`.
- **Submitting while mapped.** In the same lab run, submitting work that used a still-mapped buffer raised a `GPUValidationError` ("used in submit while mapped"), and after `unmap()` the `ArrayBuffer`'s `byteLength` became 0 ✅[^lab].
- **A resolved `mapAsync()` says little about other work.** Its resolution only indicates that this buffer has been mapped; it does not imply that promises from `onSubmittedWorkDone()` or from `mapAsync()` on other buffers have resolved ✅[^spec].
- **A resolved `mapAsync()` does not prove the data is fresh.** Most WebGPU calls do not throw; an invalid submit is dropped, and `mapAsync()` can still resolve with stale or zeroed data ✅[^chrome-guide]. Check for errors as `webgpu/compute-and-performance/debug-a-webgpu-page.md` describes.
- **The practitioners' default.** Toji's buffer-upload guide (toji.dev, 2023, Rank 6) recommends starting with `writeBuffer()` to update buffers and maybe `mappedAtCreation` for buffers that only need to be set once, and getting fancier only if writing to buffers is seen to be a bottleneck ✅[^toji]. From WebAssembly it calls `writeBuffer()` the preferred path, because a mapped buffer would need an additional copy from the WebAssembly heap ✅[^toji].
- **What `mappedAtCreation` costs, per the same guide.** It only works for newly created buffers, the user agent must zero out the buffer before it is mapped, and data that is already in an `ArrayBuffer` requires another CPU-side copy ✅[^toji].
- **A ring of staging buffers.** For buffers written every frame, the guide describes re-mapping each staging buffer right after its copy and reusing it once the mapping completes, which typically settles at 2 to 3 staging buffers; it calls this the most complicated approach, using more staging memory on an ongoing basis than the others ✅[^toji].
- **Many small writes.** A WebGPU Fundamentals lesson (webgpufundamentals.org, Rank 6) replaced 8000 `writeBuffer()` calls, one per object, with one large uniform buffer at offsets rounded up to 256 bytes and a single write; the author reports 40% less JavaScript time on their machine ✅[^wgfund].
- **Does `writeBuffer()` cost an extra copy? ⚖️ open conflict.** Toji's guide: there are no explicit downsides to `writeBuffer()`, though a custom buffer management system may do better in one situation or another ✅[^toji] (Rank 6). WebGPU Fundamentals: `writeBuffer()` copies the typed array's data to the GPU process, where it is copied again into the buffer, and writing into a mapped buffer followed by `copyBufferToBuffer` skips one of those copies ✅[^wgfund] (Rank 6). No Rank 1 source read for this doc measures either path; the specification only says which transitions the data may need.
- **How much does `mappedAtCreation` gain? ⚖️ open conflict.** Toji's guide: for buffers written once and never changed, it is one of the best ways to set the data ✅[^toji] (Rank 6). WebGPU Fundamentals: it is a very minor optimization, slightly faster and without the need for `COPY_DST`, assuming the data is not changed later through `writeBuffer` or a copy ✅[^wgfund] (Rank 6).
- **Readback inside a loop.** In a 2026 preprint on running language models through WebGPU, reading one result value (the argmax) back to the CPU for each generated token added about 11 ms per token, about 22% of per-token time ✅[^arxiv].
- **Timing these paths** follows the general method in [Accelerator data and cost](../../performance/accelerator-data-and-cost.md) and [Benchmarking methodology](../../performance/measurement/benchmarking-methodology.md).

## Takeaways
- Start with `queue.writeBuffer()` for data that changes and `mappedAtCreation: true` for data set once; move to mapped staging buffers only after measuring a bottleneck.
- A mappable buffer is a staging buffer and nothing else: `MAP_READ` with `COPY_DST`, `MAP_WRITE` with `COPY_SRC`. [rule-candidate]
- Keep sizes and offsets at multiples of 4 bytes for `writeBuffer()` and at an offset multiple of 8 and a size multiple of 4 for `mapAsync()` and `getMappedRange()`.
- Copy the values out of the mapped range before `unmap()`, and never call `mapAsync()` on a buffer that is mapped or pending. [rule-candidate]
- Read back as little and as rarely as the program allows; for continuous readback, rotate two or more staging buffers.

## Verification status
- Verified: 64 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probes P6 (`writeBuffer` with 6 bytes) and P7 (submit while mapped, `byteLength` after `unmap()`). Observations of one implementation on one machine. [^lab]
- `webgpu/compute-and-performance/compute-performance-and-debugging-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: Catalog, the rules, states and timing of every call; the data's path to GPU memory. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, 2026. Rank 1. Backs: the staging allocation in browsers, the `MAP_WRITE | COPY_SRC` staging example, recording while mapped. [^explainer]
- [Characterizing WebGPU Dispatch Overhead for LLM Inference Across Four GPU Vendors, Three Backends, and Three Browsers](https://arxiv.org/html/2604.02344v1) — arXiv preprint, 2026. Rank 2. Backs: Lookup notes, the cost of per-token readback. [^arxiv]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: the staging buffer of the compute demo, `writeBuffer()` as a convenience method. [^mdn]
- [Get started with GPU Compute on the web](https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute?hl=en) — Chrome for Developers, 2025. Rank 4. Backs: what is known right after `submit()`. [^chrome-compute]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: the fixed cost of the round trip, staging buffers for readback, copying before `unmap()`. [^chrome-guide]
- [WebGPU Buffer Uploads](https://toji.dev/webgpu-best-practices/buffer-uploads) — toji.dev, 2023. Rank 6. Backs: Lookup notes, the recommended default, `mappedAtCreation` costs, the staging ring, one side of both open conflicts. [^toji]
- [WebGPU Speed and Optimization](https://webgpufundamentals.org/webgpu/lessons/webgpu-optimization.html) — webgpufundamentals.org, living. Rank 6. Backs: Lookup notes, one large write, the other side of both open conflicts. [^wgfund]

## Related
- `webgpu/resources-and-pipelines/buffers-textures-and-samplers.md` — buffers, usage flags and mapping explained as a mechanism.
- `webgpu/compute-and-performance/compute-shaders.md` — the job that fills the buffer being read back.
- `webgpu/compute-and-performance/performance.md` — where upload and readback sit among the other costs.
- `webgpu/compute-and-performance/debug-a-webgpu-page.md` — finding the error behind stale data.
- `webgpu/model/` — timelines, validation errors and error scopes.
- `webgpu/wgsl/` — how a struct is laid out in the bytes that are uploaded.
- `webgpu/support/` — where the API is available.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `floating-point/` — the formats behind `Float32Array` data.
- `performance/` — separating transfer time from compute time when measuring.
