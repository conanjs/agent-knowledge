# Plan: Three.js r187 textures, color management, loaders and glTF

## Question
How do textures, color management, loaders and glTF 2.0 assets work in three.js **r187** (npm `three` 0.187.0, released 2026-10-30)? What a `Texture` is and which of its settings matter (`colorSpace`, mipmaps, `minFilter`/`magFilter`, `anisotropy`, `flipY`, `wrapS`/`wrapT`, `needsUpdate`); compressed textures through KTX2/Basis Universal and `KTX2Loader`; color management (`ColorManagement`, the working color space against `renderer.outputColorSpace`, which textures are sRGB and which linear, tone mapping and exposure); the loader layer (`LoadingManager`, `Cache`, `loadAsync`); and glTF 2.0 through `GLTFLoader` with `DRACOLoader`, the Meshopt decoder and `KTX2Loader`, and what a loaded glTF gives you (scene, scenes, animations, cameras, asset, parser). Every claim must hold for r187.

## Sub-questions per profile
- **taxonomy:** name the parts and fix the terms: `Texture` and its subclasses that this run touches (`CompressedTexture`, `DataTexture`, `CanvasTexture`/`VideoTexture` only by name), the color-space constants (`SRGBColorSpace`, `LinearSRGBColorSpace`, `NoColorSpace`), "working color space" vs "output color space", the tone-mapping constants and `toneMappingExposure`, the loader classes (`Loader`, `TextureLoader`, `LoadingManager`, `Cache`), and the glTF terms (glTF vs GLB, `KHR_draco_mesh_compression`, `EXT_meshopt_compression`, `KHR_texture_basisu`, the result object `gltf`). Deliver each term with the r187 name and a Rank 1 or 3 fact behind it.
- **ground-truth:** the r187 behaviour from the API docs, source and Khronos spec: `Texture` property defaults and what each does (`colorSpace` default, `generateMipmaps`, `minFilter`/`magFilter` defaults and allowed values, `anisotropy` and `renderer.capabilities.getMaxAnisotropy()`, `flipY` default and why glTF textures set it false, wrapping constants, `needsUpdate`/`version`); `KTX2Loader` setup (`setTranscoderPath`, `detectSupport(renderer)`); `DRACOLoader` (`setDecoderPath`, `setDecoderConfig`), `GLTFLoader.setDRACOLoader`/`setKTX2Loader`/`setMeshoptDecoder`; `LoadingManager` callbacks (`onStart`, `onProgress`, `onLoad`, `onError`, `setURLModifier`, `addHandler`); `Cache.enabled` and what it stores; `Loader.loadAsync`; the `gltf` result fields; the glTF 2.0 spec rules on texture color spaces (baseColor/emissive sRGB, others linear), units, axes and the GLB container. Also `ColorManagement.enabled`, `workingColorSpace`, `renderer.outputColorSpace` default and `renderer.toneMapping`/`toneMappingExposure` defaults.
- **practitioner:** how real projects prepare and load assets in r187: compressing glTF (Draco, Meshopt, KTX2 UASTC vs ETC1S) with glTF Transform, what each choice costs and saves (download size, decode time, GPU memory), setting `colorSpace` on hand-loaded textures, loading several assets with one `LoadingManager` and a progress bar, using `loadAsync` with `Promise.all`, hosting the Draco/Basis decoder files, `CompressedTexture` limits (no mipmap generation, no `flipY`).
- **pitfall:** what goes wrong and why: washed-out or too-dark colors from a wrong `colorSpace` or a double conversion, color textures left linear or data textures (normal, roughness, metalness) marked sRGB, the r152 color-management change and the `outputEncoding`/`encoding` → `outputColorSpace`/`colorSpace` renames (from the Migration Guide), forgetting `needsUpdate`, upside-down textures from `flipY`, non-power-of-two and mipmap issues, KTX2 without `detectSupport`, decoder paths that 404, CORS errors on textures, `Cache` not being an HTTP cache, models that load but look black (no lights, no environment) or are the wrong size. Each misconception with the harm it causes and what to do instead.

## Out of scope
Geometry and materials beyond what loading needs (`threejs/geometry-and-materials/`), animation playback with `AnimationMixer` (`threejs/animation-and-interaction/`: this doc only says that `gltf.animations` holds `AnimationClip`s), renderers and TSL (`threejs/renderers-and-tsl/`), post-processing (`threejs/post-processing/`), performance tuning and texture memory budgets (`threejs/performance/`), releases and migration in general (`threejs/releases-and-ecosystem/`). Not covered: authoring tools (Blender export), image formats beyond what three.js loads, the WebGPU API.

## Existing knowledge to link, not repeat
- `knowledge/threejs/index.md` and the sibling subtopic indexes above (all still empty of docs on 2026-12-16).
- `knowledge/floating-point/binary-formats.md`: binary16 (half float) range and precision, for HDR and half-float textures.
- `knowledge/performance/optimization/caching.md`: what a cache is and hit ratio, for `THREE.Cache`.
- `knowledge/javascript/browser/network-requests-in-depth.md` and `knowledge/javascript/browser/resource-loading-windows-and-frames.md`: `fetch`, CORS and cross-origin images behind texture loading.
- `knowledge/javascript/browser/binary-data-blobs-and-files.md`: `ArrayBuffer` and `Blob`, behind GLB and KTX2 loading.
- `knowledge/performance/`: general measurement and profiling.
- `knowledge/webgpu/`: linked by path (another session is creating it on its own branch).

## Settings
- `topic:` `threejs/textures-color-and-assets`
- `MODE:` full-verified
- `CAP:` 4 sources per profile, except ground-truth at 6 (coordinator, 2026-12-16)
- Seeds:
  - taxonomy: https://threejs.org/docs/pages/Texture.html, https://threejs.org/manual/pages/color-management.html, https://threejs.org/docs/pages/GLTFLoader.html
  - ground-truth: https://threejs.org/manual/pages/textures.html, https://threejs.org/manual/pages/load-gltf.html, https://threejs.org/manual/pages/loading-3d-models.html, https://threejs.org/docs/pages/KTX2Loader.html, https://threejs.org/docs/pages/DRACOLoader.html, https://threejs.org/docs/pages/LoadingManager.html, https://threejs.org/docs/pages/Cache.html, https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
  - practitioner: https://gltf-transform.dev/, https://threejs.org/docs/pages/CompressedTexture.html, https://github.com/mrdoob/three.js/blob/r187/src/math/ColorManagement.js
  - pitfall: https://github.com/mrdoob/three.js/wiki/Migration-Guide, https://threejs.org/manual/pages/faq.html
- Ranking: threejs.org and github.com/mrdoob/three.js are Rank 1 by tier B guide rule 2 (the project's own docs and repository); the Khronos glTF 2.0 specification is Rank 1 for the format. When a manual page disagrees with the r187 docs or source, the docs or source govern and the manual's version goes under `## 6.` as outdated.
- Worker instructions: the ground-truth seed list holds 8 URLs over a cap of 6; the worker keeps the Khronos spec and the r187 docs pages that carry defaults, and swaps in r187 source (`src/textures/Texture.js`, `src/constants.js`) only where a default is not on a docs page. Eight other sessions fetch at the same time: every worker backs off on HTTP 429 rather than retrying hard.
- Probes: none. The harness container has no network and no npm packages, so no probe can import `three`; behaviour claims the sources do not settle go to the report as lab candidates.

## Token estimate
- 4 workers: 3 × about 135k (cap 4) + about 200k (ground-truth, cap 6) = about 600k.
- Judge: at most 80 claims × about 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator (reading passages, writing, scripts): about 150k.
- Total: about 960k expected, about 1.4M at worst.
