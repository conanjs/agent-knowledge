---
schema: knowledge-doc/v1
type: reference
topic: webgpu/resources-and-pipelines
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, defaults, usage-flags, validation, gpubufferusage, gputextureusage, sampler, primitive-state, depth-stencil, render-pass, canvas-configuration]
derived-from: [webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md]
ranked-sources: true
---

# WebGPU resource and pipeline defaults and validation rules

## Summary
**TL;DR:** A lookup of what WebGPU fills in when a descriptor member is left out, the numeric values of the usage flags, and the conditions each creation, mapping, write and copy call checks, with the specification's own "must". Members with no default are marked required.
**Use this when:** you need the exact default of a descriptor member, the value of a usage flag, or the multiple (4, 8, 256) a size or offset has to be; a validation message names a rule and you want its full condition.
**Not this doc:** why the rules exist and how the objects work together → the three concept docs of `webgpu/resources-and-pipelines/`; device limits such as `maxBindGroups` → `webgpu/model/`; types of the WebGPU Shading Language (WGSL) and their sizes → `webgpu/wgsl/`.

## Scope
Covers the descriptors and calls for buffers, buffer mapping, queue writes and copies, textures, texture views, samplers, bind group layouts and bind groups, render pipeline state, render pass descriptors and canvas configuration, as written in the WebGPU W3C Candidate Recommendation Draft of 16 November 2026. A descriptor is the plain object passed to a `create…` call, like a filled-in order form; for example `{ size: 16, usage: GPUBufferUsage.UNIFORM }` is a buffer descriptor. Not covered: texture format capability tables, the values of blend factors and compare functions, stencil face state, compute pass descriptors, query sets, and device limits. In the tables, "must" is the specification's requirement; a row taken from a note says "note".

## Catalog

### Buffer descriptor and usage flags
| Item | Default or value | Rule |
|---|---|---|
| `size` | required | Length of the allocation in bytes ✅[^spec] |
| `usage` | required | Must not be 0 ✅[^spec] |
| `mappedAtCreation` | `false` | If `true`, a `size` that is not a multiple of 4 throws a `RangeError`; the mapping is in `WRITE` mode over the range `[0, size]` ✅[^spec] |
| `GPUBufferUsage` values | `MAP_READ` 0x0001, `MAP_WRITE` 0x0002, `COPY_SRC` 0x0004, `COPY_DST` 0x0008, `INDEX` 0x0010, `VERTEX` 0x0020, `UNIFORM` 0x0040, `STORAGE` 0x0080, `INDIRECT` 0x0100, `QUERY_RESOLVE` 0x0200 | — ✅[^spec] |
| `MAP_READ` | — | A usage that contains it must contain no other flag except `COPY_DST` ✅[^spec] |
| `MAP_WRITE` | — | A usage that contains it must contain no other flag except `COPY_SRC` ✅[^spec] |

### Mapping calls
| Call | Parameter defaults | Conditions |
|---|---|---|
| `mapAsync(mode, offset, size)` | `offset` 0 | Buffer state `"available"`; `offset` a multiple of 8; range size a multiple of 4; `offset` + range size ≤ buffer size; `mode` exactly one of `READ` or `WRITE`; `READ` needs `MAP_READ` usage and `WRITE` needs `MAP_WRITE` ✅[^spec] |
| `mapAsync()` while `mapState` is not `"unmapped"` | — | Returns a promise rejected with `OperationError` ✅[^spec] |
| `getMappedRange(offset, size)` | `offset` 0 | Throws `OperationError` unless the buffer is mapped, `offset` is a multiple of 8, the range size is a multiple of 4, the range lies inside the mapped range and does not overlap a range already returned ✅[^spec] |
| `unmap()` | — | Rejects a pending map with `AbortError`; detaches every `ArrayBuffer` returned by `getMappedRange()` ✅[^spec] |
| `GPUMapMode.READ` | — | Changes to the returned `ArrayBuffer` are discarded after `unmap()` ✅[^spec] |
| `GPUMapMode.WRITE` | — | Changes to the returned `ArrayBuffer` are stored in the buffer after `unmap()` ✅[^spec] |

### Queue writes and copy commands
| Call or member | Unit or default | Conditions |
|---|---|---|
| `queue.writeBuffer`: `dataOffset`, `size` | Elements if `data` is a typed array, bytes otherwise | Size in bytes must be a multiple of 4 and `dataOffset` + size must fit in `data`, or `OperationError` is thrown ✅[^spec] |
| `queue.writeBuffer`: `buffer`, `bufferOffset` | Bytes | Buffer state `"available"`; usage includes `COPY_DST`; `bufferOffset` a multiple of 4; the write fits in the buffer; otherwise a validation error ✅[^spec] |
| `copyBufferToBuffer` | Bytes | Source has `COPY_SRC`, destination has `COPY_DST`; `size`, `sourceOffset` and `destinationOffset` are multiples of 4; both ranges fit; source and destination are not the same buffer ✅[^spec] |
| `queue.writeTexture` | — | No alignment requirement on `bytesPerRow` or `offset` (note) ✅[^spec] |
| Texel copy buffer layout: `offset` | 0 | — ✅[^spec] |
| Texel copy buffer layout: `bytesPerRow` | no default | Must be specified if the copy is more than one texel block high (a texel block is one cell of the texture, or one compressed group of cells); if specified, must be ≥ the bytes in the last row ✅[^spec] |
| Texel copy buffer layout: `rowsPerImage` | no default | Must be specified, with `bytesPerRow`, if the copy's `depthOrArrayLayers` is greater than 1 ✅[^spec] |
| `copyBufferToTexture`: buffer side | — | `bytesPerRow` must be a multiple of 256; the source buffer's usage contains `COPY_SRC` ✅[^spec] |
| `copyTextureToBuffer`: buffer side | — | `bytesPerRow` must be a multiple of 256, as for `copyBufferToTexture` ✅[^wgf-copying] |

### Texture descriptor and usage flags
| Item | Default or value | Rule |
|---|---|---|
| `size`, `format`, `usage` | required | `usage` must not be 0; `width`, `height` and `depthOrArrayLayers` must be greater than zero ✅[^spec] |
| `mipLevelCount` | 1 | Must be greater than zero and ≤ the maximum mip level count, which is 1 for `"1d"` and `floor(log2(m)) + 1` otherwise, with `m` the largest of width and height (and depth for `"3d"`) ✅[^spec] |
| `sampleCount` | 1 | Must be either 1 or 4 ✅[^spec] |
| `sampleCount` greater than 1 | — | `mipLevelCount` must be 1, `depthOrArrayLayers` must be 1, usage must not include `STORAGE_BINDING` and must include `RENDER_ATTACHMENT`, and the format must support multisampling ✅[^spec] |
| `dimension` | `"2d"` | `"1d"` textures cannot have mipmaps, be multisampled, use compressed or depth/stencil formats, or be used as a render target; `"3d"` textures cannot be multisampled ✅[^spec] |
| `viewFormats` | `[]` | Each entry must be the texture's format, or differ from it only by the `-srgb` suffix on a device with the `"core-features-and-limits"` feature ✅[^spec] |
| `GPUTextureUsage` values | `COPY_SRC` 0x01, `COPY_DST` 0x02, `TEXTURE_BINDING` 0x04, `STORAGE_BINDING` 0x08, `RENDER_ATTACHMENT` 0x10, `TRANSIENT_ATTACHMENT` 0x20 | — ✅[^spec] |
| `RENDER_ATTACHMENT` usage | — | The format must be renderable and the dimension `"2d"` or `"3d"` ✅[^spec] |

### Texture view descriptor (`texture.createView()`)
| Member | Default | Rule |
|---|---|---|
| `format` | — | Must be the texture's format or one of its `viewFormats` ✅[^spec] |
| `usage` | 0, which resolves to the texture's full usage | Must be a subset of the texture's usage; if the view's format does not support all of them the default fails and `usage` must be given (note) ✅[^spec] |
| `dimension` | `"1d"` for a 1d texture, `"3d"` for a 3d texture, `"2d"` for a 2d texture with one array layer, `"2d-array"` otherwise | Values: `"1d"`, `"2d"`, `"2d-array"`, `"cube"`, `"cube-array"`, `"3d"` ✅[^spec] |
| `mipLevelCount` | The texture's `mipLevelCount` minus `baseMipLevel` | — ✅[^spec] |
| `arrayLayerCount` | 1 for `"1d"`, `"2d"`, `"3d"`; 6 for `"cube"`; the texture's layer count minus `baseArrayLayer` for `"2d-array"` and `"cube-array"` | — ✅[^spec] |
| View of a multisampled texture | — | `dimension` must be `"2d"` ✅[^spec] |
| `"cube"` view | — | The texture must be `"2d"`, `arrayLayerCount` must be 6, and width must equal height ✅[^spec] |

### Sampler descriptor
| Member | Default | Rule |
|---|---|---|
| `addressModeU`, `addressModeV`, `addressModeW` | `"clamp-to-edge"` | — ✅[^spec] |
| `magFilter`, `minFilter`, `mipmapFilter` | `"nearest"` | — ✅[^spec] |
| `lodMinClamp` | 0 | Must be ≥ 0 ✅[^spec] |
| `lodMaxClamp` | 32 | Must be ≥ `lodMinClamp` ✅[^spec] |
| `compare` | absent | When provided, the sampler is a comparison sampler ✅[^spec] |
| `maxAnisotropy` | 1 | Must be ≥ 1; if greater than 1, all three filters must be `"linear"`; the value is clamped to the platform's maximum, and most implementations support 1 to 16 (note) ✅[^spec] |

### Bind group layout entries
| Item | Default or value | Rule |
|---|---|---|
| `binding`, `visibility` | required | Each `binding` is unique in the layout and must be less than `maxBindingsPerBindGroup` ✅[^spec] |
| `buffer`, `sampler`, `texture`, `storageTexture`, `externalTexture` | none | Exactly one of these members must be set ✅[^spec] |
| `GPUShaderStage` values | `VERTEX` 0x1, `FRAGMENT` 0x2, `COMPUTE` 0x4 | An entry visible to `VERTEX`: a buffer must be `"uniform"` or `"read-only-storage"`, a storage texture `"read-only"` ✅[^spec] |
| `buffer.type` | `"uniform"` | — ✅[^spec] |
| `buffer.hasDynamicOffset` | `false` | Indicates whether the binding requires a dynamic offset ✅[^spec] |
| `buffer.minBindingSize` | 0 | Always checked in `createBindGroup()`; 0 moves the check against the shader variable to each draw or dispatch ✅[^spec] |
| `sampler.type` | `"filtering"` | — ✅[^spec] |
| `texture.sampleType`, `texture.viewDimension`, `texture.multisampled` | `"float"`, `"2d"`, `false` | — ✅[^spec] |
| `storageTexture.access`, `storageTexture.format`, `storageTexture.viewDimension` | `"write-only"`, required, `"2d"` | — ✅[^spec] |

### Bind group creation and `setBindGroup()`
| Check | Conditions |
|---|---|
| `createBindGroup()`, any buffer entry | Effective binding size ≥ the layout entry's `minBindingSize` ✅[^spec] |
| `createBindGroup()`, `"uniform"` | Buffer usage includes `UNIFORM`; size ≤ `maxUniformBufferBindingSize`; offset a multiple of `minUniformBufferOffsetAlignment` ✅[^spec] |
| `createBindGroup()`, `"storage"` or `"read-only-storage"` | Buffer usage includes `STORAGE`; size ≤ `maxStorageBufferBindingSize` and a multiple of 4; offset a multiple of `minStorageBufferOffsetAlignment` ✅[^spec] |
| `setBindGroup(index, bindGroup, dynamicOffsets)` | `index` must be less than `maxBindGroups`; the number of dynamic offsets must equal the layout's dynamic offset count ✅[^spec] |
| Each dynamic offset | Binding offset + dynamic offset + `minBindingSize` must be ≤ the buffer's size; the offset must be a multiple of `minUniformBufferOffsetAlignment` (uniform) or `minStorageBufferOffsetAlignment` (storage, read-only storage) ✅[^spec] |
| Order of dynamic offsets | Applied in `binding` order of the entries that have `hasDynamicOffset` set ✅[^spec] |
| `createPipelineLayout()` | At most `maxBindGroups` layouts; none may come from a pipeline's default (`"auto"`) layout ✅[^spec] |

### Render pipeline descriptor and state
| Item | Default | Rule |
|---|---|---|
| `layout` | required | A `GPUPipelineLayout` or `"auto"` ✅[^spec] |
| `vertex` | required | — ✅[^spec] |
| `fragment` | optional | If not provided, the "No Color Output" mode is enabled ✅[^spec] |
| `primitive`, `multisample` | `{}` | — ✅[^spec] |
| `depthStencil` | optional | — ✅[^spec] |
| `primitive.topology` | `"triangle-list"` | — ✅[^spec] |
| `primitive.frontFace`, `primitive.cullMode` | `"ccw"`, `"none"` | — ✅[^spec] |
| `primitive.stripIndexFormat` | no default | Not allowed with non-strip topologies; to use a strip topology with an indexed draw it must be set and match the index buffer format ✅[^spec] |
| `multisample.count` | 1 | Must be either 1 or 4; the pipeline is compatible only with attachment textures of matching `sampleCount` ✅[^spec] |
| `multisample.mask` | 0xFFFFFFFF | — ✅[^spec] |
| `multisample.alphaToCoverageEnabled` | `false` | If `true`, `count` must be greater than 1 ✅[^spec] |
| `fragment.targets` | — | Its size must be ≤ `maxColorAttachments` ✅[^spec] |
| Color target `format` | required | The pipeline is only compatible with passes that use a view of this format in the corresponding color attachment ✅[^spec] |
| Color target `blend` | undefined | Left undefined, blending is disabled for the target; a blend state requires both `color` and `alpha` components ✅[^spec] |
| Color target `writeMask` | 0xF (all channels) | — ✅[^spec] |
| Blend component `operation`, `srcFactor`, `dstFactor` | `"add"`, `"one"`, `"zero"` | — ✅[^spec] |
| `depthStencil.format` | required | — ✅[^spec] |
| `depthStencil.depthWriteEnabled`, `depthStencil.depthCompare` | no default | If the format has a depth component, `depthWriteEnabled` must be provided; `depthCompare` must be provided if `depthWriteEnabled` is true or a stencil face's `depthFailOp` is not `"keep"` ✅[^spec] |
| `depthStencil.stencilReadMask`, `depthStencil.stencilWriteMask` | 0xFFFFFFFF | — ✅[^spec] |
| `depthStencil.depthBias`, `depthBiasSlopeScale`, `depthBiasClamp` | 0 | — ✅[^spec] |
| `vertex.buffers` | `[]` | Every attribute's `shaderLocation` must be unique within the vertex state ✅[^spec] |
| Vertex buffer layout `arrayStride`, `attributes` | required | `arrayStride` must be ≤ `maxVertexBufferArrayStride` and a multiple of 4 ✅[^spec] |
| Vertex buffer layout `stepMode` | `"vertex"` | — ✅[^spec] |

### Render pass descriptor
| Item | Default | Rule |
|---|---|---|
| `colorAttachments` | required | — ✅[^spec] |
| `depthStencilAttachment`, `occlusionQuerySet`, `timestampWrites` | optional | — ✅[^spec] |
| `maxDrawCount` | 50000000 | — ✅[^spec] |
| Color attachment `view`, `loadOp`, `storeOp` | required | `view` is a `GPUTexture` or a `GPUTextureView` ✅[^spec] |
| Color attachment `clearValue` | `{r: 0, g: 0, b: 0, a: 0}` | Ignored if `loadOp` is not `"clear"` ✅[^spec] |
| Color attachment `resolveTarget` | optional | The render texture's `sampleCount` must be greater than 1 and the resolve texture's 1; the target must be a non-3d renderable view; render extents and formats must match ✅[^spec] |
| Renderable texture view | — | Usage contains `RENDER_ATTACHMENT`; dimension `"2d"`, `"2d-array"` or `"3d"`; `mipLevelCount` 1; `arrayLayerCount` 1; `aspect` refers to all aspects of the texture ✅[^spec] |
| `depthClearValue` | no default | Must be provided, between 0.0 and 1.0 inclusive, if `depthLoadOp` is `"clear"` ✅[^spec] |
| `depthLoadOp`, `depthStoreOp` | no default | Must be provided if the format has a depth aspect and `depthReadOnly` is false; otherwise must not be provided ✅[^spec] |

### Canvas configuration
| Item | Default or value | Rule |
|---|---|---|
| `device`, `format` | required | `format` must be a supported context format: `"bgra8unorm"`, `"rgba8unorm"` or `"rgba16float"`; otherwise `configure()` throws a `TypeError` ✅[^spec] |
| `usage` | 0x10 (`RENDER_ATTACHMENT`) | Including `TRANSIENT_ATTACHMENT` makes `configure()` throw a `TypeError` ✅[^spec] |
| `viewFormats` | `[]` | — ✅[^spec] |
| `colorSpace` | `"srgb"` | — ✅[^spec] |
| `toneMapping` | `{}` | — ✅[^spec] |
| `alphaMode` | `"opaque"` | — ✅[^spec] |
| Canvas texture descriptor | size `[canvas.width, canvas.height, 1]`; format, usage and view formats from the configuration | Other members take their defaults ✅[^spec] |
| `navigator.gpu.getPreferredCanvasFormat()` | — | Must only return `"rgba8unorm"` or `"bgra8unorm"` ✅[^spec] |

## Lookup notes
- **Reading "must".** The specification's requirement keywords do not appear in uppercase, and all of its text is normative except sections explicitly marked as non-normative, examples and notes ✅[^spec]. Rows marked "note" above are advice or explanation from the specification, not requirements.
- **"Throws" and "validation error" are different outcomes.** A row that says "throws" raises a JavaScript exception at the call. A row that states a condition otherwise produces a validation error that does not throw: in a lab run of Dawn (Chrome's WebGPU implementation library), `createBuffer` with `MAP_READ | MAP_WRITE` returned a `GPUBuffer` and the error arrived through the error scope as a `GPUValidationError`, while `writeBuffer` with 6 bytes threw `OperationError` synchronously ✅[^lab]. How errors are delivered is covered in `webgpu/model/`.
- **`hasDynamicOffset`, not `dynamicOffset`.** The dictionary's member is `hasDynamicOffset`; the specification's own example for dynamic offsets writes `buffer: { dynamicOffset: true }` ✅[^spec]. Examples are not normative, so the dictionary's name is the one to use.
- **`TEXTURE_ATTACHMENT` is not a flag.** A webgpufundamentals.org lesson creates a texture with `GPUTextureUsage.TEXTURE_ATTACHMENT` ✅[^wgf-copying]; the specification's list above has no such name.
- **The default (`"auto"`) pipeline layout does not use these binding-layout defaults blindly.** It sets `minBindingSize` to the shader variable's minimum buffer binding size, and picks `sampleType` from how the shader uses the texture ✅[^spec]; see `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md`.
- **A default can resolve at call time.** A view's `dimension`, `mipLevelCount` and `arrayLayerCount` depend on the texture they are created from, so `createView()` with no arguments can give different view dimensions on different textures.
- **Canvas `usage` replaces, it does not add.** `RENDER_ATTACHMENT` is not included automatically when `usage` is set explicitly ✅[^spec].
- **`viewFormats` has a cost.** A note says adding a format to the list may have a significant performance impact, so it is best to avoid adding formats unnecessarily ✅[^spec].

## Takeaways
- Sizes and offsets: 4 for `writeBuffer`, `copyBufferToBuffer` and mapped range sizes; 8 for `mapAsync` and `getMappedRange` offsets; 256 for `bytesPerRow` in buffer-and-texture copies.
- A sampler with no arguments is nearest-filtered and clamped to the edge; a pipeline with no `primitive` draws a triangle list with no culling.
- A depth format needs `depthWriteEnabled` in the pipeline, and `depthLoadOp` and `depthStoreOp` in the pass unless the depth is read-only. [rule-candidate]
- Check whether a rule "throws" or "generates a validation error" before wrapping a call in `try`/`catch`.

## Verification status
- Verified: 105 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/` — one run of `lab.mjs` on 2026-12-16: npm package `webgpu` 0.6.2 (Dawn bindings), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on Direct3D 12; probes P1 (an invalid buffer usage) and P6 (`writeBuffer` with 6 bytes). Observations of one implementation on one machine. [^lab]
- `webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: every Catalog table, Lookup notes. [^spec]
- [WebGPU Copying Data](https://webgpufundamentals.org/webgpu/lessons/webgpu-copying-data.html) — webgpufundamentals.org, living. Rank 3. Backs: the `copyTextureToBuffer` row, the `TEXTURE_ATTACHMENT` note. [^wgf-copying]

## Related
- `webgpu/resources-and-pipelines/buffers-textures-and-samplers.md` — what the buffer, texture and sampler rules mean in use.
- `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md` — layouts, bind groups, pipelines and the default layout.
- `webgpu/resources-and-pipelines/command-encoding-and-render-passes.md` — render passes, load and store operations, submission.
- `webgpu/resources-and-pipelines/configure-a-canvas-and-present.md` — using the canvas configuration.
- `webgpu/model/` — limits, features and error delivery.
- `webgpu/wgsl/` — the minimum binding size of a shader variable.
- `webgpu/best-practices.md` — the topic's rules of thumb.
