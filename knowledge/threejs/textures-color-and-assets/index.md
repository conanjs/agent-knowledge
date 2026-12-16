---
schema: topic-index/v1
kind: subtopic
topic: threejs/textures-color-and-assets
last-updated: 2026-12-16
---

# Three.js textures, color and assets

Textures, color management and tone mapping, loaders, glTF 2.0 and compressed assets (Draco, Meshopt, KTX2). Written from the threejs.org docs and manual (read 2026-12-16), the r187 source, the Khronos glTF 2.0 spec and one lab run on three 0.187.0.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [color-management.md](color-management.md) | concept | sRGB in, linear working space, sRGB out; which textures to label, why hex colors need no conversion, `OutputPass` | verified |
| [load-a-gltf-model.md](load-a-gltf-model.md) | how-to | `GLTFLoader` with Draco, Meshopt and KTX2, the result object, progress, and the labels the loader sets | verified |
| [textures-and-loaders-reference.md](textures-and-loaders-reference.md) | reference | `Texture` defaults, r187 constants, update rules, loader and cache rules, glTF spec rules, renames r50–r185 | verified |
| [textures-color-and-assets-deep-dive.md](textures-color-and-assets-deep-dive.md) | deep-dive | The research deep dive; the judge failed its last round on three claims, marked ⚠️ | draft |

## References
- [three.js manual](https://threejs.org/manual/) — three.js authors, living. Backs: subtopic scope.

## Related
- `threejs/` — the topic index.
