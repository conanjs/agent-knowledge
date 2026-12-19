# Plan: Babylon.js engine and scene model (foundations)

**Request (V, 2026-12-16):** "Research Babylon.js (the current major) and turn the result into a knowledge-base topic knowledge/babylonjs/ with best practices." This run covers the engine and scene model only.

**Question:** In Babylon.js 9 (9.0.0 of 2026-03-26 to 9.40.0 of 2026-12-14), how are an engine and a scene created and run, what does one frame do and in which order, how do observables work, how is a scene known to be ready, how are the packages laid out and imported (ES modules, side effects, tree shaking), how are releases versioned, and what do the Inspector v2, the Playground and the Sandbox do; with the rules a user must follow and the mistakes that break apps?

## Sub-questions per profile

| Profile | Sub-question | Must find |
|---|---|---|
| `taxonomy` | What are the parts of the Babylon.js 9 engine and scene model, and what are their official names? | The engine classes (`Engine`, `WebGPUEngine`, `NullEngine`, and any base class such as `AbstractEngine` or `ThinEngine` that the docs name) and what each is for; `Scene`; the render loop (`runRenderLoop`); `Observable`, `Observer`, `EventState` and masks; "active meshes", render targets; the package names (`@babylonjs/core` and its sibling ES module packages, the UMD `babylonjs` package, CDN builds); version terms (major, minor, preview); the tools (Inspector v2, Playground, Sandbox). Definitions from the official docs (seeds `featuresDeepDive/scene`, `frameworkVers`) or source at tag `9.40.0`. |
| `ground-truth` | Exactly what do the engine constructors, `Scene.render`, the observable API, `executeWhenReady`/`whenReadyAsync` and the ES module packages do in 9.40.0? | Engine constructor signatures and options (antialias, `EngineOptions`, `adaptToDeviceRatio`), `WebGPUEngine` creation (`CreateAsync` / `initAsync`), `NullEngine` use; the order of steps inside `Scene.render` and `Engine.runRenderLoop` from `scene.ts` at tag 9.40.0 (before-render observables, animations, render targets, active-mesh evaluation, after-render); `Observable.add` / `addOnce` / `remove` / `removeCallback`, masks, `skipNextObservers`, `notifyObservers`; the readiness API and when it fires; ES6 package side-effect imports and pure imports for tree shaking. Seeds: `es6Support`, `treeShaking`, `observables`, `scene.ts@9.40.0`. |
| `practitioner` | How do practitioners set up, debug and keep a Babylon.js 9 app current? | Inspector v2 (how it is loaded and opened, what it shows), Playground (what it is, saving and sharing snippets, version choice), Sandbox (what files it loads, what it is for); the release model (major cadence, weekly minors, the preview npm tag) from the official version pages or the release notes; concrete setups (a minimal ES module app with `runRenderLoop` and a resize handler, disposing a scene and engine). Seeds: `inspector.v2`, `thePlayground`, `sandbox`. |
| `pitfall` | What goes wrong with engine creation, the render loop, observers, readiness and package imports, and what do people wrongly believe? | Missing side-effect imports with tree shaking (the errors they cause and the fix), mixing `babylonjs` and `@babylonjs/*` or two versions of core, observers never removed (leaks, work after dispose), using a `WebGPUEngine` before its async init, rendering before a scene is ready, render loop not stopped or engine not disposed, misreading the order of before/after render observables. Each misconception with the false belief, the refutation and the harm. Seed: `treeShaking/troubleshooting`. |

## Out of scope

- Meshes and cameras; materials, lights and shadows; assets and animation (beyond the animation step's place in the frame); physics and particles; GUI and WebXR: other runs of this topic, in parallel.
- WebGL versus WebGPU backend differences in depth (only engine creation here); performance tuning in depth.
- Already in `knowledge/`, linked, not repeated:
  - `knowledge/javascript/modules/es-modules.md`: ES module `import`/`export` semantics.
  - `knowledge/js-runtime/barrel-files.md` and `knowledge/javascript/best-practices/browser-loading-and-delivery.md`: tree shaking as dead-code elimination, barrel-file cost.
  - `knowledge/bun/bundler/bun-build.md`: a bundler's tree shaking, as an example.
  - `knowledge/versioning/semantic-versioning.md`: MAJOR.MINOR.PATCH and pre-release labels.
  - `knowledge/javascript/browser/css-and-javascript-animation.md`: `requestAnimationFrame`, which a render loop rests on.
  - `knowledge/javascript/misc/design-patterns-deep-dive.md`: the observer pattern in general.
  - `knowledge/webgpu/` and `knowledge/threejs/` (other sessions, may not exist yet): named in Related by path only.

## Settings

- **Doc:** `RUN/doc.md`, `schema: deep-dive/v1`, `topic: babylonjs/foundations` (folder created at synthesis), `applies-to: ["Babylon.js 9.x (source at tag 9.40.0)"]`.
- **MODE:** `full-verified`. **CAP:** 4 sources per profile.
- **Seeds:**
  - taxonomy: https://doc.babylonjs.com/features/featuresDeepDive/scene , https://doc.babylonjs.com/setup/frameworkPackages/frameworkVers
  - ground-truth: https://doc.babylonjs.com/setup/frameworkPackages/es6Support , https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking , https://doc.babylonjs.com/features/featuresDeepDive/events/observables , https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/scene.ts
  - practitioner: https://doc.babylonjs.com/toolsAndResources/inspector.v2 , https://doc.babylonjs.com/toolsAndResources/thePlayground , https://doc.babylonjs.com/toolsAndResources/sandbox
  - pitfall: https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking/troubleshooting
  - Fallback for docs pages: github.com/BabylonJS/Documentation at commit c64b40b8a26eddf61fdc54bc1aa132557689be04.
- **Probes:** a `node24` probe with `NullEngine` is possible only if `@babylonjs/core` can be installed in the harness; otherwise none (claims rest on source at tag 9.40.0).
- **Token estimate:** 4 workers × ~135k = ~540k; judge ~2,600 × up to 80 claims = ~210k per round, 1 to 3 rounds = 210k–630k; orchestrator ~200k. Total ~0.95M typical, ~1.4M worst case.
