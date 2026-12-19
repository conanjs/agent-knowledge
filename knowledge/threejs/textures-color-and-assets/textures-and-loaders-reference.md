---
schema: knowledge-doc/v1
type: reference
topic: threejs/textures-color-and-assets
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "glTF 2.0", "lab: headless Chrome 159 and Node.js 24.22.1 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, texture, defaults, constants, wrapping, filters, mipmaps, anisotropy, Cache, gltf, glb, migration]
derived-from: [threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md]
ranked-sources: true
---

# Three.js r187 textures, loaders and glTF: defaults and rules

## Summary
**TL;DR:** The `Texture` defaults, the r187 constants, the loader and cache rules, the glTF 2.0 rules a loader enforces, and the renames that break old texture and color code, in one place.
**Use this when:** you need a default value, a constant's number, a MUST from the glTF spec, or the release that renamed something.
**Not this doc:** the reasoning behind color spaces → `threejs/textures-color-and-assets/color-management.md`; the loading steps → `threejs/textures-color-and-assets/load-a-gltf-model.md`.

## Scope
three.js r187 (npm `three` 0.187.0) and glTF 2.0. Docs pages are the live threejs.org site read on 2026-12-16; source files are cited at tag `r187`.

## Catalog
### `Texture` properties
| Property | Values | Default |
|---|---|---|
| `colorSpace` | a color-space string | `NoColorSpace` |
| `flipY` | boolean | `true` |
| `generateMipmaps` | boolean | `true` |
| `magFilter` | filter constant | `LinearFilter` |
| `minFilter` | filter constant | `LinearMipmapLinearFilter` |
| `wrapS` (U), `wrapT` (V) | `RepeatWrapping`, `ClampToEdgeWrapping`, `MirroredRepeatWrapping` | `ClampToEdgeWrapping` |
| `anisotropy` | number | `Texture.DEFAULT_ANISOTROPY`, which is 1 |
| `needsUpdate` | boolean | `false` |
| `version` | read-only: how many times `needsUpdate` was set to `true` | 0 |

Source: the `Texture` page ✅[^tex], and the r187 constructor and `needsUpdate` setter, which increments `version` ✅[^texsrc]. On a `CompressedTexture`, `flipY` and `generateMipmaps` are read-only and `false`: compressed data cannot be flipped, and its mipmaps must be embedded in the file ✅[^ctex].

### Constants (`src/constants.js`, r187)
| Group | Values |
|---|---|
| Color spaces | `NoColorSpace = ''`, `SRGBColorSpace = 'srgb'`, `LinearSRGBColorSpace = 'srgb-linear'` |
| Tone mapping | `NoToneMapping` 0, `LinearToneMapping` 1, `ReinhardToneMapping` 2, `CineonToneMapping` 3, `ACESFilmicToneMapping` 4, `CustomToneMapping` 5, `AgXToneMapping` 6, `NeutralToneMapping` 7 |
| Wrapping | `RepeatWrapping` 1000, `ClampToEdgeWrapping` 1001, `MirroredRepeatWrapping` 1002 |
| Filters | `NearestFilter` 1003, `NearestMipmapNearestFilter` 1004, `NearestMipmapLinearFilter` 1005, `LinearFilter` 1006, `LinearMipmapNearestFilter` 1007, `LinearMipmapLinearFilter` 1008; the older `MipMap` spellings remain as "legacy" aliases |

All from the r187 constants file ✅[^const].

### Sampling
- `magFilter` applies when a texel covers more than one pixel, `minFilter` when it covers less; `anisotropy` takes more samples along the densest axis, less blurry than a basic mipmap at the cost of more samples ✅[^tex]. `renderer.capabilities.getMaxAnisotropy()` returns the maximum ✅[^renderer].
- `NearestFilter` and `LinearFilter` ignore mips, so a far-away texture flickers; `LinearMipmapLinearFilter` blends 8 pixels from 2 mips ✅[^texman].
- A texture takes about width × height × 4 × 1.33 bytes of GPU memory whatever its file size: 3024 × 3761 is about 60 MB ✅[^texman]. GPU-compressed formats such as KTX2 stay compressed in GPU memory ✅[^gtbu].

### Updating
| Change | Needs |
|---|---|
| `wrapS` or `wrapT` after first use | `texture.needsUpdate = true`; the manual says other settings apply automatically ✅[^texman] |
| `DataTexture`, `DataArrayTexture`, `Data3DTexture` data ready | `needsUpdate = true` (since r136) ✅[^mig] |
| Dimensions, format or type after first use | not possible: `dispose()` and create a new texture ✅[^tex] |

In the r187 lab, a texture switched from `ClampToEdgeWrapping` to `RepeatWrapping` still sampled as clamped until `needsUpdate` was set, which raised `version` from 1 to 2 ✅[^lab-browser].

### Loaders and cache
| Item | Rule |
|---|---|
| `Cache` | Used by `FileLoader`, off by default; `THREE.Cache.enabled = true` turns it on for all loaders using it ✅[^cache] |
| `Loader.cache` | the HTTP cache mode passed to `fetch()`; it does not affect `Cache` ✅[^loader] |
| `ImageLoader`, `ImageBitmapLoader` | also read and write `Cache` in r187; `ImageLoader` keys entries `image:<url>` ✅[^lab-node] |
| `LoadingManager` | `setURLModifier()` rewrites each URL before the request; `addHandler()` maps a file-name regex to a loader ✅[^lm] |
| `KTX2Loader` | `detectSupport(renderer)` before loading; transcoder from `examples/jsm/libs/basis` by default; needs WebAssembly; call `dispose()` when done ✅[^ktx2] |
| `DRACOLoader` | one reused instance; JS or WASM decoder chosen by browser capability ✅[^draco] |

### glTF 2.0 rules (Khronos)
- Base color and emissive textures MUST hold 8-bit sRGB-encoded values; metallic-roughness MUST use a linear transfer function; normal textures are linear ✅[^spec].
- Units are meters and radians; right-handed, +Y up, the front faces +Z ✅[^spec].
- Extensions needed to load the asset MUST be listed in `extensionsRequired` ✅[^spec].
- GLB: little endian, 12-byte header (`magic`, `version`, `length`), `magic` MUST be `0x46546C67`; the JSON chunk first, padded with spaces; the binary chunk second, padded with zeros; unknown chunk types MUST be ignored ✅[^spec].

### Renames and removals (Migration Guide)
| Release | Change |
|---|---|
| r50 | textures get `flipY`, `true` by default |
| r126 | embedded ICC profiles ignored (`UNPACK_COLORSPACE_CONVERSION_WEBGL` = `NONE`) |
| r150 | `BasisTextureLoader` removed: use `.ktx2` with `KTX2Loader` |
| r152 | `outputEncoding` → `outputColorSpace`; `Texture.encoding` → `Texture.colorSpace`; `sRGBEncoding` → `SRGBColorSpace`; `LinearEncoding` → `LinearSRGBColorSpace`; `ColorManagement.enabled` true by default |
| r154 | shader chunk `encodings_fragment` → `colorspace_fragment` |
| r177 | `fromWorkingColorSpace()` → `workingToColorSpace()`; `toWorkingColorSpace()` → `colorSpaceToWorking()` |
| r180 | `RGBELoader` → `HDRLoader`; `RGBMLoader` removed |
| r184 | `FileLoader.load()` and `ImageBitmapLoader.load()` return nothing: use `onLoad` |
| r185 | `DRACOLoader.setDecoderConfig()` deprecated |

All rows from the Migration Guide, which recommends upgrading in steps of 10 releases because deprecation warnings last 10 releases ✅[^mig].

## Lookup notes
- **⚖️ Which way `wrapT` wraps.** The `Texture` page ✅[^tex] and the r187 source comment ✅[^texsrc] call `wrapT` "horizontally" (V), while the textures manual calls `wrapS` horizontal and `wrapT` vertical ✅[^texman]. All three are Rank 1; rely on the U/V mapping, not the words.
- **URL-keyed cache.** Issue #27301 (r159) reported that `FileLoader`, `ImageBitmapLoader` and `ImageLoader` shared `Cache` entries keyed by URL alone, so one URL loaded through two loaders gave a wrong result; it was closed by #31315 for r178 ✅[^i27301]. Enable `Cache` on r178 or later.

## Takeaways
- Defaults that surprise: `colorSpace` is `NoColorSpace`, `flipY` is `true`, `Cache` is off.
- After the first upload, wrap changes need `needsUpdate`, and size or format changes need a new texture.
- Upgrade old color code through the r152 renames first; most "washed out" bugs in old snippets come from there.

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Texture](https://threejs.org/docs/pages/Texture.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog, Lookup notes. [^tex]
- [src/textures/Texture.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/textures/Texture.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^texsrc]
- [CompressedTexture](https://threejs.org/docs/pages/CompressedTexture.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^ctex]
- [src/constants.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/constants.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^const]
- [Textures (manual)](https://threejs.org/manual/pages/textures.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog, Lookup notes. [^texman]
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^renderer]
- [Cache](https://threejs.org/docs/pages/Cache.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^cache]
- [Loader](https://threejs.org/docs/pages/Loader.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^loader]
- [LoadingManager](https://threejs.org/docs/pages/LoadingManager.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^lm]
- [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^ktx2]
- [DRACOLoader](https://threejs.org/docs/pages/DRACOLoader.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^draco]
- [glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) — The Khronos Group, living. Rank 1. Backs: Catalog. [^spec]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: Catalog. [^mig]
- [KHRTextureBasisu (glTF Transform)](https://gltf-transform.dev/modules/extensions/classes/KHRTextureBasisu) — glTF Transform authors, living. Rank 1. Backs: Catalog (Rank 1 for glTF Transform itself, Rank 4 for GPU texture formats in general). [^gtbu]
- [Issue #27301: Cache clobbering when loading same file through FileLoader, ImageBitmapLoader, or ImageLoader](https://github.com/mrdoob/three.js/issues/27301) — three.js issue tracker, 2023. Rank 6. Backs: Lookup notes. [^i27301]
- `research/threejs/lab-2026-12-16/browser/r3-textures.html` and `out/r3-textures.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: a wrap change with and without `needsUpdate`. [^lab-browser]
- `research/threejs/lab-2026-12-16/src/r3-color-and-loaders.mjs` and `out/r3-color-and-loaders.txt` — lab run, Node.js 24.22.1, three 0.187.0, 2026-12-16: which r187 loaders use `Cache`. [^lab-node]
- `threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/textures-color-and-assets/color-management.md` — what the color-space constants mean.
- `threejs/textures-color-and-assets/load-a-gltf-model.md` — the loaders in use.
- `threejs/performance/` — texture memory and disposal.
- `floating-point/binary-formats.md` — half-float textures.
