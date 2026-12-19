# Plan: Three.js r187 performance (deep dive)

- Run: `research/threejs/performance-2026-12-16`
- Requested: 2026-12-16, by V
- Version: three **r187** (npm `three` 0.187.0, released 2026-10-30). Every Three.js claim must hold for r187.
- Doc: `RUN/doc.md`, `schema: deep-dive/v1`, `topic: threejs/performance` (folder exists, its index lists no docs yet)
- MODE: `full-verified` | CAP: 4 sources per profile

## Question

How do you make a Three.js r187 scene cheap to render and keep its GPU memory bounded: what costs draw calls, triangles, shader programs and GPU memory; how `renderer.info` reports them; which tools reduce each cost (geometry merging, `InstancedMesh`, `BatchedMesh`, `LOD`, frustum culling, shader precompilation, rendering on demand, the pixel ratio); and what a program must free itself (`dispose()`, `ImageBitmap.close`)?

## Sub-questions per profile

- **taxonomy**: name the parts and the r187 terms for them, from the r187 API docs and source: `WebGLRenderer.info` (`render.calls`, `render.triangles`, `render.points`, `render.lines`, `render.frame`, `memory.geometries`, `memory.textures`, `programs`, `autoReset`, `reset()`); `InstancedMesh` (`count`, `instanceMatrix`, `instanceColor`, `setMatrixAt`, `setColorAt`, `boundingBox`/`boundingSphere`, `computeBoundingSphere`); `BatchedMesh` (`addGeometry`, `addInstance`, `setMatrixAt`, `sortObjects`, `perObjectFrustumCulled`, `setCustomSort`, max vertex/index/instance counts); `LOD` (`addLevel`, `autoUpdate`, hysteresis); `Object3D.frustumCulled`; `BufferGeometryUtils.mergeGeometries`; `renderer.compile`/`compileAsync`; `dispose()` on `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget`; `setPixelRatio`; the Inspector/profiling tools Three.js ships. Must find: what each term denotes, which object owns it, and whether it is WebGL-only or shared with `WebGPURenderer`.
- **ground-truth**: the exact r187 behaviour, values and rules: what counts as one draw call and when `info` resets; the inputs `mergeGeometries` requires (same attributes, indexed or not, `useGroups`) and what it returns on failure; `InstancedMesh` update rules (`instanceMatrix.needsUpdate`, `count` vs the constructor's max, `instanceColor` creation, bounding volume and culling behaviour); `BatchedMesh` capacity, compatibility requirements of added geometries, sorting and per-object culling, and its WebGL extension needs (e.g. multi-draw) if the source states them; `LOD` level selection; what `compile`/`compileAsync` do and when programs are built and cached; what `dispose()` frees and what it does not, and the `dispose` event; what `ImageBitmap.close` frees; how `setPixelRatio` changes the drawing buffer size. Must find: the r187 doc or source line for each, with modal verbs and numbers exact.
- **practitioner**: how the project's own manual (and Rank 1–5 practitioner sources) applies these tools in real code: merging many boxes into one geometry, animated merged/morph data, rendering on demand (render only on change, `controls` `change` events, avoiding duplicate `requestAnimationFrame`), cleanup/resource tracking helpers, choosing instancing vs batching vs merging, texture memory budgets (width x height x 4 bytes, mipmaps add about a third) and capping the pixel ratio. Must find: concrete code with real inputs and outputs (counts before and after, `renderer.info` readings) usable for `## 4. Worked examples`.
- **pitfall**: what goes wrong and the false beliefs: removing an object from the scene does not free GPU memory; textures shared between materials and the order of disposal; forgetting `needsUpdate` after `setMatrixAt`; stale bounding sphere culling instances away; `count` above the allocated max; `BatchedMesh` geometry/attribute mismatches and capacity errors; `info` counts misread with `autoReset` off or with several `render()` calls per frame (e.g. post-processing); shader compile stalls on first visibility; high `devicePixelRatio` cost; manual pages that disagree with r187 docs or source (they go under `## 6.` as outdated). Must find: each misconception stated by a source, its refutation and its harm.

## Out of scope

- The render loop basics, the materials catalog, TSL, post-processing pipelines, loading glTF (only compression's effect on GPU memory, if a source states it), releases and migration: other runs of `knowledge/threejs/`.
- General measuring and profiling (percentiles, benchmarking, flame graphs, browser Web Vitals): link, do not repeat.
- The WebGPU API itself; `WebGPURenderer` internals beyond what a performance tool's r187 doc states.

## Existing docs to link (not repeat)

- `knowledge/performance/index.md`, `knowledge/performance/measurement/benchmarking-methodology.md`, `knowledge/performance/measurement/profiling-and-flame-graphs.md`, `knowledge/performance/runtime-and-client-performance.md` — general measuring and profiling, browser experience metrics.
- `knowledge/floating-point/index.md` — float precision behind matrices and attributes.
- `knowledge/webgpu/` — named by V; the folder does not exist in this clone yet: link by path only.
- `knowledge/threejs/index.md` and sibling subtopics (`fundamentals/`, `renderers-and-tsl/`, `textures-color-and-assets/`, `post-processing/`): indexes only, no docs written yet.

## Seeds per profile

- taxonomy: https://threejs.org/docs/pages/Info.html, https://threejs.org/docs/pages/InstancedMesh.html, https://threejs.org/docs/pages/BatchedMesh.html
- ground-truth: https://threejs.org/manual/pages/how-to-dispose-of-objects.html, https://threejs.org/manual/pages/optimize-lots-of-objects.html, https://threejs.org/docs/pages/LOD.html, https://threejs.org/docs/pages/WebGLRenderer.html, https://threejs.org/docs/pages/BufferGeometryUtils.html
- practitioner: https://threejs.org/manual/pages/optimize-lots-of-objects-animated.html, https://threejs.org/manual/pages/rendering-on-demand.html, https://threejs.org/manual/pages/cleanup.html
- pitfall: https://threejs.org/manual/pages/faq.html, https://github.com/mrdoob/three.js/blob/r187/src/objects/BatchedMesh.js, https://threejs.org/manual/pages/tips.html

## Rules for this run

- Source ranks: threejs.org and github.com/mrdoob/three.js are not in `source-ranks.json`: Rank 1 by tier B guide rule 2 (the project's own docs and repository). Prefer r187 API docs (`https://threejs.org/docs/pages/<Class>.html`) and r187 source (`https://github.com/mrdoob/three.js/blob/r187/...`).
- A manual page that disagrees with the r187 docs or source: the r187 docs or source govern; the manual's version goes under `## 6.` as outdated.
- No probes: the harness container has no network and no npm packages, so `three` cannot be imported. Behaviour the sources do not settle goes to the report as "lab candidates" (Node.js with three 0.187.0; Chromium for `renderer.info` counts).
- Workers are told that eight other sessions fetch sources at the same time: back off on HTTP 429, never retry hard.

## Token estimate

- 4 workers x ~135k (cap 4) = ~540k
- Judge: up to 80 claims x ~2.6k = ~210k per round; 1 to 3 rounds = ~210k to ~630k
- Orchestrator (reading passages, writing, patching): ~150k to ~250k
- Total: ~0.9M (one judge round) to ~1.4M (two patch rounds)
