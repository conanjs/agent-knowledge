---
schema: knowledge-doc/v1
type: how-to
topic: threejs/textures-color-and-assets
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "glTF 2.0", "lab: headless Chrome 159 and Node.js 24.22.1 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, gltf, glb, GLTFLoader, DRACOLoader, KTX2Loader, meshopt, LoadingManager, gltf-transform]
derived-from: [threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md]
ranked-sources: true
---

# Load a glTF model in three.js, with Draco, Meshopt and KTX2

## Summary
**TL;DR:** Import `GLTFLoader` from `three/addons/`, attach a `DRACOLoader`, a Meshopt decoder or a `KTX2Loader` (after `detectSupport(renderer)`) when the asset uses those compressions, `await loader.loadAsync(url)` and add `gltf.scene`. `GLTFLoader` labels base-color and emissive textures sRGB and turns `flipY` off for you; don't override that.
**Use this when:** you load a `.gltf` or `.glb` file, a compressed model fails to decode, or you want a loading progress bar.
**Not this doc:** why colors need labels → `threejs/textures-color-and-assets/color-management.md`; playing `gltf.animations` → `threejs/animation-and-interaction/`.

## Goal & prerequisites
**End state:** the model's default scene is in your `Scene`, with its textures in the right color spaces, compressed buffers and textures decoded.
**Needs:** three r187; the decoder files served by your app (Draco from `examples/jsm/libs/draco/`, Basis from `examples/jsm/libs/basis/`); a renderer created before KTX2 loading.

## Steps
1. **Import the addon.** `GLTFLoader` must be imported explicitly: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';` ✅[^gltfl].
2. **Attach Draco when the asset uses `KHR_draco_mesh_compression`.** The docs mark `setDRACOLoader()` as required for it ✅[^gltfl]. Create one `DRACOLoader` and reuse it, to avoid loading several decoder instances; `setDecoderPath()` takes a path or a config object, and the configuration cannot change after decoding begins ✅[^draco].
   ```js
   const loader = new GLTFLoader();
   const dracoLoader = new DRACOLoader();
   dracoLoader.setDecoderPath( '/examples/jsm/libs/draco/' );
   loader.setDRACOLoader( dracoLoader );
   const gltf = await loader.loadAsync( 'models/gltf/duck/duck.gltf' );
   scene.add( gltf.scene );
   ```
   This is the `GLTFLoader` docs example ✅[^gltfl].
3. **Attach Meshopt when the asset uses `EXT_meshopt_compression` or `KHR_meshopt_compression`.** The docs list both extensions and mark `setMeshoptDecoder()` as required ✅[^gltfl]. In r187, a file that lists the extension in `extensionsRequired` without a decoder throws "setMeshoptDecoder must be called before loading compressed files"; when the extension is only optional, the loader falls back to uncompressed buffer data ✅[^lab-node].
4. **Attach KTX2 for Basis Universal textures.** `detectSupport(renderer)` must be called before loading a texture, to pick a GPU format the hardware supports ✅[^ktx2]. On `WebGPURenderer`, `detectSupportAsync()` is deprecated since r181: call `detectSupport()` after `await renderer.init()` ✅[^mig].
   ```js
   const ktx2Loader = new KTX2Loader();
   ktx2Loader.setTranscoderPath( 'examples/jsm/libs/basis/' );
   ktx2Loader.detectSupport( renderer );
   loader.setKTX2Loader( ktx2Loader );
   ```
   The first three lines follow the `KTX2Loader` docs; `setKTX2Loader()` is the `GLTFLoader` helper for KTX2 textures ✅[^ktx2].
5. **Use the result.** `loadAsync` resolves to an object with `scene` (the default scene, a `Group`), `scenes`, `animations` (an array of `AnimationClip`), `cameras`, `asset` and `parser` ✅[^gltfl]; in the r187 lab it also had `userData` ✅[^lab-browser].
6. **Optional: one progress bar for many files.** Pass a `LoadingManager` to the loaders; it fires `onStart`, `onProgress` (per item), `onLoad` (all items) and `onError` ✅[^lm]. The textures manual drives a bar with `itemsLoaded / itemsTotal` in `onProgress` ✅[^texman].

## Verify
- Base-color and emissive maps report `colorSpace === 'srgb'`, normal and metallic-roughness maps `''` (`NoColorSpace`), and every glTF texture `flipY === false`: that is what r187 produced for a minimal glTF in headless Chrome 159 ✅[^lab-browser]. The loader sets `flipY = false` and passes `SRGBColorSpace` only for the color slots ✅[^lab-node].
- The glTF spec requires base color and emissive textures to be sRGB-encoded and the metallic-roughness texture to use a linear transfer function ✅[^spec], which is what those labels say.
- A GLB file starts with the bytes `glTF` (`magic` `0x46546C67`, little endian) ✅[^spec].

## Troubleshooting
- **"setMeshoptDecoder must be called before loading compressed files".** The asset requires Meshopt: do step 3 ✅[^lab-node].
- **Draco decoder files 404 after bundling.** In issue #26403 (2023) bundlers did not detect `DRACOLoader`'s worker and WASM files, because `setDecoderPath()` names a folder at runtime; the files had to be copied or hosted by hand. The issue was closed by #33564 in May 2026; the saved page does not say what that change does, so check that the folder is served ✅[^i26403].
- **A metal model renders black.** Check that your cleanup code did not dispose of the scene's lights, then add an environment map or lower the metalness ✅[^dark].
- **A data map looks too dark or too light.** In r187 `GLTFLoader` caches textures by image URI plus sampler ✅[^lab-node]. In the lab, four glTF images with the same data URI came back as one `Texture` object, labelled sRGB, used as base color, emissive, normal and roughness map ✅[^lab-browser]. Don't point a color slot and a data slot at the same image file.
- **`RGBELoader` is missing.** It was renamed `HDRLoader` in r180 ✅[^mig].

## Rollback
Remove the decoder you attached and load an uncompressed copy of the asset; the compressed file stays usable once the decoder path is fixed.

## Takeaways
- Attach exactly the decoders the asset's `extensionsRequired` needs: Draco, Meshopt or KTX2.
- Trust `GLTFLoader`'s color-space labels; set them yourself only for textures you load with `TextureLoader`.
- Compression shrinks the download, not the frame time: decompression happens before GPU upload, so the frame rate improves only by reducing vertex count or draw calls ✅[^gtmo].

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Steps 1–3, 5. [^gltfl]
- [DRACOLoader](https://threejs.org/docs/pages/DRACOLoader.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Step 2. [^draco]
- [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Step 4. [^ktx2]
- [LoadingManager](https://threejs.org/docs/pages/LoadingManager.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Step 6. [^lm]
- [Textures (manual)](https://threejs.org/manual/pages/textures.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Step 6. [^texman]
- [glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) — The Khronos Group, living. Rank 1. Backs: Verify. [^spec]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: Step 4 (r181), Troubleshooting (r180). [^mig]
- [EXTMeshoptCompression (glTF Transform)](https://gltf-transform.dev/modules/extensions/classes/EXTMeshoptCompression) — glTF Transform authors, living. Rank 1. Backs: Takeaways (Rank 1 for glTF Transform itself, Rank 4 for the Meshopt codec in general). [^gtmo]
- [Issue #26403: Using DRACOLoader with bundlers](https://github.com/mrdoob/three.js/issues/26403) — three.js issue tracker, 2023. Rank 6. Backs: Troubleshooting. [^i26403]
- [Loaded GLTF/GLB model always shows dark](https://discourse.threejs.org/t/loaded-gltf-glb-model-always-shows-dark/83404) — three.js forum, 2025. Rank 6. Backs: Troubleshooting. [^dark]
- `research/threejs/lab-2026-12-16/browser/r3-textures.html` and `out/r3-textures.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: texture labels, `flipY` and shared textures from a minimal glTF. [^lab-browser]
- `research/threejs/lab-2026-12-16/src/r3-color-and-loaders.mjs` and `out/r3-color-and-loaders.txt` — lab run, Node.js 24.22.1, three 0.187.0, 2026-12-16: the Meshopt error and the texture-cache key in r187 `GLTFLoader.js` (lines 1675 and 3355). [^lab-node]
- `threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/textures-color-and-assets/textures-and-loaders-reference.md` — glTF spec rules and loader options in one place.
- `threejs/textures-color-and-assets/color-management.md` — why the labels matter.
- `threejs/performance/` — disposing loaded models and texture memory.
- `javascript/browser/network-requests-in-depth.md` — `fetch` and CORS behind loaders.
