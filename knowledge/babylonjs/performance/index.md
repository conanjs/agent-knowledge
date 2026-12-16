---
schema: topic-index/v1
kind: subtopic
topic: babylonjs/performance
last-updated: 2026-12-16
---

# Babylon.js scene performance

Scene performance in Babylon.js 9 (docs read 2026-12-16, source at tag 9.40.0): freezing and the skip switches, `scene.performancePriority`, instances against thin instances against merged meshes, frustum culling strategies, selection and submesh octrees, occlusion queries, level of detail (LOD), `SceneOptimizer` with its options, presets and check loop, `dispose()` for meshes, materials and the scene, memory-footprint switches, and measuring with `EngineInstrumentation`, `SceneInstrumentation`, the Performance Profiler and `engine.getFps()`. Not covered: WebGPU-specific techniques such as snapshot rendering (see `babylonjs/backends/`); what `engine.dispose()` and `texture.dispose()` free; the Inspector's Statistics counters one by one; before-and-after frame rates for octrees, occlusion queries, LOD or the memory options; how much memory `clearCachedVertexData` and `cleanCachedTextureBuffer` save; and the behaviours the sources leave open (what a default `mesh.dispose()` leaves alive, a mesh added after `freezeActiveMeshes()`, `getFps()` before the first frame).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [performance-deep-dive.md](performance-deep-dive.md) | deep-dive | Freezing, performance priority, copies, culling, `SceneOptimizer`, disposal, memory and measuring, with the 9.40.0 source behind each default; synthesized into the three docs below | verified |
| [instances-and-thin-instances.md](instances-and-thin-instances.md) | concept | Clones, instances, thin instances and `MergeMeshes`: what each shares, per-copy values, buffers, picking, bounding info, limits and the open determinant conflict | verified |
| [freezing-culling-and-the-optimizer.md](freezing-culling-and-the-optimizer.md) | reference | Freeze and skip switches, performance priority modes, culling strategies, octrees, occlusion queries, LOD, `SceneOptimizer` options and presets, instrumentation counters and `getFps()`, with 9.40.0 defaults | verified |
| [disposal-and-memory.md](disposal-and-memory.md) | concept | What mesh, material and scene `dispose()` do at 9.40.0, batch disposal, engine-level caches and the memory switches with their costs | verified |

## References
- [Optimizing Your Scene](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene) — Babylon.js documentation, living. Backs: subtopic scope.
- [The Scene Optimizer](https://doc.babylonjs.com/features/featuresDeepDive/scene/sceneOptimizer) — Babylon.js documentation, living. Backs: subtopic scope.

## Related
- `babylonjs/index.md` — the Babylon.js topic.
- `babylonjs/backends/` — WebGL and WebGPU engines, including snapshot rendering.
- `performance/` — performance engineering in general.
