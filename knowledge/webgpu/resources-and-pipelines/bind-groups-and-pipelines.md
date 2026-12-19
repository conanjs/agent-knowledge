---
schema: knowledge-doc/v1
type: concept
topic: webgpu/resources-and-pipelines
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "WGSL W3C Candidate Recommendation Draft, 28 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, bind-group, bind-group-layout, pipeline-layout, layout-auto, render-pipeline, compute-pipeline, minbindingsize, wgsl]
derived-from: [webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md]
ranked-sources: true
---

# WebGPU bind groups, layouts and pipelines

## Summary
**TL;DR:** A shader names each resource by a pair of numbers, `@group(N) @binding(M)`. A bind group layout describes the shape of one group, a bind group fills that shape with actual buffers, textures and samplers, and a pipeline layout lists the group layouts a pipeline expects. A pipeline freezes shaders and fixed state into one object; with `layout: "auto"` it derives its own layouts from the shader, and bind groups made from those layouts work with that pipeline only.
**Use this when:** writing `createBindGroupLayout`, `createBindGroup`, `createPipelineLayout` or a pipeline descriptor; choosing between `layout: "auto"` and explicit layouts; a draw or dispatch fails because a bind group is missing or "not compatible"; a bind group that worked stops working after a shader edit.
**Not this doc:** the resources being bound → `webgpu/resources-and-pipelines/buffers-textures-and-samplers.md`; descriptor defaults in table form → `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md`; the shading language → `webgpu/wgsl/`.

## Problem
In WebGPU nothing is connected by name. Everything is connected by byte offset or index (often called location), and keeping the locations in the shader code and in JavaScript in sync is the developer's responsibility ✅[^chrome-webgl]. The shader code is written in WGSL, the WebGPU Shading Language, and runs on the graphics processing unit (GPU). Three objects sit between a WGSL variable and the buffer it reads, each with its own validation, and the shortcut that hides them (`layout: "auto"`) has rules that surprise: it leaves out what the shader does not use, and its bind groups cannot be shared between pipelines.

## Mental model
**Analogy:** paper order forms in a workshop. A **bind group layout** is a blank form: box 0 takes a uniform buffer, box 1 a texture. A **bind group** is a filled-in form: box 0 names *this* buffer. The form points at containers; it is not a copy of what is in them. A **pipeline layout** is the list of forms a machine accepts, form slot 0 to slot 3. A **pipeline** is the machine itself, set up once for one job. `layout: "auto"` lets the machine print its own private forms, which no other machine accepts.

**Artifact:**
```js
// WGSL: @group(0) @binding(0) var<uniform> camera: Camera;   (used by the vertex stage)
const cameraLayout = device.createBindGroupLayout({
  entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }],
});
const pipelineLayout = device.createPipelineLayout({
  bindGroupLayouts: [cameraLayout],                 // element 0 serves @group(0)
});
const cameraGroup = device.createBindGroup({
  layout: cameraLayout,
  entries: [{ binding: 0, resource: { buffer: cameraBuffer } }],
});
const pipeline = device.createRenderPipeline({
  layout: pipelineLayout,
  vertex: { module, entryPoint: 'vs' },
  fragment: { module, entryPoint: 'fs', targets: [{ format }] },
});
// while recording a pass:
pass.setPipeline(pipeline);
pass.setBindGroup(0, cameraGroup);
pass.draw(3);
```

## How it works
Four actors take part:
- **The shader module** — its job: declare each resource variable with a group and a binding number.
- **The layouts** (`GPUBindGroupLayout`, `GPUPipelineLayout`) — their job: state, ahead of time, what kind of resource sits at each address.
- **The bind group** — its job: name the actual resources for one group.
- **The pipeline and the pass** — their job: check that the bind groups set with `setBindGroup()` fit the pipeline's layout when a draw or dispatch is recorded.

### The binding address
1. A pipeline layout defines the mapping between the resources of all bind groups set with `setBindGroup()` and the shaders of the pipeline. A resource's full binding address is a trio: the shader stage mask it is visible to, the bind group index and the binding number ✅[^spec].
2. One bind group, with its layout, covers that space for a fixed bind group index, and its bindings need to be a superset of the resources the shader uses at that index ✅[^spec].
3. In a pipeline layout's `bindGroupLayouts` list, the Nth element corresponds to `@group(N)` ✅[^spec]. A layout entry's `binding` is a unique identifier within the layout, corresponding to `GPUBindGroupEntry.binding` and to a `@binding` attribute in the shader module ✅[^spec].
4. On the WGSL side, each resource variable must be declared with both `group` and `binding` attributes, and two different resource variables in a shader must not have the same group and binding values as a pair ✅[^wgsl].
5. It is a pipeline-creation error if a WGSL variable in a resource interface is bound to an incompatible WebGPU binding member or binding type ✅[^wgsl].

### Bind group layouts
1. A `GPUBindGroupLayout` defines the interface between a set of resources bound in a bind group and their accessibility in shader stages ✅[^spec].
2. Each entry has a required `binding` and `visibility`, and exactly one of `buffer`, `sampler`, `texture`, `storageTexture` or `externalTexture` must be set, which indicates the binding type ✅[^spec]. `visibility` is a bit set of `GPUShaderStage` members (`VERTEX`, `FRAGMENT`, `COMPUTE`); each set bit makes the resource accessible from that stage ✅[^spec].
3. In `createBindGroupLayout()`, each `binding` is unique and must be less than the `maxBindingsPerBindGroup` limit ✅[^spec]. An entry visible to `VERTEX` must be `"uniform"` or `"read-only-storage"` if it is a buffer, and `"read-only"` if it is a storage texture ✅[^spec].
4. `minBindingSize` (default 0) is the minimum size of a buffer bound at that entry. Bindings are always validated against it in `createBindGroup()`. If it is not 0, pipeline creation also validates that it is at least the minimum buffer binding size of the shader variable; if it is 0, pipeline creation ignores it, and draw and dispatch commands validate each binding against the variable's minimum size instead ✅[^spec].

### Bind groups
1. A `GPUBindGroup` defines a set of resources to be bound together in a group and how they are used in shader stages ✅[^spec].
2. `createBindGroup()` checks each buffer entry against its layout entry: the effective binding size must be at least `minBindingSize`; a `"uniform"` binding needs a buffer with `UNIFORM` usage, a size no larger than `maxUniformBufferBindingSize` and an offset that is a multiple of `minUniformBufferOffsetAlignment` ✅[^spec]. A `"storage"` or `"read-only-storage"` binding needs `STORAGE` usage, a size no larger than `maxStorageBufferBindingSize` and a multiple of 4, and an offset that is a multiple of `minStorageBufferOffsetAlignment` ✅[^spec].
3. `setBindGroup(index, bindGroup, dynamicOffsets)` requires `index` to be less than the `maxBindGroups` limit, and the number of dynamic offsets to equal the count the layout declares ✅[^spec]. A dynamic offset is a per-call byte offset added to a buffer binding whose layout entry sets `hasDynamicOffset`; the offsets are applied in `binding` order of those entries ✅[^spec].

### Pipelines
1. A pipeline consists of a sequence of programmable stages (shaders) and fixed-function states (behaviour chosen from fixed options instead of programmed), such as the blending modes. The combination is created as a single object, a `GPUComputePipeline` or a `GPURenderPipeline`, and switched with one `setPipeline()` command ✅[^spec]. A pipeline is immutable: changing a setting means creating another pipeline ✅[^chrome-webgl].
2. A render pipeline descriptor requires `vertex`; `fragment` is optional, and without it the "No Color Output" mode is enabled ✅[^spec]. `fragment.targets` lists the formats and behaviours of the color targets the pipeline writes to, and the pipeline is only compatible with render passes that use a view of that format in the corresponding color attachment ✅[^spec]. A compute pipeline descriptor has one required member besides the layout, `compute`, the compute shader entry point ✅[^spec].
3. `createRenderPipeline()` and `createComputePipeline()` use immediate pipeline creation ✅[^spec]. `createRenderPipelineAsync()` returns a promise that resolves when the pipeline is ready to be used without additional delay and rejects with a `GPUPipelineError` if creation fails; a note says this method is preferred whenever possible, because it prevents blocking the queue timeline work on pipeline compilation ✅[^spec].
4. A pipeline's `layout` is either a `GPUPipelineLayout` or `"auto"` ✅[^spec]. `createPipelineLayout()` accepts at most `maxBindGroups` layouts ✅[^spec]. A note says that using the same pipeline layout for many pipelines guarantees that the user agent (the browser) does not need to rebind any resources internally when switching between them ✅[^spec].

### The default layout (`layout: "auto"`)
1. A pipeline created with `layout: "auto"` has a default layout created and used instead ✅[^spec].
2. The default layout is built from each resource statically used by the pipeline's entry points (an entry point is the shader function a stage starts in; "statically used" means its code refers to the resource, directly or through a function it calls): the entry's `binding` comes from the resource's binding decoration and its `visibility` from the shader stage ✅[^spec]. A buffer entry's `minBindingSize` is set to the resource's minimum buffer binding size ✅[^spec]. A sampled texture whose sampled type is `f32` gets `sampleType` `"float"` when the stage statically uses it in a texture builtin function call that also uses a sampler, and `"unfilterable-float"` otherwise ✅[^spec].
3. Each bind group layout made this way gets its internal `[[exclusivePipeline]]` slot set to that pipeline, and bind groups created with such a layout can only be used with that pipeline ✅[^spec]. `createBindGroupLayout()` sets the slot to null, and `createPipelineLayout()` requires every layout it is given to have a null slot ✅[^spec].
4. `pipeline.getBindGroupLayout(index)` gets a bind group layout that is compatible with the pipeline's layout at that index ✅[^spec].

### The check at draw or dispatch
Two bind group layouts are group-equivalent if and only if their `[[exclusivePipeline]]` slots are equal and, for every binding number, the entry is missing from both or equal in both; group-equivalent layouts can be used interchangeably ✅[^spec]. When a draw or dispatch is validated, all bind groups used by the pipeline must be set, and each one's layout must be group-equivalent with the pipeline layout's entry at that index ✅[^spec].

## Worked example
The compute example of the webgpufundamentals.org fundamentals lesson, which doubles `[1, 3, 5]`:

| Step | Code | What matches what |
|---|---|---|
| 1 | `createComputePipeline({ layout: 'auto', compute: { module } })` | `'auto'` tells WebGPU to work out the layout from the shader ✅[^wgf-fundamentals] |
| 2 | `createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: workBuffer }] })` | The `0` in `getBindGroupLayout(0)` is `@group(0)` in the shader, and `binding: 0` is its `@binding(0)` ✅[^wgf-fundamentals] |
| 3 | `pass.setPipeline(pipeline); pass.setBindGroup(0, bindGroup);` | The `0` in `setBindGroup(0, …)` is `@group(0)` again ✅[^wgf-fundamentals] |
| 4 | `pass.dispatchWorkgroups(input.length)` | `input.length` is 3, so the compute shader runs 3 times ✅[^wgf-fundamentals] |

A second run, in a lab with Dawn (Chrome's WebGPU implementation library), shows the default layout's `minBindingSize` at work. A compute shader declared `@group(0) @binding(0)` as a storage buffer holding `struct { a: f32, b: vec3f, c: f32 }`, the pipeline used `layout: 'auto'`, and a 20-byte buffer was bound through `pipeline.getBindGroupLayout(0)`. Bind group creation failed with a `GPUValidationError`: "Binding size (20) of [Buffer (unlabeled)] is smaller than the minimum binding size (32)" ✅[^lab]. Why 32 bytes and not 20 is a WGSL layout question, see `webgpu/wgsl/`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A bind group from `pipelineA.getBindGroupLayout(0)` set for `pipelineB`, whose shaders look the same | Not allowed: bind groups created from default layouts cannot be used with other pipelines ✅[^spec] | The layout carries `pipelineA` as its exclusive pipeline. Chromium's Dawn once accepted it when the two pipelines were exactly the same, because of internal pipeline caching; a fix announced on 29 February 2024 makes it a validation error ✅[^public-gpu] |
| A binding the shader declares but never statically uses, with `layout: "auto"` | It is left out of the generated layout, so a bind group that includes it fails ✅[^toji] | Only statically used resources enter the default layout ✅[^spec]; a use commented out while debugging can make a bind group that worked start failing ✅[^toji] |
| An `rgba32float` texture bound to a `texture_2d<f32>` with `layout: "auto"` | The bind-group-layouts lesson got an error naming `UnfilterableFloat` against the expected `Float` ✅[^wgf-bgl] | `rgba32float` and the other 32-bit float formats are not filterable by default ✅[^wgf-bgl]; the default layout asks for `"float"` when the texture is used with a sampler ✅[^spec]. The lesson's fix is a hand-written bind group layout ✅[^wgf-bgl] |
| Writing to a buffer after a bind group that points at it was created | The shader sees the new contents ✅[^toji] | A bind group fixes which resources it points at; it does not create a snapshot of them ✅[^toji] |
| A pipeline layout with a group the shader does not reference | Allowed, but a bind group must still be set for every bind group layout in the pipeline layout at draw time ✅[^toji] | The draw-time check walks the pipeline layout's entries ✅[^spec] |
| `minBindingSize` left at 0 in an explicit layout | The size check moves to every draw or dispatch ✅[^spec], which the bind-group-layouts lesson calls slower than checking once at `createBindGroup` ✅[^wgf-bgl] | The lesson sets `minBindingSize: 32` for a uniform struct of `vec4f` + `vec2f` + `vec2f`, and leaves it unset for a storage buffer declared as an array so that buffers of different sizes can be bound ✅[^wgf-bgl] |
| A pipeline whose creation fails | In the lab run with a missing entry point, the async call rejected with `GPUPipelineError` (`reason` `validation`), while the sync call returned a `GPUComputePipeline` and raised a `GPUValidationError` ✅[^lab] | The async method reports failure by rejecting; no `GPUError` is dispatched to the device ✅[^spec] |
| MDN's wording, "implicit bind group layout" | MDN says `"auto"` makes the pipeline generate an implicit bind group layout from the bindings in the shader code ✅[^mdn-webgpu] | The specification's term is the default pipeline layout, and the restriction that its bind groups cannot be used with other pipelines governs ✅[^spec] |
| The member name `dynamicOffset` | The specification's own dynamic-offset example writes `buffer: { dynamicOffset: true }` ✅[^spec] | The dictionary defines the member as `hasDynamicOffset` ✅[^spec], and the specification's examples are not normative ✅[^spec], so use the dictionary's name |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `layout: "auto"` | No layout code; the codelab says it works well when only a single pipeline is used ✅[^codelab] | Bind groups cannot be shared between pipelines, and the layout's structure may change when shaders change, causing unexpected bind group creation errors ✅[^spec] |
| Explicit layouts | Bind groups can be reused across pipelines ✅[^toji]; the specification's note recommends explicit layouts in most cases ✅[^spec] | The layout must be written by hand and should describe every resource in the bind group, not only those one pipeline uses ✅[^codelab] |
| Splitting bind groups by how often they change (per frame, per material, per draw) | State is set as rarely as possible ✅[^toji] | Many implementations are limited to 4 bind groups at a time ✅[^toji] |

MDN gives a different reason for explicit layouts: a `GPUPipelineLayout` lets the GPU work out ahead of time how to run the pipeline most efficiently (MDN, Rank 3) ✅[^mdn-webgpu]. The specification's own reasons are the two in the first row.

## Takeaways
- Use explicit bind group layouts and pipeline layouts whenever two pipelines share a resource; keep `layout: "auto"` for one-off pipelines. [rule-candidate]
- Never use a bind group made from one pipeline's `getBindGroupLayout()` with another pipeline. [rule-candidate]
- Keep `@group`/`@binding` numbers in WGSL and `binding` numbers in JavaScript in one place (shared constants), since nothing matches them by name.
- Set `minBindingSize` in explicit layouts for fixed-size structs, so the size check runs once at `createBindGroup`.
- Update a bound buffer's contents instead of creating a new bind group: the bind group points, it does not copy.
- Prefer `createRenderPipelineAsync()` and `createComputePipelineAsync()` when the page can wait for a promise.

## Verification status
- Verified: 73 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/` — one run of `lab.mjs` on 2026-12-16: npm package `webgpu` 0.6.2 (Dawn bindings), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on Direct3D 12; probes P5 (a 20-byte buffer for a 32-byte struct) and P9 (a pipeline with a missing entry point). Observations of one implementation on one machine. [^lab]
- `webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: binding address, layouts, bind groups, pipelines, the default layout, group-equivalence, the draw-time check. [^spec]
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: `group` and `binding` attributes, the pipeline-creation error for an incompatible binding. [^wgsl]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: Edge cases and Trade-offs, MDN's wording and reason. [^mdn-webgpu]
- [WebGPU Fundamentals](https://webgpufundamentals.org/webgpu/lessons/webgpu-fundamentals.html) — webgpufundamentals.org, living. Rank 3. Backs: Worked example. [^wgf-fundamentals]
- [WebGPU Bind Group Layouts](https://webgpufundamentals.org/webgpu/lessons/webgpu-bind-group-layouts.html) — webgpufundamentals.org, living. Rank 3. Backs: Edge cases (`rgba32float`, `minBindingSize`). [^wgf-bgl]
- [Your first WebGPU app](https://codelabs.developers.google.com/your-first-webgpu-app?hl=en) — Google Codelabs, living. Rank 4. Backs: Trade-offs. [^codelab]
- [From WebGL to WebGPU](https://developer.chrome.com/docs/web-platform/webgpu/from-webgl-to-webgpu?hl=en) — Chrome for Developers, living. Rank 4. Backs: binding by index, immutable pipelines. [^chrome-webgl]
- [WebGPU Bind Group best practices](https://toji.dev/webgpu-best-practices/bind-groups) — toji.dev, living. Rank 6. Backs: Edge cases and Trade-offs (unused bindings, no snapshots, unused groups, reuse, splitting by frequency). [^toji]
- [PSA: Bugfix in Dawn/Chromium to the compatibility of defaulted layouts](https://lists.w3.org/Archives/Public/public-gpu/2024Feb/0005.html) — Corentin Wallez on the public-gpu list, 2024. Rank 6. Backs: Edge cases, the history of the Dawn behaviour. [^public-gpu]

## Related
- `webgpu/resources-and-pipelines/buffers-textures-and-samplers.md` — the resources a bind group points at.
- `webgpu/resources-and-pipelines/command-encoding-and-render-passes.md` — where `setPipeline()`, `setBindGroup()` and draws are recorded.
- `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md` — binding-layout and pipeline-state defaults in table form.
- `webgpu/wgsl/` — resource variables, struct layout and the minimum binding size of a type.
- `webgpu/model/` — limits such as `maxBindGroups`, and how validation errors are reported.
- `webgpu/compute-and-performance/` — pipeline creation cost and compute passes.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `threejs/`, `babylonjs/` — libraries that build these objects for you.
