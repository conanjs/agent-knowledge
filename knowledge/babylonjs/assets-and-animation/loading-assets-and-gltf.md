---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/assets-and-animation
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0)", "doc.babylonjs.com as fetched 2026-12-16", "glTF 2.0 specification, version 2.0.1"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/assets-and-animation/assets-and-animation-deep-dive.md]
tags: [babylonjs, gltf, glb, scene-loader, loaders, asset-container, instantiate-models, assets-manager, handedness, draco, meshopt, ktx2]
ranked-sources: true
---

# Loading assets and glTF models in Babylon.js 9

## Summary
**TL;DR:** Babylon.js loads its own `.babylon` format without a plugin; every other file type needs a loader plugin ✅[^18], registered before any load, preferably with `registerBuiltInLoaders()` ✅[^1]. In 9.x you load with module-level functions such as `LoadAssetContainerAsync` and `ImportMeshAsync`; the `SceneLoader` class is `@deprecated` in their favour but will remain available ✅[^2]. A loaded glTF (GL Transmission Format) model hangs under a loader-made `__root__` node that carries the handedness conversion ✅[^3], and the glTF loader starts its first animation unless `animationStartMode` says otherwise ✅[^4].
**Use this when:** you load glTF, GLB (binary glTF) or other model files into a Babylon.js 9 scene, reuse one loaded model many times, configure the glTF loader or its decoders, or debug a model that does not load, loads mirrored, or animates on its own.
**Not this doc:** playing, blending and retargeting animations, skeletons and morph targets → `babylonjs/assets-and-animation/animation-skeletons-and-morphs.md`; instances and thin instances as a performance tool → `babylonjs/performance/instances-and-thin-instances.md`; the full investigation with every source → `babylonjs/assets-and-animation/assets-and-animation-deep-dive.md`.

## Problem
Loading a model looks like one call, but each default hides a surprise:
- Installing `@babylonjs/loaders` is not enough: importers must be registered before the scene loader functions can be used ✅[^1], and with no plugin for the file's extension the loader logs "Unable to find a plugin to load … files" and falls back to other plugins ✅[^2].
- A model that looks mirrored tempts you to add an axis flip, but the loader already converts glTF to the scene's handedness, so a second flip mirrors it again ✅[^3][^17].
- `result.meshes[0]` is not your first mesh but the loader-added `__root__` node ✅[^3].
- `instantiateModelsToScene()` sounds like it makes instances, but by default it clones every mesh ✅[^7].
- Draco, meshopt and KTX2 (Khronos Texture 2.0) decoders are fetched from the Babylon CDN (content delivery network) by default, which the docs warn can raise GDPR (General Data Protection Regulation) concerns or CSP (Content Security Policy) violations ✅[^3].

## Mental model
**Analogy:** loading is a customs office for a shipment from abroad. The loader plugin is the officer who knows that country's paperwork (one officer per file type, and none is on duty until registered). The officer unpacks the crate and converts its measurements to local units: here, glTF's right-handed axes to the scene's handedness, done once on a single pallet, `__root__`. An `AssetContainer` is the bonded warehouse: the goods are in the building (linked to the scene) but not on the shop floor until `addAllToScene()`. `instantiateModelsToScene()` is a copier that makes more of what is in the warehouse without ordering a new shipment.

**Artifact:** the path of one `.glb` and where the result ends up.

```text
registerBuiltInLoaders()            once, before any load
        │
LoadAssetContainerAsync("hero.glb", scene, { pluginOptions: { gltf: {...} } })
        │  extension ".glb" → glTF plugin (a factory)
        ▼
GLTFFileLoader built from options.pluginOptions.gltf  (one per load)
        │
        ▼
AssetContainer  (linked to the scene, not rendered)
   └─ __root__   left-handed scene: rotationQuaternion [0, 1, 0, 0], scaling [1, 1, -1]
       └─ authored glTF nodes, meshes, skeletons, animation groups
        │
        ├─ container.addAllToScene()            → the objects join the scene
        └─ container.instantiateModelsToScene() → a new copy each call
```

## How it works

### From a load call to scene objects
Four actors take part:
- **Your code** — its job: register loaders and call a load function, via `registerBuiltInLoaders()` and the module-level functions.
- **The scene loader** — its job: pick a plugin for the file, via the extension, a `pluginExtension` option or the server's `Content-Type`.
- **The plugin** — its job: turn the file into scene objects, via a loader instance it creates for this load.
- **The web server** — its job: serve the file, and answer a `HEAD` request when the loader has to ask for the file's type.

1. **Your code → registry.** Importers must be registered before the scene loader functions can be used ✅[^1]:
   - dynamically, with `registerBuiltInLoaders()` from `@babylonjs/loaders/dynamic`, which registers all supported loaders but downloads an importer only when a model of that type is first loaded (the docs' preferred way) ✅[^1];
   - statically, with `import "@babylonjs/loaders"`, which puts every loader in your main bundle and which the docs call not recommended; the UMD (Universal Module Definition) package supports only this way ✅[^1].
   Plugins exist for `.gltf` (also used for `.glb`), `.usd`/`.usda`/`.usdc`/`.usdz`, `.obj`, `.stl`, and `.ply`/`.compressed.ply`/`.splat`/`.spz` ✅[^1]. `RegisterSceneLoaderPlugin` stores a plugin under each of its file extensions; the lower-case `registerSceneLoaderPlugin` is `@deprecated` in its favour ✅[^2].
2. **Scene loader (local): plugin choice.** It looks up the plugin registered for the file's extension. With none, it logs "Unable to find a plugin to load … files. Trying to use .babylon default plugin." ✅[^2]
3. **Scene loader → web server (network).** Only when no plugin matched and the URL (web address) is not a `blob:` URL, it sends a `HEAD` request and uses a plugin registered for the response's `Content-Type`; if none matches, it falls back to the `.babylon` plugin ✅[^2]. Loading from a string that is not glTF data, you must name the loader with the `pluginExtension` option ✅[^1].
4. **Scene loader → plugin (local).**
   - Only plugins that provide a factory receive options, and a factory plugin is instantiated once per load operation ✅[^2].
   - A plugin set to `enabled: false` in `pluginOptions` makes the load throw an error ✅[^2].
   - The glTF plugin is such a factory: it builds a `GLTFFileLoader` from the options under the `gltf` key ✅[^4].
5. **Plugin → scene or container.** The function you called decides where the objects go (next section).

### The five load functions
All five are imported from `@babylonjs/core/Loading/sceneLoader` ✅[^1]. Their `source` is a string (a file name, a URL or `data:` content), a `File` or an `ArrayBufferView` ✅[^2].

| Call (9.40.0) | Where the objects go | Resolves to |
|---|---|---|
| `ImportMeshAsync(source, scene, options?)` | the meshes are added to `scene` ✅[^1] | `ISceneLoaderAsyncResult` (meshes, particle systems, skeletons, animation groups, transform nodes, geometries …) ✅[^2] |
| `AppendSceneAsync(source, scene, options?)` | every asset is added to `scene` ✅[^1] | nothing (`void`) ✅[^2] |
| `LoadSceneAsync(source, engine, options?)` | a new scene made from `engine`, disposed again if loading fails ✅[^2] | `Scene` ✅[^2] |
| `LoadAssetContainerAsync(source, scene, options?)` | an `AssetContainer`, not the scene ✅[^1] | `AssetContainer` ✅[^2] |
| `ImportAnimationsAsync(source, scene, options?)` | loaded into a container, its animations merged into `scene`, then the container disposed ✅[^2] | nothing (`void`) ✅[^2] |

- **Shared options:** `rootUrl`, `onProgress`, `pluginExtension`, `name` and `pluginOptions` ✅[^2].
- **Extra options:** `ImportMeshAsync` adds `meshNames`, where an empty string means all meshes; `ImportAnimationsAsync` adds `overwriteAnimations`, `animationGroupLoadingMode` and `targetConverter`, which by default finds the target node by name ✅[^2].
- **Deprecated names:** the `SceneLoader` class is `@deprecated` in favour of these functions but will remain available ✅[^2]; the docs call it legacy, replaced because the functions tree-shake better and take loader options simply ✅[^1]. The lower-camel names (`loadSceneAsync` …) are `@deprecated` aliases of the PascalCase functions ✅[^2].

### glTF loader options
Options for one load go under `pluginOptions.gltf`, and options for one glTF extension under `pluginOptions.gltf.extensionOptions`; to disable an extension on load, set its `enabled` option to `false` there ✅[^1][^3]. To change defaults globally you override the properties of `GLTFLoaderDefaultOptions` ✅[^4].

| Option | Default at 9.40.0 | What it controls |
|---|---|---|
| `animationStartMode` | `FIRST` | which animations start after loading: `NONE`, `FIRST` or `ALL` ✅[^4] |
| `coordinateSystemMode` | `AUTO` | `AUTO` converts to the scene's current handedness; `FORCE_RIGHT_HANDED` sets `useRightHandedSystem` on the scene ✅[^4] |
| `customRootNode` | not set: a root is created | replaces the automatic root node; `null` creates no root ✅[^4] |
| `createInstances` | `true` | instances when several glTF nodes point to the same glTF mesh ✅[^4] |
| `loadSkins`, `loadMorphTargets`, `loadNodeAnimations` | `true` | whether those parts load ✅[^4] |
| `skipMaterials` | `false` | when true, no material defined in the file is loaded ✅[^4] |
| `targetFps` | `60` | the frame rate that the seconds-based glTF animations are converted to ✅[^4] |
| `useMaxMorphTargetInfluencers` | `true` | compile the morph shader once for all targets (trade-off in the animation doc) ✅[^4] |
| `useRangeRequests` | `false` | HTTP (Hypertext Transfer Protocol) range requests for binary glTF; enabling it disables offline support and the glTF validator ✅[^4] |

### What a glTF becomes
- **glTF conventions:** glTF is right-handed, with +Y up, +Z forward and -X right, and an asset's front faces +Z; distances are in meters and angles in radians ✅[^5].
- **`__root__`:** the loader adds a `__root__` node to hold every glTF and GLB model. In Babylon.js's default left-handed scenes the coordinate conversion is applied to this root; in a right-handed scene none is needed ✅[^3].
  - With the default `AUTO` mode in a left-handed scene, `__root__` gets `rotationQuaternion` `[0, 1, 0, 0]` and scaling `[1, 1, -1]`; in a right-handed scene its `rotationQuaternion` stays `null` ✅[^3].
  - Set `scene.useRightHandedSystem` before loading, and do not mirror the imported meshes a second time. `loadedMeshes[0]` is `__root__` and `loadedMeshes[1]` the first loaded mesh ✅[^3].
- **Animations:** glTF animations are defined in seconds and the loader targets them to `targetFps` ✅[^4]; glTF 2.0 can animate only node transforms and morph target weights ✅[^5].
- **Compressed data:** Draco (`KHR_mesh_draco_compression`, handled by `DracoDecoder`), meshopt (`EXT_meshopt_compression`, `MeshoptCompression`) and KTX2 or Basis Universal textures (`KHR_texture_basisu`, `KhronosTextureContainer2`) are decompressed at load time. By default Babylon.js downloads the decoders from the Babylon CDN and runs them in web workers if available ✅[^3]. The docs recommend hosting the decoders yourself, by URL configuration or by injecting the decoder modules; meshopt does not yet support injection ✅[^3].

### Containers, copies and the AssetsManager
- **`AssetContainer`:** a pool of entities that stay linked to the scene but are not taken into account. It is filled by loading or by hand; `addAllToScene()` and `removeAllFromScene()` move its contents in and out of the scene, and `moveAllFromScene()` (with an optional `KeepAssets` list) moves hand-made assets into it ✅[^6].
- **`instantiateModelsToScene(nameFunction?, cloneMaterials = false, options?)`** duplicates a container's models without reloading the file ✅[^6]:
  - it instances or clones meshes, and always clones skeletons and animation groups ✅[^7];
  - `options.doNotInstantiate` (a boolean or a per-node function) defaults to `true`, so meshes are cloned unless you pass `false` ✅[^7];
  - transform nodes, skinned meshes and meshes with no vertices are never instanced ✅[^7];
  - `options.predicate` filters which nodes, skeletons and animation groups are duplicated ✅[^7];
  - without a `nameFunction`, copies are named `instance of <name>` or `Clone of <name>`; with one, each copy is renamed to `nameFunction(<name>)` ✅[^7];
  - each animation group is cloned with a target converter that returns the new copy of each target, or the original target when there is none ✅[^7];
  - materials are shared unless `cloneMaterials` is true, and the returned entries list `rootNodes`, `skeletons` and `animationGroups`; `entries.dispose()` removes that set again ✅[^6].
- **`AssetsManager`:** runs a list of tasks (mesh, text file, binary file, image, texture …), each with `onSuccess` and `onError` callbacks, and shows a loading screen by default ✅[^8].

## Worked example
A crowd of three soldiers from one file. Assume `soldier.glb` holds a skinned mesh `Body` with a skeleton `Rig`, a static mesh `Helmet`, and one animation `Walk`. The code below is illustrative and was not run; each result line follows from the cited rule.

```ts
registerBuiltInLoaders();
const c = await LoadAssetContainerAsync("soldier.glb", scene, {
  pluginOptions: { gltf: { animationStartMode: GLTFLoaderAnimationStartMode.NONE } },
});
const crowd = [0, 1, 2].map((i) =>
  c.instantiateModelsToScene((n) => `s${i}_${n}`, false, { doNotInstantiate: false }));
```

| Object in the file | Copy for `i = 1` | Instance or clone | Why |
|---|---|---|---|
| `Helmet` | `s1_Helmet` | instance | `doNotInstantiate: false` and the mesh has vertices and no skeleton ✅[^7] |
| `Body` | `s1_Body` | clone | skinned meshes are never instanced ✅[^7] |
| `Rig` | `s1_Rig` | clone | skeletons are always cloned ✅[^7] |
| `Walk` | `s1_Walk` | clone, targeting the `s1_` copies | groups are cloned with a target converter ✅[^7] |

Nothing plays after the load, because `NONE` starts no animation ✅[^4]; `crowd[1].animationGroups[0].start(true)` then walks soldier 1 only, and `crowd[1].dispose()` removes that soldier's root nodes, skeleton and group again ✅[^6]. Without the third argument every mesh, `Helmet` included, would be a clone ✅[^7].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `@babylonjs/loaders` installed, nothing registered | The loader warns "Unable to find a plugin to load … files", tries a plugin for the response's `Content-Type` (URLs that are not `blob:`), then the `.babylon` plugin ✅[^2] | A file type needs its plugin registered before the load functions can be used ✅[^1]; call `registerBuiltInLoaders()` once at startup |
| Model looks mirrored | Adding an axis flip mirrors it twice | Exporters convert the content tool's axes to glTF and the loader converts glTF to the scene's handedness; the export guide says not to add another flip by default ✅[^17]. Choose `useRightHandedSystem` before loading instead ✅[^3] |
| `__root__.rotationQuaternion` is `null` | Rotations are not lost | A `null` quaternion means the node uses Euler rotation; if you need a quaternion, initialize it only when absent, preserving any existing rotation ✅[^3] |
| `instantiateModelsToScene` with two arguments | Every mesh is cloned | `doNotInstantiate` defaults to `true` ✅[^7]. The Asset Containers guide documents only `nameFunction` and `cloneMaterials` ✅[^6]; the `options` argument appears only in the source |
| A GLB's animation starts by itself | The first animation plays after loading | `animationStartMode` defaults to `FIRST` ✅[^4]. A 2024 forum answer said glTF options have to be nested under `pluginOptions.gltf` (`animationStartMode: GLTFLoaderAnimationStartMode.NONE`), and offered `animationGroupLoadingMode: Stop` for `importAnimationsAsync` as an alternative ✅[^21] |
| `animationGroupLoadingMode: Stop` to prevent autostart | The new file's animation still starts | At 9.40.0 that mode is read only when `overwriteAnimations` is false (it defaults to true), and `Stop` stops the groups already in the scene before the new file loads ✅[^2]; autostart is governed by `animationStartMode` ✅[^4] |
| Decoders left on the default CDN | Requests to the Babylon CDN and web workers at load time | The docs warn of GDPR concerns or CSP violations and recommend self-hosting ✅[^3]; the CDN as a whole should not be used in production ✅[^1] |
| Repeated container import and dispose on 5.x (historical) | In 2023 a user reported memory growing until it leaked ✅[^20] | The forum answer named leaking morph target managers from glTF-loaded containers, running animations leaking when removed from the scene, and new retention sites in observables; it said pull request (PR) #13616 should fix them, and a later post said the fix was not in 5.50.1 but would ship in the next version ✅[^20] |
| ⚖️ open conflict: how many `AssetsManager` task types | Side A (Rank 1): the guide says there are 7 types of tasks ✅[^8]. Side B (Rank 1, same page): it then documents eight task classes, Mesh, TextFile, BinaryFile, Image, Texture, CubeTexture, HDRCubeTexture and EquiRectangularCubeTexture ✅[^8] | The page contradicts itself and no other saved source settles it |

## Takeaways
- Call `registerBuiltInLoaders()` once at startup, before the first load. [rule-candidate]
- Use the module-level load functions, not the deprecated `SceneLoader` class, in new 9.x code. [rule-candidate]
- Set the scene's handedness before loading and never add a second axis flip to a glTF model. [rule-candidate]
- Treat `result.meshes[0]` as the `__root__` node; your first mesh is `meshes[1]`.
- Pass `doNotInstantiate: false` when you want real instances from `instantiateModelsToScene`; skinned meshes stay clones regardless.
- Set `animationStartMode` under `pluginOptions.gltf` when a model must not animate on load.
- Self-host the Draco, meshopt and KTX2 decoders in production. [rule-candidate]

## Verification status
- Verified: 92 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Loading Any File Type](https://doc.babylonjs.com/features/featuresDeepDive/importers/loadingFileTypes) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: plugin list, registration rules, CDN warning, `pluginExtension`, where each load function puts objects, extension options, `SceneLoader` as legacy. [^1]
- [sceneLoader.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Loading/sceneLoader.ts) — Babylon.js source, 2026. Rank 1. Backs: load-function signatures, results, options, plugin fallback and `HEAD` request, factories, deprecations, `animationGroupLoadingMode`. [^2]
- [glTF File Loader Plugin](https://doc.babylonjs.com/features/featuresDeepDive/importers/glTF) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `__root__`, handedness, decoders and self-hosting, disabling extensions. [^3]
- [glTFFileLoader.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/loaders/src/glTF/glTFFileLoader.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: glTF loader options and defaults, `customRootNode`, `GLTFLoaderDefaultOptions`, the plugin factory. [^4]
- [glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) — The Khronos Group, version 2.0.1, 2021. Rank 1. Backs: coordinate system and units, animation targets. [^5]
- [Asset Containers](https://doc.babylonjs.com/features/featuresDeepDive/importers/assetContainers) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: container model, add, remove and move, the documented parameters, entries and `entries.dispose()`. [^6]
- [assetContainer.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/assetContainer.ts) — Babylon.js source, 2026. Rank 1. Backs: `instantiateModelsToScene` options, instancing and cloning rules, names, group cloning. [^7]
- [Asset Manager](https://doc.babylonjs.com/features/featuresDeepDive/importers/assetManager) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: tasks, callbacks, loading screen, task count. [^8]
- [Exporting to glTF from DCC tools](https://doc.babylonjs.com/preparingArtForBabylon/dccToGltf) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: no extra axis flip. [^17]
- [Importing Assets](https://doc.babylonjs.com/features/featuresDeepDive/importers) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `.babylon` needs no plugin; other types do. [^18]
- [AssetContainer memory leak?](https://forum.babylonjs.com/t/assetcontainer-memory-leak/38843) — Babylon.js forum, 2023. Rank 6. Backs: Edge cases, the historical 5.x leak causes and fix. [^20]
- [How to turn off animation autostart with new gltf loader options](https://forum.babylonjs.com/t/how-to-turn-off-animation-autostart-with-new-gltf-loader-options/54225) — Babylon.js forum, 2024. Rank 6. Backs: Edge cases, `pluginOptions.gltf` nesting and the `animationGroupLoadingMode` alternative. [^21]
- `babylonjs/assets-and-animation/assets-and-animation-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/assets-and-animation/animation-skeletons-and-morphs.md` — playing and blending the animations a model brings, skeletons and morph targets.
- `babylonjs/assets-and-animation/assets-and-animation-deep-dive.md` — the full investigation.
- `babylonjs/performance/instances-and-thin-instances.md` — instances, thin instances and clones as a performance choice.
- `knowledge/javascript/browser/binary-data-blobs-and-files.md` — `File`, `ArrayBuffer` views and `blob:` URLs, the other forms a load `source` can take.
