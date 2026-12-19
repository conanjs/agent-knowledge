---
schema: knowledge-doc/v1
type: concept
topic: webgpu/resources-and-pipelines
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, gpubuffer, gputexture, gputextureview, gpusampler, usage-flags, mapasync, mappedatcreation, writebuffer]
derived-from: [webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md]
ranked-sources: true
---

# WebGPU buffers, textures and samplers

## Summary
**TL;DR:** A WebGPU buffer is a block of bytes and a texture is a set of 1d, 2d or 3d arrays of data; both get their size and their usage flags once, at creation, and only their contents can change afterwards. JavaScript reaches a buffer's bytes either through a queue write or by mapping it, and while a buffer is mapped the graphics processing unit (GPU) cannot use it. A texture view selects part of a texture, and a sampler holds the rules a shader uses to read a texture.
**Use this when:** creating buffers, textures, views or samplers; a validation error mentions usage, alignment, "mapped" or a multiple of 4, 8 or 256; choosing between `writeBuffer`, `mappedAtCreation` and `mapAsync`.
**Not this doc:** how shaders find these resources → `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md`; every flag value and descriptor default → `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md`; where validation errors are delivered → `webgpu/model/`.

## Problem
WebGPU is the web's application programming interface (API) for driving the GPU, and its resources are stricter than JavaScript objects. A buffer created for one purpose cannot be given another one later, an `ArrayBuffer` taken from a buffer stops working at a moment the page chooses but may not expect, and several calls reject sizes and offsets that are not multiples of 4, 8 or 256. Code that treats a `GPUBuffer` like a resizable array, or a mapped range like ordinary memory, fails validation or reads nothing.

## Mental model
**Analogy:** a self-storage site. A **buffer** is a locker of raw bytes, and a **texture** is a cabinet of gridded drawers (a 256 × 256 image is one drawer). The permit list on each door is its **usage flags**: it is printed when the locker is rented and never reprinted. **Mapping** a buffer is checking out its key: while the page's JavaScript holds the key, the site's staff (the GPU) cannot open the locker, and handing the key back (`unmap()`) makes every copy of it stop working. A **texture view** is a window cut over some of a cabinet's drawers, and a **sampler** is the reading rule for a drawer: what to return between two cells and past the edge.

**Artifact:**
```js
const vertexBuffer = device.createBuffer({
  size: 24,                                               // bytes, fixed for the buffer's life
  usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST, // fixed too
});
device.queue.writeBuffer(vertexBuffer, 0, new Float32Array([0, 0.5, -0.5, -0.5, 0.5, -0.5]));

const texture = device.createTexture({
  size: [256, 256],
  format: 'rgba8unorm',
  usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
});
const view = texture.createView();                 // a view onto the texture's subresources
const sampler = device.createSampler({ magFilter: 'linear' });
```

## How it works
Three actors take part:
- **The page's JavaScript** — its job: create resources and fill them, via `device.createBuffer()`, `device.createTexture()`, `device.createSampler()` and `device.queue`.
- **The device** — its job: check every descriptor and call against the rules below and report a validation error when one is broken.
- **The GPU** — its job: run submitted work that reads and writes the resources.

### Buffers
1. **What a buffer is.** A `GPUBuffer` is a block of memory in linear layout: each byte is addressed by its offset from the start, subject to alignment restrictions that depend on the operation ✅[^spec]. Its `size` and `usage` are immutable properties ✅[^spec]. Buffers and textures cannot change size, usage or format after creation; only their contents can change ✅[^chrome-webgl].
2. **Usage flags.** `usage` is a bit set of `GPUBufferUsage` flags, for example `VERTEX | COPY_DST`. In `createBuffer()`, `usage` must not be 0; a usage that contains `MAP_READ` must contain no other flag except `COPY_DST`, and one that contains `MAP_WRITE` no other flag except `COPY_SRC`; if a requirement is unmet, a validation error is generated and the returned buffer is invalid ✅[^spec].
3. **Writing through the queue.** `queue.writeBuffer(buffer, bufferOffset, data, dataOffset, size)` counts `dataOffset` and `size` in elements when `data` is a typed array and in bytes otherwise ✅[^spec]. The size in bytes must be a multiple of 4, or the call throws an `OperationError`; the buffer's internal state must be `"available"` (a mapped buffer is not), its usage must include `COPY_DST`, `bufferOffset` must be a multiple of 4 bytes and the write must fit, or a validation error is generated ✅[^spec].
4. **Copying between buffers.** `copyBufferToBuffer()` needs `COPY_SRC` on the source and `COPY_DST` on the destination, a size and both offsets that are multiples of 4, and two different buffers ✅[^spec].

### Mapping
Mapping makes a buffer's memory reachable from JavaScript as an `ArrayBuffer`, which the specification calls its mapping ✅[^spec]. It is done as an ownership transfer between the central processing unit (CPU) side and the GPU: at each instant only one of the two can access the buffer, so no race is possible ✅[^explainer].

1. **Request.** Mapping is requested asynchronously with `mapAsync()` so that the user agent (the browser) can ensure the GPU finished using the buffer before the application reads it ✅[^spec]. The call needs a buffer whose internal state is `"available"`, an `offset` that is a multiple of 8, a range size that is a multiple of 4, a range inside the buffer, and a `mode` that is exactly one of `READ` or `WRITE`, with `MAP_READ` or `MAP_WRITE` in the buffer's usage to match ✅[^spec].
2. **State.** `mapState` is `"unmapped"`, `"pending"` (a mapping was requested and may succeed or fail validation) or `"mapped"` (`getMappedRange()` may be used) ✅[^spec]. A `mapAsync()` call on a buffer whose `mapState` is not `"unmapped"` returns a promise rejected with `OperationError`, so there is never more than one pending map ✅[^spec].
3. **Access.** Once the buffer is mapped, `getMappedRange()` gives synchronous access to ranges of its content. The returned `ArrayBuffer` can only be detached by `unmap()` (directly, or through `GPUBuffer.destroy()` or `GPUDevice.destroy()`) and cannot be transferred; any other operation that attempts it throws a `TypeError` ✅[^spec].
4. **Read or write.** In `READ` mode, changes to the returned `ArrayBuffer` are discarded after `unmap()`; in `WRITE` mode they are stored in the buffer after `unmap()` ✅[^spec].
5. **Release.** A mapped buffer cannot be used by the GPU and must be unmapped with `unmap()` before work using it can be submitted ✅[^spec]. `unmap()` rejects a pending map with `AbortError` and detaches every `ArrayBuffer` that `getMappedRange()` returned ✅[^spec].
6. **Mapped at creation.** `mappedAtCreation: true` creates the buffer already mapped, so `getMappedRange()` can be called immediately; it is valid even when `usage` contains neither `MAP_READ` nor `MAP_WRITE`, which is how a buffer's initial data can be set ✅[^spec]. With it, a `size` that is not a multiple of 4 throws a `RangeError` ✅[^spec].

### Textures and views
1. **What a texture is.** A texture is made up of 1d, 2d or 3d arrays of data; how it can be read and written depends on the `GPUTextureUsage` it is created with. One texture consists of one or more subresources, each identified by a mipmap level (a smaller copy of the image, used when it is drawn small) and, for 2d textures only, an array layer and an aspect (the depth part or the stencil part of a depth/stencil texture, or the color) ✅[^spec].
2. **Creation rules.** `size`, `format` and `usage` are required ✅[^spec]. `usage` must not be 0, every size component and `mipLevelCount` must be greater than zero, and `sampleCount` must be either 1 or 4 ✅[^spec]. A texture with a `sampleCount` above 1 is multisampled: it stores several samples per pixel, which is used to smooth edges. A texture with `RENDER_ATTACHMENT` usage must have a renderable format and dimension `"2d"` or `"3d"` ✅[^spec]. `"1d"` textures cannot have mipmaps, be multisampled, use compressed or depth/stencil formats, or be used as a render target; `"3d"` textures cannot be multisampled ✅[^spec].
3. **Views.** A `GPUTextureView` is a view onto some subset of the subresources of one texture, made with `texture.createView()` ✅[^spec]. A view's `format` must be either the texture's format or one of the `viewFormats` given when the texture was created ✅[^spec]. When `dimension` is not provided, a `"2d"` texture with one array layer gets a `"2d"` view and one with more layers a `"2d-array"` view ✅[^spec]. A multisampled texture only allows `"2d"` views, and a `"cube"` view needs a 2d texture, 6 array layers and equal width and height ✅[^spec].

### Samplers
A `GPUSampler` encodes transformations and filtering information that a shader uses to interpret texture data, and is created with `createSampler()` ✅[^spec]. Every descriptor member is optional: the three address modes default to `"clamp-to-edge"` and the three filters to `"nearest"` ✅[^spec]. Providing `compare` makes it a comparison sampler ✅[^spec]. `maxAnisotropy` (how strongly filtering is stretched for surfaces seen at a slant) greater than 1 requires `magFilter`, `minFilter` and `mipmapFilter` to all be `"linear"` ✅[^spec].

### Moving texels
A texel is one cell of a texture. `queue.writeTexture()` has no alignment requirement on `bytesPerRow` or `offset`, unlike `copyBufferToTexture()` ✅[^spec]. On the buffer side of `copyBufferToTexture()` and `copyTextureToBuffer()`, `bytesPerRow` must be a multiple of 256 ✅[^spec]. `bytesPerRow` is required when the copy has more than one row of texel blocks ✅[^spec].

## Worked example
Reading a compute result back, from the webgpufundamentals.org fundamentals lesson. The input is `new Float32Array([1, 3, 5])`, 12 bytes.

| Step | Call | Why |
|---|---|---|
| 1 | `workBuffer = createBuffer({ size: 12, usage: STORAGE \| COPY_SRC \| COPY_DST })`, then `queue.writeBuffer(workBuffer, 0, input)` | `STORAGE` lets the shader use it, `COPY_DST` lets the queue write it, `COPY_SRC` lets it be copied out ✅[^wgf-fundamentals] |
| 2 | `resultBuffer = createBuffer({ size: 12, usage: MAP_READ \| COPY_DST })` | The work buffer cannot also be mappable: adding the map flag gives an error that it is not compatible with usage `STORAGE` ✅[^wgf-fundamentals] |
| 3 | A compute pass doubles each value; `encoder.copyBufferToBuffer(workBuffer, 0, resultBuffer, 0, resultBuffer.size)`; `finish()`; `submit()` | The copy is a recorded command like the pass |
| 4 | `await resultBuffer.mapAsync(GPUMapMode.READ)`; `new Float32Array(resultBuffer.getMappedRange())` | With no parameters, `getMappedRange()` returns an `ArrayBuffer` of the entire buffer ✅[^wgf-fundamentals] |
| 5 | Log the values, then `resultBuffer.unmap()` | The `ArrayBuffer` is valid only until `unmap()`; afterwards its length is 0 ✅[^wgf-fundamentals] |

Result: the lesson reports that all the numbers have been doubled ✅[^wgf-fundamentals].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A typed array kept over a mapped range after `unmap()` | In the copying-data lesson, `f32[0]` prints `123` before `unmap()` and `undefined` after it ✅[^wgf-copying]; in the lab run (Dawn, Chrome's WebGPU implementation library) the `ArrayBuffer`'s `byteLength` became 0 ✅[^lab] | `unmap()` detaches every `ArrayBuffer` from `getMappedRange()` ✅[^spec] |
| Submitting work that uses a buffer that is still mapped | In the lab run, `submit()` raised a `GPUValidationError`, "used in submit while mapped" ✅[^lab] | A mapped buffer must be unmapped before work using it can be submitted ✅[^spec] |
| `writeBuffer` with 6 bytes | In the lab run the call threw `OperationError` synchronously and put nothing in the error scope ✅[^lab] | The size in bytes must be a multiple of 4, checked before the call returns ✅[^spec] |
| `mappedAtCreation: true` on a buffer that is copied into later | The later copy still needs `COPY_DST`, and mapping it again needs `MAP_READ` or `MAP_WRITE` ✅[^wgf-copying] | The option sets no usage flag: after the first `unmap()` the buffer only works for the usages declared ✅[^wgf-copying] |
| Waiting on one `mapAsync()` promise to learn that other work finished | It does not say so | Resolution only indicates that this buffer has been mapped; it does not imply that other promises from `onSubmittedWorkDone()` or from `mapAsync()` on other buffers have resolved ✅[^spec] |
| A tight `bytesPerRow` reused from `writeTexture()` in `copyBufferToTexture()` | The copy is invalid unless the value is a multiple of 256 ✅[^spec] | The lesson's `writeTexture()` example uses `bytesPerRow = 2` and works; it calls the 256 rule the biggest difference between the two calls ✅[^wgf-copying] |
| Listing extra formats in a texture's `viewFormats` | It may have a significant performance impact ✅[^spec] | The specification advises against adding formats unnecessarily ✅[^spec] |
| A tutorial's `GPUTextureUsage.TEXTURE_ATTACHMENT` | The copying-data lesson creates a texture with that name ✅[^wgf-copying]; the specification's list has `RENDER_ATTACHMENT` and no `TEXTURE_ATTACHMENT` ✅[^spec] | A typing slip in the lesson; no source read for this doc states what the name does at run time |
| Mipmaps for an uploaded image | The application must generate them itself ✅[^chrome-webgl] | WebGPU has no built-in function for it ✅[^chrome-webgl] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `queue.writeBuffer()` | One call, no mapping; once it returns, the source typed array can be reused ✅[^codelab] | The buffer needs `COPY_DST` and sizes and offsets in multiples of 4 ✅[^spec] |
| `mappedAtCreation: true` for data written once | Slightly faster, and no `COPY_DST` needed, assuming the data is not changed later by `writeBuffer` or a copy ✅[^wgf-optimization] | Size must be a multiple of 4 ✅[^spec]; later writes need the usual flags ✅[^wgf-copying] |
| A `MAP_WRITE \| COPY_SRC` transfer buffer plus `copyBufferToBuffer()` | Skips one of the copies `writeBuffer` makes ✅[^wgf-optimization] | Mapping is asynchronous, so the lesson keeps an array of already-mapped buffers ✅[^wgf-optimization] |

⚖️ open conflict on which upload path is cheaper: MDN says that with `writeBuffer()` the browser works out the most efficient way to write the data (MDN, Rank 3) ✅[^mdn-webgpu]; the webgpufundamentals.org optimization lesson says `writeBuffer` copies the data to the GPU process and then into the buffer, and that a mapped buffer skips one of those copies (webgpufundamentals.org, Rank 3) ✅[^wgf-optimization]. No Rank 1 source read for this doc settles it; measure before switching, see `webgpu/compute-and-performance/`.

## Takeaways
- Decide a buffer's or texture's usage flags at creation; they cannot be added later. [rule-candidate]
- A mappable buffer is a staging area only: `MAP_READ` goes with `COPY_DST`, `MAP_WRITE` with `COPY_SRC`, and nothing else.
- Read or copy values out of a mapped range before `unmap()`, and call `unmap()` before submitting work that uses the buffer. [rule-candidate]
- Keep `writeBuffer` sizes and offsets at multiples of 4 bytes, `mapAsync` offsets at multiples of 8, and `bytesPerRow` at a multiple of 256 for buffer-to-texture copies.
- Use `mappedAtCreation: true` to fill a buffer once; keep `writeBuffer` as the default for data that changes.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/` — one run of `lab.mjs` on 2026-12-16: npm package `webgpu` 0.6.2 (Dawn bindings), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on Direct3D 12; probes P6 (`writeBuffer` with 6 bytes) and P7 (submit while mapped, `byteLength` after `unmap()`). Observations of one implementation on one machine. [^lab]
- `webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: buffer, mapping, texture, view, sampler and copy rules. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, 2026. Rank 1. Backs: mapping as an ownership transfer. [^explainer]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: Trade-offs, the `writeBuffer` side of the open conflict. [^mdn-webgpu]
- [WebGPU Fundamentals](https://webgpufundamentals.org/webgpu/lessons/webgpu-fundamentals.html) — webgpufundamentals.org, living. Rank 3. Backs: Worked example. [^wgf-fundamentals]
- [WebGPU Copying Data](https://webgpufundamentals.org/webgpu/lessons/webgpu-copying-data.html) — webgpufundamentals.org, living. Rank 3. Backs: Edge cases (after `unmap()`, `mappedAtCreation` flags, `bytesPerRow`, the usage-name slip). [^wgf-copying]
- [WebGPU Speed and Optimization](https://webgpufundamentals.org/webgpu/lessons/webgpu-optimization.html) — webgpufundamentals.org, living. Rank 3. Backs: Trade-offs. [^wgf-optimization]
- [Your first WebGPU app](https://codelabs.developers.google.com/your-first-webgpu-app?hl=en) — Google Codelabs, living. Rank 4. Backs: Trade-offs, the source array after `writeBuffer()`. [^codelab]
- [From WebGL to WebGPU](https://developer.chrome.com/docs/web-platform/webgpu/from-webgl-to-webgpu?hl=en) — Chrome for Developers, living. Rank 4. Backs: immutable size, usage and format; no built-in mipmap generation. [^chrome-webgl]

## Related
- `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md` — how a shader is pointed at these resources.
- `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md` — flag values, descriptor defaults and the validation rules in table form.
- `webgpu/resources-and-pipelines/command-encoding-and-render-passes.md` — recording the copies and passes that use the resources.
- `webgpu/model/` — the device, validation errors and error scopes.
- `webgpu/wgsl/` — how a struct is laid out in the bytes of a buffer.
- `webgpu/compute-and-performance/` — upload and read-back paths under load.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `floating-point/` — the formats behind `Float32Array` data and float texture formats.
