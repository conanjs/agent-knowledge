---
schema: deep-dive/v1
topic: webgpu/resources-and-pipelines
status: verified
applies-to: ["WebGPU, W3C Candidate Recommendation Draft of 16 November 2026", "WGSL, W3C Candidate Recommendation Draft of 28 November 2026", "sources read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: webgpu/resources-and-pipelines/buffers-textures-and-samplers.md, on: 2026-12-16 }
  - { path: webgpu/resources-and-pipelines/bind-groups-and-pipelines.md, on: 2026-12-16 }
  - { path: webgpu/resources-and-pipelines/command-encoding-and-render-passes.md, on: 2026-12-16 }
  - { path: webgpu/resources-and-pipelines/configure-a-canvas-and-present.md, on: 2026-12-16 }
  - { path: webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md, on: 2026-12-16 }
tags: [webgpu, wgsl, gpubuffer, gputexture, bind-group, pipeline-layout, render-pipeline, render-pass, command-encoder, canvas]
ranked-sources: true
---

# WebGPU resources and pipelines, end to end

## Summary
**TL;DR:** A WebGPU program asks a `GPUDevice` for resources (buffers, textures and their views, samplers), describes how shaders see them (bind group layouts and pipeline layouts), points at the actual resources with bind groups, and freezes shaders plus fixed-function state into render or compute pipelines. It records work with a `GPUCommandEncoder` into a `GPUCommandBuffer`, submits that buffer once to the device's `GPUQueue`, and shows a frame by rendering into the texture that `GPUCanvasContext.getCurrentTexture()` returns. Most mistakes come from usage flags, alignment rules, `layout: "auto"`, mapping states and the short life of the canvas texture.
**Use this when:** writing or reviewing WebGPU code that creates buffers, textures, samplers, bind groups or pipelines; reading a validation error about usage, alignment, layouts or encoder state; setting up a canvas (format, `alphaMode`, resizing); choosing between `layout: "auto"` and explicit layouts, or between `writeBuffer` and mapped buffers.
**Depth:**
- who creates which object, and what each one is (§2);
- buffer mapping states, how a bind group is matched to a pipeline, the default (`"auto"`) layout, encoder states and submission, load and store operations, and the life of the canvas texture (§3);
- four worked runs: a red triangle, a compute read-back, an upload path for thousands of objects, and a transparent canvas (§4);
- flag values, descriptor defaults and validation rules, with the spec's own modal verbs (§5);
- pitfalls, misconceptions and the conflicts between sources (§6).

Not covered: adapters, devices, limits and features, error scopes, device loss, WGSL language rules and memory layout, performance tuning beyond uploads, browser support.

## 1. Mental model

### The problem
The GPU runs apart from JavaScript. On GPUs it is typically inefficient to send commands and wait for them synchronously, as this can flush the pipeline and cause bubbles; this is especially true in WebGPU and WebGL, which run the GPU driver in a separate process from JavaScript ✅[^chrome-webgl].

### The thesis: decide up front, freeze, then only point
- A pipeline is a sequence of programmable stages (shaders) and fixed-function states, such as blending modes, created as a single object (`GPUComputePipeline` or `GPURenderPipeline`) and switched with one `setPipeline()` command ✅[^webgpu-spec].
- Buffers and textures are immutable in the same sense: their size, usage and format cannot change after creation, only their contents ✅[^chrome-webgl].
- Work is not issued call by call: GPU-side operations are encoded into `GPUCommandBuffer`s through the builder-like `GPUCommandEncoder`, then later sent to the GPU with `queue.submit()` ✅[^explainer].

### Analogy
A restaurant kitchen. Buffers and textures are labelled containers whose labels (size, usage, format) are printed once. A bind group layout is the shape of an order form; a bind group is a filled-in form that points at specific containers, not a copy of what is in them; a pipeline is a recipe station set up once. The command encoder is the waiter writing a ticket, `finish()` tears the ticket off, and `submit()` hands it to the kitchen (the queue), which cooks it later. The canvas texture is the plate for this frame: it is served at the end of the frame and a new plate is taken for the next one. The concrete artifact is the red triangle in §4.1: one pipeline, one encoder, one pass, one `submit()`.

### Scope
This doc follows the W3C WebGPU Candidate Recommendation Draft of 16 November 2026 and the WGSL Candidate Recommendation Draft of 28 November 2026. Device acquisition, error handling and WGSL itself belong to other docs (see Related).

## 2. Concept architecture

### Who creates what
The creation graph, as the spec's interfaces declare it ✅[^webgpu-spec]:

| Object | Created by |
|---|---|
| `GPUBuffer`, `GPUTexture`, `GPUSampler` | `device.createBuffer()`, `device.createTexture()`, `device.createSampler()` |
| `GPUBindGroupLayout`, `GPUPipelineLayout`, `GPUBindGroup` | `device.createBindGroupLayout()`, `device.createPipelineLayout()`, `device.createBindGroup()` |
| `GPUShaderModule`, `GPUComputePipeline`, `GPURenderPipeline` | `device.createShaderModule()`, `device.createComputePipeline()` / `createComputePipelineAsync()`, `device.createRenderPipeline()` / `createRenderPipelineAsync()` |
| `GPUCommandEncoder`, `GPURenderBundleEncoder` | `device.createCommandEncoder()`, `device.createRenderBundleEncoder()` |
| `GPUQueue` | the `device.queue` attribute |
| `GPURenderPassEncoder`, `GPUComputePassEncoder` | `encoder.beginRenderPass()`, `encoder.beginComputePass()` |

The other links, also from the spec: `texture.createView()` makes a `GPUTextureView`, `encoder.finish()` returns the `GPUCommandBuffer`, and `canvas.getContext('webgpu')` returns the `GPUCanvasContext` (§3.3, §3.5, §4.1).

### What each resource is
- **Buffer:** a block of memory in linear layout, each byte addressable by its offset from the start, subject to alignment restrictions depending on the operation; some buffers can be mapped, which makes the memory accessible through an `ArrayBuffer` called its mapping ✅[^webgpu-spec].
- **Texture:** 1d, 2d or 3d arrays of data; how it can be read and written depends on the `GPUTextureUsage` it is created with, and it consists of subresources, each identified by a mipmap level and, for 2d textures only, array layer and aspect ✅[^webgpu-spec]. Analogy: a book whose chapters are mip levels; a **texture view** is a bookmark range that says which chapters and pages a reader sees.

### How shaders find resources
- A **bind group layout** defines the interface between a set of resources bound in a `GPUBindGroup` and their accessibility in shader stages; a **bind group** defines a set of resources bound together in a group and how they are used in shader stages ✅[^webgpu-spec].
- A **pipeline layout** maps the bind groups set with `setBindGroup()` to the shaders of the pipeline. A resource's full binding address is a trio: shader stage mask, bind group index, binding number. One bind group covers that space for a fixed bind group index, and its bindings need to be a superset of the resources the shader uses at that index ✅[^webgpu-spec].
- The pipeline layout's `bindGroupLayouts` list follows the WGSL groups: the Nth element corresponds to `@group(N)` ✅[^webgpu-spec]. Each layout entry's `binding` is a unique identifier within the layout, corresponding to `GPUBindGroupEntry.binding` and to a `@binding` attribute in the shader module ✅[^webgpu-spec].
- On the WGSL side, each resource variable must be declared with both `group` and `binding` attributes, and two resource variables in a shader must not have the same group and binding pair ✅[^wgsl-spec].
- A pipeline's `layout` is either a `GPUPipelineLayout` or `"auto"`, which generates the pipeline layout automatically; the spec calls the generated one the default pipeline layout ✅[^webgpu-spec].

Example of one binding address: `@group(1) @binding(0) var<uniform> material: Material;` in a fragment shader is served by the bind group set with `setBindGroup(1, …)`, through the layout entry whose `binding` is `0` and whose `visibility` includes `GPUShaderStage.FRAGMENT`.

## 3. How it works

### 3.1 Buffer mapping
1. `mapState` is `"unmapped"` (not mapped for `getMappedRange()`), `"pending"` (a mapping was requested and may succeed or fail validation in `mapAsync()`) or `"mapped"` (`getMappedRange()` may be used) ✅[^webgpu-spec].
2. Mapping is requested asynchronously with `mapAsync()` so that the user agent can make sure the GPU finished using the buffer; a mapped buffer cannot be used by the GPU and must be unmapped with `unmap()` before work using it can be submitted ✅[^webgpu-spec].
3. `unmap()` rejects a pending map with `AbortError` and detaches every `ArrayBuffer` that `getMappedRange()` returned ✅[^webgpu-spec].
4. `mappedAtCreation: true` creates the buffer already mapped, so `getMappedRange()` can be called at once; it is valid even when `usage` contains neither `MAP_READ` nor `MAP_WRITE`, which is how a buffer's initial data can be set ✅[^webgpu-spec].

### 3.2 How a bind group is matched to a pipeline
1. **Explicit layouts.** `createBindGroupLayout()` sets the layout's `[[exclusivePipeline]]` to null. Two bind group layouts are group-equivalent if and only if their `[[exclusivePipeline]]` are equal and, for every binding number, the entry is missing from both or equal in both; group-equivalent layouts can be used interchangeably ✅[^webgpu-spec].
2. **Default layout.** For `layout: "auto"`, the pipeline builds its layout from each resource statically used by its entry points, taking the entry's `binding` from the resource's binding decoration and its `visibility` from the stage ✅[^webgpu-spec].
3. Each bind group layout made that way gets `[[exclusivePipeline]]` set to that pipeline, and bind groups created with such a layout can only be used with that pipeline ✅[^webgpu-spec].
4. **At each draw or dispatch,** every bind group the pipeline uses must be set, and its layout must be group-equivalent with the pipeline layout's entry at that index ✅[^webgpu-spec].

### 3.3 Recording and submitting
1. An encoder's state is `"open"` (it can encode new commands), `"locked"` (a `GPUCommandEncoder` while a render or compute pass is active; any command issued in this state invalidates the encoder) or `"ended"` (any command issued generates a validation error) ✅[^webgpu-spec].
2. `finish()` requires the encoder to be valid, `"open"` and with an empty debug group stack, sets it to `"ended"`, and returns the `GPUCommandBuffer`; once `finish()` has been called the encoder can no longer be used ✅[^webgpu-spec].
3. `queue.submit()` schedules the execution of the command buffers on the queue. Every command buffer in one call must be unique, or a validation error is generated and each one is invalidated; after submission each command buffer is invalidated, so submitted command buffers cannot be used again ✅[^webgpu-spec].

### 3.4 Load and store operations
`loadOp: "load"` loads the attachment's existing value into the render pass and `"clear"` loads the clear value; a note says `"clear"` is significantly cheaper on some (primarily mobile) hardware and recommends it when the initial value does not matter. `storeOp: "store"` stores the pass's result and `"discard"` discards it; discarded attachments behave as if cleared to zero ✅[^webgpu-spec].

### 3.5 The canvas texture's life
1. `getCurrentTexture()` throws `InvalidStateError` if the context is not configured. If there is no current texture, it replaces the drawing buffer (the canvas's working image) and creates a texture from the configured descriptor whose storage is that drawing buffer ✅[^webgpu-spec].
2. Every call returns the same `GPUTexture` until "expire the current texture" runs, even if that texture is destroyed, failed validation or failed to allocate ✅[^webgpu-spec].
3. In the steady state of a visible canvas, changes made through the current texture are presented when the browser updates the rendering; at or before that point the texture is destroyed and the slot set to null, so the next `getCurrentTexture()` creates a new one. Expiry is called by `configure()`, resizing the canvas, presentation, `transferToImageBitmap()` and others ✅[^webgpu-spec].
4. Setting the canvas's `width` or `height` replaces the drawing buffer, losing its contents, and, if the context is configured, recomputes the texture descriptor; this runs even when the value does not change, and a descriptor larger than `maxTextureDimension2D` fails validation inside `getCurrentTexture()` ✅[^webgpu-spec].

## 4. Worked examples

### 4.1 A red triangle on a gray canvas
The webgpufundamentals.org fundamentals lesson builds the smallest render; condensed from its listing:

```js
const context = canvas.getContext('webgpu');
const presentationFormat = navigator.gpu.getPreferredCanvasFormat();
context.configure({ device, format: presentationFormat });

const module = device.createShaderModule({ code: /* wgsl */ `
  @vertex fn vs(@builtin(vertex_index) vertexIndex : u32) -> @builtin(position) vec4f {
    let pos = array(vec2f(0.0, 0.5), vec2f(-0.5, -0.5), vec2f(0.5, -0.5));
    return vec4f(pos[vertexIndex], 0.0, 1.0);
  }
  @fragment fn fs() -> @location(0) vec4f { return vec4f(1.0, 0.0, 0.0, 1.0); }
`});

const pipeline = device.createRenderPipeline({
  layout: 'auto',
  vertex: { entryPoint: 'vs', module },
  fragment: { entryPoint: 'fs', module, targets: [{ format: presentationFormat }] },
});

const renderPassDescriptor = {
  colorAttachments: [{ clearValue: [0.3, 0.3, 0.3, 1], loadOp: 'clear', storeOp: 'store' }],
};

function render() {
  renderPassDescriptor.colorAttachments[0].view = context.getCurrentTexture().createView();
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass(renderPassDescriptor);
  pass.setPipeline(pipeline);
  pass.draw(3);
  pass.end();
  const commandBuffer = encoder.finish();
  device.queue.submit([commandBuffer]);
}
```

- The vertex shader returns one of three hard-coded positions (top center, bottom left, bottom right) picked by `vertex_index`; the fragment shader returns `1, 0, 0, 1`, which is red; and `layout: 'auto'` asks WebGPU to derive the data layout from the shaders, though this example uses no data ✅[^wgf-fundamentals].
- The pass clears to a semi-dark gray (`[0.3, 0.3, 0.3, 1]`) with `loadOp: 'clear'` and keeps the result with `storeOp: 'store'`; `draw(3)` runs the vertex shader three times; and calls such as `setPipeline` and `draw` only add commands to a command buffer, which run when it is submitted to the device queue ✅[^wgf-fundamentals].
- Output: a red triangle on a dark gray canvas.

### 4.2 Reading a compute result back
The same lesson doubles three numbers in a compute shader and reads them back:
- The storage buffer the shader writes cannot also be mappable (adding the map flag gives an error that it is not compatible with usage `STORAGE`), so the page creates a second buffer with `MAP_READ | COPY_DST`; the bind group's layout comes from `pipeline.getBindGroupLayout(0)`, where `0` is `@group(0)` and the entry `{ binding: 0, … }` is `@binding(0)` ✅[^wgf-fundamentals].
- After `copyBufferToBuffer`, `finish()`, `submit()` and `await resultBuffer.mapAsync(GPUMapMode.READ)`, `getMappedRange()` returns an `ArrayBuffer` that is valid only until `unmap()`; after `unmap()` its length is 0 and its data no longer accessible. Output: every number doubled ✅[^wgf-fundamentals].

### 4.3 Uploading uniforms for thousands of objects
The webgpufundamentals.org optimization lesson starts from one uniform buffer, one bind group and one `writeBuffer` per object, then improves it:
1. Instead of 8000 `writeBuffer` calls for 8000 objects, one large uniform buffer holds every object's region, filled from one typed array with a single `writeBuffer`; each region is rounded up to the uniform buffer offset alignment, which defaults to 256 bytes ✅[^wgf-optimization].
2. `writeBuffer` copies the typed array to the GPU process, which then copies it into the GPU buffer; writing into a mapped buffer, unmapping it and encoding `copyBufferToBuffer` into the uniform buffer saves one copy. Because mapping is asynchronous, the page keeps an array of already-mapped transfer buffers, created with `MAP_WRITE | COPY_SRC` and `mappedAtCreation: true`, so it never waits for a map ✅[^wgf-optimization].

### 4.4 A transparent canvas
- A WebGPU canvas is opaque by default; to let the page show through, the webgpufundamentals.org transparency lesson configures it with `alphaMode: 'premultiplied'`, which means the colors put in the canvas must already be multiplied by alpha ✅[^wgf-transparency].
- Run: clearing to `1, 0, 0, 0.01` over a gray checkerboard gave two bright shades of pink on the author's machine instead of a nearly imperceptible red; the page says what colors appear is undefined, because it is an illegal color: with alpha 0.01 no other value should be greater than 0.01. Premultiplied, the value is `0.01, 0, 0, 0.01` and looks correct ✅[^wgf-transparency].

## 5. Reference & invariants

The spec's RFC 2119 keywords do not appear in uppercase, and everything in it is normative except sections marked non-normative, examples and notes ✅[^webgpu-spec]. Below, "must" is the spec's MUST; a rule taken from a note says so.

### 5.1 Buffers and copies

| Item | Value or rule |
|---|---|
| `GPUBufferUsage` | `MAP_READ` 0x0001, `MAP_WRITE` 0x0002, `COPY_SRC` 0x0004, `COPY_DST` 0x0008, `INDEX` 0x0010, `VERTEX` 0x0020, `UNIFORM` 0x0040, `STORAGE` 0x0080, `INDIRECT` 0x0100, `QUERY_RESOLVE` 0x0200; `MAP_READ` may only be combined with `COPY_DST`, `MAP_WRITE` only with `COPY_SRC` ✅[^webgpu-spec] |
| `createBuffer` | with `mappedAtCreation: true`, a `size` that is not a multiple of 4 throws a `RangeError`; `usage` must not be 0, a usage containing `MAP_READ` must contain no other flag except `COPY_DST`, and one containing `MAP_WRITE` no other flag except `COPY_SRC`, otherwise a validation error and an invalid buffer ✅[^webgpu-spec] |
| `mapAsync(mode, offset, size)` | the buffer is `"available"`, `offset` is a multiple of 8, the range size a multiple of 4, the range inside the buffer, `mode` exactly one of `READ` or `WRITE`, `READ` needs `MAP_READ` and `WRITE` needs `MAP_WRITE` ✅[^webgpu-spec] |
| `queue.writeBuffer(buffer, bufferOffset, data, dataOffset, size)` | the size in bytes must be a multiple of 4, or `OperationError` is thrown; the buffer must be `"available"` and have `COPY_DST`, `bufferOffset` must be a multiple of 4 bytes and the write must fit, or a validation error is generated ✅[^webgpu-spec] |
| Buffer side of `copyBufferToTexture` / `copyTextureToBuffer` | `bytesPerRow` must be a multiple of 256 ✅[^webgpu-spec] |
| `queue.writeTexture` | unlike `copyBufferToTexture`, no alignment requirement on `bytesPerRow` or `offset` ✅[^webgpu-spec] |

### 5.2 Textures, views and samplers

| Item | Value or rule |
|---|---|
| `GPUTextureDescriptor` and `GPUTextureUsage` | `size`, `format`, `usage` required; `mipLevelCount` 1, `sampleCount` 1, `dimension` `"2d"`, `viewFormats` `[]` by default; usage flags `COPY_SRC` 0x01, `COPY_DST` 0x02, `TEXTURE_BINDING` 0x04, `STORAGE_BINDING` 0x08, `RENDER_ATTACHMENT` 0x10, `TRANSIENT_ATTACHMENT` 0x20 ✅[^webgpu-spec] |
| `createTexture` | `usage` must not be 0, each size component > 0, `mipLevelCount` > 0, `sampleCount` 1 or 4; with `sampleCount` > 1, `mipLevelCount` 1, `depthOrArrayLayers` 1, no `STORAGE_BINDING` and `RENDER_ATTACHMENT` included; with `RENDER_ATTACHMENT`, a renderable format and dimension `"2d"` or `"3d"` ✅[^webgpu-spec] |
| `GPUSamplerDescriptor` defaults | `addressModeU/V/W` `"clamp-to-edge"`; `magFilter`, `minFilter`, `mipmapFilter` `"nearest"`; `lodMinClamp` 0, `lodMaxClamp` 32; `maxAnisotropy` 1; `compare` absent ✅[^webgpu-spec] |

### 5.3 Bindings

| Item | Value or rule |
|---|---|
| `GPUBindGroupLayoutEntry` | `binding` and `visibility` required; exactly one of `buffer`, `sampler`, `texture`, `storageTexture`, `externalTexture` must be set; `visibility` is a bitset of `GPUShaderStage`: `VERTEX` 0x1, `FRAGMENT` 0x2, `COMPUTE` 0x4 ✅[^webgpu-spec] |
| Binding-layout defaults | buffer: `type` `"uniform"`, `hasDynamicOffset` `false`, `minBindingSize` 0; sampler: `type` `"filtering"`; texture: `sampleType` `"float"`, `viewDimension` `"2d"`, `multisampled` `false`; storage texture: `access` `"write-only"`, `format` required, `viewDimension` `"2d"` ✅[^webgpu-spec] |
| `createBindGroup`, buffer entries | effective binding size ≥ `minBindingSize`; `"uniform"`: buffer has `UNIFORM`, size ≤ `maxUniformBufferBindingSize`, offset a multiple of `minUniformBufferOffsetAlignment`; `"storage"` or `"read-only-storage"`: buffer has `STORAGE`, size ≤ `maxStorageBufferBindingSize` and a multiple of 4, offset a multiple of `minStorageBufferOffsetAlignment` ✅[^webgpu-spec] |
| WGSL resource interface | a WGSL variable in a resource interface that is bound to an incompatible WebGPU binding member or binding type is a pipeline-creation error ✅[^wgsl-spec] |

### 5.4 Render pipelines and passes

| Item | Value or rule |
|---|---|
| `GPURenderPipelineDescriptor` | `vertex` required; `primitive` and `multisample` default to `{}`; `depthStencil` and `fragment` optional, and without `fragment` the "No Color Output" mode is enabled ✅[^webgpu-spec] |
| `GPUColorTargetState`, `GPUBlendComponent` | `format` required, and the pipeline is only compatible with render passes using a view of that format in that color attachment; `blend` left undefined disables blending; `writeMask` defaults to 0xF (all channels); blend components default to `operation` `"add"`, `srcFactor` `"one"`, `dstFactor` `"zero"` ✅[^webgpu-spec] |
| `GPURenderPassColorAttachment` | `view` (a `GPUTexture` or a `GPUTextureView`), `loadOp`, `storeOp` required; `depthSlice`, `resolveTarget`, `clearValue` optional; `clearValue` defaults to `{r: 0, g: 0, b: 0, a: 0}` and is ignored unless `loadOp` is `"clear"` ✅[^webgpu-spec] |

### 5.5 Canvas

| Item | Value or rule |
|---|---|
| `navigator.gpu.getPreferredCanvasFormat()` | returns an optimal format for displaying 8-bit depth, standard dynamic range content on the system; must only return `"rgba8unorm"` or `"bgra8unorm"` ✅[^webgpu-spec] |
| `GPUCanvasConfiguration` | the supported context formats are `"bgra8unorm"`, `"rgba8unorm"` and `"rgba16float"`, and `format` must be one of them; `device` and `format` required; `usage` defaults to 0x10 (`RENDER_ATTACHMENT`), `viewFormats` `[]`, `colorSpace` `"srgb"`, `toneMapping` `{}`, `alphaMode` `"opaque"`; `RENDER_ATTACHMENT` is not included automatically when `usage` is set explicitly ✅[^webgpu-spec] |
| `alphaMode` | `"opaque"` reads RGB as opaque and ignores alpha; `"premultiplied"` reads color values as premultiplied by alpha, 100% red at 50% alpha being `[0.5, 0, 0, 0.5]`; out-of-gamut premultiplied values give undefined compositing results when displayed ✅[^webgpu-spec] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "a bind group made from `getBindGroupLayout()` works with any pipeline whose shaders look the same"
- **What is wrong, what holds:** a layout from an `"auto"` pipeline carries that pipeline as its `[[exclusivePipeline]]`, and a bind group made with it can only be used with that pipeline (§3.2). The spec's note puts it as: bind groups created from default layouts cannot be used with other pipelines, and explicit layouts are recommended in most cases, also because the default layout's structure may change when shaders change, causing unexpected bind group creation errors ✅[^webgpu-spec].
- **Harm and history:** Chromium's Dawn once accepted such reuse when two pipelines were exactly the same, because of internal pipeline caching; the fix announced on 29 February 2024 makes that reuse a validation error, and apps relying on implicit layouts were told to check on the latest Chromium Canary or Dawn ✅[^public-gpu-2024].
- **Do instead:** when several pipelines share resources, create the layout explicitly and provide it to both the bind group and the pipelines ✅[^codelab].

### 6.2 Pitfall: `layout: "auto"` drops what the shader does not use, and picks types for you
- A binding the shader never statically uses is left out of the generated layout, so a bind group that includes it fails; a use commented out while debugging can make a bind group that worked suddenly fail ✅[^toji-bind-groups].
- The bind-group-layouts lesson says a `texture_2d<f32>` binding under `layout: 'auto'` gets a layout that requires a filterable texture, so binding an unfilterable one such as `rgba32float` gives an error (the page shows `UnfilterableFloat` against the expected `Float`); `rgba32float` and the other 32-bit float formats are not filterable by default, and the fix is a hand-written bind group layout ✅[^wgf-bgl]. The spec's condition is narrower: the default layout sets `sampleType` to `"float"` only when the stage statically uses the texture in a texture builtin function call that also uses a sampler, and to `"unfilterable-float"` otherwise ✅[^webgpu-spec].

### 6.3 Misconception: "a bind group is a snapshot of the data"
- **What is wrong, what holds:** a bind group fixes which resources it points at, but the resources' contents can still be updated and the changes are reflected in the shader: bind groups do not create snapshots ✅[^toji-bind-groups].
- **Harm and what to do instead:** a later write to a bound buffer changes what the shader reads. When recording, update the buffers with the latest values and set the bind group before the draw or dispatch call ✅[^toji-bind-groups].

### 6.4 Misconception: "WebGPU binds by name, like WebGL uniforms"
- **What is wrong, what holds:** WebGPU connects everything by byte offset or index (often called location), and keeping the WGSL and JavaScript locations in sync is the developer's responsibility ✅[^chrome-webgl].
- **Harm:** a mismatched `@group`/`@binding` pair surfaces as a pipeline-creation error (§5.3) or a failed draw (§3.2), not as a name lookup error.

### 6.5 Pitfall: keeping the canvas texture across frames
- The current texture is destroyed at presentation (§3.5). A spec note says an application should call `getCurrentTexture()` in the same task that renders to the canvas texture, otherwise the texture could be destroyed before the application is finished rendering to it ✅[^webgpu-spec].
- **Do instead:** after submitting, return control to the browser, which displays the texture; to update the canvas again, record and submit a new command buffer, calling `getCurrentTexture()` again for the new texture ✅[^codelab].

### 6.6 Pitfall: a canvas format other than the preferred one
If the canvas is not configured with the preferred format, it may incur additional overhead, such as additional texture copies, depending on the platform ✅[^mdn-configure]. A format outside the three supported context formats is not allowed at all (§5.5).

### 6.7 Pitfall: `bytesPerRow` alignment differs between copies and `writeTexture`
- `copyBufferToTexture` and `copyTextureToBuffer` require `bytesPerRow` to be a multiple of 256, while `writeTexture` has no alignment requirement (§5.1). Reusing a tight `bytesPerRow` from `writeTexture` in a buffer-to-texture copy breaks that rule; the buffer's rows must be laid out at a stride that is a multiple of 256 bytes.
- A tutorial example to read with care: the copying-data lesson creates its `writeTexture` target with `GPUTextureUsage.TEXTURE_ATTACHMENT` ✅[^wgf-copying], a name absent from the spec's `GPUTextureUsage` list (§5.2), whose attachment flag is `RENDER_ATTACHMENT`. No source read for this doc states what that name does at run time.

### 6.8 Pitfall: `minBindingSize` left at 0
Without `minBindingSize`, WebGPU checks the buffer size at every draw or `dispatchWorkgroups` instead of once at `createBindGroup`, which the bind-group-layouts lesson calls slower; it sets `minBindingSize: 32` for a uniform struct of `vec4f` + `vec2f` + `vec2f`, and leaves it unset for a storage buffer declared as an array so that buffers of different sizes can be bound ✅[^wgf-bgl].

### 6.9 Pitfall: usage flags that are missing, or assumed
- `writeBuffer` needs `COPY_DST` on the buffer, or a validation error is generated (§5.1); a canvas `usage` set explicitly without `RENDER_ATTACHMENT` does not get it (§5.5), and usage cannot be added after creation (§1).
- `mappedAtCreation: true` sets no usage flag: after the first `unmap()` the buffer only works for the usages declared, so copying into it later still needs `COPY_DST`, and mapping it later needs `MAP_READ` or `MAP_WRITE` ✅[^wgf-copying].

### 6.10 Pitfall: using a mapped range after `unmap()`
`unmap()` detaches every `ArrayBuffer` from `getMappedRange()` (§3.1). In the copying-data lesson, a `Float32Array` over the range prints `123` before `unmap()` and `undefined` after it ✅[^wgf-copying]. Read or copy the values out before calling `unmap()`.

### 6.11 Pitfall: submitting a command buffer twice, or encoding after `finish()`
- Once a command buffer is submitted it cannot be used again; more work needs another command buffer, which is why `device.queue.submit([encoder.finish()])` is a common one-liner ✅[^codelab]. Submitting it again, or twice in one call, is a validation error (§3.3).
- Any command on an `"ended"` encoder generates a validation error, and any command on a `"locked"` encoder (a pass still open) invalidates it (§3.3).

### 6.12 Pitfall: premultiplied mode with straight-alpha colors
With `alphaMode: "premultiplied"`, out-of-gamut premultiplied values give undefined compositing when displayed (§5.5). The transparency lesson states the harm: how an illegal color is displayed is undefined and up to the browser, so the same results cannot be expected across devices ✅[^wgf-transparency].

### 6.13 Trade-off: `writeBuffer` or mapped transfer buffers
⚖️ open conflict: MDN's walk-through uses `writeBuffer()` rather than a mapping operation and says the browser then works out the most efficient way to write the data (MDN, Rank 3) ✅[^mdn-webgpu]. The webgpufundamentals.org optimization lesson says `writeBuffer` makes an extra copy that a mapped transfer buffer plus `copyBufferToBuffer` avoids (webgpufundamentals.org, Rank 3) ✅[^wgf-optimization]. No Rank 1 source settles which path is cheaper.

### 6.14 Trade-off: how to split bind groups
- Split resources by how often they change: camera uniforms for the whole pass, material properties per material, the model matrix per draw; a "Per Frame / Per Material / Per Draw" split is common, and many implementations are limited to 4 bind groups at a time ✅[^toji-bind-groups].

### 6.15 Where the secondary sources differ from the spec
- **The `"auto"` layout.** MDN says `"auto"` makes the pipeline generate an "implicit bind group layout" from the shader's bindings, and gives letting the GPU plan the pipeline efficiently ahead of time as what an explicit `GPUPipelineLayout` offers in more complex apps (MDN, Rank 3) ✅[^mdn-webgpu]. The spec's name is "default pipeline layout", and the restriction MDN leaves out, that its bind groups cannot be used with other pipelines, governs (§3.2).
- **What a color attachment's `view` may be.** The codelab says render passes require a `GPUTextureView` instead of a `GPUTexture` (codelab, Rank 4) ✅[^codelab]. The spec's `GPURenderPassColorAttachment.view` accepts either (§5.4); the codelab's form, `getCurrentTexture().createView()`, remains valid.
- **`hasDynamicOffset` or `dynamicOffset`.** The IDL (interface definition language, the form in which the spec declares its interfaces and dictionaries) names the member `hasDynamicOffset` (§5.3), while the spec's own dynamic-offset example writes `buffer: { dynamicOffset: true }` ✅[^webgpu-spec]. Examples are not normative (§5), so the IDL name governs.

## References
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: §1–§3, §5, §6.1, §6.2, §6.5, §6.14, §6.15. [^webgpu-spec]
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: §2 binding attributes, §5.3. [^wgsl-spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, Draft Community Group Report, 14 December 2026. Rank 1. Backs: §1 command encoding. [^explainer]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: §6.13, §6.15. [^mdn-webgpu]
- [GPUCanvasContext: configure() method](https://developer.mozilla.org/en-US/docs/Web/API/GPUCanvasContext/configure) — MDN Web Docs, living. Rank 3. Backs: §6.6. [^mdn-configure]
- [WebGPU Fundamentals](https://webgpufundamentals.org/webgpu/lessons/webgpu-fundamentals.html) — webgpufundamentals.org, living. Rank 3. Backs: §4.1, §4.2. [^wgf-fundamentals]
- [WebGPU Speed and Optimization](https://webgpufundamentals.org/webgpu/lessons/webgpu-optimization.html) — webgpufundamentals.org, living. Rank 3. Backs: §4.3, §6.13. [^wgf-optimization]
- [WebGPU Transparency and Blending](https://webgpufundamentals.org/webgpu/lessons/webgpu-transparency.html) — webgpufundamentals.org, living. Rank 3. Backs: §4.4, §6.12. [^wgf-transparency]
- [WebGPU Copying Data](https://webgpufundamentals.org/webgpu/lessons/webgpu-copying-data.html) — webgpufundamentals.org, living. Rank 3. Backs: §6.7, §6.9, §6.10. [^wgf-copying]
- [WebGPU Bind Group Layouts](https://webgpufundamentals.org/webgpu/lessons/webgpu-bind-group-layouts.html) — webgpufundamentals.org, living. Rank 3. Backs: §6.2, §6.8. [^wgf-bgl]
- [Your first WebGPU app](https://codelabs.developers.google.com/your-first-webgpu-app?hl=en) — Google Codelabs, living. Rank 4. Backs: §6.5, §6.11, §6.15. [^codelab]
- [From WebGL to WebGPU](https://developer.chrome.com/docs/web-platform/webgpu/from-webgl-to-webgpu?hl=en) — Chrome for Developers, living. Rank 4. Backs: §1, §6.4. [^chrome-webgl]
- [WebGPU Bind Group best practices](https://toji.dev/webgpu-best-practices/bind-groups) — toji.dev, living. Rank 6. Backs: §6.2, §6.3, §6.14. [^toji-bind-groups]
- [PSA: Bugfix in Dawn/Chromium to the compatibility of defaulted layouts](https://lists.w3.org/Archives/Public/public-gpu/2024Feb/0005.html) — Corentin Wallez on the public-gpu list, 2024. Rank 6. Backs: §6.1. [^public-gpu-2024]

## Related
- [WebGPU topic index](../index.md) — the other WebGPU docs as they are written.
- [Web platform APIs in Deno](../../deno/fundamentals/web-platform-apis.md) — `navigator.gpu` in Deno and the `OffscreenCanvas` `"webgpu"` context.
- [Deno releases, stability and support](../../deno/releases-stability-and-support.md) — the `--unstable-webgpu` flag.
- [Deno standard library](../../deno/std-and-jsr/standard-library.md) — `@std/webgpu` helpers such as `createTextureWithData`.
- [Binary data, blobs and files](../../javascript/browser/binary-data-blobs-and-files.md) — `ArrayBuffer`, typed arrays and detaching, which `writeBuffer` and `getMappedRange()` use.
- [CSS and JavaScript animation](../../javascript/browser/css-and-javascript-animation.md) — `requestAnimationFrame`, the frame loop that calls `getCurrentTexture()`.
- `floating-point/` — the formats behind `float32` vertex and texture formats.
