---
schema: knowledge-doc/v1
type: reference
topic: threejs/geometry-and-materials
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGLRenderer"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, defaults, bufferattribute, material, light, shadow, constants]
derived-from: [threejs/geometry-and-materials/geometry-and-materials-deep-dive.md]
ranked-sources: true
---

# Three.js geometry, material, light and shadow defaults

## Summary
**TL;DR:** The defaults and constant values of r187's buffer attributes, materials, `PointLight`, `LightShadow` and shadow map types in one place, each with its source.
**Use this when:** you need an exact default or constant while writing or reviewing Three.js code.
**Not this doc:** why they behave as they do → `threejs/geometry-and-materials/buffergeometry-and-attributes.md`, `materials-and-transparency.md`, `lights-and-shadows.md`.

## Scope
three r187 under `WebGLRenderer`, from the r187 API docs and source files at tag r187, read on 2026-12-16.

## Catalog
### Geometry

| Item | Value |
|---|---|
| `BufferAttribute(array, itemSize, normalized)` | `normalized` default `false`, integer data only; `true` maps a `Uint16Array`'s 0–65535 to 0.0–1.0 ✅[^ba-docs] |
| `BufferAttribute.usage` | default `StaticDrawUsage`; cannot change after first use ✅[^ba-docs] |
| `StaticDrawUsage` / `DynamicDrawUsage` | 35044 (specified once, used many times) / 35048 (respecified repeatedly) ✅[^consts] |
| `addUpdateRange(start, count)` | `count` is in components ✅[^ba-docs] |
| `addGroup(start, count, materialIndex)` | `start` is the first vertex (non-indexed) or index (indexed); `materialIndex` default 0 ✅[^bg-docs] |
| `setDrawRange(start, count)` | `count` is vertices (non-indexed) or indices (indexed) ✅[^bg-docs] |
| `boundingBox` / `boundingSphere` | `null` until computed; the engine computes only the sphere, when needed ✅[^bg-docs] |

### Materials

| Item | Value |
|---|---|
| `Material` | `side` `FrontSide`; `transparent` false; `depthWrite` true; `alphaTest` 0; `blending` `NormalBlending` ✅[^mat-docs] |
| `blendSrc`, `blendDst`, `blendEquation` | Only with `blending: CustomBlending` ✅[^mat-docs] |
| `MeshStandardMaterial` | `metalness` 0; `roughness` 1 (0 mirror, 1 fully diffuse) ✅[^std-docs] |

### Lights and shadows

| Item | Value |
|---|---|
| `PointLight(color, intensity, distance, decay)` | `0xffffff`, 1 cd, 0 (no limit), 2 ✅[^pl-docs] |
| `renderer.shadowMap` | `enabled` false, `autoUpdate` true, `type` `PCFShadowMap` ✅[^shadowmap-src] |
| `LightShadow` | `bias` 0 (tiny steps such as 0.0001 may help); `normalBias` 0; `radius` 1 (no effect with `BasicShadowMap`); `mapSize` (512, 512), powers of two ✅[^lightshadow-src] |
| Shadow map types | `BasicShadowMap` 0 (unfiltered, fastest); `PCFShadowMap` 1; `PCFSoftShadowMap` 2; `VSMShadowMap` 3 (all receivers also cast) ✅[^consts] |
| `PCFSoftShadowMap` on r187 `WebGLRenderer` | Warns "has been removed" and uses `PCFShadowMap` ✅[^shadowmap-src] |

## Lookup notes
- The Migration Guide dates the `PCFSoftShadowMap` deprecation to r182 ✅[^migration], while the r187 `constants.js` comment says "since r186" ✅[^consts]; either way it falls back in r187.

## Takeaways
- Look up a default here before assuming it; most surprises in this area are a default (`transparent` false, `shadowMap.enabled` false, `mapSize` 512).

## Verification status
- Verified: 17 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Geometry. [^bg-docs]
- [BufferAttribute](https://threejs.org/docs/pages/BufferAttribute.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Geometry. [^ba-docs]
- [Material](https://threejs.org/docs/pages/Material.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Materials. [^mat-docs]
- [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Materials. [^std-docs]
- [PointLight](https://threejs.org/docs/pages/PointLight.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Lights. [^pl-docs]
- [src/constants.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/constants.js) — three.js authors, 2026. Rank 1. Backs: usage and shadow constants. [^consts]
- [src/renderers/webgl/WebGLShadowMap.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLShadowMap.js) — three.js authors, 2026. Rank 1. Backs: shadow map defaults, fallback. [^shadowmap-src]
- [src/lights/LightShadow.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/lights/LightShadow.js) — three.js authors, 2026. Rank 1. Backs: `LightShadow` defaults. [^lightshadow-src]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: Lookup notes. [^migration]
- `threejs/geometry-and-materials/geometry-and-materials-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/geometry-and-materials/buffergeometry-and-attributes.md`
- `threejs/geometry-and-materials/materials-and-transparency.md`
- `threejs/geometry-and-materials/lights-and-shadows.md`
