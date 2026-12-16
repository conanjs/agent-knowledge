---
schema: topic-index/v1
kind: subtopic
topic: babylonjs/gui-and-xr
last-updated: 2026-12-16
---

# Babylon.js GUI and WebXR

User interfaces and XR (extended reality) in Babylon.js 9 (docs read 2026-12-16, source at tag 9.40.0) and the W3C WebXR Device API (Candidate Recommendation Draft of 2026-12-04): the 2D GUI's `AdvancedDynamicTexture` in fullscreen and mesh modes, controls and containers, layout units, alignment and adaptive scaling, linking to meshes, pointer events, redraw cost and GUI Editor layouts, plus the 3D GUI's manager, holographic buttons and near and hand menus; and WebXR's default and basic experience helpers, session modes and reference spaces, secure-context and user-activation rules, the features manager, controllers and teleportation, AR hit test and anchors, and WebGPU in XR. Not covered: `Container3D` layouts, the `HolographicSlate` API, HTML GUI (`HtmlMesh`), hand-tracking options, 3D GUI events and `GUI3DManager` defaults, plane detection, measured GUI performance, and whether `localhost` counts as a secure context (left as an open conflict); the engine, cameras, materials and the rendering backend outside XR are in the other subtopics of `babylonjs/`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [gui-and-webxr-deep-dive.md](gui-and-webxr-deep-dive.md) | deep-dive | The 2D and 3D GUI, the W3C session rules, Babylon's experience helpers and features manager, AR hit test and anchors, WebGPU in XR and the doc-versus-source disagreements; synthesized into the two docs below | verified |
| [gui.md](gui.md) | concept | `AdvancedDynamicTexture` modes and factories, redraw cost, layout and adaptive scaling, mesh linking, pointer events, GUI Editor layouts and the 3D GUI, with what fails in a headset | verified |
| [webxr.md](webxr.md) | concept | How a session is entered, session modes and reference spaces, the features manager and its names, controllers, teleportation, AR hit test and anchors, and WebGPU in XR | verified |

## References
- [Graphical User Interface](https://doc.babylonjs.com/features/featuresDeepDive/gui) — Babylon.js documentation, living. Backs: GUI scope.
- [WebXR](https://doc.babylonjs.com/features/featuresDeepDive/webXR) — Babylon.js documentation, living. Backs: WebXR scope.
- [WebXR Device API](https://www.w3.org/TR/webxr/) — W3C, 2026. Backs: browser session rules.

## Related
- `babylonjs/index.md` — the Babylon.js topic.
- `babylonjs/backends/` — WebGL and WebGPU engines.
- `javascript/browser/ui-events-mouse-pointer-keyboard.md` — browser pointer events.
