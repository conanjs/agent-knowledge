---
schema: knowledge-doc/v1
type: reference
topic: babylonjs/scene-graph
status: verified
applies-to: ["Babylon.js 9.40.0 (major 9)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/scene-graph/meshes-and-cameras-deep-dive.md]
tags: [babylonjs, cameras, arc-rotate-camera, universal-camera, camera-inputs, attach-control, active-cameras, viewport, layer-mask]
ranked-sources: true
---

# Babylon.js cameras, inputs, viewports and layer masks

## Summary
**TL;DR:** Babylon.js cameras are nodes in one class tree rooted at `Camera`, and most build on `TargetCamera` ✅[^dts]. A camera handles input only after `attachControl` is called ✅[^d-inputs], and in 9.40.0 its signature is `attachControl(noPreventDefault?)`; the old first parameter is ignored ✅[^dts]. Several cameras render at once through `scene.activeCameras`, each into its own `viewport` (full screen by default) and showing only meshes whose `layerMask` ANDed with its own is not 0 ✅[^dts][^cam].
**Use this when:** you pick a camera class, look up a default (field of view, limits, masks), attach, remove or write camera inputs, or set up several cameras with viewports and layer masks.
**Not this doc:** how cameras inherit transforms and parents → `babylonjs/scene-graph/nodes-transforms-and-parenting.md`; picking from a camera, and why it does not check layer masks → `babylonjs/scene-graph/meshes-and-instances.md`; `WebXRCamera` in an XR session → `babylonjs/gui-and-xr/`.

## Scope
Babylon.js 9.40.0: the camera classes and defaults from the type declarations of the `babylonjs` 9.40.0 package ✅[^dts], `camera.pure.ts` at tag 9.40.0 ✅[^cam] and the compiled `arcRotateCamera.pure.js` of `@babylonjs/core` 9.40.0 ✅[^arc], plus the documentation pages on cameras, camera inputs and layer masks as read on 2026-12-16. A **layer mask** is a 32-bit number on a camera and on a mesh; the mesh is drawn by that camera only when the two numbers share a set bit (bitwise AND, `&`) ✅[^d-layermask]. A **viewport** is the part of the screen a camera draws into, in normalized 0-to-1 units ✅[^cam]. Not covered: the newer declarative `inputMap` movement system in depth, and choosing a camera beyond the class comments.

## Catalog

### Camera classes
| Class | Extends | What it is |
|---|---|---|
| `Camera` | `Node` | The base class of all cameras ✅[^dts] |
| `TargetCamera` | `Camera` | Takes a mesh or position as a target and keeps looking at it while it moves; the base of the follow, arc rotate and free cameras ✅[^dts] |
| `FreeCamera` | `TargetCamera` | A first-person camera; its comment advises `UniversalCamera` instead ✅[^dts] |
| `TouchCamera` | `FreeCamera` | First-person, controlled by touch; a universal camera minus gamepad controls ✅[^dts] |
| `UniversalCamera` | `TouchCamera` | First-person, with keyboard, mouse, touch and gamepads; replaces the earlier Free Camera ✅[^dts]. The docs call it the default camera of Babylon.js ✅[^d-camintro] |
| `GamepadCamera` | `UniversalCamera` | Kept only for backward compatibility; identical to `UniversalCamera` ✅[^dts] |
| `AnaglyphUniversalCamera` | `UniversalCamera` | For red and cyan 3D glasses, using post-processing ✅[^dts][^d-camintro] |
| `DeviceOrientationCamera` | `FreeCamera` | Reacts to device orientation events, as on a mobile device ✅[^dts] |
| `VirtualJoysticksCamera` | `FreeCamera` | A free camera that adds a virtual joystick by default ✅[^dts] |
| `WebXRCamera` | `FreeCamera` | Holds the views of the XR session ✅[^dts] |
| `ArcRotateCamera` | `TargetCamera` | Orbits its target: `alpha` (longitudinal, radians), `beta` (latitudinal, radians), `radius` (distance to the target) ✅[^dts] |
| `AnaglyphArcRotateCamera` | `ArcRotateCamera` | The arc rotate camera for red and cyan 3D glasses ✅[^dts][^d-camintro] |
| `FollowCamera` | `TargetCamera` | Follows a target mesh as it moves ✅[^dts]; its goal position is set by `radius`, `heightOffset` and `rotationOffset` (degrees) ✅[^d-camintro] |
| `ArcFollowCamera` | `TargetCamera` | Follows a mesh in the arc rotate camera's fashion ✅[^dts] |
| `FlyCamera` | `TargetCamera` | Moves and rotates in all directions in 3D ✅[^dts], with options to correct roll gradually and to mimic banked turns ✅[^d-camintro] |
| `GeospatialCamera` | `Camera` | Orbits a spherical planet centered at the world origin ✅[^dts] |

### Camera defaults
| Member | Default | Meaning |
|---|---|---|
| `fov` | 0.8 | Field of view, in radians ✅[^dts] |
| `maxZ` | 10000 | The farthest distance the camera can see ✅[^dts] |
| `mode` | `Camera.PERSPECTIVE_CAMERA` | The default projection mode; the other is `ORTHOGRAPHIC_CAMERA` ✅[^dts] |
| `viewport` | `new Viewport(0, 0, 1.0, 1.0)` | The whole screen ✅[^cam] |
| `layerMask` | field `0x0fffffff`; the constructor then sets `scene.defaultCameraLayerMask` | Draws a mesh when `mesh.layerMask & camera.layerMask` is not 0 ✅[^cam] |
| `inputs` | a `CameraInputsManager` | Handles every input attached to the camera ✅[^dts] |

### Scene and mesh settings
| Setting | Default | Meaning |
|---|---|---|
| `scene.activeCamera` | — | The current active camera ✅[^dts] |
| `scene.activeCameras` | nullable array | All active cameras of the scene ✅[^dts] |
| `defaultCameraLayerMask` (scene option) | `0x0fffffff` | The `layerMask` given to new cameras ✅[^dts] |
| `defaultRenderableLayerMask` (scene option) | `0x0fffffff` | The `layerMask` given to new renderable objects ✅[^dts] |
| `mesh.layerMask` | `0x0FFFFFFF` | The mesh's layer mask ✅[^dts] |

### Layer-mask arithmetic
| Camera mask | Mesh mask | AND | Visible? |
|---|---|---|---|
| any value from 0 to `0xFFFFFFFF` | any value from 0 to `0xFFFFFFFF` | the two masks ANDed | yes when the result is not 0 ✅[^d-layermask] |
| 35 (`0x23`) | 2 (`0x02`) | 2 | yes ✅[^d-layermask] |
| `0x0FFFFFFF` (default) | `0x0FFFFFFF` (default) | `0x0FFFFFFF` | yes: by default everything passes ✅[^d-layermask] |
| `0x0FFFFFFF` (default) | `0x10000000`, `0x20000000`, `0x40000000` or `0x80000000` | 0 | no: the top 4 bits are unset by default, so a mesh can be hidden without touching the camera ✅[^d-layermask] |

### `ArcRotateCamera`
| Member | Value |
|---|---|
| Constructor | `new ArcRotateCamera(name, alpha, beta, radius, target, scene, setActiveOnSceneIfNoneActive = true)` ✅[^arc] |
| Default inputs | keyboard, mouse wheel and pointers, added by the constructor ✅[^arc] |
| `lowerAlphaLimit`, `upperAlphaLimit` | `null` (no limit) ✅[^arc] |
| `lowerBetaLimit`, `upperBetaLimit` | `0.01`, `Math.PI - 0.01` ✅[^arc]; a headless run on 9.40.0 read `0.01` and `3.1315926535897933` on a new camera ✅[^lab] |
| `lowerRadiusLimit`, `upperRadiusLimit` | `null`; the closest and farthest distance to the target ✅[^arc] |
| `_checkLimits()` | Clamps `alpha`, `beta` and `radius` to the limits that are not `null`; clamping the radius also sets `inertialRadiusOffset` to 0. With a `null` beta limit and `allowUpsideDown` on, `beta` wraps by 2π instead ✅[^arc]. In a headless run on 9.40.0, `beta` set to −1 on a camera with the default limits read `0.01` after a render ✅[^lab] |
| `attachControl` | `attachControl(ignored, noPreventDefault, useCtrlForPanning = true, panningMouseButton = 2)`, which calls `inputs.attachElement(noPreventDefault)` ✅[^arc]; the declarations also give `attachControl(noPreventDefault, useCtrlForPanning)` ✅[^dts] |

### Attaching control and the inputs manager
| Call or member | Effect |
|---|---|
| `camera.attachControl(noPreventDefault?)` | The 9.40.0 signature; `attachControl(ignored, noPreventDefault?)` remains only for backward compatibility, its first parameter ignored ✅[^dts] |
| `noPreventDefault` | Defaults to `false`, so `preventDefault()` is called on every canvas mouse click and touch event ✅[^d-inputs] |
| `camera.detachControl()` | Revokes the camera's input handling ✅[^d-inputs] |
| `camera.inputs.add(input)`, `.remove(input)`, `.removeByType(typeName)`, `.clear()` | Add one input, remove one by instance (for example `camera.inputs.attached.mouse`) or by type name, remove all ✅[^dts] |
| `camera.inputs.attached.mouse.detachControl()`, `camera.inputs.attachInput(input)` | Turn one input off for a while, and back on ✅[^d-inputs] |
| A custom input | Implements `getClassName`, `getSimpleName` (its result becomes the short name under `camera.inputs.attached`), `attachControl` and `detachControl`, which must release all pointers, closures and event listeners; the optional `checkInputs` runs on every rendered frame, so no `requestAnimationFrame` is needed ✅[^d-inputs] |
| Which cameras use `camera.inputs` | The legacy plugin-style manager still applies to `FreeCamera`, `UniversalCamera`, `FollowCamera` and `FlyCamera`; `ArcRotateCamera` and `GeospatialCamera` use the newer declarative `inputMap` system, where legacy flags such as `useCtrlForPanning` and `inertia` are bridged, "but new customizations should prefer the new system" ✅[^d-inputs] |

### Rules and version notes
| Rule | Source wording |
|---|---|
| To allow user input, attach the camera with `attachControl` ✅[^d-camintro] | "must be attached to the canvas" |
| Prefer `UniversalCamera` to `FreeCamera`: it adds functionality such as the gamepad ✅[^dts] | "please consider using" |
| Use `UniversalCamera`, not `GamepadCamera` ✅[^dts] | "both are identical" |
| `FollowCamera`: set the followed mesh with `camera.lockedTarget` from version 2.5; `camera.target` was the form up to 2.4 ✅[^d-camintro] | version note |

## Lookup notes
- **`attachControl(canvas, true)` in the docs.** The camera introduction and the inputs page still write `attachControl(canvas, true)` ✅[^d-camintro][^d-inputs]. In 9.40.0 the first argument of that form is ignored and `true` is `noPreventDefault` ✅[^dts].
- **Inputs added after `attachControl`.** A bug fixed by a pull request merged on 2022-08-31: inputs added after controls were attached did not get the `noPreventDefault` value ✅[^pr-input].
- **Docs wording vs the class tree.** The camera introduction says `UniversalCamera` "extends and replaces" the Free, Touch and Gamepad cameras, "which are all still available" ✅[^d-camintro]; in the declarations `GamepadCamera` is a subclass of `UniversalCamera` ✅[^dts]. The cameras overview calls `followCamera` "a free camera version" next to `arcFollowCamera` ✅[^d-cams], while both classes extend `TargetCamera`, not `FreeCamera` ✅[^dts].
- **Layer masks and skeletons.** If the active camera's `layerMask` hides meshes animated with skeletons, other cameras that show them do not show the animation, because the skeletons are not updated; the docs' fix calls `skeleton.prepare()` for each mesh from `scene.onBeforeRenderObservable` ✅[^d-layermask].
- **Multiview is not split-screen.** The docs page "Multiview" covers the WebGL Multiview extension, which renders several views (such as each eye in VR) in one render pass and "can make rendering around 1.5 to 2.0 times faster"; it renders to a texture array, which may cause unexpected issues with custom post-processing (the highlight layer, for one, has no effect) ✅[^d-multiview]. Split-screen is `scene.activeCameras` with a `viewport` per camera.
- **Two cameras see the same meshes.** Deltakosh on the forum (April 2019): both cameras live in one scene and see the same objects; to filter meshes per camera, set `layerMask` on both cameras and meshes ✅[^f-pickcam].
- **A small overlay view.** For a corner compass over a main view he recommended two scenes rather than a second camera (forum, February 2020). Both scenes listen to canvas events; shrinking a camera's `viewport` to limit them was, in his words afterwards, "a bad idea", and the advice became to switch the active scene with `attachControl`/`detachControl` ✅[^f-multicam].
- **Picking and masks.** The pick filter does not test `layerMask` ✅[^ray]; the predicate that fixes it is in `babylonjs/scene-graph/meshes-and-instances.md`.
- **Replacing an input.** The inputs page removes `FreeCameraKeyboardMoveInput` with `removeByType` and adds a custom input with `keysLeft = [37]`, `keysRight = [39]` and `sensibility = 0.01`, whose `checkInputs` adds or subtracts the sensibility from `camera.cameraRotation.y` ✅[^d-inputs]. When adding a replacement pointer input to an `ArcRotateCamera`, the page removes `ArcRotateCameraPointersInput` so the two do not fight ✅[^d-inputs].

## Takeaways
- Call `camera.attachControl()` (or `attachControl(true)` to let canvas default actions through); the canvas argument is ignored in 9.40.0. [rule-candidate]
- Use `UniversalCamera` for first-person views; `FreeCamera` and `GamepadCamera` are kept for compatibility.
- To hide a mesh from one camera, give the mesh one of the four top bits (`0x10000000` …) and leave the camera mask at its default. [rule-candidate]
- For split-screen, put the cameras in `scene.activeCameras` and give each a `viewport`; Multiview is a VR rendering feature, not this.
- New `ArcRotateCamera` input customizations should use the `inputMap` system.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [babylon.module.d.ts (type declarations of the babylonjs 9.40.0 npm package)](https://cdn.jsdelivr.net/npm/babylonjs@9.40.0/babylon.module.d.ts) — Babylon.js team, 2026. Rank 1. Backs: the camera classes, `Camera` defaults, scene settings, `attachControl` signatures, the inputs manager. [^dts]
- [ray.core.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Culling/ray.core.ts) — Babylon.js team, 2026. Rank 1. Backs: Lookup notes, the pick filter. [^ray]
- [camera.pure.ts at tag 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Cameras/camera.pure.ts) — Babylon.js team, 2026. Rank 1. Backs: `viewport`, `layerMask` and its default. [^cam]
- [arcRotateCamera.pure.js in @babylonjs/core 9.40.0](https://cdn.jsdelivr.net/npm/@babylonjs/core@9.40.0/Cameras/arcRotateCamera.pure.js) — Babylon.js team, 2026. Rank 1. Backs: the `ArcRotateCamera` constructor, limits, clamping, default inputs and `attachControl`. [^arc]
- [Cameras](https://doc.babylonjs.com/features/featuresDeepDive/cameras) — Babylon.js documentation, living. Rank 1. Backs: Lookup notes, the follow camera wording. [^d-cams]
- [Camera Introduction](https://doc.babylonjs.com/features/featuresDeepDive/cameras/camera_introduction) — Babylon.js documentation, living. Rank 1. Backs: attaching a camera, the default camera, follow, fly and anaglyph cameras, `lockedTarget`. [^d-camintro]
- [Customizing Camera Inputs](https://doc.babylonjs.com/features/featuresDeepDive/cameras/customizingCameraInputs) — Babylon.js documentation, living. Rank 1. Backs: `attachControl` and `detachControl`, `noPreventDefault`, turning inputs off, custom inputs, legacy manager vs `inputMap`. [^d-inputs]
- [Layer Masks](https://doc.babylonjs.com/features/featuresDeepDive/scene/layermask) — Babylon.js documentation, living. Rank 1. Backs: the AND test, the defaults, the arithmetic table, skeleton animation. [^d-layermask]
- [Multiview](https://doc.babylonjs.com/features/featuresDeepDive/cameras/multiViewsPart1) — Babylon.js documentation, living. Rank 1. Backs: Lookup notes, what Multiview is. [^d-multiview]
- [Scene.onPointerObservable and multiple active cameras and layerMasks](https://forum.babylonjs.com/t/scene-onpointerobservable-and-multiple-active-cameras-and-layermasks-how-to-get-whats-picked-from-a-specific-camera-layer/2556) — Babylon.js forum (answers by Deltakosh), 2019. Rank 6. Backs: Lookup notes, two cameras and `layerMask`. [^f-pickcam]
- [Multi-Camera controls](https://forum.babylonjs.com/t/multi-camera-controls/8462) — Babylon.js forum (answers by Deltakosh), 2020. Rank 6. Backs: Lookup notes, two scenes vs two cameras. [^f-multicam]
- [BabylonJS/Babylon.js pull request 12927](https://github.com/BabylonJS/Babylon.js/pull/12927) — Babylon.js team, 2022. Rank 6. Backs: Lookup notes, the `noPreventDefault` bug fix. [^pr-input]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/scene-graph/meshes-and-cameras-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/scene-graph/nodes-transforms-and-parenting.md` — cameras are nodes: parents, world matrices.
- `babylonjs/scene-graph/meshes-and-instances.md` — picking through a camera.
- `babylonjs/gui-and-xr/` — WebXR and its camera.
- `babylonjs/foundations/` — the engine, the scene and the render loop the cameras run in.
- `javascript/browser/ui-events-mouse-pointer-keyboard.md` — the browser events camera inputs listen to.
