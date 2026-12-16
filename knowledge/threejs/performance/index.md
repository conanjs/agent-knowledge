---
schema: topic-index/v1
kind: subtopic
topic: threejs/performance
last-updated: 2026-12-16
---

# Three.js performance

Draw calls, merging, instancing, batching, culling, level of detail, shader compilation and GPU memory in three.js r187. Written from the threejs.org docs and manual (read 2026-12-16), the r187 source and one lab run on three 0.187.0.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [draw-calls-instancing-and-batching.md](draw-calls-instancing-and-batching.md) | concept | Why draw calls cost, merge vs `InstancedMesh` vs `BatchedMesh`, culling and `LOD`, with lab call counts | verified |
| [free-gpu-memory.md](free-gpu-memory.md) | how-to | `dispose()` geometries, materials, textures and render targets, close bitmaps, verify with `info.memory` | verified |
| [performance-reference.md](performance-reference.md) | reference | `renderer.info` fields in both renderers, defaults, rules and errors, `compile` and `compileAsync` | verified |
| [performance-deep-dive.md](performance-deep-dive.md) | deep-dive | The research deep dive behind these docs | verified |

## References
- [three.js manual](https://threejs.org/manual/) — three.js authors, living. Backs: subtopic scope.

## Related
- `threejs/` — the topic index.
- `performance/` — measuring and profiling in general.
