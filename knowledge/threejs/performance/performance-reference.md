---
schema: knowledge-doc/v1
type: reference
topic: threejs/performance
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "WebGLRenderer; the shared Info module where stated"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, performance, renderer-info, InstancedMesh, BatchedMesh, LOD, compile, compileAsync, defaults]
derived-from: [threejs/performance/performance-deep-dive.md]
ranked-sources: true
---

# Three.js r187 performance APIs: counters, defaults and rules

## Summary
**TL;DR:** What `renderer.info` counts in `WebGLRenderer` and in the shared `Info` module, the defaults of `InstancedMesh`, `BatchedMesh` and `LOD`, the rules each one sets for your code, and the shader-compilation calls.
**Use this when:** you read `renderer.info`, size a `BatchedMesh`, or need a default or an error message.
**Not this doc:** why and when to merge, instance or batch → `threejs/performance/draw-calls-instancing-and-batching.md`.

## Scope
three.js r187 (npm `three` 0.187.0). Docs pages are the live threejs.org site read on 2026-12-16; source files are cited at tag `r187`. `WebGLRenderer` uses WebGL 2; WebGL 1 is not supported since r163 ✅[^webgl-docs].

## Catalog
### `renderer.info`
| Field | `WebGLRenderer.info` | Shared `Info` module (`src/renderers/common/Info.js`) |
|---|---|---|
| `render.calls` | draw calls per frame ✅[^webgl-docs] | render calls since the app started ✅[^info-common] |
| per-frame draw calls | `render.calls` | `render.drawCalls` ✅[^info-common] |
| programs | `programs`, an array of `WebGLProgram` ✅[^webgl-docs] | `memory.programs`, a number ✅[^info-common] |
| memory | `memory.geometries`, `memory.textures`: active counts ✅[^webgl-docs] | adds byte sizes such as `texturesSize` and `total` ✅[^info-common] |
| `autoReset` | `true`; resets at each render call ✅[^webgl-docs] | should be `false` in apps that run their own loop, which then call `reset()` once per frame ✅[^info-common] |

`WebGLRenderer.info.reset()` zeroes `calls`, `triangles`, `points` and `lines` and leaves `frame` and `memory` alone ✅[^info-src]. With several render passes per frame, the docs suggest `autoReset = false` and one `reset()` per frame ✅[^webgl-docs].

### Defaults
| Item | Value |
|---|---|
| `Object3D.frustumCulled` | `true` ✅[^obj-docs] |
| `InstancedMesh.instanceColor`, `boundingBox`, `boundingSphere` | `null` until created ✅[^im-src] |
| `InstancedMesh.instanceMatrix` | `count * 16` floats, every instance the identity matrix ✅[^im-src] |
| `BatchedMesh` `maxIndexCount` | `maxVertexCount * 2` ✅[^bm-src] |
| `BatchedMesh.perObjectFrustumCulled`, `sortObjects` | `true`, `true` ✅[^bm-src] |
| `LOD.autoUpdate`; `addLevel` `distance`, `hysteresis` | `true`; 0, 0 ✅[^lod-docs] |
| `mergeGeometries` `useGroups` | `false`; returns `null` on failure ✅[^bgu-src] |

### Rules
| API | Rule |
|---|---|
| `InstancedMesh` | set `instanceMatrix.needsUpdate` (or `instanceColor.needsUpdate`) after `setMatrixAt` (or `setColorAt`); call `computeBoundingBox()` yourself ✅[^im-src] |
| `BatchedMesh` | later geometries match the first one's index use, `itemSize` and `normalized`; recompute bounding volumes when instances change; no negative scale in `setMatrixAt` ✅[^bm-src] |
| `BatchedMesh` editing | `setGeometryAt` throws without enough reserved space; `deleteGeometry` removes its instances; `optimize()` repacks; `setInstanceCount` throws when it would drop ids in use ✅[^bm-src] |
| `LOD` | with `autoUpdate = false`, call `update(camera)` in your loop ✅[^lod-docs] |
| Inputs | three.js does not validate inputs in most cases, for performance ✅[^m-faq] |

### Shader compilation
- `compile(scene, camera, targetScene)` compiles all materials of the scene, "useful to precompile shaders before the first rendering"; configure lighting and environment first ✅[^webgl-docs].
- `compileAsync` uses `KHR_parallel_shader_compile` and resolves when the scene can render without stalling on compilation; the docs recommend it "whenever possible" ✅[^webgl-docs].
- `InspectorBase`, the base class for inspectors, can only be used with `WebGPURenderer` ✅[^inspector].

## Lookup notes
- **Same names, different meanings.** Comparing `render.calls` across `WebGLRenderer` and the shared `Info` module compares a per-frame count with a running total (Catalog).
- **`count` above the allocation.** `setMatrixAt` writes at `index * 16` with no range check, and no saved source says what happens when `InstancedMesh.count` is raised past the constructor's count ✅[^im-src]. Treat the constructor's count as a maximum.
- **The instancing example's memory panel** adds `count * 16` to the geometry's byte size, while `instanceMatrix` holds 64 bytes per instance; read it as a rough estimate ✅[^ex-instancing].

## Takeaways
- `WebGLRenderer.info.render.calls` is per frame and resets at each `render()`.
- `InstancedMesh` needs your `needsUpdate`; `BatchedMesh` sets it, but throws when full.
- Precompile with `compileAsync` to avoid a first-frame stall.

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Scope, Catalog. [^webgl-docs]
- [Info](https://threejs.org/docs/pages/Info.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^info-common]
- [src/renderers/webgl/WebGLInfo.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/webgl/WebGLInfo.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^info-src]
- [Object3D](https://threejs.org/docs/pages/Object3D.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^obj-docs]
- [src/objects/InstancedMesh.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/objects/InstancedMesh.js) — three.js authors, 2026. Rank 1. Backs: Catalog, Lookup notes. [^im-src]
- [src/objects/BatchedMesh.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/BatchedMesh.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^bm-src]
- [LOD](https://threejs.org/docs/pages/LOD.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^lod-docs]
- [examples/jsm/utils/BufferGeometryUtils.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/utils/BufferGeometryUtils.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^bgu-src]
- [FAQ (manual)](https://threejs.org/manual/pages/faq.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^m-faq]
- [InspectorBase](https://threejs.org/docs/pages/InspectorBase.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^inspector]
- [examples/webgl_instancing_performance.html at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/webgl_instancing_performance.html) — three.js authors, 2026. Rank 1. Backs: Lookup notes. [^ex-instancing]
- `threejs/performance/performance-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/performance/draw-calls-instancing-and-batching.md` — choosing between the APIs listed here.
- `threejs/performance/free-gpu-memory.md` — `dispose()` and `info.memory`.
- `threejs/renderers-and-tsl/webgpurenderer-options-and-node-slots.md` — `WebGPURenderer` options.
