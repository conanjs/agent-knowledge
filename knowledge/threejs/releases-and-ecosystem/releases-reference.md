---
schema: knowledge-doc/v1
type: reference
topic: threejs/releases-and-ecosystem
status: verified
applies-to: ["three r178 to r187 (npm three 0.178.0 to 0.187.0)", "Migration Guide read 2026-12-16 (last edited 2026-12-15)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, releases, migration-guide, release-dates, exports-map, package-json, breaking-changes]
derived-from: [threejs/releases-and-ecosystem/releases-and-ecosystem-deep-dive.md]
ranked-sources: true
---

# Three.js r178–r187: release dates, package entry points and breaking changes

## Summary
**TL;DR:** The publish dates of r178 to r187, the `package.json` of r187 with its `exports` map, and the Migration Guide entries from 177 → 178 to 186 → 187, shortened, in one place.
**Use this when:** you upgrade across these releases, look up when something was renamed or removed, or check which file an import resolves to.
**Not this doc:** the release model and upgrade strategy → `threejs/releases-and-ecosystem/releases-and-upgrades.md`.

## Scope
Releases r178 to r187. Dates come from the GitHub releases API (UTC); entries come from the Migration Guide wiki as read on 2026-12-16, when it already had a 187 → 188 section that does not apply here.

## Catalog
### Release dates

| Release | Published | Release | Published |
|---|---|---|---|
| r178 | 2025-06-30 | r183 | 2026-02-20 |
| r179 | 2025-08-02 | r184 | 2026-04-16 |
| r180 | 2025-09-03 | r185 | 2026-07-01 |
| r181 | 2025-11-19 | r186 | 2026-09-24 |
| r182 | 2025-12-10 | r187 | 2026-10-30 |

All from the GitHub releases API ✅[^gh-rel].

### `package.json` at r187

| Key | Value |
|---|---|
| `name`, `version`, `type` | `three`, `0.187.0`, `module` |
| `exports["."]` | `import` → `./build/three.module.js`, `require` → `./build/three.cjs` |
| `./addons`, `./addons/*` | `./examples/jsm/Addons.js`, `./examples/jsm/*` |
| `./examples/jsm/*`, `./src/*`, `./examples/fonts/*` | the same paths in the package |
| `./webgpu`, `./tsl` | `./build/three.webgpu.js`, `./build/three.tsl.js` |
| `sideEffects` | `./src/nodes/**/*` |

All from the r187 `package.json` ✅[^pkg].

### Migration Guide entries, shortened

| Section | Main entries |
|---|---|
| 177 → 178 | `MultiplyBlending` and `SubtractiveBlending` need `premultipliedAlpha: true` |
| 178 → 179 | `Timer` moved into the core; `USDZLoader` deprecated (use `USDLoader`); `TRAAPassNode` → `TRAANode`; `reverseDepthBuffer` → `reversedDepthBuffer`; TSL `label()` → `setName()` |
| 179 → 180 | `RGBELoader` → `HDRLoader`; `RGBMLoader` removed; new `DepthOfFieldNode`; several `resolution` properties → `resolutionScale` |
| 180 → 181 | PBR indirect specular changed; `renderAsync()` and other async `WebGPURenderer` methods deprecated; `waitForGPU()` removed; `KTX2Loader.detectSupportAsync()` deprecated; TSL `PI2` → `TWO_PI`; `PassNode.setResolution()` → `setResolutionScale()` |
| 181 → 182 | `PCFSoftShadowMap` with `WebGLRenderer` deprecated (`PCFShadowMap` is soft too); `colorBufferType` → `outputBufferType` |
| 182 → 183 | `PostProcessing` → `RenderPipeline`; `Clock` deprecated (use `Timer`); `MeshPostProcessingMaterial` removed; `WebGLCubeRenderTarget` not usable with `WebGPURenderer` |
| 183 → 184 | environment-map rotation aligned with objects; new `FirstPersonControls` model; `FBXLoader` converts +Z-up to +Y-up; `FileLoader.load()` and `ImageBitmapLoader.load()` return nothing |
| 184 → 185 | `DRACOLoader.setDecoderConfig()` deprecated; `Object3D.updateWorldMatrix()` honors `matrixWorldNeedsUpdate`; `TiledLighting` removed (use `ClusteredLighting`); `Matrix3.translate()`, `scale()`, `rotate()` deprecated; TSL `directionToColor()` → `packNormalToRGB()` |
| 185 → 186 | `Object3D.dispose()` added; `Source` → `TextureSource`; `PCFSoftShadowMap` with `WebGPURenderer` removed; `SimplifyModifier.modify()` now async |
| 186 → 187 | TSL coerces operands to broader common types; PMREMs use cube render targets and `CubeUVReflectionMapping` is removed; `setViewport()` and `setScissor()` no longer scale by pixel ratio while a render target is bound; `iridescenceThicknessRange` deprecated |

All from the Migration Guide ✅[^wiki-mig]; each row keeps the main entries only, so read the guide's full section before upgrading across it.

### Rules from these sections
- A custom 3D object type with its own `dispose()` must call `super.dispose();` (185 → 186) ✅[^wiki-mig].
- Code that sets `matrixAutoUpdate = false` and writes `Object3D.matrix` directly must set `matrixWorldNeedsUpdate = true` (184 → 185) ✅[^wiki-mig].
- Since 170 → 171, `WebGPURenderer` and `NodeMaterial` modules come from `three/webgpu`, TSL from `three/tsl` ✅[^wiki-mig].

## Lookup notes
- **Global removals in r187.** The release notes remove the code deprecated in r177 ✅[^rel-r187].
- **`require("three")`.** The `require` entry still exists in r187 but is a deprecated wrapper around the ES module (`releases-and-ecosystem/install-and-import-three.md`).

## Takeaways
- Many entries in these ten sections concern `WebGPURenderer`, TSL and post-processing nodes (Catalog): check those first.
- Read every section between your release and the target, not only the last one.

## Verification status
- Verified: 7 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [GitHub releases API for mrdoob/three.js](https://api.github.com/repos/mrdoob/three.js/releases?per_page=10) — three.js authors via GitHub, 2026. Rank 1. Backs: Catalog. [^gh-rel]
- [package.json at r187](https://github.com/mrdoob/three.js/blob/r187/package.json) — three.js authors, 2026. Rank 1. Backs: Catalog. [^pkg]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (last edited 2026-12-15). Rank 1. Backs: Catalog. [^wiki-mig]
- [Release r187](https://github.com/mrdoob/three.js/releases/tag/r187) — three.js authors, 2026. Rank 1. Backs: Lookup notes. [^rel-r187]
- `threejs/releases-and-ecosystem/releases-and-ecosystem-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/releases-and-ecosystem/releases-and-upgrades.md` — how to upgrade across these sections.
- `threejs/textures-color-and-assets/textures-and-loaders-reference.md` — loader and color renames since r50.
- `threejs/post-processing/post-processing-reference.md` — post-processing renames since r105.
