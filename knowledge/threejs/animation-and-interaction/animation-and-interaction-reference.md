---
schema: knowledge-doc/v1
type: reference
topic: threejs/animation-and-interaction
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, animation, AnimationAction, constants, PropertyBinding, track-name, Raycaster, OrbitControls, defaults]
derived-from: [threejs/animation-and-interaction/animation-and-interaction-deep-dive.md]
ranked-sources: true
---

# Three.js r187 animation and interaction: defaults, constants, rules

## Summary
**TL;DR:** The defaults of `AnimationAction`, `AnimationClip`, `KeyframeTrack`, `SkinnedMesh`, `Raycaster` and `OrbitControls`; the loop, interpolation, ending, blend and bind constants; the track-name syntax `PropertyBinding` parses; and the rules each class sets.
**Use this when:** you need a default or a constant's number, write a track name by hand, or check a rule before filing a bug.
**Not this doc:** how actions blend → `threejs/animation-and-interaction/animation-system.md`; picking steps → `threejs/animation-and-interaction/pick-objects-with-raycaster.md`.

## Scope
three.js r187. Docs pages are the live threejs.org site read on 2026-12-16; source files are cited at tag `r187`.

## Catalog
### Defaults
| Class | Member | Default |
|---|---|---|
| `AnimationAction` | `loop`, `repetitions`, `clampWhenFinished` | `LoopRepeat`, `Infinity`, `false` |
| | `enabled`, `timeScale`, `weight` | `true`, 1 (0 pauses, negative plays backwards), 1 (in [0, 1]) |
| | `zeroSlopeAtStart`, `zeroSlopeAtEnd` | `true`, `true` |
| `AnimationClip` | `name`, `duration`, `blendMode` | `''`, −1 (computed from the keyframes), `NormalAnimationBlendMode` |
| `KeyframeTrack` | `DefaultInterpolation` | `InterpolateLinear`; time and value buffers `Float32Array` |
| `SkinnedMesh` | `bindMode` | `AttachedBindMode` |
| `Raycaster` | `near`, `far` | 0, `Infinity` |
| | `params` | `Line` and `Points` `threshold` 1 (world units) |
| `intersectObject(s)` | `recursive` | `true` |
| `OrbitControls` | `enableDamping`, `dampingFactor` | `false`, 0.05 |
| | `autoRotate`, `autoRotateSpeed` | `false`, 2 ("30 seconds per orbit at 60fps") |

Sources: `AnimationAction` ✅[^action-docs]; `AnimationClip` ✅[^clip-docs]; `KeyframeTrack` ✅[^track-docs]; `SkinnedMesh` ✅[^skinned-docs]; `Raycaster` and `recursive` ✅[^ray-src]; `OrbitControls` ✅[^orbit-docs].

### Constants
| Group | Values |
|---|---|
| Loop | `LoopOnce` 2200, `LoopRepeat` 2201, `LoopPingPong` 2202 |
| Interpolation | `InterpolateDiscrete` 2300, `InterpolateLinear` 2301, `InterpolateSmooth` 2302, `InterpolateBezier` 2303 (needs tangent data on the track) |
| Ending | `ZeroCurvatureEnding` 2400, `ZeroSlopeEnding` 2401, `WrapAroundEnding` 2402 |
| Blend | `NormalAnimationBlendMode` 2500 (default), `AdditiveAnimationBlendMode` 2501 |
| Bind | `AttachedBindMode` `'attached'`, `DetachedBindMode` `'detached'` (for a skeleton shared across skinned meshes) |

All from the r187 constants file ✅[^const-src].

### Track names (`PropertyBinding`)
| Form | Example |
|---|---|
| node and property | `nodeName.property` |
| with accessor | `nodeName.property[accessor]` |
| material property | `nodeName.material.property[accessor]` |
| path | `parentName/nodeName.property` |
| bone | `.bone[Armature.DEF_cog].position` |

`[`, `]`, `.`, `:` and `/` are reserved; an unparsable name throws "Cannot parse trackName", while a property that does not exist only logs an error ✅[^binding-src]. Node lookup tries the root's name or uuid, then a bone in `root.skeleton`, then the children ✅[^binding-src].

### Rules
| API | Rule |
|---|---|
| `OrbitControls` | with `enableDamping` or `autoRotate`, call `update()` in the animation loop; call it after manual camera changes ✅[^orbit-docs] |
| `Raycaster.setFromCamera` | X and Y in NDC, between −1 and 1 ✅[^ray-docs] |
| `clampWhenFinished` | no effect when the action is interrupted ✅[^action-docs] |
| `SkinnedMesh` bounds | the box is not computed automatically; the sphere is computed once and should be recomputed per frame when animated ✅[^skinned-docs] |
| `InstancedMesh` | set `instanceMatrix.needsUpdate` after `setMatrixAt`; bounds may need recomputing ✅[^inst-src] |
| `SkeletonUtils.clone` | bones must be descendants of the object passed; geometries and materials are reused by reference ✅[^skelutils-src] |

### Controls addons
The docs list `ArcballControls`, `DragControls`, `FirstPersonControls`, `FlyControls`, `MapControls`, `OrbitControls`, `PointerLockControls`, `TrackballControls` and `TransformControls` ✅[^docs-index].

## Lookup notes
- **Ping-pong.** Under `LoopPingPong`, r187 ignores `zeroSlopeAtStart` and `zeroSlopeAtEnd` and uses `ZeroSlopeEnding` at both ends ✅[^action-src].
- **Damping with render on demand.** Calling `render` from the controls' `change` event while `render` calls `controls.update()` loops forever; the manual requests a frame through a `renderRequested` flag instead ✅[^m-demand].
- **⚖️ GPU picker and pixel ratio.** The picking manual's GPU picker scales the pointer by `canvas.width / rect.width` and then again by `renderer.getPixelRatio()`; at pixel ratio 2 that puts the 1 × 1 rectangle at (400, 300) for a pointer at drawing-buffer (200, 150) ✅[^probe-02]. Scale once.

## Takeaways
- `repetitions` is `Infinity`: repeating actions never fire `finished`.
- Constants are numbers in the 2200–2501 range; bind modes are strings.
- Damped controls need `update()` every frame.

## Verification status
- Verified: 19 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [AnimationAction](https://threejs.org/docs/pages/AnimationAction.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^action-docs]
- [AnimationClip](https://threejs.org/docs/pages/AnimationClip.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^clip-docs]
- [KeyframeTrack](https://threejs.org/docs/pages/KeyframeTrack.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^track-docs]
- [SkinnedMesh](https://threejs.org/docs/pages/SkinnedMesh.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^skinned-docs]
- [src/core/Raycaster.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Raycaster.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^ray-src]
- [Raycaster](https://threejs.org/docs/pages/Raycaster.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^ray-docs]
- [OrbitControls](https://threejs.org/docs/pages/OrbitControls.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^orbit-docs]
- [src/constants.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/constants.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^const-src]
- [src/animation/PropertyBinding.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/PropertyBinding.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^binding-src]
- [src/objects/InstancedMesh.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/InstancedMesh.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^inst-src]
- [examples/jsm/utils/SkeletonUtils.js at r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/utils/SkeletonUtils.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^skelutils-src]
- [three.js docs index](https://threejs.org/docs/) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^docs-index]
- [src/animation/AnimationAction.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationAction.js) — three.js authors, 2026. Rank 1. Backs: Lookup notes. [^action-src]
- [Rendering on demand (manual)](https://threejs.org/manual/pages/rendering-on-demand.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Lookup notes. [^m-demand]
- `research/threejs/animation-and-interaction-2026-12-16/probes/probe-02.js` — verify, Node.js 24 (`node:24.22.1-alpine`), prints `buffer position: 200 150, setViewOffset rect: 400 300`. [^probe-02]
- `threejs/animation-and-interaction/animation-and-interaction-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/animation-and-interaction/animation-system.md` — how these defaults play out.
- `threejs/animation-and-interaction/pick-objects-with-raycaster.md` — the raycaster in use.
