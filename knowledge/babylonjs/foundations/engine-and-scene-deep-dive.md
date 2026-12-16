---
schema: deep-dive/v1
topic: babylonjs/foundations
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; docs read 2026-12-16)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: babylonjs/foundations/engine-scene-and-render-loop.md, on: 2026-12-16 }
  - { path: babylonjs/foundations/observables-and-events.md, on: 2026-12-16 }
  - { path: babylonjs/foundations/packages-versions-and-tree-shaking.md, on: 2026-12-16 }
  - { path: babylonjs/foundations/tooling-inspector-playground-sandbox.md, on: 2026-12-16 }
tags: [babylonjs, engine, webgpuengine, nullengine, scene, render-loop, observable, executewhenready, es-modules, tree-shaking, side-effects, versioning, inspector, playground, sandbox]
ranked-sources: true
---

# Babylon.js engine and scene model: engines, one frame, observables, readiness, packages and tools

## Summary

**TL;DR:** You register a function with `engine.runRenderLoop`, and that function calls `scene.render()` ✅[^es6]. `scene.render()` fires the scene's observables in a fixed order (animations, before-render, render targets, then per camera active-mesh evaluation and drawing, then after-render), and `executeWhenReady` / `whenReadyAsync` add a one-time observer to `onReadyObservable` and re-check `isReady` every 100 ms ✅[^scene-src]. The ES6 packages (`@babylonjs/core`) tree-shake with deep imports or with the `@babylonjs/core/pure` barrel, where side effects are turned on by explicit `RegisterXxx()` calls ✅[^treeshake].
**Use this when:** you create an engine (WebGL, WebGPU or headless), place code in the frame (observers, render-loop functions), wait for a scene to be ready, choose how to import the Babylon.js packages and keep them current, or debug with the Inspector, the Playground or the Sandbox.
**Depth:** the engine class tree; the engine's render loop and `Scene.render` step by step from the 9.40.0 source; the `Observable` API (masks, `addOnce`, deferred removal, `skipNextObservers`); `isReady`, `executeWhenReady`, `whenReadyAsync` and the ready timeout; ES6 versus UMD packages, side effects and pure imports; the version and release model; the Inspector V2, Playground and Sandbox; constructor options and defaults; failure cases and source conflicts. Meshes, cameras, materials, lights, assets, physics, GUI, WebXR and performance tuning belong to other docs of this topic.

## 1. Mental model

**The problem.** A 3D web app needs an object that talks to the graphics API and drives frames, and a container for what is drawn. In Babylon.js the first is the engine: the `Engine` class "is responsible for interfacing with all lower-level APIs such as WebGL and Audio" ✅[^engine-src]. The second is the scene, which the docs describe as the stage on which all the meshes, cameras and lights are placed so they can be viewed ✅[^scene-doc].

**The thesis.** One engine can hold several scenes: a new scene (unless created as virtual) adds itself to `engine.scenes` ✅[^scene-src]. The usual pattern, as in the ES6 guide: you register a function with `engine.runRenderLoop`, and that function calls `scene.render()`, as in `engine.runRenderLoop(() => { scene.render(); });` ✅[^es6]. In our reading of §3.2, each step of a frame is bracketed by an observable, so per-frame code runs as an observer at a known point rather than as a separate loop.

**Analogy (ours).** The engine is a projector's motor: it ticks once per frame and runs whatever reels are threaded on it. The scene is the stage being filmed. The observables are the stage manager's cue sheet ("before animations", "before render", "after render"), called at the same point of every take.

**Scope.** Babylon.js 9: the GitHub release page shows 9.0.0 released on 26 Mar ✅[^release-9]. Every source-code claim below was read at tag 9.40.0 of the Babylon.js repository.

## 2. Concept architecture

### Engine classes

| Class | What it is, and its parent at 9.40.0 |
|---|---|
| `AbstractEngine` | "The parent class for specialized engines (WebGL, WebGPU)", an abstract class ✅[^abstract-engine] |
| `ThinEngine` | "The base engine class (root of all engines)"; extends `AbstractEngine` ✅[^thin-engine] |
| `Engine` | The WebGL engine, which also interfaces with audio; extends `ThinEngine` ✅[^engine-src] |
| `NullEngine` | The "headless version of babylon.js", for server-side use or testing; extends `Engine` ✅[^null-engine] |
| `WebGPUEngine` | "The web GPU engine class provides support for WebGPU version of babylon.js", since 5.0.0; extends `ThinWebGPUEngine` ✅[^webgpu-src] |

### Scene and its observables

The `Scene` has over 20 observables, most of them checked on each frame in a deterministic order; `onReady`, `onDataLoaded` and `onDispose` are scene observables too, but rendering does not trigger them ✅[^observables-doc].

### Observable, Observer, EventState

An `Observable` is "a simple implementation of the Observable pattern" that can notify with a mask value, so that only the observers registered with that mask are notified. An `Observer` represents one registration on an `Observable`. `EventState` is the object passed between the observable and its observers: it carries the notification's `mask`, a `skipNextObservers` flag an observer can set to stop later observers, and `lastReturnValue`, the previous callback's return value ✅[^observable-src].

### Packages

- The ES6 packages are published under the npm scope `@babylonjs`, with `@babylonjs/core` as the core ✅[^es6]. The NPM page lists `@babylonjs/materials`, `@babylonjs/loaders`, `@babylonjs/post-processes`, `@babylonjs/procedural-textures`, `@babylonjs/serializers`, `@babylonjs/gui` and `@babylonjs/inspector` next to it, and names `babylonjs` as the core of the legacy (UMD) packages ✅[^npm].
- Inside `@babylonjs/core`, a module with side effects is split into `X.pure.ts` (the code and a registration function), `X.types.ts` (type augmentations only) and `X.ts` (a wrapper that keeps the old behaviour by registering the side effects); a module without side effects is a plain `.ts` file ✅[^treeshake].

### Release channels

Babylon.js comes as a preview version (work in progress, which sometimes includes breaking changes) and a stable version; the docs consider both usable in production, and serve the preview from `preview.babylonjs.com` and the stable one from `cdn.babylonjs.com` ✅[^versions].

### Tools

- **Inspector:** a diagnostic tool to inspect and change a scene in real time, with a hierarchical view of the scene and the properties of nodes, meshes, materials and other entities; it is built into the Playground and the Sandbox and is also an API for your own projects ✅[^inspector].
- **Playground:** an online editor for JavaScript or TypeScript where scene code goes in a `createScene` function (or `delayCreateScene`, which may return a scene without a camera), and a `createEngine` function overrides engine creation ✅[^playground].
- **Sandbox:** a web-based 3D asset viewer and debugging tool for testing assets before using them in a project; it opens `.gltf`, `.glb`, `.obj`, `.stl`, `.babylon`, `.bvh`, `.ply`, `.sog`, `.splat` and `.spz` files ✅[^sandbox].

## 3. How it works

### 3.1 The engine's render loop

`runRenderLoop(fn)` ignores a function that is already registered, adds the new one to the list, and starts queuing frames when the first function is added. Each frame is skipped when the context was lost or the `maxFPS` frame time has not elapsed, and nothing renders when the engine is disposed or when the window is in the background with `renderEvenInBackground` false. Otherwise the engine calls `beginFrame()` (which notifies `onBeginFrameObservable`), then every registered function in order, unless `skipFrameRender` is set or `_renderViews()` rendered the frame through views (child canvases), then `endFrame()` (which increments the frame id and notifies `onEndFrameObservable`). The next frame is queued only while at least one render function remains ✅[^abstract-engine].

`stopRenderLoop()` with no argument removes every function and cancels the queued frame; with a function, it removes that one and cancels the frame when none remain. `engine.dispose()` calls `stopRenderLoop()` and then disposes each scene in `engine.scenes` ✅[^abstract-engine].

### 3.2 What `scene.render()` does, in order

Source: `scene.pure.ts` at 9.40.0, `render(updateCameras = true, ignoreAnimations = false)`:

1. On a disposed scene, `render` returns at once. Otherwise, if `onReadyObservable` has observers and no readiness timer is pending, a readiness check runs. Then `onBeforeAnimationsObservable` fires, then the action manager's `OnEveryFrameTrigger`, then `animate()` unless `ignoreAnimations` is true ✅[^scene-src].
2. Inside `animate()` (no deterministic lockstep), the delta time is clamped between `Scene.MinDeltaTime` (1) and `Scene.MaxDeltaTime` (1000), or is 16 with `useConstantAnimationDeltaTime`; animations run, `onAfterAnimationsObservable` fires, and the physics engine steps when physics is enabled. With deterministic lockstep, each sub-step fires `onBeforeStepObservable`, animations, `onAfterAnimationsObservable`, physics, then `onAfterStepObservable` ✅[^scene-src].
3. When `updateCameras` is true, the active cameras and their rig cameras are updated. If `scene.customRenderFunction` is set, it is called instead of the rest of this step and step 4. Otherwise `onBeforeRenderObservable` fires, then `onBeforeRenderTargetsRenderObservable`; the scene's `customRenderTargets` render when `renderTargetsEnabled` is true, each with its own `activeCamera` or the default camera; then `onAfterRenderTargetsRenderObservable` fires ✅[^scene-src].
4. Each active camera is rendered in turn; with no `activeCameras` and no `activeCamera` the frame throws `"No camera defined"`. For one camera: `onBeforeCameraRenderObservable`; active-mesh evaluation between `onBeforeActiveMeshesEvaluationObservable` and `onAfterActiveMeshesEvaluationObservable`; `onBeforeRenderTargetsRenderObservable` again while the material render targets and the camera's `customRenderTargets` render, then `onAfterRenderTargetsRenderObservable`; `onBeforeDrawPhaseObservable`, the rendering manager's draw, `onAfterDrawPhaseObservable`; post-processes; and `onAfterCameraRenderObservable` last. So in the 9.40.0 code `onAfterCameraRenderObservable` fires at the end of `_renderForCamera`, once for each rendered camera including each sub-camera of a rig, while `onAfterRenderCameraObservable` fires once per active camera in `_processSubCameras`, with the rig camera itself ✅[^scene-src]. The property comments say the reverse (§6.8).
5. After the cameras: the mesh under the pointer is updated, intersections are checked, the after-render stage actions and the `afterRender` callback run, `onAfterRenderObservable` fires, and the objects queued in the scene's disposal list (`_toBeDisposed`, of `IDisposable` items) are disposed ✅[^scene-src].

### 3.3 How an observable notifies

- `add(callback, mask = -1, insertFirst = false, scope = null, unregisterOnFirstCall = false)` returns the new `Observer`, or `null` with no callback. With `insertFirst` the observer runs before the others; by default it is appended and runs after those already present. `addOnce(callback)` is `add` with `unregisterOnFirstCall` true, and such an observer is marked for removal just before its callback runs ✅[^observable-src].
- `notifyObservers(eventData, mask = -1, …)` calls an observer only when `observer.mask & mask` is non-zero; after each observer, if `skipNextObservers` was set, it stops and returns `false`, and it returns `true` when every observer ran ✅[^observable-src].
- Removal is deferred: `remove(observer)` and `removeCallback(callback, scope?)` mark the observer and splice it out in a `setTimeout(…, 0)`; until then the marked observer is skipped but may still appear in the `observers` list. With `notifyIfTriggered = true` (default false), an observer added after the observable already fired is notified at once with the last value, which the source suggests for single-state observables such as the scene's ready and dispose observables ✅[^observable-src].

### 3.4 How readiness is checked

- `scene.isReady(checkRenderTargets = true)` checks that the scene can be rendered (textures loaded, shaders compiled), does not count delay-loaded resources, and is `false` for a disposed scene or while pending data exist. It checks every mesh without stopping at the first unready one, so that all material compilations start in parallel, and with `checkRenderTargets` the scene's `customRenderTargets` must also be ready ✅[^scene-src].
- `executeWhenReady(func, checkRenderTargets = false)` adds `func` with `onReadyObservable.addOnce` and starts a readiness check unless one is already pending; `whenReadyAsync(checkRenderTargets = false)` returns a promise resolved through `executeWhenReady`. A check that passes notifies `onReadyObservable` and then clears it; one that fails schedules the next with `setTimeout(…, 100)`, outside the render loop; a disposed scene clears its readiness data and stops checking ✅[^scene-src].
- `onReadyTimeoutDuration` is 2 minutes by default. When checks have run longer than that, `onReadyTimeoutObservable` fires and the readiness data are cleared, which also clears `onReadyObservable`, so the ready callbacks never run ✅[^scene-src].

### 3.5 Side effects, deep imports and the pure barrel

- Babylon.js side effects include class registration (such as `RegisterClass("BABYLON.Camera", Camera)`, which lets saved scenes be recreated by name) and prototype augmentation (such as `Scene.prototype.enablePhysics = …`). Because of them, `@babylonjs/core` historically declared `sideEffects: ["**/*"]`, telling bundlers that every file might have side effects ✅[^treeshake].
- The ES6 page draws the consequence: bundlers cannot tell which imports are safe to remove, so importing from the index pulls in every import, and to fully benefit from tree shaking you import from the dedicated modules (files) instead ✅[^es6].
- The pure barrel `@babylonjs/core/pure` re-exports the pure modules without running their side effects; the bundler removes the exports you do not use, and features that depended on side effects are turned on by registration functions. With pure imports the engine itself starts minimal: `RegisterCoreEngineExtensions()` covers DOM binding, render passes, GPU states and stencil; `RegisterStandardEngineExtensions()` adds textures, file loading, alpha, render targets and uniform buffers; `RegisterFullEngineExtensions()` adds cube, raw and dynamic textures, multi-render, multiview, queries, compute, video and debug ✅[^treeshake].
- `RegisterScene()` is safe to call several times (only the first call has an effect), and until its module is registered, a `Scene` method that a side-effect module provides (such as `beginAnimation`) is a `_MissingSideEffect` stub ✅[^scene-src].

### 3.6 Creating a WebGPU engine

`WebGPUEngine.CreateAsync(canvas, options)` constructs the engine, awaits `initAsync`, and returns it; if initialization fails, it disposes the engine and rethrows. Without `navigator.gpu` the constructor logs `"WebGPU is not supported by your browser."` and returns, and `initAsync` throws `"Could not retrieve a WebGPU adapter (adapter is null or undefined)."` when no adapter is returned. `WebGPUEngine.IsSupportedAsync` resolves to whether an adapter can be requested, while the synchronous `IsSupported` logs a warning and always returns `false` ✅[^webgpu-src].

## 4. Worked examples

### 4.1 A minimal ES6 app with deep imports

The ES6 guide's first app imports each class from its own file, creates an `Engine` on the canvas and a `Scene` on the engine, and renders every frame with `runRenderLoop`; the same page reports that its tree-shaken example needs about 700 KB, against 2.3 MB before ✅[^es6]. Shortened from the guide (its grid material and ground are left out):

```js
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { Scene } from "@babylonjs/core/scene.js";

const canvas = document.getElementById("renderCanvas");
const engine = new Engine(canvas);
const scene = new Scene(engine);
const camera = new FreeCamera("camera1", new Vector3(0, 5, -10), scene);
camera.setTarget(Vector3.Zero());
camera.attachControl(canvas, true);
new HemisphericLight("light1", new Vector3(0, 1, 0), scene);
CreateSphere("sphere1", { segments: 16, diameter: 2 }, scene);
engine.runRenderLoop(() => {
  scene.render();
});
```

The guide's example shows no window resize handler and no disposal.

### 4.2 The same with the pure barrel

The pure-imports quick start imports everything from `@babylonjs/core/pure`, calls `RegisterCoreEngineExtensions()`, creates `new Engine(canvas, true)`, a `Scene`, a camera, a light, a `StandardMaterial` and a sphere, and ends with `engine.runRenderLoop(() => scene.render());` ✅[^treeshake]. The troubleshooting page gives approximate sizes: all of `@babylonjs/core` about 6+ MB minified, a typical app on `@babylonjs/core/pure` about 1.5–3 MB, a minimal pure scene about 1–1.5 MB ✅[^troubleshooting].

### 4.3 Masks

The source's own example: an observable with four kinds of notification, Move (`0x01`), Stop (`0x02`), Turn Right (`0x04`) and Turn Left (`0x08`); an observer registered with mask `0x03` is notified of Move and Stop and never of the turns ✅[^observable-src]. Our arithmetic: `0x03 & 0x01` is 1 and `0x03 & 0x04` is 0, which is the test `notifyObservers` applies (§3.3).

### 4.4 Opening the Inspector in an ES6 app

The ES6 guide installs `@babylonjs/inspector`, imports `@babylonjs/core/Debug/debugLayer.js` and `@babylonjs/inspector` for their side effects, and calls `scene.debugLayer.show()`, because the UMD and CDN Inspector is not compatible with ES6 ✅[^es6]. For new code the Inspector V2 page says to call `ShowInspector`, which returns an `InspectorToken` that controls the Inspector's visibility ✅[^inspector].

### 4.5 Sharing a Playground

Saves of an edited Playground are numbered from one in the URL, for example `https://playground.babylonjs.com/#6F0LKI#1`, then `#2` ✅[^playground].

## 5. Reference & invariants

### 5.1 Engine creation

| Item | Value at 9.40.0 |
|---|---|
| WebGL constructor | `new Engine(canvasOrContext, antialias?, options?, adaptToDeviceRatio = false)`; when you pass a WebGL context instead of a canvas, Babylon.js does not hook events on the canvas, so no event observables are available ✅[^engine-src] |
| WebGL `antialias`, `preserveDrawingBuffer`, `powerPreference` | `ThinEngine` passes `antialias ?? options.antialias` (undefined means "the browser may or may not enable it"), and a user-agent exception for Safari 15.4 targets `antialias`; on a canvas, `preserveDrawingBuffer` is `false` when unset, and `powerPreference` is `"high-performance"` when unset unless `doNotHandleContextLost` is true ✅[^thin-engine] |
| `AbstractEngine` defaults | `antialias` falls back to `options.antialias`; `deterministicLockstep` false, `lockstepMaxSteps` 4, `timeStep` 1/60, `stencil` true, `premultipliedAlpha` true; `adaptToDeviceRatio` false, and when true the hardware scaling level is `1 / min(limitDeviceRatio, devicePixelRatio)`, otherwise 1 ✅[^abstract-engine] |
| `WebGPUEngine` | `antialias` defaults to true; `WebGPUEngineOptions` extends `AbstractEngineOptions` and `GPURequestAdapterOptions`, and `enableAllFeatures` and `setMaximumLimits` default to false ✅[^webgpu-src] |
| `NullEngine` | `new NullEngine(options = new NullEngineOptions())`; `renderWidth` 512, `renderHeight` 256, `textureSize` 512 by default ✅[^null-engine] |

### 5.2 Scene, render loop and readiness values

| Item | Value (see §3) |
|---|---|
| `scene.render` | `(updateCameras = true, ignoreAnimations = false)` |
| `checkRenderTargets` | defaults to `true` for `isReady`, `false` for `executeWhenReady` and `whenReadyAsync` |
| Readiness re-check | every 100 ms with `setTimeout`; gives up after `onReadyTimeoutDuration`, 2 minutes |
| `stopRenderLoop()` | with no argument, removes every render function |

### 5.3 Rules

- **One version, caret range.** Every release bumps all public framework packages to the same version; the docs' rule of thumb is to keep all Babylon dependencies on the same version, "especially important for the major version", and they recommend a caret (`^`) range to get the latest release within the major. **Release cadence:** since 5.0 a new minor ships each Thursday from the master branch, with patch versions in between when a fix is needed, and older minors are not updated; the docs guarantee no public API breaking change between minor versions, except when a browser API change forces one ✅[^versions].
- **CDN.** The Babylon CDN "should not be used in production environments": it serves learners and small experiments, and a released app should serve the packages from its own CDN ✅[^versions].
- **Package families and preview.** "You cannot mix ES6 and our legacy packages"; the preview is installed from npm with the `@preview` tag, for example `npm install --save babylonjs@preview babylonjs-loaders@preview babylonjs-gui@preview` ✅[^npm].
- **Keep the `Observer` you want to remove.** To remove an observer with `remove()`, store the `Observer` that `add()` returned ✅[^observables-doc].
- **Register before use.** With pure imports, register side effects before you use them, for example grouped near the top of the entry point ✅[^troubleshooting]. For most applications `RegisterStandardEngineExtensions()` is the right choice, and `RegisterFullEngineExtensions()` is for compute shaders, cube textures or multiview ✅[^treeshake].
- **Inspector package.** With the ESM packages use `@babylonjs/inspector`, with the UMD packages `babylonjs-inspector`; version 8.49.0 and later of either is Inspector V2 ✅[^inspector].
- **Sandbox assets.** Every file an asset references must be dropped or selected too, for example a glTF's `.bin` file and all its images ✅[^sandbox].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 "X needs to be imported before as it contains a side-effect required by your code"

This error means the code reached a feature whose registration function was never called; for `StandardMaterial` the fix is `import { RegisterStandardMaterial } from "@babylonjs/core/pure"; RegisterStandardMaterial();`. Missing registrations can cascade (fixing one reveals the next), and the page advises `CheckMissingImports()` during development ✅[^troubleshooting].

### 6.2 A missing registration that fails silently

Until registration, augmented methods are lightweight stubs that return `undefined` and by default log nothing, and `SetMissingSideEffectWarningsEnabled(true)` from `@babylonjs/core/Misc/devTools` makes each missing stub log once. Related symptoms: loaded materials appear black or default when their material class was not registered, and a shader compilation error `include "X" not found` means a shader include was not registered in the shader store ✅[^troubleshooting].

### 6.3 Misconception: "my IDE offers the method, so it exists"

**The belief:** a scene method that autocompletes is available at runtime. **Why it is wrong:** methods added by module augmentation exist only after their module is imported; some IDEs cannot see them at all, while others, like VS Code, find them even when they are not available ✅[^es6]. **The harm and the fix:** a runtime `TypeError` such as `scene.enablePhysics is not a function` when the physics component was not registered; register the component, and for TypeScript also import its `.types` module, since a runtime registration does not give TypeScript the augmented types ✅[^troubleshooting].

### 6.4 Misconception: "the upgrade caused a regression" (two copies of Babylon.js)

**The belief:** a forum reporter took `TypeError: _releaseRenderPassId is not a function`, seen after upgrading from 8.53.1 to 8.54.1, for a Babylon.js regression, because rolling back made it go away. **What held instead:** the app used both `babylonjs` and `@babylonjs/core` with Vite, and a single type import from `@babylonjs/core` pulled a second, independent copy of Babylon.js into the bundle, so objects from the two copies met and the render-pass code failed; the reporter concluded "IT IS NOT A BABYLONJS BUG". **The harm, as reported:** disposal paths threw, so cleanup was incomplete and leaks or follow-up errors appeared; the Playground could not reproduce it because it always uses a single global Babylon instance. **Instead:** stay in one package family (§5.3); that reporter removed `@babylonjs/core`, imported the type from `babylonjs`, and kept a Vite `resolve.dedupe` for `babylonjs` ✅[^forum-dedupe].

### 6.5 Misconception: "disposing the scene stops its render loop"

**The belief:** in a 2022 forum thread, the loop kept calling `Scene.render` on a disposed scene, which threw `Cannot read properties of null (reading 'cameraRigMode')`. **What holds instead:** a reply states that `engine.runRenderLoop` stops only when the engine itself is disposed, not the scene it renders; the code was also adding a new render loop without removing the old one that still referenced the old scene ✅[^forum-loop]. At 9.40.0, `engine.dispose()` calls `stopRenderLoop()` (§3.1), and `scene.render()` returns at once on a disposed scene (§3.2). **The harm and what to do:** in that thread the failure appeared only when the switch ran from the camera's `onCollide` callback, not from a key press; the advice given is one engine and one render loop that renders a `currentScene` reference, swapped when you change scenes, checking that the scene is still available before `render()` ✅[^forum-loop].

### 6.6 Disposing a `WebGPUEngine` whose initialization did not finish

Before pull request #19046, `WebGPUEngine.dispose()` threw a `TypeError` when the engine never finished `initAsync()`, for example in a WebGPU-to-WebGL fallback where `initAsync()` rejects and the app disposes the engine before creating a WebGL `Engine`; the throw skipped the rest of cleanup, so the failed engine stayed in `EngineStore.Instances` with its canvas, window and document listeners attached. It was reproduced with `@babylonjs/core` 9.32.0 and merged into master on Oct 27, 2026, with no release named; one case stays open: `dispose()` while `initAsync()` is still pending lets the pending chain create a device on the disposed engine afterwards ✅[^pr-19046].

### 6.7 `whenReadyAsync` resolves late, and rendering early drops meshes

An open issue (marked stale) reports that the fixed 100 ms re-check makes `whenReadyAsync` resolve up to 100–200 ms after a freshly loaded glTF with PBR materials is ready, since `isReady(true)` typically turns true on the 2nd or 3rd check; for apps that render on demand, rendering a frame too early skips meshes whose materials are not ready, so that frame misses geometry. The reporter's workaround (observed on 8.30.5) is a manual loop over `scene.isReady(true)` with `setTimeout(0)` ✅[^issue-19061].

### 6.8 Source conflicts

- **What `WebGPUEngine` extends.** The WebGPU internals overview (Rank 1) says the Null, Native and WebGPU engines extend `Engine`, and `Engine` extends `ThinEngine` ✅[^webgpu-overview]. The 9.40.0 source (Rank 1) settles it for this version: `WebGPUEngine` extends `ThinWebGPUEngine` (§2), and `AbstractEngine` is the parent of the WebGL and WebGPU engines; `NullEngine` does extend `Engine`. The overview describes an older layout.
- **Frame order in the docs.** The Observables page lists the render-target observables once, between `onBeforeRenderObservable` and `onBeforeCameraRenderObservable`, and lists `onBeforePhysicsObservable` and `onAfterPhysicsObservable` right after the animation pair ✅[^observables-doc]. That matches the scene-level firing, but the 9.40.0 source fires the render-target pair a second time for each camera, after active-mesh evaluation (§3.2). In `scene.pure.ts` the two physics observables are stubs until a side-effect module provides them, and `animate()` only calls `_advancePhysicsEngineStep` ✅[^scene-src]; where the physics pair fires is not settled by the pages saved here.
- **Which rig observable fires per sub-camera.** The property comments in `scene.pure.ts` say that `onAfterRenderCameraObservable` is triggered for each sub-camera of a camera rig, and `onAfterCameraRenderObservable` for the full rig camera only; the code of the same file does the reverse (§3.2) ✅[^scene-src]. The code governs; the comments describe the intent at best.
- **`antialias` default of the WebGL `Engine`.** The `Engine` constructor's comment says "default: false" ✅[^engine-src], but the code passes `antialias` unchanged to `ThinEngine`, which uses `antialias ?? options.antialias` and whose comment says the default is undefined, meaning the browser may or may not enable it (§5.1). The code governs; pass `antialias` explicitly when it matters.
- **"Tree shaking is not very effective."** The NPM support page says so, because Babylon's internal objects are deeply connected, so a bundle is at least the size of minified Babylon.js ✅[^npm]. It holds for the legacy UMD `babylonjs` package that page is about; the versions page recommends the ES6 packages because they allow tree shaking ✅[^versions].
- **When the Inspector V2 arrived.** A Windows Developer blog post (Rank 4) introduces Inspector v2 with Babylon.js 9.0 ✅[^blog-9]. The Inspector V2 page (Rank 1) governs the package rule: Inspector V2 from version 8.49.0 of the Inspector packages (§5.3). The V1 calls `Inspector.Show` and `scene.debugLayer.show` keep working in V2 through a compatibility layer ✅[^inspector].
- ⚖️ **open conflict: which build the Playground runs.** The Playground page (Rank 1) says its Version setting chooses the current stable or the latest preview ✅[^playground]. The versions page (Rank 1) says the Playground uses the preview CDN, rebuilt nightly, so its stated npm version may include unreleased master code ✅[^versions]. No saved page says which is the default, or whether the stable choice bypasses the preview CDN.

## References

- [Engines/abstractEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/abstractEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: the engine's parent class, options and defaults, `runRenderLoop`, `stopRenderLoop`, the frame steps, engine dispose. [^abstract-engine]
- [Engines/thinEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/thinEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `ThinEngine` as root class; WebGL `antialias`, `preserveDrawingBuffer` and `powerPreference` defaults. [^thin-engine]
- [Engines/engine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/engine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `Engine`'s role, parent and constructor. [^engine-src]
- [Engines/nullEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/nullEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `NullEngine`'s role, parent and options. [^null-engine]
- [Engines/webgpuEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/webgpuEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `WebGPUEngine`'s parent, `CreateAsync`, `initAsync`, support checks, options. [^webgpu-src]
- [scene.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/scene.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `Scene.render` order, `engine.scenes`, readiness, `RegisterScene`, missing-side-effect stubs. [^scene-src]
- [Misc/observable.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Misc/observable.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `Observable`, `Observer`, `EventState`, masks, `add`, `addOnce`, removal, `notifyObservers`. [^observable-src]
- [Release 9.0.0](https://github.com/BabylonJS/Babylon.js/releases/tag/9.0.0) — Babylon.js project, 2026. Rank 1. Backs: the 9.0.0 release date. [^release-9]
- [Scene](https://doc.babylonjs.com/features/featuresDeepDive/scene) — Babylon.js documentation, living. Rank 1. Backs: the scene as a stage. [^scene-doc]
- [Framework Versions](https://doc.babylonjs.com/setup/frameworkPackages/frameworkVers) — Babylon.js documentation, living. Rank 1. Backs: preview and stable, the CDN rule, one version for all packages, weekly minors, caret range, no breaking changes between minors, the Playground on the preview CDN. [^versions]
- [NPM Support](https://doc.babylonjs.com/setup/frameworkPackages/npmSupport) — Babylon.js documentation, living. Rank 1. Backs: package names, no mixing of ES6 and legacy packages, the `@preview` tag, the UMD tree-shaking note. [^npm]
- [Babylon.js ES6 support with Tree Shaking](https://doc.babylonjs.com/setup/frameworkPackages/es6Support) — Babylon.js documentation, living. Rank 1. Backs: the `@babylonjs` scope, deep imports, side effects, module augmentation, the minimal app, the ES6 Inspector. [^es6]
- [Tree-Shaking with Pure Imports](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking) — Babylon.js documentation, living. Rank 1. Backs: side-effect kinds, the pure barrel, the file split, registration tiers, the quick start. [^treeshake]
- [Troubleshooting Pure Imports](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking/troubleshooting) — Babylon.js documentation, living. Rank 1. Backs: missing-registration errors and stubs, `.types` imports, registration timing, bundle sizes. [^troubleshooting]
- [Observables](https://doc.babylonjs.com/features/featuresDeepDive/events/observables) — Babylon.js documentation, living. Rank 1. Backs: scene observables and their documented order, storing an `Observer` to remove it. [^observables-doc]
- [WebGPU Internals - Overview](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUOverview/) — Babylon.js documentation, living. Rank 1. Backs: the older engine class layout (§6.8). [^webgpu-overview]
- [Inspector V2](https://doc.babylonjs.com/toolsAndResources/inspectorv2/) — Babylon.js documentation, living. Rank 1. Backs: what the Inspector is, its packages and versions, V1 compatibility, `ShowInspector`. [^inspector]
- [Playground](https://doc.babylonjs.com/toolsAndResources/thePlayground) — Babylon.js documentation, living. Rank 1. Backs: `createScene`, `createEngine`, languages, saves, the Version setting. [^playground]
- [Sandbox](https://doc.babylonjs.com/toolsAndResources/sandbox) — Babylon.js documentation, living. Rank 1. Backs: what the Sandbox is, its formats, referenced files. [^sandbox]
- [Part 2 - Babylon.js 9.0: Tooling updates and new geospatial features](https://blogs.windows.com/windowsdeveloper/2026/03/30/part-2-babylon-js-9-0-tooling-updates-and-new-geospatial-features/) — Windows Developer Blog, 2026. Rank 4. Backs: Inspector v2 introduced with 9.0. [^blog-9]
- [Regression in 8.54.1: _releaseRenderPassId is not a function during render](https://forum.babylonjs.com/t/regression-in-8-54-1-releaserenderpassid-is-not-a-function-during-render-breaks-shadows-lighting-and-dispose/62714) — Babylon.js forum, 2026. Rank 6. Backs: §6.4, two copies of Babylon.js in one bundle. [^forum-dedupe]
- [engine.runRenderLoop() still called after stopping & disposing it](https://forum.babylonjs.com/t/engine-runrenderloop-still-called-after-stopping-disposing-it-resulting-in-an-attempt-to-read-a-null-property/26693) — Babylon.js forum, 2022. Rank 6. Backs: §6.5, a render loop over a disposed scene. [^forum-loop]
- [Allow WebGPUEngine.dispose() when initialization did not complete (#19046)](https://github.com/BabylonJS/Babylon.js/pull/19046) — Babylon.js pull request, 2026. Rank 6. Backs: §6.6. [^pr-19046]
- [Scene.whenReadyAsync() / executeWhenReady() polls readiness at a fixed 100 ms interval (#19061)](https://github.com/BabylonJS/Babylon.js/issues/19061) — Babylon.js issue, 2026. Rank 6. Backs: §6.7. [^issue-19061]

## Related

- `knowledge/javascript/modules/es-modules.md` — ES module `import` and `export`, which the `@babylonjs/*` packages use.
- `knowledge/js-runtime/barrel-files.md` and `knowledge/javascript/best-practices/browser-loading-and-delivery.md` — tree shaking as dead-code elimination, and what a barrel file costs.
- `knowledge/bun/bundler/bun-build.md` — one bundler's tree shaking, as an example.
- `knowledge/versioning/semantic-versioning.md` — MAJOR.MINOR.PATCH and pre-release labels.
- `knowledge/javascript/browser/css-and-javascript-animation.md` — `requestAnimationFrame`, which per-frame loops rest on.
- `knowledge/javascript/misc/design-patterns-deep-dive.md` — the observer pattern in general.
- `knowledge/webgpu/` — WebGPU as an API (another session; may not exist yet).
- `knowledge/threejs/` — Three.js (another session; may not exist yet).
