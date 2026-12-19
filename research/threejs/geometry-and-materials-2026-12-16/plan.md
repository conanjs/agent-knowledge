# Plan: Three.js r187 geometry, materials, lights and shadows (deep dive)

- **Request:** V, 2026-12-16: research Three.js end to end into `knowledge/threejs/`, one run per subtopic; this run is `threejs/geometry-and-materials`.
- **Version:** three **r187** (npm `three` 0.187.0, released 2026-10-30). Every Three.js claim must hold for r187.
- **Doc:** `RUN/doc.md`, `schema: deep-dive/v1`, `topic: threejs/geometry-and-materials`, `ranked-sources: true`.
- **MODE:** `full-verified` · **CAP:** 4 sources per profile; ground-truth 6 (decided below).

## Question

How do you describe a mesh's shape and surface in Three.js r187, and light and shadow it correctly and at a known cost? That covers:
- `BufferGeometry` and `BufferAttribute`: `itemSize`, `normalized`, `usage`, `needsUpdate`, update ranges, interleaved attributes, the index, groups, the bounding box and sphere;
- the built-in materials and their relative cost;
- transparency and sorting: `transparent`, `depthWrite`, `renderOrder`, `alphaTest`, `side`;
- `onBeforeCompile` and `customProgramCacheKey`;
- lights: the types, and the physically based units since the r155 change;
- shadows: shadow cameras, `bias` and `normalBias`, map size, shadow map types, cost;
- environment lighting: `PMREMGenerator` and `scene.environment`.

## Sub-questions, one per profile

- **taxonomy:** what the parts are and what Three.js itself calls them in r187. That means `BufferGeometry`, `BufferAttribute` and its typed subclasses, `InterleavedBuffer` and `InterleavedBufferAttribute`, the index, groups, the bounding volumes, `Material` and its built-in subclasses, the light classes, `LightShadow` and its subclasses, the shadow map types, `PMREMGenerator`. For each, the exact property and constant names (`itemSize`, `normalized`, `usage` with `StaticDrawUsage` / `DynamicDrawUsage`, `updateRanges`, `addUpdateRange`, `side`, `depthWrite`, `alphaTest`, `renderOrder`, `PCFShadowMap` …). Sources: the r187 API docs and source.
- **ground-truth:** how it works and the exact values in r187.
  - Geometry: how attributes and the index reach the GPU, and when they are re-uploaded (`needsUpdate`, update ranges, `usage`). What groups do with a material array. When the bounding box and sphere are computed, and what uses them (frustum culling, raycasting).
  - Materials: what each built-in material computes, and its relative cost.
  - Transparency: how the renderer sorts opaque and transparent objects, and what `renderOrder` changes.
  - Shader hooks: what `onBeforeCompile` receives and when it runs, and why `customProgramCacheKey` is needed.
  - Lights: the light types, their units (candela, lux, nits), defaults (`intensity`, `decay`, `distance`), and what changed in r155.
  - Shadows: each `LightShadow` property with its default and meaning (`bias`, `normalBias`, `mapSize`, `radius`, `camera`), and the shadow map types.
  - Environment: what `PMREMGenerator` produces from an equirectangular map, a cube map or a scene, and what `scene.environment` applies to.

  Sources: the r187 docs and the `src/` files at tag r187. Candidates: `core/BufferGeometry.js`, `core/BufferAttribute.js`, `renderers/webgl/WebGLAttributes.js`, `renderers/webgl/WebGLRenderLists.js`, `renderers/webgl/WebGLPrograms.js`, `renderers/webgl/WebGLShadowMap.js`, `extras/PMREMGenerator.js`. Read the manual pages against the docs.
- **practitioner:** how practitioners use it in r187: worked examples with real code and results.
  - Building a custom geometry: positions, normals, UVs, an index.
  - Updating a dynamic attribute every frame with an update range.
  - An interleaved buffer.
  - Choosing a material from the material table.
  - Setting up a directional-light shadow camera to fit the scene.
  - Lighting a scene from an HDR environment through `PMREMGenerator` / `scene.environment`.
  - Patching a built-in material with `onBeforeCompile` plus `customProgramCacheKey`.

  Sources: the manual (`how-to-update-things`, `material-table`, `custom-buffergeometry`), the official examples on threejs.org, and the forum (discourse.threejs.org) only as tier B.
- **pitfall:** what goes wrong, why, and the misconceptions, each with its harm and the fix. Candidates:
  - Transparent objects sorted by object rather than by triangle.
  - `depthWrite` on transparent materials.
  - `alphaTest` versus blending.
  - `needsUpdate` forgotten, or a buffer that cannot grow after the first render.
  - Bounding volumes left stale after vertices move, which wrongly culls the mesh.
  - Shadow acne and peter-panning, and how `bias` and `normalBias` trade them off.
  - A shadow camera too large or too small.
  - Light intensities that look wrong after r155 (`useLegacyLights` / `physicallyCorrectLights` removed).
  - `onBeforeCompile` without `customProgramCacheKey`, so two materials share one program.
  - Manual pages written before r155 or before update ranges changed.

  Sources: the Migration Guide on the wiki (r155 and the other relevant entries), the manual's transparency page, the `DirectionalLight` docs, and the r187 docs where they warn.

Every worker: prefer `https://threejs.org/docs/pages/<Class>.html`, `https://github.com/mrdoob/three.js/blob/r187/src/...` and `https://threejs.org/manual/pages/<page>.html` (page list: `https://threejs.org/manual/list.json`). threejs.org and github.com/mrdoob/three.js are Rank 1 by tier B guide rule 2 (the project's own docs and repository). When a manual page disagrees with the r187 docs or source, the docs or source govern, and the manual's version is recorded as an outdated conflict for `## 6.`. Eight other sessions are fetching sources at the same time: on HTTP 429, back off and wait rather than retry hard.

## Out of scope

Each of these belongs to another run or topic, and the doc links to it instead of covering it:
- textures and color management (`threejs/textures-color-and-assets/`); the doc names `envMap` and `scene.environment`, but texture color spaces and tone mapping stay out;
- loaders, including `RGBELoader` / `HDRLoader` beyond one line in an example;
- animation and raycasting (`threejs/animation-and-interaction/`); the bounding sphere is named as raycasting's first test only if a source says so;
- node materials, TSL and `WebGPURenderer` (`threejs/renderers-and-tsl/`); this run describes `WebGLRenderer` materials;
- post-processing (`threejs/post-processing/`);
- performance tuning: instancing, batching, LOD (`threejs/performance/`), and measurement in general (`knowledge/performance/`);
- release history beyond the r155 lighting change (`threejs/releases-and-ecosystem/`).

## Already in `knowledge/` (link, do not repeat)

- `knowledge/floating-point/binary-formats.md`: binary32, which `Float32Array` attributes hold. The floating-point docs do not cover normalized integer attributes, so the doc states the Three.js `normalized` flag from its own sources.
- `knowledge/floating-point/ieee-754-deep-dive.md`: precision and rounding.
- `knowledge/javascript/browser/binary-data-blobs-and-files.md`: `ArrayBuffer` and typed arrays.
- `knowledge/performance/index.md`: measuring and profiling.
- `knowledge/threejs/index.md` and its subtopics `fundamentals/`, `textures-color-and-assets/`, `renderers-and-tsl/`, `performance/`. None has a doc yet, so the doc links them by folder path.
- `knowledge/webgpu/`: being created by another session on its own branch; the doc links it by path.

## Seeds per profile

- taxonomy (3): `https://threejs.org/docs/pages/BufferGeometry.html`, `https://threejs.org/docs/pages/BufferAttribute.html`, `https://threejs.org/docs/pages/Material.html`
- ground-truth (7): `https://threejs.org/manual/pages/custom-buffergeometry.html`, `https://threejs.org/manual/pages/materials.html`, `https://threejs.org/manual/pages/lights.html`, `https://threejs.org/manual/pages/shadows.html`, `https://threejs.org/docs/pages/LightShadow.html`, `https://threejs.org/docs/pages/PMREMGenerator.html`, `https://threejs.org/docs/pages/MeshStandardMaterial.html`
- practitioner (3): `https://threejs.org/manual/pages/material-table.html`, `https://threejs.org/manual/pages/how-to-update-things.html`, `https://threejs.org/docs/pages/InterleavedBufferAttribute.html`
- pitfall (3): `https://threejs.org/manual/pages/transparency.html`, `https://github.com/mrdoob/three.js/wiki/Migration-Guide`, `https://threejs.org/docs/pages/DirectionalLight.html`

**Decision (coordinator, 2026-12-16):** ground-truth runs at CAP 6: it keeps the r187 docs pages that cover defaults and adds one r187 `src/` file (`WebGLShadowMap.js` or `WebGLPrograms.js`); the other profiles stay at CAP 4. Approval to proceed came from the coordinator, which reads V's request of 2026-12-16 as the approval.

## Constraints

- **Probes:** no probe may import `three`: the harness container has no network and no npm packages. Behaviour claims that the sources do not settle go in the report as "lab candidates" for the caller's lab. Examples: whether a buffer can grow after the first upload, and what an update range uploads.
- **Size:** the scope is wide, and the doc is capped at 80 ✅ claims so that one judge can check them all. Each area therefore gets its core rules and one worked example, not every property.

## Token estimate

- Workers: 4 × about 135k = about 540k at CAP 4 (about 610k with ground-truth at CAP 6).
- Judge: up to 80 claims × about 2,600 tokens = about 210k a round. With one round that is about 210k, and with the worst case of 3 rounds (2 patch rounds) about 630k.
- Orchestrator (reading passages, writing, patching): about 250k.
- **Total:** about 1.0M tokens typical, about 1.5M in the worst case.
