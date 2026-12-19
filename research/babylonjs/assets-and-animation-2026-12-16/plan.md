# Plan: Babylon.js 9.x asset loading and animation (deep dive)

## Question
How does Babylon.js 9.x (9.0.0 of 2026-03-26 to 9.40.0 of 2026-12-14) load 3D assets (above all glTF 2.0) and animate them, and what are the best practices and pitfalls? Covers: `SceneLoader` (`ImportMeshAsync`, `LoadAssetContainerAsync`, `AppendAsync`) and the 9.x module-level functions (`ImportMeshAsync`, `LoadAssetContainerAsync`, `AppendSceneAsync`, `LoadSceneAsync` if present); `AssetContainer` (add/remove, instantiate models); `AssetsManager`; loader registration (`@babylonjs/loaders`, dynamic registration); glTF loader options and supported extensions; what a loaded glTF becomes (`__root__`, right- vs left-handed); Draco and meshopt compression; the glTF exporter; `Animation` and keys, easing, `AnimationGroup` (play, blend, weights, `targetedAnimations`), `scene.beginAnimation`, animation blending; skeletons and bones (skinning, bone limits, `useTextureToStoreBoneMatrices`); morph targets (`MorphTargetManager`, target limits).

## Sub-questions per profile
- **taxonomy:** the names and parts of this area in 9.x: the loading entry points (class `SceneLoader` vs module-level functions, which are current and which deprecated), `AssetContainer`, `InstantiatedEntries`, `AssetsManager` and its task types, loader plugins and their registration, glTF loader/extension names, `Animation`/`Animatable`/`AnimationGroup`/`TargetedAnimation`, easing functions, `Skeleton`/`Bone`, `MorphTarget`/`MorphTargetManager`. Must find the official terms (doc.babylonjs.com index pages, API reference, source at tag 9.40.0) so later workers search for the right names.
- **ground-truth:** the exact behaviour, signatures, options and limits, from doc.babylonjs.com and source at tag 9.40.0 (Rank 1/3), plus the Khronos glTF 2.0 spec for format facts (coordinate system, units, skinning, morph targets): what each load function returns and adds to the scene; `__root__` and the handedness conversion; glTF loader options (`GLTFFileLoader` properties, `pluginOptions`) and the supported extension list; Draco/meshopt decoder setup; `Animation` key format, loop modes, easing; `AnimationGroup` API (play/stop/`weight`/`blendingSpeed`/`targetedAnimations`); `beginAnimation` parameters; bone count limits, `useTextureToStoreBoneMatrices`; morph target limits and how they are stored; glTF exporter API (`GLTF2Export`).
- **practitioner:** how experienced users apply it: load once and instantiate many with `AssetContainer.instantiateModelsToScene`, cloning vs instancing skinned meshes, retargeting animation groups, blending between animation groups (walk/run), exporting from Blender/Maya/3ds Max to glTF for Babylon (dccToGltf), using `AssetsManager` for a loading screen. Official guides first, then Babylon forum answers by the core team.
- **pitfall:** what goes wrong and the false beliefs: forgetting to register loaders (nothing loads for .glb), handedness confusion and the `__root__` node (negative scale / rotationQuaternion overriding rotation), `rotationQuaternion` ignoring `.rotation`, too many bones for uniforms, too many morph targets / attributes, animations not playing because groups autostart or not, blending flags, Draco decoder not found, disposing a container's assets twice, memory leaks from not disposing. Each false belief with its refutation and harm.

## Out of scope
Engine/scene/render loop, meshes and cameras basics, materials/lights/shadows (including PBR material details of glTF beyond naming the extensions), physics/particles, GUI/WebXR, rendering backends (WebGL/WebGPU), performance tuning in depth (only limits that decide correctness, such as bone/morph limits, stay in). These are covered by the parallel runs of the same topic. Three.js (`knowledge/threejs/`, other session, may not exist yet): linked by path only.

## Existing knowledge/ docs that touch it
- `knowledge/javascript/browser/css-and-javascript-animation.md` — Bezier curves, easing (`cubic-bezier`), `requestAnimationFrame`: the doc links to it for easing curves instead of re-explaining them.
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` — client animation performance classes (only Related).
- No Babylon.js, glTF, skinning or morph-target doc exists yet.

## Settings
- `topic:` `babylonjs/assets-and-animation` (the subtopic folder it will live in; created at synthesis).
- `MODE`: full-verified. `CAP`: 4 sources per profile.
- Seeds: taxonomy: doc.babylonjs.com/features/featuresDeepDive/importers , .../animation ; ground-truth: .../importers/loadingFileTypes , .../importers/glTF , .../animation/animation_introduction ; practitioner: .../animation/groupAnimations , .../importers/assetContainers , doc.babylonjs.com/preparingArtForBabylon/dccToGltf ; pitfall: .../mesh/bonesSkeletons , .../mesh/morphTargets . Source citations at tag `9.40.0` of github.com/BabylonJS/Babylon.js; Documentation repo commit c64b40b8 as fallback; Khronos glTF 2.0 spec Rank 1 for format claims.
- Probes: none (the harness image does not ship `@babylonjs/core`); every claim is source-backed.

## Token estimate
- 4 workers x ~135k = ~540k.
- Judge: ~80 claims x 2,600 = ~210k per round; up to 3 rounds (1 + 2 patches) = ~210k–630k.
- Orchestrator (reading passages, writing, checks): ~150–200k.
- Total: ~0.9M (one judge round) to ~1.4M (worst case).
