# Plan: Babylon.js GUI and WebXR (run gui-and-webxr-2026-12-16)

## Question

How do Babylon.js 9 (latest 9.40.0, `@babylonjs/gui` 9.40.0) applications build user interfaces with `@babylonjs/gui` (2D on screen or on a mesh, and 3D GUI) and enter WebXR (VR and AR) sessions, which rules must they follow, what does each choice cost, and what goes wrong in practice?

## Sub-questions per profile

- **taxonomy**: name the parts and the official terms for them, as Babylon.js 9 uses them. GUI: `AdvancedDynamicTexture` and its two modes (`CreateFullscreenUI`, `CreateForMesh`), `Control`, `Container` and the control/container classes (`Rectangle`, `StackPanel`, `Grid`, `ScrollViewer`, `Button`, `TextBlock`, `Image`, `InputText`), layout units (pixels vs percentages), alignment, adaptive scaling (`idealWidth`/`idealHeight`, `renderAtIdealSize`, `renderScale`), linking to meshes (`linkWithMesh`), the GUI Editor and its snippets/JSON, 3D GUI (`GUI3DManager`, holographic and near-menu controls). WebXR: `WebXRDefaultExperience` (`createDefaultXRExperienceAsync`), `WebXRExperienceHelper`, `WebXRSessionManager`, session modes and reference space types, `WebXRFeaturesManager` and the feature names (teleportation, pointer selection, hand tracking, hit test, anchors, plane detection, layers), `WebXRInput` / controllers / input sources, XR states. Must give the term map the other workers search with.
- **ground-truth**: the exact behaviour, defaults, options and limits from Rank 1 sources (doc.babylonjs.com, Babylon.js source at tag `9.40.0`, W3C WebXR Device API). GUI: what each factory creates and its defaults, how units, alignment and adaptive scaling compute sizes, what `linkWithMesh` does, how control events (`onPointerUpObservable` etc.) fire, how GUI Editor JSON/snippets are parsed (`parseFromSnippetAsync`, `parseFromURLAsync`), when the texture re-renders (`markAsDirty`, `invalidateRect`, `useInvalidateRectOptimization`). WebXR: what `createDefaultXRExperienceAsync` sets up and its options, session modes and reference space types with their fallbacks, how the features manager enables/disables features and versions them, how the input sources map to controllers, entering/exiting XR and XR states; the platform rules from the W3C spec (secure context, user activation for `requestSession`, session modes, reference spaces); WebGPU-in-XR status as the Babylon.js docs state it.
- **practitioner**: how people use it in real projects, from the Babylon.js docs' guides and playgrounds, the Babylon.js forum and blogs: building a layout with the GUI Editor and loading it, fullscreen vs mesh UI choices, 3D GUI near menus in XR, enabling features (teleportation, hand tracking, hit test + anchors for AR placement), a minimal VR/AR entry with a button. Must yield worked examples with real inputs and outputs.
- **pitfall**: what goes wrong and the false beliefs: GUI blurry or wrongly sized on high-DPI or resized screens, pointer events not reaching the scene or GUI (`isPointerBlocker`, `isHitTestVisible`), GUI redraw cost, fullscreen GUI not shown in XR, mesh GUI texture size, XR not starting (no HTTPS, no user gesture, unsupported session mode, missing feature), feature not available on a device, WebGPU in XR limits. Each misconception with the source that refutes it and the harm.

## Out of scope

- Covered by other runs of this same topic (`knowledge/babylonjs/`): engine/scene/render loop, meshes and cameras (camera inputs in general), materials/lights/shadows, assets/animation, physics/particles, WebGL vs WebGPU backends, general performance. The doc names these only to point at them.
- WebGPU itself (`knowledge/webgpu/`) and Three.js (`knowledge/threejs/`): other sessions, may not exist yet; named in Related by path only.
- `knowledge/` holds no Babylon.js or WebXR doc today (grep for babylon, webxr, AdvancedDynamicTexture, immersive-vr: 0 hits). Partly related docs to link, not repeat:
  - `knowledge/javascript/browser/resource-loading-windows-and-frames.md` (user activation expiring after an `await`, relevant to entering XR from a click);
  - `knowledge/javascript/browser/ui-events-mouse-pointer-keyboard.md` (pointer events);
  - `knowledge/javascript/best-practices/browser-rendering-and-interaction.md` (rendering cost in the browser).

## Settings

- Doc `topic:` `babylonjs/gui-and-xr` (folder created at synthesis; does not exist yet).
- `MODE`: full-verified. `CAP`: 4 sources per profile.
- `applies-to`: Babylon.js 9 (9.0.0 to 9.40.0), `@babylonjs/gui` 9.40.0; source at tag `9.40.0`; Documentation repo commit c64b40b8a26eddf61fdc54bc1aa132557689be04 as fallback.
- Seeds:
  - taxonomy: https://doc.babylonjs.com/features/featuresDeepDive/gui , https://doc.babylonjs.com/features/featuresDeepDive/webXR
  - ground-truth: https://doc.babylonjs.com/features/featuresDeepDive/gui/gui , https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRExperienceHelpers , https://www.w3.org/TR/webxr/
  - practitioner: https://doc.babylonjs.com/toolsAndResources/guiEditor , https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRFeaturesManager , https://doc.babylonjs.com/features/featuresDeepDive/gui/gui3D
  - pitfall: https://doc.babylonjs.com/features/featuresDeepDive/webXR/introToWebXR , https://doc.babylonjs.com/features/featuresDeepDive/webXR/webGPUXR
- Probes: none (the harness image has no `@babylonjs/*`); behaviour the sources leave open goes into the report.
- Rate limits: eight other sessions fetch at the same time; workers back off and retry later.

## Token estimate

- 4 workers x about 135k = about 540k.
- Judge: at most 80 claims x about 2,600 = about 210k per round; 1 to 3 rounds = 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 150k to 250k.
- Total: about 0.9M to 1.4M tokens.
