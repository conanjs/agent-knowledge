---
schema: topic-index/v1
kind: subtopic
topic: threejs/geometry-and-materials
last-updated: 2026-12-16
---

# Three.js geometry and materials

BufferGeometry and its attributes, the built-in materials, transparency, lights, shadows and environment lighting. Written from the r187 documentation, manual and source, with behaviours run in headless Chrome 159 and Node.js 24 with three 0.187.0. Not covered: node materials and TSL (see `threejs/renderers-and-tsl/`), textures (see `threejs/textures-color-and-assets/`), instancing and batching (see `threejs/performance/`), and `LightProbe`, `IESSpotLight`, `ProjectorLight` and morph attributes.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [buffergeometry-and-attributes.md](buffergeometry-and-attributes.md) | concept | Attributes, index, groups, draw range, bounding volumes; upload once at fixed size, `needsUpdate` and `version`, update ranges, interleaving, why buffers cannot grow | verified |
| [materials-and-transparency.md](materials-and-transparency.md) | concept | Material cost order, what forces a recompile, transparency sorting per object, `renderOrder`, `alphaTest`, `onBeforeCompile` with `customProgramCacheKey` | verified |
| [lights-and-shadows.md](lights-and-shadows.md) | concept | Light types and physical units since r155, the shadow pass and shadow cameras, bias, `PCFSoftShadowMap` fallback, PMREM environment lighting | verified |
| [geometry-materials-lights-reference.md](geometry-materials-lights-reference.md) | reference | Defaults and constants of attributes, materials, `PointLight`, `LightShadow` and shadow map types | verified |
| [geometry-and-materials-deep-dive.md](geometry-and-materials-deep-dive.md) | deep-dive | Geometry, materials, lights and shadows end to end from the r187 docs, manual and source; judge PASS 4.25 | verified |

## References
- [three.js manual](https://threejs.org/manual/) — three.js authors, living. Backs: subtopic scope.

## Related
- `threejs/` — the topic index.
