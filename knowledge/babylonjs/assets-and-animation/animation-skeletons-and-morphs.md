---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/assets-and-animation
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0)", "doc.babylonjs.com as fetched 2026-12-16", "glTF 2.0 specification, version 2.0.1"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/assets-and-animation/assets-and-animation-deep-dive.md]
tags: [babylonjs, animation, animatable, animation-group, easing, blending, weights, additive-animation, retargeting, skeleton, bones, skinning, morph-targets]
ranked-sources: true
---

# Animation, skeletons and morph targets in Babylon.js 9

## Summary
**TL;DR:** Babylon.js has two main ways to animate: change an object's properties during the rendering cycle yourself, or use the `Animation` method ✅[^19]. An `Animation` changes one property of a target from key values at animation frames, and the running performance of it is an `Animatable` ✅[^9]; an `AnimationGroup` plays, pauses and stops many such animations on many targets together ✅[^12]. Several animations on one target are mixed by weights, by blending from the current state, or as additive layers on an override baseline ✅[^11]. Skinning takes 4 bone influences per vertex by default and at most 8 ✅[^15], and a morph target must have exactly the vertex count of its mesh ✅[^16].
**Use this when:** you write keyframe animations, play or mix the animation groups a model brings, retarget a clip onto another rig, or debug skinning and morph targets that render wrongly or slowly.
**Not this doc:** loading models, `instantiateModelsToScene` and the glTF loader's animation options → `babylonjs/assets-and-animation/loading-assets-and-gltf.md`; easing curves and timing functions in general → `knowledge/javascript/browser/css-and-javascript-animation.md`; the full investigation → `babylonjs/assets-and-animation/assets-and-animation-deep-dive.md`.

## Problem
The animation system fails quietly when its defaults are not known:
- Marking an animation additive is not enough: while the weights stay at their default of -1, the code that blends additive animations does not run ✅[^11].
- Setting `enableBlending` on one copy's animation group writes the value onto `Animation` objects that the other copies' groups share ✅[^13][^7].
- CPU (central processing unit) skinning, `mesh.computeBonesUsingShaders = false`, is incompatible with morph targets ✅[^15].
- An asset exported with more than four bone influences per vertex renders in Babylon.js, but may not render the same in other glTF renderers ✅[^17].

## Mental model
**Analogy:** a mixing desk in a recording studio. Each `Animation` is one recorded track that drives a single control (one property). Playing a track gives a live channel, the `Animatable`, with its own fader (`weight`). An `AnimationGroup` is a group fader that starts, stops and levels a bundle of channels at once. Override blending is a crossfader: turning one channel up turns the others' share down. Additive animations are effects added on top of that mix. A skeleton is the puppet's rods, and morph targets are alternative face masks blended by how much each one shows (`influence`).

**Artifact:** one track, bundled into a group and played.

```ts
const bob = new Animation("bob", "position.y", 30,
  Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_YOYO);
bob.setKeys([{ frame: 0, value: 0 }, { frame: 15, value: 1 }]); // 15 / 30 = 0.5 s up, then back
const idle = new AnimationGroup("idle");
idle.addTargetedAnimation(bob, box);   // track → target
idle.start(true);                      // loop
```

## How it works

### Animations, keys and frames
- **Constructor:** `new Animation(name, property, frames_per_second, property_type, loop_mode)`; its frames per second are independent of the scene's rendering frames per second ✅[^10]. An animation frame is not a rendered frame, and one `Animation` applies to just one property ✅[^9].
- **Types and loop modes:** property types `ANIMATIONTYPE_COLOR3`, `FLOAT`, `MATRIX`, `QUATERNION`, `VECTOR2` and `VECTOR3`; loop modes `CYCLE` (restart), `CONSTANT` (pause at the final value), `RELATIVE` (repeat while incrementing by key value gradients), `RELATIVE_FROM_CURRENT` (add to the current value) and `YOYO` (reverse direction at the end) ✅[^10].
- **Keys:** an array of `{ frame, value }` objects set with `setKeys` ✅[^10].
- **Easing:** `setEasingFunction` attaches one of `CircleEase`, `BackEase`, `BounceEase`, `CubicEase`, `ElasticEase`, `ExponentialEase`, `PowerEase`, `QuadraticEase`, `QuarticEase`, `QuinticEase`, `SineEase` or `BezierCurveEase`. The modes are `EASINGMODE_EASEIN`, `EASINGMODE_EASEOUT` and `EASINGMODE_EASEINOUT`, which uses EaseIn for the first half of the animation and EaseOut for the second ✅[^11]. For what the curves themselves do, see `knowledge/javascript/browser/css-and-javascript-animation.md`.
- **Imported clips:** glTF animations are defined in seconds and the loader converts them to `targetFps` (default 60) ✅[^4]; glTF 2.0 animates only node transforms and morph target weights ✅[^5].

### Starting and controlling playback
- **`scene.beginAnimation(target, from, to)`** starts every animation in `target.animations`; a fourth argument `true` makes it loop ✅[^10].
- **`scene.beginDirectAnimation(target, animations, from, to, loop)`** applies animations that do not belong to the target and do not register in `scene.animations` ✅[^10].
- Both return an **`Animatable`**, with which you change the animation's state ✅[^10].
- **`AnimationGroup`** links animations and meshes so they play, pause and stop together; `addTargetedAnimation` links each animation to its target ✅[^12].
  - `start(loop = false, speedRatio = 1, from?, to?, isAdditive?)` starts all its animations, and `play` starts them if not started or restarts them if paused ✅[^13].
  - Defaults: `weight` -1, `enableBlending` and `blendingSpeed` `null` ✅[^13].
  - Setting `weight` sets it on all the group's animatables. A non-null `enableBlending` or `blendingSpeed` is written onto each targeted `Animation` object, while `null` leaves each `Animation`'s own setting ✅[^13].
  - `clone` references the source `Animation` objects unless `cloneAnimations` is true ✅[^13].
  - Merging groups is the module-level `AnimationGroupMergeAnimationGroups(animationGroups, disposeSource = true, normalize = false, weight?)` at 9.40.0 ✅[^13].

### Mixing several animations on one target
- **Blending:** an animation started with `enableBlending = true` interpolates from the object's current state, for example when a walking character changes to running ✅[^11].
- **Weights:** `scene.beginWeightedAnimation(target, from, to, weight, loop)` starts an animation with a weight, whose parameter defaults to 1.0 ✅[^11]. An `Animatable`'s `weight` has to be between 0 and 1; -1 turns weight mode off and 0 makes the animation count as paused ✅[^11].
- **Different lengths:** animations whose ranges differ need `syncWith` to stay synchronized, and `syncWith(null)` turns it off ✅[^11].
- **Override blending** is normalized: the more animations play at once, the less influence each one has ✅[^11].
- **Additive blending** is not normalized: each additive animation has exactly its specified influence, relative to the current result of the override animations ✅[^11]. It runs only when the additive animations, and the non-additive ones they blend with, have weights other than -1 ✅[^11].

### Retargeting a clip onto another rig
`AnimatorAvatar.retargetAnimationGroup`, available since Babylon.js v9.0, retargets a source group onto an avatar's bones and morph targets by name ✅[^14]:
- animations whose names match no bone or morph target in the avatar are removed from the result, and a new `AnimationGroup` is returned while the source group is left unchanged ✅[^14];
- `mapNodeNames` translates source node names such as `mixamorig:Hips` to target bone names, and nodes not in the map match by their original name ✅[^14];
- only source groups that animate `TransformNode` objects are supported, which is the standard case for glTF assets ✅[^14].

### Skeletons and skinning
- A skeleton is applied to a mesh through `mesh.skeleton`, and skinning binds vertices to bones through per-vertex bone-index and bone-weight data ✅[^15].
- **Influences:** 4 per vertex by default; active weights should add up to 1, and unused indices and weights should be 0. On low-end hardware the maximum drops to 3, and 8 is the maximum Babylon.js supports ✅[^15].
- **Bone matrices:** by default Babylon.js tries to store them in a texture to save shader uniforms; `skeleton.useTextureToStoreBoneMatrices = false` switches back to uniforms ✅[^15].
- **Where bones are computed:** in shaders by default; `mesh.computeBonesUsingShaders = false` computes them on the CPU, which you cannot use with morph targets ✅[^15].
- **glTF skins:** at most 4 joints influence a vertex per `JOINTS_n`/`WEIGHTS_n` set; joint weights **MUST NOT** be negative, and float weights **SHOULD** sum as close as reasonably possible to 1.0 ✅[^5].
- **Shared skeletons:** several skinned meshes can reference one skeleton, so bone methods involving absolute transforms need the associated skinned mesh as an argument ✅[^15].

### Morph targets
- A `MorphTargetManager` is assigned to the mesh, and each `MorphTarget` has an `influence`; a target with influence 0 is disabled ✅[^16].
- A morph target **must** have exactly the same number of vertices as the original mesh, and all targets in one manager, and the mesh itself, must have the same vertex count ✅[^16].
- On WebGL2 (Web Graphics Library 2) and later Babylon.js stores the targets in textures; on WebGL1 it falls back to storing them inside mesh vertices ✅[^16]. How far texture storage lifts the vertex-attribute limit is an open question (Edge cases).
- **glTF:** the number of morph targets is not limited, and clients **SHOULD** support at least eight morphed attributes; all primitives **MUST** have the same number of morph targets in the same order ✅[^5].

## Worked example
Two animation groups, `up` and `side`, move one object over frames 0 to 60, both at full weight. `up` moves its translation from `[0, 0, 0]` to `[0, 2, 0]` at frame 30 and back; `side` moves it from `[0, 0, 0]` to `[0, 0, 2]` at frame 30 and back ✅[^11]. The code is illustrative and was not run.

```ts
up.weight = 1; side.weight = 1;            // not the default -1
up.start(true);                            // override baseline
side.start(true, 1, 0, 60, true);          // isAdditive = true
```

| Setup | Value at frame 30 | Why |
|---|---|---|
| Both override | `[0, 1, 1]` ✅[^11] | Override results are normalized, so neither axis reaches 2 ✅[^11] |
| `up` override, `side` additive | `[0, 2, 2]` ✅[^11] | The additive value is added on top of the override result ✅[^11] |
| Same, but weights left at -1 | the additive code is not executed ✅[^11] | Additive blending needs weights other than -1 on both animations ✅[^11] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Every animation on an asset marked additive | Likely undesirable results: double transformations | All of them modify each other; keep one non-additive baseline and make only the modifiers additive ✅[^11] |
| `beginWeightedAnimation` against the `weight` property | The parameter defaults to 1.0, the property to -1 | Two different defaults on the same page ✅[^11]; a -1 weight leaves additive blending off |
| `enableBlending` set through one copy's group | The value lands on `Animation` objects that the other copies' groups also use | A non-null value is written onto each targeted `Animation`, and cloned groups reference the source `Animation` objects by default ✅[^13]; `instantiateModelsToScene` makes each copy's groups by cloning ✅[^7]. The grouping guide describes the properties only as helpers that set values for all animatables of the group ✅[^12] |
| Blending ranges of different length by weight | They are not synchronized | Call `syncWith` on them ✅[^11] |
| Retargeting a clip that has already played | Incorrect keyframe compensation, unless every source node is first restored to its rest pose | The source animation must be at its rest pose when `retargetAnimationGroup` is called ✅[^14] |
| Asset exported with more than 4 influences | Renders in Babylon.js, maybe not elsewhere | Babylon.js supports more than four, but the export guide advises four for consistent rendering across renderers ✅[^17] |
| CPU skinning on a mesh with morph targets | Incompatible | With morph targets you must set `computeBonesUsingShaders` to true ✅[^15] |
| One skeleton shared by skinned meshes with different transforms, loaded from glTF | The skinned mesh transforms are ignored | glTF does not support sharing skeletons between skinned meshes with different transforms ✅[^15] |
| ⚖️ open conflict: does the 16-attribute limit bound morph targets on WebGL2? | Side A (Rank 1): on WebGL2+, targets are stored in textures and the only limit is GPU (graphics processing unit) memory ✅[^16]. Side B (Rank 1, same page): most browsers are limited to 16 attributes per mesh, and one morph target adds up to 4 attributes, which could quickly exceed the limit ✅[^16] | The page places the warning after the WebGL1 vertex fallback but does not say that it applies only there |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| GPU skinning, bone matrices in a texture (`computeBonesUsingShaders = true`, the default) | Bones computed in shaders, for better performance ✅[^15] | With instances or thin instances, the vertex shader does 16 texture reads per vertex per instance per frame, and 32 with more than 4 influences per vertex ✅[^15] |
| GPU skinning with a static bone array (`computeBonesUsingShaders = true`, `skeleton.useTextureToStoreBoneMatrices = false`) | No texture reads; probably faster than the texture option ✅[^15] | A skeleton's total bone count is limited by the uniforms the vertex shader can take ✅[^15] |
| CPU skinning (`computeBonesUsingShaders = false`) | No texture reads; a fixed cost per frame that does not depend on the number of instances, so past some instance count it becomes the faster option ✅[^15] | Final vertex positions are uploaded once per frame; incompatible with morph targets ✅[^15] |
| glTF loader `useMaxMorphTargetInfluencers = true` (default) | The morph shader is compiled once for all targets ✅[^4] | — |
| `useMaxMorphTargetInfluencers = false` | Cheaper per frame for meshes with very large morph target counts ✅[^4] | The shader recompiles during animation ✅[^4] |

## Takeaways
- Give additive animations and the baseline they modify a weight other than -1. [rule-candidate]
- Keep one non-additive baseline animation per asset; make only the modifiers additive. [rule-candidate]
- Do not set `enableBlending` or `blendingSpeed` through one copy's group when copies share `Animation` objects; clone the group with `cloneAnimations` if copies must differ.
- Keep `computeBonesUsingShaders = true` on any mesh with morph targets. [rule-candidate]
- Export at most four bone influences per vertex unless the asset is only for Babylon.js. [rule-candidate]
- With many skinned instances, measure GPU against CPU skinning rather than assume.

## Verification status
- Verified: 75 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [glTFFileLoader.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/loaders/src/glTF/glTFFileLoader.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: `targetFps`, `useMaxMorphTargetInfluencers`. [^4]
- [glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) — The Khronos Group, version 2.0.1, 2021. Rank 1. Backs: animation targets, skin weights, morph target rules. [^5]
- [assetContainer.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/assetContainer.ts) — Babylon.js source, 2026. Rank 1. Backs: animation groups cloned per copy. [^7]
- [Introduction to Animations](https://doc.babylonjs.com/features/featuresDeepDive/animation/animation_introduction) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `Animation`, frame and animatable terms. [^9]
- [Animation Method](https://doc.babylonjs.com/features/featuresDeepDive/animation/animation_method) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: constructor, property types, loop modes, keys, `beginAnimation`, `beginDirectAnimation`, `Animatable`. [^10]
- [Advanced Animation Methods](https://doc.babylonjs.com/features/featuresDeepDive/animation/advanced_animations) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: blending, weights, `syncWith`, override and additive blending and the worked example's values, easing functions. [^11]
- [Grouping Animations](https://doc.babylonjs.com/features/featuresDeepDive/animation/groupAnimations) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `AnimationGroup` purpose, `addTargetedAnimation`, helper properties. [^12]
- [animationGroup.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Animations/animationGroup.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: `start`, `play`, defaults, property setters, `clone`, merging. [^13]
- [Animation Retargeting](https://doc.babylonjs.com/features/featuresDeepDive/animation/animationRetargeting) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: `AnimatorAvatar.retargetAnimationGroup`, name matching, rest pose, supported sources. [^14]
- [Bones and Skeletons](https://doc.babylonjs.com/features/featuresDeepDive/mesh/bonesSkeletons) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: influences per vertex, bone matrix storage, GPU and CPU skinning with instances, morph-target incompatibility, shared skeletons. [^15]
- [Morph Targets](https://doc.babylonjs.com/features/featuresDeepDive/mesh/morphTargets) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: manager and targets, vertex counts, storage and limits. [^16]
- [Exporting to glTF from DCC tools](https://doc.babylonjs.com/preparingArtForBabylon/dccToGltf) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: bone-influence advice for exports from DCC (digital content creation) tools. [^17]
- [Animation](https://doc.babylonjs.com/features/featuresDeepDive/animation) — Babylon.js documentation, living (fetched 2026-12-16). Rank 1. Backs: the two ways to animate. [^19]
- `babylonjs/assets-and-animation/assets-and-animation-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/assets-and-animation/loading-assets-and-gltf.md` — loading the models whose animation groups, skeletons and morph targets this doc plays.
- `babylonjs/assets-and-animation/assets-and-animation-deep-dive.md` — the full investigation.
- `babylonjs/performance/instances-and-thin-instances.md` — instances and thin instances, where the skinning cost grows per instance.
- `knowledge/javascript/browser/css-and-javascript-animation.md` — easing curves, `cubic-bezier` and `requestAnimationFrame`.
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` — client-side performance problem classes.
