---
schema: topic-index/v1
kind: subtopic
topic: threejs/post-processing
last-updated: 2026-12-16
---

# Three.js post-processing

Render targets, `EffectComposer` for `WebGLRenderer`, `RenderPipeline` for `WebGPURenderer`, the output conversion, anti-aliasing in a chain and the pmndrs `postprocessing` library. Written from the threejs.org docs and manuals (read 2026-12-16), the r187 source, the pmndrs README and docs, and one lab run on three 0.187.0.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [post-processing-pipelines.md](post-processing-pipelines.md) | concept | The two pipelines, why the output conversion happens once, where AA fits, with lab sample counts | verified |
| [set-up-effectcomposer.md](set-up-effectcomposer.md) | how-to | Composer with optional MSAA, pass order, resizing in logical pixels, pixel-ratio changes, the `RenderPipeline` equivalent | verified |
| [post-processing-reference.md](post-processing-reference.md) | reference | `RenderTarget` options, composer and pass defaults, `RenderPipeline` rules, effect nodes, renames r105–r187, pmndrs settings | verified |
| [post-processing-deep-dive.md](post-processing-deep-dive.md) | deep-dive | The research deep dive behind these docs | verified |

## References
- [How to use post-processing (manual)](https://threejs.org/manual/pages/how-to-use-post-processing.html) — three.js authors, living. Backs: subtopic scope.

## Related
- `threejs/` — the topic index.
