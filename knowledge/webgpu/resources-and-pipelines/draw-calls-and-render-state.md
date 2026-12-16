---
schema: knowledge-doc/v1
type: reference
topic: webgpu/resources-and-pipelines
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Lab observations: Chrome 159.0.8154.59, Edge 159.0.4402.55, Firefox 162.0.1, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, draw, draw-indexed, draw-indirect, vertex-buffer, index-buffer, blending, depth-stencil, render-bundle, occlusion-query]
ranked-sources: true
---

# WebGPU draw calls, blending, depth-stencil state, render bundles and occlusion queries

## Summary
**TL;DR:** A lookup of the conditions the four draw calls check, the layout of the indirect parameter blocks, the blend factors and operations, the depth-stencil defaults and rules, what a render bundle keeps and clears, and how an occlusion query is used, with the specification's own "must".
**Use this when:** a draw call is rejected or draws nothing; you are filling an indirect buffer; a blend or depth-stencil state fails pipeline creation; a pass behaves differently after `executeBundles()`.
**Not this doc:** descriptor defaults of buffers, textures, samplers, bind groups and the render pass → `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md`; timestamp queries and when bundles pay off → `webgpu/compute-and-performance/performance.md`.

## Scope
Covers specification sections 10.3.5 (blend state), 10.3.6 (depth-stencil state), 17.2.1 (drawing), 17.2.3 (queries), 17.2.4 and 18 (bundles) and 20.3 (occlusion query) of the WebGPU W3C Candidate Recommendation Draft of 16 November 2026. A draw call is the command that tells the GPU (graphics processing unit) to run the vertex and fragment shaders over a range of vertices, like pressing "print" on a page already laid out; for example `pass.draw(3)` draws one triangle. "Invalidate this" in the specification means the encoder becomes invalid and `finish()` reports a validation error later. Not covered: rasterization state details, stencil reference and viewport commands, and the per-format capability tables (format tables are in specification section 26; this doc does not copy them).

## Catalog

### Vertex and index buffers
| Call | Condition (encoder is invalidated if unmet) |
|---|---|
| `setVertexBuffer(slot, buffer, offset, size)` | `slot` < `maxVertexBuffers`; `offset` a multiple of 4; `offset` + `size` ≤ buffer size; passing `null` removes the slot ✅[^spec] |
| `setIndexBuffer(buffer, indexFormat, offset, size)` | `size` missing means `max(0, buffer.size − offset)`; usage contains `INDEX`; `offset` a multiple of the index format's byte size (2 for `uint16`, 4 for `uint32`); `offset` + `size` ≤ buffer size ✅[^spec] |

### The four draw calls
| Call | Arguments in order | What is checked when it is encoded |
|---|---|---|
| `draw()` | `vertexCount, instanceCount, firstVertex, firstInstance` | It must be valid to draw (below); for every vertex buffer slot, with `strideCount` = `firstVertex + vertexCount` (step mode `"vertex"`) or `firstInstance + instanceCount` (step mode `"instance"`), `(strideCount − 1) × arrayStride + lastStride` ≤ bound size ✅[^spec] |
| `drawIndexed()` | `indexCount, instanceCount, firstIndex, baseVertex, firstInstance` | Valid to draw indexed (below); the same size check, but only for slots with step mode `"instance"` ✅[^spec] |
| `drawIndirect(buffer, offset)` | reads 4 unsigned 32-bit values, 16 bytes, in `draw()` order | Valid to draw; buffer usage contains `INDIRECT`; `offset` a multiple of 4; `offset` + 16 ≤ buffer size ✅[^spec] |
| `drawIndexedIndirect(buffer, offset)` | reads 5 32-bit values, 20 bytes, in `drawIndexed()` order; `baseVertex` is signed, the rest unsigned | Valid to draw indexed; buffer usage contains `INDIRECT`; `offset` a multiple of 4; `offset` + 20 ≤ buffer size ✅[^spec] |
| Indirect `firstInstance` ≠ 0 | — | Without the `"indirect-first-instance"` feature the indirect draw is treated as a no-op: no error, nothing drawn ✅[^spec] |

### "Valid to draw"
| Condition | Rule |
|---|---|
| Bind groups and immediate data | Must match the current pipeline ✅[^spec] |
| Vertex buffers | Every slot the pipeline's `vertex.buffers` lists (not `null`) must have a buffer set ✅[^spec] |
| `maxBindGroupsPlusVertexBuffers` | (highest bind group index used + 1) + (highest vertex buffer slot used + 1) must be ≤ the limit ✅[^spec] |
| Indexed draws | An index buffer must be set ✅[^spec] |
| Strip topologies | For `"line-strip"` and `"triangle-strip"`, the index format set must equal the pipeline's `primitive.stripIndexFormat` ✅[^spec] |
| Index out of range of a `"vertex"` buffer | Note: applications should never do it; an implementation may discard the whole draw or treat the read as WGSL's invalid memory reference ✅[^spec] |

### Blend state
| Item | Value or rule |
|---|---|
| `GPUBlendComponent` defaults | `operation` `"add"`, `srcFactor` `"one"`, `dstFactor` `"zero"`, which writes the source unchanged ✅[^spec] |
| `GPUBlendFactor` values | `zero`, `one`, `src`, `one-minus-src`, `src-alpha`, `one-minus-src-alpha`, `dst`, `one-minus-dst`, `dst-alpha`, `one-minus-dst-alpha`, `src-alpha-saturated`, `constant`, `one-minus-constant`, `src1`, `one-minus-src1`, `src1-alpha`, `one-minus-src1-alpha` ✅[^spec] |
| `src1…` factors | Need the `"dual-source-blending"` feature; without it pipeline creation throws `TypeError` ✅[^spec] |
| `GPUBlendOperation` values | `add`, `subtract`, `reverse-subtract`, `min`, `max`; `reverse-subtract` is dst × dstFactor − src × srcFactor ✅[^spec] |
| `"min"` or `"max"` | `srcFactor` and `dstFactor` must both be `"one"` ✅[^spec] |
| Color targets | The bytes per sample of all color target formats must be ≤ `maxColorAttachmentBytesPerSample` ✅[^spec] |

### Depth-stencil state
The defaults of `depthWriteEnabled`, `depthCompare`, the stencil masks and the depth bias members are in `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md`; this table adds the rest.

| Item | Default or rule |
|---|---|
| `stencilFront`, `stencilBack` | Default `{}`: `compare` `"always"`, `failOp`, `depthFailOp` and `passOp` `"keep"` ✅[^spec] |
| `depthBias`, `depthBiasSlopeScale`, `depthBiasClamp` | Must be 0 for the `"point-list"`, `"line-list"` and `"line-strip"` topologies ✅[^spec] |
| `GPUStencilOperation` values | `keep`, `zero`, `replace`, `invert`, `increment-clamp`, `decrement-clamp`, `increment-wrap`, `decrement-wrap` ✅[^spec] |
| `depthCompare` and stencil faces | Besides the case in the defaults doc, `depthCompare` must be provided when either face's `depthFailOp` is not `"keep"` ✅[^spec] |
| Depth writes or a non-`"always"` compare | The format must have a depth component ✅[^spec] |
| Non-default stencil faces | The format must have a stencil component ✅[^spec] |

### Render bundles
| Item | Rule |
|---|---|
| What a bundle is | A partial, limited pass encoded once and executed many times, without expiring after use like a command buffer ✅[^spec] |
| What it can record | A `GPURenderBundleEncoder` has the binding and draw commands (the same mixins as a pass); viewport, scissor, blend constant, stencil reference and occlusion queries are on `GPURenderPassEncoder` only ✅[^spec] |
| `executeBundles(bundles)` conditions | Each bundle's attachment layout must equal the pass's; a pass with read-only depth or stencil needs bundles that are read-only too ✅[^spec] |
| State after `executeBundles()` | The bundle does not inherit the pass's pipeline, bind groups, immediate data, vertex or index buffers; afterwards that state is cleared, not restored, even when zero bundles run ✅[^spec] |

### Occlusion queries
| Item | Rule |
|---|---|
| What it counts | Fragment samples that pass all per-fragment tests (scissor, sample mask, alpha to coverage, stencil, depth); non-zero means at least one passed, 0 means none ✅[^spec] |
| Set-up | `occlusionQuerySet` must be set on the render pass descriptor ✅[^spec] |
| `beginOcclusionQuery(i)` | `i` < query set `count`; index `i` not already written in this pass; no query active, so begin and end pairs cannot nest ✅[^spec] |
| Reading the result | `resolveQuerySet()` writes it into a buffer as a 64-bit unsigned integer ✅[^spec] |

## Lookup notes
- **Vertex-step buffers are not size-checked by `drawIndexed()`.** Only instance-step buffers are checked, because which vertices are read depends on index values the encoder cannot see; that is why out-of-range indices are left to the implementation ✅[^spec].
- **Call `setPipeline()` and `setBindGroup()` again after `executeBundles()`.** The pass's binding state is reset, so a later `draw()` without them fails "valid to draw" ✅[^spec].
- **Indirect draws skip the encode-time size checks.** The counts sit in a buffer that is read on the GPU, so the vertex buffer size check above is done for `draw()` but its indirect forms only check that the parameter block fits in the buffer ✅[^spec].

- **One run in three browsers agreed with these rules, with one exception.** In Chrome, Edge and Firefox: an indirect `firstInstance` of 1 drew nothing and gave no error while the same draw with 0 drew; an indirect offset of 2 was a validation error; `"min"` with `"src-alpha"` failed pipeline creation; `draw()` after `executeBundles()` without `setPipeline()` failed and passed once the pipeline was set again; a depth format without `depthWriteEnabled` failed pipeline creation ✅[^lab]. The exception: a `"src1"` factor without `"dual-source-blending"` threw `TypeError` in Chrome and Edge, as written, but Firefox reported a validation error instead ✅[^lab]; catch both when testing for the feature.
- **An occlusion result is not a sample count in practice.** A draw covering all 16 pixels of a 4×4 target gave 1 in all three browsers, and an empty query 0 ✅[^lab]; the specification promises only non-zero or zero, so test `result > 0`.

## Takeaways
- An indirect buffer needs `INDIRECT` usage, a 4-byte aligned offset, and 16 bytes (`draw`) or 20 bytes (`drawIndexed`) of parameters; keep `firstInstance` 0 unless the feature is on.
- `"min"` and `"max"` blending ignore the factors and require both to be `"one"`.
- A depth format needs `depthWriteEnabled`, and a depth test needs `depthCompare`.
- Rebind the pipeline and bind groups after every `executeBundles()`. [rule-candidate]

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: every Catalog table, Lookup notes. The saved text is `research/webgpu/resources-and-pipelines-2026-12-16/cache/5f71975aec06.txt`, sections 10.3.5, 10.3.6, 17.2.1, 17.2.3, 17.2.4, 18 and 20.3. [^spec]
- `research/webgpu/lab-browsers-2026-12-16/` — the short run `LAB_ONLY=wave2` (probes W1–W11), one run per browser on 2026-12-16: Chrome 159.0.8154.59, Edge 159.0.4402.55, Firefox 162.0.1, Windows 11 x64, Intel UHD Graphics. Observations of these versions on one machine. [^lab]

## Related
- `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md` — descriptor defaults for everything else, including the primitive state and render pass.
- `webgpu/resources-and-pipelines/command-encoding-and-render-passes.md` — encoders, passes and submission.
- `webgpu/compute-and-performance/performance.md` — when render bundles and indirect draws pay off; timestamp queries.
- `webgpu/model/limits-and-features.md` — `indirect-first-instance`, `dual-source-blending` and the limits named here.
