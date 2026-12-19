---
schema: knowledge-doc/v1
type: concept
topic: threejs/geometry-and-materials
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGLRenderer", "lab: headless Chrome 159 and Node.js 24.22.1 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, materials, transparency, sorting, renderOrder, alphaTest, onBeforeCompile, customProgramCacheKey, needsUpdate]
derived-from: [threejs/geometry-and-materials/geometry-and-materials-deep-dive.md]
ranked-sources: true
---

# Three.js materials, recompiles and transparency

## Summary
**TL;DR:** Built-in materials range from `MeshBasicMaterial` (no lighting, cheapest) to `MeshPhysicalMaterial` (most expensive). Uniform values change freely, but settings such as `transparent`, `side`, fog or a texture's presence need a new shader program (`needsUpdate = true`). Transparent objects are sorted back to front per object, never per triangle, and an `onBeforeCompile` patch needs a `customProgramCacheKey` or differently patched materials share one program.
**Use this when:** you pick a material, toggle a material feature at runtime, fix transparent objects drawing in the wrong order, or patch a built-in shader with `onBeforeCompile`.
**Not this doc:** node materials and TSL, the recommended way to customize shaders on `WebGPURenderer` → `threejs/renderers-and-tsl/`; defaults in one table → `threejs/geometry-and-materials/geometry-materials-lights-reference.md`.

## Problem
A glass mesh shows its far side through its near side from some angles; setting `opacity: 0.5` changes nothing; turning fog on at runtime has no effect; two patched materials render identically. These come from how materials compile into programs and how the renderer orders transparent objects.

## Mental model
**Analogy:** a material is a recipe compiled into a machine (the shader program). Changing an ingredient's amount (a uniform) is free; changing which ingredients the recipe uses means building a new machine, and the factory keeps machines in a cache keyed by the recipe's description, so two recipes with the same description get the same machine.

**Artifact:** the r187 `webgl_materials_modified` example patches a `MeshNormalMaterial`: `onBeforeCompile` adds a `time` uniform and rewrites `#include <begin_vertex>`, and `customProgramCacheKey` returns `amount.toFixed(1)` under the comment "Make sure WebGLRenderer doesn't reuse a single program" ✅[^ex-modified].

## How it works
1. **Cost order.** `MeshBasicMaterial` (not affected by lights) → `MeshLambertMaterial` → `MeshPhongMaterial` (specular highlights) → `MeshStandardMaterial` → `MeshPhysicalMaterial` (Standard plus clearcoat), fastest to slowest; `MeshToonMaterial` is like Phong with a gradient map ✅[^man-materials]. `MeshStandardMaterial` is physically based (metallic-roughness) and shades per fragment ✅[^std-docs].
2. **Lambert in r187.** The materials manual says Lambert "computes lighting only at the vertices" ✅[^man-materials]; the Migration Guide's r144 entry says it shades per fragment ✅[^migration], and the r187 Lambert program has its lighting chunk (`lights_fragment_begin`) in the fragment shader, not the vertex shader ✅[^lab-node].
3. **What recompiles.** Uniform values (colors, textures, opacity) are sent every frame and GL state such as `depthTest` and `blending` can change any time; but after first render, the number and types of uniforms, the use of a texture, fog, vertex colors, morphing or the shadow map, alpha test, `transparent` and `side` need a new program via `material.needsUpdate = true`, which may cause frame-rate hitches ✅[^man-update].
4. **Draw order.** Transparent materials render after opaque objects; double-sided transparent ones take two draw calls, back faces first, unless `forceSinglePass` is true ✅[^mat-docs]. Transparent objects are sorted back to front but their triangles are not ✅[^man-transp]. `renderOrder` overrides the order, lowest first, within the opaque and transparent lists, and on a `Group` sorts its descendants together ✅[^obj-docs].
5. **Alpha test.** A pixel below the alpha threshold is not drawn at all, which works well for sharp-edged textures such as leaves ✅[^man-transp].
6. **Patching.** `onBeforeCompile(shaderobject, renderer)` runs right before compilation with the uniforms and shader source; `customProgramCacheKey()` identifies the values used there so three.js can reuse a cached program or recompile ✅[^mat-docs]. `onBeforeCompile` works only with `WebGLRenderer`; for customizing materials the docs recommend `WebGPURenderer` with node materials and TSL ✅[^mat-docs].

## Worked example
Two `MeshBasicMaterial`s whose `onBeforeCompile` multiplies the output by 0.25 and 0.75, rendered side by side in headless Chrome 159 ✅[^lab-browser].

| Variant | `renderer.info.programs` | Left red (0.25) | Right red (0.75) |
|---|---|---|---|
| No `customProgramCacheKey` | 1 | 64 | 64 (wrong: reused the 0.25 program) |
| `customProgramCacheKey = () => amount.toFixed(2)` | 2 | 64 | 191 |

64 ≈ 255 × 0.25 and 191 ≈ 255 × 0.75: without the key the second material silently gets the first one's program.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `opacity < 1` without `transparent: true` | Stays fully opaque ✅[^mat-docs] | Set `transparent: true`; after first use also `needsUpdate = true` (since r137) ✅[^migration] |
| One transparent mesh with overlapping parts | Near triangles hide far ones from some views ✅[^man-transp] | Split parts into objects, or use `alphaTest`; the manual says there is no perfect solution ✅[^man-transp] |
| Two meshes (`BackSide` + `FrontSide`) for double-sided transparency, as the manual shows ✅[^man-transp] | No longer needed for that case | The engine draws double-sided transparent materials in two passes itself ✅[^mat-docs] |
| `depthTest: false` | Also turns depth writing off | `Material` docs ✅[^mat-docs] |
| `alphaToCoverage` | Only with an MSAA context (`antialias: true`) | `Material` docs ✅[^mat-docs] |
| Flat vegetation with `DoubleSide` and transparency | Two passes for nothing | Set `forceSinglePass = true` ✅[^mat-docs] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A cheaper material (Basic, Lambert) | Less fragment work | Less realistic lighting |
| Toggling features with `needsUpdate` | Exact shader | A compile stall; emulate with dummy values instead (zero-intensity lights, white textures, zero-density fog) ✅[^man-update] |
| `alphaTest` instead of `transparent` | No sorting problem | Hard edges only |
| `onBeforeCompile` | Reuses a built-in material | String patches of internal chunks; WebGL only |

## Takeaways
- Give every `onBeforeCompile` material that bakes in a value a `customProgramCacheKey` returning that value. [rule-candidate]
- Set `transparent: true` with `opacity`, and split transparent parts into separate objects. [rule-candidate]
- Avoid toggling program-level features at runtime; set them up front.

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Material](https://threejs.org/docs/pages/Material.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 4, 6, Edge cases. [^mat-docs]
- [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1. [^std-docs]
- [Object3D](https://threejs.org/docs/pages/Object3D.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 4 (`renderOrder`). [^obj-docs]
- [examples/webgl_materials_modified.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_materials_modified.html) — three.js authors, 2026. Rank 1. Backs: Mental model. [^ex-modified]
- [Materials (manual)](https://threejs.org/manual/pages/materials.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1–2. [^man-materials]
- [How to update things (manual)](https://threejs.org/manual/pages/how-to-update-things.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 3, Trade-offs. [^man-update]
- [Transparency (manual)](https://threejs.org/manual/pages/transparency.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 4–5, Edge cases. [^man-transp]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: How it works 2 (r144), Edge cases (r137). [^migration]
- `research/threejs/lab-2026-12-16/browser/r1-r2-webgl.html` and `out/r1-r2-webgl.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: programs and pixel values with and without a cache key. [^lab-browser]
- `research/threejs/lab-2026-12-16/src/r2-source-checks.mjs` and `out/r2-source-checks.txt` — lab run, Node.js 24.22.1, three 0.187.0, 2026-12-16: where the Lambert program computes lighting. [^lab-node]
- `threejs/geometry-and-materials/geometry-and-materials-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/geometry-and-materials/lights-and-shadows.md` — what lit materials respond to.
- `threejs/renderers-and-tsl/` — node materials and TSL, the way to customize shaders on `WebGPURenderer`.
- `threejs/textures-color-and-assets/` — the textures materials sample.
