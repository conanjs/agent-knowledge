---
schema: knowledge-doc/v1
type: how-to
topic: threejs/performance
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGLRenderer", "lab: headless Chrome 159 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, dispose, memory, gpu-memory, texture-memory, ImageBitmap, ResourceTracker, renderer-info]
derived-from: [threejs/performance/performance-deep-dive.md]
ranked-sources: true
---

# Free GPU memory in three.js when you unload a scene

## Summary
**TL;DR:** Removing an object from the scene frees nothing. Call `dispose()` on every geometry, material, texture and render target you no longer need (a material's `dispose()` does not free its textures), call `close()` on `ImageBitmap` sources, and confirm with `renderer.info.memory`.
**Use this when:** memory grows each time you load and unload a model or level, or you plan a texture budget.
**Not this doc:** reducing draw calls → `threejs/performance/draw-calls-instancing-and-batching.md`.

## Goal & prerequisites
**End state:** after unloading, `renderer.info.memory.geometries` and `.textures` return to their values before loading, give or take resources three.js keeps internally.
**Needs:** three r187 with `WebGLRenderer`; a list of the resources each loaded part owns (Step 1).

## Steps
1. **Track what you load.** The cleanup manual's `ResourceTracker` keeps a `Set` of every resource with a `dispose` method; its `track()` walks a material's values and uniforms to find textures, and its `dispose()` removes tracked objects from their parents and disposes everything. Use one tracker per loaded file to free files independently ✅[^m-cleanup].
2. **Dispose geometries.** Each geometry owns one `WebGLBuffer` per attribute, deleted only by `BufferGeometry.dispose()` ✅[^m-dispose].
3. **Dispose materials.** A program is deleted only when all the materials using it are disposed, because three.js reuses programs ✅[^m-dispose].
4. **Dispose textures separately.** Disposing a material has no effect on its textures, because one texture can serve several materials; a texture is deleted only by `Texture.dispose()` ✅[^m-dispose].
5. **Close image bitmaps.** `Texture.dispose()` cannot call `ImageBitmap.close()`, because the engine cannot know whether the bitmap is used elsewhere; call it yourself ✅[^m-dispose].
6. **Dispose render targets.** A `WebGLRenderTarget` also owns framebuffers and renderbuffers, freed only by its `dispose()` ✅[^m-dispose].
7. **Dispose instancing buffers with the mesh.** `InstancedMesh.dispose()` also disposes `instanceMatrix`, `instanceColor` and `morphTexture` when they exist ✅[^im-src].
8. **Pick the moment.** Disposing something still in use is re-created on the next frame at a performance cost, so dispose at natural breaks such as switching game levels ✅[^m-dispose]. Controls and renderers cannot be used after `dispose()`: create new ones ✅[^m-dispose].

## Verify
Read `renderer.info.memory` before loading and after disposing. In the r187 lab, one mesh with its own geometry, material and 1 × 1 texture gave these counts ✅[^lab].

| Moment | `geometries` | `textures` |
|---|---|---|
| loaded and rendered | 3 | 3 |
| removed from the scene, rendered again | 3 | 3 |
| geometry and material disposed | 2 | 3 |
| texture disposed | 2 | 2 |

Only `dispose()` lowered the counts, and the material's `dispose()` left the texture count unchanged. The counts that stay above zero come from earlier probes on the same renderer. The manual says such remainders are expected: some internal textures and geometries, for example for `material.envMap`, `scene.background` or `scene.environment`, cannot be reached by traversing the scene and are reused on the next load ✅[^m-dispose].

## Troubleshooting
- **Memory still grows after disposing.** Look for textures: they are often the part of an app that uses the most memory ✅[^m-textures], and disposing a material does not free them (Step 4).
- **A small file but a huge memory cost.** A texture takes about width × height × 4 × 1.33 bytes whatever its compression: a 157 KB JPEG of 3024 × 3761 pixels costs about 60 MB ✅[^m-textures]. Make textures smaller in dimensions, not only in file size ✅[^m-textures].
- **A stutter after disposing.** Something still in use was disposed and is being re-created, possibly with shader recompiles ✅[^m-dispose].

## Rollback
Disposal is not reversible for controls and renderers; for geometries, materials, textures and render targets, rendering them again re-creates the GPU resources ✅[^m-dispose].

## Takeaways
- `scene.remove()` frees nothing; `dispose()` frees GPU resources.
- Dispose textures yourself: materials never do it.
- Count with `renderer.info.memory` before and after.

## Verification status
- Verified: 16 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [How to dispose of objects (manual)](https://threejs.org/manual/pages/how-to-dispose-of-objects.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Steps 2–6, 8, Verify, Troubleshooting, Rollback. [^m-dispose]
- [Cleanup (manual)](https://threejs.org/manual/pages/cleanup.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Step 1. [^m-cleanup]
- [Textures (manual)](https://threejs.org/manual/pages/textures.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Troubleshooting. [^m-textures]
- [src/objects/InstancedMesh.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/objects/InstancedMesh.js) — three.js authors, 2026. Rank 1. Backs: Step 7. [^im-src]
- `research/threejs/lab-2026-12-16/browser/r7-performance.html` and `out/r7-performance.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: `info.memory` after remove and after each `dispose()`. [^lab]
- `threejs/performance/performance-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/performance/performance-reference.md` — what `renderer.info` counts.
- `threejs/textures-color-and-assets/load-a-gltf-model.md` — loading the models you later dispose.
- `performance/` — memory profiling in general.
