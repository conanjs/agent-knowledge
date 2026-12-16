---
schema: topic-index/v1
kind: subtopic
topic: babylonjs/assets-and-animation
last-updated: 2026-12-16
---

# Babylon.js asset loading and animation

Loading models into Babylon.js 9 (docs read 2026-12-16, source at tag 9.40.0, glTF 2.0.1 specification): registering loader plugins, the five module-level load functions and the deprecated `SceneLoader` class, the glTF loader's options and defaults, `__root__` and handedness, Draco, meshopt and KTX2 decoders, `AssetContainer`, `instantiateModelsToScene` and `AssetsManager`; and animating what was loaded: `Animation` keys, loop modes and easing, `Animatable` and `AnimationGroup`, weights, blending and additive animation, retargeting, skeletons and skinning limits, and morph targets. Not covered, for want of a saved source: the in-engine glTF exporter (`GLTF2Export`) and the full list of built-in glTF extensions; configuring the Draco and meshopt decoders step by step; `ContainerAssetTask`; `beginAnimation` parameters beyond `loop`; whether `.rotation` is ignored once `rotationQuaternion` is set; disposal leaks in 9.x (only a 2023 5.x report); a combined retargeting and `instantiateModelsToScene` example; a walk-to-run blend driven by a group's `weight`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [assets-and-animation-deep-dive.md](assets-and-animation-deep-dive.md) | deep-dive | Load functions, loader registration and options, glTF behaviour, containers, the animation model, blending, retargeting, skinning and morph-target limits, and the misconceptions behind common failures; synthesized into the two docs below | verified |
| [loading-assets-and-gltf.md](loading-assets-and-gltf.md) | concept | How a file reaches the scene: plugin registration and choice, the five load functions, glTF loader options, `__root__` and handedness, decoders, `AssetContainer` copies and `AssetsManager` | verified |
| [animation-skeletons-and-morphs.md](animation-skeletons-and-morphs.md) | concept | `Animation`, `Animatable` and `AnimationGroup`, easing, weights, override and additive blending, retargeting, skinning limits and costs, morph targets | verified |

## References
- [Importing Assets](https://doc.babylonjs.com/features/featuresDeepDive/importers) — Babylon.js documentation, living. Backs: loading scope.
- [Animation](https://doc.babylonjs.com/features/featuresDeepDive/animation) — Babylon.js documentation, living. Backs: animation scope.

## Related
- `babylonjs/index.md` — the Babylon.js topic.
- `babylonjs/performance/` — instances, thin instances and other performance work in Babylon.js.
- `knowledge/javascript/browser/css-and-javascript-animation.md` — easing curves and `requestAnimationFrame`.
