---
schema: deep-dive/v1
topic: babylonjs/assets-and-animation
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0)", "doc.babylonjs.com as fetched 2026-12-16", "glTF 2.0 specification, version 2.0.1"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: babylonjs/assets-and-animation/loading-assets-and-gltf.md, on: 2026-12-16 }
  - { path: babylonjs/assets-and-animation/animation-skeletons-and-morphs.md, on: 2026-12-16 }
tags: [babylonjs, gltf, glb, scene-loader, asset-container, assets-manager, animation, animation-group, blending, skeleton, bones, skinning, morph-targets, retargeting]
ranked-sources: true
---

# Babylon.js 9.x asset loading and animation

## Summary
**TL;DR:** In Babylon.js 9.x you load models with module-level functions such as `LoadAssetContainerAsync` and `ImportMeshAsync`. The older `SceneLoader` class is `@deprecated` but still available. Before any load you register the file loaders, preferably with `registerBuiltInLoaders()`. A loaded glTF hangs under a loader-made `__root__` node that converts glTF's right-handed axes to the scene's handedness. Its first animation starts on its own unless you change `animationStartMode`. Animation is built from `Animation` objects (one property each, keyed by frame), played as `Animatable`s or bundled into `AnimationGroup`s, and mixed by weights, blending or additive layers. Skinning and morph targets have limits: by default 4 bone influences per vertex (8 at most), and on WebGL2 morph targets are stored in textures (whether a 16-attribute warning still applies there is open, see §6).
**Use this when:** you load glTF/GLB or other model files into a Babylon.js 9 scene, reuse one loaded model many times, play, blend or retarget animations, or debug a model that loads mirrored, does not load, or animates wrongly.
**Depth:**
- the load functions and what each returns;
- loader registration and options, and glTF-specific behaviour (`__root__`, handedness, decoders, loader defaults);
- `AssetContainer`, instancing versus cloning, and `AssetsManager`;
- the `Animation` model, loop modes, easing, `beginAnimation`, `AnimationGroup`, weights, blending, additive animation and retargeting;
- skinning and morph-target limits, exporting from content tools to glTF, and the misconceptions behind common failures.

Not covered: the in-engine glTF serializer (`GLTF2Export`) and the full list of built-in glTF extensions, for which no source was saved.

## 1. Mental model

**The problem.** A 3D file (glTF, OBJ, STL …) is data written by another tool, in that tool's conventions. A Babylon.js scene needs live objects: meshes, skeletons, materials and animation groups. Loading is the translation step. Animation is changing properties over time, and there are two main ways to do it: change an object's properties during the rendering cycle yourself, or use the `Animation` method ✅[^19].

**The thesis.** Babylon.js loads `.babylon` files without a plugin; every other file type needs a loader plugin ✅[^18]. Loading either adds the objects to the scene at once or returns them in an `AssetContainer`, whose assets are linked to the scene but not taken into account until added ✅[^1] ✅[^6]. Animation is data plus a performance of it. An `Animation` describes one property's changes: its rate, type, looping and key values. The running performance of a target is the animatable object ✅[^9].

**Analogy.** Think of a theatre:
- **The loader** is the stage crew. It unpacks a touring company's crates (the file) and refits the sets for this stage, whose floor plan is mirrored (the `__root__` node's handedness conversion).
- **An `AssetContainer`** is the wings: the actors are in the building but not on stage, and `addAllToScene()` walks them on.
- **An `Animation`** is one line of the script for one actor's property, and **an `Animatable`** is one actual performance of that line.
- **An `AnimationGroup`** is a scene of the play, cueing many actors together.

**Example.** §4.1 loads `hero.glb` once with `LoadAssetContainerAsync` and places three copies of it with `instantiateModelsToScene()`.

**Scope.** Babylon.js 9.x (the source is read at tag 9.40.0) and the glTF 2.0 format. Rendering, materials, the engine and performance tuning are covered elsewhere (see Related).

## 2. Concept architecture

- **Load functions:** `ImportMeshAsync`, `LoadSceneAsync`, `AppendSceneAsync`, `ImportAnimationsAsync` and `LoadAssetContainerAsync` are module-level functions, imported from `@babylonjs/core/Loading/sceneLoader`. The `SceneLoader` class is `@deprecated` in their favour but will remain available ✅[^1] ✅[^2].
- **Loader plugins:** each one turns a file type into scene objects. Plugins exist for `.gltf` (also used for `.glb`), `.usd`/`.usda`/`.usdc`/`.usdz`, `.obj`, `.stl`, and `.ply`/`.compressed.ply`/`.splat`/`.spz` ✅[^1]. `RegisterSceneLoaderPlugin` registers a plugin under each of its file extensions ✅[^2].
- **`AssetContainer`:** a pool of entities. It can be filled by loading or by hand, added to or removed from the scene as a whole, and used as a template for duplicates ✅[^6].
- **`AssetsManager`:** runs a list of tasks (mesh, text file, binary file, image, texture …), each with `onSuccess` and `onError` callbacks. It shows a loading screen by default ✅[^8].
- **Animation objects:**
  - `scene.beginAnimation` and `scene.beginDirectAnimation` return an `Animatable`, with which you change the animation's state ✅[^10];
  - an `AnimationGroup` links animations and meshes so they play, pause and stop together. `addTargetedAnimation` links each animation to its mesh ✅[^12].
- **Deformation:**
  - a skeleton is applied to a mesh through `mesh.skeleton`, and skinning binds vertices to bones through per-vertex bone-index and bone-weight data;
  - morph targets are used through a `MorphTargetManager` assigned to the mesh, each `MorphTarget` having an `influence` ✅[^15] ✅[^16].

## 3. How it works

### 3.1 From a file to scene objects
1. **Registration.** Importers must be registered before the scene loader functions can be used. You register them either dynamically with `registerBuiltInLoaders()` from `@babylonjs/loaders/dynamic`, or statically with `import "@babylonjs/loaders"`. The UMD (Universal Module Definition) package does not support the dynamic way ✅[^1].
2. **Plugin choice.** With no plugin registered for the file's extension, the loader logs "Unable to find a plugin to load … files. Trying to use .babylon default plugin." For a URL that is not a `blob:` URL it then sends a HEAD request and uses a plugin registered for the response's Content-Type. Only if none matches does it fall back to the `.babylon` plugin ✅[^2].
3. **Options.** Only plugins that provide a factory receive options, and a factory plugin is instantiated once per load operation. A plugin set to `enabled: false` in `pluginOptions` makes the load throw an error. The glTF plugin is such a factory: it builds a `GLTFFileLoader` from the options under the `gltf` key ✅[^2] ✅[^4].
4. **Result.**
   - `LoadSceneAsync` creates a new scene from an engine and disposes it if loading fails.
   - `AppendSceneAsync` resolves to nothing.
   - `ImportAnimationsAsync` loads the file into an asset container, merges its animations into the scene, then disposes the container.

   All three behaviours are in the 9.40.0 source ✅[^2].

### 3.2 What a glTF becomes
- **glTF axes:** glTF uses a right-handed coordinate system, with +Y up, +Z forward and -X right, and the front of an asset faces +Z. Linear distances are in meters and angles in radians ✅[^5].
- **`__root__` and handedness:** a `__root__` node is added to hold every glTF and GLB model.
  - In Babylon.js's default left-handed scenes, the loader applies the coordinate conversion to this root.
  - With the default `AUTO` mode in a left-handed scene, `__root__` gets `rotationQuaternion` `[0, 1, 0, 0]` and scaling `[1, 1, -1]`.
  - In a right-handed scene no conversion is needed, and `rotationQuaternion` stays `null` ✅[^3].
- **`customRootNode`:** this option replaces the automatically created root node. Passing `null` creates no root node ✅[^4].
- **Animation time:** glTF animations are defined in seconds, and the loader targets them to `targetFps` (default 60) ✅[^4]. glTF 2.0 itself supports animating only node transforms and morph target weights ✅[^5].
- **Compressed data:** Draco (`KHR_mesh_draco_compression`, handled by `DracoDecoder`), meshopt (`EXT_meshopt_compression`, `MeshoptCompression`) and KTX2/Basis (`KHR_texture_basisu`, `KhronosTextureContainer2`) need decompression at load time. By default Babylon downloads the decoder files from the Babylon CDN (content delivery network) and uses web workers, if available, to run them ✅[^3].

### 3.3 Duplicating a loaded model
`instantiateModelsToScene(nameFunction?, cloneMaterials = false, options?)` instantiates or clones meshes into the scene, and clones (never instances) skeletons and animation groups. Its `options.doNotInstantiate` (a boolean or a per-node function) defaults to `true`, and its `options.predicate` filters which nodes, skeletons and animation groups are duplicated at all ✅[^7].

Transform nodes, skinned meshes and meshes with no vertices are never instanced. Without a `nameFunction`, a mesh that can be instanced becomes `instance of <name>` and a cloned one `Clone of <name>`; with one, each copy is renamed to `nameFunction(<name>)`. Each animation group is cloned with a target converter that returns the new copy of each target, or the original target when there is none ✅[^7].

### 3.4 Playing animations
- **Keys and rate:** an `Animation`'s key frames are an array of `{ frame, value }` objects set with `setKeys`. Its frames per second are independent of the scene's rendering frames per second ✅[^10].
- **Starting:**
  - `scene.beginAnimation(target, from, to)` starts every animation in `target.animations`, and a fourth argument `true` makes it loop;
  - `scene.beginDirectAnimation(target, animations, from, to, loop)` applies animations that do not belong to the target and do not register in `scene.animations` ✅[^10].
- **Groups:** `AnimationGroup.start(loop = false, speedRatio = 1, from?, to?, isAdditive?)` starts all animations. `play` starts them if not started, or restarts them if paused ✅[^13].
- **Override vs additive:**
  - In override blending the result is normalized, so the more animations play at once, the less influence each one has.
  - Additive animations are not normalized. Each has exactly its specified influence, relative to the current result of the override animations ✅[^11].
- **Group helpers:** setting `AnimationGroup.weight` sets it on all the group's animatables. A non-null `enableBlending` or `blendingSpeed` is written onto each targeted `Animation` object, while `null` leaves each `Animation`'s own setting ✅[^13].

## 4. Worked examples

The snippets below are illustrative code assembled from the cited pages; they were not run for this doc (the harness has no Babylon.js runtime). Each bullet states what the cited source says the calls do.

### 4.1 Register loaders, load once, place three copies
```ts
import { registerBuiltInLoaders } from "@babylonjs/loaders/dynamic";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import { GLTFLoaderAnimationStartMode } from "@babylonjs/loaders/glTF";

registerBuiltInLoaders();                       // once, before any load
const container = await LoadAssetContainerAsync("hero.glb", scene, {
  pluginOptions: { gltf: { animationStartMode: GLTFLoaderAnimationStartMode.NONE } },
});
for (let i = 0; i < 3; i++) {
  const entries = container.instantiateModelsToScene((n) => `hero${i}_${n}`, false);
  entries.animationGroups[0]?.start(true);
}
```
- `registerBuiltInLoaders()` registers all supported loaders, but uses dynamic imports to download an importer only when a model of that type is first loaded ✅[^1].
- The glTF loader's `animationStartMode` defaults to `FIRST` (the first animation starts). `NONE` starts none ✅[^4].
- Each call returns that copy's root nodes, skeletons and animation groups, and `entries.dispose()` removes that set again ✅[^6].

### 4.2 Keyframe animation with easing
```ts
const anim = new Animation("slide", "position.x", 30,
  Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CYCLE);
anim.setKeys([{ frame: 0, value: 0 }, { frame: 60, value: 10 }]);
const ease = new CircleEase();
ease.setEasingMode(EasingFunction.EASINGMODE_EASEINOUT);
anim.setEasingFunction(ease);
box.animations.push(anim);
const animatable = scene.beginAnimation(box, 0, 60, true);
```
- The constructor is `new Animation(name, property, frames_per_second, property_type, loop_mode)` ✅[^10]. At 30 animation frames per second, frames 0 to 60 span 60 / 30 = 2 seconds of animation time.
- An easing function is attached with `setEasingFunction`. `EASINGMODE_EASEINOUT` uses EaseIn for the first half of the animation and EaseOut for the second ✅[^11].

### 4.3 Walk to run by weight
The guide's example starts three ranges of one skeleton, idle at weight 1.0 and walk and run at 0, then mixes them by setting `weight`:
```ts
const idle = scene.beginWeightedAnimation(skeleton, 0, 89, 1.0, true);
const run  = scene.beginWeightedAnimation(skeleton, 125, 146, 0, true);
idle.weight = 0.5; run.weight = 0.5;   // half idle, half run
idle.syncWith(run);                    // ranges of different length
```
Animations of different lengths need `syncWith` to stay synchronized, and `syncWith(null)` turns it off ✅[^11].

### 4.4 Retarget a Mixamo clip onto another rig
```ts
const avatar = new AnimatorAvatar("hero", heroRootNode);
const walk = avatar.retargetAnimationGroup(sourceGroup, {
  animationGroupName: "hero_walk", fixRootPosition: true,
  fixGroundReference: true, rootNodeName: "Hips", groundReferenceNodeName: "LeftFoot",
  mapNodeNames: new Map([["mixamorig:Hips", "Hips"]]),
});
walk.play(true);
```
`retargetAnimationGroup` is available since Babylon.js v9.0 and works by name:
- animations whose names match no bone or morph target in the avatar are removed from the result;
- it returns a new `AnimationGroup` and leaves the source group unchanged;
- `mapNodeNames` translates source node names such as `mixamorig:Hips` to target bone names, and nodes not in the map match by their original name ✅[^14].

## 5. Reference & invariants

### 5.1 Load functions (module-level, 9.x)
| Function | Signature (9.40.0) | Resolves to |
|---|---|---|
| `ImportMeshAsync` | `(source, scene, options?)` | `ISceneLoaderAsyncResult` |
| `LoadAssetContainerAsync` | `(source, scene, options?)` | `AssetContainer` |
| `AppendSceneAsync` | `(source, scene, options?)` | `void` |
| `LoadSceneAsync` | `(source, engine, options?)` | `Scene` |
| `ImportAnimationsAsync` | `(source, scene, options?)` | `void` |

- **Signatures:** the table is read from the 9.40.0 source. `source` is a string (a file name or URL, or `data:` content), a `File` or an `ArrayBufferView` ✅[^2].
- **Options:** all functions share `rootUrl`, `onProgress`, `pluginExtension`, `name` and `pluginOptions`.
  - `ImportMeshAsync` adds `meshNames`, where an empty string means all meshes.
  - `ImportAnimationsAsync` adds `overwriteAnimations`, `animationGroupLoadingMode` and `targetConverter`, which by default searches the node by name ✅[^2].
- **Deprecated names:** the lower-camel names (`loadSceneAsync` …) are `@deprecated` aliases of the PascalCase functions. `registerSceneLoaderPlugin` is `@deprecated` in favour of `RegisterSceneLoaderPlugin` ✅[^2].

### 5.2 Rules for loaders
- **Registration:** importers **must** be registered before the scene loader functions can be used. The docs prefer `registerBuiltInLoaders` and call static registration "not recommended" ✅[^1].
- **Strings that are not glTF:** loading from such a string, you **must** specify the `pluginExtension` option ✅[^1].
- **CDN:** the Babylon CDN **should not** be used in production environments; serve the packages from your own CDN ✅[^1].
- **Decoders:** for Draco, meshopt and KTX2/Basis, the docs recommend hosting the decoders yourself, by URL configuration or by injecting the decoder modules. Meshopt does not yet support injection ✅[^3].
- **Handedness:** set the scene mode before loading, and do not mirror the imported meshes a second time. `loadedMeshes[0]` is the added `__root__` node, and `loadedMeshes[1]` is the first loaded mesh ✅[^3].
- **Disabling an extension:** to disable a glTF extension on load, set its `enabled` option to `false` under `pluginOptions.gltf.extensionOptions` ✅[^3].

### 5.3 glTF loader options (defaults at 9.40.0)
| Option | Default | Meaning |
|---|---|---|
| `animationStartMode` | `FIRST` | `NONE`, `FIRST` or `ALL` animations start |
| `coordinateSystemMode` | `AUTO` | `AUTO` converts to the scene's current mode; `FORCE_RIGHT_HANDED` sets `useRightHandedSystem` on the scene |
| `createInstances` | `true` | create instances when several glTF nodes point to the same glTF mesh |
| `loadMorphTargets`, `loadSkins`, `loadNodeAnimations` | `true` | load those parts |
| `useMaxMorphTargetInfluencers` | `true` | compile the morph shader once for all targets |
| `targetFps` | `60` | frame rate for the seconds-based glTF animations |
| `useRangeRequests` | `false` | HTTP range requests for binary glTF; enabling disables offline support and the glTF validator |

- **Where the defaults come from:** they are read from the loader's options in `glTFFileLoader.pure.ts` at 9.40.0. To change defaults globally you override the properties of `GLTFLoaderDefaultOptions`; options for one load call go to that load function ✅[^4].

### 5.4 Animation values
- **Property types and loop modes:**
  - property types: `ANIMATIONTYPE_COLOR3`, `FLOAT`, `MATRIX`, `QUATERNION`, `VECTOR2`, `VECTOR3`;
  - loop modes: `CYCLE` restarts, `CONSTANT` pauses at the final value, `RELATIVE` repeats while incrementing by key value gradients, `RELATIVE_FROM_CURRENT` adds to the current value, `YOYO` reverses direction at the end ✅[^10].
- **Easing functions:** `CircleEase`, `BackEase`, `BounceEase`, `CubicEase`, `ElasticEase`, `ExponentialEase`, `PowerEase`, `QuadraticEase`, `QuarticEase`, `QuinticEase`, `SineEase` and `BezierCurveEase`. The modes are `EASINGMODE_EASEIN`, `EASINGMODE_EASEOUT` and `EASINGMODE_EASEINOUT` ✅[^11].
- **`Animatable.weight`:** it has to be between 0 and 1. `-1` turns weight mode off, and 0 makes the animation count as paused ✅[^11].
- **`AnimationGroup` defaults:** `weight` -1, and `enableBlending` and `blendingSpeed` `null`. `clone` references the source `Animation` objects unless `cloneAnimations` is true ✅[^13].
- **Merging groups:** in 9.40.0, merging is the module-level `AnimationGroupMergeAnimationGroups(animationGroups, disposeSource = true, normalize = false, weight?)` ✅[^13].

### 5.5 Skinning and morph-target limits
- **Bone influences in Babylon.js:**
  - 4 per vertex by default; active weights should add up to 1, and unused indices and weights should be 0;
  - on low-end hardware the maximum drops to 3;
  - 8 is the maximum Babylon.js supports; more than 4 raises GPU (graphics processing unit) skinning from 16 to 32 texture reads per vertex per instance per frame ✅[^15].
- **Bone matrices:** by default Babylon.js tries to store them in a texture to save shader uniforms. With `computeBonesUsingShaders = true` and `skeleton.useTextureToStoreBoneMatrices = false`, bones use a static array, which limits a skeleton's total bone count to what the vertex shader's uniforms allow ✅[^15].
- **CPU skinning and morph targets:** `mesh.computeBonesUsingShaders = false` is incompatible with morph targets. With morph targets you **must** set it to true ✅[^15].
- **glTF skins:**
  - at most 4 joints influence a vertex per `JOINTS_n`/`WEIGHTS_n` set;
  - joint weights **MUST NOT** be negative;
  - float weights **SHOULD** sum as close as reasonably possible to 1.0 ✅[^5].
- **Morph targets in Babylon.js:** a morph target **must** have exactly the same number of vertices as the original mesh, and all targets in one manager, and the mesh itself, must have the same vertex count. On WebGL2+ Babylon.js uses textures to store the targets; on WebGL1 it falls back to storing them inside mesh vertices ✅[^16]. How far texture storage lifts the attribute limit on WebGL2 is an open conflict (§6).
- **glTF morph targets:** the number of targets is not limited; clients **SHOULD** support at least eight morphed attributes. All primitives **MUST** have the same number of morph targets in the same order ✅[^5].

## 6. Trade-offs, pitfalls & misconceptions

**Misconception: "Installing `@babylonjs/loaders` is enough; a `.glb` will just load."**
- What holds instead: a file type needs its plugin registered before the scene loader functions can be used ✅[^1].
- Harm: with no plugin registered for the extension, the loader logs "Unable to find a plugin to load … files". It then tries a plugin matching the response's Content-Type (for a URL that is not a `blob:` URL), and otherwise the `.babylon` plugin ✅[^2].
- Do instead: call `registerBuiltInLoaders()` once at startup.

**Misconception: "The glTF came in mirrored, so I should add an axis flip."**
- What holds instead: exporters convert the content tool's conventions to glTF, and the Babylon.js loader converts glTF to the scene's handedness. The export guide says not to add another axis flip by default ✅[^17].
- Do instead: choose `useRightHandedSystem` before the load, and do not mirror the meshes a second time (§5.2).

**Misconception: "`result.meshes[0]` is my model's first mesh."**
- What holds instead: `loadedMeshes[0]` is the loader-added `__root__` node, a common parent that is not an authored glTF node; the first loaded mesh is `loadedMeshes[1]` ✅[^3].

**Misconception: "`__root__.rotationQuaternion` is `null`, so the rotations were lost."**
- What holds instead: a `null` quaternion means the node uses Euler rotation; it does not mean imported rotations were lost. If you need a quaternion, initialize it only when absent, preserving any existing rotation ✅[^3].

**Misconception: "`instantiateModelsToScene` makes cheap instances."**
- What holds instead: `doNotInstantiate` defaults to `true`, so meshes are cloned unless you pass `doNotInstantiate: false`, or a function that returns false for the nodes to instance. Even then, skinned meshes, meshes with no vertices and transform nodes are always cloned (§3.3) ✅[^7].
- Note: the Asset Containers guide documents only two parameters, `nameFunction` and `cloneMaterials` ✅[^6]. The third, `options`, appears only in the source.

**Misconception: "`AnimationGroup.enableBlending` only affects this group."**
- What holds instead: a non-null `enableBlending` or `blendingSpeed` is written onto each targeted `Animation` object, and a cloned group references the source `Animation` objects by default ✅[^13]. `instantiateModelsToScene` creates each copy's groups by cloning ✅[^7]. So a value written through one copy's group lands on `Animation` objects that the other copies' groups also use.
- The grouping guide describes these properties as helpers that set the values for all animatables of the group at once ✅[^12]. That describes the effect; the source shows where the value is stored.

**Misconception: "Make every animation additive and they will stack."**
- What holds instead: only the animations that modify others should be additive, over a baseline.
- Harm: if all animations targeting an asset are additive, all of them modify each other, resulting in double transformations ✅[^11].

**Misconception: "Setting `isAdditive` is enough for additive blending."**
- What holds instead: with the default weight of -1, the code that blends additive animations does not run. The additive animations, and the non-additive animations blended with them, must have weights other than -1.
- Do not confuse the two defaults. The `weight` parameter of `beginWeightedAnimation` defaults to 1.0, while the `weight` property defaults to -1 ✅[^11].

**Misconception: "The model's animation will wait until I start it."**
- What holds instead: the glTF loader's `animationStartMode` defaults to `FIRST`, so the first animation starts (§5.3).
- In a forum answer, glTF options had to be nested under `pluginOptions.gltf` (`animationStartMode: GLTFLoaderAnimationStartMode.NONE`). For `importAnimationsAsync`, the answer offered `animationGroupLoadingMode` set to `SceneLoaderAnimationGroupLoadingMode.Stop` instead ✅[^21].
- Why that alternative does not stop the new animation: in `sceneLoader.ts` at 9.40.0, `animationGroupLoadingMode` is read only when `overwriteAnimations` is false (it defaults to true), and `Stop` stops the animation groups already in the scene before the new file is loaded. The setting that governs autostart is the glTF loader's `animationStartMode` ✅[^2] ✅[^4].

**Misconception: "Babylon handles more than 4 bone influences, so export them all."**
- What holds instead: Babylon.js does support more than four influences per vertex. Other glTF renderers may not, so the export guide advises sticking to four when the asset must render consistently across renderers ✅[^17]. Above 4, GPU skinning also doubles its texture reads (§5.5).

**Pitfall: decoders from the CDN.**
- Babylon fetches the Draco, meshopt and KTX2 decoders from its CDN by default and runs them in web workers if available. The docs warn this can lead to GDPR (General Data Protection Regulation) compliance concerns or CSP (Content Security Policy) violations ✅[^3].

**Pitfall: shared skeletons.**
- Several skinned meshes can reference one skeleton, so bone methods involving absolute transforms need the associated skinned mesh as an argument.
- glTF does not support sharing skeletons between skinned meshes with different transforms ✅[^15].

**Pitfall: memory after repeated load and dispose (historical, 5.x).**
- In March 2023 a user reported memory growing over repeated `AssetContainer` imports and disposals.
- The forum answer named the causes: morph target managers leaking from glTF-loaded containers, running animations leaking when removed from the scene, and new retention sites in observables. It said PR #13616 should fix them, and a later post in the thread says the fix was not yet in 5.50.1 but would ship in the next version ✅[^20].

**Trade-off: morph shader compiled once vs per-frame cost.**
- `useMaxMorphTargetInfluencers` (default `true`) compiles the morph shader once for all targets.
- Disabling it lets only non-zero influencers drive the shader. That is cheaper per frame for very large target counts, but recompiles the shader during animation ✅[^4].

**⚖️ open conflict: does the 16-attribute limit bound morph targets on WebGL2?**
- Side A (Rank 1): on WebGL2+, targets are stored in textures and the only limit is GPU memory ✅[^16].
- Side B (Rank 1, same page): most browsers are limited to 16 attributes per mesh, and one morph target adds up to 4 attributes, which could quickly exceed the limit ✅[^16].
- Why open: the page places the warning after the WebGL1 vertex fallback but does not say that it applies only there.

**⚖️ open conflict: how many `AssetsManager` task types?**
- Side A (Rank 1): the guide says there are 7 types of tasks ✅[^8].
- Side B (Rank 1, same page): the guide then documents eight task classes: Mesh, TextFile, BinaryFile, Image, Texture, CubeTexture, HDRCubeTexture and EquiRectangularCubeTexture ✅[^8].

## References
- [Loading Any File Type](https://doc.babylonjs.com/features/featuresDeepDive/importers/loadingFileTypes) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: plugin list, registration rules, CDN warning, `pluginExtension`, container loading. [^1]
- [sceneLoader.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Loading/sceneLoader.ts) — Babylon.js source, 2026. Rank 1. Backs: load-function signatures, results, options, plugin fallback, deprecations. [^2]
- [glTF File Loader Plugin](https://doc.babylonjs.com/features/featuresDeepDive/importers/glTF) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `__root__`, handedness, decoders, disabling extensions. [^3]
- [glTFFileLoader.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/loaders/src/glTF/glTFFileLoader.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: glTF loader options and defaults, `customRootNode`, `GLTFLoaderDefaultOptions`. [^4]
- [glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) — The Khronos Group, version 2.0.1, 2021. Rank 1. Backs: coordinate system and units, skin weights, morph target rules, animation targets. [^5]
- [Asset Containers](https://doc.babylonjs.com/features/featuresDeepDive/importers/assetContainers) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: container model, `instantiateModelsToScene` and `entries.dispose()`. [^6]
- [assetContainer.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/assetContainer.ts) — Babylon.js source, 2026. Rank 1. Backs: `instantiateModelsToScene` options, cloning rules, group cloning. [^7]
- [Asset Manager](https://doc.babylonjs.com/features/featuresDeepDive/importers/assetManager) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: tasks, callbacks, loading screen, task count. [^8]
- [Introduction to Animations](https://doc.babylonjs.com/features/featuresDeepDive/animation/animation_introduction) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `Animation` and animatable terms. [^9]
- [Animation Method](https://doc.babylonjs.com/features/featuresDeepDive/animation/animation_method) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: constructor, property types, loop modes, keys, `beginAnimation`, `beginDirectAnimation`. [^10]
- [Advanced Animation Methods](https://doc.babylonjs.com/features/featuresDeepDive/animation/advanced_animations) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: weights, override and additive blending, easing functions. [^11]
- [Grouping Animations](https://doc.babylonjs.com/features/featuresDeepDive/animation/groupAnimations) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `AnimationGroup` purpose and helper properties. [^12]
- [animationGroup.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Animations/animationGroup.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: `start`, `play`, defaults, property setters, `clone`, merging. [^13]
- [Animation Retargeting](https://doc.babylonjs.com/features/featuresDeepDive/animation/animationRetargeting) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `AnimatorAvatar.retargetAnimationGroup`. [^14]
- [Bones and Skeletons](https://doc.babylonjs.com/features/featuresDeepDive/mesh/bonesSkeletons) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: influences per vertex, bone matrix storage, skinning modes, shared skeletons. [^15]
- [Morph Targets](https://doc.babylonjs.com/features/featuresDeepDive/mesh/morphTargets) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: manager and targets, vertex counts, storage and limits. [^16]
- [Exporting to glTF from DCC tools](https://doc.babylonjs.com/preparingArtForBabylon/dccToGltf) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: axis-flip advice, bone-influence advice for exports from DCC (digital content creation) tools. [^17]
- [Importing Assets](https://doc.babylonjs.com/features/featuresDeepDive/importers) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `.babylon` needs no plugin; other types do. [^18]
- [Animation](https://doc.babylonjs.com/features/featuresDeepDive/animation) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: the two ways to animate. [^19]
- [AssetContainer memory leak?](https://forum.babylonjs.com/t/assetcontainer-memory-leak/38843) — Babylon.js forum, 2023. Rank 6. Backs: the historical 5.x leak causes and fix. [^20]
- [How to turn off animation autostart with new gltf loader options](https://forum.babylonjs.com/t/how-to-turn-off-animation-autostart-with-new-gltf-loader-options/54225) — Babylon.js forum, 2024. Rank 6. Backs: `pluginOptions.gltf` nesting, `animationGroupLoadingMode` alternative. [^21]

## Related
- `../../javascript/browser/css-and-javascript-animation.md` — Bezier curves, easing (`cubic-bezier`) and `requestAnimationFrame`: background for easing modes.
- `../../performance/code-review/problem-classes-web-and-mobile-clients.md` — client-side animation performance classes.
- `../../threejs/` — the Three.js topic (another session; may not exist yet).
- Other `babylonjs/` subtopics (engine and scene, meshes and cameras, materials, performance) — written in parallel runs.
