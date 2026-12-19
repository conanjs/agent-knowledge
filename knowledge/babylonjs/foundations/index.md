---
schema: topic-index/v1
kind: subtopic
topic: babylonjs/foundations
last-updated: 2026-12-16
---

# Babylon.js foundations: engine, scene, observables, packages and tools

The base every Babylon.js 9 app stands on: the engine classes (`Engine`, `WebGPUEngine`, `NullEngine`) and their creation, the scene, what `runRenderLoop` and `scene.render()` do in one frame, readiness with `executeWhenReady` and `whenReadyAsync`, dispose; the `Observable` API and the order of the engine and scene observables in a frame; the ES (`@babylonjs/*`) and legacy UMD packages, side effects, pure imports and tree shaking, the release and version rules; and the Inspector V2, the Playground and the Sandbox. From the official documentation and the engine source at tag 9.40.0. Not covered: `NativeEngine`, views and multiple canvases, `OffscreenCanvas` and workers, and engine options beyond the defaults listed in the docs below (see `babylonjs/backends/` for the options of both backends).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [engine-and-scene-deep-dive.md](engine-and-scene-deep-dive.md) | deep-dive | Engine classes, the render loop and `Scene.render` step by step, observables, readiness, packages and side effects, releases, the three tools, defaults, failure cases and source conflicts; synthesized into the four docs below | verified |
| [engine-scene-and-render-loop.md](engine-scene-and-render-loop.md) | concept | Creating `Engine`, `WebGPUEngine` and `NullEngine`, one frame of `runRenderLoop` and `scene.render()`, readiness checks and their timeout, stopping and disposing, with their failure cases | verified |
| [observables-and-events.md](observables-and-events.md) | concept | `Observable`, `Observer` and `EventState`: masks, `add`, `addOnce`, deferred removal, `skipNextObservers`, `notifyIfTriggered`, and the order of the engine and scene observables in a frame | verified |
| [packages-versions-and-tree-shaking.md](packages-versions-and-tree-shaking.md) | reference | Release channels and cadence, version rules, ES and UMD package families, import styles, the side-effect file split, registration functions, bundle sizes and missing-registration errors | verified |
| [tooling-inspector-playground-sandbox.md](tooling-inspector-playground-sandbox.md) | reference | Inspector V2 packages and API, the Playground's scene functions and saves, the Sandbox's formats, and the open question of which build the Playground runs | verified |

## References
- [Babylon.js ES6 support with Tree Shaking](https://doc.babylonjs.com/setup/frameworkPackages/es6Support) — Babylon.js documentation, living. Backs: subtopic scope (packages, engine and scene).
- [Observables](https://doc.babylonjs.com/features/featuresDeepDive/events/observables) — Babylon.js documentation, living. Backs: subtopic scope (observables).

## Related
- `babylonjs/backends/` — the WebGL and WebGPU engines in depth: options, porting rules, WebGPU-only features.
- `webgpu/` — the WebGPU API underneath `WebGPUEngine`.
- `threejs/` — another web 3D library.
- `javascript/modules/es-modules.md` — the module system the `@babylonjs/*` packages use.
