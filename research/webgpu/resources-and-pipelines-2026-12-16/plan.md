# Plan: WebGPU resources and pipelines (2026-12-16)

## Question

How does a WebGPU program, as the W3C WebGPU Candidate Recommendation Draft of 16 November 2026 specifies it, create and connect its resources (buffers, textures and texture views, samplers), describe how shaders see them (bind group layouts, bind groups, pipeline layouts), build render and compute pipelines, record work (`GPUCommandEncoder`, render and compute passes, command buffers), submit it (`GPUQueue.submit`, `writeBuffer`, `writeTexture`), and show it on a page (`GPUCanvasContext.configure`, `navigator.gpu.getPreferredCanvasFormat()`, `alphaMode`, `getCurrentTexture()`)? What are the exact rules (usage flags, alignments, mapping states, validation conditions, MUST/SHOULD), and what do practitioners get wrong?

## Sub-questions per profile

- **taxonomy**: the names and relations of every object in scope, as the spec and MDN use them: `GPUBuffer`, `GPUBufferUsage`, `GPUTexture`, `GPUTextureView`, `GPUTextureUsage`, `GPUSampler`, `GPUBindGroupLayout`, `GPUBindGroup`, `GPUPipelineLayout`, `GPURenderPipeline`, `GPUComputePipeline`, `GPUShaderModule` (only as a pipeline input), `GPUCommandEncoder`, `GPURenderPassEncoder`, `GPUComputePassEncoder`, `GPURenderBundle`, `GPUCommandBuffer`, `GPUQueue`, `GPUCanvasContext`, `GPUCanvasConfiguration`; the terms "binding", "bind group index", "layout: 'auto'", "implicit pipeline layout", "attachment", "load op / store op", "buffer mapping", "texture view dimension", "canvas texture"; which object creates which, and which are immutable once created. Must give the term each later worker searches with.
- **ground-truth**: the normative rules from the W3C spec (Rank 1): buffer usage flags and their allowed combinations (`MAP_READ` with `COPY_DST` only, `MAP_WRITE` with `COPY_SRC` only), `mappedAtCreation` and its size rule, `mapAsync` states (unmapped, pending, mapped), `getMappedRange` alignment; `writeBuffer` and `writeTexture` alignment and size rules, `copyBufferToTexture` `bytesPerRow` multiple of 256; texture descriptor fields (`size`, `format`, `usage`, `mipLevelCount`, `sampleCount`, `dimension`, `viewFormats`) and view creation; sampler descriptor defaults; bind group layout entries (`visibility`, `buffer`/`sampler`/`texture`/`storageTexture`/`externalTexture`), `hasDynamicOffset`, `minBindingSize`; the rules for `layout: "auto"` (a bind group made from one auto layout cannot be used with another pipeline); render pipeline state (`vertex`, `primitive`, `depthStencil`, `multisample`, `fragment`, `targets`, `blend`); render pass descriptor (`colorAttachments`, `loadOp`, `storeOp`, `clearValue`, `depthStencilAttachment`, `resolveTarget`); encoder states (open, locked, ended) and that a command buffer is submitted at most once; `GPUCanvasContext.configure` fields (`device`, `format`, `usage`, `viewFormats`, `colorSpace`, `toneMapping`, `alphaMode`), allowed canvas formats, `getPreferredCanvasFormat()`, when `getCurrentTexture()` returns a new texture and when the canvas texture is presented and destroyed.
- **practitioner**: how experienced users structure this in real code: a full triangle or textured-quad run (from webgpufundamentals.org) with the code and what it draws; grouping bind groups by update frequency (per frame, per material, per object) and dynamic offsets (toji.dev); when to prefer explicit layouts over `layout: "auto"`; uniform buffer updates with `writeBuffer` versus mapped staging buffers; one command encoder per frame and one `submit` per frame; canvas setup with the preferred format and `alphaMode: "premultiplied"` for transparent pages; resizing the canvas.
- **pitfall**: what goes wrong and why, with the harm: reusing a bind group across pipelines with `layout: "auto"`; calling `getCurrentTexture()` once and keeping the texture across frames; using a format other than the preferred one (extra copy) or a format not allowed for canvases; `bytesPerRow` not a multiple of 256 for buffer–texture copies but not for `writeTexture`; WGSL struct sizes versus `minBindingSize`; forgetting `COPY_DST` or `RENDER_ATTACHMENT` usage; reading a mapped buffer's `ArrayBuffer` after `unmap()` (detached); submitting a command buffer twice; recording into an ended encoder; premultiplied alpha output that is not premultiplied; misconceptions such as "a bind group is a copy of the data" or "`queue.submit` waits for the GPU". Each with its source and the harm the source states.

## Out of scope

- Adapter, device, limits and features, validation, error scopes, timelines and device loss; WGSL language rules and memory layout; compute shaders beyond creating a compute pipeline and dispatching it; performance tuning; browser and runtime support tables; the WebGL 2 comparison. Other runs of the same plan cover them, so the doc names them in `## Related` by their future paths only once they exist.
- Three.js and Babylon.js: linked by path only, `knowledge/threejs/` and `knowledge/babylonjs/` (neither folder exists yet on 2026-12-16).

## Existing knowledge docs to link, not repeat

- `knowledge/webgpu/index.md`: the topic index (no docs yet).
- `knowledge/deno/fundamentals/web-platform-apis.md`: `navigator.gpu` present in Deno, `OffscreenCanvas` `"webgpu"` context.
- `knowledge/deno/releases-stability-and-support.md`: the `--unstable-webgpu` flag.
- `knowledge/deno/std-and-jsr/standard-library.md`: `@std/webgpu` (`createTextureWithData`).
- `knowledge/javascript/browser/binary-data-blobs-and-files.md`: `ArrayBuffer`, typed arrays and detaching, which `writeBuffer` and `getMappedRange` use.
- `knowledge/javascript/browser/css-and-javascript-animation.md`: `requestAnimationFrame`, the frame loop in which `getCurrentTexture()` is called.
- `knowledge/floating-point/`: the formats behind `float32` vertex and texture formats.

## Settings

- `topic: webgpu` (existing folder `knowledge/webgpu/`).
- `MODE: full-verified`, `CAP: 4` sources per profile.
- Seeds:
  - taxonomy: https://www.w3.org/TR/webgpu/ (CR Draft, 16 November 2026; very large page, search the saved text by term), https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API
  - ground-truth: https://www.w3.org/TR/webgpu/
  - practitioner: https://webgpufundamentals.org/webgpu/lessons/webgpu-fundamentals.html , https://toji.dev/webgpu-best-practices/bind-groups , https://developer.mozilla.org/en-US/docs/Web/API/GPUCanvasContext/configure
  - pitfall: none (the worker searches).
- Other sessions fetch sources at the same time: workers back off on rate limits rather than retrying hard.
- Probes: none planned. The available runtimes (`node24`, `python3`, `c`, `tsc`) have no GPU or WebGPU implementation, so code claims rest on the spec and the practitioner pages.

## Token estimate

- 4 workers at about 135k each: about 540k.
- Judge: about 80 claims at about 2,600 tokens each, about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator (reading passages, writing, scripts): about 200k.
- Expected total about 950k; worst case about 1.4M.
