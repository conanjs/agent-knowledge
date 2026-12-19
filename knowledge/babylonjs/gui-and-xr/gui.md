---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/gui-and-xr
status: verified
applies-to: ["Babylon.js 9 (9.0.0 to 9.40.0)", "@babylonjs/gui 9.40.0", "WebXR Device API, W3C Candidate Recommendation Draft of 2026-12-04"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/gui-and-xr/gui-and-webxr-deep-dive.md]
tags: [babylonjs, gui, advanceddynamictexture, adaptive-scaling, pointer-events, gui-editor, 3d-gui, near-menu]
ranked-sources: true
---

# Babylon.js GUI: the AdvancedDynamicTexture, layout, GUI Editor layouts and the 3D GUI

## Summary
**TL;DR:** The Babylon 2D GUI draws a whole user interface into a `DynamicTexture`, so it is GPU (graphics processing unit) accelerated ✅[^gui]. That texture, the `AdvancedDynamicTexture` (ADT), either covers the screen through a layer (`CreateFullscreenUI`) or is the texture of a mesh (`CreateForMesh`, `CreateForMeshTexture`), and it re-renders only when it or its root container is dirty ✅[^src-adt]. Fullscreen mode is pure 2D rendering and not intended for WebVR, which needs texture mode ✅[^gui]; the separate 3D GUI builds its controls from meshes hosted in a utility layer ✅[^gui3d].
**Use this when:** you build a menu, a HUD (heads-up display) or labels in a Babylon.js 9 scene; you choose between a fullscreen GUI, a GUI on a mesh and the 3D GUI; you load a layout made in the GUI Editor; or a GUI is blurry, the wrong size, lets clicks through to the scene, or cannot be used in a headset.
**Not this doc:** entering VR (virtual reality) or AR (augmented reality), the features manager and the browser's session rules → `babylonjs/gui-and-xr/webxr.md`; the full investigation with every source → `babylonjs/gui-and-xr/gui-and-webxr-deep-dive.md`.

## Problem
A 3D scene needs buttons, labels and menus, and the HTML page cannot always carry them: while an immersive XR (extended reality) session is visible, the HTML document is not shown on the immersive device's display ✅[^w3c]. The Babylon docs call the Babylon GUI the only option when a GUI must work in VR or within 3D space ✅[^gui-overview]. Its defaults then surprise people:
- A fullscreen GUI that works on a desktop canvas is not meant for WebVR; that case needs texture mode ✅[^gui].
- Images and containers do not block pointer events by default, so a click on them also reaches the scene ✅[^gui].
- In a fullscreen UI with neither an ideal width nor an ideal height set, resizing the controls for another screen size is up to you ✅[^gui].

## Mental model
**Analogy:** the 2D GUI is a whiteboard. You draw controls on it, then either hold it in front of the camera lens (fullscreen mode) or pin it to an object in the room (texture mode). In a headset the lens is the user's eyes, and a board pressed against them is useless, so there the board goes on an object. The 3D GUI is furniture instead: each control is an object standing in the room.

**Artifact:** the three ways to create a GUI, and where each one draws.

```ts
const hud = AdvancedDynamicTexture.CreateFullscreenUI("hud");            // a Layer over the canvas
const panelUI = AdvancedDynamicTexture.CreateForMesh(plane, 1024, 1024); // the texture of a plane mesh
const manager = new GUI3DManager(scene);                                  // meshes in a utility layer
```

## How it works

### Controls and containers
- **Two kinds of control.** A control is an abstraction of a piece of UI (user interface): a *pure control*, such as a `TextBlock` or a `Button`, or a *container*, which holds other controls or containers ✅[^gui].
- **The common controls.** `TextBlock` displays text, `InputText` lets the user type a single line, `Image` displays an image, `StackPanel` stacks its children horizontally or vertically, and `Grid` defines rows and columns and lets each child pick its cell ✅[^gui].

### The three ADT factories at 9.40.0
| Factory | Draws into | Material | Default size and pointer handling |
|---|---|---|---|
| `CreateFullscreenUI(name, foreground = true, sceneOrOptions = null, sampling, adaptiveScaling = false)` | A `Layer`; with several cameras, set its `layerMask` | None | The engine's render size × `renderScale`; bilinear sampling |
| `CreateForMesh(mesh, width, height, supportPointerMove, onlyAlphaTesting, invertY, materialSetupCallback, sampling)` | The mesh | Made by `materialSetupCallback`; by default a `StandardMaterial` with `backFaceCulling = false` | 1024 × 1024, pointer move on, trilinear sampling |
| `CreateForMeshTexture(mesh, width, height, supportPointerMove, invertY, sampling)` | The mesh | None: you connect the texture yourself | 1024 × 1024, pointer move on, trilinear sampling |

Every cell above is read from the 9.40.0 source ✅[^src-adt]. The default material of `CreateForMesh` needs `StandardMaterial` to be imported first; otherwise the call throws ✅[^src-adt].

### When the GUI redraws, and what that costs
1. **Dirty check.** On each update check the ADT returns at once unless the ADT or its root container is dirty; otherwise it re-renders the controls and updates the texture ✅[^src-adt]. `markAsDirty()` forces a complete update ✅[^src-adt].
2. **Partial updates.** Since Babylon.js v4.0 the Invalidate Rect optimization updates only portions of the texture, and `useInvalidateRectOptimization = false` turns it off ✅[^gui]. In the source it is on by default, each `invalidateRect` call grows one invalidated rectangle, and with the optimization off the call returns at once ✅[^src-adt].
3. **Bitmap cache.** `control.useBitmapCache = true` stores a cached image of a complex control, such as the `ColorPicker`, for reuse when the GUI updates ✅[^gui].
4. **Pointer move on meshes.** Handling pointer move events could be costly on complex meshes, so the fourth argument of `CreateForMesh` can turn that support off ✅[^gui].

### Layout: units, alignment and adaptive scaling
- **Units.** Position, size and padding take pixels (`"50px"`) or percentages (`"50%"`), and a bare number uses the property's default unit: `control.width = 0.5` equals `"50%"` ✅[^gui].
- **Alignment.** `horizontalAlignment` and `verticalAlignment` default to `2`, with values taken from `Control.HORIZONTAL_ALIGNMENT_*` and `Control.VERTICAL_ALIGNMENT_*` ✅[^gui].
- **Ideal size.** In a fullscreen UI with `idealWidth` (for example 600) or `idealHeight` (for example 400) set, pixel values count as relative to that resolution and are scaled to the current one; when both are set, `idealWidth` wins ✅[^gui]. In the source, the scale (`idealRatio`) is the texture width divided by `idealWidth`, or the height divided by `idealHeight`; with both set and `useSmallestIdeal = true`, the width ratio is used when `window.innerWidth < window.innerHeight` and the height ratio otherwise ✅[^src-adt].
- **Render size.** A fullscreen UI still renders at the canvas resolution even with an ideal size set, unless `renderAtIdealSize = true`, an option mostly for performance ✅[^gui]; the source then sets the render width to `idealWidth` and scales the height to keep the aspect ratio ✅[^src-adt].
- **Render scale.** By default the ratio between rendering resolution and texture size is 1, and `renderScale` changes it, for example for crisper text ✅[^gui]; a value of 2 makes the texture twice as big ✅[^src-adt].
- **Hardware scaling.** With `adjustToEngineHardwareScalingLevel = true` the ADT follows the engine's hardware scaling level and ignores a `renderScale` set by hand; the fifth argument of `CreateFullscreenUI`, `adaptiveScaling`, sets that flag ✅[^src-adt]. In that mode the source also caps the render scale so that the texture fits `engine.getCaps().maxTextureSize`, a limit its comment says some mobile devices enforce ✅[^src-adt].

### Linking 2D controls to meshes
- **Track or move once.** `control.linkWithMesh(mesh)` makes a control follow a mesh, offset by `linkOffsetX` and `linkOffsetY`, while `control.moveToVector3(position)` moves it once and does not follow later changes of the vector ✅[^gui].
- **Each update, in the source.** In a fullscreen ADT, a linked control whose mesh is disposed is unlinked, and a control whose projected position falls outside depth 0 to 1 is marked not renderable ✅[^src-adt].

### Pointer events
- **Blocking.** A control needs `isPointerBlocker = true` to handle all pointer events; buttons have it by default, images do not ✅[^gui].
- **Which events fire.** `onPointerMoveObservable`, `onPointerEnterObservable` and `onPointerOutObservable` are only available in fullscreen mode; a button's `onPointerClickObservable` is raised only when both the down and the up event happen over the control; and `isHitTestVisible` makes a control invisible to events, so you can click through it ✅[^gui].
- **Tap as click.** With `usePointerTapForClickEvent = true` (default `false`) the ADT uses the `POINTERTAP` event for "click" instead of `POINTERUP` ✅[^src-adt].

### GUI Editor layouts
- **The editor.** The GUI Editor, introduced in Babylon.js 5.0, is a visual editor at `gui.babylonjs.com` that also opens from the Inspector; it saves a GUI as a `.json` file or to the snippet server, which returns a URL hash to load it by, and its responsive mode is an editor-only concept that does not affect the exported GUI ✅[^gui-editor].
- **Loading.** On an ADT, `parseFromURLAsync(url)` loads a hosted file and `parseFromSnippetAsync("#MMWSUI")` loads a snippet; `getControlByName("BackgroundBox")` then finds a control by its editor name so you can change its properties ✅[^gui-editor].
- **In the source.** The static `ParseFromSnippetAsync` creates a fullscreen ADT when you pass none, returns it empty for the id `"_BLANK"`, and otherwise loads `SnippetUrl + "/" + id` with every `#` replaced by `/`; `parseSerializedObject` replaces the ADT's root container with the parsed one and scales to the saved size when `scaleToSize` is set; `getControlByName` returns the first control with that name, or `null` ✅[^src-adt].

### The 3D GUI
- **Manager.** `GUI3DManager` creates a utility layer, a child scene that hosts the meshes used to render the controls, so the main scene is not filled with them ✅[^gui3d].
- **Buttons and menus.** `HolographicButton` mimics the MRTK (Mixed Reality Toolkit) holographic button; `TouchHolographicButton` adds near interaction, such as touching it with hand tracking; `NearMenu` shows buttons close to the user and by default follows them with `FollowBehavior`; and `HandMenu` is a `NearMenu` that uses `HandConstraintBehavior` ✅[^gui3d].
- **Layout and scale.** `NearMenu` is a `VolumeBasedPanel`, so `near.rows = n` lays out n buttons vertically, and `manager.useRealisticScaling` scales all added controls to a size more comfortable for XR interactions ✅[^gui3d].
- **Content.** `Button3D` renders its content with a 512 × 512 ADT by default ✅[^gui3d].

## Worked example
A fullscreen HUD designed at 600 px wide, shown on a canvas whose render size is 1200 × 800, with `renderScale` 1 and no adaptive scaling.

```ts
const hud = AdvancedDynamicTexture.CreateFullscreenUI("hud");
hud.idealWidth = 600;
const score = new TextBlock("score", "Score: 0");
score.width = "150px";
hud.addControl(score);
```

| Step | Value | Why |
|---|---|---|
| Texture size | 1200 × 800 | Render size × `renderScale` 1 ✅[^src-adt] |
| `idealRatio` | 1200 / 600 = 2 | Texture width / `idealWidth` ✅[^src-adt] |
| `score` width | 150 px at the ideal size, drawn 300 px wide | Pixel values are relative to the ideal size and scaled to the current one ✅[^gui] |
| Add `hud.renderAtIdealSize = true` | Texture 600 × 400, `idealRatio` 1 | Render width becomes `idealWidth`, the height keeps the aspect ratio ✅[^src-adt] |
| Or add `hud.renderScale = 2` instead | Texture 2400 × 1600, `idealRatio` 4, `score` 600 texture pixels wide | A render scale of 2 makes the texture twice as big ✅[^src-adt] |

The docs give no observed output for this scene; the values follow from the 9.40.0 formulas cited above. To show the same kind of layout in a headset, put it on a mesh: the GUI Editor docs load snippet `#WFL50L` onto a device's screen mesh with `CreateForMeshTexture` at 2048 × 2048 ✅[^gui-editor].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A fullscreen ADT in a WebVR scenario | Not intended to be used; texture mode is the one to use ✅[^gui] | Fullscreen mode is pure 2D rendering ✅[^gui] |
| The GUI overview's comparison of GUI options | Lists the Babylon 2D GUI as unable to be used for fullscreen or native VR ✅[^gui-overview] | That limit holds for fullscreen mode only: the GUI page rules out fullscreen mode and sends WebVR to texture mode ✅[^gui], and the docs' WebVR-to-WebXR example puts its GUI on a plane with `CreateForMesh`, where the color picker works because it uses the pointer architecture ✅[^xr-intro] |
| A fullscreen ADT shown in WebXR | Possible through the XR Layers feature since a 2024 pull request, but no interaction is possible ✅[^pr-14753] | It is a layer rendered on top of the XR environment ✅[^pr-14753] |
| A second fullscreen GUI in one scene | Not allowed: one fullscreen-mode GUI per scene ✅[^gui] | — |
| `linkWithMesh` on a control inside a container, or in texture mode | Tracking needs the control at root level (ADT level) and works only in fullscreen mode ✅[^gui] | — |
| A `StackPanel` child sized in percent along the stacking direction | A warning is written to the console; `panel.ignoreLayoutWarnings = true` turns it off ✅[^gui] | Every child needs a width or height in pixels along that direction ✅[^gui] |
| A click on an image or a panel over the scene | The scene underneath still receives the pointer event ✅[^gui] | Images need `isPointerBlocker` turned on, and containers do not block pointer events by default ✅[^gui] |
| An `InputText` with `isPointerBlocker = true`, before July 2022 | Passed pointer events to the scene anyway, until PR #12787 (merged 25 July 2022) fixed it ✅[^pr-12787] | — |
| Children that are not clipped, with Invalidate Rect on | May generate issues; the docs recommend turning the optimization off ✅[^gui] | Partial updates redraw only invalidated regions ✅[^gui] |
| `CreateForMesh` when `StandardMaterial` was not imported | Throws "StandardMaterial needs to be imported before…" ✅[^src-adt] | The default material is a `StandardMaterial` ✅[^src-adt] |
| Custom content on a 3D button set before `panel.addControl(button)` | The default content overwrites it ✅[^gui3d] | Overwriting must happen after `addControl` ✅[^gui3d] |
| `linkToTransformNode` on a 3D control not yet in a container | The docs require adding it to a container or the manager first; once linked, its position and scaling are local to the node ✅[^gui3d] | — |
| High-DPI (dots per inch) phone with `adaptToDeviceRatio` on the engine and `adaptiveScaling` on `CreateFullscreenUI` (one 2025 forum thread, before Babylon.js 9) | A top-aligned GUI disappeared on the phone; the poster scaled the root container by the hardware scaling level outside the ADT, and noted `useInvalidateRectOptimization = false` against drawing problems on mobile ✅[^forum-dpr] | — |
| Same thread: the example crashed on some Android devices and failed its first load on iOS | A reply said it should now work on all devices and linked PR #16670, titled "Texture max size - Some devices enforce a max texture size of 4096" ✅[^forum-dpr] | The 9.40.0 source caps the adaptive render scale by `maxTextureSize` ✅[^src-adt] |
| Same thread: a label linked with `linkWithMesh` disappeared on high-DPR (device pixel ratio) screens under adaptive scaling | A reply offered PR #16757 ("Fix global viewport calculations in AdvancedDynamicTexture"); the reporter found it worked on desktop and Android but had problems on iOS ✅[^forum-dpr] | — |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Fullscreen ADT | Covers the screen, rescales to the rendering resolution and intercepts clicks and touches ✅[^gui]; pointer move, enter and out events ✅[^gui] | One per scene; not intended for WebVR ✅[^gui] |
| `CreateForMesh` | Creates and assigns the material for you ✅[^src-adt]; works in XR in the docs' example ✅[^xr-intro] | You define the texture resolution ✅[^gui]; pointer move handling could be costly on complex meshes ✅[^gui] |
| `CreateForMeshTexture` | Leaves the material to you ✅[^src-adt] | You connect the texture yourself ✅[^src-adt] |
| 3D GUI (`GUI3DManager`) | Controls are meshes in their own utility layer ✅[^gui3d]; near interaction, near and hand menus, realistic scaling for XR ✅[^gui3d] | Its controls (`Button3D`, `HolographicButton`, `NearMenu`) are separate classes from the 2D ones ✅[^gui3d] |

## Takeaways
- In a headset, put the GUI on a mesh (`CreateForMesh`) or build it with the 3D GUI; keep fullscreen mode for 2D screens. [rule-candidate]
- Set `isPointerBlocker = true` on every image or panel that must stop clicks from reaching the scene. [rule-candidate]
- Design a fullscreen HUD at an `idealWidth` or `idealHeight`, and raise `renderScale` only when text must be crisper, since it multiplies the texture size.
- Import `StandardMaterial` before calling `CreateForMesh` in a build that imports modules one by one. [rule-candidate]
- Build complex layouts in the GUI Editor, load them with `parseFromSnippetAsync` or `parseFromURLAsync`, and reach controls with `getControlByName`.

## Verification status
- Verified: 84 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebXR Device API](https://www.w3.org/TR/webxr/) — W3C, 2026 (Candidate Recommendation Draft, 4 December 2026). Rank 1. Backs: Problem. [^w3c]
- [Graphical User Interface (GUI options overview)](https://doc.babylonjs.com/features/featuresDeepDive/gui) — Babylon.js documentation, living. Rank 1. Backs: Problem, Edge cases (the comparison). [^gui-overview]
- [The Babylon GUI](https://doc.babylonjs.com/features/featuresDeepDive/gui/gui) — Babylon.js documentation, living. Rank 1. Backs: Summary, Problem, How it works, Worked example, Edge cases, Trade-offs. [^gui]
- [advancedDynamicTexture.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/gui/src/2D/advancedDynamicTexture.ts) — Babylon.js source, 2026. Rank 1. Backs: Summary, factories, redraw, scaling, linking, tap, snippet loading, Worked example, Edge cases. [^src-adt]
- [The GUI Editor](https://doc.babylonjs.com/toolsAndResources/guiEditor) — Babylon.js documentation, living. Rank 1. Backs: GUI Editor layouts, Worked example. [^gui-editor]
- [Babylon 3D GUI](https://doc.babylonjs.com/features/featuresDeepDive/gui/gui3D) — Babylon.js documentation, living. Rank 1. Backs: Summary, The 3D GUI, Edge cases, Trade-offs. [^gui3d]
- [WebXR (introduction and migration from WebVR)](https://doc.babylonjs.com/features/featuresDeepDive/webXR/introToWebXR) — Babylon.js documentation, living. Rank 1. Backs: Edge cases and Trade-offs (a mesh GUI in XR). [^xr-intro]
- [Problem with adaptToDeviceRatio and adaptiveScaling](https://forum.babylonjs.com/t/problem-with-adapttodeviceratio-and-adaptivescaling/57373) — Babylon.js forum, 2025. Rank 6. Backs: Edge cases (high-DPI GUI). [^forum-dpr]
- [WebXR improvements (PR #14753)](https://github.com/BabylonJS/Babylon.js/pull/14753) — Babylon.js pull request, 2024. Rank 6. Backs: Edge cases (fullscreen GUI through XR Layers). [^pr-14753]
- [isPointerBlocker fixes (PR #12787)](https://github.com/BabylonJS/Babylon.js/pull/12787) — Babylon.js pull request, 2022. Rank 6. Backs: Edge cases (`InputText` history). [^pr-12787]
- `babylonjs/gui-and-xr/gui-and-webxr-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/gui-and-xr/webxr.md` — entering VR and AR, controllers and the features manager, where a mesh GUI or the 3D GUI is used.
- `babylonjs/gui-and-xr/gui-and-webxr-deep-dive.md` — GUI and WebXR together, with every source.
- `javascript/browser/ui-events-mouse-pointer-keyboard.md` — browser pointer events.
- `javascript/best-practices/browser-rendering-and-interaction.md` — rendering cost in the browser.
- `performance/` — performance engineering in general.
