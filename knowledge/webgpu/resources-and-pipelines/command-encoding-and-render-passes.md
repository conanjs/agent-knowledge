---
schema: knowledge-doc/v1
type: concept
topic: webgpu/resources-and-pipelines
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, command-encoder, command-buffer, render-pass, compute-pass, queue-submit, loadop, storeop, encoder-state]
derived-from: [webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md]
ranked-sources: true
---

# WebGPU command encoding, render passes and submission

## Summary
**TL;DR:** WebGPU work is recorded first and run later. A `GPUCommandEncoder` records passes and copies, `finish()` turns the recording into a `GPUCommandBuffer`, and `queue.submit()` schedules it; a command buffer can be submitted only once. A render pass names its attachments (the textures it draws into) and says, per attachment, whether to load or clear it at the start and whether to store or discard the result at the end.
**Use this when:** writing a frame loop; a validation error says an encoder is "locked" or "ended", or that a command buffer was already submitted; choosing `loadOp` and `storeOp`; wondering why a draw call "did nothing" yet.
**Not this doc:** what `setPipeline()` and `setBindGroup()` refer to → `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md`; getting the canvas texture a pass draws into → `webgpu/resources-and-pipelines/configure-a-canvas-and-present.md`; what a compute pass computes → `webgpu/compute-and-performance/`.

## Problem
On a graphics processing unit (GPU) it is typically inefficient to send commands and wait for them synchronously, because that can flush the pipeline and cause bubbles; this is especially true where the GPU driver runs in a separate process from JavaScript ✅[^chrome-webgl]. WebGPU therefore separates recording from running, and that separation has rules: an encoder has states, a pass locks its encoder, a finished encoder is dead, and a submitted command buffer cannot be submitted again. Code written as if each call ran at once breaks these rules or misreads what happened.

## Mental model
**Analogy:** a restaurant order. The **command encoder** is the waiter's pad. A **pass** is one course being written down; while a course is open the waiter cannot write anything else on the pad. `finish()` tears the ticket off (the **command buffer**), and `queue.submit()` hands it to the kitchen (the **queue**), which cooks it later. A torn-off ticket is handed in once; the next order needs a new ticket. `loadOp` says whether the plate starts with what was on it or wiped to one color; `storeOp` says whether the cooked dish is kept or thrown away.

**Artifact:** one frame, recorded and submitted.
```js
function frame() {
  const encoder = device.createCommandEncoder();            // state: "open"
  const pass = encoder.beginRenderPass({                    // encoder: "locked"
    colorAttachments: [{
      view: context.getCurrentTexture().createView(),
      loadOp: 'clear', clearValue: [0.3, 0.3, 0.3, 1],
      storeOp: 'store',
    }],
  });
  pass.setPipeline(pipeline);                               // recorded, not run
  pass.draw(3);                                             // recorded, not run
  pass.end();                                               // encoder: "open" again
  device.queue.submit([encoder.finish()]);                  // encoder: "ended"; work is scheduled
}
```

## How it works
Four actors take part:
- **The command encoder** (`GPUCommandEncoder`) — its job: record commands, via `beginRenderPass()`, `beginComputePass()`, copy methods and `finish()`.
- **A pass encoder** (`GPURenderPassEncoder` or `GPUComputePassEncoder`) — its job: record the commands of one pass, via `setPipeline()`, `setBindGroup()`, `draw()` or `dispatchWorkgroups()`, and `end()`.
- **The command buffer** (`GPUCommandBuffer`) — its job: hold the finished recording.
- **The queue** (`device.queue`) — its job: accept command buffers through `submit()` and run them.

### Recording
1. GPU-side operations are not issued directly: they are encoded into command buffers through the builder-like `GPUCommandEncoder`, then later sent to the GPU with `queue.submit()` ✅[^explainer]. A command buffer is a pre-recorded list of GPU commands that can be submitted to a `GPUQueue` for execution ✅[^spec].
2. `encoder.beginRenderPass(descriptor)` returns a `GPURenderPassEncoder` and `encoder.beginComputePass()` returns a `GPUComputePassEncoder` ✅[^spec].
3. Compute and render work can both go into the same command encoder; the codelab records the compute pass before the render pass so that the render pass immediately uses the latest results of the compute pass ✅[^codelab].

### Encoder states
1. An encoder's state is `"open"` (it can encode new commands), `"locked"` (it is a `GPUCommandEncoder` and a render or compute pass is active on it) or `"ended"` (new commands can no longer be encoded) ✅[^spec].
2. A command issued in the `"locked"` state invalidates the encoder; a command issued in the `"ended"` state generates a validation error ✅[^spec].
3. `beginRenderPass()` sets the command encoder to `"locked"` ✅[^spec]. The pass's `end()` requires the pass to be `"open"` and its parent encoder to be `"locked"`, then sets the pass to `"ended"` and the parent back to `"open"` ✅[^spec].
4. `finish()` completes the recording and returns the `GPUCommandBuffer` ✅[^spec]. It requires the encoder to be valid, `"open"` and with an empty debug group stack, and sets its state to `"ended"`; once `finish()` has been called the command encoder can no longer be used ✅[^spec].

### Submission
1. `queue.submit(commandBuffers)` schedules the execution of the command buffers by the GPU on that queue ✅[^spec].
2. Every command buffer in one call must be unique; if not, a validation error is generated and each command buffer in the call is invalidated ✅[^spec].
3. For every bind group a command buffer uses, each buffer in it must be `"available"` (a mapped buffer is not) and each texture must not be destroyed ✅[^spec].
4. After a successful check, each command buffer is invalidated: a command buffer can only be submitted once. To reuse rendering commands across several submissions, the specification points to `GPURenderBundle`, an object that holds a list of commands submitted to a render pass encoder when the bundle is executed ✅[^spec].

### What a render pass descriptor says
1. `colorAttachments` is required and defines which color attachments the pass outputs to; `depthStencilAttachment` is optional and is the attachment that is output to and tested against ✅[^spec].
2. Each color attachment requires `view` (a `GPUTexture` or a `GPUTextureView`), `loadOp` and `storeOp`; `depthSlice`, `resolveTarget` and `clearValue` are optional ✅[^spec].
3. `loadOp: "load"` loads the attachment's existing value into the pass, and `"clear"` loads a clear value ✅[^spec]. `clearValue` defaults to `{r: 0, g: 0, b: 0, a: 0}` and is ignored if `loadOp` is not `"clear"` ✅[^spec].
4. `storeOp: "store"` stores the resulting value of the pass for the attachment, and `"discard"` discards it ✅[^spec].
5. A view used as an attachment must be a renderable texture view: its usage contains `RENDER_ATTACHMENT`, its dimension is `"2d"`, `"2d-array"` or `"3d"`, and it has exactly one mip level and one array layer ✅[^spec].
6. `resolveTarget` receives the resolved output when `view` is multisampled (several samples per pixel, used to smooth edges). With it, the render texture's `sampleCount` must be greater than 1 and the resolve texture's must be 1, and their formats must be equal ✅[^spec].
7. For the depth/stencil attachment: if `depthLoadOp` is `"clear"`, `depthClearValue` must be provided and must be between 0.0 and 1.0 inclusive. If the format has a depth aspect and `depthReadOnly` is false, `depthLoadOp` and `depthStoreOp` must be provided; otherwise they must not be provided ✅[^spec].

### What the pipeline must match
A render pipeline is only compatible with passes that use a view of the color target's `format` in the corresponding color attachment, and with attachment textures whose `sampleCount` matches the pipeline's multisample `count` ✅[^spec]. The bind groups it uses are checked at each draw, see `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md`.

## Worked example
The red triangle of the webgpufundamentals.org fundamentals lesson, one frame:

| Step | Call | Effect |
|---|---|---|
| 1 | `renderPassDescriptor.colorAttachments[0].view = context.getCurrentTexture().createView()` | The pass will draw into the canvas texture ✅[^wgf-fundamentals] |
| 2 | `encoder = device.createCommandEncoder()`; `pass = encoder.beginRenderPass(renderPassDescriptor)` | The descriptor's attachment has `clearValue: [0.3, 0.3, 0.3, 1]`, a semi-dark gray, `loadOp: 'clear'` (clear the texture to the clear value before drawing) and `storeOp: 'store'` (store what is drawn) ✅[^wgf-fundamentals] |
| 3 | `pass.setPipeline(pipeline)`; `pass.draw(3)` | The vertex shader picks one of three hard-coded positions (top center, bottom left, bottom right) and the fragment shader returns `1, 0, 0, 1`, which is red ✅[^wgf-fundamentals] |
| 4 | `pass.end()`; `commandBuffer = encoder.finish()` | A command buffer that represents the steps just specified ✅[^wgf-fundamentals] |
| 5 | `device.queue.submit([commandBuffer])` | The commands are executed only now: calls like `setPipeline` and `draw` only add commands to a command buffer ✅[^wgf-fundamentals] |

Result: a red triangle on a dark gray canvas. At draw time the example has no textures, no buffers and no bind groups, only a pipeline, a vertex and a fragment shader, and a render pass descriptor that targets the canvas texture ✅[^wgf-fundamentals].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A copy or a second `beginRenderPass()` on the encoder while a pass is still open | The encoder is invalidated ✅[^spec] | The encoder is `"locked"` until the pass's `end()` ✅[^spec] |
| Any command on an encoder after `finish()` | A validation error ✅[^spec] | The encoder is `"ended"` ✅[^spec] |
| The same command buffer submitted again, or listed twice in one `submit()` | A validation error ✅[^spec] | A submitted command buffer cannot be used again; more work needs another command buffer, which is why `device.queue.submit([encoder.finish()])` is a common one-liner ✅[^codelab] |
| Submitting a copy whose source buffer is still mapped | In the lab run (Dawn, Chrome's WebGPU implementation library), a `GPUValidationError`: "used in submit while mapped" ✅[^lab] | A mapped buffer must be unmapped before work using it can be submitted, see `webgpu/resources-and-pipelines/buffers-textures-and-samplers.md` |
| `clearValue` given with `loadOp: "load"` | The value is ignored ✅[^spec] | It only applies when `loadOp` is `"clear"` ✅[^spec] |
| Reading an attachment after `storeOp: "discard"` | It behaves as if it had been cleared to zero ✅[^spec] | Stated in a note; implementations are not required to perform the clear at the end of the pass ✅[^spec] |
| "A color attachment's `view` must be a `GPUTextureView`" | The codelab says render passes require a `GPUTextureView` instead of a `GPUTexture` (Google Codelabs, Rank 4) ✅[^codelab] | The specification's `view` member accepts a `GPUTexture` or a `GPUTextureView` ✅[^spec]; the codelab's form, `getCurrentTexture().createView()`, stays valid |
| Expecting a result right after `draw()` | Nothing has run yet ✅[^wgf-fundamentals] | Commands run when the command buffer is submitted to the device queue ✅[^wgf-fundamentals] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `loadOp: "clear"` | Significantly cheaper on some GPU hardware (primarily mobile), because it avoids loading data from main memory into tile-local memory; a note recommends it when the initial value does not matter ✅[^spec] | The attachment's previous contents are gone |
| `loadOp: "load"` | Draws over what is already in the attachment | The load cost above on such hardware; on other hardware the note sees no significant difference ✅[^spec] |
| One encoder for a compute pass and a render pass | The render pass uses the compute pass's latest results in the same submission ✅[^codelab] | The order of recording becomes the order of execution, so it must be right |

## Takeaways
- Build a new command encoder and command buffer for every submission; never keep a command buffer after `submit()`. [rule-candidate]
- Call `pass.end()` before any other use of the encoder, and nothing on the encoder after `finish()`. [rule-candidate]
- Use `loadOp: "clear"` unless the pass needs what is already in the attachment.
- Treat `draw()`, `dispatchWorkgroups()` and copy calls as recorded intentions: nothing has happened until `queue.submit()`.
- Give the pipeline's color target the same format, and the same sample count, as the attachment it will draw into.

## Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/` — one run of `lab.mjs` on 2026-12-16: npm package `webgpu` 0.6.2 (Dawn bindings), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on Direct3D 12; probe P7 (submit while a buffer is mapped). An observation of one implementation on one machine. [^lab]
- `webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: command buffers, encoder states, `finish()`, `submit()`, render pass descriptor, load and store operations, pipeline compatibility. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, 2026. Rank 1. Backs: commands are encoded, then submitted. [^explainer]
- [WebGPU Fundamentals](https://webgpufundamentals.org/webgpu/lessons/webgpu-fundamentals.html) — webgpufundamentals.org, living. Rank 3. Backs: Worked example; commands run at submit. [^wgf-fundamentals]
- [Your first WebGPU app](https://codelabs.developers.google.com/your-first-webgpu-app?hl=en) — Google Codelabs, living. Rank 4. Backs: compute and render in one encoder, the one-line submit, the `GPUTextureView` wording. [^codelab]
- [From WebGL to WebGPU](https://developer.chrome.com/docs/web-platform/webgpu/from-webgl-to-webgpu?hl=en) — Chrome for Developers, living. Rank 4. Backs: Problem. [^chrome-webgl]

## Related
- `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md` — the pipeline and bind groups a pass sets.
- `webgpu/resources-and-pipelines/configure-a-canvas-and-present.md` — where the attachment's canvas texture comes from and when it is shown.
- `webgpu/resources-and-pipelines/buffers-textures-and-samplers.md` — the buffers and textures that passes and copies use.
- `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md` — render pass and pipeline-state defaults in table form.
- `webgpu/model/` — the queue, timelines and how validation errors surface.
- `webgpu/compute-and-performance/` — compute passes and what submission costs.
- `webgpu/best-practices.md` — the topic's rules of thumb.
