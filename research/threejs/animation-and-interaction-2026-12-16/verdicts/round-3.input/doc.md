---
schema: deep-dive/v1
topic: threejs/animation-and-interaction
status: draft
applies-to: ["three.js r187 (npm three 0.187.0)", "docs and manual read 2026-12-16"]
last-updated: 2026-12-16
synthesized-into: []
tags: [threejs, animation, animation-mixer, animation-action, keyframe-track, property-binding, crossfade, skinning, skinned-mesh, skeleton, morph-targets, raycasting, raycaster, ndc, instanced-mesh, gpu-picking, orbit-controls, damping, skeletonutils]
ranked-sources: true
---

# Three.js r187 animation and interaction: the animation system, skinning, morph targets, raycasting, GPU picking and controls

## Summary

**TL;DR:** An `AnimationClip` holds keyframe data; an `AnimationMixer` plays it on one object, through one `AnimationAction` per clip, and only moves when you call `mixer.update(delta)` every frame. An action's real influence is its `weight` times any fade in progress, so a crossfade into an action whose weight is 0 fades into nothing. To find what the user points at, convert the pointer to normalized device coordinates (NDC, -1 to +1 across the canvas), call `Raycaster.setFromCamera`, then `intersectObjects`. Hits come back closest first; each mesh is tested against a cached bounding sphere and then triangle by triangle, with no acceleration structure. GPU picking (draw object ids offscreen, read one pixel) is the alternative when shaders deform geometry or textures have holes. `OrbitControls` with damping needs `controls.update()` every frame.

**Use this when:** a glTF character does not animate, snaps back at the end of a clip, or crossfades into a T-pose; you write a track name by hand; you clone a skinned character; a raycast misses objects that are on screen (back faces, layers, moved vertices or instances, skinned poses) or is slow; you choose between raycasting and GPU picking; damped `OrbitControls` stop moving or loop forever when rendering on demand.

**Depth:** the clip, track, mixer, action and binding parts and their r187 defaults; how `mixer.update` advances actions, fires `loop` and `finished`, and computes weights during fades, crossfades and warps; the `PropertyBinding` track-name syntax; `SkinnedMesh`, `Skeleton`, bind modes and `SkeletonUtils.clone`; morph target data on the mesh; `Raycaster` from `setFromCamera` through `Mesh.raycast` and `InstancedMesh.raycast`; GPU picking as the manual builds it; `OrbitControls` damping and rendering on demand; the list of controls addons. Read in the r187 source tag, the live API docs and the manual. Out of scope: loading glTF beyond `gltf.animations`, materials, renderers and TSL (Three.js Shading Language), post-processing, performance tuning beyond raycast cost, migration between releases. No code probe imports `three`: the two probes only run the manual's own coordinate arithmetic.

## 1. Mental model

**The problem.** A 3D app has to move things over time (walk cycles, facial expressions, a door opening) and answer "what is under the pointer?" so the user can act on it.

**Thesis for animation: data apart from playback.** The animation system can animate "the bones of a skinned and rigged model, morph targets, different material properties (colors, opacity, booleans), visibility and transforms", and animated properties "can be faded in, faded out, crossfaded and warped". The stored data "forms only the basis for the animations - actual playback is controlled by the `AnimationMixer`", which the manual compares to "a real mixer console, which can control several animations simultaneously, blending and merging them" ✅[^m-anim].

**Analogy.** A clip is a recorded track on tape; an action is one channel on the mixing desk with its own fader (weight), speed knob (time scale) and loop switch; the mixer is the desk, and nothing plays until someone moves time forward with `update(delta)`.

**Thesis for interaction: picking.** "Picking refers to the process of figuring out which object a user clicked on or touched", and "probably the most common way of picking is by doing raycasting which means to cast a ray from the mouse through the frustum of the scene and computing which objects that ray intersects". The other common way is GPU picking: "we render each object in a unique color offscreen. We then look up the color of the pixel corresponding to the mouse position" ✅[^m-picking].

**Scope.** Everything here is r187: the source files are read at the `r187` tag, and the live docs and manual where the source agrees with them. Pointer events, `getBoundingClientRect` and `requestAnimationFrame` are covered by the browser docs linked under Related; the render loop and `Timer` by the fundamentals deep dive.

## 2. Concept architecture

### 2.1 Animation parts

- **`AnimationClip`**: "usually holds the data for a certain activity of the object", for example one clip for a walk cycle, one for a jump; inside a clip, "the data for each animated property are stored in a separate `KeyframeTrack`" ✅[^m-anim]. With glTF, clips arrive as `gltf.animations` (§4.1).
- **`KeyframeTrack`** subclasses: the docs index lists `BooleanKeyframeTrack`, `ColorKeyframeTrack`, `NumberKeyframeTrack`, `QuaternionKeyframeTrack`, `StringKeyframeTrack` and `VectorKeyframeTrack`, and `PropertyBinding` and `PropertyMixer` in the same Core > Animation group ✅[^docs-index].
- **Track name → `PropertyBinding`**: each track's name says which property of which node it animates; `PropertyBinding` parses it and binds it (§3.5).
- **`AnimationMixer`**: "a player for animations on a particular object in the scene. When multiple objects in the scene are animated independently, one AnimationMixer may be used for each object" ✅[^mixer-docs].
- **`AnimationAction`**: decides "when a certain `AnimationClip` shall be played, paused or stopped on one of the mixers, if and how often the clip has to be repeated, whether it shall be performed with a fade or a time scaling", plus crossfading or synchronizing; **`AnimationObjectGroup`** is for "a group of objects to receive a shared animation state" ✅[^m-anim].

### 2.2 Skinning and morph targets

- **`SkinnedMesh`**: "Next to a valid skeleton, the skinned mesh requires skin indices and weights as buffer attributes in its geometry", which define which bones affect each vertex ✅[^skinned-docs].
- **Bind modes**: `AttachedBindMode` (`'attached'`): "The skinned mesh shares the same world space as the skeleton"; `DetachedBindMode` (`'detached'`): it does not, which "is useful when a skeleton is shared across multiple skinned meshes" ✅[^const-src].
- **Morph targets**: the geometry holds extra positions in `geometry.morphAttributes`; the mesh holds `morphTargetInfluences` (weights, typically 0 to 1) and `morphTargetDictionary` (name to index), both `undefined` until `updateMorphTargets()` finds morph attributes in the geometry ✅[^mesh-src].

### 2.3 Interaction parts

- **`Raycaster`** holds a `ray`, `near`, `far`, a `camera` (set by `setFromCamera`), `layers` (a `Layers` object "to selectively ignore 3D objects") and `params` (per-object-type settings).
- **`Raycaster~Intersection`**, one per hit: `distance` (from the ray origin), `distanceToRay` (only some objects such as `Points`), `point` (world coordinates), `face`, `faceIndex`, `object`, `uv`, `uv1`, `normal` (interpolated), `instanceId` (for `InstancedMesh`) and `batchId` (for `BatchedMesh`) ✅[^ray-src]. A mesh hit's `face` is `{ a, b, c, normal, materialIndex }`, and the hit also gets a `barycoord` field the typedef does not list ✅[^mesh-src].
- **Controls**: the docs list a base `Controls` class under Core > Extras, and under Addons > Controls: `ArcballControls`, `DragControls`, `FirstPersonControls`, `FlyControls`, `MapControls`, `OrbitControls`, `PointerLockControls`, `TrackballControls` and `TransformControls` ✅[^docs-index]. This doc covers `OrbitControls` only; the other eight have no source in this run.

## 3. How it works

### 3.1 One frame: `mixer.update(delta)`

1. The app calls `mixer.update( deltaTime )`, "usually done in the render loop by passing the delta time from Clock or Timer".
2. The mixer multiplies `deltaTime` by its own `timeScale` first (`deltaTime *= this.timeScale`) ✅[^mixer-src]. Setting the mixer's `timeScale` "to 0 and later back to 1 is a possibility to pause/unpause all actions that are controlled by this mixer" ✅[^mixer-docs].
3. Each active action advances its own time and weight (§3.2, §3.3) and writes the blended values into the bound properties.

Nothing moves between calls: a mixer that is never updated leaves the model in its current pose.

### 3.2 Actions: creation, time and loop modes

- **Creation.** `mixer.clipAction( clip, optionalRoot, blendMode )` creates the action if none exists for that clip and root; "calling this method several times with the same clip and root parameters always returns the same action", but the code returns the existing action only when its `blendMode` also matches (§3.4). When `blendMode` is omitted it takes the clip's `blendMode`, or `NormalAnimationBlendMode` if the clip is not found; a clip given by name that the mixer does not know returns `null` ✅[^mixer-src].
- **`LoopOnce`.** When time reaches the clip's end (or 0 when playing backwards), the action sets `paused = true` if `clampWhenFinished` is true, otherwise `enabled = false`, and the mixer dispatches `{ type: 'finished', action, direction }` ✅[^action-src].
- **`LoopRepeat` and `LoopPingPong`.** On each wrap the action counts loops and computes `pending = repetitions - loopCount`. At `pending <= 0` it stops the same way (paused or disabled, time clamped) and dispatches `finished`; otherwise it dispatches `{ type: 'loop', action, loopDelta }`, and a ping-pong action plays the odd rounds backwards (`duration - time`) ✅[^action-src]. With the default `repetitions` of `Infinity` (§5.1), `pending` never reaches 0, so a repeating action never fires `finished`.
- **Endings.** The interpolant settings start as `ZeroCurvatureEnding` at both ends. Under ping-pong both ends become `ZeroSlopeEnding`; otherwise `zeroSlopeAtStart` and `zeroSlopeAtEnd` choose `ZeroSlopeEnding` or `ZeroCurvatureEnding` at the clip's first start and last end, and `WrapAroundEnding` is used between repetitions ✅[^action-src].

### 3.3 Weights, fades, crossfades and warps

- **Effective weight.** Each update, a disabled action gets weight 0. An enabled one gets `weight`, multiplied by the fade interpolant's value while a fade runs; when a fade ends at 0, the action sets `enabled = false` ✅[^action-src].
- **`fadeIn(d)` / `fadeOut(d)`** schedule that interpolant from 0 to 1 and from 1 to 0 over `d` seconds.
- **`crossFadeFrom( other, d, warp )`** calls `other.fadeOut(d)` and `this.fadeIn(d)`; with `warp === true` it also calls `other.warp( 1.0, outDuration / inDuration, d )` and `this.warp( inDuration / outDuration, 1.0, d )`, where the durations are the two clips' durations; **`crossFadeTo( other, d, warp )`** is `other.crossFadeFrom( this, d, warp )` ✅[^action-src].
- **Consequence.** Because the fade multiplies `weight`, a crossfade cannot raise an action whose `weight` is 0: the incoming action stays at 0 while the outgoing one fades to 0 and is disabled (§6.4).
- **`setEffectiveWeight(w)`** sets `weight`, sets the effective weight to 0 if the action is disabled, and stops any fade; **`syncWith(other)`** copies `time` and `timeScale` and stops warping ✅[^action-src]. `warp( start, end, d )` changes `timeScale` gradually from `start` to `end` over `d`.

### 3.4 Blending modes

`NormalAnimationBlendMode` (2500) is the default blend mode; `AdditiveAnimationBlendMode` (2501) "can be used to layer motions on top of each other to build complex performances from smaller re-usable assets" (§5.2). The mode is chosen per action at creation: the `AnimationAction` constructor defaults `blendMode` to `clip.blendMode` and `localRoot` to `null`, and `blendMode` stays a public property that the action reads on every update ✅[^action-src]. `clipAction` returns an existing action only when its `blendMode` matches the one asked for; otherwise it creates a new action ✅[^mixer-src].

### 3.5 Binding a track name to a property

1. **Parse.** `PropertyBinding.parseTrackName` accepts forms such as `nodeName.property`, `nodeName.property[accessor]`, `nodeName.material.property[accessor]`, `uuid.objectName[objectIndex].propertyName[propertyIndex]`, `parentName/nodeName.property` and `.bone[Armature.DEF_cog].position`. The characters `[`, `]`, `.`, `:` and `/` are reserved for this syntax, and a name it cannot parse throws `Error( 'THREE.PropertyBinding: Cannot parse trackName: ' … )` ✅[^binding-src].
2. **Find the node.** `findNode` returns the root itself when the node name is empty, `.`, or the root's `name` or `uuid`; otherwise it looks up a bone by name in `root.skeleton`, then searches the children by `name` or `uuid`.
3. **Find the property.** For `morphTargetInfluences[name]`, the name is turned into an index through `morphTargetDictionary`; a property that does not exist logs an error ("Trying to update property for track: … but it wasn't found.") and returns, without throwing ✅[^binding-src].

### 3.6 Raycasting: from pointer to sorted hits

1. **Build the ray.** `setFromCamera( coords, camera )` takes "2D coordinates of the mouse, in normalized device coordinates (NDC). X and Y components should be between `-1` and `1`". For a `PerspectiveCamera` the origin is the camera position from `camera.matrixWorld` and the direction goes through `(x, y, 0.5)` unprojected; for an `OrthographicCamera` the origin is set in the camera's plane and the direction is -Z transformed by `camera.matrixWorld`; any other camera type logs "Unsupported camera type" ✅[^ray-src]. The method reads `camera.matrixWorld` as it is and does not update it.
2. **Walk the objects.** `intersectObject( object, recursive = true, intersects = [] )` and `intersectObjects( objects, recursive = true, intersects = [] )` call an internal `intersect` per object. It calls `object.raycast()` only if `object.layers.test( raycaster.layers )` passes; if `raycast()` returns `false`, the children are skipped; with `recursive` true it then visits the children, so a child is still tested when its parent fails the layers test.
3. **Sort.** The array is sorted by `distance`, closest first ✅[^ray-src].

### 3.7 `Mesh.raycast`, step by step

1. Return if the mesh has no material. If `geometry.boundingSphere` is `null`, compute it; otherwise use it as it is. Transform it by `matrixWorld`; if the ray misses it (or meets it beyond `far - near`), return with no triangle tested.
2. Move the ray into local space. If `geometry.boundingBox` is not `null` and the ray misses it, return.
3. Walk the index (or the positions) three entries at a time across the draw range and groups, testing every triangle ✅[^mesh-src]. There is no spatial acceleration structure on this path.
4. Read each corner with `getVertexPosition()`, which is documented as returning "the local-space position of the vertex at the given index, taking into account the current animation state of both morph targets and skinning". In `Mesh` it adds the morph targets from `geometry.morphAttributes.position` when `morphTargetInfluences` exist, skips targets with influence 0, and treats the morph data as offsets when `geometry.morphTargetsRelative` is true.
5. Test the triangle by `material.side`: `BackSide` tests the reversed triangle with culling, `FrontSide` culls back faces, `DoubleSide` tests both; a hit whose world distance is below `near` or above `far` is dropped ✅[^mesh-src].

### 3.8 `InstancedMesh.raycast`

It computes `this.boundingSphere` only if it is `null`, returns with no hits if the ray misses that sphere, then, for each instance up to `count`, runs a full `Mesh` raycast with the instance's world matrix; each hit gets `instanceId` set to the instance index and `object` set to the `InstancedMesh` itself ✅[^inst-src]. Cost grows with instances times triangles.

### 3.9 GPU picking, as the manual builds it

1. A second scene, filled with copies of the meshes whose material draws each object's id as its color, plus a 1×1 `WebGLRenderTarget` and a 4-byte `Uint8Array`.
2. The picking material sets `blending` to `NoBlending` "so that the id is not multiplied by alpha".
3. `camera.setViewOffset(...)` so only the one pixel under the pointer is rendered, then render the picking scene into the target, `clearViewOffset()`, `readRenderTargetPixels( pickingTexture, 0, 0, 1, 1, pixelBuffer )`, and rebuild the id from the red, green and blue bytes ✅[^m-picking].

### 3.10 `OrbitControls` damping

`enableDamping` adds inertia; "if this is enabled, you must call update() in your animation loop", and the same holds for `autoRotate` ✅[^orbit-docs]. Each `update()` moves the camera one damped step; when nothing calls it, the remaining motion does not happen.

## 4. Worked examples

§4.1, §4.2 and §4.4 walk through the project's own example code, not recorded runs; §4.3 has a run with its output (probe-01), and §4.5 the behaviour the manual reports from its demos.

### 4.1 Blending and crossfading glTF animations (r187 example)

`examples/webgl_animation_skinning_blending.html` at r187:

- creates `timer = new THREE.Timer()` and calls `timer.connect( document )`;
- after loading, builds `mixer = new THREE.AnimationMixer( model )` and `idleAction = mixer.clipAction( animations[ 0 ] )`, `walkAction = mixer.clipAction( animations[ 3 ] )`, `runAction = mixer.clipAction( animations[ 1 ] )`;
- sets the three weights, then calls `play()` on all three actions, so blending is controlled by weights, not by which action plays;
- each frame takes `timer.getDelta()`, calls `mixer.update( mixerUpdateDelta )`, then `renderer.render( scene, camera )` ✅[^ex-blending].

The crossfade: "Not only the start action, but also the end action must get a weight of 1 before fading", so the example calls `setWeight( endAction, 1 )`, sets `endAction.time = 0`, then `startAction.crossFadeTo( endAction, duration, true )`. Its `setWeight` helper sets `action.enabled = true`, `setEffectiveTimeScale( 1 )` and `setEffectiveWeight( weight )`, because "crossFadeTo() disables its start action and sets the start action's timeScale" to the ratio of the two durations. When the current action is not idle, it waits for the end of the current loop: it listens to the mixer's `'loop'` event and, when `event.action === startAction`, removes the listener and runs the crossfade ✅[^ex-blending].

### 4.2 Several copies of a skinned character (manual, "Making a Game")

```js
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
// for each loaded model:
const clonedScene = SkeletonUtils.clone(model.gltf.scene);
const root = new THREE.Object3D();
root.add(clonedScene);
scene.add(root);
const mixer = new THREE.AnimationMixer(clonedScene);
const firstClip = Object.values(model.animations)[0];
const action = mixer.clipAction(firstClip);
action.play();
mixers.push(mixer);
```

The manual clones `gltf.scene` with `SkeletonUtils.clone`, imported from `three/addons/utils/SkeletonUtils.js`, for skinned animated characters. It parents each clone to a new `Object3D` because "when we play animations the animation will apply animated positions to the nodes in the loaded scene which means we won't have control over those positions". "Each model we clone needs an AnimationMixer", whose root is the cloned scene, and "the default is for an action to play its clip in a loop forever". The render loop converts the `requestAnimationFrame` time to seconds (`now *= 0.001`), subtracts the previous time, and calls `update(deltaTime)` on every mixer ✅[^m-game]. Later the game clamps the step: `Math.min(globals.time - then, 1 / 20)`, because after a hidden tab returns "deltaTime would be huge and might teleport characters across our game world" ✅[^m-game].

### 4.3 Pointer to NDC, then raycast (manual, "Picking")

The manual's conversion:

```js
function getCanvasRelativePosition(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width  / rect.width,
    y: (event.clientY - rect.top ) * canvas.height / rect.height,
  };
}
pickPosition.x = (pos.x / canvas.width ) *  2 - 1;
pickPosition.y = (pos.y / canvas.height) * -2 + 1;  // note we flip Y
```

It needs "a value that goes from -1 on the left to +1 on the right", and "from -1 on the bottom to +1 on the top", whatever the canvas size. Then `raycaster.setFromCamera(normalizedPosition, camera)`, `raycaster.intersectObjects(scene.children)`, and element `[0]` is "the closest one". The demo picks every frame, but picking "only when the user pressed the mouse down … is probably usually what you want" ✅[^m-picking].

A run with real numbers: an 800×600 canvas whose top-left corner is at (100, 50) in client coordinates, pointer at (500, 200).

```js verify id=probe-01 runtime=node24 expect="stdout:canvas-relative: 400 150, ndc: 0 0.5"
// The manual's two steps, pixel ratio 1: drawing buffer 800x600, CSS box 800x600 at (100, 50).
const canvas = { width: 800, height: 600 };
const rect = { left: 100, top: 50, width: 800, height: 600 };
const event = { clientX: 500, clientY: 200 };
const pos = {
  x: (event.clientX - rect.left) * canvas.width / rect.width,
  y: (event.clientY - rect.top) * canvas.height / rect.height,
};
const x = (pos.x / canvas.width) * 2 - 1;
const y = (pos.y / canvas.height) * -2 + 1;
console.log(`canvas-relative: ${pos.x} ${pos.y}, ndc: ${x} ${y}`);
```

Observed on 2026-12-16 in the harness under Node.js 24 (image `node:24.22.1-alpine`, Docker engine 29.9.2, kernel 6.18.58.1-microsoft-standard-WSL2), it printed `canvas-relative: 400 150, ndc: 0 0.5` ✅[^probe-01]. The pointer is at the horizontal centre and a quarter of the way down, which is NDC (0, 0.5) because Y is flipped.

### 4.4 `OrbitControls` with damping (r187 example)

`examples/misc_controls_orbit.html` at r187 builds `new OrbitControls( camera, renderer.domElement )`, sets `enableDamping = true` with the comment "an animation loop is required when either damping or auto-rotation are enabled", and `dampingFactor = 0.05`. Its `animate()` calls `controls.update()` every frame, "only required if controls.enableDamping = true, or if controls.autoRotate = true", and the commented-out `controls.addEventListener( 'change', render )` is for "static scenes (i.e., if there is no animation loop)" ✅[^ex-orbit].

### 4.5 Damping when rendering on demand (manual)

With `enableDamping` on, "we need to call controls.update in our render function", but then render cannot be called directly from the `change` event: "The controls will send us a change event and call render, render will call controls.update", an infinite loop. The fix is a flag:

```js
let renderRequested = false;
function render() {
  renderRequested = false;
  // resize check, then:
  renderer.render(scene, camera);
}
function requestRenderIfNotRequested() {
  if (!renderRequested) {
    renderRequested = true;
    requestAnimationFrame(render);
  }
}
controls.addEventListener('change', requestRenderIfNotRequested);
window.addEventListener('resize', requestRenderIfNotRequested);
```

Observed in the manual's demos: "The one above snaps when you press an arrow key or drag, the one below slides" ✅[^m-demand]. The page's code above does not show the `controls.update()` call inside `render`; add it there when damping is on.

## 5. Reference & invariants

### 5.1 Defaults

| Class | Member | Default | Note |
|---|---|---|---|
| `AnimationAction` | `loop` | `LoopRepeat` | set via `setLoop` |
| | `repetitions` | `Infinity` | no effect under `LoopOnce` |
| | `clampWhenFinished` | `false` | |
| | `enabled` | `true` | |
| | `timeScale` | `1` | 0 pauses, negative plays backwards |
| | `weight` | `1` | interval [0, 1] |
| | `zeroSlopeAtStart`, `zeroSlopeAtEnd` | `true` | ignored under ping-pong (§3.2) |
| `AnimationClip` | `name`, `duration`, `blendMode` | `''`, `-1`, `NormalAnimationBlendMode` | a negative duration is computed from the keyframes |
| `KeyframeTrack` | `DefaultInterpolation` | `InterpolateLinear` | time and value buffers `Float32Array` |
| `SkinnedMesh` | `bindMode` | `AttachedBindMode` | |
| `Raycaster` | `near`, `far` | `0`, `Infinity` | |
| | `params` | `{ Mesh: {}, Line: { threshold: 1 }, LOD: {}, Points: { threshold: 1 }, Sprite: {} }` | threshold in world units |
| `intersectObject(s)` | `recursive` | `true` | |
| `OrbitControls` | `enableDamping`, `dampingFactor` | `false`, `0.05` | |
| | `autoRotate`, `autoRotateSpeed` | `false`, `2` | 2 is "30 seconds per orbit at 60fps" |

Sources: the `AnimationAction` rows ✅[^action-docs], except the ping-pong note, which is from the r187 source (`_setEndings`) ✅[^action-src]; `AnimationClip` ✅[^clip-docs]; `KeyframeTrack` ✅[^track-docs]; `SkinnedMesh` ✅[^skinned-docs]; `Raycaster` and `recursive` ✅[^ray-src]; `OrbitControls` ✅[^orbit-docs].

### 5.2 Constants (r187)

| Group | Constants |
|---|---|
| Loop | `LoopOnce` 2200 (played once), `LoopRepeat` 2201 (jumps from end to start), `LoopPingPong` 2202 (alternately forward and backward) |
| Interpolation | `InterpolateDiscrete` 2300, `InterpolateLinear` 2301, `InterpolateSmooth` 2302, `InterpolateBezier` 2303 ("cubic Bezier curves with explicit 2D control points. Requires tangent data to be set on the track") |
| Ending | `ZeroCurvatureEnding` 2400, `ZeroSlopeEnding` 2401, `WrapAroundEnding` 2402 |
| Blend | `NormalAnimationBlendMode` 2500 (default), `AdditiveAnimationBlendMode` 2501 |
| Bind | `AttachedBindMode` `'attached'`, `DetachedBindMode` `'detached'` |

All values ✅[^const-src].

### 5.3 Rules

- `OrbitControls`: with `enableDamping` or `autoRotate` on, "you must call update() in your animation loop"; for a frame-rate-independent auto-rotate speed "you must pass the time deltaTime, in seconds, to update()"; and `controls.update()` "must be called after any manual changes to the camera's transform" ✅[^orbit-docs].
- `Raycaster.setFromCamera`: X and Y "should be between -1 and 1" (NDC) ✅[^ray-docs].
- `clampWhenFinished` "has no impact if the action is interrupted (it has only an effect if its last loop has really finished)" ✅[^action-docs].
- `SkinnedMesh` bounds: the bounding box "is not automatically computed by the engine; this method must be called by your app"; the bounding sphere is computed "once when it is needed, e.g., for ray casting", and "if the skinned mesh is animated, the bounding sphere should be recomputed per frame in order to reflect the current animation state" ✅[^skinned-docs].
- `InstancedMesh`: after `setMatrixAt`, "make sure you set the `needsUpdate` flag of InstancedMesh#instanceMatrix to `true` after updating all the matrices"; its bounding box "must be called by your app", and both bounds "may need to" be recomputed after `setMatrixAt` ✅[^inst-src].
- `SkeletonUtils.clone`: bones "must be descendants of the object passed to this method"; geometries and materials "are reused by reference" ✅[^skelutils-src].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Raycasting or GPU picking

| | Raycasting | GPU picking |
|---|---|---|
| Result | "exactly where the ray intersected the triangle" | the object id under one pixel |
| Cost | CPU, per triangle; "If you have objects with lots of triangles it might be slow" | every object "has to be drawn twice. Once to draw it for viewing and again to draw it for picking" |
| Shader deformation | wrong answer | correct (it draws what the GPU draws) |
| Transparent texture holes | not handled: "you can't" pick through them | handled, by writing the id only where alpha passes `alphaTest` |

Table cells from the picking manual, which also calls GPU picking "conceptually simple" but "more complicated to use than the ray casting method" ✅[^m-picking]. Choose GPU picking when shaders move vertices or textures cut holes; keep raycasting when you need the hit point or face.

### 6.2 Misconception: "raycasting cannot see skinned or morphed meshes"

- **Belief.** The picking manual says that for geometry deformed or morphed in a shader "JavaScript has no knowledge of that deformation and so will give the wrong answer. For example AFAIK you can't use this method with skinned objects" ✅[^m-picking].
- **What holds in r187.** The r187 source governs: `Mesh.raycast` tests triangles built from `getVertexPosition()`, which takes into account "the current animation state of both morph targets and skinning" (§3.7) ✅[^mesh-src]. Skinned raycasting was added by pull request #19178, milestone r116 (see "What can still miss"). What still holds from the manual: deformation done only in a custom shader is invisible to the CPU raycast.
- **Harm of acting on it.** Choosing GPU picking only because a glTF character is skinned pays the manual's stated cost, every object "drawn twice" (§6.1), and loses the exact hit point and face that raycasting returns.
- **What can still miss.** The author of pull request #19178 wrote in 2020 that "the object's bounding box is not affected by skinning" and suggested telling users "you need to scale your bounding box up a bit" ✅[^pr-skin-raycast]. In r187, the `SkinnedMesh` docs say the bounding sphere is computed once and "should be recomputed per frame" for an animated mesh (§5.3): a pose that leaves the first sphere can be missed until you call `computeBoundingSphere()`.

### 6.3 Misconception: "the bounding sphere follows the vertices or instances I moved"

- **Belief.** After editing positions or calling `setMatrixAt`, the raycaster sees the new shape.
- **What holds.** `Mesh.raycast` ✅[^mesh-src] and `InstancedMesh.raycast` ✅[^inst-src] compute the bounding sphere only when it is `null` and return before testing any triangle or instance when the ray misses it (§3.7, §3.8). The `InstancedMesh` comment says the engine computes the sphere "when it is needed", and adds that "you may need to recompute the bounding sphere if an instance is transformed via InstancedMesh#setMatrixAt".
- **Harm.** A user on three 0.152.0 moved instances with `setMatrixAt` and `instanceMatrix.needsUpdate = true`; they were then "not picked up by the raycaster reliably anymore. They actually are picked up, sometimes, depending on the camera angle".
- **Fix.** Call `computeBoundingSphere()` after moving instances (the same thread: "the raycaster first checks intersection with the overall bounding sphere of the InstancedMesh so the issue is fixed with a call to InstancedMesh#computeBoundingSphere") ✅[^forum-instanced]. For a plain `Mesh` with edited positions, recompute `geometry.computeBoundingSphere()` (and the box, if one exists), since `raycast` only computes it when `null` (§3.7).

### 6.4 Misconception: "`crossFadeTo` drives one action to 0 and the other to 1"

- **Belief.** A forum user expected exactly that, and asked: "Isn't a cross fade supposed to animate one to 0, and the other to 1? Is it a bug?"
- **What holds.** The fade multiplies the action's own `weight` (§3.3) ✅[^action-src]. An incoming action whose `weight` is 0 stays at 0, and the outgoing one is disabled when its fade reaches 0. The r187 example states the rule: "Not only the start action, but also the end action must get a weight of 1 before fading" ✅[^ex-blending].
- **Harm.** `walkAction.crossFadeTo(idleAction, 1)` "fades the walk animation to the rest T-pose", with no error ✅[^forum-crossfade].
- **Fix.** Set the target's weight first (`idleAction.weight = 1` in the thread, confirmed to work ✅[^forum-crossfade]; or the example's `setWeight( endAction, 1 )`, which also re-enables the action and resets its time scale, §4.1).

### 6.5 Misconception: "`object.clone()` clones a skinned character"

- **Belief.** `gltf.scene.clone()` gives an independent, animatable copy.
- **What holds.** The usual `object.clone()` does not preserve `SkinnedMesh`/`Bone` relationships, because "bones are not necessarily children of the SkinnedMesh(es?) they're associated with", so pull request #14494 (milestone r103) added `SkeletonUtils.clone( object )` ✅[^pr-skel-clone]. In r187 it clones "the given 3D object and its descendants, ensuring that any `SkinnedMesh` instances are correctly associated with their bones" ✅[^skelutils-src].
- **Harm.** Copies whose skinned meshes are not associated with their own cloned bones; the PR closes issues #5878 and #11574 about cloned skinned meshes ✅[^pr-skel-clone].
- **Fix.** `SkeletonUtils.clone`, one mixer per clone, as in §4.2.

### 6.6 Misconception: "every face of a mesh can be hit"

- **What holds.** "For meshes, faces must be pointed towards the origin of the ray in order to be detected; intersections of the ray passing through the back of a face will not be detected", unless `Material#side` is `THREE.DoubleSide` ✅[^ray-src].
- **Harm.** A ray that reaches a face from its back, for example from inside a closed mesh, gets no hit from that face, and no error: "intersections of the ray passing through the back of a face will not be detected" ✅[^ray-src]. The FAQ notes that the same default makes those faces invisible when rendering ✅[^m-faq].
- **Fix.** `material.side = THREE.DoubleSide` for objects that must be hit from both sides. Also, "a ray hitting a triangle mesh exactly along an edge shared by two faces may be reported by both faces" (same source): de-duplicate when you count hits.

### 6.7 Misconception: "`setFromCamera` takes pixel coordinates"

- **What holds.** It takes NDC: "X and Y components should be between -1 and 1" ✅[^ray-docs]. And three.js "doesn't validate inputs in most cases" ✅[^m-faq].
- **Harm.** Pixel values such as `clientX`/`clientY` are not rejected; the FAQ files this under "strange results for invalid inputs", and the ray simply points somewhere other than under the pointer.
- **Fix.** Convert as in §4.3, subtracting the canvas's `getBoundingClientRect()` offset first.

### 6.8 Misconception: "raycasting a big mesh is cheap"

The manual's estimate: "If your scene has 1000 objects and each object has 1000 triangles then 1 million triangles will need to be checked" ✅[^m-picking]. r187 has no acceleration structure on the `Mesh` path (§3.7), and an `InstancedMesh` repeats the full mesh test per instance (§3.8). Narrow the work: raycast on pointer down rather than every frame (§4.3), pass a short list of objects instead of `scene.children`, use `layers`, or switch to GPU picking.

### 6.9 Other pitfalls

- **`clampWhenFinished` left false with `LoopOnce`.** At the end the action is disabled, "so that this action has no further impact" ✅[^action-docs], so its last pose is no longer applied. Set `clampWhenFinished = true` to hold the last frame.
- **Waiting for `finished` on a repeating action**: with `repetitions` at `Infinity` it never fires (§3.2); listen to `loop`, or set a finite `repetitions`.
- **Unclamped delta.** The r187 blending example passes `timer.getDelta()` unclamped (§4.1), while the game page clamps to 1/20 s against hidden-tab jumps (§4.2). Whether `Timer` with `connect(document)` already absorbs hidden-tab time is in the fundamentals deep dive, not here.
- **`zeroSlopeAtStart`/`zeroSlopeAtEnd` under ping-pong.** The API docs give both a default of `true` "without separate clips for start, loop and end", with no condition ✅[^action-docs]; the r187 source ignores both under `LoopPingPong` and uses `ZeroSlopeEnding` at both ends (§3.2). The source governs.

### 6.10 Device pixel ratio in the manual's GPU picker ⚖️ open conflict

- **Side A.** `getCanvasRelativePosition` already scales CSS pixels to drawing-buffer pixels with `canvas.width / rect.width` (§4.3) ✅[^m-picking]. Rank 1.
- **Side B.** The GPU version keeps that position in pixels and then passes `cssPosition.x * pixelRatio | 0` (with `pixelRatio = renderer.getPixelRatio()`) as the 1×1 rectangle's position inside the full `drawingBufferWidth` ✅[^m-picking]. Rank 1.
- **What the arithmetic gives.** With a pixel ratio of 2 (drawing buffer 800×600 for a 400×300 CSS box), the page's two steps put the rectangle at (400, 300) for a pointer whose drawing-buffer position is (200, 150): the block below, run on 2026-12-16 under Node.js 24 (image `node:24.22.1-alpine`, Docker engine 29.9.2, kernel 6.18.58.1-microsoft-standard-WSL2), printed `buffer position: 200 150, setViewOffset rect: 400 300` ✅[^probe-02]. With a pixel ratio of 1 the two agree. No source in this run says which the manual intends; until a lab run settles it, convert once, either by `canvas.width / rect.width` or by the pixel ratio, not both.

```js verify id=probe-02 runtime=node24 expect="stdout:buffer position: 200 150, setViewOffset rect: 400 300"
// The picking manual's two steps, pixel ratio 2: drawing buffer 800x600, CSS box 400x300 at (0, 0).
const canvas = { width: 800, height: 600 };
const rect = { left: 0, top: 0, width: 400, height: 300 };
const event = { clientX: 100, clientY: 75 };
const cssPosition = {
  x: (event.clientX - rect.left) * canvas.width / rect.width,
  y: (event.clientY - rect.top) * canvas.height / rect.height,
};
const pixelRatio = 2; // renderer.getPixelRatio()
console.log(`buffer position: ${cssPosition.x} ${cssPosition.y}, setViewOffset rect: ${cssPosition.x * pixelRatio | 0} ${cssPosition.y * pixelRatio | 0}`);
```

## References

- [AnimationAction](https://threejs.org/docs/pages/AnimationAction.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §5.1, §5.3, §6.9. [^action-docs]
- [AnimationClip](https://threejs.org/docs/pages/AnimationClip.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §5.1. [^clip-docs]
- [KeyframeTrack](https://threejs.org/docs/pages/KeyframeTrack.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §5.1. [^track-docs]
- [AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2.1, §3.1 timeScale. [^mixer-docs]
- [SkinnedMesh](https://threejs.org/docs/pages/SkinnedMesh.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2.2, §5.1, §5.3, §6.2. [^skinned-docs]
- [OrbitControls](https://threejs.org/docs/pages/OrbitControls.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §3.10, §5.1, §5.3. [^orbit-docs]
- [Raycaster](https://threejs.org/docs/pages/Raycaster.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §5.3 NDC range, §6.7. [^ray-docs]
- [three.js docs index](https://threejs.org/docs/) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2.1 class list, §2.3 controls list. [^docs-index]
- [src/constants.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/constants.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.2 bind modes, §5.2. [^const-src]
- [src/animation/AnimationAction.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationAction.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.2, §3.3, §3.4, §6.4. [^action-src]
- [src/animation/AnimationMixer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationMixer.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.1, §3.2 clipAction, §3.4. [^mixer-src]
- [src/animation/PropertyBinding.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/PropertyBinding.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.5. [^binding-src]
- [src/core/Raycaster.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Raycaster.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.3, §3.6, §5.1, §6.6. [^ray-src]
- [src/objects/Mesh.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/Mesh.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.2 morph targets, §2.3 face and barycoord, §3.7, §6.2, §6.3. [^mesh-src]
- [src/objects/InstancedMesh.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/InstancedMesh.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.8, §5.3, §6.3. [^inst-src]
- [examples/jsm/utils/SkeletonUtils.js at r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/utils/SkeletonUtils.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §5.3, §6.5. [^skelutils-src]
- [examples/webgl_animation_skinning_blending.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_animation_skinning_blending.html) — three.js authors, 2026 (tag r187). Rank 1. Backs: §4.1, §6.4. [^ex-blending]
- [examples/misc_controls_orbit.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/misc_controls_orbit.html) — three.js authors, 2026 (tag r187). Rank 1. Backs: §4.4. [^ex-orbit]
- [Animation System](https://threejs.org/manual/pages/animation-system.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §1, §2.1. [^m-anim]
- [Picking](https://threejs.org/manual/pages/picking.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §1, §3.9, §4.3, §6.1, §6.2, §6.8, §6.10. [^m-picking]
- [Making a Game](https://threejs.org/manual/pages/game.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §4.2. [^m-game]
- [Rendering on Demand](https://threejs.org/manual/pages/rendering-on-demand.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §4.5. [^m-demand]
- [FAQ](https://threejs.org/manual/pages/faq.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §6.6, §6.7. [^m-faq]
- [SkinnedMesh: Apply skinning while raycasting (#19178)](https://github.com/mrdoob/three.js/pull/19178) — GitHub pull request by donmccurdy, 2020 (milestone r116). Rank 6. Backs: §6.2. [^pr-skin-raycast]
- [SkeletonUtils: Add clone() helper for skinned meshes (#14494)](https://github.com/mrdoob/three.js/pull/14494) — GitHub pull request by donmccurdy, 2019 (milestone r103). Rank 6. Backs: §6.5. [^pr-skel-clone]
- [Raycast fails after modifying the instance matrices](https://discourse.threejs.org/t/raycast-fails-after-modifying-the-instance-matrices/53791) — three.js forum, 2023. Rank 6. Backs: §6.3. [^forum-instanced]
- [AnimationAction.crossFadeTo not working?](https://discourse.threejs.org/t/animationaction-crossfadeto-not-working/63467) — three.js forum, 2024. Rank 6. Backs: §6.4. [^forum-crossfade]
- `probes/probe-01.js` — verify, Node.js 24 (image `node:24.22.1-alpine`, Docker engine 29.9.2, kernel 6.18.58.1-microsoft-standard-WSL2), prints `canvas-relative: 400 150, ndc: 0 0.5`. [^probe-01]
- `probes/probe-02.js` — verify, Node.js 24 (image `node:24.22.1-alpine`, Docker engine 29.9.2, kernel 6.18.58.1-microsoft-standard-WSL2), prints `buffer position: 200 150, setViewOffset rect: 400 300`. [^probe-02]

## Related

- [Three.js](../index.md) — the topic index; sibling subtopics: [fundamentals](../fundamentals/index.md), [geometry and materials](../geometry-and-materials/index.md), [textures, color and assets](../textures-color-and-assets/index.md), [performance](../performance/index.md).
- [Three.js r187 fundamentals deep dive](../fundamentals/fundamentals-deep-dive.md) and [render loop and resizing](../fundamentals/render-loop-and-resizing.md) — `setAnimationLoop`, `Timer` versus `Clock`, pixel ratio; [scene graph and transforms](../fundamentals/scene-graph-and-transforms.md) — `matrixWorld` and layers.
- [BufferGeometry and attributes](../geometry-and-materials/buffergeometry-and-attributes.md) — position attributes, bounding volumes and `needsUpdate`.
- [UI events: mouse, pointer and keyboard](../../javascript/browser/ui-events-mouse-pointer-keyboard.md) — pointer events, event order and pointer capture.
- [Element geometry and scrolling](../../javascript/browser/element-geometry-and-scrolling.md) — `getBoundingClientRect` and client coordinates, used to compute NDC.
- [CSS and JavaScript animation](../../javascript/browser/css-and-javascript-animation.md) — `requestAnimationFrame` and background-tab throttling.
- [Binary formats](../../floating-point/binary-formats.md) — binary32 (Float32) precision of keyframe and vertex arrays.
- [Benchmarking methodology](../../performance/measurement/benchmarking-methodology.md) and [profiling and flame graphs](../../performance/measurement/profiling-and-flame-graphs.md) — measuring raycast cost.
