---
schema: topic-index/v1
kind: subtopic
topic: webgpu/resources-and-pipelines
last-updated: 2026-12-16
---

# WebGPU resources and pipelines

Buffers, textures, samplers, bind groups and their layouts, render and compute pipelines, command encoding and submission, and configuring a canvas for presentation. Not covered: the WGSL language (see `webgpu/wgsl/`) and performance tuning (see `webgpu/compute-and-performance/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [buffers-textures-and-samplers.md](buffers-textures-and-samplers.md) | concept | Buffers, usage flags, mapping states and `mappedAtCreation`, queue writes, textures, views and samplers, with the alignment rules that fail validation | verified |
| [bind-groups-and-pipelines.md](bind-groups-and-pipelines.md) | concept | The `@group`/`@binding` address, bind group layouts, bind groups, pipeline layouts, render and compute pipelines, and what `layout: "auto"` generates and forbids | verified |
| [command-encoding-and-render-passes.md](command-encoding-and-render-passes.md) | concept | Command encoder states, passes, `finish()`, single-use command buffers and `queue.submit()`, render pass attachments, load and store operations | verified |
| [configure-a-canvas-and-present.md](configure-a-canvas-and-present.md) | how-to | Get the `webgpu` context, configure it with the preferred format and an alpha mode, size the canvas, and fetch the current texture every frame | verified |
| [resource-and-pipeline-defaults.md](resource-and-pipeline-defaults.md) | reference | Descriptor defaults, usage flag values and validation conditions for buffers, mapping, copies, textures, views, samplers, bindings, pipeline state, render passes and canvas configuration | verified |
| [draw-calls-and-render-state.md](draw-calls-and-render-state.md) | reference | What the four draw calls check, the indirect parameter blocks, blend factors and operations, depth-stencil defaults and rules, render bundles and occlusion queries | verified |
| [resources-and-pipelines-deep-dive.md](resources-and-pipelines-deep-dive.md) | deep-dive | From creating a resource to presenting a frame: creation graph, mapping, layout matching, encoder states, the canvas texture's life, four worked runs, pitfalls and source conflicts; synthesized into the five docs above | verified |

## References
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C, 2026. Backs: subtopic scope.

## Related
- `webgpu/learning-path.md` — where this subtopic sits in the reading order.
