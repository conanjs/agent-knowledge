---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/foundations
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; docs read 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/foundations/engine-and-scene-deep-dive.md]
tags: [babylonjs, engine, webgpuengine, nullengine, scene, render-loop, runrenderloop, executewhenready, whenreadyasync, dispose]
ranked-sources: true
---

# The Babylon.js engine, scene and render loop

## Summary
**TL;DR:** The engine talks to the graphics API and drives frames; the scene is the stage that holds what is drawn ✅[^engine-src][^scene-doc]. You register a function with `engine.runRenderLoop`, and that function calls `scene.render()` ✅[^es6]; each engine frame wraps the registered functions between `beginFrame()` and `endFrame()` ✅[^abstract-engine]. `executeWhenReady` and `whenReadyAsync` wait for the scene by re-checking `isReady` every 100 ms, and `engine.dispose()` stops the render loop and disposes every scene of the engine ✅[^scene-src][^abstract-engine].
**Use this when:** you create a WebGL, WebGPU or headless engine, decide where per-frame code runs, wait for a scene to be ready before the first frame, or switch and dispose scenes without errors.
**Not this doc:** the observable API and the full list of frame observables → `babylonjs/foundations/observables-and-events.md`; packages, imports and versions → `babylonjs/foundations/packages-versions-and-tree-shaking.md`; WebGPU creation with a WebGL fallback and the options of both backends → `babylonjs/backends/using-the-webgpu-engine.md` and `babylonjs/backends/webgl-vs-webgpu.md`.

## Problem
A Babylon.js page needs two objects whose roles are easy to blur: one that owns the canvas and the frame clock, and one that holds the meshes, cameras and lights ✅[^engine-src][^scene-doc]. Without the model of who calls whom, three things surprise. The render loop belongs to the engine: it keeps calling every registered function each frame until the function is removed or the engine is disposed ✅[^abstract-engine]. A scene with no camera throws `"No camera defined"` on its first frame ✅[^scene-src]. And readiness is not part of the frame: a failed readiness check retries 100 ms later on a timer, and after 2 minutes it gives up without calling the code that was waiting ✅[^scene-src].

## Mental model
**Analogy:** the engine is a metronome in a theatre. On each tick it calls, in order, every stagehand on its list. Your stagehand's one job is to say "perform" to a stage (the scene), and the stage then runs its fixed routine: move the actors (animations), point the cameras, film. Removing a stage from the building does not stop the metronome; only stopping the metronome, or taking your stagehand off its list, does.

**Artifact:** one engine frame at tag 9.40.0, with the steps the engine owns on the left and the steps the scene owns on the right ✅[^abstract-engine][^scene-src]:

```
engine frame (queued while at least one render function is registered)
│ skipped: context lost, or maxFPS frame time not elapsed
│ nothing drawn: engine disposed, or window in background and renderEvenInBackground false
├─ beginFrame()            → onBeginFrameObservable
├─ your render function 1  → scene.render()
│                              ├─ readiness check (if someone waits and no check is pending)
│                              ├─ animations, then physics step if enabled
│                              ├─ update active cameras
│                              ├─ scene render targets
│                              ├─ for each active camera: active meshes → camera render targets → draw → post-processes
│                              └─ after-render callbacks, then queued disposals
├─ your render function 2 … (each registered function, in order)
└─ endFrame()              → frame id + 1, onEndFrameObservable
```

## How it works
**4 actors:**
- **Engine** — its job: own the graphics context and drive frames, via `runRenderLoop` and its frame queue.
- **Render function** — its job: render one or more scenes each frame, via a function you pass to `engine.runRenderLoop`.
- **Scene** — its job: run one frame of animation, cameras and drawing, via `scene.render()`.
- **Readiness check** — its job: decide when the scene can be drawn, via `scene.isReady()` and a 100 ms `setTimeout`.

### Creating the engine and the scene
1. **You → engine class.** Pick one of the engines; at 9.40.0 they form this tree ✅[^abstract-engine][^thin-engine][^engine-src][^null-engine][^webgpu-src]:
   - `AbstractEngine`, the abstract parent of the WebGL and WebGPU engines;
   - `ThinEngine` extends `AbstractEngine`, and its comment calls it the root of all engines;
   - `Engine` extends `ThinEngine`: the WebGL engine, which also interfaces with audio;
   - `NullEngine` extends `Engine`: the headless version, for server-side use or testing;
   - `WebGPUEngine` extends `ThinWebGPUEngine`: the WebGPU version, available since 5.0.0.
2. **You → `Engine` (WebGL).** `new Engine(canvasOrContext, antialias?, options?, adaptToDeviceRatio = false)` creates the engine. When you pass a WebGL context instead of a canvas, Babylon.js hooks no events on the canvas, so no event observables are available ✅[^engine-src].
3. **Engine constructor → options.** `AbstractEngine` fills unset options: `antialias` falls back to `options.antialias`, `deterministicLockstep` false, `lockstepMaxSteps` 4, `timeStep` 1/60, `stencil` true, `premultipliedAlpha` true; with `adaptToDeviceRatio` true the hardware scaling level is `1 / min(limitDeviceRatio, devicePixelRatio)`, otherwise 1 ✅[^abstract-engine]. On a canvas, `ThinEngine` sets `preserveDrawingBuffer` to `false` when unset and `powerPreference` to `"high-performance"` when unset, unless `doNotHandleContextLost` is true; a user-agent exception for Safari 15.4 targets `antialias` ✅[^thin-engine].
4. **You → `WebGPUEngine`.** `WebGPUEngine.CreateAsync(canvas, options)` constructs the engine, awaits `initAsync`, and returns it; if initialization fails it disposes the engine and rethrows. `antialias` defaults to true ✅[^webgpu-src].
5. **You → `NullEngine`.** `new NullEngine(options = new NullEngineOptions())` takes no canvas; its options default to `renderWidth` 512, `renderHeight` 256 and `textureSize` 512 ✅[^null-engine].
6. **Scene → engine.** `new Scene(engine)` adds the scene to `engine.scenes`, unless the scene is created as virtual; one engine can hold several scenes this way ✅[^scene-src].

### One frame of the render loop
1. **You → engine.** `runRenderLoop(fn)` ignores a function that is already registered, appends a new one, and queues the first frame when the first function is added ✅[^abstract-engine].
2. **Engine (local, each frame).** The frame is skipped when the context was lost or the `maxFPS` frame time has not elapsed; nothing renders when the engine is disposed or when the window is in the background with `renderEvenInBackground` false ✅[^abstract-engine].
3. **Engine → observers.** `beginFrame()` notifies `onBeginFrameObservable` ✅[^abstract-engine].
4. **Engine → render functions.** The engine calls every registered function in order, unless `skipFrameRender` is set or the frame was rendered through views (child canvases) ✅[^abstract-engine].
5. **Render function → scene.** `scene.render(updateCameras = true, ignoreAnimations = false)` returns at once on a disposed scene. Otherwise it runs, in order: a readiness check if `onReadyObservable` has observers and no check is pending; the action manager's `OnEveryFrameTrigger`; animations unless `ignoreAnimations` is true, followed by a physics step when physics is enabled; the update of the active cameras and their rig cameras when `updateCameras` is true; then either `scene.customRenderFunction`, if set, or the built-in path: the scene's `customRenderTargets` when `renderTargetsEnabled` is true, then each active camera ✅[^scene-src]. Without deterministic lockstep, `animate()` clamps the frame's delta time between `Scene.MinDeltaTime` (1) and `Scene.MaxDeltaTime` (1000), or uses 16 with `useConstantAnimationDeltaTime` ✅[^scene-src].
6. **Scene → cameras.** Each active camera is rendered in turn: active-mesh evaluation, the material and camera render targets, the draw, post-processes. With no `activeCameras` and no `activeCamera`, the frame throws `"No camera defined"` ✅[^scene-src].
7. **Scene (after the cameras).** The mesh under the pointer is updated, intersections are checked, the `afterRender` callback runs, `onAfterRenderObservable` fires, and the objects queued in the scene's disposal list are disposed ✅[^scene-src].
8. **Engine → observers.** `endFrame()` increments the frame id and notifies `onEndFrameObservable`. The next frame is queued only while at least one render function remains ✅[^abstract-engine].

Which observable fires at each of these points is listed in `babylonjs/foundations/observables-and-events.md`.

### Waiting for readiness
1. **You → scene.** `executeWhenReady(func, checkRenderTargets = false)` adds `func` with `onReadyObservable.addOnce` and starts a readiness check unless one is already pending; `whenReadyAsync(checkRenderTargets = false)` returns a promise resolved through `executeWhenReady` ✅[^scene-src].
2. **Readiness check → scene.** `scene.isReady(checkRenderTargets = true)` checks that the scene can be rendered (textures loaded, shaders compiled). It is `false` for a disposed scene, while pending data exist, and while a geometry is still loading, although its comment says delay-loaded resources are not taken into account. It checks every mesh without stopping at the first unready one, so that all material compilations start in parallel; with `checkRenderTargets`, the scene's `customRenderTargets` must also be ready ✅[^scene-src].
3. **Readiness check (local timer).** A check that passes notifies `onReadyObservable` and then clears it. One that fails schedules the next check with `setTimeout(…, 100)`, outside the render loop. A disposed scene clears its readiness data and stops checking ✅[^scene-src].
4. **Readiness check → timeout.** `onReadyTimeoutDuration` is 2 minutes by default. When the checks have run longer than that, `onReadyTimeoutObservable` fires and the readiness data are cleared, which also clears `onReadyObservable`, so the waiting callbacks never run ✅[^scene-src].

### Stopping and disposing
1. **You → engine.** `stopRenderLoop()` with no argument removes every render function and cancels the queued frame; `stopRenderLoop(fn)` removes that one and cancels the frame when none remain ✅[^abstract-engine].
2. **You → engine.** `engine.dispose()` calls `stopRenderLoop()` and then disposes each scene in `engine.scenes` ✅[^abstract-engine].

## Worked example
A WebGL page with one scene, from creation to disposal. The values are those the 9.40.0 code applies at each step, read from the source; this sequence was not run for this doc.

```js
const engine = new Engine(canvas, true);                         // antialias: true
const scene = new Scene(engine);
new FreeCamera("camera", new Vector3(0, 5, -10), scene);         // the scene's camera
await scene.whenReadyAsync();                                    // checkRenderTargets: false
engine.runRenderLoop(() => scene.render());
// later, when the page closes the view
engine.dispose();
```

| Step | What the code does, with its values |
|---|---|
| `new Engine(canvas, true)` | `antialias` is `true`; `stencil` true, `premultipliedAlpha` true, `timeStep` 1/60, `deterministicLockstep` false ✅[^abstract-engine]; `preserveDrawingBuffer` false and `powerPreference` `"high-performance"`, both unset ✅[^thin-engine]; `adaptToDeviceRatio` false, so the hardware scaling level is 1 ✅[^abstract-engine] |
| `new Scene(engine)` | The scene is pushed to `engine.scenes` ✅[^scene-src] |
| `await scene.whenReadyAsync()` | The callback is added once to `onReadyObservable`; the first check runs at once; if `isReady(false)` is false, the next check runs 100 ms later, and so on for up to 2 minutes ✅[^scene-src] |
| `engine.runRenderLoop(…)` | The first registered function queues the first frame ✅[^abstract-engine] |
| Each frame | `beginFrame()`, the arrow function (`scene.render()` with `updateCameras` true and `ignoreAnimations` false), `endFrame()` ✅[^abstract-engine][^scene-src] |
| `engine.dispose()` | `stopRenderLoop()` removes the function and cancels the queued frame, then the scene is disposed ✅[^abstract-engine] |

Had the scene no `activeCamera` and no `activeCameras`, the first frame would throw `"No camera defined"` ✅[^scene-src].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The same function passed to `runRenderLoop` twice | The second call is ignored ✅[^abstract-engine] | The engine checks its list before adding |
| `scene.render()` on a disposed scene | Returns at once ✅[^scene-src]. In a headless run on 9.40.0 (`NullEngine`), `scene.render()` after `scene.dispose()` did not throw, and `engine.scenes` was empty ✅[^lab] | Its first statement checks `isDisposed` |
| `whenReadyAsync()` while the render loop already runs | In a headless run on 9.40.0 (`NullEngine`, one box), the promise resolved 13 ms after `runRenderLoop` was called, before `onAfterRenderObservable` had fired once ✅[^lab] | Besides the 100 ms timer, `scene.render()` itself runs a readiness check when `onReadyObservable` has observers and no check is pending ✅[^scene-src] |
| `engine.getFps()` before any frame | A headless run on 9.40.0 (`NullEngine`) read `60` ✅[^lab] | How `getFps()` is sampled: `babylonjs/performance/freezing-culling-and-the-optimizer.md` |
| No `activeCamera` and no `activeCameras` | The frame throws `"No camera defined"` ✅[^scene-src] | The built-in path renders per camera |
| A geometry still loading | `isReady()` is `false` ✅[^scene-src] | The geometry loop counts a loading geometry, despite the comment on delay-loaded resources |
| A scene not ready within 2 minutes | `onReadyTimeoutObservable` fires and the `executeWhenReady` callbacks never run, including the one through which `whenReadyAsync` resolves its promise ✅[^scene-src] | The timeout clears `onReadyObservable` |
| A WebGL context passed to `new Engine` instead of a canvas | No event observables ✅[^engine-src] | Babylon.js hooks no events on the canvas |
| WebGL `antialias` left unset | The browser may or may not enable it: `ThinEngine` uses `antialias ?? options.antialias`, and its comment gives the default as undefined ✅[^thin-engine]. The `Engine` constructor's comment says "default: false" ✅[^engine-src] | The code governs: it passes the value through unchanged; pass `antialias` explicitly when it matters |
| `WebGPUEngine.IsSupported` (synchronous) | Logs a warning and always returns `false`; `IsSupportedAsync` resolves to whether an adapter can be requested ✅[^webgpu-src] | WebGPU support can only be checked asynchronously |
| No `navigator.gpu`, or no adapter | The `WebGPUEngine` constructor logs `"WebGPU is not supported by your browser."` and returns; `initAsync` throws `"Could not retrieve a WebGPU adapter (adapter is null or undefined)."` ✅[^webgpu-src] | The engine cannot reach a GPU (graphics processing unit) |
| The WebGPU internals overview's class tree | It says the Null, Native and WebGPU engines extend `Engine` ✅[^webgpu-overview] (Rank 1) | An older layout: at 9.40.0, `WebGPUEngine` extends `ThinWebGPUEngine`, while `NullEngine` does extend `Engine` ✅[^webgpu-src][^null-engine] |
| Switching scenes by disposing the old one (forum, 2022) | The loop kept calling `Scene.render` on the disposed scene and threw `Cannot read properties of null (reading 'cameraRigMode')`; the failure appeared only when the switch ran from the camera's `onCollide` callback, not from a key press ✅[^forum-loop] | A reply: `runRenderLoop` stops only when the engine is disposed, and the code added a new render loop without removing the old one that still referenced the old scene; the advice is one render loop that renders a `currentScene` reference, checked before `render()` ✅[^forum-loop] |
| Disposing a `WebGPUEngine` whose `initAsync()` did not finish (pull request #19046) | Before the pull request, `dispose()` threw a `TypeError` and skipped the rest of cleanup, leaving the engine in `EngineStore.Instances` with its canvas, window and document listeners attached; reproduced with `@babylonjs/core` 9.32.0, merged into master on Oct 27, 2026, with no release named ✅[^pr-19046] | Still open: `dispose()` while `initAsync()` is pending lets the pending chain create a device on the disposed engine afterwards ✅[^pr-19046] |
| `whenReadyAsync` in an app that renders on demand (issue #19061, open, marked stale) | Resolves up to 100–200 ms after a freshly loaded glTF (GL Transmission Format) model with PBR (physically based rendering) materials is ready; a frame rendered too early skips meshes whose materials are not ready ✅[^issue-19061] | The fixed 100 ms re-check; the reporter's workaround (on 8.30.5) is a manual loop over `scene.isReady(true)` with `setTimeout(0)` ✅[^issue-19061] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `Engine` (WebGL) | Created with `new Engine(…)`; also interfaces with audio ✅[^engine-src] | The `antialias` default is left to the browser when unset ✅[^thin-engine] |
| `WebGPUEngine` | `antialias` on by default ✅[^webgpu-src] | Creation is asynchronous (`initAsync` or `CreateAsync`) and fails without an adapter ✅[^webgpu-src] |
| `NullEngine` | Headless, for server-side use or testing ✅[^null-engine] | Its render size defaults to 512 × 256 (`renderWidth`, `renderHeight`) unless you set it ✅[^null-engine] |

## Takeaways
- Register one render function per engine and let it render the current scene through a reference; when you replace it, remove the old one with `stopRenderLoop(fn)`, because the engine calls every registered function each frame. [rule-candidate]
- Give a scene an active camera before its first frame.
- Wait for `whenReadyAsync()` or `executeWhenReady()` before the first frame of an app that renders on demand, and observe `onReadyTimeoutObservable` when assets may take longer than 2 minutes. [rule-candidate]
- Pass `antialias` explicitly to `new Engine(…)`; do not rely on the documented default. [rule-candidate]
- To stop all rendering, dispose the engine: `engine.dispose()` stops the render loop and then disposes every scene of the engine.

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Engines/abstractEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/abstractEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: the engine tree, option defaults, `runRenderLoop`, the frame steps, `stopRenderLoop`, engine dispose, the worked example. [^abstract-engine]
- [Engines/thinEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/thinEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `ThinEngine` as root class; `antialias`, `preserveDrawingBuffer` and `powerPreference` defaults. [^thin-engine]
- [Engines/engine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/engine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `Engine`'s role, parent and constructor, the WebGL-context case, the constructor's `antialias` comment. [^engine-src]
- [Engines/nullEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/nullEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `NullEngine`'s role, parent and option defaults. [^null-engine]
- [Engines/webgpuEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/webgpuEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `WebGPUEngine`'s parent, `CreateAsync`, `antialias` default, support checks and errors. [^webgpu-src]
- [scene.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/scene.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `engine.scenes`, the `Scene.render` order, `isReady`, `executeWhenReady`, `whenReadyAsync`, the ready timeout. [^scene-src]
- [Scene](https://doc.babylonjs.com/features/featuresDeepDive/scene) — Babylon.js documentation, living. Rank 1. Backs: the scene as a stage. [^scene-doc]
- [Babylon.js ES6 support with Tree Shaking](https://doc.babylonjs.com/setup/frameworkPackages/es6Support) — Babylon.js documentation, living. Rank 1. Backs: `runRenderLoop` calling `scene.render()`. [^es6]
- [WebGPU Internals - Overview](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUOverview/) — Babylon.js documentation, living. Rank 1. Backs: Edge cases, the older engine class tree. [^webgpu-overview]
- [engine.runRenderLoop() still called after stopping & disposing it](https://forum.babylonjs.com/t/engine-runrenderloop-still-called-after-stopping-disposing-it-resulting-in-an-attempt-to-read-a-null-property/26693) — Babylon.js forum, 2022. Rank 6. Backs: Edge cases, a render loop over a disposed scene. [^forum-loop]
- [Allow WebGPUEngine.dispose() when initialization did not complete (#19046)](https://github.com/BabylonJS/Babylon.js/pull/19046) — Babylon.js pull request, 2026. Rank 6. Backs: Edge cases, disposing an engine whose initialization did not finish. [^pr-19046]
- [Scene.whenReadyAsync() / executeWhenReady() polls readiness at a fixed 100 ms interval (#19061)](https://github.com/BabylonJS/Babylon.js/issues/19061) — Babylon.js issue, 2026. Rank 6. Backs: Edge cases, late readiness. [^issue-19061]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/foundations/engine-and-scene-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/foundations/observables-and-events.md` — the observable API and which observable fires at each step of a frame.
- `babylonjs/foundations/packages-versions-and-tree-shaking.md` — importing `Engine` and `Scene` from the ES packages, and the registration functions pure imports need.
- `babylonjs/foundations/tooling-inspector-playground-sandbox.md` — the Playground's `createScene` and `createEngine` functions.
- `babylonjs/foundations/engine-and-scene-deep-dive.md` — the full investigation.
- `babylonjs/backends/using-the-webgpu-engine.md` — creating a `WebGPUEngine` with a WebGL fallback.
- `babylonjs/backends/webgl-vs-webgpu.md` — the engine options of both backends.
- `javascript/browser/css-and-javascript-animation.md` — `requestAnimationFrame`, which per-frame loops rest on.
- `webgpu/` — the WebGPU API underneath `WebGPUEngine`.
- `threejs/` — another web 3D library with its own render loop.
