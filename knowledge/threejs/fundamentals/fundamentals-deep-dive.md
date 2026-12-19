---
schema: deep-dive/v1
topic: threejs/fundamentals
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "WebGLRenderer", "docs and manual read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: threejs/fundamentals/scene-graph-and-transforms.md, on: 2026-12-16 }
  - { path: threejs/fundamentals/cameras-and-depth-precision.md, on: 2026-12-16 }
  - { path: threejs/fundamentals/render-loop-and-resizing.md, on: 2026-12-16 }
tags: [threejs, scene-graph, object3d, transforms, matrices, camera, perspective-camera, orthographic-camera, depth-buffer, z-fighting, render-loop, resize, pixel-ratio, timer]
ranked-sources: true
---

# Three.js r187 fundamentals: scene graph, cameras, depth precision and the render loop

## Summary

**TL;DR:** Every placeable thing in Three.js is an `Object3D` node that stores its position, rotation and scale relative to its parent; `render()` turns those into world matrices, and a camera is a node whose projection matrix you rebuild with `updateProjectionMatrix()` after changing its settings. Depth precision is spread between `near` and `far`, so tight `near`/`far` values matter before any depth-buffer option. The loop belongs in `renderer.setAnimationLoop()`, timed with `Timer` (`Clock` is deprecated since r183), and the canvas's drawing buffer must match its display size.

**Use this when:** an object lands in the wrong place after re-parenting; `matrixWorld` looks one frame old; a camera stretches the image, clips objects or z-fights; you choose between `logarithmicDepthBuffer` and `reversedDepthBuffer`; you write a resize handler, set a pixel ratio, render on demand, or replace `Clock`.

**Depth:** the `Object3D` transform and its three update flags; how `updateMatrix`, `updateMatrixWorld` and `updateWorldMatrix` compose local into world matrices and when `render()` calls them; `add`, `attach`, `remove`; layers; `PerspectiveCamera` and `OrthographicCamera` with their defaults; depth precision and both depth-buffer options; `setAnimationLoop`, `setSize`, `setPixelRatio`; `Timer` and `Clock` read in the r187 source. Out of scope: geometry, materials, lights, the animation system, raycasting beyond layers, `WebGPURenderer` and TSL (Three.js Shading Language), post-processing, performance tuning, WebXR in depth.

## 1. Mental model

**The problem.** A 3D app has to say where every object is, look at the objects through a camera, and draw them every frame at the right size and pace. Three.js splits this into three jobs: the scene graph (where things are), the camera (how they are seen), and the renderer's loop (when, and how many pixels, it draws).

**Thesis.** `Object3D` is "the base class for most objects in three.js" and provides the properties and methods for manipulating objects in 3D space ✅[^obj-docs]. A scene graph is "a hierarchy of nodes in a graph where each node represents a local space" ✅[^m-scenegraph]. You set local values (position, rotation and scale relative to the parent); the library multiplies them down the tree into world matrices (§3.1). A camera is one more node, with a projection matrix on top.

**Analogy.** A fairground ride: a car spins on a small turntable that is bolted to a bigger turntable. The rider only knows "I sit 2 m from my turntable's centre"; where the rider is in the fairground follows from every turntable above. §4.1 shows the manual's solar system built this way.

**Axes and angles.** The camera "defaults to looking down the -Z axis with +Y up", and "most angles in three.js are in radians but for some reason the perspective camera takes degrees" ✅[^m-fund]. The r187 source states the same direction: "A camera looks down its local, negative z-axis by default" ✅[^cam-src].

**Scope.** `WebGLRenderer` in r187 uses WebGL 2; "WebGL 1 is not supported since r163" ✅[^webgl-docs]. `WebGPURenderer` belongs to `threejs/renderers-and-tsl/`.

## 2. Concept architecture

- **`Object3D`**, a node. It has one `parent` and a `children` array; a local transform made of `position`, `rotation` (Euler angles, in radians), `quaternion` and `scale`; an optional `pivot`, the point rotation and scale are applied around; `matrix` (local space) and `matrixWorld` (world space, identical to `matrix` when there is no parent); the flags `matrixAutoUpdate`, `matrixWorldAutoUpdate` and `matrixWorldNeedsUpdate`; an `up` direction used by methods such as `lookAt`; and `layers` ✅[^obj-docs].
- **An empty `Object3D`** has no geometry or material: "It just represents a local space", which makes it the tool for grouping children that should move together ✅[^m-scenegraph].
- **`Layers`** puts an object in 1 or more of 32 layers numbered 0 to 31, stored as a bit mask; by default every object is in layer 0 ✅[^layers].
- **`Camera`**, the abstract base of the cameras, adds `matrixWorldInverse` (the inverse of the world matrix), `projectionMatrix`, `projectionMatrixInverse` and `coordinateSystem` ✅[^cam-src]. It is an `Object3D`, so it sits in the graph like any node.
- **`PerspectiveCamera`** "is designed to mimic the way the human eye sees" and is "the most common projection mode used for rendering a 3D scene" ✅[^persp]. Its frustum, the viewing volume shaped like a pyramid with the tip cut off, is set by `fov`, `aspect`, `near` and `far`.
- **`OrthographicCamera`** keeps an object's size in the rendered image constant "regardless of its distance from the camera", which suits 2D scenes and UI (user interface) elements ✅[^ortho]. Its frustum is a box set by `left`, `right`, `top`, `bottom`, `near` and `far`.
- **`WebGLRenderer`** draws into `domElement`, a canvas it creates in the constructor if you did not pass one, and `render(scene, camera)` "Renders the given scene (or other type of 3D object) using the given camera" ✅[^webgl-docs]. It owns the loop (`setAnimationLoop`), the size (`setSize`, `setPixelRatio`) and the depth-buffer options.
- **`Timer`** times the frames (§3.6). The class it replaces, `Clock`, is marked "Deprecated: since r183" ✅[^clock-docs].

## 3. How it works

### 3.1 From local values to world matrices

1. **`updateMatrix()`** composes `matrix` from `position`, `quaternion` and `scale`; when `pivot` is not null it adjusts the translation so rotation and scale happen around the pivot; then it sets `matrixWorldNeedsUpdate = true` ✅[^obj-src].
2. **`updateMatrixWorld(force)`** calls `updateMatrix()` if `matrixAutoUpdate` is true. If `matrixWorldNeedsUpdate` or `force` is set, and `matrixWorldAutoUpdate` is true, it sets `matrixWorld` to a copy of `matrix` (no parent) or to `parent.matrixWorld` × `matrix`; it then clears the flag, sets `force = true`, and calls `updateMatrixWorld(force)` on every child. It reads the parent's `matrixWorld` as it is and never updates the parent ✅[^obj-src].
3. **`updateWorldMatrix(updateParents, updateChildren, force = false)`** first calls `parent.updateWorldMatrix(true, false)` when `updateParents` is true, updates itself the same way, and walks the children only when `updateChildren` is true. `getWorldPosition()` and `lookAt()` both call `updateWorldMatrix(true, false)` before they read `matrixWorld` ✅[^obj-src].
4. **`render()`** calls `scene.updateMatrixWorld()` when `scene.matrixWorldAutoUpdate` is true, and `camera.updateMatrixWorld()` only when the camera has no parent and its `matrixWorldAutoUpdate` is true; it then uploads `camera.projectionMatrix` as the `projectionMatrix` uniform and `camera.matrixWorldInverse` as `viewMatrix` ✅[^webgl-src]. A camera that has a parent is updated only by a walk that reaches it, for example as a descendant of the scene.
5. **Cameras** override `updateMatrixWorld`: after the base update they rebuild `matrixWorldInverse` from the world matrix with scale left out ("exclude scale from view matrix to be glTF conform") ✅[^cam-src].

Between two renders, nothing in this list runs unless your code calls it, so `matrixWorld` keeps its last computed value.

### 3.2 Re-parenting: `add`, `attach`, `remove`

- **`add(object)`** calls `object.removeFromParent()`, sets `object.parent = this` and pushes the object into `children`, since "an object can have at most one parent"; it changes no transform, so the object's local `position`, `rotation` and `scale` now count in the new parent's space. **`remove(object)`** sets `object.parent = null` and splices it out of `children`, and `removeFromParent()` calls `parent.remove(this)` ✅[^obj-src].
- **`attach(object)`** keeps the object's world transform: it updates its own world matrix and its ancestors', inverts it, multiplies by the old parent's world matrix, applies the result to the object with `applyMatrix4`, re-parents it, and updates the object's world matrix and its children's. It "does not support scene graphs having non-uniformly-scaled nodes(s)" ✅[^obj-src].

### 3.3 Layers

While collecting objects to draw, the renderer returns early for an object whose `visible` is false and otherwise keeps it only if `object.layers.test(camera.layers)` is true ✅[^webgl-src]. `test` returns true when the two `Layers` objects "have at least one layer in common" ✅[^layers]. The same membership "can also be used to filter out unwanted objects in ray-intersection tests when using Raycaster" ✅[^obj-docs].

### 3.4 Projection and depth precision

- The GPU's (graphics processing unit's) depth buffer is a per-pixel record of how far away the nearest surface is, used to decide what is in front; think of a ruler whose marks are dense at one end and sparse at the other. Its precision "is spread out between near and far", detailed close to the camera and coarse far from it: "The units start with near and slowly expand as they approach far" ✅[^m-cameras].
- **`logarithmicDepthBuffer`** (constructor option): "It may be necessary to use this if dealing with huge differences in scale in a single scene"; it "uses gl_FragDepth if available which disables the Early Fragment Test optimization and can cause a decrease in performance", and "It is ignored when a reversed depth buffer is in use" ✅[^webgl-docs]. When it is in effect, the renderer sets the shader uniform `logDepthBufFC` to `2.0 / (Math.log(camera.far + 1.0) / Math.LN2)` ✅[^webgl-src].
- **`reversedDepthBuffer`** (constructor option): it "Requires the EXT_clip_control extension" and is "a more faster and accurate version than logarithmic depth buffer"; `renderer.capabilities.reversedDepthBuffer` is true only if the option was set and the rendering context supports `EXT_clip_control` ✅[^webgl-docs]. The renderer switches the depth buffer to reversed only when that capability and the option are both true; with it on, `render()` marks any camera that is not yet reversed and calls `camera.updateProjectionMatrix()` itself ✅[^webgl-src].

### 3.5 The loop and the canvas size

- **`setAnimationLoop(callback)`** stores the callback, hands it to the WebXR (Web Extended Reality) manager with `xr.setAnimationLoop(callback)`, and starts the renderer's own frame loop, or stops it when `callback` is `null`; when an XR session starts the renderer stops its own loop, and it restarts it when the session ends ✅[^webgl-src].
- **`setSize(width, height, updateStyle = true)`**: while an XR device is presenting it warns "Can't change size while VR device is presenting" and returns; otherwise it sets `canvas.width = Math.floor(width * pixelRatio)` and `canvas.height` likewise, writes `canvas.style.width` and `height` in `px` only when `updateStyle` is true, and sets the viewport to `(0, 0, width, height)` ✅[^webgl-src].
- **`setPixelRatio(value)`** stores the ratio (1 until you set it) and calls `setSize(width, height, false)` with the last width and height ✅[^webgl-src].

### 3.6 Timing: `Timer` and `Clock`

- **`Timer.update(timestamp)`**: when the timer is connected and `document.hidden` is true, the delta becomes 0; otherwise delta = (current time − previous time) × timescale, and the elapsed time grows by the delta. **`connect(document)`** adds a `visibilitychange` listener when the browser has `document.hidden`; when the page becomes visible again the listener calls `reset()`, which moves the current time to now ✅[^timer-src].
- `update()`'s `timestamp` is in milliseconds, "Can be obtained from the requestAnimationFrame callback argument", and defaults to `performance.now`; `getDelta()` and `getElapsed()` return seconds, and the `update()` design lets you call them "multiple times per simulation step without getting different values" ✅[^timer-docs].
- **`Clock.getDelta()`** returns 0 on the first call when `autoStart` is on and the clock is not running; otherwise it returns `(performance.now() - oldTime) / 1000` and sets `oldTime` to now, with no page-visibility check. `getElapsedTime()` calls `getDelta()` internally ✅[^clock-src].

## 4. Worked examples

### 4.1 Solar system: `add` inherits the parent's scale

The manual scales the sun with `sunMesh.scale.set(5, 5, 5)`, sets `earthMesh.position.x = 10`, and adds the earth with `sunMesh.add(earthMesh)`. The earth comes out 5 times larger and 5 times farther away, because "Anything put in that space will be multiplied by 5", and the camera had to move from 50 to 150 units up to see it ✅[^m-scenegraph]. The fix is an empty node:

```js
const solarSystem = new THREE.Object3D();   // no geometry: just a local space
scene.add(solarSystem);
solarSystem.add(sunMesh);                   // sun keeps its 5x scale
const earthOrbit = new THREE.Object3D();
earthOrbit.position.x = 10;
solarSystem.add(earthOrbit);
earthOrbit.add(earthMesh);                  // earth no longer scaled by 5
```

With the sun and the earth's orbit node both children of `solarSystem`, the earth "is no longer scaled by 5x", and the Moon, hung on a `moonOrbit` node under `earthOrbit`, follows its looping path without any manual computation ✅[^m-scenegraph]. To look straight down, the manual sets `camera.position.set(0, 50, 0)`, `camera.up.set(0, 0, 1)` and `camera.lookAt(0, 0, 0)`, because "since we are looking straight down we need to tell the camera that positive Z is up" ✅[^m-scenegraph].

### 4.2 A first camera and loop (manual)

```js
const camera = new THREE.PerspectiveCamera(75, 2, 0.1, 5); // fov, aspect, near, far
camera.position.z = 2;
```

`fov` 75 is degrees in the vertical dimension; `aspect` is 2 because a canvas is 300x150 pixels by default; the camera sits at z = 2 looking down −Z, and its frustum runs from 0.1 to 5 units in front of it. The manual's loop converts the `requestAnimationFrame` time to seconds and sets `cube.rotation.x` and `cube.rotation.y` to it, so the cube "should turn around once on each axis in about 6.28 seconds" (2π radians) ✅[^m-fund]. §6.8 explains why r187 code drives the loop with `setAnimationLoop` instead.

### 4.3 Resize to the display size (manual)

```js
function resizeRendererToDisplaySize(renderer, maxPixelCount = 3840 * 2160) {
  const canvas = renderer.domElement;
  const pixelRatio = window.devicePixelRatio;
  let width = Math.floor(canvas.clientWidth * pixelRatio);
  let height = Math.floor(canvas.clientHeight * pixelRatio);
  const pixelCount = width * height;
  const renderScale = pixelCount > maxPixelCount ? Math.sqrt(maxPixelCount / pixelCount) : 1;
  width = Math.floor(width * renderScale);
  height = Math.floor(height * renderScale);
  const needResize = canvas.width !== width || canvas.height !== height;
  if (needResize) {
    renderer.setSize(width, height, false);
  }
  return needResize;
}
// in render(): if (resizeRendererToDisplaySize(renderer)) {
//   camera.aspect = canvas.clientWidth / canvas.clientHeight; camera.updateProjectionMatrix(); }
```

The manual builds this function in steps (display size from `clientWidth`/`clientHeight`, times `devicePixelRatio`, then a cap on the pixel count), passes `false` so `setSize` leaves the CSS size alone, and updates `camera.aspect` only when the function returns true ✅[^m-resp]. Two runs of the function, worked by hand:

| Display size (CSS pixels) | `devicePixelRatio` | Pixels before the cap | `renderScale` | `setSize` call |
|---|---|---|---|---|
| 800x600 | 2 | 1600 × 1200 = 1,920,000 | 1 (under 8,294,400) | `setSize(1600, 1200, false)` |
| 2560x1440 | 2 | 5120 × 2880 = 14,745,600 | √(8,294,400 / 14,745,600) = √0.5625 = 0.75 | `setSize(3840, 2160, false)` |

With the renderer's own pixel ratio left at 1, `setSize(1600, 1200, false)` makes the canvas 1600x1200 (§3.5).

### 4.4 The r187 example loop

The r187 example `webgl_animation_keyframes.html` creates `new THREE.Timer()` and calls `timer.connect(document)`; calls `renderer.setPixelRatio(window.devicePixelRatio)` and `renderer.setSize(window.innerWidth, window.innerHeight)`; starts the loop with `renderer.setAnimationLoop(animate)`, where `animate()` calls `timer.update()`, passes `timer.getDelta()` to `mixer.update(delta)` and renders; and its `window.onresize` sets `camera.aspect = window.innerWidth / window.innerHeight`, calls `camera.updateProjectionMatrix()` and then `renderer.setSize(window.innerWidth, window.innerHeight)` ✅[^ex-keyframes]. It sizes from the window and lets `setSize` write the CSS size; §4.3 sizes from CSS instead (see §6.7).

### 4.5 Render on demand (manual)

For a page that does not animate, rendering continuously wastes the device's power and, on a portable device, its battery, so the manual renders once and then only when something changes; with `OrbitControls` damping on, calling `render` straight from the controls' `change` event would loop forever, so it requests a frame through a flag that blocks duplicate requests ✅[^m-demand]. The manual's code, with the resize step left out:

```js
let renderRequested = false;
function render() {
  renderRequested = false;
  // resize check and camera update as in §4.3
  renderer.render(scene, camera);
}
render();
function requestRenderIfNotRequested() {
  if (!renderRequested) {
    renderRequested = true;
    requestAnimationFrame(render);
  }
}
controls.addEventListener('change', requestRenderIfNotRequested);
window.addEventListener('resize', requestRenderIfNotRequested);
```

### 4.6 Z-fighting on purpose (manual)

In the cameras demo, raising `near` to about 20 cuts off the front of objects and lowering `far` below about 35 makes the ground plane disappear. With `fov = 45`, `aspect = 2`, `near = 0.00001` and `far = 100` on a row of 20 spheres, the result "is an example of z fighting where the GPU on your computer does not have enough precision to decide which pixels are in front and which pixels are behind" ✅[^m-cameras].

### 4.7 Keeping apparent sizes when the window grows (FAQ)

The FAQ gives `visible_height = 2 * Math.tan( ( Math.PI / 180 ) * camera.fov / 2 ) * distance_from_camera`, and says that keeping every object's apparent size as the window height grows "can not be done by changing the camera position. Instead you have to change the camera field-of-view" ✅[^m-faq]. With the default `fov` of 50 at distance 10, the formula gives 2 × tan(25°) × 10 ≈ 2 × 0.4663 × 10 ≈ 9.33 units of visible height.

## 5. Reference & invariants

### 5.1 Defaults

| Class | Defaults |
|---|---|
| `Object3D` | `position` (0,0,0); `rotation` (0,0,0); `scale` (1,1,1); `parent` null; `pivot` null; `renderOrder` 0, and a `renderOrder` set on a `Group` sorts and renders all its descendants together; `matrixAutoUpdate` true; `matrixWorldAutoUpdate` true; `matrixWorldNeedsUpdate` false ✅[^obj-docs] |
| `Object3D` statics | `DEFAULT_UP` = `(0, 1, 0)`; `DEFAULT_MATRIX_AUTO_UPDATE` = true; `DEFAULT_MATRIX_WORLD_AUTO_UPDATE` = true ✅[^obj-src] |
| `PerspectiveCamera` | `fov` 50 (vertical, bottom to top, in degrees); `aspect` 1 ("usually the canvas width / canvas height"); `near` 0.1; `far` 2000; `zoom` 1; `filmGauge` 35 (millimetres; no effect on the projection unless `filmOffset` is nonzero); `filmOffset` 0; `view` null ✅[^persp] |
| `OrthographicCamera` | `left` -1; `right` 1; `top` 1; `bottom` -1; `near` 0.1; `far` 2000; `zoom` 1 ✅[^ortho] |
| `WebGLRenderer` | options `logarithmicDepthBuffer` false and `reversedDepthBuffer` false; `coordinateSystem` always `WebGLCoordinateSystem` ✅[^webgl-docs] |

### 5.2 API

- `Layers`: `set(layer)` keeps only that layer; `enable`, `disable` and `toggle` change one layer; `enableAll` and `disableAll` change all; `isEnabled(layer)` and `test(layers)` read them ✅[^layers].
- `WebGLRenderer.setSize(width, height, updateStyle)` takes logical pixels, `updateStyle` defaults to true, and the drawing buffer is `width * pixelRatio` by `height * pixelRatio`; `getSize()` returns logical pixels and "does not honor the pixel ratio", while `getDrawingBufferSize()` returns physical pixels and "honors the pixel ratio" ✅[^webgl-docs].
- `Timer` methods in r187: `connect(document)`, `disconnect()`, `getDelta()`, `getElapsed()`, `getTimescale()`, `setTimescale(timescale)` (scales the delta computed in `update()`), `reset()`, `dispose()`, `update(timestamp)` ✅[^timer-src].

### 5.3 Rules

| Rule | Source wording |
|---|---|
| Call `updateProjectionMatrix()` after any change of a `PerspectiveCamera`'s properties | "Must be called after any change of camera properties" ✅[^persp] |
| The same for an `OrthographicCamera` (`left`, `right`, `top`, `bottom`, `near`, `far`, `zoom`) | "Must be called after any change of camera properties" ✅[^ortho] |
| `PerspectiveCamera`: `far` greater than `near`; `near` greater than 0; change `view` only through `setViewOffset()` / `clearViewOffset()` | `far` "Must be greater than" `near`; 0 "is not a valid value"; `view` "should not be edited directly" ✅[^persp] |
| With `matrixAutoUpdate = false`, call `updateMatrix()` yourself after changing `position`, `rotation` or `scale` | "the app is responsible for recomputing the local matrix by calling updateMatrix()" ✅[^obj-docs] |
| Do not use `attach()` in graphs with non-uniformly-scaled nodes, nor `lookAt()` on objects with non-uniformly-scaled parents | "does not support" ✅[^obj-docs] |
| When you write `matrix` directly, keep `matrixAutoUpdate` false and do not call `updateMatrix()`, which would overwrite your edits | "must be set to `false`"; "you should make sure not to call `updateMatrix`" ✅[^m-matrix] |
| Define the loop with `setAnimationLoop()`, not a hand-written `requestAnimationFrame()` loop | "Applications are advised to always define the animation loop with this method" ✅[^webgl-docs] |
| Call `Timer.update()` once per simulation step, before `getDelta()` and other queries | "This method should be called once per simulation step" ✅[^timer-docs] |
| Pass valid inputs: "three.js doesn't validate inputs in most cases" | "It's your app's responsibility" ✅[^m-faq] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "once an object is in the scene, its world matrix is always current"

The manual's "How to update things" says objects "automatically update their matrices if they have been added to the scene" ✅[^m-update]. **What holds instead:** that update happens inside `updateMatrixWorld` / `updateWorldMatrix`, which `render()` calls once per render (§3.1); between renders `matrixWorld` keeps the value of the last update. **Harm:** code that moves an object and then reads `object.matrixWorld` before the next render gets the previous world transform, so anything placed from it lags one frame behind or lands at the old spot. **Do instead:** read world values with `getWorldPosition()`, which updates the ancestors first (§3.1), or call `updateWorldMatrix(true, false)` before reading.

### 6.2 Misconception: "calling `child.updateMatrixWorld()` picks up a parent's change"

The manual's matrix page says that when "either the parent or the child object's transformation changes", you can update the child's world matrix "by calling `object.updateMatrixWorld()`" ✅[^m-matrix]. **Wrong for a parent's change:** the r187 `updateMatrixWorld` multiplies by `this.parent.matrixWorld` as it stands and only walks down, while `updateWorldMatrix(true, …)` is the call that first updates the ancestors ✅[^obj-src]. Both pages are Rank 1; the r187 source settles it. **Harm:** after moving the parent, the child's world matrix is built from the parent's old world matrix, so its world position is wrong until the next render. **Do instead:** `child.updateWorldMatrix(true, false)`, or call `updateMatrixWorld()` on the parent you moved.

### 6.3 Misconception: "only `fov`, `aspect`, `near` and `far` need `updateProjectionMatrix()`"

"How to update things" lists exactly those four, then shows `camera.updateProjectionMatrix()` ✅[^m-update]. **What holds instead:** the r187 camera docs say `updateProjectionMatrix()` "Must be called after any change of camera properties" ✅[^persp]; that covers `zoom`, `filmOffset`, and an `OrthographicCamera`'s `left`, `right`, `top` and `bottom`. **Harm:** the projection matrix is stored, not computed per frame, so changing `camera.zoom` alone leaves the old projection on screen. Only a reversed depth buffer makes `render()` call it for you, and only the first time it sees a camera that is not yet reversed (§3.4).

### 6.4 Misconception: "set `near` tiny and `far` huge so everything is visible"

The manual asks exactly this ("why not just set near to 0.0000000001 and far to 10000000000000") and answers that the GPU's precision "is spread out between near and far" ✅[^m-cameras]. **Harm:** z-fighting, surfaces flickering through each other (§4.6). **Do instead:** "Set near as far away from the camera as you can and not have things disappear. Set far as close to the camera as you can and not have things disappear"; a depth-buffer option does not lift the limit, since "Make near even smaller or far even bigger and you'll eventually run into the same issues" ✅[^m-cameras].

### 6.5 The manual's account of the logarithmic depth buffer is dated

The cameras manual says the logarithmic depth buffer works only on certain GPUs ("As of September 2018 almost no mobile devices support this solution whereas most desktops do"), that it "can be significantly slower than the standard solution", and it never mentions a reversed depth buffer ✅[^m-cameras]. The r187 docs govern the option's description: the cost they name is `gl_FragDepth` disabling the Early Fragment Test, the option "is ignored when a reversed depth buffer is in use", and `reversedDepthBuffer` is offered as faster and more accurate ✅[^webgl-docs]. No saved page gives current GPU support figures, so read the 2018 figure as history. **Trade-off:** `reversedDepthBuffer` stays off where the context lacks `EXT_clip_control` (check `renderer.capabilities.reversedDepthBuffer`, §3.4), while `logarithmicDepthBuffer` costs fragment performance.

### 6.6 ⚖️ open conflict: is 0 a valid `near` for an `OrthographicCamera`?

The same r187 docs entry says "The valid range is greater than 0 and less than the current value of OrthographicCamera#far" ✅[^ortho] (Rank 1), and then "unlike for the PerspectiveCamera, 0 is a valid value for an orthographic camera's near plane" ✅[^ortho] (Rank 1). The saved sources do not include the r187 `OrthographicCamera.js`, so no Rank 1 fact settles it. For a `PerspectiveCamera`, 0 is invalid (§5.3).

### 6.7 ⚖️ open conflict: `setPixelRatio(devicePixelRatio)` and `setSize`'s CSS update

- **Manual (Rank 1):** `renderer.setPixelRatio(window.devicePixelRatio)` "is strongly NOT RECOMMENDED"; computing the size yourself "is objectively better" because post-processing filters, shaders that read `gl_FragCoord`, screenshots and GPU picking need the real drawing-buffer size; and "It's important to pass false at the end" of `setSize`, so that CSS keeps deciding the display size ✅[^m-resp].
- **r187 example (Rank 1):** calls `renderer.setPixelRatio(window.devicePixelRatio)` and `renderer.setSize(window.innerWidth, window.innerHeight)`, which leaves `updateStyle` at its default ✅[^ex-keyframes].

What is settled either way: `setSize` with `updateStyle` true overwrites `canvas.style.width` and `height` (§3.5), and `getSize()` differs from `getDrawingBufferSize()` whenever the pixel ratio is not 1 (§5.2).

### 6.8 Hand-written `requestAnimationFrame` loops (manual) versus `setAnimationLoop` (r187 docs)

The manual's fundamentals page starts and continues its loop with `requestAnimationFrame(render)` ✅[^m-fund]. The r187 docs advise always using `setAnimationLoop` "for best compatibility" (§5.3); both are Rank 1, and the r187 source shows why: `setAnimationLoop` also registers the callback with the WebXR manager and pauses the renderer's own loop during an XR session (§3.5). **Harm:** a hand-written loop gets none of that, so an XR session does not drive it. The saved pages show no render-on-demand pattern (§4.5) built on `setAnimationLoop`.

### 6.9 Misconception: "`Clock` is fine, and its delta after a hidden tab is harmless"

`Clock` is deprecated (§2), and in r187 its constructor logs "Clock: This module has been deprecated. Please use THREE.Timer instead."; `oldTime` holds the time of the last `start()`, `getElapsedTime()` or `getDelta()` call ✅[^clock-src]. So after the tab was hidden, the first `getDelta()` spans the whole hidden time, and reading `getElapsedTime()` shortens the next delta (§3.6). `Timer` uses the Page Visibility API "to avoid large time delta values when the app is inactive (e.g. tab switched or browser hidden)", but only after `connect(document)`, which is "not mandatory to use the timer" ✅[^timer-docs]. **Harm:** an animation or simulation step driven by that delta jumps forward after a tab switch. **Do instead:** `new THREE.Timer()`, `timer.connect(document)`, and one `timer.update()` per frame (§4.4).

### 6.10 Stretched or blurry canvas

A canvas has two sizes: the size it is displayed at, set with CSS, and "the number of pixels in the canvas itself", its drawing-buffer size; a canvas with no size is 300x150 CSS pixels. The image is stretched when `camera.aspect` does not match the canvas's display aspect (fix: set it from `clientWidth / clientHeight`, then `updateProjectionMatrix()`), and blocky and blurry when the drawing buffer is smaller than the display (fix: `setSize`, §4.3) ✅[^m-resp].

**HiDPI (high dots per inch) cost.** A phone with a device pixel ratio of 3 has 9 pixels for each pixel of a standard display and so does "9x the rendering"; for a heavy app the manual suggests not matching it, since otherwise "you're likely to get a slow framerate". With fractional operating-system scaling such as 150%, width × `devicePixelRatio` is no longer the real physical resolution, which "may lead to excessive GPU load, lower frame rates and high power consumption", so the manual caps the pixel count (§4.3) ✅[^m-resp].

### 6.11 `add` when you meant `attach`

`add` keeps the local values, so the object visibly jumps, and inherits scale (§4.1), when its new parent has a different transform; `attach` keeps it where it is, except in graphs with non-uniformly-scaled nodes (§3.2).

### 6.12 Other edges

- `setSize` only warns, and does not resize, while a WebXR device is presenting (§3.5).
- With `matrixAutoUpdate = false`, `updateMatrixWorld` skips the local recompute (§3.1), so changes to `position`, `rotation` or `scale` do not reach the screen until you call `updateMatrix()`.
- Moving the camera cannot keep apparent sizes on resize; change `fov` (§4.7).

## References

- [Object3D](https://threejs.org/docs/pages/Object3D.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §1, §2, §3.3, §5.1, §5.3. [^obj-docs]
- [src/core/Object3D.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Object3D.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.1 update methods, §3.2 re-parenting, §5.1 statics, §6.2. [^obj-src]
- [src/cameras/Camera.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/cameras/Camera.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §1 view direction, §2 camera matrices, §3.1 `matrixWorldInverse`. [^cam-src]
- [PerspectiveCamera](https://threejs.org/docs/pages/PerspectiveCamera.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2, §5.1, §5.3. [^persp]
- [OrthographicCamera](https://threejs.org/docs/pages/OrthographicCamera.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2, §5.1, §5.3, §6.6. [^ortho]
- [Layers](https://threejs.org/docs/pages/Layers.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2, §3.3, §5.2. [^layers]
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §1 scope, §2, §3.4 depth options, §5.1 to §5.3, §6.5. [^webgl-docs]
- [src/renderers/WebGLRenderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.1 render-time updates, §3.3, §3.4, §3.5. [^webgl-src]
- [Timer](https://threejs.org/docs/pages/Timer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §3.6, §5.3, §6.9. [^timer-docs]
- [src/core/Timer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Timer.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.6 `update` and `connect`, §5.2. [^timer-src]
- [Clock](https://threejs.org/docs/pages/Clock.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2 deprecation. [^clock-docs]
- [src/core/Clock.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Clock.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.6, §6.9. [^clock-src]
- [Scene Graph](https://threejs.org/manual/pages/scenegraph.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §1, §2, §4.1. [^m-scenegraph]
- [Matrix transformations](https://threejs.org/manual/pages/matrix-transformations.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §5.3, §6.2. [^m-matrix]
- [Cameras](https://threejs.org/manual/pages/cameras.html) — three.js manual, living (read 2026-12-16; its depth-buffer passage is dated September 2018). Rank 1. Backs: §3.4 precision, §4.6, §6.4, §6.5. [^m-cameras]
- [Fundamentals](https://threejs.org/manual/pages/fundamentals.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §1 axes and angles, §4.2, §6.8. [^m-fund]
- [Responsive Design](https://threejs.org/manual/pages/responsive.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §4.3, §6.7, §6.10. [^m-resp]
- [Rendering on Demand](https://threejs.org/manual/pages/rendering-on-demand.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §4.5. [^m-demand]
- [FAQ](https://threejs.org/manual/pages/faq.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §4.7, §5.3. [^m-faq]
- [How to update things](https://threejs.org/manual/pages/how-to-update-things.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: §6.1, §6.3. [^m-update]
- [examples/webgl_animation_keyframes.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_animation_keyframes.html) — three.js authors, 2026 (tag r187). Rank 1. Backs: §4.4, §6.7. [^ex-keyframes]

## Related

- [Three.js](../index.md) — the topic index. Sibling subtopics take over where this doc stops: [renderers and TSL](../renderers-and-tsl/index.md) (`WebGPURenderer`), [performance](../performance/index.md) (draw calls and pixel cost), [animation and interaction](../animation-and-interaction/index.md) (the animation system, raycasting, controls).
- [WebGPU](../../webgpu/index.md) — `knowledge/webgpu/`, the WebGPU API that `WebGPURenderer` runs on.
- [IEEE 754 deep dive](../../floating-point/ieee-754-deep-dive.md) and [binary formats](../../floating-point/binary-formats.md) — the float precision behind depth buffers and matrices.
- [CSS and JavaScript animation](../../javascript/browser/css-and-javascript-animation.md) — `requestAnimationFrame` timing, background-tab throttling, time-based progress.
- [Runtime and client performance](../../performance/runtime-and-client-performance.md) and [performance](../../performance/index.md) — client performance in general.
