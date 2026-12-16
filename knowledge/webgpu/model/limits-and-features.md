---
schema: knowledge-doc/v1
type: reference
topic: webgpu/model
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Chrome's data-parallel computation guide, last updated 2026-11-24", "lab observation: npm webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, limits, features, requiredlimits, requiredfeatures, requestdevice, gpusupportedlimits, gpufeaturename, compatibility-mode, fingerprinting]
derived-from: [webgpu/model/model-and-validation-deep-dive.md]
ranked-sources: true
---

# WebGPU limits and features

## Summary
**TL;DR:** A WebGPU device has two kinds of capability: features (optional functionality, off unless requested) and limits (numeric caps, at their default unless a better value is requested) ✅[^spec]. A device starts from the defaults, adds only what `requestDevice()` asked for, and every call is validated against the device's capabilities, never the adapter's ✅[^spec]. So code that stays within the defaults behaves the same on every device, and code that needs more must ask for it by name.
**Use this when:** looking up a limit's default value or class; writing `requiredFeatures` or `requiredLimits`; `requestDevice()` rejects with a `TypeError` or an `OperationError`; a call fails validation on a limit that the adapter reports as higher.
**Not this doc:** the adapter and device objects themselves → `webgpu/model/adapter-device-and-queue.md`; how validation errors are reported → `webgpu/model/validation-timelines-and-errors.md`; what each feature enables in shaders, textures or pipelines → `webgpu/wgsl/` and `webgpu/resources-and-pipelines/`.

## Scope
This catalog covers the capability model of the WebGPU specification's Candidate Recommendation Draft of 16 November 2026: the two limit classes, every limit with its default, the feature names and their dependencies, the two feature levels, the rules `requestDevice()` applies to `requiredFeatures` and `requiredLimits`, and how a device's capabilities are computed. It does not describe what each feature does.

Three terms, each with a picture and an example:

- **Capability.** WebGPU functionality that differs between implementations, typically because of hardware or system software; it is either a feature or a limit ✅[^spec]. Picture a rental contract: the extras you ticked and the numbers printed on it.
- **Feature.** A set of optional functionality that not every implementation supports ✅[^spec]: a ticked extra. Example: `"shader-f16"`.
- **Limit.** A numeric limit on the use of WebGPU on a device ✅[^spec]: a printed number, like a baggage allowance. Example: `maxBindGroups`, default 4.

"Better" has a defined meaning: a better limit value always relaxes validation, so strictly more programs are valid ✅[^spec].

## Catalog

### Limit classes
Source for every row: ✅[^spec]

| Class | What the limit enforces | Better is | Values a request may set | A request on the other side of the default |
|---|---|---|---|---|
| maximum | A maximum on a value passed into the API | Higher | Values ≥ the default | A lower value is clamped to the default |
| alignment | A minimum alignment: the value passed must be a multiple of the limit | Lower | Powers of 2 that are ≤ the default; a value that is not a power of 2 is invalid | A higher power of 2 is clamped to the default |

### Limits
Source for every row: ✅[^spec]. Every limit is of type `GPUSize32` except the three marked 64-bit (`GPUSize64`). A dash in the last column means the spec gives no separate compatibility-mode value for that limit. MiB is the mebibyte, 2^20 = 1,048,576 bytes.

| Limit | Class | Default | Compatibility mode default | What it bounds |
|---|---|---|---|---|
| `maxTextureDimension1D` | maximum | 8192 | 4096 | Width of a `"1d"` texture |
| `maxTextureDimension2D` | maximum | 8192 | 4096 | Width and height of a `"2d"` texture |
| `maxTextureDimension3D` | maximum | 2048 | — | Width, height and depth of a `"3d"` texture |
| `maxTextureArrayLayers` | maximum | 256 | — | Array layers of a `"2d"` texture |
| `maxBindGroups` | maximum | 4 | — | Bind group layouts in one pipeline layout |
| `maxBindGroupsPlusVertexBuffers` | maximum | 24 | — | Bind group and vertex buffer slots used at once, counting empty slots below the highest index |
| `maxImmediateSize` | maximum | 64 | — | Bytes of immediate data used in a pipeline |
| `maxBindingsPerBindGroup` | maximum | 1000 | — | Binding indices available in one bind group layout |
| `maxDynamicUniformBuffersPerPipelineLayout` | maximum | 8 | — | Uniform buffers with dynamic offsets across a pipeline layout |
| `maxDynamicStorageBuffersPerPipelineLayout` | maximum | 4 | — | Storage buffers with dynamic offsets across a pipeline layout |
| `maxSampledTexturesPerShaderStage` | maximum | 16 | — | Sampled textures per shader stage, across a pipeline layout |
| `maxSamplersPerShaderStage` | maximum | 16 | — | Samplers per shader stage, across a pipeline layout |
| `maxStorageBuffersPerShaderStage` | maximum | 8 | — | Storage buffers per shader stage, across a pipeline layout |
| `maxStorageBuffersInVertexStage` | maximum | 8 | 0 | Storage buffers in the vertex stage |
| `maxStorageBuffersInFragmentStage` | maximum | 8 | 4 | Storage buffers in the fragment stage |
| `maxStorageTexturesPerShaderStage` | maximum | 4 | — | Storage textures per shader stage, across a pipeline layout |
| `maxStorageTexturesInVertexStage` | maximum | 4 | 0 | Storage textures in the vertex stage |
| `maxStorageTexturesInFragmentStage` | maximum | 4 | — | Storage textures in the fragment stage |
| `maxUniformBuffersPerShaderStage` | maximum | 12 | — | Uniform buffers per shader stage, across a pipeline layout |
| `maxUniformBufferBindingSize` (64-bit) | maximum | 65536 bytes | 16384 bytes | Size of one uniform buffer binding |
| `maxStorageBufferBindingSize` (64-bit) | maximum | 134217728 bytes (128 MiB) | — | Size of one storage buffer binding |
| `minUniformBufferOffsetAlignment` | alignment | 256 bytes | — | Alignment of a uniform buffer binding's offset and of dynamic offsets in `setBindGroup()` |
| `minStorageBufferOffsetAlignment` | alignment | 256 bytes | — | Alignment of a storage buffer binding's offset and of dynamic offsets in `setBindGroup()` |
| `maxVertexBuffers` | maximum | 8 | — | Vertex buffers of a render pipeline |
| `maxBufferSize` (64-bit) | maximum | 268435456 bytes (256 MiB) | — | `size` of a buffer |
| `maxVertexAttributes` | maximum | 16 | — | Vertex attributes in total across the buffers of a render pipeline |
| `maxVertexBufferArrayStride` | maximum | 2048 bytes | — | `arrayStride` of a vertex buffer layout |
| `maxInterStageShaderVariables` | maximum | 16 | 15 | Input or output variables passed between shader stages |
| `maxColorAttachments` | maximum | 8 | 4 | Color attachments of a render pipeline or render pass |
| `maxColorAttachmentBytesPerSample` | maximum | 32 | — | Bytes needed for one sample across all color attachments |
| `maxComputeWorkgroupStorageSize` | maximum | 16384 bytes | — | Bytes of workgroup storage of a compute entry point |
| `maxComputeInvocationsPerWorkgroup` | maximum | 256 | 128 | Product of the `workgroup_size` dimensions |
| `maxComputeWorkgroupSizeX` | maximum | 256 | 128 | `workgroup_size` X dimension |
| `maxComputeWorkgroupSizeY` | maximum | 256 | 128 | `workgroup_size` Y dimension |
| `maxComputeWorkgroupSizeZ` | maximum | 64 | — | `workgroup_size` Z dimension |
| `maxComputeWorkgroupsPerDimension` | maximum | 65535 | — | Each argument of `dispatchWorkgroups()` |

### Feature names
Source: ✅[^spec]. Every name of the `GPUFeatureName` enumeration.

| Group | Names |
|---|---|
| Baseline | `"core-features-and-limits"` |
| Depth and stencil | `"depth-clip-control"`, `"depth32float-stencil8"` |
| Compressed textures | `"texture-compression-bc"`, `"texture-compression-bc-sliced-3d"`, `"texture-compression-etc2"`, `"texture-compression-astc"`, `"texture-compression-astc-sliced-3d"`, `"texture-compression-unaligned"` |
| Texture formats and their use | `"rg11b10ufloat-renderable"`, `"bgra8unorm-storage"`, `"float32-filterable"`, `"float32-blendable"`, `"texture-formats-tier1"`, `"texture-formats-tier2"`, `"texture-component-swizzle"` |
| Queries and drawing | `"timestamp-query"`, `"indirect-first-instance"`, `"clip-distances"`, `"dual-source-blending"`, `"primitive-index"` |
| Shader language | `"shader-f16"`, `"subgroups"`, `"subgroup-size-control"`, `"atomic-vec2u-min-max"` |

The grouping is this doc's; the spec gives one flat list.

### Feature dependencies
Source for every row: ✅[^spec]. An adapter that has the feature on the left is guaranteed to have the one on the right, and a device created with the left one also enables the right one implicitly.

| This feature | Requires |
|---|---|
| `"texture-formats-tier2"` | `"texture-formats-tier1"` |
| `"texture-formats-tier1"` | `"rg11b10ufloat-renderable"` |
| `"texture-compression-bc-sliced-3d"` | `"texture-compression-bc"` |
| `"texture-compression-astc-sliced-3d"` | `"texture-compression-astc"` |
| `"subgroup-size-control"` | `"subgroups"` |

### Feature levels (`requestAdapter({ featureLevel })`)
Source for every row: ✅[^spec]

| `featureLevel` | Capabilities of the level | If unsupported |
|---|---|---|
| `"core"` (the default) | The default limits, and the feature `"core-features-and-limits"` | `requestAdapter()` returns `null` when the implementation or system lacks a capability of the requested level |
| `"compatibility"` | The compatibility mode default limits, and no features (`"core-features-and-limits"` is excluded) | When the implementation cannot enforce the stricter compatibility-mode validation rules, the request is treated as a request for `"core"` |

### Adapter guarantees
Source for every row: ✅[^spec]. Among the guarantees for any adapter that `requestAdapter()` returns:

| Guarantee |
|---|
| `"texture-compression-bc"` is supported, or both `"texture-compression-etc2"` and `"texture-compression-astc"` are |
| Every feature that a supported feature requires, directly or indirectly, is supported too |
| Every limit is its default value or better |
| Every alignment-class limit is a power of 2 |
| `maxBindGroups` ≤ `maxBindGroupsPlusVertexBuffers` |

### How a device's capabilities are computed
Source for every row: ✅[^spec]

| Order | Step |
|---|---|
| 1 | Features start as the values in `requiredFeatures` |
| 2 | The default features of the adapter's feature level are added |
| 3 | Every feature that those require, directly or indirectly, is added |
| 4 | Limits start as the default limits of the adapter's feature level |
| 5 | For each `requiredLimits` entry whose value is not `undefined` and is better than the current value, the value replaces it |
| 6 | `maxStorageBuffersPerShaderStage` becomes the largest of itself and its vertex-stage and fragment-stage variants; the same is done for `maxStorageTexturesPerShaderStage` |
| 7 | If the features contain `"core-features-and-limits"`, the vertex-stage and fragment-stage variants are set to the per-stage value |

### `requestDevice()` rules for `requiredFeatures` and `requiredLimits`
Source for every row: ✅[^spec]. The checks run in this order.

| Condition | Result |
|---|---|
| `requiredFeatures` is not a subset of the adapter's features | The promise rejects with a `TypeError`, the same error as for a feature name the browser does not know at all |
| The adapter's state is "consumed" | The promise rejects with an `OperationError` |
| A `requiredLimits` key with a value other than `undefined` is not the name of a limit | The promise rejects with an `OperationError` |
| A `requiredLimits` value is better than the adapter's value for that limit | The promise rejects with an `OperationError` |
| A value for an alignment-class limit is not a power of 2 less than 2^32 | The promise rejects with an `OperationError` |
| The adapter is "expired", or the user agent otherwise cannot fulfill the request | The promise resolves to a device that is already lost, with reason "unknown" |
| None of the above | The promise resolves to a new device, and the adapter becomes "consumed" |

### What a call does with a capability the device does not have
Source for every row: ✅[^spec]. Calls are validated against the device's features and limits, not the adapter's.

| Use | Result |
|---|---|
| An existing API surface used in a non-enabled way | Typically a validation error |
| A non-enabled method or enum value | Always throws a `TypeError` |
| A non-enabled dictionary member with a correctly typed, non-default value | Typically a validation error |
| A non-enabled WGSL (WebGPU Shading Language) `enable` directive | Always a `createShaderModule()` validation error |
| A value beyond one of the device's limits | Validated against the device's exact limits, "no better or worse" |

## Lookup notes
- **The adapter's numbers are a ceiling for requests, not what your device has.** An adapter's limits are the best values that can be used to create devices on it, and a device cannot use a better limit than it was created with, even if the underlying adapter supports it ✅[^spec]. Read `device.limits` after creation.
- **Ask only for what you use.** The spec says applications should generally request only features they may actually require, and limits better than the defaults only if they may actually require them, because either may have a performance impact, and to improve portability ✅[^spec]. Chrome's guide gives the practical effect: an app that requests only what it needs gets the same validation errors on every device, instead of depending on the limits of the development machine ✅[^chrome-gpgpu].
- **A guarded request.** The same guide requests `"shader-f16"` only when `adapter.features.has('shader-f16')` is true, and sets each raised limit to `Math.min(<what the app needs>, adapter.limits.<name>)`, because requesting an unsupported feature makes `requestDevice()` reject ✅[^chrome-gpgpu]. If an app truly wants everything the GPU allows, the guide says to request the adapter's maximums and then check the resulting `device.limits` before allocating, because the maximums differ between devices ✅[^chrome-gpgpu].
- **"Higher than the adapter's" is imprecise.** MDN Web Docs' `requestDevice()` page (Rank 3) says the promise rejects when limit values are "higher than the adapter's values" ✅[^mdn-requestdevice]. The spec (Rank 1) says "better than"; for the two alignment-class limits lower is better, so there a value lower than the adapter's is the one rejected.
- **Unknown keys.** A `requiredLimits` key that is not a limit name is rejected only when its value is not `undefined`; the spec adds that user agents should consider a developer-visible warning for an unrecognized key even then ✅[^spec]. MDN (Rank 3) says unknown limits can be requested without causing an error, which keeps a codebase working when a limit no longer exists ✅[^mdn-requestdevice]; per the spec that holds only while the value is `undefined`.
- **`features.has()` on an unknown name returns `false`.** The entries of `GPUSupportedFeatures` are plain strings so that asking for a feature name the browser does not recognize reports `false` instead of throwing a `TypeError` ✅[^spec].
- **`adapter.limits` is not the hardware.** Fingerprinting is recognizing one user across sites from details of their machine, such as its exact GPU limits. To limit it, a user agent must not reveal more than 32 distinguishable configurations or buckets, and is not obligated to expose the real hardware limits; one strategy the spec names is binning all target platforms into a few bins ✅[^spec]. In a gpuweb discussion of March 2024 (Rank 6) a maintainer calls limits lower than the hardware's "completely expected", for fingerprinting buckets and for implementation limits; a user in the same thread reports 64 uniform buffers per shader stage and 16 vertex buffers in Firefox against 12 and 8 in Chromium ✅[^discussion-4533]. Numbers read in one browser do not carry over to another.
- **The defaults are meant to be enough.** The spec says the default limits are deliberately high enough for most applications to work without requesting higher ones ✅[^spec]; Chrome's guide says the same of the 128 MiB `maxStorageBufferBindingSize` and the 256 MiB `maxBufferSize` ✅[^chrome-gpgpu].
- **One limit seen at work.** In a lab run (npm `webgpu` 0.6.2, which wraps Dawn, Chrome's WebGPU implementation library, on Direct3D 12, Node.js 24.22.1, 2026-12-16), `dispatchWorkgroups(65536)` on a device with the default `maxComputeWorkgroupsPerDimension` of 65535 produced a `GPUValidationError`: `Dispatch workgroup count X (65536) exceeds max compute workgroups per dimension (65535).` ✅[^lab]. The call did not throw; the error arrived through an error scope (see `webgpu/model/validation-timelines-and-errors.md`).

## Takeaways
- Request a feature only after `adapter.features.has(name)`, and a raised limit only as `Math.min(need, adapter.limits[name])`; otherwise `requestDevice()` rejects. [rule-candidate]
- Leave `requiredLimits` empty unless the app measurably needs more than a default; the defaults are the portable baseline. [rule-candidate]
- For alignment limits (`minUniformBufferOffsetAlignment`, `minStorageBufferOffsetAlignment`) "better" means lower: do not apply `Math.max` logic to them.
- Never size resources from `adapter.limits`; read `device.limits`.

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/model/model-and-validation-deep-dive.md` — the deep dive this doc was distilled from.
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probe P10 is the `dispatchWorkgroups(65536)` call. [^lab]
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, Candidate Recommendation Draft of 16 November 2026. Rank 1. Backs: Scope and every Catalog table (§3.6 Optional Capabilities, §3.6.1 Features, §3.6.2 Limits, §4.2.1, §4.2.2, §4.3 `requestDevice()`), and the Lookup notes on requesting, unknown keys, `GPUSupportedFeatures` and fingerprinting. [^spec]
- [GPUAdapter: requestDevice() method](https://developer.mozilla.org/en-US/docs/Web/API/GPUAdapter/requestDevice) — MDN Web Docs, 2026. Rank 3. Backs: Lookup notes, the "higher than" wording and unknown limits. [^mdn-requestdevice]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: Lookup notes, the guarded request and the defaults being enough. [^chrome-gpgpu]
- [GPUAdapter.limits seems unable to detect the true capabilities of the GPU (gpuweb discussion #4533)](https://github.com/gpuweb/gpuweb/discussions/4533) — gpuweb contributors, 2024. Rank 6. Backs: Lookup notes, limits below the hardware's and browser differences. [^discussion-4533]

## Related
- `webgpu/model/adapter-device-and-queue.md` — the adapter states behind the "consumed" and "expired" rows.
- `webgpu/model/validation-timelines-and-errors.md` — how a limit violation is reported.
- `webgpu/model/device-loss-and-recovery.md` — the already-lost device that an expired adapter returns.
- `webgpu/resources-and-pipelines/` — the buffers, textures, bind groups and pipelines these limits bound.
- `webgpu/wgsl/` — the shader features (`shader-f16`, `subgroups`) and `workgroup_size`.
- `webgpu/compute-and-performance/` — sizing compute work against the workgroup limits.
- `webgpu/support/` — which browsers expose which features.
- `webgpu/best-practices.md` — the topic's rules of thumb.
