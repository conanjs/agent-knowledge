---
schema: deep-dive/v1
topic: babylonjs/gui-and-xr
status: verified
applies-to: ["Babylon.js 9 (9.0.0 to 9.40.0)", "@babylonjs/gui 9.40.0", "WebXR Device API, W3C Candidate Recommendation Draft of 2026-12-04"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: babylonjs/gui-and-xr/gui.md, on: 2026-12-16 }
  - { path: babylonjs/gui-and-xr/webxr.md, on: 2026-12-16 }
tags: [babylonjs, gui, advanceddynamictexture, gui-editor, 3d-gui, webxr, vr, ar, features-manager]
ranked-sources: true
---

# Babylon.js GUI and WebXR: 2D and 3D user interfaces, entering VR and AR, and the features manager

## Summary

**TL;DR:** Babylon.js draws its 2D GUI into one `AdvancedDynamicTexture` (ADT). You either lay it over the whole screen (`CreateFullscreenUI`) or use it as a mesh's texture (`CreateForMesh`), and only the mesh form is meant for VR. A separate 3D GUI builds its controls from meshes. WebXR usually starts with `scene.createDefaultXRExperienceAsync`, which adds an enter/exit button, controllers and default features. You switch other features on through the features manager. The browser grants an immersive session only in a secure context, and only to a request made with user activation.

**Use this when:** you are building a menu, a heads-up display (HUD) or labels in a Babylon.js 9 scene; you are loading a layout made in the GUI Editor; you are adding a VR or AR mode with teleportation, hit test or anchors; or you need to find out why the GUI is blurry, eats clicks or cannot be used in a headset, or why a session does not start.

**Depth:** the 2D GUI's two modes, controls and containers, layout units, alignment and adaptive scaling, linking to meshes, pointer events, redraw cost, and loading GUI Editor JSON and snippets, all read from the 9.40.0 source; the 3D GUI manager and its near and hand menus; the WebXR session rules of the W3C spec (session modes, reference spaces, user activation, required and optional features); the basic and default experience helpers, XR states, the features manager's versions and lifecycle, and AR hit test and anchors; WebGPU-in-XR status; and the doc-versus-source disagreements found on the way. Not covered: the engine, the render loop, cameras in general, materials, assets, physics, performance in general, and the WebGL-versus-WebGPU choice outside XR (other docs of this topic).

## 1. Mental model

**The problem.** A 3D scene needs buttons, labels and menus, and in a headset there is no HTML page left to put them on: while an immersive session is visible, the HTML document is not shown on the immersive device's display ✅[^w3c].

**The thesis.** The Babylon GUI places buttons and labels in 3D space or in a 2D front-of-screen GUI, and when you want a GUI that works in VR or within 3D space, the docs call it the only option ✅[^gui-overview]. Its 2D part generates a full user interface with a `DynamicTexture`, so it is GPU accelerated ✅[^gui].

**Analogy.** Think of the 2D GUI as a whiteboard. You draw controls on it, then either hold it in front of the camera lens (fullscreen mode) or pin it to an object in the room (texture mode). In a headset the lens is the user's eyes, and a board pressed against them is useless, so in VR the board goes on an object. The 3D GUI is furniture instead: its controls are objects standing in the room.

**WebXR.** WebXR is the web API for VR and AR experiences, with XR (extended reality) unifying both in one API, and Babylon.js supports it on WebGL and, experimentally, on WebGPU ✅[^xr-overview].

**Scope.** This doc covers `@babylonjs/gui` (2D and 3D) and Babylon's WebXR layer at 9.40.0, plus the browser rules of the W3C WebXR Device API. Babylon cameras in general, the render loop and the choice of rendering backend belong to other docs of `knowledge/babylonjs/`.

## 2. Concept architecture

### 2.1 The 2D GUI

- **The ADT and its controls.** Everything starts from an ADT, which has two modes (fullscreen mode and texture mode), and a control is an abstraction of a piece of UI, either a *pure control* such as a `TextBlock` or a `Button`, or a *container*, which holds other controls or containers ✅[^gui].
- **The controls this doc uses.** `TextBlock` displays text, `InputText` lets the user type one line of text, `Image` displays an image, `StackPanel` stacks its children horizontally or vertically, and `Grid` defines rows and columns and lets each child pick its cell ✅[^gui].
- **The GUI Editor.** It is a visual editor introduced in Babylon.js 5.0, reachable at `gui.babylonjs.com` and from the Inspector, that saves a GUI as a `.json` file you can host anywhere or on the snippet server (which returns a short hash to load it by), and whose responsive mode is editor-only and does not affect the exported GUI ✅[^gui-editor].

### 2.2 The 3D GUI

- **`GUI3DManager`.** It creates a *utility layer*, a child scene that hosts the meshes used to render the controls, so the main scene is not filled with them ✅[^gui3d].
- **Buttons and menus.** `HolographicButton` mimics the Mixed Reality Toolkit (MRTK) holographic button, `TouchHolographicButton` adds near interaction such as touching it with hand tracking, `NearMenu` shows buttons close to the user and follows them by default with `FollowBehavior`, and `HandMenu` is a `NearMenu` that uses `HandConstraintBehavior` ✅[^gui3d].

### 2.3 WebXR

- **The two helpers.** The basic experience helper (`WebXRExperienceHelper`) initializes the XR scene, creates an XR camera, initializes the features manager and provides enter and exit functions, while the docs recommend the default experience helper for a full experience (UI, teleportation and more), and neither helper is mandatory ✅[^xr-helpers].
- **What the default experience builds.** In the 9.40.0 source, `WebXRDefaultExperience.CreateAsync` builds the basic helper, creates the `input` member (a `WebXRInput` built from the helper's session manager and camera), and enables pointer selection, teleportation (only when pointer selection is on), near interaction and hand tracking, each unless its `disable…` option is set ✅[^src-default].
- **Features manager (`WebXRFeaturesManager`).** It enables or disables the features required for the current XR session, is mainly used in AR sessions, and versions each feature with Babylon's own numbers, not WebXR's ✅[^src-fm].
- **Analogy.** The features manager is a power strip of plug-ins: each feature (teleportation, hit test, anchors…) is a plug that you *enable* to load it and *attach* to switch it on (§3.8).
- **Session mode and reference space.** The session mode says what kind of session you get (inline, immersive VR or immersive AR), and the reference space is the coordinate system the device reports poses in, such as `local-floor` with its origin on the floor (§5.3).

## 3. How it works

### 3.1 When the 2D GUI redraws, and what that costs

1. **The dirty check.** The ADT's update check returns at once unless the ADT or its root container is dirty, and otherwise re-renders the controls and updates the texture ✅[^src-adt].
2. **Cost controls on the GUI page.** Since Babylon.js v4.0 the Invalidate Rect optimization updates only portions of the texture and can be turned off with `useInvalidateRectOptimization = false` (recommended when you use unclipped children), `control.useBitmapCache = true` caches the image of complex controls such as the `ColorPicker`, and pointer-move handling on complex meshes could be costly, so the fourth argument of `CreateForMesh` can turn it off ✅[^gui].
3. **What the source does.** The optimization is on by default; with it off `invalidateRect` returns at once, with it on each call grows one invalidated rectangle, and `markAsDirty()` forces a complete update ✅[^src-adt].

### 3.2 Layout: units, alignment and adaptive scaling

- **Units and alignment.** Position, size and padding take pixels (`"50px"`) or percentages (`"50%"`), a bare number uses the default unit (`control.width = 0.5` equals `"50%"`), and `horizontalAlignment` and `verticalAlignment` both default to `2` with values from `Control.HORIZONTAL_ALIGNMENT_*` and `Control.VERTICAL_ALIGNMENT_*` ✅[^gui].
- **Adaptive scaling.** With `idealWidth` (e.g. 600) or `idealHeight` (e.g. 400) set, pixel values count as relative to that resolution and are scaled to the current one (`idealWidth` wins when both are set, and with neither you resize the controls yourself), the fullscreen UI still renders at the canvas resolution unless `renderAtIdealSize = true`, mostly for performance, and `renderScale` changes the default 1:1 ratio between rendering resolution and texture size, for example for crisper text ✅[^gui].
- **Analogy.** You design at 600 px wide and the GUI zooms the design to the real screen, the way a slide designed at one size is projected on a larger wall.
- **Ideal sizes in the source.** With both ideals set and `useSmallestIdeal = true`, the scale comes from the width ratio when `window.innerWidth < window.innerHeight` and from the height ratio otherwise, and with `renderAtIdealSize` the render width becomes `idealWidth` with the height scaled to keep the aspect ratio, or else the render height becomes `idealHeight` ✅[^src-adt].
- **Hardware scaling in the source.** A `renderScale` of 2 makes the texture twice as big, `adjustToEngineHardwareScalingLevel = true` makes the ADT follow the engine's hardware scaling and ignore a `renderScale` set by hand, and the fifth argument of `CreateFullscreenUI`, `adaptiveScaling` (default `false`), sets that flag ✅[^src-adt].

### 3.3 Linking controls to meshes

- **2D controls.** `control.linkWithMesh(mesh)` makes a control track a mesh, offset by `linkOffsetX` and `linkOffsetY`, while `moveToVector3(position)` moves it once and does not follow later changes of the vector ✅[^gui].
- **What the source does on each update.** For a fullscreen ADT, a linked control whose mesh is disposed gets unlinked, and a control whose projected position falls outside depth 0 to 1 is marked not renderable ✅[^src-adt].

### 3.4 Pointer events

- **Blocking.** A control needs `isPointerBlocker = true` to handle all pointer events, which is set by default on obvious controls like buttons but must be turned on for controls like images, and containers do not block pointer events by default, so the scene underneath still receives them ✅[^gui].
- **Which events fire.** `onPointerMoveObservable`, `onPointerEnterObservable` and `onPointerOutObservable` are only available in fullscreen mode, a button's `onPointerClickObservable` is raised only when both the down and the up event happen over the control, and `isHitTestVisible` makes a control invisible to events so you can click through it ✅[^gui].
- **Tap instead of up.** With `usePointerTapForClickEvent = true` (default `false`), the click uses `POINTERTAP` instead of `POINTERUP` ✅[^src-adt].

### 3.5 Loading GUI Editor output

1. **From the snippet server.** `ParseFromSnippetAsync` creates a fullscreen ADT when you pass none, returns it empty for the id `"_BLANK"`, and otherwise loads `SnippetUrl + "/" + id` with every `#` in the id replaced by `/` ✅[^src-adt].
2. **From a URL, then parsing.** `parseFromURLAsync(url)` loads the JSON into this ADT, `parseSerializedObject` replaces the ADT's root container with the parsed root (scaling to the saved width and height when `scaleToSize` is set), and `getControlByName(name)` returns the first control with that name, or `null` ✅[^src-adt].

### 3.6 How the browser grants an XR session (W3C WebXR Device API)

1. **Support and request.** `isSessionSupported("inline")` always resolves `true`, `isSessionSupported` for an immersive mode rejects with `SecurityError` when the document's origin is not allowed to use the `xr-spatial-tracking` permissions policy, and `requestSession` for an immersive mode rejects with `SecurityError` when the request is not allowed (§5.3) and with `InvalidStateError` while another immersive session is pending or active ✅[^w3c].
2. **Features.** An unrecognized or unsupported value in `requiredFeatures` stops the session from being created, while `optionalFeatures` are enabled if supported and never block creation ✅[^w3c].

### 3.7 Babylon's path into XR

1. **Create, enter, exit.** `WebXRExperienceHelper.CreateAsync(scene)` throws when the browser does not support XR, so you need to catch it, then `enterXRAsync(sessionMode, referenceSpaceType, optionalRenderTarget)`, for example `enterXRAsync("immersive-vr", "local-floor")`, resolves with the session manager, and `exitXRAsync()` leaves ✅[^xr-helpers].
2. **XR states.** `onStateChangedObservable` reports `ENTERING_XR` (enter requested), `IN_XR` (XR initialized and one frame already submitted), `EXITING_XR` (exit requested, not yet done) and `NOT_IN_XR`, and `onInitialXRPoseSetObservable` fires once the camera pose is set and before the first frame renders, for example to apply a height offset ✅[^xr-helpers].
3. **The default button.** With the default experience, the Enter-XR button appears at the bottom right when the browser supports XR and not at all otherwise (test whether `baseExperience` was created), and it defaults to an immersive VR session in `local-floor`, which `uiOptions.sessionMode` changes, for example to `immersive-ar` ✅[^xr-helpers].
4. **Errors in the source.** The default experience's setup catches errors, logs `"Error initializing XR"` and still returns the partly built result, `uiOptions.onError` receives XR entry failures when the default button is used, and with `disableDefaultUI` the app handles the rejections of `baseExperience.enterXRAsync()` instead ✅[^src-default].

### 3.8 The features manager lifecycle

- **Versions.** `"latest"` always maps to the highest version number and is always available, `"stable"` maps to the latest stable version and might be missing for features not yet considered stable, and enabling another version disposes the previously enabled version and its configuration ✅[^xr-fm].
- **Enable versus attach.** Enabling makes a feature ready and attaching lets it act on the scene (for teleportation, enabling registers the controller-added and controller-removed observers and attaching registers the per-controller ones), and an enabled feature attaches automatically when the XR session starts unless you pass `attachIfPossible = false` (default `true`) ✅[^xr-fm].
- **Required features.** The fifth argument of `enableFeature`, `required`, defaults to `true`, and a required feature that is not compatible throws `"required feature not compatible"`, while an optional one only logs a warning ✅[^src-fm].

## 4. Worked examples

### 4.1 Load a GUI Editor layout and change a control

```ts
import { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";

const advancedTexture = AdvancedDynamicTexture.CreateFullscreenUI("GUI", true, scene);
await advancedTexture.parseFromURLAsync("https://doc.babylonjs.com/examples/ColorPickerGui.json");
// or: await advancedTexture.parseFromSnippetAsync("#MMWSUI");
const backgroundBox = advancedTexture.getControlByName("BackgroundBox");
backgroundBox.background = "blue";
```

The GUI Editor docs load a hosted JSON file or a snippet into a fullscreen ADT this way, then find a control by its editor name with `getControlByName` and change its properties ✅[^gui-editor].

### 4.2 Put a saved layout on a mesh

```ts
const screenUI = AdvancedDynamicTexture.CreateForMeshTexture(device.screen, 2048, 2048, true, false);
screenUI.parseFromSnippetAsync("#WFL50L");
```

The editor docs load snippet `#WFL50L` onto a device's screen mesh at 2048 × 2048 with `CreateForMeshTexture` ✅[^gui-editor]. That factory creates no material, unlike `CreateForMesh` (§5.1).

### 4.3 A near menu for XR

The 3D GUI page creates a `GUI3DManager`, adds a `NearMenu` to it and fills it with `TouchHolographicButton`s through `near.addButton(button)` to make a horizontal 3-button near menu, which `near.rows = n` turns vertical because `NearMenu` is a `VolumeBasedPanel`, and `manager.useRealisticScaling` scales all controls to a size more comfortable for XR ✅[^gui3d].

### 4.4 VR with teleportation on a floor

```ts
const xrHelper = await scene.createDefaultXRExperienceAsync({
  floorMeshes: [ground],
  teleportationOptions: { /* options for the teleportation module */ },
});
```

- **Configuring teleportation.** The teleportation page passes `floorMeshes` and `teleportationOptions` to the default experience as above, names `xrInput` (the controllers) as the feature's only obligatory option, and adds or removes floors later with `addFloorMesh` and `removeFloorMesh` ✅[^xr-teleport].
- **Override order.** In the source, `teleportationOptions` are spread after the default `floorMeshes` and `xrInput` (the experience's own `input`), so a value given there overrides them ✅[^src-default].
- **Pausing.** `detach()` on `teleportation` or `pointerSelection` disables that feature at runtime, and `attach()` re-enables it ✅[^xr-helpers].

### 4.5 AR: place an object with hit test and an anchor

1. **Ask for AR and enable hit test.** The AR page requests `createDefaultXRExperienceAsync({ uiOptions: { sessionMode: "immersive-ar" }, optionalFeatures: ["hit-test", "anchors"] })`, then `featuresManager.enableFeature(WebXRHitTest, "latest")` (imported from `@babylonjs/core/XR/features/WebXRHitTest`), which by default sends one hit-test ray forward from the centre of the display on each frame ✅[^xr-ar].
2. **Show a marker.** In `hitTest.onHitTestResultObservable`, `results[0].transformationMatrix.decompose(dot.scaling, dot.rotationQuaternion, dot.position)` places a dot shown only while the hit test works, and on an AR device (probably an Android phone) pointed at a textured plane the marker shows at the right location if and when the system has scanned the plane correctly ✅[^xr-ar].
3. **Anchor it.** After `enableFeature(WebXRAnchorSystem.Name, "latest")`, `addAnchorPointUsingHitTestResultAsync(lastHitTest)` adds an anchor at a hit-test result, and `anchor.attachedNode = mesh` in `onAnchorAddedObservable` keeps the mesh at the tracked point and updates it with the anchor ✅[^xr-ar].
4. **Touch-only variant.** Enabling `WebXRFeatureName.HIT_TEST` with `{ enableTransientHitTest: true, disablePermanentHitTest: true }` runs hit tests only for transient input such as screen touches, not every frame ✅[^xr-fm].

## 5. Reference & invariants

### 5.1 ADT factories (source at 9.40.0)

| Factory | Defaults | What it does |
|---|---|---|
| `CreateFullscreenUI(name, foreground, sceneOrOptions, sampling, adaptiveScaling)` | `foreground = true`, `sceneOrOptions = null`, bilinear sampling, `adaptiveScaling = false` | Renders through a `Layer`, whose `layerMask` you can set when you have several cameras |
| `CreateForMesh(mesh, width, height, supportPointerMove, onlyAlphaTesting, invertY, materialSetupCallback, sampling)` | 1024 × 1024, `supportPointerMove = true`, `onlyAlphaTesting = false`, trilinear sampling | Creates the ADT, sets up a material through the callback and attaches to the mesh |
| `CreateForMeshTexture(mesh, width, height, supportPointerMove, invertY, sampling)` | 1024 × 1024, `supportPointerMove = true`, trilinear sampling | Attaches to the mesh and creates no material |

- **Factories.** The three factories above have these defaults and behaviours in the 9.40.0 source ✅[^src-adt].
- **Default material.** The default material of `CreateForMesh` is a `StandardMaterial` with `backFaceCulling = false`, and `StandardMaterial` must be imported first or the call throws ✅[^src-adt].

### 5.2 GUI rules

- **Fullscreen.** Only one fullscreen-mode GUI is allowed per scene, and fullscreen mode is pure 2D rendering, not intended for VR, so for VR you have to use texture mode ✅[^gui].
- **Tracking and stacking.** A control that tracks a mesh must be at root level (at ADT level) and tracking works only in fullscreen mode, and every child of a `StackPanel` must have a width or height in pixels along the stacking direction, or a warning is written to the console ✅[^gui].
- **3D controls.** Custom content on a 3D button must be set after `panel.addControl(button)` or the default content overwrites it, a control linked with `linkToTransformNode` must first be added to a container or the manager (its position and scaling then become local to the node), and `Button3D` renders its content with a 512 × 512 ADT by default ✅[^gui3d].

### 5.3 Session rules and reference spaces (W3C)

- **Secure context.** `navigator.xr` is exposed only in secure contexts ✅[^w3c].
- **User activation and consent.** The steps a user agent MUST run deny an immersive session request that was not made while the page had transient activation (or when launching a web application), or whose user intent is not well understood through explicit or implicit consent, and because `"local"` is always a requested feature of immersive sessions, they always need such consent ✅[^w3c].
- **Session modes.** `XRSessionMode` is `"inline"`, `"immersive-vr"` or `"immersive-ar"`, user agents MUST allow inline sessions, and immersive sessions MUST provide some level of viewer tracking and MUST get exclusive access to the immersive XR device ✅[^w3c].
- **Required spaces and the floor.** Every session MUST support `"viewer"` reference spaces, a device that supports `"local"` MUST support `"local-floor"` (through emulation if necessary) and the reverse, and in `local-floor`, where Y = 0 is the floor, an unknown floor level MUST be estimated and a non-default estimate MUST be rounded enough to prevent fingerprinting ✅[^w3c].
- **Support check.** A type is supported only if it is in the session's granted features, and then `viewer` always is, `local` and `local-floor` are for immersive sessions or devices reporting orientation, `bounded-floor` is for immersive sessions on devices that support bounded spaces, and `unbounded` is for immersive sessions with stable tracking over an unlimited distance ✅[^w3c].

### 5.4 Babylon feature names and default-experience options (9.40.0)

| `WebXRFeatureName` constant | String |
|---|---|
| `TELEPORTATION` | `xr-controller-teleportation` |
| `POINTER_SELECTION` | `xr-controller-pointer-selection` |
| `HAND_TRACKING` | `xr-hand-tracking` |
| `NEAR_INTERACTION` | `xr-near-interaction` |
| `HIT_TEST` | `xr-hit-test` |
| `ANCHOR_SYSTEM` | `xr-anchor-system` |
| `PLANE_DETECTION` | `xr-plane-detection` |
| `LAYERS` | `xr-layers` |
| `DOM_OVERLAY` | `xr-dom-overlay` |
| `MOVEMENT` | `xr-controller-movement` |

- **Feature names.** The ten strings above are the values of these `WebXRFeatureName` constants in the 9.40.0 source ✅[^src-fm].
- **Two kinds of names.** The strings in `optionalFeatures`, such as `"anchors"` and `"plane-detection"`, are native WebXR feature descriptors, different from the Babylon feature names the features manager uses ✅[^xr-ar].
- **Default-experience options.** `disablePointerSelection`, `disableTeleportation`, `disableNearInteraction` and `disableHandTracking` each default to `false` (disabling pointer selection also disables teleportation), and `optionalFeatures` is a `boolean` or a `string[]`, where `true` adds `["hit-test", "anchors", "plane-detection", "hand-tracking"]` to the enter button's session request ✅[^src-default].

### 5.5 WebGPU in XR

- **Engine and Layers.** The WebGPU engine must already have been created with `xrCompatible: true`, and because WebGPU-XR uses an `XRProjectionLayer`, the WebXR Layers feature is required and must be enabled before `enterXRAsync` (with tree shaking, the page imports `@babylonjs/core/XR/features/WebXRLayers.js` to register it) ✅[^xr-webgpu].
- **Unavailable on this path.** Multiview is not available with WebGPU-XR yet (`preferMultiviewOnInit` does not enable it), and Raw Camera Access and Space Warp are unavailable ✅[^xr-webgpu].

## 6. Trade-offs, pitfalls & misconceptions

**Misconception: "a fullscreen GUI works in a headset."**
- **Wrong.** Fullscreen mode is not intended for VR, and texture mode is the one to use there (§5.2).
- **What works.** The docs' legacy VR example puts its GUI on a plane mesh with `CreateForMesh`, and its color picker works in XR because it uses the pointer architecture ✅[^xr-intro].
- **Harm, since 2024.** A fullscreen ADT can be added to WebXR through the XR Layers feature, but no interaction is possible, because it is a layer rendered on top of the XR environment ✅[^pr-14753].
- **Do instead.** Use a mesh ADT or the 3D GUI for anything the user must press.

**The overview's "2D GUI cannot be used for VR" holds only for fullscreen mode.** The GUI overview's comparison lists the Babylon 2D GUI as unable to be used for fullscreen/native VR ✅[^gui-overview]. The GUI page, also Rank 1, rules out only fullscreen mode and sends VR to texture mode (§5.2), and the mesh-based example above works in XR.

**Misconception: "a panel stops clicks from reaching the scene."**
- **Wrong.** Containers do not block pointer events by default (§3.4), so a pointer event over a panel still reaches the scene underneath until you set `isPointerBlocker = true`.
- **History.** Before PR #12787 (merged in July 2022), `InputText` always passed pointer events to the scene even with `isPointerBlocker` set to true ✅[^pr-12787].

**Blurry or misplaced fullscreen GUI on high-DPI phones (one 2025 forum thread, Rank 6, before Babylon.js 9).**
- **Disappearing GUI and workaround.** A user passing `adaptToDeviceRatio` to the engine and `adaptiveScaling` to `CreateFullscreenUI` saw a top-aligned GUI disappear on a phone, then scaled the root container by the hardware scaling level outside the ADT and noted that `useInvalidateRectOptimization = false` can be used to get rid of drawing problems on mobile ✅[^forum-dpr].
- **Later fixes.** PR #16670 capped the texture size at 4096 because some devices enforce that maximum, and PR #16757 fixed the global viewport calculations after a label linked with `linkWithMesh` disappeared on high-DPR screens under adaptive scaling ✅[^forum-dpr].

**Misconception: "WebXR controllers are gamepads, as in WebVR."** WebXR controllers are no longer considered gamepads and support all pointer events, and since an input source may have no gamepad at all (gaze input), the docs say to wait for a motion controller to initialize before looking up its components, and its main component depends on the controller profile ✅[^xr-intro].

**Misconception: "the WebVR helper with `useXR` ports an app to WebXR."** With it some features will not work correctly or at all (camera gaze does not work at all, and you will highly likely need to adjust a few observers, especially VR-specific callbacks), and the docs recommend using WebXR directly instead of the WebVR experience helper ✅[^xr-intro].

**Misconception: "any feature can be enabled by name."**
- **Wrong.** With the ES6 module loader only teleportation and pointer selection are available, and enabling another feature without importing it throws `"feature not found"` ✅[^xr-fm].
- **What holds in 9.40.0.** The default experience's `CreateAsync` registers four features itself: pointer selection, teleportation, near interaction and hand tracking ✅[^src-default].
- **Do instead.** Import each other feature module you enable, such as `WebXRHitTest` (§4.5) or `WebXRLayers` (§5.5).

**Misconception: "placing a mesh at the hit-test pose is as good as an anchor."** Setting the mesh at the hit-test location works, but the system may later update its information about that position, and the anchor system keeps the transformation updated as the system's understanding of the space improves; anchors are session-scoped by default and are removed when the session ends (the meshes attached to them stay) ✅[^xr-ar].

**Misconception: "`IsWebGPUXRSupported` means WebGPU in XR will work."**
- **Wrong.** It is an experimental, advisory check of the API's shape, not a guarantee that the device, GPU adapter, permissions and session will work together, and the session request can still reject ✅[^xr-webgpu].
- **Harm and fix.** Babylon.js never swaps an existing WebGPU engine or scene to WebGL, so falling back after a failed session means reloading or fully rebuilding the engine, scene and GPU resources with WebGL, and the page says to test every target browser and headset and keep a WebGL entry path ✅[^xr-webgpu].

**Platform support, as the Babylon docs state it.** On Android Chrome the AR features (plane detection, hit test, anchors) can be enabled behind a `chrome://flags` flag and change from version to version, and no official iOS support is planned ✅[^xr-intro].

**Doc versus source (both Rank 1; the 9.40.0 source settles it, because it is the code that runs).**
- **The docs' side.** The experience-helpers page says the default experience enables pointer selection and teleportation, and calls `input` an initialized `WebXRInputSource` ✅[^xr-helpers].
- **The source's side.** The 9.40.0 source also enables near interaction and hand tracking, the latter with `required = false`, and types `input` as `WebXRInput` ✅[^src-default].

**⚖️ open conflict: the hit-test import path.** No saved page lists the 9.40.0 folder, so neither path is confirmed here.
- **Features-manager page (Rank 1).** It imports `WebXRHitTestLegacy` from `@babylonjs/core/Cameras/xr/features/WebXRHitTestLegacy` ✅[^xr-fm].
- **AR features page (Rank 1).** It imports `WebXRHitTest` from `@babylonjs/core/XR/features/WebXRHitTest` ✅[^xr-ar].

**⚖️ open conflict: is `localhost` exempt from HTTPS?** A Chrome user loading a WebXR page from `http://127.0.0.1` got "WebXR can only be served over HTTPS". The spec requires a secure context (§5.3), but no saved page says whether `localhost` counts as one.
- **First reply (Rank 6).** WebXR must be served over HTTPS, the replier believes localhost is an exception, and a self-signed certificate is fine for tests and local development ✅[^forum-https].
- **Later reply (Rank 6).** There is no way around it: WebXR must be served over HTTPS ✅[^forum-https].

## References

- [WebXR Device API](https://www.w3.org/TR/webxr/) — W3C, 2026 (Candidate Recommendation Draft, 4 December 2026). Rank 1. Backs: §1 problem, §3.6, §5.3. [^w3c]
- [Graphical User Interface (GUI options overview)](https://doc.babylonjs.com/features/featuresDeepDive/gui) — Babylon.js documentation, living. Rank 1. Backs: §1 thesis, §6 the 2D-GUI-in-VR row. [^gui-overview]
- [The Babylon GUI](https://doc.babylonjs.com/features/featuresDeepDive/gui/gui) — Babylon.js documentation, living. Rank 1. Backs: §1, §2.1, §3.1 to §3.4, §5.2. [^gui]
- [advancedDynamicTexture.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/gui/src/2D/advancedDynamicTexture.ts) — Babylon.js source, 2026. Rank 1. Backs: §3.1 to §3.5, §5.1. [^src-adt]
- [The GUI Editor](https://doc.babylonjs.com/toolsAndResources/guiEditor) — Babylon.js documentation, living. Rank 1. Backs: §2.1 GUI Editor, §4.1, §4.2. [^gui-editor]
- [Babylon 3D GUI](https://doc.babylonjs.com/features/featuresDeepDive/gui/gui3D) — Babylon.js documentation, living. Rank 1. Backs: §2.2, §4.3, §5.2. [^gui3d]
- [WebXR (section overview)](https://doc.babylonjs.com/features/featuresDeepDive/webXR) — Babylon.js documentation, living. Rank 1. Backs: §1 WebXR. [^xr-overview]
- [WebXR Experience Helpers](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRExperienceHelpers) — Babylon.js documentation, living. Rank 1. Backs: §2.3, §3.7, §4.4, §6 doc versus source. [^xr-helpers]
- [webXRDefaultExperience.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/XR/webXRDefaultExperience.ts) — Babylon.js source, 2026. Rank 1. Backs: §2.3, §3.7, §4.4, §5.4, §6. [^src-default]
- [webXRFeaturesManager.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/XR/webXRFeaturesManager.ts) — Babylon.js source, 2026. Rank 1. Backs: §2.3, §3.8 required features, §5.4. [^src-fm]
- [WebXR Features Manager](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRFeaturesManager) — Babylon.js documentation, living. Rank 1. Backs: §3.8, §4.5 touch-only hit test, §6. [^xr-fm]
- [WebXR Augmented Reality Features](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRARFeatures) — Babylon.js documentation, living. Rank 1. Backs: §4.5, §5.4, §6 anchors and import path. [^xr-ar]
- [WebXR Teleportation feature](https://doc.babylonjs.com/features/featuresDeepDive/webXR/WebXRSelectedFeatures/WebXTTeleportation) — Babylon.js documentation, living. Rank 1. Backs: §4.4. [^xr-teleport]
- [WebXR (introduction and migration from WebVR)](https://doc.babylonjs.com/features/featuresDeepDive/webXR/introToWebXR) — Babylon.js documentation, living. Rank 1. Backs: §6 GUI in XR, controllers, WebVR helper, platform support. [^xr-intro]
- [WebGPU in WebXR](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webGPUXR) — Babylon.js documentation, living. Rank 1. Backs: §5.5, §6 WebGPU. [^xr-webgpu]
- [Problem with adaptToDeviceRatio and adaptiveScaling](https://forum.babylonjs.com/t/problem-with-adapttodeviceratio-and-adaptivescaling/57373) — Babylon.js forum, 2025. Rank 6. Backs: §6 high-DPI GUI. [^forum-dpr]
- [WebXr Exception https](https://forum.babylonjs.com/t/webxr-exception-https/48721) — Babylon.js forum, 2024. Rank 6. Backs: §6 localhost conflict. [^forum-https]
- [WebXR improvements (PR #14753)](https://github.com/BabylonJS/Babylon.js/pull/14753) — Babylon.js pull request, 2024. Rank 6. Backs: §6 fullscreen GUI through Layers. [^pr-14753]
- [isPointerBlocker fixes (PR #12787)](https://github.com/BabylonJS/Babylon.js/pull/12787) — Babylon.js pull request, 2022. Rank 6. Backs: §6 `InputText` history. [^pr-12787]

## Related

- `knowledge/javascript/browser/resource-loading-windows-and-frames.md`: user activation expiring after an `await`, the same kind of activation an immersive session request needs.
- `knowledge/javascript/browser/ui-events-mouse-pointer-keyboard.md`: browser pointer events.
- `knowledge/javascript/best-practices/browser-rendering-and-interaction.md`: rendering cost in the browser.
- `knowledge/babylonjs/` (the other docs of this topic: engine and scene, meshes and cameras, materials and lighting, assets and animation): cameras, the render loop and the rendering backend.
- `knowledge/webgpu/` and `knowledge/threejs/` (other sessions; may not exist yet).
