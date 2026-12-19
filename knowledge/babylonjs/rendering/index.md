---
schema: topic-index/v1
kind: subtopic
topic: babylonjs/rendering
last-updated: 2026-12-16
---

# Babylon.js materials, lighting and shadows

How a Babylon.js 9 surface gets its look (docs read 2026-12-16, source at tag 9.40.0): the material classes (`StandardMaterial`, the PBR family, `OpenPBRMaterial`, `NodeMaterial` and the Node Material Editor), the metallic-roughness and specular-glossiness workflows, image-based lighting with `.env` and `.dds` environment textures, texture colour space per material family, the five light types, the per-material light limit and mesh assignment, light units, shadow generators with their filters, bias and depth range, and cascaded shadow maps. Not covered: texture formats and compression (KTX2, Basis Universal), sampling-mode constants, colour space for render targets, `RenderTargetTexture` beyond its role as the shadow map, what `createDefaultEnvironment` creates besides the environment texture, `PBRMaterial`'s own defaults for metallic, roughness and environment intensity, and whether a PBR material renders black with no environment texture.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [materials-and-lighting-deep-dive.md](materials-and-lighting-deep-dive.md) | deep-dive | Materials, IBL, colour space, lights, shadow maps, filters and CSM end to end, with defaults at 9.40.0 and the misconceptions the sources refute; synthesized into the two docs below | verified |
| [materials-standard-pbr-node.md](materials-standard-pbr-node.md) | concept | `StandardMaterial`, PBR, OpenPBR and node materials: workflows, renames, environment textures, texture colour space, building and loading node materials | verified |
| [lights-and-shadows.md](lights-and-shadows.md) | concept | Light types, the four-light default per material, `includedOnlyMeshes`, light units, `ShadowGenerator` filters, bias and depth range, `CascadedShadowGenerator` | verified |

## References
- [Materials](https://doc.babylonjs.com/features/featuresDeepDive/materials) — Babylon.js Documentation, living. Backs: materials scope.
- [Introduction To Lights](https://doc.babylonjs.com/features/featuresDeepDive/lights/lights_introduction) — Babylon.js Documentation, living. Backs: lights scope.
- [Shadows](https://doc.babylonjs.com/features/featuresDeepDive/lights/shadows) — Babylon.js Documentation, living. Backs: shadows scope.

## Related
- `babylonjs/index.md` — the Babylon.js topic.
- `babylonjs/backends/` — the WebGL and WebGPU engines.
- `performance/` — performance engineering in general.
