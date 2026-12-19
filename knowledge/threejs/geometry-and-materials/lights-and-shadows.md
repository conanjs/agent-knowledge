---
schema: knowledge-doc/v1
type: concept
topic: threejs/geometry-and-materials
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGLRenderer", "lab: headless Chrome 159 and Node.js 24.22.1 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, lights, physical-units, candela, shadows, shadow-map, bias, pmrem, environment]
derived-from: [threejs/geometry-and-materials/geometry-and-materials-deep-dive.md]
ranked-sources: true
---

# Three.js lights, shadows and environment lighting

## Summary
**TL;DR:** Since r155 lights use physically based units (a `PointLight`'s `intensity` is candela, `decay` 2), and r187 no longer has `useLegacyLights`. Each shadow-casting light draws its casters again into a shadow map through its own shadow camera, so shadow cost grows with lights (6 faces for a point light) and quality depends on fitting that camera. An HDR environment through `PMREMGenerator` gives image-based lighting.
**Use this when:** you add lights, port intensities from code older than r155, enable or tune shadows (acne, blocky or missing shadows), or light a scene from an HDR image.
**Not this doc:** material choice → `threejs/geometry-and-materials/materials-and-transparency.md`; HDR files and color spaces → `threejs/textures-color-and-assets/`.

## Problem
Lights copied from an old example are far too dark or too bright; a rotated directional light points nowhere new; shadows are blocky, missing at the edges, or striped with acne; a `PCFSoftShadowMap` looks no softer. These come from the unit change, the target-based direction, and how the shadow pass works.

## Mental model
**Analogy:** a shadow-casting light is a second camera that photographs only depth. Whatever lies outside its photo gets no shadow; the photo has a fixed number of pixels, so the larger the area it covers, the blockier each shadow pixel.

**Artifact:** turning shadows on takes three switches ✅[^man-shadows].
```js
renderer.shadowMap.enabled = true;
light.castShadow = true;
mesh.castShadow = true; ground.receiveShadow = true;
```

## How it works
1. **Light types.** `AmbientLight` has no direction (material color × light color × intensity); `HemisphereLight` blends a sky color on up-facing surfaces to a ground color on down-facing ones; `RectAreaLight` works only with `MeshStandardMaterial` and `MeshPhysicalMaterial` ✅[^man-lights]. A `DirectionalLight` acts as if infinitely far, and its direction runs from its `position` to its `target`'s position ✅[^dl-docs].
2. **Units.** A `PointLight`'s `intensity` is in candela (default 1), `power` is in lumens and changes `intensity`, `decay` defaults to 2 and should stay there for physically correct rendering; with `distance` 0 it falls off by the inverse-square law to infinity ✅[^pl-docs]. The move went in steps: r147 default `decay` 2 for point and spot lights; r150 `physicallyCorrectLights` became `useLegacyLights = false`; r155 `useLegacyLights` false by default and deprecated ✅[^migration]. The r187 build no longer contains `useLegacyLights` at all ✅[^lab-node].
3. **Which lights cast shadows.** `DirectionalLight`, `PointLight` and `SpotLight` ✅[^man-shadows].
4. **The pass.** `renderer.shadowMap` starts with `enabled = false`, `autoUpdate = true`, `type = PCFShadowMap`; for each shadow light it draws visible meshes, lines and points that have `castShadow` (or `receiveShadow` under VSM) and, with `frustumCulled` on, intersect the shadow camera's frustum, using a depth material that copies `alphaTest`, `alphaMap` and `map` ✅[^shadowmap-src].
5. **Shadow cameras.** A `DirectionalLight` uses an `OrthographicCamera` box, and only what is inside gets shadows; a `SpotLight` uses a `PerspectiveCamera` whose fov follows `angle` ✅[^man-shadows]; a `PointLight` renders 6 cube faces ✅[^shadowmap-src].
6. **Limits.** A map larger than the maximum texture size is shrunk and the clamped value written back to `shadow.mapSize`; changing the shadow map type marks every material for recompilation ✅[^shadowmap-src].
7. **Environment.** `PMREMGenerator` turns an environment into a prefiltered, mipmapped cube render target whose levels go from mirror to roughness 1 (cube render targets since r187 ✅[^migration]); `fromEquirectangular` makes each face a quarter of the image width, rounded down to a power of two, minimum 256; `dispose()` frees the generator, not the PMREMs it returned ✅[^pmrem-docs]. Since r163 `Scene.environmentIntensity` scales `Scene.environment` ✅[^migration].

## Worked example
**Fitting a shadow camera.** In the manual's directional-light demo, a shadow camera about 30 by 30 units covers the scene well; at 100 the shadows turn blocky because the same texture is stretched over a larger area; after changing the box, the demo calls `light.shadow.camera.updateProjectionMatrix()` ✅[^man-shadows].

**`PCFSoftShadowMap` in r187.** In headless Chrome 159, setting `renderer.shadowMap.type = THREE.PCFSoftShadowMap` (2) and rendering logged "THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead." and the type read 1 (`PCFShadowMap`) afterwards ✅[^lab-browser]. The Migration Guide explains why: `PCFShadowMap` "is now soft as well" ✅[^migration].

**HDR environment.** The r187 `webgl_pmrem_equirectangular` example sets `map.mapping = THREE.EquirectangularReflectionMapping`, uses `new THREE.PMREMGenerator(renderer).fromEquirectangular(map).texture` as `scene.background` (with `backgroundBlurriness = 0.5`) and as the `envMap` of `MeshPhysicalMaterial` spheres, then disposes the generator ✅[^ex-pmrem].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Rotating a `DirectionalLight` | No effect | Direction is position → target; move the target, which must be in the scene for changes to apply ✅[^dl-docs] |
| Intensities from before r155 | Too dark or too bright | Legacy mode scaled by π internally; multiply ambient, hemisphere, directional and light-map intensities by π, give point and spot lights candela values, keep 1 unit = 1 m and `decay` 2 (forum announcement, Rank 6) ✅[^forum-r155] |
| Shadow acne at grazing angles | Striped self-shadowing | Raise `normalBias`, at the risk of distorted shadows ✅[^lightshadow-src]; with `WebGPURenderer` since r183 older bias values may need lowering ✅[^migration] |
| `VSMShadowMap` with a `PointLight` | Warning, light skipped | Not supported ✅[^shadowmap-src] |
| The shadows manual says the entire scene is drawn once per shadow light ✅[^man-shadows] | Only casters (and VSM receivers) inside each shadow frustum are drawn | r187 `WebGLShadowMap.js` ✅[^shadowmap-src] |
| The lights manual says a point light with `distance` > 0 fades linearly to it ✅[^man-lights] | Inverse-square until near the cutoff, then a smooth drop to 0 | r187 docs ✅[^pl-docs] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Many lights, one shadow-casting directional light | Rich lighting at one extra pass, the common practice ✅[^man-shadows] | Other lights cast no shadows |
| Larger `mapSize` | Sharper shadows | More memory, slower; capped by `capabilities.maxTextureSize` ✅[^man-shadows] |
| Tight shadow camera | Sharper shadows | Objects outside get none |
| Environment map (PMREM) | Realistic reflections; the docs advise always giving `MeshStandardMaterial` one ✅[^std-docs] | A render-target cube per environment |

## Takeaways
- Use physical units: candela for point and spot lights, `decay` 2, 1 unit = 1 metre. [rule-candidate]
- Fit each shadow camera to the area that needs shadows and call `updateProjectionMatrix()` after changing it. [rule-candidate]
- Replace `PCFSoftShadowMap` with `PCFShadowMap`; r187 falls back to it anyway.

## Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [PointLight](https://threejs.org/docs/pages/PointLight.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 2, Edge cases. [^pl-docs]
- [DirectionalLight](https://threejs.org/docs/pages/DirectionalLight.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1, Edge cases. [^dl-docs]
- [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Trade-offs. [^std-docs]
- [PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 7. [^pmrem-docs]
- [src/renderers/webgl/WebGLShadowMap.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLShadowMap.js) — three.js authors, 2026. Rank 1. Backs: How it works 4–6, Edge cases. [^shadowmap-src]
- [src/lights/LightShadow.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/lights/LightShadow.js) — three.js authors, 2026. Rank 1. Backs: Edge cases. [^lightshadow-src]
- [examples/webgl_pmrem_equirectangular.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_pmrem_equirectangular.html) — three.js authors, 2026. Rank 1. Backs: Worked example. [^ex-pmrem]
- [Lights (manual)](https://threejs.org/manual/pages/lights.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1, Edge cases. [^man-lights]
- [Shadows (manual)](https://threejs.org/manual/pages/shadows.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Mental model, How it works 3, 5, Worked example, Trade-offs. [^man-shadows]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: How it works 2, 7, Worked example, Edge cases. [^migration]
- [Updates to lighting in three.js r155](https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733) — three.js forum, 2023. Rank 6. Backs: Edge cases (porting intensities). [^forum-r155]
- `research/threejs/lab-2026-12-16/browser/r1-r2-webgl.html` and `out/r1-r2-webgl.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: the `PCFSoftShadowMap` warning and fallback. [^lab-browser]
- `research/threejs/lab-2026-12-16/src/r2-source-checks.mjs` and `out/r2-source-checks.txt` — lab run, Node.js 24.22.1, three 0.187.0, 2026-12-16: 0 occurrences of `useLegacyLights` in `build/three.core.js` and `build/three.module.js`. [^lab-node]
- `threejs/geometry-and-materials/geometry-and-materials-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/geometry-and-materials/geometry-materials-lights-reference.md` — light and shadow defaults in one table.
- `threejs/fundamentals/cameras-and-depth-precision.md` — the cameras that shadow cameras are.
- `threejs/performance/` — the cost of extra passes.
