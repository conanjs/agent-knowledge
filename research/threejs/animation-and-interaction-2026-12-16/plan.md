# Research plan: Three.js r187 animation and interaction

- **Requested:** 2026-12-16, by V. One run of the Three.js topic research, subtopic `threejs/animation-and-interaction`.
- **Version:** three r187 (npm `three` 0.187.0, released 2026-10-30). Every Three.js claim must hold for r187.
- **Doc:** `doc.md`, `schema: deep-dive/v1`, `topic: threejs/animation-and-interaction` (folder exists: `knowledge/threejs/animation-and-interaction/index.md`, no docs yet).
- **MODE:** `full-verified`. **CAP:** 4 sources per profile.

## Question

How does Three.js r187 animate objects and let the user interact with them? Specifically:
1. The animation system: `AnimationMixer`, `AnimationClip`, `AnimationAction`, the `KeyframeTrack` types and their interpolation modes, `PropertyBinding` (track names and paths), weights, crossfading, loop modes, `clampWhenFinished`, `mixer.update(delta)`; skinning with `SkinnedMesh` and `Skeleton`; morph targets; cloning a skinned model with `SkeletonUtils.clone`.
2. Raycasting: `Raycaster.setFromCamera` with pointer coordinates in normalized device coordinates (NDC: x and y from -1 to +1 across the canvas), `intersectObject` / `intersectObjects` and `recursive`, layers, `params.Line.threshold` and `params.Points.threshold`, hits on `InstancedMesh` and `instanceId`, skinned and morphed meshes, the cost on large meshes.
3. GPU picking as the alternative to raycasting, and when to choose it.
4. Controls: `OrbitControls` (damping and why `update()` must run each frame), and the other controls in the addons.

## Sub-questions per profile

- **taxonomy:** name and define the parts and their relations: mixer / clip / action / track / binding; the `KeyframeTrack` subclasses and interpolation constants; loop-mode and blend-mode constants; `SkinnedMesh` / `Skeleton` / `Bone` and bind modes; morph target attributes and influences; `Raycaster` / `Intersection` fields / `Layers`; GPU picking; the list of controls classes in the addons. Must find the canonical r187 names and the terms the official docs and manual use, so later workers search for the right things. Seeds: the manual's animation-system page, the `AnimationMixer` and `Raycaster` docs.
- **ground-truth:** the exact r187 API contract: constructor and method signatures, defaults (for example `loop`, `repetitions`, `clampWhenFinished`, `zeroSlopeAtStart/End`, `weight`, `timeScale`, `Raycaster` `near`/`far`, `params` default thresholds, `recursive` default, `OrbitControls` `enableDamping`/`dampingFactor` defaults), the events the mixer fires (`loop`, `finished`), what `crossFadeTo` / `fadeIn` / `warp` / `syncWith` do, what `PropertyBinding` path syntax accepts, how `Raycaster.intersectObject` sorts and filters hits (`near`/`far`, layers test, `recursive`), what `Mesh.raycast` does (bounding sphere test, skinned and morph-aware positions), what `InstancedMesh.raycast` returns (`instanceId`). Must cite the r187 API docs and the r187 source tag. Seeds: the `AnimationAction`, `AnimationClip`, `KeyframeTrack`, `SkinnedMesh`, `OrbitControls` docs and `src/core/Raycaster.js` at r187.
- **practitioner:** how the project's own manual and examples use these in practice: the render-loop pattern with `Clock` / `Timer` and `mixer.update(delta)`, playing and crossfading glTF animations, mapping pointer events to NDC (including canvas offset and device pixel ratio), picking with raycasting versus GPU picking (render IDs to a render target, read one pixel), `OrbitControls` with damping in the loop, cloning a loaded skinned model. Must find worked examples with real code and observed behaviour. Seeds: the manual's picking and load-gltf pages.
- **pitfall:** what goes wrong and why: forgetting `mixer.update` or `controls.update` with damping; `clampWhenFinished` with `LoopOnce`; crossfading actions that are not playing or have weight 0; one mixer per root and shared clips; `Object3D.clone()` on a skinned model breaking the skeleton binding (hence `SkeletonUtils.clone`); raycasting with pixel coordinates instead of NDC, or with a stale camera matrix; missed hits from a stale bounding sphere or box after moving vertices, from `side` (back faces), from layers, or on skinned / morphed meshes; raycast cost on large meshes (no built-in acceleration structure); `instanceId` with a stale `InstancedMesh` bounding sphere. Each misconception needs the false belief, what holds instead, the harm, and the fix, from a source. Seeds: the manual FAQ, `src/objects/Mesh.js` and `src/objects/InstancedMesh.js` at r187.

## Out of scope, and docs to link instead

- Out of scope (other runs or topics): loading glTF files (only what animation needs: `gltf.animations`, the scene root for the mixer), materials, renderers and TSL (Three.js Shading Language), post-processing, performance tuning beyond raycast cost, releases and migration.
- Link, do not repeat:
  - `knowledge/javascript/browser/ui-events-mouse-pointer-keyboard.md`: pointer events, the event order and pointer capture.
  - `knowledge/javascript/browser/element-geometry-and-scrolling.md`: `getBoundingClientRect` and client coordinates, used to compute NDC.
  - `knowledge/javascript/browser/css-and-javascript-animation.md`: `requestAnimationFrame`.
  - `knowledge/floating-point/binary-formats.md`: binary32 (Float32) precision of keyframe and vertex arrays.
  - `knowledge/performance/measurement/benchmarking-methodology.md` and `knowledge/performance/measurement/profiling-and-flame-graphs.md`: measuring raycast cost.
  - `knowledge/threejs/index.md` and the sibling subtopics (`fundamentals/`, `textures-color-and-assets/`, `performance/`) by path, once they have docs.
- No doc in `knowledge/` covers Three.js yet (all `threejs/` subtopic indexes are empty).

## Source rules for this run

- threejs.org and github.com/mrdoob/three.js are not in `source-ranks.json`: rank them by tier B guide rule 2 (the project's own docs and repository, Rank 1).
- Prefer the r187 API docs (`https://threejs.org/docs/pages/<Class>.html`) and source (`https://github.com/mrdoob/three.js/blob/r187/src/...`). Manual pages: `https://threejs.org/manual/pages/<page>.html` (list: `https://threejs.org/manual/list.json`). When the manual and the r187 docs or source disagree, the r187 docs or source govern; the manual's version goes under `## 6.` as outdated.
- Code probes cannot import `three` (no network, no npm packages in the harness), so the doc has no probe that needs it. Behaviour claims the sources do not settle are listed in the report as lab candidates.
- Eight other sessions fetch sources at the same time: each worker backs off on HTTP 429 rather than retrying hard.

## Seeds per profile

- taxonomy: https://threejs.org/manual/pages/animation-system.html, https://threejs.org/docs/pages/AnimationMixer.html, https://threejs.org/docs/pages/Raycaster.html
- ground-truth: https://threejs.org/docs/pages/AnimationAction.html, https://threejs.org/docs/pages/AnimationClip.html, https://threejs.org/docs/pages/KeyframeTrack.html, https://threejs.org/docs/pages/SkinnedMesh.html, https://threejs.org/docs/pages/OrbitControls.html, https://github.com/mrdoob/three.js/blob/r187/src/core/Raycaster.js
- practitioner: https://threejs.org/manual/pages/picking.html, https://threejs.org/manual/pages/load-gltf.html
- pitfall: https://threejs.org/manual/pages/faq.html, https://github.com/mrdoob/three.js/blob/r187/src/objects/Mesh.js, https://github.com/mrdoob/three.js/blob/r187/src/objects/InstancedMesh.js

Note: ground-truth has 6 seeds against a CAP of 4 sources. The worker saves the seeds it needs most for its sub-question (API docs first, the `Raycaster.js` source as one of them) and records which seeds it skipped; the pitfall profile already holds `Mesh.js` and `InstancedMesh.js`.

## Token estimate

- Workers: 4 × about 135k = about 540k.
- Judge: at most 80 ✅ claims × about 2,600 = about 210k per round; up to 3 rounds (1 + 2 patch rounds) = 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 150k to 250k.
- **Total:** about 0.9M (one judge round) to 1.4M (three rounds).
