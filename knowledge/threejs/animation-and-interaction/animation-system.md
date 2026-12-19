---
schema: knowledge-doc/v1
type: concept
topic: threejs/animation-and-interaction
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "lab: Node.js 24.22.1 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, animation, AnimationMixer, AnimationAction, AnimationClip, crossfade, weight, skinning, SkeletonUtils, morph-targets]
derived-from: [threejs/animation-and-interaction/animation-and-interaction-deep-dive.md]
ranked-sources: true
---

# The three.js animation system: clips, mixer, actions, weights

## Summary
**TL;DR:** An `AnimationClip` holds keyframe data, an `AnimationMixer` plays clips on one object through one `AnimationAction` per clip, and nothing moves until you call `mixer.update(delta)` each frame. An action's influence is its `weight` times any running fade, so a crossfade into an action whose weight is 0 fades the model to its rest pose. Clone skinned characters with `SkeletonUtils.clone`, one mixer per clone.
**Use this when:** a glTF character does not animate, snaps back at the end of a clip, or crossfades into a T-pose; you blend several clips; you place several copies of an animated character.
**Not this doc:** defaults, constants and the track-name syntax → `threejs/animation-and-interaction/animation-and-interaction-reference.md`; the frame loop and `Timer` → `threejs/fundamentals/render-loop-and-resizing.md`.

## Problem
A loaded glTF stands still, freezes in a T-pose after a crossfade, or every copy of a character moves in lockstep. Each symptom comes from how the mixer, the actions and their weights work together.

## Mental model
**Analogy:** a clip is a recorded track on tape; an action is one channel on a mixing desk with its own fader (weight), speed knob (time scale) and loop switch; the mixer is the desk, and nothing plays until someone moves time forward with `update(delta)`.

**The rule:** stored animation data "forms only the basis for the animations - actual playback is controlled by the `AnimationMixer`" ✅[^m-anim]. One mixer serves one object; independently animated objects each get their own ✅[^mixer-docs].

## How it works
1. **Clips and tracks.** A clip usually holds one activity, such as a walk cycle, and each animated property is stored in its own `KeyframeTrack` ✅[^m-anim]. glTF files deliver clips as `gltf.animations` ✅[^ex-blending].
2. **Actions.** `mixer.clipAction( clip )` creates an action, or returns the existing one for the same clip, root and blend mode ✅[^mixer-src].
3. **Time.** `mixer.update( deltaTime )` first multiplies `deltaTime` by the mixer's `timeScale` ✅[^mixer-src]; setting that `timeScale` to 0 and back to 1 pauses and resumes every action of the mixer ✅[^mixer-docs].
4. **Loops.** Under `LoopOnce` the action stops at the clip's end: it pauses if `clampWhenFinished` is true, otherwise it is disabled, and the mixer dispatches `finished`. Repeating actions dispatch `loop` on each wrap and `finished` only when their repetitions run out ✅[^action-src]; with the default `repetitions` of `Infinity` ✅[^action-docs], that never happens.
5. **Weights and fades.** Each update, a disabled action gets weight 0 and an enabled one gets `weight` times the fade's current value; an action whose fade ends at 0 is disabled ✅[^action-src]. `crossFadeFrom` fades the other action out and this one in, and with `warp` also warps both time scales ✅[^action-src].
6. **Skinning.** A `SkinnedMesh` needs a skeleton plus skin indices and weights in its geometry ✅[^skinned-docs]. `SkeletonUtils.clone` clones an object and its descendants and associates each cloned `SkinnedMesh` with its cloned bones ✅[^skelutils-src].

## Worked example
Two clips on one object in Node.js 24.22.1 with three r187: clip A holds `position.x` at 10, clip B at 20, the rest position is 0. Both actions play, then `a.crossFadeTo( b, 0.5 )`, stepping 0.1 s at a time ✅[^lab].

| `b` weight before the fade | x before | x during the fade (0.1 s steps) | after |
|---|---|---|---|
| 0 | 10 | 8, 6, 4, 2, 0, 0 | `a` disabled, `b` effective weight 0: the object sits at its rest position |
| 1 | 15 | 12, 14, 16, 18, 20, 20 | `a` disabled, `b` effective weight 1: x = 20 |

Before the fade, two actions at weight 1 blend to the average, 15. The r187 blending example states the rule the first row breaks: "Not only the start action, but also the end action must get a weight of 1 before fading" ✅[^ex-blending].

## Edge cases
- **Crossfade into a T-pose.** A forum user's `walkAction.crossFadeTo( idleAction, 1 )` faded to the T-pose until `idleAction.weight = 1` was set ✅[^forum-crossfade], the first row of the worked example.
- **`object.clone()` on a skinned character.** The usual clone does not keep `SkinnedMesh` and `Bone` relationships, because bones are not necessarily children of their skinned meshes; that is why `SkeletonUtils.clone` was added ✅[^pr-skel-clone].
- **Last frame lost.** Under `LoopOnce` with `clampWhenFinished` false, the finished action is disabled "so that this action has no further impact" ✅[^action-docs]; set `clampWhenFinished = true` to hold the last pose.
- **Interrupted actions.** `clampWhenFinished` "has no impact if the action is interrupted" ✅[^action-docs].
- **Ping-pong endings.** The docs give `zeroSlopeAtStart` and `zeroSlopeAtEnd` a default of `true` ✅[^action-docs], but r187 uses `ZeroSlopeEnding` at both ends under `LoopPingPong` and ignores them ✅[^action-src].
- **Hidden tabs.** The manual's game clamps each step to 1/20 s, because after a hidden tab returns a huge delta "might teleport characters across our game world" ✅[^m-game].

## Trade-offs
- **Weights vs play/stop.** The r187 blending example plays idle, walk and run at once and blends with weights ✅[^ex-blending]. Transitions are smooth, but every playing action costs an update each frame.
- **Clone per character.** Each cloned character needs its own `AnimationMixer` ✅[^m-game]; `SkeletonUtils.clone` reuses geometries and materials by reference ✅[^skelutils-src], so copies share their GPU data.

## Takeaways
- Call `mixer.update(delta)` every frame, or nothing moves.
- Give the target action a weight of 1 before `crossFadeTo`.
- Clone skinned characters with `SkeletonUtils.clone`, one mixer each.

## Verification status
- Verified: 25 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Animation system (manual)](https://threejs.org/manual/pages/animation-system.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Mental model, How it works 1. [^m-anim]
- [AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Mental model, How it works 3. [^mixer-docs]
- [AnimationAction](https://threejs.org/docs/pages/AnimationAction.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 4, Edge cases. [^action-docs]
- [src/animation/AnimationMixer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationMixer.js) — three.js authors, 2026. Rank 1. Backs: How it works 2–3. [^mixer-src]
- [src/animation/AnimationAction.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationAction.js) — three.js authors, 2026. Rank 1. Backs: How it works 4–5, Edge cases. [^action-src]
- [SkinnedMesh](https://threejs.org/docs/pages/SkinnedMesh.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 6. [^skinned-docs]
- [examples/jsm/utils/SkeletonUtils.js at r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/utils/SkeletonUtils.js) — three.js authors, 2026. Rank 1. Backs: How it works 6, Trade-offs. [^skelutils-src]
- [examples/webgl_animation_skinning_blending.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_animation_skinning_blending.html) — three.js authors, 2026. Rank 1. Backs: How it works 1, Worked example, Trade-offs. [^ex-blending]
- [Making a game (manual)](https://threejs.org/manual/pages/game.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Edge cases, Trade-offs. [^m-game]
- [SkeletonUtils: Add clone() helper for skinned meshes (#14494)](https://github.com/mrdoob/three.js/pull/14494) — three.js pull request, 2019 (milestone r103). Rank 6. Backs: Edge cases. [^pr-skel-clone]
- [AnimationAction.crossFadeTo not working?](https://discourse.threejs.org/t/animationaction-crossfadeto-not-working/63467) — three.js forum, 2024. Rank 6. Backs: Edge cases. [^forum-crossfade]
- `research/threejs/lab-2026-12-16/src/r4-animation-raycast.mjs` and `out/r4-animation-raycast.txt` — lab run, Node.js 24.22.1, three 0.187.0, 2026-12-16: a crossfade into weight 0 and into weight 1. [^lab]
- `threejs/animation-and-interaction/animation-and-interaction-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/animation-and-interaction/animation-and-interaction-reference.md` — action defaults, constants, track names.
- `threejs/textures-color-and-assets/load-a-gltf-model.md` — where `gltf.animations` comes from.
- `threejs/fundamentals/render-loop-and-resizing.md` — `Timer` and the loop that calls `mixer.update`.
