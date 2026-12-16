# Plan: Babylon.js performance (major 9, latest 9.40.0)

## Question
How do you make a Babylon.js 9.x scene fast and lean, and how do you measure it? Covers the "Optimize Your Scene" page end to end; `SceneOptimizer` / `SceneOptimizerOptions`; freezing and dirty-mechanism switches; instances vs thin instances vs merging; culling (frustum strategies, octrees, occlusion queries, LOD); disposal and memory footprint; measuring (`SceneInstrumentation`, `EngineInstrumentation`, Inspector statistics and Performance Profiler, `engine.getFps`).

## Sub-questions per profile
- **taxonomy**: name the parts and their official terms: optimization families on "Optimize Your Scene"; `SceneOptimizer`, `SceneOptimizerOptions`, its presets (`LowDegradationAllowed`, `ModerateDegradationAllowed`, `HighDegradationAllowed`), the built-in `SceneOptimization` subclasses and their priorities; instance kinds (`InstancedMesh`, thin instances, merged meshes); culling strategies (`MeshCullingStrategy` / `cullingStrategy` values), octree, occlusion query types, LOD; `ScenePerformancePriority` values; instrumentation classes and their counters. Must find: the exact class, enum and property names at 9.40.0.
- **ground-truth**: the exact behaviour and values from the docs and source at tag 9.40.0: what each freeze call skips and what unfreezes it; `SceneOptimizer` loop (target FPS, `trackerDuration`, step order, `onSuccessObservable`/`onFailureObservable`/`onNewOptimizationAppliedObservable`); what instances share and what they may differ in, per-instance attributes and colors, thin instance limits, picking, bounding info and `thinInstanceRefreshBoundingInfo`; `Mesh.MergeMeshes` parameters and limits; culling strategy semantics; `dispose(doNotRecurse, disposeMaterialAndTextures)` semantics for meshes, materials, textures, `scene.dispose`, `engine.dispose`; what `performancePriority` flips.
- **practitioner**: how people apply it: reducing memory usage page, octree usage, occlusion queries, LOD setups, worked examples with real inputs and outputs (draw-call counts, FPS before/after), Inspector statistics and Performance Profiler usage.
- **pitfall**: what goes wrong: cached/frozen state not updating (frozen active meshes missing new meshes, frozen materials ignoring changes), instances breaking with per-instance material changes, thin-instance bounding/picking surprises, leaks from observers/caches keeping objects alive, `getFps` misread, optimizer degrading quality unexpectedly, misconceptions with refutations and harm.

## Out of scope
Engine/scene/render-loop basics, meshes/cameras basics, materials/lights/shadows (except freezing and per-material costs), assets/animation, physics/particles specifics, GUI/WebXR, WebGPU-specific optimizations such as snapshot rendering (other runs of this topic). General performance engineering: link, do not repeat:
- `knowledge/performance/measurement/benchmarking-methodology.md`
- `knowledge/performance/measurement/profiling-and-flame-graphs.md`
- `knowledge/performance/optimization/optimization-playbook.md`
- `knowledge/performance/runtime-and-client-performance.md`
- `knowledge/javascript/best-practices/memory-and-garbage-collection.md`
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md`
Three.js: `knowledge/threejs/` by path only (does not exist yet).

## Settings
- topic: `babylonjs/performance` (folder created at synthesis)
- MODE: full-verified; CAP: 4 sources per profile
- Versions: Babylon.js 9.x, cite source at tag `9.40.0`; docs Markdown fallback github.com/BabylonJS/Documentation @ c64b40b8a26eddf61fdc54bc1aa132557689be04
- Seeds:
  - taxonomy: https://doc.babylonjs.com/features/featuresDeepDive/scene/sceneOptimizer , https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies
  - ground-truth: https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene , https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/thinInstances , https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/instances
  - practitioner: https://doc.babylonjs.com/features/featuresDeepDive/scene/reducingMemoryUsage , https://doc.babylonjs.com/features/featuresDeepDive/scene/optimizeOctrees , https://doc.babylonjs.com/features/featuresDeepDive/occlusionQueries
  - pitfall: https://doc.babylonjs.com/features/featuresDeepDive/scene/optimizeCached , https://doc.babylonjs.com/toolsAndResources/performanceProfiler
- Probes: none (no `@babylonjs/core` in the harness image); open behaviour points go to the report for the later NullEngine lab.

## Token estimate
4 workers x ~135k = ~540k; judge up to 80 claims x 2.6k = ~210k per round, up to 3 rounds worst case ~630k; orchestrator ~150k. Expected ~900k, worst case ~1.3M.
